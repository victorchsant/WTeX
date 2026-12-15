# --- Wgeometry: funções e geometria dinâmica em pygame (gerada a partir de um .wfun) ---
# Arraste pontos e controles deslizantes com o mouse · arraste o fundo para mover · roda = zoom · ESPAÇO anima os controles marcados · ESC sai.
import math


def _cor(c, padrao=(30, 30, 30)):
    try:
        c = str(c).lstrip('#')
        return tuple(int(c[i:i + 2], 16) for i in (0, 2, 4))
    except Exception:  # noqa: BLE001
        return padrao


_FC = {}


def _f(expr):
    if expr not in _FC:
        _FC[expr] = compila(str(expr))
    return _FC[expr]


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1])


def _cruz(a, b):
    return a[0] * b[1] - a[1] * b[0]


def _interseta(a, b):
    if a is None or b is None:
        return []
    L = lambda o: ((o['p'], o['d'], False) if o['t'] == 'line' else (o['a'], _sub(o['b'], o['a']), True) if o['t'] == 'seg' else None)  # noqa: E731

    def dentro(p0, d, seg, p):
        if not seg:
            return True
        t = ((p[0] - p0[0]) * d[0] + (p[1] - p0[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)
        return -1e-9 <= t <= 1 + 1e-9
    la, lb = L(a), L(b)
    if la and lb:
        c = _cruz(la[1], lb[1])
        if abs(c) < 1e-12:
            return []
        t = _cruz(_sub(lb[0], la[0]), lb[1]) / c
        p = (la[0][0] + t * la[1][0], la[0][1] + t * la[1][1])
        return [p] if dentro(*la, p) and dentro(*lb, p) else []

    def lc(l, c):
        p0, d, seg = l
        f = _sub(p0, c['c'])
        A = d[0] ** 2 + d[1] ** 2
        B = 2 * (f[0] * d[0] + f[1] * d[1])
        C = f[0] ** 2 + f[1] ** 2 - c['r'] ** 2
        D_ = B * B - 4 * A * C
        if D_ < 0:
            return []
        r = [(-B - math.sqrt(D_)) / (2 * A), (-B + math.sqrt(D_)) / (2 * A)]
        return [p for p in ((p0[0] + t * d[0], p0[1] + t * d[1]) for t in r) if dentro(p0, d, seg, p)]
    if la and b['t'] == 'circ':
        return lc(la, b)
    if lb and a['t'] == 'circ':
        return lc(lb, a)
    if a['t'] == 'circ' and b['t'] == 'circ':
        d = math.hypot(b['c'][0] - a['c'][0], b['c'][1] - a['c'][1])
        if d < 1e-12 or d > a['r'] + b['r'] or d < abs(a['r'] - b['r']):
            return []
        x = (d * d + a['r'] ** 2 - b['r'] ** 2) / (2 * d)
        h = math.sqrt(max(0, a['r'] ** 2 - x * x))
        ux, uy = (b['c'][0] - a['c'][0]) / d, (b['c'][1] - a['c'][1]) / d
        px_, py_ = a['c'][0] + x * ux, a['c'][1] + x * uy
        return [(px_ - h * uy, py_ + h * ux), (px_ + h * uy, py_ - h * ux)]
    return []


def avalia(objs):
    """resolve os objetos na ordem (sliders → pontos → construções), como no editor"""
    env = {o['nome']: float(o['valor']) for o in objs if o['tipo'] == 'slider'}
    R = {}
    for o in objs:
        try:
            t = o['tipo']
            if t == 'pt':
                R[o['nome']] = {'t': 'pt', 'p': (float(_f(o['x'])(dict(env))), float(_f(o['y'])(dict(env))))}
            elif t == 'medio':
                a, b = R[o['p']]['p'], R[o['q']]['p']
                R[o['nome']] = {'t': 'pt', 'p': ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)}
            elif t == 'reta':
                a, b = R[o['p']]['p'], R[o['q']]['p']
                R[o['nome']] = {'t': 'line', 'p': a, 'd': _sub(b, a)}
            elif t == 'seg':
                R[o['nome']] = {'t': 'seg', 'a': R[o['p']]['p'], 'b': R[o['q']]['p']}
            elif t == 'circ':
                c, p = R[o['c']]['p'], R[o['p']]['p']
                R[o['nome']] = {'t': 'circ', 'c': c, 'r': math.hypot(p[0] - c[0], p[1] - c[1])}
            elif t in ('perp', 'para'):
                p, l = R[o['p']]['p'], R[o['r']]
                d = _sub(l['b'], l['a']) if l['t'] == 'seg' else l['d']
                R[o['nome']] = {'t': 'line', 'p': p, 'd': (-d[1], d[0]) if t == 'perp' else d}
            elif t == 'poligono':
                R[o['nome']] = {'t': 'poly', 'pts': [R[s.strip()]['p'] for s in str(o['pts']).split(',')]}
            elif t == 'inter':
                ps = _interseta(R.get(o['a']), R.get(o['b']))
                k = int(float(o.get('k', 0)))
                if k < len(ps):
                    R[o['nome']] = {'t': 'pt', 'p': ps[k]}
        except Exception:  # noqa: BLE001
            pass
    return env, R


def principal():
    import pygame
    pygame.init()
    LARG, ALT, LAT = 1100, 680, 270
    tela = pygame.display.set_mode((LARG, ALT))
    pygame.display.set_caption('Funções e geometria')
    fonte = pygame.font.SysFont('segoeui,arial', 16)
    fp = pygame.font.SysFont('segoeui,arial', 13)
    relogio = pygame.time.Clock()
    objs = D['objs']
    vista = D.get('vista', {})
    V = {'ex': float(vista.get('ex', 50)), 'ey': float(vista.get('ey', vista.get('ex', 50))), 'ox': (LARG - LAT) / 2, 'oy': ALT / 2}
    igual = D.get('igual', True)
    area = pygame.Rect(0, 0, LARG - LAT, ALT)
    sl = [o for o in objs if o['tipo'] == 'slider']
    st = {'arr': None, 'anim': any(o.get('anim') for o in sl)}
    X = lambda x: V['ox'] + x * V['ex']  # noqa: E731
    Y = lambda y: V['oy'] - y * V['ey']  # noqa: E731
    ix = lambda px_: (px_ - V['ox']) / V['ex']  # noqa: E731
    iy = lambda py_: (V['oy'] - py_) / V['ey']  # noqa: E731

    def rect_slider(i):
        return pygame.Rect(LARG - LAT + 16, 60 + i * 52 + 22, LAT - 36, 8)

    def passo_bonito(alvo):
        e = 10 ** math.floor(math.log10(alvo))
        f = alvo / e
        return (1 if f < 1.5 else 2 if f < 3.5 else 5 if f < 7.5 else 10) * e

    env, R_ = avalia(objs)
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
                mx, my = pygame.mouse.get_pos()
                if area.collidepoint(mx, my):
                    f = 1.15 if ev.y > 0 else 1 / 1.15
                    px_, py_ = ix(mx), iy(my)
                    V['ex'] = max(2, min(4000, V['ex'] * f))
                    V['ey'] = V['ex'] if igual else max(2, min(4000, V['ey'] * f))
                    V['ox'], V['oy'] = mx - px_ * V['ex'], my + py_ * V['ey']
            elif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
                alvo = None
                for i, o in enumerate(sl):
                    if rect_slider(i).inflate(10, 24).collidepoint(ev.pos):
                        alvo = ('sl', o, i)
                if not alvo and area.collidepoint(ev.pos):
                    for o in objs:
                        if o['tipo'] == 'pt' and o['nome'] in R_ and math.hypot(X(R_[o['nome']]['p'][0]) - ev.pos[0], Y(R_[o['nome']]['p'][1]) - ev.pos[1]) < 10:
                            alvo = ('pt', o)
                    if not alvo:
                        alvo = ('pan', ev.pos, V['ox'], V['oy'])
                st['arr'] = alvo
            elif ev.type == pygame.MOUSEBUTTONUP:
                st['arr'] = None
            elif ev.type == pygame.MOUSEMOTION and st['arr']:
                a = st['arr']
                if a[0] == 'pan':
                    V['ox'], V['oy'] = a[2] + ev.pos[0] - a[1][0], a[3] + ev.pos[1] - a[1][1]
                elif a[0] == 'pt':
                    a[1]['x'], a[1]['y'] = '%.3f' % ix(ev.pos[0]), '%.3f' % iy(ev.pos[1])
                elif a[0] == 'sl':
                    o, r = a[1], rect_slider(a[2])
                    f = min(1, max(0, (ev.pos[0] - r.x) / r.w))
                    v = o['min'] + f * (o['max'] - o['min'])
                    o['valor'] = round(v / o['passo']) * o['passo'] if o.get('passo') else v
        if st['anim']:
            for o in sl:
                if o.get('anim'):
                    d = o.get('dir', 1)
                    v = float(o['valor']) + d * max(float(o.get('passo') or 0.05), (o['max'] - o['min']) / 120)
                    if v >= o['max']:
                        v, d = o['max'], -1
                    if v <= o['min']:
                        v, d = o['min'], 1
                    o['valor'], o['dir'] = v, d
        env, R_ = avalia(objs)
        tela.fill((255, 255, 255))
        w, h = area.w, area.h
        px_, py_ = passo_bonito(80 / V['ex']), passo_bonito(80 / V['ey'])
        if D.get('grade', True):
            x = math.ceil(ix(0) / px_) * px_
            while x <= ix(w):
                pygame.draw.line(tela, (232, 232, 228), (X(x), 0), (X(x), h))
                x += px_
            y = math.ceil(iy(h) / py_) * py_
            while y <= iy(0):
                pygame.draw.line(tela, (232, 232, 228), (0, Y(y)), (w, Y(y)))
                y += py_
        pygame.draw.line(tela, (40, 40, 40), (0, Y(0)), (w, Y(0)), 2)
        pygame.draw.line(tela, (40, 40, 40), (X(0), 0), (X(0), h), 2)
        for o in objs:
            if not o.get('vis', True):
                continue
            c = _cor(o.get('cor', '#1565c0'))
            esp = int(o.get('esp', 2))
            try:
                if o['tipo'] == 'func':
                    a = float(_f(o['a'])(dict(env))) if str(o.get('a', '')).strip() else ix(0)
                    b = float(_f(o['b'])(dict(env))) if str(o.get('b', '')).strip() else ix(w)
                    f = _f(o['expr'])
                    pts, e2 = [], dict(env)
                    for i in range(0, w, 2):
                        xv = ix(i)
                        if xv < a or xv > b:
                            continue
                        e2['x'] = xv
                        try:
                            yv = float(f(e2))
                            pts.append((i, Y(yv)) if abs(yv) < 1e5 else None)
                        except Exception:  # noqa: BLE001
                            pts.append(None)
                    seg = []
                    for p in pts + [None]:
                        if p is None:
                            if len(seg) > 1:
                                pygame.draw.lines(tela, c, False, seg, esp)
                            seg = []
                        else:
                            seg.append(p)
                elif o['tipo'] in ('param', 'polar'):
                    t0, t1 = float(_f(o['t0'])(dict(env))), float(_f(o['t1'])(dict(env)))
                    pts, e2 = [], dict(env)
                    for i in range(801):
                        t = t0 + (t1 - t0) * i / 800
                        e2['t'] = t
                        e2['th'] = t
                        try:
                            if o['tipo'] == 'param':
                                pts.append((X(float(_f(o['x'])(e2))), Y(float(_f(o['y'])(e2)))))
                            else:
                                r = float(_f(o['r'])(e2))
                                pts.append((X(r * math.cos(t)), Y(r * math.sin(t))))
                        except Exception:  # noqa: BLE001
                            pass
                    if len(pts) > 1:
                        pygame.draw.lines(tela, c, False, pts, esp)
                else:
                    g = R_.get(o['nome'])
                    if not g:
                        continue
                    if g['t'] == 'line':
                        n = math.hypot(*g['d']) or 1
                        tt = 4000 / min(V['ex'], V['ey']) / n
                        pygame.draw.line(tela, c, (X(g['p'][0] - tt * g['d'][0]), Y(g['p'][1] - tt * g['d'][1])), (X(g['p'][0] + tt * g['d'][0]), Y(g['p'][1] + tt * g['d'][1])), esp)
                    elif g['t'] == 'seg':
                        pygame.draw.line(tela, c, (X(g['a'][0]), Y(g['a'][1])), (X(g['b'][0]), Y(g['b'][1])), esp)
                    elif g['t'] == 'circ':
                        r = g['r']
                        rr = pygame.Rect(X(g['c'][0] - r), Y(g['c'][1] + r), 2 * r * V['ex'], 2 * r * V['ey'])
                        if rr.w > 1 and rr.h > 1:
                            pygame.draw.ellipse(tela, c, rr, esp)
                    elif g['t'] == 'poly':
                        pygame.draw.polygon(tela, tuple(int(a * 0.2 + 255 * 0.8) for a in c), [(X(p[0]), Y(p[1])) for p in g['pts']])
                        pygame.draw.polygon(tela, c, [(X(p[0]), Y(p[1])) for p in g['pts']], esp)
            except Exception:  # noqa: BLE001
                pass
        for o in objs:
            g = R_.get(o['nome'])
            if o.get('vis', True) and g and g['t'] == 'pt':
                pygame.draw.circle(tela, _cor(o.get('cor', '#000000')), (int(X(g['p'][0])), int(Y(g['p'][1]))), 5)
                tela.blit(fp.render(o['nome'], True, (30, 30, 30)), (X(g['p'][0]) + 8, Y(g['p'][1]) - 18))
        pygame.draw.rect(tela, (242, 241, 236), (LARG - LAT, 0, LAT, ALT))
        pygame.draw.line(tela, (205, 205, 198), (LARG - LAT, 0), (LARG - LAT, ALT))
        tela.blit(fonte.render('Controles', True, (30, 30, 30)), (LARG - LAT + 16, 16))
        tela.blit(fp.render('ESPAÇO anima · arraste pontos', True, (110, 115, 128)), (LARG - LAT + 16, 38))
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
