/* WTeX — guia TeX integrada: organizador do código (indentação, espaços extras), fundo colorido por ambiente de enunciado,
   Estrutura ⇄ TeX (clicar leva o TeX até lá; o cursor do TeX marca o item da Estrutura) e TeX ⇄ PDF (botão "Ver no PDF", Ctrl+clique). */
(function () {
  'use strict';
  const T = window.WTeX, S = T.S, P = T.P, O = window.TexOrg, opc = T.opc, $ = s => document.querySelector(s);
  const ta = $('#cod'), cor = $('#cod-cor');
  const LH = () => parseFloat(getComputedStyle(ta).lineHeight) || 18.85;
  /* o campo quebra as linhas compridas na tela: a altura de uma linha do CÓDIGO não é mais (n-1) × altura de linha; as medidas vêm do campo_codigo.js */
  const yL = n => (T.campoCodigo ? T.campoCodigo.yDaLinha(ta, n) : (n - 1) * LH());          // altura do começo da linha n (1…)
  const linhaDoY = y => (T.campoCodigo ? T.campoCodigo.linhaDoY(ta, y) : Math.floor(y / LH()) + 1);          // linha do código que está na altura y (medida exata, com as linhas quebradas)

  /* ---- linhas do código ⇄ blocos do documento */
  const texto = () => P.serializar(S.doc);
  const inicioDoBloco = i => { let pos = S.doc.pre.length + S.doc.lead.length; for (let q = 0; q < i; q++) pos += S.doc.blocos[q].src.length + S.doc.blocos[q].ws.length; return pos; };
  function linhaDoBloco(i) { return texto().slice(0, inicioDoBloco(i)).split('\n').length; }          // 1-based
  function blocoDaLinha(linha) {
    const txt = texto(); let off = 0;
    for (let k = 1; k < linha; k++) { const p = txt.indexOf('\n', off); if (p < 0) break; off = p + 1; }
    let pos = S.doc.pre.length + S.doc.lead.length; if (off < pos) return -1;
    for (let i = 0; i < S.doc.blocos.length; i++) { const b = S.doc.blocos[i]; if (off < pos + b.src.length + b.ws.length) return i; pos += b.src.length + b.ws.length; }
    return S.doc.blocos.length - 1;
  }

  /* ---- Estrutura → TeX: clicar num item leva o TeX até o começo do bloco */
  T.hooks.estruturaIr = i => {
    if (!T.Dock.visivel('tex') || !S.doc || !S.doc.blocos[i]) return;
    const n = linhaDoBloco(i), linhas = ta.value.split('\n'); if (n > linhas.length) return;
    let ini = 0; for (let q = 0; q < n - 1; q++) ini += linhas[q].length + 1;
    try { ta.setSelectionRange(ini, ini + linhas[n - 1].length); } catch (e) { /* ignora */ }
    ta.scrollTop = Math.max(0, yL(n) - ta.clientHeight * 0.25);
  };
  /* ---- TeX → Estrutura: o item da Estrutura acompanha o cursor */
  let syncT = 0;
  function sincronizaEstrutura() {
    clearTimeout(syncT);
    syncT = setTimeout(() => {
      if (!S.doc || !T.Dock.visivel('tex') || !(ta._cmFoco || document.activeElement === ta)) return;
      const l = ta.value.slice(0, ta.selectionStart).split('\n').length, i = blocoDaLinha(l);
      T.marcaEstrutura(i);
    }, 120);
  }
  ['keyup', 'click', 'focus'].forEach(e => ta.addEventListener(e, sincronizaEstrutura));

  /* ---- TeX → PDF e PDF → TeX */
  let ultimo = 'tex';          // onde você editou por último (para o Ctrl+clique no PDF escolher o destino)
  document.addEventListener('focusin', ev => { const t = ev.target; if (t === ta) ultimo = 'tex'; else if (t && t.closest && t.closest('#papel, .pop')) ultimo = 'visual'; });
  T.hooks.destinoPdf = () => { const v = T.Dock.visivel('visual'), x = T.Dock.visivel('tex'); return v && x ? ultimo : x ? 'tex' : v ? 'visual' : 'tex'; };
  ta.addEventListener('click', ev => { if (ev.ctrlKey && T.hooks.mostrarNoPdf) { ev.preventDefault(); T.hooks.mostrarNoPdf(); } });
  $('#cod-pdf').onclick = () => { if (T.hooks.mostrarNoPdf) T.hooks.mostrarNoPdf(); };          // sem ta.focus(): focar um campo com o cursor na linha 1 rolava o código de volta ao começo, e o PDF ia para o começo junto

  /* ---- fundo colorido por ambiente (camada atrás do campo, como a busca e o corretor) */
  const hex = c => c;
  function ambientesColoridos() {
    const m = new Map(); const thm = (S.doc && S.doc.cfg && S.doc.cfg.thm) || {};
    Object.keys(thm).forEach(e => m.set(e, T.corEnv(e)));
    m.set('proof', T.corDe('provas'));
    return m;
  }
  function pintaCor() {
    if (!opc.corTex || !S.doc || !T.Dock.visivel('tex')) { cor.innerHTML = ''; return; }
    const cores = ambientesColoridos(), r = O.ambientesPorLinha(ta.value, [...cores.keys()]), linhas = ta.value.split('\n');
    const e = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    let h = '', k = 0;
    while (k < r.length) {
      let j = k; while (j < r.length && r[j] === r[k]) j++;
      const fundo = r[k] ? `background:color-mix(in srgb, ${hex(cores.get(r[k]))} 17%, transparent);` : '';
      h += `<div class="cor-run" style="${fundo}">${linhas.slice(k, j).map(l => e(l) || '​').join('\n')}</div>`; k = j;          // o texto (invisível) faz a faixa ter a altura certa mesmo quando a linha quebra na tela
    }
    cor.innerHTML = h; cor.scrollTop = ta.scrollTop; cor.scrollLeft = ta.scrollLeft;
  }
  let corT = 0; const agendaCor = () => { clearTimeout(corT); corT = setTimeout(pintaCor, 120); };
  ta.addEventListener('input', agendaCor);
  ta.addEventListener('scroll', () => { cor.scrollTop = ta.scrollTop; cor.scrollLeft = ta.scrollLeft; });
  const antigoAoCod = T.hooks.aoCod; T.hooks.aoCod = () => { if (antigoAoCod) antigoAoCod(); agendaCor(); };
  const botaoFundo = $('#cod-fundo');
  const marcaFundo = () => { botaoFundo.classList.toggle('on', !!opc.corTex); };
  botaoFundo.onclick = () => { opc.corTex = !opc.corTex; T.salvaOpc(); marcaFundo(); pintaCor(); };
  marcaFundo();

  /* ---- organizador */
  let pop = null;
  const fechaPop = () => { if (pop) { pop.remove(); pop = null; } document.removeEventListener('pointerdown', foraPop, true); document.removeEventListener('keydown', teclaPop, true); };
  const foraPop = ev => { if (pop && !pop.contains(ev.target) && ev.target !== $('#cod-org')) fechaPop(); };
  const teclaPop = ev => { if (ev.key === 'Escape') { ev.preventDefault(); fechaPop(); } };
  function organizar() {
    const v = ta.value, nv = O.organiza(v, { indent: opc.orgIndent !== false, espacos: opc.orgEspacos !== false, quebras: opc.orgQuebras !== false, juntaMath: opc.orgMath !== false, unidade: unidade() });
    if (nv === v) { T.aviso('O código já está organizado.'); return; }
    const linha = v.slice(0, ta.selectionStart).split('\n').length, topo = ta.scrollTop;
    ta.focus(); ta.value = nv;          // (execCommand('insertText') é lentíssimo em textos grandes: minutos e a janela trava); o desfazer fica por conta do documento (↶)
    const ls = ta.value.split('\n'); let off = 0; for (let q = 0; q < Math.min(linha, ls.length) - 1; q++) off += ls[q].length + 1;
    ta.setSelectionRange(off, off); ta.scrollTop = topo;
    $('#cod-aplicar').click();          // vale também para o documento (Ctrl+Z do documento desfaz)
    T.aviso('Código organizado e aplicado ao documento. Desfazer: ↶ (Ctrl+Z fora do campo).', 5000);
    agendaCor(); pintaSx();          // o valor do campo foi trocado por código: as camadas de cor precisam acompanhar
  }
  $('#cod-org').onclick = ev => {
    if (pop) { fechaPop(); return; }
    pop = document.createElement('div'); pop.className = 'ctxmenu org-pop';
    pop.innerHTML = `<label class="cm-i org-op"><input type="checkbox" data-k="orgIndent" ${opc.orgIndent !== false ? 'checked' : ''}> Indentar por ambiente</label>
      <label class="cm-i org-op"><input type="checkbox" data-k="orgEspacos" ${opc.orgEspacos !== false ? 'checked' : ''}> Remover espaços extras</label>
      <label class="cm-i org-op" title="Só entre enunciados, figuras, tabelas e seções do nível principal do documento; listas, fórmulas e ambientes aninhados não recebem linhas em branco (para não mudar o recuo do texto)"><input type="checkbox" data-k="orgQuebras" ${opc.orgQuebras !== false ? 'checked' : ''}> Linha em branco entre blocos</label>
      <label class="cm-i org-op" title="Uma fórmula $…$ partida em várias linhas ($ sozinho, conteúdo, $ sozinho) volta para uma linha só, junto do texto em volta. Só dentro do mesmo parágrafo; não mexe em $$…$$, \[…\], ambientes de fórmula nem comentários"><input type="checkbox" data-k="orgMath" ${opc.orgMath !== false ? 'checked' : ''}> Juntar fórmulas partidas em linhas</label>
      <label class="est-lin">Recuo <select data-k="orgUnidade"><option value="tab"${(opc.orgUnidade || 'tab') === 'tab' ? ' selected' : ''}>Tab</option><option value="2"${opc.orgUnidade === '2' ? ' selected' : ''}>2 espaços</option><option value="4"${opc.orgUnidade === '4' ? ' selected' : ''}>4 espaços</option></select></label>
      <div class="cm-sep"></div><button type="button" class="cm-i" data-a="go">Organizar agora</button><button type="button" class="cm-i" data-a="refs" title="Nomes (sobrenome antes), formato, ordem e repetidas da bibliografia">⇅ Organizar referências…</button>
      <div class="muted small org-nota">Não mexe em verbatim nem em comentários.</div>`;
    document.body.appendChild(pop);
    const r = ev.currentTarget.getBoundingClientRect();
    pop.style.left = Math.min(r.left, innerWidth - pop.offsetWidth - 8) + 'px'; pop.style.top = (r.bottom + 4) + 'px';
    pop.addEventListener('change', e => { const k = e.target.dataset.k; if (k) { opc[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; T.salvaOpc(); } });
    pop.addEventListener('click', e => { if (e.target.closest('[data-a="go"]')) { fechaPop(); organizar(); } else if (e.target.closest('[data-a="refs"]')) { fechaPop(); T.refsAba = 'org'; T.ferramentas('bib'); } });
    document.addEventListener('pointerdown', foraPop, true); document.addEventListener('keydown', teclaPop, true);
  };
  window.WTeX.organizarCodigo = organizar;

  /* ---- botão direito no Visual: Mostrar no TeX / Mostrar no PDF, no ponto clicado (fórmula, palavra ou começo do bloco) */
  function pontoClicado(ev) {
    const bl = ev.target.closest('.bl'); if (!bl || bl.dataset.i === undefined) return null;
    const i = +bl.dataset.i; if (i < 0) return { bloco: -1, linha: 1 };
    const b = S.doc.blocos[i]; if (!b) return null;
    const desloc = window.TexTopo.noPonto(bl, b, ev.clientX, ev.clientY, ev.target);          // a fórmula ou a palavra clicada (com as vizinhas)
    return Object.assign({ bloco: i }, posNoTexto(i, desloc));
  }
  /** posição `desloc` do código do bloco i -> { linha, ini, fim } no texto inteiro (ini/fim: o que selecionar no código) */
  function posNoTexto(i, desloc) {
    const todo = T.textoCompleto().replace(/\r\n/g, '\n'), b = S.doc.blocos[i];
    const comeco = inicioDoBloco_(todo, i);
    if (desloc === null || desloc === undefined) return { linha: todo.slice(0, comeco).split('\n').length };
    const ini = Math.min(todo.length, comeco + b.src.slice(0, desloc).replace(/\r\n/g, '\n').length), pal = /^(\\[A-Za-z]+\*?|\$[^$\n]{0,40}\$?|[\p{L}\p{N}]+|[^\n])/u.exec(todo.slice(ini, ini + 60));
    return { linha: todo.slice(0, ini).split('\n').length, ini, fim: ini + (pal ? pal[0].length : 1) };
  }
  function inicioDoBloco_(todo, i) {
    const n = linhaDoBloco(i); let o = 0; for (let k = 1; k < n; k++) { const p = todo.indexOf('\n', o); if (p < 0) break; o = p + 1; }
    const primeira = S.doc.blocos[i].src.replace(/\r\n/g, '\n').split('\n')[0], c = todo.indexOf(primeira, o);          // bloco que começa no meio de uma linha
    return c >= 0 && c < o + 400 ? c : o;
  }
  let menuV = null;
  const fechaMenuV = () => { if (menuV) { menuV.remove(); menuV = null; } document.removeEventListener('pointerdown', foraMenuV, true); document.removeEventListener('keydown', teclaMenuV, true); };
  const foraMenuV = ev => { if (menuV && !menuV.contains(ev.target)) fechaMenuV(); };
  const teclaMenuV = ev => { if (ev.key === 'Escape') { ev.preventDefault(); fechaMenuV(); } };
  $('#papel').addEventListener('contextmenu', ev => {
    if (ev.defaultPrevented || ev.shiftKey) return;          // o corretor já abriu o menu dele (palavra errada); Shift+botão direito = menu do navegador
    const ponto = pontoClicado(ev); if (!ponto) return;
    ev.preventDefault(); fechaMenuV();
    const sel = String(getSelection()).length > 0;
    menuV = document.createElement('div'); menuV.className = 'ctxmenu';
    const extras = (T.hooks.itensChamada ? T.hooks.itensChamada(ev) : []).concat(T.hooks.itensSelecao ? T.hooks.itensSelecao(ev) : []);
    if (sel && window.TexAtalhos && window.TexAtalhos.itemTraduzir && !extras.some(e => e.texto === '🌐 Traduzir')) extras.push(...window.TexAtalhos.itemTraduzir(window.TexAtalhos.selecaoVisual));          // chamadas sob o mouse: ir para o local, abrir arquivo, documentação (chamadas.js)
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    menuV.innerHTML = extras.map((e, k) => { const bt = `<button type="button" class="cm-i" data-x="${k}" ${e.desativado ? 'disabled' : ''} ${e.dica ? `title="${esc(e.dica)}"` : ''}>${esc(e.texto)}</button>`; return e.bolinha ? `<div class="cm-lin">${bt}<button type="button" class="cm-dot" data-xd="${k}" ${e.desativado ? 'disabled' : ''} title="Trocar a cor" aria-label="Trocar a cor" style="background:${esc(e.bolinha)}"></button></div>` : bt; }).join('') + (extras.length ? '<div class="cm-sep"></div>' : '') +
      '<button type="button" class="cm-i" data-a="tex">Mostrar no TeX</button><button type="button" class="cm-i" data-a="pdf">Mostrar no PDF</button>' + (sel ? '<div class="cm-sep"></div><button type="button" class="cm-i" data-a="copiar">Copiar</button>' : '');
    document.body.appendChild(menuV);
    menuV.style.left = Math.min(ev.clientX, innerWidth - menuV.offsetWidth - 8) + 'px'; menuV.style.top = Math.min(ev.clientY, innerHeight - menuV.offsetHeight - 8) + 'px';
    menuV.addEventListener('mousedown', e => e.preventDefault());          // não tira o cursor do texto
    menuV.addEventListener('click', e => {
      const xd = e.target.closest('[data-xd]'); if (xd && !xd.disabled) { const r = xd.getBoundingClientRect(); fechaMenuV(); extras[+xd.dataset.xd].trocar(r.left, r.bottom + 4); return; }          // bolinha: trocar a cor
      const x = e.target.closest('[data-x]'); if (x && !x.disabled) { fechaMenuV(); extras[+x.dataset.x].acao(); return; }
      const a = e.target.closest('[data-a]'); if (!a) return; fechaMenuV();
      if (a.dataset.a === 'tex' && T.hooks.irNoTex) T.hooks.irNoTex({ linha: ponto.linha, ini: ponto.ini, fim: ponto.fim });
      else if (a.dataset.a === 'pdf' && T.hooks.mostrarNoPdf) T.hooks.mostrarNoPdf({ linha: ponto.linha, bloco: ponto.bloco });
      else if (a.dataset.a === 'copiar') { try { document.execCommand('copy'); } catch (err) { /* ignora */ } }
    });
    document.addEventListener('pointerdown', foraMenuV, true); document.addEventListener('keydown', teclaMenuV, true);
  });

  /* ---- recuo com a tecla Tab (como num editor de código) e Enter que mantém o recuo */
  const unidade = () => ({ tab: '\t', '2': '  ', '4': '    ' })[opc.orgUnidade || 'tab'] || '\t';
  function trocaTrecho(a, b, novo) {          // troca ta.value[a..b]; trechos pequenos entram pelo mecanismo do navegador (mantém o Ctrl+Z do campo)
    ta.setSelectionRange(a, b);
    if (!ta._cm && novo.length <= 300 && document.execCommand('insertText', false, novo)) return;
    ta.setRangeText(novo, a, b, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true }));
  }
  const tiraRecuo = l => (l[0] === '\t' ? l.slice(1) : l.replace(/^ {1,4}/, ''));
  ta.addEventListener('keydown', ev => {
    if (ev.ctrlKey || ev.altKey || ev.metaKey || ev.isComposing) return;
    const v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    if (ev.key === 'Tab') {
      ev.preventDefault();
      const un = unidade(), multi = v.slice(s, e).includes('\n');
      if (!ev.shiftKey && !multi) { trocaTrecho(s, e, un); return; }          // Tab: insere o recuo no cursor
      const ini = v.lastIndexOf('\n', s - 1) + 1, fim = e > s && v[e - 1] === '\n' ? e - 1 : e;          // seleção que termina no começo de uma linha não inclui essa linha
      const f2 = v.indexOf('\n', fim), fimLin = f2 < 0 ? v.length : f2, linhas = v.slice(ini, fimLin).split('\n');
      const novas = linhas.map(l => (ev.shiftKey ? tiraRecuo(l) : (l ? un + l : l))), novo = novas.join('\n');
      if (novo === linhas.join('\n')) return;
      trocaTrecho(ini, fimLin, novo);
      if (multi) ta.setSelectionRange(ini, ini + novo.length); else { const p = Math.max(ini, s + novas[0].length - linhas[0].length); ta.setSelectionRange(p, p); }
    } else if (ev.key === 'Enter' && !ev.shiftKey) {
      const ini = v.lastIndexOf('\n', s - 1) + 1, antes = v.slice(ini, s);
      let ind = /^[ \t]*/.exec(antes)[0];
      const m = /\\begin\{([^}]*)\}\s*$/.exec(antes);
      if (m && !/^(document|verbatim\*?|Verbatim|lstlisting|minted|comment|alltt)$/.test(m[1])) ind += unidade();          // depois de \begin{…} a linha nova já vem recuada
      if (!ind) return;
      ev.preventDefault(); trocaTrecho(s, e, '\n' + ind);
    }
  });

  /* ---- o que se digita na guia TeX entra no documento sozinho (e no histórico: ↶ ↷ valem para tudo) */
  const norm = t => t.replace(/\r\n/g, '\n');
  let autoT = 0, autoInfo = { t: 0, hist: -1 };
  let digitado = false;          // o campo só entra no documento se foi mexido à mão: um campo parado, desatualizado (guia oculta enquanto se editava por fora), não pode sobrescrever o documento nem estragar o ↶
  function aplicaTexAgora(forca) {
    clearTimeout(autoT);
    if (!S.doc || S.ed) return;
    if (!digitado && forca !== true) return;
    const t = ta.value; if (norm(t) === norm(T.textoCompleto())) { digitado = false; return; }
    digitado = false;
    const juntar = autoInfo.hist === S.hist.length && S.hist.length > 0 && Date.now() - autoInfo.t < 5000;          // digitação seguida = um passo só do histórico
    T.transacao(() => { S.doc = P.parse(S.doc.eol === '\r\n' ? t.replace(/\r?\n/g, '\r\n') : t); return true; });
    if (juntar && S.hist.length > 1) S.hist.splice(S.hist.length - 1, 1);
    autoInfo = { t: Date.now(), hist: S.hist.length };
    $('#cod-info').textContent = t.split('\n').length + ' linhas';
  }
  T.hooks.aplicaTexAgora = aplicaTexAgora;
  ta.addEventListener('input', () => { digitado = true; clearTimeout(autoT); autoT = setTimeout(aplicaTexAgora, Math.min(3000, 800 + ta.value.length / 250)); });
  ta.addEventListener('blur', () => aplicaTexAgora());  $('#cod-aplicar').addEventListener('click', () => { autoInfo = { t: 0, hist: -1 }; });

  /* ---- depois de ↶ / ↷: mostra onde o documento mudou (cursor no TeX, rolagem do Visual e item da Estrutura) */
  T.hooks.aposDesfazer = (antes, depois) => {
    let i = 0; const n = Math.min(antes.length, depois.length); while (i < n && antes.charCodeAt(i) === depois.charCodeAt(i)) i++;
    const linha = depois.slice(0, i).split('\n').length, off = i - (depois.slice(0, i).match(/\r/g) || []).length;
    if (T.Dock.visivel('tex')) {
      try { ta.setSelectionRange(off, off); } catch (e) { /* ignora */ }
      const y = yL(linha);
      if (y < ta.scrollTop || y > ta.scrollTop + ta.clientHeight - 2 * LH()) ta.scrollTop = Math.max(0, y - ta.clientHeight * 0.3);
    }
    const b = blocoDaLinha(linha);
    if (b >= 0) {
      T.marcaEstrutura(b);
      if (T.Dock.visivel('visual')) {
        const el = T.elBloco(b), c = $('#centro');
        if (el) {
          const r = el.getBoundingClientRect(), cr = c.getBoundingClientRect();
          if (r.bottom < cr.top + 20 || r.top > cr.bottom - 20) T.irParaBloco(b, true);          // fora da vista: vai até lá
          else { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }          // à vista: só pisca
        }
      }
    }
  };

  /* ---- aparência do código: cores da sintaxe (paletas de editor de código), fonte e tamanho */
  const SX = window.TexSintaxe, sx = $('#cod-sx'), caixa = $('.cod-wrap');
  const VARIANTES = { 'Bahnschrift Light': ['Bahnschrift', 300], 'Bahnschrift': ['Bahnschrift', 400] };          // nome na lista -> [família, peso]
  const FONTES = ['Bahnschrift Light', 'Bahnschrift', 'Consolas', 'Cascadia Code', 'Cascadia Mono', 'JetBrains Mono', 'Fira Code', 'Source Code Pro', 'Courier New', 'Lucida Console', 'Roboto Mono', 'Ubuntu Mono', 'IBM Plex Mono', 'Menlo', 'Monaco'];
  const fonteInstalada = nome => {          // instalada = mesma largura com serif e com monospace de reserva
    const cv = document.createElement('canvas').getContext('2d'), txt = 'mmmmmmmmmmlli.WW';
    const larg = fam => { cv.font = `32px ${fam}`; return cv.measureText(txt).width; };
    return larg(`"${nome}", serif`) === larg(`"${nome}", monospace`);
  };
  let fontesOk = null;
  const fontesDisponiveis = () => fontesOk || (fontesOk = FONTES.filter(f => f === 'Consolas' || fonteInstalada((VARIANTES[f] || [f])[0])));
  const fonteEscolhida = () => opc.codFonte || (fontesDisponiveis().includes('Bahnschrift Light') ? 'Bahnschrift Light' : 'Consolas');          // padrão: Bahnschrift Light (se existir no Windows)
  const temaEscuro = () => document.documentElement.getAttribute('data-tema') === 'escuro';
  function paletaAtual() {
    const id = opc.codPaleta || 'auto';
    if (id !== 'auto' && SX.PALETAS[id]) return { id, ...SX.PALETAS[id] };
    return { id: 'auto', ...SX.PALETAS[temaEscuro() ? 'dark' : 'light'], bg: null };          // automático: cores de Dark+/Light+ sobre o fundo do programa
  }
  const limiteSync = 60000;
  let sxCache = { v: null, toks: null, linhas: null }, sxT = 0;
  function pintaSx(forca = true) {
    if (opc.codSintaxe === false || !S.doc || !T.Dock.visivel('tex')) { sx.innerHTML = ''; sxCache.jan = null; return; }
    const v = ta.value;
    if (sxCache.v !== v) sxCache = { v, toks: SX.tokens(v), linhas: null, jan: null };
    let a = 0, b = v.length;
    if (v.length > 30000) {          // arquivo grande: só o trecho à vista (e uma margem) recebe as cores; o resto aparece ao rolar
      if (!sxCache.linhas) { const L = sxCache.linhas = [0]; for (let k = v.indexOf('\n'); k >= 0; k = v.indexOf('\n', k + 1)) L.push(k + 1); }
      const L = sxCache.linhas, vis0 = linhaDoY(ta.scrollTop) - 1, vis1 = linhaDoY(ta.scrollTop + ta.clientHeight) - 1, j = sxCache.jan;
      // rolar dentro do trecho já colorido não refaz nada (refazer 100 KB de camada a cada rolagem era o que deixava a guia lenta)
      if (j && !forca && (j[0] === 0 || vis0 >= j[0] + 8) && (j[1] >= L.length || vis1 <= j[1] - 8)) { sx.scrollTop = ta.scrollTop; sx.scrollLeft = ta.scrollLeft; return; }
      const pri = Math.max(0, vis0 - 150), ult = vis1 + 250; sxCache.jan = [pri, ult];
      a = L[pri] || 0; b = ult < L.length ? L[ult] : v.length;
    }
    sx.innerHTML = SX.html(v, sxCache.toks, a, b) + '\n '; sx.scrollTop = ta.scrollTop; sx.scrollLeft = ta.scrollLeft;
  }
  const agendaSx = (ms = 90, forca = true) => { clearTimeout(sxT); sxT = setTimeout(() => pintaSx(forca), ms); };
  ta.addEventListener('input', () => { if (opc.codSintaxe === false) return; if (ta.value.length <= limiteSync) { clearTimeout(sxT); pintaSx(); } else { sx.innerHTML = SX.esc(ta.value) + '\n '; sx.scrollTop = ta.scrollTop; agendaSx(150); } });          // a camada acompanha cada tecla (senão o texto transparente some por um instante)
  ta.addEventListener('scroll', () => { sx.scrollTop = ta.scrollTop; sx.scrollLeft = ta.scrollLeft; if (ta.value.length > 30000 && opc.codSintaxe !== false) agendaSx(80, false); });
  /* ---- destaque só na tela (guia TeX): o trecho ganha cor de fundo na representação do texto, mas o arquivo .tex não muda.
     Cada marca guarda o texto, uns caracteres antes dele e a última posição; se o arquivo mudar, a marca é procurada de novo (some se o trecho foi editado). */
  const mrc = $('#cod-mrc'), CORES_MRC = [['Amarelo', 'rgba(255,230,0,.45)'], ['Verde', 'rgba(80,200,120,.42)'], ['Azul', 'rgba(80,170,255,.42)'], ['Rosa', 'rgba(255,120,180,.42)'], ['Laranja', 'rgba(255,160,40,.45)']];
  const mrcTodas = () => T.ls.get('marcasTex', {}), mrcSalva = lista => { const o = mrcTodas(); if (lista.length) o[S.caminho || ''] = lista; else delete o[S.caminho || '']; T.ls.set('marcasTex', o); };
  const mrcLista = () => (mrcTodas()[S.caminho || ''] || []);
  function mrcAcha(v, m) {
    let melhor = -1, d = Infinity;
    for (let i = v.indexOf(m.t); i >= 0; i = v.indexOf(m.t, i + 1)) {
      const dist = Math.abs(i - m.pos) + (v.slice(Math.max(0, i - m.pre.length), i) === m.pre ? 0 : 1e6);
      if (dist < d) { d = dist; melhor = i; }
    }
    return melhor;
  }
  function pintaMrc() {
    const lista = S.doc ? mrcLista() : [], v = ta.value;
    if (!lista.length || !T.Dock.visivel('tex') || v.length > 400000) { if (mrc.innerHTML) mrc.innerHTML = ''; return; }
    const faixas = []; let mudou = false;
    lista.forEach(m => { const i = mrcAcha(v, m); if (i < 0) { m.perdida = true; mudou = true; return; } if (i !== m.pos) { m.pos = i; m.pre = v.slice(Math.max(0, i - 20), i); mudou = true; } faixas.push([i, i + m.t.length, m.cor]); });
    if (mudou) mrcSalva(lista.filter(m => !m.perdida));
    faixas.sort((a, b) => a[0] - b[0]);
    let h = '', p = 0;
    faixas.forEach(([a, b, c]) => { if (a < p) return; h += SX.esc(v.slice(p, a)) + `<mark class="mrc" style="background:${c}">` + SX.esc(v.slice(a, b)) + '</mark>'; p = b; });
    mrc.innerHTML = h + SX.esc(v.slice(p)) + '\n '; mrc.scrollTop = ta.scrollTop; mrc.scrollLeft = ta.scrollLeft;
  }
  ta.addEventListener('input', pintaMrc); ta.addEventListener('scroll', () => { mrc.scrollTop = ta.scrollTop; mrc.scrollLeft = ta.scrollLeft; });
  const mrcCorAtual = () => T.opc.destaqueTela || CORES_MRC[0][1];
  /** aplica a cor ao trecho selecionado do campo (cor nova vira a atual) */
  function mrcAplica(cor) {
    const a = ta.selectionStart, b = ta.selectionEnd, lista = mrcLista(), v = ta.value, t = v.slice(a, b);
    if (b <= a || !t.trim()) return;
    const cobre = lista.filter(m => { const i = mrcAcha(v, m); return i >= 0 && i < b && i + m.t.length > a; });
    const novas = lista.filter(m => !cobre.includes(m)); novas.push({ t, pre: v.slice(Math.max(0, a - 20), a), pos: a, cor }); mrcSalva(novas); pintaMrc(); ta.focus();
  }
  const hexParaRgba = h => `rgba(${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)},.45)`;
  /** cores prontas + "Outra cor…" (qualquer cor, aplicada com transparência para o texto continuar legível) */
  function mrcGrupo(titulo) {
    const vai = cor => { T.opc.destaqueTela = cor; T.salvaOpc(); mrcAplica(cor); };
    return { titulo, cores: CORES_MRC.map(([nome, cor]) => ({ nome, css: cor, valor: cor })), escolhe: vai, outra: { rotulo: 'Outra cor…', valor: '#ffe000', escolhe: hex => vai(hexParaRgba(hex)) } };
  }
  function mrcPaleta(x, y) {          // botão da barra da guia: paleta completa; escolher uma cor aplica e a guarda como atual
    const a = ta.selectionStart, b = ta.selectionEnd, lista = mrcLista(), v = ta.value;
    const cobre = lista.filter(m => { const i = mrcAcha(v, m); return i >= 0 && i < b && i + m.t.length > a; });
    T.paleta.abre(x, y, { grupos: [mrcGrupo('Destacar na tela (não altera o .tex)')], rodape: [
      { texto: 'Remover destaque da seleção', desativado: !cobre.length, acao: () => { mrcSalva(lista.filter(m => !cobre.includes(m))); pintaMrc(); ta.focus(); } },
      { texto: 'Remover todos os destaques deste arquivo', desativado: !lista.length, acao: () => { mrcSalva([]); pintaMrc(); ta.focus(); } }] });
  }
  /** itens do botão direito: "Destaque (na tela)" com a bolinha da cor atual (clicar na bolinha troca) + remover */
  function mrcItens() {
    const a = ta.selectionStart, b = ta.selectionEnd, lista = mrcLista(), v = ta.value;
    const cobre = lista.filter(m => { const i = mrcAcha(v, m); return i >= 0 && i < b && i + m.t.length > a; });
    const it = [{ texto: 'Destaque (na tela)', dica: 'Só na representação do texto; o código LaTeX não muda', bolinha: mrcCorAtual(), acao: () => mrcAplica(mrcCorAtual()),
      trocar: (x, y) => T.paleta.abre(x, y, { grupos: [mrcGrupo('Cor do destaque na tela')] }) }];
    if (cobre.length) it.push({ texto: 'Remover destaque', acao: () => { mrcSalva(lista.filter(m => !cobre.includes(m))); pintaMrc(); ta.focus(); } });
    return it;
  }
  T.hooks.itensCodigoExtra = alvo => (alvo === ta && ta.selectionEnd > ta.selectionStart ? mrcItens() : []);          // menu do botão direito: montado em atalhos.js
  $('#cod-destaque').onclick = ev => { const r = ev.currentTarget.getBoundingClientRect(); mrcPaleta(r.left, r.bottom + 2); };
  $('#cod-destaque').addEventListener('mousedown', ev => ev.preventDefault());          // clicar no botão não tira a seleção do campo
  const aoCodAnterior = T.hooks.aoCod; T.hooks.aoCod = () => { if (aoCodAnterior) aoCodAnterior(); pintaSx(); pintaMrc(); };
  function aplicaEstiloCodigo() {
    const pal = paletaAtual(), liga = opc.codSintaxe !== false;
    caixa.classList.toggle('sx-on', liga); caixa.classList.toggle('sx-proprio', liga && !!pal.bg);
    Object.keys(pal.cores).forEach(k => caixa.style.setProperty('--sx-' + k, pal.cores[k]));
    caixa.style.setProperty('--sx-fg', pal.fg); caixa.style.setProperty('--sx-sel', pal.sel);
    if (pal.bg) caixa.style.setProperty('--sx-bg', pal.bg); else caixa.style.removeProperty('--sx-bg');
    const [fam, peso] = VARIANTES[fonteEscolhida()] || [fonteEscolhida(), 400];
    caixa.style.setProperty('--cod-fonte', `"${fam}", Consolas, monospace`); caixa.style.setProperty('--cod-peso', peso);
    caixa.style.setProperty('--cod-tam', (opc.codTam || 13) + 'px'); caixa.style.setProperty('--cod-tab', opc.codTabLarg || 4);
    if (!liga) sx.innerHTML = ''; else pintaSx();
    pintaCor();
    // as janelas de edição (fórmula, ficha de código, editor de bloco) usam a mesma paleta e fonte: variáveis e classes na raiz
    const raiz = document.documentElement;
    Object.keys(pal.cores).forEach(k => raiz.style.setProperty('--sx-' + k, pal.cores[k]));
    raiz.style.setProperty('--sx-fg', pal.fg); raiz.style.setProperty('--sx-sel', pal.sel);
    if (pal.bg) raiz.style.setProperty('--sx-bg', pal.bg); else raiz.style.removeProperty('--sx-bg');
    raiz.style.setProperty('--cod-fonte', `"${fam}", Consolas, monospace`); raiz.style.setProperty('--cod-peso', peso);
    raiz.classList.toggle('sx-g', liga); raiz.classList.toggle('sx-g-proprio', liga && !!pal.bg);
    if (T.campoCodigo) T.campoCodigo.atualizaTodos();
  }
  new MutationObserver(() => { if ((opc.codPaleta || 'auto') === 'auto') aplicaEstiloCodigo(); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-tema'] });
  aplicaEstiloCodigo();
  let popE = null;
  const fechaPopE = () => { if (popE) { popE.remove(); popE = null; } document.removeEventListener('pointerdown', foraPopE, true); document.removeEventListener('keydown', teclaPopE, true); };
  const foraPopE = ev => { if (popE && !popE.contains(ev.target) && ev.target !== $('#cod-estilo')) fechaPopE(); };
  const teclaPopE = ev => { if (ev.key === 'Escape') { ev.preventDefault(); fechaPopE(); } };
  $('#cod-estilo').onclick = ev => {
    if (popE) { fechaPopE(); return; }
    const fontes = fontesDisponiveis(), cur = fonteEscolhida(), pal = opc.codPaleta || 'auto';
    popE = document.createElement('div'); popE.className = 'ctxmenu org-pop estilo-pop';
    popE.innerHTML = `<label class="est-lin">Editor <select data-k="editorTex"><option value="atual"${opc.editorTex === 'atual' ? ' selected' : ''}>Atual</option><option value="cm"${opc.editorTex !== 'atual' ? ' selected' : ''}>CodeMirror (recuo nas linhas quebradas)</option></select></label>
      <label class="cm-i org-op"><input type="checkbox" data-k="codSintaxe" ${opc.codSintaxe !== false ? 'checked' : ''}> Colorir a sintaxe</label>
      <label class="est-lin">Cores <select data-k="codPaleta"><option value="auto"${pal === 'auto' ? ' selected' : ''}>Automática (segue o tema)</option>${Object.keys(SX.PALETAS).map(id => `<option value="${id}"${pal === id ? ' selected' : ''}>${SX.PALETAS[id].nome}</option>`).join('')}</select></label>
      <label class="est-lin">Fonte <select data-k="codFonte">${fontes.map(f => `<option value="${f}"${f === cur ? ' selected' : ''} style="font-family:'${f}'">${f}</option>`).join('')}</select></label>
      <label class="est-lin">Largura do Tab <select data-k="codTabLarg">${[2, 4, 8].map(n => `<option value="${n}"${(opc.codTabLarg || 4) === n ? ' selected' : ''}>${n} espaços</option>`).join('')}</select></label>
      <label class="est-lin">Tamanho <input type="range" data-k="codTam" min="10" max="24" step="1" value="${opc.codTam || 13}"><span class="est-tam">${opc.codTam || 13}px</span></label>
      <div class="muted small org-nota">Vale para a guia TeX e para as janelas de edição (fórmula, código, bloco); fica guardado.</div>`;
    document.body.appendChild(popE);
    const r = ev.currentTarget.getBoundingClientRect();
    popE.style.left = Math.min(r.left, innerWidth - popE.offsetWidth - 8) + 'px'; popE.style.top = (r.bottom + 4) + 'px';
    const muda = e => {
      const k = e.target.dataset.k; if (!k) return;
      opc[k] = e.target.type === 'checkbox' ? e.target.checked : (e.target.type === 'range' || k === 'codTabLarg') ? +e.target.value : e.target.value;
      if (k === 'codTam') popE.querySelector('.est-tam').textContent = opc.codTam + 'px';
      T.salvaOpc(); if (k === 'editorTex') { if (T.TexCM) T.TexCM.aplica(); return; }
      aplicaEstiloCodigo();
    };
    popE.addEventListener('change', muda); popE.addEventListener('input', e => { if (e.target.type === 'range') muda(e); });
    document.addEventListener('pointerdown', foraPopE, true); document.addEventListener('keydown', teclaPopE, true);
  };

  /* ---- trocar entre as guias Visual e TeX (na mesma coluna): a que abre mostra o lugar em que você estava na outra */
  let antes = { visual: null, tex: null };          // posições guardadas ANTES da troca (depois, a guia que saiu já está escondida e não dá para medir)
  const vis = () => ({ visual: T.Dock.visivel('visual'), tex: T.Dock.visivel('tex') });
  const posVisual = () => window.TexTopo.doAlto();          // o ponto do código que está no alto do Visual
  /** TeX: o que está no alto da área do código: { linha, dy } */
  function posTex() {
    let l = linhaDoY(ta.scrollTop + 2); const alt = n => (T.campoCodigo ? T.campoCodigo.yDaLinha(ta, n) : (n - 1) * LH());
    if (alt(l) < ta.scrollTop - LH() * 0.6) l++;          // a primeira linha quase toda acima do alto: vale a seguinte
    const linhas = ta.value.split('\n'); for (let q = 0; q < 6 && l < linhas.length && /^\s*(\\end\{[^}]*\}|\\\]|\\label\{[^}]*\}|%.*)?\s*$/.test(linhas[l - 1]); q++) l++;          // linha em branco ou que só fecha algo não diz onde você está
    return { linha: l, dy: Math.max(0, alt(l) - ta.scrollTop) };
  }
  const inicioDaLinha = (txt, n) => { let o = 0; for (let k = 1; k < n; k++) { const p = txt.indexOf('\n', o); if (p < 0) break; o = p + 1; } return o; };
  function guardaPosicoes() {
    const v = vis(); antes = { visual: v.visual && S.doc ? posVisual() : null, tex: v.tex && S.doc ? posTex() : null, v, stVisual: v.visual ? $('#centro').scrollTop : null, stTex: v.tex ? ta.scrollTop : null };
  }
  /* a última troca: se você voltar sem ter rolado nem escrito, a guia de antes reaparece exatamente como estava (ida e volta não "anda") */
  let ida = null, relogio = 0;
  const esquece = () => { clearTimeout(relogio); ida = null; };
  const lembra = (de, origem) => { esquece(); relogio = setTimeout(() => { ida = { de, origem, chegada: de === 'visual' ? ta.scrollTop : $('#centro').scrollTop, texto: T.textoCompleto() }; }, 750); };
  ['wheel', 'mousedown', 'keydown', 'touchstart'].forEach(e => document.addEventListener(e, ev => { if (ev.target.closest && ev.target.closest('#cod, .cm-wtex, #centro, .busca') && !ev.target.closest('.aba')) esquece(); }, { capture: true, passive: true }));          // mexeu na guia: a volta automática deixa de valer
  document.addEventListener('click', ev => { if (ev.target.closest && ev.target.closest('.aba')) { guardaPosicoes(); setTimeout(() => { antes = { visual: null, tex: null }; }, 0); } }, true);          // vale só para esta troca: clicar numa guia já aberta não pode deixar uma troca "pendente"          // antes de o painel trocar
  const depois = f => { requestAnimationFrame(() => requestAnimationFrame(f)); };
  T.hooks.aoMudarGuias = () => {
    const a = antes; antes = { visual: null, tex: null }; if (!a.v || !S.doc) return;
    const v = vis();
    const paraTex = v.tex && !a.v.tex && !v.visual && a.v.visual && a.visual, paraVisual = v.visual && !a.v.visual && !v.tex && a.v.tex && a.tex;
    if (!paraTex && !paraVisual) return;
    const volta = ida && ida.de === (paraTex ? 'tex' : 'visual') && Math.abs((paraTex ? a.stVisual : a.stTex) - ida.chegada) <= 2 && ida.texto === T.textoCompleto() ? ida.origem : null;
    if (volta !== null) {
      ida = null;
      const alvo = () => (paraTex ? ta : $('#centro'));
      depois(() => { alvo().scrollTop = volta; setTimeout(() => { alvo().scrollTop = volta; lembra(paraTex ? 'visual' : 'tex', paraTex ? a.stVisual : a.stTex); }, 200); });
      return;
    }
    lembra(paraTex ? 'visual' : 'tex', paraTex ? a.stVisual : a.stTex);
    if (paraTex) {          // Visual → TeX: o que estava no alto continua no alto
      const q = a.visual;
      depois(() => {
        const todo = T.textoCompleto().replace(/\r\n/g, '\n'); if (ta.value !== todo) { ta.value = todo; if (T.hooks.aoCod) T.hooks.aoCod(); }
        const bl = S.doc.blocos[q.bloco]; if (!bl) return;
        const inicio = inicioDaLinha(todo, linhaDoBloco(q.bloco)), colBloco = Math.max(0, todo.indexOf(bl.src.replace(/\r\n/g, '\n').split('\n')[0], inicio) - inicio);
        const desloc = bl.src.slice(0, q.desloc).replace(/\r\n/g, '\n').length, o = Math.min(todo.length, inicio + colBloco + desloc), linha = todo.slice(0, o).split('\n').length;
        const rola = () => { ta.scrollTop = Math.max(0, (T.campoCodigo ? T.campoCodigo.yDaLinha(ta, linha) : (linha - 1) * LH()) - Math.min(q.dy, ta.clientHeight / 2)); };
        ta.setSelectionRange(o, o); rola(); const st = ta.scrollTop; setTimeout(() => { if (Math.abs(ta.scrollTop - st) <= 2) rola(); }, 180);          // 2ª vez: a quebra das linhas assentou
        T.marcaEstrutura(q.bloco);
      });
    } else {          // TeX → Visual
      const q = a.tex, todo = ta.value.replace(/\r\n/g, '\n');
      let i = blocoDaLinha(q.linha), linha = q.linha; if (i < 0) { i = 0; linha = linhaDoBloco(0); }          // no preâmbulo: o começo do documento
      if (!S.doc.blocos[i]) return;
      const desloc = inicioDaLinha(S.doc.blocos[i].src, Math.max(0, linha - linhaDoBloco(i)) + 1);          // contado no código do bloco (que pode ter quebras CRLF)
      depois(() => { window.TexTopo.mostra(i, Math.min(desloc, S.doc.blocos[i].src.length), Math.min(q.dy, 200)); T.marcaEstrutura(i); });
    }
  };
})();
