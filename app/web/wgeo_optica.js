/* WTeX — Wgeometry, Simulação > Cena 2D: óptica geométrica (fontes e feixes de luz, espelhos planos e esféricos, lentes finas, vidro,
   prisma, gota e anteparo). Os raios são traçados ao vivo no editor; "Executar" gera um programa pygame com o MESMO traçado em Python.
   Regras: reflexão; Snell na entrada e na saída do vidro, com reflexão total; lente fina ideal (tan θ' = tan θ − y/f);
   o vidro não reflete em parte (sem Fresnel): no disco, a opção "arco-íris" segue o caminho com UMA reflexão interna;
   espelho esférico exato (por isso aparece a aberração esférica); dispersão exagerada de propósito, para ser visível.
   Massa grande (relatividade geral, métrica de Schwarzschild, sem rotação): a luz segue a geodésica u'' + u = (3/2)·r_s·u² (u = 1/r),
   integrada como a = −(3/2)·r_s·h²·r⃗/r⁵ com h = |r⃗ × v⃗|. Com UMA massa é a equação exata (em coordenadas de Schwarzschild); com duas ou
   mais, as contribuições são somadas, o que é só uma APROXIMAÇÃO. O tamanho de r_s na cena é de ilustração (o do Sol é ~3 km). */
