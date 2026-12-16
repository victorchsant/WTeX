/* TexAnalyst — exportar o diagrama: imagem PNG, SVG, PDF e animação (HTML ou SVG animado).
   O desenho é remontado a partir da tela: os blocos (com as fórmulas já renderizadas) viram HTML dentro de um SVG, junto com as setas,
   com o CSS da página e as fontes do KaTeX embutidos, então o arquivo é independente (abre em qualquer navegador, sem internet). */
(function (W) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';
  const ESCX = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const MARGEM = 40;

  /* ---------- CSS da página + variáveis de cor + fontes ---------- */
  let cacheCss = null;
  async function cssDaPagina() {
    /* o texto ORIGINAL das folhas de estilo: o cssText do navegador perde atalhos como `border: 2px solid var(--x)` */
    if (!cacheCss) {
      let css = '';
      for (const folha of document.styleSheets) {
        try {
          if (folha.href) css += await (await fetch(folha.href)).text() + '\n';
          else if (folha.ownerNode) css += folha.ownerNode.textContent + '\n';
        } catch (e) { /* folha de outro site: fica de fora */ }
      }
      cacheCss = css.replace(/@font-face\s*\{[^}]*\}/g, '');
    }
    const nomes = new Set(cacheCss.match(/--[a-z0-9-]+/gi) || []);
    return {css: cacheCss, nomes: [...nomes]};
  }
  async function fontesUsadas(texto) {
    let out = '';
    for (const folha of document.styleSheets) {
      let rs; try { rs = folha.cssRules; } catch (e) { continue; }
      for (const r of rs) {
        if (r.type !== CSSRule.FONT_FACE_RULE) continue;
        const fam = r.style.getPropertyValue('font-family').replace(/["']/g, '').trim();
        if (!fam || !texto.includes(fam)) continue;
        const m = /url\(["']?([^"')]+\.woff2)["']?\)/.exec(r.style.getPropertyValue('src')); if (!m) continue;
        try {
          const buf = new Uint8Array(await (await fetch(new URL(m[1], folha.href || location.href).href)).arrayBuffer()); let bin = '';
          for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
          out += `@font-face{font-family:"${fam}";font-style:${r.style.getPropertyValue('font-style') || 'normal'};font-weight:${r.style.getPropertyValue('font-weight') || 'normal'};src:url(data:font/woff2;base64,${btoa(bin)}) format("woff2")}\n`;
        } catch (e) { /* fonte indisponível: cai na padrão */ }
      }
    }
    return out;
  }

  /* ---------- montagem do SVG estático ---------- */
  async function monta(ctx) {
    const {svg, nosEl, cv, geomNo, dg} = ctx;
    // limites: blocos + setas
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    dg.nos.forEach(n => { const g = geomNo(n.id); x0 = Math.min(x0, g.x); y0 = Math.min(y0, g.y); x1 = Math.max(x1, g.x + g.w); y1 = Math.max(y1, g.y + g.h); });
    try { const b = svg.getBBox(); if (b.width) { x0 = Math.min(x0, b.x); y0 = Math.min(y0, b.y); x1 = Math.max(x1, b.x + b.width); y1 = Math.max(y1, b.y + b.height); } } catch (e) { /* sem setas */ }
    if (x1 < x0) throw new Error('O diagrama está vazio.');
    x0 = Math.floor(x0 - MARGEM); y0 = Math.floor(y0 - MARGEM); x1 = Math.ceil(x1 + MARGEM); y1 = Math.ceil(y1 + MARGEM);
    const w = x1 - x0, h = y1 - y0;
    const raiz = getComputedStyle(document.documentElement), {css, nomes} = await cssDaPagina();
    const vars = nomes.map(n => { const v = (getComputedStyle(nosEl).getPropertyValue(n) || raiz.getPropertyValue(n)).trim(); return v ? `${n}:${v}` : ''; }).filter(Boolean).join(';');
    // blocos: cópia limpa (sem alças nem marcas de seleção)
    const nos = nosEl.cloneNode(true); nos.removeAttribute('id'); nos.id = 'nos';
    nos.querySelectorAll('.pt').forEach(e => e.remove());
    nos.querySelectorAll('.dn').forEach(e => e.classList.remove('sel', 'src', 'alvo', 'aceso'));
    nos.style.cssText = 'position:absolute;left:0;top:0;width:0;height:0';
    const htmlNos = new XMLSerializer().serializeToString(nos);
    // setas: cópia sem as áreas de clique e sem as alças
    const arestas = svg.cloneNode(true);
    arestas.querySelectorAll('path.aresta, .alca, #liga-tmp, title').forEach(e => e.remove());
    const camadaAnim = arestas.querySelector('.anim-g'); if (camadaAnim) camadaAnim.textContent = '';
    arestas.querySelectorAll('.traco[data-t]').forEach(p => { const a = (ctx.arestasVis || []).find(x => String(x.id) === p.getAttribute('data-t')); if (a) { p.setAttribute('data-de', a.de); p.setAttribute('data-para', a.para); } });
    arestas.removeAttribute('id'); arestas.removeAttribute('width'); arestas.removeAttribute('height'); arestas.removeAttribute('style');
    const fundo = (() => { const c = getComputedStyle(cv).backgroundColor; return c && c !== 'rgba(0, 0, 0, 0)' ? c : raiz.getPropertyValue('--bg').trim() || '#141414'; })();
    const attrs = ['data-tema', 'data-estilo', 'data-icones'].map(a => document.documentElement.getAttribute(a) ? ` ${a}="${ESCX(document.documentElement.getAttribute(a))}"` : '').join('');
    const fontes = await fontesUsadas(htmlNos + css);
    const doc = document.implementation.createDocument(NS, 'svg');
    const el = doc.documentElement;
    el.setAttribute('xmlns:xlink', 'http://www.w3.org/1999/xlink'); el.setAttribute('viewBox', `${x0} ${y0} ${w} ${h}`); el.setAttribute('width', w); el.setAttribute('height', h);
    ['data-tema', 'data-estilo', 'data-icones'].forEach(a => { const v = document.documentElement.getAttribute(a); if (v) el.setAttribute(a, v); });
    el.setAttribute('style', vars + ';font-family:' + getComputedStyle(document.body).fontFamily.replace(/"/g, "'") + ';color:' + getComputedStyle(document.body).color);
    const estilo = doc.createElementNS(NS, 'style'); estilo.textContent = fontes + '\n' + css.replace(/:root/g, 'svg'); el.appendChild(estilo);
    const fd = doc.createElementNS(NS, 'rect'); fd.setAttribute('x', x0); fd.setAttribute('y', y0); fd.setAttribute('width', w); fd.setAttribute('height', h); fd.setAttribute('fill', fundo); el.appendChild(fd);
    const g = doc.createElementNS(NS, 'g'); g.setAttribute('id', 'setas');
    el.appendChild(g);
    return {doc, el, g, arestas, htmlNos, x0, y0, w, h, fundo, attrs};
  }

  function serializa(m, nomeArq) {
    // as setas entram como filhos do SVG (clonadas para o documento novo) e os blocos num foreignObject por cima
    const {doc, el, g, arestas, htmlNos, x0, y0, w, h} = m;
    [...arestas.childNodes].forEach(c => g.appendChild(doc.importNode(c, true)));
    const fo = doc.createElementNS(NS, 'foreignObject'); fo.setAttribute('x', x0); fo.setAttribute('y', y0); fo.setAttribute('width', w); fo.setAttribute('height', h);
    const holder = new DOMParser().parseFromString(`<div xmlns="http://www.w3.org/1999/xhtml" style="position:relative;left:${-x0}px;top:${-y0}px;width:0;height:0">${htmlNos.replace(/^<div xmlns="[^"]+" /, '<div ')}</div>`, 'application/xml').documentElement;
    if (holder.querySelector('parsererror')) throw new Error('Não consegui montar os blocos.');
    fo.appendChild(doc.importNode(holder, true)); el.appendChild(fo);
    return '<?xml version="1.0" encoding="UTF-8"?>\n' + new XMLSerializer().serializeToString(el);
  }

  /* ---------- animação (SMIL: funciona em qualquer navegador, sem script) ---------- */
  function animaSvg(m, ctx, tipo) {
    const {doc, g} = m, {svg, arestasVis} = ctx;
    const ar = arestasVis.filter(a => svg.querySelector(`.traco[data-t="${a.id}"]`));
    const chega = {}, prof = {}; ar.forEach(a => (chega[a.para] = chega[a.para] || []).push(a.de));
    const nivel = (id, vis = new Set()) => { if (prof[id] !== undefined) return prof[id]; if (vis.has(id)) return 0; vis.add(id); const d = Math.max(-1, ...(chega[id] || []).map(i => nivel(i, vis))) + 1; vis.delete(id); return prof[id] = d; };
    const maior = Math.max(0, ...ar.map(a => nivel(a.de)));
    const mk = (nome, atr, pai) => { const e = doc.createElementNS(NS, nome); for (const k in atr) e.setAttribute(k, atr[k]); (pai || g).appendChild(e); return e; };
    const anim = (pai, atr) => mk('animate', Object.assign({repeatCount: 'indefinite'}, atr), pai);
    ar.forEach((a, i) => {
      const p = svg.querySelector(`.traco[data-t="${a.id}"]`), L = p.getTotalLength(), d = p.getAttribute('d'); if (!L) return;
      const cor = p.getAttribute('stroke') === 'var(--teo)' ? 'var(--teo)' : 'var(--accent)', nv = nivel(a.de);
      const base = g.querySelector(`.traco[data-t="${a.id}"]`);
      const linha = (larg, op, extra) => mk('path', Object.assign({d, fill: 'none', stroke: cor, 'stroke-width': larg, 'stroke-opacity': op, 'stroke-linecap': 'round'}, extra || {}));
      if (tipo === 'pontos') {
        const n = Math.max(1, Math.ceil(L / 150)), dur = (n * 150) / 80;
        for (let k = 0; k < n; k++) {
          const c = mk('circle', {r: 5, fill: cor, opacity: 0}), t0 = -(k * 150) / 80;
          mk('animateMotion', {dur: dur + 's', begin: t0 + 's', repeatCount: 'indefinite', path: d, keyPoints: `0;${Math.min(1, (L / 80) / dur)};1`, keyTimes: `0;${Math.min(1, (L / 80) / dur)};1`, calcMode: 'linear'}, c);
          anim(c, {attributeName: 'opacity', dur: dur + 's', begin: t0 + 's', values: '0;1;1;0;0', keyTimes: `0;0.04;${Math.max(0.05, (L / 80 - 0.4) / dur).toFixed(3)};${Math.min(1, (L / 80) / dur).toFixed(3)};1`});
        }
      } else if (tipo === 'cometa') {
        const tot = L + 150, dur = tot / 220, t0 = -((i * 67) % tot) / 220;
        [[90, 2.5, .25], [50, 3.5, .5], [20, 5, .9]].forEach(([len, larg, op]) => {
          const l = linha(larg, op, {'stroke-dasharray': `${len} ${L + 200}`});
          anim(l, {attributeName: 'stroke-dashoffset', from: len, to: len - tot, dur: dur + 's', begin: t0 + 's'});
        });
        const c = mk('circle', {r: 5.5, fill: cor}), f = (L / tot).toFixed(4);
        mk('animateMotion', {dur: dur + 's', begin: t0 + 's', repeatCount: 'indefinite', path: d, keyPoints: `0;1;1`, keyTimes: `0;${f};1`, calcMode: 'linear'}, c);
        anim(c, {attributeName: 'opacity', dur: dur + 's', begin: t0 + 's', values: '1;1;0;0', keyTimes: `0;${f};${f};1`, calcMode: 'discrete'});
      } else if (tipo === 'tracos') {
        const l = linha(3.5, 1, {'stroke-dasharray': '9 13'});
        anim(l, {attributeName: 'stroke-dashoffset', from: 0, to: -22, dur: (22 / 45) + 's'});
      } else if (tipo === 'passo') {
        const T = (maior + 1) * .9 + 2.2, s = nv * .9, f = v => Math.max(0, Math.min(1, v / T)).toFixed(4);
        base.setAttribute('stroke-dasharray', `${L} ${L}`);
        anim(base, {attributeName: 'stroke-dashoffset', dur: T + 's', values: `${L};${L};0;0`, keyTimes: `0;${f(s)};${f(s + .75)};1`});
        anim(base, {attributeName: 'opacity', dur: T + 's', values: '0;0;1;1', keyTimes: `0;${f(s)};${f(s + .001)};1`, calcMode: 'discrete'});
        const c = mk('circle', {r: 5, fill: cor, opacity: 0});
        mk('animateMotion', {dur: T + 's', repeatCount: 'indefinite', path: d, keyPoints: '0;0;1;1', keyTimes: `0;${f(s)};${f(s + .75)};1`, calcMode: 'linear'}, c);
        anim(c, {attributeName: 'opacity', dur: T + 's', values: '0;1;0;0', keyTimes: `0;${f(s)};${f(s + .75)};1`, calcMode: 'discrete'});
      } else if (tipo === 'onda') {
        const T = (maior + 1) * 1.1 + .7, s = nv * 1.1, f = v => Math.max(0, Math.min(1, v / T)).toFixed(4);
        const halo = linha(11, 1, {opacity: 0}), l = linha(4, 1, {'stroke-dasharray': `60 ${L + 200}`, opacity: 0});
        anim(halo, {attributeName: 'opacity', dur: T + 's', values: '0;0;.28;0;0', keyTimes: `0;${f(s)};${f(s + .55)};${f(s + 1.1)};1`});
        anim(l, {attributeName: 'opacity', dur: T + 's', values: '0;1;1;0;0', keyTimes: `0;${f(s)};${f(s + 1.09)};${f(s + 1.1)};1`, calcMode: 'discrete'});
        anim(l, {attributeName: 'stroke-dashoffset', dur: T + 's', values: `60;60;${-L};${-L}`, keyTimes: `0;${f(s)};${f(s + 1.1)};1`});
      }
    });
  }

  /* ---------- PDF (uma página com a imagem) ---------- */
  function pdfDeJpeg(jpeg, wpx, hpx) {
    const enc = new TextEncoder(), pw = (wpx * 0.75).toFixed(2), ph = (hpx * 0.75).toFixed(2), partes = [], off = [];
    let tam = 0; const push = b => { partes.push(b); tam += b.length; };
    const txt = s => push(enc.encode(s)), obj = (n, corpo) => { off[n] = tam; txt(`${n} 0 obj\n${corpo}\nendobj\n`); };
    txt('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    obj(1, '<< /Type /Catalog /Pages 2 0 R >>'); obj(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
    obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
    off[4] = tam; txt(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${wpx} /Height ${hpx} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>\nstream\n`); push(jpeg); txt('\nendstream\nendobj\n');
    const cont = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`; obj(5, `<< /Length ${cont.length} >>\nstream\n${cont}\nendstream`);
    const xref = tam; txt('xref\n0 6\n0000000000 65535 f \n'); for (let i = 1; i <= 5; i++) txt(String(off[i]).padStart(10, '0') + ' 00000 n \n');
    txt(`trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`);
    const out = new Uint8Array(tam); let p = 0; partes.forEach(b => { out.set(b, p); p += b.length; }); return out;
  }

  const baixa = (blob, nome) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const nomeArq = (ctx, ext) => 'diagrama-' + (ctx.nome || 'sem-nome').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() + '.' + ext;

  async function paraCanvas(texto, w, h, escala, fundo) {
    const img = new Image(); img.decoding = 'sync';
    await new Promise((ok, erro) => { img.onload = ok; img.onerror = () => erro(new Error('O navegador não conseguiu desenhar o diagrama como imagem.')); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(texto); });
    const k = Math.min(escala, 16000 / Math.max(w, h)), c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    const x = c.getContext('2d'); if (fundo) { x.fillStyle = fundo; x.fillRect(0, 0, c.width, c.height); } x.drawImage(img, 0, 0, c.width, c.height); return c;
  }
  const blobDe = (c, tipo, q) => new Promise(ok => c.toBlob(ok, tipo, q));

  W.ExportDg = {
    async svg(ctx) { const m = await monta(ctx); baixa(new Blob([serializa(m)], {type: 'image/svg+xml'}), nomeArq(ctx, 'svg')); },
    async png(ctx, escala = 2, transparente = false) {
      const m = await monta(ctx); if (transparente) m.el.removeChild(m.el.querySelector('rect'));
      const c = await paraCanvas(serializa(m), m.w, m.h, escala, transparente ? null : null); baixa(await blobDe(c, 'image/png'), nomeArq(ctx, 'png'));
    },
    async pdf(ctx) {
      const m = await monta(ctx), c = await paraCanvas(serializa(m), m.w, m.h, 2, m.fundo), jpg = new Uint8Array(await (await blobDe(c, 'image/jpeg', .95)).arrayBuffer());
      baixa(new Blob([pdfDeJpeg(jpg, c.width, c.height)], {type: 'application/pdf'}), nomeArq(ctx, 'pdf'));
    },
    async animadoSvg(ctx) { const m = await monta(ctx); animaSvg(m, ctx, ctx.anim); baixa(new Blob([serializa(m)], {type: 'image/svg+xml'}), nomeArq(ctx, 'animado.svg')); },
    async animadoHtml(ctx) {
      const m = await monta(ctx); animaSvg(m, ctx, ctx.anim); const s = serializa(m).replace(/^<\?xml[^>]*>\s*/, '');
      const html = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><title>${ESCX(ctx.nome || 'Diagrama')}</title><style>html,body{margin:0;height:100%;background:${m.fundo}}body{display:grid;place-items:center}svg{max-width:100vw;max-height:100vh;width:auto;height:auto}</style><body>${s}</body></html>`;
      baixa(new Blob([html], {type: 'text/html'}), nomeArq(ctx, 'animado.html'));
    },
    /** o SVG animado como texto (para enviar ao LRender) */
    async animadoTexto(ctx) { const m = await monta(ctx); animaSvg(m, ctx, ctx.anim); return {svg: serializa(m), w: m.w, h: m.h, fundo: m.fundo}; },
  };
})(window);
