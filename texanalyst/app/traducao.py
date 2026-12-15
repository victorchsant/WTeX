"""TexAnalyst — tradução: este arquivo carrega o MESMO código do WTeX (WTeX/app/traducao.py), para os dois programas traduzirem igual.
Aqui o TexAnalyst está dentro do projeto do WTeX, em texanalyst/."""
import os
from pathlib import Path

_aqui = Path(__file__).resolve()
_w = Path(os.environ.get('WTEX_APP') or (_aqui.parents[2] / 'app')) / 'traducao.py'
__file__ = str(_w)
exec(compile(_w.read_text(encoding='utf-8'), str(_w), 'exec'), globals())
