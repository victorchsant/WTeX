/* Editor de Vídeo — organização: seleção de vários clipes (Ctrl/Shift+clique), agrupar, alinhar, distribuir, bloquear e
 * marcadores na linha do tempo. */
(() => {
  'use strict';
  const LR = window.LR;
  const A = () => window.LRapp, E = () => window.E;
  const por = (id) => E().proj.clipes.find((c) => c.id === id);
  const familia = (id) => { const c = por(id); if (!c) return []; return c.grupo ? E().proj.clipes.filter((o) => o.grupo === c.grupo).map((o) => o.id) : [id]; };
  const O = (LR.org = {});

  /* ---------- seleção ---------- */
  O.ids = () => {
    const e = E(); if (!e.multi) e.multi = new Set();
    if (!e.sel) e.multi.clear(); else if (!e.multi.has(e.sel)) e.multi = new Set(familia(e.sel));
    return [...e.multi].filter(por);
  };
  O.tem = (id) => O.ids().includes(id);
  O.selecao = () => O.ids().map(por);
  O.definir = (id) => { E().multi = new Set(id ? familia(id) : []); };
  O.alterna = (id) => {
    O.ids(); const e = E(), f = familia(id);
    if (e.multi.has(id)) { f.forEach((i) => e.multi.delete(i)); e.sel = [...e.multi].pop() || null; }
    else { f.forEach((i) => e.multi.add(i)); e.sel = id; }
    A().redesenharSelecao();
  };
  /** quem se move junto quando se arrasta o clipe c (os bloqueados ficam) */
  O.moveis = (c) => [c, ...O.selecao().filter((o) => o.id !== c.id)].filter((o) => !o.trava);

  /* ---------- agrupar e bloquear ---------- */
  const mudou = () => { A().redesenharSelecao(); A().agendarSalvar(); };
  O.agrupar = () => {
    const s = O.selecao(); if (s.length < 2) return A().aviso('Selecione dois ou mais clipes (Ctrl+clique).', true);
    A().snap(); const g = 'g' + Math.random().toString(36).slice(2, 8); s.forEach((c) => { c.grupo = g; }); mudou(); A().aviso(s.length + ' clipes agrupados.');
  };
  O.desagrupar = () => {
    const s = O.selecao(); if (!s.some((c) => c.grupo)) return;
    A().snap(); s.forEach((c) => { delete c.grupo; }); mudou(); A().aviso('Grupo desfeito.');
  };
  O.travar = (lista) => {
    const s = lista || O.selecao(); if (!s.length) return;
    A().snap(); const v = !s.every((c) => c.trava); s.forEach((c) => { if (v) c.trava = true; else delete c.trava; }); mudou();
  };

  /* ---------- alinhar e distribuir (um grupo conta como um bloco só) ---------- */
  function blocos() {
    const pal = document.querySelector('#palco').getBoundingClientRect(), k = E().escalaPalco * LR.camEm(E().proj, E().t).z;
    const m = new Map();
    for (const c of O.selecao()) {
      const e = E().cena.estados.get(c.id);
      if (!e || e.w.style.display === 'none' || c.trava) continue;
      const r = e.w.getBoundingClientRect(), b = { l: (r.left - pal.left - pal.width / 2) / k, r: (r.right - pal.left - pal.width / 2) / k, t: (r.top - pal.top - pal.height / 2) / k, b: (r.bottom - pal.top - pal.height / 2) / k };
      const chave = c.grupo || c.id, g = m.get(chave);
      if (!g) m.set(chave, Object.assign({ cs: [c] }, b)); else { g.cs.push(c); g.l = Math.min(g.l, b.l); g.r = Math.max(g.r, b.r); g.t = Math.min(g.t, b.t); g.b = Math.max(g.b, b.b); }
    }
    return [...m.values()];
  }
  const desloca = (g, dx, dy) => g.cs.forEach((c) => { const s = LR.estadoEm(c, E().t - c.ini); A().aplicaTransf(c, { x: Math.round(s.x + dx), y: Math.round(s.y + dy) }, null); });
  const terminar = () => { A().tlRender(); A().inspetor(); A().setT(E().t); A().agendarSalvar(); };
  O.alinhar = (modo) => {
    const bs = blocos(); if (!bs.length) return A().aviso('Coloque o cursor num instante em que os objetos apareçam.', true);
    const p = E().proj;
    /* um só: em relação ao quadro; vários: em relação ao conjunto deles */
    const ref = bs.length === 1 ? { l: -p.largura / 2, r: p.largura / 2, t: -p.altura / 2, b: p.altura / 2 }
      : { l: Math.min(...bs.map((g) => g.l)), r: Math.max(...bs.map((g) => g.r)), t: Math.min(...bs.map((g) => g.t)), b: Math.max(...bs.map((g) => g.b)) };
    A().snap();
    for (const g of bs) {
      const dx = modo === 'esq' ? ref.l - g.l : modo === 'dir' ? ref.r - g.r : modo === 'centroH' ? (ref.l + ref.r - g.l - g.r) / 2 : 0;
      const dy = modo === 'topo' ? ref.t - g.t : modo === 'base' ? ref.b - g.b : modo === 'centroV' ? (ref.t + ref.b - g.t - g.b) / 2 : 0;
      desloca(g, dx, dy);
    }
    terminar();
  };
  O.distribuir = (eixo) => {
    const [a, z] = eixo === 'h' ? ['l', 'r'] : ['t', 'b'], bs = blocos().sort((x, y) => x[a] + x[z] - y[a] - y[z]);
    if (bs.length < 3) return A().aviso('Para distribuir, selecione três ou mais objetos visíveis.', true);
    const folga = (bs[bs.length - 1][z] - bs[0][a] - bs.reduce((s, g) => s + g[z] - g[a], 0)) / (bs.length - 1);
    A().snap();
    let p = bs[0][a];
    for (const g of bs) { const d = p - g[a]; desloca(g, eixo === 'h' ? d : 0, eixo === 'v' ? d : 0); p += g[z] - g[a] + folga; }
    terminar();
  };

  /* ---------- bloco no inspetor ---------- */
  O.bloco = (I, c) => {
    const s = O.selecao(), visual = LR.ehVisual(c);
    const caixa = document.createElement('div'); caixa.className = 'organizar';
    const fila = (botoes) => {
      const f = document.createElement('div'); f.className = 'fila';
      for (const [rot, tt, fn, id] of botoes) { const b = document.createElement('button'); b.type = 'button'; b.textContent = rot; b.title = tt; b.dataset.org = id; b.onclick = fn; f.appendChild(b); }
      caixa.appendChild(f);
    };
    if (visual) {
      fila([['⇤', 'Alinhar à esquerda', () => O.alinhar('esq'), 'esq'], ['↔', 'Centralizar na horizontal', () => O.alinhar('centroH'), 'centroH'], ['⇥', 'Alinhar à direita', () => O.alinhar('dir'), 'dir'],
        ['⤒', 'Alinhar ao topo', () => O.alinhar('topo'), 'topo'], ['↕', 'Centralizar na vertical', () => O.alinhar('centroV'), 'centroV'], ['⤓', 'Alinhar à base', () => O.alinhar('base'), 'base']]);
    }
    const b = [];
    if (s.length > 2 && visual) b.push(['⋯ Distribuir', 'Espaços iguais na horizontal', () => O.distribuir('h'), 'distH'], ['⋮ Distribuir', 'Espaços iguais na vertical', () => O.distribuir('v'), 'distV']);
    if (s.length > 1 && !(c.grupo && s.every((o) => o.grupo === c.grupo))) b.push(['⧉ Agrupar', 'Agrupar (Ctrl+G)', O.agrupar, 'agrupar']);
    if (s.some((o) => o.grupo)) b.push(['Desagrupar', 'Desfazer o grupo (Ctrl+Shift+G)', O.desagrupar, 'desagrupar']);
    b.push([s.every((o) => o.trava) ? '🔒 Destravar' : '🔓 Bloquear', 'Um clipe bloqueado não se move nem é apagado', () => O.travar(), 'travar']);
    fila(b);
    const d = document.createElement('div'); d.className = 'dica'; d.textContent = s.length > 1 ? `${s.length} selecionados: arraste um para mover todos.` : 'Ctrl+clique (ou Shift+clique) seleciona vários.';
    caixa.appendChild(d); I.appendChild(caixa);
  };

  /* ---------- marcadores ---------- */
  const tol = () => 0.6 / (E().proj.fps || 30);
  O.marcar = () => {
    const p = E().proj, t = Math.round(E().t * 100) / 100; A().snap(); p.marcadores = p.marcadores || [];
    const i = p.marcadores.findIndex((m) => Math.abs(m.t - t) <= tol());
    if (i >= 0) p.marcadores.splice(i, 1); else { p.marcadores.push({ t, nome: '' }); p.marcadores.sort((a, b) => a.t - b.t); }
    A().tlRender(); A().agendarSalvar();
  };
  O.desenharMarcas = (I, regua) => {
    for (const m of E().proj.marcadores || []) {
      const n = document.createElement('div'); n.className = 'marcador'; n.style.left = m.t * E().zoom + 'px';
      n.title = (m.nome ? m.nome + ' · ' : '') + A().fmt(m.t) + ' — arraste para mover, dois cliques para dar nome, botão direito para apagar';
      const s = document.createElement('span'); s.textContent = '⚑' + (m.nome ? ' ' + m.nome : ''); n.appendChild(s); regua.appendChild(n);
      n.onpointerdown = (e) => {
        e.preventDefault(); e.stopPropagation(); if (e.button !== 0 || n.querySelector('input')) return;
        A().parar(); A().setT(m.t); const x0 = e.clientX, t0 = m.t; let moveu = false;
        const mv = (ev) => {
          if (!moveu && Math.abs(ev.clientX - x0) < 3) return; if (!moveu) { moveu = true; A().snap(); }
          m.t = Math.max(0, Math.round((t0 + (ev.clientX - x0) / E().zoom) * 100) / 100); n.style.left = m.t * E().zoom + 'px';
        };
        const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); if (moveu) { E().proj.marcadores.sort((a, b) => a.t - b.t); A().setT(m.t); A().tlRender(); A().agendarSalvar(); } };
        document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
      };
      n.ondblclick = (e) => {
        e.stopPropagation(); const i = document.createElement('input'); i.value = m.nome; i.placeholder = 'nome'; s.replaceWith(i); i.focus();
        let feito = false;
        const fim = (salva) => { if (feito) return; feito = true; if (salva && i.value.trim() !== m.nome) { A().snap(); m.nome = i.value.trim(); A().agendarSalvar(); } A().tlRender(); };
        i.onkeydown = (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') fim(true); else if (ev.key === 'Escape') fim(false); }; i.onblur = () => fim(true);
      };
      n.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); A().snap(); E().proj.marcadores = E().proj.marcadores.filter((o) => o !== m); A().tlRender(); A().agendarSalvar(); };
    }
  };

  document.addEventListener('keydown', (e) => {
    if (!E() || !E().proj || (e.target.closest && e.target.closest('input, textarea, select, [contenteditable]'))) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'g') { e.preventDefault(); if (e.shiftKey) O.desagrupar(); else O.agrupar(); }
    else if (!e.ctrlKey && !e.metaKey && !e.altKey && k === 'm') { e.preventDefault(); O.marcar(); }
  });
  const bm = document.querySelector('#b-marca'); if (bm) bm.onclick = O.marcar;
})();
