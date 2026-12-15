/* WTeX — Wgeometry, Simulação > Cena 2D / Cena 3D: monta uma simulação de física com peças prontas em vez de escrever código.
   Barra de peças à esquerda: massas (círculo, bloco, cargas elétricas), pontos fixos, ligações (mola, haste, corda), campos e forças como peças soltas na tela
   (gravidade com direção, resistência do ar, chão com atrito, campo elétrico) e montagens prontas (pêndulo, pêndulo duplo, corda de ondas, cadeia).
   Clique numa peça para editar; MARQUE quais valores viram controles. "Executar" gera o programa pygame (as marcas viram "# @param min max") e roda na vista
   🎮 pygame, onde os controles aparecem sozinhos. Arquivo: .wscn. */
(function (T) {
  'use strict';
  const root = document.querySelector('#p-desenho [data-p=scn]'); if (!root) return;
  const esc = T.esc, uid = () => Math.random().toString(36).slice(2, 8), r3 = v => Math.round(v * 1000) / 1000;
  const CORES = ['#1565c0', '#c62828', '#2e7d32', '#ef6c00', '#6a1b9a', '#00838f'];
  let desenhando = null, hover = null;
  let E = null, sel = null, ferr = 'sel', pend = null, pendPt = null, arr = null, aoMudarCb = null, cv, ctx, aba = 'props', hist = [], fut = [], dim = 2;
  const ESC = {};
  const mudou = () => { if (aoMudarCb) aoMudarCb(); };
  const obj = id => E.objs.find(o => o.id === id);
  const novoE = d => ({ v: 2, dim: d || 2, nome: 'Minha simulação', vista: { az: -55, el: 25, zoom: 1 }, ctl: {}, objs: [] });
  const snap = () => JSON.stringify(E);
  const registra = () => { hist.push(snap()); if (hist.length > 60) hist.shift(); fut = []; };
  const desfaz = () => { if (!hist.length) return; fut.push(snap()); E = JSON.parse(hist.pop()); sel = null; tudo(); mudou(); };
  const refaz = () => { if (!fut.length) return; hist.push(snap()); E = JSON.parse(fut.pop()); sel = null; tudo(); mudou(); };

  /* ---------------------------------------------------------------- peças */
  const TIPOS_CAMPO = { gravidade: '⬇ Gravidade', ar: '🌬 Ar', chao: '▭ Chão', campoe: '↯ Campo elétrico', campob: '⊗ Campo magnético' };
  const nDe = t => E.objs.filter(o => o.tipo === t).length;
  function massa(x, y, z, op) {
    op = op || {}; const n = nDe('massa') + 1;
    const o = Object.assign({ id: uid(), tipo: 'massa', nome: (op.fixa ? 'Fixo ' : op.q ? 'Carga ' : op.forma === 'bloco' ? 'Bloco ' : 'Massa ') + n, x: r3(x), y: r3(y), z: r3(z || 0), vx: 0, vy: 0, vz: 0, w0: 0, m: 1, q: 0, r: op.fixa ? 0.1 : 0.18, w: 0.5, h: 0.5, d: 0.5, ang: 0, forma: 'circ', fixa: false, rastro: !op.fixa, fx: 0, fy: 0, fz: 0, cor: op.fixa ? '#555555' : op.q > 0 ? '#c62828' : op.q < 0 ? '#1565c0' : CORES[(n - 1) % CORES.length] }, op);
    E.objs.push(o); return o;
  }
  const LIG = { mola: { k: 20, c: 0.2, rot: 'Mola' }, haste: { k: 600, c: 1.5, rot: 'Haste' }, corda: { k: 300, c: 0.5, rot: 'Corda' } };
  /** ponto do mundo onde a ligação prende no corpo o (l = ponto no sistema do bloco, ou nada = no centro) */
  function pontoLig(o, l) {
    if (!l || o.forma !== 'bloco' || E.dim !== 2) return [o.x, o.y, o.z];
    const a = (o.ang || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [o.x + l[0] * c - l[1] * s, o.y + l[0] * s + l[1] * c, o.z];
  }
  function ligacao(modo, a, b, la, lb) {
    const A = obj(a), B = obj(b), pa = pontoLig(A, la), pb = pontoLig(B, lb), L = Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2]), d = LIG[modo];
    const o = { id: uid(), tipo: 'lig', modo, nome: d.rot + ' ' + (E.objs.filter(x => x.tipo === 'lig' && x.modo === modo).length + 1), a, b, k: d.k, l0: r3(L), c: d.c };
    if (la) o.la = la; if (lb) o.lb = lb;
    E.objs.push(o); return o;
  }
  /** onde, no sistema do bloco, o clique p (tela) caiu: a mola prende ali (e passa a girar o bloco); círculos prendem no centro */
  function pontoNoBloco(o, p) {
    if (E.dim !== 2 || o.forma !== 'bloco') return null;
    const g = mundo(p[0], p[1], 0); if (!g) return null;
    const a = (o.ang || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), dx = g[0] - o.x, dy = g[1] - o.y;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c, hx = o.w / 2, hy = o.h / 2;
    const q = [Math.max(-hx, Math.min(hx, lx)), Math.max(-hy, Math.min(hy, ly))];
    return Math.hypot(q[0], q[1]) < 0.05 * Math.max(hx, hy) ? null : [r3(q[0]), r3(q[1])];          // perto do centro: prende no centro
  }
  /* ---- sólido extrudado (só 3D): figura convexa na base, extrudada na altura, com escala no topo (1 prisma/cilindro, 0 pirâmide/cone) ---- */
  /** envoltória convexa (sentido anti-horário) de pontos [x, y] */
  function envoltoria(P) {
    const S = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), vira = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
    const meia = L => { const H = []; L.forEach(p => { while (H.length > 1 && vira(H[H.length - 2], H[H.length - 1], p) <= 1e-9) H.pop(); H.push(p); }); H.pop(); return H; };
    return meia(S).concat(meia(S.slice().reverse()));
  }
  const pontosDe = txt => String(txt || '').split(';').map(s => s.trim().split(/[\s,]+/).map(Number)).filter(q => q.length >= 2 && q.every(isFinite)).map(q => [q[0], q[1]]);
  /** vértices (no sistema do corpo, centro no meio da altura) e faces com a normal para fora; `concava` = pontos digitados que a envoltória descartou */
  function solidoLocal(o) {
    let B = pontosDe(o.pts), concava = false;
    if (B.length >= 3) { const H = envoltoria(B); concava = H.length >= 3 && H.length < B.length; B = H; }
    if (B.length < 3) { const n = Math.max(3, Math.min(24, Math.round(+o.n || 6))), R = Math.max(0.05, +o.rp || 0.4); B = Array.from({ length: n }, (_, i) => [R * Math.cos(2 * Math.PI * i / n), R * Math.sin(2 * Math.PI * i / n)]); }
    if (B.length > 24) B = B.filter((_, i) => i % Math.ceil(B.length / 24) === 0);          // muitos vértices deixam a colisão lenta
    let A = 0, cx = 0, cy = 0; B.forEach((p, i) => { const q = B[(i + 1) % B.length], k = p[0] * q[1] - q[0] * p[1]; A += k; cx += (p[0] + q[0]) * k; cy += (p[1] + q[1]) * k; }); cx /= 3 * A; cy /= 3 * A;
    B = B.map(p => [p[0] - cx, p[1] - cy]);
    const N = B.length, h = Math.max(0.05, +o.h || 0.5), s = Math.max(0, Math.min(3, o.topo === undefined || o.topo === '' ? 1 : +o.topo));
    const V = B.map(p => [r3(p[0]), r3(p[1]), r3(-h / 2)]), F = [B.map((_, i) => N - 1 - i)];          // base (normal para baixo)
    if (s > 1e-3) { B.forEach(p => V.push([r3(p[0] * s), r3(p[1] * s), r3(h / 2)])); F.push(B.map((_, i) => N + i)); for (let i = 0; i < N; i++) F.push([i, (i + 1) % N, N + (i + 1) % N, N + i]); }
    else { V.push([0, 0, r3(h / 2)]); for (let i = 0; i < N; i++) F.push([i, (i + 1) % N, N]); }
    return { V, F, h, vertical: Math.abs(s - 1) < 1e-3, raio: Math.max(...V.map(v => Math.hypot(v[0], v[1]))), concava };
  }
  /** vértices no mundo e normal de cada face */
  function solidoMundo(o, p) {
    const L = solidoLocal(o), a = (o.ang || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), [x, y, z] = p || [o.x, o.y, o.z];
    const V = L.V.map(v => [x + v[0] * c - v[1] * s, y + v[0] * s + v[1] * c, z + v[2]]);
    const faces = L.F.map(idx => { const [a0, a1, a2] = idx.map(i => V[i]), u = [a1[0] - a0[0], a1[1] - a0[1], a1[2] - a0[2]], w = [a2[0] - a0[0], a2[1] - a0[1], a2[2] - a0[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], m = Math.hypot(...n) || 1; return { idx, n: n.map(k => k / m) }; });
    return Object.assign(L, { V, faces });
  }
  const eSolido = o => o.forma === 'solido' && E.dim === 3;
  /** metade da maior medida do corpo 3D (para escolher com o mouse e pôr o nome acima) */
  const meiaMedida = o => (eSolido(o) ? Math.max(solidoLocal(o).raio, (+o.h || 0.5) / 2) : Math.max(o.w, o.d || o.w, o.h) / 2);

  function campo(tipo, x, y, z) {
    const antigo = E.objs.find(o => o.tipo === tipo); if (antigo) { antigo.x = r3(x); antigo.y = r3(y); antigo.z = r3(z || 0); return antigo; }
    const base = { id: uid(), tipo, nome: TIPOS_CAMPO[tipo].replace(/^\S+\s/, ''), x: r3(x), y: r3(y), z: r3(z || 0) };
    const o = Object.assign(base, tipo === 'gravidade' ? { g: 9.8, az: dim === 2 ? -90 : 0, el: dim === 2 ? 0 : -90 } : tipo === 'ar' ? { b: 0.05 } : tipo === 'chao' ? { y0: 0, e: 0.7, mu: 0.3 } : tipo === 'campob' ? { bx: 0, by: 0, bz: 1.5 } : { ex: 0, ey: 0, ez: 0, ke: 50 });
    E.objs.push(o); return o;
  }
  const CAMPOS = {          // valores numéricos que podem virar controle: [chave, rótulo, min, max]
    massa: [['m', 'massa (kg)', 0.1, 10], ['q', 'carga (C)', -5, 5], ['fx', 'força x (N)', -30, 30], ['fy', 'força y (N)', -30, 30], ['fz', 'força z (N)', -30, 30], ['w0', 'rotação inicial ω (rad/s)', -10, 10]],
    lig: [['k', 'constante k (N/m)', 1, 800], ['l0', 'comprimento (m)', 0.1, 4], ['c', 'amortecimento', 0, 3]],
    gravidade: [['g', 'intensidade (m/s²)', 0, 30], ['az', 'direção: ângulo (°)', -180, 180], ['el', 'direção: elevação (°)', -90, 90]],
    ar: [['b', 'resistência do ar', 0, 2]],
    chao: [['y0', 'altura do chão (m)', -2, 3], ['e', 'elasticidade', 0, 1], ['mu', 'atrito', 0, 1]],
    campoe: [['ex', 'campo E x', -30, 30], ['ey', 'campo E y', -30, 30], ['ez', 'campo E z', -30, 30], ['ke', 'constante de Coulomb', 0, 300]],
    campob: [['bx', 'campo B x', -5, 5], ['by', 'campo B y', -5, 5], ['bz', 'campo B z (para dentro da tela)', -5, 5]],
    obst: [['e', 'elasticidade', 0, 1], ['mu', 'atrito', 0, 1]]
  };
  const famDe = o => o.tipo;
  const camposDe = o => (o.tipo === 'opt' ? T.wopt.CAMPOS[o.k] : CAMPOS[o.tipo]) || [];
  function obstaculo(x, y, pts) { const n = nDe('obst') + 1; const o = { id: uid(), tipo: 'obst', nome: 'Obstáculo ' + n, pts: pts || [[r3(x), r3(y)]], fechado: false, e: 0.5, mu: 0.3 }; E.objs.push(o); return o; }
  const garanteGravidade = () => { if (!E.objs.some(o => o.tipo === 'gravidade')) campo('gravidade', -4.2, 5, 0); };

  /* ---------------------------------------------------------------- montagens prontas */
  function montagem(id, x, y) {
    registra(); const z = dim === 3 ? y : 0, Y = dim === 3 ? 0 : y, Z = dim === 3 ? y : 0; void z;
    const P = (px, py) => dim === 3 ? [x + px, 0, y + py] : [x + px, y + py, 0];
    const mk = (px, py, op) => { const p = P(px, py); return massa(p[0], p[1], p[2], op); };
    if (id === 'pendulo') { garanteGravidade(); const f = mk(0, 0, { fixa: true }), m = mk(1.5, -1.0); ligacao('haste', f.id, m.id); }
    else if (id === 'duplo') { garanteGravidade(); const f = mk(0, 0, { fixa: true }), a = mk(1.3, -0.5), b = mk(2.4, -1.4); a.rastro = false; ligacao('haste', f.id, a.id); ligacao('haste', a.id, b.id); b.cor = '#c62828'; }
    else if (id === 'ondas') { const N = 12, dx = 0.5, f1 = mk(-N * dx / 2 - dx, 0, { fixa: true }), f2 = mk(N * dx / 2 + dx, 0, { fixa: true }); let ant = f1; for (let i = 0; i < N; i++) { const px = -N * dx / 2 + i * dx, a = mk(px, 0.7 * Math.exp(-((px) ** 2) / 0.5), { r: 0.1, rastro: false, m: 0.2, cor: '#1565c0' }); const l = ligacao('mola', ant.id, a.id); l.k = 160; l.c = 0.05; l.l0 = dx; ant = a; } const l = ligacao('mola', ant.id, f2.id); l.k = 160; l.c = 0.05; l.l0 = dx; }
    else if (id === 'cadeia') { garanteGravidade(); const f = mk(-2, 0, { fixa: true }); let ant = f; [[-0.7, -0.6], [0.6, -0.7], [1.9, -0.5]].forEach(([px, py]) => { const a = mk(px, py); const l = ligacao('mola', ant.id, a.id); l.k = 30; ant = a; }); }
    if (id === 'incl' && dim === 2) { garanteGravidade(); const o = obstaculo(0, 0, [[r3(x - 1.6), r3(y + 0.9)], [r3(x + 2.0), r3(y - 0.9)]]); o.mu = 0.25; o.e = 0.2; const bx = x - 0.4, by = y + 0.9 - 0.5 * (bx - (x - 1.6)) / 1 * 0.5 + 0.0; void by; apoiaNaRampa(massa(x - 0.5, y + 0.43 + 0.22, 0, { forma: 'bloco', w: 0.6, h: 0.4, m: 2 })); sel = o.id; }
    sel = null; void Y; void Z; tudo(); mudou();
  }

  /* ---------------------------------------------------------------- montadores: circuitos CC e treliças como peças da Cena 2D */
  const MONT = /^(c[RVIWG]|t[NBC]|tA[12])$/, MONT_TIPOS = new Set(['cc', 'ct', 'tn', 'tb', 'ta', 'tc']);
  const temMont = () => E.objs.some(o => MONT_TIPOS.has(o.tipo));
  const gridCc = (i, j) => [i - 5.5, 6 - j];          // ponto (coluna i 0…11, linha j 0…6) da grade do circuito -> mundo
  const snapCc = g => [Math.max(0, Math.min(11, Math.round(g[0] + 5.5))), Math.max(0, Math.min(6, Math.round(6 - g[1])))];
  const UN_CC = { R: 'Ω', V: 'V', I: 'A' }, VAL_CC = { R: 100, V: 12, I: 0.1 }, NOME_CC = { R: 'Resistor', V: 'Fonte de tensão', I: 'Fonte de corrente', W: 'Fio' };
  let pendM = null, PG = null;
  fetch('/api/wg/pg/modelos').then(r => r.json()).then(l => { PG = {}; l.forEach(m => { PG[m.id] = m.codigo; }); }).catch(() => { PG = null; });
  const novoMont = o => { o.id = uid(); E.objs.push(o); sel = o.id; return o; };
  const noMaisPerto = p => { let m = null, d0 = 18; E.objs.filter(o => o.tipo === 'tn').forEach(o => { const s = tela(o.x, o.y, 0), d = Math.hypot(p[0] - s[0], p[1] - s[1]); if (d < d0) { d0 = d; m = o; } }); return m; };
  function montador(p) {
    const g = mundo(p[0], p[1], 0); if (!g) return;
    if (/^c[RVIW]$/.test(ferr)) {          // dois cliques: ponto inicial e final (na grade de 12 x 7)
      const pt = snapCc(g); if (!pendM) { pendM = pt; desenha(); return; }
      if (pt[0] === pendM[0] && pt[1] === pendM[1]) { pendM = null; desenha(); return; }
      registra(); const tp = ferr[1]; novoMont({ tipo: 'cc', t: tp, a: pendM, b: pt, valor: VAL_CC[tp], nome: NOME_CC[tp] + ' ' + (E.objs.filter(x => x.tipo === 'cc' && x.t === tp).length + 1) }); pendM = null;
    } else if (ferr === 'cG') { registra(); novoMont({ tipo: 'ct', p: snapCc(g), nome: 'Terra' }); }
    else if (ferr === 'tN') { const x = Math.round(g[0] * 2) / 2, y = Math.max(0, Math.round(g[1] * 2) / 2); if (E.objs.some(o => o.tipo === 'tn' && o.x === x && o.y === y)) return; registra(); novoMont({ tipo: 'tn', x, y, nome: 'Nó ' + (E.objs.filter(o => o.tipo === 'tn').length + 1) }); }
    else {
      const no = noMaisPerto(p); if (!no) { T.aviso('Clique sobre um nó (a ferramenta Nó cria os nós).', 2500); return; }
      if (ferr === 'tB') {
        if (!pendM) { pendM = no.id; desenha(); return; }
        if (pendM === no.id) { pendM = null; desenha(); return; }
        if (!E.objs.some(o => o.tipo === 'tb' && ((o.a === pendM && o.b === no.id) || (o.b === pendM && o.a === no.id)))) { registra(); novoMont({ tipo: 'tb', a: pendM, b: no.id, nome: 'Barra ' + (E.objs.filter(o => o.tipo === 'tb').length + 1) }); }
        pendM = null;
      } else if (ferr === 'tA1' || ferr === 'tA2') { registra(); E.objs = E.objs.filter(o => !(o.tipo === 'ta' && o.no === no.id)); novoMont({ tipo: 'ta', no: no.id, modo: ferr === 'tA1' ? 'fixo' : 'movel', nome: 'Apoio ' + (ferr === 'tA1' ? 'fixo' : 'móvel') }); }
      else if (ferr === 'tC') { registra(); E.objs = E.objs.filter(o => !(o.tipo === 'tc' && o.no === no.id)); novoMont({ tipo: 'tc', no: no.id, fx: 0, fy: -1, nome: 'Carga' }); }
    }
    tudo(); mudou();
  }
  /** acha uma peça de montador sob o ponto p (tela) */
  function achaMont(p) {
    let m = null, d0 = 10;
    const dSeg = (a, b) => { const L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, tt = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)); return Math.hypot(p[0] - a[0] - tt * (b[0] - a[0]), p[1] - a[1] - tt * (b[1] - a[1])); };
    E.objs.forEach(o => {
      let d = 1e9;
      if (o.tipo === 'cc') { const a = gridCc(...o.a), b = gridCc(...o.b); d = dSeg(tela(a[0], a[1], 0), tela(b[0], b[1], 0)); }
      else if (o.tipo === 'ct') { const q = gridCc(...o.p), s = tela(q[0], q[1], 0); d = Math.hypot(p[0] - s[0], p[1] - s[1] - 8); }
      else if (o.tipo === 'tn') { const s = tela(o.x, o.y, 0); d = Math.hypot(p[0] - s[0], p[1] - s[1]) - 2; }
      else if (o.tipo === 'tb') { const A = obj(o.a), B = obj(o.b); if (A && B) d = dSeg(tela(A.x, A.y, 0), tela(B.x, B.y, 0)); }
      else if (o.tipo === 'ta') { const A = obj(o.no); if (A) { const s = tela(A.x, A.y, 0); d = Math.hypot(p[0] - s[0], p[1] - s[1] - 16); } }
      else if (o.tipo === 'tc') { const A = obj(o.no); if (A) d = dSeg(tela(A.x, A.y, 0), tela(A.x + o.fx * 0.8, A.y + o.fy * 0.8, 0)); }
      if (d < d0) { d0 = d; m = o.id; }
    });
    return m;
  }
  function montadorDesenha() {
    const temCc = E.objs.some(o => o.tipo === 'cc' || o.tipo === 'ct'), ativoCc = /^c[RVIWG]$/.test(ferr), cor = o => (o.id === sel ? '#ff8a00' : '#222');
    if (temCc || ativoCc) { ctx.fillStyle = '#0003'; for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) { const q = gridCc(i, j), s = tela(q[0], q[1], 0); ctx.beginPath(); ctx.arc(s[0], s[1], 2, 0, 7); ctx.fill(); } }
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    E.objs.forEach(o => {
      ctx.strokeStyle = ctx.fillStyle = cor(o); ctx.lineWidth = o.id === sel ? 3 : 2;
      if (o.tipo === 'cc') {
        const a = gridCc(...o.a), b = gridCc(...o.b), A = tela(a[0], a[1], 0), B = tela(b[0], b[1], 0), L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / L, uy = (B[1] - A[1]) / L, nx = -uy, ny = ux, at = f => [A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f];
        ctx.beginPath(); ctx.moveTo(...A);
        if (o.t === 'W') ctx.lineTo(...B);
        else if (o.t === 'R') { const p0 = at(0.2), p1 = at(0.8); ctx.lineTo(...p0); for (let i = 1; i <= 6; i++) { const f = 0.2 + 0.6 * i / 7, q = at(f), s = i % 2 ? 1 : -1; ctx.lineTo(q[0] + nx * 8 * s, q[1] + ny * 8 * s); } ctx.lineTo(...p1); ctx.lineTo(...B); }
        else if (o.t === 'V') { const m = at(0.5), d = 4; ctx.lineTo(...at(0.5 - d / L)); ctx.moveTo(...at(0.5 + d / L)); ctx.lineTo(...B); ctx.moveTo(m[0] - ux * d + nx * 13, m[1] - uy * d + ny * 13); ctx.lineTo(m[0] - ux * d - nx * 13, m[1] - uy * d - ny * 13); ctx.moveTo(m[0] + ux * d + nx * 7, m[1] + uy * d + ny * 7); ctx.lineTo(m[0] + ux * d - nx * 7, m[1] + uy * d - ny * 7); }
        else if (o.t === 'I') { const m = at(0.5); ctx.lineTo(m[0] - ux * 13, m[1] - uy * 13); ctx.moveTo(m[0] + ux * 13, m[1] + uy * 13); ctx.lineTo(...B); ctx.moveTo(m[0] + ux * 13, m[1] + uy * 13); ctx.arc(m[0], m[1], 13, Math.atan2(uy, ux), Math.atan2(uy, ux) + 6.2832); ctx.moveTo(m[0] - ux * 7, m[1] - uy * 7); ctx.lineTo(m[0] + ux * 7, m[1] + uy * 7); ctx.lineTo(m[0] + ux * 2 + nx * 4, m[1] + uy * 2 + ny * 4); ctx.moveTo(m[0] + ux * 7, m[1] + uy * 7); ctx.lineTo(m[0] + ux * 2 - nx * 4, m[1] + uy * 2 - ny * 4); }
        ctx.stroke(); ctx.font = '600 12px "Segoe UI", sans-serif'; ctx.textAlign = 'center';
        if (o.t !== 'W') { const m = at(0.5); ctx.fillText(o.valor + ' ' + UN_CC[o.t], m[0] + nx * 22, m[1] + ny * 22 + 4); }
        ctx.textAlign = 'left';
      } else if (o.tipo === 'ct') { const q = gridCc(...o.p), s = tela(q[0], q[1], 0); ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[0], s[1] + 8); ctx.moveTo(s[0] - 11, s[1] + 8); ctx.lineTo(s[0] + 11, s[1] + 8); ctx.moveTo(s[0] - 7, s[1] + 12); ctx.lineTo(s[0] + 7, s[1] + 12); ctx.moveTo(s[0] - 3, s[1] + 16); ctx.lineTo(s[0] + 3, s[1] + 16); ctx.stroke(); }
      else if (o.tipo === 'tb') { const A = obj(o.a), B = obj(o.b); if (A && B) { const a = tela(A.x, A.y, 0), b = tela(B.x, B.y, 0); ctx.lineWidth = o.id === sel ? 5 : 3.4; ctx.strokeStyle = o.id === sel ? '#ff8a00' : '#5a6270'; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } }
      else if (o.tipo === 'ta') { const A = obj(o.no); if (A) { const s = tela(A.x, A.y, 0); ctx.fillStyle = o.id === sel ? '#ffe0b2' : '#fff'; ctx.beginPath(); ctx.moveTo(s[0], s[1]); ctx.lineTo(s[0] - 11, s[1] + 18); ctx.lineTo(s[0] + 11, s[1] + 18); ctx.closePath(); ctx.fill(); ctx.stroke(); if (o.modo === 'movel') { ctx.beginPath(); ctx.arc(s[0] - 5, s[1] + 22, 3, 0, 7); ctx.arc(s[0] + 5, s[1] + 22, 3, 0, 7); ctx.stroke(); } else { ctx.beginPath(); ctx.moveTo(s[0] - 14, s[1] + 18); ctx.lineTo(s[0] + 14, s[1] + 18); ctx.stroke(); } } }
      else if (o.tipo === 'tc') { const A = obj(o.no); if (A) { const a = tela(A.x, A.y, 0), b = tela(A.x + o.fx * 0.8, A.y + o.fy * 0.8, 0), ang = Math.atan2(b[1] - a[1], b[0] - a[0]); ctx.strokeStyle = ctx.fillStyle = o.id === sel ? '#ff8a00' : '#c62828'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.beginPath(); ctx.moveTo(...b); ctx.lineTo(b[0] - 10 * Math.cos(ang - 0.4), b[1] - 10 * Math.sin(ang - 0.4)); ctx.lineTo(b[0] - 10 * Math.cos(ang + 0.4), b[1] - 10 * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill(); } }
    });
    E.objs.filter(o => o.tipo === 'tn').forEach(o => { const s = tela(o.x, o.y, 0); ctx.fillStyle = o.id === sel ? '#ff8a00' : '#1565c0'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(s[0], s[1], 6.5, 0, 7); ctx.fill(); ctx.stroke(); });
    if (pendM) { let s = null; if (Array.isArray(pendM)) { const q = gridCc(...pendM); s = tela(q[0], q[1], 0); } else { const A = obj(pendM); if (A) s = tela(A.x, A.y, 0); } if (s) { ctx.strokeStyle = '#ff8a00'; ctx.lineWidth = 2; ctx.setLineDash([4, 3]); ctx.beginPath(); ctx.arc(s[0], s[1], 11, 0, 7); ctx.stroke(); ctx.setLineDash([]); } }
    ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
  }
  /** propriedades de uma peça de montador */
  function propsMont(o, el) {
    const campoM = (k, rot, v) => `<label class="de-l"><span>${rot}</span><input class="campo" type="number" step="any" data-pk="${k}" value="${v}" style="width:90px"></label>`;
    el.innerHTML = `<div class="de-tit">${esc(o.nome || o.tipo)}</div>` + (o.tipo === 'cc' && o.t !== 'W' ? campoM('valor', 'Valor (' + UN_CC[o.t] + ')', o.valor) : '') + (o.tipo === 'tc' ? campoM('fx', 'força x (× carga)', o.fx) + campoM('fy', 'força y (× carga)', o.fy) : '')
      + '<div class="muted small" style="padding:4px 10px">' + (o.tipo === 'cc' || o.tipo === 'ct' ? 'Circuito CC: precisa de um terra. ▶ Executar abre o montador com este desenho.' : 'Treliça: ▶ Executar resolve as forças nas barras (tração/compressão) e mostra a deformação.') + '</div><div class="de-ac"><button type="button" class="btn sm" data-sc="del">Excluir</button></div>';
  }
  /** programa pygame do circuito ou da treliça desenhada (o modelo "montador" com os dados desta cena) */
  function geraMontador() {
    const cc = E.objs.filter(o => o.tipo === 'cc'), ct = E.objs.filter(o => o.tipo === 'ct'), tn = E.objs.filter(o => o.tipo === 'tn');
    if (!PG || (!cc.length && !ct.length && !tn.length)) return null;
    const re = /def padrao\(\):[\s\S]*?\n\n\npadrao\(\)/, fmt = v => String(Math.round(v * 1000) / 1000);
    if (cc.length || ct.length) {
      const L = cc.map(o => 'dict(tipo="' + o.t + '", a=(' + o.a[0] + ', ' + o.a[1] + '), b=(' + o.b[0] + ', ' + o.b[1] + ')' + (o.t === 'W' ? '' : ', valor=' + (Number.isInteger(+o.valor) ? o.valor + '.0' : o.valor)) + ')');
      const nova = 'def padrao():\n    global comps, terras\n    comps = [' + L.join(',\n             ') + ']\n    terras = ' + (ct.length ? '{' + ct.map(o => '(' + o.p[0] + ', ' + o.p[1] + ')').join(', ') + '}' : 'set()') + '\n\n\npadrao()';
      return PG['circuito-cc'] ? PG['circuito-cc'].replace(re, () => nova) : null;
    }
    const minx = Math.min(...tn.map(o => o.x)), idx = new Map(tn.map((o, i) => [o.id, i]));
    const nos = '[' + tn.map(o => '(' + fmt(o.x - minx) + ', ' + fmt(o.y) + ')').join(', ') + ']', bs = '[' + E.objs.filter(o => o.tipo === 'tb' && idx.has(o.a) && idx.has(o.b)).map(o => '(' + idx.get(o.a) + ', ' + idx.get(o.b) + ')').join(', ') + ']';
    const ap = '{' + E.objs.filter(o => o.tipo === 'ta' && idx.has(o.no)).map(o => idx.get(o.no) + ': "' + o.modo + '"').join(', ') + '}', cg = '{' + E.objs.filter(o => o.tipo === 'tc' && idx.has(o.no)).map(o => idx.get(o.no) + ': (' + fmt(o.fx) + ', ' + fmt(o.fy) + ')').join(', ') + '}';
    const nova = 'def padrao():\n    global nos, barras, apoios, cargas\n    nos = ' + nos + '\n    barras = ' + bs + '\n    apoios = ' + ap + '\n    cargas = ' + cg + '\n\n\npadrao()';
    return PG['trelica-montador'] ? PG['trelica-montador'].replace(re, () => nova) : null;
  }

  /* ---------------------------------------------------------------- vista: mundo → tela */
  const S2 = () => 80 * E.vista.zoom;
  function camera() {
    const az = E.vista.az * Math.PI / 180, el = E.vista.el * Math.PI / 180, ce = Math.cos(el), se = Math.sin(el);
    return { dir: [Math.cos(az) * ce, Math.sin(az) * ce, se], rt: [-Math.sin(az), Math.cos(az), 0], up: [-Math.cos(az) * se, -Math.sin(az) * se, ce] };
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function tela(x, y, z) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (E.dim === 2) return [w * 0.5 + x * S2() + (E.vista.px || 0), h - 60 - y * S2() + (E.vista.py || 0), 0];
    const C = camera(), p = [x, y, z], s = S2() * 0.8; return [w / 2 + dot(p, C.rt) * s, h * 0.6 - dot(p, C.up) * s, dot(p, C.dir)];
  }
  function mundo(px, py, plano) {
    const w = cv.clientWidth, h = cv.clientHeight;
    if (E.dim === 2) return [(px - w * 0.5 - (E.vista.px || 0)) / S2(), (h - 60 + (E.vista.py || 0) - py) / S2(), 0];
    const C = camera(), s = S2() * 0.8, X = (px - w / 2) / s, Y = -(py - h * 0.6) / s;
    if (Math.abs(C.dir[2]) < 0.05) return null; const t = ((plano || 0) - X * C.rt[2] - Y * C.up[2]) / C.dir[2];
    return [0, 1, 2].map(i => X * C.rt[i] + Y * C.up[i] + t * C.dir[i]);
  }
  const chaoObj = () => E.objs.find(o => o.tipo === 'chao');

  /* ---------------------------------------------------------------- desenho do editor */
  function desenha() {
    if (!E || !cv || !cv.clientWidth) return;
    const dpr = window.devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    const noite = E.dim === 2 && E.objs.some(o => o.tipo === 'opt'); cv.parentNode.classList.toggle('sc-optica', noite);          // cena com luz: fundo escuro próprio, sem o filtro do tema
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.fillStyle = noite ? '#0a0d18' : '#fbfbf8'; ctx.fillRect(0, 0, w, h);
    const ch = chaoObj();
    if (E.dim === 2) {
      ctx.strokeStyle = noite ? '#ffffff12' : '#0001'; for (let x = -10; x <= 10; x++) { const a = tela(x, 0, 0); ctx.beginPath(); ctx.moveTo(a[0], 0); ctx.lineTo(a[0], h); ctx.stroke(); } for (let y = -1; y <= 8; y++) { const a = tela(0, y, 0); ctx.beginPath(); ctx.moveTo(0, a[1]); ctx.lineTo(w, a[1]); ctx.stroke(); }
      if (ch) { const a = tela(0, ch.y0, 0); ctx.strokeStyle = '#777'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(0, a[1]); ctx.lineTo(w, a[1]); ctx.stroke(); ctx.fillStyle = '#0000000d'; ctx.fillRect(0, a[1], w, h - a[1]); ctx.strokeStyle = '#8a8a82'; ctx.lineWidth = 1.2; ctx.beginPath(); for (let hx = -12; hx < w + 12; hx += 14) { ctx.moveTo(hx + 10, a[1]); ctx.lineTo(hx, a[1] + 10); } ctx.stroke(); ctx.lineWidth = 2; }
    } else {
      ctx.strokeStyle = '#0001'; for (let i = -5; i <= 5; i++) { let a = tela(i, -5, ch ? ch.y0 : 0), b = tela(i, 5, ch ? ch.y0 : 0); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); a = tela(-5, i, ch ? ch.y0 : 0); b = tela(5, i, ch ? ch.y0 : 0); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); }
      [['x', [5.5, 0, 0], '#c62828'], ['y', [0, 5.5, 0], '#2e7d32'], ['z', [0, 0, 4.5], '#1565c0']].forEach(([n, p, c]) => { const a = tela(0, 0, 0), b = tela(...p); ctx.strokeStyle = ctx.fillStyle = c; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.font = '12px sans-serif'; ctx.fillText(n, b[0] + 4, b[1] - 4); });
    }
    ctx.lineWidth = 1.6; const itens = [];
    if (E.dim === 2) montadorDesenha();
    if (E.dim === 2) T.wopt.desenha(ctx, E, sel, tela, S2());
    if (E.dim === 2) E.objs.filter(o => o.tipo === 'obst').forEach(o => { itens.push({ prof: -2000, f: () => obstDesenha(o) }); });
    E.objs.filter(o => o.tipo === 'lig').forEach(o => { const A = obj(o.a), B = obj(o.b); if (!A || !B) return; const a = tela(...pontoLig(A, o.la)), b = tela(...pontoLig(B, o.lb)); itens.push({ prof: (a[2] + b[2]) / 2 - 1e3, f: () => ligDesenha(o, a, b) }); });
    if (E.dim === 3) E.objs.filter(o => o.tipo === 'massa' && !o.fixa).forEach(o => itens.push({ prof: -1900, f: () => sombra3(o) }));
    E.objs.filter(o => o.tipo === 'massa').forEach(o => { const p = tela(o.x, o.y, o.z), rr = Math.max(5, o.r * S2() * (E.dim === 3 ? 0.8 : 1)); itens.push({ prof: p[2], f: () => corpo(o, p, rr) }); });
    E.objs.filter(o => TIPOS_CAMPO[o.tipo] && o.tipo !== 'chao').forEach(o => { const p = tela(o.x, o.y, o.z); itens.push({ prof: 1e4, f: () => selo(o, p) }); });
    if (ch) { const p = E.dim === 2 ? [w - 52, tela(0, ch.y0, 0)[1] - 14] : tela(ch.x, ch.y, ch.z); selo(ch, p); }
    itens.sort((a, b) => a.prof - b.prof).forEach(i => i.f());
    T.wvet.desenha(ctx, E, sel, tela, S2() * (E.dim === 3 ? 0.8 : 1), pontoLig);
    barraVetores();
    if (desenhando && hover) { const o = obj(desenhando), q = o && o.pts[o.pts.length - 1]; if (q) { const a = tela(q[0], q[1], 0); ctx.strokeStyle = '#ff8a00'; ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(hover[0], hover[1]); ctx.stroke(); ctx.setLineDash([]); } }
    alcasDe(obj(sel)).forEach(a => { const s = tela(a.p[0], a.p[1], a.p[2] || 0); if (a.k === 'opt') { T.wopt.desenhaAlca(ctx, a, s, tela); return; } if (a.k === 'vet' || a.k === 'giro') { T.wvet.desenhaAlca(ctx, a, s); return; } ctx.lineWidth = 2; if (a.k === 'rot') { const b = tela(a.base[0], a.base[1], 0); ctx.strokeStyle = '#546e7a'; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(s[0], s[1]); ctx.stroke(); ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.arc(s[0], s[1], 7, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(s[0], s[1], 3.5, -2.6, 1.2); ctx.stroke(); return; } ctx.fillStyle = '#fff'; ctx.strokeStyle = '#ff8a00'; ctx.beginPath(); if (a.k === 'v') ctx.arc(s[0], s[1], 6, 0, 7); else ctx.rect(s[0] - 5, s[1] - 5, 10, 10); ctx.fill(); ctx.stroke(); });
    if (pend) { const A = obj(pend); if (A) { const a = tela(A.x, A.y, A.z); ctx.strokeStyle = '#ff8a00'; ctx.setLineDash([5, 4]); ctx.beginPath(); ctx.arc(a[0], a[1], 18, 0, 7); ctx.stroke(); ctx.setLineDash([]); } }
    ctx.fillStyle = noite ? '#8c9bb4' : '#667'; ctx.font = '12px sans-serif'; ctx.fillText(dica(), 10, h - 10);
  }
  function ligDesenha(o, a, b) {
    const ativo = o.id === sel; ctx.strokeStyle = ativo ? '#ff8a00' : '#5a6270';
    if (o.modo === 'haste') { ctx.lineWidth = ativo ? 5 : 4; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); return; }
    if (o.modo === 'corda') { ctx.lineWidth = ativo ? 2.6 : 1.4; ctx.setLineDash([6, 3]); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); ctx.setLineDash([]); return; }
    ctx.lineWidth = ativo ? 2.4 : 1.6; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, n = Math.max(4, Math.round(L / 14)), amp = 7;
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); for (let i = 1; i < n; i++) { const t = i / n, sg = i % 2 ? 1 : -1; ctx.lineTo(a[0] + (b[0] - a[0]) * t - uy * amp * sg, a[1] + (b[1] - a[1]) * t + ux * amp * sg); } ctx.lineTo(b[0], b[1]); ctx.stroke();
  }
  /* ---- 3D: esfera sombreada, bloco em perspectiva (faces iluminadas) e sombra projetada no chão ---- */
  const matiz = (hex, k) => { const n = parseInt(String(hex).slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.max(0, Math.min(255, Math.round(v * k)))); return 'rgb(' + c.join(',') + ')'; };
  const clareia = (hex, f) => { const n = parseInt(String(hex).slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => Math.round(v + (255 - v) * f)); return 'rgb(' + c.join(',') + ')'; };
  const rotXY = (o, lx, ly) => { const a = (o.ang || 0) * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [o.x + lx * c - ly * s, o.y + lx * s + ly * c]; };
  function sombra3(o) {
    const ch = chaoObj(), z0 = ch ? ch.y0 : 0, alt = Math.max(0, o.z - (o.forma === 'bloco' || eSolido(o) ? o.h / 2 : o.r) - z0), dx = 0.3 * alt, dy = 0.18 * alt, hx = o.w / 2, hy = (o.d || o.w) / 2;
    const base = eSolido(o) ? envoltoria(solidoMundo(o).V.map(v => [v[0], v[1]])) : o.forma === 'bloco' ? [[-hx, -hy], [hx, -hy], [hx, hy], [-hx, hy]].map(([lx, ly]) => rotXY(o, lx, ly)) : Array.from({ length: 24 }, (_, k) => [o.x + o.r * Math.cos(k * Math.PI / 12), o.y + o.r * Math.sin(k * Math.PI / 12)]);
    ctx.fillStyle = 'rgba(0,0,0,' + Math.max(0.07, 0.22 - alt * 0.03) + ')'; ctx.beginPath();
    base.forEach(([x, y], i) => { const q = tela(x + dx, y + dy, z0); if (i) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); }); ctx.closePath(); ctx.fill();
  }
  function esfera3(o, p, rr) {
    const g = ctx.createRadialGradient(p[0] - rr * 0.35, p[1] - rr * 0.4, rr * 0.08, p[0], p[1], rr);
    g.addColorStop(0, clareia(o.cor, 0.7)); g.addColorStop(0.5, o.cor); g.addColorStop(1, matiz(o.cor, 0.6));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p[0], p[1], rr, 0, 7); ctx.fill(); ctx.stroke();
  }
  const FACES3 = [[[0, 1, 3, 2], [0, 0, -1]], [[4, 5, 7, 6], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[0, 2, 6, 4], [-1, 0, 0]], [[1, 3, 7, 5], [1, 0, 0]]];
  function caixa3(o) {
    const hx = o.w / 2, hy = (o.d || o.w) / 2, hz = o.h / 2, a = (o.ang || 0) * Math.PI / 180, ca = Math.cos(a), sa = Math.sin(a), C = camera(), V = [];
    for (const sz of [-1, 1]) for (const sy of [-1, 1]) for (const sx of [-1, 1]) { const q = rotXY(o, sx * hx, sy * hy); V.push(tela(q[0], q[1], o.z + sz * hz)); }
    const vis = [];
    FACES3.forEach(([idx, n]) => { const nw = [n[0] * ca - n[1] * sa, n[0] * sa + n[1] * ca, n[2]]; if (dot(nw, C.dir) <= 0) return; vis.push([idx.reduce((s, k) => s + V[k][2], 0), idx, 0.55 + 0.45 * Math.max(0, nw[0] * -0.35 + nw[1] * -0.45 + nw[2] * 0.82)]); });
    ctx.lineJoin = 'round';
    vis.sort((x, y) => x[0] - y[0]).forEach(([, idx, k]) => { ctx.fillStyle = matiz(o.cor, k); ctx.beginPath(); idx.forEach((i, j) => { if (j) ctx.lineTo(V[i][0], V[i][1]); else ctx.moveTo(V[i][0], V[i][1]); }); ctx.closePath(); ctx.fill(); ctx.stroke(); });
  }
  function solido3(o) {
    const S = solidoMundo(o), C = camera(), Q = S.V.map(v => tela(v[0], v[1], v[2]));
    ctx.lineJoin = 'round';
    S.faces.filter(f => dot(f.n, C.dir) > 0).map(f => ({ f, d: f.idx.reduce((s, k) => s + Q[k][2], 0) / f.idx.length })).sort((a, b) => a.d - b.d).forEach(({ f }) => {
      ctx.fillStyle = matiz(o.cor, 0.55 + 0.45 * Math.max(0, f.n[0] * -0.35 + f.n[1] * -0.45 + f.n[2] * 0.82));
      ctx.beginPath(); f.idx.forEach((i, j) => { if (j) ctx.lineTo(Q[i][0], Q[i][1]); else ctx.moveTo(Q[i][0], Q[i][1]); }); ctx.closePath(); ctx.fill(); ctx.stroke();
    });
  }
  function corpo(o, p, rr) {
    const ativo = o.id === sel; ctx.fillStyle = o.cor; ctx.strokeStyle = ativo ? '#ff8a00' : '#222'; ctx.lineWidth = ativo ? 3 : 1.4;
    if (o.fixa) { ctx.beginPath(); ctx.moveTo(p[0] - rr, p[1] + rr); ctx.lineTo(p[0] + rr, p[1] + rr); ctx.lineTo(p[0], p[1] - rr); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else if (eSolido(o)) solido3(o);
    else if (o.forma === 'bloco' && E.dim === 3) caixa3(o);
    else if (o.forma === 'bloco') { const bw = E.dim === 2 ? o.w * S2() : rr * 2, bh = E.dim === 2 ? o.h * S2() : rr * 2; ctx.save(); ctx.translate(p[0], p[1]); if (E.dim === 2) ctx.rotate(-(o.ang || 0) * Math.PI / 180); ctx.fillRect(-bw / 2, -bh / 2, bw, bh); ctx.strokeRect(-bw / 2, -bh / 2, bw, bh); ctx.restore(); }
    else if (E.dim === 3) esfera3(o, p, rr);
    else { ctx.beginPath(); ctx.arc(p[0], p[1], rr, 0, 7); ctx.fill(); ctx.stroke(); }
    if (o.q) { ctx.fillStyle = '#fff'; ctx.font = 'bold ' + Math.round(rr * 1.3) + 'px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(o.q > 0 ? '+' : '−', p[0], p[1] + 1); ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; }
    const ex = (o.forma === 'bloco' && E.dim === 2) ? Math.hypot(o.w, o.h) / 2 * S2() : (o.forma === 'bloco' && E.dim === 3 && !o.fixa) ? Math.max(rr, Math.hypot(o.w, o.d || o.w, o.h) / 2 * S2() * 0.8 * 0.75) : (eSolido(o) && !o.fixa) ? Math.max(rr, meiaMedida(o) * S2() * 0.8) : rr; ctx.font = '600 12px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineJoin = 'round'; ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(251,251,248,0.95)'; ctx.strokeText(o.nome, p[0], p[1] - ex - 8); ctx.fillStyle = '#2b2f36'; ctx.fillText(o.nome, p[0], p[1] - ex - 8); ctx.textAlign = 'left';
  }
  /** selo de um campo/força: ícone arrastável na tela (a configuração aparece na lateral ao clicar) */
  function selo(o, p) {
    const ativo = o.id === sel, W = 58, H = 44, x0 = p[0] - W / 2, y0 = p[1] - H / 2, cy = p[1] - 8;
    ctx.fillStyle = ativo ? '#fff3e0' : '#ffffffee'; ctx.strokeStyle = ativo ? '#ff8a00' : '#8a93a5'; ctx.lineWidth = ativo ? 2.4 : 1.2;
    ctx.beginPath(); ctx.roundRect ? ctx.roundRect(x0, y0, W, H, 9) : ctx.rect(x0, y0, W, H); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#222'; ctx.strokeStyle = '#222'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; let legenda = '';
    if (o.tipo === 'gravidade') {
      const a = (o.az || 0) * Math.PI / 180, e = (o.el || 0) * Math.PI / 180, dx = Math.cos(e) * Math.cos(a), dy = Math.cos(e) * Math.sin(a), dz = Math.sin(e), C = E.dim === 3 ? camera() : null, sx = E.dim === 2 ? dx : dot([dx, dy, dz], C.rt), sy = E.dim === 2 ? dy : dot([dx, dy, dz], C.up);
      let vx = sx, vy = -sy; const n = Math.hypot(vx, vy) || 1; vx /= n; vy /= n; const L = 11, tx = p[0] + vx * L, ty = cy + vy * L, bx = p[0] - vx * L, by = cy - vy * L;
      ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(tx, ty); ctx.stroke();
      for (const s of [-1, 1]) { const ang = Math.atan2(vy, vx) + Math.PI + s * 0.5; ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx + Math.cos(ang) * 6, ty + Math.sin(ang) * 6); ctx.stroke(); }
      legenda = 'g = ' + r3(o.g);
    } else {
      ctx.font = '19px "Segoe UI Symbol", "Segoe UI", sans-serif'; ctx.fillText(TIPOS_CAMPO[o.tipo].split(' ')[0], p[0], cy);
      legenda = o.tipo === 'ar' ? 'b = ' + r3(o.b) : o.tipo === 'chao' ? 'μ = ' + r3(o.mu) : o.tipo === 'campob' ? 'B' : 'E';
    }
    ctx.font = '600 11px "Segoe UI", system-ui, sans-serif'; ctx.fillText(legenda, p[0], p[1] + 14);
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.lineCap = 'butt';
  }
  /** obstáculo: polilinha com hachura de um lado (o lado de baixo) */
  function obstDesenha(o) {
    const ativo = o.id === sel, P = o.pts.map(q => tela(q[0], q[1], 0)), N = o.fechado ? P.concat([P[0]]) : P; if (N.length < 2) return;
    ctx.strokeStyle = ativo ? '#ff8a00' : '#444'; ctx.lineWidth = ativo ? 4 : 3; ctx.lineJoin = 'round'; ctx.beginPath(); N.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.stroke();
    ctx.strokeStyle = '#8a8a82'; ctx.lineWidth = 1.2; ctx.beginPath();
    for (let i = 0; i < N.length - 1; i++) { const a = N[i], b = N[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L; let nx = -uy, ny = ux; if (ny < 0) { nx = -nx; ny = -ny; } const n = Math.max(1, Math.floor(L / 12)); for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f; ctx.moveTo(x, y); ctx.lineTo(x + nx * 8 - ux * 6, y + ny * 8 - uy * 6); } }
    ctx.stroke();
  }
  /** alças visuais do objeto selecionado (2D): raio, largura/altura de blocos e vértices de obstáculos */
  function alcasDe(o) {
    if (!o) return [];
    const doVetor = o.tipo === 'massa' ? T.wvet.alcas(E, o, S2() * (E.dim === 3 ? 0.8 : 1)) : [];
    return alcasForma(o).concat(doVetor, E.dim === 2 ? T.wopt.alcas(o) : []);
  }
  function alcasForma(o) {
    if (E.dim !== 2) return [];
    if (o.tipo === 'massa' && !o.fixa) { if (o.forma !== 'bloco') return [{ k: 'r', p: [o.x + o.r, o.y] }]; const ca = Math.cos((o.ang || 0) * Math.PI / 180), sa = Math.sin((o.ang || 0) * Math.PI / 180), W = (lx, ly) => [o.x + lx * ca - ly * sa, o.y + lx * sa + ly * ca]; return [{ k: 'w', p: W(o.w / 2, 0) }, { k: 'h', p: W(0, o.h / 2) }, { k: 'wh', p: W(o.w / 2, o.h / 2) }, { k: 'rot', p: W(0, o.h / 2 + 0.5), base: W(0, o.h / 2) }]; }
    if (o.tipo === 'obst') return o.pts.map((q, i) => ({ k: 'v', i, p: [q[0], q[1]] }));
    return [];
  }
  function achaAlca(pm) { const o = obj(sel); return alcasDe(o).reverse().find(a => { const s = tela(a.p[0], a.p[1], a.p[2] || 0); return Math.hypot(pm[0] - s[0], pm[1] - s[1]) <= 9; }) || null; }
  function aplicaAlca(a, o, g, shift) {
    if (a.k === 'opt') T.wopt.aplica(a, o, g, shift);
    else if (a.k === 'vet' || a.k === 'giro') T.wvet.aplica(E, a, o, g, shift, S2() * (E.dim === 3 ? 0.8 : 1));
    else if (a.k === 'r') o.r = Math.max(0.05, r3(Math.hypot(g[0] - o.x, g[1] - o.y)));
    else if (a.k === 'w' || a.k === 'h' || a.k === 'wh' || a.k === 'rot') {
      const an = (o.ang || 0) * Math.PI / 180, dx = g[0] - o.x, dy = g[1] - o.y, lx = dx * Math.cos(an) + dy * Math.sin(an), ly = -dx * Math.sin(an) + dy * Math.cos(an);
      if (a.k === 'rot') { let ang = Math.atan2(dy, dx) * 180 / Math.PI - 90; if (shift) ang = Math.round(ang / 15) * 15; o.ang = r3(((ang + 540) % 360) - 180); }
      else { if (a.k !== 'h') o.w = Math.max(0.1, r3(2 * Math.abs(lx))); if (a.k !== 'w') o.h = Math.max(0.1, r3(2 * Math.abs(ly))); }
    }
    else if (a.k === 'v') o.pts[a.i] = [r3(g[0]), r3(g[1])];
  }
  /** gira o bloco para ficar paralelo ao obstáculo mais próximo e o apoia em cima dele */
  function apoiaNaRampa(o) {
    let melhor = null, d0 = 1e9;
    E.objs.filter(x => x.tipo === 'obst').forEach(ob => { const N = ob.fechado ? ob.pts.concat([ob.pts[0]]) : ob.pts; for (let i = 0; i < N.length - 1; i++) { const a = N[i], b = N[i + 1], abx = b[0] - a[0], aby = b[1] - a[1], L2 = abx * abx + aby * aby || 1e-9, t = Math.max(0, Math.min(1, ((o.x - a[0]) * abx + (o.y - a[1]) * aby) / L2)), cx = a[0] + t * abx, cy = a[1] + t * aby, d = Math.hypot(o.x - cx, o.y - cy); if (d < d0) { d0 = d; melhor = { a, b, cx, cy }; } } });
    if (!melhor) return false;
    let ang = Math.atan2(melhor.b[1] - melhor.a[1], melhor.b[0] - melhor.a[0]); if (ang > Math.PI / 2) ang -= Math.PI; if (ang < -Math.PI / 2) ang += Math.PI;
    o.ang = r3(ang * 180 / Math.PI); o.x = r3(melhor.cx - Math.sin(ang) * o.h / 2); o.y = r3(melhor.cy + Math.cos(ang) * o.h / 2); return true;
  }
  function terminaObst(duplo) {
    const o = obj(desenhando); desenhando = null; ferr = 'sel'; ferrBtns();
    if (o) { if (duplo && o.pts.length > 1) { const a = o.pts[o.pts.length - 1], b = o.pts[o.pts.length - 2]; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.05) o.pts.pop(); } if (o.pts.length < 2) { E.objs = E.objs.filter(x => x.id !== o.id); sel = null; } }
    tudo(); mudou();
  }
  function insereVertice(o, p) {
    const g = mundo(p[0], p[1], 0); if (!g) return false; let melhor = -1, d0 = 1e9; const N = o.fechado ? o.pts.concat([o.pts[0]]) : o.pts;
    for (let i = 0; i < N.length - 1; i++) { const a = tela(N[i][0], N[i][1], 0), b = tela(N[i + 1][0], N[i + 1][1], 0), L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)), d = Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1])); if (d < d0) { d0 = d; melhor = i; } }
    if (melhor < 0) return false; o.pts.splice(melhor + 1, 0, [r3(g[0]), r3(g[1])]); return true;
  }
  const dica = () => ({
    girar: E.dim === 3 ? 'arraste para girar a vista · roda do mouse = zoom' : 'arraste para mover a vista · roda do mouse = zoom',
    obst: desenhando ? 'clique para continuar a linha · duplo clique, Enter ou Esc termina' : 'clique para começar a linha do obstáculo (polilinha)', rampa: 'clique para colocar uma rampa (depois arraste as pontas)', massa: 'clique no espaço para colocar uma massa', bloco: 'clique para colocar um bloco', solido: 'clique para colocar um sólido extrudado (prisma; a forma muda nas propriedades)', cargap: 'clique para colocar uma carga positiva', cargam: 'clique para colocar uma carga negativa', fixo: 'clique para colocar um ponto fixo', mola: pend ? 'agora clique na segunda massa' : 'clique na primeira massa', haste: pend ? 'agora clique na segunda massa' : 'clique na primeira massa', corda: pend ? 'agora clique na segunda massa' : 'clique na primeira massa' }[ferr] || (/^(gravidade|ar|chao|campoe|campob)$/.test(ferr) ? 'clique para colocar: ' + TIPOS_CAMPO[ferr] : /^m:/.test(ferr) ? 'clique onde quer montar (o ponto de fixação)' : 'clique/arraste uma peça · Delete apaga' + (E.dim === 3 ? ' · Shift = subir/descer · arraste o fundo para girar a câmera (roda = zoom)' : '')));
  const resize = new ResizeObserver(() => desenha());

  /* ---------------------------------------------------------------- toque */
  const xy = ev => { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  function acha(p) {
    let melhor = null, d0 = 1e9;
    if (E.dim === 2 && temMont()) { const am = achaMont(p); if (am) return am; }
    if (E.dim === 2) { const g = mundo(p[0], p[1], 0), ao = g && T.wopt.acha(E, g, 11 / S2()); if (ao) return ao; }
    E.objs.filter(o => TIPOS_CAMPO[o.tipo]).forEach(o => { const s = o.tipo === 'chao' && E.dim === 2 ? [cv.clientWidth - 52, tela(0, o.y0, 0)[1] - 14] : tela(o.x, o.y, o.z); if (Math.abs(p[0] - s[0]) < 30 && Math.abs(p[1] - s[1]) < 23) { melhor = o.id; d0 = 0; } });
    if (melhor) return melhor;
    E.objs.filter(o => o.tipo === 'massa').forEach(o => { const s = tela(o.x, o.y, o.z), d = Math.hypot(p[0] - s[0], p[1] - s[1]), rr = Math.max(10, (E.dim === 3 && (o.forma === 'bloco' || o.forma === 'solido') ? meiaMedida(o) * 1.05 : o.r) * S2() * (E.dim === 3 ? 0.8 : 1)); let dentroB = false; if (o.forma === 'bloco' && E.dim === 2) { const g = mundo(p[0], p[1], 0), ca = Math.cos((o.ang || 0) * Math.PI / 180), sa = Math.sin((o.ang || 0) * Math.PI / 180), dx = g[0] - o.x, dy = g[1] - o.y; dentroB = Math.abs(dx * ca + dy * sa) <= o.w / 2 + 0.05 && Math.abs(-dx * sa + dy * ca) <= o.h / 2 + 0.05; } if ((d <= rr + 4 || dentroB) && d < d0) { melhor = o.id; d0 = d; } });
    if (melhor) return melhor;
    if (E.dim === 2) E.objs.filter(o => o.tipo === 'obst').forEach(o => { const N = o.fechado ? o.pts.concat([o.pts[0]]) : o.pts; for (let i = 0; i < N.length - 1; i++) { const a = tela(N[i][0], N[i][1], 0), b = tela(N[i + 1][0], N[i + 1][1], 0), L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, tt = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)), d = Math.hypot(p[0] - a[0] - tt * (b[0] - a[0]), p[1] - a[1] - tt * (b[1] - a[1])); if (d < 8 && d < d0) { melhor = o.id; d0 = d; } } });
    if (melhor) return melhor;
    E.objs.filter(o => o.tipo === 'lig').forEach(o => { const A = obj(o.a), B = obj(o.b); if (!A || !B) return; const a = tela(A.x, A.y, A.z), b = tela(B.x, B.y, B.z), L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / L2)), d = Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1])); if (d < 8 && d < d0) { melhor = o.id; d0 = d; } });
    return melhor;
  }
  function coloca(p) {
    const pz = ferr === 'fixo' ? 3 : 0.5, m = mundo(p[0], p[1], pz); if (!m) return; registra(); let o;
    const z = E.dim === 2 ? 0 : pz;
    if (ferr === 'massa') o = massa(m[0], m[1], z); else if (ferr === 'bloco') o = massa(m[0], m[1], z, { forma: 'bloco', w: 0.6, h: 0.4, d: 0.6, r: 0.22, m: 2 });
    else if (ferr === 'solido') { o = massa(m[0], m[1], 0.4, { forma: 'solido', n: 6, rp: 0.4, h: 0.6, d: 0.6, topo: 1, pts: '', r: 0.4, m: 2, rastro: false }); o.nome = o.nome.replace('Massa', 'Sólido'); }
    else if (ferr === 'cargap') o = massa(m[0], m[1], z, { q: 1, r: 0.2 }); else if (ferr === 'cargam') o = massa(m[0], m[1], z, { q: -1, r: 0.2 });
    else if (ferr === 'fixo') o = massa(m[0], m[1], z, { fixa: true });
    else if (/^(gravidade|ar|chao|campoe|campob)$/.test(ferr)) { o = campo(ferr, m[0], m[1], z); if (ferr === 'campoe' && !E.objs.some(x => x.tipo === 'massa' && x.q)) T.aviso('Campo elétrico: ele atua sobre as cargas (use ⚡+ / ⚡−).', 3500); }
    else if (ferr === 'rampa') o = obstaculo(0, 0, [[r3(m[0] - 1.5), r3(m[1] + 0.8)], [r3(m[0] + 1.9), r3(m[1] - 0.9)]]);
    else if (/^op:/.test(ferr)) { const k = ferr.slice(3); o = T.wopt.cria(E, uid, k === 'lented' ? 'lente' : k, m[0], m[1], k === 'lented' ? { f: -2 } : null); if (!T.wopt.FONTES.has(o.k) && !E.objs.some(x => x.tipo === 'opt' && T.wopt.FONTES.has(x.k))) T.aviso('Acrescente uma fonte de luz (raio, feixe ou fonte pontual) para ver os raios.', 4000); if (E.objs.some(x => x.tipo === 'massa')) T.aviso('A cena tem óptica: ao executar, só a óptica é simulada (os corpos ficam de fora).', 5000); }
    else if (/^m:/.test(ferr)) { montagem(ferr.slice(2), m[0], E.dim === 2 ? m[1] : (m[2] !== undefined ? m[2] : 3)); ferr = 'sel'; ferrBtns(); return; }
    if (o) { sel = o.id; ferr = 'sel'; ferrBtns(); tudo(); mudou(); }
  }
  function montaCanvas() {
    cv.addEventListener('pointerdown', ev => {
      cv.setPointerCapture(ev.pointerId); cv.focus(); const p = xy(ev), id = ev.button === 0 ? acha(p) : null;
      if (ev.button === 1 || ev.button === 2 || ferr === 'girar') { if (desenhando) terminaObst(false); arr = E.dim === 3 ? { t: 'orb', p, az: E.vista.az, el: E.vista.el } : { t: 'pan', p, vx: E.vista.px || 0, vy: E.vista.py || 0 }; cv.style.cursor = 'grabbing'; return; }
      const ha = ev.button === 0 && ferr === 'sel' ? achaAlca(p) : null; if (ha) { registra(); arr = { t: 'alca', h: ha, o: obj(sel) }; return; }
      if (ev.button === 0 && ferr === 'obst' && E.dim === 2) { const g = mundo(p[0], p[1], 0); if (!g) return; if (!desenhando) { registra(); const o = obstaculo(g[0], g[1]); desenhando = o.id; sel = o.id; } else obj(desenhando).pts.push([r3(g[0]), r3(g[1])]); tudo(); mudou(); return; }
      if (ev.button === 0 && ferr === 'sel' && ev.shiftKey && id && obj(id).tipo === 'obst' && E.dim === 2) { registra(); sel = id; insereVertice(obj(id), p); tudo(); mudou(); return; }
      if (E.dim === 2 && ev.button === 0 && MONT.test(ferr)) { montador(p); return; }
      if (ev.button === 0 && ferr !== 'sel' && !/^(mola|haste|corda)$/.test(ferr)) { coloca(p); return; }
      if (ev.button === 0 && /^(mola|haste|corda)$/.test(ferr)) { if (id && obj(id).tipo === 'massa') { if (!pend) { pend = id; pendPt = pontoNoBloco(obj(id), p); } else if (pend !== id) { registra(); sel = ligacao(ferr, pend, id, pendPt, pontoNoBloco(obj(id), p)).id; pendPt = null; pend = null; ferr = 'sel'; ferrBtns(); tudo(); mudou(); return; } desenha(); } return; }
      if (id) { sel = id; const o = obj(id); registra(); arr = { t: 'move', o, p, g0: mundo(p[0], p[1], o.z || 0), vert: ev.shiftKey }; tudo(); }
      else { if (ev.button === 0) { sel = null; tudo(); } arr = E.dim === 3 && ev.button === 0 ? { t: 'orb', p, az: E.vista.az, el: E.vista.el } : null; if (arr) cv.style.cursor = 'grabbing'; }          // 3D: arrastar no fundo gira a câmera (como no Desenho 3D)
    });
    cv.addEventListener('pointermove', ev => {
      hover = xy(ev); if (desenhando) desenha();
      if (!arr) return; const p = xy(ev);
      if (arr.t === 'alca') { const g = mundo(p[0], p[1], arr.o.z || 0); if (g) { aplicaAlca(arr.h, arr.o, g, ev.shiftKey); desenha(); camposPos(); } return; }
      if (arr.t === 'pan') { E.vista.px = r3(arr.vx + p[0] - arr.p[0]); E.vista.py = r3(arr.vy + p[1] - arr.p[1]); desenha(); return; }
      if (arr.t === 'orb') { E.vista.az = r3(arr.az - (p[0] - arr.p[0]) * 0.5); E.vista.el = Math.max(-89, Math.min(89, r3(arr.el + (p[1] - arr.p[1]) * 0.5))); desenha(); }
      else if (arr.t === 'move' && o_arrasta(arr.o)) {
        const o = arr.o;
        if (o.tipo === 'obst') { const g = mundo(p[0], p[1], 0); if (g && arr.g0) { const dx = g[0] - arr.g0[0], dy = g[1] - arr.g0[1]; o.pts = o.pts.map(q => [r3(q[0] + dx), r3(q[1] + dy)]); } arr.g0 = mundo(p[0], p[1], 0); desenha(); return; }
        if (E.dim === 3 && (ev.shiftKey || arr.vert)) { const C = camera(); o.z = r3(o.z - (p[1] - arr.p[1]) / (S2() * 0.8) / (C.up[2] || 1)); arr.p = p; arr.g0 = mundo(p[0], p[1], o.z); }
        else { const g = mundo(p[0], p[1], o.z); if (g && arr.g0) { o.x = r3(o.x + g[0] - arr.g0[0]); o.y = r3(o.y + g[1] - arr.g0[1]); } arr.g0 = mundo(p[0], p[1], o.z); }
        if (o.tipo === 'massa') recalculaLigs(o); desenha(); camposPos();
      }
    });
    const fim = () => { cv.style.cursor = ferr === 'girar' ? 'grab' : ''; if (arr && (arr.t === 'move' || arr.t === 'alca')) { tudo(); mudou(); } else if (arr) mudou(); arr = null; };
    cv.addEventListener('pointerup', fim); cv.addEventListener('pointercancel', fim);
    cv.addEventListener('wheel', ev => { ev.preventDefault(); E.vista.zoom = Math.max(0.3, Math.min(4, E.vista.zoom * (ev.deltaY < 0 ? 1.1 : 1 / 1.1))); desenha(); mudou(); }, { passive: false });
    cv.addEventListener('contextmenu', ev => ev.preventDefault());
    cv.addEventListener('dblclick', () => { if (desenhando) terminaObst(true); });
    cv.addEventListener('keydown', ev => { if (ev.key === 'Enter' && desenhando) { ev.preventDefault(); terminaObst(false); return; } if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel) { ev.preventDefault(); apaga(); } else if (ev.key === 'Escape') { if (desenhando) terminaObst(false); pend = null; ferr = 'sel'; ferrBtns(); desenha(); } else if (ev.ctrlKey && ev.key.toLowerCase() === 'z') { ev.preventDefault(); desfaz(); } else if (ev.ctrlKey && ev.key.toLowerCase() === 'y') { ev.preventDefault(); refaz(); } });
  }
  const o_arrasta = o => o.tipo !== 'lig' && !(o.tipo === 'chao' && E.dim === 2);
  function recalculaLigs(m) { E.objs.filter(o => o.tipo === 'lig' && (o.a === m.id || o.b === m.id)).forEach(o => { if (!E.ctl['lig:' + o.id + ':l0']) { const pa = pontoLig(obj(o.a), o.la), pb = pontoLig(obj(o.b), o.lb); o.l0 = r3(Math.hypot(pa[0] - pb[0], pa[1] - pb[1], pa[2] - pb[2])); } }); }
  function apaga() { if (!sel) return; registra(); E.objs = E.objs.filter(o => o.id !== sel && !(o.tipo === 'lig' && (o.a === sel || o.b === sel)) && !(/^(tb|ta|tc)$/.test(o.tipo) && (o.a === sel || o.b === sel || o.no === sel))); Object.keys(E.ctl).forEach(k => { if (k.split(':')[1] === sel) delete E.ctl[k]; }); sel = null; tudo(); mudou(); }

  /* ---------------------------------------------------------------- gerador do programa pygame */
  const py = v => (typeof v === 'number' ? String(r3(v)) : JSON.stringify(v));
  const rgb = h => { h = (h || '#888888').replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
  /** colisão entre corpos: 'sim' / 'nao' / automática (liga quando a cena 2D tem algum bloco) */
  const colisaoCorpos = () => (E.colisao === 'sim' || (E.colisao !== 'nao' && E.objs.some(o => o.tipo === 'massa' && (o.forma === 'bloco' || eSolido(o)))));
  function codigo(modo) {
    modo = modo || 'pygame';
    if (E.dim === 2 && E.objs.some(o => o.tipo === 'opt')) {          // cena com óptica: o programa é o de traçado de raios
      if (modo !== 'pygame') return '# A óptica é gerada só em pygame: use o botão ▶ Executar.\n';
      return T.wopt.geraPy(E, (o, k, rot, mn, mx) => { const c = E.ctl['opt:' + o.id + ':' + k]; return c ? `# @param ${r3(c.min !== undefined ? c.min : mn)} ${r3(c.max !== undefined ? c.max : mx)} "${(o.nome + ': ' + rot).replace(/"/g, "'")}"` : '# @fixo'; }, S2());
    }
    if (modo === 'pygame' && E.dim === 2 && temMont()) { const mt = geraMontador(); if (mt) return mt; }
    const d3 = E.dim === 3, massas = E.objs.filter(o => o.tipo === 'massa'), ligs = E.objs.filter(o => o.tipo === 'lig'), idx = new Map(massas.map((m, i) => [m.id, i]));
    const g = E.objs.find(o => o.tipo === 'gravidade'), ar = E.objs.find(o => o.tipo === 'ar'), ch = chaoObj(), ce = E.objs.find(o => o.tipo === 'campoe'), cb = E.objs.find(o => o.tipo === 'campob'), obs = E.objs.filter(o => o.tipo === 'obst');
    const L = [], ctl = (o, k, rot, mn, mx) => { const c = E.ctl[famDe(o) + ':' + o.id + ':' + k]; return c ? `# @param ${r3(c.min !== undefined ? c.min : mn)} ${r3(c.max !== undefined ? c.max : mx)} "${rot}"` : '# @fixo'; };
    const cs = [];          // [NOME, valor, objeto, campo, rótulo, min, max]
    const defCampo = (o, nomes) => { if (o) CAMPOS[o.tipo].forEach(([k, rot, mn, mx], i) => cs.push([nomes[i], o[k], o, k, rot, mn, mx])); };
    defCampo(g, ['GRAVIDADE', 'GAZ', 'GEL']); defCampo(ar, ['ARRASTO']); defCampo(ch, ['CHAO_Y', 'ELASTICIDADE', 'ATRITO']); defCampo(ce, ['EX', 'EY', 'EZ', 'KE']); defCampo(cb, ['BX', 'BY', 'BZ']);
    const fixas = [['GRAVIDADE', 0, 'g'], ['GAZ', 0], ['GEL', -90], ['ARRASTO', 0], ['CHAO_Y', 0], ['ELASTICIDADE', 0.7], ['ATRITO', 0.3], ['EX', 0], ['EY', 0], ['EZ', 0], ['KE', 50], ['BX', 0], ['BY', 0], ['BZ', 0]];
    massas.forEach((m, i) => CAMPOS.massa.forEach(([k, rot, mn, mx]) => cs.push(['M' + (i + 1) + '_' + k.toUpperCase(), m[k] === undefined ? 0 : m[k], m, k, m.nome + ': ' + rot, mn, mx])));
    ligs.forEach((m, j) => CAMPOS.lig.forEach(([k, rot, mn, mx]) => cs.push(['K' + (j + 1) + '_' + k.toUpperCase(), m[k], m, k, m.nome + ': ' + rot, mn, mx])));
    obs.forEach((m, j) => CAMPOS.obst.forEach(([k, rot, mn, mx]) => cs.push(['O' + (j + 1) + '_' + k.toUpperCase(), m[k], m, k, m.nome + ': ' + rot, mn, mx])));
    const tem = new Set(cs.map(c => c[0]));
    if (modo === 'mpl') L.push('# Simulação gerada pelo WTeX (Wgeometry > Simulação): matplotlib animado -> simulacao.gif', 'import math', '', 'import matplotlib', 'matplotlib.use("Agg")', 'import matplotlib.pyplot as plt', 'from matplotlib.animation import FuncAnimation, PillowWriter', 'from matplotlib.patches import Polygon', 'from mpl_toolkits.mplot3d.art3d import Poly3DCollection', '', 'LARGURA, ALTURA = 900, 580', '', '# ---- valores da cena ----');
    else L.push('import math', 'import os', 'import sys', '', 'import pygame', '', 'pygame.init()', 'LARGURA, ALTURA = 900, 580', 'tela = pygame.display.set_mode((LARGURA, ALTURA))', `pygame.display.set_caption(${JSON.stringify(E.nome || 'Simulação')})`, 'relogio = pygame.time.Clock()', 'fonte = pygame.font.SysFont("segoeui,arial", 16)', 'FPS_GRAV = int(os.environ.get("WGEO_FPS", "0"))   # >0 só na gravação em vídeo (tempo fixo por quadro)', '',
      '# ---- valores da cena: os marcados como controle viram sliders na vista pygame ----');
    fixas.forEach(([n, v]) => { if (!tem.has(n)) L.push(`${n} = ${v}   # @fixo`); });
    cs.forEach(([n, v, o, k, rot, mn, mx]) => L.push(`${n} = ${py(v)}   ${ctl(o, k, rot, mn, mx)}`));
    L.push(...T.wvet.controlesPy(E));
    L.push(`ESCALA = ${Math.round(S2())}   # @fixo`, 'SUBPASSOS = 24   # @fixo', `CHAO = ${ch ? 'True' : 'False'}`, `DIM = ${E.dim}   # @fixo`, `EIXO = ${d3 ? 2 : 1}   # @fixo`, colisaoCorpos() ? 'COLISAO_CORPOS = 1   # @param 0 1 "Colisão entre corpos"' : 'COLISAO_CORPOS = 0   # @fixo', '', 'CORPOS = [');
    const tup = v => '(' + v.join(', ') + (v.length === 1 ? ',' : '') + ')';
    const extraSolido = m => { if (!eSolido(m)) return ''; const S = solidoLocal(m); return `, verts=${tup(S.V.map(tup))}, faces=${tup(S.F.map(tup))}, vertical=${S.vertical ? 'True' : 'False'}`; };
    massas.forEach((m, i) => L.push(`    dict(nome=${JSON.stringify(m.nome)}, x=${py(m.x)}, y=${py(m.y)}, z=${py(m.z)}, vx=${py(m.vx)}, vy=${py(m.vy)}, vz=${py(m.vz)}, w0="M${i + 1}_W0", fixa=${m.fixa ? 'True' : 'False'}, r=${py(eSolido(m) ? meiaMedida(m) : m.forma === 'bloco' && E.dim === 2 ? m.h / 2 : m.forma === 'bloco' && E.dim === 3 ? Math.max(m.w, m.d || m.w, m.h) / 2 : m.r)}, rg=${py(eSolido(m) ? solidoLocal(m).h / 2 : m.forma === 'bloco' && E.dim === 3 ? m.h / 2 : m.forma === 'bloco' && E.dim === 2 ? Math.abs(m.w / 2 * Math.sin((m.ang || 0) * Math.PI / 180)) + Math.abs(m.h / 2 * Math.cos((m.ang || 0) * Math.PI / 180)) : m.r)}, w=${py(m.w)}, d=${py(m.d || m.w)}, h=${py(m.h)}, ang=${py(m.ang || 0)}, forma=${JSON.stringify(m.forma === 'solido' && !d3 ? 'circ' : m.forma)}${extraSolido(m)}, cor=(${rgb(m.cor).join(', ')}), rastro=${m.rastro ? 'True' : 'False'}, m="M${i + 1}_M", q="M${i + 1}_Q", fx="M${i + 1}_FX", fy="M${i + 1}_FY", fz="M${i + 1}_FZ"),`));
    L.push(']', 'LIGACOES = [');
    ligs.forEach((m, j) => { if (idx.has(m.a) && idx.has(m.b)) L.push(`    dict(a=${idx.get(m.a)}, b=${idx.get(m.b)}, modo=${JSON.stringify(m.modo)}, k="K${j + 1}_K", l0="K${j + 1}_L0", c="K${j + 1}_C", la=${m.la ? '(' + py(m.la[0]) + ', ' + py(m.la[1]) + ')' : 'None'}, lb=${m.lb ? '(' + py(m.lb[0]) + ', ' + py(m.lb[1]) + ')' : 'None'}),`); });
    L.push(']', 'OBST = ['); if (E.dim === 2) obs.forEach((m, j) => L.push(`    dict(pts=[${m.pts.map(q => '(' + py(q[0]) + ', ' + py(q[1]) + ')').join(', ')}], fechado=${m.fechado ? 'True' : 'False'}, e="O${j + 1}_E", mu="O${j + 1}_MU"),`));
    const nucleo = CORE.replace('def desenha():\n    tela.fill(', () => T.wvet.NUCLEO_PY.replace(/^\n/, '') + '\n\ndef desenha():\n    tela.fill(');
    L.push(']', '', modo === 'mpl' ? CORE.slice(0, CORE.indexOf('def para_tela(p):')).replace('agarrado = None\npausa = False', 'agarrado = None') + CORE_MPL : nucleo);
    return L.join('\n') + '\n';
  }
  const CORE = `def V(nome):
    return globals()[nome]


est = []
PARES = {}
TORQUE = []
agarrado = None
pausa = False
az, el, zoom = __AZ__, __EL__, 1.0


def dirg():
    a, e = math.radians(GAZ), math.radians(GEL)
    return (math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e))


def reinicia():
    global est
    est = [dict(p=[c["x"], c["y"], c["z"]], v=[c["vx"], c["vy"], c["vz"]], a=math.radians(c["ang"]), ac=[0.0, 0.0, 0.0],
                w=V(c["w0"]) if DIM == 2 and c["forma"] == "bloco" and not c["fixa"] else 0.0, rastro=[]) for c in CORPOS]
    PARES.clear()
    if DIM == 3:
        for e, c in zip(est, CORPOS):
            if c["forma"] in ("bloco", "solido"):
                e["poli"] = monta_poli(c, e["a"])
    for e, c, f in zip(est, CORPOS, forcas()):   # aceleração no instante inicial
        e["ac"] = [0.0, 0.0, 0.0] if c["fixa"] else [x / V(c["m"]) for x in f]


def vet(a, b):
    return (b[0] - a[0], b[1] - a[1], b[2] - a[2])


def esc3(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def vetorial(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def unitario(a):
    L = math.sqrt(esc3(a, a))
    return None if L < 1e-9 else (a[0] / L, a[1] / L, a[2] / L)


def sem_repetidas(dirs):
    """tira direções paralelas (valem como o mesmo eixo de teste)"""
    R = []
    for d in dirs:
        if d and not any(abs(esc3(d, r)) > 0.9995 for r in R):
            R.append(d)
    return R


def monta_poli(c, ang):
    """poliedro convexo do corpo, em volta do centro e já girado em torno de z (no 3D os corpos não giram durante a simulação)"""
    if c["forma"] == "solido":
        verts, faces, vertical = c["verts"], c["faces"], c["vertical"]
    else:
        hx, hy, hz = c["w"] / 2, c["d"] / 2, c["h"] / 2
        verts = [(sx * hx, sy * hy, sz * hz) for sz in (-1, 1) for sy in (-1, 1) for sx in (-1, 1)]
        faces = ((0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5))
        vertical = True
    ca, sa = math.cos(ang), math.sin(ang)
    V = [(v[0] * ca - v[1] * sa, v[0] * sa + v[1] * ca, v[2]) for v in verts]
    normais, arestas, planos = [], [], []
    for f in faces:
        n = unitario(vetorial(vet(V[f[0]], V[f[1]]), vet(V[f[0]], V[f[2]])))
        planos.append((tuple(f), n, esc3(n, V[f[0]])))
        normais.append(n)
        for k in range(len(f)):
            arestas.append(unitario(vet(V[f[k]], V[f[(k + 1) % len(f)]])))
    return dict(v=V, faces=planos, normais=sem_repetidas(normais), arestas=sem_repetidas(arestas), vertical=vertical, raio=max(math.sqrt(esc3(v, v)) for v in V))


def forcas():
    global TORQUE
    TORQUE = [0.0 for _ in CORPOS]
    F = [[0.0, 0.0, 0.0] for _ in CORPOS]
    G = dirg()
    for i, c in enumerate(CORPOS):
        if c["fixa"]:
            continue
        m, q = V(c["m"]), V(c["q"])
        for k in range(3):
            F[i][k] += m * GRAVIDADE * G[k]
            F[i][k] -= ARRASTO * est[i]["v"][k]
        F[i][0] += V(c["fx"]) + q * EX
        F[i][1] += V(c["fy"]) + q * EY
        F[i][2] += V(c["fz"]) + q * EZ
        v = est[i]["v"]
        F[i][0] += q * (v[1] * BZ - v[2] * BY)
        F[i][1] += q * (v[2] * BX - v[0] * BZ)
        F[i][2] += q * (v[0] * BY - v[1] * BX)
    for i in range(len(CORPOS)):
        qi = V(CORPOS[i]["q"])
        if not qi:
            continue
        for j in range(i + 1, len(CORPOS)):
            qj = V(CORPOS[j]["q"])
            if not qj:
                continue
            d = [est[i]["p"][k] - est[j]["p"][k] for k in range(3)]
            r2 = sum(x * x for x in d) + 0.02
            r = math.sqrt(r2)
            f = KE * qi * qj / r2
            for k in range(3):
                F[i][k] += f * d[k] / r
                F[j][k] -= f * d[k] / r
    for s in LIGACOES:
        ia, ib = s["a"], s["b"]
        a, b = est[ia], est[ib]
        ra, rb = braco(ia, s.get("la")), braco(ib, s.get("lb"))          # onde a ligação prende no bloco (se não for no centro, ela gira o bloco)
        pa = [a["p"][0] + ra[0], a["p"][1] + ra[1], a["p"][2]]
        pb = [b["p"][0] + rb[0], b["p"][1] + rb[1], b["p"][2]]
        d = [pb[k] - pa[k] for k in range(3)]
        L = math.sqrt(sum(x * x for x in d)) or 1e-9
        u = [x / L for x in d]
        l0 = V(s["l0"])
        if s["modo"] == "corda" and L <= l0:
            continue
        va = [a["v"][0] - a["w"] * ra[1], a["v"][1] + a["w"] * ra[0], a["v"][2]]
        vb = [b["v"][0] - b["w"] * rb[1], b["v"][1] + b["w"] * rb[0], b["v"][2]]
        vr = sum((vb[k] - va[k]) * u[k] for k in range(3))
        f = V(s["k"]) * (L - l0) + V(s["c"]) * vr
        for k in range(3):
            F[ia][k] += f * u[k]
            F[ib][k] -= f * u[k]
        TORQUE[ia] += ra[0] * f * u[1] - ra[1] * f * u[0]
        TORQUE[ib] -= rb[0] * f * u[1] - rb[1] * f * u[0]
    return F


def braco(i, l):
    """vetor do centro do corpo i até o ponto de fixação l (coordenadas do bloco), no referencial do mundo"""
    if not l or DIM != 2 or CORPOS[i]["forma"] != "bloco":
        return (0.0, 0.0)
    ca, sa = math.cos(est[i]["a"]), math.sin(est[i]["a"])
    return (l[0] * ca - l[1] * sa, l[0] * sa + l[1] * ca)


def cantos(e, c):
    ca, sa = math.cos(e["a"]), math.sin(e["a"])
    hx, hy = c["w"] / 2, c["h"] / 2
    return [(e["p"][0] + lx * ca - ly * sa, e["p"][1] + lx * sa + ly * ca) for lx, ly in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))]


def impulso(e, c, pt, n, el, mu):
    """impulso de contato no ponto pt com normal n (aponta para o bloco): troca de quantidade de movimento linear e angular, com atrito de Coulomb"""
    m = V(c["m"])
    I = m * (c["w"] ** 2 + c["h"] ** 2) / 12.0
    rx, ry = pt[0] - e["p"][0], pt[1] - e["p"][1]
    vx, vy = e["v"][0] - e["w"] * ry, e["v"][1] + e["w"] * rx
    vn = vx * n[0] + vy * n[1]
    if vn >= 0:
        return
    el = el if vn < -0.5 else 0.0
    rn = rx * n[1] - ry * n[0]
    j = -(1 + el) * vn / (1 / m + rn * rn / I)
    e["v"][0] += j * n[0] / m
    e["v"][1] += j * n[1] / m
    e["w"] += (rx * j * n[1] - ry * j * n[0]) / I
    vx, vy = e["v"][0] - e["w"] * ry, e["v"][1] + e["w"] * rx
    tx, ty = -n[1], n[0]
    vt = vx * tx + vy * ty
    rt = rx * ty - ry * tx
    jt = -vt / (1 / m + rt * rt / I)
    lim = mu * j
    jt = max(-lim, min(lim, jt))
    e["v"][0] += jt * tx / m
    e["v"][1] += jt * ty / m
    e["w"] += (rx * jt * ty - ry * jt * tx) / I


def bloco_chao(e, c):
    cs = cantos(e, c)
    fundo = min(cs[0][1], cs[1][1], cs[2][1], cs[3][1]) - CHAO_Y
    if fundo >= 0:
        return
    e["p"][1] -= fundo * 0.9
    cs = cantos(e, c)          # o impulso só mexe nas velocidades: os cantos são os mesmos nas três voltas
    for _ in range(3):
        for pt in cs:
            if pt[1] - CHAO_Y < 0.01:
                impulso(e, c, pt, (0.0, 1.0), ELASTICIDADE, ATRITO)


def bloco_seg(e, c, a, b, ob):
    """bloco (retângulo girado) contra um segmento de obstáculo: teste de eixos separadores (SAT) e impulso nos pontos de contato"""
    cs = cantos(e, c)
    ca, sa = math.cos(e["a"]), math.sin(e["a"])
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy) or 1e-9
    sd, sn = (dx / L, dy / L), (-dy / L, dx / L)
    melhor = None
    for ax, tipo in (((ca, sa), "r"), ((-sa, ca), "r"), (sn, "s"), (sd, "s")):
        pr = [q[0] * ax[0] + q[1] * ax[1] for q in cs]
        rmin, rmax = min(pr), max(pr)
        s1, s2 = a[0] * ax[0] + a[1] * ax[1], b[0] * ax[0] + b[1] * ax[1]
        smin, smax = min(s1, s2), max(s1, s2)
        ov = min(rmax, smax) - max(rmin, smin)
        if ov <= 0:
            return
        if melhor is None or ov < melhor[0]:
            sinal = 1.0 if (rmin + rmax) >= (smin + smax) else -1.0
            melhor = (ov, (ax[0] * sinal, ax[1] * sinal), tipo)
    ov, n, tipo = melhor
    if tipo == "s":
        pr = [q[0] * n[0] + q[1] * n[1] for q in cs]
        pontos = [q for q, v in zip(cs, pr) if v <= min(pr) + 0.02]
        desl = ov * 0.8
        e["p"][0] += n[0] * desl
        e["p"][1] += n[1] * desl
        pontos = [(q[0] + n[0] * desl, q[1] + n[1] * desl) for q in pontos]
    else:
        pontos = [max((a, b), key=lambda q: q[0] * n[0] + q[1] * n[1])]
        e["p"][0] += n[0] * ov * 0.8
        e["p"][1] += n[1] * ov * 0.8
    for _ in range(2):
        for pt in pontos:
            impulso(e, c, pt, n, V(ob["e"]), V(ob["mu"]))


def colide(e, r, a, b, ob, h):
    px, py = e["p"][0], e["p"][1]
    abx, aby = b[0] - a[0], b[1] - a[1]
    L2 = abx * abx + aby * aby or 1e-9
    t = max(0.0, min(1.0, ((px - a[0]) * abx + (py - a[1]) * aby) / L2))
    cx, cy = a[0] + t * abx, a[1] + t * aby
    dx, dy = px - cx, py - cy
    d = math.hypot(dx, dy)
    if d >= r:
        return
    if d < 1e-9:
        nx, ny = -aby / math.sqrt(L2), abx / math.sqrt(L2)
    else:
        nx, ny = dx / d, dy / d
    e["p"][0], e["p"][1] = cx + nx * r, cy + ny * r
    vn = e["v"][0] * nx + e["v"][1] * ny
    if vn < 0:
        el = V(ob["e"]) if vn < -0.5 else 0.0
        e["v"][0] -= (1 + el) * vn * nx
        e["v"][1] -= (1 + el) * vn * ny
        tx, ty = -ny, nx
        vt = e["v"][0] * tx + e["v"][1] * ty
        f = max(0.0, 1.0 - V(ob["mu"]) * h * 12)
        e["v"][0] -= vt * tx * (1 - f)
        e["v"][1] -= vt * ty * (1 - f)


def inv_massa(i):
    c = CORPOS[i]
    if c["fixa"] or i == agarrado:
        return 0.0, 0.0
    m = V(c["m"])
    if c["forma"] == "bloco":
        return 1.0 / m, 12.0 / (m * (c["w"] ** 2 + c["h"] ** 2))
    return 1.0 / m, 0.0


def impulso2(i, j, pt, n, el, mu):
    """impulso de contato entre os corpos i e j no ponto pt (n aponta de i para j): troca quantidade de movimento linear e angular, com atrito de Coulomb"""
    ea, eb = est[i], est[j]
    ima, iia = inv_massa(i)
    imb, iib = inv_massa(j)
    if ima + imb == 0:
        return
    rax, ray = pt[0] - ea["p"][0], pt[1] - ea["p"][1]
    rbx, rby = pt[0] - eb["p"][0], pt[1] - eb["p"][1]
    vax, vay = ea["v"][0] - ea["w"] * ray, ea["v"][1] + ea["w"] * rax
    vbx, vby = eb["v"][0] - eb["w"] * rby, eb["v"][1] + eb["w"] * rbx
    vn = (vbx - vax) * n[0] + (vby - vay) * n[1]
    if vn >= 0:
        return
    el = el if vn < -0.5 else 0.0
    ran, rbn = rax * n[1] - ray * n[0], rbx * n[1] - rby * n[0]
    jn = -(1 + el) * vn / (ima + imb + ran * ran * iia + rbn * rbn * iib)

    def aplica(px, py):
        eb["v"][0] += px * imb
        eb["v"][1] += py * imb
        eb["w"] += (rbx * py - rby * px) * iib
        ea["v"][0] -= px * ima
        ea["v"][1] -= py * ima
        ea["w"] -= (rax * py - ray * px) * iia
    aplica(jn * n[0], jn * n[1])
    vax, vay = ea["v"][0] - ea["w"] * ray, ea["v"][1] + ea["w"] * rax
    vbx, vby = eb["v"][0] - eb["w"] * rby, eb["v"][1] + eb["w"] * rbx
    tx, ty = -n[1], n[0]
    vt = (vbx - vax) * tx + (vby - vay) * ty
    rat, rbt = rax * ty - ray * tx, rbx * ty - rby * tx
    jt = -vt / (ima + imb + rat * rat * iia + rbt * rbt * iib)
    lim = mu * jn
    jt = max(-lim, min(lim, jt))
    aplica(jt * tx, jt * ty)


def separa(i, j, n, ov):
    ima, _ = inv_massa(i)
    imb, _ = inv_massa(j)
    tot = ima + imb
    if tot == 0:
        return
    s = ov * 0.8
    est[i]["p"][0] -= n[0] * s * ima / tot
    est[i]["p"][1] -= n[1] * s * ima / tot
    est[j]["p"][0] += n[0] * s * imb / tot
    est[j]["p"][1] += n[1] * s * imb / tot


def colide_circ_circ(i, j):
    a, b = est[i], est[j]
    ra, rb = CORPOS[i]["r"], CORPOS[j]["r"]
    dx, dy = b["p"][0] - a["p"][0], b["p"][1] - a["p"][1]
    d = math.hypot(dx, dy)
    if d >= ra + rb or d < 1e-9:
        return
    n = (dx / d, dy / d)
    separa(i, j, n, ra + rb - d)
    impulso2(i, j, (a["p"][0] + n[0] * ra, a["p"][1] + n[1] * ra), n, ELASTICIDADE, ATRITO)


def colide_bloco_circ(ib, ic):
    eb, ec = est[ib], est[ic]
    cb = CORPOS[ib]
    r = CORPOS[ic]["r"]
    ca, sa = math.cos(eb["a"]), math.sin(eb["a"])
    dx, dy = ec["p"][0] - eb["p"][0], ec["p"][1] - eb["p"][1]
    lx, ly = dx * ca + dy * sa, -dx * sa + dy * ca
    hx, hy = cb["w"] / 2, cb["h"] / 2
    qx, qy = max(-hx, min(hx, lx)), max(-hy, min(hy, ly))
    ex, ey = lx - qx, ly - qy
    d = math.hypot(ex, ey)
    if d >= r:
        return
    if d < 1e-9:          # centro do círculo dentro do bloco: sai pela face mais próxima
        pen, nl = min(((hx - lx, (1.0, 0.0)), (lx + hx, (-1.0, 0.0)), (hy - ly, (0.0, 1.0)), (ly + hy, (0.0, -1.0))), key=lambda t: t[0])
        ov = pen + r
        pl = (lx - nl[0] * r, ly - nl[1] * r)
    else:
        nl = (ex / d, ey / d)
        ov = r - d
        pl = (qx, qy)
    n = (nl[0] * ca - nl[1] * sa, nl[0] * sa + nl[1] * ca)
    pt = (eb["p"][0] + pl[0] * ca - pl[1] * sa, eb["p"][1] + pl[0] * sa + pl[1] * ca)
    separa(ib, ic, n, ov)
    impulso2(ib, ic, pt, n, ELASTICIDADE, ATRITO)


def colide_bloco_bloco(i, j):
    ea, eb = est[i], est[j]
    # teste rápido: se os retângulos "deitados nos eixos" que envolvem os blocos nem se encostam, não há contato (poupa a conta completa)
    ci, cj = CORPOS[i], CORPOS[j]
    dx, dy, soma = eb["p"][0] - ea["p"][0], eb["p"][1] - ea["p"][1], math.hypot(ci["w"], ci["h"]) + math.hypot(cj["w"], cj["h"])
    if (dx * dx + dy * dy) * 4 > soma * soma:
        return
    c1, s1, c2, s2 = abs(math.cos(ea["a"])), abs(math.sin(ea["a"])), abs(math.cos(eb["a"])), abs(math.sin(eb["a"]))
    if abs(eb["p"][0] - ea["p"][0]) * 2 > ci["w"] * c1 + ci["h"] * s1 + cj["w"] * c2 + cj["h"] * s2:
        return
    if abs(eb["p"][1] - ea["p"][1]) * 2 > ci["w"] * s1 + ci["h"] * c1 + cj["w"] * s2 + cj["h"] * c2:
        return
    pa, pb = cantos(ea, CORPOS[i]), cantos(eb, CORPOS[j])
    melhor = None
    for dono, e in ((0, ea), (1, eb)):
        c, s = math.cos(e["a"]), math.sin(e["a"])
        for ax in ((c, s), (-s, c)):
            ja = [q[0] * ax[0] + q[1] * ax[1] for q in pa]
            jb = [q[0] * ax[0] + q[1] * ax[1] for q in pb]
            ov = min(max(ja), max(jb)) - max(min(ja), min(jb))
            if ov <= 0:
                return
            if melhor is None or ov < melhor[0]:
                melhor = (ov, ax, dono)
    ov, n, dono = melhor
    if (eb["p"][0] - ea["p"][0]) * n[0] + (eb["p"][1] - ea["p"][1]) * n[1] < 0:
        n = (-n[0], -n[1])
    if dono == 0:          # a face é do bloco i: os cantos mais fundos são os de j
        pr = [q[0] * n[0] + q[1] * n[1] for q in pb]
        pontos = [q for q, v in zip(pb, pr) if v <= min(pr) + 0.03]
    else:
        pr = [q[0] * n[0] + q[1] * n[1] for q in pa]
        pontos = [q for q, v in zip(pa, pr) if v >= max(pr) - 0.03]
    separa(i, j, n, ov)
    for _ in range(3):
        for pt in pontos[:2]:
            impulso2(i, j, pt, n, ELASTICIDADE, ATRITO)


def colisoes_corpos():
    """colisões entre os corpos da cena: círculo×círculo, círculo×bloco e bloco×bloco (blocos fixos funcionam como paredes)"""
    for i in range(len(CORPOS)):
        for j in range(i + 1, len(CORPOS)):
            ci, cj = CORPOS[i], CORPOS[j]
            bi, bj = ci["forma"] == "bloco", cj["forma"] == "bloco"
            if (ci["fixa"] and not bi) or (cj["fixa"] and not bj) or (ci["fixa"] and cj["fixa"]) or (i, j) in HASTES:
                continue
            if bi and bj:
                colide_bloco_bloco(i, j)
            elif bi:
                colide_bloco_circ(i, j)
            elif bj:
                colide_bloco_circ(j, i)
            else:
                colide_circ_circ(i, j)


def im3(i):
    c = CORPOS[i]
    return 0.0 if (c["fixa"] or i == agarrado) else 1.0 / V(c["m"])


def sep3(i, j, n, ov):
    a, b = im3(i), im3(j)
    tot = a + b
    if tot == 0:
        return
    s = ov * 0.8
    for k in range(3):
        est[i]["p"][k] -= n[k] * s * a / tot
        est[j]["p"][k] += n[k] * s * b / tot


def imp3(i, j, n, el, mu):
    """impulso de contato em 3D (n aponta de i para j): troca de quantidade de movimento na normal e atrito de Coulomb no plano de contato"""
    a, b = im3(i), im3(j)
    if a + b == 0:
        return
    va, vb = est[i]["v"], est[j]["v"]
    vr = [vb[k] - va[k] for k in range(3)]
    vn = sum(vr[k] * n[k] for k in range(3))
    if vn >= 0:
        return
    el = el if vn < -0.5 else 0.0
    jn = -(1 + el) * vn / (a + b)
    for k in range(3):
        va[k] -= jn * n[k] * a
        vb[k] += jn * n[k] * b
    vr = [vb[k] - va[k] for k in range(3)]
    vn2 = sum(vr[k] * n[k] for k in range(3))
    vt = [vr[k] - vn2 * n[k] for k in range(3)]
    L = math.sqrt(sum(x * x for x in vt))
    if L < 1e-9:
        return
    jt = min(mu * jn, L / (a + b))
    for k in range(3):
        va[k] += jt * vt[k] / L * a
        vb[k] -= jt * vt[k] / L * b


def c3_esf_esf(i, j):
    a, b = est[i]["p"], est[j]["p"]
    ra, rb = CORPOS[i]["r"], CORPOS[j]["r"]
    d = [b[k] - a[k] for k in range(3)]
    L = math.sqrt(sum(x * x for x in d))
    if L >= ra + rb or L < 1e-9:
        return
    n = [x / L for x in d]
    sep3(i, j, n, ra + rb - L)
    imp3(i, j, n, ELASTICIDADE, ATRITO)


def c3_caixa_esf(ib, ic):
    eb, c = est[ib], CORPOS[ib]
    r = CORPOS[ic]["r"]
    pc = est[ic]["p"]
    ca, sa = math.cos(eb["a"]), math.sin(eb["a"])
    hx, hy, hz = c["w"] / 2, c["d"] / 2, c["h"] / 2
    dx, dy, dz = pc[0] - eb["p"][0], pc[1] - eb["p"][1], pc[2] - eb["p"][2]
    lx, ly, lz = dx * ca + dy * sa, -dx * sa + dy * ca, dz
    q = (max(-hx, min(hx, lx)), max(-hy, min(hy, ly)), max(-hz, min(hz, lz)))
    ex, ey, ez = lx - q[0], ly - q[1], lz - q[2]
    d = math.sqrt(ex * ex + ey * ey + ez * ez)
    if d >= r:
        return
    if d < 1e-9:          # centro da esfera dentro da caixa: sai pela face mais próxima
        pen, nl = min(((hx - lx, (1.0, 0.0, 0.0)), (lx + hx, (-1.0, 0.0, 0.0)), (hy - ly, (0.0, 1.0, 0.0)), (ly + hy, (0.0, -1.0, 0.0)), (hz - lz, (0.0, 0.0, 1.0)), (lz + hz, (0.0, 0.0, -1.0))), key=lambda t: t[0])
        ov = pen + r
    else:
        nl = (ex / d, ey / d, ez / d)
        ov = r - d
    n = (nl[0] * ca - nl[1] * sa, nl[0] * sa + nl[1] * ca, nl[2])
    sep3(ib, ic, n, ov)
    imp3(ib, ic, n, ELASTICIDADE, ATRITO)


def c3_caixa_caixa(i, j):
    """caixa × caixa (giradas só em torno de z): eixos separadores = 4 horizontais das faces + o vertical"""
    ea, eb = est[i], est[j]
    A, B = CORPOS[i], CORPOS[j]
    ha = (A["w"] / 2, A["d"] / 2, A["h"] / 2)
    hb = (B["w"] / 2, B["d"] / 2, B["h"] / 2)
    ua = ((math.cos(ea["a"]), math.sin(ea["a"]), 0.0), (-math.sin(ea["a"]), math.cos(ea["a"]), 0.0), (0.0, 0.0, 1.0))
    ub = ((math.cos(eb["a"]), math.sin(eb["a"]), 0.0), (-math.sin(eb["a"]), math.cos(eb["a"]), 0.0), (0.0, 0.0, 1.0))
    d = [eb["p"][k] - ea["p"][k] for k in range(3)]
    melhor = None
    for ax in (ua[0], ua[1], ub[0], ub[1], (0.0, 0.0, 1.0)):
        ra = sum(ha[m] * abs(sum(ua[m][k] * ax[k] for k in range(3))) for m in range(3))
        rb = sum(hb[m] * abs(sum(ub[m][k] * ax[k] for k in range(3))) for m in range(3))
        dist = sum(d[k] * ax[k] for k in range(3))
        ov = ra + rb - abs(dist)
        if ov <= 0:
            return
        if melhor is None or ov < melhor[0] - 1e-9:
            melhor = (ov, ax if dist >= 0 else (-ax[0], -ax[1], -ax[2]))
    sep3(i, j, melhor[1], melhor[0])
    imp3(i, j, melhor[1], ELASTICIDADE, ATRITO)


def eixos_do_par(i, j):
    """eixos de teste do par e as sombras dos dois sólidos em cada um (em volta do próprio centro). Calculado uma vez:
    no 3D os corpos não giram durante a simulação, então só a distância entre os centros muda"""
    chave = (i, j)
    if chave not in PARES:
        A, B = est[i]["poli"], est[j]["poli"]
        cand = [(ax, 1e-9) for ax in A["normais"] + B["normais"]]
        if not (A["vertical"] and B["vertical"]):          # entre prismas em pé as arestas não criam eixos novos
            cand += [(ax, 1e-4) for u in A["arestas"] for w in B["arestas"] for ax in [unitario(vetorial(u, w))] if ax]          # em empate vale a face (empilha sem tremer)
        vistos, lista = set(), []
        for ax, folga in cand:
            k = (round(ax[0], 3), round(ax[1], 3), round(ax[2], 3))
            if k in vistos or (-k[0], -k[1], -k[2]) in vistos:
                continue
            vistos.add(k)
            pa = [esc3(v, ax) for v in A["v"]]
            pb = [esc3(v, ax) for v in B["v"]]
            lista.append((ax[0], ax[1], ax[2], max(pa) - min(pb), max(pb) - min(pa), folga))
        PARES[chave] = lista
    return PARES[chave]


def c3_poli_poli(i, j):
    """dois poliedros convexos: teste dos eixos separadores (normais das faces e, se algum for inclinado, produtos das arestas)"""
    ea, eb = est[i], est[j]
    dx, dy, dz = eb["p"][0] - ea["p"][0], eb["p"][1] - ea["p"][1], eb["p"][2] - ea["p"][2]
    if dx * dx + dy * dy + dz * dz >= (ea["poli"]["raio"] + eb["poli"]["raio"]) ** 2:
        return
    melhor, normal = 1e18, None
    for ax, ay, az_, fa, fb, folga in eixos_do_par(i, j):
        desl = dx * ax + dy * ay + dz * az_
        frente = fa - desl          # quanto falta para soltar empurrando j no sentido do eixo
        tras = fb + desl            # ... ou no sentido contrário
        if frente <= 0 or tras <= 0:
            return
        if frente <= tras:
            if frente < melhor - folga:
                melhor, normal = frente, (ax, ay, az_)
        elif tras < melhor - folga:
            melhor, normal = tras, (-ax, -ay, -az_)
    sep3(i, j, normal, melhor)
    imp3(i, j, normal, ELASTICIDADE, ATRITO)


def perto_no_poligono(p, pts, n):
    """ponto do polígono plano convexo (normal n) mais próximo de p"""
    h = esc3(vet(pts[0], p), n)
    q = (p[0] - h * n[0], p[1] - h * n[1], p[2] - h * n[2])
    fora = False
    for k in range(len(pts)):
        a, b = pts[k], pts[(k + 1) % len(pts)]
        if esc3(vetorial(vet(a, b), vet(a, q)), n) < -1e-12:
            fora = True
            break
    if not fora:
        return q
    melhor, d0 = None, 1e18
    for k in range(len(pts)):
        a, b = pts[k], pts[(k + 1) % len(pts)]
        ab = vet(a, b)
        t = max(0.0, min(1.0, esc3(vet(a, p), ab) / (esc3(ab, ab) or 1e-12)))
        c = (a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t)
        dist = esc3(vet(c, p), vet(c, p))
        if dist < d0:
            melhor, d0 = c, dist
    return melhor


def c3_poli_esf(ip, ie):
    """poliedro convexo × esfera: ponto do sólido mais próximo do centro da esfera"""
    e, P = est[ip], est[ip]["poli"]
    r = CORPOS[ie]["r"]
    c = vet(e["p"], est[ie]["p"])          # centro da esfera no sistema do sólido
    if esc3(c, c) >= (P["raio"] + r) ** 2:
        return
    lados = [(esc3(n, c) - k, f, n) for f, n, k in P["faces"]]
    maior = max(lados, key=lambda t: t[0])
    if maior[0] <= 0:          # centro da esfera dentro do sólido: sai pela face mais próxima
        n, ov = maior[2], r - maior[0]
    else:
        melhor, d0 = None, 1e18
        for s, f, nf in lados:
            if s > 0:
                q = perto_no_poligono(c, [P["v"][k] for k in f], nf)
                dist = esc3(vet(q, c), vet(q, c))
                if dist < d0:
                    melhor, d0 = q, dist
        dist = math.sqrt(d0)
        if dist >= r:
            return
        n, ov = unitario(vet(melhor, c)) or maior[2], r - dist
    sep3(ip, ie, n, ov)
    imp3(ip, ie, n, ELASTICIDADE, ATRITO)


def colisoes_3d():
    """colisões entre os corpos 3D: esferas, caixas e sólidos extrudados (caixas e sólidos fixos funcionam como paredes)"""
    for i in range(len(CORPOS)):
        for j in range(i + 1, len(CORPOS)):
            ci, cj = CORPOS[i], CORPOS[j]
            si, sj = ci["forma"] == "solido", cj["forma"] == "solido"
            bi, bj = ci["forma"] == "bloco" or si, cj["forma"] == "bloco" or sj
            if (ci["fixa"] and not bi) or (cj["fixa"] and not bj) or (ci["fixa"] and cj["fixa"]) or (i, j) in HASTES:
                continue
            if (si or sj) and bi and bj:
                c3_poli_poli(i, j)
            elif si:
                c3_poli_esf(i, j)
            elif sj:
                c3_poli_esf(j, i)
            elif bi and bj:
                c3_caixa_caixa(i, j)
            elif bi:
                c3_caixa_esf(i, j)
            elif bj:
                c3_caixa_esf(j, i)
            else:
                c3_esf_esf(i, j)


HASTES = set((min(s["a"], s["b"]), max(s["a"], s["b"])) for s in LIGACOES if s["modo"] == "haste")


def passo(h):
    F = forcas()
    for i, c in enumerate(CORPOS):
        if c["fixa"] or i == agarrado:
            continue
        e, m = est[i], V(c["m"])
        for k in range(3):
            e["v"][k] += F[i][k] / m * h
            e["p"][k] += e["v"][k] * h
        if DIM == 2 and c["forma"] == "bloco":          # bloco = corpo rígido: gira, tomba e assenta pelas faces
            e["w"] += TORQUE[i] / (m * (c["w"] ** 2 + c["h"] ** 2) / 12.0) * h          # torque das molas presas fora do centro
            e["w"] *= max(0.0, 1.0 - ARRASTO * h * 0.5)
            e["a"] += e["w"] * h
            if CHAO:
                bloco_chao(e, c)
            for ob in OBST:
                pts = ob["pts"] + ([ob["pts"][0]] if ob["fechado"] else [])
                for k in range(len(pts) - 1):
                    bloco_seg(e, c, pts[k], pts[k + 1], ob)
            continue
        if CHAO and e["p"][EIXO] < CHAO_Y + c["rg"]:
            e["p"][EIXO] = CHAO_Y + c["rg"]
            e["v"][EIXO] = -ELASTICIDADE * e["v"][EIXO]
            for k in range(3 if DIM == 3 else 2):
                if k != EIXO:
                    e["v"][k] *= max(0.0, 1.0 - ATRITO * h * 12)
        if DIM == 2:
            for ob in OBST:
                pts = ob["pts"] + ([ob["pts"][0]] if ob["fechado"] else [])
                for k in range(len(pts) - 1):
                    colide(e, c["r"], pts[k], pts[k + 1], ob, h)
    if COLISAO_CORPOS:
        if DIM == 2:
            colisoes_corpos()
        else:
            colisoes_3d()


def energia():
    t, G = 0.0, dirg()
    for i, c in enumerate(CORPOS):
        if c["fixa"]:
            continue
        t += 0.5 * V(c["m"]) * sum(x * x for x in est[i]["v"]) - V(c["m"]) * GRAVIDADE * sum(est[i]["p"][k] * G[k] for k in range(3))
        if c["forma"] == "bloco" and DIM == 2:
            t += 0.5 * V(c["m"]) * (c["w"] ** 2 + c["h"] ** 2) / 12.0 * est[i]["w"] ** 2
    for s in LIGACOES:
        d = math.sqrt(sum((est[s["b"]]["p"][k] - est[s["a"]]["p"][k]) ** 2 for k in range(3)))
        if s["modo"] != "corda" or d > V(s["l0"]):
            t += 0.5 * V(s["k"]) * (d - V(s["l0"])) ** 2
    return t


def para_tela(p):
    if DIM == 2:
        return LARGURA / 2 + p[0] * ESCALA * zoom, ALTURA - 60 - p[1] * ESCALA * zoom, 0.0
    a, e = math.radians(az), math.radians(el)
    ce, se = math.cos(e), math.sin(e)
    rt = (-math.sin(a), math.cos(a), 0.0)
    up = (-math.cos(a) * se, -math.sin(a) * se, ce)
    di = (math.cos(a) * ce, math.sin(a) * ce, se)
    s = ESCALA * 0.8 * zoom
    return (LARGURA / 2 + sum(p[k] * rt[k] for k in range(3)) * s, ALTURA * 0.6 - sum(p[k] * up[k] for k in range(3)) * s, sum(p[k] * di[k] for k in range(3)))


def luz(n):
    return 0.55 + 0.45 * max(0.0, n[0] * -0.35 + n[1] * -0.45 + n[2] * 0.82)


def cam_dir():
    a, e = math.radians(az), math.radians(el)
    return (math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))


FACES = (((0, 1, 3, 2), (0, 0, -1)), ((4, 5, 7, 6), (0, 0, 1)), ((0, 1, 5, 4), (0, -1, 0)), ((2, 3, 7, 6), (0, 1, 0)), ((0, 2, 6, 4), (-1, 0, 0)), ((1, 3, 7, 5), (1, 0, 0)))


def desenha_caixa(e, c):
    """bloco 3D: caixa com as faces visíveis iluminadas (a luz vem de cima)"""
    ca, sa = math.cos(e["a"]), math.sin(e["a"])
    hx, hy, hz = c["w"] / 2, c["d"] / 2, c["h"] / 2
    P = []
    for sz in (-1, 1):
        for sy in (-1, 1):
            for sx in (-1, 1):
                lx, ly = sx * hx, sy * hy
                P.append((e["p"][0] + lx * ca - ly * sa, e["p"][1] + lx * sa + ly * ca, e["p"][2] + sz * hz))
    di = cam_dir()
    vis = []
    for idx, n in FACES:
        nw = (n[0] * ca - n[1] * sa, n[0] * sa + n[1] * ca, n[2])
        if nw[0] * di[0] + nw[1] * di[1] + nw[2] * di[2] <= 0:
            continue
        pts = [para_tela(P[k]) for k in idx]
        vis.append((sum(q[2] for q in pts), [q[:2] for q in pts], luz(nw)))
    for _, pts, k in sorted(vis, key=lambda t: t[0]):
        pygame.draw.polygon(tela, tuple(min(255, int(v * k)) for v in c["cor"]), pts)
        pygame.draw.polygon(tela, (30, 30, 30), pts, 1)


def desenha_solido(e, c):
    """sólido extrudado: faces voltadas para a câmera, iluminadas"""
    P, di = e["poli"], cam_dir()
    vis = []
    for f, n, _ in P["faces"]:
        if esc3(n, di) <= 0:
            continue
        pts = [para_tela((e["p"][0] + P["v"][k][0], e["p"][1] + P["v"][k][1], e["p"][2] + P["v"][k][2])) for k in f]
        vis.append((sum(q[2] for q in pts) / len(pts), [q[:2] for q in pts], luz(n)))
    for _, pts, k in sorted(vis, key=lambda t: t[0]):
        pygame.draw.polygon(tela, tuple(min(255, int(v * k)) for v in c["cor"]), pts)
        pygame.draw.polygon(tela, (30, 30, 30), pts, 1)


def contorno_xy(pts):
    """envoltória convexa de pontos no plano (para a sombra)"""
    S = sorted(set(pts))
    if len(S) < 3:
        return S

    def meia(L):
        H = []
        for p in L:
            while len(H) > 1 and (H[-1][0] - H[-2][0]) * (p[1] - H[-2][1]) - (H[-1][1] - H[-2][1]) * (p[0] - H[-2][0]) <= 0:
                H.pop()
            H.append(p)
        return H[:-1]
    return meia(S) + meia(S[::-1])


def desenha_esfera(x, y, r, cor):
    pygame.draw.circle(tela, tuple(int(v * 0.68) for v in cor), (int(x), int(y)), r)
    pygame.draw.circle(tela, cor, (int(x - r * 0.18), int(y - r * 0.22)), max(1, int(r * 0.78)))
    pygame.draw.circle(tela, tuple(int(v + (255 - v) * 0.6) for v in cor), (int(x - r * 0.38), int(y - r * 0.42)), max(1, int(r * 0.28)))
    pygame.draw.circle(tela, (30, 30, 30), (int(x), int(y)), r, 1)


def sombra3(e, c):
    """sombra no chão (um pouco deslocada conforme a altura)"""
    z0 = CHAO_Y if CHAO else 0
    alt = max(0.0, e["p"][2] - c["rg"] - z0)
    dx, dy = 0.3 * alt, 0.18 * alt
    if c["forma"] == "solido":
        base = contorno_xy([(e["p"][0] + v[0], e["p"][1] + v[1]) for v in e["poli"]["v"]])
    elif c["forma"] == "bloco":
        ca, sa = math.cos(e["a"]), math.sin(e["a"])
        hx, hy = c["w"] / 2, c["d"] / 2
        base = [(e["p"][0] + lx * ca - ly * sa, e["p"][1] + lx * sa + ly * ca) for lx, ly in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))]
    else:
        base = [(e["p"][0] + c["r"] * math.cos(k * math.pi / 12), e["p"][1] + c["r"] * math.sin(k * math.pi / 12)) for k in range(24)]
    tom = min(240, 212 + int(alt * 6))
    pygame.draw.polygon(tela, (tom, tom, tom - 4), [para_tela((x + dx, y + dy, z0))[:2] for x, y in base])


def desenha():
    tela.fill((251, 251, 248))
    if DIM == 2:
        if CHAO:
            y0 = para_tela((0, CHAO_Y, 0))[1]
            pygame.draw.rect(tela, (232, 232, 228), (0, y0, LARGURA, ALTURA - y0))
            pygame.draw.line(tela, (120, 120, 115), (0, y0), (LARGURA, y0), 2)
            for hx in range(-20, LARGURA + 20, 14):
                pygame.draw.line(tela, (150, 150, 144), (hx + 10, y0), (hx, y0 + 10), 1)
    else:
        z0 = CHAO_Y if CHAO else 0
        for i in range(-5, 6):
            pygame.draw.line(tela, (220, 220, 216), para_tela((i, -5, z0))[:2], para_tela((i, 5, z0))[:2])
            pygame.draw.line(tela, (220, 220, 216), para_tela((-5, i, z0))[:2], para_tela((5, i, z0))[:2])
    if DIM == 2:
        for ob in OBST:
            pts = [para_tela((q[0], q[1], 0))[:2] for q in ob["pts"]]
            if ob["fechado"]:
                pts.append(pts[0])
            pygame.draw.lines(tela, (70, 70, 70), False, pts, 3)
            for a, b in zip(pts, pts[1:]):
                L = math.hypot(b[0] - a[0], b[1] - a[1]) or 1
                ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
                nx, ny = (-uy, ux) if ux >= 0 else (uy, -ux)
                if ny < 0:
                    nx, ny = -nx, -ny
                for i in range(int(L // 12)):
                    f = (i + 0.5) / max(1, int(L // 12))
                    x, y = a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f
                    pygame.draw.line(tela, (150, 150, 144), (x, y), (x + nx * 8 - ux * 6, y + ny * 8 - uy * 6), 1)
    for e, c in zip(est, CORPOS):
        if c["rastro"] and len(e["rastro"]) > 1:
            pygame.draw.lines(tela, tuple(min(255, int(v * 0.4 + 150)) for v in c["cor"]), False, [para_tela(q)[:2] for q in e["rastro"]], 1)
    if DIM == 3:
        for e, c in zip(est, CORPOS):
            if not c["fixa"]:
                sombra3(e, c)
    for s in LIGACOES:
        A, B = para_tela(est[s["a"]]["p"]), para_tela(est[s["b"]]["p"])
        if s["modo"] == "haste":
            pygame.draw.line(tela, (90, 98, 112), A[:2], B[:2], 4)
            continue
        if s["modo"] == "corda":
            pygame.draw.line(tela, (110, 100, 90), A[:2], B[:2], 2)
            continue
        L = math.hypot(B[0] - A[0], B[1] - A[1]) or 1
        n = max(4, int(L / 14))
        ux, uy = (B[0] - A[0]) / L, (B[1] - A[1]) / L
        pts = [A[:2]]
        for i in range(1, n):
            t = i / n
            sg = 1 if i % 2 else -1
            pts.append((A[0] + (B[0] - A[0]) * t - uy * 7 * sg, A[1] + (B[1] - A[1]) * t + ux * 7 * sg))
        pts.append(B[:2])
        pygame.draw.lines(tela, (90, 98, 112), False, pts, 2)
    for _, e, c in sorted(((para_tela(e["p"])[2], e, c) for e, c in zip(est, CORPOS)), key=lambda t: t[0]):
        x, y, _ = para_tela(e["p"])
        r = max(4, int(c["r"] * ESCALA * zoom * (0.8 if DIM == 3 else 1)))
        if c["fixa"]:
            pygame.draw.polygon(tela, c["cor"], [(x - r, y + r), (x + r, y + r), (x, y - r)])
        elif c["forma"] == "bloco":
            if DIM == 2:
                ca, sa = math.cos(e["a"]), math.sin(e["a"])
                cantos = ((-c["w"] / 2, -c["h"] / 2), (c["w"] / 2, -c["h"] / 2), (c["w"] / 2, c["h"] / 2), (-c["w"] / 2, c["h"] / 2))
                pts = [para_tela((e["p"][0] + lx * ca - ly * sa, e["p"][1] + lx * sa + ly * ca, 0))[:2] for lx, ly in cantos]
                pygame.draw.polygon(tela, c["cor"], pts)
                pygame.draw.polygon(tela, (30, 30, 30), pts, 1)
            else:
                desenha_caixa(e, c)
        elif c["forma"] == "solido":
            desenha_solido(e, c)
        elif DIM == 3:
            desenha_esfera(x, y, r, c["cor"])
        else:
            pygame.draw.circle(tela, c["cor"], (int(x), int(y)), r)
            pygame.draw.circle(tela, (30, 30, 30), (int(x), int(y)), r, 1)
        q = V(c["q"])
        if q:
            t = fonte.render("+" if q > 0 else "-", True, (255, 255, 255))
            tela.blit(t, (x - t.get_width() / 2, y - t.get_height() / 2))
    desenha_vetores()
    tela.blit(fonte.render("energia mecânica = %.2f J   %s" % (energia(), "(pausado)" if pausa else ""), True, (60, 60, 66)), (12, 10))
    tela.blit(fonte.render("clique num corpo para ver as grandezas dele · V A F W C: setas", True, (120, 120, 128)), (12, ALTURA - 26))


reinicia()
while True:
    dt = (1.0 / FPS_GRAV) if FPS_GRAV else min(relogio.tick(60) / 1000.0, 0.05)
    if FPS_GRAV:
        relogio.tick(0)
    for ev in pygame.event.get():
        if ev.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if ev.type == pygame.KEYDOWN:
            if ev.key == pygame.K_SPACE:   # pausa / continua
                pausa = not pausa
            if ev.key == pygame.K_r:       # reinicia a cena
                reinicia()
            if ev.key == pygame.K_v:       # setas de velocidade
                MOSTRA_V = 0 if MOSTRA_V else 1
            if ev.key == pygame.K_a:       # setas de aceleração
                MOSTRA_A = 0 if MOSTRA_A else 1
            if ev.key == pygame.K_f:       # setas de força
                MOSTRA_F = 0 if MOSTRA_F else 1
            if ev.key == pygame.K_w:       # setas de rotação
                MOSTRA_W = 0 if MOSTRA_W else 1
            if ev.key == pygame.K_c:       # componentes
                MOSTRA_COMP = 0 if MOSTRA_COMP else 1
        if ev.type == pygame.MOUSEWHEEL:
            zoom = max(0.3, min(4.0, zoom * (1.1 if ev.y > 0 else 1 / 1.1)))
        if ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            melhor, d0 = None, 1e9
            for i, e in enumerate(est):
                x, y, _ = para_tela(e["p"])
                d = math.hypot(ev.pos[0] - x, ev.pos[1] - y)
                if d < max(14, CORPOS[i]["r"] * ESCALA * zoom + 6) and d < d0 and not CORPOS[i]["fixa"]:
                    melhor, d0 = i, d
            escolhido = melhor
            agarrado = melhor if DIM == 2 else None
        if ev.type == pygame.MOUSEBUTTONUP:
            agarrado = None
        if ev.type == pygame.MOUSEMOTION and DIM == 3 and pygame.mouse.get_pressed()[0]:
            az -= ev.rel[0] * 0.5
            el = max(-89, min(89, el + ev.rel[1] * 0.5))
    mx, my = pygame.mouse.get_pos()
    if agarrado is not None and DIM == 2:
        est[agarrado]["p"][0] = (mx - LARGURA / 2) / (ESCALA * zoom)
        est[agarrado]["p"][1] = (ALTURA - 60 - my) / (ESCALA * zoom)
        est[agarrado]["v"] = [0.0, 0.0, 0.0]
        est[agarrado]["w"] = 0.0
    if not pausa:
        antes = [list(e["v"]) for e in est]
        for _ in range(SUBPASSOS):
            passo(dt / SUBPASSOS)
        for i, (e, v0) in enumerate(zip(est, antes)):   # aceleração medida (média suave: um choque não faz a seta piscar)
            e["ac"] = [0.0, 0.0, 0.0] if i == agarrado or dt <= 0 else [0.6 * e["ac"][k] + 0.4 * (e["v"][k] - v0[k]) / dt for k in range(3)]
        for e, c in zip(est, CORPOS):
            if c["rastro"]:
                e["rastro"].append(tuple(e["p"]))
                del e["rastro"][:-160]
    desenha()
    pygame.display.flip()
`;
  const CORE_MPL = `DURACAO = 6.0   # segundos simulados
FPS = 20


def principal():
    reinicia()
    h = 1.0 / FPS / SUBPASSOS
    quadros = []
    for _ in range(int(DURACAO * FPS)):
        for _ in range(SUBPASSOS):
            passo(h)
        quadros.append(([list(e["p"]) for e in est], [e["a"] for e in est]))
    xs = [p[0] for q in quadros for p in q[0]] + [c["x"] for c in CORPOS]
    ys = [p[1] for q in quadros for p in q[0]] + [c["y"] for c in CORPOS]
    zs = [p[2] for q in quadros for p in q[0]] + [c["z"] for c in CORPOS]
    xs += [q[0] for ob in OBST for q in ob["pts"]]
    ys += [q[1] for ob in OBST for q in ob["pts"]]
    fig = plt.figure(figsize=(6.4, 4.4), dpi=70)
    ax = fig.add_subplot(111, projection="3d") if DIM == 3 else fig.add_subplot(111)
    margem = 0.5

    def atualiza(i):
        ax.cla()
        P, A = quadros[i]
        if DIM == 3:
            ax.set_xlim(min(xs) - margem, max(xs) + margem)
            ax.set_ylim(min(ys) - margem, max(ys) + margem)
            ax.set_zlim(min(zs) - margem, max(zs) + margem)
        else:
            ax.set_xlim(min(xs) - margem, max(xs) + margem)
            ax.set_ylim(min(ys) - margem, max(ys) + margem)
            ax.set_aspect("equal")
            if CHAO:
                ax.axhline(CHAO_Y, color="0.5", lw=2)
            for ob in OBST:
                ax.plot([q[0] for q in ob["pts"]] + ([ob["pts"][0][0]] if ob["fechado"] else []), [q[1] for q in ob["pts"]] + ([ob["pts"][0][1]] if ob["fechado"] else []), color="0.3", lw=3)
        for s in LIGACOES:
            a, b = P[s["a"]], P[s["b"]]
            est_ = "-" if s["modo"] != "corda" else "--"
            if DIM == 3:
                ax.plot([a[0], b[0]], [a[1], b[1]], [a[2], b[2]], est_, color="0.35", lw=3 if s["modo"] == "haste" else 1.5)
            else:
                ax.plot([a[0], b[0]], [a[1], b[1]], est_, color="0.35", lw=3 if s["modo"] == "haste" else 1.5)
        for j, c in enumerate(CORPOS):
            cor = tuple(v / 255 for v in c["cor"])
            if DIM == 2 and c["forma"] == "bloco":
                ca, sa = math.cos(A[j]), math.sin(A[j])
                pts = [(P[j][0] + lx * ca - ly * sa, P[j][1] + lx * sa + ly * ca) for lx, ly in ((-c["w"] / 2, -c["h"] / 2), (c["w"] / 2, -c["h"] / 2), (c["w"] / 2, c["h"] / 2), (-c["w"] / 2, c["h"] / 2))]
                ax.add_patch(Polygon(pts, closed=True, facecolor=cor, edgecolor="k"))
                continue
            if DIM == 3 and not c["fixa"] and c["forma"] in ("bloco", "solido"):
                S = est[j]["poli"]
                faces = [[tuple(P[j][k] + S["v"][v][k] for k in range(3)) for v in f] for f, _, _ in S["faces"]]
                ax.add_collection3d(Poly3DCollection(faces, facecolors=[cor], edgecolors="k", linewidths=0.6))
                continue
            if DIM == 3:
                ax.scatter([P[j][0]], [P[j][1]], [P[j][2]], color=cor, s=60 + 400 * c["r"], marker="^" if c["fixa"] else "o")
            else:
                ax.scatter([P[j][0]], [P[j][1]], color=cor, s=60 + 800 * c["r"], marker="^" if c["fixa"] else "o", edgecolors="k")
        ax.set_title("t = %.2f s" % (i / FPS))

    ani = FuncAnimation(fig, atualiza, frames=len(quadros), interval=1000 / FPS)
    ani.save("simulacao.gif", writer=PillowWriter(fps=FPS))
    print("salvo: simulacao.gif")


principal()
`;
  /** código estático (TikZ e matplotlib) do estado da simulação num instante: d = {est:[{p,v}], az, el} vindo do programa em execução */
  function instantaneo(d) {
    const massas = E.objs.filter(o => o.tipo === 'massa'), idx = new Map(massas.map((m, i) => [m.id, i])), ligs = E.objs.filter(o => o.tipo === 'lig' && idx.has(o.a) && idx.has(o.b)), obs = E.dim === 2 ? E.objs.filter(o => o.tipo === 'obst') : [], ch = chaoObj(), d3 = E.dim === 3;
    const P = massas.map((m, i) => (d.est && d.est[i]) ? d.est[i].p : [m.x, m.y, m.z]);
    const az = (d.az === null || d.az === undefined ? E.vista.az : d.az) * Math.PI / 180, el = (d.el === null || d.el === undefined ? E.vista.el : d.el) * Math.PI / 180, ce = Math.cos(el), se = Math.sin(el);
    const C = { dir: [Math.cos(az) * ce, Math.sin(az) * ce, se], rt: [-Math.sin(az), Math.cos(az), 0], up: [-Math.cos(az) * se, -Math.sin(az) * se, ce] };
    const pr = p => (d3 ? [r3(dot(p, C.rt)), r3(dot(p, C.up))] : [r3(p[0]), r3(p[1])]), prof = p => dot(p, C.dir), esc3 = d3 ? 0.8 : 1;
    const cores = new Map(), nc = h => { h = (h || '#888888').toLowerCase(); if (h === '#000000') return 'black'; if (h === '#ffffff') return 'white'; if (!cores.has(h)) cores.set(h, 'ws' + (cores.size + 1)); return cores.get(h); };
    const pt = q => `(${q[0]},${q[1]})`, L = [];
    const xs = P.map(p => pr(p)[0]).concat(obs.flatMap(o => o.pts.map(q => q[0]))), x0 = Math.min(...xs, 0) - 1, x1 = Math.max(...xs, 0) + 1;
    if (!d3 && ch) { L.push(`\\draw[gray, thick] ${pt([r3(x0), ch.y0])} -- ${pt([r3(x1), ch.y0])};`); const h = []; for (let x = x0; x < x1; x += 0.25) h.push(`${pt([r3(x + 0.18), ch.y0])} -- ${pt([r3(x), r3(ch.y0 - 0.18)])}`); L.push('\\draw[gray] ' + h.join(' ') + ';'); }
    obs.forEach(o => { const N = o.fechado ? o.pts.concat([o.pts[0]]) : o.pts; L.push(`\\draw[line width=1.6pt, gray!70!black] ${N.map(q => pt([r3(q[0]), r3(q[1])])).join(' -- ')};`); });
    ligs.forEach(o => { const a = pr(P[idx.get(o.a)]), b = pr(P[idx.get(o.b)]); if (o.modo === 'haste') L.push(`\\draw[line width=2pt, gray!60!black] ${pt(a)} -- ${pt(b)};`); else if (o.modo === 'corda') L.push(`\\draw[dashed, brown!60!black] ${pt(a)} -- ${pt(b)};`); else { const Ln = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / Ln, uy = (b[1] - a[1]) / Ln, n = Math.max(4, Math.round(Ln / 0.25)), pts = [pt(a)]; for (let i = 1; i < n; i++) { const t = i / n, sg = i % 2 ? 1 : -1; pts.push(pt([r3(a[0] + (b[0] - a[0]) * t - uy * 0.1 * sg), r3(a[1] + (b[1] - a[1]) * t + ux * 0.1 * sg)])); } pts.push(pt(b)); L.push(`\\draw[gray!70!black] ${pts.join(' -- ')};`); } });
    massas.map((m, i) => ({ m, p: P[i], q: pr(P[i]), d: prof(P[i]), ang: (d.est && d.est[i] && typeof d.est[i].a === 'number') ? d.est[i].a * 180 / Math.PI : (m.ang || 0) })).sort((a, b) => a.d - b.d).forEach(({ m, q, ang }) => {
      const r = r3(m.forma === 'bloco' && !d3 ? 0 : m.r * esc3);
      if (!m.fixa && d3 && m.forma === 'solido') {
        const S = solidoMundo(m, P[massas.indexOf(m)]);
        S.faces.filter(f => dot(f.n, C.dir) > 0).map(f => ({ f, d: f.idx.reduce((s, k) => s + prof(S.V[k]), 0) / f.idx.length })).sort((a, b) => a.d - b.d)
          .forEach(({ f }) => L.push(`\\filldraw[fill=${nc(m.cor)}] ${f.idx.map(k => pt(pr(S.V[k]))).join(' -- ')} -- cycle;`));
        return;
      }
      if (m.fixa) L.push(`\\fill[gray!70!black] ${pt([r3(q[0] - m.r), r3(q[1] - m.r)])} -- ${pt([r3(q[0] + m.r), r3(q[1] - m.r)])} -- ${pt([q[0], r3(q[1] + m.r)])} -- cycle;`);
      else if (m.forma === 'bloco' && !d3) { const ca = Math.cos(ang * Math.PI / 180), sa = Math.sin(ang * Math.PI / 180), cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => pt([r3(q[0] + sx * m.w / 2 * ca - sy * m.h / 2 * sa), r3(q[1] + sx * m.w / 2 * sa + sy * m.h / 2 * ca)])); L.push(`\\filldraw[fill=${nc(m.cor)}] ${cs.join(' -- ')} -- cycle;`); }
      else L.push(`\\filldraw[fill=${nc(m.cor)}] ${pt(q)} circle (${r});`);
      if (m.q) L.push(`\\node[white] at ${pt(q)} {$${m.q > 0 ? '+' : '-'}$};`);
    });
    const defs = [...cores].map(([c, n]) => `  \\definecolor{${n}}{HTML}{${c.slice(1).toUpperCase()}}`);
    const tikz = ['\\begin{tikzpicture}[line join=round]', ...defs, ...L.map(l => '  ' + l), '\\end{tikzpicture}'].join('\n');
    const f = v => r3(v), arr = P.map(p => `(${f(p[0])}, ${f(p[1])}, ${f(p[2])})`).join(', ');
    const mpl = ['# Instantâneo da simulação (gerado pelo WTeX): salva instantaneo.png', 'import matplotlib', 'matplotlib.use("Agg")', 'import matplotlib.pyplot as plt', '', 'fig = plt.figure(figsize=(6.4, 4.4))', d3 ? "ax = fig.add_subplot(111, projection='3d')" : 'ax = fig.add_subplot(111)', `P = [${arr}]`, `cores = [${massas.map(m => JSON.stringify(m.cor)).join(', ')}]`, `raios = [${massas.map(m => f(m.r)).join(', ')}]`,
      `ligacoes = [${ligs.map(o => `(${idx.get(o.a)}, ${idx.get(o.b)}, ${JSON.stringify(o.modo)})`).join(', ')}]`,
      d3 ? 'for i, j, modo in ligacoes:\n    ax.plot([P[i][0], P[j][0]], [P[i][1], P[j][1]], [P[i][2], P[j][2]], color="0.35", lw=3 if modo == "haste" else 1.5)\nfor (x, y, z), c, r in zip(P, cores, raios):\n    ax.scatter([x], [y], [z], color=c, s=40 + 500 * r)' : 'for i, j, modo in ligacoes:\n    ax.plot([P[i][0], P[j][0]], [P[i][1], P[j][1]], "--" if modo == "corda" else "-", color="0.35", lw=3 if modo == "haste" else 1.5)\nfor (x, y, z), c, r in zip(P, cores, raios):\n    ax.scatter([x], [y], color=c, s=60 + 900 * r, edgecolors="k")'];
    if (!d3) { obs.forEach(o => { const N = o.fechado ? o.pts.concat([o.pts[0]]) : o.pts; mpl.push(`ax.plot([${N.map(q => f(q[0])).join(', ')}], [${N.map(q => f(q[1])).join(', ')}], color="0.3", lw=3)`); }); if (ch) mpl.push(`ax.axhline(${f(ch.y0)}, color="0.5", lw=2)`); mpl.push('ax.set_aspect("equal")'); } else mpl.push(`ax.view_init(elev=${f(el * 180 / Math.PI)}, azim=${f(az * 180 / Math.PI)})`);
    mpl.push("plt.savefig('instantaneo.png', dpi=130)", 'print("salvo: instantaneo.png")');
    return { tikz, mpl: mpl.join('\n') + '\n' };
  }
  const gera = () => codigo().replace('__AZ__', E.vista.az).replace('__EL__', E.vista.el);
  const geraMpl = () => codigo('mpl').replace('__AZ__', E.vista.az).replace('__EL__', E.vista.el);
  /** cena → vídeo (pygame sem janela, tempo fixo) → projeto novo no LRender */
  async function paraLRender() {
    if (!E.objs.some(o => o.tipo === 'massa' && !o.fixa) && !temMont()) return T.aviso('Coloque ao menos uma massa (não fixa) na cena.', 4000);
    const seg = 10, fps = 30; T.aviso('Gravando a simulação (' + seg + ' s)…', 60000);
    const r = await T.post('/api/wg/rodar', { codigo: gera(), modo: 'gravar', segundos: seg, fps }).catch(e => ({ ok: false, erro: e.message }));
    if (r.ok === false) return T.aviso('✖ ' + (r.erro || 'não consegui gravar'), 7000);
    let l = null; for (let i = 0; i < 240; i++) { await new Promise(x => setTimeout(x, 1000)); l = await (await fetch('/api/wg/log')).json(); if (!l.ativo) break; }
    const url = l && l.saida && l.saida.find(s => /\.mp4/i.test(decodeURIComponent(s)));
    if (!url) return T.aviso('✖ A gravação não gerou o vídeo (precisa do ffmpeg).', 8000);
    const arquivo = decodeURIComponent(url.split('arq=')[1]);
    const lr = await T.post('/api/lr/importar_video', { arquivo, nome: (E.nome || 'Simulação').replace(/[^\p{L}\p{N}\- ]+/gu, '').trim() || 'Simulação' }).catch(e => ({ erro: e.message }));
    if (!lr.ok) return T.aviso('✖ Editor de Vídeo: ' + (lr.erro || 'não consegui criar o projeto'), 8000);
    T.aviso('Cena enviada ao Editor de Vídeo como o projeto “' + lr.projeto + '”.', 5000); await T.formato('animacao'); if (T.animacao && T.animacao.abreLR) T.animacao.abreLR(lr.projeto);
  }

  /* ---------------------------------------------------------------- interface */
  const PAL = [
    ['Mecânica', [['massa', '●', 'Massa'], ['bloco', '▣', 'Bloco'], ['solido', '⬡', 'Sólido extrudado', 'sc-so3d'], ['fixo', '▲', 'Ponto fixo'], ['mola', '〰', 'Mola'], ['haste', '▬', 'Haste rígida'], ['corda', '⌇', 'Corda'], ['obst', '⟋', 'Obstáculo (linha)', 'sc-so2d'], ['rampa', '◢', 'Rampa', 'sc-so2d']]],
    ['Eletricidade e magnetismo', [['cargap', '⊕', 'Carga +'], ['cargam', '⊖', 'Carga −'], ['campoe', '↯', 'Campo elétrico'], ['campob', '⊗', 'Campo magnético']]],
    ['Ambiente', [['gravidade', '⬇', 'Gravidade'], ['ar', '🌬', 'Ar'], ['chao', '▭', 'Chão']]],
    ['Óptica: luz', [['op:raio', '➜', 'Raio (laser)', 'sc-so2d'], ['op:feixe', '⇉', 'Feixe paralelo', 'sc-so2d'], ['op:ponto', '✺', 'Fonte pontual', 'sc-so2d']]],
    ['Óptica: peças', [['op:espelho', '▌', 'Espelho plano', 'sc-so2d'], ['op:curvo', ')', 'Espelho esférico', 'sc-so2d'], ['op:lente', '⬮', 'Lente convergente', 'sc-so2d'], ['op:lented', '⬯', 'Lente divergente', 'sc-so2d'], ['op:bloco', '▭', 'Bloco de vidro', 'sc-so2d'], ['op:prisma', '△', 'Prisma', 'sc-so2d'], ['op:disco', '◯', 'Disco de vidro (gota)', 'sc-so2d'], ['op:anteparo', '┃', 'Anteparo', 'sc-so2d']]],
    ['Relatividade', [['op:massa', '⬤', 'Massa grande', 'sc-so2d']]],
    ['Circuitos CC', [['cR', '⏛', 'Resistor', 'sc-so2d'], ['cV', '⎓', 'Fonte de tensão', 'sc-so2d'], ['cI', 'Ⓘ', 'Fonte de corrente', 'sc-so2d'], ['cW', '─', 'Fio', 'sc-so2d'], ['cG', '⏚', 'Terra', 'sc-so2d']]],
    ['Treliças', [['tN', '◉', 'Nó', 'sc-so2d'], ['tB', '╱', 'Barra', 'sc-so2d'], ['tA1', '▲', 'Apoio fixo', 'sc-so2d'], ['tA2', '△', 'Apoio móvel', 'sc-so2d'], ['tC', '⬇', 'Carga', 'sc-so2d']]],
    ['Montagens prontas', [['m:pendulo', '⏲', 'Pêndulo'], ['m:duplo', '⛓', 'Pêndulo duplo'], ['m:ondas', '∿', 'Corda (ondas)'], ['m:cadeia', '⛬', 'Cadeia de molas'], ['m:incl', '◣', 'Plano inclinado', 'sc-so2d']]]
  ];
  root.innerHTML = `
    <div class="sc-esq">${PAL.map(([g, bs]) => `<details class="sc-sec" open><summary>${g}</summary>` + bs.map(([k, ic, nm, cl]) => `<button type="button" class="btn sm sc-f${k === 'sel' ? ' on' : ''} ${cl || ''}" data-f="${k}" title="${nm}"><b>${ic}</b> ${nm}</button>`).join('') + '</details>').join('')}</div>
    <div class="d3-meio">
      <div class="wf-ferr sc-barra"><span class="sc-modo"><button type="button" class="btn sc-f on" data-f="sel" title="Selecionar, mover e editar as peças" aria-label="Selecionar"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3l13 8-6 1.8L9.2 19z" fill="currentColor"/></svg></button><button type="button" class="btn sc-f" data-f="girar" title="Girar a vista 3D arrastando (também vale o botão direito do mouse)" aria-label="Girar a vista"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20.5 3.5v5h-5"/><ellipse cx="12" cy="12" rx="3" ry="1.3"/></svg></button></span><select class="campo sc-prontas" title="Cenas prontas"><option value="">Cena pronta…</option></select>
        <button type="button" class="btn sm" data-bid="desfaz" data-sc="desfaz" title="Desfazer">↶</button><button type="button" class="btn sm" data-bid="refaz" data-sc="refaz" title="Refazer">↷</button>
        <button type="button" class="btn sm" data-bid="mpl" data-sc="mpl" title="Gera uma animação matplotlib (GIF) desta cena: abre na aba Python">→ matplotlib</button><button type="button" class="btn sm" data-bid="lr" data-sc="lr" title="Grava a simulação em vídeo e cria um projeto no Editor de Vídeo para animar/narrar">→ Editor de Vídeo</button>
        <button type="button" class="btn sm primary" data-bid="roda" data-sc="roda" title="Gera o programa pygame e executa (os controles aparecem na lateral)">▶ Executar</button></div>
      <div class="d3-tela"><canvas class="d3-cv" tabindex="0"></canvas></div>
    </div>
    <div class="d3-div" title="Arraste para ajustar a largura"></div>
    <div class="de-lado d3-lado">
      <div class="de-ltabs"><button type="button" data-st="props" class="on">Propriedades</button><button type="button" data-st="ctl">Controles</button><button type="button" data-st="cod">Código</button></div>
      <div class="de-lp" data-sp="props"><div class="d3-lista sc-lista"></div><div class="sc-prop"></div></div>
      <div class="de-lp" data-sp="ctl" hidden><div class="sc-ctl"></div></div>
      <div class="de-lp" data-sp="cod" hidden><div class="de-tex-cab"><b>Programa pygame gerado</b><span class="grow"></span><button type="button" class="btn sm" data-sc="copia">Copiar</button><button type="button" class="btn sm" data-sc="paraPy">Abrir como Python</button></div><textarea class="de-tex sc-ta" readonly spellcheck="false"></textarea></div>
    </div>`;
    if (window.TexBarra) { const b = document.querySelector('.wf-ferr.sc-barra:not([data-barra])'); if (b) window.TexBarra.cria(b, { direita: true, grupos: [['desfaz', 'refaz'], ['mpl', 'lr'], ['roda']], sai: ['mpl', 'lr', 'refaz', 'desfaz'] }); }          // uma linha só: o que não couber vai para “⋯ Mais”
  cv = root.querySelector('.d3-cv'); ctx = cv.getContext('2d'); const $ = s => root.querySelector(s);
  (function () {          // grupos de peças com seta: só "Mecânica" aberto na primeira vez; o que você abrir/fechar fica guardado
    let st = {}; try { st = JSON.parse(localStorage.getItem('wtex_sc_sec') || '{}') || {}; } catch (e) { st = {}; }
    root.querySelectorAll('.sc-sec').forEach(d => { const nome = d.querySelector('summary').textContent.trim(); d.open = nome in st ? !!st[nome] : nome === 'Mecânica'; d.addEventListener('toggle', () => { st[nome] = d.open; try { localStorage.setItem('wtex_sc_sec', JSON.stringify(st)); } catch (e) { /* sem armazenamento */ } }); });
  })();
  montaCanvas(); resize.observe($('.d3-tela'));
  const IC_GIRAR = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 12a8 8 0 1 1-2.6-5.9"/><path d="M20.5 3.5v5h-5"/><ellipse cx="12" cy="12" rx="3" ry="1.3"/></svg>', IC_MOVER = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/></svg>';
  let ferrAnt = null;
  const ferrBtns = () => { if (ferrAnt !== ferr) { pendM = null; ferrAnt = ferr; } root.querySelectorAll('.sc-f').forEach(b => b.classList.toggle('on', b.dataset.f === ferr)); const g = root.querySelector('[data-f=girar]'); if (g && E) { g.innerHTML = E.dim === 3 ? IC_GIRAR : IC_MOVER; g.setAttribute('aria-label', E.dim === 3 ? 'Girar a vista' : 'Mover a vista'); g.title = E.dim === 3 ? 'Girar a vista 3D arrastando (também vale o botão direito do mouse)' : 'Mover a vista arrastando (também vale o botão direito do mouse)'; } if (cv) cv.style.cursor = ferr === 'girar' ? 'grab' : ''; };
  const icone = o => o.tipo === 'opt' ? T.wopt.ICONE[o.k] : o.tipo === 'lig' ? { mola: '〰', haste: '▬', corda: '⌇' }[o.modo] : o.tipo === 'massa' ? (o.fixa ? '▲' : o.q > 0 ? '⊕' : o.q < 0 ? '⊖' : o.forma === 'bloco' ? '▣' : o.forma === 'solido' ? '⬡' : '●') : { gravidade: '⬇', ar: '🌬', chao: '▭', campoe: '↯', campob: '⊗', obst: '⟋', cc: '⏛', ct: '⏚', tn: '◉', tb: '╱', ta: '▲', tc: '⬇' }[o.tipo];
  function lista() {
    $('.sc-lista').innerHTML = E.objs.length ? E.objs.map(o => `<div class="d3-it${o.id === sel ? ' on' : ''}" data-id="${o.id}"><span>${icone(o)}</span> ${esc(o.nome)}</div>`).join('') : '<div class="muted small" style="padding:6px">Cena vazia: use a barra de peças à esquerda e clique na área de desenho, ou escolha uma cena pronta.</div>';
  }
  const campoN = (k, rot, v, passo) => `<label class="de-l"><span>${rot}</span><input class="campo" type="number" step="${passo || 0.1}" data-pk="${k}" value="${v}" style="width:78px"></label>`;
  const linhaCtl = (o, k, rot, mn, mx, inner) => { const ch = famDe(o) + ':' + o.id + ':' + k, c = E.ctl[ch]; return `<div class="sc-ln">${inner}<label class="ck sc-ck" title="Marque para virar um controle deslizante na simulação"><input type="checkbox" data-ctl="${ch}" ${c ? 'checked' : ''}> controle</label>${c ? `<span class="sc-mm">de <input class="campo" type="number" data-cmin="${ch}" value="${c.min !== undefined ? c.min : mn}" style="width:58px"> a <input class="campo" type="number" data-cmax="${ch}" value="${c.max !== undefined ? c.max : mx}" style="width:58px"></span>` : ''}</div>`; };
  const SOLIDOS_PRONTOS = [['prisma', 'Prisma', 6, 1], ['cilindro', 'Cilindro', 20, 1], ['tronco', 'Tronco', 6, 0.5], ['piramide', 'Pirâmide', 4, 0], ['cone', 'Cone', 20, 0]];
  function solidoUI(o) {
    return `<div class="de-ac">${SOLIDOS_PRONTOS.map(([k, r]) => `<button type="button" class="btn sm" data-sc="solido" data-v="${k}">${r}</button>`).join('')}</div>`
      + campoN('n', 'lados (3 a 24)', o.n || 6, 1) + campoN('rp', 'raio da base (m)', o.rp || 0.4, 0.05) + campoN('h', 'altura z (m)', o.h, 0.05) + campoN('topo', 'escala do topo (1 prisma · 0 pirâmide)', o.topo === undefined ? 1 : o.topo, 0.1) + campoN('ang', 'giro em torno de z (°)', o.ang || 0, 5)
      + `<label class="de-l" title="Opcional: pares x,y separados por ponto e vírgula. Substituem o polígono regular. A figura precisa ser convexa."><span>Pontos da base</span><input class="campo" data-pk="pts" value="${esc(o.pts || '')}" size="22" placeholder="0,0; 0.8,0; 0,0.5"></label>`
      + (solidoLocal(o).concava ? '<div class="muted small">⚠ Os pontos não formam uma figura convexa: a simulação usa o contorno convexo em volta deles.</div>' : '')
      + '<div class="muted small">Como as caixas, o sólido gira só em torno do eixo z: desliza, empilha e bate nos outros corpos, mas não tomba.</div>';
  }
  function propsPainel() {
    const o = obj(sel), el = $('.sc-prop');
    if (!o) { el.innerHTML = `<div class="de-tit">Cena</div><label class="de-l"><span>Nome</span><input class="campo" data-gk="nome" value="${esc(E.nome)}" size="16"></label><label class="de-l" title="Os corpos batem uns nos outros (círculos e blocos); blocos fixos viram paredes. Automático: liga quando a cena tem blocos."><span>Colisão entre corpos</span><select class="campo" data-gk="colisao"><option value="auto" ${!E.colisao || E.colisao === 'auto' ? 'selected' : ''}>automática</option><option value="sim" ${E.colisao === 'sim' ? 'selected' : ''}>sempre</option><option value="nao" ${E.colisao === 'nao' ? 'selected' : ''}>nunca</option></select></label>${E.dim === 2 ? `<div class="muted small">Dica: com a ferramenta Mola/Haste, clique num ponto do <b>bloco</b> (fora do centro) para prender ali: a mola passa a girar o bloco.</div>` : `<div class="muted small">No 3D há esferas, caixas e sólidos extrudados (⬡). Caixas e sólidos giram só em torno do eixo z: deslizam, empilham e batem uns nos outros e nas esferas, mas não tombam.</div>`}<div class="muted small" style="margin-top:8px">Gravidade, ar, chão e campo elétrico são peças: escolha-as na barra à esquerda e clique onde quiser na tela. Selecione qualquer peça para editar e marcar “controle” nos valores que quer mexer durante a simulação.</div>`; return; }
    if (MONT_TIPOS.has(o.tipo)) { propsMont(o, el); return; }
    if (o.tipo === 'opt') { propsOptica(o, el); return; }
    const campos = CAMPOS[o.tipo].filter(([k]) => k !== 'w0').filter(([k]) => E.dim === 3 || !(k === 'fz' || k === 'ez' || (o.tipo === 'gravidade' && k === 'el') || (E.dim === 2 && (k === 'bx' || k === 'by')))), vals = campos.map(([k, rot, mn, mx]) => linhaCtl(o, k, o.nome + ': ' + rot, mn, mx, campoN(k, rot, o[k], k === 'az' || k === 'el' ? 5 : 0.1))).join('');
    const cab = `<div class="de-tit">${icone(o)} ${esc(o.nome)}</div>`, bt = '<div class="de-ac"><button type="button" class="btn sm" data-sc="del">Excluir</button></div>';
    if (o.tipo === 'massa') {
      el.innerHTML = cab + `<label class="de-l"><span>Nome</span><input class="campo" data-pk="nome" value="${esc(o.nome)}" size="14"></label>
        <div class="d3-sec">Posição inicial</div><div class="d3-pos">${campoN('x', 'x', o.x)}${campoN('y', 'y', o.y)}${E.dim === 3 ? campoN('z', 'z', o.z) : ''}</div>
        <div class="d3-sec" style="color:${T.wvet.COR.v}">Velocidade inicial (seta verde)</div><div class="d3-pos">${campoN('vx', 'vx', o.vx)}${campoN('vy', 'vy', o.vy)}${E.dim === 3 ? campoN('vz', 'vz', o.vz) : campoN('vmod', 'módulo', T.wvet.polar(o, 'v').mod) + campoN('vang', 'ângulo °', T.wvet.polar(o, 'v').ang, 5)}</div>
        ${o.fixa ? '' : (T.wvet.podeGirar(E, o) ? `<div class="d3-sec" style="color:${T.wvet.COR.w}">Rotação (arraste a bolinha ω)</div>` + linhaCtl(o, 'w0', o.nome + ': rotação inicial ω (rad/s)', -10, 10, campoN('w0', 'ω rad/s', o.w0 || 0, 0.5)) : '') + (E.dim === 2 ? `<div class="d3-sec" style="color:${T.wvet.COR.f}">Força aplicada (seta laranja)</div><div class="d3-pos">${campoN('fmod', 'módulo N', T.wvet.polar(o, 'f').mod, 0.5)}${campoN('fang', 'ângulo °', T.wvet.polar(o, 'f').ang, 5)}</div>` : '') + '<div class="d3-sec">Resultado agora</div><div class="sc-agora small"></div>'}
        <div class="d3-sec">Dimensões${E.dim === 2 ? ' (ou arraste as alças brancas na cena)' : ''}</div>${o.forma === 'bloco' && E.dim === 2 ? campoN('w', 'largura (m)', o.w, 0.05) + campoN('h', 'altura (m)', o.h, 0.05) + campoN('ang', 'ângulo (°) — gire também pela alça cinza', o.ang || 0, 5) + '<div class="de-ac"><button type="button" class="btn sm" data-sc="apoia" title="Gira o bloco para ficar paralelo ao obstáculo mais próximo e o apoia nele">⟂ Apoiar no obstáculo</button></div>' : eSolido(o) ? solidoUI(o) : o.forma === 'bloco' && E.dim === 3 ? campoN('w', 'largura x (m)', o.w, 0.05) + campoN('d', 'profundidade y (m)', o.d || o.w, 0.05) + campoN('h', 'altura z (m)', o.h, 0.05) + campoN('ang', 'giro em torno de z (°)', o.ang || 0, 5) : campoN('r', 'raio (m)', o.r, 0.02)}<div class="d3-sec">Valores</div>${vals}<label class="de-l"><span>Cor</span><input type="color" data-pk="cor" value="${o.cor}"></label>
        <label class="de-l"><span>Forma</span><select class="campo" data-pk="forma"><option value="circ" ${o.forma === 'circ' ? 'selected' : ''}>círculo</option><option value="bloco" ${o.forma === 'bloco' ? 'selected' : ''}>bloco</option>${E.dim === 3 ? `<option value="solido" ${o.forma === 'solido' ? 'selected' : ''}>sólido extrudado</option>` : ''}</select></label>
        <label class="de-l"><span>Ponto fixo</span><input type="checkbox" data-pk="fixa" ${o.fixa ? 'checked' : ''}></label><label class="de-l"><span>Deixar rastro</span><input type="checkbox" data-pk="rastro" ${o.rastro ? 'checked' : ''}></label>` + bt;
    } else if (o.tipo === 'lig') { const A = obj(o.a), B = obj(o.b); el.innerHTML = `<div class="de-tit">${icone(o)} ${esc(o.nome)} — liga ${esc(A ? A.nome : '?')} a ${esc(B ? B.nome : '?')}</div>` + (o.modo === 'haste' ? '<div class="muted small">Haste: ligação rígida (mola muito dura).</div>' : o.modo === 'corda' ? '<div class="muted small">Corda: só puxa quando esticada.</div>' : '') + vals + bt; }
    else if (o.tipo === 'obst') el.innerHTML = cab + `<div class="muted small">Polilinha de ${o.pts.length} ponto(s). Arraste os pontos brancos para reformar, o traço para mover tudo, Shift+clique no traço para acrescentar um ponto.</div>` + vals + `<label class="de-l"><span>Fechar (polígono)</span><input type="checkbox" data-pk="fechado" ${o.fechado ? 'checked' : ''}></label>` + bt;
    else el.innerHTML = cab + (o.tipo === 'gravidade' ? `<div class="muted small">Direção: ${E.dim === 2 ? 'ângulo em graus (−90° = para baixo, 0° = direita)' : 'ângulo no plano xy e elevação (elevação −90° = para baixo)'}</div>` : '') + vals + (o.tipo === 'chao' ? '' : `<div class="d3-sec">Posição do ícone</div><div class="d3-pos">${campoN('x', 'x', o.x)}${campoN('y', 'y', o.y)}</div>`) + bt;
  }
  function props() { propsPainel(); const o = obj(sel); if (o && o.tipo === 'massa') resumoVetores(o); }
  function propsOptica(o, el) {
    const passo = k => (k === 'rs' ? 0.05 : k === 'ang' ? 5 : k === 'n' && T.wopt.FONTES.has(o.k) ? 1 : k === 'n' ? 0.05 : k === 'disp' ? 0.01 : 0.1), op = T.wopt.opcoes(E);
    const vals = T.wopt.CAMPOS[o.k].map(([k, rot, mn, mx]) => linhaCtl(o, k, o.nome + ': ' + rot, mn, mx, campoN(k, rot, o[k], passo(k)))).join('');
    const rs = +o.rs || 0, gr = o.k === 'massa' ? `<div class="d3-sec">Efeitos desta massa</div><div class="small sc-agora">horizonte: r_s = ${r3(rs)} m<br>esfera de fótons: 1,5 r_s = ${r3(1.5 * rs)} m<br>raio da sombra: ${'2,60'} r_s = ${r3(T.wopt.CRITICO * rs)} m<br>relógio parado a 2 r_s: anda a 71% do ritmo de um distante<br>raio de luz que passa a 20 r_s: desvia 6,2°<div class="muted">Schwarzschild, sem rotação. Com duas ou mais massas, a soma é aproximada. O tamanho de r_s é de ilustração: o do Sol é de uns 3 km.</div></div>` : '';
    const luz = T.wopt.FONTES.has(o.k) ? `<label class="de-l"><span>Luz branca</span><input type="checkbox" data-pk="branca" ${o.branca ? 'checked' : ''} title="Solta as 7 cores juntas: num prisma elas se separam"></label>${o.branca ? '' : `<label class="de-l"><span>Cor</span><input type="color" data-pk="cor" value="${o.cor}"></label>`}` : '';
    const dica = { massa: 'A massa curva a luz (relatividade geral). Arraste o quadrado para mudar r_s, que é proporcional à massa. Raios que passam perto demais são capturados.', lente: 'Arraste o losango roxo para mudar o foco (passando para o outro lado, ela vira divergente).', curvo: 'O losango roxo é o foco F: arraste para mudar a curvatura (do outro lado: convexo).', bloco: 'O raio obedece à lei de Snell e sofre reflexão total quando o ângulo passa do crítico.', espelho: 'Arraste o quadrado para girar e esticar.', anteparo: 'Absorve a luz: use para ver onde ela chega.' }[o.k] || 'A alça cinza gira a peça (Shift: de 15 em 15°).';
    el.innerHTML = `<div class="de-tit">${T.wopt.ICONE[o.k]} ${esc(o.nome)}</div><label class="de-l"><span>Nome</span><input class="campo" data-pk="nome" value="${esc(o.nome)}" size="14"></label><div class="muted small">${dica}</div>
      <div class="d3-sec">Posição</div><div class="d3-pos">${campoN('x', 'x', o.x)}${campoN('y', 'y', o.y)}</div><div class="d3-sec">Valores</div>${vals}${luz}${gr}
      ${o.k === 'disco' ? `<label class="de-l"><span>Arco-íris</span><input type="checkbox" data-pk="iris" ${o.iris ? 'checked' : ''} title="Segue o caminho do arco-íris: o raio reflete uma vez dentro da gota antes de sair (a parte que atravessaria não é desenhada)"></label>` : ''}
      <div class="d3-sec">Na cena</div><label class="de-l"><span>Prolongamentos</span><input type="checkbox" data-opt="prol" ${op.prol ? 'checked' : ''} title="Continua os raios para trás depois de lentes e espelhos: é onde se vê a imagem virtual"></label><label class="de-l"><span>Eixos e focos</span><input type="checkbox" data-opt="focos" ${op.focos ? 'checked' : ''}></label>
      <div class="de-ac"><button type="button" class="btn sm" data-sc="del">Excluir</button></div>`;
  }
  function camposPos(menos) {          // as setas e os campos mostram sempre os mesmos números
    const o = obj(sel); if (!o) return; const poe = (k, v) => { const i = root.querySelector(`.sc-prop [data-pk="${k}"]`); if (i && v !== undefined && i !== menos) i.value = v; };
    ['x', 'y', 'z', 'w', 'h', 'r', 'ang', 'vx', 'vy', 'vz', 'fx', 'fy', 'fz', 'w0', 'L', 'f', 'R', 'lado', 'n', 'rs'].forEach(k => poe(k, o[k]));
    if (o.tipo === 'massa') { const v = T.wvet.polar(o, 'v'), f = T.wvet.polar(o, 'f'); poe('vmod', v.mod); poe('vang', v.ang); poe('fmod', f.mod); poe('fang', f.ang); resumoVetores(o); }
  }
  function resumoVetores(o) {
    const el = root.querySelector('.sc-prop .sc-agora'); if (!el || o.fixa) return;
    const a = T.wvet.aceleracoes(E, pontoLig).get(o.id) || [0, 0, 0], m = +o.m || 1, mod = v => Math.hypot(...v), dir = v => (E.dim === 2 && mod(v) > 1e-6 ? ` (${Math.round(Math.atan2(v[1], v[0]) * 180 / Math.PI)}°)` : '');
    el.innerHTML = `<span style="color:${T.wvet.COR.a}">aceleração a₀ = ${r3(+mod(a).toFixed(2))} m/s²${dir(a)}</span><br><span style="color:${T.wvet.COR.f}">força resultante = ${r3(+(mod(a) * m).toFixed(2))} N${dir(a)}</span><div class="muted small">No instante inicial, sem contar contatos com chão, obstáculos e outros corpos. Ao executar, a aceleração é medida na própria simulação.</div>`;
  }
  /** chaves das setas, sobre a área de desenho */
  function barraVetores() {
    const cx = root.querySelector('.d3-tela'); if (!cx) return;
    let b = cx.querySelector('.sc-vets');
    const op = T.wvet.opcoes(E), chave = JSON.stringify([op, E.dim]);
    if (b && b.dataset.estado === chave) { b.hidden = temMont() || temOptica(); return; }
    if (!b) {
      b = document.createElement('div'); b.className = 'sc-vets'; cx.appendChild(b);
      b.addEventListener('change', ev => { const k = ev.target.dataset.vet; if (!k) return; registra(); E.vet = Object.assign(T.wvet.opcoes(E), { [k]: k === 'esc' ? +ev.target.value : ev.target.checked }); desenha(); props(); mudou(); });
    }
    const ck = (k, rot, tit, cor) => `<label title="${tit}"${cor ? ` style="--c:${cor}"` : ''}><input type="checkbox" data-vet="${k}" ${op[k] ? 'checked' : ''}>${rot}</label>`;
    b.innerHTML = '<b>Vetores</b>' + ck('v', 'velocidade', 'Velocidade inicial: arraste a ponta da seta do corpo selecionado', T.wvet.COR.v) + ck('f', 'força', 'Força aplicada: arraste a ponta da seta (ao executar: força resultante)', T.wvet.COR.f)
      + ck('a', 'aceleração', 'Aceleração: consequência das forças (só leitura)', T.wvet.COR.a) + (E.dim === 2 ? ck('w', 'rotação', 'Rotação dos blocos: arraste a bolinha ω em volta do bloco', T.wvet.COR.w) : '') + ck('comp', 'x/y', 'Componentes da velocidade') + ck('val', 'valores', 'Escrever os valores em todas as setas (senão, só no selecionado)')
      + `<select data-vet="esc" title="Tamanho das setas">${[0.5, 1, 1.5, 2, 3].map(v => `<option value="${v}" ${+op.esc === v ? 'selected' : ''}>${v}×</option>`).join('')}</select>`;
    b.dataset.estado = chave; b.hidden = temMont() || temOptica();
  }
  const temOptica = () => E.objs.some(o => o.tipo === 'opt');
  function nomeCtl(ch) { const [, id, k] = ch.split(':'), o = obj(id); return (o ? o.nome : '?') + ': ' + ((o ? camposDe(o) : []).find(c => c[0] === k) || [0, k])[1]; }
  function controles() {
    const ls = Object.entries(E.ctl).filter(([ch]) => obj(ch.split(':')[1]));
    $('.sc-ctl').innerHTML = `<div class="muted small" style="margin-bottom:6px">Valores da cena marcados como controle (aparecem como sliders ao executar). Marque ou desmarque em Propriedades.</div>` + (ls.length ? ls.map(([ch, c]) => `<div class="sc-ln"><b>${esc(nomeCtl(ch))}</b><span class="sc-mm">de <input class="campo" type="number" data-cmin="${ch}" value="${c.min !== undefined ? c.min : ''}" style="width:60px"> a <input class="campo" type="number" data-cmax="${ch}" value="${c.max !== undefined ? c.max : ''}" style="width:60px"> <button type="button" class="btn sm" data-ctl-x="${ch}">✕</button></span></div>`).join('') : '<div class="muted small">Nenhum controle marcado ainda.</div>');
  }
  function tudo() { root.dataset.dim = E.dim; lista(); props(); desenha(); if (aba === 'ctl') controles(); if (aba === 'cod') $('.sc-ta').value = gera(); ferrBtns(); }

  root.addEventListener('click', ev => {
    const f = ev.target.closest('.sc-f'), it = ev.target.closest('.d3-it'), b = ev.target.closest('[data-sc]'), tb = ev.target.closest('[data-st]'), x = ev.target.closest('[data-ctl-x]');
    if (f) { if (desenhando) terminaObst(false); ferr = f.dataset.f; pend = null; ferrBtns(); desenha(); cv.focus(); }
    else if (it) { sel = it.dataset.id; tudo(); }
    else if (x) { delete E.ctl[x.dataset.ctlX]; tudo(); mudou(); }
    else if (tb) { aba = tb.dataset.st; root.querySelectorAll('[data-st]').forEach(y => y.classList.toggle('on', y === tb)); root.querySelectorAll('[data-sp]').forEach(y => { y.hidden = y.dataset.sp !== aba; }); tudo(); }
    else if (b) {
      const a = b.dataset.sc;
      if (a === 'solido') { const o = obj(sel), p = SOLIDOS_PRONTOS.find(x => x[0] === b.dataset.v); if (o && p) { registra(); o.n = p[2]; o.topo = p[3]; o.pts = ''; tudo(); mudou(); } }
      else if (a === 'apoia') { const o = obj(sel); registra(); if (!o || !apoiaNaRampa(o)) T.aviso('Não há obstáculo na cena para apoiar o bloco.', 3500); tudo(); mudou(); }
      else if (a === 'desfaz') desfaz(); else if (a === 'refaz') refaz(); else if (a === 'del') apaga();
      else if (a === 'copia') navigator.clipboard.writeText(gera()).then(() => T.aviso('Copiado.', 1500));
      else if (a === 'paraPy') T.desenho.ponte.paraPy(gera());
      else if (a === 'mpl') { if (temOptica()) return T.aviso('A óptica ainda não tem saída em matplotlib: use ▶ Executar.', 4500); if (!E.objs.some(o => o.tipo === 'massa' && !o.fixa) && !temMont()) return T.aviso('Coloque ao menos uma massa (não fixa) na cena.', 4000); T.desenho.ponte.paraPy(geraMpl()); T.aviso('Código matplotlib pronto: clique em ▶ Rodar na aba Python para gerar o GIF.', 6000); }
      else if (a === 'lr') { if (temOptica()) return T.aviso('A óptica ainda não vai para o Editor de Vídeo: use ▶ Executar e capture a imagem.', 4500); paraLRender(); }
      else if (a === 'roda') { if (temOptica() && !E.objs.some(o => o.tipo === 'opt' && T.wopt.FONTES.has(o.k))) return T.aviso('Coloque uma fonte de luz (raio, feixe ou fonte pontual) na cena.', 4000); if (!temOptica() && !E.objs.some(o => o.tipo === 'massa' && !o.fixa) && !temMont()) return T.aviso('Coloque ao menos uma massa (não fixa) na cena.', 4000); T.desenho.ponte.paraPygame(gera(), { origem: dim === 3 ? 'scn3' : 'scn2' }); }
    }
  });
  root.addEventListener('input', ev => {
    const i = ev.target, ck = i.closest('[data-ctl]'), gk = i.dataset.gk, pk = i.dataset.pk, cmin = i.dataset.cmin, cmax = i.dataset.cmax;
    if (i.dataset.opt) { registra(); E.optico = Object.assign(T.wopt.opcoes(E), { [i.dataset.opt]: i.checked }); desenha(); mudou(); return; }
    if (ck) { registra(); const ch = ck.dataset.ctl; if (ck.checked) E.ctl[ch] = {}; else delete E.ctl[ch]; props(); mudou(); return; }
    if (cmin !== undefined) { E.ctl[cmin].min = +i.value; mudou(); return; } if (cmax !== undefined) { E.ctl[cmax].max = +i.value; mudou(); return; }
    if (gk) { registra1(); E[gk] = i.value; mudou(); return; }
    if (/^[vf](mod|ang)$/.test(pk || '') && obj(sel)) {          // módulo e ângulo ⇄ componentes
      registra1(); const o = obj(sel), g = pk[0], num = k => +root.querySelector(`.sc-prop [data-pk="${g}${k}"]`).value || 0;
      T.wvet.dePolar(o, g, num('mod'), num('ang')); desenha(); camposPos(i); mudou(); return;
    }
    if (pk && obj(sel)) { registra1(); const o = obj(sel); o[pk] = i.type === 'checkbox' ? i.checked : (i.type === 'number' ? +i.value : i.value); if (pk === 'fixa' && o.fixa) o.rastro = false; if (/^[xyz]$/.test(pk) && o.tipo === 'massa') recalculaLigs(o); desenha(); if (pk === 'nome') lista(); if (pk === 'forma' || pk === 'fixa' || pk === 'branca') { lista(); props(); } else if (o.tipo === 'massa') camposPos(i); mudou(); }
  });
  let regOk = false; const registra1 = () => { if (!regOk) { registra(); regOk = true; setTimeout(() => { regOk = false; }, 1500); } };
  root.addEventListener('change', ev => { if (ev.target.classList.contains('sc-prontas') && ev.target.value) { cenaPronta(ev.target.value); ev.target.value = ''; } });
  (function () { const dv = $('.d3-div'), lat = $('.d3-lado'); let larg = +(localStorage.getItem('wtex_sc_lat') || 330); lat.style.width = larg + 'px'; dv.addEventListener('pointerdown', ev => { ev.preventDefault(); dv.setPointerCapture(ev.pointerId); const x0 = ev.clientX, v0 = larg; const mv = e => { larg = Math.max(230, Math.min(580, v0 - (e.clientX - x0))); lat.style.width = larg + 'px'; }; const up = () => { dv.removeEventListener('pointermove', mv); dv.removeEventListener('pointerup', up); try { localStorage.setItem('wtex_sc_lat', larg); } catch (e) { /* sem armazenamento */ } }; dv.addEventListener('pointermove', mv); dv.addEventListener('pointerup', up); }); })();

  /* ---------------------------------------------------------------- cenas prontas */
  const ctlDe = (o, k) => { E.ctl[famDe(o) + ':' + o.id + ':' + k] = {}; };
  const PRONTAS_DEF = [
    ['massa-mola', 'Massa-mola vertical', 2, () => { campo('gravidade', -4.2, 5, 0); const f = massa(0, 4, 0, { fixa: true }), m = massa(0, 2.2, 0), l = ligacao('mola', f.id, m.id); ctlDe(l, 'k'); ctlDe(m, 'm'); ctlDe(E.objs.find(o => o.tipo === 'gravidade'), 'g'); }],
    ['pendulo', 'Pêndulo simples', 2, () => { montagem('pendulo', 0, 4.2); ctlDe(E.objs.find(o => o.tipo === 'gravidade'), 'g'); }],
    ['duplo', 'Pêndulo duplo (caos)', 2, () => { montagem('duplo', -0.8, 4.2); ctlDe(E.objs.find(o => o.tipo === 'gravidade'), 'g'); }],
    ['ondas', 'Corda vibrante (ondas)', 2, () => { montagem('ondas', 0, 2.2); ctlDe(E.objs.find(o => o.tipo === 'lig'), 'k'); }],
    ['quica', 'Bola que quica', 2, () => { campo('gravidade', -4.2, 5, 0); const c = campo('chao', 0, 0, 0); const m = massa(-1, 4, 0); m.vx = 1.2; m.r = 0.25; ctlDe(c, 'e'); }],
    ['duas-cargas', 'Duas cargas (Coulomb)', 2, () => { const a = massa(-1.2, 2, 0, { q: 1, r: 0.25 }), b = massa(1.2, 2, 0, { q: 1, r: 0.25 }); a.fixa = true; a.cor = '#c62828'; b.vy = 0.8; ctlDe(b, 'q'); const e = campo('campoe', -4, 5, 0); ctlDe(e, 'ke'); }],
    ['dipolo', 'Carga em campo elétrico', 2, () => { campo('gravidade', -4.2, 5, 0).g = 0; const e = campo('campoe', -4, 5, 0); e.ey = 6; const q = massa(0, 0.6, 0, { q: 1, r: 0.2 }); campo('chao', 0, 0, 0); q.vx = 1.5; ctlDe(e, 'ey'); ctlDe(q, 'q'); }],
    ['acoplado', 'Blocos acoplados por molas', 2, () => { campo('gravidade', -4.2, 5, 0); const c = campo('chao', 0, 0, 0); c.e = 0.1; const f1 = massa(-3, 0.3, 0, { fixa: true }), a = massa(-1.4, 0.3, 0, { forma: 'bloco', w: 0.7, h: 0.5, r: 0.25, m: 2 }), b = massa(1.2, 0.3, 0, { forma: 'bloco', w: 0.7, h: 0.5, r: 0.25, m: 2 }), f2 = massa(3, 0.3, 0, { fixa: true }); ligacao('mola', f1.id, a.id); ligacao('mola', a.id, b.id); ligacao('mola', b.id, f2.id); a.vx = 1.5; ctlDe(c, 'mu'); }],
    ['rampa', 'Bola e bloco na rampa', 2, () => { campo('gravidade', -4.2, 5, 0); const o = obstaculo(0, 0, [[-3.5, 2.6], [1.5, 0.4], [3.8, 0.4]]); o.mu = 0.2; o.e = 0.3; massa(-2.9, 2.85, 0, { r: 0.22 }); apoiaNaRampa(massa(-1.7, 2.2, 0, { forma: 'bloco', w: 0.6, h: 0.4, m: 2 })); ctlDe(o, 'mu'); }],
    ['pista', 'Pista com obstáculos', 2, () => { campo('gravidade', -4.2, 5, 0); const o = obstaculo(0, 0, [[-4.5, 3], [-2.5, 1.2], [-1, 1.8], [0.5, 0.3], [2, 0.9], [4.5, 0.2]]); o.e = 0.6; massa(-4.2, 3.4, 0, { r: 0.2 }); ctlDe(o, 'e'); }],
    ['campo-b', 'Carga em campo magnético', 2, () => { const c = campo('campob', -4, 5, 0); c.bz = 1.5; const q = massa(-1, 1.5, 0, { q: 1, r: 0.2 }); q.vx = 2; ctlDe(c, 'bz'); ctlDe(q, 'q'); }],
    ['pendulo-elastico', 'Pêndulo elástico', 2, () => { campo('gravidade', -4.2, 5, 0); const f = massa(0, 4.2, 0, { fixa: true }), m = massa(1.2, 2.6, 0), l = ligacao('mola', f.id, m.id); l.k = 25; m.vx = 0.8; ctlDe(l, 'k'); }],
    ['bloco-atrito', 'Bloco freando no atrito', 2, () => { campo('gravidade', -4.2, 5, 0); const c = campo('chao', 0, 0, 0); c.mu = 0.5; c.e = 0.1; const b = massa(-3, 0.25, 0, { forma: 'bloco', w: 0.7, h: 0.5, m: 2 }); b.vx = 4; b.rastro = false; ctlDe(c, 'mu'); }],
    ['bungee', 'Bungee jumping (corda elástica)', 2, () => { campo('gravidade', -4.2, 5, 0); const c = campo('chao', 0, -1, 0); c.e = 0.3; const f = massa(0, 5, 0, { fixa: true }), m = massa(0, 4.6, 0, { r: 0.25, m: 2 }), l = ligacao('corda', f.id, m.id); l.l0 = 1.5; l.k = 40; l.c = 1; ctlDe(l, 'k'); ctlDe(l, 'l0'); }],
    ['carga-eq', 'Carga entre duas cargas fixas', 2, () => { const a = massa(-2, 2, 0, { q: 1, r: 0.22, fixa: true }), b = massa(2, 2, 0, { q: 1, r: 0.22, fixa: true }), c = massa(0.3, 2, 0, { q: 1, r: 0.18 }); a.cor = b.cor = '#c62828'; c.rastro = true; ctlDe(c, 'q'); ctlDe(campo('campoe', -4, 5, 0), 'ke'); }],
    ['helice-b3d', 'Hélice: carga em campo magnético (3D)', 3, () => { const c = campo('campob', -4, 5, 3); c.bz = 1.5; const q = massa(0, 0, 0.5, { q: 1, r: 0.2 }); q.vx = 2; q.vz = 0.8; ctlDe(c, 'bz'); }],
    ['mola3d', 'Massa-mola em 3D', 3, () => { const f = massa(0, 0, 3.5, { fixa: true }), m = massa(1.2, 0.8, 1.6), l = ligacao('mola', f.id, m.id); m.vx = 1.5; m.vy = -1; ctlDe(l, 'k'); campo('gravidade', -4.2, 5, 3); }],
    ['pendulo3d', 'Pêndulo esférico', 3, () => { campo('gravidade', -4.2, 5, 3); const f = massa(0, 0, 4, { fixa: true }), m = massa(1.6, 0, 2.6); ligacao('haste', f.id, m.id); m.vy = 2.2; }],
    ['cargas3d', 'Cargas em 3D', 3, () => { const a = massa(-1.5, 0, 1.5, { q: 1, r: 0.25, fixa: true }), b = massa(1.2, 0.2, 1.5, { q: 1, r: 0.25 }), c = massa(0, 1.5, 1.5, { q: -1, r: 0.25 }); void a; b.vy = 0.6; ctlDe(campo('campoe', -4, 5, 3), 'ke'); }],
    ['torre3d', 'Torre de blocos 3D atingida por uma esfera', 3, () => { campo('gravidade', -4.2, 5, 3); const c = campo('chao', 0, 0, 0); c.e = 0.1; c.mu = 0.15; [0, 1, 2, 3].forEach(i => massa(1.5, 0, 0.2 + i * 0.4, { forma: 'bloco', w: 0.6, d: 0.6, h: 0.4, r: 0.3, m: 1, rastro: false })); const b = massa(-3, 0.05, 0.36, { r: 0.35, m: 6, rastro: false }); b.vx = 9; ctlDe(b, 'm'); ctlDe(c, 'mu'); }],
    ['solidos3d', 'Sólidos extrudados: pilha de prismas atingida (3D)', 3, () => { campo('gravidade', -4.2, 5, 3); const c = campo('chao', 0, 0, 0); c.e = 0.1; c.mu = 0.15; const S = (nome, x, y, z, op) => { const o = massa(x, y, z, Object.assign({ forma: 'solido', n: 6, rp: 0.4, h: 0.4, d: 0.6, topo: 1, pts: '', r: 0.4, m: 1, rastro: false }, op)); o.nome = nome; return o; }; [0, 1, 2].forEach(i => S('Prisma ' + (i + 1), 1.2, 0, 0.2 + i * 0.4, {})); S('Pirâmide', 1.2, 0, 1.45, { n: 4, topo: 0, h: 0.5, rp: 0.35, cor: '#ef6c00' }); S('Cilindro', 1.5, 1.4, 0.3, { n: 16, h: 0.6, rp: 0.3, cor: '#2e7d32' }); S('Tronco', 0.4, -1.4, 0.25, { n: 8, topo: 0.5, h: 0.5, rp: 0.45, cor: '#6a1b9a' }); const b = massa(-3, 0.05, 0.36, { r: 0.35, m: 6, rastro: false }); b.vx = 10; ctlDe(b, 'm'); ctlDe(c, 'mu'); }],
    ['bloco3d', 'Bloco 3D deslizando no chão (atrito)', 3, () => { campo('gravidade', -4.2, 5, 3); const c = campo('chao', 0, 0, 0); c.e = 0.1; c.mu = 0.2; const b = massa(-3, -1, 0.25, { forma: 'bloco', w: 0.8, d: 0.5, h: 0.5, r: 0.4, m: 2, rastro: false }); b.vx = 5; b.vy = 1.5; b.ang = 25; ctlDe(c, 'mu'); }],
    ['torre', 'Torre de blocos atingida (colisão entre blocos)', 2, () => { campo('gravidade', -4.2, 5, 0); const c = campo('chao', 0, 0, 0); c.e = 0.1; c.mu = 0.3; [0, 1, 2, 3].forEach(i => massa(2.2, 0.2 + i * 0.4, 0, { forma: 'bloco', w: 0.5, h: 0.4, r: 0.2, m: 1 })); const b = massa(-3, 0.3, 0, { forma: 'bloco', w: 0.8, h: 0.6, r: 0.3, m: 4 }); b.vx = 7; ctlDe(b, 'm'); ctlDe(c, 'mu'); }],
    ['dominos', 'Dominós', 2, () => { campo('gravidade', -4.2, 5, 0); const c = campo('chao', 0, 0, 0); c.e = 0.1; c.mu = 0.7; for (let i = 0; i < 8; i++) { const d = massa(-2.2 + i * 0.55, 0.45, 0, { forma: 'bloco', w: 0.12, h: 0.9, r: 0.45, m: 0.5 }); if (i === 0) d.ang = -14; } ctlDe(c, 'mu'); }],
    ['mola-giro', 'Bloco preso por mola no canto (a mola gira o bloco)', 2, () => { campo('gravidade', -4.2, 5, 0); const f = massa(0, 4, 0, { fixa: true }), b = massa(0, 1.8, 0, { forma: 'bloco', w: 1.0, h: 0.3, r: 0.15, m: 2 }), l = ligacao('mola', f.id, b.id, null, [0.5, 0]); l.k = 40; l.c = 0.4; ctlDe(l, 'k'); ctlDe(b, 'm'); }]
  ];
  let opticas = null;
  const todasCenas = () => PRONTAS_DEF.concat(opticas || (opticas = T.wopt.cenas({ E: () => E, uid, controle: ctlDe })));
  function cenaPronta(id) { const p = todasCenas().find(x => x[0] === id); if (!p) return; registra(); const d = p[2]; E = novoE(d); dim = d; sel = null; p[3](); E.nome = p[1]; tudo(); mudou(); }
  const CAT_PRONTAS = { 'duas-cargas': 'Eletricidade e magnetismo', dipolo: 'Eletricidade e magnetismo', 'campo-b': 'Eletricidade e magnetismo', 'carga-eq': 'Eletricidade e magnetismo', cargas3d: 'Eletricidade e magnetismo', 'helice-b3d': 'Eletricidade e magnetismo', ondas: 'Ondas' };
  const prontasMenu = () => { const s = $('.sc-prontas'); s.innerHTML = '<option value="">Cena pronta…</option>' + ['Mecânica', 'Eletricidade e magnetismo', 'Ondas', 'Óptica', 'Relatividade'].map(cat => { const its = todasCenas().filter(p => p[2] === dim && (/^gr-/.test(p[0]) ? 'Relatividade' : /^op-/.test(p[0]) ? 'Óptica' : CAT_PRONTAS[p[0]] || 'Mecânica') === cat); return its.length ? `<optgroup label="${cat}">` + its.map(p => `<option value="${p[0]}">${esc(p[1])}</option>`).join('') + '</optgroup>' : ''; }).join(''); };

  function migra(d) {          // arquivos da versão 1 (gravidade/chão como números globais) → peças
    if (d.v >= 2) return d; const e = novoE(d.dim); Object.assign(e, { nome: d.nome, vista: d.vista || e.vista, ctl: {} }); const velho = d; E = e; dim = e.dim;
    if (velho.g) campo('gravidade', -4.2, 5, 0).g = velho.g; if (velho.b) campo('ar', -4.2, 3.6, 0).b = velho.b; if (velho.chao) { const c = campo('chao', 0, 0, 0); c.e = velho.e; c.mu = velho.mu; }
    const mapa = new Map(); (velho.objs || []).forEach(o => { if (o.tipo === 'massa') { const m = Object.assign({ q: 0, forma: 'circ' }, o); E.objs.push(m); mapa.set(o.id, m.id); } });
    (velho.objs || []).forEach(o => { if (o.tipo === 'mola') E.objs.push(Object.assign({}, o, { tipo: 'lig', modo: 'mola' })); }); return E;
  }
  function exporta() { return JSON.stringify(E || novoE(dim)); }
  function importa(s) { let d = null; try { d = JSON.parse(s); } catch (e) { /* vazio */ } if (d && Array.isArray(d.objs)) { E = d.v >= 2 ? Object.assign(novoE(d.dim), d) : migra(d); } else E = novoE(dim); dim = E.dim; sel = null; pend = null; hist = []; fut = []; prontasMenu(); tudo(); }
  function mostra(d) {
    if (!E) importa(JSON.stringify(novoE(d || 2)));
    else if (d && d !== E.dim) { ESC[E.dim] = E; E = ESC[d] || novoE(d); dim = d; sel = null; pend = null; mudou(); }
    prontasMenu(); setTimeout(tudo, 30);
  }
  T.wscn = { mostra, exporta, importa, aoMudar: cb => { aoMudarCb = cb; }, codigo: gera, instantaneo, codigoMpl: geraMpl, paraLRender, dim: () => (E ? E.dim : 2), estado: () => E, solido: solidoLocal };
})(window.WTeX);
