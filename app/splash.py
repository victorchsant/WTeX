"""WTeX — abertura de carregamento: retângulo na proporção áurea (1 : 1,618), fundo branco, borda preta fina (como o ícone) e o nome.
Só biblioteca padrão (tkinter). Uso: splash.py <url-do-servidor> [segundos-máximos]
Fecha sozinha quando o programa responde (/api/splash) ou depois do tempo máximo."""
import json
import math
import os
import re
import sys
import threading
import time
import tkinter as tk
import tkinter.font as tkfont
import urllib.request

LARGURA = 440
ALTURA = round(LARGURA / ((1 + math.sqrt(5)) / 2))          # 272
MINIMO = 1.4                                                 # fica visível ao menos este tempo (s)


def tema_escuro():
    """mesmo critério do programa: tema salvo em dados/tema.txt (auto = claro das 6h às 18h; sem arquivo = auto)"""
    try:
        dados = os.environ.get('WTEX_DADOS') or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dados')
        with open(os.path.join(dados, 'tema.txt'), encoding='utf-8') as f:
            t = f.read().strip()
    except OSError:
        t = 'auto'
    if t == 'escuro':
        return True
    if t == 'claro':
        return False
    return not (6 <= time.localtime().tm_hour < 18)


def cores_do_tema():
    """cores do tema personalizado (dados/tema_cores.json, gravado pelo programa), ou None"""
    try:
        dados = os.environ.get('WTEX_DADOS') or os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'dados')
        with open(os.path.join(dados, 'tema_cores.json'), encoding='utf-8') as f:
            c = json.load(f)
        if all(re.fullmatch(r'#[0-9a-fA-F]{6}', c.get(k, '')) for k in ('fundo', 'tinta', 'trilho', 'destaque')):
            return c
    except (OSError, ValueError, AttributeError):
        pass
    return None


def recolore(caminho, fundo, tinta):
    """o desenho da abertura é de uma cor só sobre o fundo claro: o quanto cada ponto é escuro vira a mistura entre as cores do tema (o contorno continua suave)"""
    from PIL import Image, ImageOps
    quanto = ImageOps.invert(Image.open(caminho).convert('L'))
    return Image.composite(Image.new('RGB', quanto.size, tinta), Image.new('RGB', quanto.size, fundo), quanto)


