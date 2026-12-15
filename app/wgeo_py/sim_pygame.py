# --- Wgeometry: simulação interativa em pygame (gerada a partir de um .wsim) ---
# Teclas: ESPAÇO pausa · R reinicia · ↑/↓ velocidade · S um passo · ESC sai · arraste os controles deslizantes com o mouse.
import os
import sys
from collections import deque


def _cor(c, padrao=(40, 40, 40)):
    try:
        c = str(c).lstrip('#')
        return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
    except Exception:  # noqa: BLE001
        return padrao


_FC = {}


def _fc(i, k, d):
    if (i, k) not in _FC:
        _FC[(i, k)] = compila(str(d[k]))
    return _FC[(i, k)]


def principal():
    import pygame
    pygame.init()
    LARG, ALT, LAT = 1100, 660, 290
    tela = pygame.display.set_mode((LARG, ALT))
    pygame.display.set_caption(str(D.get('nome', 'simulação')))
    fonte = pygame.font.SysFont('segoeui,arial', 16)
    fp = pygame.font.SysFont('segoeui,arial', 13)
    ft = pygame.font.SysFont('segoeui,arial', 18, bold=True)
    relogio = pygame.time.Clock()
    tipo = D.get('tipo', 'edo')
    FUNDO, TINTA, SUAVE, BORDA = (250, 250, 247), (30, 32, 38), (110, 115, 128), (205, 205, 198)

    series = D.get('series', [])
    tem_series = bool(series) and tipo in ('edo', 'mapa')
    area_cena = pygame.Rect(0, 0, LARG - LAT, ALT - (200 if tem_series else 0))
    area_ser = pygame.Rect(0, ALT - 200, LARG - LAT, 200)

    modelo = Modelo(D) if tipo in ('edo', 'mapa') else None
    import numpy as np
    vida = Vida(D, np) if tipo == 'vida' else None
    params = modelo.params if modelo else {p['nome']: float(p['valor']) for p in D.get('params', [])}
    campo_f = compila(D['expr'], np_mode=True) if tipo == 'campo' and D.get('expr') else None
    hist = [deque(maxlen=900) for _ in series]
    rastros = {}
    ser_f = [compila(s['expr']) for s in series]
    des = D.get('desenhos', [])
    info = [(i.get('rot', ''), compila(i['expr'])) for i in D.get('info', [])]
    vista = D.get('vista', {'xmin': -1, 'xmax': 1, 'ymin': -1, 'ymax': 1, 'igual': True})
    estado = {'pausa': False, 'vel': 1, 'arrasta': None, 'erro': ''}
    sliders = []
    y0 = 70
    for p in D.get('params', []):
        sliders.append({'p': p, 'rect': pygame.Rect(LARG - LAT + 18, y0 + 20, LAT - 40, 8)})
        y0 += 48

    def mapeia(rect):
        sx = rect.w / (vista['xmax'] - vista['xmin'])
        sy = rect.h / (vista['ymax'] - vista['ymin'])
        if vista.get('igual', True):
            s = min(sx, sy)
            ox = rect.x + rect.w / 2 - s * (vista['xmin'] + vista['xmax']) / 2
            oy = rect.y + rect.h / 2 + s * (vista['ymin'] + vista['ymax']) / 2
            return (lambda x: ox + s * x), (lambda y: oy - s * y), s, s
        ox = rect.x - sx * vista['xmin']
        oy = rect.y + rect.h + sy * vista['ymin']
        return (lambda x: ox + sx * x), (lambda y: oy - sy * y), sx, sy

    def valor_slider(s, x):
        r, p = s['rect'], s['p']
        f = min(1, max(0, (x - r.x) / r.w))
        v = p['min'] + f * (p['max'] - p['min'])
        passo = float(p.get('passo', 0) or 0)
        if passo:
            v = round(v / passo) * passo
        params[p['nome']] = float(v)

    def reinicia():
        if modelo:
            modelo.reset()
        if vida:
            vida.reset()
        for h in hist:
            h.clear()
        rastros.clear()
        estado['t0'] = 0.0

    def desenha_series(env):
        pygame.draw.rect(tela, (255, 255, 255), area_ser)
        pygame.draw.rect(tela, BORDA, area_ser, 1)
        todos = [v for h in hist for (_, v) in h]
        if not todos:
            return
        lo, hi = min(todos), max(todos)
        if hi - lo < 1e-9:
            hi, lo = hi + 1, lo - 1
        pad = (hi - lo) * 0.1
        lo, hi = lo - pad, hi + pad
        t_ini = min(h[0][0] for h in hist if h)
        t_fim = max(h[-1][0] for h in hist if h)
        if t_fim - t_ini < 1e-9:
            t_fim = t_ini + 1
        r = area_ser.inflate(-24, -30)
        r.y += 8
        if lo < 0 < hi:
            yz = r.bottom - (0 - lo) / (hi - lo) * r.h
            pygame.draw.line(tela, BORDA, (r.x, yz), (r.right, yz))
        for k, s in enumerate(series):
            pts = [(r.x + (t - t_ini) / (t_fim - t_ini) * r.w, r.bottom - (v - lo) / (hi - lo) * r.h) for (t, v) in hist[k]]
            if len(pts) > 1:
                pygame.draw.lines(tela, _cor(s.get('cor', '#1565c0')), False, pts, 2)
            tela.blit(fp.render(s.get('rot', ''), True, _cor(s.get('cor', '#1565c0'))), (area_ser.x + 12 + 110 * k, area_ser.y + 4))
        tela.blit(fp.render('%.3g' % hi, True, SUAVE), (area_ser.x + 4, r.y - 2))
        tela.blit(fp.render('%.3g' % lo, True, SUAVE), (area_ser.x + 4, r.bottom - 12))

    def desenha_edo(env):
        fx, fy, sx, sy = mapeia(area_cena)
        pygame.draw.rect(tela, (255, 255, 255), area_cena)
        pygame.draw.rect(tela, BORDA, area_cena, 1)
        if D.get('eixos', False):
            pygame.draw.line(tela, BORDA, (area_cena.x, fy(0)), (area_cena.right, fy(0)))
            pygame.draw.line(tela, BORDA, (fx(0), area_cena.y), (fx(0), area_cena.bottom))
        for i, d in enumerate(des):
            c = _cor(d.get('cor', '#c62828'))
            ev = lambda k, i=i, d=d: float(_fc(i, k, d)(env)) if k in d else 0.0  # noqa: E731
            t = d['t']
            if t == 'linha':
                pygame.draw.line(tela, c, (fx(ev('x1')), fy(ev('y1'))), (fx(ev('x2')), fy(ev('y2'))), int(d.get('esp', 2)))
            elif t == 'ponto':
                px_, py_ = fx(ev('x')), fy(ev('y'))
                n = int(d.get('rastro', 0))
                if n:
                    r_ = rastros.setdefault(i, deque(maxlen=n))
                    if not estado['pausa']:
                        r_.append((px_, py_))
                    if len(r_) > 1:
                        pygame.draw.lines(tela, tuple(int(a * 0.4 + 255 * 0.6) for a in c), False, list(r_), 2)
                pygame.draw.circle(tela, c, (int(px_), int(py_)), int(d.get('r', 8)))
            elif t == 'circulo':
                pygame.draw.circle(tela, c, (int(fx(ev('x'))), int(fy(ev('y')))), max(1, int(ev('raio') * sx)), 0 if d.get('preenche') else 2)
            elif t == 'vetor':
                x, y = ev('x'), ev('y')
                dx, dy = ev('dx') * float(d.get('escala', 1)), ev('dy') * float(d.get('escala', 1))
                a, b = (fx(x), fy(y)), (fx(x + dx), fy(y + dy))
                pygame.draw.line(tela, c, a, b, 3)
                import math
                ang = math.atan2(b[1] - a[1], b[0] - a[0])
                for da in (2.6, -2.6):
                    pygame.draw.line(tela, c, b, (b[0] + 12 * math.cos(ang + da), b[1] + 12 * math.sin(ang + da)), 3)

    def desenha_vida():
        pygame.draw.rect(tela, (255, 255, 255), area_cena)
        n = vida.n
        lado = min(area_cena.w, area_cena.h) // n
        ox = area_cena.x + (area_cena.w - lado * n) // 2
        oy = area_cena.y + (area_cena.h - lado * n) // 2
        for i in range(n):
            for j in range(n):
                if vida.m[i, j]:
                    pygame.draw.rect(tela, (30, 90, 160), (ox + j * lado, oy + i * lado, lado - 1, lado - 1))
        pygame.draw.rect(tela, BORDA, (ox, oy, lado * n, lado * n), 1)
        return ox, oy, lado

    def desenha_campo(t):
        nx, ny = 220, int(220 * area_cena.h / area_cena.w)
        x = np.linspace(vista['xmin'], vista['xmax'], nx)
        y = np.linspace(vista['ymax'], vista['ymin'], ny)
        X, Y = np.meshgrid(x, y)
        env = dict(params)
        env.update(x=X, y=Y, t=t)
        Z = np.asarray(campo_f(env), dtype=float) + 0 * X
        a = max(1e-9, float(D.get('amp', 2)))
        z = np.clip(Z / a, -1, 1)
        rgb = np.zeros((ny, nx, 3), dtype=np.uint8)
        rgb[..., 0] = np.where(z > 0, 255, 255 + z * 200).astype(np.uint8)
        rgb[..., 1] = (255 - np.abs(z) * 200).astype(np.uint8)
        rgb[..., 2] = np.where(z < 0, 255, 255 - z * 200).astype(np.uint8)
        sup = pygame.surfarray.make_surface(rgb.swapaxes(0, 1))
        tela.blit(pygame.transform.smoothscale(sup, (area_cena.w, area_cena.h)), area_cena.topleft)

    def painel(env):
        pygame.draw.rect(tela, (242, 241, 236), (LARG - LAT, 0, LAT, ALT))
        pygame.draw.line(tela, BORDA, (LARG - LAT, 0), (LARG - LAT, ALT))
        tela.blit(ft.render(str(D.get('nome', 'Simulação'))[:26], True, TINTA), (LARG - LAT + 14, 12))
        tela.blit(fp.render('ESPAÇO pausa · R reinicia · ↑↓ velocidade', True, SUAVE), (LARG - LAT + 14, 40))
        for s in sliders:
            p, r = s['p'], s['rect']
            tela.blit(fonte.render('%s = %.3g' % (p.get('rot', p['nome']), params[p['nome']]), True, TINTA), (r.x, r.y - 20))
            pygame.draw.rect(tela, BORDA, r, border_radius=4)
            f = (params[p['nome']] - p['min']) / ((p['max'] - p['min']) or 1)
            pygame.draw.circle(tela, (21, 101, 192), (int(r.x + f * r.w), r.centery), 9)
        yy = y0 + 14
        for rot, f in info:
            try:
                tela.blit(fonte.render('%s = %.4g' % (rot, f(env)), True, TINTA), (LARG - LAT + 14, yy))
            except Exception:  # noqa: BLE001
                pass
            yy += 22
        tela.blit(fp.render('velocidade ×%d%s' % (estado['vel'], '   (pausado)' if estado['pausa'] else ''), True, SUAVE), (LARG - LAT + 14, ALT - 26))

    reinicia()
    celula = None
    rodando = True
    acum = 0.0
    while rodando:
        for ev in pygame.event.get():
            if ev.type == pygame.QUIT or (ev.type == pygame.KEYDOWN and ev.key == pygame.K_ESCAPE):
                rodando = False
            elif ev.type == pygame.KEYDOWN:
                if ev.key == pygame.K_SPACE:
                    estado['pausa'] = not estado['pausa']
                elif ev.key == pygame.K_r:
                    reinicia()
                elif ev.key == pygame.K_UP:
                    estado['vel'] = min(32, estado['vel'] * 2)
                elif ev.key == pygame.K_DOWN:
                    estado['vel'] = max(1, estado['vel'] // 2)
                elif ev.key == pygame.K_s:
                    (modelo or vida).passo()
            elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
                for s in sliders:
                    if s['rect'].inflate(10, 24).collidepoint(ev.pos):
                        estado['arrasta'] = s
                        valor_slider(s, ev.pos[0])
                if vida and celula and area_cena.collidepoint(ev.pos):
                    ox, oy, lado = celula
                    j, i = (ev.pos[0] - ox) // lado, (ev.pos[1] - oy) // lado
                    if 0 <= i < vida.n and 0 <= j < vida.n:
                        vida.m[i, j] ^= 1
            elif ev.type == pygame.MOUSEMOTION and estado['arrasta']:
                valor_slider(estado['arrasta'], ev.pos[0])
            elif ev.type == pygame.MOUSEBUTTONUP:
                estado['arrasta'] = None
        # avanço
        if not estado['pausa']:
            if tipo == 'edo':
                for _ in range(int(D.get('passos_por_quadro', 4)) * estado['vel']):
                    modelo.passo()
            elif tipo == 'mapa':
                acum += 0.2 * estado['vel']
                while acum >= 1:
                    modelo.passo()
                    acum -= 1
            elif tipo == 'vida':
                acum += 0.25 * estado['vel']
                while acum >= 1:
                    vida.passo()
                    acum -= 1
            elif tipo == 'campo':
                estado['t0'] = estado.get('t0', 0.0) + 0.03 * estado['vel']
        tela.fill(FUNDO)
        try:
            env = modelo.env() if modelo else dict(params)
            if modelo and not estado['pausa']:
                for k, f in enumerate(ser_f):
                    hist[k].append((modelo.t, float(f(env))))
            if tipo in ('edo', 'mapa'):
                desenha_edo(env)
                if tem_series:
                    desenha_series(env)
            elif tipo == 'vida':
                celula = desenha_vida()
            elif tipo == 'campo':
                desenha_campo(estado.get('t0', 0.0))
            painel(env if modelo else {})
        except Exception as e:  # noqa: BLE001
            estado['erro'] = '%s: %s' % (type(e).__name__, e)
            tela.blit(fonte.render('Erro: ' + estado['erro'][:90], True, (200, 40, 40)), (14, 14))
        pygame.display.flip()
        relogio.tick(int(os.environ.get('WGEO_FPS', 60)))
    pygame.quit()


if __name__ == '__main__':
    principal()
