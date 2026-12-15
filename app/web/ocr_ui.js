/* WTeX — OCR na guia PDF: trecho selecionado (janela de correção + Copiar TeX) ou PDF inteiro (abre um arquivo novo com o resultado).
   O trabalho pesado fica no servidor (ocr_pdf.py: camada de texto + OCR de texto do Windows + OCR de fórmulas). */
(function (T) {
  'use strict';
  const $ = s => document.querySelector(s), esc = T.esc;
  let estado = null, menu = null, selecionando = false, job = null;
  const fonte = () => T.pdfFonte();          // { q: 'caminho=…' | 'arq=…', v }
  const consulta = () => fonte().q;

  async function carregaEstado() {
    if (estado) return estado;
    try { estado = await T.api('/api/ocr/estado'); } catch (e) { estado = { camada: false, formula: false, erro: e.message }; }
    return estado;
  }

  /* ---------------------------------------------------------------- menu do botão OCR */
  function fechaMenu() { if (menu) { menu.remove(); menu = null; document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', tecla, true); } }
  const fora = ev => { if (menu && !menu.contains(ev.target) && !ev.target.closest('.pdf-ocr-modo')) fechaMenu(); };
  const tecla = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fechaMenu(); } };
  const modo = () => T.ls.get('ocrModo', 'trecho');
  function atualizaBotao() {
    const m = modo();
    document.querySelectorAll('.pdf-ocr-main').forEach(b => {
      b.textContent = m === 'tudo' ? '📄 OCR' : '✂ OCR';
      b.title = m === 'tudo' ? 'OCR do PDF inteiro: abre o resultado num arquivo .tex novo (a seta ao lado muda para “trecho”)' : 'OCR de um trecho: arraste sobre o PDF; abre a janela de correção com Copiar TeX (a seta ao lado muda para “PDF inteiro”)';
    });
  }
  /** a seta ▾ do botão OCR: escolhe o modo (trecho selecionado ou PDF inteiro); o botão passa a executar o modo escolhido */
  async function abreMenu(bt) {
    if (menu) { fechaMenu(); return; }
    menu = document.createElement('div'); menu.className = 'ctxmenu ocr-menu'; document.body.appendChild(menu);
    const r = bt.getBoundingClientRect(), painel = (bt.closest('.grupo') || document.body).getBoundingClientRect();          // abre encostado no canto direito, abaixo da barra
    menu.style.left = 'auto'; menu.style.right = Math.max(4, innerWidth - painel.right + 6) + 'px'; menu.style.top = (r.bottom + 4) + 'px';
    const m = modo();
    menu.innerHTML = `<button type="button" class="cm-lin" data-m="trecho">${m === 'trecho' ? '✓ ' : ''}✂ Trecho selecionado<small class="muted"> arraste sobre o PDF → janela de correção + Copiar TeX</small></button>`
      + `<button type="button" class="cm-lin" data-m="tudo">${m === 'tudo' ? '✓ ' : ''}📄 PDF inteiro<small class="muted"> abre o resultado num arquivo .tex novo</small></button>`
      + '<button type="button" class="cm-lin" data-m="motores">∑ Motores de OCR…<small class="muted"> escolher, baixar ou remover (TexTeller, pix2text-mfr…)</small></button>'
      + '<div class="cm-lin muted small ocr-info">Preparando…</div>';
    document.addEventListener('pointerdown', fora, true); document.addEventListener('keydown', tecla, true);
    menu.onclick = ev => { const b = ev.target.closest('[data-m]'); if (!b) return; if (b.dataset.m === 'motores') { fechaMenu(); abreMotores(); return; } T.ls.set('ocrModo', b.dataset.m); atualizaBotao(); fechaMenu(); };
    const e = await carregaEstado(); if (!menu) return;
    const info = menu.querySelector('.ocr-info');
    if (info) info.innerHTML = e.camada ? (e.formula ? 'Fórmulas: ' + (e.motor_nome || (e.motor === 'mfr' ? 'pix2text-mfr' : 'pix2tex')) + ' (offline) + geometria do PDF · escaneados: OCR do Windows' : 'Fórmulas: indisponível') : `<span class="ocr-erro">${esc(e.erro || 'OCR indisponível')}</span>`;
  }

  /* ---------------------------------------------------------------- janela "Motores de OCR": escolher, baixar ou remover (igual à do TexAnalyst) */
  async function abreMotores() {
    if (document.querySelector('.ocr-motores')) return;
    const fundo = document.createElement('div'); fundo.className = 'ocr-motores';
    fundo.innerHTML = '<div class="om-box"><div class="om-cab"><b>Motores de OCR de fórmulas</b><span class="grow"></span><button class="btn sm" data-x>Fechar</button></div>'
      + '<div class="nota">O motor lê a imagem de cada fórmula e devolve LaTeX; depois o programa aplica correções por código. Tudo roda no seu computador. Os modelos grandes são baixados uma vez, só se você quiser.</div><div class="om-lista"></div></div>';
    document.body.appendChild(fundo);
    let vivo = true, tempo = null;
    const fecha = () => { vivo = false; clearTimeout(tempo); fundo.remove(); document.removeEventListener('keydown', tc, true); };
    const tc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fecha(); } };
    document.addEventListener('keydown', tc, true);
    fundo.querySelector('[data-x]').onclick = fecha;
    fundo.addEventListener('mousedown', ev => { if (ev.target === fundo) fecha(); });
    const tam = mb => mb >= 1000 ? (mb / 1000).toFixed(2).replace('.', ',') + ' GB' : mb + ' MB';
    const carrega = async () => {
      if (!vivo) return;
      let d; try { d = await T.api('/api/ocr/motores'); } catch (e) { return; }
      const tem = d.motores.some(m => m.baixando), lista = fundo.querySelector('.om-lista');
      const nomeUso = d.em_uso ? esc(d.motores.find(m => m.id === d.em_uso).nome) : 'nenhum';
      let h = `<label class="om-card"><input type="radio" name="mt" value="auto" ${d.escolhido === 'auto' ? 'checked' : ''}> <b>Automático</b> <span class="nota">— usa o melhor motor instalado (hoje: ${nomeUso})</span></label>`;
      for (const m of d.motores) {
        const med = `acerto ≈ ${m.acerto}% · ~${m.seg} s/fórmula` + (m.mb ? ' · ' + tam(m.mb) : '');
        let acao = '';
        if (m.baixando) acao = `<div class="om-acao">${esc(m.msg)} <progress value="${(m.pct * 100).toFixed(0)}" max="100"></progress></div>`;
        else if (!m.incluido && !m.instalado) acao = `<div class="om-acao"><button type="button" class="btn sm primary" data-baixa="${m.id}">Baixar (${tam(m.mb)})</button>${m.erro ? ` <span class="om-erro">${esc(m.erro)}</span>` : ''}</div>`;
        else if (!m.incluido) acao = `<div class="om-acao"><button type="button" class="btn sm" data-remove="${m.id}">Remover do computador</button></div>`;
        h += `<label class="om-card"><div class="om-lin"><span><input type="radio" name="mt" value="${m.id}" ${d.escolhido === m.id ? 'checked' : ''} ${!m.instalado ? 'disabled' : ''}> <b>${esc(m.nome)}</b> ${m.em_uso ? '<span class="om-tag ok">em uso</span>' : ''} ${m.incluido ? '<span class="om-tag">já incluído</span>' : (m.instalado ? '<span class="om-tag ok">instalado</span>' : '<span class="om-tag aviso">não instalado</span>')}</span><span class="nota">${med}</span></div><div class="nota om-desc">${esc(m.desc)}</div>${acao}</label>`;
      }
      lista.innerHTML = h;
      lista.querySelectorAll('input[name=mt]').forEach(r => r.onchange = async () => { await T.post('/api/ocr/motor', { id: r.value }); estado = null; T.aviso('Motor de OCR: ' + (r.value === 'auto' ? 'automático' : r.value), 2500); carrega(); });
      lista.querySelectorAll('[data-baixa]').forEach(b => b.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); b.disabled = true; await T.post('/api/ocr/baixar', { id: b.dataset.baixa }); carrega(); });
      lista.querySelectorAll('[data-remove]').forEach(b => b.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); if (!confirm('Apagar o modelo ' + b.dataset.remove + ' deste computador? Você pode baixar de novo depois.')) return; await T.post('/api/ocr/remover', { id: b.dataset.remove }); estado = null; carrega(); });
      clearTimeout(tempo); if (vivo) tempo = setTimeout(carrega, tem ? 1000 : 4000);
    };
    carrega();
  }

  /* ---------------------------------------------------------------- seleção de um trecho */
  function iniciaSelecao() {
    const wrap = $('#pdfwrap'); if (!wrap || selecionando) return;
    selecionando = true; wrap.classList.add('ocr-modo'); T.aviso('Arraste sobre o PDF para marcar o trecho (Esc cancela).', 4000);
    let ini = null, ret = null, pg = null;
    const sai = () => { selecionando = false; wrap.classList.remove('ocr-modo'); if (ret) ret.remove(); wrap.removeEventListener('pointerdown', baixo, true); window.removeEventListener('pointermove', move, true); window.removeEventListener('pointerup', solta, true); document.removeEventListener('keydown', esc_, true); };
    const esc_ = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); sai(); } };
    const baixo = ev => {
      if (ev.button !== 0) return;
      const el = document.elementFromPoint(ev.clientX, ev.clientY), p = el && el.closest && el.closest('.pdfpg'); if (!p) return;
      ev.preventDefault(); ev.stopPropagation(); pg = p; ini = [ev.clientX, ev.clientY];
      ret = document.createElement('div'); ret.className = 'ocr-ret'; document.body.appendChild(ret); move(ev);
    };
    const move = ev => {
      if (!ini) return; const r = pg.getBoundingClientRect();
      const x1 = Math.max(r.left, Math.min(r.right, ev.clientX)), y1 = Math.max(r.top, Math.min(r.bottom, ev.clientY));
      Object.assign(ret.style, { left: Math.min(ini[0], x1) + 'px', top: Math.min(ini[1], y1) + 'px', width: Math.abs(x1 - ini[0]) + 'px', height: Math.abs(y1 - ini[1]) + 'px' });
    };
    const solta = ev => {
      if (!ini) return; const r = pg.getBoundingClientRect(), n = +pg.dataset.n;
      const cl = (v, a, b) => Math.max(a, Math.min(b, v));
      const f = [cl((Math.min(ini[0], ev.clientX) - r.left) / r.width, 0, 1), cl((Math.min(ini[1], ev.clientY) - r.top) / r.height, 0, 1), cl((Math.max(ini[0], ev.clientX) - r.left) / r.width, 0, 1), cl((Math.max(ini[1], ev.clientY) - r.top) / r.height, 0, 1)];
      const grande = (f[2] - f[0]) * r.width > 8 && (f[3] - f[1]) * r.height > 8;
      sai(); if (grande) janela(n, f, pg); else T.aviso('Seleção pequena demais: tente de novo.', 2500);
    };
    wrap.addEventListener('pointerdown', baixo, true); window.addEventListener('pointermove', move, true); window.addEventListener('pointerup', solta, true); document.addEventListener('keydown', esc_, true);
  }

  /* ---------------------------------------------------------------- janela de correção (mesma aparência da janela de fórmula do Visual) */
  function copia(texto) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(texto).catch(() => copiaVelha(texto));
    copiaVelha(texto); return Promise.resolve();
  }
  function copiaVelha(texto) { const t = document.createElement('textarea'); t.value = texto; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) { /* ignora */ } t.remove(); }

  function janela(pagina, f, pgEl) {
    const q = consulta(), pop = document.createElement('div'); pop.className = 'pop ocr-pop';
    pop.innerHTML = `<div class="cab"><b>OCR do trecho</b><span class="nota">página ${pagina}</span><span class="grow"></span><button class="btn sm" data-a="fm" title="Diminuir a letra">A−</button><button class="btn sm" data-a="fp" title="Aumentar a letra">A+</button></div>`
      + `<div class="ocr-img"><canvas></canvas></div><textarea spellcheck="false" placeholder="Lendo o trecho…"></textarea><div class="prev"></div><div class="erro"></div>`
      + `<div class="rod"><button class="btn sm" data-m="formula" title="Lê o trecho inteiro como UMA fórmula (imagem → LaTeX)">∑ Como fórmula</button><button class="btn sm" data-m="imagem" title="Lê pela imagem: texto por OCR (útil em PDF escaneado) + fórmulas">🖼 Pela imagem</button><button class="btn sm" data-m="camada" title="Usa o texto que já está no PDF">⌶ Pelo texto do PDF</button>`
      + `<span class="grow"></span><span class="nota ocr-met"></span><button class="btn sm" data-a="fecha">Fechar</button><button class="btn sm" data-a="insere" title="Põe o texto como bloco novo no documento (depois do bloco em edição ou no fim). Se for um enunciado, o \\newtheorem que faltar entra no preâmbulo">Inserir no documento</button><button class="btn sm primary" data-a="copia" title="Ctrl+Enter">Copiar TeX</button></div>`;
    document.body.appendChild(pop);
    { const tam = T.ls.get('popTam', null); if (tam) { pop.style.width = tam.w + 'px'; pop.style.height = tam.h + 'px'; } pop.style.setProperty('--fx', T.ls.get('popFonte', 1.35) + 'rem'); }
    pop.style.left = Math.max(8, (innerWidth - pop.offsetWidth) / 2) + 'px'; pop.style.top = Math.max(8, Math.min(70, innerHeight - pop.offsetHeight - 8)) + 'px';
    const ta = pop.querySelector('textarea'), prev = pop.querySelector('.prev'), erro = pop.querySelector('.erro'), met = pop.querySelector('.ocr-met');
    const cw = T.campoCodigo ? T.campoCodigo.liga(ta, { matematica: false }) : { atualiza() { /* sem cores */ } };
    // miniatura do trecho escolhido, para comparar com o resultado
    try {
      const im = pgEl.querySelector('img'), c = pop.querySelector('canvas'), W = im.naturalWidth, H = im.naturalHeight;
      const sx = f[0] * W, sy = f[1] * H, sw = Math.max(1, (f[2] - f[0]) * W), sh = Math.max(1, (f[3] - f[1]) * H), k = Math.min(1, 560 / sw);
      c.width = Math.round(sw * k); c.height = Math.round(sh * k); c.getContext('2d').drawImage(im, sx, sy, sw, sh, 0, 0, c.width, c.height);
    } catch (e) { pop.querySelector('.ocr-img').hidden = true; }
    const previa = () => { cw.atualiza(); try { prev.innerHTML = T.R.rt(ta.value, 0, ta.value.length, { ctx: T.S.ctx, semPos: true, eqs: [] }); erro.textContent = ''; } catch (e) { prev.textContent = ''; } };
    ta.addEventListener('input', previa);
    let seq = 0;
    const le = async modo => {
      const meu = ++seq; ta.value = ''; ta.placeholder = 'Lendo o trecho… (fórmulas levam alguns segundos)'; ta.disabled = true; met.textContent = ''; pop.classList.add('lendo'); prev.innerHTML = ''; erro.textContent = '';
      try {
        const r = await T.post('/api/ocr/regiao?' + q, { pagina, box: f, modo });
        if (meu !== seq) return;
        if (!r.ok) { erro.textContent = r.erro || 'Não consegui ler o trecho.'; ta.placeholder = ''; } else { ta.value = r.tex || ''; ta.placeholder = r.tex ? '' : 'Nada reconhecido neste trecho.'; met.textContent = r.metodo + (r.formulas ? ` · ${r.formulas} fórmula(s)` : '') + (r.ambientes && r.ambientes.length ? ` · ambiente: ${r.ambientes.join(', ')}` : ''); }
      } catch (e) { if (meu === seq) erro.textContent = 'Erro: ' + e.message; }
      if (meu === seq) { ta.disabled = false; pop.classList.remove('lendo'); previa(); ta.focus(); }
    };
    const fecha = () => { seq++; pop.remove(); document.removeEventListener('keydown', tecla, true); };
    const tecla = ev => {
      if (!pop.isConnected) return;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(); }
      else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); ev.stopPropagation(); pop.querySelector('[data-a=copia]').click(); }
    };
    pop.addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.m) le(b.dataset.m);
      else if (b.dataset.a === 'fecha') fecha();
      else if (b.dataset.a === 'copia') copia(ta.value).then(() => { T.aviso('TeX copiado.', 1800); });
      else if (b.dataset.a === 'insere') {
        const txt = ta.value.trim(); if (!txt) { T.aviso('Não há texto para inserir.', 2500); return; }
        T.fechaTudo(true);
        const idx = T.S.ed && T.S.ed.i >= 0 ? T.S.ed.i : T.S.doc.blocos.length - 1;
        T.aplicaEdicao(idx, txt, true); T.aviso('Inserido no documento.', 2500); fecha();
      }
      else if (b.dataset.a === 'fm' || b.dataset.a === 'fp') { const v = Math.max(0.8, Math.min(3, Math.round((T.ls.get('popFonte', 1.35) + (b.dataset.a === 'fp' ? 0.15 : -0.15)) * 100) / 100)); T.ls.set('popFonte', v); pop.style.setProperty('--fx', v + 'rem'); }
    });
    document.addEventListener('keydown', tecla, true);
    le('auto');
  }

  /* ---------------------------------------------------------------- PDF inteiro -> arquivo novo */
  function caixaProgresso() {
    const c = document.createElement('div'); c.className = 'ocr-prog'; c.innerHTML = '<span class="txt">OCR do PDF…</span><button type="button" class="btn sm" data-a="cancela">Cancelar</button>'; document.body.appendChild(c); return c;
  }
  async function ocrDocumento() {
    if (job) { T.aviso('Já há um OCR de PDF em andamento.', 3000); return; }
    const cx = caixaProgresso(), txt = cx.querySelector('.txt'); job = { id: null, parar: false };
    try {
      const ini = await T.post('/api/ocr/documento?' + consulta(), {}); job.id = ini.id;
      cx.querySelector('[data-a=cancela]').onclick = () => { job.parar = true; T.post('/api/ocr/cancelar', { id: ini.id }).catch(() => {}); txt.textContent = 'Cancelando…'; };
      for (;;) {
        await new Promise(r => setTimeout(r, 900));
        const p = await T.api('/api/ocr/progresso?id=' + ini.id);
        txt.textContent = `OCR do PDF: página ${Math.min(p.feito + 1, p.total)} de ${p.total}…`;
        if (p.pronto) {
          if (p.erro) T.aviso(p.erro === 'cancelado' ? 'OCR cancelado.' : 'Erro no OCR: ' + p.erro, 5000);
          else { T.novaGuia(p.tex, { caminho: '', sujo: true }); T.aviso(`OCR concluído: ${p.total} página(s). O resultado está numa guia nova (salve para guardar).`, 7000); }
          break;
        }
      }
    } catch (e) { T.aviso('Erro no OCR: ' + e.message, 6000); }
    cx.remove(); job = null;
  }

  /* canto direito da barra: [✂/📄 OCR] [▾]. O botão executa o modo escolhido; a seta ▾ escolhe o modo (trecho ou PDF inteiro) */
  document.addEventListener('click', async ev => {
    const seta = ev.target.closest('.pdf-ocr-modo');
    if (seta) { ev.stopPropagation(); abreMenu(seta); return; }
    const b = ev.target.closest('.pdf-ocr-main'); if (!b) return;
    ev.stopPropagation(); fechaMenu();
    const e = await carregaEstado();
    if (!e.camada) { T.aviso(e.erro || 'OCR indisponível.', 6000); return; }
    if (!document.querySelector('#pdf-paginas .pdfpg')) { T.aviso('Abra um PDF primeiro.', 3000); return; }
    if (modo() === 'tudo') ocrDocumento(); else iniciaSelecao();
  });
  T.ocr = { iniciaSelecao, ocrDocumento };
})(window.WTeX);
