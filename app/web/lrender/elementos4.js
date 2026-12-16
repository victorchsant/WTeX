/* LRender — curva implícita F(x,y)=0, superfície z=f(x,y) girando e geometria dinâmica (construções que dependem uma da outra).
   Mesmo contrato dos outros elementos (registrar: padrao, campos, montar, quadro, alcas). */
(function () {
  'use strict';
  const LR = window.LR, H = LR.H, S = LR.S, clamp = LR.clamp, prog = LR.prog, ease = LR.ease;
  const G3 = 'Matemática avançada';
  const num = (k, r, o) => Object.assign({ k, r, t: 'num', step: 1 }, o || {});
  const sel = (k, r, op, o) => Object.assign({ k, r, t: 'sel', op }, o || {});
  const cor = (k, r) => ({ k, r, t: 'cor' });
  const txt = (k, r, o) => Object.assign({ k, r, t: 'txt' }, o || {});
  const area = (k, r) => ({ k, r, t: 'area' });
  const hex = (h) => { h = String(h || '#888888').replace('#', ''); if (h.length === 3) h = h.split('').map((x) => x + x).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0); };
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const limpa = (e) => String(e == null ? '0' : e).replace(/\^/g, '**').replace(/\bln\b/g, 'log').replace(/\bsen\b/g, 'sin').replace(/\btg\b/g, 'tan').replace(/\bpi\b/gi, 'PI').replace(/\be\b/g, 'E');
  /** função das variáveis dadas; devolve null se a expressão não for válida */
  const funcao = (vars, e) => {
    try { const f = new Function(...vars, 'with(Math){ return (' + limpa(e) + '); }'); f(...vars.map(() => 0)); return (...a) => { try { const v = f(...a); return typeof v === 'number' ? v : NaN; } catch (er) { return NaN; } }; }
    catch (er) { return null; }
  };
  const aviso = (el, msg) => H('div', 'color:#ff5d6c;font:600 26px Segoe UI,Arial,sans-serif;max-width:900px;text-align:center', el, msg);

  /* ======================= CURVA IMPLÍCITA ======================= */
  /** marching squares: segmentos de F(x,y)=0 numa grade nx × ny */
  function contorno(F, x0, x1, y0, y1, nx, ny) {
    const dx = (x1 - x0) / nx, dy = (y1 - y0) / ny, v = [], segs = [];
    for (let j = 0; j <= ny; j++) { v.push([]); for (let i = 0; i <= nx; i++) v[j].push(F(x0 + i * dx, y0 + j * dy)); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => ({ x: x0 + a * dx, y: y0 + b * dy, v: v[b][a] }));
      if (q.some((p) => !isFinite(p.v))) continue;
      const corta = [];
      for (let k = 0; k < 4; k++) {
        const a = q[k], b = q[(k + 1) % 4];
        if ((a.v > 0) !== (b.v > 0)) { const t = a.v / (a.v - b.v); corta.push([a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t]); }
      }
      if (corta.length === 2) segs.push(corta);
      else if (corta.length === 4) {          // sela: o valor no centro decide como ligar
        const meio = F(q[0].x + dx / 2, q[0].y + dy / 2) > 0;
        if (meio === (q[0].v > 0)) segs.push([corta[0], corta[1]], [corta[2], corta[3]]); else segs.push([corta[3], corta[0]], [corta[1], corta[2]]);
      }
    }
    return segs;
  }
  LR.registrar({
    id: 'implicita', nome: 'Curva implícita F(x,y)=0', grupo: G3, icone: '∞', dur: 6, manim: false,
    padrao: { eq: '(x^2+y^2)^2 = 8*(x^2-y^2)', a0: 1, a1: 1, xmin: -4, xmax: 4, ymin: -2.5, ymax: 2.5, larg: 1000, grade: 'sim', cor: '#4aa3ff', cor2: '#ff9a3c', espessura: 5, entrada: 'desenhar' },
    campos: [area('eq', 'Equação em x e y (várias: separe por ;). Use a para um parâmetro'),
      num('a0', 'a no início', { step: 0.25 }), num('a1', 'a no fim', { step: 0.25 }),
      num('xmin', 'x mín', { lin: 'x' }), num('xmax', 'x máx', { lin: 'x' }), num('ymin', 'y mín', { lin: 'y' }), num('ymax', 'y máx', { lin: 'y' }),
      num('larg', 'Largura (px) — escala de x e y sempre igual', { step: 50, min: 300, max: 1800 }), sel('grade', 'Grade', ['sim', 'não']),
      cor('cor', 'Cor da 1ª curva'), cor('cor2', 'Cor das outras'), num('espessura', 'Espessura', { min: 1, max: 20 }), sel('entrada', 'Entrada', ['desenhar', 'nenhuma'])],
    montar(el, c) {
      const p = c.params;
      const eqs = String(p.eq).split(';').map((s) => s.trim()).filter(Boolean).map((s) => { const [e, d] = s.split('='); return funcao(['x', 'y', 'a'], d === undefined ? e : `(${e})-(${d})`); });
      if (!eqs.length || eqs.some((f) => !f)) { aviso(el, 'Não entendi a equação: ' + p.eq); return { erro: true }; }
      const G = LR.grafico(el, { f: '0', xmin: +p.xmin, xmax: +p.xmax, ymin: +p.ymin, ymax: +p.ymax, larg: +p.larg, grade: p.grade, rotx: 'x', roty: 'y' });
      const id = 'imp' + Math.random().toString(36).slice(2, 8), cp = S('clipPath', { id }, S('defs', {}, G.svg));
      const corte = S('rect', { x: G.X(+p.xmin) - 10, y: G.Y(+p.ymax) - 10, width: 0, height: (p.ymax - p.ymin) * G.unit + 20 }, cp);
      const g = S('g', { 'clip-path': `url(#${id})` }, G.gC);
      const paths = eqs.map((f, i) => S('path', { fill: 'none', stroke: i ? p.cor2 : p.cor, 'stroke-width': +p.espessura, 'stroke-linecap': 'round' }, g));
      return { G, eqs, paths, corte, a: null };
    },
    quadro(st, tl, c) {
      if (st.erro) return;
      const p = c.params, a = +p.a0 + (+p.a1 - +p.a0) * ease(prog(tl, 0.15 * c.dur, 0.9 * c.dur));
      const k = p.entrada === 'desenhar' ? ease(prog(tl, 0, Math.min(2, 0.4 * c.dur))) : 1;
      st.corte.setAttribute('width', ((p.xmax - p.xmin) * st.G.unit + 20) * k);
      if (st.a === a) return;
      st.a = a;
      const nx = 220, ny = Math.max(20, Math.round(nx * (p.ymax - p.ymin) / (p.xmax - p.xmin)));
      st.eqs.forEach((f, i) => {
        const segs = contorno((x, y) => f(x, y, a), +p.xmin, +p.xmax, +p.ymin, +p.ymax, nx, ny);
        st.paths[i].setAttribute('d', segs.map(([u, v]) => `M${st.G.X(u[0]).toFixed(1)} ${st.G.Y(u[1]).toFixed(1)}L${st.G.X(v[0]).toFixed(1)} ${st.G.Y(v[1]).toFixed(1)}`).join(''));
      });
    },
  });

  /* ======================= SUPERFÍCIE z = f(x,y) ======================= */
  LR.registrar({
    id: 'superficie', nome: 'Superfície 3D z = f(x,y)', grupo: G3, icone: '⛰', dur: 8, manim: false,
    padrao: { f: 'sin(x)*cos(y)', xmin: -3, xmax: 3, ymin: -3, ymax: 3, n: 30, larg: 900, achatar: 1, az0: 30, az1: 120, elev: 28, cor: '#1d4f91', cor2: '#ffb347', malha: '#0b0f1a', eixos: 'sim', entrada: 'crescer' },
    campos: [txt('f', 'z = f(x, y)'), num('xmin', 'x mín', { lin: 'x' }), num('xmax', 'x máx', { lin: 'x' }), num('ymin', 'y mín', { lin: 'y' }), num('ymax', 'y máx', { lin: 'y' }),
      num('n', 'Divisões da malha', { min: 8, max: 60 }), num('larg', 'Tamanho (px)', { step: 50, min: 300, max: 1800 }), num('achatar', 'Altura relativa de z (1 = mesma escala)', { step: 0.1, min: 0.1, max: 4 }),
      num('az0', 'Giro no início (graus)', { step: 10 }), num('az1', 'Giro no fim (graus)', { step: 10 }), num('elev', 'Inclinação da vista (graus)', { step: 5, min: 0, max: 90 }),
      cor('cor', 'Cor dos vales'), cor('cor2', 'Cor dos picos'), cor('malha', 'Linhas da malha'), sel('eixos', 'Eixos', ['sim', 'não']), sel('entrada', 'Entrada', ['crescer', 'nenhuma'])],
    montar(el, c) {
      const p = c.params, f = funcao(['x', 'y'], p.f);
      if (!f) { aviso(el, 'Não entendi a função: ' + p.f); return { erro: true }; }
      const n = Math.round(clamp(+p.n || 30, 4, 80)), larg = +p.larg || 900, pts = [];
      let zmin = Infinity, zmax = -Infinity;
      for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
        const x = +p.xmin + (p.xmax - p.xmin) * i / n, y = +p.ymin + (p.ymax - p.ymin) * j / n;
        let z = f(x, y); if (!isFinite(z) || Math.abs(z) > 1e6) z = null;
        if (z !== null) { zmin = Math.min(zmin, z); zmax = Math.max(zmax, z); }
        pts.push([x, y, z]);
      }
      if (!isFinite(zmin)) { aviso(el, 'A função não tem valores reais nesta região.'); return { erro: true }; }
      const cx = (+p.xmin + +p.xmax) / 2, cy = (+p.ymin + +p.ymax) / 2, cz = (zmin + zmax) / 2;
      const raio = Math.hypot(p.xmax - p.xmin, p.ymax - p.ymin, (zmax - zmin) * p.achatar) / 2;
      const unit = larg / 2 / raio, W = larg + 60, svg = S('svg', { width: W, height: W * 0.8, viewBox: `0 0 ${W} ${W * 0.8}` }, el);
      svg.style.overflow = 'visible';
      const g = S('g', {}, svg), faces = [], eixos = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const q = [j * (n + 1) + i, j * (n + 1) + i + 1, (j + 1) * (n + 1) + i + 1, (j + 1) * (n + 1) + i];
        if (q.some((k) => pts[k][2] === null)) continue;
        const zm = q.reduce((s, k) => s + pts[k][2], 0) / 4;
        faces.push({ q, tom: zmax > zmin ? (zm - zmin) / (zmax - zmin) : 0.5, n: S('polygon', { stroke: p.malha, 'stroke-width': 0.7, 'stroke-linejoin': 'round' }) });
      }
      if (p.eixos === 'sim') {          // cada eixo entra na mesma ordenação das faces, em pedaços, para a superfície poder escondê-lo
        const z0 = clamp(0, zmin, zmax), y0 = clamp(0, +p.ymin, +p.ymax), x0 = clamp(0, +p.xmin, +p.xmax), sobra = 1.12;
        const linhas = [['x', [cx - (cx - p.xmin) * sobra, y0, z0], [cx + (p.xmax - cx) * sobra, y0, z0]], ['y', [x0, cy - (cy - p.ymin) * sobra, z0], [x0, cy + (p.ymax - cy) * sobra, z0]],
          ['z', [x0, y0, cz - (cz - zmin) * 1.35 - raio * 0.08], [x0, y0, cz + (zmax - cz) * 1.35 + raio * 0.08]]];
        for (const [nome, a, b] of linhas) {
          for (let k = 0; k < 16; k++) eixos.push({ a: a.map((v, i) => v + (b[i] - v) * k / 16), b: a.map((v, i) => v + (b[i] - v) * (k + 1) / 16), n: S('line', { stroke: '#c9d4ee', 'stroke-width': 2.4, 'stroke-linecap': 'round' }) });
          const t = S('text', { fill: '#e8eefc', 'font-size': 30, 'font-style': 'italic', 'font-family': 'Cambria, Times New Roman, serif', 'text-anchor': 'middle', 'dominant-baseline': 'middle' }, svg);
          t.textContent = nome; eixos.push({ rotulo: t, a: b });
        }
      }
      return { g, pts, faces, eixos, unit, W, cx, cy, cz };
    },
    quadro(st, tl, c) {
      if (st.erro) return;
      const p = c.params, az = (+p.az0 + (+p.az1 - +p.az0) * ease(prog(tl, 0, c.dur))) * Math.PI / 180, el = +p.elev * Math.PI / 180;
      const cresce = p.entrada === 'crescer' ? ease(prog(tl, 0, Math.min(2, 0.35 * c.dur))) : 1;
      const ca = Math.cos(az), sa = Math.sin(az), ce = Math.cos(el), se = Math.sin(el);
      const proj = ([x, y, z]) => {
        const X = x - st.cx, Y = y - st.cy, Z = (z - st.cz) * p.achatar * cresce, u = X * ca - Y * sa, v = X * sa + Y * ca;
        return [st.W / 2 + u * st.unit, st.W * 0.4 - (Z * ce + v * se) * st.unit, v * ce - Z * se];          // o 3º valor é a profundidade (maior = mais longe)
      };
      const P = st.pts.map((q) => (q[2] === null ? null : proj(q)));
      const itens = st.faces.map((f) => ({ f, d: (P[f.q[0]][2] + P[f.q[1]][2] + P[f.q[2]][2] + P[f.q[3]][2]) / 4 }));
      for (const e of st.eixos) {
        if (e.rotulo) { const [x, y] = proj(e.a); e.rotulo.setAttribute('x', x); e.rotulo.setAttribute('y', y - 18); continue; }
        const a = proj(e.a), b = proj(e.b);
        e.n.setAttribute('x1', a[0]); e.n.setAttribute('y1', a[1]); e.n.setAttribute('x2', b[0]); e.n.setAttribute('y2', b[1]); itens.push({ e, d: (a[2] + b[2]) / 2 });
      }
      itens.sort((a, b) => b.d - a.d);
      for (const it of itens) {
        if (it.e) { st.g.appendChild(it.e.n); continue; }
        const f = it.f, q = f.q.map((k) => P[k]);
        f.n.setAttribute('points', q.map((v) => v[0].toFixed(1) + ',' + v[1].toFixed(1)).join(' '));
        const luz = clamp(0.78 + 0.22 * Math.abs((q[1][0] - q[0][0]) * (q[3][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[3][0] - q[0][0])) / (Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]) * Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]) || 1), 0, 1);
        f.n.setAttribute('fill', mix('#000000', mix(p.cor, p.cor2, f.tom), luz)); st.g.appendChild(f.n);
      }
    },
  });

  /* ======================= GEOMETRIA DINÂMICA ======================= */
  const AJUDA = 'Uma linha por objeto. ponto(x,y) · sobre(c, graus) ou sobre(A,B, t) · medio(A,B) · segmento · reta · circulo(centro, ponto ou raio) · poligono(A,B,C…) · perpendicular(P, r) · paralela(P, r) · projecao(P, r) · intersecao(a, b, 1 ou 2) · angulo(A,V,B) · comprimento(A,B). s vai de 0 a 1 durante o clipe. No fim da linha: cor #rrggbb ou "oculto".';
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const reta = (a, dx, dy) => ({ tipo: 'reta', a, d: [dx, dy] });
  const comoReta = (o) => {
    if (o.tipo === 'reta') return o;
    if (o.tipo === 'segmento') return reta(o.a, o.b[0] - o.a[0], o.b[1] - o.a[1]);
    throw new Error('aqui preciso de uma reta ou segmento');
  };
  const ponto = (o) => { if (!o || o.tipo !== 'ponto') throw new Error('aqui preciso de um ponto'); return o.p; };
  function cruza(A, B, qual) {
    const circ = (o) => o.tipo === 'circulo';
    if (!circ(A) && !circ(B)) {
      const r = comoReta(A), s = comoReta(B), det = r.d[0] * s.d[1] - r.d[1] * s.d[0];
      if (Math.abs(det) < 1e-12) return [NaN, NaN];
      const t = ((s.a[0] - r.a[0]) * s.d[1] - (s.a[1] - r.a[1]) * s.d[0]) / det;
      return [r.a[0] + t * r.d[0], r.a[1] + t * r.d[1]];
    }
    if (circ(A) && circ(B)) {
      const d = dist(A.c, B.c), a = (A.r * A.r - B.r * B.r + d * d) / (2 * d), h = Math.sqrt(A.r * A.r - a * a), ux = (B.c[0] - A.c[0]) / d, uy = (B.c[1] - A.c[1]) / d, k = qual === 2 ? -1 : 1;
      return [A.c[0] + a * ux - k * h * uy, A.c[1] + a * uy + k * h * ux];
    }
    const C = circ(A) ? A : B, r = comoReta(circ(A) ? B : A), L = Math.hypot(r.d[0], r.d[1]), ux = r.d[0] / L, uy = r.d[1] / L;
    const t = (C.c[0] - r.a[0]) * ux + (C.c[1] - r.a[1]) * uy, px = r.a[0] + t * ux, py = r.a[1] + t * uy, h = Math.sqrt(C.r * C.r - (px - C.c[0]) ** 2 - (py - C.c[1]) ** 2), k = qual === 2 ? -1 : 1;
    return [px + k * h * ux, py + k * h * uy];
  }
  const argumentos = (s) => { const l = []; let nivel = 0, a = ''; for (const ch of s) { if (ch === '(') nivel++; if (ch === ')') nivel--; if (ch === ',' && !nivel) { l.push(a.trim()); a = ''; } else a += ch; } if (a.trim()) l.push(a.trim()); return l; };
  /** calcula a construção no instante s (0..1): lista de objetos na ordem do texto */
  LR.construir = (codigo, s) => {
    const nomes = new Map(), objs = [], erros = [];
    String(codigo || '').split('\n').forEach((bruta, i) => {
      let linha = bruta.split('//')[0].trim(); if (!linha) return;
      let corObj = null, oculto = false;
      linha = linha.replace(/\s+(#[0-9a-fA-F]{6}|oculto)\b/g, (m, x) => { if (x === 'oculto') oculto = true; else corObj = x; return ''; });
      try {
        const m = linha.match(/^(?:([A-Za-z_][\w']*)\s*=\s*)?([a-zç]+)\s*\((.*)\)$/i);
        if (!m) throw new Error('escreva nome = tipo(...)');
        const [, nome, tipo, resto] = m, args = argumentos(resto);
        const ref = (k) => { const o = nomes.get(args[k]); if (!o) throw new Error('não conheço "' + args[k] + '"'); return o; };
        const val = (k) => { const f = funcao(['s'], args[k]); const v = f ? f(s) : NaN; if (!isFinite(v)) throw new Error('não entendi o número "' + args[k] + '"'); return v; };
        const pt = (k) => ponto(ref(k));
        let o;
        if (tipo === 'ponto') o = { tipo: 'ponto', p: [val(0), val(1)], livre: args.every((a) => /^-?\d+(\.\d+)?$/.test(a)), linha: i };
        else if (tipo === 'medio') { const a = pt(0), b = pt(1); o = { tipo: 'ponto', p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }
        else if (tipo === 'sobre') {
          if (args.length === 2) { const C = ref(0); if (C.tipo !== 'circulo') throw new Error('sobre(c, graus) precisa de um círculo'); const t = val(1) * Math.PI / 180; o = { tipo: 'ponto', p: [C.c[0] + C.r * Math.cos(t), C.c[1] + C.r * Math.sin(t)] }; }
          else { const a = pt(0), b = pt(1), t = val(2); o = { tipo: 'ponto', p: [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t] }; }
        } else if (tipo === 'segmento') o = { tipo, a: pt(0), b: pt(1) };
        else if (tipo === 'reta') { const a = pt(0), b = pt(1); o = reta(a, b[0] - a[0], b[1] - a[1]); }
        else if (tipo === 'circulo') { const c0 = pt(0), outro = nomes.get(args[1]); o = { tipo, c: c0, r: outro ? dist(c0, ponto(outro)) : Math.abs(val(1)) }; }
        else if (tipo === 'poligono') o = { tipo, v: args.map((_, k) => pt(k)) };
        else if (tipo === 'perpendicular' || tipo === 'paralela') { const P = pt(0), r = comoReta(ref(1)); o = tipo === 'paralela' ? reta(P, r.d[0], r.d[1]) : reta(P, -r.d[1], r.d[0]); }
        else if (tipo === 'projecao') { const P = pt(0), r = comoReta(ref(1)), L = r.d[0] ** 2 + r.d[1] ** 2, t = ((P[0] - r.a[0]) * r.d[0] + (P[1] - r.a[1]) * r.d[1]) / L; o = { tipo: 'ponto', p: [r.a[0] + t * r.d[0], r.a[1] + t * r.d[1]] }; }
        else if (tipo === 'intersecao') o = { tipo: 'ponto', p: cruza(ref(0), ref(1), args[2] ? val(2) : 1) };
        else if (tipo === 'angulo') o = { tipo, a: pt(0), v: pt(1), b: pt(2) };
        else if (tipo === 'comprimento') o = { tipo, a: pt(0), b: pt(1) };
        else throw new Error('não conheço o tipo "' + tipo + '"');
        Object.assign(o, { nome: nome || '', cor: corObj, oculto });
        if (nome) nomes.set(nome, o);
        objs.push(o);
      } catch (er) { erros.push(`linha ${i + 1}: ${er.message}`); }
    });
    return { objs, erros };
  };
  const EXEMPLO = 'O = ponto(0, 0)\nA = ponto(-3, 0)\nB = ponto(3, 0)\nc = circulo(O, B)\nC = sobre(c, 20 + 140*s)\nt = poligono(A, B, C) #3ddc97\nangulo(A, C, B) #ff9a3c\nsegmento(O, C)';
  LR.registrar({
    id: 'geometria', nome: 'Geometria dinâmica', grupo: G3, icone: '📐', dur: 8, manim: false,
    padrao: { codigo: EXEMPLO, xmin: -5, xmax: 5, ymin: -3.5, ymax: 3.8, larg: 1000, eixos: 'não', nomes: 'sim', cor: '#4aa3ff', corPonto: '#ffffff', espessura: 4, s0: 0, s1: 1, entrada: 'em sequência' },
    campos: [area('codigo', AJUDA), num('s0', 's no início', { step: 0.1 }), num('s1', 's no fim', { step: 0.1 }),
      num('xmin', 'x mín', { lin: 'x' }), num('xmax', 'x máx', { lin: 'x' }), num('ymin', 'y mín', { lin: 'y' }), num('ymax', 'y máx', { lin: 'y' }),
      num('larg', 'Largura (px) — escala de x e y igual', { step: 50, min: 300, max: 1800 }), sel('eixos', 'Eixos e grade', ['sim', 'não']), sel('nomes', 'Nomes dos pontos', ['sim', 'não']),
      cor('cor', 'Cor das linhas'), cor('corPonto', 'Cor dos pontos'), num('espessura', 'Espessura', { min: 1, max: 14 }), sel('entrada', 'Entrada', ['em sequência', 'nenhuma'])],
    montar(el, c) {
      const p = c.params;
      let G;
      if (p.eixos === 'sim') G = LR.grafico(el, { f: '0', xmin: +p.xmin, xmax: +p.xmax, ymin: +p.ymin, ymax: +p.ymax, larg: +p.larg, grade: 'sim', rotx: 'x', roty: 'y' });
      else {
        const unit = +p.larg / (p.xmax - p.xmin), pad = 28, W = +p.larg + 2 * pad, Hh = (p.ymax - p.ymin) * unit + 2 * pad;
        const svg = S('svg', { width: W, height: Hh, viewBox: `0 0 ${W} ${Hh}` }, el); svg.style.overflow = 'visible';
        G = { svg, unit, gC: S('g', {}, svg), X: (x) => pad + (x - p.xmin) * unit, Y: (y) => pad + (p.ymax - y) * unit };
      }
      return { G, g: S('g', {}, G.svg), feito: null };
    },
    quadro(st, tl, c) {
      const p = c.params, G = st.G, s = +p.s0 + (+p.s1 - +p.s0) * ease(prog(tl, 0.25 * c.dur, 0.95 * c.dur));
      const { objs, erros } = LR.construir(p.codigo, s);
      const e = +p.espessura, X = G.X, Y = G.Y;
      st.g.textContent = '';
      const visiveis = objs.filter((o) => !o.oculto), passo = p.entrada === 'em sequência' ? Math.min(2.5, 0.3 * c.dur) / Math.max(1, visiveis.length) : 0;
      const pontos = [];
      visiveis.forEach((o, i) => {
        const k = passo ? ease(prog(tl, i * passo, i * passo + Math.max(0.3, passo * 2))) : 1;
        if (k <= 0) return;
        const corO = o.cor || p.cor, linha = (a, b, extra) => { if ([...a, ...b].every(isFinite)) S('line', Object.assign({ x1: X(a[0]), y1: Y(a[1]), x2: X(a[0] + (b[0] - a[0]) * k), y2: Y(a[1] + (b[1] - a[1]) * k), stroke: corO, 'stroke-width': e, 'stroke-linecap': 'round' }, extra || {}), st.g); };
        const texto = (x, y, t, fill) => { const n = S('text', { x, y, fill, 'font-size': 30, 'font-family': 'Cambria, Times New Roman, serif', 'text-anchor': 'middle', 'dominant-baseline': 'middle', opacity: k, stroke: '#0b0f1a', 'stroke-width': 5, 'paint-order': 'stroke' }, st.g); n.textContent = t; };
        if (o.tipo === 'ponto') pontos.push([o, k]);
        else if (o.tipo === 'segmento') linha(o.a, o.b);
        else if (o.tipo === 'reta') { const L = Math.hypot(o.d[0], o.d[1]), R = (p.xmax - p.xmin) + (p.ymax - p.ymin), ux = o.d[0] / L * R, uy = o.d[1] / L * R; linha([o.a[0] - ux, o.a[1] - uy], [o.a[0] + ux, o.a[1] + uy], { 'stroke-width': e * 0.7 }); }
        else if (o.tipo === 'circulo') { if ([...o.c, o.r].every(isFinite)) S('circle', { cx: X(o.c[0]), cy: Y(o.c[1]), r: o.r * G.unit, fill: 'none', stroke: corO, 'stroke-width': e, 'stroke-dasharray': `${2 * Math.PI * o.r * G.unit * k} 99999` }, st.g); }
        else if (o.tipo === 'poligono') { if (o.v.every((q) => q.every(isFinite))) S('polygon', { points: o.v.map((q) => X(q[0]) + ',' + Y(q[1])).join(' '), fill: corO, 'fill-opacity': 0.18 * k, stroke: corO, 'stroke-opacity': k, 'stroke-width': e, 'stroke-linejoin': 'round' }, st.g); }
        else if (o.tipo === 'angulo') {
          const a1 = Math.atan2(o.a[1] - o.v[1], o.a[0] - o.v[0]), a2 = Math.atan2(o.b[1] - o.v[1], o.b[0] - o.v[0]);
          let d = a2 - a1; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
          if (!isFinite(d)) return;
          const R = 46, vx = X(o.v[0]), vy = Y(o.v[1]), em = (ang, r) => [vx + r * Math.cos(ang), vy - r * Math.sin(ang)], graus = Math.abs(d) * 180 / Math.PI;
          if (Math.abs(graus - 90) < 0.5) { const q = [em(a1, R * 0.7), em(a1 + d / 2, R * 0.99), em(a1 + d, R * 0.7)]; S('polyline', { points: q.map((v) => v.join(',')).join(' '), fill: 'none', stroke: corO, 'stroke-width': e * 0.8, opacity: k }, st.g); }
          else { const u = em(a1, R), v = em(a1 + d, R); S('path', { d: `M${vx} ${vy}L${u[0]} ${u[1]}A${R} ${R} 0 0 ${d > 0 ? 0 : 1} ${v[0]} ${v[1]}Z`, fill: corO, 'fill-opacity': 0.3 * k, stroke: corO, 'stroke-width': e * 0.6, opacity: k }, st.g); }
          const t = em(a1 + d / 2, R + 34); texto(t[0], t[1], Math.round(graus) + '°', corO);
        } else if (o.tipo === 'comprimento') {
          if (![...o.a, ...o.b].every(isFinite)) return;
          const dx = X(o.b[0]) - X(o.a[0]), dy = Y(o.b[1]) - Y(o.a[1]), L = Math.hypot(dx, dy) || 1;
          texto((X(o.a[0]) + X(o.b[0])) / 2 - dy / L * 28, (Y(o.a[1]) + Y(o.b[1])) / 2 + dx / L * 28, dist(o.a, o.b).toFixed(2).replace('.', ','), corO);
        }
      });
      /* pontos por cima; o nome fica do lado de fora da figura */
      const meio = pontos.reduce((m, [o]) => [m[0] + (o.p[0] || 0) / pontos.length, m[1] + (o.p[1] || 0) / pontos.length], [0, 0]);
      for (const [o, k] of pontos) {
        if (!o.p.every(isFinite)) continue;
        S('circle', { cx: X(o.p[0]), cy: Y(o.p[1]), r: e * 1.8 * k, fill: o.cor || p.corPonto, stroke: '#0b0f1a', 'stroke-width': 2 }, st.g);
        if (p.nomes === 'sim' && o.nome) {
          let ux = o.p[0] - meio[0], uy = o.p[1] - meio[1]; const L = Math.hypot(ux, uy); if (L < 0.15) { ux = 0; uy = -1; } else { ux /= L; uy /= L; }
          const n = S('text', { x: X(o.p[0]) + ux * 32, y: Y(o.p[1]) - uy * 32, fill: o.cor || p.corPonto, 'font-size': 32, 'font-style': 'italic', 'font-family': 'Cambria, Times New Roman, serif', 'text-anchor': 'middle', 'dominant-baseline': 'middle', opacity: k, stroke: '#0b0f1a', 'stroke-width': 5, 'paint-order': 'stroke' }, st.g);
          n.textContent = o.nome;
        }
      }
      if (erros.length) erros.slice(0, 4).forEach((m, i) => { const n = S('text', { x: 10, y: 30 + 30 * i, fill: '#ff5d6c', 'font-size': 24, 'font-family': 'Segoe UI, Arial, sans-serif' }, st.g); n.textContent = m; });
    },
    /* os pontos escritos com dois números podem ser arrastados no palco: o texto é atualizado */
    alcas(c, st) {
      const p = c.params;
      return LR.construir(p.codigo, +p.s0).objs.filter((o) => o.tipo === 'ponto' && o.livre && !o.oculto).map((o) => ({
        svg: st.G.svg, ux: st.G.X(o.p[0]), uy: st.G.Y(o.p[1]), nome: 'Ponto ' + o.nome,
        set(u, v) {
          if (window.E && window.E.gravando) return;
          const x = Math.round((+p.xmin + (u - st.G.X(+p.xmin)) / st.G.unit) * 10) / 10, y = Math.round((+p.ymax - (v - st.G.Y(+p.ymax)) / st.G.unit) * 10) / 10;
          const linhas = p.codigo.split('\n');
          linhas[o.linha] = linhas[o.linha].replace(/ponto\s*\([^)]*\)/i, `ponto(${x}, ${y})`);
          p.codigo = linhas.join('\n');
        },
      }));
    },
  });
})();
