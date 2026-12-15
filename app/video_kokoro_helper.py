"""Roda no Python que tem o kokoro_onnx (pode ser outro que não o do WTeX). Entrada: caminho de um JSON com
{"modelo": ..., "vozes": ..., "trabalhos": [{"texto":..., "voz":..., "vel":..., "lang":..., "saida": "x.wav"}]}.
Escreve um .wav por trabalho e imprime uma linha JSON por trabalho concluído."""
import json
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro


def main():
    cfg = json.load(open(sys.argv[1], encoding='utf-8'))
    k = Kokoro(cfg['modelo'], cfg['vozes'])
    for t in cfg['trabalhos']:
        try:
            amostras, sr = k.create(t['texto'], voice=t.get('voz', 'pm_alex'), speed=float(t.get('vel', 0.98)), lang=t.get('lang', 'pt-br'))
            sf.write(t['saida'], np.asarray(amostras, dtype='float32'), sr, subtype='PCM_16')
            print(json.dumps({'ok': True, 'saida': t['saida']}), flush=True)
        except Exception as e:  # noqa: BLE001
            print(json.dumps({'ok': False, 'saida': t['saida'], 'erro': str(e)}), flush=True)


if __name__ == '__main__':
    main()
