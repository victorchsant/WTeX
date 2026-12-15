/* WTeX — Wgeometry, modo "3D": superfícies z = f(x, y), superfícies paramétricas, curvas e pontos no espaço, com câmera orbital (arraste),
   zoom (roda) e controles deslizantes. Desenho em canvas 2D (algoritmo do pintor): leve, sem WebGL nem bibliotecas externas.
   Exporta pgfplots (LaTeX) e matplotlib (mplot3d); o estado fica num arquivo .w3d. A câmera segue a convenção do matplotlib (azim/elev). */
(function (T) {
  'use strict';
  const root = document.querySelector('#p-desenho [data-p=tresd]'); if (!root || !T.wg) return;
  const W = T.wg, esc = T.esc, num = W.num, uid = () => Math.random().toString(36).slice(2, 8);
  const CORES = ['#1565c0', '#c62828', '#2e7d32', '#ef6c00', '#6a1b9a', '#00838f'];
  let E = null, canvas, ctx, lista, aoMudarCb = null, arr = null, anim = 0;
  const TIPOS = {
    surf: { rot: 'Superfície z = f(x, y)', pref: 'S', def: () => ({ z: 'sin(sqrt(x^2+y^2))', x0: '-6', x1: '6', y0: '-6', y1: '6', cmap: true }) },
    psurf: { rot: 'Superfície paramétrica (x, y, z)(u, v)', pref: 'P', def: () => ({ x: '(2+cos(v))*cos(u)', y: '(2+cos(v))*sin(u)', z: 'sin(v)', u0: '0', u1: '2*pi', v0: '0', v1: '2*pi', cmap: true }) },
    curva: { rot: 'Curva no espaço (x(t), y(t), z(t))', pref: 'C', def: () => ({ x: 'cos(t)', y: 'sin(t)', z: 't/6', t0: '0', t1: '6*pi' }) },
    pt: { rot: 'Ponto', pref: 'Q', def: () => ({ x: '0', y: '0', z: '0' }) },
    slider: { rot: 'Controle deslizante', pref: 's', def: () => ({ min: 0, max: 5, valor: 1, passo: 0.1, anim: false }) }
  };
  function nomeLivre(tipo) { const u = new Set(E.objs.map(o => o.nome)); if (tipo === 'slider') { for (const c of 'abcdkmn') if (!u.has(c)) return c; } let i = 1; while (u.has(TIPOS[tipo].pref + i)) i++; return TIPOS[tipo].pref + i; }
  function novo(tipo, ex) { const o = Object.assign({ id: uid(), tipo, nome: nomeLivre(tipo), cor: CORES[E.objs.length % CORES.length], vis: true, n: 32 }, TIPOS[tipo].def(), ex || {}); E.objs.push(o); return o; }
  function inicial() { E = { objs: [], cam: { az: -60, el: 30, zoom: 1 }, caixa: true, malha: true, real: true, objsCache: null }; novo('slider', { nome: 'a', min: 0.2, max: 3, valor: 1 }); novo('surf', { z: 'a*sin(sqrt(x^2+y^2))/(sqrt(x^2+y^2)+0.5)' }); }

  /* ---------------------------------------------------------------- avaliação */
  const sl = () => { const r = {}; E.objs.forEach(o => { if (o.tipo === 'slider') r[o.nome] = +o.valor; }); return r; };
  const nomesSl = () => Object.keys(sl());
  const cacheFn = new Map();
  const fn = (e, v) => { const k = e + '|' + v.join(','); if (!cacheFn.has(k)) cacheFn.set(k, W.compila(String(e), v)); return cacheFn.get(k); };
  const nv = (e, S) => { const n = nomesSl(), f = fn(e, n); if (!f) return NaN; try { return f(...n.map(k => S[k])); } catch (x) { return NaN; } };
  /** malha de pontos de cada objeto: surf/psurf → grade [i][j] de [x,y,z]; curva → lista; pt → [p] */
  function malha(o, S) {
    const n = nomesSl(), vals = n.map(k => S[k]); o.erro = '';
    const N = Math.max(8, Math.min(80, +o.n || 32));
    try {
      if (o.tipo === 'surf') {
        const f = fn(o.z, ['x', 'y', ...n]); if (!f) throw new Error('expressão inválida');
        const x0 = nv(o.x0, S), x1 = nv(o.x1, S), y0 = nv(o.y0, S), y1 = nv(o.y1, S), G = [];
        for (let i = 0; i <= N; i++) { const r = []; for (let j = 0; j <= N; j++) { const x = x0 + (x1 - x0) * i / N, y = y0 + (y1 - y0) * j / N; let z; try { z = f(x, y, ...vals); } catch (e) { z = NaN; } r.push([x, y, isFinite(z) ? z : NaN]); } G.push(r); }
        return G;
      }
      if (o.tipo === 'psurf') {
        const fx = fn(o.x, ['u', 'v', ...n]), fy = fn(o.y, ['u', 'v', ...n]), fz = fn(o.z, ['u', 'v', ...n]); if (!fx || !fy || !fz) throw new Error('expressão inválida');
        const u0 = nv(o.u0, S), u1 = nv(o.u1, S), v0 = nv(o.v0, S), v1 = nv(o.v1, S), G = [];
        for (let i = 0; i <= N; i++) { const r = []; for (let j = 0; j <= N; j++) { const u = u0 + (u1 - u0) * i / N, v = v0 + (v1 - v0) * j / N; try { r.push([fx(u, v, ...vals), fy(u, v, ...vals), fz(u, v, ...vals)]); } catch (e) { r.push([NaN, NaN, NaN]); } } G.push(r); }
        return G;
      }
      if (o.tipo === 'curva') {
        const fx = fn(o.x, ['t', ...n]), fy = fn(o.y, ['t', ...n]), fz = fn(o.z, ['t', ...n]); if (!fx || !fy || !fz) throw new Error('expressão inválida');
        const t0 = nv(o.t0, S), t1 = nv(o.t1, S), L = []; for (let i = 0; i <= 400; i++) { const t = t0 + (t1 - t0) * i / 400; try { L.push([fx(t, ...vals), fy(t, ...vals), fz(t, ...vals)]); } catch (e) { L.push([NaN, NaN, NaN]); } } return L;
      }
      if (o.tipo === 'pt') { const p = [nv(o.x, S), nv(o.y, S), nv(o.z, S)]; if (p.some(isNaN)) throw new Error('expressão inválida'); return [p]; }
    } catch (e) { o.erro = e.message || 'erro'; }
    return null;
  }
  const ok = p => p && isFinite(p[0]) && isFinite(p[1]) && isFinite(p[2]);

  /* ---------------------------------------------------------------- câmera e desenho (convenção do matplotlib) */
  function camera(cx, cy, esc3) {
    const az = E.cam.az * Math.PI / 180, el = E.cam.el * Math.PI / 180, ce = Math.cos(el), se = Math.sin(el);
    const c = [ce * Math.cos(az), ce * Math.sin(az), se], r = [-Math.sin(az), Math.cos(az), 0], u = [-se * Math.cos(az), -se * Math.sin(az), ce];
    const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    return { proj: p => [cx + d(p, r) * esc3, cy - d(p, u) * esc3, d(p, c)] };
  }
  const MAPA = [[0.267, 0.005, 0.329], [0.231, 0.322, 0.546], [0.128, 0.567, 0.551], [0.370, 0.789, 0.383], [0.993, 0.906, 0.144]];
  function viridis(t) { t = Math.max(0, Math.min(1, t)) * (MAPA.length - 1); const i = Math.min(MAPA.length - 2, Math.floor(t)), f = t - i, a = MAPA[i], b = MAPA[i + 1]; return [0, 1, 2].map(k => Math.round(255 * (a[k] + (b[k] - a[k]) * f))); }
  function hexRgb(h) { return [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); }
  function desenha() {
    if (!canvas) return; const d = window.devicePixelRatio || 1, r = canvas.getBoundingClientRect(), w = Math.max(50, Math.round(r.width)), h = Math.max(50, Math.round(r.height));
    if (canvas.width !== w * d || canvas.height !== h * d) { canvas.width = w * d; canvas.height = h * d; } ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    const S = sl(), dados = E.objs.filter(o => o.vis && o.tipo !== 'slider').map(o => ({ o, m: malha(o, S) })); E.objs.filter(o => !o.vis).forEach(o => { o.erro = ''; });
    // caixa envolvente
    const todos = []; dados.forEach(({ o, m }) => { if (!m) return; (o.tipo === 'surf' || o.tipo === 'psurf' ? m.flat() : m).forEach(p => { if (ok(p)) todos.push(p); }); });
    if (!todos.length) { ctx.fillStyle = '#888'; ctx.fillText('Nada para mostrar: adicione uma superfície.', 20, 30); return; }
    const mn = [0, 1, 2].map(k => Math.min(...todos.map(p => p[k]))), mx = [0, 1, 2].map(k => Math.max(...todos.map(p => p[k])));
    const c0 = mn.map((v, k) => (v + mx[k]) / 2), rg = [0, 1, 2].map(k => Math.max(1e-9, mx[k] - mn[k])), esc3 = Math.min(w, h) * 0.46 * E.cam.zoom;
    // normaliza (centro na origem) mantendo as proporções reais dos eixos
    const rN = E.real === false ? rg : [Math.max(...rg), Math.max(...rg), Math.max(...rg)];          // escala real: mesma divisão nos três eixos
    const cam = camera(w / 2, h / 2, esc3), P = p => cam.proj([(p[0] - c0[0]) / rN[0], (p[1] - c0[1]) / rN[1], (p[2] - c0[2]) / rN[2]]);
    ctx.lineJoin = 'round';
    if (E.caixa) {
      const cs = []; for (const x of [mn[0], mx[0]]) for (const y of [mn[1], mx[1]]) for (const z of [mn[2], mx[2]]) cs.push([x, y, z]);
      const aresta = (a, b) => { const A = P(a), B = P(b); ctx.beginPath(); ctx.moveTo(A[0], A[1]); ctx.lineTo(B[0], B[1]); ctx.stroke(); };
      ctx.strokeStyle = '#00000030'; ctx.lineWidth = 1;
      [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]].forEach(([i, j]) => aresta(cs[i], cs[j]));
      ctx.strokeStyle = '#222'; ctx.fillStyle = '#222'; ctx.lineWidth = 1.4; ctx.font = '12px sans-serif';
      const o3 = [mn[0], mn[1], mn[2]]; [['x', [mx[0], mn[1], mn[2]]], ['y', [mn[0], mx[1], mn[2]]], ['z', [mn[0], mn[1], mx[2]]]].forEach(([n, f]) => { aresta(o3, f); const q = P(f); ctx.fillText(n, q[0] + 6, q[1] - 4); const q0 = P(o3); void q0; });
      ctx.font = '10px sans-serif'; ctx.fillStyle = '#555'; [[0, 'x'], [1, 'y'], [2, 'z']].forEach(([k]) => { const a = [...o3], b = [...o3]; b[k] = mx[k]; const A = P(a), B = P(b); ctx.fillText(num(mn[k]), A[0] - 14, A[1] + 12); ctx.fillText(num(mx[k]), B[0] + 4, B[1] + 12); });
    }
    // quadrilateros de todas as superfícies, do mais longe para o mais perto
    const quads = [];
    dados.forEach(({ o, m }) => {
      if (!m || (o.tipo !== 'surf' && o.tipo !== 'psurf')) return;
      const N = m.length - 1, zmin = mn[2], zr = rg[2];
      for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
        const ps = [m[i][j], m[i + 1][j], m[i + 1][j + 1], m[i][j + 1]]; if (!ps.every(ok)) continue;
        const q = ps.map(P), prof = (q[0][2] + q[1][2] + q[2][2] + q[3][2]) / 4, zm = (ps[0][2] + ps[1][2] + ps[2][2] + ps[3][2]) / 4;
        quads.push({ q, prof, zm, o, zmin, zr });
      }
    });
    quads.sort((a, b) => a.prof - b.prof);
    quads.forEach(({ q, zm, o, zmin, zr }) => {
      const luz = 0.75 + 0.25 * Math.max(-1, Math.min(1, ((q[1][0] - q[0][0]) * (q[3][1] - q[0][1]) - (q[1][1] - q[0][1]) * (q[3][0] - q[0][0])) / 800));
      const base = o.cmap ? viridis((zm - zmin) / zr) : hexRgb(o.cor), cor = base.map(v => Math.round(Math.min(255, v * luz)));
      ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (let k = 1; k < 4; k++) ctx.lineTo(q[k][0], q[k][1]); ctx.closePath();
      ctx.fillStyle = `rgb(${cor.join(',')})`; ctx.globalAlpha = 0.93; ctx.fill(); ctx.globalAlpha = 1;
      if (E.malha) { ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 0.6; ctx.stroke(); }
    });
    dados.forEach(({ o, m }) => {
      if (!m) return;
      if (o.tipo === 'curva') { ctx.strokeStyle = o.cor; ctx.lineWidth = 2.4; ctx.beginPath(); let pen = false; m.forEach(p => { if (!ok(p)) { pen = false; return; } const q = P(p); if (pen) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]); pen = true; }); ctx.stroke(); }
      else if (o.tipo === 'pt') { const q = P(m[0]); ctx.fillStyle = o.cor; ctx.beginPath(); ctx.arc(q[0], q[1], 5, 0, 7); ctx.fill(); ctx.fillStyle = '#222'; ctx.font = '12px sans-serif'; ctx.fillText(o.nome, q[0] + 7, q[1] - 5); }
    });
    atualizaErros();
  }
  const atualizaErros = () => lista.querySelectorAll('.wf-it').forEach(el => { const o = E.objs.find(x => x.id === el.dataset.id); if (o) { el.classList.toggle('erro', !!o.erro); const m = el.querySelector('.wf-erro'); if (m) m.textContent = o.erro || ''; } });

  /* ---------------------------------------------------------------- interface */

  /* barra de clique rápido acima da tela: um botão para cada tipo de objeto */
  const CURTO3 = { surf: 'ƒ Superfície z = f(x, y)', psurf: '◈ Superfície paramétrica', curva: '↝ Curva no espaço', pt: '• Ponto', slider: '⇆ Controle' };
  const TIPOS_BARRA = ['surf', 'psurf', 'curva'].concat(['|']).concat(['pt', 'slider']).map(k => k === '|' ? '<span class="sep"></span>' : `<button type="button" class="btn sm" data-add="${k}" title="${esc(TIPOS[k].rot)}">${CURTO3[k]}</button>`).join('');
  root.innerHTML = `
    <div class="wf-lat"><div class="wf-barra"><button type="button" class="btn sm" data-w3="novo">Novo</button></div><div class="wf-lista"></div></div>
    <div class="wf-div" title="Arraste para ajustar a largura"></div>
    <div class="wf-meio"><div class="wf-tipos">${TIPOS_BARRA}</div><div class="wf-ferr"><label class="ck"><input type="checkbox" data-w3-k="caixa" checked> eixos e caixa</label><label class="ck"><input type="checkbox" data-w3-k="malha" checked> malha</label><label class="ck" title="Ligado: x, y e z na mesma escala (mudar o valor de a muda a altura de verdade). Desligado: cada eixo é esticado para caber na caixa (a forma parece não mudar)."><input type="checkbox" data-w3-k="real" checked> escala real</label>
      <label class="ck">Elevação <input type="range" data-w3-c="el" min="-89" max="89" value="30" style="width:90px"></label><label class="ck">Azimute <input type="range" data-w3-c="az" min="-180" max="180" value="-60" style="width:90px"></label>
      <button type="button" class="btn sm" data-w3="vista" title="Voltar à vista padrão">⌖</button><span class="grow"></span>
      <button type="button" class="btn sm primary" data-w3="insere" title="Insere como pgfplots no documento">⤓ Inserir pgfplots</button><button type="button" class="btn sm" data-w3="tikz">→ Código TikZ</button><button type="button" class="btn sm" data-w3="py">→ matplotlib</button><button type="button" class="btn sm" data-w3="pg" title="Programa pygame com câmera orbital e controles">→ pygame</button></div>
      <div class="wf-tela"><canvas></canvas></div><div class="wf-entrada"><span class="wf-ent-ic" title="Digite e tecle Enter">ƒ</span><input class="campo wf-ent" type="text" spellcheck="false" autocomplete="off" placeholder="Digite e tecle Enter:  z=sin(sqrt(x^2+y^2))   ·   z=x^2-y^2   ·   a=2   ·   (1, 2, 3)   ·   (cos(t), sin(t), t/6)   ·   (u, v, u*v)"><button type="button" class="btn sm primary" data-ent="add">Adicionar</button></div></div>`;
  canvas = root.querySelector('canvas'); ctx = canvas.getContext('2d'); lista = root.querySelector('.wf-lista');
  const $ = s => root.querySelector(s), mudou = () => { if (aoMudarCb) aoMudarCb(); };
  const aviso = t => T.aviso(t, 5000);
  root.querySelector('.wf-tipos').addEventListener('click', ev => { const b = ev.target.closest('[data-add]'); if (b) { novo(b.dataset.add); listaHTML(); desenha(); mudou(); } });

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
      if (par.length === 3) {
        const j = par.join(' ');
        if (/\b[uv]\b/.test(j)) return novo('psurf', Object.assign({ x: par[0], y: par[1], z: par[2], u0: '0', u1: '2*pi', v0: '0', v1: '2*pi' }, nomeSeLivre(m[1])));
        if (/\bt\b/.test(j)) return novo('curva', Object.assign({ x: par[0], y: par[1], z: par[2], t0: '0', t1: '2*pi' }, nomeSeLivre(m[1])));
        return novo('pt', Object.assign({ x: par[0], y: par[1], z: par[2] }, nomeSeLivre(m[1])));
      }
    }
    if ((m = p.match(/^z\s*(?:\(\s*x\s*,\s*y\s*\))?\s*=\s*(.+)$/)) || (m = p.match(/^[A-Za-z]\w*\s*\(\s*x\s*,\s*y\s*\)\s*=\s*(.+)$/))) return novo('surf', { z: m[1] });
    if (/\b[xy]\b/.test(p) && !/=/.test(p)) return novo('surf', { z: p });
    return null;
  }
  function entraTexto(txt) {
    const partes = txt.split(/;|\n/).map(s => s.trim()).filter(Boolean); if (!partes.length) return false;
    const criados = [], falhas = [];
    partes.forEach(p => { let o = null; try { o = criaDeTexto(p); } catch (e) { o = null; } if (o) criados.push([o, p]); else falhas.push(p); });
    listaHTML(); desenha(); if (criados.length) mudou();
    if (falhas.length) aviso('Não entendi: ' + falhas.join(' · ') + '. Exemplos: z=sin(sqrt(x^2+y^2)) · z=x^2-y^2 · a=2 · (1, 2, 3) · (cos(t), sin(t), t/6) · (u, v, u*v)');
    return !falhas.length;
  }
  const entIn = root.querySelector('.wf-ent');
  const enviaEnt = () => { if (entraTexto(entIn.value)) entIn.value = ''; };
  entIn.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Enter') { ev.preventDefault(); enviaEnt(); } });
  root.querySelector('[data-ent=add]').addEventListener('click', enviaEnt);
  const CAMPOS = {
    surf: o => `<span>z =</span><input class="campo wf-f" data-k="z" value="${esc(o.z)}"><span class="wf-dom">x de <input class="campo" data-k="x0" value="${esc(o.x0)}" size="4"> a <input class="campo" data-k="x1" value="${esc(o.x1)}" size="4"> y de <input class="campo" data-k="y0" value="${esc(o.y0)}" size="4"> a <input class="campo" data-k="y1" value="${esc(o.y1)}" size="4"></span><label class="ck"><input type="checkbox" data-k="cmap" ${o.cmap ? 'checked' : ''}> cor pela altura</label>`,
    psurf: o => `<span>x(u,v)=</span><input class="campo wf-f" data-k="x" value="${esc(o.x)}"><span>y=</span><input class="campo wf-f" data-k="y" value="${esc(o.y)}"><span>z=</span><input class="campo wf-f" data-k="z" value="${esc(o.z)}"><span class="wf-dom">u de <input class="campo" data-k="u0" value="${esc(o.u0)}" size="4"> a <input class="campo" data-k="u1" value="${esc(o.u1)}" size="4"> v de <input class="campo" data-k="v0" value="${esc(o.v0)}" size="4"> a <input class="campo" data-k="v1" value="${esc(o.v1)}" size="4"></span><label class="ck"><input type="checkbox" data-k="cmap" ${o.cmap ? 'checked' : ''}> cor pela altura</label>`,
    curva: o => `<span>x(t)=</span><input class="campo wf-f" data-k="x" value="${esc(o.x)}"><span>y=</span><input class="campo wf-f" data-k="y" value="${esc(o.y)}"><span>z=</span><input class="campo wf-f" data-k="z" value="${esc(o.z)}"><span class="wf-dom">t de <input class="campo" data-k="t0" value="${esc(o.t0)}" size="4"> a <input class="campo" data-k="t1" value="${esc(o.t1)}" size="6"></span>`,
    pt: o => `<span>(</span><input class="campo" data-k="x" value="${esc(o.x)}" size="5"><span>,</span><input class="campo" data-k="y" value="${esc(o.y)}" size="5"><span>,</span><input class="campo" data-k="z" value="${esc(o.z)}" size="5"><span>)</span>`,
    slider: o => `<span class="wf-sl"><input type="range" data-k="valor" min="${o.min}" max="${o.max}" step="${o.passo}" value="${o.valor}"><b class="wf-v">${num(o.valor)}</b></span><span class="wf-dom">de <input class="campo" data-k="min" value="${o.min}" size="3"> a <input class="campo" data-k="max" value="${o.max}" size="3"> passo <input class="campo" data-k="passo" value="${o.passo}" size="3"></span><button type="button" class="btn sm${o.anim ? ' on' : ''}" data-w3="anim">${o.anim ? '⏸' : '▶'}</button>`
  };
  function listaHTML() {
    lista.innerHTML = E.objs.map(o => `<div class="wf-it" data-id="${o.id}"><div class="wf-l1"><input type="checkbox" data-k="vis" ${o.vis ? 'checked' : ''}><input type="color" data-k="cor" value="${o.cor}"><input class="campo wf-nome" data-k="nome" value="${esc(o.nome)}" size="5"><span class="wf-tp muted">${esc(TIPOS[o.tipo].rot)}</span><button type="button" class="btn sm" data-w3="del">✕</button></div><div class="wf-l2">${CAMPOS[o.tipo](o)}</div><div class="wf-erro"></div></div>`).join('') || '<div class="muted" style="padding:10px">Nada ainda.</div>';
  }
  root.addEventListener('click', ev => {
    const b = ev.target.closest('[data-w3]'); if (!b) return; const a = b.dataset.w3, it = b.closest('.wf-it'), o = it && E.objs.find(x => x.id === it.dataset.id);
    if (a === 'mais') { const m = document.createElement('div'); m.className = 'ctxmenu'; m.style.zIndex = 95; m.innerHTML = Object.entries(TIPOS).map(([k, t]) => `<button type="button" class="cm-i" data-k="${k}">${esc(t.rot)}</button>`).join(''); document.body.appendChild(m); const r = b.getBoundingClientRect(); m.style.left = Math.min(r.left, innerWidth - 300) + 'px'; m.style.top = (r.bottom + 4) + 'px'; const fim = () => { m.remove(); document.removeEventListener('pointerdown', fora, true); }, fora = e => { if (!m.contains(e.target)) fim(); }; document.addEventListener('pointerdown', fora, true); m.addEventListener('click', e => { const k = e.target.closest('[data-k]'); if (!k) return; fim(); novo(k.dataset.k); listaHTML(); desenha(); mudou(); }); }
    else if (a === 'novo') { if (b.dataset.conf !== '1') { b.dataset.conf = '1'; b.textContent = 'Apagar tudo?'; setTimeout(() => { b.dataset.conf = ''; b.textContent = 'Novo'; }, 3000); return; } b.dataset.conf = ''; b.textContent = 'Novo'; inicial(); listaHTML(); desenha(); mudou(); }
    else if (a === 'del' && o) { E.objs = E.objs.filter(x => x !== o); listaHTML(); desenha(); mudou(); }
    else if (a === 'anim' && o) { o.anim = !o.anim; listaHTML(); animaLoop(); mudou(); }
    else if (a === 'vista') { E.cam = { az: -60, el: 30, zoom: 1 }; sincCam(); desenha(); mudou(); }
    else if (a === 'insere') { const c = pgf(); if (c) T.desenho.ponte.insere(c, ['pgfplots']); }
    else if (a === 'tikz') { const c = pgf(); if (c) T.desenho.ponte.paraTikz(c, ['pgfplots']); }
    else if (a === 'py') { const c = python(); if (c) T.desenho.ponte.paraMpl(c); }
    else if (a === 'pg') T.desenho.ponte.geraPara('w3d', 'pygame', JSON.parse(exporta()));
  });
  lista.addEventListener('input', ev => {
    const el = ev.target, it = el.closest('.wf-it'), o = it && E.objs.find(x => x.id === it.dataset.id), k = el.dataset.k; if (!o || !k) return;
    if (el.type === 'checkbox') o[k] = el.checked; else if (el.type === 'range') { o[k] = +el.value; const v = it.querySelector('.wf-v'); if (v) v.textContent = num(o.valor); } else if (k === 'nome') { cacheFn.clear(); o.nome = el.value.trim() || o.nome; } else o[k] = el.value;
    if (['min', 'max', 'passo'].includes(k)) { o[k] = +el.value || 0; const r = it.querySelector('input[type=range]'); if (r) { r.min = o.min; r.max = o.max; r.step = o.passo; } }
    desenha(); mudou();
  });
  root.querySelector('.wf-ferr').addEventListener('input', ev => {
    const k = ev.target.dataset.w3K, c = ev.target.dataset.w3C;
    if (k) E[k] = ev.target.checked; if (c) E.cam[c] = +ev.target.value; desenha(); mudou();
  });
  const sincCam = () => { const e = root.querySelector('[data-w3-c=el]'), a = root.querySelector('[data-w3-c=az]'); if (e) e.value = E.cam.el; if (a) a.value = Math.round(((E.cam.az + 180) % 360 + 360) % 360 - 180); };
  canvas.addEventListener('pointerdown', ev => { canvas.setPointerCapture(ev.pointerId); arr = { x: ev.clientX, y: ev.clientY, az: E.cam.az, el: E.cam.el }; });
  canvas.addEventListener('pointermove', ev => { if (!arr) return; E.cam.az = arr.az - (ev.clientX - arr.x) * 0.5; E.cam.el = Math.max(-89, Math.min(89, arr.el + (ev.clientY - arr.y) * 0.4)); sincCam(); desenha(); });
  canvas.addEventListener('pointerup', () => { if (arr) mudou(); arr = null; });
  canvas.addEventListener('wheel', ev => { ev.preventDefault(); E.cam.zoom = Math.max(0.3, Math.min(4, E.cam.zoom * (ev.deltaY < 0 ? 1.1 : 1 / 1.1))); desenha(); }, { passive: false });
  canvas.addEventListener('dblclick', () => { E.cam = { az: -60, el: 30, zoom: 1 }; sincCam(); desenha(); });
  (function () { const lat = root.querySelector('.wf-lat'), dv = root.querySelector('.wf-div'); let larg = +(localStorage.getItem('wtex_wf_lat') || 360); lat.style.width = larg + 'px'; dv.addEventListener('pointerdown', ev => { ev.preventDefault(); dv.setPointerCapture(ev.pointerId); const x0 = ev.clientX, v0 = larg; dv.classList.add('on'); const mv = e => { larg = Math.max(240, Math.min(720, v0 + e.clientX - x0)); lat.style.width = larg + 'px'; desenha(); }; const up = () => { dv.classList.remove('on'); dv.removeEventListener('pointermove', mv); dv.removeEventListener('pointerup', up); try { localStorage.setItem('wtex_wf_lat', larg); } catch (e) { /* sem armazenamento */ } }; dv.addEventListener('pointermove', mv); dv.addEventListener('pointerup', up); }); })();
  function animaLoop() {
    clearInterval(anim); if (!E.objs.some(o => o.tipo === 'slider' && o.anim)) return;
    anim = setInterval(() => { if (!root.offsetParent) return; E.objs.forEach(o => { if (o.tipo === 'slider' && o.anim) { o.dir = o.dir || 1; let v = +o.valor + o.dir * Math.max(+o.passo || 0.05, (o.max - o.min) / 100); if (v >= o.max) { v = o.max; o.dir = -1; } if (v <= o.min) { v = o.min; o.dir = 1; } o.valor = Math.round(v * 1000) / 1000; const r = lista.querySelector(`.wf-it[data-id="${o.id}"] input[type=range]`); if (r) r.value = o.valor; const b = lista.querySelector(`.wf-it[data-id="${o.id}"] .wf-v`); if (b) b.textContent = num(o.valor); } }); desenha(); }, 60);
  }

  /* ---------------------------------------------------------------- exportações */
  const rgbPgf = h => `{rgb,255:red,${parseInt(h.slice(1, 3), 16)};green,${parseInt(h.slice(3, 5), 16)};blue,${parseInt(h.slice(5, 7), 16)}}`;
  function pgf() {
    const S = sl(), L = ['\\begin{tikzpicture}', `  \\begin{axis}[view={${num(((E.cam.az + 180) % 360 + 360) % 360 - 180 + 0)}}{${num(E.cam.el)}}, xlabel=$x$, ylabel=$y$, zlabel=$z$, colormap/viridis, width=11cm]`];
    void S;
    E.objs.filter(o => o.vis && o.tipo !== 'slider' && !o.erro).forEach(o => {
      const sb = e => W.substitui(e, S), nume = e => num(nv(e, S));
      if (o.tipo === 'surf') L.push(`    \\addplot3[surf, ${o.cmap ? '' : 'color=' + rgbPgf(o.cor) + ', '}domain=${nume(o.x0)}:${nume(o.x1)}, y domain=${nume(o.y0)}:${nume(o.y1)}, samples=30, z buffer=sort]{${W.paraPgf(sb(o.z), { x: 'x', y: 'y' })}};`);
      else if (o.tipo === 'psurf') L.push(`    \\addplot3[surf, ${o.cmap ? '' : 'color=' + rgbPgf(o.cor) + ', '}domain=${nume(o.u0)}:${nume(o.u1)}, y domain=${nume(o.v0)}:${nume(o.v1)}, samples=30, z buffer=sort]({${W.paraPgf(sb(o.x), { u: 'x', v: 'y' })}}, {${W.paraPgf(sb(o.y), { u: 'x', v: 'y' })}}, {${W.paraPgf(sb(o.z), { u: 'x', v: 'y' })}});`);
      else if (o.tipo === 'curva') L.push(`    \\addplot3[domain=${nume(o.t0)}:${nume(o.t1)}, samples=200, samples y=0, thick, color=${rgbPgf(o.cor)}]({${W.paraPgf(sb(o.x), { t: 'x' })}}, {${W.paraPgf(sb(o.y), { t: 'x' })}}, {${W.paraPgf(sb(o.z), { t: 'x' })}});`);
      else if (o.tipo === 'pt') L.push(`    \\addplot3[only marks, mark=*, color=${rgbPgf(o.cor)}] coordinates {(${nume(o.x)},${nume(o.y)},${nume(o.z)})};`);
    });
    L.push('  \\end{axis}', '\\end{tikzpicture}');
    return L.join('\n');
  }
  function python() {
    const S = sl(), L = ['from mpl_toolkits.mplot3d import Axes3D  # noqa: F401', '', 'fig = plt.figure(figsize=(6, 4.8))', "ax = fig.add_subplot(111, projection='3d')"], py = e => W.paraPy(W.substitui(e, S)), nume = e => num(nv(e, S));
    E.objs.filter(o => o.vis && o.tipo !== 'slider' && !o.erro).forEach(o => {
      if (o.tipo === 'surf') L.push(`x = np.linspace(${nume(o.x0)}, ${nume(o.x1)}, 60); y = np.linspace(${nume(o.y0)}, ${nume(o.y1)}, 60)`, 'x, y = np.meshgrid(x, y)', `z = ${py(o.z)} + 0*x`, `ax.plot_surface(x, y, z, ${o.cmap ? "cmap='viridis'" : `color='${o.cor}'`}, edgecolor='k', linewidth=0.2, alpha=0.95)`);
      else if (o.tipo === 'psurf') L.push(`u = np.linspace(${nume(o.u0)}, ${nume(o.u1)}, 60); v = np.linspace(${nume(o.v0)}, ${nume(o.v1)}, 60)`, 'u, v = np.meshgrid(u, v)', `X = ${py(o.x)} + 0*u; Y = ${py(o.y)} + 0*u; Z = ${py(o.z)} + 0*u`, `ax.plot_surface(X, Y, Z, ${o.cmap ? "cmap='viridis'" : `color='${o.cor}'`}, edgecolor='k', linewidth=0.2, alpha=0.95)`);
      else if (o.tipo === 'curva') L.push(`t = np.linspace(${nume(o.t0)}, ${nume(o.t1)}, 600)`, `ax.plot(${py(o.x)} + 0*t, ${py(o.y)} + 0*t, ${py(o.z)} + 0*t, color='${o.cor}', lw=2)`);
      else if (o.tipo === 'pt') L.push(`ax.scatter([${nume(o.x)}], [${nume(o.y)}], [${nume(o.z)}], color='${o.cor}', s=30)`);
    });
    L.push(`ax.view_init(elev=${num(E.cam.el)}, azim=${num(E.cam.az)})`, "ax.set_xlabel('x'); ax.set_ylabel('y'); ax.set_zlabel('z')"); return L.join('\n') + '\n';
  }
  function exporta() { return JSON.stringify({ v: 1, cam: E.cam, caixa: E.caixa, malha: E.malha, real: E.real, objs: E.objs.map(o => { const c = Object.assign({}, o); delete c.erro; return c; }) }); }
  function importa(s) {
    let d = null; try { d = JSON.parse(s); } catch (e) { /* vazio */ }
    if (d && Array.isArray(d.objs)) E = { objs: d.objs, cam: d.cam || { az: -60, el: 30, zoom: 1 }, caixa: d.caixa !== false, malha: d.malha !== false, real: d.real !== false }; else inicial();
    cacheFn.clear(); root.querySelector('[data-w3-k=caixa]').checked = E.caixa; root.querySelector('[data-w3-k=malha]').checked = E.malha; root.querySelector('[data-w3-k=real]').checked = E.real !== false; sincCam(); listaHTML(); animaLoop(); desenha();
  }
  const mostra = () => { if (!E) inicial(); listaHTML(); sincCam(); setTimeout(desenha, 20); animaLoop(); };
  inicial(); listaHTML();
  new ResizeObserver(() => { if (canvas.clientWidth) desenha(); }).observe(root.querySelector('.wf-tela'));
  T.w3d = { mostra, exporta, importa, aoMudar: cb => { aoMudarCb = cb; }, pgf, python, estado: () => E };
})(window.WTeX);
