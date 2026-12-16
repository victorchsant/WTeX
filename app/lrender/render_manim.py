# -*- coding: utf-8 -*-
"""Render com Manim: cada elemento matemático vira um clipe .mov transparente (cache por conteúdo) e o ffmpeg compõe tudo
sobre o fundo, com as imagens/vídeos e a mistura de áudio.
  python -m lrender.render_manim --nome Exemplo --saida render/saida_manim.mp4 [--fps 30] [--w 1920 --h 1080]
"""

import argparse
import glob
import os
import subprocess
import sys
import time

from . import audio_mix, manim_gen, projeto
from .ferr import FFMPEG, FFPROBE  # noqa: E402,F401


def log(*a):
    print(*a, flush=True)


def renderizar_clipe(nome, c, proj, script, pasta_cache, media_dir):
    h = manim_gen.hash_clipe(c, proj)
    destino = pasta_cache / f"{h}.mov"
    if destino.exists():
        log(f"  {c['id']} ({c['tipo']}): já renderizado (cache)")
        return destino
    W, H, fps = proj["largura"], proj["altura"], proj["fps"]
    cmd = [sys.executable, "-m", "manim", "render", "-t", "--format=mov", "-r", f"{W},{H}", "--fps", str(fps),
           "--media_dir", str(media_dir), "-o", h, str(script), f"Clip_{c['id']}"]
    env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
    t0 = time.time()
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", env=env)
    achados = glob.glob(str(media_dir / "videos" / "**" / f"{h}.mov"), recursive=True)
    if r.returncode != 0 or not achados:
        log("  Manim falhou em", c["id"], "\n", (r.stdout + r.stderr)[-2500:])
        raise SystemExit(1)
    os.replace(achados[0], destino)
    log(f"  {c['id']} ({c['tipo']}): renderizado em {time.time() - t0:.1f} s")
    return destino


def pode_ffmpeg(c, proj=None):
    """Imagem/vídeo simples (sem efeitos nem acabamento): o ffmpeg compõe direto."""
    if c["tipo"] not in ("imagem", "video") or projeto.fx_ativo(c) or projeto.animado(c, proj) or projeto.so_html(c):
        return False
    p = c.get("params", {})
    if p.get("recorte", "original") != "original" or float(p.get("borda", 0) or 0) or p.get("cliques"):          # só o navegador desenha isso
        return False
    return not float(p.get("cantos", 0) or 0) and p.get("espelhar", "não") == "não" and float(p.get("opacidade", 1) if p.get("opacidade") is not None else 1) == 1


