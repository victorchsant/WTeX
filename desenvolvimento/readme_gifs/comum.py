"""Shared setup for the README GIFs: an isolated test server (throw-away data folder, own ports), an invented English
document, and a browser page with the English interface, light theme and coloured statements.

Nothing personal ends up in the GIFs: the document is written here, the library uses an invented article, and the
program runs on a brand-new data folder.  Run from the project root:   python desenvolvimento/readme_gifs/gerar.py"""
import datetime
import glob
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from contextlib import contextmanager
from pathlib import Path

from playwright.sync_api import sync_playwright

RAIZ = Path(__file__).resolve().parents[2]
TRABALHO = Path(os.environ.get('WTEX_GIF_PASTA') or r'C:\Users\Public\wtex_readme_gifs')          # caminho SEM acentos: o pdflatex do MiKTeX falha com eles
SAIDA = RAIZ / 'docs' / 'gifs'
PORTA, PORTA_TA = 8855, 8856
# o TexAnalyst precisa do Python que tem as bibliotecas dele; WTEX_PY troca
PY = os.environ.get('WTEX_PY') or next(iter(glob.glob(str(RAIZ.parent / 'Leitor de Enunciados' / 'ambiente' / 'Scripts' / 'python.exe'))), sys.executable)

TEX = (Path(__file__).resolve().parent / 'sequences_en.tex').read_text(encoding='utf-8')          # the ready-made "Cauchy sequences" example, in English
PDFJS = """async ([contem, depois]) => { const f = window.WTeX.pdfFonte(); const j = await (await fetch('/api/pdf/palavras?' + f.q + '&v=' + f.v)).json();
  for (let i = 0; i < j.paginas.length; i++) { const p = j.paginas[i]; const a = depois ? p.p.findIndex(w => w[4].includes(depois)) : 0; if (a < 0) continue; const k = p.p.findIndex((w, x) => x >= a && w[4].includes(contem)); if (k < 0) continue;
    const wrap = document.querySelector('#pdfwrap'), pg = document.querySelector('#pdf-paginas').children[i], w = p.p[k]; wrap.scrollTop += pg.getBoundingClientRect().top - wrap.getBoundingClientRect().top - 120;
    const r = pg.getBoundingClientRect();
    return { x: r.left + (w[0] + w[2]) / 2 / p.w * r.width, y: r.top + (w[1] + w[3]) / 2 / p.h * r.height, palavra: w[4] }; } return null; }"""


def doc_demo(nome='sequences.tex', erro=False):
    TRABALHO.mkdir(parents=True, exist_ok=True)
    f = TRABALHO / nome
    f.write_text(TEX.replace('(x+1)^2 = x^2+2x+1', '(x+1)^2 = x^2+x+1') if erro else TEX, encoding='utf-8')
    return f


@contextmanager
def servidor():
    dados = TRABALHO / 'dados'
    shutil.rmtree(dados, ignore_errors=True)
    dados.mkdir(parents=True)
    env = dict(os.environ, WTEX_DADOS=str(dados), WTEX_PORTA=str(PORTA), WTEX_SEM_SPLASH='1', WTEX_BIBLIOTECA_PORTA=str(PORTA_TA),
               TEXANALYST_DADOS=str(TRABALHO / 'ta'), TEXANALYST_PORTA=str(PORTA_TA), PYTHONUTF8='1')
    log = open(TRABALHO / 'servidor.log', 'w', encoding='utf-8')
    p = subprocess.Popen([PY, '-u', 'servidor.py', '--sem-navegador'], cwd=str(RAIZ / 'app'), env=env, stdout=log, stderr=subprocess.STDOUT)
    try:
        for _ in range(100):
            try:
                urllib.request.urlopen('http://127.0.0.1:%d/api/ping' % PORTA, timeout=1)
                break
            except Exception:
                time.sleep(0.3)
        else:
            raise SystemExit('The test server did not start (is another WTeX using port %d?).' % PORTA)
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='msedge')
            try:
                yield b
            finally:
                b.close()
    finally:
        subprocess.run(['taskkill', '/PID', str(p.pid), '/T', '/F'], capture_output=True)
        log.close()


OPC = {'colorir': True, 'corTex': True, 'iaBarra': False, 'idiomaUI': 'en', 'tema': 'claro'}


def abre(b, tex, vw=1500, vh=850, dpr=2.0, espera=4000, opc=None):
    """the WTeX page with a fixed clock (light theme), English interface and an invented document"""
    ctx = b.new_context(viewport={'width': vw, 'height': vh}, device_scale_factor=dpr)
    ctx.clock.set_fixed_time(datetime.datetime(2026, 12, 11, 12, 0, 0))
    ctx.add_init_script("try{localStorage.setItem('wtex_opc', JSON.stringify(%s))}catch(e){}" % json.dumps(dict(OPC, **(opc or {}))))
    pg = ctx.new_page()
    pg.erros = []
    pg.on('pageerror', lambda e: pg.erros.append(str(e)))
    pg.route('**/api/config', lambda r: r.fulfill(json={'chaves': {}}))
    pg.route('**/api/inicial*', lambda r: r.fulfill(json={'caminho': str(tex), 'tex': tex.read_text(encoding='utf-8')}))
    pg.goto('http://127.0.0.1:%d/' % PORTA)
    pg.wait_for_timeout(espera)
    return pg


def esconde_arvore(pg):
    pg.evaluate("document.querySelectorAll('.lado-seta').forEach(e => { if (e.offsetParent && e.classList.contains('esq')) e.click(); })")
    pg.wait_for_timeout(600)


def visual(pg):
    pg.click('#bt-modo')
    pg.click('.modo-menu [data-m="visual"]')
    pg.wait_for_timeout(900)
