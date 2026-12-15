"""Mede os motores nas fórmulas com \\begin{cases} (cases.txt).  Uso: python mede_cases.py [cm] [texteller|mfr ...]
Mostra bruto -> pós-processado -> certo; grava C:\\wtex_t\\ocr_gab\\cases_<fonte>\\resultado_<motor>.json"""
import sys, json, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'app'))
sys.path.insert(0, str(Path(__file__).parent))
import numpy as np, cv2
import ocr_texteller, ocr_mfr
from ocr_pos import pos
from metrica import normaliza

args = sys.argv[1:]
FONTE = args[0] if args and args[0] in ('cm', 'times') else 'cm'
motores = [a for a in args if a in ('texteller', 'mfr')] or ['texteller', 'mfr']
RAIZ = Path('C:/wtex_t/ocr_gab') / ('cases_' + FONTE)
gab = json.loads((RAIZ / 'gabarito.json').read_text(encoding='utf-8'))
for motor in motores:
    res, ok = [], 0
    for g in gab:
        img = cv2.imdecode(np.fromfile(str(RAIZ / g['png']), dtype=np.uint8), cv2.IMREAD_COLOR)
        t0 = time.time()
        try:
            bruto = ocr_texteller.latex(img, 'pad') if motor == 'texteller' else ocr_mfr.latex(img, 'squash')
        except Exception as e:
            bruto = 'ERRO ' + str(e)
        saida = pos(bruto, motor, '')
        certo = normaliza(saida) == normaliza(g['latex'])
        ok += certo
        res.append({'id': g['id'], 'gold': g['latex'], 'bruto': bruto, 'saida': saida, 'ok': certo, 's': round(time.time() - t0, 1)})
        print(f"[{motor}] {g['id']:02d} {'OK ' if certo else 'ERR'} {res[-1]['s']}s")
        if not certo:
            print('    gold :', g['latex']); print('    bruto:', bruto); print('    saida:', saida)
    print(f'=== {motor}: {ok}/{len(gab)} exatos')
    (RAIZ / f'resultado_{motor}.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
