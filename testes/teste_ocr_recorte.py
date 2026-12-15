# -*- coding: utf-8 -*-
"""OCR de um trecho com seleção JUSTA em volta da equação (num PDF digital inventado). Antes a equação saía aos pedaços, perdia o fim
ou levava ~13 s. Confere também as setas (\\overrightarrow, \\longrightarrow) e que prosa com fórmulas continua sendo texto.
Pula se faltar o pdflatex, o TexAnalyst ou as bibliotecas do OCR."""
import glob
import json
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
W = Path(__file__).resolve().parent.parent
base = Path(tempfile.mkdtemp(prefix='wtex_ocr_'))
os.environ.setdefault('WTEX_DADOS', str(base / 'dados'))
Path(os.environ['WTEX_DADOS']).mkdir(parents=True, exist_ok=True)
sys.path.insert(0, str(W / 'app'))

# (nome, LaTeX do bloco, trechos que TÊM de aparecer no resultado)
CASOS = [
    ('seta sobre a letra', r'\[ \frac{1}{2}\Delta_g\big(g(u,u)\big) = g(\overrightarrow{\Delta}u,u) + g(\nabla u,\nabla u). \]', [r'\frac{1}{2}\Delta_g', r'\overrightarrow{\Delta}', r'\nabla u']),
    ('integral e soma', r'\[ \int_0^1 \frac{x^{k}}{1+x^2}\,dx \le \sum_{n=1}^{\infty}\frac{1}{n^2} = \frac{\pi^2}{6}. \]', [r'\int_0^1', r'\sum_{n=1}^\infty', r'\frac{\pi^2}{6}']),
    ('normas', r'\[ \|u\|_{L^p(\mathbb{R}^n)} \le C\,\|\nabla u\|_{L^q(\mathbb{R}^n)}^{\theta}\,\|u\|_{L^r}^{1-\theta}. \]', [r'\mathbb{R}^n', r'\nabla u', r'1-\theta']),
    ('equação curta', r'\[ a^2 + b^2 = c^2 \]', ['a^2+b^2=c^2']),
    ('limite', r'\[ \lim_{n\to\infty} \Big(1+\frac{1}{n}\Big)^n = e \]', [r'\lim', r'\frac{1}{n}', '=e']),
    ('duas linhas', r'\begin{align*} f(x) &= x^2 + 2x + 1 \\ g(x) &= \int_0^x f(t)\,dt \end{align*}', [r'\begin{aligned}', '2x+1', r'\int_0^x']),
    ('setas comuns', r'\[ A \to B \longrightarrow C, \qquad \overrightarrow{AB} + \overleftarrow{CD} = 0 \]', [r'\longrightarrow', r'\overrightarrow{AB}', r'\overleftarrow{CD}']),
    ('prosa continua texto', r'Let $u \in H^1(M)$ and $v \ge 0$ be such that $\|u\|_{2} \le C$ holds for every $t > 0$.', ['Let $u', 'be such that', 'holds for every']),
]

try:
    import pdfplumber
    import ocr_pdf
    import servidor as S
    exe = S.achar('pdflatex')
    if not exe:
        raise ImportError('pdflatex')
    ocr_pdf._leitor()
except Exception as e:
    print('(OCR não disponível aqui: teste pulado -- %s)' % str(e)[:100]); shutil.rmtree(base, ignore_errors=True); sys.exit(0)

falhas = 0
try:
    corpo = '\n'.join('\\noindent MARCA%d inicio.\n\n\\vspace{3mm}\n%s\n\n\\vspace{3mm}\\noindent MARCA%d fim.\n\\vspace{6mm}\n' % (i, c[1], i) for i, c in enumerate(CASOS))
    (base / 'e.tex').write_text('\\documentclass{article}\n\\usepackage{amsmath,amssymb}\n\\usepackage[paperheight=40cm,margin=2cm]{geometry}\n\\begin{document}\n' + corpo + '\\end{document}\n', encoding='utf-8')
    extra = ['--disable-installer'] if 'miktex' in exe.lower() else []
    subprocess.run([exe] + extra + ['-interaction=nonstopmode', 'e.tex'], cwd=str(base), capture_output=True, timeout=200)
    pdf = base / 'e.pdf'
    with pdfplumber.open(str(pdf)) as doc:
        pg = doc.pages[0]; LW, LH, chars, linhas = pg.width, pg.height, pg.chars, pg.extract_text_lines()
    marcas = {x['text'].replace(' ', ''): x for x in linhas if 'MARCA' in x['text'].replace(' ', '')}
    for i, (nome, _tex, esperados) in enumerate(CASOS):
        a = next(x for k, x in marcas.items() if k.startswith('MARCA%dinicio' % i))['bottom']
        b = next(x for k, x in marcas.items() if k.startswith('MARCA%dfim' % i))['top']
        d = [c for c in chars if a + 1 < c['top'] and c['bottom'] < b - 1]
        caixa = (min(c['x0'] for c in d) - 3, min(c['top'] for c in d) - 2, max(c['x1'] for c in d) + 3, max(c['bottom'] for c in d) + 2)          # seleção JUSTA
        r = ocr_pdf.ler_regiao(str(pdf), 1, (caixa[0] / LW, caixa[1] / LH, caixa[2] / LW, caixa[3] / LH), 'auto')
        tex = r['tex'].replace(' ', '')
        faltam = [e for e in esperados if e.replace(' ', '') not in tex]
        pedacos = nome != 'prosa continua texto' and not r['tex'].lstrip().startswith('\\[')
        ruim = bool(faltam) or pedacos
        falhas += ruim
        print('%-7s %-22s %s' % ('FALHOU' if ruim else 'ok', nome, ('faltou %s | %s' % (faltam, r['tex'][:200])) if ruim else ''))
except OSError as e:
    print('FALHOU', e); falhas += 1
finally:
    shutil.rmtree(base, ignore_errors=True)
print('OCR de recorte: %d caso(s), %d falha(s)' % (len(CASOS), falhas))
sys.exit(1 if falhas else 0)
