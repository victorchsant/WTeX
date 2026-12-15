# -*- coding: utf-8 -*-
"""Um quadro só: a imagem exata de um instante como sairia no render em HTML ou no render com Manim, sem gerar o vídeo.

No modo Manim cada elemento nativo é montado com self.add no estado daquele instante (`manim render -s`, ver manim_gen.Base);
o que no render completo vai pelo Chromium (efeitos, formas, imagens) é fotografado pelo Chromium, e tudo é empilhado na
ordem das camadas.
  python -m lrender.render_quadro --nome Exemplo --modo manim --t 3.2 --saida render/quadro_manim.png --url http://127.0.0.1:8800
"""
import argparse
import asyncio
import glob
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.parse
from pathlib import Path

from . import manim_gen, projeto


LIMITE_MANIM = 420          # segundos: um quadro costuma levar de 10 a 60 s


def log(*a):
    print(*a, flush=True)


def cor_direta(im):
    """imagem do Manim (cor já multiplicada pela transparência) para o formato comum"""
    import numpy as np
    from PIL import Image
    a = np.asarray(im.convert('RGBA'), dtype=np.float32)
    alfa = a[..., 3:4]
    rgb = np.where(alfa > 0, np.minimum(255.0, a[..., :3] * 255.0 / np.maximum(alfa, 1.0)), 0)
    return Image.fromarray(np.concatenate([rgb, alfa], axis=-1).round().astype(np.uint8), 'RGBA')


def visiveis(proj, t):
    return [c for c in projeto.visuais(proj) if c['ini'] - 1e-9 <= t < c['ini'] + c['dur'] - 1e-9]


async def _foto(pg, t, destino, transparente):
    for _ in range(2):          # a segunda passagem já encontra fontes e imagens carregadas
        await pg.evaluate(f'window.__setTime({t:.6f})')
        await pg.evaluate('document.fonts.ready')
    await pg.wait_for_function('Array.from(document.images).every(i => i.complete)')
    await pg.evaluate(f'window.__setTime({t:.6f})')
    await pg.screenshot(path=str(destino), omit_background=transparente)


async def _chromium(url, nome, w, h, fator, t, pedidos):
    """pedidos = [(extra da URL, destino, transparente)]; um navegador só para todos"""
    from playwright.async_api import async_playwright
    erros = []
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--font-render-hinting=none', '--disable-lcd-text'])
        for extra, destino, transparente in pedidos:
            pg = await b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=fator)
            pg.on('pageerror', lambda e: erros.append(str(e)))
            await pg.goto(f'{url}/lr/app/render.html?nome={urllib.parse.quote(nome)}&w={w}&h={h}{extra}')
            await pg.wait_for_function('window.__ready === true', timeout=60000)
            await _foto(pg, t, destino, transparente)
            await pg.close()
        await b.close()
    if erros:
        log('ERROS DA PÁGINA:', erros[:3])


def _quadros_manim(proj, clipes, script, media, t, W, H):
    """um PNG transparente por elemento nativo, todos numa chamada só do Manim; {id: caminho}.
    `media` é a mesma pasta do render completo (as fórmulas já compiladas são aproveitadas); o LaTeX falha na pasta temporária do
    Windows quando o nome de usuário tem acento"""
    shutil.rmtree(media / 'images' / script.stem, ignore_errors=True)
    cmd = [sys.executable, '-m', 'manim', 'render', '-s', '-t', '--disable_caching', '-r', f'{W},{H}', '--media_dir', str(media), str(script)] + [f"Clip_{c['id']}" for c in clipes]
    env = dict(os.environ, PYTHONUTF8='1', PYTHONIOENCODING='utf-8', LR_QUADRO=f'{t:.6f}')
    log(f'Manim: montando {len(clipes)} elemento(s)…')
    try:          # sem entrada: se o Manim ou o LaTeX fizerem uma pergunta, falha em vez de esperar para sempre
        r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', env=env, stdin=subprocess.DEVNULL, timeout=LIMITE_MANIM)
    except subprocess.TimeoutExpired:
        log(f'Manim não terminou em {LIMITE_MANIM // 60} minutos e foi interrompido. Causa comum: o LaTeX tentando instalar um pacote que falta.')
        raise SystemExit(1)
    achados = {}
    for c in clipes:
        pngs = sorted(glob.glob(str(media / 'images' / script.stem / f"Clip_{c['id']}*.png")), key=os.path.getmtime)
        if pngs:
            achados[c['id']] = pngs[-1]
    if r.returncode != 0 or len(achados) != len(clipes):
        log('Manim falhou:\n' + (r.stdout + r.stderr)[-2500:])
        raise SystemExit(1)
    return achados


