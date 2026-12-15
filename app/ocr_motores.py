"""WTeX (do TexAnalyst) — motores de OCR de fórmulas: escolha, instalação (download) e uso.
Cada motor tem: nome, descrição, tamanho, medidas no gabarito (testes/ocr_gabarito), arquivos a baixar do Hugging Face e como ler uma imagem.
O resultado de QUALQUER motor passa por ocr_pos.pos (correções por código). A escolha fica em dados/ocr_config.json ('auto' = o melhor instalado).
Para um app "seco" (sem modelos), basta chamar baixar('texteller') ou baixar('mfr') — a tela de OCR do programa faz isso com um botão."""
import json
import os
import threading
import time
import urllib.request
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
MODELOS = RAIZ.parent / 'modelos_ocr'
CONFIG = Path(os.environ.get('WTEX_DADOS') or (RAIZ.parent / 'dados')) / 'ocr_config.json'
HF = 'https://huggingface.co/{repo}/resolve/main/{arq}'

MOTORES = {
    'texteller': {
        'nome': 'TexTeller', 'ordem': 0, 'repo': 'OleehyO/TexTeller', 'pasta': 'texteller',
        'desc': 'O mais preciso: lê fórmulas longas, frações e matrizes. Mais lento e grande; precisa de ~2 GB de memória.',
        'mb': 1250, 'acerto': 97, 'seg': 3.0,
        'arquivos': {'encoder_model.onnx': 343553824, 'decoder_model_merged.onnx': 909186959, 'tokenizer.json': 1044328, 'config.json': 4504, 'generation_config.json': 154},
    },
    'mfr': {
        'nome': 'pix2text-mfr', 'ordem': 1, 'repo': 'breezedeus/pix2text-mfr', 'pasta': 'mfr',
        'desc': 'Rápido e leve; com as correções por código fica quase tão bom quanto o TexTeller. Bom para computadores mais modestos.',
        'mb': 120, 'acerto': 93, 'seg': 0.8,
        'arquivos': {'encoder_model.onnx': None, 'decoder_model.onnx': None, 'tokenizer.json': None, 'generation_config.json': None, 'preprocessor_config.json': None, 'config.json': None},
    },
    'rapid': {
        'nome': 'rapid_latex_ocr', 'ordem': 2, 'incluido': True,
        'desc': 'Já vem com o programa (não precisa baixar). É o mais simples e o que mais erra; serve de reserva.',
        'mb': 0, 'acerto': 66, 'seg': 0.35,
    },
}
_FALHOU = set()       # motores que deram erro nesta sessão (são pulados; a escolha em 'auto' passa ao próximo)
_estado = {}          # id -> {'baixando': bool, 'msg': str, 'pct': float, 'erro': str}
_trava = threading.Lock()


# ------------------------------------------------------------------ instalação
def instalado(i):
    m = MOTORES[i]
    if m.get('incluido'):
        try:
            import rapid_latex_ocr  # noqa: F401
            return True
        except Exception:
            return False
    if i == 'texteller':          # vale também o modelo já baixado pelo TexAnalyst
        import ocr_texteller as T
        return T.disponivel()
    return all((MODELOS / m['pasta'] / a).exists() for a in m['arquivos'])


def _baixa_arquivo(repo, arq, destino, ao_andar):
    """baixa com retomada (.part); ao_andar(bytes_feitos, total)"""
    destino.parent.mkdir(parents=True, exist_ok=True)
    parcial = destino.with_name(destino.name + '.part')
    feito = parcial.stat().st_size if parcial.exists() else 0
    req = urllib.request.Request(HF.format(repo=repo, arq=arq), headers={'User-Agent': 'WTeX', **({'Range': f'bytes={feito}-'} if feito else {})})
    try:
        resp = urllib.request.urlopen(req, timeout=60)
    except urllib.error.HTTPError as e:
        if e.code == 416 and feito:          # já estava completo
            os.replace(parcial, destino)
            return
        raise
    total = feito + int(resp.headers.get('Content-Length') or 0)
    modo = 'ab' if feito and resp.status == 206 else 'wb'
    if modo == 'wb':
        feito = 0
    with open(parcial, modo) as f:
        while True:
            bloco = resp.read(1 << 20)
            if not bloco:
                break
            f.write(bloco)
            feito += len(bloco)
            ao_andar(feito, total)
    os.replace(parcial, destino)


