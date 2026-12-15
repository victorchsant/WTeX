# -*- coding: utf-8 -*-
"""Modelos prontos de EDUCAÇÃO MATEMÁTICA (Simulação > pygame e Simulação > Modelos): contagem, tabuada, torre de Hanói etc.
Registrados por gera_modelos_pygame.py. Cada programa é o CABECALHO mais o corpo, e funciona sozinho.
Os controles saem das anotações  # @param  # @liga  # @opcoes  # @botao  # @cor  e dos comentários das teclas."""

GRUPO = 'Educação matemática'

CABECALHO = '''
import math
import random
import sys

import pygame

pygame.init()
LARGURA, ALTURA = 800, 520
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("%s")
relogio = pygame.time.Clock()
F = pygame.font.SysFont("arial", 16)
FP = pygame.font.SysFont("arial", 13)
FG = pygame.font.SysFont("arial", 28, bold=True)

COR_FUNDO = (250, 250, 247)   # @cor "Cor do fundo"
TINTA, SUAVE, LINHA = (35, 38, 48), (125, 128, 140), (205, 207, 215)
AZUL, VERMELHO, VERDE, LARANJA, ROXO = (38, 105, 196), (206, 64, 60), (42, 140, 80), (224, 134, 28), (128, 82, 178)
CORES = [AZUL, VERMELHO, VERDE, LARANJA, ROXO, (0, 140, 150), (190, 70, 130), (120, 100, 60)]


def texto(s, x, y, fonte=F, cor=TINTA, centro=False):
    img = fonte.render(str(s), True, cor)
    r = img.get_rect()
    if centro:
        r.center = (int(x), int(y))
    else:
        r.topleft = (int(x), int(y))
    tela.blit(img, r)
    return r


def eventos():
    lista = pygame.event.get()
    for e in lista:
        if e.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
    return lista


def quadro():
    pygame.display.flip()
    return relogio.tick(30) / 1000.0

'''

PROGRAMAS = []


def prog(id_, nome, icone, desc, corpo):
    PROGRAMAS.append((id_, nome, icone, desc, corpo))


prog('mat_contar', 'Contar objetos', '🍎', 'Quantos há? Conte, agrupando de 2, 5 ou 10, e responda.', '''
MAXIMO = 20          # @param 5 60 "Maior quantidade"
GRUPOS = 0           # @opcoes "Espalhados|De 2 em 2|De 5 em 5|De 10 em 10" "Arrumação"
COR_OBJ = (206, 64, 60)    # @cor "Cor dos objetos"

certos = tentativas = 0
resposta = None


def nova():
    global n, pontos, opcoes, resposta, usado
    usado = MAXIMO
    n = random.randint(max(1, MAXIMO // 4), max(2, MAXIMO))
    pontos = []
    while len(pontos) < n:
        p = (random.randint(40, 760), random.randint(70, 370))
        if all(math.dist(p, q) > 36 for q in pontos):
            pontos.append(p)
    opcoes = {n}
    while len(opcoes) < 4:
        opcoes.add(max(1, n + random.choice([-10, -5, -3, -2, -1, 1, 2, 3, 5, 10])))
    opcoes = sorted(opcoes)
    resposta = None


nova()
while True:
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_SPACE:      # outra rodada
            nova()
        if e.type == pygame.MOUSEBUTTONDOWN and e.button == 1:
            for i, v in enumerate(opcoes):
                if pygame.Rect(130 + i * 140, 440, 120, 52).collidepoint(e.pos) and resposta != n:
                    resposta = v
                    tentativas += 1
                    certos += v == n
    if usado != MAXIMO:
        nova()
    tela.fill(COR_FUNDO)
    texto("Quantos objetos há?", 400, 30, FG, centro=True)
    passo = (0, 2, 5, 10)[GRUPOS]
    if not passo:
        for p in pontos:
            pygame.draw.circle(tela, COR_OBJ, p, 14)
    else:
        colunas = max(1, min(6, 12 // passo * 2))
        larg = 30 * min(passo, 5) + 22
        for g in range((n + passo - 1) // passo):
            x0 = 400 - colunas * larg / 2 + (g % colunas) * larg
            y0 = 70 + (g // colunas) * (30 * ((passo + 4) // 5) + 18)
            quant = min(passo, n - g * passo)
            linhas = (passo + 4) // 5
            pygame.draw.rect(tela, LINHA, (x0, y0, larg - 10, 30 * linhas + 8), 2, 8)
            for k in range(quant):
                pygame.draw.circle(tela, COR_OBJ, (int(x0 + 18 + (k % 5) * 30), int(y0 + 19 + (k // 5) * 30)), 11)
        cheios, sobra = divmod(n, passo)
        if resposta == n:
            texto("%d grupos de %d e mais %d  =  %d × %d + %d = %d" % (cheios, passo, sobra, cheios, passo, sobra, n), 400, 395, F, VERDE, True)
    for i, v in enumerate(opcoes):
        r = pygame.Rect(130 + i * 140, 440, 120, 52)
        cor = LINHA if resposta != v else (VERDE if v == n else VERMELHO)
        pygame.draw.rect(tela, cor, r, 0 if resposta == v else 2, 10)
        texto(v, r.centerx, r.centery, FG, (255, 255, 255) if resposta == v else TINTA, True)
    texto("acertos: %d de %d" % (certos, tentativas), 660, 16, F, SUAVE)
    if resposta == n:
        texto("Certo! Espaço: outra rodada", 400, 420, F, VERDE, True)
    elif resposta is not None:
        texto("Conte de novo.", 400, 420, F, VERMELHO, True)
    quadro()
''')

