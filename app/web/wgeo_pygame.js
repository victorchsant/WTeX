/* WTeX — Wgeometry, Simulações > 🎮 pygame: o programa pygame roda dentro da aba (sem janela do Windows; o servidor transmite os quadros) e os controles
   da lateral saem do PRÓPRIO CÓDIGO: constantes em MAIÚSCULAS (ou anotadas com  # @param min max "Rótulo"), cores (# @cor "Rótulo"), teclas pygame.K_* (o comentário
   vira a dica) e o uso do mouse. Mexer num controle muda o valor ao vivo no programa e reescreve a constante no código. Servidor: wgeo_py/pg_embed.py + pg_runner.py. */
(function (T) {
  'use strict';
  const root = document.querySelector('#p-desenho [data-p=pyg]'); if (!root || !T.wsim) return;
  const esc = T.esc;
  const rota = (r, b) => T.post('/api/wg/pg/' + r, b || {});
  const E = { vista: 'pygame', sid: '', rodando: false, visto: 0, an: null, modelos: null, laco: 0, ult: 0, tecDown: new Set(), alterado: false, rt: 0 };
  const $ = s => root.querySelector(s);

  /* ---------------------------------------------------------------- interface */
  root.innerHTML = '<div class="wf-lat"><div class="wf-lista pg-lat"></div></div><div class="wf-div" title="Arraste para ajustar a largura"></div><div class="wf-meio"></div>';
  const meio = root.querySelector('.wf-meio');
  const pm = document.createElement('div'); pm.className = 'pg-meio';
  pm.innerHTML = `<div class="wf-ferr pg-ferr"><button type="button" class="btn sm" data-pg="cena" hidden title="Voltar ao editor da cena">← Cena</button><button type="button" class="btn sm primary" data-pg="roda" title="Executar (Ctrl+Enter)">▶ Executar</button><button type="button" class="btn sm" data-pg="para" title="Parar o programa">⏹</button><button type="button" class="btn sm" data-pg="reinicia" title="Executar de novo do começo">↺</button>
      <button type="button" class="btn sm" data-pg="pausa" title="Pausar/continuar (Espaço)">⏯</button><button type="button" class="btn sm" data-pg="foto" title="Captura o quadro atual como imagem (pause antes para pegar um momento exato)">📷 Imagem</button><button type="button" class="btn sm" data-pg="snap" hidden title="Gera o código (TikZ e matplotlib) do estado exato da simulação neste momento">{ } Instantâneo</button>
      <span class="pg-est muted small"></span><span class="grow"></span>
      <button type="button" class="btn sm" data-pg="programas" title="Programas pygame prontos para editar">📋 Programas…</button><button type="button" class="btn sm" data-pg="domodelo" title="Gera o programa pygame a partir do modelo aberto na aba Modelos">⚙ Do modelo</button>
      <button type="button" class="btn sm" data-pg="janela" title="Abre numa janela própria do pygame">⧉ Janela</button><button type="button" class="btn sm" data-pg="codigo" title="Mostrar/ocultar o código">{ } Código</button></div>
    <div class="pg-cena" tabindex="0"><img class="pg-img" alt="" draggable="false"><div class="pg-vazio muted">Clique em ▶ Executar. Depois clique aqui para usar o teclado e o mouse do programa.</div></div>
    <div class="pg-cod-wrap"><textarea class="pg-cod" spellcheck="false" placeholder="Código pygame (Python)"></textarea><pre class="pg-log" hidden></pre></div>`;
  meio.appendChild(pm);
  const lat = root.querySelector('.pg-lat');
  (function () { const l = root.querySelector('.wf-lat'), dv = root.querySelector('.wf-div'); let larg = +(localStorage.getItem('wtex_pg_lat') || 300); l.style.width = larg + 'px'; dv.addEventListener('pointerdown', ev => { ev.preventDefault(); dv.setPointerCapture(ev.pointerId); const x0 = ev.clientX, v0 = larg; const mv = e => { larg = Math.max(200, Math.min(560, v0 + e.clientX - x0)); l.style.width = larg + 'px'; }; const up = () => { dv.removeEventListener('pointermove', mv); dv.removeEventListener('pointerup', up); try { localStorage.setItem('wtex_pg_lat', larg); } catch (e) { /* sem armazenamento */ } }; dv.addEventListener('pointermove', mv); dv.addEventListener('pointerup', up); }); })();
  const ta = pm.querySelector('.pg-cod'), img = pm.querySelector('.pg-img'), cena = pm.querySelector('.pg-cena'), logEl = pm.querySelector('.pg-log'), est = pm.querySelector('.pg-est'), vazio = pm.querySelector('.pg-vazio');
  const M = () => (T.wsim.estado().M);
  const mudou = (() => { let t = 0; return () => { clearTimeout(t); t = setTimeout(() => { const m = M(); if (m) m.pygame = { codigo: ta.value }; if (T.wsim.mudou) T.wsim.mudou(); }, 500); }; })();

  /* ---------------------------------------------------------------- entrada na aba */
  async function mostra() {
    if (E.fonte === 'livre' && ta.value) { /* código de programa pronto, cena ou editado: mantém */ }
    else { E.fonte = 'modelo'; await modeloInicial(); }
    await analisa();
    if (!E.rodando) executa();
  }
  async function modeloInicial() {
    const m = M();
    if (m && m.tipo) { try { const r = await T.post('/api/wg/gera', { tipo: 'wsim', alvo: 'pygame', dados: semPy(m), nome: m.nome || '' }); if (r.codigo) { ta.value = r.codigo; return; } } catch (e) { /* cai no modelo pronto */ } }
    const ms = await modelos(); ta.value = ms[0].codigo;
  }
  const semPy = m => { const c = JSON.parse(JSON.stringify(m)); delete c.pygame; return c; };
  async function modelos() { if (!E.modelos) E.modelos = await (await fetch('/api/wg/pg/modelos')).json(); return E.modelos; }

  /* ---------------------------------------------------------------- execução e quadros */
  const msg = t => { est.textContent = t || ''; };
  async function executa() {
    const codigo = ta.value; if (!codigo.trim()) return;
    parar(true); E.alterado = false; logEl.hidden = true; logEl.textContent = ''; vazio.hidden = true; msg('iniciando…');
    const m = M(); if (m) m.pygame = { codigo };
    const r = await rota('iniciar', { codigo }).catch(e => ({ erro: e.message }));
    if (!r.ok) { msg('✖ ' + (r.erro || 'não consegui iniciar')); return; }
    E.sid = r.id; E.rodando = true; E.visto = 0; const meu = ++E.laco; laco(meu);
  }
  async function laco(meu) {
    let primeiro = true;
    while (E.rodando && E.laco === meu) {
      let r; try { r = await (await fetch(`/api/wg/pg/proximo?id=${E.sid}&desde=${E.visto}`)).json(); } catch (e) { await new Promise(res => setTimeout(res, 300)); continue; }
      if (E.laco !== meu) return;
      if (r.n > E.visto) {
        E.visto = r.n;
        await new Promise(res => { img.onload = img.onerror = res; img.src = `/api/wg/pg/quadro?id=${E.sid}&n=${r.n}`; });
        if (primeiro) { primeiro = false; msg('rodando'); cena.focus({ preventScroll: true }); }
      }
      if (!r.ativo && r.n <= E.visto) { fim(); return; }
      if (root.offsetParent === null) { parar(); msg('pausado (aba escondida)'); return; }
    }
  }
  async function fim() {
    E.rodando = false;
    const l = await (await fetch('/api/wg/pg/log')).json().catch(() => ({ log: [] }));
    const erro = l.log.some(x => /Traceback|Error/.test(x));
    msg(erro ? '✖ o programa terminou com erro' : 'programa terminado');
    logEl.hidden = !l.log.length || (!erro && l.log.length < 2); logEl.textContent = l.log.join('\n'); logEl.classList.toggle('erro', erro);
  }
  function parar(silencioso) {
    if (E.sid && E.rodando) rota('parar').catch(() => {});
    E.rodando = false; E.laco++; E.tecDown.clear();
    if (!silencioso) msg('parado');
  }
  setInterval(() => { if (E.vista === 'pygame' && E.rodando && root.offsetParent === null) { parar(); msg('pausado (aba escondida)'); } }, 2000);

  /* ---------------------------------------------------------------- eventos: teclado e mouse do navegador → pygame */
  const envia = ev => { if (E.rodando && E.sid) rota('evento', { id: E.sid, ev }).catch(() => {}); };
  const ESPECIAIS = { ' ': 'space', ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Enter: 'return', Escape: 'escape', Shift: 'left shift', Control: 'left ctrl', Alt: 'left alt', Tab: 'tab', Backspace: 'backspace', Delete: 'delete', PageUp: 'page up', PageDown: 'page down', Home: 'home', End: 'end', '+': '=' };
  const nomeTecla = k => ESPECIAIS[k] || (k.length === 1 ? k.toLowerCase() : null);
  cena.addEventListener('keydown', ev => {
    const n = nomeTecla(ev.key); if (!n || ev.ctrlKey && ev.key === 'Enter') return;
    ev.preventDefault(); if (ev.repeat) return; envia({ t: 'keydown', tecla: n, car: ev.key.length === 1 ? ev.key : '' });
  });
  cena.addEventListener('keyup', ev => { const n = nomeTecla(ev.key); if (!n) return; ev.preventDefault(); envia({ t: 'keyup', tecla: n }); });
  cena.addEventListener('blur', () => { /* solta o que ficou apertado */ });
  const pos = ev => { const r = img.getBoundingClientRect(), w = img.naturalWidth || r.width, h = img.naturalHeight || r.height; return { x: Math.round((ev.clientX - r.left) * w / (r.width || 1)), y: Math.round((ev.clientY - r.top) * h / (r.height || 1)) }; };
  let mvPend = null, mvRaf = 0;
  img.addEventListener('pointermove', ev => { mvPend = pos(ev); if (!mvRaf) mvRaf = requestAnimationFrame(() => { mvRaf = 0; if (mvPend) envia(Object.assign({ t: 'mousemove' }, mvPend)); mvPend = null; }); });
  img.addEventListener('pointerdown', ev => { cena.focus({ preventScroll: true }); try { img.setPointerCapture(ev.pointerId); } catch (e) { /* sem captura */ } envia(Object.assign({ t: 'mousedown', b: ev.button === 2 ? 3 : ev.button === 1 ? 2 : 1 }, pos(ev))); ev.preventDefault(); });
  img.addEventListener('pointerup', ev => envia(Object.assign({ t: 'mouseup', b: ev.button === 2 ? 3 : ev.button === 1 ? 2 : 1 }, pos(ev))));
  img.addEventListener('contextmenu', ev => ev.preventDefault());
  img.addEventListener('wheel', ev => { ev.preventDefault(); envia({ t: 'wheel', y: ev.deltaY < 0 ? 1 : -1 }); }, { passive: false });

  /* ---------------------------------------------------------------- controles montados a partir do código */
  async function analisa() {
    const r = await rota('analisa', { codigo: ta.value }).catch(() => null); E.an = r && r.ok ? r : null; lateral();
  }
  const fmtNum = (v, inteiro) => inteiro ? String(Math.round(v)) : String(+(+v).toPrecision(4));
  const trocaNum = (c, nome, v, inteiro) => c.replace(new RegExp('^(' + nome + '\\s*=\\s*)(-?\\d+(?:\\.\\d*)?(?:[eE][-+]?\\d+)?)(\\s*(?:#.*)?)$', 'm'), (m, a, b, d) => a + fmtNum(v, inteiro) + d);
  const trocaCor = (c, nome, rgb) => c.replace(new RegExp('^(' + nome + '\\s*=\\s*)\\(\\s*\\d+\\s*,\\s*\\d+\\s*,\\s*\\d+\\s*\\)(\\s*(?:#.*)?)$', 'm'), (m, a, d) => a + '(' + rgb.join(', ') + ')' + d);
  const patchD = (c, nome, v) => c.replace(/(D = json\.loads\(r''')([\s\S]*?)(''')/, (m, a, b, d) => { try { const D = JSON.parse(b); (D.params || []).forEach(p => { if (p.nome === nome) p.valor = v; }); return a + JSON.stringify(D, null, 1) + d; } catch (e) { return m; } });
  const hex2rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const rgb2hex = rgb => '#' + rgb.map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
  /* um controle do menu: o corpo e o lápis para editar */
  const comLapis = (tipo, i, html) => `<div class="pg-ctl" data-t="${tipo}" data-i="${i}"><div class="pg-ctl-c">${html}</div><button type="button" class="pg-lapis" data-ed="${tipo}:${i}" title="Editar este controle (rótulo, faixa, ir à linha, tirar do menu)">✎</button></div>`;
  function controlesHTML(a) {
    const todos = [];
    a.params.forEach((p, i) => todos.push({ linha: p.linha, grupo: p.grupo, h: comLapis('params', i, `<div class="ws-p"><label>${esc(p.rotulo)} = <b class="pg-v" data-i="${i}">${fmtNum(p.valor, p.inteiro)}</b></label><input type="range" data-pp="${i}" min="${p.min}" max="${p.max}" step="${p.passo}" value="${p.valor}"></div>`) }));
    a.cores.forEach((c, i) => todos.push({ linha: c.linha, grupo: c.grupo, h: comLapis('cores', i, `<label class="pg-cor">${esc(c.rotulo)} <input type="color" data-pc="${i}" value="${rgb2hex(c.valor)}"></label>`) }));
    (a.ligas || []).forEach((c, i) => todos.push({ linha: c.linha, grupo: c.grupo, h: comLapis('ligas', i, `<label class="pg-liga"><input type="checkbox" data-pl="${i}" ${c.valor ? 'checked' : ''}><span class="pg-chave"></span> ${esc(c.rotulo)}</label>`) }));
    (a.opcoes || []).forEach((c, i) => todos.push({ linha: c.linha, grupo: c.grupo, h: comLapis('opcoes', i, `<label class="pg-lista">${esc(c.rotulo)} <select class="campo" data-po="${i}">${c.itens.map((t, k) => `<option value="${k}" ${k === c.valor ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`) }));
    (a.botoes || []).forEach((c, i) => todos.push({ linha: c.linha, grupo: c.grupo, h: comLapis('botoes', i, `<button type="button" class="btn sm primary pg-acao" data-pb="${i}">${esc(c.rotulo)}</button>`) }));
    todos.sort((x, y) => x.linha - y.linha);          // a ordem do menu é a ordem do código
    let grupo = null;
    return todos.map(c => { const cab = c.grupo !== grupo ? `<div class="pg-sec">${esc(c.grupo || 'Controles')}</div>` : ''; grupo = c.grupo; return cab + c.h; }).join('');
  }
  function lateral() {
    const a = E.an;
    if (!a) { lat.innerHTML = '<div class="muted small" style="padding:8px">Não consegui analisar o código.</div>'; return; }
    const tec = a.teclas.map(t => `<button type="button" class="btn sm pg-tec" data-tec="${esc(t.tecla)}" title="${esc(t.dica || 'tecla ' + t.rotulo)} (segure para manter apertada)"><b>${esc(t.rotulo)}</b>${t.dica ? ' <span class="muted">' + esc(t.dica) + '</span>' : ''}</button>`).join('');
    const mo = a.mouse, usoMouse = [mo.clique && 'clique', mo.mover && 'mover/arrastar', mo.roda && 'roda'].filter(Boolean), ctl = controlesHTML(a);
    const mapa = (a.secoes || []).map(s => `<button type="button" class="pg-ir n${s.nivel}" data-ir="${s.linha}" title="linha ${s.linha}">${esc(s.titulo)}</button>`).join('');
    const aberto = k => { try { return localStorage.getItem('wtex_pg_' + k) !== '0'; } catch (e) { return true; } };
    lat.innerHTML = `<div class="ws-cab"><div class="ws-tit"><b>${esc(a.titulo || 'Programa pygame')}</b></div><div class="muted small">Controles feitos a partir do código${a.janela ? ' · janela ' + a.janela.join('×') : ''}</div></div>
      <div class="pg-topo"><button type="button" class="btn sm primary" data-menu="inserir" title="Colocar no programa um controle ou um recurso pronto">➕ Inserir peça pronta</button><button type="button" class="btn sm" data-menu="novo" title="Começar um programa novo, organizado em seções, já com as peças que você marcar">🆕 Programa organizado</button></div>
      ${mapa ? `<details class="pg-mapa" data-guarda="mapa" ${aberto('mapa') ? 'open' : ''}><summary>Mapa do código</summary><div>${mapa}</div></details>` : ''}
      ${ctl}
      ${tec ? '<div class="pg-sec">Teclas</div><div class="pg-tecs">' + tec + '</div>' : ''}
      ${usoMouse.length ? `<div class="pg-sec">Mouse</div><div class="muted small">O programa usa: ${usoMouse.join(', ')}. Use o mouse sobre a janela ao lado.</div>` : ''}
      ${!ctl && !tec && !usoMouse.length ? '<div class="muted small" style="padding:8px">Nenhum controle ainda. Use <b>➕ Inserir peça pronta</b>.</div>' : ''}
      <details class="pg-ajuda"><summary>Anotações que viram controles</summary><div class="muted small">Numa constante em MAIÚSCULAS, no começo da linha:<br><code>GRAVIDADE = 9.8  # @param 0 20 "Gravidade"</code><br><code>COR = (30, 90, 200)  # @cor "Cor da bola"</code><br><code>RASTRO = True  # @liga "Mostrar rastro"</code><br><code>FORMA = 0  # @opcoes "Círculo|Quadrado" "Forma"</code><br><code>SOLTAR = False  # @botao "Soltar"</code><br><code>ESCALA = 150  # @fixo</code> (sem controle)<br><code># @grupo "Aparência"</code> abre um grupo.<br>O comentário na linha de um <code>pygame.K_…</code> vira o nome da tecla. Um título <code># ═══ NOME ═══</code> aparece no Mapa do código.</div></details>`;
  }
  /** põe o cursor na linha (1 = primeira) e rola o código até ela */
  function vaiParaLinha(n) {
    pm.querySelector('.pg-cod-wrap').classList.remove('oculto');
    const L = ta.value.split('\n'), ini = L.slice(0, n - 1).join('\n').length + (n > 1 ? 1 : 0);
    ta.focus({ preventScroll: true }); ta.setSelectionRange(ini, ini + (L[n - 1] || '').length);
    const alt = parseFloat(getComputedStyle(ta).lineHeight) || 18; ta.scrollTop = Math.max(0, (n - 4) * alt);
  }
  /** troca a linha n do código */
  function trocaLinha(n, nova) { const L = ta.value.split('\n'); L[n - 1] = nova; ta.value = L.join('\n'); }
  async function mudouCodigo(reinicia) { E.fonte = 'livre'; E.alterado = true; mudou(); await analisa(); if (reinicia) executa(); }
  const aspas = s => String(s).replace(/["|\\]/g, ' ').trim();
  /** o lápis: edita a anotação da linha do controle */
  function editaControle(tipo, i) {
    const c = E.an[tipo][i], nomeT = { params: 'controle deslizante', cores: 'cor', ligas: 'chave liga/desliga', opcoes: 'lista de opções', botoes: 'botão' }[tipo];
    if (!c.linha) return T.aviso('Os valores deste programa vêm dos dados do modelo: edite-os na aba Modelos.', 4500);
    const campo = (k, rot, v, t) => `<label class="de-l"><span>${rot}</span><input class="campo" data-e="${k}" type="${t || 'text'}" step="any" value="${esc(v)}"></label>`;
    janela(`Editar ${nomeT}: ${c.nome}`, campo('rot', 'Rótulo no menu', c.rotulo) + (tipo === 'params' ? campo('min', 'Mínimo', c.min, 'number') + campo('max', 'Máximo', c.max, 'number') : '') + (tipo === 'opcoes' ? campo('itens', 'Opções (separe com |)', c.itens.join('|')) : '')
      + '<div class="pg-acs"><button type="button" class="btn sm primary" data-a="ok">Salvar</button><button type="button" class="btn sm" data-a="linha">Ir à linha</button><button type="button" class="btn sm" data-a="tira" title="A constante continua no código; só sai do menu (@fixo)">Tirar do menu</button></div>', (m, fecha) => {
      m.addEventListener('click', ev => {
        const b = ev.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'linha') { fecha(); vaiParaLinha(c.linha); return; }
        const L = ta.value.split('\n'), lin = L[c.linha - 1] || '', mm = lin.match(/^([^#]*?)\s*(#.*)?$/), base = mm[1];
        const v = k => (m.querySelector(`[data-e="${k}"]`) || {}).value;
        let nota = '@fixo';
        if (b.dataset.a === 'ok') {
          const rot = aspas(v('rot')) || c.nome;
          if (tipo === 'params') { const lo = parseFloat(v('min')), hi = parseFloat(v('max')); if (!(hi > lo)) return T.aviso('O máximo precisa ser maior que o mínimo.', 3500); nota = `@param ${lo} ${hi} "${rot}"`; }
          else if (tipo === 'cores') nota = `@cor "${rot}"`; else if (tipo === 'ligas') nota = `@liga "${rot}"`; else if (tipo === 'botoes') nota = `@botao "${rot}"`;
          else { const itens = String(v('itens')).split('|').map(aspas).filter(Boolean); if (itens.length < 2) return T.aviso('Escreva pelo menos duas opções, separadas por |.', 3500); nota = `@opcoes "${itens.join('|')}" "${rot}"`; }
        }
        trocaLinha(c.linha, `${base}   # ${nota}`); fecha(); mudouCodigo(false);
      });
    });
  }
  /** a janela das peças prontas (para inserir, ou para marcar as de um programa novo) */
  function menuPecas(novo) {
    const grupos = [...new Set(T.wpecas.PECAS.map(p => p.grupo))];
    const lista = grupos.map(g => `<div class="pg-pg">${esc(g)}</div>` + T.wpecas.PECAS.filter(p => p.grupo === g && !(novo && (p.id === 'pausa' || p.id === 'grupo'))).map(p => novo
      ? `<label class="pg-peca"><input type="checkbox" value="${p.id}"> <span><b>${esc(p.nome)}</b><small>${esc(p.desc)}</small></span></label>`
      : `<button type="button" class="pg-peca" data-peca="${p.id}"><span><b>${esc(p.nome)}</b><small>${esc(p.desc)}</small></span></button>`).join('')).join('');
    janela(novo ? 'Programa organizado' : 'Inserir peça pronta', (novo ? '<label class="de-l"><span>Título</span><input class="campo pg-titulo" value="Meu programa" maxlength="60"></label><div class="muted small">Começa com uma bola que quica, pausa com Espaço e os controles de raio, rapidez e cores. Marque o que mais quer:</div>' : '<div class="muted small">Cada parte da peça vai para a seção certa do código. Ctrl+Z no código desfaz.</div>')
      + `<div class="pg-pecas">${lista}</div>` + (novo ? '<div class="pg-acs"><button type="button" class="btn sm primary" data-a="cria">Criar o programa</button></div>' : ''), (m, fecha) => {
      m.addEventListener('click', async ev => {
        if (novo) {
          if (!ev.target.closest('[data-a=cria]')) return;
          if (E.alterado && !window.confirm('O código atual tem alterações. Trocar pelo programa novo? (ele continua no desfazer do código, Ctrl+Z)')) return;
          let cod = T.wpecas.estrutura(m.querySelector('.pg-titulo').value); const feitas = new Set(['pausa']);
          [...m.querySelectorAll('.pg-peca input:checked')].forEach(i => { cod = T.wpecas.insere(cod, i.value, feitas).codigo; });
          fecha(); poeCodigo(cod); await mudouCodigo(true); return;
        }
        const b = ev.target.closest('[data-peca]'); if (!b) return;
        const r = T.wpecas.insere(ta.value, b.dataset.peca);
        if (r.codigo === ta.value) return T.aviso(r.avisos[0] || 'Nada foi inserido.', 6000);
        fecha(); poeCodigo(r.codigo); await mudouCodigo(true); if (r.linha) vaiParaLinha(r.linha);
        T.aviso(r.avisos.length ? r.avisos.join(' ') : 'Peça inserida. O cursor está na primeira parte dela.', 4000);
      });
    });
  }
  /** troca o código mantendo o desfazer do campo (Ctrl+Z) */
  function poeCodigo(cod) {
    pm.querySelector('.pg-cod-wrap').classList.remove('oculto'); ta.focus({ preventScroll: true }); ta.select();
    if (!document.execCommand('insertText', false, cod)) ta.value = cod;
    if (ta.value !== cod) ta.value = cod;
  }
  lat.addEventListener('input', ev => {
    const a = E.an, r = ev.target.closest('[data-pp]'), c = ev.target.closest('[data-pc]');
    if (r && a) {
      const p = a.params[+r.dataset.pp], v = p.inteiro ? Math.round(+r.value) : +r.value; lat.querySelector(`.pg-v[data-i="${r.dataset.pp}"]`).textContent = fmtNum(v, p.inteiro);
      let novo;
      if (p.modoD) { novo = patchD(ta.value, p.nome, v); clearTimeout(E.rd); E.rd = setTimeout(() => { if (E.rodando) executa(); }, 450); }          // o programa do modelo lê D ao iniciar: reinicia com o valor novo
      else { envia({ t: 'set', nome: p.nome, valor: v }); novo = trocaNum(ta.value, p.nome, v, p.inteiro); }
      if (novo !== ta.value) { ta.value = novo; mudou(); }
    } else if (c && a) {
      const k = a.cores[+c.dataset.pc], rgb = hex2rgb(c.value); envia({ t: 'set', nome: k.nome, valor: rgb }); const novo = trocaCor(ta.value, k.nome, rgb); if (novo !== ta.value) { ta.value = novo; mudou(); }
    }
  });
  lat.addEventListener('change', ev => {
    const a = E.an; if (!a) return;
    const l = ev.target.closest('[data-pl]'), o = ev.target.closest('[data-po]');
    if (!l && !o) return;
    const c = l ? a.ligas[+l.dataset.pl] : a.opcoes[+o.dataset.po], v = l ? (c.booleano ? l.checked : (l.checked ? 1 : 0)) : +o.value;
    c.valor = l ? l.checked : v; envia({ t: 'set', nome: c.nome, valor: v });
    const txt = typeof v === 'boolean' ? (v ? 'True' : 'False') : String(v);
    const novo = ta.value.replace(new RegExp('^(' + c.nome + '\\s*=\\s*)(True|False|-?\\d+)', 'm'), (m0, ini) => ini + txt);
    if (novo !== ta.value) { ta.value = novo; mudou(); }
  });
  lat.addEventListener('click', ev => {
    const ed = ev.target.closest('[data-ed]'), ir = ev.target.closest('[data-ir]'), menu = ev.target.closest('[data-menu]'), bt = ev.target.closest('[data-pb]');
    if (ed) { const [t, i] = ed.dataset.ed.split(':'); editaControle(t, +i); }
    else if (ir) vaiParaLinha(+ir.dataset.ir);
    else if (menu) menuPecas(menu.dataset.menu === 'novo');
    else if (bt && E.an) { if (!E.rodando) return T.aviso('Execute o programa para usar o botão.', 3000); envia({ t: 'set', nome: E.an.botoes[+bt.dataset.pb].nome, valor: true }); }
  });
  lat.addEventListener('toggle', ev => { const k = ev.target.dataset && ev.target.dataset.guarda; if (k) { try { localStorage.setItem('wtex_pg_' + k, ev.target.open ? '1' : '0'); } catch (e) { /* sem armazenamento */ } } }, true);
  lat.addEventListener('pointerdown', ev => { const b = ev.target.closest('[data-tec]'); if (!b) return; b.setPointerCapture(ev.pointerId); envia({ t: 'keydown', tecla: b.dataset.tec, car: b.dataset.tec.length === 1 ? b.dataset.tec : '' }); b.dataset.down = '1'; cena.focus({ preventScroll: true }); });
  const solta = ev => { const b = ev.target.closest && ev.target.closest('[data-tec]'); if (b && b.dataset.down) { delete b.dataset.down; envia({ t: 'keyup', tecla: b.dataset.tec }); } };
  lat.addEventListener('pointerup', solta); lat.addEventListener('pointercancel', solta);

  /* ---------------------------------------------------------------- barra de ferramentas e código */
  ta.addEventListener('input', () => { E.fonte = 'livre'; E.alterado = true; msg('código alterado — Ctrl+Enter reinicia'); clearTimeout(E.rt); E.rt = setTimeout(analisa, 700); mudou(); });
  ta.addEventListener('keydown', ev => { if (ev.key === 'Tab') { ev.preventDefault(); const s = ta.selectionStart; ta.setRangeText('    ', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); } });
  root.addEventListener('keydown', ev => { if (E.vista === 'pygame' && ev.ctrlKey && ev.key === 'Enter') { ev.preventDefault(); executa(); } });
  pm.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-pg]'); if (!b) return; const a = b.dataset.pg;
    if (a === 'roda' || a === 'reinicia') { await analisa(); executa(); }
    else if (a === 'para') parar();
    else if (a === 'programas') galeria();
    else if (a === 'domodelo') { const m = M(); if (!m || !m.tipo) return T.aviso('Abra antes um modelo na aba Modelos.', 3500); doModelo(); }
    else if (a === 'pausa') { envia({ t: 'keydown', tecla: 'space', car: ' ' }); envia({ t: 'keyup', tecla: 'space' }); }
    else if (a === 'foto') capturaImagem();
    else if (a === 'snap') instantaneo();
    else if (a === 'cena') { parar(true); if (E.origem && T.desenho) T.desenho.modo(E.origem); }
    else if (a === 'codigo') pm.querySelector('.pg-cod-wrap').classList.toggle('oculto');
    else if (a === 'janela') { const r = await T.post('/api/wg/rodar', { codigo: ta.value, modo: 'janela' }).catch(e => ({ erro: e.message })); T.aviso(r.erro ? 'Não consegui abrir: ' + r.erro : 'Aberto numa janela do pygame (feche-a para voltar a rodar aqui).', 4000); }
  });
  /** programas pygame prontos (as simulações-modelo ficam na aba Modelos) */
  const podeTrocar = () => !E.alterado || confirm('Você alterou o código pygame atual. Substituir mesmo assim? (Cancele e use Salvar para guardá-lo.)');
  async function galeria() {
    const progs = await modelos();
    T.galeria({ chave: 'pygame', arquivo: { accept: '.py', usar: u => { if (podeTrocar()) abreCodigo(u.conteudo); } }, titulo: 'Programas pygame prontos', sub: 'edite o código; os controles se atualizam', itens: progs.map(m => ({ id: 'p:' + m.id, nome: m.nome, grupo: m.grupo || 'Pygame', icone: m.icone, desc: m.desc })), aoEscolher: async it => { if (!podeTrocar()) return; await abreCodigo(progs.find(m => 'p:' + m.id === it.id).codigo); } });
  }
  window.addEventListener('beforeunload', () => { if (E.rodando) navigator.sendBeacon && navigator.sendBeacon('/api/wg/pg/parar', '{}'); });
  /* ---------------------------------------------------------------- captura: imagem e código do instante */
  function janela(titulo, html, liga) {
    const m = document.createElement('div'); m.className = 'pg-modal'; m.innerHTML = `<div class="pg-mc"><div class="pg-mt"><b>${esc(titulo)}</b><span class="grow"></span><button type="button" class="btn sm" data-x>✕</button></div><div class="pg-mb">${html}</div></div>`;
    const fecha = () => m.remove(); m.addEventListener('click', ev => { if (ev.target === m || ev.target.closest('[data-x]')) fecha(); }); document.body.appendChild(m); liga(m, fecha); return m;
  }
  async function capturaImagem() {
    if (!img.getAttribute('src')) return T.aviso('Execute a simulação primeiro.', 3000);
    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight; cv.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise(r => cv.toBlob(r, 'image/png')), url = URL.createObjectURL(blob);
    janela('Imagem capturada' + (E.origem ? '' : ''), `<img class="pg-prev" src="${url}" alt=""><div class="pg-acs"><button type="button" class="btn sm primary" data-a="baixa">⬇ Baixar PNG</button><button type="button" class="btn sm" data-a="copia">📋 Copiar imagem</button><button type="button" class="btn sm" data-a="insere" title="Salva em figuras/ ao lado do documento e insere o \\includegraphics">⤓ Inserir no documento</button></div><div class="muted small">Dica: pause a simulação (⏯) antes de capturar para pegar um momento exato.</div>`, (m, fecha) => {
      m.addEventListener('click', async ev => {
        const b = ev.target.closest('[data-a]'); if (!b) return;
        if (b.dataset.a === 'baixa') { const a = document.createElement('a'); a.href = url; a.download = 'simulacao.png'; a.click(); }
        else if (b.dataset.a === 'copia') { try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]); T.aviso('Imagem copiada.', 2000); } catch (e) { T.aviso('Não consegui copiar (use Baixar).', 3500); } }
        else if (b.dataset.a === 'insere') {
          if (!T.S.caminho) return T.aviso('Salve o documento antes: a imagem vai para a pasta “figuras” ao lado do .tex.', 5000);
          const nome = 'simulacao_' + new Date().toISOString().slice(11, 19).replace(/:/g, '') + '.png';
          const r = await (await fetch('/api/imagem?caminho=' + encodeURIComponent(T.S.caminho) + '&nome=' + encodeURIComponent(nome), { method: 'POST', body: blob })).json().catch(() => ({}));
          if (!r.relativo) return T.aviso('Não consegui salvar a imagem em figuras/.', 4500);
          T.desenho.ponte.insere('\\begin{figure}[htbp]\n  \\centering\n  \\includegraphics[width=0.8\\textwidth]{' + r.relativo + '}\n  \\caption{Simulação num instante.}\n\\end{figure}', ['graphicx']); fecha();
        }
      });
    });
  }
  async function instantaneo() {
    if (!E.rodando) return T.aviso('Execute a simulação (e pause no momento desejado).', 3500);
    const r = await rota('estado', { id: E.sid }).catch(e => ({ ok: false, erro: e.message })); if (!r.ok) return T.aviso(r.erro || 'Não consegui ler o estado.', 5000);
    const cod = T.wscn.instantaneo(r.estado);
    janela('Instantâneo da simulação em código', `<div class="pg-acs"><button type="button" class="btn sm primary" data-f="tikz">TikZ</button><button type="button" class="btn sm" data-f="mpl">matplotlib</button></div><textarea class="de-tex pg-cod2" readonly spellcheck="false" rows="14"></textarea><div class="pg-acs"><button type="button" class="btn sm" data-a="copia">📋 Copiar</button><button type="button" class="btn sm" data-a="insere" data-t="tikz">⤓ Inserir TikZ no documento</button><button type="button" class="btn sm" data-a="paraTikz" data-t="tikz">⌨ Abrir no Código TikZ</button><button type="button" class="btn sm" data-a="paraPy" data-t="mpl">🐍 Abrir no Python</button></div><div class="muted small">Posições e ângulos são os do instante exato em que você pediu${r.estado.pausa ? ' (simulação pausada)' : ' (a simulação estava rodando: pause com ⏯ para um momento preciso)'}.</div>`, (m) => {
      let f = 'tikz'; const ta2 = m.querySelector('.pg-cod2'), mostra = () => { ta2.value = cod[f]; m.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('primary', b.dataset.f === f)); }; mostra();
      m.addEventListener('click', ev => { const b = ev.target.closest('[data-f],[data-a]'); if (!b) return; if (b.dataset.f) { f = b.dataset.f; mostra(); return; }
        const a = b.dataset.a; if (a === 'copia') navigator.clipboard.writeText(ta2.value).then(() => T.aviso('Copiado.', 1500)); else if (a === 'insere') T.desenho.ponte.insere(cod.tikz, []); else if (a === 'paraTikz') T.desenho.ponte.paraTikz(cod.tikz, []); else if (a === 'paraPy') T.desenho.ponte.paraPy(cod.mpl); });
    });
  }
  /** abre um código pygame na vista 🎮 (usado pelos botões “→ pygame” do 3D e das Funções) */
  async function abreCodigo(codigo, op) {
    E.fonte = 'livre'; E.origem = (op && op.origem) || ''; pm.querySelector('[data-pg=cena]').hidden = !E.origem; pm.querySelector('[data-pg=snap]').hidden = !E.origem; ta.value = codigo; if (root.hidden) parar(true); const m = M(); if (m) m.pygame = { codigo };
    if (root.hidden && T.desenho) T.desenho.modo('pyg');          // a aba chama mostra(), que analisa e executa
    else { await analisa(); executa(); }
    mudou();
  }
  async function doModelo() { E.fonte = 'modelo'; ta.value = ''; await modeloInicial(); await abreCodigo(ta.value); E.fonte = 'modelo'; }
  T.wsimPygame = { mostra, executa, parar, abreCodigo, doModelo, vaiParaLinha, estado: () => E, codigo: () => ta.value };
})(window.WTeX);
