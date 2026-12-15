"""Mede a reconstrução por GEOMETRIA (ocr_geom) contra o gabarito: cobertura (quantas a geometria aceita) e acerto nas aceitas.
Uso: python mede_geom.py [cm|times] [-v]    (-v mostra cada erro/recusa)"""
import sys, json, re
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'app'))
sys.path.insert(0, str(Path(__file__).parent))
import pdfplumber
import ocr_pdf as O
import ocr_geom as G
from metrica import tokens, dist_edicao

FONTE = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith('-') else 'cm'
VERB = '-v' in sys.argv
O._leitor()
RAIZ = Path('C:/wtex_t/ocr_gab') / FONTE
gab = json.loads((RAIZ / 'gabarito.json').read_text(encoding='utf-8'))
pdf = pdfplumber.open(str(RAIZ / 'g.pdf'))
n = aceitas = exatas = 0
ed = 0.0
for g in gab:
    pg = pdf.pages[g['id'] - 1]
    chars = [c for c in pg.chars if c['text'].strip()]
    regras = O.regras_da_pagina(pg)
    if not chars:
        continue
    caixa = (min(c['x0'] for c in chars) - 1, min(c['top'] for c in chars) - 1, max(c['x1'] for c in chars) + 1, max(c['bottom'] for c in chars) + 1)
    n += 1
    try:
        tex = G._latex(chars, regras, caixa, float(pg.height))
        motivo = ''
    except G.Nao as e:
        tex, motivo = None, str(e)
    except Exception as e:
        tex, motivo = None, 'ERRO ' + repr(e)
    if tex is None:
        if VERB:
            print(f"{g['id']:3d} RECUSOU ({motivo})  {g['latex'][:60]}")
        continue
    aceitas += 1
    ok = tokens(tex) == tokens(g['latex'])
    exatas += ok
    ed += dist_edicao(tokens(tex), tokens(g['latex'])) / max(1, len(tokens(g['latex'])))
    if VERB and not ok:
        print(f"{g['id']:3d} ERRADO  G: {g['latex'][:70]}\n          S: {tex[:70]}")
print(f'{FONTE}: aceitas {aceitas}/{n} ({100 * aceitas / n:.0f}%)   exatas entre as aceitas {exatas}/{max(1, aceitas)} = {100 * exatas / max(1, aceitas):.0f}%   distância média (aceitas) {100 * ed / max(1, aceitas):.1f}%   exatas no total {100 * exatas / n:.0f}%')
