# -*- coding: utf-8 -*-
"""Gera modelos_pygame.json (modelos prontos de pygame para Simulações > pygame). Rode:  python gera_modelos_pygame.py
Os controles do WLean/Wgeometry saem das anotações destes programas (# @param min max "Rótulo", # @cor "Rótulo") e dos comentários das teclas."""
import json
from pathlib import Path

M = []


def add(id_, nome, icone, desc, codigo, grupo=''):
    M.append({'id': id_, 'nome': nome, 'icone': icone, 'desc': desc, 'codigo': codigo.strip('\n') + '\n'})
    if grupo:
        M[-1]['grupo'] = grupo


add('bola', 'Bola quicando', '🏀', 'Gravidade, elasticidade e vento; clique para soltar a bola em outro ponto.', '''
import pygame
import sys

pygame.init()
LARGURA, ALTURA = 720, 440
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Bola quicando")
relogio = pygame.time.Clock()

GRAVIDADE = 900.0    # @param 0 2000 "Gravidade (px/s²)"
ELASTICIDADE = 0.85  # @param 0 1 "Elasticidade"
VENTO = 0.0          # @param -400 400 "Vento (px/s²)"
RAIO = 20            # @param 6 60 "Raio da bola"
COR_BOLA = (214, 69, 65)   # @cor "Cor da bola"
COR_FUNDO = (250, 250, 247)   # @cor "Cor do fundo"

x, y, vx, vy = LARGURA / 2, 60.0, 120.0, 0.0
pausa = False
rastro = []

while True:
    dt = min(relogio.tick(60) / 1000.0, 0.05)
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:          # reinicia a bola
                x, y, vx, vy = LARGURA / 2, 60.0, 120.0, 0.0
                rastro.clear()
        if e.type == pygame.MOUSEBUTTONDOWN:  # solta a bola onde clicou
            x, y = e.pos
            vx, vy = 0.0, 0.0
    teclas = pygame.key.get_pressed()
    if teclas[pygame.K_LEFT]:     # empurra para a esquerda
        vx -= 400 * dt
    if teclas[pygame.K_RIGHT]:    # empurra para a direita
        vx += 400 * dt
    if teclas[pygame.K_UP]:       # impulso para cima
        vy -= 700 * dt
    if not pausa:
        vy += GRAVIDADE * dt
        vx += VENTO * dt
        x += vx * dt
        y += vy * dt
        if y > ALTURA - RAIO:
            y = ALTURA - RAIO
            vy = -vy * ELASTICIDADE
            vx *= 0.995
        if x < RAIO:
            x = RAIO
            vx = -vx * ELASTICIDADE
        if x > LARGURA - RAIO:
            x = LARGURA - RAIO
            vx = -vx * ELASTICIDADE
        rastro.append((int(x), int(y)))
        del rastro[:-60]
    tela.fill(COR_FUNDO)
    for i, p in enumerate(rastro):
        pygame.draw.circle(tela, (200, 200, 195), p, max(1, int(RAIO * i / 80)))
    pygame.draw.circle(tela, COR_BOLA, (int(x), int(y)), int(RAIO))
    pygame.draw.line(tela, (120, 120, 115), (0, ALTURA - 1), (LARGURA, ALTURA - 1), 2)
    pygame.display.flip()
''')

