/* WTeX — corretor ortográfico próprio, em vários idiomas ao mesmo tempo (português, inglês, espanhol, francês, alemão, italiano; não depende do Edge).
   Sublinha em ondas vermelhas as palavras que não estão em nenhum dos dicionários escolhidos, no texto do Modo Visual e no código (TeX do arquivo
   e editor de código de um bloco, ignorando comandos, fórmulas e comentários). Botão direito numa palavra errada: sugestões, adicionar ao dicionário, ignorar. */
(function () {
  'use strict';
  const T = window.WTeX, $ = s => document.querySelector(s);
  const dic = {}, carregando = {};          // idioma -> { lista, set, rank }
  const usuario = new Set(T.ls.get('dicUsuario', [])), sessao = new Set();
  const langs = () => String(T.opc.ortLang || 'pt,en').split(',').filter(Boolean);
  const ligado = () => T.opc.corretor !== false;
  const temHL = !!(window.CSS && CSS.highlights && window.Highlight);

  function carrega(l) {
    if (dic[l]) return Promise.resolve(dic[l]);
    if (!carregando[l]) carregando[l] = fetch('/api/dicionario?idioma=' + l).then(r => { if (!r.ok) { avisaFalta(l); throw new Error('sem dicionário'); } return r.text(); }).then(t => { const lista = t.split('\n'); dic[l] = { lista, set: new Set(lista), rank: null }; memo.clear(); return dic[l]; }).catch(() => null);
    return carregando[l];
  }
  let avisou = false;          // dicionário não instalado: avisa uma vez onde baixar (as listas não vêm no repositório)
  function avisaFalta(l) { if (avisou) return; avisou = true; T.aviso('Corretor: o dicionário “' + l + '” não está instalado. Baixe em ☰ › Configurações › Idiomas e corretor (ou desmarque o idioma).', 7000); }
  /* listas próprias do WTeX (vêm junto com o programa): termos de matemática em inglês e nomes de matemáticos. Valem em qualquer idioma ligado. */
  const exatas = new Set();
  let exatasProm = null;
  const carregaExatas = () => exatasProm || (exatasProm = Promise.all(['matematica_en.txt', 'matematicos.txt'].map(a => fetch(a).then(r => (r.ok ? r.text() : '')).catch(() => '')))
    .then(ts => { ts.join('\n').split('\n').filter(l => !l.startsWith('#')).forEach(l => l.split(/\s+/).forEach(w => { if (w) exatas.add(w.toLowerCase().replace(/’/g, "'")); })); memo.clear(); }));
  /** está nas listas de exatas, também no plural ou com 's */
  function deExatas(x) {
    const y = x.replace(/'s$/, '');
    return exatas.has(y) || (y.endsWith('s') && exatas.has(y.slice(0, -1))) || (y.endsWith('es') && exatas.has(y.slice(0, -2))) || (y.endsWith('ies') && exatas.has(y.slice(0, -3) + 'y'));
  }
  const prepara = () => Promise.all(langs().map(carrega).concat(carregaExatas()));

  /* ---- a palavra está certa? (maiúscula inicial = nome próprio ou sigla: não se corrige) */
  const TOKEN = /\p{L}[\p{L}\p{M}'’\-]*/gu;
  const memo = new Map();          // palavra -> está certa? (esquece quando mudam dicionários, idiomas ou palavras do usuário)
  function ok(p) {
    if (p.length < 2 || p[0] !== p[0].toLowerCase()) return true;
    let r = memo.get(p);
    if (r === undefined) { if (!langs().some(l => dic[l])) return true; r = confere(p); if (memo.size > 60000) memo.clear(); memo.set(p, r); }
    return r;
  }
  function confere(p) {
    const w = limpa(p).toLowerCase().replace(/’/g, "'").normalize('NFC');
    if (usuario.has(w) || sessao.has(w) || deExatas(w)) return true;
    const partes = w.split('-').filter(Boolean);
    return partes.every(x => {
      x = x.replace(/^'+|'+$/g, ''); if (x.length < 2) return true;
      if (conhecida(x)) return true;
      if (x === 'non') return partes.length > 1;          // "non-linear", "non-Archimedean": o resto é conferido por conta própria
      if (MAT.has(x) && partes[0] === 'non') return true;
      return x.startsWith('non') && x.length >= 7 && (conhecida(x.slice(3)) || MAT.has(x.slice(3)));          // "noncompact", "nonsingular"
    });
  }
  const conhecida = x => deExatas(x) || langs().some(l => dic[l] && (dic[l].set.has(x) || (x.endsWith("'s") && dic[l].set.has(x.slice(0, -2)))));
  /* termos de matemática que faltam nas listas gerais e aparecem depois de "non" */
  const MAT = new Set(('abelian archimedean commutative degenerate holomorphic autonomous coercive expansive orientable atomic separable reflexive vanishing singular convex local compact smooth stationary invertible ' +
    'constant diagonal conservative differentiable decreasing increasing positive negative homogeneous measurable parametric uniform trivial empty zero linear associative isotropic amenable noetherian euclidean ' +
    'hausdorff gaussian wandering resonant elliptic hyperbolic parabolic integrable oscillatory radial unital simply degeneracy').split(' '));

  /* ---- código LaTeX: troca por espaços tudo que não é texto (mesmo tamanho, para os índices valerem no original) */
  const limpa = w => w.replace(/͏/g, '');          // tira o preenchimento invisível dos acentos do LaTeX (acentos_tex.js)
  function mascara(s) {
    if (window.TexAcentos) s = window.TexAcentos.substitui(s);          // Poincar\'e, Gr\"obner, Stra\ss e… viram a palavra de verdade (mesmo tamanho)
    const faixas = []; let m;
    const apaga = re => { re.lastIndex = 0; while ((m = re.exec(s))) { faixas.push([m.index, m.index + m[0].length]); if (!m[0].length) re.lastIndex++; } };
    apaga(/(?<!\\)%[^\n]*/g);
    apaga(/\\\$/g);
    apaga(/\\begin\{(equation|align|gather|multline|eqnarray|flalign|alignat|displaymath|math|tikzpicture|axis|verbatim|lstlisting|minted|pgfpicture)\*?\}[\s\S]*?\\end\{\1\*?\}/g);
    apaga(/\$\$[\s\S]*?\$\$|\$[^$\n][^$]*?\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)/g);
    if (T.opc.ortIgnoraBib !== false) {          // bibliografia (\begin{thebibliography} e entradas @article{…} de .bib): nomes e títulos em outras línguas não são corrigidos
      apaga(/\\begin\{thebibliography\}[\s\S]*?\\end\{thebibliography\}/g);
      const re = /(?:^|\n)[ \t]*@[A-Za-z]+[ \t]*[{(]/g;
      while ((m = re.exec(s))) {
        const ab = s[m.index + m[0].length - 1], fe = ab === '{' ? '}' : ')'; let nivel = 1, k = m.index + m[0].length;
        for (; k < s.length && nivel; k++) { const c = s[k]; if (c === '\\') { k++; continue; } if (c === ab) nivel++; else if (c === fe) nivel--; }
        faixas.push([m.index, k]); re.lastIndex = Math.max(re.lastIndex, k);
      }
    }
    apaga(/\[[^\]\n]*=[^\]\n]*\]/g);          // opções chave=valor: [label=(\arabic*), leftmargin=*], [width=5cm]…
    apaga(/\\(?:documentclass|usepackage|includegraphics|hypersetup|geometry)\*?\s*\[[^\]\n]*\]|\\begin\{(?:figure|table|tabular|tabularx|minipage|wrapfigure|enumerate|itemize|description|tikzpicture|center|multicols|array|longtable)\*?\}\s*\[[^\]\n]*\]/g);          // listas de opções sem '=': [htbp], [utf8], [a4paper,12pt]
    apaga(/\\(?:begin|end|label|ref|eqref|autoref|cref|Cref|pageref|nameref|cite[a-zA-Z]*|input|include|usepackage|documentclass|includegraphics|bibliography|bibliographystyle|url|bibitem|hyperref|newcommand|renewcommand|providecommand|DeclareMathOperator|newtheorem|setlength|definecolor|color|pagestyle|geometry|hypersetup|newenvironment|renewenvironment|theoremstyle|numberwithin|selectlanguage|newcounter|setcounter|usetikzlibrary|tikzset)\*?(?:\[[^\]]*\])*(?:\{[^{}]*\})*/g);
    apaga(/\\(?:textcolor|colorbox)\*?(?:\[[^\]]*\])*\s*\{[^{}]*\}|\\fcolorbox\*?(?:\[[^\]]*\])*\s*\{[^{}]*\}\s*\{[^{}]*\}/g);          // só a(s) cor(es); o texto colorido continua sendo conferido
    apaga(/\\[A-Za-z@]+\*?|\\./g);
    faixas.sort((x, y) => x[0] - y[0]);
    let out = '', p = 0;          // troca por espaços (mantém as quebras de linha): mesmo tamanho, para os índices valerem no original
    for (const [a, b] of faixas) { if (b <= p) continue; const ini = a > p ? a : p; out += s.slice(p, ini) + s.slice(ini, b).replace(/[^\n]/g, ' '); p = b; }
    return out + s.slice(p);
  }
  const palavrasErradas = (texto, naPonta) => {          // [[ini, fim]]; a palavra que está sendo digitada (cursor no fim dela) não conta ainda
    const r = []; TOKEN.lastIndex = 0; let m;
    while ((m = TOKEN.exec(texto))) { if (naPonta !== undefined && naPonta >= m.index && naPonta <= m.index + m[0].length) continue; if (!ok(m[0])) r.push([m.index, m.index + m[0].length]); }
    return r;
  };

  /* ---- Modo Visual: sublinhado pelo destaque do navegador */
  function nosDeTexto(raiz) {
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: n => (n.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : ((n.getAttribute && (n.getAttribute('contenteditable') === 'false' || n.dataset.hdr !== undefined)) || n.tagName === 'MATH-FIELD' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP))
    });
    const ns = []; let n; while ((n = w.nextNode())) ns.push(n); return ns;
  }
  const raizVisual = () => document.querySelector('.bl.editando .rico, .bl.editando.rico');
  function verificaVisual() {
    if (!temHL) return;
    const raiz = raizVisual();
    if (!raiz || !ligado()) { CSS.highlights.delete('orto'); return; }
    const sel = getSelection(), faixas = [];
    nosDeTexto(raiz).forEach(n => {
      const ponta = (sel.isCollapsed && sel.anchorNode === n) ? sel.anchorOffset : undefined;
      palavrasErradas(n.nodeValue, ponta).forEach(([a, b]) => { const r = document.createRange(); r.setStart(n, a); r.setEnd(n, b); faixas.push(r); });
    });
    if (faixas.length) CSS.highlights.set('orto', new Highlight(...faixas)); else CSS.highlights.delete('orto');
  }

  /* ---- campos de código: camada atrás do textarea */
  const camada = ta => (ta.id === 'cod' ? $('#cod-orto') : (ta.parentElement && ta.parentElement.querySelector('.ed-orto')));
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const GRANDE = 20000;          // a partir daqui (caracteres), só o trecho à vista é verificado; o resto vem ao rolar
  const estados = new WeakMap();
  function verificaTex(ta, porRolagem) {
    const hl = camada(ta); if (!hl) return;
    if (!ligado()) { hl.innerHTML = ''; return; }
    const v = ta.value, ponta = ta.selectionStart === ta.selectionEnd ? ta.selectionStart : undefined;
    let st = estados.get(ta);
    if (!st || st.v !== v) { st = { v, masc: mascara(v), linhas: null, jan: null, ponta: undefined }; estados.set(ta, st); }          // a máscara só é refeita quando o texto muda (rolar não refaz)
    let a = 0, b = v.length;
    if (v.length > GRANDE) {
      if (!st.linhas) { st.linhas = [0]; for (let k = v.indexOf('\n'); k >= 0; k = v.indexOf('\n', k + 1)) st.linhas.push(k + 1); }
      const lh = parseFloat(getComputedStyle(ta).lineHeight) || 19, cc = T.campoCodigo && ta.id === 'cod' ? T.campoCodigo : null;
      const vis0 = cc ? cc.linhaDoY(ta, ta.scrollTop) - 1 : Math.floor(ta.scrollTop / lh), vis1 = cc ? cc.linhaDoY(ta, ta.scrollTop + ta.clientHeight) - 1 : vis0 + Math.ceil(ta.clientHeight / lh), j0 = st.jan;
      if (porRolagem && j0 && st.ponta === ponta && (j0[0] === 0 || vis0 >= j0[0] + 8) && (j0[1] >= st.linhas.length || vis1 <= j0[1] - 8)) { hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft; return; }          // rolar dentro do trecho já verificado não refaz a camada
      const pri = Math.max(0, vis0 - 100), ult = vis1 + 180; st.jan = [pri, ult]; st.ponta = ponta;
      a = st.linhas[pri] || 0; b = ult < st.linhas.length ? st.linhas[ult] : v.length;
    }
    const rs = palavrasErradas(st.masc.slice(a, b), ponta === undefined ? undefined : ponta - a).map(([x, y]) => [x + a, y + a]); let h = '', p = 0;
    rs.forEach(([x, y]) => { h += esc(v.slice(p, x)) + '<mark class="orto">' + esc(v.slice(x, y)) + '</mark>'; p = y; });
    hl.innerHTML = h + esc(v.slice(p)) + '\n '; hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft;
  }
  const alvoCodigo = t => t && t.matches && t.matches('#cod, .ed-src');
  const timers = new WeakMap();
  function agenda(el, ms, porRolagem) {
    clearTimeout(timers.get(el));
    const n = el.value ? el.value.length : 0;          // texto grande: espera mais para não pesar enquanto você digita
    timers.set(el, setTimeout(async () => { await prepara(); if (alvoCodigo(el)) { verificaTex(el, porRolagem); avisaLista(); } else verificaVisual(); }, ms || Math.min(1200, 350 + n / 150)));
  }
  ['input', 'focusin'].forEach(ev => document.addEventListener(ev, e => { const t = e.target; if (alvoCodigo(t)) agenda(t); else if (t && t.closest && t.closest('.rico')) agenda(t.closest('.rico')); }, true));
  document.addEventListener('scroll', e => { const t = e.target; if (alvoCodigo(t)) { const h = camada(t); if (h) { h.scrollTop = t.scrollTop; h.scrollLeft = t.scrollLeft; } if (t.value.length > GRANDE) agenda(t, 140, true); } }, true);
  document.addEventListener('focusout', e => { if (alvoCodigo(e.target)) { const h = camada(e.target); if (h) h.innerHTML = ''; const st = estados.get(e.target); if (st) st.jan = null; } }, true);
  /** liga/desliga ou troca de idioma no menu: revê o que está na tela */
  T.hooks.ortografiaMudou = async recarrega => { memo.clear(); cacheSug.clear(); if (recarrega === true) langs().forEach(l => { if (!dic[l]) delete carregando[l]; }); await prepara(); verificaVisual(); const ta = $('#cod'); if (ta) verificaTex(ta); avisaLista(); const ed = document.querySelector('.ed-src'); if (ed) verificaTex(ed); };

  /* ---- sugestões */
  const ALFA = 'abcdefghijklmnopqrstuvwxyzáàâãäéèêëíìîïóòôõöúùûüçñßœæ'.split('');
  function edicoes(p) {
    const r = new Set();
    for (let i = 0; i <= p.length; i++) {
      const L = p.slice(0, i), R = p.slice(i);
      if (R) r.add(L + R.slice(1));
      if (R.length > 1) r.add(L + R[1] + R[0] + R.slice(2));
      for (const c of ALFA) { if (R) r.add(L + c + R.slice(1)); r.add(L + c + R); }
    }
    return r;
  }
  /** a e b estão a no máximo 2 edições (troca, inserção, remoção, transposição)? */
  function ate2(a, b) {
    const n = a.length, m = b.length; if (Math.abs(n - m) > 2) return false;
    let prev2 = null, prev = Array.from({ length: m + 1 }, (_, j) => j);
    for (let i = 1; i <= n; i++) {
      const cur = [i]; let min = i;
      for (let j = 1; j <= m; j++) {
        let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1);
        cur.push(v); if (v < min) min = v;
      }
      if (min > 2) return false;
      prev2 = prev; prev = cur;
    }
    return prev[m] <= 2;
  }
  function aDuasEdicoes(w, ds) {
    const r = [];
    ds.forEach(d => {
      if (!d.porInicial) { d.porInicial = new Map(); d.lista.forEach(p => { const c = p[0]; let l = d.porInicial.get(c); if (!l) d.porInicial.set(c, l = []); l.push(p); }); }
      (d.porInicial.get(w[0]) || []).forEach(p => { if (Math.abs(p.length - w.length) <= 2 && p !== w && ate2(w, p)) { const k = d.rank.get(p); if (k !== undefined) r.push([p, k / d.lista.length]); } });
    });
    return r;
  }
  function sugestoes(palavra) {
    const w = palavra.toLowerCase(), ds = langs().map(l => dic[l]).filter(Boolean);
    ds.forEach(d => { if (!d.rank) d.rank = new Map(d.lista.map((p, i) => [p, i])); });
    const pontua = cs => { const r = []; cs.forEach(c => ds.forEach(d => { const k = d.rank.get(c); if (k !== undefined) r.push([c, k / d.lista.length]); })); return r; };
    let cand = pontua(edicoes(w));
    if (cand.length < 3 && w.length <= 11) cand = cand.concat(aDuasEdicoes(w, ds));          // (gerar todas as edições das edições levava ~0,5 s por palavra: agora varre só as palavras da mesma inicial e de tamanho parecido)
    const vistos = new Set(), saida = [];
    cand.sort((a, b) => a[1] - b[1]).forEach(([c]) => { if (!vistos.has(c) && saida.length < 5) { vistos.add(c); saida.push(palavra[0] === palavra[0].toUpperCase() && palavra[0] !== palavra[0].toLowerCase() ? c[0].toUpperCase() + c.slice(1) : c); } });
    return saida;
  }

  const cacheSug = new Map();          // palavra -> sugestões (calcular é caro: edições de 1 e 2 letras contra a lista inteira); some quando o dicionário ou as palavras do usuário mudam
  const sugereCache = p => { let r = cacheSug.get(p); if (!r) { r = sugestoes(p); if (cacheSug.size > 3000) cacheSug.clear(); cacheSug.set(p, r); } return r; };
  /* ---- API para a ferramenta Gramática: as palavras fora do dicionário aparecem na lista junto com os apontamentos da revisão */
  T.ortografia = {
    ativo: () => ligado() && langs().some(l => dic[l]),
    itens: texto => { const masc = mascara(texto); return palavrasErradas(masc).slice(0, 400).map(([ini, fim]) => ({ ini, fim, palavra: limpa(masc.slice(ini, fim)).normalize('NFC') })); },
    sugere: sugereCache,
    /** calcula as sugestões aos poucos (fatias de ~12 ms) para a tela não travar com muitas palavras: cb(índice, palavra, sugestões); vivo() = false cancela */
    sugereAos(palavras, cb, vivo) {
      let i = 0;
      const passo = () => { if (!vivo()) return; const fim = performance.now() + 12; while (i < palavras.length && performance.now() < fim) { cb(i, palavras[i], sugereCache(palavras[i])); i++; } if (i < palavras.length) setTimeout(passo, 0); };
      setTimeout(passo, 0);
    },
    adiciona: w => { usuario.add(w.toLowerCase()); T.ls.set('dicUsuario', [...usuario]); T.hooks.ortografiaMudou(); },
    ignora: w => { sessao.add(w.toLowerCase()); T.hooks.ortografiaMudou(); }
  };
  const avisaLista = () => { if (T.hooks.listaGram) T.hooks.listaGram(); };

  /* ---- menu do botão direito numa palavra errada */
  let menu = null;
  const fecha = () => { if (menu) { menu.remove(); menu = null; } document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', tecla, true); };
  const fora = ev => { if (menu && !menu.contains(ev.target)) fecha(); };
  const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); fecha(); } };
  function abreMenu(x, y, palavra, troca) {
    fecha();
    const sug = sugestoes(palavra);
    menu = document.createElement('div'); menu.className = 'ctxmenu';
    menu.innerHTML = (sug.length ? sug.map((s, k) => `<button type="button" class="cm-i cm-sug" data-k="${k}">${esc(s)}</button>`).join('') : '<div class="cm-i" style="opacity:.6;cursor:default">Sem sugestões</div>') +
      '<div class="cm-sep"></div><button type="button" class="cm-i" data-a="add">Adicionar “' + esc(palavra.toLowerCase()) + '” ao dicionário</button><button type="button" class="cm-i" data-a="ign">Ignorar nesta sessão</button>';
    document.body.appendChild(menu);
    menu.style.left = Math.min(x, innerWidth - menu.offsetWidth - 8) + 'px'; menu.style.top = Math.min(y, innerHeight - menu.offsetHeight - 8) + 'px';
    menu.addEventListener('mousedown', ev => ev.preventDefault());          // não tira o cursor do texto
    menu.addEventListener('click', ev => {
      const b = ev.target.closest('.cm-i'); if (!b) return; fecha();
      if (b.dataset.k !== undefined) troca(sug[+b.dataset.k]);
      else if (b.dataset.a === 'add') { usuario.add(palavra.toLowerCase()); T.ls.set('dicUsuario', [...usuario]); T.hooks.ortografiaMudou(); }
      else if (b.dataset.a === 'ign') { sessao.add(palavra.toLowerCase()); T.hooks.ortografiaMudou(); }
    });
    document.addEventListener('pointerdown', fora, true); document.addEventListener('keydown', tecla, true);
  }
  document.addEventListener('contextmenu', async ev => {
    if (!ligado()) return;
    const t = ev.target;
    if (alvoCodigo(t)) {          // código: a palavra no cursor (o clique direito já leva o cursor até lá)
      await prepara(); const v = t.value, pos = t.selectionStart, masc = mascara(v);
      const r = palavrasErradas(masc).find(([a, b]) => pos >= a && pos <= b); if (!r) return;
      ev.preventDefault();
      abreMenu(ev.clientX, ev.clientY, limpa(masc.slice(r[0], r[1])).normalize('NFC'), nova => { t.setRangeText(nova, r[0], r[1], 'end'); t.dispatchEvent(new Event('input', { bubbles: true })); t.focus(); });
      return;
    }
    const raiz = t && t.closest && t.closest('.rico'); if (!raiz || t.closest('[contenteditable=false], math-field')) return;
    const pt = document.caretRangeFromPoint ? document.caretRangeFromPoint(ev.clientX, ev.clientY) : null;
    if (!pt || pt.startContainer.nodeType !== 3 || !raiz.contains(pt.startContainer)) return;
    const n = pt.startContainer, txt = n.nodeValue, off = pt.startOffset; let achou = null; TOKEN.lastIndex = 0; let m;
    while ((m = TOKEN.exec(txt))) { if (off >= m.index && off <= m.index + m[0].length) { achou = m; break; } }
    if (!achou || ok(achou[0])) return;
    ev.preventDefault();
    abreMenu(ev.clientX, ev.clientY, achou[0], nova => {
      const r = document.createRange(); r.setStart(n, achou.index); r.setEnd(n, achou.index + achou[0].length);
      raiz.focus({ preventScroll: true }); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); document.execCommand('insertText', false, nova);
    });
  }, true);

  const ocioso = window.requestIdleCallback || (f => setTimeout(f, 800));
  if (ligado()) prepara().then(() => { T.hooks.ortografiaMudou(); ocioso(() => langs().forEach(l => { const d = dic[l]; if (d && !d.rank) d.rank = new Map(d.lista.map((p, i) => [p, i])); }), { timeout: 8000 }); });          // carrega os dicionários cedo (uns 6 MB, do disco)
})();
