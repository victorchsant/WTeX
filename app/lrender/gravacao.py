# -*- coding: utf-8 -*-
"""Gravação de tela, câmera e voz: converte o que o navegador gravou (.webm) para o formato do editor.

O .webm do navegador não traz a duração, tem ritmo de quadros irregular e, na captura de tela, só há quadros quando algo muda.
Aqui o vídeo sai com ritmo fixo, completado com o último quadro até o tempo realmente gravado (assim as faixas ficam do mesmo
tamanho e em sincronia) e com quadros-chave frequentes (a prévia e o render buscam quadro a quadro). O som vai para um arquivo à parte.
  python -m lrender.gravacao --nome Projeto --arq gravacoes/tela_1.webm --tipo video --dur 12.3 --saida gravacoes/tela_1.mp4
"""
import argparse
import json
import subprocess
import sys

from . import audio_mix, projeto
from .ferr import FFMPEG, FFPROBE

FPS = 30


def log(*a):
    print(*a, flush=True)


def _pacotes(arq, faixa):
    """instantes dos pacotes de uma faixa ('v:0' ou 'a:0'); [] se não houver a faixa"""
    r = subprocess.run([FFPROBE, '-v', 'error', '-select_streams', faixa, '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', str(arq)], capture_output=True, text=True)
    saida = []
    for x in r.stdout.split():
        try:
            saida.append(float(x.strip(',')))
        except ValueError:
            pass
    return saida


def _tamanho(arq):
    r = subprocess.run([FFPROBE, '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', str(arq)], capture_output=True, text=True)
    try:
        w, h = r.stdout.strip().split('\n')[0].strip(',').split(',')[:2]
        return int(w), int(h)
    except ValueError:
        return 0, 0


def _roda(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        log('ffmpeg falhou: ' + r.stderr[-1200:])
        sys.exit(1)


def converte(nome, arq, tipo, dur, saida):
    origem = projeto.dentro(nome, arq)
    destino = projeto.dentro(nome, saida)
    destino.parent.mkdir(parents=True, exist_ok=True)
    if not origem.is_file() or origem.stat().st_size < 200:
        log('A gravação veio vazia.')
        sys.exit(1)
    video = _pacotes(origem, 'v:0') if tipo == 'video' else []
    som = _pacotes(origem, 'a:0')
    maior = max(video[-1:] + som[-1:] + [0.0])
    dur = max(0.2, dur if dur > 0 else maior)
    info = {'dur': round(dur, 3)}
    if tipo == 'video':
        if not video:
            log('Não há imagem nesta gravação.')
            sys.exit(1)
        log('PROGRESSO 0.15')
        _roda([FFMPEG, '-y', '-v', 'error', '-i', str(origem), '-an', '-vf', f'fps={FPS},scale=trunc(iw/2)*2:trunc(ih/2)*2,tpad=stop_mode=clone:stop_duration={dur + 1:.3f}',
               '-t', f'{dur:.3f}', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-g', '15', '-movflags', '+faststart', str(destino)])
        w, h = _tamanho(destino)
        entre = [b - a for a, b in zip(video, video[1:])]
        info.update(arq=saida, w=w, h=h, quadros=len(video), quadros_por_segundo=round(len(video) / dur, 1), maior_intervalo_ms=round(max(entre) * 1000) if entre else 0)
        if som:          # o som que veio junto com o vídeo (som do computador) vira um arquivo de áudio à parte
            rel = saida.rsplit('.', 1)[0] + '_som.m4a'
            _roda([FFMPEG, '-y', '-v', 'error', '-i', str(origem), '-vn', '-af', f'aresample=async=1:first_pts=0,apad', '-t', f'{dur:.3f}', '-c:a', 'aac', '-b:a', '160k', str(projeto.dentro(nome, rel))])
            info['som'] = rel
    else:
        if not som:
            log('Não há som nesta gravação.')
            sys.exit(1)
        _roda([FFMPEG, '-y', '-v', 'error', '-i', str(origem), '-vn', '-af', 'aresample=async=1:first_pts=0,apad', '-t', f'{dur:.3f}', '-c:a', 'aac', '-b:a', '160k', str(destino)])
        info.update(arq=saida, volume=audio_mix.medir_arquivo(destino))
    log('INFO ' + json.dumps(info, ensure_ascii=False))
    log('PROGRESSO 1.0')
    log(f'ARQUIVO {destino}')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--nome', required=True)
    ap.add_argument('--arq', required=True)
    ap.add_argument('--tipo', choices=['video', 'audio'], default='video')
    ap.add_argument('--dur', type=float, default=0.0)
    ap.add_argument('--saida', required=True)
    a = ap.parse_args()
    converte(a.nome, a.arq, a.tipo, a.dur, a.saida)
