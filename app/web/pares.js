/* WTeX — ao colocar o cursor junto de { } ( ) [ ] (no texto do Modo Visual, no TeX e no editor de código de um bloco) o colchete do outro lado
   do par fica destacado; sem par, o colchete sozinho fica em vermelho. */
(function () {
  'use strict';
  const $ = s => document.querySelector(s);
  const ABRE = '{([', FECHA = '})]';

  /** posições que não contam: no código, o que vem depois de \ (\{ \}) e os comentários (%) */
  function ignorados(s, tex) {
    const ign = new Uint8Array(s.length + 1);
    if (!tex) return ign;
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (c === '\\') { ign[i + 1] = 1; i++; }
      else if (c === '%') { while (i < s.length && s[i] !== '\n') { ign[i] = 1; i++; } i--; }
    }
    return ign;
  }
  /** índice do colchete que forma par com s[k] (ou -1) */
  function par(s, k, ign) {
    const c = s[k], ia = ABRE.indexOf(c);
    if (ia >= 0) { let d = 0; for (let i = k; i < s.length; i++) { if (ign[i]) continue; if (s[i] === c) d++; else if (s[i] === FECHA[ia] && --d === 0) return i; } return -1; }
    const ic = FECHA.indexOf(c); let d = 0;
    for (let i = k; i >= 0; i--) { if (ign[i]) continue; if (s[i] === c) d++; else if (s[i] === ABRE[ic] && --d === 0) return i; }
    return -1;
  }
  /** colchete encostado no cursor (antes, depois) e seu par */
  function aoRedor(s, pos, tex) {
    const ign = ignorados(s, tex);
    for (const k of [pos - 1, pos]) {
      if (k < 0 || k >= s.length) continue; const c = s[k];
      if ((ABRE + FECHA).indexOf(c) < 0 || ign[k]) continue;
      return { k, m: par(s, k, ign) };
    }
    return null;
  }

  /* ---- campos de código: camada de destaque atrás do textarea */
  const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const camada = ta => (ta.id === 'cod' ? $('#cod-par') : (ta.parentElement && ta.parentElement.querySelector(ta.matches('.ed-src') ? '.ed-hl' : '.cw-par')));
  function pinta(ta) {
    const hl = camada(ta); if (!hl) return;
    const limpa = () => { if (hl.innerHTML) hl.innerHTML = ''; };
    if (ta.selectionStart !== ta.selectionEnd) return limpa();
    const r = aoRedor(ta.value, ta.selectionStart, true); if (!r) return limpa();
    const pos = [r.k].concat(r.m >= 0 ? [r.m] : []).sort((a, b) => a - b), v = ta.value; let h = '', p = 0;
    pos.forEach(i => { h += esc(v.slice(p, i)) + `<mark class="${r.m < 0 ? 'parx' : 'par'}">` + esc(v[i]) + '</mark>'; p = i + 1; });
    hl.innerHTML = h + esc(v.slice(p)) + '\n ';
    hl.scrollTop = ta.scrollTop; hl.scrollLeft = ta.scrollLeft;
  }
  const alvoCodigo = t => t && t.matches && t.matches('#cod, .ed-src, .cw-ta');
  ['click', 'keyup', 'focusin', 'input'].forEach(ev => document.addEventListener(ev, e => { if (alvoCodigo(e.target)) requestAnimationFrame(() => pinta(e.target)); }, true));
  document.addEventListener('scroll', e => { const t = e.target; if (alvoCodigo(t)) { const h = camada(t); if (h) { h.scrollTop = t.scrollTop; h.scrollLeft = t.scrollLeft; } } }, true);
  document.addEventListener('focusout', e => { if (alvoCodigo(e.target)) { const h = camada(e.target); if (h) h.innerHTML = ''; } }, true);

  /* ---- Modo Visual: destaque do navegador (CSS Custom Highlight) no texto que se edita */
  const temHL = !!(window.CSS && CSS.highlights && window.Highlight);
  const limpaVisual = () => { if (temHL) { CSS.highlights.delete('par'); CSS.highlights.delete('par-erro'); } };
  function visual() {
    if (!temHL) return;
    const sel = getSelection();
    if (!sel.rangeCount || !sel.isCollapsed || !sel.anchorNode || sel.anchorNode.nodeType !== 3) return limpaVisual();
    const no = sel.anchorNode, el = no.parentElement;
    const raiz = el && el.closest('.rico'); if (!raiz || el.closest('[contenteditable=false], math-field')) return limpaVisual();
    const bloco = el.closest('p,li,h1,h2,h3,h4,h5,h6,.thm,.proof,.abstract') || raiz;
    const w = document.createTreeWalker(bloco, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, {
      acceptNode: n => (n.nodeType === 3 ? NodeFilter.FILTER_ACCEPT : ((n.getAttribute && n.getAttribute('contenteditable') === 'false') || n.tagName === 'MATH-FIELD' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP))
    });
    let txt = '', pos = -1, n; const partes = [];
    while ((n = w.nextNode())) { partes.push({ n, ini: txt.length }); if (n === no) pos = txt.length + sel.anchorOffset; txt += n.nodeValue; }
    if (pos < 0) return limpaVisual();
    const r = aoRedor(txt, pos, false); if (!r) return limpaVisual();
    const rg = i => { const p = [...partes].reverse().find(q => q.ini <= i), x = document.createRange(); x.setStart(p.n, i - p.ini); x.setEnd(p.n, i - p.ini + 1); return x; };
    const faixas = [r.k].concat(r.m >= 0 ? [r.m] : []).map(rg);
    CSS.highlights.set(r.m < 0 ? 'par-erro' : 'par', new Highlight(...faixas)); CSS.highlights.delete(r.m < 0 ? 'par' : 'par-erro');
  }
  document.addEventListener('selectionchange', () => requestAnimationFrame(visual));
})();
