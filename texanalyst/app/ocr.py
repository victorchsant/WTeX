"""OCR de fórmulas (rapid_latex_ocr, ONNX, CPU). O modelo carrega uma vez, na primeira fórmula."""
import re, threading
from pathlib import Path

_lock = threading.Lock()
_modelo = None
CONFIG = Path(__file__).resolve().parent / 'ocr_config.yaml'


def _carrega():
    global _modelo
    if _modelo is None:
        from rapid_latex_ocr import LaTeXOCR
        _modelo = LaTeXOCR(config_path=CONFIG)
    return _modelo


def limpar(s):
    s = s.strip()
    s = re.sub(r'(\\qquad|\\quad|~)+\s*(\{?\\(mathrm|rm)\{\(?[0-9.]+\)?\}\}?)?\s*$', '', s)
    s = re.sub(r'(\\qquad|\\quad)+', ' ', s)
    return re.sub(r'\s+', ' ', s).strip()


def latex_rapid(png_bytes):
    """o motor que já vem com o programa (rapid_latex_ocr)"""
    with _lock:
        res, _ = _carrega()(png_bytes)
    return limpar(res)


def latex(png_bytes):
    """fórmula (PNG) -> LaTeX com o motor escolhido em Motores de OCR (ocr_motores) e as correções por código (ocr_pos); se o motor falhar, usa o rapid_latex_ocr"""
    import ocr_motores
    import cv2
    import numpy as np
    img = cv2.imdecode(np.frombuffer(png_bytes, np.uint8), cv2.IMREAD_COLOR)
    try:
        if img is not None:
            return ocr_motores.latex_imagem(img)
    except Exception:
        pass
    return latex_rapid(png_bytes)
