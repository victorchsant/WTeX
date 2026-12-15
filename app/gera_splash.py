"""Gera splash.png e splash_escuro.png (só roda no desenvolvimento, precisa do Pillow): a imagem da abertura desenhada com suavização (supersampling 6x).
Ao mudar o desenho, rode:  python gera_splash.py"""
import math
import os
from PIL import Image, ImageDraw, ImageFont

LARGURA = 440
ALTURA = round(LARGURA / ((1 + math.sqrt(5)) / 2))
K = 6
F = r'C:\Windows\Fonts'


def fonte(arq, tam, indice=0):
    return ImageFont.truetype(os.path.join(F, arq), tam * K, index=indice)


def main():
    for arq, fundo, tinta in (('splash.png', 'white', 'black'), ('splash_escuro.png', '#14161a', '#e6e7ea')):
        desenha(arq, fundo, tinta)


def desenha(arq, fundo, tinta):
    im = Image.new('RGB', (LARGURA * K, ALTURA * K), fundo)
    d = ImageDraw.Draw(im)
    m = round(ALTURA * 0.022)
    d.rectangle([m * K, m * K, (LARGURA - m) * K, (ALTURA - m) * K], outline=tinta, width=2 * K)
    fw = fonte('cambria.ttc', 98, 1)             # Cambria Math: 𝕎 (U+1D54E)
    ft = fonte('times.ttf', 88)
    w, tex = '\U0001D54E', 'TeX'
    bw, bt = d.textbbox((0, 0), w, font=fw), d.textbbox((0, 0), tex, font=ft)
    larg = (bw[2] - bw[0]) + (bt[2] - bt[0]) + 2 * K
    x0 = (LARGURA * K - larg) / 2
    cy = ALTURA * 0.46 * K
    # alinha pela linha de base comum (âncora 'ls')
    base = cy + 30 * K
    d.text((x0 - bw[0], base), w, font=fw, fill=tinta, anchor='ls')
    d.text((x0 + (bw[2] - bw[0]) + 2 * K - bt[0], base), tex, font=ft, fill=tinta, anchor='ls')
    # assinatura discreta no canto inferior direito: a cor fica a ~40% do caminho entre o fundo e a tinta
    f, c = Image.new('RGB', (1, 1), fundo).getpixel((0, 0)), Image.new('RGB', (1, 1), tinta).getpixel((0, 0))
    suave = tuple(round(f[i] + (c[i] - f[i]) * 0.40) for i in range(3))
    d.text(((LARGURA - m - 14) * K, (ALTURA - m - 11) * K), '\u00a9 V\u00edctor Ch.', font=fonte('times.ttf', 11), fill=suave, anchor='rs')
    im = im.resize((LARGURA, ALTURA), Image.LANCZOS)
    im.save(os.path.join(os.path.dirname(os.path.abspath(__file__)), arq))
    print('ok', im.size)


if __name__ == '__main__':
    main()