prog('mat_tabuada', 'Tabuada com retângulos', '✖', 'O produto como retângulo de bolinhas, com desafio e erros marcados.', '''
ATE = 10             # @param 5 12 "Tabuada até"
DESAFIO = False      # @liga "Modo desafio"

a, b = 3, 4
pergunta, opcoes, resposta, placar = None, [], None, [0, 0]
marcas = {}          # (linha, coluna) -> acertou?


def sorteia():
    global pergunta, opcoes, resposta
    erradas = [k for k, ok in marcas.items() if not ok and max(k) <= ATE]
    pergunta = random.choice(erradas) if erradas and random.random() < 0.5 else (random.randint(2, ATE), random.randint(2, ATE))
    certo = pergunta[0] * pergunta[1]
    opcoes = {certo}
    while len(opcoes) < 4:
        opcoes.add(max(1, certo + random.choice([-pergunta[0], pergunta[0], -pergunta[1], pergunta[1], -1, 1, -10, 10])))
    opcoes = sorted(opcoes)
    resposta = None


while True:
    cel = min(36, 420 // (ATE + 1))
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_SPACE:      # próxima pergunta
            sorteia()
        if e.type == pygame.MOUSEBUTTONDOWN and e.button == 1:
            j, i = (e.pos[0] - 14) // cel, (e.pos[1] - 40) // cel
            if not DESAFIO and 1 <= i <= ATE and 1 <= j <= ATE:
                a, b = i, j
            if DESAFIO and pergunta and resposta is None:
                for k, v in enumerate(opcoes):
                    if pygame.Rect(480 + (k % 2) * 150, 370 + (k // 2) * 62, 135, 52).collidepoint(e.pos):
                        resposta = v
                        ok = v == pergunta[0] * pergunta[1]
                        marcas[pergunta] = ok
                        placar[0] += ok
                        placar[1] += 1
    if DESAFIO and (pergunta is None or max(pergunta) > ATE):
        sorteia()
    if DESAFIO:
        a, b = pergunta
    a, b = min(a, ATE), min(b, ATE)
    tela.fill(COR_FUNDO)
    texto("Tabuada até %d" % ATE, 14, 10, F)
    for i in range(ATE + 1):
        for j in range(ATE + 1):
            r = pygame.Rect(14 + j * cel, 40 + i * cel, cel - 2, cel - 2)
            if i == 0 or j == 0:
                pygame.draw.rect(tela, (230, 232, 240), r, 0, 4)
                texto("×" if i == j == 0 else max(i, j), r.centerx, r.centery, FP, AZUL, True)
                continue
            fundo = (255, 255, 255)
            if (i, j) in marcas:
                fundo = (206, 236, 214) if marcas[(i, j)] else (248, 208, 206)
            if i == a and j == b:
                fundo = (255, 222, 150)
            elif (i == a and j < b) or (j == b and i < a):
                fundo = (255, 244, 214)
            pygame.draw.rect(tela, fundo, r, 0, 4)
            if not DESAFIO or marcas.get((i, j)):
                texto(i * j, r.centerx, r.centery, FP, TINTA, True)
    passo = min(26, 270 // max(a, b))
    x0, y0 = 630 - b * passo / 2, 70
    for i in range(a):
        for j in range(b):
            pygame.draw.circle(tela, CORES[i % 2], (int(x0 + j * passo + passo / 2), int(y0 + i * passo + passo / 2)), max(3, passo // 2 - 3))
    texto("%d linhas de %d" % (a, b), 630, 52, F, SUAVE, True)
    if not DESAFIO:
        texto("%d × %d = %d" % (a, b, a * b), 630, 385, FG, centro=True)
        texto(" + ".join([str(b)] * a) if a <= 8 else "%d somado %d vezes" % (b, a), 630, 425, F, SUAVE, True)
        texto("Virando o retângulo: %d × %d = %d também." % (b, a, a * b), 630, 455, F, VERDE, True)
    else:
        texto("%d × %d = %s" % (a, b, "?" if resposta is None else a * b), 630, 345, FG, centro=True)
        for k, v in enumerate(opcoes):
            r = pygame.Rect(480 + (k % 2) * 150, 370 + (k // 2) * 62, 135, 52)
            cor = LINHA
            if resposta is not None and v == a * b:
                cor = VERDE
            elif resposta == v:
                cor = VERMELHO
            pygame.draw.rect(tela, cor, r, 0 if cor != LINHA else 2, 10)
            texto(v, r.centerx, r.centery, FG, TINTA if cor == LINHA else (255, 255, 255), True)
        texto("acertos %d de %d   (espaço: próxima)" % tuple(placar), 14, 490, F, SUAVE)
    quadro()
''')

prog('mat_tabuada_circulo', 'Tabuada no círculo', '🌀', 'Ligue i a k×i num círculo e veja a cardioide aparecer.', '''
PONTOS = 120         # @param 10 360 "Pontos no círculo"
FATOR = 2.0          # @param 2 60 "Tabuada de (k)"
ANIMAR = False       # @liga "Aumentar k sozinho"
VELOCIDADE = 0.3     # @param 0.05 2 "Velocidade da animação"
COR_LINHA = (38, 105, 196)    # @cor "Cor das ligações"

k, ultimo = FATOR, FATOR
dt = 0
while True:
    eventos()
    if FATOR != ultimo:
        k = ultimo = FATOR
    if ANIMAR:
        k += VELOCIDADE * dt
    tela.fill(COR_FUNDO)
    n = int(PONTOS)
    pts = [(400 - 235 * math.cos(2 * math.pi * i / n), 262 - 235 * math.sin(2 * math.pi * i / n)) for i in range(n)]
    pygame.draw.circle(tela, LINHA, (400, 262), 235, 1)
    for i in range(n):
        j = (k * i) % n
        fim = (400 - 235 * math.cos(2 * math.pi * j / n), 262 - 235 * math.sin(2 * math.pi * j / n))
        pygame.draw.aaline(tela, COR_LINHA, pts[i], fim)
    for i, p in enumerate(pts):
        pygame.draw.circle(tela, TINTA, (int(p[0]), int(p[1])), 3 if n <= 100 else 1)
        if n <= 60:
            texto(i, 400 - 252 * math.cos(2 * math.pi * i / n), 262 - 252 * math.sin(2 * math.pi * i / n), FP, SUAVE, True)
    texto("i  →  %s × i" % ("%.2f" % k).rstrip("0").rstrip("."), 14, 12, FG)
    texto("resto da divisão por %d" % n, 14, 50, F, SUAVE)
    dt = quadro()
''')

