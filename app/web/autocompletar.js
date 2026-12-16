/* WTeX — preenchimento automático no código (guia TeX, editor de código do bloco e janelas de edição):
   · \cite{…}, \ref{…}, \eqref{…} (e afins, inclusive macros do projeto como \rcite): lista os rótulos (com o número) ou as obras (\bibitem e .bib);
   · \comando: a partir da 1ª letra após a barra, lista comandos do LaTeX (e os \newcommand do próprio documento) e insere já com as chaves, com o cursor dentro;
   · \begin{ambiente} / \end{…}: lista os ambientes (e os de \newtheorem / \newenvironment) e, no \begin, já fecha com o \end.
   ↑ ↓ escolhem · Tab aceita (Enter também, depois de escolher com as setas; no \comando, Enter sem escolher só pula a linha) · Esc fecha. */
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
    const m = RE_CTX.exec(antes), tipo = m && T.chamadas ? T.chamadas.tipoDoComando(m[1]) : null;
    if (!tipo) return contextoCodigo(ta, antes, pos);
    const grupo = m[3], k = grupo.lastIndexOf(','), bruto = grupo.slice(k + 1), espacos = bruto.length - bruto.trimStart().length;
    const iniTok = pos - (bruto.length - espacos);
    const usadas = new Set(grupo.slice(0, k < 0 ? 0 : k).split(',').map(x => x.trim()).filter(Boolean));
    return { tipo, cmd: m[1], token: bruto.trimStart(), iniTok, pos, usadas };
  }

  /* \comando (a partir da 1ª letra) e \begin{amb / \end{amb */
  function contextoCodigo(ta, antes, pos) {
    if (!window.TexCmds || /(^|[^\\])%/.test(antes)) return null;
    const e = /\\(begin|end)\{([A-Za-z*]*)$/.exec(antes);
    if (e) return { tipo: 'env', cmd: e[1], token: e[2], iniTok: pos - e[2].length, pos, usadas: new Set(), ta };
    const c = /\\([A-Za-z]+)$/.exec(antes);
    if (c && antes[c.index - 1] !== '\\') return { tipo: 'cmd', token: c[1], iniTok: pos - c[1].length - 1, pos, usadas: new Set(), ta };
    return null;
  }
  const ehCodigo = c => c && (c.tipo === 'cmd' || c.tipo === 'env');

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
  function candidatosCodigo(c) {
    const v = c.ta.value, meus = new Map();
    if (c.tipo === 'cmd') {
      for (const m of v.matchAll(/\\(?:re)?newcommand\*?\s*\{?\\([A-Za-z]+)\}?|\\(?:def|let)\\([A-Za-z]+)|\\DeclareMathOperator\*?\s*\{\\([A-Za-z]+)\}/g)) { const n = m[1] || m[2] || m[3]; meus.set(n, { nome: n, chave: '\\' + n, ins: '\\' + n, desc: 'definido neste documento', pri: -1 }); }
      const r = window.TexCmds.comandos.filter(x => !meus.has(x[0])).map(x => ({ nome: x[0], chave: '\\' + x[0], ins: x[1], desc: x[2], pri: 0 }));
      return [...meus.values(), ...r];
    }
    for (const m of v.matchAll(/\\newtheorem\*?\s*\{([^}]+)\}|\\(?:re)?newenvironment\s*\{([^}]+)\}/g)) { const n = (m[1] || m[2]).trim(); meus.set(n, { nome: n, chave: n, desc: m[1] ? 'enunciado deste documento' : 'ambiente deste documento', corpo: '‸', pri: -1 }); }
    return [...meus.values(), ...window.TexCmds.ambientes.filter(x => !meus.has(x[0])).map(x => ({ nome: x[0], chave: x[0], desc: x[1], corpo: x[2] || '', pri: 0 }))];
  }
  function filtraCodigo(lista, c) {
    const q = sem(c.token);
    return lista.filter(x => { const n = sem(x.nome); return n.startsWith(q) || (q.length >= 3 && n.includes(q)); })
      .map(x => ({ ...x, ordem: sem(x.nome) === q ? -1 : sem(x.nome).startsWith(q) ? 0 : 1 }))
      .sort((a, b) => a.ordem - b.ordem || a.pri - b.pri || a.nome.length - b.nome.length || a.nome.localeCompare(b.nome)).slice(0, 9);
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
  async function atualiza(ta, tipoEvento) {
    const minha = ++ver, c = contexto(ta);
    if (!c || !S.doc || (ehCodigo(c) && /^delete/.test(tipoEvento || ''))) { fecha(); return; }
    const lista = ehCodigo(c) ? filtraCodigo(candidatosCodigo(c), c) : filtra(await candidatos(c), c);
    if (minha !== ver || !(ta._cmFoco || document.activeElement === ta)) return;
    if (!lista.length || (lista.length === 1 && (ehCodigo(c) ? (lista[0].nome === c.token && (c.tipo === 'env' || lista[0].ins === lista[0].chave)) : lista[0].chave === c.token))) { fecha(); return; }
    const antes = estado && estado.sel < lista.length ? estado.sel : 0;
    estado = { ta, c, lista, sel: antes, nav: !!(estado && estado.nav && estado.c && estado.c.tipo === c.tipo) };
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
  function insereCodigo(ta, c, x) {
    const v = ta.value, depois = v.slice(c.pos), iniLinha = v.lastIndexOf('\n', c.iniTok - 1) + 1, lead = /^[ \t]*/.exec(v.slice(iniLinha))[0];
    let texto;
    if (c.tipo === 'cmd') texto = x.ins;
    else if (c.cmd === 'end' || /^[A-Za-z*]*\}/.test(depois)) texto = x.chave + (/^[A-Za-z*]*\}/.test(depois) ? '' : '}');
    else {          // \begin{amb: já abre o corpo e fecha com o \end
      const rec = x.nome === 'document' ? '' : '\t', corpo = (x.corpo || '').split('\n').map(l => lead + rec + l).join('\n');
      texto = x.chave + '}\n' + (x.corpo ? corpo : lead + rec + '‸') + '\n' + lead + '\\end{' + x.chave + '}';
    }
    const marca = texto.indexOf('‸'); texto = texto.replace('‸', '');
    ta.focus(); ta.setSelectionRange(c.iniTok, c.pos);
    let ok = false; try { ok = !ta._cm && document.execCommand('insertText', false, texto); } catch (e) { /* cai para setRangeText */ }
    if (!ok) { ta.setRangeText(texto, c.iniTok, c.pos, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
    if (marca >= 0) { const p = c.iniTok + marca; ta.setSelectionRange(p, p); }
  }
  function aceita() {
    if (!estado) return;
    const { ta, c, lista, sel } = estado, x = lista[sel]; fecha();
    if (ehCodigo(c)) { insereCodigo(ta, c, x); return; }
    const v = ta.value, depois = v.slice(c.pos), fechada = /^[^{}\n]*\}/.test(depois);          // já tem o } depois do cursor?
    const texto = x.chave + (fechada ? '' : '}');
    ta.focus(); ta.setSelectionRange(c.iniTok, c.pos);
    let ok = false; try { ok = !ta._cm && document.execCommand('insertText', false, texto); } catch (e) { /* cai para setRangeText */ }
    if (!ok) { ta.setRangeText(texto, c.iniTok, c.pos, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
  }

  document.addEventListener('input', ev => { if (alvo(ev.target) && ev.inputType !== 'historyUndo' && ev.inputType !== 'historyRedo') atualiza(ev.target, ev.inputType); }, true);
  document.addEventListener('keydown', ev => {
    if (!estado || ev.target !== estado.ta) return;
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { estado.nav = true; ev.preventDefault(); ev.stopPropagation(); estado.sel = (estado.sel + (ev.key === 'ArrowDown' ? 1 : -1) + estado.lista.length) % estado.lista.length; desenha(); }
    else if (ev.key === 'Enter' && ehCodigo(estado.c) && !estado.nav) { fecha(); }          // \comando: Enter sem ter escolhido na lista só pula a linha
    else if ((ev.key === 'Enter' || ev.key === 'Tab') && !ev.ctrlKey && !ev.shiftKey && !ev.altKey && !ev.metaKey) { ev.preventDefault(); ev.stopPropagation(); aceita(); }
    else if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(); }
  }, true);
  document.addEventListener('focusout', ev => { if (alvo(ev.target)) fecha(); }, true);
  document.addEventListener('click', ev => { if (estado && !(pop && pop.contains(ev.target))) fecha(); }, true);
  document.addEventListener('scroll', ev => { if (estado && alvo(ev.target)) fecha(); }, true);
})();
