/* WTeX — Wgeometry, modo "📦 Desenho 3D" (.wd3): como o Desenho, mas no espaço. Pontos, segmentos, vetores e sólidos (cubo, caixa, esfera, cilindro, cone, pirâmide, plano)
   com câmera orbital; clique num objeto para selecionar, arraste para mover (Shift = vertical), edite posição, tamanho e estilo na lateral (Estilos · Códigos · Exportar).
   Exporta TikZ (projeção da vista atual, sem pacotes extras) e matplotlib 3D. Câmera como no matplotlib (azim/elev). */
(function (T) {
  'use strict';
  const root = document.querySelector('#p-desenho [data-p=d3]'); if (!root) return;
  const esc = T.esc, uid = () => Math.random().toString(36).slice(2, 8), r3 = v => Math.round(v * 1000) / 1000, num = v => String(r3(v));
  const TIPOS = {
    pt: { rot: 'Ponto', ic: '•', def: { r: 4 }, campos: [] },
    seg: { rot: 'Segmento', ic: '╱', def: { x2: 2, y2: 0, z2: 0 }, campos: [['x2', 'x final'], ['y2', 'y final'], ['z2', 'z final']] },
    vet: { rot: 'Vetor', ic: '↗', def: { dx: 2, dy: 1, dz: 1 }, campos: [['dx', 'Δx'], ['dy', 'Δy'], ['dz', 'Δz']] },
    cubo: { rot: 'Cubo', ic: '◻', def: { a: 2 }, campos: [['a', 'lado']] },
    caixa: { rot: 'Caixa', ic: '▭', def: { a: 3, b: 2, c: 1.5 }, campos: [['a', 'comprimento x'], ['b', 'largura y'], ['c', 'altura z']] },
    esfera: { rot: 'Esfera', ic: '●', def: { r: 1.2 }, campos: [['r', 'raio']] },
    cilindro: { rot: 'Cilindro', ic: '⬭', def: { r: 1, h: 2.5 }, campos: [['r', 'raio'], ['h', 'altura']] },
    cone: { rot: 'Cone', ic: '△', def: { r: 1.2, h: 2.5 }, campos: [['r', 'raio da base'], ['h', 'altura']] },
    piramide: { rot: 'Pirâmide', ic: '⛰', def: { a: 2.4, h: 2.5 }, campos: [['a', 'lado da base'], ['h', 'altura']] },
    plano: { rot: 'Plano', ic: '▱', def: { a: 4, b: 4, orient: 'xy' }, campos: [['a', 'tamanho 1'], ['b', 'tamanho 2']] },
    extrusao: { rot: 'Extrusão', ic: '⬡', def: { forma: 'poligono', n: 6, r: 1.1, h: 2, topo: 1, giro: 0, orient: 'xy', nx: 0, ny: 0, nz: 1, pts: '1,0; 0,1.2; -1,0; 0,-1.2' }, campos: [['r', 'raio da figura'], ['h', 'altura da extrusão'], ['topo', 'escala do topo (1 prisma · 0,5 tronco · 0 pirâmide)'], ['giro', 'giro da figura (°)']] },
    revolucao: { rot: 'Revolução', ic: '◍', def: { perfil: '0.2,0; 1.1,0.3; 0.8,1.3; 0.35,2.1; 0.1,2.4', n: 32, giro: 0 }, campos: [['giro', 'giro (°)']] },
    texto: { rot: 'Texto', ic: 'T', def: { texto: 'A' }, campos: [] }
  };
  let selFace = null, marcados = new Set(), E = null, cv, ctx, aoMudarCb = null, sel = null, arr = null, hist = [], fut = [], itens = [], aba = 'estilos', EXP = null, areaCopia = null, colagens = 0;

  const novoE = () => ({ plano: 'xy', cam: { az: -55, el: 25, zoom: 1 }, eixos: true, grade: true, estilo: { stroke: '#1d1f24', fill: '#4a8cff', fop: 0.75, w: 1, dash: '' }, objs: [] });
  function cria(tipo, extra) {
    const n = E.objs.filter(o => o.tipo === tipo).length;
    const o = Object.assign({ id: uid(), tipo, nome: TIPOS[tipo].rot + ' ' + (n + 1), x: (n % 3) - 1, y: Math.floor(n / 3) % 3 - 1, z: tipo === 'pt' || tipo === 'seg' || tipo === 'vet' || tipo === 'texto' ? 0.5 : 0 }, E.estilo, TIPOS[tipo].def, extra || {});
    if (tipo === 'extrusao') o.orient = (E.plano && E.plano !== 'normal') ? E.plano : 'xy';
    if (/^(caixa|cubo|esfera)$/.test(tipo)) o.z = (tipo === 'caixa' ? o.c : tipo === 'cubo' ? o.a : o.r) / 2 + (tipo === 'esfera' ? o.r / 2 : 0);
    E.objs.push(o); return o;
  }
  const snap = () => JSON.stringify(E);
  function registra() { hist.push(snap()); if (hist.length > 60) hist.shift(); fut = []; }
  function desfaz() { if (!hist.length) return; fut.push(snap()); E = JSON.parse(hist.pop()); if (!E.objs.some(o => o.id === sel)) sel = null; marcados = new Set(); tudo(); mudou(); }
  function refaz() { if (!fut.length) return; hist.push(snap()); E = JSON.parse(fut.pop()); if (!E.objs.some(o => o.id === sel)) sel = null; marcados = new Set(); tudo(); mudou(); }
  const mudou = () => { if (aoMudarCb) aoMudarCb(); };
  const obj = id => E.objs.find(o => o.id === id);

  /* ---------------------------------------------------------------- geometria */
  const cor3 = (c, f) => { const h = (c || '#888888').replace('#', ''); const v = [0, 2, 4].map(i => Math.max(0, Math.min(255, Math.round(parseInt(h.slice(i, i + 2), 16) * f)))); return v; };
  /* ---- plano de trabalho e figuras planas (extrusão) ---- */
  const unit = v => { const l = Math.hypot(...v) || 1; return v.map(k => k / l); };
  const cruz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  /** base do plano onde a figura é desenhada: u, v no plano e n = direção da extrusão */
  function planoDe(o) {
    const k = o.orient || 'xy';
    if (k === 'xz') return { u: [1, 0, 0], v: [0, 0, 1], n: [0, 1, 0] };
    if (k === 'yz') return { u: [0, 1, 0], v: [0, 0, 1], n: [1, 0, 0] };
    if (k === 'normal') { const n = unit([+o.nx || 0, +o.ny || 0, o.nz === undefined || (+o.nx || +o.ny || +o.nz) ? (+o.nz || 0) : 1]); const a = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], u = unit(cruz(a, n)); return { u, v: cruz(n, u), n }; }
    return { u: [1, 0, 0], v: [0, 1, 0], n: [0, 0, 1] };
  }
  /** pontos [u, v] da figura plana: polígono regular, círculo ou lista de pontos, com giro */
  function figura2D(o) {
    let P;
    if (o.forma === 'circulo') P = Array.from({ length: 40 }, (_, i) => [o.r * Math.cos(2 * Math.PI * i / 40), o.r * Math.sin(2 * Math.PI * i / 40)]);
    else if (o.forma === 'pontos') { P = String(o.pts || '').split(';').map(s => s.trim().split(/[\s,]+/).map(Number)).filter(q => q.length >= 2 && q.every(isFinite)).map(q => [q[0], q[1]]); }
    if (!P || P.length < 3) { const n = Math.max(3, Math.min(60, Math.round(o.n || 6))); P = Array.from({ length: n }, (_, i) => [o.r * Math.cos(2 * Math.PI * i / n), o.r * Math.sin(2 * Math.PI * i / n)]); }
    const g = (o.giro || 0) * Math.PI / 180, c = Math.cos(g), s = Math.sin(g);
    return P.map(([u, v]) => [u * c - v * s, u * s + v * c]);
  }
  const NOME_FACE = { 'x-': 'face x−', 'x+': 'face x+', 'y-': 'face y−', 'y+': 'face y+', 'z-': 'face z− (baixo)', 'z+': 'face z+ (cima)', base: 'base', topo: 'topo', face: 'face' };
  const nomeFace = k => NOME_FACE[k] || (/^lado/.test(k) ? 'lado ' + (+k.slice(4) + 1) : k);
  function poligonos(o) {
    const { x, y, z } = o, P = [];
    const quad = (a, b, c, d, f) => P.push({ p: [a, b, c, d], face: f }), tri = (a, b, c, f) => P.push({ p: [a, b, c], face: f });
    if (o.tipo === 'caixa' || o.tipo === 'cubo') {
      const A = o.a / 2, B = (o.tipo === 'cubo' ? o.a : o.b) / 2, C = (o.tipo === 'cubo' ? o.a : o.c) / 2, v = (i, j, k) => [x + i * A, y + j * B, z + k * C];
      quad(v(-1, -1, -1), v(1, -1, -1), v(1, 1, -1), v(-1, 1, -1), 'z-'); quad(v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1), 'z+');
      quad(v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1), 'y-'); quad(v(-1, 1, -1), v(1, 1, -1), v(1, 1, 1), v(-1, 1, 1), 'y+');
      quad(v(-1, -1, -1), v(-1, 1, -1), v(-1, 1, 1), v(-1, -1, 1), 'x-'); quad(v(1, -1, -1), v(1, 1, -1), v(1, 1, 1), v(1, -1, 1), 'x+');
    } else if (o.tipo === 'cilindro' || o.tipo === 'cone') {
      const N = 28, ring = (zz, rr) => Array.from({ length: N }, (_, i) => [x + rr * Math.cos(2 * Math.PI * i / N), y + rr * Math.sin(2 * Math.PI * i / N), zz]);
      const base = ring(z, o.r), topo = o.tipo === 'cilindro' ? ring(z + o.h, o.r) : null;
      P.push({ p: base, face: 'base' });
      if (topo) { P.push({ p: topo, face: 'topo' }); for (let i = 0; i < N; i++) quad(base[i], base[(i + 1) % N], topo[(i + 1) % N], topo[i], 'lado' + i); }
      else for (let i = 0; i < N; i++) tri(base[i], base[(i + 1) % N], [x, y, z + o.h], 'lado' + i);
    } else if (o.tipo === 'piramide') {
      const A = o.a / 2, b = [[x - A, y - A, z], [x + A, y - A, z], [x + A, y + A, z], [x - A, y + A, z]], ap = [x, y, z + o.h];
      P.push({ p: b, face: 'base' }); for (let i = 0; i < 4; i++) tri(b[i], b[(i + 1) % 4], ap, 'lado' + i);
    } else if (o.tipo === 'extrusao') {          // figura plana no plano de trabalho + altura na direção normal; escala do topo: 1 prisma/cilindro, <1 tronco, 0 pirâmide/cone
      const F = planoDe(o), pts = figura2D(o), N = pts.length, h = +o.h || 0, s = o.topo === undefined ? 1 : +o.topo;
      const c = [pts.reduce((a, q) => a + q[0], 0) / N, pts.reduce((a, q) => a + q[1], 0) / N];
      const at = (u, v, tt) => [x + F.u[0] * u + F.v[0] * v + F.n[0] * tt, y + F.u[1] * u + F.v[1] * v + F.n[1] * tt, z + F.u[2] * u + F.v[2] * v + F.n[2] * tt];
      const B = pts.map(q => at(q[0], q[1], 0)), Tp = pts.map(q => at(c[0] + (q[0] - c[0]) * s, c[1] + (q[1] - c[1]) * s, h));
      P.push({ p: B, face: 'base' });
      if (s > 1e-6) { P.push({ p: Tp, face: 'topo' }); for (let i = 0; i < N; i++) quad(B[i], B[(i + 1) % N], Tp[(i + 1) % N], Tp[i], 'lado' + i); }
      else { const ap = at(c[0], c[1], h); for (let i = 0; i < N; i++) tri(B[i], B[(i + 1) % N], ap, 'lado' + i); }
    } else if (o.tipo === 'revolucao') {          // perfil (raio, altura) girado em torno do eixo z
      const perfil = String(o.perfil || '').split(';').map(s => s.trim().split(/[\s,]+/).map(Number)).filter(q => q.length >= 2 && q.every(isFinite) && q[0] >= 0), Nn = Math.max(6, Math.min(72, Math.round(o.n || 32))), g0 = (o.giro || 0) * Math.PI / 180;
      const ring = q => Array.from({ length: Nn }, (_, i) => [x + q[0] * Math.cos(g0 + 2 * Math.PI * i / Nn), y + q[0] * Math.sin(g0 + 2 * Math.PI * i / Nn), z + q[1]]);
      if (perfil.length >= 2) {
        const R = perfil.map(ring);
        if (perfil[0][0] > 1e-6) P.push({ p: R[0], face: 'base' });
        for (let k = 0; k + 1 < R.length; k++) for (let i = 0; i < Nn; i++) quad(R[k][i], R[k][(i + 1) % Nn], R[k + 1][(i + 1) % Nn], R[k + 1][i], 'lado' + k);
        if (perfil[perfil.length - 1][0] > 1e-6) P.push({ p: R[R.length - 1], face: 'topo' });
      }
    } else if (o.tipo === 'plano') {
      const a = o.a / 2, b = o.b / 2;
      P.push({ face: 'face', p: o.orient === 'xz' ? [[x - a, y, z - b], [x + a, y, z - b], [x + a, y, z + b], [x - a, y, z + b]] : o.orient === 'yz' ? [[x, y - a, z - b], [x, y + a, z - b], [x, y + a, z + b], [x, y - a, z + b]] : [[x - a, y - b, z], [x + a, y - b, z], [x + a, y + b, z], [x - a, y + b, z]] });
    }
    if (o.rx || o.ry || o.rz) {          // giro em torno do ponto de posição do objeto: primeiro x, depois y, depois z
      const f = d => (d || 0) * Math.PI / 180, cx = Math.cos(f(o.rx)), sx = Math.sin(f(o.rx)), cy = Math.cos(f(o.ry)), sy = Math.sin(f(o.ry)), cz = Math.cos(f(o.rz)), sz = Math.sin(f(o.rz));
      const g = v => { let a = v[0] - x, b = v[1] - y, c = v[2] - z, t1 = b * cx - c * sx; c = b * sx + c * cx; b = t1; t1 = a * cy + c * sy; c = -a * sy + c * cy; a = t1; t1 = a * cz - b * sz; b = a * sz + b * cz; a = t1; return [x + a, y + b, z + c]; };
      P.forEach(q => { q.p = q.p.map(g); });
    }
    if (o.mx || o.my || o.mz) {          // espelhado: reflexão em torno do ponto de posição (vale para qualquer sólido, inclusive extrusão e revolução)
      P.forEach(q => { q.p = q.p.map(v => [o.mx ? 2 * x - v[0] : v[0], o.my ? 2 * y - v[1] : v[1], o.mz ? 2 * z - v[2] : v[2]]); });
    }
    P.forEach(q => { const [a, b, c] = q.p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; q.n = n.map(k => k / l); });
    return P;
  }
  function vista() {
    const az = E.cam.az * Math.PI / 180, el = E.cam.el * Math.PI / 180, ce = Math.cos(el), se = Math.sin(el);
    return { dir: [Math.cos(az) * ce, Math.sin(az) * ce, se], rt: [-Math.sin(az), Math.cos(az), 0], up: [-Math.cos(az) * se, -Math.sin(az) * se, ce] };
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  function proj(p, V) { return { X: dot(p, V.rt), Y: dot(p, V.up), d: dot(p, V.dir) }; }
  /** lista de itens desenháveis em coordenadas "de mundo projetado" (X, Y em unidades), do mais longe ao mais perto */
  function montaItens() {
    const V = vista(), L = [], luz = [0.4, -0.5, 0.78];
    E.objs.forEach(o => {
      if (o.oculto) return;
      const pr = p => proj(p, V), base = { id: o.id, o };
      if (o.tipo === 'pt') { const q = pr([o.x, o.y, o.z]); L.push(Object.assign(base, { k: 'pt', X: q.X, Y: q.Y, d: q.d })); }
      else if (o.tipo === 'texto') { const q = pr([o.x, o.y, o.z]); L.push(Object.assign(base, { k: 'txt', X: q.X, Y: q.Y, d: q.d })); }
      else if (o.tipo === 'seg' || o.tipo === 'vet') { const a = pr([o.x, o.y, o.z]), b = pr(o.tipo === 'seg' ? [o.x2, o.y2, o.z2] : [o.x + o.dx, o.y + o.dy, o.z + o.dz]); L.push(Object.assign(base, { k: 'lin', a, b, d: (a.d + b.d) / 2, seta: o.tipo === 'vet' })); }
      else if (o.tipo === 'esfera') { const q = pr([o.x, o.y, o.z]); L.push(Object.assign(base, { k: 'esf', X: q.X, Y: q.Y, d: q.d, r: o.r })); }
      else poligonos(o).forEach(q => { const pts = q.p.map(pr), d = pts.reduce((s, t) => s + t.d, 0) / pts.length; L.push(Object.assign({}, base, { k: 'poly', pts, d, luz: Math.abs(dot(q.n, luz)), q, face: q.face })); });
    });
    L.sort((a, b) => a.d - b.d); return L;
  }

  /* ---------------------------------------------------------------- seleção múltipla e grupos (Ctrl+clique marca mais de um) */
  const SOLIDOS = /^(caixa|cubo|cilindro|cone|piramide|extrusao|revolucao|plano)$/;
  /** objetos em que as ações valem: os marcados; senão o grupo do selecionado; senão só o selecionado */
  function selecionados() {
    if (marcados.size > 1) return E.objs.filter(o => marcados.has(o.id));
    const o = obj(sel); if (!o) return [];
    return o.grupo ? E.objs.filter(x => x.grupo === o.grupo) : [o];
  }
  /** depois de copiar ou espelhar, todos continuam selecionados; só dispensa as marcas quando um único grupo já cobre tudo */
  function mantemMarcados(L) { const g = L[0].grupo; marcados = L.length > 1 && !(g && L.every(o => o.grupo === g)) ? new Set(L.map(o => o.id)) : new Set(); }
  const naSelecao = id => (marcados.size > 1 ? marcados.has(id) : id === sel || (!!(obj(sel) || {}).grupo && (obj(id) || {}).grupo === obj(sel).grupo));
  /** Ctrl+clique: põe ou tira o objeto (com o grupo dele) da seleção */
  function marca(id) {
    const o = obj(id); if (!o) return;
    if (marcados.size < 2) marcados = new Set(selecionados().map(x => x.id));
    const turma = (o.grupo ? E.objs.filter(x => x.grupo === o.grupo) : [o]).map(x => x.id), tinha = turma.every(i => marcados.has(i));
    turma.forEach(i => { if (tinha) marcados.delete(i); else marcados.add(i); });
    sel = tinha ? ([...marcados][0] || null) : id; selFace = null;
    if (marcados.size < 2) marcados = new Set();
  }
  function agrupa() { const L = selecionados(); if (L.length < 2) return T.aviso('Marque dois ou mais objetos com Ctrl+clique (no desenho ou na lista) e agrupe.', 3500); registra(); const g = 'g' + uid(); L.forEach(o => { o.grupo = g; }); marcados = new Set(); tudo(); mudou(); T.aviso(L.length + ' objetos agrupados: agora se movem, giram e são copiados juntos.', 2800); }
  function desagrupa() { const L = selecionados().filter(o => o.grupo); if (!L.length) return; registra(); L.forEach(o => { delete o.grupo; }); marcados = new Set(); tudo(); mudou(); T.aviso('Grupo desfeito.', 1500); }

  /* ---- giro: a alça gira em torno de um eixo do MUNDO; o resultado volta aos ângulos do objeto (primeiro x, depois y, depois z) */
  const RAD = Math.PI / 180;
  const matEixo = (k, a) => { const c = Math.cos(a * RAD), s = Math.sin(a * RAD); return k === 'x' ? [[1, 0, 0], [0, c, -s], [0, s, c]] : k === 'y' ? [[c, 0, s], [0, 1, 0], [-s, 0, c]] : [[c, -s, 0], [s, c, 0], [0, 0, 1]]; };
  const matVezes = (A, B) => A.map(l => [0, 1, 2].map(j => l[0] * B[0][j] + l[1] * B[1][j] + l[2] * B[2][j]));
  const matVet = (A, v) => A.map(l => l[0] * v[0] + l[1] * v[1] + l[2] * v[2]);
  const matDe = o => matVezes(matEixo('z', o.rz || 0), matVezes(matEixo('y', o.ry || 0), matEixo('x', o.rx || 0)));
  function angulos(R) {
    const sy = Math.max(-1, Math.min(1, -R[2][0])), b = Math.asin(sy);
    if (Math.abs(sy) < 0.999999) return [Math.atan2(R[2][1], R[2][2]) / RAD, b / RAD, Math.atan2(R[1][0], R[0][0]) / RAD];
    return [Math.atan2(-R[1][2], R[1][1]) / RAD, b / RAD, 0];          // travamento (ry = ±90°): junta tudo no x
  }
  /** gira o objeto de `graus` em torno do eixo k do mundo, passando por `centro` */
  function giraObj(o, k, graus, centro) {
    const D = matEixo(k, graus), roda = p => matVet(D, [p[0] - centro[0], p[1] - centro[1], p[2] - centro[2]]).map((v, i) => r3(v + centro[i]));
    if (o.tipo === 'vet') [o.dx, o.dy, o.dz] = matVet(D, [o.dx, o.dy, o.dz]).map(r3);
    if (o.tipo === 'seg') [o.x2, o.y2, o.z2] = roda([o.x2, o.y2, o.z2]);
    [o.x, o.y, o.z] = roda([o.x, o.y, o.z]);
    if (SOLIDOS.test(o.tipo)) {
      const m = [o.mx ? -1 : 1, o.my ? -1 : 1, o.mz ? -1 : 1], Dm = D.map((l, i) => l.map((v, j) => v * m[i] * m[j]));          // num objeto espelhado o giro é conjugado pelo espelho
      const ang = angulos(matVezes(Dm, matDe(o))).map(v => { const r = Math.round(v * 100) / 100; return Math.abs(r) < 0.005 ? 0 : r === -180 ? 180 : r; });
      ['rx', 'ry', 'rz'].forEach((c, i) => { if (ang[i]) o[c] = ang[i]; else delete o[c]; });
    }
  }
  /** centro de uma seleção: média dos pontos de posição */
  const centroDe = L => [0, 1, 2].map(i => r3(L.reduce((s, o) => s + [o.x, o.y, o.z][i], 0) / L.length));
  /** espelha a seleção em relação ao plano coordenado perpendicular ao eixo k (x = 0, y = 0 ou z = 0); com `copia`, o original fica */
  function espelha(k, copia) {
    const L = selecionados(); if (!L.length) return; registra();
    const gNovo = {}, i = 'xyz'.indexOf(k);
    const novos = L.map(o => {
      const c = copia ? JSON.parse(JSON.stringify(o)) : o;
      if (copia) { c.id = uid(); c.nome = o.nome + ' (espelho)'; delete c.lock; delete c.oculto; if (o.grupo) c.grupo = gNovo[o.grupo] || (gNovo[o.grupo] = 'g' + uid()); E.objs.push(c); }
      c[k] = r3(-c[k] || 0);
      if (c.tipo === 'seg') c[k + '2'] = r3(-c[k + '2'] || 0);
      if (c.tipo === 'vet') c['d' + k] = r3(-c['d' + k] || 0);
      if (SOLIDOS.test(c.tipo)) { const f = ['mx', 'my', 'mz'][i]; if (c[f]) delete c[f]; else c[f] = true; }
      return c;
    });
    sel = novos[0].id; mantemMarcados(novos); selFace = null; tudo(); mudou();
  }

  /* ---------------------------------------------------------------- alças (pontas dos vetores/segmentos e tamanhos das formas) */
  const EX = [1, 0, 0], EY = [0, 1, 0], EZ = [0, 0, 1];
  /** alças do objeto: 'livre' = ponta que anda no espaço (vetor/segmento); 'eixo' = alça que estica uma medida ao longo de um eixo (campo, fator) */
  function alcas(o) {
    const { x, y, z } = o, A = [];
    const girado = !!(o.rx || o.ry || o.rz || o.mx || o.my || o.mz), eixo = (p, d, campo, k) => { if (!girado) A.push({ tipo: 'eixo', p, d, campo, k: k || 1 }); };
    if (o.tipo === 'seg') { A.push({ tipo: 'livre', p: [o.x, o.y, o.z], ponta: 'ini' }, { tipo: 'livre', p: [o.x2, o.y2, o.z2], ponta: 'fim' }); }
    else if (o.tipo === 'vet') { A.push({ tipo: 'livre', p: [o.x, o.y, o.z], ponta: 'ini' }, { tipo: 'livre', p: [o.x + o.dx, o.y + o.dy, o.z + o.dz], ponta: 'fim' }); }
    else if (o.tipo === 'caixa') { eixo([x + o.a / 2, y, z], EX, 'a', 2); eixo([x, y + o.b / 2, z], EY, 'b', 2); eixo([x, y, z + o.c / 2], EZ, 'c', 2); }
    else if (o.tipo === 'cubo') { eixo([x + o.a / 2, y, z], EX, 'a', 2); eixo([x, y + o.a / 2, z], EY, 'a', 2); eixo([x, y, z + o.a / 2], EZ, 'a', 2); }
    else if (o.tipo === 'esfera') eixo([x + o.r, y, z], EX, 'r', 1);
    else if (o.tipo === 'cilindro' || o.tipo === 'cone') { eixo([x, y, z + o.h], EZ, 'h', 1); eixo([x + o.r, y, z], EX, 'r', 1); }
    else if (o.tipo === 'piramide') { eixo([x, y, z + o.h], EZ, 'h', 1); eixo([x + o.a / 2, y, z], EX, 'a', 2); }
    else if (o.tipo === 'extrusao') { const F = planoDe(o), add = (k, w) => [0, 1, 2].map(i => k[i] + w[i]), mul = (v, s) => v.map(a => a * s), c0 = [x, y, z], s = o.topo === undefined ? 1 : +o.topo, topC = add(c0, mul(F.n, o.h)); eixo(topC, F.n, 'h', 1); eixo(add(c0, mul(F.u, o.r)), F.u, 'r', 1); eixo(add(topC, mul(F.u, (o.r || 1) * s)), F.u, 'topo', 1 / (o.r || 1)); }
    else if (o.tipo === 'revolucao') { /* o perfil é editado no texto */ }
    else if (o.tipo === 'plano') { const [d1, d2] = o.orient === 'xz' ? [EX, EZ] : o.orient === 'yz' ? [EY, EZ] : [EX, EY]; eixo([x + d1[0] * o.a / 2, y + d1[1] * o.a / 2, z + d1[2] * o.a / 2], d1, 'a', 2); eixo([x + d2[0] * o.b / 2, y + d2[1] * o.b / 2, z + d2[2] * o.b / 2], d2, 'b', 2); }
    if (SOLIDOS.test(o.tipo) && E.alcasGiro !== false) {          // anéis de giro (eixos do mundo): arraste a bolinha do anel
      const R = 2.25, c = selecionados().length > 1 ? centroDe(selecionados()) : [x, y, z];
      [['x', '#c62828', EY, EZ, 0.8], ['y', '#2e7d32', EZ, EX, 0.8], ['z', '#1565c0', EX, EY, 0.8]].forEach(([k, cor, u, v, ang]) => { const em = a => [0, 1, 2].map(i => c[i] + R * (Math.cos(a) * u[i] + Math.sin(a) * v[i])); A.push({ tipo: 'giro', eixo: k, cor, c, p: em(ang), anel: Array.from({ length: 49 }, (_, i) => em(2 * Math.PI * i / 48)) }); });
    }
    if (o.tipo !== 'seg' && o.tipo !== 'vet') [[EX, 'x', '#c62828'], [EY, 'y', '#2e7d32'], [EZ, 'z', '#1565c0']].forEach(([d, campo, cor]) => A.push({ tipo: 'mover', p: [x + d[0] * 1.7, y + d[1] * 1.7, z + d[2] * 1.7], o: [x, y, z], d, campo, cor }));          // setas de eixo: arraste para mover só naquela direção
    return selecionados().length > 1 && o.id === sel ? A.filter(h => h.tipo === 'mover' || h.tipo === 'giro') : A;
  }
  const telaDe = p => { const q = proj(p, vista()); return tela(q.X, q.Y); };
  function achaAlca(pm) { const o = obj(sel); if (!o) return null; return alcas(o).find(a => { const s = telaDe(a.p); return Math.hypot(pm[0] - s[0], pm[1] - s[1]) <= 9; }) || null; }
  function aplicaAlca(a, o, pm) {
    const h = arr.h;
    if (h.tipo === 'giro') {          // ângulo na tela em torno do centro; o sinal depende de o eixo apontar para você ou para longe
      const s0 = telaDe(h.c), a = Math.atan2(pm[1] - s0[1], pm[0] - s0[0]), V = vista(), frente = V.dir['xyz'.indexOf(h.eixo)] >= 0 ? -1 : 1;
      let total = (a - arr.a0) / RAD * frente; total = ((total + 540) % 360) - 180; if (E.snap || arr.shift) total = Math.round(total / 15) * 15;
      E.objs = E.objs.map(x => (arr.base[x.id] ? JSON.parse(arr.base[x.id]) : x));          // sempre a partir do estado do começo do arraste: não acumula arredondamentos
      Object.keys(arr.base).forEach(id => giraObj(obj(id), h.eixo, total, h.c));
      arr.o = obj(sel); arr.angulo = total; return;
    }
    if (h.tipo === 'mover') { const Sd = arr.Sd, len2 = Sd[0] * Sd[0] + Sd[1] * Sd[1] || 1, s = ((pm[0] - arr.S0[0]) * Sd[0] + (pm[1] - arr.S0[1]) * Sd[1]) / len2, novo = r3(arr.v0 + s), dl = novo - o[h.campo]; selecionados().forEach(m => mover(m, h.campo === 'x' ? dl : 0, h.campo === 'y' ? dl : 0, h.campo === 'z' ? dl : 0)); return; }
    if (h.tipo === 'eixo') { const Sd = arr.Sd, len2 = Sd[0] * Sd[0] + Sd[1] * Sd[1] || 1, s = ((pm[0] - arr.S0[0]) * Sd[0] + (pm[1] - arr.S0[1]) * Sd[1]) / len2; o[h.campo] = Math.max(0.1, r3(arr.v0 + h.k * s)); return; }
    let nx, ny, nz;
    if (arr.shift || arr.vertical) { const V = vista(); nx = arr.p0[0]; ny = arr.p0[1]; nz = r3(arr.p0[2] - (pm[1] - arr.S0[1]) / esc_() / (V.up[2] || 1)); }
    else { const g = chao(pm, arr.p0[2]); if (!g || !arr.g0) return; nx = r3(arr.p0[0] + g[0] - arr.g0[0]); ny = r3(arr.p0[1] + g[1] - arr.g0[1]); nz = arr.p0[2]; }
    if (o.tipo === 'seg') { if (h.ponta === 'ini') { o.x = nx; o.y = ny; o.z = nz; } else { o.x2 = nx; o.y2 = ny; o.z2 = nz; } }
    else if (h.ponta === 'ini') { const fx = o.x + o.dx, fy = o.y + o.dy, fz = o.z + o.dz; o.x = nx; o.y = ny; o.z = nz; o.dx = r3(fx - nx); o.dy = r3(fy - ny); o.dz = r3(fz - nz); }
    else { o.dx = r3(nx - o.x); o.dy = r3(ny - o.y); o.dz = r3(nz - o.z); }
  }

  /* ---------------------------------------------------------------- desenho em canvas */
  const esc_ = () => 46 * E.cam.zoom;
  const tela = (X, Y) => [cv.clientWidth / 2 + X * esc_(), cv.clientHeight * 0.56 - Y * esc_()];
  function desenha() {
    if (!E || !cv || !cv.clientWidth) return;
    const dpr = EXP ? EXP.dpr : (window.devicePixelRatio || 1), w = cv.clientWidth, h = cv.clientHeight;
    if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h); if (!EXP || EXP.fundo !== 'transp') { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); }
    const V = vista(), P = (x, y, z) => { const q = proj([x, y, z], V); return tela(q.X, q.Y); };
    if (E.grade) { ctx.strokeStyle = '#0001'; ctx.lineWidth = 1; for (let i = -5; i <= 5; i++) { let a = P(i, -5, 0), b = P(i, 5, 0); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); a = P(-5, i, 0); b = P(5, i, 0); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } }
    if (!EXP && E.plano && E.plano !== 'xy') { ctx.strokeStyle = 'rgba(46,125,50,.35)'; ctx.lineWidth = 1; const Q = (a, b) => E.plano === 'xz' ? P(a, 0, b) : P(0, a, b); for (let i = -5; i <= 5; i++) { let a = Q(i, -5), b = Q(i, 5); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); a = Q(-5, i); b = Q(5, i); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); } }          // plano de trabalho escolhido (xz ou yz)
    if (E.eixos) [['x', [5.6, 0, 0], '#c62828'], ['y', [0, 5.6, 0], '#2e7d32'], ['z', [0, 0, 4.6], '#1565c0']].forEach(([n, p, c]) => { const a = P(0, 0, 0), b = P(...p); ctx.strokeStyle = c; ctx.fillStyle = c; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); ctx.font = '12px sans-serif'; ctx.fillText(n, b[0] + 4, b[1] - 4); });
    itens = montaItens(); const sc = esc_();
    itens.forEach(it => {
      const o = it.o, ativo = !EXP && naSelecao(o.id), tr = o.stroke || '#1d1f24', fo = E.arame ? 0 : (o.fop === undefined ? 0.75 : o.fop);
      ctx.lineWidth = Math.max(0.5, (o.w || 1) * 1.1) + (ativo ? 1 : 0); ctx.setLineDash(o.dash === 'dashed' ? [7, 4] : o.dash === 'dotted' ? [2, 3] : []); ctx.strokeStyle = ativo ? '#ff8a00' : tr; ctx.lineJoin = 'round';
      if (it.k === 'poly') { const fc = o.faces && o.faces[it.face]; if (fc && fc.oculta) return; if (ativo && selFace === it.face) { ctx.strokeStyle = '#ff8a00'; ctx.lineWidth = 3; } const c = cor3((fc && fc.cor) || o.fill, 0.62 + 0.38 * it.luz); ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${fo})`; ctx.beginPath(); it.pts.forEach((q, i) => { const s = tela(q.X, q.Y); i ? ctx.lineTo(...s) : ctx.moveTo(...s); }); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      else if (it.k === 'esf') { const [cx, cy] = tela(it.X, it.Y), r = it.r * sc, c = cor3(o.fill, 1), g = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r); g.addColorStop(0, `rgba(${Math.min(255, c[0] + 90)},${Math.min(255, c[1] + 90)},${Math.min(255, c[2] + 90)},${fo})`); g.addColorStop(1, `rgba(${c[0] * 0.55 | 0},${c[1] * 0.55 | 0},${c[2] * 0.55 | 0},${fo})`); ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke(); }
      else if (it.k === 'lin') { const a = tela(it.a.X, it.a.Y), b = tela(it.b.X, it.b.Y); ctx.beginPath(); ctx.moveTo(...a); ctx.lineTo(...b); ctx.stroke(); if (it.seta) { const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), L = 11 + (o.w || 1) * 2; ctx.fillStyle = ativo ? '#ff8a00' : tr; ctx.beginPath(); ctx.moveTo(...b); ctx.lineTo(b[0] - L * Math.cos(ang - 0.4), b[1] - L * Math.sin(ang - 0.4)); ctx.lineTo(b[0] - L * Math.cos(ang + 0.4), b[1] - L * Math.sin(ang + 0.4)); ctx.closePath(); ctx.fill(); } }
      else if (it.k === 'pt') { const [cx, cy] = tela(it.X, it.Y); ctx.fillStyle = ativo ? '#ff8a00' : (o.fill || tr); ctx.beginPath(); ctx.arc(cx, cy, o.r || 4, 0, 7); ctx.fill(); ctx.stroke(); if (o.texto) { ctx.fillStyle = tr; ctx.font = '13px sans-serif'; ctx.fillText(o.texto, cx + 7, cy - 6); } }
      else if (it.k === 'txt') { const [cx, cy] = tela(it.X, it.Y); ctx.fillStyle = ativo ? '#ff8a00' : tr; ctx.font = '15px serif'; ctx.fillText(o.texto || '', cx, cy); }
    });
    ctx.setLineDash([]);
    const so = EXP ? null : obj(sel); if (so) alcas(so).forEach(a => { const s = telaDe(a.p); if (a.tipo === 'giro') { ctx.strokeStyle = a.cor; ctx.globalAlpha = 0.45; ctx.lineWidth = 1.4; ctx.beginPath(); a.anel.forEach((p, i) => { const q = telaDe(p); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); ctx.stroke(); ctx.globalAlpha = 1; ctx.fillStyle = '#fff'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(s[0], s[1], 6, 0, 7); ctx.fill(); ctx.stroke(); return; } if (a.tipo === 'mover') { const s0 = telaDe(a.o); ctx.strokeStyle = a.cor; ctx.fillStyle = a.cor; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(s0[0], s0[1]); ctx.lineTo(s[0], s[1]); ctx.stroke(); ctx.beginPath(); ctx.arc(s[0], s[1], 5.5, 0, 7); ctx.fill(); return; } ctx.fillStyle = a.tipo === 'livre' ? '#ff8a00' : '#fff'; ctx.strokeStyle = '#ff8a00'; ctx.lineWidth = 2; ctx.beginPath(); if (a.tipo === 'livre') ctx.arc(s[0], s[1], 6, 0, 7); else ctx.rect(s[0] - 5, s[1] - 5, 10, 10); ctx.fill(); ctx.stroke(); });
  }
  /** retângulo (em pontos da tela) que contém o desenho: objetos e, se ligados, eixos e grade */
  function caixaDoConteudo(margem) {
    const V = vista(), pts = [], p3 = (x, y, z) => { const q = proj([x, y, z], V); pts.push(tela(q.X, q.Y)); };
    montaItens().forEach(it => {
      if (it.k === 'poly') { const fc = it.o.faces && it.o.faces[it.face]; if (!(fc && fc.oculta)) it.pts.forEach(q => pts.push(tela(q.X, q.Y))); }
      else if (it.k === 'lin') pts.push(tela(it.a.X, it.a.Y), tela(it.b.X, it.b.Y));
      else { const c = tela(it.X, it.Y), r = it.k === 'esf' ? it.r * esc_() : (it.o.r || 4) + 2; pts.push([c[0] - r, c[1] - r - (it.k === 'txt' ? 10 : 0)], [c[0] + r, c[1] + r]); if (it.k !== 'esf' && it.o.texto) pts.push([c[0] + 10 + String(it.o.texto).length * 8.5, c[1] - 20]); }
    });
    if (E.eixos) { p3(0, 0, 0); p3(5.9, 0, 0); p3(0, 5.9, 0); p3(0, 0, 4.9); }
    if (E.grade) { p3(-5, -5, 0); p3(5, -5, 0); p3(5, 5, 0); p3(-5, 5, 0); }
    if (!pts.length) return null;
    const xs = pts.map(q => q[0]), ys = pts.map(q => q[1]), x0 = Math.min(...xs) - margem, y0 = Math.min(...ys) - margem;
    return { x: x0, y: y0, w: Math.max(...xs) + margem - x0, h: Math.max(...ys) + margem - y0 };
  }
  /** a vista atual como SVG (vetorial): mesmos itens, cores e ordem do desenho na tela */
  function svg3D(op) {
    const V = vista(), P = (x, y, z) => { const q = proj([x, y, z], V); return tela(q.X, q.Y); };
    const f = v => String(Math.round(v * 100) / 100), pt = s => f(s[0]) + ',' + f(s[1]), xml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const L = [], defs = [], lin = (a, b, cor, w, extra) => L.push(`<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="${cor}" stroke-width="${f(w)}"${extra || ''}/>`);
    const texto = (s, x, y, cor, tam, fam) => L.push(`<text x="${f(x)}" y="${f(y)}" fill="${cor}" font-size="${tam}" font-family="${fam || 'sans-serif'}">${xml(s)}</text>`);
    if (E.grade) for (let i = -5; i <= 5; i++) { lin(P(i, -5, 0), P(i, 5, 0), '#000000', 1, ' stroke-opacity="0.07"'); lin(P(-5, i, 0), P(5, i, 0), '#000000', 1, ' stroke-opacity="0.07"'); }
    if (E.eixos) [['x', [5.6, 0, 0], '#c62828'], ['y', [0, 5.6, 0], '#2e7d32'], ['z', [0, 0, 4.6], '#1565c0']].forEach(([n, p, c]) => { const b = P(...p); lin(P(0, 0, 0), b, c, 1.2); texto(n, b[0] + 4, b[1] - 4, c, 12); });
    const sc = esc_();
    montaItens().forEach((it, k) => {
      const o = it.o, tr = o.stroke || '#1d1f24', fo = E.arame ? 0 : (o.fop === undefined ? 0.75 : o.fop), w = Math.max(0.5, (o.w || 1) * 1.1);
      const traco = o.dash === 'dashed' ? ' stroke-dasharray="7,4"' : o.dash === 'dotted' ? ' stroke-dasharray="2,3"' : '', borda = `stroke="${tr}" stroke-width="${f(w)}" stroke-linejoin="round"${traco}`;
      if (it.k === 'poly') { const fc = o.faces && o.faces[it.face]; if (fc && fc.oculta) return; const c = cor3((fc && fc.cor) || o.fill, 0.62 + 0.38 * it.luz); L.push(`<polygon points="${it.pts.map(q => pt(tela(q.X, q.Y))).join(' ')}" fill="rgb(${c.join(',')})" fill-opacity="${f(fo)}" ${borda}/>`); }
      else if (it.k === 'esf') { const [cx, cy] = tela(it.X, it.Y), r = it.r * sc, c = cor3(o.fill, 1), id = 'esf' + k; defs.push(`<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fx="${f(cx - r * 0.35)}" fy="${f(cy - r * 0.4)}"><stop offset="0" stop-color="rgb(${c.map(v => Math.min(255, v + 90)).join(',')})"/><stop offset="1" stop-color="rgb(${c.map(v => v * 0.55 | 0).join(',')})"/></radialGradient>`); L.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" fill="url(#${id})" fill-opacity="${f(fo)}" ${borda}/>`); }
      else if (it.k === 'lin') { const a = tela(it.a.X, it.a.Y), b = tela(it.b.X, it.b.Y); lin(a, b, tr, w, traco); if (it.seta) { const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), C = 11 + (o.w || 1) * 2; L.push(`<polygon points="${[b, [b[0] - C * Math.cos(ang - 0.4), b[1] - C * Math.sin(ang - 0.4)], [b[0] - C * Math.cos(ang + 0.4), b[1] - C * Math.sin(ang + 0.4)]].map(pt).join(' ')}" fill="${tr}"/>`); } }
      else if (it.k === 'pt') { const [cx, cy] = tela(it.X, it.Y); L.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(o.r || 4)}" fill="${o.fill || tr}" ${borda}/>`); if (o.texto) texto(o.texto, cx + 7, cy - 6, tr, 13); }
      else { const [cx, cy] = tela(it.X, it.Y); texto(o.texto || '', cx, cy, tr, 15, 'serif'); }
    });
    const B = (op.recorte && caixaDoConteudo(12)) || { x: 0, y: 0, w: cv.clientWidth, h: cv.clientHeight };
    return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${f(B.w)}" height="${f(B.h)}" viewBox="${f(B.x)} ${f(B.y)} ${f(B.w)} ${f(B.h)}">\n${defs.length ? '<defs>' + defs.join('') + '</defs>\n' : ''}${op.fundo !== 'transp' ? `<rect x="${f(B.x)}" y="${f(B.y)}" width="${f(B.w)}" height="${f(B.h)}" fill="#ffffff"/>\n` : ''}${L.join('\n')}\n</svg>\n`;
  }
  const baixaBlob = (b, nome) => { const u = URL.createObjectURL(b), a = document.createElement('a'); a.href = u; a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); };

  /** gera o PNG/JPG/SVG da vista atual com escala e fundo escolhidos (sem alças nem plano de trabalho) */
  function exportaImagem3D(copia) {
    const nome = $('.d3x-nome').value || 'desenho3d', recorte = $('.d3x-recorte').checked;
    if ($('.d3x-fmt').value === 'svg') {
      const s = svg3D({ fundo: $('.d3x-fundo').value, recorte });
      if (copia) { navigator.clipboard.writeText(s).then(() => T.aviso('Código SVG copiado.', 1800), () => T.aviso('Não consegui copiar; use Baixar.', 3000)); return; }
      baixaBlob(new Blob([s], { type: 'image/svg+xml' }), nome + '.svg'); T.aviso('SVG salvo (vetorial).', 2200); return;
    }
    const fmt = $('.d3x-fmt').value, jpg = fmt === 'jpg', fundo = jpg ? 'branco' : $('.d3x-fundo').value;
    EXP = { dpr: +$('.d3x-esc').value || 2, fundo };
    desenha();
    let fonte = cv, cortado = false;
    const B = recorte ? caixaDoConteudo(12) : null;
    if (B) {          // recorta ao conteúdo (limitado ao que está na tela desenhada)
      const k = EXP.dpr, x = Math.max(0, Math.floor(B.x * k)), y = Math.max(0, Math.floor(B.y * k)), w = Math.min(cv.width - x, Math.ceil((B.x + B.w) * k) - x), h = Math.min(cv.height - y, Math.ceil((B.y + B.h) * k) - y);
      if (w > 4 && h > 4) { fonte = document.createElement('canvas'); fonte.width = w; fonte.height = h; fonte.getContext('2d').drawImage(cv, x, y, w, h, 0, 0, w, h); cortado = B.x < -1 || B.y < -1 || B.x + B.w > cv.clientWidth + 1 || B.y + B.h > cv.clientHeight + 1; }
    }
    const cap = fonte.toDataURL(jpg ? 'image/jpeg' : 'image/png', 0.95), dim = fonte.width + '×' + fonte.height;
    EXP = null; desenha();
    if (cortado) T.aviso('Parte do desenho está fora da tela: use ⤢ (ajustar) antes, ou exporte em SVG.', 4500);
    fetch(cap).then(r => r.blob()).then(b => {
      if (copia) { if (!navigator.clipboard || !window.ClipboardItem || jpg) { T.aviso('Copiar só funciona com PNG neste navegador; use Baixar.', 3500); return; } navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]).then(() => T.aviso('Imagem copiada.', 1800), () => T.aviso('Não consegui copiar; use Baixar.', 3000)); return; }
      baixaBlob(b, nome + '.' + fmt);
      if (!cortado) T.aviso('Imagem salva (' + dim + ' px).', 2500);
    });
  }
  const resize = new ResizeObserver(() => { if (!EXP) desenha(); });

  /* ---------------------------------------------------------------- toque: selecionar, mover, orbitar */
  const xy = ev => { const r = cv.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  const noPoli = (p, pts) => { let d = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) if ((pts[i][1] > p[1]) !== (pts[j][1] > p[1]) && p[0] < (pts[j][0] - pts[i][0]) * (p[1] - pts[i][1]) / (pts[j][1] - pts[i][1]) + pts[i][0]) d = !d; return d; };
  const dSeg = (p, a, b) => { const l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l)); return Math.hypot(p[0] - a[0] - t * (b[0] - a[0]), p[1] - a[1] - t * (b[1] - a[1])); };
  function acha(p) {
    for (let i = itens.length - 1; i >= 0; i--) {
      const it = itens[i];
      if (it.k === 'poly' && noPoli(p, it.pts.map(q => tela(q.X, q.Y)))) { acha.face = it.face; return it.id; }
      if (it.k === 'esf') { const c = tela(it.X, it.Y); if (Math.hypot(p[0] - c[0], p[1] - c[1]) <= it.r * esc_()) return it.id; }
      if (it.k === 'lin' && dSeg(p, tela(it.a.X, it.a.Y), tela(it.b.X, it.b.Y)) < 7) return it.id;
      if ((it.k === 'pt' || it.k === 'txt')) { const c = tela(it.X, it.Y); if (Math.hypot(p[0] - c[0], p[1] - c[1]) < 12) return it.id; }
    }
    return null;
  }
  function mover(o, dx, dy, dz) { ['', '2'].forEach(s => { if (o['x' + s] !== undefined && (s === '' || o.tipo === 'seg')) { o['x' + s] = r3(o['x' + s] + dx); o['y' + s] = r3(o['y' + s] + dy); o['z' + s] = r3(o['z' + s] + dz); } }); }
  function chao(p, z0) { const V = vista(), X = (p[0] - cv.clientWidth / 2) / esc_(), Y = -(p[1] - cv.clientHeight * 0.56) / esc_(); if (Math.abs(V.dir[2]) < 0.05) return null; const t = (z0 - X * V.rt[2] - Y * V.up[2]) / V.dir[2]; return [0, 1, 2].map(i => X * V.rt[i] + Y * V.up[i] + t * V.dir[i]); }
  function montaCanvas() {
    cv.addEventListener('pointerdown', ev => {
      cv.setPointerCapture(ev.pointerId); cv.focus(); const p = xy(ev), h = ev.button === 0 ? achaAlca(p) : null;
      if (h && h.tipo === 'giro') { registra(); const s0 = telaDe(h.c), base = {}; selecionados().forEach(m => { base[m.id] = JSON.stringify(m); }); arr = { t: 'alca', h, o: obj(sel), base, a0: Math.atan2(p[1] - s0[1], p[0] - s0[0]), shift: ev.shiftKey }; return; }
      if (h) { const o = obj(sel), S0 = telaDe(h.p); registra(); arr = { t: 'alca', h, o, S0, p0: h.p.slice(), shift: ev.shiftKey, g0: h.tipo === 'livre' ? chao(p, h.p[2]) : null, v0: h.tipo === 'eixo' || h.tipo === 'mover' ? o[h.campo] : 0, Sd: h.tipo === 'eixo' || h.tipo === 'mover' ? (() => { const s1 = telaDe(h.p.map((v, i) => v + h.d[i])); return [s1[0] - S0[0], s1[1] - S0[1]]; })() : null }; return; }
      let id = ev.button === 0 ? acha(p) : null; if (id && (obj(id) || {}).lock) id = null;
      if (id && (ev.ctrlKey || ev.metaKey)) { marca(id); tudo(); arr = null; return; }
      if (id) { if (id !== sel) selFace = null; if (!(marcados.size > 1 && marcados.has(id))) marcados = new Set(); sel = id; selFace = acha.face || selFace; const o = obj(id); registra(); arr = { t: 'move', p, o, vert: ev.shiftKey, g0: chao(p, o.z), z0: o.z }; tudo(); }
      else { if (ev.button === 0 && !ev.ctrlKey && !ev.metaKey) { sel = null; marcados = new Set(); tudo(); } arr = { t: 'orb', p, az: E.cam.az, el: E.cam.el }; }
    });
    cv.addEventListener('pointermove', ev => {
      if (!arr) return; const p = xy(ev);
      if (arr.t === 'alca') { aplicaAlca(arr.h, arr.o, p); arr.shift = ev.shiftKey; desenha(); camposPos(); return; }
      if (arr.t === 'orb') { E.cam.az = r3(arr.az - (p[0] - arr.p[0]) * 0.5); E.cam.el = Math.max(-89, Math.min(89, r3(arr.el + (p[1] - arr.p[1]) * 0.5))); desenha(); sincVista(); }
      else if (arr.t === 'move') {
        const o = arr.o; let dx = 0, dy = 0, dz = 0;
        if (arr.vert || ev.shiftKey) { const V = vista(); dz = -(p[1] - arr.p[1]) / esc_() / (V.up[2] || 1) - 0; selecionados().forEach(m => mover(m, 0, 0, dz)); arr.p = p; arr.g0 = chao(p, o.z); }
        else { const g = chao(p, o.z); if (g && arr.g0) { dx = g[0] - arr.g0[0]; dy = g[1] - arr.g0[1]; selecionados().forEach(m => mover(m, dx, dy, 0)); } arr.g0 = chao(p, o.z); }
        desenha(); camposPos();
      }
    });
    const fim = () => { if (arr && (arr.t === 'move' || arr.t === 'alca')) { if (E.snap && arr.o && !(arr.h && arr.h.tipo === 'giro')) { ['x', 'y', 'z'].forEach(k => { if (arr.o[k] !== undefined) arr.o[k] = Math.round(arr.o[k] * 2) / 2; }); } tudo(); mudou(); } else if (arr) mudou(); arr = null; };
    cv.addEventListener('pointerup', fim); cv.addEventListener('pointercancel', fim);
    cv.addEventListener('wheel', ev => { ev.preventDefault(); E.cam.zoom = Math.max(0.2, Math.min(6, E.cam.zoom * (ev.deltaY < 0 ? 1.12 : 1 / 1.12))); desenha(); mudou(); }, { passive: false });
    cv.addEventListener('contextmenu', ev => ev.preventDefault());
    cv.addEventListener('keydown', ev => {
      const k = ev.key, o = obj(sel), ct = ev.ctrlKey || ev.metaKey;
      if (ct && k.toLowerCase() === 'c' && o) { ev.preventDefault(); copiaSel(); return; }
      if (ct && k.toLowerCase() === 'v') { ev.preventDefault(); cola3(); return; }
      if (ct && k.toLowerCase() === 'd' && o) { ev.preventDefault(); duplica(); return; }
      if (ct && k === '0') { ev.preventDefault(); ajusta3(); return; }
      if (ct && k.toLowerCase() === 'g') { ev.preventDefault(); if (ev.shiftKey) desagrupa(); else agrupa(); return; }
      if (o && /^(Arrow(Left|Right|Up|Down)|PageUp|PageDown)$/.test(k)) { ev.preventDefault(); registraUmaVez(); const d = ev.shiftKey ? 0.1 : 0.5; selecionados().forEach(m => mover(m, k === 'ArrowRight' ? d : k === 'ArrowLeft' ? -d : 0, k === 'ArrowUp' ? d : k === 'ArrowDown' ? -d : 0, k === 'PageUp' ? d : k === 'PageDown' ? -d : 0)); props(); desenha(); mudou(); return; }
      if ((ev.key === 'Delete' || ev.key === 'Backspace') && sel) { ev.preventDefault(); apaga(); } else if (ev.ctrlKey && ev.key.toLowerCase() === 'z') { ev.preventDefault(); desfaz(); } else if (ev.ctrlKey && ev.key.toLowerCase() === 'y') { ev.preventDefault(); refaz(); } });
  }
  function copiaSel() { const L = selecionados(); if (!L.length) return; areaCopia = JSON.stringify(L); colagens = 0; T.aviso(L.length > 1 ? L.length + ' objetos copiados.' : 'Objeto copiado.', 1200); }
  /** acrescenta cópias deslocadas; grupos copiados viram grupos novos */
  function acrescenta(L, desloc, sufixo) {
    const gNovo = {}, novos = L.map(o => { const c = JSON.parse(JSON.stringify(o)); c.id = uid(); c.nome = c.nome + sufixo; delete c.lock; delete c.oculto; if (c.grupo) c.grupo = gNovo[c.grupo] || (gNovo[c.grupo] = 'g' + uid()); mover(c, desloc, desloc, 0); E.objs.push(c); return c; });
    sel = novos[0].id; mantemMarcados(novos); tudo(); mudou();
  }
  function cola3() { if (!areaCopia) return T.aviso('Nada copiado.', 1500); registra(); colagens++; acrescenta([].concat(JSON.parse(areaCopia)), 0.6 * colagens, ' (cópia)'); }
  /** ajusta o zoom para caber todos os objetos visíveis na tela */
  function ajusta3() {
    const its = montaItens(), Q = []; its.forEach(it => { if (it.k === 'poly') it.pts.forEach(q => Q.push([q.X, q.Y])); else if (it.k === 'lin') Q.push([it.a.X, it.a.Y], [it.b.X, it.b.Y]); else if (it.k === 'esf') Q.push([it.X + it.r, it.Y + it.r], [it.X - it.r, it.Y - it.r]); else Q.push([it.X, it.Y]); });
    if (!Q.length) return; const w = cv.clientWidth, h = cv.clientHeight; let z = 6;
    Q.forEach(([X, Y]) => { if (Math.abs(X) > 1e-6) z = Math.min(z, (w / 2 - 28) / (46 * Math.abs(X))); if (Y > 1e-6) z = Math.min(z, (h * 0.56 - 28) / (46 * Y)); else if (Y < -1e-6) z = Math.min(z, (h * 0.44 - 28) / (46 * -Y)); });
    E.cam.zoom = Math.max(0.2, Math.min(6, Math.round(z * 100) / 100)); desenha(); mudou();
  }
  function apoiaNoChao(o) { let zm = o.z; if (o.tipo === 'esfera') zm = o.z - o.r; else if (/^(caixa|cubo|cilindro|cone|piramide|extrusao|revolucao|plano)$/.test(o.tipo)) { const zs = []; poligonos(o).forEach(q => q.p.forEach(v => zs.push(v[2]))); if (zs.length) zm = Math.min(...zs); } else if (o.tipo === 'seg') zm = Math.min(o.z, o.z2); else if (o.tipo === 'vet') zm = Math.min(o.z, o.z + o.dz); registra(); mover(o, 0, 0, -zm); tudo(); mudou(); }
  function apaga() { const fora = new Set(selecionados().map(o => o.id)); if (!fora.size) return; registra(); E.objs = E.objs.filter(o => !fora.has(o.id)); sel = null; marcados = new Set(); tudo(); mudou(); }
  function duplica() { const L = selecionados(); if (!L.length) return; registra(); acrescenta(L, 0.6, ' (cópia)'); }

  /* ---------------------------------------------------------------- exportação */
  function tikz(somente) {
    const its = montaItens().filter(it => !somente || it.id === somente), L = [], cores = new Map(), k = 1;
    const nc = c => { c = (c || '#000000').toLowerCase(); if (c === '#000000') return 'black'; if (c === '#ffffff') return 'white'; if (!cores.has(c)) cores.set(c, 'wd' + (cores.size + 1)); return cores.get(c); };
    const pt = q => `(${num(q.X * k)},${num(q.Y * k)})`, est = o => [nc(o.stroke) !== 'black' ? 'draw=' + nc(o.stroke) : 'draw', 'line width=' + num((o.w || 1) * 0.5) + 'pt', o.dash || ''].filter(Boolean);
    its.forEach(it => {
      const o = it.o, fo = E.arame ? 0 : (o.fop === undefined ? 0.75 : o.fop);
      if (it.k === 'poly') { const fc = o.faces && o.faces[it.face]; if (fc && fc.oculta) return; const c = cor3((fc && fc.cor) || o.fill, 0.62 + 0.38 * it.luz), hex = '#' + c.map(v => v.toString(16).padStart(2, '0')).join(''); L.push(`\\filldraw[fill=${nc(hex)}, fill opacity=${num(fo)}, ${est(o).join(', ')}] ${it.pts.map(pt).join(' -- ')} -- cycle;`); }
      else if (it.k === 'esf') { L.push(`\\shade[ball color=${nc(o.fill)}, opacity=${num(fo)}] ${pt(it)} circle (${num(it.r * k)});`, `\\draw[${est(o).join(', ')}] ${pt(it)} circle (${num(it.r * k)});`); }
      else if (it.k === 'lin') L.push(`\\draw[${it.seta ? '->, ' : ''}${est(o).join(', ')}] ${pt(it.a)} -- ${pt(it.b)};`);
      else if (it.k === 'pt') { L.push(`\\fill[${nc(o.fill || o.stroke)}] ${pt(it)} circle (${num((o.r || 4) / 28 * k)});`); if (o.texto) L.push(`\\node[above right] at ${pt(it)} {${o.texto}};`); }
      else if (it.k === 'txt') L.push(`\\node at ${pt(it)} {${o.texto || ''}};`);
    });
    const defs = [...cores].map(([c, n]) => `  \\definecolor{${n}}{HTML}{${c.slice(1).toUpperCase()}}`);
    return ['\\begin{tikzpicture}[line join=round]', ...defs, ...L.map(l => '  ' + l), '\\end{tikzpicture}'].join('\n');
  }
  function mpl(somente) {
    const L = ['import numpy as np', 'import matplotlib.pyplot as plt', 'from mpl_toolkits.mplot3d.art3d import Poly3DCollection', '', 'fig = plt.figure(figsize=(6, 5))', "ax = fig.add_subplot(111, projection='3d')"];
    const pts = []; const cor = c => `'${c || '#888888'}'`;
    E.objs.filter(o => !o.oculto && (!somente || o.id === somente)).forEach(o => {
      const t = TIPOS[o.tipo].rot, fo = o.fop === undefined ? 0.75 : o.fop, lw = o.w || 1;
      if (o.tipo === 'esfera') { L.push(`# ${t}: ${o.nome}`, `u, v = np.meshgrid(np.linspace(0, 2*np.pi, 40), np.linspace(0, np.pi, 24))`, `ax.plot_surface(${num(o.x)} + ${num(o.r)}*np.cos(u)*np.sin(v), ${num(o.y)} + ${num(o.r)}*np.sin(u)*np.sin(v), ${num(o.z)} + ${num(o.r)}*np.cos(v), color=${cor(o.fill)}, alpha=${num(fo)}, linewidth=0)`); pts.push([o.x - o.r, o.y - o.r, o.z - o.r], [o.x + o.r, o.y + o.r, o.z + o.r]); }
      else if (o.tipo === 'pt') { L.push(`ax.scatter([${num(o.x)}], [${num(o.y)}], [${num(o.z)}], color=${cor(o.fill || o.stroke)}, s=${Math.round((o.r || 4) * 6)})`); if (o.texto) L.push(`ax.text(${num(o.x)}, ${num(o.y)}, ${num(o.z)}, ${JSON.stringify(o.texto)})`); pts.push([o.x, o.y, o.z]); }
      else if (o.tipo === 'texto') { L.push(`ax.text(${num(o.x)}, ${num(o.y)}, ${num(o.z)}, ${JSON.stringify(o.texto || '')})`); pts.push([o.x, o.y, o.z]); }
      else if (o.tipo === 'seg') { L.push(`ax.plot([${num(o.x)}, ${num(o.x2)}], [${num(o.y)}, ${num(o.y2)}], [${num(o.z)}, ${num(o.z2)}], color=${cor(o.stroke)}, lw=${num(lw)}${o.dash ? ", ls='--'" : ''})`); pts.push([o.x, o.y, o.z], [o.x2, o.y2, o.z2]); }
      else if (o.tipo === 'vet') { L.push(`ax.quiver(${num(o.x)}, ${num(o.y)}, ${num(o.z)}, ${num(o.dx)}, ${num(o.dy)}, ${num(o.dz)}, color=${cor(o.stroke)}, arrow_length_ratio=0.15, linewidth=${num(lw)})`); pts.push([o.x, o.y, o.z], [o.x + o.dx, o.y + o.dy, o.z + o.dz]); }
      else { const P = poligonos(o).filter(q => !(o.faces && o.faces[q.face] && o.faces[q.face].oculta)); L.push(`# ${t}: ${o.nome}`, `faces = [${P.map(q => '[' + q.p.map(v => '(' + v.map(num).join(', ') + ')').join(', ') + ']').join(',\n         ')}]`, `ax.add_collection3d(Poly3DCollection(faces, facecolors=[${P.map(q => cor((o.faces && o.faces[q.face] && o.faces[q.face].cor) || o.fill)).join(', ')}], edgecolors=${cor(o.stroke)}, linewidths=${num(lw)}, alpha=${num(fo)}))`); P.forEach(q => q.p.forEach(v => pts.push(v))); }
    });
    if (pts.length) { const lo = [0, 1, 2].map(i => Math.min(...pts.map(p => p[i]))), hi = [0, 1, 2].map(i => Math.max(...pts.map(p => p[i]))), c = lo.map((v, i) => (v + hi[i]) / 2), m = Math.max(...hi.map((v, i) => v - lo[i]), 1) / 2 * 1.1; L.push(`ax.set_xlim(${num(c[0] - m)}, ${num(c[0] + m)}); ax.set_ylim(${num(c[1] - m)}, ${num(c[1] + m)}); ax.set_zlim(${num(c[2] - m)}, ${num(c[2] + m)})`); }
    L.push("ax.set_xlabel('x'); ax.set_ylabel('y'); ax.set_zlabel('z')", `ax.view_init(elev=${num(E.cam.el)}, azim=${num(E.cam.az)})`);
    return L.join('\n') + '\n';
  }

  /* ---------------------------------------------------------------- interface */
  root.innerHTML = `
    <div class="d3-meio">
      <div class="wf-ferr d3-barra"><span class="d3-pal"></span><span class="grow"></span><label class="ck" data-bid="plano" title="Plano onde as figuras da Extrusão são desenhadas (xy = chão; xz e yz = paredes)">plano <select class="campo d3-plano"><option value="xy">xy (chão)</option><option value="xz">xz</option><option value="yz">yz</option></select></label>
        <button type="button" class="btn sm" data-bid="desfaz" data-d3="desfaz" title="Desfazer (Ctrl+Z)">↶</button><button type="button" class="btn sm" data-bid="refaz" data-d3="refaz" title="Refazer (Ctrl+Y)">↷</button><button type="button" class="btn sm" data-bid="ajusta" data-d3="ajusta" title="Ajustar o zoom para ver tudo (Ctrl+0)">⤢</button>
        <select class="campo d3-vista" data-bid="vista" title="Pontos de vista"><option value="">Vista…</option><option value="-55,25">Padrão</option><option value="-90,0">Frente</option><option value="0,0">Lado</option><option value="-90,89">Topo</option><option value="-45,35.26">Isométrica</option></select>
        <label class="ck" data-bid="eixos"><input type="checkbox" data-d3k="eixos"> eixos</label><label class="ck" data-bid="grade"><input type="checkbox" data-d3k="grade"> grade</label><label class="ck" data-bid="arame" title="Mostrar só as arestas (sem preenchimento), também no TikZ"><input type="checkbox" data-d3k="arame"> arame</label><label class="ck" data-bid="snap" title="Ao soltar, posições arredondam para múltiplos de 0,5"><input type="checkbox" data-d3k="snap"> encaixar</label></div>
      <div class="d3-tela"><canvas class="d3-cv" tabindex="0"></canvas><div class="d3-dica muted small">arraste o fundo = girar · roda = zoom · clique num objeto = selecionar · arraste = mover · alças laranja/brancas = pontas e tamanhos (Shift na ponta = subir/descer) · Ctrl+clique marca vários · Ctrl+G agrupa · Delete apaga</div></div>
    </div>
    <div class="d3-div" title="Arraste para ajustar a largura"></div>
    <div class="de-lado d3-lado">
      <div class="de-ltabs"><button type="button" data-d3t="estilos" class="on">Estilos</button><button type="button" data-d3t="codigo">Códigos</button><button type="button" data-d3t="exportar">Exportar</button></div>
      <div class="de-lp" data-d3p="estilos"><div class="d3-lista"></div><div class="d3-prop"></div></div>
      <div class="de-lp" data-d3p="codigo" hidden><div class="de-tex-cab"><b class="d3-cod-tit">Código TikZ</b><span class="grow"></span><select class="campo d3-fmt"><option value="tikz">TikZ</option><option value="mpl">matplotlib</option></select><button type="button" class="btn sm" data-d3="copia">Copiar</button></div><textarea class="de-tex d3-ta" readonly spellcheck="false"></textarea></div>
      <div class="de-lp" data-d3p="exportar" hidden><div class="de-acoes de-acoes-col"><button type="button" class="btn sm primary" data-d3="insere" title="Insere o tikzpicture da vista atual no documento">⤓ Inserir no documento (TikZ)</button><button type="button" class="btn sm" data-d3="paraTikz" title="Abre o código na guia Código TikZ, com prévia">⌨ Abrir no Código TikZ</button><button type="button" class="btn sm" data-d3="paraPy" title="Abre o código matplotlib 3D">→ matplotlib 3D</button></div><details class="de-det" open><summary>Exportar como imagem</summary><div class="de-exl"><label class="de-l"><span>Formato</span><select class="campo d3x-fmt"><option value="png">PNG</option><option value="jpg">JPG</option><option value="svg">SVG (vetorial)</option></select></label><label class="de-l"><span>Escala</span><select class="campo d3x-esc"><option value="1">1× (tela)</option><option value="2" selected>2×</option><option value="3">3×</option><option value="4">4×</option></select></label><label class="de-l"><span>Fundo</span><select class="campo d3x-fundo"><option value="branco">branco</option><option value="transp">transparente (PNG)</option></select></label><label class="de-l"><span>Nome</span><input class="campo d3x-nome" value="desenho3d" size="12"></label><label class="ck" title="A imagem fica do tamanho do desenho, com uma pequena margem (sem o espaço vazio em volta)"><input type="checkbox" class="d3x-recorte" checked> recortar ao conteúdo</label><div class="de-acoes"><button type="button" class="btn sm primary" data-d3="img-baixa">⬇ Baixar</button><button type="button" class="btn sm" data-d3="img-copia">Copiar imagem</button></div></div></details><div class="muted small" style="margin-top:8px">O TikZ usa a vista atual da câmera: gire o desenho até ficar como quer antes de exportar.</div></div>
    </div>`;
    if (window.TexBarra) { const b = document.querySelector('.wf-ferr.d3-barra:not([data-barra])'); if (b) window.TexBarra.cria(b, { direita: true, grupos: [['plano'], ['desfaz', 'refaz', 'ajusta'], ['vista'], ['eixos', 'grade', 'arame', 'snap']], sai: ['arame', 'snap', 'grade', 'eixos', 'plano', 'vista', 'refaz', 'desfaz', 'ajusta'] }); }          // uma linha só: o que não couber vai para “⋯ Mais”
  cv = root.querySelector('.d3-cv'); ctx = cv.getContext('2d');
  const $ = s => root.querySelector(s);
  const GRUPOS_3D = [['Pontos e linhas', ['pt', 'seg', 'vet', 'texto']], ['Sólidos', ['cubo', 'caixa', 'esfera', 'cilindro', 'cone', 'piramide']], ['Figuras e extrusão', ['plano', 'extrusao', 'revolucao']]];
  $('.d3-pal').innerHTML = GRUPOS_3D.map(([nome, ks]) => `<div class="wf-grp"><button type="button" class="btn sm wf-grp-b" aria-haspopup="true">${nome} <span class="wf-seta">▾</span></button><div class="wf-menu" hidden>${ks.map(k => `<button type="button" class="wf-mi" data-add="${k}" title="Adicionar ${TIPOS[k].rot.toLowerCase()}"><b>${TIPOS[k].ic}</b> ${TIPOS[k].rot}</button>`).join('')}</div></div>`).join('');
  const fechaMenus3 = () => root.querySelectorAll('.wf-menu').forEach(m => { m.hidden = true; });
  document.addEventListener('click', ev => { if (!ev.target.closest('.wf-grp')) fechaMenus3(); });
  $('.d3-pal').addEventListener('click', ev => { const g = ev.target.closest('.wf-grp-b'); if (g) { const m = g.nextElementSibling, abrir = m.hidden; fechaMenus3(); m.hidden = !abrir; ev.stopPropagation(); } });
  montaCanvas(); resize.observe($('.d3-tela'));
  function sincVista() { const s = $('.d3-vista'); if (s) s.value = ''; }
  function lista() {
    $('.d3-lista').innerHTML = E.objs.length ? E.objs.map(o => `<div class="d3-it${naSelecao(o.id) ? ' on' : ''}" data-id="${o.id}" title="Ctrl+clique marca mais de um"><span>${TIPOS[o.tipo].ic}</span> ${esc(o.nome)}${o.grupo ? ' <i class="muted" title="faz parte de um grupo">⛓</i>' : ''}${o.oculto ? ' <i class="muted">◌</i>' : ''}${o.lock ? ' 🔒' : ''}</div>`).join('') : '<div class="muted small" style="padding:6px">Sem objetos: use os botões acima para adicionar.</div>';
  }
  const campoN = (k, rot, v) => `<label class="de-l"><span>${rot}</span><input class="campo" type="number" step="0.1" data-pk="${k}" value="${v}" style="width:78px"></label>`;
  /** controles próprios da Extrusão (figura, plano de trabalho, tronco/pirâmide) e da Revolução (perfil) */
  function extrusaoUI(o) {
    if (o.tipo === 'revolucao') return `<div class="d3-sec">Perfil (raio, altura) — girado em torno do eixo z</div><label class="de-l"><span>Pontos</span><input class="campo" data-pk="perfil" value="${esc(o.perfil || '')}" size="24" title="pares raio,altura separados por ponto e vírgula"></label>${campoN('n', 'divisões', o.n)}`;
    if (o.tipo !== 'extrusao') return '';
    const f = o.forma || 'poligono';
    return `<div class="d3-sec">Figura plana e plano de trabalho</div>
      <label class="de-l"><span>Figura</span><select class="campo" data-pk="forma"><option value="poligono" ${f === 'poligono' ? 'selected' : ''}>polígono regular</option><option value="circulo" ${f === 'circulo' ? 'selected' : ''}>círculo</option><option value="pontos" ${f === 'pontos' ? 'selected' : ''}>pontos (u,v)</option></select></label>
      ${f === 'poligono' ? campoN('n', 'lados', o.n) : ''}${f === 'pontos' ? `<label class="de-l"><span>Pontos</span><input class="campo" data-pk="pts" value="${esc(o.pts || '')}" size="24" title="pares u,v separados por ponto e vírgula, no plano de trabalho"></label>` : ''}
      <label class="de-l"><span>Plano</span><select class="campo" data-pk="orient">${['xy', 'xz', 'yz', 'normal'].map(v => `<option ${o.orient === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      ${o.orient === 'normal' ? '<div class="d3-pos">' + campoN('nx', 'normal x', o.nx) + campoN('ny', 'normal y', o.ny) + campoN('nz', 'normal z', o.nz) + '</div>' : ''}
      <div class="de-ac"><button type="button" class="btn sm" data-d3="topo" data-v="1" title="Escala do topo 1: prisma (polígono) ou cilindro (círculo)">Prisma/cilindro</button><button type="button" class="btn sm" data-d3="topo" data-v="0.5" title="Escala do topo 0,5">Tronco</button><button type="button" class="btn sm" data-d3="topo" data-v="0" title="Escala do topo 0: pirâmide ou cone">Pirâmide/cone</button></div>`;
  }
  /** giro do sólido em torno do ponto de posição (graus): x, depois y, depois z */
  function rotUI(o) {
    if (!/^(caixa|cubo|cilindro|cone|piramide|extrusao|revolucao|plano)$/.test(o.tipo)) return '';
    const c = (k, r) => `<label class="de-l"><span>${r}</span><input class="campo" type="number" step="15" data-pk="${k}" value="${o[k] || 0}" style="width:70px">°</label>`;
    return `<div class="d3-sec">Rotação${o.rx || o.ry || o.rz || o.mx || o.my || o.mz ? ' <i class="muted small">(girado ou espelhado: alças de tamanho ocultas; edite os números)</i>' : ''}</div><div class="d3-pos">${c('rx', 'em x')}${c('ry', 'em y')}${c('rz', 'em z')}</div><label class="ck"><input type="checkbox" data-d3k="alcasGiro" ${E.alcasGiro !== false ? 'checked' : ''}> alças de giro no desenho (Shift ou “encaixar” = passos de 15°)</label>`;
  }
  /** faces do sólido: clique na face (no desenho ou aqui) para escolher; cor própria e ocultar */
  function facesUI(o) {
    if (!/^(caixa|cubo|cilindro|cone|piramide|extrusao|revolucao)$/.test(o.tipo)) return '';
    const ks = [...new Set(poligonos(o).map(q => q.face))].slice(0, 80), fc = (o.faces || {})[selFace] || {};
    return `<div class="d3-sec">Faces (${ks.length}) — clique numa face no desenho para escolher</div><div class="d3-faces">${ks.map(k => `<button type="button" class="btn sm${k === selFace ? ' on' : ''}${o.faces && o.faces[k] && o.faces[k].oculta ? ' oculta' : ''}" data-face="${k}">${esc(nomeFace(k))}</button>`).join('')}</div>
      ${selFace && ks.includes(selFace) ? `<div class="d3-fedit"><b>${esc(nomeFace(selFace))}</b><label class="de-l"><span>Cor</span><input type="color" data-fcor="1" value="${fc.cor || o.fill}"></label><label class="ck"><input type="checkbox" data-foculta="1" ${fc.oculta ? 'checked' : ''}> ocultar esta face</label><button type="button" class="btn sm" data-d3="frestaura">Restaurar faces</button></div>` : ''}`;
  }
  /** agrupar e espelhar: valem para um objeto, um grupo ou vários marcados */
  function conjuntoUI(L) {
    const temG = L.some(o => o.grupo), umG = L.length > 1 && L.every(o => o.grupo && o.grupo === L[0].grupo);
    return `<div class="d3-sec">Espelhar e agrupar</div><div class="de-ac">${['x', 'y', 'z'].map(k => `<button type="button" class="btn sm" data-d3="espelha" data-v="${k}" title="Reflete em relação ao plano ${k} = 0">⇋ em ${k}</button>`).join('')}<label class="ck" title="Marcado: o original continua e o espelho é um objeto novo"><input type="checkbox" data-esp-copia checked> como cópia</label></div>
      <div class="de-ac">${L.length > 1 && !umG ? '<button type="button" class="btn sm" data-d3="agrupa" title="Ctrl+G">⛓ Agrupar</button>' : ''}${temG ? '<button type="button" class="btn sm" data-d3="desagrupa" title="Ctrl+Shift+G">Desagrupar</button>' : ''}${L.length < 2 ? '<span class="muted small">Ctrl+clique marca mais de um para agrupar.</span>' : ''}</div>`;
  }
  function props() {
    const o = obj(sel), st = o || E.estilo, el = $('.d3-prop'), L = selecionados();
    if (o && L.length > 1) {
      el.innerHTML = `<div class="de-tit">${L.length} objetos${o.grupo && marcados.size < 2 ? ' (grupo)' : ' marcados'}</div><div class="muted small">${L.map(m => esc(m.nome)).join(' · ')}</div>
        ${conjuntoUI(L)}<div class="d3-sec">Girar o conjunto (90°, em torno do centro)</div><div class="de-ac">${['x', 'y', 'z'].map(k => `<button type="button" class="btn sm" data-d3="gira90" data-v="${k}">↻ em ${k}</button>`).join('')}<label class="ck"><input type="checkbox" data-d3k="alcasGiro" ${E.alcasGiro !== false ? 'checked' : ''}> alças de giro no desenho</label></div>
        <div class="d3-sec">Conjunto</div><div class="de-ac"><button type="button" class="btn sm" data-d3="dup">Duplicar</button><button type="button" class="btn sm" data-d3="copiar" title="Ctrl+C">Copiar</button><button type="button" class="btn sm" data-d3="colar" title="Ctrl+V">Colar</button><button type="button" class="btn sm" data-d3="del">Excluir</button></div><div class="muted small">Arraste no desenho ou use as setas para mover todos juntos. Para editar as medidas de um item de um grupo, desagrupe antes.</div>`;
      return;
    }
    const comum = `<div class="de-tit">${o ? esc(o.nome) + ' — ' + TIPOS[o.tipo].rot : 'Estilos (aplicados aos próximos objetos)'}</div>`;
    const estilo = `<label class="de-l"><span>Contorno</span><input type="color" data-pk="stroke" value="${st.stroke}"></label>
      ${!o || !/^(seg|vet|texto)$/.test(o.tipo) ? `<label class="de-l"><span>Preenchimento</span><input type="color" data-pk="fill" value="${st.fill}"></label><label class="de-l"><span>Opacidade</span><input type="range" min="0.05" max="1" step="0.05" data-pk="fop" value="${st.fop}"></label>` : ''}
      <label class="de-l"><span>Espessura</span><select class="campo" data-pk="w">${[0.5, 1, 1.5, 2, 3, 4].map(v => `<option ${+st.w === v ? 'selected' : ''} value="${v}">${v}</option>`).join('')}</select></label>
      <label class="de-l"><span>Traço</span><select class="campo" data-pk="dash"><option value="">contínuo</option><option value="dashed" ${st.dash === 'dashed' ? 'selected' : ''}>tracejado</option><option value="dotted" ${st.dash === 'dotted' ? 'selected' : ''}>pontilhado</option></select></label>`;
    if (!o) { el.innerHTML = comum + estilo; return; }
    const T_ = TIPOS[o.tipo];
    el.innerHTML = comum + `<label class="de-l"><span>Nome</span><input class="campo" data-pk="nome" value="${esc(o.nome)}" size="14"></label>
      <div class="d3-sec">Posição${o.tipo === 'cilindro' || o.tipo === 'cone' || o.tipo === 'piramide' || o.tipo === 'vet' || o.tipo === 'seg' ? ' (início/base)' : ' (centro)'}</div><div class="d3-pos">${campoN('x', 'x', o.x)}${campoN('y', 'y', o.y)}${campoN('z', 'z', o.z)}</div>
      ${T_.campos.length ? '<div class="d3-sec">Tamanho</div>' + T_.campos.map(([k, r]) => campoN(k, r, o[k])).join('') : ''}
      ${extrusaoUI(o)}${facesUI(o)}${rotUI(o)}${conjuntoUI(L)}
      ${o.tipo === 'plano' ? `<label class="de-l"><span>Orientação</span><select class="campo" data-pk="orient">${['xy', 'xz', 'yz'].map(v => `<option ${o.orient === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>` : ''}
      ${o.tipo === 'texto' || o.tipo === 'pt' ? `<label class="de-l"><span>${o.tipo === 'pt' ? 'Rótulo' : 'Texto'}</span><input class="campo" data-pk="texto" value="${esc(o.texto || '')}" size="14"></label>` : ''}
      ${o.tipo === 'pt' ? campoN('r', 'Tamanho', o.r) : ''}
      <div class="d3-sec">Estilo</div>${estilo}
      <div class="de-ac"><button type="button" class="btn sm" data-d3="dup">Duplicar</button><button type="button" class="btn sm" data-d3="del">Excluir</button></div>
      <div class="de-ac"><button type="button" class="btn sm" data-d3="copiar" title="Copiar (Ctrl+C)">Copiar</button><button type="button" class="btn sm" data-d3="colar" title="Colar (Ctrl+V)">Colar</button><button type="button" class="btn sm" data-d3="chao" title="Põe o objeto apoiado em z = 0">⤓ Apoiar no chão</button><button type="button" class="btn sm" data-d3="centro" title="x = 0 e y = 0">⌖ Centrar</button><button type="button" class="btn sm" data-d3="oculta" title="Esconde do desenho e dos códigos (volta clicando na lista)">${o.oculto ? '◌ Mostrar' : '◌ Ocultar'}</button><button type="button" class="btn sm" data-d3="trava" title="Bloqueado: não é pego nem movido pelo desenho">${o.lock ? '🔓 Desbloquear' : '🔒 Bloquear'}</button></div><div class="muted small">Setas movem x/y e PageUp/PageDown movem z (Shift = passo fino); Ctrl+C/V/D copiam e duplicam.</div>`;
  }
  root.addEventListener('click', ev => {          // títulos de seção das propriedades: recolhem/abrem
    const h = ev.target.closest('.d3-prop .d3-sec'); if (!h) return; h.classList.toggle('fechado'); const f = h.classList.contains('fechado'); let n = h.nextElementSibling; while (n && !n.classList.contains('d3-sec')) { n.hidden = f; n = n.nextElementSibling; }
  });
  function camposPos() { const o = obj(sel); if (!o) return; ['x', 'y', 'z', 'x2', 'y2', 'z2', 'dx', 'dy', 'dz', 'a', 'b', 'c', 'r', 'h', 'topo'].forEach(k => { const i = root.querySelector(`.d3-prop [data-pk="${k}"]`); if (i && o[k] !== undefined) i.value = o[k]; }); }
  function codigo() {
    const f = $('.d3-fmt').value, so = sel; $('.d3-cod-tit').textContent = so ? 'Código do objeto selecionado' : (f === 'tikz' ? 'Código TikZ' : 'Código matplotlib');
    $('.d3-ta').value = f === 'tikz' ? tikz(so) : mpl(so);
  }
  function tudo() { const sp = root.querySelector('.d3-plano'); if (sp) sp.value = E.plano || 'xy'; lista(); props(); desenha(); if (aba === 'codigo') codigo(); root.querySelectorAll('[data-d3k]').forEach(c => { c.checked = c.dataset.d3k === 'alcasGiro' ? E.alcasGiro !== false : !!E[c.dataset.d3k]; }); }

  root.addEventListener('click', ev => {
    const fb = ev.target.closest('[data-face]'); if (fb) { selFace = fb.dataset.face; props(); desenha(); return; }
    const add = ev.target.closest('[data-add]'), it = ev.target.closest('.d3-it'), b = ev.target.closest('[data-d3]'), tb = ev.target.closest('[data-d3t]');
    if (add) { registra(); marcados = new Set(); sel = cria(add.dataset.add).id; root.querySelectorAll('.wf-menu').forEach(m => { m.hidden = true; }); tudo(); mudou(); cv.focus(); }
    else if (it) { if (ev.ctrlKey || ev.metaKey) marca(it.dataset.id); else { marcados = new Set(); sel = it.dataset.id; } selFace = null; tudo(); }
    else if (tb) { aba = tb.dataset.d3t; root.querySelectorAll('[data-d3t]').forEach(x => x.classList.toggle('on', x === tb)); root.querySelectorAll('[data-d3p]').forEach(x => { x.hidden = x.dataset.d3p !== aba; }); if (aba === 'codigo') codigo(); }
    else if (b) {
      const a = b.dataset.d3;
      if (a === 'topo') { const o = obj(sel); if (o && o.tipo === 'extrusao') { registra(); o.topo = +b.dataset.v; tudo(); mudou(); } }
      else if (a === 'frestaura') { const o = obj(sel); if (o) { registra(); delete o.faces; selFace = null; tudo(); mudou(); } }
      else if (a === 'desfaz') desfaz(); else if (a === 'refaz') refaz(); else if (a === 'dup') duplica(); else if (a === 'del') apaga();
      else if (a === 'copia') navigator.clipboard.writeText($('.d3-ta').value).then(() => T.aviso('Copiado.', 1500));
      else if (a === 'insere') T.desenho.ponte.insere(tikz(sel), []);
      else if (a === 'paraTikz') T.desenho.ponte.paraTikz(tikz(sel), []);
      else if (a === 'paraPy') T.desenho.ponte.paraMpl(mpl(sel));
      else if (a === 'ajusta') ajusta3();
      else if (a === 'copiar') copiaSel(); else if (a === 'colar') cola3();
      else if (a === 'agrupa') agrupa(); else if (a === 'desagrupa') desagrupa();
      else if (a === 'espelha') espelha(b.dataset.v, !!(root.querySelector('[data-esp-copia]') || {}).checked);
      else if (a === 'gira90') { const L = selecionados(); if (L.length) { registra(); const c = centroDe(L); L.forEach(m => giraObj(m, b.dataset.v, 90, c)); tudo(); mudou(); } }
      else if (a === 'chao') { const o = obj(sel); if (o) apoiaNoChao(o); }
      else if (a === 'centro') { const o = obj(sel); if (o) { registra(); mover(o, -o.x, -o.y, 0); tudo(); mudou(); } }
      else if (a === 'oculta' || a === 'trava') { const o = obj(sel); if (o) { registra(); const k = a === 'oculta' ? 'oculto' : 'lock'; if (o[k]) delete o[k]; else o[k] = true; tudo(); mudou(); } }
      else if (a === 'img-baixa' || a === 'img-copia') exportaImagem3D(a === 'img-copia');
    }
  });
  root.addEventListener('input', ev => {
    const fi = ev.target.closest('[data-fcor],[data-foculta]'); if (fi) { const o = obj(sel); if (!o || !selFace) return; o.faces = o.faces || {}; const f = o.faces[selFace] = o.faces[selFace] || {}; if (fi.dataset.fcor) f.cor = fi.value; else f.oculta = fi.checked; props(); desenha(); if (aba === 'codigo') codigo(); mudou(); return; }
    const i = ev.target.closest('[data-pk]'); if (!i) return; const o = obj(sel), k = i.dataset.pk, v = i.type === 'number' || i.type === 'range' ? +i.value : i.value;
    if (i.type === 'number' && !isFinite(v)) return;
    if (!o) { E.estilo[k] = k === 'w' || k === 'fop' ? +v : v; mudou(); return; }
    o[k] = (k === 'w' || k === 'fop') ? +v : v; desenha(); if (k === 'nome') lista(); if (aba === 'codigo') codigo(); mudou();
  });
  root.addEventListener('change', ev => { const i = ev.target.closest('[data-pk]'); if (i && i.tagName === 'SELECT' && sel && /^(orient|forma)$/.test(i.dataset.pk)) { props(); } if (ev.target.classList.contains('d3-plano')) { E.plano = ev.target.value; desenha(); mudou(); } if (ev.target.classList.contains('d3-vista') && ev.target.value) { const [az, el] = ev.target.value.split(',').map(Number); E.cam.az = az; E.cam.el = el; desenha(); mudou(); } if (ev.target.classList.contains('d3-fmt')) codigo(); const c = ev.target.closest('[data-d3k]'); if (c) { E[c.dataset.d3k] = c.checked; desenha(); mudou(); } });
  root.querySelector('.d3-prop').addEventListener('focusin', () => { if (obj(sel)) registraUmaVez(); });
  let regOk = false; function registraUmaVez() { if (!regOk) { registra(); regOk = true; setTimeout(() => { regOk = false; }, 1500); } }
  (function () { const dv = $('.d3-div'), lat = $('.d3-lado'); let larg = +(localStorage.getItem('wtex_d3_lat') || 320); lat.style.width = larg + 'px'; dv.addEventListener('pointerdown', ev => { ev.preventDefault(); dv.setPointerCapture(ev.pointerId); const x0 = ev.clientX, v0 = larg; const mv = e => { larg = Math.max(220, Math.min(560, v0 - (e.clientX - x0))); lat.style.width = larg + 'px'; }; const up = () => { dv.removeEventListener('pointermove', mv); dv.removeEventListener('pointerup', up); try { localStorage.setItem('wtex_d3_lat', larg); } catch (e) { /* sem armazenamento */ } }; dv.addEventListener('pointermove', mv); dv.addEventListener('pointerup', up); }); })();

  function exporta() { return JSON.stringify(E || novoE()); }
  function importa(s) {
    let d = null; try { d = JSON.parse(s); } catch (e) { /* vazio */ }
    E = d && Array.isArray(d.objs) ? Object.assign(novoE(), d) : novoE(); sel = null; marcados = new Set(); hist = []; fut = [];
    if (!E.objs.length && !d) { cria('cubo'); cria('esfera', { x: 3, y: 0, z: 1.2 }); cria('vet', { x: 0, y: 0, z: 0, dx: 0, dy: 0, dz: 3, stroke: '#c62828', w: 2 }); }
    tudo();
  }
  const mostra = () => { if (!E) importa(''); setTimeout(() => { tudo(); }, 30); };
  T.wd3 = { alcasTela: () => (obj(sel) ? alcas(obj(sel)).map(a => ({ tipo: a.tipo, eixo: a.eixo, centro: a.c ? telaDe(a.c) : null, xy: telaDe(a.p) })) : []), mostra, exporta, importa, aoMudar: cb => { aoMudarCb = cb; }, tikz: () => tikz(), mpl: () => mpl(),
    svg: op => svg3D(op || { recorte: true }), poligonos: id => poligonos(obj(id)), seleciona: ids => { const L = [].concat(ids || []); sel = L[0] || null; marcados = L.length > 1 ? new Set(L) : new Set(); tudo(); }, selecao: () => selecionados().map(o => o.id), gira: giraObj };
})(window.WTeX);
