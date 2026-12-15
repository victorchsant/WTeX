/* WTeX — modo visual: edição direta no texto (sem código LaTeX), barra de ferramentas e configurações automáticas do documento. */
(function () {
  'use strict';
  const T = window.WTeX, S = T.S, P = T.P, R = T.R, Rico = window.TexRico, PP = window.TexPreambulo;
  const $ = s => document.querySelector(s), esc = T.esc;
  const NOMES_KIND = { bruto: 'comando avançado', flutuante: 'figura/tabela', pre: 'preâmbulo' };
  try { document.execCommand('styleWithCSS', false, false); document.execCommand('defaultParagraphSeparator', false, 'p'); } catch (e) { /* ignora */ }

  /* ------------------------------------------------------------ edição de um bloco no próprio texto */
  let clique = null;
  document.addEventListener('mousedown', ev => {                      // lembra onde o usuário clicou (cursor e fórmula clicada)
    const bl = ev.target.closest && ev.target.closest('.bl');
    const mj = ev.target.closest && ev.target.closest('.mj');
    clique = { x: ev.clientX, y: ev.clientY, mjIdx: (bl && mj && !bl.classList.contains('editando')) ? [...bl.querySelectorAll('.mj')].indexOf(mj) : -1 };
  }, true);
  const sujar = () => { if (S.ed && S.ed.rich) S.ed.rich.estado.mudou = true; };

  function selecionaCorpo(raiz) {
    let ini = null;
    for (const n of raiz.childNodes) {
      if (n.nodeType === 1 && (n.dataset.hdr !== undefined || n.classList.contains('rc-label'))) continue;          // cabeçalho e rótulos invisíveis não entram na seleção
      if (n.nodeType === 3 && !n.nodeValue.trim()) continue; ini = n; break;
    }
    const r = document.createRange();
    if (ini) r.setStartBefore(ini); else r.setStart(raiz, raiz.childNodes.length);
    r.setEnd(raiz, raiz.childNodes.length); const s = getSelection(); s.removeAllRanges(); s.addRange(r);
  }
  function posicionaCursor(raiz, opts) {
    raiz.focus({ preventScroll: true });
    if (opts.selecionar) { selecionaCorpo(raiz); return; }
    if (clique && clique.mjIdx >= 0) {                                 // clicou numa fórmula: ela já abre em edição, na própria linha
      const w = raiz.querySelectorAll('.rmath, .rdisp')[clique.mjIdx];
      if (w) { const mf = Rico.ativaMath(w); setTimeout(() => mf && mf.focus({ preventScroll: true }), 40); return; }
    }
    const s = getSelection();
    if (clique && document.caretRangeFromPoint) {
      const r = document.caretRangeFromPoint(clique.x, clique.y);
      if (r && raiz.contains(r.startContainer) && !(r.startContainer.parentElement && r.startContainer.parentElement.closest('[data-hdr]'))) { s.removeAllRanges(); s.addRange(r); return; }
    }
    const r = document.createRange(); r.selectNodeContents(raiz); r.collapse(false); s.removeAllRanges(); s.addRange(r);
  }
  function teclas(el) {
    el.addEventListener('keydown', ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); T.fechaTudo(false); }
      else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); T.fechaTudo(true, true); }
    });
  }

  function editarEquacao(bl, i, b) {
    const mu = Rico.eqMulti(b.src), fs = mu ? null : Rico.eqSimples(b.src);
    if (!mu && !fs) { T.aviso('Este formato de equação (eqnarray…) só pode ser editado no Modo TeX.', 5000); return; }
    const est = { mudou: false };
    const w = mu ? Rico.criaMath(Rico.mfDeMulti(mu), true, S.ctx, () => { est.mudou = true; }, { env: mu.env + (mu.estrela ? '*' : ''), multi: JSON.stringify(mu), numerar: mu.estrela ? '' : '1' })
      : Rico.criaMath(fs.formula, true, S.ctx, () => { est.mudou = true; }, { open: fs.env ? '' : fs.abre, close: fs.env ? '' : fs.fecha, env: fs.env || '', rotulos: fs.rotulos.join(' '), rotAntes: fs.rotAntes ? '1' : '', nonum: fs.nonum ? '1' : '', tag: fs.tag || '' });
    const caixa = document.createElement('div'); caixa.className = 'req'; caixa.appendChild(w);
    const num = b.eqs && b.eqs[0] && b.eqs[0].linhas.find(l => l.numTxt);
    if (num) { const n = document.createElement('span'); n.className = 'rnum'; n.textContent = '(' + num.numTxt + (b.eqs[0].linhas.filter(l => l.numTxt).length > 1 ? '…' : '') + ')'; caixa.appendChild(n); }
    // barra da equação: numeração (liga/desliga) e, nas de várias linhas, linhas a mais ou a menos
    const barra = document.createElement('div'); barra.className = 'eq-barra'; barra.contentEditable = 'false';
    const envAtual = () => (w.dataset.env || '');
    const numerada = () => (mu ? w.dataset.numerar === '1' : (/^equation$/.test(envAtual()) && !w.dataset.nonum));
    barra.innerHTML = '<label class="ck" title="Liga ou desliga o número desta equação"><input type="checkbox" class="eq-num"> Numerar</label>' + (mu ? '<button type="button" class="rb-b" data-a="+" title="Adiciona uma linha depois da linha do cursor">＋ linha</button><button type="button" class="rb-b" data-a="-" title="Remove a linha do cursor">－ linha</button>' : '');
    const ck = barra.querySelector('.eq-num'); ck.checked = numerada();
    ck.addEventListener('change', () => {
      est.mudou = true;
      if (mu) w.dataset.numerar = ck.checked ? '1' : '';
      else if (ck.checked) { w.dataset.env = 'equation'; w.dataset.open = ''; w.dataset.close = ''; w.dataset.nonum = ''; }          // numerar: equation sem \nonumber
      else { if (/^equation$/.test(envAtual())) w.dataset.env = 'equation*'; w.dataset.nonum = ''; }
    });
    barra.addEventListener('mousedown', ev => { if (ev.target.closest('button')) ev.preventDefault(); });
    barra.addEventListener('click', ev => { const bt = ev.target.closest('button'); if (!bt) return; const mf = w.querySelector('math-field'); mf.focus(); try { mf.executeCommand(bt.dataset.a === '+' ? 'addRowAfter' : 'removeRow'); est.mudou = true; w.dataset.latex = mf.getValue('latex'); } catch (e) { T.aviso('Use Enter dentro da equação para criar uma linha nova.', 4000); } });
    bl.classList.add('editando', 'vis'); bl.innerHTML = ''; bl.appendChild(barra); bl.appendChild(caixa);
    const semEdicao = Rico.dispLatex(w);
    S.ed = { bl, i, orig: b.src, nova: false, b, rich: { estado: est, raiz: caixa }, obtemTexto: () => (est.mudou ? Rico.preservaEspacos(b.src, semEdicao, Rico.dispLatex(w)) : b.src) };
    const mf = w.querySelector('math-field'); teclas(mf); setTimeout(() => mf.focus({ preventScroll: true }), 40);
    atualizaBarra();
  }

  T.hooks.editarVisual = function (bl, i, opts) {
    opts = opts || {}; const b = S.doc.blocos[i]; if (!b) return;
    if (b.kind === 'equacao') {
      if (T.opc.modo === 'hibrido') {
        let el = bl, mj = el.querySelector('.mj');
        if (!mj) { T.irParaBloco(i, false); el = T.elBloco(i) || bl; mj = el.querySelector('.mj'); }          // bloco ainda sem desenhar (acabou de ser inserido): desenha antes
        if (mj) T.abrirFormula(el, mj); else T.aviso('Esta equação só pode ser editada no Modo TeX.', 4000);
        return;
      }          // Híbrido: equação abre a janela de código
      editarEquacao(bl, i, b); return;
    }
    const ed = Rico.criaEditor(b, Object.assign({}, S.ctx, { fn: S.fnBase[i] || 0 }), null);          // o número das notas de rodapé parte da contagem deste bloco (S.ctx.fn é só do último bloco desenhado)
    if (!ed || ed.inviavel) {
      if (T.opc.modo === 'hibrido') { T.editarBloco(bl, undefined, false, undefined, true); return; }          // Híbrido: o que não dá para editar no texto abre o código do bloco
      if (!ed) T.aviso(`Este bloco (${NOMES_KIND[b.kind] || b.kind}) só pode ser editado no Modo TeX.`, 4500); else T.aviso('Este bloco usa comandos avançados que o Modo Visual não consegue editar sem perder nada. Use o Modo TeX.', 6000);
      return;
    }
    bl.classList.add('editando', 'vis'); bl.innerHTML = ''; bl.appendChild(ed.raiz);
    S.ed = { bl, i, orig: b.src, nova: false, b, rich: ed, obtemTexto: () => (ed.estado.mudou ? ed.obtemTexto() : b.src) };
    teclas(ed.raiz); if (ed.foco) ed.foco(); else posicionaCursor(ed.raiz, opts); atualizaBarra();
    if (T.hooks.aoEditarCampo) T.hooks.aoEditarCampo(bl, S.ed);          // "+" laterais fixos ao lado de cada parte do campo
  };
  /** campo novo (modelo do "+" ou imagem): entra direto no documento e já abre em edição, com o texto-modelo selecionado */
  T.hooks.inserirVisual = function (apos, texto) {
    T.fechaTudo(true);
    const antes = S.doc.blocos.length;
    T.aplicaEdicao(apos, texto, true);
    if (S.doc.blocos.length > antes) { const idx = apos + 1, el = T.elBloco(idx); if (el) { el.scrollIntoView({ block: 'center' }); T.hooks.editarVisual(el, idx, { selecionar: true }); } }
  };
  T.hooks.aoMudarModo = function () { atualizaBarra(); };
  T.hooks.abrirDocumento = function () { abrirDocumento(); };

  /* ------------------------------------------------------------ barra de ferramentas */
  /** destaque do trecho selecionado: o \colorbox/\textcolor precisa do xcolor no preâmbulo */
  const itensDestaque = (x, y) => (S.ed && S.ed.rich && S.ed.b.kind !== 'equacao' ? Rico.itensDestaque(S.ctx, sujar, () => T.garantePacotes(['xcolor']), x, y) : []);
  T.hooks.itensSelecao = ev => (S.ed && S.ed.rich && S.ed.b.kind !== 'equacao' ? (Rico.selecaoDestacavel() ? itensDestaque() : []).concat(window.TexAtalhos ? window.TexAtalhos.itensVisual(ev) : []) : []);          // botão direito sobre texto selecionado (guia_tex.js)
  const barra = $('#ribbon');
  barra.addEventListener('mousedown', ev => { if (!ev.target.closest('select, input')) ev.preventDefault(); });
  /* setas nas pontas da barra (no lugar da barra de rolagem), só quando há o que rolar */
  const atualizaSetas = () => { const m = barra.scrollWidth - barra.clientWidth; barra.classList.toggle('rola-e', barra.scrollLeft > 2); barra.classList.toggle('rola-d', m > 2 && barra.scrollLeft < m - 2); };
  barra.addEventListener('scroll', atualizaSetas, { passive: true }); window.addEventListener('resize', atualizaSetas);
  if (window.ResizeObserver) new ResizeObserver(atualizaSetas).observe(barra);
  $('#rb-seta-e').addEventListener('click', () => barra.scrollBy({ left: -Math.max(160, barra.clientWidth * .6), behavior: 'smooth' }));
  $('#rb-seta-d').addEventListener('click', () => barra.scrollBy({ left: Math.max(160, barra.clientWidth * .6), behavior: 'smooth' }));         // clicar na barra não tira o cursor do texto
  const editando = () => !!(S.ed && S.ed.rich && S.ed.rich.raiz && S.ed.rich.raiz.classList.contains('rico'));
  function exigeTexto() { if (editando()) return true; T.aviso('Clique no texto que quer editar e use a barra.', 3500); return false; }
  const aposAtual = () => (S.ed ? S.ed.i : S.doc.blocos.length - 1);

  function atualizaBarra() {
    if (!S || !S.doc) return;
    const sel = $('#rb-estilo'); if (!sel) return;
    const cfg = S.doc.cfg, opcoes = [['', '— tipo do bloco —'], ['p', 'Parágrafo'], ['n1', 'Seção'], ['n2', 'Subseção'], ['n3', 'Subsubseção']];
    Object.values(cfg.thm).filter(d => !d.estrela && (!d.padrao || !Object.values(cfg.thm).some(x => !x.padrao))).forEach(d => opcoes.push(['e:' + d.nome, d.titulo]));
    opcoes.push(['proof', 'Demonstração']);
    const html = opcoes.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join('');
    if (sel.dataset.opcoes !== html) { sel.innerHTML = html; sel.dataset.opcoes = html; }          // só refaz a lista quando os tipos do documento mudam
    const b = S.ed && S.ed.b; let v = '';
    if (b) v = b.kind === 'paragrafo' ? 'p' : b.kind === 'secao' ? 'n' + b.nivel : b.kind === 'enunciado' ? 'e:' + b.env : b.kind === 'prova' ? 'proof' : '';
    sel.value = [...sel.options].some(o => o.value === v) ? v : ''; sel.disabled = !editando() || !v;
    barra.querySelectorAll('[data-cmd]').forEach(x => { x.disabled = !editando(); let on = false; try { on = editando() && document.queryCommandState(x.dataset.cmd); } catch (e) { /* ignora */ } x.classList.toggle('on', !!on); });
    $('#rb-formula').disabled = !editando() || S.ed.b.kind === 'equacao';
    $('#rb-ref').disabled = !editando() || S.ed.b.kind === 'equacao'; $('#rb-cit').disabled = $('#rb-ref').disabled;
    $('#rb-destaque').disabled = !editando() || S.ed.b.kind === 'equacao';
  }
  document.addEventListener('selectionchange', () => { if (S.ed && S.ed.rich) atualizaBarra(); });

  barra.addEventListener('click', ev => {
    const b = ev.target.closest('.rb-b'); if (!b || b.disabled) return;
    if (b.dataset.cmd) { if (!exigeTexto()) return; document.execCommand(b.dataset.cmd); sujar(); atualizaBarra(); return; }
    ({ 'rb-formula': () => { if (exigeTexto()) Rico.inserirMath(S.ed.rich.raiz, S.ctx, '', sujar); },
       'rb-equacao': novaEquacao, 'rb-ref': () => popRef(b), 'rb-cit': () => popCitacao(b),
       'rb-figura': () => $('#rb-arquivo').click(), 'rb-tabela': () => modeloPorNome('Tabela'), 'rb-destaque': () => { const r = b.getBoundingClientRect(); Rico.abrePaletaDestaque(r.left, r.bottom + 2, S.ctx, sujar, () => T.garantePacotes(['xcolor'])); },
       'rb-estilo-enun': () => { const eb = S.ed && S.ed.b; window.TexEstiloEnunciados.abre(eb && eb.kind === 'enunciado' ? eb.env : null); },
       'rb-simbolos': () => popSimbolos(b), 'rb-pdf': () => { if (T.hooks.mostrarNoPdf) T.hooks.mostrarNoPdf(); }, 'rb-campo': () => T.abrirAdicionar(aposAtual(), b), 'rb-doc': abrirDocumento })[b.id]?.();          /* 🛠 Ferramentas e outros têm o próprio ouvinte */
  });
  $('#rb-arquivo').addEventListener('change', ev => { const f = [...ev.target.files]; ev.target.value = ''; if (f.length) T.soltarImagens(f, aposAtual()); });

  function novaEquacao() {
    const apos = aposAtual(); T.fechaTudo(true);
    T.hooks.inserirVisual(apos, `\\begin{equation}\\label{${T.rotuloNovo('eq')}}\n  x\n\\end{equation}`);
  }
  function modeloPorNome(nome) {
    const m = T.modelosAdicionar().find(x => x.nome === nome); if (!m) return;
    T.hooks.inserirVisual(aposAtual(), T.preencher(m.tpl()).texto);
  }

  /** muda o tipo do bloco em edição (parágrafo ↔ seção ↔ enunciado ↔ demonstração) sem mostrar código */
  $('#rb-estilo').addEventListener('change', ev => {
    const v = ev.target.value; if (!v || !editando() || !S.ed.b) return;
    const i = S.ed.i, src = Rico.trocaTipo(S.ed.obtemTexto(), v, S.doc.cfg);
    if (src === null) { T.aviso('Este bloco não pode mudar de tipo.', 3500); return; }
    T.fechaTudo(false); T.aplicaEdicao(i, src, false);
    const el = T.elBloco(i); if (el) T.hooks.editarVisual(el, i);
  });

  /* ---- popovers da barra */
  let pop = null, selSalva = null;
  function fechaPop() { if (pop) { pop.remove(); pop = null; } document.removeEventListener('mousedown', foraPop, true); document.removeEventListener('keydown', teclaPop, true); }
  const foraPop = ev => { if (pop && !pop.contains(ev.target) && !ev.target.closest('#ribbon')) fechaPop(); };
  const teclaPop = ev => { if (ev.key === 'Escape') { ev.preventDefault(); fechaPop(); } };
  function abrePop(ancora, html) {
    fechaPop();
    const s = getSelection(); selSalva = s.rangeCount ? s.getRangeAt(0).cloneRange() : null;
    pop = document.createElement('div'); pop.className = 'rb-pop'; pop.innerHTML = html; document.body.appendChild(pop);
    pop.addEventListener('mousedown', ev => { if (!ev.target.closest('input, select, textarea')) ev.preventDefault(); });          // campos de digitação e listas precisam receber o clique
    const r = ancora.getBoundingClientRect();
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - pop.offsetWidth - 8)) + 'px'; pop.style.top = (r.bottom + 6) + 'px';
    setTimeout(() => { document.addEventListener('mousedown', foraPop, true); document.addEventListener('keydown', teclaPop, true); }, 0);
    return pop;
  }
  function insereFicha(tipo, src) {
    fechaPop(); if (!editando()) return;
    S.ed.rich.raiz.focus({ preventScroll: true }); Rico.inserirFicha(S.ed.rich.raiz, tipo, src, S.ctx, selSalva); sujar();
  }
  function popRef(ancora) {
    if (!exigeTexto()) return;
    const L = Object.entries(S.doc.labels || {}).filter(([, v]) => v.texto);
    const p = abrePop(ancora, `<input class="campo" placeholder="Buscar (ex.: teorema, 2.1, equação)…" autocomplete="off"><div class="rb-lista"></div>`);
    const lista = p.querySelector('.rb-lista'), busca = p.querySelector('input');
    const desenha = () => {
      const q = busca.value.trim().toLowerCase();
      const its = L.filter(([k, v]) => !q || (k + ' ' + (v.nome || '') + ' ' + v.texto).toLowerCase().includes(q));
      const pt = S.doc.cfg.idioma === 'pt', nomePt = { Section: 'Seção', Equation: 'Equação', Figure: 'Figura', Table: 'Tabela' };
      lista.innerHTML = its.map(([k, v]) => `<button class="rb-item" data-k="${esc(k)}" data-t="${v.tipo}"><b>${esc(((pt && nomePt[v.nome]) || v.nome || (v.tipo === 'eq' ? 'Equação' : 'Item')) + ' ' + v.texto)}</b><small>${esc(k)}</small></button>`).join('') || '<div class="muted small" style="padding:6px">Nenhum item com rótulo (\\label) neste documento ainda.</div>';
    };
    desenha(); busca.addEventListener('input', desenha);
    lista.addEventListener('click', ev => { const it = ev.target.closest('.rb-item'); if (it) insereFicha('ref', (it.dataset.t === 'eq' ? '\\eqref{' : '\\ref{') + it.dataset.k + '}'); });
  }
  function popCitacao(ancora) {
    if (!exigeTexto()) return;
    const chaves = Object.entries(S.doc.bib || {});
    const p = abrePop(ancora, chaves.length ? '<div class="rb-lista"></div>' : '<div class="muted small" style="padding:6px;max-width:320px">Este documento não tem bibliografia (thebibliography). Adicione um campo “Referências” para poder citar.</div>');
    const lista = p.querySelector('.rb-lista'); if (!lista) return;
    lista.innerHTML = chaves.map(([k, n]) => { const bl = S.doc.blocos.find(x => x.kind === 'bibliografia'); const m = bl && new RegExp('\\\\bibitem(?:\\[[^\\]]*\\])?\\{' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\}([^\\\\]*)').exec(bl.src); return `<button class="rb-item" data-k="${esc(k)}"><b>[${n}]</b><span>${esc(m ? m[1].replace(/\s+/g, ' ').trim().slice(0, 70) : k)}</span><small>${esc(k)}</small></button>`; }).join('');
    lista.addEventListener('click', ev => { const it = ev.target.closest('.rb-item'); if (it) insereFicha('cite', '\\cite{' + it.dataset.k + '}'); });
  }
  function popSimbolos(ancora) {
    const cats = window.TexSimbolos || []; let atual = 0;
    const p = abrePop(ancora, `<input class="campo" placeholder="Buscar símbolo (ex.: subset, arrow, alpha)…" autocomplete="off"><div class="rb-cats">${cats.map((c, k) => `<button type="button" class="rb-cat${k === 0 ? ' on' : ''}" data-k="${k}" tabindex="-1">${esc(c.n)}</button>`).join('')}</div><div class="rb-lista rb-simbs"></div>`);
    const lista = p.querySelector('.rb-lista'), busca = p.querySelector('input'), catsEl = p.querySelector('.rb-cats');
    const desenha = () => {
      const q = busca.value.trim().toLowerCase().replace(/^\\/, ''); let its = [];
      if (q) cats.forEach(c => c.s.forEach(l => { if (l.toLowerCase().includes(q)) its.push(l); })); else its = cats[atual].s;
      catsEl.classList.toggle('off', !!q);
      lista.innerHTML = its.slice(0, 240).map(l => `<button class="simb${(l.length > 22) ? ' larga' : ''}" data-l="${esc(l)}" title="${esc(l)}" tabindex="-1">${T.htmlSimbolo(l)}</button>`).join('') || '<div class="muted small" style="padding:6px">Nada encontrado.</div>';
      lista.scrollTop = 0;
    };
    desenha(); busca.addEventListener('input', desenha);
    catsEl.addEventListener('click', ev => {
      const c = ev.target.closest('.rb-cat'); if (!c) return;
      atual = +c.dataset.k; busca.value = ''; catsEl.querySelectorAll('.rb-cat').forEach(x => x.classList.toggle('on', x === c)); desenha();
    });
    lista.addEventListener('click', ev => {
      const b = ev.target.closest('.simb'); if (!b) return;
      if (selSalva && editando() && !document.activeElement.closest('.rico, math-field')) { S.ed.rich.raiz.focus({ preventScroll: true }); const s = getSelection(); s.removeAllRanges(); s.addRange(selSalva); }
      T.inserir(b.dataset.l);
    });
  }

  /* ---- comentário (% …) dentro do texto: clicar no ※ abre uma caixinha de texto (sem código) */
  Rico.aoComentario = function (chip, aoMudar) {
    const texto = (chip.dataset.src || '').replace(/\s+$/, '').split('\n').map(l => l.replace(/^[ \t]*%+[ \t]?/, '')).join(' ');
    const p = abrePop(chip, `<div class="muted small" style="margin-bottom:4px">Comentário — só você vê, não aparece no PDF</div><textarea class="campo" rows="3" style="width:320px;resize:vertical"></textarea><div class="linha" style="margin-top:6px;gap:6px;justify-content:flex-end"><button class="btn sm bad" data-a="rm">Remover</button><button class="btn sm primary" data-a="ok">Aplicar</button></div>`);
    const ta = p.querySelector('textarea'); ta.value = texto; setTimeout(() => { ta.focus(); ta.select(); }, 20);
    const aplica = () => {
      const t = ta.value.replace(/\s*\n\s*/g, ' ').trim(); fechaPop();
      if (!t) chip.remove(); else { chip.dataset.src = '% ' + t + '\n'; chip.title = 'Comentário (não aparece no PDF): ' + t + ' — clique para editar'; }
      if (aoMudar) aoMudar();
    };
    p.querySelector('[data-a=ok]').onclick = aplica;
    p.querySelector('[data-a=rm]').onclick = () => { ta.value = ''; aplica(); };
    ta.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); ev.stopPropagation(); aplica(); } });
  };

  /* ------------------------------------------------------------ configurações do documento (preâmbulo automático) */
  function abrirDocumento() {
    if (S.doc.fragmento) { T.aviso('Este arquivo é só um trecho (sem preâmbulo): não há o que configurar.', 4500); return; }
    T.fechaTudo(true);
    const m = PP.ler(S.doc.pre);
    const corpo = S.doc.blocos; const temMk = corpo.some(b => b.kind === 'bruto' && b.cmd === 'maketitle'), temToc = corpo.some(b => b.kind === 'bruto' && b.cmd === 'tableofcontents');
    const sel = (id, opts, v) => `<select class="campo" id="${id}">${opts.map(([val, t]) => `<option value="${esc(val)}"${String(val) === String(v) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
    const PAC = [['amsmath', 'Fórmulas (amsmath)'], ['amssymb', 'Símbolos (amssymb)'], ['graphicx', 'Imagens (graphicx)'], ['hyperref', 'Links (hyperref)'], ['xcolor', 'Cores (xcolor)'], ['tikz', 'Desenhos (tikz)'], ['booktabs', 'Tabelas (booktabs)'], ['enumitem', 'Listas (enumitem)']];
    const nomesT = m.teoremas.map(t => t.nome);
    const linhaT = t => `<tr data-nome="${esc(t.nome)}"><td>${esc(t.nome || '(novo)')}</td><td><input class="campo t-tit" value="${esc(t.titulo)}"></td><td>${sel('', [['plain', 'itálico (teorema)'], ['definition', 'normal (definição)'], ['remark', 'observação']], t.estilo).replace('<select class="campo" id="">', '<select class="campo t-est">')}</td>`
      + `<td>${sel('', [['', 'independente'], ['dentro:section', 'reinicia por seção']].concat(nomesT.filter(n => n !== t.nome).map(n => ['junto:' + n, 'junto com ' + n])), t.compartilha ? 'junto:' + t.compartilha : (t.dentro ? 'dentro:' + t.dentro : '')).replace('<select class="campo" id="">', '<select class="campo t-num">')}</td><td><button class="rb-b t-del" title="Remover este tipo">✕</button></td></tr>`;
    const dlg = document.createElement('div'); dlg.className = 'rb-dialogo';
    dlg.innerHTML = `<div class="caixa"><h3>⚙ Configurações do documento</h3><div class="muted small">As escolhas são escritas no preâmbulo do LaTeX automaticamente.</div>
      <h5>Documento</h5><div class="gr">
        <label>Tipo</label>${sel('dc-classe', [['article', 'Artigo'], ['report', 'Relatório'], ['book', 'Livro'], ['amsart', 'Artigo (AMS)']], m.classe)}
        <label>Tamanho da letra</label>${sel('dc-tam', [['', 'padrão (10 pt)'], ['11pt', '11 pt'], ['12pt', '12 pt']], m.tamanho)}
        <label>Papel</label>${sel('dc-papel', [['', 'padrão'], ['a4paper', 'A4'], ['letterpaper', 'Carta']], m.papel)}
        <label>Idioma</label>${sel('dc-idioma', [['', 'não definido'], ['brazil', 'Português (Brasil)'], ['portuguese', 'Português (Portugal)'], ['english', 'English'], ['spanish', 'Español'], ['french', 'Français'], ['german', 'Deutsch'], ['italian', 'Italiano']], m.idioma)}
        <label>Margens (cm)</label><input class="campo" id="dc-margem" type="number" min="0" max="8" step="0.5" value="${m.margem || ''}" placeholder="padrão">
        <label>Espaço entre linhas</label>${sel('dc-espaco', [['simples', 'simples'], ['1.5', '1,5'], ['duplo', 'duplo']], m.espaco)}
      </div><div class="linha" style="margin-top:6px"><label><input type="checkbox" id="dc-2col"${m.duasColunas ? ' checked' : ''}> Duas colunas</label><label><input type="checkbox" id="dc-eqsec"${m.eqSecao ? ' checked' : ''}> Equações numeradas por seção (2.1, 2.2…)</label></div>
      <h5>Título</h5><div class="gr"><label>Título</label><input class="campo" id="dc-titulo" value="${esc(m.titulo)}"><label>Autor</label><input class="campo" id="dc-autor" value="${esc(m.autor)}">
        <label>Data</label>${sel('dc-data', [['hoje', 'data de hoje'], ['nenhuma', 'sem data'], ['texto', 'escrever…']], m.data === 'hoje' || m.data === 'nenhuma' ? m.data : 'texto')}
        <label></label><input class="campo" id="dc-data-txt" value="${esc(m.data === 'hoje' || m.data === 'nenhuma' ? '' : m.data)}" placeholder="texto da data" style="display:${m.data === 'hoje' || m.data === 'nenhuma' ? 'none' : 'block'}"></div>
      <div class="linha" style="margin-top:6px"><label><input type="checkbox" id="dc-mk"${temMk ? ' checked' : ''}> Mostrar o título no começo</label><label><input type="checkbox" id="dc-toc"${temToc ? ' checked' : ''}> Sumário</label></div>
      <h5>Recursos (pacotes)</h5><div class="linha">${PAC.map(([p, t]) => `<label><input type="checkbox" class="dc-pac" data-p="${p}"${m.pacotes[p] ? ' checked' : ''}> ${t}</label>`).join('')}</div>
      <h5>Tipos de enunciado</h5><table><thead><tr><th>Nome</th><th>Título no texto</th><th>Estilo</th><th>Numeração</th><th></th></tr></thead><tbody id="dc-teo">${m.teoremas.map(linhaT).join('')}</tbody></table>
      <button class="rb-b" id="dc-novo-teo" style="margin-top:4px">＋ Novo tipo de enunciado</button>
      <div class="rodape"><button class="btn" id="dc-cancela">Cancelar</button><button class="btn primary" id="dc-aplica">Aplicar</button></div></div>`;
    document.body.appendChild(dlg);
    const fecha = () => dlg.remove();
    dlg.addEventListener('mousedown', ev => { if (ev.target === dlg) fecha(); });
    dlg.querySelector('#dc-cancela').onclick = fecha;
    dlg.querySelector('#dc-data').onchange = ev => { dlg.querySelector('#dc-data-txt').style.display = ev.target.value === 'texto' ? 'block' : 'none'; };
    dlg.querySelector('#dc-teo').addEventListener('click', ev => { const d = ev.target.closest('.t-del'); if (d) d.closest('tr').remove(); });
    dlg.querySelector('#dc-novo-teo').onclick = () => {
      const tb = dlg.querySelector('#dc-teo'); const tr = document.createElement('tbody'); tr.innerHTML = linhaT({ nome: '', titulo: '', estilo: 'plain', compartilha: '', dentro: '' });
      const linha = tr.firstElementChild; linha.dataset.nome = ''; tb.appendChild(linha); linha.querySelector('.t-tit').focus();
    };
    dlg.querySelector('#dc-aplica').onclick = () => {
      const v = id => dlg.querySelector('#' + id);
      const slug = t => t.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 14) || 'enunciado';
      const usados = new Set(); const teoremas = [];
      dlg.querySelectorAll('#dc-teo tr').forEach(tr => {
        const titulo = tr.querySelector('.t-tit').value.trim(); if (!titulo) return;
        let nome = tr.dataset.nome || slug(titulo); while (usados.has(nome)) nome += '2'; usados.add(nome);
        const num = tr.querySelector('.t-num').value; const orig = m.teoremas.find(x => x.nome === tr.dataset.nome);
        teoremas.push({ nome, titulo, estilo: tr.querySelector('.t-est').value, estrela: orig ? orig.estrela : false, compartilha: num.startsWith('junto:') ? num.slice(6) : '', dentro: num.startsWith('dentro:') ? num.slice(7) : '' });
      });
      const m2 = Object.assign({}, m, {
        classe: v('dc-classe').value, tamanho: v('dc-tam').value, papel: v('dc-papel').value, duasColunas: v('dc-2col').checked, idioma: v('dc-idioma').value,
        titulo: v('dc-titulo').value.trim(), autor: v('dc-autor').value.trim(), data: v('dc-data').value === 'texto' ? (v('dc-data-txt').value.trim() || 'hoje') : v('dc-data').value,
        margem: +v('dc-margem').value || null, espaco: v('dc-espaco').value, eqSecao: v('dc-eqsec').checked, teoremas,
        pacotes: [...dlg.querySelectorAll('.dc-pac')].reduce((o, c) => { o[c.dataset.p] = c.checked; return o; }, {})
      });
      const querMk = v('dc-mk').checked, querToc = v('dc-toc').checked;
      fecha();
      T.transacao(() => {
        S.doc.pre = PP.aplicar(S.doc.pre, m2);
        let t = T.textoCompleto(); const k = t.indexOf('\\begin{document}');
        if (k >= 0) {
          const ini = k + '\\begin{document}'.length; let head = t.slice(0, ini), body = t.slice(ini);
          const tem = c => new RegExp('^[ \\t]*\\\\' + c + '\\b', 'm').test(body), tira = c => { body = body.replace(new RegExp('^[ \\t]*\\\\' + c + '\\b[^\\n]*\\n?', 'm'), ''); };
          if (!querMk && tem('maketitle')) tira('maketitle'); if (!querToc && tem('tableofcontents')) tira('tableofcontents');
          if (querMk && !tem('maketitle')) body = '\n\\maketitle\n' + body;
          if (querToc && !tem('tableofcontents')) body = tem('maketitle') ? body.replace(/^([ \t]*\\maketitle[^\n]*\n)/m, '$1\n\\tableofcontents\n') : '\n\\tableofcontents\n' + body;
          t = head + body;
        }
        S.doc = P.parse(t); return true;
      });
      T.aviso('Configurações aplicadas ao documento.', 3500);
    };
  }

  /** teclado: Ctrl+M insere fórmula no texto, no modo visual */
  document.addEventListener('keydown', ev => {
    if (window.TexAtalhos && window.TexAtalhos.casa(ev, 'formula') && (T.opc.modo === 'visual' || T.opc.modo === 'hibrido') && editando() && !ev.target.closest('math-field')) { ev.preventDefault(); Rico.inserirMath(S.ed.rich.raiz, S.ctx, '', sujar); }
  });
  atualizaBarra();
})();
