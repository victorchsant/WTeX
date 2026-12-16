# -*- coding: utf-8 -*-
"""Áudio: duração, picos para a onda da linha do tempo e filtro do ffmpeg que mistura os clipes de áudio."""

import json
import re
import subprocess

import numpy as np

from . import projeto
from .ferr import FFMPEG, FFPROBE  # noqa: E402,F401


def duracao(arquivo):
    r = subprocess.run([FFPROBE, "-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", str(arquivo)],
                       capture_output=True, text=True)
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


def picos(arquivo, por_segundo=50):
    """Lista de picos (0..1) com `por_segundo` valores por segundo de áudio."""
    r = subprocess.run([FFMPEG, "-v", "error", "-i", str(arquivo), "-ac", "1", "-ar", "8000", "-f", "s16le", "-"],
                       capture_output=True)
    x = np.frombuffer(r.stdout, dtype=np.int16).astype(np.float32) / 32768.0
    if len(x) == 0:
        return []
    n = max(1, 8000 // por_segundo)
    m = len(x) // n
    p = np.abs(x[: m * n]).reshape(m, n).max(axis=1)
    return [round(float(v), 3) for v in p]


# ---------- volume: o "volume percebido" (LUFS, norma EBU R128) ignora os silêncios; é a medida que os sites de vídeo usam ----------
TETO_DB = -2.0          # o limitador não deixa nenhuma amostra passar daqui (folga para o pico real e para a compressão do arquivo)
GANHO_MAX = 30.0


def _le_ebur128(saida):
    fim = saida[saida.rfind('Summary:'):]
    i = re.search(r'I:\s+(-?[\d.]+|-?inf|nan)\s+LUFS', fim)
    p = re.search(r'Peak:\s+(-?[\d.]+|-?inf|nan)\s+dBFS', fim)

    def num(m):
        try:
            v = float(m.group(1))
        except (AttributeError, ValueError):
            return None
        return v if -200 < v < 100 else None
    lufs = num(i)
    return {'lufs': None if lufs is None or lufs <= -69.9 else lufs, 'pico': num(p)}          # -70 LUFS é o piso da medida: silêncio


def medir_arquivo(arquivo):
    """volume percebido e pico real de um arquivo pronto (áudio ou vídeo)"""
    r = subprocess.run([FFMPEG, '-hide_banner', '-nostats', '-i', str(arquivo), '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf-8', errors='replace')
    return _le_ebur128(r.stderr)


def _medir_mistura(entradas, grafo, rotulo):
    r = subprocess.run([FFMPEG, '-hide_banner', '-nostats', *entradas, '-filter_complex', f'{grafo};{rotulo}ebur128=peak=true[med]', '-map', '[med]', '-f', 'null', '-'], capture_output=True, text=True, encoding='utf-8', errors='replace')
    if r.returncode != 0:
        raise RuntimeError('não consegui medir o áudio: ' + r.stderr[-600:])
    return _le_ebur128(r.stderr)


def _regulado(grafo, ganho):
    teto = 10 ** (TETO_DB / 20)
    return f'{grafo};[aout]volume={ganho:.2f}dB,alimiter=limit={teto:.4f}:level=false:attack=5:release=80[afinal]'


def regulagem(proj, nome, alvo=None):
    """mede a mistura do projeto e, com um alvo em LUFS, descobre o ganho que chega nele (conferindo a medida de novo).
    {tem_audio, antes: {lufs, pico}, [alvo, ganho, depois: {lufs, pico}, corte]}: corte = quantos dB o limitador segura nos picos"""
    entradas, grafo, rotulo = _mistura(proj, nome, 0)
    if not grafo:
        return {'tem_audio': False}
    antes = _medir_mistura(entradas, grafo, rotulo)
    r = {'tem_audio': True, 'antes': antes}
    if not alvo or antes['lufs'] is None:
        return r
    ganho = max(-GANHO_MAX, min(GANHO_MAX, float(alvo) - antes['lufs']))
    for _ in range(3):          # o limitador tira um pouco do volume: confere e corrige
        depois = _medir_mistura(entradas, _regulado(grafo, ganho), '[afinal]')
        falta = float(alvo) - (depois['lufs'] if depois['lufs'] is not None else float(alvo))
        if abs(falta) <= 0.4 or abs(ganho) >= GANHO_MAX:
            break
        ganho = max(-GANHO_MAX, min(GANHO_MAX, ganho + falta))
    corte = max(0.0, (antes['pico'] if antes['pico'] is not None else -99) + ganho - TETO_DB)
    r.update(alvo=float(alvo), ganho=round(ganho, 2), depois=depois, corte=round(corte, 1))
    return r


def filtro(proj, nome, primeiro_indice, alvo=None):
    """(argumentos -i do ffmpeg, filter_complex, rótulo de saída) para os clipes de áudio; ou ([], '', None).
    Com `alvo` (LUFS), a mistura inteira é regulada para esse volume, com limitador nos picos."""
    entradas, grafo, rotulo = _mistura(proj, nome, primeiro_indice)
    if grafo and alvo:
        r = regulagem(proj, nome, alvo)
        if r.get('ganho') is not None:
            print(f"Volume: {r['antes']['lufs']:.1f} LUFS -> alvo {r['alvo']:.0f} LUFS (ganho {r['ganho']:+.1f} dB; o limitador segura até {r['corte']:.1f} dB nos picos)", flush=True)
            return entradas, _regulado(grafo, r['ganho']), '[afinal]'
    return entradas, grafo, rotulo


def informa_final(arquivo):
    """linha que a tela lê depois do render: o volume medido no vídeo pronto"""
    m = medir_arquivo(arquivo)
    if m['lufs'] is not None:
        print(f"VOLUME_FINAL {m['lufs']:.1f} {m['pico'] if m['pico'] is not None else 0:.1f}", flush=True)


# ---------- fade e "abaixar na narração": o mesmo cálculo de web/lrender/audio.js ----------
RAMPA, EMENDA = 0.3, 0.6


def _falas(proj, menos):
    l = sorted((o["ini"], o["ini"] + o["dur"]) for o in proj["clipes"]
               if o is not menos and o.get("tipo") == "audio" and not float(o.get("abaixa") or 0) > 0 and (o.get("texto") or o.get("trilha") == "A1"))
    m = []
    for a, b in l:
        if m and a - m[-1][1] < EMENDA:
            m[-1][1] = max(m[-1][1], b)
        else:
            m.append([a, b])
    return m


def _envelope(proj, c):
    """filtros de fade e de ducking do clipe (t = tempo dentro do clipe)"""
    f = []
    dur = float(c["dur"])
    fi, fo = min(dur, float(c.get("fadeIn") or 0)), min(dur, float(c.get("fadeOut") or 0))
    if fi > 0:
        f.append(f"afade=t=in:st=0:d={fi:.3f}")
    if fo > 0:
        f.append(f"afade=t=out:st={dur - fo:.3f}:d={fo:.3f}")
    nivel = float(c.get("abaixa") or 0)
    if nivel > 0:
        ini, partes = float(c["ini"]), []
        for a, b in _falas(proj, c):
            if b + RAMPA <= ini or a - RAMPA >= ini + dur:
                continue
            partes.append(f"clip(min((t-({a - ini - RAMPA:.3f}))/{RAMPA},({b - ini + RAMPA:.3f}-t)/{RAMPA}),0,1)")
        if partes:
            k = partes[0]
            for p in partes[1:]:
                k = f"max({k},{p})"
            f.append(f"volume=eval=frame:volume='1-{1 - min(1.0, nivel):.3f}*{k}'")
    return "".join("," + x for x in f)


def _mistura(proj, nome, primeiro_indice):
    entradas, partes, rotulos = [], [], []
    for c in proj["clipes"]:
        if c.get("tipo") != "audio":
            continue
        arq = projeto.dentro(nome, c["arq"])
        if not arq.exists():
            continue
        i = primeiro_indice + len(entradas) // 2
        entradas += ["-i", str(arq)]
        ms = max(0, int(round(c["ini"] * 1000)))
        vol = float(c.get("vol", 1.0))
        partes.append(
            f"[{i}:a]atrim=start={c.get('in', 0):.3f}:duration={c['dur']:.3f},asetpts=PTS-STARTPTS,"
            f"aresample=44100,aformat=sample_fmts=fltp:channel_layouts=stereo,volume={vol:.3f}{_envelope(proj, c)},adelay={ms}|{ms}[a{i}]")
        rotulos.append(f"[a{i}]")
    if not rotulos:
        return [], "", None
    partes.append("".join(rotulos) + f"amix=inputs={len(rotulos)}:normalize=0:duration=longest,alimiter=limit=0.95[aout]")
    return entradas, ";".join(partes), "[aout]"
