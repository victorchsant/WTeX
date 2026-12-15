"""Gera o gabarito do OCR de fórmulas: compila cada fórmula de formulas.txt (uma por página), recorta a tinta e guarda (imagem, LaTeX certo).
Uso (com o Python do TexAnalyst):  python gera_gabarito.py [cm|times]   -> saída em C:\\wtex_t\\ocr_gab\\<fonte>\\ (png + gabarito.json)"""
import sys, subprocess, json, shutil
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'app'))
import numpy as np, cv2
import ocr_pdf as O

FONTE = sys.argv[1] if len(sys.argv) > 1 else 'cm'
RAIZ = Path('C:/wtex_t/ocr_gab') / ('cases_' + FONTE)
PDFLATEX = Path.home() / 'AppData/Local/Programs/MiKTeX/miktex/bin/x64/pdflatex.exe'
PACOTE = {'cm': '', 'times': '\\usepackage{mathptmx}\n'}[FONTE]

formulas = [l.strip() for l in (Path(__file__).parent / 'cases.txt').read_text(encoding='utf-8').splitlines() if l.strip() and not l.startswith('%')]
RAIZ.mkdir(parents=True, exist_ok=True)
corpo = ''.join(f'\\[ {f} \\]\n\\clearpage\n' for f in formulas)
tex = ('\\documentclass[12pt]{article}\n\\usepackage{amsmath,amssymb,mathtools}\n' + PACOTE + '\\usepackage[paperwidth=21cm,paperheight=10cm,margin=2cm]{geometry}\n\\pagestyle{empty}\n\\begin{document}\n' + corpo + '\\end{document}\n')
(RAIZ / 'g.tex').write_text(tex, encoding='utf-8')
r = subprocess.run([str(PDFLATEX), '--disable-installer', '-interaction=nonstopmode', '-halt-on-error', 'g.tex'], cwd=RAIZ, capture_output=True)
if not (RAIZ / 'g.pdf').exists():
    print(r.stdout.decode('utf-8', 'ignore')[-1500:]); sys.exit(1)
import pypdfium2 as pdfium
n = len(pdfium.PdfDocument(str(RAIZ / 'g.pdf')))
print(n, 'páginas para', len(formulas), 'fórmulas')
gab = []
for i, f in enumerate(formulas, 1):
    img = O.renderiza(RAIZ / 'g.pdf', i, 200)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    ys, xs = np.where(gray < 200)
    if len(ys) == 0:
        continue
    y0, y1, x0, x1 = max(0, ys.min() - 8), ys.max() + 9, max(0, xs.min() - 8), xs.max() + 9
    arq = RAIZ / f'{i:03d}.png'
    ok, buf = cv2.imencode('.png', img[y0:y1, x0:x1]); arq.write_bytes(buf.tobytes())
    gab.append({'id': i, 'png': arq.name, 'latex': f})
(RAIZ / 'gabarito.json').write_text(json.dumps(gab, ensure_ascii=False, indent=1), encoding='utf-8')
print('gabarito:', len(gab), 'recortes em', RAIZ)