prog('mat_hanoi', 'Torre de Hanói', '🗼', 'Mova os discos ou deixe resolver; o mínimo é 2ⁿ − 1.', '''
DISCOS = 4           # @param 1 8 "Número de discos"
VELOCIDADE = 2.0     # @param 0.5 10 "Movimentos por segundo"
RESOLVER = False     # @botao "Resolver sozinho"
RECOMECAR = False    # @botao "Recomeçar"


def inicia():
    global hastes, sel, jogadas, fila, aviso, n
    n = int(DISCOS)
    hastes = [list(range(n, 0, -1)), [], []]
    sel, jogadas, fila, aviso = None, 0, [], ""


def onde(d):
    return next(i for i in range(3) if d in hastes[i])


def caminho(k, alvo, pos, saida):          # menor sequência a partir da posição atual
    if k == 0:
        return
    if pos[k] == alvo:
        caminho(k - 1, alvo, pos, saida)
        return
    outra = 3 - pos[k] - alvo
    caminho(k - 1, outra, pos, saida)
    saida.append((pos[k], alvo))
    pos[k] = alvo
    caminho(k - 1, alvo, pos, saida)


def solucao():
    saida = []
    caminho(n, 2, {d: onde(d) for d in range(1, n + 1)}, saida)
    return saida


def move(o, d):
    global jogadas, aviso
    if not hastes[o]:
        return
    if hastes[d] and hastes[d][-1] < hastes[o][-1]:
        aviso = "Não pode: um disco maior em cima de um menor."
        return
    hastes[d].append(hastes[o].pop())
    jogadas += 1
    aviso = ""


inicia()
espera = 0.0
while True:
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_r:          # recomeçar
            inicia()
        if e.type == pygame.KEYDOWN and e.key == pygame.K_h:          # dica: um movimento certo
            s = solucao()
            if s:
                move(*s[0])
        if e.type == pygame.MOUSEBUTTONDOWN and e.button == 1 and not fila:
            h = max(0, min(2, e.pos[0] * 3 // LARGURA))
            if sel is None:
                sel = h if hastes[h] else None
            else:
                if h != sel:
                    move(sel, h)
                sel = None
    if RECOMECAR or n != int(DISCOS):
        RECOMECAR = False
        inicia()
    if RESOLVER:
        RESOLVER = False
        fila, sel = solucao(), None
    tela.fill(COR_FUNDO)
    for i in range(3):
        cx = 135 + i * 265
        pygame.draw.rect(tela, SUAVE, (cx - 4, 170, 8, 250), 0, 3)
        pygame.draw.rect(tela, SUAVE, (cx - 120, 420, 240, 10), 0, 3)
        texto("ABC"[i], cx, 448, FG, AZUL if sel == i else TINTA, True)
        for k, d in enumerate(hastes[i]):
            w = 40 + d * 25
            y = 394 - k * 27
            if sel == i and k == len(hastes[i]) - 1:
                y = 135
            pygame.draw.rect(tela, CORES[(d - 1) % len(CORES)], (cx - w / 2, y, w, 24), 0, 9)
            texto(d, cx, y + 12, FP, (255, 255, 255), True)
    minimo = 2 ** n - 1
    texto("Leve todos os discos para a haste C", 14, 12, F)
    texto("movimentos: %d     mínimo possível: 2^%d − 1 = %d" % (jogadas, n, minimo), 14, 38, F, SUAVE)
    texto("H: um passo certo · R: recomeçar", 14, 490, FP, SUAVE)
    if aviso:
        texto(aviso, 400, 80, F, VERMELHO, True)
    if len(hastes[2]) == n:
        texto("Resolvido em %d movimentos%s" % (jogadas, " (o mínimo!)" if jogadas == minimo else ""), 400, 105, FG, VERDE, True)
    dt = quadro()
    if fila:
        espera += dt
        if espera >= 1.0 / VELOCIDADE:
            espera = 0.0
            move(*fila.pop(0))
''')

prog('mat_arvore', 'Árvore de possibilidades', '🌳', 'Princípio multiplicativo com todos os caminhos desenhados.', '''
CAMISAS = 3          # @param 1 4 "Camisas"
CALCAS = 2           # @param 1 4 "Calças"
SAPATOS = 2          # @param 0 3 "Sapatos (0 = não entra)"

NOMES = [["camisa azul", "camisa vermelha", "camisa verde", "camisa laranja"],
         ["calça preta", "calça cinza", "calça bege", "calça jeans"],
         ["tênis", "sandália", "bota"]]
PALETA = [[AZUL, VERMELHO, VERDE, LARANJA], [(40, 40, 45), (130, 132, 140), (196, 170, 125), (70, 100, 150)], [ROXO, (150, 95, 50), (0, 140, 150)]]
sel = 0
while True:
    etapas = [int(CAMISAS), int(CALCAS)] + ([int(SAPATOS)] if SAPATOS else [])
    total = math.prod(etapas)
    alt = 420 / total
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_DOWN:       # próximo caminho
            sel += 1
        if e.type == pygame.KEYDOWN and e.key == pygame.K_UP:         # caminho anterior
            sel -= 1
        if e.type == pygame.MOUSEBUTTONDOWN and e.button == 1 and 60 <= e.pos[1] < 480:
            sel = int((e.pos[1] - 60) / alt)
    sel %= total
    tela.fill(COR_FUNDO)
    escolha, resto, bloco = [], sel, total
    for q in etapas:
        bloco //= q
        escolha.append(resto // bloco)
        resto %= bloco

    def no(nivel, inicio, largura, y_pai, x_pai, no_caminho):
        x = 190 + nivel * 170
        parte = largura // etapas[nivel]
        for i in range(etapas[nivel]):
            ini = inicio + i * parte
            y = 60 + (ini + parte / 2) * alt
            aceso = no_caminho and escolha[nivel] == i
            pygame.draw.line(tela, TINTA if aceso else LINHA, (x_pai, y_pai), (x, y), 4 if aceso else 1)
            if nivel + 1 < len(etapas):
                no(nivel + 1, ini, parte, y, x, aceso)
            pygame.draw.circle(tela, PALETA[nivel][i], (int(x), int(y)), int(max(4, min(13, parte * alt / 2 - 1))))

    no(0, 0, total, 270, 40, True)
    pygame.draw.circle(tela, TINTA, (40, 270), 7)
    for k, t in enumerate(["camisa", "calça", "sapato"][:len(etapas)]):
        texto(t, 190 + k * 170, 52, F, SUAVE, True)
    texto("%s = %d combinações" % (" × ".join(map(str, etapas)), total), 14, 8, FG)
    texto("Caminho %d de %d:  %s" % (sel + 1, total, " + ".join(NOMES[k][i] for k, i in enumerate(escolha))), 14, 492, F)
    quadro()
''')

