/* WTeX — guia "Desenho": editor vetorial que gera TikZ, editor de código TikZ com prévia compilada e figuras matplotlib.
   Desenhar: linhas, setas, retângulos, elipses, polígonos, curvas suaves, gráficos de f(x), eixos e texto (com $fórmulas$).
   O desenho vira \begin{tikzpicture}…; o estado vai num comentário "% wtex-draw" dentro do próprio código, então dá para reabrir e editar depois.
   A compilação (standalone → PDF → imagem) é feita no servidor (tikz.py). */
(function (T) {
  'use strict';
  const esc = T.esc, root = document.getElementById('p-desenho'); if (!root) return;
  const ls = { get(k, d) { try { const v = localStorage.getItem('wtex_desenho_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('wtex_desenho_' + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } } };
  const post = (u, b) => T.post(u, b);
  const uid = () => Math.random().toString(36).slice(2, 10);

  /* ------------------------------------------------------------------ estado */
  const FERR = [['sel', '⬉', 'Selecionar e mover (V)'], ['line', '╱', 'Linha (L)'], ['arrow', '↗', 'Seta (A)'], ['rect', '▭', 'Retângulo (R)'], ['ellipse', '◯', 'Elipse / círculo (E)'],
    ['poly', '⬠', 'Polígono: clique nos vértices; duplo clique ou Enter termina (P)'], ['polyline', '⌇', 'Linha poligonal aberta (duplo clique termina)'], ['curve', '∿', 'Curva suave pelos pontos clicados (C)'],
    ['func', 'ƒ', 'Gráfico de f(x) (G)'], ['axes', '⊹', 'Eixos coordenados (X)'], ['text', 'T', 'Texto ou fórmula (T)'], ['img', '🖼', 'Imagem: escolha um arquivo (ou arraste/cole uma imagem na tela) (I)'],
    ['nbox', '▢', 'Diagrama: caixa de texto (B)'], ['nround', '⬭', 'Diagrama: caixa arredondada'], ['ndiamond', '◇', 'Diagrama: decisão (losango) (D)'], ['noval', '◯̲', 'Diagrama: elipse / início-fim'], ['conn', '⤳', 'Diagrama: ligar duas caixas com uma seta (K)']];
  const TECLAS = { v: 'sel', l: 'line', a: 'arrow', r: 'rect', e: 'ellipse', p: 'poly', c: 'curve', g: 'func', x: 'axes', t: 'text', i: 'img', b: 'nbox', d: 'ndiamond', k: 'conn' };
  const NODE_TOOLS = { nbox: 'box', nround: 'round', ndiamond: 'diamond', noval: 'oval' };
  const PADRAO = { stroke: '#000000', fill: '', fop: 0.3, w: 0.8, dash: '', tip: '', size: 'normalsize', anchor: 'center', rot: 0, closed: false, expr: 'sin(x)', a: -3, b: 3, grade: false };
  let S = ls.get('estado', null) || { id: uid(), formas: [], estilo: Object.assign({}, PADRAO) };
  S.estilo = Object.assign({}, PADRAO, S.estilo || {});
  let ferr = 'sel', sel = null, sels = new Set(), banda = null, conn1 = null, espaco = false, desfaz = [], refaz = [], grade = ls.get('grade', 0.5), encaixa = ls.get('encaixa', true), usaGuias = ls.get('guias', true), guias = [], esc_ = ls.get('escala', 40);
  let ox = ls.get('ox', 60), oy = ls.get('oy', 360), modo = ['desenhar', 'codigo', 'mpl', 'py', 'motor', 'funcoes', 'tresd', 'sim', 'd3'].includes(ls.get('modo', '')) ? ls.get('modo') : 'desenhar', tmp = null, arr = null, codigoLivre = ls.get('codigoLivre', ''), mpl = ls.get('mpl', '');
  const MPL_EXEMPLO = "x = np.linspace(0, 2*np.pi, 200)\nfig, ax = plt.subplots(figsize=(4, 2.6))\nax.plot(x, np.sin(x), label='sen x')\nax.plot(x, np.cos(x), '--', label='cos x')\nax.set_xlabel('x'); ax.legend(); ax.grid(alpha=.3)\n";
  if (!mpl) mpl = MPL_EXEMPLO;
  let aoMudarCb = null;
  const salvaEstado = () => { ls.set('estado', S); if (aoMudarCb) aoMudarCb(); };
  const snapshot = () => JSON.stringify(S.formas);
  function registra() { desfaz.push(snapshot()); if (desfaz.length > 80) desfaz.shift(); refaz = []; salvaEstado(); }
  function desfazer() { if (!desfaz.length) return; refaz.push(snapshot()); S.formas = JSON.parse(desfaz.pop()); selecione([...sels].filter(i => forma(i))); tudo(); salvaEstado(); }
  function refazer() { if (!refaz.length) return; desfaz.push(snapshot()); S.formas = JSON.parse(refaz.pop()); tudo(); salvaEstado(); }
  const forma = id => S.formas.find(f => f.id === id);
  const selecione = lista => { sels = new Set(lista); sel = lista.length ? lista[lista.length - 1] : null; };
  const selecionadas = () => S.formas.filter(f => sels.has(f.id));
  const visivel = f => !f.oculto && !(f.t === 'conn' && ((forma(f.de) || {}).oculto || (forma(f.para) || {}).oculto));
  const grupoDe = id => { const f = forma(id); return f && f.grp ? S.formas.filter(x => x.grp === f.grp).map(x => x.id) : [id]; };
  let areaCopia = null, estiloCopia = null, colagens = 0, camAberta = false;
  const RETANG = new Set(['rect', 'ellipse', 'axes', 'img', 'node']);
  const ROTAVEL = new Set(['rect', 'ellipse', 'img', 'node', 'text']);
  const bbox = f => { const [a, b] = f.pts, x1 = Math.min(a[0], b[0]), x2 = Math.max(a[0], b[0]), y1 = Math.min(a[1], b[1]), y2 = Math.max(a[1], b[1]); return { x1, x2, y1, y2, cx: (x1 + x2) / 2, cy: (y1 + y2) / 2, w: x2 - x1, h: y2 - y1 }; };
  /** retângulo que envolve a forma, em cm (para seleção por área e alinhamento) */
  function limites(f) {
    if (f.t === 'conn') { const a = forma(f.de), b = forma(f.para); if (!a || !b) return null; const A = bbox(a), B = bbox(b); return { x1: Math.min(A.cx, B.cx), x2: Math.max(A.cx, B.cx), y1: Math.min(A.cy, B.cy), y2: Math.max(A.cy, B.cy) }; }
    if (f.t === 'func') return { x1: +f.s.a, x2: +f.s.b, y1: f.pts[0][1] - 1, y2: f.pts[0][1] + 1 };
    if (!f.pts.length) return null;
    const xs = f.pts.map(q => q[0]), ys = f.pts.map(q => q[1]); return { x1: Math.min(...xs), x2: Math.max(...xs), y1: Math.min(...ys), y2: Math.max(...ys) };
  }
  /** conector em cotovelo entre os nós a e b: 3 trechos retos; q (0–1) = onde fica a quebra entre os dois nós */
  function rotaOrto(a, b, q) {
    const A = bbox(a), B = bbox(b), dx = B.cx - A.cx, dy = B.cy - A.cy;
    if (Math.abs(dx) >= Math.abs(dy)) { const sx = dx >= 0 ? 1 : -1, p1 = [A.cx + sx * A.w / 2, A.cy], p4 = [B.cx - sx * B.w / 2, B.cy], mx = p1[0] + (p4[0] - p1[0]) * q; return { pts: [p1, [mx, p1[1]], [mx, p4[1]], p4], eixo: 'x' }; }
    const sy = dy >= 0 ? 1 : -1, p1 = [A.cx, A.cy + sy * A.h / 2], p4 = [B.cx, B.cy - sy * B.h / 2], my = p1[1] + (p4[1] - p1[1]) * q;
    return { pts: [p1, [p1[0], my], [p4[0], my], p4], eixo: 'y' };
  }
  /* ---- conector que desvia: quando o cotovelo simples passaria por cima de outra caixa, procura outro caminho só com trechos retos ---- */
  const cruzaCaixa = (p, q, o, g) => Math.min(p[0], q[0]) < o.x2 + g && Math.max(p[0], q[0]) > o.x1 - g && Math.min(p[1], q[1]) < o.y2 + g && Math.max(p[1], q[1]) > o.y1 - g;
  const memoRota = new Map();
  /** menor caminho (comprimento + penalidade por dobra) numa grade formada pelas bordas das caixas, com folga; null se não houver */
  function caminhoOrto(A, B, obst) {
    const M = 0.3, G = M * 0.8, todas = obst.concat([A, B]);
    const eixoDe = vs => [...new Set(vs.map(v => Math.round(v * 1000) / 1000))].sort((a, b) => a - b), R = v => Math.round(v * 1000) / 1000;
    const xs = eixoDe([].concat(...todas.map(o => [o.x1 - M, o.x2 + M]), [A.cx, B.cx, (A.cx + B.cx) / 2])), ys = eixoDe([].concat(...todas.map(o => [o.y1 - M, o.y2 + M]), [A.cy, B.cy, (A.cy + B.cy) / 2]));
    const DIR = [[1, 0], [0, 1], [-1, 0], [0, -1]];
    /** saídas pelo meio de cada lado da caixa C (as que não batem em outra) */
    const portas = (C, outra) => [[C.x2, C.cy, C.x2 + M, C.cy, 0], [C.cx, C.y2, C.cx, C.y2 + M, 1], [C.x1, C.cy, C.x1 - M, C.cy, 2], [C.cx, C.y1, C.cx, C.y1 - M, 3]]
      .filter(([bx, by, sx, sy]) => !obst.concat([outra]).some(o => cruzaCaixa([bx, by], [sx, sy], o, 0)))
      .map(([bx, by, sx, sy, d]) => ({ borda: [bx, by], ix: xs.indexOf(R(sx)), iy: ys.indexOf(R(sy)), d }));
    const saidas = portas(A, B), chegadas = portas(B, A); if (!saidas.length || !chegadas.length) return null;
    const NX = xs.length, chave = (ix, iy, d) => (iy * NX + ix) * 4 + d, custo = new Map(), veio = new Map(), fila = [];
    const poe = (c, ix, iy, d, de, fim) => {          // fila de prioridade (heap binário)
      let i = fila.length; fila.push({ c, ix, iy, d, de, fim });
      while (i && fila[(i - 1) >> 1].c > c) { const p = (i - 1) >> 1; [fila[i], fila[p]] = [fila[p], fila[i]]; i = p; }
    };
    const tira = () => { const r = fila[0], u = fila.pop(); if (fila.length) { fila[0] = u; let i = 0; for (;;) { let m = i; const e = 2 * i + 1, f = e + 1; if (e < fila.length && fila[e].c < fila[m].c) m = e; if (f < fila.length && fila[f].c < fila[m].c) m = f; if (m === i) break; [fila[i], fila[m]] = [fila[m], fila[i]]; i = m; } } return r; };
    saidas.forEach(s => poe(M, s.ix, s.iy, s.d, { porta: s }));
    while (fila.length) {
      const n = tira();
      if (n.fim) {          // chegou: reconstrói
        const pts = [n.fim.borda]; let k = n.de;
        while (typeof k === 'number') { const iy = Math.floor(Math.floor(k / 4) / NX), ix = Math.floor(k / 4) % NX; pts.push([xs[ix], ys[iy]]); const v = veio.get(k); if (v.porta) { pts.push(v.porta.borda); break; } k = v; }
        pts.reverse();
        return pts.filter((p, i) => i === 0 || i === pts.length - 1 || !((Math.abs(pts[i - 1][0] - p[0]) < 1e-6 && Math.abs(p[0] - pts[i + 1][0]) < 1e-6) || (Math.abs(pts[i - 1][1] - p[1]) < 1e-6 && Math.abs(p[1] - pts[i + 1][1]) < 1e-6)));
      }
      const k = chave(n.ix, n.iy, n.d); if (custo.has(k)) continue; custo.set(k, n.c); veio.set(k, n.de);
      chegadas.forEach(c => { if (c.ix === n.ix && c.iy === n.iy && n.d !== c.d) poe(n.c + M + (n.d === (c.d + 2) % 4 ? 0 : 0.6), n.ix, n.iy, n.d, k, c); });          // entra na caixa de destino pelo lado da porta
      DIR.forEach(([dx, dy], d) => {
        if (d === (n.d + 2) % 4) return; const ix = n.ix + dx, iy = n.iy + dy; if (ix < 0 || iy < 0 || ix >= NX || iy >= ys.length || custo.has(chave(ix, iy, d))) return;
        const p = [xs[n.ix], ys[n.iy]], q = [xs[ix], ys[iy]]; if (todas.some(o => cruzaCaixa(p, q, o, G))) return;
        poe(n.c + Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) + (d === n.d ? 0 : 0.6), ix, iy, d, k);
      });
    }
    return null;
  }
  /** rota de um conector em ângulo entre os nós a e b: o cotovelo simples ou, se ele passar sobre outra caixa/imagem, o desvio. `rot` = onde vai o rótulo */
  function rotaDe(a, b, st) {
    const s = rotaOrto(a, b, st.quebra === undefined ? 0.5 : +st.quebra); s.rot = [(s.pts[1][0] + s.pts[2][0]) / 2, (s.pts[1][1] + s.pts[2][1]) / 2];
    if (st.desvia === false) return s;
    const obst = S.formas.filter(f => (f.t === 'node' || f.t === 'img') && !f.oculto && f.id !== a.id && f.id !== b.id && f.pts.length === 2).map(bbox);
    if (!obst.some(o => s.pts.slice(1).some((q, i) => cruzaCaixa(s.pts[i], q, o, 0.05)))) return s;
    const A = bbox(a), B = bbox(b), sig = JSON.stringify([A, B, obst].flat().map(o => [o.x1, o.y1, o.x2, o.y2]));
    let pts = memoRota.get(sig);
    if (pts === undefined) { pts = caminhoOrto(A, B, obst); if (memoRota.size > 400) memoRota.clear(); memoRota.set(sig, pts); }
    if (!pts) return s;          // sem caminho livre (caixas encostadas): fica o cotovelo simples
    let melhor = 0, rot = s.rot; pts.slice(1).forEach((q, i) => { const L = Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]); if (L > melhor) { melhor = L; rot = [(q[0] + pts[i][0]) / 2, (q[1] + pts[i][1]) / 2]; } });
    return { pts, eixo: null, rot, desvio: true };
  }
  /** conector reto ou curvo: se o traço simples passaria por cima ou por baixo de outra caixa, ele quebra (reto) ou se curva por fora (curvo).
   *  Com o caminho livre devolve null e vale o traço de sempre. Mesma geometria dos Diagramas do TexAnalyst (rotas.js; ela trabalha em "pixels", 40 por cm) */
  const U = 40;
  function desvioDe(a, b, st) {
    if (st.desvia === false || st.rota === 'orto') return null;
    const bl = f => { const o = bbox(f); return { x: o.x1 * U, y: o.y1 * U, w: o.w * U, h: o.h * U }; };
    const A = bl(a), B = bl(b), caixas = {};
    S.formas.forEach(f => { if ((f.t === 'node' || f.t === 'img') && !f.oculto && f.id !== a.id && f.id !== b.id && f.pts.length === 2) caixas[f.id] = bl(f); });
    const outras = Object.values(caixas); if (!outras.length) return null;
    const Ac = bbox(a), Bc = bbox(b), p1 = borda(a, Bc.cx, Bc.cy), p2 = borda(b, Ac.cx, Ac.cy), emPx = p => [p[0] * U, p[1] * U];
    const simples = st.rota === 'curva' ? { tipo: 'q', pts: [emPx(p1), emPx([(p1[0] + p2[0]) / 2 + 0.2 * (p2[1] - p1[1]), (p1[1] + p2[1]) / 2 - 0.2 * (p2[0] - p1[0])]), emPx(p2)] } : { tipo: 'linha', pts: [emPx(p1), emPx(p2)] };
    const amostra = Rotas.amostra(simples);
    if (!amostra.slice(1).some((q, i) => outras.some(o => Rotas.atravessa(amostra[i], q, o, 2)))) return null;
    const chave = st.rota + JSON.stringify([A, B, outras]);
    let r = memoRota.get(chave);
    if (r === undefined) {
      caixas.de = A; caixas.para = B;
      if (st.rota === 'curva') r = Rotas.curvada(caixas, A, B, 0, -1); else { const pts = Rotas.direta(caixas, A, B); r = pts ? { tipo: 'linha', pts } : null; }
      if (memoRota.size > 400) memoRota.clear(); memoRota.set(chave, r);
    }
    if (!r) return null;          // sem caminho livre: fica o traço simples
    const P = r.pts.map(p => [p[0] / U, p[1] / U]), n = P.length;
    P[0] = borda(a, P[1][0], P[1][1]); P[n - 1] = borda(b, P[n - 2][0], P[n - 2][1]);          // as pontas encostam no contorno de verdade (elipse, losango)
    let rot;
    if (r.tipo === 'q') rot = [0.25 * P[0][0] + 0.5 * P[1][0] + 0.25 * P[2][0], 0.25 * P[0][1] + 0.5 * P[1][1] + 0.25 * P[2][1]];
    else { let melhor = 0; P.slice(1).forEach((q, i) => { const L = Math.hypot(q[0] - P[i][0], q[1] - P[i][1]); if (L > melhor) { melhor = L; rot = [(q[0] + P[i][0]) / 2, (q[1] + P[i][1]) / 2]; } }); }
    return { tipo: r.tipo, pts: P, raio: (r.raio || 0) / U, rot };
  }
  /** o nome do conector vai acima da linha; se ali cobriria uma caixa e embaixo não, vai embaixo */
  function nomeEmbaixo(rot, texto) {
    const w = Math.min(5, String(texto || '').replace(/[$\\{}]/g, '').length * 0.17 + 0.2);
    const cobre = (y0, y1) => S.formas.some(f => { if ((f.t !== 'node' && f.t !== 'img') || f.oculto || f.pts.length !== 2) return false; const o = bbox(f); return rot[0] - w / 2 < o.x2 && rot[0] + w / 2 > o.x1 && y0 < o.y2 && y1 > o.y1; });
    return cobre(rot[1] + 0.05, rot[1] + 0.45) && !cobre(rot[1] - 0.45, rot[1] - 0.05);
  }
  /** o desvio escrito em TikZ */
  function caminhoTikz(r) {
    const P = r.pts, meio = (p, c, k) => [p[0] + (c[0] - p[0]) * k, p[1] + (c[1] - p[1]) * k];
    const arco = (e, c, s) => ` .. controls ${pt(meio(e, c, 2 / 3))} and ${pt(meio(s, c, 2 / 3))} .. ${pt(s)}`;          // quadrática escrita como cúbica
    if (r.tipo === 'q') return pt(P[0]) + arco(P[0], P[1], P[2]);
    if (r.tipo !== 'suave') return P.map(pt).join(' -- ');
    let s = pt(P[0]);
    for (let i = 1; i < P.length - 1; i++) { const [e, f] = Rotas.quina(P, i, r.raio); s += ' -- ' + pt(e) + arco(e, P[i], f); }
    return s + ' -- ' + pt(P[P.length - 1]);
  }
  /** pontos do conector como aparece no desenho (para a exportação em Matplotlib) */
  function pontosDoConector(a, b, st) {
    if (st.rota === 'orto') return rotaDe(a, b, st);
    const d = desvioDe(a, b, st); if (!d) return null;
    return { pts: Rotas.amostra({ tipo: d.tipo, pts: d.pts, raio: d.raio }, 12), rot: d.rot };
  }
  /** ponto na borda do nó f, na direção do ponto (tx,ty), saindo do centro */
  function borda(f, tx, ty) {
    const B = bbox(f), dx = tx - B.cx, dy = ty - B.cy; if (!dx && !dy) return [B.cx, B.cy];
    const fm = (f.s || {}).forma || 'box', a = B.w / 2 || 1e-6, b = B.h / 2 || 1e-6;
    const k = fm === 'oval' ? 1 / Math.hypot(dx / a, dy / b) : fm === 'diamond' ? 1 / (Math.abs(dx) / a + Math.abs(dy) / b) : 1 / Math.max(Math.abs(dx) / a, Math.abs(dy) / b);
    return [B.cx + dx * k, B.cy + dy * k];
  }
  const matHTML = txt => String(txt || '').split(/(\$[^$]+\$)/).map(s => { if (/^\$[^$]+\$$/.test(s)) { try { return window.katex.renderToString(s.slice(1, -1), { throwOnError: false }); } catch (e) { return esc(s); } } return esc(s); }).join('');
  const urlImg = f => f.src || ('/api/imagem?caminho=' + encodeURIComponent(T.S.caminho || '') + '&arquivo=' + encodeURIComponent('figuras/' + f.arq));

  /* ------------------------------------------------------------------ geometria */
  const px = p => [ox + p[0] * esc_, oy - p[1] * esc_];
  const cm = (x, y) => [(x - ox) / esc_, (oy - y) / esc_];
  const snap = v => encaixa && grade > 0 ? Math.round(v / grade) * grade : Math.round(v * 1000) / 1000;
  const num = v => { const r = Math.round(v * 1000) / 1000; return String(Object.is(r, -0) ? 0 : r); };
  const pt = p => `(${num(p[0])},${num(p[1])})`;
  const TAM_FONTE = { tiny: 7, scriptsize: 9, footnotesize: 10, small: 11, normalsize: 13, large: 15, Large: 18, LARGE: 22 };

  /** expressão em x (notação de calculadora) → função JS e texto do TikZ/pgf */
  function exprJS(e) {
    if (!/^[0-9a-z+\-*/^().,\s]*$/i.test(e)) return null;
    const j = e.replace(/\^/g, '**').replace(/\b(sin|cos|tan|exp|sqrt|abs|ln|log|atan|asin|acos|sinh|cosh|tanh|floor|ceil)\b/g, m => ({ ln: 'Math.log', log: 'Math.log10', abs: 'Math.abs' })[m] || 'Math.' + m).replace(/\bpi\b/g, 'Math.PI').replace(/\be\b/g, 'Math.E');
    try { const f = new Function('x', '"use strict";return (' + j + ')'); f(1); return f; } catch (er) { return null; }
  }
  function exprPgf(e) {
    const conv = s => {          // o pgf usa graus: sin(arg r) = seno com o argumento em radianos
      let r = '', i = 0;
      while (i < s.length) {
        const m = /^(sin|cos|tan)\(/.exec(s.slice(i));
        if (m && (i === 0 || !/[a-z]/i.test(s[i - 1]))) {
          const a = i + m[1].length; let d = 0, k = a;
          for (; k < s.length; k++) { if (s[k] === '(') d++; else if (s[k] === ')') { d--; if (!d) break; } }
          if (k < s.length) { r += m[1] + '((' + conv(s.slice(a + 1, k)) + ') r)'; i = k + 1; continue; }
        }
        r += s[i++];
      }
      return r;
    };
    return conv(e.replace(/\s+/g, '').replace(/\blog\(/g, 'log10(')).replace(/\bx\b/g, '\\x').replace(/\*\*/g, '^');
  }

  /* ------------------------------------------------------------------ TikZ */
  function gera(opcoes) {
    opcoes = opcoes || {};
    const cores = new Map(); const nomeCor = c => { if (!c) return null; c = c.toLowerCase(); if (c === '#000000') return 'black'; if (c === '#ffffff') return 'white'; if (!cores.has(c)) cores.set(c, 'wt' + (cores.size + 1)); return cores.get(c); };
    const corpo = [], nomes = new Map(); let nn = 0;
    S.formas.forEach(f => { if (f.t === 'node' && !f.oculto) nomes.set(f.id, 'n' + (++nn)); });
    // no TikZ a aresta só pode vir depois dos dois vértices que ela liga
    const ordem = [], prontos = new Set(); let espera = [];
    for (const f of S.formas) {
      if (f.t === 'conn') espera.push(f); else { ordem.push(f); if (f.t === 'node') prontos.add(f.id); }
      espera = espera.filter(c => (prontos.has(c.de) && prontos.has(c.para) ? (ordem.push(c), false) : true));
    }
    for (const f of ordem.concat(espera)) {
      if (opcoes.so && !opcoes.so.has(f.id)) continue;
      if (f.oculto) continue;
      const o = [], P = f.pts, st = f.s || {};
      const traco = nomeCor(st.stroke); if (traco && traco !== 'black') o.push(traco);
      if (f.t !== 'text' && f.t !== 'img') {
        if (st.w !== undefined && Math.abs(st.w - 0.4) > 1e-6) o.push('line width=' + num(st.w) + 'pt');
        if (st.dash) o.push(st.dash);
        if (st.fill && /^(rect|ellipse|poly|curve|polyline|node)$/.test(f.t)) { o.push('fill=' + nomeCor(st.fill)); if (st.fop < 1) o.push('fill opacity=' + num(st.fop)); }
      }
      const tip = f.t === 'arrow' ? '->' : (st.tip || '');
      if (tip && /^(line|arrow|polyline|curve|func|conn)$/.test(f.t)) o.push(tip);
      if (st.rot && /^(rect|ellipse)$/.test(f.t)) { const B = bbox(f); o.push('rotate around={' + num(st.rot) + ':(' + num(B.cx) + ',' + num(B.cy) + ')}'); }
      if (f.t === 'rect' && st.raio) o.push('rounded corners=' + num(st.raio) + 'pt');
      const op = o.length ? '[' + o.join(', ') + ']' : '';
      if (f.t === 'line' || f.t === 'arrow') corpo.push(`\\draw${op} ${pt(P[0])} -- ${pt(P[1])};`);
      else if (f.t === 'polyline') corpo.push(`\\draw${op} ${P.map(pt).join(' -- ')};`);
      else if (f.t === 'poly') corpo.push(`\\draw${op} ${P.map(pt).join(' -- ')} -- cycle;`);
      else if (f.t === 'curve') corpo.push(`\\draw${op} plot[${st.closed ? 'smooth cycle' : 'smooth'}] coordinates {${P.map(pt).join(' ')}};`);
      else if (f.t === 'rect') corpo.push(`\\draw${op} ${pt(P[0])} rectangle ${pt(P[1])};`);
      else if (f.t === 'ellipse') { const rx = Math.abs(P[1][0] - P[0][0]) / 2, ry = Math.abs(P[1][1] - P[0][1]) / 2; const c = [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2]; corpo.push(Math.abs(rx - ry) < 1e-6 ? `\\draw${op} ${pt(c)} circle (${num(rx)});` : `\\draw${op} ${pt(c)} ellipse (${num(rx)} and ${num(ry)});`); }
      else if (f.t === 'func') corpo.push(`\\draw[domain=${num(st.a)}:${num(st.b)}, samples=120, smooth, variable=\\x${op ? ', ' + o.join(', ') : ''}] plot (\\x, {${exprPgf(st.expr)}});`);
      else if (f.t === 'axes') {
        const x1 = Math.min(P[0][0], P[1][0]), x2 = Math.max(P[0][0], P[1][0]), y1 = Math.min(P[0][1], P[1][1]), y2 = Math.max(P[0][1], P[1][1]);
        const ox_ = Math.min(Math.max(0, x1), x2), oy_ = Math.min(Math.max(0, y1), y2);
        if (st.grade) corpo.push(`\\draw[very thin, gray!40] (${num(x1)},${num(y1)}) grid[step=1] (${num(x2)},${num(y2)});`);
        corpo.push(`\\draw${op ? op.replace(']', ', ->]') : '[->]'} (${num(x1)},${num(oy_)}) -- (${num(x2)},${num(oy_)}) node[right] {$x$};`);
        corpo.push(`\\draw${op ? op.replace(']', ', ->]') : '[->]'} (${num(ox_)},${num(y1)}) -- (${num(ox_)},${num(y2)}) node[above] {$y$};`);
      } else if (f.t === 'text') {
        const oo = []; if (traco && traco !== 'black') oo.push('text=' + traco); if (st.anchor && st.anchor !== 'center') oo.push('anchor=' + st.anchor); if (st.rot) oo.push('rotate=' + num(st.rot));
        corpo.push(`\\node${oo.length ? '[' + oo.join(', ') + ']' : ''} at ${pt(P[0])} {${st.size && st.size !== 'normalsize' ? '\\' + st.size + ' ' : ''}${f.texto}};`);
      } else if (f.t === 'img') {
        const B = bbox(f), oo = ['anchor=south west', 'inner sep=0pt']; if (st.rot) oo.push('rotate around={' + num(st.rot) + ':(' + num(B.cx) + ',' + num(B.cy) + ')}');
        corpo.push(`\\node[${oo.join(', ')}] at (${num(B.x1)},${num(B.y1)}) {\\includegraphics[width=${num(B.w)}cm,height=${num(B.h)}cm]{figuras/${f.arq}}};`);
      } else if (f.t === 'node') {
        const B = bbox(f), fm = st.forma || 'box';
        const sh = { box: 'rectangle', round: 'rectangle, rounded corners=6pt', diamond: 'diamond', oval: 'ellipse' }[fm] || 'rectangle';
        const oo = ['draw', sh].concat(o, ['minimum width=' + num(B.w) + 'cm', 'minimum height=' + num(B.h) + 'cm', 'inner sep=2pt', 'align=center']);
        if (st.rot) oo.push('rotate=' + num(st.rot));
        corpo.push(`\\node[${oo.join(', ')}] (${nomes.get(f.id)}) at ${pt([B.cx, B.cy])} {${st.size && st.size !== 'normalsize' ? '\\' + st.size + ' ' : ''}${f.texto || ''}};`);
      } else if (f.t === 'conn') {
        const a = nomes.get(f.de), b = nomes.get(f.para); if (!a || !b) continue;
        if (st.rota === 'orto') { const fa = forma(f.de), fb = forma(f.para); if (fa && fb) { const r = rotaDe(fa, fb, st); corpo.push(`\\draw${op} ${r.pts.map(pt).join(' -- ')};`); if (f.texto) corpo.push(`\\node[font=\\small, ${nomeEmbaixo(r.rot, f.texto) ? 'below' : 'above'}] at ${pt(r.rot)} {${f.texto}};`); continue; } }
        { const fa = forma(f.de), fb = forma(f.para), d = fa && fb ? desvioDe(fa, fb, st) : null; if (d) { corpo.push(`\\draw${op} ${caminhoTikz(d)};`); if (f.texto) corpo.push(`\\node[font=\\small, ${nomeEmbaixo(d.rot, f.texto) ? 'below' : 'above'}] at ${pt(d.rot)} {${f.texto}};`); continue; } }
        // aresta curva: mesma curvatura do editor (para a direita de quem anda), com o rótulo sobre a curva, do lado de fora
        if (st.rota === 'curva') { corpo.push(`\\draw${op} (${a}) to[bend right=20]${f.texto ? ' node[midway, auto, swap, font=\\small] {' + f.texto + '}' : ''} (${b});`); continue; }
        const ro = '--';
        const fa_ = forma(f.de), fb_ = forma(f.para), na = fa_ && bbox(fa_), nb = fb_ && bbox(fb_), ex = na && nb ? nb.cx - na.cx : 1, ey = na && nb ? nb.cy - na.cy : 0, troca = ex < -1e-6 || (Math.abs(ex) <= 1e-6 && ey > 0);          // põe o rótulo no lado de cima (ou da direita)
        corpo.push(`\\draw${op} (${a}) ${ro} (${b})${f.texto ? ' node[midway, auto' + (troca ? ', swap' : '') + ', font=\\small] {' + f.texto + '}' : ''};`);
      }
    }
    const defs = [...cores].map(([hex, n]) => `\\definecolor{${n}}{HTML}{${hex.slice(1).toUpperCase()}}`);
    const dado = JSON.stringify({ id: S.id, formas: S.formas.map(f => (f.t === 'img' ? Object.assign({}, f, { src: undefined }) : f)) });          // as imagens não vão no comentário (ficam em figuras/)
    const linhas = ['\\begin{tikzpicture}[x=1cm, y=1cm]', '  % wtex-draw ' + dado].concat(defs.map(l => '  ' + l), corpo.map(l => '  ' + l), ['\\end{tikzpicture}']);
    return opcoes.sem_dado ? linhas.filter(l => !l.includes('% wtex-draw')).join('\n') : linhas.join('\n');
  }
  /** pacotes e bibliotecas TikZ que o desenho atual exige no documento */
  const exigencias = () => ['tikz', 'xcolor'].concat(S.formas.some(f => f.t === 'img') ? ['graphicx'] : [], S.formas.some(f => f.t === 'node' && /^(diamond|oval)$/.test((f.s || {}).forma)) ? ['tikzlib:shapes.geometric'] : []);
  /** imagens do desenho em base64, para a compilação da prévia */
  const arquivosDoDesenho = () => { const r = {}; S.formas.forEach(f => { if (f.t === 'img' && f.src) r['figuras/' + f.arq] = f.src.split(',')[1]; }); return r; };
  const RE_ENV = /\\begin\{tikzpicture\}[\s\S]*?\\end\{tikzpicture\}/g;
  function carregaDeTexto(tex) {
    const m = /%\s*wtex-draw\s+(\{.*\})/.exec(tex);
    if (m) { try { const d = JSON.parse(m[1]); if (Array.isArray(d.formas)) { S.id = d.id || uid(); S.formas = d.formas; selecione([]); desfaz = []; refaz = []; salvaEstado(); return true; } } catch (e) { /* comentário alterado à mão */ } }
    return false;
  }

  /* ------------------------------------------------------------------ interface */
  root.innerHTML = `
    <div class="de-topo">
      <div class="de-modos"><button type="button" data-modo="desenhar" title="Desenho vetorial em 2D e em 3D (vetores, cubo, esfera, cilindro, cone, pirâmide, planos)">✏ Desenho</button><button type="button" data-modo="funcoes" title="Função: curvas, funções e geometria dinâmica (estilo GeoGebra), em 2D e 3D">ƒ Função</button><button type="button" data-modo="scn2" title="Simulação: monte cenas de física com peças prontas (2D ou 3D) e rode em pygame com controles">🧪 Simulação</button><button type="button" data-modo="py" title="Python: plataforma geral da linguagem para testar códigos rápidos (editor com cores, saída, imagens)">🐍 Python</button><button type="button" data-modo="motor">🧩 TikZ Editor</button></div>
      <span class="grow"></span><span class="de-msg muted"></span>
    </div>
    <div class="de-sub" data-grupo="desenho" hidden><button type="button" data-sub="desenhar">✏ 2D</button><button type="button" data-sub="d3">📦 3D</button><button type="button" data-sub="codigo">⌨ TikZ</button><button type="button" data-sub="mpl">📈 Matplotlib</button></div>
    <div class="de-corpo" data-p="desenhar">
      <div class="de-ferr"></div>
      <div class="de-meio">
        <div class="de-barra">
          <button type="button" class="btn sm" data-da="desfaz" title="Desfazer (Ctrl+Z)">↶</button><button type="button" class="btn sm" data-da="refaz" title="Refazer (Ctrl+Y)">↷</button>
          <label class="ck"><input type="checkbox" class="de-encaixa"> encaixar na grade</label>
          <label class="ck" title="Ao arrastar, alinha bordas e centros com os outros objetos e mostra a linha-guia (segure Alt para desligar na hora)"><input type="checkbox" class="de-guias"> guias</label>
          <select class="de-grade campo" title="Passo da grade"><option value="0.25">0,25 cm</option><option value="0.5">0,5 cm</option><option value="1">1 cm</option></select>
          <button type="button" class="btn sm" data-da="menos" title="Afastar">−</button><button type="button" class="btn sm" data-da="mais" title="Aproximar">＋</button><button type="button" class="btn sm" data-da="centra" title="Centralizar a vista">⌖</button><button type="button" class="btn sm" data-da="ajusta" title="Ajustar o zoom para ver o desenho todo (Ctrl+0)">⤢</button>
          <button type="button" class="btn sm" data-da="novo" title="Apagar tudo e começar outro desenho">Novo</button><button type="button" class="btn sm primary" data-da="modelos" title="Modelos prontos: diagramas, homologia, superfícies, grafos, curvas…">📋 Modelos</button>
          <span class="grow"></span><span class="de-pos muted"></span>
        </div>
        <div class="de-tela"><svg class="de-svg" xmlns="http://www.w3.org/2000/svg"></svg></div>
      </div>
      <div class="de-div" title="Arraste para ajustar a largura da lateral (duplo clique restaura)"></div>
      <div class="de-lado">
        <div class="de-ltabs"><button type="button" data-lt="estilos" class="on">Estilos</button><button type="button" data-lt="codigo">Códigos</button><button type="button" data-lt="exportar">Exportar</button></div>
        <div class="de-lp" data-lp="estilos"><div class="de-prop"></div></div>
        <div class="de-lp" data-lp="codigo" hidden>
          <div class="de-tex-cab"><b class="de-cod-tit">Código TikZ</b><span class="grow"></span>
            <button type="button" class="btn sm" data-da="previa" title="Compila e mostra o resultado real (LaTeX)">▶ Prévia</button>
            <button type="button" class="btn sm" data-da="copia">Copiar</button></div>
          <textarea class="de-tex" readonly spellcheck="false"></textarea>
          <div class="de-previa"></div>
        </div>
        <div class="de-lp" data-lp="exportar" hidden>
          <div class="de-acoes de-acoes-col">
            <button type="button" class="btn sm primary" data-da="insere" title="Insere o \\begin{tikzpicture} no documento (no cursor ou depois do bloco selecionado)">⤓ Inserir no documento</button>
            <button type="button" class="btn sm" data-da="atualiza" title="Troca no documento o desenho que foi aberto ou inserido por aqui">⟳ Atualizar no documento</button>
            <button type="button" class="btn sm" data-da="abre" title="Lista os \\begin{tikzpicture} do documento para editar">📂 Abrir do documento…</button>
            <button type="button" class="btn sm" data-da="pdf" title="Salva a figura como PDF na pasta “figuras” e insere \\includegraphics">PDF em figuras/</button>
            <button type="button" class="btn sm" data-da="d-py" title="Gera o código matplotlib equivalente a este desenho e abre no modo matplotlib">→ matplotlib</button>
          </div>
          <details class="de-det de-img-ex" open><summary>Imagem (PNG, JPG, SVG)</summary>
            <div class="de-exl"><label>Formato <select class="campo dx-fmt"><option value="png">PNG</option><option value="jpg">JPG</option><option value="svg">SVG (vetorial)</option><option value="latex">PNG via LaTeX (fórmulas fiéis)</option></select></label><label>Escala <select class="campo dx-esc"><option>1</option><option selected>2</option><option>3</option><option>4</option></select>×</label></div>
            <div class="de-exl"><label>Fundo <select class="campo dx-fundo"><option value="branco">branco</option><option value="transp">transparente</option><option value="preto">escuro</option></select></label><label>Margem <input class="campo dx-mar" type="number" min="0" max="100" value="12" style="width:56px"> px</label></div>
            <div class="de-exl"><label class="ck"><input type="checkbox" class="dx-grade"> incluir grade</label><label class="ck"><input type="checkbox" class="dx-sel"> só a seleção</label></div>
            <div class="de-exl"><input class="campo dx-nome" value="desenho" size="12" title="Nome do arquivo"><button type="button" class="btn sm primary" data-da="img-baixa">⬇ Baixar</button><button type="button" class="btn sm" data-da="img-copia">⧉ Copiar imagem</button></div>
            <div class="muted small">PNG/JPG/SVG saem direto do editor (rápido). Com fórmulas ($…$), prefira “PNG via LaTeX”.</div>
          </details>
        </div>
      </div>
    </div>
    <div class="de-corpo de-cod" data-p="codigo" hidden>
      <div class="de-col"><div class="de-tex-cab"><b>Código TikZ</b> <span class="muted">(só o \\begin{tikzpicture}…\\end{tikzpicture}; pgfplots/tikz-cd também)</span><span class="grow"></span><button type="button" class="btn sm dc-traz" data-da="c-traz" title="Gera o código TikZ do que está aberto na aba-mãe">↻ Trazer do desenho</button>
        <label class="ck"><input type="checkbox" class="dc-auto" checked> prévia automática</label><button type="button" class="btn sm" data-da="c-prev">▶ Compilar</button></div>
        <textarea class="de-tex dc-ta" spellcheck="false" placeholder="\\begin{tikzpicture}&#10;  \\draw[->] (0,0) -- (3,0);&#10;\\end{tikzpicture}"></textarea>
        <div class="de-ex"><label>Pacotes extras <input class="dc-pac campo" placeholder="pgfplots, tikz-cd" size="22"></label><label>Bibliotecas TikZ <input class="dc-lib campo" placeholder="arrows.meta, calc" size="22"></label></div>
        <div class="de-acoes"><button type="button" class="btn sm primary" data-da="c-insere">⤓ Inserir no documento</button><button type="button" class="btn sm" data-da="c-copia">Copiar</button><button type="button" class="btn sm" data-da="c-abre">📂 Abrir do documento…</button><button type="button" class="btn sm" data-da="c-pdf">PDF em figuras/</button><button type="button" class="btn sm" data-da="c-desenho" title="Carrega no editor visual (só desenhos feitos aqui, com o comentário wtex-draw)">↩ Editar como desenho</button></div></div>
      <div class="de-col"><div class="de-tex-cab"><b>Prévia</b><span class="grow"></span><span class="dc-msg muted"></span></div><div class="de-previa de-previa-g"></div></div>
    </div>
    <div class="de-sub" data-grupo="sim" hidden><button type="button" data-sub="scn2">✏ Cena 2D</button><button type="button" data-sub="scn3">🧊 Cena 3D</button><button type="button" data-sub="pyg">🎮 Pygame</button><button type="button" data-sub="sim">📋 Modelos</button></div>
    <div class="de-sub" data-grupo="funcoes" hidden><button type="button" data-sub="funcoes">✏ 2D</button><button type="button" data-sub="tresd">🧊 3D</button><button type="button" data-sub="codigo">⌨ TikZ</button><button type="button" data-sub="mpl">📈 Matplotlib</button></div>
    <div class="de-corpo de-wf" data-p="funcoes" hidden></div>
    <div class="de-corpo de-wf" data-p="tresd" hidden></div>
    <div class="de-corpo de-wf" data-p="sim" hidden></div>
    <div class="de-corpo de-wf" data-p="scn" hidden></div>
    <div class="de-corpo de-wf" data-p="pyg" hidden></div>
    <div class="de-corpo de-wf" data-p="d3" hidden></div>
    <div class="de-corpo" data-p="py" hidden></div>
    <div class="de-corpo de-motor" data-p="motor" hidden></div>
    <div class="de-corpo de-cod" data-p="mpl" hidden>
      <div class="de-col"><div class="de-tex-cab"><b>Código matplotlib</b> <span class="muted">— gráfico estático ou animação (<code>plt</code> e <code>np</code> já importados)</span><span class="grow"></span><button type="button" class="btn sm dm-traz" data-da="mp-traz" title="Gera o código matplotlib do que está aberto na aba-mãe">↻ Trazer do desenho</button><button type="button" class="btn sm" data-da="m-exemplo">Exemplo</button></div>
        <textarea class="de-tex dc-ta dm-ta" spellcheck="false"></textarea>
        <div class="de-acoes"><button type="button" class="btn sm primary" data-da="p-roda" title="pygame: abre a janela · matplotlib animado: gera GIF/MP4 · gráfico simples: mostra a figura">▶ Rodar</button><button type="button" class="btn sm" data-da="p-parar">■ Parar</button><button type="button" class="btn sm" data-da="p-lr" title="Cria um projeto do Editor de Vídeo com o último vídeo gerado">🎬 Levar para o Editor de Vídeo</button><button type="button" class="btn sm" data-da="p-grava" title="Roda o pygame sem janela e grava um vídeo MP4 (segundos ao lado)">⏺ Gravar vídeo</button><label class="muted small">por <input type="number" class="campo dm-seg" value="8" min="1" max="60" style="width:52px"> s</label></div>
        <div class="de-ex"><label>Nome do arquivo <input class="dm-nome campo" value="grafico" size="14"></label><button type="button" class="btn sm" data-da="m-pdf">PDF em figuras/</button><button type="button" class="btn sm" data-da="m-png">PNG em figuras/</button><button type="button" class="btn sm" data-da="m-copia">Copiar código</button></div>
        <div class="dm-st muted small"></div></div>
      <div class="de-col"><div class="de-tex-cab"><b>Resultado</b><span class="grow"></span><span class="dm-msg muted"></span></div><div class="de-previa de-previa-g"></div><pre class="dm-log small"></pre></div>
    </div>`;
  const $ = s => root.querySelector(s);
  const svg = $('.de-svg'), taTex = $('.de-tex'), msg = t => { $('.de-msg').textContent = t || ''; };
  let msgT = 0; const aviso = (t, ms) => { msg(t); clearTimeout(msgT); msgT = setTimeout(() => msg(''), ms || 3500); };
  const ferrEl = $('.de-ferr');
  ferrEl.innerHTML = FERR.map(([k, ic, tt]) => `<button type="button" class="de-fb" data-f="${k}" title="${esc(tt)}">${ic}</button>`).join('');

  /* ------------------------------------------------------------------ desenho do canvas */
  function seta(a, b, tam, cor) {          // ponta de seta em b, vinda de a (px)
    const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, ux = dx / d, uy = dy / d;
    const p1 = [b[0] - ux * tam + uy * tam * .38, b[1] - uy * tam - ux * tam * .38], p2 = [b[0] - ux * tam - uy * tam * .38, b[1] - uy * tam + ux * tam * .38];
    return `<polygon points="${b} ${p1} ${p2}" fill="${cor}" stroke="none"/>`;
  }
  function curvaPath(pp, fechada) {          // Catmull-Rom → Bézier
    const n = pp.length; if (n < 2) return '';
    const g = i => pp[(i + n) % n], seg = [];
    let d = 'M' + pp[0];
    const lim = fechada ? n : n - 1;
    for (let i = 0; i < lim; i++) {
      const p0 = fechada ? g(i - 1) : pp[Math.max(0, i - 1)], p1 = g(i), p2 = g(i + 1), p3 = fechada ? g(i + 2) : pp[Math.min(n - 1, i + 2)];
      const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += `C${c1} ${c2} ${p2}`;
    }
    return d + (fechada ? 'Z' : '') + seg.join('');
  }
  /** texto/fórmula dentro do SVG (KaTeX numa caixa HTML); an = âncora do TikZ */
  /* o texto cresce e encolhe com o zoom, na proporção do TikZ compilado (x=1cm; normalsize = 10 pt): o que se vê na tela é o que sai no PDF */
  const escalaTexto = () => esc_ * (10 / 28.45) / (13 * 1.21);          // 13 px = normalsize da tabela; 1.21 = tamanho do KaTeX
  function textoSvg(x, y, txt, fs, cor, an, rot, larg, alt) {
    const z = escalaTexto(); fs = Math.round(fs * z * 100) / 100; larg = (larg || 420) * Math.max(1, z); alt = (alt || 140) * Math.max(1, z);
    const jx = /east/.test(an) ? 'flex-end' : /west/.test(an) ? 'flex-start' : 'center', jy = /north/.test(an) ? 'flex-start' : /south/.test(an) ? 'flex-end' : 'center';
    const bx = /east/.test(an) ? x - larg : /west/.test(an) ? x : x - larg / 2, by = /north/.test(an) ? y : /south/.test(an) ? y - alt : y - alt / 2;
    return `<foreignObject x="${bx}" y="${by}" width="${larg}" height="${alt}" style="overflow:visible;pointer-events:none" ${rot ? `transform="rotate(${-rot} ${x} ${y})"` : ''}><div xmlns="http://www.w3.org/1999/xhtml" style="width:100%;height:100%;display:flex;justify-content:${jx};align-items:${jy};font-size:${fs}px;color:${cor};font-family:serif;text-align:center;line-height:1.15;white-space:pre-wrap">${matHTML(txt)}</div></foreignObject>`;
  }
  function desenhaForma(f) {
    const st = f.s || {}, P = f.pts.map(px), cor = st.stroke || '#000', w = Math.max(1, (st.w || 0.8) * 1.6), dash = st.dash === 'dashed' ? '8 5' : st.dash === 'dotted' ? '2 4' : '';
    const fill = st.fill ? st.fill : 'none', fop = st.fill ? st.fop : 1;
    const base = `stroke="${cor}" stroke-width="${w}" ${dash ? `stroke-dasharray="${dash}"` : ''} fill="${fill}" fill-opacity="${fop}" stroke-linejoin="round" stroke-linecap="round"`;
    const tip = f.t === 'arrow' ? '->' : (st.tip || ''); const tam = 8 + w;
    let g = '', hit = '', centro = null;
    if (RETANG.has(f.t) && f.pts.length === 2) { const B = bbox(f); centro = px([B.cx, B.cy]); }
    if (f.t === 'line' || f.t === 'arrow' || f.t === 'polyline' || f.t === 'poly') {
      const d = 'M' + P.map(p => p.join(' ')).join('L') + (f.t === 'poly' ? 'Z' : '');
      g = `<path d="${d}" ${base}${f.t === 'poly' ? '' : ' fill="none"'}/>`; hit = d;
      if (f.t !== 'poly' && P.length > 1) { if (tip.includes('>')) g += seta(P[P.length - 2], P[P.length - 1], tam, cor); if (tip.includes('<')) g += seta(P[1], P[0], tam, cor); }
    } else if (f.t === 'curve') {
      const d = curvaPath(P, st.closed); g = `<path d="${d}" ${base}${st.closed ? '' : ' fill="none"'}/>`; hit = d;
      if (!st.closed && P.length > 1) { if (tip.includes('>')) g += seta(P[P.length - 2], P[P.length - 1], tam, cor); if (tip.includes('<')) g += seta(P[1], P[0], tam, cor); }
    } else if (f.t === 'rect') { const x = Math.min(P[0][0], P[1][0]), y = Math.min(P[0][1], P[1][1]), ww = Math.abs(P[1][0] - P[0][0]), hh = Math.abs(P[1][1] - P[0][1]); g = `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" rx="${(st.raio || 0) * 1.33}" ${base}/>`; hit = `M${x} ${y}h${ww}v${hh}h-${ww}Z`; }
    else if (f.t === 'ellipse') { const cx = (P[0][0] + P[1][0]) / 2, cy = (P[0][1] + P[1][1]) / 2, rx = Math.abs(P[1][0] - P[0][0]) / 2, ry = Math.abs(P[1][1] - P[0][1]) / 2; g = `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" ${base}/>`; hit = `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`; }
    else if (f.t === 'img') { const x = Math.min(P[0][0], P[1][0]), y = Math.min(P[0][1], P[1][1]), ww = Math.abs(P[1][0] - P[0][0]), hh = Math.abs(P[1][1] - P[0][1]); g = `<image href="${esc(urlImg(f))}" x="${x}" y="${y}" width="${ww}" height="${hh}" preserveAspectRatio="none"/>`; hit = `M${x} ${y}h${ww}v${hh}h-${ww}Z`; }
    else if (f.t === 'node') {
      const x = Math.min(P[0][0], P[1][0]), y = Math.min(P[0][1], P[1][1]), ww = Math.abs(P[1][0] - P[0][0]), hh = Math.abs(P[1][1] - P[0][1]), fm = st.forma || 'box', cx = x + ww / 2, cy = y + hh / 2;
      const fundo = st.fill ? '' : ' fill="#ffffff"';
      if (fm === 'oval') { g = `<ellipse cx="${cx}" cy="${cy}" rx="${ww / 2}" ry="${hh / 2}" ${base}${fundo}/>`; hit = `M${x} ${cy}a${ww / 2} ${hh / 2} 0 1 0 ${ww} 0a${ww / 2} ${hh / 2} 0 1 0 ${-ww} 0Z`; }
      else if (fm === 'diamond') { const d = `M${cx} ${y}L${x + ww} ${cy}L${cx} ${y + hh}L${x} ${cy}Z`; g = `<path d="${d}" ${base}${fundo}/>`; hit = d; }
      else { g = `<rect x="${x}" y="${y}" width="${ww}" height="${hh}" rx="${fm === 'round' ? 8 : 0}" ${base}${fundo}/>`; hit = `M${x} ${y}h${ww}v${hh}h-${ww}Z`; }
      g += textoSvg(cx, cy, f.texto || '', TAM_FONTE[st.size] || 13, st.stroke || '#000', 'center', 0, Math.max(10, ww - 8), Math.max(10, hh - 4));
    } else if (f.t === 'conn') {
      const a = forma(f.de), b = forma(f.para);
      if (!a || !b) return '';
      const A = bbox(a), B = bbox(b);
      let q1, q2, d, fim, ini, meio = null;
      const volta = desvioDe(a, b, st);
      const baixo = !!(f.texto && volta && nomeEmbaixo(volta.rot, f.texto));
      if (volta) { const Q = volta.pts.map(px); meio = px(volta.rot); q1 = Q[0]; q2 = Q[Q.length - 1]; ini = Q[1]; fim = Q[Q.length - 2]; d = Rotas.svg({ tipo: volta.tipo, pts: Q, raio: volta.raio * esc_ }); }
      else if (st.rota === 'orto') { const r = rotaDe(a, b, st), Q = r.pts.map(px); meio = px(r.rot); q1 = Q[0]; q2 = Q[Q.length - 1]; ini = Q[1]; fim = Q[Q.length - 2]; d = 'M' + Q.map(pp => pp.join(' ')).join('L'); }
      else { q1 = px(borda(a, B.cx, B.cy)); q2 = px(borda(b, A.cx, A.cy)); fim = q1; ini = q2; }
      if (volta || st.rota === 'orto') { /* d já está pronto */ } else if (st.rota === 'curva') { const mx = (q1[0] + q2[0]) / 2, my = (q1[1] + q2[1]) / 2, dx = q2[0] - q1[0], dy = q2[1] - q1[1], c = [mx - dy * 0.2, my + dx * 0.2]; d = `M${q1}Q${c} ${q2}`; fim = c; ini = c; } else d = `M${q1}L${q2}`;
      g = `<path d="${d}" ${base} fill="none"/>`; hit = d;
      if (tip.includes('>')) g += seta(fim, q2, tam, cor); if (tip.includes('<')) g += seta(ini, q1, tam, cor);
      if (f.texto && st.rota === 'curva' && !volta) { const dx = q2[0] - q1[0], dy = q2[1] - q1[1], L = Math.hypot(dx, dy) || 1; g += textoSvg((q1[0] + q2[0]) / 2 - dy * 0.1 - dy / L * 11 * escalaTexto(), (q1[1] + q2[1]) / 2 + dx * 0.1 + dx / L * 11 * escalaTexto(), f.texto, 12, cor, 'center', 0, 200, 40); }
      else if (f.texto && !meio) { let nx = q2[1] - q1[1], ny = q1[0] - q2[0]; const L = Math.hypot(nx, ny) || 1; nx /= L; ny /= L; if (ny > 1e-6 || (Math.abs(ny) <= 1e-6 && nx < 0)) { nx = -nx; ny = -ny; }
        g += textoSvg((q1[0] + q2[0]) / 2 + nx * 11 * escalaTexto(), (q1[1] + q2[1]) / 2 + ny * 11 * escalaTexto(), f.texto, 12, cor, 'center', 0, 200, 40); }
      else if (f.texto) { const mm = meio || [(q1[0] + q2[0]) / 2, (q1[1] + q2[1]) / 2]; g += textoSvg(mm[0], mm[1] + (baixo || (!volta && meio && nomeEmbaixo(rotaDe(a, b, st).rot, f.texto)) ? 11 : -10) * escalaTexto(), f.texto, 12, cor, 'center', 0, 200, 40); }
    } else if (f.t === 'func') {
      const fn = exprJS(st.expr); const pts = [];
      if (fn) { const a = +st.a, b = +st.b, N = 160; for (let i = 0; i <= N; i++) { const x = a + (b - a) * i / N; let y; try { y = fn(x); } catch (e) { y = NaN; } pts.push(isFinite(y) && Math.abs(y) < 200 ? px([x, y]) : null); } }
      let d = '', pen = false; pts.forEach(p => { if (!p) { pen = false; return; } d += (pen ? 'L' : 'M') + p.map(v => Math.round(v * 10) / 10).join(' '); pen = true; });
      g = `<path d="${d || 'M0 0'}" ${base} fill="none"/>`; hit = d;
      if (!fn) g += `<text x="${P[0][0]}" y="${P[0][1]}" fill="#c33" font-size="11">expressão inválida</text>`;
    } else if (f.t === 'axes') {
      const x1 = Math.min(f.pts[0][0], f.pts[1][0]), x2 = Math.max(f.pts[0][0], f.pts[1][0]), y1 = Math.min(f.pts[0][1], f.pts[1][1]), y2 = Math.max(f.pts[0][1], f.pts[1][1]);
      const o_x = Math.min(Math.max(0, x1), x2), o_y = Math.min(Math.max(0, y1), y2);
      let gr = ''; if (st.grade) { for (let x = Math.ceil(x1); x <= x2; x++) gr += `M${px([x, y1])}L${px([x, y2])}`; for (let y = Math.ceil(y1); y <= y2; y++) gr += `M${px([x1, y])}L${px([x2, y])}`; g += `<path d="${gr}" stroke="#bbb" stroke-width=".6" fill="none"/>`; }
      const a = px([x1, o_y]), b = px([x2, o_y]), c = px([o_x, y1]), d2 = px([o_x, y2]);
      g += `<path d="M${a}L${b}M${c}L${d2}" ${base} fill="none"/>` + seta(a, b, tam, cor) + seta(c, d2, tam, cor) + `<text x="${b[0] + 6}" y="${b[1] + 4}" font-size="13" font-style="italic" fill="${cor}">x</text><text x="${d2[0] + 5}" y="${d2[1] - 4}" font-size="13" font-style="italic" fill="${cor}">y</text>`;
      hit = `M${a}L${b}M${c}L${d2}`;
    } else if (f.t === 'text') {
      const fs = TAM_FONTE[st.size] || 13, an = st.anchor || 'center';
      g = textoSvg(P[0][0], P[0][1], f.texto, fs, cor, an, st.rot);
      const fsT = fs * escalaTexto(), conteudo = String(f.texto).replace(/\$/g, ''), wd = Math.max(20, conteudo.length * fsT * .6), x0 = /east/.test(an) ? P[0][0] - wd : /west/.test(an) ? P[0][0] : P[0][0] - wd / 2;
      hit = `M${x0} ${P[0][1] - fsT}h${wd}v${fsT * 1.8}h-${wd}Z`;
    }
    const ativo = sels.has(f.id), rot = st.rot && centro && f.t !== 'text' ? ` transform="rotate(${-st.rot} ${centro[0]} ${centro[1]})"` : '';
    const alvoConn = conn1 === f.id ? ' alvo' : '';
    return `<g class="de-f${ativo ? ' sel' : ''}${alvoConn}" data-id="${f.id}"${rot}>${g}<path class="de-hit" d="${hit}" fill="${st.fill || f.t === 'text' || f.t === 'img' || f.t === 'node' ? '#0000' : 'none'}" stroke="#0000" stroke-width="12"/></g>`;
  }
  function alças(f) {
    if (f.t === 'conn') { const a = forma(f.de), b = forma(f.para); if (!a || !b || (f.s || {}).rota !== 'orto') return ''; const r = rotaDe(a, b, f.s); if (r.desvio) return ''; const m = px([(r.pts[1][0] + r.pts[2][0]) / 2, (r.pts[1][1] + r.pts[2][1]) / 2]); return `<rect class="de-h" data-h="q" x="${m[0] - 5}" y="${m[1] - 5}" width="10" height="10" style="cursor:${r.eixo === 'x' ? 'ew' : 'ns'}-resize"/>`; }
    const pts = f.pts.map(px); let h = '';
    if (RETANG.has(f.t)) { const [a, b] = pts; [[a[0], a[1]], [b[0], b[1]], [a[0], b[1]], [b[0], a[1]]].forEach((q, i) => { h += `<rect class="de-h" data-h="${i}" x="${q[0] - 4}" y="${q[1] - 4}" width="8" height="8"/>`; }); h += `<path d="M${a[0]} ${a[1]}H${b[0]}V${b[1]}H${a[0]}Z" class="de-caixa"/>`; }
    else pts.forEach((q, i) => { h += `<rect class="de-h" data-h="${i}" x="${q[0] - 4}" y="${q[1] - 4}" width="8" height="8"/>`; });
    if (f.t === 'func') h = `<rect class="de-h" data-h="0" x="${pts[0][0] - 4}" y="${pts[0][1] - 4}" width="8" height="8"/>`;
    return h;
  }
  function desenha() {
    const w = svg.clientWidth || 800, h = svg.clientHeight || 500;
    let grid = '';
    const gx0 = Math.floor(cm(0, 0)[0]), gx1 = Math.ceil(cm(w, 0)[0]), gy0 = Math.floor(cm(0, h)[1]), gy1 = Math.ceil(cm(0, 0)[1]);
    if (esc_ >= 14) { for (let x = gx0; x <= gx1; x++) grid += `M${px([x, 0])[0]} 0V${h}`; for (let y = gy0; y <= gy1; y++) grid += `M0 ${px([0, y])[1]}H${w}`; }
    const eixos = `<path d="M${ox} 0V${h}M0 ${oy}H${w}" class="de-eixo"/>`;
    const unica = sels.size === 1 ? forma(sel) : null;
    const b = banda ? `<rect class="de-banda" x="${Math.min(banda.x0, banda.x1)}" y="${Math.min(banda.y0, banda.y1)}" width="${Math.abs(banda.x1 - banda.x0)}" height="${Math.abs(banda.y1 - banda.y0)}"/>` : '';
    svg.innerHTML = `<path d="${grid}" class="de-grade"/>${eixos}` + S.formas.filter(visivel).map(desenhaForma).join('') + (tmp ? desenhaForma(tmp) : '') + (unica ? alças(unica) : '') + guias.map(g => { const a = px(g.e === 'x' ? [g.v, g.de] : [g.de, g.v]), z = px(g.e === 'x' ? [g.v, g.ate] : [g.ate, g.v]); return `<path class="de-guia" d="M${a}L${z}" stroke="#e91e63" stroke-width="1" stroke-dasharray="5 3" fill="none" style="pointer-events:none"/>`; }).join('') + b;
  }
  /** o campo mostra só o código do objeto selecionado (se houver); o valor devolvido é sempre o desenho inteiro */
  function geraTex() { const c = gera(); taTex.value = sels.size ? gera({ so: new Set(sels) }) : c; const ct = $('.de-cod-tit'); if (ct) ct.textContent = sels.size ? 'Código do objeto selecionado' : 'Código TikZ'; return c; }
  /* só 4 quadradinhos: as cores usadas por último (a mais nova primeiro); antes de usar alguma, quatro cores comuns */
  const CORES_INICIAIS = ['#000000', '#c62828', '#1565c0', '#2e7d32'];
  const ehCor = c => /^#[0-9a-f]{6}$/i.test(c || '');
  function coresRecentes() {
    const l = [...(ls.get('cores', []) || []), ...CORES_INICIAIS].filter(ehCor).map(c => c.toLowerCase());
    return [...new Set(l)].slice(0, 4);
  }
  const usaCor = c => { if (ehCor(c)) ls.set('cores', [c.toLowerCase(), ...coresRecentes().filter(x => x !== c.toLowerCase())].slice(0, 4)); };
  const ICONE_CONTA = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m13.5 6.5 4 4"/><path d="M15.5 8.5 7 17l-3 1 1-3 8.500-8.500"/><path d="m12 5 7 7 1.6-1.6a2 2 0 0 0 0-2.8l-.7-.7a3 3 0 1 0-4.2-4.2l-.7-.7a2 2 0 0 0-2.8 0Z" fill="currentColor" stroke="none" transform="translate(-.6 .6) scale(.98)"/></svg>';
  function escolheCor(k, c) { usaCor(c); aplicaProp(k, c.toLowerCase()); }
  /* conta-gotas: o do navegador pega a cor de qualquer ponto da tela; sem ele, a cor vem do objeto do desenho em que se clicar */
  async function contaGotas(k) {
    if (window.EyeDropper) {
      root.classList.add('de-pegando');          // no tema escuro o desenho é mostrado com as cores invertidas: o filtro sai enquanto se pega a cor
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      try { const r = await new window.EyeDropper().open(); escolheCor(k, r.sRGBHex); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
      finally { root.classList.remove('de-pegando'); }
    }
    pegaDoDesenho(k);
  }
  let cancelaPega = null;
  function pegaDoDesenho(k) {
    if (cancelaPega) cancelaPega();
    const antes = svg.style.cursor; svg.style.cursor = 'copy';
    const clique = ev => {
      ev.preventDefault(); ev.stopImmediatePropagation();
      const alvo = ev.target.closest('.de-f'), f = alvo && forma(alvo.dataset.id);
      const c = f && (k === 'fill' && ehCor(f.s.fill) ? f.s.fill : f.s.stroke);
      cancelaPega();
      if (ehCor(c)) escolheCor(k, c); else aviso('Nada para copiar ali: clique num objeto do desenho.');
    };
    const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopImmediatePropagation(); cancelaPega(); } };
    cancelaPega = () => { svg.removeEventListener('pointerdown', clique, true); document.removeEventListener('keydown', tecla, true); svg.style.cursor = antes; cancelaPega = null; };
    svg.addEventListener('pointerdown', clique, true); document.addEventListener('keydown', tecla, true);
    aviso('Conta-gotas: clique num objeto do desenho para copiar a cor dele (Esc cancela).');
  }
  function propriedades() {
    const alvo = selecionadas(), f = alvo.length === 1 ? alvo[0] : null, multi = alvo.length > 1;
    const st = f ? f.s : (alvo[0] ? alvo[0].s : S.estilo), el = $('.de-prop');
    const t = f ? f.t : null, tipos = new Set(alvo.map(x => x.t));
    const tem = re => !alvo.length || alvo.some(x => re.test(x.t));
    const linha = (r, c) => `<label class="de-l"><span>${r}</span>${c}</label>`;
    const sw = k => `<span class="de-sws">${coresRecentes().map(c => `<button type="button" class="de-sw" data-sw="${k}" data-cor="${c}" style="background:${c}" title="Usada recentemente: ${c}" aria-label="Cor ${c}"></button>`).join('')}<button type="button" class="de-conta" data-conta="${k}" title="Conta-gotas: pegar a cor de onde você clicar" aria-label="Conta-gotas">${ICONE_CONTA}</button></span>`;
    const linhaCor = (r, c) => `<div class="de-l de-lcor"><span>${r}</span><div class="de-cor">${c}</div></div>`;          // div, não label: dentro de um label o clique no quadradinho acionaria o seletor
    const comTraco = !alvo.length || [...tipos].some(x => !/^(text|img)$/.test(x)), comSeta = tem(/^(line|polyline|curve|func|conn)$/), comPreench = tem(/^(rect|ellipse|poly|curve|polyline|node)$/);
    const nomeT = { line: 'linha', arrow: 'seta', rect: 'retângulo', ellipse: 'elipse', poly: 'polígono', polyline: 'poligonal', curve: 'curva', func: 'f(x)', axes: 'eixos', text: 'texto', img: 'imagem', node: 'caixa do diagrama', conn: 'conexão' };
    el.innerHTML = `<div class="de-tit">${f ? 'Propriedades — ' + nomeT[f.t] : multi ? alvo.length + ' objetos selecionados' : 'Estilos'}</div>`
      + (tipos.size === 1 && t === 'img' ? '' : linhaCor('Cor', `<input type="color" data-k="stroke" value="${st.stroke}">${sw('stroke')}`))
      + (comTraco ? linha('Espessura', `<select data-k="w" class="campo">${[0.4, 0.8, 1.2, 1.6, 2.4, 4].map(v => `<option ${+st.w === v ? 'selected' : ''} value="${v}">${v} pt</option>`).join('')}</select>`)
        + linha('Traço', `<select data-k="dash" class="campo"><option value="">contínuo</option><option value="dashed" ${st.dash === 'dashed' ? 'selected' : ''}>tracejado</option><option value="dotted" ${st.dash === 'dotted' ? 'selected' : ''}>pontilhado</option></select>`) : '')
      + (comSeta && t !== 'arrow' ? linha('Pontas', `<select data-k="tip" class="campo">${[['', 'nenhuma'], ['->', 'final →'], ['<-', 'início ←'], ['<->', 'ambas ↔']].map(([v, n]) => `<option value="${v}" ${st.tip === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`) : '')
      + (comPreench ? linhaCor('Preench.', `<input type="checkbox" data-k="temfill" ${st.fill ? 'checked' : ''}><input type="color" data-k="fill" value="${st.fill || '#4a8cff'}"><input type="range" data-k="fop" min="0.05" max="1" step="0.05" value="${st.fop}" title="Opacidade">${sw('fill')}`) : '')
      + (tem(/^rect$/) ? linha('Cantos', `<input class="campo" type="number" min="0" max="40" step="1" data-k="raio" value="${st.raio || 0}" style="width:60px"> pt (arredondados)`) : '')
      + (tem(/^curve$/) ? linha('Curva', `<label class="ck"><input type="checkbox" data-k="closed" ${st.closed ? 'checked' : ''}> fechada</label>`) : '')
      + (tem(/^axes$/) ? linha('Eixos', `<label class="ck"><input type="checkbox" data-k="grade" ${st.grade ? 'checked' : ''}> grade de 1 cm</label>`) : '')
      + (tem(/^func$/) ? linha('f(x) =', `<input class="campo" data-k="expr" value="${esc(st.expr)}" placeholder="sin(x)" size="14">`) + linha('de x =', `<input class="campo" type="number" step="0.5" data-k="a" value="${st.a}" style="width:60px"> até <input class="campo" type="number" step="0.5" data-k="b" value="${st.b}" style="width:60px">`) : '')
      + (f && /^(text|node|conn)$/.test(f.t) ? linha(f.t === 'conn' ? 'Rótulo' : 'Texto', `<input class="campo" data-t="texto" value="${esc(f.texto || '')}" size="16" placeholder="use $x^2$ para fórmulas">`) + `<div class="de-fmat">${matHTML(f.texto || '')}</div>` : '')
      + (f && f.t === 'node' ? linha('Forma', `<select data-k="forma" class="campo">${[['box', 'caixa'], ['round', 'caixa arredondada'], ['diamond', 'decisão (losango)'], ['oval', 'elipse']].map(([v, n]) => `<option value="${v}" ${(st.forma || 'box') === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`) : '')
      + (f && f.t === 'conn' ? linha('Traçado', `<select data-k="rota" class="campo"><option value="reta">reto</option><option value="curva" ${st.rota === 'curva' ? 'selected' : ''}>curvo</option><option value="orto" ${st.rota === 'orto' ? 'selected' : ''}>em ângulo (ortogonal)</option></select>`) + (st.rota === 'orto' ? linha('Quebra', `<input type="range" data-k="quebra" min="0.1" max="0.9" step="0.05" value="${st.quebra === undefined ? 0.5 : st.quebra}" title="Onde o conector dobra (também dá para arrastar a alça no desenho)">`) : '') + linha('Desviar das caixas', `<input type="checkbox" data-k="desvia" ${st.desvia !== false ? 'checked' : ''} title="Se o conector fosse passar por cima ou por baixo de outra caixa, ele se ajusta: o reto quebra, o curvo passa por fora e o em ângulo dá a volta. Com o caminho livre, fica o traço de sempre">`) : '')
      + (tem(/^(text|node)$/) ? linha('Tamanho', `<select data-k="size" class="campo">${Object.keys(TAM_FONTE).map(k => `<option ${st.size === k ? 'selected' : ''}>${k}</option>`).join('')}</select>`) : '')
      + (tem(/^text$/) ? linha('Âncora', `<select data-k="anchor" class="campo">${['center', 'north', 'south', 'east', 'west', 'north east', 'north west', 'south east', 'south west'].map(k => `<option ${st.anchor === k ? 'selected' : ''}>${k}</option>`).join('')}</select>`) : '')
      + (tem(/^(text|rect|ellipse|img|node)$/) && alvo.length ? linha('Rotação', `<input class="campo" type="number" step="15" data-k="rot" value="${st.rot || 0}" style="width:70px">°`) : '')
      + (alvo.length ? `<div class="de-ac"><button type="button" class="btn sm" data-da="frente">Para frente</button><button type="button" class="btn sm" data-da="tras">Para trás</button><button type="button" class="btn sm" data-da="dup">Duplicar</button><button type="button" class="btn sm" data-da="apaga">Excluir</button></div>
        <div class="de-ac"><button type="button" class="btn sm" data-da="esp-h" title="Espelhar na horizontal">⇋</button><button type="button" class="btn sm" data-da="esp-v" title="Espelhar na vertical">⇅</button><button type="button" class="btn sm" data-da="g90" title="Girar 90°">⟳ 90°</button>
        ${multi ? ['al-e:⇤:Alinhar à esquerda', 'al-c:↔:Centralizar na horizontal', 'al-d:⇥:Alinhar à direita', 'al-t:⤒:Alinhar ao topo', 'al-m:↕:Centralizar na vertical', 'al-b:⤓:Alinhar à base'].map(s => { const [a, i, tt] = s.split(':'); return `<button type="button" class="btn sm" data-da="${a}" title="${tt}">${i}</button>`; }).join('') : ''}</div>` + geometriaUI(alvo) + extrasUI(alvo, multi) : '<div class="muted small">Clique num desenho para editar; arraste numa área vazia para selecionar vários (Shift soma); espaço + arrastar move a vista. Escolha uma ferramenta à esquerda para desenhar.</div>') + diagramaUI() + camadasUI();
  }
  const diagramaUI = () => S.formas.some(x => x.t === 'node') ? `<details class="de-det" open><summary>Organizar o diagrama</summary>
      <div class="de-ac"><select class="campo" id="de-org-modo"><option value="cam-v">Camadas ↓ (de cima para baixo)</option><option value="cam-h">Camadas → (da esquerda para a direita)</option><option value="grade">Grade</option><option value="circulo">Círculo</option></select><button type="button" class="btn sm primary" data-da="org" title="Reposiciona as caixas pelas ligações (as selecionadas, ou todas)">Organizar</button></div>
      <div class="de-ac"><button type="button" class="btn sm" data-da="dist-h" title="Espaça igualmente os selecionados na horizontal">↔ distribuir</button><button type="button" class="btn sm" data-da="dist-v" title="Espaça igualmente os selecionados na vertical">↕ distribuir</button><button type="button" class="btn sm" data-da="rotas" title="Troca os conectores selecionados (ou todos) para o traçado em ângulo">⌐ conectores em ângulo</button></div></details>` : '';
  function tudo() { desenha(); propriedades(); geraTex(); $('.de-grade').value = String(grade); $('.de-encaixa').checked = encaixa; $('.de-guias').checked = usaGuias; ferrEl.querySelectorAll('.de-fb').forEach(b => b.classList.toggle('on', b.dataset.f === ferr)); svg.style.cursor = ferr === 'sel' ? 'default' : 'crosshair'; }

  /* ------------------------------------------------------------------ interação */
  const xy = ev => { const r = svg.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  const novaForma = (tp, pts) => ({ id: uid(), t: tp, pts, s: Object.assign({}, S.estilo, tp === 'arrow' ? { tip: '' } : {}), texto: '' });
  /** campo de texto flutuante sobre o desenho (Enter confirma, Esc cancela) */
  function pedeTexto(x, y, inicial, aoOk) {
    const tela = $('.de-tela'); tela.querySelectorAll('.de-pede').forEach(e => e.remove());
    const i = document.createElement('input'); i.className = 'de-pede campo'; i.value = inicial; i.placeholder = 'Texto ou $fórmula$ — Enter';
    i.style.left = Math.max(4, Math.min(x, (tela.clientWidth || 600) - 240)) + 'px'; i.style.top = Math.max(4, y - 14) + 'px'; tela.appendChild(i); setTimeout(() => i.focus(), 0);
    let feito = false; const fim = ok => { if (feito) return; feito = true; const v = i.value.trim(); i.remove(); if (ok && v) aoOk(v); };
    i.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') fim(true); else if (ev.key === 'Escape') fim(false); });
    i.addEventListener('blur', () => fim(true));
  }
  function terminaPoli() {
    if (!tmp) return;
    const min = tmp.t === 'poly' ? 3 : 2;
    const pts = tmp.pts.slice(0, -1);          // o último é o ponto "elástico" do mouse
    if (pts.length >= min) { registra(); const f = novaForma(tmp.t, pts); S.formas.push(f); selecione([f.id]); }
    tmp = null; tudo(); salvaEstado();
  }
  /* ---- guias inteligentes: ao arrastar, bordas e centros "grudam" nos dos outros objetos ---- */
  const caixaGuia = f => { if (f.t === 'conn' || f.t === 'func') return null; const l = limites(f); return l && { x: [l.x1, (l.x1 + l.x2) / 2, l.x2], y: [l.y1, (l.y1 + l.y2) / 2, l.y2] }; };
  function preparaGuias() {
    const meus = selecionadas().map(caixaGuia).filter(Boolean), alvos = S.formas.filter(f => !sels.has(f.id) && visivel(f)).map(caixaGuia).filter(Boolean);
    if (!meus.length || !alvos.length) return null;
    const un = e => { const a = Math.min(...meus.map(c => c[e][0])), b = Math.max(...meus.map(c => c[e][2])); return [a, (a + b) / 2, b]; };
    return { meu: { x: un('x'), y: un('y') }, alvos };
  }
  /** deslocamento que alinha o eixo e (x ou y) com algum alvo, se estiver a menos de `tol` do deslocamento pedido; senão null */
  function alinhaEixo(G, e, d, tol) {
    let melhor = null;
    G.alvos.forEach(c => c[e].forEach(v => G.meu[e].forEach(m => { const nd = v - m, erro = Math.abs(nd - d); if (erro <= tol && (!melhor || erro < melhor.erro)) melhor = { erro, d: nd }; })));
    return melhor && melhor.d;
  }
  /** linhas a desenhar para o deslocamento final (todas as coincidências) */
  function linhasGuia(G, ddx, ddy, eixos) {
    const L = [], meu = { x: G.meu.x.map(v => v + ddx), y: G.meu.y.map(v => v + ddy) };
    ['x', 'y'].forEach(e => {
      if (!eixos[e]) return; const o = e === 'x' ? 'y' : 'x', por = new Map();
      G.alvos.forEach(c => c[e].forEach(v => meu[e].forEach(m => { if (Math.abs(v - m) < 0.002) { const k = Math.round(v * 500), a = por.get(k) || { v, de: meu[o][0], ate: meu[o][2] }; a.de = Math.min(a.de, c[o][0]); a.ate = Math.max(a.ate, c[o][2]); por.set(k, a); } })));
      por.forEach(a => L.push({ e, v: a.v, de: a.de, ate: a.ate }));
    });
    return L;
  }
  const cruza = (l, a, b) => l && !(l.x2 < a[0] || l.x1 > b[0] || l.y2 < a[1] || l.y1 > b[1]);
  svg.addEventListener('pointerdown', ev => {
    svg.setPointerCapture(ev.pointerId); svg.focus && svg.focus();
    const [mx, my] = xy(ev); const p = cm(mx, my), q = [snap(p[0]), snap(p[1])];
    if (ev.button === 1 || ev.button === 2 || espaco) { arr = { tipo: 'pan', x: mx, y: my, ox, oy }; return; }
    const alvoH = ev.target.closest('.de-h');
    let alvoF = ev.target.closest('.de-f'); if (alvoF && (forma(alvoF.dataset.id) || {}).lock && ferr === 'sel') alvoF = null;          // bloqueado: o clique vai para o fundo
    if (ferr === 'sel') {
      if (alvoH && alvoH.dataset.h === 'q' && sels.size === 1) { registra(); arr = { tipo: 'quebra', f: forma(sel) }; return; }
      if (alvoH && sels.size === 1) { registra(); arr = { tipo: 'alça', i: +alvoH.dataset.h, f: forma(sel), razao: forma(sel).t === 'img' ? (bbox(forma(sel)).w / (bbox(forma(sel)).h || 1)) : 0 }; return; }
      if (alvoF) {
        const id = alvoF.dataset.id;
        if (ev.shiftKey) { let l = [...sels]; const g = grupoDe(id); if (l.includes(id)) l = l.filter(x => !g.includes(x)); else l.push(...g); selecione(l); tudo(); arr = null; return; }
        if (!sels.has(id)) selecione(grupoDe(id));
        registra(); arr = { tipo: 'move', x: p[0], y: p[1], orig: new Map(selecionadas().map(f => [f.id, JSON.parse(JSON.stringify(f.pts))])), guia: preparaGuias() }; tudo(); return;
      }
      if (!ev.shiftKey) selecione([]);
      banda = { x0: mx, y0: my, x1: mx, y1: my, base: [...sels] }; arr = { tipo: 'banda' }; tudo(); return;
    }
    if (ferr === 'conn') {
      if (!alvoF) { conn1 = null; desenha(); return; }
      const f = forma(alvoF.dataset.id);
      if (!f || f.t !== 'node') return aviso('Ligue duas caixas do diagrama (▢ ◇ ⬭).');
      if (!conn1) { conn1 = f.id; desenha(); aviso('Agora clique na caixa de destino.'); return; }
      if (conn1 !== f.id) { registra(); const c = novaForma('conn', []); c.de = conn1; c.para = f.id; c.s.tip = '->'; S.formas.push(c); selecione([c.id]); }
      conn1 = null; ferr = 'sel'; tudo(); return;
    }
    if (ferr === 'text') { pedeTexto(mx, my, '', txt => { registra(); const f = novaForma('text', [q]); f.texto = txt; S.formas.push(f); selecione([f.id]); ferr = 'sel'; tudo(); }); return; }
    if (ferr === 'img') { escolheImagem(q); return; }
    if (/^(poly|polyline|curve)$/.test(ferr)) {
      if (!tmp) tmp = novaForma(ferr, [q, q]); else { tmp.pts[tmp.pts.length - 1] = q; tmp.pts.push(q); }
      desenha(); return;
    }
    const no = NODE_TOOLS[ferr], f = novaForma(no ? 'node' : ferr, [q, q]);
    if (no) { f.s.forma = no; f.s.fill = f.s.fill || ''; }
    tmp = f; arr = { tipo: 'cria', pos: [mx, my] }; desenha();
  });
  svg.addEventListener('pointermove', ev => {
    const [mx, my] = xy(ev); const p = cm(mx, my), q = [snap(p[0]), snap(p[1])];
    $('.de-pos').textContent = `x = ${num(p[0])} cm   y = ${num(p[1])} cm`;
    if (arr && arr.tipo === 'pan') { ox = arr.ox + mx - arr.x; oy = arr.oy + my - arr.y; desenha(); return; }
    if (arr && arr.tipo === 'banda' && banda) {
      banda.x1 = mx; banda.y1 = my; const a = cm(Math.min(banda.x0, mx), Math.max(banda.y0, my)), b = cm(Math.max(banda.x0, mx), Math.min(banda.y0, my));
      const dentro = S.formas.filter(f => !f.lock && visivel(f) && cruza(limites(f), a, b)).flatMap(f => grupoDe(f.id)); selecione([...new Set([...banda.base, ...dentro])]); desenha(); return;
    }
    if (arr && arr.tipo === 'cria' && tmp) { tmp.pts[1] = q; if (ev.shiftKey && /^(line|arrow)$/.test(tmp.t)) { const a = tmp.pts[0], dx = q[0] - a[0], dy = q[1] - a[1], ang = Math.round(Math.atan2(dy, dx) / (Math.PI / 12)) * Math.PI / 12, d = Math.hypot(dx, dy); tmp.pts[1] = [a[0] + d * Math.cos(ang), a[1] + d * Math.sin(ang)]; } else if (ev.shiftKey && RETANG.has(tmp.t)) { const a = tmp.pts[0], d = Math.max(Math.abs(q[0] - a[0]), Math.abs(q[1] - a[1])); tmp.pts[1] = [a[0] + Math.sign(q[0] - a[0] || 1) * d, a[1] + Math.sign(q[1] - a[1] || 1) * d]; } desenha(); return; }
    if (tmp && /^(poly|polyline|curve)$/.test(tmp.t)) { tmp.pts[tmp.pts.length - 1] = q; desenha(); return; }
    if (arr && arr.tipo === 'quebra') {
      const f = arr.f, a = forma(f.de), b = forma(f.para); if (a && b) { const r = rotaOrto(a, b, 0.5), i = r.eixo === 'x' ? 0 : 1, lo = r.pts[0][i], hi = r.pts[3][i]; if (hi !== lo) { f.s.quebra = Math.max(0.1, Math.min(0.9, Math.round(((p[i] - lo) / (hi - lo)) * 20) / 20)); } }
      desenha(); geraTex(); return;
    }
    if (arr && arr.tipo === 'alça') {
      const f = arr.f; f.pts[arr.i] = q;
      if (RETANG.has(f.t) && arr.i > 1) { const a = f.pts[0], b = f.pts[1]; if (arr.i === 2) { f.pts[0] = [q[0], a[1]]; f.pts[1] = [b[0], q[1]]; } else { f.pts[0] = [a[0], q[1]]; f.pts[1] = [q[0], b[1]]; } }
      if (arr.razao && !ev.shiftKey && arr.i < 2) { const mov = f.pts[arr.i], fixo = f.pts[1 - arr.i], w = Math.abs(mov[0] - fixo[0]); mov[1] = fixo[1] + (mov[1] >= fixo[1] ? 1 : -1) * (w / arr.razao); }          // imagem mantém a proporção (Shift = livre)
      desenha(); geraTex(); return;
    }
    if (arr && arr.tipo === 'move') {
      let ddx = encaixa && grade > 0 ? Math.round((p[0] - arr.x) / grade) * grade : p[0] - arr.x, ddy = encaixa && grade > 0 ? Math.round((p[1] - arr.y) / grade) * grade : p[1] - arr.y;
      guias = [];
      if (usaGuias && arr.guia && !ev.altKey && Math.hypot(p[0] - arr.x, p[1] - arr.y) * esc_ > 3) {          // o alinhamento com outro objeto vale mais que a grade
        const tol = 7 / esc_, gx = alinhaEixo(arr.guia, 'x', p[0] - arr.x, tol), gy = alinhaEixo(arr.guia, 'y', p[1] - arr.y, tol);
        if (gx !== null) ddx = gx; if (gy !== null) ddy = gy;
        guias = linhasGuia(arr.guia, ddx, ddy, { x: gx !== null, y: gy !== null });
      }
      selecionadas().forEach(f => { const o = arr.orig.get(f.id); if (o) f.pts = o.map(q0 => [Math.round((q0[0] + ddx) * 1000) / 1000, Math.round((q0[1] + ddy) * 1000) / 1000]); });
      desenha(); geraTex();
    }
  });
  svg.addEventListener('pointercancel', () => { if (guias.length) { guias = []; desenha(); } });
  svg.addEventListener('pointerup', () => {
    if (guias.length) { guias = []; desenha(); }
    if (arr && arr.tipo === 'cria' && tmp) {
      const [a, b] = tmp.pts; const pequeno = Math.hypot(b[0] - a[0], b[1] - a[1]) < 0.1, novo = tmp, pos = arr.pos;
      if (!pequeno) {
        registra(); S.formas.push(novo); selecione([novo.id]); ferr = 'sel';
        if (novo.t === 'node') setTimeout(() => pedeTexto(pos[0], pos[1], '', txt => { registra(); novo.texto = txt; tudo(); }), 30);          // caixa de diagrama: pede o texto logo em seguida
      }
      tmp = null; tudo(); salvaEstado();
    } else if (arr && (arr.tipo === 'move' || arr.tipo === 'alça')) { tudo(); salvaEstado(); }
    else if (arr && arr.tipo === 'banda') { banda = null; tudo(); }
    else if (arr && arr.tipo === 'pan') { ls.set('ox', ox); ls.set('oy', oy); }
    arr = null;
  });
  svg.addEventListener('dblclick', ev => {
    if (tmp && /^(poly|polyline|curve)$/.test(tmp.t)) { ev.preventDefault(); tmp.pts.pop(); tmp.pts.push(tmp.pts[tmp.pts.length - 1]); terminaPoli(); return; }
    if (ferr !== 'sel') return;
    const a = ev.target.closest('.de-f'), f = a && forma(a.dataset.id);
    if (f && /^(text|node|conn)$/.test(f.t)) { const [mx, my] = xy(ev); pedeTexto(mx, my, f.texto || '', n => { registra(); f.texto = n; tudo(); }); }
  });
  svg.addEventListener('contextmenu', ev => { ev.preventDefault(); if (tmp) terminaPoli(); });
  svg.addEventListener('wheel', ev => {
    ev.preventDefault(); const [mx, my] = xy(ev), p = cm(mx, my), k = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
    esc_ = Math.max(8, Math.min(200, esc_ * k)); ox = mx - p[0] * esc_; oy = my + p[1] * esc_; ls.set('escala', esc_); desenha();
  }, { passive: false });
  svg.tabIndex = 0;
  root.addEventListener('keyup', ev => { if (ev.key === ' ') { espaco = false; svg.style.cursor = ''; } });
  root.addEventListener('keydown', ev => {
    if (modo !== 'desenhar' || ev.target.closest('input, textarea, select')) return;
    const k = ev.key.toLowerCase();
    if (k === ' ') { espaco = true; svg.style.cursor = 'grab'; ev.preventDefault(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'z') { ev.preventDefault(); ev.shiftKey ? refazer() : desfazer(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'y') { ev.preventDefault(); refazer(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'a') { ev.preventDefault(); selecione(S.formas.map(f => f.id)); tudo(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'c') { ev.preventDefault(); copiaObjs(false); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'x') { ev.preventDefault(); copiaObjs(true); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'v') { ev.preventDefault(); colaObjs(); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === 'g') { ev.preventDefault(); agrupa(!ev.shiftKey); return; }
    if ((ev.ctrlKey || ev.metaKey) && k === '0') { ev.preventDefault(); ajustaVista(); return; }
    const AT = window.TexAtalhos;
    if (AT && AT.casa(ev, 'des_duplicar') && sel) { ev.preventDefault(); duplica(); return; }
    if (k === 'escape') { tmp = null; arr = null; guias = []; banda = null; conn1 = null; ferr = 'sel'; tudo(); return; }
    if (k === 'enter' && tmp) { terminaPoli(); return; }
    if ((k === 'delete' || k === 'backspace') && sels.size) { ev.preventDefault(); apaga(); return; }
    if (ev.key.startsWith('Arrow') && sels.size) { ev.preventDefault(); const d = (ev.shiftKey ? 1 : (grade || 0.1)); registra(); const dx = ev.key === 'ArrowLeft' ? -d : ev.key === 'ArrowRight' ? d : 0, dy = ev.key === 'ArrowDown' ? -d : ev.key === 'ArrowUp' ? d : 0; selecionadas().forEach(f => { f.pts = f.pts.map(q => [q[0] + dx, q[1] + dy]); }); tudo(); return; }
    const fe = AT && Object.values(TECLAS).find(v => AT.casa(ev, 'des_' + v));
    if (fe) { ferr = fe; tmp = null; conn1 = null; tudo(); }
  });
  function apaga() {
    registra(); const fora = new Set(sels);
    S.formas = S.formas.filter(f => !fora.has(f.id) && !(f.t === 'conn' && (fora.has(f.de) || fora.has(f.para))));
    selecione([]); tudo();
  }
  function duplica() {
    const orig = selecionadas(); if (!orig.length) return; registra();
    const mapa = new Map(), novos = [];
    orig.forEach(f => { if (f.t === 'conn') return; const c = JSON.parse(JSON.stringify(f)); c.id = uid(); c.pts = c.pts.map(q => [q[0] + 0.5, q[1] - 0.5]); if (c.t === 'img') c.arq = 'wg_' + uid() + '.png'; mapa.set(f.id, c.id); novos.push(c); });
    orig.forEach(f => { if (f.t === 'conn' && mapa.has(f.de) && mapa.has(f.para)) { const c = JSON.parse(JSON.stringify(f)); c.id = uid(); c.de = mapa.get(f.de); c.para = mapa.get(f.para); novos.push(c); } });
    novaGrp(novos); S.formas.push(...novos); selecione(novos.map(f => f.id)); tudo();
  }
  function novaGrp(lista) { const m = new Map(); lista.forEach(f => { if (f.grp) { if (!m.has(f.grp)) m.set(f.grp, 'g' + uid()); f.grp = m.get(f.grp); } }); }
  function ordem(frente) { registra(); const al = selecionadas(), ids = new Set(al.map(f => f.id)), resto = S.formas.filter(f => !ids.has(f.id)); S.formas = frente ? resto.concat(al) : al.concat(resto); tudo(); }
  /** espelhar, girar 90° e alinhar o que está selecionado */
  function uniao(al) { const ls_ = al.map(limites).filter(Boolean); return ls_.length ? { x1: Math.min(...ls_.map(l => l.x1)), x2: Math.max(...ls_.map(l => l.x2)), y1: Math.min(...ls_.map(l => l.y1)), y2: Math.max(...ls_.map(l => l.y2)) } : null; }
  function espelhar(h) {
    const al = selecionadas().filter(f => f.pts.length), U = uniao(al); if (!U) return; registra();
    const cx = (U.x1 + U.x2) / 2, cy = (U.y1 + U.y2) / 2;
    al.forEach(f => { f.pts = f.pts.map(q => h ? [2 * cx - q[0], q[1]] : [q[0], 2 * cy - q[1]]); if (f.s.rot && ROTAVEL.has(f.t)) f.s.rot = (360 - f.s.rot) % 360; });
    tudo();
  }
  function girar90() {
    const al = selecionadas().filter(f => f.pts.length), U = uniao(al); if (!U) return; registra();
    const cx = (U.x1 + U.x2) / 2, cy = (U.y1 + U.y2) / 2, rot = q => [cx - (q[1] - cy), cy + (q[0] - cx)];
    al.forEach(f => {
      if (ROTAVEL.has(f.t) && f.pts.length === 2) { const B = bbox(f), c2 = rot([B.cx, B.cy]); f.pts = f.pts.map(q => [q[0] + (c2[0] - B.cx), q[1] + (c2[1] - B.cy)]); f.s.rot = ((f.s.rot || 0) + 90) % 360; }
      else if (f.t === 'text') { f.pts = [rot(f.pts[0])]; f.s.rot = ((f.s.rot || 0) + 90) % 360; }
      else f.pts = f.pts.map(rot);
    });
    tudo();
  }
  function alinhar(modo) {
    const al = selecionadas().filter(f => f.pts.length); if (al.length < 2) return; const U = uniao(al); registra();
    al.forEach(f => {
      const L = limites(f); let dx = 0, dy = 0;
      if (modo === 'e') dx = U.x1 - L.x1; else if (modo === 'd') dx = U.x2 - L.x2; else if (modo === 'c') dx = (U.x1 + U.x2) / 2 - (L.x1 + L.x2) / 2;
      else if (modo === 't') dy = U.y2 - L.y2; else if (modo === 'b') dy = U.y1 - L.y1; else if (modo === 'm') dy = (U.y1 + U.y2) / 2 - (L.y1 + L.y2) / 2;
      f.pts = f.pts.map(q => [q[0] + dx, q[1] + dy]);
    });
    tudo();
  }
  /* ---- copiar / colar / grupo / bloqueio / geometria / camadas ---- */
  function copiaObjs(cortar) {
    const al = selecionadas(); if (!al.length) return aviso('Selecione algo para copiar.');
    const ids = new Set(al.map(f => f.id)), extra = S.formas.filter(f => f.t === 'conn' && ids.has(f.de) && ids.has(f.para) && !ids.has(f.id));
    areaCopia = JSON.stringify(al.concat(extra)); colagens = 0;
    try { navigator.clipboard && navigator.clipboard.writeText(gera({ so: new Set(ids) })); } catch (e) { /* só o interno */ }
    if (cortar) apaga(); else aviso('Copiado (' + al.length + ' objeto' + (al.length > 1 ? 's' : '') + '). Ctrl+V cola.', 1800);
  }
  function colaObjs() {
    if (!areaCopia) return aviso('Nada copiado no desenho.'); registra(); colagens++;
    const orig = JSON.parse(areaCopia), mapa = new Map(), novos = [], d = 0.5 * colagens;
    orig.forEach(f => { if (f.t === 'conn') return; const c = JSON.parse(JSON.stringify(f)); c.id = uid(); c.pts = c.pts.map(q => [q[0] + d, q[1] - d]); if (c.t === 'img') c.arq = 'wg_' + uid() + '.png'; delete c.lock; mapa.set(f.id, c.id); novos.push(c); });
    orig.forEach(f => { if (f.t === 'conn' && mapa.has(f.de) && mapa.has(f.para)) { const c = JSON.parse(JSON.stringify(f)); c.id = uid(); c.de = mapa.get(f.de); c.para = mapa.get(f.para); novos.push(c); } });
    novaGrp(novos); S.formas.push(...novos); selecione(novos.map(f => f.id)); tudo();
  }
  function agrupa(unir) {
    const al = selecionadas();
    if (unir) { if (al.length < 2) return aviso('Selecione 2 ou mais objetos para agrupar.'); registra(); const g = 'g' + uid(); al.forEach(f => { f.grp = g; }); }
    else { if (!al.some(f => f.grp)) return aviso('Nenhum grupo selecionado.'); registra(); al.forEach(f => { delete f.grp; }); }
    tudo();
  }
  function alterna(campo) { const al = selecionadas(); if (!al.length) return; registra(); const v = !al.every(f => f[campo]); al.forEach(f => { if (v) f[campo] = true; else delete f[campo]; }); if (campo === 'oculto' && v) selecione([]); tudo(); }
  function ajustaVista() {
    const B = uniao(S.formas.filter(visivel).filter(f => f.pts && f.pts.length)); if (!B) return aviso('Não há desenho para ajustar.');
    const cw = svg.clientWidth || 600, ch = svg.clientHeight || 400, W = Math.max(B.x2 - B.x1, 0.5), H = Math.max(B.y2 - B.y1, 0.5);
    esc_ = Math.max(8, Math.min(200, Math.min(cw / (W + 2), ch / (H + 2)))); ox = cw / 2 - (B.x1 + B.x2) / 2 * esc_; oy = ch / 2 + (B.y1 + B.y2) / 2 * esc_; ls.set('escala', esc_); ls.set('ox', ox); ls.set('oy', oy); desenha();
  }
  function geometria(campo, v) {
    const al = selecionadas().filter(f => f.pts.length && f.t !== 'conn'), U = uniao(al); if (!U || !isFinite(v)) return; registra();
    const w = U.x2 - U.x1, h = U.y2 - U.y1; let nx = U.x1, ny = U.y1, nw = w, nh = h;
    if (campo === 'x') nx = v; else if (campo === 'y') ny = v; else if (campo === 'w') nw = Math.max(0.05, v); else nh = Math.max(0.05, v);
    const sx = w > 1e-9 ? nw / w : 1, sy = h > 1e-9 ? nh / h : 1, r = z => Math.round(z * 1000) / 1000;
    al.forEach(f => { if (f.t === 'func') return; f.pts = f.pts.map(q => [r(nx + (q[0] - U.x1) * sx), r(ny + (q[1] - U.y1) * sy)]); });
    tudo();
  }
  function igualar(eixo) {
    const al = selecionadas().filter(f => f.pts.length === 2 && RETANG.has(f.t)); if (al.length < 2) return aviso('Selecione 2 ou mais caixas/retângulos.');
    registra(); const ref = bbox(al[al.length - 1]);          // o último selecionado é a referência
    al.forEach(f => { const B = bbox(f), nw = eixo === 'w' ? ref.w : B.w, nh = eixo === 'h' ? ref.h : B.h; f.pts = [[B.cx - nw / 2, B.cy - nh / 2], [B.cx + nw / 2, B.cy + nh / 2]].map(q => q.map(z => Math.round(z * 1000) / 1000)); });
    tudo();
  }
  const ESTILO_CHAVES = ['stroke', 'w', 'dash', 'fill', 'fop', 'tip', 'raio', 'size'];
  function estilo(copiar) {
    const al = selecionadas(); if (!al.length) return aviso('Selecione um objeto.');
    if (copiar) { const s = al[al.length - 1].s || {}; estiloCopia = {}; ESTILO_CHAVES.forEach(k => { if (s[k] !== undefined) estiloCopia[k] = s[k]; }); aviso('Estilo copiado.', 1500); return; }
    if (!estiloCopia) return aviso('Copie o estilo de um objeto antes.'); registra(); al.forEach(f => { Object.assign(f.s, estiloCopia); }); tudo();
  }
  const NOME_T = { line: 'Linha', arrow: 'Seta', rect: 'Retângulo', ellipse: 'Elipse', poly: 'Polígono', polyline: 'Poligonal', curve: 'Curva', func: 'f(x)', axes: 'Eixos', text: 'Texto', img: 'Imagem', node: 'Caixa', conn: 'Conexão' };
  function camadasUI() {
    if (!S.formas.length) return '';
    const lin = S.formas.slice().reverse().map(f => `<div class="de-cam${sels.has(f.id) ? ' on' : ''}${f.oculto ? ' off' : ''}" data-cid="${f.id}"><span class="de-cam-n">${NOME_T[f.t] || f.t}${f.texto ? ' — ' + esc(String(f.texto).replace(/\$/g, '').slice(0, 16)) : ''}${f.grp ? ' <i title="em grupo">⛓</i>' : ''}</span><button type="button" class="de-cb" data-da="cam-ver" data-cid="${f.id}" title="${f.oculto ? 'Mostrar' : 'Ocultar'}">${f.oculto ? '◌' : '👁'}</button><button type="button" class="de-cb" data-da="cam-lock" data-cid="${f.id}" title="${f.lock ? 'Desbloquear' : 'Bloquear'}">${f.lock ? '🔒' : '🔓'}</button><button type="button" class="de-cb" data-da="cam-up" data-cid="${f.id}" title="Subir uma camada">▲</button><button type="button" class="de-cb" data-da="cam-dn" data-cid="${f.id}" title="Descer uma camada">▼</button></div>`).join('');
    return `<details class="de-det de-cam-det" ${camAberta ? 'open' : ''}><summary>Camadas (${S.formas.length})</summary><div class="de-cams">${lin}</div></details>`;
  }
  function camadaAcao(a, id) {
    const f = forma(id); if (!f) return; registra();
    if (a === 'cam-ver') { if (f.oculto) delete f.oculto; else { f.oculto = true; sels.delete(id); } }
    else if (a === 'cam-lock') { if (f.lock) delete f.lock; else { f.lock = true; sels.delete(id); } }
    else { const i = S.formas.indexOf(f), j = a === 'cam-up' ? i + 1 : i - 1; if (j >= 0 && j < S.formas.length) { S.formas[i] = S.formas[j]; S.formas[j] = f; } }
    selecione([...sels]); tudo();
  }
  function geometriaUI(alvo) {
    const al = alvo.filter(f => f.pts && f.pts.length && f.t !== 'conn'), U = uniao(al); if (!U) return '';
    const c = (k, r, v) => `<label class="de-l de-geo"><span>${r}</span><input class="campo" type="number" step="0.1" data-geo="${k}" value="${Math.round(v * 100) / 100}" style="width:64px"> cm</label>`;
    return `<details class="de-det" open><summary>Posição e tamanho</summary><div class="de-geos">${c('x', 'X (esq.)', U.x1)}${c('y', 'Y (base)', U.y1)}${c('w', 'Largura', U.x2 - U.x1)}${c('h', 'Altura', U.y2 - U.y1)}</div></details>`;
  }
  function extrasUI(alvo, multi) {
    const g = alvo.some(f => f.grp), tr = alvo.length && alvo.every(f => f.lock);
    return `<details class="de-det" open><summary>Edição</summary><div class="de-ac">
      <button type="button" class="btn sm" data-da="copiar" title="Copiar (Ctrl+C)">Copiar</button><button type="button" class="btn sm" data-da="cortar" title="Cortar (Ctrl+X)">Cortar</button><button type="button" class="btn sm" data-da="colar" title="Colar (Ctrl+V)">Colar</button></div>
      <div class="de-ac"><button type="button" class="btn sm" data-da="agrupa" title="Agrupar (Ctrl+G)" ${multi ? '' : 'disabled'}>⛓ Agrupar</button><button type="button" class="btn sm" data-da="desagrupa" title="Desagrupar (Ctrl+Shift+G)" ${g ? '' : 'disabled'}>Desagrupar</button><button type="button" class="btn sm" data-da="trava" title="Bloquear: não seleciona nem move pelo desenho (desbloqueie nas Camadas)">${tr ? '🔓 Desbloquear' : '🔒 Bloquear'}</button><button type="button" class="btn sm" data-da="oculta" title="Ocultar (volta nas Camadas)">◌ Ocultar</button></div>
      <div class="de-ac"><button type="button" class="btn sm" data-da="est-copia" title="Copiar o estilo (cor, traço, preenchimento…)">Copiar estilo</button><button type="button" class="btn sm" data-da="est-cola" title="Colar o estilo copiado nos selecionados">Colar estilo</button>${multi ? '<button type="button" class="btn sm" data-da="ig-w" title="Mesma largura do último selecionado">= largura</button><button type="button" class="btn sm" data-da="ig-h" title="Mesma altura do último selecionado">= altura</button>' : ''}</div></details>`;
  }
  /* ---- organizar o diagrama ---- */
  const moveForma = (f, dx, dy) => { f.pts = f.pts.map(q => [Math.round((q[0] + dx) * 100) / 100, Math.round((q[1] + dy) * 100) / 100]); };
  function organiza(modo) {
    const todos = S.formas.filter(f => f.t === 'node'), sels_ = selecionadas().filter(f => f.t === 'node'), alvo = sels_.length >= 2 ? sels_ : todos;
    if (alvo.length < 2) return aviso('Crie pelo menos duas caixas no diagrama.');
    registra();
    const ids = new Set(alvo.map(f => f.id)), ar = S.formas.filter(f => f.t === 'conn' && ids.has(f.de) && ids.has(f.para));
    const cx0 = alvo.reduce((s, f) => s + bbox(f).cx, 0) / alvo.length, cy0 = alvo.reduce((s, f) => s + bbox(f).cy, 0) / alvo.length;
    const GX = 1.2, GY = 1.5, W = Math.max(...alvo.map(f => bbox(f).w)), H = Math.max(...alvo.map(f => bbox(f).h)), pos = new Map();
    if (modo === 'grade') {
      const ord = alvo.slice().sort((a, b) => (bbox(b).cy - bbox(a).cy) || (bbox(a).cx - bbox(b).cx)), cols = Math.ceil(Math.sqrt(ord.length));
      ord.forEach((f, i) => pos.set(f.id, [(i % cols) * (W + GX), -Math.floor(i / cols) * (H + GY)]));
    } else if (modo === 'circulo') {
      const ord = alvo.slice().sort((a, b) => Math.atan2(bbox(a).cy - cy0, bbox(a).cx - cx0) - Math.atan2(bbox(b).cy - cy0, bbox(b).cx - cx0)), R = Math.max(2, ord.length * (Math.max(W, H) + 0.8) / (2 * Math.PI));
      ord.forEach((f, i) => { const a = Math.PI / 2 - 2 * Math.PI * i / ord.length; pos.set(f.id, [R * Math.cos(a), R * Math.sin(a)]); });
    } else {          // camadas: cada caixa fica uma camada depois das que apontam para ela
      const nivel = new Map(alvo.map(f => [f.id, 0]));
      for (let it = 0; it < alvo.length; it++) { let m = false; ar.forEach(e => { const n = nivel.get(e.de) + 1; if (n > nivel.get(e.para) && n < alvo.length) { nivel.set(e.para, n); m = true; } }); if (!m) break; }
      const camadas = []; alvo.forEach(f => { const k = nivel.get(f.id); (camadas[k] = camadas[k] || []).push(f); });
      const vert = modo !== 'cam-h', pa = new Map();          // pa = posição ao longo da camada
      camadas.forEach((c, k) => {
        if (!c) return;
        const bar = f => { const ps = ar.filter(e => e.para === f.id && pa.has(e.de)).map(e => pa.get(e.de)); return ps.length ? ps.reduce((s, v) => s + v, 0) / ps.length : (vert ? bbox(f).cx : -bbox(f).cy); };
        c.sort((a, b) => bar(a) - bar(b));
        const tam = f => (vert ? bbox(f).w : bbox(f).h), total = c.reduce((s, f) => s + tam(f), 0) + (c.length - 1) * (vert ? GX : GY); let u = -total / 2;
        c.forEach(f => { const m = u + tam(f) / 2; pa.set(f.id, m); pos.set(f.id, vert ? [m, -k * (H + GY)] : [k * (W + GX), -m]); u += tam(f) + (vert ? GX : GY); });
      });
    }
    const pm = [...pos.values()], mx = pm.reduce((s, q) => s + q[0], 0) / pm.length, my = pm.reduce((s, q) => s + q[1], 0) / pm.length;
    alvo.forEach(f => { const q = pos.get(f.id), B = bbox(f); moveForma(f, q[0] - mx + cx0 - B.cx, q[1] - my + cy0 - B.cy); });
    tudo();
  }
  function distribui(h) {
    const al = selecionadas().filter(f => f.pts.length && f.t !== 'conn'); if (al.length < 3) return aviso('Selecione 3 ou mais objetos para distribuir.');
    registra();
    const L = al.map(f => ({ f, l: limites(f) })).map(o => Object.assign(o, { c: h ? (o.l.x1 + o.l.x2) / 2 : (o.l.y1 + o.l.y2) / 2 })).sort((a, b) => (h ? a.c - b.c : b.c - a.c));
    const p0 = L[0].c, p1 = L[L.length - 1].c;
    L.forEach((o, i) => { const alvoC = p0 + (p1 - p0) * i / (L.length - 1); if (h) moveForma(o.f, alvoC - o.c, 0); else moveForma(o.f, 0, alvoC - o.c); });
    tudo();
  }
  function rotasOrto() { const cs = selecionadas().filter(f => f.t === 'conn'), alvo = cs.length ? cs : S.formas.filter(f => f.t === 'conn'); if (!alvo.length) return aviso('Não há conectores.'); registra(); alvo.forEach(f => { f.s.rota = 'orto'; }); tudo(); }

  /* ---- exportar a imagem do desenho (PNG, JPG, SVG; ou PNG compilado pelo LaTeX, com as fórmulas fiéis) ---- */
  function svgDoDesenho(op) {
    const alvo = op.selecao && sels.size ? selecionadas() : S.formas; if (!alvo.length) return null;
    const NS = 'http://www.w3.org/2000/svg', tmp = document.createElementNS(NS, 'svg'), g = document.createElementNS(NS, 'g'); tmp.style.cssText = 'position:fixed;left:-99999px;top:0;width:4000px;height:4000px;visibility:hidden'; tmp.appendChild(g);
    const sAnt = sels, selAnt = sel; sels = new Set(); sel = null; try { g.innerHTML = alvo.map(desenhaForma).join(''); } finally { sels = sAnt; sel = selAnt; }
    g.querySelectorAll('.de-hit').forEach(e => e.remove());
    let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9; const cobre = (a, b, c, d) => { x1 = Math.min(x1, a); y1 = Math.min(y1, b); x2 = Math.max(x2, c); y2 = Math.max(y2, d); };
    document.body.appendChild(tmp);
    try {
      g.querySelectorAll('path,rect,ellipse,circle,line,polyline,polygon,image,text').forEach(e => { if (e.closest('foreignObject')) return; try { const b = e.getBBox(); const m = e.getCTM ? null : null; void m; cobre(b.x, b.y, b.x + b.width, b.y + b.height); } catch (er) { /* sem caixa */ } });
      g.querySelectorAll('foreignObject').forEach(e => { const cx = +e.getAttribute('x') + +e.getAttribute('width') / 2, cy = +e.getAttribute('y') + +e.getAttribute('height') / 2, tx = (e.textContent || '').trim().length, w = Math.min(+e.getAttribute('width'), 14 + tx * 7), h = Math.min(+e.getAttribute('height'), 34); if (tx) cobre(cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2); });
    } finally { tmp.remove(); }
    if (x1 > x2) return null;
    const m = Math.max(0, op.margem || 0); x1 -= m; y1 -= m; x2 += m; y2 += m; const w = Math.max(10, x2 - x1), h = Math.max(10, y2 - y1);
    const fundo = op.fundo === 'branco' ? '#ffffff' : op.fundo === 'preto' ? '#16181d' : '';
    let grade = ''; if (op.grade && esc_ >= 8) { let d = ''; const a = cm(x1, y2), b = cm(x2, y1); for (let x = Math.ceil(a[0]); x <= b[0]; x++) d += `M${px([x, 0])[0]} ${y1}V${y2}`; for (let y = Math.ceil(a[1]); y <= b[1]; y++) d += `M${x1} ${px([0, y])[1]}H${x2}`; grade = `<path d="${d}" stroke="${op.fundo === 'preto' ? '#ffffff22' : '#00000018'}" stroke-width="1" fill="none"/>`; }
    const texto = `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(w * op.escala)}" height="${Math.round(h * op.escala)}" viewBox="${x1} ${y1} ${w} ${h}">${fundo ? `<rect x="${x1}" y="${y1}" width="${w}" height="${h}" fill="${fundo}"/>` : ''}${grade}${g.innerHTML}</svg>`;
    return { texto, w: Math.round(w * op.escala), h: Math.round(h * op.escala) };
  }
  const baixaBlob = (blob, nome) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); };
  function rasteriza(svgTxt, w, h, fmt, fundoSolido) {
    return new Promise((res, rej) => {
      const im = new Image(); im.onload = () => {
        try { const c = document.createElement('canvas'); c.width = w; c.height = h; const cx = c.getContext('2d'); if (fmt === 'jpg') { cx.fillStyle = fundoSolido || '#ffffff'; cx.fillRect(0, 0, w, h); } cx.drawImage(im, 0, 0, w, h); c.toBlob(b => (b ? res(b) : rej(new Error('Não consegui gerar a imagem.'))), fmt === 'jpg' ? 'image/jpeg' : 'image/png', 0.93); }
        catch (e) { rej(e); }
      }; im.onerror = () => rej(new Error('Não consegui montar a imagem do desenho.'));
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svgTxt);
    });
  }
  async function exportaImagem(acao) {
    const fmt = $('.dx-fmt').value, op = { escala: +$('.dx-esc').value || 2, fundo: $('.dx-fundo').value, margem: +$('.dx-mar').value || 0, grade: $('.dx-grade').checked, selecao: $('.dx-sel').checked };
    const nome = ($('.dx-nome').value || 'desenho').replace(/[^\w\-]+/g, '_');
    try {
      let blob, ext = fmt;
      if (fmt === 'latex') {
        const r = await compilaPrevia(gera({ sem_dado: true, so: op.selecao && sels.size ? new Set(sels) : undefined }), root.querySelector('.de-previa') || document.createElement('div'), $('.de-msg'));
        if (!r || !r.ok) return; const bin = atob(r.png), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); blob = new Blob([u], { type: 'image/png' }); ext = 'png';
      } else {
        const s = svgDoDesenho(op); if (!s) return aviso('Não há nada para exportar.');
        if (fmt === 'svg') { blob = new Blob([s.texto], { type: 'image/svg+xml' }); if (acao === 'copia') { await navigator.clipboard.writeText(s.texto); return aviso('Código SVG copiado.'); } }
        else blob = await rasteriza(s.texto, s.w, s.h, fmt, op.fundo === 'preto' ? '#16181d' : '#ffffff');
      }
      if (acao === 'copia') { if (ext === 'png') { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); aviso('Imagem copiada.'); } else aviso('Copiar imagem vale para PNG; use Baixar para os outros formatos.', 4500); return; }
      baixaBlob(blob, nome + '.' + ext); aviso('Imagem gerada: ' + nome + '.' + ext, 3500);
    } catch (e) { aviso('Exportar imagem: ' + e.message + (/taint|insecure|Security/i.test(e.message) ? ' — use "PNG via LaTeX" quando houver fórmulas.' : ''), 7000); }
  }
  /* ---- imagens: arquivo, arrastar e soltar, colar ---- */
  function escolheImagem(q) {
    const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.multiple = true;
    i.onchange = async () => { let k = 0; for (const f of i.files) await adicionaImagem(f, [q[0] + 0.5 * k, q[1] - 0.5 * k++]); ferr = 'sel'; tudo(); };
    i.click();
  }
  function adicionaImagem(arquivo, pos) {
    return new Promise(res => {
      const rd = new FileReader();
      rd.onload = () => {
        const im = new Image();
        im.onload = () => {
          const m = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * m); c.height = Math.round(im.naturalHeight * m);
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);          // tudo vira PNG: um formato só para o LaTeX
          const razao = c.width / c.height, wcm = Math.min(6, Math.max(2, c.width / 96 * 2.54)), hcm = wcm / razao;
          registra(); const f = novaForma('img', [[pos[0] - wcm / 2, pos[1] - hcm / 2], [pos[0] + wcm / 2, pos[1] + hcm / 2]]);
          f.src = c.toDataURL('image/png'); f.arq = 'wg_' + uid() + '.png'; f.s = { rot: 0 }; S.formas.push(f); selecione([f.id]); tudo(); res(f);
        };
        im.onerror = () => { aviso('Não consegui ler essa imagem.', 4500); res(null); };
        im.src = rd.result;
      };
      rd.readAsDataURL(arquivo);
    });
  }
  const centroDaVista = () => { const r = cm((svg.clientWidth || 800) / 2, (svg.clientHeight || 500) / 2); return [snap(r[0]), snap(r[1])]; };
  $('.de-tela').addEventListener('dragover', ev => { if ([...(ev.dataTransfer.items || [])].some(i => i.kind === 'file')) { ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; } });
  $('.de-tela').addEventListener('drop', async ev => {
    const arqs = [...(ev.dataTransfer.files || [])].filter(f => /^image\//.test(f.type)); if (!arqs.length) return; ev.preventDefault();
    const [mx, my] = xy(ev), p = cm(mx, my); let k = 0; for (const f of arqs) await adicionaImagem(f, [snap(p[0]) + 0.5 * k, snap(p[1]) - 0.5 * k++]);
  });
  root.addEventListener('paste', ev => {
    if (modo !== 'desenhar' || ev.target.closest('input, textarea')) return;
    const it = [...(ev.clipboardData ? ev.clipboardData.items : [])].find(i => /^image\//.test(i.type)); if (!it) return;
    ev.preventDefault(); adicionaImagem(it.getAsFile(), centroDaVista());
  });
  /** leva as imagens do desenho para a pasta figuras/ ao lado do .tex (antes de inserir no documento) */
  async function enviaImagens() {
    const imgs = S.formas.filter(f => f.t === 'img' && f.src); if (!imgs.length) return true;
    if (!T.S.caminho) { aviso('Salve o documento antes: as imagens vão para a pasta “figuras” ao lado do .tex.', 6500); return false; }
    for (const f of imgs) {
      const blob = await (await fetch(f.src)).blob();
      const r = await (await fetch('/api/imagem?caminho=' + encodeURIComponent(T.S.caminho) + '&nome=' + encodeURIComponent(f.arq), { method: 'POST', body: blob })).json().catch(() => ({}));
      if (!r.relativo) { aviso('Não consegui salvar a imagem em figuras/.', 5000); return false; }
      f.arq = r.relativo.replace(/^figuras\//, '');
    }
    return true;
  }
  (function () {          // largura ajustável da lateral de configuração
    const corpoD = $('[data-p=desenhar]'), div = $('.de-div'); let larg = ls.get('lado', 340), aberto = ls.get('ladoAberto', true);
    const lado = $('.de-lado'), meioD = $('.de-meio');
    const seta = () => { corpoD.querySelectorAll('.lado-seta').forEach(b => b.remove()); const b = document.createElement('button'); b.type = 'button'; b.className = 'lado-seta ' + (aberto ? 'dir' : 'dir borda'); b.title = (aberto ? 'Ocultar' : 'Mostrar') + ' a lateral'; b.textContent = aberto ? '›' : '‹'; b.onpointerdown = e => e.stopPropagation(); b.onclick = () => { aberto = !aberto; ls.set('ladoAberto', aberto); aplicaAberto(); }; (aberto ? div : meioD).appendChild(b); };
    const aplicaAberto = () => { lado.hidden = !aberto; div.style.display = aberto ? '' : 'none'; seta(); window.dispatchEvent(new Event('resize')); };
    div.style.position = 'relative'; meioD.style.position = 'relative'; setTimeout(aplicaAberto, 0);
    root.querySelector('.de-ltabs').addEventListener('click', ev => { const b = ev.target.closest('[data-lt]'); if (!b) return; root.querySelectorAll('.de-ltabs [data-lt]').forEach(x => x.classList.toggle('on', x === b)); lado.querySelectorAll('.de-lp').forEach(x => { x.hidden = x.dataset.lp !== b.dataset.lt; }); if (b.dataset.lt === 'codigo') geraTex(); });
    const aplica = () => corpoD.style.setProperty('--de-lado', larg + 'px'); aplica();
    div.addEventListener('pointerdown', ev => {
      ev.preventDefault(); div.setPointerCapture(ev.pointerId); const x0 = ev.clientX, v0 = larg; div.classList.add('on');
      const mv = e => { larg = Math.max(240, Math.min(760, v0 - (e.clientX - x0))); aplica(); };
      const up = () => { div.classList.remove('on'); div.removeEventListener('pointermove', mv); div.removeEventListener('pointerup', up); ls.set('lado', larg); };
      div.addEventListener('pointermove', mv); div.addEventListener('pointerup', up);
    });
    div.addEventListener('dblclick', () => { larg = 340; aplica(); ls.set('lado', larg); });
  })();
  ferrEl.addEventListener('click', ev => { const b = ev.target.closest('.de-fb'); if (!b) return; ferr = b.dataset.f; tmp = null; tudo(); svg.focus(); });
  $('.de-prop').addEventListener('click', ev => {
    const g = ev.target.closest('.de-conta'); if (g) { contaGotas(g.dataset.conta); return; }
    const s = ev.target.closest('.de-sw'); if (s) escolheCor(s.dataset.sw, s.dataset.cor);
  });
  function aplicaProp(k, v, el) {
    const alvo = selecionadas(), regs = alvo.length ? alvo.map(x => x.s) : [S.estilo];
    if (alvo.length && !(el && el._reg)) { registra(); if (el) { el._reg = true; setTimeout(() => { el._reg = false; }, 800); } }
    regs.forEach(st => {
      if (k === 'temfill') st.fill = v ? (el ? el.parentNode.querySelector('[data-k=fill]').value : '#4a8cff') : '';
      else if (k === 'fill') { st.fill = v; }
      else st[k] = v;
    });
    if (k === 'fill' || k === 'temfill') regs.forEach(st => { if (k === 'fill' && v) st.fill = v; });
    if (k === 'stroke' && !alvo.length) S.estilo.stroke = v;
    desenha(); geraTex(); salvaEstado(); if (el === undefined || (el && el.dataset.k === 'forma') || ((k === 'fill' || k === 'stroke') && !(el && el.type === 'color'))) propriedades();          // com o seletor aberto o painel não é refeito
  }
  $('.de-prop').addEventListener('input', ev => {
    const el = ev.target;
    if (el.dataset.t === 'texto') { const f = sels.size === 1 ? forma(sel) : null; if (f) { f.texto = el.value; desenha(); geraTex(); const m = $('.de-fmat'); if (m) m.innerHTML = matHTML(f.texto); salvaEstado(); } return; }
    const k = el.dataset.k; if (!k) return;
    let v;
    if (k === 'temfill') v = el.checked; else if (el.type === 'checkbox') v = el.checked; else if (el.type === 'number' || el.type === 'range' || k === 'w') v = +el.value; else v = el.value;
    aplicaProp(k, v, el);
  });
  root.addEventListener('toggle', ev => { if (ev.target.classList && ev.target.classList.contains('de-cam-det')) camAberta = ev.target.open; }, true);
  $('.de-prop').addEventListener('change', ev => { if (ev.target.type === 'color' && ev.target.dataset.k) { usaCor(ev.target.value); propriedades(); return; }          // cor confirmada no seletor
    const g = ev.target.closest && ev.target.closest('[data-geo]'); if (g) { geometria(g.dataset.geo, parseFloat(g.value)); return; }
     if (ev.target.tagName === 'SELECT') { propriedades(); } });

  /* ------------------------------------------------------------------ pré-visualização compilada e inserção */
  const previa = (alvo, tag) => ({ mostra(r) {
    if (!r.ok) { const falta = (r.faltando || []).map(x => x.pacote); alvo.innerHTML = `<pre class="de-erro">${esc(r.erro || 'Erro')}</pre>` + (falta.length ? `<div class="small" style="padding:6px 8px">Falta o pacote <b>${esc(falta.join(', '))}</b>. <button type="button" class="btn sm primary" data-da="instala-pac" data-pac="${esc(falta.join(','))}">Instalar agora</button></div>` : ''); return; }
    alvo.innerHTML = `<img class="de-img" src="data:image/png;base64,${r.png}" alt="prévia" style="width:${Math.round((r.largura || 0) / ((r.dpi || 160) / 96))}px">`;
  } });
  let ultimoPdf = null;
  async function compilaPrevia(codigo, alvo, msgEl, extra) {
    alvo.innerHTML = '<div class="muted" style="padding:10px">Compilando…</div>'; if (msgEl) msgEl.textContent = '';
    const t0 = performance.now();
    let r; try { r = await post('/api/tikz/compilar', Object.assign({ codigo, preambulo: '' }, extra || {})); } catch (e) { r = { ok: false, erro: e.message }; }
    previa(alvo).mostra(r); if (r.ok) { ultimoPdf = r.pdf; if (msgEl) msgEl.textContent = 'compilado em ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s'; }
    return r;
  }
  const texFoco = () => T.Dock.visivel('tex') ? document.getElementById('cod') : null;
  const insere = (txt, pacotes) => { if (T.inserirTexto) T.inserirTexto(txt, { pacotes }); else T.aviso('Inserção indisponível.', 3000); };
  const copia = txt => navigator.clipboard.writeText(txt).then(() => aviso('Copiado.')).catch(() => aviso('Não consegui copiar.'));
  const todosTikz = () => { const t = T.textoCompleto().replace(/\r\n/g, '\n'), r = []; let m; RE_ENV.lastIndex = 0; while ((m = RE_ENV.exec(t))) r.push({ ini: m.index, fim: m.index + m[0].length, tex: m[0], linha: t.slice(0, m.index).split('\n').length }); return r; };
  function menuAbrir(botao, aoEscolher) {
    const lista = todosTikz(); const m = document.createElement('div'); m.className = 'ctxmenu';
    m.innerHTML = lista.length ? lista.map((x, i) => `<button type="button" class="cm-i" data-i="${i}">linha ${x.linha}${/wtex-draw/.test(x.tex) ? ' ✏ editável' : ''} — ${esc(x.tex.split('\n').slice(1, 3).join(' ').trim().slice(0, 44))}</button>`).join('') : '<button type="button" class="cm-i" disabled>Nenhum tikzpicture no documento</button>';
    document.body.appendChild(m); const r = botao.getBoundingClientRect(); m.style.left = Math.min(r.left, innerWidth - 340) + 'px'; m.style.top = (r.bottom + 4) + 'px'; m.style.zIndex = 90;
    const fecha = () => { m.remove(); document.removeEventListener('pointerdown', fora, true); }; const fora = ev => { if (!m.contains(ev.target)) fecha(); };
    document.addEventListener('pointerdown', fora, true);
    m.addEventListener('click', ev => { const b = ev.target.closest('[data-i]'); if (!b) return; fecha(); aoEscolher(lista[+b.dataset.i]); });
  }
  /** API do TikZ Editor embutido (a mesma que ele usa nos próprios testes: getSource/setSource) */
  const motorApi = () => { try { const f = root.querySelector('.de-motor iframe'); return f && f.contentWindow.__TIKZ_EDITOR_APP_TEST_API__ || null; } catch (e) { return null; } };
  let origemMotor = '';          // texto do tikzpicture que foi trazido do documento (para atualizar no mesmo lugar)
  /** troca no documento um trecho exato por outro (campo TeX visível ou blocos do Visual) */
  function trocaTextoNoDoc(antigo, novo) {
    const ta = texFoco();
    if (ta) {
      const v = ta.value.replace(/\r\n/g, '\n'), i = v.indexOf(antigo); if (i < 0) return false;
      const topo = ta.scrollTop; ta.value = v.slice(0, i) + novo + v.slice(i + antigo.length); ta.dispatchEvent(new InputEvent('input', { bubbles: true })); ta.scrollTop = topo;
      if (T.hooks.aplicaTexAgora) T.hooks.aplicaTexAgora(true); return true;
    }
    for (let k = 0; k < T.S.doc.blocos.length; k++) { const b = T.S.doc.blocos[k], i = b.src.indexOf(antigo); if (i >= 0) { T.fechaTudo(true); T.aplicaEdicao(k, b.src.slice(0, i) + novo + b.src.slice(i + antigo.length), false); return true; } }
    return false;
  }
  /** troca no documento o tikzpicture que contém o comentário wtex-draw com o id deste desenho */
  function atualizaNoDoc(novo) {
    const ta = texFoco(); const re = new RegExp('\\\\begin\\{tikzpicture\\}(?:(?!\\\\end\\{tikzpicture\\})[\\s\\S])*?wtex-draw\\s+\\{"id":"' + S.id + '"[\\s\\S]*?\\\\end\\{tikzpicture\\}');
    if (ta) {
      const v = ta.value.replace(/\r\n/g, '\n'), m = re.exec(v); if (!m) return false;
      const topo = ta.scrollTop; ta.value = v.slice(0, m.index) + novo + v.slice(m.index + m[0].length); ta.dispatchEvent(new InputEvent('input', { bubbles: true })); ta.scrollTop = topo;
      if (T.hooks.aplicaTexAgora) T.hooks.aplicaTexAgora(true); return true;
    }
    for (let i = 0; i < T.S.doc.blocos.length; i++) { const b = T.S.doc.blocos[i], m = re.exec(b.src); if (m) { T.fechaTudo(true); T.aplicaEdicao(i, b.src.slice(0, m.index) + novo + b.src.slice(m.index + m[0].length), false); return true; } }
    return false;
  }

  /* ------------------------------------------------------------------ matplotlib e salvar figura */
  async function salvaFigura(pdf, nome, formato, png) {
    if (!T.S.caminho) { T.aviso('Salve o documento primeiro: a figura vai para a pasta “figuras” ao lado do .tex.', 5000); return null; }
    const r = await post('/api/tikz/salvar', { pdf, caminho: T.S.caminho, nome, formato, png });
    if (!r.ok) { T.aviso(r.erro || 'Não consegui salvar.', 5000); return null; }
    return r;
  }
  const incluir = rel => `\\begin{figure}[ht]\n  \\centering\n  \\includegraphics[width=0.7\\textwidth]{${rel.replace(/\.(pdf|png)$/, '')}}\n  \\caption{}\n\\end{figure}`;
  const pacotes_ = () => ['tikz', 'xcolor'];

  /* ------------------------------------------------------------------ ações */
  let pTimer = 0;
  root.addEventListener('click', async ev => {
    const bm = ev.target.closest('.de-modos [data-modo]'); if (bm) { setModo(bm.dataset.modo); return; }
    const cr = ev.target.closest('.de-cam'); if (cr && !ev.target.closest('[data-da]')) { const f = forma(cr.dataset.cid); if (f && !f.lock && !f.oculto) { selecione(ev.shiftKey ? [...sels, f.id] : grupoDe(f.id)); tudo(); } return; }
    const b = ev.target.closest('[data-da]'); if (!b) return; const a = b.dataset.da;
    if (a === 'desfaz') desfazer(); else if (a === 'refaz') refazer();
    else if (a === 'mais') { esc_ = Math.min(200, esc_ * 1.25); desenha(); } else if (a === 'menos') { esc_ = Math.max(8, esc_ / 1.25); desenha(); }
    else if (a === 'centra') { ox = 60; oy = Math.round(svg.clientHeight * .75); esc_ = 40; desenha(); }
    else if (a === 'modelos') { if (T.modelosGrafico) T.modelosGrafico.abre('d2-'); }
    else if (a === 'novo') { if (S.formas.length && b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Apagar tudo?'; setTimeout(() => { b.dataset.conf = ''; b.textContent = 'Novo'; }, 3000); return; } b.dataset.conf = ''; b.textContent = 'Novo'; registra(); S = { id: uid(), formas: [], estilo: S.estilo }; selecione([]); tudo(); salvaEstado(); }
    else if (a === 'frente') ordem(true); else if (a === 'tras') ordem(false);
    else if (a === 'org') organiza($('#de-org-modo').value); else if (a === 'dist-h') distribui(true); else if (a === 'dist-v') distribui(false); else if (a === 'rotas') rotasOrto(); else if (a === 'img-baixa') exportaImagem('baixa'); else if (a === 'img-copia') exportaImagem('copia');
    else if (a === 'esp-h') espelhar(true); else if (a === 'esp-v') espelhar(false); else if (a === 'g90') girar90(); else if (/^al-/.test(a)) alinhar(a.slice(3));
    else if (a === 'dup') duplica(); else if (a === 'apaga') apaga();
    else if (a === 'copiar') copiaObjs(false); else if (a === 'cortar') copiaObjs(true); else if (a === 'colar') colaObjs();
    else if (a === 'agrupa') agrupa(true); else if (a === 'desagrupa') agrupa(false); else if (a === 'trava') alterna('lock'); else if (a === 'oculta') alterna('oculto');
    else if (a === 'est-copia') estilo(true); else if (a === 'est-cola') estilo(false); else if (a === 'ig-w') igualar('w'); else if (a === 'ig-h') igualar('h'); else if (a === 'ajusta') ajustaVista();
    else if (/^cam-(ver|lock|up|dn)$/.test(a)) camadaAcao(a, b.dataset.cid);
    else if (a === 'copia') copia(geraTex());
    else if (a === 'd-py') { if (!S.formas.length) return aviso('Desenhe algo primeiro.'); ponte.paraMpl(paraMatplotlib()); }
    else if (a === 'instala-pac') { b.disabled = true; b.textContent = 'Instalando…'; const r = await post('/api/instalar-pacotes', { pacotes: b.dataset.pac.split(',') }); if (r.ok) { aviso('Pacote instalado.'); if (modo === 'codigo') compilaCodigo(); else $('[data-da=previa]').click(); } else { b.disabled = false; b.textContent = 'Instalar agora'; aviso('Não consegui instalar: ' + String(r.saida || '').slice(-200), 7000); } }
    else if (a === 'previa') { compilaPrevia(geraTex(), $('.de-previa'), null, { arquivos: arquivosDoDesenho() }); }
    else if (a === 'insere') { if (!S.formas.length) return aviso('Desenhe algo primeiro.'); if (!(await enviaImagens())) return; insere(geraTex(), exigencias()); }
    else if (a === 'atualiza') { if (!S.formas.length) return; if (!(await enviaImagens())) return; if (atualizaNoDoc(geraTex())) aviso('Desenho atualizado no documento.'); else aviso('Não achei este desenho no documento (use “Inserir” ou “Abrir do documento”).', 5000); }
    else if (a === 'abre') menuAbrir(b, x => { if (carregaDeTexto(x.tex)) { tudo(); aviso('Desenho aberto para edição.'); } else { codigoLivre = x.tex; setModo('codigo'); aviso('Esse TikZ não foi feito aqui: aberto no editor de código.', 5000); } });
    else if (a === 'pdf') { const r = await compilaPrevia(geraTex(), $('.de-previa'), null, { arquivos: arquivosDoDesenho() }); if (r.ok) { const s = await salvaFigura(r.pdf, 'desenho_' + S.id, 'pdf'); if (s) { insere(incluir(s.relativo), ['graphicx']); aviso('Salvo em ' + s.relativo); } } }
    /* modo código */
    else if (a === 'c-traz' || a === 'mp-traz') {
      const d = ultBase[pai], doTikz = a === 'c-traz'; let cod = '';
      if (pai === 'funcoes') cod = d === 'tresd' ? (T.w3d && (doTikz ? T.w3d.pgf() : T.w3d.python())) : (T.wfun && (doTikz ? T.wfun.tikz() : T.wfun.python()));
      else cod = d === 'd3' ? (T.wd3 && (doTikz ? T.wd3.tikz() : T.wd3.mpl())) : (S.formas.length ? (doTikz ? gera() : paraMatplotlib()) : '');
      if (!cod) return aviso(pai === 'funcoes' ? 'Não há funções na aba Funções para converter.' : 'Não há nada no Desenho para converter.', 3500);
      if (doTikz) ponte.paraTikz(cod, pai === 'funcoes' ? ['pgfplots'] : []); else ponte.paraMpl(cod);
    }
    else if (a === 'c-prev') compilaCodigo();
    else if (a === 'c-copia') copia($('.dc-ta').value);
    else if (a === 'c-insere') { const c = $('.dc-ta').value.trim(); if (c) insere(c, ['tikz'].concat(($('.dc-pac').value || '').split(/[,\s]+/).filter(Boolean))); }
    else if (a === 'c-abre') menuAbrir(b, x => { $('.dc-ta').value = x.tex; codigoLivre = x.tex; ls.set('codigoLivre', x.tex); compilaCodigo(); });
    else if (a === 'c-pdf') { const r = await compilaCodigo(); if (r && r.ok) { const s = await salvaFigura(r.pdf, 'tikz_' + uid().slice(0, 4), 'pdf'); if (s) { insere(incluir(s.relativo), ['graphicx']); aviso('Salvo em ' + s.relativo); } } }
    else if (a === 'c-desenho') { if (carregaDeTexto($('.dc-ta').value)) { setModo('desenhar'); } else aviso('Esse código não tem o comentário wtex-draw: só desenhos feitos no editor visual podem voltar a ele.', 6000); }
    /* matplotlib */
    else if (a === 'm-traz') menuAbrir(b, x => { const api = motorApi(); if (!api) return aviso('O editor ainda está carregando.'); api.setSource(x.tex); origemMotor = x.tex; aviso('TikZ do documento aberto no editor.'); });
    else if (a === 'm-insere') { const api = motorApi(); if (!api) return aviso('O editor ainda está carregando.'); const s = api.getSource().trim(); if (!s) return; insere(s, ['tikz']); origemMotor = s; }
    else if (a === 'm-atualiza') { const api = motorApi(); if (!api) return; if (!origemMotor) return aviso('Use “Trazer do documento” ou “Inserir” primeiro: é assim que sei qual trecho trocar.', 6000); const s = api.getSource().trim(); if (trocaTextoNoDoc(origemMotor, s)) { origemMotor = s; aviso('Atualizado no documento.'); } else aviso('Não achei o trecho original no documento (ele foi alterado?).', 5000); }
    else if (a === 'm-pdfm') { const api = motorApi(); if (!api) return; const r = await compilaPrevia(api.getSource(), root.querySelector('.de-motor-aux') || document.createElement('div')); if (r.ok) { const s = await salvaFigura(r.pdf, 'tikz_' + uid().slice(0, 4), 'pdf'); if (s) { insere(incluir(s.relativo), ['graphicx']); aviso('Salvo em ' + s.relativo); } } else aviso(r.erro || 'Erro ao compilar', 6000); }
    else if (a === 'm-baixa') atualizaMotor('baixar');
    else if (a === 'm-remove') { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Remover mesmo?'; setTimeout(() => { b.dataset.conf = ''; b.textContent = 'Remover'; }, 3000); } else { root.querySelector('.de-motor').innerHTML = ''; atualizaMotor('remover'); } }
    else if (a === 'm-exemplo') { $('.dm-ta').value = MPL_EXEMPLO; }
    else if (a === 'm-roda') pyRoda();
    else if (a === 'p-roda') pyRoda(); else if (a === 'p-grava') pyRoda('gravar');
    else if (a === 'p-lr') { const v = (pyUlt || []).find(x => /\.mp4/.test(decodeURIComponent(x))); if (!v) return aviso('Grave um vídeo primeiro (⏺ Gravar vídeo) ou gere o MP4 do matplotlib.', 5000); const arq = decodeURIComponent(v.split('arq=')[1]); const r = await (await fetch('/api/lr/importar_video', { method: 'POST', body: JSON.stringify({ arquivo: arq }) })).json(); if (r.erro) return aviso(r.erro, 6000); aviso('Projeto “' + r.projeto + '” criado no Editor de Vídeo (formato Animação).', 5000); T.formato('animacao'); setTimeout(() => T.animacao.abreLR && T.animacao.abreLR(r.projeto), 500); }
    else if (a === 'p-parar') { await post('/api/wg/parar', {}); aviso('Programa parado.'); pyAcompanha(); }
    else if (a === 'p-instala') { await post('/api/wg/instalar', { pacote: b.dataset.pac }); pyEstado(); }
    else if (a === 'm-copia') copia($('.dm-ta').value);
    else if (a === 'm-pdf' || a === 'm-png') {
      const r = await rodaMpl(); if (!r || !r.ok) return; const nome = $('.dm-nome').value || 'grafico';
      const s = await salvaFigura(r.pdf, nome, a === 'm-pdf' ? 'pdf' : 'png', r.png); if (s) { insere(incluir(s.relativo), ['graphicx']); aviso('Salvo em ' + s.relativo); }
    }
  });
  $('.de-grade').addEventListener('change', ev => { grade = +ev.target.value; ls.set('grade', grade); desenha(); });
  $('.de-encaixa').addEventListener('change', ev => { encaixa = ev.target.checked; ls.set('encaixa', encaixa); });
  $('.de-guias').addEventListener('change', ev => { usaGuias = ev.target.checked; ls.set('guias', usaGuias); });
  async function compilaCodigo() {
    const ta = $('.dc-ta'); codigoLivre = ta.value; ls.set('codigoLivre', codigoLivre);
    if (!ta.value.trim()) return null;
    const split = v => (v || '').split(/[,\s]+/).filter(Boolean);
    return compilaPrevia(ta.value, root.querySelector('[data-p=codigo] .de-previa'), $('.dc-msg'), { pacotes: split($('.dc-pac').value), bibliotecas: split($('.dc-lib').value) });
  }
  root.querySelector('.dc-ta').addEventListener('input', () => { if (!root.querySelector('.dc-auto').checked) return; clearTimeout(pTimer); pTimer = setTimeout(compilaCodigo, 1200); });
  $('.dm-ta').value = mpl;

  /* ---------------------------------------------------------------- pygame / matplotlib: rodar, parar, gravar */
  let pyTimer = 0, pyUlt = null;
  async function pyEstado() {
    const st = $('.dm-st'); if (!st) return;
    let e; try { e = await (await fetch('/api/wg/estado')).json(); } catch (er) { st.textContent = 'serviço indisponível'; return; }
    const ok = v => (v ? '✓' : '✗');
    st.innerHTML = `pygame ${ok(e.pygame)} · numpy ${ok(e.numpy)} · matplotlib ${ok(e.matplotlib)} · ffmpeg ${ok(e.ffmpeg)}` + (!e.pygame ? ' <button type="button" class="btn sm primary" data-da="p-instala" data-pac="pygame">Instalar o pygame</button>' : '') + (e.instalando && e.instalando.ativo ? ' <span class="muted">' + esc(e.instalando.msg) + '</span>' : '') + (e.instalando && e.instalando.erro ? ' <span class="ferr-e">' + esc(e.instalando.erro).slice(0, 160) + '</span>' : '');
    if (e.instalando && e.instalando.ativo) setTimeout(pyEstado, 1500);
    return e;
  }
  async function pyAcompanha() {
    clearTimeout(pyTimer);
    const l = await (await fetch('/api/wg/log')).json(), log = $('.dm-log'), alvo = root.querySelector('[data-p=mpl] .de-previa');
    if (log) log.textContent = l.log.join('\n');
    if (l.saida && l.saida.length) {
      const mp4 = l.saida.find(x => /\.mp4/.test(decodeURIComponent(x))), gif = l.saida.find(x => /\.(gif|png)/.test(decodeURIComponent(x)));
      alvo.innerHTML = mp4 ? `<video class="de-img" src="${mp4}" controls autoplay loop style="max-width:100%"></video>` : (gif ? `<img class="de-img" src="${gif}" style="max-width:100%">` : '');
      pyUlt = l.saida;
    }
    if (l.ativo) pyTimer = setTimeout(pyAcompanha, 900); else { $('.dm-msg').textContent = ''; }
  }
  async function pyRoda(modo) {
    const codigo = $('.dm-ta').value; mpl = codigo; ls.set('mpl', mpl); if (aoMudarCb) aoMudarCb();
    const e = await pyEstado();
    if (/pygame/.test(codigo) && e && !e.pygame) return aviso('Instale o pygame primeiro (botão ao lado de “pygame ✗”).', 6000);
    if (!modo) modo = /pygame/.test(codigo) ? 'janela' : (/simulacao\.(gif|mp4)|FuncAnimation|savefig|\.save\(/.test(codigo) ? 'script' : 'estatico');
    if (modo === 'estatico') return rodaMpl();
    $('.dm-msg').textContent = modo === 'janela' ? 'janela do pygame aberta…' : 'executando…'; $('.dm-log').textContent = '';
    const r = await post('/api/wg/rodar', { codigo, modo, segundos: +$('.dm-seg').value || 8, fps: 30 });
    if (r.ok === false) { $('.dm-msg').textContent = ''; return aviso(r.erro || 'não consegui rodar', 6000); }
    pyAcompanha();
  }

  async function rodaMpl() {
    const alvo = root.querySelector('[data-p=mpl] .de-previa'), codigo = $('.dm-ta').value; mpl = codigo; ls.set('mpl', mpl);
    alvo.innerHTML = '<div class="muted" style="padding:10px">Executando…</div>';
    let r; try { r = await post('/api/tikz/matplotlib', { codigo }); } catch (e) { r = { ok: false, erro: e.message }; }
    if (!r.ok) alvo.innerHTML = `<pre class="de-erro">${esc(r.erro)}</pre>`; else alvo.innerHTML = `<img class="de-img" src="data:image/png;base64,${r.png}" alt="figura" style="max-width:100%">`;
    return r;
  }

  /* ------------------------------------------------------------------ motor opcional: TikZ Editor (Dominik Peters, MIT) */
  let motorTimer = 0;
  async function atualizaMotor(acao) {
    const el = root.querySelector('.de-motor'); clearTimeout(motorTimer);
    let e; try { e = await post('/api/tikzmotor/' + (acao || 'estado'), {}); } catch (er) { el.innerHTML = `<div class="de-card">${esc(er.message)}</div>`; return; }
    if (e.instalado) {
      if (!el.querySelector('iframe')) el.innerHTML = '<div class="de-motor-barra"><b>TikZ Editor</b> <span class="muted">por Dominik Peters · licença MIT · rodando localmente</span><span class="grow"></span><button type="button" class="btn sm" data-da="m-traz" title="Escolhe um tikzpicture do documento para editar aqui">📂 Trazer do documento…</button><button type="button" class="btn sm primary" data-da="m-insere" title="Insere o código do editor no documento">⤓ Inserir</button><button type="button" class="btn sm" data-da="m-atualiza" title="Troca no documento o TikZ que foi trazido">⟳ Atualizar</button><button type="button" class="btn sm" data-da="m-pdfm" title="Salva a figura como PDF em figuras/ e insere \includegraphics">PDF</button><button type="button" class="btn sm" data-da="m-remove" title="Apaga os arquivos baixados">Remover</button></div><iframe class="de-iframe" src="/editor/web/" title="TikZ Editor"></iframe>';
      return;
    }
    el.innerHTML = `<div class="de-card"><h3>🧩 ${esc(e.nome)} <span class="muted">— motor opcional</span></h3><p>${esc(e.desc)}</p>
      <table class="mi-tab"><tr><th>Autor</th><td>${esc(e.autor)}</td></tr><tr><th>Licença</th><td>${esc(e.licenca)} (livre para usar e integrar)</td></tr><tr><th>Tamanho</th><td>cerca de ${e.mb} MB, baixados de tikz.dev</td></tr><tr><th>Código</th><td>${esc(e.repo)}</td></tr></table>
      <p class="muted small">Nada disso vem junto com o WTeX: o download é feito só quando você clicar, uma vez. Depois funciona sem internet, dentro desta guia.</p>
      ${e.baixando ? `<div class="de-prog"><div style="width:${Math.round((e.pct || 0) * 100)}%"></div></div><div class="muted">${esc(e.msg)}</div>` : `<button type="button" class="btn primary" data-da="m-baixa">Baixar e ativar</button>${e.erro ? `<div class="de-erro">${esc(e.erro)}</div>` : ''}`}</div>`;
    if (e.baixando) motorTimer = setTimeout(() => atualizaMotor('estado'), 1200);
  }
  /* aba-mãe das subabas TikZ e Matplotlib: 'desenho' ou 'funcoes' (o que cada uma traz e oferece depende dela) */
  let pai = ls.get('pai', 'desenho'); const BASE = { desenhar: 'desenho', d3: 'desenho', funcoes: 'funcoes', tresd: 'funcoes' }, ultBase = { desenho: 'desenhar', funcoes: 'funcoes' };
  function adaptaPai() {
    const f = pai === 'funcoes', n = f ? 'das funções' : 'do desenho';
    root.querySelectorAll('.dc-traz, .dm-traz').forEach(b => { b.textContent = '↻ Trazer ' + n; });
    const cd = root.querySelector('[data-da=c-desenho]'); if (cd) cd.hidden = f;
  }
  function setModo(m, grupo) {
    if (BASE[m]) { pai = BASE[m]; ultBase[pai] = m; } else if ((m === 'codigo' || m === 'mpl') && grupo) pai = grupo;
    if (m === 'codigo' || m === 'mpl') { ls.set('pai', pai); adaptaPai(); }
    modo = m; ls.set('modo', m);
    const raizTopo = pai === 'funcoes' ? 'funcoes' : 'desenhar';
    const CONT = { scn2: 'scn', scn3: 'scn' }, TOPO = { scn3: 'scn2', pyg: 'scn2', sim: 'scn2', scn2: 'scn2', tresd: 'funcoes', d3: 'desenhar', codigo: raizTopo, mpl: raizTopo };
    root.querySelectorAll('.de-corpo').forEach(c => { c.hidden = c.dataset.p !== (CONT[m] || m); });
    root.querySelectorAll('[data-modo]').forEach(b => b.classList.toggle('on', b.dataset.modo === m || b.dataset.modo === TOPO[m]));
    root.querySelectorAll('.de-sub').forEach(sb => { const g = sb.dataset.grupo, subCm = m === 'codigo' || m === 'mpl'; sb.hidden = !((g === 'funcoes' && (BASE[m] === 'funcoes' || (subCm && pai === 'funcoes'))) || (g === 'desenho' && (BASE[m] === 'desenho' || (subCm && pai === 'desenho'))) || (g === 'sim' && (m === 'scn2' || m === 'scn3' || m === 'pyg' || m === 'sim'))); sb.querySelectorAll('[data-sub]').forEach(b => b.classList.toggle('on', b.dataset.sub === m)); });
    if (m === 'desenhar') setTimeout(tudo, 0); else if (m === 'motor') atualizaMotor('estado'); else if (m === 'funcoes' && T.wfun) T.wfun.mostra(); else if (m === 'tresd' && T.w3d) T.w3d.mostra(); else if (m === 'sim' && T.wsim) T.wsim.mostra(); else if (m === 'pyg' && T.wsimPygame) T.wsimPygame.mostra(); else if ((m === 'scn2' || m === 'scn3') && T.wscn) T.wscn.mostra(m === 'scn3' ? 3 : 2); else if (m === 'd3' && T.wd3) T.wd3.mostra(); else if (m === 'mpl') pyEstado(); else if (m === 'py' && T.pythonGeral) T.pythonGeral.mostra(); else if (m === 'codigo') { const ta = $('.dc-ta'); if (!ta.value) ta.value = codigoLivre || (S.formas.length ? gera({ sem_dado: false }) : ''); }
  }

  /* ------------------------------------------------------------------ integração com o resto do WTeX */
  /* ---- arquivos de trabalho do formato Gráfico: .wgeo (desenho), .tikz (código TikZ), .py (matplotlib) ---- */
  const MODO_DO_TIPO = { wgeo: 'desenhar', tikz: 'codigo', py: 'py', wfun: 'funcoes', w3d: 'tresd', wsim: 'sim', wd3: 'd3', wscn: 'scn2' };
  function exporta(tipo) {
    if (tipo === 'tikz') return $('.dc-ta').value;
    if (tipo === 'py') return T.pythonGeral ? T.pythonGeral.exporta() : '';
    if (tipo === 'wfun') return T.wfun ? T.wfun.exporta() : '';
    if (tipo === 'w3d') return T.w3d ? T.w3d.exporta() : '';
    if (tipo === 'wd3') return T.wd3 ? T.wd3.exporta() : '';
    if (tipo === 'wscn') return T.wscn ? T.wscn.exporta() : '';
    if (tipo === 'wsim') return T.wsim ? T.wsim.exporta() : '';
    return JSON.stringify({ v: 1, id: S.id, formas: S.formas, estilo: S.estilo });
  }
  /** enquadra todo o desenho na tela (usado ao abrir arquivos e modelos) */
  function ajustaVista() {
    const B = S.formas.map(limites).filter(Boolean); if (!B.length) return;
    const x1 = Math.min(...B.map(b => b.x1)), x2 = Math.max(...B.map(b => b.x2)), y1 = Math.min(...B.map(b => b.y1)), y2 = Math.max(...B.map(b => b.y2));
    const w = svg.clientWidth || 800, h = svg.clientHeight || 500;
    esc_ = Math.max(12, Math.min(80, Math.min((w - 90) / ((x2 - x1) || 1), (h - 90) / ((y2 - y1) || 1))));
    ox = (w - (x1 + x2) * esc_) / 2; oy = (h + (y1 + y2) * esc_) / 2; ls.set('escala', esc_); ls.set('ox', ox); ls.set('oy', oy);
  }
  function importa(tipo, conteudo) {
    if (tipo === 'tikz') { $('.dc-ta').value = conteudo || ''; codigoLivre = conteudo || ''; ls.set('codigoLivre', codigoLivre); setModo('codigo'); if ((conteudo || '').trim()) compilaCodigo(); else root.querySelector('[data-p=codigo] .de-previa').innerHTML = ''; }
    else if (tipo === 'wfun') { setModo('funcoes'); if (T.wfun) T.wfun.importa(conteudo); }
    else if (tipo === 'w3d') { setModo('tresd'); if (T.w3d) T.w3d.importa(conteudo); }
    else if (tipo === 'wd3') { setModo('d3'); if (T.wd3) T.wd3.importa(conteudo); }
    else if (tipo === 'wscn') { if (T.wscn) T.wscn.importa(conteudo); setModo(T.wscn && T.wscn.dim() === 3 ? 'scn3' : 'scn2'); }
    else if (tipo === 'wsim') { setModo('sim'); if (T.wsim) T.wsim.importa(conteudo); }
    else if (tipo === 'py') { if (T.pythonGeral) T.pythonGeral.importa(conteudo || ''); setModo('py'); }
    else {
      let d = {}; try { d = JSON.parse(conteudo || '{}'); } catch (e) { /* arquivo vazio ou inválido: desenho em branco */ }
      S = { id: d.id || uid(), formas: Array.isArray(d.formas) ? d.formas : [], estilo: Object.assign({}, PADRAO, d.estilo || S.estilo || {}) };
      selecione([]); tmp = null; desfaz = []; refaz = []; setModo('desenhar'); ajustaVista(); tudo();
    }
  }
  $('.dc-ta').addEventListener('input', () => { if (aoMudarCb) aoMudarCb(); });
  $('.dm-ta').addEventListener('input', () => { if (aoMudarCb) aoMudarCb(); });
  /** código matplotlib equivalente ao desenho (formas, diagramas, texto com mathtext, imagens de figuras/) */
  function paraMatplotlib() {
    const L = ['import matplotlib.patches as mp', 'from matplotlib.transforms import Affine2D', '', 'fig, ax = plt.subplots(figsize=(6, 4))', 'ax.set_aspect("equal"); ax.axis("off")'];
    const B = S.formas.filter(f => f.pts && f.pts.length).map(limites).filter(Boolean);
    const cor = c => `"${c || '#000000'}"`, ls_ = st => ({ dashed: "'--'", dotted: "':'" })[st.dash] || "'-'", lw = st => num((st.w || 0.8)), P = q => `(${num(q[0])}, ${num(q[1])})`;
    const nome = new Map(); S.formas.forEach(f => { if (f.t === 'node' && !f.oculto) nome.set(f.id, f); });
    S.formas.forEach(f => {
      if (f.oculto) return;
      const st = f.s || {}, p = f.pts || [], fill = st.fill ? `fc=${cor(st.fill)}, alpha=${num(st.fop)}` : 'fill=False', rot = st.rot ? `.set_transform(Affine2D().rotate_deg_around(${num(bbox(f).cx)}, ${num(bbox(f).cy)}, ${num(st.rot)}) + ax.transData)` : '';
      const tip = f.t === 'arrow' ? '->' : (st.tip || '');
      const patch = (expr, nomeVar) => { L.push(`${nomeVar} = ${expr}`); if (rot) L.push(`${nomeVar}${rot}`); L.push(`ax.add_patch(${nomeVar})`); };
      if (f.t === 'line' || f.t === 'arrow') L.push(tip ? `ax.annotate("", xy=${P(p[1])}, xytext=${P(p[0])}, arrowprops=dict(arrowstyle="${tip === '<->' ? '<->' : tip === '<-' ? '<-' : '->'}", color=${cor(st.stroke)}, lw=${lw(st)}, linestyle=${ls_(st)}))` : `ax.plot([${p.map(q => num(q[0])).join(', ')}], [${p.map(q => num(q[1])).join(', ')}], color=${cor(st.stroke)}, lw=${lw(st)}, ls=${ls_(st)})`);
      else if (f.t === 'polyline') L.push(`ax.plot([${p.map(q => num(q[0])).join(', ')}], [${p.map(q => num(q[1])).join(', ')}], color=${cor(st.stroke)}, lw=${lw(st)}, ls=${ls_(st)})`);
      else if (f.t === 'poly') patch(`mp.Polygon([${p.map(P).join(', ')}], closed=True, ec=${cor(st.stroke)}, lw=${lw(st)}, ls=${ls_(st)}, ${fill})`, 'poli');
      else if (f.t === 'curve') L.push(`xs = [${p.map(q => num(q[0])).join(', ')}]; ys = [${p.map(q => num(q[1])).join(', ')}]`, 'tt = np.arange(len(xs)); ts = np.linspace(0, len(xs) - 1, 200)', `ax.plot(np.interp(ts, tt, xs) if len(xs) < 3 else np.polyval(np.polyfit(tt, xs, min(3, len(xs) - 1)), ts), np.interp(ts, tt, ys) if len(ys) < 3 else np.polyval(np.polyfit(tt, ys, min(3, len(ys) - 1)), ts), color=${cor(st.stroke)}, lw=${lw(st)})`);
      else if (f.t === 'rect') { const b = bbox(f); patch(`mp.FancyBboxPatch((${num(b.x1)}, ${num(b.y1)}), ${num(b.w)}, ${num(b.h)}, boxstyle="round,pad=0,rounding_size=${num((st.raio || 0) / 28.4)}", ec=${cor(st.stroke)}, lw=${lw(st)}, ls=${ls_(st)}, ${fill})`, 'ret'); }
      else if (f.t === 'ellipse') { const b = bbox(f); patch(`mp.Ellipse((${num(b.cx)}, ${num(b.cy)}), ${num(b.w)}, ${num(b.h)}, ec=${cor(st.stroke)}, lw=${lw(st)}, ls=${ls_(st)}, ${fill})`, 'elip'); }
      else if (f.t === 'func') L.push(`x = np.linspace(${num(st.a)}, ${num(st.b)}, 400)`, `ax.plot(x, ${(T.wg ? T.wg.paraPy(st.expr) : st.expr)} + 0*x, color=${cor(st.stroke)}, lw=${lw(st)})`);
      else if (f.t === 'axes') { const b = bbox(f); L.push(`ax.annotate("", xy=(${num(b.x2)}, ${num(Math.min(Math.max(0, b.y1), b.y2))}), xytext=(${num(b.x1)}, ${num(Math.min(Math.max(0, b.y1), b.y2))}), arrowprops=dict(arrowstyle="->", color=${cor(st.stroke)}))`, `ax.annotate("", xy=(${num(Math.min(Math.max(0, b.x1), b.x2))}, ${num(b.y2)}), xytext=(${num(Math.min(Math.max(0, b.x1), b.x2))}, ${num(b.y1)}), arrowprops=dict(arrowstyle="->", color=${cor(st.stroke)}))`); }
      else if (f.t === 'text') L.push(`ax.text(${num(p[0][0])}, ${num(p[0][1])}, r"${String(f.texto).replace(/"/g, '\\"')}", color=${cor(st.stroke)}, ha="${/east/.test(st.anchor || '') ? 'right' : /west/.test(st.anchor || '') ? 'left' : 'center'}", va="${/north/.test(st.anchor || '') ? 'top' : /south/.test(st.anchor || '') ? 'bottom' : 'center'}", rotation=${num(st.rot || 0)})`);
      else if (f.t === 'img') { const b = bbox(f); L.push(`ax.imshow(plt.imread("figuras/${f.arq}"), extent=(${num(b.x1)}, ${num(b.x2)}, ${num(b.y1)}, ${num(b.y2)}), zorder=0)  # use a pasta figuras/ ao lado do script`); }
      else if (f.t === 'node') { const b = bbox(f), fm = st.forma || 'box'; if (fm === 'oval') patch(`mp.Ellipse((${num(b.cx)}, ${num(b.cy)}), ${num(b.w)}, ${num(b.h)}, ec=${cor(st.stroke)}, lw=${lw(st)}, fc=${cor(st.fill || '#ffffff')})`, 'no' + (L.length)); else if (fm === 'diamond') patch(`mp.Polygon([(${num(b.cx)}, ${num(b.y2)}), (${num(b.x2)}, ${num(b.cy)}), (${num(b.cx)}, ${num(b.y1)}), (${num(b.x1)}, ${num(b.cy)})], closed=True, ec=${cor(st.stroke)}, lw=${lw(st)}, fc=${cor(st.fill || '#ffffff')})`, 'no' + L.length); else patch(`mp.FancyBboxPatch((${num(b.x1)}, ${num(b.y1)}), ${num(b.w)}, ${num(b.h)}, boxstyle="${fm === 'round' ? 'round,pad=0,rounding_size=0.25' : 'square,pad=0'}", ec=${cor(st.stroke)}, lw=${lw(st)}, fc=${cor(st.fill || '#ffffff')})`, 'no' + L.length); L.push(`ax.text(${num(b.cx)}, ${num(b.cy)}, r"${String(f.texto || '').replace(/"/g, '\\"')}", ha="center", va="center")`); }
      else if (f.t === 'conn') { const a = nome.get(f.de), b = nome.get(f.para); if (!a || !b) return; const ro = pontosDoConector(a, b, st); if (ro) { const r = ro.pts, n = r.length, ponta = (de, ate) => `ax.annotate("", xy=${P(ate)}, xytext=${P(de)}, arrowprops=dict(arrowstyle="->", color=${cor(st.stroke)}, lw=${lw(st)}, shrinkA=0, shrinkB=0))`; L.push(`ax.plot([${r.map(q => num(q[0])).join(', ')}], [${r.map(q => num(q[1])).join(', ')}], color=${cor(st.stroke)}, lw=${lw(st)}, ls=${ls_(st)})`); if (tip !== '<-' && tip !== '') L.push(ponta(r[n - 2], r[n - 1])); if (tip.includes('<')) L.push(ponta(r[1], r[0])); if (f.texto) L.push(`ax.text(${num(ro.rot[0])}, ${num(ro.rot[1])}, r"${String(f.texto).replace(/"/g, '\\"')}", ha="center", va="${nomeEmbaixo(ro.rot, f.texto) ? 'top' : 'bottom'}")`); return; }
      const A = bbox(a), Bb = bbox(b), p1 = borda(a, Bb.cx, Bb.cy), p2 = borda(b, A.cx, A.cy); L.push(`ax.annotate(r"${String(f.texto || '').replace(/"/g, '\\"')}", xy=${P(p2)}, xytext=${P(p1)}, arrowprops=dict(arrowstyle="${tip === '<->' ? '<->' : tip === '<-' ? '<-' : '->'}", color=${cor(st.stroke)}, lw=${lw(st)}${st.rota === 'curva' ? ', connectionstyle="arc3,rad=0.2"' : ''}), ha="center", va="bottom")`); }
    });
    if (B.length) { const x1 = Math.min(...B.map(b => b.x1)) - 0.5, x2 = Math.max(...B.map(b => b.x2)) + 0.5, y1 = Math.min(...B.map(b => b.y1)) - 0.5, y2 = Math.max(...B.map(b => b.y2)) + 0.5; L.push(`ax.set_xlim(${num(x1)}, ${num(x2)}); ax.set_ylim(${num(y1)}, ${num(y2)})`); }
    return L.join('\n') + '\n';
  }
  const ponte = {
    insere: (txt, exig) => insere(txt, exig),
    paraTikz: (code, exig) => { $('.dc-ta').value = code; codigoLivre = code; ls.set('codigoLivre', code); if (exig && exig.length) $('.dc-pac').value = exig.filter(x => !/^tikz/.test(x)).join(', '); setModo('codigo'); compilaCodigo(); if (aoMudarCb) aoMudarCb(); },
    paraMpl: code => { $('.dm-ta').value = code; mpl = code; ls.set('mpl', code); setModo('mpl'); if (aoMudarCb) aoMudarCb(); },
    paraPy: code => { if (T.pythonGeral) T.pythonGeral.importa(code); setModo('py'); if (aoMudarCb) aoMudarCb(); },
    paraPygame: (codigo, op) => { if (T.wsimPygame) T.wsimPygame.abreCodigo(codigo, op); },
    geraPara: async (tipo, alvo, dados, nome) => { const r = await post('/api/wg/gera', { tipo, alvo, dados, nome }); if (!r.ok) return aviso(r.erro || 'não consegui gerar', 6000); if (alvo === 'pygame' && T.wsimPygame) { ponte.paraPygame(r.codigo); aviso('Programa pygame gerado: rodando em Simulação > 🎮 pygame.', 4500); return; } ponte.paraPy(r.codigo); aviso('Programa gerado: use ▶ Rodar.', 4500); }
  };
  const mostra = () => { setModo(modo); tudo(); };
  const abre = () => T.formato('grafico');
  T.desenho = { modo: (m, g) => setModo(m, g), abre, mostra, ponte, exporta, importa, aoMudar: cb => { aoMudarCb = cb; }, MODO_DO_TIPO, modoAtual: () => modo, gera: () => gera(), mpl: () => paraMatplotlib(), carrega: carregaDeTexto, estado: () => S, rota: id => { const f = forma(id); return rotaDe(forma(f.de), forma(f.para), f.s); }, redesenha: () => tudo(), svg: op => svgDoDesenho(Object.assign({ escala: 2, margem: 6, fundo: 'branco' }, op)), tela: p => px(p) };
    new ResizeObserver(() => { if (modo === 'desenhar' && svg.clientWidth) desenha(); }).observe($('.de-tela'));
  setModo(modo); tudo();
})(window.WTeX);
