/* WTeX — Wgeometry, modo "🧪 Simulação" (.wsim): física e matemática dinâmicas.
   Um modelo declarativo (parâmetros, estado, equações, formas visuais) roda aqui no navegador com Runge-Kutta 4 e pode ser exportado
   para um programa pygame (janela interativa) ou para matplotlib animado (GIF/MP4) pelo servidor (wgeo_py). Tipos: edo, mapa, vida, campo. */
(function (T) {
  'use strict';
  const root = document.querySelector('#p-desenho [data-p=sim]'); if (!root || !T.wg) return;
  const W = T.wg, esc = T.esc, num = W.num;
  let M = null, C = null, R = null, aoMudarCb = null, timer = 0, arr = null, modelosCache = null;
  let cenaC, serC, lista;

  /* ---------------------------------------------------------------- compilação do modelo */
  const logico = s => String(s).replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\b/g, '!');
  function compila(m) {
    const pn = (m.params || []).map(p => p.nome), sn = (m.estado || []).map(e => e.nome), vn = Object.keys(m.vars || {});
    const base = [...pn, ...sn, 't', 'n'], todos = [...base, ...vn];
    const c = { pn, sn, vn, base, todos, erro: '' };
    const comp = (e, vars, rot) => { const f = W.compila(logico(e), vars); if (!f) throw new Error('expressão inválida em ' + rot + ': ' + e); return f; };
    try {
      c.vars = vn.map((k, i) => comp(m.vars[k], [...base, ...vn.slice(0, i)], k));
      c.eq = {}; Object.keys(m.eqs || {}).forEach(k => { c.eq[k] = comp(m.eqs[k], todos, 'd' + k); });
      c.ini = (m.estado || []).map(e => comp(e.ini, [...pn, 't'], e.nome + '(0)'));
      c.parar = m.parar_se ? comp(m.parar_se, todos, 'parar_se') : null;
      c.des = (m.desenhos || []).map((d, i) => { const o = { d }; ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'raio', 'dx', 'dy'].forEach(k => { if (d[k] !== undefined) o[k] = comp(d[k], todos, 'desenho ' + (i + 1) + '.' + k); }); return o; });
      c.ser = (m.series || []).map(s => comp(s.expr, todos, s.rot || 'série'));
      c.info = (m.info || []).map(s => ({ rot: s.rot, f: comp(s.expr, todos, s.rot || 'info') }));
      if (m.tipo === 'campo') c.campo = comp(m.expr, [...pn, 'x', 'y', 't'], 'expr');
    } catch (e) { c.erro = e.message; }
    return c;
  }
  const pvals = () => M.params.map(p => +p.valor);
  function valores(y, t, n) {
    const v = [...pvals(), ...y, t, n];
    C.vars.forEach(f => { let x; try { x = f(...v); } catch (e) { x = NaN; } v.push(x); });
    return v;
  }
  const deriv = (y, t, n) => { const v = valores(y, t, n); return C.sn.map(s => (C.eq[s] ? (() => { try { return C.eq[s](...v); } catch (e) { return NaN; } })() : 0)); };
  function reinicia() {
    R = { y: [], t: 0, n: 0, hist: [], rastros: new Map(), acum: 0, pausa: R ? R.pausa : false, vel: R ? R.vel : 1, grade: null, t0: 0 };
    if (!M || !C || C.erro) return;
    if (M.tipo === 'edo' || M.tipo === 'mapa') { const pv = pvals(); R.y = C.ini.map(f => { try { return +f(...pv, 0); } catch (e) { return 0; } }); R.hist = (M.series || []).map(() => []); }
    else if (M.tipo === 'vida') {
      const g = M.grade || {}, n = +g.n || 48; R.n = n; R.m = new Uint8Array(n * n); R.dens = +g.densidade || 0.3;
      const reg = String(g.regra || 'B3/S23').toUpperCase().replace(/\s/g, ''), [b, s] = reg.split('/'); R.nasce = [...b.replace('B', '')].map(Number); R.vive = [...(s || '').replace('S', '')].map(Number);
      if (g.inicial === 'planador') [[1, 2], [2, 3], [3, 1], [3, 2], [3, 3]].forEach(([i, j]) => { R.m[(i + 2) * n + j + 2] = 1; }); else if (g.inicial !== 'vazio') { let sd = 7; for (let i = 0; i < n * n; i++) { sd = (sd * 16807) % 2147483647; R.m[i] = (sd / 2147483647) < R.dens ? 1 : 0; } }
    }
  }
  function passo() {
    if (!R) return;
    if (M.tipo === 'vida') {
      const n = R.n, m = R.m, o = new Uint8Array(n * n);
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { let v = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) v += m[((i + a + n) % n) * n + (j + b + n) % n]; o[i * n + j] = m[i * n + j] ? (R.vive.includes(v) ? 1 : 0) : (R.nasce.includes(v) ? 1 : 0); }
      R.m = o; R.n_ger = (R.n_ger || 0) + 1; return;
    }
    if (!R.y.length) return;
    if (C.parar) { try { if (C.parar(...valores(R.y, R.t, R.n))) return; } catch (e) { /* ignora */ } }
    if (M.tipo === 'mapa') { const v = valores(R.y, R.t, R.n); R.y = C.sn.map((s, i) => { try { return C.eq[s] ? C.eq[s](...v) : R.y[i]; } catch (e) { return NaN; } }); R.t += 1; R.n += 1; return; }
    const h = +M.dt || 0.01, y = R.y, t = R.t, n = R.n, add = (a, b, k) => a.map((x, i) => x + k * b[i]);
    const k1 = deriv(y, t, n), k2 = deriv(add(y, k1, h / 2), t + h / 2, n), k3 = deriv(add(y, k2, h / 2), t + h / 2, n), k4 = deriv(add(y, k3, h), t + h, n);
    R.y = y.map((x, i) => x + h / 6 * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i])); R.t += h; R.n += 1;
  }

  /* ---------------------------------------------------------------- desenho */
  function mapeia(w, h) {
    const v = M.vista || { xmin: -1, xmax: 1, ymin: -1, ymax: 1, igual: true };
    const sx = w / (v.xmax - v.xmin), sy = h / (v.ymax - v.ymin);
    if (v.igual !== false) { const s = Math.min(sx, sy), ox = w / 2 - s * (v.xmin + v.xmax) / 2, oy = h / 2 + s * (v.ymin + v.ymax) / 2; return { fx: x => ox + s * x, fy: y => oy - s * y, sx: s, sy: s }; }
    return { fx: x => -sx * v.xmin + sx * x, fy: y => h + sy * v.ymin - sy * y, sx, sy };
  }
  function ajusta(cv) { const d = window.devicePixelRatio || 1, r = cv.getBoundingClientRect(), w = Math.max(40, Math.round(r.width)), h = Math.max(40, Math.round(r.height)); if (cv.width !== w * d || cv.height !== h * d) { cv.width = w * d; cv.height = h * d; } const x = cv.getContext('2d'); x.setTransform(d, 0, 0, d, 0, 0); return [x, w, h]; }
  function desenha() {
    if (!cenaC || !M) return; const [ctx, w, h] = ajusta(cenaC);
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    if (C.erro) { ctx.fillStyle = '#c62828'; ctx.font = '14px sans-serif'; ctx.fillText(C.erro, 14, 28); atualizaInfo(); return; }
    try {
      if (M.tipo === 'vida' || M.tipo === 'campo') desenhaSeries();          // sem gráfico no tempo: esconde o do modelo anterior
      if (M.tipo === 'vida') return desenhaVida(ctx, w, h);
      if (M.tipo === 'campo') return desenhaCampo(ctx, w, h);
      const { fx, fy, sx } = mapeia(w, h), v = valores(R.y, R.t, R.n);
      ctx.strokeStyle = '#0002'; ctx.lineWidth = 1; if (M.eixos) { ctx.beginPath(); ctx.moveTo(0, fy(0)); ctx.lineTo(w, fy(0)); ctx.moveTo(fx(0), 0); ctx.lineTo(fx(0), h); ctx.stroke(); }
      C.des.forEach((o, i) => {
        const d = o.d, cor = d.cor || '#c62828', g = k => (o[k] ? o[k](...v) : 0); ctx.strokeStyle = ctx.fillStyle = cor;
        if (d.t === 'linha') { ctx.lineWidth = d.esp || 2; ctx.beginPath(); ctx.moveTo(fx(g('x1')), fy(g('y1'))); ctx.lineTo(fx(g('x2')), fy(g('y2'))); ctx.stroke(); }
        else if (d.t === 'ponto') {
          const px_ = fx(g('x')), py_ = fy(g('y')), nR = +d.rastro || 0;
          if (nR) { let r = R.rastros.get(i); if (!r) R.rastros.set(i, r = []); if (!R.pausa) { r.push([px_, py_]); if (r.length > nR) r.shift(); } ctx.globalAlpha = 0.4; ctx.lineWidth = 2; ctx.beginPath(); r.forEach((p, k) => (k ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.stroke(); ctx.globalAlpha = 1; }
          ctx.beginPath(); ctx.arc(px_, py_, d.r || 8, 0, 7); ctx.fill();
        } else if (d.t === 'circulo') { ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(fx(g('x')), fy(g('y')), Math.abs(g('raio')) * sx, Math.abs(g('raio')) * sx, 0, 0, 7); d.preenche ? ctx.fill() : ctx.stroke(); }
        else if (d.t === 'vetor') { const e = +d.escala || 1, a = [fx(g('x')), fy(g('y'))], b = [fx(g('x') + g('dx') * e), fy(g('y') + g('dy') * e)]; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke(); const an = Math.atan2(b[1] - a[1], b[0] - a[0]); ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] + 12 * Math.cos(an + 2.6), b[1] + 12 * Math.sin(an + 2.6)); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] + 12 * Math.cos(an - 2.6), b[1] + 12 * Math.sin(an - 2.6)); ctx.stroke(); }
      });
      if (!R.pausa && (M.series || []).length) C.ser.forEach((f, k) => { let x; try { x = f(...v); } catch (e) { x = NaN; } const H = R.hist[k]; H.push([R.t, x]); if (H.length > 900) H.shift(); });
      desenhaSeries(); atualizaInfo(v);
    } catch (e) { ctx.fillStyle = '#c62828'; ctx.fillText('Erro: ' + e.message, 14, 28); }
  }
  function desenhaSeries() {
    if (!serC) return; const tem = (M.series || []).length && (M.tipo === 'edo' || M.tipo === 'mapa'); serC.parentNode.style.display = tem ? '' : 'none'; if (!tem) return;
    const [ctx, w, h] = ajusta(serC); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    const todos = R.hist.flat().map(p => p[1]).filter(isFinite); if (!todos.length) return;
    let lo = Math.min(...todos), hi = Math.max(...todos); if (hi - lo < 1e-9) { hi += 1; lo -= 1; } const pd = (hi - lo) * 0.1; lo -= pd; hi += pd;
    const t0 = Math.min(...R.hist.filter(a => a.length).map(a => a[0][0])), t1 = Math.max(...R.hist.filter(a => a.length).map(a => a[a.length - 1][0])), T1 = t1 - t0 < 1e-9 ? t0 + 1 : t1;
    const X = t => 10 + (t - t0) / (T1 - t0) * (w - 20), Y = v => h - 14 - (v - lo) / (hi - lo) * (h - 34);
    if (lo < 0 && hi > 0) { ctx.strokeStyle = '#0002'; ctx.beginPath(); ctx.moveTo(10, Y(0)); ctx.lineTo(w - 10, Y(0)); ctx.stroke(); }
    ctx.font = '12px sans-serif';
    R.hist.forEach((H, k) => { const s = M.series[k]; ctx.strokeStyle = ctx.fillStyle = s.cor || '#1565c0'; ctx.lineWidth = 2; ctx.beginPath(); let pen = false; H.forEach(p => { if (!isFinite(p[1])) { pen = false; return; } if (pen) ctx.lineTo(X(p[0]), Y(p[1])); else ctx.moveTo(X(p[0]), Y(p[1])); pen = true; }); ctx.stroke(); ctx.fillText(s.rot || '', 14 + 100 * k, 14); });
  }
  function desenhaVida(ctx, w, h) {
    const n = R.n, lado = Math.floor(Math.min(w, h) / n), ox = (w - lado * n) / 2, oy = (h - lado * n) / 2; R.cel = { ox, oy, lado };
    ctx.fillStyle = '#1e5aa0'; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (R.m[i * n + j]) ctx.fillRect(ox + j * lado, oy + i * lado, lado - 1, lado - 1);
    ctx.strokeStyle = '#0003'; ctx.strokeRect(ox, oy, lado * n, lado * n); atualizaInfo(null, 'geração ' + (R.n_ger || 0));
  }
  function desenhaCampo(ctx, w, h) {
    const nx = 200, ny = Math.max(20, Math.round(200 * h / w)), v = M.vista || { xmin: -4, xmax: 4, ymin: -3, ymax: 3 }, a = Math.max(1e-9, +M.amp || 2), pv = pvals();
    const im = ctx.createImageData(nx, ny);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = v.xmin + (v.xmax - v.xmin) * i / (nx - 1), y = v.ymax - (v.ymax - v.ymin) * j / (ny - 1); let z; try { z = C.campo(...pv, x, y, R.t0); } catch (e) { z = 0; }
      const q = Math.max(-1, Math.min(1, z / a)), o = (j * nx + i) * 4; im.data[o] = q > 0 ? 255 : 255 + q * 200; im.data[o + 1] = 255 - Math.abs(q) * 200; im.data[o + 2] = q < 0 ? 255 : 255 - q * 200; im.data[o + 3] = 255;
    }
    const tmp = document.createElement('canvas'); tmp.width = nx; tmp.height = ny; tmp.getContext('2d').putImageData(im, 0, 0); ctx.imageSmoothingEnabled = true; ctx.drawImage(tmp, 0, 0, w, h);
  }
  function atualizaInfo(v, extra) {
    const el = root.querySelector('.ws-info'); if (!el) return;
    el.innerHTML = (v && C.info ? C.info.map(i => { let x; try { x = i.f(...v); } catch (e) { x = NaN; } return `<div>${esc(i.rot)} = <b>${isFinite(x) ? (+x).toPrecision(4) : '—'}</b></div>`; }).join('') : '') + (extra ? `<div class="muted">${esc(extra)}</div>` : '');
  }
  function quadro() {
    if (!M || !root.offsetParent) return;
    if (C && !C.erro && R && !R.pausa) {
      if (M.tipo === 'edo') { const n = (+M.passos_por_quadro || 4) * R.vel; for (let i = 0; i < n; i++) passo(); }
      else if (M.tipo === 'mapa') { R.acum += 0.2 * R.vel; while (R.acum >= 1) { passo(); R.acum -= 1; } }
      else if (M.tipo === 'vida') { R.acum += 0.25 * R.vel; while (R.acum >= 1) { passo(); R.acum -= 1; } }
      else if (M.tipo === 'campo') R.t0 += 0.03 * R.vel;
    }
    desenha();
  }

  /* ---------------------------------------------------------------- interface */
  root.innerHTML = `
    <div class="wf-lat"><div class="wf-barra"><button type="button" class="btn sm primary" data-ws="modelos">📋 Modelos…</button><button type="button" class="btn sm" data-ws="json" title="Ver e editar o modelo como JSON">{ } Modelo (JSON)</button></div>
      <div class="wf-lista"><div class="ws-cab"></div><div class="ws-params"></div><div class="ws-info"></div><div class="ws-json" hidden><textarea class="ws-ta" spellcheck="false" rows="14"></textarea><div class="de-acoes"><button type="button" class="btn sm primary" data-ws="aplica">Aplicar</button></div><div class="muted small">Campos: params, estado, eqs (derivadas), vars, desenhos, series, info, vista, dt. Expressões como no GeoGebra: x^2, sin(t), 2*x…</div></div></div></div>
    <div class="wf-div" title="Arraste para ajustar a largura"></div>
    <div class="wf-meio"><div class="wf-ferr"><button type="button" class="btn sm" data-ws="play" title="Pausar/continuar (ESPAÇO)">⏸</button><button type="button" class="btn sm" data-ws="reset" title="Reiniciar">↺</button><button type="button" class="btn sm" data-ws="passo" title="Um passo">⏭</button>
      <label class="ck">velocidade <select class="campo ws-vel"><option value="1">×1</option><option value="2">×2</option><option value="4">×4</option><option value="8">×8</option></select></label><span class="grow"></span>
      <button type="button" class="btn sm" data-ws="mpl" title="Gera o código matplotlib (animação GIF/MP4)">→ matplotlib</button></div>
      <div class="wf-tela ws-tela"><canvas class="ws-cena"></canvas></div><div class="ws-ser"><canvas class="ws-grafico"></canvas></div></div>`;
  cenaC = root.querySelector('.ws-cena'); serC = root.querySelector('.ws-grafico');
  const $ = s => root.querySelector(s), mudou = () => { if (aoMudarCb) aoMudarCb(); };
  const aviso = t => T.aviso(t, 4000);

  function montaPainel() {
    if (!M) return;
    $('.ws-cab').innerHTML = `<div class="ws-tit"><b>${esc(M.nome || 'Simulação')}</b></div><div class="muted small">${esc(M.descricao || M.desc || '')}</div>`;
    $('.ws-params').innerHTML = (M.params || []).map((p, i) => `<div class="ws-p"><label>${esc(p.rot || p.nome)} = <b class="ws-v" data-i="${i}">${num(p.valor)}</b></label><input type="range" data-i="${i}" min="${p.min}" max="${p.max}" step="${p.passo || 0.01}" value="${p.valor}"></div>`).join('') || '<div class="muted small">Este modelo não tem parâmetros.</div>';
    $('.ws-ta').value = JSON.stringify(M, null, 1);
    root.querySelector('[data-ws=play]').textContent = R && R.pausa ? '▶' : '⏸';
  }
  function carrega(m, reinicia_ = true) {
    M = m; M.params = M.params || []; C = compila(M); if (reinicia_) { R = null; reinicia(); } montaPainel(); desenha();
  }
  root.addEventListener('input', ev => {
    const r = ev.target.closest('input[type=range][data-i]'); if (r && M) { const p = M.params[+r.dataset.i]; p.valor = +r.value; root.querySelector(`.ws-v[data-i="${r.dataset.i}"]`).textContent = num(p.valor); if (M.tipo === 'campo' || M.tipo === 'vida') { /* parâmetros agem ao vivo */ } mudou(); }
    if (ev.target.classList.contains('ws-vel') && R) R.vel = +ev.target.value;
  });
  root.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-ws]'); if (!b) return; const a = b.dataset.ws;
    if (a === 'modelos') abreModelos();
    else if (a === 'json') { const j = $('.ws-json'); j.hidden = !j.hidden; }
    else if (a === 'aplica') { try { carrega(JSON.parse($('.ws-ta').value)); mudou(); if (C.erro) aviso(C.erro); } catch (e) { aviso('JSON inválido: ' + e.message); } }
    else if (a === 'play' && R) { R.pausa = !R.pausa; b.textContent = R.pausa ? '▶' : '⏸'; }
    else if (a === 'reset') { reinicia(); desenha(); }
    else if (a === 'passo') { passo(); desenha(); }
    else if (a === 'pygame' && T.wsimPygame) { if (!M) return; if (C && C.erro) return aviso(C.erro); T.wsimPygame.doModelo(); }
    else if (a === 'pygame' || a === 'mpl') { if (!M) return; if (C && C.erro) return aviso(C.erro); T.desenho.ponte.geraPara('wsim', a === 'mpl' ? 'mpl' : 'pygame', JSON.parse(exporta()), M.nome); }
  });
  cenaC.addEventListener('pointerdown', ev => {
    if (!M || M.tipo !== 'vida' || !R.cel) return; const r = cenaC.getBoundingClientRect(), { ox, oy, lado } = R.cel, j = Math.floor((ev.clientX - r.left - ox) / lado), i = Math.floor((ev.clientY - r.top - oy) / lado);
    if (i >= 0 && j >= 0 && i < R.n && j < R.n) { R.m[i * R.n + j] ^= 1; desenha(); }
  });
  root.addEventListener('keydown', ev => { if (window.TexAtalhos && window.TexAtalhos.casa(ev, 'sim_pausa') && !ev.target.closest('input,textarea,select') && R) { ev.preventDefault(); R.pausa = !R.pausa; root.querySelector('[data-ws=play]').textContent = R.pausa ? '▶' : '⏸'; } });
  root.tabIndex = 0;
  (function () { const lat = root.querySelector('.wf-lat'), dv = root.querySelector('.wf-div'); let larg = +(localStorage.getItem('wtex_wf_lat') || 340); lat.style.width = larg + 'px'; dv.addEventListener('pointerdown', ev => { ev.preventDefault(); dv.setPointerCapture(ev.pointerId); const x0 = ev.clientX, v0 = larg; dv.classList.add('on'); const mv = e => { larg = Math.max(240, Math.min(640, v0 + e.clientX - x0)); lat.style.width = larg + 'px'; }; const up = () => { dv.classList.remove('on'); dv.removeEventListener('pointermove', mv); dv.removeEventListener('pointerup', up); try { localStorage.setItem('wtex_wf_lat', larg); } catch (e) { /* sem armazenamento */ } }; dv.addEventListener('pointermove', mv); dv.addEventListener('pointerup', up); }); })();

  async function modelos() { if (!modelosCache) modelosCache = await (await fetch('/api/wg/modelos')).json(); return modelosCache; }
  async function abreModelos() {
    const ms = await modelos();
    // os modelos com grupo do catálogo pygame (educação matemática) aparecem aqui também e abrem na vista 🎮
    const jogos = (await fetch('/api/wg/pg/modelos').then(r => r.json()).catch(() => [])).filter(m => m.grupo);
    const arquivo = { accept: '.wsim,.json,.py', valida: (t, ext) => { if (ext === 'py') return ''; try { return JSON.parse(t).tipo ? '' : 'Este arquivo não é uma simulação do WTeX.'; } catch (e) { return 'O arquivo não é um JSON válido.'; } },
      usar: async u => { if (T.grafico && !(await T.grafico.antes('wsim'))) return; if (u.ext === 'py') { if (T.wsimPygame) T.wsimPygame.abreCodigo(u.conteudo); return; } carrega(JSON.parse(u.conteudo)); mudou(); } };
    T.galeria({ chave: 'simulacao', arquivo, titulo: 'Modelos de simulação', sub: 'educação matemática, física, caos, ondas e autômatos', itens: jogos.map(m => ({ id: 'pg:' + m.id, nome: m.nome, grupo: m.grupo, icone: m.icone, desc: m.desc })).concat(ms.map(m => ({ id: m.id, nome: m.nome, grupo: m.grupo, icone: m.icone, desc: m.desc }))), aoEscolher: it => {
      if (it.id.startsWith('pg:')) { if (T.wsimPygame) T.wsimPygame.abreCodigo(jogos.find(m => 'pg:' + m.id === it.id).codigo); return; }
      const escolhe = () => { carrega(JSON.parse(JSON.stringify(ms.find(m => m.id === it.id)))); mudou(); };
      if (T.grafico) T.grafico.antes('wsim').then(ok => { if (ok) escolhe(); }); else escolhe(); } });
  }
  function exporta() { return JSON.stringify(M || {}); }
  function importa(s) {
    let d = null; try { d = JSON.parse(s); } catch (e) { /* vazio */ }
    if (d && d.tipo) carrega(d); else modelos().then(ms => carrega(JSON.parse(JSON.stringify(ms[0]))));
  }
  const mostra = async () => { if (!M) { const ms = await modelos(); carrega(JSON.parse(JSON.stringify(ms[0]))); } else { montaPainel(); } clearInterval(timer); timer = setInterval(quadro, 16); setTimeout(desenha, 30); };
  new ResizeObserver(() => { if (cenaC.clientWidth) desenha(); }).observe(root.querySelector('.ws-tela'));
  T.wsim = { abreModelos, mostra, exporta, importa, aoMudar: cb => { aoMudarCb = cb; }, estado: () => ({ M, C, R }), carrega, mudou };
})(window.WTeX);