add('pendulo', 'Pêndulo simples', '🔔', "Pêndulo com amortecimento (θ'' = −(g/L)·sen θ − b·θ'); arraste a massa com o mouse para mudar o ângulo.", '''
import math
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 720, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Pêndulo simples")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("segoeui,arial", 18)

G = 9.8             # @param 1 30 "Gravidade g (m/s²)"
COMPRIMENTO = 1.6   # @param 0.4 3 "Comprimento L (m)"
AMORTECIMENTO = 0.1 # @param 0 2 "Amortecimento b"
ESCALA = 150        # @fixo
COR_MASSA = (30, 90, 200)   # @cor "Cor da massa"

theta, omega = math.radians(60), 0.0
pausa = False
arrastando = False
pivo = (LARGURA // 2, 90)
hist = []

while True:
    dt = min(relogio.tick(60) / 1000.0, 0.03)
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:     # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:         # volta a 60 graus
                theta, omega = math.radians(60), 0.0
                hist.clear()
        if e.type == pygame.MOUSEBUTTONDOWN:
            arrastando = True
        if e.type == pygame.MOUSEBUTTONUP:
            arrastando = False
    mx, my = pygame.mouse.get_pos()
    if arrastando:                     # o mouse define o ângulo
        theta = math.atan2(mx - pivo[0], my - pivo[1])
        omega = 0.0
    elif not pausa:
        for _ in range(4):             # 4 sub-passos por quadro: mais estável
            h = dt / 4
            a = -(G / COMPRIMENTO) * math.sin(theta) - AMORTECIMENTO * omega
            omega += a * h
            theta += omega * h
    bx = pivo[0] + COMPRIMENTO * ESCALA * math.sin(theta)
    by = pivo[1] + COMPRIMENTO * ESCALA * math.cos(theta)
    hist.append((int(bx), int(by)))
    del hist[:-90]
    tela.fill((250, 250, 247))
    for i in range(1, len(hist)):
        pygame.draw.line(tela, (205 - i, 205 - i // 2, 235), hist[i - 1], hist[i], 2)
    pygame.draw.line(tela, (60, 60, 60), pivo, (bx, by), 3)
    pygame.draw.circle(tela, (60, 60, 60), pivo, 6)
    pygame.draw.circle(tela, COR_MASSA, (int(bx), int(by)), 22)
    energia = 0.5 * (COMPRIMENTO * omega) ** 2 + G * COMPRIMENTO * (1 - math.cos(theta))
    tela.blit(fonte.render("θ = %.1f°   ω = %.2f rad/s   E/m = %.2f J/kg" % (math.degrees(theta), omega, energia), True, (40, 40, 45)), (14, ALTURA - 32))
    pygame.display.flip()
''')

add('particulas', 'Partículas atraídas pelo mouse', '✨', 'Centenas de partículas; o mouse atrai (botão esquerdo) ou repele (direito).', '''
import math
import random
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 760, 480
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Partículas e mouse")
relogio = pygame.time.Clock()

FORCA = 900.0       # @param 0 3000 "Força do mouse"
ATRITO = 0.6        # @param 0 3 "Atrito"
QUANTIDADE = 260    # @param 20 600 "Quantidade"
COR_PARTICULA = (30, 110, 200)   # @cor "Cor das partículas"

random.seed(3)
def nova():
    return [random.uniform(0, LARGURA), random.uniform(0, ALTURA), random.uniform(-40, 40), random.uniform(-40, 40)]
particulas = [nova() for _ in range(600)]
pausa = False

while True:
    dt = min(relogio.tick(60) / 1000.0, 0.04)
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:      # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:          # espalha de novo
                particulas = [nova() for _ in range(600)]
    mx, my = pygame.mouse.get_pos()
    esq, _, dire = pygame.mouse.get_pressed()
    n = int(QUANTIDADE)
    if not pausa:
        for p in particulas[:n]:
            if esq or dire:
                dx, dy = mx - p[0], my - p[1]
                d = math.hypot(dx, dy) + 30.0
                f = FORCA / d * (1 if esq else -1)
                p[2] += dx / d * f * dt
                p[3] += dy / d * f * dt
            p[2] -= p[2] * ATRITO * dt
            p[3] -= p[3] * ATRITO * dt
            p[0] += p[2] * dt
            p[1] += p[3] * dt
            if p[0] < 0 or p[0] > LARGURA:
                p[2] = -p[2]
                p[0] = min(max(p[0], 0), LARGURA)
            if p[1] < 0 or p[1] > ALTURA:
                p[3] = -p[3]
                p[1] = min(max(p[1], 0), ALTURA)
    tela.fill((18, 20, 26))
    for p in particulas[:n]:
        v = min(255, int(abs(p[2]) + abs(p[3])))
        pygame.draw.circle(tela, (min(255, COR_PARTICULA[0] + v // 2), min(255, COR_PARTICULA[1] + v // 2), min(255, COR_PARTICULA[2] + v // 4)), (int(p[0]), int(p[1])), 2)
    pygame.display.flip()
''')

