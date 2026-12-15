/* WTeX — guia Pastas: árvore de uma pasta do computador; clicar abre o arquivo (.tex e textos numa guia de documento, PDF na guia PDF, imagem num visor).
   Rápida por construção: só lê do disco a pasta que você expande (cada uma uma vez, em cache), desenha uma única vez por mudança e só trabalha com a guia à vista. */
(function (T) {
  'use strict';
  const $ = s => document.querySelector(s), esc = T.esc;
  const ICONE = { geo: '📐', wfun: 'ƒ', w3d: '🧊', wsim: '🧪', wd3: '📦', wscn: '🧪', tikz: '🧩', py: '🐍', dir: '📁', tex: '📄', pdf: '📕', img: '🖼', txt: '📝', latex: '⚙', outro: '▫' };
  let raiz = T.ls.get('pastaRaiz', ''), todos = !!T.ls.get('pastaTodos', false), abertas = new Set(T.ls.get('pastaAbertas', []));
  const cache = new Map();          // pasta -> { itens, pai }
  const emCarga = new Map();        // pasta -> promessa (evita ler duas vezes)
  let montado = false, pendente = false, ativo = '', ultimoDoc = '';
  const chave = c => c.toLowerCase().replace(/\//g, '\\');
  const nomeDe = c => c.split(/[\\/]/).filter(Boolean).pop() || c;
  const guarda = () => { T.ls.set('pastaRaiz', raiz); T.ls.set('pastaTodos', todos); T.ls.set('pastaAbertas', [...abertas].slice(-200)); };

  function lePasta(c) {
    if (cache.has(c)) return Promise.resolve(cache.get(c));
    if (emCarga.has(c)) return emCarga.get(c);
    const p = T.api('/api/pasta?caminho=' + encodeURIComponent(c) + (todos ? '&todos=1' : '')).then(r => { cache.set(c, r); return r; }).catch(e => ({ erro: e.message || 'erro', itens: [], pai: '' })).finally(() => emCarga.delete(c));
    emCarga.set(c, p); return p;
  }
  const juntar = (a, b) => a.replace(/[\\/]+$/, '') + '\\' + b;

  /** HTML da árvore a partir do cache (o que não está carregado aparece como "…") */
  function linhas(c, nivel, out) {
    const d = cache.get(c); if (!d) { out.push(`<div class="pa-l pa-msg" style="--n:${nivel}">…</div>`); return; }
    if (d.erro) { out.push(`<div class="pa-l pa-msg" style="--n:${nivel}">${esc(d.erro)}</div>`); return; }
    if (!d.itens.length) out.push(`<div class="pa-l pa-msg" style="--n:${nivel}">(vazia)</div>`);
    const filtro = T.hooks.filtroPasta;
    for (const it of d.itens) {
      if (filtro && !it.dir && !filtro(it)) continue;
      const cam = juntar(c, it.nome);
      if (it.dir) {
        const ab = abertas.has(chave(cam));
        out.push(`<div class="pa-l pa-dir" style="--n:${nivel}" data-c="${esc(cam)}"><span class="pa-s">${ab ? '▾' : '▸'}</span>${ICONE.dir} <span class="pa-n">${esc(it.nome)}</span></div>`);
        if (ab) linhas(cam, nivel + 1, out);
      } else {
        const kb = it.tam >= 1048576 ? (it.tam / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(it.tam / 1024)) + ' KB';
        out.push(`<div class="pa-l pa-arq pa-${it.tipo}${chave(cam) === ativo ? ' pa-ativo' : ''}" style="--n:${nivel}" data-c="${esc(cam)}" data-t="${it.tipo}" title="${esc(cam)} · ${kb}"><span class="pa-s"></span>${ICONE[it.tipo] || ICONE.outro} <span class="pa-n">${esc(it.nome)}</span></div>`);
      }
    }
  }
  function desenha() {
    const lista = $('#pa-lista'); if (!lista) return;
    $('#pa-raiz').textContent = raiz || 'Nenhuma pasta escolhida'; $('#pa-raiz').title = raiz;
    $('#pa-sobe').disabled = !raiz; $('#pa-todos').checked = todos;
    if (!raiz) { lista.innerHTML = '<div class="pa-vazio muted small">Escolha uma pasta (📂) ou use ⌂ para a pasta do documento aberto.</div>'; return; }
    const out = []; linhas(raiz, 0, out); lista.innerHTML = out.join('');
  }
  /** garante que a raiz e as pastas expandidas estão carregadas (em paralelo) e desenha */
  async function atualiza() {
    if (!raiz) { desenha(); return; }
    let nivel = [raiz];          // carrega só as pastas expandidas, nível a nível, cada nível em paralelo
    while (nivel.length) {
      const rs = await Promise.all(nivel.map(lePasta)), prox = [];
      rs.forEach((r, k) => (r.itens || []).forEach(it => { if (!it.dir) return; const cam = juntar(nivel[k], it.nome); if (abertas.has(chave(cam))) prox.push(cam); }));
      nivel = prox;
    }
    desenha();
  }
  function defineRaiz(c) { if (!c) return; raiz = c; cache.clear(); abertas = new Set(); guarda(); atualiza(); }
  /** a guia acompanha o documento em uso: mudou de documento (ou de arquivo do formato), a árvore passa a mostrar a pasta dele e marca o arquivo */
  function segue(forca) {
    const c = (T.hooks.caminhoDoFormato && T.hooks.caminhoDoFormato()) || (T.formatoAtual && T.formatoAtual() !== 'documento' ? '' : T.S.caminho);
    if (!c) return;
    if (!forca && chave(c) === ultimoDoc) return;
    ultimoDoc = chave(c); ativo = ultimoDoc;
    const pasta = c.replace(/[\\/][^\\/]*$/, '');
    const dentro = raiz && (chave(pasta) === chave(raiz) || chave(pasta).startsWith(chave(raiz).replace(/\\+$/, '') + '\\'));
    if (!dentro) { defineRaiz(pasta); return; }          // arquivo de outra pasta: a árvore passa a ser a dele
    let p = pasta; const antes = abertas.size;          // dentro da pasta mostrada: abre os níveis até ele
    while (chave(p) !== chave(raiz) && p.length > raiz.length) { abertas.add(chave(p)); p = p.replace(/[\\/][^\\/]*$/, ''); }
    if (abertas.size !== antes) guarda();
    if (T.Dock.visivel('pastas') || document.body.dataset.fmt !== 'documento') atualiza(); else desenha();
  }
  function pastaDoDocumento() { const c = (T.hooks.caminhoDoFormato && T.hooks.caminhoDoFormato()) || T.S.caminho; return c ? c.replace(/[\\/][^\\/]*$/, '') : ''; }

  /* ---- abrir o que foi clicado ---- */
  async function abreTexto(c) {
    await T.abrirCaminho(c);
    if (T.Dock.aberto && !T.Dock.visivel('tex')) T.Dock.abrir('tex');          // arquivo que não é LaTeX de fato (log, aux, txt…): vai direto para o código
  }
  function visor(caminhos) {
    const lista = [].concat(caminhos); if (!lista.length) return;
    document.querySelectorAll('.pa-visor').forEach(v => v.querySelector('[data-x]').click());
    const f = document.createElement('div'); f.className = 'pa-visor'; f.tabIndex = -1;
    const varias = lista.length > 1;
    f.innerHTML = `<div class="pa-vt">${varias ? '<button type="button" class="btn sm" data-i="-1" title="Anterior (←)">‹</button><span class="muted small" data-n></span><button type="button" class="btn sm" data-i="1" title="Próxima (→)">›</button>' : ''}<b data-nome></b><span class="muted small"> roda do mouse = zoom · arraste = mover · Esc fecha</span><button type="button" class="btn sm" data-x>Fechar</button></div><div class="pa-vc"></div>`;
    const cont = f.querySelector('.pa-vc'); let k = 0, z = 1, x = 0, y = 0, d = null, im = null;
    const aplica = () => { if (im) im.style.transform = `translate(${x}px, ${y}px) scale(${z})`; };
    function mostraImagem(i) {
      k = (i + lista.length) % lista.length; const c = lista[k]; z = 1; x = y = 0;
      f.querySelector('[data-nome]').textContent = nomeDe(c); const n = f.querySelector('[data-n]'); if (n) n.textContent = `${k + 1} de ${lista.length}`;
      im = document.createElement('img'); im.alt = nomeDe(c); im.draggable = false;
      im.onerror = () => { cont.innerHTML = '<p class="muted">Não consegui mostrar esta imagem.</p>'; };
      im.src = '/api/imagem?caminho=' + encodeURIComponent(c) + '&arquivo=' + encodeURIComponent(c);
      cont.innerHTML = ''; cont.appendChild(im);
    }
    cont.addEventListener('wheel', ev => { ev.preventDefault(); z = Math.max(0.1, Math.min(12, z * (ev.deltaY < 0 ? 1.15 : 1 / 1.15))); aplica(); }, { passive: false });
    cont.addEventListener('pointerdown', ev => { d = { px: ev.clientX - x, py: ev.clientY - y }; cont.setPointerCapture(ev.pointerId); });
    cont.addEventListener('pointermove', ev => { if (!d) return; x = ev.clientX - d.px; y = ev.clientY - d.py; aplica(); });
    cont.addEventListener('pointerup', () => { d = null; });
    cont.addEventListener('dblclick', () => { z = 1; x = y = 0; aplica(); });
    const fecha = () => { f.remove(); document.removeEventListener('keydown', tecla, true); };
    const tecla = ev => {
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(); }
      else if (varias && (ev.key === 'ArrowLeft' || ev.key === 'ArrowRight')) { ev.preventDefault(); ev.stopPropagation(); mostraImagem(k + (ev.key === 'ArrowRight' ? 1 : -1)); }
    };
    f.addEventListener('click', ev => { const s = ev.target.closest('[data-i]'); if (s) mostraImagem(k + +s.dataset.i); else if (ev.target === f || ev.target.closest('[data-x]')) fecha(); });
    document.addEventListener('keydown', tecla, true); document.body.appendChild(f); mostraImagem(0); f.focus();
  }
  function clique(ev) {
    const l = ev.target.closest('.pa-l[data-c]'); if (!l) return;
    const c = l.dataset.c;
    if (l.classList.contains('pa-dir')) {
      const k = chave(c); if (abertas.has(k)) abertas.delete(k); else abertas.add(k);
      guarda();
      if (abertas.has(k) && !cache.has(c)) { l.querySelector('.pa-s').textContent = '…'; lePasta(c).then(desenha); } else desenha();
      return;
    }
    const t = l.dataset.t;
    if (T.hooks.abrirDaPasta && T.hooks.abrirDaPasta(c, t)) return;          // formatos Gráfico/Animação têm as próprias guias de arquivos
    if (t === 'pdf') T.abrePdfs([c]);
    else if (t === 'img') visor(c);
    else abreTexto(c).catch(() => {});
  }

  function monta() {
    if (montado) return; montado = true;
    const p = $('#p-pastas'); if (!p) return;
    $('#pa-lista').addEventListener('click', clique);
    $('#pa-escolher').onclick = async () => {
      try { const r = await T.post('/api/dialogo', { tipo: 'pasta', pasta: raiz || pastaDoDocumento() }); if (r.caminho) defineRaiz(r.caminho); } catch (e) { T.aviso('Erro: ' + e.message); }
    };
    $('#pa-doc').onclick = () => { const c = pastaDoDocumento(); if (c) defineRaiz(c); else T.aviso('O documento ainda não tem pasta (salve-o primeiro).', 3500); };
    $('#pa-sobe').onclick = async () => { const d = cache.get(raiz) || await lePasta(raiz); if (d.pai) defineRaiz(d.pai); };
    $('#pa-atualiza').onclick = () => { cache.clear(); atualiza(); };
    $('#pa-todos').onchange = ev => { todos = ev.target.checked; guarda(); cache.clear(); atualiza(); };
  }
  /** chamado quando a guia aparece: lê a pasta só nessa hora */
  function mostra() {
    monta();
    if (!raiz) { const c = pastaDoDocumento(); if (c) { raiz = c; guarda(); } }
    segue(true);
    if (pendente) return; pendente = true;
    atualiza().finally(() => { pendente = false; });
  }
  const antes = T.hooks.aoMudarGuias;
  T.hooks.aoMudarGuias = () => { if (antes) antes(); if (T.Dock.visivel('pastas')) { if (!montado || !$('#pa-lista').children.length) mostra(); } };
  const antesModo = T.hooks.aoMudarModo;          // chamado a cada atualização do título: só age quando o documento mudou
  T.hooks.aoMudarModo = (...a) => { if (antesModo) antesModo(...a); if (montado) segue(false); };
  T.pastas = { defineRaiz, atualiza, mostra, redesenha: desenha, raiz: () => raiz, segue, visor };
})(window.WTeX);