def main():
    escuro = tema_escuro()
    FUNDO, TINTA, TRILHO = ('#14161a', '#e6e7ea', '#3a3e48') if escuro else ('white', 'black', '#cfcfcf')
    cores = cores_do_tema()
    if cores:
        FUNDO, TINTA, TRILHO = cores['fundo'], cores['tinta'], cores['trilho']
    BARRA = cores['destaque'] if cores else TINTA          # a barra de carregamento usa a cor de destaque do tema
    base = (sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8791').rstrip('/')
    maximo = float(sys.argv[2]) if len(sys.argv) > 2 else 30
    raiz = tk.Tk()
    raiz.overrideredirect(True)
    raiz.attributes('-topmost', True)
    raiz.configure(bg=FUNDO)
    x, y = (raiz.winfo_screenwidth() - LARGURA) // 2, (raiz.winfo_screenheight() - ALTURA) // 2 - 20
    raiz.geometry('%dx%d+%d+%d' % (LARGURA, ALTURA, x, y))
    c = tk.Canvas(raiz, width=LARGURA, height=ALTURA, bg=FUNDO, highlightthickness=0)
    c.pack()
    try:                                                      # imagem suavizada (gera_splash.py); sem ela, desenha direto (serrilhado)
        pasta = os.path.dirname(os.path.abspath(__file__))
        if cores:
            from PIL import ImageTk
            img = ImageTk.PhotoImage(recolore(os.path.join(pasta, 'splash.png'), FUNDO, TINTA))
        else:
            img = tk.PhotoImage(file=os.path.join(pasta, 'splash_escuro.png' if escuro else 'splash.png'))
        c.create_image(0, 0, image=img, anchor='nw')
        c.imagem = img
    except Exception:
        m = round(ALTURA * 0.022)                                 # margem branca até a borda, como no ícone
        c.create_rectangle(m, m, LARGURA - m, ALTURA - m, outline=TINTA, width=2)
        # W em \mathbb (𝕎, U+1D54E) + "TeX" em serifa; o conjunto é centralizado pela caixa medida
        cy = ALTURA * 0.46
        w = c.create_text(0, cy, text='𝕎', fill=TINTA, font=('Cambria Math', 66), anchor='e')
        tex = c.create_text(0, cy, text='TeX', fill=TINTA, font=('Times New Roman', 62), anchor='w')
        a, b = c.bbox(w), c.bbox(tex)
        dx = LARGURA / 2 - (a[0] + b[2]) / 2
        c.move(w, dx, 0); c.move(tex, dx, 0)
    # "ECOSYSTEM" discreto sob o nome: sans leve, caixa-alta, espaçada. Desenhado com Pillow em 4x e reduzido (bordas suaves, sem as franjas coloridas do texto do Tk);
    # a cor é a da tinta do tema com transparência, então o claro e o escuro são o mesmo desenho com as cores invertidas.
    try:
        from PIL import Image, ImageDraw, ImageFont, ImageTk
        SS2, TAM, TRACK = 4, 15, 6
        fonte = None
        for nome_f in ('segoeuil.ttf', 'segoeui.ttf', 'arial.ttf'):
            try:
                fonte = ImageFont.truetype(os.path.join(os.environ.get('WINDIR', 'C:/Windows'), 'Fonts', nome_f), TAM * SS2)
                break
            except Exception:
                continue
        if fonte is None:
            raise RuntimeError('sem fonte')
        palavra = 'ECOSYSTEM'
        larg = [fonte.getlength(ch) for ch in palavra]
        W2 = int(sum(larg) + TRACK * SS2 * (len(palavra) - 1)) + 8 * SS2
        H2 = int(TAM * SS2 * 1.6)
        im2 = Image.new('RGBA', (W2, H2), (0, 0, 0, 0))
        d2 = ImageDraw.Draw(im2)
        cor_tx = (tuple(int(TINTA.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)) if TINTA.startswith('#') else (0, 0, 0)) + (170,)
        x2 = 4 * SS2
        for ch, lg in zip(palavra, larg):
            d2.text((x2, H2 * 0.18), ch, font=fonte, fill=cor_tx)
            x2 += lg + TRACK * SS2
        im2 = im2.resize((W2 // SS2, H2 // SS2), Image.LANCZOS)
        foto_eco = ImageTk.PhotoImage(im2)
        c.create_image(LARGURA / 2, ALTURA * 0.635, image=foto_eco, anchor='center')
        c.foto_eco = foto_eco
    except Exception:          # sem Pillow: texto do Tk
        cinza = '#8b909b' if escuro else '#7a7a7a'
        fam = next((x for x in ('Segoe UI Light', 'Segoe UI', 'Helvetica') if x in tkfont.families()), 'Helvetica')
        c.create_text(LARGURA / 2, ALTURA * 0.635, text=' '.join('ECOSYSTEM'), fill=cinza, font=(fam, 10), anchor='center')
    # segmento de carregamento: traços nas somas parciais de 1/2 + 1/4 + 1/8 + … (0, 1/2, 3/4, 7/8, …). A linha engrossa conforme avança; ao alcançar
    # um traço ele vira um ponto; no fim ela chega ao traço superior (extremidade) do segmento. O avanço acompanha o carregamento REAL (o servidor conta os
    # arquivos já entregues e a página informa as etapas); sem novidades, a barra só se arrasta devagar e nunca chega ao fim antes do programa estar pronto.
    lx0, lx1, ly = LARGURA * 0.20, LARGURA * 0.80, ALTURA * 0.80
    pos = [1 - 2.0 ** -n for n in range(7)] + [1.0]
    X = lambda s: lx0 + (lx1 - lx0) * s
    ult = len(pos) - 1          # o primeiro e o último traços são mais altos e grossos; os do meio, pequenos
    marcas = [{'s': s, 'k': k, 't': None} for k, s in enumerate(pos)]
    try:                                                      # barra suavizada (4x e reduzida) quando o Pillow está disponível
        from PIL import Image, ImageDraw, ImageTk
        SS, MARG, ALT = 4, 14, 34
        W_REG = int(lx1 - lx0) + 2 * MARG
        cor_t = tuple(int(BARRA.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4)) if BARRA.startswith('#') else (0, 0, 0)
        cor_r = tuple(int(TRILHO.lstrip('#')[i:i + 2], 16) for i in (0, 2, 4))
        item = c.create_image(lx0 - MARG, ly - ALT / 2, anchor='nw')
        PIL_OK = True
    except Exception:
        PIL_OK = False
        c.create_line(lx0, ly, lx1, ly, fill=TRILHO, width=1)
        for mk in marcas:
            k = mk['k']
            mk['tr'] = c.create_line(X(mk['s']), ly - (9 if k in (0, ult) else 4), X(mk['s']), ly + (9 if k in (0, ult) else 4), fill=TINTA, width=2 if k in (0, ult) else 1)
            mk['pt'] = None
        barra = c.create_line(lx0, ly, lx0, ly, fill=TINTA, width=1, capstyle='round')
    t0 = time.time()
    estado = {'pronto_em': None, 'vis': 0.0, 'fim_em': None, 'ant': t0, 'prog': 0.0, 'prog_t': t0, 'alvo': 0.0}

    def consulta():                                           # o servidor é consultado numa thread à parte: a animação nunca espera pela rede
        while estado['pronto_em'] is None and time.time() - t0 < maximo:
            try:
                with urllib.request.urlopen(base + '/api/splash', timeout=0.8) as r:
                    corpo = r.read()
                    if b'true' in corpo and b'"pronto": true' in corpo.replace(b'":true', b'": true'):
                        estado['pronto_em'] = time.time()
                    m = re.search(rb'"prog":\s*([0-9.]+)', corpo)
                    if m:
                        v = float(m.group(1))
                        if v > estado['prog'] + 1e-4:
                            estado['prog'], estado['prog_t'] = v, time.time()
            except Exception:
                pass
            time.sleep(0.2)
    threading.Thread(target=consulta, daemon=True).start()

    def suave(x):                                             # ease-out para o nascimento dos pontos
        return 1 - (1 - x) ** 3

    def raio(mk, agora):
        R = 6 if mk['k'] == ult else 4
        if mk['t'] is None:
            return 0
        f = (agora - mk['t']) / 0.26
        return R if f >= 1 else R * (suave(f) + 0.25 * math.sin(math.pi * f) * (1 - f))

    def desenha_pil(s, agora):
        im = Image.new('RGBA', (W_REG * SS, ALT * SS), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        cy = ALT / 2 * SS
        x_ = lambda sx: (MARG + (lx1 - lx0) * sx) * SS
        d.line([(MARG * SS, cy), (x_(1.0), cy)], fill=cor_r + (255,), width=max(1, SS))
        for mk in marcas:
            h = 9 if mk['k'] in (0, ult) else 4
            if mk['t'] is None:
                d.line([(x_(mk['s']), cy - h * SS), (x_(mk['s']), cy + h * SS)], fill=cor_t + (255,), width=(2 if mk['k'] in (0, ult) else 1) * SS)
        w = (1 + 3 * s) * SS
        if s > 0:
            d.line([(x_(0), cy), (x_(s), cy)], fill=cor_t + (255,), width=int(w))
            for xe in (x_(0), x_(s)):
                d.ellipse([xe - w / 2, cy - w / 2, xe + w / 2, cy + w / 2], fill=cor_t + (255,))
        for mk in marcas:
            r = raio(mk, agora) * SS
            if mk['t'] is not None and mk['k'] and r > 0:
                xe = x_(mk['s'])
                d.ellipse([xe - r, cy - r, xe + r, cy + r], fill=cor_t + (255,))
        foto = ImageTk.PhotoImage(im.resize((W_REG, ALT), Image.LANCZOS))
        c.itemconfigure(item, image=foto)
        c.foto = foto

    def passo():
        agora = time.time(); dt = min(0.1, agora - estado['ant']); estado['ant'] = agora
        if estado['pronto_em']:
            alvo = 1.0
        else:
            base = max(estado['prog'], min(0.10, 0.10 * (agora - t0) / 1.2))          # o primeiro trecho nasce com o servidor subindo
            parado = agora - estado['prog_t']
            creep = min(0.035, 0.004 * parado)                                      # sem novidades: arrasta-se devagar, sem nunca chegar ao fim
            estado['alvo'] = max(estado['alvo'], min(0.965, base + creep))
            alvo = estado['alvo']
        estado['vis'] += (alvo - estado['vis']) * (1 - math.exp(-dt / (0.22 if not estado['pronto_em'] else 0.14)))          # filtro: sem saltos, em qualquer taxa de quadros
        if estado['pronto_em'] and estado['vis'] > 0.9985:
            estado['vis'] = 1.0
        s = estado['vis']
        for mk in marcas:
            if mk['k'] and mk['t'] is None and s >= mk['s'] - 1e-9:      # o traço vira ponto
                mk['t'] = agora
                if not PIL_OK:
                    c.delete(mk['tr'])
                    x = X(mk['s'])
                    mk['pt'] = c.create_oval(x, ly, x, ly, fill=TINTA, outline=TINTA)
        if PIL_OK:
            desenha_pil(s, agora)
        else:
            c.coords(barra, lx0, ly, X(s), ly)
            c.itemconfigure(barra, width=1 + 3 * s)
            for mk in marcas:
                if mk['pt'] is not None:
                    r = raio(mk, agora)
                    x = X(mk['s'])
                    c.coords(mk['pt'], x - r, ly - r, x + r, ly + r)
        if s >= 1.0 and estado['fim_em'] is None:
            estado['fim_em'] = agora
        if (estado['fim_em'] and agora - estado['fim_em'] >= 0.5 and agora - t0 >= MINIMO) or agora - t0 > maximo:
            raiz.destroy()
            return
        raiz.after(16, passo)
    raiz.after(10, passo)
    raiz.mainloop()


if __name__ == '__main__':
    try:
        main()
    except Exception:
        pass
