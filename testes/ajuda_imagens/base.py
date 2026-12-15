"""Base do gerador das imagens da ajuda: servidores próprios com dados descartáveis, navegador sem janela, cursor desenhado e GIF.

Nada do que é seu entra nas imagens: o documento é uma cópia do exemplo do WTeX, a biblioteca usa um artigo inventado aqui, e o
programa roda com uma pasta de dados nova. O roteiro para se o documento aberto não for a cópia."""
import io
import json
import os
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from PIL import Image

RAIZ = Path(__file__).resolve().parents[2]
SAIDA = RAIZ / 'app' / 'web' / 'ajuda' / 'img'
TRABALHO = Path(os.environ.get('WTEX_IMG_PASTA') or r'C:\wtex_t\ajuda_gen')
PORTA, PORTA_TA = 8858, 8859
URL, URL_TA = 'http://127.0.0.1:%d/' % PORTA, 'http://127.0.0.1:%d/' % PORTA_TA
DEMO = TRABALHO / 'Meus artigos'
DOC = DEMO / 'sequencias.tex'
VISTA = {'width': 1200, 'height': 720}


def _no_ar(url, limite=40):
    t0 = time.time()
    while time.time() - t0 < limite:
        try:
            urllib.request.urlopen(url, timeout=2).read(10)
            return True
        except Exception:
            time.sleep(0.4)
    return False


