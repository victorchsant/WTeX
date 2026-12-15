"""Testes sem instalar nada: leitura do documento e do log, e o caso 'sem LaTeX'."""
import os, sys, tempfile
from pathlib import Path
base = Path(__file__).resolve().parent / 'tmp_unit'; (base / 'dados').mkdir(parents=True, exist_ok=True)
os.environ['WTEX_DADOS'] = str(base / 'dados')
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'app'))
import servidor as S

# \usepackage / \documentclass / temas (sem comentários)
doc = '\\documentclass[12pt]{abntex2}\n\\usepackage[utf8]{inputenc}\n% \\usepackage{comentado}\n\\usepackage{amsmath, tikz}\n\\usetheme{Madrid}\\usecolortheme{beaver}\n'
esperado = ['abntex2.cls', 'inputenc.sty', 'amsmath.sty', 'tikz.sty', 'beamerthemeMadrid.sty', 'beamercolorthemebeaver.sty']
achado = S.arquivos_do_documento(doc)
assert achado == esperado, achado
print('arquivos do documento ok:', achado)

# log: só arquivos de pacote (não dados do usuário)
log = "! LaTeX Error: File `x.sty' not found.\n! LaTeX Error: File `dados.csv' not found.\n! I can't find file `fonte.tfm'.\n! LaTeX Error: File `x.sty' not found.\n"
ausentes = S.arquivos_ausentes_no_log(log)
assert ausentes == ['x.sty', 'fonte.tfm'], ausentes
print('log ok:', ausentes)

# sem LaTeX nenhum: mensagem própria e marca sem_tex (a tela mostra o link para baixar o MiKTeX)
original = S.achar
S.achar = lambda e: None
r = S.compilar(str(base / 'x.tex'), '\\documentclass{article}\\begin{document}x\\end{document}')
S.achar = original
assert r.get('sem_tex') and not r['ok'], r
print('sem LaTeX ok:', r['erro'][:70])

# nomes de pacote suspeitos nunca chegam ao instalador
S.achar = lambda e: None
assert S.instala_pacotes(['a; calc', '../x', ''])['ok'] is False
S.achar = original
print('instalador recusa nomes inválidos ok')
