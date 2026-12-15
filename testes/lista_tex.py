"""Sorteia .tex do Desktop (com \\begin{document}, > 4 KB) para o teste de robustez do WTeX; grava web/_amostra.json (apague depois)."""
import json
import os
import random
from pathlib import Path

raiz = Path.home() / 'Desktop'
achados = []
for d, subs, arqs in os.walk(raiz):
    if 'WTeX' in d or 'node_modules' in d or d.count(os.sep) - str(raiz).count(os.sep) > 7:
        subs[:] = []
        continue
    for a in arqs:
        if a.lower().endswith('.tex'):
            p = Path(d) / a
            try:
                if p.stat().st_size > 4096 and b'\\begin{document}' in p.read_bytes():
                    achados.append(str(p))
            except OSError:
                pass
random.seed(7)
random.shuffle(achados)
amostra = achados[:70]
Path(__file__).resolve().parent.parent.joinpath('app', 'web', '_amostra.json').write_text(json.dumps(amostra, ensure_ascii=False), encoding='utf-8')
print(len(achados), 'candidatos;', len(amostra), 'sorteados')
