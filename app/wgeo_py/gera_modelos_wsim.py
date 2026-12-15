# -*- coding: utf-8 -*-
"""Reorganiza modelos_wsim.json por área (Matemática, Estatística, Física, Química, Engenharia) e acrescenta modelos novos.
Rode:  python gera_modelos_wsim.py   (idempotente: os modelos novos são identificados pelo id)"""
import json
from pathlib import Path

ARQ = Path(__file__).with_name('modelos_wsim.json')
M = json.loads(ARQ.read_text(encoding='utf-8'))
ids = {m['id'] for m in M}
ORDEM = ['Matemática', 'Estatística', 'Física', 'Astronomia', 'Biologia', 'Química', 'Engenharia']
AREA_ANTIGOS = {'pendulo': 'Física', 'pendulo-duplo': 'Física', 'projetil': 'Física', 'mola': 'Física', 'forcado': 'Física', 'orbita': 'Física', 'ondas': 'Física',
                'lorenz': 'Matemática', 'presa-predador': 'Matemática', 'logistico': 'Matemática', 'vida': 'Matemática'}
for m in M:
    if m['id'] in AREA_ANTIGOS:
        m['grupo'] = AREA_ANTIGOS[m['id']]


def P(nome, rot, mn, mx, v, passo=0.01):
    return {'nome': nome, 'rot': rot, 'min': mn, 'max': mx, 'valor': v, 'passo': passo}


def S(nome, ini):
    return {'nome': nome, 'ini': str(ini)}


def serie(rot, expr, cor):
    return {'rot': rot, 'expr': expr, 'cor': cor}


def ponto(x, y, cor, r=7, rastro=0):
    d = {'t': 'ponto', 'x': x, 'y': y, 'r': r, 'cor': cor}
    if rastro:
        d['rastro'] = rastro
    return d


NOVOS = []


def add(id_, grupo, icone, nome, tipo, desc, **kw):
    if id_ in ids:
        return
    m = {'id': id_, 'grupo': grupo, 'icone': icone, 'nome': nome, 'tipo': tipo, 'desc': desc, 'params': kw.pop('params', []), 'v': 1}
    m.update(kw)
    NOVOS.append(m)


MR = '2147483647'          # módulo do gerador pseudoaleatório (Lehmer): u' = (16807·u) mod (2³¹−1)

# ------------------------------------------------------------------ MATEMÁTICA
add('rossler', 'Matemática', '🌀', 'Atrator de Rössler', 'edo', 'Caos em 3D: o atrator em forma de fita (projeção x–y).',
    params=[P('a', 'a', 0.1, 0.4, 0.2), P('b', 'b', 0.1, 0.4, 0.2), P('c', 'c', 3, 9, 5.7, 0.05)],
    estado=[S('x', 1), S('y', 1), S('z', 0)], eqs={'x': '-y-z', 'y': 'x+a*y', 'z': 'b+z*(x-c)'}, dt=0.01, passos_por_quadro=5,
    vista={'xmin': -13, 'xmax': 13, 'ymin': -13, 'ymax': 13, 'igual': True}, desenhos=[ponto('x', 'y', '#6a1b9a', 5, 900)], series=[serie('x(t)', 'x', '#6a1b9a'), serie('z(t)', 'z', '#ef6c00')], duracao=30)
add('henon', 'Matemática', '🔶', 'Mapa de Hénon', 'mapa', 'x → 1 − a·x² + y, y → b·x: o atrator estranho discreto.',
    params=[P('a', 'a', 0.8, 1.5, 1.4), P('b', 'b', 0.1, 0.4, 0.3)], estado=[S('x', 0.1), S('y', 0.1)], eqs={'x': '1-a*x^2+y', 'y': 'b*x'}, series=[serie('x_n', 'x', '#1565c0'), serie('y_n', 'y', '#c62828')], duracao=10)