prog('mat_arranjos', 'Arranjos e combinações', '🔤', 'Todas as escolhas de k letras entre n, uma a uma.', '''
N = 4                # @param 2 6 "Letras disponíveis (n)"
K = 2                # @param 1 4 "Letras escolhidas (k)"
TIPO = 0             # @opcoes "A ordem importa (arranjo)|A ordem não importa (combinação)|Com repetição" "Contagem"
JUNTAR = False       # @liga "Juntar as que têm as mesmas letras"

import itertools

pagina = 0
while True:
    n, k = int(N), int(K)
    if TIPO != 2:
        k = min(k, n)
    letras = "ABCDEF"[:n]
    if TIPO == 0:
        lista = list(itertools.permutations(letras, k))
    elif TIPO == 1:
        lista = list(itertools.combinations(letras, k))
    else:
        lista = list(itertools.product(letras, repeat=k))
    if JUNTAR and TIPO == 0:
        lista.sort(key=lambda t: (sorted(t), t))
    colunas = math.factorial(k) if (JUNTAR and TIPO == 0 and math.factorial(k) <= 24) else max(1, 760 // (k * 26 + 18))
    larg = min(760 / colunas, k * 26 + 40)
    bola = min(12, int((larg - 8) / (2 * k)) - 1)
    linhas = 13
    paginas = max(1, math.ceil(len(lista) / (colunas * linhas)))
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_RIGHT:      # próxima página
            pagina += 1
        if e.type == pygame.KEYDOWN and e.key == pygame.K_LEFT:       # página anterior
            pagina -= 1
    pagina %= paginas
    tela.fill(COR_FUNDO)
    if TIPO == 0:
        formula = "A(%d,%d) = %s = %d" % (n, k, " × ".join(str(n - i) for i in range(k)), len(lista))
    elif TIPO == 1:
        formula = "C(%d,%d) = A(%d,%d) ÷ %d! = %d ÷ %d = %d" % (n, k, n, k, k, math.perm(n, k), math.factorial(k), len(lista))
    else:
        formula = "%s = %d^%d = %d" % (" × ".join([str(n)] * k), n, k, len(lista))
    texto(formula, 14, 8, FG)
    texto("letras: " + " ".join(letras), 14, 46, F, SUAVE)
    for pos, t in enumerate(lista[pagina * colunas * linhas:(pagina + 1) * colunas * linhas]):
        x0 = 20 + (pos % colunas) * larg
        y0 = 72 + (pos // colunas) * 32
        if JUNTAR and TIPO == 0:
            grupo = sorted(set(map(frozenset, lista)), key=sorted).index(frozenset(t))
            pygame.draw.rect(tela, (232, 236, 248) if grupo % 2 else (252, 240, 222), (x0 - 4, y0, larg - 2, 28), 0, 7)
        for i, c in enumerate(t):
            cx = int(x0 + bola + 1 + i * (2 * bola + 2))
            pygame.draw.circle(tela, CORES[letras.index(c)], (cx, y0 + 14), bola)
            texto(c, cx, y0 + 14, FP, (255, 255, 255), True)
    if JUNTAR and TIPO == 0:
        texto("Cada cor de fundo é a mesma turma em %d! = %d ordens: são %d turmas." % (k, math.factorial(k), math.comb(n, k)), 14, 494, F, VERDE)
    if paginas > 1:
        texto("página %d de %d (setas)" % (pagina + 1, paginas), 620, 494, F, SUAVE)
    quadro()
''')

prog('mat_pascal', 'Triângulo de Pascal', '🔺', 'Some os dois de cima, pinte múltiplos, clique e veja C(n, k).', '''
LINHAS = 10          # @param 3 16 "Linhas"
PINTAR = 2           # @param 0 7 "Pintar os não múltiplos de (0 = não)"
COR_PINTA = (255, 205, 110)   # @cor "Cor da pintura"

sel = (4, 2)
while True:
    L = int(LINHAS)
    passo = min(46, 700 // L)
    alt = min(38, 400 // L)

    def centro(n, k):
        return 400 + (k - n / 2) * passo, 62 + n * alt

    for e in eventos():
        if e.type == pygame.MOUSEBUTTONDOWN and e.button == 1:
            for n in range(L):
                for k in range(n + 1):
                    if math.dist(e.pos, centro(n, k)) < alt / 2 + 2:
                        sel = (n, k)
    n0, k0 = min(sel[0], L - 1), min(sel[1], sel[0], L - 1)
    tela.fill(COR_FUNDO)
    pais = [(n0 - 1, k0 - 1), (n0 - 1, k0)] if n0 else []
    for n in range(L):
        for k in range(n + 1):
            v = math.comb(n, k)
            c = centro(n, k)
            fundo = COR_PINTA if PINTAR >= 2 and v % int(PINTAR) else (255, 255, 255)
            if (n, k) == (n0, k0):
                fundo = (150, 190, 250)
            elif (n, k) in pais:
                fundo = (195, 232, 200)
            r = pygame.Rect(0, 0, passo - 3, alt - 3)
            r.center = (int(c[0]), int(c[1]))
            pygame.draw.rect(tela, fundo, r, 0, 6)
            pygame.draw.rect(tela, LINHA, r, 1, 6)
            texto(v, c[0], c[1], FP, TINTA, True)
    texto("Triângulo de Pascal", 14, 8, F)
    texto("linha %d: soma = 2^%d = %d" % (n0, n0, 2 ** n0), 14, 30, F, SUAVE)
    soma = ""
    if n0 and 0 < k0 < n0:
        soma = "  =  %d + %d" % (math.comb(n0 - 1, k0 - 1), math.comb(n0 - 1, k0))
    texto("C(%d,%d) = %d%s" % (n0, k0, math.comb(n0, k0), soma), 400, 482, FG, centro=True)
    quadro()
''')

