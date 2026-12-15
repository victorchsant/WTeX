"""Comparativo de modelos e pré-processamento de OCR de fórmulas no gabarito (cm + times).
Uso: python compara_modelos.py [variante ...]      (sem argumentos: todas)  -> C:\\wtex_t\\ocr_gab\\comparativo\\<variante>.json
Depois: python compara_modelos.py --relatorio   (tabela final: exato, distância de edição, segundos/fórmula; bruto e com ocr_corrige)"""
import sys, json, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'app'))
sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
import cv2
from metrica import tokens, dist_edicao

SAIDA = Path('C:/wtex_t/ocr_gab/comparativo'); SAIDA.mkdir(parents=True, exist_ok=True)
FONTES = ['cm', 'times']


def carrega():
    out = []
    for f in FONTES:
        for g in json.loads((Path('C:/wtex_t/ocr_gab') / f / 'gabarito.json').read_text(encoding='utf-8')):
            img = cv2.imdecode(np.fromfile(str(Path('C:/wtex_t/ocr_gab') / f / g['png']), dtype=np.uint8), cv2.IMREAD_COLOR)
            out.append({'fonte': f, 'id': g['id'], 'gold': g['latex'], 'img': img})
    return out


def margem(img, m):
    return cv2.copyMakeBorder(img, m, m, m, m, cv2.BORDER_CONSTANT, value=(255, 255, 255))


def escala(img, k):
    return cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC if k > 1 else cv2.INTER_AREA)


def otsu(img):
    g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    _, b = cv2.threshold(g, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    return cv2.cvtColor(b, cv2.COLOR_GRAY2BGR)


def nitidez(img):
    bl = cv2.GaussianBlur(img, (0, 0), 1.2)
    return cv2.addWeighted(img, 1.6, bl, -0.6, 0)


PRE = {
    'base': lambda im: margem(im, 14), 'm6': lambda im: margem(im, 6), 'm28': lambda im: margem(im, 28), 'x0.75': lambda im: margem(escala(im, 0.75), 14),
    'x1.5': lambda im: margem(escala(im, 1.5), 14), 'x2': lambda im: margem(escala(im, 2.0), 14), 'otsu': lambda im: margem(otsu(im), 14), 'nitido': lambda im: margem(nitidez(im), 14),
}
MODELOS = {}          # variante -> função(img) -> latex


def monta(nome):
    if nome.startswith('pix_'):
        import ocr_pdf as O
        O._leitor(); ocr = O._mods['ocr']
        pre = PRE[nome[4:]]
        return lambda im: ocr.latex(O._png(pre(im)))
    if nome.startswith('tt_'):          # TexTeller (ONNX), no TexAnalyst
        sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parents[3] / 'Leitor de Enunciados' / 'app'))
        import ocr_texteller as TT
        modo = nome[3:]
        return lambda im: TT.latex(im, modo)
    from mfr_onnx import MFR
    pasta, modo = {'mfr15_squash': ('mfr15', 'squash'), 'mfr15_pad': ('mfr15', 'pad'), 'mfr15_padc': ('mfr15', 'padc'), 'mfr15_m14pad': ('mfr15', 'padc'), 'mfr_squash': ('mfr', 'squash'), 'mfr_padc': ('mfr', 'padc')}[nome]
    m = MFR('C:/wtex_t/modelos/' + pasta)
    if nome == 'mfr15_m14pad':
        return lambda im: m.le(margem(im, 14), modo)
    return lambda im: m.le(im, modo)


def roda(nome, dados):
    f = monta(nome)
    out, t0 = [], time.time()
    for d in dados:
        t = time.time()
        try:
            s = f(d['img'])
        except Exception as e:
            s = ''
        out.append({'fonte': d['fonte'], 'id': d['id'], 'gold': d['gold'], 'saida': s, 's': round(time.time() - t, 2)})
        if len(out) % 30 == 0:
            print(nome, len(out), '/', len(dados), flush=True)
    (SAIDA / (nome + '.json')).write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')
    print(f'{nome}: {len(out)} em {time.time() - t0:.0f}s', flush=True)


def relatorio():
    import ocr_pdf as O, ocr_corrige as C
    linhas = []
    for arq in sorted(SAIDA.glob('*.json')):
        r = json.loads(arq.read_text(encoding='utf-8'))
        for rotulo, fn in (('bruto', lambda x: x), ('+corrige', lambda x: C.corrige_formula(O.limpa_formula(x), ''))):
            ex = ed = 0
            for x in r:
                s, g = tokens(fn(x['saida'])), tokens(x['gold'])
                ex += s == g
                ed += dist_edicao(s, g) / max(1, len(g))
            linhas.append((arq.stem, rotulo, ex, len(r), 100 * ex / len(r), 100 * ed / len(r), sum(x['s'] for x in r) / len(r)))
    print(f"{'variante':16s} {'saída':9s} {'exatas':>10s} {'%':>5s} {'dist.edição':>11s} {'s/fórmula':>9s}")
    for n, rot, ex, tot, pc, ed, s in sorted(linhas, key=lambda l: (-l[4], l[5])):
        print(f'{n:16s} {rot:9s} {ex:4d}/{tot:<5d} {pc:5.0f} {ed:10.1f}% {s:9.2f}')


if __name__ == '__main__':
    if '--relatorio' in sys.argv:
        import ocr_pdf as O
        O._leitor(); relatorio()
    else:
        nomes = [a for a in sys.argv[1:]] or ['pix_base', 'pix_m6', 'pix_m28', 'pix_x0.75', 'pix_x1.5', 'pix_x2', 'pix_otsu', 'pix_nitido', 'mfr15_squash', 'mfr15_padc', 'mfr15_m14pad', 'mfr_squash']
        dados = carrega()
        for n in nomes:
            roda(n, dados)
