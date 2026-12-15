# -*- coding: utf-8 -*-
"""Render em HTML: um Chromium (Playwright) abre app/render.html, chama window.__setTime(t) e fotografa quadro a quadro;
o ffmpeg junta os quadros com a mistura dos clipes de áudio.
  python -m lrender.render_html --nome Exemplo --url http://127.0.0.1:8800 --saida render/saida.mp4 [--fps 30] [--workers 3]
"""

import argparse
import asyncio
import math
import shutil
import subprocess
import sys
import time

from . import audio_mix, projeto
from .ferr import FFMPEG, FFPROBE  # noqa: E402,F401


def log(*a):
    print(*a, flush=True)


async def trabalhador(p, url, nome, w, h, ini, fim, pasta, fps, feitos, total_q, fator):
    b = await p.chromium.launch(args=["--font-render-hinting=none", "--disable-lcd-text"])
    pg = await b.new_page(viewport={"width": w, "height": h}, device_scale_factor=fator)
    erros = []
    pg.on("pageerror", lambda e: erros.append(str(e)))
    await pg.goto(f"{url}/lr/app/render.html?nome={nome}&w={w}&h={h}")
    await pg.wait_for_function("window.__ready === true", timeout=60000)
    total = await pg.evaluate("window.__total")
    for k in range(0, 24):  # passa por vários instantes: carrega fontes e imagens antes de gravar
        await pg.evaluate(f"window.__setTime({total * k / 24})")
    await pg.evaluate("document.fonts.ready")
    await pg.wait_for_function("Array.from(document.images).every(i => i.complete)")
    for i in range(ini, fim):
        await pg.evaluate(f"window.__setTime({i / fps:.6f})")
        await pg.screenshot(path=str(pasta / f"f_{i:06d}.png"))
        feitos[0] += 1
        if feitos[0] % 10 == 0:
            log(f"PROGRESSO {feitos[0] / total_q:.4f}")
    if erros:
        log("ERROS DA PÁGINA:", erros[:3])
    await b.close()


async def principal(a):
    from playwright.async_api import async_playwright
    proj = projeto.carregar(a.nome)
    w, h = proj["largura"], proj["altura"]
    fps = a.fps or proj["fps"]
    total = projeto.duracao_total(proj)
    n = int(math.ceil(total * fps))
    saida = projeto.dentro(a.nome, a.saida)
    saida.parent.mkdir(parents=True, exist_ok=True)
    pasta = saida.parent / "_quadros_html"
    if pasta.exists():
        shutil.rmtree(pasta)
    pasta.mkdir()
    log(f"Render HTML: {int(w*a.fator)}x{int(h*a.fator)} @ {fps} fps, {total:.2f} s, {n} quadros, {a.workers} processo(s)")
    t0 = time.time()
    feitos = [0]
    cortes = [round(n * k / a.workers) for k in range(a.workers + 1)]
    async with async_playwright() as p:
        await asyncio.gather(*[trabalhador(p, a.url, a.nome, w, h, cortes[k], cortes[k + 1], pasta, fps, feitos, n, a.fator)
                               for k in range(a.workers) if cortes[k + 1] > cortes[k]])
    log(f"Quadros prontos em {time.time() - t0:.1f} s. Juntando com o áudio...")
    ent, filtro, rot = audio_mix.filtro(proj, a.nome, 1, a.alvo)
    cmd = [FFMPEG, "-y", "-v", "error", "-framerate", str(fps), "-i", str(pasta / "f_%06d.png"), *ent]
    if filtro:
        cmd += ["-filter_complex", filtro, "-map", "0:v", "-map", rot, "-c:a", "aac", "-b:a", "192k"]
    cmd += ["-c:v", "libx264", "-crf", str(a.crf), "-preset", "medium", "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-t", f"{total:.3f}", str(saida)]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        log("ffmpeg falhou:", r.stderr[-1500:])
        sys.exit(1)
    shutil.rmtree(pasta, ignore_errors=True)
    audio_mix.informa_final(saida)
    log(f"PROGRESSO 1.0")
    log(f"ARQUIVO {saida}")
    log(f"Pronto em {time.time() - t0:.1f} s.")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--nome", required=True)
    ap.add_argument("--url", default="http://127.0.0.1:8800")
    ap.add_argument("--saida", default="render/saida_html.mp4")
    ap.add_argument("--fator", type=float, default=1.0)
    ap.add_argument("--fps", type=int, default=0)
    ap.add_argument("--crf", type=int, default=16)
    ap.add_argument("--alvo", type=float, default=0.0)          # volume do áudio em LUFS; 0 = não ajustar
    ap.add_argument("--workers", type=int, default=3)
    asyncio.run(principal(ap.parse_args()))