prog('mat_caminhos', 'Contar caminhos na grade', '🗺', 'Quantos caminhos de casa à escola? Feche esquinas.', '''
COLUNAS = 5          # @param 1 9 "Quadras para a direita"
FILEIRAS = 4         # @param 1 6 "Quadras para cima"
NUMEROS = True       # @liga "Mostrar a contagem em cada esquina"
OUTRO = False        # @botao "Sortear um caminho"

fechadas = set()
rota = []
while True:
    c, f = int(COLUNAS), int(FILEIRAS)
    dx, dy = min(100, 660 // c), min(70, 370 // f)

    def ponto(i, j):
        return 400 - c * dx / 2 + i * dx, 440 - j * dy

    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_c:          # reabrir todas as esquinas
            fechadas.clear()
            rota = []
        if e.type == pygame.MOUSEBUTTONDOWN and e.button == 1:
            for i in range(c + 1):
                for j in range(f + 1):
                    if (i, j) not in ((0, 0), (c, f)) and math.dist(e.pos, ponto(i, j)) < 18:
                        fechadas ^= {(i, j)}
                        rota = []
    q = {}
    for i in range(c + 1):
        for j in range(f + 1):
            if (i, j) in fechadas:
                q[(i, j)] = 0
            elif (i, j) == (0, 0):
                q[(i, j)] = 1
            else:
                q[(i, j)] = q.get((i - 1, j), 0) + q.get((i, j - 1), 0)
    if OUTRO:
        OUTRO = False
        rota = []
        if q[(c, f)]:
            i, j = c, f
            rota = [(i, j)]
            while (i, j) != (0, 0):
                esq, baixo = q.get((i - 1, j), 0), q.get((i, j - 1), 0)
                if random.randrange(esq + baixo) < esq:
                    i -= 1
                else:
                    j -= 1
                rota.append((i, j))
    tela.fill(COR_FUNDO)
    for i in range(c + 1):
        pygame.draw.line(tela, LINHA, ponto(i, 0), ponto(i, f), 4)
    for j in range(f + 1):
        pygame.draw.line(tela, LINHA, ponto(0, j), ponto(c, j), 4)
    if len(rota) > 1 and max(p[0] for p in rota) <= c and max(p[1] for p in rota) <= f:
        pygame.draw.lines(tela, LARANJA, False, [ponto(*p) for p in rota], 7)
    for (i, j), v in q.items():
        p = ponto(i, j)
        if (i, j) in fechadas:
            pygame.draw.circle(tela, VERMELHO, (int(p[0]), int(p[1])), 13)
            texto("×", p[0], p[1] - 2, F, (255, 255, 255), True)
        elif NUMEROS:
            pygame.draw.circle(tela, (255, 255, 255), (int(p[0]), int(p[1])), 15)
            pygame.draw.circle(tela, AZUL, (int(p[0]), int(p[1])), 15, 2)
            texto(v, p[0], p[1], FP, TINTA, True)
        else:
            pygame.draw.circle(tela, TINTA, (int(p[0]), int(p[1])), 5)
    texto("casa", ponto(0, 0)[0], ponto(0, 0)[1] + 30, F, VERDE, True)
    texto("escola", ponto(c, f)[0], ponto(c, f)[1] - 28, F, VERDE, True)
    texto("caminhos: %d" % q[(c, f)], 14, 8, FG)
    if not fechadas:
        texto("sem esquinas fechadas: C(%d,%d) = %d" % (c + f, c, math.comb(c + f, c)), 14, 46, F, SUAVE)
    texto("Cada esquina soma quem vem da esquerda com quem vem de baixo. Clique fecha/abre · C: abre todas", 14, 494, FP, SUAVE)
    quadro()
''')

prog('mat_crivo', 'Crivo de Eratóstenes', '🔍', 'Risque os múltiplos até sobrarem só os primos.', '''
MAXIMO = 100         # @param 30 200 "Números até"
AUTOMATICO = False   # @liga "Avançar sozinho"
VELOCIDADE = 12.0    # @param 1 40 "Riscos por segundo"

dono, primos, fila, atual, fim, feito = {}, [], [], None, False, 0


def inicia():
    global dono, primos, fila, atual, fim, feito
    dono, primos, fila, atual, fim = {}, [], [], None, False
    feito = int(MAXIMO)


def proximo():
    global atual, fim, fila
    if fila or fim:
        return
    p = (atual or 1) + 1
    while p in dono:
        p += 1
    if p * p > feito:
        primos.extend(x for x in range(p, feito + 1) if x not in dono)
        atual, fim = None, True
        return
    atual = p
    primos.append(p)
    fila = list(range(p * p, feito + 1, p))


inicia()
espera = 0.0
while True:
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_SPACE:      # próximo primo
            while fila:
                dono.setdefault(fila.pop(0), atual)
            proximo()
        if e.type == pygame.KEYDOWN and e.key == pygame.K_r:          # recomeçar
            inicia()
    if feito != int(MAXIMO):
        inicia()
    tela.fill(COR_FUNDO)
    colunas = 10 if feito <= 100 else 20
    w, h = 772 // colunas, min(44, 420 // math.ceil(feito / colunas))
    for x in range(1, feito + 1):
        r = pygame.Rect(14 + (x - 1) % colunas * w, 52 + (x - 1) // colunas * h, w - 3, h - 3)
        if x in dono:
            cor = CORES[primos.index(dono[x]) % len(CORES)]
            pygame.draw.rect(tela, (236, 237, 240), r, 0, 6)
            texto(x, r.centerx, r.centery, FP, SUAVE, True)
            pygame.draw.line(tela, cor, (r.x + 5, r.bottom - 5), (r.right - 5, r.y + 5), 2)
        else:
            primo = x in primos
            pygame.draw.rect(tela, CORES[primos.index(x) % len(CORES)] if primo else (255, 255, 255), r, 0, 6)
            pygame.draw.rect(tela, LINHA, r, 1, 6)
            texto(x, r.centerx, r.centery, F, (255, 255, 255) if primo else (SUAVE if x == 1 else TINTA), True)
    if fim:
        texto("Pronto: %d primos até %d." % (len(primos), feito), 14, 12, F, VERDE)
    elif atual:
        texto("Riscando os múltiplos de %d, a partir de %d × %d = %d" % (atual, atual, atual, atual * atual), 14, 12, F)
    else:
        texto("Espaço: começar pelo primeiro primo.", 14, 12, F)
    texto("Espaço: próximo primo · R: recomeçar", 14, 494, FP, SUAVE)
    espera += quadro()
    if espera >= 1.0 / VELOCIDADE:
        espera = 0.0
        if fila:
            dono.setdefault(fila.pop(0), atual)
        elif AUTOMATICO:
            proximo()
''')