def api(url_base, rota, dados=None, metodo=None):
    h = {'Origin': url_base.rstrip('/'), 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json'}
    r = urllib.request.urlopen(urllib.request.Request(url_base + 'api/' + rota, headers=h, method=metodo,
                                                      data=json.dumps(dados).encode() if dados is not None else None), timeout=300)
    return json.loads(r.read())


class Servidores:
    def __init__(self, biblioteca=False):
        self.bib = biblioteca
        self.procs = []

    def __enter__(self):
        for p in (URL, URL_TA):
            if _no_ar(p, 0.5):
                raise SystemExit('Já há um programa respondendo em %s: feche-o antes de gerar as imagens.' % p)
        shutil.rmtree(TRABALHO, ignore_errors=True)
        DEMO.mkdir(parents=True)
        (TRABALHO / 'dados').mkdir()
        shutil.copy(RAIZ / 'exemplos' / 'exemplo2.tex', DOC)
        opc = {'tema': 'claro', 'modo': 'visual'}
        (TRABALHO / 'dados' / 'config.json').write_text(json.dumps({'chaves': {'wtex_opc': json.dumps(opc), 'wtex_formato': json.dumps('documento')}}), encoding='utf-8')
        amb = dict(os.environ, PYTHONUTF8='1', WTEX_DADOS=str(TRABALHO / 'dados'), WTEX_PORTA=str(PORTA), WTEX_SEM_SPLASH='1',
                   WTEX_BIBLIOTECA_PORTA=str(PORTA_TA), TEXANALYST_DADOS=str(TRABALHO / 'ta'), TEXANALYST_PORTA=str(PORTA_TA))
        log = open(TRABALHO / 'servidor.log', 'w', encoding='utf-8')
        self.procs.append(subprocess.Popen([sys.executable, '-u', 'servidor.py', '--sem-navegador'], cwd=str(RAIZ / 'app'), env=amb, stdout=log, stderr=log))
        if self.bib:
            ta = RAIZ / 'texanalyst'          # a cópia atual do código; o Python com as bibliotecas continua na pasta antiga
            py = RAIZ.parent / 'Leitor de Enunciados' / 'ambiente' / 'Scripts' / 'python.exe'
            log2 = open(TRABALHO / 'texanalyst.log', 'w', encoding='utf-8')
            self.procs.append(subprocess.Popen([str(py), '-u', 'servidor.py', '--sem-navegador'], cwd=str(ta / 'app'), env=dict(amb, WTEX_DADOS=str(TRABALHO / 'dados')), stdout=log2, stderr=log2))
            if not _no_ar(URL_TA):
                raise SystemExit('O TexAnalyst não subiu.')
        if not _no_ar(URL):
            raise SystemExit('O WTeX não subiu.')
        return self

    def __exit__(self, *a):
        for p in self.procs:
            subprocess.run(['taskkill', '/PID', str(p.pid), '/T', '/F'], capture_output=True)


CURSOR_JS = r"""
(() => {
  if (window.__cur) return;
  const c = document.createElement('div'); window.__cur = c;
  c.style.cssText = 'position:fixed;left:-50px;top:-50px;z-index:2147483647;pointer-events:none;width:22px;height:26px;margin:-2px 0 0 -3px';
  c.innerHTML = '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M3 2 L3 20 L8 15.5 L11.5 23.5 L15 22 L11.5 14.5 L18 14.5 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  const o = document.createElement('div'); o.style.cssText = 'position:fixed;z-index:2147483646;pointer-events:none;border-radius:50%;border:3px solid #e8590c;background:rgba(232,89,12,.18);display:none';
  document.documentElement.append(o, c);
  document.addEventListener('mousemove', e => { c.style.left = e.clientX + 'px'; c.style.top = e.clientY + 'px'; }, true);
  window.__onda = (x, y, r) => { if (!r) { o.style.display = 'none'; return; } o.style.display = 'block'; o.style.left = (x - r) + 'px'; o.style.top = (y - r) + 'px'; o.style.width = o.style.height = (2 * r) + 'px'; document.documentElement.append(o, c); };
})();
"""


class Gravador:
    """quadros de um GIF tirados do navegador, com o cursor desenhado"""

    def __init__(self, pg, recorte=None):
        self.pg, self.recorte, self.q = pg, recorte, []
        self.x, self.y = VISTA['width'] // 2, VISTA['height'] // 2
        pg.evaluate(CURSOR_JS)
        pg.mouse.move(self.x, self.y)

    def _tira(self):
        return Image.open(io.BytesIO(self.pg.screenshot(clip=self.recorte) if self.recorte else self.pg.screenshot())).convert('RGB')

    def foto(self, ms=90):
        self.q.append((self._tira(), ms))

    def pausa(self, ms=700):
        self.pg.wait_for_timeout(120)
        self.foto(ms)

    @staticmethod
    def centro(alvo, dx=0, dy=0):
        if isinstance(alvo, (tuple, list)):
            return alvo[0] + dx, alvo[1] + dy
        b = alvo.bounding_box()
        return b['x'] + b['width'] / 2 + dx, b['y'] + b['height'] / 2 + dy

    def mover(self, alvo, passos=10, ms=60):
        x, y = self.centro(alvo)
        x0, y0 = self.x, self.y
        for i in range(1, passos + 1):
            k = i / passos
            k = k * k * (3 - 2 * k)
            self.pg.mouse.move(x0 + (x - x0) * k, y0 + (y - y0) * k)
            self.foto(ms)
        self.x, self.y = x, y

    def clicar(self, alvo, passos=10, depois=250, botao='left'):
        self.mover(alvo, passos)
        for r in (9, 17):
            self.pg.evaluate('([x,y,r]) => window.__onda(x,y,r)', [self.x, self.y, r])
            self.foto(90)
        self.pg.mouse.click(self.x, self.y, button=botao)
        self.pg.evaluate('() => window.__onda(0,0,0)')
        self.pg.wait_for_timeout(depois)
        self.foto(120)

    def arrastar(self, de, ate, passos=22):
        self.mover(de)
        self.pg.evaluate('([x,y,r]) => window.__onda(x,y,r)', [self.x, self.y, 14])
        self.foto(250)
        self.pg.mouse.down()
        x, y = self.centro(ate)
        x0, y0 = self.x, self.y
        for i in range(1, passos + 1):
            k = i / passos
            k = k * k * (3 - 2 * k)
            self.pg.mouse.move(x0 + (x - x0) * k, y0 + (y - y0) * k)
            self.pg.wait_for_timeout(60)
            self.pg.evaluate('([x,y,r]) => window.__onda(x,y,r)', [x0 + (x - x0) * k, y0 + (y - y0) * k, 14])
            self.foto(80)
        self.x, self.y = x, y
        self.pg.mouse.up()
        self.pg.evaluate('() => window.__onda(0,0,0)')
        self.pg.wait_for_timeout(300)
        self.foto(200)

    def digitar(self, texto, bloco=3):
        for i in range(0, len(texto), bloco):
            self.pg.keyboard.type(texto[i:i + bloco])
            self.foto(80)

    def salvar(self, nome, largura=900, final=1800):
        SAIDA.mkdir(parents=True, exist_ok=True)
        quadros, tempos = [], []
        for im, ms in self.q:
            if im.width > largura:
                im = im.resize((largura, round(im.height * largura / im.width)), Image.LANCZOS)
            if quadros and im.tobytes() == quadros[-1].tobytes():          # parado: só aumenta o tempo do quadro
                tempos[-1] += ms
            else:
                quadros.append(im)
                tempos.append(ms)
        tempos[-1] += final
        paleta = quadros[-1].quantize(colors=160, method=Image.MEDIANCUT, dither=Image.NONE)
        cores = [im.quantize(palette=paleta, dither=Image.NONE) for im in quadros]
        cores[0].save(SAIDA / (nome + '.gif'), save_all=True, append_images=cores[1:], duration=tempos, loop=0, optimize=True, disposal=1)
        _png(quadros[-1], SAIDA / (nome + '.png'))          # parado, antes de a pessoa pedir a animação
        print('  %s.gif: %d quadros, %.1f s, %d KB' % (nome, len(cores), sum(tempos) / 1000, (SAIDA / (nome + '.gif')).stat().st_size // 1024))


def _png(im, destino):
    im.quantize(colors=200, method=Image.MEDIANCUT, dither=Image.NONE).save(destino, optimize=True)


def foto(pg, nome, recorte=None, largura=1000):
    SAIDA.mkdir(parents=True, exist_ok=True)
    pg.evaluate('() => { if (window.__cur) { window.__cur.style.left = "-50px"; window.__onda(0,0,0); } }')
    im = Image.open(io.BytesIO(pg.screenshot(clip=recorte) if recorte else pg.screenshot())).convert('RGB')
    if im.width > largura:
        im = im.resize((largura, round(im.height * largura / im.width)), Image.LANCZOS)
    _png(im, SAIDA / (nome + '.png'))
    print('  %s.png: %d KB' % (nome, (SAIDA / (nome + '.png')).stat().st_size // 1024))


def abre_wtex(nav, formato='documento', modo=None):
    """página do WTeX com o documento de exemplo copiado (e só ele)"""
    pg = nav.new_page(viewport=VISTA)
    pg.erros = []
    pg.on('pageerror', lambda e: pg.erros.append(str(e)))
    pg.route('**/api/inicial', lambda r: r.fulfill(json={'caminho': str(DOC), 'recentes': []}))
    pg.goto(URL)
    pg.wait_for_function('window.WTeX && WTeX.S && WTeX.S.caminho', timeout=40000)
    aberto = pg.evaluate('WTeX.S.caminho').replace('\\', '/').lower()
    if not aberto.startswith(str(TRABALHO).replace('\\', '/').lower()):
        raise SystemExit('PAREI: o documento aberto não é a cópia (%s).' % aberto)
    pg.wait_for_timeout(2500)
    pg.evaluate('f => WTeX.formato(f)', formato)
    pg.wait_for_timeout(900)
    return pg
