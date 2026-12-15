/* WTeX — busca (Ctrl+F) no Visual, no TeX e nos PDFs; localizar e substituir (um a um ou todos) no Visual e no TeX.
   Cada painel tem um pequeno ⌕ no canto (discreto); ele abre a barra de busca, que só se esconde com a seta ▸ (ou Esc). */
(function () {
  'use strict';
  const T = window.WTeX, S = T.S, P = T.P, Rico = window.TexRico;
  const $ = s => document.querySelector(s);
  const LETRA = '\\p{L}\\p{N}_';
  const opt = Object.assign({ aa: false, pal: false }, T.ls.get('buscaOpt', {}));

  function regex(q) {
    if (!q) return null;
    let src = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (opt.pal) src = `(?<![${LETRA}])${src}(?![${LETRA}])`;
    try { return new RegExp(src, opt.aa ? 'gu' : 'giu'); } catch (e) { return null; }
  }
  function achaTudo(texto, re) {
    const r = []; re.lastIndex = 0; let m;
    while ((m = re.exec(texto))) { if (!m[0].length) { re.lastIndex++; continue; } r.push([m.index, m.index + m[0].length]); }
    return r;
  }

  /* ------------------------------------------------------------ texto de uma árvore DOM, em segmentos (um por parágrafo/linha) */
  const BLOCOS = 'p,li,h1,h2,h3,h4,h5,h6,div,figcaption,td,th,section,.bib-i';
  /** [{texto, partes:[{no, ini}]}]; `excluido(el)` pula o conteúdo de um elemento (fórmulas, cabeçalhos, botões…) */
  function segmentos(raiz, excluido) {
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode: n => (n.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : (excluido(n) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP))
    });
    const segs = []; let atual = null, blocoAtual = null, n;
    while ((n = w.nextNode())) {
      const bl = n.parentElement && n.parentElement.closest(BLOCOS);
      if (!atual || bl !== blocoAtual) { atual = { texto: '', partes: [] }; segs.push(atual); blocoAtual = bl; }
      const v = n.nodeValue.replace(/ /g, ' ');          // espaço duro (~) conta como espaço
      atual.partes.push({ no: n, ini: atual.texto.length }); atual.texto += v;
    }
    return segs;
  }
  const casamentos = (segs, re) => { const r = []; segs.forEach(seg => achaTudo(seg.texto, re).forEach(([s, e]) => r.push({ seg, s, e }))); return r; };
  function pontoEm(seg, pos, fim) {          // posição de texto -> (nó, deslocamento); no fim de um trecho vale o nó anterior
    let alvo = seg.partes[0];
    for (const p of seg.partes) { if (fim ? p.ini < pos : p.ini <= pos) alvo = p; else break; }
    return [alvo.no, Math.max(0, Math.min(alvo.no.nodeValue.length, pos - alvo.ini))];
  }
  function rangeDe(m) {
    const r = document.createRange();
    const [n1, o1] = pontoEm(m.seg, m.s, false), [n2, o2] = pontoEm(m.seg, m.e, true);
    r.setStart(n1, o1); r.setEnd(n2, o2); return r;
  }
  /** troca o trecho [s,e) do segmento por `rep` (o primeiro nó recebe o texto; os demais perdem a parte coberta) */
  function trocaNoSegmento(seg, s, e, rep) {
    let primeiro = true;
    for (const p of seg.partes) {
      const len = p.no.nodeValue.length, a = Math.max(s, p.ini), b = Math.min(e, p.ini + len);
      if (b <= a && !(primeiro && s === e)) continue;
      const v = p.no.nodeValue, la = a - p.ini, lb = b - p.ini;
      p.no.nodeValue = v.slice(0, la) + (primeiro ? rep : '') + v.slice(lb); primeiro = false;
    }
  }

  /* ------------------------------------------------------------ adaptador: Visual */
  const exclVisual = el => {
    const c = el.classList; if (!c) return false;
    return el.tagName === 'BUTTON' || el.tagName === 'MATH-FIELD' || c.contains('katex') || c.contains('mj') || c.contains('th') || c.contains('ph') || c.contains('sn') || c.contains('abs-t') || c.contains('bib-t') || c.contains('bn') ||
      c.contains('add-bar') || c.contains('add-fim') || c.contains('k-pre') || c.contains('k-bruto') || c.contains('com-ic') || c.contains('pgbrk') || c.contains('rnum') || c.contains('rchip') || c.contains('rmath') || c.contains('rdisp') || c.contains('tn') || c.contains('lbl');
  };
  const exclEditor = el => (el.getAttribute && el.getAttribute('contenteditable') === 'false') || el.tagName === 'MATH-FIELD' || (el.dataset && el.dataset.hdr !== undefined);
  const temHL = !!(window.CSS && CSS.highlights && window.Highlight);
  let vis = { ms: [], re: null };
  const adVisual = {
    buscar(re) {
      T.desenhaTudo();
      const segs = segmentos($('#papel'), exclVisual);
      vis = { ms: casamentos(segs, re), re };
      vis.ms.forEach(m => { m.range = rangeDe(m); m.bloco = m.seg.partes[0].no.parentElement.closest('.bl'); });
      if (temHL) { CSS.highlights.set('busca', new Highlight(...vis.ms.map(m => m.range))); CSS.highlights.delete('busca-atual'); }
      return vis.ms.length;
    },
    /** a ocorrência que está à vista, ou a primeira dali para baixo (não a primeira do documento) */
    perto() { const topo = $('#centro').getBoundingClientRect().top; const k = vis.ms.findIndex(m => { const r = m.range.getBoundingClientRect(); return (r.height || r.width) && r.bottom > topo + 4; }); return k < 0 ? vis.ms.length - 1 : k; },
    ir(k, semRolar) {
      const m = vis.ms[k]; if (!m) return;
      if (temHL) CSS.highlights.set('busca-atual', new Highlight(m.range));
      if (semRolar) return;
      const c = $('#centro'), r = m.range.getBoundingClientRect(), cr = c.getBoundingClientRect();
      if (r.height || r.width) c.scrollTop += r.top - (cr.top + c.clientHeight / 2);
    },
    limpar() { if (temHL) { CSS.highlights.delete('busca'); CSS.highlights.delete('busca-atual'); } vis = { ms: [], re: null }; },
    /** editor visual do bloco i só para trocar texto (a árvore volta a LaTeX igual à do Modo Visual) */
    editor(i) { const b = S.doc.blocos[i]; if (!b) return null; const ed = Rico.criaEditor(b, Object.assign({}, S.ctx, { soTexto: true }), null); return (!ed || ed.inviavel || !ed.raiz) ? null : ed; },
    aplica(mapa) {
      const idx = [...mapa.keys()].sort((a, b) => b - a);
      return T.transacao(() => {
        const doc = S.doc;
        for (const i of idx) {
          const antigo = doc.blocos[i], novos = P.parseTrecho(mapa.get(i).replace(/^\s+|\s+$/g, ''), doc.cfg); if (!novos.length) continue;
          novos[novos.length - 1].ws = antigo.ws; doc.blocos.splice(i, 1, ...novos);
        }
        return true;
      });
    },
    substituirUm(k, re, rep) {
      const m = vis.ms[k]; if (!m || !m.bloco) return false;
      const i = +m.bloco.dataset.i, doBloco = vis.ms.filter(x => x.bloco === m.bloco), j = doBloco.indexOf(m);
      T.fechaTudo(true);
      const ed = this.editor(i);
      if (!ed) { T.aviso('Esse trecho está num bloco que só pode ser editado no Modo TeX.', 5000); return false; }
      const ms = casamentos(segmentos(ed.raiz, exclEditor), re);
      if (ms.length !== doBloco.length) { T.aviso('Esta ocorrência não pode ser trocada pelo Modo Visual (faz parte de uma referência, número ou fórmula). Use o Modo TeX.', 6000); return false; }
      const a = ms[j]; trocaNoSegmento(a.seg, a.s, a.e, rep);
      return this.aplica(new Map([[i, ed.obtemTexto()]]));
    },
    substituirTodos(re, rep) {
      T.fechaTudo(true);
      const porBloco = new Map(); vis.ms.forEach(m => { if (m.bloco) porBloco.set(m.bloco, (porBloco.get(m.bloco) || 0) + 1); });
      const mapa = new Map(); let n = 0, ignorados = 0;
      for (const [bloco, qtd] of porBloco) {
        const i = +bloco.dataset.i, ed = this.editor(i);
        if (!ed) { ignorados += qtd; continue; }
        const ms = casamentos(segmentos(ed.raiz, exclEditor), re);
        ms.slice().reverse().forEach(a => trocaNoSegmento(a.seg, a.s, a.e, rep));
        if (ms.length) { mapa.set(i, ed.obtemTexto()); n += ms.length; }
        ignorados += Math.max(0, qtd - ms.length);
      }
      if (mapa.size) this.aplica(mapa);
      return { n, ignorados };
    }
  };

  /* ------------------------------------------------------------ adaptador: TeX (textarea com camada de destaque) */
  const ta = $('#cod'), hl = $('#cod-hl');
  let tex = { ms: [], atual: -1 };
  const escH = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function pintaTex() {
    const v = ta.value; let h = '', p = 0;
    tex.ms.forEach(([s, e], k) => { h += escH(v.slice(p, s)) + `<mark${k === tex.atual ? ' class="cur"' : ''}>` + escH(v.slice(s, e)) + '</mark>'; p = e; });
    hl.innerHTML = h + escH(v.slice(p)) + '\n ';
    hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft;
  }
  ta.addEventListener('scroll', () => { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; });
  const larguraCh = (() => { let c = 0, f = ''; return () => { const fonte = getComputedStyle(ta).font; if (c && f === fonte) return c; const cv = document.createElement('canvas').getContext('2d'); cv.font = f = fonte; c = cv.measureText('0').width || 7.2; return c; }; })();          // refaz quando a fonte do código muda
  const adTex = {
    buscar(re) { tex = { ms: achaTudo(ta.value, re), atual: -1 }; pintaTex(); return tex.ms.length; },
    perto() {
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || 19, yDe = o => (T.campoCodigo ? T.campoCodigo.yDoOffset(ta, o) : (ta.value.slice(0, o).split('\n').length - 1) * lh);
      let a = 0, b = tex.ms.length; while (a < b) { const m = (a + b) >> 1; if (yDe(tex.ms[m][0]) + lh > ta.scrollTop + 2) b = m; else a = m + 1; }
      return Math.min(a, tex.ms.length - 1);
    },
    ir(k, semRolar) {
      const m = tex.ms[k]; if (!m) return; tex.atual = k; pintaTex();
      if (semRolar) return;
      const v = ta.value, linha = v.slice(0, m[0]).split('\n').length - 1, col = m[0] - (v.lastIndexOf('\n', m[0] - 1) + 1);
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || 19;
      ta.scrollTop = Math.max(0, (T.campoCodigo ? T.campoCodigo.yDoOffset(ta, m[0]) : linha * lh) - ta.clientHeight / 2 + 8);          // o código quebra as linhas na tela: a altura vem da medida, não de linha × altura
      const x = col * larguraCh(); if (ta.scrollWidth > ta.clientWidth + 2 && (x < ta.scrollLeft || x > ta.scrollLeft + ta.clientWidth - 60)) ta.scrollLeft = Math.max(0, x - ta.clientWidth / 2);
      hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft;
      try { ta.setSelectionRange(m[0], m[1]); } catch (e) { /* ignora */ }
    },
    limpar() { tex = { ms: [], atual: -1 }; hl.innerHTML = ''; },
    aplica(t) {          // o texto novo vai direto para o documento (como "Aplicar ao documento"), num único passo de desfazer
      if (S.doc.eol === '\r\n') t = t.replace(/\r?\n/g, '\r\n');
      T.fechaTudo(true); return T.transacao(() => { S.doc = P.parse(t); return true; });
    },
    substituirUm(k, re, rep) {
      const m = tex.ms[k]; if (!m) return false; const v = ta.value;
      return this.aplica(v.slice(0, m[0]) + rep + v.slice(m[1]));
    },
    substituirTodos(re, rep) {
      const v = ta.value; let n = 0; re.lastIndex = 0;
      const novo = v.replace(re, () => { n++; return rep; });
      if (n) this.aplica(novo);
      return { n, ignorados: 0 };
    }
  };

  /* ------------------------------------------------------------ adaptador: PDF (palavras com posição vindas do servidor) */
  const cachePdf = new Map();
  let pdfMs = [];
  async function palavrasPdf() {
    const f = T.pdfFonte(), chave = f.q + '|' + f.v;
    if (!cachePdf.has(chave)) {
      const p = fetch('/api/pdf/palavras?' + f.q + '&v=' + f.v).then(r => r.json()).then(j => { if (j.erro) throw new Error(j.erro); return j.paginas; });
      p.catch(() => cachePdf.delete(chave)); cachePdf.set(chave, p);
      if (cachePdf.size > 6) cachePdf.delete(cachePdf.keys().next().value);
    }
    return cachePdf.get(chave);
  }
  const limpaPdf = () => document.querySelectorAll('#pdf-paginas .pdf-hit').forEach(e => e.remove());
  function pintaPdf() {
    limpaPdf();
    pdfMs.forEach(m => {
      const pg = $('#pdf-paginas').children[m.pag]; if (!pg) return; m.els = [];
      m.rects.forEach(r => {
        const d = document.createElement('div'); d.className = 'pdf-hit';
        Object.assign(d.style, { left: (r[0] / m.w * 100) + '%', top: (r[1] / m.h * 100) + '%', width: ((r[2] - r[0]) / m.w * 100) + '%', height: ((r[3] - r[1]) / m.h * 100) + '%' });
        pg.appendChild(d); m.els.push(d);
      });
    });
  }
  const adPdf = {
    async buscar(re) {
      let paginas; try { paginas = await palavrasPdf(); } catch (e) { T.aviso('Não foi possível ler o texto do PDF: ' + e.message, 5000); return 0; }
      pdfMs = [];
      paginas.forEach((pg, pag) => {
        const ws = pg.p.map(w => w[4].normalize('NFKC')); let texto = ''; const ini = [];
        ws.forEach((w, k) => { ini.push(texto.length); texto += w + ' '; });
        for (const [s, e] of achaTudo(texto, re)) {
          const rects = [];
          ws.forEach((w, k) => {
            const a = Math.max(s, ini[k]), b = Math.min(e, ini[k] + w.length); if (b <= a) return;
            const [x0, y0, x1, y1] = pg.p[k], f0 = (a - ini[k]) / w.length, f1 = (b - ini[k]) / w.length;
            const r = [x0 + (x1 - x0) * f0, y0, x0 + (x1 - x0) * f1, y1], u = rects[rects.length - 1];
            if (u && Math.abs(u[1] - r[1]) < 2 && r[0] - u[2] < 12) u[2] = r[2]; else rects.push(r);          // palavras seguidas na mesma linha viram um retângulo só
          });
          if (rects.length) pdfMs.push({ pag, w: pg.w, h: pg.h, rects });
        }
      });
      pintaPdf(); return pdfMs.length;
    },
    perto() { const topo = $('#pdfwrap').getBoundingClientRect().top; const k = pdfMs.findIndex(m => m.els && m.els.length && m.els[0].getBoundingClientRect().bottom > topo + 4); return k < 0 ? pdfMs.length - 1 : k; },
    ir(k, semRolar) {
      const m = pdfMs[k]; if (!m || !m.els || !m.els.length) return;
      document.querySelectorAll('#pdf-paginas .pdf-hit.cur').forEach(e => e.classList.remove('cur'));
      m.els.forEach(e => e.classList.add('cur')); if (semRolar) return; m.els[0].scrollIntoView({ block: 'center', inline: 'nearest' });
    },
    limpar() { pdfMs = []; limpaPdf(); }
  };

  /* ------------------------------------------------------------ a barra de busca de cada painel */
  const barras = {};
  function criaBusca(nome, painel, ad, { substitui, topo, topoAb, dirAb }) {
    const w = document.createElement('div'); w.className = 'busca'; w.hidden = true; w.style.setProperty('--b-top', topo + 'px');
    w.innerHTML = `<div class="b-lin"><input class="b-q" placeholder="Buscar" spellcheck="false" autocomplete="off"><span class="b-n"></span>
      <button class="b-bt" data-a="ant" title="Anterior (Shift+Enter)">↑</button><button class="b-bt" data-a="prox" title="Próximo (Enter)">↓</button>
      <button class="b-bt b-op" data-o="aa" title="Diferenciar maiúsculas de minúsculas">Aa</button><button class="b-bt b-op" data-o="pal" title="Palavra inteira">ab</button>
      ${substitui ? '<button class="b-bt" data-a="sub" title="Substituir">⇄</button>' : ''}<button class="b-bt" data-a="esconde" title="Esconder (Esc)">▸</button></div>
      ${substitui ? '<div class="b-lin b-sub" hidden><input class="b-r" placeholder="Substituir por" spellcheck="false" autocomplete="off"><button class="b-bt txt" data-a="um" title="Substitui esta ocorrência e vai para a próxima">Substituir</button><button class="b-bt txt" data-a="todos" title="Substitui todas as ocorrências">Todos</button></div>' : ''}`;
    const ab = document.createElement('button'); ab.className = 'b-abre'; ab.type = 'button'; ab.textContent = '⌕'; ab.title = 'Buscar (Ctrl+F)'; ab.style.setProperty('--b-top', (topoAb === undefined ? topo : topoAb) + 'px'); if (dirAb !== undefined) ab.style.setProperty('--b-dir', dirAb + 'px');
    painel.append(ab, w);
    const q = w.querySelector('.b-q'), r = w.querySelector('.b-r'), cont = w.querySelector('.b-n'), sub = w.querySelector('.b-sub');
    let total = 0, idx = -1, token = 0, tm = 0, parado = false;          // parado: o resultado atual está só marcado; o 1º Enter leva até ele
    const mostra = () => { cont.textContent = !q.value ? '' : (total ? `${idx + 1}/${total}` : 'sem resultados'); cont.classList.toggle('nada', !!q.value && !total); };
    w.querySelectorAll('.b-op').forEach(b => b.classList.toggle('on', !!opt[b.dataset.o]));
    /** digitar (ou o documento ser redesenhado) só marca: a tela fica onde está. rolar=true: depois de substituir, segue para a próxima */
    async function rodar(manter, rolar) {
      const meu = ++token, re = regex(q.value);
      if (!re) { ad.limpar(); total = 0; idx = -1; mostra(); return; }
      const t = await ad.buscar(re); if (meu !== token) return;
      total = t; idx = t ? (manter && idx >= 0 ? Math.min(idx, t - 1) : ad.perto()) : -1; mostra(); if (t) ad.ir(idx, !rolar);
      if (!rolar && !manter) parado = true;
    }
    const agenda = manter => { clearTimeout(tm); tm = setTimeout(() => rodar(manter), 160); };
    function vai(d) { if (!total) return; if (!(parado && d > 0)) idx = (idx + d + total) % total; parado = false; ad.ir(idx); mostra(); }
    function abrir(texto) {
      w.hidden = false; ab.hidden = true;
      if (typeof texto === 'string' && texto) q.value = texto;
      q.focus(); q.select(); if (q.value) rodar(false);
    }
    function fechar() { w.hidden = true; ab.hidden = false; token++; ad.limpar(); }
    async function trocaUm() {
      const re = regex(q.value); if (!re || idx < 0) return; const rep = r.value;
      const ok = await ad.substituirUm(idx, re, rep); if (!ok) return;
      if (rep && regex(q.value).test(rep)) idx++;          // o texto novo também casa com a busca: segue para a próxima
      await rodar(true, true);
    }
    async function trocaTodos() {
      const re = regex(q.value); if (!re || !total) return;
      const res = await ad.substituirTodos(re, r.value);
      T.aviso(res.n ? `${res.n} substituiç${res.n > 1 ? 'ões' : 'ão'}${res.ignorados ? ` · ${res.ignorados} ocorrência${res.ignorados > 1 ? 's' : ''} em trechos que só o Modo TeX edita (não alterada${res.ignorados > 1 ? 's' : ''})` : ''}.` : 'Nada foi substituído (as ocorrências estão em trechos que só o Modo TeX edita).', 6000);
      await rodar(false);
    }
    w.addEventListener('click', ev => {
      const b = ev.target.closest('.b-bt'); if (!b) return;
      if (b.dataset.o) { opt[b.dataset.o] = !opt[b.dataset.o]; T.ls.set('buscaOpt', opt); document.querySelectorAll('.busca .b-op').forEach(x => x.classList.toggle('on', !!opt[x.dataset.o])); rodar(true); return; }
      ({ ant: () => vai(-1), prox: () => vai(1), esconde: fechar, sub: () => { sub.hidden = !sub.hidden; if (!sub.hidden) r.focus(); }, um: trocaUm, todos: trocaTodos })[b.dataset.a]();
    });
    q.addEventListener('input', () => agenda(false));
    w.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechar(); }
      else if (ev.key === 'Enter') { ev.preventDefault(); if (ev.target === r) trocaUm(); else vai(ev.shiftKey ? -1 : 1); }
    });
    ab.addEventListener('click', () => abrir());
    const b = { w, abrir, fechar, aberta: () => !w.hidden, refresca: () => { if (!w.hidden && q.value) agenda(true); }, atual: () => idx };
    barras[nome] = b; return b;
  }
  /* a barra fica aberta enquanto você clica, edita e rola: só se esconde pelo ▸, pelo Esc dentro dela ou pelo próprio botão ⌕ da barra de guias */
  const bVis = criaBusca('visual', $('#p-visual'), adVisual, { substitui: true, topo: 8 });
  const bTex = criaBusca('tex', $('#p-tex'), adTex, { substitui: true, topo: 42, topoAb: 11, dirAb: 24 });
  const bPdf = criaBusca('pdf', $('#p-pdf'), adPdf, { substitui: false, topo: 8, topoAb: 8, dirAb: 20 });

  /* o documento muda (edição, desfazer, outro arquivo, PDF novo): a busca aberta se refaz sozinha */
  const refresca = (nome, ms) => { const b = barras[nome]; if (!b || !b.aberta()) return () => {}; return b.refresca; };
  let tv = 0; T.hooks.aoDesenhar = T.hooks.aoReconstruir = () => { if (bVis.aberta()) { clearTimeout(tv); tv = setTimeout(bVis.refresca, 250); } };
  let tt = 0; T.hooks.aoCod = () => { if (bTex.aberta()) { clearTimeout(tt); tt = setTimeout(bTex.refresca, 120); } };
  ta.addEventListener('input', () => { if (bTex.aberta()) { clearTimeout(tt); tt = setTimeout(bTex.refresca, 250); } });
  T.hooks.pdfMontou = () => { if (bPdf.aberta()) bPdf.refresca(); };
  T.hooks.buscarNoPdf = texto => bPdf.abrir(texto);
  T.hooks.abrirBusca = nome => { const x = barras[nome]; if (!x) return; if (x.aberta()) x.fechar(); else x.abrir(); };          // botão ⌕ da barra de guias          // usado pelo menu do botão direito no PDF
  void refresca;

  /* Ctrl+F: abre a busca do painel em uso (ou do Visual) */
  let ultimo = 'visual';
  document.addEventListener('focusin', ev => { const p = ev.target.closest && ev.target.closest('#p-visual,#p-tex,#p-pdf'); if (p) ultimo = p.id.slice(2); }, true);
  document.addEventListener('mousedown', ev => { const p = ev.target.closest && ev.target.closest('#p-visual,#p-tex,#p-pdf'); if (p) ultimo = p.id.slice(2); }, true);
  document.addEventListener('keydown', ev => {
    if (!window.TexAtalhos || !window.TexAtalhos.casa(ev, 'buscar')) return;
    ev.preventDefault();
    const alvo = (T.Dock.visivel && T.Dock.visivel(ultimo)) ? ultimo : 'visual';
    let sel = '';
    if (alvo === 'tex') sel = ta.value.slice(ta.selectionStart, ta.selectionEnd); else sel = String(getSelection());
    sel = sel.trim(); if (sel.length > 80 || /\n/.test(sel)) sel = '';
    barras[alvo].abrir(sel);
  }, true);
  document.addEventListener('keydown', ev => {          // F3 / Shift+F3: próxima / anterior com a busca aberta
    if (ev.key !== 'F3') return; const b = Object.values(barras).find(x => x.aberta()); if (!b) return; ev.preventDefault();
    b.w.querySelector(ev.shiftKey ? '[data-a=ant]' : '[data-a=prox]').click();
  });
})();
