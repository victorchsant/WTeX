# GIF recorder: captures from a test browser (invented document) with a drawn cursor, click ring, caption and animated zoom
import io, os
from PIL import Image, ImageChops, ImageDraw, ImageFont

CUR = """(() => { if (document.getElementById('__cur')) return;
 const c = document.createElement('div'); c.id = '__cur';
 c.style.cssText = 'position:fixed;left:-50px;top:-50px;width:22px;height:22px;z-index:2147483647;pointer-events:none;filter:drop-shadow(1px 2px 2px rgba(0,0,0,.45))';
 c.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M2 1 L2 17 L6.5 13 L9.5 20 L12.5 18.7 L9.6 12 L15.5 12 Z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>';
 document.body.appendChild(c);
 const r = document.createElement('div'); r.id = '__ring';
 r.style.cssText = 'position:fixed;left:-50px;top:-50px;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;border:3px solid #2f7de1;background:rgba(47,125,225,.22);z-index:2147483646;pointer-events:none;display:none';
 document.body.appendChild(r); })()"""

FONTE = ImageFont.truetype(r'C:\Windows\Fonts\segoeuib.ttf', 21)


def suave(t):
    return t * t * (3 - 2 * t)


class Gravador:
    def __init__(self, pg, largura=960, vw=1500, vh=850):
        self.pg, self.largura, self.quadros, self.x, self.y = pg, largura, [], 40, 40
        self.vw, self.vh, self.texto = vw, vh, ''
        self.cam = (vw / 2, vh / 2, 1.0)          # centro x, centro y, ampliação
        pg.add_style_tag(content='#toast{display:none !important}')
        pg.evaluate(CUR)
        self.cursor(self.x, self.y)

    def cursor(self, x, y):
        self.x, self.y = x, y
        self.pg.evaluate("([x, y]) => { const c = document.getElementById('__cur'); c.style.left = x + 'px'; c.style.top = y + 'px'; }", [x, y])
        self.pg.mouse.move(x, y)

    def legenda(self, texto):
        self.texto = texto or ''

    def _quadro(self):
        im = Image.open(io.BytesIO(self.pg.screenshot())).convert('RGB')
        f = im.width / self.vw
        cx, cy, k = self.cam
        w, h = self.vw / k, self.vh / k
        x0 = min(max(cx - w / 2, 0), self.vw - w); y0 = min(max(cy - h / 2, 0), self.vh - h)
        im = im.crop((round(x0 * f), round(y0 * f), round((x0 + w) * f), round((y0 + h) * f)))
        im = im.resize((self.largura, round(self.largura * self.vh / self.vw)), Image.LANCZOS)
        if self.texto:
            d = ImageDraw.Draw(im, 'RGBA')
            tb = d.textbbox((0, 0), self.texto, font=FONTE); tw, th = tb[2] - tb[0], tb[3] - tb[1]
            x, y = (im.width - tw) / 2, im.height - th - 34
            d.rounded_rectangle([x - 18, y - 9, x + tw + 18, y + th + 15], radius=22, fill=(20, 22, 26, 235))
            d.text((x - tb[0], y - tb[1]), self.texto, font=FONTE, fill='white')
        return im

    def foto(self, ms=120):
        im = self._quadro()
        if self.quadros and ImageChops.difference(self.quadros[-1][0], im).getbbox() is None:
            self.quadros[-1][1] += ms          # igual ao anterior: só estica
        else:
            self.quadros.append([im, ms])

    def espera(self, ms=700, fotos=1):
        for _ in range(fotos):
            self.pg.wait_for_timeout(ms // fotos if fotos > 1 else 60); self.foto(ms // fotos)

    def alvo(self, a):
        if hasattr(a, 'bounding_box'):          # locator (também dentro de iframe)
            b = a.first.bounding_box()
            return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
        if isinstance(a, str):
            b = self.pg.locator(a).first.bounding_box()
            return b['x'] + b['width'] / 2, b['y'] + b['height'] / 2
        return a

    def mover(self, a, passos=7):
        x, y = self.alvo(a)
        x0, y0 = self.x, self.y
        for i in range(1, passos + 1):
            t = suave(i / passos)
            self.cursor(x0 + (x - x0) * t, y0 + (y - y0) * t); self.foto(55)
        return x, y

    def zoom(self, a, k=2.0, passos=8):
        """a câmera vai até o ponto (seletor ou x, y) ampliando k vezes; zoom(None) volta ao quadro inteiro"""
        cx, cy = (self.vw / 2, self.vh / 2) if a is None else self.alvo(a)
        k1 = 1.0 if a is None else k
        c0 = self.cam
        for i in range(1, passos + 1):
            t = suave(i / passos)
            self.cam = (c0[0] + (cx - c0[0]) * t, c0[1] + (cy - c0[1]) * t, c0[2] + (k1 - c0[2]) * t)
            self.pg.wait_for_timeout(20); self.foto(65)

    def clicar(self, a, direito=False, apos=900):
        x, y = self.mover(a)
        self.pg.evaluate("([x, y]) => { const r = document.getElementById('__ring'); r.style.left = x + 'px'; r.style.top = y + 'px'; r.style.display = 'block'; }", [x, y])
        self.foto(130)
        self.pg.mouse.click(x, y, button='right' if direito else 'left')
        self.pg.evaluate("document.getElementById('__ring').style.display = 'none'")
        self.pg.wait_for_timeout(apos); self.foto(450)

    def arrastar(self, a, b, passos=12):
        x0, y0 = self.mover(a); x1, y1 = b
        self.pg.mouse.down()
        for i in range(1, passos + 1):
            t = suave(i / passos); self.cursor(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t); self.pg.wait_for_timeout(30); self.foto(70)
        self.pg.mouse.up(); self.pg.wait_for_timeout(300); self.foto(300)

    def digitar(self, sel, texto, passo=3):
        self.clicar(sel, apos=250)
        for i in range(0, len(texto), passo):
            self.pg.keyboard.type(texto[i:i + passo]); self.pg.wait_for_timeout(40); self.foto(110)

    def salva(self, caminho, cores=96, fim=1400):
        self.quadros[-1][1] += fim
        base = [q[0].quantize(colors=cores, method=Image.MEDIANCUT, dither=Image.NONE) for q in self.quadros]
        base[0].save(caminho, save_all=True, append_images=base[1:], duration=[q[1] for q in self.quadros], loop=0, optimize=True, disposal=1)
        print(caminho, len(self.quadros), 'quadros', round(os.path.getsize(caminho) / 1e6, 2), 'MB')
