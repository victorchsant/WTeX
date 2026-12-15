"""Mede o OCR de fórmulas contra o gabarito.  Uso: python mede_ocr.py <cm|times> [n_max]
Grava C:\\wtex_t\\ocr_gab\\<fonte>\\resultado.json (bruto do pix2tex, pós-limpeza, pontuação) e imprime o resumo.
A camada de texto do PDF do gabarito vira a "referência" (como num PDF digital de verdade)."""
import sys, json, time, re
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'app'))
sys.path.insert(0, str(Path(__file__).parent))
import numpy as np, cv2
import ocr_pdf as O
from metrica import normaliza, tokens, dist_edicao

FONTE = sys.argv[1] if len(sys.argv) > 1 else 'cm'
NMAX = int(sys.argv[2]) if len(sys.argv) > 2 else 10 ** 6
RAIZ = Path('C:/wtex_t/ocr_gab') / FONTE
gab = json.loads((RAIZ / 'gabarito.json').read_text(encoding='utf-8'))[:NMAX]
import pdfplumber
pdf = pdfplumber.open(str(RAIZ / 'g.pdf'))
res = []
t0 = time.time()
for g in gab:
    img = cv2.imdecode(np.fromfile(str(RAIZ / g['png']), dtype=np.uint8), cv2.IMREAD_COLOR)
    pg = pdf.pages[g['id'] - 1]
    ref = ''.join(c['text'] for c in sorted((c for c in pg.chars if c['text'].strip()), key=lambda c: (round(c['top'] / 3), c['x0'])))
    t = time.time()
    tex, p = O.latex_formula(img, ref)
    c = list(O.latex_formula.ultimas)
    bruto = c[0][0] if c else ''
    r = {'id': g['id'], 'gold': g['latex'], 'bruto': bruto, 'saida': tex, 'p': p, 's': round(time.time() - t, 1), 'ref': ref}
    res.append(r)
    ok = normaliza(tex) == normaliza(g['latex'])
    print(f"{g['id']:3d} {'OK ' if ok else 'ERR'} {r['s']:4.1f}s  {tex[:70]}", flush=True)
(RAIZ / 'resultado.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
n = len(res)
for nome, chave in (('bruto pix2tex', 'bruto'), ('pipeline (limpeza+hipóteses)', 'saida')):
    exato = sum(normaliza(r[chave]) == normaliza(r['gold']) for r in res)
    ed = np.mean([dist_edicao(tokens(r[chave]), tokens(r['gold'])) / max(1, len(tokens(r['gold']))) for r in res])
    print(f'{nome:32s} exato {exato}/{n} = {100 * exato / n:.0f}%   distância de edição média {100 * ed:.1f}%')
print(f'tempo total {time.time() - t0:.0f}s')
