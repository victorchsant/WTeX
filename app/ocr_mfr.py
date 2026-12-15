"""WTeX — reconhecedor de fórmulas por imagem: pix2text-mfr (TrOCR de fórmulas, ONNX) só com onnxruntime + tokenizers (sem PyTorch).
Foi o melhor no comparativo (testes/ocr_gabarito/compara_modelos.py): 75% de acerto bruto contra 53% do pix2tex, e mais rápido por fórmula.
Modelo em WTeX\\modelos_ocr\\mfr (breezedeus/pix2text-mfr, MIT); se faltar, baixa do Hugging Face na primeira vez (cerca de 120 MB)."""
import json
import threading
from pathlib import Path

PASTA = Path(__file__).resolve().parent.parent / 'modelos_ocr' / 'mfr'
REPO = 'breezedeus/pix2text-mfr'
ARQUIVOS = ['encoder_model.onnx', 'decoder_model.onnx', 'tokenizer.json', 'generation_config.json', 'preprocessor_config.json', 'config.json']
_modelo = None
_trava = threading.Lock()


def disponivel():
    """os arquivos estão aqui (ou dá para baixar)"""
    if all((PASTA / a).exists() for a in ARQUIVOS):
        return True
    try:
        import huggingface_hub  # noqa: F401
        import tokenizers  # noqa: F401
        return True
    except Exception:
        return False


def _baixa():
    from huggingface_hub import hf_hub_download
    PASTA.mkdir(parents=True, exist_ok=True)
    for a in ARQUIVOS:
        if not (PASTA / a).exists():
            hf_hub_download(REPO, a, local_dir=str(PASTA))


class _MFR:
    def __init__(self):
        import onnxruntime as ort
        from tokenizers import Tokenizer
        if not all((PASTA / a).exists() for a in ARQUIVOS):
            _baixa()
        op = ort.SessionOptions()
        op.intra_op_num_threads = 2
        self.enc = ort.InferenceSession(str(PASTA / 'encoder_model.onnx'), op, providers=['CPUExecutionProvider'])
        self.dec = ort.InferenceSession(str(PASTA / 'decoder_model.onnx'), op, providers=['CPUExecutionProvider'])
        self.tok = Tokenizer.from_file(str(PASTA / 'tokenizer.json'))
        g = json.loads((PASTA / 'generation_config.json').read_text(encoding='utf-8'))
        self.bos, self.eos = g['decoder_start_token_id'], g['eos_token_id']

    @staticmethod
    def prepara(img, modo):
        """BGR -> 1x3x384x384 (média/desvio 0,5). squash = estica para 384x384; padc = mantém a proporção, centraliza em fundo branco"""
        import cv2
        import numpy as np
        if modo == 'squash':
            im = cv2.resize(img, (384, 384), interpolation=cv2.INTER_CUBIC)
        else:
            h, w = img.shape[:2]
            k = min(384 / w, 384 / h)
            nw, nh = max(1, int(w * k)), max(1, int(h * k))
            r = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
            im = np.full((384, 384, 3), 255, np.uint8)
            y0, x0 = (384 - nh) // 2, (384 - nw) // 2
            im[y0:y0 + nh, x0:x0 + nw] = r
        x = (cv2.cvtColor(im, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0 - 0.5) / 0.5
        return np.transpose(x, (2, 0, 1))[None]

    def le(self, img, modo='squash', max_tokens=220):
        import numpy as np
        h = self.enc.run(None, {'pixel_values': self.prepara(img, modo)})[0]
        ids = [self.bos]
        for _ in range(max_tokens):
            lg = self.dec.run(None, {'input_ids': np.array([ids], dtype=np.int64), 'encoder_hidden_states': h})[0]
            n = int(lg[0, -1].argmax())
            if n == self.eos:
                break
            ids.append(n)
        return self.tok.decode(ids[1:], skip_special_tokens=True).strip()


def latex(img_bgr, modo='squash'):
    """LaTeX bruto (tokens separados por espaço) de uma imagem BGR de fórmula"""
    global _modelo
    with _trava:
        if _modelo is None:
            _modelo = _MFR()
        return _modelo.le(img_bgr, modo)
