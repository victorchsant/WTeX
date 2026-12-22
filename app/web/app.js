/* WTeX — interface: documento em HTML editável, estrutura lateral, fórmulas (código + MathLive), PDF. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const P = window.TexParser, R = window.TexRender;
  const ls = {
    get(k, d) { try { const v = localStorage.getItem('wtex_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('wtex_' + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } }
  };
  const api = async (url, opt) => {
    const r = await fetch(url, opt); let j = null;
    try { j = await r.json(); } catch (e) { /* sem corpo */ }
    if (!r.ok) throw Object.assign(new Error((j && j.erro) || r.statusText), { status: r.status, dados: j });
    return j;
  };
  const post = (url, body) => api(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const esc = R.esc;

  const modoVis = () => opc.modo === 'visual' || opc.modo === 'hibrido';          // edição direta no texto (o Híbrido só muda o jeito de editar fórmulas)
  const FILTRO_PADRAO = { secoes: true, slides: true, provas: false, equacoes: false, paragrafos: false, outros: false };
  const opc = Object.assign({ tema: 'auto', reto: false, zoom: 1, larg: 'folha', comentarios: false, rotulos: false, colorir: false, cores: {}, filtro: {}, modo: 'codigo', pacotes: 'perguntar', barrasOff: {}, vz: 1, vzAuto: true, largPx: 0 }, ls.get('opc', {}));
  const Hooks = {};                                  // ganchos preenchidos por modo_visual.js (edição sem código)
  opc.filtro = Object.assign({}, FILTRO_PADRAO, opc.filtro); opc.cores = opc.cores || {};
  const salvaOpc = () => ls.set('opc', opc);
  const Dock = window.TexDock;

  const S = { doc: null, caminho: '', enc: 'utf-8', bom: false, mtime: 0, sujo: false, hist: [], futuro: [], ctx: null, fnBase: [], alt: {}, ed: null, pop: null,
    lista: [], recolhidos: new Set(), pdf: null, arrasta: null, rascTimer: 0, codTimer: 0 };

  let toastT = 0;
  function aviso(t, ms = 2800) {
    const el = $('#toast'); el.textContent = t; el.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { el.hidden = true; }, ms);
  }
  /** texto de estado do topo; 'compilando…' fica fixo (com animação) até acabar, sem ser apagado pelo "salvo automaticamente" */
  let ocupado = '';
  const status = t => { if (ocupado) return; $('#status').textContent = t || ''; };          // durante a compilação só o fim dela mexe no texto
  function statusOcupado(t, soBotao) { ocupado = t; const el = $('#status'); el.textContent = soBotao ? '' : t; el.classList.toggle('ocupado', !soBotao);          /* soBotao: a rodinha do Compilar já diz tudo */ document.documentElement.classList.add('wt-ocupado'); $('#bt-compilar').setAttribute('aria-busy', 'true'); }          // wt-ocupado: rodinha que aparece em qualquer tamanho de janela
  function statusFim(t) { ocupado = ''; const el = $('#status'); el.classList.remove('ocupado'); el.textContent = t || ''; document.documentElement.classList.remove('wt-ocupado'); $('#bt-compilar').removeAttribute('aria-busy'); }

  /* ------------------------------------------------------------ aparência */
  /** tema "Auto": claro das 6h às 18h, escuro no resto do dia (confere a cada 30 s e troca sozinho) */
  const temaEfetivo = () => { if (opc.tema === 'custom') return opc.temaEsc ? 'escuro' : 'claro'; if (opc.tema !== 'auto') return opc.tema; const h = new Date().getHours(); return (h >= 6 && h < 18) ? 'claro' : 'escuro'; };
  setInterval(() => { const t = temaEfetivo(), r = document.documentElement; if (r.getAttribute('data-tema') !== t) r.setAttribute('data-tema', t); }, 30000);
  /** tema PERSONALIZADO: a partir de uma cor (matiz e saturação) gera toda a paleta, em versão clara ou escura */
  const VARS_TEMA = ['--bg', '--card', '--soft', '--line', '--chip', '--ink', '--muted', '--accent', '--destaque', '--papel', '--papel-ink', '--sel', '--lnk'];
  function hexHsl(hex) {
    const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, l = (mx + mn) / 2;
    let h = 0; if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [(h * 60 + 360) % 360, d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0, l * 100];
  }
  const hsl = (h, s, l) => 'hsl(' + Math.round(h) + ' ' + Math.round(Math.max(0, Math.min(100, s))) + '% ' + Math.round(l * 10) / 10 + '%)';
  const intVal = k => k === undefined || k === null || isNaN(+k) ? 50 : Math.max(0, Math.min(100, +k));
  /** cor dos detalhes com intensidade 0–100 (50 = a cor escolhida; 0 = quase cinza; 100 = saturada ao máximo) */
  function corDetalhe(hex, k) {
    const [h, s, l] = hexHsl(hex), f = intVal(k) / 50, s2 = f <= 1 ? s * f : s + (100 - s) * (f - 1), l2 = f <= 1 ? l : l + (46 - l) * (f - 1) * .5;
    return hsl(h, s2, l2);
  }
  function paletaTema(hex, esc, inten) {          // inten 0–100 (50 = padrão): 0 deixa tudo quase neutro, 100 pinta fundo, cartões e linhas com a cor de verdade
    const [h, s0] = hexHsl(hex), f = intVal(inten) / 50, s = Math.min(100, Math.max(s0, 28) * f), ac = Math.max(s0, 45), g = Math.max(0, f - 1), n = Math.min(1, f);
    const L = (a, b) => a + (b - a) * g;          // g de 0 a 1 acima de 50: escurece (claro) ou clareia (escuro) as superfícies para a cor aparecer
    return esc ? { '--bg': hsl(h, s * .6, L(10, 17)), '--card': hsl(h, s * .55, L(15, 23)), '--soft': hsl(h, s * .55, L(12.5, 20)), '--line': hsl(h, s * .5, L(27, 38)), '--chip': hsl(h, s * .55, L(21, 30)), '--ink': hsl(h, s * .25 * n, 92), '--muted': hsl(h, s * .2 * n, 72), '--accent': hsl(h, ac, 68), '--papel': hsl(h, s * .55, L(13, 21)), '--papel-ink': hsl(h, s * .2 * n, 93), '--sel': hsl(h, s * .65, L(27, 38)), '--lnk': hsl(h, Math.max(s0, 60), 72) }
      : { '--bg': hsl(h, s * .62, L(91, 80)), '--card': hsl(h, s * .5, L(98, 92)), '--soft': hsl(h, s * .55, L(95, 87)), '--line': hsl(h, s * .5, L(80, 66)), '--chip': hsl(h, s * .55, L(87, 74)), '--ink': hsl(h, s * .5, 11), '--muted': hsl(h, s * .22, 34), '--accent': hsl(h, ac, 38), '--papel': hsl(h, s * .3, L(99.5, 96)), '--papel-ink': hsl(h, s * .3, 10), '--sel': hsl(h, s * .75, L(86, 70)), '--lnk': hsl(h, Math.max(s0, 55), 36) };
  }
  const IDIOMAS_ORT = [['pt', 'Português'], ['en', 'English'], ['es', 'Español'], ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano']];          // dicionários em web/vendor/dic/ (testes/gera_dicionarios.py)
  const ROTULO_MODO ={ codigo: 'Modo TeX', visual: 'Modo Visual', hibrido: 'Modo Híbrido' };
  function aplicaOpc() {
    const r = document.documentElement;
    r.setAttribute('data-tema', temaEfetivo());
    const temaEnv = opc.tema === 'custom' ? temaEfetivo() : opc.tema;
    setTimeout(() => enviaTemaAbertura(temaEnv), 0);          // a abertura de carregamento (splash.py) lê isto na próxima vez; depois de aplicadas as cores
    const estiloCaixas = opc.estilo || (opc.reto ? 'reto' : 'medio');          // medio (cantos suaves, padrão) | redondo | reto (pontas)
    if (estiloCaixas === 'reto' || estiloCaixas === 'medio') r.setAttribute('data-estilo', estiloCaixas); else r.removeAttribute('data-estilo');
    r.style.setProperty('--zoom', opc.zoom);
    if (/^#[0-9a-f]{6}$/i.test(opc.cor || '')) { const cd = corDetalhe(opc.cor, opc.intDet); r.style.setProperty('--accent', cd); r.style.setProperty('--destaque', cd); r.style.setProperty('--sel', 'color-mix(in srgb, ' + cd + ' 16%, var(--card))'); r.setAttribute('data-cor', '1'); }          // cor geral do programa (escolhida no menu ☰)
    else { ['--accent', '--destaque', '--sel'].forEach(v => r.style.removeProperty(v)); r.removeAttribute('data-cor'); }
    if (opc.grClaro) r.setAttribute('data-gr-claro', '1'); else r.removeAttribute('data-gr-claro');
    if (opc.tema === 'custom' && /^#[0-9a-f]{6}$/i.test(opc.corTema || '')) {          // tema personalizado (menu ☰ > Aparência > Personalizado)
      const pal = paletaTema(opc.corTema, !!opc.temaEsc, opc.intTema); Object.entries(pal).forEach(([k, v]) => r.style.setProperty(k, v)); r.style.setProperty('--destaque', pal['--accent']); if (/^#[0-9a-f]{6}$/i.test(opc.cor || '')) { const cd = corDetalhe(opc.cor, opc.intDet); ['--accent', '--destaque', '--lnk'].forEach(v => r.style.setProperty(v, cd)); r.style.setProperty('--sel', 'color-mix(in srgb, ' + cd + ' 22%, var(--card))'); }          // cor dos detalhes escolhida: vale também no tema personalizado
     r.style.colorScheme = opc.temaEsc ? 'dark' : 'light'; r.setAttribute('data-tema-custom', '1');
    } else if (r.hasAttribute('data-tema-custom')) { VARS_TEMA.forEach(v => r.style.removeProperty(v)); r.style.removeProperty('color-scheme'); r.removeAttribute('data-tema-custom'); if (/^#[0-9a-f]{6}$/i.test(opc.cor || '')) { const cd = corDetalhe(opc.cor, opc.intDet); r.style.setProperty('--accent', cd); r.style.setProperty('--destaque', cd); r.style.setProperty('--sel', 'color-mix(in srgb, ' + cd + ' 16%, var(--card))'); } }          // Gráfico: no tema escuro as telas ficam escuras, a menos que se peça claro
    $('#papel').dataset.larg = opc.larg; $('#papel').classList.toggle('colorir', !!opc.colorir);
    if (opc.larg === 'custom') $('#papel').style.setProperty('--larg', (opc.largPx || 820) + 'px'); else $('#papel').style.removeProperty('--larg');          // largura escolhida nos botões/controle
    r.dataset.modo = opc.modo; $('#ribbon').hidden = !modoVis(); if (window.TexRico) window.TexRico.hibrido = opc.modo === 'hibrido'; aplicaBarras(); aplicaVZoom();
    r.dataset.corretor = opc.corretor === false ? 'off' : 'on';
    document.querySelectorAll('.rico, .bib-txt, .com-ed').forEach(e => { e.spellcheck = false; });          // quem sublinha é o corretor próprio (ortografia.js)
    document.querySelectorAll('#menu [data-modom]').forEach(b => b.classList.toggle('on', b.dataset.modom === opc.modo));
    $('#bt-modo').textContent = ROTULO_MODO[opc.modo] || ROTULO_MODO.codigo; $('#bt-modo').classList.toggle('on', opc.modo === 'visual'); $('#bt-modo').classList.toggle('modo-hib', opc.modo === 'hibrido');          // Visual: escuro; Híbrido: cinza; TeX: sem destaque
    if (Hooks.aoMudarModo) Hooks.aoMudarModo();
    if (window.IconesPB) window.IconesPB.define(opc.icones);          // ícones: coloridos (padrão) ou preto e branco
    if (window.WTeX && window.WTeX.enviaTemaBib) window.WTeX.enviaTemaBib();          // o TexAnalyst (Biblioteca) usa o mesmo tema
  }
  /** o ⌕ da busca fica na barra de guias do painel em uso (Visual, TeX ou PDF) */
  function lupasNasBarras() {
    document.querySelectorAll('.abas .b-lupa').forEach(e => e.remove());
    ['visual', 'tex', 'pdf'].forEach(id => {
      if (!Dock.visivel(id)) return;
      const aba = document.querySelector(`.aba[data-p="${id}"]`); if (!aba) return;
      const barra = aba.parentElement, bt = document.createElement('button');
      bt.type = 'button'; bt.className = 'b-lupa'; bt.dataset.alvo = id; bt.textContent = '⌕'; bt.title = 'Buscar' + (id === 'visual' ? ' no documento' : id === 'tex' ? ' no código' : ' no PDF') + ' (Ctrl+F)';
      const seta = barra.querySelector('.pdf-seta'); if (seta) barra.insertBefore(bt, seta); else barra.appendChild(bt);
      if (id === 'pdf') { try { ordenaIconesPdf(); } catch (e) { /* a guia PDF ainda não foi montada */ } }
      if (id !== 'pdf') { const ir = document.createElement('button'); ir.type = 'button'; ir.className = 'b-lupa b-pdf'; ir.textContent = '↗'; ir.title = 'Mostrar no PDF o ponto em que você está (Ctrl+Alt+P)'; barra.insertBefore(ir, bt); bt.style.marginLeft = '0'; }
    });
  }
  document.addEventListener('click', ev => {
    const l = ev.target.closest('.b-lupa'); if (!l) return;
    if (l.classList.contains('b-pdf')) { if (Hooks.mostrarNoPdf) Hooks.mostrarNoPdf(); return; }
    if (Hooks.abrirBusca) { ev.stopPropagation(); Hooks.abrirBusca(l.dataset.alvo); }
  });
  /** barras que se escondem: topo, abas dos documentos, faixa do Modo Visual e guias dos painéis; a seta no alto traz tudo de volta */

  // ---- janela sem a barra do Windows (anfitrião pywebview: o servidor abre a página com ?sm=1) ----
  const SM = new URLSearchParams(location.search).get('sm') === '1';
  function iniciaSemMoldura() {
    if (!SM) return;
    document.documentElement.classList.add('sm');
    ['#sm-ctrl', '#sm-alca', '#sm-bordas'].forEach(q => { const e = $(q); if (e) e.hidden = false; });
    const pw = () => window.pywebview && window.pywebview.api;
    const chama = (m, ...a) => { try { const f = pw(); return f && f[m] ? f[m](...a) : null; } catch (e) { return null; } };
    const sincroniza = async () => { const m = await chama('maximizada'); document.documentElement.classList.toggle('maxim', !!m); const b = $('#sm-max'); if (b) { b.innerHTML = m ? '&#10064;' : '&#9633;'; b.title = m ? 'Restaurar' : 'Maximizar'; } };
    $('#sm-min').onclick = () => chama('minimizar');
    $('#sm-max').onclick = async () => { await chama('alternar_maximizar'); sincroniza(); };
    $('#sm-fechar').onclick = () => { try { salvaAoFechar(); sincronizaConfig(true); } catch (e) { /* ignora */ } setTimeout(() => chama('fechar'), 150); };
    // arrastar: o deslocamento (em px da tela) desde o início é aplicado pelo Python; rAF limita a frequência
    const gesto = (el, ev, aoMover, aoFim) => {
      if (ev.button !== 0) return;
      ev.preventDefault();
      const x0 = ev.screenX, y0 = ev.screenY, k = window.devicePixelRatio || 1;
      let pend = null, vivo = true;
      const pronto = chama('gesto_inicio');
      const passo = () => { if (!vivo) return; if (pend) { const [dx, dy] = pend; pend = null; aoMover(Math.round(dx * k), Math.round(dy * k)); } requestAnimationFrame(passo); };
      const mv = e => { pend = [e.screenX - x0, e.screenY - y0]; };
      const fim = () => { vivo = false; if (pend) { const [dx, dy] = pend; pend = null; aoMover(Math.round(dx * k), Math.round(dy * k)); } el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', fim); el.removeEventListener('pointercancel', fim); try { el.releasePointerCapture(ev.pointerId); } catch (e) { /* ignora */ } if (aoFim) aoFim(); sincroniza(); };
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ignora */ }
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', fim); el.addEventListener('pointercancel', fim);
      Promise.resolve(pronto).then(() => requestAnimationFrame(passo));
    };
    const alcas = $('.topo'), alca2 = $('#sm-alca');
    const aoPressionar = ev => { if (ev.target.closest('button,input,select,textarea,a,.menu,.menu-wrap,.status,.logo')) return; gesto(ev.currentTarget, ev, (dx, dy) => chama('gesto_mover', dx, dy)); };
    const aoDuplo = ev => { if (ev.target.closest('button,input,select,textarea,a,.menu,.menu-wrap,.logo')) return; $('#sm-max').click(); };
    [alcas, alca2].forEach(e => { if (e) { e.addEventListener('pointerdown', aoPressionar); e.addEventListener('dblclick', aoDuplo); } });
    $('#sm-bordas').addEventListener('pointerdown', ev => { const b = ev.target.dataset && ev.target.dataset.b; if (b) gesto(ev.target, ev, (dx, dy) => chama('gesto_tamanho', b, dx, dy)); });
    window.addEventListener('pywebviewready', () => { sincroniza(); chama('titulo', document.title); });
    const t0 = document.title; new MutationObserver(() => chama('titulo', document.title)).observe(document.querySelector('title'), { childList: true });
    chama('titulo', t0);
  }
  /** menu ☰ > Janela sem a barra do Windows: abre a outra janela (o servidor escolhe o anfitrião) e fecha esta */
  async function trocaMoldura(sem) {
    opc.semMoldura = sem; salvaOpc();
    try { fechaTudo(true); } catch (e) { /* ignora */ }
    try { salvaAoFechar(); } catch (e) { /* ignora */ }
    try { sincronizaConfig(true); } catch (e) { /* ignora */ }
    await new Promise(r => setTimeout(r, 700));               // dá tempo de o espelho de config.json chegar ao servidor
    let r = null;
    try { r = await post('/api/janela/trocar', { sem }); } catch (e) { /* ignora */ }
    if (!r || !r.ok) { opc.semMoldura = !sem; salvaOpc(); aviso((r && r.erro) || 'Não consegui abrir a outra janela.', 6000); desenhaMenu(recentesCache); return; }
    setTimeout(() => { if (SM && window.pywebview && window.pywebview.api) window.pywebview.api.fechar(); else window.close(); }, 1500);
  }
  const BARRAS = [['topo', 'Barra superior'], ['docs', 'Abas dos documentos'], ['ribbon', 'Barra de ferramentas (Visual e Híbrido)'], ['guias', 'Guias dos painéis']];
  function aplicaBarras() {
    const r = document.documentElement, off = opc.barrasOff || {};
    BARRAS.forEach(([k]) => r.classList.toggle('sem-' + k, !!off[k]));
    const alguma = BARRAS.some(([k]) => off[k]), seta = $('#bar-seta');
    if (seta) { seta.className = 'chev' + (alguma ? '' : ' chev-up'); seta.title = alguma ? 'Mostrar as barras (Ctrl+Shift+B)' : 'Esconder as barras (Ctrl+Shift+B)'; }
  }
  /** só a barra de ferramentas do Visual/Híbrido (a faixa com negrito, listas, fórmula…) */
  function alternaFaixa() { opc.barrasOff = Object.assign({}, opc.barrasOff, { ribbon: !(opc.barrasOff || {}).ribbon }); salvaOpc(); aplicaBarras(); }
  $('#rb-esconder').onclick = alternaFaixa;
  function alternaBarras() {
    const off = opc.barrasOff || {}, alguma = BARRAS.some(([k]) => off[k]);
    opc.barrasOff = alguma ? {} : { topo: true, docs: true, ribbon: true, guias: true };
    salvaOpc(); aplicaBarras();
  }
  /** zoom da folha no Visual (como o do PDF): acima de 100% a folha cresce e aparece a barra de rolagem horizontal */
  /** notas laterais (\marginpar): todas na mesma coluna, na altura de onde foram escritas, empilhadas sem se sobrepor (vale também dentro de listas e caixas) */
  let notasT = 0;
  function agendaNotas() { clearTimeout(notasT); notasT = setTimeout(arrumaNotas, 70); }
  function arrumaNotas() {
    const papel = $('#papel'); if (!papel || !papel.classList.contains('com-margem')) return;
    const ms = [...papel.querySelectorAll('.marg')].filter(m => !m.closest('.rchip') && m.closest('.bl'));
    ms.forEach(m => { m.style.top = ''; });
    const z = vzEf, p0 = papel.getBoundingClientRect().top;
    const nat = ms.map(m => { const r = m.getBoundingClientRect(), bl = m.closest('.bl').getBoundingClientRect(); return { m, y: (r.top - p0) / z, blTop: (bl.top - p0) / z, h: r.height / z }; });
    let fundo = -1e9;
    nat.forEach(n => { const y = Math.max(n.y, fundo + 6); n.m.style.top = (y - n.blTop) + 'px'; fundo = y + n.h; });
  }
  new ResizeObserver(agendaNotas).observe($('#papel'));
  /** zoom da folha: a folha tem largura fixa e o zoom escala tudo (como no PDF). Automático = o maior (até 100%) em que a folha cabe na janela;
      manual = o que você escolher; acima do que cabe aparece a barra de rolagem horizontal */
  let vzEf = 1;
  function vzAutomatico() {
    const c = $('#centro'), p = $('#papel'); if (!c || !p || !p.offsetWidth) return 1;
    return Math.max(0.4, Math.min(1, (c.clientWidth - 48) / p.offsetWidth));
  }
  function aplicaVZoom() {
    const p = $('#papel'); if (!p) return;
    vzEf = opc.vzAuto ? Math.round(vzAutomatico() * 100) / 100 : (opc.vz || 1);
    p.style.setProperty('--vz', vzEf);
    const e = $('#vz-pct'); if (e) { e.textContent = (opc.vzAuto ? '↔ ' : '') + Math.round(vzEf * 100) + '%'; e.title = opc.vzAuto ? 'Ajustado à janela: clique para 100%' : 'Clique para ajustar à janela'; }
    agendaNotas();
  }
  /** largura da folha em pixels (antes do zoom): ⇤ ⇥ do controle ou o controle deslizante do menu */
  function mudaLargura(d, px) {
    const p = $('#papel'), atual = opc.larg === 'custom' ? (opc.largPx || 820) : Math.round(p.offsetWidth - (p.classList.contains('com-margem') ? 230 : 0));
    opc.largPx = Math.max(360, Math.min(2400, px || (atual + d * 80))); opc.larg = 'custom'; salvaOpc(); aplicaOpc(); agendaNotas();
    aviso('Largura da folha: ' + opc.largPx + ' px', 1500);
  }
  function mudaVZoom(d) {
    const c = $('#centro'), fy = c.scrollHeight ? c.scrollTop / c.scrollHeight : 0;
    if (d === 0) { if (opc.vzAuto) { opc.vzAuto = false; opc.vz = 1; } else opc.vzAuto = true; }
    else { opc.vz = Math.max(0.4, Math.min(3, Math.round((vzEf + d * 0.1) * 100) / 100)); opc.vzAuto = false; }
    salvaOpc(); aplicaVZoom(); c.scrollTop = fy * c.scrollHeight;
  }
  { let larg = -1; new ResizeObserver(es => { const w = Math.round(es[es.length - 1].contentRect.width); if (w === larg) return; larg = w; if (opc.vzAuto) aplicaVZoom(); }).observe($('#centro')); }          // o zoom automático só depende da largura: esconder uma barra de cima não refaz a folha
  { const el = document.createElement('div'); el.className = 'vzoom'; el.id = 'vzoom';
    el.innerHTML = '<button type="button" data-w="-1" title="Folha mais estreita">⇤</button><button type="button" data-w="1" title="Folha mais larga">⇥</button><span class="vz-sep"></span><button type="button" data-z="-1" title="Diminuir o zoom (Ctrl + roda do mouse)">−</button><button type="button" id="vz-pct" data-z="0" title="Ajustar à janela">100%</button><button type="button" data-z="1" title="Aumentar o zoom (Ctrl + roda do mouse)">+</button>';
    el.addEventListener('click', ev => {
      const bw = ev.target.closest('[data-w]'); if (bw) { mudaLargura(+bw.dataset.w); return; }
      const b = ev.target.closest('[data-z]'); if (b) mudaVZoom(+b.dataset.z);
    });
    $('#p-visual').appendChild(el);
    $('#centro').addEventListener('wheel', ev => { if (!ev.ctrlKey) return; ev.preventDefault(); mudaVZoom(ev.deltaY < 0 ? 1 : -1); }, { passive: false }); }
  /** largura da folha pela própria borda: ao passar o mouse na margem esquerda ou direita da folha o cursor vira ↔; arrastar muda a largura (as duas bordas juntas, a folha fica centralizada) */
  {
    const larguraAtual = () => { const p = $('#papel'); return opc.larg === 'custom' ? (opc.largPx || 820) : Math.round(p.offsetWidth - (p.classList.contains('com-margem') ? 230 : 0)); };
    const lado = (ev, p) => { const r = p.getBoundingClientRect(), z = 7 * vzEf; return ev.clientX - r.left < z ? 'e' : r.right - ev.clientX < z ? 'd' : ''; };
    let arr = null;
    const c = $('#centro');
    c.addEventListener('pointermove', ev => {
      const p = $('#papel'); if (!p || arr) return;
      const l = ev.target === p ? lado(ev, p) : '';
      p.classList.toggle('borda-e', l === 'e'); p.classList.toggle('borda-d', l === 'd');
    });
    c.addEventListener('pointerleave', () => { const p = $('#papel'); if (p && !arr) p.classList.remove('borda-e', 'borda-d'); });
    c.addEventListener('pointerdown', ev => {
      const p = $('#papel'); if (!p || ev.button !== 0 || ev.target !== p) return;
      const l = lado(ev, p); if (!l) return;
      ev.preventDefault();
      arr = { l, x0: ev.clientX, w0: larguraAtual(), z: vzEf || 1 };
      c.setPointerCapture(ev.pointerId); c.classList.add('arrastando-borda'); p.style.setProperty('--vz', arr.z);
    });
    c.addEventListener('pointermove', ev => {
      if (!arr) return;
      const dx = (arr.l === 'd' ? ev.clientX - arr.x0 : arr.x0 - ev.clientX) * 2 / arr.z;
      opc.larg = 'custom'; opc.largPx = Math.max(360, Math.min(2400, Math.round((arr.w0 + dx) / 10) * 10));
      $('#papel').style.setProperty('--larg', opc.largPx + 'px'); agendaNotas();
    });
    const solta = () => {
      if (!arr) return; arr = null; c.classList.remove('arrastando-borda');
      const p = $('#papel'); p.classList.remove('borda-e', 'borda-d'); salvaOpc(); aplicaOpc(); aplicaVZoom(); agendaNotas();
      aviso('Largura da folha: ' + opc.largPx + ' px', 1500);
    };
    c.addEventListener('pointerup', solta); c.addEventListener('pointercancel', solta);
  }
  const seta = document.createElement('button'); seta.id = 'bar-seta'; seta.type = 'button'; seta.onclick = alternaBarras; document.body.appendChild(seta);
  async function telaCheia() {
    try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen(); } catch (e) { aviso('Não foi possível alternar a tela cheia: ' + e.message, 4000); }
  }
  document.addEventListener('fullscreenchange', () => { const b = $('#bt-tela'); if (b) { b.classList.toggle('on', !!document.fullscreenElement); b.title = document.fullscreenElement ? 'Sair da tela cheia (F11 ou Esc)' : 'Tela cheia (F11)'; } });
  /** botões ◧ e ▭ acompanham as guias abertas */
  function marcaBotoes() {
    try { desenhaGuiasPdf(); } catch (e) { /* a guia PDF ainda não foi montada */ }
    lupasNasBarras();
    try { if (opc.vzAuto) aplicaVZoom(); } catch (e) { /* ainda não montado */ }          // a largura do painel pode ter mudado
    if (Dock.visivel('tex')) atualizaCod();
    if (Dock.visivel('simbolos')) montaSimbolos();
    if (Dock.visivel('visual') && S.doc) desenhaPerto();          // o Visual voltou: o que foi reconstruído enquanto estava escondido é desenhado agora
    if (Hooks.aoMudarGuias) Hooks.aoMudarGuias();
  }

  /* ------------------------------------------------------------ texto do documento */
  const textoCompleto = () => { const t = P.serializar(S.doc); return S.doc.eol === '\r\n' ? t.replace(/\r?\n/g, '\r\n') : t; };

  function recalculaFn() {
    S.fnBase = S.doc.blocos.map(b => b.fn0 || 0);          // calculado em P.numerar (conta também as notas criadas por macros)
  }
  function novoCtx() {
    S.ctx = R.novoCtx(S.doc, { mostrarComentarios: opc.comentarios, mostrarRotulos: opc.rotulos, caminho: S.caminho, visual: modoVis() });
  }

  function mudou() {
    S.sujo = S.base !== textoCompleto(); atualizaTitulo();
    clearTimeout(S.rascTimer); S.rascTimer = setTimeout(() => { post('/api/rascunho', { caminho: S.caminho, texto: textoCompleto() }).catch(() => {}); }, 2500);
    clearTimeout(S.codTimer); S.codTimer = setTimeout(atualizaCod, 400);
    clearTimeout(S.autoT); S.autoT = setTimeout(autoSalvar, 1500);
    atualizaDesfaz();
    if (Hooks.aoMudouDoc) Hooks.aoMudouDoc();          // o verificador de erros reanalisa depois de uma pausa
  }

  /* ---- salvamento automático do .tex: logo após cada alteração, a cada 20 s se algo ficou pendente e ao fechar */
  const horaTxt = () => new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  async function autoSalvar() {
    if (!S.doc || !S.sujo || !S.caminho || S.autoPausado || S.salvando) return;
    S.salvando = true;
    try {
      const texto = textoCompleto();
      const r = await post('/api/salvar', { caminho: S.caminho, texto, enc: S.enc, bom: S.bom, mtime: S.mtime, auto: true });
      S.mtime = r.mtime; S.base = texto; S.sujo = S.base !== textoCompleto(); atualizaTitulo(); status('salvo automaticamente às ' + horaTxt());
      if (!S.sujo) clearTimeout(S.rascTimer);          // o rascunho pendente ficou igual ao arquivo: não precisa mais
      if (S.sujo) { clearTimeout(S.autoT); S.autoT = setTimeout(autoSalvar, 1500); }
    } catch (e) {
      if (e.status === 409) { S.autoPausado = true; aviso('O arquivo foi alterado fora do WTeX: o salvamento automático foi pausado. Use Salvar para decidir (as suas alterações estão no rascunho).', 9000); }
      else status('falha no salvamento automático');
    } finally { S.salvando = false; }
  }
  setInterval(autoSalvar, 20000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { try { fechaTudo(true); } catch (e) { /* ignora */ } autoSalvar(); } });
  /** ao fechar a janela: aplica a edição aberta e envia o texto antes de a página sumir (beacon; vale até ~64 KB, o resto já foi salvo pelo automático) */
  function salvaAoFechar() {
    try { fechaTudo(true); } catch (e) { /* ignora */ }
    const envia = (cam, texto, enc, bom, mtime, pausado) => {
      const corpo = JSON.stringify(cam && !pausado ? { caminho: cam, texto, enc, bom, mtime, auto: true } : { caminho: cam, texto });
      const url = cam && !pausado ? '/api/salvar' : '/api/rascunho';
      try { if (!navigator.sendBeacon(url, new Blob([corpo], { type: 'application/json' }))) fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: corpo }).catch(() => {}); } catch (e) { /* ignora */ }
    };
    if (S.doc && S.sujo) envia(S.caminho, textoCompleto(), S.enc, S.bom, S.mtime, S.autoPausado);
    docs.forEach((d, i) => { if (i !== atual && !d.pendente && d.sujo && d.caminho) envia(d.caminho, textoDe(d), d.enc, d.bom, d.mtime, d.autoPausado); });          // os outros arquivos abertos
  }
  /* "Salvar" só fica ativo quando há o que salvar: alteração ainda não gravada (inclusive num campo ou no código ainda em edição) ou documento sem arquivo */
  function atualizaSalvar() {
    const campoMudado = !!(S.ed && S.ed.rich && S.ed.rich.estado && S.ed.rich.estado.mudou), bt = $('#bt-salvar');
    const nada = !!S.doc && !!S.caminho && !S.sujo && !campoMudado;
    bt.disabled = nada; bt.title = nada ? 'Nada para salvar: o arquivo já está gravado' : 'Salvar (Ctrl+S)';
  }
  document.addEventListener('input', ev => {          // começou a escrever: já há o que salvar, antes mesmo de o texto entrar no documento
    if (ev.target.closest && ev.target.closest('#papel .editando, #cod, .cm-wtex, .pop textarea, .pop math-field, .ed-src')) $('#bt-salvar').disabled = false;
  }, true);
  document.addEventListener('click', () => setTimeout(atualizaSalvar, 60), true);          // botões que mudam o campo sem digitar, e fechar sem alterar
  function atualizaTitulo() {
    atualizaSalvar();
    const nome = S.caminho ? S.caminho.split(/[\\/]/).pop() : 'Sem título';
    $('#nome').textContent = nome; $('#caminho').textContent = S.caminho; $('#sujo').hidden = !S.sujo;
    document.title = (S.sujo ? '● ' : '') + nome + ' — WTeX';
    desenhaAbasDocs();
    try { desenhaGuiasPdf(); } catch (e) { /* a guia PDF ainda não foi montada */ }          // a guia do PDF leva o nome do arquivo
    if (Hooks.aoMudarModo) Hooks.aoMudarModo();
  }
  function atualizaDesfaz() { $('#bt-desfaz').disabled = !S.hist.length; $('#bt-refaz').disabled = !S.futuro.length; }

  /** aplica uma alteração ao documento guardando o estado anterior para desfazer */
  function transacao(fn) {
    const antes = textoCompleto();
    const r = fn();
    if (r === false) return false;
    if (textoCompleto() === antes) { reconstroi(); mudou(); return true; }          // nada mudou de fato: não cria um passo vazio no histórico
    S.hist.push(antes); if (S.hist.length > 200) S.hist.shift();
    { let tot = 0; for (const t of S.hist) tot += t.length; while (S.hist.length > 20 && tot > 40e6) tot -= S.hist.shift().length; }          // documento enorme: poucos passos, mas a memória não cresce sem limite
    S.futuro.length = 0;
    reconstroi(); mudou();
    return true;
  }
  function reconstroi() {
    P.numerar(S.doc); recalculaFn(); novoCtx(); if (!atualizaPapel()) construirPapel(); desenhaLateral();
  }
  /** o que está sendo digitado (campo de bloco aberto ou guia TeX) entra no histórico antes de voltar/avançar */
  function fechaPendencias() { if (Hooks.aplicaTexAgora) Hooks.aplicaTexAgora(); fechaTudo(true); }
  /** troca o documento inteiro por `novo` como UM passo do histórico (↶ desfaz); usado pela aba IA. false = nada mudou */
  function aplicaTexto(novo) {
    fechaPendencias();
    const t = S.doc.eol === '\r\n' ? novo.replace(/\r?\n/g, '\r\n') : novo.replace(/\r\n/g, '\n');
    if (t === textoCompleto()) return false;
    transacao(() => { S.doc = P.parse(t); return true; }); atualizaDesfaz(); refrescaCod();
    return true;
  }
  function refrescaCod() {
    if (!S.doc || !Dock.visivel('tex')) return;
    const ta = $('#cod'), nv = textoCompleto();
    if (ta.value.replace(/\r\n/g, '\n') !== nv.replace(/\r\n/g, '\n')) ta.value = nv;
    $('#cod-info').textContent = ta.value.split('\n').length + ' linhas'; if (Hooks.aoCod) Hooks.aoCod();
  }
  function passo(de, para) {          // de: pilha de onde sai o estado; para: pilha que recebe o estado atual
    fechaPendencias();
    const atual = textoCompleto();
    while (de.length && de[de.length - 1] === atual) de.pop();          // passos iguais ao que já está na tela não contam
    if (!de.length) { atualizaDesfaz(); return; }
    para.push(atual); S.doc = P.parse(de.pop()); reconstroi(); mudou(); atualizaDesfaz();
    refrescaCod(); if (Hooks.aposDesfazer) Hooks.aposDesfazer(atual, textoCompleto());
  }
  const desfazer = () => passo(S.hist, S.futuro);
  const refazer = () => passo(S.futuro, S.hist);

  /* ------------------------------------------------------------ folha (documento em HTML) */
  let obs = null;
  const centro = () => $('#centro');
  /** desenha já o que está à vista (e um pouco ao redor), antes da tela pintar: sem piscar. Com o Visual escondido (você edita no TeX) todos os retângulos medem 0 e TUDO seria desenhado
      (centenas de blocos, ~2 s a cada edição): então só roda com o Visual à mostra, e também quando ele volta a aparecer (marcaBotoes). */
  function desenhaPerto() {
    const c = centro(); if (!c || c.clientHeight <= 0) return;
    const papel = $('#papel'), cr = c.getBoundingClientRect(), vis = [];
    papel.querySelectorAll('.bl[data-ok="0"]').forEach(el => { const r = el.getBoundingClientRect(); if (r.bottom > cr.top - 500 && r.top < cr.bottom + 500) vis.push(el); });
    vis.forEach(el => desenha(el, true)); vis.forEach(el => { const b = S.doc.blocos[+el.dataset.i]; if (b) mede(el, b); });
  }
  function construirPapel() {
    const papel = $('#papel'); const topo = centro().scrollTop;
    const ancora = ancoraRolagem();          // bloco no topo da tela e a distância dele ao topo: refazer o papel não pode levar a tela para outro lugar
    if (obs) obs.disconnect();
    obs = new IntersectionObserver(es => { const lote = []; es.forEach(e => { if (e.isIntersecting && e.target.dataset.ok !== '1') { desenha(e.target, true); lote.push(e.target); } }); lote.forEach(el => { const b = S.doc.blocos[+el.dataset.i]; if (b) mede(el, b); }); }, { root: centro(), rootMargin: '1400px 0px' });
    sigDesenho = assinaturaDesenho();
    const partes = [];
    if (!S.doc.fragmento) partes.push('<section class="bl k-pre" data-i="-1" data-ok="0"></section>');
    S.doc.blocos.forEach((b, i) => partes.push(`<section class="bl k-${b.kind}" data-i="${i}" data-ok="0" data-id="${b.id}" style="min-height:${S.alt[b.src] || Math.max(26, Math.round(b.src.length / 85) * 24)}px"></section>`));
    partes.push('<div class="add-fim"><button class="add-bt" title="Adicionar campo no fim do documento">+</button></div>');
    papel.innerHTML = partes.join(''); papel.classList.toggle('com-margem', !!(S.doc.cfg && S.doc.cfg.temMargem));          // notas laterais: coluna à direita
    papel.querySelectorAll('.bl').forEach(el => obs.observe(el));
    centro().scrollTop = topo;
    desenhaPerto();
    restauraAncora(ancora);
    if (ancora) { ancora.st = centro().scrollTop; const f = () => { if (Math.abs(centro().scrollTop - ancora.st) <= 2) { restauraAncora(ancora); ancora.st = centro().scrollTop; } }; requestAnimationFrame(f); setTimeout(f, 250); }          // só se ninguém mexeu na rolagem nesse meio-tempo          // blocos acima que terminam de ser desenhados depois também não deslocam a tela
    if (Hooks.aoReconstruir) Hooks.aoReconstruir();
    agendaNotas();
  }
  /** depois de uma edição: com os mesmos blocos nos mesmos lugares, só redesenha os que mudaram (os outros nem saem da folha: o navegador não refaz o
      desenho deles). false = a estrutura mudou, refazer a folha inteira. Um bloco "mudou" quando muda algo da chave do desenho (texto, números, rótulos…). */
  function atualizaPapel() {
    const papel = $('#papel'), blocos = S.doc.blocos, secoes = [...papel.children].filter(e => e.classList.contains('bl') && e.dataset.i !== '-1');
    if (!obs || !blocos.length || secoes.length !== blocos.length || !!papel.querySelector(':scope > .bl.k-pre') === !!S.doc.fragmento) return false;
    if (secoes.some((e, i) => +e.dataset.i !== i || e.classList.contains('editando'))) return false;
    const assinatura = assinaturaDesenho(); if (assinatura !== sigDesenho) return false;          // preâmbulo, rótulos, bibliografia… mudaram: tudo pode mudar
    const ancora = ancoraRolagem(), refazer = [];
    secoes.forEach((el, i) => {
      const b = blocos[i], igual = el._kd && el._kd === chaveDesenho(b, i) && el.classList.contains('k-' + b.kind);
      el.dataset.id = b.id;
      if (igual) { if (b.kind === 'enunciado') el.style.setProperty('--cor', corEnv(b.env)); return; }
      if (!el._kd && el.dataset.ok === '0' && !el.firstChild && el.classList.contains('k-' + b.kind)) return;          // ainda sem desenhar: continua esperando chegar perto
      refazer.push([el, b, el.dataset.ok === '1' || !!el.firstChild]);
    });
    refazer.forEach(([el, b, desenhado]) => {
      el.className = 'bl k-' + b.kind; el.removeAttribute('data-prob'); el.removeAttribute('style'); el._kd = null; el.dataset.ok = '0';
      if (desenhado) desenha(el, true); else { el.innerHTML = ''; el.style.minHeight = (S.alt[b.src] || Math.max(26, Math.round(b.src.length / 85) * 24)) + 'px'; obs.unobserve(el); obs.observe(el); }
    });
    refazer.forEach(([el, b, desenhado]) => { if (desenhado) mede(el, b); });
    const pre = papel.querySelector(':scope > .bl.k-pre'); if (pre && pre.dataset.ok === '1') desenha(pre, true);
    papel.classList.toggle('com-margem', !!(S.doc.cfg && S.doc.cfg.temMargem));
    desenhaPerto(); restauraAncora(ancora);
    if (ancora) { ancora.st = centro().scrollTop; const f = () => { if (Math.abs(centro().scrollTop - ancora.st) <= 2) { restauraAncora(ancora); ancora.st = centro().scrollTop; } }; requestAnimationFrame(f); }
    if (Hooks.aoReconstruir) Hooks.aoReconstruir();
    agendaNotas();
    return true;
  }
  /** primeiro bloco que aparece na tela (do alto) e quanto dele está acima do topo visível */
  function ancoraRolagem() {
    const c = centro(), papel = $('#papel'); if (!papel || c.scrollTop < 4) return null;
    const topo = c.getBoundingClientRect().top;
    for (const el of papel.children) {
      if (!el.classList.contains('bl')) continue;
      const r = el.getBoundingClientRect();
      if (r.bottom > topo + 1) return { id: el.dataset.id, i: +el.dataset.i, dy: r.top - topo, src: el.dataset.i === '-1' ? null : (S.doc.blocos[+el.dataset.i] || {}).src };
    }
    return null;
  }
  function restauraAncora(a) {
    if (!a) return;
    const c = centro(), papel = $('#papel'); if (!papel) return;
    const blocos = S.doc.blocos;
    let el = a.id ? papel.querySelector(`.bl[data-id="${a.id}"]`) : null;          // o mesmo bloco; se foi editado (id novo), o que está no mesmo lugar
    if (!el) el = papel.querySelector(`.bl[data-i="${Math.min(a.i, blocos.length - 1)}"]`);
    if (!el) return;
    const delta = el.getBoundingClientRect().top - c.getBoundingClientRect().top - a.dy;
    if (Math.abs(delta) > 1) c.scrollTop += delta;
  }
  const BOTAO_INSERIR = '<div class="add-bar"><button class="add-bt" tabindex="-1" title="Adicionar campo abaixo deste bloco (parágrafo, enunciado, seção…)">+</button></div>';
  /** HTML já desenhado de cada bloco (chave = texto do bloco + tudo que muda o desenho): refazer o papel depois de uma alteração não redesenha o que não mudou */
  const cacheDesenho = new Map(); let sigDesenho = '';
  let ultimaAssinatura = '', numAssinatura = 0;
  function assinaturaDesenho() {          // devolve um número curto (a assinatura inteira entraria na chave de cada bloco: centenas de KB por reconstrução); nunca reaproveita número de assinatura antiga
    const c = S.ctx || {};
    const s = [S.caminho, c.mostrarComentarios, c.mostrarRotulos, c.visual, S.doc.pre, JSON.stringify(S.doc.labels || 0), JSON.stringify(S.doc.bib || 0), JSON.stringify(S.doc.cfg.thm || 0), S.doc.cfg.temMargem].join('\u0001');
    if (s !== ultimaAssinatura) { ultimaAssinatura = s; numAssinatura++; }
    return String(numAssinatura);
  }
  function chaveDesenho(b, i) {
    return [b.src, b.num, S.fnBase[i] || 0, JSON.stringify(b.cont0 || 0), JSON.stringify(b.est0 || 0), b.secTxt || '', b.eqs ? b.eqs.map(a => a.linhas.map(l => l.numTxt).join(',')).join(';') : '', sigDesenho].join('\u0001');
  }
  function desenha(el, semMedir) {          // semMedir: quem desenha vários de uma vez mede depois (ler a altura a cada bloco refaz o layout do documento inteiro)
    const i = +el.dataset.i;
    if (i === -1 && modoVis()) {          // modo visual: o código do preâmbulo não aparece, só um botão para as configurações
      el.innerHTML = '<div class="pre-bt"><button class="btn" type="button" tabindex="-1" title="Configurações do documento: classe, idioma, título, pacotes, tipos de enunciado…">⚙ Configurações do documento</button></div>'; el.dataset.ok = '1'; el.style.minHeight = ''; return;
    }
    if (i === -1) {
      const linhas = S.doc.pre.trim().split('\n'); const curto = linhas.length > 5 ? linhas.slice(0, 5).join('\n') + '\n…  (' + linhas.length + ' linhas)' : S.doc.pre.trim();
      el.innerHTML = `<div class="bruto"><span class="chip-env">preâmbulo</span><pre>${esc(curto)}</pre></div>`; el.dataset.ok = '1'; el.style.minHeight = ''; return;
    }
    const b = S.doc.blocos[i]; if (!b) return;
    S.ctx.fn = S.fnBase[i] || 0;
    const kd = chaveDesenho(b, i); let html = cacheDesenho.get(kd);
    if (html === undefined) {
      try { html = R.renderBloco(b, S.ctx); cacheDesenho.set(kd, html); if (cacheDesenho.size > 4000) cacheDesenho.delete(cacheDesenho.keys().next().value); }
      catch (e) { html = null; console.error(e); }
    }
    el.innerHTML = (html === null ? `<pre class="bruto">${esc(b.src)}</pre>` : html) + BOTAO_INSERIR;
    el._kd = html === null ? null : kd;
    if (b.kind === 'enunciado') el.style.setProperty('--cor', corEnv(b.env));
    el.dataset.ok = '1'; el.style.minHeight = ''; if (!semMedir) mede(el, b);
    if (Hooks.aoDesenhar) Hooks.aoDesenhar(el);
    agendaNotas();
  }
  /** altura lembrada pelo texto do bloco (sobrevive a desfazer/refazer, que reparseiam o documento) */
  function mede(el, b) { const h = el.offsetHeight; if (h > 0) S.alt[b.src] = h; }
  function elBloco(i) { return $('#papel').querySelector(`.bl[data-i="${i}"]`); }
  /** desenha todos os blocos (o papel só desenha os que estão perto da tela): a busca precisa do documento inteiro */
  function desenhaTudo() { const lote = [], ancora = ancoraRolagem(); $('#papel').querySelectorAll('.bl[data-ok]').forEach(el => { if (el.dataset.ok !== '1') { desenha(el, true); lote.push(el); } }); lote.forEach(el => { const b = S.doc.blocos[+el.dataset.i]; if (b) mede(el, b); }); if (lote.length) restauraAncora(ancora); }

  function irParaBloco(i, pisca = true) {
    const el = elBloco(i); if (!el) return;
    if (el.dataset.ok !== '1') desenha(el);
    const c = centro(); const y = el.getBoundingClientRect().top - c.getBoundingClientRect().top + c.scrollTop;
    c.scrollTo({ top: Math.max(0, y - 60) });
    if (pisca) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  }

  /* ---- "+" na lateral de cada parte de um ambiente (demonstração, enunciado, lista, caixa): aparece ao passar o mouse e insere ali, no meio do ambiente */
  let maisBl = null;
  const limpaMais = () => { document.querySelectorAll('.mais-lat:not(.mais-ed)').forEach(x => x.remove()); if (maisBl) maisBl.classList.remove('tem-mais'); maisBl = null; };
  function mostraMais(bl) {
    if (bl.classList.contains('editando')) return;          // campo em edição: os "+" dele são os fixos (montaMaisEd)
    if (maisBl === bl && bl.isConnected && bl.querySelector('.mais-lat')) return;
    limpaMais();
    const i = +bl.dataset.i, b = S.doc.blocos[i];
    if (!b || !/^(prova|enunciado|ambiente|lista)$/.test(b.kind) || bl.classList.contains('editando') || bl.dataset.ok !== '1') return;
    const lim = window.TexRico.limitesCorpo(b); if (!lim) return;
    const z = vzEf || 1, r0 = bl.getBoundingClientRect(), pts = [];
    const y = r => (r - r0.top) / z;
    pts.push({ y: 6, off: lim[0], lista: b.kind === 'lista' });          // logo no começo do corpo
    bl.querySelectorAll('.pb[data-s]').forEach(el => { const r = el.getBoundingClientRect(); pts.push({ y: y(r.top + r.height / 2), off: +el.dataset.s }); });
    bl.querySelectorAll('.mdisp[data-e]').forEach(el => { if (el.closest('.ed-prev')) return; pts.push({ y: y(el.getBoundingClientRect().bottom) + 2, off: +el.dataset.e }); });
    bl.querySelectorAll('li[data-e]').forEach(el => { pts.push({ y: y(el.getBoundingClientRect().bottom) - 2, off: +el.dataset.e, lista: true }); });
    pts.push({ y: Math.max(12, y(r0.bottom) - 6), off: lim[1], lista: b.kind === 'lista' });          // no fim do corpo
    pts.sort((p, q) => p.y - q.y);
    let ult = -99;
    pts.forEach(p => {
      if (p.off < lim[0] || p.off > lim[1] || p.y - ult < 18) return; ult = p.y;
      const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'mais-lat'; bt.tabIndex = -1; bt.textContent = '+';
      bt.title = p.lista ? 'Adicionar item ou campo aqui, dentro da lista' : 'Adicionar campo aqui, dentro deste ambiente';
      bt.style.top = p.y + 'px'; bt.dataset.off = p.off; if (p.lista) bt.dataset.lista = '1'; bl.appendChild(bt);
    });
    bl.classList.add('tem-mais');          // ponte invisível na lateral: o mouse pode ir do campo até o "+" sem sair dele (senão o "+" sumia antes do clique)
    maisBl = bl;
  }
  $('#papel').addEventListener('mouseover', ev => { const bl = ev.target.closest && ev.target.closest('.bl'); if (bl && bl !== maisBl) mostraMais(bl); else if (!bl) limpaMais(); });
  $('#papel').addEventListener('mouseleave', limpaMais);

  /* ---- "+" na lateral das partes do campo EM EDIÇÃO (Visual/Híbrido): ficam fixos enquanto o campo está aberto, ao lado de cada parágrafo, equação, lista e item */
  let maisEd = null;          // { ed, raiz, bl, obs, ro, t }
  const refsMaisEd = new Map();          // botão -> { no, depois, item }
  function limpaMaisEd() {
    if (maisEd) { try { maisEd.obs.disconnect(); maisEd.ro.disconnect(); } catch (e) { /* ignora */ } clearTimeout(maisEd.t); maisEd = null; }
    document.querySelectorAll('.mais-lat.mais-ed').forEach(x => x.remove()); refsMaisEd.clear();
  }
  function montaMaisEd(bl, ed) {
    limpaMaisEd();
    const b = ed.b || S.doc.blocos[+bl.dataset.i], raiz = ed.rich ? ed.rich.raiz : ed.raiz;
    if (!b || !/^(prova|enunciado|ambiente|lista)$/.test(b.kind) || !raiz || !raiz.classList.contains('rico')) return;
    const eh = { ed, raiz, bl, t: 0 };
    const posiciona = () => {
      if (!raiz.isConnected || !bl.isConnected || S.ed !== ed) { limpaMaisEd(); return; }
      bl.querySelectorAll(':scope > .mais-lat.mais-ed').forEach(x => x.remove()); refsMaisEd.clear();
      const z = vzEf || 1, r0 = bl.getBoundingClientRect(), y = v => (v - r0.top) / z, pts = [];
      const ehBloco = n => n.nodeType === 1 && /^(P|UL|OL|DIV)$/.test(n.tagName) && n.dataset.hdr === undefined;
      const nos = [...raiz.childNodes], k1 = nos.findIndex(ehBloco), corrida = k1 < 0 ? nos : nos.slice(0, k1);          // o texto solto do começo (com o nome do campo) é a primeira parte
      const util = corrida.filter(n => (n.nodeType === 3 ? /\S/.test(n.nodeValue.replace(/[​﻿]/g, '')) : n.dataset && n.dataset.hdr === undefined));
      if (util.length) { const rg = document.createRange(); rg.setStartBefore(corrida[0]); rg.setEndAfter(corrida[corrida.length - 1]); pts.push({ y: y(rg.getBoundingClientRect().bottom) + 3, no: corrida[corrida.length - 1], depois: true }); }
      else if (k1 >= 0) pts.push({ y: Math.max(6, y(nos[k1].getBoundingClientRect().top) - 4), no: nos[k1], depois: false });          // campo que começa direto por lista ou equação
      nos.filter(ehBloco).forEach(c => {
        const r = c.getBoundingClientRect(); pts.push({ y: y(r.bottom) + 3, no: c, depois: true });
        if (/^(UL|OL)$/.test(c.tagName)) c.querySelectorAll('li').forEach(li => pts.push({ y: y(li.getBoundingClientRect().bottom) - 3, no: li, depois: true, item: true }));
      });
      pts.sort((p, q) => p.y - q.y); let ult = -99;
      pts.forEach(p => {
        if (!p.item && p.y - ult < 16) return; if (p.item && p.y - ult < 10) return; ult = p.y;
        const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'mais-lat mais-ed'; bt.tabIndex = -1; bt.textContent = '+';
        bt.title = p.item ? 'Adicionar item ou campo depois deste item' : p.depois ? 'Adicionar campo depois desta parte' : 'Adicionar campo no começo';
        bt.style.top = p.y + 'px'; bl.appendChild(bt); refsMaisEd.set(bt, p);
      });
    };
    const agenda = () => { clearTimeout(eh.t); eh.t = setTimeout(posiciona, 60); };
    eh.obs = new MutationObserver(agenda); eh.obs.observe(raiz, { childList: true, subtree: true, characterData: true });
    eh.ro = new ResizeObserver(agenda); eh.ro.observe(raiz);
    maisEd = eh; posiciona(); setTimeout(posiciona, 250);
  }
  Hooks.aoEditarCampo = montaMaisEd;          // modo_visual.js chama quando o campo entra em edição
  /** insere o modelo `texto` no campo aberto, depois (ou antes) de `lg.no`; um item de lista vira <li>; o primeiro texto do modelo já vem selecionado */
  function insereNoCampo(lg, texto) {
    const ed = lg.ed; if (S.ed !== ed || !ed.rich) return;
    const Rc = window.TexRico, raiz = ed.rich.raiz, ref = lg.no; if (ref && !ref.isConnected) return;
    const sujar = () => { if (ed.rich.estado) ed.rich.estado.mudou = true; };
    let novos = [];
    if (lg.item && /^\\item\b/.test(texto)) {
      const li = document.createElement('li'); li.appendChild(Rc.fragmentoDe(texto.replace(/^\\item(\[[^\]]*\])?\s*/, ''), S.ctx, sujar, true)); ref.after(li); novos = [li];
    } else {
      const frag = Rc.fragmentoDe(texto, S.ctx, sujar, false); novos = [...frag.childNodes];
      let alvo = ref; if (lg.item && ref) { alvo = ref; while (alvo.parentElement && alvo.parentElement !== raiz) alvo = alvo.parentElement; }          // dentro de uma lista: o campo novo entra depois da lista
      if (!alvo) raiz.appendChild(frag); else if (lg.depois) alvo.after(frag); else raiz.insertBefore(frag, alvo);
    }
    sujar();
    const n = novos.find(x => x.nodeType === 1 && x.dataset.hdr === undefined) || novos[0]; if (!n) return;
    const sel = getSelection(), r = document.createRange();
    const hib = n.classList && n.classList.contains('hib') ? n : (n.querySelector ? n.querySelector('.hib') : null);
    if (hib && opc.modo === 'hibrido') { raiz.focus({ preventScroll: true }); abrirFormulaNo(hib, false); return; }
    const mf = n.querySelector && n.querySelector('math-field'); if (mf) { setTimeout(() => mf.focus(), 30); return; }
    raiz.focus({ preventScroll: true }); r.selectNodeContents(n); sel.removeAllRanges(); sel.addRange(r);
  }
  /** insere `texto` (modelo já preenchido) no ponto `lg.off` do bloco `lg.i`; abre a edição com o primeiro campo do modelo selecionado */
  function insereNoBloco(lg, texto, sel) {
    fechaTudo(true);
    const b = S.doc.blocos[lg.i]; if (!b) return;
    const src = b.src, off = Math.min(Math.max(lg.off, 0), src.length);
    const antes = src.slice(0, off).replace(/\s+$/, ''), depois = src.slice(off).replace(/^\s+/, '');
    const noFim = /^\\end\{/.test(depois), sep = lg.lista ? '\n  ' : '\n\n';
    const novo = antes + sep + texto + (noFim ? '\n' : sep) + depois;
    const ini = antes.length + sep.length, st = centro().scrollTop;
    if (modoVis()) { aplicaEdicao(lg.i, novo, false); const el = elBloco(lg.i); if (el) editarBloco(el); }
    else { const el = elBloco(lg.i); if (el) editarBloco(el, novo, false, sel ? [ini + sel[0], ini + sel[1]] : [ini, ini + texto.length], true); }
    centro().scrollTop = st;
  }
  /** Modo Híbrido: o clique caiu no número/bullet de um item de lista (não no texto do item)? devolve o <li> */
  function liDoMarcador(ev) {
    const mk = ev.target.closest && ev.target.closest('.lst .mk'); if (mk) return mk.closest('li');
    const li = ev.target.closest && ev.target.closest('.rico li'); if (!li || ev.target !== li) return null;
    try { const r = document.createRange(); r.selectNodeContents(li); const rc = r.getClientRects()[0]; if (rc && ev.clientX < rc.left - 1) return li; } catch (e) { /* ignora */ }
    return null;
  }
  /** abre o editor de código do bloco inteiro (como no Modo TeX) sem mexer na rolagem; `quando` roda com o campo de código já aberto */
  function abreCodigoDoBloco(blc, quando) {
    const i = +blc.dataset.i; fechaTudo(true);
    const el = elBloco(i) || blc, st = centro().scrollTop;
    editarBloco(el, undefined, false, undefined, true); centro().scrollTop = st;
    if (quando) quando(el.querySelector('textarea.ed-src'));
  }
  $('#papel').addEventListener('click', ev => {          // Modo Híbrido: qualquer ficha de código do texto em edição (\cite, \ref, nota, comentário…) abre a janela de código dela
    if (opc.modo !== 'hibrido') return;
    const chip = ev.target.closest && ev.target.closest('.rico .rchip');
    if (!chip || chip.classList.contains('rc-label') || chip.classList.contains('rc-oculto')) return;
    ev.preventDefault(); ev.stopPropagation(); abrirCodigoNo(chip);
  }, true);
  $('#papel').addEventListener('click', ev => {
    const mais = ev.target.closest && ev.target.closest('.mais-lat');          // "+" lateral de uma parte do ambiente
    if (mais && mais.classList.contains('mais-ed')) {          // campo em edição: o modelo entra no próprio campo, sem fechá-lo
      ev.preventDefault(); ev.stopPropagation(); const p = refsMaisEd.get(mais); if (!p || !maisEd) return;
      abrirAdicionar(-1, mais, { ed: maisEd.ed, no: p.no, depois: p.depois, item: !!p.item, lista: !!p.item }); return;
    }
    if (mais) { ev.preventDefault(); ev.stopPropagation(); abrirAdicionar(-1, mais, { i: +mais.closest('.bl').dataset.i, off: +mais.dataset.off, lista: !!mais.dataset.lista }); return; }
    const hib = ev.target.closest && ev.target.closest('.rico .hib');          // Modo Híbrido: fórmula dentro do texto em edição
    if (hib) { ev.preventDefault(); abrirFormulaNo(hib, false); return; }
    if (opc.modo === 'hibrido') {          // Híbrido: o nome inicial do campo (Definição 1.1, Demonstração…) abre o editor de código do bloco, como no Modo TeX
      const alvoCod = ev.target.closest('.rico [data-hdr]:not([data-nota]), .th:not(.tn), .ph, .sn');
      const blc = alvoCod && alvoCod.closest('.bl');
      if (blc && blc.dataset.i !== '-1' && !(alvoCod.closest('.bl.editando') && !alvoCod.closest('.rico'))) {
        ev.preventDefault(); abreCodigoDoBloco(blc);
        return;
      }
    }
    if (opc.modo === 'hibrido') {          // número/bullet de uma lista: edição completa do ambiente, com o cursor no \item clicado
      const li = liDoMarcador(ev), blc = li && li.closest('.bl');
      if (blc && blc.dataset.i !== '-1') {
        ev.preventDefault();
        const k = [...blc.querySelectorAll('li')].indexOf(li);
        abreCodigoDoBloco(blc, ta => {
          if (!ta) return;
          const itens = [...ta.value.matchAll(/\\item\b/g)]; const p = itens[k] ? itens[k].index : 0;
          ta.setSelectionRange(p, p); ta.scrollTop = Math.max(0, ta.value.slice(0, p).split('\n').length - 3) * 20;
        });
        return;
      }
    }
    if (opc.modo === 'hibrido') {          // \cite, \ref/\eqref e notas no texto pronto: entra na edição do campo e abre a caixa só dessa ficha
      const frag = ev.target.closest && ev.target.closest('.cit, .ref, sup.fn, .fnota');
      const blc = frag && frag.closest('.bl');
      if (blc && blc.dataset.i !== '-1' && !blc.classList.contains('editando')) {
        ev.preventDefault();
        const ehCit = frag.matches('.cit'), ehRef = frag.matches('.ref'), seletor = ehCit ? '.cit' : ehRef ? '.ref' : 'sup.fn';
        const k = frag.matches('.fnota') ? [...blc.querySelectorAll('.fnota')].indexOf(frag) : [...blc.querySelectorAll(seletor)].indexOf(frag);
        const i = +blc.dataset.i; fechaTudo(true);
        const el = elBloco(i) || blc, st = centro().scrollTop; editarBloco(el); centro().scrollTop = st;
        setTimeout(() => {
          const chips = [...el.querySelectorAll('.rico .rchip')].filter(c => ehCit ? c.classList.contains('rc-cite') : ehRef ? c.classList.contains('rc-ref') : /^\\(footnote|thanks)/.test(c.dataset.src || ''));
          if (chips[k]) abrirCodigoNo(chips[k]);          // (bloco sem edição visual já abriu o editor de código dele)
        }, 150);
        return;
      }
    }
    const add = ev.target.closest('.add-bt');
    if (add) { const noFim = !!add.closest('.add-fim'); abrirAdicionar(noFim ? S.doc.blocos.length - 1 : +add.closest('.bl').dataset.i, add); return; }
    const bl = ev.target.closest('.bl'); if (!bl) return;
    if (bl.classList.contains('editando')) return;
    const mj = ev.target.closest('.mj');
    if (mj && mj.dataset.s !== undefined && bl.dataset.i !== '-1' && opc.modo !== 'visual') { abrirFormula(bl, mj); return; }
    if (String(window.getSelection()).length > 0) return;
    const c = centro(), st = c.scrollTop;
    const ponto = pontoClicado && pontoClicado.i === +bl.dataset.i ? pontoClicado : null; pontoClicado = null;
    editarBloco(bl);
    c.scrollTop = st;          // abrir a edição não pode levar a tela para o começo do bloco
    if (ponto && modoVis()) window.TexPonto.mantem(ponto);          // …e o que foi clicado continua no mesmo lugar, com o cursor nele
    else requestAnimationFrame(() => { c.scrollTop = st; });
  });

  /* ------------------------------------------------------------ edição de bloco */
  const NOMES = { secao: 'Seção', paragrafo: 'Parágrafo', enunciado: 'Enunciado', prova: 'Prova', equacao: 'Equação', lista: 'Lista', ambiente: 'Ambiente', flutuante: 'Figura/tabela', bibliografia: 'Referências', comentario: 'Comentário', bruto: 'Trecho bruto' };
  function autosize(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(Math.max(ta.scrollHeight + 4, 70), window.innerHeight * 0.55) + 'px'; }

  function previaHTML(texto, b) {
    let blocos;
    try { blocos = P.parseTrecho(texto.replace(/^\s+|\s+$/g, ''), S.doc.cfg); } catch (e) { return ''; }
    if (b && blocos.length === 1 && blocos[0].kind === b.kind) blocos[0].num = b.num;
    const ctx = Object.assign({}, S.ctx, { fn: b ? (S.fnBase[+b.idx] || 0) : 0 });
    return blocos.map(tb => {
      tb.eqs = P.ambientesDeEquacao(tb.src);
      if (b && b.eqs && b.eqs.length === tb.eqs.length) tb.eqs.forEach((a, k) => a.linhas.forEach((l, q) => { const o = b.eqs[k].linhas[q]; if (o && o.numTxt) l.numTxt = o.numTxt; }));
      let h; try { h = R.renderBloco(tb, ctx); } catch (e) { h = `<pre>${esc(tb.src)}</pre>`; }
      return `<div class="bl k-${tb.kind}">${h}</div>`;
    }).join('') || '<span class="muted">(vazio — o bloco será removido)</span>';
  }

  function editarBloco(bl, textoInicial, nova, sel, forcaCodigo) {
    fechaTudo(true);
    bl._kd = null;          // o conteúdo vai virar editor: já não é o desenho guardado
    if (modoVis() && !nova && !forcaCodigo && Hooks.editarVisual) {          // modo visual: edição no próprio texto, sem código (o preâmbulo abre as configurações do documento)
      if (bl.dataset.i === '-1') { if (Hooks.abrirDocumento) Hooks.abrirDocumento(); } else Hooks.editarVisual(bl, +bl.dataset.i);
      return;
    }
    const i = +bl.dataset.i; const pre = i === -1 && !nova;
    const b = pre ? { kind: 'pre', src: S.doc.pre, eqs: [] } : nova ? { kind: 'novo', src: '', eqs: [] } : S.doc.blocos[i];
    b.idx = i;
    bl.classList.add('editando');
    const nome = nova ? 'Novo campo' : pre ? 'Preâmbulo' : (NOMES[b.kind] || b.kind);
    bl.innerHTML = `<div class="ed"><div class="ed-bar"><span class="tipo">${esc(nome)}</span><span class="grow"></span>` +
      `${pre || nova ? '' : '<select class="campo sm ed-tipo" title="Mudar o tipo deste campo (ex.: Definição → Exemplo), mantendo o conteúdo"></select>'}` +
      `${pre ? '' : `<button class="btn sm ${ls.get('edmath', true) ? 'on' : ''}" data-a="mat" title="Editor visual de fórmulas (MathLive) para a fórmula sob o cursor">∑ Visual</button><button class="btn sm bad" data-a="del" title="Excluir este bloco">Excluir</button>`}<button class="btn sm" data-a="canc" title="Esc">Cancelar</button><button class="btn sm primary" data-a="ok" title="Ctrl+Enter">Aplicar</button></div>` +
      `<div class="ed-src-wrap"><pre class="cw-sx" aria-hidden="true"></pre><pre class="ed-hl" aria-hidden="true"></pre><pre class="ed-hl ed-orto" aria-hidden="true"></pre><textarea class="ed-src" spellcheck="false"></textarea></div>` +
      `${pre ? '' : '<div class="ed-math" hidden><div class="linha"><b>∑ Fórmula</b><span class="estado"></span><button class="btn sm" data-a="ins" title="Insere a fórmula do campo, entre $…$, na posição do cursor">Inserir no cursor</button></div><div class="mf-wrap"></div></div>'}` +
      `${pre ? '' : '<div class="ed-prev"></div>'}<div class="ed-dica">Código LaTeX do bloco. Clique fora para aplicar · Esc cancela · Ctrl+Enter aplica. Símbolos raros: guia “Símbolos”.</div></div>`;
    const ta = bl.querySelector('textarea'); ta.value = textoInicial !== undefined ? textoInicial : b.src;
    const cw = window.WTeX.campoCodigo ? window.WTeX.campoCodigo.liga(ta, { sx: bl.querySelector('.cw-sx') }) : { atualiza() { /* sem coloração */ } };          // cores da sintaxe com a paleta da guia TeX
    S.ed = { bl, i, orig: nova ? '' : b.src, nova: !!nova, b, modelo: nova ? ta.value : undefined };
    const prev = bl.querySelector('.ed-prev');
    const selTipo = bl.querySelector('.ed-tipo');
    const tipoAtual = () => { try { const bb = P.parseTrecho(ta.value.replace(/^\s+|\s+$/g, ''), S.doc.cfg); return bb.length === 1 ? window.TexRico.tipoDe(bb[0]) : ''; } catch (e) { return ''; } };
    if (selTipo) {
      const ops = [['', 'Tipo do campo…']].concat(window.TexRico.opcoesTipo(S.doc.cfg));
      selTipo.innerHTML = ops.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
      selTipo.onchange = () => {
        const novo = window.TexRico.trocaTipo(ta.value, selTipo.value, S.doc.cfg);
        if (novo === null) { aviso('Este campo não pode mudar de tipo (só parágrafos, seções, enunciados e demonstrações).', 4500); selTipo.value = ''; return; }
        ta.value = novo; atualiza(); ta.focus();
      };
    }
    const atualiza = () => {
      autosize(ta); cw.atualiza(); if (prev) prev.innerHTML = previaHTML(ta.value, b);
      if (selTipo) { const v = tipoAtual(); selTipo.value = [...selTipo.options].some(o => o.value === v) ? v : ''; selTipo.disabled = !v; }
    };
    ta.addEventListener('input', () => { clearTimeout(S.ed.t); S.ed.t = setTimeout(atualiza, 120); autosize(ta); });
    ta.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); fechaTudo(false); }
      else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); fechaTudo(true, true); }
      else if (ev.key === 'Tab' && !ev.ctrlKey && !ev.altKey && !ev.metaKey) {
        ev.preventDefault();          // Tab recua (no cursor ou nas linhas selecionadas) e Shift+Tab tira o recuo; o mesmo recuo da guia TeX (Organizar)
        const un = ({ tab: '\t', '2': '  ', '4': '    ' })[opc.orgUnidade || 'tab'] || '\t', v = ta.value, s = ta.selectionStart, e = ta.selectionEnd, multi = v.slice(s, e).includes('\n');
        if (!ev.shiftKey && !multi) { ta.setRangeText(un, s, e, 'end'); }
        else {
          const ini = v.lastIndexOf('\n', s - 1) + 1, fim = e > s && v[e - 1] === '\n' ? e - 1 : e, f2 = v.indexOf('\n', fim), fimLin = f2 < 0 ? v.length : f2, linhas = v.slice(ini, fimLin).split('\n');
          const novas = linhas.map(l => (ev.shiftKey ? (l[0] === '\t' ? l.slice(1) : l.replace(/^ {1,4}/, '')) : (l ? un + l : l))), novo = novas.join('\n');
          if (novo === linhas.join('\n')) return;
          ta.setRangeText(novo, ini, fimLin, 'preserve');
          if (multi) ta.setSelectionRange(ini, ini + novo.length); else { const q = Math.max(ini, s + novas[0].length - linhas[0].length); ta.setSelectionRange(q, q); }
        }
        ta.dispatchEvent(new Event('input', { bubbles: true }));          // atualiza o realce, a prévia e o "alterado"
      }
    });
    bl.querySelector('[data-a=ok]').onclick = () => fechaTudo(true, true);
    bl.querySelector('[data-a=canc]').onclick = () => fechaTudo(false);
    const del = bl.querySelector('[data-a=del]'); if (del) del.onclick = () => { ta.value = ''; fechaTudo(true); };
    if (b.kind === 'bibliografia' && window.BibRef && window.BibRef.painel) {          // referências: buscar e organizar na própria janela
      const ferr = document.createElement('div'); bl.querySelector('.ed-bar').after(ferr);
      window.BibRef.painel(ferr, {
        itens: () => { const l = window.BibRef.lista(ta.value); return l ? l.itens : []; },
        troca: itens => { ta.value = window.BibRef.escreveLista(ta.value, itens); atualiza(); },
        documento: () => window.WTeX.textoCompleto(), caminho: () => S.caminho
      });
    }
    atualiza(); ta.focus({ preventScroll: true }); alvoIns = ta;
    if (!pre) {
      const me = ligaMathNoEditor(bl, ta); const btMat = bl.querySelector('[data-a=mat]');
      btMat.onclick = () => { const on = !btMat.classList.contains('on'); btMat.classList.toggle('on', on); ls.set('edmath', on); me.alterna(on); };
      if (ls.get('edmath', true)) me.alterna(true);
      ta.focus();
    }
    if (sel) ta.setSelectionRange(sel[0], sel[1]);          // o primeiro campo do modelo já vem selecionado: é só digitar
    else if (nova && /\n {2}\n/.test(ta.value)) { const p = ta.value.indexOf('\n  \n') + 3; ta.setSelectionRange(p + 2, p + 2); } else ta.setSelectionRange(0, 0);
    if (prev) prev.addEventListener('click', ev => { const mj = ev.target.closest('.mj'); if (mj) ev.stopPropagation(); });
  }

  /** fecha o editor de bloco e a janela de fórmula; aplicar=false descarta */
  /** `explicito` = veio de Aplicar/Ctrl+Enter; um modelo novo, sem alteração, só entra assim (clicar fora o descarta) */
  function fechaTudo(aplicar, explicito) {
    if (S.pop) fechaFormula(aplicar);
    const ed = S.ed; if (!ed) return;
    const vista = formulaAVista(ed);
    S.ed = null; limpaMaisEd(); ed.bl._kd = null;
    const ta = ed.bl.querySelector('textarea');
    const texto = ed.obtemTexto ? ed.obtemTexto() : (ta ? ta.value : ed.orig);          // modo visual: o texto vem do editor visual
    ed.bl.classList.remove('editando', 'vis');
    try { if (ed.rich && window.mathVirtualKeyboard) window.mathVirtualKeyboard.hide(); } catch (e) { /* ignora */ }          // fechar a edição esconde o teclado de fórmulas
    void explicito;                                    // clicar fora aplica também o campo novo (modelo do "+"), como nos outros blocos; Esc cancela
    if (aplicar && texto.replace(/^\s+|\s+$/g, '') !== ed.orig.replace(/^\s+|\s+$/g, '')) { aplicaEdicao(ed.i, texto, ed.nova); voltaAVista(vista); return; }
    if (ed.nova) { ed.bl.remove(); return; }
    ed.bl.dataset.ok = '0'; desenha(ed.bl); voltaAVista(vista);
  }
  const FORMULAS_DO_CAMPO = '.rico .rmath, .rico .rdisp';
  /** num campo de texto aberto: a fórmula mais perto do meio da tela (qual é e em que altura está), quando o começo do campo já passou do alto */
  function formulaAVista(ed) {
    if (!ed.rich || !ed.bl.isConnected) return null;
    const c = centro().getBoundingClientRect(); if (ed.bl.getBoundingClientRect().top >= c.top) return null;          // o começo está à vista: nada acima da tela muda de altura
    const todas = [...ed.bl.querySelectorAll(FORMULAS_DO_CAMPO)], meio = c.top + c.height / 2; let k = -1, melhor = Infinity;
    todas.forEach((e, n) => { const r = e.getBoundingClientRect(); if (r.bottom < c.top || r.top > c.bottom) return; const d = Math.abs((r.top + r.bottom) / 2 - meio); if (d < melhor) { melhor = d; k = n; } });
    return k < 0 ? null : { i: ed.i, k, n: todas.length, y: todas[k].getBoundingClientRect().top - c.top };
  }
  function voltaAVista(v) {
    if (!v) return;
    let ultimo = null;
    const poe = () => {
      const c = centro(); if (ultimo !== null && Math.abs(c.scrollTop - ultimo) > 2) return;          // o usuário já rolou: não mexe
      const el = elBloco(v.i); if (!el) return; if (el.dataset.ok !== '1') desenha(el);
      const prontas = [...el.querySelectorAll('.mj')]; if (prontas.length !== v.n) return;          // o texto pronto não corresponde fórmula a fórmula: fica a posição do bloco
      const d = prontas[v.k].getBoundingClientRect().top - c.getBoundingClientRect().top - v.y; if (Math.abs(d) > 1) c.scrollTop += d; ultimo = c.scrollTop;
    };
    poe(); requestAnimationFrame(poe); setTimeout(poe, 300);
  }

  /* ------------------------------------------------------------ enunciados novos (\begin{lemma}…): usa o ambiente que o documento já declara; se não houver, declara no preâmbulo */
  const CONCEITOS = { theorem: ['theorem', 'thm', 'teorema'], lemma: ['lemma', 'lem', 'lema'], proposition: ['proposition', 'prop', 'proposicao'], corollary: ['corollary', 'cor', 'corolario'],
    definition: ['definition', 'defn', 'dfn', 'definicao'], remark: ['remark', 'rem', 'rmk', 'observacao'], example: ['example', 'ex', 'exemplo'], conjecture: ['conjecture', 'conj', 'conjectura'],
    claim: ['claim', 'afirmacao'], notation: ['notation', 'notacao'], assumption: ['assumption', 'hipotese', 'hypothesis'], problem: ['problem', 'problema'], fact: ['fact', 'fato'],
    axiom: ['axiom', 'axioma'], question: ['question', 'pergunta'] };
  const ROTULO_AMB = { pt: { theorem: 'Teorema', lemma: 'Lema', proposition: 'Proposição', corollary: 'Corolário', definition: 'Definição', remark: 'Observação', example: 'Exemplo', conjecture: 'Conjectura', claim: 'Afirmação', notation: 'Notação', assumption: 'Hipótese', problem: 'Problema', fact: 'Fato', axiom: 'Axioma', question: 'Pergunta' },
    en: { theorem: 'Theorem', lemma: 'Lemma', proposition: 'Proposition', corollary: 'Corollary', definition: 'Definition', remark: 'Remark', example: 'Example', conjecture: 'Conjecture', claim: 'Claim', notation: 'Notation', assumption: 'Assumption', problem: 'Problem', fact: 'Fact', axiom: 'Axiom', question: 'Question' } };
  const ESTILO_AMB = { definition: 'definition', example: 'definition', notation: 'definition', assumption: 'definition', problem: 'definition', question: 'definition', remark: 'remark', claim: 'remark' };
  const ORDEM_AMB = ['theorem', 'lemma', 'proposition', 'corollary', 'conjecture', 'claim', 'fact', 'axiom', 'definition', 'example', 'notation', 'assumption', 'problem', 'question', 'remark'];
  /** devolve { texto, avisos }: nomes padrão em inglês (\begin{theorem}) viram o nome que o documento já declara (teorema…) ou são declarados no preâmbulo (amsthm + \newtheorem) */
  function adaptaAmbientes(texto) {
    if (!S.doc || S.doc.fragmento || !/\\begin\{/.test(texto)) return { texto, avisos: [] };
    const cfg = S.doc.cfg, declarados = Object.values(cfg.thm).filter(d => !d.padrao), nomesDecl = new Set(declarados.map(d => d.nome));
    const usados = [...new Set([...texto.matchAll(/\\begin\{([A-Za-z]+)\}/g)].map(m => m[1]))];
    const novos = [], avisos = []; let t = texto, precisaAms = usados.includes('proof');
    for (const env of usados) {
      if (!CONCEITOS[env] || nomesDecl.has(env)) continue;
      const alias = CONCEITOS[env].find(a => nomesDecl.has(a));
      if (alias) { t = t.replace(new RegExp('\\\\(begin|end)\\{' + env + '\\}', 'g'), (m, k) => '\\' + k + '{' + alias + '}'); avisos.push(`“${env}” usa o ambiente “${alias}” do documento`); }
      else { novos.push(env); precisaAms = true; }
    }
    if (!novos.length && !precisaAms) return { texto: t, avisos };
    const sem = P.semComentarios(S.doc.pre), temThm = /\\usepackage(?:\[[^\]]*\])?\{[^}]*\b(amsthm|ntheorem|thmtools)\b[^}]*\}/.test(sem) || /\\documentclass(?:\[[^\]]*\])?\{(amsart|amsbook|svjour3|elsarticle|llncs|imsart)\}/.test(sem);
    const pt = /babel[^\n]*(brazil|portuguese)/i.test(sem) || declarados.some(d => /teorema|lema|defini|proposi|corol|observa|exemplo/i.test(d.titulo || ''));
    const linhas = S.doc.pre.split('\n'); let pos = -1;
    linhas.forEach((l, k) => { if (/^\s*\\(usepackage|newtheorem|theoremstyle)/.test(l)) pos = k; });
    if (pos < 0) linhas.forEach((l, k) => { if (/^\s*\\documentclass/.test(l)) pos = k; });
    if (pos < 0) return { texto: t, avisos };
    const add = []; if (!temThm) add.push('\\usepackage{amsthm}');
    const base = declarados.length ? declarados.find(d => !d.compartilha && !d.estrela) : null, baseNome = base ? base.nome : null;
    let primeiro = baseNome, estilo = null;
    for (const amb of ORDEM_AMB) {
      if (!novos.includes(amb)) continue;
      const e = ESTILO_AMB[amb] || 'plain'; if (e !== estilo) { add.push('\\theoremstyle{' + e + '}'); estilo = e; }
      add.push('\\newtheorem{' + amb + '}' + (primeiro ? '[' + primeiro + ']' : '') + '{' + ROTULO_AMB[pt ? 'pt' : 'en'][amb] + '}');
      if (!primeiro) primeiro = amb;
    }
    if (!add.length) return { texto: t, avisos };
    transacao(() => { linhas.splice(pos + 1, 0, ...add); S.doc.pre = linhas.join('\n'); S.doc = P.parse(textoCompleto()); return true; });
    avisos.push('Adicionei ao preâmbulo: ' + add.filter(l => !/theoremstyle/.test(l)).map(l => l.replace(/^\\(usepackage|newtheorem)/, '$1')).join(', '));
    return { texto: t, avisos };
  }
  setTimeout(() => { Object.assign(window.WTeX, { adaptaAmbientes }); }, 0);

  /** troca o bloco i pelo texto novo (que pode virar vários blocos, um outro tipo, ou nada) */
  function aplicaEdicao(i, texto, nova) {
    texto = texto.replace(/^\s+|\s+$/g, '');
    { const r = adaptaAmbientes(texto); texto = r.texto; if (r.avisos.length) aviso(r.avisos.join(' · '), 7000); }
    const doc = S.doc; const eol = doc.eol;
    const ok = transacao(() => {
      if (i === -1 && !nova) {
        const resto = doc.lead + doc.blocos.map(b => b.src + b.ws).join('') + doc.post;
        S.doc = P.parse(texto + resto); return true;
      }
      const antigo = nova ? null : doc.blocos[i];
      const novos = texto ? P.parseTrecho(texto, doc.cfg) : [];
      if (nova) {
        if (!novos.length) return false;
        const apos = i; const ant = doc.blocos[apos]; const ultimo = apos === doc.blocos.length - 1;
        const fim = ant ? ant.ws : eol;
        if (ant && !/\n[ \t]*\n/.test(ant.ws)) ant.ws = eol + eol;
        novos[novos.length - 1].ws = ultimo ? fim : eol + eol;
        doc.blocos.splice(apos + 1, 0, ...novos); return true;
      }
      if (!novos.length) {
        const ehUltimo = i === doc.blocos.length - 1;
        doc.blocos.splice(i, 1);
        if (ehUltimo && doc.blocos.length) doc.blocos[doc.blocos.length - 1].ws = antigo.ws;
        return true;
      }
      novos[novos.length - 1].ws = antigo.ws;
      doc.blocos.splice(i, 1, ...novos); return true;
    });
    if (ok) { const alvo = S.doc.blocos[nova ? i + 1 : i]; void alvo; }
  }

  /* ------------------------------------------------------------ janela de fórmula (código + MathLive) */
  function formulaSimples(codigo) {
    let m;
    const par = (abre, fecha, interno, env) => {
      const rotulos = [...interno.matchAll(/\\label\{[^}]*\}/g)].map(x => x[0]);
      return { abre, fecha, formula: interno.replace(/\\label\{[^}]*\}/g, '').trim(), rotulos, env };
    };
    if ((m = /^(\$\$)([\s\S]*)(\$\$)$/.exec(codigo))) return par(m[1], m[3], m[2], false);
    if ((m = /^(\$)([\s\S]*)(\$)$/.exec(codigo))) return par(m[1], m[3], m[2], false);
    if ((m = /^(\\\()([\s\S]*)(\\\))$/.exec(codigo))) return par(m[1], m[3], m[2], false);
    if ((m = /^(\\\[)([\s\S]*)(\\\])$/.exec(codigo))) return par(m[1], m[3], m[2], false);
    if ((m = /^(\\begin\{(equation\*?|displaymath)\})([\s\S]*)(\\end\{\2\})$/.exec(codigo))) return par(m[1], m[4], m[3], true);
    return null;
  }
  const montaFormula = (fs, formula) => fs.abre + (fs.env ? '\n  ' : '') + formula + (fs.rotulos.length ? ' ' + fs.rotulos.join(' ') : '') + (fs.env ? '\n' : '') + fecha_(fs);
  const fecha_ = fs => fs.fecha;

  function abrirFormula(bl, el) {
    fechaTudo(true);
    const i = +bl.dataset.i, b = S.doc.blocos[i];
    const s = +el.dataset.s, e = +el.dataset.e;
    abrirFormulaCore(b.src.slice(s, e), el, novo => { const bb = S.doc.blocos[i]; if (bb) aplicaEdicao(i, bb.src.slice(0, s) + novo + bb.src.slice(e), false); }, { i, s, e });
  }
  /** Modo Híbrido: fórmula de um campo que está em edição visual; o código volta para o próprio texto em edição (o campo continua aberto) */
  function abrirFormulaNo(w, nova) {
    if (S.pop) fechaFormula(true);
    const Rc = window.TexRico, display = w.classList.contains('rdisp');
    const codigo = nova ? '$$' : display ? Rc.dispLatex(w) : (w.dataset.open || '$') + (w.dataset.latex || '') + (w.dataset.close || '$');
    const sujar = () => { if (S.ed && S.ed.rich && S.ed.rich.estado) S.ed.rich.estado.mudou = true; };
    abrirFormulaCore(codigo, w, novo => {
      const raiz = w.closest('.rico'); if (!raiz || !w.isConnected) return;
      const antes = w.previousSibling;
      const frag = novo.trim() ? Rc.fragmentoDe(novo.trim(), S.ctx, sujar, !display) : document.createDocumentFragment();
      const ult = frag.lastChild; w.replaceWith(frag); sujar();
      const r = document.createRange();
      if (ult && ult.isConnected) r.setStartAfter(ult); else if (antes && antes.isConnected) r.setStartAfter(antes); else r.selectNodeContents(raiz);
      r.collapse(true); const sel = getSelection(); raiz.focus({ preventScroll: true }); sel.removeAllRanges(); sel.addRange(r);          // sem preventScroll a tela ia para o começo de um campo alto (demonstração longa)
    }, { dom: true, nova: !!nova, caret: nova ? 1 : undefined });
  }
  /** Visual e Híbrido: "\" digitado no texto abre a janela de código (\ref{…}, \eqref{…}, \cite{…}, \textbf{…}…); ao aplicar, o trecho entra no texto já pronto */
  function abrirComandoNovo(host) {
    if (S.pop) fechaFormula(true);
    const sel = getSelection(); if (!host.isConnected || !sel.rangeCount || !host.contains(sel.anchorNode)) return;
    const Rc = window.TexRico, ficha = document.createElement('span');
    ficha.className = 'rchip rc-raw rc-novo'; ficha.contentEditable = 'false'; ficha.dataset.src = ''; ficha.textContent = '\\';
    const r = sel.getRangeAt(0); r.deleteContents(); r.insertNode(ficha);
    const sujar = () => { if (S.ed && S.ed.rich && S.ed.rich.estado) S.ed.rich.estado.mudou = true; };
    const ajusta = t => Rc.completaMath(t, S.ctx);
    abrirFormulaCore('\\', ficha, novo => {
      const raiz = ficha.closest('.rico'); if (!raiz || !ficha.isConnected) return;
      const t = novo.trim() === '\\' ? '' : ajusta(novo);
      const ctxN = Object.assign({}, S.ctx, { fn: (S.ed && S.fnBase[S.ed.i]) || 0 });
      const frag = t ? Rc.fragmentoDe(t, ctxN, sujar, true) : document.createDocumentFragment(), fim = document.createTextNode('\u200b');
      frag.appendChild(fim); ficha.replaceWith(frag); if (t) sujar();
      const n = document.createRange(); n.setStartAfter(fim); n.collapse(true); const s = getSelection(); host.focus({ preventScroll: true }); s.removeAllRanges(); s.addRange(n);
    }, { dom: true, nova: true, caret: 1, tipo: 'codigo', titulo: 'Comando LaTeX', nota: 'sem precisar de $…$', enterAplica: true, ajusta });
  }
  /** Modo Híbrido: ficha de código dentro do texto em edição (\cite, \footnote, comentário, comando solto…) abre a janela de código dela */
  function abrirCodigoNo(chip) {
    if (S.pop) fechaFormula(true);
    const Rc = window.TexRico, emBloco = chip.tagName === 'DIV', src = chip.dataset.src || '';
    const cod = src.replace(/\s+$/, ''), fim = src.slice(cod.length);          // o fim de linha de um comentário é preservado
    const nome = chip.classList.contains('rc-cite') ? 'Citação' : chip.classList.contains('rc-ref') ? 'Referência' : chip.classList.contains('rc-com') ? 'Comentário' : chip.classList.contains('rc-par') ? 'Quebra de parágrafo' : /^\\(footnote|thanks)/.test(src) ? 'Nota de rodapé' : 'Comando';
    const sujar = () => { if (S.ed && S.ed.rich && S.ed.rich.estado) S.ed.rich.estado.mudou = true; };
    abrirFormulaCore(cod, chip, novo => {
      const raiz = chip.closest('.rico'); if (!raiz || !chip.isConnected) return;
      const antes = chip.previousSibling;
      let t = novo.trim(); if (t && (/^%/.test(t) || fim.includes('\n'))) t += (/^%/.test(t) ? '\n' : fim);
      const antesN = [...raiz.querySelectorAll('.rchip')].filter(c => (c.compareDocumentPosition(chip) & 4) && /^\\(footnote|thanks)/.test(c.dataset.src || '')).length;          // notas de rodapé antes desta ficha no campo
      const ctxN = Object.assign({}, S.ctx, { fn: ((S.ed && S.fnBase[S.ed.i]) || 0) + antesN });
      const frag = t.trim() ? Rc.fragmentoDe(t, ctxN, sujar, !emBloco) : document.createDocumentFragment();
      const ult = frag.lastChild; chip.replaceWith(frag); sujar();
      const r = document.createRange();
      if (ult && ult.isConnected) r.setStartAfter(ult); else if (antes && antes.isConnected) r.setStartAfter(antes); else r.selectNodeContents(raiz);
      r.collapse(true); const sel = getSelection(); raiz.focus({ preventScroll: true }); sel.removeAllRanges(); sel.addRange(r);          // sem preventScroll a tela ia para o começo de um campo alto (demonstração longa)
    }, { dom: true, tipo: 'codigo', titulo: nome, nota: 'código LaTeX deste trecho — Ctrl+Enter aplica' });
  }
  function abrirFormulaCore(codigo, el, aplica, extra) {
    const modoCod = !!(extra && extra.tipo === 'codigo');          // trecho de código qualquer (\cite, nota de rodapé…): sem editor de fórmulas
    const fs = modoCod ? null : formulaSimples(codigo);
    const pop = document.createElement('div'); pop.className = 'pop';
    const visualOn = ls.get('visual', false);
    pop.innerHTML = `<div class="cab"><b>Fórmula</b><span class="nota">${fs ? (fs.fecha === '$' ? 'no texto' : 'em destaque') : 'ambiente com várias linhas'}</span><span class="grow"></span>` +
      `<button class="btn sm" data-a="fm" title="Diminuir a letra da fórmula">A−</button><button class="btn sm" data-a="fp" title="Aumentar a letra da fórmula">A+</button><button class="btn sm ${visualOn && fs ? 'on' : ''}" data-a="vis" ${fs ? '' : 'disabled title="O editor visual só abre fórmulas simples (uma linha)"'}>∑ Visual</button></div>` +
      `<textarea spellcheck="false"></textarea><div class="vis" ${visualOn && fs ? '' : 'hidden'}></div>` +
      `<div class="prev"></div><div class="erro"></div>` +
      `<div class="rod"><span class="nota">Ctrl+Enter aplica · Esc cancela</span><span class="grow"></span><button class="btn sm bad" data-a="del">Excluir</button><button class="btn sm" data-a="canc">Cancelar</button><button class="btn sm primary" data-a="ok">Aplicar</button></div>`;
    document.body.appendChild(pop);
    if (extra && extra.enterAplica) pop.querySelector('.rod .nota').textContent = 'Enter aplica · Shift+Enter nova linha · Esc cancela';
    if (modoCod) {
      pop.querySelector('.cab b').textContent = extra.titulo || 'Código'; const nt = pop.querySelector('.cab .nota'); if (nt) nt.textContent = extra.nota || 'código LaTeX deste trecho';
      const vb = pop.querySelector('[data-a=vis]'); if (vb) vb.hidden = true;
    }
    { /* o tamanho vem do que há para mostrar: pequena para $x$, média para uma equação, larga para expressões compridas (arraste o canto para mudar) */
      const miolo = codigo.replace(/\\(?:begin|end)\{[^}]*\}|\\label\{[^}]*\}|^\s*(?:\$\$|\\\[)|(?:\$\$|\\\])\s*$/g, '').trim();          // o que conta é o conteúdo, não o \begin e o \end
      const linhas = miolo.split('\n'), n = miolo.length, comprida = Math.max(...linhas.map(l => l.trim().length));
      const larg = n > 280 || comprida > 120 ? 900 : n > 70 || linhas.length > 2 ? 740 : 520;
      pop.style.width = Math.min(larg, Math.round(window.innerWidth * 0.94)) + 'px';
      pop.style.setProperty('--fx', ls.get('popFonte', 1.35) + 'rem');
      pop.querySelector('.cab').addEventListener('click', ev => { const b = ev.target.closest('[data-a=fm],[data-a=fp]'); if (!b) return; const f = Math.max(0.8, Math.min(3, Math.round((ls.get('popFonte', 1.35) + (b.dataset.a === 'fp' ? 0.15 : -0.15)) * 100) / 100)); ls.set('popFonte', f); pop.style.setProperty('--fx', f + 'rem'); }); }
    const ta = pop.querySelector('textarea'), prev = pop.querySelector('.prev'), erro = pop.querySelector('.erro'), vis = pop.querySelector('.vis');
    ta.value = codigo;
    const cw = window.WTeX.campoCodigo ? window.WTeX.campoCodigo.liga(ta, { matematica: !modoCod }) : { atualiza() { /* sem coloração */ } };          // cores da sintaxe + pares { ( [ como na guia TeX
    const info = Object.assign({ pop, orig: codigo, mf: null, fs, aplica }, extra);
    S.pop = info;
    const fecha = ap => { if (info.dom) fechaFormula(ap); else fechaTudo(ap); };          // fórmula de campo aberto: Esc/OK fecham só a janela
    let travado = false;
    const preview = () => {
      if (modoCod) { const cod = extra.ajusta ? extra.ajusta(ta.value) : ta.value; let h; try { h = R.rt(cod, 0, cod.length, { ctx: S.ctx, semPos: true, eqs: [] }); } catch (err) { h = esc(cod); } prev.innerHTML = h; erro.textContent = ''; return; }
      const { tex, display } = R.texDaFormula(ta.value);
      prev.innerHTML = R.mathHTML(tex, display, S.ctx);
      mostraErro(R.mathErro(tex, display, S.ctx));
    };
    /** o que falta fechar (ou sobra) com o lugar marcado; clicar leva o cursor até lá. Sem um desses, fica a mensagem do desenhador */
    const mostraErro = msg => {
      const V = window.TexVerifica; let achados = [];
      try { if (V) achados = V.verifica(ta.value, { semReferencias: true }).filter(d => V.DE_FECHAMENTO.has(d.codigo) && (msg || d.nivel === 'erro')).slice(0, 3); } catch (e) { achados = []; }
      if (!achados.length) { erro.textContent = msg; return; }
      erro.innerHTML = achados.map((d, k) => { const r = V.trechoMarcado(ta.value, d.ini, d.fim); return `<button type="button" class="er-trecho" data-k="${k}" title="Levar o cursor a este ponto"><span class="er-msg">${esc(d.msg)}</span><span class="er-pos">linha ${r.linha}, col. ${r.col}</span><code>${r.html}</code></button>`; }).join('');
      erro.title = msg || ''; erro._achados = achados;
    };
    erro.addEventListener('mousedown', ev => ev.preventDefault());
    erro.addEventListener('click', ev => { const b = ev.target.closest('.er-trecho'); const d = b && erro._achados && erro._achados[+b.dataset.k]; if (d) { ta.focus(); ta.setSelectionRange(d.ini, Math.min(ta.value.length, d.fim)); } });
    const sincroVisual = () => {
      if (!info.mf || travado) return;
      const f2 = formulaSimples(ta.value); if (!f2) return;
      travado = true; try { info.mf.setValue(f2.formula, { silenceNotifications: true }); } catch (err) { /* ignora */ } travado = false;
    };
    const alturaDoCodigo = () => {          // a caixa do código mostra o texto todo (até um terço e pouco da tela), sem sobrar espaço
      ta.style.height = 'auto';
      ta.style.height = Math.min(Math.max(ta.scrollHeight + 4, 74), Math.round(window.innerHeight * 0.38)) + 'px';
    };
    const cabeNaPrevia = () => {
      const k = prev.querySelector('.katex'); if (!k) return;
      k.style.fontSize = ''; const sobra = k.scrollWidth, cabe = prev.clientWidth - 24;
      if (sobra > cabe && cabe > 0) k.style.fontSize = Math.max(0.65, cabe / sobra) * parseFloat(getComputedStyle(k).fontSize) + 'px';
    };
    ta.addEventListener('input', () => { preview(); sincroVisual(); alturaDoCodigo(); cabeNaPrevia(); });
    const iniciaVisual = () => {
      if (!fs || info.mf) return;
      if (!window.MathfieldElement) { window.addEventListener('mathlive-pronto', iniciaVisual, { once: true }); return; }
      const mf = document.createElement('math-field');
      try {
        const macros = {};
        for (const [k, v] of Object.entries(S.doc.cfg.macrosTxt || {})) macros[k.slice(1)] = v.n ? { def: v.corpo, args: v.n } : v.corpo;
        mf.macros = Object.assign({}, window.MathfieldElement.macros || {}, macros);
      } catch (err) { /* sem macros */ }
      mf.setAttribute('math-virtual-keyboard-policy', 'auto');
      mf.value = fs.formula;
      mf.addEventListener('input', () => {
        if (travado) return;
        const atual = formulaSimples(ta.value) || fs;
        travado = true; ta.value = montaFormula(atual, mf.getValue('latex')); travado = false;
        cw.atualiza(); preview();
      });
      vis.appendChild(mf); info.mf = mf;
      mf.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); fecha(false); } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); fecha(true); } });
    };
    pop.querySelector('[data-a=vis]').onclick = ev => {
      const ligado = vis.hidden; vis.hidden = !ligado; ev.currentTarget.classList.toggle('on', ligado); ls.set('visual', ligado);
      if (ligado) { iniciaVisual(); setTimeout(() => info.mf && info.mf.focus(), 50); } else ta.focus();
      posiciona(pop, el, true);
    };
    pop.querySelector('[data-a=ok]').onclick = () => fecha(true);
    pop.querySelector('[data-a=canc]').onclick = () => fecha(false);
    pop.querySelector('[data-a=del]').onclick = () => { ta.value = ''; fecha(true); };
    ta.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); fecha(false); }
      else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey || (info.enterAplica && !ev.shiftKey))) { ev.preventDefault(); fecha(true); }
    });
    // a janela se move arrastando o cabeçalho; a posição escolhida vale para as próximas fórmulas abertas
    const cab = pop.querySelector('.cab'); cab.title = 'Arraste para mover a janela';
    cab.addEventListener('pointerdown', ev => {
      if (ev.target.closest('button')) return;
      const r0 = pop.getBoundingClientRect(), dx = ev.clientX - r0.left, dy = ev.clientY - r0.top;
      try { cab.setPointerCapture(ev.pointerId); } catch (e) { /* ignora */ }
      pop.dataset.moved = '1';
      const mv = e => { pop.style.left = Math.max(0, Math.min(window.innerWidth - 120, e.clientX - dx)) + 'px'; pop.style.top = Math.max(0, Math.min(window.innerHeight - 50, e.clientY - dy)) + 'px'; };
      const fim = () => { cab.removeEventListener('pointermove', mv); cab.removeEventListener('pointerup', fim); cab.removeEventListener('pointercancel', fim); S.popPos = { left: pop.style.left, top: pop.style.top }; };
      cab.addEventListener('pointermove', mv); cab.addEventListener('pointerup', fim); cab.addEventListener('pointercancel', fim); ev.preventDefault();
    });
    alturaDoCodigo(); preview(); cabeNaPrevia(); posiciona(pop, el);
    if (S.popPos) { pop.style.left = S.popPos.left; pop.style.top = S.popPos.top; pop.dataset.moved = '1'; }
    if (visualOn && fs) iniciaVisual();
    ta.focus(); const cr = info.caret === undefined ? ta.value.length : info.caret; ta.setSelectionRange(cr, cr);
  }
  function posiciona(pop, el, mantem) {
    if (pop.dataset.moved) return;                      // o usuário já arrastou a janela: não mexe mais
    const r = el.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    let top = r.bottom + 8; if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 8);
    if (mantem && pop.dataset.top) top = +pop.dataset.top; else pop.dataset.top = top;
    pop.style.left = left + 'px'; pop.style.top = Math.max(8, Math.min(top, window.innerHeight - h - 8)) + 'px';
  }
  function fechaFormula(aplicar) {
    const p = S.pop; if (!p) return; S.pop = null;
    const ta = p.pop.querySelector('textarea'); const novo = ta.value.trim();
    try { if (p.mf) p.mf.blur(); } catch (e) { /* ignora */ }
    p.pop.remove();
    document.querySelectorAll('.ML__keyboard, .MLK__backdrop').forEach(x => { try { x.remove(); } catch (e) { /* ignora */ } });
    try { if (window.mathVirtualKeyboard) window.mathVirtualKeyboard.hide(); } catch (e) { /* ignora */ }
    if (!aplicar || novo === p.orig) { if (p.nova) p.aplica(''); return; }          // fórmula nova que ficou vazia ou foi cancelada: some
    p.aplica(novo);
  }
  let pontoClicado = null;          // Visual/Híbrido: o que foi clicado no papel, para continuar no mesmo lugar depois que o campo abrir
  document.addEventListener('mousedown', ev => {
    pontoClicado = null;
    if (ev.button === 0 && modoVis() && window.TexPonto && ev.target.closest && ev.target.closest('#papel') && !ev.target.closest('.editando, button, .add-bar, .add-fim, .mais-lat')) { try { pontoClicado = window.TexPonto.guarda(ev); } catch (e) { pontoClicado = null; } }
    if (!S.ed && !S.pop) return;
    if (ev.target.closest('.pop, .inserir-menu, #p-simbolos, #ribbon, .rb-pop, .ctxmenu, .pal-dest, [class*="ML__"], [class*="MLK__"], math-virtual-keyboard, .ui-menu-container')) return;
    if (ev.target.closest('.editando')) {          // clicar no texto do próprio campo em edição: a janela da fórmula aberta a partir dele fecha (aplica) e o campo continua aberto
      if (S.pop && S.pop.dom && !ev.target.closest('.hib')) fechaFormula(true);
      return;
    }
    const trocaDeCampo = !!S.ed, p = pontoClicado;
    fechaTudo(true);
    if (p) {          // fechar o campo anterior muda alturas: o que você clicou continua sob o mouse
      window.TexPonto.poe(p);
      if (trocaDeCampo && !p.alvo.isConnected) {          // a folha foi refeita e o clique se perderia: abre o campo clicado ao soltar o botão
        const solta = up => {
          if (Math.abs(up.clientX - p.x) > 5 || Math.abs(up.clientY - p.y) > 5) return;
          setTimeout(() => { if (S.ed || S.pop) return; const r = window.TexPonto.poe(p); if (r) { editarBloco(r.el); window.TexPonto.mantem(p); } }, 0);
        };
        document.addEventListener('mouseup', solta, { capture: true, once: true });
      }
    }
  }, true);

  /* ------------------------------------------------------------ adicionar campos (modelos prontos de preenchimento) */
  const MARCA = /⟦([^⟧]*)⟧/g;
  /** troca ⟦texto⟧ pelo próprio texto e devolve a posição do primeiro, que já vem selecionado para digitar por cima */
  function preencher(tpl) {
    let sel = null, saida = '', ult = 0, m; MARCA.lastIndex = 0;
    while ((m = MARCA.exec(tpl))) { saida += tpl.slice(ult, m.index); if (!sel) sel = [saida.length, saida.length + m[1].length]; saida += m[1]; ult = m.index + m[0].length; }
    return { texto: saida + tpl.slice(ult), sel };
  }
  /** rótulo que ainda não existe no documento (teo:1, def:2…) */
  const rotuloNovo = pre => { let n = 1; while (S.doc.labels && S.doc.labels[pre + ':' + n]) n++; return pre + ':' + n; };

  /** modelos: cada um tem grupo, nome, descrição e tpl() (texto com ⟦campos a preencher⟧); os enunciados vêm do próprio documento */
  function modelosAdicionar() {
    const cfg = S.doc.cfg, M = [];
    const COR_GRUPO = { Texto: '#0e7490', Estrutura: COR_FIXA.secoes, 'Fórmulas': '#9333ea', Outros: '#64748b' };
    const add = (grupo, nome, desc, tpl, cor) => M.push({ grupo, nome, desc, tpl: typeof tpl === 'function' ? tpl : () => tpl, cor: cor || COR_GRUPO[grupo] || corDe('provas') });
    // ---- texto
    add('Texto', 'Parágrafo', 'em branco', '⟦Escreva o texto aqui.⟧');
    add('Texto', 'Parágrafo de introdução', 'apresenta o tema e o objetivo', '⟦Neste trecho apresentamos o tema e o objetivo.⟧ Em seguida, descrevemos ⟦o que será feito⟧.');
    add('Texto', 'Parágrafo com fórmula', 'texto com $…$ no meio', 'Seja $⟦f\\colon \\mathbb{R}\\to\\mathbb{R}⟧$ uma função. ⟦Explique a propriedade usada.⟧');
    add('Texto', 'Parágrafo com referências', '\\ref e \\cite', 'Como visto em \\ref{⟦rótulo⟧}, ⟦conclua o raciocínio⟧. Veja também \\cite{⟦chave⟧}.');
    add('Texto', 'Observação em texto', 'destaque sem ambiente', '\\medskip\\noindent\\textbf{Observação.} ⟦Escreva a observação.⟧');
    add('Texto', 'Lista com marcadores', 'itemize com 3 itens', '\\begin{itemize}\n  \\item ⟦Primeiro item.⟧\n  \\item Segundo item.\n  \\item Terceiro item.\n\\end{itemize}');
    add('Texto', 'Lista numerada', 'enumerate com 3 itens', '\\begin{enumerate}\n  \\item ⟦Primeiro item.⟧\n  \\item Segundo item.\n  \\item Terceiro item.\n\\end{enumerate}');
    add('Texto', 'Lista (i), (ii), (iii)', 'itens com numeração romana', '\\begin{enumerate}\n  \\item[(i)] ⟦Primeiro item.⟧\n  \\item[(ii)] Segundo item.\n  \\item[(iii)] Terceiro item.\n\\end{enumerate}');
    // ---- enunciados (os tipos declarados no documento)
    const decl = Object.values(cfg.thm).filter(d => !d.padrao && !d.estrela);
    const base = decl.length ? decl : Object.values(cfg.thm).filter(d => ['theorem', 'lemma', 'proposition', 'corollary', 'definition', 'example', 'remark'].includes(d.nome));
    const exemplo = base.find(d => classeChip(d) === 'ex');
    base.forEach(d => {
      const e = d.nome, t = d.titulo, cl = classeChip(d), ab = e.replace(/[^a-z]/gi, '').slice(0, 3).toLowerCase() || 'enu';
      const vazio = () => `\\begin{${e}}\n  ⟦Escreva o enunciado.⟧\n\\end{${e}}`;
      const nomeado = () => `\\begin{${e}}[⟦Nome⟧]\\label{${rotuloNovo(ab)}}\n  Escreva o enunciado.\n\\end{${e}}`;
      const adE = (nome, desc, tpl) => add('Enunciados', nome, desc, tpl, corEnv(e));          // cada tipo de enunciado com a sua cor
      adE(t, 'em branco', vazio);
      adE(`${t} com nome e rótulo`, '[Nome] e \\label para citar depois', nomeado);
      if (cl === 'teo' || cl === 'prop' || cl === 'coro') adE(`${t} com demonstração`, 'enunciado seguido da prova', () => `${nomeado()}\n\\begin{proof}\n  ⟦Escreva a demonstração.⟧\n\\end{proof}`);
      if (cl === 'def' && exemplo) adE(`${t} com exemplo`, `${t.toLowerCase()} seguida de ${exemplo.titulo.toLowerCase()}`, () => `${nomeado()}\n\n\\begin{${exemplo.nome}}\n  ⟦Escreva o exemplo.⟧\n\\end{${exemplo.nome}}`);
      if (cl === 'ex') adE(`${t} com solução`, 'enunciado e resolução', () => `${vazio()}\n\n\\textbf{Solução.} Resolva aqui.`);
    });
    add('Enunciados', 'Demonstração', 'ambiente proof', '\\begin{proof}\n  ⟦Escreva a demonstração.⟧\n\\end{proof}', corDe('provas'));
    // ---- estrutura
    add('Estrutura', 'Seção', '\\section com rótulo', () => `\\section{⟦Título da seção⟧}\\label{${rotuloNovo('sec')}}`);
    add('Estrutura', 'Subseção', '\\subsection com rótulo', () => `\\subsection{⟦Título da subseção⟧}\\label{${rotuloNovo('sec')}}`);
    add('Estrutura', 'Subsubseção', '\\subsubsection', '\\subsubsection{⟦Título⟧}');
    add('Estrutura', 'Seção com introdução', 'título + parágrafo de abertura', () => `\\section{⟦Título da seção⟧}\\label{${rotuloNovo('sec')}}\n\nNesta seção ⟦apresentamos…⟧`);
    // ---- fórmulas
    add('Fórmulas', 'Equação numerada', 'equation com rótulo', () => `\\begin{equation}\\label{${rotuloNovo('eq')}}\n  ⟦a = b⟧\n\\end{equation}`);
    add('Fórmulas', 'Equação sem número', 'em destaque, \\[ … \\]', '\\[\n  ⟦a = b⟧\n\\]');
    add('Fórmulas', 'Equações alinhadas', 'align, uma por linha', '\\begin{align}\n  ⟦a &= b⟧ \\\\\n  &= c\n\\end{align}');
    add('Fórmulas', 'Definição por casos', 'chave com condições', '\\begin{equation}\n  f(x) = \\begin{cases}\n    ⟦x⟧ & \\text{se } x \\ge 0,\\\\\n    -x & \\text{se } x < 0.\n  \\end{cases}\n\\end{equation}');
    add('Fórmulas', 'Matriz 2×2', 'pmatrix em destaque', '\\[\n  A = \\begin{pmatrix}\n    ⟦a⟧ & b \\\\\n    c & d\n  \\end{pmatrix}\n\\]');
    // ---- outros
    add('Outros', 'Figura', 'imagem com legenda e rótulo', () => `\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.7\\linewidth]{⟦arquivo⟧}\n  \\caption{Legenda da figura.}\n  \\label{${rotuloNovo('fig')}}\n\\end{figure}`);
    add('Outros', 'Tabela', '2 colunas com legenda', () => `\\begin{table}[h]\n  \\centering\n  \\begin{tabular}{lc}\n    \\hline\n    ⟦Item⟧ & Valor \\\\\n    \\hline\n    a & 1 \\\\\n    b & 2 \\\\\n    \\hline\n  \\end{tabular}\n  \\caption{Legenda da tabela.}\n  \\label{${rotuloNovo('tab')}}\n\\end{table}`);
    add('Outros', 'Resumo', 'ambiente abstract', '\\begin{abstract}\n  ⟦Escreva o resumo.⟧\n\\end{abstract}');
    add('Outros', 'Citação', 'trecho recuado (quote)', '\\begin{quote}\n  ⟦Texto citado.⟧\n\\end{quote}');
    add('Outros', 'Comentário', 'não aparece no PDF', '% ⟦Anotação que não aparece no PDF.⟧');
    add('Outros', 'Quebra de página', '\\newpage', '\\newpage');
    return M;
  }

  /** coloca um campo novo depois do bloco `apos`: no modo código abre o editor de código; no modo visual insere direto e abre a edição visual */
  function novoCampo(apos, texto, sel) {
    if (modoVis() && Hooks.inserirVisual) { Hooks.inserirVisual(apos, texto); return; }
    const ref = apos >= 0 ? elBloco(apos) : (elBloco(-1) || $('#papel').querySelector('.add-fim'));
    const el = document.createElement('section'); el.className = 'bl'; el.dataset.i = String(apos); el.dataset.ok = '1';
    if (ref && ref.classList.contains('add-fim')) ref.before(el); else if (ref) ref.after(el); else $('#papel').appendChild(el);
    el.scrollIntoView({ block: 'center' }); editarBloco(el, texto, true, sel);
  }

  /** abre o seletor de modelos; o campo novo entra depois do bloco `apos` (-1 = no começo) */
  function abrirAdicionar(apos, ancora, lugar) {          // lugar: { i, off, lista } = inserir dentro do bloco i, no ponto off; { ed, no, depois, item } = dentro do campo em edição (o "+" lateral dos ambientes)
    if (!(lugar && lugar.ed)) fechaTudo(true);
    document.querySelectorAll('.add-menu').forEach(x => x.remove());
    const W = window.WModelos;
    let modelos = modelosAdicionar();
    const prontas = [...new Set(modelos.map(x => x.grupo))];
    if (lugar) {
      modelos = modelos.filter(x => x.grupo !== 'Estrutura');          // seção dentro de uma demonstração ou lista não faz sentido
      if (lugar.lista) modelos.unshift({ grupo: 'Lista', nome: 'Novo item', desc: '\\item', tpl: () => '\\item ⟦Novo item.⟧', cor: '#0e7490' });
    }
    modelos.forEach(x => { x.id = x.grupo + '|' + x.nome; });
    const m = document.createElement('div'); m.className = 'add-menu inserir-menu';
    m.innerHTML = '<input class="campo" placeholder="Buscar modelo (ex.: teorema, lista, figura)…" autocomplete="off"><div class="add-lista"></div><div class="add-rod">' + W.botoes() + '</div>';
    const lista = m.querySelector('.add-lista'), busca = m.querySelector('input');
    let dados = null, todos = [];
    const desenhaLista = () => {
      dados = W.prepara('adicionar', prontas.concat(lugar && lugar.lista ? ['Lista'] : []), modelos, x => x.grupo);
      todos = dados.itens.map(x => (x._meu ? Object.assign(x, { desc: x.desc || 'do arquivo', cor: '#64748b', tpl: () => x.conteudo }) : x));
      // os mais recentes ficam no topo (grupo "Recentes"); os demais seguem a ordem das abas escolhida
      const recentes = ls.get('modelosRecentes', []), q = busca.value.trim().toLowerCase();
      const linhas = [];
      const poe = (x, k, g) => linhas.push({ x, k, g });
      todos.forEach((x, k) => { if (x._aba === 'Lista') poe(x, k, 'Lista'); });          // "Novo item" (só no "+" de uma lista) vem sempre primeiro
      recentes.forEach(n => { const k = todos.findIndex(x => x.nome === n && x._aba !== 'Lista'); if (k >= 0) poe(todos[k], k, 'Recentes'); });
      dados.abas.filter(a => a !== 'Lista').forEach(a => todos.forEach((x, k) => { if (dados.naAba(x, a) && !recentes.includes(x.nome)) poe(x, k, a); }));
      let g = '', h = '';
      linhas.forEach(({ x, k, g: grupo }) => {
        if (q && !(x.nome + ' ' + x.desc + ' ' + x._aba).toLowerCase().includes(q)) return;
        if (grupo !== g) { g = grupo; h += `<div class="add-g">${esc(g)}</div>`; }
        h += `<button class="add-i" data-k="${k}" data-g="${esc(grupo)}" tabindex="-1" style="--cor:${x.cor};position:relative"><b>${esc(x.nome)}</b><span>${esc(x.desc)}</span>${W.botaoMais(x.id)}</button>`;
      });
      lista.innerHTML = h || '<div class="muted small" style="padding:8px">Nenhum modelo encontrado.</div>';
    };
    desenhaLista(); busca.addEventListener('input', desenhaLista);
    document.body.appendChild(m);
    const r = ancora.getBoundingClientRect();
    m.style.left = Math.max(8, Math.min(r.left, window.innerWidth - m.offsetWidth - 8)) + 'px';
    m.style.top = (r.bottom + 6 + m.offsetHeight > window.innerHeight - 8 ? Math.max(8, r.top - m.offsetHeight - 6) : r.bottom + 6) + 'px';
    const fecha = () => { m.remove(); document.removeEventListener('mousedown', fora, true); document.removeEventListener('keydown', tecla, true); };
    const fora = ev => { if (!m.contains(ev.target) && !ev.target.closest('.wm-fundo')) fecha(); };
    const tecla = ev => { if (document.querySelector('.wm-fundo')) return; if (ev.key === 'Escape') { ev.preventDefault(); fecha(); } else if (ev.key === 'Enter') { const p = lista.querySelector('.add-i'); if (p) { ev.preventDefault(); p.click(); } } };
    setTimeout(() => { document.addEventListener('mousedown', fora, true); document.addEventListener('keydown', tecla, true); busca.focus(); }, 0);
    m.addEventListener('click', ev => {
      const mais = ev.target.closest('[data-wm-mais]'); if (mais) return W.menu('adicionar', prontas, todos.find(x => x.id === mais.dataset.wmMais), mais.closest('.add-i').dataset.g, desenhaLista);
      const wm = ev.target.closest('[data-wm]');
      if (wm) return wm.dataset.wm === 'abas' ? W.organizar('adicionar', prontas, desenhaLista) : W.adicionar('adicionar', { prontas, accept: '.tex,.txt' }, desenhaLista);
      const bt = ev.target.closest('.add-i'); if (!bt) return;
      const escolhido = todos[+bt.dataset.k];
      ls.set('modelosRecentes', [escolhido.nome].concat(ls.get('modelosRecentes', []).filter(n => n !== escolhido.nome)).slice(0, 8));
      const { texto, sel } = preencher(escolhido.tpl()); fecha();
      if (lugar && lugar.ed) insereNoCampo(lugar, texto); else if (lugar) insereNoBloco(lugar, texto, sel); else novoCampo(apos, texto, sel);
    });
  }

  /* ------------------------------------------------------------ barra lateral: estrutura */
  const COR_PADRAO = { def: '#dd6b20', ex: '#d4a700', teo: '#1d4ed8', coro: '#5aa0e0', prop: '#0f766e', out: '#7c6f9b' };
  const COR_FIXA = { secoes: '#475569', slides: '#2f5d9b', provas: '#7c6f9b', equacoes: '#7c6f9b', paragrafos: '#94a3b8', outros: '#7c6f9b' };
  function classeChip(d) {
    const t = (d.nome + ' ' + d.titulo).toLowerCase();
    if (/defin|dfn|notation|nota[cç]/.test(t)) return 'def'; if (/exempl|example|exerc|problem|quest/.test(t)) return 'ex';
    if (/teorem|theorem|thm/.test(t)) return 'teo'; if (/coro|corollary/.test(t)) return 'coro'; if (/lem|prop|claim|fact|afirma/.test(t)) return 'prop';
    if (/(^|\W)rem|remark|rmk|observ|obs|note|assum|hip[oó]|conjec/.test(t)) return 'out'; return 'teo';
  }
  /** cor de um tipo de enunciado: a escolhida pelo usuário ou a padrão do tipo */
  function corEnv(env) {
    const d = (S.doc && S.doc.cfg.thm[env]) || { nome: env, titulo: env };
    return opc.cores['env:' + env] || COR_PADRAO[classeChip(d)];
  }
  const corDe = k => opc.cores[k] || (k.startsWith('env:') ? corEnv(k.slice(4)) : COR_FIXA[k] || '#7c6f9b');
  const filtroOn = k => (k in opc.filtro) ? !!opc.filtro[k] : (k.startsWith('env:') ? true : !!FILTRO_PADRAO[k]);
  const chipCor = (texto, k) => `<span class="chip cor" style="--cor:${corDe(k)}">${texto}</span>`;
  function plural(t) {
    const en = S.doc && S.doc.cfg.idioma === 'en';
    if (en) return /y$/.test(t) ? t.replace(/y$/, 'ies') : /s$/.test(t) ? t + 'es' : t + 's';
    if (/ão$/.test(t)) return t.replace(/ão$/, 'ões'); if (/m$/.test(t)) return t.replace(/m$/, 'ns'); if (/[rz]$/.test(t)) return t + 'es'; if (/s$/.test(t)) return t;
    return t + 's';
  }

  /** filtros da Estrutura: só o que existe no arquivo, cada tipo de enunciado separado, com seletor de cor */
  function desenhaFiltros() {
    const doc = S.doc; if (!doc) return;
    const cont = new Map();
    const add = (k, rot) => { if (!cont.has(k)) cont.set(k, { n: 0, rot }); cont.get(k).n++; };
    const ordem = [];
    doc.blocos.forEach(b => {
      if (b.kind === 'secao' && b.nivel >= 0) add('secoes', 'Seções');
      else if (b.kind === 'enunciado') { const d = doc.cfg.thm[b.env] || { titulo: b.env }; add('env:' + b.env, plural(d.titulo)); }
      else if (b.kind === 'bruto' && b.env === 'frame' && doc.cfg.beamer) { add('slides', 'Slides'); dentroDoFrame(b.src, doc.cfg).forEach(x => add('env:' + x.env, plural(x.d.titulo))); }
      else if (b.kind === 'prova') add('provas', 'Provas');
      else if (b.kind === 'equacao') add('equacoes', 'Equações');
      else if (b.kind === 'paragrafo') add('paragrafos', 'Parágrafos');
      else if (['lista', 'ambiente', 'flutuante', 'bibliografia', 'bruto', 'comentario'].includes(b.kind)) add('outros', 'Outros');
    });
    ['secoes', 'slides'].concat([...cont.keys()].filter(k => k.startsWith('env:')), ['provas', 'equacoes', 'paragrafos', 'outros']).forEach(k => { if (cont.has(k)) ordem.push(k); });
    $('#filtros').innerHTML = ordem.map(k => { const c = cont.get(k), cor = corDe(k);
      return `<span class="fchip ${filtroOn(k) ? 'on' : ''}" data-k="${esc(k)}" style="--cor:${cor}" title="Mostrar/ocultar na Estrutura"><span>${esc(c.rot)}</span><small>${c.n}</small><span class="pt" title="Escolher a cor"><input type="color" value="${cor}" data-cor="${esc(k)}"></span></span>`; }).join('');
  }
  $('#filtros').addEventListener('click', ev => {
    if (ev.target.closest('.pt')) return;
    const c = ev.target.closest('.fchip'); if (!c) return; const k = c.dataset.k;
    opc.filtro[k] = !filtroOn(k); salvaOpc(); desenhaFiltros(); desenhaLateral();
  });
  $('#filtros').addEventListener('input', ev => {
    const i = ev.target.closest('input[data-cor]'); if (!i) return;
    opc.cores[i.dataset.cor] = i.value; i.closest('.fchip').style.setProperty('--cor', i.value);
  });
  $('#filtros').addEventListener('change', ev => {
    const i = ev.target.closest('input[data-cor]'); if (!i) return;
    opc.cores[i.dataset.cor] = i.value; salvaOpc(); desenhaFiltros(); desenhaLateral(); recoloreVisual();
  });
  /** filtros, cores e ajuda ficam escondidos até clicar na linha "Filtros, cores e ajuda" */
  function aplicaFiltrosAbertos() {
    $('#fil-area').hidden = !opc.filAberto; $('#fil-toggle').textContent = (opc.filAberto ? '▾' : '▸') + ' Filtros e cores';
  }
  $('#fil-toggle').onclick = () => { opc.filAberto = !opc.filAberto; salvaOpc(); aplicaFiltrosAbertos(); };
  function recoloreVisual() {
    document.querySelectorAll('#papel .bl.k-enunciado').forEach(el => { const b = S.doc.blocos[+el.dataset.i]; if (b) el.style.setProperty('--cor', corEnv(b.env)); });
  }
  /** beamer: título de um quadro (frame) e os enunciados/blocos que ele contém */
  const tituloFrame = src => { const m = /^\\begin\{frame\}\s*(?:<[^>]*>)?\s*(?:\[[^\]]*\])?\s*(?:<[^>]*>)?\s*\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(src) || /\\frametitle\s*(?:<[^>]*>)?\s*\{((?:[^{}]|\{[^{}]*\})*)\}/.exec(src); return m ? m[1].replace(/\\\\/g, ' ') : (/\\titlepage\b/.test(src) ? 'Capa' : ''); };
  const dentroDoFrame = (src, cfg) => { const out = [], re = /\\begin\{([A-Za-z]+)\}\s*(?:<[^>]*>)?\s*(?:\[([^\]]*)\])?\s*(?:\{((?:[^{}]|\{[^{}]*\})*)\})?/g; let m; while ((m = re.exec(src))) { const d = cfg.thm[m[1]]; if (d) out.push({ env: m[1], d, nome: d.blocoBeamer ? (m[3] || '') : (m[2] || '') }); } return out; };
  const resumo = (src, n = 46) => src.replace(/\\begin\{[^}]*\}(\[[^\]]*\])?|\\end\{[^}]*\}|\\label\{[^}]*\}|%[^\n]*/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$|\$[^$]*\$|\\\([\s\S]*?\\\)|\\\[[\s\S]*?\\\]/g, ' ▪ ').replace(/\\[a-zA-Z]+\*?|[{}~$]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

  function desenhaLateral() {
    const doc = S.doc, box = $('#lat-lista');
    const f = { secoes: filtroOn('secoes'), slides: filtroOn('slides'), provas: filtroOn('provas'), equacoes: filtroOn('equacoes'), paragrafos: filtroOn('paragrafos'), outros: filtroOn('outros') };
    desenhaFiltros();
    S.lista = []; const html = [];
    const baseNivel = doc.temCapitulo ? 0 : 1;
    let profSec = -1, recolhidoAte = null;
    const temFilhos = new Set();
    // quais seções têm algo para mostrar dentro (para a setinha de recolher)
    doc.blocos.forEach((b, i) => { if (b.kind === 'secao') { /* calculado abaixo */ } void i; });
    let ultSecIdx = -1;
    const linhas = []; let nSlide = 0;
    doc.blocos.forEach((b, i) => {
      let mostrar = false, rotulo = '', classe = '', chip = '', depth = profSec + 1, tag = ''; const subLinhas = [];
      if (b.kind === 'secao' && b.nivel >= 0) { profSec = Math.max(0, b.nivel - baseNivel); depth = profSec; ultSecIdx = i; }
      switch (b.kind) {
        case 'secao': mostrar = f.secoes; rotulo = `<span class="num">${esc(b.num)}</span>${R.inline(b.src.slice(b.tIni, b.tFim), S.ctx)}`; break;
        case 'enunciado': {
          mostrar = filtroOn('env:' + b.env); const d = S.doc.cfg.thm[b.env] || { nome: b.env, titulo: b.env };
          chip = chipCor(`${esc(d.titulo)}${b.num ? ' ' + esc(b.num) : ''}`, 'env:' + b.env);
          rotulo = chip + `<span class="muted">${esc(resumo(b.src.slice(b.cIni, b.cFim)))}</span>`;
          if (S.doc.blocos[i + 1] && S.doc.blocos[i + 1].kind === 'prova' && !f.provas) tag = '<span class="pv">prova</span>';
          break;
        }
        case 'prova': mostrar = f.provas || !(S.doc.blocos[i - 1] && S.doc.blocos[i - 1].kind === 'enunciado'); rotulo = chipCor('Prova', 'provas'); break;
        case 'equacao': mostrar = f.equacoes; { const l = (b.eqs && b.eqs[0] && b.eqs[0].linhas.find(x => x.numTxt)); rotulo = `${chipCor(l ? '(' + esc(l.numTxt) + ')' : '∑', 'equacoes')}<span class="muted">${esc(resumo(b.src, 38))}</span>`; } break;
        case 'paragrafo': mostrar = f.paragrafos; rotulo = `<span class="muted">${esc(resumo(b.src, 52)) || '¶'}</span>`; break;
        case 'ambiente': mostrar = f.secoes && b.env === 'abstract' || f.outros; rotulo = `<span class="chip out">${b.env === 'abstract' ? 'Resumo' : esc(b.env)}</span>`; break;
        case 'bibliografia': mostrar = f.secoes || f.outros; rotulo = '<span class="chip out">Referências</span>'; break;
        case 'flutuante': mostrar = f.outros; rotulo = `<span class="chip out">${/^figure/.test(b.env) ? 'Figura' : 'Tabela'} ${esc(b.num)}</span><span class="muted">${esc(resumo((/\\caption\{([^}]*)/.exec(b.src) || [, ''])[1], 34))}</span>`; break;
        case 'lista': mostrar = f.outros; rotulo = '<span class="chip out">Lista</span>'; break;
        case 'bruto':
          if (b.env === 'frame' && doc.cfg.beamer) {          // beamer: cada quadro é um item (e os blocos/teoremas dentro dele aparecem aninhados)
            nSlide++; mostrar = f.slides; const tf = tituloFrame(b.src);
            rotulo = `${chipCor('Slide ' + nSlide, 'slides')}<span class="muted">${esc(resumo(tf, 52)) || 'sem título'}</span>`;
            dentroDoFrame(b.src, doc.cfg).forEach(x => { if (filtroOn('env:' + x.env)) subLinhas.push({ i, b, mostrar: true, rotulo: `${chipCor(esc(x.d.titulo), 'env:' + x.env)}<span class="muted">${esc(resumo(x.nome, 40))}</span>`, depth: 0, tag: '', classe: 'sub-frame', sub: true }); });
            break;
          }
          mostrar = f.outros && b.cmd !== 'label'; rotulo = `<span class="chip out">${esc(b.cmd ? '\\' + b.cmd : b.env || 'bruto')}</span>`; break;
        case 'comentario': mostrar = f.outros; rotulo = `<span class="muted">${esc(resumo(b.src, 40))}</span>`; break;
      }
      if (b.kind !== 'secao') depth = Math.max(0, profSec + 1);
      linhas.push({ i, b, mostrar, rotulo, depth, tag, classe });
      if (subLinhas.length) { subLinhas.forEach(L => { L.depth = depth + 1; linhas.push(L); }); subLinhas.length = 0; }
    });
    // filhos (para recolher)
    for (let k = 0; k < linhas.length; k++) {
      const L = linhas[k]; if (L.b.kind !== 'secao' || !L.mostrar) continue;
      for (let q = k + 1; q < linhas.length; q++) { const M = linhas[q]; if (M.b.kind === 'secao' && M.b.nivel <= L.b.nivel) break; if (M.mostrar) { temFilhos.add(L.i); break; } }
    }
    let escondeAte = -1, nivelEsconde = 99;
    for (const L of linhas) {
      if (escondeAte >= 0) {
        if (L.b.kind === 'secao' && L.b.nivel <= nivelEsconde) escondeAte = -1; else continue;
      }
      if (!L.mostrar) continue;
      const rec = S.recolhidos.has(L.b.id);
      if (L.b.kind === 'secao' && rec) { escondeAte = L.i; nivelEsconde = L.b.nivel; }
      S.lista.push(L);
      const seta = L.b.kind === 'secao' ? `<span class="seta" data-a="rec">${temFilhos.has(L.i) ? (rec ? '▸' : '▾') : ''}</span>` : '<span class="seta"></span>';
      const acoes = `<span class="acoes"><button data-a="up" title="Subir uma linha">↑</button><button data-a="down" title="Descer uma linha">↓</button>` +
        (L.b.kind === 'secao' ? '<button data-a="menos" title="Subir de nível (subseção → seção)">⇤</button><button data-a="mais" title="Descer de nível (seção → subseção)">⇥</button>' : '') + '</span>';
      html.push(`<div class="it k-${L.b.kind}" draggable="true" data-i="${L.i}" style="--rec:${L.depth}" title="${esc(resumo(L.b.src, 150))}">${seta}<span class="tx">${L.rotulo}</span>${L.tag}${acoes}</div>`);
    }
    if (!S.doc.fragmento) html.unshift('<div class="it k-pre" data-i="-1" style="--rec:0"><span class="seta"></span><span class="tx"><span class="chip out">Preâmbulo</span></span></div>');
    box.innerHTML = html.join('') || '<div class="muted small" style="padding:10px">Nada para mostrar com os filtros atuais.</div>';
    marcaAtual();
  }

  let atualI = -2;
  /** marca na Estrutura o item do bloco i (o cursor do TeX acompanha) e o traz para a vista */
  function marcaEstrutura(i) {
    atualI = i < 0 ? -2 : i; marcaAtual();
    const it = $('#lat-lista').querySelector('.it.atual'); if (it) it.scrollIntoView({ block: 'nearest' });
  }
  function marcaAtual() {
    const itens = [...$('#lat-lista').querySelectorAll('.it')]; let alvo = null;
    for (const it of itens) { const i = +it.dataset.i; if (i <= atualI) alvo = it; }
    itens.forEach(it => it.classList.toggle('atual', it === alvo));
  }
  let spyT = 0;
  centro().addEventListener('scroll', () => {
    if (spyT) return; spyT = setTimeout(() => {
      spyT = 0; const c = centro(), top = c.getBoundingClientRect().top + 70; let achou = -1;
      for (const el of $('#papel').children) { if (el.dataset.i === undefined) continue; const r = el.getBoundingClientRect(); if (r.bottom > top) { achou = +el.dataset.i; break; } }
      if (achou !== atualI) { atualI = achou; marcaAtual(); }
    }, 120);
  });

  const lat = () => $('#lat-lista');
  lat().addEventListener('click', ev => {
    const it = ev.target.closest('.it'); if (!it) return;
    const i = +it.dataset.i; const a = ev.target.closest('[data-a]');
    if (a) {
      ev.stopPropagation();
      const acao = a.dataset.a; const pos = S.lista.findIndex(L => L.i === i);
      if (acao === 'rec') { const id = S.doc.blocos[i].id; if (S.recolhidos.has(id)) S.recolhidos.delete(id); else S.recolhidos.add(id); desenhaLateral(); }
      else if (acao === 'up' || acao === 'down') moverLinha(i, pos, acao === 'up' ? -1 : 1);
      else if (acao === 'menos' || acao === 'mais') { fechaTudo(true); if (!transacao(() => P.mudarNivel(S.doc, i, acao === 'menos' ? -1 : 1))) aviso('Não dá para mudar o nível dessa seção.'); }
      return;
    }
    fechaTudo(true); atualI = i; marcaAtual(); irParaBloco(i);
    if (Hooks.estruturaIr) Hooks.estruturaIr(i);          // com a guia TeX à vista, ela também vai até o bloco
  });
  lat().addEventListener('dblclick', ev => { const it = ev.target.closest('.it'); if (!it || ev.target.closest('[data-a]')) return; const el = elBloco(it.dataset.i); if (el) editarBloco(el); });

  /** ↑ ↓ da Estrutura: uma seção/subseção troca de lugar com a irmã vizinha levando TODO o seu conteúdo (as subseções e o texto dela);
      os demais blocos andam uma linha visível */
  function moverLinha(i, pos, dir) {
    fechaTudo(true);
    const dc = S.doc.blocos, b = dc[i], [a, z] = P.unidade(S.doc, i); let alvo = null;
    if (b.kind === 'secao') {
      if (dir < 0) {
        let k = a - 1; while (k >= 0 && !(dc[k].kind === 'secao' && dc[k].nivel <= b.nivel)) k--;
        if (k >= 0) alvo = k;                                  // antes da irmã anterior (ou, se for a primeira da seção, antes da seção-mãe)
      } else if (z < dc.length) {
        const n = dc[z];                                       // o bloco depois da unidade é sempre uma seção de nível igual ou menor
        alvo = n.nivel === b.nivel ? P.unidade(S.doc, z)[1] : z + 1;          // irmã: passa por cima dela inteira; senão entra como primeira da seção seguinte
      }
      if (alvo === null) { aviso(dir < 0 ? 'Já é a primeira.' : 'Já é a última.'); return; }
    } else {
      if (dir < 0) { const p = S.lista[pos - 1]; if (p && !(p.i >= a && p.i < z)) alvo = p.i; }
      else {
        let q = pos + 1; while (S.lista[q] && S.lista[q].i >= a && S.lista[q].i < z) q++;
        const n = S.lista[q]; if (n) alvo = n.b.kind === 'secao' ? n.i + 1 : P.unidade(S.doc, n.i)[1];
      }
      if (alvo !== null && dc[alvo] && dc[alvo].kind === 'prova' && dc[alvo - 1] && dc[alvo - 1].kind === 'enunciado') alvo--;          // não separa o enunciado da prova
    }
    if (alvo === null) return;
    const id = b.id;
    if (transacao(() => P.mover(S.doc, i, alvo))) setTimeout(() => { const n = S.doc.blocos.findIndex(x => x.id === id); if (n >= 0) irParaBloco(n); }, 30);
  }

  // arrastar e soltar
  function zonaDe(ev, it) { const r = it.getBoundingClientRect(), y = (ev.clientY - r.top) / r.height; return y < 0.28 ? 'ant' : y > 0.72 ? 'pos' : 'dentro'; }
  const limpaAlvos = () => lat().querySelectorAll('.alvo-ant,.alvo-pos,.alvo-dentro').forEach(x => x.classList.remove('alvo-ant', 'alvo-pos', 'alvo-dentro'));
  lat().addEventListener('dragstart', ev => {
    const it = ev.target.closest('.it'); if (!it || it.dataset.i === '-1') { ev.preventDefault(); return; }
    fechaTudo(true); S.arrasta = +it.dataset.i; it.classList.add('arrasta'); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', String(S.arrasta));
  });
  lat().addEventListener('dragend', () => { S.arrasta = null; limpaAlvos(); lat().querySelectorAll('.arrasta').forEach(x => x.classList.remove('arrasta')); });
  lat().addEventListener('dragover', ev => {
    if (S.arrasta === null) return; const it = ev.target.closest('.it'); if (!it) return;
    const t = +it.dataset.i; const [a, z] = P.unidade(S.doc, S.arrasta);
    limpaAlvos(); if (t === -1 || (t >= a && t < z)) return;
    ev.preventDefault(); ev.dataTransfer.dropEffect = 'move';
    let zona = zonaDe(ev, it); if (zona === 'dentro' && S.doc.blocos[t].kind !== 'secao') zona = 'pos';
    it.classList.add('alvo-' + zona);
  });
  lat().addEventListener('drop', ev => {
    if (S.arrasta === null) return; const it = ev.target.closest('.it'); if (!it) return;
    ev.preventDefault(); const t = +it.dataset.i; const de = S.arrasta; S.arrasta = null; limpaAlvos();
    const [a, z] = P.unidade(S.doc, de); if (t === -1 || (t >= a && t < z)) return;
    let zona = zonaDe(ev, it); const bt = S.doc.blocos[t];
    let alvo; const [ta, tz] = P.unidade(S.doc, t);
    if (zona === 'ant') alvo = ta; else if (zona === 'pos') alvo = tz; else alvo = bt.kind === 'secao' ? t + 1 : tz;
    const id = S.doc.blocos[de].id;
    if (transacao(() => P.mover(S.doc, de, alvo))) { const n = S.doc.blocos.findIndex(b => b.id === id); setTimeout(() => irParaBloco(n), 30); }
  });

  /* ------------------------------------------------------------ arquivos */
  const MODELO = String.raw`\documentclass[12pt]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[brazil]{babel}
\usepackage{amsmath,amssymb,amsthm}

\newcommand{\R}{\mathbb{R}}
\newcommand{\N}{\mathbb{N}}

\theoremstyle{plain}
\newtheorem{teorema}{Teorema}[section]
\newtheorem{lema}[teorema]{Lema}
\theoremstyle{definition}
\newtheorem{definicao}[teorema]{Definição}
\renewcommand{\proofname}{Demonstração}

\title{Título do documento}
\author{Autor}
\date{\today}

\begin{document}
\maketitle

\section{Introdução}

Escreva aqui. Clique no texto para editar.

\end{document}
`;

  /* ------------------------------------------------------------ vários arquivos abertos, cada um na sua guia */
  // O documento ativo vive em S; cada arquivo aberto tem um registro em `docs`. guardaDoc() copia S para o registro e restauraDoc() faz o caminho inverso.
  const CAMPOS_DOC = ['doc', 'caminho', 'enc', 'bom', 'mtime', 'sujo', 'hist', 'futuro', 'base', 'alt', 'recolhidos', 'fnBase', 'autoPausado'];
  const docs = [];
  let atual = -1, trocando = false;
  const normCam = c => (c || '').toLowerCase().replace(/\//g, '\\');
  const textoDe = d => { const t = P.serializar(d.doc); return d.doc.eol === '\r\n' ? t.replace(/\r?\n/g, '\r\n') : t; };

  function guardaDoc() {
    const d = docs[atual]; if (!d || d.pendente) return;
    CAMPOS_DOC.forEach(k => { d[k] = S[k]; });
    d.scrollVisual = centro().scrollTop; d.scrollLat = $('#lat-lista').scrollTop; d.atualI = atualI;
  }
  function restauraDoc(d) {
    if (d.pendente) { const p = d.pendente; delete d.pendente; carregar(p.texto, p.meta); guardaDoc(); return; }
    CAMPOS_DOC.forEach(k => { S[k] = d[k]; }); atualI = d.atualI === undefined ? -2 : d.atualI;
    P.numerar(S.doc); recalculaFn(); novoCtx(); construirPapel(); desenhaLateral();
    centro().scrollTop = d.scrollVisual || 0; $('#lat-lista').scrollTop = d.scrollLat || 0;
  }
  /** depois de mudar o documento ativo: título, desfazer, guia TeX, abas de arquivos e o PDF do novo arquivo */
  function finalizaTroca() {
    atualizaTitulo(); atualizaDesfaz(); atualizaCod(); fechaPdf(); carregaPdfExistente(); persisteAbertos();
  }
  function persisteAbertos() {
    ls.set('abertos', { lista: docs.map((d, i) => (i === atual ? S.caminho : d.caminho)).filter(Boolean), ativo: atual >= 0 ? (S.caminho || '') : '' });
  }

  /** grava um documento que NÃO é o ativo (a cópia guardada), se tiver alterações e arquivo */
  async function salvaRegistro(d) {
    if (!d || d.pendente || !d.sujo || !d.caminho || d.autoPausado) return;
    try {
      const texto = textoDe(d);
      const r = await post('/api/salvar', { caminho: d.caminho, texto, enc: d.enc, bom: d.bom, mtime: d.mtime, auto: true });
      d.mtime = r.mtime; d.base = texto; d.sujo = d.base !== textoDe(d); desenhaAbasDocs();
    } catch (e) { if (e.status === 409) { d.autoPausado = true; aviso(`“${d.caminho.split(/[\\/]/).pop()}” foi alterado fora do WTeX: salvamento automático pausado para ele.`, 8000); } }
  }

  async function trocarPara(idx) {
    if (trocando || idx === atual || !docs[idx]) return;
    trocando = true;
    try {
      fechaTudo(true); guardaDoc();
      const saindo = docs[atual]; await salvaRegistro(saindo);
      atual = idx; restauraDoc(docs[idx]); finalizaTroca();
    } finally { trocando = false; }
  }
  /** cria a guia de um arquivo (ativar=false: só registra; o texto é lido na primeira vez que a guia for aberta) */
  function novaGuia(texto, meta, ativar = true) {
    const reg = { caminho: meta.caminho || '', sujo: !!meta.sujo };
    if (!ativar) { reg.pendente = { texto, meta }; docs.push(reg); desenhaAbasDocs(); return reg; }
    fechaTudo(true);
    if (atual >= 0) { guardaDoc(); salvaRegistro(docs[atual]); }
    docs.push(reg); atual = docs.length - 1;
    carregar(texto, meta); guardaDoc(); finalizaTroca();
    return reg;
  }
  async function fechaDoc(idx) {
    const d = docs[idx]; if (!d) return;
    if (idx === atual) { fechaTudo(true); guardaDoc(); }
    if (!d.pendente && d.sujo && d.caminho) {
      if (d.autoPausado) { if (!confirm('Este arquivo tem alterações que não foram salvas (ele mudou fora do WTeX). Fechar mesmo assim?')) return; }
      else await salvaRegistro(d);
    } else if (!d.pendente && d.sujo && !d.caminho && !confirm('Este documento novo ainda não foi salvo. Fechar mesmo assim?')) return;
    docs.splice(idx, 1);
    if (!docs.length) { atual = -1; novaGuia(MODELO, { caminho: '', sujo: true }); return; }
    if (idx === atual) { atual = Math.min(idx, docs.length - 1); restauraDoc(docs[atual]); finalizaTroca(); }
    else { if (idx < atual) atual--; desenhaAbasDocs(); persisteAbertos(); }
  }

  /** barra de guias dos arquivos abertos */
  function desenhaAbasDocs() {
    const box = $('#docs-abas'); if (!box) return;
    let semTitulo = 0;
    box.innerHTML = docs.map((d, i) => {
      const ativo = i === atual, cam = ativo ? S.caminho : d.caminho, sujo = ativo ? S.sujo : d.sujo;
      const nome = cam ? cam.split(/[\\/]/).pop() : 'Sem título' + (++semTitulo > 1 ? ' ' + semTitulo : '');
      return `<div class="doc-aba${ativo ? ' ativa' : ''}" data-i="${i}" title="${esc(cam || 'documento novo, ainda sem arquivo')}"><span class="dn">${esc(nome)}</span><i class="dm" title="alterações ainda não salvas"${sujo ? '' : ' hidden'}>●</i><b class="dx" title="Fechar este arquivo">×</b></div>`;
    }).join('') + '<button class="doc-novo" title="Abrir arquivos: LaTeX, texto, imagem ou PDF (Ctrl+O)">+</button>'
      + '<button type="button" class="doc-faixa chev" title="Mostrar a barra de ferramentas (Ctrl+Shift+T)" aria-label="Mostrar a barra de ferramentas"></button>';
  }
  const abasDocs = $('#docs-abas'); 
  abasDocs.addEventListener('click', ev => {
    if (ev.target.closest('.doc-novo')) { abrirDialogo(); return; }
    if (ev.target.closest('.doc-faixa')) { alternaFaixa(); return; }
    const a = ev.target.closest('.doc-aba'); if (!a) return;
    if (ev.target.closest('.dx')) fechaDoc(+a.dataset.i); else trocarPara(+a.dataset.i);
  });
  abasDocs.addEventListener('auxclick', ev => { const a = ev.target.closest('.doc-aba'); if (a && ev.button === 1) { ev.preventDefault(); fechaDoc(+a.dataset.i); } });
  /* mudar a ordem: abas_arraste.js chama aqui (arrastar com o mouse) */
  function reordenaDoc(de, para, antes) {
    const item = docs[de], alvo = docs[para]; if (!item || !alvo || item === alvo) return;
    const ativoReg = docs[atual]; guardaDoc();
    docs.splice(de, 1); docs.splice(docs.indexOf(alvo) + (antes ? 0 : 1), 0, item);
    atual = docs.indexOf(ativoReg); desenhaAbasDocs(); persisteAbertos();
  }

  function carregar(texto, meta) {
    S.caminho = meta.caminho || ''; S.enc = meta.enc || 'utf-8'; S.bom = !!meta.bom; S.mtime = meta.mtime || 0; S.autoPausado = false;
    S.doc = P.parse(texto); S.hist = []; S.futuro = []; S.sujo = !!meta.sujo; S.alt = {}; S.recolhidos = new Set(); atualI = -2;
    S.base = meta.sujo ? (meta.base !== undefined ? meta.base : '') : textoCompleto();
    P.numerar(S.doc); recalculaFn(); novoCtx(); construirPapel(); desenhaLateral(); atualizaTitulo(); atualizaDesfaz(); atualizaCod();
    centro().scrollTop = 0; fechaPdf();
  }

  /** abre um arquivo numa guia (se já estiver aberto, só vai para a guia dele); ativar=false o deixa em segundo plano */
  async function abrirCaminho(cam, ativar = true, silencioso = false) {
    const ja = docs.findIndex((d, i) => normCam(i === atual ? S.caminho : d.caminho) === normCam(cam));
    if (ja >= 0) { if (ativar !== false) await trocarPara(ja); return; }
    try {
      const d = await api('/api/arquivo?caminho=' + encodeURIComponent(cam));
      let texto = d.texto, sujo = false;
      try {
        const r = await api('/api/rascunho?caminho=' + encodeURIComponent(cam));
        if (r && r.texto && r.texto !== d.texto && r.mtime > d.mtime && confirm(`Existe um rascunho mais novo (não salvo) de “${cam.split(/[\\/]/).pop()}”. Restaurar o rascunho?`)) { texto = r.texto; sujo = true; }
      } catch (e) { /* sem rascunho */ }
      novaGuia(texto, { caminho: d.caminho, enc: d.enc, bom: d.bom, mtime: d.mtime, sujo, base: d.texto.replace(/\r?\n/g, d.texto.includes('\r\n') ? '\r\n' : '\n') }, ativar !== false);
      if (ativar !== false) status('aberto');
    } catch (e) { if (!silencioso) aviso('Não foi possível abrir: ' + e.message, 5000); }
  }
  const EH_PDF = /\.pdf$/i, EH_IMAGEM = /\.(png|jpe?g|gif|svg|webp)$/i, EH_TEX = /\.(tex|ltx)$/i;
  /** abre vários arquivos, cada um no seu lugar: texto numa guia de documento, PDF na guia PDF (como o "+" de lá) e imagem no visor */
  async function abreArquivos(caminhos) {
    const pdfs = caminhos.filter(c => EH_PDF.test(c)), imagens = caminhos.filter(c => EH_IMAGEM.test(c)), textos = caminhos.filter(c => !EH_PDF.test(c) && !EH_IMAGEM.test(c));
    for (const c of textos) await abrirCaminho(c);
    if (textos.length) {
      const ultimo = textos[textos.length - 1];
      if (!EH_TEX.test(ultimo) && normCam(S.caminho) === normCam(ultimo)) Dock.abrir('tex');          // .sty, .bib, .log, .txt…: o que interessa é o código
    }
    if (pdfs.length) await abrePdfs(pdfs);
    if (imagens.length && window.WTeX.pastas) window.WTeX.pastas.visor(imagens);
  }
  async function abrirDialogo() {
    status('escolha o(s) arquivo(s)…');
    try {
      const pasta = S.caminho ? S.caminho.replace(/[\\/][^\\/]*$/, '') : '';
      const r = await post('/api/dialogo', { salvar: false, pasta, tipo: 'abrir' });
      status(''); await abreArquivos(r.caminhos || (r.caminho ? [r.caminho] : []));
    } catch (e) { status(''); aviso('Erro: ' + e.message); }
  }
  /* ------------------------------------------------------------ sessão: o conjunto de .tex e PDFs abertos, guardado num arquivo .wtexsessao */
  const sessaoDados = () => ({
    versao: 1, salvaEm: new Date().toISOString(),
    docs: docs.map((d, i) => (i === atual ? S.caminho : d.caminho)).filter(Boolean), ativo: atual >= 0 ? (S.caminho || '') : '',
    pdfs: pdfExt.map(x => x.caminho), pdfAtivo, pastaRaiz: ls.get('pastaRaiz', '')
  });
  const lembraSessao = c => { const l = (ls.get('sessoesRec', []) || []).filter(x => normCam(x) !== normCam(c)); l.unshift(c); ls.set('sessoesRec', l.slice(0, 6)); desenhaMenu(recentesCache); };
  async function salvarSessao() {
    fechaTudo(true);
    const dados = sessaoDados(), semArq = docs.filter((d, i) => !(i === atual ? S.caminho : d.caminho)).length;
    if (!dados.docs.length && !dados.pdfs.length) { aviso('Não há arquivo aberto para guardar na sessão.', 4000); return; }
    status('escolha onde guardar a sessão…');
    try {
      const pasta = ls.get('sessaoPasta', '') || (S.caminho ? S.caminho.replace(/[\\/][^\\/]*$/, '') : '');
      const r = await post('/api/dialogo', { salvar: true, pasta, nome: 'sessao.wtexsessao', tipo: 'wtexsessao' }); status('');
      if (!r.caminho) return;
      const w = await post('/api/sessao', { destino: r.caminho, dados });
      ls.set('sessaoPasta', r.caminho.replace(/[\\/][^\\/]*$/, '')); lembraSessao(w.caminho);
      aviso(`Sessão guardada: ${dados.docs.length} documento(s), ${dados.pdfs.length} PDF(s) avulso(s)` + (semArq ? `. ${semArq} documento(s) sem arquivo ficaram de fora (salve-os antes).` : '.'), semArq ? 7000 : 4500);
    } catch (e) { status(''); aviso('Erro ao guardar a sessão: ' + e.message, 6000); }
  }
  /** abre a sessão: os arquivos dela entram (em segundo plano, o texto só é lido na primeira vez que a guia aparece) e o que estava aberto antes e não faz parte dela é fechado (com o salvamento de sempre) */
  async function abrirSessaoArq(cam) {
    fechaTudo(true);
    let s; try { s = await api('/api/sessao?caminho=' + encodeURIComponent(cam)); } catch (e) { aviso('Não consegui ler a sessão: ' + e.message, 6000); return; }
    const velhos = docs.slice(), lista = (s.docs || []).filter(Boolean), faltam = new Set((s.faltando || []).map(normCam));
    if (velhos.some((d, i) => d.sujo && !d.caminho && !(i === atual ? S.caminho : d.caminho)) && !confirm('Há um documento novo ainda sem arquivo. Abrir a sessão fecha o que está aberto agora; continuar?')) return;
    status('abrindo a sessão…');
    for (const c of lista) if (!faltam.has(normCam(c))) await abrirCaminho(c, false, true);
    const alvo = lista.find(c => normCam(c) === normCam(s.ativo) && !faltam.has(normCam(c))) || lista.find(c => !faltam.has(normCam(c)));
    const idx = alvo ? docs.findIndex((d, i) => normCam(i === atual ? S.caminho : d.caminho) === normCam(alvo)) : -1;
    if (idx >= 0) { await trocarPara(idx); const manter = new Set(lista.map(normCam)); for (const v of velhos) { const k = docs.indexOf(v); if (k >= 0 && !manter.has(normCam(v.caminho))) await fechaDoc(k); } }
    for (const x of pdfExt.slice()) if (!(s.pdfs || []).some(c => normCam(c) === normCam(x.caminho))) fechaPdfExt(x.caminho);
    const pdfs = (s.pdfs || []).filter(c => !faltam.has(normCam(c)));
    if (pdfs.length) { await abrePdfs(pdfs); if (s.pdfAtivo && s.pdfAtivo !== 'doc' && pdfExt.some(x => x.caminho === s.pdfAtivo)) await ativaPdf(s.pdfAtivo); else if (s.pdfAtivo === 'doc') await ativaPdf('doc'); }
    if (s.pastaRaiz && window.WTeX.pastas) window.WTeX.pastas.defineRaiz(s.pastaRaiz);
    status(''); lembraSessao(cam);
    aviso(`Sessão aberta: ${docs.length} documento(s)` + (faltam.size ? `. Não encontrei ${faltam.size} arquivo(s): ${[...faltam].slice(0, 3).map(c => c.split('\\').pop()).join(', ')}${faltam.size > 3 ? '…' : ''}` : '.'), faltam.size ? 8000 : 4000);
  }
  async function abrirSessao() {
    status('escolha a sessão…');
    try {
      const r = await post('/api/dialogo', { salvar: false, pasta: ls.get('sessaoPasta', '') || (S.caminho ? S.caminho.replace(/[\\/][^\\/]*$/, '') : ''), tipo: 'wtexsessao' }); status('');
      if (r.caminho) { ls.set('sessaoPasta', r.caminho.replace(/[\\/][^\\/]*$/, '')); await abrirSessaoArq(r.caminho); }
    } catch (e) { status(''); aviso('Erro: ' + e.message); }
  }
  /** "Novo documento": abre a janela de modelos (do totalmente em branco a artigo, relatório, livro, prova, slides, carta, tese…) */
  function novoDocumento() {
    fechaTudo(true);
    if (!window.TexNovo) { novaGuia(MODELO, { caminho: '', sujo: true }); S.sujo = true; atualizaTitulo(); return; }
    window.TexNovo.abrir((texto, modelo) => {
      novaGuia(texto, { caminho: '', sujo: true }); S.sujo = true; atualizaTitulo();
      aviso(`Documento novo (${modelo.nome}). Use Salvar para escolher o local.`);
      if (!texto.trim()) { Dock.abrir('tex'); setTimeout(() => { const ta = $('#cod'); if (ta) ta.focus(); }, 80); }          // arquivo vazio: já cai no código para digitar
    });
  }
  async function salvar(forcar) {
    fechaTudo(true);
    if (!S.caminho) return salvarComo();
    try {
      const texto = textoCompleto();
      const r = await post('/api/salvar', { caminho: S.caminho, texto, enc: S.enc, bom: S.bom, mtime: S.mtime, forcar: !!forcar });
      S.mtime = r.mtime; S.base = texto; S.sujo = false; S.autoPausado = false; clearTimeout(S.rascTimer); atualizaTitulo(); status('salvo às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
    } catch (e) {
      if (e.status === 409) { if (confirm(e.message + ' Sobrescrever mesmo assim? (uma cópia do arquivo atual vai para os backups)')) return salvar(true); }
      else aviso('Erro ao salvar: ' + e.message, 5000);
    }
  }
  async function salvarComo() {
    fechaTudo(true); status('escolha o local…');
    try {
      const pasta = S.caminho ? S.caminho.replace(/[\\/][^\\/]*$/, '') : '';
      const nome = S.caminho ? S.caminho.split(/[\\/]/).pop() : 'documento.tex';
      const r = await post('/api/dialogo', { salvar: true, pasta, nome }); status('');
      if (!r.caminho) return;
      const antigo = S.caminho; S.caminho = r.caminho; S.mtime = 0;
      await salvar(true); void antigo;
      novoCtx(); construirPapel();                      // agora as imagens (\includegraphics) podem ser achadas ao lado do arquivo
      guardaDoc(); atualizaTitulo(); persisteAbertos(); carregaPdfExistente();
    } catch (e) { status(''); aviso('Erro: ' + e.message); }
  }

  /** salva o que aparece no Visual como um HTML único (fontes e estilo embutidos), sempre no tema claro */
  async function exportarHtml() {
    fechaTudo(true); status('escolha onde salvar o HTML…');
    try {
      const nome = S.caminho ? S.caminho.split(/[\\/]/).pop().replace(/\.tex$/i, '') : 'documento';
      const pasta = S.caminho ? S.caminho.replace(/[\\/][^\\/]*$/, '') : '';
      const d = await post('/api/dialogo', { salvar: true, pasta, nome: nome + '.html', tipo: 'html' }); status('');
      if (!d.caminho) return;
      status('exportando…');
      const ctx = R.novoCtx(S.doc, { mostrarComentarios: false, mostrarRotulos: false, caminho: S.caminho });
      const corpo = S.doc.blocos.map((b, i) => {
        ctx.fn = S.fnBase[i] || 0; let h;
        try { h = R.renderBloco(b, ctx); } catch (e) { h = `<pre>${esc(b.src)}</pre>`; }
        return `<section class="bl k-${b.kind}"${b.kind === 'enunciado' ? ` style="--cor:${corEnv(b.env)}"` : ''}>${h}</section>`;
      }).join('\n');
      const titulo = R.semTags(R.inline(S.doc.cfg.titulo || '', ctx)).trim() || nome;
      const r = await post('/api/exportar-html', { destino: d.caminho, titulo, corpo, colorir: !!opc.colorir });
      status(''); aviso(`HTML salvo (${Math.round(r.bytes / 1024)} KB): ${r.caminho}`, 6000);
    } catch (e) { status(''); aviso('Erro ao exportar: ' + e.message, 5000); }
  }

  /* ------------------------------------------------------------ arrastar imagens para o Visual */
  // O navegador não informa o caminho do arquivo solto: a imagem é copiada para <pasta do .tex>\figuras\ e o código usa esse caminho relativo.
  const temArquivos = ev => !!(ev.dataTransfer && [...(ev.dataTransfer.types || [])].includes('Files'));
  window.addEventListener('dragover', ev => { if (temArquivos(ev)) ev.preventDefault(); });          // sem isto o navegador abriria a imagem no lugar do programa
  const ehTex = f => /\.tex$/i.test(f.name), ehPdf = f => /\.pdf$/i.test(f.name);
  /** o navegador não dá o caminho de um arquivo solto: o servidor procura o original (mesmo nome, tamanho e data) para abrir/editar o arquivo de verdade */
  async function localizaSoltos(arquivos) {
    const pastas = [...new Set([...docs.map((d, i) => (i === atual ? S.caminho : d.caminho)), ...pdfExt.map(x => x.caminho)].filter(Boolean).map(c => c.replace(/[\\/][^\\/]*$/, '')))];
    try { const r = await post('/api/localizar', { arquivos: arquivos.map(f => ({ nome: f.name, tamanho: f.size, mtime: f.lastModified })), pastas }); return r.caminhos || []; } catch (e) { return []; }
  }
  /** arquivos soltos: .tex abre numa nova guia; PDF abre numa sub-guia da guia PDF (aceitaTex/aceitaPdf = o que a área onde soltou entende) */
  async function abreSolto(arquivos, { tex = true, pdf = true } = {}) {
    const lt = tex ? arquivos.filter(ehTex) : [], lp = pdf ? arquivos.filter(ehPdf) : [];
    if (!lt.length && !lp.length) return false;
    status('abrindo…');
    const achados = await localizaSoltos([...lt, ...lp]);
    for (const [k, f] of lt.entries()) {
      const c = achados[k];
      if (c) { await abrirCaminho(c); continue; }
      const texto = await f.text();
      novaGuia(texto.replace(/^\uFEFF/, ''), { caminho: '', sujo: true }); S.sujo = true; atualizaTitulo();
      aviso(`Não achei o arquivo original de “${f.name}” no disco: abri uma cópia sem local. Use Salvar como para escolher onde gravar.`, 8000);
    }
    const caminhos = [];
    for (const [k, f] of lp.entries()) {
      let c = achados[lt.length + k];
      if (!c) { try { const r = await api('/api/pdf/enviar?nome=' + encodeURIComponent(f.name), { method: 'POST', body: f }); c = r.caminho; } catch (e) { aviso('Não foi possível abrir ' + f.name + ': ' + e.message, 5000); } }
      if (c) caminhos.push(c);
    }
    if (caminhos.length) await abrePdfs(caminhos);
    status(''); return true;
  }
  window.addEventListener('drop', ev => {
    if (!temArquivos(ev)) return; ev.preventDefault();
    if (ev.tratado) return;
    abreSolto([...ev.dataTransfer.files]);          // solto fora das áreas específicas: .tex e PDF abrem como guias
  });
  // imagem que não carrega (arquivo apagado/movido) vira um marcador
  document.addEventListener('error', ev => {
    const t = ev.target; if (!t || !t.classList || !t.classList.contains('figimg')) return;
    const d = document.createElement('div'); d.className = 'img'; d.textContent = '🖼 ' + t.alt + ' (arquivo não encontrado)'; t.replaceWith(d);
  }, true);

  /** posição de inserção (índice do bloco depois do qual entra o campo) a partir do ponto onde a imagem foi solta */
  function posicaoDoDrop(ev) {
    const blocos = [...$('#papel').querySelectorAll('.bl[data-i]')].filter(el => el.dataset.i !== '-1' && !el.classList.contains('editando'));
    if (!blocos.length) return S.doc.blocos.length - 1;
    let apos = +blocos[blocos.length - 1].dataset.i;
    for (const el of blocos) {
      const r = el.getBoundingClientRect();
      if (ev.clientY < r.bottom) { apos = ev.clientY < r.top + r.height / 2 ? +el.dataset.i - 1 : +el.dataset.i; break; }
    }
    // não separa um enunciado da sua demonstração: entra depois da prova
    const dc = S.doc.blocos; if (apos >= 0 && dc[apos] && dc[apos].kind === 'enunciado' && dc[apos + 1] && dc[apos + 1].kind === 'prova') apos++;
    return apos;
  }
  let alvoImg = null;
  function mostraAlvoImg(ev) {
    if (!alvoImg) { alvoImg = document.createElement('div'); alvoImg.className = 'drop-img'; document.body.appendChild(alvoImg); }
    const apos = posicaoDoDrop(ev), blocos = [...$('#papel').querySelectorAll('.bl[data-i]')].filter(el => el.dataset.i !== '-1');
    const ref = apos < 0 ? blocos[0] : blocos.find(el => +el.dataset.i === apos);
    const pr = $('#papel').getBoundingClientRect();
    const y = !ref ? pr.top + 10 : (apos < 0 ? ref.getBoundingClientRect().top : ref.getBoundingClientRect().bottom);
    Object.assign(alvoImg.style, { display: 'block', left: pr.left + 'px', width: pr.width + 'px', top: (y - 2) + 'px' });
  }
  const escondeAlvoImg = () => { if (alvoImg) alvoImg.style.display = 'none'; };
  const centroEl = $('#centro');
  centroEl.addEventListener('dragover', ev => { if (!temArquivos(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; mostraAlvoImg(ev); });
  const painelPdf = $('#p-pdf');                    // solto na guia PDF: abre o(s) PDF(s) numa sub-guia (e .tex numa guia de documento)
  painelPdf.addEventListener('dragover', ev => { if (!temArquivos(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; painelPdf.classList.add('solta'); });
  painelPdf.addEventListener('dragleave', ev => { if (!painelPdf.contains(ev.relatedTarget)) painelPdf.classList.remove('solta'); });
  painelPdf.addEventListener('drop', ev => {
    if (!temArquivos(ev)) return; ev.preventDefault(); ev.tratado = true; painelPdf.classList.remove('solta');
    if (!abreSolto([...ev.dataTransfer.files])) aviso('Solte arquivos PDF (ou .tex) aqui.', 3500);
  });
  centroEl.addEventListener('dragleave', ev => { if (!centroEl.contains(ev.relatedTarget)) escondeAlvoImg(); });
  centroEl.addEventListener('drop', ev => {
    if (!temArquivos(ev)) return; ev.preventDefault(); ev.tratado = true;
    const todos = [...ev.dataTransfer.files], resto = todos.filter(f => !ehTex(f));
    escondeAlvoImg(); if (todos.some(ehTex)) abreSolto(todos.filter(ehTex), { pdf: false });          // .tex solto no Visual = nova guia
    if (resto.length) soltarImagens(resto, posicaoDoDrop(ev));
  });

  /** gif/svg/webp/bmp não entram no pdflatex: converte para PNG pelo navegador */
  async function paraPng(arquivo) {
    const url = URL.createObjectURL(arquivo);
    try {
      const img = await new Promise((ok, erro) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => erro(new Error('não consegui ler ' + arquivo.name)); i.src = url; });
      const c = document.createElement('canvas'); c.width = img.naturalWidth || 800; c.height = img.naturalHeight || 600;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      return await new Promise(ok => c.toBlob(ok, 'image/png'));
    } finally { URL.revokeObjectURL(url); }
  }
  /** põe \usepackage{…} no preâmbulo se ainda não houver (sem reconstruir o papel: pode haver um campo em edição) */
  function garantePacotes(nomes) {
    if (!S.doc || S.doc.fragmento) return false;
    const sem = P.semComentarios(S.doc.pre), falta = nomes.filter(n => !n.startsWith('tikzlib:') && !new RegExp('\\\\usepackage(?:\\[[^\\]]*\\])?\\{[^}]*\\b' + n + '\\b[^}]*\\}').test(sem));
    const libs = nomes.filter(n => n.startsWith('tikzlib:') && !new RegExp('\\\\usetikzlibrary\\{[^}]*\\b' + n.slice(8).replace(/\./g, '\\.') + '\\b[^}]*\\}').test(sem));
    if (!falta.length && !libs.length) return false;
    const linhas = S.doc.pre.split('\n'); let pos = -1;
    linhas.forEach((l, k) => { if (/^\s*\\usepackage/.test(l)) pos = k; });
    if (pos < 0) linhas.forEach((l, k) => { if (/^\s*\\documentclass/.test(l)) pos = k; });
    if (pos < 0) return false;
    linhas.splice(pos + 1, 0, ...falta.map(n => '\\usepackage{' + n + '}'), ...libs.map(n => '\\usetikzlibrary{' + n.slice(8) + '}')); S.doc.pre = linhas.join('\n'); mudou(); return true;
  }
  /** \usepackage{graphicx} é necessário para \includegraphics: entra no preâmbulo se ainda não estiver */
  function garanteGraphicx() {
    if (S.doc.fragmento || /\\usepackage(?:\[[^\]]*\])?\{[^}]*\bgraphicx\b[^}]*\}/.test(P.semComentarios(S.doc.pre))) return false;
    const linhas = S.doc.pre.split('\n'); let pos = -1;
    linhas.forEach((l, k) => { if (/^\s*\\usepackage/.test(l)) pos = k; });
    if (pos < 0) linhas.forEach((l, k) => { if (/^\s*\\documentclass/.test(l)) pos = k; });
    if (pos < 0) return false;
    return transacao(() => { linhas.splice(pos + 1, 0, '\\usepackage{graphicx}'); S.doc.pre = linhas.join('\n'); S.doc = P.parse(textoCompleto()); return true; });
  }
  async function soltarImagens(arquivos, apos) {
    fechaTudo(true);
    if (!S.caminho) { aviso('Salve o documento antes (☰ › Salvar como): as imagens são copiadas para a pasta “figuras”, ao lado do arquivo .tex.', 7000); return; }
    const imgs = arquivos.filter(f => /\.(png|jpe?g|pdf|gif|svg|webp|bmp)$/i.test(f.name) || /^image\//.test(f.type));
    if (!imgs.length) { aviso('Solte arquivos de imagem (png, jpg, pdf, gif, svg, webp ou bmp).'); return; }
    status('copiando imagem…');
    const rel = [];
    try {
      for (const f of imgs) {
        let blob = f, nome = f.name;
        if (!/\.(png|jpe?g|pdf)$/i.test(nome)) { blob = await paraPng(f); nome = nome.replace(/\.[^.]+$/, '') + '.png'; }
        const r = await fetch(`/api/imagem?caminho=${encodeURIComponent(S.caminho)}&nome=${encodeURIComponent(nome)}`, { method: 'POST', body: blob });
        const j = await r.json(); if (!r.ok) throw new Error(j.erro || r.statusText);
        rel.push(j.relativo);
      }
    } catch (e) { status(''); aviso('Erro ao copiar a imagem: ' + e.message, 6000); return; }
    status('');
    const pacote = garanteGraphicx();
    const n0 = parseInt((rotuloNovo('fig').split(':')[1]), 10);
    const figuras = rel.map((r, k) => `\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.7\\linewidth]{${r}}\n  \\caption{${k === 0 ? '⟦Legenda da figura.⟧' : 'Legenda da figura.'}}\n  \\label{fig:${n0 + k}}\n\\end{figure}`);
    aviso(`${rel.length > 1 ? rel.length + ' imagens copiadas' : 'Imagem copiada'} para ${rel.join(', ')}${pacote ? ' · \\usepackage{graphicx} adicionado ao preâmbulo' : ''}`, 6000);
    if (rel.length === 1) { const { texto, sel } = preencher(figuras[0]); novoCampo(apos, texto, sel); }          // uma imagem: abre a edição com a legenda selecionada
    else aplicaEdicao(apos, figuras.map(f => preencher(f).texto).join('\n\n'), true);          // várias: entram todas de uma vez
  }

  /* ------------------------------------------------------------ guia TeX */
  function atualizaCod() {
    if (!S.doc || !Dock.visivel('tex')) return;
    const ta = $('#cod'); if (ta._cmFoco || document.activeElement === ta) return;
    const nv = textoCompleto(); if (ta.value.replace(/\r\n/g, '\n') !== nv.replace(/\r\n/g, '\n')) ta.value = nv;
    $('#cod-info').textContent = ta.value.split('\n').length + ' linhas';
    if (Hooks.aoCod) Hooks.aoCod();
  }
  $('#cod-recarregar').onclick = () => { $('#cod').value = textoCompleto(); };
  $('#cod-aplicar').onclick = () => {
    let t = $('#cod').value; if (S.doc.eol === '\r\n') t = t.replace(/\r?\n/g, '\r\n');          // o campo de texto só tem \n: mantém o fim de linha do arquivo
    if (t === textoCompleto()) return; fechaTudo(true);
    transacao(() => { S.doc = P.parse(t); return true; }); aviso('Código aplicado ao documento.');
  };

  /* ------------------------------------------------------------ guia PDF (todas as páginas em rolagem contínua) */
  let pdfV = 0, pdfObs = null, pdfRazao = '', pdfTotal = 0;
  let pdfFit = 'largura';          // 'largura' | 'pagina' | null (zoom manual): o PDF abre sempre ajustado
  /* páginas do PDF: pedidas só quando ficam perto da tela, as mais próximas primeiro, no máximo 2 por vez (como o servidor); ao descer rápido, as que ficaram para trás não são pedidas */
  let rolouEm = 0, pdfAdianta = null;
  const PDF_TUDO_ATE = 150, PDF_ADIANTE = 60;          // até 150 páginas, o PDF inteiro fica carregado
  $('#pdfwrap').addEventListener('scroll', () => { rolouEm = Date.now(); }, { passive: true });
  const pdfFonte = () => (pdfAtivo === 'doc' ? { q: 'caminho=' + encodeURIComponent(S.caminho), v: pdfV } : { q: 'arq=' + encodeURIComponent(pdfAtivo), v: (pdfExt.find(e => e.caminho === pdfAtivo) || {}).v || 0 });          // para a busca no PDF          // imagens grandes da lupa a preparar em segundo plano
  /** guias de PDF dentro da guia PDF: 'doc' = o PDF do documento aberto; os outros são PDFs avulsos (qualquer arquivo, vários) */
  let pdfAtivo = 'doc', pdfDocInfo = 'PDF: ainda não compilado', pdfErroDoc = false;
  const pdfExt = [];          // { caminho, nome, paginas, v, rolagem }
  /** resolução da imagem da página pela largura em que ela aparece na tela (pixels do aparelho): nítida em qualquer zoom, sem gastar memória à toa.
      Degraus fixos (o servidor guarda cada um em cache); acima de 200 dpi vai JPEG de alta qualidade (PNG ficaria com vários MB por página). */
  const DEGRAUS_DPI = [130, 160, 200, 260, 330, 400];          // 130 é o que o servidor já deixa pronto em segundo plano
  /** manda para o servidor o tema e, no tema personalizado, as cores que a abertura de carregamento usa */
  function enviaTemaAbertura(tema) {
    let cores = null;
    if (opc.tema === 'custom') {          // o canvas devolve qualquer cor do CSS como #rrggbb
      const cx = document.createElement('canvas').getContext('2d'), estilo = getComputedStyle(document.documentElement);
      const hex = v => { cx.fillStyle = '#000000'; cx.fillStyle = estilo.getPropertyValue(v).trim(); return cx.fillStyle; };
      cores = { fundo: hex('--bg'), tinta: hex('--ink'), trilho: hex('--line'), destaque: hex('--accent') };
    }
    const chaveTema = tema + JSON.stringify(cores); if (window.__temaEnviado === chaveTema) return; window.__temaEnviado = chaveTema;
    fetch('/api/tema', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tema: opc.tema === 'custom' ? tema : opc.tema, cores }) }).catch(() => {});
  }
  const dpiParaLargura = px => { const precisa = px * (window.devicePixelRatio || 1) / 8.27; return DEGRAUS_DPI.find(d => d >= precisa) || DEGRAUS_DPI[DEGRAUS_DPI.length - 1]; };          // 8,27 pol = A4 (Letter dá ~3% a mais, imperceptível)
  const fmtDoDpi = d => d > 200 ? 'jpg' : 'png';
  /** guia PDF: a imagem é pedida com a largura EXATA em pontos da tela e mostrada 1 para 1. Antes, com degraus de resolução, o navegador reduzia a imagem
      para caber e as letras ficavam amolecidas. PNG (sem perda). Acima de LARGURA_MAX o zoom volta a ampliar a imagem. */
  const LARGURA_MAX = 4200;
  const pxDaPagina = pg => Math.max(200, Math.min(LARGURA_MAX, Math.round(pg.getBoundingClientRect().width * (window.devicePixelRatio || 1))));
  const pdfUrlExata = (n, px) => pdfUrl(n, 0, 'png').replace('&dpi=0', '&w=' + px);
  /** põe a imagem já carregada na página com exatamente px pontos de largura */
  const ajustaImg = (im, px) => { im.dataset.px = px; im.style.width = (px < LARGURA_MAX ? px / (window.devicePixelRatio || 1) + 'px' : '100%'); };
  const pdfDpiAtual = () => dpiParaLargura($('#pdf-paginas').getBoundingClientRect().width || 600);
  const pdfUrl = (n, dpi, fmt = 'png') => {
    if (pdfAtivo === 'doc') return `/api/pdf/pagina/${n}.${fmt}?caminho=${encodeURIComponent(S.caminho)}&dpi=${dpi}&v=${pdfV}`;
    const x = pdfExt.find(e => e.caminho === pdfAtivo);
    return `/api/pdf/pagina/${n}.${fmt}?arq=${encodeURIComponent(pdfAtivo)}&dpi=${dpi}&v=${x ? x.v : 0}`;
  };
  const quandoTxt = ms => new Date(ms).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  /** a informação do PDF (páginas, data da compilação) aparece ao passar o mouse sobre o nome da guia PDF */
  const pdfInfo = texto => { pdfDocInfo = texto; if (pdfAtivo === 'doc') Dock.dica('pdf', texto); };
  function fechaPdf() {
    if (pdfAtivo !== 'doc') { S.pdf = null; pdfDocInfo = 'PDF: ainda não compilado'; pdfErroDoc = false; return; }          // vendo um PDF avulso: trocar de arquivo não tira ele da tela
    pdfTotal = 0; $('#pg-n').textContent = ''; S.pdf = null; $('#pdf-ver').hidden = true; $('#pdfwrap').hidden = true; $('#pdf-dica').hidden = false; $('#pdf-erro').hidden = true;
    pdfInfo('PDF: ainda não compilado'); $('#pdf-paginas').innerHTML = '';
  }

  /* ---- pacotes LaTeX que faltam: descobertos pelo servidor na hora de compilar (do log e do \usepackage do documento aberto); aqui pergunta, instala e compila de novo */
  function dialogoPacotes(r) {
    return new Promise(res => {
      const dist = r.distribuicao === 'texlive' ? 'TeX Live' : 'MiKTeX';
      const f = document.createElement('div'); f.className = 'dlg-fundo';
      f.innerHTML = `<div class="dlg-pacotes" role="dialog" aria-modal="true"><h3>Faltam pacotes LaTeX</h3>
        <p>Para compilar, este documento precisa de pacotes que ainda não estão instalados neste computador:</p>
        <ul>${r.faltando.map(x => `<li><b>${esc(x.pacote)}</b> <span class="muted small">(${esc(x.arquivo)})</span></li>`).join('')}</ul>
        <p class="small muted">Posso instalá-los agora pelo ${dist} — eles são baixados do repositório oficial (precisa de internet e pode levar alguns instantes) — e compilar em seguida.</p>
        <label class="ck"><input type="checkbox" id="dp-sempre"> Instalar sozinho nas próximas vezes (sem perguntar)</label>
        <div class="dlg-bt"><button type="button" class="btn" data-a="nao">Agora não</button><button type="button" class="btn primary" data-a="sim">Instalar e compilar</button></div></div>`;
      const fecha = (sim) => { const sempre = f.querySelector('#dp-sempre').checked; f.remove(); document.removeEventListener('keydown', tecla, true); res({ instalar: sim, sempre }); };
      const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(false); } };
      f.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (b) fecha(b.dataset.a === 'sim'); else if (ev.target === f) fecha(false); });
      document.addEventListener('keydown', tecla, true); document.body.appendChild(f); f.querySelector('[data-a="sim"]').focus();
    });
  }
  function dialogoSemTex() {
    const f = document.createElement('div'); f.className = 'dlg-fundo';
    f.innerHTML = `<div class="dlg-pacotes" role="dialog" aria-modal="true"><h3>O LaTeX não está instalado</h3>
      <p>Não encontrei o LaTeX (pdflatex) neste computador, então não dá para gerar o PDF. Instale o <b>MiKTeX</b> (ou o TeX Live) e compile de novo.</p>
      <div class="dlg-bt"><button type="button" class="btn" data-a="fechar">Fechar</button><button type="button" class="btn primary" data-a="baixar">Abrir a página de download do MiKTeX</button></div></div>`;
    f.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (b && b.dataset.a === 'baixar') post('/api/abrir-url', { url: 'https://miktex.org/download' }).catch(() => {}); if (b || ev.target === f) f.remove(); });
    document.body.appendChild(f);
  }
  /** devolve true se instalou (e vale compilar de novo) */
  async function tratarPacotesFaltando(r) {
    const nomes = r.faltando.map(x => x.pacote).join(', '), modo = opc.pacotes || 'perguntar';
    const msg = `Faltam pacotes LaTeX: ${nomes}.`;
    if (!r.pode_instalar || modo === 'nunca') { $('#pdf-erro').hidden = false; $('#pdf-erro').textContent = msg + (r.pode_instalar ? ' (A instalação automática está desligada no menu ☰.)' : ' Instale-os pelo gerenciador de pacotes do seu TeX (MiKTeX Console ou tlmgr).') + '\n\n' + (r.erro || ''); return false; }
    if (modo !== 'sempre') {
      const d = await dialogoPacotes(r);
      if (!d.instalar) { $('#pdf-erro').hidden = false; $('#pdf-erro').textContent = msg + ' Compile de novo para instalar.\n\n' + (r.erro || ''); return false; }
      if (d.sempre) { opc.pacotes = 'sempre'; salvaOpc(); }
    }
    statusOcupado('Instalando pacotes…'); pdfInfo('PDF: instalando pacotes LaTeX (' + nomes + ')…'); $('#bt-compilar').disabled = true; $('#pdf-erro').hidden = true;
    try {
      const inst = await post('/api/instalar-pacotes', { pacotes: r.faltando.map(x => x.pacote) });
      if (!inst.ok) { $('#pdf-erro').hidden = false; $('#pdf-erro').textContent = 'Não consegui instalar ' + nomes + '.\n\n' + (inst.saida || ''); pdfInfo('PDF: falha ao instalar pacotes'); statusFim('Falha ao instalar pacotes'); return false; }
      aviso('Instalado: ' + nomes + '. Compilando…', 4000); return true;
    } catch (e) { aviso('Erro ao instalar: ' + e.message, 6000); statusFim(''); return false; }
    finally { $('#bt-compilar').disabled = false; }
  }
  async function compilar(tentativa = 0) {
    if (/\.(sty|cls|bib|bst|bbl|dtx|ins|def|cfg|tikz|aux|log|toc|lof|lot|out|blg|nav|snm|vrb|idx|ind|fls|fdb_latexmk|txt|md|markdown|csv|tsv|json)$/i.test(S.caminho || '') && !/^\s*%\s*!TEX\s+root\s*=/im.test(textoCompleto().slice(0, 2000))) {
      aviso('Este arquivo não é um documento LaTeX, por isso não é compilado. Abra o .tex principal e compile por ele.', 5000); return;
    }
    const ondeEstou = () => { try { return Hooks.posicaoParaPdf ? Hooks.posicaoParaPdf() : null; } catch (e) { return null; } };
    const antes = ondeEstou();          // com o campo ainda aberto: é onde a pessoa está mexendo
    fechaTudo(true); const lugar = antes || ondeEstou(), rolagemPdf = $('#pdfwrap').scrollTop;
    Dock.abrir('pdf'); if (pdfAtivo !== 'doc') await ativaPdf('doc');
    const cam = S.caminho;                              // se você trocar de arquivo durante a compilação, o resultado não vai para a tela errada
    let falha = null;          // resultado de uma compilação que falhou por falta de pacote (tratado depois do bloco abaixo)
    $('#bt-compilar').disabled = true; pdfInfo('PDF: compilando o documento inteiro…'); statusOcupado('Compilando…', true); if (document.documentElement.classList.contains('sem-topo')) aviso('Compilando…', 1800); $('#pdf-erro').hidden = true;
    try {
      const r = await post('/api/compilar', { caminho: S.caminho, texto: textoCompleto() });
      if (S.caminho !== cam) { statusFim(r.ok ? 'PDF pronto (' + cam.split(/[\\/]/).pop() + ')' : ''); return; }
      if (!r.ok) { $('#pdf-erro').hidden = false; $('#pdf-erro').textContent = r.erro || 'Falha na compilação.'; pdfInfo('PDF: erro na compilação'); statusFim('Erro na compilação'); if (Hooks.errosCompilacao) Hooks.errosCompilacao(r.erro, r.log, false, r.avisos); if (r.sem_tex) dialogoSemTex(); else if (r.faltando && r.faltando.length) falha = r; }
      else {
        pdfV = Date.now(); S.pdf = { paginas: r.paginas };
        pdfInfo(`PDF: ${r.paginas} página${r.paginas > 1 ? 's' : ''} · última compilação em ${quandoTxt(pdfV)}`);
        if (pdfAtivo === 'doc') {
          $('#pdf-ver').hidden = false; $('#pdfwrap').hidden = false; $('#pdf-dica').hidden = true; montaPaginas(r.paginas);          // (montar volta ao alto)
          if (lugar && !lugar.noInicio && Hooks.mostrarNoPdf) Hooks.mostrarNoPdf(lugar, { calado: true });
          else if (!lugar) $('#pdfwrap').scrollTop = rolagemPdf;          // só o PDF à vista: fica na mesma altura
        }
        statusFim('PDF pronto'); if (r.com_erros || (r.avisos && r.avisos.length)) { if (Hooks.errosCompilacao) Hooks.errosCompilacao(r.com_erros || '', r.log, true, r.avisos); } else if (Hooks.limpaErrosCompilacao) Hooks.limpaErrosCompilacao();
        if (r.ao_lado_falhou) aviso('Não consegui gravar ao lado do .tex: ' + r.ao_lado_falhou.join(', ') + ' (está aberto em outro programa?)', 7000);
      }          // (sem return aqui: depois do finally o programa ainda precisa tratar os pacotes que faltam)
    } catch (e) { pdfInfo('PDF: erro'); aviso('Erro ao compilar: ' + e.message, 5000); statusFim('Erro na compilação'); }
    finally { $('#bt-compilar').disabled = false; if (ocupado) statusFim(''); }
    if (falha && tentativa < 6 && S.caminho === cam && await tratarPacotesFaltando(falha)) return compilar(tentativa + 1);          // instalou: compila de novo (pode faltar mais um, de dentro de outro pacote)
  }
  /** ao abrir um arquivo, mostra o PDF dele se já existir (da última compilação ou ao lado do .tex) */
  async function carregaPdfExistente() {
    try {
      const r = await api('/api/pdf/info?caminho=' + encodeURIComponent(S.caminho));
      if (!r.existe) return;
      pdfV = Math.round(r.mtime * 1000); S.pdf = { paginas: r.paginas };
      pdfInfo(`PDF: ${r.paginas} página${r.paginas > 1 ? 's' : ''} · ${r.origem === 'pasta' ? 'arquivo da pasta' : 'última compilação'} em ${quandoTxt(pdfV)}`);
      if (pdfAtivo !== 'doc') return;          // está vendo outro PDF: o do documento aparece ao voltar para a guia "Documento"
      $('#pdf-ver').hidden = false; $('#pdfwrap').hidden = false; $('#pdf-dica').hidden = true; $('#pdf-erro').hidden = true;
      pdfRazao = ''; ajustaAoAbrir(); montaPaginas(r.paginas);
    } catch (e) { /* sem PDF: a guia mostra a dica */ }
  }
  function montaPaginas(n) {
    const box = $('#pdf-paginas'); box.innerHTML = ''; if (pdfObs) pdfObs.disconnect(); pdfTotal = n;
    const pend = new Set(); let emCarga = 0, tBomba = 0;
    const wrap = $('#pdfwrap'), margem = 1500;
    /* pede a imagem de uma página. Se o pedido falhar ou ficar sem resposta, tenta de novo sozinho: antes a página ficava em branco até o botão ↻, e dois
       pedidos presos ocupavam as duas vagas e paravam as outras páginas também */
    let urgentes = 0;          // pedidos em curso de páginas que estão à vista
    const ESPERAS = [12000, 30000, 60000, 60000];          // quanto esperar cada tentativa (página pesada ganha mais tempo na seguinte)
    const pedePagina = (d, im) => {
      emCarga++;
      const wv = wrap.getBoundingClientRect(), rv = d.getBoundingClientRect(), aVista = rv.bottom > wv.top && rv.top < wv.bottom; if (aVista) urgentes++;
      const tent = d._tent || 0; let acabou = false, relogio = 0;
      const solta = () => { if (aVista) urgentes--; acabou = true; clearTimeout(relogio); im.removeEventListener('load', chegou); im.removeEventListener('error', falhou); emCarga--; };
      const chegou = () => { if (acabou) return; solta(); d._tent = 0;
        if (d._rapida && typeof pedeNoTamanho === 'function') { d._rapida = false; const alvo = pxDaPagina(d); pedeNoTamanho({ d, im, alvo }); }          // já apareceu: pede a nítida na hora (troca sem piscar)
        bomba(); };
      const falhou = () => {
        if (acabou) return; solta();
        if (d.isConnected && tent < ESPERAS.length - 1) {
          d._tent = tent + 1; im.removeAttribute('src');
          setTimeout(() => { if (d.isConnected && !im.getAttribute('src')) { pend.add(d); bomba(); } }, 400 * (tent + 1));
        }
        bomba();
      };
      im.addEventListener('load', chegou); im.addEventListener('error', falhou);
      relogio = setTimeout(() => { if (!d.isConnected) { solta(); return; } if (im.complete && im.naturalWidth) chegou(); else falhou(); }, ESPERAS[tent]);
      const px = pxDaPagina(d); ajustaImg(im, px); im.decoding = 'async';
      d._rapida = aVista && !tent && px > 700 && px <= 1800;          // abaixo de 700 já sai rápido          // página que você está esperando: primeiro a versão rápida
      im.src = pdfUrlExata(+d.dataset.n, px) + (tent ? '&tent=' + tent : '') + (d._rapida ? '&r=1' : '');
    };
    const bomba = () => {
      clearTimeout(tBomba);
      if (Date.now() - rolouEm < 120) { tBomba = setTimeout(bomba, 120); return; }          // enquanto a rolagem corre, espera: só vale o que ficar à vista
      while (emCarga < 2 && pend.size) {
        const w = wrap.getBoundingClientRect(), cy = (w.top + w.bottom) / 2; let melhor = null, md = Infinity;
        for (const d of pend) {
          const r = d.getBoundingClientRect();
          if (r.bottom < w.top - margem || r.top > w.bottom + margem) { pend.delete(d); continue; }          // ficou para trás: sai da fila (volta sozinha se reaparecer)
          const dd = Math.abs((r.top + r.bottom) / 2 - cy); if (dd < md) { md = dd; melhor = d; }
        }
        if (!melhor) return;
        if (urgentes) { const r = melhor.getBoundingClientRect(); if (r.bottom <= w.top || r.top >= w.bottom) return; }          // as vizinhas (fora da tela) esperam a que você está vendo
        pend.delete(melhor);
        const im = melhor.querySelector('img'); if (!im || im.getAttribute('src')) continue;
        pedePagina(melhor, im);
      }
      if (!pend.size && !emCarga && typeof adianta === 'function') adianta();          // o que está à vista já chegou: busca o resto
    };
    pdfObs = new IntersectionObserver(es => { es.forEach(e => { if (e.isIntersecting) pend.add(e.target); else pend.delete(e.target); }); bomba(); }, { root: wrap, rootMargin: margem + 'px 0px' });
    /* sem nada urgente, vai buscando as outras páginas, uma por vez, das mais próximas para as mais distantes: rolar rápido já encontra tudo pronto.
       Documento muito grande: só as ADIANTE vizinhas de cada lado (memória) */
    let adiante = 0;
    function adianta() {
      clearTimeout(adiante);
      adiante = setTimeout(() => {
        if (!box.firstChild || !box.firstChild.isConnected || pdfTotal !== n || emCarga || pend.size || !wrap.clientHeight) return;
        if (Date.now() - rolouEm < 300 || lupa.style.display === 'block') { adianta(); return; }          // rolando ou usando a lupa: o desenhador fica livre
        // antes do resto do PDF: a imagem da lupa das páginas que estão na tela, para o clique responder na hora
        const wr = wrap.getBoundingClientRect();
        for (const d of box.children) {
          const r = d.getBoundingClientRect(); if (r.bottom <= wr.top || r.top >= wr.bottom) continue;
          const im = d.querySelector('img'); if (!im || !im.complete || !im.naturalWidth) continue;
          const u = urlLupa(im.getAttribute('src'), im.getBoundingClientRect().width); if (!u || d._lupa === u) continue;
          d._lupa = u; carregaHi(u, () => adianta()); return;
        }
        const meio = wrap.scrollTop + wrap.clientHeight / 2, ps = box.children;
        let aqui = 0, lo = 0, hi = ps.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (ps[m].offsetTop <= meio) { aqui = m; lo = m + 1; } else hi = m - 1; }
        const raio = ps.length <= PDF_TUDO_ATE ? ps.length : PDF_ADIANTE;          // depois, as outras páginas
        for (let k = 0; k <= raio; k++) for (const j of k ? [aqui + k, aqui - k] : [aqui]) {
          const d = ps[j]; if (!d) continue;
          const im = d.querySelector('img'); if (im && !im.getAttribute('src') && !d._tent) { pedePagina(d, im); return; }
        }
      }, 60);
    }
    pdfAdianta = adianta;
    for (let i = 1; i <= n; i++) {
      const d = document.createElement('div'); d.className = 'pdfpg'; d.dataset.n = i; d.style.aspectRatio = pdfRazao || '1 / 1.414';
      d.dataset.hi = pdfUrl(i, 260, 'jpg');          // reserva, se a página não tiver largura conhecida
      const im = document.createElement('img'); im.alt = 'Página ' + i; im.draggable = false;
      im.onload = () => { pdfRazao = im.naturalWidth + ' / ' + im.naturalHeight; d.style.aspectRatio = pdfRazao; if (pdfFit === 'pagina') aplicaAjuste(); };          // a imagem da lupa só é pedida quando o mouse pousa na página (antecipada, atrasava a própria página ao mudar o tamanho)          // com a página na tela, a imagem da lupa já vai sendo preparada
      d.appendChild(im); box.appendChild(d); pdfObs.observe(d);
    }
    $('#pdfwrap').scrollTop = 0; aplicaZoomPdf(); aplicaAjuste(); atualizaPaginaAtual();
    [1500, 4000, 9000].forEach(ms => setTimeout(() => {
      if (!box.firstChild || !box.firstChild.isConnected || !wrap.clientHeight) return;
      const w = wrap.getBoundingClientRect(); let falta = false;
      for (const d of box.children) { const r = d.getBoundingClientRect(), im = d.querySelector('img'); if (r.bottom > w.top && r.top < w.bottom && im && !im.getAttribute('src')) { pend.add(d); falta = true; } }
      if (falta) bomba();
    }, ms));
    if (Hooks.pdfMontou) Hooks.pdfMontou();
  }
  /** depois que o zoom/tamanho assenta: as páginas à vista ganham a resolução do novo tamanho (a imagem antiga fica até a nova chegar: sem piscar);
      as páginas longe da tela perdem a imagem (liberam memória) e voltam sozinhas quando se aproximam */
  let pdfAjusteT = 0, pdfRodada = 0;
  /** pede a página no tamanho novo; um pedido anterior ainda em curso para a mesma página é abandonado */
  function pedeNoTamanho({ d, im, alvo }) {
    return new Promise(ok => {
      const url = pdfUrlExata(+d.dataset.n, alvo), antes = im._pedido;
      if (antes && antes.url === url) { antes.depois.push(ok); return; }
      const novo = new Image(), pedido = { url, img: novo, depois: [ok] }; novo.decoding = 'async'; im._pedido = pedido;
      const fim = () => { if (im._pedido === pedido) im._pedido = null; pedido.depois.splice(0).forEach(f => f()); };
      novo.onload = () => { if (im.isConnected && pxDaPagina(d) === alvo) { im.src = url; ajustaImg(im, alvo); } fim(); }; novo.onerror = fim;
      if (antes) { antes.img.onload = antes.img.onerror = null; antes.img.src = ''; pedido.depois.push(...antes.depois.splice(0)); }
      novo.src = url;
    });
  }
  function pdfRefinaEDescarrega() {
    clearTimeout(pdfAjusteT);
    pdfAjusteT = setTimeout(() => {
      const w = $('#pdfwrap'), box = $('#pdf-paginas'); if (!w || !box.children.length || w.hidden) return;
      const wr = w.getBoundingClientRect(), LONGE = Math.max(4500, wr.height * 5), fila = [], rodada = ++pdfRodada;
      for (const d of box.children) {
        const r = d.getBoundingClientRect(), im = d.firstElementChild; if (!im || !im.getAttribute('src')) continue;
        const dist = r.bottom < wr.top ? wr.top - r.bottom : r.top > wr.bottom ? r.top - wr.bottom : 0;
        if (dist > LONGE && box.children.length > PDF_TUDO_ATE && dist > r.height * PDF_ADIANTE * 1.2) { im.removeAttribute('src'); delete im.dataset.px; im.style.width = ''; continue; }
        const atual = +im.dataset.px || 0, alvo = pxDaPagina(d);
        if (alvo !== atual) {
          im.style.width = '100%';          // enquanto a nova não chega, a antiga acompanha o tamanho
          if (dist <= 1500) fila.push({ d, im, alvo, dist });
        } else ajustaImg(im, alvo);
      }
      /* primeiro as páginas à vista; as vizinhas (fora da tela) só depois, para não disputarem o computador com o que você está vendo */
      fila.sort((a, b) => a.dist - b.dist);
      if (!fila.length && pdfAdianta) pdfAdianta();
      Promise.all(fila.filter(f => f.dist === 0).map(pedeNoTamanho)).then(() => { if (rodada === pdfRodada) fila.filter(f => f.dist > 0).forEach(pedeNoTamanho); });
    }, 150);
  }
  $('#pdfwrap').addEventListener('scroll', pdfRefinaEDescarrega, { passive: true });
  /* a largura das páginas muda ao arrastar a divisória, ocultar a lateral, mudar a janela ou o zoom. Sem isto, com zoom manual a imagem ficava com a largura
     antiga (cortada ou com faixa) até a pessoa rolar a tela. */
  let larguraPaginas = 0;
  if (window.ResizeObserver) new ResizeObserver(es => {
    const w = es[es.length - 1].contentRect.width; if (!w || Math.abs(w - larguraPaginas) < 0.5) return; larguraPaginas = w;
    const k = window.devicePixelRatio || 1;
    for (const d of $('#pdf-paginas').children) { const im = d.firstElementChild; if (im && im.dataset.px && im.style.width !== '100%' && Math.abs(+im.dataset.px / k - d.clientWidth) > 1) im.style.width = '100%'; }
    pdfRefinaEDescarrega();
  }).observe($('#pdf-paginas'));
  /** zoom da página por barra: 100% = largura da guia */
  function aplicaZoomPdf() { const z = +$('#pg-z').value; $('#pdf-paginas').style.width = z + '%'; $('#pg-zv').textContent = z + '%'; const e = $('#pdfzoom-pct'); if (e) e.textContent = z + '%'; if (typeof pdfRefinaEDescarrega === 'function') pdfRefinaEDescarrega(); }
  /** muda o zoom mantendo à vista o trecho sob o ponto (cx, cy da tela; padrão: centro da guia): a página não "pula" ao dar zoom */
  function zoomAncorado(fn, cx, cy) {
    const w = $('#pdfwrap'), r = w.getBoundingClientRect(), px = (cx == null ? r.left + r.width / 2 : cx) - r.left, py = (cy == null ? r.top + r.height / 2 : cy) - r.top;
    const fx = (w.scrollLeft + px) / Math.max(1, w.scrollWidth), fy = (w.scrollTop + py) / Math.max(1, w.scrollHeight);
    fn();
    w.scrollLeft = fx * w.scrollWidth - px; w.scrollTop = fy * w.scrollHeight - py;
  }
  function mudaPdfZoom(d, cx, cy) { const s = $('#pg-z'); pdfFit = null; marcaFit(); zoomAncorado(() => { s.value = Math.max(+s.min, Math.min(+s.max, +s.value + d * 10)); aplicaZoomPdf(); }, cx, cy); atualizaPaginaAtual(); }
  { const el = document.createElement('div'); el.className = 'vzoom'; el.id = 'pdfzoom';
    el.innerHTML = '<button type="button" data-z="-1" title="Diminuir o zoom (Ctrl + roda do mouse)">−</button><button type="button" id="pdfzoom-pct" data-z="0" title="Ajustar à largura">100%</button><button type="button" data-z="1" title="Aumentar o zoom (Ctrl + roda do mouse)">+</button>';
    el.addEventListener('click', ev => { const b = ev.target.closest('[data-z]'); if (!b) return; if (+b.dataset.z === 0) { pdfFit = 'largura'; marcaFit(); zoomAncorado(aplicaAjuste); atualizaPaginaAtual(); } else mudaPdfZoom(+b.dataset.z); });
    $('#pdf-visor1').appendChild(el);
    $('#pdfwrap').addEventListener('wheel', ev => { if (!ev.ctrlKey) return; ev.preventDefault(); mudaPdfZoom(ev.deltaY < 0 ? 1 : -1, ev.clientX, ev.clientY); }, { passive: false }); }
  $('#pg-z').value = 100; aplicaZoomPdf();
  $('#pg-z').oninput = () => { pdfFit = null; marcaFit(); zoomAncorado(aplicaZoomPdf); };          // mexer na barra = zoom manual
  function marcaFit() { document.querySelectorAll('.pg-fit').forEach(b => b.classList.toggle('on', b.dataset.fit === pdfFit)); }
  /** ajusta o zoom à largura da guia (100%) ou para caber a página inteira; refaz sozinho quando a guia muda de tamanho */
  function aplicaAjuste() {
    if (!pdfFit) return;
    const w = $('#pdfwrap'), cw = w.clientWidth - 20, ch = w.clientHeight - 20; if (cw < 50 || ch < 50) return;
    let z = 100;
    if (pdfFit === 'pagina') { const [pw, ph] = (pdfRazao || '1 / 1.414').split('/').map(Number); z = Math.max(+$('#pg-z').min, Math.min(100, ch / ((ph / pw) * cw) * 100)); }
    $('#pg-z').value = Math.round(z); aplicaZoomPdf();
  }
  function ajustaAoAbrir() { if (!pdfFit) pdfFit = 'largura'; marcaFit(); }
  $('#pdf-barra').addEventListener('click', ev => { const b = ev.target.closest('.pg-fit'); if (!b) return; pdfFit = b.dataset.fit; marcaFit(); aplicaAjuste(); atualizaPaginaAtual(); });
  { let lw = -1, lh = -1; new ResizeObserver(es => { const r = es[es.length - 1].contentRect, w = Math.round(r.width), h = Math.round(r.height); if (w === lw && (pdfFit !== 'pagina' || h === lh)) { lh = h; return; } lw = w; lh = h; if (pdfFit) { aplicaAjuste(); atualizaPaginaAtual(); } }).observe($('#pdfwrap')); }
  marcaFit();
  function atualizaPaginaAtual() {
    if (!pdfTotal) { $('#pg-n').textContent = ''; return; } const w = $('#pdfwrap'), wr = w.getBoundingClientRect(); let atual = 1;
    const fs = $('#pdf-paginas').children, lim = wr.top + wr.height * 0.35; let lo = 0, hi = fs.length - 1;          // as páginas estão em ordem na vertical: busca binária (273 páginas = ~9 medições, não 273)
    while (lo < hi) { const m = (lo + hi) >> 1; if (fs[m].getBoundingClientRect().bottom > lim) hi = m; else lo = m + 1; }
    atual = fs[lo] ? +fs[lo].dataset.n : 1;
    $('#pg-n').textContent = `${atual} / ${pdfTotal}`;
  }
  let pgT = 0;
  $('#pdfwrap').addEventListener('scroll', () => { if (pgT) return; pgT = setTimeout(() => { pgT = 0; atualizaPaginaAtual(); }, 80); });

  /* ---- sub-guias da guia PDF: "Documento" + PDFs avulsos abertos pelo "+" (vários de uma vez) */
  const nomeArq = c => { const n = c.split(/[\\/]/).pop(); return /[\\/]pdfs[\\/][0-9a-f]{10}_/.test(c) ? n.replace(/^[0-9a-f]{10}_/, '') : n; };
  const salvaPdfs = () => ls.set('pdfs', pdfExt.map(x => x.caminho));
  const nomePdfDoc = () => (S.caminho ? S.caminho.split(/[\\/]/).pop().replace(/\.[^.]+$/, '') : 'documento') + '.pdf';          // a guia do documento leva o nome do PDF dele
  /** descrição de um PDF aberto (id 'doc' = o do documento): nome, páginas e a consulta das páginas no servidor — usada pelo segundo visor (pdf_dividir.js) */
  const pdfDe = id => {
    if (id === 'doc') return S.pdf ? { id, nome: nomePdfDoc(), paginas: S.pdf.paginas, q: 'caminho=' + encodeURIComponent(S.caminho), v: pdfV } : null;
    const x = pdfExt.find(e => e.caminho === id); return x ? { id, nome: x.nome, paginas: x.paginas, q: 'arq=' + encodeURIComponent(id), v: x.v } : null;
  };
  const pdfsAbertos = () => ['doc'].concat(pdfExt.map(x => x.caminho)).map(pdfDe).filter(Boolean);
  /** as guias dos PDFs ficam na própria barra de guias do painel (ao lado de Visual, TeX…): a guia "PDF" é o PDF do documento (leva o nome do arquivo),
      depois vêm os PDFs abertos pelo +, o + e a seta que mostra a barra de zoom/lupa */
  function desenhaGuiasPdf() {
    const base = document.querySelector('.aba[data-p="pdf"]'); if (!base) return;
    const barra = base.parentElement;
    barra.querySelectorAll('.pg-extra').forEach(e => e.remove()); barra.classList.remove('pg-iguais', 'pg-duas', 'pg-miudas');
    const rot = base.querySelector('span'); if (rot) { rot.textContent = nomePdfDoc(); rot.className = 'pg-nome'; }
    if (!Dock.visivel('pdf')) return;
    base.classList.toggle('ativa', pdfAtivo === 'doc');
    let ref = base;
    pdfExt.forEach(x => {
      const e = document.createElement('div'); e.className = 'pg-aba pg-extra' + (pdfAtivo === x.caminho ? ' ativa' : ''); e.dataset.id = x.caminho; e.title = x.caminho;
      e.innerHTML = `<span class="pg-nome">${esc(x.nome)}</span><span class="pg-x" title="Fechar este PDF">×</span>`; ref.after(e); ref = e;
    });
    const mais = document.createElement('button'); mais.type = 'button'; mais.className = 'pg-mais pg-extra'; mais.title = 'Abrir PDF… (qualquer arquivo, vários de uma vez)'; mais.textContent = '+'; ref.after(mais);
    const div = document.createElement('button'); div.type = 'button'; div.className = 'pdf-dividir pg-extra' + (Hooks.pdfDividido && Hooks.pdfDividido() ? ' on' : ''); div.title = 'Dividir a tela: ver dois PDFs, um em cima e outro embaixo'; div.textContent = '⬒'; mais.after(div);
    const modoOcr = ls.get('ocrModo', 'trecho');
    const ocr1 = document.createElement('button'); ocr1.type = 'button'; ocr1.className = 'pdf-ocr pdf-ocr-main pg-extra'; ocr1.textContent = modoOcr === 'tudo' ? '📄 OCR' : '✂ OCR';
    ocr1.title = modoOcr === 'tudo' ? 'OCR do PDF inteiro: abre o resultado num arquivo .tex novo (a seta ao lado muda para “trecho”)' : 'OCR de um trecho: arraste sobre o PDF; abre a janela de correção com Copiar TeX (a seta ao lado muda para “PDF inteiro”)'; div.after(ocr1);
    const ocr2 = document.createElement('button'); ocr2.type = 'button'; ocr2.className = 'pdf-ocr-modo pg-extra'; ocr2.textContent = '▾'; ocr2.title = 'Escolher o que o OCR lê: trecho selecionado ou PDF inteiro'; ocr1.after(ocr2);
    const atu = document.createElement('button'); atu.type = 'button'; atu.className = 'pdf-atual pg-extra'; atu.title = 'Atualizar o PDF: relê o arquivo e redesenha as páginas (se o documento ainda não tem PDF, compila)'; atu.textContent = '↻';
    const dir0 = barra.querySelector('.lado-seta.dir'); if (dir0) barra.insertBefore(atu, dir0); else barra.appendChild(atu);
    const seta = document.createElement('button'); seta.type = 'button'; seta.className = 'pdf-seta chev pg-extra' + ($('#pdf-barra').classList.contains('rec') ? '' : ' aberta'); seta.title = 'Zoom e lupa'; seta.setAttribute('aria-label', 'Zoom e lupa');
    const dir = barra.querySelector('.lado-seta.dir'); if (dir) barra.insertBefore(seta, dir); else barra.appendChild(seta);
    ordenaIconesPdf();
    encaixaGuiasPdf(barra);
  }
  /** com mais de um PDF, TODAS as guias (a do documento também) dividem a linha em larguras IGUAIS e encolhem juntas. Quando ficariam estreitas demais,
      quem desce para a linha de baixo são os botões (↻ ⌕ ⬒ OCR ▾), e as guias passam a ter a barra inteira. */
  let obsGuias = null, largGuias = 0;
  function encaixaGuiasPdf(barra) {
    barra.querySelectorAll('.pg-quebra').forEach(e => e.remove()); barra.classList.remove('pg-iguais', 'pg-duas', 'pg-miudas');
    if (pdfExt.length) {
      barra.classList.add('pg-iguais'); barra.scrollLeft = 0;
      const guias = [barra.querySelector('.aba[data-p="pdf"]'), ...barra.querySelectorAll('.pg-aba')], menor = () => Math.min(...guias.map(g => g.getBoundingClientRect().width));
      if (menor() < 110) {
        const botoes = barra.querySelector('.pdf-atual, .b-lupa[data-alvo="pdf"], .pdf-dividir, .pdf-ocr-main');
        if (botoes) { const q = document.createElement('i'); q.className = 'pg-quebra pg-extra'; botoes.before(q); barra.classList.add('pg-duas'); }
      }
      if (menor() < 72) barra.classList.add('pg-miudas');          // muito estreitas: o × fica só na guia ativa e na que está sob o mouse
    }
    if (window.ResizeObserver) {          // arrastar a divisória ou mudar a janela: decide de novo
      largGuias = barra.clientWidth;
      if (obsGuias) obsGuias.disconnect();
      obsGuias = new ResizeObserver(() => { if (barra.isConnected && barra.clientWidth && barra.clientWidth !== largGuias) { largGuias = barra.clientWidth; requestAnimationFrame(desenhaGuiasPdf); } });
      obsGuias.observe(barra);
    }
  }
  /** os ícones do PDF ficam juntos no canto direito da barra de guias, nesta ordem: atualizar ↻, buscar ⌕, dividir a tela ⬒ (e a seta ▾ da barra de zoom por último) */
  function ordenaIconesPdf() {
    const base = document.querySelector('.aba[data-p="pdf"]'); if (!base) return;
    const barra = base.parentElement, dir = barra.querySelector('.lado-seta.dir');
    ['.pdf-atual', '.b-lupa[data-alvo="pdf"]', '.pdf-dividir', '.pdf-ocr-main', '.pdf-ocr-modo', '.pdf-seta'].forEach(sel => { const e = barra.querySelector(sel); if (e) { if (dir) barra.insertBefore(e, dir); else barra.appendChild(e); } });
  }
  /** botão ↻ da guia do PDF: relê o arquivo (do documento ou o avulso aberto) e redesenha as páginas, mantendo a rolagem */
  async function atualizaPdf() {
    const wrap = $('#pdfwrap'), rol = wrap.scrollTop, id = pdfAtivo;
    try {
      if (id === 'doc') {
        const r = await api('/api/pdf/info?caminho=' + encodeURIComponent(S.caminho));
        if (!r.existe) { compilar(); return; }
        if (pdfAtivo !== 'doc') return;
        pdfV = Date.now(); S.pdf = { paginas: r.paginas };
        pdfInfo(`PDF: ${r.paginas} página${r.paginas > 1 ? 's' : ''} · ${r.origem === 'pasta' ? 'arquivo da pasta' : 'última compilação'} em ${quandoTxt(Math.round(r.mtime * 1000))}`);
        $('#pdf-ver').hidden = false; $('#pdfwrap').hidden = false; $('#pdf-dica').hidden = true; $('#pdf-erro').hidden = true;
        pdfRazao = ''; montaPaginas(r.paginas);
      } else {
        const x = pdfExt.find(e => e.caminho === id); if (!x) return;
        const r = await api('/api/pdf/info?arq=' + encodeURIComponent(id));
        if (!r.existe) { aviso('O arquivo não existe mais: ' + x.nome, 4500); fechaPdfExt(id); return; }
        if (pdfAtivo !== id) return;
        x.paginas = r.paginas; x.v = Date.now(); pdfRazao = ''; montaPaginas(x.paginas);
      }
      requestAnimationFrame(() => { wrap.scrollTop = rol; atualizaPaginaAtual(); });
      aviso('PDF atualizado.', 1500);
    } catch (e) { aviso('Não consegui atualizar o PDF: ' + e.message, 4500); }
  }
  async function ativaPdf(id) {
    const atual = pdfExt.find(x => x.caminho === pdfAtivo); if (atual) atual.rolagem = $('#pdfwrap').scrollTop;
    if (pdfAtivo === 'doc') pdfErroDoc = !$('#pdf-erro').hidden;
    pdfAtivo = id; desenhaGuiasPdf();
    // as páginas do PDF anterior saem da tela AGORA (antes ficavam até o servidor responder, e a lupa mostrava o PDF velho)
    if (pdfObs) pdfObs.disconnect(); lupa.style.display = 'none'; pgEl.style.cursor = ''; $('#pdf-paginas').innerHTML = '';
    if (id === 'doc') {
      $('#pdf-erro').hidden = !pdfErroDoc; Dock.dica('pdf', pdfDocInfo);
      if (S.pdf) { $('#pdf-ver').hidden = false; $('#pdfwrap').hidden = false; $('#pdf-dica').hidden = true; pdfRazao = ''; ajustaAoAbrir(); montaPaginas(S.pdf.paginas); }
      else { $('#pdf-ver').hidden = true; $('#pdfwrap').hidden = true; $('#pdf-dica').hidden = false; $('#pdf-paginas').innerHTML = ''; pdfTotal = 0; }
      return;
    }
    const x = pdfExt.find(e => e.caminho === id); if (!x) return;
    // mostra já, com o que se sabe (páginas e versão vêm de quando o PDF foi aberto); o servidor só confere depois, em segundo plano
    const dica = () => Dock.dica('pdf', `${x.nome} · ${x.paginas} página${x.paginas > 1 ? 's' : ''} · arquivo de ${quandoTxt(x.v)}\n${x.caminho}`);
    $('#pdf-erro').hidden = true; $('#pdf-dica').hidden = true; $('#pdf-ver').hidden = false; $('#pdfwrap').hidden = false; dica();
    pdfRazao = ''; ajustaAoAbrir(); montaPaginas(x.paginas); $('#pdfwrap').scrollTop = x.rolagem || 0; atualizaPaginaAtual();
    api('/api/pdf/info?arq=' + encodeURIComponent(id)).then(r => {          // o arquivo pode ter mudado ou sumido
      if (!pdfExt.includes(x)) return;
      if (!r.existe) { aviso('O arquivo não existe mais: ' + x.nome, 4500); fechaPdfExt(id); return; }
      const v = Math.round(r.mtime * 1000); if (r.paginas === x.paginas && v === x.v) return;
      x.paginas = r.paginas; x.v = v;
      if (pdfAtivo === id) { const rol = $('#pdfwrap').scrollTop; dica(); pdfRazao = ''; montaPaginas(x.paginas); $('#pdfwrap').scrollTop = rol; atualizaPaginaAtual(); }
    }).catch(() => { /* usa o que já se sabe */ });
  }
  function fechaPdfExt(id) {
    const k = pdfExt.findIndex(x => x.caminho === id); if (k < 0) return;
    pdfExt.splice(k, 1); salvaPdfs();
    if (pdfAtivo === id) ativaPdf(pdfExt[k] ? pdfExt[k].caminho : (pdfExt[k - 1] ? pdfExt[k - 1].caminho : 'doc')); else desenhaGuiasPdf();
  }
  /** abre PDFs avulsos (a lista de caminhos vem do diálogo do sistema); abrir de novo um que já está aberto só leva até a guia */
  async function abrePdfs(caminhos) {
    let ultimo = null;
    const infos = await Promise.all(caminhos.map(c => (pdfExt.find(x => x.caminho === c) ? null : api('/api/pdf/info?arq=' + encodeURIComponent(c)).catch(e => ({ erro: e.message })))));          // os PDFs escolhidos são consultados ao mesmo tempo
    caminhos.forEach((c, k) => {
      if (pdfExt.find(x => x.caminho === c)) { ultimo = c; return; }
      const r = infos[k];
      if (r && r.erro) { aviso('Erro ao abrir ' + nomeArq(c) + ': ' + r.erro, 4500); return; }
      if (!r || !r.existe) { aviso('Não foi possível abrir como PDF: ' + nomeArq(c), 4500); return; }
      pdfExt.push({ caminho: c, nome: nomeArq(c), paginas: r.paginas, v: Math.round(r.mtime * 1000), rolagem: 0 }); ultimo = c;
    });
    salvaPdfs(); if (ultimo) { Dock.abrir('pdf'); await ativaPdf(ultimo); } else desenhaGuiasPdf();
  }
  async function abrirPdfDialogo() {
    status('escolha o(s) PDF(s)…');
    try {
      const ultimo = pdfExt.length ? pdfExt[pdfExt.length - 1].caminho : S.caminho;
      const r = await post('/api/dialogo', { salvar: false, pasta: ultimo ? ultimo.replace(/[\\/][^\\/]*$/, '') : '', tipo: 'pdf' });
      status(''); const l = r.caminhos || (r.caminho ? [r.caminho] : []); if (l.length) await abrePdfs(l);
    } catch (e) { status(''); aviso('Erro: ' + e.message); }
  }
  document.addEventListener('click', ev => {
    if (ev.target.closest('.pg-mais')) { abrirPdfDialogo(); return; }
    if (ev.target.closest('.pdf-atual')) { atualizaPdf(); return; }
    if (ev.target.closest('.pdf-seta')) { const r = $('#pdf-barra').classList.toggle('rec'); ls.set('pdfBarraRec', r); desenhaGuiasPdf(); return; }
    const t = ev.target.closest('.pg-aba');
    if (t) { if (ev.target.closest('.pg-x')) fechaPdfExt(t.dataset.id); else if (t.dataset.id !== pdfAtivo) ativaPdf(t.dataset.id); return; }
    const base = ev.target.closest('.aba[data-p="pdf"]'); if (base && pdfAtivo !== 'doc') ativaPdf('doc');          // a guia do PDF do documento volta para ele
  });
  document.addEventListener('auxclick', ev => { const t = ev.target.closest('.pg-aba'); if (t && ev.button === 1) { ev.preventDefault(); fechaPdfExt(t.dataset.id); } });
  /* reordenar as guias de PDF (abas_arraste.js); a do documento fica sempre na frente */
  function reordenaPdf(id, alvoId, antes) {
    const de = pdfExt.findIndex(x => x.caminho === id), item = pdfExt[de]; if (!item || id === alvoId) return;
    pdfExt.splice(de, 1); const k = pdfExt.findIndex(x => x.caminho === alvoId);
    pdfExt.splice(k < 0 ? de : k + (antes ? 0 : 1), 0, item); salvaPdfs(); desenhaGuiasPdf();
  }
  (async () => {                                           // PDFs avulsos da última sessão (os que sumiram saem da lista)
    for (const c of ls.get('pdfs', [])) {
      try { const r = await api('/api/pdf/info?arq=' + encodeURIComponent(c)); if (r.existe) pdfExt.push({ caminho: c, nome: nomeArq(c), paginas: r.paginas, v: Math.round(r.mtime * 1000), rolagem: 0 }); } catch (e) { /* ignora */ }
    }
    salvaPdfs(); desenhaGuiasPdf();
  })();
  desenhaGuiasPdf();

  /* barra de zoom/lupa: recolhida por padrão, abre pela seta */
  const barraPdf = $('#pdf-barra'); barraPdf.classList.toggle('rec', ls.get('pdfBarraRec', true));

  /* lupa: sempre ligada (clique e segure sobre uma página); o aumento se regula pela barra ou pela roda do mouse.
     Sem atraso: a imagem grande (jpg, bem mais rápida de gerar) é preparada com antecedência — quando a página aparece e quando o mouse passa
     sobre ela — e, enquanto não chega, a lupa já mostra a própria imagem da página. */
  const lupa = document.createElement('div'); lupa.className = 'lupa'; document.body.appendChild(lupa);
  /** PDF escuro: inverte as cores só ao mostrar (filtro CSS nas imagens das páginas e na lupa); Auto = acompanha o tema escuro do programa */
  const ROT_PDF = { auto: '◐ Auto', sim: '☾ Escuro', nao: '☀ Claro' };
  function aplicaPdfEscuro() {
    const m = opc.pdfEscuro || 'auto', on = m === 'sim' || (m === 'auto' && document.documentElement.getAttribute('data-tema') === 'escuro');
    $('#p-pdf').classList.toggle('pdf-escuro', on); lupa.classList.toggle('escuro', on);
    const b = $('#pdf-escuro'); if (b) b.textContent = ROT_PDF[m] || ROT_PDF.auto;
  }
  $('#pdf-escuro').onclick = () => { opc.pdfEscuro = ({ auto: 'sim', sim: 'nao', nao: 'auto' })[opc.pdfEscuro || 'auto']; salvaOpc(); aplicaPdfEscuro(); };
  new MutationObserver(aplicaPdfEscuro).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
  aplicaPdfEscuro();
  const pgEl = $('#pdf-paginas');
  $('#lupa-m').value = ls.get('lupaM', 3);
  const mostraLupaM = () => { $('#lupa-mv').textContent = '×' + (+$('#lupa-m').value); };
  mostraLupaM(); $('#lupa-m').oninput = () => { mostraLupaM(); ls.set('lupaM', +$('#lupa-m').value); };
  /** tamanho do círculo da lupa (px): guardado; a lupa se centra no mouse com o tamanho atual */
  $('#lupa-t').value = ls.get('lupaT', 260);
  const aplicaLupaT = () => { const t = +$('#lupa-t').value; lupa.style.width = lupa.style.height = t + 'px'; $('#lupa-tv').textContent = t + 'px'; };
  aplicaLupaT(); $('#lupa-t').oninput = () => { aplicaLupaT(); ls.set('lupaT', +$('#lupa-t').value); };
  const hiEstado = new Map();                     // url -> { ok, cbs }
  function carregaHi(url, cb) {
    let st = hiEstado.get(url);
    if (!st) {
      st = { ok: false, cbs: [] }; hiEstado.set(url, st); const i = new Image(), pronto = () => { st.ok = true; st.cbs.splice(0).forEach(f => f()); };
      i.onload = () => { if (i.decode) i.decode().catch(() => {}).then(pronto); else pronto(); }; i.onerror = pronto; i.src = url;          // já decodificada: a troca na lupa não pisca
    }
    if (cb) { if (st.ok) cb(); else st.cbs.push(cb); }
  }
  const imgSob = ev => { const e = document.elementFromPoint(ev.clientX, ev.clientY); const d = e && e.closest && e.closest('.pdfpg'); return d ? d.querySelector('img') : null; };
  let lupaCont = pgEl;          // visor onde a lupa está sendo usada (o de cima ou o de baixo da tela dividida)
  const escondeLupa = () => { lupa.style.display = 'none'; lupaCont.style.cursor = ''; lupaG = null; lupaQuer = ''; };          // lupaQuer vazio: no próximo clique a imagem (e a fina) são conferidas de novo
  /* a lupa se move só com transform + posição do fundo; a página sob o mouse, o tamanho e o aumento ficam em cache (sem elementFromPoint, medidas nem leituras de campos a cada movimento) */
  let lupaG = null, lupaTam = '', lupaM = +$('#lupa-m').value, lupaL = +$('#lupa-t').value || 260;
  const limpaGeom = () => { lupaG = null; lupaTam = ''; };
  window.addEventListener('scroll', limpaGeom, true); window.addEventListener('resize', limpaGeom);
  { const m0 = $('#lupa-m').oninput, t0 = $('#lupa-t').oninput; $('#lupa-m').oninput = () => { m0(); lupaM = +$('#lupa-m').value; lupaTam = ''; }; $('#lupa-t').oninput = () => { t0(); lupaL = +$('#lupa-t').value || 260; }; }
  /* a lupa pede a página na largura EXATA em que vai mostrá-la (ponto por ponto da tela), desenhada como a página: antes ela encolhia no navegador uma imagem de
     2150 px, e as hastes das letras ficavam finas e cinzentas. Acima do limite (aumento grande numa página larga) a imagem é ampliada. */
  const LUPA_MAX_PX = 4200, LUPA_FINA_MAX = 3200;          // as mesmas do servidor
  const larguraLupa = largura => Math.max(200, Math.min(LUPA_MAX_PX, Math.round(largura * lupaM * (window.devicePixelRatio || 1))));
  const urlLupa = (src, largura) => (/[?&]w=\d+/.test(src) ? src.replace(/([?&]w=)\d+/, '$1' + larguraLupa(largura)) + '&lupa=1' : '');
  let lupaPag = '', lupaQuer = '', lupaFinaT = 0;
  /* primeiro chega a imagem rápida (lupa=1); logo depois, a fina (lupa=2: desenhada maior e reduzida, bordas mais suaves) toma o lugar */
  const finaDe = url => { const w = /[?&]w=(\d+)/.exec(url); return w && url.includes('&lupa=1') && +w[1] <= LUPA_FINA_MAX ? url.replace('&lupa=1', '&lupa=2') : ''; };
  const poeNaLupa = url => { lupa.style.backgroundImage = `url("${url}")`; };
  function pedeFina(exata) {
    clearTimeout(lupaFinaT); const fina = finaDe(exata); if (!fina) return;
    lupaFinaT = setTimeout(() => { if (lupaQuer === exata && lupa.style.display === 'block') carregaHi(fina, () => { if (lupaQuer === exata) poeNaLupa(fina); }); }, 90);
  }
  function imagemDaLupa(g) {
    const pg = g.im.parentElement, base = g.im.getAttribute('src'), exata = urlLupa(base, g.w) || pg.dataset.hi || base;
    const pagina = base.replace(/([?&]w=)\d+/, '$1');          // a mesma página, seja qual for a largura
    if (exata === lupaQuer) return;
    const outraPagina = pagina !== lupaPag; lupaPag = pagina; lupaQuer = exata;
    const fina = finaDe(exata), sf = fina && hiEstado.get(fina);
    if (sf && sf.ok) { poeNaLupa(fina); return; }
    const st = hiEstado.get(exata);
    if (st && st.ok) { poeNaLupa(exata); pedeFina(exata); return; }
    if (outraPagina) poeNaLupa(base);          // provisória até a exata chegar (ao só mudar o aumento, fica a que já está)
    carregaHi(exata, () => { if (lupaQuer === exata) { poeNaLupa(exata); pedeFina(exata); } });
  }
  function desenhaLupa(ev) {
    let g = lupaG; const x = ev.clientX, y = ev.clientY;
    if (!g || x < g.l || x > g.l + g.w || y < g.t || y > g.t + g.h || !g.im.isConnected) {
      const im = imgSob(ev); if (!im || !im.getAttribute('src')) { lupa.style.display = 'none'; lupaG = null; return; }
      const r = im.getBoundingClientRect(); g = lupaG = { im, l: r.left, t: r.top, w: r.width, h: r.height }; lupaTam = '';
    }
    const m = lupaM, L = lupaL, k = window.devicePixelRatio || 1, ponto = v => Math.round(v * k) / k;          // posições em pontos inteiros da tela: sem reamostrar
    lupa._pagina = g.im.parentElement;          // quem a lupa está mostrando (a camada das fotos no escuro precisa saber)
    imagemDaLupa(g);
    if (lupa.style.display !== 'block') { lupa.style.display = 'block'; lupaCont.style.cursor = 'none'; }
    const tam = g.w + 'x' + g.h + 'x' + m;
    if (tam !== lupaTam) { lupaTam = tam; lupa.style.backgroundSize = `${ponto(g.w * m)}px ${ponto(g.h * m)}px`; }
    lupa.style.transform = `translate3d(${ponto(x - L / 2)}px, ${ponto(y - L / 2)}px, 0)`;
    lupa.style.backgroundPosition = `${ponto(-((x - g.l) * m - L / 2))}px ${ponto(-((y - g.t) * m - L / 2))}px`;
  }
  let lupaRaf = 0, lupaEv = null;
  function moveLupa(ev) {                          // no máximo um redesenho por quadro
    lupaEv = ev; if (lupaRaf) return;
    lupaRaf = requestAnimationFrame(() => { lupaRaf = 0; if (lupaEv) desenhaLupa(lupaEv); });
  }
  /** liga a lupa (clicar e segurar) e os links do PDF num visor: `cont` guarda as páginas (.pdfpg com data-hi = imagem grande); `aoLink(a, ev)` segue um link (clique curto) */
  function ligaLupa(cont, aoLink, ctrlClique) {
    let linkPend = null;
    const iniciaLupaDoLink = () => { if (!linkPend) return; const ev0 = linkPend.ev; linkPend = null; lupaCont = cont; desenhaLupa(ev0); };
    let sobre = null, sobreT = 0;
    cont.addEventListener('pointerover', ev => {          // o mouse pousou numa página (não só passou): a imagem da lupa começa a vir
      const pg = ev.target.closest && ev.target.closest('.pdfpg'); if (pg === sobre) return; sobre = pg; clearTimeout(sobreT); if (!pg) return;
      sobreT = setTimeout(() => { const im = pg.querySelector('img'); if (!im || !im.getAttribute('src')) return; const u = urlLupa(im.getAttribute('src'), im.getBoundingClientRect().width); if (u) carregaHi(u, () => { const f = finaDe(u); if (f && sobre === pg) carregaHi(f); }); }, 150);          // a MESMA medida que a lupa usa: senão eram dois pedidos quase iguais
    });
    cont.addEventListener('pointerleave', () => { sobre = null; clearTimeout(sobreT); });
    cont.onpointerdown = ev => {
      if (ev.button > 0) return;
      if (ctrlClique && ev.ctrlKey && Hooks.pdfCtrlClique && Hooks.pdfCtrlClique(ev)) { ev.preventDefault(); return; }          // Ctrl+clique: localiza no código (sem lupa)
      try { cont.setPointerCapture(ev.pointerId); } catch (e) { /* ignora */ }
      lupaCont = cont;
      const lk = ev.target.closest && ev.target.closest('.pdf-link');
      if (lk && aoLink) { linkPend = { lk, ev, x: ev.clientX, y: ev.clientY, t: setTimeout(iniciaLupaDoLink, 280) }; ev.preventDefault(); return; }          // sobre um link: clique CURTO abre; segurar ou arrastar vira lupa
      desenhaLupa(ev); ev.preventDefault();
    };
    cont.onpointermove = ev => {
      if (linkPend) { if (Math.abs(ev.clientX - linkPend.x) + Math.abs(ev.clientY - linkPend.y) > 6) { clearTimeout(linkPend.t); const e0 = linkPend.ev; linkPend = null; lupaCont = cont; desenhaLupa(e0); moveLupa(ev); } return; }
      if (lupa.style.display === 'block' && lupaCont === cont) moveLupa(ev);
    };
    cont.onpointerup = cont.onpointercancel = ev => {
      if (linkPend) { clearTimeout(linkPend.t); const lk = linkPend.lk; linkPend = null; if (ev.type === 'pointerup' && aoLink) aoLink(lk, ev); }
      lupaEv = null; escondeLupa();
    };
    cont.onwheel = ev => {
      if (lupa.style.display !== 'block' || lupaCont !== cont) return; ev.preventDefault();
      const s = $('#lupa-m'); s.value = Math.max(+s.min, Math.min(+s.max, +s.value + (ev.deltaY < 0 ? 0.5 : -0.5))); s.oninput(); moveLupa(ev);
    };
  }
  ligaLupa(pgEl, (a, ev) => { if (Hooks.pdfLinkClique) Hooks.pdfLinkClique(a, ev); }, true);

  /* ------------------------------------------------------------ guia Símbolos e inserção no campo em edição */
  let alvoIns = null, simbMontado = false;
  document.addEventListener('focusin', ev => { const t = ev.target; if (t && t.matches && t.matches('.ed-src, .pop textarea, math-field, #cod, .rico')) alvoIns = t; });
  const precisaDisplay = l => /\\begin\{(split|CD|alignedat|aligned|gathered|array|cases|rcases|dcases|[pbBvV]?matrix|smallmatrix)\}|\\tag/.test(l);
  const htmlSimbolo = l => {
    try { return katex.renderToString(l, { displayMode: false, throwOnError: true, strict: 'ignore', trust: false }); }
    catch (e) { try { return katex.renderToString(l, { displayMode: true, throwOnError: false, strict: 'ignore' }); } catch (e2) { return esc(l); } }
  };
  const MAX_RECENTES = 14;
  const botaoSimbolo = l => `<button class="simb${(l.length > 22 || precisaDisplay(l)) ? ' larga' : ''}" data-l="${esc(l)}" title="${esc(l)}" tabindex="-1">${htmlSimbolo(l)}</button>`;
  const grupoAberto = id => { const a = opc.simbAbertos || {}; return id in a ? !!a[id] : id === 'rec'; };          // padrão: só os Recentes abertos
  const cabecalhoGrupo = (id, nome, n) => `<button type="button" class="simb-cat" data-id="${id}"><span class="seta">${grupoAberto(id) ? '▾' : '▸'}</span> ${esc(nome)} <span class="muted">${n}</span></button>`;
  function desenhaRecentes() {
    const g = document.querySelector('#simb-lista .simb-grupo[data-id="rec"]'); if (!g) return;
    const r = opc.simbRecentes || [];
    g.querySelector('.simb-cat').outerHTML = cabecalhoGrupo('rec', 'Recentes', r.length);
    g.querySelector('.simb-grade').innerHTML = r.length ? r.map(botaoSimbolo).join('') : '<span class="muted small simb-vazio">Os símbolos que você usar aparecem aqui.</span>';
  }
  function guardaRecente(l) {
    const r = (opc.simbRecentes || []).filter(x => x !== l); r.unshift(l); opc.simbRecentes = r.slice(0, MAX_RECENTES); salvaOpc();
    if (simbMontado) desenhaRecentes();
  }
  function montaSimbolos() {
    if (simbMontado) return; simbMontado = true;
    const box = $('#simb-lista'), cats = window.TexSimbolos, r = opc.simbRecentes || [];
    const grupo = (id, nome, itens, vazio) => `<div class="simb-grupo${grupoAberto(id) ? '' : ' fechado'}" data-id="${id}">${cabecalhoGrupo(id, nome, itens.length)}<div class="simb-grade">${itens.length ? itens.map(botaoSimbolo).join('') : vazio}</div></div>`;
    box.innerHTML = grupo('rec', 'Recentes', r, '<span class="muted small simb-vazio">Os símbolos que você usar aparecem aqui.</span>') + cats.map((c, k) => grupo('c' + k, c.n, c.s, '')).join('');
  }
  function filtraSimbolos() {
    const q = $('#simb-busca').value.trim().toLowerCase().replace(/^\\/, ''), box = $('#simb-lista');
    box.classList.toggle('buscando', !!q);          // buscando: todos os grupos com resultado aparecem abertos
    box.querySelectorAll('.simb-grupo').forEach(g => {
      let alguem = false;
      g.querySelectorAll('.simb').forEach(b => { const ok = !q || b.dataset.l.toLowerCase().includes(q); b.hidden = !ok; if (ok) alguem = true; });
      const vazio = g.querySelector('.simb-vazio'); if (vazio) vazio.hidden = !!q;
      g.hidden = !!q && !alguem;
    });
  }
  $('#simb-busca').addEventListener('input', filtraSimbolos);
  $('#simb-lista').addEventListener('mousedown', ev => { if (ev.target.closest('.simb')) ev.preventDefault(); });   // não tira o foco do campo em edição
  $('#simb-lista').addEventListener('click', ev => {
    const cat = ev.target.closest('.simb-cat');
    if (cat) {          // abre/fecha o grupo (e lembra)
      const g = cat.parentElement, aberto = g.classList.contains('fechado');
      g.classList.toggle('fechado', !aberto); cat.querySelector('.seta').textContent = aberto ? '▾' : '▸';
      opc.simbAbertos = Object.assign(opc.simbAbertos || {}, { [g.dataset.id]: aberto }); salvaOpc(); return;
    }
    const b = ev.target.closest('.simb'); if (b) inserir(b.dataset.l);
  });
  function inserir(latex) {
    guardaRecente(latex);
    const ae = document.activeElement;
    const t = (ae && ae.matches && ae.matches('.ed-src, .pop textarea, math-field, #cod, .rico')) ? ae : (alvoIns && document.body.contains(alvoIns) ? alvoIns : null);
    if (!t) { try { navigator.clipboard.writeText(latex); aviso('Nenhum campo em edição. Código copiado: ' + latex); } catch (e) { aviso(latex); } return; }
    if (t.tagName === 'MATH-FIELD') { t.insert(latex); t.focus(); return; }
    if (t.classList.contains('rico')) { window.TexRico.inserirMath(t, S.ctx, latex, () => { if (S.ed && S.ed.rich) S.ed.rich.estado.mudou = true; }); return; }          // modo visual: vira uma fórmula em linha no texto
    let texto = latex;
    if (t.classList.contains('ed-src') && !acharMath(t.value, t.selectionStart)) texto = '$' + latex + '$';
    t.setRangeText(texto, t.selectionStart, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); t.focus();
  }

  /** acha a fórmula (entre $…$, \(…\), \[…\], $$…$$ ou equation) que contém a posição pos do texto */
  function acharMath(texto, pos) {
    const re = /(?<!\\)\$\$([\s\S]*?)(?<!\\)\$\$|(?<!\\)\$((?:\\.|[^$\\])+?)\$|\\\(([\s\S]*?)\\\)|\\\[([\s\S]*?)\\\]|\\begin\{(equation\*?|displaymath)\}([\s\S]*?)\\end\{\5\}/g;
    let m;
    while ((m = re.exec(texto))) {
      const s = m.index, e = s + m[0].length;
      if (pos >= s && pos <= e) return { s, e, codigo: m[0] };
      if (s > pos) break;
    }
    return null;
  }
  /** campo visual (MathLive) dentro do editor de bloco, ligado à fórmula sob o cursor */
  function ligaMathNoEditor(bl, ta) {
    const caixa = bl.querySelector('.ed-math'), estado = caixa.querySelector('.estado'), wrap = caixa.querySelector('.mf-wrap');
    let mf = null, lig = null, travado = false;
    const msg = t => { estado.textContent = t; };
    const carrega = () => {
      if (!mf) return;
      const m = acharMath(ta.value, ta.selectionStart); lig = m;
      if (m) { const fs = formulaSimples(m.codigo); travado = true; try { mf.setValue(fs ? fs.formula : '', { silenceNotifications: true }); } catch (e) { /* ignora */ } travado = false; msg(fs ? 'Editando a fórmula sob o cursor.' : 'Fórmula com várias linhas: edite no código.'); mf.disabled = !fs; }
      else { mf.disabled = false; msg('Cursor fora de fórmula: digite aqui e use “Inserir no cursor”.'); }
    };
    const inicia = () => {
      if (mf) return;
      if (!window.MathfieldElement) { window.addEventListener('mathlive-pronto', inicia, { once: true }); return; }
      mf = document.createElement('math-field');
      try { const macros = {}; for (const [k, v] of Object.entries(S.doc.cfg.macrosTxt || {})) macros[k.slice(1)] = v.n ? { def: v.corpo, args: v.n } : v.corpo; mf.macros = Object.assign({}, window.MathfieldElement.macros || {}, macros); } catch (e) { /* sem macros */ }
      mf.setAttribute('math-virtual-keyboard-policy', 'auto'); wrap.appendChild(mf); alvoIns = mf;
      mf.addEventListener('focus', () => { alvoIns = mf; });
      mf.addEventListener('input', () => {
        if (travado || !lig) return;
        const fs = formulaSimples(lig.codigo); if (!fs) return;
        const novo = montaFormula(fs, mf.getValue('latex'));
        ta.value = ta.value.slice(0, lig.s) + novo + ta.value.slice(lig.e); lig = { s: lig.s, e: lig.s + novo.length, codigo: novo };
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      });
      mf.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.preventDefault(); fechaTudo(false); } else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); fechaTudo(true); } });
      carrega();
    };
    ['keyup', 'click', 'mouseup'].forEach(e => ta.addEventListener(e, () => { if (!caixa.hidden) carrega(); }));
    caixa.querySelector('[data-a=ins]').onclick = () => {
      if (!mf) return; const latex = mf.getValue('latex').trim(); if (!latex || lig) { if (lig) msg('O cursor já está numa fórmula; edite-a aqui.'); return; }
      const p = ta.selectionStart, txt = '$' + latex + '$';
      ta.setRangeText(txt, p, ta.selectionEnd, 'end'); lig = { s: p, e: p + txt.length, codigo: txt }; ta.dispatchEvent(new Event('input', { bubbles: true })); msg('Fórmula inserida.');
    };
    return { alterna(on) { caixa.hidden = !on; if (on) { inicia(); carrega(); setTimeout(() => mf && mf.focus(), 40); } } };
  }

  /* ------------------------------------------------------------ menu */
  const T_ortUsuario = () => (ls.get('dicUsuario', []) || []).length;
  function desenhaMenu(recentes) {
    const m = $('#menu');
    const seg = (k, v, r) => `<button class="btn sm ${opc[k] === v ? 'on' : ''}" data-set="${k}" data-v="${v}">${r}</button>`;
    const kb = id => { const r = window.TexAtalhos && window.TexAtalhos.rotulo(id); return r ? `<kbd>${r}</kbd>` : ''; };          // tecla atual (configurável)
    m.innerHTML = `
      <button class="mi" data-a="config" title="Aparência, documento, painéis, idiomas e corretor">⚙ Configurações…</button>
      <button class="mi" data-a="atalhos">Atalhos de teclado… ${kb('atalhos')}</button>
      <hr>
      <button class="mi" data-a="novo">Novo documento… ${kb('novo')}</button>
      <button class="mi" data-a="modelosInst">Modelos de instituições (teses)…</button>
      <button class="mi" data-a="abrir">Abrir… ${kb('abrir')}</button>
      ${(recentes || []).slice(0, 4).map(c => `<button class="mi rec" data-a="rec" data-c="${esc(c)}" title="${esc(c)}">↳ ${esc(c.split(/[\\/]/).pop())}</button>`).join('')}
      <button class="mi" data-a="salvar">Salvar ${kb('salvar')}</button>
      <button class="mi" data-a="salvarComo">Salvar como…</button>
      <button class="mi" data-a="exportarHtml">Exportar o Visual como HTML…</button>
      <hr>
      <button class="mi" data-a="salvarSessao" title="Guarda num arquivo quais .tex e PDFs estão abertos">Salvar sessão…</button>
      <button class="mi" data-a="abrirSessao" title="Reabre o conjunto de .tex e PDFs de uma sessão guardada">Abrir sessão…</button>
      ${(ls.get('sessoesRec', []) || []).slice(0, 5).map(c => `<button class="mi rec" data-a="sessaoRec" data-c="${esc(c)}" title="${esc(c)}">↳ ${esc(c.split(/[\\/]/).pop().replace(/\.wtexsessao$/i, ''))}</button>`).join('')}
      <button class="mi" data-a="sessaoExemplos" title="Abre de uma vez exemplos de todos os modos (Biblioteca, Documento, Gráfico, Animação) para testes e apresentações">📂 Abrir sessão de exemplos</button>
      <button class="mi" data-a="restauraExemplos" title="Volta os arquivos de exemplo ao original (exemplos_originais)">↺ Restaurar exemplos</button>
      <hr>
      <button class="mi" data-a="compilar">Compilar ${kb('compilar')}</button>
      <div class="so-sem-modo"><hr><div class="mt">Modo de edição</div><div class="seg">${[['codigo', 'TeX'], ['visual', 'Visual'], ['hibrido', 'Híbrido']].map(([v, r]) => `<button class="btn sm ${opc.modo === v ? 'on' : ''}" data-modom="${v}">${r}</button>`).join('')}</div></div>
      <button class="mi so-sem-tema" data-a="tema" title="Claro, escuro, automático ou personalizado, um a cada clique">◐ Mudar o tema</button>
      <hr><button class="mi" data-a="ajuda">❓ Ajuda ${kb('ajuda')}</button>
      <button class="mi" data-a="sobre">ⓘ Sobre o WTeX</button>`;
    if (cfgEl && !cfgEl.hidden) desenhaConfig();
  }
  /** janela de CONFIGURAÇÕES (aberta por ⚙ no menu ☰): as opções em abas */
  let cfgEl = null, cfgAba = 'aparencia';
  const CFG_ABAS = [['aparencia', 'Aparência'], ['documento', 'Documento'], ['paineis', 'Painéis e barras'], ['idiomas', 'Idiomas e corretor']];
  /** as 4 cores escolhidas mais recentemente (completa com sugestões enquanto o histórico é curto) */
  const recCores = (k, padrao) => { const l = (Array.isArray(opc[k]) ? opc[k] : []).filter(c => /^#[0-9a-f]{6}$/i.test(c)); padrao.forEach(c => { if (l.length < 4 && !l.includes(c)) l.push(c); }); return l.slice(0, 4); };
  const lembraCor = (k, c) => { if (!/^#[0-9a-f]{6}$/i.test(c || '')) return; opc[k] = [c, ...(Array.isArray(opc[k]) ? opc[k] : []).filter(x => x !== c)].slice(0, 4); };
  function desenhaConfig() {
    if (!cfgEl) return;
    const seg = (k, v, r) => `<button class="btn sm ${opc[k] === v ? 'on' : ''}" data-set="${k}" data-v="${v}">${r}</button>`;
    const kb = id => { const r = window.TexAtalhos && window.TexAtalhos.rotulo(id); return r ? `<kbd>${r}</kbd>` : ''; };
    const abas = {
      aparencia: `      <hr><div class="mt">Aparência</div>
      <div class="seg">${seg('tema', 'auto', 'Auto (claro 6h–18h)')}${seg('tema', 'claro', 'Claro')}${seg('tema', 'escuro', 'Escuro')}${seg('tema', 'custom', '🎨 Personalizado')}</div>
      ${opc.tema === 'custom' ? `<div class="lin cor-geral"><span class="small muted">Cor do tema</span><input type="color" data-cortema="1" value="${/^#[0-9a-f]{6}$/i.test(opc.corTema || '') ? opc.corTema : '#2b6f6a'}" title="A paleta inteira (fundo, cartões, linhas, texto e destaque) sai desta cor">${recCores('recTema', ['#2b6f6a', '#2b4c9b', '#6b46c1', '#b7416e']).map(c => `<button type="button" class="cor-bol" data-cortema="${c}" style="background:${c}" title="${c}"></button>`).join('')}</div>
      <div class="lin"><span class="small muted">Intensidade do tema</span><input type="range" min="0" max="100" step="5" value="${intVal(opc.intTema)}" data-intt="1" title="0 = quase neutro · 50 = padrão · 100 = fundo, cartões e linhas bem coloridos"><span class="small muted">${intVal(opc.intTema)}%</span></div>
      <label class="ck"><input type="checkbox" data-ck="temaEsc" ${opc.temaEsc ? 'checked' : ''}> Versão escura da cor</label>` : ''}
      <div class="lin cor-geral"><span class="small muted">Cor dos detalhes</span><input type="color" data-corin="1" value="${/^#[0-9a-f]{6}$/i.test(opc.cor || '') ? opc.cor : '#2b4c9b'}" title="Cor dos detalhes: botões, abas, seleção e links">${recCores('recDet', ['#2b4c9b', '#0e7490', '#c05621', '#c53030']).map(c => `<button type="button" class="cor-bol" data-cor="${c}" style="background:${c}" title="${c}"></button>`).join('')}<button type="button" class="btn sm" data-cor="" title="Voltar à cor padrão">padrão</button></div>
      <div class="lin"><span class="small muted">Intensidade dos detalhes</span><input type="range" min="0" max="100" step="5" value="${intVal(opc.intDet)}" data-intd="1" title="0 = apagada · 50 = a cor escolhida · 100 = saturada ao máximo"><span class="small muted">${intVal(opc.intDet)}%</span></div>
      <label class="ck" title="No tema escuro, as telas de Desenho, Função, Cena e 3D do Gráfico ficam escuras; marque para deixá-las sempre claras"><input type="checkbox" data-ck="grClaro" ${opc.grClaro ? 'checked' : ''}> Gráfico sempre claro (mesmo no tema escuro)</label>
      <div class="lin"><span class="small muted">Cantos das caixas</span><div class="seg">${(() => { const e = opc.estilo || (opc.reto ? 'reto' : 'medio'); const b = (v, r) => `<button class="btn sm ${e === v ? 'on' : ''}" data-set="estilo" data-v="${v}">${r}</button>`; return b('redondo', 'Arredondados') + b('medio', 'Intermediário') + b('reto', 'Retos'); })()}</div></div>
      <hr><div class="mt">Ícones</div>
      <div class="seg">${seg('icones', 'cor', 'Coloridos')}${seg('icones', 'pb', 'Preto e branco')}${seg('icones', 'nenhum', 'Sem ícones')}</div><div class="small muted">Vale para qualquer tema e também para o TexAnalyst. "Sem ícones" tira os emojis das abas e botões que já têm texto; os botões que só têm ícone mantêm o ícone.</div>
      <label class="ck"><input type="checkbox" data-ck="colorir" ${opc.colorir ? 'checked' : ''}> Colorir os enunciados no Visual</label>
      <div class="lin"><span class="small muted">Tamanho do texto</span><input type="range" min="0.7" max="1.6" step="0.05" value="${opc.zoom}" data-range="zoom"><span class="small muted">${Math.round(opc.zoom * 100)}%</span></div>`,
      documento: `      <div class="mt">Pacotes LaTeX que faltarem</div>
      <div class="seg">${[['perguntar', 'Perguntar'], ['sempre', 'Instalar sozinho'], ['nunca', 'Não instalar']].map(([v, t]) => `<button class="btn sm ${(opc.pacotes || 'perguntar') === v ? 'on' : ''}" data-set="pacotes" data-v="${v}">${t}</button>`).join('')}</div>
      <div class="mt">Largura da folha</div>
      <div class="seg">${seg('larg', 'folha', 'Folha')}${seg('larg', 'larga', 'Larga')}${seg('larg', 'total', 'Total')}</div>
      <div class="lin"><span class="small muted">Medida</span><input type="range" min="360" max="2000" step="20" value="${opc.larg === 'custom' ? (opc.largPx || 820) : ({ folha: 820, larga: 1100, total: 1400 })[opc.larg] || 820}" data-largpx="1"><span class="small muted">${opc.larg === 'custom' ? (opc.largPx || 820) + ' px' : '—'}</span></div>
      <div class="mt">Mostrar no documento</div>
      <label class="ck"><input type="checkbox" data-ck="comentarios" ${opc.comentarios ? 'checked' : ''}> Comentários (%)</label>
      <label class="ck"><input type="checkbox" data-ck="rotulos" ${opc.rotulos ? 'checked' : ''}> Rótulos (\\label)</label>`,
      paineis: `      <hr><div class="mt">Painéis (arraste as guias para combinar)</div>
      ${Dock.paineis.filter(p => p !== 'desenho' && p !== 'animacao' && !p.startsWith('ferr_')).map(p => `<label class="ck"><input type="checkbox" data-painel="${p}" ${Dock.aberto(p) ? 'checked' : ''} ${(p === 'visual' || p === 'estrutura') ? 'disabled' : ''}> ${Dock.nomes[p]}</label>`).join('')}
      <button class="mi" data-a="resetLayout">Restaurar a disposição padrão</button>
      <hr><div class="mt">Exibir</div>
      ${BARRAS.map(([k, t]) => `<label class="ck"><input type="checkbox" data-barra="${k}" ${(opc.barrasOff || {})[k] ? '' : 'checked'}> ${t}</label>`).join('')}
      <button class="mi" data-a="alternaBarras">Esconder / mostrar todas as barras ${kb('barras')}</button>
      <button class="mi" data-a="telaCheia">Tela cheia ${kb('telacheia')}</button>
      <label class="ck"><input type="checkbox" data-sm="1" ${SM ? 'checked' : ''}> Janela sem a barra do Windows <span class="small muted">(reabre a janela)</span></label>`,
      idiomas: `      <div class="mt">Idioma da interface</div>
      <div class="seg">${[['pt', 'Português'], ['en', 'English']].map(([v, t]) => `<button class="btn sm ${(opc.idiomaUI || 'pt') === v ? 'on' : ''}" data-set="idiomaUI" data-v="${v}">${t}</button>`).join('')}</div>
      <hr><div class="mt">Corretor ortográfico</div>
      <label class="ck"><input type="checkbox" data-ck="corretor" ${opc.corretor === false ? '' : 'checked'}> Ligado (Visual e TeX)</label>
      <label class="ck" title="Não sublinha o que está em \begin{thebibliography}…\end{thebibliography} nem nas entradas @article{…} de arquivos .bib: nomes e títulos em outras línguas deixam de ser marcados"><input type="checkbox" data-ck="ortIgnoraBib" ${opc.ortIgnoraBib === false ? '' : 'checked'}> Não corrigir a bibliografia (thebibliography e .bib)</label>
      <div class="ort-langs">${IDIOMAS_ORT.map(([v, t]) => `<label class="ck"><input type="checkbox" data-ortl="${v}" ${(opc.ortLang || 'pt,en').split(',').includes(v) ? 'checked' : ''}> ${t}</label>`).join('')}</div>
      <div id="ort-baixar" class="small" style="padding:0 10px 4px"></div>
      <div class="small muted" style="padding:0 10px 4px">Botão direito na palavra sublinhada: sugestões ou adicionar ao dicionário (${T_ortUsuario()} palavras suas).</div>`
    };
    cfgEl.querySelector('.cfg-abas').innerHTML = CFG_ABAS.map(([k, n]) => `<button type="button" class="${k === cfgAba ? 'on' : ''}" data-cfgaba="${k}">${n}</button>`).join('');
    cfgEl.querySelector('.cfg-corpo').innerHTML = abas[cfgAba] || '';
    desenhaDicionarios();
  }
  /** corretor: idiomas sem dicionário no computador ganham um botão "Baixar" (as listas não vêm junto com o WTeX) */
  let dicTimer = 0;
  async function desenhaDicionarios() {
    clearTimeout(dicTimer);
    if (!cfgEl || !cfgEl.querySelector('#ort-baixar')) return;
    let e; try { e = await api('/api/dicionarios/estado'); } catch (x) { return; }
    const cx = cfgEl.querySelector('#ort-baixar'); if (!cx) return;
    const falta = Object.entries(e.idiomas).filter(([, v]) => !v.instalado);
    cx.innerHTML = falta.length ? `<div class="muted">Dicionários ainda não baixados (fonte: ${esc(e.origem)}):</div>` + falta.map(([k, v]) => { const j = v.job; return `<div class="cl-bt"><span>${esc(v.nome)}</span> ${j && !j.erro && !j.ok ? `<span class="muted">${esc(j.msg)} ${j.pct ? Math.round(j.pct * 100) + '%' : ''}</span>` : `<button type="button" class="btn sm" data-dic="${k}">Baixar</button>`}${j && j.erro ? `<span class="ferr-e">${esc(j.msg)}</span>` : ''}</div>`; }).join('') : '';
    cx.querySelectorAll('[data-dic]').forEach(bt => { bt.onclick = async ev => { ev.stopPropagation(); bt.disabled = true; await post('/api/dicionarios/baixar', { idioma: bt.dataset.dic }); desenhaDicionarios(); }; });
    const baixando = falta.some(([, v]) => v.job && !v.job.erro && !v.job.ok);
    if (baixando) dicTimer = setTimeout(desenhaDicionarios, 700);
    else if (cx.dataset.baixando && Hooks.ortografiaMudou) Hooks.ortografiaMudou(true);          // acabou de instalar: o corretor recarrega
    cx.dataset.baixando = baixando ? '1' : '';
  }
  function abreConfig() {
    if (!cfgEl) {
      cfgEl = document.createElement('div'); cfgEl.className = 'pop cfg-pop'; cfgEl.hidden = true;
      cfgEl.innerHTML = '<div class="cab"><b>⚙ Configurações</b><span class="grow"></span><button class="btn sm" data-cfg="fecha">Fechar</button></div><div class="cfg-abas"></div><div class="cfg-corpo"></div>';
      document.body.appendChild(cfgEl);
      cfgEl.style.left = Math.max(8, (innerWidth - Math.min(560, innerWidth * .94)) / 2) + 'px'; cfgEl.style.top = '70px';
      const cab = cfgEl.querySelector('.cab'); let arr = null;
      cab.addEventListener('pointerdown', ev => { if (ev.target.closest('button')) return; const r = cfgEl.getBoundingClientRect(); arr = [ev.clientX - r.left, ev.clientY - r.top]; cab.setPointerCapture(ev.pointerId); });
      cab.addEventListener('pointermove', ev => { if (arr) { cfgEl.style.left = Math.max(0, ev.clientX - arr[0]) + 'px'; cfgEl.style.top = Math.max(0, ev.clientY - arr[1]) + 'px'; } });
      cab.addEventListener('pointerup', () => { arr = null; });
      cfgEl.addEventListener('click', ev => {
        const f = ev.target.closest('[data-cfg]'); if (f) { cfgEl.hidden = true; return; }
        const ab = ev.target.closest('[data-cfgaba]'); if (ab) { cfgAba = ab.dataset.cfgaba; desenhaConfig(); return; }
        trataMenuClick(ev);
      });
      cfgEl.addEventListener('change', trataMenuChange); cfgEl.addEventListener('input', trataMenuInput);
      document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && cfgEl && !cfgEl.hidden) { cfgEl.hidden = true; } });
    }
    cfgEl.hidden = false; desenhaConfig();
  }

  let recentesCache = [];
  async function abreMenu() {
    const m = $('#menu'); if (!m.hidden) { m.hidden = true; return; }
    desenhaMenu(recentesCache); m.hidden = false;
    try { recentesCache = await api('/api/recentes'); if (!m.hidden) desenhaMenu(recentesCache); } catch (e) { /* sem recentes */ }
  }
  $('#bt-menu').onclick = ev => { ev.stopPropagation(); abreMenu(); };
  document.addEventListener('click', ev => { if (!ev.target.closest('.menu-wrap')) $('#menu').hidden = true; });
  const trataMenuClick = ev => {
    const ort = ev.target.closest('input[data-ortl]');          // idiomas do corretor: quantos quiser ao mesmo tempo
    if (ort) {
      const atuais = new Set((opc.ortLang || 'pt,en').split(',').filter(Boolean)); if (ort.checked) atuais.add(ort.dataset.ortl); else atuais.delete(ort.dataset.ortl);
      opc.ortLang = IDIOMAS_ORT.map(x => x[0]).filter(l => atuais.has(l)).join(','); salvaOpc(); if (Hooks.ortografiaMudou) Hooks.ortografiaMudou(); return;
    }
    const bt2 = ev.target.closest('button[data-cortema]'); if (bt2) { opc.corTema = bt2.dataset.cortema; lembraCor('recTema', opc.corTema); salvaOpc(); aplicaOpc(); desenhaMenu(recentesCache); desenhaConfig(); return; }
    const bc = ev.target.closest('[data-cor]'); if (bc) { opc.cor = bc.dataset.cor; lembraCor('recDet', opc.cor); salvaOpc(); aplicaOpc(); desenhaMenu(recentesCache); desenhaConfig(); return; }
    const bm = ev.target.closest('[data-modom]'); if (bm) { ev.stopPropagation(); mudaModo(bm.dataset.modom); desenhaMenu(recentesCache); return; }          // redesenhar tira o botão clicado da página: sem parar o clique aqui, o menu entendia "clicou fora" e fechava
    const b = ev.target.closest('[data-a],[data-set]'); if (!b) return;
    if (b.dataset.a === 'tema') { ev.stopPropagation(); $('#bt-tema').click(); return; }          // o menu fica aberto: dá para passar por todos os temas
    if (b.dataset.set) { opc[b.dataset.set] = b.dataset.v; salvaOpc(); aplicaOpc(); desenhaMenu(recentesCache); if (b.dataset.set === 'idiomaUI' && window.WTeX.i18n) window.WTeX.i18n.liga(b.dataset.v); return; }
    $('#menu').hidden = true;
    ({ config: abreConfig, novo: novoDocumento, modelosInst: () => window.WTeX.modelosInst.abre(), abrir: abrirDialogo, salvarSessao, abrirSessao, salvar: () => salvar(), salvarComo, exportarHtml, compilar, resetLayout: () => Dock.reset(), atalhos: () => window.TexAtalhos.abre(), ajuda: () => window.TexAjuda.ajuda(), sobre: () => window.TexAjuda.sobre(), sessaoExemplos: () => window.WTeX.sessaoExemplos.abre(), restauraExemplos: () => window.WTeX.sessaoExemplos.restaura(), alternaBarras, telaCheia,
      rec: () => abrirCaminho(b.dataset.c), sessaoRec: () => abrirSessaoArq(b.dataset.c) })[b.dataset.a]();
  };
  $('#menu').addEventListener('click', trataMenuClick);
  const trataMenuChange = ev => {
    const t = ev.target;
    if (t.dataset.sm) { trocaMoldura(t.checked); return; }
    if (t.dataset.intt || t.dataset.intd) { if (t.dataset.intt) opc.intTema = +t.value; else opc.intDet = +t.value; salvaOpc(); aplicaOpc(); return; }
    if (t.dataset.corin) { opc.cor = t.value; lembraCor('recDet', t.value); salvaOpc(); aplicaOpc(); desenhaConfig(); return; }
    if (t.dataset.cortema) { opc.corTema = t.value; lembraCor('recTema', t.value); salvaOpc(); aplicaOpc(); desenhaConfig(); return; }
    if (t.dataset.barra) { opc.barrasOff = Object.assign({}, opc.barrasOff, { [t.dataset.barra]: !t.checked }); salvaOpc(); aplicaBarras(); return; }
    if (t.dataset.painel) { if (t.checked) Dock.abrir(t.dataset.painel); else Dock.fechar(t.dataset.painel); return; }
    if (t.dataset.ck) { opc[t.dataset.ck] = t.checked; salvaOpc(); aplicaOpc(); if ((t.dataset.ck === 'corretor' || t.dataset.ck === 'ortIgnoraBib') && Hooks.ortografiaMudou) Hooks.ortografiaMudou(); if (t.dataset.ck === 'comentarios' || t.dataset.ck === 'rotulos') { novoCtx(); construirPapel(); } }
  };
  $('#menu').addEventListener('change', trataMenuChange);
  const trataMenuInput = ev => {
    const t = ev.target; if (t.dataset.intt || t.dataset.intd) { if (t.dataset.intt) opc.intTema = +t.value; else opc.intDet = +t.value; aplicaOpc(); if (t.nextElementSibling) t.nextElementSibling.textContent = t.value + '%'; return; }
    if (t.dataset.corin) { opc.cor = t.value; aplicaOpc(); return; }
    if (t.dataset.cortema) { opc.corTema = t.value; aplicaOpc(); return; }
    if (t.dataset.largpx) { mudaLargura(0, +t.value); t.nextElementSibling.textContent = t.value + ' px'; return; } if (t.dataset.range) { opc[t.dataset.range] = +t.value; salvaOpc(); aplicaOpc(); t.nextElementSibling.textContent = Math.round(t.value * 100) + '%'; }
  };
  $('#menu').addEventListener('input', trataMenuInput);
  function mostraAtalhos() {
    aviso('Ctrl+S salvar · Ctrl+O abrir · Ctrl+Z / Ctrl+Y desfazer e refazer · F5 compilar · Ctrl+B Estrutura · Ctrl+Enter aplica a edição · Esc cancela · clique no texto ou na fórmula para editar · arraste as guias para combiná-las', 10000);
  }
  $('#bt-tela').onclick = telaCheia;
  iniciaSemMoldura();
  const AVISO_MODO = {
    visual: 'Modo Visual: edite direto no texto e nas fórmulas, sem código LaTeX. A barra de cima tem os recursos do LaTeX.',
    hibrido: 'Modo Híbrido: o texto se edita direto, como no Modo Visual; ao clicar numa fórmula abre a janela com o código LaTeX.',
    codigo: 'Modo TeX: edição por código LaTeX.'
  };
  function mudaModo(m) {
    if (opc.modo === m) return;
    fechaTudo(true); opc.modo = m; salvaOpc(); aplicaOpc(); novoCtx(); construirPapel(); aviso(AVISO_MODO[m], 4500);
  }
  let menuModo = null;
  const fechaMenuModo = () => { if (menuModo) { menuModo.remove(); menuModo = null; } document.removeEventListener('pointerdown', foraMenuModo, true); document.removeEventListener('keydown', teclaMenuModo, true); };
  const foraMenuModo = ev => { if (menuModo && !menuModo.contains(ev.target) && ev.target !== $('#bt-modo')) fechaMenuModo(); };
  const teclaMenuModo = ev => { if (ev.key === 'Escape') { ev.preventDefault(); fechaMenuModo(); } };
  $('#bt-modo').onclick = ev => {
    if (menuModo) { fechaMenuModo(); return; }
    const itens = [['codigo', 'Modo TeX', 'edição por código LaTeX'], ['visual', 'Modo Visual', 'texto e fórmulas editados direto, sem código'], ['hibrido', 'Modo Híbrido', 'texto direto; as fórmulas abrem a janela com o código']];
    menuModo = document.createElement('div'); menuModo.className = 'ctxmenu modo-menu';
    menuModo.innerHTML = itens.map(([id, nome, dica]) => `<button type="button" class="cm-i" data-m="${id}"><span class="ck">${opc.modo === id ? '✓' : ''}</span><b>${nome}</b><small class="muted">${dica}</small></button>`).join('');
    document.body.appendChild(menuModo);
    const r = ev.currentTarget.getBoundingClientRect();
    menuModo.style.left = Math.max(8, Math.min(r.right - menuModo.offsetWidth, innerWidth - menuModo.offsetWidth - 8)) + 'px'; menuModo.style.top = (r.bottom + 4) + 'px';
    menuModo.addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (!b) return; fechaMenuModo(); mudaModo(b.dataset.m); });
    document.addEventListener('pointerdown', foraMenuModo, true); document.addEventListener('keydown', teclaMenuModo, true);
  };
  $('#bt-salvar').onclick = () => salvar(); $('#bt-compilar').onclick = compilar;
  $('#bt-desfaz').onclick = desfazer; $('#bt-refaz').onclick = refazer;

  document.addEventListener('keydown', ev => {
    const ctrl = ev.ctrlKey || ev.metaKey; const k = ev.key.toLowerCase();
    const emCampo = ev.target.closest && ev.target.closest('textarea, input, math-field, [contenteditable]');
    const A = window.TexAtalhos, casa = id => !!A && A.casa(ev, id);          // teclas configuráveis (atalhos.js)
    if (casa('salvar')) { ev.preventDefault(); salvar(); }
    else if (casa('abrir')) { ev.preventDefault(); abrirDialogo(); }
    else if (casa('novo')) { ev.preventDefault(); novoDocumento(); }
    else if (casa('estrutura') && !emCampo) { ev.preventDefault(); Dock.alternaLado('esq'); }
    else if (ctrl && k === 'z' && !emCampo && !ev.shiftKey) { ev.preventDefault(); desfazer(); }
    else if (ctrl && (k === 'y' || (k === 'z' && ev.shiftKey)) && !emCampo) { ev.preventDefault(); refazer(); }
    else if (casa('compilar')) { ev.preventDefault(); compilar(); }
    else if (casa('telacheia')) { ev.preventDefault(); telaCheia(); }
    else if (casa('barras')) { ev.preventDefault(); alternaBarras(); }
    else if (casa('faixa') && modoVis()) { ev.preventDefault(); alternaFaixa(); }
  });

  /* ------------------------------------------------------------ início */
  // com salvamento automático não precisa perguntar; só avisa quando o documento não tem arquivo ainda
  window.addEventListener('beforeunload', ev => { salvaAoFechar(); sincronizaConfig(true); if ((S.sujo && !S.caminho) || docs.some((d, i) => i !== atual && d.sujo && !d.caminho)) { ev.preventDefault(); ev.returnValue = ''; } });
  window.addEventListener('pagehide', () => { salvaAoFechar(); sincronizaConfig(true); try { navigator.sendBeacon('/api/fechando'); } catch (e) { /* ignora */ } });

  /* ---- configurações (aparência, disposição das guias, zoom…): guardadas no navegador e também em dados\config.json */
  let cfgUltimo = '';
  function chavesWtex() { const o = {}; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith('wtex_')) o[k] = localStorage.getItem(k); } } catch (e) { /* sem armazenamento */ } return o; }
  function sincronizaConfig(final) {
    const s = JSON.stringify(chavesWtex()); if (s === cfgUltimo) return; cfgUltimo = s;
    const corpo = JSON.stringify({ chaves: JSON.parse(s) });
    try { if (final) navigator.sendBeacon('/api/config', new Blob([corpo], { type: 'application/json' })); else fetch('/api/config', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: corpo }).catch(() => {}); } catch (e) { /* ignora */ }
  }
  setInterval(() => sincronizaConfig(false), 2000);          // o primeiro envio grava no servidor o que já estava no navegador
  setInterval(() => fetch('/api/ping').catch(() => {}), 15000);
  /* arquivos abertos pelo Explorador com o WTeX já no ar: cada um vai para uma guia da área certa */
  const DO_GRAFICO = /\.(wgeo|wfun|w3d|wsim|wd3|wscn|geo|tikz|py)$/i;
  async function abrirPedido(c) {
    try {
      if (DO_GRAFICO.test(c)) { await window.WTeX.formato('grafico'); await window.WTeX.formatoAbre('grafico', c); }
      else { await window.WTeX.formato('documento'); await abrirCaminho(c); }
    } catch (e) { aviso('Não consegui abrir ' + c + ': ' + e.message, 6000); }
  }
  let pedidosOcupado = false, pedidosLigado = false;
  async function consultaPedidos() {
    if (pedidosOcupado || !pedidosLigado) return;
    pedidosOcupado = true;
    try { for (const c of (await (await fetch('/api/pedidos')).json()).abrir || []) await abrirPedido(c); } catch (e) { /* servidor reiniciando */ }
    pedidosOcupado = false;
  }
  setInterval(consultaPedidos, 1500);
  if (window.TexRico) window.TexRico.aoNovoComando = abrirComandoNovo;
  if (window.TexRico) window.TexRico.aoNovaFormula = w => abrirFormulaNo(w, true);          // Modo Híbrido: a fórmula recém-inserida abre direto a janela de código
  /* botão de tema (ao lado do ☰): mostra o tema atual (☀ claro, ☾ escuro, ◐ automático) e a cada clique passa para o próximo: claro → escuro → automático */
  (function () {
    const bt = $('#bt-tema'); if (!bt) return;
    const NOMES = { claro: 'claro', escuro: 'escuro', auto: 'automático (claro das 6h às 18h)', custom: 'personalizado' }, ICONE = { claro: '☀', escuro: '☾', auto: '◐', custom: '🎨' }, PROX = { claro: 'escuro', escuro: 'auto', auto: 'custom', custom: 'claro' };
    const rot = () => { const t = opc.tema in ICONE ? opc.tema : 'auto'; bt.textContent = ICONE[t]; bt.title = 'Tema ' + NOMES[t] + ' — clique para mudar para ' + NOMES[PROX[t]]; };
    bt.onclick = () => { const t = opc.tema in PROX ? opc.tema : 'auto'; opc.tema = PROX[t]; salvaOpc(); aplicaOpc(); rot(); };
    new MutationObserver(rot).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] }); rot(); setInterval(rot, 1500);          // o menu ☰ também muda o tema
  })();
  window.WTeX = { novoDeTexto: (texto, nome) => { novaGuia(texto, { caminho: '', sujo: true }); S.sujo = true; atualizaTitulo(); aviso(`Documento novo (${nome}). Use Salvar para escolher o local.`); }, reordenaDoc, reordenaPdf, aplicaTexto, fechaPendencias, dpiParaLargura, get paleta() { return window.TexPaleta; }, garantePacotes, hooks: Hooks, post, api, ligaLupa, carregaHi, pdfsAbertos, desenhaGuiasPdf, aviso, abrirAdicionar, modelosAdicionar, preencher, rotuloNovo, soltarImagens, htmlSimbolo, corEnv, classeChip, atualizaTitulo, novoCtx, reconstroi, salvaOpc, aplicaOpc, ls, opc, esc, S, P, R, Dock, docs, trocarPara, fechaDoc, novaGuia, guardaDoc, get atual() { return atual; }, transacao, abrirCaminho, abreArquivos, editarBloco, abrirFormula, elBloco, irParaBloco, textoCompleto, desenhaLateral, corDe, marcaEstrutura, abrirFormulaNo, abrePdfs, get pdfAtivo() { return pdfAtivo; }, atualizaPdf, aplicaEdicao, fechaTudo, compilar, inserir, acharMath, opc, desenhaTudo, pdfFonte, ativaPdfDoc: () => (pdfAtivo !== 'doc' ? ativaPdf('doc') : Promise.resolve()) };

  (async function inicio() {
    aplicaOpc(); atualizaDesfaz(); aplicaFiltrosAbertos();
    Dock.init($('#corpo'), $('#pecas'), { aoMudar: marcaBotoes }); Dock.ligaEventos();
    fetch('/api/ping').catch(() => {}); const etapa = v => fetch('/api/pronto?p=' + v).catch(() => {});          // andamento da abertura (a barra de carregamento do splash.py)
    etapa(0.25);
    // reabre os arquivos da última sessão (cada um na sua guia); sem sessão anterior, abre o exemplo
    const pedido = new URLSearchParams(location.search).get('abrir');
    const url = pedido && !DO_GRAFICO.test(pedido) ? pedido : null;          // os do Gráfico são abertos depois, na área deles
    const salvo = ls.get('abertos', { lista: [], ativo: '' });
    let lista = Array.isArray(salvo.lista) ? salvo.lista.slice() : [];
    if (url) lista = lista.filter(c => normCam(c) !== normCam(url)).concat([url]);
    try { if (!lista.length) lista = [(await api('/api/inicial')).caminho]; } catch (e) { /* sem exemplo */ }
    const alvo = url || salvo.ativo || lista[0];
    for (const c of lista) { await abrirCaminho(c, false, true); etapa(0.25 + 0.5 * (lista.indexOf(c) + 1) / lista.length); }
    let idx = docs.findIndex(d => normCam(d.caminho) === normCam(alvo)); if (idx < 0) idx = 0;
    if (!docs.length) { novaGuia(MODELO, { caminho: '', sujo: false }); aviso('Não foi possível abrir o exemplo; começando com um documento novo.', 5000); }
    else { atual = idx; etapa(0.85); restauraDoc(docs[idx]); finalizaTroca(); }
    etapa(0.97);
    await Promise.race([new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))), new Promise(r => setTimeout(r, 900))]);          // a janela já foi pintada (ou, com a janela escondida, passou 0,9 s): a abertura de carregamento pode sair
    fetch('/api/pronto').catch(() => {});
    pedidosLigado = true;          // só agora a janela pode receber arquivos
    if (pedido && DO_GRAFICO.test(pedido)) await abrirPedido(pedido);
    if (new URLSearchParams(location.search).get('sessao') === 'exemplos' && window.WTeX.sessaoExemplos) setTimeout(() => window.WTeX.sessaoExemplos.abre(), 400);          // atalho: abrir já na sessão de exemplos
  })();
})();
