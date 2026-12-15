/* WLean — duas telas: "Ligações" (grafo de quem usa o quê, pelos \ref/\eqref) e "Lean → LaTeX" (rascunho explicado de uma prova, com conferidor).
   Os dados vêm do servidor (grafo_doc.py e lean2tex); aqui é só desenho e botões. */
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const guardado = { grafo: null, sel: null, filtro: { contas: true, soltas: true }, tex: null };

  /* ------------------------------------------------------------ Ligações */
  const L = 150, H = 46, VAO_X = 18, VAO_Y = 52;
  function desenhaSvg(g, filtro, sel) {
    const chave = new Map(g.nos.map(n => [n.id, n]));
    const some = n => !filtro.soltas && n.especie === 'equacao';
    const ligs = g.ligacoes.filter(l => (filtro.contas || l.tipo !== 'conta') && !some(chave.get(l.de)) && !some(chave.get(l.para)));
    const niveis = g.camadas.map(c => c.filter(i => !some(chave.get(i)))).filter(c => c.length);
    const larg = Math.max(1, ...niveis.map(c => c.length)) * (L + VAO_X) + VAO_X, alt = niveis.length * (H + VAO_Y) + 12;
    const pos = new Map();
    niveis.forEach((c, i) => { const ini = (larg - (c.length * (L + VAO_X) - VAO_X)) / 2; c.forEach((k, j) => pos.set(k, { x: ini + j * (L + VAO_X), y: 12 + i * (H + VAO_Y) })); });
    const juntas = new Map();
    ligs.forEach(l => { const k = l.de + '>' + l.para; if (!juntas.has(k)) juntas.set(k, []); juntas.get(k).push(l); });
    const perto = new Set(sel ? [sel] : []);
    if (sel) ligs.forEach(l => { if (l.de === sel) perto.add(l.para); if (l.para === sel) perto.add(l.de); });
    let arestas = '';
    juntas.forEach(ls => {
      const a = pos.get(ls[0].de), b = pos.get(ls[0].para); if (!a || !b) return;
      const x1 = a.x + L / 2, y1 = a.y + H, x2 = b.x + L / 2, y2 = b.y - 2, desce = y2 > y1;
      const d = desce ? `M${x1},${y1} C${x1},${y1 + VAO_Y * 0.7} ${x2},${y2 - VAO_Y * 0.7} ${x2},${y2}` : `M${a.x + L},${a.y + H / 2} C${a.x + L + 60},${a.y + H / 2} ${b.x + L + 60},${b.y + H / 2} ${b.x + L},${b.y + H / 2}`;
      const fraca = ls.every(l => l.tipo === 'conta' || l.tipo === 'enunciado'), on = sel && (ls[0].de === sel || ls[0].para === sel);
      const vias = ls.filter(l => l.tipo === 'equacao').map(l => l.via);
      arestas += `<path class="wg-a${fraca ? ' fraca' : ''}${on ? ' on' : ''}${sel && !on ? ' apagada' : ''}" d="${d}" marker-end="url(#wg-ponta${on ? '-on' : ''})"><title>${esc(chave.get(ls[0].de).nome)} → ${esc(chave.get(ls[0].para).nome)}: ${esc(ls.map(l => l.tipo + (l.via ? ' (' + l.via + ')' : '')).join(', '))}</title></path>`;
      if (vias.length && on) arestas += `<text class="wg-via" x="${(x1 + x2) / 2}" y="${(y1 + y2) / 2}">${esc(vias.join(', '))}</text>`;
    });
    const corta = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
    let caixas = '';
    pos.forEach((p, k) => {
      const n = chave.get(k);
      caixas += `<g class="wg-n ${n.especie}${sel === k ? ' sel' : ''}${sel && !perto.has(k) ? ' apagada' : ''}" data-no="${k}" tabindex="0" role="button" aria-label="${esc(n.nome + ' ' + n.rotulo)}"><rect x="${p.x}" y="${p.y}" width="${L}" height="${H}" rx="${n.especie === 'definicao' ? 22 : 6}"/>
        <text x="${p.x + L / 2}" y="${p.y + 19}">${esc(corta(n.nome, 22))}</text><text class="sub" x="${p.x + L / 2}" y="${p.y + 35}">${esc(corta(n.rotulo || 'linha ' + n.linha, 24))}</text><title>${esc(n.titulo || n.nome)}</title></g>`;
    });
    const ponta = (id, cls) => `<marker id="${id}" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto"><path class="${cls}" d="M0,0L8,4L0,8z"/></marker>`;
    return `<svg width="${larg + 70}" height="${alt}" viewBox="0 0 ${larg + 70} ${alt}"><defs>${ponta('wg-ponta', 'wg-p')}${ponta('wg-ponta-on', 'wg-p on')}</defs>${arestas}${caixas}</svg>`;
  }

  function detalhes(g, id) {
    const n = g.nos.find(x => x.id === id); if (!n) return '';
    const nome = i => { const x = g.nos.find(y => y.id === i); return `<button type="button" class="wg-liga" data-no="${i}">${esc(x.nome)}${x.rotulo ? ' <span class="dim">' + esc(x.rotulo) + '</span>' : ''}</button>`; };
    const como = l => ({ enunciado: 'no enunciado', prova: 'na demonstração', equacao: 'pela equação', conta: 'conta (indício)' }[l.tipo]) + (l.tipo === 'equacao' || l.tipo === 'conta' ? ' ' + esc(l.via) : '');
    const lista = (ls, campo) => (ls.length ? '<ul>' + ls.map(l => `<li>${nome(l[campo])} <span class="dim">${como(l)}</span></li>`).join('') + '</ul>' : '<p class="dim">nada</p>');
    return `<div class="wg-det"><div><b>${esc(n.nome)}</b>${n.titulo ? ' — ' + esc(n.titulo) : ''} <span class="dim">linha ${n.linha}${n.secao ? ' · ' + esc(n.secao) : ''}</span> <button type="button" class="btn sm" data-ir="${n.linha}">Ir para a linha</button></div>
      <pre>${esc(n.enunciado)}</pre><div class="wg-duas"><div><b>Usa</b>${lista(g.ligacoes.filter(l => l.para === id), 'de')}</div><div><b>É usado por</b>${lista(g.ligacoes.filter(l => l.de === id), 'para')}</div></div></div>`;
  }

  function ligacoes(c, T, ajuda) {
    c.innerHTML = `<div class="nota">Quem usa o quê, pelos ambientes e pelos <code>\\ref</code> e <code>\\eqref</code> do documento. Sem referência escrita não há ligação (o WTeX não deduz pelo sentido das frases).</div>
      <div class="row ferr-lin"><button type="button" class="btn sm primary" id="wg-go">${guardado.grafo ? 'Atualizar' : 'Montar a partir do documento'}</button>
      <label class="ck"><input type="checkbox" id="wg-contas" ${guardado.filtro.contas ? 'checked' : ''}> ligações de contas (indício)</label><label class="ck"><input type="checkbox" id="wg-soltas" ${guardado.filtro.soltas ? 'checked' : ''}> equações soltas</label></div><div id="wg-res"></div>`;
    const res = c.querySelector('#wg-res');
    const mostra = () => {
      const g = guardado.grafo; if (!g) return;
      if (!g.nos.length) { res.innerHTML = '<div class="ferr-vazio">Não achei definições nem teoremas em ambientes neste documento.</div>'; return; }
      const r = g.resumo;
      res.innerHTML = `<div class="ferr-sum"><span class="ferr-i">${r.definicoes} definições</span><span class="ferr-i">${r.resultados} resultados</span><span class="ferr-i">${r.ligacoes} ligações (${r.por_equacao} por equação)</span><span class="${r.ciclos ? 'ferr-a' : 'ferr-i'}">${r.ciclos} ciclos</span></div>
        <div class="wg-quadro">${desenhaSvg(g, guardado.filtro, guardado.sel)}</div>
        <div class="wg-leg">A seta vai do que é usado para quem usa. Linha tracejada: só no enunciado, ou conta entre equações. Clique num item para ver os detalhes.</div>
        ${guardado.sel ? detalhes(g, guardado.sel) : ''}
        ${g.avisos.length ? `<details class="wg-avisos" ${g.avisos.some(a => a.tipo === 'ciclo' || a.tipo === 'rotulo_inexistente') ? 'open' : ''}><summary>Pontos a olhar (${g.avisos.length})</summary><ul>${g.avisos.map(a => `<li class="${a.tipo === 'ciclo' || a.tipo === 'rotulo_inexistente' ? 'ferr-a' : ''}">${a.nos.length ? `<button type="button" class="wg-liga" data-no="${a.nos[0]}">ver</button> ` : ''}${esc(a.texto)}</li>`).join('')}</ul></details>` : ''}
        <div class="row ferr-lin"><button type="button" class="btn sm" data-cp="tikz">Copiar figura TikZ</button><button type="button" class="btn sm" data-cp="mermaid">Copiar Mermaid</button><button type="button" class="btn sm" data-sv="tikz">Salvar .tikz ao lado do documento</button><button type="button" class="btn sm" data-dg="1" title="Cria um diagrama NOVO na sua biblioteca do TexAnalyst, com um cartão por item, para arrumar, anotar e exportar lá">📚 Criar diagrama no TexAnalyst</button></div>`;
    };
    res.onclick = ev => {
      const no = ev.target.closest('[data-no]'), ir = ev.target.closest('[data-ir]'), cp = ev.target.closest('[data-cp]'), sv = ev.target.closest('[data-sv]');
      if (ir) { if (guardado.grafo.expandido) T.aviso('O documento usa \\input: a linha é a do projeto juntado.', 3500); if (T.hooks.irNoTex) T.hooks.irNoTex({ linha: +ir.dataset.ir }); return; }
      if (cp) { ajuda.copia(guardado.grafo[cp.dataset.cp]); return; }
      const dg = ev.target.closest('[data-dg]');
      if (dg) {
        dg.disabled = true; T.aviso('Criando o diagrama no TexAnalyst…', 2500);
        T.post('/api/wlean/grafo-diagrama', { texto: ajuda.docTexto(), caminho: T.S.caminho || '' }).then(r => {
          dg.disabled = false;
          if (!r.ok) { T.aviso(r.erro || 'Não consegui criar o diagrama.', 6000); return; }
          T.aviso('Diagrama “' + r.nome + '” criado na Biblioteca.', 4500);
          const fecha = document.querySelector('.ferr-pop [data-a=fecha]'); if (fecha) fecha.click();
          T.bibliotecaEm('#/diagramas/' + r.id);
        }).catch(e => { dg.disabled = false; T.aviso('Erro: ' + e.message, 6000); });
        return;
      }
      if (sv) { ajuda.salvaAoLado('_ligacoes.tikz', guardado.grafo.tikz); return; }
      if (no) { const q = res.querySelector('.wg-quadro'), x = q ? q.scrollLeft : 0, y = q ? q.scrollTop : 0; guardado.sel = guardado.sel === no.dataset.no ? null : no.dataset.no; mostra(); const n = res.querySelector('.wg-quadro'); if (n) { n.scrollLeft = x; n.scrollTop = y; } }
    };
    res.onkeydown = ev => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest('.wg-n')) { ev.preventDefault(); ev.target.closest('.wg-n').dispatchEvent(new MouseEvent('click', { bubbles: true })); } };
    c.querySelector('#wg-contas').onchange = ev => { guardado.filtro.contas = ev.target.checked; mostra(); };
    c.querySelector('#wg-soltas').onchange = ev => { guardado.filtro.soltas = ev.target.checked; guardado.sel = null; mostra(); };
    c.querySelector('#wg-go').onclick = async () => {
      res.innerHTML = '<div class="nota">Lendo o documento…</div>';
      const r = await T.post('/api/wlean/grafo', { texto: ajuda.docTexto(), caminho: T.S.caminho || '' });
      if (!r.ok) { res.innerHTML = `<div class="ferr-vazio">${esc(r.erro || 'Erro')}</div>`; return; }
      guardado.grafo = r; guardado.sel = null; mostra();
    };
    mostra();
  }

  /* ------------------------------------------------------------ Lean -> LaTeX */
  function leanTex(destino, codigo, T, ajuda) {
    const mostra = () => {
      const r = guardado.tex; if (!r) return;
      const avisos = [];
      if (r.erros_lean.length) avisos.push(`<span class="ferr-a">✖ o Lean acusa ${r.erros_lean.length} erro(s): o rascunho NÃO é de uma prova verificada</span>`);
      if (r.sorries) avisos.push('<span class="ferr-a">demonstração incompleta (sorry)</span>');
      if (r.nao_traduzidos.length) avisos.push(`<span class="ferr-a" title="${esc(r.nao_traduzidos.join('\n'))}">${r.nao_traduzidos.length} trecho(s) sem tradução (destacados no texto)</span>`);
      if (r.formulas_nao.length) avisos.push(`<span class="ferr-a" title="${esc(r.formulas_nao.join('\n'))}">${r.formulas_nao.length} expressão(ões) sem tradução</span>`);
      destino.innerHTML = `<div class="ferr-sum"><span class="ferr-i">${r.manifesto.length} declaração(ões) · ${r.segundos} s</span>${avisos.join('') || '<span class="ferr-i">tudo foi traduzido</span>'}</div>
        <div class="nota">É um <b>rascunho para revisar</b> (por você ou com uma IA): as fórmulas vêm do Lean; a redação é automática e o que <code>simp</code>, <code>omega</code> e outras automações fazem por dentro não aparece. Depois de editar aqui (ou colar a versão revisada), use <b>Conferir fórmulas</b>.</div>
        <textarea class="ferr-ta" id="wt-tex" rows="18" spellcheck="false"></textarea>
        <div class="row ferr-lin"><button type="button" class="btn sm primary" id="wt-conf">✓ Conferir fórmulas</button><button type="button" class="btn sm" id="wt-cp">Copiar</button><button type="button" class="btn sm" id="wt-sv">Salvar ao lado do documento (_lean.tex)</button></div><div id="wt-res"></div>`;
      const ta = destino.querySelector('#wt-tex'); ta.value = r.editado || r.tex; ta.oninput = () => { r.editado = ta.value; destino.querySelector('#wt-res').innerHTML = ''; };
      destino.querySelector('#wt-cp').onclick = () => ajuda.copia(ta.value);
      destino.querySelector('#wt-sv').onclick = () => ajuda.salvaAoLado('_lean.tex', ta.value);
      destino.querySelector('#wt-conf').onclick = async () => {
        const out = destino.querySelector('#wt-res'), c = await T.post('/api/wlean/lean-tex-conferir', { tex: ta.value, manifesto: r.manifesto });
        out.innerHTML = c.problemas.length
          ? `<div class="ferr-sum"><span class="ferr-a">✖ ${c.problemas.length} ponto(s) em que as fórmulas não batem com o rascunho do Lean</span></div>` + c.problemas.map(p => `<div class="wl-it"><b>${esc(p.nome)}</b> — ${p.onde === 'fórmula nova' ? 'fórmula nova ou alterada' : p.onde === 'marcas' ? 'faltam marcas' : 'sumiu ou mudou no ' + (p.onde === 'enunciado' ? 'enunciado' : 'texto da demonstração')}:<pre class="wg-f">${esc(p.falta.slice(0, 6).join('\n'))}</pre></div>`).join('')
          : '<div class="ferr-sum"><span class="ferr-i">✓ todas as fórmulas continuam iguais e nenhuma foi acrescentada</span></div><div class="nota">Isso confere as fórmulas, não o texto: uma frase pode ter mudado o sentido.</div>';
      };
    };
    return {
      mostra,
      async converte() {
        destino.innerHTML = '<div class="nota">O Lean está lendo as demonstrações… (cerca de 10 s no núcleo; com Mathlib pode passar de 1 minuto)</div>';
        const r = await T.post('/api/wlean/lean-tex', { codigo: codigo() });
        if (!r.ok) { destino.innerHTML = `<div class="ferr-vazio" style="white-space:pre-wrap">${esc(r.erro || 'Erro')}</div>`; return; }
        guardado.tex = r; mostra();
      }
    };
  }
  /* ------------------------------------------------------------ IA direto nos resultados do Dossiê */
  const itens = new Map();          // resultado -> andamento (continua mesmo que a lista seja redesenhada)
  const chaveDe = x => (x.rotulo || '') + '@' + x.linha + ' ' + x.enunciado.slice(0, 40);
  const local = url => /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?=[:/]|$)/i.test(url || '');
  function iaNosItens(raiz, lista, T, ajuda) {
    const slot = k => raiz.querySelector(`[data-slot="${k}"]`);
    const desenha = k => {
      const el = slot(k); if (!el || !el.isConnected) return;
      const x = lista[k], e = itens.get(chaveDe(x));
      if (!e) { el.innerHTML = ''; return; }
      const passos = (e.passos || []).map(p => `<div class="dim small">${esc(p.titulo)}</div>`).join('');
      if (e.fase === 'semconfig') { el.innerHTML = '<div class="ferr-aviso">A IA ainda não está configurada. <button type="button" class="btn sm" data-i="cfg">Configurar</button> <button type="button" class="btn sm" data-i="fecha">Fechar</button></div>'; return; }
      if (e.fase === 'confirma') {
        el.innerHTML = `<div class="ferr-aviso">Vai enviar ${e.plano === 'provar' ? 'o <b>enunciado e a demonstração</b>' : 'o <b>enunciado</b>'} deste resultado para <b>${esc(e.cfg.modelo)}</b> em <code>${esc(e.cfg.base_url)}</code>${local(e.cfg.base_url) ? ' (neste computador: nada sai dele)' : ' — <b>um serviço na internet</b>'}.${T.opc && T.opc.wlHibrido === false ? '' : ' <span class="dim">Se for só conta e o modo híbrido estiver ligado, o SymPy resolve e nada é enviado.</span>'}
          <div class="row ferr-lin"><button type="button" class="btn sm primary" data-i="envia">Enviar</button><button type="button" class="btn sm" data-i="fecha">Cancelar</button></div></div>`;
        return;
      }
      if (e.fase === 'rodando') { el.innerHTML = `<div class="nota">⏳ ${e.etapa === 'provar' ? 'Provando' : 'Formalizando'}: ${esc(e.atual || 'começando…')} <button type="button" class="btn sm" data-i="para">Cancelar</button></div>${passos}`; return; }
      const r = e.resultado || {};
      if (e.fase === 'erro') { el.innerHTML = `<div class="ferr-vazio">${esc(e.erro || 'Falhou.')}</div>${passos}<button type="button" class="btn sm" data-i="fecha">Fechar</button>`; return; }
      if (r.sympy) { el.innerHTML = `<div class="ferr-sum"><span class="ferr-i">∑ Só com SymPy: sem IA e sem Lean</span></div><div style="white-space:pre-wrap" class="small">${esc(r.texto)}</div><button type="button" class="btn sm" data-i="fecha">Fechar</button>`; return; }
      const titulo = r.verificado ? '✓ prova verificada pelo Lean' : e.etapa === 'formalizar' && e.estadoFim === 'ok' ? '✓ o enunciado compila (a prova ainda é sorry)' : 'não consegui ' + (e.etapa === 'provar' ? 'provar' : 'formalizar');
      el.innerHTML = `<div class="ferr-sum"><span class="${r.verificado || e.estadoFim === 'ok' ? 'ferr-i' : 'ferr-a'}">${titulo}</span></div>
        <div class="ferr-aviso">Confira se o enunciado em Lean diz o mesmo que o do texto: o Lean garante a prova do que está escrito em Lean, não essa correspondência.</div>
        <textarea class="ferr-ta" rows="8" readonly spellcheck="false">${esc(r.codigo || '')}</textarea>${passos}
        <div class="row ferr-lin">${!r.verificado && e.estadoFim === 'ok' ? '<button type="button" class="btn sm primary" data-i="prova">🧩 Provar este enunciado</button>' : ''}<button type="button" class="btn sm" data-i="ver">Levar para o verificador</button><button type="button" class="btn sm" data-i="cp">Copiar</button><button type="button" class="btn sm" data-i="sv">Salvar ao lado do documento</button><button type="button" class="btn sm" data-i="fecha">Fechar</button></div>`;
    };
    const redesenhaTodos = e => lista.forEach((x, k) => { if (itens.get(chaveDe(x)) === e) desenha(k); });
    async function inicia(e, x, etapa, codigo) {
      Object.assign(e, { fase: 'rodando', etapa, passos: [], atual: '', erro: '' }); redesenhaTodos(e);
      const corpo = { modo: etapa, codigo: codigo || '', texto: etapa === 'formalizar' ? x.enunciado : '', hibrido: !(T.opc && T.opc.wlHibrido === false), contexto: ajuda.docTexto().split('\\begin{document}')[0],
        instrucao: etapa === 'provar' && x.prova ? 'Siga, se possível, a demonstração do texto (em LaTeX):\n' + x.prova : '' };
      let r; try { r = await T.post('/api/wlean/ia-iniciar', corpo); } catch (err) { r = { ok: false, erro: err.message }; }
      if (!r.ok) { Object.assign(e, { fase: 'erro', erro: r.erro }); redesenhaTodos(e); return; }
      e.job = r.id;
      const olha = async () => {
        if (itens.get(chaveDe(x)) !== e || e.job !== r.id) return;
        const s = await T.post('/api/wlean/ia-status', { id: r.id }).catch(() => null);
        if (!s || !s.ok) { Object.assign(e, { fase: 'erro', erro: (s && s.erro) || 'Perdi o contato com o trabalho.' }); redesenhaTodos(e); return; }
        e.passos = s.passos; e.atual = s.atual;
        if (s.estado === 'rodando') { redesenhaTodos(e); setTimeout(olha, 1200); return; }
        e.job = null;
        if (s.estado === 'falhou') Object.assign(e, { fase: 'erro', erro: s.erro });
        else if (s.estado === 'cancelado') Object.assign(e, { fase: 'erro', erro: 'Cancelado.' });
        else {
          Object.assign(e, { resultado: s.resultado || {}, estadoFim: s.estado, fase: 'fim' });
          if (e.plano === 'provar' && etapa === 'formalizar' && s.estado === 'ok' && !e.resultado.sympy) { inicia(e, x, 'provar', e.resultado.codigo); return; }
        }
        redesenhaTodos(e);
      };
      olha();
    }
    raiz.onclickIa && raiz.removeEventListener('click', raiz.onclickIa);
    raiz.onclickIa = async ev => {
      const pede = ev.target.closest('[data-ia]');
      if (pede) {
        const k = +pede.dataset.k, x = lista[k], atual = itens.get(chaveDe(x));
        if (atual && atual.fase === 'rodando') return;
        const c = await T.post('/api/wlean/ia-config', {}), cfg = c.config, p = (c.presets || []).find(q => q.id === cfg.preset) || {};
        const pronto = !!(cfg.modelo && cfg.base_url && (cfg.tem_chave || p.chave === false));
        itens.set(chaveDe(x), { fase: pronto ? 'confirma' : 'semconfig', plano: pede.dataset.ia, cfg }); desenha(k); return;
      }
      const b = ev.target.closest('[data-i]'), el = ev.target.closest('[data-slot]'); if (!b || !el) return;
      const k = +el.dataset.slot, x = lista[k], e = itens.get(chaveDe(x)), a = b.dataset.i; if (!e) return;
      if (a === 'envia') inicia(e, x, 'formalizar');
      else if (a === 'prova') { e.plano = 'provar'; inicia(e, x, 'provar', e.resultado.codigo); }
      else if (a === 'para') { if (e.job) T.post('/api/wlean/ia-cancelar', { id: e.job }); e.atual = 'cancelando…'; e.plano = 'formalizar'; desenha(k); }
      else if (a === 'fecha') { itens.delete(chaveDe(x)); desenha(k); }
      else if (a === 'cfg') ajuda.configurar();
      else if (a === 'ver') ajuda.verificador(e.resultado.codigo);
      else if (a === 'cp') ajuda.copia(e.resultado.codigo);
      else if (a === 'sv') ajuda.salvaAoLado('_' + (x.rotulo || 'resultado').replace(/[^A-Za-z0-9_-]+/g, '_') + (e.resultado.verificado ? '_prova.lean' : '_enunciado.lean'), e.resultado.codigo);
    };
    raiz.addEventListener('click', raiz.onclickIa);
    lista.forEach((x, k) => desenha(k));
  }

  window.WLeanExtras = { ligacoes, leanTex, iaNosItens };
})();
