/* Modo escuro do PDF: a página é invertida pela tela, o que deixava as FOTOS como negativos. Sobre cada foto vai uma cópia da mesma imagem, sem inverter,
   recortada no lugar dela (só na exibição; o PDF não muda). O servidor diz onde estão as fotos (/api/pdf/fotos). Vale para os dois visores. */
(function () {
  const painel = document.getElementById('p-pdf'); if (!painel) return;
  const guardado = new Map();          // consulta da página -> promessa com os retângulos
  const escuro = () => painel.classList.contains('pdf-escuro');
  const consulta = src => {          // /api/pdf/pagina/3.png?caminho=…&w=800&v=1  ->  caminho=…&v=1&n=3
    const m = /\/api\/pdf\/pagina\/(\d+)\.(?:png|jpg)\?(.*)$/.exec(src || ''); if (!m) return '';
    const q = new URLSearchParams(m[2]); q.delete('w'); q.delete('dpi'); q.set('n', m[1]); return q.toString();
  };
  const fotos = q => {
    if (!guardado.has(q)) {
      if (guardado.size > 600) guardado.clear();
      guardado.set(q, fetch('/api/pdf/fotos?' + q).then(r => r.json()).then(r => r.fotos || []).catch(() => { guardado.delete(q); return []; }));
    }
    return guardado.get(q);
  };
  const base = pg => pg.querySelector(':scope > img:not(.pdf-foto)');
  async function acerta(pg) {
    const im = base(pg); if (!im) return;
    const src = im.getAttribute('src'), velhas = pg.querySelectorAll(':scope > img.pdf-foto');
    if (!src || !escuro()) { velhas.forEach(e => e.remove()); return; }          // sem imagem (página longe) ou modo claro: não segura memória
    const q = consulta(src); if (!q) return;
    const lista = await fotos(q);
    if (!escuro() || im.getAttribute('src') !== src) return;
    let copias = [...pg.querySelectorAll(':scope > img.pdf-foto')];
    if (copias.length !== lista.length) { copias.forEach(e => e.remove()); copias = lista.map(() => { const c = document.createElement('img'); c.className = 'pdf-foto'; c.alt = ''; c.draggable = false; pg.appendChild(c); return c; }); }
    copias.forEach((c, i) => {
      const [x, y, w, h] = lista[i], pc = v => (Math.max(0, v) * 100).toFixed(3) + '%';
      if (c.getAttribute('src') !== src) c.src = src;
      c.style.width = im.style.width || '100%';
      c.style.clipPath = `inset(${pc(y)} ${pc(1 - x - w)} ${pc(1 - y - h)} ${pc(x)})`;
    });
  }
  const tudo = () => painel.querySelectorAll('.pdfpg').forEach(acerta);
  let eraEscuro = escuro();
  new MutationObserver(lista => {
    for (const m of lista) {
      if (m.target === painel) { if (escuro() !== eraEscuro) { eraEscuro = escuro(); tudo(); } continue; }
      const im = m.target; if (im.tagName === 'IMG' && !im.classList.contains('pdf-foto') && im.parentElement && im.parentElement.classList.contains('pdfpg')) acerta(im.parentElement);
    }
  }).observe(painel, { subtree: true, attributes: true, attributeFilter: ['src', 'style', 'class'] });
  tudo();

  /* ---- na LUPA escura também: o filtro do círculo inverte tudo o que está dentro dele, então as fotos vão numa camada à parte, por cima, sem inverter,
     com a mesma imagem e na mesma posição. A camada segue a lupa pelo próprio estilo dela (antes de a tela ser pintada). */
  const lupa = document.querySelector('.lupa'); if (!lupa) return;
  const camada = document.createElement('div'); camada.className = 'lupa-fotos'; document.body.appendChild(camada);
  const rets = new Map();          // consulta da página -> retângulos já recebidos
  const esconde = () => { camada.style.display = 'none'; };
  function segue() {
    const pg = lupa._pagina, im = pg && base(pg), s = lupa.style;
    if (s.display !== 'block' || !lupa.classList.contains('escuro') || !im) return esconde();
    const q = consulta(im.getAttribute('src')); if (!q) return esconde();
    const lista = rets.get(q);
    if (!lista) { esconde(); fotos(q).then(l => { if (!rets.has(q)) { if (rets.size > 600) rets.clear(); rets.set(q, l); segue(); } }); return; }
    if (!lista.length) return esconde();
    const tam = /([\d.]+)px ([\d.]+)px/.exec(s.backgroundSize), pos = /(-?[\d.]+)px (-?[\d.]+)px/.exec(s.backgroundPosition);
    if (!tam || !pos) return esconde();
    const bw = +tam[1], bh = +tam[2], bx = +pos[1], by = +pos[2];
    const lado = parseFloat(s.width) || 260;
    if (!lista.some(([x, y, w, h]) => bx + x * bw < lado && bx + (x + w) * bw > 0 && by + y * bh < lado && by + (y + h) * bh > 0)) return esconde();          // nenhuma foto dentro do círculo
    Object.assign(camada.style, { display: 'block', width: s.width, height: s.height, transform: s.transform });
    while (camada.children.length > lista.length) camada.lastChild.remove();
    while (camada.children.length < lista.length) camada.appendChild(document.createElement('div'));
    lista.forEach(([x, y, w, h], i) => {
      const d = camada.children[i].style;
      d.left = (bx + x * bw) + 'px'; d.top = (by + y * bh) + 'px'; d.width = (w * bw) + 'px'; d.height = (h * bh) + 'px';
      if (d.backgroundImage !== s.backgroundImage) d.backgroundImage = s.backgroundImage;
      d.backgroundSize = s.backgroundSize; d.backgroundPosition = (-x * bw) + 'px ' + (-y * bh) + 'px';
    });
  }
  new MutationObserver(segue).observe(lupa, { attributes: true, attributeFilter: ['style', 'class'] });
})();
