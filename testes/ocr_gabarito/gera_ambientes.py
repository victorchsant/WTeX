"""Gabarito de AMBIENTES (enunciados misturando texto e equações): compila cada bloco de ambientes.txt (uma página),
guarda o PDF digital e uma versão ESCANEADA (página rasterizada, sem camada de texto).
Uso:  python gera_ambientes.py   -> C:\\wtex_t\\ocr_gab\\amb\\NN.pdf, NN_scan.pdf, NN.tex"""
import subprocess, sys
from pathlib import Path
import cv2
from PIL import Image
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'app'))
import ocr_pdf as O

RAIZ = Path('C:/wtex_t/ocr_gab/amb'); RAIZ.mkdir(parents=True, exist_ok=True)
PDFLATEX = Path.home() / 'AppData/Local/Programs/MiKTeX/miktex/bin/x64/pdflatex.exe'
blocos = [b.strip() for b in (Path(__file__).parent / 'ambientes.txt').read_text(encoding='utf-8').split('\n=====\n') if b.strip()]
PRE = ('\\documentclass[12pt]{article}\n\\usepackage[utf8]{inputenc}\n\\usepackage[T1]{fontenc}\n\\usepackage[brazil]{babel}\n\\usepackage{amsmath,amssymb,amsthm}\n'
       '\\usepackage[a4paper,margin=2.5cm]{geometry}\n\\pagestyle{empty}\n\\newtheorem{theorem}{Teorema}\n\\newtheorem{lemma}{Lema}\n\\newtheorem{proposition}{Proposição}\n'
       '\\newtheorem{corollary}{Corolário}\n\\theoremstyle{definition}\\newtheorem{definition}{Definição}\n\\begin{document}\n')
for i, b in enumerate(blocos, 1):
    nome = f'{i:02d}'
    (RAIZ / f'{nome}.tex').write_text(PRE + b + '\n\\end{document}\n', encoding='utf-8')
    r = subprocess.run([str(PDFLATEX), '--disable-installer', '-interaction=nonstopmode', '-halt-on-error', f'{nome}.tex'], cwd=RAIZ, capture_output=True)
    if not (RAIZ / f'{nome}.pdf').exists():
        print(nome, 'FALHOU', r.stdout.decode('utf-8', 'ignore')[-300:]); continue
    img = O.renderiza(RAIZ / f'{nome}.pdf', 1, 200)
    Image.fromarray(cv2.cvtColor(img, cv2.COLOR_BGR2RGB)).save(RAIZ / f'{nome}_scan.pdf', resolution=200)
print(len(blocos), 'blocos em', RAIZ)