def principal(a):
    proj = projeto.carregar(a.nome)
    fator = a.fator
    proj["altura_projeto"] = proj["altura"]
    proj["largura_css"], proj["altura_css"] = proj["largura"], proj["altura"]
    proj["largura"] = int(round(proj["largura"] * fator / 2) * 2)
    proj["altura"] = int(round(proj["altura"] * fator / 2) * 2)
    if a.fps:
        proj["fps"] = a.fps
    W, H, fps = proj["largura"], proj["altura"], proj["fps"]
    total = projeto.duracao_total(proj)
    pm = projeto.pasta(a.nome) / "manim"
    pm.mkdir(exist_ok=True)
    cache = pm / "cache"
    cache.mkdir(exist_ok=True)
    media_dir = pm / "media"
    script = pm / "cenas.py"
    script.write_text(manim_gen.gerar_script(proj), encoding="utf-8", newline="\n")
    saida = projeto.dentro(a.nome, a.saida)
    saida.parent.mkdir(parents=True, exist_ok=True)

    alvo = manim_gen.clipes_manim(proj)
    ids_manim = {c["id"] for c in alvo}
    ordem = projeto.visuais(proj)  # de baixo para cima
    html = [c for c in ordem if c["id"] not in ids_manim and not pode_ffmpeg(c, proj)]
    log(f"Render Manim: {W}x{H} @ {fps} fps, {total:.2f} s, {len(alvo)} elemento(s) no Manim, {len(html)} no Chromium (transparente)")
    movs = {}
    passos = max(1, len(alvo) + len(html) + 1)
    feito = 0
    for c in alvo:
        movs[c["id"]] = renderizar_clipe(a.nome, c, proj, script, cache, media_dir)
        feito += 1
        log(f"PROGRESSO {0.85 * feito / passos:.4f}")
    if html:
        import asyncio
        from . import render_transparente as rt
        for c in html:
            destino = cache / f"{rt.hash_clipe(c, proj)}.mov"
            if destino.exists():
                log(f"  {c['id']} ({c['tipo']}): já renderizado (cache)")
            else:
                t0 = time.time()
                asyncio.run(rt.renderizar_clipe(a.url, a.nome, c, proj, destino))
                log(f"  {c['id']} ({c['tipo']}): Chromium em {time.time() - t0:.1f} s")
            movs[c["id"]] = destino
            feito += 1
            log(f"PROGRESSO {0.85 * feito / passos:.4f}")

    # ---- composição no ffmpeg: fundo -> clipes por camada (de baixo para cima) -> áudio ----
    entradas, partes, atual, k = [], [], "[bg]", 0
    cor = proj.get("fundo", "#0b0f1a").replace("#", "0x")
    ft = proj.get("fundoTipo", "cor")
    arq_fundo = projeto.dentro(a.nome, proj["fundoArq"]) if proj.get("fundoArq") else None
    if ft == "gradiente" or (ft == "imagem" and arq_fundo):
        import asyncio
        from . import render_transparente as rt
        png = cache / f"{rt.hash_fundo(proj)}_{W}x{H}.png"
        if not png.exists():
            asyncio.run(rt.renderizar_fundo(a.url, a.nome, proj, png))
        entradas += ["-loop", "1", "-framerate", str(fps), "-t", f"{total:.3f}", "-i", str(png)]
        partes.append(f"[0:v]scale={W}:{H},format=yuv420p[bg]")
        k = 1
    elif ft == "video" and arq_fundo:
        entradas += ["-stream_loop", "-1", "-t", f"{total:.3f}", "-i", str(arq_fundo)]
        if proj.get("fundoAjuste") == "conter":
            vf = f"scale={W}:{H}:force_original_aspect_ratio=decrease,pad={W}:{H}:(ow-iw)/2:(oh-ih)/2:color={cor}"
        else:
            vf = f"scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H}"
        partes.append(f"[0:v]fps={fps},{vf},format=yuv420p[bg]")
        k = 1
    else:
        partes.append(f"color=c={cor}:s={W}x{H}:r={fps}:d={total:.3f}[bg]")
    for c in ordem:
        ini, dur, esc = c["ini"], c["dur"], c["escala"]
        fim_t = ini + dur
        enable = f"eof_action=pass:enable='between(t,{ini:.3f},{fim_t:.3f})'"
        if c["id"] in movs:
            entradas += ["-i", str(movs[c["id"]])]
            # o Manim grava a cor JÁ MULTIPLICADA pela transparência; sem desfazer isso, o ffmpeg multiplica de novo e tudo o que é
            # semitransparente (preenchimentos, bordas suavizadas das letras e linhas) sai escurecido. O clipe do Chromium já vem certo
            direto = "format=gbrap10le,unpremultiply=inplace=1,format=yuva444p10le," if c["id"] in ids_manim else ""
            filt = f"[{k}:v]{direto}setpts=PTS-STARTPTS+{ini:.3f}/TB[m{k}]"
            ov = f"overlay=0:0:{enable}"
        elif c["tipo"] == "imagem":
            entradas += ["-loop", "1", "-framerate", str(fps), "-t", f"{dur:.3f}", "-i", str(projeto.dentro(a.nome, c["arq"]))]
            filt = f"[{k}:v]format=rgba,scale=iw*{esc * fator}:ih*{esc * fator},setpts=PTS-STARTPTS+{ini:.3f}/TB[m{k}]"
            ov = f"overlay=x=(W-w)/2+{c['x'] * fator}:y=(H-h)/2+{c['y'] * fator}:{enable}"
        elif c["tipo"] == "video":
            p = c.get("params", {})
            vel = float(p.get("vel", 1) or 1)
            arq = str(projeto.dentro(a.nome, c["arq"]))
            ini_v = float(c.get("in", 0))
            if p.get("repetir") == "sim":
                entradas += ["-stream_loop", "-1", "-i", arq]
                corte = f"trim=start={ini_v:.3f}:duration={dur * vel:.3f},"
            else:
                entradas += ["-ss", f"{ini_v:.3f}", "-t", f"{dur * vel:.3f}", "-i", arq]
                corte = ""
            filt = f"[{k}:v]{corte}scale=iw*{esc * fator}:ih*{esc * fator},setpts=(PTS-STARTPTS)/{vel}+{ini:.3f}/TB[m{k}]"
            ov = f"overlay=x=(W-w)/2+{c['x'] * fator}:y=(H-h)/2+{c['y'] * fator}:{enable}"
        else:
            continue
        partes.append(filt)
        partes.append(f"{atual}[m{k}]{ov}[v{k}]")
        atual = f"[v{k}]"
        k += 1
    ent_a, filtro_a, rot_a = audio_mix.filtro(proj, a.nome, k, a.alvo)  # k = nº de entradas de vídeo já usadas
    fc = ";".join(partes + ([filtro_a] if filtro_a else []))
    cmd = [FFMPEG, "-y", "-v", "error", *entradas, *ent_a, "-filter_complex", fc, "-map", atual]
    if rot_a:
        cmd += ["-map", rot_a, "-c:a", "aac", "-b:a", "192k"]
    cmd += ["-c:v", "libx264", "-crf", str(a.crf), "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-t", f"{total:.3f}", str(saida)]
    log("Compondo no ffmpeg...")
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        log("ffmpeg falhou:", r.stderr[-2500:])
        sys.exit(1)
    audio_mix.informa_final(saida)
    log("PROGRESSO 1.0")
    log(f"ARQUIVO {saida}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--nome", required=True)
    ap.add_argument("--saida", default="render/saida_manim.mp4")
    ap.add_argument("--fator", type=float, default=1.0)
    ap.add_argument("--fps", type=int, default=0)
    ap.add_argument("--crf", type=int, default=16)
    ap.add_argument("--alvo", type=float, default=0.0)          # volume do áudio em LUFS; 0 = não ajustar
    ap.add_argument("--url", default="http://127.0.0.1:8800")
    principal(ap.parse_args())
