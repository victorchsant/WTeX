/* WTeX — tela do PDF dividida: um segundo visor embaixo do principal, para ver dois PDFs ao mesmo tempo (ex.: o documento compilado e um artigo de referência).
   O visor de cima continua com tudo (SyncTeX, lupa, busca); o de baixo é independente: escolhe qualquer PDF aberto, tem rolagem e zoom próprios e uma barra
   arrastável entre os dois. Arrastar uma guia de PDF e soltar sobre o visor de baixo também o coloca lá. */
(function () {
  'use strict';
  const T = window.WTeX, $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const painel = $('#p-pdf');
  let ativo = T.ls.get('pdfDividir', false), idEscolhido = T.ls.get('pdfDiv2', ''), zoom = 100, obs = null, assinatura = '';

  const sec = document.createElement('div'); sec.id = 'pdf-div'; sec.hidden = true;
  sec.innerHTML = '<div class="pdf-div-sep" title="Arraste para mudar a altura dos dois visores"></div>' +
    '<div class="pdf-div-cab"><select class="campo sm" id="pdf2-sel" title="PDF mostrado aqui embaixo"></select><span class="grow"></span>' +
    '<button type="button" class="btn sm" id="pdf2-x" title="Fechar a divisão">×</button></div>' +
    '<div class="pdf-visor" id="pdf-visor2"><div class="pdfwrap" id="pdfwrap2"><div id="pdf2-paginas"></div></div><span id="pdf2-n" class="pg-ind"></span>' +          // cada visor tem o seu zoom e o seu número de página
    '<div class="vzoom" id="pdf2zoom"><button type="button" data-z="-1" title="Diminuir o zoom (Ctrl + roda do mouse)">−</button><button type="button" id="pdf2-z" data-z="0" title="Ajustar à largura">100%</button><button type="button" data-z="1" title="Aumentar o zoom (Ctrl + roda do mouse)">+</button></div></div>';
  const ref = $('#pdf-visor1'); ref.after(sec);
  painel.style.setProperty('--pdf-b', T.ls.get('pdfDivB', 1));
  const wrap = $('#pdfwrap2'), box = $('#pdf2-paginas'), sel = $('#pdf2-sel');

  const atual = () => T.pdfsAbertos().find(p => p.id === idEscolhido) || null;
  const sigDe = () => JSON.stringify(T.pdfsAbertos().map(p => [p.id, p.paginas, p.v]));
  function opcoes() {
    const l = T.pdfsAbertos();
    if (!l.find(p => p.id === idEscolhido)) idEscolhido = (l.find(p => p.id !== 'doc') || l[0] || { id: '' }).id;
    sel.innerHTML = l.length ? l.map(p => `<option value="${esc(p.id)}"${p.id === idEscolhido ? ' selected' : ''}>${esc(p.id === 'doc' ? 'Documento — ' + p.nome : p.nome)}</option>`).join('') : '<option value="">(nenhum PDF aberto)</option>';
  }
  /** como no visor de cima: a imagem é pedida com a largura exata em pontos da tela, para o navegador não precisar reduzi-la */
  function carrega(d, p) {
    const im = d.querySelector('img'); if (!im) return;
    const k = window.devicePixelRatio || 1, px = Math.max(200, Math.min(4200, Math.round(d.getBoundingClientRect().width * k)));
    if (+im.dataset.px === px) return;
    const url = `/api/pdf/pagina/${d.dataset.n}.png?${p.q}&w=${px}&v=${p.v}`;
    const poe = () => { im.src = url; im.style.width = px < 4200 ? px / k + 'px' : '100%'; };
    if (!im.getAttribute('src')) { im.dataset.px = px; im.decoding = 'async'; poe(); return; }
    im.style.width = '100%'; im.dataset.px = px; const novo = new Image(); novo.onload = () => { if (im.isConnected && +im.dataset.px === px) poe(); }; novo.src = url;
  }
  let tRef = 0;
  function refina() {          // depois de zoom ou de redimensionar: as páginas à vista ganham a imagem do novo tamanho
    clearTimeout(tRef);
    tRef = setTimeout(() => {
      const p = atual(); if (!p || sec.hidden) return; const w = wrap.getBoundingClientRect();
      box.querySelectorAll('.pdfpg').forEach(d => { const r = d.getBoundingClientRect(), im = d.querySelector('img'); if (im && im.getAttribute('src') && r.bottom > w.top - 1500 && r.top < w.bottom + 1500) carrega(d, p); });
    }, 350);
  }
  wrap.addEventListener('scroll', refina, { passive: true });
  new ResizeObserver(() => {          // a área mudou de largura: a imagem segue a moldura na hora; a nova chega em seguida
    const k = window.devicePixelRatio || 1;
    box.querySelectorAll('.pdfpg').forEach(d => { const im = d.querySelector('img'); if (im && im.dataset.px && im.style.width !== '100%' && Math.abs(+im.dataset.px / k - d.clientWidth) > 1) { im.style.width = '100%'; delete im.dataset.px; } });
    refina();
  }).observe(wrap);
  function monta() {
    box.innerHTML = ''; if (obs) { obs.disconnect(); obs = null; }
    const p = atual(); assinatura = sigDe();
    if (!p) { box.innerHTML = '<p class="muted small" style="padding:10px;color:#fff">Abra um PDF pelo “+” (ou compile o documento) e arraste a guia dele até aqui.</p>'; return; }
    obs = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) carrega(e.target, p); }), { root: wrap, rootMargin: '1500px 0px' });
    let razao = '';
    for (let i = 1; i <= p.paginas; i++) {
      const d = document.createElement('div'); d.className = 'pdfpg'; d.dataset.n = i; d.style.aspectRatio = razao || '1 / 1.414'; d.dataset.hi = `/api/pdf/pagina/${i}.jpg?${p.q}&dpi=260&v=${p.v}`;          // imagem grande da lupa
      const im = document.createElement('img'); im.alt = 'Página ' + i; im.draggable = false;
      im.onload = () => { if (!razao) { razao = im.naturalWidth + ' / ' + im.naturalHeight; box.querySelectorAll('.pdfpg').forEach(x => { x.style.aspectRatio = razao; }); } };
      d.appendChild(im); box.appendChild(d); obs.observe(d);
    }
    aplicaZoom(); atualizaN();
    if (T.pdfLinks) T.pdfLinks.aplica(box, p.q, p.v);          // links clicáveis também aqui embaixo
  }
  function aplicaZoom() { box.style.width = zoom + '%'; $('#pdf2-z').textContent = zoom + '%'; atualizaN(); refina(); }
  function atualizaN() {          // número da página deste visor (a que está no alto da área visível)
    const n = box.querySelectorAll('.pdfpg').length, el = $('#pdf2-n'); if (!n) { el.textContent = ''; return; }
    const wr = wrap.getBoundingClientRect(); let atual = 1;
    for (const d of box.children) { const r = d.getBoundingClientRect(); if (r.bottom > wr.top + wr.height * 0.35) { atual = +d.dataset.n || 1; break; } }
    el.textContent = `${atual} / ${n}`;
  }
  let tN = 0; wrap.addEventListener('scroll', () => { if (!tN) tN = setTimeout(() => { tN = 0; atualizaN(); }, 80); });
  if (T.ligaLupa) T.ligaLupa(box, (a, ev) => { if (T.hooks.pdfLinkCliqueBaixo) T.hooks.pdfLinkCliqueBaixo(a, ev); }, false);          // a lupa e os links também funcionam neste visor
  function mostra() { opcoes(); monta(); }
  function liga(on) {
    ativo = on; T.ls.set('pdfDividir', on); sec.hidden = !on; painel.classList.toggle('dividido', on);
    if (on) mostra(); else { box.innerHTML = ''; if (obs) { obs.disconnect(); obs = null; } }
    if (T.desenhaGuiasPdf) T.desenhaGuiasPdf();
  }
  T.hooks.pdfDividido = () => ativo;

  document.addEventListener('click', ev => {
    if (ev.target.closest('.pdf-dividir')) { liga(!ativo); return; }
    if (!sec.contains(ev.target)) return;
    if (ev.target.closest('#pdf2-x')) { liga(false); return; }
    const z = ev.target.closest('[data-z]'); if (z) { const d = +z.dataset.z; zoom = d === 0 ? 100 : Math.max(20, Math.min(300, zoom + d * 10)); aplicaZoom(); }
  });
  sel.addEventListener('change', () => { idEscolhido = sel.value; T.ls.set('pdfDiv2', idEscolhido); monta(); wrap.scrollTop = 0; });
  wrap.addEventListener('wheel', ev => { if (!ev.ctrlKey) return; ev.preventDefault(); zoom = Math.max(20, Math.min(300, zoom + (ev.deltaY < 0 ? 10 : -10))); aplicaZoom(); }, { passive: false });

  /* soltar uma guia de PDF sobre o visor de baixo */
  const tipo = 'text/x-wtex-pdf';
  sec.addEventListener('dragover', ev => { if ([...(ev.dataTransfer.types || [])].includes(tipo)) { ev.preventDefault(); sec.classList.add('solta'); } });
  sec.addEventListener('dragleave', ev => { if (!sec.contains(ev.relatedTarget)) sec.classList.remove('solta'); });
  sec.addEventListener('drop', ev => { const id = ev.dataTransfer.getData(tipo); sec.classList.remove('solta'); if (!id) return; ev.preventDefault(); ev.stopPropagation(); idEscolhido = id; T.ls.set('pdfDiv2', id); mostra(); });
  /* ... e sobre o botão ⬒ da barra de guias: abre a divisão com aquele PDF */
  document.addEventListener('dragover', ev => { if (ev.target.closest && ev.target.closest('.pdf-dividir') && [...(ev.dataTransfer.types || [])].includes(tipo)) ev.preventDefault(); });
  document.addEventListener('drop', ev => { const b = ev.target.closest && ev.target.closest('.pdf-dividir'); if (!b) return; const id = ev.dataTransfer.getData(tipo); if (!id) return; ev.preventDefault(); idEscolhido = id; T.ls.set('pdfDiv2', id); if (ativo) mostra(); else liga(true); });

  /* barra arrastável entre os dois visores: a proporção entre eles fica guardada */
  const sep = sec.querySelector('.pdf-div-sep');
  sep.addEventListener('pointerdown', ev => {
    const a = ref.getBoundingClientRect(), b = sec.getBoundingClientRect(), total = (b.bottom - a.top);
    const mexe = e => { const fa = Math.max(0.15, Math.min(0.85, (e.clientY - a.top) / total)); painel.style.setProperty('--pdf-a', (fa * 2).toFixed(3)); painel.style.setProperty('--pdf-b', ((1 - fa) * 2).toFixed(3)); T.ls.set('pdfDivB', +((1 - fa) * 2).toFixed(3)); };
    const fim = () => { sep.removeEventListener('pointermove', mexe); sep.removeEventListener('pointerup', fim); sep.removeEventListener('pointercancel', fim); };
    try { sep.setPointerCapture(ev.pointerId); } catch (e) { /* ignora */ }
    sep.addEventListener('pointermove', mexe); sep.addEventListener('pointerup', fim); sep.addEventListener('pointercancel', fim); ev.preventDefault();
  });

  /* acompanha a lista de PDFs abertos e as recompilações */
  setInterval(() => { if (ativo && sigDe() !== assinatura) mostra(); }, 1000);
  if (ativo) liga(true);
})();
