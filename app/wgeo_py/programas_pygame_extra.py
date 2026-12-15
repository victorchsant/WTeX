# -*- coding: utf-8 -*-
"""Programas pygame prontos (Simulação > pygame > Programas): física, química, estatística, engenharia e matemática.
Registrados por gera_modelos_pygame.py. Os controles saem das anotações  # @param min max "Rótulo"  e  # @cor "Rótulo"  e dos comentários das teclas."""


def registra(add):
    # ---------------------------------------------------------------- Gás ideal
    add('gas', 'Gás ideal em uma caixa', '💨', 'Partículas com colisões elásticas, êmbolo móvel (← →), temperatura, pressão e o histograma de velocidades contra a curva de Maxwell–Boltzmann.', '''
import math
import random
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 800, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Gás ideal em uma caixa")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

N = 160                  # @param 20 400 "Número de partículas"
TEMPERATURA = 300.0      # @param 50 1500 "Temperatura (K)"
RAIO = 5                 # @param 2 12 "Raio das partículas"
COR_GAS = (30, 110, 200)     # @cor "Cor das partículas"
COR_RAPIDA = (214, 69, 65)   # @cor "Cor das mais rápidas"

ESQ, TOPO, BASE = 20, 20, 330
x_piston = 560.0
SIGMA0 = 60.0            # desvio padrão de cada componente da velocidade a 300 K (px/s)
random.seed(5)


def sigma_de(T):
    return SIGMA0 * math.sqrt(T / 300.0)


def nova_particula():
    s = sigma_de(TEMPERATURA)
    return [random.uniform(ESQ + RAIO, x_piston - RAIO), random.uniform(TOPO + RAIO, BASE - RAIO), random.gauss(0, s), random.gauss(0, s)]


def reinicia():
    global part, T_ant, impulso, t_med, v_piston
    part = [nova_particula() for _ in range(N)]
    T_ant = TEMPERATURA
    impulso = 0.0
    t_med = 0.0
    v_piston = 0.0


part = []
reinicia()
N_ant = N
pausa = False
pressao = 0.0
janela_p = []

while True:
    dt = min(relogio.tick(60) / 1000.0, 0.03)
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:          # recomeça
                x_piston = 560.0
                reinicia()
    teclas = pygame.key.get_pressed()
    v_piston = 0.0
    if teclas[pygame.K_LEFT]:        # comprime o gás (êmbolo para a esquerda)
        v_piston = -120.0
    if teclas[pygame.K_RIGHT]:       # expande o gás (êmbolo para a direita)
        v_piston = 120.0
    if pygame.mouse.get_pressed()[0]:       # arrastar com o mouse também move o êmbolo
        mx = pygame.mouse.get_pos()[0]
        v_piston = max(-200.0, min(200.0, (mx - x_piston) * 6))
    if N != N_ant:
        N_ant = N
        reinicia()
    if abs(TEMPERATURA - T_ant) > 1e-6:      # mudou a temperatura: reescala as velocidades
        f = math.sqrt(TEMPERATURA / T_ant)
        for p in part:
            p[2] *= f
            p[3] *= f
        T_ant = TEMPERATURA

    if not pausa:
        passos = 2
        h = dt / passos
        for _ in range(passos):
            x_piston = max(ESQ + 120, min(700, x_piston + v_piston * h))
            for p in part:
                p[0] += p[2] * h
                p[1] += p[3] * h
                if p[0] < ESQ + RAIO:
                    p[0] = ESQ + RAIO
                    p[2] = abs(p[2])
                if p[1] < TOPO + RAIO:
                    p[1] = TOPO + RAIO
                    p[3] = abs(p[3])
                if p[1] > BASE - RAIO:
                    p[1] = BASE - RAIO
                    p[3] = -abs(p[3])
                if p[0] > x_piston - RAIO:
                    p[0] = x_piston - RAIO
                    vrel = p[2] - v_piston
                    if vrel > 0:
                        impulso += 2 * vrel
                        p[2] = 2 * v_piston - p[2]
            # colisões entre partículas (grade para não testar todos os pares)
            celula = 2 * RAIO + 1
            grade = {}
            for i, p in enumerate(part):
                grade.setdefault((int(p[0] // celula), int(p[1] // celula)), []).append(i)
            for (cx, cy), lista in grade.items():
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        outra = grade.get((cx + dx, cy + dy))
                        if not outra:
                            continue
                        for i in lista:
                            for j in outra:
                                if j <= i:
                                    continue
                                a, b = part[i], part[j]
                                nx, ny = b[0] - a[0], b[1] - a[1]
                                d2 = nx * nx + ny * ny
                                if 0 < d2 < 4 * RAIO * RAIO:
                                    d = math.sqrt(d2)
                                    nx, ny = nx / d, ny / d
                                    vn = (a[2] - b[2]) * nx + (a[3] - b[3]) * ny
                                    if vn > 0:
                                        a[2] -= vn * nx
                                        a[3] -= vn * ny
                                        b[2] += vn * nx
                                        b[3] += vn * ny
                                    sobra = (2 * RAIO - d) / 2
                                    a[0] -= nx * sobra
                                    a[1] -= ny * sobra
                                    b[0] += nx * sobra
                                    b[1] += ny * sobra
            t_med += h
        if t_med > 1.5:                      # pressão média (força por comprimento) nos últimos 1,5 s
            pressao = impulso / t_med / (BASE - TOPO)
            impulso = 0.0
            t_med = 0.0

    # ---- desenho
    tela.fill((250, 250, 247))
    pygame.draw.rect(tela, (235, 238, 245), (ESQ, TOPO, x_piston - ESQ, BASE - TOPO))
    pygame.draw.rect(tela, (60, 60, 70), (ESQ, TOPO, x_piston - ESQ, BASE - TOPO), 2)
    pygame.draw.rect(tela, (90, 90, 100), (x_piston, TOPO - 6, 10, BASE - TOPO + 12))
    pygame.draw.line(tela, (120, 120, 130), (x_piston + 10, (TOPO + BASE) // 2), (min(LARGURA - 10, x_piston + 90), (TOPO + BASE) // 2), 6)
    v2m = sum(p[2] * p[2] + p[3] * p[3] for p in part) / max(1, len(part))
    sig = math.sqrt(max(v2m / 2.0, 1e-9))
    for p in part:
        rapida = (p[2] * p[2] + p[3] * p[3]) > 3.0 * v2m
        pygame.draw.circle(tela, COR_RAPIDA if rapida else COR_GAS, (int(p[0]), int(p[1])), RAIO)
    T_est = 300.0 * (v2m / 2.0) / (SIGMA0 * SIGMA0)
    area = (x_piston - ESQ) * (BASE - TOPO)
    pv_nkt = pressao * area / (len(part) * sig * sig) if pressao > 0 else 0.0
    tela.blit(fonte.render("T medida = %.0f K    pressão (relativa) = %.2f    P·A / (N·kT) = %.2f  (gás ideal → 1)" % (T_est, pressao, pv_nkt), True, (40, 40, 50)), (20, BASE + 10))
    tela.blit(fonte.render("← → ou arrastar: êmbolo     espaço: pausa     R: recomeça", True, (110, 110, 120)), (20, BASE + 28))
    # ---- histograma de velocidades e curva de Maxwell–Boltzmann (2D): f(v) = v/s² · exp(−v²/2s²)
    hx0, hy0, hw, hh = 40, BASE + 60, 720, 110
    pygame.draw.line(tela, (80, 80, 90), (hx0, hy0 + hh), (hx0 + hw, hy0 + hh), 1)
    vmax = 5.0 * SIGMA0 * math.sqrt(TEMPERATURA / 300.0) * 0.9 + 60
    nb = 30
    cont = [0] * nb
    for p in part:
        k = int(math.hypot(p[2], p[3]) / vmax * nb)
        if k < nb:
            cont[k] += 1
    larg_b = vmax / nb
    dens = [c / (len(part) * larg_b) for c in cont]
    pico = max(max(dens), 1.0 / (sig * math.sqrt(math.e)) * 1.0) * 1.15
    for k, d in enumerate(dens):
        altura = int(d / pico * hh)
        pygame.draw.rect(tela, (150, 185, 225), (hx0 + k * hw / nb + 1, hy0 + hh - altura, hw / nb - 2, altura))
    pts = []
    for i in range(0, 121):
        v = vmax * i / 120.0
        f = v / (sig * sig) * math.exp(-v * v / (2 * sig * sig))
        pts.append((hx0 + hw * i / 120.0, hy0 + hh - f / pico * hh))
    pygame.draw.lines(tela, (214, 69, 65), False, pts, 2)
    tela.blit(fonte.render("distribuição de velocidades (barras) × Maxwell–Boltzmann (curva)", True, (60, 60, 70)), (hx0, hy0 - 16))
    pygame.display.flip()
''')

    # ---------------------------------------------------------------- Teorema central do limite
    add('tlc', 'Teorema central do limite', '🔔', 'Soma de n variáveis aleatórias: o histograma vira uma gaussiana, qualquer que seja a distribuição de partida.', '''
import math
import random
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 800, 480
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Teorema central do limite")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

NVARS = 6               # @param 1 40 "Variáveis somadas (n)"
DIST = 0                # @param 0 2 "Distribuição de cada uma (0 uniforme, 1 exponencial, 2 moeda 0/1)"
TAXA = 600              # @param 20 4000 "Amostras por segundo"
COR_BARRAS = (90, 140, 210)   # @cor "Cor das barras"

random.seed(11)
NB = 60
anterior = (NVARS, DIST)
cont = [0] * NB
total = 0
soma_x = 0.0
soma_x2 = 0.0
acum = 0.0
pausa = False


def amostra():
    s = 0.0
    for _ in range(int(NVARS)):
        if DIST == 0:
            s += random.random()
        elif DIST == 1:
            s += random.expovariate(1.0)
        else:
            s += random.randint(0, 1)
    return s


def parametros():
    if DIST == 0:
        mu, var = 0.5, 1.0 / 12
    elif DIST == 1:
        mu, var = 1.0, 1.0
    else:
        mu, var = 0.5, 0.25
    return NVARS * mu, math.sqrt(NVARS * var)


while True:
    dt = min(relogio.tick(60) / 1000.0, 0.05)
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:          # zera o histograma
                cont = [0] * NB
                total = 0
                soma_x = soma_x2 = 0.0
    if (NVARS, DIST) != anterior:
        anterior = (NVARS, DIST)
        cont = [0] * NB
        total = 0
        soma_x = soma_x2 = 0.0
    mu, sd = parametros()
    lo, hi = mu - 4.2 * sd, mu + 4.2 * sd
    if not pausa:
        acum += TAXA * dt
        while acum >= 1:
            acum -= 1
            x = amostra()
            total += 1
            soma_x += x
            soma_x2 += x * x
            k = int((x - lo) / (hi - lo) * NB)
            if 0 <= k < NB:
                cont[k] += 1
    tela.fill((250, 250, 247))
    x0, y0, w, h = 50, 50, 700, 340
    pygame.draw.line(tela, (80, 80, 90), (x0, y0 + h), (x0 + w, y0 + h), 1)
    larg = (hi - lo) / NB
    dens = [c / (max(total, 1) * larg) for c in cont]
    gmax = 1.0 / (sd * math.sqrt(2 * math.pi))
    pico = max(max(dens), gmax) * 1.12
    for k, d in enumerate(dens):
        alt = int(d / pico * h)
        pygame.draw.rect(tela, COR_BARRAS, (x0 + k * w / NB + 1, y0 + h - alt, w / NB - 2, alt))
    pts = []
    for i in range(0, 241):
        xv = lo + (hi - lo) * i / 240.0
        f = math.exp(-0.5 * ((xv - mu) / sd) ** 2) / (sd * math.sqrt(2 * math.pi))
        pts.append((x0 + w * i / 240.0, y0 + h - f / pico * h))
    pygame.draw.lines(tela, (214, 69, 65), False, pts, 2)
    nome = ["uniforme [0,1]", "exponencial (média 1)", "moeda (0 ou 1)"][int(DIST)]
    tela.blit(fonte.render("soma de n = %d variáveis, cada uma %s   (barras: amostras; curva: normal N(%.2f, %.2f²))" % (NVARS, nome, mu, sd), True, (40, 40, 50)), (x0, 18))
    if total > 1:
        m = soma_x / total
        dp = math.sqrt(max(soma_x2 / total - m * m, 0))
        tela.blit(fonte.render("%d amostras    média = %.3f (teórica %.3f)    desvio = %.3f (teórico %.3f)" % (total, m, mu, dp, sd), True, (60, 60, 70)), (x0, y0 + h + 14))
    tela.blit(fonte.render("espaço: pausa    R: zera    mude n e a distribuição nos controles", True, (110, 110, 120)), (x0, y0 + h + 34))
    pygame.display.flip()
''')

    # ---------------------------------------------------------------- Agulha de Buffon
    add('buffon', 'Agulha de Buffon (estimando π)', '📍', 'Jogue agulhas sobre um piso de tábuas: a fração que cruza as linhas dá uma estimativa de π.', '''
import math
import random
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 800, 500
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Agulha de Buffon")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

COMPRIMENTO = 60         # @param 10 100 "Comprimento da agulha (px)"
AGULHAS_POR_SEG = 80     # @param 5 1500 "Agulhas por segundo"
COR_CRUZA = (214, 69, 65)    # @cor "Agulha que cruza"
COR_NAO = (60, 100, 170)     # @cor "Agulha que não cruza"

ESPACO = 100             # distância entre as linhas do piso (px)
random.seed(2)
PX0, PX1, PY0, PY1 = 20, 540, 20, 480
recentes = []
n = 0
cruzam = 0
hist = []
acum = 0.0
pausa = False

while True:
    dt = min(relogio.tick(60) / 1000.0, 0.05)
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:          # zera
                recentes.clear()
                hist.clear()
                n = cruzam = 0
    L = min(COMPRIMENTO, ESPACO)
    if not pausa:
        acum += AGULHAS_POR_SEG * dt
        while acum >= 1:
            acum -= 1
            y = random.uniform(0, ESPACO)
            ang = random.uniform(0, math.pi)
            meio = L / 2.0 * math.sin(ang)
            cruza = y - meio <= 0 or y + meio >= ESPACO
            n += 1
            cruzam += 1 if cruza else 0
            if len(recentes) < 400:
                recentes.append((random.uniform(PX0 + 40, PX1 - 40), random.randrange(PY0 + 60, PY1 - 60, ESPACO) + y - ESPACO / 2, ang, cruza))
            else:
                recentes[n % 400] = (random.uniform(PX0 + 40, PX1 - 40), random.randrange(PY0 + 60, PY1 - 60, ESPACO) + y - ESPACO / 2, ang, cruza)
            if cruzam > 0 and n % 20 == 0:
                hist.append(2.0 * L * n / (ESPACO * cruzam))
                hist = hist[-300:]
    tela.fill((250, 250, 247))
    pygame.draw.rect(tela, (240, 232, 214), (PX0, PY0, PX1 - PX0, PY1 - PY0))
    for yy in range(PY0 + 10, PY1, ESPACO):
        pygame.draw.line(tela, (150, 120, 80), (PX0, yy), (PX1, yy), 2)
    for (x, y, ang, c) in recentes:
        dx, dy = L / 2.0 * math.cos(ang), L / 2.0 * math.sin(ang)
        pygame.draw.line(tela, COR_CRUZA if c else COR_NAO, (x - dx, y - dy), (x + dx, y + dy), 2)
    pi_est = 2.0 * L * n / (ESPACO * cruzam) if cruzam else 0.0
    tela.blit(fonte.render("agulhas: %d   cruzam: %d" % (n, cruzam), True, (40, 40, 50)), (570, 30))
    tela.blit(fonte.render("π estimado = %.5f" % pi_est, True, (214, 69, 65)), (570, 52))
    tela.blit(fonte.render("π real     = %.5f" % math.pi, True, (60, 60, 70)), (570, 72))
    tela.blit(fonte.render("π ≈ 2·L·n / (d·cruzam)", True, (110, 110, 120)), (570, 96))
    gx, gy, gw, gh = 570, 150, 210, 200
    pygame.draw.rect(tela, (255, 255, 255), (gx, gy, gw, gh))
    pygame.draw.rect(tela, (120, 120, 130), (gx, gy, gw, gh), 1)
    ypi = gy + gh - (math.pi - 2.5) / 1.3 * gh
    pygame.draw.line(tela, (46, 125, 50), (gx, ypi), (gx + gw, ypi), 1)
    if len(hist) > 1:
        pts = [(gx + i * gw / max(len(hist) - 1, 1), gy + gh - max(0.0, min(1.0, (v - 2.5) / 1.3)) * gh) for i, v in enumerate(hist)]
        pygame.draw.lines(tela, (30, 110, 200), False, pts, 2)
    tela.blit(fonte.render("estimativa ao longo do tempo (verde = π)", True, (80, 80, 90)), (gx - 6, gy + gh + 8))
    tela.blit(fonte.render("espaço: pausa    R: zera", True, (110, 110, 120)), (570, 450))
    pygame.display.flip()
''')

    # ---------------------------------------------------------------- Dupla fenda
    add('dupla-fenda', 'Dupla fenda (ondas 2D)', '🌊', 'Equação da onda em uma grade: uma onda plana passa por duas fendas e produz o padrão de interferência (precisa do numpy).', '''
import math
import sys

import pygame

try:
    import numpy as np
except ImportError:
    np = None

pygame.init()
LARGURA, ALTURA = 800, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Dupla fenda")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

COMPRIMENTO_ONDA = 16    # @param 6 40 "Comprimento de onda (células)"
SEPARACAO = 44           # @param 10 120 "Separação entre as fendas (células)"
LARGURA_FENDA = 8        # @param 2 30 "Largura de cada fenda (células)"
PASSOS = 3               # @param 1 6 "Passos por quadro"
DUAS_FENDAS = 1          # @param 0 1 "Duas fendas (1) ou uma só (0)"

NX, NY, ESC = 380, 250, 2
XB = 90                  # coluna da barreira
XT = NX - 25             # coluna da tela de detecção
if np is None:
    tela.fill((250, 250, 247))
    tela.blit(fonte.render("Este programa precisa do numpy (pip install numpy).", True, (180, 40, 40)), (30, 30))
    pygame.display.flip()
    while True:
        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                pygame.quit()
                sys.exit()
        relogio.tick(10)

c2 = 0.25
u = np.zeros((NX, NY))
u_ant = np.zeros((NX, NY))
inten = np.zeros(NY)
esponja = np.ones((NX, NY))
for k in range(20):
    f = 1 - 0.04 * (20 - k) / 20.0
    esponja[NX - 1 - k, :] *= f
    esponja[:, k] *= f
    esponja[:, NY - 1 - k] *= f
    if k < 15:
        esponja[k, :] *= f
t = 0
pausa = False
parede = np.zeros((NX, NY), dtype=bool)
anterior = None


def monta_parede():
    p = np.zeros((NX, NY), dtype=bool)
    p[XB:XB + 3, :] = True
    meio = NY // 2
    if DUAS_FENDAS >= 1:
        for sinal in (-1, 1):
            c = meio + sinal * SEPARACAO // 2
            p[XB:XB + 3, max(0, c - LARGURA_FENDA // 2):c + (LARGURA_FENDA + 1) // 2] = False
    else:
        p[XB:XB + 3, meio - LARGURA_FENDA // 2:meio + (LARGURA_FENDA + 1) // 2] = False
    return p


while True:
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:          # zera o campo
                u[:] = 0
                u_ant[:] = 0
                inten[:] = 0
                t = 0
    chave = (SEPARACAO, LARGURA_FENDA, DUAS_FENDAS)
    if chave != anterior:
        anterior = chave
        parede = monta_parede()
    omega = 2 * math.pi * math.sqrt(c2) / max(COMPRIMENTO_ONDA, 2)
    if not pausa:
        for _ in range(int(PASSOS)):
            lap = np.zeros_like(u)
            lap[1:-1, 1:-1] = u[2:, 1:-1] + u[:-2, 1:-1] + u[1:-1, 2:] + u[1:-1, :-2] - 4 * u[1:-1, 1:-1]
            novo = 2 * u - u_ant + c2 * lap
            novo[8, :] = math.sin(omega * t) * 1.0
            novo[parede] = 0.0
            novo *= esponja
            u_ant, u = u, novo
            t += 1
            if t > 300:
                inten = 0.995 * inten + u[XT, :] ** 2
    v = np.clip(u * 0.9, -1, 1)
    rgb = np.zeros((NX, NY, 3), dtype=np.uint8)
    pos = np.clip(v, 0, 1)
    neg = np.clip(-v, 0, 1)
    rgb[..., 0] = (255 - 200 * neg).astype(np.uint8)
    rgb[..., 1] = (255 - 200 * pos - 200 * neg).astype(np.uint8)
    rgb[..., 2] = (255 - 200 * pos).astype(np.uint8)
    rgb[parede] = (40, 40, 50)
    sup = pygame.surfarray.make_surface(rgb)
    sup = pygame.transform.scale(sup, (NX * ESC, NY * ESC))
    tela.fill((250, 250, 247))
    tela.blit(sup, (10, 10))
    pygame.draw.line(tela, (30, 30, 40), (10 + XT * ESC, 10), (10 + XT * ESC, 10 + NY * ESC), 1)
    gx = 10 + NX * ESC + 14
    pygame.draw.rect(tela, (255, 255, 255), (gx, 10, 760 - gx + 30, NY * ESC))
    m = inten.max() if inten.max() > 0 else 1.0
    pts = [(gx + 4 + (inten[j] / m) * (760 - gx + 20), 10 + j * ESC) for j in range(NY)]
    if len(pts) > 1:
        pygame.draw.lines(tela, (214, 69, 65), False, pts, 2)
    tela.blit(fonte.render("intensidade na tela", True, (60, 60, 70)), (gx, 10 + NY * ESC + 6))
    tela.blit(fonte.render("espaçamento das franjas ≈ λ·L / d     espaço: pausa     R: zera     mude λ, d e a largura nos controles", True, (110, 110, 120)), (10, 10 + NY * ESC + 28))
    pygame.display.flip()
    relogio.tick(40)
''')

    # ---------------------------------------------------------------- Difusão de calor
    add('calor', 'Difusão de calor em uma placa', '🔥', 'Equação do calor em 2D: clique para aquecer (botão direito esfria), veja o calor se espalhar.', '''
import sys

import pygame

try:
    import numpy as np
except ImportError:
    np = None

pygame.init()
LARGURA, ALTURA = 800, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Difusão de calor")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

DIFUSIVIDADE = 0.2       # @param 0.01 0.24 "Difusividade (α·dt/dx²)"
RAIO_PINCEL = 6          # @param 2 20 "Raio do pincel"
PASSOS = 4               # @param 1 12 "Passos por quadro"
ISOLADA = 0              # @param 0 1 "Bordas isoladas (1) ou frias (0)"

NX, NY, ESC = 160, 100, 5
if np is None:
    tela.fill((250, 250, 247))
    tela.blit(fonte.render("Este programa precisa do numpy (pip install numpy).", True, (180, 40, 40)), (30, 30))
    pygame.display.flip()
    while True:
        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                pygame.quit()
                sys.exit()
        relogio.tick(10)

T = np.zeros((NX, NY))
T[60:100, 35:65] = 1.0
pausa = False
yy, xx = np.meshgrid(np.arange(NY), np.arange(NX))


def paleta(v):
    v = np.clip(v, 0, 1)
    r = np.clip(3 * v, 0, 1)
    g = np.clip(3 * v - 1, 0, 1)
    b = np.clip(3 * v - 2, 0, 1)
    return (np.stack([r, g, b], axis=-1) * 255).astype(np.uint8)


while True:
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:          # esfria tudo
                T[:] = 0
    mx, my = pygame.mouse.get_pos()
    botoes = pygame.mouse.get_pressed()
    if (botoes[0] or botoes[2]) and 0 <= mx < NX * ESC and 0 <= my < NY * ESC:
        cx, cy = mx // ESC, my // ESC
        mascara = (xx - cx) ** 2 + (yy - cy) ** 2 <= RAIO_PINCEL ** 2
        T[mascara] = 1.0 if botoes[0] else 0.0
    if not pausa:
        for _ in range(int(PASSOS)):
            lap = np.zeros_like(T)
            lap[1:-1, 1:-1] = T[2:, 1:-1] + T[:-2, 1:-1] + T[1:-1, 2:] + T[1:-1, :-2] - 4 * T[1:-1, 1:-1]
            T += DIFUSIVIDADE * lap
            if ISOLADA >= 1:
                T[0, :] = T[1, :]
                T[-1, :] = T[-2, :]
                T[:, 0] = T[:, 1]
                T[:, -1] = T[:, -2]
            else:
                T[0, :] = T[-1, :] = 0.0
                T[:, 0] = T[:, -1] = 0.0
    sup = pygame.surfarray.make_surface(paleta(T))
    sup = pygame.transform.scale(sup, (NX * ESC, NY * ESC))
    tela.fill((250, 250, 247))
    tela.blit(sup, (0, 0))
    tela.blit(fonte.render("energia total = %.1f    máximo = %.2f    clique: aquece   botão direito: esfria   espaço: pausa   R: esfria tudo" % (T.sum(), T.max()), True, (40, 40, 50)), (10, NY * ESC + 10))
    tela.blit(fonte.render("Bordas frias: o calor escapa (energia cai).  Bordas isoladas: a energia total se conserva.", True, (110, 110, 120)), (10, NY * ESC + 30))
    pygame.display.flip()
    relogio.tick(40)
''')

    # ---------------------------------------------------------------- Mandelbrot e Julia
    add('mandelbrot', 'Mandelbrot e Julia (zoom)', '🌀', 'Fractais no plano complexo: clique para aproximar, botão direito afasta, J mostra o conjunto de Julia do ponto sob o mouse (precisa do numpy).', '''
import math
import sys

import pygame

try:
    import numpy as np
except ImportError:
    np = None

pygame.init()
LARGURA, ALTURA = 800, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Mandelbrot e Julia")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

ITERACOES = 120          # @param 30 600 "Iterações máximas"
FATOR_ZOOM = 2.5         # @param 1.5 6 "Fator de zoom por clique"

W, H = 400, 260
if np is None:
    tela.fill((250, 250, 247))
    tela.blit(fonte.render("Este programa precisa do numpy (pip install numpy).", True, (180, 40, 40)), (30, 30))
    pygame.display.flip()
    while True:
        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                pygame.quit()
                sys.exit()
        relogio.tick(10)

centro = [-0.6, 0.0]
largura_plano = 3.4
modo_julia = False
c_julia = (-0.8, 0.156)
cache = {}


def calcula(cx, cy, larg, itmax, julia, c):
    alt = larg * H / W
    re = np.linspace(cx - larg / 2, cx + larg / 2, W)
    im = np.linspace(cy - alt / 2, cy + alt / 2, H)
    Z = re[None, :] + 1j * im[:, None]
    C = (c[0] + 1j * c[1]) if julia else Z.copy()
    Zn = Z.copy()
    cont = np.zeros(Z.shape)
    vivo = np.ones(Z.shape, dtype=bool)
    for k in range(int(itmax)):
        Zn[vivo] = Zn[vivo] ** 2 + (C if julia else C[vivo])
        saiu = vivo & (np.abs(Zn) > 4)
        if saiu.any():
            cont[saiu] = k + 1 - np.log(np.log(np.abs(Zn[saiu])) / math.log(4)) / math.log(2)
        vivo &= ~saiu
        if not vivo.any():
            break
    cont[vivo] = 0
    return cont


def colore(cont, itmax):
    v = cont / max(itmax * 0.35, 1.0)
    rgb = np.zeros(cont.shape + (3,), dtype=np.uint8)
    rgb[..., 0] = (127 + 127 * np.sin(6.28 * v + 0.0)).astype(np.uint8)
    rgb[..., 1] = (127 + 127 * np.sin(6.28 * v + 2.1)).astype(np.uint8)
    rgb[..., 2] = (127 + 127 * np.sin(6.28 * v + 4.2)).astype(np.uint8)
    rgb[cont == 0] = (8, 8, 20)
    return np.transpose(rgb, (1, 0, 2))


def para_plano(px, py):
    alt = largura_plano * H / W
    return centro[0] + (px / (W * 2) - 0.5) * largura_plano, centro[1] + (py / (H * 2) - 0.5) * alt


superficie = None
chave_ant = None
while True:
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_j:          # alterna Mandelbrot / Julia
                modo_julia = not modo_julia
            if e.key == pygame.K_r:          # volta à vista inicial
                centro = [-0.6, 0.0]
                largura_plano = 3.4
        if e.type == pygame.MOUSEBUTTONDOWN and e.pos[1] < H * 2:
            cx, cy = para_plano(*e.pos)
            if e.button == 1:
                centro = [cx, cy]
                largura_plano /= FATOR_ZOOM
            elif e.button == 3:
                centro = [cx, cy]
                largura_plano *= FATOR_ZOOM
    mx, my = pygame.mouse.get_pos()
    if modo_julia and 0 <= mx < W * 2 and 0 <= my < H * 2:
        c_julia = para_plano(mx, my) if not (centro == [-0.6, 0.0] and largura_plano == 3.4) else (-0.8 + (mx / (W * 2) - 0.5) * 1.6, (my / (H * 2) - 0.5) * 1.2)
    chave = (round(centro[0], 12), round(centro[1], 12), largura_plano, int(ITERACOES), modo_julia, round(c_julia[0], 3), round(c_julia[1], 3))
    if chave != chave_ant:
        chave_ant = chave
        if modo_julia:
            cont = calcula(0.0, 0.0, 3.0, ITERACOES, True, c_julia)
        else:
            cont = calcula(centro[0], centro[1], largura_plano, ITERACOES, False, (0, 0))
        superficie = pygame.transform.scale(pygame.surfarray.make_surface(colore(cont, ITERACOES)), (W * 2, H * 2))
    tela.fill((250, 250, 247))
    tela.blit(superficie, (0, 0))
    if modo_julia:
        txt = "Julia: c = %.3f %+.3fi  (mova o mouse para mudar c)    J: voltar ao Mandelbrot" % (c_julia[0], c_julia[1])
    else:
        txt = "Mandelbrot: centro = %.8f %+.8fi    largura = %.3e    (zoom %.0f×)" % (centro[0], centro[1], largura_plano, 3.4 / largura_plano)
    tela.blit(fonte.render(txt, True, (40, 40, 50)), (10, H * 2 + 12))
    tela.blit(fonte.render("clique: aproxima   botão direito: afasta   J: Julia do ponto sob o mouse   R: vista inicial", True, (110, 110, 120)), (10, H * 2 + 32))
    pygame.display.flip()
    relogio.tick(30)
''')

    # ---------------------------------------------------------------- Newton
    add('newton', 'Fractal de Newton (bacias de atração)', '🎨', 'O método de Newton para zⁿ − 1 = 0 no plano complexo: cada cor é uma raiz (precisa do numpy).', '''
import math
import sys

import pygame

try:
    import numpy as np
except ImportError:
    np = None

pygame.init()
LARGURA, ALTURA = 800, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Fractal de Newton")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

GRAU = 3                 # @param 2 8 "Grau n (raízes de zⁿ − 1)"
ITERACOES = 30           # @param 5 100 "Iterações"
FATOR_ZOOM = 2.5         # @param 1.5 6 "Fator de zoom por clique"

W, H = 400, 260
if np is None:
    tela.fill((250, 250, 247))
    tela.blit(fonte.render("Este programa precisa do numpy (pip install numpy).", True, (180, 40, 40)), (30, 30))
    pygame.display.flip()
    while True:
        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                pygame.quit()
                sys.exit()
        relogio.tick(10)

centro = [0.0, 0.0]
largura_plano = 3.2
CORES = [(214, 69, 65), (30, 110, 200), (46, 160, 90), (240, 170, 40), (140, 70, 180), (30, 170, 180), (200, 80, 150), (90, 90, 90)]
chave_ant = None
superficie = None


def calcula(n, itmax, cx, cy, larg):
    alt = larg * H / W
    re = np.linspace(cx - larg / 2, cx + larg / 2, W)
    im = np.linspace(cy - alt / 2, cy + alt / 2, H)
    Z = re[None, :] + 1j * im[:, None]
    passos = np.zeros(Z.shape)
    ativo = np.ones(Z.shape, dtype=bool)
    raizes = np.exp(2j * np.pi * np.arange(n) / n)
    for k in range(int(itmax)):
        Za = Z[ativo]
        Z[ativo] = Za - (Za ** n - 1) / (n * Za ** (n - 1) + 1e-30)
        perto = np.min(np.abs(Z[..., None] - raizes[None, None, :]), axis=-1) < 1e-4
        novo = ativo & perto
        passos[novo] = k
        ativo &= ~perto
        if not ativo.any():
            break
    passos[ativo] = itmax
    idx = np.argmin(np.abs(Z[..., None] - raizes[None, None, :]), axis=-1)
    rgb = np.zeros(Z.shape + (3,), dtype=np.uint8)
    for r in range(n):
        base = np.array(CORES[r % len(CORES)], dtype=float)
        brilho = np.clip(1.15 - passos / max(itmax * 0.6, 1.0), 0.25, 1.0)
        mascara = idx == r
        rgb[mascara] = (base[None, :] * brilho[mascara][:, None]).astype(np.uint8)
    return np.transpose(rgb, (1, 0, 2))


while True:
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN and e.key == pygame.K_r:          # vista inicial
            centro = [0.0, 0.0]
            largura_plano = 3.2
        if e.type == pygame.MOUSEBUTTONDOWN and e.pos[1] < H * 2:
            alt = largura_plano * H / W
            cx = centro[0] + (e.pos[0] / (W * 2) - 0.5) * largura_plano
            cy = centro[1] + (e.pos[1] / (H * 2) - 0.5) * alt
            centro = [cx, cy]
            largura_plano = largura_plano / FATOR_ZOOM if e.button == 1 else largura_plano * FATOR_ZOOM
    chave = (int(GRAU), int(ITERACOES), round(centro[0], 12), round(centro[1], 12), largura_plano)
    if chave != chave_ant:
        chave_ant = chave
        superficie = pygame.transform.scale(pygame.surfarray.make_surface(calcula(int(GRAU), int(ITERACOES), centro[0], centro[1], largura_plano)), (W * 2, H * 2))
    tela.fill((250, 250, 247))
    tela.blit(superficie, (0, 0))
    tela.blit(fonte.render("z → z − (zⁿ − 1)/(n·zⁿ⁻¹), n = %d    centro = %.6f %+.6fi    zoom %.0f×" % (GRAU, centro[0], centro[1], 3.2 / largura_plano), True, (40, 40, 50)), (10, H * 2 + 12))
    tela.blit(fonte.render("cada cor = uma raiz; o brilho mostra quantas iterações foram necessárias.   clique: aproxima   botão direito: afasta   R: vista inicial", True, (110, 110, 120)), (10, H * 2 + 32))
    pygame.display.flip()
    relogio.tick(30)
''')

    # ---------------------------------------------------------------- Reação química por colisões
    add('reacao', 'Reação química por colisões (2A ⇌ B)', '⚗️', 'Partículas A colidem e viram B se tiverem energia suficiente (energia de ativação); B se desfaz. Veja o equilíbrio e o efeito da temperatura.', '''
import math
import random
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 800, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Reação química: 2A ⇌ B")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

N_INICIAL = 120          # @param 20 250 "Moléculas A no início"
TEMPERATURA = 300.0      # @param 100 900 "Temperatura (K)"
ENERGIA_ATIVACAO = 1.0   # @param 0.2 8 "Energia de ativação (em unidades de kT a 300 K)"
TAXA_REVERSA = 0.5       # @param 0 3 "Taxa de B → 2A (1/s)"
COR_A = (30, 110, 200)   # @cor "Cor de A"
COR_B = (214, 69, 65)    # @cor "Cor de B"

CX0, CY0, CX1, CY1 = 20, 20, 520, 330
RA, RB = 6, 8
SIGMA0 = 60.0
random.seed(8)
part = []
historico = []
t_global = 0.0
T_ant = TEMPERATURA
pausa = False


def reinicia():
    global part, historico, t_global, T_ant
    s = SIGMA0 * math.sqrt(TEMPERATURA / 300.0)
    part = [['A', random.uniform(CX0 + 10, CX1 - 10), random.uniform(CY0 + 10, CY1 - 10), random.gauss(0, s), random.gauss(0, s)] for _ in range(int(N_INICIAL))]
    historico = []
    t_global = 0.0
    T_ant = TEMPERATURA


reinicia()
N_ant = N_INICIAL
acum_h = 0.0

while True:
    dt = min(relogio.tick(60) / 1000.0, 0.03)
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:          # recomeça
                reinicia()
    if int(N_INICIAL) != int(N_ant):
        N_ant = N_INICIAL
        reinicia()
    if abs(TEMPERATURA - T_ant) > 1e-6:
        f = math.sqrt(TEMPERATURA / T_ant)
        for p in part:
            p[3] *= f
            p[4] *= f
        T_ant = TEMPERATURA
    s0 = SIGMA0 * math.sqrt(TEMPERATURA / 300.0)
    if not pausa:
        passos = 2
        h = dt / passos
        for _ in range(passos):
            t_global += h
            for p in part:
                r = RA if p[0] == 'A' else RB
                p[1] += p[3] * h
                p[2] += p[4] * h
                if p[1] < CX0 + r:
                    p[1] = CX0 + r
                    p[3] = abs(p[3])
                if p[1] > CX1 - r:
                    p[1] = CX1 - r
                    p[3] = -abs(p[3])
                if p[2] < CY0 + r:
                    p[2] = CY0 + r
                    p[4] = abs(p[4])
                if p[2] > CY1 - r:
                    p[2] = CY1 - r
                    p[4] = -abs(p[4])
            # B se desfaz em 2 A
            novas = []
            for p in list(part):
                if p[0] == 'B' and random.random() < TAXA_REVERSA * h:
                    ang = random.uniform(0, 2 * math.pi)
                    vx, vy = math.cos(ang) * s0, math.sin(ang) * s0
                    part.remove(p)
                    novas.append(['A', p[1] - 4 * math.cos(ang), p[2] - 4 * math.sin(ang), p[3] - vx * 0.0 - vx, p[4] - vy])
                    novas.append(['A', p[1] + 4 * math.cos(ang), p[2] + 4 * math.sin(ang), p[3] + vx, p[4] + vy])
            part.extend(novas)
            # colisões
            n = len(part)
            remover = set()
            criar = []
            celula = 20
            grade = {}
            for i, p in enumerate(part):
                grade.setdefault((int(p[1] // celula), int(p[2] // celula)), []).append(i)
            for (cx, cy), lista in grade.items():
                for dx in (-1, 0, 1):
                    for dy in (-1, 0, 1):
                        outra = grade.get((cx + dx, cy + dy))
                        if not outra:
                            continue
                        for i in lista:
                            for j in outra:
                                if j <= i or i in remover or j in remover:
                                    continue
                                a, b = part[i], part[j]
                                ra = RA if a[0] == 'A' else RB
                                rb = RA if b[0] == 'A' else RB
                                nx, ny = b[1] - a[1], b[2] - a[2]
                                d2 = nx * nx + ny * ny
                                lim = (ra + rb) ** 2
                                if 0 < d2 < lim:
                                    d = math.sqrt(d2)
                                    nx, ny = nx / d, ny / d
                                    vn = (a[3] - b[3]) * nx + (a[4] - b[4]) * ny
                                    if vn <= 0:
                                        continue
                                    ec = 0.25 * ((a[3] - b[3]) ** 2 + (a[4] - b[4]) ** 2) / (SIGMA0 * SIGMA0)          # energia relativa em unidades de kT(300 K)
                                    if a[0] == 'A' and b[0] == 'A' and ec >= ENERGIA_ATIVACAO:
                                        remover.add(i)
                                        remover.add(j)
                                        criar.append(['B', (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, (a[3] + b[3]) / 2, (a[4] + b[4]) / 2])
                                    else:
                                        a[3] -= vn * nx
                                        a[4] -= vn * ny
                                        b[3] += vn * nx
                                        b[4] += vn * ny
                                        sobra = ((ra + rb) - d) / 2
                                        a[1] -= nx * sobra
                                        a[2] -= ny * sobra
                                        b[1] += nx * sobra
                                        b[2] += ny * sobra
            if remover:
                part = [p for k, p in enumerate(part) if k not in remover] + criar
        acum_h += dt
        if acum_h > 0.12:
            acum_h = 0
            nA = sum(1 for p in part if p[0] == 'A')
            historico.append((nA, len(part) - nA))
            historico = historico[-260:]
    tela.fill((250, 250, 247))
    pygame.draw.rect(tela, (235, 238, 245), (CX0, CY0, CX1 - CX0, CY1 - CY0))
    pygame.draw.rect(tela, (60, 60, 70), (CX0, CY0, CX1 - CX0, CY1 - CY0), 2)
    for p in part:
        if p[0] == 'A':
            pygame.draw.circle(tela, COR_A, (int(p[1]), int(p[2])), RA)
        else:
            pygame.draw.circle(tela, COR_B, (int(p[1]), int(p[2])), RB)
    nA = sum(1 for p in part if p[0] == 'A')
    nB = len(part) - nA
    tela.blit(fonte.render("A = %d    B = %d    (átomos conservados: A + 2B = %d)" % (nA, nB, nA + 2 * nB), True, (40, 40, 50)), (20, CY1 + 10))
    if nA > 0:
        area = (CX1 - CX0) * (CY1 - CY0) / 10000.0
        tela.blit(fonte.render("K ≈ [B]/[A]² = %.3f    (mais calor → mais colisões acima da ativação, mas B também se desfaz)" % ((nB / area) / ((nA / area) ** 2)), True, (60, 60, 70)), (20, CY1 + 30))
    tela.blit(fonte.render("espaço: pausa   R: recomeça   mude T, Ea e a taxa reversa nos controles", True, (110, 110, 120)), (20, CY1 + 50))
    gx, gy, gw, gh = 540, 20, 240, 310
    pygame.draw.rect(tela, (255, 255, 255), (gx, gy, gw, gh))
    pygame.draw.rect(tela, (120, 120, 130), (gx, gy, gw, gh), 1)
    total = max(int(N_INICIAL), 1)
    for serie, cor in ((0, COR_A), (1, COR_B)):
        if len(historico) > 1:
            esc = 1.0 if serie == 0 else 2.0
            pts = [(gx + i * gw / 260.0, gy + gh - min(1.0, h_[serie] * esc / total) * gh) for i, h_ in enumerate(historico)]
            pygame.draw.lines(tela, cor, False, pts, 2)
    tela.blit(fonte.render("fração de átomos em A (azul) e em B (vermelho)", True, (80, 80, 90)), (gx - 4, gy + gh + 8))
    pygame.display.flip()
''')

    # ---------------------------------------------------------------- Controle PID de nível
    add('pid', 'Controle PID de um tanque', '🎛️', 'Um tanque com saída por orifício: o controlador PID abre a entrada para manter o nível no valor desejado. Teclas D/F aplicam perturbações.', '''
import math
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 800, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Controle PID de nível")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

KP = 3.0                 # @param 0 20 "Ganho proporcional Kp"
KI = 1.0                 # @param 0 10 "Ganho integral Ki"
KD = 0.5                 # @param 0 10 "Ganho derivativo Kd"
ALVO = 60.0              # @param 5 95 "Nível desejado (%)"
ENTRADA_MAX = 40.0       # @param 10 100 "Vazão máxima de entrada"
ATIVO = 1                # @param 0 1 "Controlador ligado (1) ou desligado (0)"

h = 20.0                 # nível (%)
integral = 0.0
erro_ant = 0.0
extra_saida = 0.0
u = 0.0
hist_h = []
hist_u = []
hist_a = []
pausa = False
t = 0.0

while True:
    dt = min(relogio.tick(60) / 1000.0, 0.05)
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_d:          # abre um ralo extra (perturbação)
                extra_saida = 6.0 if extra_saida == 0 else 0.0
            if e.key == pygame.K_f:          # joga água no tanque (pulso)
                h = min(100.0, h + 20.0)
            if e.key == pygame.K_r:          # recomeça
                h, integral, erro_ant, extra_saida, hist_h, hist_u, hist_a, t = 20.0, 0.0, 0.0, 0.0, [], [], [], 0.0
    if not pausa:
        for _ in range(3):
            d = dt / 3
            erro = ALVO - h
            if ATIVO >= 1:
                integral += erro * d
                integral = max(-100.0 / max(KI, 1e-6), min(100.0 / max(KI, 1e-6), integral))
                deriv = (erro - erro_ant) / max(d, 1e-6)
                u_cru = KP * erro + KI * integral + KD * deriv
                u = max(0.0, min(ENTRADA_MAX, u_cru))
                if u != u_cru and KI > 0:            # anti-windup: não acumula integral saturado
                    integral -= erro * d
            else:
                u = 0.0
            erro_ant = erro
            saida = 4.2 * math.sqrt(max(h, 0.0)) + extra_saida
            h += (u - saida) * d * 1.6
            h = max(0.0, min(100.0, h))
            t += d
        hist_h.append(h)
        hist_u.append(u)
        hist_a.append(ALVO)
        for lst in (hist_h, hist_u, hist_a):
            del lst[:-420]
    tela.fill((250, 250, 247))
    # tanque
    tx, ty, tw, th = 40, 40, 150, 300
    pygame.draw.rect(tela, (225, 230, 240), (tx, ty, tw, th))
    alt = int(th * h / 100.0)
    pygame.draw.rect(tela, (90, 150, 220), (tx, ty + th - alt, tw, alt))
    pygame.draw.rect(tela, (50, 50, 60), (tx, ty, tw, th), 3)
    yalvo = ty + th - int(th * ALVO / 100.0)
    pygame.draw.line(tela, (46, 125, 50), (tx - 10, yalvo), (tx + tw + 10, yalvo), 2)
    pygame.draw.rect(tela, (90, 150, 220), (tx + tw // 2 - 8, ty - 30, 16, 30 * min(1.0, u / max(ENTRADA_MAX, 1e-6)) + 2))
    tela.blit(fonte.render("entrada %.0f" % u, True, (50, 50, 60)), (tx + tw // 2 + 14, ty - 28))
    tela.blit(fonte.render("nível %.1f%%   alvo %.0f%%" % (h, ALVO), True, (40, 40, 50)), (tx, ty + th + 12))
    if extra_saida > 0:
        tela.blit(fonte.render("ralo extra aberto", True, (214, 69, 65)), (tx, ty + th + 32))
    # gráficos
    gx, gy, gw, gh = 250, 40, 520, 190
    pygame.draw.rect(tela, (255, 255, 255), (gx, gy, gw, gh))
    pygame.draw.rect(tela, (120, 120, 130), (gx, gy, gw, gh), 1)

    def curva(lst, vmax, cor, larg=2):
        if len(lst) > 1:
            pts = [(gx + i * gw / 420.0, gy + gh - min(1.0, max(0.0, v / vmax)) * gh) for i, v in enumerate(lst)]
            pygame.draw.lines(tela, cor, False, pts, larg)
    curva(hist_a, 100.0, (46, 125, 50), 1)
    curva(hist_h, 100.0, (30, 110, 200))
    tela.blit(fonte.render("nível (azul) × alvo (verde)", True, (80, 80, 90)), (gx, gy - 18))
    gy2 = 270
    pygame.draw.rect(tela, (255, 255, 255), (gx, gy2, gw, 100))
    pygame.draw.rect(tela, (120, 120, 130), (gx, gy2, gw, 100), 1)
    if len(hist_u) > 1:
        pts = [(gx + i * gw / 420.0, gy2 + 100 - min(1.0, max(0.0, v / max(ENTRADA_MAX, 1e-6))) * 100) for i, v in enumerate(hist_u)]
        pygame.draw.lines(tela, (214, 69, 65), False, pts, 2)
    tela.blit(fonte.render("sinal de controle (vazão de entrada)", True, (80, 80, 90)), (gx, gy2 - 18))
    tela.blit(fonte.render("D: liga/desliga um ralo extra (perturbação)   F: despeja água   espaço: pausa   R: recomeça", True, (110, 110, 120)), (40, 450))
    tela.blit(fonte.render("Kp rápido mas deixa erro  ·  Ki zera o erro, mas pode oscilar  ·  Kd amortece", True, (110, 110, 120)), (40, 470))
    pygame.display.flip()
''')

    # ---------------------------------------------------------------- Circuito RLC
    add('rlc', 'Circuito RLC (osciloscópio, fasores e ressonância)', '🔌', 'Circuito RLC em série com fonte CC, senoidal ou quadrada: tensões no tempo, diagrama de fasores e curva de ressonância.', '''
import math
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 820, 560
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Circuito RLC em série")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

R_OHM = 20.0         # @param 1 200 "Resistência R (Ω)"
L_MH = 100.0         # @param 10 500 "Indutância L (mH)"
C_UF = 100.0         # @param 10 500 "Capacitância C (µF)"
FREQ = 50.0          # @param 5 200 "Frequência da fonte (Hz)"
FONTE = 1            # @param 0 2 "Fonte (0 degrau CC, 1 senoidal, 2 quadrada)"
AMP = 10.0           # @param 1 20 "Amplitude V0 (V)"
COR_V = (60, 60, 70)       # @cor "Cor da fonte"
COR_I = (46, 125, 50)      # @cor "Cor da corrente"
COR_VC = (30, 110, 200)    # @cor "Cor da tensão no capacitor"

t = 0.0
q = 0.0
i = 0.0
janela = 0.12
amostras = []
pausa = False
DT = 5e-5


def fonte_v(tt):
    if FONTE == 0:
        return AMP
    if FONTE == 1:
        return AMP * math.sin(2 * math.pi * FREQ * tt)
    return AMP if math.sin(2 * math.pi * FREQ * tt) >= 0 else -AMP


def deriv(tt, qq, ii):
    L = L_MH * 1e-3
    C = C_UF * 1e-6
    return ii, (fonte_v(tt) - R_OHM * ii - qq / C) / L


while True:
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:          # descarrega o capacitor e recomeça
                t, q, i = 0.0, 0.0, 0.0
                amostras.clear()
    relogio.tick(60)
    if not pausa:
        for k in range(60):
            a1, b1 = deriv(t, q, i)
            a2, b2 = deriv(t + DT / 2, q + a1 * DT / 2, i + b1 * DT / 2)
            a3, b3 = deriv(t + DT / 2, q + a2 * DT / 2, i + b2 * DT / 2)
            a4, b4 = deriv(t + DT, q + a3 * DT, i + b3 * DT)
            q += (a1 + 2 * a2 + 2 * a3 + a4) * DT / 6
            i += (b1 + 2 * b2 + 2 * b3 + b4) * DT / 6
            t += DT
            if k % 6 == 0:
                amostras.append((t, fonte_v(t), i, q / (C_UF * 1e-6)))
        while amostras and amostras[0][0] < t - janela:
            amostras.pop(0)
    L = L_MH * 1e-3
    C = C_UF * 1e-6
    w0 = 1.0 / math.sqrt(L * C)
    f0 = w0 / (2 * math.pi)
    Q = w0 * L / R_OHM
    tela.fill((250, 250, 247))
    # ---- osciloscópio
    ox, oy, ow, oh = 20, 30, 520, 260
    pygame.draw.rect(tela, (255, 255, 255), (ox, oy, ow, oh))
    pygame.draw.rect(tela, (120, 120, 130), (ox, oy, ow, oh), 1)
    pygame.draw.line(tela, (200, 200, 205), (ox, oy + oh // 2), (ox + ow, oy + oh // 2), 1)
    vmax = max(AMP * 1.2, max([abs(a[3]) for a in amostras] or [1.0]) * 1.1)
    imax = max(max([abs(a[2]) for a in amostras] or [0.01]) * 1.15, 1e-3)

    def curva(idx, escala, cor, larg=2):
        pts = [(ox + (a[0] - (t - janela)) / janela * ow, oy + oh / 2 - a[idx] / escala * (oh / 2 - 6)) for a in amostras]
        if len(pts) > 1:
            pygame.draw.lines(tela, cor, False, pts, larg)
    curva(1, vmax, COR_V, 2)
    curva(3, vmax, COR_VC, 2)
    curva(2, imax, COR_I, 2)
    tela.blit(fonte.render("fonte (cinza), tensão no capacitor (azul) e corrente (verde, escala própria: pico %.2f A)" % imax, True, (60, 60, 70)), (ox, oy - 20))
    # ---- fasores (regime permanente senoidal)
    w = 2 * math.pi * FREQ
    XL, XC = w * L, 1.0 / (w * C)
    Z = math.hypot(R_OHM, XL - XC)
    Ipk = AMP / Z
    fi = math.atan2(XL - XC, R_OHM)
    fx, fy, fr = 640, 160, 100
    pygame.draw.rect(tela, (255, 255, 255), (560, 30, 240, 260))
    pygame.draw.rect(tela, (120, 120, 130), (560, 30, 240, 260), 1)
    esc = fr / max(AMP, Ipk * max(R_OHM, XL, XC)) * 0.9
    vr, vl, vc = Ipk * R_OHM * esc, Ipk * XL * esc, Ipk * XC * esc

    def seta(x0, y0, x1, y1, cor):
        pygame.draw.line(tela, cor, (x0, y0), (x1, y1), 3)
        pygame.draw.circle(tela, cor, (int(x1), int(y1)), 4)
    seta(fx - 40, fy + 40, fx - 40 + vr, fy + 40, (46, 125, 50))
    seta(fx - 40 + vr, fy + 40, fx - 40 + vr, fy + 40 - vl, (214, 69, 65))
    seta(fx - 40 + vr, fy + 40 - vl, fx - 40 + vr, fy + 40 - vl + vc, (30, 110, 200))
    seta(fx - 40, fy + 40, fx - 40 + vr, fy + 40 - (vl - vc), (60, 60, 70))
    tela.blit(fonte.render("fasores: R verde · L verm. · C azul", True, (60, 60, 70)), (562, 36))
    tela.blit(fonte.render("ângulo φ = %.0f° (%s)" % (math.degrees(fi), "indutivo" if fi > 0 else "capacitivo"), True, (60, 60, 70)), (570, 250))
    # ---- ressonância
    rx, ry, rw, rh = 20, 330, 520, 200
    pygame.draw.rect(tela, (255, 255, 255), (rx, ry, rw, rh))
    pygame.draw.rect(tela, (120, 120, 130), (rx, ry, rw, rh), 1)
    pts = []
    pico = AMP / R_OHM
    for k in range(0, 261):
        f = 5 + (200 - 5) * k / 260.0
        ww = 2 * math.pi * f
        Zk = math.hypot(R_OHM, ww * L - 1.0 / (ww * C))
        pts.append((rx + rw * k / 260.0, ry + rh - 10 - AMP / Zk / pico * (rh - 30)))
    pygame.draw.lines(tela, (214, 69, 65), False, pts, 2)
    xf = rx + rw * (FREQ - 5) / 195.0
    pygame.draw.line(tela, (60, 60, 70), (xf, ry), (xf, ry + rh), 1)
    xr = rx + rw * (f0 - 5) / 195.0
    if 5 <= f0 <= 200:
        pygame.draw.line(tela, (46, 125, 50), (xr, ry), (xr, ry + rh), 1)
    tela.blit(fonte.render("corrente de pico × frequência (verde: ressonância f₀; preto: sua frequência)", True, (60, 60, 70)), (rx, ry - 18))
    info = ["f₀ = 1/(2π√LC) = %.1f Hz" % f0, "Q = ω₀L/R = %.2f" % Q, "|Z| = %.1f Ω" % Z, "I pico = %.3f A" % Ipk, "XL = %.1f Ω   XC = %.1f Ω" % (XL, XC)]
    for k, s in enumerate(info):
        tela.blit(fonte.render(s, True, (40, 40, 50)), (570, 330 + k * 22))
    tela.blit(fonte.render("espaço: pausa   R: descarrega", True, (110, 110, 120)), (570, 500))
    pygame.display.flip()
''')

    # ---------------------------------------------------------------- Treliça
    add('trelica', 'Treliça plana (esforços nas barras)', '🌉', 'Ponte em treliça (Warren ou Pratt): clique em um nó inferior para aplicar a carga e veja tração (azul) e compressão (vermelho) em cada barra (precisa do numpy).', '''
import math
import sys

import pygame

try:
    import numpy as np
except ImportError:
    np = None

pygame.init()
LARGURA, ALTURA = 840, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Treliça plana")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)

TIPO = 0             # @param 0 1 "Tipo (0 Warren, 1 Pratt)"
PAINEIS = 6          # @param 3 10 "Número de painéis"
ALTURA_M = 2.5       # @param 1 5 "Altura (m)"
CARGA = 20.0         # @param 1 100 "Carga vertical P (kN)"
AMPLIA = 60.0        # @param 1 300 "Ampliação da deformação"
AREA_REL = 1.0       # @param 0.3 3 "Rigidez relativa das barras"

if np is None:
    tela.fill((250, 250, 247))
    tela.blit(fonte.render("Este programa precisa do numpy (pip install numpy).", True, (180, 40, 40)), (30, 30))
    pygame.display.flip()
    while True:
        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                pygame.quit()
                sys.exit()
        relogio.tick(10)

VAO = 12.0
EA = 2.0e5
no_carga = None
cache = None
chave_ant = None
VAO_NO = 0


def monta(tipo, n, h):
    d = VAO / n
    nos = [(i * d, 0.0) for i in range(n + 1)]
    barras = [(i, i + 1) for i in range(n)]
    if tipo == 0:                                   # Warren: nós superiores no meio dos painéis
        sup0 = len(nos)
        nos += [((i + 0.5) * d, h) for i in range(n)]
        barras += [(sup0 + i, sup0 + i + 1) for i in range(n - 1)]
        for i in range(n):
            barras += [(i, sup0 + i), (sup0 + i, i + 1)]
    else:                                           # Pratt: montantes e diagonais que descem para o centro
        sup0 = len(nos)
        nos += [(i * d, h) for i in range(n + 1)]
        barras += [(sup0 + i, sup0 + i + 1) for i in range(n)]
        for i in range(n + 1):
            barras.append((i, sup0 + i))
        for i in range(n):
            if i < n / 2.0:
                barras.append((sup0 + i, i + 1))
            else:
                barras.append((i, sup0 + i + 1))
    return nos, barras


def resolve(nos, barras, carga_no, P):
    n = len(nos)
    K = np.zeros((2 * n, 2 * n))
    info = []
    for (a, b) in barras:
        dx, dy = nos[b][0] - nos[a][0], nos[b][1] - nos[a][1]
        Lb = math.hypot(dx, dy)
        c, s = dx / Lb, dy / Lb
        k = EA * AREA_REL / Lb
        m = np.array([[c * c, c * s, -c * c, -c * s], [c * s, s * s, -c * s, -s * s], [-c * c, -c * s, c * c, c * s], [-c * s, -s * s, c * s, s * s]]) * k
        idx = [2 * a, 2 * a + 1, 2 * b, 2 * b + 1]
        for r in range(4):
            for q in range(4):
                K[idx[r], idx[q]] += m[r, q]
        info.append((a, b, Lb, c, s))
    F = np.zeros(2 * n)
    F[2 * carga_no + 1] = -P
    fixos = [0, 1, 2 * VAO_NO + 1]
    livres = [g for g in range(2 * n) if g not in fixos]
    try:
        u = np.zeros(2 * n)
        u[livres] = np.linalg.solve(K[np.ix_(livres, livres)], F[livres])
    except np.linalg.LinAlgError:
        return None, None
    forcas = []
    for (a, b, Lb, c, s) in info:
        du = (u[2 * b] - u[2 * a]) * c + (u[2 * b + 1] - u[2 * a + 1]) * s
        forcas.append(EA * AREA_REL / Lb * du)
    return u, forcas


while True:
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.MOUSEBUTTONDOWN and cache:         # clique perto de um nó inferior: aplica a carga ali
            mx, my = e.pos
            melhor = None
            for k, (x, y) in enumerate(cache[0]):
                if y == 0.0:
                    px, py = 60 + x / VAO * 720, 380
                    dd = math.hypot(mx - px, my - py)
                    if dd < 40 and (melhor is None or dd < melhor[0]):
                        melhor = (dd, k)
            if melhor:
                no_carga = melhor[1]
    n_pain = int(PAINEIS)
    chave = (int(TIPO), n_pain, round(ALTURA_M, 3), round(CARGA, 3), round(AREA_REL, 3), no_carga)
    if chave != chave_ant:
        chave_ant = chave
        nos, barras = monta(int(TIPO), n_pain, ALTURA_M)
        VAO_NO = n_pain
        if no_carga is None or no_carga >= len(nos) or nos[no_carga][1] != 0.0:
            no_carga = n_pain // 2
        u, forcas = resolve(nos, barras, no_carga, CARGA)
        cache = (nos, barras, u, forcas)
    nos, barras, u, forcas = cache
    tela.fill((250, 250, 247))
    esc = 720 / VAO
    ox, oy = 60, 380

    def pos(k, amp):
        x, y = nos[k]
        if u is not None:
            x += u[2 * k] * amp
            y += u[2 * k + 1] * amp
        return ox + x * esc, oy - y * esc
    if u is None:
        tela.blit(fonte.render("Estrutura instável (mecanismo): troque o tipo ou aumente o número de painéis.", True, (180, 40, 40)), (40, 40))
    else:
        fmax = max(abs(f) for f in forcas) or 1.0
        for (a, b), f in zip(barras, forcas):
            pygame.draw.line(tela, (210, 210, 215), pos(a, 0), pos(b, 0), 1)
        for (a, b), f in zip(barras, forcas):
            p0, p1 = pos(a, AMPLIA), pos(b, AMPLIA)
            cor = (30, 110, 200) if f > 0 else (214, 69, 65)
            pygame.draw.line(tela, cor, p0, p1, 2 + int(7 * abs(f) / fmax))
            tela.blit(fonte.render("%.0f" % f, True, (40, 40, 50)), ((p0[0] + p1[0]) / 2 - 10, (p0[1] + p1[1]) / 2 - (18 if abs(p1[1] - p0[1]) < 5 else 8)))
        for k in range(len(nos)):
            pygame.draw.circle(tela, (40, 40, 50), pos(k, AMPLIA), 4)
        x0, y0 = pos(0, 0)
        pygame.draw.polygon(tela, (90, 90, 100), [(x0, y0), (x0 - 12, y0 + 22), (x0 + 12, y0 + 22)])
        x1, y1 = pos(VAO_NO, 0)
        pygame.draw.polygon(tela, (90, 90, 100), [(x1, y1), (x1 - 12, y1 + 18), (x1 + 12, y1 + 18)])
        pygame.draw.circle(tela, (90, 90, 100), (int(x1), int(y1 + 24)), 6)
        xc, yc = pos(no_carga, 0)
        pygame.draw.line(tela, (46, 125, 50), (xc, yc + 60), (xc, yc + 8), 3)
        pygame.draw.polygon(tela, (46, 125, 50), [(xc, yc + 6), (xc - 7, yc + 20), (xc + 7, yc + 20)])
        tela.blit(fonte.render("P = %.0f kN" % CARGA, True, (46, 125, 50)), (xc + 10, yc + 40))
        mx_i = max(range(len(forcas)), key=lambda k: abs(forcas[k]))
        desl = max(abs(u[2 * k + 1]) for k in range(len(nos))) * 1000
        tela.blit(fonte.render("maior esforço: %.1f kN (%s)    flecha máxima: %.2f mm" % (abs(forcas[mx_i]), "tração" if forcas[mx_i] > 0 else "compressão", desl), True, (40, 40, 50)), (40, 440))
    tela.blit(fonte.render("azul = tração   vermelho = compressão   (valores em kN)   clique em um nó inferior para mover a carga", True, (110, 110, 120)), (40, 466))
    tela.blit(fonte.render("barras biarticuladas: só esforço axial; o apoio da direita desliza na horizontal", True, (110, 110, 120)), (40, 486))
    pygame.display.flip()
    relogio.tick(30)
''')

    # ---------------------------------------------------------------- Montador de circuitos CC
    add('circuito-cc', 'Montador de circuitos CC (resistores e fontes)', '🔧', 'Monte o circuito arrastando entre pontos da grade (fio, resistor, fontes, terra); o programa resolve as tensões nos nós e as correntes (análise nodal; precisa do numpy).', '''
import math
import sys

import pygame

try:
    import numpy as np
except ImportError:
    np = None

pygame.init()
LARGURA, ALTURA = 860, 560
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Montador de circuitos CC")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)
fonte_p = pygame.font.SysFont("arial", 12)

if np is None:
    tela.fill((250, 250, 247))
    tela.blit(fonte.render("Este programa precisa do numpy (pip install numpy).", True, (180, 40, 40)), (30, 30))
    pygame.display.flip()
    while True:
        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                pygame.quit()
                sys.exit()
        relogio.tick(10)

COLS, LINS, PASSO = 12, 7, 62
X0, Y0 = 70, 70
ferramenta = "R"
comps = []          # dicts: tipo ('W','R','V','I'), a, b (pontos da grade), valor
terras = set()
arrasta = None
msg = ""


def ponto_perto(pos):
    gx = round((pos[0] - X0) / PASSO)
    gy = round((pos[1] - Y0) / PASSO)
    if 0 <= gx < COLS and 0 <= gy < LINS and math.hypot(pos[0] - (X0 + gx * PASSO), pos[1] - (Y0 + gy * PASSO)) < 22:
        return (gx, gy)
    return None


def px(p):
    return (X0 + p[0] * PASSO, Y0 + p[1] * PASSO)


def padrao():
    global comps, terras
    comps = [dict(tipo="V", a=(1, 5), b=(1, 1), valor=12.0), dict(tipo="R", a=(1, 1), b=(5, 1), valor=100.0), dict(tipo="R", a=(5, 1), b=(5, 5), valor=220.0),
             dict(tipo="R", a=(5, 1), b=(9, 1), valor=330.0), dict(tipo="R", a=(9, 1), b=(9, 5), valor=470.0), dict(tipo="W", a=(1, 5), b=(5, 5)), dict(tipo="W", a=(5, 5), b=(9, 5))]
    terras = {(1, 5)}


padrao()


def resolve():
    """análise nodal modificada: devolve (tensões por ponto, corrente por componente) ou (None, mensagem)"""
    pais = {}

    def achar(p):
        while pais.get(p, p) != p:
            pais[p] = pais.get(pais[p], pais[p])
            p = pais[p]
        return p
    for c in comps:
        if c["tipo"] == "W":
            ra, rb = achar(c["a"]), achar(c["b"])
            if ra != rb:
                pais[ra] = rb
    nos = []
    for c in comps:
        for p in (c["a"], c["b"]):
            r = achar(p)
            if r not in nos:
                nos.append(r)
    for t in terras:
        if achar(t) not in nos:
            nos.append(achar(t))
    if not nos:
        return None, "Desenhe um circuito: escolha uma ferramenta e arraste entre dois pontos."
    if not terras:
        return None, "Falta o terra (tecla G, clique em um ponto): ele é a referência de 0 V."
    gnd = achar(next(iter(terras)))
    ordem = [n for n in nos if n != gnd]
    idx = {n: k for k, n in enumerate(ordem)}
    fontes = [c for c in comps if c["tipo"] == "V"]
    n = len(ordem)
    m = len(fontes)
    A = np.zeros((n + m, n + m))
    z = np.zeros(n + m)
    for c in comps:
        a, b = achar(c["a"]), achar(c["b"])
        if c["tipo"] == "R":
            g = 1.0 / max(c["valor"], 1e-9)
            for u, v, s in ((a, a, 1), (b, b, 1), (a, b, -1), (b, a, -1)):
                if u in idx and v in idx:
                    A[idx[u], idx[v]] += s * g
        elif c["tipo"] == "I":
            if a in idx:
                z[idx[a]] -= c["valor"]
            if b in idx:
                z[idx[b]] += c["valor"]
    for k, c in enumerate(fontes):
        a, b = achar(c["a"]), achar(c["b"])
        if b in idx:
            A[idx[b], n + k] += 1
            A[n + k, idx[b]] += 1
        if a in idx:
            A[idx[a], n + k] -= 1
            A[n + k, idx[a]] -= 1
        z[n + k] = c["valor"]
    try:
        x = np.linalg.solve(A, z)
    except np.linalg.LinAlgError:
        return None, "Circuito sem solução única (nó solto, fonte em curto ou malha só de fontes)."
    vn = {gnd: 0.0}
    for k, nd in enumerate(ordem):
        vn[nd] = x[k]
    tens = {}
    for c in comps:
        for p in (c["a"], c["b"]):
            tens[p] = vn.get(achar(p), 0.0)
    for t in terras:
        tens[t] = 0.0
    corr = []
    kf = 0
    for c in comps:
        va, vb = tens[c["a"]], tens[c["b"]]
        if c["tipo"] == "R":
            corr.append((va - vb) / max(c["valor"], 1e-9))
        elif c["tipo"] == "I":
            corr.append(c["valor"])
        elif c["tipo"] == "V":
            corr.append(-x[n + kf])
            kf += 1
        else:
            corr.append(None)
    return (tens, corr), ""


def desenha_comp(c, cor, corr):
    a, b = px(c["a"]), px(c["b"])
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1
    ux, uy = dx / L, dy / L
    nx, ny = -uy, ux
    ma = (a[0] + dx * 0.5, a[1] + dy * 0.5)
    if c["tipo"] == "W":
        pygame.draw.line(tela, (60, 60, 70), a, b, 3)
        return
    p1 = (ma[0] - ux * 16, ma[1] - uy * 16)
    p2 = (ma[0] + ux * 16, ma[1] + uy * 16)
    pygame.draw.line(tela, (60, 60, 70), a, p1, 3)
    pygame.draw.line(tela, (60, 60, 70), p2, b, 3)
    if c["tipo"] == "R":
        pts = [p1]
        for k in range(1, 8):
            t = k / 8.0
            s = 7 if k % 2 else -7
            pts.append((p1[0] + (p2[0] - p1[0]) * t + nx * s, p1[1] + (p2[1] - p1[1]) * t + ny * s))
        pts.append(p2)
        pygame.draw.lines(tela, cor, False, pts, 3)
        rot = "%g Ω" % c["valor"]
    elif c["tipo"] == "V":
        pygame.draw.line(tela, cor, (p1[0] + nx * 14, p1[1] + ny * 14), (p1[0] - nx * 14, p1[1] - ny * 14), 3)
        pygame.draw.line(tela, cor, (p2[0] + nx * 8, p2[1] + ny * 8), (p2[0] - nx * 8, p2[1] - ny * 8), 3)
        tela.blit(fonte_p.render("−", True, cor), (p1[0] - 4 - nx * 20, p1[1] - 8 - ny * 20))
        tela.blit(fonte_p.render("+", True, cor), (p2[0] - 4 - nx * 20, p2[1] - 8 - ny * 20))
        rot = "%g V" % c["valor"]
    else:
        pygame.draw.circle(tela, cor, (int(ma[0]), int(ma[1])), 16, 3)
        pygame.draw.line(tela, cor, (ma[0] - ux * 9, ma[1] - uy * 9), (ma[0] + ux * 9, ma[1] + uy * 9), 3)
        pygame.draw.polygon(tela, cor, [(ma[0] + ux * 12, ma[1] + uy * 12), (ma[0] + ux * 3 + nx * 5, ma[1] + uy * 3 + ny * 5), (ma[0] + ux * 3 - nx * 5, ma[1] + uy * 3 - ny * 5)])
        rot = "%g A" % c["valor"]
    txt = rot + ("   %.3g A" % corr if corr is not None else "")
    tela.blit(fonte_p.render(txt, True, (40, 40, 50)), (ma[0] - 26 + nx * 26, ma[1] - 8 + ny * 26))


def comp_sob_mouse(pos):
    melhor = None
    for k, c in enumerate(comps):
        a, b = px(c["a"]), px(c["b"])
        dx, dy = b[0] - a[0], b[1] - a[1]
        L2 = dx * dx + dy * dy or 1
        t = max(0, min(1, ((pos[0] - a[0]) * dx + (pos[1] - a[1]) * dy) / L2))
        d = math.hypot(pos[0] - (a[0] + t * dx), pos[1] - (a[1] + t * dy))
        if d < 14 and (melhor is None or d < melhor[0]):
            melhor = (d, k)
    return melhor[1] if melhor else None


while True:
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            ch = pygame.key.name(e.key).upper() if e.key < 512 else ""
            if ch in ("W", "R", "V", "I", "G", "X"):          # ferramenta: W fio, R resistor, V fonte de tensão, I fonte de corrente, G terra, X apagar
                ferramenta = ch
            if ch == "C":          # limpa tudo
                comps.clear()
                terras.clear()
            if ch == "E":          # circuito de exemplo
                padrao()
        if e.type == pygame.MOUSEBUTTONDOWN and e.button == 1:
            p = ponto_perto(e.pos)
            if ferramenta == "G" and p:
                terras = {p}
            elif ferramenta == "X":
                k = comp_sob_mouse(e.pos)
                if k is not None:
                    comps.pop(k)
                elif p in terras:
                    terras.discard(p)
            elif p and ferramenta in ("W", "R", "V", "I"):
                arrasta = p
        if e.type == pygame.MOUSEBUTTONUP and e.button == 1 and arrasta:
            p = ponto_perto(e.pos)
            if p and p != arrasta:
                comps.append(dict(tipo=ferramenta, a=arrasta, b=p, valor={"R": 100.0, "V": 10.0, "I": 0.05}.get(ferramenta, 0.0)))
            arrasta = None
        if e.type == pygame.MOUSEWHEEL:          # roda sobre um componente: muda o valor
            k = comp_sob_mouse(pygame.mouse.get_pos())
            if k is not None and comps[k]["tipo"] != "W":
                comps[k]["valor"] = round(comps[k]["valor"] * (1.15 if e.y > 0 else 1 / 1.15), 4)
        if e.type == pygame.MOUSEBUTTONDOWN and e.button in (4, 5):
            k = comp_sob_mouse(e.pos)
            if k is not None and comps[k]["tipo"] != "W":
                comps[k]["valor"] = round(comps[k]["valor"] * (1.15 if e.button == 4 else 1 / 1.15), 4)
    sol, msg = resolve()
    tela.fill((250, 250, 247))
    for gx in range(COLS):
        for gy in range(LINS):
            pygame.draw.circle(tela, (205, 205, 212), px((gx, gy)), 2)
    for k, c in enumerate(comps):
        cor = {"R": (214, 69, 65), "V": (30, 110, 200), "I": (46, 125, 50)}.get(c["tipo"], (60, 60, 70))
        desenha_comp(c, cor, sol[1][k] if sol else None)
    for t in terras:
        x, y = px(t)
        pygame.draw.line(tela, (60, 60, 70), (x, y), (x, y + 14), 3)
        for k in range(3):
            pygame.draw.line(tela, (60, 60, 70), (x - 14 + k * 4, y + 14 + k * 5), (x + 14 - k * 4, y + 14 + k * 5), 3)
    if sol:
        for p, v in sol[0].items():
            x, y = px(p)
            pygame.draw.circle(tela, (255, 255, 255), (int(x), int(y)), 4)
            pygame.draw.circle(tela, (60, 60, 70), (int(x), int(y)), 4, 1)
            tela.blit(fonte_p.render("%.3g V" % v, True, (90, 60, 160)), (x + 5, y - 17))
    if arrasta:
        mp = pygame.mouse.get_pos()
        pygame.draw.line(tela, (255, 140, 0), px(arrasta), mp, 2)
    nomes = {"W": "fio", "R": "resistor", "V": "fonte de tensão", "I": "fonte de corrente", "G": "terra", "X": "apagar"}
    tela.blit(fonte.render("ferramenta: %s     (W fio · R resistor · V fonte de tensão · I fonte de corrente · G terra · X apagar · C limpa · E exemplo)" % nomes[ferramenta], True, (40, 40, 50)), (20, 14))
    tela.blit(fonte.render("arraste entre dois pontos da grade para criar · roda do mouse sobre um componente muda o valor · tensões em roxo, correntes ao lado dos componentes", True, (110, 110, 120)), (20, 34))
    if sol:
        pot_r = sum(i * i * c["valor"] for c, i in zip(comps, sol[1]) if c["tipo"] == "R")
        pot_f = sum(c["valor"] * i for c, i in zip(comps, sol[1]) if c["tipo"] == "V") + sum((sol[0][c["b"]] - sol[0][c["a"]]) * c["valor"] for c in comps if c["tipo"] == "I")
        tela.blit(fonte.render("potência fornecida pelas fontes = %.4f W    dissipada nos resistores = %.4f W" % (pot_f, pot_r), True, (40, 40, 50)), (20, ALTURA - 40))
    else:
        tela.blit(fonte.render(msg, True, (180, 40, 40)), (20, ALTURA - 40))
    pygame.display.flip()
    relogio.tick(30)
''')

    # ---------------------------------------------------------------- Montador de treliças
    add('trelica-montador', 'Montador de treliças (clique para construir)', '🏗️', 'Monte a sua treliça: nós, barras, apoios e cargas com o mouse; os esforços (tração/compressão) e a classificação (isostática…) aparecem na hora (precisa do numpy).', '''
import math
import sys

import pygame

try:
    import numpy as np
except ImportError:
    np = None

pygame.init()
LARGURA, ALTURA = 860, 560
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Montador de treliças")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("arial", 14)
fonte_p = pygame.font.SysFont("arial", 12)

CARGA_KN = 20.0      # @param 1 100 "Carga de cada força (kN)"
AMPLIA = 80.0        # @param 1 400 "Ampliação da deformação"
RIGIDEZ = 1.0        # @param 0.3 3 "Rigidez relativa das barras"

if np is None:
    tela.fill((250, 250, 247))
    tela.blit(fonte.render("Este programa precisa do numpy (pip install numpy).", True, (180, 40, 40)), (30, 30))
    pygame.display.flip()
    while True:
        for e in pygame.event.get():
            if e.type == pygame.QUIT:
                pygame.quit()
                sys.exit()
        relogio.tick(10)

OX, OY, ESC = 50, 470, 56.0          # origem na tela e pixels por metro
EA = 2.0e5
nos = []             # (x, y) em metros
barras = []          # (a, b)
apoios = {}          # nó -> "fixo" | "movel"
cargas = {}          # nó -> (fx, fy) em unidades de carga
ferr = "N"
pend = None
mostra_def = True


def padrao():
    global nos, barras, apoios, cargas
    nos = [(0, 0), (2, 0), (4, 0), (6, 0), (1, 1.5), (3, 1.5), (5, 1.5)]
    barras = [(0, 1), (1, 2), (2, 3), (4, 5), (5, 6), (0, 4), (4, 1), (1, 5), (5, 2), (2, 6), (6, 3)]
    apoios = {0: "fixo", 3: "movel"}
    cargas = {2: (0, -1)}


padrao()


def tela_de(n):
    return (OX + n[0] * ESC, OY - n[1] * ESC)


def no_perto(pos, r=16):
    melhor = None
    for k, n in enumerate(nos):
        d = math.hypot(pos[0] - tela_de(n)[0], pos[1] - tela_de(n)[1])
        if d < r and (melhor is None or d < melhor[0]):
            melhor = (d, k)
    return melhor[1] if melhor else None


def barra_perto(pos):
    melhor = None
    for k, (a, b) in enumerate(barras):
        p0, p1 = tela_de(nos[a]), tela_de(nos[b])
        dx, dy = p1[0] - p0[0], p1[1] - p0[1]
        L2 = dx * dx + dy * dy or 1
        t = max(0, min(1, ((pos[0] - p0[0]) * dx + (pos[1] - p0[1]) * dy) / L2))
        d = math.hypot(pos[0] - (p0[0] + t * dx), pos[1] - (p0[1] + t * dy))
        if d < 9 and (melhor is None or d < melhor[0]):
            melhor = (d, k)
    return melhor[1] if melhor else None


def resolve():
    usados = sorted({k for b in barras for k in b} | set(apoios) | set(cargas))
    usados = [k for k in usados if any(k in b for b in barras)]
    if len(barras) < 1:
        return None, "Desenhe barras (B) entre os nós."
    idx = {k: i for i, k in enumerate(usados)}
    n = len(usados)
    K = np.zeros((2 * n, 2 * n))
    info = []
    for (a, b) in barras:
        dx, dy = nos[b][0] - nos[a][0], nos[b][1] - nos[a][1]
        Lb = math.hypot(dx, dy)
        if Lb < 1e-6:
            continue
        c, s = dx / Lb, dy / Lb
        k = EA * RIGIDEZ / Lb
        m = np.array([[c * c, c * s, -c * c, -c * s], [c * s, s * s, -c * s, -s * s], [-c * c, -c * s, c * c, c * s], [-c * s, -s * s, c * s, s * s]]) * k
        gl = [2 * idx[a], 2 * idx[a] + 1, 2 * idx[b], 2 * idx[b] + 1]
        for r in range(4):
            for q in range(4):
                K[gl[r], gl[q]] += m[r, q]
        info.append((a, b, Lb, c, s))
    F = np.zeros(2 * n)
    for k, (fx, fy) in cargas.items():
        if k in idx:
            F[2 * idx[k]] += fx * CARGA_KN
            F[2 * idx[k] + 1] += fy * CARGA_KN
    fixos = set()
    for k, tipo in apoios.items():
        if k in idx:
            fixos.add(2 * idx[k] + 1)
            if tipo == "fixo":
                fixos.add(2 * idx[k])
    livres = [g for g in range(2 * n) if g not in fixos]
    if not livres:
        return None, "Sem graus de liberdade: tire apoios."
    Kl = K[np.ix_(livres, livres)]
    if np.linalg.matrix_rank(Kl) < len(livres):
        return None, "Estrutura instável (mecanismo ou apoios insuficientes): acrescente barras ou apoios."
    u = np.zeros(2 * n)
    u[livres] = np.linalg.solve(Kl, F[livres])
    forcas = {}
    for (a, b, Lb, c, s) in info:
        du = (u[2 * idx[b]] - u[2 * idx[a]]) * c + (u[2 * idx[b] + 1] - u[2 * idx[a] + 1]) * s
        forcas[(a, b)] = EA * RIGIDEZ / Lb * du
    reac = {}
    R = K @ u - F
    for k, tipo in apoios.items():
        if k in idx:
            reac[k] = (R[2 * idx[k]] if tipo == "fixo" else 0.0, R[2 * idx[k] + 1])
    return (u, idx, forcas, reac, n), ""


while True:
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            ch = pygame.key.name(e.key).upper() if e.key < 512 else ""
            if ch in ("N", "B", "F", "M", "P", "X"):          # N nó, B barra, F apoio fixo, M apoio móvel, P carga, X apagar
                ferr = ch
                pend = None
            if ch == "C":          # limpa tudo
                nos.clear()
                barras.clear()
                apoios.clear()
                cargas.clear()
            if ch == "E":          # exemplo
                padrao()
            if ch == "D":          # mostra / esconde a deformação
                mostra_def = not mostra_def
        if e.type == pygame.MOUSEBUTTONDOWN and e.button in (1, 3):
            pos = e.pos
            k = no_perto(pos)
            if e.button == 3:          # botão direito remove a carga do nó
                if k is not None:
                    cargas.pop(k, None)
                continue
            if ferr == "N":
                if k is None and pos[1] < OY + 30:
                    gx = round((pos[0] - OX) / ESC * 2) / 2.0
                    gy = round((OY - pos[1]) / ESC * 2) / 2.0
                    if (gx, gy) not in nos:
                        nos.append((gx, gy))
            elif ferr == "B" and k is not None:
                if pend is None:
                    pend = k
                elif pend != k:
                    if (pend, k) not in barras and (k, pend) not in barras:
                        barras.append((pend, k))
                    pend = None
            elif ferr in ("F", "M") and k is not None:
                tipo = "fixo" if ferr == "F" else "movel"
                if apoios.get(k) == tipo:
                    apoios.pop(k)
                else:
                    apoios[k] = tipo
            elif ferr == "P" and k is not None:          # cada clique gira a direção: ↓ → ← ↑ →
                ordem = [(0, -1), (1, 0), (-1, 0), (0, 1)]
                atual = cargas.get(k)
                cargas[k] = ordem[0] if atual is None else ordem[(ordem.index(atual) + 1) % 4]
            elif ferr == "X":
                if k is not None:
                    nos.pop(k)

                    def mapa(q, k=k):
                        return q - (1 if q > k else 0)
                    barras[:] = [(mapa(a_), mapa(b_)) for (a_, b_) in barras if a_ != k and b_ != k]
                    novo_ap = {mapa(q): v for q, v in apoios.items() if q != k}
                    apoios.clear()
                    apoios.update(novo_ap)
                    novo_ca = {mapa(q): v for q, v in cargas.items() if q != k}
                    cargas.clear()
                    cargas.update(novo_ca)
                    pend = None
                else:
                    b = barra_perto(pos)
                    if b is not None:
                        barras.pop(b)
    sol, msg = resolve()
    tela.fill((250, 250, 247))
    for gx in range(0, 15):
        for gy in range(0, 8):
            pygame.draw.circle(tela, (225, 225, 230), (int(OX + gx * ESC * 0.5), int(OY - gy * ESC * 0.5)), 1)
    if sol:
        u, idx, forcas, reac, n = sol
        fmax = max([abs(f) for f in forcas.values()] or [1.0]) or 1.0
        for (a, b), f in forcas.items():
            pygame.draw.line(tela, (225, 225, 230), tela_de(nos[a]), tela_de(nos[b]), 1)

        def pos_def(k):
            x, y = nos[k]
            if mostra_def and k in idx:
                x += u[2 * idx[k]] * AMPLIA
                y += u[2 * idx[k] + 1] * AMPLIA
            return tela_de((x, y))
        for (a, b), f in forcas.items():
            p0, p1 = pos_def(a), pos_def(b)
            cor = (30, 110, 200) if f > 1e-6 else (214, 69, 65) if f < -1e-6 else (150, 150, 155)
            pygame.draw.line(tela, cor, p0, p1, 2 + int(7 * abs(f) / fmax))
            tela.blit(fonte_p.render("%.1f" % f, True, (40, 40, 50)), ((p0[0] + p1[0]) / 2 - 12, (p0[1] + p1[1]) / 2 - 16))
    else:
        for (a, b) in barras:
            pygame.draw.line(tela, (120, 120, 130), tela_de(nos[a]), tela_de(nos[b]), 3)
    for k, n_ in enumerate(nos):
        x, y = tela_de(n_)
        pygame.draw.circle(tela, (255, 255, 255), (int(x), int(y)), 6)
        pygame.draw.circle(tela, (255, 140, 0) if pend == k else (40, 40, 50), (int(x), int(y)), 6, 2)
    for k, tipo in apoios.items():
        x, y = tela_de(nos[k])
        pygame.draw.polygon(tela, (90, 90, 100), [(x, y + 6), (x - 12, y + 26), (x + 12, y + 26)])
        if tipo == "movel":
            pygame.draw.circle(tela, (90, 90, 100), (int(x), int(y + 31)), 5)
    for k, (fx, fy) in cargas.items():
        x, y = tela_de(nos[k])
        x2, y2 = x + fx * 48, y - fy * 48
        pygame.draw.line(tela, (46, 125, 50), (x, y), (x2, y2), 3)
        ang = math.atan2(y2 - y, x2 - x)
        pygame.draw.polygon(tela, (46, 125, 50), [(x2, y2), (x2 - 10 * math.cos(ang - 0.45), y2 - 10 * math.sin(ang - 0.45)), (x2 - 10 * math.cos(ang + 0.45), y2 - 10 * math.sin(ang + 0.45))])
    # classificação: b + r comparado com 2n
    n_nos = len({k for b in barras for k in b})
    r_apoios = sum(2 if t == "fixo" else 1 for t in apoios.values())
    gl = len(barras) + r_apoios - 2 * n_nos
    clas = "isostática" if gl == 0 else "hiperestática (grau %d)" % gl if gl > 0 else "hipostática (faltam %d vínculos)" % -gl
    tela.blit(fonte.render("N nó · B barra (clique em 2 nós) · F apoio fixo · M apoio móvel · P carga (clique gira a direção; botão direito remove) · X apaga · C limpa · E exemplo · D deformação", True, (40, 40, 50)), (14, 12))
    tela.blit(fonte.render("ferramenta: %s     barras %d + reações %d  vs  2×nós %d  →  %s" % (ferr, len(barras), r_apoios, 2 * n_nos, clas), True, (60, 60, 70)), (14, 34))
    if sol:
        maior = max(forcas.items(), key=lambda kv: abs(kv[1])) if forcas else None
        tela.blit(fonte.render("azul = tração · vermelho = compressão (kN)    maior esforço: %.1f kN" % (abs(maior[1]) if maior else 0), True, (110, 110, 120)), (14, ALTURA - 30))
    else:
        tela.blit(fonte.render(msg, True, (180, 40, 40)), (14, ALTURA - 30))
    pygame.display.flip()
    relogio.tick(30)
''')
