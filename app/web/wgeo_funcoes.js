/* WTeX — Wgeometry, modo "ƒ Funções e geometria" (estilo GeoGebra): gráficos de funções, curvas paramétricas e polares, controles deslizantes,
   pontos arrastáveis e construções (retas, segmentos, círculos, ponto médio, interseções, perpendicular, paralela, polígonos).
   Exporta TikZ (para o documento), código matplotlib e guarda tudo num arquivo .wfun. */
(function (T) {
  'use strict';
  const root = document.querySelector('#p-desenho [data-p=funcoes]'); if (!root || !T.wg) return;
  const W = T.wg, esc = T.esc, num = W.num;
  const uid = () => Math.random().toString(36).slice(2, 8);
  const CORES = ['#1565c0', '#c62828', '#2e7d32', '#ef6c00', '#6a1b9a', '#00838f', '#ad1457', '#555555'];
  let E = { objs: [], vista: { ox: 0, oy: 0, ex: 50, ey: 50 }, grade: true, igual: true, centrada: false };
  let canvas, ctx, lista, aoMudarCb = null, anim = 0, arr = null, selId = null;

  /* ---------------------------------------------------------------- modelo */
  const TIPOS = {
    func: { rot: 'Função y = f(x)', pref: 'f', def: () => ({ expr: 'sin(a*x)', a: '', b: '' }) },
    param: { rot: 'Curva paramétrica (x(t), y(t))', pref: 'p', def: () => ({ x: 'cos(t)', y: 'sin(2*t)', t0: '0', t1: '2*pi' }) },
    polar: { rot: 'Curva polar r(θ)', pref: 'r', def: () => ({ r: '1+cos(th)', t0: '0', t1: '2*pi' }) },
    pt: { rot: 'Ponto livre', pref: 'P', def: () => ({ x: '0', y: '0' }) },
    slider: { rot: 'Controle deslizante', pref: 's', def: () => ({ min: -5, max: 5, valor: 1, passo: 0.1, anim: false }) },
    reta: { rot: 'Reta por dois pontos', pref: 'reta', def: () => ({ p: 'A', q: 'B' }) },
    seg: { rot: 'Segmento', pref: 'seg', def: () => ({ p: 'A', q: 'B' }) },
    circ: { rot: 'Círculo (centro, ponto)', pref: 'circ', def: () => ({ c: 'A', p: 'B' }) },
    medio: { rot: 'Ponto médio', pref: 'M', def: () => ({ p: 'A', q: 'B' }) },
    inter: { rot: 'Interseção', pref: 'I', def: () => ({ a: '', b: '', k: 0 }) },
    perp: { rot: 'Reta perpendicular', pref: 'perp', def: () => ({ p: 'A', r: '' }) },
    para: { rot: 'Reta paralela', pref: 'para', def: () => ({ p: 'A', r: '' }) },
    poligono: { rot: 'Polígono', pref: 'poli', def: () => ({ pts: 'A,B,C' }) }
  };
  const PONTOS_PREF = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  function nomeLivre(tipo) {
    const usados = new Set(E.objs.map(o => o.nome));
    if (tipo === 'pt' || tipo === 'medio' || tipo === 'inter') { for (const c of PONTOS_PREF) if (!usados.has(c)) return c; }
    if (tipo === 'slider') { for (const c of 'abcdgkmnu') if (!usados.has(c)) return c; }
    if (tipo === 'func') { for (const c of 'fgh') if (!usados.has(c)) return c; }
    const pref = TIPOS[tipo].pref; let i = 1; while (usados.has(pref + i)) i++; return pref + i;
  }
  function novo(tipo, extra) {
    const o = Object.assign({ id: uid(), tipo, nome: nomeLivre(tipo), cor: CORES[E.objs.length % CORES.length], vis: true, esp: 2 }, TIPOS[tipo].def(), extra || {});
    if (tipo === 'pt' || tipo === 'medio' || tipo === 'inter') o.cor = '#000000';
    if (tipo === 'slider') o.vis = true;
    E.objs.push(o); return o;
  }
  function inicial() {
    E = { objs: [], vista: { ox: 0, oy: 0, ex: 50, ey: 50 }, grade: true, igual: true, centrada: false };
    novo('slider', { nome: 'a', min: 0, max: 5, valor: 1, passo: 0.1 }); novo('func', { nome: 'f', expr: 'sin(a*x)' });
  }

  /* ---------------------------------------------------------------- avaliação */
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], cruz = (a, b) => a[0] * b[1] - a[1] * b[0];
  function sliders() { const r = {}; E.objs.forEach(o => { if (o.tipo === 'slider') r[o.nome] = +o.valor; }); return r; }
  const nomesSl = () => Object.keys(sliders());
  const cacheFn = new Map();
  function fn(expr, vars) { const k = expr + '|' + vars.join(','); if (!cacheFn.has(k)) cacheFn.set(k, W.compila(expr, vars)); return cacheFn.get(k); }
  const numExpr = (e, sl) => { const f = fn(String(e), nomesSl()); if (!f) return NaN; try { return f(...nomesSl().map(n => sl[n])); } catch (x) { return NaN; } };
  function avalia() {
    const sl = sliders(), R = {}, nomes = nomesSl();
    E.objs.forEach(o => {
      o.erro = '';
      try {
        if (o.tipo === 'slider') R[o.nome] = { t: 'num', v: +o.valor };
        else if (o.tipo === 'pt') { const x = numExpr(o.x, sl), y = numExpr(o.y, sl); if (isNaN(x) || isNaN(y)) throw new Error('expressão inválida'); R[o.nome] = { t: 'pt', p: [x, y] }; }
        else if (o.tipo === 'medio') { const a = pt(R, o.p), b = pt(R, o.q); R[o.nome] = { t: 'pt', p: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }
        else if (o.tipo === 'reta') { const a = pt(R, o.p), b = pt(R, o.q); R[o.nome] = { t: 'line', p: a, d: sub(b, a) }; }
        else if (o.tipo === 'seg') { const a = pt(R, o.p), b = pt(R, o.q); R[o.nome] = { t: 'seg', a, b }; }
        else if (o.tipo === 'circ') { const c = pt(R, o.c), p = pt(R, o.p); R[o.nome] = { t: 'circ', c, r: Math.hypot(p[0] - c[0], p[1] - c[1]) }; }
        else if (o.tipo === 'perp' || o.tipo === 'para') { const p = pt(R, o.p), l = lin(R, o.r); R[o.nome] = { t: 'line', p, d: o.tipo === 'perp' ? [-l.d[1], l.d[0]] : l.d }; }
        else if (o.tipo === 'poligono') { const ps = String(o.pts).split(',').map(s => pt(R, s.trim())); R[o.nome] = { t: 'poly', pts: ps }; }
        else if (o.tipo === 'inter') { const ps = interseta(R[o.a], R[o.b]); const p = ps[+o.k || 0]; if (!p) throw new Error('sem interseção'); R[o.nome] = { t: 'pt', p }; }
        else if (o.tipo === 'func') { if (!fn(o.expr, ['x', ...nomes])) throw new Error('expressão inválida'); }
        else if (o.tipo === 'param') { if (!fn(o.x, ['t', ...nomes]) || !fn(o.y, ['t', ...nomes])) throw new Error('expressão inválida'); }
        else if (o.tipo === 'polar') { if (!fn(o.r, ['th', ...nomes])) throw new Error('expressão inválida'); }
      } catch (e) { o.erro = e.message || 'erro'; }
    });
    return R;
  }
  const pt = (R, n) => { const o = R[n]; if (!o || o.t !== 'pt') throw new Error('ponto “' + n + '” não existe'); return o.p; };
  const lin = (R, n) => { const o = R[n]; if (!o) throw new Error('reta “' + n + '” não existe'); if (o.t === 'line') return o; if (o.t === 'seg') return { p: o.a, d: sub(o.b, o.a) }; throw new Error('“' + n + '” não é uma reta'); };
  function interseta(a, b) {
    if (!a || !b) return [];
    const L = o => (o.t === 'line' ? o : o.t === 'seg' ? { t: 'line', p: o.a, d: sub(o.b, o.a), seg: true } : null);
    const dentro = (o, p) => { if (!o.seg) return true; const d = o.d, t = ((p[0] - o.p[0]) * d[0] + (p[1] - o.p[1]) * d[1]) / (d[0] * d[0] + d[1] * d[1]); return t >= -1e-9 && t <= 1 + 1e-9; };
    const la = L(a), lb = L(b);
    if (la && lb) { const c = cruz(la.d, lb.d); if (Math.abs(c) < 1e-12) return []; const t = cruz(sub(lb.p, la.p), lb.d) / c, p = [la.p[0] + t * la.d[0], la.p[1] + t * la.d[1]]; return dentro(la, p) && dentro(lb, p) ? [p] : []; }
    const lc = (l, c) => {
      const f = sub(l.p, c.c), A = l.d[0] ** 2 + l.d[1] ** 2, B = 2 * (f[0] * l.d[0] + f[1] * l.d[1]), C = f[0] ** 2 + f[1] ** 2 - c.r ** 2, D = B * B - 4 * A * C; if (D < 0) return [];
      return [(-B - Math.sqrt(D)) / (2 * A), (-B + Math.sqrt(D)) / (2 * A)].map(t => [l.p[0] + t * l.d[0], l.p[1] + t * l.d[1]]).filter(p => dentro(l, p));
    };
    if (la && b.t === 'circ') return lc(la, b); if (lb && a.t === 'circ') return lc(lb, a);
    if (a.t === 'circ' && b.t === 'circ') {
      const d = Math.hypot(b.c[0] - a.c[0], b.c[1] - a.c[1]); if (d < 1e-12 || d > a.r + b.r || d < Math.abs(a.r - b.r)) return [];
      const x = (d * d + a.r * a.r - b.r * b.r) / (2 * d), h = Math.sqrt(Math.max(0, a.r * a.r - x * x)), ux = (b.c[0] - a.c[0]) / d, uy = (b.c[1] - a.c[1]) / d, px_ = a.c[0] + x * ux, py_ = a.c[1] + x * uy;
      return [[px_ - h * uy, py_ + h * ux], [px_ + h * uy, py_ - h * ux]];
    }
    return [];
  }

  /* ---------------------------------------------------------------- canvas */
  const X = x => E.vista.ox + x * E.vista.ex, Y = y => E.vista.oy - y * E.vista.ey, ix = px => (px - E.vista.ox) / E.vista.ex, iy = py => (E.vista.oy - py) / E.vista.ey;
  function ajusta() {
    const r = canvas.getBoundingClientRect(), d = window.devicePixelRatio || 1, w = Math.max(50, Math.round(r.width)), h = Math.max(50, Math.round(r.height));
    if (canvas.width !== w * d || canvas.height !== h * d) { canvas.width = w * d; canvas.height = h * d; }
    ctx.setTransform(d, 0, 0, d, 0, 0); return [w, h];
  }
  function desenha() {
    if (!canvas) return; const [w, h] = ajusta(); const R = avalia(), V = E.vista;
    if (!E.centrada) { V.ox = w / 2; V.oy = h / 2; E.centrada = true; }
    const css = getComputedStyle(root), fundo = '#ffffff', tinta = '#222';
    ctx.fillStyle = fundo; ctx.fillRect(0, 0, w, h); ctx.font = '11px sans-serif';
    const x0 = ix(0), x1 = ix(w), y1 = iy(0), y0 = iy(h), px_ = W.passoBonito(80 / V.ex), py_ = W.passoBonito(80 / V.ey);
    if (E.grade) {
      ctx.lineWidth = 1; ctx.strokeStyle = '#0000001a'; ctx.beginPath();
      for (let x = Math.ceil(x0 / px_) * px_; x <= x1; x += px_) { ctx.moveTo(X(x), 0); ctx.lineTo(X(x), h); }
      for (let y = Math.ceil(y0 / py_) * py_; y <= y1; y += py_) { ctx.moveTo(0, Y(y)); ctx.lineTo(w, Y(y)); } ctx.stroke();
    }
    ctx.strokeStyle = tinta; ctx.fillStyle = tinta; ctx.lineWidth = 1.3; ctx.beginPath(); ctx.moveTo(0, Y(0)); ctx.lineTo(w, Y(0)); ctx.moveTo(X(0), 0); ctx.lineTo(X(0), h); ctx.stroke();
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (let x = Math.ceil(x0 / px_) * px_; x <= x1; x += px_) { if (Math.abs(x) < px_ / 2) continue; ctx.fillText(num(x), X(x), Math.min(h - 14, Math.max(2, Y(0) + 4))); }
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    for (let y = Math.ceil(y0 / py_) * py_; y <= y1; y += py_) { if (Math.abs(y) < py_ / 2) continue; ctx.fillText(num(y), Math.min(w - 4, Math.max(26, X(0) - 5)), Y(y)); }
    const sl = sliders(), nomes = nomesSl(), vals = nomes.map(n => sl[n]);
    // curvas
    E.objs.forEach(o => {
      if (!o.vis || o.erro) return; ctx.strokeStyle = o.cor; ctx.fillStyle = o.cor; ctx.lineWidth = o.esp || 2; ctx.setLineDash([]);
      const traca = pts => { ctx.beginPath(); let pen = false; pts.forEach(p => { if (!p || Math.abs(p[1]) > 1e5 || Math.abs(p[0]) > 1e5) { pen = false; return; } if (pen) ctx.lineTo(p[0], p[1]); else ctx.moveTo(p[0], p[1]); pen = true; }); ctx.stroke(); };
      if (o.tipo === 'func') {
        const f = fn(o.expr, ['x', ...nomes]), a = o.a !== '' ? numExpr(o.a, sl) : x0, b = o.b !== '' ? numExpr(o.b, sl) : x1, pts = [], N = Math.ceil(w);
        for (let i = 0; i <= N; i++) { const x = a + (b - a) * i / N; if (x < x0 - 1 || x > x1 + 1) continue; let y; try { y = f(x, ...vals); } catch (e) { y = NaN; } pts.push(isFinite(y) ? [X(x), Y(y)] : null); } traca(pts);
      } else if (o.tipo === 'param' || o.tipo === 'polar') {
        const t0 = numExpr(o.t0, sl), t1 = numExpr(o.t1, sl), pts = [], N = 800;
        if (o.tipo === 'param') { const fx = fn(o.x, ['t', ...nomes]), fy = fn(o.y, ['t', ...nomes]); for (let i = 0; i <= N; i++) { const t = t0 + (t1 - t0) * i / N; try { pts.push([X(fx(t, ...vals)), Y(fy(t, ...vals))]); } catch (e) { pts.push(null); } } }
        else { const fr = fn(o.r, ['th', ...nomes]); for (let i = 0; i <= N; i++) { const t = t0 + (t1 - t0) * i / N; try { const r = fr(t, ...vals); pts.push([X(r * Math.cos(t)), Y(r * Math.sin(t))]); } catch (e) { pts.push(null); } } }
        traca(pts);
      } else {
        const g = R[o.nome]; if (!g) return;
        const G = Math.hypot(w, h) * 4;
        if (g.t === 'line') { const n = Math.hypot(g.d[0], g.d[1]) || 1, t = (G / Math.min(V.ex, V.ey)) / n; ctx.beginPath(); ctx.moveTo(X(g.p[0] - t * g.d[0]), Y(g.p[1] - t * g.d[1])); ctx.lineTo(X(g.p[0] + t * g.d[0]), Y(g.p[1] + t * g.d[1])); ctx.stroke(); }
        else if (g.t === 'seg') { ctx.beginPath(); ctx.moveTo(X(g.a[0]), Y(g.a[1])); ctx.lineTo(X(g.b[0]), Y(g.b[1])); ctx.stroke(); }
        else if (g.t === 'circ') { ctx.beginPath(); ctx.ellipse(X(g.c[0]), Y(g.c[1]), g.r * V.ex, g.r * V.ey, 0, 0, 7); ctx.stroke(); }
        else if (g.t === 'poly') { ctx.beginPath(); g.pts.forEach((p, i) => (i ? ctx.lineTo(X(p[0]), Y(p[1])) : ctx.moveTo(X(p[0]), Y(p[1])))); ctx.closePath(); ctx.globalAlpha = .12; ctx.fill(); ctx.globalAlpha = 1; ctx.stroke(); }
      }
    });
    // pontos por cima
    ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    E.objs.forEach(o => {
      const g = R[o.nome]; if (!o.vis || !g || g.t !== 'pt') return;
      ctx.fillStyle = o.id === selId ? '#e07000' : (o.cor || '#000'); ctx.beginPath(); ctx.arc(X(g.p[0]), Y(g.p[1]), 4.5, 0, 7); ctx.fill();
      ctx.fillStyle = tinta; ctx.fillText(o.nome, X(g.p[0]) + 7, Y(g.p[1]) - 4);
    });
    void css; E._R = R;
    atualizaErros();
  }
  function atualizaErros() { lista.querySelectorAll('.wf-it').forEach(el => { const o = E.objs.find(x => x.id === el.dataset.id); if (o) { el.classList.toggle('erro', !!o.erro); const m = el.querySelector('.wf-erro'); if (m) m.textContent = o.erro || ''; } }); }

  /* ---------------------------------------------------------------- interface */

  /* barra de clique rápido acima da tela: um botão para cada tipo de objeto */
  const GRUPOS_BARRA = [['Curvas', ['func', 'param', 'polar']], ['Pontos', ['pt', 'slider', 'medio', 'inter']], ['Retas', ['reta', 'seg', 'perp', 'para']], ['Formas', ['circ', 'poligono']]];
  const CURTO = { func: 'ƒ Função', param: '↝ Paramétrica', polar: '◔ Polar', pt: '• Ponto', slider: '⇆ Controle', reta: '╱ Reta', seg: '— Segmento', circ: '○ Círculo', medio: '⊹ Ponto médio', inter: '✕ Interseção', perp: '⟂ Perpendicular', para: '∥ Paralela', poligono: '⬠ Polígono' };
  /* cada grupo é um botão com seta que abre um pequeno menu (a barra fica curta e organizada) */
  const TIPOS_BARRA = GRUPOS_BARRA.map(([nome, ks]) => `<div class="wf-grp"><button type="button" class="btn sm wf-grp-b" aria-haspopup="true">${nome} <span class="wf-seta">▾</span></button><div class="wf-menu" hidden>${ks.map(k => `<button type="button" class="wf-mi" data-add="${k}" title="${esc(TIPOS[k].rot)}">${CURTO[k]}</button>`).join('')}</div></div>`).join('');
  root.innerHTML = `
    <div class="wf-lat"><div class="wf-barra"><button type="button" class="btn sm" data-wf="novo" title="Apagar tudo e recomeçar">Novo</button></div><div class="wf-lista"></div></div>
    <div class="wf-div" title="Arraste para ajustar a largura"></div>
    <div class="wf-meio"><div class="wf-tipos">${TIPOS_BARRA}</div><div class="wf-ferr"><label class="ck"><input type="checkbox" data-wf-k="grade" checked> grade</label><label class="ck" title="Mesma escala nos dois eixos"><input type="checkbox" data-wf-k="igual" checked> eixos iguais</label>
      <button type="button" class="btn sm" data-wf="zoom+">＋</button><button type="button" class="btn sm" data-wf="zoom-">−</button><button type="button" class="btn sm" data-wf="centra" title="Voltar à origem">⌖</button>
      <span class="grow"></span><span class="wf-pos muted"></span>
      <button type="button" class="btn sm primary" data-wf="insere" title="Insere o gráfico como TikZ no documento">⤓ Inserir TikZ</button><button type="button" class="btn sm" data-wf="tikz" title="Abre o código TikZ no modo Código TikZ (com prévia compilada)">→ TikZ</button><button type="button" class="btn sm" data-wf="py" title="Gera o código matplotlib equivalente">→ matplotlib</button></div>
      <div class="wf-tela"><canvas></canvas></div><div class="wf-entrada"><span class="wf-ent-ic" title="Digite e tecle Enter">ƒ</span><input class="campo wf-ent" type="text" spellcheck="false" autocomplete="off" placeholder="Digite e tecle Enter:  f(x)=sin(x)/x" title="Exemplos: f(x)=sin(x)/x · y=x^2 · a=3 (controle) · (2, 1) (ponto) · (cos(t), sin(t)) (paramétrica) · r=1+cos(th) (polar)"><button type="button" class="btn sm primary" data-ent="add">Adicionar</button></div></div>`;
  canvas = root.querySelector('canvas'); ctx = canvas.getContext('2d'); lista = root.querySelector('.wf-lista');
  const $ = s => root.querySelector(s);
  const aviso = t => T.aviso(t, 3500);

  const CAMPOS = {
    func: o => `<span>${esc(o.nome)}(x) =</span><input class="campo wf-f" data-k="expr" value="${esc(o.expr)}"><span class="wf-dom">x de <input class="campo" data-k="a" value="${esc(o.a)}" placeholder="início"> a <input class="campo" data-k="b" value="${esc(o.b)}" placeholder="fim"></span>`,
    param: o => `<span>x(t)=</span><input class="campo wf-f" data-k="x" value="${esc(o.x)}"><span>y(t)=</span><input class="campo wf-f" data-k="y" value="${esc(o.y)}"><span class="wf-dom">t de <input class="campo" data-k="t0" value="${esc(o.t0)}"> a <input class="campo" data-k="t1" value="${esc(o.t1)}"></span>`,
    polar: o => `<span>r(θ)=</span><input class="campo wf-f" data-k="r" value="${esc(o.r)}"><span class="wf-dom">θ de <input class="campo" data-k="t0" value="${esc(o.t0)}"> a <input class="campo" data-k="t1" value="${esc(o.t1)}"> <i class="muted">(use th)</i></span>`,
    pt: o => `<span>(</span><input class="campo" data-k="x" value="${esc(o.x)}" size="6"><span>,</span><input class="campo" data-k="y" value="${esc(o.y)}" size="6"><span>)</span>`,
    slider: o => `<span class="wf-sl"><input type="range" data-k="valor" min="${o.min}" max="${o.max}" step="${o.passo}" value="${o.valor}"><b class="wf-v">${num(o.valor)}</b></span><span class="wf-dom">de <input class="campo" data-k="min" value="${o.min}" size="3"> a <input class="campo" data-k="max" value="${o.max}" size="3"> passo <input class="campo" data-k="passo" value="${o.passo}" size="3"></span><button type="button" class="btn sm${o.anim ? ' on' : ''}" data-wf="anim" title="Animar">${o.anim ? '⏸' : '▶'}</button>`,
    reta: o => `<span>por</span><input class="campo" data-k="p" value="${esc(o.p)}" size="4"><span>e</span><input class="campo" data-k="q" value="${esc(o.q)}" size="4">`,
    seg: o => `<span>de</span><input class="campo" data-k="p" value="${esc(o.p)}" size="4"><span>a</span><input class="campo" data-k="q" value="${esc(o.q)}" size="4">`,
    circ: o => `<span>centro</span><input class="campo" data-k="c" value="${esc(o.c)}" size="4"><span>passa por</span><input class="campo" data-k="p" value="${esc(o.p)}" size="4">`,
    medio: o => `<span>entre</span><input class="campo" data-k="p" value="${esc(o.p)}" size="4"><span>e</span><input class="campo" data-k="q" value="${esc(o.q)}" size="4">`,
    inter: o => `<input class="campo" data-k="a" value="${esc(o.a)}" size="6" placeholder="objeto 1"><span>∩</span><input class="campo" data-k="b" value="${esc(o.b)}" size="6" placeholder="objeto 2"><select class="campo" data-k="k"><option value="0" ${+o.k === 0 ? 'selected' : ''}>1ª</option><option value="1" ${+o.k === 1 ? 'selected' : ''}>2ª</option></select>`,
    perp: o => `<span>por</span><input class="campo" data-k="p" value="${esc(o.p)}" size="4"><span>⟂ a</span><input class="campo" data-k="r" value="${esc(o.r)}" size="6" placeholder="reta">`,
    para: o => `<span>por</span><input class="campo" data-k="p" value="${esc(o.p)}" size="4"><span>∥ a</span><input class="campo" data-k="r" value="${esc(o.r)}" size="6" placeholder="reta">`,
    poligono: o => `<span>vértices</span><input class="campo wf-f" data-k="pts" value="${esc(o.pts)}" placeholder="A,B,C">`
  };
  function listaHTML() {
    lista.innerHTML = E.objs.map(o => `<div class="wf-it${o.id === selId ? ' sel' : ''}" data-id="${o.id}">
      <div class="wf-l1"><input type="checkbox" data-k="vis" ${o.vis ? 'checked' : ''} title="Mostrar"><input type="color" data-k="cor" value="${o.cor}" title="Cor"><input class="campo wf-nome" data-k="nome" value="${esc(o.nome)}" size="5" title="Nome (usado nas construções)"><span class="wf-tp muted">${esc(TIPOS[o.tipo].rot)}</span><button type="button" class="btn sm" data-wf="del" title="Remover">✕</button></div>
      <div class="wf-l2">${CAMPOS[o.tipo](o)}</div><div class="wf-erro"></div></div>`).join('') || '<div class="muted" style="padding:10px">Nada ainda. Use ＋ Adicionar.</div>';
    atualizaErros();
  }
  function menuAdd(bt) {
    const m = document.createElement('div'); m.className = 'ctxmenu'; m.style.zIndex = 95;
    m.innerHTML = Object.entries(TIPOS).map(([k, t]) => `<button type="button" class="cm-i" data-k="${k}">${esc(t.rot)}</button>`).join('');
    document.body.appendChild(m); const r = bt.getBoundingClientRect(); m.style.left = Math.min(r.left, innerWidth - 280) + 'px'; m.style.top = (r.bottom + 4) + 'px';
    const fim = () => { m.remove(); document.removeEventListener('pointerdown', fora, true); }; const fora = ev => { if (!m.contains(ev.target)) fim(); }; document.addEventListener('pointerdown', fora, true);
    m.addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (!b) return; fim(); adiciona(b.dataset.k); });
  }
  function adiciona(tipo) {
    const pts = E.objs.filter(o => o.tipo === 'pt' || o.tipo === 'medio' || o.tipo === 'inter').map(o => o.nome), ex = {};
    if (tipo === 'pt') { ex.x = num(ix(canvas.clientWidth * (0.3 + 0.1 * (pts.length % 4)))); ex.y = num(iy(canvas.clientHeight * (0.35 + 0.08 * (pts.length % 4)))); }
    if (/^(reta|seg|medio)$/.test(tipo)) { ex.p = pts[pts.length - 2] || pts[0] || 'A'; ex.q = pts[pts.length - 1] || 'B'; }
    if (tipo === 'circ') { ex.c = pts[pts.length - 2] || 'A'; ex.p = pts[pts.length - 1] || 'B'; }
    const lins = E.objs.filter(o => /^(reta|seg|perp|para|circ)$/.test(o.tipo)).map(o => o.nome);
    if (tipo === 'inter') { ex.a = lins[lins.length - 2] || ''; ex.b = lins[lins.length - 1] || ''; }
    if (/^(perp|para)$/.test(tipo)) { ex.p = pts[pts.length - 1] || 'A'; ex.r = lins[lins.length - 1] || ''; }
    if (tipo === 'poligono') ex.pts = pts.slice(-3).join(',') || 'A,B,C';
    const o = novo(tipo, ex); selId = o.id; listaHTML(); desenha(); mudou();
    if ((tipo === 'pt') && pts.length === 0) { /* primeiro ponto: nada a mais */ }
  }
  const mudou = () => { if (aoMudarCb) aoMudarCb(); };
  const fechaMenus = () => root.querySelectorAll('.wf-menu').forEach(m => { m.hidden = true; });
  root.querySelector('.wf-tipos').addEventListener('click', ev => {
    const b = ev.target.closest('[data-add]'); if (b) { fechaMenus(); adiciona(b.dataset.add); return; }
    const g = ev.target.closest('.wf-grp-b'); if (g) { const m = g.nextElementSibling, abrir = m.hidden; fechaMenus(); m.hidden = !abrir; ev.stopPropagation(); }
  });
  document.addEventListener('click', ev => { if (!ev.target.closest('.wf-grp')) fechaMenus(); });

  /* ---- barra inferior: digite novas funções e objetos e tecle Enter (vários de uma vez, separados por ; ) */
  const splitTop = s => { const r = []; let d = 0, ini = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; else if (c === ',' && d === 0) { r.push(s.slice(ini, i).trim()); ini = i + 1; } } r.push(s.slice(ini).trim()); return r; };
  const limpaExpr = s => s.replace(/θ/g, 'th').replace(/π/g, 'pi').replace(/·/g, '*').replace(/−/g, '-').replace(/²/g, '^2').replace(/³/g, '^3').replace(/,(\d)/g, '.$1');
  const novoSlider = (nome, v) => { v = +String(v).replace(',', '.'); return novo('slider', Object.assign({ valor: v, min: v < 0 ? 2 * v : 0, max: v < 0 ? 0 : (v === 0 ? 5 : 2 * v), passo: Math.abs(v) >= 10 ? 1 : 0.1 }, nome && !E.objs.some(x => x.nome === nome) ? { nome } : {})); };
  const nomeSeLivre = nome => (nome && !E.objs.some(x => x.nome === nome) ? { nome } : {});

  function criaDeTexto(p) {
    p = limpaExpr(p.trim()); let m;
    if ((m = p.match(/^([A-Za-z]\w*)\s*=\s*(-?\d+(?:\.\d+)?)$/))) return novoSlider(m[1], m[2]);
    if ((m = p.match(/^(?:([A-Za-z]\w*)\s*=\s*)?\((.*)\)$/))) {
      const par = splitTop(m[2]);
      if (par.length === 2) { if (/\bt\b/.test(par.join(' '))) return novo('param', Object.assign({ x: par[0], y: par[1], t0: '0', t1: '2*pi' }, nomeSeLivre(m[1]))); return novo('pt', Object.assign({ x: par[0], y: par[1] }, nomeSeLivre(m[1]))); }
    }
    if ((m = p.match(/^r\s*(?:\(\s*(?:th|t)\s*\))?\s*=\s*(.+)$/i)) && /\bth\b/.test(m[1])) return novo('polar', { r: m[1], t0: '0', t1: '2*pi' });
    if ((m = p.match(/^([A-Za-z]\w*)\s*\(\s*x\s*\)\s*=\s*(.+)$/))) return novo('func', Object.assign({ expr: m[2] }, nomeSeLivre(m[1])));
    if ((m = p.match(/^y\s*=\s*(.+)$/))) return novo('func', { expr: m[1] });
    if (/\bx\b/.test(p) && !/=/.test(p)) return novo('func', { expr: p });
    return null;
  }
  function entraTexto(txt) {
    const partes = txt.split(/;|\n/).map(s => s.trim()).filter(Boolean); if (!partes.length) return false;
    const criados = [], falhas = [];
    partes.forEach(p => { let o = null; try { o = criaDeTexto(p); } catch (e) { o = null; } if (o) criados.push([o, p]); else falhas.push(p); });
    desenha();
    criados.forEach(([o, p]) => { if (o.erro) { E.objs = E.objs.filter(x => x !== o); falhas.push(p + '  (' + o.erro + ')'); } });
    const ok = criados.filter(([o]) => E.objs.includes(o));
    if (ok.length) selId = ok[ok.length - 1][0].id;
    listaHTML(); desenha(); if (ok.length) mudou();
    if (falhas.length) aviso('Não entendi: ' + falhas.join(' · ') + '. Exemplos: f(x)=sin(x)/x · y=x^2 · a=3 · (2, 1) · (cos(t), sin(t)) · r=1+cos(th)');
    return !falhas.length;
  }
  const entIn = root.querySelector('.wf-ent');
  const enviaEnt = () => { if (entraTexto(entIn.value)) entIn.value = ''; };
  entIn.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); enviaEnt(); } });
  root.querySelector('[data-ent=add]').addEventListener('click', enviaEnt);
  root.addEventListener('click', ev => {
    const b = ev.target.closest('[data-wf]'); if (!b) { const it = ev.target.closest('.wf-it'); if (it) { selId = it.dataset.id; lista.querySelectorAll('.wf-it').forEach(e => e.classList.toggle('sel', e === it)); desenha(); } return; }
    const a = b.dataset.wf, it = b.closest('.wf-it'), o = it && E.objs.find(x => x.id === it.dataset.id);
    if (a === 'mais') menuAdd(b);
    else if (a === 'novo') { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Apagar tudo?'; setTimeout(() => { b.dataset.conf = ''; b.textContent = 'Novo'; }, 3000); return; } b.dataset.conf = ''; b.textContent = 'Novo'; inicial(); listaHTML(); desenha(); mudou(); }
    else if (a === 'del' && o) { E.objs = E.objs.filter(x => x !== o); listaHTML(); desenha(); mudou(); }
    else if (a === 'anim' && o) { o.anim = !o.anim; listaHTML(); desenha(); animaLoop(); mudou(); }
    else if (a === 'zoom+') zoom(1.25); else if (a === 'zoom-') zoom(0.8); else if (a === 'centra') { E.centrada = false; E.vista.ex = E.vista.ey = 50; desenha(); }
    else if (a === 'insere') { const c = tikz(); if (c) T.desenho.ponte.insere(c, ['tikz', 'xcolor']); }
    else if (a === 'tikz') { const c = tikz(); if (c) T.desenho.ponte.paraTikz(c); }
    else if (a === 'py') { const c = python(); if (c) T.desenho.ponte.paraMpl(c); }
    else if (a === 'pg') T.desenho.ponte.geraPara('wfun', 'pygame', JSON.parse(exporta()));
  });
  lista.addEventListener('input', ev => {
    const el = ev.target, it = el.closest('.wf-it'), o = it && E.objs.find(x => x.id === it.dataset.id), k = el.dataset.k; if (!o || !k) return;
    if (el.type === 'checkbox') o[k] = el.checked; else if (el.type === 'range') { o[k] = +el.value; const v = it.querySelector('.wf-v'); if (v) v.textContent = num(o.valor); } else if (k === 'nome') { cacheFn.clear(); o.nome = el.value.trim() || o.nome; } else o[k] = el.value;
    if (['min', 'max', 'passo'].includes(k)) { o[k] = +el.value || 0; const r = it.querySelector('input[type=range]'); if (r) { r.min = o.min; r.max = o.max; r.step = o.passo; } }
    desenha(); mudou();
  });
  root.querySelector('.wf-ferr').addEventListener('change', ev => { const k = ev.target.dataset.wfK; if (k) { E[k] = ev.target.checked; desenha(); mudou(); } });
  function zoom(f, cx, cy) { const V = E.vista; cx = cx === undefined ? canvas.clientWidth / 2 : cx; cy = cy === undefined ? canvas.clientHeight / 2 : cy; const px_ = ix(cx), py_ = iy(cy); V.ex = Math.max(2, Math.min(5000, V.ex * f)); V.ey = E.igual ? V.ex : Math.max(2, Math.min(5000, V.ey * f)); V.ox = cx - px_ * V.ex; V.oy = cy + py_ * V.ey; desenha(); mudou(); }
  const pos = ev => { const r = canvas.getBoundingClientRect(); return [ev.clientX - r.left, ev.clientY - r.top]; };
  canvas.addEventListener('wheel', ev => { ev.preventDefault(); const [x, y] = pos(ev); zoom(ev.deltaY < 0 ? 1.15 : 1 / 1.15, x, y); }, { passive: false });
  canvas.addEventListener('pointerdown', ev => {
    canvas.setPointerCapture(ev.pointerId); const [x, y] = pos(ev), R = E._R || {};
    const alvo = E.objs.find(o => o.vis && o.tipo === 'pt' && R[o.nome] && Math.hypot(X(R[o.nome].p[0]) - x, Y(R[o.nome].p[1]) - y) < 9);
    if (alvo) { selId = alvo.id; arr = { tipo: 'pt', o: alvo }; listaHTML(); desenha(); return; }
    arr = { tipo: 'pan', x, y, ox: E.vista.ox, oy: E.vista.oy };
  });
  canvas.addEventListener('pointermove', ev => {
    const [x, y] = pos(ev); $('.wf-pos').textContent = `x = ${num(ix(x))}   y = ${num(iy(y))}`;
    if (!arr) return;
    if (arr.tipo === 'pan') { E.vista.ox = arr.ox + x - arr.x; E.vista.oy = arr.oy + y - arr.y; desenha(); }
    else if (arr.tipo === 'pt') { const passo = ev.shiftKey ? 0 : 0.05; let px_ = ix(x), py_ = iy(y); if (passo) { px_ = Math.round(px_ / passo) * passo; py_ = Math.round(py_ / passo) * passo; } arr.o.x = num(px_); arr.o.y = num(py_); const it = lista.querySelector(`.wf-it[data-id="${arr.o.id}"]`); if (it) { const ix_ = it.querySelector('[data-k=x]'), iy_ = it.querySelector('[data-k=y]'); if (ix_) ix_.value = arr.o.x; if (iy_) iy_.value = arr.o.y; } desenha(); }
  });
  canvas.addEventListener('pointerup', () => { if (arr && arr.tipo === 'pt') mudou(); arr = null; });
  canvas.addEventListener('dblclick', ev => { const [x, y] = pos(ev); const o = novo('pt', { x: num(ix(x)), y: num(iy(y)) }); selId = o.id; listaHTML(); desenha(); mudou(); });
  // divisória da lista
  (function () {
    const lat = root.querySelector('.wf-lat'), dv = root.querySelector('.wf-div'); let larg = +(localStorage.getItem('wtex_wf_lat') || 360); lat.style.width = larg + 'px';
    dv.addEventListener('pointerdown', ev => { ev.preventDefault(); dv.setPointerCapture(ev.pointerId); const x0 = ev.clientX, v0 = larg; dv.classList.add('on'); const mv = e => { larg = Math.max(240, Math.min(720, v0 + e.clientX - x0)); lat.style.width = larg + 'px'; desenha(); }; const up = () => { dv.classList.remove('on'); dv.removeEventListener('pointermove', mv); dv.removeEventListener('pointerup', up); try { localStorage.setItem('wtex_wf_lat', larg); } catch (e) { /* sem armazenamento */ } }; dv.addEventListener('pointermove', mv); dv.addEventListener('pointerup', up); });
  })();
  function animaLoop() {
    clearInterval(anim); if (!E.objs.some(o => o.tipo === 'slider' && o.anim)) return;
    anim = setInterval(() => {
      if (root.hidden || !root.offsetParent) return;
      E.objs.forEach(o => { if (o.tipo === 'slider' && o.anim) { o.dir = o.dir || 1; let v = +o.valor + o.dir * Math.max(+o.passo || 0.05, (o.max - o.min) / 120); if (v >= o.max) { v = o.max; o.dir = -1; } if (v <= o.min) { v = o.min; o.dir = 1; } o.valor = Math.round(v * 1000) / 1000; const r = lista.querySelector(`.wf-it[data-id="${o.id}"] input[type=range]`); if (r) r.value = o.valor; const b = lista.querySelector(`.wf-it[data-id="${o.id}"] .wf-v`); if (b) b.textContent = num(o.valor); } });
      desenha();
    }, 45);
  }

  /* ---------------------------------------------------------------- exportações */
  function janela() { const w = canvas.clientWidth || 800, h = canvas.clientHeight || 500; return { x0: ix(0), x1: ix(w), y0: iy(h), y1: iy(0) }; }
  function tikz() {
    const R = avalia(), sl = sliders(), cores = new Map(), J = janela(), V = E.vista;
    const larg = 12, sx = larg / (J.x1 - J.x0), sy = E.igual ? sx : sx * V.ey / V.ex;
    const linhas = [`\\begin{tikzpicture}[x=${num(sx)}cm, y=${num(sy)}cm]`, `  \\clip (${num(J.x0)},${num(J.y0)}) rectangle (${num(J.x1)},${num(J.y1)});`];
    const pn = Math.max(W.passoBonito((J.x1 - J.x0) / 8), 0.001), pyn = W.passoBonito((J.y1 - J.y0) / 8);
    if (E.grade) linhas.push(`  \\draw[very thin, gray!35] (${num(Math.floor(J.x0 / pn) * pn)},${num(Math.floor(J.y0 / pyn) * pyn)}) grid[xstep=${num(pn)}, ystep=${num(pyn)}] (${num(J.x1)},${num(J.y1)});`);
    linhas.push(`  \\draw[->] (${num(J.x0)},0) -- (${num(J.x1)},0) node[right] {$x$};`, `  \\draw[->] (0,${num(J.y0)}) -- (0,${num(J.y1)}) node[above] {$y$};`);
    const objs = E.objs.filter(o => o.vis && !o.erro);
    objs.forEach(o => {
      const c = W.corTikz(cores, o.cor), opt = `[${c}, line width=${num((o.esp || 2) * 0.4)}pt${o.tipo === 'poligono' ? ', fill=' + c + ', fill opacity=0.12' : ''}]`, g = R[o.nome];
      if (o.tipo === 'func') { const a = o.a !== '' ? numExpr(o.a, sl) : J.x0, b = o.b !== '' ? numExpr(o.b, sl) : J.x1; linhas.push(`  \\draw[domain=${num(a)}:${num(b)}, samples=200, smooth, variable=\\x, ${c}, line width=${num((o.esp || 2) * 0.4)}pt] plot (\\x, {${W.paraPgf(W.substitui(o.expr, sl), { x: '\\x' })}});`); }
      else if (o.tipo === 'param') linhas.push(`  \\draw[domain=${num(numExpr(o.t0, sl))}:${num(numExpr(o.t1, sl))}, samples=300, smooth, variable=\\t, ${c}, line width=${num((o.esp || 2) * 0.4)}pt] plot ({${W.paraPgf(W.substitui(o.x, sl), { t: '\\t' })}}, {${W.paraPgf(W.substitui(o.y, sl), { t: '\\t' })}});`);
      else if (o.tipo === 'polar') { const r = W.paraPgf(W.substitui(o.r, sl), { th: '\\t' }); linhas.push(`  \\draw[domain=${num(numExpr(o.t0, sl))}:${num(numExpr(o.t1, sl))}, samples=300, smooth, variable=\\t, ${c}, line width=${num((o.esp || 2) * 0.4)}pt] plot ({(${r})*cos((\\t) r)}, {(${r})*sin((\\t) r)});`); }
      else if (g && g.t === 'line') { const n = Math.hypot(g.d[0], g.d[1]) || 1, t = (J.x1 - J.x0 + J.y1 - J.y0) * 2 / n; linhas.push(`  \\draw${opt} (${num(g.p[0] - t * g.d[0])},${num(g.p[1] - t * g.d[1])}) -- (${num(g.p[0] + t * g.d[0])},${num(g.p[1] + t * g.d[1])});`); }
      else if (g && g.t === 'seg') linhas.push(`  \\draw${opt} (${num(g.a[0])},${num(g.a[1])}) -- (${num(g.b[0])},${num(g.b[1])});`);
      else if (g && g.t === 'circ') linhas.push(`  \\draw${opt} (${num(g.c[0])},${num(g.c[1])}) circle (${num(g.r)});`);
      else if (g && g.t === 'poly') linhas.push(`  \\draw${opt} ${g.pts.map(p => `(${num(p[0])},${num(p[1])})`).join(' -- ')} -- cycle;`);
    });
    objs.forEach(o => { const g = R[o.nome]; if (g && g.t === 'pt') linhas.push(`  \\fill[${W.corTikz(cores, o.cor)}] (${num(g.p[0])},${num(g.p[1])}) circle (2pt) node[above right, black] {$${o.nome}$};`); });
    const out = linhas.slice(); out.splice(1, 0, ...W.defsCores(cores).map(l => '  ' + l)); out.push('\\end{tikzpicture}');
    return out.join('\n');
  }
  function python() {
    const R = avalia(), sl = sliders(), J = janela(), L = ['import matplotlib.patches as mp', '', 'fig, ax = plt.subplots(figsize=(6, 4.2))', `ax.set_xlim(${num(J.x0)}, ${num(J.x1)}); ax.set_ylim(${num(J.y0)}, ${num(J.y1)})`];
    if (E.igual) L.push("ax.set_aspect('equal', adjustable='box')");
    L.push('ax.axhline(0, color="#222", lw=1); ax.axvline(0, color="#222", lw=1)'); if (E.grade) L.push('ax.grid(alpha=.3)');
    E.objs.filter(o => o.vis && !o.erro).forEach(o => {
      const c = `"${o.cor}"`, lw = (o.esp || 2) * 0.75, g = R[o.nome], S = e => W.paraPy(W.substitui(e, sl));
      if (o.tipo === 'func') { const a = o.a !== '' ? numExpr(o.a, sl) : J.x0, b = o.b !== '' ? numExpr(o.b, sl) : J.x1; L.push(`x = np.linspace(${num(a)}, ${num(b)}, 1000)`, `ax.plot(x, ${S(o.expr)} + 0*x, color=${c}, lw=${lw}, label=r"$${o.nome}(x)$")`); }
      else if (o.tipo === 'param') L.push(`t = np.linspace(${num(numExpr(o.t0, sl))}, ${num(numExpr(o.t1, sl))}, 1000)`, `ax.plot(${S(o.x)} + 0*t, ${S(o.y)} + 0*t, color=${c}, lw=${lw})`);
      else if (o.tipo === 'polar') { const r = W.paraPy(W.substitui(o.r, sl)).replace(/\bth\b/g, 't'); L.push(`t = np.linspace(${num(numExpr(o.t0, sl))}, ${num(numExpr(o.t1, sl))}, 1000)`, `r = ${r} + 0*t`, `ax.plot(r*np.cos(t), r*np.sin(t), color=${c}, lw=${lw})`); }
      else if (g && g.t === 'line') { const n = Math.hypot(g.d[0], g.d[1]) || 1, t = (J.x1 - J.x0 + J.y1 - J.y0) * 2 / n; L.push(`ax.plot([${num(g.p[0] - t * g.d[0])}, ${num(g.p[0] + t * g.d[0])}], [${num(g.p[1] - t * g.d[1])}, ${num(g.p[1] + t * g.d[1])}], color=${c}, lw=${lw})`); }
      else if (g && g.t === 'seg') L.push(`ax.plot([${num(g.a[0])}, ${num(g.b[0])}], [${num(g.a[1])}, ${num(g.b[1])}], color=${c}, lw=${lw})`);
      else if (g && g.t === 'circ') L.push(`ax.add_patch(mp.Circle((${num(g.c[0])}, ${num(g.c[1])}), ${num(g.r)}, fill=False, color=${c}, lw=${lw}))`);
      else if (g && g.t === 'poly') L.push(`ax.add_patch(mp.Polygon([${g.pts.map(p => `(${num(p[0])}, ${num(p[1])})`).join(', ')}], closed=True, fc=${c}, alpha=.15, ec=${c}))`);
      else if (g && g.t === 'pt') L.push(`ax.plot(${num(g.p[0])}, ${num(g.p[1])}, "o", color="#000"); ax.annotate("${o.nome}", (${num(g.p[0])}, ${num(g.p[1])}), xytext=(5, 5), textcoords="offset points")`);
    });
    L.push('ax.set_xlabel("x"); ax.set_ylabel("y")'); return L.join('\n') + '\n';
  }

  /* ---------------------------------------------------------------- arquivo .wfun e integração */
  function exporta() { return JSON.stringify({ v: 1, grade: E.grade, igual: E.igual, vista: E.vista, centrada: E.centrada, objs: E.objs.map(o => { const c = Object.assign({}, o); delete c.erro; return c; }) }); }
  function importa(s) {
    let d = null; try { d = JSON.parse(s); } catch (e) { /* vazio */ }
    if (d && Array.isArray(d.objs)) E = { objs: d.objs, vista: d.vista || { ox: 0, oy: 0, ex: 50, ey: 50 }, grade: d.grade !== false, igual: d.igual !== false, centrada: !!d.centrada }; else inicial();
    cacheFn.clear(); selId = null; root.querySelector('[data-wf-k=grade]').checked = E.grade; root.querySelector('[data-wf-k=igual]').checked = E.igual; listaHTML(); animaLoop(); desenha();
  }
  const mostra = () => { if (!E.objs.length) inicial(); listaHTML(); setTimeout(desenha, 20); animaLoop(); };
  inicial(); listaHTML();
  new ResizeObserver(() => { if (canvas.clientWidth) desenha(); }).observe(root.querySelector('.wf-tela'));
  T.wfun = { mostra, exporta, importa, aoMudar: cb => { aoMudarCb = cb; }, tikz, python, estado: () => E };
})(window.WTeX);
