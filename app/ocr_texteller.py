"""WTeX (do TexAnalyst) — reconhecedor de fórmulas TexTeller (OleehyO/TexTeller, ONNX) só com onnxruntime + tokenizers (sem PyTorch).
Modelo em ..\\modelos_ocr\\texteller (cerca de 1,25 GB: encoder_model.onnx + decoder_model_merged.onnx + tokenizer); se faltar, baixa do Hugging Face na primeira vez.
Entrada: imagem BGR (numpy) de uma fórmula; saída: LaTeX."""
import threading
from pathlib import Path

PASTA_WTEX = Path(__file__).resolve().parent.parent / 'modelos_ocr' / 'texteller'
_RAIZ = Path(__file__).resolve().parent.parent
PASTA_TEXANALYST = next((p for p in (_RAIZ / 'texanalyst' / 'modelos_ocr' / 'texteller', _RAIZ.parent / 'Leitor de Enunciados' / 'modelos_ocr' / 'texteller') if p.is_dir()),
                        _RAIZ / 'texanalyst' / 'modelos_ocr' / 'texteller')
PASTA = PASTA_WTEX
REPO = 'OleehyO/TexTeller'
ARQUIVOS = ['encoder_model.onnx', 'decoder_model_merged.onnx', 'tokenizer.json', 'config.json', 'generation_config.json']
TAM = 448
MEDIA, DESVIO = 0.9545467, 0.15394445
_modelo = None
_trava = threading.Lock()


def pasta():
    """a pasta com o modelo completo: a do WTeX; senão a do TexAnalyst (evita guardar 1,25 GB duas vezes)"""
    for p in (PASTA_WTEX, PASTA_TEXANALYST):
        if all((p / a).exists() for a in ARQUIVOS):
            return p
    return PASTA_WTEX


def disponivel():
    return all((pasta() / a).exists() for a in ARQUIVOS)


def prepara(img, modo='pad'):
    """BGR -> 1x1x448x448 (cinza, normalizado). pad: apara a borda branca, reduz se passar de 448 e completa com branco (canto superior esquerdo, como o original); squash: estica."""
    import cv2
    import numpy as np
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    if modo == 'squash':
        im = cv2.resize(g, (TAM, TAM), interpolation=cv2.INTER_AREA if max(g.shape) > TAM else cv2.INTER_CUBIC)
    else:
        ys, xs = np.where(g < 200)
        if len(xs):                                   # apara a margem branca (o treino foi feito com fórmulas coladas na borda)
            g = g[max(ys.min() - 2, 0):ys.max() + 3, max(xs.min() - 2, 0):xs.max() + 3]
        h, w = g.shape
        k = min(1.0, TAM / w, TAM / h)
        if k < 1:
            g = cv2.resize(g, (max(1, int(w * k)), max(1, int(h * k))), interpolation=cv2.INTER_AREA)
        im = np.full((TAM, TAM), 255, np.uint8)
        im[:g.shape[0], :g.shape[1]] = g
    x = (im.astype(np.float32) / 255.0 - MEDIA) / DESVIO
    return x[None, None]


def limpa(s):
    """o TexTeller embrulha a fórmula em \[ … \] (ou $$ … $$): tira o invólucro"""
    import re
    s = s.strip()
    for a, b in (('\[', '\]'), ('$$', '$$'), ('$', '$')):
        if s.startswith(a) and s.endswith(b) and len(s) >= len(a) + len(b):
            s = s[len(a):len(s) - len(b)].strip()
            break
    return re.sub(r'\s+', ' ', s)


class _TexTeller:
    def __init__(self):
        import json
        import onnxruntime as ort
        from tokenizers import Tokenizer
        if not disponivel():
            raise RuntimeError('O modelo TexTeller não está instalado (baixe em Motores de OCR).')
        PASTA = pasta()
        op = ort.SessionOptions()
        op.intra_op_num_threads = 4
        self.enc = ort.InferenceSession(str(PASTA / 'encoder_model.onnx'), op, providers=['CPUExecutionProvider'])
        self.dec = ort.InferenceSession(str(PASTA / 'decoder_model_merged.onnx'), op, providers=['CPUExecutionProvider'])
        self.tok = Tokenizer.from_file(str(PASTA / 'tokenizer.json'))
        g = json.loads((PASTA / 'generation_config.json').read_text(encoding='utf-8'))
        self.bos, self.eos = g['bos_token_id'], g['eos_token_id']
        self.entradas = [i.name for i in self.dec.get_inputs()]
        self.saidas = [o.name for o in self.dec.get_outputs()]
        c = json.loads((PASTA / 'config.json').read_text(encoding='utf-8'))['decoder']
        self.cab, self.dim = c['decoder_attention_heads'], c['d_model'] // c['decoder_attention_heads']

    def le(self, img, modo='pad', max_tokens=256):
        import numpy as np
        h = self.enc.run(None, {'pixel_values': prepara(img, modo)})[0]
        vazio = np.zeros((1, self.cab, 0, self.dim), np.float32)
        passado = {n: vazio for n in self.entradas if n.startswith('past_key_values')}
        ids = [self.bos]
        for passo in range(max_tokens):
            usa = passo > 0
            ent = dict(passado)
            ent['input_ids'] = np.array([[ids[-1]] if usa else ids], dtype=np.int64)
            ent['encoder_hidden_states'] = h
            if 'use_cache_branch' in self.entradas:
                ent['use_cache_branch'] = np.array([usa])
            res = dict(zip(self.saidas, self.dec.run(None, ent)))
            n = int(res['logits'][0, -1].argmax())
            if n == self.eos:
                break
            ids.append(n)
            for nome in self.saidas:                  # present.N.decoder.key -> past_key_values.N.decoder.key
                if not nome.startswith('present'):
                    continue
                alvo = 'past_key_values' + nome[len('present'):]
                novo = res[nome]
                if '.encoder.' in nome:               # atenção cruzada: só o 1º passo traz o conteúdo
                    if novo.shape[0] > 0 and novo.shape[2] > 1:
                        passado[alvo] = novo
                elif usa and novo.shape[2] <= passado[alvo].shape[2]:     # a saída traz só o token novo: acrescenta
                    passado[alvo] = np.concatenate([passado[alvo], novo], axis=2)
                else:
                    passado[alvo] = novo
        s = self.tok.decode(ids[1:], skip_special_tokens=True).strip()
        return limpa(s)


def latex(img_bgr, modo='pad'):
    global _modelo
    with _trava:
        if _modelo is None:
            _modelo = _TexTeller()
        return _modelo.le(img_bgr, modo)
