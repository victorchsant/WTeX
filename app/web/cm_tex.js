/* WTeX — guia TeX com CodeMirror (opcional, em "Aa ▾" > Editor). Com ele, a linha comprida quebra na tela continuando alinhada ao recuo dela; o arquivo não muda.
   O resto do programa continua falando com o campo de sempre (#cod): enquanto o CodeMirror está ligado, valor, seleção, rolagem e medidas desse campo passam a ser
   os do CodeMirror, as teclas e os eventos são repassados a ele, e as marcações das camadas (busca, erros, ortografia, pares, destaques) são copiadas para dentro.
   Com "Editor atual" (o padrão) nada disto é carregado nem instalado. */
(function () {
  'use strict';
  const T = window.WTeX, SX = window.TexSintaxe, opc = T.opc;
  const ta = document.getElementById('cod'); if (!ta) return;
  const caixa = ta.parentElement, BASE = 'vendor/codemirror/';
  const PAD = 8;          // o mesmo espaço interno do campo atual (as medidas de altura do programa contam com ele)
  let cm = null, raiz = null, carga = null, observa = [], redim = null, cache = null, toks = null, ultimoTopo = 0, escondido = false;

  function carrega() {
    if (window.CodeMirror) return Promise.resolve();
    if (carga) return carga;
    carga = new Promise((ok, falha) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = BASE + 'codemirror.css'; document.head.insertBefore(css, document.querySelector('link[rel=stylesheet]'));          // antes do estilo do WTeX, que prevalece
      const s = document.createElement('script'); s.src = BASE + 'codemirror.js'; s.onload = () => ok(); s.onerror = () => { carga = null; falha(new Error('não foi possível carregar o CodeMirror')); }; document.head.appendChild(s);
    });
    return carga;
  }

  /* ------------------------------------------------------------ o campo #cod passa a repassar para o CodeMirror */
  const valor = () => (cache === null ? (cache = cm.getValue()) : cache);
  const idx = pos => cm.indexFromPos(pos), pos = i => cm.posFromIndex(Math.max(0, i));
  function defineValor(v) {
    v = String(v).replace(/\r\n?/g, '\n'); const a = valor(); if (v === a) return;
    let p = 0; const n = Math.min(a.length, v.length); while (p < n && a.charCodeAt(p) === v.charCodeAt(p)) p++;
    let s = 0; while (s < n - p && a.charCodeAt(a.length - 1 - s) === v.charCodeAt(v.length - 1 - s)) s++;
    const topo = cm.getScrollInfo().top;
    cm.operation(() => cm.replaceRange(v.slice(p, v.length - s), pos(p), pos(a.length - s), '+wtex'));          // só o miolo que mudou
    cm.clearHistory(); cm.scrollTo(null, topo);          // como no campo atual: texto trocado pelo programa não entra no Ctrl+Z do editor (o ↶ do documento cuida disso)
  }
  function trocaFaixa(texto, ini, fim, modo) {
    const a = idx(cm.getCursor('from')), b = idx(cm.getCursor('to')), s = ini === undefined ? a : ini, e = fim === undefined ? b : fim;
    cm.replaceRange(texto, pos(s), pos(e), '+wtex-edita');
    const f = s + texto.length;
    if (modo === 'end') cm.setSelection(pos(f), pos(f), { scroll: false }); else if (modo === 'select') cm.setSelection(pos(s), pos(f), { scroll: false }); else if (modo === 'start') cm.setSelection(pos(s), pos(s), { scroll: false });
  }
  const info = () => cm.getScrollInfo();
  const PROPS = {
    value: [valor, defineValor],
    selectionStart: [() => idx(cm.getCursor('from')), v => cm.setSelection(pos(v), cm.getCursor('to'), { scroll: false })],
    selectionEnd: [() => idx(cm.getCursor('to')), v => cm.setSelection(cm.getCursor('from'), pos(v), { scroll: false })],
    scrollTop: [() => info().top, v => cm.scrollTo(null, v)],
    scrollLeft: [() => info().left, v => cm.scrollTo(v, null)],
    scrollHeight: [() => info().height], scrollWidth: [() => info().width],
    clientHeight: [() => raiz.clientHeight], clientWidth: [() => raiz.clientWidth], offsetHeight: [() => raiz.offsetHeight], offsetWidth: [() => raiz.offsetWidth]
  };
  const METODOS = {
    focus: () => cm.focus(),
    blur: () => cm.getInputField().blur(),
    select: () => cm.execCommand('selectAll'),
    setSelectionRange: (a, b) => cm.setSelection(pos(a), pos(b), { scroll: false }),
    setRangeText: trocaFaixa,
    getBoundingClientRect: () => raiz.getBoundingClientRect()
  };
  function instala() {
    Object.entries(PROPS).forEach(([k, [le, poe]]) => Object.defineProperty(ta, k, { configurable: true, get: le, set: poe || (() => {}) }));
    Object.entries(METODOS).forEach(([k, f]) => Object.defineProperty(ta, k, { configurable: true, writable: true, value: f }));
    /** retângulo na tela do trecho que começa em `off` (para a lista de preenchimento e o anel do ponto exato) */
    ta._retangulo = (a, b) => { const p = cm.charCoords(pos(a), 'window'), q = cm.charCoords(pos(b === undefined ? a : b), 'window'); return { x: p.left, y: p.top, h: p.bottom - p.top, w: q.top === p.top ? Math.max(0, q.left - p.left) : 0 }; };
    ta._indiceNoPonto = (x, y) => { const p = cm.coordsChar({ left: x, top: y }, 'window'), q = cm.charCoords(p, 'window'); return y >= q.top - 2 && y <= q.bottom + 2 ? idx(p) : -1; };
    ta._yDaLinha = n => cm.heightAtLine(Math.max(0, Math.min(cm.lineCount(), n - 1)), 'local') + PAD;
    ta._yDoOffset = o => cm.charCoords(pos(o), 'local').top + PAD;
    ta._linhaDoY = y => cm.lineAtHeight(Math.max(0, y - PAD), 'local') + 1;
  }
  function desinstala() {
    Object.keys(PROPS).concat(Object.keys(METODOS)).forEach(k => { delete ta[k]; });
    delete ta._retangulo; delete ta._indiceNoPonto; delete ta._yDaLinha; delete ta._yDoOffset; delete ta._linhaDoY;
  }

  /* ------------------------------------------------------------ recuo nas linhas quebradas */
  const medida = document.createElement('canvas').getContext('2d');
  function larguraEspaco() { const cs = getComputedStyle(cm.display.lineDiv); medida.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`; return medida.measureText('          ').width / 10 || cm.defaultCharWidth(); }
  let espaco = 0;
  function recuaLinha(_, linha, el) {
    const m = /^[ \t]+/.exec(linha.text);
    if (!m) { el.style.textIndent = ''; el.style.paddingLeft = PAD + 'px'; return; }
    if (!espaco) espaco = larguraEspaco();
    const colunas = window.CodeMirror.countColumn(m[0], null, cm.getOption('tabSize')), max = Math.max(60, (raiz.clientWidth || 600) * 0.6);          // recuo enorme não pode espremer o texto
    const px = Math.min(max, colunas * espaco);
    el.style.textIndent = '-' + px + 'px'; el.style.paddingLeft = (PAD + px) + 'px';
  }

  /* ------------------------------------------------------------ cores da sintaxe (as mesmas do editor atual), só no trecho à vista */
  let marcasSx = [], relogioSx = 0, janela = null;
  function pintaCores(forca) {
    if (!cm) return;
    const v = valor(), liga = opc.codSintaxe !== false, vp = cm.getViewport();
    if (!forca && janela && janela.v === v && janela.de <= vp.from && janela.ate >= vp.to) return;
    cm.operation(() => {
      marcasSx.forEach(m => m.clear()); marcasSx = []; janela = null;
      if (!liga) return;
      if (!toks || toks.v !== v) toks = { v, l: SX.tokens(v) };
      const de = Math.max(0, vp.from - 40), ate = Math.min(cm.lineCount(), vp.to + 40), a = idx({ line: de, ch: 0 }), b = idx({ line: ate, ch: 0 });
      const l = toks.l; let lo = 0, hi = l.length; while (lo < hi) { const m = (lo + hi) >> 1; if (l[m][1] <= a) lo = m + 1; else hi = m; }
      for (let k = lo; k < l.length && l[k][0] < b; k++) marcasSx.push(cm.markText(pos(l[k][0]), pos(l[k][1]), { className: 'sx-' + l[k][2] }));
      janela = { v, de, ate };
    });
  }
  const agendaCores = (ms, forca) => { clearTimeout(relogioSx); relogioSx = setTimeout(() => pintaCores(forca), ms); };

  /* ------------------------------------------------------------ marcações das camadas do editor atual, copiadas para dentro */
  const CAMADAS = ['cod-mrc', 'cod-err', 'cod-orto', 'cod-par', 'cod-hl'];
  const marcas = {};
  function copiaCamada(id) {
    if (!cm) return;
    const el = document.getElementById(id); if (!el) return;
    const achados = []; let o = 0;
    const anda = no => {
      if (no.nodeType === 3) { o += no.nodeValue.length; return; }
      const ini = o; no.childNodes.forEach(anda);
      if (no !== el && no.tagName === 'MARK' && o > ini) achados.push([ini, o, no.className, no.getAttribute('style') || '']);
    };
    anda(el);
    cm.operation(() => {
      (marcas[id] || []).forEach(m => m.clear());
      const n = valor().length;
      marcas[id] = achados.filter(a => a[0] < n).map(([a, b, cls, estilo]) => cm.markText(pos(a), pos(Math.min(n, b)), { className: 'cmw cmw-' + id.slice(4) + (cls ? ' ' + cls.split(/\s+/).map(c => 'cmw-' + c).join(' ') : ''), css: estilo }));
    });
  }
  /* fundo colorido por ambiente (camada #cod-cor): faixas de linhas inteiras */
  const folha = document.createElement('style'); document.head.appendChild(folha);
  const classesFundo = new Map(); let linhasFundo = [];
  function copiaFundo() {
    if (!cm) return;
    const el = document.getElementById('cod-cor'); if (!el) return;
    cm.operation(() => {
      linhasFundo.forEach(([h, c]) => cm.removeLineClass(h, 'background', c)); linhasFundo = [];
      let linha = 0;
      el.querySelectorAll('.cor-run').forEach(r => {
        const n = r.textContent.split('\n').length, estilo = r.getAttribute('style') || '';
        if (estilo.trim()) {
          let c = classesFundo.get(estilo); if (!c) { c = 'cmw-fundo-' + classesFundo.size; classesFundo.set(estilo, c); folha.appendChild(document.createTextNode(`.cm-wtex .${c}{${estilo}}\n`)); }
          for (let k = linha; k < linha + n && k < cm.lineCount(); k++) linhasFundo.push([cm.addLineClass(k, 'background', c), c]);
        }
        linha += n;
      });
    });
  }

  /* ------------------------------------------------------------ eventos: o programa os ouve no campo de sempre */
  const avisa = ev => ta.dispatchEvent(ev);
  function liga(textoAtual, topo, sel, comFoco) {
    cm = window.CodeMirror(el => { raiz = el; caixa.insertBefore(el, ta); }, {
      value: textoAtual, lineNumbers: false, lineWrapping: true, tabSize: +opc.codTabLarg || 4, indentWithTabs: true, spellcheck: false, inputStyle: 'textarea', dragDrop: true, undoDepth: 500, viewportMargin: 30,
      extraKeys: { Tab: false, 'Shift-Tab': false, 'Ctrl-D': false },          // o recuo (Tab / Shift+Tab / Enter) é o do próprio WTeX, igual ao do editor atual
      configureMouse: () => ({ addNew: false })          // Ctrl+clique é "Ver no PDF", não um segundo cursor
    });
    raiz.classList.add('cm-wtex'); caixa.classList.add('com-cm'); ta._cm = cm; cache = null; toks = null; janela = null; espaco = 0;
    cm.on('renderLine', recuaLinha);
    instala();
    cm.on('changes', (_, mud) => {
      cache = null; agendaCores(valor().length > 60000 ? 180 : 30, true);
      const usuario = mud.find(c => c.origin !== '+wtex' && c.origin !== '+wtex-edita' && c.origin !== 'setValue');
      if (usuario) avisa(new InputEvent('input', { bubbles: true, inputType: usuario.origin === 'undo' ? 'historyUndo' : usuario.origin === 'redo' ? 'historyRedo' : 'insertText' }));
    });
    cm.on('viewportChange', () => agendaCores(40));
    cm.on('scroll', () => { if (raiz.clientHeight) ultimoTopo = info().top; avisa(new Event('scroll')); });
    cm.on('focus', () => { ta._cmFoco = true; avisa(new FocusEvent('focus')); avisa(new FocusEvent('focusin', { bubbles: true })); });
    cm.on('blur', () => { ta._cmFoco = false; avisa(new FocusEvent('blur')); avisa(new FocusEvent('focusout', { bubbles: true })); });
    const repassaTecla = (_, ev) => {
      if (ev.defaultPrevented || ev.isComposing) return;
      const c = new KeyboardEvent(ev.type, { key: ev.key, code: ev.code, location: ev.location, ctrlKey: ev.ctrlKey, shiftKey: ev.shiftKey, altKey: ev.altKey, metaKey: ev.metaKey, repeat: ev.repeat, bubbles: true, cancelable: true });
      ev.stopPropagation();          // quem ouve no documento recebe a cópia (não as duas)
      avisa(c); if (c.defaultPrevented) ev.preventDefault();
    };
    cm.on('keydown', repassaTecla); cm.on('keyup', repassaTecla);
    const copiaMouse = ev => new MouseEvent(ev.type, { bubbles: true, cancelable: true, clientX: ev.clientX, clientY: ev.clientY, screenX: ev.screenX, screenY: ev.screenY, button: ev.button, buttons: ev.buttons, ctrlKey: ev.ctrlKey, shiftKey: ev.shiftKey, altKey: ev.altKey, metaKey: ev.metaKey });
    raiz.addEventListener('click', ev => { ev.stopPropagation(); const c = copiaMouse(ev); avisa(c); if (c.defaultPrevented) ev.preventDefault(); });
    ['mousemove', 'mouseleave'].forEach(t => raiz.addEventListener(t, ev => avisa(copiaMouse(ev))));
    raiz.addEventListener('contextmenu', ev => {
      const p = cm.coordsChar({ left: ev.clientX, top: ev.clientY }, 'window'), o = idx(p);
      if (!(o >= ta.selectionStart && o <= ta.selectionEnd && ta.selectionEnd > ta.selectionStart)) cm.setCursor(p, null, { scroll: false });          // o botão direito leva o cursor até lá, como no campo atual
      cm.focus();
      const c = copiaMouse(ev); avisa(c);
      ev.stopPropagation(); if (c.defaultPrevented) ev.preventDefault();
    }, true);
    CAMADAS.concat('cod-cor').forEach(id => {
      const el = document.getElementById(id); if (!el) return;
      const f = id === 'cod-cor' ? copiaFundo : () => copiaCamada(id);
      const o = new MutationObserver(() => f()); o.observe(el, { childList: true, subtree: true, characterData: true }); observa.push(o);
    });
    // fonte, tamanho, paleta ou "colorir" mudaram (guia_tex.js escreve no contêiner do campo)
    const estilo = new MutationObserver(() => { if (!cm) return; cm.setOption('tabSize', +opc.codTabLarg || 4); espaco = 0; cm.refresh(); pintaCores(true); });
    estilo.observe(caixa, { attributes: true, attributeFilter: ['style', 'class'] }); observa.push(estilo);
    if (window.ResizeObserver) {          // voltou a aparecer ou mudou de largura: o CodeMirror precisa medir de novo
      let larg = 0;
      redim = new ResizeObserver(() => {
        if (!cm) return;
        if (!raiz.clientHeight) { escondido = true; return; }
        const mudou = raiz.clientWidth !== larg; larg = raiz.clientWidth;
        if (escondido || mudou) { const y = ultimoTopo; cm.refresh(); if (escondido) cm.scrollTo(null, y); escondido = false; pintaCores(true); }
      });
      redim.observe(raiz);
    }
    cm.setSelection(pos(sel[0]), pos(sel[1]), { scroll: false });
    document.fonts && document.fonts.ready.then(() => { if (cm) { espaco = 0; cm.refresh(); } });
    cm.refresh(); cm.scrollTo(null, topo); pintaCores(true); CAMADAS.forEach(copiaCamada); copiaFundo();
    if (comFoco) cm.focus();
  }
  function desliga() {
    if (!cm) return;
    const texto = valor(), topo = info().top, sel = [ta.selectionStart, ta.selectionEnd];
    observa.forEach(o => o.disconnect()); observa = []; if (redim) redim.disconnect(); redim = null; clearTimeout(relogioSx);
    desinstala(); raiz.remove(); raiz = null; cm = null; cache = null; delete ta._cm; delete ta._cmFoco; caixa.classList.remove('com-cm');
    Object.keys(marcas).forEach(k => delete marcas[k]); linhasFundo = []; marcasSx = []; janela = null;
    ta.value = texto; ta.setSelectionRange(sel[0], sel[1]); ta.scrollTop = topo;
    repinta();
  }
  const repinta = () => { if (T.hooks.aoCod) T.hooks.aoCod(); };

  /** põe o editor escolhido (opc.editorTex: 'cm' = CodeMirror; qualquer outra coisa = o atual) */
  let aplicando = Promise.resolve();
  function aplica() {
    aplicando = aplicando.then(async () => {
      const quer = opc.editorTex !== 'atual';          // padrão: CodeMirror; só quem escolheu "Atual" em Aa > Editor fica com o campo simples
      if (quer === !!cm) return;
      if (!quer) { desliga(); return; }
      try { await carrega(); } catch (e) { T.aviso('Não consegui abrir o CodeMirror; continuo com o editor atual. ' + e.message, 7000); return; }
      const texto = ta.value, topo = ta.scrollTop, sel = [ta.selectionStart, ta.selectionEnd], foco = document.activeElement === ta;
      try { liga(texto, topo, sel, foco); repinta(); }
      catch (e) { console.error(e); try { if (cm) desliga(); else desinstala(); } catch (x) { /* volta ao atual */ } caixa.classList.remove('com-cm'); T.aviso('O CodeMirror falhou ao abrir; voltei ao editor atual.', 7000); }
    });
    return aplicando;
  }
  const antes = T.hooks.aoMudarGuias;
  T.hooks.aoMudarGuias = () => { if (cm && T.Dock.visivel('tex')) { cm.refresh(); if (escondido) { cm.scrollTo(null, ultimoTopo); escondido = false; } pintaCores(true); } else if (cm) escondido = true; if (antes) antes(); };
  T.TexCM = { aplica, ativo: () => !!cm, editor: () => cm };
  setTimeout(aplica, 0);
})();
