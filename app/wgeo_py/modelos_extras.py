# -*- coding: utf-8 -*-
"""Mais modelos de simulação (.wsim), acrescentados em 27/11/2026. gera_modelos_wsim.py chama registra(add) e grava modelos_wsim.json.
Cada modelo é declarativo (parâmetros, estado, equações e desenhos): vale para o navegador, o pygame e o matplotlib."""
VERDE, ROSA, LARANJA, ROXO, AZUL, VERMELHO, CINZA, ESCURO = '#2e7d32', '#ad1457', '#e65100', '#6a1b9a', '#1565c0', '#c62828', '#9e9e9e', '#37474f'


def P(nome, rot, mn, mx, v, passo=0.01):
    return {'nome': nome, 'rot': rot, 'min': mn, 'max': mx, 'valor': v, 'passo': passo}


def S(nome, ini):
    return {'nome': nome, 'ini': str(ini)}


def serie(rot, expr, cor):
    return {'rot': rot, 'expr': expr, 'cor': cor}


def info(rot, expr):
    return {'rot': rot, 'expr': expr}


def ponto(x, y, cor, r=7, rastro=0):
    d = {'t': 'ponto', 'x': x, 'y': y, 'r': r, 'cor': cor}
    if rastro:
        d['rastro'] = rastro
    return d


def linha(x1, y1, x2, y2, cor=ESCURO, esp=2):
    return {'t': 'linha', 'x1': x1, 'y1': y1, 'x2': x2, 'y2': y2, 'cor': cor, 'esp': esp}


def vetor(x, y, dx, dy, cor, escala=1):
    return {'t': 'vetor', 'x': x, 'y': y, 'dx': dx, 'dy': dy, 'cor': cor, 'escala': escala}


def circulo(x, y, raio, cor=CINZA, cheio=False):
    d = {'t': 'circulo', 'x': x, 'y': y, 'raio': raio, 'cor': cor}
    if cheio:
        d['preenche'] = True
    return d


def vista(xmin, xmax, ymin, ymax, igual=True):
    return {'xmin': xmin, 'xmax': xmax, 'ymin': ymin, 'ymax': ymax, 'igual': igual}


