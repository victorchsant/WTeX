"""Compila um documento inventado com quebras CRLF e \\usepackage[..] / {geometry} em linhas seguidas.
Antes da correção (write_text -> \\r\\r\\n) dava 'Paragraph ended before \\@fileswith@ptions was complete'."""
import os, sys, tempfile, time
from pathlib import Path

tmp = Path(__file__).resolve().parent / 'tmp_compilar'      # nome curto do %TEMP% (VCTOR~1) quebra o TeX por causa do ~
import shutil
shutil.rmtree(tmp, ignore_errors=True)
tmp.mkdir()
os.environ['WTEX_DADOS'] = str(tmp / 'dados')
sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'app'))
import servidor as S

doc = tmp / 'doc'
doc.mkdir()
caminho = str(doc / 'exemplo_crlf.tex')
texto = ('\\documentclass{article}\n\\usepackage[lmargin=2cm,rmargin=2cm]\n{geometry}\n'
         '\\begin{document}\nOlá, mundo. Veja \\ref{a}.\\label{a}\n\\end{document}\n').replace('\n', '\r\n')

t = time.time()
r = S.compilar(caminho, texto)
print('1) CRLF  ok =', r['ok'], '| %.1fs' % (time.time() - t), '|', r['erro'][:120])
dados = (S.DADOS / 'build' / S.chave(caminho) / 'wtex.tex').read_bytes()
print('   bytes \\r\\r\\n no wtex.tex:', dados.count(b'\r\r\n'), '(esperado 0)')

# auxiliares de outro editor ao lado do .tex
(doc / 'exemplo_crlf.aux').write_text('\\relax \\newlabel{a}{{1}{1}}\n', encoding='utf-8')
(doc / 'exemplo_crlf.bbl').write_text('% bbl de teste\n', encoding='utf-8')
caminho2 = str(doc / 'outro.tex')
(doc / 'outro.aux').write_text('\\relax\n', encoding='utf-8')
(doc / 'outro.bbl').write_text('% bbl\n', encoding='utf-8')
r2 = S.compilar(caminho2, '\\documentclass{article}\\begin{document}Oi\\end{document}\n')
b2 = S.DADOS / 'build' / S.chave(caminho2)
print('2) auxiliares copiados: aux =', (b2 / 'wtex.aux').exists(), '| bbl =', (b2 / 'wtex.bbl').exists(), '| ok =', r2['ok'])
import shutil
shutil.rmtree(tmp, ignore_errors=True)