add('tenda', 'Matemática', '⛺', 'Mapa da tenda', 'mapa', 'x → μ·min(x, 1−x): da convergência ao caos com μ.',
    params=[P('mu', 'μ', 0.5, 1, 0.95)], estado=[S('x', 0.2)], eqs={'x': 'mu*min(x,1-x)'}, series=[serie('x_n', 'x', '#2e7d32')], duracao=10)
add('duffing', 'Matemática', '🎢', 'Oscilador de Duffing (caos forçado)', 'edo', 'x″ + δx′ + αx + βx³ = γ cos(ωt): retrato de fase caótico.',
    params=[P('d', 'amortecimento δ', 0.05, 0.6, 0.3), P('al', 'α', -2, 2, -1, 0.05), P('be', 'β', 0.2, 2, 1, 0.05), P('ga', 'força γ', 0, 0.8, 0.5), P('w', 'frequência ω', 0.5, 2, 1.2)],
    estado=[S('x', 0.5), S('v', 0)], eqs={'x': 'v', 'v': '-d*v-al*x-be*x^3+ga*cos(w*t)'}, dt=0.005, passos_por_quadro=6,
    vista={'xmin': -2.2, 'xmax': 2.2, 'ymin': -2, 'ymax': 2, 'igual': False}, desenhos=[ponto('x', 'v', '#c62828', 5, 800)], series=[serie('x(t)', 'x', '#1565c0')], duracao=40)
add('sir', 'Matemática', '🦠', 'Epidemia SIR', 'edo', 'Suscetíveis, infectados e recuperados: pico da epidemia e imunidade de rebanho.',
    params=[P('b', 'taxa de contágio β', 0.2, 3, 1.2, 0.05), P('g', 'taxa de recuperação γ', 0.1, 1, 0.4, 0.02)], estado=[S('S', 0.99), S('I', 0.01), S('R', 0)],
    eqs={'S': '-b*S*I', 'I': 'b*S*I-g*I', 'R': 'g*I'}, vars={'R0': 'b/g'}, dt=0.02, passos_por_quadro=2,
    series=[serie('suscetíveis', 'S', '#1565c0'), serie('infectados', 'I', '#c62828'), serie('recuperados', 'R', '#2e7d32')], info=[{'rot': 'R₀ = β/γ', 'expr': 'R0'}], duracao=40)
add('highlife', 'Matemática', '🧬', 'Autômato HighLife (B36/S23)', 'vida', 'Variante do Jogo da Vida que tem um “replicador” próprio.', grade={'n': 48, 'regra': 'B36/S23', 'inicial': 'aleatorio', 'densidade': 0.25}, duracao=12)
add('daynight', 'Matemática', '🌗', 'Autômato Day & Night (B3678/S34678)', 'vida', 'Regra simétrica: vivas e mortas se comportam do mesmo jeito.', grade={'n': 48, 'regra': 'B3678/S34678', 'inicial': 'aleatorio', 'densidade': 0.5}, duracao=12)

# ------------------------------------------------------------------ ESTATÍSTICA (gerador pseudoaleatório dentro do modelo)
add('passeio', 'Estatística', '🚶', 'Passeio aleatório 2D', 'mapa', 'Um passo de ±h em x e em y a cada instante (gerador pseudoaleatório): a distância cresce como √n.',
    params=[P('h', 'tamanho do passo h', 0.05, 0.5, 0.2, 0.01)], estado=[S('u', 12345), S('v', 67890), S('x', 0), S('y', 0)],
    eqs={'u': '(16807*u)%' + MR, 'v': '(48271*v)%' + MR, 'x': 'x+(2*floor(2*u/' + MR + ')-1)*h', 'y': 'y+(2*floor(2*v/' + MR + ')-1)*h'},
    vars={'dist': 'sqrt(x^2+y^2)', 'esp': 'h*sqrt(n+1)'}, vista={'xmin': -7, 'xmax': 7, 'ymin': -5, 'ymax': 5, 'igual': True},
    desenhos=[ponto('x', 'y', '#c62828', 5, 500)], series=[serie('distância à origem', 'dist', '#1565c0'), serie('h·√n (esperada)', 'esp', '#ef6c00')], duracao=30)
