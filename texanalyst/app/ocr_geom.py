"""TexAnalyst — ocr_geom: este arquivo carrega o MESMO código do WTeX (WTeX/app/ocr_geom.py), para o OCR ser um só nos dois programas.
Se a pasta do WTeX não estiver ao lado, a importação falha e o TexAnalyst usa a leitura simples dele (extrator.reconstruir_simples)."""
import os
from pathlib import Path

_aqui = Path(__file__).resolve()
_w = Path(os.environ.get('WTEX_APP') or (_aqui.parents[2] / 'app')) / 'ocr_geom.py'
if not _w.is_file():
    raise ImportError('WTeX não encontrado ao lado do TexAnalyst')
__file__ = str(_w)
exec(compile(_w.read_text(encoding='utf-8'), str(_w), 'exec'), globals())
