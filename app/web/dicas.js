/* WTeX — caixinha ao passar o mouse sobre uma citação (\cite…) ou uma referência (\ref, \eqref…): mostra a obra citada (da thebibliography ou do .bib)
   ou o que foi referenciado (equação, teorema, seção, figura…). Funciona no texto pronto, nas fichas do campo em edição e no código (guia TeX). */
(function () {
  'use strict';
  const T = window.WTeX, S = T.S, R = window.TexRender, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const escRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const caixa = document.createElement('div'); caixa.className = 'dica-ref'; caixa.hidden = true; document.body.appendChild(caixa);
  const CMD = /\\(ref|eqref|autoref|cref|Cref|pageref|nameref|vref|cite[A-Za-z]*|parencite|textcite|nocite)\s*(?:\[[^\]\n]*\]\s*){0,2}\{([^}\n]*)\}/g;
  let timer = 0, atual = null, versao = 0, bibCache = { k: '', v: null, t: 0 };

  /* ---- o que foi referenciado ---- */
  const ctxBloco = i => Object.assign({}, S.ctx, { fn: S.fnBase[i] || 0 });
  function indiceRotulo(chave) {
    const re = new RegExp('\\\\label\\s*\\{' + escRe(chave) + '\\}');
    for (let i = 0; i < S.doc.blocos.length; i++) { const s = S.doc.blocos[i].src; if (s.includes('\\label') && re.test(s)) return i; }
    return -1;
  }
  /** só o que o rótulo marca: a equação (equation, align…) onde o \label está, ou o \item da lista; null = o bloco inteiro (enunciado, seção, figura…) */
  function trechoDoRotulo(b, i, chave) {
    const m = new RegExp('\\\\label\\s*\\{' + escRe(chave) + '\\}').exec(b.src); if (!m) return null;
    const pos = m.index, ctx = ctxBloco(i);
    const eq = (b.eqs || []).find(a => pos >= a.s && pos < a.e);
    if (eq) {
      let tb; try { tb = T.P.parseTrecho(b.src.slice(eq.s, eq.e), S.doc.cfg)[0]; } catch (e) { return null; }
      if (!tb) return null;
      tb.eqs = T.P.ambientesDeEquacao(tb.src);
      if (tb.eqs.length === 1) tb.eqs[0].linhas.forEach((l, q) => { const o = eq.linhas[q]; if (o && o.numTxt) l.numTxt = o.numTxt; });
      try { return R.renderBloco(tb, ctx); } catch (e) { return null; }
    }
    if (b.kind === 'lista') {          // \label no meio de um item: mostra só esse item
      const itens = [...b.src.matchAll(/\\item\b/g)].map(x => x.index); let ini = -1, fim = b.src.length;
      for (let k = 0; k < itens.length; k++) if (itens[k] < pos) ini = itens[k]; else { fim = itens[k]; break; }
      if (ini < 0) return null;
      const txt = b.src.slice(ini, fim).replace(/^\\item\s*(\[[^\]]*\])?\s*/, '').replace(/\\end\{(itemize|enumerate|description)\}\s*$/, '').trim();
      try { return `<p>${R.rt(txt, 0, txt.length, { ctx, semPos: true, eqs: [] })}</p>`; } catch (e) { return null; }
    }
    return null;
  }
  function htmlRef(chave) {
    const l = S.doc.labels && S.doc.labels[chave], i = indiceRotulo(chave);
    if (i < 0 && !l) return `<div class="dr-t">Rótulo “${esc(chave)}” não encontrado</div>`;
    const titulo = l ? `${l.nome ? esc(l.nome) + ' ' : ''}${esc(l.texto || '')}` : '';
    let corpo = ''; if (i >= 0) { const b = S.doc.blocos[i]; try { corpo = trechoDoRotulo(b, i, chave) || R.renderBloco(b, ctxBloco(i)); } catch (e) { corpo = esc(b.src.slice(0, 300)); } }
    return `<div class="dr-t">${titulo || esc(chave)} <span class="dr-k">${esc(chave)}</span></div>${corpo ? `<div class="dr-c"><div class="papel dica-papel">${corpo}</div></div>` : ''}`;
  }

  /* ---- a obra citada ---- */
  function bibitem(chave) {
    const re = new RegExp('\\\\bibitem\\s*(?:\\[[^\\]]*\\])?\\s*\\{' + escRe(chave) + '\\}([\\s\\S]*?)(?=\\\\bibitem|\\\\end\\{thebibliography\\})');
    for (const b of S.doc.blocos) { if (b.kind !== 'bibliografia') continue; const m = re.exec(b.src); if (m) { const t = m[1].trim(); try { return R.rt(t, 0, t.length, { ctx: Object.assign({}, S.ctx), semPos: true, eqs: [] }); } catch (e) { return esc(t); } } }
    return null;
  }
  const limpa = s => String(s || '').replace(/\\[`'^"~=.]\{?([A-Za-z])\}?/g, '$1').replace(/\\&/g, '&').replace(/[{}\\]/g, '').replace(/\s+/g, ' ').trim();
  function formataBib(e) {
    const c = e.campos, autores = (c.author || c.editor || '').split(/\s+and\s+/).map(limpa).filter(Boolean).join('; ');
    const fonte = limpa(c.journal || c.booktitle || c.publisher || c.school || c.institution || c.howpublished || '');
    const det = [c.volume && 'v. ' + limpa(c.volume), c.number && 'n. ' + limpa(c.number), c.pages && 'p. ' + limpa(c.pages)].filter(Boolean).join(', ');
    return `${autores ? `<b>${esc(autores)}</b> ` : ''}${c.year ? `(${esc(limpa(c.year))}). ` : ''}${esc(limpa(c.title))}.${fonte ? ` <i>${esc(fonte)}</i>` : ''}${det ? ', ' + esc(det) : ''}${fonte || det ? '.' : ''}`;
  }
  async function entradasBib() {
    const t = T.textoCompleto(), nomes = [];
    for (const m of t.matchAll(/\\bibliography\s*\{([^}]*)\}|\\addbibresource\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)) (m[1] || m[2]).split(',').forEach(x => nomes.push(x.trim()));
    if (!nomes.length || !S.caminho) return {};
    const k = S.caminho + '|' + nomes.join(',');
    if (bibCache.k === k && Date.now() - bibCache.t < 20000) return bibCache.v;
    try { const r = await (await fetch('/api/bib?caminho=' + encodeURIComponent(S.caminho) + '&nomes=' + encodeURIComponent(nomes.join(',')))).json(); bibCache = { k, v: r.entradas || {}, t: Date.now() }; return bibCache.v; } catch (e) { return {}; }
  }
  async function htmlCit(chave) {
    const emb = bibitem(chave); if (emb) return `<div class="dr-c dr-cit">${emb} <span class="dr-k">${esc(chave)}</span></div>`;
    const e = (await entradasBib())[chave];
    if (e) return `<div class="dr-c dr-cit">${formataBib(e)} <span class="dr-k">${esc(chave)}</span></div>`;
    return `<div class="dr-t">Referência “${esc(chave)}” não encontrada</div><div class="dr-c">Não há \\bibitem nem entrada no .bib com essa chave.</div>`;
  }

  /* ---- mostrar / esconder ---- */
  function esconde() { clearTimeout(timer); atual = null; versao++; caixa.hidden = true; }
  async function mostra(tipo, chaves, ancora) {
    const minha = ++versao; if (!S.doc || !chaves.length) return;
    const lista = chaves.slice(0, 4), partes = [];
    caixa.innerHTML = '<div class="dr-c">…</div>'; caixa.hidden = false; posiciona(ancora);
    for (const k of lista) partes.push(tipo === 'cite' ? await htmlCit(k) : htmlRef(k));
    if (minha !== versao) return;
    caixa.innerHTML = partes.join('<hr>') + (chaves.length > lista.length ? `<div class="dr-k">+${chaves.length - lista.length}…</div>` : '');
    posiciona(ancora);
  }
  function posiciona(a) {
    const w = caixa.offsetWidth, h = caixa.offsetHeight;
    let x = Math.max(8, Math.min(a.left, innerWidth - w - 8)), y = a.bottom + 8; if (y + h > innerHeight - 8) y = Math.max(8, a.top - h - 8);
    caixa.style.left = x + 'px'; caixa.style.top = y + 'px';
  }
  const dono = el => el && el.closest && el.closest('.cit, .ref');
  document.addEventListener('mouseover', ev => {
    const el = dono(ev.target); if (!el || !el.dataset.k || el === atual) return;
    atual = el; clearTimeout(timer);
    timer = setTimeout(() => { const r = el.getBoundingClientRect(); mostra(el.classList.contains('cit') ? 'cite' : 'ref', el.dataset.k.split(',').map(x => x.trim()).filter(Boolean), r); }, 280);
  });
  document.addEventListener('mouseout', ev => { const el = dono(ev.target); if (el && el === atual && !(ev.relatedTarget && el.contains(ev.relatedTarget))) esconde(); });
  ['scroll', 'mousedown', 'keydown', 'wheel'].forEach(e => document.addEventListener(e, () => { if (!caixa.hidden || atual) esconde(); }, true));

  /* ---- no código (guia TeX): a camada colorida atrás do campo diz onde está o mouse ---- */
  const ta = $('#cod'); let tCod = 0, ultimo = '';
  function sobCodigo(ev) {
    if (ta._indiceNoPonto) { if (!S.doc) return; const k = ta._indiceNoPonto(ev.clientX, ev.clientY); if (k < 0) { esconde(); return; } mostraNoIndice(k, ev); return; }          // CodeMirror
    const sx = $('#cod-sx'); if (!sx || !sx.firstChild || !S.doc) return;
    const ant = [sx.style.pointerEvents, sx.style.zIndex]; sx.style.pointerEvents = 'auto'; sx.style.zIndex = '5';
    let r = null; try { r = document.caretRangeFromPoint(ev.clientX, ev.clientY); } catch (e) { /* ignora */ } finally { sx.style.pointerEvents = ant[0]; sx.style.zIndex = ant[1]; }
    if (!r || !sx.contains(r.startContainer)) { esconde(); return; }
    const pre = document.createRange(); pre.selectNodeContents(sx); pre.setEnd(r.startContainer, r.startOffset);
    mostraNoIndice(pre.toString().length, ev);
  }
  function mostraNoIndice(idx, ev) {
    const t = ta.value; CMD.lastIndex = Math.max(0, t.lastIndexOf('\n', idx - 1) - 200);
    let m, achou = null; while ((m = CMD.exec(t))) { if (m.index > idx) break; if (idx >= m.index && idx <= m.index + m[0].length) { achou = m; break; } }
    if (!achou) { if (ultimo) { ultimo = ''; esconde(); } return; }
    const abre = achou.index + achou[0].lastIndexOf('{') + 1, partes = []; let off = abre;
    achou[2].split(',').forEach(p => { partes.push([p.trim(), off, off + p.length]); off += p.length + 1; });
    const sob = partes.find(([, a, b]) => idx >= a && idx <= b), chaves = (sob ? [sob[0]] : partes.map(p => p[0])).filter(Boolean);
    const tipo = /^(cite|parencite|textcite|nocite)/.test(achou[1]) ? 'cite' : 'ref', id = tipo + ':' + chaves.join(',');
    if (id === ultimo && !caixa.hidden) return; ultimo = id;
    mostra(tipo, chaves, { left: ev.clientX, top: ev.clientY - 6, bottom: ev.clientY + 14 });
  }
  ta.addEventListener('mousemove', ev => { clearTimeout(tCod); tCod = setTimeout(() => sobCodigo(ev), 380); });
  ta.addEventListener('mouseleave', () => { clearTimeout(tCod); ultimo = ''; esconde(); });
  T.dicas = { entradasBib, formataBib, limpa };          // o autocompletar (autocompletar.js) lista as obras do .bib com o mesmo formato
})();