(function (T) {
  'use strict';
  const r3 = v => Math.round(v * 1000) / 1000, rad = g => g * Math.PI / 180, graus = r => r * 180 / Math.PI;
  const CORES_LUZ = ['#ff3b30', '#ff9500', '#ffe120', '#34c759', '#2fc7ff', '#4a6dff', '#b455ff'];          // do vermelho ao violeta
  const FONTES = new Set(['raio', 'feixe', 'ponto']);
  const NOMES = { raio: 'Raio (laser)', feixe: 'Feixe paralelo', ponto: 'Fonte pontual', espelho: 'Espelho plano', curvo: 'Espelho esférico', lente: 'Lente', bloco: 'Bloco de vidro', prisma: 'Prisma', disco: 'Disco de vidro', anteparo: 'Anteparo', massa: 'Massa grande' };
  const ICONE = { raio: '➜', feixe: '⇉', ponto: '✺', espelho: '▌', curvo: ')', lente: '⬮', bloco: '▭', prisma: '△', disco: '◯', anteparo: '┃', massa: '⬤' };
  /** valores numéricos de cada peça: [chave, rótulo, min, max] (todos podem virar controle) */
  const CAMPOS = {
    raio: [['ang', 'direção (°)', -180, 180]],
    feixe: [['ang', 'direção (°)', -180, 180], ['n', 'número de raios', 1, 25], ['abre', 'largura do feixe (m)', 0.1, 4]],
    ponto: [['ang', 'direção (°)', -180, 180], ['n', 'número de raios', 2, 60], ['abre', 'abertura (°)', 5, 360]],
    espelho: [['ang', 'inclinação (°)', -180, 180], ['L', 'comprimento (m)', 0.2, 8]],
    curvo: [['ang', 'direção do eixo (°)', -180, 180], ['R', 'raio de curvatura (m): + côncavo, − convexo', -10, 10], ['L', 'abertura (m)', 0.4, 6]],
    lente: [['f', 'distância focal f (m): + converge, − diverge', -6, 6], ['ang', 'direção do eixo (°)', -180, 180], ['L', 'altura (m)', 0.4, 6]],
    bloco: [['n', 'índice de refração n', 1, 2.5], ['ang', 'giro (°)', -180, 180], ['w', 'largura (m)', 0.2, 10], ['h', 'altura (m)', 0.1, 5], ['disp', 'dispersão (exagerada)', 0, 0.2]],
    prisma: [['n', 'índice de refração n', 1, 2.5], ['disp', 'dispersão (exagerada)', 0, 0.2], ['ang', 'giro (°)', -180, 180], ['lado', 'lado (m)', 0.4, 5]],
    disco: [['n', 'índice de refração n', 1, 2.5], ['disp', 'dispersão (exagerada)', 0, 0.2], ['r', 'raio (m)', 0.2, 3]],
    anteparo: [['ang', 'inclinação (°)', -180, 180], ['L', 'comprimento (m)', 0.2, 8]],
    massa: [['rs', 'raio de Schwarzschild r_s (m): a massa', 0.05, 1.2]]
  };
  const PADRAO = {
    raio: { ang: 0, cor: '#ff3b30', branca: false }, feixe: { ang: 0, n: 7, abre: 1.6, cor: '#ffe120', branca: false }, ponto: { ang: 0, n: 9, abre: 40, cor: '#2fc7ff', branca: false },
    espelho: { ang: 90, L: 2 }, curvo: { ang: 180, R: 4, L: 2.4 }, lente: { ang: 0, L: 2.4, f: 2 }, bloco: { ang: 0, w: 2.4, h: 1.2, n: 1.5, disp: 0 },
    prisma: { ang: 0, lado: 1.8, n: 1.5, disp: 0.08 }, disco: { r: 0.9, n: 1.5, disp: 0 }, anteparo: { ang: 90, L: 2.4 }, massa: { rs: 0.3 }
  };
  const ehOptica = o => o.tipo === 'opt';
  function cria(E, uid, k, x, y, extra) {
    const quantos = E.objs.filter(o => o.tipo === 'opt' && o.k === k).length + 1;
    const o = Object.assign({ id: uid(), tipo: 'opt', k, nome: NOMES[k] + ' ' + quantos, x: r3(x), y: r3(y), z: 0 }, PADRAO[k], extra || {});
    E.objs.push(o); return o;
  }

  /* ------------------------------------------------------------------ geometria */
  const vet = a => [Math.cos(rad(a)), Math.sin(rad(a))];
  const soma = (a, b, k) => [a[0] + b[0] * (k === undefined ? 1 : k), a[1] + b[1] * (k === undefined ? 1 : k)];
  const menos = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const ponto = (a, b) => a[0] * b[0] + a[1] * b[1];
  const cruz = (a, b) => a[0] * b[1] - a[1] * b[0];
  const unit = a => { const L = Math.hypot(a[0], a[1]) || 1; return [a[0] / L, a[1] / L]; };
  /** vértices (sentido anti-horário) do bloco ou do prisma */
  function vertices(o) {
    const c = [o.x, o.y], u = vet(o.ang || 0), v = [-u[1], u[0]], P = (a, b) => [c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b];
    if (o.k === 'bloco') { const a = o.w / 2, b = o.h / 2; return [P(-a, -b), P(a, -b), P(a, b), P(-a, b)]; }
    const R = o.lado / Math.sqrt(3); return [P(-o.lado / 2, -R / 2), P(o.lado / 2, -R / 2), P(0, R)];
  }
  const pontas = o => { const d = o.k === 'lente' ? vet((o.ang || 0) + 90) : vet(o.ang || 0); return [soma([o.x, o.y], d, -o.L / 2), soma([o.x, o.y], d, o.L / 2)]; };
  /** o espelho esférico: (x, y) é o vértice; o centro de curvatura fica a R ao longo do eixo e o foco, a R/2 */
  function arcoDe(o) {
    const R = Math.abs(o.R) < 0.2 ? (o.R < 0 ? -0.2 : 0.2) : o.R, a = vet(o.ang || 0), c = soma([o.x, o.y], a, R), r = Math.abs(R);
    return { c, r, meio: Math.atan2(o.y - c[1], o.x - c[0]), semi: Math.asin(Math.min(0.99, o.L / 2 / r)), foco: soma([o.x, o.y], a, R / 2) };
  }
  const difAng = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return Math.abs(d); };

  function superficies(objs) {
    const S = [];
    objs.filter(o => ehOptica(o) && !FONTES.has(o.k) && o.k !== 'massa').forEach(o => {
      if (o.k === 'espelho' || o.k === 'anteparo') { const [a, b] = pontas(o); S.push({ f: 'seg', a, b, acao: o.k, o }); }
      else if (o.k === 'lente') { const [a, b] = pontas(o); S.push({ f: 'seg', a, b, acao: 'lente', o }); }
      else if (o.k === 'curvo') S.push(Object.assign({ f: 'arco', acao: 'espelho', o }, arcoDe(o)));
      else if (o.k === 'disco') S.push({ f: 'circ', c: [o.x, o.y], r: o.r, acao: 'vidro', o });
      else { const V = vertices(o); V.forEach((a, i) => { const b = V[(i + 1) % V.length], e = menos(b, a); S.push({ f: 'seg', a, b, acao: 'vidro', normal: unit([e[1], -e[0]]), o }); }); }
    });
    return S;
  }
  /** distância até a superfície ao longo do raio p + t·d (ou null) */
  function encontra(s, p, d) {
    if (s.f === 'seg') {
      const e = menos(s.b, s.a), den = cruz(d, e); if (Math.abs(den) < 1e-12) return null;
      const w = menos(s.a, p), t = cruz(w, e) / den, u = cruz(w, d) / den; return t > 1e-7 && u >= -1e-9 && u <= 1 + 1e-9 ? t : null;
    }
    const w = menos(p, s.c), b = ponto(w, d), delta = b * b - (ponto(w, w) - s.r * s.r); if (delta < 0) return null;
    for (const t of [-b - Math.sqrt(delta), -b + Math.sqrt(delta)]) {
      if (t <= 1e-7) continue;
      if (s.f === 'arco') { const h = soma(p, d, t); if (difAng(Math.atan2(h[1] - s.c[1], h[0] - s.c[0]), s.meio) > s.semi) continue; }
      return t;
    }
    return null;
  }
  const reflete = (d, n) => unit(soma(d, n, -2 * ponto(d, n)));
  /** nova direção depois da superfície; null = o raio é absorvido */
  function interage(s, p, d, cor01, refletir) {
    if (s.acao === 'anteparo') return null;
    if (s.acao === 'espelho') {
      let n; if (s.f === 'arco') n = unit(menos(p, s.c)); else { const e = menos(s.b, s.a); n = unit([-e[1], e[0]]); }
      return { d: reflete(d, n) };
    }
    if (s.acao === 'lente') {
      const eixo = vet(s.o.ang || 0), t = [-eixo[1], eixo[0]], y = ponto(menos(p, [s.o.x, s.o.y]), t), da = ponto(d, eixo), f = Math.abs(s.o.f) < 0.05 ? 0.05 : s.o.f;
      if (Math.abs(da) < 1e-6) return { d };
      const m = ponto(d, t) / Math.abs(da) - y / f, sg = da > 0 ? 1 : -1;
      return { d: unit([sg * eixo[0] + m * t[0], sg * eixo[1] + m * t[1]]) };
    }
    const fora = s.f === 'circ' ? unit(menos(p, s.c)) : s.normal, n = Math.max(1, s.o.n + (s.o.disp || 0) * (cor01 - 0.5)), entra = ponto(d, fora) < 0;
    const N = entra ? fora : [-fora[0], -fora[1]], razao = entra ? 1 / n : n, c = -ponto(d, N), k = 1 - razao * razao * (1 - c * c);
    if (k < 0) return { d: reflete(d, N), total: true };
    if (!entra && refletir) return { d: reflete(d, N), parcial: true };          // arco-íris: na primeira saída, segue a parte que reflete
    return { d: unit([razao * d[0] + (razao * c - Math.sqrt(k)) * N[0], razao * d[1] + (razao * c - Math.sqrt(k)) * N[1]]) };
  }
  /** os raios que cada fonte solta: {p, d, cor, c01} */
  function emissores(objs) {
    const out = [];
    objs.filter(o => ehOptica(o) && FONTES.has(o.k)).forEach(o => {
      const n = Math.max(1, Math.min(80, Math.round(o.n || 1))), base = [];
      if (o.k === 'raio') base.push({ p: [o.x, o.y], d: vet(o.ang || 0) });
      else if (o.k === 'feixe') { const d = vet(o.ang || 0), t = [-d[1], d[0]]; for (let i = 0; i < n; i++) base.push({ p: soma([o.x, o.y], t, n === 1 ? 0 : -o.abre / 2 + o.abre * i / (n - 1)), d }); }
      else { const todo = o.abre >= 359.9; for (let i = 0; i < n; i++) base.push({ p: [o.x, o.y], d: vet((o.ang || 0) + (todo ? 360 * i / n : n === 1 ? 0 : -o.abre / 2 + o.abre * i / (n - 1))) }); }
      base.forEach(r => { if (o.branca) CORES_LUZ.forEach((cor, i) => out.push({ p: r.p, d: r.d, cor, c01: i / 6, branca: true })); else out.push({ p: r.p, d: r.d, cor: o.cor, c01: 0.5 }); });
    });
    return out;
  }
  const ALCANCE = 30, MAX_BATIDAS = 60;
  /* ---- relatividade: caminho da luz perto de massas grandes ---- */
  const FOTON = 1.5, CRITICO = 3 * Math.sqrt(3) / 2;          // em unidades de r_s: esfera de fótons e parâmetro de impacto crítico (raio da sombra)
  const massasDe = objs => objs.filter(o => ehOptica(o) && o.k === 'massa').map(o => ({ c: [o.x, o.y], rs: Math.max(0.02, +o.rs || 0.3) }));
  function desvio(M, p, v) {
    let ax = 0, ay = 0;
    for (const m of M) { const x = p[0] - m.c[0], y = p[1] - m.c[1], r2 = x * x + y * y, h = x * v[1] - y * v[0], k = -1.5 * m.rs * h * h / (r2 * r2 * Math.sqrt(r2)); ax += k * x; ay += k * y; }
    return [ax, ay];
  }
  /** um passo de Runge-Kutta 4 em (posição, velocidade) */
  function passoLuz(M, p, v, h) {
    const k1p = v, k1v = desvio(M, p, v), p2 = soma(p, k1p, h / 2), v2 = soma(v, k1v, h / 2), k2v = desvio(M, p2, v2), p3 = soma(p, v2, h / 2), v3 = soma(v, k2v, h / 2), k3v = desvio(M, p3, v3), p4 = soma(p, v3, h), v4 = soma(v, k3v, h), k4v = desvio(M, p4, v4);
    return [[p[0] + h / 6 * (k1p[0] + 2 * v2[0] + 2 * v3[0] + v4[0]), p[1] + h / 6 * (k1p[1] + 2 * v2[1] + 2 * v3[1] + v4[1])], [v[0] + h / 6 * (k1v[0] + 2 * k2v[0] + 2 * k3v[0] + k4v[0]), v[1] + h / 6 * (k1v[1] + 2 * k2v[1] + 2 * k3v[1] + k4v[1])]];
  }
  /** velocidade da luz vista por um observador distante (tempo de Schwarzschild), na direção d: menor que 1 perto da massa */
  function rapidezCoordenada(M, p, d) {
    let f = 1, rad2 = 0;
    for (const m of M) { const x = p[0] - m.c[0], y = p[1] - m.c[1], r = Math.hypot(x, y) || 1e-9; f -= m.rs / r; const c = (x * d[0] + y * d[1]) / r; rad2 = Math.max(rad2, c * c); }
    f = Math.max(0.02, f); return 1 / Math.sqrt(rad2 / (f * f) + (1 - rad2) / f);
  }
  const LIMIAR = Math.cos(0.6 * Math.PI / 180);
  function raioCurvo(S, M, r, longe) {
    let p = r.p, v = r.d, ultimaDir = v, capturado = false, acabou = false; const pts = [p], toques = [], jaRefletiu = new Set();
    for (let i = 0; i < 8000 && !acabou; i++) {
      let rmin = Infinity; for (const m of M) { const d = Math.hypot(p[0] - m.c[0], p[1] - m.c[1]); rmin = Math.min(rmin, d); if (d <= m.rs * 1.001) capturado = true; }
      if (capturado) break;
      const ds = Math.max(0.003, Math.min(0.03 * rmin, rmin > 12 ? 0.04 * rmin : 0.3)), mod = Math.hypot(v[0], v[1]) || 1;
      const [pn, vn] = passoLuz(M, p, v, ds / mod), seg = menos(pn, p), L = Math.hypot(seg[0], seg[1]), dir = unit(seg);
      let melhor = null, t0 = L; for (const s of S) { const t = encontra(s, p, dir); if (t !== null && t <= t0) { t0 = t; melhor = s; } }
      if (melhor) {
        p = soma(p, dir, t0); pts.push(p);
        const res = interage(melhor, p, unit(v), r.c01, melhor.f === 'circ' && !!melhor.o.iris && !jaRefletiu.has(melhor.o)); if (!res) { acabou = true; break; }
        if (res.parcial) jaRefletiu.add(melhor.o);
        v = [res.d[0] * mod, res.d[1] * mod]; ultimaDir = res.d; toques.push({ i: pts.length - 1, acao: melhor.acao, d: res.d, total: !!res.total }); continue;
      }
      p = pn; v = vn;
      const u = unit(v), ult = pts[pts.length - 1];
      if (ponto(u, ultimaDir) < LIMIAR || Math.hypot(p[0] - ult[0], p[1] - ult[1]) > 0.35) { pts.push(p); ultimaDir = u; }
      if (rmin > longe && M.every(m => ponto(menos(p, m.c), v) > 0) && !S.some(s => encontra(s, p, u) !== null)) { pts.push(p); pts.push(soma(p, u, ALCANCE)); return { pts, toques, capturado: false, saida: u }; }
    }
    if (pts[pts.length - 1] !== p) pts.push(p);
    return { pts, toques, capturado, saida: unit(v) };
  }
  /** traça todos os raios: [{pts, cor, toques: [{i, acao, d}], capturado}] */
  function tracar(objs, opcoesTraco) {
    const S = superficies(objs), M = massasDe(objs), longe = (opcoesTraco && opcoesTraco.longe) || 12;
    return emissores(objs).map(r => {
      if (M.length) { const c = raioCurvo(S, M, r, longe); return Object.assign(c, { cor: r.cor, branca: !!r.branca }); }
      let p = r.p, d = r.d; const pts = [p], toques = [], jaRefletiu = new Set();
      for (let i = 0; i < MAX_BATIDAS; i++) {
        let melhor = null, t0 = Infinity;
        for (const s of S) { const t = encontra(s, p, d); if (t !== null && t < t0) { t0 = t; melhor = s; } }
        if (!melhor) { pts.push(soma(p, d, ALCANCE)); break; }
        p = soma(p, d, t0); pts.push(p);
        const res = interage(melhor, p, d, r.c01, melhor.f === 'circ' && !!melhor.o.iris && !jaRefletiu.has(melhor.o)); if (!res) break;
        if (res.parcial) jaRefletiu.add(melhor.o);
        d = res.d; toques.push({ i: pts.length - 1, acao: melhor.acao, d, total: !!res.total });
      }
      return { pts, cor: r.cor, branca: !!r.branca, toques };
    });
  }

  /* ------------------------------------------------------------------ editor */
  const opcoes = E => Object.assign({ prol: false, focos: true }, E.optico || {});
  function desenha(ctx, E, sel, tela, esc) {
    const objs = E.objs.filter(ehOptica); if (!objs.length) return;
    const op = opcoes(E), P = q => tela(q[0], q[1], 0);
    const linha = (a, b, cor, larg, trac) => { const x = P(a), y = P(b); ctx.strokeStyle = cor; ctx.lineWidth = larg; ctx.setLineDash(trac || []); ctx.beginPath(); ctx.moveTo(x[0], x[1]); ctx.lineTo(y[0], y[1]); ctx.stroke(); ctx.setLineDash([]); };
    const marca = (q, txt) => { const x = P(q); ctx.fillStyle = '#b8c7de'; ctx.beginPath(); ctx.arc(x[0], x[1], 3, 0, 7); ctx.fill(); ctx.font = 'bold 11px "Segoe UI", sans-serif'; ctx.fillText(txt, x[0] - 3, x[1] + 15); };
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    // vidros primeiro (ficam por baixo dos raios)
    objs.forEach(o => {
      if (o.k === 'bloco' || o.k === 'prisma') { const V = vertices(o).map(P); ctx.beginPath(); V.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); ctx.fillStyle = 'rgba(66,165,245,.17)'; ctx.fill(); ctx.strokeStyle = o.id === sel ? '#ff8a00' : '#1e88e5'; ctx.lineWidth = o.id === sel ? 3 : 1.6; ctx.stroke(); }
      else if (o.k === 'disco') { const c = P([o.x, o.y]); ctx.beginPath(); ctx.arc(c[0], c[1], o.r * esc, 0, 7); ctx.fillStyle = 'rgba(66,165,245,.17)'; ctx.fill(); ctx.strokeStyle = o.id === sel ? '#ff8a00' : '#1e88e5'; ctx.lineWidth = o.id === sel ? 3 : 1.6; ctx.stroke(); }
    });
    tracar(E.objs).forEach(r => {
      ctx.globalAlpha = r.branca ? 0.8 : 0.95; ctx.globalCompositeOperation = 'lighter';          // onde os raios coincidem as cores somam (a luz branca aparece branca)
      ctx.strokeStyle = r.cor; ctx.lineWidth = 2; ctx.beginPath(); r.pts.forEach((q, i) => { const x = P(q); if (i) ctx.lineTo(x[0], x[1]); else ctx.moveTo(x[0], x[1]); }); ctx.stroke();
      if (op.prol) r.toques.filter(t => t.acao !== 'vidro').forEach(t => { ctx.globalAlpha = 0.45; linha(r.pts[t.i], soma(r.pts[t.i], t.d, -6), r.cor, 1, [4, 5]); });
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    });
    objs.forEach(o => {
      const ativo = o.id === sel, cor = ativo ? '#ff8a00' : '#cfd8e3';
      if (o.k === 'espelho' || o.k === 'anteparo') {
        const [a, b] = pontas(o); linha(a, b, o.k === 'anteparo' ? (ativo ? '#ff8a00' : '#6d4c41') : cor, o.k === 'anteparo' ? 6 : 3.5);
        if (o.k === 'espelho') { const d = unit(menos(b, a)), n = [d[1], -d[0]]; for (let s = 0.1; s < o.L; s += 0.16) { const q = soma(a, d, s); linha(q, soma(soma(q, n, 0.11), d, -0.08), '#90a4ae', 1); } }
      } else if (o.k === 'curvo') {
        const A = arcoDe(o), c = P(A.c); ctx.strokeStyle = cor; ctx.lineWidth = ativo ? 4.5 : 3.5; ctx.beginPath(); ctx.arc(c[0], c[1], A.r * esc, -A.meio - A.semi, -A.meio + A.semi); ctx.stroke();
        if (op.focos || ativo) { linha(soma([o.x, o.y], vet(o.ang || 0), -1), soma([o.x, o.y], vet(o.ang || 0), 6), '#5d6f8c', 0.9, [7, 5]); marca(A.foco, 'F'); marca(A.c, 'C'); }
      } else if (o.k === 'lente') {
        const [a, b] = pontas(o), d = unit(menos(b, a)), n = [-d[1], d[0]], conv = o.f > 0;
        const azul = ativo ? '#ff8a00' : '#5abeff'; linha(a, b, azul, 3);
        [[a, -1], [b, 1]].forEach(([q, s]) => { const k = conv ? s : -s; linha(q, soma(soma(q, d, -0.17 * k), n, 0.13), azul, 3); linha(q, soma(soma(q, d, -0.17 * k), n, -0.13), azul, 3); });
        if (op.focos || ativo) { const eixo = vet(o.ang || 0), c = [o.x, o.y]; linha(soma(c, eixo, -Math.abs(o.f) - 1), soma(c, eixo, Math.abs(o.f) + 1), '#5d6f8c', 0.9, [7, 5]); marca(soma(c, eixo, o.f), "F'"); marca(soma(c, eixo, -o.f), 'F'); }
      } else if (o.k === 'massa') {
        const c = P([o.x, o.y]), r = o.rs * esc, halo = ctx.createRadialGradient(c[0], c[1], r, c[0], c[1], r * 3.2);
        halo.addColorStop(0, 'rgba(255,170,60,.45)'); halo.addColorStop(1, 'rgba(255,170,60,0)');
        ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(c[0], c[1], r * 3.2, 0, 7); ctx.fill();
        ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(c[0], c[1], r, 0, 7); ctx.fill(); ctx.strokeStyle = ativo ? '#ff8a00' : '#ffb74d'; ctx.lineWidth = ativo ? 3 : 1.6; ctx.stroke();
        if (op.focos || ativo) {
          [[FOTON, '#b388ff', [5, 4], 'esfera de fótons 1,5 r_s'], [CRITICO, '#8c9bb4', [2, 5], 'sombra 2,60 r_s']].forEach(([k, cc, tr, nome], i) => {
            ctx.strokeStyle = cc; ctx.lineWidth = 1; ctx.setLineDash(tr); ctx.beginPath(); ctx.arc(c[0], c[1], k * r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
            if (ativo) { ctx.fillStyle = cc; ctx.font = '11px "Segoe UI", sans-serif'; ctx.fillText(nome, c[0] + k * r * 0.72, c[1] + k * r * 0.72 + 12 * i); }
          });
        }
      } else if (FONTES.has(o.k)) {
        const x = P([o.x, o.y]); ctx.fillStyle = o.branca ? '#fffde7' : o.cor; ctx.strokeStyle = ativo ? '#ff8a00' : '#cfd8e3'; ctx.lineWidth = ativo ? 3 : 1.5;
        if (o.k === 'ponto') { ctx.beginPath(); ctx.arc(x[0], x[1], 9, 0, 7); ctx.fill(); ctx.stroke(); }
        else { ctx.save(); ctx.translate(x[0], x[1]); ctx.rotate(-rad(o.ang || 0)); const h = o.k === 'feixe' ? Math.max(14, o.abre * esc + 10) : 14; ctx.beginPath(); ctx.rect(-20, -h / 2, 20, h); ctx.fill(); ctx.stroke(); ctx.restore(); }
      }
      if (ativo) { const x = P([o.x, o.y]); ctx.font = '600 12px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3.5; ctx.strokeStyle = '#0a0d18d0'; ctx.strokeText(o.nome, x[0], x[1] - 20); ctx.fillStyle = '#fff'; ctx.fillText(o.nome, x[0], x[1] - 20); ctx.textAlign = 'left'; }
    });
    ctx.restore();
  }
  /** a peça sob o ponto do mundo m (tol em metros) */
  function acha(E, m, tol) {
    let melhor = null, d0 = 1e9;
    const distSeg = (a, b) => { const e = menos(b, a), t = Math.max(0, Math.min(1, ponto(menos(m, a), e) / (ponto(e, e) || 1))); return Math.hypot(...menos(m, soma(a, e, t))); };
    E.objs.filter(ehOptica).forEach(o => {
      let d = 1e9;
      if (FONTES.has(o.k)) d = Math.max(0, Math.hypot(m[0] - o.x, m[1] - o.y) - 0.22);
      else if (o.k === 'espelho' || o.k === 'anteparo' || o.k === 'lente') d = distSeg(...pontas(o));
      else if (o.k === 'curvo') { const A = arcoDe(o); d = difAng(Math.atan2(m[1] - A.c[1], m[0] - A.c[0]), A.meio) <= A.semi ? Math.abs(Math.hypot(m[0] - A.c[0], m[1] - A.c[1]) - A.r) : 1e9; }
      else if (o.k === 'disco') d = Math.max(0, Math.hypot(m[0] - o.x, m[1] - o.y) - o.r);
      else if (o.k === 'massa') d = Math.max(0, Math.hypot(m[0] - o.x, m[1] - o.y) - Math.max(0.25, o.rs * 1.2));
      else { const V = vertices(o); const dentro = V.every((a, i) => cruz(menos(V[(i + 1) % V.length], a), menos(m, a)) >= 0); d = dentro ? tol * 0.9 : Math.min(...V.map((a, i) => distSeg(a, V[(i + 1) % V.length]))); }          // dentro do vidro: perde para uma peça pequena por cima
      if (d <= tol && d < d0) { d0 = d; melhor = o.id; }
    });
    return melhor;
  }
  /** alças da peça selecionada: girar, tamanho e, na lente e no espelho esférico, o foco */
  function alcas(o) {
    if (!o || !ehOptica(o)) return [];
    const c = [o.x, o.y], A = vet(o.ang || 0), out = [];
    const nova = (k, p) => out.push({ k: 'opt', op: k, p: [p[0], p[1], 0], base: c });
    if (FONTES.has(o.k)) nova('gira', soma(c, A, 0.95));
    if (o.k === 'espelho' || o.k === 'anteparo') nova('ponta', pontas(o)[1]);
    if (o.k === 'lente') { nova('ponta', pontas(o)[1]); nova('gira', soma(c, A, -0.75)); nova('foco', soma(c, A, o.f)); }
    if (o.k === 'curvo') { nova('gira', soma(c, A, 0.9)); nova('foco', arcoDe(o).foco); }
    if (o.k === 'bloco') { const V = vertices(o); nova('canto', V[2]); nova('gira', soma(c, A, o.w / 2 + 0.45)); }
    if (o.k === 'prisma') { const V = vertices(o); nova('canto', V[1]); nova('gira', soma(c, vet((o.ang || 0) + 90), o.lado / Math.sqrt(3) + 0.45)); }
    if (o.k === 'disco') nova('raio', [o.x + o.r, o.y]);
    if (o.k === 'massa') nova('raio', [o.x + o.rs, o.y]);
    return out;
  }
  function desenhaAlca(ctx, a, s, tela) {
    ctx.save(); ctx.lineWidth = 2;
    if (a.op === 'gira') { const b = tela(a.base[0], a.base[1], 0); ctx.strokeStyle = '#546e7a'; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(s[0], s[1]); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = '#cfd8dc'; ctx.beginPath(); ctx.arc(s[0], s[1], 7, 0, 7); ctx.fill(); ctx.stroke(); ctx.beginPath(); ctx.arc(s[0], s[1], 3.5, -2.6, 1.2); ctx.stroke(); }
    else if (a.op === 'foco') { ctx.strokeStyle = '#6a1b9a'; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(s[0], s[1] - 8); ctx.lineTo(s[0] + 8, s[1]); ctx.lineTo(s[0], s[1] + 8); ctx.lineTo(s[0] - 8, s[1]); ctx.closePath(); ctx.fill(); ctx.stroke(); }
    else { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#ff8a00'; ctx.beginPath(); ctx.rect(s[0] - 5, s[1] - 5, 10, 10); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }
  function aplica(a, o, m, shift) {
    const d = [m[0] - o.x, m[1] - o.y], ang = graus(Math.atan2(d[1], d[0])), norm = g => r3(((g + 540) % 360) - 180), passo = g => (shift ? Math.round(g / 15) * 15 : Math.round(g * 2) / 2);
    if (a.op === 'gira') o.ang = norm(passo(o.k === 'lente' ? ang + 180 : o.k === 'prisma' ? ang - 90 : ang));
    else if (a.op === 'ponta') { o.L = r3(Math.max(0.2, 2 * Math.hypot(d[0], d[1]))); if (o.k !== 'lente') o.ang = norm(passo(ang)); }
    else if (a.op === 'foco') { const v = ponto(d, vet(o.ang || 0)); if (o.k === 'lente') o.f = r3(Math.abs(v) < 0.2 ? (v < 0 ? -0.2 : 0.2) : v); else o.R = r3(Math.abs(v) < 0.2 ? (v < 0 ? -0.4 : 0.4) : 2 * v); }
    else if (a.op === 'canto') { const u = vet(o.ang || 0), v = [-u[1], u[0]]; if (o.k === 'bloco') { o.w = r3(Math.max(0.2, 2 * Math.abs(ponto(d, u)))); o.h = r3(Math.max(0.1, 2 * Math.abs(ponto(d, v)))); } else o.lado = r3(Math.max(0.4, Math.hypot(d[0], d[1]) * Math.sqrt(3))); }
    else if (a.op === 'raio' && o.k === 'massa') o.rs = r3(Math.max(0.05, Math.min(1.2, Math.hypot(d[0], d[1]))));
    else if (a.op === 'raio') o.r = r3(Math.max(0.2, Math.hypot(d[0], d[1])));
  }

  /* ------------------------------------------------------------------ cenas prontas: [id, nome, 2, montagem] */
  function cenas(api) {
    const P = (k, x, y, extra) => cria(api.E(), api.uid, k, x, y, extra), c = (o, k) => api.controle(o, k), conf = o => { api.E().optico = o; };
    return [
      ['op-reflexao', 'Reflexão em espelho plano', 2, () => { const r = P('raio', -4, 4.6, { ang: -35 }); P('espelho', 0, 1.8, { ang: 0, L: 5 }); c(r, 'ang'); }],
      ['op-periscopio', 'Periscópio (dois espelhos)', 2, () => { const r = P('feixe', -4.5, 4.6, { ang: 0, n: 5, abre: 0.7 }); P('espelho', -1, 4.6, { ang: -45, L: 1.6 }); P('espelho', -1, 1.4, { ang: -45, L: 1.6 }); c(r, 'n'); }],
      ['op-lente-conv', 'Lente convergente: feixe paralelo no foco', 2, () => { P('feixe', -4.2, 3, { n: 9, abre: 1.9 }); const l = P('lente', -1, 3, { f: 2 }); P('anteparo', 3.6, 3, { L: 2.4 }); c(l, 'f'); }],
      ['op-lente-div', 'Lente divergente (com prolongamentos)', 2, () => { conf({ prol: true, focos: true }); P('feixe', -4.2, 3, { n: 7, abre: 1.5 }); const l = P('lente', -0.5, 3, { f: -2 }); c(l, 'f'); }],
      ['op-imagem', 'Formação de imagem por lente', 2, () => { P('ponto', -4, 3.7, { ang: -10, n: 11, abre: 30, cor: '#ffe120' }); const l = P('lente', -0.5, 3, { f: 1.5, L: 3 }); c(l, 'f'); }],
      ['op-lupa', 'Lupa: imagem virtual (objeto antes do foco)', 2, () => { conf({ prol: true, focos: true }); P('ponto', -1.6, 3.4, { ang: -10, n: 7, abre: 34, cor: '#34c759' }); const l = P('lente', -0.2, 3, { f: 2.4, L: 3 }); c(l, 'f'); }],
      ['op-luneta', 'Luneta astronômica (duas lentes)', 2, () => { P('feixe', -4.8, 3.15, { ang: -3, n: 7, abre: 1.6, cor: '#2fc7ff' }); const a = P('lente', -2.8, 3, { f: 3, L: 2.4 }); const b = P('lente', 1.4, 3, { f: 1.2, L: 2 }); c(a, 'f'); c(b, 'f'); }],
      ['op-concavo', 'Espelho côncavo: foco e aberração esférica', 2, () => { P('feixe', -4.6, 3, { n: 11, abre: 2.4 }); const m = P('curvo', 2.6, 3, { R: 4, L: 3 }); c(m, 'R'); }],
      ['op-convexo', 'Espelho convexo (retrovisor)', 2, () => { conf({ prol: true, focos: true }); P('feixe', -4.6, 3, { n: 9, abre: 2, cor: '#ff9500' }); const m = P('curvo', 1.6, 3, { R: -3, L: 2.8 }); c(m, 'R'); }],
      ['op-snell', 'Refração e lei de Snell', 2, () => { const r = P('raio', -3.4, 5.4, { ang: -45 }); const b = P('bloco', 0, 2.4, { w: 6, h: 1.8, n: 1.5 }); c(b, 'n'); c(r, 'ang'); }],
      ['op-fibra', 'Fibra óptica: reflexão interna total', 2, () => { const r = P('raio', -4.9, 2.75, { ang: 22, cor: '#34c759' }); const b = P('bloco', 0.2, 3, { w: 8.6, h: 0.8, n: 1.55 }); c(r, 'ang'); c(b, 'n'); }],
      ['op-prisma', 'Prisma: a luz branca se decompõe', 2, () => { const r = P('raio', -4.2, 2.5, { ang: 10, branca: true }); const p = P('prisma', -0.8, 3, { lado: 2.2, n: 1.52, disp: 0.12 }); P('anteparo', 3.8, 2.2, { L: 3.4 }); c(p, 'disp'); c(r, 'ang'); }],
      ['op-gota', 'Arco-íris numa gota de água (1 reflexão interna)', 2, () => { const r = P('raio', -4.6, 4.12, { ang: 0, branca: true }); const d = P('disco', 0.6, 3, { r: 1.3, n: 1.333, disp: 0.03, iris: true }); c(d, 'n'); c(r, 'ang'); }],
      ['gr-lente', 'Lente gravitacional: a massa curva a luz', 2, () => { P('feixe', -5, 3, { n: 17, abre: 3.6, cor: '#ffe120' }); const m = P('massa', -0.8, 3, { rs: 0.22 }); c(m, 'rs'); }],
      ['gr-einstein', 'Duas imagens da mesma estrela (corte do anel de Einstein)', 2, () => { P('ponto', -4.6, 3, { ang: 0, n: 61, abre: 44, cor: '#2fc7ff' }); const m = P('massa', -1.2, 3, { rs: 0.18 }); c(m, 'rs'); }],
      ['gr-foton', 'Esfera de fótons: a luz quase entra em órbita', 2, () => { const rs = 0.6, b = rs * 3 * Math.sqrt(3) / 2; [[1.03, '#34c759'], [1.0015, '#ffe120'], [0.97, '#ff3b30']].forEach(([k, cor], i) => { const r = P('raio', -5.2, r3(3 + b * k), { ang: 0, cor }); if (i === 1) c(r, 'ang'); }); const m = P('massa', 0, 3, { rs }); c(m, 'rs'); }],
      ['gr-sombra', 'Sombra de um buraco negro: o que é capturado', 2, () => { P('feixe', -5.2, 3, { n: 41, abre: 4.4, cor: '#ff9500' }); const m = P('massa', 0, 3, { rs: 0.5 }); c(m, 'rs'); }],
      ['gr-duas', 'Duas massas (soma aproximada)', 2, () => { P('feixe', -5.2, 3, { n: 19, abre: 4, cor: '#b455ff' }); const a = P('massa', -1.4, 4, { rs: 0.2 }), b = P('massa', 1.2, 2, { rs: 0.28 }); c(a, 'rs'); c(b, 'rs'); }],
      ['op-caleidoscopio', 'Entre espelhos (caleidoscópio)', 2, () => { const s = P('ponto', -0.3, 2.9, { ang: 17, n: 5, abre: 16, cor: '#b455ff' }); P('espelho', 0, 1.2, { ang: 0, L: 6 }); P('espelho', -3, 3, { ang: 90, L: 3.6 }); P('espelho', 3, 3, { ang: 90, L: 3.6 }); P('espelho', 0, 4.8, { ang: 0, L: 6 }); c(s, 'ang'); }]
    ];
  }

  /* ------------------------------------------------------------------ programa pygame */
  /** gera o programa; E.ctl marca o que vira controle. chaveCtl(o, k) devolve a anotação do controle */
  function geraPy(E, anotacao, escala) {
    const objs = E.objs.filter(ehOptica), op = opcoes(E), L = [], rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(', ');
    L.push('# Simulação de óptica gerada pelo WTeX (Wgeometry > Simulação). Organização do código:',
      '#   1. importações        2. controles (viram o menu ao lado)   3. peças da cena    4. janela',
      '#   5. traçado dos raios  6. desenho                            7. laço principal (eventos → desenho)',
      '', '# ═══ 1. IMPORTAÇÕES ═══', 'import math', 'import sys', '', 'import pygame', '',
      '# ═══ 2. CONTROLES ═══', '# @grupo "Exibição"', `PULSOS = 1   # @liga "Pulsos de luz"`, `PROLONGAMENTOS = ${op.prol ? 1 : 0}   # @liga "Prolongamentos (imagem virtual)"`, `FOCOS = ${op.focos ? 1 : 0}   # @liga "Eixos e focos"`, 'RAPIDEZ = 2.5   # @param 0.2 8 "Rapidez dos pulsos"', '');
    const nomes = new Map();
    objs.forEach((o, i) => {
      L.push(`# @grupo "${o.nome.replace(/"/g, "'")}"`);
      CAMPOS[o.k].forEach(([k, rot, mn, mx]) => { const N = 'E' + (i + 1) + '_' + k.toUpperCase(); nomes.set(o.id + ':' + k, N); L.push(`${N} = ${r3(+o[k] || 0)}   ${anotacao(o, k, rot, mn, mx)}`); });
    });
    L.push('', '# ═══ 3. PEÇAS DA CENA ═══', '# cada peça: tipo "k", posição (x, y) em metros e o NOME da constante de cada valor dela', 'PECAS = [');
    objs.forEach(o => {
      const campos = CAMPOS[o.k].map(([k]) => `${k}="${nomes.get(o.id + ':' + k)}"`).join(', ');
      L.push(`    dict(k="${o.k}", nome=${JSON.stringify(o.nome)}, x=${r3(o.x)}, y=${r3(o.y)}, ${campos}${o.k === 'disco' ? `, iris=${o.iris ? 'True' : 'False'}` : ''}${FONTES.has(o.k) ? `, cor=(${rgb(o.cor)}), branca=${o.branca ? 'True' : 'False'}` : ''}),`);
    });
    L.push(']', '', '# ═══ 4. JANELA ═══', 'pygame.init()', 'LARGURA, ALTURA = 900, 580', 'tela = pygame.display.set_mode((LARGURA, ALTURA))', `pygame.display.set_caption(${JSON.stringify(E.nome || 'Óptica')})`,
      'relogio = pygame.time.Clock()', 'fonte = pygame.font.SysFont("segoeui,arial", 15)', `ESCALA = ${Math.round(escala)}   # @fixo`, '');
    return L.join('\n') + NUCLEO_PY;
  }
  const NUCLEO_PY = `
# ═══ 5. TRAÇADO DOS RAIOS ═══
FOTON, CRITICO = 1.5, 3 * math.sqrt(3) / 2   # em unidades de r_s: esfera de fótons e raio da sombra
CORES_LUZ = [(255, 59, 48), (255, 149, 0), (255, 225, 32), (52, 199, 89), (47, 199, 255), (74, 109, 255), (180, 85, 255)]
FONTES = ("raio", "feixe", "ponto")


def V(peca, campo):
    """valor atual de um campo da peça (a peça guarda o nome da constante, assim o menu muda ao vivo)"""
    return globals()[peca[campo]]


def vet(graus):
    return (math.cos(math.radians(graus)), math.sin(math.radians(graus)))


def soma(a, b, k=1.0):
    return (a[0] + b[0] * k, a[1] + b[1] * k)


def menos(a, b):
    return (a[0] - b[0], a[1] - b[1])


def ponto(a, b):
    return a[0] * b[0] + a[1] * b[1]


def cruz(a, b):
    return a[0] * b[1] - a[1] * b[0]


def unit(a):
    n = math.hypot(a[0], a[1]) or 1.0
    return (a[0] / n, a[1] / n)


def vertices(p):
    c, u = (p["x"], p["y"]), vet(V(p, "ang"))
    v = (-u[1], u[0])

    def P(a, b):
        return (c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b)

    if p["k"] == "bloco":
        a, b = V(p, "w") / 2, V(p, "h") / 2
        return [P(-a, -b), P(a, -b), P(a, b), P(-a, b)]
    lado = V(p, "lado")
    R = lado / math.sqrt(3)
    return [P(-lado / 2, -R / 2), P(lado / 2, -R / 2), P(0, R)]


def pontas(p):
    d = vet(V(p, "ang") + (90 if p["k"] == "lente" else 0))
    c, L = (p["x"], p["y"]), V(p, "L")
    return soma(c, d, -L / 2), soma(c, d, L / 2)


def arco_de(p):
    """espelho esférico: (x, y) é o vértice; centro a R ao longo do eixo, foco a R/2"""
    R = V(p, "R")
    if abs(R) < 0.2:
        R = -0.2 if R < 0 else 0.2
    a = vet(V(p, "ang"))
    c = soma((p["x"], p["y"]), a, R)
    return dict(c=c, r=abs(R), meio=math.atan2(p["y"] - c[1], p["x"] - c[0]), semi=math.asin(min(0.99, V(p, "L") / 2 / abs(R))), foco=soma((p["x"], p["y"]), a, R / 2))


def dif_ang(a, b):
    return abs((a - b + math.pi) % (2 * math.pi) - math.pi)


def superficies():
    S = []
    for p in PECAS:
        k = p["k"]
        if k in ("espelho", "anteparo", "lente"):
            a, b = pontas(p)
            S.append(dict(f="seg", a=a, b=b, acao=k, p=p))
        elif k == "curvo":
            S.append(dict(arco_de(p), f="arco", acao="espelho", p=p))
        elif k == "disco":
            S.append(dict(f="circ", c=(p["x"], p["y"]), r=V(p, "r"), acao="vidro", p=p))
        elif k in ("bloco", "prisma"):
            Q = vertices(p)
            for i, a in enumerate(Q):
                b = Q[(i + 1) % len(Q)]
                e = menos(b, a)
                S.append(dict(f="seg", a=a, b=b, acao="vidro", normal=unit((e[1], -e[0])), p=p))
    return S


def encontra(s, p, d):
    """distância até a superfície ao longo do raio p + t*d (ou None)"""
    if s["f"] == "seg":
        e = menos(s["b"], s["a"])
        den = cruz(d, e)
        if abs(den) < 1e-12:
            return None
        w = menos(s["a"], p)
        t, u = cruz(w, e) / den, cruz(w, d) / den
        return t if t > 1e-7 and -1e-9 <= u <= 1 + 1e-9 else None
    w = menos(p, s["c"])
    b = ponto(w, d)
    delta = b * b - (ponto(w, w) - s["r"] ** 2)
    if delta < 0:
        return None
    for t in (-b - math.sqrt(delta), -b + math.sqrt(delta)):
        if t <= 1e-7:
            continue
        if s["f"] == "arco":
            h = soma(p, d, t)
            if dif_ang(math.atan2(h[1] - s["c"][1], h[0] - s["c"][0]), s["meio"]) > s["semi"]:
                continue
        return t
    return None


def reflete(d, n):
    return unit(soma(d, n, -2 * ponto(d, n)))


def interage(s, h, d, cor01, refletir=False):
    """nova direção do raio depois da superfície; None = absorvido"""
    if s["acao"] == "anteparo":
        return None
    if s["acao"] == "espelho":
        if s["f"] == "arco":
            n = unit(menos(h, s["c"]))
        else:
            e = menos(s["b"], s["a"])
            n = unit((-e[1], e[0]))
        return reflete(d, n)
    p = s["p"]
    if s["acao"] == "lente":                       # lente fina ideal: tan(θ') = tan(θ) − y/f
        eixo = vet(V(p, "ang"))
        t = (-eixo[1], eixo[0])
        y, da, f = ponto(menos(h, (p["x"], p["y"])), t), ponto(d, eixo), V(p, "f")
        if abs(f) < 0.05:
            f = 0.05
        if abs(da) < 1e-6:
            return d
        m, sg = ponto(d, t) / abs(da) - y / f, (1 if da > 0 else -1)
        return unit((sg * eixo[0] + m * t[0], sg * eixo[1] + m * t[1]))
    fora = unit(menos(h, s["c"])) if s["f"] == "circ" else s["normal"]          # vidro: lei de Snell
    n = max(1.0, V(p, "n") + V(p, "disp") * (cor01 - 0.5)) if "disp" in p else max(1.0, V(p, "n"))
    entra = ponto(d, fora) < 0
    N = fora if entra else (-fora[0], -fora[1])
    razao = 1.0 / n if entra else n
    c = -ponto(d, N)
    k = 1 - razao * razao * (1 - c * c)
    if k < 0:
        return reflete(d, N)                       # reflexão interna total
    if refletir and not entra:
        return reflete(d, N)                       # arco-íris: segue a parte que reflete por dentro (uma vez)
    q = razao * c - math.sqrt(k)
    return unit((razao * d[0] + q * N[0], razao * d[1] + q * N[1]))


def emissores():
    out = []
    for o in PECAS:
        if o["k"] not in FONTES:
            continue
        c, ang, base = (o["x"], o["y"]), V(o, "ang"), []
        n = max(1, min(80, int(round(V(o, "n"))))) if o["k"] != "raio" else 1
        if o["k"] == "raio":
            base.append((c, vet(ang)))
        elif o["k"] == "feixe":
            d = vet(ang)
            t = (-d[1], d[0])
            for i in range(n):
                base.append((soma(c, t, 0 if n == 1 else -V(o, "abre") / 2 + V(o, "abre") * i / (n - 1)), d))
        else:
            abre = V(o, "abre")
            for i in range(n):
                desvio = 360 * i / n if abre >= 359.9 else (0 if n == 1 else -abre / 2 + abre * i / (n - 1))
                base.append((c, vet(ang + desvio)))
        for p, d in base:
            if o["branca"]:
                out.extend((p, d, cor, i / 6) for i, cor in enumerate(CORES_LUZ))
            else:
                out.append((p, d, o["cor"], 0.5))
    return out


# ---- relatividade: o caminho da luz perto de massas grandes (métrica de Schwarzschild, sem rotação) ----
# geodésica  u'' + u = (3/2) r_s u²  (u = 1/r), integrada como  a = −(3/2) r_s h² r⃗/r⁵,  h = |r⃗ × v⃗|.
# Com uma massa é a equação exata; com duas ou mais, a soma é só uma aproximação.
CAPTURADOS = 0


def massas():
    return [((p["x"], p["y"]), max(0.02, V(p, "rs"))) for p in PECAS if p["k"] == "massa"]


def desvio(M, p, v):
    ax = ay = 0.0
    for c, rs in M:
        x, y = p[0] - c[0], p[1] - c[1]
        r2 = x * x + y * y
        h = x * v[1] - y * v[0]
        k = -1.5 * rs * h * h / (r2 * r2 * math.sqrt(r2))
        ax += k * x
        ay += k * y
    return (ax, ay)


def passo_luz(M, p, v, h):
    """Runge-Kutta 4 em (posição, velocidade)"""
    k1v = desvio(M, p, v)
    p2, v2 = soma(p, v, h / 2), soma(v, k1v, h / 2)
    k2v = desvio(M, p2, v2)
    p3, v3 = soma(p, v2, h / 2), soma(v, k2v, h / 2)
    k3v = desvio(M, p3, v3)
    p4, v4 = soma(p, v3, h), soma(v, k3v, h)
    k4v = desvio(M, p4, v4)
    return ((p[0] + h / 6 * (v[0] + 2 * v2[0] + 2 * v3[0] + v4[0]), p[1] + h / 6 * (v[1] + 2 * v2[1] + 2 * v3[1] + v4[1])),
            (v[0] + h / 6 * (k1v[0] + 2 * k2v[0] + 2 * k3v[0] + k4v[0]), v[1] + h / 6 * (k1v[1] + 2 * k2v[1] + 2 * k3v[1] + k4v[1])))


def rapidez_coordenada(M, p, d):
    """velocidade da luz para um observador distante: perto da massa ela parece andar mais devagar"""
    f, rad2 = 1.0, 0.0
    for c, rs in M:
        x, y = p[0] - c[0], p[1] - c[1]
        r = math.hypot(x, y) or 1e-9
        f -= rs / r
        cos = (x * d[0] + y * d[1]) / r
        rad2 = max(rad2, cos * cos)
    f = max(0.02, f)
    return 1.0 / math.sqrt(rad2 / (f * f) + (1 - rad2) / f)


def raio_curvo(S, M, p, d, cor01, longe=12.0):
    v, ultima, capturado = d, d, False
    pts, toques, ja = [p], [], set()
    for _ in range(8000):
        rmin = 1e18
        for c, rs in M:
            r = math.hypot(p[0] - c[0], p[1] - c[1])
            rmin = min(rmin, r)
            if r <= rs * 1.001:
                capturado = True
        if capturado:
            break
        ds = max(0.003, min(0.03 * rmin, 0.04 * rmin if rmin > 12 else 0.3))
        mod = math.hypot(v[0], v[1]) or 1.0
        pn, vn = passo_luz(M, p, v, ds / mod)
        seg = menos(pn, p)
        L, direcao = math.hypot(seg[0], seg[1]), unit(seg)
        melhor, t0 = None, L
        for s in S:
            t = encontra(s, p, direcao)
            if t is not None and t <= t0:
                melhor, t0 = s, t
        if melhor is not None:
            p = soma(p, direcao, t0)
            pts.append(p)
            refletir = melhor["f"] == "circ" and melhor["p"].get("iris", False) and id(melhor["p"]) not in ja
            if refletir and ponto(unit(v), unit(menos(p, melhor["c"]))) >= 0:
                ja.add(id(melhor["p"]))
            else:
                refletir = False
            novo = interage(melhor, p, unit(v), cor01, refletir)
            if novo is None:
                break
            v, ultima = (novo[0] * mod, novo[1] * mod), novo
            toques.append((len(pts) - 1, melhor["acao"], novo))
            continue
        p, v = pn, vn
        u = unit(v)
        if ponto(u, ultima) < math.cos(math.radians(0.6)) or math.hypot(p[0] - pts[-1][0], p[1] - pts[-1][1]) > 0.35:
            pts.append(p)
            ultima = u
        if rmin > longe and all(ponto(menos(p, c), v) > 0 for c, rs in M) and not any(encontra(s, p, u) is not None for s in S):
            pts.append(p)
            pts.append(soma(p, u, 30.0))
            return pts, toques, False
    if pts[-1] != p:
        pts.append(p)
    return pts, toques, capturado


def tracar():
    """lista de raios: (pontos, cor, toques), toques = [(índice do ponto, ação, nova direção)]"""
    global CAPTURADOS
    S, M, raios = superficies(), massas(), []
    CAPTURADOS = 0
    for p, d, cor, cor01 in emissores():
        if M:
            pts, toques, preso = raio_curvo(S, M, p, d, cor01)
            CAPTURADOS += 1 if preso else 0
            raios.append((pts, cor, toques))
            continue
        pts, toques, ja = [p], [], set()
        for _ in range(60):
            melhor, t0 = None, 1e18
            for s in S:
                t = encontra(s, p, d)
                if t is not None and t < t0:
                    melhor, t0 = s, t
            if melhor is None:
                pts.append(soma(p, d, 30.0))
                break
            p = soma(p, d, t0)
            pts.append(p)
            refletir = melhor["f"] == "circ" and melhor["p"].get("iris", False) and id(melhor["p"]) not in ja
            if refletir and ponto(d, unit(menos(p, melhor["c"]))) >= 0:
                ja.add(id(melhor["p"]))
            else:
                refletir = False
            novo = interage(melhor, p, d, cor01, refletir)
            if novo is None:
                break
            d = novo
            toques.append((len(pts) - 1, melhor["acao"], d))
        raios.append((pts, cor, toques))
    return raios


# ═══ 6. DESENHO ═══
brilho = pygame.Surface((LARGURA, ALTURA))


def T_(q):
    """metros -> pixels"""
    return (LARGURA / 2 + q[0] * ESCALA, ALTURA - 60 - q[1] * ESCALA)


def mundo(px, py):
    return ((px - LARGURA / 2) / ESCALA, (ALTURA - 60 - py) / ESCALA)


def risco(a, b, cor, larg=1):
    pygame.draw.line(tela, cor, T_(a), T_(b), larg)


def tracejada(a, b, cor, passo=0.14):
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    d = unit(menos(b, a))
    s = 0.0
    while s < L:
        risco(soma(a, d, s), soma(a, d, min(L, s + passo * 0.55)), cor)
        s += passo


def letra(q, texto, cor=(190, 205, 225)):
    pygame.draw.circle(tela, cor, [int(v) for v in T_(q)], 3)
    t = fonte.render(texto, True, cor)
    tela.blit(t, (T_(q)[0] - t.get_width() / 2, T_(q)[1] + 4))


def vidro(pts_px):
    camada = pygame.Surface((LARGURA, ALTURA), pygame.SRCALPHA)
    pygame.draw.polygon(camada, (90, 180, 255, 46), pts_px)
    tela.blit(camada, (0, 0))
    pygame.draw.polygon(tela, (100, 175, 245), pts_px, 2)


def desenha_pecas_de_vidro():
    for p in PECAS:
        if p["k"] in ("bloco", "prisma"):
            vidro([T_(q) for q in vertices(p)])
        elif p["k"] == "disco":
            r = V(p, "r")
            vidro([T_((p["x"] + r * math.cos(a * math.pi / 36), p["y"] + r * math.sin(a * math.pi / 36))) for a in range(72)])


def desenha_raios(raios, t):
    """cada raio é somado a uma camada de luz: onde os raios se cruzam, fica mais claro"""
    brilho.fill((0, 0, 0))
    for pts, cor, toques in raios:
        P = [T_(q) for q in pts]
        pygame.draw.lines(brilho, tuple(v // 5 for v in cor), False, P, 7)
        pygame.draw.lines(brilho, tuple(v * 3 // 4 for v in cor), False, P, 2)
    inicios = {}
    for pts, cor, toques in raios:                 # onde as 7 cores saem juntas, a luz é branca
        chave = tuple(round(v, 4) for q in pts[:2] for v in q)
        inicios.setdefault(chave, set()).add(cor)
    for chave, cores in inicios.items():
        if len(cores) >= 7:
            a, b = T_(chave[:2]), T_(chave[2:])
            pygame.draw.line(brilho, (70, 70, 70), a, b, 7)
            pygame.draw.line(brilho, (240, 240, 232), a, b, 2)
    tela.blit(brilho, (0, 0), special_flags=pygame.BLEND_RGB_ADD)
    if PROLONGAMENTOS:
        for pts, cor, toques in raios:
            for i, acao, d in toques:
                if acao != "vidro":
                    tracejada(pts[i], soma(pts[i], d, -6.0), tuple(v // 2 for v in cor))
    if PULSOS:
        espaco, M = 1.5, massas()
        for pts, cor, toques in raios:
            andado, s = 0.0, (t * RAPIDEZ) % espaco          # "andado" é o TEMPO: perto de uma massa os pulsos se atrasam
            for a, b in zip(pts, pts[1:]):
                comprimento = math.hypot(b[0] - a[0], b[1] - a[1])
                direcao = unit(menos(b, a))
                lento = rapidez_coordenada(M, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), direcao) if M else 1.0
                trecho = comprimento / lento
                while s < andado + trecho and s < 22:
                    q = soma(a, direcao, (s - andado) * lento)
                    pygame.draw.circle(tela, tuple(min(255, v + 110) for v in cor), [int(v) for v in T_(q)], 3)
                    s += espaco
                andado += trecho


def desenha_pecas():
    for p in PECAS:
        k, c = p["k"], (p["x"], p["y"])
        if k == "massa":
            rs = max(0.02, V(p, "rs"))
            centro = [int(v) for v in T_(c)]
            pygame.draw.circle(tela, (0, 0, 0), centro, max(3, int(rs * ESCALA)))
            pygame.draw.circle(tela, (255, 183, 77), centro, max(3, int(rs * ESCALA)), 2)
            if FOCOS:
                pygame.draw.circle(tela, (150, 120, 210), centro, int(FOTON * rs * ESCALA), 1)   # esfera de fótons
                pygame.draw.circle(tela, (90, 105, 130), centro, int(CRITICO * rs * ESCALA), 1)   # raio da sombra
            continue
        if k in ("espelho", "anteparo"):
            a, b = pontas(p)
            risco(a, b, (200, 208, 220) if k == "espelho" else (170, 130, 100), 4 if k == "espelho" else 7)
        elif k == "curvo":
            A = arco_de(p)
            pts = [T_(soma(A["c"], (math.cos(A["meio"] - A["semi"] + 2 * A["semi"] * i / 40), math.sin(A["meio"] - A["semi"] + 2 * A["semi"] * i / 40)), A["r"])) for i in range(41)]
            pygame.draw.lines(tela, (200, 208, 220), False, pts, 4)
            if FOCOS:
                eixo = vet(V(p, "ang"))
                tracejada(soma(c, eixo, -1), soma(c, eixo, 6), (90, 105, 130))
                letra(A["foco"], "F")
                letra(A["c"], "C")
        elif k == "lente":
            a, b = pontas(p)
            d = unit(menos(b, a))
            n = (-d[1], d[0])
            f = V(p, "f")
            risco(a, b, (90, 190, 255), 3)
            for q, s in ((a, -1), (b, 1)):
                m = s if f > 0 else -s
                risco(q, soma(soma(q, d, -0.17 * m), n, 0.13), (90, 190, 255), 3)
                risco(q, soma(soma(q, d, -0.17 * m), n, -0.13), (90, 190, 255), 3)
            if FOCOS:
                eixo = vet(V(p, "ang"))
                tracejada(soma(c, eixo, -abs(f) - 1), soma(c, eixo, abs(f) + 1), (90, 105, 130))
                letra(soma(c, eixo, f), "F'")
                letra(soma(c, eixo, -f), "F")
        elif k in FONTES:
            pygame.draw.circle(tela, (255, 250, 225) if p["branca"] else p["cor"], [int(v) for v in T_(c)], 8)


# ═══ 7. LAÇO PRINCIPAL ═══
INICIO = [(p["x"], p["y"]) for p in PECAS]
GIROS = {}
arrastada, pausa, tempo = None, False, 0.0
ESTADO_ANTERIOR, raios = None, []


def peca_sob(px, py):
    m = mundo(px, py)
    perto = sorted((math.hypot(m[0] - p["x"], m[1] - p["y"]), i) for i, p in enumerate(PECAS))
    return perto[0][1] if perto and perto[0][0] < 0.7 else None


while True:
    dt = min(relogio.tick(40) / 1000.0, 0.05)
    # ── 7a. eventos ──
    for ev in pygame.event.get():
        if ev.type == pygame.QUIT:
            pygame.quit()
            sys.exit()
        if ev.type == pygame.KEYDOWN:
            if ev.key == pygame.K_SPACE:   # pausa os pulsos
                pausa = not pausa
            if ev.key == pygame.K_p:       # prolongamentos
                PROLONGAMENTOS = 0 if PROLONGAMENTOS else 1
            if ev.key == pygame.K_r:       # volta as peças ao lugar
                for p, (x, y) in zip(PECAS, INICIO):
                    p["x"], p["y"] = x, y
                for nome, valor in GIROS.items():
                    globals()[nome] = valor
        if ev.type == pygame.MOUSEBUTTONDOWN and ev.button == 1:
            arrastada = peca_sob(*ev.pos)
        if ev.type == pygame.MOUSEBUTTONUP:
            arrastada = None
        if ev.type == pygame.MOUSEWHEEL:           # roda do mouse: gira a peça sob o ponteiro
            i = peca_sob(*pygame.mouse.get_pos())
            if i is not None and "ang" in PECAS[i]:
                nome = PECAS[i]["ang"]
                GIROS.setdefault(nome, globals()[nome])
                globals()[nome] = (globals()[nome] + (3 if ev.y > 0 else -3) + 180) % 360 - 180
    if arrastada is not None:
        PECAS[arrastada]["x"], PECAS[arrastada]["y"] = mundo(*pygame.mouse.get_pos())
    # ── 7b. atualização ──
    if not pausa:
        tempo += dt
    # ── 7c. desenho ──
    tela.fill((10, 13, 24))
    desenha_pecas_de_vidro()
    # o traçado só é refeito quando alguma peça muda (perto de massas ele é pesado)
    estado_pecas = repr([(p["x"], p["y"], [globals()[v] for k, v in sorted(p.items()) if isinstance(v, str) and v in globals()]) for p in PECAS])
    if estado_pecas != ESTADO_ANTERIOR:
        ESTADO_ANTERIOR, raios = estado_pecas, tracar()
    desenha_raios(raios, tempo)
    desenha_pecas()
    M = massas()
    if M:
        m = mundo(*pygame.mouse.get_pos())
        f = 1.0 - sum(rs / max(1e-9, math.hypot(m[0] - c[0], m[1] - c[1])) for c, rs in M)
        linhas = ["raios capturados: %d de %d" % (CAPTURADOS, len(raios))]
        if f > 0:
            linhas.append("no ponteiro: um relógio parado ali anda a %.0f%% do ritmo de um distante" % (100 * math.sqrt(f)))
            linhas.append("e mede a luz que chega de longe com frequência %.2f vezes maior" % (1 / math.sqrt(f)))
        else:
            linhas.append("no ponteiro: dentro do horizonte, não há relógio parado")
        for i, texto in enumerate(linhas):
            tela.blit(fonte.render(texto, True, (255, 205, 140)), (12, 10 + 21 * i))
    tela.blit(fonte.render("arraste as peças · roda do mouse: gira · Espaço: pausa · P: prolongamentos · R: recomeça", True, (140, 155, 180)), (12, ALTURA - 26))
    pygame.display.flip()
`;
  T.wopt = { NOMES, ICONE, CAMPOS, FONTES, CORES_LUZ, FOTON, CRITICO, rapidezCoordenada, ehOptica, cria, vertices, pontas, arcoDe, tracar, opcoes, desenha, acha, alcas, desenhaAlca, aplica, cenas, geraPy };
})(window.WTeX);
