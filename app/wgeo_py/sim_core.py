# --- Wgeometry: núcleo das simulações (.wsim): EDO por Runge-Kutta 4, mapas discretos, autômato (Vida) e campos 2D ---
import math  # noqa: F401


class Modelo:
    """simulação 'edo' (equações diferenciais) ou 'mapa' (iteração discreta): parâmetros, estado, variáveis derivadas"""

    def __init__(self, d):
        self.d = d
        self.params = {p['nome']: float(p['valor']) for p in d.get('params', [])}
        self.nomes = [e['nome'] for e in d.get('estado', [])]
        self.eq = {k: compila(v) for k, v in d.get('eqs', {}).items()}
        self.vars = [(k, compila(v)) for k, v in d.get('vars', {}).items()]
        self.ini = [compila(e['ini']) for e in d.get('estado', [])]
        self.dt = float(d.get('dt', 0.01))
        self.discreto = d.get('tipo') == 'mapa'
        self.parar = compila(d['parar_se'].replace(' and ', ' and ')) if d.get('parar_se') else None
        self.reset()

    def reset(self):
        env0 = dict(self.params)
        env0['t'] = 0.0
        self.y = [float(f(env0)) for f in self.ini]
        self.t = 0.0
        self.n = 0

    def env(self, y=None, t=None):
        y = self.y if y is None else y
        e = dict(self.params)
        e.update(zip(self.nomes, y))
        e['t'] = self.t if t is None else t
        e['n'] = self.n
        for k, f in self.vars:
            e[k] = f(e)
        return e

    def deriv(self, y, t):
        e = self.env(y, t)
        return [float(self.eq[n](e)) if n in self.eq else 0.0 for n in self.nomes]

    def passo(self):
        if self.parar is not None and self.parar(self.env()):
            return
        if self.discreto:
            e = self.env()
            self.y = [float(self.eq[n](e)) if n in self.eq else self.y[i] for i, n in enumerate(self.nomes)]
            self.t += 1
            self.n += 1
            return
        h, t, y = self.dt, self.t, self.y
        k1 = self.deriv(y, t)
        k2 = self.deriv([a + h / 2 * b for a, b in zip(y, k1)], t + h / 2)
        k3 = self.deriv([a + h / 2 * b for a, b in zip(y, k2)], t + h / 2)
        k4 = self.deriv([a + h * b for a, b in zip(y, k3)], t + h)
        self.y = [a + h / 6 * (b + 2 * c + 2 * d_ + e_) for a, b, c, d_, e_ in zip(y, k1, k2, k3, k4)]
        self.t += h
        self.n += 1


class Vida:
    """autômato celular (regra B/S, ex.: B3/S23) numa grade toroidal"""

    def __init__(self, d, np):
        self.np = np
        g = d.get('grade', {})
        self.n = int(g.get('n', 60))
        regra = str(g.get('regra', 'B3/S23')).upper().replace(' ', '')
        b, _, s = regra.partition('/')
        self.nasce = [int(c) for c in b.lstrip('B') if c.isdigit()]
        self.vive = [int(c) for c in s.lstrip('S') if c.isdigit()]
        self.padrao = g.get('inicial', 'aleatorio')
        self.dens = float(g.get('densidade', 0.3))
        self.reset()

    def reset(self):
        np = self.np
        self.m = np.zeros((self.n, self.n), dtype=np.uint8)
        if self.padrao == 'planador':
            for (i, j) in [(1, 2), (2, 3), (3, 1), (3, 2), (3, 3)]:
                self.m[i + 2, j + 2] = 1
        elif self.padrao == 'vazio':
            pass
        else:
            rng = np.random.default_rng(7)
            self.m = (rng.random((self.n, self.n)) < self.dens).astype(np.uint8)
        self.geracao = 0

    def passo(self):
        np = self.np
        m = self.m
        viz = sum(np.roll(np.roll(m, i, 0), j, 1) for i in (-1, 0, 1) for j in (-1, 0, 1) if i or j)
        nasce = np.isin(viz, self.nasce) & (m == 0)
        fica = np.isin(viz, self.vive) & (m == 1)
        self.m = (nasce | fica).astype(np.uint8)
        self.geracao += 1
