/* WTeX — menu do botão direito no PDF: localizar o ponto clicado no Visual ou no TeX (o que estiver aberto).
   Usa o SyncTeX (compilação do próprio WTeX ou .synctex.gz ao lado do PDF); sem ele, procura pelo texto em volta do ponto clicado. */
(function () {
  'use strict';
  const T = window.WTeX, S = T.S, P = T.P;
  const $ = s => document.querySelector(s);
  const pgEl = $('#pdf-paginas');
  let menu = null;
  const fecha = () => { if (menu) { menu.remove(); menu = null; } document.removeEventListener('mousedown', fora, true); document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', tecla, true); window.removeEventListener('blur', fecha); };
  const fora = ev => { if (menu && !menu.contains(ev.target)) fecha(); };
  const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); fecha(); } };

  let palCache = { chave: '', p: null };          // o texto do último PDF consultado: num PDF grande não se pede de novo a cada clique
  function palavras() {
    const f = T.pdfFonte(), chave = f.q + '&v=' + f.v + '|' + S.caminho;
    if (palCache.chave !== chave) {
      const p = fetch('/api/pdf/palavras?' + f.q + '&v=' + f.v).then(r => r.json()).then(j => j.paginas || []);
      palCache = { chave, p };
      p.then(x => { if (!x.length && palCache.p === p) palCache = { chave: '', p: null }; }, () => { if (palCache.p === p) palCache = { chave: '', p: null }; });          // falhou ou veio vazio: tenta de novo na próxima
    }
    return palCache.p;
  }
  /** índice da palavra sob o ponto (ou a mais próxima na mesma linha) */
  function palavraEm(pg, x, y) {
    let melhor = -1, dm = 1e9;
    pg.p.forEach((w, k) => {
      const [x0, y0, x1, y1] = w; if (y < y0 - 4 || y > y1 + 4) return;
      const dx = x < x0 ? x0 - x : x > x1 ? x - x1 : 0; const d = dx + Math.abs((y0 + y1) / 2 - y) * 0.2;
      if (d < dm) { dm = d; melhor = k; }
    });
    return dm <= 14 ? melhor : -1;
  }

  /* ---- do PDF para o documento */
  const normaliza = t => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const plano = src => normaliza(src.replace(/(^|[^\\])%.*$/gm, '$1').replace(/\$\$[\s\S]*?\$\$|\$[^$]*\$|\\\[[\s\S]*?\\\]|\\\([\s\S]*?\\\)/g, ' ').replace(/\\[A-Za-z]+\*?/g, ' ').replace(/[{}\\~]/g, ' '));
  /** pelo texto: a palavra clicada com as vizinhas, procuradas no texto de cada bloco */
  function blocoPorTexto(pg, k, fracaoPagina) {
    const ws = pg.p.map(w => normaliza(w[4].normalize('NFKC')));
    const blocos = S.doc.blocos.map(b => ' ' + plano(b.src) + ' ');
    for (const [a, b] of [[-1, 2], [-2, 2], [-1, 1], [0, 2], [-2, 0], [0, 0]]) {
      const frase = ws.slice(Math.max(0, k + a), k + b + 1).filter(Boolean).join(' ');
      if (!frase || (frase.length < 4 && a === 0 && b === 0 && false)) continue;
      const achados = []; blocos.forEach((t, i) => { if (t.includes(' ' + frase + ' ')) achados.push(i); });
      if (achados.length === 1) return achados[0];
      if (achados.length > 1) return achados.reduce((m, i) => (Math.abs(i / blocos.length - fracaoPagina) < Math.abs(m / blocos.length - fracaoPagina) ? i : m), achados[0]);
    }
    return -1;
  }
  const serial = () => P.serializar(S.doc);
  function blocoDaLinha(linha) {
    const txt = serial(); let off = 0;
    for (let k = 1; k < linha; k++) { const p = txt.indexOf('\n', off); if (p < 0) break; off = p + 1; }
    let pos = S.doc.pre.length + S.doc.lead.length; if (off < pos) return -1;
    for (let i = 0; i < S.doc.blocos.length; i++) { const b = S.doc.blocos[i]; if (off < pos + b.src.length + b.ws.length) return i; pos += b.src.length + b.ws.length; }
    return S.doc.blocos.length - 1;
  }
  function linhaDoBloco(i, palavra) {
    const txt = serial(); let pos = S.doc.pre.length + S.doc.lead.length;
    if (i >= 0) { for (let q = 0; q < i; q++) pos += S.doc.blocos[q].src.length + S.doc.blocos[q].ws.length; const b = S.doc.blocos[i]; if (palavra) { const p = b.src.toLowerCase().indexOf(palavra.toLowerCase()); if (p > 0) pos += p; } } else pos = 0;
    return txt.slice(0, pos).split('\n').length;          // 1-based
  }

  /** a partir da linha achada, procura a palavra clicada no parágrafo: { linha, ini, fim } no texto inteiro, ou null */
  async function afina(ponto, linha) {
    try {
      const pals = await palavras(), pg = pals[ponto.n - 1]; if (!pg) return null;
      const k = palavraEm(pg, ponto.fx * pg.w, ponto.fy * pg.h); if (k < 0) return null;
      const todo = serial().replace(/\r\n/g, '\n'), ls = todo.split('\n');
      let a = Math.max(0, Math.min(ls.length - 1, linha - 1)), z = a;
      while (a > 0 && linha - 1 - a < 40 && ls[a - 1].trim() !== '') a--;          // o parágrafo inteiro (o SyncTeX costuma apontar o fim dele)
      while (z + 1 < ls.length && z - linha + 1 < 3 && ls[z + 1].trim() !== '') z++;
      const base = ls.slice(0, a).reduce((s, l) => s + l.length + 1, 0), trecho = ls.slice(a, z + 1).join('\n');
      const janela = pg.p.slice(Math.max(0, k - 3), k + 4).map(w => w[4].normalize('NFKC')), eu = Math.min(3, k);
      const rotuloDeObra = /^\[\d+\]$/.test(janela[eu] || '') && /\\bibitem/.test(trecho);          // o [26] antes de uma obra: ela vem DEPOIS dele
      let o = rotuloDeObra ? -1 : window.TexTopo.achaNoCodigo(trecho, janela, eu);
      if (o < 0) {          // o que se clicou não está escrito no código (o número de um \ref, \eqref ou \cite): parte de uma palavra vizinha
        for (const d of rotuloDeObra ? [1, 2, 3] : [-1, -2, 1, 2, -3, 3]) {
          const v = window.TexTopo.achaNoCodigo(trecho, janela, eu + d); if (v < 0) continue;
          o = v;
          if (/\d|\?\?/.test(janela[eu] || '')) {          // número: a chamada mais perto da palavra vizinha, do lado certo
            const chamadas = [...trecho.matchAll(/\\(?:ref|eqref|autoref|cref|Cref|pageref|cite[A-Za-z]*|textcite|parencite)\b/g)].map(m => m.index);
            const c = d < 0 ? chamadas.find(i => i > v) : [...chamadas].reverse().find(i => i < v);
            if (c !== undefined) o = c;
          }
          break;
        }
      }
      if (o < 0) return null;
      const ini = base + o, m = /^(\\[A-Za-z]+(\{[^{}]*\})?|[\p{L}\p{N}]+)/u.exec(todo.slice(ini, ini + 60));
      return { linha: todo.slice(0, ini).split('\n').length, ini, fim: ini + (m ? m[0].length : 1) };
    } catch (e) { return null; }
  }
  /** entrada de bibliografia gerada pelo BibTeX/biber: o lugar dela no documento é o comando que a imprime */
  async function naBibliografia(ponto) {
    const i = S.doc.blocos.findIndex(b => /\\(?:bibliography\s*\{|printbibliography)/.test(b.src)); if (i < 0) return null;
    let palavra = '';
    try { const pg = (await palavras())[ponto.n - 1], k = palavraEm(pg, ponto.fx * pg.w, ponto.fy * pg.h); if (k >= 0) palavra = pg.p[k][4].normalize('NFKC').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ''); } catch (e) { /* só o bloco */ }
    return { bloco: i, linha: linhaDoBloco(i), via: 'bbl', palavra };
  }
  /** acha o ponto no documento: { bloco, linha, ini?, fim? } ou null */
  async function achar(ponto) {
    const f = T.pdfFonte();
    try {          // SyncTeX primeiro, com a posição em fração da página: não espera o texto do PDF ser lido
      const r = await (await fetch(`/api/pdf/sincronizar?${f.q}&pagina=${ponto.n}&fx=${ponto.fx.toFixed(5)}&fy=${ponto.fy.toFixed(5)}`)).json();
      if (r.ok) {
        const nome = (r.arquivo || '').split(/[\\/]/).pop().toLowerCase(), meu = (S.caminho || '').split(/[\\/]/).pop().toLowerCase();
        if (/\.bbl$/.test(nome)) { const b = await naBibliografia(ponto); if (b) return b; }          // a lista de um .bib: no documento, é o \bibliography
        if (nome === 'wtex.tex' || (meu && nome === meu)) {
          const ls = serial().replace(/\r\n/g, '\n').split('\n'); let n = Math.min(r.linha, ls.length);
          while (n > 1 && !(ls[n - 1] || '').trim()) n--;          // o SyncTeX aponta às vezes a linha em branco depois do parágrafo: ficaria no bloco seguinte
          r.linha = n;
          const fino = await afina(ponto, r.linha), linha = fino ? fino.linha : r.linha; return Object.assign({ bloco: blocoDaLinha(linha), linha, via: 'synctex' }, fino || {}); }
      }
    } catch (e) { /* sem SyncTeX: cai para o texto */ }
    const pals = await palavras(), pg = pals[ponto.n - 1]; if (!pg) return null;
    const x = ponto.fx * pg.w, y = ponto.fy * pg.h;
    const k = palavraEm(pg, x, y); if (k < 0) return null;
    const bloco = blocoPorTexto(pg, k, (ponto.n - 1 + ponto.fy) / Math.max(1, pals.length));
    if (bloco < 0) return null;
    const lb = linhaDoBloco(bloco, pg.p[k][4]), fino = await afina(ponto, lb + 3);
    return Object.assign({ bloco, linha: lb, via: 'texto' }, fino && blocoDaLinha(fino.linha) === bloco ? fino : {});
  }

  /** o mesmo ponto do TeX, no Visual (antes: só o começo do bloco, longe do lugar numa demonstração longa) */
  function irNoVisual(r) {
    T.Dock.abrir('visual');
    const i = r.bloco, b = S.doc.blocos[i]; if (!b) { T.irParaBloco(Math.max(0, i)); return; }
    if (r.via === 'bbl') {          // lista do .bib: vai à lista e marca a palavra clicada, se ela aparece
      T.irParaBloco(i, true);
      setTimeout(() => {
        const el = T.elBloco(i); if (!el) return;
        const marcaBloco = () => { if (window.TexTopo.anel) window.TexTopo.anel(el.getBoundingClientRect()); };
        if (!r.palavra) { marcaBloco(); return; }
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { const k = n.nodeValue.indexOf(r.palavra); if (k < 0) continue; const g = document.createRange(); g.setStart(n, k); g.setEnd(n, k + r.palavra.length); const c = $('#centro'), q = g.getBoundingClientRect(); c.scrollTop += q.top - c.getBoundingClientRect().top - c.clientHeight / 3; if (window.TexTopo.anel) window.TexTopo.anel(g.getBoundingClientRect()); return; }
        marcaBloco();          // a obra não aparece no Visual (vem do .bib): marca a lista
      }, 250);
      return;
    }
    const todo = serial().replace(/\r\n/g, '\n'), src = b.src.replace(/\r\n/g, '\n');
    const n = linhaDoBloco(i); let o = 0; for (let k = 1; k < n; k++) { const p = todo.indexOf('\n', o); if (p < 0) break; o = p + 1; }
    const c = todo.indexOf(src.split('\n')[0], o), comeco = c >= 0 && c < o + 400 ? c : o;
    let alvo = r.ini !== undefined ? r.ini : o; if (r.ini === undefined) for (let k = n; k < r.linha; k++) { const p = todo.indexOf('\n', alvo); if (p < 0) break; alvo = p + 1; }
    const rel = Math.max(0, Math.min(src.length, alvo - comeco));          // posição no código do bloco, com quebras LF
    let desloc = rel; if (b.src !== src) desloc = rel + (src.slice(0, rel).match(/\n/g) || []).length;          // o bloco usa CRLF
    window.TexTopo.mostra(i, desloc, Math.round($('#centro').clientHeight / 3), true);
  }
  /** anel que pisca em volta do trecho [a, z) do código: um caractere selecionado sozinho quase não se vê */
  function apontaNoCodigo(ta, a, z) {
    if (ta._retangulo) {          // CodeMirror: ele sabe onde o trecho está na tela
      document.querySelectorAll('.ponto-exato').forEach(x => x.remove());
      const m = document.createElement('div'); m.className = 'ponto-exato'; document.body.appendChild(m);
      const poeCm = () => { const q = ta._retangulo(a, z), tr = ta.getBoundingClientRect(); Object.assign(m.style, { left: (q.x - 3) + 'px', top: (q.y - 2) + 'px', width: Math.max(10, q.w) + 6 + 'px', height: q.h + 4 + 'px', display: q.y < tr.top - 4 || q.y + q.h > tr.bottom + 4 ? 'none' : 'block' }); };
      let vivo = true;
      const acompanha = () => { if (!vivo) return; poeCm(); requestAnimationFrame(acompanha); };          // janela não maximizada: o painel ainda se reorganiza e o CodeMirror rola depois de o anel nascer; reposiciona a cada quadro
      poeCm(); const fim = () => { vivo = false; m.remove(); ta.removeEventListener('scroll', poeCm); ta.removeEventListener('input', fim); };
      ta.addEventListener('scroll', poeCm); ta.addEventListener('input', fim); requestAnimationFrame(acompanha); setTimeout(fim, 3500); return;
    }
    const pai = ta.parentElement, cs = getComputedStyle(ta), esp = document.createElement('div');
    ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'tabSize', 'textIndent', 'whiteSpace', 'wordWrap', 'overflowWrap', 'wordBreak', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'].forEach(p => { esp.style[p] = cs[p]; });
    Object.assign(esp.style, { position: 'absolute', visibility: 'hidden', left: (ta.offsetLeft + ta.clientLeft) + 'px', top: (ta.offsetTop + ta.clientTop) + 'px', width: ta.clientWidth + 'px', boxSizing: 'border-box', height: 'auto', overflow: 'hidden', pointerEvents: 'none' });
    const iniL = ta.value.lastIndexOf('\n', a - 1) + 1, antes = ta.value.slice(iniL, a), alvo = document.createElement('span'); alvo.textContent = ta.value.slice(a, z).split('\n')[0] || ' ';
    esp.textContent = antes; esp.appendChild(alvo); pai.appendChild(esp);          // só a linha do ponto entra no espelho (documento grande não pesa)
    const q = alvo.getClientRects()[0], base = esp.getBoundingClientRect(), n = ta.value.slice(0, iniL).split('\n').length; esp.remove(); if (!q) return;
    const lh = parseFloat(cs.lineHeight) || 19, yLinha = T.campoCodigo ? T.campoCodigo.yDaLinha(ta, n) : (n - 1) * lh;
    if (ta.scrollWidth > ta.clientWidth) { const dx = q.left - base.left; if (dx < ta.scrollLeft || dx > ta.scrollLeft + ta.clientWidth - 40) ta.scrollLeft = Math.max(0, dx - ta.clientWidth / 2); }
    document.querySelectorAll('.ponto-exato').forEach(x => x.remove());
    const m = document.createElement('div'); m.className = 'ponto-exato'; document.body.appendChild(m);
    const dx = q.left - base.left, dy = yLinha + q.top - base.top, larg = Math.max(8, q.width) + 6, alt = q.height + 4;
    const poe = () => {          // o anel acompanha a rolagem (o editor ainda ajusta a posição logo depois de chegar) e se esconde fora do campo
      const tr = ta.getBoundingClientRect(), zm = ta.offsetWidth ? tr.width / ta.offsetWidth : 1, top = tr.top + (ta.clientTop + dy - ta.scrollTop) * zm - 2, left = tr.left + (ta.clientLeft + dx - ta.scrollLeft) * zm - 3;
      Object.assign(m.style, { left: left + 'px', top: top + 'px', width: larg + 'px', height: alt + 'px', display: top < tr.top - 4 || top + alt > tr.bottom + 4 ? 'none' : 'block' });
    };
    let vivo = true; const acompanha = () => { if (!vivo) return; poe(); requestAnimationFrame(acompanha); };          // o painel pode se reorganizar depois (janela não maximizada)
    poe();
    const some = () => { vivo = false; m.remove(); ta.removeEventListener('scroll', poe); ta.removeEventListener('input', some); };
    ta.addEventListener('scroll', poe); ta.addEventListener('input', some); requestAnimationFrame(acompanha); setTimeout(some, 3500);
  }
  function irNoTex(r) {
    T.Dock.abrir('tex');
    const ta = $('#cod'); if (ta.value !== T.textoCompleto().replace(/\r\n/g, '\n')) { ta.value = T.textoCompleto().replace(/\r\n/g, '\n'); if (T.hooks.aoCod) T.hooks.aoCod(); }
    const linhas = ta.value.split('\n'), n = Math.max(1, Math.min(linhas.length, r.linha));
    let ini = 0; for (let q = 0; q < n - 1; q++) ini += linhas[q].length + 1;
    const exato = r.ini !== undefined && r.ini >= 0 && r.ini < ta.value.length, a = exato ? r.ini : ini, z = exato ? Math.max(a + 1, Math.min(r.fim || a + 1, ini + linhas[n - 1].length)) : ini + linhas[n - 1].length;
    ta.focus({ preventScroll: true }); ta.setSelectionRange(a, z);
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 19;
    const rola = () => { ta.scrollTop = Math.max(0, (T.campoCodigo ? T.campoCodigo.yDaLinha(ta, n) : (n - 1) * lh) - ta.clientHeight / 2); };          // linhas compridas quebram na tela
    rola(); setTimeout(rola, 180);          // 2ª vez: o painel acabou de abrir e a largura (e a quebra das linhas) pode ter mudado
    if (exato) setTimeout(() => apontaNoCodigo(ta, a, z), 260);
  }
  function marca(ponto) {          // anel que some sozinho no ponto clicado
    const pg = pgEl.children[ponto.n - 1]; if (!pg) return;
    const d = document.createElement('div'); d.className = 'pdf-clique'; d.style.left = (ponto.fx * 100) + '%'; d.style.top = (ponto.fy * 100) + '%';
    pg.appendChild(d); setTimeout(() => d.remove(), 1400);
  }
  async function localizar(destino, ponto) {
    marca(ponto); T.aviso('Localizando…', 1200);
    const r = await achar(ponto);
    if (!r) { T.aviso('Não consegui localizar esse ponto no documento (o PDF pode ser de outro arquivo, ou o ponto está numa figura ou fórmula).', 6000); return; }
    if (destino === 'visual') irNoVisual(r); else irNoTex(r);
  }

  /* ---- um PDF aberto pelo "+" é o MESMO texto do documento (outra versão, com marcações ou pequenas diferenças) ou outro PDF? */
  /** trechos de 3 palavras seguidas (sem números soltos nem letras isoladas de fórmulas) */
  function trechos(texto) {
    const w = texto.split(' ').filter(x => x.length >= 2 && /[a-z]/.test(x)), s = new Set();
    for (let i = 0; i + 2 < w.length; i++) s.add(w[i] + ' ' + w[i + 1] + ' ' + w[i + 2]);
    return s;
  }
  /** mesma obra se boa parte dos trechos de um aparece no outro (o maior dos dois sentidos: o PDF pode ter só um pedaço do documento, ou o contrário).
      Documento muito curto exige proporção maior, para frases comuns ("para todo existe um") não bastarem. */
  function mesmaObra(a, b) {
    const A = trechos(a), B = trechos(b); if (!A.size || !B.size) return false;
    let comuns = 0; A.forEach(x => { if (B.has(x)) comuns++; });
    const menor = Math.min(A.size, B.size), cobre = comuns / menor;
    return comuns >= 3 && (menor >= 20 ? cobre >= 0.3 : cobre >= 0.6);
  }
  const textoDoDoc = () => S.doc.blocos.map(b => plano(b.src)).join(' ').replace(/\s+/g, ' ');
  const memo = new Map();          // pdf+versão+documento -> é o mesmo?
  const chaveMesmo = () => { const f = T.pdfFonte(), d = textoDoDoc(); let h = 0; for (let i = 0; i < d.length; i += 7) h = (h * 31 + d.charCodeAt(i)) | 0; return f.q + '|' + f.v + '|' + S.caminho + '|' + d.length + '|' + h; };
  /** true/false se já se sabe, undefined se precisa ler o texto do PDF (veja confereMesmo) */
  function jaSabeMesmo() {
    const f = T.pdfFonte(); if (!/^arq=/.test(f.q)) return true;          // a guia "Documento"
    const arq = decodeURIComponent(f.q.slice(4)).replace(/\\/g, '/').toLowerCase();
    if (S.caminho && arq === S.caminho.replace(/\\/g, '/').replace(/\.tex$/i, '.pdf').toLowerCase()) return true;          // o .pdf ao lado do .tex aberto
    return memo.get(chaveMesmo());
  }
  async function confereMesmo() {
    const s = jaSabeMesmo(); if (s !== undefined) return s;
    const chave = chaveMesmo(), doc = textoDoDoc();
    let sim = false;
    try { const pags = await palavras(); sim = mesmaObra(doc, pags.map(pg => pg.p.map(w => normaliza(w[4].normalize('NFKC'))).join(' ')).join(' ').replace(/\s+/g, ' ')); } catch (e) { return false; }
    memo.set(chave, sim); if (memo.size > 40) memo.delete(memo.keys().next().value);
    return sim;
  }
  T.pdfEhDoDocumento = confereMesmo;

  /* ---- o menu */
  function abreMenu(cx, cy, ponto) {
    fecha();
    const visual = T.Dock.visivel('visual'), tex = T.Dock.visivel('tex'), ambos = !visual && !tex;
    const sabe = jaSabeMesmo();          // PDF avulso de OUTRO texto: não há o que localizar. Se for o mesmo texto (mesmo com diferenças), localizar continua valendo
    menu = document.createElement('div'); menu.className = 'ctxmenu';
    const it = (id, txt, dica) => `<button type="button" class="cm-i" data-a="${id}"${dica ? ` title="${dica}"` : ''}>${txt}</button>`;
    const itensLocalizar = (visual || ambos ? it('visual', 'Localizar no Visual', 'Leva ao trecho do documento correspondente a este ponto') : '') +
      (tex || ambos ? it('tex', 'Localizar no TeX', 'Seleciona a linha do código correspondente a este ponto') : '') + '<div class="cm-sep"></div>';
    menu.innerHTML = (sabe === true ? itensLocalizar : '') + '<button type="button" class="cm-i" data-a="copiar" disabled>Copiar palavra</button><button type="button" class="cm-i" data-a="buscar" disabled>Buscar esta palavra no PDF</button>';
    document.body.appendChild(menu);
    menu.style.left = Math.min(cx, innerWidth - menu.offsetWidth - 8) + 'px'; menu.style.top = Math.min(cy, innerHeight - menu.offsetHeight - 8) + 'px';
    if (sabe === undefined) { const este = menu; confereMesmo().then(sim => { if (sim && menu === este) { este.insertAdjacentHTML('afterbegin', itensLocalizar); este.style.top = Math.min(cy, innerHeight - este.offsetHeight - 8) + 'px'; } }); }          // primeira vez neste PDF: os itens entram quando a comparação termina
    let palavra = '';
    palavras().then(pals => {          // com o texto do PDF em mãos, os itens da palavra se habilitam
      const pg = pals[ponto.n - 1]; if (!pg || !menu) return;
      const k = palavraEm(pg, ponto.fx * pg.w, ponto.fy * pg.h); if (k < 0) return;
      palavra = pg.p[k][4].normalize('NFKC').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '') || pg.p[k][4];
      menu.querySelectorAll('[data-a=copiar],[data-a=buscar]').forEach(b => { b.disabled = false; });
      menu.querySelector('[data-a=copiar]').textContent = `Copiar “${palavra.slice(0, 24)}”`; menu.querySelector('[data-a=buscar]').textContent = `Buscar “${palavra.slice(0, 24)}” no PDF`;
    }).catch(() => { /* sem texto: ficam desabilitados */ });
    menu.addEventListener('click', ev => {
      const b = ev.target.closest('.cm-i'); if (!b || b.disabled) return; const a = b.dataset.a; fecha();
      if (a === 'visual' || a === 'tex') localizar(a, ponto);
      else if (a === 'copiar') { try { navigator.clipboard.writeText(palavra); T.aviso('Copiado.', 1500); } catch (e) { /* ignora */ } }
      else if (a === 'buscar' && T.hooks.buscarNoPdf) T.hooks.buscarNoPdf(palavra);
    });
    document.addEventListener('mousedown', fora, true); document.addEventListener('pointerdown', fora, true);          // pointerdown: no PDF a lupa cancela o pointerdown e o mousedown nem chega document.addEventListener('keydown', tecla, true); window.addEventListener('blur', fecha);
  }
  pgEl.addEventListener('contextmenu', ev => {
    const pg = ev.target.closest && ev.target.closest('.pdfpg'); if (!pg) return;
    ev.preventDefault();
    const r = pg.getBoundingClientRect();
    abreMenu(ev.clientX, ev.clientY, { n: +pg.dataset.n, fx: (ev.clientX - r.left) / r.width, fy: (ev.clientY - r.top) / r.height });
  });
  $('#pdfwrap').addEventListener('scroll', fecha);
  /** Ctrl+clique no PDF: localiza o ponto no código (TeX ou Visual, o que você usou por último) */
  T.hooks.pdfCtrlClique = ev => {
    const pg = ev.target.closest && ev.target.closest('.pdfpg'); if (!pg || jaSabeMesmo() === false) return false;
    const r = pg.getBoundingClientRect();
    const ponto = { n: +pg.dataset.n, fx: (ev.clientX - r.left) / r.width, fy: (ev.clientY - r.top) / r.height };
    confereMesmo().then(sim => { if (sim) localizar((T.hooks.destinoPdf && T.hooks.destinoPdf()) || 'tex', ponto); else T.aviso('Este PDF não parece ser o do documento aberto: não há o que localizar.', 3500); });
    return true;
  };

  /* ---- do documento para o PDF: leva ao ponto do PDF que corresponde ao que você está editando */
  /** no Visual: o bloco a um terço do alto da tela (ou o que está em edição, se à vista) e, dentro dele, a linha do código que está nessa altura */
  function posicaoNoVisual() {
    const c = $('#centro'), cr = c.getBoundingClientRect(), alvoY = cr.top + cr.height * 0.33;
    const blocos = [...document.querySelectorAll('#papel .bl[data-i]')].filter(e => e.dataset.i !== '-1');
    let el = S.ed && S.ed.bl && S.ed.bl.isConnected ? S.ed.bl : null;
    if (el) { const r = el.getBoundingClientRect(); if (r.bottom < cr.top || r.top > cr.bottom) el = null; }
    if (!el) el = blocos.find(e => e.getBoundingClientRect().bottom > alvoY) || blocos[blocos.length - 1];
    if (!el) return null;
    const i = +el.dataset.i, b = S.doc.blocos[i]; if (!b) return null;
    let y = alvoY; const sel = getSelection();          // escrevendo: vale a altura do cursor
    if (S.ed && el === S.ed.bl && sel.rangeCount && el.contains(sel.anchorNode)) { const q = sel.getRangeAt(0).getBoundingClientRect(); if (q.height && q.top >= cr.top && q.bottom <= cr.bottom) y = q.top; }
    const linhas = b.src.replace(/\s+$/, '').split('\n').length, r = el.getBoundingClientRect();
    let desloc = Math.round(Math.max(0, Math.min(1, (y - r.top) / Math.max(1, r.height))) * (linhas - 1));          // pela proporção da altura…
    let perto = null, dm = 60;          // …ou, melhor, pela fórmula mais perto dessa altura (ela sabe em que ponto do código está)
    el.querySelectorAll('.mj[data-s]').forEach(m => { const q = m.getBoundingClientRect(), d = y < q.top ? q.top - y : y > q.bottom ? y - q.bottom : 0; if (d < dm) { dm = d; perto = m; } });
    if (perto) desloc = b.src.slice(0, +perto.dataset.s).split('\n').length - 1;
    return { bloco: i, linha: linhaDoBloco(i) + desloc, noInicio: c.scrollTop < 40 && !S.ed };
  }
  function usaVisual() { const v = T.Dock.visivel('visual'), x = T.Dock.visivel('tex'); return v && (!x || (T.hooks.destinoPdf && T.hooks.destinoPdf() === 'visual')); }
  function posicaoAtual() {
    const ta = $('#cod');
    if (usaVisual()) { const p = posicaoNoVisual(); if (p) return p; }
    if (T.Dock.visivel('tex') && ta.value) {
      const cc = T.campoCodigo, cur = ta.value.slice(0, ta.selectionStart).split('\n').length;
      if (cc) {          // o cursor só vale se está à vista; se você rolou o código sem clicar nele (cursor na linha 1), vale o que está na tela (um terço abaixo do topo)
        const pri = cc.linhaDoY(ta, ta.scrollTop), ult = cc.linhaDoY(ta, ta.scrollTop + ta.clientHeight - 20);
        const l = cur >= pri && cur <= ult ? cur : cc.linhaDoY(ta, ta.scrollTop + ta.clientHeight / 3);
        return { linha: l, bloco: blocoDaLinha(l) };
      }
      if (ta._cmFoco || document.activeElement === ta) return { linha: cur, bloco: blocoDaLinha(cur) };
    }
    let i = S.ed && S.ed.i !== undefined ? S.ed.i : -2;
    if (i < 0) {          // sem edição: o bloco no alto da área visível do Visual
      const topo = $('#centro').getBoundingClientRect().top + 60;
      const bl = [...document.querySelectorAll('#papel .bl[data-i]')].find(e => e.dataset.i !== '-1' && e.getBoundingClientRect().bottom > topo);
      i = bl ? +bl.dataset.i : 0;
    }
    return { bloco: i, linha: linhaDoBloco(i) };
  }
  /** sem SyncTeX: procura no texto do PDF uma sequência de 2–3 palavras do bloco (ou dos blocos vizinhos, se este só tem fórmulas) */
  function porTexto(pals, bloco) {
    const tentativa = i => {
      const b = S.doc.blocos[i]; if (!b) return null;
      const ws = plano(b.src).split(' ').filter(w => w.length > 1).slice(0, 40); if (ws.length < 2) return null;
      const fr = i / Math.max(1, S.doc.blocos.length);
      const paginas = pals.map(pg => pg.p.map(w => normaliza(w[4].normalize('NFKC'))));
      for (const n of [3, 2]) {
        const mapa = new Map();          // sequência -> onde aparece no PDF
        paginas.forEach((pw, pi) => { for (let k = 0; k + n <= pw.length; k++) { const ch = pw.slice(k, k + n).join(' '); if (!mapa.has(ch)) mapa.set(ch, []); mapa.get(ch).push([pi, k]); } });
        for (let k = 0; k + n <= ws.length; k++) {
          const ach = mapa.get(ws.slice(k, k + n).join(' ')); if (!ach) continue;
          let melhor = null, dm = 9;
          ach.forEach(([pi, kk]) => { const pg = pals[pi], d = Math.abs((pi + pg.p[kk][1] / pg.h) / pals.length - fr); if (d < dm) { dm = d; melhor = { n: pi + 1, fx: pg.p[kk][0] / pg.w, fy: pg.p[kk][1] / pg.h }; } });
          if (melhor) return melhor;
        }
      }
      return null;
    };
    for (const d of [0, -1, 1, -2, 2, -3, 3]) { const r = tentativa(bloco + d); if (r) return r; }
    return null;
  }
  /** para a compilação: o ponto em que se está, ou null se nem o Visual nem o TeX estão à vista */
  T.hooks.posicaoParaPdf = () => {
    if (!T.Dock.visivel('visual') && !T.Dock.visivel('tex')) return null;
    const p = posicaoAtual(), ta = $('#cod');
    if (p && !usaVisual() && T.Dock.visivel('tex')) p.noInicio = ta.scrollTop < 10 && ta.value.slice(0, ta.selectionStart).split('\n').length <= 1;
    return p;
  };
  function irNoPdf({ n, fx, fy }) {
    const wrap = $('#pdfwrap'), pg = $('#pdf-paginas').children[n - 1]; if (!pg) return;
    const wr = wrap.getBoundingClientRect(), pr = pg.getBoundingClientRect();
    wrap.scrollTop += pr.top - wr.top + fy * pr.height - wrap.clientHeight * 0.3;
    marca({ n, fx, fy });
  }
  /** opc.calado (depois de compilar): sem avisos; e repete o posicionamento quando as páginas ganham a altura certa, se ninguém rolou */
  async function mostrarNoPdf(posExt, opcoes) {
    const calado = !!(opcoes && opcoes.calado);
    const pos = (posExt && posExt.linha) ? posExt : posicaoAtual();          // posExt: ponto escolhido (menu do botão direito no Visual)
    if (!T.Dock.visivel('pdf')) T.Dock.abrir('pdf');          // só reorganiza as guias se o PDF ainda não está à vista
    if (T.ativaPdfDoc) await T.ativaPdfDoc();
    const f = T.pdfFonte(); let alvo = null;
    try {          // 1º: SyncTeX (rápido: a posição já vem como fração da página)
      const r = await (await fetch(`/api/pdf/ir?${f.q}&linha=${pos.linha}&tex=${encodeURIComponent(S.caminho || '')}`)).json();
      if (r.ok) alvo = { n: r.pagina, fx: r.fx, fy: r.fy };
      else if (r.erro === 'sem PDF') { if (!calado) T.aviso('Compile o documento (F5) para ter um PDF onde localizar.', 5000); return; }
    } catch (e) { /* cai para o texto */ }
    if (!alvo) {          // 2º: o texto do PDF (mais lento na primeira vez: é lido do PDF inteiro)
      if (!calado) T.aviso('Sem SyncTeX neste PDF: procurando pelo texto…', 2500);
      let pals = []; try { pals = await palavras(); } catch (e) { /* sem texto */ }
      alvo = pals.length ? porTexto(pals, pos.bloco) : null;
    }
    if (!alvo) { if (!calado) T.aviso('Não consegui achar esse trecho no PDF. Compile de novo (F5): o PDF pode estar desatualizado.', 6000); return; }
    irNoPdf(alvo);
    if (calado) {
      const wrap = $('#pdfwrap'); let st = wrap.scrollTop;
      [250, 900].forEach(ms => setTimeout(() => { if (Math.abs(wrap.scrollTop - st) > 2) return; const pg = $('#pdf-paginas').children[alvo.n - 1]; if (!pg) return; wrap.scrollTop += pg.getBoundingClientRect().top - wrap.getBoundingClientRect().top + alvo.fy * pg.getBoundingClientRect().height - wrap.clientHeight * 0.3; st = wrap.scrollTop; }, ms));
    }
  }
  T.hooks.mostrarNoPdf = mostrarNoPdf;
  T.hooks.irNoTex = irNoTex;
  T.hooks.irNoPdf = irNoPdf;          // pdf_links.js: link interno do PDF leva até a página e o ponto
  document.addEventListener('keydown', ev => { if (window.TexAtalhos && window.TexAtalhos.casa(ev, 'mostrarpdf')) { ev.preventDefault(); mostrarNoPdf(); } });
})();
