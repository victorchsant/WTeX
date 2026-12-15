# -*- coding: utf-8 -*-
"""Roda um programa pygame SEM janela e salva cada quadro em PNG (o ffmpeg monta o vídeo depois).
uso:  python gravar.py programa.py pasta_de_saida numero_de_quadros [fps]"""
import os
import runpy
import sys

os.environ['SDL_VIDEODRIVER'] = 'dummy'
os.environ['SDL_AUDIODRIVER'] = 'dummy'
os.environ['WGEO_FPS'] = sys.argv[4] if len(sys.argv) > 4 else '30'
import pygame  # noqa: E402

script, saida, total = sys.argv[1], sys.argv[2], int(sys.argv[3])
os.makedirs(saida, exist_ok=True)
_flip = pygame.display.flip
cont = [0]


def flip():
    _flip()
    pygame.image.save(pygame.display.get_surface(), os.path.join(saida, 'f_%05d.png' % cont[0]))
    cont[0] += 1
    if cont[0] >= total:
        raise SystemExit(0)


pygame.display.flip = flip
sys.argv = [script]
runpy.run_path(script, run_name='__main__')