add('lgn', 'Estatística', '🪙', 'Lei dos grandes números (moeda)', 'mapa', 'Média de lançamentos de uma moeda de probabilidade p convergindo para p.',
    params=[P('p', 'probabilidade p', 0.05, 0.95, 0.5, 0.01)], estado=[S('u', 4242), S('s', 0)], eqs={'u': '(16807*u)%' + MR, 's': 's+floor(u/' + MR + '+p)'},
    vars={'media': 's/(n+1)'}, series=[serie('média amostral', 'media', '#1565c0'), serie('p', 'p', '#c62828')], info=[{'rot': 'média', 'expr': 'media'}], duracao=40)
add('mc-pi', 'Estatística', '🎯', 'Monte Carlo: estimando π', 'mapa', 'Pontos aleatórios no quadrado: 4 × (fração dentro do quarto de círculo) → π.',
    estado=[S('u', 1111), S('v', 9999), S('d', 0)],
    eqs={'u': '(16807*u)%' + MR, 'v': '(48271*v)%' + MR, 'd': 'd+max(0,sign(1-((u/' + MR + ')^2+(v/' + MR + ')^2)))'}, vars={'pie': '4*d/(n+1)'},
    series=[serie('estimativa de π', 'pie', '#1565c0'), serie('π', 'pi', '#c62828')], info=[{'rot': 'π estimado', 'expr': 'pie'}], duracao=40)

# ------------------------------------------------------------------ FÍSICA
add('osc-acoplados', 'Física', '⛓', 'Dois osciladores acoplados (batimentos)', 'edo', 'Duas massas ligadas por uma mola fraca trocam energia: batimentos e modos normais.',
    params=[P('k', 'mola de cada massa k', 0.5, 4, 1, 0.05), P('kc', 'mola de acoplamento', 0, 1.5, 0.15, 0.01)], estado=[S('x1', 1), S('v1', 0), S('x2', 0), S('v2', 0)],
    eqs={'x1': 'v1', 'v1': '-k*x1-kc*(x1-x2)', 'x2': 'v2', 'v2': '-k*x2-kc*(x2-x1)'}, vars={'p1': 'x1-1.6', 'p2': 'x2+1.6', 'zero': '0'}, dt=0.01, passos_por_quadro=4,
    vista={'xmin': -3.5, 'xmax': 3.5, 'ymin': -1, 'ymax': 1, 'igual': True},
    desenhos=[{'t': 'linha', 'x1': '-3', 'y1': '0', 'x2': 'p1', 'y2': '0', 'cor': '#777777', 'esp': 2}, {'t': 'linha', 'x1': 'p1', 'y1': '0', 'x2': 'p2', 'y2': '0', 'cor': '#999999', 'esp': 1}, {'t': 'linha', 'x1': 'p2', 'y1': '0', 'x2': '3', 'y2': '0', 'cor': '#777777', 'esp': 2}, ponto('p1', 'zero', '#1565c0', 12), ponto('p2', 'zero', '#c62828', 12)],
    series=[serie('x₁', 'x1', '#1565c0'), serie('x₂', 'x2', '#c62828')], duracao=40)
add('carga-b', 'Física', '🧲', 'Carga em campo magnético', 'edo', 'Movimento circular de uma carga: raio r = m·v/(q·B) e frequência de ciclotron.',
    params=[P('w', 'ω = qB/m', 0.2, 3, 1.2, 0.05), P('v0', 'velocidade inicial', 0.3, 2, 1, 0.05)], estado=[S('x', 0), S('y', 0), S('vx', 'v0'), S('vy', 0)],
    eqs={'x': 'vx', 'y': 'vy', 'vx': 'w*vy', 'vy': '-w*vx'}, vars={'raio': 'v0/w'}, dt=0.01, passos_por_quadro=4, vista={'xmin': -3, 'xmax': 3, 'ymin': -3, 'ymax': 3, 'igual': True},
    desenhos=[ponto('x', 'y', '#c62828', 8, 600)], series=[serie('x(t)', 'x', '#1565c0'), serie('y(t)', 'y', '#ef6c00')], info=[{'rot': 'raio', 'expr': 'raio'}], duracao=20)
