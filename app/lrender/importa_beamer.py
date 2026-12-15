# -*- coding: utf-8 -*-
"""Leva o projeto de vídeo dos slides (Animação > Vídeo do Beamer) para um projeto do LRender: cada slide vira um clipe de imagem
na trilha de mídia e a fala dele (voz sintética) vira um clipe de áudio na trilha de narração, com os mesmos tempos."""
import shutil
import struct
from pathlib import Path

from . import projeto


def _dim_png(p):
    with open(p, 'rb') as f:
        h = f.read(24)
    return struct.unpack('>II', h[16:24])


def _nome_unico(base):
    base = ''.join(c if (c.isalnum() or c in ' -_()') else '_' for c in base)[:40] or 'Aula'
    nome, i = base, 2
    while projeto.pasta(nome).exists():
        nome = '%s %d' % (base, i); i += 1
    return nome


def importa(caminho, nome=None):
    import video
    vp = video.carrega_projeto(caminho)
    if not vp:
        raise RuntimeError('Prepare os slides primeiro (Animação > Vídeo do Beamer > Preparar slides).')
    ativos = [s for s in vp['slides'] if s.get('ativo', True)]
    if not ativos:
        raise RuntimeError('Nenhum slide marcado para o vídeo.')
    cfg = vp['config']; pasta_v = video.pasta_do(caminho)
    nome = nome or _nome_unico(Path(caminho).stem if caminho else 'Aula')
    P = projeto.padrao(nome); P['fundo'] = cfg.get('fundo', '#ffffff'); P['fps'] = int(cfg.get('fps', 30))
    projeto.salvar(nome, P)
    falas = [s for s in ativos if (s.get('fala') or '').strip()]
    aud = video.sintetiza_lote([{'texto': s['fala'].strip(), 'voz': cfg.get('voz') or None, 'vel': cfg.get('vel')} for s in falas], cfg.get('motor', 'windows'), pasta_v / 'audio') if falas else []
    por = {}
    for s, a in zip(falas, aud):
        if 'erro' in a:
            raise RuntimeError('Voz do slide %d: %s' % (s['pagina'], a['erro']))
        por[s['pagina']] = a
    t, clipes = 0.0, []
    for k, s in enumerate(ativos):
        a = por.get(s['pagina']); pre = float(s.get('pausa_antes', 0.4)) if a else 0.0; pos = float(s.get('pausa_depois', 0.6))
        dur = max((a['dur'] if a else 0) + pre + pos, float(s.get('dur_min', 3.0)), float(s.get('dur_fixa') or 0))
        origem = pasta_v / 'slides' / ('p%03d.png' % s['pagina'])
        rel = 'media/slide_%03d.png' % (k + 1)
        shutil.copyfile(origem, projeto.dentro(nome, rel))
        w, h = _dim_png(origem); esc = round(min(P['largura'] / w, P['altura'] / h), 3)
        clipes.append({'id': 'c' + format(k * 2 + 1, '04x'), 'trilha': 'V1', 'tipo': 'imagem', 'ini': round(t, 3), 'dur': round(dur, 3), 'x': 0, 'y': 0, 'escala': esc, 'camada': 0,
                       'fx': dict(projeto.FX_PAD), 'params': {'opacidade': 1, 'cantos': 0, 'espelhar': 'não'}, 'arq': rel, 'rotulo': s.get('titulo', '')})
        if a:
            rel_a = 'audio/nar_%03d.wav' % (k + 1)
            shutil.copyfile(a['arquivo'], projeto.dentro(nome, rel_a))
            clipes.append({'id': 'c' + format(k * 2 + 2, '04x'), 'trilha': 'A1', 'tipo': 'audio', 'ini': round(t + pre, 3), 'dur': round(a['dur'], 3), 'total': round(a['dur'], 3), 'in': 0, 'vol': 1,
                           'arq': rel_a, 'x': 0, 'y': 0, 'escala': 1, 'params': {}, 'texto': s['fala'].strip(), 'voz': cfg.get('voz'), 'vel': cfg.get('vel')})
        t += dur
    P['clipes'] = clipes
    projeto.salvar(nome, P)
    return nome


def importa_video(arquivo, nome=None):
    """cria um projeto do LRender com um vídeo (ex.: gravação do pygame) na trilha de mídia"""
    import json
    import subprocess
    from .ferr import FFPROBE
    src = Path(arquivo)
    if not src.is_file():
        raise RuntimeError('Vídeo não encontrado.')
    r = subprocess.run([FFPROBE, '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'json', str(src)], capture_output=True, text=True)
    info = json.loads(r.stdout or '{}'); w, h = info['streams'][0]['width'], info['streams'][0]['height']; dur = float(info['format']['duration'])
    nome = nome or _nome_unico(src.stem)
    P = projeto.padrao(nome); projeto.salvar(nome, P)
    rel = 'media/' + src.name
    shutil.copyfile(src, projeto.dentro(nome, rel))
    P['largura'], P['altura'] = (1920, 1080) if w >= h else (1080, 1920)
    esc = round(min(P['largura'] / w, P['altura'] / h), 3)
    P['clipes'] = [{'id': 'c0001', 'trilha': 'V1', 'tipo': 'video', 'ini': 0, 'dur': round(dur, 3), 'total': round(dur, 3), 'in': 0, 'x': 0, 'y': 0, 'escala': esc, 'camada': 0, 'fx': dict(projeto.FX_PAD),
                    'params': {'opacidade': 1, 'cantos': 0, 'espelhar': 'não', 'vel': 1, 'repetir': 'não'}, 'arq': rel}]
    projeto.salvar(nome, P)
    return nome
