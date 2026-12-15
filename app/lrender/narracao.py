# -*- coding: utf-8 -*-
"""Narração do LRender no WTeX: usa os motores de voz do próprio WTeX (Kokoro, Piper, voz do Windows; video.py / voz_motor.py).
Ids de voz: 'motor:voz' (ex.: 'kokoro:pm_alex', 'piper:pt_BR-faber-medium', 'windows:Microsoft Maria Desktop')."""
from pathlib import Path

from . import projeto


def vozes():
    import video
    m = video.motores(); r = []
    for motor, rot in (('kokoro', 'Kokoro'), ('piper', 'Piper'), ('windows', 'Windows')):
        if m[motor].get('disponivel'):
            for v in m[motor]['vozes']:
                r.append({'id': motor + ':' + v['id'], 'nome': '%s — %s' % (rot, v['nome'])})
    return r


def padrao():
    v = vozes(); cfg = projeto.config()
    ids = [x['id'] for x in v]
    return cfg.get('voz_padrao') if cfg.get('voz_padrao') in ids else (ids[0] if ids else '')


def gerar(nome, texto, voz=None, vel=None):
    """gera audio/<hash>.wav no projeto e devolve (caminho relativo, duração em segundos)"""
    import video
    texto = (texto or '').strip()
    if not texto:
        raise ValueError('texto vazio')
    voz = voz or padrao()
    if not voz:
        raise RuntimeError('Nenhuma voz disponível: abra Animação > Vídeo do Beamer > Gerenciar vozes e idiomas.')
    motor, _, vid = voz.partition(':')
    vel = float(vel or projeto.config().get('velocidade_padrao', 1.0))
    pasta = projeto.dentro(nome, 'audio')
    res = video.sintetiza_lote([{'texto': texto, 'voz': vid, 'vel': vel}], motor, pasta)[0]
    if 'erro' in res:
        raise RuntimeError(res['erro'])
    return 'audio/' + Path(res['arquivo']).name, res['dur']
