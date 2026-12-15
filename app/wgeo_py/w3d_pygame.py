# --- Wgeometry: superfícies e curvas 3D em pygame (gerada a partir de um .w3d) ---
# Arraste com o mouse para girar · roda = zoom · controles deslizantes à direita · ESPAÇO anima · ESC sai.
import math

_FC = {}
MAPA = [(0.267, 0.005, 0.329), (0.231, 0.322, 0.546), (0.128, 0.567, 0.551), (0.370, 0.789, 0.383), (0.993, 0.906, 0.144)]


def _f(expr):
    if expr not in _FC:
        _FC[expr] = compila(str(expr))
    return _FC[expr]


def _viridis(t):
    t = max(0, min(1, t)) * (len(MAPA) - 1)
    i = min(len(MAPA) - 2, int(t))
    f = t - i
    return tuple(int(255 * (MAPA[i][k] + (MAPA[i + 1][k] - MAPA[i][k]) * f)) for k in range(3))


def _rgb(h):
    h = str(h).lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def malha(o, env):
    N = max(8, min(60, int(o.get('n', 32))))
    e = dict(env)
    num = lambda s: float(_f(s)(dict(env)))  # noqa: E731
    G = []
    if o['tipo'] == 'surf':
        x0, x1, y0, y1 = num(o['x0']), num(o['x1']), num(o['y0']), num(o['y1'])
        f = _f(o['z'])
        for i in range(N + 1):
            fila = []
            for j in range(N + 1):
                e['x'], e['y'] = x0 + (x1 - x0) * i / N, y0 + (y1 - y0) * j / N
                try:
                    fila.append((e['x'], e['y'], float(f(e))))
                except Exception:  # noqa: BLE001
                    fila.append(None)
            G.append(fila)
    elif o['tipo'] == 'psurf':
        u0, u1, v0, v1 = num(o['u0']), num(o['u1']), num(o['v0']), num(o['v1'])
        fx, fy, fz = _f(o['x']), _f(o['y']), _f(o['z'])
        for i in range(N + 1):
            fila = []
            for j in range(N + 1):
                e['u'], e['v'] = u0 + (u1 - u0) * i / N, v0 + (v1 - v0) * j / N
                try:
                    fila.append((float(fx(e)), float(fy(e)), float(fz(e))))
                except Exception:  # noqa: BLE001
                    fila.append(None)
            G.append(fila)
    elif o['tipo'] == 'curva':
        t0, t1 = num(o['t0']), num(o['t1'])
        fx, fy, fz = _f(o['x']), _f(o['y']), _f(o['z'])
        for i in range(401):
            e['t'] = t0 + (t1 - t0) * i / 400
            try:
                G.append((float(fx(e)), float(fy(e)), float(fz(e))))
            except Exception:  # noqa: BLE001
                G.append(None)
    elif o['tipo'] == 'pt':
        G = [(num(o['x']), num(o['y']), num(o['z']))]
    return G


