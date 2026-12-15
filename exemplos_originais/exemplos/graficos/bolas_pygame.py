# wgeo: pygame
import pygame, random
pygame.init()
tela = pygame.display.set_mode((900, 560))
pygame.display.set_caption('Bolas quicando')
relogio = pygame.time.Clock()
G, REST = 900.0, 0.85
bolas = [[random.randint(60, 840), random.randint(40, 200), random.uniform(-200, 200), 0.0, random.randint(12, 26), (random.randint(60, 230), random.randint(60, 230), random.randint(60, 230))] for _ in range(8)]
rodando = True
while rodando:
    dt = relogio.tick(60) / 1000
    for ev in pygame.event.get():
        if ev.type == pygame.QUIT or (ev.type == pygame.KEYDOWN and ev.key == pygame.K_ESCAPE):
            rodando = False
        elif ev.type == pygame.MOUSEBUTTONDOWN:
            bolas.append([ev.pos[0], ev.pos[1], random.uniform(-250, 250), -200.0, random.randint(12, 26), (200, 80, 80)])
    tela.fill((250, 250, 247))
    for b in bolas:
        b[3] += G * dt; b[0] += b[2] * dt; b[1] += b[3] * dt
        if b[1] + b[4] > 540: b[1] = 540 - b[4]; b[3] *= -REST
        if b[0] < b[4] or b[0] > 900 - b[4]: b[2] *= -1; b[0] = min(max(b[0], b[4]), 900 - b[4])
        pygame.draw.circle(tela, b[5], (int(b[0]), int(b[1])), b[4])
    pygame.draw.line(tela, (60, 60, 60), (0, 540), (900, 540), 3)
    pygame.display.flip()
pygame.quit()
