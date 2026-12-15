/* WTeX — janela "🏛 Modelos de instituições": teses, dissertações e trabalhos de universidades do Brasil, EUA, Inglaterra, França e Rússia.
   O catálogo e o download ficam no servidor (modelos_inst.py); aqui só se escolhe, se informa a pasta e se abre o arquivo principal. */
(function (T) {
  'use strict';
  const esc = T.esc;
  let pop = null, lista = [], pais = 'todos', busca = '', sel = null, msg = '';
  const PAISES = [['todos', 'Todos'], ['BR', '🇧🇷 Brasil'], ['US', '🇺🇸 EUA'], ['UK', '🇬🇧 Inglaterra'], ['FR', '🇫🇷 França'], ['RU', '🇷🇺 Rússia']];
  const SIT = { oficial: ['Oficial', 'sit-of'], adotado: ['Padrão adotado', 'sit-ad'], comunitario: ['Comunitário', 'sit-co'] };
  const fecha = () => { if (pop) { pop.remove(); pop = null; } document.removeEventListener('keydown', tecla, true); };
  const tecla = ev => { if (ev.key === 'Escape' && pop && !document.querySelector('.wm-fundo')) { ev.stopPropagation(); fecha(); } };

  async function abre() {
    if (pop) return;
    pop = document.createElement('div'); pop.className = 'pop mi-pop';
    pop.innerHTML = '<div class="cab"><b>🏛 Modelos de instituições</b><span class="muted">teses, dissertações, artigos e slides oficiais ou adotados</span><span class="grow"></span><button class="btn sm" data-a="fecha">Fechar</button></div>'
      + '<div class="mi-filtro"></div><div class="mi-corpo"><div class="mi-lista"></div><div class="mi-ficha"></div></div>';
    document.body.appendChild(pop);
    pop.style.left = Math.max(8, (innerWidth - Math.min(980, innerWidth * .95)) / 2) + 'px'; pop.style.top = '50px';
    const cab = pop.querySelector('.cab'); let arr = null;
    cab.addEventListener('pointerdown', ev => { if (ev.target.closest('button')) return; const r = pop.getBoundingClientRect(); arr = [ev.clientX - r.left, ev.clientY - r.top]; cab.setPointerCapture(ev.pointerId); });
    cab.addEventListener('pointermove', ev => { if (arr) { pop.style.left = Math.max(0, ev.clientX - arr[0]) + 'px'; pop.style.top = Math.max(0, ev.clientY - arr[1]) + 'px'; } });
    cab.addEventListener('pointerup', () => { arr = null; });
    pop.addEventListener('click', clique);
    pop.addEventListener('input', ev => { if (ev.target.classList.contains('mi-busca')) { busca = ev.target.value; desenhaLista(); } });
    document.addEventListener('keydown', tecla, true);
    try { const r = await fetch('/api/modelos/lista'); lista = (await r.json()).modelos || []; } catch (e) { lista = []; }
    if (!sel && lista.length) sel = lista[0].id;
    desenha();
  }

  const W = () => window.WModelos, CHAVE = 'instituicoes';
  const PRONTAS = PAISES.slice(1).map(p => p[1]), nomePais = k => (PAISES.find(p => p[0] === k) || [0, k])[1];
  let dados = null;
  const le = () => {
    dados = W().prepara(CHAVE, PRONTAS, lista, m => nomePais(m.pais));
    dados.itens.forEach(m => { if (m._meu) Object.assign(m, { instituicao: 'Meu modelo', descricao: m.desc || '' }); });
    if (pais !== 'todos' && !dados.abas.includes(pais)) pais = 'todos';
  };
  const visiveis = () => dados.itens.filter(m => (pais === 'todos' || dados.naAba(m, pais))
    && (!busca || (m.nome + ' ' + m.instituicao + ' ' + m.descricao).toLowerCase().includes(busca.toLowerCase())));

  function desenha() {
    if (!pop) return;
    le();
    pop.querySelector('.mi-filtro').innerHTML = [['todos', 'Todos']].concat(dados.abas.map(n => [n, n])).map(([k, n]) => `<button type="button" class="nv-chip${k === pais ? ' on' : ''}" data-pais="${esc(k)}">${esc(n)}</button>`).join('')
      + `<input class="mi-busca" placeholder="Buscar (USP, MIT, tese…)" value="${esc(busca)}">` + W().botoes();
    desenhaLista(); desenhaFicha();
  }
  function desenhaLista() {
    if (!pop) return;
    const v = visiveis();
    pop.querySelector('.mi-lista').innerHTML = v.map(m => `<button type="button" class="mi-item${m.id === sel ? ' sel' : ''}" data-id="${esc(m.id)}" style="position:relative"><b>${esc(m.nome)}</b>`
      + `<span class="muted">${esc(m.instituicao)}</span>${m._meu ? '' : `<span class="mi-sit ${SIT[m.situacao][1]}">${SIT[m.situacao][0]}</span>`}${W().botaoMais(m.id)}</button>`).join('') || '<div class="muted" style="padding:10px">Nenhum modelo com esse filtro.</div>';
  }
  function desenhaFicha() {
    const m = dados.itens.find(x => x.id === sel), f = pop.querySelector('.mi-ficha');
    if (!m) { f.innerHTML = ''; return; }
    if (m._meu) { f.innerHTML = `<h3>${esc(m.nome)}</h3><p>${esc(m.descricao)}</p><p class="muted">Modelo seu, do arquivo .${esc(m.ext)}. Abre como documento novo; imagens e arquivos .cls ou .sty não vão junto.</p><pre class="ia-trecho">${esc(m.conteudo.slice(0, 1200))}</pre><button class="btn mi-cria" data-a="usa">Abrir como documento novo</button>`; return; }
    const link = (u, t) => u ? `<a href="#" data-url="${esc(u)}">${esc(t)}</a>` : '';
    const linhas = [['Instituição', m.instituicao], ['Idioma', m.idioma], ['Situação', SIT[m.situacao][0]], ['Compilar com', (m.motor || '') + (m.bibliografia ? ' + ' + m.bibliografia : '')],
      ['Vários arquivos', m.multiarquivo ? 'sim (capítulos com \\input/\\include — clique direito abre cada parte)' : 'não'], ['Licença', m.licenca || '—']];
    f.innerHTML = `<h3>${esc(m.nome)}</h3><p>${esc(m.descricao)}</p>`
      + '<table class="mi-tab">' + linhas.map(([a, b]) => `<tr><th>${a}</th><td>${esc(b)}</td></tr>`).join('') + '</table>'
      + (m.avisos || []).map(a => `<p class="mi-aviso">⚠ ${esc(a)}</p>`).join('')
      + (m.situacao === 'comunitario' ? '<p class="mi-aviso">⚠ Modelo não oficial: confira com o regulamento da sua pós-graduação.</p>' : '')
      + `<p>${link(m.pagina, 'Página do modelo')} ${link(m.norma, ' · Norma da instituição')}</p>`
      + (m.so_link ? `<p>Este modelo só é distribuído pelo site da instituição: abra a página, baixe o .zip, extraia e abra o .tex no WTeX (Ctrl+O).</p><button class="btn" data-url="${esc(m.fonte.url)}">Abrir a página de download</button>`
        : `<p class="muted">Os arquivos são baixados da fonte agora${m.em_cache ? ' (já estão em cache neste computador)' : ''}; nada vem junto com o WTeX.</p><button class="btn mi-cria" data-a="cria">Criar projeto…</button>`)
      + `<div class="mi-msg">${esc(msg)}</div>`;
  }

  async function clique(ev) {
    const t = ev.target;
    const url = t.closest('[data-url]');
    if (url) { ev.preventDefault(); T.post('/api/modelos/pagina', { url: url.dataset.url }); return; }
    const mais = t.closest('[data-wm-mais]'); if (mais) return W().menu(CHAVE, PRONTAS, dados.itens.find(m => m.id === mais.dataset.wmMais), pais, desenha);
    const wm = t.closest('[data-wm]');
    if (wm) return wm.dataset.wm === 'abas' ? W().organizar(CHAVE, PRONTAS, desenha) : W().adicionar(CHAVE, { prontas: PRONTAS, accept: '.tex', aba: pais }, u => { pais = u.aba; sel = u.id; busca = ''; desenha(); });
    const b = t.closest('[data-a],[data-pais],.mi-item'); if (!b) return;
    if (b.dataset.a === 'usa') { const u = dados.itens.find(m => m.id === sel); fecha(); T.novoDeTexto(u.conteudo, u.nome); return; }
    if (b.dataset.a === 'fecha') return fecha();
    if (b.dataset.pais) { pais = b.dataset.pais; return desenha(); }
    if (b.classList.contains('mi-item')) { sel = b.dataset.id; msg = ''; desenhaLista(); return desenhaFicha(); }
    if (b.dataset.a === 'cria') {
      const d = await T.post('/api/dialogo', { tipo: 'pasta', salvar: false });
      if (!d || !d.caminho) return;
      msg = 'Baixando e montando o projeto…'; desenhaFicha();
      const r = await T.post('/api/modelos/criar', { id: sel, pasta: d.caminho });
      if (!r.ok) { msg = '✗ ' + r.erro; return pop && desenhaFicha(); }
      fecha(); T.aviso('Projeto criado em ' + r.pasta, 4000);
      T.abrirCaminho(r.principal);
    }
  }
  T.modelosInst = { abre };
})(window.WTeX);
