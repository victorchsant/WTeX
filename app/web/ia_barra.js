/* WTeX — barra de IA embaixo, nas quatro áreas (Documento, Biblioteca, Gráfico, Animação).
   Só aparece quando há uma IA pronta (chave ou modelo local). Nada é enviado sem clicar em Enviar, e nada muda sem clicar no botão de aplicar.
   Documento reaproveita a aba Ferramentas > IA (ia_ui.js: diferença, conferidor, aplicar). Nas outras áreas o material vai junto do pedido
   e a resposta vira código TikZ (Gráfico), elementos na linha do tempo (Animação) ou texto (Biblioteca). */
(function () {
  'use strict';
  const T = window.WTeX; if (!T || !window.TexIAUI) return;
  const esc = T.esc, IA = window.TexIAUI;
  const post = (acao, corpo) => T.post('/api/ia/' + acao, corpo || {}).catch(e => ({ ok: false, erro: e.message }));
  const AREAS = {
    documento: ['✎ Documento', 'Peça algo sobre o texto: “melhore este parágrafo”, “escreva a demonstração”…'],
    biblioteca: ['📚 Biblioteca', 'Pergunte sobre o que está na tela da Biblioteca: “resuma estes enunciados”, “de que depende o Teorema 5?”'],
    grafico: ['📈 Gráfico', 'Peça uma figura em TikZ: “um triângulo com as três alturas”, “deixe os eixos mais grossos”…'],
    animacao: ['🎞 Animação', 'Peça elementos para o vídeo: “um título e o gráfico de sen x com a área sob a curva”…'],
  };
  const area = () => (T.formatoAtual ? T.formatoAtual() : 'documento') || 'documento';

  const barra = document.createElement('div'); barra.id = 'iab'; barra.hidden = true;
  barra.innerHTML = `<div class="iab-det" id="iab-det" hidden><div class="iab-doc compacto" id="iab-doc"></div><div id="iab-out"></div></div>
    <div class="iab-linha"><span class="iab-area" id="iab-area"></span>
      <select id="iab-onde" class="campo" title="Que texto do documento vai junto"><option value="auto">Automático</option><option value="selecao">Seleção</option><option value="paragrafo">Parágrafo</option><option value="documento">Documento</option><option value="nada">Sem texto</option></select>
      <textarea id="iab-txt" class="campo" rows="1" spellcheck="false"></textarea>
      <button type="button" class="btn primary" id="iab-vai" title="Enviar (Enter; Shift+Enter quebra a linha)">▶ Enviar</button>
      <button type="button" class="btn sm" id="iab-mais" title="Mostrar ou esconder a resposta e os detalhes">▴ Detalhes</button>
      <button type="button" class="btn sm" id="iab-fecha" title="Recolher a barra">✕</button></div>
    <div class="iab-rodape small muted" id="iab-info"></div>`;
  const pilula = document.createElement('button'); pilula.type = 'button'; pilula.id = 'iab-pilula'; pilula.className = 'btn sm'; pilula.textContent = '🤖 IA'; pilula.title = 'Abrir a barra de IA'; pilula.hidden = true;
  document.body.append(barra, pilula);
  const $ = id => barra.querySelector('#' + id);
  const txt = $('iab-txt'), det = $('iab-det'), doc = $('iab-doc'), out = $('iab-out');

  let cfg = null, recolhida = !!(T.opc && T.opc.iaBarraRecolhida), job = null, timer = 0, areaDaResposta = '', completo = false;
  const pronta = () => !!(cfg && cfg.modelo && cfg.base_url && (cfg.tem_chave || !cfg.exige_chave));
  const ligada = () => !(T.opc && T.opc.iaBarra === false);
  const guarda = () => { if (T.opc) { T.opc.iaBarraRecolhida = recolhida; if (T.salvaOpc) T.salvaOpc(); } };

  function mede() { document.documentElement.style.setProperty('--iab-h', barra.hidden ? '0px' : barra.querySelector('.iab-linha').offsetHeight + barra.querySelector('.iab-rodape').offsetHeight + 14 + 'px'); }
  function mostra() {
    const ok = pronta() && ligada(), antes = barra.hidden;
    barra.hidden = !ok || recolhida; pilula.hidden = !ok || !recolhida;
    document.documentElement.classList.toggle('iab-on', !barra.hidden);
    mede(); if (antes !== barra.hidden) window.dispatchEvent(new Event('resize'));
  }
  function info() {
    if (!cfg) return;
    const onde = cfg.local_de_fato ? 'fica neste computador' : 'vai para ' + (cfg.servidor || cfg.base_url);
    $('iab-info').textContent = (cfg.modelo || '') + ' · o que você enviar ' + onde;
  }
  function areaMudou() {
    const a = area(); $('iab-area').textContent = AREAS[a][0]; txt.placeholder = AREAS[a][1];
    $('iab-onde').hidden = a !== 'documento'; doc.hidden = a !== 'documento';
    out.hidden = a === 'documento' || areaDaResposta !== a;
    $('iab-mais').textContent = det.hidden ? '▴ Detalhes' : '▾ Esconder';
  }
  async function recarrega() {
    const r = await post('config'); if (!r.ok) return;
    cfg = r.config; const p = (r.presets || []).find(x => x.id === cfg.preset) || {}; cfg.exige_chave = !!p.chave;
    info(); areaMudou(); mostra();
  }
  const abre = v => { det.hidden = !v; if (v && area() === 'documento') monta(); areaMudou(); };
  function monta() {          // a aba da IA, dentro da barra: compacta (só a resposta) ou completa
    if (!doc.querySelector('#ia-vai') || !IA.dono(doc)) IA.aba(doc, T.iaAjuda);
    if (!doc.querySelector('.iab-mais-doc')) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm iab-mais-doc';
      b.onclick = () => { completo = !completo; doc.classList.toggle('compacto', !completo); b.textContent = completo ? '− Menos opções' : '＋ Mais opções (o que será enviado, ações prontas, configuração)'; };
      doc.prepend(b); completo = !completo; b.onclick();
    }
  }

  /* ---------------------------------------------------------------- o que vai junto, por área */
  const quadroLR = () => { const f = document.querySelector('#p-animacao iframe.an-lr-if'); return f && f.offsetParent && f.contentWindow && f.contentWindow.LR && f.contentWindow.LR.ia ? f.contentWindow.LR.ia : null; };
  function textoDaBiblioteca() {
    const f = document.getElementById('bib-if'); if (!f || !f.src) return Promise.resolve(null);
    const origem = new URL(f.src).origin;
    return new Promise(res => {
      const fim = v => { window.removeEventListener('message', ouve); clearTimeout(t); res(v); };
      const ouve = ev => { if (ev.source === f.contentWindow && ev.origin === origem && ev.data && ev.data.tipo === 'wtex-ia-contexto') fim(String(ev.data.texto || '')); };
      const t = setTimeout(() => fim(null), 1500);
      window.addEventListener('message', ouve);
      f.contentWindow.postMessage({ tipo: 'wtex-ia-contexto-pedir' }, origem);
    });
  }
  const modoGrafico = () => { const b = [...document.querySelectorAll('#p-desenho [data-modo].on, #p-desenho [data-sub].on')]; return b.length ? (b[b.length - 1].dataset.modo || '') : ''; };
  async function material(a) {
    if (a === 'grafico') {
      if (!T.desenho) return { erro: 'Abra o Gráfico primeiro.' };
      const codigo = modoGrafico() === 'codigo' ? T.desenho.exporta('tikz') : (T.desenho.estado().formas.length ? T.desenho.gera().replace(/\n\s*% wtex-draw .*/, '') : T.desenho.exporta('tikz'));
      return { texto: String(codigo || '').slice(0, 60000) };
    }
    if (a === 'animacao') { const lr = quadroLR(); return lr ? { texto: lr.resumo() } : { erro: 'Abra o Editor de Vídeo (guia “Editor de Vídeo”, na Animação) para eu ver a linha do tempo.' }; }
    const t = await textoDaBiblioteca();
    return t == null ? { erro: 'Não consegui ler a tela da Biblioteca. Espere o TexAnalyst abrir (ou recarregue).' } : { texto: t.slice(0, 60000) };
  }

  /* ---------------------------------------------------------------- enviar e acompanhar (fora do Documento) */
  const diz = h => { out.innerHTML = h; out.hidden = false; det.hidden = false; areaMudou(); };
  async function envia() {
    const a = area(), pedido = txt.value.trim();
    if (!pedido) { txt.focus(); return; }
    if (a === 'documento') {
      areaDaResposta = a; det.hidden = false; monta(); areaMudou();
      let onde = $('iab-onde').value;
      if (onde === 'auto') onde = IA.temSelecao() ? 'selecao' : 'nada';
      IA.pedir(pedido, onde); return;
    }
    if (job) return;
    areaDaResposta = a; job = 'preparando';
    const m = await material(a);
    if (m.erro) { job = null; diz(`<div class="ferr-a">${esc(m.erro)}</div>`); return; }
    const corpo = { area: a, acao: 'pedido', escopo: m.texto.trim() ? 'trecho' : 'nada', texto: m.texto, pedido };
    const r = await post('iniciar', corpo);
    if (!r.ok) { job = null; diz(`<div class="ferr-e">${esc(r.erro)}</div>`); return; }
    job = r.id; diz('<div class="muted">⏳ pensando…</div><button type="button" class="btn sm" data-iab="para">■ Parar</button>');
    out.dataset.enviado = m.texto; acompanha(a, r.id, corpo);
  }
  async function acompanha(a, id, corpo) {
    clearTimeout(timer); if (job !== id) return;
    const r = await post('status', { id }); if (job !== id) return;
    if (r.ok && r.estado === 'rodando') { const d = out.querySelector('.muted'); if (d) d.textContent = '⏳ ' + r.atual + ' (' + r.segundos + 's)'; timer = setTimeout(() => acompanha(a, id, corpo), 900); return; }
    job = null;
    if (!r.ok || r.estado !== 'ok') { diz(`<div class="ferr-e">${esc(r.erro || (r.estado === 'cancelado' ? 'Cancelado.' : 'Falhou.'))}</div>`); return; }
    resultado(a, r.resultado, corpo);
  }
  let proposta = null;
  function resultado(a, r, corpo) {
    proposta = { a, r };
    const perigo = (r.checagem || []).some(i => i.nivel === 'perigo');
    let h = (r.checagem || []).map(i => `<div class="ia-chk ${i.nivel === 'aviso' ? 'ferr-a' : 'ferr-e'}">⚠ ${esc(i.msg)}</div>`).join('') + (r.nota ? `<div class="nota"><b>Nota da IA:</b> ${esc(r.nota)}</div>` : '');
    if (r.tipo === 'inserir' && a === 'grafico') h += `<textarea id="iab-cod" class="campo tr-txt" rows="7" spellcheck="false">${esc(r.texto)}</textarea><div class="cl-bt"><button type="button" class="btn primary" data-iab="tikz" ${perigo ? 'disabled' : ''}>Abrir como código TikZ</button><button type="button" class="btn sm" data-iab="copia">Copiar</button></div>`;
    else if (r.tipo === 'inserir' && a === 'animacao') {
      const lr = quadroLR(); let lista = null; try { lista = JSON.parse(r.texto); if (!Array.isArray(lista)) lista = lista.elementos; } catch (e) { lista = null; }
      const conf = lr && Array.isArray(lista) ? lr.confere(lista) : null;
      if (!conf) h += `<div class="ferr-e">A resposta não veio como lista de elementos.</div><pre class="ia-trecho">${esc(r.texto)}</pre>`;
      else {
        proposta.lista = lista;
        h += conf.bons.map(c => `<div class="iab-item">＋ <b>${esc(c.nome)}</b> · ${c.ini}s por ${c.dur}s <span class="muted">${esc(c.resumo)}</span></div>`).join('') + conf.recusados.map(m => `<div class="ferr-a small">⚠ ${esc(m)}</div>`).join('');
        h += `<div class="cl-bt"><button type="button" class="btn primary" data-iab="clipes" ${conf.bons.length ? '' : 'disabled'}>＋ Adicionar à linha do tempo</button></div>`;
      }
    } else h += `<div class="ia-resposta">${IA.respostaHTML(r.texto)}</div><div class="cl-bt"><button type="button" class="btn sm" data-iab="copia">Copiar resposta</button></div>`;
    h += `<details><summary class="small">O que foi enviado junto do pedido</summary><pre class="ia-trecho">${esc((corpo.texto || '(nada)').slice(0, 6000))}</pre></details>`;
    diz(h);
  }
  let tikzAntes = null;
  out.addEventListener('click', ev => {
    const b = ev.target.closest('[data-iab]'); if (!b) return; const k = b.dataset.iab;
    if (k === 'para') { const id = job; job = null; clearTimeout(timer); post('cancelar', { id }); diz('<div class="muted">Cancelado.</div>'); }
    else if (k === 'copia') { const t = out.querySelector('#iab-cod'); T.iaAjuda.copia(t ? t.value : proposta.r.texto); }
    else if (k === 'tikz') { tikzAntes = T.desenho.exporta('tikz'); T.desenho.importa('tikz', out.querySelector('#iab-cod').value); b.insertAdjacentHTML('afterend', '<button type="button" class="btn sm" data-iab="volta">↶ Voltar ao código anterior</button>'); b.disabled = true; }
    else if (k === 'volta') { T.desenho.importa('tikz', tikzAntes || ''); b.remove(); out.querySelector('[data-iab=tikz]').disabled = false; }
    else if (k === 'clipes') { const lr = quadroLR(); if (!lr) return; const n = lr.adiciona(proposta.lista); b.disabled = true; T.aviso(n + ' elemento(s) na linha do tempo (Ctrl+Z no editor desfaz).', 3500); }
  });

  $('iab-vai').onclick = envia;
  txt.onkeydown = ev => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); envia(); } };
  txt.oninput = () => { txt.style.height = 'auto'; txt.style.height = Math.min(txt.scrollHeight + 2, 110) + 'px'; mede(); };
  $('iab-mais').onclick = () => abre(det.hidden);
  $('iab-fecha').onclick = () => { recolhida = true; guarda(); mostra(); };
  pilula.onclick = () => { recolhida = false; guarda(); mostra(); txt.focus(); };
  new MutationObserver(() => { det.hidden = areaDaResposta !== area(); areaMudou(); }).observe(document.body, { attributes: true, attributeFilter: ['data-fmt'] });
  T.iaBarra = { recarrega, liga: v => { if (T.opc) { T.opc.iaBarra = v; if (T.salvaOpc) T.salvaOpc(); } if (v) recolhida = false; mostra(); }, ligada };
  recarrega();
})();