prog('mat_fracoes', 'Frações: comparar e somar', '🍕', 'Pizzas, barras, denominador comum, comparação e soma.', '''
NUM1 = 1             # @param 0 12 "Numerador da 1ª"
DEN1 = 2             # @param 1 12 "Denominador da 1ª"
NUM2 = 1             # @param 0 12 "Numerador da 2ª"
DEN2 = 3             # @param 1 12 "Denominador da 2ª"
MESMO = False        # @liga "Cortar no denominador comum"
SOMAR = True         # @liga "Mostrar a soma"


def pizza(cx, cy, raio, num, den, cor):
    inteiras = max(1, math.ceil(num / den))
    r = min(raio, 130 // inteiras)
    for p in range(inteiras):
        x = cx + (p - (inteiras - 1) / 2) * (2 * r + 6)
        for i in range(den):
            a0, a1 = 2 * math.pi * i / den - math.pi / 2, 2 * math.pi * (i + 1) / den - math.pi / 2
            pts = [(x, cy)] + [(x + r * math.cos(a0 + (a1 - a0) * t / 24), cy + r * math.sin(a0 + (a1 - a0) * t / 24)) for t in range(25)]
            pygame.draw.polygon(tela, cor if p * den + i < num else (255, 255, 255), pts)
            if den > 1:
                pygame.draw.polygon(tela, SUAVE, pts, 1)
        pygame.draw.circle(tela, SUAVE, (int(x), cy), r, 1)


def barra(x, y, larg, num, den, cor):
    for i in range(den):
        r = pygame.Rect(x + i * larg / den, y, larg / den + 1, 30)
        pygame.draw.rect(tela, cor if i < num else (255, 255, 255), r)
        pygame.draw.rect(tela, SUAVE, r, 1)


while True:
    eventos()
    a, b, c, d = int(NUM1), int(DEN1), int(NUM2), int(DEN2)
    m = math.lcm(b, d)
    x, y = a * (m // b), c * (m // d)
    tela.fill(COR_FUNDO)
    for k, (num, den, mult, cor) in enumerate(((a, b, m // b, AZUL), (c, d, m // d, LARANJA))):
        cx = 200 + k * 400
        nd, dd = (num * mult, den * mult) if MESMO else (num, den)
        pizza(cx, 100, 78, nd, dd, cor)
        texto("%d/%d" % (num, den) + (" = %d/%d" % (nd, dd) if MESMO and mult > 1 else ""), cx, 205, FG, cor, True)
        inteiras = max(1, math.ceil(nd / dd))
        for p in range(inteiras):
            barra(cx - 180 + p * 360 / inteiras, 232, 360 / inteiras - 4, max(0, nd - p * dd), dd, cor)
    texto("<" if x < y else ">" if x > y else "=", 400, 205, FG, centro=True)
    texto("denominador comum (mmc): %d     %d/%d = %d/%d     %d/%d = %d/%d" % (m, a, b, x, m, c, d, y, m), 400, 292, F, SUAVE, True)
    if SOMAR:
        s = x + y
        g = math.gcd(s, m)
        simples = " = %d/%d" % (s // g, m // g) if g > 1 and m // g > 1 else (" = %d" % (s // g) if m // g == 1 else "")
        texto("%d/%d + %d/%d = %d/%d + %d/%d = %d/%d%s" % (a, b, c, d, x, m, y, m, s, m, simples), 400, 335, FG, VERDE, True)
        inteiras = max(1, math.ceil(s / m))
        larg = min(360, 760 / inteiras)
        for p in range(inteiras):
            x0 = 400 - inteiras * larg / 2 + p * larg
            for i in range(m):
                pos = p * m + i
                r = pygame.Rect(x0 + i * (larg - 6) / m, 372, (larg - 6) / m + 1, 40)
                pygame.draw.rect(tela, AZUL if pos < x else LARANJA if pos < s else (255, 255, 255), r)
                if m <= 40:
                    pygame.draw.rect(tela, SUAVE, r, 1)
            pygame.draw.rect(tela, TINTA, (x0, 372, larg - 6, 40), 2)
        texto("cada traço preto é um inteiro", 400, 432, FP, SUAVE, True)
    quadro()
''')

prog('mat_dourado', 'Material dourado: somar com trocas', '🧱', 'Junte dois números e troque 10 peças por 1 da ordem seguinte.', '''
A = 278              # @param 0 999 "Primeiro número"
B = 145              # @param 0 999 "Segundo número"

passo = 0
usados = None


def pecas(valor, x0, y0, tipo, cor):
    for i in range(valor):
        if tipo == 0:          # placas (centenas)
            x, y = x0 + (i % 4) * 46, y0 + (i // 4) * 46
            pygame.draw.rect(tela, cor, (x, y, 40, 40))
            for k in range(1, 10):
                pygame.draw.line(tela, COR_FUNDO, (x + 4 * k, y), (x + 4 * k, y + 39))
                pygame.draw.line(tela, COR_FUNDO, (x, y + 4 * k), (x + 39, y + 4 * k))
        elif tipo == 1:        # barras (dezenas)
            x, y = x0 + (i % 10) * 16, y0 + (i // 10) * 46
            pygame.draw.rect(tela, cor, (x, y, 9, 40))
            for k in range(1, 10):
                pygame.draw.line(tela, COR_FUNDO, (x, y + 4 * k), (x + 8, y + 4 * k))
        else:                  # cubinhos (unidades)
            pygame.draw.rect(tela, cor, (x0 + (i % 10) * 16, y0 + (i // 10) * 16, 10, 10))


while True:
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_SPACE:      # próximo passo
            passo = (passo + 1) % 4
        if e.type == pygame.KEYDOWN and e.key == pygame.K_r:          # recomeçar
            passo = 0
    a, b = int(A), int(B)
    if usados != (a, b):
        usados, passo = (a, b), 0
    da = [a // 100, a // 10 % 10, a % 10]
    db = [b // 100, b // 10 % 10, b % 10]
    u = da[2] + db[2]
    d = da[1] + db[1] + u // 10
    c = da[0] + db[0] + d // 10
    tela.fill(COR_FUNDO)
    xs = (30, 320, 590)
    for k, nome in enumerate(("Centenas", "Dezenas", "Unidades")):
        texto(nome, xs[k] + 85, 60, F, SUAVE, True)
        pygame.draw.line(tela, LINHA, (xs[k] - 16, 50), (xs[k] - 16, 440), 2)
        resolvida = passo >= 3 - k
        if not resolvida:
            pecas(da[k], xs[k], 90, k, AZUL)
            pecas(db[k], xs[k], 270, k, LARANJA)
            total = None
            if k == 2 and passo == 0:
                pass
        else:
            total = (c, d, u)[k]
            pecas(total % 10 if k else total, xs[k], 90, k, VERDE)
            if k and total >= 10:
                texto("10 %s viraram 1 %s" % (("", "barras", "cubinhos")[k], ("", "placa", "barra")[k]), xs[k], 270, FP, VERMELHO)
                pygame.draw.circle(tela, VERMELHO, (xs[k] - 2, 79), 9)
                texto("+1", xs[k] + 12, 72, FP, VERMELHO)
        numero = "%d + %d" % (da[k], db[k]) if not resolvida else str(total % 10 if k else total)
        texto(numero, xs[k] + 85, 450, FG, VERDE if resolvida else TINTA, True)
    texto("%d + %d = %s" % (a, b, a + b if passo >= 3 else "?"), 14, 8, FG)
    dica = ["Espaço: juntar as unidades", "Espaço: juntar as dezenas", "Espaço: juntar as centenas", "Pronto! Espaço: ver de novo"][passo]
    texto(dica, 400, 494, F, SUAVE, True)
    quadro()
''')