add('orbita', 'Órbita (gravitação)', '🪐', 'Um planeta em torno de uma estrela (Verlet); + e − mudam a velocidade da simulação.', '''
import math
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 760, 560
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("Órbita")
relogio = pygame.time.Clock()
fonte = pygame.font.SysFont("segoeui,arial", 17)

GM = 60000.0        # @param 10000 150000 "GM (atração da estrela)"
V0 = 150.0          # @param 40 260 "Velocidade inicial"
PASSOS = 8          # @param 1 30 "Passos por quadro"
RAIO_PLANETA = 8    # @param 3 20 "Raio do planeta"
COR_PLANETA = (60, 130, 220)   # @cor "Cor do planeta"

CENTRO = (LARGURA // 2, ALTURA // 2)
def reinicia():
    return [CENTRO[0] + 200.0, float(CENTRO[1])], [0.0, -V0]
pos, vel = reinicia()
rastro = []
velocidade = 1.0
pausa = False

while True:
    dt = min(relogio.tick(60) / 1000.0, 0.04)
    for e in pygame.event.get():
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if e.type == pygame.KEYDOWN:
            if e.key == pygame.K_SPACE:                       # pausa / continua
                pausa = not pausa
            if e.key == pygame.K_r:                           # reinicia a órbita
                pos, vel = reinicia()
                rastro.clear()
            if e.key in (pygame.K_EQUALS, pygame.K_PLUS, pygame.K_KP_PLUS):     # mais rápido
                velocidade = min(velocidade * 1.5, 8)
            if e.key in (pygame.K_MINUS, pygame.K_KP_MINUS):                    # mais devagar
                velocidade = max(velocidade / 1.5, 0.1)
    if not pausa:
        n = max(1, int(PASSOS))
        h = dt * velocidade / n
        for _ in range(n):
            dx, dy = pos[0] - CENTRO[0], pos[1] - CENTRO[1]
            r = math.hypot(dx, dy) + 1e-6
            ax, ay = -GM * dx / r ** 3, -GM * dy / r ** 3
            vel[0] += ax * h / 2
            vel[1] += ay * h / 2
            pos[0] += vel[0] * h
            pos[1] += vel[1] * h
            dx, dy = pos[0] - CENTRO[0], pos[1] - CENTRO[1]
            r = math.hypot(dx, dy) + 1e-6
            vel[0] += -GM * dx / r ** 3 * h / 2
            vel[1] += -GM * dy / r ** 3 * h / 2
        rastro.append((int(pos[0]), int(pos[1])))
        del rastro[:-700]
    tela.fill((12, 14, 22))
    if len(rastro) > 1:
        pygame.draw.lines(tela, (70, 90, 130), False, rastro, 1)
    pygame.draw.circle(tela, (255, 210, 90), CENTRO, 16)
    pygame.draw.circle(tela, COR_PLANETA, (int(pos[0]), int(pos[1])), int(RAIO_PLANETA))
    r = math.hypot(pos[0] - CENTRO[0], pos[1] - CENTRO[1])
    v2 = vel[0] ** 2 + vel[1] ** 2
    tela.blit(fonte.render("r = %.0f   v = %.0f   energia = %.0f   velocidade ×%.1f" % (r, math.sqrt(v2), 0.5 * v2 - GM / r, velocidade), True, (190, 200, 220)), (14, 12))
    pygame.display.flip()
''')

import programas_pygame_extra
programas_pygame_extra.registra(add)
import programas_matematica
programas_matematica.registra(add)

Path(__file__).with_name('modelos_pygame.json').write_text(json.dumps(M, ensure_ascii=False, indent=1), encoding='utf-8')
print('ok', len(M))
