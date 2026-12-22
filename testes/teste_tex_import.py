# -*- coding: utf-8 -*-
"""Leitura de um projeto LaTeX pelo código (precisa de pdflatex e das bibliotecas do leitor de PDF)."""
import base64, io, json, os, shutil, sys, tempfile, zipfile
from pathlib import Path

if not shutil.which('pdflatex'):
    print('sem pdflatex: pulado'); sys.exit(0)
raiz = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(raiz / 'texanalyst' / 'app'))
tmp = Path(tempfile.mkdtemp())
os.environ['TEXANALYST_DADOS'] = str(tmp / 'dados')
import tex_import, refs

PROJETO = {
    'meu.sty': r'''\ProvidesPackage{meu}
\usepackage{amsmath,amsthm,amssymb}
\newtheorem{teorema}{Theorem}[section]
\newtheorem{lema}[teorema]{Lemma}
\theoremstyle{definition}\newtheorem{dfn}[teorema]{Definition}
\newtheorem*{obs}{Remark}
\newcommand{\R}{\mathbb{R}}
\newcommand{\norma}[1]{\left\|#1\right\|}''',
    'main.tex': r'''\documentclass{article}
\usepackage{meu}
\title{A Project Read From Source}\author{Test Person}
\begin{document}\maketitle
\input{capitulos/um}
\include{capitulos/dois}
\bibliographystyle{plain}\bibliography{refs}
\end{document}''',
    'capitulos/um.tex': r'''\section{Basics}
% \begin{teorema} comentado: não conta \end{teorema}
\begin{dfn}[Small space]\label{def:small} A space $X\subset\R^n$ is \emph{small} if $\norma{x}<1$ for all $x\in X$.\end{dfn}
\begin{lema}\label{lem:one} If $X$ is small as in Definition~\ref{def:small}, then
\begin{equation}\label{eq:b} \norma{x}^2 < 1. \end{equation}\end{lema}
\begin{proof} Square the inequality of \ref{def:small}, see \cite{known}.\end{proof}''',
    'capitulos/dois.tex': r'''\section{Main result}
\begin{teorema}\label{thm:main} Every small space is bounded \cite[Ch.~2]{known,other}.\end{teorema}
\begin{obs} The bound in \eqref{eq:b} is sharp.\end{obs}
\begin{proof}[Proof of Theorem \ref{thm:main}] Apply \ref{lem:one}.\end{proof}''',
    'refs.bib': r'''@article{known, author={Ana Exemplo}, title={A Known Fact About Small Spaces}, journal={J. Test}, year={2001}, doi={10.1234/known}}
@book{other, author={Bia Exemplo}, title={Another Book About Spaces}, publisher={Test Press}, year={1999}}''',
}
falhas = 0


def confere(c, nome, extra=''):
    global falhas
    falhas += not c
    print(('ok    ' if c else 'FALHA ') + nome, extra if not c else '')


z = io.BytesIO()
with zipfile.ZipFile(z, 'w') as f:
    for n, t in PROJETO.items():
        f.writestr(n, t)
    f.writestr('../fora.tex', 'x')
achados = tex_import.recebe([{'nome': 'projeto.zip', 'b64': base64.b64encode(z.getvalue()).decode()}], tmp / 'dados')
confere([a.name for a in achados] == ['main.tex'], 'zip: acha o documento principal')
confere(not list((tmp / 'dados').rglob('fora.tex')) and not (tmp / 'fora.tex').exists(), 'zip: caminho para fora é ignorado')
antes = sorted(p.name for p in achados[0].parent.rglob('*'))
pdf, n, ens, meta, avisos = tex_import.analisar(achados[0], tmp / 'dados')
confere(pdf.is_file() and n >= 1 and not avisos, 'compila o PDF', avisos)
confere(sorted(p.name for p in achados[0].parent.rglob('*')) == antes, 'nada é escrito na pasta do projeto')
resumo = [(e['tipo'], e['numero']) for e in ens]
confere(resumo == [('def', '1.1'), ('lema', '1.2'), ('teo', '2.1'), ('obs', '')], 'enunciados, tipos e números', resumo)
d, l, t, o = (ens + [{}] * 4)[:4]
confere(d.get('titulo') == 'Small space', 'título', d.get('titulo'))
confere(r'\mathbb{R}' in d['texto'] and r'\left\|x\right\|' in d['texto'] and 'emph' not in d['texto'], 'macros trocadas', d['texto'])
confere('Definition 1.1' in l['texto'] and '$$' in l['texto'] and 'label' not in l['texto'], 'referência e equação', l['texto'])
confere('Definition 1.1' in l['prova'] and '[' in l['prova'], 'prova e citação', l['prova'])
confere('Lemma 1.2' in t['prova'], 'prova indicada pelo título', t['prova'])
confere('Ch.' in t['texto'], 'citação com capítulo', t['texto'])
confere(all(e['regioes'] for e in ens), 'cada um localizado no PDF', [len(e['regioes']) for e in ens])
confere(meta.get('titulo') == 'A Project Read From Source', 'título do artigo', meta)
bib = refs.bibliografia(str(pdf))
confere(len(bib) == 2 and any(b['url'] == 'https://doi.org/10.1234/known' for b in bib) and {b['n'] for b in bib} == {'1', '2'}, 'bibliografia do .bib', bib)
marcas = [c for p in range(1, n + 1) for c in refs.citacoes(str(pdf), p)]
confere({m['n'] for m in marcas} == {'1', '2'}, 'citações clicáveis no PDF', marcas)
shutil.rmtree(tmp, ignore_errors=True)
print('falhas:', falhas)
sys.exit(1 if falhas else 0)
