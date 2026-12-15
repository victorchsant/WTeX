/* Ícones em preto e branco: os emojis da interface são embrulhados em <span class="emo"> e ganham filtro cinza (css em estilo.css).
   Fica fora do texto do documento (#papel), campos de edição, código, fórmulas e desenhos. Também é carregado pelo TexAnalyst (Biblioteca). */
(function () {
  'use strict';
  if (window.IconesPB) return;
  const RE = /(?:\p{Extended_Pictographic}(?:️|⃣|[\u{1F3FB}-\u{1F3FF}])*(?:‍\p{Extended_Pictographic}️?)*)+/gu;
  const FORA = 'textarea,input,select,script,style,noscript,[contenteditable="true"],#papel,.papel,.katex,pre,code,svg,canvas,.emo,.cw-wrap,.de-tex,.d3-ta,.mdisp,.rico,.bib-txt';
  let obs = null, ligado = false, ocupado = false, modo = 'pb';
  function embrulha(no) {
    const t = no.nodeValue; if (!t || !/\p{Extended_Pictographic}/u.test(t)) return;
    const p = no.parentElement; if (!p || p.closest(FORA)) return;
    RE.lastIndex = 0; const frag = document.createDocumentFragment(); let i = 0, m, algum = false; const pend = [];
    while ((m = RE.exec(t))) { algum = true; if (m.index > i) frag.appendChild(document.createTextNode(t.slice(i, m.index))); const s = document.createElement('span'); s.className = 'emo'; s.textContent = m[0]; frag.appendChild(s); pend.push(s); i = m.index + m[0].length; }
    if (!algum) return; if (i < t.length) frag.appendChild(document.createTextNode(t.slice(i))); no.replaceWith(frag); pend.forEach(avalia);
  }
  /** modo 'nenhum': some o emoji quando o elemento tem texto ao lado; se o emoji é o único conteúdo (botão só de ícone), ele fica, pois é necessário */
  function avalia(s) {
    const p = s.parentElement; if (!p) return;
    const so = modo === 'nenhum' && /\p{L}/u.test(p.textContent.replace(RE, ''));
    s.classList.toggle('emo-off', so);
  }
  function varre(raiz) {
    if (!raiz) return; if (raiz.nodeType === 3) { embrulha(raiz); return; } if (raiz.nodeType !== 1 && raiz.nodeType !== 9) return;
    if (raiz.nodeType === 1 && raiz.closest && raiz.closest(FORA)) return;
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement && !n.parentElement.closest(FORA) && /\p{Extended_Pictographic}/u.test(n.nodeValue)) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT }), lista = [];
    while (w.nextNode()) lista.push(w.currentNode);
    lista.forEach(embrulha);
  }
  function liga() {
    if (ligado) { document.documentElement.setAttribute('data-icones', modo); document.querySelectorAll('span.emo').forEach(avalia); return; } ligado = true; document.documentElement.setAttribute('data-icones', modo);
    ocupado = true; try { varre(document.body); } finally { ocupado = false; }
    obs = new MutationObserver(ms => {
      if (ocupado) return; ocupado = true;
      try { ms.forEach(m => { if (m.type === 'characterData') varre(m.target); else m.addedNodes.forEach(n => varre(n)); }); } finally { ocupado = false; obs.takeRecords(); }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  }
  function desliga() {
    if (!ligado) return; ligado = false; document.documentElement.removeAttribute('data-icones');
    if (obs) { obs.disconnect(); obs = null; }
    document.querySelectorAll('span.emo').forEach(s => { s.replaceWith(document.createTextNode(s.textContent)); }); document.body.normalize();
  }
  window.IconesPB = { liga, desliga, define(m) { m = m === true ? 'pb' : m; if (m === 'pb' || m === 'nenhum') { modo = m; liga(); } else desliga(); } };
})();
