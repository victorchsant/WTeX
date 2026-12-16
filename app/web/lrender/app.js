/* LRender — editor (linha do tempo, inspetor, narração, abas Código e Pastas, diálogo de render). */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const enc = encodeURIComponent;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const E = { nome: null, proj: null, sel: null, t: 0, tocando: false, zoom: 90, cena: null, hist: [], fut: [], audios: new Map(), picos: {}, vozes: null,
    pastas: { fechadas: new Set(['manim']), sel: null }, cod: 'project' };
  window.E = E;
  setTimeout(() => { window.LRapp = { setT, tlRender, montarCena, selecionar, inserir, refazerTudo, camadaMover, camadasLista, snap, agendarSalvar, aviso, inspetor, listaNarracoes, pastasRender, parar, api, urlP, fmt, aplicaTransf, redesenharSelecao: () => { marcarSel(); tlRender(); inspetor(); camadasLista(); } }; }, 0);

  /* ================= utilidades ================= */
  let avTimer = null;
  function aviso(msg, erro) {
    const a = $('#aviso'); a.textContent = msg; a.className = 'vis' + (erro ? ' erro' : '');
    clearTimeout(avTimer); avTimer = setTimeout(() => (a.className = ''), erro ? 5000 : 2200);
  }
  async function api(url, corpo) {
    const r = await fetch(url, corpo === undefined ? {} : { method: 'POST', body: JSON.stringify(corpo) });
    const j = await r.json();
    if (j && j.erro) throw new Error(j.erro);
    return j;
  }
  const fmt = (t) => { t = Math.max(0, t); const m = Math.floor(t / 60), s = t - m * 60; return `${m}:${s.toFixed(2).padStart(5, '0')}`; };
  const urlP = (rel) => `/lr/p/${enc(E.nome)}/${rel.split('/').map(enc).join('/')}`;
  const clipe = (id) => E.proj.clipes.find((c) => c.id === id);
  const clipeSel = () => (E.sel ? clipe(E.sel) : null);
  const ehMatematica = (c) => !['imagem', 'video', 'audio'].includes(c.tipo);
  const PALETA = ['#ffffff', '#e8f0ff', '#4aa3ff', '#3ddc97', '#ff9a3c', '#ff5d6c', '#f5d90a', '#b388ff', '#7d8aa3', '#16213a', '#0b0f1a', '#000000'];
  const trilha = (id) => E.proj.trilhas.find((t) => t.id === id);
  const compat = (tr, c) => (tr.tipo === 'audio') === (c.tipo === 'audio');

  /* ================= projeto / salvar / histórico ================= */
  let salvarTimer = null;
  function agendarSalvar() {
    $('#estado-salvo').textContent = 'salvando…';
    clearTimeout(salvarTimer);
    salvarTimer = setTimeout(async () => {
      try { await api('/api/lr/projeto/salvar', { nome: E.nome, dados: E.proj }); $('#estado-salvo').textContent = 'salvo ✓'; }
      catch (e) { $('#estado-salvo').textContent = 'erro ao salvar'; aviso(e.message, true); }
    }, 450);
  }
  const estadoProj = () => JSON.stringify({ c: E.proj.clipes, cam: E.proj.camera || null, m: E.proj.marcadores || [] });
  function voltaEstado(s) { const d = JSON.parse(s); E.proj.clipes = d.c; if (d.cam) E.proj.camera = d.cam; else delete E.proj.camera; E.proj.marcadores = d.m || []; }
  function snap() {
    E.hist.push(estadoProj());
    if (E.hist.length > 120) E.hist.shift();
    E.fut = [];
  }
  function desfazer() {
    if (!E.hist.length) return;
    E.fut.push(estadoProj());
    voltaEstado(E.hist.pop());
    refazerTudo();
  }
  function refazer() {
    if (!E.fut.length) return;
    E.hist.push(estadoProj());
    voltaEstado(E.fut.pop());
    refazerTudo();
  }
  function refazerTudo() {
    if (E.sel && !clipe(E.sel)) E.sel = null;
    montarCena(); tlRender(); inspetor(); listaNarracoes(); camadasLista(); agendarSalvar();
  }
  function normalizar(p) {
    p.trilhas = p.trilhas || [{ id: 'V2', nome: 'Matemática', tipo: 'video' }, { id: 'V1', nome: 'Mídia', tipo: 'video' }, { id: 'A1', nome: 'Narração', tipo: 'audio' }, { id: 'A2', nome: 'Música / áudio', tipo: 'audio' }];
    p.clipes = p.clipes || [];
    for (const c of p.clipes) { c.params = c.params || {}; if (c.tipo !== 'audio') { c.camada = c.camada || 0; c.fx = Object.assign({}, LR.FX_PAD, c.fx || {}); } c.escala = c.escala || 1; c.x = c.x || 0; c.y = c.y || 0; if (c.tipo === 'audio') { c.vol = c.vol == null ? 1 : c.vol; c.in = c.in || 0; } }
    p.largura = p.largura || 1920; p.altura = p.altura || 1080; p.fps = p.fps || 30; p.fundo = p.fundo || '#0b0f1a'; p.fundoTipo = p.fundoTipo || 'cor'; p.fundo2 = p.fundo2 || '#16213a'; p.fundoAngulo = p.fundoAngulo == null ? 135 : p.fundoAngulo; p.fundoAjuste = p.fundoAjuste || 'cobrir';
  }
  async function abrirProjeto(nome) {
    parar();
    E.nome = nome; E.sel = null; E.hist = []; E.fut = []; E.t = 0; E.audios.clear(); E.picos = {};
    try { localStorage.setItem('wtex_lrender_proj', nome); } catch (e) {}
    E.proj = await api('/api/lr/projeto?nome=' + enc(nome));
    normalizar(E.proj);
    montarCena(); tlRender(); inspetor(); listaNarracoes(); camadasLista(); setT(0);
    if (nome === 'Exemplo' && E.proj.clipes && E.proj.clipes.length) setT(3.2);          // o exemplo abre num quadro com conteúdo (em 0 s o palco ainda está vazio)
    $('#estado-salvo').textContent = 'carregado';
    $('#sel-proj').value = nome;
  }

  /* ================= cena / prévia ================= */
  function montarCena() {
    E.cena = new LR.Cena($('#palco'), E.proj, `/lr/p/${enc(E.nome)}/`);
    E.cena.montar();
    ajustarPalco(); marcarSel();
    E.cena.setTempo(E.t, false);
    ligarArrastoPalco();
  }
  function ajustarPalco() {
    if (!E.proj) return;
    const w = $('#previa-wrap').clientWidth - 24, h = $('#previa-wrap').clientHeight - 24;
    if (w <= 0 || h <= 0) return;
    const s = Math.min(w / E.proj.largura, h / E.proj.altura);
    E.escalaPalco = s;
    $('#palco').style.transform = `scale(${s})`;
    setTimeout(alcasRender, 0);
    const m = $('#moldura'); m.style.width = E.proj.largura * s + 'px'; m.style.height = E.proj.altura * s + 'px';
  }
  /* alças dos extremos (setas e vetores): bolinhas arrastáveis sobre o palco */
  function alcasRender() {
    const O = $('#alcas'); if (!O) return; O.innerHTML = '';
    mostraAvisoGravar();
    const c = clipeSel(); if (!c || E.tocando || !E.cena || !LR.ehVisual(c) || c.trava) return;
    alcasTransf(O, c);
    const d = LR.registro[c.tipo]; if (!d || !d.alcas) return;
    const e = E.cena.estados.get(c.id); if (!e || e.w.style.display === 'none') return;
    const mol = $('#moldura').getBoundingClientRect();
    const copiaAgora = () => Object.assign({}, c, { params: Object.assign({}, LR.parEm(c, E.t - c.ini)) });
    d.alcas(copiaAgora(), e.st).forEach((h0, indice) => {
      let h = h0;
      const pos = () => { const m = h.svg.getScreenCTM(); if (!m) return null; const pt = h.svg.createSVGPoint(); pt.x = h.ux; pt.y = h.uy; return pt.matrixTransform(m); };
      const q = pos(); if (!q) return;
      const n = document.createElement('div'); n.className = 'alca-h' + (h.inicio ? ' inicio' : ''); n.title = h.nome;
      n.style.left = q.x - mol.left + 'px'; n.style.top = q.y - mol.top + 'px'; O.appendChild(n);
      n.onpointerdown = (ev) => {
        ev.preventDefault(); ev.stopPropagation(); snap(); let moveu = false;
        const trab = copiaAgora(), inicio = Object.assign({}, trab.params); h = d.alcas(trab, e.st)[indice];          // `set` escreve na cópia; o que mudou é aplicado ao clipe
        const mv = (m2) => {
          const M = h.svg.getScreenCTM(); if (!M) return; moveu = true;
          const pt = h.svg.createSVGPoint(); pt.x = m2.clientX; pt.y = m2.clientY; const u = pt.matrixTransform(M.inverse());
          const era = Object.assign({}, trab.params); h.set(u.x, u.y);
          const novos = {}; Object.keys(trab.params).forEach((p) => { if (trab.params[p] !== era[p]) novos[p] = trab.params[p]; });
          if (Object.keys(novos).length) aplicaPar(c, novos, inicio);
          E.cena.setTempo(E.t, false);
          n.style.left = m2.clientX - mol.left + 'px'; n.style.top = m2.clientY - mol.top + 'px';
        };
        const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); if (moveu) { tlRender(); inspetor(); setT(E.t); agendarSalvar(); } else E.hist.pop(); };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
      };
    });
  }
  /** mudança nos parâmetros de um extremo: gravando -> quadro-chave no cursor; já gravado -> desloca a animação inteira; senão -> valor fixo */
  function aplicaPar(c, novos, inicio) {
    const tl = E.t - c.ini;
    if (E.gravando) {
      if (tl < -1e-6) { aviso('O cursor está antes do início do clipe.', true); return; }
      if (tl > c.dur) c.dur = Math.round(tl * 100) / 100;
      LR.poePar(c, tl, novos, inicio, tol()); return;
    }
    const agora = LR.parEm(c, tl), gravados = LR.parGravados(c), delta = {};
    Object.keys(novos).forEach((p) => { delta[p] = novos[p] - agora[p]; });
    Object.keys(novos).forEach((p) => {
      if (!gravados.includes(p)) { c.params[p] = novos[p]; return; }
      c.chavesPar.forEach((k) => { k[p] = Math.round((k[p] + delta[p]) * 1000) / 1000; });
      c.params[p] = Math.round((+c.params[p] + delta[p]) * 1000) / 1000;
    });
  }
  function marcarSel() {
    $$('#palco [data-id]').forEach((n) => n.classList.toggle('selecionado', LR.org.tem(n.dataset.id)));
    alcasRender();
  }
  function ligarArrastoPalco() {
    if (!E.rodaLigada) { E.rodaLigada = true; ligarRodaEGravacao(); }
    $('#palco').onpointerdown = (e) => {
      let n = e.target;
      while (n && n !== $('#palco') && !(n.dataset && n.dataset.id)) n = n.parentNode;
      if (!n || !n.dataset || !n.dataset.id) {
        selecionar(null);
        if (!E.gravando) return;
        const x0 = e.clientX, y0 = e.clientY, k0 = LR.camEm(E.proj, E.t); let moveu = false; snap();          // gravando e arrastando o fundo: move a câmera
        const mv = (ev) => { if (!moveu && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return; moveu = true; const k = k0.z * E.escalaPalco; aplicaCamera({ x: Math.round(k0.x - (ev.clientX - x0) / k), y: Math.round(k0.y - (ev.clientY - y0) / k) }); };
        const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); if (moveu) { tlRender(); inspetor(); agendarSalvar(); } else E.hist.pop(); };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); e.preventDefault(); return;
      }
      const c = clipe(n.dataset.id); if (!c) return;
      if (e.ctrlKey || e.metaKey || e.shiftKey) { e.preventDefault(); LR.org.alterna(c.id); return; }
      if (!LR.org.tem(c.id)) selecionar(c.id); else if (E.sel !== c.id) { E.sel = c.id; marcarSel(); inspetor(); }
      if (c.trava) { e.preventDefault(); return; }
      snap();
      const x0 = e.clientX, y0 = e.clientY, juntos = LR.org.moveis(c).filter(LR.ehVisual).map((o) => ({ o, s0: LR.estadoEm(o, E.t - o.ini), gesto: novoGesto(o) })); let moveu = false;
      const mv = (ev) => {
        if (!moveu && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 3) return; moveu = true;
        const k = LR.camEm(E.proj, E.t).z * E.escalaPalco;
        for (const j of juntos) if (!E.gravando || E.t >= j.o.ini - 1e-6) aplicaTransf(j.o, { x: Math.round(j.s0.x + (ev.clientX - x0) / k), y: Math.round(j.s0.y + (ev.clientY - y0) / k) }, j.gesto);
      };
      const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); if (moveu) { tlRender(); inspetor(); setT(E.t); agendarSalvar(); } else E.hist.pop(); };
      document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
      e.preventDefault();
    };
  }

  /* ================= gravação de movimento (quadros-chave) ================= */
  const tol = () => 0.6 / (E.proj.fps || 30);
  /** um gesto contínuo (arrastar): guarda onde começou, para gravar ao vivo enquanto o vídeo toca */
  const novoGesto = (c) => ({ ultimo: null, base: JSON.stringify(c.chaves || []), antes: LR.estadoEm(c, E.t - c.ini), ao_vivo: E.tocando });
  /** aplica uma mudança de posição/zoom/giro/opacidade ao clipe: gravando -> quadro-chave no cursor; já animado -> desloca a animação inteira; senão -> estado fixo */
  function aplicaTransf(c, novos, gesto) {
    const tl = E.t - c.ini;
    if (E.gravando) {
      if (tl < -1e-6) { aviso('O cursor está antes do início do clipe.', true); return; }
      if (tl > c.dur) c.dur = Math.round(tl * 100) / 100;
      c.chaves = c.chaves || [];
      if (gesto && gesto.ao_vivo && E.tocando) {          // gravação ao vivo: uma chave a cada 0,12 s, apagando o que havia no trecho percorrido
        if (gesto.ultimo != null) c.chaves = c.chaves.filter((k) => !(k.t > gesto.ultimo + tol() && k.t < tl - tol()));
        if (gesto.ultimo != null && tl - gesto.ultimo < 0.12) return;
        const k = LR.poeChave(c.chaves, tl, Object.assign(LR.estadoEm(c, tl), novos), gesto.antes, tol()); k.ease = 'linear'; gesto.ultimo = tl;
      } else LR.poeChave(c.chaves, tl, Object.assign(LR.estadoEm(c, tl), novos), gesto ? gesto.antes : LR.estadoBase(c), tol());
    } else if (LR.animado(c)) {
      const atual = LR.estadoEm(c, tl);
      c.chaves.forEach((k) => { Object.keys(novos).forEach((p) => { if (p === 'escala') k[p] = (k[p] == null ? 1 : k[p]) * (novos[p] / (atual[p] || 1)); else k[p] = (k[p] == null ? LR.estadoBase(c)[p] : k[p]) + (novos[p] - atual[p]); }); });
    } else Object.assign(c, novos);
    if (!E.tocando) { E.cena.setTempo(E.t, false); alcasRender(); }
  }
  /** câmera: com a gravação ligada e nada selecionado, rolar/arrastar o fundo do palco grava o zoom e o deslocamento da cena toda */
  function aplicaCamera(novos) {
    E.proj.camera = E.proj.camera || { chaves: [] };
    LR.poeChave(E.proj.camera.chaves, E.t, Object.assign(LR.camEm(E.proj, E.t), novos), { x: 0, y: 0, z: 1, r: 0 }, tol());
    E.cena.setTempo(E.t, false);
  }
  function mostraAvisoGravar() {
    const a = $('#grava-aviso'); if (!a) return; a.hidden = !E.gravando;
    const c = clipeSel();
    a.textContent = !E.gravando ? '' : '● GRAVANDO — vá a outro ponto da linha do tempo e ' + (c && LR.ehVisual(c) ? 'mova o objeto (arraste), amplie (alça quadrada ou roda do mouse) ou gire (alça redonda ou Shift + roda).' : 'mexa em um objeto; sem objeto selecionado, a roda e o arrastar do fundo gravam a câmera.') + (c && LR.registro[c.tipo] && LR.registro[c.tipo].alcas ? ' As bolinhas dos extremos e os efeitos de cor também são gravados.' : c && LR.ehVisual(c) ? ' Os efeitos de cor também são gravados.' : '') + ' Com o vídeo tocando, o arrastar grava ao vivo.';
  }
  function alternaGravar() {
    E.gravando = !E.gravando; const b = $('#b-gravar'); if (b) { b.classList.toggle('gravando', E.gravando); b.innerHTML = E.gravando ? '■<span class="rot"> Parar gravação</span>' : '●<span class="rot"> Gravar</span>'; }
    mostraAvisoGravar(); alcasRender();
  }
  function marcaChave() {
    const c = clipeSel(); snap();
    if (c && LR.ehVisual(c)) {
      const tl = E.t - c.ini; if (tl < -1e-6 || tl > c.dur + 1e-6) { aviso('Coloque o cursor dentro do clipe.', true); E.hist.pop(); return; }
      c.chaves = c.chaves || []; LR.poeChave(c.chaves, tl, LR.estadoEm(c, tl), LR.estadoBase(c), tol());
    } else aplicaCamera({});
    tlRender(); inspetor(); setT(E.t); agendarSalvar();
  }
  /** alças de zoom e giro + trajeto gravado, sobre o palco */
  function alcasTransf(O, c) {
    const e = E.cena.estados.get(c.id); if (!e || e.w.style.display === 'none') return;
    const mol = $('#moldura').getBoundingClientRect(), r = e.w.getBoundingClientRect(), pal = $('#palco').getBoundingClientRect();
    if (LR.animado(c)) {
      const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('class', 'trajeto'); svg.setAttribute('width', mol.width); svg.setAttribute('height', mol.height);
      const tela = (s) => [pal.left - mol.left + pal.width / 2 + s.x * E.escalaPalco, pal.top - mol.top + pal.height / 2 + s.y * E.escalaPalco];
      const N = Math.max(40, Math.min(300, Math.round(c.dur * 30))), pts = []; for (let i = 0; i <= N; i++) pts.push(tela(LR.estadoEm(c, (c.dur * i) / N)).join(','));
      const pl = document.createElementNS(ns, 'polyline'); pl.setAttribute('points', pts.join(' ')); svg.appendChild(pl);
      c.chaves.forEach((k) => { const q = tela(LR.estadoEm(c, k.t)), m = document.createElementNS(ns, 'rect'); if (Math.hypot(q[0] - (r.left + r.width / 2 - mol.left), q[1] - (r.top + r.height / 2 - mol.top)) < 18) m.style.pointerEvents = 'none';          /* no centro do objeto o losango não pode roubar o arraste */ m.setAttribute('x', q[0] - 5); m.setAttribute('y', q[1] - 5); m.setAttribute('width', 10); m.setAttribute('height', 10); m.setAttribute('transform', `rotate(45 ${q[0]} ${q[1]})`); m.innerHTML = `<title>quadro-chave em ${k.t.toFixed(2)} s</title>`; m.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); parar(); setT(c.ini + k.t); }); svg.appendChild(m); });
      O.appendChild(svg);
    }
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const alca = (classe, x, y, titulo, aoMover) => {
      const n = document.createElement('div'); n.className = 'alca-t ' + classe; n.title = titulo; n.style.left = x - mol.left + 'px'; n.style.top = y - mol.top + 'px'; O.appendChild(n);
      n.onpointerdown = (ev) => {
        ev.preventDefault(); ev.stopPropagation(); snap(); let moveu = false;
        const s0 = LR.estadoEm(c, E.t - c.ini), gesto = novoGesto(c), a0 = Math.atan2(ev.clientY - cy, ev.clientX - cx), d0 = Math.max(8, Math.hypot(ev.clientX - cx, ev.clientY - cy));
        const mv = (m) => { moveu = true; aoMover(m, s0, a0, d0, gesto); n.style.left = m.clientX - mol.left + 'px'; n.style.top = m.clientY - mol.top + 'px'; };
        const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); if (moveu) { tlRender(); inspetor(); setT(E.t); agendarSalvar(); } else E.hist.pop(); };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
      };
    };
    alca('escala', r.right, r.bottom, 'Zoom: arraste para ampliar ou reduzir', (m, s0, a0, d0, g) => { aplicaTransf(c, { escala: Math.round(Math.max(0.05, Math.min(20, s0.escala * Math.hypot(m.clientX - cx, m.clientY - cy) / d0)) * 1000) / 1000 }, g); });
    alca('giro', cx, r.top - 26, 'Giro: arraste em volta do objeto (Shift = de 15° em 15°)', (m, s0, a0, d0, g) => { let a = s0.rot + (Math.atan2(m.clientY - cy, m.clientX - cx) - a0) * 180 / Math.PI; if (m.shiftKey) a = Math.round(a / 15) * 15; aplicaTransf(c, { rot: Math.round(a * 10) / 10 }, g); });
  }
  let tRoda = 0;
  function ligarRodaEGravacao() {
    $('#moldura').addEventListener('wheel', (ev) => {
      if (!E.gravando && !ev.ctrlKey) return;
      let n = ev.target; while (n && n !== $('#palco') && !(n.dataset && n.dataset.id)) n = n.parentNode;
      const c = (n && n.dataset && n.dataset.id && clipe(n.dataset.id)) || clipeSel();
      const passo = ev.deltaY < 0 ? 1 : -1; ev.preventDefault();
      if (!tRoda) snap(); clearTimeout(tRoda); tRoda = setTimeout(() => { tRoda = 0; tlRender(); inspetor(); setT(E.t); agendarSalvar(); }, 350);
      if (c && LR.ehVisual(c)) { const s = LR.estadoEm(c, E.t - c.ini); aplicaTransf(c, ev.shiftKey ? { rot: s.rot + passo * 5 } : { escala: Math.round(Math.max(0.05, Math.min(20, s.escala * (passo > 0 ? 1.06 : 1 / 1.06))) * 1000) / 1000 }, null); }
      else if (E.gravando) { const k = LR.camEm(E.proj, E.t); aplicaCamera(ev.shiftKey ? { r: k.r + passo * 3 } : { z: Math.round(Math.max(0.2, Math.min(8, k.z * (passo > 0 ? 1.06 : 1 / 1.06))) * 1000) / 1000 }); }
    }, { passive: false });
    $('#b-gravar').onclick = alternaGravar; $('#b-chave').onclick = marcaChave;
    document.addEventListener('keydown', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.altKey || (ev.target.closest && ev.target.closest('input, textarea, select, [contenteditable]')) || !E.proj) return;
      const k = ev.key.toLowerCase(); if (k === 'g') { ev.preventDefault(); alternaGravar(); } else if (k === 'k') { ev.preventDefault(); marcaChave(); }
    });
  }

  /* ================= tempo / reprodução ================= */
  function setT(t, tocando) {
    const total = LR.duracaoTotal(E.proj);
    E.t = Math.max(0, Math.min(t, total));
    E.cena.setTempo(E.t, !!tocando);
    if (!tocando) alcasRender(); else $('#alcas').innerHTML = '';
    posCabeca();
    $('#tempo').textContent = `${fmt(E.t)} / ${fmt(total)}`;
    sincAudio(!!tocando);
  }
  function audioEl(arq) {
    if (!E.audios.has(arq)) { const a = new Audio(urlP(arq)); a.preload = 'auto'; E.audios.set(arq, a); }
    return E.audios.get(arq);
  }
  function sincAudio(tocando) {
    const ativos = new Set();
    if (tocando) {
      for (const c of E.proj.clipes) {
        if (c.tipo !== 'audio') continue;
        const tl = E.t - c.ini;
        if (tl < 0 || tl >= c.dur) continue;
        const a = audioEl(c.arq), alvo = (c.in || 0) + tl;
        ativos.add(a); a.volume = Math.max(0, Math.min(1, LR.ganhoAudio(E.proj, c, E.t)));
        if (a.paused) { a.currentTime = alvo; a.play().catch(() => {}); }
        else if (Math.abs(a.currentTime - alvo) > 0.3) a.currentTime = alvo;
      }
    }
    for (const a of E.audios.values()) if (!ativos.has(a) && !a.paused) a.pause();
  }
  function tocar() {
    if (E.tocando) return parar();
    const total = LR.duracaoTotal(E.proj);
    if (E.t >= total - 0.02) E.t = 0;
    E.tocando = true; $('#b-play').textContent = '⏸';
    const t0 = performance.now(), ti = E.t;
    const passo = () => {
      if (!E.tocando) return;
      const t = ti + (performance.now() - t0) / 1000;
      if (t >= total) { setT(total, false); parar(); return; }
      setT(t, true); requestAnimationFrame(passo);
    };
    requestAnimationFrame(passo);
  }
  function parar() {
    if (!E.proj) return;
    E.tocando = false; $('#b-play').textContent = '▶';
    sincAudio(false); if (E.cena) E.cena.setTempo(E.t, false);
  }

  /* ================= linha do tempo ================= */
  const ALT_FAIXA = 58, ALT_REGUA = 28;
  function rotuloClipe(c) {
    const d = LR.registro[c.tipo], p = c.params || {};
    let s = d ? d.nome : c.tipo;
    if (c.tipo === 'audio') s = '♪ ' + (c.texto ? c.texto : c.arq.split('/').pop());
    else if (c.tipo === 'formula') s += ' · ' + p.latex;
    else if (c.tipo === 'texto') s += ' · ' + p.texto;
    else if (p.f) s += ' · ' + p.f;
    else if (p.titulo || p.itens || p.dados) s += ' · ' + String(p.titulo || p.itens || p.dados).split('\n')[0];
    else if (c.arq) s += ' · ' + c.arq.split('/').pop();
    return (d && d.icone && c.tipo !== 'audio' ? d.icone + ' ' : '') + s;
  }
  function tlRender() {
    if (!E.proj) return;
    const tot = LR.duracaoTotal(E.proj), larg = Math.max(tot + 8, 24) * E.zoom;
    $('#tl-rotulos').innerHTML = E.proj.trilhas.map((t) => `<div class="rotulo-trilha"><b>${esc(t.id)}</b>${esc(t.nome)}</div>`).join('');
    const I = $('#tl-interno'); I.style.width = larg + 'px'; I.innerHTML = '';
    const regua = document.createElement('div'); regua.id = 'regua'; I.appendChild(regua);
    const passos = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120], passo = passos.find((p) => p * E.zoom >= 80) || 300;
    for (let t = 0; t * E.zoom < larg; t += passo) {
      const tk = document.createElement('div'); tk.className = 'tick'; tk.style.left = t * E.zoom + 'px'; tk.textContent = fmt(t).replace(/\.00$/, ''); regua.appendChild(tk);
    }
    LR.org.desenharMarcas(I, regua);
    regua.onpointerdown = (e) => {
      const ir = (ev) => setT(Math.max(0, (ev.clientX - I.getBoundingClientRect().left) / E.zoom), false);
      parar(); ir(e);
      const up = () => { document.removeEventListener('pointermove', ir); document.removeEventListener('pointerup', up); };
      document.addEventListener('pointermove', ir); document.addEventListener('pointerup', up);
    };
    E.proj.trilhas.forEach((tr, i) => {
      const f = document.createElement('div'); f.className = 'faixa'; f.dataset.id = tr.id; f.style.top = ALT_REGUA + i * ALT_FAIXA + 'px'; I.appendChild(f);
      for (const c of E.proj.clipes) if (c.trilha === tr.id) f.appendChild(clipeDOM(c));
    });
    const cab = document.createElement('div'); cab.id = 'cabeca'; I.appendChild(cab);
    posCabeca(); desenharOndas();
  }
  function posCabeca() { const c = $('#cabeca'); if (c) c.style.left = E.t * E.zoom + 'px'; }
  const MARCAS = [['chaves', '', 'de movimento'], ['chavesCor', ' cor', 'de cor'], ['chavesPar', ' par', 'dos extremos']];
  function clipeDOM(c) {
    const cls = c.tipo === 'audio' ? 'audio' : ehMatematica(c) ? 'matematica' : 'midia';
    const d = document.createElement('div');
    d.className = `clip ${cls}` + (LR.org.tem(c.id) ? ' sel' : '') + (c.trava ? ' travado' : '');
    d.dataset.id = c.id; d.style.left = c.ini * E.zoom + 'px'; d.style.width = Math.max(6, c.dur * E.zoom) + 'px';
    d.innerHTML = `<div class="alca e"></div><div class="tit">${esc(rotuloClipe(c))}</div><div class="alca d"></div>` + (c.tipo === 'audio' ? `<canvas data-arq="${esc(c.arq)}" height="28"></canvas>` : '') + MARCAS.map(([nome, classe, rot]) => (c[nome] || []).map((k, i) => `<i class="kf${classe}" data-l="${nome}" data-i="${i}" style="left:${k.t * E.zoom}px" title="quadro-chave ${rot} em ${k.t.toFixed(2)} s — arraste para mudar o tempo; botão direito apaga"></i>`).join('')).join('');
    d.querySelectorAll('.kf').forEach((m) => {
      const i = +m.dataset.i, nome = m.dataset.l;
      m.onpointerdown = (ev) => {
        ev.preventDefault(); ev.stopPropagation(); if (ev.button !== 0) return; parar(); snap(); const x0 = ev.clientX, t0 = c[nome][i].t, k = c[nome][i]; let moveu = false;
        const mv = (m2) => { if (!moveu && Math.abs(m2.clientX - x0) < 3) return; moveu = true; k.t = Math.round(Math.max(0, Math.min(c.dur, t0 + (m2.clientX - x0) / E.zoom)) * 100) / 100; m.style.left = k.t * E.zoom + 'px'; E.cena.setTempo(E.t, false); };
        const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); if (moveu) { c[nome].sort((a, b) => a.t - b.t); tlRender(); inspetor(); setT(E.t); agendarSalvar(); } else { E.hist.pop(); E.sel = c.id; marcarSel(); inspetor(); tlRender(); setT(c.ini + k.t); } };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
      };
      m.oncontextmenu = (ev) => { ev.preventDefault(); ev.stopPropagation(); snap(); c[nome].splice(i, 1); if (!c[nome].length) delete c[nome]; tlRender(); inspetor(); setT(E.t); agendarSalvar(); };
    });
    d.onpointerdown = (e) => {
      if (e.button !== 0) return;
      const modo = e.target.classList.contains('alca') ? (e.target.classList.contains('e') ? 'trimE' : 'trimD') : 'mover';
      if (e.ctrlKey || e.metaKey || e.shiftKey) { e.preventDefault(); LR.org.alterna(c.id); return; }
      if (E.sel !== c.id) { if (!LR.org.tem(c.id)) LR.org.definir(c.id); E.sel = c.id; marcarSel(); inspetor(); $$('.clip').forEach((n) => n.classList.toggle('sel', LR.org.tem(n.dataset.id))); }
      if (c.trava) { e.preventDefault(); return; }
      iniciarArrasto(e, c, modo);
    };
    return d;
  }
  function iniciarArrasto(e, c, modo) {
    e.preventDefault(); parar(); snap();
    const x0 = e.clientX, orig = JSON.parse(JSON.stringify(c)); let moveu = false, mudouTrilha = false;
    const outros = modo === 'mover' ? LR.org.moveis(c).filter((o) => o !== c).map((o) => ({ o, ini: o.ini })) : [];
    const pontos = [0, E.t, ...(E.proj.marcadores || []).map((m) => m.t)]; for (const o of E.proj.clipes) if (o.id !== c.id && !outros.some((j) => j.o === o)) pontos.push(o.ini, o.ini + o.dur);
    const imã = (t, alt) => { if (alt) return Math.round(t * 100) / 100; let m = t, d = 9 / E.zoom; for (const p of pontos) if (Math.abs(p - t) < d) { m = p; d = Math.abs(p - t); } return Math.round(m * 100) / 100; };
    const temIn = c.tipo === 'audio' || c.tipo === 'video';
    const mv = (ev) => {
      const dx = (ev.clientX - x0) / E.zoom; if (Math.abs(ev.clientX - x0) > 2) moveu = true; if (!moveu) return;
      if (modo === 'mover') {
        const ini = Math.max(0, orig.ini + dx), a = imã(ini, ev.altKey), b = imã(ini + orig.dur, ev.altKey) - orig.dur;
        c.ini = Math.max(0, Math.abs(a - ini) <= Math.abs(b - ini) ? a : b);
        if (outros.length) { const d = Math.max(c.ini - orig.ini, -Math.min(orig.ini, ...outros.map((j) => j.ini))); c.ini = orig.ini + d; outros.forEach((j) => { j.o.ini = Math.round((j.ini + d) * 100) / 100; }); }
        const f = document.elementsFromPoint(ev.clientX, ev.clientY).find((n) => n.classList && n.classList.contains('faixa'));
        if (f) { const tr = trilha(f.dataset.id); if (tr && compat(tr, c) && c.trilha !== tr.id) { c.trilha = tr.id; mudouTrilha = true; } }
      } else if (modo === 'trimE') {
        let d = imã(orig.ini + dx, ev.altKey) - orig.ini;
        d = Math.min(d, orig.dur - 0.1); d = Math.max(d, -orig.ini); if (temIn) d = Math.max(d, -(orig.in || 0));
        c.ini = orig.ini + d; c.dur = orig.dur - d; if (temIn) c.in = (orig.in || 0) + d;
        LR.TRILHAS_CHAVE.forEach((n) => { if (orig[n]) c[n] = orig[n].map((k) => Object.assign({}, k, { t: Math.max(0, Math.round((k.t - d) * 1000) / 1000) })); });
      } else {
        let dur = Math.max(0.1, imã(orig.ini + orig.dur + dx, ev.altKey) - orig.ini);
        if (c.total) dur = Math.min(dur, c.total - (c.in || 0));
        c.dur = dur;
      }
      tlRender(); E.cena.setTempo(E.t, false);
    };
    const up = () => {
      document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up);
      if (!moveu) { E.hist.pop(); return; }
      if (mudouTrilha) montarCena();
      tlRender(); setT(E.t); inspetor(); listaNarracoes(); agendarSalvar();
    };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
  }
  async function carregarPicos(arq) {
    if (E.picos[arq]) return;
    E.picos[arq] = { carregando: true };
    try { E.picos[arq] = await api(`/api/lr/peaks?nome=${enc(E.nome)}&arq=${enc(arq)}`); desenharOndas(); } catch (e) { E.picos[arq] = { picos: [], pps: 50 }; }
  }
  function desenharOndas() {
    $$('#tl-interno canvas[data-arq]').forEach((cv) => {
      const c = clipe(cv.parentNode.dataset.id), P = E.picos[cv.dataset.arq];
      if (!c) return;
      if (!P) { carregarPicos(cv.dataset.arq); return; }
      if (!P.picos) return;
      const w = Math.min(16000, Math.max(4, Math.round(c.dur * E.zoom))); cv.width = w;
      const g = cv.getContext('2d'); g.clearRect(0, 0, w, 28); g.fillStyle = 'rgba(160,255,210,.75)';
      for (let x = 0; x < w; x++) {
        const i0 = Math.floor(((c.in || 0) + x / E.zoom) * P.pps), i1 = Math.max(i0 + 1, Math.floor(((c.in || 0) + (x + 1) / E.zoom) * P.pps));
        let m = 0; for (let i = i0; i < i1 && i < P.picos.length; i++) m = Math.max(m, P.picos[i]);
        const h = Math.max(1, m * 26); g.fillRect(x, 14 - h / 2, 1, h);
      }
    });
  }
  function zoom(f) {
    const centro = (E.t) , r = $('#tl-rolagem'); const antes = E.t * E.zoom - r.scrollLeft;
    E.zoom = Math.max(8, Math.min(600, E.zoom * f)); tlRender(); r.scrollLeft = centro * E.zoom - antes;
  }
  function zoomAjustar() {
    const larg = $('#tl-rolagem').clientWidth - 30; E.zoom = Math.max(8, Math.min(600, larg / Math.max(1, LR.duracaoTotal(E.proj)))); tlRender(); $('#tl-rolagem').scrollLeft = 0;
  }

  /* ================= edição ================= */
  function selecionar(id) {
    LR.org.definir(id); E.sel = id; marcarSel(); $$('.clip').forEach((n) => n.classList.toggle('sel', LR.org.tem(n.dataset.id))); inspetor();
    $$('.nar-item').forEach((n) => n.classList.toggle('sel', n.dataset.id === id)); camadasLista();
  }
  function inserir(c) { snap(); if (LR.ehVisual(c)) { const mx = Math.max(0, ...E.proj.clipes.map((o) => o.camada || 0)); if (mx > 0) c.camada = mx + 1; } E.proj.clipes.push(c); E.sel = c.id; montarCena(); tlRender(); inspetor(); listaNarracoes(); camadasLista(); agendarSalvar(); setT(E.t); }
  function addElemento(tipo) {
    const tr = E.proj.trilhas.find((t) => t.tipo === 'video');
    inserir(LR.novoClipe(tipo, tr.id, Math.round(E.t * 100) / 100));
  }
  function apagar() {
    const s = LR.org.selecao().filter((o) => !o.trava); if (!s.length) { if (clipeSel()) aviso('Este clipe está bloqueado.', true); return; }
    snap(); E.proj.clipes = E.proj.clipes.filter((o) => !s.includes(o)); E.sel = null;
    montarCena(); tlRender(); inspetor(); listaNarracoes(); agendarSalvar(); setT(E.t);
  }
  function duplicar() {
    const c = clipeSel(); if (!c) return;
    const s = LR.org.selecao(), novo = () => 'c' + Math.random().toString(36).slice(2, 8);
    if (s.length < 2) { const n = JSON.parse(JSON.stringify(c)); n.id = novo(); n.ini = Math.round((c.ini + c.dur) * 100) / 100; delete n.grupo; delete n.trava; inserir(n); return; }
    snap(); const passo = Math.max(...s.map((o) => o.ini + o.dur)) - Math.min(...s.map((o) => o.ini)), grupos = {};
    const copias = s.map((o) => { const n = JSON.parse(JSON.stringify(o)); n.id = novo(); n.ini = Math.round((o.ini + passo) * 100) / 100; delete n.trava; if (n.grupo) n.grupo = grupos[n.grupo] = grupos[n.grupo] || 'g' + novo(); return n; });
    E.proj.clipes.push(...copias); E.multi = new Set(copias.map((o) => o.id)); E.sel = copias[0].id; montarCena(); tlRender(); inspetor(); listaNarracoes(); camadasLista(); agendarSalvar(); setT(E.t);
  }
  function dividir() {
    const c = clipeSel(); if (!c) return aviso('Selecione um clipe de áudio, vídeo ou imagem para dividir.', true);
    if (ehMatematica(c)) return aviso('Elementos animados não se dividem: ajuste início e duração, ou duplique.', true);
    const t = E.t; if (t <= c.ini + 0.05 || t >= c.ini + c.dur - 0.05) return aviso('Coloque o cursor dentro do clipe para dividir.', true);
    snap();
    const n = JSON.parse(JSON.stringify(c)); n.id = 'c' + Math.random().toString(36).slice(2, 8);
    const d1 = t - c.ini;
    n.ini = t; n.dur = c.dur - d1; if (c.tipo === 'audio' || c.tipo === 'video') n.in = (c.in || 0) + d1;
    LR.cortaChaves(c, n, d1);
    c.dur = d1;
    E.proj.clipes.push(n); E.sel = n.id; montarCena(); tlRender(); inspetor(); listaNarracoes(); agendarSalvar(); setT(E.t);
  }

  /* ================= barra de IA do WTeX (ia_barra.js) ================= */
  /* o que a IA devolve não é confiável: só tipos de elemento conhecidos, só os parâmetros que o tipo já tem, e a f(x) (que é executada) só com conta */
  const FUNCAO_OK = /^(?:\s|\d|[.,+\-*/^()]|\b(?:x|e|pi|sin|sen|cos|tan|tg|asin|acos|atan|sinh|cosh|tanh|log|ln|exp|sqrt|abs|pow|min|max|floor|ceil)\b)+$/i;
  function confereIA(lista) {
    const bons = [], recusados = [];
    for (const p of (Array.isArray(lista) ? lista : []).slice(0, 40)) {
      const d = p && Object.prototype.hasOwnProperty.call(LR.registro, p.tipo) ? LR.registro[p.tipo] : null;
      if (!d || d.midia || d.audio) { recusados.push('tipo não aceito: ' + String(p && p.tipo).slice(0, 30)); continue; }
      const params = {}, pad = d.padrao || {}; let recusado = false;
      for (const [k, v] of Object.entries(p.params || {})) {
        if (!Object.prototype.hasOwnProperty.call(pad, k)) continue;
        if (typeof pad[k] === 'number') { if (Number.isFinite(+v)) params[k] = +v; }
        else if (typeof v === 'string' && v.length <= 2000) {
          if (k === 'f' && !FUNCAO_OK.test(v)) { recusados.push('função recusada (o elemento fica de fora): ' + v.slice(0, 40)); recusado = true; continue; }
          params[k] = v;
        }
      }
      if (recusado) continue;
      const num = (v, min, max, padrao) => (Number.isFinite(+v) ? Math.min(max, Math.max(min, Math.round(+v * 100) / 100)) : padrao);
      const c = { tipo: d.id, nome: d.nome, ini: num(p.ini, 0, 3600, 0), dur: num(p.dur, 0.2, 600, d.dur), x: num(p.x, -1920, 1920, 0), y: num(p.y, -1080, 1080, 0), params };
      c.resumo = String(params.latex || params.texto || params.titulo || params.f || params.a || '').slice(0, 60);
      bons.push(c);
    }
    return { bons, recusados };
  }
  LR.ia = {
    resumo: () => JSON.stringify({
      quadro: [E.proj.largura, E.proj.altura], duracao: Math.round(LR.duracaoTotal(E.proj) * 10) / 10, cursor: Math.round(E.t * 10) / 10,
      tipos: LR.ordem.map((id) => LR.registro[id]).filter((d) => !d.midia && !d.audio && !d.transicao).map((d) => ({ tipo: d.id, nome: d.nome, params: d.padrao })),
      linha_do_tempo: E.proj.clipes.map((c) => ({ tipo: c.tipo, ini: c.ini, dur: c.dur, x: c.x, y: c.y, escala: c.escala, texto: String(c.texto || (c.params || {}).latex || (c.params || {}).texto || (c.params || {}).f || '').slice(0, 120) })),
    }),
    confere: confereIA,
    adiciona: (lista) => {
      const { bons } = confereIA(lista); if (!bons.length) return 0;
      snap();          // um só Ctrl+Z desfaz o conjunto
      const tr = E.proj.trilhas.find((t) => t.tipo === 'video');
      let camada = Math.max(0, ...E.proj.clipes.map((o) => o.camada || 0));
      for (const b of bons) {
        const c = LR.novoClipe(b.tipo, tr.id, b.ini);
        c.dur = b.dur; c.x = b.x; c.y = b.y; c.params = Object.assign({}, c.params, b.params);
        if (LR.ehVisual(c)) c.camada = ++camada;
        E.proj.clipes.push(c); E.sel = c.id;
      }
      montarCena(); tlRender(); inspetor(); listaNarracoes(); camadasLista(); agendarSalvar(); setT(E.t);
      return bons.length;
    },
  };

  /* ================= elementos (biblioteca) ================= */
  function montarBiblioteca() {
    const grupos = {};
    for (const id of LR.ordem) { const d = LR.registro[id]; if (d.audio || d.midia) continue; (grupos[d.grupo] = grupos[d.grupo] || []).push(d); }
    $('#lista-elementos').innerHTML = Object.entries(grupos).map(([g, ds]) =>
      `<div class="grupo-t">${esc(g)}</div><div class="cartoes">${ds.map((d) => `<div class="cartao" data-tipo="${d.id}" title="Adicionar na posição do cursor"><div class="ic">${d.icone}</div><div class="nm">${esc(d.nome)}</div></div>`).join('')}</div>`).join('')
      + '<div class="dica" style="margin-top:14px">Clique para inserir no cursor. Imagens, vídeos e músicas entram arrastando o arquivo do Windows (ou da guia Pastas do WTeX) para o palco ou a linha do tempo.</div>';
    $$('.cartao').forEach((n) => (n.onclick = () => addElemento(n.dataset.tipo)));
  }

  /* ================= narração ================= */
  async function carregarVozes() {
    try {
      E.vozes = await api('/api/lr/vozes');
      $('#nar-voz').innerHTML = E.vozes.vozes.length ? E.vozes.vozes.map((v) => `<option value="${v.id}" ${v.id === E.vozes.padrao ? 'selected' : ''}>${esc(v.nome)}</option>`).join('') : '<option value="">(nenhuma voz: Animação > Gerenciar vozes)</option>';
      $('#nar-vel').value = E.vozes.vel;
    } catch (e) { $('#nar-status').textContent = 'Vozes indisponíveis: ' + e.message; }
  }
  async function gerarNarracao() {
    const texto = $('#nar-texto').value.trim(); if (!texto) return aviso('Escreva o texto da narração.', true);
    const b = $('#nar-gerar'); b.disabled = true; $('#nar-status').textContent = 'Gerando áudio… (a primeira vez carrega o modelo, leva alguns segundos)';
    try {
      const voz = $('#nar-voz').value, vel = +$('#nar-vel').value;
      const r = await api('/api/lr/narracao', { nome: E.nome, texto, voz, vel });
      const tr = E.proj.trilhas.find((t) => t.tipo === 'audio');
      inserir({ id: 'c' + Math.random().toString(36).slice(2, 8), trilha: tr.id, tipo: 'audio', ini: Math.round(E.t * 100) / 100, dur: r.dur, total: r.dur, in: 0, vol: 1, arq: r.arq, texto, voz, vel, x: 0, y: 0, escala: 1, params: {} });
      $('#nar-status').textContent = `Pronto: ${r.dur.toFixed(2)} s. Arraste, corte e reposicione na linha do tempo.`;
      $('#nar-texto').value = '';
    } catch (e) { $('#nar-status').textContent = 'Erro: ' + e.message; aviso(e.message, true); }
    b.disabled = false;
  }
  /* ---- roteiro das aulas prontas: proj.roteiro = [{ini, texto}] ---- */
  const falaPronta = (f) => E.proj.clipes.find((c) => c.tipo === 'audio' && c.texto === f.texto);
  function listaRoteiro() {
    const cx = $('#nar-roteiro'), r = (E.proj && Array.isArray(E.proj.roteiro)) ? E.proj.roteiro : [];
    cx.hidden = !r.length; if (!r.length) return;
    $('#rot-lista').innerHTML = r.map((f, i) => `<div class="nar-item rot-item" data-i="${i}"><b>${fmt(f.ini)}</b>${falaPronta(f) ? ' · <span class="rot-ok">✓ com áudio</span>' : ''}<br>${esc(f.texto)}</div>`).join('');
    $$('.rot-item', cx).forEach((n) => (n.onclick = () => { const f = r[+n.dataset.i]; parar(); setT(f.ini); $('#nar-texto').value = f.texto; }));
    const faltam = r.filter((f) => !falaPronta(f)).length;
    if (!gerandoRoteiro) { $('#rot-gerar').disabled = !faltam; $('#rot-gerar').textContent = faltam ? `🗣 Gerar a narração do roteiro (${faltam} ${faltam > 1 ? 'falas' : 'fala'})` : 'Todas as falas já têm áudio'; }
  }
  let gerandoRoteiro = false;
  async function gerarRoteiro() {
    const nome = E.nome, voz = $('#nar-voz').value, vel = +$('#nar-vel').value, falas = E.proj.roteiro.filter((f) => !falaPronta(f));
    if (!falas.length || gerandoRoteiro) return;
    gerandoRoteiro = true; const bt = $('#rot-gerar'); bt.disabled = true;
    const novos = [];
    try {
      for (let i = 0; i < falas.length; i++) {
        bt.textContent = `Gerando a fala ${i + 1} de ${falas.length}…`;
        const r = await api('/api/lr/narracao', { nome, texto: falas[i].texto, voz, vel });
        if (E.nome !== nome) throw new Error('o projeto foi trocado durante a geração');
        novos.push({ f: falas[i], r });
      }
    } catch (e) { $('#nar-status').textContent = 'Erro ao gerar a narração: ' + e.message + (novos.length ? ' (as falas já geradas foram colocadas)' : ''); aviso(e.message, true); }
    if (novos.length && E.nome === nome) {
      snap();          // um passo só do desfazer
      const tr = E.proj.trilhas.find((t) => t.tipo === 'audio'); let apertadas = 0;
      novos.forEach(({ f, r }) => {
        const anteriores = E.proj.clipes.filter((c) => c.tipo === 'audio' && c.trilha === tr.id && c.ini <= f.ini);
        const livre = Math.max(0, ...anteriores.map((c) => c.ini + c.dur + 0.15)), ini = Math.round(Math.max(f.ini, livre) * 100) / 100;          // uma fala nunca começa por cima da anterior
        if (ini > f.ini + 0.5) apertadas++;
        E.proj.clipes.push({ id: 'c' + Math.random().toString(36).slice(2, 8), trilha: tr.id, tipo: 'audio', ini, dur: r.dur, total: r.dur, in: 0, vol: 1, arq: r.arq, texto: f.texto, voz, vel, x: 0, y: 0, escala: 1, params: {} });
      });
      montarCena(); tlRender(); inspetor(); camadasLista(); agendarSalvar(); setT(E.t);
      if (apertadas) aviso(apertadas + ' fala(s) ficaram mais longas que a cena e foram empurradas: ajuste na linha do tempo ou aumente a velocidade da voz.');
      else $('#nar-status').textContent = 'Narração colocada na linha do tempo. Ouça com ▶ e ajuste o que quiser.';
    }
    gerandoRoteiro = false; listaNarracoes();
  }
  $('#rot-gerar').onclick = gerarRoteiro;
  function listaNarracoes() {
    const L = $('#nar-lista'); if (!E.proj) return;
    listaRoteiro();
    const ns = E.proj.clipes.filter((c) => c.tipo === 'audio' && c.texto).sort((a, b) => a.ini - b.ini);
    L.innerHTML = ns.length ? ns.map((c) => `<div class="nar-item ${c.id === E.sel ? 'sel' : ''}" data-id="${c.id}"><b>${fmt(c.ini)}</b> · ${c.dur.toFixed(1)} s<br>${esc(c.texto.slice(0, 90))}</div>`).join('') : '<div class="dica">Nenhuma ainda.</div>';
    $$('.nar-item', L).forEach((n) => (n.onclick = () => { selecionar(n.dataset.id); setT(clipe(n.dataset.id).ini); }));
  }

  /* ================= inspetor ================= */
  function campo(def, obj, chave, aoMudar) {
    const w = document.createElement('div'); w.className = 'campo';
    const l = document.createElement('label'); l.textContent = def.r; w.appendChild(l);
    let i;
    if (def.t === 'area') { i = document.createElement('textarea'); i.rows = 3; i.value = obj[chave] == null ? '' : obj[chave]; }
    else if (def.t === 'sel') { i = document.createElement('select'); i.innerHTML = def.op.map((o) => `<option ${o === obj[chave] ? 'selected' : ''}>${o}</option>`).join(''); }
    else if (def.t === 'cor') { i = document.createElement('input'); i.type = 'color'; i.value = obj[chave] || (typeof def.pad === 'string' && /^#[0-9a-f]{6}$/i.test(def.pad) ? def.pad : '#ffffff'); }
    else if (def.t === 'num') { i = document.createElement('input'); i.type = 'number'; i.value = obj[chave] == null ? (def.pad == null ? '' : def.pad) : obj[chave]; if (def.step) i.step = def.step; if (def.min != null) i.min = def.min; if (def.max != null) i.max = def.max; }
    else { i = document.createElement('input'); i.type = 'text'; i.value = obj[chave] == null ? '' : obj[chave]; }
    let primeira = true;
    i.onfocus = () => { primeira = true; };
    i.oninput = () => {
      if (primeira) { snap(); primeira = false; }
      if (def.t === 'num') { const v = parseFloat(i.value); if (isNaN(v)) return; obj[chave] = v; } else obj[chave] = i.value;
      aoMudar();
    };
    l.appendChild(i);
    if (def.t === 'cor') {
      const pal = document.createElement('div'); pal.className = 'paleta';
      for (const cor of PALETA) { const b = document.createElement('i'); b.style.background = cor; b.title = cor; b.onclick = () => { snap(); i.value = cor; obj[chave] = cor; aoMudar(); }; pal.appendChild(b); }
      w.appendChild(pal);
    }
    return w;
  }
  function inspetor() {
    const I = $('#inspetor'); I.innerHTML = '';
    const c = clipeSel();
    if (!c) {
      const p = E.proj;
      I.innerHTML = `<h4>Projeto</h4>
        <label>Formato<select id="pj-fmt"><option value="1920x1080">16:9 · 1920×1080</option><option value="1280x720">16:9 · 1280×720</option><option value="1080x1920">9:16 · 1080×1920 (Shorts)</option><option value="1080x1080">1:1 · 1080×1080</option></select></label>
        <label>Quadros/s<input id="pj-fps" type="number" min="10" max="60" value="${p.fps}"></label>
        <h4>Fundo</h4>
        <label>Tipo<select id="pj-ftipo"><option value="cor">Cor sólida</option><option value="gradiente">Gradiente</option><option value="imagem">Imagem</option><option value="video">Vídeo</option></select></label>
        <div id="pj-fcores"></div>
        <div id="pj-farq"></div>
        <label>Duração fixa (s, 0 = automática)<input id="pj-dur" type="number" min="0" step="0.5" value="${p.duracao || 0}"></label>
        <div class="dica" style="margin-top:14px">Clique num clipe (ou no palco) para editar. Arraste nas bordas para cortar. S divide no cursor, Del apaga, Ctrl+D duplica, Espaço toca.</div>`;
      $('#pj-fmt', I).value = `${p.largura}x${p.altura}`;
      if (!$('#pj-fmt', I).value) { $('#pj-fmt', I).insertAdjacentHTML('beforeend', `<option value="${p.largura}x${p.altura}">${p.largura}×${p.altura}</option>`); $('#pj-fmt', I).value = `${p.largura}x${p.altura}`; }
      $('#pj-fmt', I).onchange = (e) => { const [w, h] = e.target.value.split('x').map(Number); p.largura = w; p.altura = h; montarCena(); tlRender(); agendarSalvar(); };
      $('#pj-fps', I).oninput = (e) => { p.fps = +e.target.value || 30; agendarSalvar(); };
      fundoUI(I);
      blocoCamera(I);
      $('#pj-dur', I).oninput = (e) => { p.duracao = +e.target.value || 0; tlRender(); setT(E.t); agendarSalvar(); };
      return;
    }
    const d = LR.registro[c.tipo];
    const cab = document.createElement('div'); cab.className = 'cabeca-insp'; cab.innerHTML = `<span class="ic">${d.icone}</span><b>${esc(d.nome)}</b>`; I.appendChild(cab);
    LR.org.bloco(I, c);
    LR.blocoAudio(I, c);
    LR.blocoMascara(I, c);
    const geral = () => { E.cena.posicionar(c); tlRender(); setT(E.t); listaNarracoes(); agendarSalvar(); };
    const linha = (a, b) => { const g = document.createElement('div'); g.className = 'grade2'; g.appendChild(a); g.appendChild(b); I.appendChild(g); };
    linha(campo({ r: 'Início (s)', t: 'num', step: 0.05, min: 0 }, c, 'ini', geral), campo({ r: 'Duração (s)', t: 'num', step: 0.05, min: 0.1 }, c, 'dur', geral));
    const trSel = campo({ r: 'Trilha', t: 'sel', op: E.proj.trilhas.filter((t) => compat(t, c)).map((t) => t.id) }, c, 'trilha', () => { montarCena(); tlRender(); agendarSalvar(); });
    I.appendChild(trSel);
    if (c.tipo === 'audio') {
      I.appendChild(campo({ r: 'Volume (1 = original)', t: 'num', step: 0.05, min: 0, max: 3 }, c, 'vol', () => { agendarSalvar(); }));
      const info = document.createElement('div'); info.className = 'dica'; info.textContent = `Arquivo: ${c.arq}  ·  trecho a partir de ${(c.in || 0).toFixed(2)} s de ${(c.total || 0).toFixed(2)} s`; I.appendChild(info);
      if (c.texto != null) {
        I.appendChild(campo({ r: 'Texto da narração', t: 'area' }, c, 'texto', () => { listaNarracoes(); agendarSalvar(); }));
        const b = document.createElement('button'); b.textContent = 'Regerar áudio deste texto'; b.style.marginTop = '8px';
        b.onclick = async () => {
          b.disabled = true; b.textContent = 'Gerando…';
          try {
            const r = await api('/api/lr/narracao', { nome: E.nome, texto: c.texto, voz: c.voz, vel: c.vel });
            snap(); c.arq = r.arq; c.total = r.dur; c.in = 0; c.dur = r.dur; delete E.picos[r.arq]; tlRender(); setT(E.t); agendarSalvar(); inspetor();
          } catch (e) { aviso(e.message, true); b.disabled = false; b.textContent = 'Regerar áudio deste texto'; }
        };
        I.appendChild(b);
      }
      return;
    }
    if (!LR.animado(c)) {
      linha(campo({ r: 'Posição x (px)', t: 'num', step: 10 }, c, 'x', geral), campo({ r: 'Posição y (px)', t: 'num', step: 10 }, c, 'y', geral));
      linha(campo({ r: 'Escala (zoom)', t: 'num', step: 0.05, min: 0.05, max: 20 }, c, 'escala', geral), campo({ r: 'Giro (graus)', t: 'num', step: 5, pad: 0 }, c, 'rot', geral));
      linha(campo({ r: 'Opacidade (0 a 1)', t: 'num', step: 0.05, min: 0, max: 1, pad: 1 }, c, 'opac', geral), campo({ r: 'Desfoque (px)', t: 'num', step: 1, min: 0, max: 60, pad: 0 }, c, 'blur', geral));
    }
    if (c.tipo === 'video' && LR.blocoLayout) LR.blocoLayout(I, c);
    blocoAnimacao(I, c);
    const fc = document.createElement('div'); fc.className = 'fila'; fc.innerHTML = '<span class="dica" style="align-self:center">Camada:</span>';
    for (const [rot, dir, tt] of [['⤒', 'frente', 'Trazer para a frente'], ['▲', 'sobe', 'Subir uma camada'], ['▼', 'desce', 'Descer uma camada'], ['⤓', 'tras', 'Enviar para trás']]) {
      const bt = document.createElement('button'); bt.textContent = rot; bt.title = tt; bt.onclick = () => camadaMover(c, dir); fc.appendChild(bt);
    }
    I.appendChild(fc);
    if (d.campos.length) { const h = document.createElement('h4'); h.textContent = 'Propriedades'; I.appendChild(h); }
    const aoParam = () => { E.cena.atualizar(c); marcarSel(); setT(E.t); tlRender(); agendarSalvar(); };
    if (d.alcas) { const dd = document.createElement('div'); dd.className = 'dica'; dd.textContent = 'Com o clipe selecionado, arraste as bolinhas laranja no palco para mexer nos extremos (as vazadas são o ponto de partida da animação).'; I.appendChild(dd); }
    const defs = d.campos.filter((df) => !df.se || df.se(c.params));
    const travados = LR.parGravados(c);
    const mk = (df) => {
      const w = campo(df, c.params, df.k, () => { aoParam(); if (df.rec) inspetor(); });
      if (travados.includes(df.k)) { const i = w.querySelector('input, select'); i.disabled = true; i.value = Math.round(LR.parEm(c, E.t - c.ini)[df.k] * 1000) / 1000; w.title = 'Este valor está gravado em quadros-chave: edite em “Extremos gravados”.'; }
      return w;
    };
    for (let i = 0; i < defs.length; i++) {
      const df = defs[i];
      if (df.t === 'tit') { const h = document.createElement('h4'); h.textContent = df.r; I.appendChild(h); continue; }
      if (df.lin && defs[i + 1] && defs[i + 1].lin === df.lin) { const g = document.createElement('div'); g.className = 'grade2'; g.appendChild(mk(df)); g.appendChild(mk(defs[i + 1])); I.appendChild(g); i++; }
      else I.appendChild(mk(df));
    }
    blocoEfeitos(I, c);
    const dica = document.createElement('div'); dica.className = 'dica'; dica.style.marginTop = '10px';
    dica.textContent = d.manim === false ? 'Mídia: no modo Manim é composta pelo ffmpeg (com efeitos, pelo Chromium).' : d.manim == null ? 'No modo Manim este elemento é desenhado pelo Chromium com fundo transparente e composto pelo ffmpeg.' : 'Funções: use x, sin, cos, tan, exp, ln, sqrt, abs, pi, e e ^ para potência (ex.: x^2*sin(x)).';
    I.appendChild(dica);
  }

  /** lista editável de quadros-chave (do clipe ou da câmera) */
  function tabelaChaves(I, chaves, campos, deslocT, aoMudar, aoApagar) {
    const lista = document.createElement('div'); lista.className = 'kf-lista';
    chaves.forEach((k, i) => {
      const li = document.createElement('div'); li.className = 'kf-item' + (Math.abs(E.t - (deslocT + k.t)) < tol() ? ' atual' : '');
      li.innerHTML = `<div class="kf-cab"><button type="button" class="kf-ir" title="Ir para este instante">◆ ${k.t.toFixed(2)} s</button>${i ? `<select class="kf-ritmo" title="Como o movimento chega nesta chave">${Object.keys(LR.RITMOS).map((r) => `<option ${(k.ease || 'suave') === r ? 'selected' : ''}>${r}</option>`).join('')}</select>` : '<span class="dica">estado inicial</span>'}<button type="button" class="kf-x" title="Apagar este quadro-chave">✕</button></div>
        <div class="kf-campos">${campos.map(([p, rot, passo, pad]) => `<label>${rot}<input type="number" step="${passo}" data-p="${p}" value="${Math.round((k[p] == null ? pad : k[p]) * 1000) / 1000}"></label>`).join('')}</div>`;
      li.querySelector('.kf-ir').onclick = () => { parar(); setT(deslocT + k.t); inspetor(); };
      li.querySelector('.kf-x').onclick = () => { snap(); aoApagar(i); aoMudar(true); };
      const sel = li.querySelector('.kf-ritmo'); if (sel) sel.onchange = () => { snap(); k.ease = sel.value; aoMudar(false); };
      li.querySelectorAll('input').forEach((inp) => { inp.onchange = () => { const v = parseFloat(inp.value); if (!isFinite(v)) return; snap(); k[inp.dataset.p] = v; aoMudar(false); }; });
      lista.appendChild(li);
    });
    I.appendChild(lista);
  }
  function blocoAnimacao(I, c) {
    const h = document.createElement('h4'); h.textContent = 'Animação (gravação)'; I.appendChild(h);
    const f = document.createElement('div'); f.className = 'fila'; f.innerHTML = `<button type="button" id="an-gravar">${E.gravando ? '■ Parar gravação' : '● Gravar movimento'}</button><button type="button" id="an-chave">◆ Chave aqui</button>${LR.animado(c) ? '<button type="button" id="an-limpa" title="Apaga todos os quadros-chave (o objeto fica como está no cursor)">Limpar</button>' : ''}`; I.appendChild(f);
    f.querySelector('#an-gravar').onclick = () => { alternaGravar(); inspetor(); }; f.querySelector('#an-chave').onclick = marcaChave;
    const lim = f.querySelector('#an-limpa'); if (lim) lim.onclick = () => { snap(); const s = LR.estadoEm(c, Math.max(0, Math.min(c.dur, E.t - c.ini))); Object.assign(c, s); delete c.chaves; tlRender(); inspetor(); setT(E.t); agendarSalvar(); };
    if (LR.temAnimacao(c) || E.areaAnim) {
      const cc = document.createElement('div'); cc.className = 'fila';
      cc.innerHTML = (LR.temAnimacao(c) ? '<button type="button" id="an-copia" title="Copia o movimento, a cor e os extremos gravados (Ctrl+Shift+C)">Copiar animação</button>' : '') + (E.areaAnim ? '<button type="button" id="an-cola" title="Cola neste clipe a animação copiada (Ctrl+Shift+V)">Colar animação</button>' : '');
      I.appendChild(cc);
      const co = cc.querySelector('#an-copia'); if (co) co.onclick = () => copiarAnim(c);
      const cl = cc.querySelector('#an-cola');
      if (cl) {
        cl.onclick = () => colarAnim(c);
        const rel = document.createElement('label'); rel.className = 'radio'; rel.innerHTML = `<input type="checkbox" ${E.colaNoLugar ? '' : 'checked'}> Ao colar, o objeto continua onde está`; rel.querySelector('input').onchange = (ev) => { E.colaNoLugar = !ev.target.checked; }; I.appendChild(rel);
      }
    }
    if (LR.temPar(c)) {
      const hp = document.createElement('h4'); hp.textContent = 'Extremos gravados'; I.appendChild(hp);
      const fp = document.createElement('div'); fp.className = 'fila'; fp.innerHTML = '<button type="button" title="Apaga as chaves dos extremos (ficam como estão no cursor)">Limpar extremos</button>';
      fp.querySelector('button').onclick = () => { snap(); const agora = LR.parEm(c, Math.max(0, Math.min(c.dur, E.t - c.ini))); LR.parGravados(c).forEach((p) => { c.params[p] = agora[p]; }); delete c.chavesPar; tlRender(); inspetor(); setT(E.t); agendarSalvar(); };
      I.appendChild(fp);
      const defs = LR.registro[c.tipo].campos;
      tabelaChaves(I, c.chavesPar, LR.parGravados(c).map((p) => { const df = defs.find((q) => q.k === p) || {}; return [p, p, df.step || 1, +c.params[p]]; }), c.ini,
        (refaz) => { if (c.chavesPar && !c.chavesPar.length) delete c.chavesPar; setT(E.t); tlRender(); if (refaz) inspetor(); agendarSalvar(); }, (i) => c.chavesPar.splice(i, 1));
    }
    if (!LR.animado(c)) { const d = document.createElement('div'); d.className = 'dica'; d.textContent = 'Ligue ● Gravar (tecla G), leve o cursor a outro instante e mova, amplie ou gire o objeto: o movimento entre o estado inicial e o novo é criado sozinho. Repita em quantos pontos quiser.'; I.appendChild(d); return; }
    const cv = document.createElement('label'); cv.className = 'radio'; cv.innerHTML = `<input type="checkbox" ${c.curva ? 'checked' : ''}> Trajeto curvo (passa suave pelos pontos)`; cv.querySelector('input').onchange = (ev) => { snap(); c.curva = ev.target.checked; setT(E.t); agendarSalvar(); }; I.appendChild(cv);
    const b = LR.estadoBase(c);
    tabelaChaves(I, c.chaves, [['x', 'x', 10, b.x], ['y', 'y', 10, b.y], ['escala', 'zoom', 0.05, b.escala], ['rot', 'giro°', 5, b.rot], ['opac', 'opac.', 0.05, b.opac], ['blur', 'desf.', 1, b.blur]], c.ini,
      (refaz) => { if (c.chaves && !c.chaves.length) delete c.chaves; setT(E.t); tlRender(); if (refaz) inspetor(); agendarSalvar(); }, (i) => c.chaves.splice(i, 1));
  }
  function copiarAnim(c) {
    const a = c && LR.ehVisual(c) ? LR.copiaAnim(c) : null;
    if (!a) return aviso('Selecione um clipe com animação gravada para copiar.', true);
    E.areaAnim = a; inspetor(); aviso('Animação copiada. Selecione outro clipe e cole (Ctrl+Shift+V).');
  }
  function colarAnim(c) {
    if (!E.areaAnim) return aviso('Nenhuma animação copiada (Ctrl+Shift+C num clipe animado).', true);
    if (!c || !LR.ehVisual(c)) return aviso('Selecione o clipe que vai receber a animação.', true);
    parar(); snap(); const avisos = LR.colaAnim(c, E.areaAnim, !E.colaNoLugar);
    if (!LR.TRILHAS_CHAVE.some((n) => E.areaAnim[n] && (n !== 'chavesPar' || !avisos.some((v) => v.startsWith('os extremos'))))) { E.hist.pop(); return aviso('Nada foi colado: ' + avisos.filter((v) => v.startsWith('os extremos')).join('') + '.', true); }
    tlRender(); inspetor(); setT(E.t); agendarSalvar();
    aviso('Animação colada' + (avisos.length ? ': ' + avisos.join('; ') + '.' : '.'), avisos.length > 0);
  }
  function blocoCamera(I) {
    const h = document.createElement('h4'); h.textContent = 'Câmera (zoom da cena toda)'; I.appendChild(h);
    if (!LR.camAnimada(E.proj)) { const d = document.createElement('div'); d.className = 'dica'; d.textContent = 'Com ● Gravar ligado e nada selecionado, use a roda do mouse no palco (zoom; com Shift, giro) ou arraste o fundo (deslocar), em instantes diferentes.'; I.appendChild(d); return; }
    const f = document.createElement('div'); f.className = 'fila'; f.innerHTML = '<button type="button">Limpar câmera</button>'; f.querySelector('button').onclick = () => { snap(); delete E.proj.camera; setT(E.t); inspetor(); agendarSalvar(); }; I.appendChild(f);
    tabelaChaves(I, E.proj.camera.chaves, [['z', 'zoom', 0.05, 1], ['x', 'x', 10, 0], ['y', 'y', 10, 0], ['r', 'giro°', 3, 0]], 0,
      (refaz) => { if (E.proj.camera && !E.proj.camera.chaves.length) delete E.proj.camera; setT(E.t); if (refaz) inspetor(); agendarSalvar(); }, (i) => E.proj.camera.chaves.splice(i, 1));
  }

  /* ================= camadas, efeitos, fundo ================= */
  function camadaMover(c, dir) {
    snap();
    const L = LR.visuais(E.proj), i = L.indexOf(c); L.splice(i, 1);
    const n = dir === 'frente' ? L.length : dir === 'tras' ? 0 : dir === 'sobe' ? Math.min(L.length, i + 1) : Math.max(0, i - 1);
    L.splice(n, 0, c); L.forEach((o, k) => { o.camada = k; });
    montarCena(); camadasLista(); agendarSalvar(); setT(E.t);
  }
  function camadasLista() {
    const L = $('#cam-lista'); if (!E.proj || !L) return;
    const vs = LR.visuais(E.proj).reverse();
    L.innerHTML = vs.length ? vs.map((c) => `<div class="cam-item ${LR.org.tem(c.id) ? 'sel' : ''}" data-id="${c.id}"><span class="t">${esc(rotuloClipe(c))}</span><button data-d="trava" title="Bloquear ou destravar">${c.trava ? '🔒' : '🔓'}</button><button data-d="sobe" title="Subir">▲</button><button data-d="desce" title="Descer">▼</button></div>`).join('') : '<div class="dica">Nenhum elemento visual.</div>';
    $$('.cam-item', L).forEach((n) => {
      n.onclick = (e) => { const b = e.target.closest('button'); const c = clipe(n.dataset.id); if (b && b.dataset.d === 'trava') LR.org.travar([c]); else if (b) camadaMover(c, b.dataset.d); else if (e.ctrlKey || e.metaKey || e.shiftKey) LR.org.alterna(c.id); else selecionar(c.id); };
    });
  }
  function blocoEfeitos(I, c) {
    c.fx = Object.assign({}, LR.FX_PAD, c.fx || {});
    const det = document.createElement('details'); det.open = LR.fxAtivo(c) || !!E.gravando || !!E.fxAberto; det.ontoggle = () => { E.fxAberto = det.open; }; det.innerHTML = '<summary>Efeitos e transições do clipe</summary>';
    const aoFx = () => { setT(E.t); agendarSalvar(); };
    const rapido = document.createElement('div'); rapido.className = 'fila';
    for (const [rot, v] of [['Entrada suave', { entrada: 'fade', dEnt: 0.6 }], ['Entrada + saída', { entrada: 'fade', dEnt: 0.6, saida: 'fade', dSai: 0.6 }], ['Deslizar', { entrada: 'deslizar da esquerda', dEnt: 0.7, saida: 'deslizar da direita', dSai: 0.7 }], ['✨ Brilho', { luz: 22 }], ['Limpar tudo', { ...LR.FX_PAD }]]) {
      const b = document.createElement('button'); b.textContent = rot; b.onclick = () => { snap(); Object.assign(c.fx, v); if (rot === 'Limpar tudo') delete c.chavesCor; tlRender(); inspetor(); aoFx(); }; rapido.appendChild(b);
    }
    det.appendChild(rapido);
    /* cor ao longo do tempo: com chaves de cor (ou gravando), os campos de cor mostram e escrevem o valor do instante do cursor */
    const tlCor = () => Math.max(0, Math.min(c.dur, E.t - c.ini));
    const cores = LR.corEm(c, tlCor()); LR.PROPS_COR.forEach((p) => { cores[p] = Math.round(cores[p] * 1000) / 1000; });
    const chaveCor = (novos) => { c.chavesCor = c.chavesCor || []; const tl = tlCor(); LR.poeChave(c.chavesCor, tl, Object.assign(LR.corEm(c, tl), novos), LR.corBase(c), tol()); };
    const fk = document.createElement('div'); fk.className = 'fila'; fk.innerHTML = '<button type="button" class="cor-chave" title="Guarda a cor deste instante num quadro-chave">◆ Chave de cor aqui</button>' + (LR.temCor(c) ? '<button type="button" class="cor-limpa" title="Apaga as chaves de cor (a cor fica como está no cursor)">Limpar chaves de cor</button>' : ''); det.appendChild(fk);
    fk.querySelector('.cor-chave').onclick = () => { if (E.t < c.ini - 1e-6 || E.t > c.ini + c.dur + 1e-6) return aviso('Coloque o cursor dentro do clipe.', true); snap(); chaveCor({}); tlRender(); inspetor(); aoFx(); };
    const lc = fk.querySelector('.cor-limpa'); if (lc) lc.onclick = () => { snap(); Object.assign(c.fx, LR.corEm(c, tlCor())); delete c.chavesCor; tlRender(); inspetor(); aoFx(); };
    const dc = document.createElement('div'); dc.className = 'dica'; dc.textContent = LR.temCor(c) ? 'Cor animada: mudar brilho, contraste, saturação, matiz, cinza, sépia, inverter ou sombra cria ou altera a chave no instante do cursor.' : 'Para a cor mudar com o tempo: leve o cursor a um instante, clique em “Chave de cor”, vá a outro instante e mude um efeito de cor.'; det.appendChild(dc);
    if (LR.temCor(c)) {
      tabelaChaves(det, c.chavesCor, [['brilho', 'brilho', 0.1, 1], ['contraste', 'contr.', 0.1, 1], ['satur', 'satur.', 0.1, 1], ['matiz', 'matiz°', 10, 0], ['cinza', 'cinza', 0.1, 0], ['sepia', 'sépia', 0.1, 0], ['inverter', 'inverter', 0.1, 0], ['sombra', 'sombra', 2, 0]], c.ini,
        (refaz) => { if (c.chavesCor && !c.chavesCor.length) delete c.chavesCor; tlRender(); if (refaz) inspetor(); aoFx(); }, (i) => c.chavesCor.splice(i, 1));
    }
    const L = (def) => {
      if (!LR.PROPS_COR.includes(def.k)) return campo(def, c.fx, def.k, aoFx);
      const w = campo(def, cores, def.k, () => {
        if (LR.temCor(c) || E.gravando) { const eraSem = !LR.temCor(c); chaveCor({ [def.k]: cores[def.k] }); tlRender(); if (eraSem) aviso('Cor gravada em quadro-chave.'); }
        else c.fx[def.k] = cores[def.k];
        aoFx();
      });
      return w;
    };
    const par = (a, b) => { const g = document.createElement('div'); g.className = 'grade2'; g.appendChild(L(a)); g.appendChild(L(b)); det.appendChild(g); };
    par({ k: 'entrada', r: 'Entrada', t: 'sel', op: LR.FX_ENTRADAS }, { k: 'dEnt', r: 'Duração (s)', t: 'num', step: 0.1, min: 0.1 });
    par({ k: 'saida', r: 'Saída', t: 'sel', op: LR.FX_ENTRADAS }, { k: 'dSai', r: 'Duração (s)', t: 'num', step: 0.1, min: 0.1 });
    det.appendChild(L({ k: 'laco', r: 'Movimento contínuo', t: 'sel', op: LR.FX_LACOS }));
    par({ k: 'opac', r: 'Opacidade', t: 'num', step: 0.05, min: 0, max: 1 }, { k: 'giro', r: 'Rotação (°)', t: 'num', step: 5 });
    par({ k: 'blur', r: 'Desfoque (px)', t: 'num', step: 1, min: 0, max: 60 }, { k: 'sombra', r: 'Sombra (px)', t: 'num', step: 2, min: 0, max: 80 });
    par({ k: 'luz', r: 'Brilho luminoso (px)', t: 'num', step: 2, min: 0, max: 90 }, { k: 'luzCor', r: 'Cor da luz', t: 'cor', pad: LR.corDaLuz(c) });
    par({ k: 'brilho', r: 'Claridade', t: 'num', step: 0.1, min: 0, max: 4 }, { k: 'contraste', r: 'Contraste', t: 'num', step: 0.1, min: 0, max: 4 });
    par({ k: 'satur', r: 'Saturação', t: 'num', step: 0.1, min: 0, max: 4 }, { k: 'matiz', r: 'Matiz (°)', t: 'num', step: 10, min: -360, max: 360 });
    par({ k: 'cinza', r: 'Tons de cinza', t: 'num', step: 0.1, min: 0, max: 1 }, { k: 'sepia', r: 'Sépia', t: 'num', step: 0.1, min: 0, max: 1 });
    det.appendChild(L({ k: 'inverter', r: 'Inverter cores', t: 'num', step: 0.1, min: 0, max: 1 }));
    I.appendChild(det);
  }
  async function fundoUI(I) {
    const p = E.proj, C = $('#pj-fcores', I), A = $('#pj-farq', I), T = $('#pj-ftipo', I);
    T.value = p.fundoTipo;
    const refaz = () => { montarCena(); agendarSalvar(); };
    const desenha = async () => {
      C.innerHTML = ''; A.innerHTML = '';
      const cp = (def) => { C.appendChild(campo(def, p, def.k, refaz)); };
      cp({ k: 'fundo', r: p.fundoTipo === 'gradiente' ? 'Cor 1' : 'Cor de fundo', t: 'cor' });
      if (p.fundoTipo === 'gradiente') {
        cp({ k: 'fundo2', r: 'Cor 2', t: 'cor' }); cp({ k: 'fundoAngulo', r: 'Ângulo (°)', t: 'num', step: 15, min: 0, max: 360 });
        const t3 = document.createElement('label'); t3.innerHTML = '<input type="checkbox" style="width:auto"> Usar 3ª cor'; const cb = $('input', t3); cb.checked = !!p.fundo3;
        cb.onchange = () => { p.fundo3 = cb.checked ? (p.fundo3 || '#0b0f1a') : ''; desenha(); refaz(); }; C.appendChild(t3);
        if (p.fundo3) cp({ k: 'fundo3', r: 'Cor 3', t: 'cor' });
      }
      if (p.fundoTipo === 'imagem' || p.fundoTipo === 'video') {
        let arv = []; try { arv = await api('/api/lr/arvore?nome=' + enc(E.nome)); } catch (e) { /* sem lista */ }
        const ext = p.fundoTipo === 'imagem' ? EXT_IMG : EXT_VID, ops = arv.filter((n) => !n.dir && ext.includes(extDe(n.rel))).map((n) => n.rel);
        const l = document.createElement('label'); l.textContent = 'Arquivo (arraste do Windows ou da guia Pastas)';
        const sel = document.createElement('select'); sel.innerHTML = '<option value="">— nenhum —</option>' + ops.map((o) => `<option ${o === p.fundoArq ? 'selected' : ''}>${esc(o)}</option>`).join('');
        sel.onchange = () => { p.fundoArq = sel.value; refaz(); }; l.appendChild(sel); A.appendChild(l);
        A.appendChild(campo({ k: 'fundoAjuste', r: 'Ajuste', t: 'sel', op: ['cobrir', 'conter'] }, p, 'fundoAjuste', refaz));
      }
    };
    T.onchange = () => { p.fundoTipo = T.value; desenha(); refaz(); };
    desenha();
  }

  /* ================= abas ================= */
  function irAba(a) {
    $$('#abas button').forEach((b) => b.classList.toggle('ativa', b.dataset.aba === a));
    $$('.aba').forEach((s) => s.classList.toggle('ativa', s.id === 'aba-' + a));
    if (a !== 'editor') parar();
    if (a === 'editor') setTimeout(ajustarPalco, 0);
    if (a === 'codigo') abrirCodigo(E.cod);
  }
  const CODIGOS = [['project', 'project.json', 'O projeto (editável): trilhas, clipes e parâmetros.'], ['manim', 'Cena Manim (cenas.py)', 'Gerado da linha do tempo; é o que o modo Manim renderiza.'],
    ['elementos', 'Biblioteca (elementos.js)', 'Como cada elemento é desenhado no HTML (só leitura).'], ['cena', 'Palco (cena.js)', 'Monta e desenha a cena em cada instante (só leitura).']];
  async function abrirCodigo(qual) {
    E.cod = qual;
    $('#cod-lista').innerHTML = CODIGOS.map(([k, n]) => `<div class="item-lista ${k === qual ? 'sel' : ''}" data-k="${k}">${n}</div>`).join('');
    $$('#cod-lista .item-lista').forEach((n) => (n.onclick = () => abrirCodigo(n.dataset.k)));
    const [, nome, dica] = CODIGOS.find((c) => c[0] === qual);
    $('#cod-titulo').textContent = nome; $('#cod-dica').textContent = dica;
    const ta = $('#cod-texto'); ta.readOnly = qual !== 'project'; $('#cod-aplicar').hidden = qual !== 'project';
    ta.dataset.lang = qual === 'project' ? 'json' : qual === 'manim' ? 'py' : 'js'; if (window.WTeXLing) window.WTeXLing.liga(ta, 'json');          // realce com as cores do WTeX
    if (qual === 'project') ta.value = JSON.stringify(E.proj, null, 1);
    else if (qual === 'manim') ta.value = await (await fetch('/api/lr/manim_codigo?nome=' + enc(E.nome))).text();
    else ta.value = await (await fetch(`/lr/app/${qual === 'elementos' ? 'elementos.js' : 'cena.js'}`)).text();
  }
  $('#cod-aplicar').onclick = () => {
    try { const p = JSON.parse($('#cod-texto').value); normalizar(p); snap(); E.proj = p; E.sel = null; montarCena(); tlRender(); inspetor(); agendarSalvar(); aviso('Projeto aplicado.'); }
    catch (e) { aviso('JSON inválido: ' + e.message, true); }
  };
  $('#cod-copiar').onclick = () => { navigator.clipboard.writeText($('#cod-texto').value).then(() => aviso('Copiado.')); };

  /* ================= pastas ================= */
  const EXT_IMG = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg'], EXT_VID = ['mp4', 'webm', 'mov', 'mkv'], EXT_AUD = ['wav', 'mp3', 'ogg', 'm4a', 'flac'], EXT_TXT = ['json', 'py', 'txt', 'md', 'js', 'tex', 'css', 'html'];
  const extDe = (rel) => (rel.split('.').pop() || '').toLowerCase();
  async function pastasRender() {
    if (!E.nome) return;
    const arv = await api('/api/lr/arvore?nome=' + enc(E.nome));
    const vis = arv.filter((n) => { const partes = n.rel.split('/'); for (let i = 1; i < partes.length; i++) if (E.pastas.fechadas.has(partes.slice(0, i).join('/'))) return false; return !n.rel.split('/').pop().startsWith('.'); });
    $('#p-arvore').innerHTML = `<div class="no" data-rel="" style="font-weight:700">📁 ${esc(E.nome)}</div>` + vis.map((n) => {
      const prof = n.rel.split('/').length, nome = n.rel.split('/').pop();
      const ic = n.dir ? (E.pastas.fechadas.has(n.rel) ? '▸ 📁' : '▾ 📂') : EXT_IMG.includes(extDe(n.rel)) ? '🖼' : EXT_AUD.includes(extDe(n.rel)) ? '♪' : EXT_VID.includes(extDe(n.rel)) ? '🎞' : '📄';
      return `<div class="no ${n.rel === E.pastas.sel ? 'sel' : ''}" data-rel="${esc(n.rel)}" data-dir="${n.dir ? 1 : 0}" style="padding-left:${6 + prof * 14}px">${ic} ${esc(nome)}<span class="tam">${n.dir ? '' : (n.tam / 1024 < 1024 ? (n.tam / 1024).toFixed(0) + ' KB' : (n.tam / 1048576).toFixed(1) + ' MB')}</span></div>`;
    }).join('');
    $$('#p-arvore .no').forEach((n) => {
      n.onclick = () => {
        const rel = n.dataset.rel; if (!rel) return;
        if (n.dataset.dir === '1') { E.pastas.fechadas.has(rel) ? E.pastas.fechadas.delete(rel) : E.pastas.fechadas.add(rel); pastasRender(); }
        else previsualizar(rel);
      };
      const rel = n.dataset.rel, ext = extDe(rel || '');
      if (n.dataset.dir === '0' && (EXT_IMG.includes(ext) || EXT_VID.includes(ext) || EXT_AUD.includes(ext))) {
        n.draggable = true;
        n.ondragstart = (e) => { e.dataTransfer.setData('application/x-lrender', rel); e.dataTransfer.effectAllowed = 'copy'; };
        n.ondblclick = () => adicionarMidia(rel);
      }
    });
  }
  async function previsualizar(rel) {
    E.pastas.sel = rel; $$('#p-arvore .no').forEach((n) => n.classList.toggle('sel', n.dataset.rel === rel));
    const ext = extDe(rel), url = urlP(rel), P = $('#p-previa');
    const midia = EXT_IMG.includes(ext) || EXT_VID.includes(ext) || EXT_AUD.includes(ext);
    $('#p-add').hidden = !midia; $('#p-ext').hidden = false;
    if (EXT_IMG.includes(ext)) P.innerHTML = `<img src="${url}">`;
    else if (EXT_VID.includes(ext)) P.innerHTML = `<video src="${url}" controls></video>`;
    else if (EXT_AUD.includes(ext)) P.innerHTML = `<audio src="${url}" controls></audio>`;
    else if (EXT_TXT.includes(ext)) { const t = await (await fetch(url)).text(); P.innerHTML = '<pre></pre>'; $('pre', P).textContent = t.length > 200000 ? t.slice(0, 200000) + '\n…' : t; }
    else P.innerHTML = '<div class="dica">Sem prévia para este tipo de arquivo.</div>';
  }
  async function adicionarMidia(rel, op) {
    op = op || {};
    const ext = extDe(rel), url = urlP(rel), tr0 = op.trilha && trilha(op.trilha);
    const tv = tr0 && tr0.tipo === 'video' ? tr0 : E.proj.trilhas.find((t) => t.tipo === 'video'), ta = tr0 && tr0.tipo === 'audio' ? tr0 : E.proj.trilhas.filter((t) => t.tipo === 'audio').pop();
    const ini = op.ini != null ? Math.max(0, Math.round(op.ini * 100) / 100) : Math.round(E.t * 100) / 100;
    if (EXT_AUD.includes(ext)) {
      const a = new Audio(url); await new Promise((ok) => { a.onloadedmetadata = ok; a.onerror = ok; });
      const dur = isFinite(a.duration) ? a.duration : 5;
      inserir({ id: 'c' + Math.random().toString(36).slice(2, 8), trilha: ta.id, tipo: 'audio', ini, dur, total: dur, in: 0, vol: 1, arq: rel, x: 0, y: 0, escala: 1, params: {} });
    } else if (ext === 'gif') {
      try {
        const g = await api(`/api/lr/gif?nome=${enc(E.nome)}&arq=${enc(rel)}`), v = document.createElement('video'); v.src = urlP(g.arq); v.preload = 'metadata'; await new Promise((ok) => { v.onloadedmetadata = ok; v.onerror = ok; });
        const es = Math.min(2, (0.6 * E.proj.largura) / (v.videoWidth || 1), (0.6 * E.proj.altura) / (v.videoHeight || 1));
        const c = LR.novoClipe('video', tv.id, ini, { arq: g.arq, dur: Math.max(g.dur, 0.5) * 2, total: g.dur, in: 0, escala: +es.toFixed(3) }); c.params.repetir = 'sim';
        inserir(c); aviso('GIF convertido para vídeo (repete em laço).');
      } catch (e) { aviso(e.message, true); }
    } else if (ext === 'svg' && await fetch(url).then((r) => r.text()).then((x) => x.includes('class="traco"')).catch(() => false)) {
      inserir(LR.novoClipe('diagrama', tv.id, ini, { arq: rel, escala: 0.8 })); aviso('Diagrama do TexAnalyst: escolha o efeito das setas no painel ao lado.');
    } else if (EXT_IMG.includes(ext)) {
      const im = new Image(); im.src = url; await new Promise((ok) => { im.onload = ok; im.onerror = ok; });
      const es = Math.min(1, (0.8 * E.proj.largura) / (im.naturalWidth || 1), (0.8 * E.proj.altura) / (im.naturalHeight || 1));
      inserir(LR.novoClipe('imagem', tv.id, ini, { arq: rel, escala: +es.toFixed(3) }));
    } else if (EXT_VID.includes(ext)) {
      const v = document.createElement('video'); v.src = url; v.preload = 'metadata'; await new Promise((ok) => { v.onloadedmetadata = ok; v.onerror = ok; });
      const dur = isFinite(v.duration) ? v.duration : 5, es = Math.min(1, (0.9 * E.proj.largura) / (v.videoWidth || 1), (0.9 * E.proj.altura) / (v.videoHeight || 1));
      inserir(LR.novoClipe('video', tv.id, ini, { arq: rel, dur, total: dur, in: 0, escala: +es.toFixed(3), nat: [v.videoWidth || 0, v.videoHeight || 0] }));
    }
  }
  $('#p-add').onclick = () => E.pastas.sel && adicionarMidia(E.pastas.sel);
  $('#p-ext').onclick = () => E.pastas.sel && api('/api/lr/abrir', { nome: E.nome, rel: E.pastas.sel });
  $('#p-abrir').onclick = () => api('/api/lr/abrir', { nome: E.nome, rel: '.' });
  $('#p-atualizar').onclick = pastasRender;
  $('#p-importar').onclick = () => $('#p-arquivo').click();
  async function importarArquivos(files) {
    const dests = [];
    for (const f of files) {
      const ext = extDe(f.name), pasta = EXT_AUD.includes(ext) ? 'audio' : 'media', dest = `${pasta}/${f.name}`;
      try { await fetch(`/api/lr/upload?nome=${enc(E.nome)}&dest=${enc(dest)}`, { method: 'POST', body: f }); dests.push(dest); aviso('Importado: ' + dest); } catch (er) { aviso(er.message, true); }
    }
    pastasRender(); return dests;
  }
  $('#p-arquivo').onchange = async (e) => { const arqs = [...e.target.files]; e.target.value = ''; if (E.importandoDaAba) { E.importandoDaAba = false; for (const d of await importarArquivos(arqs)) await adicionarMidia(d, {}); } else await importarArquivos(arqs); };
  $('#el-importar').onclick = () => { E.importandoDaAba = true; $('#p-arquivo').click(); };
  /* soltar: do painel Pastas (ou do Windows) no palco ou na linha do tempo; arquivos do Windows também no painel */
  async function soltar(e, ondeTl) {
    e.preventDefault(); $$('.alvo-solta').forEach((n) => n.classList.remove('alvo-solta'));
    let op = {};
    if (ondeTl) {
      const I = $('#tl-interno'), f = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.classList && n.classList.contains('faixa'));
      op.ini = (e.clientX - I.getBoundingClientRect().left) / E.zoom; if (f) op.trilha = f.dataset.id;
    }
    const rel = e.dataTransfer.getData('application/x-lrender');
    if (rel) return adicionarMidia(rel, op);
    const arqs = [...(e.dataTransfer.files || [])]; if (!arqs.length) return;
    for (const d of await importarArquivos(arqs)) await adicionarMidia(d, op);
  }
  const aceita = (e, n) => { if ([...e.dataTransfer.types].some((t) => t === 'application/x-lrender' || t === 'Files')) { e.preventDefault(); n.classList.add('alvo-solta'); } };
  for (const [sel, tl] of [['#previa-wrap', false], ['#tl-rolagem', true]]) {
    const n = $(sel); n.ondragover = (e) => aceita(e, n); n.ondragleave = () => n.classList.remove('alvo-solta'); n.ondrop = (e) => soltar(e, tl);
  }
  { const n = $('#sub-pastas'); n.ondragover = (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); n.classList.add('alvo-solta'); } }; n.ondragleave = () => n.classList.remove('alvo-solta');
    n.ondrop = (e) => { e.preventDefault(); n.classList.remove('alvo-solta'); importarArquivos([...(e.dataTransfer.files || [])]); }; }

  /* ================= menu ☰ ================= */
  function montarMenu() {
    const M = $('#menu'), itens = [
      ['Novo projeto a partir de modelo…', () => LR.galeriaModelos(novoDeModelo)], ['Novo projeto…', () => $('#btn-novo').click()], ['Abrir a pasta do projeto', () => api('/api/lr/abrir', { nome: E.nome, rel: '.' })], ['Renderizar…', () => $('#btn-render').click()], null,
      ['Desfazer\tCtrl+Z', desfazer], ['Refazer\tCtrl+Y', refazer], ['Dividir no cursor\tS', dividir], ['Duplicar\tCtrl+D', duplicar], ['Apagar\tDel', apagar], null,
      ['Editor', () => irAba('editor')], ['Código', () => irAba('codigo')], null,
      ['Atalhos', () => aviso('Espaço toca · S divide · Ctrl+D duplica · Del apaga · Ctrl+Z/Y desfaz/refaz · Alt = sem ímã · Ctrl+roda = zoom')], null,
      ['Restaurar o projeto Exemplo (modelo original)', async () => { if (!confirm('Volta o projeto "Exemplo" ao modelo original?\nO atual fica guardado como "Exemplo (anterior …)".')) return; try { await api('/api/lr/restaurar_exemplo', {}); location.reload(); } catch (e) { aviso('Não consegui restaurar: ' + e.message); } }],
      ['Restaurar a disposição dos painéis', () => { try { localStorage.removeItem('wtex_lr_layout'); } catch (e) { /* ignora */ } location.reload(); }],
    ];
    M.innerHTML = '';
    for (const it of itens) {
      if (!it) { M.appendChild(Object.assign(document.createElement('hr'))); continue; }
      const [rot, fn] = it, b = document.createElement('button'), [a, k] = rot.split('\t');
      b.innerHTML = `<span>${esc(a)}</span><em>${esc(k || '')}</em>`; b.onclick = () => { M.hidden = true; fn(); }; M.appendChild(b);
    }
    $('#bt-menu').onclick = (e) => { e.stopPropagation(); M.hidden = !M.hidden; };
    document.addEventListener('click', (e) => { if (!M.contains(e.target)) M.hidden = true; });
  }
  montarMenu();

  /* ================= render ================= */
  let jobAtual = null, pollTimer = null;
  /* antes do render: qual motor serve melhor para esta edição (o servidor aplica as mesmas regras do render) */
  let analiseAtual = null, escolheuMotor = false;
  const NOME_MOTOR = { html: 'HTML', manim: 'Manim' }, QUEM = { manim: 'Manim', chromium: 'navegador', ffmpeg: 'montagem (ffmpeg)' };
  /* fórmulas que a prévia (KaTeX) não entende saem erradas no HTML: cada uma é testada de verdade aqui no navegador */
  function formulasQueFalham() {
    const ruins = [];
    for (const c of E.proj.clipes) {
      const p = c.params || {}, pedacos = [];
      if (c.tipo === 'formula') pedacos.push(p.latex);
      if (c.tipo === 'transformar') pedacos.push(p.a, p.b);
      if (c.tipo === 'passos') pedacos.push(...String(p.linhas || '').split('\n').filter((s) => s.trim()));
      if (p.rotulo && c.tipo !== 'audio') pedacos.push(p.rotulo);
      if (c.tipo === 'contador' && p.prefixo) pedacos.push(p.prefixo);
      for (const s of pedacos) {
        try { window.katex.renderToString(String(s || ''), { throwOnError: true, strict: 'ignore' }); }
        catch (e) { ruins.push({ id: c.id, ini: c.ini, erro: String(e.message).replace(/^KaTeX parse error: /, '').slice(0, 110) }); break; }
      }
    }
    return ruins;
  }
  function recomendacao(A) {
    const ruins = formulasQueFalham(); if (!ruins.length) return A;
    const nativas = ruins.every((r) => (A.clipes.find((x) => x.id === r.id) || {}).quem === 'manim');
    const aviso1 = `A prévia não consegue desenhar a fórmula em ${ruins.map((r) => fmt(r.ini)).join(', ')} (${ruins[0].erro}). No HTML ela sai errada.`;
    if (nativas && A.manim_instalado) return { ...A, recomendado: 'manim', empate: false, motivos: [aviso1, 'No Manim a fórmula é compilada pelo LaTeX de verdade, que pode conhecer o comando. Se for erro de digitação, corrija a fórmula. Confira com “Ver o quadro”.'].concat(A.contagem.chromium ? A.motivos : []) };
    return { ...A, alertas: [aviso1 + ' Corrija a fórmula antes de renderizar.'].concat(A.alertas) };
  }
  function mostraAnalise() {
    const A = analiseAtual && recomendacao(analiseAtual), cx = $('#r-analise'); if (!A) { cx.innerHTML = ''; return; }
    const escolhido = $('input[name=modo]:checked').value;
    const lista = A.clipes.map((x) => `<li><b>${esc(x.nome)}</b> <span class="dica">${fmt(x.ini)}</span> — no modo Manim: ${QUEM[x.quem]}${x.porque.length ? ' <span class="dica">(' + esc(x.porque.join('; ')) + ')</span>' : ''}</li>`).join('');
    cx.innerHTML = `<div class="r-rec">${A.empate ? 'Os dois servem · sugestão: ' : 'Recomendado para esta edição: '}<b>${NOME_MOTOR[A.recomendado]}</b></div>
      <ul>${A.motivos.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>${A.alertas.map((m) => `<div class="r-alerta">⚠ ${esc(m)}</div>`).join('')}
      ${escolhido !== A.recomendado && !A.empate ? `<div class="r-alerta">⚠ Você escolheu ${NOME_MOTOR[escolhido]}, que não é o recomendado para esta edição.</div>` : ''}
      <details><summary>Quem desenha cada elemento (${A.contagem.manim} Manim · ${A.contagem.chromium} navegador · ${A.contagem.ffmpeg} ffmpeg)</summary><ul>${lista}</ul></details>`;
  }
  async function analisaRender() {
    $('#r-analise').innerHTML = '<div class="dica">Analisando a edição…</div>';
    try { analiseAtual = await api('/api/lr/analise', { dados: E.proj }); } catch (e) { analiseAtual = null; $('#r-analise').innerHTML = `<div class="dica">Não consegui analisar: ${esc(e.message)}</div>`; return; }
    const rec = recomendacao(analiseAtual).recomendado;
    if (!escolheuMotor) { $(`input[name=modo][value=${rec}]`).checked = true; $('#r-w-l').style.display = rec === 'html' ? '' : 'none'; }
    mostraAnalise();
  }
  /* volume: mede a mistura e avisa antes de renderizar */
  let audioPedido = 0;
  const lu = (v) => (v == null ? '—' : String(v.toFixed(1)).replace('.', ',').replace('-', '−'));
  function avisosDeVolume(r, alvo) {
    if (!r.tem_audio) return { linhas: ['Este projeto não tem áudio: o vídeo sairá mudo.'], alertas: [] };
    const a = r.antes, linhas = [], alertas = [];
    if (a.lufs == null) return { linhas: [], alertas: ['O áudio está mudo (ou quase): confira os clipes e o volume de cada um.'] };
    const juizo = a.lufs < -18 ? 'baixo para a internet' : a.lufs <= -12.5 ? 'na faixa usual da internet' : 'alto para a internet';
    linhas.push(`Volume do projeto: <b>${lu(a.lufs)} LUFS</b> (${juizo}) · pico ${lu(a.pico)} dB`);
    if (a.pico != null && a.pico > -0.5) alertas.push('Os picos encostam no máximo: o som pode distorcer. Abaixe o volume dos clipes mais fortes ou use um dos ajustes.');
    if (alvo && r.depois) {
      linhas.push(`No vídeo: <b>${lu(r.depois.lufs)} LUFS</b> (${r.ganho >= 0 ? '+' : '−'}${lu(Math.abs(r.ganho))} dB) · pico ${lu(r.depois.pico)} dB`);
      if (r.depois.lufs != null && Math.abs(r.depois.lufs - alvo) > 1) alertas.push(`Não deu para chegar a ${lu(alvo)} LUFS sem distorcer ou exagerar no ganho.`);
      if (r.corte > 6) alertas.push(`Os picos precisam ser segurados em até ${lu(r.corte)} dB: o som pode ficar “achatado”. Escolha um alvo mais baixo ou deixe as falas mais parelhas.`);
      if (r.ganho > 20) alertas.push('O ganho é muito grande: o ruído de fundo da gravação também vai aumentar. Vale gravar ou gerar o áudio mais alto.');
    } else if (!alvo) {
      if (a.lufs < -18) alertas.push('Sem ajuste, o vídeo vai soar mais baixo que os outros. Em geral o YouTube abaixa vídeos altos, mas não aumenta os baixos.');
      else if (a.lufs > -12.5) alertas.push('Sem ajuste, o YouTube tende a abaixar este vídeo.');
    }
    return { linhas, alertas };
  }
  async function analisaAudio() {
    const n = ++audioPedido, cx = $('#r-audio'), alvo = +$('#r-volume').value;
    cx.innerHTML = '<div class="dica">Medindo o áudio…</div>';
    let r;
    try { await api('/api/lr/projeto/salvar', { nome: E.nome, dados: E.proj }); r = await api('/api/lr/audio', { nome: E.nome, dados: E.proj, alvo }); }
    catch (e) { if (n === audioPedido) cx.innerHTML = `<div class="r-alerta">Não consegui medir o áudio: ${esc(e.message)}</div>`; return; }
    if (n !== audioPedido) return;
    const { linhas, alertas } = avisosDeVolume(r, alvo);
    cx.innerHTML = linhas.map((x) => `<div>${x}</div>`).join('') + alertas.map((x) => `<div class="r-alerta">⚠ ${esc(x)}</div>`).join('')
      + (r.tem_audio ? '<div class="dica">LUFS é o volume que o ouvido percebe, sem contar os silêncios; quanto mais perto de zero, mais alto. A prévia do editor toca sem este ajuste.</div>' : '');
    $('#r-vol-l').hidden = !r.tem_audio;
  }
  $('#r-volume').onchange = () => { E.proj.volumeAlvo = +$('#r-volume').value; agendarSalvar(); analisaAudio(); };
  $('#btn-render').onclick = () => { parar(); $('#r-fps').value = E.proj.fps; $('#r-resultado').innerHTML = ''; $('#r-log').textContent = ''; $('#r-prog').style.width = '0'; escolheuMotor = false; $('#r-volume').value = String(E.proj.volumeAlvo == null ? -14 : E.proj.volumeAlvo); if (!$('#r-volume').value) $('#r-volume').value = '-14'; $('#r-vol-l').hidden = false; $('#dlg-render').showModal(); analisaRender(); analisaAudio(); };

  /* ---------------- ver só o quadro do cursor, como sai no render em HTML ou com Manim ---------------- */
  const Q = { rodando: false, pedido: 0, job: null, t: 0, modos: null, relogio: 0 };
  const qDur = () => Math.max(1, +E.proj.duracao || Math.max(1, ...E.proj.clipes.map((c) => c.ini + c.dur)));
  const qVisiveis = (t) => E.proj.clipes.filter((c) => c.tipo !== 'audio' && c.ini - 1e-9 <= t && t < c.ini + c.dur - 1e-9);
  function qMostraTempo() {
    $('#q-tempo').textContent = fmt(Q.t) + ' de ' + fmt(qDur()); $('#q-barra').value = Q.t;
  }
  function qAvisa(html) { const a = $('#q-aviso'); a.hidden = !html; a.innerHTML = html || ''; }
  /* um instante em que os elementos já entraram: perto do fim do trecho em que o que está na tela continua visível */
  function qInstanteMelhor() {
    let vis = qVisiveis(Q.t);
    if (!vis.length) { const prox = E.proj.clipes.filter((c) => c.tipo !== 'audio').sort((a, b) => Math.abs(a.ini - Q.t) - Math.abs(b.ini - Q.t))[0]; if (!prox) return null; vis = [prox]; }
    const ini = Math.max(...vis.map((c) => c.ini)), fim = Math.min(...vis.map((c) => c.ini + c.dur));
    return Math.min(qDur() - 0.05, Math.max(0, Math.round((ini + (fim - ini) * 0.75) * 20) / 20));
  }
  function qConfereInstante() {
    if (!qVisiveis(Q.t).length) {
      const m = qInstanteMelhor();
      qAvisa(m === null ? 'O projeto ainda não tem elementos visíveis: adicione um na linha do tempo.' : 'Não há elementos na tela neste instante. <button type="button" data-q-ir>Ir para o elemento mais próximo</button>');
    } else qAvisa('');
  }
  function qVaiPara(t) {
    Q.t = Math.min(qDur() - 0.001, Math.max(0, t)); qMostraTempo(); qConfereInstante();
    if (!Q.rodando && $('#q-imagens figure')) { $$('#q-imagens figure').forEach((f) => f.classList.add('velha')); $('#q-estado').textContent = 'Instante mudado: clique em HTML ou Manim para gerar de novo.'; }
  }
  function abreQuadro() {
    parar(); Q.t = E.t; $('#q-barra').max = qDur(); $('#q-imagens').className = ''; $('#q-estado').textContent = '';
    $('#q-imagens').innerHTML = '<div class="q-vazio">Escolha <b>HTML</b>, <b>Manim</b> ou <b>Comparar os dois</b> para desenhar este instante.</div>';
    $$('#dlg-quadro [data-quadro]').forEach((b) => b.classList.remove('on'));
    qMostraTempo(); qConfereInstante(); $('#dlg-quadro').showModal();
  }
  /* a imagem saiu só com o fundo? (comparação em tamanho reduzido) */
  function qSoFundo(img) {
    try {
      const c = document.createElement('canvas'); c.width = 96; c.height = Math.max(8, Math.round(96 * img.naturalHeight / img.naturalWidth));
      const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
      const d = x.getImageData(0, 0, c.width, c.height).data;
      let min = 255 * 3, max = 0; for (let k = 0; k < d.length; k += 4) { const s = d[k] + d[k + 1] + d[k + 2]; if (s < min) min = s; if (s > max) max = s; }
      return max - min < 18;
    } catch (e) { return false; }
  }
  const qResumoErro = (linhas) => [...linhas].reverse().find((x) => /error|erro|exception|falh|não /i.test(x) && x.trim().length > 8) || linhas[linhas.length - 1] || 'sem detalhes';
  async function umQuadro(modo, t, n) {
    const fig = document.createElement('figure');
    fig.innerHTML = `<figcaption><b>${NOME_MOTOR[modo]}</b><span class="dica q-det"></span></figcaption><div class="q-tela" style="aspect-ratio:${E.proj.largura} / ${E.proj.altura};width:min(100%, calc((96vh - 300px) * ${(E.proj.largura / E.proj.altura).toFixed(4)}))"><div class="q-espera"><span class="q-roda"></span><span class="q-crono">0 s</span></div></div>`;
    $('#q-imagens').appendChild(fig);
    const tela = fig.querySelector('.q-tela'), det = fig.querySelector('.q-det'), t0 = Date.now();
    const crono = () => { const s = Math.round((Date.now() - t0) / 1000), c = fig.querySelector('.q-crono'); if (c) c.textContent = s + ' s' + (modo === 'manim' && s > 5 ? ' · o Manim costuma levar de 10 a 60 s' : ''); };
    clearInterval(Q.relogio); Q.relogio = setInterval(crono, 500);
    const falhou = (resumo, log) => { tela.classList.add('erro'); tela.innerHTML = `<div class="q-erro"><b>Não consegui gerar este quadro.</b><p>${esc(resumo)}</p>${log ? `<details><summary>Ver o registro</summary><pre class="q-log">${esc(log)}</pre></details>` : ''}</div>`; };
    try {
      const r = await api('/api/lr/quadro', { nome: E.nome, modo, t });
      if (r.erro) throw new Error(r.erro);
      if (n !== Q.pedido) { api('/api/lr/render/cancelar', { id: r.id }).catch(() => {}); return false; }
      Q.job = r.id;
      for (;;) {
        await new Promise((ok) => setTimeout(ok, 500));
        const j = await api('/api/lr/render/estado?id=' + r.id);
        if (n !== Q.pedido) return false;
        if (j.estado === 'rodando') continue;
        Q.job = null;
        if (j.estado !== 'pronto') { falhou(qResumoErro(j.log), j.log.slice(-30).join('\n')); return false; }
        const url = urlP(j.arquivo) + '?v=' + r.id, quem = j.log.find((x) => x.startsWith('Quadro Manim em t')) || '';
        const img = new Image(); img.alt = 'Quadro ' + NOME_MOTOR[modo];
        img.onload = () => { if (qSoFundo(img) && qVisiveis(t).length) qAvisa('A imagem saiu só com o fundo: neste instante os elementos ainda estão entrando (ou saindo). <button type="button" data-q-ir>Ver quando já apareceram</button>'); };
        img.src = url; tela.innerHTML = ''; tela.appendChild(img);
        const camadas = quem.replace(/^Quadro Manim em t = [\d.]+ s: /, '');
        det.innerHTML = `${camadas ? esc(camadas) + ' · ' : ''}${Math.max(1, Math.round((Date.now() - t0) / 1000))} s · <a href="${url}" target="_blank" rel="noopener">abrir em tamanho real</a>`;
        return true;
      }
    } catch (e) { if (n === Q.pedido) falhou(e.message, ''); return false; }
    finally { clearInterval(Q.relogio); }
  }
  async function geraQuadros(modos) {
    if (Q.rodando) return;
    Q.rodando = true; Q.modos = modos; const n = ++Q.pedido, t = Q.t;
    const trava = (v) => { $$('#dlg-quadro [data-quadro], #dlg-quadro .q-passo, #q-barra').forEach((b) => (b.disabled = v)); $('#q-cancelar').hidden = !v; };
    $$('#dlg-quadro [data-quadro]').forEach((b) => b.classList.toggle('on', b.dataset.quadro === modos.join(',')));
    trava(true); $('#q-imagens').innerHTML = ''; $('#q-imagens').className = modos.length > 1 ? 'dois' : ''; $('#q-estado').textContent = 'Gerando o quadro…';
    let bons = 0;
    try { await api('/api/lr/projeto/salvar', { nome: E.nome, dados: E.proj }); for (const m of modos) { if (n !== Q.pedido) break; if (await umQuadro(m, t, n)) bons++; } if (n === Q.pedido) $('#q-estado').textContent = bons === modos.length ? 'Pronto.' : ''; }
    catch (e) { if (n === Q.pedido) $('#q-estado').textContent = 'Erro: ' + e.message; }
    if (n === Q.pedido) { Q.rodando = false; trava(false); }
  }
  /* para o que estiver sendo gerado (inclusive o Manim por baixo) */
  function qCancela(texto) {
    const id = Q.job; Q.job = null; Q.pedido++; Q.rodando = false; clearInterval(Q.relogio);
    if (id) api('/api/lr/render/cancelar', { id }).catch(() => {});
    $$('#dlg-quadro [data-quadro], #dlg-quadro .q-passo, #q-barra').forEach((b) => (b.disabled = false)); $('#q-cancelar').hidden = true;
    $$('#q-imagens .q-espera').forEach((e) => { e.innerHTML = '<span>cancelado</span>'; });
    $('#q-estado').textContent = texto || '';
  }
  $('#b-quadro').onclick = abreQuadro;
  $('#r-quadro').onclick = () => { $('#dlg-render').close(); abreQuadro(); };
  $$('#dlg-quadro [data-quadro]').forEach((b) => (b.onclick = () => geraQuadros(b.dataset.quadro.split(','))));
  $$('#dlg-quadro .q-passo').forEach((b) => (b.onclick = () => qVaiPara(Q.t + +b.dataset.passo)));
  $('#q-barra').oninput = () => qVaiPara(+$('#q-barra').value);
  $('#q-aviso').onclick = (ev) => { if (!ev.target.closest('[data-q-ir]') || Q.rodando) return; const m = qInstanteMelhor(); if (m === null) return; qVaiPara(m); if (Q.modos) geraQuadros(Q.modos); };
  $('#q-cancelar').onclick = () => qCancela('Cancelado.');
  $('#q-fechar').onclick = $('#q-x').onclick = () => $('#dlg-quadro').close();
  $('#dlg-quadro').addEventListener('close', () => { if (Q.rodando) qCancela(''); });
  $('#r-fechar').onclick = () => $('#dlg-render').close();
  $$('input[name=modo]').forEach((r) => (r.onchange = () => { escolheuMotor = true; $('#r-w-l').style.display = $('input[name=modo]:checked').value === 'html' ? '' : 'none'; mostraAnalise(); }));
  $('#r-iniciar').onclick = async () => {
    const modo = $('input[name=modo]:checked').value;
    try { await api('/api/lr/projeto/salvar', { nome: E.nome, dados: E.proj }); } catch (e) { return aviso(e.message, true); }
    $('#r-iniciar').disabled = true; $('#r-cancelar').hidden = false; $('#r-resultado').innerHTML = '';
    const r = await api('/api/lr/render', { nome: E.nome, modo, fator: +$('#r-fator').value, fps: +$('#r-fps').value, workers: +$('#r-workers').value, alvo: +$('#r-volume').value });
    jobAtual = r.id; clearInterval(pollTimer);
    pollTimer = setInterval(async () => {
      const j = await api('/api/lr/render/estado?id=' + jobAtual);
      $('#r-prog').style.width = Math.round(j.progresso * 100) + '%';
      $('#r-log').textContent = j.log.join('\n'); $('#r-log').scrollTop = 1e9;
      if (j.estado !== 'rodando') {
        clearInterval(pollTimer); $('#r-iniciar').disabled = false; $('#r-cancelar').hidden = true;
        const vf = j.log.map((x) => /^VOLUME_FINAL (-?[\d.]+) (-?[\d.]+)/.exec(x)).find(Boolean);
        const volume = vf ? `<div class="r-vf">Volume do vídeo pronto: <b>${lu(+vf[1])} LUFS</b> · pico ${lu(+vf[2])} dB${+vf[1] < -18 ? ' <span class="r-alerta">⚠ baixo para a internet</span>' : +vf[2] > -0.5 ? ' <span class="r-alerta">⚠ picos no máximo</span>' : ''}</div>` : '';
        if (j.estado === 'pronto') $('#r-resultado').innerHTML = `${volume}<div class="dica" style="margin-top:8px">Pronto: ${esc(j.arquivo)}</div><video controls src="${urlP(j.arquivo)}"></video><div class="botoes"><button id="r-abrir">Abrir pasta do vídeo</button></div>`, $('#r-abrir').onclick = () => api('/api/lr/abrir', { nome: E.nome, rel: 'render' });
        else aviso('Render ' + j.estado, true);
      }
    }, 700);
  };
  $('#r-cancelar').onclick = () => jobAtual && api('/api/lr/render/cancelar', { id: jobAtual });

  /* ================= projetos ================= */
  async function listarProjetos(escolher) {
    const ps = await api('/api/lr/projetos');
    $('#sel-proj').innerHTML = ps.map((p) => `<option>${esc(p)}</option>`).join('');
    if (escolher) $('#sel-proj').value = escolher;
  }
  $('#sel-proj').onchange = (e) => abrirProjeto(e.target.value);
  $('#btn-novo').onclick = async () => {
    const n = prompt('Nome do novo projeto:'); if (!n) return;
    try { await api('/api/lr/projeto/novo', { nome: n.trim() }); await listarProjetos(n.trim()); await abrirProjeto(n.trim()); } catch (e) { aviso(e.message, true); }
  };

  /* ================= ligações gerais ================= */
  $$('#abas button').forEach((b) => (b.onclick = () => irAba(b.dataset.aba)));
  $$('.subabas button').forEach((b) => (b.onclick = () => {
    $$('.subabas button').forEach((x) => x.classList.toggle('ativa', x === b));
    $$('.sub').forEach((s) => s.classList.toggle('ativa', s.id === 'sub-' + b.dataset.sub));
  }));
  $('#b-play').onclick = tocar; $('#b-ini').onclick = () => { parar(); setT(0); $('#tl-rolagem').scrollLeft = 0; };
  $('#b-dividir').onclick = dividir; $('#b-dup').onclick = duplicar; $('#b-del').onclick = apagar;
  $('#z-mais').onclick = () => zoom(1.3); $('#z-menos').onclick = () => zoom(1 / 1.3); $('#z-ajustar').onclick = zoomAjustar;
  $('#btn-undo').onclick = desfazer; $('#btn-redo').onclick = refazer;
  $('#nar-gerar').onclick = gerarNarracao;
  $('#tl-rolagem').addEventListener('wheel', (e) => { if (e.ctrlKey) { e.preventDefault(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15); } }, { passive: false });
  $('#tl-interno').addEventListener('pointerdown', (e) => { if (e.target.classList.contains('faixa')) { selecionar(null); } });
  new ResizeObserver(ajustarPalco).observe($('#previa-wrap'));
  document.addEventListener('keydown', (e) => {
    const t = e.target.tagName; if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t)) return;
    if ($('#aba-editor').classList.contains('ativa') === false) return;
    const AT = (() => { try { return window.TexAtalhos || window.parent.TexAtalhos || null; } catch (x) { return null; } })();          // teclas configuráveis do WTeX (no LRender sozinho valem as padrão)
    const casa = (id, padrao) => AT ? AT.casa(e, id) : (e.key === padrao || (padrao.length === 1 && e.key.toLowerCase() === padrao.toLowerCase()) || (padrao === 'Space' && e.code === 'Space'));
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); copiarAnim(clipeSel()); }
    else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'v') { e.preventDefault(); colarAnim(clipeSel()); }
    else if (casa('lr_tocar', 'Space')) { e.preventDefault(); tocar(); }
    else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); apagar(); }
    else if (casa('lr_dividir', 's')) dividir();
    else if (AT ? AT.casa(e, 'lr_duplicar') : (e.ctrlKey && e.key.toLowerCase() === 'd')) { e.preventDefault(); duplicar(); }
    else if (e.ctrlKey && (e.key === 'z' || e.key === 'Z')) { e.preventDefault(); desfazer(); }
    else if (e.ctrlKey && (e.key === 'y' || e.key === 'Y')) { e.preventDefault(); refazer(); }
    else if (casa('lr_inicio', 'Home')) { parar(); setT(0); }
    else if (casa('lr_prox', 'ArrowRight')) { parar(); setT(E.t + 1 / E.proj.fps); }
    else if (casa('lr_ant', 'ArrowLeft')) { parar(); setT(E.t - 1 / E.proj.fps); }
  });


  /* ================= gravar a própria voz (microfone) ================= */
  (() => {
    const b = $('#nar-gravar'); if (!b) return;
    let rec = null, partes = [], t0 = 0, tm = 0;
    b.onclick = async () => {
      if (rec) { rec.stop(); return; }
      if (!E.proj) return aviso('Abra um projeto primeiro.', true);
      let fluxo;
      try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { return aviso('Sem acesso ao microfone: ' + e.message, true); }
      partes = []; rec = new MediaRecorder(fluxo); t0 = Date.now();
      rec.ondataavailable = (ev) => ev.data.size && partes.push(ev.data);
      rec.onstop = async () => {
        clearInterval(tm); fluxo.getTracks().forEach((x) => x.stop()); b.classList.remove('gravando'); b.textContent = '🎙 Gravar voz'; rec = null;
        const blob = new Blob(partes, { type: 'audio/webm' }); if (blob.size < 500) return aviso('Gravação vazia.', true);
        const dest = `audio/gravacao_${Date.now()}.webm`; $('#nar-status').textContent = 'Enviando a gravação…';
        try {
          const r = await (await fetch(`/api/lr/upload?nome=${enc(E.nome)}&dest=${enc(dest)}`, { method: 'POST', body: blob })).json(); if (r.erro) throw new Error(r.erro);
          const tr = E.proj.trilhas.find((x) => x.tipo === 'audio'), dur = r.dur || (Date.now() - t0) / 1000;
          inserir({ id: 'c' + Math.random().toString(36).slice(2, 8), trilha: tr.id, tipo: 'audio', ini: Math.round(E.t * 100) / 100, dur, total: dur, in: 0, vol: 1, arq: dest, x: 0, y: 0, escala: 1, params: {}, texto: '(gravação)' });
          $('#nar-status').textContent = `Gravação inserida: ${dur.toFixed(1)} s. Corte e reposicione na linha do tempo.`;
        } catch (e) { $('#nar-status').textContent = 'Erro: ' + e.message; aviso(e.message, true); }
      };
      rec.start(); b.classList.add('gravando'); tm = setInterval(() => { b.textContent = '⏹ Parar (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)'; }, 300); b.textContent = '⏹ Parar (0 s)';
    };
  })();


  /* ================= modelos prontos ================= */
  async function novoDeModelo(m) {
    const ps = await api('/api/lr/projetos'); let nome = (m.projeto || m.nome).replace(/[^\w\- .()À-ÿ]/g, '').slice(0, 40).trim() || 'Projeto', i = 2; const base = nome;
    while (ps.includes(nome)) nome = base + ' ' + i++;
    await api('/api/lr/projeto/novo', { nome });
    const P = await api('/api/lr/projeto?nome=' + enc(nome));
    delete P.roteiro; Object.assign(P, m.build(P)); P.nome = nome;
    await api('/api/lr/projeto/salvar', { nome, dados: P });
    await listarProjetos(nome); await abrirProjeto(nome); zoomAjustar();
    aviso(m.aula ? 'Aula “' + nome + '” criada. O roteiro da fala está na aba Narração.' : 'Projeto “' + nome + '” criado a partir do modelo.');
  }

  /* ================= início ================= */
  (async () => {
    montarBiblioteca();
    carregarVozes();
    let ps = await api('/api/lr/projetos');
    if (!ps.length) { await api('/api/lr/projeto/novo', { nome: 'Exemplo' }); ps = ['Exemplo']; }
    await listarProjetos();
    let ultimo = null; try { ultimo = localStorage.getItem('wtex_lrender_proj'); } catch (e) {}
    const pedido = new URLSearchParams(location.search).get('proj');
    await abrirProjeto(ps.includes(pedido) ? pedido : (ps.includes(ultimo) ? ultimo : ps[0]));
    if (new URLSearchParams(location.search).get('modelos')) LR.galeriaModelos(novoDeModelo);
  })();
})();
