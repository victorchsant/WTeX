/* WTeX — realce de sintaxe dos campos de código (fora da guia TeX): Python, JSON, JavaScript e TeX/TikZ, com as MESMAS cores e fonte da guia TeX
   (paleta escolhida em "Aa ▾"). O campo continua sendo o textarea de sempre; o realce é uma camada transparente por cima, com o texto do próprio campo
   pintado (o texto do textarea fica invisível, o cursor e a seleção continuam os do navegador). Serve ao WTeX e ao LRender (mesmo arquivo).
   Uso: WTeXLing.liga(textarea, 'py' | 'json' | 'js' | 'tex' | 'auto'); o campo pode ter data-lang para trocar de linguagem depois.
   Os campos listados em AUTO são ligados sozinhos, mesmo quando a janela é criada depois. */
(function (G) {
  'use strict';
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function html(t, toks) {
    let h = '', p = 0;
    for (const [s, e, c] of toks) { if (s > p) h += esc(t.slice(p, s)); h += '<i class="sx-' + c + '">' + esc(t.slice(s, e)) + '</i>'; p = e; }
    return h + esc(t.slice(p));
  }
  /* ------------------------------------------------------------ Python */
  const KW = new Set('and as assert async await break class continue del elif else except finally for global if in is nonlocal not or pass raise return try while with yield'.split(' '));
  const DEF = new Set(['def', 'class', 'import', 'from', 'lambda']);
  const CONST = new Set(['True', 'False', 'None', 'self', 'cls', 'Ellipsis']);
  const BUILT = new Set('print len range int float str list dict set tuple sum min max abs round sorted enumerate zip map filter open input type isinstance bool any all reversed divmod pow repr format iter next hash id dir vars getattr setattr hasattr callable super object bytes complex frozenset slice chr ord hex bin oct exec eval'.split(' '));
  const RE_ID = /[A-Za-z_][A-Za-z0-9_]*/y, RE_NUM = /(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)[jJ]?/y, RE_DECO = /@[A-Za-z_][\w.]*/y;
  function fimString(t, i, q) {          // i = depois da aspa de abertura; devolve o índice depois da aspa de fechamento
    const n = t.length, tri = q.length === 3;
    while (i < n) {
      const c = t[i];
      if (c === '\\') { i += 2; continue; }
      if (tri ? t.startsWith(q, i) : c === q) return i + q.length;
      if (!tri && c === '\n') return i;          // string simples sem fechar: termina na linha
      i++;
    }
    return n;
  }
  function tokensPy(t) {
    const out = [], n = t.length; let i = 0, depoisDe = '';
    const poe = (s, e, c) => { if (e > s && c) out.push([s, e, c]); };
    while (i < n) {
      const c = t[i];
      if (c === '#') { let j = t.indexOf('\n', i); if (j < 0) j = n; poe(i, j, 'c'); i = j; continue; }
      if (c === '"' || c === "'") { const q = t.startsWith(c.repeat(3), i) ? c.repeat(3) : c, e = fimString(t, i + q.length, q); poe(i, e, q.length === 3 ? 'v' : 'a'); i = e; depoisDe = ''; continue; }
      if (c === '@' && /^[ \t]*$/.test(t.slice(t.lastIndexOf('\n', i - 1) + 1, i))) { RE_DECO.lastIndex = i; const m = RE_DECO.exec(t); if (m) { poe(i, i + m[0].length, 's'); i += m[0].length; continue; } }
      if (/[A-Za-z_]/.test(c)) {
        RE_ID.lastIndex = i; const m = RE_ID.exec(t), id = m[0], fim = i + id.length;
        if (/^[rRbBuUfF]{1,2}$/.test(id) && (t[fim] === '"' || t[fim] === "'")) { const q = t.startsWith(t[fim].repeat(3), fim) ? t[fim].repeat(3) : t[fim], e = fimString(t, fim + q.length, q); poe(i, e, q.length === 3 ? 'v' : 'a'); i = e; continue; }
        let cl = '';
        if (depoisDe === 'def' || depoisDe === 'class') cl = 's';
        else if (DEF.has(id)) cl = 'd'; else if (KW.has(id)) cl = 'k'; else if (CONST.has(id)) cl = 'e'; else if (BUILT.has(id)) cl = 'f';
        else { let j = fim; while (t[j] === ' ') j++; if (t[j] === '(') cl = 'f'; }
        poe(i, fim, cl); depoisDe = (id === 'def' || id === 'class') ? id : ''; i = fim; continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(t[i + 1] || ''))) { RE_NUM.lastIndex = i; const m = RE_NUM.exec(t); if (m && m[0]) { poe(i, i + m[0].length, 'm'); i += m[0].length; depoisDe = ''; continue; } }
      if ('()[]{}'.includes(c)) { poe(i, i + 1, 'b'); i++; continue; }
      if ('+-*/%=<>!&|^~'.includes(c)) { poe(i, i + 1, 'x'); i++; depoisDe = ''; continue; }
      if (c !== ' ' && c !== '\t' && c !== '\n') depoisDe = '';
      i++;
    }
    return out;
  }
  /* ------------------------------------------------------------ JavaScript e JSON */
  const JKW = new Set('async await break case catch class const continue debugger default delete do else export extends finally for from function if import in instanceof let new of return static super switch throw try typeof var void while with yield get set'.split(' '));
  const JCONST = new Set(['true', 'false', 'null', 'undefined', 'this', 'NaN', 'Infinity']);
  const JBUILT = new Set('console Math JSON Object Array String Number Boolean Date Map Set Promise Symbol document window parseInt parseFloat isNaN require module'.split(' '));
  function fimStr(t, i, q) { const n = t.length; while (i < n) { const c = t[i]; if (c === '\\') { i += 2; continue; } if (c === q) return i + 1; if (c === '\n' && q !== '`') return i; i++; } return n; }
  function tokensJs(t, json) {
    const out = [], n = t.length; let i = 0, depoisDe = '';
    const poe = (s, e, c) => { if (e > s && c) out.push([s, e, c]); };
    while (i < n) {
      const c = t[i];
      if (!json && c === '/' && t[i + 1] === '/') { let j = t.indexOf('\n', i); if (j < 0) j = n; poe(i, j, 'c'); i = j; continue; }
      if (!json && c === '/' && t[i + 1] === '*') { let j = t.indexOf('*/', i + 2); j = j < 0 ? n : j + 2; poe(i, j, 'c'); i = j; continue; }
      if (c === '"' || c === "'" || c === '`') {
        const e = fimStr(t, i + 1, c); let cl = c === '`' ? 'v' : 'a';
        if (json && c === '"') { let j = e; while (t[j] === ' ' || t[j] === '\t') j++; if (t[j] === ':') cl = 's'; }
        else if (!json && c !== '`') { let j = e; while (t[j] === ' ') j++; if (t[j] === ':' && /[{,]\s*$/.test(t.slice(Math.max(0, i - 40), i))) cl = 's'; }
        poe(i, e, cl); i = e; depoisDe = ''; continue;
      }
      if (/[A-Za-z_$]/.test(c)) {
        let j = i + 1; while (j < n && /[\w$]/.test(t[j])) j++;
        const id = t.slice(i, j); let cl = '';
        if (!json) {
          if (depoisDe === 'function' || depoisDe === 'class') cl = 's';
          else if (JKW.has(id)) cl = id === 'function' || id === 'class' || id === 'import' || id === 'export' ? 'd' : 'k';
          else if (JCONST.has(id)) cl = 'e'; else if (JBUILT.has(id)) cl = 'f';
          else { let q = j; while (t[q] === ' ') q++; if (t[q] === '(') cl = 'f'; }
        } else if (JCONST.has(id)) cl = 'e';
        poe(i, j, cl); depoisDe = (id === 'function' || id === 'class') ? id : ''; i = j; continue;
      }
      if (/[0-9]/.test(c) || (c === '-' && /[0-9]/.test(t[i + 1] || '') && json)) { let j = i + 1; while (j < n && /[0-9a-fA-FxX._eE+\-]/.test(t[j]) && !(/[+\-]/.test(t[j]) && !/[eE]/.test(t[j - 1]))) j++; poe(i, j, 'm'); i = j; depoisDe = ''; continue; }
      if ('()[]{}'.includes(c)) { poe(i, i + 1, 'b'); i++; continue; }
      if ('+-*/%=<>!&|^~?:'.includes(c) && !json) { poe(i, i + 1, 'x'); i++; depoisDe = ''; continue; }
      if (c !== ' ' && c !== '\t' && c !== '\n') depoisDe = '';
      i++;
    }
    return out;
  }
  const tokensJson = t => tokensJs(t, true);
  const TEXISH = /\\(?:begin|end|draw|node|documentclass|usepackage|usetikzlibrary|fill|path|coordinate|foreach|def|newcommand)\b|^\s*%/m, PYISH = /^\s*(?:import |from \S+ import |def |class |#!|if __name__|print\()/m;
  function tokensTex(t) { return (G.TexSintaxe ? G.TexSintaxe.tokens(t, {}) : []); }
  function linguagemDe(ta, lang) {
    lang = ta.dataset.lang || lang || 'auto';
    if (lang !== 'auto') return lang;
    const v = ta.value;
    return TEXISH.test(v) ? 'tex' : PYISH.test(v) ? 'py' : /^\s*[{[]/.test(v) ? 'json' : 'tex';
  }
  const LIMITE = 250000;          // textos enormes ficam sem cor (não vale travar a digitação)
  const COPIA = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'tabSize', 'whiteSpace', 'wordWrap', 'overflowWrap', 'wordBreak', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft', 'textIndent', 'fontVariantLigatures'];
  const descValor = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value');

  function liga(ta, lang) {
    if (ta._lg) return ta._lg;
    const pai = ta.parentElement; if (!pai) return null;
    if (getComputedStyle(pai).position === 'static') pai.style.position = 'relative';
    const pre = document.createElement('pre'); pre.className = 'lg-sx'; pre.setAttribute('aria-hidden', 'true');
    ta.after(pre); ta.classList.add('lg-ta');
    let sujo = true;
    const posiciona = () => {
      const cs = getComputedStyle(ta); COPIA.forEach(p => { pre.style[p] = cs[p]; });
      pre.style.left = (ta.offsetLeft + ta.clientLeft) + 'px'; pre.style.top = (ta.offsetTop + ta.clientTop) + 'px';
      pre.style.width = ta.clientWidth + 'px'; pre.style.height = ta.clientHeight + 'px';
      pre.style.display = ta.offsetParent === null ? 'none' : '';
      pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft;
    };
    const atualiza = () => {
      const v = ta.value;
      if (v.length > LIMITE) { pre.innerHTML = ''; return; }
      const l = linguagemDe(ta, lang), toks = l === 'py' ? tokensPy(v) : l === 'json' ? tokensJson(v) : l === 'js' ? tokensJs(v) : tokensTex(v);
      pre.innerHTML = html(v, toks) + '\n '; sujo = false; posiciona();
    };
    Object.defineProperty(ta, 'value', { configurable: true, get() { return descValor.get.call(ta); }, set(x) { descValor.set.call(ta, x); atualiza(); } });
    ta.addEventListener('input', atualiza);
    ta.addEventListener('scroll', () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; });
    if (window.ResizeObserver) new ResizeObserver(() => { if (ta.offsetParent !== null) { if (sujo) atualiza(); else posiciona(); } }).observe(ta);
    ta._lg = { atualiza, posiciona }; atualiza();
    return ta._lg;
  }
  /* campos ligados sozinhos (WTeX); o LRender liga o seu pelo app.js */
  const AUTO = [['.pg-cod', 'py'], ['.sc-ta', 'py'], ['.de-tex', 'auto'], ['.dc-ta', 'auto'], ['.ws-ta', 'json']];
  function varre(raiz) { AUTO.forEach(([sel, l]) => { raiz.querySelectorAll && raiz.querySelectorAll(sel).forEach(t => { if (t.tagName === 'TEXTAREA') liga(t, l); }); }); }
  function inicia() {
    if (window.parent === window) document.documentElement.classList.add('sx-g');          // fora do WTeX (LRender sozinho): sempre colorido
    varre(document);
    new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.tagName === 'TEXTAREA') AUTO.forEach(([sel, l]) => { if (n.matches(sel)) liga(n, l); }); varre(n); } }); }).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) inicia(); else document.addEventListener('DOMContentLoaded', inicia);
  /** depois de trocar paleta/fonte: refaz o contorno das camadas */
  const atualizaTodos = () => document.querySelectorAll('.lg-ta').forEach(t => t._lg && t._lg.atualiza());
  G.WTeXLing = { liga, tokensPy, tokensJs, tokensJson, html, atualizaTodos };
})(typeof window !== 'undefined' ? window : globalThis);
