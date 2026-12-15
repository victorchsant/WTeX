/* WTeX — botão direito sobre uma chamada do código ou do texto: \ref/\eqref/\cite (e macros do projeto como \rcite) levam ao local (o \label ou a obra),
   \input/\include/\subfile abrem o arquivo em nova guia, \includegraphics abre a imagem, \bibliography/\addbibresource abre o .bib e \usepackage abre a documentação.
   Vale no código (guia TeX, editor de bloco, janelas de edição) e no Visual (texto pronto, fichas do campo em edição, blocos \input/\bibliography). */
(function () {
  'use strict';
  const T = window.WTeX, S = T.S;
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const REFS = /^(ref|eqref|autoref|cref|Cref|pageref|nameref|vref)$/;
  const CITES = /^(cite[A-Za-z]*|parencite|textcite|nocite)$/;
  const RE_CHAMADA = /\\([A-Za-z]+)\*?\s*((?:\[[^\]\n]*\]\s*){0,2})\{([^{}\n]*)\}/g;

  /** macros do projeto que se comportam como \ref ou \cite (o corpo usa \ref/\cite): ex.: \newcommand{\rcite}[1]{\cite{#1}} */
  function macrosDoProjeto() {
    const r = {};
    for (const [nome, m] of Object.entries((S.doc && S.doc.cfg && S.doc.cfg.macrosTxt) || {})) {
      const c = m.corpo || '';
      if (/\\(cite[A-Za-z]*|parencite|textcite)\b/.test(c)) r[nome.replace(/^\\/, '')] = 'cite';
      else if (/\\(ref|eqref|autoref|cref|Cref)\b/.test(c)) r[nome.replace(/^\\/, '')] = 'ref';
    }
    return r;
  }
  /** a chamada que contém a posição pos (na linha) do texto: { tipo, cmd, chaves, chave } ou null */
  function acharChamada(t, pos) {
    const ini = t.lastIndexOf('\n', pos - 1) + 1; let fim = t.indexOf('\n', pos); if (fim < 0) fim = t.length;
    const linha = t.slice(ini, fim), p = pos - ini, mac = macrosDoProjeto();
    RE_CHAMADA.lastIndex = 0; let m;
    while ((m = RE_CHAMADA.exec(linha))) {
      if (p < m.index || p > m.index + m[0].length) continue;
      const cmd = m[1]; let tipo = null;
      if (/^(input|include|subfile)$/.test(cmd)) tipo = 'tex';
      else if (cmd === 'includegraphics') tipo = 'imagem';
      else if (/^(bibliography|addbibresource)$/.test(cmd)) tipo = 'bib';
      else if (/^(usepackage|RequirePackage)$/.test(cmd)) tipo = 'pacote';
      else if (REFS.test(cmd)) tipo = 'ref';
      else if (CITES.test(cmd)) tipo = 'cite';
      else if (mac[cmd]) tipo = mac[cmd];
      if (!tipo) continue;
      const abre = m.index + m[0].lastIndexOf('{') + 1, partes = []; let off = abre;
      m[3].split(',').forEach(x => { partes.push([x.trim(), off, off + x.length]); off += x.length + 1; });
      const chaves = partes.map(x => x[0]).filter(Boolean), sob = partes.find(([, a, b]) => p >= a && p <= b && a !== b);
      if (!chaves.length) continue;
      return { tipo, cmd, chaves, chave: sob ? sob[0] : chaves[0] };
    }
    return null;
  }

  /* ---- onde está o \label / a obra */
  function inicioDoBloco(i) { let pos = S.doc.pre.length + S.doc.lead.length; for (let q = 0; q < i; q++) pos += S.doc.blocos[q].src.length + S.doc.blocos[q].ws.length; return pos; }
  function linhaEm(i, desloc) { return T.textoCompleto().slice(0, inicioDoBloco(i) + desloc).split('\n').length; }
  function blocoDoRotulo(chave) {
    const re = new RegExp('\\\\label\\s*\\{' + escRe(chave) + '\\}');
    for (let i = 0; i < S.doc.blocos.length; i++) { const m = re.exec(S.doc.blocos[i].src); if (m) return { i, desloc: m.index }; }
    return null;
  }
  function blocoDaObra(chave) {
    const re = new RegExp('\\\\bibitem\\s*(?:\\[[^\\]]*\\])?\\s*\\{' + escRe(chave) + '\\}');
    for (let i = 0; i < S.doc.blocos.length; i++) { if (S.doc.blocos[i].kind !== 'bibliografia') continue; const m = re.exec(S.doc.blocos[i].src); if (m) return { i, desloc: m.index }; }
    return null;
  }
  /** vai até o ponto: no código (guia TeX / editor de bloco) mostra a linha no TeX; no Visual leva a tela ao bloco e o faz piscar */
  function irPara(onde, noCodigo) {
    if (noCodigo && T.hooks.irNoTex) { T.fechaTudo(true); T.hooks.irNoTex({ linha: linhaEm(onde.i, onde.desloc) }); return; }
    T.fechaTudo(true); T.irParaBloco(onde.i, true);
  }
  function nomesBib() {
    const nomes = []; for (const m of T.textoCompleto().matchAll(/\\bibliography\s*\{([^}]*)\}|\\addbibresource\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)) (m[1] || m[2]).split(',').forEach(x => x.trim() && nomes.push(x.trim()));
    return nomes;
  }
  const pastasGraficos = () => { const m = /\\graphicspath\s*\{((?:\s*\{[^{}]*\})+)\s*\}/.exec(T.textoCompleto()); return m ? [...m[1].matchAll(/\{([^{}]*)\}/g)].map(x => x[1]) : []; };
  async function resolve(nome, tipo) {
    const r = await T.post('/api/resolver', { caminho: S.caminho || '', nome, tipo, pastas: tipo === 'imagem' ? pastasGraficos() : [] });
    return r.caminho;
  }
  async function abreExterno(nome, tipo) {
    const cam = await resolve(nome, tipo);
    if (!cam) { T.aviso(`Não encontrei “${nome}” (procurei ao lado de ${S.caminho ? S.caminho.split(/[\\/]/).pop() : 'do documento'}${tipo === 'imagem' ? ' e nas pastas do \\graphicspath' : ''}).`, 6000); return; }
    try { await T.post('/api/abrir-externo', { caminho: cam }); } catch (e) { T.aviso('Não consegui abrir: ' + e.message, 5000); }
  }

  /** itens do menu para uma chamada */
  function itens(ch, noCodigo) {
    const r = [];
    if (ch.tipo === 'ref') ch.chaves.slice(0, 4).forEach(k => {
      const o = blocoDoRotulo(k);
      r.push({ texto: `Ir para o local de “${k}”`, desativado: !o, dica: o ? '' : 'rótulo não encontrado no documento', acao: () => irPara(o, noCodigo) });
    });
    else if (ch.tipo === 'cite') ch.chaves.slice(0, 4).forEach(k => {
      const o = blocoDaObra(k);
      if (o) r.push({ texto: `Ir para a obra “${k}”`, acao: () => irPara(o, noCodigo) });
      else { const bibs = nomesBib().slice(0, 3); if (bibs.length) bibs.forEach(b => r.push({ texto: `Abrir ${b.replace(/\.bib$/i, '')}.bib (obra “${k}”)`, acao: () => abreExterno(b, 'bib') })); else r.push({ texto: `Ir para a obra “${k}”`, desativado: true, dica: 'sem \\bibitem nem arquivo .bib no documento', acao: () => {} }); }
    });
    else if (ch.tipo === 'tex') r.push({ texto: `Abrir “${ch.chave}” em nova guia`, acao: async () => { const c = await resolve(ch.chave, 'tex'); if (c) T.abrirCaminho(c); else T.aviso(`Não encontrei “${ch.chave}” ao lado do documento.`, 5000); } });
    else if (ch.tipo === 'imagem') r.push({ texto: `Abrir a imagem “${ch.chave}”`, acao: () => abreExterno(ch.chave, 'imagem') });
    else if (ch.tipo === 'bib') ch.chaves.slice(0, 4).forEach(k => r.push({ texto: `Abrir ${k.replace(/\.bib$/i, '')}.bib`, acao: () => abreExterno(k, 'bib') }));
    else if (ch.tipo === 'pacote') r.push({ texto: `Documentação do pacote “${ch.chave}”`, acao: async () => {
      T.aviso('Abrindo a documentação…', 2500);
      try { const j = await T.post('/api/documentacao', { pacote: ch.chave }); if (j.ok && j.via === 'ctan') T.aviso('Sem a documentação local: abri a página do pacote no CTAN.', 5000); else if (!j.ok) T.aviso(j.erro || 'Não consegui abrir a documentação.', 5000); }
      catch (e) { T.aviso('Não consegui abrir a documentação: ' + e.message, 5000); }
    } });
    return r;
  }

  /* ---- menu */
  let menu = null;
  const fecha = () => { if (menu) { menu.remove(); menu = null; } document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', tecla, true); };
  const fora = ev => { if (menu && !menu.contains(ev.target)) fecha(); };
  const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); fecha(); } };
  function mostraMenu(x, y, lista) {
    fecha();
    menu = document.createElement('div'); menu.className = 'ctxmenu';
    menu.innerHTML = lista.map((it, k) => { const bt = `<button type="button" class="cm-i" data-k="${k}" ${it.desativado ? 'disabled' : ''} ${it.dica ? `title="${esc(it.dica)}"` : ''}>${esc(it.texto)}</button>`; return it.bolinha ? `<div class="cm-lin">${bt}<button type="button" class="cm-dot" data-d="${k}" ${it.desativado ? 'disabled' : ''} title="Trocar a cor" aria-label="Trocar a cor" style="background:${esc(it.bolinha)}"></button></div>` : bt; }).join('');
    document.body.appendChild(menu);
    menu.style.left = Math.min(x, innerWidth - menu.offsetWidth - 8) + 'px'; menu.style.top = Math.min(y, innerHeight - menu.offsetHeight - 8) + 'px';
    menu.addEventListener('mousedown', ev => ev.preventDefault());          // não tira o cursor do texto
    menu.addEventListener('click', ev => {
      const d = ev.target.closest('[data-d]'); if (d && !d.disabled) { const r = d.getBoundingClientRect(); fecha(); lista[+d.dataset.d].trocar(r.left, r.bottom + 4); return; }          // bolinha: trocar a cor
      const b = ev.target.closest('[data-k]'); if (!b || b.disabled) return; fecha(); lista[+b.dataset.k].acao();
    });
    document.addEventListener('pointerdown', fora, true); document.addEventListener('keydown', tecla, true);
  }

  /* ---- campos de código (guia TeX, editor de bloco, janelas): a chamada onde está o cursor */
  /* o botão direito nos campos de código é montado em atalhos.js (itens de chamada + comentar + destaque) */

  /* ---- Visual: \ref/\cite do texto pronto, fichas do campo em edição, blocos \input/\bibliography e imagens */
  T.hooks.itensChamada = ev => {
    const t = ev.target; if (!t || !t.closest) return [];
    let ch = null;
    const ref = t.closest('.ref, .cit');
    if (ref && ref.dataset.k) { const chaves = ref.dataset.k.split(',').map(x => x.trim()).filter(Boolean); ch = chaves.length ? { tipo: ref.classList.contains('cit') ? 'cite' : 'ref', cmd: '', chaves, chave: chaves[0] } : null; }
    if (!ch) { const chip = t.closest('.rchip[data-src]'); if (chip) ch = acharChamada(chip.dataset.src, 1); }
    const bl = t.closest('.bl'), b = bl && bl.dataset.i !== undefined ? S.doc.blocos[+bl.dataset.i] : null;
    if (!ch) { const img = t.closest('img[src*="arquivo="]'); if (img) { const a = new URL(img.src, location.href).searchParams.get('arquivo'); if (a) ch = { tipo: 'imagem', cmd: 'includegraphics', chaves: [a], chave: a }; } }
    if (!ch && b && b.cmd && /^(input|include|subfile|bibliography)$/.test(b.cmd)) { const m = /\\[A-Za-z]+\*?[^{\n]*\{/.exec(b.src); ch = m ? acharChamada(b.src, m.index + 1) : null; }
    return ch ? itens(ch, false) : [];
  };
  /** 'ref' | 'cite' | null: o que o comando \cmd referencia (inclui as macros do projeto, como \rcite) */
  const tipoDoComando = cmd => (REFS.test(cmd) ? 'ref' : CITES.test(cmd) ? 'cite' : macrosDoProjeto()[cmd] || null);
  document.addEventListener('click', async ev => {          // botão "↗ Abrir parte" do cartão de \input/\include/\subfile
    const bt = ev.target.closest && ev.target.closest('.mk-abrir'); if (!bt) return;
    ev.preventDefault(); ev.stopPropagation();
    const c = await resolve(bt.dataset.parte, 'tex');
    if (c) T.abrirCaminho(c); else T.aviso(`Não encontrei “${bt.dataset.parte}” ao lado do documento.`, 5000);
  }, true);
  T.chamadas = { acharChamada, itens, mostraMenu, tipoDoComando };
})();
