/* WTeX — barra de botões em UMA linha: botões agrupados; quando a coluna é estreita, o que não cabe vai para o menu "⋯ Mais".
   Os botões são MOVIDOS (não copiados), então os cliques e estados deles continuam valendo.
   TexBarra.cria(elemento, { grupos: [[id,…],…], sai: [ids na ordem em que vão para o menu], fim: elemento mostrado à direita }) */
(function (G) {
  'use strict';
  function cria(barra, op) {
    if (!barra || barra.dataset.barra) return null;
    barra.dataset.barra = '1'; barra.classList.add('barra-f');
    const ids = op.grupos.flat(), el = id => barra.querySelector('[data-bid="' + id + '"]') || barra.querySelector('#' + id);
    if (op.direita) barra.classList.add('barra-direita');
    const botoes = ids.map(el).filter(Boolean);
    const miolo = document.createElement('div'); miolo.className = 'barra-miolo';
    const grupos = op.grupos.map(g => { const d = document.createElement('div'); d.className = 'barra-g'; miolo.appendChild(d); return d; });
    const mais = document.createElement('button'); mais.type = 'button'; mais.className = 'btn sm barra-mais'; mais.textContent = '⋯ Mais'; mais.title = 'Outros botões desta barra'; mais.setAttribute('aria-haspopup', 'true');
    const menu = document.createElement('div'); menu.className = 'barra-menu'; menu.hidden = true;
    const fim = op.fim || null;
    barra.insertBefore(miolo, botoes[0] || null);          // o grupo fica onde os botões já estavam (o que vem antes não muda)
    barra.appendChild(mais); if (fim) barra.appendChild(fim); barra.appendChild(menu);
    const curtos = op.curtos || {}, inteiro = new Map();          // com pouco espaço, alguns botões ficam só com o ícone (o nome vai na dica)
    function encurta(sim) {
      Object.entries(curtos).forEach(([id, icone]) => {
        const b = botoes.find(x => idDe(x) === id); if (!b) return;
        if (sim && !inteiro.has(b)) { inteiro.set(b, b.innerHTML); b.setAttribute('aria-label', b.textContent.trim()); b.textContent = icone; b.classList.add('barra-ic'); }
        else if (!sim && inteiro.has(b)) { b.innerHTML = inteiro.get(b); inteiro.delete(b); b.removeAttribute('aria-label'); b.classList.remove('barra-ic'); }
      });
    }
    function repoe() {          // devolve todos ao lugar, na ordem declarada
      encurta(false);
      grupos.forEach((g, k) => { op.grupos[k].forEach(id => { const b = botoes.find(x => idDe(x) === id); if (b) g.appendChild(b); }); g.classList.remove('vazio'); });
    }
    function ajusta() {
      if (!barra.clientWidth) return;          // guia escondida: ajusta quando aparecer
      fecha(); repoe(); mais.hidden = true; if (fim) fim.hidden = false;
      const sobra = () => miolo.scrollWidth > miolo.clientWidth + 1;
      if (sobra() && fim) fim.hidden = true;          // primeiro some a informação; só depois os botões
      if (!sobra()) return;
      encurta(true);
      if (!sobra()) return;
      mais.hidden = false;
      const fora = [];
      for (const id of op.sai) { if (!sobra()) break; const b = botoes.find(x => idDe(x) === id); if (b) { b.remove(); fora.push(b); } }
      fora.forEach(b => { if (inteiro.has(b)) { b.innerHTML = inteiro.get(b); inteiro.delete(b); b.removeAttribute('aria-label'); b.classList.remove('barra-ic'); } });          // no menu há espaço: nome inteiro
      ids.forEach(id => { const b = fora.find(x => idDe(x) === id); if (b) menu.appendChild(b); });          // no menu, na ordem de sempre
      grupos.forEach(g => { g.classList.toggle('vazio', !g.children.length); });
    }
    const aoFora = ev => { if (!menu.contains(ev.target) && ev.target !== mais) fecha(); };
    const tecla = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fecha(); mais.focus(); } };
    function fecha() { if (menu.hidden) return; menu.hidden = true; mais.setAttribute('aria-expanded', 'false'); document.removeEventListener('pointerdown', aoFora, true); document.removeEventListener('keydown', tecla, true); }
    mais.onclick = () => {
      if (!menu.hidden) { fecha(); return; }
      menu.hidden = false; mais.setAttribute('aria-expanded', 'true');
      const r = mais.getBoundingClientRect(); menu.style.top = (r.bottom + 4) + 'px'; menu.style.left = Math.max(6, Math.min(r.left, innerWidth - menu.offsetWidth - 8)) + 'px';
      document.addEventListener('pointerdown', aoFora, true); document.addEventListener('keydown', tecla, true);
    };
    mais.addEventListener('mousedown', ev => ev.preventDefault());          // abrir o menu não tira a seleção do campo de código
    menu.addEventListener('mousedown', ev => { if (ev.target.closest('button')) ev.preventDefault(); });          // listas e caixas de marcar precisam do clique normal
    menu.addEventListener('click', ev => { if (ev.target.closest('button')) setTimeout(fecha, 0); });          // depois do clique do botão (as janelinhas se posicionam por ele ainda visível)
    repoe(); mais.hidden = true;          // já nasce agrupada; o que não couber sai no primeiro ajuste
    let t = 0; const agenda = () => { clearTimeout(t); t = setTimeout(ajusta, 30); };
    let largura = -1; new ResizeObserver(es => { const w = Math.round(es[es.length - 1].contentRect.width); if (w !== largura) { largura = w; agenda(); } }).observe(barra);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(agenda);
    agenda();
    return { ajusta };
  }
  const idDe = x => x.dataset.bid || x.id;          // botões sem id próprio são marcados com data-bid
  G.TexBarra = { cria };

  /* ---- barra da guia TeX ---- */
  const linha = document.querySelector('#p-tex > .row');
  if (linha) G.TexBarra.tex = cria(linha, {
    grupos: [['cod-aplicar', 'cod-recarregar'], ['cod-destaque', 'cod-org', 'cod-estilo', 'cod-fundo'], ['cod-pdf', 'cod-conferir', 'cod-ferr']],
    sai: ['cod-fundo', 'cod-estilo', 'cod-recarregar', 'cod-destaque', 'cod-org', 'cod-ferr', 'cod-conferir', 'cod-pdf', 'cod-aplicar'],
    curtos: { 'cod-pdf': '↗', 'cod-conferir': '∑', 'cod-ferr': '🛠' },
    fim: document.getElementById('cod-info')
  });
})(window);
