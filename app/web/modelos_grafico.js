/* WTeX — modelos prontos do formato Gráfico (Wgeometry): diagramas, matemática, geometria dinâmica, funções, 3D, código TikZ e matplotlib.
   Cada modelo cria uma guia nova de arquivo (.wgeo, .wfun, .w3d, .tikz ou .py) já preenchida e pronta para editar. */
(function (T) {
  'use strict';
  if (!T.galeria) return;
  /* ------------------------------------------------------------ construtores dos desenhos (.wgeo) */
  const S0 = { stroke: '#000000', fill: '', fop: 0.3, w: 0.8, dash: '', tip: '', size: 'normalsize', anchor: 'center', rot: 0, closed: false, expr: 'sin(x)', a: -3, b: 3, grade: false };
  let k = 0; const nid = () => 'm' + (++k + Math.random().toString(36).slice(2, 5));
  const est = o => Object.assign({}, S0, o || {});
  const no = (cx, cy, w, h, texto, forma, s) => ({ id: nid(), t: 'node', pts: [[cx - w / 2, cy - h / 2], [cx + w / 2, cy + h / 2]], s: est(Object.assign({ forma: forma || 'box' }, s)), texto });
  const lig = (a, b, texto, s) => ({ id: nid(), t: 'conn', pts: [], s: est(Object.assign({ tip: '->' }, s)), texto: texto || '', de: a.id, para: b.id });
  const tx = (x, y, texto, s) => ({ id: nid(), t: 'text', pts: [[x, y]], s: est(s), texto });
  const forma = (t, pts, s) => ({ id: nid(), t, pts, s: est(s), texto: '' });
  const wgeo = formas => JSON.stringify({ v: 1, id: nid(), formas, estilo: S0 });
  const COR = { azul: '#1565c0', laranja: '#ef6c00', verde: '#2e7d32', vermelho: '#c62828', roxo: '#6a1b9a' };

  const M = [];
  const add = (grupo, icone, nome, desc, tipo, conteudo, dica) => M.push({ id: 'g' + M.length, grupo, icone, nome, desc, tipo, conteudo, dica });

  /* ---- diagramas ---- */
  add('Diagramas', '🔀', 'Fluxograma com decisão', 'Início, entrada, decisão (sim/não), dois caminhos e fim.', 'wgeo', () => {
    const a = no(0, 8, 3.4, 1.2, 'Início', 'oval'), b = no(0, 6, 3.6, 1.2, 'Ler $x$', 'round'), c = no(0, 3.4, 4.6, 2.4, '$x>0$?', 'diamond'), d = no(5.5, 3.4, 4.2, 1.4, 'Calcular $\\sqrt{x}$'), e = no(-5.5, 3.4, 4.2, 1.4, 'Mostrar erro'), f = no(0, 0.4, 3.4, 1.2, 'Fim', 'oval');
    return wgeo([a, b, c, d, e, f, lig(a, b), lig(b, c), lig(c, d, 'sim'), lig(c, e, 'não'), lig(d, f), lig(e, f)]);
  });
  add('Diagramas', '🏢', 'Organograma', 'Três níveis: diretoria, gerências e equipes.', 'wgeo', () => {
    const r = no(0, 8, 4, 1.3, 'Diretoria', 'round', { fill: '#e3f2fd', fop: 1 }), g = [-6, 0, 6].map((x, i) => no(x, 5, 4, 1.3, ['Pesquisa', 'Ensino', 'Extensão'][i], 'box', { fill: '#fff3e0', fop: 1 })), e = [[-8, 'Teoria'], [-4, 'Aplicada'], [4, 'Graduação'], [8, 'Pós']].map(([x, t]) => no(x, 2, 3.2, 1.2, t));
    return wgeo([r, ...g, ...e, ...g.map(x => lig(r, x, '', { tip: '' })), lig(g[0], e[0], '', { tip: '' }), lig(g[0], e[1], '', { tip: '' }), lig(g[1], e[2], '', { tip: '' }), lig(g[1], e[3], '', { tip: '' })]);
  });
  add('Diagramas', '🧠', 'Mapa conceitual', 'Um conceito central ligado a quatro ideias, com rótulos nas setas.', 'wgeo', () => {
    const c = no(0, 3, 4.2, 1.8, 'Função', 'oval', { fill: '#e8f5e9', fop: 1 }), a = no(-6.5, 6.5, 3.6, 1.2, 'Domínio', 'round'), b = no(6.5, 6.5, 3.6, 1.2, 'Imagem', 'round'), d = no(-6.5, -0.5, 3.6, 1.2, 'Gráfico', 'round'), e = no(6.5, -0.5, 3.6, 1.2, 'Continuidade', 'round');
    return wgeo([c, a, b, d, e, lig(c, a, 'tem um'), lig(c, b, 'tem uma'), lig(c, d, 'é representada por'), lig(c, e, 'pode ter')]);
  });
  add('Diagramas', '🔄', 'Ciclo de três etapas', 'Três etapas ligadas em círculo com setas curvas.', 'wgeo', () => {
    const a = no(0, 6, 4, 1.3, 'Observar', 'round', { fill: '#e3f2fd', fop: 1 }), b = no(5.2, 0.6, 4, 1.3, 'Modelar', 'round', { fill: '#fff3e0', fop: 1 }), c = no(-5.2, 0.6, 4, 1.3, 'Verificar', 'round', { fill: '#e8f5e9', fop: 1 });
    return wgeo([a, b, c, lig(a, b, '', { rota: 'curva' }), lig(b, c, '', { rota: 'curva' }), lig(c, a, '', { rota: 'curva' })]);
  });
  add('Diagramas', '⚙', 'Diagrama de blocos (realimentação)', 'Sistema de controle com somador, bloco G(s) e realimentação H(s).', 'wgeo', () => {
    const r = tx(-8.5, 3, '$R(s)$'), s = no(-5.5, 3, 1.2, 1.2, '$+$', 'oval'), g = no(0, 3, 3.6, 1.6, '$G(s)$'), y = tx(7, 3, '$Y(s)$'), h = no(0, -0.6, 3.6, 1.6, '$H(s)$');
    return wgeo([r, s, g, y, h, forma('arrow', [[-8, 3], [-6.1, 3]]), lig(s, g), forma('arrow', [[1.8, 3], [6.4, 3]]), forma('polyline', [[4.2, 3], [4.2, -0.6], [1.8, -0.6]]), forma('arrow', [[-1.8, -0.6], [-5.5, -0.6]], {}), forma('arrow', [[-5.5, -0.6], [-5.5, 2.3]])]);
  });
  add('Diagramas', '⭕', 'Diagrama de Venn', 'Dois conjuntos com interseção e rótulos.', 'wgeo', () => wgeo([forma('ellipse', [[-3, 0], [1.5, 4.5]], { fill: COR.azul, fop: 0.3, stroke: COR.azul, w: 1.2 }), forma('ellipse', [[-1.5, 0], [3, 4.5]], { fill: COR.laranja, fop: 0.3, stroke: COR.laranja, w: 1.2 }), tx(-2.2, 2.25, '$A$'), tx(2.2, 2.25, '$B$'), tx(0, 2.25, '$A\\cap B$', { size: 'small' }), tx(0, 5.1, '$U$')]));

  /* ---- matemática desenhada ---- */
  add('Matemática', '📈', 'Plano cartesiano com função', 'Eixos com grade, curva y = x²/4 e pontos destacados.', 'wgeo', () => wgeo([forma('axes', [[-1, -1], [7, 5]], { grade: true }), forma('func', [[0, 0], [0, 0]], { expr: 'x^2/4', a: 0, b: 6, stroke: COR.vermelho, w: 1.4 }), forma('ellipse', [[1.9, 0.9], [2.1, 1.1]], { fill: '#000000', fop: 1 }), tx(2.3, 1.4, '$(2,1)$', { size: 'small' }), tx(5.2, 5.2, '$f(x)=\\frac{x^2}{4}$', { stroke: COR.vermelho })]));
  add('Matemática', '📐', 'Triângulo retângulo', 'Catetos, hipotenusa, ângulo reto e ângulo θ.', 'wgeo', () => wgeo([forma('poly', [[0, 0], [6, 0], [6, 4]], { fill: '#e3f2fd', fop: 0.6, w: 1.2 }), forma('rect', [[5.6, 0], [6, 0.4]], {}), tx(3, -0.6, '$b$'), tx(6.6, 2, '$a$'), tx(2.7, 2.4, '$c$'), tx(1.2, 0.35, '$\\theta$'), tx(3, 5.3, '$\\sin\\theta=\\frac{a}{c},\\ \\cos\\theta=\\frac{b}{c}$')]));
  add('Matemática', '↗', 'Vetores e soma', 'Dois vetores e a soma pela regra do paralelogramo.', 'wgeo', () => wgeo([forma('axes', [[-1, -1], [8, 6]], { grade: true }), forma('arrow', [[0, 0], [4, 1]], { stroke: COR.azul, w: 1.6 }), forma('arrow', [[0, 0], [2, 3]], { stroke: COR.laranja, w: 1.6 }), forma('arrow', [[4, 1], [6, 4]], { stroke: COR.laranja, dash: 'dashed' }), forma('arrow', [[2, 3], [6, 4]], { stroke: COR.azul, dash: 'dashed' }), forma('arrow', [[0, 0], [6, 4]], { stroke: COR.verde, w: 2.2 }), tx(2.2, 0.1, '$\\vec u$', { stroke: COR.azul }), tx(0.6, 2.2, '$\\vec v$', { stroke: COR.laranja }), tx(3.6, 2.8, '$\\vec u+\\vec v$', { stroke: COR.verde })]));
  add('Matemática', '⭕', 'Círculo trigonométrico', 'Círculo unitário, ângulo, seno e cosseno.', 'wgeo', () => wgeo([forma('axes', [[-3, -3], [3, 3]], {}), forma('ellipse', [[-2.4, -2.4], [2.4, 2.4]], { w: 1.2 }), forma('arrow', [[0, 0], [1.7, 1.7]], { stroke: COR.vermelho, w: 1.6 }), forma('line', [[1.7, 0], [1.7, 1.7]], { stroke: COR.azul, dash: 'dashed' }), forma('line', [[0, 1.7], [1.7, 1.7]], { stroke: COR.verde, dash: 'dashed' }), tx(1.9, 0.8, '$\\sin\\theta$', { stroke: COR.azul, anchor: 'west' }), tx(0.85, -0.3, '$\\cos\\theta$', { stroke: COR.verde }), tx(0.5, 0.25, '$\\theta$'), tx(2.8, 0.3, '$1$', { size: 'small' })]));

  /* ---- funções e geometria dinâmica (.wfun) ---- */
  const FO = (o) => Object.assign({ id: nid(), vis: true, esp: 2 }, o);
  const wfun = (objs, v) => JSON.stringify({ v: 1, grade: true, igual: true, vista: { ox: 0, oy: 0, ex: (v && v.ex) || 50, ey: (v && v.ex) || 50 }, centrada: false, objs });
  add('Funções e geometria', '〰', 'Seno com amplitude, frequência e fase', 'Três controles deslizantes mudam a senoide em tempo real.', 'wfun', () => wfun([
    FO({ tipo: 'slider', nome: 'A', cor: '#555555', min: 0, max: 3, valor: 1.5, passo: 0.1 }), FO({ tipo: 'slider', nome: 'w', cor: '#555555', min: 0.2, max: 4, valor: 1, passo: 0.1 }), FO({ tipo: 'slider', nome: 'fi', cor: '#555555', min: -3.14, max: 3.14, valor: 0, passo: 0.05 }),
    FO({ tipo: 'func', nome: 'f', cor: '#c62828', expr: 'A*sin(w*x+fi)', a: '', b: '' }), FO({ tipo: 'func', nome: 'g', cor: '#1565c0', expr: 'sin(x)', a: '', b: '' })], { ex: 40 }), 'Arraste os controles; marque ▶ para animar.');
  add('Funções e geometria', '∪', 'Família de parábolas', 'y = ax² + bx + c com vértice destacado.', 'wfun', () => wfun([
    FO({ tipo: 'slider', nome: 'a', cor: '#555555', min: -3, max: 3, valor: 1, passo: 0.1 }), FO({ tipo: 'slider', nome: 'b', cor: '#555555', min: -5, max: 5, valor: 0, passo: 0.1 }), FO({ tipo: 'slider', nome: 'c', cor: '#555555', min: -5, max: 5, valor: -1, passo: 0.1 }),
    FO({ tipo: 'func', nome: 'f', cor: '#1565c0', expr: 'a*x^2+b*x+c', a: '', b: '' }), FO({ tipo: 'pt', nome: 'V', cor: '#c62828', x: '-b/(2*a)', y: 'c-b^2/(4*a)' })], { ex: 45 }));
  add('Funções e geometria', '🌸', 'Rosa polar e curva de Lissajous', 'r = cos(kθ) e (sen pt, sen qt) com controles.', 'wfun', () => wfun([
    FO({ tipo: 'slider', nome: 'k', cor: '#555555', min: 1, max: 8, valor: 3, passo: 1 }), FO({ tipo: 'slider', nome: 'p', cor: '#555555', min: 1, max: 6, valor: 3, passo: 1 }), FO({ tipo: 'slider', nome: 'q', cor: '#555555', min: 1, max: 6, valor: 2, passo: 1 }),
    FO({ tipo: 'polar', nome: 'r1', cor: '#ad1457', r: 'cos(k*th)', t0: '0', t1: '2*pi' }), FO({ tipo: 'param', nome: 'liss', cor: '#00838f', x: '2*sin(p*t)+3', y: '2*sin(q*t)', t0: '0', t1: '2*pi' })], { ex: 55 }));
  add('Funções e geometria', '△', 'Circunferência circunscrita (mediatrizes)', 'Triângulo ABC, mediatrizes, circuncentro O e circunferência. Arraste A, B e C.', 'wfun', () => wfun([
    FO({ tipo: 'pt', nome: 'A', cor: '#000000', x: '-3', y: '-1' }), FO({ tipo: 'pt', nome: 'B', cor: '#000000', x: '3', y: '-1' }), FO({ tipo: 'pt', nome: 'C', cor: '#000000', x: '1', y: '4' }),
    FO({ tipo: 'poligono', nome: 'tri', cor: '#1565c0', pts: 'A,B,C' }), FO({ tipo: 'seg', nome: 'lado1', cor: '#1565c0', p: 'A', q: 'B' }), FO({ tipo: 'seg', nome: 'lado2', cor: '#1565c0', p: 'B', q: 'C' }),
    FO({ tipo: 'medio', nome: 'M', cor: '#000000', p: 'A', q: 'B' }), FO({ tipo: 'medio', nome: 'N', cor: '#000000', p: 'B', q: 'C' }),
    FO({ tipo: 'perp', nome: 'med1', cor: '#ef6c00', esp: 1.5, p: 'M', r: 'lado1' }), FO({ tipo: 'perp', nome: 'med2', cor: '#ef6c00', esp: 1.5, p: 'N', r: 'lado2' }),
    FO({ tipo: 'inter', nome: 'O', cor: '#c62828', a: 'med1', b: 'med2', k: 0 }), FO({ tipo: 'circ', nome: 'circ1', cor: '#2e7d32', c: 'O', p: 'A' })], { ex: 45 }), 'Dê dois cliques no plano para criar mais pontos.');

  /* ---- 3D (.w3d) ---- */
  const W3 = (objs, cam) => JSON.stringify({ v: 1, cam: cam || { az: -60, el: 30, zoom: 1 }, caixa: true, malha: true, objs });
  const O3 = o => Object.assign({ id: nid(), vis: true, n: 36, cor: '#1565c0' }, o);
  add('3D', '🐎', 'Sela (parabolóide hiperbólico)', 'z = x² − y², cor pela altura.', 'w3d', () => W3([O3({ tipo: 'surf', nome: 'S1', z: 'x^2-y^2', x0: '-2', x1: '2', y0: '-2', y1: '2', cmap: true })]));
  add('3D', '🌊', 'Ondas circulares com controle', 'z = a·sen(r)/(r+1), com controle deslizante de amplitude.', 'w3d', () => W3([O3({ tipo: 'slider', nome: 'a', min: 0.2, max: 3, valor: 1.5, passo: 0.1, anim: false }), O3({ tipo: 'surf', nome: 'S1', z: 'a*sin(2*sqrt(x^2+y^2))/(sqrt(x^2+y^2)+1)', x0: '-6', x1: '6', y0: '-6', y1: '6', cmap: true, n: 44 })]));
  add('3D', '🍩', 'Toro', 'Superfície paramétrica de um toro.', 'w3d', () => W3([O3({ tipo: 'psurf', nome: 'P1', x: '(3+cos(v))*cos(u)', y: '(3+cos(v))*sin(u)', z: 'sin(v)', u0: '0', u1: '2*pi', v0: '0', v1: '2*pi', cmap: true })], { az: -50, el: 40, zoom: 1 }));
  add('3D', '🌐', 'Esfera', 'x² + y² + z² = 4 em coordenadas esféricas.', 'w3d', () => W3([O3({ tipo: 'psurf', nome: 'P1', x: '2*sin(v)*cos(u)', y: '2*sin(v)*sin(u)', z: '2*cos(v)', u0: '0', u1: '2*pi', v0: '0', v1: 'pi', cmap: true })]));
  add('3D', '🧬', 'Hélice dupla', 'Duas curvas no espaço defasadas de π.', 'w3d', () => W3([O3({ tipo: 'curva', nome: 'C1', x: 'cos(t)', y: 'sin(t)', z: 't/4', t0: '0', t1: '6*pi', cor: '#c62828' }), O3({ tipo: 'curva', nome: 'C2', x: 'cos(t+pi)', y: 'sin(t+pi)', z: 't/4', t0: '0', t1: '6*pi', cor: '#1565c0' })]));

  /* ---- código TikZ (.tikz) ---- */
  add('TikZ (código)', '🕸', 'Grafo com nós e arestas', 'Cinco vértices numerados com arestas, estilo de nós definido.', 'tikz', () => '\\begin{tikzpicture}[every node/.style={circle, draw, minimum size=8mm}]\n  \\node (1) at (0,2) {1};\n  \\node (2) at (2,3) {2};\n  \\node (3) at (4,2) {3};\n  \\node (4) at (1,0) {4};\n  \\node (5) at (3,0) {5};\n  \\draw (1) -- (2) -- (3) -- (5) -- (4) -- (1);\n  \\draw (2) -- (4);\n  \\draw[->, thick, red] (3) to[bend left] (1);\n\\end{tikzpicture}\n');
  add('TikZ (código)', '⬜', 'Diagrama comutativo (tikz-cd)', 'Quadrado comutativo com setas rotuladas.', 'tikz', () => '\\begin{tikzcd}\n  A \\arrow[r, "f"] \\arrow[d, "g"\'] & B \\arrow[d, "h"] \\\\\n  C \\arrow[r, "k"\'] & D\n\\end{tikzcd}\n', 'Usa o pacote tikz-cd (a prévia carrega sozinha).');
  add('TikZ (código)', '📊', 'Gráfico com pgfplots', 'Duas séries, legenda, grade e rótulos de eixos.', 'tikz', () => '\\begin{tikzpicture}\n  \\begin{axis}[xlabel=$x$, ylabel=$y$, legend pos=north west, grid=major, width=10cm, height=6cm]\n    \\addplot[blue, thick, domain=0:6, samples=100] {x^2/6};\n    \\addplot[red, thick, dashed, domain=0:6, samples=100] {2*sin(deg(x))+3};\n    \\legend{$x^2/6$, $2\\sin x+3$}\n  \\end{axis}\n\\end{tikzpicture}\n');
  add('TikZ (código)', '🌳', 'Árvore binária', 'Árvore com nós preenchidos, usando child.', 'tikz', () => '\\begin{tikzpicture}[level distance=1.3cm, every node/.style={circle, draw, fill=blue!10, minimum size=8mm},\n  level 1/.style={sibling distance=4cm}, level 2/.style={sibling distance=2cm}]\n  \\node {8} child { node {3} child { node {1} } child { node {6} } }\n             child { node {10} child[missing] child { node {14} } };\n\\end{tikzpicture}\n');

  /* ---- matplotlib (.py) ---- */
  const PY = {
    hist: "rng = np.random.default_rng(1)\ndados = rng.normal(0, 1, 1000)\nfig, ax = plt.subplots(figsize=(5, 3.2))\nax.hist(dados, bins=30, density=True, alpha=.6, color='tab:blue', edgecolor='white')\nx = np.linspace(-4, 4, 200)\nax.plot(x, np.exp(-x**2/2)/np.sqrt(2*np.pi), 'r', lw=2, label='normal padrão')\nax.set_xlabel('valor'); ax.set_ylabel('densidade'); ax.legend()\n",
    disp: "rng = np.random.default_rng(2)\nx = np.linspace(0, 10, 40)\ny = 1.8*x + 3 + rng.normal(0, 2.5, x.size)\nm, b = np.polyfit(x, y, 1)\nfig, ax = plt.subplots(figsize=(5, 3.2))\nax.scatter(x, y, color='tab:blue', label='dados')\nax.plot(x, m*x + b, 'r', lw=2, label=f'y = {m:.2f}x + {b:.2f}')\nax.set_xlabel('x'); ax.set_ylabel('y'); ax.legend(); ax.grid(alpha=.3)\n",
    barras: "grupos = ['A', 'B', 'C', 'D']\nv1 = [3, 7, 5, 9]; v2 = [4, 6, 6, 7]\nx = np.arange(len(grupos)); w = 0.38\nfig, ax = plt.subplots(figsize=(5, 3.2))\nax.bar(x - w/2, v1, w, label='2025', color='tab:blue')\nax.bar(x + w/2, v2, w, label='2026', color='tab:orange')\nax.set_xticks(x, grupos); ax.set_ylabel('valor'); ax.legend()\n",
    campo: "x, y = np.meshgrid(np.linspace(-3, 3, 15), np.linspace(-3, 3, 15))\nu, v = -y, x\nfig, ax = plt.subplots(figsize=(4.5, 4.5))\nax.quiver(x, y, u, v, np.hypot(u, v), cmap='viridis')\nax.set_aspect('equal'); ax.set_title('Campo de vetores (-y, x)')\n",
    polar: "th = np.linspace(0, 2*np.pi, 400)\nfig = plt.figure(figsize=(4.5, 4.5))\nax = fig.add_subplot(111, projection='polar')\nax.plot(th, 1 + np.cos(th), lw=2, label='cardioide')\nax.plot(th, np.abs(np.cos(3*th)), lw=2, label='rosa')\nax.legend(loc='lower right')\n",
    sup: "from mpl_toolkits.mplot3d import Axes3D  # noqa: F401\nx = np.linspace(-3, 3, 60); y = np.linspace(-3, 3, 60)\nx, y = np.meshgrid(x, y)\nz = np.sin(np.hypot(x, y))\nfig = plt.figure(figsize=(5, 4))\nax = fig.add_subplot(111, projection='3d')\nax.plot_surface(x, y, z, cmap='viridis', edgecolor='none')\nax.set_xlabel('x'); ax.set_ylabel('y'); ax.set_zlabel('z')\n"
  };
  add('Python (gráficos)', '📊', 'Histograma com curva normal', 'Amostra aleatória e densidade teórica.', 'py', () => PY.hist);
  add('Python (gráficos)', '⚬', 'Dispersão com reta de regressão', 'Pontos, ajuste linear e legenda com a equação.', 'py', () => PY.disp);
  add('Python (gráficos)', '▮', 'Barras agrupadas', 'Duas séries lado a lado com legenda.', 'py', () => PY.barras);
  add('Python (gráficos)', '🧭', 'Campo de vetores', 'Campo (−y, x) colorido pelo módulo.', 'py', () => PY.campo);
  add('Python (gráficos)', '❀', 'Gráfico polar', 'Cardioide e rosa de três pétalas.', 'py', () => PY.polar);
  add('Python (gráficos)', '🏔', 'Superfície 3D', 'z = sen(r) com mapa de cores.', 'py', () => PY.sup);

  /* ---- pygame (.py): programas interativos de exemplo ---- */
  const PG = {
    bola: "# wgeo: pygame\nimport pygame, random\npygame.init()\ntela = pygame.display.set_mode((900, 560))\npygame.display.set_caption('Bolas quicando')\nrelogio = pygame.time.Clock()\nG, REST = 900.0, 0.85\nbolas = [[random.randint(60, 840), random.randint(40, 200), random.uniform(-200, 200), 0.0, random.randint(12, 26), (random.randint(60, 230), random.randint(60, 230), random.randint(60, 230))] for _ in range(8)]\nrodando = True\nwhile rodando:\n    dt = relogio.tick(60) / 1000\n    for ev in pygame.event.get():\n        if ev.type == pygame.QUIT or (ev.type == pygame.KEYDOWN and ev.key == pygame.K_ESCAPE):\n            rodando = False\n        elif ev.type == pygame.MOUSEBUTTONDOWN:\n            bolas.append([ev.pos[0], ev.pos[1], random.uniform(-250, 250), -200.0, random.randint(12, 26), (200, 80, 80)])\n    tela.fill((250, 250, 247))\n    for b in bolas:\n        b[3] += G * dt; b[0] += b[2] * dt; b[1] += b[3] * dt\n        if b[1] + b[4] > 540: b[1] = 540 - b[4]; b[3] *= -REST\n        if b[0] < b[4] or b[0] > 900 - b[4]: b[2] *= -1; b[0] = min(max(b[0], b[4]), 900 - b[4])\n        pygame.draw.circle(tela, b[5], (int(b[0]), int(b[1])), b[4])\n    pygame.draw.line(tela, (60, 60, 60), (0, 540), (900, 540), 3)\n    pygame.display.flip()\npygame.quit()\n",
    mandel: "# wgeo: pygame\nimport pygame, numpy as np\npygame.init()\nL, A = 700, 500\ntela = pygame.display.set_mode((L, A))\npygame.display.set_caption('Mandelbrot — clique para dar zoom (botão direito afasta)')\ncx, cy, esc = -0.5, 0.0, 3.0\ndef desenha():\n    x = np.linspace(cx - esc / 2, cx + esc / 2, L)\n    y = np.linspace(cy - esc * A / L / 2, cy + esc * A / L / 2, A)\n    c = x[None, :] + 1j * y[:, None]\n    z = np.zeros_like(c); n = np.zeros(c.shape, dtype=int)\n    for i in range(80):\n        m = np.abs(z) <= 2\n        z[m] = z[m] ** 2 + c[m]; n[m] = i\n    cor = np.zeros((A, L, 3), dtype=np.uint8)\n    cor[..., 0] = (n * 9) % 256; cor[..., 1] = (n * 5) % 256; cor[..., 2] = np.where(n == 79, 0, 255 - (n * 3) % 256)\n    pygame.surfarray.blit_array(tela, cor.swapaxes(0, 1))\ndesenha(); pygame.display.flip()\nrodando = True\nwhile rodando:\n    for ev in pygame.event.get():\n        if ev.type == pygame.QUIT or (ev.type == pygame.KEYDOWN and ev.key == pygame.K_ESCAPE):\n            rodando = False\n        elif ev.type == pygame.MOUSEBUTTONDOWN:\n            cx += (ev.pos[0] / L - 0.5) * esc; cy += (ev.pos[1] / A - 0.5) * esc * A / L\n            esc *= 0.4 if ev.button == 1 else 2.5\n            desenha(); pygame.display.flip()\n    pygame.time.wait(20)\npygame.quit()\n",
    particulas: "# wgeo: pygame\nimport pygame, random, math\npygame.init()\ntela = pygame.display.set_mode((900, 560))\npygame.display.set_caption('Partículas atraídas pelo mouse')\nrelogio = pygame.time.Clock()\nP = [[random.uniform(0, 900), random.uniform(0, 560), 0.0, 0.0] for _ in range(300)]\nrodando = True\nwhile rodando:\n    dt = relogio.tick(60) / 1000\n    for ev in pygame.event.get():\n        if ev.type == pygame.QUIT or (ev.type == pygame.KEYDOWN and ev.key == pygame.K_ESCAPE):\n            rodando = False\n    mx, my = pygame.mouse.get_pos()\n    tela.fill((15, 18, 30))\n    for p in P:\n        dx, dy = mx - p[0], my - p[1]; r = math.hypot(dx, dy) + 20\n        p[2] += 90000 * dx / r ** 3 * dt * 60; p[3] += 90000 * dy / r ** 3 * dt * 60\n        p[2] *= 0.995; p[3] *= 0.995; p[0] += p[2] * dt; p[1] += p[3] * dt\n        v = min(255, int(math.hypot(p[2], p[3]) * 0.8))\n        pygame.draw.circle(tela, (80 + v // 2, 140, 255 - v // 2), (int(p[0]), int(p[1])), 2)\n    pygame.display.flip()\npygame.quit()\n"
  };
  add('Python (gráficos)', '🎮', 'pygame: bolas quicando', 'Gravidade e restituição; clique para criar mais bolas.', 'py', () => PG.bola);
  add('Python (gráficos)', '🌀', 'pygame: Mandelbrot interativo', 'Clique para dar zoom no conjunto de Mandelbrot.', 'py', () => PG.mandel);
  add('Python (gráficos)', '✨', 'pygame: partículas e atração', 'Trezentas partículas atraídas pelo mouse.', 'py', () => PG.particulas);

  T.modelosGrafico = {
    lista: M,
    async abre(primeiro) {          // primeiro: prefixo do id dos modelos que abrem a lista (ex.: 'd2-' na área de desenho)
      let sims = []; try { sims = (await (await fetch('/api/wg/modelos')).json()).map(m => ({ id: 'sim-' + m.id, grupo: 'Simulações', icone: m.icone, nome: m.nome, desc: m.desc, tipo: 'wsim', conteudo: () => JSON.stringify(m), dica: 'Roda ao vivo e exporta para pygame e matplotlib' })); } catch (e) { /* servidor sem o serviço */ }
      const usa = it => T.grafico.novoModelo(it.tipo, it.nome, it.conteudo());
      const TIPO = { tex: 'tikz', tikz: 'tikz', py: 'py', wgeo: 'geo', wfun: 'wfun', w3d: 'w3d', wsim: 'wsim', wd3: 'wd3', wscn: 'wscn' };
      const arquivo = { accept: Object.keys(TIPO).map(e => '.' + e).join(','), usar: u => usa({ tipo: TIPO[u.ext], nome: u.nome, conteudo: () => u.conteudo }) };
      T.galeria({ chave: 'grafico', arquivo, titulo: 'Modelos do Gráfico', sub: 'diagramas, álgebra, grafos, superfícies, curvas, matemática, funções, simulações, 3D, TikZ e Python', itens: primeiro ? M.filter(m => m.id.startsWith(primeiro)).concat(sims, M.filter(m => !m.id.startsWith(primeiro))) : sims.concat(M), aoEscolher: usa });
    }
  };
})(window.WTeX);
