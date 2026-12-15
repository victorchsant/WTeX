/* WTeX — qual ponto do código está no alto da tela do Visual, e onde um ponto do código aparece no Visual.
   Duas pistas: as fórmulas desenhadas sabem em que posição do código do bloco estão; o texto corrido é achado pelas próprias palavras (algumas seguidas). */
(function (G) {
  'use strict';
  const centro = () => document.querySelector('#centro');
  const FORA = '.mj, .katex, math-field, .rmath, .rdisp, [data-hdr], .th, .ph, .sn, .tn, .add-bar, .mais-lat, .rchip, .ref, .cit, .rnum, .lbl, sup.fn, .fnota, .eq-barra, .qed, .mk, .com-ic';
  const limpa = w => w.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const PALAVRA = /[\p{L}\p{N}]+/gu;
  /** palavras do texto corrido no código do bloco, com a posição de cada uma (comentários, fórmulas, comandos e chaves de referência ficam de fora) */
  function palavrasDoCodigo(src) {
    const apaga = /(?<!\\)%[^\n]*|\$\$[\s\S]*?\$\$|\$(?:\\.|[^$\\])*\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)|\\begin\{((?:equation|align|gather|multline|flalign|alignat|eqnarray|displaymath)\*?)\}[\s\S]*?\\end\{\1\}|\\(?:begin|end|label|ref|eqref|autoref|cref|Cref|pageref|nameref|cite[a-zA-Z]*|input|include|includegraphics|url|bibitem|vspace|hspace|setlength)\*?(?:\[[^\]]*\])*(?:\{[^{}]*\})*|\\[A-Za-z]+\*?|\\./g;
    const t = src.replace(apaga, m => ' '.repeat(m.length)), r = []; let m; PALAVRA.lastIndex = 0;
    while ((m = PALAVRA.exec(t))) r.push({ w: limpa(m[0]), o: m.index });
    return r;
  }
  /** palavras do texto desenhado do bloco, com o nó e a posição */
  function palavrasDaTela(bl) {
    const r = [], w = document.createTreeWalker(bl, NodeFilter.SHOW_TEXT, { acceptNode: n => { const f = n.parentElement && n.parentElement.closest(FORA); return f && bl.contains(f) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT; } });
    let n; while ((n = w.nextNode())) { let m; PALAVRA.lastIndex = 0; while ((m = PALAVRA.exec(n.nodeValue))) r.push({ w: limpa(m[0]), no: n, a: m.index, b: m.index + m[0].length }); }
    return r;
  }
  const caixa = p => { const g = document.createRange(); g.setStart(p.no, p.a); g.setEnd(p.no, p.b); return g.getBoundingClientRect(); };
  /** onde, em `lista`, está a sequência de palavras que começa em de[k]; entre repetições, a de posição relativa mais parecida */
  function acha(de, k, lista) {
    for (const n of [5, 4, 3, 2, 1]) {
      if (k + n > de.length) continue;
      let melhor = -1, dm = Infinity;
      for (let j = 0; j + n <= lista.length; j++) {
        let q = 0; while (q < n && lista[j + q].w === de[k + q].w) q++;
        if (q === n) { const d = Math.abs(j / lista.length - k / de.length); if (d < dm) { dm = d; melhor = j; } }
      }
      if (melhor >= 0 && (n > 1 || de[k].w.length > 3)) return melhor;
    }
    return -1;
  }
  /** o que está no alto do Visual: { bloco, desloc (posição no código do bloco), dy (a quantos pixels do alto) } ou null */
  function doAlto() {
    const T = G.WTeX, c = centro(), topo = c.getBoundingClientRect().top;
    const bl = [...document.querySelectorAll('#papel .bl[data-i]')].find(e => e.dataset.i !== '-1' && e.getBoundingClientRect().bottom > topo + 8);
    if (!bl) return null;
    const i = +bl.dataset.i, b = T.S.doc.blocos[i]; if (!b) return null;
    const r0 = bl.getBoundingClientRect();
    if (r0.top >= topo - 4) return { bloco: i, desloc: 0, dy: Math.max(0, r0.top - topo) };          // o começo do bloco está à vista
    const achados = [];
    const mj = [...bl.querySelectorAll('.mj[data-s]')].find(m => m.getBoundingClientRect().top >= topo - 4);
    if (mj) achados.push({ desloc: +mj.dataset.s, y: mj.getBoundingClientRect().top });
    const tela = palavrasDaTela(bl), cod = palavrasDoCodigo(b.src);
    let k = tela.findIndex(p => { const q = caixa(p); return q.height && q.top >= topo - 4; });
    for (let tent = 0; k >= 0 && tent < 12 && k < tela.length; tent++, k++) {
      const j = acha(tela, k, cod); if (j >= 0) { achados.push({ desloc: cod[j].o, y: caixa(tela[k]).top }); break; }
    }
    if (achados.length) { achados.sort((x, y) => x.y - y.y); return { bloco: i, desloc: achados[0].desloc, dy: Math.max(0, achados[0].y - topo) }; }
    const f = Math.max(0, Math.min(1, (topo - r0.top) / Math.max(1, r0.height)));          // sem pista: pela proporção da altura
    return { bloco: i, desloc: Math.round(f * b.src.length), dy: 0 };
  }
  /** no bloco já desenhado: o retângulo (na tela) do que está na posição `desloc` do código dele */
  function caixaDe(bl, b, desloc) {
    if (desloc <= 0) return bl.getBoundingClientRect();
    const fimLinha = (() => { const f = b.src.indexOf('\n', desloc); return f < 0 ? b.src.length : f; })();
    const mjs = [...bl.querySelectorAll('.mj[data-s]')];
    const naLinha = mjs.find(m => +m.dataset.s >= desloc && +m.dataset.s <= fimLinha);
    const dentro = mjs.find(m => +m.dataset.s <= desloc && +(m.dataset.e || 0) > desloc);          // a linha está no meio de uma equação
    if (dentro) return dentro.getBoundingClientRect();
    const cod = palavrasDoCodigo(b.src), tela = palavrasDaTela(bl);
    let k = cod.findIndex(p => p.o >= desloc), texto = null;
    for (let tent = 0; k >= 0 && tent < 12 && k < cod.length; tent++, k++) { const j = acha(cod, k, tela); if (j >= 0) { texto = { q: caixa(tela[j]), o: cod[k].o }; break; } }
    if (naLinha && (!texto || +naLinha.dataset.s < texto.o)) return naLinha.getBoundingClientRect();
    if (texto) return texto.q;
    const r = bl.getBoundingClientRect(), y = r.top + r.height * Math.min(1, desloc / Math.max(1, b.src.length)); return { top: y, left: r.left, width: r.width, height: 20 };
  }
  /** a posição no código do bloco do que está sob o ponto (x, y): a fórmula clicada, ou a palavra clicada achada junto com as seguintes (uma palavra
      sozinha se repete muito numa demonstração). null = nada reconhecível ali */
  function noPonto(bl, b, x, y, alvo) {
    const mj = alvo && alvo.closest && alvo.closest('.mj[data-s]'); if (mj && bl.contains(mj)) return +mj.dataset.s;
    const tela = palavrasDaTela(bl); if (!tela.length) return null;
    let melhor = -1, dm = Infinity;
    for (let i = 0; i < tela.length; i++) {
      const q = caixa(tela[i]); if (!q.height) continue;
      const dy = y < q.top ? q.top - y : y > q.bottom ? y - q.bottom : 0, dx = x < q.left ? q.left - x : x > q.right ? x - q.right : 0, d = dy * 30 + dx;
      if (d < dm) { dm = d; melhor = i; }
    }
    if (melhor < 0) return null;
    const cod = palavrasDoCodigo(b.src), j = acha(tela, melhor, cod); if (j >= 0) return cod[j].o;
    for (let q = 1; q <= 4; q++) {          // a sequência a partir dela não casa (vem uma fórmula ou referência no meio): usa as de antes
      if (melhor - q < 0) break;
      const j2 = acha(tela, melhor - q, cod); if (j2 >= 0 && cod[j2 + q] && cod[j2 + q].w === tela[melhor].w) return cod[j2 + q].o;
    }
    return null;
  }
  /** em `trecho` (código), onde está a palavra nº k da lista `palavras` (texto do PDF), usando as vizinhas; -1 se não achar */
  function achaNoCodigo(trecho, palavras, k) {
    const de = palavras.map(w => ({ w: limpa((String(w).match(PALAVRA) || [''])[0]) })), cod = palavrasDoCodigo(trecho);
    if (!de[k] || !de[k].w) return -1;
    for (let q = 0; q <= 3 && k - q >= 0; q++) {
      for (const n of [4, 3, 2]) {
        const ini = k - q; if (ini + n > de.length || n <= q) continue;
        for (let j = 0; j + n <= cod.length; j++) { let m = 0; while (m < n && cod[j + m].w === de[ini + m].w) m++; if (m === n) return cod[j + q].o; }
      }
    }
    const unica = cod.filter(c => c.w === de[k].w); return unica.length === 1 && de[k].w.length > 3 ? unica[0].o : -1;
  }
  function anel(q) {          // marca o ponto por uns segundos
    document.querySelectorAll('.ponto-exato').forEach(x => x.remove());
    const m = document.createElement('div'); m.className = 'ponto-exato';
    Object.assign(m.style, { left: (q.left - 3) + 'px', top: (q.top - 2) + 'px', width: Math.max(10, q.width) + 6 + 'px', height: q.height + 4 + 'px' });
    document.body.appendChild(m);
    const some = () => { m.remove(); centro().removeEventListener('scroll', some); };
    setTimeout(() => centro().addEventListener('scroll', some), 150); setTimeout(some, 2800);
  }
  /** leva o Visual a mostrar, a `dy` pixels do alto, a posição `desloc` do código do bloco i (marcar: com um anel no ponto) */
  function mostra(i, desloc, dy, marcar) {
    const T = G.WTeX;
    T.irParaBloco(i, false);          // desenha e chega perto
    let ultimo = null;
    const poe = () => {
      const c = centro(); if (ultimo !== null && Math.abs(c.scrollTop - ultimo) > 2) return;          // você já rolou
      const bl = T.elBloco(i), b = T.S.doc.blocos[i]; if (!bl || !b) return;
      const d = caixaDe(bl, b, desloc).top - c.getBoundingClientRect().top - dy; if (Math.abs(d) > 1) c.scrollTop += d; ultimo = c.scrollTop;
    };
    if (marcar) setTimeout(() => { const bl = T.elBloco(i), b = T.S.doc.blocos[i]; if (bl && b) anel(caixaDe(bl, b, desloc)); }, 660);
    poe(); requestAnimationFrame(poe); [220, 600].forEach(ms => setTimeout(poe, ms));          // blocos acima que terminam de ser desenhados mudam a altura
  }
  G.TexTopo = { anel, doAlto, mostra, noPonto, achaNoCodigo, palavrasDoCodigo };
})(window);