prog('mat_euclides', 'MDC e MMC com quadrados', '📐', 'Euclides ladrilhando um retângulo com quadrados.', '''
A = 48               # @param 2 120 "Primeiro número"
B = 18               # @param 2 120 "Segundo número"

mostrados = 1
usados = None
while True:
    a, b = int(A), int(B)
    if usados != (a, b):
        usados, mostrados = (a, b), 1
        quadrados, contas = [], []
        x, y, w, h = 0, 0, a, b
        while w and h:
            lado = min(w, h)
            quadrados.append((x, y, lado))
            if w >= h:
                x, w = x + lado, w - lado
            else:
                y, h = y + lado, h - lado
        p, q = max(a, b), min(a, b)
        while q:
            contas.append("%d = %d × %d + %d" % (p, q, p // q, p % q))
            p, q = q, p % q
        mdc = p
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_SPACE:      # mais um quadrado
            mostrados += 1
        if e.type == pygame.KEYDOWN and e.key == pygame.K_t:          # mostrar todos
            mostrados = len(quadrados)
        if e.type == pygame.KEYDOWN and e.key == pygame.K_r:          # recomeçar
            mostrados = 1
    mostrados = min(mostrados, len(quadrados))
    esc = min(500 / a, 380 / b)
    ox, oy = 20, 60
    tela.fill(COR_FUNDO)
    lados = sorted({s for _, _, s in quadrados}, reverse=True)
    for i, (x, y, s) in enumerate(quadrados[:mostrados]):
        r = pygame.Rect(ox + x * esc, oy + y * esc, math.ceil(s * esc), math.ceil(s * esc))
        pygame.draw.rect(tela, CORES[lados.index(s) % len(CORES)], r)
        pygame.draw.rect(tela, COR_FUNDO, r, 2)
        if s * esc > 24:
            texto(s, r.centerx, r.centery, F, (255, 255, 255), True)
    pygame.draw.rect(tela, TINTA, (ox, oy, a * esc, b * esc), 2)
    texto("retângulo %d × %d" % (a, b), 20, 14, FG)
    texto("Algoritmo de Euclides", 560, 60, F, SUAVE)
    for i, l in enumerate(contas[:12]):
        texto(l, 560, 90 + i * 24, F)
    if mostrados == len(quadrados):
        texto("mdc(%d, %d) = %d   (o lado do menor quadrado)" % (a, b, mdc), 20, 455, F, VERDE)
        texto("mmc(%d, %d) = %d × %d ÷ %d = %d" % (a, b, a, b, mdc, a * b // mdc), 20, 482, F, VERDE)
    else:
        texto("Espaço: mais um quadrado · T: todos", 20, 468, F, SUAVE)
    quadro()
''')

prog('mat_dados', 'Soma de dois dados', '🎲', 'Muitos lançamentos contra a contagem dos 36 resultados.', '''
RITMO = 20           # @param 1 600 "Lançamentos por segundo"
JOGANDO = True       # @liga "Lançar sem parar"
TEORIA = True        # @liga "Mostrar o previsto pela contagem"
ZERAR = False        # @botao "Zerar"

contagem = [0] * 13
ultimo = (1, 1)
sel = 7
sobra = 0.0
dt = 0.0


def dado(x, y, v):
    pygame.draw.rect(tela, (255, 255, 255), (x, y, 56, 56), 0, 10)
    pygame.draw.rect(tela, TINTA, (x, y, 56, 56), 2, 10)
    pontos = {1: [(1, 1)], 2: [(0, 0), (2, 2)], 3: [(0, 0), (1, 1), (2, 2)], 4: [(0, 0), (2, 0), (0, 2), (2, 2)],
              5: [(0, 0), (2, 0), (1, 1), (0, 2), (2, 2)], 6: [(0, 0), (2, 0), (0, 1), (2, 1), (0, 2), (2, 2)]}
    for i, j in pontos[v]:
        pygame.draw.circle(tela, TINTA, (x + 14 + i * 14, y + 14 + j * 14), 5)


def lanca():
    global ultimo
    ultimo = (random.randint(1, 6), random.randint(1, 6))
    contagem[sum(ultimo)] += 1


while True:
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_SPACE:      # um lançamento
            lanca()
        if e.type == pygame.MOUSEBUTTONDOWN and e.button == 1 and e.pos[0] < 530 and e.pos[1] > 60:
            sel = max(2, min(12, (e.pos[0] - 30) // 44 + 2))
    if ZERAR:
        ZERAR = False
        contagem = [0] * 13
    if JOGANDO:
        sobra += RITMO * dt
        while sobra >= 1:
            lanca()
            sobra -= 1
    total = sum(contagem)
    tela.fill(COR_FUNDO)
    maior = max(max(contagem) / total if total else 0, 6 / 36) * 1.15
    for s in range(2, 13):
        x = 30 + (s - 2) * 44
        fr = contagem[s] / total if total else 0
        h = fr / maior * 350
        pygame.draw.rect(tela, LARANJA if s == sel else AZUL, (x, 440 - h, 36, h))
        texto(s, x + 18, 456, F, TINTA, True)
        texto("%.0f%%" % (100 * fr), x + 18, 430 - h, FP, SUAVE, True)
        if TEORIA:
            y = 440 - (6 - abs(s - 7)) / 36 / maior * 350
            pygame.draw.line(tela, VERMELHO, (x - 3, y), (x + 39, y), 3)
    dado(560, 50, ultimo[0])
    dado(640, 50, ultimo[1])
    texto("= %d" % sum(ultimo), 712, 64, FG)
    for i in range(1, 7):
        for j in range(1, 7):
            r = pygame.Rect(560 + (j - 1) * 34, 160 + (i - 1) * 30, 32, 28)
            pygame.draw.rect(tela, (255, 214, 150) if i + j == sel else (255, 255, 255), r, 0, 4)
            pygame.draw.rect(tela, LINHA, r, 1, 4)
            texto(i + j, r.centerx, r.centery, FP, TINTA, True)
    n = 6 - abs(sel - 7)
    texto("soma %d: %d de 36 = %.1f%%" % (sel, n, 100 * n / 36), 560, 360, F, LARANJA)
    texto("saiu %d vezes" % contagem[sel], 560, 384, F, SUAVE)
    texto("lançamentos: %d" % total, 14, 10, FG)
    texto("Clique numa barra para ver os pares · espaço: um lançamento", 14, 490, FP, SUAVE)
    dt = quadro()
''')