def registra(add):
    # ------------------------------------------------------------------ MATEMÁTICA: curvas que se desenham
    add('lissajous', 'Matemática', '➰', 'Figuras de Lissajous', 'edo', 'Dois movimentos harmônicos em eixos perpendiculares: a razão entre as frequências desenha a figura.',
        params=[P('a', 'frequência em x', 1, 9, 3, 1), P('b', 'frequência em y', 1, 9, 2, 1), P('d', 'defasagem δ', 0, 3.14, 1.57)], estado=[S('s', 0)], eqs={'s': '1'}, dt=0.005, passos_por_quadro=6,
        vista=vista(-1.5, 1.5, -1.25, 1.25), desenhos=[linha('sin(a*s+d)', '-1.2', 'sin(a*s+d)', 'sin(b*s)', CINZA, 1), linha('-1.45', 'sin(b*s)', 'sin(a*s+d)', 'sin(b*s)', CINZA, 1), ponto('sin(a*s+d)', '-1.2', AZUL, 5), ponto('-1.45', 'sin(b*s)', VERDE, 5), ponto('sin(a*s+d)', 'sin(b*s)', VERMELHO, 6, 1500)],
        series=[serie('x(t)', 'sin(a*s+d)', AZUL), serie('y(t)', 'sin(b*s)', VERDE)], duracao=14)
    cx1, cy1 = 'cos(s)*4/pi', 'sin(s)*4/pi'
    cx2, cy2 = cx1 + '+cos(3*s)*4/(3*pi)', cy1 + '+sin(3*s)*4/(3*pi)'
    cx3, cy3 = cx2 + '+cos(5*s)*4/(5*pi)', cy2 + '+sin(5*s)*4/(5*pi)'
    cx4, cy4 = cx3 + '+cos(7*s)*4/(7*pi)', cy3 + '+sin(7*s)*4/(7*pi)'
    add('epiciclos', 'Matemática', '🎡', 'Epiciclos de Fourier: da roda à onda quadrada', 'edo', 'Círculos girando uns sobre os outros somam os quatro primeiros harmônicos de uma onda quadrada.',
        params=[], estado=[S('s', 0)], eqs={'s': '1'}, dt=0.005, passos_por_quadro=5, vista=vista(-2.2, 4.6, -2.1, 2.1),
        desenhos=[circulo('0', '0', '4/pi'), circulo(cx1, cy1, '4/(3*pi)'), circulo(cx2, cy2, '4/(5*pi)'), circulo(cx3, cy3, '4/(7*pi)'), linha('0', '0', cx1, cy1), linha(cx1, cy1, cx2, cy2), linha(cx2, cy2, cx3, cy3), linha(cx3, cy3, cx4, cy4),
                  linha(cx4, cy4, '2.4', cy4, VERMELHO, 1), ponto(cx4, cy4, VERMELHO, 5, 700), ponto('2.4', cy4, AZUL, 6)],
        series=[serie('soma dos 4 harmônicos', cy4, AZUL), serie('onda quadrada', 'sign(sin(s))', CINZA)], duracao=20)
    add('cicloide', 'Matemática', '🛞', 'Cicloide: o ponto de uma roda que rola', 'edo', 'Um ponto da borda descreve arcos; a velocidade dele é zero quando toca o chão.',
        params=[P('r', 'raio da roda', 0.3, 1.5, 1, 0.05), P('k', 'ponto: fração do raio', 0.2, 1.8, 1, 0.05)], estado=[S('s', 0)], eqs={'s': '1'}, dt=0.01, passos_por_quadro=3, parar_se='r*s > 21',
        vista=vista(-1.5, 22, -0.8, 4.2), desenhos=[linha('-1.5', '0', '22', '0', ESCURO, 2), circulo('r*s', 'r', 'r', ESCURO), linha('r*s', 'r', 'r*s-k*r*sin(s)', 'r-k*r*cos(s)'),
                  vetor('r*s-k*r*sin(s)', 'r-k*r*cos(s)', 'r-k*r*cos(s)', 'k*r*sin(s)', VERDE), ponto('r*s-k*r*sin(s)', 'r-k*r*cos(s)', VERMELHO, 6, 1200)],
        series=[serie('rapidez do ponto', 'r*sqrt(1+k^2-2*k*cos(s))', VERDE)], duracao=24)
    add('espirografo', 'Matemática', '🌸', 'Espirógrafo (hipotrocoide)', 'edo', 'Uma roda girando por dentro de outra desenha rosáceas.',
        params=[P('R', 'raio fixo R', 3, 8, 5, 0.5), P('q', 'raio da roda r', 0.5, 4, 1.5, 0.1), P('d', 'distância da caneta', 0.2, 5, 2.2, 0.1)], estado=[S('s', 0)], eqs={'s': '1'}, dt=0.01, passos_por_quadro=9,
        vista=vista(-8.5, 8.5, -6.5, 6.5), desenhos=[circulo('0', '0', 'R'), circulo('(R-q)*cos(s)', '(R-q)*sin(s)', 'q'), linha('(R-q)*cos(s)', '(R-q)*sin(s)', '(R-q)*cos(s)+d*cos((R-q)/q*s)', '(R-q)*sin(s)-d*sin((R-q)/q*s)'),
                  ponto('(R-q)*cos(s)+d*cos((R-q)/q*s)', '(R-q)*sin(s)-d*sin((R-q)/q*s)', ROXO, 5, 2500)], duracao=30)
    add('borboleta', 'Matemática', '🦋', 'Curva borboleta', 'edo', 'Uma curva polar que desenha uma borboleta (T. Fay).', params=[P('w', 'detalhe das asas', 1, 6, 4, 1)], estado=[S('s', 0)], eqs={'s': '1'}, dt=0.006, passos_por_quadro=8,
        vars={'rr': 'exp(cos(s))-2*cos(w*s)-sin(s/12)^5'}, vista=vista(-4.8, 4.8, -3.2, 4.6), desenhos=[ponto('sin(s)*rr', 'cos(s)*rr', ROSA, 4, 3000)], duracao=40)
    add('aizawa', 'Matemática', '🔮', 'Atrator de Aizawa', 'edo', 'Caos com a forma de uma esfera atravessada por um tubo (projeção x–z).',
        params=[P('a', 'a', 0.7, 1.1, 0.95), P('c', 'c', 0.4, 0.8, 0.6), P('f', 'f', 0, 0.2, 0.1)], estado=[S('x', 0.1), S('y', 0), S('z', 0)],
        eqs={'x': '(z-0.7)*x-3.5*y', 'y': '3.5*x+(z-0.7)*y', 'z': 'c+a*z-z^3/3-(x^2+y^2)*(1+0.25*z)+f*z*x^3'}, dt=0.008, passos_por_quadro=8,
        vista=vista(-2, 2, -1, 2.1), desenhos=[ponto('x', 'z', ROXO, 3, 2500)], series=[serie('z(t)', 'z', ROXO)], duracao=40)
    add('thomas', 'Matemática', '🕸', 'Atrator de Thomas', 'edo', 'Três equações iguais em rodízio, com seno: um labirinto simétrico.',
        params=[P('b', 'atrito b', 0.1, 0.33, 0.19, 0.005)], estado=[S('x', 1.1), S('y', 1.1), S('z', -0.01)], eqs={'x': 'sin(y)-b*x', 'y': 'sin(z)-b*y', 'z': 'sin(x)-b*z'}, dt=0.04, passos_por_quadro=6,
        vista=vista(-4.8, 4.8, -3.8, 4.8), desenhos=[ponto('x', 'y', AZUL, 4, 2200)], series=[serie('x(t)', 'x', AZUL)], duracao=60)
    add('halvorsen', 'Matemática', '🌪', 'Atrator de Halvorsen', 'edo', 'Três pás girando: caos com simetria de rotação.', params=[P('a', 'a', 1.3, 1.9, 1.6)], estado=[S('x', -1.48), S('y', -1.51), S('z', 2.04)],
        eqs={'x': '-a*x-4*y-4*z-y^2', 'y': '-a*y-4*z-4*x-z^2', 'z': '-a*z-4*x-4*y-x^2'}, dt=0.003, passos_por_quadro=7, vista=vista(-13, 8, -13, 8), desenhos=[ponto('x', 'y', LARANJA, 3, 2200)], series=[serie('x(t)', 'x', LARANJA)], duracao=30)

    # ------------------------------------------------------------------ FÍSICA: com vetores ligados ao movimento
    add('lancamento-vetores', 'Física', '🏹', 'Lançamento oblíquo com vetores', 'edo', 'Velocidade (verde), componentes vx e vy e aceleração (rosa) acompanhando o projétil. Sem ar, a aceleração não muda.',
        params=[P('v0', 'velocidade inicial (m/s)', 5, 30, 18, 0.5), P('ang', 'ângulo (rad)', 0.1, 1.5, 0.9), P('g', 'gravidade', 1, 25, 9.8, 0.1), P('b', 'resistência do ar', 0, 0.5, 0)],
        estado=[S('x', 0), S('y', 0), S('vx', 'v0*cos(ang)'), S('vy', 'v0*sin(ang)')], eqs={'x': 'vx', 'y': 'vy', 'vx': '-b*vx', 'vy': '-g-b*vy'}, dt=0.01, passos_por_quadro=2, parar_se='y < 0 and vy < 0',
        vista=vista(-4, 62, -9, 36), desenhos=[linha('-4', '0', '62', '0'), vetor('x', 'y', 'vx', 'vy', VERDE, 0.4), vetor('x', 'y', 'vx', '0', '#81c784', 0.4), vetor('x', 'y', '0', 'vy', '#81c784', 0.4), vetor('x', 'y', '-b*vx', '-g-b*vy', ROSA, 0.5), ponto('x', 'y', VERMELHO, 8, 600)],
        series=[serie('altura y', 'y', AZUL), serie('rapidez', 'sqrt(vx^2+vy^2)', VERDE)], info=[info('alcance atual', 'x'), info('rapidez', 'sqrt(vx^2+vy^2)')], duracao=4)
    add('mcu', 'Física', '🔄', 'Movimento circular: velocidade e aceleração', 'edo', 'A velocidade é tangente e a aceleração centrípeta aponta para o centro: |a| = v²/R.',
        params=[P('R', 'raio R', 0.5, 3, 2, 0.1), P('w', 'velocidade angular ω', -4, 4, 1.4, 0.1)], estado=[S('th', 0)], eqs={'th': 'w'}, dt=0.01, passos_por_quadro=3,
        vars={'px': 'R*cos(th)', 'py': 'R*sin(th)'}, vista=vista(-5, 5, -3.6, 3.6), desenhos=[circulo('0', '0', 'R'), linha('0', '0', 'px', 'py', CINZA, 1), vetor('px', 'py', '-R*w*sin(th)', 'R*w*cos(th)', VERDE, 0.4), vetor('px', 'py', '-(w^2)*px', '-(w^2)*py', ROSA, 0.25), ponto('px', 'py', VERMELHO, 9)],
        series=[serie('x(t)', 'px', AZUL), serie('y(t)', 'py', VERDE)], info=[info('rapidez v = ωR', 'abs(w)*R'), info('aceleração v²/R', 'w^2*R'), info('período', '2*pi/max(abs(w),0.001)')], duracao=20)
    add('mhs-referencia', 'Física', '⚙', 'Movimento harmônico e o círculo de referência', 'edo', 'A projeção de um movimento circular é um oscilador massa-mola: posição, velocidade e aceleração juntas.',
        params=[P('A', 'amplitude', 0.5, 2, 1.5, 0.05), P('w', 'frequência ω', 0.5, 4, 1.8, 0.1)], estado=[S('th', 0)], eqs={'th': 'w'}, dt=0.01, passos_por_quadro=3, vista=vista(-5.4, 3.6, -3.1, 3.1),
        desenhos=[circulo('-3', '0', 'A'), linha('-3', '0', '-3+A*cos(th)', 'A*sin(th)'), vetor('-3+A*cos(th)', 'A*sin(th)', '-A*w*sin(th)', 'A*w*cos(th)', VERDE, 0.3), ponto('-3+A*cos(th)', 'A*sin(th)', ROXO, 7), linha('-3+A*cos(th)', 'A*sin(th)', '1', 'A*sin(th)', CINZA, 1),
                  linha('1', '3', '1', 'A*sin(th)', ESCURO, 2), ponto('1', 'A*sin(th)', VERMELHO, 13), vetor('1.45', 'A*sin(th)', '0', 'A*w*cos(th)', VERDE, 0.3), vetor('1.9', 'A*sin(th)', '0', '-A*w^2*sin(th)', ROSA, 0.15)],
        series=[serie('posição', 'A*sin(th)', VERMELHO), serie('velocidade', 'A*w*cos(th)', VERDE), serie('aceleração', '-A*w^2*sin(th)', ROSA)], duracao=16)
    add('pendulo-vetores', 'Física', '🕰', 'Pêndulo com vetores', 'edo', 'No ponto mais baixo a velocidade é máxima e a aceleração é só centrípeta; nos extremos, só tangencial.',
        params=[P('L', 'comprimento', 0.8, 2.5, 2, 0.1), P('g', 'gravidade', 1, 25, 9.8, 0.1), P('th0', 'ângulo inicial (rad)', 0.1, 3, 1.4), P('c', 'atrito', 0, 1, 0)], estado=[S('th', 'th0'), S('om', 0)],
        eqs={'th': 'om', 'om': '-g/L*sin(th)-c*om'}, dt=0.005, passos_por_quadro=6, vars={'px': 'L*sin(th)', 'py': '-L*cos(th)', 'alfa': '-g/L*sin(th)-c*om'},
        vista=vista(-4, 4, -3.6, 1.4), desenhos=[linha('0', '0', 'px', 'py'), ponto('0', '0', ESCURO, 4), vetor('px', 'py', 'L*om*cos(th)', 'L*om*sin(th)', VERDE, 0.25), vetor('px', 'py', 'L*alfa*cos(th)-L*om^2*sin(th)', 'L*alfa*sin(th)+L*om^2*cos(th)', ROSA, 0.1), ponto('px', 'py', VERMELHO, 12, 160)],
        series=[serie('ângulo', 'th', AZUL), serie('ω', 'om', ROXO)], info=[info('energia por massa', '0.5*(L*om)^2+g*L*(1-cos(th))')], duracao=14)
    add('foucault', 'Física', '🌍', 'Pêndulo de Foucault', 'edo', 'A rotação da Terra gira o plano de oscilação (aceleração de Coriolis). A rotação aqui é muito exagerada.',
        params=[P('w0', 'frequência do pêndulo', 1, 6, 3, 0.1), P('O', 'rotação da Terra (exagerada)', -0.5, 0.5, 0.12), P('lat', 'latitude (rad)', -1.57, 1.57, 1.2)], estado=[S('x', 1.8), S('y', 0), S('u', 0), S('v', 0)],
        eqs={'x': 'u', 'y': 'v', 'u': '2*O*sin(lat)*v-w0^2*x', 'v': '-2*O*sin(lat)*u-w0^2*y'}, dt=0.005, passos_por_quadro=8, vista=vista(-3, 3, -2.2, 2.2),
        desenhos=[circulo('0', '0', '1.8'), linha('0', '0', 'x', 'y', CINZA, 1), vetor('x', 'y', 'u', 'v', VERDE, 0.15), ponto('x', 'y', VERMELHO, 8, 2400)], series=[serie('x', 'x', AZUL), serie('y', 'y', VERDE)], duracao=40)
    add('doppler', 'Física', '🚑', 'Efeito Doppler', 'campo', 'Uma fonte em movimento (vista de junto dela): as ondas se apertam à frente e se afastam atrás.',
        params=[P('u', 'rapidez da fonte (fração da onda)', 0, 0.85, 0.5), P('w', 'frequência da fonte', 3, 14, 8, 0.5)], expr='sin(w*(t-(u*x+sqrt(x^2+(1-u^2)*y^2))/(1-u^2)))', amp=1.2, vista=vista(-4, 4, -2.8, 2.8), duracao=8)
    add('fenda-unica', 'Física', '🚪', 'Difração por uma fenda', 'campo', 'Sete fontes dentro da fenda (princípio de Huygens): quanto menor a fenda perto do comprimento de onda, mais a onda se espalha.',
        params=[P('a', 'largura da fenda', 0.2, 3, 1.6, 0.05), P('k', 'número de onda', 3, 12, 8, 0.2)], expr='(' + '+'.join('sin(k*sqrt((x+3.5)^2+(y-a*(%d)/6)^2)-5*t)/sqrt(sqrt((x+3.5)^2+(y-a*(%d)/6)^2)+0.15)' % (i, i) for i in range(-3, 4)) + ')*(sign(x+3.5)+1)/2', amp=4.5,
        vista=vista(-4, 4, -2.8, 2.8, False), duracao=8)
    add('rede-fontes', 'Física', '📡', 'Antena direcional (4 fontes em fase)', 'campo', 'Mudando a defasagem entre as fontes, o feixe principal gira sem nada se mover: é como funcionam as antenas de varredura.',
        params=[P('d', 'distância entre fontes', 0.2, 1.5, 0.55), P('f', 'defasagem entre vizinhas (rad)', -3.14, 3.14, 0), P('k', 'número de onda', 3, 10, 6, 0.2)],
        expr='+'.join('sin(k*sqrt((x+3)^2+(y-d*(%s))^2)-5*t+f*(%s))' % (i, i) for i in ('-1.5', '-0.5', '0.5', '1.5')), amp=3, vista=vista(-4, 4, -2.8, 2.8, False), duracao=8)
    add('membrana', 'Física', '🥁', 'Modos de uma membrana quadrada', 'campo', 'Os modos de vibração (m, n): as linhas brancas paradas são as linhas nodais.',
        params=[P('m', 'modo m', 1, 8, 3, 1), P('q', 'modo n', 1, 8, 2, 1), P('mix', 'mistura com o modo trocado', 0, 1, 0, 0.05)],
        expr='(sin(m*pi*(x+2)/4)*sin(q*pi*(y+2)/4)+mix*sin(q*pi*(x+2)/4)*sin(m*pi*(y+2)/4))*cos(1.2*sqrt(m^2+q^2)*t)', amp=1.2, vista=vista(-2, 2, -2, 2), duracao=10)
    add('reflexao-onda', 'Física', '🧱', 'Onda circular refletindo numa parede', 'campo', 'O método das imagens: a parede (à direita) age como uma segunda fonte espelhada.',
        params=[P('k', 'número de onda', 2, 12, 7, 0.2), P('s', 'distância da fonte à parede', 0.5, 4, 2.2, 0.1), P('r', 'reflexão: -1 invertida, 1 igual', -1, 1, 1, 0.1)],
        expr='(sin(k*sqrt((x-3+s)^2+y^2)-5*t)/sqrt(sqrt((x-3+s)^2+y^2)+0.3)+r*sin(k*sqrt((x-3-s)^2+y^2)-5*t)/sqrt(sqrt((x-3-s)^2+y^2)+0.3))*(1-sign(x-3))/2', amp=1.6, vista=vista(-4, 4, -2.8, 2.8, False), duracao=8)
    add('dipolo-potencial', 'Física', '🧲', 'Potencial de duas cargas', 'campo', 'Vermelho é potencial positivo e azul, negativo. Com cargas de mesmo sinal aparece um ponto de sela no meio.',
        params=[P('q1', 'carga da esquerda', -3, 3, 1, 0.1), P('q2', 'carga da direita', -3, 3, -1, 0.1), P('d', 'separação', 0.4, 4, 2, 0.1)], expr='q1/sqrt((x+d/2)^2+y^2+0.05)+q2/sqrt((x-d/2)^2+y^2+0.05)+0*t', amp=2.2, vista=vista(-4, 4, -2.8, 2.8), duracao=3)

    # ------------------------------------------------------------------ ASTRONOMIA
    add('kepler-vetores', 'Astronomia', '🪐', 'Leis de Kepler com vetores', 'edo', 'O planeta corre mais perto do Sol e varre áreas iguais em tempos iguais: a velocidade areolar fica constante.',
        params=[P('vi', 'velocidade inicial', 0.55, 1.35, 0.75, 0.01), P('GM', 'massa do Sol', 0.5, 2, 1, 0.05)], estado=[S('x', 1.6), S('y', 0), S('u', 0), S('v', 'vi*sqrt(GM/1.6)')],
        eqs={'x': 'u', 'y': 'v', 'u': '-GM*x/sqrt(x^2+y^2)^3', 'v': '-GM*y/sqrt(x^2+y^2)^3'}, dt=0.004, passos_por_quadro=8, vars={'rr': 'sqrt(x^2+y^2)'}, vista=vista(-4.4, 2.6, -2.5, 2.5),
        desenhos=[ponto('0', '0', '#f9a825', 14), linha('0', '0', 'x', 'y', CINZA, 1), vetor('x', 'y', 'u', 'v', VERDE, 0.7), vetor('x', 'y', '-GM*x/rr^3', '-GM*y/rr^3', ROSA, 0.9), ponto('x', 'y', AZUL, 8, 2000)],
        series=[serie('distância ao Sol', 'rr', AZUL), serie('rapidez', 'sqrt(u^2+v^2)', VERDE)], info=[info('velocidade areolar', 'abs(x*v-y*u)/2'), info('energia (negativa: órbita fechada)', '0.5*(u^2+v^2)-GM/rr')], duracao=40)
    px, py = 'cos(s)*3', 'sin(s)*3'
    r2 = '((x-%s)^2+(y-%s)^2+0.04)' % (px, py)
    add('estilingue', 'Astronomia', '🚀', 'Estilingue gravitacional', 'edo', 'Uma sonda passa por trás de um planeta em movimento e sai mais rápida (referencial do Sol). Ajuste o lançamento.',
        params=[P('mp', 'massa do planeta', 0, 1.5, 0.7, 0.05), P('vx0', 'lançamento: vx', 0, 3, 1.35), P('vy0', 'lançamento: vy', -1.5, 1.5, 0.12)], estado=[S('s', 0.55), S('x', -5), S('y', 0.4), S('u', 'vx0'), S('v', 'vy0')],
        eqs={'s': '0.55', 'x': 'u', 'y': 'v', 'u': '-mp*(x-%s)/%s^1.5' % (px, r2), 'v': '-mp*(y-%s)/%s^1.5' % (py, r2)}, dt=0.004, passos_por_quadro=6, parar_se='x^2+y^2 > 90', vista=vista(-7, 7, -5, 5),
        desenhos=[circulo('0', '0', '3'), ponto(px, py, '#8d6e63', 12), vetor('x', 'y', 'u', 'v', VERDE, 0.6), ponto('x', 'y', VERMELHO, 5, 1800)], series=[serie('rapidez da sonda', 'sqrt(u^2+v^2)', VERDE)], info=[info('rapidez', 'sqrt(u^2+v^2)')], duracao=24)
    r1, r2b = 'sqrt((x+mu)^2+y^2)', 'sqrt((x-1+mu)^2+y^2)'
    add('lagrange', 'Astronomia', '🛰', 'Ponto de Lagrange L4 (referencial girante)', 'edo', 'No referencial que gira com os dois corpos, perto de L4 um objeto pequeno fica circulando em vez de fugir (os "troianos").',
        params=[P('mu', 'massa do corpo menor (fração)', 0.001, 0.05, 0.012, 0.001), P('e', 'afastamento inicial de L4', 0, 0.15, 0.03, 0.005)], estado=[S('x', '0.5-mu+e'), S('y', 'sqrt(3)/2'), S('u', 0), S('v', 0)],
        eqs={'x': 'u', 'y': 'v', 'u': '2*v+x-(1-mu)*(x+mu)/%s^3-mu*(x-1+mu)/%s^3' % (r1, r2b), 'v': '-2*u+y-(1-mu)*y/%s^3-mu*y/%s^3' % (r1, r2b)}, dt=0.01, passos_por_quadro=12, vista=vista(-1.5, 1.8, -0.4, 1.35),
        desenhos=[ponto('-mu', '0', '#f9a825', 14), ponto('1-mu', '0', AZUL, 7), ponto('0.5-mu', 'sqrt(3)/2', CINZA, 3), linha('-mu', '0', '0.5-mu', 'sqrt(3)/2', CINZA, 1), linha('1-mu', '0', '0.5-mu', 'sqrt(3)/2', CINZA, 1), ponto('x', 'y', VERMELHO, 5, 3000)], duracao=60)
    add('foguete', 'Astronomia', '🔥', 'Foguete: massa que diminui', 'edo', 'A equação de Tsiolkovsky: queimar combustível aumenta a velocidade cada vez mais rápido, até acabar.',
        params=[P('ve', 'velocidade de escape dos gases', 500, 4500, 2500, 50), P('q', 'queima (kg/s)', 5, 60, 25, 1), P('mc', 'combustível (kg)', 100, 900, 600, 10), P('g', 'gravidade', 0, 10, 9.8, 0.1)], estado=[S('h', 0), S('v', 0), S('m', '250+mc')],
        eqs={'h': 'v', 'v': '(sign(m-250)+abs(sign(m-250)))/2*ve*q/m-g*(sign(h+0.001+max(0,sign(m-250))*(ve*q/m-g))+1)/2', 'm': '-q*(sign(m-250)+abs(sign(m-250)))/2'}, dt=0.05, passos_por_quadro=4, parar_se='h < 0 and v < 0',
        series=[serie('velocidade (m/s)', 'v', VERDE), serie('massa (kg)', 'm', LARANJA)], info=[info('altura (km)', 'h/1000'), info('velocidade (m/s)', 'v'), info('Δv ideal (m/s)', 've*ln((250+mc)/250)')], duracao=40)

    # ------------------------------------------------------------------ BIOLOGIA
    add('neuronio', 'Biologia', '🧠', 'Neurônio de FitzHugh–Nagumo', 'edo', 'Com estímulo suficiente o neurônio dispara pulsos repetidos: um ciclo no plano de fase.',
        params=[P('I', 'corrente de estímulo', 0, 1.6, 0.5), P('eps', 'rapidez da recuperação', 0.02, 0.2, 0.08, 0.005)], estado=[S('v', -1), S('w', -0.5)], eqs={'v': 'v-v^3/3-w+I', 'w': 'eps*(v+0.7-0.8*w)'}, dt=0.05, passos_por_quadro=5,
        vista=vista(-2.6, 2.6, -1, 2, False), desenhos=[ponto('v', 'w', ROXO, 6, 700)], series=[serie('potencial v', 'v', ROXO), serie('recuperação w', 'w', LARANJA)], duracao=40)
    add('competicao', 'Biologia', '🐇', 'Competição entre duas espécies', 'edo', 'Duas espécies disputam o mesmo alimento: conforme a força da competição, uma exclui a outra ou as duas convivem.',
        params=[P('a', 'quanto B atrapalha A', 0, 2, 0.6, 0.05), P('b', 'quanto A atrapalha B', 0, 2, 0.7, 0.05), P('rb', 'crescimento de B', 0.2, 2, 0.8, 0.05)], estado=[S('x', 0.1), S('y', 0.2)], eqs={'x': 'x*(1-x-a*y)', 'y': 'rb*y*(1-y-b*x)'}, dt=0.05, passos_por_quadro=4,
        vista=vista(-0.1, 1.5, -0.1, 1.2, False), desenhos=[linha('0', '1/max(a,0.001)', '1', '0', AZUL, 1), linha('0', '1', '1/max(b,0.001)', '0', VERMELHO, 1), ponto('x', 'y', ROXO, 7, 800)], series=[serie('espécie A', 'x', AZUL), serie('espécie B', 'y', VERMELHO)], duracao=30)
    add('seir', 'Biologia', '😷', 'Epidemia SEIR com isolamento', 'edo', 'Suscetíveis, expostos, infectados e recuperados: o isolamento achata a curva.',
        params=[P('beta', 'transmissão β', 0.1, 1.2, 0.6, 0.02), P('inc', 'saída da incubação', 0.05, 1, 0.25, 0.01), P('gam', 'recuperação γ', 0.05, 0.5, 0.15, 0.01), P('iso', 'isolamento (0 a 0,9)', 0, 0.9, 0, 0.05)],
        estado=[S('s', 0.999), S('ex', 0), S('i', 0.001), S('r', 0)], eqs={'s': '-beta*(1-iso)*s*i', 'ex': 'beta*(1-iso)*s*i-inc*ex', 'i': 'inc*ex-gam*i', 'r': 'gam*i'}, dt=0.05, passos_por_quadro=6,
        series=[serie('suscetíveis', 's', AZUL), serie('expostos', 'ex', LARANJA), serie('infectados', 'i', VERMELHO), serie('recuperados', 'r', VERDE)], info=[info('R0 efetivo', 'beta*(1-iso)/gam')], duracao=60)
    add('remedio', 'Biologia', '💊', 'Remédio no sangue (doses repetidas)', 'edo', 'Absorção e eliminação: com doses regulares a concentração sobe até um patamar.',
        params=[P('dose', 'dose', 0.2, 3, 1, 0.1), P('T', 'intervalo (h)', 2, 24, 8, 0.5), P('ka', 'absorção', 0.2, 3, 1.1, 0.05), P('ke', 'eliminação', 0.02, 0.6, 0.15, 0.01)], estado=[S('hh', 0), S('est', 0), S('c', 0)],
        eqs={'hh': '1', 'est': 'dose*(1-sign(hh-T*floor(hh/T)-0.25))/2/0.25-ka*est', 'c': 'ka*est-ke*c'}, dt=0.02, passos_por_quadro=8, series=[serie('no sangue', 'c', VERMELHO), serie('no estômago', 'est', LARANJA)], duracao=60)

    # ------------------------------------------------------------------ QUÍMICA, ENGENHARIA, ESTATÍSTICA, AUTÔMATOS
    add('enzima', 'Química', '🧬', 'Catálise por enzima (Michaelis–Menten)', 'edo', 'E + S ⇌ ES → E + P: o complexo ES se forma depressa e depois fica quase constante.',
        params=[P('k1', 'associação k1', 0.2, 8, 3, 0.1), P('km1', 'dissociação k−1', 0.05, 3, 0.5, 0.05), P('k2', 'formação do produto k2', 0.05, 3, 0.6, 0.05), P('E0', 'enzima total', 0.05, 1, 0.2, 0.01)],
        estado=[S('s', 1), S('es', 0), S('pr', 0)], eqs={'s': '-k1*(E0-es)*s+km1*es', 'es': 'k1*(E0-es)*s-(km1+k2)*es', 'pr': 'k2*es'}, dt=0.01, passos_por_quadro=6,
        series=[serie('substrato', 's', AZUL), serie('complexo ES', 'es', LARANJA), serie('produto', 'pr', VERDE)], info=[info('Km = (k−1+k2)/k1', '(km1+k2)/k1')], duracao=30)
    add('pendulo-invertido', 'Engenharia', '🤸', 'Pêndulo invertido com controle PD', 'edo', 'Sem controle ele cai; com ganhos suficientes (kp maior que g/L) o torque o mantém em pé.',
        params=[P('kp', 'ganho kp', 0, 40, 18, 0.5), P('kd', 'ganho kd', 0, 12, 4, 0.2), P('L', 'comprimento', 0.5, 2.5, 1.5, 0.05), P('th0', 'inclinação inicial (rad)', -1.2, 1.2, 0.5)], estado=[S('th', 'th0'), S('om', 0)],
        vars={'u': '-kp*th-kd*om'}, eqs={'th': 'om', 'om': '9.8/L*sin(th)+u'}, dt=0.005, passos_por_quadro=6, vista=vista(-4, 4, -2.2, 3.2),
        desenhos=[linha('-3.5', '0', '3.5', '0'), linha('0', '0', 'L*sin(th)', 'L*cos(th)', ESCURO, 5), ponto('0', '0', ESCURO, 6), vetor('L*sin(th)', 'L*cos(th)', 'u*cos(th)', '-u*sin(th)', LARANJA, 0.12), ponto('L*sin(th)', 'L*cos(th)', VERMELHO, 12)],
        series=[serie('inclinação', 'th', AZUL), serie('controle u', 'u', LARANJA)], duracao=10)
    add('braco-robotico', 'Engenharia', '🦾', 'Braço robótico de dois elos', 'edo', 'Cinemática direta: dois ângulos girando levam a ponta por um caminho; o círculo marca o alcance máximo.',
        params=[P('l1', 'elo 1', 0.5, 2, 1.5, 0.05), P('l2', 'elo 2', 0.3, 2, 1, 0.05), P('w1', 'rotação 1', -3, 3, 0.7, 0.1), P('w2', 'rotação 2 (relativa)', -8, 8, 2.8, 0.1)], estado=[S('a', 0), S('b', 0)], eqs={'a': 'w1', 'b': 'w2'}, dt=0.01, passos_por_quadro=4,
        vars={'jx': 'l1*cos(a)', 'jy': 'l1*sin(a)', 'px': 'jx+l2*cos(a+b)', 'py': 'jy+l2*sin(a+b)'}, vista=vista(-4.6, 4.6, -3.6, 3.6),
        desenhos=[circulo('0', '0', 'l1+l2'), linha('0', '0', 'jx', 'jy', ESCURO, 7), linha('jx', 'jy', 'px', 'py', AZUL, 5), ponto('0', '0', ESCURO, 8), ponto('jx', 'jy', ESCURO, 6), ponto('px', 'py', VERMELHO, 6, 1800)], duracao=30)
    add('circuito-rc', 'Engenharia', '🔋', 'Capacitor carregando e descarregando', 'edo', 'Com uma onda quadrada na entrada, o capacitor persegue a tensão com a constante de tempo RC.',
        params=[P('tau', 'constante RC (s)', 0.1, 4, 0.8, 0.05), P('T', 'período da entrada (s)', 1, 12, 5, 0.2), P('V0', 'tensão', 1, 12, 5, 0.5)], estado=[S('s', 0), S('vc', 0)], vars={'ve': 'V0*(sign(sin(2*pi*s/T))+1)/2'},
        eqs={'s': '1', 'vc': '(ve-vc)/tau'}, dt=0.01, passos_por_quadro=4, series=[serie('entrada', 've', CINZA), serie('capacitor', 'vc', AZUL), serie('resistor', 've-vc', LARANJA)], duracao=24)
    gerador = {'u': '(16807*u)%2147483647'}
    add('ruina', 'Estatística', '🎰', 'Ruína do jogador', 'mapa', 'Apostando 1 por vez, mesmo uma pequena desvantagem leva quase sempre à falência.',
        params=[P('p', 'chance de ganhar cada aposta', 0.4, 0.6, 0.48, 0.005), P('meta', 'meta', 15, 100, 40, 5), P('ini', 'capital inicial', 5, 50, 20, 1), P('sem', 'sorteio nº', 1, 200, 7, 1)], estado=[S('u', 'sem*7919+12345'), S('k', 'ini')],
        eqs=dict(gerador, k='k+max(0,sign(k))*max(0,sign(meta-k))*(2*max(0,sign(p-u/2147483647))-1)'), series=[serie('capital', 'k', VERDE), serie('meta', 'meta', CINZA)], info=[info('capital', 'k')], duracao=40)
    add('sementes', 'Matemática', '🌱', 'Autômato Seeds (B2/S)', 'vida', 'Nenhuma célula sobrevive, e mesmo assim os padrões explodem e se movem.', params=[], grade={'n': 70, 'regra': 'B2/S', 'inicial': 'aleatorio', 'densidade': 0.03}, duracao=15)
    add('labirinto', 'Matemática', '🧩', 'Autômato Labirinto (B3/S12345)', 'vida', 'De um chuvisco aleatório nascem corredores de labirinto.', params=[], grade={'n': 70, 'regra': 'B3/S12345', 'inicial': 'aleatorio', 'densidade': 0.06}, duracao=15)
    add('replicador', 'Matemática', '🪞', 'Autômato Replicador (B1357/S1357)', 'vida', 'Qualquer desenho inicial passa a se copiar: aqui, um planador.', params=[], grade={'n': 70, 'regra': 'B1357/S1357', 'inicial': 'planador'}, duracao=15)