def principal():
    import pygame
    pygame.init()
    LARG, ALT, LAT = 1100, 680, 270
    tela = pygame.display.set_mode((LARG, ALT))
    pygame.display.set_caption('Superfícies 3D')
    fonte = pygame.font.SysFont('segoeui,arial', 16)
    fp = pygame.font.SysFont('segoeui,arial', 13)
    relogio = pygame.time.Clock()
    objs = D['objs']
    cam = dict(D.get('cam', {'az': -60, 'el': 30, 'zoom': 1}))
    sl = [o for o in objs if o['tipo'] == 'slider']
    st = {'arr': None, 'anim': any(o.get('anim') for o in sl), 'cache': None}
    area = pygame.Rect(0, 0, LARG - LAT, ALT)
    mostra_caixa = D.get('caixa', True)
    malha_on = D.get('malha', True)

    def rect_slider(i):
        return pygame.Rect(LARG - LAT + 16, 60 + i * 52 + 22, LAT - 36, 8)

    rodando = True
    while rodando:
        for ev in pygame.event.get():
            if ev.type == pygame.QUIT or (ev.type == pygame.KEYDOWN and ev.key == pygame.K_ESCAPE):
                rodando = False
            elif ev.type == pygame.KEYDOWN and ev.key == pygame.K_SPACE:
                st['anim'] = not st['anim']
                for o in sl:
                    o['anim'] = st['anim']
            elif ev.type == pygame.MOUSEWHEEL:
                cam['zoom'] = max(0.3, min(4, cam['zoom'] * (1.1 if ev.y > 0 else 1 / 1.1)))
            elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
                alvo = None
                for i, o in enumerate(sl):
                    if rect_slider(i).inflate(10, 24).collidepoint(ev.pos):
                        alvo = ('sl', o, i)
                if not alvo and area.collidepoint(ev.pos):
                    alvo = ('rot', ev.pos, cam['az'], cam['el'])
                st['arr'] = alvo
            elif ev.type == pygame.MOUSEBUTTONUP:
                st['arr'] = None
            elif ev.type == pygame.MOUSEMOTION and st['arr']:
                a = st['arr']
                if a[0] == 'rot':
                    cam['az'] = a[2] - (ev.pos[0] - a[1][0]) * 0.5
                    cam['el'] = max(-89, min(89, a[3] + (ev.pos[1] - a[1][1]) * 0.4))
                else:
                    o, r = a[1], rect_slider(a[2])
                    f = min(1, max(0, (ev.pos[0] - r.x) / r.w))
                    v = o['min'] + f * (o['max'] - o['min'])
                    o['valor'] = round(v / o['passo']) * o['passo'] if o.get('passo') else v
        if st['anim']:
            for o in sl:
                if o.get('anim'):
                    d = o.get('dir', 1)
                    v = float(o['valor']) + d * max(float(o.get('passo') or 0.05), (o['max'] - o['min']) / 100)
                    if v >= o['max']:
                        v, d = o['max'], -1
                    if v <= o['min']:
                        v, d = o['min'], 1
                    o['valor'], o['dir'] = v, d
        env = {o['nome']: float(o['valor']) for o in sl}
        chave = tuple(sorted(env.items()))
        if st['cache'] is None or st['cache'][0] != chave:
            dados = []
            for o in objs:
                if o.get('vis', True) and o['tipo'] != 'slider':
                    try:
                        dados.append((o, malha(o, env)))
                    except Exception:  # noqa: BLE001
                        pass
            st['cache'] = (chave, dados)
        dados = st['cache'][1]
        tela.fill((255, 255, 255))
        pts = []
        for o, m in dados:
            seq = [p for fila in m for p in fila] if o['tipo'] in ('surf', 'psurf') else m
            pts += [p for p in seq if p]
        if pts:
            mn = [min(p[k] for p in pts) for k in range(3)]
            mx = [max(p[k] for p in pts) for k in range(3)]
            rg = [max(1e-9, mx[k] - mn[k]) for k in range(3)]
            c0 = [(mn[k] + mx[k]) / 2 for k in range(3)]
            az, el = math.radians(cam['az']), math.radians(cam['el'])
            ce, se = math.cos(el), math.sin(el)
            cv = (ce * math.cos(az), ce * math.sin(az), se)
            rv = (-math.sin(az), math.cos(az), 0)
            uv = (-se * math.cos(az), -se * math.sin(az), ce)
            esc = min(area.w, area.h) * 0.46 * cam['zoom']

            def P(p):
                q = [(p[k] - c0[k]) / rg[k] for k in range(3)]
                return (area.w / 2 + sum(q[k] * rv[k] for k in range(3)) * esc, area.h / 2 - sum(q[k] * uv[k] for k in range(3)) * esc, sum(q[k] * cv[k] for k in range(3)))
            if mostra_caixa:
                cs = [(x, y, z) for x in (mn[0], mx[0]) for y in (mn[1], mx[1]) for z in (mn[2], mx[2])]
                for i, j in [(0, 1), (2, 3), (4, 5), (6, 7), (0, 2), (1, 3), (4, 6), (5, 7), (0, 4), (1, 5), (2, 6), (3, 7)]:
                    a, b = P(cs[i]), P(cs[j])
                    pygame.draw.line(tela, (205, 205, 205), a[:2], b[:2], 1)
                o3 = (mn[0], mn[1], mn[2])
                for nome, f in (('x', (mx[0], mn[1], mn[2])), ('y', (mn[0], mx[1], mn[2])), ('z', (mn[0], mn[1], mx[2]))):
                    a, b = P(o3), P(f)
                    pygame.draw.line(tela, (30, 30, 30), a[:2], b[:2], 2)
                    tela.blit(fonte.render(nome, True, (30, 30, 30)), (b[0] + 6, b[1] - 18))
            quads = []
            for o, m in dados:
                if o['tipo'] in ('surf', 'psurf'):
                    for i in range(len(m) - 1):
                        for j in range(len(m[i]) - 1):
                            ps = [m[i][j], m[i + 1][j], m[i + 1][j + 1], m[i][j + 1]]
                            if any(p is None for p in ps):
                                continue
                            q = [P(p) for p in ps]
                            quads.append((sum(a[2] for a in q) / 4, q, sum(p[2] for p in ps) / 4, o))
            quads.sort(key=lambda t: t[0])
            for _, q, zm, o in quads:
                base = _viridis((zm - mn[2]) / rg[2]) if o.get('cmap') else _rgb(o.get('cor', '#1565c0'))
                luz = 0.75 + 0.25 * max(-1, min(1, ((q[1][0] - q[0][0]) * (q[3][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[3][0] - q[0][0])) / 800))
                cor = tuple(int(min(255, v * luz)) for v in base)
                pygame.draw.polygon(tela, cor, [a[:2] for a in q])
                if malha_on:
                    pygame.draw.polygon(tela, (60, 60, 60), [a[:2] for a in q], 1)
            for o, m in dados:
                if o['tipo'] == 'curva':
                    seg = []
                    for p in m + [None]:
                        if p is None:
                            if len(seg) > 1:
                                pygame.draw.lines(tela, _rgb(o.get('cor', '#c62828')), False, seg, 3)
                            seg = []
                        else:
                            seg.append(P(p)[:2])
                elif o['tipo'] == 'pt':
                    q = P(m[0])
                    pygame.draw.circle(tela, _rgb(o.get('cor', '#c62828')), (int(q[0]), int(q[1])), 5)
        pygame.draw.rect(tela, (242, 241, 236), (LARG - LAT, 0, LAT, ALT))
        pygame.draw.line(tela, (205, 205, 198), (LARG - LAT, 0), (LARG - LAT, ALT))
        tela.blit(fonte.render('Controles 3D', True, (30, 30, 30)), (LARG - LAT + 16, 16))
        tela.blit(fp.render('arraste para girar · roda = zoom', True, (110, 115, 128)), (LARG - LAT + 16, 38))
        for i, o in enumerate(sl):
            r = rect_slider(i)
            tela.blit(fonte.render('%s = %.3g' % (o['nome'], float(o['valor'])), True, (30, 30, 30)), (r.x, r.y - 22))
            pygame.draw.rect(tela, (205, 205, 198), r, border_radius=4)
            f = (float(o['valor']) - o['min']) / ((o['max'] - o['min']) or 1)
            pygame.draw.circle(tela, (21, 101, 192), (int(r.x + f * r.w), r.centery), 9)
        pygame.display.flip()
        relogio.tick(int(__import__('os').environ.get('WGEO_FPS', 60)))
    pygame.quit()


if __name__ == '__main__':
    principal()
