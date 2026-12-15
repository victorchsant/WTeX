/* WTeX — "TeX | Visual" nos campos das ferramentas que recebem (ou mostram) texto com LaTeX.
   No Visual o campo é desenhado como no modo Visual do editor (KaTeX nas fórmulas), com os comandos e ambientes do preâmbulo do documento aberto.
   O texto continua o mesmo no campo: os botões da ferramenta (copiar, inserir, conferir…) não mudam em nada. Só exibição.
   Para ligar num campo novo, basta acrescentar uma linha em CAMPOS (ou chamar window.CampoVisual.liga(textarea, {chave, modo})). */
(function () {
  'use strict';
  const CAMPOS = [
    // [seletor, chave guardada, modo: 'texto' | 'formula', quando (opcional)]
    ['#wt-tex', 'lean-tex', 'texto'],
    ['#wl-res > textarea.ferr-ta', 'dossie', 'texto', ta => !/^\s*(--|\/-|import )/.test(ta.value)],          // o esqueleto Lean não é LaTeX
    ['#ia-txt', 'wlean-ia', 'texto'],
    ['#tr-orig', 'trad-orig', 'texto'],
    ['#tr-dest', 'trad-dest', 'texto'],
    ['#grf-txt', 'gramatica', 'texto'],
    ['#fc-f', 'calcular', 'formula'],
    ['#cl-novo', 'transf-novo', 'texto'],
    ['textarea.cl-ed', 'transf-edita', 'texto'],
    ['#ia-novo', 'ia-proposta', 'texto'],
    ['#ia-ped', 'ia-pedido', 'texto'],
    ['.ferr-corpo[data-tab="converter"] textarea.ferr-ta[readonly]', 'converter', 'texto']          // inclui as sub-abas Beamer e Tabela
  ];
  const LIMITE = 60000;          // acima disso o desenho travaria a tela: mostra só o começo
  const guarda = { le: k => { try { return localStorage.getItem('wtex_cv_' + k) === '1'; } catch (e) { return false; } }, poe: (k, v) => { try { localStorage.setItem('wtex_cv_' + k, v ? '1' : '0'); } catch (e) { /* sem armazenamento */ } } };
  const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
  const ligados = new Set();

  const preambuloDoDocumento = () => {
    try { const t = window.WTeX.textoCompleto().replace(/\r\n/g, '\n'), i = t.indexOf('\\begin{document}'); return i > 0 ? t.slice(0, i) : ''; } catch (e) { return ''; }
  };

  /** texto com LaTeX -> HTML, bloco a bloco, como no modo Visual */
  function desenhaTexto(texto) {
    const P = window.TexParser, R = window.TexRender;
    let t = String(texto).replace(/\r\n/g, '\n'), cortado = false;
    if (t.length > LIMITE) { t = t.slice(0, LIMITE); cortado = true; }
    // linhas só de comentário saem antes: escondidas depois, elas emendavam os parágrafos (“procurado.Com isso”). Dentro de verbatim ficam.
    if (!/\\begin\{(verbatim|lstlisting|minted)/.test(t)) t = t.replace(/^[ \t]*%[^\n]*(\n|$)/gm, '');
    if (/\\begin\{frame\}/.test(t)) {          // slides (Beamer): cada um vira um título seguido do conteúdo (no editor, quem abre os frames é outra parte)
      t = t.replace(/\\begin\{frame\}(?:<[^>]*>)?(?:\[[^\]]*\])?(?:\{((?:[^{}]|\{[^{}]*\})*)\})?/g, (m, titulo) => '\n\\medskip\\hrule\n' + (titulo ? '\n\\subsection*{' + titulo + '}\n' : '\n'))
        .replace(/\\frametitle\{((?:[^{}]|\{[^{}]*\})*)\}/g, '\n\\subsection*{$1}\n').replace(/\\end\{frame\}/g, '\n');
    }
    if (!t.trim()) return '<p class="muted small">(vazio)</p>';
    let fonte = t;
    if (!/\\begin\{document\}/.test(t)) {          // trecho solto: vale o preâmbulo do documento aberto (comandos, teoremas)
      const pre = preambuloDoDocumento();
      fonte = pre + '\\begin{document}\n' + t + '\n\\end{document}\n';
    }
    const doc = P.parse(fonte), ctx = R.novoCtx(doc, { mostrarComentarios: false, mostrarRotulos: false });
    const partes = [];
    for (const b of doc.blocos) {
      if (b.kind === 'comentario') continue;
      try { partes.push(R.renderBloco(b, ctx)); } catch (e) { partes.push(`<pre class="cv-cru">${esc(b.src)}</pre>`); }
    }
    const html = partes.join('');
    return (html.trim() ? html : `<pre class="cv-cru">${esc(t)}</pre>`) + (cortado ? '<p class="muted small">… (texto longo: o Visual mostra só o começo; o campo TeX tem tudo)</p>' : '');
  }

  /** uma fórmula (com ou sem $) */
  function desenhaFormula(texto) {
    const R = window.TexRender, s = String(texto).trim();
    if (!s) return '<p class="muted small">(vazio)</p>';
    const ctx = (window.WTeX && window.WTeX.S && window.WTeX.S.ctx) || { macros: {} };
    return s.split(/\n+/).map(linha => {
      const f = R.texDaFormula(linha.trim()), erro = R.mathErro(f.tex, true, ctx);
      return `<div class="cv-form">${R.mathHTML(f.tex, true, ctx)}</div>` + (erro ? `<div class="cv-erro">${esc(erro)}</div>` : '');
    }).join('');
  }

  function liga(ta, op) {
    if (!ta || ta.dataset.cv || !window.TexRender || !window.TexParser) return null;
    ta.dataset.cv = op.chave;
    const barra = document.createElement('div'); barra.className = 'cv-barra';
    barra.innerHTML = '<span class="cv-seg" role="group" aria-label="Como ver este campo"><button type="button" data-cv="tex" title="Mostrar o código">TeX</button><button type="button" data-cv="vis" title="Mostrar desenhado, como no modo Visual (duplo clique no desenho volta ao código)">Visual</button></span>';
    const vis = document.createElement('div'); vis.className = 'cv-vis'; vis.hidden = true; vis.tabIndex = 0;
    ta.before(barra); ta.after(vis);
    const focoOriginal = ta.focus.bind(ta);
    let ativo = false, ultimo = null;
    const desenha = () => {
      if (ta.value === ultimo) return; ultimo = ta.value;
      const rolagem = vis.scrollTop;
      try { vis.innerHTML = op.modo === 'formula' ? desenhaFormula(ta.value) : desenhaTexto(ta.value); } catch (e) { vis.innerHTML = `<div class="cv-erro">Não consegui desenhar: ${esc(e.message)}</div><pre class="cv-cru">${esc(ta.value)}</pre>`; }
      vis.scrollTop = rolagem;
    };
    const poe = (v, grava) => {
      if (v === ativo && !grava) return;
      if (v) { const h = ta.offsetHeight; vis.style.minHeight = (h > 30 ? h : 60) + 'px'; }
      ativo = v; ta.hidden = v; vis.hidden = !v;
      barra.querySelectorAll('[data-cv]').forEach(b => { const on = (b.dataset.cv === 'vis') === v; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
      const previa = ta.parentElement.querySelector('.tr-ver'); if (previa) previa.hidden = v;          // na Tradução, a prévia pequena repetiria o desenho
      if (v) { ultimo = null; desenha(); }
      if (grava) guarda.poe(op.chave, v);
    };
    barra.addEventListener('click', ev => { const b = ev.target.closest('[data-cv]'); if (!b) return; ev.preventDefault(); ev.stopPropagation(); poe(b.dataset.cv === 'vis', true); if (b.dataset.cv === 'tex') focoOriginal(); });
    vis.addEventListener('dblclick', () => { poe(false, true); focoOriginal(); });
    vis.addEventListener('click', ev => { const a = ev.target.closest('a'); if (a) ev.preventDefault(); });          // links e referências do desenho não navegam
    ta.addEventListener('input', () => { if (ativo) desenha(); });
    ta.focus = (...a) => { if (ativo) poe(false, false); focoOriginal(...a); };          // a ferramenta pediu o campo (ex.: selecionar um trecho): mostra o código
    const item = { ta, barra, vis, atualiza: () => { if (ativo) desenha(); }, poe };
    ligados.add(item);
    poe(guarda.le(op.chave), false);
    barra.querySelector(`[data-cv=${ativo ? 'vis' : 'tex'}]`).classList.add('on');
    return item;
  }

  function procura() {
    for (const [sel, chave, modo, quando] of CAMPOS) {
      for (const ta of document.querySelectorAll(sel)) { if (!ta.dataset.cv && ta.tagName === 'TEXTAREA' && (!quando || quando(ta))) liga(ta, { chave, modo }); }
    }
  }
  let agendado = 0;
  new MutationObserver(() => { if (!agendado) agendado = setTimeout(() => { agendado = 0; procura(); }, 60); }).observe(document.body, { childList: true, subtree: true });
  setInterval(() => {          // a ferramenta pode escrever no campo sem avisar (tradução pronta, resposta da IA)
    for (const it of ligados) { if (!it.ta.isConnected) { ligados.delete(it); it.barra.remove(); it.vis.remove(); } else if (!it.vis.hidden && it.vis.offsetParent) it.atualiza(); }
  }, 600);
  procura();
  window.CampoVisual = { liga, desenhaTexto, desenhaFormula };
})();
