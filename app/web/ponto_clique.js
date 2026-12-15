/* WTeX — clicar para editar no Visual/Híbrido não pode fazer o texto fugir: o campo aberto tem altura diferente do texto pronto (às vezes centenas de pixels
   numa demonstração longa). Guarda O QUE foi clicado (posição no texto do bloco, ou qual fórmula) e a altura na tela; depois de abrir, rola para o mesmo item
   voltar ao mesmo lugar e põe o cursor nele. */
(function (G) {
  'use strict';
  /* o que não é "texto corrido" (ou aparece diferente com o campo aberto): fica fora da contagem nos dois modos */
  const FORA = '.mj, .katex, math-field, .rmath, .rdisp, [data-hdr], .th, .ph, .sn, .tn, .add-bar, .mais-lat, .rchip, .ref, .cit, .rnum, .lbl, sup.fn, .fnota, .eq-barra, .qed, .mk, .com-ic';
  const VAZIO = /[\s\u00a0\u200b\u200c\ufeff]/;
  const FORMULA = '.mj, .rmath, .rdisp';
  const centro = () => document.querySelector('#centro');
  const formulas = bl => [...bl.querySelectorAll(bl.querySelector('.rico') ? '.rico .rmath, .rico .rdisp' : '.mj')];

  /** texto corrido do bloco sem espaços, com o nó e o deslocamento de cada caractere */
  function fluxo(bl) {
    let s = ''; const onde = [];
    const w = document.createTreeWalker(bl, NodeFilter.SHOW_TEXT, { acceptNode: n => { const f = n.parentElement && n.parentElement.closest(FORA); return f && bl.contains(f) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
    let n; while ((n = w.nextNode())) { const v = n.nodeValue; for (let k = 0; k < v.length; k++) if (!VAZIO.test(v[k])) { s += v[k]; onde.push([n, k]); } }
    return { s, onde };
  }
  /** retângulo do caractere nº k (ou do fim, depois do último) e o ponto do cursor antes dele */
  function caractere(f, k) {
    if (!f.onde.length) return null;
    const fim = k >= f.onde.length, [no, d] = f.onde[Math.min(k, f.onde.length - 1)], r = document.createRange();
    r.setStart(no, d); r.setEnd(no, d + 1);
    return { q: r.getBoundingClientRect(), no, d: fim ? d + 1 : d };
  }
  /** nº do caractere (sem espaços) que está sob o ponto, ou o mais perto na vertical */
  function indiceNoPonto(f, x, y) {
    const r = document.caretRangeFromPoint ? document.caretRangeFromPoint(x, y) : null;
    if (r && r.startContainer.nodeType === 3) {
      let k = -1;
      for (let i = 0; i < f.onde.length; i++) if (f.onde[i][0] === r.startContainer) { if (f.onde[i][1] >= r.startOffset) { k = i; break; } k = i + 1; }
      if (k >= 0) { const c = caractere(f, k); if (c && Math.abs((c.q.top + c.q.bottom) / 2 - y) < 40) return k; }
    }
    // clicou numa margem, num título ou no fim de uma linha: o caractere mais perto (a linha conta mais que a coluna)
    let melhor = -1, dm = Infinity;
    for (let i = 0; i < f.onde.length; i += 1) {
      const c = caractere(f, i), dy = y < c.q.top ? c.q.top - y : y > c.q.bottom ? y - c.q.bottom : 0, dx = Math.abs(x - c.q.left);
      const d = dy * 20 + dx * (dy ? 0.05 : 1); if (c.q.height && d < dm) { dm = d; melhor = i; }
      if (c.q.top > y + 200) break;
    }
    return melhor;
  }
  /** chamado no mousedown, ANTES de qualquer redesenho */
  function guarda(ev) {
    const alvo = ev.target, bl = alvo.closest && alvo.closest('#papel .bl[data-i]'); if (!bl || bl.dataset.i === '-1') return null;
    const T = G.WTeX, i = +bl.dataset.i, b = T.S.doc.blocos[i]; if (!b) return null;
    const topo = centro().getBoundingClientRect().top, base = { i, src: b.src, alvo, x: ev.clientX, y: ev.clientY };
    const form = alvo.closest(FORMULA);
    if (form && bl.contains(form)) {
      const lista = formulas(bl), k = lista.findIndex(e => e === form || e.contains(form));
      if (k >= 0) { const q = lista[k].getBoundingClientRect(); return Object.assign(base, { tipo: 'formula', k, n: lista.length, dy: ev.clientY - topo, frac: q.height ? (ev.clientY - q.top) / q.height : 0.5 }); }
    }
    const f = fluxo(bl), k = indiceNoPonto(f, ev.clientX, ev.clientY); if (k < 0) return null;
    const c = caractere(f, k); return Object.assign(base, { tipo: 'texto', k, antes: f.s.slice(Math.max(0, k - 18), k), depois: f.s.slice(k, k + 18), dy: c.q.top - topo, alt: c.q.height });
  }
  /** o mesmo bloco depois do redesenho (o índice muda se um bloco acima virou vários) */
  function blocoDe(p) {
    const T = G.WTeX, bs = T.S.doc.blocos;
    if (bs[p.i] && bs[p.i].src === p.src) return T.elBloco(p.i);
    let melhor = -1; bs.forEach((b, j) => { if (b.src === p.src && (melhor < 0 || Math.abs(j - p.i) < Math.abs(melhor - p.i))) melhor = j; });
    return T.elBloco(melhor >= 0 ? melhor : Math.min(p.i, bs.length - 1));
  }
  /** acha o item clicado no que está na tela agora: { el, topo (posição vertical dele), cursor } */
  function acha(p) {
    const el = blocoDe(p); if (!el) return null;
    if (el.dataset.ok === '0' && !el.classList.contains('editando')) return null;
    if (p.tipo === 'formula') {
      const lista = formulas(el), e = lista[p.k]; if (!e || lista.length !== p.n) return null;
      const q = e.getBoundingClientRect(); return { el, topo: q.top + p.frac * q.height };
    }
    const f = fluxo(el); if (!f.onde.length) return null;
    let k = -1;          // o trecho em volta do clique, na ocorrência mais perto da posição antiga (se não achar inteiro, encurta)
    for (const n of [18, 10, 5]) {
      const a = p.antes.slice(-n), d = p.depois.slice(0, n), alvo = a + d; if (!alvo) break;
      let j = f.s.indexOf(alvo);
      while (j >= 0) { const c = j + a.length; if (k < 0 || Math.abs(c - p.k) < Math.abs(k - p.k)) k = c; j = f.s.indexOf(alvo, j + 1); }
      if (k >= 0) break;
    }
    if (k < 0) k = Math.min(p.k, f.onde.length - 1);
    const c = caractere(f, k); return { el, topo: c.q.top, cursor: { no: c.no, d: c.d } };
  }
  /** rola para o item voltar à altura em que estava */
  function poe(p) {
    const r = acha(p); if (!r) return null;
    const c = centro(), d = r.topo - (c.getBoundingClientRect().top + p.dy); if (Math.abs(d) > 1) c.scrollTop += d;
    return r;
  }
  let vez = 0;
  const desiste = () => { vez++; };
  ['wheel', 'keydown', 'mousedown', 'touchstart'].forEach(e => document.addEventListener(e, desiste, { capture: true, passive: true }));          // você mexeu: para de ajustar
  /** depois de abrir o campo: põe o cursor no ponto clicado e mantém o item no lugar enquanto as fórmulas do campo terminam de ser montadas */
  function mantem(p) {
    const minha = ++vez;
    const r = poe(p);
    if (r && r.cursor && r.el.querySelector('.rico')) {
      const dono = r.cursor.no.parentElement && r.cursor.no.parentElement.closest('[contenteditable="true"]');
      if (dono) { dono.focus({ preventScroll: true }); const s = getSelection(), g = document.createRange(); g.setStart(r.cursor.no, r.cursor.d); g.collapse(true); s.removeAllRanges(); s.addRange(g); }
    }
    const repete = () => { if (minha === vez) poe(p); };
    requestAnimationFrame(repete); [60, 160, 400, 800, 1400].forEach(ms => setTimeout(repete, ms));
  }
  G.TexPonto = { guarda, poe, mantem };
})(window);
