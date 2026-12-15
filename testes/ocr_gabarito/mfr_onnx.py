"""pix2text-mfr (TrOCR para fórmulas, ONNX) rodando só com onnxruntime + tokenizers (sem PyTorch). Para o COMPARATIVO de modelos.
Modelos em C:\\wtex_t\\modelos\\mfr15 e \\mfr (huggingface breezedeus/pix2text-mfr-1.5 e pix2text-mfr)."""
import json
from pathlib import Path
import numpy as np
import cv2
import onnxruntime as ort
from tokenizers import Tokenizer


class MFR:
    def __init__(self, pasta):
        p = Path(pasta)
        op = ort.SessionOptions(); op.intra_op_num_threads = 2
        self.enc = ort.InferenceSession(str(p / 'encoder_model.onnx'), op, providers=['CPUExecutionProvider'])
        self.dec = ort.InferenceSession(str(p / 'decoder_model.onnx'), op, providers=['CPUExecutionProvider'])
        self.tok = Tokenizer.from_file(str(p / 'tokenizer.json'))
        g = json.loads((p / 'generation_config.json').read_text(encoding='utf-8'))
        self.bos, self.eos = g['decoder_start_token_id'], g['eos_token_id']

    @staticmethod
    def prepara(img, modo='squash'):
        """BGR -> tensor 1x3x384x384 normalizado (média/desvio 0,5)"""
        if modo == 'squash':
            im = cv2.resize(img, (384, 384), interpolation=cv2.INTER_CUBIC)
        else:                                   # 'pad': mantém a proporção e completa com branco
            h, w = img.shape[:2]
            k = min(384 / w, 384 / h)
            nw, nh = max(1, int(w * k)), max(1, int(h * k))
            r = cv2.resize(img, (nw, nh), interpolation=cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC)
            im = np.full((384, 384, 3), 255, np.uint8)
            y0, x0 = (384 - nh) // 2 if modo == 'padc' else 0, (384 - nw) // 2 if modo == 'padc' else 0
            im[y0:y0 + nh, x0:x0 + nw] = r
        x = cv2.cvtColor(im, cv2.COLOR_BGR2RGB).astype(np.float32) / 255.0
        x = (x - 0.5) / 0.5
        return np.transpose(x, (2, 0, 1))[None]

    def le(self, img, modo='squash', max_tokens=200):
        ph = self.prepara(img, modo)
        h = self.enc.run(None, {'pixel_values': ph})[0]
        ids = [self.bos]
        for _ in range(max_tokens):
            lg = self.dec.run(None, {'input_ids': np.array([ids], dtype=np.int64), 'encoder_hidden_states': h})[0]
            n = int(lg[0, -1].argmax())
            if n == self.eos:
                break
            ids.append(n)
        return self.tok.decode(ids[1:], skip_special_tokens=True).strip()