add('estacionaria', 'Física', '〰', 'Onda estacionária', 'campo', 'sen(n·x)·cos(n·c·t): nós e ventres fixos; mude o harmônico n.',
    params=[P('n', 'harmônico n', 1, 6, 3, 0.5), P('c', 'velocidade c', 0.5, 4, 1.5, 0.1)], expr='sin(n*x)*cos(n*c*t)*cos(y*0)', amp=1, vista={'xmin': -3.14, 'xmax': 3.14, 'ymin': -1.5, 'ymax': 1.5, 'igual': False}, duracao=10)
add('tres-corpos', 'Física', '♾', 'Problema dos três corpos (figura em 8)', 'edo', 'Três massas iguais numa órbita em forma de 8 (Chenciner–Montgomery).',
    estado=[S('x1', 0.97000436), S('y1', -0.24308753), S('x2', -0.97000436), S('y2', 0.24308753), S('x3', 0), S('y3', 0), S('u1', 0.466203685), S('w1', 0.43236573), S('u2', 0.466203685), S('w2', 0.43236573), S('u3', -0.93240737), S('w3', -0.86473146)],
    eqs={'x1': 'u1', 'y1': 'w1', 'x2': 'u2', 'y2': 'w2', 'x3': 'u3', 'y3': 'w3',
         'u1': '(x2-x1)/r12^3+(x3-x1)/r13^3', 'w1': '(y2-y1)/r12^3+(y3-y1)/r13^3', 'u2': '(x1-x2)/r12^3+(x3-x2)/r23^3', 'w2': '(y1-y2)/r12^3+(y3-y2)/r23^3', 'u3': '(x1-x3)/r13^3+(x2-x3)/r23^3', 'w3': '(y1-y3)/r13^3+(y2-y3)/r23^3'},
    vars={'r12': 'sqrt((x1-x2)^2+(y1-y2)^2)', 'r13': 'sqrt((x1-x3)^2+(y1-y3)^2)', 'r23': 'sqrt((x2-x3)^2+(y2-y3)^2)'}, dt=0.002, passos_por_quadro=8,
    vista={'xmin': -1.6, 'xmax': 1.6, 'ymin': -1.1, 'ymax': 1.1, 'igual': True}, desenhos=[ponto('x1', 'y1', '#c62828', 7, 300), ponto('x2', 'y2', '#1565c0', 7, 300), ponto('x3', 'y3', '#2e7d32', 7, 300)],
    series=[serie('r₁₂', 'r12', '#6a1b9a')], duracao=40)

# ------------------------------------------------------------------ QUÍMICA
add('cinetica-abc', 'Química', '⚗', 'Cinética A → B → C', 'edo', 'Reações consecutivas: B sobe e depois cai; o máximo depende de k₁ e k₂.',
    params=[P('k1', 'k₁', 0.1, 2, 0.8, 0.02), P('k2', 'k₂', 0.1, 2, 0.3, 0.02)], estado=[S('A', 1), S('B', 0), S('C', 0)], eqs={'A': '-k1*A', 'B': 'k1*A-k2*B', 'C': 'k2*B'}, vars={'tot': 'A+B+C'}, dt=0.01, passos_por_quadro=4,
    series=[serie('[A]', 'A', '#1565c0'), serie('[B]', 'B', '#ef6c00'), serie('[C]', 'C', '#2e7d32')], info=[{'rot': 'conservação A+B+C', 'expr': 'tot'}], duracao=15)
