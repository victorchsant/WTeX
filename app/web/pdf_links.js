/* WTeX — links clicáveis no PDF. As páginas aparecem como imagens, mas o PDF guarda os links (o que o hyperref cria: \ref, \cite, \href, \url, sumário…):
   o servidor os lê (/api/pdf/links) e aqui viram áreas transparentes sobre cada página. Clique curto abre o link; clicar e segurar continua sendo a lupa.
   Link externo (http, https, mailto) abre no navegador padrão; link interno rola o PDF até a página e o ponto de chegada (e marca o ponto). */
(function () {
  'use strict';
  const T = window.WTeX, $ = s => document.querySelector(s);
  const cache = new Map();          // "consulta|versão" -> Promise<lista de links>
  function carrega(q, v) {
    const k = q + '|' + v;
    if (!cache.has(k)) {
      cache.set(k, fetch('/api/pdf/links?' + q + '&v=' + v).then(r => r.json()).then(j => j.links || []).catch(() => []));
      if (cache.size > 12) cache.delete(cache.keys().next().value);
    }
    return cache.get(k);
  }
  /** põe as áreas clicáveis nas páginas (.pdfpg[data-n]) de `caixa` */
  function aplica(caixa, q, v) {
    if (!caixa || !q) return;
    carrega(q, v).then(lista => {
      if (!caixa.isConnected) return;
      caixa.querySelectorAll('.pdf-link').forEach(e => e.remove());
      const pgs = new Map([...caixa.children].map(d => [+d.dataset.n, d]));
      lista.forEach(l => {
        const pg = pgs.get(l.p); if (!pg) return;
        const a = document.createElement('a'); a.className = 'pdf-link ' + (l.u ? 'ext' : 'int');
        a.style.cssText = `left:${(l.x * 100).toFixed(3)}%;top:${(l.y * 100).toFixed(3)}%;width:${(l.w * 100).toFixed(3)}%;height:${(l.h * 100).toFixed(3)}%`;
        if (l.u) { a.dataset.u = l.u; a.title = l.u; }
        else if (l.d) { a.dataset.p = l.d[0]; a.dataset.fx = l.d[1]; a.dataset.fy = l.d[2]; a.title = 'Ir para a página ' + l.d[0]; }
        else return;
        pg.appendChild(a);
      });
    });
  }
  /** segue o link: `rolar(n, fx, fy)` leva o visor até o ponto */
  async function segue(a, rolar) {
    if (a.dataset.u) {
      try { const r = await T.post('/api/abrir-url', { url: a.dataset.u }); if (!r.ok) T.aviso('Não abri este endereço: ' + (r.erro || ''), 4500); }
      catch (e) { T.aviso('Não consegui abrir o endereço: ' + e.message, 4500); }
      return;
    }
    if (a.dataset.p) rolar(+a.dataset.p, +a.dataset.fx || 0, +a.dataset.fy || 0);
  }
  /* visor principal: o clique curto vem de app.js (pointerup sem lupa) */
  T.hooks.pdfLinkClique = a => segue(a, (n, fx, fy) => { if (T.hooks.irNoPdf) T.hooks.irNoPdf({ n, fx, fy }); });
  const antes = T.hooks.pdfMontou;          // as páginas do visor principal foram (re)montadas: refaz as áreas dos links
  let tLinks = 0;
  T.hooks.pdfMontou = () => {          // um instante depois: as páginas aparecem primeiro, a leitura dos links (que pesa no servidor) não atrasa a abertura da guia
    if (antes) antes(); clearTimeout(tLinks);
    tLinks = setTimeout(() => { const f = T.pdfFonte(); aplica($('#pdf-paginas'), f.q, f.v); }, 700);
  };
  /* segundo visor (tela dividida): o clique curto também chega por ligaLupa (app.js) */
  T.hooks.pdfLinkCliqueBaixo = a => segue(a, (n, fx, fy) => {
    const wrap = $('#pdfwrap2'), pg = $('#pdf2-paginas').children[n - 1]; if (!pg) return;
    const wr = wrap.getBoundingClientRect(), pr = pg.getBoundingClientRect(); wrap.scrollTop += pr.top - wr.top + fy * pr.height - wrap.clientHeight * 0.3;
  });
  T.pdfLinks = { aplica, carrega };
})();
