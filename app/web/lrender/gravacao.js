/* Editor de Vídeo — gravar a tela, a câmera e a voz direto para a linha do tempo.
 * Cada fonte é gravada numa faixa separada (dá para mover ou tirar a câmera depois, sem gravar de novo); as faixas entram alinhadas
 * pelo instante em que cada gravador começou. Os pedaços vão para o disco enquanto se grava. Nada começa sem o clique da pessoa,
 * nada sai do computador, e quem escolhe a tela é a própria pessoa, na janela do navegador. */
(() => {
  'use strict';
  const LR = window.LR;
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const App = () => window.LRapp, E = () => window.E;
  const enc = encodeURIComponent;
  const dorme = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  /* a barra de gravação fica na janela de cima (a do WTeX), para continuar à vista em qualquer área do programa */
  const topo = (() => { try { return window.top.document ? window.top : window; } catch (e) { return window; } })();
  let G = null, previa = null;          // gravação em andamento · fluxo da prévia da câmera

  const modo = () => $('input[name=gvmodo]:checked').value;
  const usaTela = (m) => m !== 'camera', usaCamera = (m) => m !== 'tela';
  const estado = (t) => { $('#gv-estado').textContent = t || ''; };
  /* dentro do WTeX o editor é um quadro; a marca avisa o programa para não recarregá-lo ao trocar de área */
  const quadro = (() => { try { return window.frameElement; } catch (e) { return null; } })();
  const mantem = () => { if (quadro) quadro.setAttribute('data-manter', '1'); };
  /* só solta depois que a pessoa passou alguns segundos vendo o editor de novo: assim a gravação recém-inserida e o desfazer continuam lá */
  let soltaT = 0;
  function libera() {
    if (!quadro) return;
    clearInterval(soltaT);
    let visto = 0;
    soltaT = setInterval(() => {
      if (G) return clearInterval(soltaT);          // começou outra gravação
      visto = quadro.getClientRects().length && quadro.offsetWidth > 0 ? visto + 1 : 0;          // sem retângulo = área escondida
      if (visto >= 5) { clearInterval(soltaT); quadro.removeAttribute('data-manter'); }
    }, 1000);
  }

  function ajustaCampos() {
    const m = modo();
    $$('#dlg-gravar [data-gv="tela"]').forEach((e) => (e.hidden = !usaTela(m)));
    $$('#dlg-gravar [data-gv="camera"]').forEach((e) => (e.hidden = !usaCamera(m)));
    $('#gv-mic-l').hidden = !$('#gv-mic').checked;
    if (!usaCamera(m)) paraPrevia();
  }
  async function listaAparelhos() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
    const l = await navigator.mediaDevices.enumerateDevices();
    for (const [sel, tipo, nome] of [['#gv-cam', 'videoinput', 'Câmera'], ['#gv-micro', 'audioinput', 'Microfone']]) {
      const cx = $(sel), antes = cx.value, its = l.filter((d) => d.kind === tipo && d.deviceId && d.deviceId !== 'default' && d.deviceId !== 'communications');
      cx.innerHTML = '<option value="">padrão do sistema</option>' + its.map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || nome + ' ' + (i + 1))}</option>`).join('');
      if ([...cx.options].some((o) => o.value === antes)) cx.value = antes;
    }
  }
  const pedeCamera = () => ({ video: Object.assign({ width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } }, $('#gv-cam').value ? { deviceId: { exact: $('#gv-cam').value } } : {}) });
  const pedeMic = () => ({ audio: Object.assign({ echoCancellation: true, noiseSuppression: true }, $('#gv-micro').value ? { deviceId: { exact: $('#gv-micro').value } } : {}) });

  function paraPrevia() { if (previa) previa.getTracks().forEach((t) => t.stop()); previa = null; const v = $('#gv-video'); if (v) { v.srcObject = null; v.hidden = true; } const b = $('#gv-ver'); if (b) b.textContent = 'Ver a câmera'; }
  async function verCamera() {
    if (previa) return paraPrevia();
    try { previa = await navigator.mediaDevices.getUserMedia(pedeCamera()); } catch (e) { return estado(explica(e, 'a câmera')); }
    const v = $('#gv-video'); v.srcObject = previa; v.hidden = false; $('#gv-ver').textContent = 'Fechar a câmera'; estado(''); listaAparelhos();
  }

  function explica(e, oque) {
    const n = e && e.name;
    if (n === 'NotAllowedError') return `Sem permissão para ${oque}. Permita no aviso do navegador (ou nas Configurações de privacidade do Windows) e tente de novo. Se não aparecer aviso nenhum, esta janela pode estar bloqueando: abra o WTeX no navegador.`;
    if (n === 'NotFoundError' || n === 'OverconstrainedError') return `Não encontrei ${oque}. Confira se está ligado e escolha outro na lista.`;
    if (n === 'NotReadableError') return `Não consegui usar ${oque}: outro programa pode estar usando.`;
    if (n === 'NotSupportedError' || n === 'TypeError') return `Esta janela não permite capturar ${oque}. Abra o WTeX no navegador (Edge ou Chrome).`;
    return `Não consegui capturar ${oque}: ${(e && e.message) || e}`;
  }

  /* pede as fontes ao navegador. A tela vem primeiro: o navegador exige que o pedido saia direto do clique */
  async function capta(m, teste) {
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia || (usaTela(m) && !md.getDisplayMedia)) throw new Error('Esta janela não permite gravar. Abra o WTeX no navegador (Edge ou Chrome).');
    if (typeof MediaRecorder === 'undefined') throw new Error('Este navegador não tem o gravador de vídeo.');
    const f = {};
    try {
      if (usaTela(m)) {
        const q = { video: { frameRate: { ideal: 30 } }, audio: $('#gv-som').checked };
        if ($('#gv-cliques').checked) q.preferCurrentTab = true;
        try { f.tela = await md.getDisplayMedia(q); } catch (e) { throw new Error(explica(e, 'a tela')); }
      }
      paraPrevia();
      if (usaCamera(m)) try { f.camera = await md.getUserMedia(pedeCamera()); } catch (e) { throw new Error(explica(e, 'a câmera')); }
      if ($('#gv-mic').checked) try { f.voz = await md.getUserMedia(pedeMic()); } catch (e) { throw new Error(explica(e, 'o microfone')); }
    } catch (e) { solta(f); throw e; }
    listaAparelhos();
    return f;
  }
  const solta = (f) => Object.values(f || {}).forEach((s) => s && s.getTracks().forEach((t) => t.stop()));

  async function contagem() {
    const d = topo.document, o = d.createElement('div');
    o.id = 'wtex-contagem'; o.style.cssText = 'position:fixed;inset:0;z-index:2147483600;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.45);color:#fff;font:800 140px/1 "Segoe UI",sans-serif';
    d.body.appendChild(o);
    for (const n of [3, 2, 1]) { o.textContent = n; await dorme(900); }
    o.remove(); await dorme(250);          // a contagem sai da tela antes de começar a gravar
  }

  const tipoDe = (k) => {
    const op = k === 'voz' ? ['audio/webm;codecs=opus', 'audio/webm'] : ['video/webm;codecs=vp8,opus', 'video/webm;codecs=vp8', 'video/webm'];          // VP8 pesa menos no processador que o VP9
    return op.find((t) => MediaRecorder.isTypeSupported(t)) || '';
  };
  const decorrido = (g, k, agora) => Math.max(0, ((g.pausadoEm || agora) - g.inicio[k] - g.pausado) / 1000);

  function montaGravadores(g) {
    for (const [k, fluxo] of Object.entries(g.fluxos)) {
      const dest = g.teste ? `gravacoes/teste_${k}.webm` : `gravacoes/${k}_${g.carimbo}.webm`;
      const op = { mimeType: tipoDe(k) };
      if (k === 'tela') op.videoBitsPerSecond = 6e6; else if (k === 'camera') op.videoBitsPerSecond = 2.5e6;
      const r = new MediaRecorder(fluxo, op), faixa = { k, r, dest, n: 0, fila: Promise.resolve(), erro: null };
      r.ondataavailable = (ev) => {          // cada pedaço vai para o disco na hora, em ordem
        if (!ev.data.size) return;
        const n = faixa.n++;
        faixa.fila = faixa.fila.then(async () => {
          if (faixa.erro) return;
          const resp = await fetch(`/api/lr/upload_parte?nome=${enc(g.projeto)}&dest=${enc(dest)}&n=${n}`, { method: 'POST', body: ev.data });
          const j = await resp.json(); if (!resp.ok || j.erro) throw new Error(j.erro || 'erro ' + resp.status);
        }).catch((e) => { faixa.erro = e; App().aviso('Não consegui salvar um pedaço da gravação: ' + e.message, true); });
      };
      r.onstart = () => { g.inicio[k] = performance.now(); };
      g.faixas.push(faixa);
    }
  }

  /* ---------- barra de gravação (na janela de cima) ---------- */
  function barra(g) {
    const d = topo.document, b = d.createElement('div'); b.id = 'wtex-barra-gravacao';
    b.style.cssText = 'position:fixed;top:6px;left:50%;transform:translateX(-50%);z-index:2147483500;display:flex;gap:8px;align-items:center;background:#161a22;color:#fff;border:1px solid #444b5c;border-radius:999px;padding:5px 8px 5px 14px;font:600 13px "Segoe UI",sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.4)';
    const bt = (t, titulo) => { const x = d.createElement('button'); x.type = 'button'; x.textContent = t; x.title = titulo; x.style.cssText = 'font:inherit;color:#fff;background:#2b3242;border:0;border-radius:999px;padding:4px 11px;cursor:pointer'; return x; };
    const ponto = d.createElement('span'); ponto.style.cssText = 'width:10px;height:10px;border-radius:50%;background:#ff3b30';
    const tempo = d.createElement('span'), pausa = bt('⏸ Pausar', 'Pausar ou continuar (Ctrl+Shift+8)'), parar = bt('⏹ Parar', 'Encerrar a gravação (Ctrl+Shift+9)'), some = bt('–', 'Esconder esta barra (ela aparece na gravação se você capturar o WTeX). Ctrl+Shift+9 para parar');
    parar.style.background = '#b3261e';
    b.append(ponto, tempo, pausa, parar, some); d.body.appendChild(b);
    let pequena = false;
    some.onclick = () => { pequena = !pequena; [tempo, pausa, parar].forEach((x) => (x.style.display = pequena ? 'none' : '')); some.textContent = pequena ? '+' : '–'; b.style.opacity = pequena ? '.35' : '1'; b.style.left = pequena ? '12px' : '50%'; b.style.transform = pequena ? 'none' : 'translateX(-50%)'; };
    pausa.onclick = () => alternaPausa(); parar.onclick = () => encerra();
    const atualiza = () => { const s = Math.floor(decorrido(g, Object.keys(g.inicio)[0] || 'tela', performance.now()) || 0); tempo.textContent = `${g.teste ? 'Teste' : g.pausadoEm ? 'Pausado' : 'Gravando'} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; pausa.textContent = g.pausadoEm ? '▶ Continuar' : '⏸ Pausar'; ponto.style.background = g.pausadoEm ? '#f6c453' : '#ff3b30'; };
    const tm = setInterval(atualiza, 250); atualiza();
    if (g.teste) { const g1 = d.createElement('span'); g1.textContent = '◐'; g1.style.cssText = 'display:inline-block'; b.appendChild(g1); let a = 0; const giro = setInterval(() => { a += 24; g1.style.transform = `rotate(${a}deg)`; }, 33); g.limpa.push(() => clearInterval(giro)); }          // no teste, algo se mexe na tela
    g.limpa.push(() => { clearInterval(tm); b.remove(); });
    g.barra = b;
  }

  /* ---------- cliques no WTeX ---------- */
  function ouveCliques(g) {
    const vistos = new Set();
    const registra = (desloc) => (ev) => {
      if (g.pausadoEm || g.inicio.tela == null || (ev.target.closest && ev.target.closest('#wtex-barra-gravacao'))) return;
      const [dx, dy] = desloc(), x = (ev.clientX + dx) / topo.innerWidth, y = (ev.clientY + dy) / topo.innerHeight;
      if (x >= 0 && x <= 1 && y >= 0 && y <= 1) g.cliques.push([+decorrido(g, 'tela', performance.now()).toFixed(3), +x.toFixed(4), +y.toFixed(4)]);
    };
    const liga = (win, desloc) => {
      let doc; try { doc = win.document; } catch (e) { return; }          // quadro de outro endereço (a Biblioteca): não dá para ouvir
      if (!doc) return;
      if (!vistos.has(doc)) { vistos.add(doc); const f = registra(desloc), t = (ev) => teclas(ev); doc.addEventListener('pointerdown', f, true); if (doc !== document) doc.addEventListener('keydown', t, true); g.limpa.push(() => { doc.removeEventListener('pointerdown', f, true); doc.removeEventListener('keydown', t, true); }); }
      doc.querySelectorAll('iframe').forEach((fr) => { if (fr.contentWindow) liga(fr.contentWindow, () => { const r = fr.getBoundingClientRect(), [a, b] = desloc(); return [a + r.left + fr.clientLeft, b + r.top + fr.clientTop]; }); });
    };
    const volta = () => liga(topo, () => [0, 0]);
    volta(); const tm = setInterval(volta, 1500); g.limpa.push(() => clearInterval(tm));
  }
  const teclas = (ev) => {
    if (!G || !ev.ctrlKey || !ev.shiftKey) return;
    if (ev.code === 'Digit9') { ev.preventDefault(); encerra(); } else if (ev.code === 'Digit8') { ev.preventDefault(); alternaPausa(); }
  };
  document.addEventListener('keydown', teclas, true);

  function alternaPausa() {
    const g = G; if (!g || g.encerrando) return;
    if (g.pausadoEm) { g.faixas.forEach((f) => f.r.state === 'paused' && f.r.resume()); g.pausado += performance.now() - g.pausadoEm; g.pausadoEm = 0; }
    else { g.faixas.forEach((f) => f.r.state === 'recording' && f.r.pause()); g.pausadoEm = performance.now(); }
  }

  /* ---------- começar / encerrar ---------- */
  async function comeca(teste) {
    if (G) return;
    if (!E().proj) return estado('Abra um projeto primeiro.');
    const m = modo();
    if (!usaCamera(m) && !usaTela(m)) return;
    $('#gv-comecar').disabled = $('#gv-testar').disabled = true; estado('Aguardando a sua autorização no navegador…'); $('#gv-teste').innerHTML = '';
    let fluxos;
    try { fluxos = await capta(m, teste); } catch (e) { estado(e.message); $('#gv-comecar').disabled = $('#gv-testar').disabled = false; return; }
    const g = { projeto: E().nome, modo: m, teste, fluxos, faixas: [], inicio: {}, pausado: 0, pausadoEm: 0, cliques: [], limpa: [], carimbo: Date.now(), cursor: E().t,
      querCliques: usaTela(m) && $('#gv-cliques').checked, tela: fluxos.tela ? fluxos.tela.getVideoTracks()[0].getSettings() : null, janela: [topo.innerWidth, topo.innerHeight] };
    try { montaGravadores(g); } catch (e) { solta(fluxos); estado('Não consegui criar o gravador: ' + e.message); $('#gv-comecar').disabled = $('#gv-testar').disabled = false; return; }
    G = g; mantem(); App().parar(); $('#dlg-gravar').close(); estado('');
    await contagem();
    try {
      if (Object.values(fluxos).some((s) => s.getTracks().some((t) => t.readyState === 'ended'))) throw new Error('o compartilhamento foi encerrado antes de a gravação começar');
      g.faixas.forEach((f) => f.r.start(2000));
    } catch (e) {          // sem isto o editor ficaria preso numa gravação que não começou
      g.faixas.forEach((f) => { f.r.ondataavailable = null; if (f.r.state !== 'inactive') f.r.stop(); });
      solta(fluxos); G = null; $('#gv-comecar').disabled = $('#gv-testar').disabled = false; libera();
      return App().aviso('A gravação não começou: ' + e.message + '.', true);
    }
    barra(g);
    ouveCliques(g);          // os atalhos também precisam funcionar nas outras áreas do WTeX
    if (fluxos.tela) fluxos.tela.getVideoTracks()[0].addEventListener('ended', () => encerra());          // o botão "parar de compartilhar" do navegador
    const aviso = (ev) => { ev.preventDefault(); ev.returnValue = ''; };
    window.addEventListener('beforeunload', aviso); g.limpa.push(() => window.removeEventListener('beforeunload', aviso));
    $('#btn-gravar-tela').textContent = '⏹ Parar gravação';
    if (teste) setTimeout(() => G === g && encerra(), 8000);
  }

  async function converte(g, f, dur) {
    const r = await App().api('/api/lr/converter_gravacao', { nome: g.projeto, arq: f.dest, tipo: f.k === 'voz' ? 'audio' : 'video', dur });
    const t0 = performance.now();
    for (;;) {
      await dorme(600);
      const j = await App().api('/api/lr/render/estado?id=' + r.id);
      if (j.estado === 'rodando') continue;
      const linha = j.log.find((x) => x.startsWith('INFO '));
      if (j.estado !== 'pronto' || !linha) throw new Error(j.log.slice(-4).join(' ') || 'a conversão falhou');
      return Object.assign(JSON.parse(linha.slice(5)), { segundos_para_converter: (performance.now() - t0) / 1000 });
    }
  }

  async function encerra() {
    const g = G; if (!g || g.encerrando || !g.faixas.some((f) => f.r.state !== 'inactive')) return;
    g.encerrando = true;
    const agora = g.pausadoEm || performance.now(), dur = {}, primeiro = Math.min(...Object.values(g.inicio));
    g.faixas.forEach((f) => (dur[f.k] = Math.max(0.2, (agora - g.inicio[f.k] - g.pausado) / 1000)));
    await Promise.all(g.faixas.map((f) => new Promise((ok) => { if (f.r.state === 'inactive') return ok(); f.r.onstop = ok; f.r.stop(); })));
    solta(g.fluxos); g.limpa.forEach((f) => f()); $('#btn-gravar-tela').textContent = '⏺ Gravar';
    App().aviso('Preparando a gravação…');
    const prontas = [], falhas = [];
    for (const f of g.faixas) {
      try { await f.fila; if (f.erro) throw f.erro; prontas.push({ k: f.k, atraso: (g.inicio[f.k] - primeiro) / 1000, info: await converte(g, f, dur[f.k]) }); }
      catch (e) { falhas.push(`${f.k}: ${e.message} (o arquivo gravado está em ${f.dest})`); }
    }
    G = null; $('#gv-comecar').disabled = $('#gv-testar').disabled = false; libera();
    if (falhas.length) App().aviso('Parte da gravação falhou — ' + falhas.join(' | '), true);
    if (g.teste) return relatorio(g, prontas, falhas);
    if (E().nome !== g.projeto) return App().aviso(`O projeto foi trocado. A gravação está na pasta gravacoes do projeto “${g.projeto}”.`, true);
    insereNaLinha(g, prontas);
  }

  function trilhaDe(tipo, id, nome, noTopo) {
    const p = E().proj;
    let t = p.trilhas.find((x) => x.id === id && x.tipo === tipo);
    if (!t) { t = { id, nome, tipo }; if (noTopo) p.trilhas.unshift(t); else p.trilhas.push(t); }
    return t.id;
  }

  function marcasDeClique(g, info) {
    if (!g.querCliques) return { cliques: null };
    const sup = window.__gvSuperficie || (g.tela && g.tela.displaySurface);          // __gvSuperficie: só os testes usam
    const rv = info.w / info.h, rj = g.janela[0] / g.janela[1];
    if (!['browser', 'window'].includes(sup) || Math.abs(rv - rj) / rj > 0.03) return { cliques: null, porque: 'o que foi gravado não é só a janela do WTeX, então não dá para saber onde cada clique caiu na imagem' };
    return { cliques: g.cliques };
  }

  function insereNaLinha(g, prontas) {
    if (!prontas.length) return;
    const p = E().proj, base = Math.round(g.cursor * 100) / 100, por = Object.fromEntries(prontas.map((x) => [x.k, x]));
    App().snap();
    const novos = [], grav = 'g' + g.carimbo.toString(36);
    const clipeVideo = (x, trilha, papel, camada) => {
      const c = LR.novoClipe('video', trilha, Math.round((base + x.atraso) * 100) / 100, { arq: x.info.arq, dur: x.info.dur, total: x.info.dur, in: 0, nat: [x.info.w, x.info.h] });
      c.camada = camada; c.grav = { id: grav, papel }; novos.push(c); return c;
    };
    const som = (arq, x, trilha, rotulo) => novos.push({ id: 'c' + Math.random().toString(36).slice(2, 8), trilha, tipo: 'audio', ini: Math.round((base + x.atraso) * 100) / 100, dur: x.info.dur, total: x.info.dur, in: 0, vol: 1, arq, x: 0, y: 0, escala: 1, params: {}, texto: rotulo });
    let semMarcas = '';
    let tela = null, camera = null;
    if (por.tela) {
      tela = clipeVideo(por.tela, trilhaDe('video', 'V1', 'Mídia'), 'tela', 0);
      LR.layouts.encaixa(tela, p);
      const m = marcasDeClique(g, por.tela.info); if (m.cliques && m.cliques.length) tela.params.cliques = m.cliques; if (m.porque) semMarcas = m.porque;
      if (por.tela.info.som) som(por.tela.info.som, por.tela, trilhaDe('audio', 'A2', 'Música / áudio'), '(som da tela)');
    }
    if (por.camera) {
      camera = clipeVideo(por.camera, trilhaDe('video', 'VC', 'Câmera', true), 'camera', 10);
      if (tela) LR.layouts.canto(camera, p, LR.layouts.preferencia()); else LR.layouts.cheia(camera, p);
    }
    if (por.voz) som(por.voz.info.arq, por.voz, trilhaDe('audio', 'A1', 'Narração'), '(gravação)');
    p.clipes.push(...novos);
    const alvo = camera || tela || novos[0];
    E().sel = alvo.id;
    App().montarCena(); App().tlRender(); App().inspetor(); App().listaNarracoes(); App().camadasLista(); App().agendarSalvar(); App().pastasRender(); App().setT(base + 0.3);
    let msg = `Gravação inserida (${novos.length} faixa${novos.length > 1 ? 's' : ''}). Um Ctrl+Z a retira da linha do tempo; os arquivos ficam na pasta gravacoes.`;
    const vz = por.voz && por.voz.info.volume;
    if (vz && (vz.lufs == null || vz.lufs < -45)) msg += ' ⚠ A voz ficou quase muda: confira o microfone.';
    if (semMarcas) msg += ' ⚠ Sem marcas de clique: ' + semMarcas + '.';
    App().aviso(msg, !!semMarcas);
    if (camera && tela) setTimeout(() => LR.layouts.avisaCobertura(camera), 600);
  }

  /* ---------- teste do computador ---------- */
  function relatorio(g, prontas, falhas) {
    $('#dlg-gravar').showModal();
    const NOME = { tela: 'Tela', camera: 'Câmera', voz: 'Microfone' };
    const linhas = prontas.map((x) => {
      const i = x.info; let o, juizo;
      if (x.k === 'voz') { const l = i.volume && i.volume.lufs; o = l == null ? 'mudo' : `volume ${l.toFixed(1)} LUFS`; juizo = l == null || l < -45 ? '⚠ quase mudo: confira o microfone' : l < -30 ? 'baixo, mas dá para aumentar no render' : 'bom'; }
      else {
        o = `${i.w}×${i.h} · ${i.quadros_por_segundo} quadros/s · maior intervalo ${i.maior_intervalo_ms} ms`;
        if (x.k === 'camera') juizo = i.quadros_por_segundo >= 24 ? 'boa' : i.quadros_por_segundo >= 15 ? 'aceitável: um pouco travada' : '⚠ travada: feche outros programas ou grave só a câmera';
        else juizo = i.quadros_por_segundo >= 20 ? 'boa' : 'a tela só gera quadro quando algo muda: se havia movimento e o número está baixo, o computador não deu conta';
      }
      return `<tr><td>${NOME[x.k]}</td><td>${esc(o)}</td><td>${esc(juizo)}</td><td>${i.segundos_para_converter.toFixed(0)} s</td></tr>`;
    });
    $('#gv-teste').innerHTML = (linhas.length ? `<b>Resultado do teste de 8 s</b><table><tr><th>Faixa</th><th>O que saiu</th><th>Avaliação</th><th>Conversão</th></tr>${linhas.join('')}</table>` : '') + falhas.map((f) => `<div class="lay-aviso">⚠ ${esc(f)}</div>`).join('');
    estado('Nada foi colocado na linha do tempo.');
  }

  function abre() {
    if (G) return encerra();
    if (!E() || !E().proj) return App().aviso('Abra um projeto primeiro.', true);
    $('#gv-teste').innerHTML = ''; estado(''); ajustaCampos(); listaAparelhos(); $('#dlg-gravar').showModal();
  }
  $('#btn-gravar-tela').onclick = abre;
  $$('input[name=gvmodo]').forEach((r) => (r.onchange = ajustaCampos));
  $('#gv-mic').onchange = ajustaCampos;
  $('#gv-ver').onclick = verCamera;
  $('#gv-cam').onchange = () => { if (previa) { paraPrevia(); verCamera(); } };
  $('#gv-comecar').onclick = () => comeca(false);
  $('#gv-testar').onclick = () => comeca(true);
  $('#gv-fechar').onclick = () => $('#dlg-gravar').close();
  $('#dlg-gravar').addEventListener('close', paraPrevia);          // Esc ou Fechar: a câmera é desligada
  window.addEventListener('pagehide', () => { paraPrevia(); if (G) solta(G.fluxos); });
})();
