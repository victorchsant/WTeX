/* WTeX — preenchimento automático ao escrever \cite{…}, \ref{…}, \eqref{…} (e afins, inclusive macros do projeto como \rcite) no código:
   guia TeX, editor de código do bloco e janelas de edição. Lista os rótulos (com o número) ou as obras (\bibitem e .bib) que combinam com o que foi digitado.
   ↑ ↓ escolhem · Enter ou Tab aceitam · Esc fecha. */
(function () {
  'use strict';
  const T = window.WTeX, S = T.S;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const sem = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const RE_CTX = /\\([A-Za-z]+)\*?\s*((?:\[[^\]\n]*\]\s*){0,2})\{([^{}\n]*)$/;
  let pop = null, estado = null, ver = 0;
  const alvo = t => t && t.matches && t.matches('#cod, .ed-src, .cw-ta');

  /* ---- o contexto antes do cursor: \comando{chave_parcial */
  function contexto(ta) {
    if (ta.selectionStart !== ta.selectionEnd) return null;
    const pos = ta.selectionStart, v = ta.value, ini = v.lastIndexOf('\n', pos - 1) + 1, antes = v.slice(ini, pos);
    const m = RE_CTX.exec(antes); if (!m || !T.chamadas) return null;
    const tipo = T.chamadas.tipoDoComando(m[1]); if (!tipo) return null;
    const grupo = m[3], k = grupo.lastIndexOf(','), bruto = grupo.slice(k + 1), espacos = bruto.length - bruto.trimStart().length;
    const iniTok = pos - (bruto.length - espacos);
    const usadas = new Set(grupo.slice(0, k < 0 ? 0 : k).split(',').map(x => x.trim()).filter(Boolean));
    return { tipo, cmd: m[1], token: bruto.trimStart(), iniTok, pos, usadas };
  }

  /* ---- candidatos */
  function candidatosRef(cmd) {
    const L = S.doc.labels || {}, ehEq = /^eqref$/.test(cmd);
    return Object.keys(L).map(k => {
      const l = L[k], num = l.texto || '', nome = l.nome || '';
      return { chave: k, desc: [nome, num].filter(Boolean).join(' '), pri: ehEq ? (l.tipo === 'eq' ? 0 : 1) : (l.tipo === 'eq' ? 1 : 0) };
    });
  }
  function candidatosCite() {
    const r = new Map();
    for (const b of S.doc.blocos) {
      if (b.kind !== 'bibliografia') continue;
      for (const m of b.src.matchAll(/\\bibitem\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}([\s\S]*?)(?=\\bibitem|\\end\{thebibliography\})/g)) r.set(m[1], { chave: m[1], desc: m[2].replace(/\\[A-Za-z]+\*?|[{}]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 90), pri: 0 });
    }
    return r;
  }
  async function candidatos(c) {
    if (c.tipo === 'ref') return candidatosRef(c.cmd);
    const r = candidatosCite();
    try {
      const e = T.dicas ? await T.dicas.entradasBib() : {};
      for (const k of Object.keys(e)) if (!r.has(k)) {
        const cp = e[k].campos || {}, aut = (cp.author || cp.editor || '').split(/\s+and\s+/)[0].split(',')[0].trim();
        r.set(k, { chave: k, desc: [T.dicas.limpa(aut), cp.year && T.dicas.limpa(cp.year), T.dicas.limpa(cp.title || '').slice(0, 70)].filter(Boolean).join(' · '), pri: 1 });
      }
    } catch (e) { /* sem .bib */ }
    return [...r.values()];
  }
  function filtra(lista, c) {
    const q = sem(c.token);
    return lista.filter(x => !c.usadas.has(x.chave) && (!q || sem(x.chave).includes(q) || sem(x.desc).includes(q)))
      .map(x => ({ ...x, ordem: (sem(x.chave).startsWith(q) ? 0 : sem(x.chave).includes(q) ? 1 : 2) * 10 + x.pri }))
      .sort((a, b) => a.ordem - b.ordem || a.chave.localeCompare(b.chave)).slice(0, 9);
  }

  /* ---- posição do cursor num textarea (espelho com a mesma fonte, dentro da mesma caixa: acompanha o zoom da folha) */
  function posCursor(ta) {
    if (ta._retangulo) return ta._retangulo(ta.selectionStart);          // CodeMirror
    const pai = ta.parentElement, cs = getComputedStyle(ta), esp = document.createElement('div');
    ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'tabSize', 'textTransform', 'textIndent', 'whiteSpace', 'wordWrap', 'overflowWrap', 'wordBreak', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth', 'boxSizing']
      .forEach(p => { esp.style[p] = cs[p]; });
    Object.assign(esp.style, { position: 'absolute', visibility: 'hidden', left: (ta.offsetLeft + ta.clientLeft) + 'px', top: (ta.offsetTop + ta.clientTop) + 'px', width: ta.clientWidth + 'px', boxSizing: 'border-box', borderWidth: '0', height: 'auto', overflow: 'hidden', pointerEvents: 'none' });          // largura útil do campo (sem a barra de rolagem): a quebra de linha bate com a do campo
    esp.textContent = ta.value.slice(0, ta.selectionStart);
    const marca = document.createElement('span'); marca.textContent = '​'; esp.appendChild(marca);
    pai.appendChild(esp);
    const sr = marca.getBoundingClientRect(), mr = esp.getBoundingClientRect(), tr = ta.getBoundingClientRect(), z = ta.offsetWidth ? tr.width / ta.offsetWidth : 1;
    void mr; const r = { x: sr.left - ta.scrollLeft * z, y: sr.top - ta.scrollTop * z, h: sr.height || 18 };          // o espelho está exatamente sobre o conteúdo do campo
    esp.remove();
    return r;
  }

  /* ---- janela */
  function fecha() { ver++; estado = null; if (pop) { pop.remove(); pop = null; } }
  function desenha() {
    if (!estado) return;
    pop.innerHTML = estado.lista.map((x, k) => `<button type="button" class="ac-i${k === estado.sel ? ' sel' : ''}" data-k="${k}"><b>${esc(x.chave)}</b><span class="ac-d">${esc(x.desc)}</span></button>`).join('');
    const s = pop.querySelector('.sel'); if (s) s.scrollIntoView({ block: 'nearest' });
  }
  async function atualiza(ta) {
    const minha = ++ver, c = contexto(ta);
    if (!c || !S.doc) { fecha(); return; }
    const lista = filtra(await candidatos(c), c);
    if (minha !== ver || !(ta._cmFoco || document.activeElement === ta)) return;
    if (!lista.length || (lista.length === 1 && lista[0].chave === c.token)) { fecha(); return; }
    const antes = estado && estado.sel < lista.length ? estado.sel : 0;
    estado = { ta, c, lista, sel: antes };
    if (!pop) {
      pop = document.createElement('div'); pop.className = 'ctxmenu ac-pop'; document.body.appendChild(pop);
      pop.addEventListener('mousedown', ev => ev.preventDefault());          // não tira o foco do campo
      pop.addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (b && estado) { estado.sel = +b.dataset.k; aceita(); } });
    }
    desenha();
    const p = posCursor(ta);
    pop.style.left = Math.max(8, Math.min(p.x, innerWidth - pop.offsetWidth - 8)) + 'px';
    pop.style.top = (p.y + p.h + 2 + pop.offsetHeight > innerHeight - 8 ? Math.max(8, p.y - pop.offsetHeight - 2) : p.y + p.h + 2) + 'px';
  }
  function aceita() {
    if (!estado) return;
    const { ta, c, lista, sel } = estado, x = lista[sel]; fecha();
    const v = ta.value, depois = v.slice(c.pos), fechada = /^[^{}\n]*\}/.test(depois);          // já tem o } depois do cursor?
    const texto = x.chave + (fechada ? '' : '}');
    ta.focus(); ta.setSelectionRange(c.iniTok, c.pos);
    let ok = false; try { ok = !ta._cm && document.execCommand('insertText', false, texto); } catch (e) { /* cai para setRangeText */ }
    if (!ok) { ta.setRangeText(texto, c.iniTok, c.pos, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
  }

  document.addEventListener('input', ev => { if (alvo(ev.target) && ev.inputType !== 'historyUndo' && ev.inputType !== 'historyRedo') atualiza(ev.target); }, true);
  document.addEventListener('keydown', ev => {
    if (!estado || ev.target !== estado.ta) return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); ev.stopPropagation(); estado.sel = (estado.sel + (ev.key === 'ArrowDown' ? 1 : -1) + estado.lista.length) % estado.lista.length; desenha(); }
    else if ((ev.key === 'Enter' || ev.key === 'Tab') && !ev.ctrlKey && !ev.shiftKey && !ev.altKey && !ev.metaKey) { ev.preventDefault(); ev.stopPropagation(); aceita(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(); }
  }, true);
  document.addEventListener('focusout', ev => { if (alvo(ev.target)) fecha(); }, true);
  document.addEventListener('click', ev => { if (estado && !(pop && pop.contains(ev.target))) fecha(); }, true);
  document.addEventListener('scroll', ev => { if (estado && alvo(ev.target)) fecha(); }, true);
})();
