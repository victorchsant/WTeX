# --- Wgeometry: simulação animada com matplotlib (gerada a partir de um .wsim) ---
# Gera simulacao.gif (e simulacao.mp4 se houver ffmpeg) na pasta atual. Edite DUR (segundos) e FPS à vontade.
import shutil

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import numpy as _np2
from matplotlib.animation import FFMpegWriter, FuncAnimation, PillowWriter

DUR = float(D.get('duracao', 8))
FPS = 24


def _c(c, pad='#1565c0'):
    return c if c else pad


def anima_edo():
    m = Modelo(D)
    vezes = max(1, round((1.0 / FPS) / m.dt)) if m.dt else 1
    n_quadros = int(DUR * FPS) if not m.discreto else min(int(DUR * FPS), 300)
    envs = []
    for _ in range(n_quadros):
        envs.append(m.env())
        for _ in range(vezes if not m.discreto else 1):
            m.passo()
    series = D.get('series', [])
    ser_f = [compila(s['expr']) for s in series]
    vals = [[float(f(e)) for e in envs] for f in ser_f]
    ts = [e['t'] for e in envs]
    tem_s = bool(series)
    fig = plt.figure(figsize=(10 if tem_s else 6, 5), dpi=80)
    ax = fig.add_axes([0.05, 0.08, 0.5 if tem_s else 0.9, 0.86]) if tem_s else fig.add_subplot(111)
    v = D.get('vista', {'xmin': -1, 'xmax': 1, 'ymin': -1, 'ymax': 1, 'igual': True})
    ax.set_xlim(v['xmin'], v['xmax'])
    ax.set_ylim(v['ymin'], v['ymax'])
    if v.get('igual', True):
        ax.set_aspect('equal', adjustable='box')
    ax.grid(alpha=.25)
    ax.set_title(str(D.get('nome', 'Simulação')))
    arts = []
    for d in D.get('desenhos', []):
        c = _c(d.get('cor'), '#c62828')
        if d['t'] == 'linha':
            arts.append((d, ax.plot([], [], color=c, lw=float(d.get('esp', 2)))[0], None))
        elif d['t'] == 'ponto':
            rast = ax.plot([], [], color=c, alpha=.35, lw=1.5)[0] if d.get('rastro') else None
            arts.append((d, ax.plot([], [], 'o', color=c, ms=float(d.get('r', 8)))[0], rast))
        elif d['t'] == 'circulo':
            p = plt.Circle((0, 0), 1, fill=bool(d.get('preenche')), color=c)
            ax.add_patch(p)
            arts.append((d, p, None))
        elif d['t'] == 'vetor':
            arts.append((d, ax.annotate('', xy=(0, 0), xytext=(0, 0), arrowprops=dict(arrowstyle='->', color=c, lw=2)), None))
    cmp_ = {}
    for i, d in enumerate(D.get('desenhos', [])):
        for k in ('x', 'y', 'x1', 'y1', 'x2', 'y2', 'raio', 'dx', 'dy'):
            if k in d:
                cmp_[(i, k)] = compila(str(d[k]))
    lin_s = []
    if tem_s:
        ax2 = fig.add_axes([0.62, 0.12, 0.35, 0.8])
        ax2.grid(alpha=.25)
        allv = [x for s in vals for x in s]
        lo, hi = min(allv), max(allv)
        pad = (hi - lo) * 0.1 or 1
        ax2.set_xlim(ts[0], ts[-1] if ts[-1] > ts[0] else ts[0] + 1)
        ax2.set_ylim(lo - pad, hi + pad)
        ax2.set_xlabel('n' if m.discreto else 't (s)')
        for s in series:
            lin_s.append(ax2.plot([], [], color=_c(s.get('cor')), lw=2, label=s.get('rot', ''))[0])
        ax2.legend(loc='upper right')
    hist = {}

    def quadro(k):
        e = envs[k]
        for i, (d, a, rast) in enumerate(arts):
            g = lambda c, i=i: float(cmp_[(i, c)](e))  # noqa: E731
            if d['t'] == 'linha':
                a.set_data([g('x1'), g('x2')], [g('y1'), g('y2')])
            elif d['t'] == 'ponto':
                a.set_data([g('x')], [g('y')])
                if rast is not None:
                    h = hist.setdefault(i, [])
                    h[:] = [(envs[j] and float(cmp_[(i, 'x')](envs[j])), float(cmp_[(i, 'y')](envs[j]))) for j in range(max(0, k - int(d['rastro'])), k + 1)]
                    rast.set_data([p[0] for p in h], [p[1] for p in h])
            elif d['t'] == 'circulo':
                a.center = (g('x'), g('y'))
                a.set_radius(abs(g('raio')))
            elif d['t'] == 'vetor':
                esc = float(d.get('escala', 1))
                a.set_position((g('x'), g('y')))
                a.xy = (g('x') + g('dx') * esc, g('y') + g('dy') * esc)
        for l, s in zip(lin_s, vals):
            l.set_data(ts[:k + 1], s[:k + 1])
        return []

    return fig, FuncAnimation(fig, quadro, frames=n_quadros, interval=1000 / FPS, blit=False)


