/* WTeX — formatos de trabalho (ao lado do menu ☰): Documento, Gráfico e Animação.
   Documento = o WTeX de sempre (Estrutura, Visual/TeX, PDF…).
   Gráfico = Wgeometry em tela cheia, com guias de arquivos próprias (.wgeo = desenho, .tikz = código TikZ, .py = matplotlib) e a guia Pastas.
   Animação = LRender em tela cheia (vídeo dos slides .tex/.pdf e, depois, animações HTML/Manim), com guias de arquivos próprias e a guia Pastas.
   Nos dois últimos não aparecem Estrutura/PDF/Compilar: o espaço todo é do trabalho. */
(function (T) {
  'use strict';
  const esc = T.esc;
  const FORMATOS = [['biblioteca', 'Biblioteca', 'TexAnalyst: biblioteca de artigos, enunciados, relações, diagramas e construtor de documentos (Ctrl+Alt+4)'],
    ['documento', 'Documento', 'O WTeX de sempre: editar o documento (Visual, Híbrido, TeX) com Estrutura e PDF'],
    ['grafico', 'Gráfico', 'Wgeometry: desenhos, diagramas, TikZ e matplotlib em tela cheia (Ctrl+Alt+2)'],
    ['animacao', 'Animação', 'LRender: vídeo dos slides (beamer) com narração e, em breve, animações HTML e Manim (Ctrl+Alt+3)']];
  const PAINEL = { grafico: 'p-desenho', animacao: 'p-animacao', biblioteca: 'p-biblioteca' };
  const ATALHO_FMT = ['documento', 'grafico', 'animacao', 'biblioteca'];          // Ctrl+Alt+1…4 (a Biblioteca fica antes do Documento na barra, mas os atalhos antigos continuam)
  const ls = { get(k, d) { try { const v = localStorage.getItem('wtex_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('wtex_' + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } } };
  const post = (u, b) => T.post(u, b || {});
  const norm = c => String(c || '').replace(/\\/g, '/').toLowerCase();
  const nomeDe = c => String(c || '').split(/[\\/]/).filter(Boolean).pop() || '';
  let atual = 'documento', larLat = ls.get('fmtLat', 250), latAberta = ls.get('fmtLatAberta', true);

  /* ---------------------------------------------------------------- estrutura da tela */
  const corpo = document.getElementById('corpo'), pecas = document.getElementById('pecas'), docsAbas = document.getElementById('docs-abas');
  const tela = document.createElement('div'); tela.id = 'fmt-tela'; tela.hidden = true;
  tela.innerHTML = '<div id="fmt-lat"></div><div id="fmt-div" title="Arraste para ajustar a largura (duplo clique restaura)"></div><div id="fmt-main"></div>';
  corpo.parentNode.insertBefore(tela, corpo.nextSibling);
  const lat = tela.querySelector('#fmt-lat'), main = tela.querySelector('#fmt-main'), div = tela.querySelector('#fmt-div');
  const barra = document.createElement('div'); barra.id = 'fmt-abas'; barra.hidden = true; docsAbas.parentNode.insertBefore(barra, docsAbas.nextSibling);
  /** seta que esconde/mostra a guia Pastas (mesmo visual das setas das laterais do Documento) */
  const setaLat = () => {
    tela.querySelectorAll('.lado-seta').forEach(b => b.remove());
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lado-seta esq' + (latAberta ? '' : ' borda'); b.dataset.lado = 'esq';
    b.title = (latAberta ? 'Ocultar' : 'Mostrar') + ' a guia Pastas'; b.textContent = latAberta ? '‹' : '›';
    b.onpointerdown = ev => ev.stopPropagation();
    b.onclick = () => { latAberta = !latAberta; ls.set('fmtLatAberta', latAberta); aplicaLat(); window.dispatchEvent(new Event('resize')); };
    (latAberta ? div : main).appendChild(b);
  };
  const aplicaLat = () => { tela.style.setProperty('--fmt-lat', (latAberta ? larLat : 0) + 'px'); div.hidden = !latAberta; lat.hidden = !latAberta; setaLat(); };
  div.addEventListener('pointerdown', ev => {
    ev.preventDefault(); div.setPointerCapture(ev.pointerId); const x0 = ev.clientX, v0 = larLat; div.classList.add('on');
    const mv = e => { larLat = Math.max(160, Math.min(560, v0 + e.clientX - x0)); aplicaLat(); };
    const up = () => { div.classList.remove('on'); div.removeEventListener('pointermove', mv); div.removeEventListener('pointerup', up); ls.set('fmtLat', larLat); };
    div.addEventListener('pointermove', mv); div.addEventListener('pointerup', up);
  });
  div.addEventListener('dblclick', () => { larLat = 250; aplicaLat(); ls.set('fmtLat', larLat); });

  const seg = document.createElement('div'); seg.className = 'fmt-seg'; seg.setAttribute('role', 'tablist');
  seg.innerHTML = FORMATOS.map(([k, n, t]) => `<button type="button" role="tab" data-fmt="${k}" title="${t}">${n}</button>`).join('');
  const menu = document.querySelector('.menu-wrap'); menu.parentNode.insertBefore(seg, menu.nextSibling);
  seg.addEventListener('click', ev => { const b = ev.target.closest('[data-fmt]'); if (b) aplica(b.dataset.fmt); });

  /* ---------------------------------------------------------------- guias de arquivos de cada formato */
  const EXT_GRAFICO = { wgeo: 'Desenho', tikz: 'Código TikZ', py: 'Python', wfun: 'Funções e geometria', w3d: '3D', wsim: 'Simulação', wd3: 'Desenho 3D', wscn: 'Cena de simulação' };
  const INICIAL = { wgeo: JSON.stringify({ v: 1, formas: [] }), tikz: '\\begin{tikzpicture}\n  \\draw[->] (0,0) -- (3,2);\n\\end{tikzpicture}\n', wfun: '', w3d: '', wsim: '', wd3: '', wscn: '', py: 'print("Olá, mundo!")\n' };
  const ICONE = { wgeo: '📐', wfun: 'ƒ', w3d: '🧊', wsim: '🧪', wd3: '📦', wscn: '🧪', tikz: '🧩', py: '🐍', tex: '📄', pdf: '📕' };
  const estado = { grafico: { lista: [], ativo: -1 }, animacao: { lista: [], ativo: -1 } };
  const tipoDe = c => (/\.([A-Za-z0-9]+)$/.exec(c) || [, ''])[1].toLowerCase();
  let seq = 1;

  function persiste(f) {
    const e = estado[f];
    ls.set('abas_' + f, { ativo: e.ativo, lista: e.lista.map(a => ({ caminho: a.caminho, nome: a.nome, tipo: a.tipo, salvo: a.salvo, conteudo: f === 'grafico' && (!a.caminho || a.conteudo !== a.salvo) ? a.conteudo : undefined })) });
  }
  const sujo = a => atual === 'grafico' && a.conteudo !== a.salvo;
  function desenhaAbas() {
    barra.hidden = true;          // por enquanto os formatos Gráfico/Animação não mostram guias de arquivos (abrir/trocar é pela guia Pastas); o código da barra fica para depois
    if (atual === 'documento' || true) return;
    const e = estado[atual];
    barra.hidden = false;
    barra.innerHTML = `<button type="button" class="fmt-ab-pastas${latAberta ? ' on' : ''}" data-fa="lat" title="Mostrar/ocultar a guia Pastas">📁</button>`
      + e.lista.map((a, i) => `<div class="fmt-ab${i === e.ativo ? ' on' : ''}" data-i="${i}" title="${esc(a.caminho || 'ainda não salvo')}"><span>${ICONE[a.tipo] || '📄'} ${esc(a.nome)}</span>${sujo(a) ? '<b class="fmt-sj" title="alterações não salvas">●</b>' : ''}<button type="button" class="fmt-x" data-fa="x" data-i="${i}" title="Fechar">×</button></div>`).join('')
      + '<button type="button" class="fmt-mais" data-fa="mais" title="Novo ou abrir arquivo">＋</button>';
  }

  const GR = {          // Wgeometry
    async novo(tipo) { if (!(await antes(tipo))) return; const n = estado.grafico.lista.filter(a => a.tipo === tipo).length + seq++; adiciona('grafico', { caminho: '', nome: 'Sem título ' + n + '.' + tipo, tipo, conteudo: INICIAL[tipo], salvo: null }); },
    async abre(c) {
      const t = tipoDe(c); if (!EXT_GRAFICO[t]) { T.aviso('Tipo não suportado no Gráfico: .' + t, 3500); return false; }
      const acha = () => estado.grafico.lista.findIndex(a => norm(a.caminho) === norm(c));
      if (acha() >= 0 && acha() === estado.grafico.ativo) return true;
      if (!(await antes(t))) return false;
      const i = acha(); if (i >= 0) { troca('grafico', i); return true; }
      const r = await T.api('/api/grafico/arquivo?caminho=' + encodeURIComponent(c)).catch(e => ({ erro: e.message }));
      if (r.erro) { T.aviso('Não consegui abrir: ' + r.erro, 4500); return false; }
      adiciona('grafico', { caminho: c, nome: nomeDe(c), tipo: t, conteudo: r.texto, salvo: r.texto }); return true;
    },
    async salvar(salvaComo) {
      const e = estado.grafico; let a = e.lista[e.ativo];
      if (!a) { const t = tipoAtual(); if (!t) return false; a = { caminho: '', nome: 'Sem título.' + t, tipo: t, conteudo: '', salvo: null }; e.lista.push(a); e.ativo = e.lista.length - 1; }
      a.conteudo = T.desenho.exporta(a.tipo);
      let cam = a.caminho;
      if (!cam || salvaComo) {
        const pasta = (T.pastas && T.pastas.raiz && T.pastas.raiz()) || (T.S.caminho ? T.S.caminho.replace(/[\\/][^\\/]*$/, '') : '');
        const d = await post('/api/dialogo', { salvar: true, pasta, nome: a.caminho ? a.nome : a.nome, tipo: a.tipo }).catch(() => ({}));
        if (!d.caminho) return false; cam = d.caminho; if (tipoDe(cam) !== a.tipo) cam += '.' + a.tipo;
      }
      const r = await post('/api/grafico/arquivo', { caminho: cam, texto: a.conteudo });
      if (r.erro) { T.aviso('Não consegui salvar: ' + r.erro, 5000); return false; }
      a.caminho = cam; a.nome = nomeDe(cam); a.salvo = a.conteudo; persiste('grafico'); desenhaAbas(); if (T.pastas) T.pastas.atualiza();
      atualizaBarraGr(); T.aviso('Salvo: ' + a.nome, 2200); return true;
    },
    abrirDialogo: async () => { const d = await post('/api/dialogo', { salvar: false, tipo: 'grafico', pasta: (T.pastas && T.pastas.raiz && T.pastas.raiz()) || '' }).catch(() => ({})); for (const c of (d.caminhos || [])) await GR.abre(c); }
  };
  const AN = {          // LRender
    novo() { },
    async abre(c) {
      const t = tipoDe(c); if (t !== 'tex' && t !== 'pdf') { T.aviso('Use um .tex (beamer) ou um .pdf.', 3500); return false; }
      const i = estado.animacao.lista.findIndex(a => norm(a.caminho) === norm(c)); if (i >= 0) { troca('animacao', i); return true; }
      adiciona('animacao', { caminho: c, nome: nomeDe(c), tipo: t }); return true;
    },
    abrirDialogo: async () => { const d = await post('/api/dialogo', { salvar: false, tipo: 'animacao', pasta: (T.pastas && T.pastas.raiz && T.pastas.raiz()) || '' }).catch(() => ({})); for (const c of (d.caminhos || [])) await AN.abre(c); },
    async dosArtigo() {
      const tex = T.textoCompleto(); if (!T.S.caminho) return T.aviso('Salve o artigo primeiro: os slides ficam ao lado dele.', 5000);
      const r = await T.converteDoc(tex, 'para_beamer', { notas: true });
      if (!r.ok) return T.aviso(r.erro || 'Não consegui converter.', 6000);
      const cam = T.S.caminho.replace(/\.tex$/i, '') + '_slides.tex';
      const s = await T.post('/api/salvar', { caminho: cam, texto: r.texto, forcar: true }); if (s && s.erro) return T.aviso(s.erro, 5000);
      if (T.pastas) T.pastas.atualiza(); await AN.abre(cam); T.aviso('Slides criados do artigo (%d quadros): %s. As falas são rascunhos em \\note{…}: edite e gere o vídeo.'.replace('%d', r.quadros).replace('%s', cam.replace(/^.*[\\/]/, '')), 7000);
    },
    usaDocumento() { if (T.S.caminho && /\.(tex|pdf)$/i.test(T.S.caminho)) AN.abre(T.S.caminho); else T.aviso('O documento aberto ainda não foi salvo.', 3500); },
    salvar() { T.aviso('O projeto de vídeo é salvo sozinho.', 2000); }
  };
  GR.novoModelo = async (tipo, nome, conteudo) => { if (!(await antes(tipo))) return; adiciona('grafico', { caminho: '', nome: nome.replace(/[\\/:*?"<>|]/g, '') + '.' + tipo, tipo, conteudo, salvo: null }); };
  T.grafico = { novoModelo: GR.novoModelo, antes: tipo => antes(tipo) };
  T.animacaoArq = { abre: c => AN.abre(c) };
  const DRV = { grafico: GR, animacao: AN };

  /* ---------------------------------------------------------------- arquivo do Gráfico: barra, salvamento automático e perguntas antes de substituir */
  const autoLigado = () => ls.get('grAuto', true) !== false;
  const TIPO_DO_MODO = { desenhar: 'wgeo', codigo: 'tikz', py: 'py', funcoes: 'wfun', tresd: 'w3d', sim: 'wsim', d3: 'wd3', scn2: 'wscn', scn3: 'wscn' };
  const tipoAtual = () => (T.desenho && TIPO_DO_MODO[T.desenho.modoAtual()]) || '';
  const limpo = {};          // o que cada editor mostrava antes de você mexer
  let descartado = '';
  const conteudoDe = t => { try { return T.desenho.exporta(t) || ''; } catch (e) { return ''; } };
  /** há trabalho não salvo na guia atual? */
  function mudou(a) {
    const x = conteudoDe(a.tipo);
    if (a.salvo != null && x === a.salvo) return false;
    if (a.base !== undefined && x === a.base) return false;          // aberto e não mexido
    return x !== INICIAL[a.tipo] && !!x;
  }
  /** há algo no editor do tipo `t` que não pertence a nenhuma guia e seria substituído? */
  function solto(t) {
    const x = conteudoDe(t);
    if (!x || x === descartado || x === INICIAL[t] || x === limpo[t]) return false;
    if (t === 'wgeo' && !T.desenho.estado().formas.length) return false;
    return !estado.grafico.lista.some(a => a.tipo === t && (a.conteudo === x || a.salvo === x || a.base === x));
  }
  const perguntaSalvar = nome => window.WModelos.pergunta('Salvar antes de continuar?', '“' + nome + '” tem alterações que ainda não foram salvas e vai ser substituído.',
    [['', 'Cancelar'], ['nao', 'Não salvar'], ['sim', '💾 Salvar', true]]);
  /** chamada antes de abrir, criar ou usar um modelo: devolve false se você cancelar */
  let perguntando = false;
  async function antes(tipoNovo) {
    if (!T.desenho || perguntando) return !perguntando;
    perguntando = true;
    try {
      const e = estado.grafico, a = e.lista[e.ativo];
      if (a && mudou(a)) {
        a.conteudo = conteudoDe(a.tipo);
        if (a.caminho && autoLigado()) await GR.salvarAutomatico(a);
        else {
          const r = await perguntaSalvar(a.nome);
          if (!r) return false;
          if (r === 'sim') { if (!(await GR.salvar(false))) return false; }
          else { descartado = a.conteudo; e.lista.splice(e.ativo, 1); e.ativo = -1; persiste('grafico'); }
        }
      }
      if (solto(tipoNovo)) {
        const r = await perguntaSalvar('O trabalho atual, ainda sem arquivo');
        if (!r) return false;
        if (r === 'sim') {
          const n = { caminho: '', nome: 'Sem título.' + tipoNovo, tipo: tipoNovo, conteudo: conteudoDe(tipoNovo), salvo: null };
          e.lista.push(n); e.ativo = e.lista.length - 1;
          if (!(await GR.salvar(false))) return false;
        } else descartado = conteudoDe(tipoNovo);
      }
      return true;
    } finally { perguntando = false; }
  }
  const barraGr = document.createElement('div'); barraGr.id = 'gr-arq';
  barraGr.innerHTML = `<span class="gr-nome"></span><button type="button" class="btn sm" data-gr="salvar" title="Salvar (Ctrl+S)">💾 Salvar</button><button type="button" class="btn sm" data-gr="como">Salvar como…</button>
    <button type="button" class="btn sm" data-gr="novo" title="Começar um desenho novo">＋ Novo</button><button type="button" class="btn sm" data-gr="abrir">📂 Abrir</button>
    <label class="ck small" title="Vale para o que já tem arquivo: cada mudança é gravada nele sozinha. Desligado, o WTeX pergunta antes de substituir."><input type="checkbox" data-gr="auto"> Salvar automaticamente</label>`;
  const paineGr = document.getElementById('p-desenho'); if (paineGr) paineGr.prepend(barraGr);
  barraGr.querySelector('[data-gr=auto]').checked = autoLigado();
  barraGr.addEventListener('change', ev => { if (ev.target.dataset.gr === 'auto') { ls.set('grAuto', ev.target.checked); if (ev.target.checked) aoMudarGrafico(); atualizaBarraGr(); } });
  barraGr.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-gr]'); if (!b) return; const k = b.dataset.gr;
    if (k === 'salvar' || k === 'como') GR.salvar(k === 'como'); else if (k === 'novo') GR.novo(tipoAtual() === 'wd3' || tipoAtual() === 'wscn' ? tipoAtual() : (tipoAtual() || 'wgeo')); else if (k === 'abrir') GR.abrirDialogo();
  });
  function atualizaBarraGr() {
    const e = estado.grafico, a = e.lista[e.ativo], el = barraGr.querySelector('.gr-nome');
    const nome = a ? a.nome : 'Sem título', gravado = a && a.caminho && conteudoDe(a.tipo) === a.salvo;
    el.textContent = nome + (gravado ? ' · salvo' : a && a.caminho ? ' ● não salvo' : ' · ainda sem arquivo');
    el.title = a && a.caminho ? a.caminho : 'Use Salvar para escolher onde gravar';
  }

  function adiciona(f, a) { const e = estado[f]; e.lista.push(a); troca(f, e.lista.length - 1); }
  async function troca(f, i) {
    const e = estado[f]; if (i < 0 || i >= e.lista.length) return;
    if (f === 'grafico') {
      const cur = e.lista[e.ativo]; if (cur && T.desenho) cur.conteudo = T.desenho.exporta(cur.tipo);
      if (cur && cur.caminho && cur.conteudo !== cur.salvo && autoLigado()) await GR.salvarAutomatico(cur);
    }
    e.ativo = i; const a = e.lista[i];
    if (f === 'grafico' && T.desenho) T.desenho.importa(a.tipo, a.conteudo);
    if (f === 'animacao' && T.animacao) T.animacao.abreArquivo(a.caminho);
    persiste(f); desenhaAbas(); if (T.pastas) T.pastas.mostra();
    if (f === 'grafico') { setTimeout(() => { if (T.desenho && e.lista[e.ativo] === a) a.base = T.desenho.exporta(a.tipo); atualizaBarraGr(); }, 400); }
  }
  GR.salvarAutomatico = async a => { try { const r = await post('/api/grafico/arquivo', { caminho: a.caminho, texto: a.conteudo }); if (!r.erro) a.salvo = a.conteudo; } catch (e) { /* tenta de novo depois */ } };
  async function fecha(f, i) {
    const e = estado[f], a = e.lista[i]; if (!a) return;
    if (f === 'grafico') {
      if (i === e.ativo && T.desenho) a.conteudo = T.desenho.exporta(a.tipo);
      if (a.caminho && a.conteudo !== a.salvo && autoLigado()) await GR.salvarAutomatico(a);
      else if (!a.caminho && a.conteudo !== INICIAL[a.tipo] && !confirm('Fechar “' + a.nome + '” sem salvar?')) return;
    }
    if (f === 'animacao' && a.exemplo) ls.set('exemploAnimacaoFechado', true);          // quem fecha o exemplo não o vê voltar
    e.lista.splice(i, 1);
    if (!e.lista.length) { e.ativo = -1; persiste(f); desenhaAbas(); if (f === 'grafico' && T.desenho) T.desenho.importa('wgeo', INICIAL.wgeo); return; }
    e.ativo = -1; await troca(f, Math.min(i, e.lista.length - 1));
  }
  function menuMais(bt) {
    const itens = atual === 'grafico'
      ? [['📋 Modelos prontos…', () => T.modelosGrafico && T.modelosGrafico.abre()], ['📐 Novo desenho (.wgeo)', () => GR.novo('wgeo')], ['📦 Novo desenho 3D (.wd3)', () => GR.novo('wd3')], ['🧪 Nova cena de simulação (.wscn)', () => GR.novo('wscn')], ['ƒ Novas funções e geometria (.wfun)', () => GR.novo('wfun')], ['🧊 Novo 3D (.w3d)', () => GR.novo('w3d')], ['🧪 Nova simulação (.wsim)', () => GR.novo('wsim')], ['🧩 Novo código TikZ (.tikz)', () => GR.novo('tikz')], ['🐍 Novo código Python (.py)', () => GR.novo('py')], ['📂 Abrir arquivo…', GR.abrirDialogo]]
      : [['📋 Modelos de vídeo de slides (beamer)…', () => T.modelosAnimacao && T.modelosAnimacao.abre()], ['🎬 Modelos de animação (Editor de Vídeo)…', () => T.animacao && T.animacao.modelosLR()], ['🔁 Criar slides a partir do artigo aberto', () => AN.dosArtigo()], ['📂 Abrir slides (.tex ou .pdf)…', AN.abrirDialogo], ['📄 Usar o documento do modo Documento', AN.usaDocumento]];
    const m = document.createElement('div'); m.className = 'ctxmenu'; m.style.zIndex = 95;
    m.innerHTML = itens.map(([t], k) => `<button type="button" class="cm-i" data-k="${k}">${esc(t)}</button>`).join('');
    document.body.appendChild(m); const r = bt.getBoundingClientRect(); m.style.left = Math.min(r.left, innerWidth - 300) + 'px'; m.style.top = (r.bottom + 4) + 'px';
    const fim = () => { m.remove(); document.removeEventListener('pointerdown', fora, true); }; const fora = ev => { if (!m.contains(ev.target)) fim(); };
    document.addEventListener('pointerdown', fora, true);
    m.addEventListener('click', ev => { const b = ev.target.closest('[data-k]'); if (!b) return; fim(); itens[+b.dataset.k][1](); });
  }
  barra.addEventListener('click', ev => {
    const b = ev.target.closest('[data-fa]'); const ab = ev.target.closest('.fmt-ab');
    if (b) { const a = b.dataset.fa; if (a === 'lat') { latAberta = !latAberta; ls.set('fmtLatAberta', latAberta); aplicaLat(); desenhaAbas(); } else if (a === 'x') fecha(atual, +b.dataset.i); else if (a === 'mais') menuMais(b); return; }
    if (ab) troca(atual, +ab.dataset.i);
  });
  barra.addEventListener('auxclick', ev => { const ab = ev.target.closest('.fmt-ab'); if (ab && ev.button === 1) { ev.preventDefault(); fecha(atual, +ab.dataset.i); } });

  /* mudanças no Gráfico: marca a guia (●) e salva sozinho (como o Documento) */
  let autoT = 0, ultimoSujo = false;
  function aoMudarGrafico() {
    const e = estado.grafico, a = e.lista[e.ativo]; if (!a) return atualizaBarraGr();
    a.conteudo = T.desenho.exporta(a.tipo); atualizaBarraGr();
    const s = a.conteudo !== a.salvo; if (s !== ultimoSujo) { ultimoSujo = s; desenhaAbas(); }
    clearTimeout(autoT); autoT = setTimeout(async () => { if (a.caminho && a.conteudo !== a.salvo && autoLigado()) { await GR.salvarAutomatico(a); persiste('grafico'); desenhaAbas(); atualizaBarraGr(); } else persiste('grafico'); }, 1800);
  }
  if (T.desenho) T.desenho.aoMudar(aoMudarGrafico);
  if (T.wfun) T.wfun.aoMudar(aoMudarGrafico);
  if (T.w3d) T.w3d.aoMudar(aoMudarGrafico);
  if (T.wd3) T.wd3.aoMudar(aoMudarGrafico);
  if (T.wscn) T.wscn.aoMudar(aoMudarGrafico);
  if (T.pythonGeral) T.pythonGeral.aoMudar(aoMudarGrafico);
  if (T.wsim) T.wsim.aoMudar(aoMudarGrafico);

  /* ---------------------------------------------------------------- Pastas dentro dos formatos */
  T.hooks.filtroPasta = it => atual === 'grafico' ? ['geo', 'wfun', 'w3d', 'wsim', 'wd3', 'wscn', 'tikz', 'py'].includes(it.tipo) : atual === 'animacao' ? ['tex', 'pdf'].includes(it.tipo) : true;
  T.hooks.abrirDaPasta = (c) => { if (atual === 'documento') return false; DRV[atual].abre(c); return true; };
  T.hooks.caminhoDoFormato = () => { if (atual === 'documento' || !estado[atual]) return ''; const e = estado[atual], a = e.lista[e.ativo]; return a && a.caminho ? a.caminho : ''; };

  /* ---------------------------------------------------------------- troca de formato */
  let origemPastas = null;          // onde a guia Pastas estava no Dock do Documento (grupo e vizinho), para devolvê-la ao voltar
  function devolvePaineis() {
    ['p-desenho', 'p-animacao', 'p-biblioteca', 'p-pastas'].forEach(id => {
      const p = document.getElementById(id); if (!p || !(p.parentNode === main || p.parentNode === lat)) return;
      p.style.display = '';
      if (id === 'p-pastas' && origemPastas && origemPastas.pai.isConnected) { origemPastas.pai.insertBefore(p, origemPastas.prox && origemPastas.prox.parentNode === origemPastas.pai ? origemPastas.prox : null); }
      else window.WTeXMoverPainel(pecas, p);
    });
    const pa = document.getElementById('pa-novo'); if (pa) pa.hidden = true;
  }
  function restaura(f) {
    const salvo = ls.get('abas_' + f, null), e = estado[f]; if (e.lista.length || !salvo) return Promise.resolve();
    e.lista = (salvo.lista || []).map(a => Object.assign({}, a, { conteudo: a.conteudo !== undefined ? a.conteudo : (f === 'grafico' ? undefined : ''), salvo: a.salvo === undefined ? null : a.salvo }));
    e.ativo = Math.min(Math.max(0, salvo.ativo || 0), e.lista.length - 1);
    if (f === 'grafico') return Promise.all(e.lista.map(async a => { if (a.conteudo === undefined && a.caminho) { const r = await T.api('/api/grafico/arquivo?caminho=' + encodeURIComponent(a.caminho)).catch(() => ({ erro: 1 })); a.conteudo = r.erro ? '' : r.texto; if (!r.erro && a.salvo === null) a.salvo = r.texto; if (r.erro) a._falta = true; } if (a.conteudo === undefined) a.conteudo = INICIAL[a.tipo]; }))
      .then(() => { e.lista = e.lista.filter(a => !a._falta); e.ativo = Math.min(e.ativo, e.lista.length - 1); });
    return Promise.resolve();
  }
  async function aplica(f) {
    if (!FORMATOS.some(x => x[0] === f)) f = 'documento';
    if (f === 'grafico') setTimeout(() => { if (T.desenho) Object.keys(INICIAL).forEach(t => { if (limpo[t] === undefined && t !== 'wgeo') limpo[t] = conteudoDe(t); }); atualizaBarraGr(); }, 600);
    if (!Element.prototype.moveBefore && f !== 'animacao' && document.querySelector('#p-animacao iframe[data-manter]')) {          // navegador antigo: trocar de área recarregaria o editor e perderia a gravação
      if (T.aviso) T.aviso('Há uma gravação em andamento no Editor de Vídeo. Pare a gravação antes de trocar de área.', 6000);
      return;
    }
    atual = f; ls.set('formato', f);
    document.body.dataset.fmt = f;
    seg.querySelectorAll('[data-fmt]').forEach(b => { b.classList.toggle('on', b.dataset.fmt === f); b.setAttribute('aria-selected', b.dataset.fmt === f); });
    devolvePaineis();
    if (f === 'documento') { tela.hidden = true; barra.hidden = true; window.dispatchEvent(new Event('resize')); if (T.pastas && T.Dock.visivel && T.Dock.visivel('pastas')) T.pastas.redesenha(); return; }
    if (f === 'biblioteca') {          // TexAnalyst em tela cheia (sem Pastas nem guias de arquivos): liga o servidor dele e mostra a interface
      tela.hidden = false; barra.hidden = true; lat.hidden = true; div.hidden = true; tela.style.setProperty('--fmt-lat', '0px'); tela.querySelectorAll('.lado-seta').forEach(b => b.remove());
      const pb = document.getElementById('p-biblioteca'); window.WTeXMoverPainel(main, pb); pb.style.display = 'flex'; window.dispatchEvent(new Event('resize'));
      BIB.monta(); return;
    }
    tela.hidden = false; aplicaLat();
    const p = document.getElementById(PAINEL[f]); window.WTeXMoverPainel(main, p); p.style.display = 'flex';
    const pp = document.getElementById('p-pastas'); if (pp.parentNode !== lat && pp.parentNode !== main) origemPastas = { pai: pp.parentNode, prox: pp.nextSibling };
    lat.appendChild(pp); pp.style.display = 'flex'; botaoNovo();
    await restaura(f);
    let exBeamer = '';
    if (f === 'animacao') {          // o beamer de exemplo fica aberto em Apresentação: entra na lista na primeira vez e vira o ativo se nada estiver aberto
      const ex = await T.api('/api/exemplo_animacao').catch(() => ({})), e0 = estado.animacao; exBeamer = ex.beamer || '';
      const jaTem = ex.beamer && e0.lista.some(a => norm(a.caminho) === norm(ex.beamer));
      if (ex.beamer && !jaTem && !ls.get('exemploAnimacaoFechado', false)) { e0.lista.unshift({ caminho: ex.beamer, nome: nomeDe(ex.beamer), tipo: 'tex', exemplo: true }); if (e0.ativo >= 0) e0.ativo++; persiste('animacao'); }          // o beamer de exemplo fica sempre na lista (até você fechá-lo)
      if (jaTem) e0.lista.forEach(a => { if (norm(a.caminho) === norm(ex.beamer)) a.exemplo = true; });
      if (!e0.lista.length) { if (ex.beamer) await AN.abre(ex.beamer); else if (T.S.caminho && /\.tex$/i.test(T.S.caminho)) AN.usaDocumento(); }
      else if (e0.ativo < 0 && ex.beamer && e0.lista.some(a => norm(a.caminho) === norm(ex.beamer))) e0.ativo = e0.lista.findIndex(a => norm(a.caminho) === norm(ex.beamer));          // nada aberto: mostra o exemplo
    }
    const e = estado[f];
    if (f === 'grafico') {
      if (T.desenho) T.desenho.mostra();
      if (e.lista.length) { const i = Math.max(0, e.ativo); e.ativo = -1; await troca('grafico', i); }
    } else if (T.animacao) {
      await T.animacao.mostra();
      if (e.lista.length && T.animacao.arquivo() !== e.lista[Math.max(0, e.ativo)].caminho) { const i = Math.max(0, e.ativo); e.ativo = -1; await troca('animacao', i); }
      if (exBeamer && norm(T.animacao.arquivo() || '') === norm(exBeamer) && T.animacao.preparaSeVazio) T.animacao.preparaSeVazio();          // o exemplo já aparece com os slides prontos
    }
    desenhaAbas(); if (T.pastas) { T.pastas.mostra(); } window.dispatchEvent(new Event('resize'));
  }
  /** botão ＋ (novo/abrir/modelos) no topo da guia Pastas dos formatos: faz o papel da barra de guias que ficou oculta */
  function botaoNovo() {
    let b = document.getElementById('pa-novo');
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.id = 'pa-novo'; b.className = 'btn sm'; b.textContent = '＋'; b.title = 'Novo arquivo, modelos prontos ou abrir'; b.onclick = () => menuMais(b); document.querySelector('#p-pastas .pa-topo').prepend(b); }
    b.hidden = false;
  }
  /** abas arrastáveis: a ordem escolhida fica guardada */
  function reordenavel(cont, chave, sel) {
    const botoes = () => [...cont.querySelectorAll(sel)], id = b => b.dataset.modo || b.dataset.anModo;
    const ordem = ls.get('ordem_' + chave, null);
    if (ordem) ordem.forEach(k => { const b = botoes().find(x => id(x) === k); if (b) cont.appendChild(b); });
    botoes().forEach(b => { b.draggable = true; });
    let arr = null;
    cont.addEventListener('dragstart', ev => { arr = ev.target.closest(sel); if (arr) { arr.classList.add('arrasta'); ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', id(arr)); } });
    cont.addEventListener('dragover', ev => { if (!arr) return; ev.preventDefault(); const alvo = ev.target.closest(sel); if (!alvo || alvo === arr) return; const r = alvo.getBoundingClientRect(); cont.insertBefore(arr, ev.clientX < r.left + r.width / 2 ? alvo : alvo.nextSibling); });
    cont.addEventListener('dragend', () => { if (arr) arr.classList.remove('arrasta'); arr = null; ls.set('ordem_' + chave, botoes().map(id)); });
  }
  const mdes = document.querySelector('#p-desenho .de-modos'), mani = document.querySelector('#p-animacao .an-modos');
  if (mdes) reordenavel(mdes, 'desenho', '[data-modo]'); if (mani) reordenavel(mani, 'animacao', '[data-an-modo]');
  document.querySelectorAll('#p-desenho .de-sub').forEach(subF => subF.addEventListener('click', ev => { const b = ev.target.closest('[data-sub]'); if (b) T.desenho.modo(b.dataset.sub, subF.dataset.grupo); }));
  /* Biblioteca = TexAnalyst: o servidor dele é ligado pelo WTeX (/api/biblioteca/iniciar) e a interface aparece num quadro; a sessão "Exemplos e testes" já vem aberta */
  const BIB = (() => {
    const barra = () => document.getElementById('bib-barra'), quadro = () => document.getElementById('bib-if');
    let pronto = null, sessao = 'Exemplos e testes', base = '', carregando = null;
    const msg = h => { barra().innerHTML = h; };
    const botoes = () => `<b>TexAnalyst</b><span class="muted"> · Biblioteca de artigos</span><span class="grow"></span>
      <button type="button" class="btn sm" data-bib="exemplos" title="Mostra a sessão de exemplos e testes (artigos de teste já analisados)">📁 ${esc(sessao)}</button>
      <button type="button" class="btn sm" data-bib="todos" title="Todos os artigos da sua biblioteca">📚 Todos os artigos</button>
      <button type="button" class="btn sm" data-bib="recarregar" title="Recarregar o TexAnalyst">↻</button>`;
    const vai = pasta => { const q = pasta ? '?pasta=' + encodeURIComponent(pasta) : ''; quadro().src = base + q + '#/'; };
    async function monta() {
      if (pronto) return;
      if (carregando) return carregando;
      barra().hidden = false; msg('<span class="muted">Ligando o TexAnalyst… (a primeira vez pode levar alguns segundos)</span>');
      carregando = (async () => {
        let r; try { r = await post('/api/biblioteca/iniciar'); } catch (e) { r = { ok: false, erro: e.message }; }
        carregando = null;
        if (!r.ok) { msg(`<span class="ferr-e">${esc(r.erro || 'Não consegui ligar o TexAnalyst.')}</span><span class="grow"></span><button type="button" class="btn sm" data-bib="de-novo">Tentar de novo</button><button type="button" class="btn sm" data-bib="documento">Voltar ao Documento</button>`); return; }
        pronto = true; sessao = r.sessao || sessao; base = r.url; barra().hidden = true; barra().innerHTML = ''; vai(sessao);          // sem barra: o TexAnalyst ocupa tudo; a pasta (sessão) se escolhe na própria Biblioteca
      })();
      return carregando;
    }
    document.getElementById('bib-barra').addEventListener('click', ev => {
      const b = ev.target.closest('[data-bib]'); if (!b) return; const a = b.dataset.bib;
      if (a === 'de-novo') { pronto = null; monta(); } else if (a === 'documento') aplica('documento');
      else if (a === 'exemplos') vai(sessao); else if (a === 'todos') vai(''); else if (a === 'recarregar') quadro().src = quadro().src;
    });
    /** manda as cores e o estilo do WTeX para o TexAnalyst (ele não tem tema próprio quando está aqui dentro) */
    const VARS = ['--bg', '--card', '--soft', '--line', '--chip', '--ink', '--muted', '--accent', '--papel', '--papel-ink', '--sel', '--lnk'];
    function enviaTema() {
      const q = quadro(); if (!q || !q.contentWindow || !q.src) return;
      const r = document.documentElement, cs = getComputedStyle(r), vars = {}; VARS.forEach(v => { vars[v] = cs.getPropertyValue(v).trim(); });
      let origem; try { origem = new URL(q.src).origin; } catch (e) { return; }
      q.contentWindow.postMessage({ tipo: 'wtex-tema', tema: r.getAttribute('data-tema') === 'escuro' ? 'escuro' : 'claro', vars, reto: r.getAttribute('data-estilo') === 'reto', estilo: r.getAttribute('data-estilo') || '', icones: r.getAttribute('data-icones') || '' }, origem);
    }
    window.addEventListener('message', ev => { if (ev.data && ev.data.tipo === 'wtex-tema-pedir') enviaTema(); });
    const q0 = quadro(); if (q0) q0.addEventListener('load', enviaTema);
    T.enviaTemaBib = enviaTema;
    /** abre a Biblioteca numa tela do TexAnalyst (ex.: '#/diagramas/3') */
    T.bibliotecaEm = async rota => { aplica('biblioteca'); await monta(); if (pronto && base) quadro().src = base + rota; };
    return { monta, enviaTema };
  })();
  const btBib = seg.querySelector('[data-fmt=biblioteca]'); if (btBib) btBib.addEventListener('pointerenter', () => BIB.monta(), { once: true });          // ao passar o mouse no botão, o TexAnalyst já começa a ligar (abre mais rápido ao clicar)
  T.formatoAbre = (f, c) => DRV[f].abre(c);          // abre um arquivo no Gráfico ou na Animação (sessão de exemplos)
  T.formato = aplica; T.formatoAtual = () => atual;

  /* atalhos: Ctrl+Alt+1/2/3 trocam o formato; Ctrl+S / Salvar salvam o arquivo do formato */
  document.addEventListener('keydown', ev => {
    const A = window.TexAtalhos, casa = (id, sh) => !!A && A.casa(ev, id, sh);
    for (let i = 1; i <= 4; i++) if (casa('formato' + i)) { ev.preventDefault(); aplica(ATALHO_FMT[i - 1]); return; }
    if (atual === 'grafico' && casa('salvar', true)) { ev.preventDefault(); ev.stopImmediatePropagation(); GR.salvar(ev.shiftKey); }
    else if (atual === 'animacao' && casa('salvar', true)) { ev.preventDefault(); ev.stopImmediatePropagation(); AN.salvar(); }
  }, true);
  document.addEventListener('click', ev => {
    const b = ev.target.closest && ev.target.closest('#bt-salvar'); if (!b || atual === 'documento') return;
    ev.preventDefault(); ev.stopImmediatePropagation(); DRV[atual].salvar();
  }, true);
  window.addEventListener('beforeunload', () => { if (atual === 'grafico' && T.desenho) aoMudarGrafico(); persiste('grafico'); persiste('animacao'); });
  aplica(ls.get('formato', 'documento'));
})(window.WTeX);