prog('mat_reta', 'Saltos na reta numérica', '🐸', 'Somar e subtrair inteiros como saltos na reta.', '''
A = -3               # @param -10 10 "Número inicial (a)"
B = 5                # @param -10 10 "Quanto saltar (b)"
OPERACAO = 0         # @opcoes "a + b|a − b" "Operação"
DE_NOVO = False      # @botao "Saltar de novo"

usados = None
t = 0.0
while True:
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_SPACE:      # saltar de novo
            t = 0.0
    a, b = int(A), int(B)
    if usados != (a, b, OPERACAO) or DE_NOVO:
        usados, t, DE_NOVO = (a, b, OPERACAO), 0.0, False
    passo = b if OPERACAO == 0 else -b
    fim = a + passo
    tela.fill(COR_FUNDO)

    def px(v):
        return 400 + v * 18.5

    pygame.draw.line(tela, TINTA, (15, 320), (785, 320), 2)
    for v in range(-20, 21):
        pygame.draw.line(tela, TINTA, (px(v), 314), (px(v), 326), 2 if v == 0 else 1)
        texto(v, px(v), 342, FP, VERMELHO if v < 0 else TINTA, True)
    sinal = 1 if passo >= 0 else -1
    feitos = min(abs(passo), int(t))
    for k in range(abs(passo)):
        if k > t:
            break
        frac = min(1.0, t - k)
        ini = a + k * sinal
        pts = [(px(ini + sinal * frac * i / 16), 320 - 55 * math.sin(math.pi * frac * i / 16)) for i in range(17)]
        pygame.draw.lines(tela, VERDE if sinal > 0 else VERMELHO, False, pts, 3)
    frac = t - int(t) if t < abs(passo) else 0
    pos = a + sinal * (feitos + frac)
    y = 320 - 55 * math.sin(math.pi * frac)
    pygame.draw.circle(tela, (70, 160, 70), (int(px(pos)), int(y - 14)), 13)
    for dx in (-6, 6):
        pygame.draw.circle(tela, (255, 255, 255), (int(px(pos) + dx), int(y - 24)), 5)
        pygame.draw.circle(tela, TINTA, (int(px(pos) + dx), int(y - 24)), 2)
    pygame.draw.circle(tela, AZUL, (int(px(a)), 320), 7)
    nb = "(%d)" % b if b < 0 else "%d" % b
    pronto = t >= abs(passo)
    texto("%d %s %s = %s" % (a, "+" if OPERACAO == 0 else "−", nb, fim if pronto else "?"), 400, 90, FG, centro=True)
    texto("%d salto%s para a %s" % (abs(passo), "" if abs(passo) == 1 else "s", "direita" if passo >= 0 else "esquerda"), 400, 130, F, SUAVE, True)
    if OPERACAO == 1:
        texto("Subtrair %s é o mesmo que somar o oposto: %d + %s" % (nb, a, "(%d)" % -b if -b < 0 else -b), 400, 420, F, ROXO, True)
    t += quadro() * 2.5
''')

prog('mat_figurados', 'Somas que viram figuras', '🔵', '1+2+…+n, os ímpares e o truque de Gauss em bolinhas.', '''
N = 6                # @param 1 14 "Até n"
FIGURA = 0           # @opcoes "Triangulares: 1+2+…+n|Gauss: dois triângulos|Ímpares: 1+3+5+…" "Figura"
AUTOMATICO = True    # @liga "Montar aos poucos"

t = 0.0
usados = None
while True:
    for e in eventos():
        if e.type == pygame.KEYDOWN and e.key == pygame.K_SPACE:      # montar de novo
            t = 0.0
    n = int(N)
    if usados != (n, FIGURA):
        usados, t = (n, FIGURA), 0.0
    ate = min(n, int(t) + 1) if AUTOMATICO else n
    p = min(40, 370 // (n + 1))
    raio = max(4, p // 2 - 3)
    tela.fill(COR_FUNDO)

    def bola(col, lin, cor, x0):
        pygame.draw.circle(tela, cor, (int(x0 + col * p), int(75 + lin * p)), raio)

    if FIGURA == 0:
        x0 = 400 - (n - 1) * p / 2
        for i in range(ate):
            for j in range(i + 1):
                bola(j, i, CORES[i % len(CORES)], x0)
        soma = ate * (ate + 1) // 2
        conta = " + ".join(str(i) for i in range(1, ate + 1)) if ate <= 9 else "1 + 2 + … + %d" % ate
    elif FIGURA == 1:
        x0 = 400 - n * p / 2
        for i in range(n):
            for j in range(i + 1):
                bola(j, i, AZUL, x0)
            if i < ate:
                for j in range(i + 1, n + 1):
                    bola(j, i, LARANJA, x0)
        soma = n * (n + 1) // 2
        conta = "dois triângulos formam %d × %d = %d bolinhas; cada um tem %d" % (n, n + 1, n * (n + 1), soma)
    else:
        x0 = 400 - (n - 1) * p / 2
        for i in range(ate):
            for k in range(2 * i + 1):
                col, lin = (k, i) if k <= i else (i, 2 * i - k)
                bola(col, lin, CORES[i % len(CORES)], x0)
        soma = ate * ate
        conta = " + ".join(str(2 * i + 1) for i in range(ate)) if ate <= 9 else "1 + 3 + … + %d" % (2 * ate - 1)
    texto(conta + ("" if FIGURA == 1 else " = %d" % soma), 400, 470, F if FIGURA == 1 else FG, centro=True)
    formula = ("n(n+1)/2", "1 + 2 + … + %d = %d × %d ÷ 2 = %d" % (n, n, n + 1, n * (n + 1) // 2), "n²")[FIGURA]
    if FIGURA == 0:
        formula = "n(n+1)/2 = %d × %d ÷ 2 = %d" % (ate, ate + 1, soma)
    elif FIGURA == 2:
        formula = "n² = %d² = %d" % (ate, soma)
    texto(formula, 400, 28, FG, VERDE, True)
    texto("Espaço: montar de novo", 14, 498, FP, SUAVE)
    t += quadro() * 1.6
''')


def registra(add):
    for id_, nome, icone, desc, corpo in PROGRAMAS:
        add(id_, nome, icone, desc, CABECALHO % nome + corpo.strip('\n'), grupo=GRUPO)