def principal(a):
    t0 = time.time()
    proj = projeto.carregar(a.nome)
    fator = a.fator
    total = projeto.duracao_total(proj)
    t = max(0.0, min(a.t, total - 1.0 / max(1, proj['fps'])))
    saida = projeto.dentro(a.nome, a.saida)
    saida.parent.mkdir(parents=True, exist_ok=True)
    w, h = proj['largura'], proj['altura']
    log('PROGRESSO 0.1')
    if a.modo == 'html':
        asyncio.run(_chromium(a.url, a.nome, w, h, fator, t, [('', saida, False)]))
        log(f'Quadro HTML em t = {t:.2f} s ({time.time() - t0:.1f} s)')
    else:
        from PIL import Image
        proj['altura_projeto'] = proj['altura']
        proj['largura_css'], proj['altura_css'] = w, h
        proj['largura'], proj['altura'] = int(round(w * fator / 2) * 2), int(round(h * fator / 2) * 2)
        W, H = proj['largura'], proj['altura']
        vis = visiveis(proj, t)
        nativos_ids = {c['id'] for c in manim_gen.clipes_manim(proj)}
        nativos = [c for c in vis if c['id'] in nativos_ids]
        outros = [c for c in vis if c['id'] not in nativos_ids]
        log(f'Quadro Manim em t = {t:.2f} s: {len(nativos)} elemento(s) no Manim, {len(outros)} no Chromium')
        pasta = Path(tempfile.mkdtemp(prefix='lr_quadro_'))
        try:
            pm = projeto.pasta(a.nome) / 'manim'
            pm.mkdir(exist_ok=True)
            script = pm / 'cenas_quadro.py'          # não mexe no cenas.py do render completo
            script.write_text(manim_gen.gerar_script(proj), encoding='utf-8', newline='\n')
            camadas = _quadros_manim(proj, nativos, script, pm / 'media', t, W, H) if nativos else {}
            log('PROGRESSO 0.6')
            fundo = pasta / 'fundo.png'
            ft = proj.get('fundoTipo', 'cor')
            pedidos = [(f"&transparente=1&clip={c['id']}", pasta / f"h_{c['id']}.png", True) for c in outros]
            if ft in ('gradiente', 'imagem', 'video'):
                pedidos.append(('&so_fundo=1', fundo, False))
            if pedidos:
                asyncio.run(_chromium(a.url, a.nome, w, h, fator, t, pedidos))
            camadas.update({c['id']: str(pasta / f"h_{c['id']}.png") for c in outros})
            if fundo.exists():
                tela = Image.open(fundo).convert('RGBA').resize((W, H), Image.LANCZOS)
            else:
                cor = (proj.get('fundo') or '#0b0f1a').lstrip('#')
                tela = Image.new('RGBA', (W, H), tuple(int(cor[i:i + 2], 16) for i in (0, 2, 4)) + (255,))
            for c in vis:          # de baixo para cima
                im = Image.open(camadas[c['id']]).convert('RGBA')
                if c['id'] in nativos_ids:
                    im = cor_direta(im)
                if im.size != (W, H):
                    im = im.resize((W, H), Image.LANCZOS)
                tela.alpha_composite(im)
            tela.convert('RGB').save(saida)
        finally:
            shutil.rmtree(pasta, ignore_errors=True)
        log(f'Quadro pronto em {time.time() - t0:.1f} s')
    log('PROGRESSO 1.0')
    log(f'ARQUIVO {saida}')


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--nome', required=True)
    ap.add_argument('--modo', choices=['html', 'manim'], default='html')
    ap.add_argument('--t', type=float, required=True)
    ap.add_argument('--saida', default='render/quadro.png')
    ap.add_argument('--fator', type=float, default=1.0)
    ap.add_argument('--url', default='http://127.0.0.1:8800')
    principal(ap.parse_args())
