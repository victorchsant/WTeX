/* WTeX — modelos prontos de desenho 2D (.wgeo): diagramas de álgebra, cadeias e homologia, superfícies e topologia.
   Entram na janela "Modelos do Gráfico", junto com os de modelos_grafico.js (carregar depois dele). Tudo editável: cada peça é um objeto do desenho. */
(function (T) {
  'use strict';
  if (!T.modelosGrafico) return;
  const M = T.modelosGrafico.lista;
  const S0 = { stroke: '#000000', fill: '', fop: 0.3, w: 0.8, dash: '', tip: '', size: 'normalsize', anchor: 'center', rot: 0, closed: false, expr: 'sin(x)', a: -3, b: 3, grade: false };
  const CINZA = '#9e9e9e', AZUL = '#1565c0', VERM = '#c62828', PI = Math.PI;
  let k = 0; const nid = () => 'd' + (++k) + Math.random().toString(36).slice(2, 5);
  const r3 = v => Math.round(v * 1000) / 1000;
  const forma = (t, pts, s, texto) => ({ id: nid(), t, pts: pts.map(p => [r3(p[0]), r3(p[1])]), s: Object.assign({}, S0, s || {}), texto: texto || '' });
  const tx = (x, y, texto, s) => forma('text', [[x, y]], Object.assign({ size: 'large' }, s), texto);
  const rot = (x, y, texto, s) => tx(x, y, texto, Object.assign({ size: 'large' }, s));
  const linha = (a, b, s) => forma('line', [a, b], s);
  const seta = (a, b, s) => forma('arrow', [a, b], Object.assign({ w: 0.9 }, s));
  const poli = (pts, s) => forma('polyline', pts, s);
  const area = (pts, s) => forma('poly', pts, s);
  const curva = (pts, s) => forma('curve', pts, s);
  const fechada = (pts, s) => forma('curve', pts, Object.assign({ closed: true, w: 1.3 }, s));
  const elipse = (cx, cy, rx, ry, s) => forma('ellipse', [[cx - rx, cy - ry], [cx + rx, cy + ry]], Object.assign({ w: 1.3 }, s));
  const ponto = (x, y, cor) => forma('ellipse', [[x - 0.09, y - 0.09], [x + 0.09, y + 0.09]], { fill: cor || '#000000', stroke: cor || '#000000', fop: 1 });
  /** arco de elipse entre os ângulos a0 e a1 (graus) */
  const arco = (cx, cy, rx, ry, a0, a1, s, n) => curva(Array.from({ length: (n || 16) + 1 }, (_, i) => { const a = (a0 + (a1 - a0) * i / (n || 16)) * PI / 180; return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)]; }), Object.assign({ w: 1.1 }, s));
  const escondido = { stroke: CINZA, dash: 'dashed', w: 0.8 };

  /* ---- diagramas de objetos e morfismos: obj = [x, y, meia-largura] ---- */
  const ob = (x, y, texto, meia) => ({ x, y, meia: (meia || 0.45) * 1.2, f: tx(x, y, texto, { size: 'Large' }) });
  /** seta de a até b, parando na borda do texto; o rótulo fica ao lado (lado = 1 à esquerda de quem anda, -1 à direita) */
  function mor(a, b, texto, o) {
    o = o || {};
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const corta = n => Math.min(n.meia / (Math.abs(ux) || 1e-9), 0.38 / (Math.abs(uy) || 1e-9)) + 0.12;
    const desv = o.desvio || 0, px = -uy * desv, py = ux * desv;
    const p = [a.x + ux * corta(a) + px, a.y + uy * corta(a) + py], q = [b.x - ux * corta(b) + px, b.y - uy * corta(b) + py];
    const r = [o.sem_ponta ? linha(p, q, o.s) : seta(p, q, o.s)];
    if (texto) {
      const lado = o.lado || 1, nx = -uy * lado, ny = ux * lado, t = o.pos || 0.5;
      const anchor = nx > 0.45 ? (ny > 0.45 ? 'south west' : ny < -0.45 ? 'north west' : 'west') : nx < -0.45 ? (ny > 0.45 ? 'south east' : ny < -0.45 ? 'north east' : 'east') : ny > 0 ? 'south' : 'north';
      r.push(tx(p[0] + (q[0] - p[0]) * t + nx * 0.14, p[1] + (q[1] - p[1]) * t + ny * 0.14, texto, { anchor }));
    }
    return r;
  }
  const diagrama = (objs, setas, mais) => objs.map(o => o.f).concat(...setas, mais || []);
  /** sequência em linha: ['$0$', '$A$', ...] com rótulos nas setas */
  function sequencia(y, nomes, rotulos, passo, x0, meia) {
    const o = nomes.map((n, i) => ob((x0 || 0) + i * (passo || 2.6), y, n, /^\$.\$$/.test(n) ? 0.3 : meia || 0.75));
    return { o, f: diagrama(o, o.slice(1).map((b, i) => mor(o[i], b, (rotulos || [])[i]))) };
  }

  const add = (grupo, icone, nome, desc, formas, dica) => M.push({ id: 'd2-' + M.length, grupo, icone, nome, desc, tipo: 'wgeo', dica, conteudo: () => JSON.stringify({ v: 1, id: nid(), formas: formas(), estilo: S0 }) });

  /* ================================================================ álgebra */
  const ALG = 'Álgebra (diagramas)';
  add(ALG, '⬜', 'Quadrado comutativo', 'Quatro objetos e quatro morfismos: h∘f = k∘g.', () => {
    const A = ob(0, 3, '$A$'), B = ob(3.5, 3, '$B$'), C = ob(0, 0, '$C$'), D = ob(3.5, 0, '$D$');
    return diagrama([A, B, C, D], [mor(A, B, '$f$'), mor(A, C, '$g$', { lado: -1 }), mor(B, D, '$h$'), mor(C, D, '$k$', { lado: -1 })]);
  });
  add(ALG, '🔺', 'Teorema do isomorfismo', 'φ se fatora pelo quociente G/ker φ.', () => {
    const G = ob(0, 3, '$G$'), H = ob(4.5, 3, '$H$'), Q = ob(2.25, 0, '$G/\\ker\\varphi$', 1.1);
    return diagrama([G, H, Q], [mor(G, H, '$\\varphi$'), mor(G, Q, '$\\pi$', { lado: -1 }), mor(Q, H, '$\\tilde\\varphi$', { lado: -1, s: { dash: 'dashed' } })], [tx(2.25, -1.2, '$G/\\ker\\varphi\\;\\cong\\;\\operatorname{Im}\\varphi$')]);
  });
  add(ALG, '✖', 'Propriedade universal do produto', 'Existe um único ⟨f,g⟩ para o produto A×B.', () => {
    const X = ob(3.5, 3.5, '$X$'), P = ob(3.5, 0, '$A\\times B$', 0.85), A = ob(0, 0, '$A$'), B = ob(7, 0, '$B$');
    return diagrama([X, P, A, B], [mor(X, A, '$f$', { lado: -1 }), mor(X, B, '$g$'), mor(X, P, '$\\langle f,g\\rangle$', { s: { dash: 'dashed' } }), mor(P, A, '$p_1$'), mor(P, B, '$p_2$', { lado: -1 })]);
  });
  add(ALG, '⊗', 'Produto tensorial', 'Toda aplicação bilinear passa por V⊗W de modo único.', () => {
    const P = ob(0, 2.6, '$V\\times W$', 0.9), Q = ob(4.5, 2.6, '$V\\otimes W$', 0.9), U = ob(4.5, 0, '$U$');
    return diagrama([P, Q, U], [mor(P, Q, '$\\otimes$'), mor(P, U, '$b$ bilinear', { lado: -1 }), mor(Q, U, '$\\exists!\\,T$ linear', { s: { dash: 'dashed' } })]);
  });
  add(ALG, '◱', 'Pullback (produto fibrado)', 'O quadrado universal, com a seta única vinda de X.', () => {
    const X = ob(-2.2, 4.8, '$X$'), P = ob(0, 3, '$P$'), B = ob(3.5, 3, '$B$'), A = ob(0, 0, '$A$'), C = ob(3.5, 0, '$C$');
    return diagrama([X, P, B, A, C], [mor(P, B, '$q$', { lado: -1 }), mor(P, A, '$p$'), mor(B, C, '$g$'), mor(A, C, '$f$', { lado: -1 }), mor(X, B, '$y$'), mor(X, A, '$x$', { lado: -1 }), mor(X, P, '$u$', { lado: -1, pos: 0.7, s: { dash: 'dashed' } })]);
  });
  add(ALG, '🌳', 'Reticulado de subgrupos de ℤ₁₂', 'Diagrama de Hasse com as inclusões.', () => {
    const a = ob(0, 6, '$\\mathbb{Z}_{12}$', 0.6), b = ob(-1.8, 4, '$\\langle 2\\rangle$', 0.6), c = ob(1.8, 4, '$\\langle 3\\rangle$', 0.6), d = ob(-1.8, 2, '$\\langle 4\\rangle$', 0.6), e = ob(1.8, 2, '$\\langle 6\\rangle$', 0.6), f = ob(0, 0, '$\\langle 0\\rangle$', 0.6);
    const s = { sem_ponta: true };
    return diagrama([a, b, c, d, e, f], [mor(b, a, '', s), mor(c, a, '', s), mor(d, b, '', s), mor(e, b, '', s), mor(e, c, '', s), mor(f, d, '', s), mor(f, e, '', s)]);
  });
  add(ALG, '🔷', 'Extensões de corpos', 'Torre de ℚ a ℚ(√2,√3) com os graus.', () => {
    const t = ob(0, 5, '$\\mathbb{Q}(\\sqrt2,\\sqrt3)$', 1.4), a = ob(-3, 2.5, '$\\mathbb{Q}(\\sqrt2)$', 0.9), b = ob(0, 2.5, '$\\mathbb{Q}(\\sqrt6)$', 0.9), c = ob(3, 2.5, '$\\mathbb{Q}(\\sqrt3)$', 0.9), q = ob(0, 0, '$\\mathbb{Q}$');
    const s = (l) => ({ sem_ponta: true, lado: l });
    return diagrama([t, a, b, c, q], [mor(a, t, '$2$', s(1)), mor(b, t, '$2$', s(1)), mor(c, t, '$2$', s(-1)), mor(q, a, '$2$', s(1)), mor(q, b, '$2$', s(-1)), mor(q, c, '$2$', s(-1))]);
  });
  add(ALG, '🔁', 'Transformação natural', 'Quadrado de naturalidade entre os funtores F e G.', () => {
    const a = ob(0, 3, '$F(X)$', 0.7), b = ob(4, 3, '$G(X)$', 0.7), c = ob(0, 0, '$F(Y)$', 0.7), d = ob(4, 0, '$G(Y)$', 0.7);
    return diagrama([a, b, c, d], [mor(a, b, '$\\eta_X$'), mor(a, c, '$F(f)$', { lado: -1 }), mor(b, d, '$G(f)$'), mor(c, d, '$\\eta_Y$', { lado: -1 })], [tx(-3, 3, '$X$'), tx(-3, 0, '$Y$'), seta([-3, 2.6], [-3, 0.4]), rot(-3.15, 1.5, '$f$', { anchor: 'east' })]);
  });

  /* ================================================================ cadeias e homologia */
  const HOM = 'Cadeias e homologia';
  add(HOM, '➡', 'Sequência exata curta', '0 → A → B → C → 0, com a exatidão escrita.', () => sequencia(0, ['$0$', '$A$', '$B$', '$C$', '$0$'], ['', '$i$', '$p$', '']).f
    .concat([tx(5.2, -1.3, '$i$ injetiva,   $\\operatorname{Im} i=\\ker p$,   $p$ sobrejetiva', { size: 'large' })]));
  add(HOM, '⛓', 'Complexo de cadeias', 'Operadores de bordo com ∂∘∂ = 0 e a homologia Hₙ.', () => sequencia(0, ['$\\cdots$', '$C_{n+1}$', '$C_n$', '$C_{n-1}$', '$\\cdots$'], ['', '$\\partial_{n+1}$', '$\\partial_n$', ''], 3).f
    .concat([tx(6, -1.3, '$\\partial_n\\circ\\partial_{n+1}=0$'), tx(6, -2.4, '$H_n=\\ker\\partial_n\\,/\\,\\operatorname{Im}\\partial_{n+1}$')]));
  add(HOM, '🎯', 'Ciclos e bordos', 'Os conjuntos Bₙ ⊂ Zₙ ⊂ Cₙ e para onde o bordo os leva.', () => {
    const f = [];
    [[0, 'C_{n+1}'], [6, 'C_n'], [12, 'C_{n-1}']].forEach(([x, c]) => f.push(elipse(x, 0, 2.1, 3, { w: 1.1 }), elipse(x, -0.5, 1.45, 1.9, { fill: '#e3f2fd', fop: 1 }), elipse(x, -1.1, 0.85, 0.95, { fill: '#bbdefb', fop: 1 }), ponto(x, -1.3), tx(x, 3.5, '$' + c + '$'), rot(x, -1.65, '$0$', { size: 'normalsize' })));
    ['Z_{n+1}', 'Z_n', 'Z_{n-1}'].forEach((z, i) => f.push(rot(i * 6, 0.75, '$' + z + '$')));
    ['B_{n+1}', 'B_n', 'B_{n-1}'].forEach((b, i) => f.push(rot(i * 6, -0.6, '$' + b + '$', { size: 'normalsize' })));
    [0, 6].forEach((x, i) => f.push(seta([x, 3], [x + 6, -0.15], escondido), seta([x, -3], [x + 6, -2.05], escondido), seta([x + 1.45, -0.5], [x + 5.9, -1.3], { w: 0.9 }), rot(x + 3, 2.1, i ? '$\\partial_n$' : '$\\partial_{n+1}$')));
    return f;
  }, 'Zₙ = ker ∂ₙ (ciclos) e Bₙ = Im ∂ₙ₊₁ (bordos).');
  add(HOM, '🐍', 'Lema da serpente', 'Duas sequências exatas ligadas por f, g e h.', () => {
    const c = sequencia(3, ['$\\ $', '$A$', '$B$', '$C$', '$0$'], ['', '$i$', '$p$', '']), b = sequencia(0, ['$0$', "$A'$", "$B'$", "$C'$", '$\\ $'], ['', "$i'$", "$p'$", '']);
    const semPonta = l => l.filter(f => !(f.t === 'text' && f.texto === '$\\ $'));
    const fs = semPonta(c.f.concat(b.f)).filter(f => !(f.t === 'arrow' && (f.pts[0][0] < 2.6 && f.pts[0][1] === 3 || f.pts[0][0] > 7.8 && f.pts[0][1] === 0)));
    return fs.concat(...['$f$', '$g$', '$h$'].map((n, i) => mor(c.o[i + 1], b.o[i + 1], n)),
      [tx(5.2, -1.5, "$\\ker f\\to\\ker g\\to\\ker h\\xrightarrow{\\ \\delta\\ }\\operatorname{coker} f\\to\\operatorname{coker} g\\to\\operatorname{coker} h$", { size: 'large' })]);
  });
  add(HOM, '5️⃣', 'Lema dos cinco', 'Duas linhas exatas de cinco termos e as verticais.', () => {
    const c = sequencia(3, ['$A$', '$B$', '$C$', '$D$', '$E$']), b = sequencia(0, ["$A'$", "$B'$", "$C'$", "$D'$", "$E'$"]);
    return c.f.concat(b.f, ...['$\\alpha$', '$\\beta$', '$\\gamma$', '$\\delta$', '$\\varepsilon$'].map((n, i) => mor(c.o[i], b.o[i], n)));
  });
  add(HOM, '↩', 'Sequência exata longa em homologia', 'Em ziguezague, com o homomorfismo de conexão ∂.', () => {
    const lin = (y, n) => sequencia(y, ['$H_' + n + '(A)$', '$H_' + n + '(X)$', '$H_' + n + '(X,A)$'], ['$i_*$', '$j_*$'], 4.8, 0, 1.15);
    const a = lin(3, 'n'), b = lin(0, '{n-1}');
    return a.f.concat(b.f, [poli([[11.2, 3], [12, 3], [12, 1.5], [-2.4, 1.5], [-2.4, 0]]), seta([-2.4, 0], [-1.5, 0]), tx(4.8, 1.65, '$\\partial$', { anchor: 'south' }), tx(-2.4, 3, '$\\cdots$'), seta([-1.8, 3], [-1.35, 3]), seta([11.25, 0], [11.9, 0]), tx(12.3, 0, '$\\cdots$')]);
  });
  add(HOM, '∪', 'Mayer–Vietoris', 'Os abertos U e V e a sequência exata associada.', () => [
    elipse(-1.4, 3, 2.6, 1.7, { stroke: AZUL, fill: '#e3f2fd', fop: 0.5 }), elipse(1.4, 3, 2.6, 1.7, { stroke: VERM, fill: '#ffebee', fop: 0.5 }),
    tx(-2.6, 3, '$U$'), tx(2.6, 3, '$V$'), tx(0, 3, '$U\\cap V$', { size: 'large' }), tx(0, 5.2, '$X=U\\cup V$'),
    tx(0, 0, '$\\cdots\\to H_n(U\\cap V)\\to H_n(U)\\oplus H_n(V)\\to H_n(X)\\xrightarrow{\\ \\partial\\ }H_{n-1}(U\\cap V)\\to\\cdots$', { size: 'large' })]);
  add(HOM, '🔻', 'Simplexos padrão', 'Δ⁰, Δ¹, Δ² e Δ³, com o bordo de um triângulo.', () => [
    ponto(0, 0), tx(0, -0.9, '$\\Delta^0$'),
    linha([2, 0], [4.2, 0], { w: 1.3 }), ponto(2, 0), ponto(4.2, 0), tx(3.1, -0.9, '$\\Delta^1$'),
    area([[6, 0], [8.6, 0], [7.3, 2.25]], { fill: '#e3f2fd', fop: 1, w: 1.3 }), ponto(6, 0), ponto(8.6, 0), ponto(7.3, 2.25), tx(7.3, -0.9, '$\\Delta^2$'),
    area([[10.4, 0], [13.2, 0.1], [11.9, 2.8]], { fill: '#e3f2fd', fop: 1, w: 1.3 }), area([[13.2, 0.1], [14, 1.3], [11.9, 2.8]], { fill: '#bbdefb', fop: 1, w: 1.3 }), linha([10.4, 0], [14, 1.3], escondido), ponto(10.4, 0), ponto(13.2, 0.1), ponto(14, 1.3), ponto(11.9, 2.8), tx(12.1, -0.9, '$\\Delta^3$'),
    rot(5.8, -0.25, '$v_0$', { anchor: 'east' }), rot(8.8, -0.25, '$v_1$', { anchor: 'west' }), rot(7.3, 2.5, '$v_2$', { anchor: 'south' }),
    tx(7, -2.2, '$\\partial[v_0v_1v_2]=[v_1v_2]-[v_0v_2]+[v_0v_1]$')]);
  add(HOM, '🔺', 'Complexo simplicial orientado', 'Dois triângulos com orientação e um laço que não é bordo.', () => {
    const A = [0, 0], B = [3, -0.6], C = [1.7, 2.3], D = [4.7, 2], E = [6.6, -0.2];
    const meio = (p, q) => seta(p, [p[0] + (q[0] - p[0]) * 0.58, p[1] + (q[1] - p[1]) * 0.58], { w: 1.2 });
    const f = [area([A, B, C], { fill: '#e3f2fd', fop: 1, w: 0.1 }), area([B, D, C], { fill: '#e3f2fd', fop: 1, w: 0.1 })];
    [[A, B], [B, C], [C, A], [B, D], [D, C], [D, E], [E, B]].forEach(([p, q]) => f.push(linha(p, q, { w: 1.2 }), meio(p, q)));
    [A, B, C, D, E].forEach(p => f.push(ponto(p[0], p[1])));
    f.push(rot(-0.2, -0.1, '$a$', { anchor: 'east' }), rot(3, -0.9, '$b$', { anchor: 'north' }), rot(1.6, 2.5, '$c$', { anchor: 'south' }), rot(4.8, 2.2, '$d$', { anchor: 'south' }), rot(6.8, -0.2, '$e$', { anchor: 'west' }), arco(1.57, 0.6, 0.4, 0.4, 120, 420, { tip: '->' }), arco(3.13, 1.25, 0.4, 0.4, 120, 420, { tip: '->' }), rot(4.8, 0.55, '$\\gamma$'));
    return f;
  }, 'O laço b→d→e não é bordo de nenhum conjunto de triângulos: gera H₁.');

  /* afasta tudo sem mudar o tamanho das letras: figura com mais respiro no PDF */
  const amplia = (k, formas) => formas.map(f => Object.assign({}, f, { pts: f.pts.map(p => p.map(v => Math.round(v * k * 1000) / 1000)) }));

  /* ================================================================ superfícies e topologia */
  const SUP = 'Superfícies e topologia';
  add(SUP, '🗺', 'Variedade com plano tangente e normal', 'M, o ponto p, TₚM, o vetor N(p) e o triângulo comutativo da regra da cadeia.', () => {
    const K = 0.52, esc = q => [5 + K * (q[0] - 5), 2.3 + K * (q[1] - 2.3)];
    const nos = [[0, 0], [1.1, 2.3], [2.8, 3.55], [5, 4], [7.2, 3.55], [8.9, 2.3], [10, 0]], alto = [];
    for (let s = 0; s < nos.length - 1; s++) {
      const p0 = nos[Math.max(s - 1, 0)], p1 = nos[s], p2 = nos[s + 1], p3 = nos[Math.min(s + 2, nos.length - 1)];
      for (let j = 0; j < 8; j++) { const u = j / 8; alto.push([0, 1].map(c => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * u + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * u * u + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * u * u * u))); }
    }
    alto.push(nos[nos.length - 1]);
    const baixo = []; for (let i = 1; i < 40; i++) { const x = 10 - i / 4; baixo.push([x, 0.85 * Math.sin(2 * PI * x / 10)]); }
    const cont = alto.concat(baixo).map(esc), plano = [[1.4, 2.3], [7.6, 2.3], [9.7, 5.45], [3.5, 5.45]].map(esc);
    const dentro = q => { let r = false; plano.forEach((a, i) => { const b = plano[(i + 1) % 4]; if ((a[1] > q[1]) !== (b[1] > q[1]) && q[0] < a[0] + (q[1] - a[1]) * (b[0] - a[0]) / (b[1] - a[1])) r = !r; }); return r; };
    const marcas = cont.map(dentro), n = cont.length, ini = marcas.findIndex((m, i) => m && !marcas[(i + n - 1) % n]), ordem = cont.map((_, i) => cont[(ini + i) % n]), q = marcas.filter(Boolean).length;
    const P = esc([5, 4]), G = { size: 'Large' };
    const R = ob(-0.45, 4.15, '$\\mathbb{R}^2$'), Tp = ob(1.7, 4.15, '$T_pM$', 0.5), S2 = ob(1.7, 2.05, '$T_{N(p)}S^2$', 0.75);
    return amplia(1.35, [area(cont, { stroke: '#ffffff', fill: '#ffffff', fop: 1, w: 0.1 }), poli(ordem.slice(q - 1).concat([ordem[0]]), { w: 1.5 }), poli(ordem.slice(0, q), { stroke: '#a6a6a6', w: 0.9, dash: 'dashed' }),
      area(plano, { w: 1.4, stroke: AZUL }), ponto(P[0], P[1]), tx(...esc([4.45, 3.25]), '$p$', G),
      seta(P, esc([6.5, 3.6]), { w: 1.8 }), seta(P, esc([6.0, 4.75]), { w: 1.8 }), tx(...esc([6.55, 2.95]), '$v$', G), tx(...esc([6.55, 4.85]), '$w$', G), seta(P, esc([5, 7.4]), { w: 2.2, stroke: VERM }),
      tx(5.15, 4.95, '$N(p)=\\dfrac{x_u\\times x_v}{\\lVert x_u\\times x_v\\rVert}$', { anchor: 'west', stroke: VERM }), tx(7.4, 3.3, '$T_pM=\\{v:\\ \\langle v,N(p)\\rangle=0\\}$', { anchor: 'west', stroke: AZUL }), tx(...esc([8.7, 0.45]), '$M$', { size: 'LARGE' })]
      .concat(diagrama([R, Tp, S2], [mor(R, Tp, '$dx_q$'), mor(Tp, S2, '$dN_p$'), mor(R, S2, '$d(N\\circ x)_q$', { lado: -1 })])));
  });
  add(SUP, '🌐', 'Esfera com plano tangente', 'Equador com a parte escondida tracejada, ponto, plano e normal.', () => [
    elipse(0, 0, 3, 3), arco(0, 0, 3, 0.9, 180, 360), arco(0, 0, 3, 0.9, 0, 180, escondido),
    area([[-0.4, 2.1], [3.1, 1.05], [4.25, 2.95], [0.75, 4]], { fill: '#ffffff', fop: 0.85, w: 1.2 }), ponto(1.7, 2.45),
    seta([1.7, 2.45], [2.75, 4.0], { w: 1.8 }), rot(2.85, 4.05, '$N(p)$', { anchor: 'west' }), rot(1.7, 2.2, '$p$', { anchor: 'north' }), rot(4.3, 2.95, '$T_pS^2$', { anchor: 'west' }), tx(-2.7, -2.4, '$S^2$')]);
  add(SUP, '🍩', 'Toro com meridiano e paralelo', 'As duas curvas que geram H₁ do toro.', () => [
    elipse(0, 0, 5, 2.8, { w: 1.4 }),
    curva([[-2.3, 0.3], [-1.2, -0.3], [0, -0.48], [1.2, -0.3], [2.3, 0.3]], { w: 1.4 }), curva([[-1.85, -0.05], [-1, 0.42], [0, 0.56], [1, 0.42], [1.85, -0.05]], { w: 1.4 }),
    elipse(0, 0.02, 3.5, 1.55, { stroke: VERM, w: 1.1 }), arco(0, -1.64, 0.5, 1.16, 90, 270, { stroke: AZUL }), arco(0, -1.64, 0.5, 1.16, -90, 90, { stroke: AZUL, dash: 'dashed' }),
    rot(-3.55, 0.6, '$a$', { stroke: VERM, anchor: 'south east' }), rot(-0.65, -2.1, '$b$', { stroke: AZUL, anchor: 'east' }), tx(4.6, -2.3, '$T^2$'), tx(0, -3.8, '$H_1(T^2)\\cong\\mathbb{Z}a\\oplus\\mathbb{Z}b$')]);
  add(SUP, '♾', 'Superfície de gênero 2', 'O bitoro com os laços a₁, b₁, a₂, b₂.', () => {
    const f = [fechada([[-6.6, 0], [-5.6, 2], [-3.3, 2.6], [-1.2, 1.9], [0, 1.55], [1.2, 1.9], [3.3, 2.6], [5.6, 2], [6.6, 0], [5.6, -2], [3.3, -2.6], [1.2, -1.9], [0, -1.55], [-1.2, -1.9], [-3.3, -2.6], [-5.6, -2]])];
    [[-3.3, '1'], [3.3, '2']].forEach(([x, i]) => f.push(curva([[x - 1.5, 0.25], [x - 0.75, -0.2], [x, -0.33], [x + 0.75, -0.2], [x + 1.5, 0.25]], { w: 1.3 }), curva([[x - 1.2, -0.01], [x - 0.6, 0.36], [x, 0.46], [x + 0.6, 0.36], [x + 1.2, -0.01]], { w: 1.3 }),
      elipse(x, 0.02, 2.15, 1.15, { stroke: VERM, w: 1 }), arco(x, -1.46, 0.36, 1.13, 90, 270, { stroke: AZUL }), arco(x, -1.46, 0.36, 1.13, -90, 90, { stroke: AZUL, dash: 'dashed' }),
      rot(x, 1.25, '$a_' + i + '$', { stroke: VERM, anchor: 'south' }), rot(x - 0.45, -1.8, '$b_' + i + '$', { stroke: AZUL, anchor: 'east' })));
    return f;
  });
  /** quadrado com lados identificados: marcas = número de pontas na seta */
  function quadrado(x0, lados, nome, palavra) {
    const P = [[x0, 0], [x0 + 3.4, 0], [x0 + 3.4, 3.4], [x0, 3.4]], f = [area(P, { fill: '#e3f2fd', fop: 0.6, w: 0.1, stroke: '#ffffff' })];
    lados.forEach(([de, para, letra, marcas, cor]) => {
      const a = P[de], b = P[para], em = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      f.push(linha(a, b, { stroke: cor, w: 1.3 }));
      for (let i = 0; i < marcas; i++) f.push(seta(a, em(0.56 + 0.1 * i - 0.05 * (marcas - 1)), { stroke: cor, w: 1.3 }));
      const m = em(0.5), fx = m[0] - (x0 + 1.7), fy = m[1] - 1.7;
      f.push(rot(m[0] + fx * 0.2, m[1] + fy * 0.2, '$' + letra + '$', { stroke: cor }));
    });
    P.forEach(p => f.push(ponto(p[0], p[1])));
    f.push(tx(x0 + 1.7, -1.1, nome, { size: 'large' }), tx(x0 + 1.7, -1.9, palavra, { size: 'large' }));
    return f;
  }
  add(SUP, '▣', 'Polígonos fundamentais', 'Toro, garrafa de Klein e plano projetivo como quadrados com lados colados.', () => [].concat(
    quadrado(0, [[0, 1, 'a', 1, VERM], [3, 2, 'a', 1, VERM], [0, 3, 'b', 2, AZUL], [1, 2, 'b', 2, AZUL]], 'Toro', '$aba^{-1}b^{-1}$'),
    quadrado(5.4, [[0, 1, 'a', 1, VERM], [3, 2, 'a', 1, VERM], [0, 3, 'b', 2, AZUL], [2, 1, 'b', 2, AZUL]], 'Garrafa de Klein', '$abab^{-1}$'),
    quadrado(10.8, [[0, 1, 'a', 1, VERM], [2, 3, 'a', 1, VERM], [1, 2, 'b', 2, AZUL], [3, 0, 'b', 2, AZUL]], 'Plano projetivo', '$abab$')));
  add(SUP, '➰', 'Faixa de Möbius', 'Bordo, círculo central e geratrizes (projeção).', () => {
    const R = 3.4, w = 1.1, pr = (u, v) => { const r = R + v * Math.cos(u / 2), x = r * Math.cos(u), y = r * Math.sin(u), z = v * Math.sin(u / 2); return [x, 0.45 * y + 0.9 * z]; };
    const f = []; for (let i = 0; i < 36; i++) { const u = i * 2 * PI / 36; f.push(linha(pr(u, -w), pr(u, w), { stroke: CINZA, w: 0.6 })); }
    f.push(fechada(Array.from({ length: 72 }, (_, i) => pr(i * 4 * PI / 72, w)), { w: 1.5 }), fechada(Array.from({ length: 36 }, (_, i) => pr(i * 2 * PI / 36, 0)), { stroke: VERM, dash: 'dashed', w: 0.9 }));
    return f;
  });
  add(SUP, '🗾', 'Cartas e mudança de coordenadas', 'Os abertos U e V, as cartas φ e ψ e a transição ψ∘φ⁻¹.', () => [
    fechada([[-4.6, 3.4], [-3, 5.8], [0, 6.3], [3.2, 5.7], [4.8, 3.6], [2.6, 2.5], [0, 2.9], [-2.6, 2.4]]), tx(4.4, 5.5, '$M$'),
    fechada([[-2.9, 4], [-1.8, 5.2], [-0.1, 5.1], [0.8, 4.2], [-0.2, 3.3], [-2, 3.3]], { stroke: AZUL, w: 1 }), fechada([[-0.7, 4.3], [0.5, 5.3], [2.3, 5], [3.2, 4], [2, 3.2], [0.2, 3.4]], { stroke: VERM, w: 1 }),
    rot(-2.1, 4.3, '$U$', { stroke: AZUL }), rot(2.3, 4.2, '$V$', { stroke: VERM }),
    seta([-6, -1.6], [-1.6, -1.6]), seta([-6, -1.6], [-6, 1.4]), seta([1.8, -1.6], [6.2, -1.6]), seta([1.8, -1.6], [1.8, 1.4]),
    fechada([[-5.2, -0.4], [-4.2, 0.6], [-2.8, 0.5], [-2.3, -0.5], [-3.4, -1.1], [-4.6, -1]], { stroke: AZUL, fill: '#e3f2fd', fop: 1, w: 1 }), fechada([[2.6, -0.5], [3.4, 0.6], [4.8, 0.7], [5.6, -0.2], [4.8, -1.1], [3.4, -1]], { stroke: VERM, fill: '#ffebee', fop: 1, w: 1 }),
    rot(-3.7, -0.2, '$\\varphi(U)$'), rot(4.1, -0.2, '$\\psi(V)$'), rot(-1.6, -1.9, '$\\mathbb{R}^n$', { anchor: 'north' }), rot(6.2, -1.9, '$\\mathbb{R}^n$', { anchor: 'north' }),
    seta([-2.3, 3.2], [-3.7, 0.95]), rot(-3.15, 2.1, '$\\varphi$', { anchor: 'east' }), seta([2.3, 3.1], [3.9, 1.05]), rot(3.25, 2.1, '$\\psi$', { anchor: 'west' }),
    curva([[-2.1, -0.2], [0, 0.45], [2.4, -0.15]], { tip: '->', w: 0.9 }), rot(0, 0.7, '$\\psi\\circ\\varphi^{-1}$', { anchor: 'south' })]);
  add(SUP, '🧵', 'Fibrado e seção', 'Espaço total E, base B, fibra π⁻¹(b) e a seção s.', () => {
    const base = x => 0.45 * Math.sin(x * 0.75), xs = Array.from({ length: 17 }, (_, i) => -4 + i / 2), f = [];
    f.push(area(xs.map(x => [x, base(x) + 2.3]).concat(xs.slice().reverse().map(x => [x, base(x) + 5.3])), { fill: '#e3f2fd', fop: 0.7, w: 1.3 }));
    [-3, -1.5, 0, 1.5, 3].forEach(x => f.push(linha([x, base(x) + 2.3], [x, base(x) + 5.3], { stroke: CINZA, w: 0.7 })));
    f.push(linha([0, base(0) + 2.3], [0, base(0) + 5.3], { stroke: AZUL, w: 1.8 }), curva(xs.map(x => [x, base(x) + 3.8 + 0.5 * Math.sin(x * 1.3)]), { stroke: VERM, w: 1.5 }), curva(xs.map(x => [x, base(x)]), { w: 1.6 }), ponto(0, 0),
      rot(0, -0.25, '$b$', { anchor: 'north' }), tx(4.3, base(4) + 4.6, '$E$', { anchor: 'west' }), tx(4.3, base(4), '$B$', { anchor: 'west' }), rot(0.15, 5.5, '$\\pi^{-1}(b)$', { stroke: AZUL, anchor: 'south' }), rot(-4.2, base(-4) + 4.3, '$s(B)$', { stroke: VERM, anchor: 'east' }),
      seta([-2.6, 1.6], [-2.6, -0.45]), rot(-2.75, 0.6, '$\\pi$', { anchor: 'east' }), seta([2.6, 0.75], [2.6, 2.75]), rot(2.75, 1.7, '$s$', { anchor: 'west' }));
    return f;
  });
  add(SUP, '🌀', 'Recobrimento do círculo', 'A hélice ℝ sobre S¹ e a fibra de um ponto.', () => {
    const h = t => [2.4 * Math.cos(t), 2.2 + 0.55 * Math.sin(t) + t * 0.24];
    const f = [curva(Array.from({ length: 73 }, (_, i) => h(i * 6 * PI / 72)), { w: 1.4 }), elipse(0, -0.6, 2.4, 0.6, { w: 1.4 }), ponto(2.4, -0.6, VERM)];
    [0, 2 * PI, 4 * PI].forEach(t => { const p = h(t); f.push(ponto(p[0], p[1], VERM)); });
    f.push(linha([2.4, -0.6], [2.4, h(4 * PI)[1] + 0.6], escondido), seta([-3.4, 3.6], [-3.4, 0.3]), rot(-3.55, 2, '$p(t)=e^{2\\pi i t}$', { anchor: 'east' }), tx(-2.9, h(5 * PI)[1] + 0.3, '$\\mathbb{R}$', { anchor: 'east' }), tx(-2.6, -0.9, '$S^1$', { anchor: 'east' }), rot(2.6, -0.8, '$1$', { anchor: 'west', stroke: VERM }), rot(2.6, h(2 * PI)[1], '$p^{-1}(1)=\\mathbb{Z}$', { anchor: 'west', stroke: VERM }));
    return f;
  });

  /* ================================================================ grafos (vértices ligados: ao mover um vértice, as arestas acompanham) */
  const GRF = 'Grafos';
  const vert = (x, y, texto, s, d) => ({ id: nid(), t: 'node', pts: [[r3(x - (d || 0.8) / 2), r3(y - (d || 0.8) / 2)], [r3(x + (d || 0.8) / 2), r3(y + (d || 0.8) / 2)]], s: Object.assign({}, S0, { forma: 'oval', w: 1.1, size: 'large' }, s), texto: texto || '' });
  const aresta = (a, b, texto, s) => ({ id: nid(), t: 'conn', pts: [], s: Object.assign({}, S0, { desvia: false, w: 1 }, s), texto: texto || '', de: a.id, para: b.id });
  const roda = (n, r, cx, cy, fase) => Array.from({ length: n }, (_, i) => { const a = (fase === undefined ? 90 : fase) * PI / 180 + i * 2 * PI / n; return [(cx || 0) + r * Math.cos(a), (cy || 0) + r * Math.sin(a)]; });
  add(GRF, '⭐', 'Grafo completo K₅', 'Cinco vértices, todos ligados entre si.', () => {
    const v = roda(5, 3.2).map((p, i) => vert(p[0], p[1], '$' + (i + 1) + '$')), e = [];
    v.forEach((a, i) => v.slice(i + 1).forEach(b => e.push(aresta(a, b))));
    return e.concat(v, [tx(0, -3.8, '$K_5$')]);
  });
  add(GRF, '⇅', 'Bipartido completo K₃,₃', 'O problema das três casas e três serviços.', () => {
    const a = [-3, 0, 3].map((x, i) => vert(x, 3, '$a_' + (i + 1) + '$', { fill: '#e3f2fd', fop: 1 })), b = [-3, 0, 3].map((x, i) => vert(x, -0.5, '$b_' + (i + 1) + '$', { fill: '#ffebee', fop: 1 })), e = [];
    a.forEach(p => b.forEach(q => e.push(aresta(p, q))));
    return e.concat(a, b, [tx(0, -1.8, '$K_{3,3}$')]);
  });
  add(GRF, '✡', 'Grafo de Petersen', 'Dez vértices, três arestas em cada um.', () => {
    const f = roda(5, 3.8).map(p => vert(p[0], p[1], '', {}, 0.5)), d = roda(5, 1.9).map(p => vert(p[0], p[1], '', {}, 0.5)), e = [];
    for (let i = 0; i < 5; i++) e.push(aresta(f[i], f[(i + 1) % 5]), aresta(f[i], d[i]), aresta(d[i], d[(i + 2) % 5]));
    return e.concat(f, d);
  });
  add(GRF, '⚖', 'Grafo ponderado com caminho mínimo', 'Pesos nas arestas e o menor caminho de A a F destacado.', () => {
    const A = vert(-5, 1.5, '$A$'), B = vert(-2, 3.5, '$B$'), C = vert(-2, -0.5, '$C$'), D = vert(2, 3.5, '$D$'), E = vert(2, -0.5, '$E$'), F = vert(5, 1.5, '$F$'), m = { stroke: VERM, w: 2 };
    return [aresta(A, B, '$4$'), aresta(A, C, '$2$', m), aresta(C, B, '$1$', m), aresta(B, D, '$5$', m), aresta(C, E, '$8$'), aresta(C, D, '$8$'), aresta(D, E, '$2$', m), aresta(D, F, '$6$'), aresta(E, F, '$2$', m), A, B, C, D, E, F];
  });
  add(GRF, '➰', 'Grafo orientado', 'Arestas com sentido, incluindo um ciclo.', () => {
    const v = [[-3.5, 1.5], [-0.8, 3.4], [-0.8, -0.4], [2.6, 3.4], [2.6, -0.4]].map((p, i) => vert(p[0], p[1], '$v_' + (i + 1) + '$')), d = { tip: '->' };
    return [[0, 1], [1, 2], [2, 0], [1, 3], [3, 4], [4, 2]].map(([i, j]) => aresta(v[i], v[j], '', d)).concat(v);
  });
  add(GRF, '🌲', 'Árvore geradora', 'Um grafo e uma de suas árvores geradoras em destaque.', () => {
    const P = [[0, 4], [-3, 2.4], [0, 2], [3, 2.4], [-3.8, -0.2], [-1.3, -0.4], [1.3, -0.4], [3.8, -0.2]], v = P.map((p, i) => vert(p[0], p[1], '$' + i + '$')), m = { stroke: AZUL, w: 2.2 }, c = { stroke: CINZA, dash: 'dashed' };
    const arv = [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 6], [3, 7]], resto = [[1, 2], [2, 3], [4, 5], [5, 6], [6, 7]];
    return arv.map(([i, j]) => aresta(v[i], v[j], '', m)).concat(resto.map(([i, j]) => aresta(v[i], v[j], '', c)), v);
  });
  add(GRF, '🌉', 'Pontes de Königsberg', 'O multigrafo de Euler: quatro regiões e sete pontes.', () => {
    const A = vert(0, 0, '$A$'), B = vert(0, 3.6, '$B$'), C = vert(0, -3.6, '$C$'), D = vert(4.5, 0, '$D$'), c = { rota: 'curva' };
    return [aresta(A, B, '', c), aresta(B, A, '', c), aresta(A, C, '', c), aresta(C, A, '', c), aresta(A, D), aresta(B, D), aresta(C, D), A, B, C, D, rot(0, -4.6, 'todos os vértices têm grau ímpar: não há passeio euleriano')];
  });
  add(GRF, '🎨', 'Coloração de um grafo planar', 'Roda com seis raios colorida com três cores.', () => {
    const cores = ['#ffcdd2', '#bbdefb'], c = vert(0, 0, '', { fill: '#c8e6c9', fop: 1 }), v = roda(6, 3.2).map((p, i) => vert(p[0], p[1], '', { fill: cores[i % 2], fop: 1 }));
    return v.map(p => aresta(c, p)).concat(v.map((p, i) => aresta(p, v[(i + 1) % 6])), [c], v, [tx(0, -4, '$\\chi(W_6)=3$')]);
  });
  add(GRF, '📐', 'Fórmula de Euler', 'Grafo do cubo desenhado no plano, com V − A + F = 2.', () => {
    const f = [[-3.5, -3.5], [3.5, -3.5], [3.5, 3.5], [-3.5, 3.5]].map(p => vert(p[0], p[1], '', {}, 0.45)), d = [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]].map(p => vert(p[0], p[1], '', {}, 0.45)), e = [];
    for (let i = 0; i < 4; i++) e.push(aresta(f[i], f[(i + 1) % 4]), aresta(d[i], d[(i + 1) % 4]), aresta(f[i], d[i]));
    return e.concat(f, d, [tx(0, -4.5, '$V-A+F=8-12+6=2$')]);
  });
  add(GRF, '🤖', 'Autômato finito', 'Estados, transições, estado inicial e final.', () => {
    const a = vert(0, 0, '$q_0$', {}, 1.2), b = vert(4, 0, '$q_1$', {}, 1.2), c = vert(8, 0, '$q_2$', {}, 1.2), d = { tip: '->' };
    const laco = (x, t) => [curva([[x - 0.3, 0.57], [x - 0.65, 1.45], [x, 1.8], [x + 0.65, 1.45], [x + 0.3, 0.57]], { tip: '->', w: 1 }), rot(x, 2, t, { anchor: 'south' })];
    return [aresta(a, b, '$a$', d), aresta(b, c, '$b$', d), a, b, c, elipse(8, 0, 0.47, 0.47, { w: 0.8 }), seta([-1.8, 0], [-0.65, 0])].concat(laco(0, '$b$'), laco(4, '$a$'), laco(8, '$a,b$'), [tx(4, -1.6, 'aceita palavras que contêm $ab$', { size: 'large' })]);
  });
  add(GRF, '🎲', 'Cadeia de Markov', 'Três estados com as probabilidades de transição.', () => {
    const P = [[0, 3.6], [-3.2, -1], [3.2, -1]], n = ['S', 'N', 'C'], v = P.map((p, i) => vert(p[0], p[1], '$' + n[i] + '$', {}, 1.2)), d = { tip: '->', rota: 'curva' };
    const laco = (p, dy, t) => [curva([[p[0] - 0.3, p[1] + 0.57 * dy], [p[0] - 0.65, p[1] + 1.45 * dy], [p[0], p[1] + 1.8 * dy], [p[0] + 0.65, p[1] + 1.45 * dy], [p[0] + 0.3, p[1] + 0.57 * dy]], { tip: '->', w: 1 }), rot(p[0], p[1] + 2 * dy, t, { anchor: dy > 0 ? 'south' : 'north' })];
    return [[0, 1, '$0{,}2$'], [1, 0, '$0{,}3$'], [1, 2, '$0{,}3$'], [2, 1, '$0{,}4$'], [2, 0, '$0{,}1$'], [0, 2, '$0{,}1$']].map(([i, j, t]) => aresta(v[i], v[j], t, d)).concat(v, laco(P[0], 1, '$0{,}7$'), laco(P[1], -1, '$0{,}4$'), laco(P[2], -1, '$0{,}5$'));
  });

  /* ================================================================ mais diagramas */
  const DIA = 'Diagramas';
  add(DIA, '➿', 'Venn de três conjuntos', 'As sete regiões de A, B e C.', () => [
    elipse(-1.4, 1, 2.6, 2.6, { stroke: AZUL, fill: '#90caf9', fop: 0.35 }), elipse(1.4, 1, 2.6, 2.6, { stroke: VERM, fill: '#ef9a9a', fop: 0.35 }), elipse(0, -1.3, 2.6, 2.6, { stroke: '#2e7d32', fill: '#a5d6a7', fop: 0.35 }),
    tx(-2.7, 1.6, '$A$'), tx(2.7, 1.6, '$B$'), tx(0, -2.8, '$C$'), rot(0, 1.9, '$A\\cap B$'), rot(-1.55, -0.6, '$A\\cap C$'), rot(1.55, -0.6, '$B\\cap C$'), rot(0, 0.15, '$A\\cap B\\cap C$', { size: 'normalsize' })]);
  add(DIA, '🔢', 'Conjuntos numéricos', 'ℕ ⊂ ℤ ⊂ ℚ ⊂ ℝ ⊂ ℂ, um dentro do outro.', () => {
    const f = [];
    [['C', 6.5, 4.6, '#f3e5f5'], ['R', 5.3, 3.7, '#e3f2fd'], ['Q', 4, 2.8, '#e8f5e9'], ['Z', 2.7, 1.9, '#fff3e0'], ['N', 1.4, 1, '#ffebee']].forEach(([n, a, b, cor]) => f.push(elipse(0, b - 4.6, a, b, { fill: cor, fop: 1 }), tx(0, 2 * b - 4.6 - 0.48, '$\\mathbb{' + n + '}$')));
    return f.concat([rot(0, 3.45, '$2+3i$'), rot(0, 1.62, '$\\sqrt2,\\ \\pi$'), rot(0, -0.22, '$\\frac{2}{3}$'), rot(0, -2.0, '$-5$'), rot(0, -3.85, '$0,1,2$')]);
  });
  add(DIA, '🎯', 'Função entre conjuntos', 'Uma função sobrejetiva de A em B, elemento a elemento.', () => {
    const f = [elipse(0, 0, 1.6, 3.2), elipse(6, 0, 1.6, 3.2), tx(0, 3.8, '$A$'), tx(6, 3.8, '$B$'), tx(3, 3.2, '$f$')];
    const ya = [1.9, 0.65, -0.65, -1.9], yb = [1.4, 0, -1.4];
    ya.forEach((y, i) => f.push(ponto(0.2, y), rot(-0.05, y, '$a_' + (i + 1) + '$', { anchor: 'east' })));
    yb.forEach((y, i) => f.push(ponto(5.8, y), rot(6.05, y, '$b_' + (i + 1) + '$', { anchor: 'west' })));
    [[0, 0], [1, 0], [2, 1], [3, 2]].forEach(([i, j]) => f.push(seta([0.45, ya[i]], [5.55, yb[j]])));
    return f;
  });
  add(DIA, '🌿', 'Árvore de probabilidades', 'Duas retiradas com reposição, ramo a ramo.', () => {
    const f = [ponto(0, 0)], no2 = [[4, 2.9, 'A', '$\\frac35$', 1], [4, -2.9, 'B', '$\\frac25$', -1]];
    no2.forEach(([x, y, n, p, l]) => {
      f.push(linha([0.15, 0.1 * l], [x - 0.35, y - 0.2 * l], { w: 1 }), tx(x, y, '$' + n + '$'), rot(2, y / 2 + 0.72 * l, p));
      [[1.9, 'A', '$\\frac35$', '35'], [-1.9, 'B', '$\\frac25$', '25']].forEach(([dy, m, q]) => {
        const pa = n === 'A' ? 3 : 2, pb = m === 'A' ? 3 : 2;
        f.push(linha([x + 0.35, y + dy * 0.1], [8 - 0.35, y + dy], { w: 1 }), tx(8, y + dy, '$' + m + '$'), rot(6, y + dy * 0.5 + (dy > 0 ? 0.68 : -0.68), q), rot(8.6, y + dy, '$P(' + n + m + ')=\\frac{' + pa * pb + '}{25}$', { anchor: 'west' }));
      });
    });
    return f;
  });
  add(DIA, '🕒', 'Linha do tempo', 'Quatro marcos com datas, para história da matemática.', () => {
    const f = [seta([-1, 0], [15, 0], { w: 1.6 })];
    [[1, '300 a.C.', 'Euclides', 1], [5, '1637', 'Descartes', -1], [9, '1687', 'Newton', 1], [13, '1854', 'Riemann', -1]].forEach(([x, d, n, l]) => f.push(ponto(x, 0, AZUL), linha([x, 0], [x, 1.4 * l], { stroke: CINZA }), tx(x, 1.8 * l, n), rot(x, -0.45 * l, d)));
    return f;
  });

  /* ================================================================ laços e curvas */
  const LC = 'Laços e curvas';
  const G = { size: 'Large' };
  /** curva paramétrica t → [x, y], amostrada em n pontos */
  const param = (fn, t0, t1, n, s) => curva(Array.from({ length: n + 1 }, (_, i) => fn(t0 + (t1 - t0) * i / n)), Object.assign({ w: 1.5 }, s));
  /** ponta de seta no parâmetro t da curva */
  const sentido = (fn, t, s) => { const a = fn(t - 0.02), b = fn(t + 0.02), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, p = fn(t); return seta([p[0] - (b[0] - a[0]) / d * 0.2, p[1] - (b[1] - a[1]) / d * 0.2], [p[0] + (b[0] - a[0]) / d * 0.2, p[1] + (b[1] - a[1]) / d * 0.2], Object.assign({ w: 1.5 }, s)); };
  const eixos = (x1, x2, y1, y2) => [seta([x1, 0], [x2, 0], { stroke: CINZA }), seta([0, y1], [0, y2], { stroke: CINZA })];
  add(LC, '💐', 'Buquê de círculos (grupo livre)', 'Três laços com um ponto em comum: os geradores de F₃.', () => {
    const f = [];
    [[90, AZUL, 'a'], [210, VERM, 'b'], [330, '#2e7d32', 'c']].forEach(([ang, cor, n]) => {
      const u = [Math.cos(ang * PI / 180), Math.sin(ang * PI / 180)], v = [-u[1], u[0]];
      const laco = t => { const r = 3.6 * Math.sin(t), w = 1.5 * Math.sin(2 * t); return [r * u[0] + w * v[0], r * u[1] + w * v[1]]; };
      f.push(param(laco, 0, PI, 28, { stroke: cor }), sentido(laco, PI / 2, { stroke: cor }), tx(u[0] * 4.2, u[1] * 4.2, '$' + n + '$', Object.assign({ stroke: cor }, G)));
    });
    return f.concat([ponto(0, 0), tx(0, -3.9, '$\\pi_1\\big(S^1\\vee S^1\\vee S^1\\big)\\cong F_3$', G)]);
  });
  add(LC, '🪢', 'Homotopia de caminhos', 'Dois caminhos de p a q e a deformação entre eles.', () => {
    const c = h => t => [8 * t, h * Math.sin(PI * t)], f = [];
    [1.9, 1.1, 0.3, -0.5, -1.3].forEach(h => f.push(param(c(h), 0, 1, 24, { stroke: CINZA, dash: 'dashed', w: 0.8 })));
    f.push(param(c(2.7), 0, 1, 28, { stroke: AZUL }), sentido(c(2.7), 0.5, { stroke: AZUL }), param(c(-2.1), 0, 1, 28, { stroke: VERM }), sentido(c(-2.1), 0.5, { stroke: VERM }), ponto(0, 0), ponto(8, 0));
    return f.concat([tx(-0.25, 0, '$p$', Object.assign({ anchor: 'east' }, G)), tx(8.25, 0, '$q$', Object.assign({ anchor: 'west' }, G)), tx(4, 3.2, '$\\gamma_0$', Object.assign({ stroke: AZUL }, G)), tx(4, -2.65, '$\\gamma_1$', Object.assign({ stroke: VERM }, G)), seta([6, 1.55], [6, -1.1]), tx(6.3, 2.4, '$H(s,t)$', Object.assign({ anchor: 'west' }, G))]);
  });
  add(LC, '🔁', 'Monoide como categoria', 'Um objeto com três laços (endomorfismos) e as relações.', () => {
    const f = [tx(0, 0, '$\\ast$', { size: 'LARGE' })];
    [[90, 'f'], [210, 'g'], [330, 'f\\circ g']].forEach(([ang, n]) => {
      const u = [Math.cos(ang * PI / 180), Math.sin(ang * PI / 180)], v = [-u[1], u[0]];
      const laco = t => { const s = Math.sin(t), r = 0.45 + 2.2 * s, w = 1.25 * Math.sin(2 * t) + 0.3 * Math.cos(t); return [r * u[0] + w * v[0], r * u[1] + w * v[1]]; };
      f.push(param(laco, 0.02, PI - 0.02, 26, { w: 1.1, tip: '->' }), tx(u[0] * 3.7, u[1] * 3.7, '$' + n + '$', G));
    });
    return f.concat([tx(0, -3.2, '$f\\circ f=\\mathrm{id},\\qquad g\\circ g\\circ g=\\mathrm{id}$', G)]);
  });
  add(LC, '➰', 'Grafo com laços e arestas múltiplas', 'Um pseudografo: laços e arestas paralelas.', () => {
    const a = vert(0, 0, '$a$', {}, 1.1), b = vert(5, 0, '$b$', {}, 1.1), c = vert(2.5, 3.6, '$c$', {}, 1.1), cv = { rota: 'curva' };
    const laco = (x, y, ang) => { const u = [Math.cos(ang * PI / 180), Math.sin(ang * PI / 180)], v = [-u[1], u[0]]; return param(t => { const r = 0.5 + 1.3 * Math.sin(t), w = 0.75 * Math.sin(2 * t) + 0.22 * Math.cos(t); return [x + r * u[0] + w * v[0], y + r * u[1] + w * v[1]]; }, 0.05, PI - 0.05, 22, { w: 1 }); };
    return [aresta(a, b, '$e_1$', cv), aresta(b, a, '$e_2$', cv), aresta(a, c, '$e_3$'), aresta(b, c, '$e_4$'), a, b, c, laco(0, 0, 210), laco(2.5, 3.6, 90), tx(-2.1, -1.15, '$\\ell_1$', G), tx(2.5, 5.9, '$\\ell_2$', G)];
  });
  add(LC, '💗', 'Cardioide', 'Curva polar r = 1 + cos θ com um ponto e o raio.', () => {
    const c = t => [2.4 * (1 + Math.cos(t)) * Math.cos(t), 2.4 * (1 + Math.cos(t)) * Math.sin(t)], p = c(1);
    return eixos(-2, 6, -4, 4).concat([param(c, 0, 2 * PI, 72, { stroke: VERM }), sentido(c, 0.55, { stroke: VERM }), seta([0, 0], p, { w: 1.2 }), ponto(p[0], p[1]), arco(0, 0, 0.8, 0.8, 0, 57.3), tx(1.05, 0.45, '$\\theta$', G), tx(p[0] / 2 - 0.2, p[1] / 2 + 0.25, '$r$', Object.assign({ anchor: 'east' }, G)), tx(4.6, 3.9, '$r=1+\\cos\\theta$', Object.assign({ stroke: VERM }, G))]);
  });
  add(LC, '∞', 'Lemniscata de Bernoulli', 'A curva em forma de oito com os focos.', () => {
    const c = t => [5 * Math.cos(t) / (1 + Math.sin(t) ** 2), 5 * Math.sin(t) * Math.cos(t) / (1 + Math.sin(t) ** 2)], d = 5 / Math.SQRT2;
    return eixos(-6, 6, -2.8, 2.8).concat([param(c, 0, 2 * PI, 80, { stroke: AZUL }), sentido(c, 0.7, { stroke: AZUL }), ponto(d, 0), ponto(-d, 0), tx(d, -0.45, '$F_1$', G), tx(-d, -0.45, '$F_2$', G), tx(0, -3.4, '$(x^2+y^2)^2=a^2\\,(x^2-y^2)$', G)]);
  });
  add(LC, '🎡', 'Cicloide', 'A curva de um ponto da roda que rola.', () => {
    const R = 1.4, c = t => [R * (t - Math.sin(t)), R * (1 - Math.cos(t))], t1 = 2.2, p = c(t1);
    return [seta([-0.8, 0], [19, 0], { stroke: CINZA }), param(c, 0, 4 * PI, 90, { stroke: VERM }), elipse(R * t1, R, R, R, { w: 1 }), ponto(R * t1, R), linha([R * t1, R], p, { w: 1 }), ponto(p[0], p[1], VERM), linha([R * t1, R], [R * t1, 0], escondido), tx(p[0] - 0.2, p[1] + 0.3, '$P$', Object.assign({ anchor: 'east' }, G)), arco(R * t1, R, 0.55, 0.55, 270, 270 - t1 * 180 / PI), tx(R * t1 - 0.65, 0.6, '$t$', G),
      tx(9, 4.1, '$x=r(t-\\sin t),\\quad y=r(1-\\cos t)$', G)];
  });
  add(LC, '📏', 'Triedro de uma curva plana', 'Vetores tangente e normal e o círculo osculador.', () => {
    const c = t => [t, 0.16 * t * t * (t > 0 ? 1 : 1) - 0.02 * t * t * t], d1 = t => 0.32 * t - 0.06 * t * t, d2 = t => 0.32 - 0.12 * t, x = 1.2, p = c(x), m = d1(x), n = Math.hypot(1, m), T_ = [1 / n, m / n], N = [-m / n, 1 / n], R = n * n * n / Math.abs(d2(x)), C = [p[0] + R * N[0], p[1] + R * N[1]];
    return [param(c, -3.5, 6.5, 50), elipse(C[0], C[1], R, R, { stroke: CINZA, dash: 'dashed', w: 0.9 }), seta(p, [p[0] + 2.4 * T_[0], p[1] + 2.4 * T_[1]], { stroke: AZUL, w: 1.8 }), seta(p, [p[0] + 2.4 * N[0], p[1] + 2.4 * N[1]], { stroke: VERM, w: 1.8 }), ponto(p[0], p[1]), ponto(C[0], C[1], CINZA),
      tx(p[0] + 2.6 * T_[0], p[1] + 2.6 * T_[1] - 0.25, '$T$', Object.assign({ stroke: AZUL, anchor: 'north west' }, G)), tx(p[0] + 3.0 * N[0], p[1] + 3.0 * N[1], '$N$', Object.assign({ stroke: VERM }, G)), tx(p[0] + 0.15, p[1] - 0.35, '$\\alpha(s)$', Object.assign({ anchor: 'north' }, G)), tx(C[0] + 0.25, C[1], '$\\rho=1/\\kappa$', Object.assign({ anchor: 'west' }, G)), tx(6.6, c(6.5)[1], '$\\alpha$', Object.assign({ anchor: 'west' }, G))];
  });
  add(LC, '🍀', 'Nó trevo', 'Projeção do nó com os cruzamentos por cima e por baixo.', () => {
    const c = t => [1.5 * (Math.sin(t) + 2 * Math.sin(2 * t)), 1.5 * (Math.cos(t) - 2 * Math.cos(2 * t))];
    const f = [fechada(Array.from({ length: 90 }, (_, i) => c(i * 2 * PI / 90)), { w: 2.4 })];
    /* os cruzamentos se repetem a cada 120°: apaga um pedaço e redesenha o ramo que passa por cima */
    const xz = []; const N = 600;
    for (let i = 0; i < N; i++) for (let j = i + 25; j < N; j++) {
      const a = c(i * 2 * PI / N), b = c((i + 1) * 2 * PI / N), p = c(j * 2 * PI / N), q = c((j + 1) * 2 * PI / N), den = (b[0] - a[0]) * (q[1] - p[1]) - (b[1] - a[1]) * (q[0] - p[0]);
      if (!den) continue;
      const u = ((p[0] - a[0]) * (q[1] - p[1]) - (p[1] - a[1]) * (q[0] - p[0])) / den, v = ((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / den;
      if (u >= 0 && u < 1 && v >= 0 && v < 1) xz.push([(i + u) * 2 * PI / N, (j + v) * 2 * PI / N]);
    }
    xz.forEach(([t1, t2]) => { const z = t => -Math.sin(3 * t), cima = z(t1) > z(t2) ? t1 : t2; f.push(param(c, cima - 0.17, cima + 0.17, 10, { stroke: '#ffffff', w: 7 }), param(c, cima - 0.22, cima + 0.22, 12, { w: 2.4 })); });
    return f.concat([tx(0, -5.4, 'nó trevo $3_1$', G)]);
  });
  add(LC, '🔑', 'Contorno em buraco de fechadura', 'Caminho de integração com o corte no eixo real negativo.', () => {
    const R = 4, r = 1, h = 0.4, A = Math.asin(h / R) * 180 / PI, B = Math.asin(h / r) * 180 / PI, x = (raio) => Math.sqrt(raio * raio - h * h);
    const g = { stroke: AZUL, w: 1.6 };
    return eixos(-5, 5, -4.8, 4.8).concat([linha([-4.9, 0], [0, 0], { w: 2, dash: 'dashed' }), arco(0, 0, R, R, -180 + A, 180 - A, g, 48), arco(0, 0, r, r, 180 - B, -180 + B, g, 30), linha([-x(R), h], [-x(r), h], g), linha([-x(r), -h], [-x(R), -h], g),
      seta([-2.7, h], [-2.2, h], g), seta([-2.2, -h], [-2.7, -h], g), seta([R * Math.cos(0.75), R * Math.sin(0.75)], [R * Math.cos(0.87), R * Math.sin(0.87)], g), seta([r * Math.cos(1.1), r * Math.sin(1.1)], [r * Math.cos(0.75), r * Math.sin(0.75)], g), ponto(0, 0), tx(2.95, 3.2, '$\\Gamma_R$', Object.assign({ stroke: AZUL, anchor: 'west' }, G)), tx(0.85, 0.95, '$\\gamma_\\varepsilon$', Object.assign({ stroke: AZUL, anchor: 'west' }, G)), tx(5.2, 0, '$\\operatorname{Re}z$', Object.assign({ anchor: 'west' }, G)), tx(0.2, 4.9, '$\\operatorname{Im}z$', Object.assign({ anchor: 'west' }, G))]);
  });
  add(LC, '🌀', 'Índice de um laço', 'Um laço que dá duas voltas em torno do ponto z₀.', () => {
    const c = t => { const r = 2.7 + 1.2 * Math.cos(t / 2); return [r * Math.cos(t), r * Math.sin(t)]; };
    return [param(c, 0, 4 * PI, 110, { stroke: AZUL }), sentido(c, 1.2, { stroke: AZUL }), sentido(c, 2 * PI + 1.2, { stroke: AZUL }), ponto(0, 0, VERM), tx(0.2, -0.35, '$z_0$', Object.assign({ anchor: 'west', stroke: VERM }, G)), tx(3.3, 3, '$\\gamma$', Object.assign({ stroke: AZUL }, G)), tx(0, -5, '$n(\\gamma,z_0)=\\dfrac{1}{2\\pi i}\\displaystyle\\oint_\\gamma\\dfrac{dz}{z-z_0}=2$', G)];
  });
})(window.WTeX);
