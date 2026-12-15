# -*- coding: utf-8 -*-
"""O número que o Visual dá a cada rótulo de equação tem de ser o MESMO do LaTeX. Compila um documento inventado, lê o .aux e compara
com a numeração do parser. Cobre o eqnarray com linhas separadas por \\cr (o rótulo na primeira linha aponta para o número da última)."""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
W = Path(__file__).resolve().parent.parent
os.environ.setdefault('WTEX_DADOS', tempfile.mkdtemp(prefix='wtex_rot_'))
sys.path.insert(0, str(W / 'app'))

CORPO = r'''
\section{Um}
\begin{equation}\label{antes} a = b \end{equation}
\begin{eqnarray}\label{crTopo}
x &=& y + z \cr
&& + w \cr
&=& v.
\end{eqnarray}
Texto citando \eqref{crTopo}.
\begin{eqnarray}\label{todas}
p &=& q \\
r &=& s \label{segunda}
\end{eqnarray}
\begin{eqnarray}
m &=& n \label{semNumero} \nonumber\\
&=& o \label{ultima}
\end{eqnarray}
\begin{eqnarray}\label{crMeio}
f &=& g \cr
&=& h \label{noFim}
\end{eqnarray}
\begin{eqnarray}
c &=& d \cr
&=& e \label{soFim}
\end{eqnarray}
\begin{align}
u &= 1 \label{al1}\\
v &= 2 \label{al2}
\end{align}
\begin{equation}\label{depois} c = d \end{equation}
'''
DOC = '\\documentclass{article}\n\\usepackage{amsmath,amssymb}\n\\begin{document}\n' + CORPO + '\\end{document}\n'

tmp = Path(tempfile.mkdtemp(prefix='wtex_rot_tex_'))
falhas = 0
try:
    (tmp / 'r.tex').write_text(DOC, encoding='utf-8')
    import servidor as S
    exe = S.achar('pdflatex')
    if not exe:
        print('(pdflatex não encontrado: teste pulado)'); sys.exit(0)
    extra = ['--disable-installer'] if 'miktex' in exe.lower() else []
    subprocess.run([exe] + extra + ['-interaction=nonstopmode', 'r.tex'], cwd=str(tmp), capture_output=True, timeout=200)
    aux = (tmp / 'r.aux').read_text(encoding='utf-8', errors='replace')
    latex = {m.group(1): m.group(2) for m in re.finditer(r'\\newlabel\{([^}]+)\}\{\{([^}]*)\}', aux)}
    js = "const P=require(process.argv[1]);const d=P.parse(require('fs').readFileSync(process.argv[2],'utf8'));P.numerar(d);console.log(JSON.stringify(d.labels))"
    r = subprocess.run(['node', '-e', js, str(W / 'app/web/parser.js'), str(tmp / 'r.tex')], capture_output=True, text=True, encoding='utf-8', timeout=60)
    nosso = {k: str(v['texto']) for k, v in json.loads(r.stdout).items()}
    for nome in ('antes', 'crTopo', 'todas', 'segunda', 'semNumero', 'ultima', 'crMeio', 'noFim', 'soFim', 'al1', 'al2', 'depois'):
        bate = nome in latex and nosso.get(nome) == latex[nome]
        falhas += not bate
        print('%-7s %-10s LaTeX %-4s WTeX %s' % ('ok' if bate else 'FALHOU', nome, latex.get(nome), nosso.get(nome)))
finally:
    shutil.rmtree(tmp, ignore_errors=True)
print('rótulos de equação: %d falha(s)' % falhas)
sys.exit(1 if falhas else 0)
