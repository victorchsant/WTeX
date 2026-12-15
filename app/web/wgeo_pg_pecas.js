/* WTeX — Wgeometry, Simulação > Pygame: "peças prontas" para montar o menu e os recursos de um programa sem escrever tudo, e o modelo de
   programa organizado em seções numeradas. Cada peça diz o que vai em cada seção; inserir coloca cada parte no lugar certo, também em
   programas que não têm as seções (aí o lugar é achado pelo laço principal). Aqui são só funções de texto. */
(function (T) {
  'use strict';
  const MARCAS = {
    importacoes: '# ═══ 1. IMPORTAÇÕES ═══', controles: '# ═══ 2. CONTROLES (viram o menu ao lado) ═══', janela: '# ═══ 3. JANELA ═══',
    estado: '# ═══ 4. ESTADO (o que muda com o tempo) ═══', funcoes: '# ═══ 5. FUNÇÕES ═══', laco: '# ═══ 6. LAÇO PRINCIPAL ═══',
    eventos: '        # ── 6a. eventos (teclas e mouse) ──', atualiza: '    # ── 6b. atualização (a física, a lógica) ──', desenho: '    # ── 6c. desenho ──'
  };

  /* {n} = número que ainda não está em uso no programa */
  const PECAS = [
    { id: 'deslizante', grupo: 'Menu ao lado', nome: 'Controle deslizante', desc: 'Um número que muda ao vivo.', usa: 'VALOR{n}',
      controles: 'VALOR{n} = 5.0   # @param 0 10 "Valor {n}"' },
    { id: 'cor', grupo: 'Menu ao lado', nome: 'Seletor de cor', desc: 'Uma cor que muda ao vivo.', usa: 'COR_{n}', controles: 'COR_{n} = (80, 170, 255)   # @cor "Cor {n}"' },
    { id: 'chave', grupo: 'Menu ao lado', nome: 'Chave liga/desliga', desc: 'Vale True ou False.', usa: 'LIGA{n}', controles: 'LIGA{n} = True   # @liga "Opção {n}"' },
    { id: 'lista', grupo: 'Menu ao lado', nome: 'Lista de opções', desc: 'A constante vale 0, 1, 2…', usa: 'TIPO{n}', controles: 'TIPO{n} = 0   # @opcoes "Círculo|Quadrado|Triângulo" "Forma {n}"' },
    { id: 'botao', grupo: 'Menu ao lado', nome: 'Botão de ação', desc: 'Faz algo quando você clica.', usa: 'ACAO{n}',
      controles: 'ACAO{n} = False   # @botao "Fazer algo {n}"',
      atualiza: 'if ACAO{n}:                      # o botão do menu foi clicado\n    ACAO{n} = False              # (volta a False para poder clicar de novo)\n    print("botão {n}")           # troque pela sua ação' },
    { id: 'grupo', grupo: 'Menu ao lado', nome: 'Título de grupo', desc: 'Separa os controles que vêm depois.', controles: '# @grupo "Novo grupo"' },

    { id: 'texto', grupo: 'Na tela do programa', nome: 'Texto na tela', desc: 'Função escreve(texto, x, y) para mostrar valores.', unica: 'def escreve(',
      funcoes: 'def escreve(texto, x, y, cor=(235, 235, 240), tamanho=18):\n    """mostra um texto na posição (x, y)"""\n    fonte = pygame.font.SysFont("segoeui,arial", tamanho)\n    tela.blit(fonte.render(str(texto), True, cor), (x, y))',
      desenho: 'escreve("tempo ligado: %.1f s" % (pygame.time.get_ticks() / 1000), 12, 12)' },
    { id: 'menu', grupo: 'Na tela do programa', nome: 'Menu dentro do programa', desc: 'Botões desenhados na janela (tecla M esconde). Edite a lista MENU.', unica: 'def desenha_menu(',
      estado: '# cada linha do menu: (texto do botão, nome da ação). Para criar um botão, acrescente uma linha aqui e um "elif" em acao_menu.\nMENU = [("Pausar / continuar", "pausa"), ("Reiniciar", "reinicia"), ("Mais rápido", "rapido"), ("Sair", "sair")]\nmenu_visivel = True\nbotoes_do_menu = []',
      funcoes: 'def acao_menu(nome):\n    """o que cada botão do menu faz"""\n    global pausado\n    if nome == "pausa":\n        pausado = not pausado\n    elif nome == "reinicia":\n        print("reiniciar: coloque aqui os valores iniciais")\n    elif nome == "rapido":\n        print("mais rápido")\n    elif nome == "sair":\n        pygame.event.post(pygame.event.Event(pygame.QUIT))\n\n\ndef desenha_menu():\n    """desenha os botões no canto de cima, à direita, e guarda o retângulo de cada um para os cliques"""\n    botoes_do_menu.clear()\n    if not menu_visivel:\n        return\n    fonte = pygame.font.SysFont("segoeui,arial", 16)\n    mouse = pygame.mouse.get_pos()\n    for i, (rotulo, nome) in enumerate(MENU):\n        caixa = pygame.Rect(tela.get_width() - 190, 12 + 40 * i, 178, 32)\n        pygame.draw.rect(tela, (80, 130, 220) if caixa.collidepoint(mouse) else (45, 55, 80), caixa, border_radius=8)\n        t = fonte.render(rotulo, True, (240, 244, 250))\n        tela.blit(t, (caixa.centerx - t.get_width() / 2, caixa.centery - t.get_height() / 2))\n        botoes_do_menu.append((caixa, nome))',
      eventos: 'if ev.type == pygame.KEYDOWN and ev.key == pygame.K_m:   # esconde / mostra o menu\n    menu_visivel = not menu_visivel\nif ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:\n    for caixa, nome in botoes_do_menu:\n        if caixa.collidepoint(ev.pos):\n            acao_menu(nome)',
      desenho: 'desenha_menu()', precisa: 'pausa' },

    { id: 'pausa', grupo: 'Teclado e mouse', nome: 'Pausar com Espaço', desc: 'Cria a variável pausado.', unica: 'pausado =', estado: 'pausado = False',
      eventos: 'if ev.type == pygame.KEYDOWN and ev.key == pygame.K_SPACE:   # pausa\n    pausado = not pausado' },
    { id: 'setas', grupo: 'Teclado e mouse', nome: 'Mover com as setas', desc: 'Um ponto que anda com o teclado.', usa: 'jogador{n}',
      controles: 'VELOCIDADE{n} = 220   # @param 20 600 "Velocidade do ponto {n}"', estado: 'jogador{n} = [200.0, 200.0]',
      atualiza: 'teclas = pygame.key.get_pressed()\njogador{n}[0] += (teclas[pygame.K_RIGHT] - teclas[pygame.K_LEFT]) * VELOCIDADE{n} * dt   # anda para os lados\njogador{n}[1] += (teclas[pygame.K_DOWN] - teclas[pygame.K_UP]) * VELOCIDADE{n} * dt     # sobe e desce',
      desenho: 'pygame.draw.circle(tela, (255, 190, 60), (int(jogador{n}[0]), int(jogador{n}[1])), 12)' },
    { id: 'arrastar', grupo: 'Teclado e mouse', nome: 'Arrastar com o mouse', desc: 'Um disco que você pega e solta.', usa: 'disco{n}',
      estado: 'disco{n} = [320.0, 240.0]\nsegurando{n} = False',
      eventos: 'if ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1 and math.dist(ev.pos, disco{n}) < 24:\n    segurando{n} = True\nif ev.type == pygame.MOUSEBUTTONUP:\n    segurando{n} = False',
      atualiza: 'if segurando{n}:\n    disco{n} = list(pygame.mouse.get_pos())', desenho: 'pygame.draw.circle(tela, (120, 220, 150), (int(disco{n}[0]), int(disco{n}[1])), 24)' },
    { id: 'foto', grupo: 'Teclado e mouse', nome: 'Salvar imagem (tecla S)', desc: 'Grava a tela num PNG.', unica: 'captura_%d.png',
      eventos: 'if ev.type == pygame.KEYDOWN and ev.key == pygame.K_s:   # salva a imagem\n    pygame.image.save(tela, "captura_%d.png" % pygame.time.get_ticks())' },

    { id: 'rastro', grupo: 'Visualização', nome: 'Rastro', desc: 'Linha por onde o mouse (ou um objeto) passou.', usa: 'rastro{n}',
      controles: 'TAMANHO_RASTRO{n} = 80   # @param 2 400 "Tamanho do rastro {n}"', estado: 'rastro{n} = []',
      atualiza: 'rastro{n}.append(pygame.mouse.get_pos())   # troque pela posição do seu objeto\ndel rastro{n}[:-int(TAMANHO_RASTRO{n})]', desenho: 'if len(rastro{n}) > 1:\n    pygame.draw.lines(tela, (140, 170, 255), False, rastro{n}, 2)' },
    { id: 'grafico', grupo: 'Visualização', nome: 'Gráfico ao vivo', desc: 'Um gráfico que cresce com o tempo.', usa: 'dados{n}',
      estado: 'dados{n} = []',
      funcoes: 'def grafico{n}(dados, caixa, cor=(90, 220, 255)):\n    """desenha a lista de números dentro do retângulo caixa"""\n    pygame.draw.rect(tela, (24, 30, 48), caixa, border_radius=8)\n    if len(dados) < 2:\n        return\n    menor, maior = min(dados), max(dados)\n    faixa = (maior - menor) or 1.0\n    pontos = [(caixa.x + 6 + i * (caixa.w - 12) / (len(dados) - 1), caixa.bottom - 6 - (v - menor) / faixa * (caixa.h - 12)) for i, v in enumerate(dados)]\n    pygame.draw.lines(tela, cor, False, pontos, 2)',
      atualiza: 'dados{n}.append(math.sin(pygame.time.get_ticks() / 400))   # troque pelo valor que quer acompanhar\ndel dados{n}[:-240]', desenho: 'grafico{n}(dados{n}, pygame.Rect(12, tela.get_height() - 132, 300, 120))' },
    { id: 'vetor', grupo: 'Visualização', nome: 'Vetor (seta)', desc: 'Função seta(a, b, cor, rótulo).', unica: 'def seta(',
      funcoes: 'def seta(a, b, cor, rotulo=""):\n    """seta de a até b, com um texto na ponta"""\n    tamanho = math.dist(a, b)\n    if tamanho < 3:\n        return\n    ux, uy = (b[0] - a[0]) / tamanho, (b[1] - a[1]) / tamanho\n    pygame.draw.line(tela, cor, a, (b[0] - ux * 8, b[1] - uy * 8), 3)\n    pygame.draw.polygon(tela, cor, [b, (b[0] - ux * 12 - uy * 6, b[1] - uy * 12 + ux * 6), (b[0] - ux * 12 + uy * 6, b[1] - uy * 12 - ux * 6)])\n    if rotulo:\n        tela.blit(pygame.font.SysFont("segoeui,arial", 15).render(rotulo, True, cor), (b[0] + 8, b[1] - 8))',
      desenho: 'centro = (tela.get_width() / 2, tela.get_height() / 2)\nseta(centro, pygame.mouse.get_pos(), (255, 150, 80), "%.0f px" % math.dist(centro, pygame.mouse.get_pos()))' },
    { id: 'fps', grupo: 'Visualização', nome: 'Quadros por segundo', desc: 'Para ver se o programa está leve.', unica: 'relogio.get_fps()',
      desenho: 'tela.blit(pygame.font.SysFont("consolas", 14).render("%.0f quadros/s" % relogio.get_fps(), True, (150, 160, 180)), (tela.get_width() - 120, tela.get_height() - 24))' }
  ];
  const peca = id => PECAS.find(p => p.id === id);

  /** o programa de partida, organizado em seções */
  function estrutura(titulo) {
    const nome = String(titulo || 'Meu programa').replace(/["\\\n]/g, '').trim() || 'Meu programa';
    return `# ${nome}
# Como o código está organizado (use o "Mapa do código", ao lado, para pular entre as partes):
#   1. importações   2. controles (viram o menu)   3. janela   4. estado   5. funções   6. laço principal: eventos → atualização → desenho

${MARCAS.importacoes}
import math
import sys

import pygame

${MARCAS.controles}
# Constante em MAIÚSCULAS vira controle. Anotações: @param min max "Rótulo" · @cor · @liga · @opcoes "A|B" · @botao · @grupo "Título"
# @grupo "Bola"
RAIO = 18   # @param 4 60 "Raio"
RAPIDEZ = 260   # @param 0 800 "Rapidez"
COR_BOLA = (80, 170, 255)   # @cor "Cor da bola"
# @grupo "Tela"
COR_FUNDO = (14, 18, 32)   # @cor "Cor do fundo"

${MARCAS.janela}
pygame.init()
LARGURA, ALTURA = 900, 580
tela = pygame.display.set_mode((LARGURA, ALTURA))
pygame.display.set_caption("${nome}")
relogio = pygame.time.Clock()

${MARCAS.estado}
bola = [LARGURA / 2, ALTURA / 2]
direcao = [0.8, 0.6]
pausado = False

${MARCAS.funcoes}
def mover_bola(dt):
    """anda e quica nas bordas da janela"""
    for k, limite in ((0, LARGURA), (1, ALTURA)):
        bola[k] += direcao[k] * RAPIDEZ * dt
        if bola[k] < RAIO or bola[k] > limite - RAIO:
            bola[k] = max(RAIO, min(limite - RAIO, bola[k]))
            direcao[k] = -direcao[k]

${MARCAS.laco}
while True:
    dt = min(relogio.tick(60) / 1000.0, 0.05)   # segundos desde o quadro anterior
    for ev in pygame.event.get():
        if ev.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if ev.type == pygame.KEYDOWN and ev.key == pygame.K_SPACE:   # pausa
            pausado = not pausado
${MARCAS.eventos}
${MARCAS.atualiza}
    if not pausado:
        mover_bola(dt)
${MARCAS.desenho}
    tela.fill(COR_FUNDO)
    pygame.draw.circle(tela, COR_BOLA, (int(bola[0]), int(bola[1])), int(RAIO))
    pygame.display.flip()
`;
  }

  /* ------------------------------------------------------------------ inserir */
  const linhasDe = s => s.replace(/\r\n/g, '\n').split('\n');
  const recua = (txt, n) => txt.split('\n').map(l => (l ? ' '.repeat(n) + l : l));
  /** número livre para os nomes da peça */
  function numeroLivre(codigo, p) {
    if (!p.usa) return 1;
    for (let n = 1; n < 100; n++) if (!new RegExp('\\b' + p.usa.replace('{n}', n) + '\\b').test(codigo)) return n;
    return 100;
  }
  /** acha o laço principal: {inicio, forEv, flip, recuo do laço, recuo dos eventos, variável do evento} (índices de linha) */
  function laco(L) {
    const forEv = L.findIndex(l => /^\s*for\s+\w+\s+in\s+pygame\.event\.get\(\)\s*:/.test(l)); if (forEv < 0) return null;
    const recuoFor = L[forEv].match(/^\s*/)[0].length, v = L[forEv].match(/for\s+(\w+)\s+in/)[1];
    let inicio = forEv; while (inicio >= 0 && !(/^\s*while\b/.test(L[inicio]) && L[inicio].match(/^\s*/)[0].length < recuoFor)) inicio--;
    let fimEv = forEv + 1; while (fimEv < L.length && (!L[fimEv].trim() || L[fimEv].match(/^\s*/)[0].length > recuoFor)) fimEv++;
    const corpoEv = L.slice(forEv + 1, fimEv).find(l => l.trim() && !l.trim().startsWith('#'));
    const flip = L.findIndex((l, i) => i > forEv && /pygame\.display\.(flip|update)\s*\(/.test(l) && l.match(/^\s*/)[0].length === recuoFor);
    return { inicio, forEv, fimEv, flip, recuo: recuoFor, recuoEv: corpoEv ? corpoEv.match(/^\s*/)[0].length : recuoFor + 4, v };
  }
  /** índice onde a parte entra; null = não achei lugar */
  function lugar(L, parte) {
    const acha = m => L.findIndex(l => l.trim() === m.trim());
    const antesDe = i => { let k = i; while (k > 0 && !L[k - 1].trim()) k--; return k; };          // sem deixar linhas em branco no meio
    const lp = laco(L);
    if (parte === 'controles') {
      const m = acha(MARCAS.janela); if (m >= 0) return { i: antesDe(m), recuo: 0 };
      let i = L.findIndex(l => /^pygame\.init\(\)|^(LARGURA|WIDTH|W)\b.*=/.test(l)); if (i < 0) i = L.reduce((u, l, k) => (/^(import|from)\s/.test(l) ? k + 1 : u), 0); return { i, recuo: 0 };
    }
    if (parte === 'estado' || parte === 'funcoes') {
      const m = acha(parte === 'estado' ? MARCAS.funcoes : MARCAS.laco); if (m >= 0) return { i: antesDe(m), recuo: 0 };
      if (!lp || lp.inicio < 0 || L[lp.inicio].match(/^\s*/)[0].length !== 0) return null;          // laço dentro de uma função: não dá para adivinhar
      return { i: lp.inicio, recuo: 0 };
    }
    if (!lp) return null;
    if (parte === 'eventos') { const m = acha(MARCAS.atualiza); return { i: m > lp.forEv ? m : lp.fimEv, recuo: lp.recuoEv, v: lp.v }; }
    if (parte === 'atualiza') {
      const m = acha(MARCAS.desenho); if (m > lp.forEv) return { i: m, recuo: lp.recuo };
      const fill = L.findIndex((l, i) => i >= lp.fimEv && /\.fill\(/.test(l) && l.match(/^\s*/)[0].length === lp.recuo);
      return fill >= 0 ? { i: fill, recuo: lp.recuo } : lp.flip >= 0 ? { i: lp.flip, recuo: lp.recuo } : null;
    }
    return lp.flip >= 0 ? { i: lp.flip, recuo: lp.recuo } : null;
  }
  /** insere a peça; {codigo, avisos[], linha da primeira inserção} */
  function insere(codigo, id, jaPedidas) {
    const p = peca(id), feitas = jaPedidas || new Set(), avisos = []; let cod = codigo.replace(/\r\n/g, '\n'), primeira = 0;
    if (!p || feitas.has(id)) return { codigo: cod, avisos, linha: 0 };
    feitas.add(id);
    if (p.unica && cod.includes(p.unica)) return { codigo: cod, avisos: [p.nome + ': o programa já tem.'], linha: 0 };
    if (p.precisa) { const r = insere(cod, p.precisa, feitas); cod = r.codigo; }
    const n = numeroLivre(cod, p), tela = (cod.match(/^\s*(\w+)\s*=\s*pygame\.display\.set_mode/m) || [0, 'tela'])[1], relogio = (cod.match(/^\s*(\w+)\s*=\s*pygame\.time\.Clock\(\)/m) || [0, ''])[1];
    const adapta = s => s.replace(/\{n\}/g, n).replace(/\btela\b(?=\.|, )/g, tela).replace(/\(tela, /g, '(' + tela + ', ').replace(/\brelogio\b/g, relogio || 'relogio');
    // tudo ou nada: se alguma parte não tem lugar, nada é mexido
    const partes = ['controles', 'estado', 'funcoes', 'eventos', 'atualiza', 'desenho'].filter(k => p[k]);
    const semLugar = partes.filter(k => !lugar(linhasDe(cod), k));
    if (semLugar.length) return { codigo: codigo, avisos: [p.nome + ': não achei o laço principal deste programa (precisa de "for ev in pygame.event.get():" e "pygame.display.flip()").'], linha: 0 };
    partes.forEach(k => {
      const L = linhasDe(cod), onde = lugar(L, k);
      let txt = adapta(p[k]);
      if (k === 'eventos') {
        if (onde.v !== 'ev') txt = txt.replace(/\bev\./g, onde.v + '.');
      }
      let bloco = recua(txt, onde.recuo);
      if (k === 'funcoes') bloco = [''].concat(bloco, ['']);
      L.splice(onde.i, 0, ...bloco); cod = L.join('\n');
      if (!primeira) primeira = onde.i + 1 + (k === 'funcoes' ? 1 : 0);
    });
    // o que as peças usam
    if (/\bmath\./.test(cod) && !/^\s*import\s+.*\bmath\b/m.test(cod)) cod = cod.replace(/^(import |from )/m, 'import math\n$1');
    if (/\brelogio\./.test(cod) && !/\brelogio\s*=/.test(cod)) avisos.push('Esta peça usa o relógio: crie "relogio = pygame.time.Clock()".');
    if (/\bdt\b/.test(p.atualiza || '') && !/^\s*dt\s*=/m.test(cod)) {          // programas sem o passo de tempo: cria antes dos eventos
      const L = linhasDe(cod), lp = laco(L); if (lp) { L.splice(lp.forEv, 0, ' '.repeat(lp.recuo) + 'dt = 1 / 60   # segundos por quadro'); cod = L.join('\n'); }
    }
    return { codigo: cod, avisos, linha: primeira };
  }

  T.wpecas = { PECAS, MARCAS, estrutura, insere };
})(window.WTeX);
