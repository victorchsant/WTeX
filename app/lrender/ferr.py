# -*- coding: utf-8 -*-
"""Localiza o ffmpeg/ffprobe (usado pelos módulos do LRender, que também rodam fora do servidor do WTeX)."""
import os
import shutil
from pathlib import Path


def _acha(nome):
    exe = shutil.which(nome)
    if exe:
        return exe
    for base in (Path(os.environ.get('ProgramData', 'C:/ProgramData')) / 'chocolatey' / 'bin', Path(os.environ.get('LOCALAPPDATA', '')) / 'Microsoft' / 'WinGet' / 'Links', Path('C:/ffmpeg/bin')):
        c = base / (nome + '.exe')
        if c.is_file():
            return str(c)
    return nome          # deixa o sistema tentar (dá erro claro se não existir)


FFMPEG = _acha('ffmpeg')
FFPROBE = _acha('ffprobe')
