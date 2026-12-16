/* Setas que se ajustam sozinhas para não passar por cima nem por baixo dos blocos. Usado nos Diagramas do TexAnalyst e no Wgeometry.
 * Três formatos: 'reta' (um traço; se houver bloco no caminho, quebra e contorna), 'orto' (só ângulos retos) e 'curva' (arco; se o arco
 * bater num bloco, tenta outras aberturas e, no fim, uma linha suave que contorna).
 * Funções puras (sem tela), em pixels: recebem as caixas {id: {x, y, w, h}} e as ligações {id, de, para, texto, formato} e devolvem,
 * para cada ligação, {tipo: 'linha' | 'q' | 'suave', pts, raio, rot: {x, y, em_pe}} — ou null quando não há caminho (blocos um em cima do outro). */
const Rotas = (() => {
  const CURVA = 40;                 // custo de cada quebra, em pixels de caminho (prefere poucas quebras)
  const PASSO_FAIXA = 12;           // distância entre setas que andariam uma em cima da outra
  const RETO_NA_PONTA = 30;         // a última perna da seta (a que leva à ponta) tem pelo menos isto: nada de quebra colada na cabeça
  const RETO_NA_SAIDA = 16;         // idem na saída do bloco de origem

  /** o segmento horizontal ou vertical a–b entra na caixa c aumentada de g? */
  function cruza(a, b, c, g) {
    const x0 = c.x - g, x1 = c.x + c.w + g, y0 = c.y - g, y1 = c.y + c.h + g;
    return Math.max(a[0], b[0]) > x0 + 0.01 && Math.min(a[0], b[0]) < x1 - 0.01 && Math.max(a[1], b[1]) > y0 + 0.01 && Math.min(a[1], b[1]) < y1 - 0.01;
  }
  const cruzaAlguma = (a, b, caixas, g) => caixas.some(c => cruza(a, b, c, g));
  const R = v => Math.round(v * 10) / 10;

  /** grade única para todas as setas: as linhas passam a M pixels das bordas e pelo meio de cada bloco */
  function montaGrade(caixas, M) {
    const eixo = vs => [...new Set(vs.map(R))].sort((a, b) => a - b);
    const xs = eixo([].concat(...caixas.map(c => [c.x - M, c.x + c.w / 2, c.x + c.w + M])));
    const ys = eixo([].concat(...caixas.map(c => [c.y - M, c.y + c.h / 2, c.y + c.h + M])));
    const NX = xs.length, NY = ys.length, livreH = new Uint8Array(NX * NY).fill(1), livreV = new Uint8Array(NX * NY).fill(1);          // trecho que sai do ponto para a direita / para baixo
    const G = M * 0.7;
    const primeiro = (v, a) => { let i = 0, j = v.length; while (i < j) { const m = (i + j) >> 1; if (v[m] <= a) i = m + 1; else j = m; } return i; };
    caixas.forEach(c => {
      const x0 = c.x - G, x1 = c.x + c.w + G, y0 = c.y - G, y1 = c.y + c.h + G;
      for (let iy = primeiro(ys, y0 + 0.01); iy < NY && ys[iy] < y1 - 0.01; iy++) for (let ix = Math.max(0, primeiro(xs, x0) - 1); ix < NX - 1 && xs[ix] < x1 - 0.01; ix++) if (xs[ix + 1] > x0 + 0.01) livreH[iy * NX + ix] = 0;
      for (let ix = primeiro(xs, x0 + 0.01); ix < NX && xs[ix] < x1 - 0.01; ix++) for (let iy = Math.max(0, primeiro(ys, y0) - 1); iy < NY - 1 && ys[iy] < y1 - 0.01; iy++) if (ys[iy + 1] > y0 + 0.01) livreV[iy * NX + ix] = 0;
    });
    return {xs, ys, NX, NY, livreH, livreV, M};
  }

  /** saídas pelo meio de cada lado do bloco (0 direita, 1 baixo, 2 esquerda, 3 cima), só as que não batem em outro */
  function portas(g, c, caixas) {
    const cx = c.x + c.w / 2, cy = c.y + c.h / 2, M = g.M;
    return [[c.x + c.w, cy, c.x + c.w + M, cy, 0], [cx, c.y + c.h, cx, c.y + c.h + M, 1], [c.x, cy, c.x - M, cy, 2], [cx, c.y, cx, c.y - M, 3]]
      .filter(([bx, by, sx, sy]) => !cruzaAlguma([bx, by], [sx, sy], caixas.filter(o => o !== c), 1))
      .map(([bx, by, sx, sy, d]) => ({borda: [bx, by], ix: g.xs.indexOf(R(sx)), iy: g.ys.indexOf(R(sy)), d}))
      .filter(p => p.ix >= 0 && p.iy >= 0);
  }

  /** menor caminho (A*) entre os blocos A e B, contando as quebras */
  function caminho(g, A, B, caixas) {
    const saidas = portas(g, A, caixas), chegadas = portas(g, B, caixas);
    if (!saidas.length || !chegadas.length) return null;
    const {xs, ys, NX, NY, livreH, livreV, M} = g;
    const custo = new Float64Array(NX * NY * 4).fill(-1), veio = new Array(NX * NY * 4), fila = [];
    const falta = (x, y) => Math.max(B.x - x, 0, x - B.x - B.w) + Math.max(B.y - y, 0, y - B.y - B.h);
    const poe = n => { let i = fila.length; fila.push(n); while (i) { const p = (i - 1) >> 1; if (fila[p].f <= n.f) break; fila[i] = fila[p]; i = p; } fila[i] = n; };
    const tira = () => {
      const r = fila[0], u = fila.pop();
      if (fila.length) { let i = 0; for (;;) { let m = 2 * i + 1; if (m >= fila.length) break; if (m + 1 < fila.length && fila[m + 1].f < fila[m].f) m++; if (fila[m].f >= u.f) break; fila[i] = fila[m]; i = m; } fila[i] = u; }
      return r;
    };
    saidas.forEach(s => poe({c: M, f: M + falta(xs[s.ix], ys[s.iy]), ix: s.ix, iy: s.iy, d: s.d, de: null, porta: s}));
    while (fila.length) {
      const n = tira();
      if (n.fim) {
        const pts = [n.fim.borda]; let k = n.de;
        while (k !== null) { const q = Math.floor(k / 4); pts.push([xs[q % NX], ys[Math.floor(q / NX)]]); const v = veio[k]; if (v.porta) { pts.push(v.porta.borda); break; } k = v.de; }
        return enxuga(pts.reverse());
      }
      const k = (n.iy * NX + n.ix) * 4 + n.d;
      if (custo[k] >= 0) continue;
      custo[k] = n.c; veio[k] = n;
      for (const c of chegadas) if (c.ix === n.ix && c.iy === n.iy && n.d !== c.d) { const tot = n.c + M + (n.d === (c.d + 2) % 4 ? 0 : CURVA); poe({c: tot, f: tot, ix: n.ix, iy: n.iy, d: n.d, de: k, fim: c}); }
      for (let d = 0; d < 4; d++) {
        if (d === (n.d + 2) % 4) continue;
        const ix = n.ix + (d === 0 ? 1 : d === 2 ? -1 : 0), iy = n.iy + (d === 1 ? 1 : d === 3 ? -1 : 0);
        if (ix < 0 || iy < 0 || ix >= NX || iy >= NY || custo[(iy * NX + ix) * 4 + d] >= 0) continue;
        if (!(d === 0 ? livreH[n.iy * NX + n.ix] : d === 2 ? livreH[iy * NX + ix] : d === 1 ? livreV[n.iy * NX + n.ix] : livreV[iy * NX + ix])) continue;
        const tot = n.c + Math.abs(xs[ix] - xs[n.ix]) + Math.abs(ys[iy] - ys[n.iy]) + (d === n.d ? 0 : CURVA);
        poe({c: tot, f: tot + falta(xs[ix], ys[iy]), ix, iy, d, de: k});
      }
    }
    return null;
  }

  /** tira os pontos repetidos e os que estão no meio de um trecho reto */
  function enxuga(pts) {
    const u = pts.filter((p, i) => !i || Math.abs(p[0] - pts[i - 1][0]) > 0.2 || Math.abs(p[1] - pts[i - 1][1]) > 0.2);
    return u.filter((p, i) => i === 0 || i === u.length - 1 || !((Math.abs(u[i - 1][0] - p[0]) < 0.2 && Math.abs(p[0] - u[i + 1][0]) < 0.2) || (Math.abs(u[i - 1][1] - p[1]) < 0.2 && Math.abs(p[1] - u[i + 1][1]) < 0.2)));
  }

  /** setas que andariam uma em cima da outra ganham faixas paralelas (sem entrar em nenhum bloco) */
  function separa(rotas, ligacoes, porId, caixas) {
    const trechos = () => { const t = []; rotas.forEach((pts, r) => { if (pts) for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], v = Math.abs(a[0] - b[0]) < 0.2; t.push({r, i, v, pos: v ? a[0] : a[1], ini: Math.min(v ? a[1] : a[0], v ? b[1] : b[0]), fim: Math.max(v ? a[1] : a[0], v ? b[1] : b[0])}); } }); return t; };
    const colide = (s, pos, outros) => outros.some(o => o.v === s.v && o.r !== s.r && Math.abs(o.pos - pos) < PASSO_FAIXA - 1 && Math.min(o.fim, s.fim) - Math.max(o.ini, s.ini) > 4);
    for (let r = 1; r < rotas.length; r++) {
      if (!rotas[r] || (ligacoes[r].q && Object.keys(ligacoes[r].q).length)) continue;          // quebra escolhida por você: ninguém empurra
      for (let i = 0; i < rotas[r].length - 1; i++) {
        const todos = trechos(), s = todos.find(t => t.r === r && t.i === i), antes = todos.filter(t => t.r < r);
        if (!s || !colide(s, s.pos, antes)) continue;
        for (const k of [1, -1, 2, -2, 3, -3]) {
          const pos = s.pos + k * PASSO_FAIXA, pts = rotas[r].map(p => p.slice()), e = s.v ? 0 : 1;
          pts[i][e] = pos; pts[i + 1][e] = pos;
          const noLado = (p, c) => e === 0 ? p > c.x + 6 && p < c.x + c.w - 6 : p > c.y + 6 && p < c.y + c.h - 6;          // a ponta continua encostada no mesmo lado do bloco
          if (i === 0 && !noLado(pos, porId[ligacoes[r].de])) continue;
          if (i + 1 === pts.length - 1 && !noLado(pos, porId[ligacoes[r].para])) continue;
          let ruim = colide(s, pos, antes);
          for (let j = Math.max(0, i - 1); !ruim && j <= Math.min(pts.length - 2, i + 1); j++) {
            const donos = [j === 0 ? porId[ligacoes[r].de] : null, j === pts.length - 2 ? porId[ligacoes[r].para] : null];          // o primeiro e o último trecho encostam no próprio bloco
            ruim = cruzaAlguma(pts[j], pts[j + 1], caixas.filter(c => !donos.includes(c)), 2) || donos.some(c => c && cruza(pts[j], pts[j + 1], c, -0.5));
          }
          if (!ruim) { rotas[r] = pts; break; }
        }
      }
    }
  }

  /** um segmento ao longo do traçado cruza algum bloco que não seja dono de uma das pontas? */
  function trechoRuim(pts, j, A, B, caixas) {
    const n = pts.length, donos = [j === 0 ? A : null, j === n - 2 ? B : null];
    return cruzaAlguma(pts[j], pts[j + 1], caixas.filter(c => !donos.includes(c)), 2) || donos.some(c => c && cruza(pts[j], pts[j + 1], c, -0.5));
  }

  /** a perna que chega à ponta é curta (a quina fica colada na cabeça da seta): empurra a quina para trás até o mínimo, se couber */
  function alongaPonta(pts, min, A, B, caixas) {
    const n = pts.length; if (n < 3) return;
    const e = pts[n - 1], c = pts[n - 2], q = pts[n - 3], h = Math.abs(e[1] - c[1]) < 0.2, ax = h ? 0 : 1;
    if (Math.abs(e[ax] - c[ax]) >= min - 0.5 || Math.abs(q[ax] - c[ax]) > 0.2) return;
    const dir = Math.sign(c[ax] - e[ax]) || 1, novo = e[ax] + dir * min, copia = pts.map(p => p.slice());
    copia[n - 2][ax] = novo; copia[n - 3][ax] = novo;
    if (n === 3) { const lo = (ax === 0 ? A.x : A.y) + 6, hi = (ax === 0 ? A.x + A.w : A.y + A.h) - 6; if (novo < lo || novo > hi) return; }          // a saída continua encostada no mesmo lado do bloco de origem
    else { const r = copia[n - 4], antes = (q[ax] - r[ax]), depois = (novo - r[ax]); if (antes * depois <= 0 || Math.abs(depois) < 4) return; }
    for (let j = Math.max(0, n - 4); j <= n - 2; j++) if (trechoRuim(copia, j, A, B, caixas)) return;
    for (let j = 0; j < n; j++) pts[j] = copia[j];
  }

  /** a perna do meio de um caminho em Z/S (sai, anda, vira, anda, chega) vai para o meio do espaço livre entre as duas pernas das pontas:
   *  quebra simétrica, longe da saída e longe da cabeça da seta. Só se couberem os mínimos de cada ponta e nada for atravessado. */
  function centraliza(pts, A, B, caixas, q) {
    const n = pts.length; if (n < 4) return;
    for (let j = 1; j <= n - 3; j++) {
      const a = pts[j], b = pts[j + 1], vert = Math.abs(a[0] - b[0]) < 0.2, ax = vert ? 0 : 1;
      if (!vert && Math.abs(a[1] - b[1]) >= 0.2) continue;
      const de = pts[j - 1][ax], ate = pts[j + 2][ax];
      if (Math.abs(ate - de) < 2 * 10) continue;
      const dir = Math.sign(ate - de), minA = j - 1 === 0 ? RETO_NA_SAIDA : 12, minB = j + 1 === n - 2 ? RETO_NA_PONTA : 12;
      const lo = de + dir * minA, hi = ate - dir * minB;
      if ((hi - lo) * dir < 0 && !(q && q[j] !== undefined)) continue;
      const meio = q && q[j] !== undefined ? de + (ate - de) * q[j] : (de + ate) / 2, alvo = dir > 0 ? Math.min(Math.max(meio, lo), hi) : Math.max(Math.min(meio, lo), hi);
      if (Math.abs(alvo - a[ax]) < 1) continue;
      const copia = pts.map(p => p.slice()); copia[j][ax] = alvo; copia[j + 1][ax] = alvo;
      let ruim = false;
      for (let k = Math.max(0, j - 1); k <= Math.min(n - 2, j + 1) && !ruim; k++) ruim = trechoRuim(copia, k, A, B, caixas);
      if (!ruim) pts[j][ax] = pts[j + 1][ax] = alvo;
    }
  }

  /** setas que saem ou chegam pelo mesmo lado de um bloco: pontas espalhadas em intervalos iguais, em vez de todas no meio (cabeças sobrepostas) */
  function espalhaPontas(rotas, ligacoes, porId, caixas) {
    const grupos = {};
    rotas.forEach((pts, r) => {
      if (!pts || pts.length < 3) return;
      const n = pts.length;
      [[0, 1, 2, 'de'], [n - 1, n - 2, n - 3, 'para']].forEach(([i, k, f, quem]) => {
        const c = porId[ligacoes[r][quem]], p = pts[i], q = pts[k], horiz = Math.abs(p[1] - q[1]) < 0.2, vert = Math.abs(p[0] - q[0]) < 0.2;
        let lado = null;
        if (horiz && Math.abs(p[0] - c.x) < 1.5) lado = 'E'; else if (horiz && Math.abs(p[0] - c.x - c.w) < 1.5) lado = 'D';
        else if (vert && Math.abs(p[1] - c.y) < 1.5) lado = 'C'; else if (vert && Math.abs(p[1] - c.y - c.h) < 1.5) lado = 'B';
        if (!lado) return;
        (grupos[quem === 'de' ? ligacoes[r].de + lado : ligacoes[r].para + lado] = grupos[quem === 'de' ? ligacoes[r].de + lado : ligacoes[r].para + lado] || []).push({r, i, k, f, c, lado, ax: horiz ? 1 : 0, longe: pts[f] ? pts[f][horiz ? 1 : 0] : p[horiz ? 1 : 0]});
      });
    });
    Object.values(grupos).forEach(g => {
      if (g.length < 2) return;
      g.sort((a, b) => a.longe - b.longe);
      const c = g[0].c, ax = g[0].ax, ini = ax === 1 ? c.y : c.x, tam = ax === 1 ? c.h : c.w;
      g.forEach((s, m) => {
        const pos = ini + tam * (m + 1) / (g.length + 1), pts = rotas[s.r], copia = pts.map(p => p.slice());
        copia[s.i][ax] = pos; copia[s.k][ax] = pos;
        const n = pts.length, A = porId[ligacoes[s.r].de], B = porId[ligacoes[s.r].para];
        for (let j = 0; j < n - 1; j++) if (trechoRuim(copia, j, A, B, caixas)) return;
        rotas[s.r] = copia;
      });
    });
  }

  /** lugar do nome da relação: num trecho do caminho onde o quadrinho não cubra bloco nem outro nome (em pé nos corredores estreitos) */
  function lugarDoNome(pts, texto, caixas, usados) {
    const L = (texto || '').length * 7.2 + 10, trechos = pts.slice(1).map((b, i) => ({a: pts[i], b, c: Math.abs(b[0] - pts[i][0]) + Math.abs(b[1] - pts[i][1])})).sort((p, q) => q.c - p.c);
    const livre = q => !caixas.some(c => q.x0 < c.x + c.w && q.x1 > c.x && q.y0 < c.y + c.h && q.y1 > c.y) && !usados.some(c => q.x0 < c.x1 && q.x1 > c.x0 && q.y0 < c.y1 && q.y1 > c.y0);
    const ret = (x, y, emPe) => { const w = emPe ? 18 : L, h = emPe ? L : 18; return {x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2}; };
    const tenta = (x, y, emPe) => { const q = ret(x, y, emPe); if (!livre(q)) return null; usados.push(q); return {x, y, em_pe: emPe}; };
    if (pts.some((b, i) => i && Math.abs(b[0] - pts[i - 1][0]) > 0.2 && Math.abs(b[1] - pts[i - 1][1]) > 0.2)) {          // curva ou linha inclinada: pelo comprimento, do meio para as pontas
      const total = pts.slice(1).reduce((s, b, i) => s + Math.hypot(b[0] - pts[i][0], b[1] - pts[i][1]), 0);
      for (const f of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82]) {
        let resta = total * f;
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1], b = pts[i], c = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (resta <= c && c > 0) { const r = tenta(a[0] + (b[0] - a[0]) * resta / c, a[1] + (b[1] - a[1]) * resta / c, false); if (r) return r; break; }
          resta -= c;
        }
      }
      return null;
    }
    for (const emPe of [false, true]) for (const f of [0.5, 0.3, 0.7, 0.15, 0.85]) for (const t of trechos) {
      if (emPe && Math.abs(t.a[0] - t.b[0]) >= 0.2) continue;
      const r = tenta(t.a[0] + (t.b[0] - t.a[0]) * f, t.a[1] + (t.b[1] - t.a[1]) * f, emPe);
      if (r) return r;
    }
    return null;          // não coube em lugar nenhum: o nome aparece só ao passar o mouse na seta
  }

  /* ---------------- reta e curva ---------------- */
  /** o segmento a–b (em qualquer direção) entra na caixa c aumentada de g? */
  function atravessa(a, b, c, g) {
    let t0 = 0, t1 = 1;
    const dx = b[0] - a[0], dy = b[1] - a[1];
    for (const [p, q] of [[-dx, a[0] - (c.x - g)], [dx, c.x + c.w + g - a[0]], [-dy, a[1] - (c.y - g)], [dy, c.y + c.h + g - a[1]]]) {
      if (Math.abs(p) < 1e-9) { if (q <= 0.01) return false; continue; }
      const r = q / p;
      if (p < 0) { if (r > t0) t0 = r; } else if (r < t1) t1 = r;
      if (t1 - t0 <= 1e-6) return false;
    }
    return (t1 - t0) * Math.hypot(dx, dy) > 0.05;
  }
  const meioDe = c => [c.x + c.w / 2, c.y + c.h / 2];
  /** ponto na borda do bloco c, indo do centro na direção de p */
  function naBorda(c, p) {
    const [cx, cy] = meioDe(c), dx = p[0] - cx, dy = p[1] - cy;
    if (!dx && !dy) return [cx, cy];
    const t = Math.min((c.w / 2) / (Math.abs(dx) || 1e-9), (c.h / 2) / (Math.abs(dy) || 1e-9));
    return [cx + dx * t, cy + dy * t];
  }

  /** onde a linha que sai de p (dentro de c) rumo a q atravessa a borda; null se p está fora de c */
  function saidaDe(c, p, q) {
    if (p[0] < c.x || p[0] > c.x + c.w || p[1] < c.y || p[1] > c.y + c.h) return null;
    const dx = q[0] - p[0], dy = q[1] - p[1];
    const t = Math.min(dx > 0 ? (c.x + c.w - p[0]) / dx : dx < 0 ? (c.x - p[0]) / dx : Infinity, dy > 0 ? (c.y + c.h - p[1]) / dy : dy < 0 ? (c.y - p[1]) / dy : Infinity);
    return [p[0] + dx * t, p[1] + dy * t];
  }

  /** linha de quebras livres (qualquer ângulo): menor caminho entre os cantos dos blocos. Devolve [borda de A, cantos…, borda de B] */
  function direta(blocos, A, B, desvio = 0, memo = {}, M = 14) {
    const caixas = Object.values(blocos), outras = caixas.filter(c => c !== A && c !== B), a = meioDe(A), b = meioDe(B);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
    const da = [a[0] + nx * desvio, a[1] + ny * desvio], db = [b[0] + nx * desvio, b[1] + ny * desvio];          // setas entre o mesmo par: linhas paralelas
    const reta = [(desvio && saidaDe(A, da, db)) || naBorda(A, b), (desvio && saidaDe(B, db, da)) || naBorda(B, a)];
    if (!outras.some(c => atravessa(reta[0], reta[1], c, 3))) return reta;
    if (!memo.cantos) {          // os cantos e quem enxerga quem valem para todas as setas do desenho
      memo.cantos = [];
      caixas.forEach(c => { for (const p of [[c.x - M, c.y - M], [c.x + c.w + M, c.y - M], [c.x - M, c.y + c.h + M], [c.x + c.w + M, c.y + c.h + M]]) if (!caixas.some(o => p[0] > o.x - M * 0.6 && p[0] < o.x + o.w + M * 0.6 && p[1] > o.y - M * 0.6 && p[1] < o.y + o.h + M * 0.6)) memo.cantos.push(p); });
      memo.visto = new Int8Array((memo.cantos.length + 2) * (memo.cantos.length + 2));
    }
    const nos = [a, b].concat(memo.cantos), n = nos.length;
    const livre = (i, j) => {          // o trecho de um canto a outro não encosta em bloco nenhum; o primeiro e o último saem do centro do próprio bloco
      const p = nos[i], q = nos[j], guarda = i > 1 && j > 1, k = i < j ? i * n + j : j * n + i;
      if (guarda && memo.visto[k]) return memo.visto[k] === 1;
      const ok = !caixas.some(c => !(c === A && (i === 0 || j === 0)) && !(c === B && (i === 1 || j === 1)) && atravessa(p, q, c, M * 0.6));
      if (guarda) memo.visto[k] = ok ? 1 : -1;
      return ok;
    };
    const dist = new Float64Array(n).fill(Infinity), veio = new Int32Array(n).fill(-1), feito = new Uint8Array(n);
    const resto = i => Math.hypot(nos[i][0] - b[0], nos[i][1] - b[1]);
    dist[0] = 0;
    for (;;) {
      let u = -1, melhor = Infinity;
      for (let i = 0; i < n; i++) if (!feito[i] && dist[i] + resto(i) < melhor) { melhor = dist[i] + resto(i); u = i; }
      if (u < 0) return null;
      if (u === 1) break;
      feito[u] = 1;
      for (let v = 1; v < n; v++) {
        if (feito[v] || (u === 0 && v === 1)) continue;
        const d = dist[u] + Math.hypot(nos[v][0] - nos[u][0], nos[v][1] - nos[u][1]) + 30;
        if (d < dist[v] && livre(u, v)) { dist[v] = d; veio[v] = u; }
      }
    }
    const pts = [];
    for (let i = 1; i >= 0; i = veio[i]) pts.push(nos[i]);
    pts.reverse();
    pts[0] = naBorda(A, pts[1]); pts[pts.length - 1] = naBorda(B, pts[pts.length - 2]);
    return pts;
  }

  /** pontos ao longo do traçado desenhado (para conferir se bate em bloco e para escolher onde vai o nome) */
  function amostra(r, n = 24) {
    const P = r.pts, q = (a, c, b, t) => [(1 - t) * (1 - t) * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1]];
    if (r.tipo === 'q') return Array.from({length: n * 2 + 1}, (_, i) => q(P[0], P[1], P[2], i / (n * 2)));
    if (r.tipo !== 'suave') return P;
    const out = [P[0]];
    for (let i = 1; i < P.length - 1; i++) {
      const [e, s] = quina(P, i, r.raio);
      for (let k = 0; k <= 10; k++) out.push(q(e, P[i], s, k / 10));
    }
    out.push(P[P.length - 1]);
    return out;
  }
  /** onde começa e onde acaba o arredondamento da quina i */
  function quina(P, i, raio) {
    const a = P[i - 1], p = P[i], b = P[i + 1], la = Math.hypot(p[0] - a[0], p[1] - a[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1, v = Math.min(raio, la / 2, lb / 2);
    return [[p[0] + (a[0] - p[0]) / la * v, p[1] + (a[1] - p[1]) / la * v], [p[0] + (b[0] - p[0]) / lb * v, p[1] + (b[1] - p[1]) / lb * v]];
  }
  const bate = (pontos, caixas, A, B, g) => pontos.slice(1).some((q, i) => caixas.some(c => atravessa(pontos[i], q, c, c === A || c === B ? -1.5 : g)));
  /** arredonda as quinas o máximo que couber sem encostar nos blocos */
  function suaviza(pts, caixas, A, B) {
    for (const raio of [90, 56, 32, 18, 8]) { const r = {tipo: 'suave', pts, raio}; if (!bate(amostra(r), caixas, A, B, 2)) return r; }
    return {tipo: 'linha', pts};
  }

  /** arco entre A e B (k = quantas setas já ligam o mesmo par); se bater, outras aberturas; no fim, linha suave que contorna */
  function curvada(blocos, A, B, k = 0, sentido = 1, memo = {}) {
    const caixas = Object.values(blocos), a = meioDe(A), b = meioDe(B), dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    const base = (0.16 + 0.2 * k) * sentido;
    for (const f of [base, -base, base * 1.8, -base * 1.8, 0.07 * sentido, base * 2.8, -base * 2.8]) {
      const c = [(a[0] + b[0]) / 2 - dy / L * f * L, (a[1] + b[1]) / 2 + dx / L * f * L], r = {tipo: 'q', pts: [naBorda(A, c), c, naBorda(B, c)]};
      if (!bate(amostra(r), caixas, A, B, 3)) return r;
    }
    const pts = direta(blocos, A, B, 0, memo);
    return pts ? suaviza(pts, caixas, A, B) : null;
  }

  /** pernas do meio de um caminho em ângulo que dá para arrastar: {j, ax (0 = anda em x), de, ate, x, y} */
  function quebrasDe(pts) {
    const out = [];
    for (let j = 1; j <= pts.length - 3; j++) {
      const a = pts[j], b = pts[j + 1], vert = Math.abs(a[0] - b[0]) < 0.2;
      if (!vert && Math.abs(a[1] - b[1]) >= 0.2) continue;
      const ax = vert ? 0 : 1, de = pts[j - 1][ax], ate = pts[j + 2][ax];
      if (Math.abs(ate - de) >= 20) out.push({j, ax, de, ate, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2});
    }
    return out;
  }

  /** todas as setas de uma vez. blocos = {id: {x, y, w, h}}; ligacoes = [{id, de, para, texto, formato}] */
  function todas(blocos, ligacoes, opcoes = {}) {
    const caixas = Object.values(blocos), grades = {}, par = {}, memo = {};
    const grade = M => grades[M] || (grades[M] = montaGrade(caixas, M));
    const feitas = ligacoes.map(l => {
      const A = blocos[l.de], B = blocos[l.para];
      if (!A || !B || A === B) return null;
      const chave = [l.de, l.para].sort().join('|'), k = par[chave] = (par[chave] === undefined ? 0 : par[chave] + 1), sentido = String(l.de) < String(l.para) ? 1 : -1;
      if (l.formato === 'orto') { for (const M of [16, 7]) { const p = caminho(grade(M), A, B, caixas); if (p) return {tipo: 'linha', pts: p, orto: true}; } return null; }          // blocos muito juntos: tenta com folga menor
      if (l.formato === 'curva') return curvada(blocos, A, B, k >> 1, (k % 2 ? -1 : 1) * sentido, memo);
      const p = direta(blocos, A, B, k ? ((k + 1) >> 1) * 16 * (k % 2 ? 1 : -1) * sentido : 0, memo);
      return p ? {tipo: 'linha', pts: p} : null;
    });
    const ortos = feitas.map(r => r && r.orto ? r.pts : null);
    ortos.forEach((pts, i) => { if (pts) { alongaPonta(pts, RETO_NA_PONTA, blocos[ligacoes[i].de], blocos[ligacoes[i].para], caixas); const inv = pts.slice().reverse(); alongaPonta(inv, RETO_NA_SAIDA, blocos[ligacoes[i].para], blocos[ligacoes[i].de], caixas); for (let j = 0; j < pts.length; j++) pts[j] = inv[pts.length - 1 - j]; } });          // a quina nunca fica colada na cabeça da seta
    if (opcoes.centralizar !== false) ortos.forEach((pts, i) => { if (pts) centraliza(pts, blocos[ligacoes[i].de], blocos[ligacoes[i].para], caixas, ligacoes[i].q); });          // quebra no meio do espaço entre os blocos, não colada na cabeça
    if (opcoes.espalhar !== false) espalhaPontas(ortos, ligacoes, blocos, caixas);          // várias setas no mesmo lado: pontas em intervalos iguais
    separa(ortos, ligacoes, blocos, caixas);          // setas em ângulo que andariam uma em cima da outra
    const usados = [], saida = {};
    ligacoes.forEach((l, i) => {
      const r = feitas[i];
      if (!r) { saida[l.id] = null; return; }
      if (ortos[i]) { r.pts = ortos[i]; r.quebras = quebrasDe(ortos[i]); }
      r.rot = lugarDoNome(amostra(r), l.texto, caixas, usados);
      saida[l.id] = r;
    });
    return saida;
  }

  /** caminho SVG (as quinas das linhas quebradas saem levemente arredondadas) */
  function svg(r) {
    const P = r.pts;
    if (r.tipo === 'q') return `M${P[0]} Q${P[1]} ${P[2]}`;
    const raio = r.tipo === 'suave' ? r.raio : 7;
    let d = `M${P[0]}`;
    for (let i = 1; i < P.length - 1; i++) { const [e, s] = quina(P, i, raio); d += ` L${e} Q${P[i]} ${s}`; }
    return d + ` L${P[P.length - 1]}`;
  }

  return {todas, svg, cruza, amostra, atravessa, direta, curvada, lugarDoNome, quina, alongaPonta, espalhaPontas, centraliza};
})();
if (typeof module !== 'undefined') module.exports = Rotas;
