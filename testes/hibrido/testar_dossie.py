"""✓ Conferir (depois da trava) e o dossiê no modo híbrido, num documento inventado."""
import os
import sys
import tempfile
import threading
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
os.environ['WTEX_DADOS'] = tempfile.mkdtemp(prefix='wtex_hib_')
RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / 'app'))
import conferir as C  # noqa: E402
import dossie  # noqa: E402

falhas = []


def ok(c, n, extra=''):
    print(('  ok     ' if c else '  FALHOU ') + n, '' if c else extra)
    if not c:
        falhas.append(n)


ex = (RAIZ / 'exemplos' / 'conferir_testes.tex').read_text(encoding='utf-8')
r = C.conferir(ex)
print('✓ Conferir no exemplo do WTeX:', r['resumo'], '| cadeias', len(r['cadeias']), '| parcial', r['parcial'])
ok(r['resumo']['ok'] > 0 and r['resumo']['erro'] > 0 and all('off' in c for c in r['cadeias']), 'Conferir acha certos e errados')
res = []
ts = [threading.Thread(target=lambda: res.append(C.conferir(ex)['resumo'])) for _ in range(3)]
[t.start() for t in ts]
[t.join() for t in ts]
ok(len(res) == 3 and all(x == r['resumo'] for x in res), 'três conferências ao mesmo tempo dão o mesmo resultado', res)

TEX = r'''\documentclass{article}
\newtheorem{theorem}{Teorema}\newtheorem{lemma}{Lema}
\begin{document}
\section{A}
\begin{lemma}\label{l:conta} Para todo $x$ real, temos \[ (x+1)^2 = x^2+2x+1. \]\end{lemma}
\begin{proof} Expandindo, obtemos \[ (x+1)(x+1) = x^2+2x+1. \] \end{proof}
\begin{lemma}\label{l:erro} Para todo $x$ real, temos \[ (x-1)^2 = x^2-1. \]\end{lemma}
\begin{proof} Expandindo, obtemos \[ (x-1)(x-1) = x^2-1. \] \end{proof}
\begin{theorem}\label{t:palavras} Toda função contínua em $[0,1]$ é limitada.\end{theorem}
\begin{proof} Segue da compacidade; note que $(x+1)^2 = x^2+2x+1$. \end{proof}
\begin{theorem}\label{t:enunciado} A sequência $(x_n)$ converge.\end{theorem}
\begin{proof} Temos $(x+1)^2 = x^2+2x+1$. \end{proof}
\end{document}
'''
d = dossie.gera(TEX, None, None, {'hibrido': True})
res = d['resumo']
ok(res['sympy'] == 1, 'só o lema de conta pura é dispensado', res)
ok('-- Lema 1' in d['lean'] and 'sem esqueleto Lean' in d['lean'] and 'theorem l_conta' not in d['lean'] and d['lean'].count('theorem ') >= 3, 'esqueleto Lean sem o lema dispensado', d['lean'][-900:])
ok('Modo híbrido (SymPy)' in d['markdown'] and 'contraexemplo' in d['markdown'], 'dossiê lista o dispensado e o contraexemplo')
ok('NÃO os revise' in d['prompt'] and 'Lema 1' in d['prompt'].split('NÃO os revise')[1][:200], 'prompt pede para não revisar')
d2 = dossie.gera(TEX, None, None, {'hibrido': False})
ok(d2['resumo']['sympy'] == 0 and 'theorem l_conta' in d2['lean'] and 'Modo híbrido' not in d2['markdown'], 'desligado, nada muda')
print('\n%d falha(s)' % len(falhas))
sys.exit(1 if falhas else 0)
