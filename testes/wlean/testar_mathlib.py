"""os modelos com Mathlib, um de cada vez, com o Lean real. Para no primeiro que passar do tempo (não faz sentido insistir sem memória).
  python testar_mathlib.py [id_do_modelo ...]"""
import os
import sys
import tempfile
import time
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
RAIZ = Path(__file__).resolve().parents[2]
os.environ['WTEX_DADOS'] = tempfile.mkdtemp(prefix='wtex_ml_')
os.environ['WTEX_ELAN'] = str(RAIZ / 'dados' / 'wlean' / 'elan')
os.environ['WTEX_MATHLIB'] = str(RAIZ / 'dados' / 'wlean' / 'mathlib')
sys.path.insert(0, str(RAIZ / 'app'))
import wlean  # noqa: E402

pedidos = sys.argv[1:]
falhas = 0
for m in [x for x in wlean.modelos(False) if x.get('mathlib') and (not pedidos or x['id'] in pedidos)]:
    t = time.time()
    r = wlean.verifica(m['codigo'], tempo=420)
    bom = r.get('ok') and r.get('erros') == 0 and r.get('sorries') == 0
    falhas += not bom
    print('%s %-26s %5.0fs %s' % ('ok    ' if bom else 'FALHOU', m['id'], time.time() - t, '' if bom else (r.get('erro') or [i['msg'][:260] for i in r.get('itens', [])][:3])), flush=True)
    if not r.get('ok'):
        print('parando: sem terminar no tempo, os próximos também não terminariam')
        break
if not pedidos:
    t = time.time()
    r = wlean.verifica('import Mathlib.Data.Real.Basic\nimport Mathlib.Tactic.NormNum\nexample : (2 : ℝ) + 2 = 5 := by norm_num\n', tempo=420)
    bom = r.get('ok') and r.get('erros', 0) > 0
    falhas += not bom
    print('%s prova falsa com Mathlib é recusada  %.0fs %s' % ('ok    ' if bom else 'FALHOU', time.time() - t, r.get('erro', '')))
print('%d falha(s)' % falhas)
sys.exit(1 if falhas else 0)
