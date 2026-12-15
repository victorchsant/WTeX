"""inventário de licenças pelos metadados dos pacotes instalados (com as dependências indiretas). Só leitura.
uso: python lic_local.py  [pasta_site_packages ...]   (sem pastas: usa o Python que está rodando)"""
import re
import sys
from importlib import metadata as md

sys.stdout.reconfigure(encoding='utf-8')
RAIZES = ['sympy', 'numpy', 'matplotlib', 'pillow', 'pypdfium2', 'pymupdf', 'pdfminer.six', 'pdfplumber', 'openpyxl', 'beautifulsoup4', 'ctranslate2', 'sentencepiece', 'onnxruntime',
          'tokenizers', 'huggingface-hub', 'opencv-python', 'opencv-python-headless', 'rapid-latex-ocr', 'rapidocr-onnxruntime', 'pygame', 'pygame-ce', 'playwright', 'kokoro-onnx', 'soundfile', 'manim', 'pix2tex']


def norm(n):
    return re.sub(r'[-_.]+', '-', n).lower()


dists = {}
for d in (md.distributions(path=sys.argv[1:]) if len(sys.argv) > 1 else md.distributions()):
    if d.metadata['Name']:
        dists.setdefault(norm(d.metadata['Name']), d)


def licenca(d):
    m = d.metadata
    cls = [c.split('::')[-1].strip() for c in (m.get_all('Classifier') or []) if c.startswith('License')]
    exp = m.get('License-Expression') or ''
    txt = (m.get('License') or '').strip().split('\n')[0][:80]
    return ' | '.join(x for x in (exp, '; '.join(cls), txt if not exp else '') if x) or '(sem licença nos metadados)'


vistos, fila = {}, [(norm(r), '') for r in RAIZES]
while fila:
    n, pai = fila.pop(0)
    if n in vistos or n not in dists:
        continue
    vistos[n] = pai
    for r in dists[n].requires or []:
        if 'extra ==' in r:
            continue
        fila.append((norm(re.split(r'[ <>=!~;\[(]', r)[0]), n))
for n in sorted(vistos):
    d = dists[n]
    arqs = [str(f) for f in (d.files or []) if re.search(r'(?i)(^|/)(licen[cs]e|copying|notice)', str(f))]
    print('%-26s %-12s %-22s %s%s' % (n, d.version, ('via ' + vistos[n]) if vistos[n] else 'DIRETO', licenca(d), '' if arqs else '  [sem arquivo de licença]'))
print('não instalados:', ', '.join(r for r in RAIZES if norm(r) not in dists))