add('equilibrio', 'Química', '⚖', 'Equilíbrio químico A ⇌ B', 'edo', 'Reação reversível: o sistema relaxa para o equilíbrio K = kf/kr (Le Châtelier: mude kf e kr).',
    params=[P('kf', 'k direta', 0.1, 3, 1, 0.05), P('kr', 'k inversa', 0.1, 3, 0.5, 0.05)], estado=[S('A', 1), S('B', 0)], eqs={'A': '-kf*A+kr*B', 'B': 'kf*A-kr*B'}, vars={'K': 'kf/kr', 'Q': 'B/(A+0.000001)'}, dt=0.01, passos_por_quadro=4,
    series=[serie('[A]', 'A', '#1565c0'), serie('[B]', 'B', '#c62828')], info=[{'rot': 'K = kf/kr', 'expr': 'K'}, {'rot': 'Q = [B]/[A]', 'expr': 'Q'}], duracao=15)
add('brusselator', 'Química', '🔁', 'Reação oscilante (Brusselator)', 'edo', 'Oscilações químicas sustentadas: ciclo limite quando B > 1 + A².',
    params=[P('A', 'A', 0.5, 2, 1, 0.05), P('B', 'B', 1, 4, 3, 0.05)], estado=[S('X', 1), S('Y', 1)], eqs={'X': 'A+X^2*Y-(B+1)*X', 'Y': 'B*X-X^2*Y'}, dt=0.01, passos_por_quadro=5,
    vista={'xmin': 0, 'xmax': 4.5, 'ymin': 0, 'ymax': 6, 'igual': False}, desenhos=[ponto('X', 'Y', '#6a1b9a', 5, 700)], series=[serie('[X]', 'X', '#1565c0'), serie('[Y]', 'Y', '#ef6c00')], duracao=40)
add('decaimento', 'Química', '☢', 'Decaimento radioativo e meia-vida', 'edo', 'N′ = −λN: a meia-vida é ln 2/λ.',
    params=[P('lam', 'constante λ', 0.05, 1.5, 0.4, 0.01)], estado=[S('N', 1)], eqs={'N': '-lam*N'}, vars={'meia': 'ln(2)/lam'}, dt=0.01, passos_por_quadro=4, series=[serie('N(t)/N₀', 'N', '#2e7d32')], info=[{'rot': 'meia-vida', 'expr': 'meia'}], duracao=15)
add('autocatalise', 'Química', '🔥', 'Reação autocatalítica A + B → 2B', 'edo', 'O produto catalisa a própria formação: curva em S (logística) com período de indução.',
    params=[P('k', 'constante k', 0.5, 6, 3, 0.1)], estado=[S('A', 0.99), S('B', 0.01)], eqs={'A': '-k*A*B', 'B': 'k*A*B'}, dt=0.01, passos_por_quadro=4, series=[serie('[A]', 'A', '#1565c0'), serie('[B]', 'B', '#c62828')], duracao=15)

# ------------------------------------------------------------------ ENGENHARIA
add('rlc', 'Engenharia', '🔌', 'Circuito RLC série (degrau)', 'edo', 'Resposta ao degrau de tensão: subamortecido, crítico e superamortecido conforme R.',
    params=[P('L', 'L', 0.2, 3, 1, 0.05), P('R', 'R', 0, 4, 0.5, 0.05), P('C', 'C', 0.2, 3, 1, 0.05), P('V', 'tensão V', 0, 2, 1, 0.05)], estado=[S('q', 0), S('i', 0)], eqs={'q': 'i', 'i': '(V-R*i-q/C)/L'},
    vars={'vc': 'q/C', 'w0': '1/sqrt(L*C)', 'zeta': 'R/2*sqrt(C/L)'}, dt=0.005, passos_por_quadro=5, series=[serie('tensão no capacitor', 'vc', '#1565c0'), serie('corrente', 'i', '#ef6c00')],
    info=[{'rot': 'ω₀', 'expr': 'w0'}, {'rot': 'amortecimento ζ', 'expr': 'zeta'}], duracao=25)
add('vanderpol', 'Engenharia', '📟', 'Oscilador de Van der Pol', 'edo', 'Circuito não linear com ciclo limite: oscilações que se auto-sustentam.',
    params=[P('mu', 'μ', 0, 6, 1.5, 0.05)], estado=[S('x', 0.5), S('v', 0)], eqs={'x': 'v', 'v': 'mu*(1-x^2)*v-x'}, dt=0.005, passos_por_quadro=6,
    vista={'xmin': -3, 'xmax': 3, 'ymin': -6, 'ymax': 6, 'igual': False}, desenhos=[ponto('x', 'v', '#6a1b9a', 5, 700)], series=[serie('x(t)', 'x', '#1565c0')], duracao=40)
