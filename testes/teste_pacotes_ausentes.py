"""Teste dos pacotes LaTeX ausentes: precisa de um MiKTeX/TeX Live com pacotes pequenos NÃO instalados (12many e a4wide).
Mostra o que o WTeX diria; só instala com `--instalar` (aí instala de verdade os dois pacotes pequenos)."""
import os, sys, time, shutil
from pathlib import Path
base = Path(__file__).resolve().parent / 'tmp_pk'
shutil.rmtree(base, ignore_errors=True); (base / 'dados').mkdir(parents=True)
os.environ['WTEX_DADOS'] = str(base / 'dados')
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'app'))
import servidor as S

doc = base / 'doc.tex'
texto = '\\documentclass{article}\n\\usepackage{12many}\n\\usepackage{a4wide}\n\\begin{document}\nOlá, mundo.\n\\end{document}\n'
doc.write_text(texto, encoding='utf-8')
d = S.distribuicao_tex(); print('distribuição:', d and d['tipo'])
t = time.time(); r = S.compilar(str(doc), texto)
print('compilou:', r['ok'], '| %.1fs' % (time.time() - t))
print('erro:', (r.get('erro') or '').splitlines()[:2])
print('faltando:', r.get('faltando'), '| pode_instalar:', r.get('pode_instalar'))
if '--instalar' in sys.argv and r.get('faltando'):
    t = time.time(); i = S.instala_pacotes([x['pacote'] for x in r['faltando']]); print('instalação:', i['ok'], '| %.1fs' % (time.time() - t)); print(i['saida'][-300:])
    t = time.time(); r2 = S.compilar(str(doc), texto); print('recompilou:', r2['ok'], '| %.1fs' % (time.time() - t), '| faltando:', r2.get('faltando'))