def anima_vida():
    v = Vida(D, _np2)
    fig, ax = plt.subplots(figsize=(6, 6), dpi=80)
    ax.set_axis_off()
    im = ax.imshow(v.m, cmap='Blues', vmin=0, vmax=1, interpolation='nearest')
    ax.set_title(str(D.get('nome', 'Jogo da Vida')))
    n = min(int(DUR * FPS), 240)

    def quadro(k):
        v.passo()
        im.set_data(v.m)
        return [im]
    return fig, FuncAnimation(fig, quadro, frames=n, interval=1000 / FPS, blit=False)


def anima_campo():
    g = {p['nome']: float(p['valor']) for p in D.get('params', [])}
    f = compila(D['expr'], np_mode=True)
    vs = D.get('vista', {'xmin': -4, 'xmax': 4, 'ymin': -3, 'ymax': 3})
    x = _np2.linspace(vs['xmin'], vs['xmax'], 260)
    y = _np2.linspace(vs['ymax'], vs['ymin'], 200)
    X, Y = _np2.meshgrid(x, y)
    a = float(D.get('amp', 2))
    fig, ax = plt.subplots(figsize=(7, 5.4), dpi=80)
    ax.set_axis_off()
    im = ax.imshow(_np2.zeros_like(X), cmap='RdBu_r', vmin=-a, vmax=a, extent=(vs['xmin'], vs['xmax'], vs['ymin'], vs['ymax']))
    ax.set_title(str(D.get('nome', 'Campo')))
    n = int(DUR * FPS)

    def quadro(k):
        env = dict(g)
        env.update(x=X, y=Y, t=k * 0.03 * 2)
        im.set_data(_np2.asarray(f(env), dtype=float) + 0 * X)
        return [im]
    return fig, FuncAnimation(fig, quadro, frames=n, interval=1000 / FPS, blit=False)


def principal():
    import subprocess
    tipo = D.get('tipo', 'edo')
    fig, anim = {'edo': anima_edo, 'mapa': anima_edo, 'vida': anima_vida, 'campo': anima_campo}[tipo]()
    ff = shutil.which('ffmpeg')
    if ff:          # um só render (MP4); o GIF sai do MP4 pelo ffmpeg, bem mais rápido
        anim.save('simulacao.mp4', writer=FFMpegWriter(fps=FPS))
        print('SAIDA simulacao.mp4')
        subprocess.run([ff, '-y', '-v', 'error', '-i', 'simulacao.mp4', '-vf', 'fps=15,scale=640:-1:flags=lanczos', 'simulacao.gif'])
    else:
        anim.save('simulacao.gif', writer=PillowWriter(fps=FPS))
    print('SAIDA simulacao.gif')


if __name__ == '__main__':
    principal()
