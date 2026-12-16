/* LRender — modelos com os elementos de matemática avançada, geometria dinâmica e máscara. Entram na mesma galeria de
   modelos.js; é só abrir e trocar fórmulas e textos. */
(() => {
  'use strict';
  const LR = window.LR;
  const T = (tipo, ini, dur, params, extra) => {
    const c = LR.novoClipe(tipo, 'V2', ini, Object.assign({ dur }, extra || {})); Object.assign(c.params, params || {}); return c;
  };
  const titulo = (texto, dur, y) => T('texto', 0.1, dur, { texto, tam: 62 }, { y: y == null ? -465 : y });
  const formula = (latex, ini, dur, extra) => T('formula', ini, dur, { latex, tam: 54 }, Object.assign({ y: 455 }, extra || {}));
  const um = (id, grupo, icone, nome, desc, dur, clipes) => ({ id, grupo, icone, nome, desc, build: () => ({ clipes: clipes(dur) }) });

  LR.MODELOS.push(
    um('mat-rosa', 'Curvas e superfícies', '🌀', 'Curva paramétrica em flor', 'Um ponto percorre a curva enquanto ela é desenhada.', 8, (d) => [
      titulo('Curva paramétrica', d), T('parametrica', 0.3, d - 0.3, { larg: 760 }, { y: -5 }),
      formula('x=\\cos t\\,(1+\\tfrac12\\cos 5t),\\quad y=\\sin t\\,(1+\\tfrac12\\cos 5t)', 1, d - 1)]),
    um('mat-lemniscata', 'Curvas e superfícies', '∞', 'Lemniscata (curva implícita)', 'A curva em forma de oito, escrita como F(x, y) = 0.', 7, (d) => [
      titulo('Lemniscata de Bernoulli', d), T('implicita', 0.3, d - 0.3, { larg: 1150 }, { y: -5 }), formula('(x^2+y^2)^2=8\\,(x^2-y^2)', 1, d - 1)]),
    um('mat-cortes', 'Curvas e superfícies', '◎', 'Quantas vezes se cortam?', 'Um círculo que cresce e uma cúbica: duas curvas implícitas com parâmetro.', 9, (d) => [
      titulo('Quantas vezes se cortam?', d), T('implicita', 0.3, d - 0.3, { eq: 'x^2 + y^2 = a^2; y = x^3 - 2*x', a0: 0.5, a1: 2.2, larg: 1100 }, { y: -5 }),
      formula('x^2+y^2=a^2 \\qquad y=x^3-2x', 1, d - 1)]),
    um('mat-ondas', 'Curvas e superfícies', '⛰', 'Superfície de ondas', 'z = sen x · cos y girando.', 8, (d) => [
      titulo('Uma superfície de ondas', d), T('superficie', 0.3, d - 0.3, { larg: 1150 }, { y: 10 }), formula('z=\\sin x\\,\\cos y', 1, d - 1)]),
    um('mat-sela', 'Curvas e superfícies', '🏇', 'Sela (ponto de sela)', 'z = x² − y²: máximo numa direção, mínimo na outra.', 8, (d) => [
      titulo('Ponto de sela', d), T('superficie', 0.3, d - 0.3, { f: 'x^2 - y^2', xmin: -2, xmax: 2, ymin: -2, ymax: 2, achatar: 0.5, larg: 950 }, { y: 0 }), formula('z=x^2-y^2', 1, d - 1)]),
    um('mat-campo', 'Curvas e superfícies', '⇉', 'Campo de vetores que gira', 'As setas aparecem varrendo o plano.', 7, (d) => [
      titulo('Campo de rotação', d), T('campovet', 0.3, d - 0.3, { larg: 870 }, { y: -5 }), formula('F(x,y)=(-y,\\;x)', 1, d - 1)]),

    um('geo-tales', 'Geometria', '📐', 'Ângulo no semicírculo (Tales)', 'O vértice passeia pelo círculo e o ângulo continua reto.', 9, (d) => [
      titulo('O ângulo que não muda', d), T('geometria', 0.3, d - 0.3, {}, { y: 10 }), T('legenda', 4, d - 4, { texto: 'Todo ângulo inscrito num semicírculo é reto' }, { y: 455 })]),
    um('geo-circunscrito', 'Geometria', '◯', 'Triângulo: altura e círculo circunscrito', 'Construção passo a passo: altura, mediatrizes e circuncentro.', 9, (d) => [
      titulo('Altura e círculo circunscrito', d), T('geometria', 0.3, d - 0.3, { codigo: 'A = ponto(-3, -2)\nB = ponto(3, -2)\nC = ponto(-1.6, 2)\nc = segmento(A, B)\na = segmento(B, C)\nb = segmento(C, A)\nH = projecao(C, c)\nh = segmento(C, H) #ff9a3c\nangulo(C, H, B) #ff9a3c\nM = medio(A, B)\nN = medio(B, C)\nm1 = perpendicular(M, c) oculto\nm2 = perpendicular(N, a) oculto\nO = intersecao(m1, m2)\nk = circulo(O, A) #3ddc97', ymin: -4, ymax: 4, larg: 900 }, { y: 40 })]),

    um('mat-matriz', 'Álgebra e dados', '▦', 'Matriz preenchida célula a célula', 'A diagonal fica em destaque.', 6, (d) => [
      titulo('Diagonal principal', d, -330), T('matriz', 0.3, d - 0.3, {}, { escala: 2 })]),
    um('mat-grafo', 'Álgebra e dados', '🕸', 'Árvore com um caminho em destaque', 'Vértices e arestas aparecem e o caminho acende.', 7, (d) => [
      titulo('Um caminho na árvore', d), T('grafo', 0.3, d - 0.3, {}, { y: 30, escala: 1.5 })]),
    um('mat-normal', 'Álgebra e dados', '🔔', 'Curva normal e a regra dos 68%', 'A área entre −1 e 1 é pintada.', 7, (d) => [
      titulo('Um desvio-padrão', d), T('distribuicao', 0.3, d - 0.3, {}, { y: 0, escala: 1.3 }), T('legenda', 3, d - 3, { texto: 'Cerca de 68% dos valores ficam a até um desvio da média' }, { y: 455 })]),
    um('mat-complexo', 'Álgebra e dados', 'ℂ', 'Números no plano complexo', 'Três números como setas a partir da origem.', 7, (d) => [
      titulo('O plano complexo', d), T('complexo', 0.3, d - 0.3, {}, { y: 30 })]),

    um('efeito-revelar', 'Efeitos', '🔍', 'Fórmula revelada por um círculo', 'A máscara abre do centro e mostra a identidade de Euler.', 6, (d) => [
      T('formula', 0.2, d - 0.2, { latex: 'e^{i\\pi}+1=0', tam: 160 }, { mascara: { forma: 'círculo', tam: 800, cx: 50, cy: 50, anim: 'abrir na entrada', dAnim: 2.5 } }),
      T('legenda', 3, d - 3, { texto: 'A identidade de Euler' }, { y: 330 })]),
  );
})();