add('pid-tanque', 'Engenharia', '🛢', 'Controle PI de nível de tanque', 'edo', 'O controlador PI leva o nível ao valor de referência: ajuste kp e ki.',
    params=[P('kp', 'ganho kp', 0, 8, 2, 0.1), P('ki', 'ganho ki', 0, 4, 0.6, 0.05), P('ref', 'referência', 0.2, 2, 1, 0.05), P('tau', 'constante da planta τ', 0.5, 5, 2, 0.1)], estado=[S('h', 0), S('Iint', 0)],
    eqs={'h': '(-h+u)/tau', 'Iint': 'e'}, vars={'e': 'ref-h', 'u': 'kp*(ref-h)+ki*Iint'}, dt=0.01, passos_por_quadro=4, series=[serie('nível h', 'h', '#1565c0'), serie('referência', 'ref', '#c62828'), serie('ação de controle u', 'u', '#ef6c00')], duracao=30)
add('suspensao', 'Engenharia', '🚗', 'Suspensão de veículo na pista ondulada', 'edo', 'Massa suspensa sobre uma pista senoidal: ressonância e conforto conforme k e c.',
    params=[P('m', 'massa', 0.5, 3, 1, 0.05), P('k', 'mola k', 1, 12, 4, 0.1), P('c', 'amortecedor c', 0, 3, 0.6, 0.05), P('A', 'amplitude da pista', 0.1, 1, 0.4, 0.05), P('w', 'frequência da pista', 0.3, 5, 2, 0.05)],
    estado=[S('z', 0), S('v', 0)], eqs={'z': 'v', 'v': '(-k*(z-A*sin(w*t))-c*(v-A*w*cos(w*t)))/m'}, vars={'pista': 'A*sin(w*t)', 'wn': 'sqrt(k/m)'}, dt=0.005, passos_por_quadro=6,
    series=[serie('carroceria z', 'z', '#1565c0'), serie('pista', 'pista', '#999999')], info=[{'rot': 'freq. natural', 'expr': 'wn'}], duracao=30)
add('calor', 'Engenharia', '🌡', 'Difusão de calor (fonte pontual)', 'campo', 'Solução analítica: o pico esfria e a mancha de calor se espalha com a difusividade k.',
    params=[P('k', 'difusividade k', 0.05, 1, 0.25, 0.01)], expr='exp(-(x^2+y^2)/(4*k*(t+0.2)))/(t+0.2)', amp=5, vista={'xmin': -3, 'xmax': 3, 'ymin': -2.2, 'ymax': 2.2, 'igual': True}, duracao=10)
add('resfriamento', 'Engenharia', '☕', 'Resfriamento de Newton', 'edo', 'T′ = −h(T − T_amb): um café esfriando; mude h e a temperatura ambiente.',
    params=[P('h', 'coef. h', 0.05, 1, 0.25, 0.01), P('Tamb', 'T ambiente', 0, 40, 22, 1)], estado=[S('T', 90)], eqs={'T': '-h*(T-Tamb)'}, dt=0.02, passos_por_quadro=3, series=[serie('T(t)', 'T', '#c62828'), serie('T ambiente', 'Tamb', '#1565c0')], duracao=30)

import modelos_extras  # noqa: E402

modelos_extras.registra(add)

M += NOVOS
M.sort(key=lambda m: ORDEM.index(m['grupo']) if m['grupo'] in ORDEM else 99)          # sort estável: mantém a ordem dentro de cada área
ARQ.write_text(json.dumps(M, ensure_ascii=False, indent=1), encoding='utf-8')
print('modelos:', len(M), '| novos:', len(NOVOS))
for g in ORDEM:
    print(' ', g, [m['nome'] for m in M if m['grupo'] == g].__len__())