def baixar(i, progresso=None):
    """baixa os arquivos do motor i (para ser chamado numa tarefa em segundo plano); progresso(texto, 0..1)"""
    m = MOTORES[i]
    if m.get('incluido'):
        return True
    st = _estado.setdefault(i, {})
    with _trava:
        if st.get('baixando'):
            return False
        st.update(baixando=True, erro='', msg='começando…', pct=0.0)
    try:
        nomes = list(m['arquivos'])
        for k, arq in enumerate(nomes):
            destino = MODELOS / m['pasta'] / arq
            if destino.exists():
                continue

            def andar(f, tot, k=k, arq=arq):
                pct = (k + (f / tot if tot else 0)) / len(nomes)
                st.update(pct=pct, msg=f'{arq}: {f / 1e6:.0f}' + (f' de {tot / 1e6:.0f} MB' if tot else ' MB'))
                if progresso:
                    progresso(f'Baixando {m["nome"]} — {st["msg"]}', pct)
            _baixa_arquivo(m['repo'], arq, destino, andar)
        st.update(pct=1.0, msg='pronto')
        _descarrega(i)
        return True
    except Exception as e:
        st['erro'] = str(e)
        raise
    finally:
        st['baixando'] = False


def remover(i):
    """apaga os arquivos do modelo (libera espaço)"""
    import shutil
    m = MOTORES[i]
    if m.get('incluido'):
        return False
    _descarrega(i)
    shutil.rmtree(MODELOS / m['pasta'], ignore_errors=True)
    return True


def _descarrega(i):
    """esquece o modelo carregado na memória (para recarregar depois de baixar/remover)"""
    try:
        if i == 'texteller':
            import ocr_texteller as T
            T._modelo = None
        elif i == 'mfr':
            import ocr_mfr as M
            M._modelo = None
        _FALHOU.discard(i)
    except Exception:
        pass


# ------------------------------------------------------------------ escolha
def _le_config():
    try:
        return json.loads(CONFIG.read_text(encoding='utf-8'))
    except Exception:
        return {}


def escolhido():
    """id guardado ('auto' ou um motor)"""
    e = _le_config().get('motor', 'auto')
    return e if e == 'auto' or e in MOTORES else 'auto'


def escolher(i):
    if i != 'auto' and i not in MOTORES:
        raise ValueError('motor desconhecido')
    CONFIG.parent.mkdir(parents=True, exist_ok=True)
    CONFIG.write_text(json.dumps({'motor': i}), encoding='utf-8')


def em_uso():
    """o motor que será usado agora: o escolhido, se instalado e sem falha; senão o melhor instalado"""
    e = escolhido()
    if e != 'auto' and instalado(e) and e not in _FALHOU:
        return e
    for i in sorted(MOTORES, key=lambda k: MOTORES[k]['ordem']):
        if instalado(i) and i not in _FALHOU:
            return i
    return None


def lista():
    uso = em_uso()
    out = []
    for i, m in sorted(MOTORES.items(), key=lambda kv: kv[1]['ordem']):
        st = _estado.get(i, {})
        out.append({'id': i, 'nome': m['nome'], 'desc': m['desc'], 'mb': m['mb'], 'acerto': m['acerto'], 'seg': m['seg'], 'incluido': bool(m.get('incluido')),
                    'instalado': instalado(i), 'em_uso': i == uso, 'baixando': bool(st.get('baixando')), 'pct': st.get('pct', 0), 'msg': st.get('msg', ''), 'erro': st.get('erro', '')})
    return {'escolhido': escolhido(), 'em_uso': uso, 'motores': out}


# ------------------------------------------------------------------ uso a partir do TexAnalyst (ele carrega este mesmo arquivo: um só código de OCR)
def latex_imagem(img_bgr, motor=None):
    """LaTeX de uma imagem BGR de fórmula, com o motor escolhido e as correções por código (ocr_pos). Se o motor falha, é marcado como falho e o próximo é usado."""
    from ocr_pos import pos
    i = motor or em_uso()
    try:
        if i == 'texteller':
            import ocr_texteller as T
            return pos(T.latex(img_bgr, 'pad'), 'texteller')
        if i == 'mfr':
            import ocr_mfr as M
            return pos(M.latex(img_bgr, 'squash'), 'mfr')
    except Exception:
        _FALHOU.add(i)
        if motor is None:
            return latex_imagem(img_bgr)
        raise
    import cv2
    import ocr          # rapid_latex_ocr: vem com o TexAnalyst
    ok, buf = cv2.imencode('.png', img_bgr)
    return pos(ocr.latex_rapid(buf.tobytes()), 'rapid')
