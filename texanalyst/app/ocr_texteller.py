"""TexAnalyst — ocr_texteller: este arquivo carrega o MESMO código do WTeX (WTeX/app/ocr_texteller.py), para o OCR ser um só nos dois programas.
Aqui o TexAnalyst está dentro do projeto do WTeX, em texanalyst/."""
import os
from pathlib import Path

_aqui = Path(__file__).resolve()
_w = Path(os.environ.get('WTEX_APP') or (_aqui.parents[2] / 'app')) / 'ocr_texteller.py'
__file__ = str(_w)
exec(compile(_w.read_text(encoding='utf-8'), str(_w), 'exec'), globals())
