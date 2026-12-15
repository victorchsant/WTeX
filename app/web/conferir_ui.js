/* WTeX — "✓ Conferir": confere as contas das equações (e das fórmulas no meio do texto) com o SymPy, no servidor (conferir.py).
   Pontos de entrada (só aparecem quando há o que conferir):
     • Visual: botão ✓ na lateral direita do bloco, ao passar o mouse (como o "+" da esquerda); fixo enquanto o bloco está em edição;
     • janela de edição da fórmula: botão "✓ Conferir" no rodapé;
     • guia TeX: botão ✓ ao lado do ambiente (equation, align…) ou do parágrafo sob o mouse/cursor;
     • barra de ferramentas / botão da guia TeX / Ctrl+Alt+K: o bloco atual, a seleção ou o documento todo.
   Cada passo sai com ✓, ✗ ou ?; clicar leva à linha no TeX. */
(function (T) {
  'use strict';
  const esc = T.esc, $ = s => document.querySelector(s);
  let pop = null, ultimo = null, filtro = 'todos', inline = true, reais = false, pedido = { tipo: 'auto' };
  const REL = { '=': '=', '<=': '\\leq', '>=': '\\geq', '<': '<', '>': '>', '!=': '\\neq', '~': '\\approx', '==': '\\equiv' };

  /* ---------------------------------------------------------------- há o que conferir? (rápido, só no navegador) */
  const ENV_EQ = 'equation|align|alignat|gather|eqnarray|flalign|multline';
  const RE_REL = /[=<>]|\\(?:le|ge|leq|geq|leqslant|geqslant)(?![A-Za-z])/;
  const RE_CONTA = /[+\-*/^]|\\(?:frac|dfrac|sqrt|sum|prod|int|sin|cos|tan|log|ln|exp|cdot|times)(?![A-Za-z])/;
  const viavel = new Map();
  function conferivel(src) {
    if (!src || src.length > 40000) return false;
    const ch = src.length + ':' + src.slice(0, 80) + src.slice(-80);
    if (viavel.has(ch) && viavel.get(ch).s === src) return viavel.get(ch).v;
    const t = src.replace(/(?<!\\)%[^\n]*/g, '');
    const segs = [];
    const re = new RegExp('\\\\begin\\{(' + ENV_EQ + ')(\\*?)\\}([\\s\\S]*?)\\\\end\\{\\1\\2\\}', 'g'); let m;
    while ((m = re.exec(t))) segs.push({ s: m[3], env: true });
    const outros = t.replace(re, ' ');
    const rs = [/(?<!\\)\\\[([\s\S]+?)(?<!\\)\\\]/g, /\$\$([\s\S]+?)\$\$/g, /\\\(([\s\S]+?)\\\)/g];
    let resto = outros;
    for (const r of rs) { while ((m = r.exec(resto))) segs.push({ s: m[1], env: false }); resto = resto.replace(r, ' '); }
    const rin = /(?<!\\)\$([^$\n][^$]{0,300}?)(?<!\\)\$/g; while ((m = rin.exec(resto))) segs.push({ s: m[1], env: false });
    const v = segs.some(g => { const x = g.s.replace(/\\(?:label|tag\*?)\{[^}]*\}/g, '').replace(/\\(?:begin|end)\{[a-z*]+\}/g, ''); return RE_REL.test(x) && (g.env || RE_CONTA.test(x)); });
    if (viavel.size > 400) viavel.clear();
    viavel.set(ch, { s: src, v }); return v;
  }

  /* ---------------------------------------------------------------- passos ignorados: o usuário decide que uma conta não cabe na verificação; fica guardado por documento */
  const docChave = () => T.S.caminho || '(sem arquivo)';
  const chaveP = p => (p.esq_tex + '|' + p.rel + '|' + p.dir_tex).replace(/\s+/g, '');
  const lerIgn = () => { const o = T.ls.get('confIgnorados', {}) || {}; return new Set(o[docChave()] || []); };
  const gravaIgn = s => { const o = Object.assign({}, T.ls.get('confIgnorados', {}) || {}); if (s.size) o[docChave()] = [...s].slice(-2000); else delete o[docChave()]; T.ls.set('confIgnorados', o); };
  /** marca os passos ignorados e refaz a contagem (os ignorados não contam como certos, com erro nem não conferidos) */
  function aplicaIgn(r) {
    const ig = lerIgn(), res = { ok: 0, erro: 0, nao: 0, ign: 0 };
    for (const c of r.cadeias) for (const p of c.passos) { p.ignorado = ig.has(chaveP(p)); if (p.ignorado) res.ign++; else res[p.estado] = (res[p.estado] || 0) + 1; }
    r.resumo = res; return r;
  }
  function mudaIgn(passos, ignorar) {
    const ig = lerIgn(); passos.forEach(p => { if (ignorar) ig.add(chaveP(p)); else ig.delete(chaveP(p)); }); gravaIgn(ig);
    if (!ultimo) return; aplicaIgn(ultimo); desenha(); registraEstados(ultimo, alvoUltimo || {}, pedido); atualizaPontos();
  }

  /* ---------------------------------------------------------------- resultado guardado: bloco certo (✓ verde) ou com erro (✗ vermelho) enquanto o texto não muda */
  const estadosBloco = new Map();          // texto do bloco (aparado) -> { estado: 'ok'|'erro', ok, erro, nao }: vale enquanto o texto é o mesmo (os ids dos blocos mudam a cada reanálise)
  const chaveBloco = b => b.src.trim();
  const guardaBloco = (b, st) => { if (st) { if (estadosBloco.size > 600) estadosBloco.delete(estadosBloco.keys().next().value); estadosBloco.set(chaveBloco(b), st); } else estadosBloco.delete(chaveBloco(b)); };
  const estadosTexto = new Map();          // texto de uma unidade (ambiente, parágrafo, janela de fórmula) -> { estado, ok, erro, nao }
  const estadoDe = c => (c.erro > 0 ? 'erro' : c.ok > 0 ? 'ok' : null);
  const mesmo = (a, b) => (a || '').trim() === (b || '').trim();
  const aplicaEstado = (bt, st) => {
    bt.classList.toggle('ok', !!st && st.estado === 'ok'); bt.classList.toggle('erro', !!st && st.estado === 'erro');
    bt.textContent = st && st.estado === 'erro' ? '✗' : '✓';
    const base = bt.dataset.base || bt.title; bt.dataset.base = base;
    bt.title = !st ? base : st.estado === 'erro' ? `Verificado: ${st.erro} passo(s) com erro${st.nao ? ', ' + st.nao + ' não conferido(s)' : ''}. Clique para ver e conferir de novo.`
      : `Verificado: ${st.ok} passo(s) certo(s)${st.nao ? ' (' + st.nao + ' não conferido[s])' : ''}. Clique para conferir de novo.`;
  };
  function linhasIniciais() {          // linha (1…) em que cada bloco começa, no texto do documento
    const d = T.S.doc, bruto = T.textoCompleto(), ini = [];
    let linha = 1 + (bruto.slice(0, d.pre.length + d.lead.length).match(/\n/g) || []).length;
    for (const b of d.blocos) { ini.push(linha); linha += ((b.src + b.ws).match(/\n/g) || []).length; }
    return ini;
  }
  function registraEstados(r, a, pedidoAtual) {
    const d = T.S.doc; if (!d) return;
    if (a.semLinhas) {          // fórmula da janela de edição: o resultado vale para aquele texto
      const c = r.resumo, e = estadoDe(c), chave = (pedidoAtual.texto || '').trim();
      if (chave) { if (e) estadosTexto.set(chave, { estado: e, ok: c.ok || 0, erro: c.erro || 0, nao: c.nao || 0 }); else estadosTexto.delete(chave); }
      return;
    }
    if (a.rotulo === 'bloco em edição') {          // um bloco só, com o texto do campo
      const c = r.resumo, e = estadoDe(c), b = d.blocos[pedidoAtual.i];
      if (b) { const chave = (a.srcEdicao || b.src).trim(); if (e) estadosBloco.set(chave, { estado: e, ok: c.ok || 0, erro: c.erro || 0, nao: c.nao || 0 }); else estadosBloco.delete(chave); }
      reaplica(); return;
    }
    const ini = linhasIniciais(), n = ini.length, cont = new Map();
    const blocoDa = L => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ini[m] <= L) lo = m; else hi = m - 1; } return lo; };
    for (const c of r.cadeias) for (const p of c.passos) { if (p.ignorado) continue; const k = blocoDa(p.linha); const x = cont.get(k) || { ok: 0, erro: 0, nao: 0 }; x[p.estado]++; cont.set(k, x); }
    const total = total_().split('\n').length;
    const de = a.de === undefined ? 1 : a.de, ate = a.ate === undefined ? total : a.ate;
    for (let k = 0; k < n; k++) {
      const b = d.blocos[k], fimUtil = ini[k] + (b.src.match(/\n/g) || []).length;          // última linha com texto do bloco (as linhas em branco depois dele não contam)
      if (ini[k] < de || fimUtil > ate) continue;          // só marca blocos que o pedido cobriu por inteiro (um trecho de um bloco não vale pelo bloco)
      const x = cont.get(k), e = x ? estadoDe(x) : null;
      guardaBloco(b, e ? { estado: e, ok: x.ok, erro: x.erro, nao: x.nao } : null);
    }
    reaplica();
  }
  const total_ = () => T.textoCompleto().replace(/\r\n/g, '\n');
  let reT = 0;
  function reaplica() {          // botões ✓/✗ fixos nos blocos já verificados (só enquanto o texto do bloco é o mesmo que foi conferido)
    clearTimeout(reT);
    reT = setTimeout(() => {
      const d = T.S.doc; if (!d || !estadosBloco.size) return;
      document.querySelectorAll('#papel .bl[data-i]').forEach(bl => {
        const b = d.blocos[+bl.dataset.i]; if (!b || bl.dataset.i === '-1') return;
        const st = estadosBloco.get(chaveBloco(b)), velho = bl.querySelector(':scope > .conf-lat');
        if (!st) { if (velho && velho.classList.contains('fixo')) velho.remove(); return; }
        if (bl.dataset.ok !== '1' && !bl.classList.contains('editando')) return;
        const bt = velho || criaBotaoLat(bl, bl.classList.contains('editando'));
        bt.classList.add('fixo'); aplicaEstado(bt, st);
      });
    }, 120);
  }

  /* ---------------------------------------------------------------- de onde conferir */
  const total = () => T.textoCompleto().replace(/\r\n/g, '\n');
  function linhaDoBloco(i) {          // 1-based
    const d = T.S.doc; let pos = d.pre.length + d.lead.length;
    for (let q = 0; q < i; q++) pos += d.blocos[q].src.length + d.blocos[q].ws.length;
    return T.textoCompleto().slice(0, pos).split('\n').length;          // pos conta no texto como está (com \r\n, se houver)
  }
  const faixaDoBloco = i => { const de = linhaDoBloco(i), ate = i + 1 < T.S.doc.blocos.length ? linhaDoBloco(i + 1) - 1 : total().split('\n').length; return { de, ate: Math.max(de, ate) }; };
  function blocoAtual() {
    const d = T.S.doc; if (!d || !d.blocos.length) return -1;
    if (T.Dock.visivel('tex')) {
      const ta = $('#cod'), l = ta.value.slice(0, ta.selectionStart).split('\n').length;
      let i = 0; for (let q = 0; q < d.blocos.length; q++) { if (linhaDoBloco(q) <= l) i = q; else break; }
      return i;
    }
    if (T.S.ed && T.S.ed.i !== undefined && T.S.ed.i >= 0) return T.S.ed.i;
    const topo = $('#centro').getBoundingClientRect().top + 60;
    const bl = [...document.querySelectorAll('#papel .bl[data-i]')].find(e => e.dataset.i !== '-1' && e.getBoundingClientRect().bottom > topo);
    return bl ? +bl.dataset.i : 0;
  }
  /** o que mandar ao servidor: { texto, de, ate, rotulo, semLinhas } */
  function alvo() {
    const p = pedido;
    if (p.tipo === 'tudo') return { texto: total(), rotulo: 'documento todo' };
    if (p.tipo === 'texto') {          // fórmula em edição: só o texto da janela (as hipóteses "% conferir:" do documento vão junto)
      const hip = (total().match(/^[ \t]*%\s*conferir\s*:.*$/gm) || []).join('\n');
      return { texto: (hip ? hip + '\n' : '') + p.texto, rotulo: 'fórmula em edição', semLinhas: true };
    }
    if (p.tipo === 'intervalo') return { texto: total(), de: p.de, ate: p.ate, rotulo: p.de === p.ate ? 'linha ' + p.de : 'linhas ' + p.de + '–' + p.ate };
    if (p.tipo === 'bloco') {
      let texto = total();
      const bl = T.elBloco ? T.elBloco(p.i) : null, ed = bl && bl.classList.contains('editando') ? bl.querySelector('textarea') : null;
      if (ed) {          // bloco aberto para edição: vale o que está no campo, não o que está gravado
        const d = T.S.doc, bruto = T.textoCompleto(); let pos = d.pre.length + d.lead.length;
        for (let q = 0; q < p.i; q++) pos += d.blocos[q].src.length + d.blocos[q].ws.length;
        texto = (bruto.slice(0, pos) + ed.value + bruto.slice(pos + d.blocos[p.i].src.length)).replace(/\r\n/g, '\n');
        const de = texto.slice(0, bruto.slice(0, pos).replace(/\r\n/g, '\n').length).split('\n').length;
        return { texto, de, ate: de + ed.value.split('\n').length - 1, rotulo: 'bloco em edição', srcEdicao: ed.value };
      }
      const f = faixaDoBloco(p.i); return { texto, de: f.de, ate: f.ate, rotulo: 'bloco (linhas ' + f.de + '–' + f.ate + ')' };
    }
    // automático: seleção na guia TeX, ou o bloco atual
    if (T.Dock.visivel('tex')) {
      const ta = $('#cod');
      if (ta.selectionEnd > ta.selectionStart) {
        const de = ta.value.slice(0, ta.selectionStart).split('\n').length, ate = ta.value.slice(0, ta.selectionEnd).split('\n').length;
        return { texto: ta.value.replace(/\r\n/g, '\n'), de, ate, rotulo: de === ate ? 'linha ' + de : 'linhas ' + de + '–' + ate };
      }
    }
    const i = blocoAtual(); if (i < 0) return { texto: total(), rotulo: 'documento todo' };
    const f = faixaDoBloco(i); return { texto: total(), de: f.de, ate: f.ate, rotulo: 'bloco atual (linhas ' + f.de + '–' + f.ate + ')' };
  }

  /* ---------------------------------------------------------------- janela de resultados */
  function fecha() { if (pop) { pop.remove(); pop = null; } document.removeEventListener('keydown', tecla, true); }
  const tecla = ev => { if (ev.key === 'Escape' && pop) { ev.stopPropagation(); fecha(); } };
  const mat = tex => { try { return T.R.mathHTML(tex, false, T.S.ctx); } catch (e) { return esc(tex); } };

  /* a conferência vive numa guia das Ferramentas (✓ Conferir); sem o dock, cai numa janela solta */
  const hospedeiro = () => document.querySelector('#p-ferr_conferir .ferr-corpo');
  let soltaPedida = false;          // chamadas do Visual, da janela de fórmula e da guia TeX mostram a janela solta (sem trocar de guia); a barra e o atalho usam a guia das Ferramentas
  function cria(host) {
    if (pop && pop.isConnected) return;
    if (soltaPedida) host = null; else if (!host) host = hospedeiro();
    if (!soltaPedida && !host && window.TexDock && window.TexDock.abrir) { window.TexDock.abrir('ferr_conferir'); if (pop && pop.isConnected) return; host = hospedeiro(); }
    const flut = !host;
    pop = document.createElement('div'); pop.className = flut ? 'pop conf-pop conf-flut' : 'conf-pop conf-tab';
    pop.innerHTML = '<div class="cab"><b>✓ Conferir contas</b><span class="nota conf-esc"></span><span class="grow"></span>' + (flut ? '<button class="btn sm" data-a="fecha">Fechar</button>' : '') + '</div>'
      + '<div class="conf-barra"><button class="btn sm" data-e="auto">Bloco / seleção</button><button class="btn sm" data-e="tudo">Documento todo</button>'
      + '<label class="nota conf-chk"><input type="checkbox" data-a="inline" checked> fórmulas no meio do texto</label>'
      + '<label class="nota conf-chk" title="Sem isto, as variáveis são reais positivas. Com isto podem ser negativas (identidades que só valem para x>0 passam a falhar). Também vale a linha % conferir: reais no arquivo."><input type="checkbox" data-a="reais"> reais quaisquer</label><span class="grow"></span>'
      + '<button class="btn sm" data-f="todos">Todos</button><button class="btn sm" data-f="erro">Só erros</button><button class="btn sm" data-a="de-novo">Conferir de novo</button></div>'
      + '<div class="conf-res"><div class="nota">Escolha “Bloco / seleção” ou “Documento todo” para conferir as contas.</div></div>'
      + '<div class="nota conf-rod">SymPy: álgebra, potências, frações, funções, somas e integrais simples. Normas, limites e desigualdades “por teorema” aparecem como ? (não conferidos). Hipóteses: <code>% conferir: t&gt;0, 0&lt;tau&lt;t</code> no começo do arquivo, ou escreva-as no parágrafo ($t&gt;0$).</div>';
    (host || document.body).appendChild(pop);
    if (flut) { pop.style.left = Math.max(8, (innerWidth - Math.min(780, innerWidth * .94)) / 2) + 'px'; pop.style.top = '70px'; }
    const cab = pop.querySelector('.cab'); let arr = null;
    cab.addEventListener('pointerdown', ev => { if (!flut || ev.target.closest('button')) return; const r = pop.getBoundingClientRect(); arr = [ev.clientX - r.left, ev.clientY - r.top]; cab.setPointerCapture(ev.pointerId); });
    cab.addEventListener('pointermove', ev => { if (arr) { pop.style.left = Math.max(0, ev.clientX - arr[0]) + 'px'; pop.style.top = Math.max(0, ev.clientY - arr[1]) + 'px'; } });
    cab.addEventListener('pointerup', () => { arr = null; });
    pop.addEventListener('click', ev => {
      const ig = ev.target.closest('[data-ign-passo],[data-ign-cad],[data-ign-todos]');
      if (ig) {          // ignorar / voltar a conferir (sem levar o cursor ao TeX)
        ev.stopPropagation();
        if (ig.dataset.ignTodos) { gravaIgn(new Set()); if (ultimo) { aplicaIgn(ultimo); desenha(); registraEstados(ultimo, alvoUltimo || {}, pedido); atualizaPontos(); } return; }
        if (ig.dataset.ignCad !== undefined) { const c = ultimo && ultimo.cadeias[+ig.dataset.ignCad]; if (c) mudaIgn(c.passos.filter(p => p.estado !== 'ok'), true); return; }
        const [ci, pi] = ig.dataset.ignPasso.split(':').map(Number), p = ultimo && ultimo.cadeias[ci] && ultimo.cadeias[ci].passos[pi]; if (p) mudaIgn([p], !ig.dataset.volta); return;
      }
      const b = ev.target.closest('[data-a],[data-e],[data-f],.conf-passo'); if (!b) return;
      if (b.dataset.a === 'fecha') fecha();
      else if (b.dataset.a === 'de-novo') roda();
      else if (b.dataset.e) { pedido = { tipo: b.dataset.e }; roda(); }
      else if (b.dataset.f) { filtro = b.dataset.f; desenha(); }
      else if (b.classList.contains('conf-passo') && b.dataset.l && T.hooks.irNoTex) T.hooks.irNoTex({ linha: +b.dataset.l });
    });
    pop.querySelector('[data-a=inline]').addEventListener('change', ev => { inline = ev.target.checked; roda(); });
    pop.querySelector('[data-a=reais]').addEventListener('change', ev => { reais = ev.target.checked; roda(); });
    if (flut) document.addEventListener('keydown', tecla, true);
  }
  /** monta a conferência dentro de um contêiner (guia das Ferramentas); mantém o último resultado */
  T.conferirMonta = box => { soltaPedida = false; if (pop && pop.isConnected && pop.classList.contains('conf-flut')) fecha(); if (pop && pop.isConnected && pop.parentNode !== box) { box.appendChild(pop); } else cria(box); if (ultimo) desenha(); marcaBotoes(); };

  function marcaBotoes() {
    if (!pop) return;
    const e = pedido.tipo === 'tudo' ? 'tudo' : 'auto';
    pop.querySelectorAll('[data-e]').forEach(b => b.classList.toggle('primary', b.dataset.e === e));
    pop.querySelectorAll('[data-f]').forEach(b => b.classList.toggle('primary', b.dataset.f === filtro));
  }

  function desenha() {
    if (!pop || !ultimo) return;
    marcaBotoes();
    const r = ultimo, res = r.resumo, box = pop.querySelector('.conf-res');
    pop.querySelector('.conf-esc').textContent = ultimo.rotulo || '';
    let h = `<div class="conf-sum"><span class="conf-ok">✓ ${res.ok || 0} certos</span><span class="conf-erro">✗ ${res.erro || 0} com erro</span><span class="conf-nao">? ${res.nao || 0} não conferidos</span>${res.ign ? `<span class="conf-ign" title="Contas que você marcou para não verificar neste documento">⊘ ${res.ign} ignorados <button class="btn sm" data-ign-todos="1">Reativar todos</button></span>` : ''}</div>`;
    const hip = [...new Set([...(r.hipoteses || []), ...(r.condicoes || []).map(c => c.tex.replace(/\s+/g, ''))])];
    if (hip.length) h += `<div class="nota">Hipóteses usadas: ${hip.map(x => '<code>' + esc(x) + '</code>').join(' ')}</div>`;
    h += `<div class="nota">Variáveis: ${r.dominio === 'reais' ? 'reais quaisquer' : 'reais positivas'}${r.parcial ? ' · <b>resultado parcial</b>: o limite de tempo/quantidade foi atingido; confira por blocos' : ''}</div>`;
    let n = 0;
    for (const c of r.cadeias) {
      const passos = c.passos.filter(p => filtro === 'todos' || (p.estado === 'erro' && !p.ignorado));
      if (!passos.length) continue;
      const ci = r.cadeias.indexOf(c), pend = c.passos.filter(p => !p.ignorado && p.estado !== 'ok').length;
      h += `<div class="conf-cad">${c.env === 'texto' ? 'no texto' : esc(c.env)}${r.semLinhas ? '' : ' · linha ' + c.linha}${pend ? ` <button class="btn sm conf-bi" data-ign-cad="${ci}" title="Não verificar nenhum passo desta conta">⊘ ignorar esta conta</button>` : ''}</div>`;
      for (const p of passos) {
        n++;
        const ic = p.ignorado ? '⊘' : p.estado === 'ok' ? '✓' : p.estado === 'erro' ? '✗' : '?';
        const tex = `${p.esq_tex} ${REL[p.rel] || p.rel} ${p.dir_tex}`;
        h += `<div class="conf-passo ${p.ignorado ? 'ign' : p.estado}" ${r.semLinhas ? '' : `data-l="${p.linha}" title="Ir para a linha ${p.linha} no TeX"`}><span class="conf-ic">${ic}</span><span class="conf-l">${r.semLinhas ? '' : p.linha}</span><span class="conf-m">${mat(tex)}</span>`
          + (p.ignorado ? `<div class="conf-det nota">Ignorado: esta conta não é verificada neste documento. <button class="btn sm" data-ign-passo="${r.cadeias.indexOf(c)}:${c.passos.indexOf(p)}" data-volta="1">Voltar a conferir</button></div>`
          : p.estado === 'erro' ? `<div class="conf-det">${esc(p.msg || '')}${p.dif_tex ? ' · diferença (esq − dir): ' + mat(p.dif_tex) : ''}${p.correto_tex ? '<br><b>O lado esquerdo, calculado e simplificado, vale:</b> ' + mat(p.correto_tex) : ''}${p.sugestao ? '<br><b>Pista:</b> ' + esc(p.sugestao) : ''}<br><button class="btn sm" data-ign-passo="${r.cadeias.indexOf(c)}:${c.passos.indexOf(p)}" title="Não marcar este passo como erro: uso quando a verificação não se aplica (ex.: igualdade por definição, aproximação, identidade que vale só em certas condições)">⊘ Ignorar este passo</button></div>`
            : p.estado === 'nao' ? `<div class="conf-det nota">${esc(p.msg || '')} <button class="btn sm" data-ign-passo="${r.cadeias.indexOf(c)}:${c.passos.indexOf(p)}">⊘ Ignorar</button></div>` : '') + '</div>';
      }
    }
    if (!n) h += `<div class="conf-vazio">${(res.ok || res.erro || res.nao) ? 'Nenhum passo para mostrar com este filtro.' : 'Nenhuma conta com sinal de igualdade ou desigualdade neste trecho.'}</div>`;
    box.innerHTML = h;
  }

  let seq = 0;
  async function roda() {
    cria(); marcaBotoes();
    const box = pop.querySelector('.conf-res'); box.innerHTML = '<div class="nota">Conferindo…</div>';
    const a = alvo(), meu = ++seq; alvoUltimo = a;
    try {
      const r = await T.post('/api/conferir', { texto: a.texto, de: a.de, ate: a.ate, inline, dominio: reais ? 'reais' : null });
      if (meu !== seq || !pop) return;
      if (r.erro) { box.innerHTML = `<div class="conf-vazio">${esc(r.erro)}</div>`; return; }
      ultimo = Object.assign(r, { rotulo: a.rotulo, semLinhas: !!a.semLinhas }); aplicaIgn(ultimo); desenha();
      registraEstados(r, a, pedido); atualizaPontos();
    } catch (e) { if (pop) box.innerHTML = `<div class="conf-vazio">Não consegui conferir: ${esc(e.message)}</div>`; }
  }
  function atualizaPontos() {          // botões que mostram o resultado (janela de fórmula, guia TeX)
    document.querySelectorAll('.pop').forEach(p => { if (p._atualizaConf) p._atualizaConf(); });
    const a = alvoUltimo;
    if (a && a.de !== undefined && a.texto && ultimo && ultimo.resumo) {
      const e = estadoDe(ultimo.resumo), chave = a.texto.split('\n').slice(a.de - 1, a.ate).join('\n').trim();
      if (e) estadosTexto.set(chave, { estado: e, ok: ultimo.resumo.ok || 0, erro: ultimo.resumo.erro || 0, nao: ultimo.resumo.nao || 0 }); else estadosTexto.delete(chave);
    }
  }
  let alvoUltimo = null;
  const abre = (p, solta) => {
    pedido = p || { tipo: 'auto' }; soltaPedida = !!solta;
    if (solta && pop && pop.isConnected && !pop.classList.contains('conf-flut')) { pop.remove(); pop = null; }          // estava na guia: sai de lá e vira janela solta
    if (!solta && pop && pop.classList.contains('conf-flut')) fecha();
    roda();
  };
  T.conferir = p => abre(p, false);
  T.conferirBloco = i => abre({ tipo: 'bloco', i }, true);
  T.conferirIntervalo = (de, ate) => abre({ tipo: 'intervalo', de, ate }, true);
  T.conferirTexto = texto => abre({ tipo: 'texto', texto }, true);
  T.conferivel = conferivel;

  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('#rb-conferir, #cod-conferir'); if (b) { ev.preventDefault(); abre({ tipo: 'auto' }, b.id === 'cod-conferir'); } });          // #rb-conferir (barra) = guia; #cod-conferir (guia TeX) = janela solta
  document.addEventListener('keydown', ev => { if (window.TexAtalhos && window.TexAtalhos.casa(ev, 'conferir')) { ev.preventDefault(); abre({ tipo: 'auto' }, false); } });

  /* ---------------------------------------------------------------- Visual: ✓ na lateral direita do bloco (como o "+" da esquerda) */
  let confBl = null;
  const limpaConf = () => { document.querySelectorAll('.conf-lat:not(.conf-ed):not(.fixo)').forEach(x => x.remove()); if (confBl) confBl.classList.remove('tem-conf'); confBl = null; };
  function mostraConf(bl) {
    const editando = bl.classList.contains('editando');
    if (!editando && confBl === bl && bl.isConnected && bl.querySelector('.conf-lat')) return;
    if (!editando) limpaConf();
    const i = +bl.dataset.i, b = T.S.doc && T.S.doc.blocos[i];
    if (!b || i < 0 || /^(bruto|comentario|bibliografia)$/.test(b.kind) || (!editando && bl.dataset.ok !== '1')) return;
    const ed = editando ? bl.querySelector('textarea') : null;
    if (!conferivel(ed ? ed.value : b.src)) { const velho = bl.querySelector(':scope > .conf-lat'); if (velho) velho.remove(); return; }
    if (bl.querySelector(':scope > .conf-lat')) return;
    criaBotaoLat(bl, editando);
    if (!editando) confBl = bl;
  }
  function criaBotaoLat(bl, editando) {
    const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'conf-lat' + (editando ? ' conf-ed' : ''); bt.tabIndex = -1; bt.textContent = '✓';
    bt.title = 'Conferir as contas deste bloco (SymPy)';
    bl.appendChild(bt); bl.classList.add('tem-conf');
    const c = $('#centro').getBoundingClientRect(), r = bt.getBoundingClientRect();
    if (r.right > c.right - 2) bt.classList.add('dentro');          // sem espaço fora do papel: entra no canto do bloco
    const b = T.S.doc.blocos[+bl.dataset.i], st = b && estadosBloco.get(chaveBloco(b));
    if (st) { bt.classList.add('fixo'); aplicaEstado(bt, st); }
    return bt;
  }
  const papel = $('#papel');
  papel.addEventListener('mouseover', ev => { const bl = ev.target.closest && ev.target.closest('.bl[data-i]'); if (bl && bl !== confBl) mostraConf(bl); else if (!bl) limpaConf(); });
  papel.addEventListener('mouseleave', limpaConf);
  const interrompe = ev => { if (ev.target.closest && ev.target.closest('.conf-lat')) { ev.stopPropagation(); if (ev.type === 'click') { ev.preventDefault(); T.conferirBloco(+ev.target.closest('.bl').dataset.i); } } };
  ['pointerdown', 'mousedown', 'click'].forEach(t => papel.addEventListener(t, interrompe, true));
  new MutationObserver(() => { if (estadosBloco.size) reaplica(); }).observe(papel, { childList: true, subtree: true });          // bloco redesenhado: o V/X volta
  // bloco em edição: o botão fica fixo enquanto o campo está aberto
  new MutationObserver(() => { document.querySelectorAll('#papel .bl.editando[data-i]').forEach(bl => mostraConf(bl)); }).observe(papel, { attributes: true, subtree: true, attributeFilter: ['class'] });

  /* ---------------------------------------------------------------- janela de edição da fórmula: "✓ Conferir" no rodapé */
  function ligaPop(p) {
    if (p.dataset.conf || !p.classList.contains('pop') || p.classList.contains('conf-pop') || p.classList.contains('ocr-pop')) return;
    const ta = p.querySelector('textarea'), rod = p.querySelector('.rod'); if (!ta || !rod || !p.querySelector('.vis')) return;
    p.dataset.conf = '1';
    const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'btn sm conf-pop-bt'; bt.textContent = '✓ Conferir'; bt.title = 'Conferir as contas desta fórmula (SymPy)';
    rod.insertBefore(bt, rod.querySelector('.grow') ? rod.querySelector('.grow').nextSibling : rod.firstChild);
    const atualiza = () => { bt.hidden = !conferivel(ta.value); const st = estadosTexto.get(ta.value.trim()); bt.classList.toggle('ok', !!st && st.estado === 'ok'); bt.classList.toggle('erro', !!st && st.estado === 'erro'); bt.textContent = st ? (st.estado === 'erro' ? '✗ Com erro — conferir de novo' : '✓ Certo — conferir de novo') : '✓ Conferir'; };
    p._atualizaConf = atualiza;
    ta.addEventListener('input', atualiza); atualiza();
    bt.addEventListener('click', ev => { ev.preventDefault(); T.conferirTexto(ta.value); });
    /* ∑ Calcular: operações do SymPy com o passo a passo, dentro desta mesma janela (a escolha e o último resultado ficam guardados) */
    const bc = document.createElement('button'); bc.type = 'button'; bc.className = 'btn sm calc-pop-bt'; bc.textContent = '∑ Calcular'; bc.title = 'Calcular esta fórmula (derivar, integrar, simplificar, resolver…) com o passo a passo, aqui mesmo';
    rod.insertBefore(bc, bt);
    let painel = null, divisor = null, sujo = false;
    const reposiciona = () => { const r = p.getBoundingClientRect(); p.style.top = Math.max(8, Math.min(r.top, innerHeight - r.height - 8)) + 'px'; p.style.left = Math.max(8, Math.min(r.left, innerWidth - r.width - 8)) + 'px'; };          // a janela cresce com o painel: mantém tudo à vista
    let alt0 = 240; try { alt0 = Math.max(90, +localStorage.getItem('wtex_calc_pop_alt') || 240); } catch (e) { alt0 = 240; }
    const lembra = v => { try { localStorage.setItem('wtex_calc_pop_aberto', v ? '1' : '0'); } catch (e) { /* sem armazenamento */ } };
    const alterna = abrir => {
      if (!painel) { painel = document.createElement('div'); painel.className = 'pp-calc ferr-corpo'; painel.hidden = true; painel.style.height = alt0 + 'px';
        divisor = document.createElement('div'); divisor.className = 'pp-split'; divisor.hidden = true; divisor.title = 'Arraste para escolher a altura da área de cálculo (duplo clique: tamanho padrão)'; divisor.innerHTML = '<span></span>';
        rod.parentNode.insertBefore(divisor, rod); rod.parentNode.insertBefore(painel, rod);          // edição | divisor | cálculo | rodapé
        divisor.addEventListener('pointerdown', ev => { ev.preventDefault(); divisor.setPointerCapture(ev.pointerId); const y0 = ev.clientY, h0 = painel.offsetHeight; divisor.classList.add('on');
          const mv = e2 => { painel.style.height = Math.max(90, Math.min(innerHeight * 0.8, h0 + (y0 - e2.clientY))) + 'px'; };
          const up = () => { divisor.classList.remove('on'); divisor.removeEventListener('pointermove', mv); divisor.removeEventListener('pointerup', up); reposiciona(); };
          divisor.addEventListener('pointermove', mv); divisor.addEventListener('pointerup', up); });
        divisor.addEventListener('dblclick', () => { painel.style.height = '240px'; }); if (T.calcularEm) T.calcularEm(painel, ta.value); painel.addEventListener('input', e2 => { if (e2.target.id === 'fc-f') sujo = true; });
        let ult = painel.offsetHeight; new ResizeObserver(() => { if (painel.hidden) return; const h = painel.offsetHeight; if (Math.abs(h - ult) > 2) { ult = h; try { localStorage.setItem('wtex_calc_pop_alt', String(h)); } catch (e3) { /* sem armazenamento */ } reposiciona(); } }).observe(painel); }
      painel.hidden = abrir === undefined ? !painel.hidden : !abrir; divisor.hidden = painel.hidden; bc.classList.toggle('on', !painel.hidden); lembra(!painel.hidden);
      if (!painel.hidden) setTimeout(reposiciona, 0);
    };
    bc.addEventListener('click', ev => { ev.preventDefault(); alterna(); });
    ta.addEventListener('input', () => { if (painel && !painel.hidden && !sujo) { const f = painel.querySelector('#fc-f'); if (f) f.value = ta.value; } });
    let aberto = false; try { aberto = localStorage.getItem('wtex_calc_pop_aberto') === '1'; } catch (e) { aberto = false; }
    if (aberto) setTimeout(() => alterna(true), 0);
  }
  new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList.contains('pop')) ligaPop(n); }); }).observe(document.body, { childList: true });

  /* ---------------------------------------------------------------- guia TeX: ✓ ao lado do ambiente ou parágrafo sob o mouse / cursor */
  (function guiaTex() {
    const ta = $('#cod'), wrap = ta && ta.parentElement; if (!ta || !wrap) return;
    const bt = document.createElement('button'); bt.type = 'button'; bt.className = 'conf-tex'; bt.textContent = '✓'; bt.hidden = true; wrap.appendChild(bt);
    let un = null, linhasV = null, linhasT = '', hideT = 0, tM = 0;
    const linhas = () => { if (linhasT !== ta.value) { linhasT = ta.value; linhasV = linhasT.split('\n'); } return linhasV; };
    const FIM_EQ = new RegExp('\\\\end\\{(' + ENV_EQ + ')\\*?\\}');
    const INI_EQ = new RegExp('\\\\begin\\{(' + ENV_EQ + ')(\\*?)\\}');
    function unidadeEm(L) {          // L: linha (1…)
      const ls = linhas(), n = ls.length, i = L - 1; if (i < 0 || i >= n) return null;
      for (let k = i; k >= Math.max(0, i - 150); k--) {          // dentro de um ambiente de equação?
        const m = INI_EQ.exec(ls[k]);
        if (m) { const fim = '\\end{' + m[1] + m[2] + '}'; for (let q = Math.max(k, i); q < Math.min(n, k + 250); q++) { if (ls[q].includes(fim)) return q >= i ? { de: k + 1, ate: q + 1 } : null; } return null; }
        if (k < i && FIM_EQ.test(ls[k])) break;
      }
      if (!ls[i].trim()) return null;
      let a = i, b = i;
      while (a > 0 && ls[a - 1].trim() && i - a < 40) a--;
      while (b < n - 1 && ls[b + 1].trim() && b - i < 40) b++;
      return { de: a + 1, ate: b + 1 };
    }
    function mostra(u) {
      clearTimeout(hideT);
      if (!u || !conferivel(linhas().slice(u.de - 1, u.ate).join('\n'))) { un = null; bt.hidden = true; return; }
      un = u;
      const cc = T.campoCodigo, y = (cc ? cc.yDaLinha(ta, u.de) : (u.de - 1) * 19) - ta.scrollTop;
      if (y > ta.clientHeight - 14 || y < -((cc ? cc.yDaLinha(ta, u.ate + 1) : u.ate * 19) - (cc ? cc.yDaLinha(ta, u.de) : (u.de - 1) * 19)) + 8) { bt.hidden = true; return; }
      const cc2 = T.campoCodigo, y0 = cc2 ? cc2.yDaLinha(ta, u.de) : (u.de - 1) * 19, y1 = cc2 ? cc2.yDaLinha(ta, u.ate + 1) : u.ate * 19;
      const meio = (y0 + y1) / 2 - ta.scrollTop - 11;          // centro da unidade (limitado ao que está à vista)
      bt.style.top = Math.max(4, Math.min(ta.clientHeight - 30, meio)) + 'px'; bt.hidden = false;
      const st = estadosTexto.get(linhas().slice(u.de - 1, u.ate).join('\n').trim()); bt.classList.toggle('ok', !!st && st.estado === 'ok'); bt.classList.toggle('erro', !!st && st.estado === 'erro'); bt.textContent = st && st.estado === 'erro' ? '✗' : '✓';
      bt.title = 'Conferir as contas ' + (u.ate > u.de ? 'das linhas ' + u.de + '–' + u.ate : 'da linha ' + u.de) + ' (SymPy)';
    }
    const noCursor = () => { if (!T.Dock.visivel('tex')) return; const l = ta.value.slice(0, ta.selectionStart).split('\n').length; mostra(unidadeEm(l)); };
    ['keyup', 'click', 'focus'].forEach(e => ta.addEventListener(e, () => setTimeout(noCursor, 0)));
    ta.addEventListener('scroll', () => { if (un && !bt.hidden) mostra(un); });
    ta.addEventListener('mousemove', ev => {
      if (tM) return; tM = setTimeout(() => { tM = 0; }, 70);
      const r = ta.getBoundingClientRect(), cc = T.campoCodigo; if (!cc) return;
      mostra(unidadeEm(cc.linhaDoY(ta, ev.clientY - r.top + ta.scrollTop)));
    });
    wrap.addEventListener('mouseleave', () => { hideT = setTimeout(noCursor, 600); });
    bt.addEventListener('mousedown', ev => ev.preventDefault());
    bt.addEventListener('click', ev => { ev.preventDefault(); if (un) T.conferirIntervalo(un.de, un.ate); });
    ta.addEventListener('input', () => { bt.hidden = true; un = null; });
  })();
})(window.WTeX);
