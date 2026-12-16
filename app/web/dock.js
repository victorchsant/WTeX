/* WTeX — painéis em guias arrastáveis (como as guias de um navegador).
   Cada "grupo" é uma coluna com uma barra de guias; arraste uma guia para a barra de outro grupo para combinar,
   para a borda esquerda/direita de um grupo para abrir uma nova coluna, ou para a parte de cima/de baixo para dividir a coluna na horizontal. */
(function (G) {
  'use strict';
  const NOMES = { estrutura: 'Estrutura', pastas: 'Pastas', visual: 'Visual', tex: 'TeX', pdf: 'PDF', simbolos: 'Símbolos', desenho: 'Desenho', animacao: 'Animações' };
  /* guias de Ferramentas (botão ＋ ao lado de Visual e TeX): cada uma é um painel que se abre e se fecha como as outras; o conteúdo vem de ferramentas_ui.js (TexDock.hooks) */
  const FERR = [['revisar', '🔎 Revisar'], ['calcular', '∑ Calcular'], ['algebra', '🧮 Álgebra'], ['conferir', '✓ Conferir'], ['grafico', '📈 Gráfico'], ['bib', '❝ BibTeX'], ['projeto', '📁 Projeto'], ['log', '📋 Log'], ['converter', '⇄ Converter'], ['tabelas', '📚 Tabelas'], ['gramatica', '✎ Gramática'], ['clip', '📎 Transferência'], ['traducao', '🌐 Tradução'], ['wlean', '∀ WLean'], ['ia', '🤖 IA']];
  FERR.forEach(([k, n]) => { NOMES['ferr_' + k] = n; });
  /* ordem das ferramentas (menu do ＋ e janela de Ferramentas): arrastável e lembrada */
  const ORD_K = 'wtex_ferr_ordem';
  (function () { let o = []; try { o = JSON.parse(localStorage.getItem(ORD_K) || '[]'); } catch (e) { o = []; } const orig = FERR.map(f => f[0]), pos = k => { const i = o.indexOf(k); return i < 0 ? 1000 + orig.indexOf(k) : i; }; FERR.sort((a, b) => pos(a[0]) - pos(b[0])); })();
  function ferrMover(k, antes) {          // põe a ferramenta k antes da ferramenta "antes" (null = no fim)
    if (k === antes) return; const i = FERR.findIndex(f => f[0] === k); if (i < 0) return; const [it] = FERR.splice(i, 1);
    const j = antes ? FERR.findIndex(f => f[0] === antes) : -1; if (j < 0) FERR.push(it); else FERR.splice(j, 0, it);
    try { localStorage.setItem(ORD_K, JSON.stringify(FERR.map(f => f[0]))); } catch (e) { /* sem armazenamento */ }
    document.dispatchEvent(new Event('wtex-ferr-ordem'));
  }
  const ehFerr = id => id.startsWith('ferr_');
  const hooks = {};                               // id -> { fn(corpo), sempre }: monta o conteúdo da guia (uma vez; sempre = refaz a cada vez que a guia fica ativa)
  function inicializa(id) { const h = hooks[id], e = el(id); if (!h || !e) return; if (e.dataset.ok && !h.sempre) return; e.dataset.ok = '1'; try { h.fn(e); } catch (x) { e.textContent = 'Erro ao montar a guia: ' + x.message; } }
  const DIREITA = ['pdf', 'tex', 'simbolos'];
  const dicas = {};                               // texto que aparece ao passar o mouse sobre o nome da guia
  /** define a dica (tooltip) de uma guia; vale também nas próximas renderizações */
  function dica(id, texto) { dicas[id] = texto; const a = document.querySelector(`.aba[data-p="${id}"]`); if (a) a.title = texto; }
  const FIXAS = ['visual', 'estrutura'];          // guias sem ×: não se fecham (podem ser recolhidas pelas setas das laterais)
  const ls = {
    get(k, d) { try { const v = localStorage.getItem('wtex_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('wtex_' + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } }
  };
  let corpo = null, pecas = null, aoMudar = () => {}, layout = null, cont = 10, arrasta = null;

  /** disposição padrão: [Estrutura | Símbolos]  [Visual | TeX]  [PDF] */
  const padrao = () => ({
    grupos: [{ id: 'g1', tabs: ['estrutura', 'pastas', 'simbolos'], ativo: 'estrutura', w: 290 }, { id: 'g2', tabs: ['visual', 'tex'], ativo: 'visual', w: 0 }, { id: 'g3', tabs: ['pdf'], ativo: 'pdf', w: 460 }],
    fechados: ['desenho', 'animacao'], ultimaDireita: ['pdf', 'tex', 'simbolos'], ocultaEsq: false, ocultaDir: false
  });
  function valido(l) {
    if (!l || !Array.isArray(l.grupos) || !Array.isArray(l.fechados)) return false;
    const vistos = [...l.grupos.flatMap(g => g.tabs), ...l.fechados];
    return Object.keys(NOMES).every(p => vistos.filter(x => x === p).length === 1) && vistos.length === Object.keys(NOMES).length && l.grupos.every(g => g.tabs.length && g.tabs.includes(g.ativo));
  }
  const salva = () => ls.set('layout2', layout);
  const el = id => document.getElementById('p-' + id);
  const grupoDe = id => layout.grupos.find(g => g.tabs.includes(id));
  const colunas = () => layout.grupos.filter(g => !g.com);          // um grupo com `com` fica empilhado (acima/abaixo, conforme `pos`) na coluna daquele grupo
  const donoDe = g => (g && g.com ? layout.grupos.find(p => p.id === g.com && !p.com) || g : g);
  const grupoVisual = () => layout.grupos.find(g => g.tabs.includes('visual')) || layout.grupos[layout.grupos.length - 1];
  const flexGrupo = () => donoDe(grupoVisual());          // a coluna flexível é a que tem o Visual
  /** tira grupos vazios; se o dono de uma coluna sumir, o primeiro empilhado assume a coluna */
  function limpaVazios() {
    layout.grupos.filter(g => !g.tabs.length && !g.com).forEach(v => {
      const filhos = layout.grupos.filter(f => f.com === v.id && f.tabs.length); if (!filhos.length) return;
      const novoDono = filhos[0]; delete novoDono.com; delete novoDono.pos; novoDono.w = v.w; filhos.slice(1).forEach(f => { f.com = novoDono.id; });
      layout.grupos.splice(layout.grupos.indexOf(novoDono), 1); layout.grupos.splice(layout.grupos.indexOf(v), 0, novoDono);
    });
    layout.grupos = layout.grupos.filter(g => g.tabs.length);
    layout.grupos.forEach(g => { if (g.com && !layout.grupos.some(p => p.id === g.com && !p.com && p !== g)) { delete g.com; delete g.pos; } });
  }

  /** guarda um painel em outro lugar. Mover um quadro (iframe) o recarrega; enquanto ele estiver marcado com data-manter
   *  (o Editor de Vídeo gravando), move sem recarregar, com moveBefore */
  function moverPainel(pai, no) {
    if (no.querySelector('iframe[data-manter]') && no.parentNode) {
      if (no.parentNode === pai) return;
      if (pai.moveBefore && pai.isConnected && no.isConnected) { pai.moveBefore(no, null); return; }
    }
    pai.appendChild(no);
  }
  window.WTeXMoverPainel = moverPainel;
  function init(container, pecasEl, opcoes) {
    corpo = container; pecas = pecasEl; aoMudar = (opcoes && opcoes.aoMudar) || aoMudar;
    Object.keys(NOMES).forEach(id => { if (!el(id)) { const d = document.createElement('div'); d.className = 'pn pn-ferr'; d.id = 'p-' + id; pecas.appendChild(d); } });
    layout = ls.get('layout2', null);
    if (layout && Array.isArray(layout.grupos) && Array.isArray(layout.fechados) && ![...layout.grupos.flatMap(g => g.tabs), ...layout.fechados].includes('pastas')) {          // layout salvo antes da guia Pastas: ela entra ao lado da Estrutura, sem perder o resto
      const g = layout.grupos.find(x => x.tabs.includes('estrutura'));
      if (g) g.tabs.splice(g.tabs.indexOf('estrutura') + 1, 0, 'pastas'); else layout.fechados.push('pastas');
    }
    if (layout && Array.isArray(layout.grupos) && Array.isArray(layout.fechados) && ![...layout.grupos.flatMap(g => g.tabs), ...layout.fechados].includes('desenho')) layout.fechados.push('desenho');          // layout salvo antes da guia Desenho
    if (layout && Array.isArray(layout.grupos) && Array.isArray(layout.fechados) && ![...layout.grupos.flatMap(g => g.tabs), ...layout.fechados].includes('animacao')) layout.fechados.push('animacao');          // layout salvo antes da guia Animações
    if (layout && Array.isArray(layout.grupos)) {          // Desenho e Animações agora são formatos (tela cheia): nunca ficam abertos no dock
      ['desenho', 'animacao'].forEach(id => { layout.grupos.forEach(g => { if (g.tabs.includes(id)) { g.tabs = g.tabs.filter(x => x !== id); if (g.ativo === id) g.ativo = g.tabs[0]; if (Array.isArray(layout.fechados) && !layout.fechados.includes(id)) layout.fechados.push(id); } }); });
      layout.grupos = layout.grupos.filter(g => g.tabs.length);
    }
    if (layout && Array.isArray(layout.grupos) && Array.isArray(layout.fechados)) { const vistos = [...layout.grupos.flatMap(g => g.tabs), ...layout.fechados]; Object.keys(NOMES).forEach(id => { if (!vistos.includes(id)) layout.fechados.push(id); }); layout.grupos.forEach(g => { g.tabs = g.tabs.filter(id => NOMES[id]); if (g.tabs.length && !g.tabs.includes(g.ativo)) g.ativo = g.tabs[0]; }); layout.fechados = layout.fechados.filter(id => NOMES[id]); }          // guias novas entram fechadas
    if (!valido(layout)) layout = padrao();
    limpaVazios();
    layout.ultimaDireita = layout.ultimaDireita || DIREITA.slice();
    cont = 10 + layout.grupos.length + 5;
    render(); vigiaLugares();
  }

  const ROLAGENS = ['centro', 'lat-lista', 'cod', 'pdfwrap', 'simb-lista'].concat(FERR.map(([k]) => 'p-ferr_' + k));          // inclui as Ferramentas em guia (Gramática, Tabelas…): voltar a elas devolve a rolagem
  /* a posição de cada área, guardada enquanto está À VISTA. Um painel que sai da tela (outra guia, uma ferramenta, outra área do programa) perde a rolagem
     e lê 0: guardar na hora de trocar levava esse 0 e, na volta, tudo aparecia no começo. */
  const lugar = {}, escondida = {};
  const aVista = e => e.isConnected && e.clientHeight > 0;
  const guardaLugar = i => { const e = document.getElementById(i); if (e && aVista(e) && !escondida[i]) lugar[i] = [e.scrollTop, e.scrollLeft]; };
  /* Ferramentas em guia (Gramática, Tabelas…): o que rola costuma ser um elemento DENTRO da guia (lista, corpo). Guarda a rolagem de cada um enquanto está à vista e devolve quando a guia volta */
  const rolagemFerr = new WeakMap();
  document.addEventListener('scroll', ev => { const e = ev.target; if (e && e.nodeType === 1 && e.closest && e.closest('.ferr-dock') && aVista(e)) rolagemFerr.set(e, [e.scrollTop, e.scrollLeft]); }, { capture: true, passive: true });
  function voltaFerr(p) {
    const rest = () => { if (!aVista(p)) return; [p, ...p.querySelectorAll('*')].forEach(e => { const l = rolagemFerr.get(e); if (l && (Math.abs(e.scrollTop - l[0]) > 1 || Math.abs(e.scrollLeft - l[1]) > 1)) { e.scrollTop = l[0]; e.scrollLeft = l[1]; } }); };
    rest(); requestAnimationFrame(rest);
  }
  function voltaLugar(i) {
    if (i.startsWith('p-ferr_')) { const p = document.getElementById(i); if (p && aVista(p)) voltaFerr(p); return; }
    const e = document.getElementById(i); if (!e || !aVista(e) || !lugar[i]) return;
    const [y, x] = lugar[i]; if (Math.abs(e.scrollTop - y) > 1) e.scrollTop = y; if (Math.abs(e.scrollLeft - x) > 1) e.scrollLeft = x;
  }
  document.addEventListener('scroll', ev => { const i = ev.target && ev.target.id; if (i && ROLAGENS.includes(i)) guardaLugar(i); }, { capture: true, passive: true });
  /* reapareceu sem passar pela troca de guias (outra área do programa, janela que esconde o documento): o navegador avisa pela mudança de tamanho */
  function vigiaLugares() {
    if (!window.ResizeObserver) return;
    const ro = new ResizeObserver(es => es.forEach(en => {
      const e = en.target, i = e.id;
      if (!aVista(e)) { escondida[i] = true; return; }
      if (escondida[i]) { voltaLugar(i); escondida[i] = false; requestAnimationFrame(() => guardaLugar(i)); }
    }));
    ROLAGENS.forEach(i => { const e = document.getElementById(i); if (e) ro.observe(e); });
  }
  function render() {
    ROLAGENS.forEach(guardaLugar);
    Object.keys(NOMES).forEach(p => moverPainel(pecas, el(p)));
    corpo.innerHTML = '';
    const cols = colunas(), fx = flexGrupo(), ifx = cols.indexOf(fx), gv = grupoVisual();
    if (ifx === 0) layout.ocultaEsq = false; if (ifx === cols.length - 1) layout.ocultaDir = false;
    const caixa = g => {
      const d = document.createElement('div'); d.className = 'grupo'; d.dataset.g = g.id;
      const abas = document.createElement('div'); abas.className = 'abas';
      g.tabs.forEach(p => {
        const a = document.createElement('div'); a.className = 'aba' + (p === g.ativo ? ' ativa' : ''); a.draggable = true; a.dataset.p = p; a.title = dicas[p] || 'Arraste para combinar com outra guia, abrir uma coluna (bordas laterais) ou dividir na horizontal (em cima / embaixo)';
        a.innerHTML = `<span>${NOMES[p]}</span>` + (ehFerr(p) ? '<span class="x" title="Fechar a guia">×</span>' : '');
        abas.appendChild(a);
      });
      if (g === gv) { const mais = document.createElement('button'); mais.type = 'button'; mais.className = 'aba-mais'; mais.dataset.mais = '1'; mais.textContent = '+'; mais.title = 'Abrir uma guia de Ferramentas (Calcular, Tabelas, Revisar…)'; abas.appendChild(mais); }
      const c = document.createElement('div'); c.className = 'gcorpo'; c.appendChild(el(g.ativo));
      d.appendChild(abas); d.appendChild(c);
      return d;
    };
    cols.forEach((g, gi) => {
      if (gi > 0) { const sp = separador(gi - 1, gi); sp.dataset.gi = gi; corpo.appendChild(sp); }
      const filhos = layout.grupos.filter(f => f.com === g.id); let topo;
      if (!filhos.length) topo = caixa(g);
      else {          // coluna dividida na horizontal: [acima…] dono [abaixo…]
        topo = document.createElement('div'); topo.className = 'grupo-col';
        const empilha = (f, c) => { c.style.flex = `0 1 ${f.h || 300}px`; return c; };
        filhos.filter(f => f.pos === 'cima').forEach(f => { topo.appendChild(empilha(f, caixa(f))); topo.appendChild(separadorH(f, 'cima')); });
        const dono = caixa(g); dono.style.flex = '1 1 0'; topo.appendChild(dono);
        filhos.filter(f => f.pos !== 'cima').forEach(f => { topo.appendChild(separadorH(f, 'baixo')); topo.appendChild(empilha(f, caixa(f))); });
      }
      topo.classList.add('coluna'); topo.dataset.gi = gi;
      topo.style.flex = g === fx ? '1 1 0' : `0 1 ${g.w || 340}px`;
      corpo.appendChild(topo);
    });
    layout.grupos.forEach(g => { if (ehFerr(g.ativo)) inicializa(g.ativo); });
    aplicaLados();
    ROLAGENS.forEach(i => { const e = document.getElementById(i); if (e && !aVista(e)) escondida[i] = true; else { voltaLugar(i); escondida[i] = false; } });
    aoMudar();
    ROLAGENS.forEach(voltaLugar);          // o que a troca redesenhou (Visual, código) já está no lugar: confere a posição de novo
  }

  /** laterais recolhidas = grupos e divisórias escondidos por CSS (os painéis continuam no lugar); as setas ficam na divisória ou, recolhida a lateral, na borda do Visual */
  function aplicaLados() {
    const cols = colunas(), ifx = cols.indexOf(flexGrupo()), n = cols.length;
    const some = gi => (gi < ifx && layout.ocultaEsq) || (gi > ifx && layout.ocultaDir);
    corpo.querySelectorAll('.lado-seta').forEach(b => b.remove());
    let ultimo = null;
    corpo.querySelectorAll('.coluna').forEach(d => { const oc = some(+d.dataset.gi); d.classList.toggle('recolhido', oc); d.classList.remove('ultimo'); if (!oc) ultimo = d; });
    if (ultimo) ultimo.classList.add('ultimo');
    corpo.querySelectorAll('.sep').forEach(s => {
      const gi = +s.dataset.gi; s.classList.toggle('recolhido', some(gi) || some(gi - 1));
      if (gi === ifx && ifx > 0 && !layout.ocultaEsq) s.appendChild(setaLado('esq', false));          // as setas ficam no meio da divisória entre as áreas
      if (gi === ifx + 1 && !layout.ocultaDir) s.appendChild(setaLado('dir', false));
    });
    const dfx = corpo.querySelector('.coluna[data-gi="' + ifx + '"]');
    if (dfx && ifx > 0 && layout.ocultaEsq) dfx.appendChild(setaLado('esq', true));
    if (dfx && ifx < n - 1 && layout.ocultaDir) dfx.appendChild(setaLado('dir', true));
  }

  /** seta que esconde/mostra uma lateral: aba estreita no meio da divisória (a da barra de cima, girada 90°) */
  function setaLado(lado, oculta) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lado-seta chev ' + ((lado === 'esq') === !oculta ? 'chev-esq ' : 'chev-dir ') + lado + (oculta ? ' borda' : ''); b.dataset.lado = lado;
    b.title = `${oculta ? 'Mostrar' : 'Ocultar'} a lateral ${lado === 'esq' ? 'esquerda' : 'direita'}`;
    b.setAttribute('aria-label', b.title);
    b.onpointerdown = ev => ev.stopPropagation();          // não começa o arraste da divisória
    return b;
  }
  function separador(iEsq, iDir) {
    const s = document.createElement('div'); s.className = 'sep'; s.title = 'Arraste para ajustar a largura (duplo clique restaura)';
    let x0 = 0, lw = 0, rw = 0, ge = null, gd = null, le = null, re = null, flexEsq = false;
    s.onpointerdown = ev => {
      ge = colunas()[iEsq]; gd = colunas()[iDir]; le = s.previousElementSibling; re = s.nextElementSibling;
      lw = le.getBoundingClientRect().width; rw = re.getBoundingClientRect().width; x0 = ev.clientX; flexEsq = ge === flexGrupo();
      s.setPointerCapture(ev.pointerId); s.classList.add('arrasta'); ev.preventDefault();
    };
    s.onpointermove = ev => {
      if (!s.classList.contains('arrasta')) return;
      const dx = ev.clientX - x0;
      if (flexEsq) { gd.w = Math.max(160, Math.min(1100, rw - dx)); re.style.flex = `0 1 ${gd.w}px`; }
      else { ge.w = Math.max(160, Math.min(1100, lw + dx)); le.style.flex = `0 1 ${ge.w}px`; }
    };
    s.onpointerup = () => { s.classList.remove('arrasta'); salva(); };
    s.ondblclick = () => { const g = (colunas()[iEsq] === flexGrupo()) ? colunas()[iDir] : colunas()[iEsq]; g.w = g.tabs.includes('estrutura') ? 290 : 460; salva(); render(); };
    return s;
  }

  /** divisória horizontal entre o dono da coluna e um grupo empilhado (f) acima ou abaixo: arraste para ajustar a altura (duplo clique = metade) */
  function separadorH(f, pos) {
    const s = document.createElement('div'); s.className = 'sep-h'; s.title = 'Arraste para ajustar a altura (duplo clique divide ao meio)';
    let y0 = 0, h0 = 0, alvo = null, total = 0;
    const alvoDe = () => (pos === 'cima' ? s.previousElementSibling : s.nextElementSibling);
    s.onpointerdown = ev => { alvo = alvoDe(); h0 = alvo.getBoundingClientRect().height; total = s.parentElement.getBoundingClientRect().height; y0 = ev.clientY; s.setPointerCapture(ev.pointerId); s.classList.add('arrasta'); ev.preventDefault(); };
    s.onpointermove = ev => { if (!s.classList.contains('arrasta')) return; const dy = ev.clientY - y0; f.h = Math.round(Math.max(90, Math.min(total - 120, pos === 'cima' ? h0 + dy : h0 - dy))); alvo.style.flex = `0 1 ${f.h}px`; };
    s.onpointerup = () => { s.classList.remove('arrasta'); salva(); };
    s.ondblclick = () => { f.h = Math.round(s.parentElement.getBoundingClientRect().height / 2); alvoDe().style.flex = `0 1 ${f.h}px`; salva(); };
    return s;
  }

  /* ---- guias: clique, fechar, arrastar */
  function marcador() {
    document.querySelectorAll('.drop-ind').forEach(x => x.remove());
  }
  function zonaDe(ev, grupoEl) {
    const r = grupoEl.getBoundingClientRect(); const x = ev.clientX - r.left, y = ev.clientY - r.top;
    const abas = grupoEl.querySelector('.abas'); const ar = abas.getBoundingClientRect();
    if (y <= ar.height + 2) {
      let idx = 0; const tabs = [...abas.querySelectorAll('.aba')];
      tabs.forEach((t, k) => { const tr = t.getBoundingClientRect(); if (ev.clientX > tr.left + tr.width / 2) idx = k + 1; });
      return { zona: 'abas', idx, tabs };
    }
    const fy = (y - ar.height) / Math.max(1, r.height - ar.height);
    if (fy > 0.66) return { zona: 'baixo' };          // parte de baixo: divide a coluna, a guia vai para baixo
    if (fy < 0.2) return { zona: 'cima' };
    if (x < r.width * 0.24) return { zona: 'esq' };
    if (x > r.width * 0.76) return { zona: 'dir' };
    return { zona: 'meio' };
  }
  function mostraMarca(grupoEl, z) {
    marcador(); const m = document.createElement('div'); m.className = 'drop-ind ' + z.zona;
    if (z.zona === 'abas') {
      const abas = grupoEl.querySelector('.abas'); const ar = abas.getBoundingClientRect(); const gr = grupoEl.getBoundingClientRect();
      let x = 4; if (z.tabs.length) { const ref = z.idx < z.tabs.length ? z.tabs[z.idx].getBoundingClientRect().left : z.tabs[z.tabs.length - 1].getBoundingClientRect().right; x = ref - gr.left; }
      m.style.left = x + 'px'; m.style.top = '0'; m.style.height = ar.height + 'px';
    }
    grupoEl.appendChild(m);
  }

  function mover(id, gid, z) {
    const origem = grupoDe(id); const alvo = layout.grupos.find(g => g.id === gid); if (!origem || !alvo) return;
    if (z.zona === 'meio' && origem === alvo) return;
    if (z.zona === 'cima' || z.zona === 'baixo') {          // divide na horizontal a coluna do grupo alvo
      if (origem === alvo && origem.tabs.length === 1) return;
      const dono = donoDe(alvo), caixaAlvo = corpo.querySelector('.grupo[data-g="' + alvo.id + '"]'), alt = caixaAlvo ? caixaAlvo.getBoundingClientRect().height : 600;
      origem.tabs = origem.tabs.filter(x => x !== id); if (origem.ativo === id && origem.tabs.length) origem.ativo = origem.tabs[0];
      const novo = { id: 'g' + (++cont), tabs: [id], ativo: id, com: dono.id, pos: z.zona, h: Math.max(140, Math.round(alt * 0.5)), w: 460 };
      layout.grupos.splice(layout.grupos.indexOf(dono) + 1, 0, novo);
      limpaVazios(); salva(); render(); return;
    }
    if ((z.zona === 'esq' || z.zona === 'dir') && origem === alvo && origem.tabs.length === 1) return;
    let idx = z.idx;
    if (z.zona === 'abas' && origem === alvo) { const k = origem.tabs.indexOf(id); if (k < idx) idx--; }
    origem.tabs = origem.tabs.filter(t => t !== id);
    if (origem.ativo === id && origem.tabs.length) origem.ativo = origem.tabs[0];
    if (z.zona === 'abas' || z.zona === 'meio') {
      alvo.tabs.splice(z.zona === 'abas' ? idx : alvo.tabs.length, 0, id); alvo.ativo = id;
    } else {
      const novo = { id: 'g' + (++cont), tabs: [id], ativo: id, w: id === 'estrutura' ? 290 : 420 };
      const pos = layout.grupos.indexOf(donoDe(alvo)) + (z.zona === 'dir' ? 1 : 0);
      layout.grupos.splice(pos, 0, novo);
    }
    limpaVazios();
    salva(); render();
  }

  /** trocar de guia dentro do mesmo grupo (Visual ⇄ TeX): só a guia que sai e a que entra mudam de lugar. render() desmontava e remontava TODOS os painéis
      (Estrutura, PDF com as páginas…), e cada um refazia o layout: ~300 ms num arquivo grande. */
  function trocaAtiva(g, id) {
    const d = corpo.querySelector('.grupo[data-g="' + g.id + '"]'), c = d && d.querySelector('.gcorpo'), velho = g.ativo;
    if (!d || !c || !el(id) || !el(velho)) { g.ativo = id; salva(); render(); return; }
    ROLAGENS.forEach(guardaLugar);
    g.ativo = id; salva();
    d.querySelectorAll('.aba').forEach(a => a.classList.toggle('ativa', a.dataset.p === id));
    pecas.appendChild(el(velho)); c.appendChild(el(id)); if (ehFerr(id)) inicializa(id);
    ROLAGENS.forEach(i => { const e = document.getElementById(i); if (e && !aVista(e)) escondida[i] = true; else { voltaLugar(i); escondida[i] = false; } });
    aoMudar();
    ROLAGENS.forEach(voltaLugar);          // o que a troca redesenhou (Visual, código) já está no lugar: confere a posição de novo
  }

  function ligaEventos() {
    corpo.addEventListener('click', ev => {
      const seta = ev.target.closest('.lado-seta'); if (seta) { alternaLado(seta.dataset.lado); return; }
      const mais = ev.target.closest('.aba-mais'); if (mais) { menuFerr(mais); return; }
      const a = ev.target.closest('.aba'); if (!a) return;
      const id = a.dataset.p;
      if (ev.target.closest('.x')) { fechar(id); return; }
      const g = grupoDe(id); if (g.ativo !== id) trocaAtiva(g, id);
    });
    corpo.addEventListener('dragstart', ev => {
      const a = ev.target.closest('.aba'); if (!a) return;
      arrasta = a.dataset.p; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', arrasta); a.classList.add('arrastando');
    });
    corpo.addEventListener('dragend', () => { arrasta = null; marcador(); corpo.querySelectorAll('.arrastando').forEach(x => x.classList.remove('arrastando')); });
    corpo.addEventListener('dragover', ev => {
      if (!arrasta) return; const g = ev.target.closest('.grupo'); if (!g) { marcador(); return; }
      ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; mostraMarca(g, zonaDe(ev, g));
    });
    corpo.addEventListener('dragleave', ev => { if (!corpo.contains(ev.relatedTarget)) marcador(); });
    corpo.addEventListener('drop', ev => {
      if (!arrasta) return; const g = ev.target.closest('.grupo'); if (!g) return;
      ev.preventDefault(); const z = zonaDe(ev, g); const id = arrasta; arrasta = null; marcador(); mover(id, g.dataset.g, z);
    });
  }

  /** menu do botão ＋: as guias de Ferramentas (✓ = já aberta; clicar abre, ou fecha se já estiver aberta) */
  let menuF = null;
  function menuFerr(bt) {
    if (menuF) { menuF.remove(); menuF = null; return; }
    const m = document.createElement('div'); m.className = 'ctxmenu'; m.style.zIndex = 95; menuF = m;
    const monta = () => { m.innerHTML = '<div class="cm-t muted" style="padding:4px 10px;font-size:.75rem">Ferramentas · arraste para reordenar</div>' + FERR.map(([k, n]) => `<button type="button" class="cm-i" draggable="true" data-k="ferr_${k}" data-f="${k}"><span class="ck">${aberto('ferr_' + k) ? '✓' : ''}</span>${n}</button>`).join(''); };
    monta();
    let arr = null;
    m.addEventListener('dragstart', ev => { const b = ev.target.closest('[data-f]'); if (!b) return; arr = b.dataset.f; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', arr); });
    m.addEventListener('dragover', ev => { const b = ev.target.closest('[data-f]'); if (!arr || !b) return; ev.preventDefault(); m.querySelectorAll('.cm-alvo').forEach(x => x.classList.remove('cm-alvo')); b.classList.add('cm-alvo'); });
    m.addEventListener('drop', ev => { const b = ev.target.closest('[data-f]'); if (!arr || !b) return; ev.preventDefault(); ferrMover(arr, b.dataset.f); arr = null; monta(); });
    m.addEventListener('dragend', () => { arr = null; m.querySelectorAll('.cm-alvo').forEach(x => x.classList.remove('cm-alvo')); });
    document.body.appendChild(m); const r = bt.getBoundingClientRect(); m.style.left = Math.max(4, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = (r.bottom + 3) + 'px';
    const fim = () => { if (menuF) { menuF.remove(); menuF = null; } document.removeEventListener('pointerdown', fora, true); };
    const fora = ev => { if (!m.contains(ev.target) && ev.target !== bt) fim(); };
    document.addEventListener('pointerdown', fora, true);
    m.addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (!b) return; fim(); const id = b.dataset.k; if (aberto(id) && visivel(id)) fechar(id); else abrir(id); });
  }

  /* ---- abrir / fechar */
  const ladoDe = g => { const cols = colunas(), ifx = cols.indexOf(flexGrupo()), i = cols.indexOf(donoDe(g)); return i < ifx ? 'esq' : i > ifx ? 'dir' : 'centro'; };
  const aberto = id => !!grupoDe(id);
  /** a guia está aberta, é a ativa do grupo e o grupo não está recolhido */
  const visivel = id => {
    const g = grupoDe(id); if (!g || g.ativo !== id) return false;
    const l = ladoDe(g); return !((l === 'esq' && layout.ocultaEsq) || (l === 'dir' && layout.ocultaDir));
  };
  const LAR = { estrutura: 'esq', pastas: 'esq', simbolos: 'esq', pdf: 'dir', tex: 'centro', desenho: 'centro', animacao: 'centro' };
  FERR.forEach(([k]) => { LAR['ferr_' + k] = 'centro'; });
  function abrir(id) {
    let g = grupoDe(id);
    if (!g) {
      layout.fechados = layout.fechados.filter(p => p !== id);
      const fx = flexGrupo(); const alvo = LAR[id] || 'dir';
      if (alvo === 'centro') g = grupoVisual();
      else if (alvo === 'esq') { g = colunas()[0] !== fx ? colunas()[0] : null; if (!g) { g = { id: 'g' + (++cont), tabs: [], ativo: id, w: 290 }; layout.grupos.unshift(g); } }
      else { const u = colunas()[colunas().length - 1]; g = u !== fx ? u : null; if (!g) { g = { id: 'g' + (++cont), tabs: [], ativo: id, w: 460 }; layout.grupos.push(g); } }
      g.tabs.push(id);
    }
    const l = ladoDe(g); if (l === 'esq') layout.ocultaEsq = false; if (l === 'dir') layout.ocultaDir = false;
    g.ativo = id; salva(); render();
  }
  function fechar(id) {
    const g = grupoDe(id); if (!g || FIXAS.includes(id)) return;
    if (layout.grupos.length === 1 && g.tabs.length === 1) return;          // sempre sobra uma guia
    g.tabs = g.tabs.filter(t => t !== id); layout.fechados.push(id);
    if (g.ativo === id) g.ativo = g.tabs[0];
    limpaVazios();
    salva(); render();
  }
  const alterna = id => { if (aberto(id)) fechar(id); else abrir(id); };
  /** recolhe ou reabre todas as colunas à esquerda ('esq') ou à direita ('dir') do Visual */
  function alternaLado(lado) {
    if (lado === 'esq') layout.ocultaEsq = !layout.ocultaEsq; else layout.ocultaDir = !layout.ocultaDir;
    ROLAGENS.forEach(guardaLugar);          // display:none zera a rolagem
    aplicaLados();
    ROLAGENS.forEach(i => { const e = document.getElementById(i); if (e && !aVista(e)) escondida[i] = true; else { voltaLugar(i); escondida[i] = false; } });
    setTimeout(salva, 0);          // grava depois de pintar
  }
  function reset() { layout = padrao(); salva(); render(); }

  G.TexDock = { dica, init, render, abrir, fechar, alterna, alternaLado, aberto, visivel, reset, nomes: NOMES, paineis: Object.keys(NOMES), ligaEventos, hooks, ferr: FERR, ferrMover, inicializa };
})(window);
