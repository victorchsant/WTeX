/* WTeX — guia "Animações": gera vídeo a partir dos slides (beamer ou qualquer PDF) com narração e linha do tempo editável.
   Modo "Vídeo do Beamer": compila os slides (um por frame), lê as falas dos \note{…} / "% fala: …", escolhe a voz (Kokoro ou voz do Windows),
   ajusta tempos e monta o MP4 com ffmpeg (+ legenda .srt). O modo "LRender" é reservado para a etapa 5 (animações visuais).
   O trabalho pesado fica no servidor (video.py); aqui só se edita e se acompanha o progresso. */
(function (T) {
  'use strict';
  const root = document.getElementById('p-animacao'); if (!root) return;
  const esc = T.esc;
  const ls = { get(k, d) { try { const v = localStorage.getItem('wtex_anim_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('wtex_anim_' + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } } };
  const post = (u, b) => T.post(u, b || {});
  let projCam = null, proj = null, sel = 0, mot = null, modo = ls.get('modo', 'video'), timer = 0, salvaT = 0, audio = null;
  let larEsq = ls.get('larEsq', 270), larDir = ls.get('larDir', 290);
  let arqAtual = '';          // arquivo da guia de arquivos do formato Animação (vazio = o documento aberto)
  const caminho = () => arqAtual || T.S.caminho || '';
  const norm = c => String(c || '').replace(/\\/g, '/').toLowerCase();
  const fmt = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  root.innerHTML = `
    <div class="an-topo"><div class="an-marca"><b>LR</b>ender</div><span class="grow"></span><span class="an-msg muted"></span></div>
    <div class="an-guias"><div class="an-modos"><button type="button" data-an-modo="video">🎞 Apresentação</button><button type="button" data-an-modo="lrender" title="Animações visuais, narração e render do vídeo">🎬 Editor de Vídeo</button></div></div>
    <div class="an-corpo" data-an-p="video"></div>
    <div class="an-corpo an-lr" data-an-p="lrender" hidden><div class="an-lr-barra"></div><iframe class="an-lr-if" title="Editor de Vídeo" allow="microphone; camera; display-capture; fullscreen"></iframe></div>`;
  const $ = s => root.querySelector(s), msg = t => { $('.an-msg').textContent = t || ''; };
  let msgT = 0; const aviso = (t, ms) => { if (root.classList.contains('lr-no-editor') && T.aviso) { T.aviso(t, ms || 4000); return; } msg(t); clearTimeout(msgT); msgT = setTimeout(() => msg(''), ms || 4000); };
  /* No Editor de Vídeo, a barra "LRender" é a do próprio editor (com menu e projeto) e as guias dos modos ficam logo abaixo dela, dentro do quadro
     (lrender/dentro_wtex.js). As barras daqui só aparecem na Apresentação, ou enquanto o editor ainda não carregou. */
  function ajustaBarras() {
    const fr = root.querySelector('.an-lr-if'); let pronto = false;
    try { pronto = !!(fr && fr.contentDocument && fr.contentDocument.getElementById('lr-modos')); } catch (e) { /* ainda carregando */ }
    root.classList.toggle('lr-no-editor', modo === 'lrender' && pronto);
  }
  { const fr = root.querySelector('.an-lr-if'); fr.addEventListener('load', ajustaBarras); fr.addEventListener('wtex-editor-pronto', ajustaBarras); }

  /* ---------------------------------------------------------------- tela do vídeo */
  function montaVideo() {
    const c = $('[data-an-p=video]');
    c.style.setProperty('--an-esq', larEsq + 'px'); c.style.setProperty('--an-dir', larDir + 'px');
    c.innerHTML = `
      <div class="an-esq"><div class="an-barra"><button type="button" class="btn sm primary" data-an="prepara" title="Compila o documento e gera uma imagem por slide (um por frame, sem os passos de sobreposição)">⟳ Preparar slides</button>
        <button type="button" class="btn sm" data-an="ensaio" title="Grave a apresentação inteira numa fala só: você clica para passar os slides enquanto fala e o WTeX guarda o áudio e o tempo de cada slide">🎙 Gravar apresentação</button>
        <label class="ck" title="Marcado: um slide por frame (recomendado). Desmarcado: cada passo de sobreposição vira um slide."><input type="checkbox" class="an-handout" checked> um por frame</label></div>
        <div class="an-lista"></div></div>
      <div class="an-div" data-an-div="esq" title="Arraste para ajustar a largura"></div>
      <div class="an-meio"><div class="an-prev"></div><div class="an-fala"></div><div class="an-confs"><div class="an-cfg"></div><div class="an-ger"></div></div></div>`;
    desenha();
  }
  function desenha() {
    const c = $('[data-an-p=video]'); if (!c.querySelector('.an-lista')) return;
    desenhaLista(); desenhaFala(); desenhaCfg();
  }
  function estimaDur(s) {
    const palavras = ((s.fala || '').trim().split(/\s+/).filter(Boolean)).length, vel = (proj && proj.config.vel) || 1;
    const fala = s.audio && s.dur_gravada ? s.dur_gravada : (palavras ? palavras / (2.5 * vel) : 0);          // ~150 palavras/min
    if (s.marca) return Math.max(0.2, s.marca.fim - s.marca.ini);
    return Math.max(+s.dur_min || 0, +s.dur_fixa || 0, fala + (palavras ? +s.pausa_antes || 0 : 0) + (+s.pausa_depois || 0));
  }
  function desenhaLista() {
    const l = $('.an-lista');
    if (!proj) { l.innerHTML = '<div class="muted" style="padding:10px">Clique em <b>Preparar slides</b> para compilar o documento e montar a linha do tempo.</div>'; return; }
    const tot = proj.slides.filter(s => s.ativo).reduce((a, s) => a + estimaDur(s), 0);
    l.innerHTML = `<div class="an-tot muted">${proj.slides.filter(s => s.ativo).length} de ${proj.slides.length} slides · cerca de ${fmt(tot)}</div>` + proj.slides.map((s, i) => `<div class="an-it${i === sel ? ' sel' : ''}${s.ativo ? '' : ' off'}" data-i="${i}">
      <input type="checkbox" data-an="ativo" data-i="${i}" ${s.ativo ? 'checked' : ''} title="Entra no vídeo">
      <img src="/api/video/imagem?caminho=${encodeURIComponent(caminho())}&n=${s.pagina}&t=1&v=${proj.v || 0}" alt="">
      <span class="an-nome"><b>${s.pagina}.</b> ${esc(s.titulo)}<br><span class="muted small">${s.marca ? '🎙⏱ ' : s.audio ? '🎙 ' : ''}${s.fala ? esc(s.fala.slice(0, 46)) + (s.fala.length > 46 ? '…' : '') : 'sem fala'} · ${fmt(estimaDur(s))}</span></span>
      <span class="an-mv"><button type="button" class="btn sm" data-an="sobe" data-i="${i}" title="Sobe">↑</button><button type="button" class="btn sm" data-an="desce" data-i="${i}" title="Desce">↓</button></span></div>`).join('');
  }
  function desenhaFala() {
    const p = $('.an-prev'), f = $('.an-fala');
    if (!proj || !proj.slides[sel]) { p.innerHTML = ''; f.innerHTML = ''; return; }
    const s = proj.slides[sel];
    p.innerHTML = `<img src="/api/video/imagem?caminho=${encodeURIComponent(caminho())}&n=${s.pagina}&v=${proj.v || 0}" alt="slide ${s.pagina}">`;
    f.innerHTML = `<div class="an-tit"><b>Slide ${s.pagina}</b> — ${esc(s.titulo)}${proj.aviso && sel === 0 ? `<span class="an-aviso"> ⚠ ${esc(proj.aviso)}</span>` : ''}</div>
      <textarea class="an-ta" spellcheck="true" placeholder="Fala deste slide (vem dos \\note{…} ou de “% fala: …”; pode escrever aqui). Vazio = slide mudo.">${esc(s.fala || '')}</textarea>
      <div class="an-voz"><b>🎙 Narração própria</b><button type="button" class="btn sm ${gravando ? 'primary' : ''}" data-an="grava" title="Grava a sua voz neste slide (substitui a voz sintética)">${gravando ? '⏹ Parar gravação' : '🎙 Gravar minha voz'}</button><button type="button" class="btn sm" data-an="importa-audio" title="Usar um arquivo de áudio já gravado (wav, mp3, m4a, ogg…)">📂 Importar áudio…</button>${s.audio ? `<button type="button" class="btn sm" data-an="ouve-grav">▶ Ouvir</button><button type="button" class="btn sm" data-an="rm-grav" title="Voltar à voz sintética neste slide">🗑 Usar a voz sintética</button><span class="an-ok">✓ áudio próprio${s.dur_gravada ? ' (' + (+s.dur_gravada).toFixed(1) + ' s)' : ''}</span>` : '<span class="muted small">sem áudio próprio: este slide usa a voz sintética</span>'}</div>
      <div class="an-ctl"><button type="button" class="btn sm" data-an="ouvir" title="Gera a voz só deste slide e toca">▶ Ouvir</button>
        <label>Mínimo <input type="number" class="campo" data-an-k="dur_min" min="0" step="0.5" value="${s.dur_min}" style="width:56px"> s</label>
        <label>Pausa antes <input type="number" class="campo" data-an-k="pausa_antes" min="0" step="0.1" value="${s.pausa_antes}" style="width:56px"> s</label>
        <label>depois <input type="number" class="campo" data-an-k="pausa_depois" min="0" step="0.1" value="${s.pausa_depois}" style="width:56px"> s</label>
        <label title="0 = automático (duração da fala + pausas)">Fixar <input type="number" class="campo" data-an-k="dur_fixa" min="0" step="0.5" value="${s.dur_fixa || 0}" style="width:56px"> s</label>
        <span class="muted small an-est"></span></div>`;
    estimaTexto();
  }
  /** modo ensaio: grava a fala inteira e anota o instante em que cada slide foi passado (clique, Espaço ou →) */
  async function ensaio() {
    if (!proj) return aviso('Prepare os slides primeiro.');
    const lista = proj.slides.filter(s => s.ativo); if (!lista.length) return aviso('Nenhum slide marcado para o vídeo.');
    let fluxo; try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { return aviso('Sem acesso ao microfone: ' + e.message, 6000); }
    const ov = document.createElement('div'); ov.className = 'an-ens';
    ov.innerHTML = '<div class="an-ens-top"><b class="an-ens-st">Gravando…</b><span class="grow"></span><button type="button" class="btn sm" data-e="canc">✖ Cancelar</button><button type="button" class="btn sm primary" data-e="fim">⏹ Terminar e salvar</button></div><div class="an-ens-img"><img alt=""></div><div class="an-ens-fala"></div><div class="an-ens-bot"><button type="button" class="btn primary" data-e="prox">Próximo slide ▶</button><span class="muted small">Fale normalmente e passe os slides com este botão, a tecla Espaço ou →. No último slide, clique em Terminar.</span></div>';
    document.body.appendChild(ov);
    let k = 0, t0 = performance.now(), partes = [], marcas = [], rec = new MediaRecorder(fluxo), terminou = false, cancelado = false;
    const agora = () => (performance.now() - t0) / 1000;
    const mostra = () => { const s = lista[k]; ov.querySelector('img').src = `/api/video/imagem?caminho=${encodeURIComponent(caminho())}&n=${s.pagina}&v=${proj.v || 0}`; ov.querySelector('.an-ens-fala').textContent = s.fala || ''; ov.querySelector('[data-e=prox]').textContent = k === lista.length - 1 ? 'Último slide' : 'Próximo slide ▶'; };
    const tick = setInterval(() => { ov.querySelector('.an-ens-st').textContent = '● Gravando ' + fmt(agora()) + ' — slide ' + (k + 1) + ' de ' + lista.length; }, 300);
    rec.ondataavailable = e => { if (e.data.size) partes.push(e.data); };
    const prox = () => { if (k < lista.length - 1) { marcas.push({ pagina: lista[k].pagina, ini: marcas.length ? marcas[marcas.length - 1].fim : 0, fim: agora() }); k++; mostra(); } };
    const tecla = ev => { if ((window.TexAtalhos && window.TexAtalhos.casa(ev, 'ensaio_prox')) || ev.key === 'ArrowRight') { ev.preventDefault(); prox(); } else if (ev.key === 'Escape') fecha(true); };
    const limpa = () => { clearInterval(tick); document.removeEventListener('keydown', tecla, true); fluxo.getTracks().forEach(t => t.stop()); ov.remove(); };
    const fecha = cancela => { if (terminou) return; terminou = true; cancelado = !!cancela; const fimT = agora(); if (!cancela) marcas.push({ pagina: lista[k].pagina, ini: marcas.length ? marcas[marcas.length - 1].fim : 0, fim: fimT }); rec.stop(); };
    rec.onstop = async () => {
      limpa(); if (cancelado) return aviso('Gravação cancelada.', 3000);
      aviso('Salvando a gravação…', 60000);
      const blob = new Blob(partes, { type: rec.mimeType || 'audio/webm' }), b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
      const r = await post('/api/video/gravacao-continua', { caminho: caminho(), dados: b64, ext: /ogg/.test(blob.type) ? 'ogg' : 'webm' }).catch(e => ({ ok: false, erro: e.message }));
      if (!r.ok) return aviso('✖ ' + (r.erro || 'não consegui salvar a gravação'), 8000);
      proj.slides.forEach(s => { delete s.marca; }); marcas.forEach(m => { const s = proj.slides.find(x => x.pagina === m.pagina); if (s) s.marca = { ini: +m.ini.toFixed(3), fim: +Math.min(m.fim, r.dur).toFixed(3) }; });
      proj.continuo = { arquivo: r.arquivo, dur: r.dur }; salvaLogo(); desenha(); aviso('Gravação contínua salva (' + fmt(r.dur) + '), sincronizada com ' + marcas.length + ' slide(s). Ao gerar o vídeo ela substitui a voz sintética.', 8000);
    };
    ov.addEventListener('click', ev => { const b = ev.target.closest('[data-e]'); if (!b) return; if (b.dataset.e === 'prox') prox(); else if (b.dataset.e === 'fim') fecha(false); else if (b.dataset.e === 'canc') fecha(true); });
    document.addEventListener('keydown', tecla, true); mostra(); t0 = performance.now(); rec.start();
  }
  /** usa um arquivo de áudio como narração do slide (o servidor converte para wav) */
  function importaAudio() {
    const s = proj && proj.slides[sel]; if (!s) return; const pagina = s.pagina;
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*,.wav,.mp3,.m4a,.ogg,.webm,.flac';
    inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; aviso('Importando o áudio…', 30000);
      const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(f); });
      const r = await post('/api/video/gravacao', { caminho: caminho(), pagina, dados: b64, ext: (f.name.split('.').pop() || 'wav').toLowerCase().replace(/[^a-z0-9]/g, '') }).catch(e => ({ ok: false, erro: e.message }));
      const alvo = proj.slides.find(x => x.pagina === pagina);
      if (r.ok && alvo) { alvo.audio = r.audio; alvo.dur_gravada = r.dur; salvaLogo(); aviso('Áudio importado (' + r.dur.toFixed(1) + ' s) para o slide ' + pagina + '.', 5000); } else aviso('✖ ' + (r.erro || 'não consegui importar o áudio'), 7000);
      desenha();
    };
    inp.click();
  }
  /* ---- gravação do microfone por slide ---- */
  let gravando = false, gRec = null, gPartes = [];
  async function alternaGravacao() {
    const s = proj && proj.slides[sel]; if (!s) return;
    if (gravando) { gRec.stop(); return; }
    let fluxo; try { fluxo = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); } catch (e) { return aviso('Sem acesso ao microfone: ' + e.message, 6000); }
    const pagina = s.pagina; gPartes = []; gRec = new MediaRecorder(fluxo); gravando = true; desenhaFala(); aviso('Gravando o slide ' + pagina + '… clique em ⏹ Parar quando terminar.', 60000);
    gRec.ondataavailable = e => { if (e.data.size) gPartes.push(e.data); };
    gRec.onstop = async () => {
      fluxo.getTracks().forEach(t => t.stop()); gravando = false; const blob = new Blob(gPartes, { type: gRec.mimeType || 'audio/webm' });
      const b64 = await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
      const r = await post('/api/video/gravacao', { caminho: caminho(), pagina, dados: b64, ext: /ogg/.test(blob.type) ? 'ogg' : 'webm' }).catch(e => ({ ok: false, erro: e.message }));
      const alvo = proj.slides.find(x => x.pagina === pagina);
      if (r.ok && alvo) { alvo.audio = r.audio; alvo.dur_gravada = r.dur; aviso('Gravação salva (' + r.dur.toFixed(1) + ' s). Ela substitui a voz sintetizada neste slide.', 5000); salvaLogo(); } else aviso('✖ ' + (r.erro || 'não consegui salvar a gravação'), 7000);
      desenha();
    };
    gRec.start();
  }
  function estimaTexto() { const s = proj && proj.slides[sel], e = $('.an-est'); if (s && e) e.textContent = ((s.fala || '').trim().split(/\s+/).filter(Boolean).length) + ' palavras · ≈ ' + estimaDur(s).toFixed(1) + ' s'; }
  function desenhaCfg() {
    const d = $('.an-cfg'); if (!proj) { d.innerHTML = ''; $('.an-ger').innerHTML = ''; return; }
    const cf = proj.config, m = mot || { kokoro: {}, piper: {}, windows: {} };
    const lista = ((m[cf.motor] || {}).vozes || []).map(v => Array.isArray(v) ? { id: v[0], nome: v[1], idioma: '' } : v);
    if (!cf.voz || !lista.some(v => v.id === cf.voz)) cf.voz = (lista[0] || { id: '' }).id;
    const grupos = {}; lista.forEach(v => { (grupos[v.idioma || ''] = grupos[v.idioma || ''] || []).push(v); });
    const opMotor = (k, nome) => `<option value="${k}" ${cf.motor === k ? 'selected' : ''} ${(m[k] || {}).disponivel ? '' : 'disabled'}>${nome}${(m[k] || {}).disponivel ? '' : ' (não instalado: baixe em Gerenciar vozes)'}</option>`;
    const faltaMsg = (m[cf.motor] || {}).falta;
    const ct = proj.continuo, nMarc = proj.slides.filter(s => s.marca).length;
    d.innerHTML = `<div class="an-tit"><b>Narração</b></div>
      <div class="an-voz">${ct && nMarc ? `<span class="an-ok">✓ gravação contínua (${fmt(ct.dur)}) sincronizada com ${nMarc} slide(s)</span><button type="button" class="btn sm" data-an="ouve-cont">▶ Ouvir</button><button type="button" class="btn sm" data-an="ensaio">🎙 Gravar de novo</button><button type="button" class="btn sm" data-an="rm-cont" title="Remove a gravação contínua e as marcas de tempo">🗑</button>` : '<span class="muted small">Sem gravação contínua. Use <b>🎙 Gravar apresentação</b> para falar e passar os slides de uma vez.</span>'}</div>
      <label class="an-l"><span>Motor</span><select class="campo" data-an-c="motor">${opMotor('kokoro', 'Kokoro')}${opMotor('piper', 'Piper')}${opMotor('windows', 'Voz do Windows')}</select></label>
      <label class="an-l"><span>Voz</span><select class="campo" data-an-c="voz">${Object.keys(grupos).map(g => `<optgroup label="${esc(g || 'Vozes')}">${grupos[g].map(v => `<option value="${esc(v.id)}" ${cf.voz === v.id ? 'selected' : ''}>${esc(v.nome)}</option>`).join('')}</optgroup>`).join('')}</select></label>
      ${faltaMsg ? `<div class="muted small">${esc(faltaMsg)} <button type="button" class="btn sm primary" data-an="vozes">⬇ Baixar agora…</button></div>` : ''}
      <label class="an-l"><span></span><button type="button" class="btn sm" data-an="vozes" title="Escolher o motor de voz e baixar idiomas e vozes">⚙ Gerenciar vozes e idiomas…</button></label>
      <label class="an-l"><span>Velocidade</span><input type="range" min="0.7" max="1.4" step="0.02" value="${cf.vel}" data-an-c="vel"><span class="an-v">${(+cf.vel).toFixed(2)}×</span></label>
      <div class="an-tit"><b>Vídeo</b></div>
      <label class="an-l"><span>Resolução</span><select class="campo" data-an-c="altura">${[[720, '1280×720'], [1080, '1920×1080'], [1440, '2560×1440']].map(([v, n]) => `<option value="${v}" ${+cf.altura === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
      <label class="an-l"><span>Quadros/s</span><select class="campo" data-an-c="fps">${[24, 30, 60].map(v => `<option ${+cf.fps === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="an-l"><span>Transição</span><input type="range" min="0" max="1" step="0.05" value="${cf.transicao}" data-an-c="transicao"><span class="an-v">${(+cf.transicao).toFixed(2)} s</span></label>
      <label class="an-l"><span>Fundo</span><input type="color" value="${esc(cf.fundo || '#ffffff')}" data-an-c="fundo"></label>
      <label class="an-l"><span></span><label class="ck"><input type="checkbox" data-an-c="legenda_srt" ${cf.legenda_srt ? 'checked' : ''}> gerar legenda (.srt)</label></label>`;
    $('.an-ger').innerHTML = `<button type="button" class="btn primary" data-an="gera" ${proj.slides.some(s => s.ativo) ? '' : 'disabled'}>🎞 Gerar vídeo</button> <button type="button" class="btn" data-an="lr" title="Cria um projeto do Editor de Vídeo com estes slides e a narração, para acrescentar animações, áudio gravado e efeitos">🎬 Levar para o Editor de Vídeo</button><div class="an-prog" hidden><div></div></div><div class="an-gmsg small"></div>`;
  }


  /* ---------------------------------------------------------------- gerenciador de vozes: motores, idiomas, download */
  let gv = null, gvTimer = 0, gvFiltro = '', gvAberto = {};
  const botaoJob = (item, jobs, rotuloBaixar, rotuloOk) => {
    const j = (jobs || {})[item];
    if (j && j.ativo) return `<span class="gv-job"><span class="an-prog" style="display:inline-block;width:110px"><span style="display:block;height:100%;width:${Math.round(j.pct * 100)}%;background:#4a8cff"></span></span> <span class="muted small">${esc(j.msg)}</span></span>`;
    if (j && j.erro) return `<span class="ferr-e small">✖ ${esc(j.erro).slice(0, 160)}</span> <button type="button" class="btn sm" data-gv="instalar" data-item="${esc(item)}">Tentar de novo</button>`;
    return rotuloOk ? `<span class="ferr-i small">✓ ${rotuloOk}</span> <button type="button" class="btn sm" data-gv="remover" data-item="${esc(item)}">Remover</button>` : `<button type="button" class="btn sm primary" data-gv="instalar" data-item="${esc(item)}">${rotuloBaixar}</button>`;
  };
  async function abreVozes() {
    if (gv) return;
    gv = document.createElement('div'); gv.className = 'dlg-fundo';
    gv.innerHTML = '<div class="dlg-pacotes gv-caixa" role="dialog" aria-modal="true"><div class="gv-corpo"><div class="muted" style="padding:14px">Carregando o catálogo de vozes…</div></div><div class="dlg-bt"><button type="button" class="btn" data-gv="fecha">Fechar</button></div></div>';
    document.body.appendChild(gv);
    gv.addEventListener('click', async ev => {
      if (ev.target === gv) return fechaVozes();
      const b = ev.target.closest('[data-gv]'); if (!b) return;
      if (b.dataset.gv === 'fecha') return fechaVozes();
      if (b.dataset.gv === 'instalar') { await post('/api/video/vozes-instalar', { item: b.dataset.item }); return atualizaVozes(); }
      if (b.dataset.gv === 'remover') { await post('/api/video/vozes-remover', { item: b.dataset.item }); await carregaMotores(true); return atualizaVozes(true); }
    });
    gv.addEventListener('toggle', ev => { const d = ev.target; if (d.dataset && d.dataset.cod) gvAberto[d.dataset.cod] = d.open; }, true);
    gv.addEventListener('input', ev => { if (ev.target.classList.contains('gv-busca')) { gvFiltro = ev.target.value; desenhaVozes(); const i = gv.querySelector('.gv-busca'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); } });
    await atualizaVozes(true);
  }
  function fechaVozes() { clearTimeout(gvTimer); if (gv) gv.remove(); gv = null; carregaMotores(true).then(() => { if (proj) desenhaCfg(); }); }
  let gvDados = null;
  async function atualizaVozes(completo) {
    if (!gv) return;
    try { gvDados = completo || !gvDados ? await post('/api/video/vozes') : Object.assign(gvDados, await post('/api/video/vozes-jobs')); } catch (e) { return; }
    desenhaVozes();
    const ativo = Object.values(gvDados.jobs || {}).some(j => j.ativo);
    clearTimeout(gvTimer);
    if (ativo) gvTimer = setTimeout(() => atualizaVozes(false), 1000);
    else if (gvDados && gvDados._prev_ativo) { gvDados._prev_ativo = false; atualizaVozes(true); }
    if (ativo) gvDados._prev_ativo = true;
  }
  /** licença dos dados de cada voz do Piper (cartão da voz); as que restringem ou não dizem ficam destacadas */
  function seloVoz(v) {
    const R = { livre: ['livre', ''], credito: ['exige crédito', ''], sa: ['crédito e compartilha igual', ''], agpl: ['AGPL', 'ferr-a'], nc: ['⚠ NÃO COMERCIAL', 'ferr-e'], indefinida: ['⚠ licença não clara', 'ferr-a'], nao_lida: ['licença não conferida', 'muted'] };
    const [n, cl] = R[v.classe] || R.nao_lida;
    return `<span class="small ${cl || 'muted'}" title="${esc(v.licenca ? 'Cartão da voz: ' + v.licenca : 'Confira o cartão da voz (MODEL_CARD) antes de usar o áudio.')}">· ${n}</span>`;
  }
  function desenhaVozes() {
    if (!gv || !gvDados) return;
    const c = gvDados, jobs = c.jobs || {}, k = c.kokoro, p = c.piper, f = gvFiltro.trim().toLowerCase();
    const kok = k.idiomas.map(i => `<div class="gv-idioma"><b>${esc(i.nome)}</b> <span class="muted small">${i.vozes.map(v => v.split('_')[1]).join(', ')}</span></div>`).join('');
    const piperIdiomas = p.idiomas.filter(i => !f || (i.nome + ' ' + i.codigo).toLowerCase().includes(f) || i.vozes.some(v => v.nome.toLowerCase().includes(f))).map(i => {
      const inst = i.vozes.filter(v => v.instalada).length;
      return `<details class="gv-det" data-cod="${esc(i.codigo)}" ${gvAberto[i.codigo] || f ? 'open' : ''}><summary><b>${esc(i.nome)}</b> <span class="muted small">${i.vozes.length} vozes${inst ? ' · ' + inst + ' baixada(s)' : ''}</span></summary>
        ${i.vozes.map(v => `<div class="gv-voz"><span>${esc(v.nome)} <span class="muted small">${v.mb} MB</span> ${seloVoz(v)}</span><span>${botaoJob('piper:' + v.id, jobs, 'Baixar', v.instalada ? 'baixada' : '')}</span></div>`).join('')}</details>`;
    }).join('');
    gv.querySelector('.gv-corpo').innerHTML = `<h3>Vozes e idiomas</h3>
      <p class="small muted">Escolha o motor de voz e baixe só o que for usar. Os arquivos vêm das fontes oficiais, uma vez, e depois funcionam sem internet. <b>Cada voz do Piper tem a própria licença</b> (indicada ao lado): confira antes de usar o áudio, sobretudo em trabalho comercial.</p>
      <div class="gv-sec"><h4>Kokoro <span class="muted small">— qualidade alta, vários idiomas num só modelo</span></h4>
        <div class="gv-voz"><span>Modelo e vozes (${k.mb} MB)</span><span>${botaoJob('kokoro', jobs, 'Baixar', k.modelo ? 'baixado' : '')}</span></div>
        <p class="small muted">Licenças: o modelo Kokoro é Apache-2.0 e o pacote kokoro-onnx é MIT, mas a instalação traz junto <b>componentes GPL-3.0</b> (phonemizer e eSpeak NG).</p>
        <div class="gv-voz"><span>Pacote Python <code>kokoro-onnx</code> <span class="muted small">(instala no Python do WTeX)</span></span><span>${botaoJob('kokoro-pkg', jobs, 'Instalar', k.pacote ? 'instalado' : '')}</span></div>
        <details class="gv-det" data-cod="_kok"><summary>Idiomas e vozes do Kokoro</summary>${kok}</details></div>
      <div class="gv-sec"><h4>Piper <span class="muted small">— leve e rápido, uma voz por idioma (muitos idiomas)</span></h4>
        <div class="gv-voz"><span>Pacote Piper <code>piper-tts</code> (cerca de ${p.mb} MB) <span class="muted small">(instala no WTeX)</span></span><span>${botaoJob('piper', jobs, 'Baixar', p.binario ? 'instalado' : '')}</span></div>
        <input class="campo gv-busca" placeholder="Buscar idioma ou voz (português, español, deutsch…)" value="${esc(gvFiltro)}" style="width:100%;margin:6px 0">
        <div class="gv-lista">${piperIdiomas || '<div class="muted">Nenhum idioma com esse filtro (ou sem internet para ler o catálogo).</div>'}</div></div>
      <div class="gv-sec"><h4>Voz do Windows <span class="muted small">— já instalada no computador</span></h4>
        ${c.windows.vozes.length ? c.windows.vozes.map(v => `<div class="gv-idioma">${esc(v.nome)}</div>`).join('') : '<div class="muted small">Nenhuma voz encontrada.</div>'}
        <div class="muted small">Para mais vozes do Windows: Configurações › Hora e idioma › Fala.</div></div>`;
  }

  /* ---------------------------------------------------------------- ações */
  function salvaLogo() { clearTimeout(salvaT); salvaT = setTimeout(() => { if (proj) post('/api/video/projeto', { caminho: caminho(), projeto: proj }); }, 600); }
  async function prepara() {
    const b = $('[data-an=prepara]'); b.disabled = true; msg('Compilando os slides…');
    try {
      const r = await post('/api/video/preparar', { caminho: caminho(), texto: (arqAtual && norm(arqAtual) !== norm(T.S.caminho)) ? '' : T.textoCompleto(), handout: $('.an-handout').checked });
      if (!r.ok) { aviso('✖ ' + (r.erro || 'erro'), 9000); }
      else { proj = r.projeto; proj.v = Date.now(); sel = 0; msg(''); desenha(); aviso('✓ ' + proj.slides.length + ' slides prontos.'); }
    } catch (e) { aviso('✖ ' + e.message, 8000); }
    b.disabled = false;
  }
  async function ouvir(b) {
    const s = proj.slides[sel]; if (!(s.fala || '').trim()) return aviso('Este slide não tem fala.');
    b.disabled = true; const t0 = b.textContent; b.textContent = 'Gerando…';
    const r = await post('/api/video/voz', { caminho: caminho(), texto: s.fala.trim(), config: proj.config });
    b.disabled = false; b.textContent = t0;
    if (!r.ok) return aviso('✖ ' + (r.erro || 'a voz falhou'), 8000);
    if (audio) audio.pause(); audio = new Audio(r.url); audio.play(); aviso('Fala de ' + r.dur.toFixed(1) + ' s');
  }
  async function gera() {
    const g = $('.an-ger'); g.querySelector('[data-an=gera]').disabled = true; g.querySelector('.an-prog').hidden = false;
    const r = await post('/api/video/render', { caminho: caminho(), projeto: proj });
    if (!r.ok) { g.querySelector('.an-gmsg').textContent = '✖ ' + r.erro; g.querySelector('[data-an=gera]').disabled = false; return; }
    const acompanha = async () => {
      const e = await post('/api/video/progresso'), gm = $('.an-gmsg'), bar = $('.an-prog > div'); if (!gm) return;
      bar.style.width = Math.round(e.pct * 100) + '%';
      if (e.ativo) { gm.textContent = e.msg; timer = setTimeout(acompanha, 900); return; }
      $('[data-an=gera]').disabled = false;
      if (e.erro) gm.innerHTML = '<span class="ferr-e">✖ ' + esc(e.erro) + '</span>';
      else gm.innerHTML = `✓ ${esc(e.msg)}<br><code>${esc(e.saida)}</code><br><button type="button" class="btn sm" data-an="abre-video">▶ Abrir o vídeo</button> <button type="button" class="btn sm" data-an="abre-pasta">Mostrar na pasta</button>`;
    };
    acompanha();
  }
  async function carregaMotores(recarrega) {
    try { const r = await post('/api/video/estado', { caminho: caminho() }); mot = r; if (!proj && r.projeto && !recarrega) { proj = r.projeto; proj.v = 1; } } catch (e) { /* sem servidor */ }
  }
  root.addEventListener('click', async ev => {
    const bm = ev.target.closest('[data-an-modo]'); if (bm) { setModo(bm.dataset.anModo); return; }
    const dv = ev.target.closest('[data-an-div]'); if (dv) return;
    const it = ev.target.closest('.an-it');
    const b = ev.target.closest('[data-an]');
    if (!b) { if (it && proj) { sel = +it.dataset.i; desenhaLista(); desenhaFala(); } return; }
    const a = b.dataset.an, i = +b.dataset.i;
    if (a === 'prepara') prepara();
    else if (a === 'ouvir') ouvir(b);
    else if (a === 'grava') alternaGravacao();
    else if (a === 'importa-audio') importaAudio();
    else if (a === 'ensaio') ensaio();
    else if (a === 'ouve-cont') { const r = await post('/api/video/gravacao-ouvir', { caminho: caminho(), audio: proj.continuo.arquivo }).catch(() => null); if (r && r.ok) { if (audio) audio.pause(); audio = new Audio(r.url); audio.play(); } }
    else if (a === 'rm-cont') { delete proj.continuo; proj.slides.forEach(s => { delete s.marca; }); salvaLogo(); desenha(); aviso('Gravação contínua removida.', 3000); }
    else if (a === 'ouve-grav') { const s = proj.slides[sel]; if (s && s.audio) { const r = await post('/api/video/gravacao-ouvir', { caminho: caminho(), audio: s.audio }).catch(() => null); if (r && r.ok) { if (audio) audio.pause(); audio = new Audio(r.url); audio.play(); } } }
    else if (a === 'rm-grav') { const s = proj.slides[sel]; if (s) { delete s.audio; delete s.dur_gravada; salvaLogo(); desenha(); aviso('Voltou à voz sintetizada neste slide.', 3000); } }
    else if (a === 'gera') gera();
    else if (a === 'vozes') abreVozes();
    else if (a === 'lr') levaParaLR(b);
    else if (a === 'lr-instala') { await post('/api/lr/instalar_render'); acompanhaLR(); }
    else if (a === 'abre-video') post('/api/video/abrir', {}); else if (a === 'abre-pasta') post('/api/video/abrir', { pasta: true });
    else if (a === 'sobe' && i > 0) { const s = proj.slides; [s[i - 1], s[i]] = [s[i], s[i - 1]]; if (sel === i) sel--; else if (sel === i - 1) sel++; desenha(); salvaLogo(); }
    else if (a === 'desce' && i < proj.slides.length - 1) { const s = proj.slides; [s[i + 1], s[i]] = [s[i], s[i + 1]]; if (sel === i) sel++; else if (sel === i + 1) sel--; desenha(); salvaLogo(); }
  });
  root.addEventListener('change', ev => {
    const t = ev.target; if (!proj) return;
    if (t.dataset.an === 'ativo') { proj.slides[+t.dataset.i].ativo = t.checked; desenhaLista(); desenhaCfg(); salvaLogo(); return; }
    const kc = t.dataset.anC;
    if (kc) { proj.config[kc] = t.type === 'checkbox' ? t.checked : (t.type === 'range' || t.tagName === 'SELECT' && /^(altura|fps)$/.test(kc) ? +t.value : t.value); if (kc === 'motor') { proj.config.voz = ''; desenhaCfg(); } salvaLogo(); }
  });
  root.addEventListener('input', ev => {
    const t = ev.target; if (!proj) return;
    if (t.classList.contains('an-ta')) { const s = proj.slides[sel]; s.fala = t.value; s.editado = true; estimaTexto(); salvaLogo(); const n = $(`.an-it[data-i="${sel}"] .an-nome .small`); if (n) n.textContent = (s.fala ? s.fala.slice(0, 46) + (s.fala.length > 46 ? '…' : '') : 'sem fala') + ' · ' + fmt(estimaDur(s)); return; }
    if (t.dataset.anK) { proj.slides[sel][t.dataset.anK] = +t.value || 0; estimaTexto(); salvaLogo(); return; }
    if (t.dataset.anC && t.type === 'range') { proj.config[t.dataset.anC] = +t.value; const v = t.parentNode.querySelector('.an-v'); if (v) v.textContent = (+t.value).toFixed(2) + (t.dataset.anC === 'vel' ? '×' : ' s'); salvaLogo(); }
  });
  /* divisórias arrastáveis (largura da lista de slides e da lateral de configuração) */
  root.addEventListener('pointerdown', ev => {
    const dv = ev.target.closest('[data-an-div]'); if (!dv) return; ev.preventDefault();
    const lado = dv.dataset.anDiv, c = $('[data-an-p=video]'), x0 = ev.clientX, v0 = lado === 'esq' ? larEsq : larDir;
    dv.setPointerCapture(ev.pointerId); dv.classList.add('on');
    const mv = e => { const d = e.clientX - x0, v = Math.max(160, Math.min(600, lado === 'esq' ? v0 + d : v0 - d)); if (lado === 'esq') larEsq = v; else larDir = v; c.style.setProperty('--an-' + lado, v + 'px'); };
    const up = () => { dv.classList.remove('on'); dv.removeEventListener('pointermove', mv); dv.removeEventListener('pointerup', up); ls.set('larEsq', larEsq); ls.set('larDir', larDir); };
    dv.addEventListener('pointermove', mv); dv.addEventListener('pointerup', up);
  });
  root.addEventListener('dblclick', ev => { const dv = ev.target.closest('[data-an-div]'); if (!dv) return; if (dv.dataset.anDiv === 'esq') larEsq = 270; else larDir = 290; const c = $('[data-an-p=video]'); c.style.setProperty('--an-esq', larEsq + 'px'); c.style.setProperty('--an-dir', larDir + 'px'); ls.set('larEsq', larEsq); ls.set('larDir', larDir); });


  /* ---------------------------------------------------------------- LRender embutido (editor de vídeo com animações HTML/Manim) */
  let lrProj = ls.get('lrProj', '');          // projeto do LRender que fica aberto (lembrado); na primeira vez, o vídeo de exemplo
  async function montaLR(projNome) {
    const bar = root.querySelector('.an-lr-barra'), fr = root.querySelector('.an-lr-if');
    if (projNome !== undefined) { lrProj = projNome; ls.set('lrProj', lrProj); }
    if (!lrProj) { const ex = await (await fetch('/api/exemplo_animacao')).json().catch(() => ({})); lrProj = ex.projeto_lr || ''; }
    const alvo = '/lr/' + (lrProj ? '?proj=' + encodeURIComponent(lrProj) : '');
    if (!fr.getAttribute('src') || (lrProj && fr.dataset.proj !== lrProj && !fr.dataset.manter)) { fr.dataset.proj = lrProj; fr.src = alvo; }          // o editor abre já; a barra de estado preenche depois
    let e = null; try { e = await (await fetch('/api/lr/estado')).json(); } catch (er) { bar.innerHTML = '<span class="ferr-e">Editor de Vídeo indisponível: ' + esc(er.message) + '</span>'; return; }
    const a = e.ambiente || {}, ok = v => (v ? '<b class="ferr-i">✓</b>' : '<b class="ferr-e">✗</b>');
    bar.title = 'Python do render: ' + (a.python || '—');
    bar.innerHTML = `<b>Editor de Vídeo</b><span class="muted">ffmpeg ${ok(e.ffmpeg)} · vozes ${e.vozes ? '<b class="ferr-i">' + e.vozes + '</b>' : '<b class="ferr-e">0</b>'} · HTML ${ok(a.playwright && a.chromium)} · Manim ${ok(a.manim)}</span><span class="grow"></span>`
      + (!(a.playwright && a.chromium) ? '<button type="button" class="btn sm" data-an="lr-instala" title="Instala o Playwright e baixa o Chromium (cerca de 150 MB) no Python do render">Instalar render HTML</button>' : '')
      + (e.instalando && e.instalando.ativo ? `<span class="muted">${esc(e.instalando.msg)}</span>` : '') + (e.instalando && e.instalando.erro ? `<span class="ferr-e">${esc(e.instalando.erro).slice(0, 120)}</span>` : '');
  }
  /** abre o LRender já com a galeria de modelos de animação */
  async function modelosLR() {
    window.WTeX.formato('animacao'); setModo('lrender'); await montaLR('');
    const fr = root.querySelector('.an-lr-if'); fr.dataset.proj = ''; fr.src = '/lr/?modelos=1&t=' + Date.now();
  }
  async function acompanhaLR() { await montaLR(); const e = await (await fetch('/api/lr/estado')).json(); if (e.instalando && e.instalando.ativo) setTimeout(acompanhaLR, 1500); }
  async function levaParaLR(b) {
    if (!proj) return aviso('Prepare os slides primeiro.');
    b.disabled = true; const t0 = b.textContent; b.textContent = 'Criando o projeto…';
    try {
      await post('/api/video/projeto', { caminho: caminho(), projeto: proj });
      const r = await (await fetch('/api/lr/importar_beamer', { method: 'POST', body: JSON.stringify({ caminho: caminho() }) })).json();
      if (r.erro || !r.ok) throw new Error(r.erro || 'falhou');
      setModo('lrender'); await montaLR(r.projeto); aviso('Projeto “' + r.projeto + '” criado no Editor de Vídeo.', 4500);
    } catch (e) { aviso('✖ ' + e.message, 8000); }
    b.disabled = false; b.textContent = t0;
  }

  function setModo(m) {
    modo = ['video', 'lrender'].includes(m) ? m : 'video'; ls.set('modo', modo);
    root.querySelectorAll('.an-corpo').forEach(c => { c.hidden = c.dataset.anP !== modo; });
    root.querySelectorAll('[data-an-modo]').forEach(b => b.classList.toggle('on', b.dataset.anModo === modo));
    if (modo === 'lrender') montaLR();
    ajustaBarras();
  }
  const mostra = async () => {          // mostra a tela na hora e preenche vozes/projeto quando o servidor responder
    projCam = caminho(); proj = null; setModo(modo); if (!root.querySelector('.an-lista')) montaVideo(); else desenha();
    await carregaMotores(); if (root.querySelector('.an-lista')) desenha();
  };
  const abre = () => T.formato('animacao');
  /** troca o arquivo trabalhado (guia de arquivos do formato Animação) */
  async function abreArquivo(c) {
    arqAtual = c || ''; projCam = caminho(); proj = null; sel = 0;
    if (root.querySelector('.an-lista')) desenha(); else montaVideo();
    await carregaMotores();
    if (root.querySelector('.an-lista')) desenha();
  }
  let autoPrep = false;
  /** o beamer de exemplo: se ainda não tem slides preparados, compila sozinho (uma vez por sessão) para o usuário já ver a lista */
  async function preparaSeVazio() {
    if (autoPrep) return; autoPrep = true;
    for (let i = 0; i < 10 && !proj; i++) await new Promise(r => setTimeout(r, 400));
    if (!(proj && proj.slides && proj.slides.length) && root.querySelector('[data-an=prepara]') && document.body.dataset.fmt === 'animacao') prepara();
  }
  T.animacao = { setModo, abre, mostra, abreArquivo, modelosLR, preparaSeVazio, abreLR: async n => { setModo('lrender'); await montaLR(n); }, arquivo: () => arqAtual };
    /* cada documento tem o seu projeto de vídeo: ao trocar de guia de arquivo, recarrega o do documento atual */
  setInterval(async () => {
    if (document.body.dataset.fmt !== 'animacao' || caminho() === projCam) return;
    projCam = caminho(); proj = null; sel = 0; await carregaMotores(true);
    try { const r = await post('/api/video/estado', { caminho: projCam }); if (r.projeto) { proj = r.projeto; proj.v = Date.now(); } } catch (e) { /* ignora */ }
    if (root.querySelector('.an-lista')) desenha();
  }, 1200);
  setModo(modo);
})(window.WTeX);
