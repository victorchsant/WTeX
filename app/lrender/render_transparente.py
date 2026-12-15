# -*- coding: utf-8 -*-
"""Elementos que o Manim não desenha (formas, ferramentas, transições, qualquer clipe com efeitos) e o fundo gradiente/imagem:
o Chromium (Playwright) fotografa a mesma cena do editor com fundo transparente; o ffmpeg empacota em .mov (ProRes 4444 com alfa)."""

import hashlib
import json
import math
import shutil
import subprocess
import urllib.parse

from . import projeto
from .ferr import FFMPEG, FFPROBE  # noqa: E402,F401

VERSAO = 1


def hash_clipe(c, proj):
    d = {k: c.get(k) for k in ("tipo", "dur", "x", "y", "escala", "params", "fx", "arq", "in", "total", "chaves", "curva", "rot", "opac", "blur")}
    d.update({k: c[k] for k in ("chavesCor", "chavesPar") if c.get(k)})          # só entram quando existem: não invalida o cache já feito
    if (proj.get("camera") or {}).get("chaves"):
        d["camera"] = proj["camera"]
    d.update(W=proj["largura"], H=proj["altura"], fps=proj["fps"], v=VERSAO, ref=proj.get("altura_projeto"), ini=round(c["ini"], 4))
    return "h" + hashlib.md5(json.dumps(d, sort_keys=True, ensure_ascii=False, default=str).encode("utf-8")).hexdigest()[:11]


def hash_fundo(proj):
    d = {k: proj.get(k) for k in ("fundo", "fundo2", "fundo3", "fundoAngulo", "fundoTipo", "fundoArq", "fundoAjuste", "largura", "altura")}
    return "f" + hashlib.md5(json.dumps(d, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()[:11]


async def _abrir(p, url, nome, w, h, fator, extra):
    return await p.chromium.launch(args=["--font-render-hinting=none", "--disable-lcd-text"]), f"{url}/lr/app/render.html?nome={urllib.parse.quote(nome)}&w={w}&h={h}&{extra}"


async def _preparar(b, destino_url, w, h, fator):
    pg = await b.new_page(viewport={"width": w, "height": h}, device_scale_factor=fator)
    await pg.goto(destino_url)
    await pg.wait_for_function("window.__ready === true", timeout=60000)
    return pg


async def _aquecer(pg, t0, t1):
    for k in range(0, 12):
        await pg.evaluate(f"window.__setTime({t0 + (t1 - t0) * k / 12})")
    await pg.evaluate("document.fonts.ready")
    await pg.wait_for_function("Array.from(document.images).every(i => i.complete)")


async def renderizar_clipe(url, nome, c, proj, destino, log=print):
    """Grava os quadros do clipe `c` (fundo transparente) e gera `destino` (.mov). w/h = tamanho de CSS do projeto."""
    from playwright.async_api import async_playwright
    w = proj.get("largura_css", proj["largura"])
    h = proj.get("altura_css", proj["altura"])
    fator = proj["largura"] / w
    fps = proj["fps"]
    n = max(1, int(math.ceil(c["dur"] * fps)))
    pasta = destino.parent / f"_q_{destino.stem}"
    shutil.rmtree(pasta, ignore_errors=True)
    pasta.mkdir(parents=True)
    async with async_playwright() as p:
        b, u = await _abrir(p, url, nome, w, h, fator, f"transparente=1&clip={c['id']}")
        pg = await _preparar(b, u, w, h, fator)
        await _aquecer(pg, c["ini"], c["ini"] + c["dur"])
        for i in range(n):
            await pg.evaluate(f"window.__setTime({c['ini'] + i / fps:.6f})")
            await pg.screenshot(path=str(pasta / f"f_{i:06d}.png"), omit_background=True)
        await b.close()
    r = subprocess.run([FFMPEG, "-y", "-v", "error", "-framerate", str(fps), "-i", str(pasta / "f_%06d.png"),
                        "-vf", f"scale={proj['largura']}:{proj['altura']}:flags=lanczos,format=yuva444p10le",
                        "-c:v", "prores_ks", "-profile:v", "4444", "-pix_fmt", "yuva444p10le", str(destino)],
                       capture_output=True, text=True, encoding="utf-8", errors="replace")
    shutil.rmtree(pasta, ignore_errors=True)
    if r.returncode != 0:
        raise RuntimeError("ffmpeg falhou (clipe HTML): " + r.stderr[-800:])


async def renderizar_fundo(url, nome, proj, destino):
    """PNG opaco do fundo (gradiente ou imagem), tamanho final."""
    from playwright.async_api import async_playwright
    w = proj.get("largura_css", proj["largura"])
    h = proj.get("altura_css", proj["altura"])
    fator = proj["largura"] / w
    async with async_playwright() as p:
        b, u = await _abrir(p, url, nome, w, h, fator, "so_fundo=1")
        pg = await _preparar(b, u, w, h, fator)
        await _aquecer(pg, 0, 1)
        await pg.screenshot(path=str(destino))
        await b.close()
