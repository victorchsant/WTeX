/* WTeX — aba Ferramentas > IA: uma IA (API na nuvem ou modelo local) age no texto A PEDIDO.
   O servidor (ia_texto.py) monta o pedido, chama o modelo e confere a resposta; aqui a pessoa vê a diferença e decide.
   Nada é enviado sem clicar, e nada muda no documento sem clicar em Aplicar (Ctrl+Z desfaz).
   Tudo o que vem do modelo é tratado como texto não confiável: sempre escapado antes de ir para a tela. */
(function () {
  'use strict';
  const T = window.WTeX; if (!T) return;
  const esc = T.esc;
  const ACOES = [['revisar', '✎ Revisar', 'Ortografia, gramática e pontuação, mudando o mínimo'], ['melhorar', 'Melhorar a escrita', 'Clareza e fluência, sem mudar a matemática'], ['traduzir', 'Traduzir', 'Traduz mantendo fórmulas, rótulos e citações'],
    ['latex', 'Corrigir LaTeX', 'Conserta o que impede compilar'], ['continuar', 'Continuar / escrever', 'Escreve texto novo para inserir'], ['explicar', 'Explicar', 'Só responde; não mexe no texto'],
    ['demonstracao', 'Conferir demonstração', 'Procura lacunas e erros; só responde'], ['pedido', 'Pedido livre', 'Você diz o que fazer']];
  const RIGOR = { revisar: true, melhorar: true, traduzir: true };
  const ONDE = { selecao: 'Seleção', paragrafo: 'Parágrafo do cursor', documento: 'Documento inteiro', nada: 'Nada (só o pedido)' };
  const DICAS = { anthropic: 'Chave em console.anthropic.com (API paga por uso).', gemini: 'Chave em aistudio.google.com/apikey. Há uma cota gratuita; confira os termos sobre o uso dos textos enviados.', openai: 'Chave em platform.openai.com (API paga por uso).',
    deepseek: 'Chave em platform.deepseek.com. Depois use “Listar modelos”.', openrouter: 'Chave em openrouter.ai; um só acesso para vários modelos.', ollama: 'Instale o Ollama, baixe um modelo (ex.: ollama pull qwen3:4b) e deixe-o aberto. Com 8 GB de RAM, só modelos pequenos (3–4B), e eles erram bem mais.',
    lmstudio: 'No LM Studio, baixe um modelo e ligue o servidor local (aba Developer). Com 8 GB de RAM, só modelos pequenos.', llamacpp: 'Ligue o llama-server (ou vLLM) com a API compatível com OpenAI.', personalizado: 'Qualquer serviço compatível com a API da OpenAI (/chat/completions).' };
  /* o que está na aba sobrevive a trocar de aba ou fechar a janela */
  const est = { acao: (T.opc && T.opc.iaAcao) || 'revisar', onde: 'selecao', pedido: '', hibrido: !(T.opc && T.opc.iaHibrido === false), idioma: (T.opc && T.opc.iaIdioma) || 'en', erro: '', fonte: null, job: null, andamento: null, resultado: null, enviado: null, cfg: null, presets: [], aberto: false };
  let caixa = null, ajuda = {}, timer = 0;
  const el = id => caixa && caixa.querySelector('#' + id);
  const salvaOpc = () => { if (T.opc) { T.opc.iaAcao = est.acao; T.opc.iaIdioma = est.idioma; T.opc.iaHibrido = est.hibrido; T.salvaOpc && T.salvaOpc(); } };
  const doc = () => T.textoCompleto().replace(/\r\n/g, '\n');
  const post = (acao, corpo) => T.post('/api/ia/' + acao, corpo || {}).catch(e => ({ ok: false, erro: e.message }));

  /* ---------------------------------------------------------------- o texto escolhido */
  /** onde está `trecho` no documento: na posição lembrada, ou na única ocorrência; -1 se não der para saber */
  function acha(d, trecho, ini) {
    if (ini != null && d.substr(ini, trecho.length) === trecho) return ini;
    const i = d.indexOf(trecho); return i >= 0 && d.indexOf(trecho, i + 1) < 0 ? i : -1;
  }
  /** seleção do Visual: casa com o código ignorando diferenças de espaços e quebras de linha */
  function casaFrouxo(d, trecho) {
    const partes = trecho.trim().split(/\s+/).map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')); if (!partes[0] || partes.length > 600) return null;
    const re = new RegExp(partes.join('\\s+'), 'g'), a = re.exec(d); if (!a || re.exec(d)) return null;
    return { ini: a.index, texto: a[0] };
  }
  /** -> { onde, texto, ini (null = não localizado no código), aviso } ou null */
  function pegaFonte(onde) {
    if (onde === 'nada') return { onde, texto: '', ini: null };
    const d = doc();
    if (onde === 'documento') return d.trim() ? { onde, texto: d, ini: 0 } : null;
    if (onde === 'paragrafo') {
      const ta = document.getElementById('cod'); if (!ta || !T.Dock.visivel('tex')) return null;
      const p = ta.selectionStart; let a = d.lastIndexOf('\n\n', Math.max(0, p - 1)), b = d.indexOf('\n\n', p); a = a < 0 ? 0 : a + 2; b = b < 0 ? d.length : b;
      const ib = d.indexOf('\\begin{document}'); if (ib >= 0 && a <= ib && ib < b) a = ib + 16; const ie = d.indexOf('\\end{document}'); if (ie >= 0 && a <= ie && ie < b) b = ie;
      while (a < b && /\s/.test(d[a])) a++; while (b > a && /\s/.test(d[b - 1])) b--;
      return b > a ? { onde, texto: d.slice(a, b), ini: a } : null;
    }
    const s = ajuda.selecao && ajuda.selecao(); if (!s || !s.texto.trim()) return null;
    const t = s.texto.replace(/\r\n/g, '\n');
    const i = acha(d, t, s.origem === 'tex' ? s.ini : null);
    if (i >= 0) return { onde, texto: t, ini: i };
    const f = casaFrouxo(d, t);
    return f ? { onde, texto: f.texto, ini: f.ini } : { onde, texto: t, ini: null, aviso: 'Não achei este trecho, sem ambiguidade, no código: dá para enviar e copiar a resposta, mas não aplicar direto. Selecione na guia TeX para aplicar.' };
  }
  function mostraFonte() {
    const cx = el('ia-fonte'); if (!cx) return;
    if (est.onde === 'nada') { cx.innerHTML = '<span class="muted">Nenhum texto do documento será enviado.</span>'; return; }
    const f = est.fonte;
    if (!f) { cx.innerHTML = `<span class="muted">${est.onde === 'selecao' ? 'Selecione um trecho no TeX ou no Visual.' : est.onde === 'paragrafo' ? 'Abra a guia TeX e ponha o cursor no parágrafo.' : 'O documento está vazio.'}</span>`; return; }
    const linha = f.ini != null ? doc().slice(0, f.ini).split('\n').length : 0;
    cx.innerHTML = `<div class="small muted">${f.texto.length.toLocaleString('pt-BR')} caracteres${linha && f.onde !== 'documento' ? ' · a partir da linha ' + linha : ''}</div><pre class="ia-trecho">${esc(f.texto.slice(0, 1500))}${f.texto.length > 1500 ? '\n…' : ''}</pre>${f.aviso ? `<div class="ferr-a small">${esc(f.aviso)}</div>` : ''}`;
  }
  function atualizaFonte() { est.fonte = pegaFonte(est.onde); mostraFonte(); }

  /* ---------------------------------------------------------------- diferença palavra a palavra */
  function diff(a, b) {
    const parte = t => t.match(/\s+|\\[A-Za-z]+|[\p{L}\p{N}]+|[^]/gu) || [];
    const x = parte(a), y = parte(b);
    let i = 0; while (i < x.length && i < y.length && x[i] === y[i]) i++;
    let f = 0; while (f < x.length - i && f < y.length - i && x[x.length - 1 - f] === y[y.length - 1 - f]) f++;
    const m = x.slice(i, x.length - f), n = y.slice(i, y.length - f), ops = [['=', x.slice(0, i).join('')]];
    if (m.length * n.length > 4e6) ops.push(['-', m.join('')], ['+', n.join('')]);          // mudou quase tudo num texto grande
    else {
      const W = n.length + 1, L = new Uint16Array((m.length + 1) * W);
      for (let p = m.length - 1; p >= 0; p--) for (let q = n.length - 1; q >= 0; q--) L[p * W + q] = m[p] === n[q] ? L[(p + 1) * W + q + 1] + 1 : Math.max(L[(p + 1) * W + q], L[p * W + q + 1]);
      let p = 0, q = 0, menos = '', mais = '';
      const solta = () => { if (menos) ops.push(['-', menos]); if (mais) ops.push(['+', mais]); menos = mais = ''; };
      while (p < m.length || q < n.length) {
        if (p < m.length && q < n.length && m[p] === n[q]) {
          if (/^\s+$/.test(m[p]) && (menos || mais)) { menos += m[p]; mais += n[q]; } else { solta(); ops.push(['=', m[p]]); }          // espaço entre duas palavras trocadas não parte a marca
          p++; q++;
        } else if (q >= n.length || (p < m.length && L[(p + 1) * W + q] >= L[p * W + q + 1])) menos += m[p++];
        else mais += n[q++];
      }
      solta();
    }
    ops.push(['=', x.slice(x.length - f).join('')]);
    return ops;
  }
  function diffHTML(a, b) {
    return diff(a, b).map(([k, t]) => {
      if (k === '=') { if (t.length > 500) t = t.slice(0, 200) + '\n  […]\n' + t.slice(-200); return esc(t); }
      return k === '-' ? `<del>${esc(t)}</del>` : `<ins>${esc(t)}</ins>`;
    }).join('');
  }
  /** resposta em texto: tudo escapado; só as fórmulas passam pelo KaTeX (trust: false) */
  function respostaHTML(t) {
    const pedacos = t.split(/(```[\s\S]*?```|\$\$[\s\S]+?\$\$|\\\[[\s\S]+?\\\]|\\\([\s\S]+?\\\)|\$(?:\\.|[^$\\\n])+\$)/);
    return pedacos.map((p, i) => {
      if (i % 2 === 0) return esc(p).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/`([^`\n]+)`/g, '<code>$1</code>');
      if (p.startsWith('```')) return `<pre class="ia-trecho">${esc(p.replace(/^```[a-zA-Z]*\n?|```$/g, ''))}</pre>`;
      const disp = p.startsWith('$$') || p.startsWith('\\['), n = p.startsWith('$') && !disp ? 1 : 2;
      try { return T.R.mathHTML(p.slice(n, -n), disp, T.S.ctx); } catch (e) { return esc(p); }
    }).join('');
  }
  const SINAL = { perigo: ['⛔', 'ferr-e'], erro: ['✖', 'ferr-e'], aviso: ['⚠', 'ferr-a'] };
  const checagemHTML = l => (l || []).map(i => `<div class="ia-chk ${(SINAL[i.nivel] || SINAL.aviso)[1]}">${(SINAL[i.nivel] || SINAL.aviso)[0]} ${esc(i.msg)}</div>`).join('');

  /* ---------------------------------------------------------------- aplicar */
  /** confere de novo o texto que vai mesmo entrar (você pode ter editado) e pede um 2º clique se houver problema */
  async function liberado(botao, antes, depois, insercao) {
    const r = await post('conferir', { antes, depois, rigor: !!RIGOR[est.enviado.acao], insercao: !!insercao });
    if (!r.ok) { T.aviso(r.erro || 'Não consegui conferir.', 3500); return false; }
    const perigo = r.itens.filter(i => i.nivel === 'perigo'), erros = r.itens.filter(i => i.nivel === 'erro');
    el('ia-chk2').innerHTML = checagemHTML(r.itens);
    if (perigo.length) { T.aviso('Não aplico: a proposta acrescenta comandos perigosos. Se for isso mesmo que você quer, copie e cole à mão.', 5000); return false; }
    if (erros.length && botao.dataset.certeza !== depois) { botao.dataset.certeza = depois; T.aviso('O conferidor apontou problemas (veja a lista). Clique de novo para aplicar assim mesmo.', 4500); return false; }
    return true;
  }
  const outroDoc = () => est.enviado.caminho !== T.S.caminho || est.enviado.guia !== T.docs[T.atual];
  const MUDOU = 'O trecho mudou no documento desde o envio (ou não dá para localizá-lo): nada foi alterado. Use “Copiar”.';
  function grava(novo, msg) {
    const mudou = T.aplicaTexto(novo);
    T.aviso(mudou ? msg + ' (Ctrl+Z desfaz).' : 'Não há diferença para aplicar.', 3000);
    if (mudou) { est.resultado = null; est.fonte = null; mostraResultado(); setTimeout(atualizaFonte, 50); }
  }
  async function aplicaTrecho(botao, texto, abaixo) {
    const f = est.enviado.fonte; T.fechaPendencias();
    if (outroDoc()) { T.aviso('Esta resposta é de outro documento: volte à guia dele para aplicar.', 4000); return; }
    if (f.ini == null || acha(doc(), f.texto, f.ini) < 0) { T.aviso(MUDOU, 4500); return; }
    if (!(await liberado(botao, abaixo ? '' : f.texto, texto, abaixo))) return;
    T.fechaPendencias(); const d = doc(), i = acha(d, f.texto, f.ini); if (i < 0) { T.aviso(MUDOU, 4500); return; }
    if (!abaixo) return grava(d.slice(0, i) + texto + d.slice(i + f.texto.length), 'Trecho substituído');
    let p = f.onde === 'documento' ? d.indexOf('\\end{document}') : i + f.texto.length; if (p < 0) p = d.length;
    grava(d.slice(0, p).replace(/\s+$/, '') + '\n\n' + texto.trim() + '\n\n' + d.slice(p).replace(/^\n+/, ''), 'Texto inserido');
  }
  function juntaTrocas(d, lista) {
    const pos = lista.map(t => ({ t, i: acha(d, t.antes, null) }));
    if (pos.some(p => p.i < 0)) return null;
    pos.sort((a, b) => b.i - a.i).forEach(p => { d = d.slice(0, p.i) + p.t.depois + d.slice(p.i + p.t.antes.length); });
    return d;
  }
  async function aplicaTrocas(botao) {
    const sel = [...caixa.querySelectorAll('.ia-troca input:checked')].map(c => est.resultado.trocas[+c.dataset.k]);
    if (!sel.length) { T.aviso('Marque ao menos uma troca.', 2000); return; }
    if (outroDoc()) { T.aviso('Esta resposta é de outro documento: volte à guia dele para aplicar.', 4000); return; }
    T.fechaPendencias(); const antes = doc(), depois = juntaTrocas(antes, sel); if (depois == null) { T.aviso(MUDOU, 4500); return; }
    if (!(await liberado(botao, antes, depois))) return;
    T.fechaPendencias(); const agora = juntaTrocas(doc(), sel); if (agora == null) { T.aviso(MUDOU, 4500); return; }
    grava(agora, sel.length + ' troca(s) aplicada(s)');
  }

  /* ---------------------------------------------------------------- resultado */
  function mostraResultado() {
    const cx = el('ia-res'); if (!cx) return;
    const a = est.andamento, r = est.resultado;
    el('ia-vai').disabled = !!est.job; el('ia-para').hidden = !est.job;
    let h = '';
    if (a) h += `<div class="ia-passos">${a.passos.map(p => `<div class="small muted">${p.t}s · ${esc(p.titulo)}</div>`).join('')}${est.job ? `<div class="small">⏳ ${esc(a.atual)} (${a.segundos}s)</div>` : ''}${a.estado === 'falhou' ? `<div class="ferr-e">${esc(a.erro)}</div>` : ''}${a.estado === 'cancelado' ? '<div class="muted small">Cancelado: a resposta que chegar é descartada.</div>' : ''}</div>`;
    if (r) {
      const f = est.enviado.fonte, podeAplicar = f.ini != null && !r.truncado;
      if (r.motor === 'sympy') h += '<div class="ia-chk ferr-ok">∑ Resolvido só pelo SymPy: a IA não foi chamada e nada foi enviado. <button class="btn sm" data-ia="forca">Enviar à IA mesmo assim</button></div>';
      if (r.sympy) h += `<details class="ia-sym"><summary class="small">∑ O que o SymPy conferiu antes de chamar a IA</summary><div class="ia-resposta">${respostaHTML(r.sympy)}</div></details>`;
      h += checagemHTML(r.checagem);
      if (!(r.checagem || []).length && r.tipo !== 'resposta') h += '<div class="ia-chk ferr-ok">✓ O conferidor não achou problemas de estrutura. Isso não garante o conteúdo: leia a proposta.</div>';
      if (r.nota) h += `<div class="nota"><b>Nota da IA:</b> ${esc(r.nota)}</div>`;
      if (r.tipo === 'resposta') h += `<div class="ia-resposta">${respostaHTML(r.texto)}</div><div class="cl-bt"><button class="btn sm" data-ia="copia">Copiar resposta</button><button class="btn sm" data-ia="descarta">Descartar</button></div>`;
      else if (r.tipo === 'substituir') h += (r.texto === f.texto ? '<div class="ferr-ok">A IA não propôs nenhuma mudança.</div>' : `<div class="mt small muted">DIFERENÇA</div><pre class="ia-diff">${diffHTML(f.texto, r.texto)}</pre>`)
        + `<details><summary class="small">Texto proposto (pode editar antes de aplicar)</summary><textarea id="ia-novo" class="campo tr-txt" rows="8" spellcheck="false"></textarea></details><div id="ia-chk2"></div>
          <div class="cl-bt"><button class="btn primary" data-ia="aplica" ${podeAplicar ? '' : 'disabled'}>✓ Aplicar no documento</button><button class="btn sm" data-ia="abaixo" ${podeAplicar ? '' : 'disabled'}>Inserir abaixo do original</button><button class="btn sm" data-ia="copia">Copiar</button><button class="btn sm" data-ia="descarta">Descartar</button></div>`;
      else if (r.tipo === 'inserir') h += `<textarea id="ia-novo" class="campo tr-txt" rows="9" spellcheck="false"></textarea><div id="ia-chk2"></div>
          <div class="cl-bt">${f.ini != null ? `<button class="btn primary" data-ia="abaixo" ${r.truncado ? 'disabled' : ''}>↓ Inserir depois do ${f.onde === 'documento' ? 'texto (antes do \\end{document})' : 'trecho'}</button>` : `<button class="btn primary" data-ia="cursor" ${r.truncado ? 'disabled' : ''}>Inserir no cursor</button>`}<button class="btn sm" data-ia="copia">Copiar</button><button class="btn sm" data-ia="descarta">Descartar</button></div>`;
      else if (r.tipo === 'trocas') {
        h += r.trocas.length ? r.trocas.map((t, k) => { const ruim = !t.ok || t.checagem.some(i => i.nivel === 'erro' || i.nivel === 'perigo'); return `<div class="ia-troca${t.ok ? '' : ' nao'}"><label class="ck"><input type="checkbox" data-k="${k}" ${ruim ? '' : 'checked'} ${t.ok && !r.truncado ? '' : 'disabled'}> Troca ${k + 1}${t.linha ? ' · linha ' + t.linha : ''}</label>${t.ok ? '' : `<span class="ferr-e small"> ${esc(t.motivo)}</span>`}<pre class="ia-diff">${diffHTML(t.antes, t.depois)}</pre>${checagemHTML(t.checagem)}</div>`; }).join('') : '<div class="ferr-ok">A IA não propôs nenhuma troca.</div>';
        h += `<div id="ia-chk2"></div><div class="cl-bt">${r.trocas.some(t => t.ok) && !r.truncado ? '<button class="btn primary" data-ia="trocas">✓ Aplicar as marcadas</button>' : ''}<button class="btn sm" data-ia="descarta">Descartar</button></div>`;
      }
    }
    cx.innerHTML = h;
    const ta = el('ia-novo'); if (ta) { ta.value = est.editado != null ? est.editado : r.texto; ta.oninput = () => { est.editado = ta.value; }; }
  }
  function cliqueResultado(ev) {
    const b = ev.target.closest('[data-ia]'); if (!b) return;
    const novo = el('ia-novo') ? el('ia-novo').value : est.resultado.texto;          // o que está na caixa (você pode ter editado)
    if (b.dataset.ia === 'copia') ajuda.copia(novo);
    else if (b.dataset.ia === 'forca') envia(el('ia-vai'), true);
    else if (b.dataset.ia === 'descarta') { est.resultado = null; est.andamento = null; mostraResultado(); }
    else if (b.dataset.ia === 'aplica') aplicaTrecho(b, novo, false);
    else if (b.dataset.ia === 'abaixo') aplicaTrecho(b, novo, true);
    else if (b.dataset.ia === 'cursor') liberado(b, '', novo, true).then(ok => { if (ok) ajuda.inserir(novo, {}); });
    else if (b.dataset.ia === 'trocas') aplicaTrocas(b);
  }

  /* ---------------------------------------------------------------- enviar */
  const corpo = f => ({ acao: est.acao, escopo: f.onde === 'documento' ? 'documento' : f.onde === 'nada' ? 'nada' : 'trecho', texto: f.texto, pedido: est.pedido, idioma: est.idioma, erro: est.acao === 'latex' ? est.erro : '', hibrido: est.acao === 'demonstracao' && est.hibrido, contexto: est.acao === 'demonstracao' && est.hibrido ? doc().split('\\begin{document}')[0] : '' });
  function fonteAtual() {          // ao enviar (ou ver o envio): aplica o que está sendo digitado e relê o texto
    if (est.onde === 'nada') return { onde: 'nada', texto: '', ini: null };
    T.fechaPendencias(); atualizaFonte();
    return est.fonte;
  }
  async function envia(botao, semHibrido) {
    if (est.job || est.preparando) return;
    const monta = f => Object.assign(corpo(f), semHibrido ? { hibrido: false } : {});
    const f = fonteAtual(); if (!f) { T.aviso('Escolha o texto primeiro (veja “O que a IA vai ler”).', 2500); return; }
    est.preparando = true; botao.disabled = true;
    if (monta(f).hibrido) el('ia-aviso').innerHTML = '<div class="muted small">∑ Conferindo as contas com o SymPy…</div>';
    let p; try { p = await post('previa', monta(f)); } finally { est.preparando = false; botao.disabled = false; el('ia-aviso').innerHTML = ''; }
    if (!p.ok) { T.aviso(p.erro, 4000); return; }
    const marca = p.servidor + '|' + f.texto.length + '|' + est.acao;
    if (f.onde === 'documento' && !p.local && !p.nada_enviado && botao.dataset.confirmado !== marca) {          // documento inteiro para a nuvem: pede um 2º clique
      botao.dataset.confirmado = marca; el('ia-aviso').innerHTML = `<div class="ferr-a">O <b>documento inteiro</b> (${f.texto.length.toLocaleString('pt-BR')} caracteres) será enviado para <b>${esc(p.servidor)}</b>. Clique em Enviar de novo para confirmar.</div>`; return;
    }
    botao.dataset.confirmado = ''; el('ia-aviso').innerHTML = '';
    const r = await post('iniciar', monta(f)); if (!r.ok) { T.aviso(r.erro, 4000); return; }
    est.job = r.id; est.resultado = null; est.editado = null; est.enviado = { acao: est.acao, fonte: Object.assign({}, f), caminho: T.S.caminho, guia: T.docs[T.atual] };
    est.andamento = { passos: [], atual: 'enviando…', segundos: 0, estado: 'rodando' }; mostraResultado(); acompanha();
  }
  async function acompanha() {
    clearTimeout(timer); const id = est.job; if (!id) return;
    const r = await post('status', { id }); if (est.job !== id) return;
    if (!r.ok) { est.job = null; est.andamento = { passos: [], estado: 'falhou', erro: r.erro, segundos: 0 }; mostraResultado(); return; }
    est.andamento = r;
    if (r.estado !== 'rodando') { est.job = null; est.resultado = r.estado === 'ok' ? r.resultado : null; mostraResultado(); if (!caixa || !caixa.isConnected) T.aviso('A IA terminou (Ferramentas › IA).', 3500); return; }
    mostraResultado(); timer = setTimeout(acompanha, 900);
  }
  async function cancela() {
    const id = est.job; if (!id) return; est.job = null; clearTimeout(timer);
    await post('cancelar', { id }); est.andamento = Object.assign({}, est.andamento, { estado: 'cancelado' }); mostraResultado();
  }

  /* ---------------------------------------------------------------- motor (configuração) */
  function resumoMotor() {
    const cx = el('ia-motor'); if (!cx) return; const c = est.cfg;
    if (!c) { cx.innerHTML = '<span class="muted">lendo a configuração…</span>'; return; }
    const p = est.presets.find(x => x.id === c.preset) || {}, pronto = !!(c.modelo && c.base_url && (c.tem_chave || !p.chave));
    cx.innerHTML = `<span class="${pronto ? 'ferr-ok' : 'ferr-a'}">${pronto ? '●' : '○'}</span> <b>${esc(p.nome || c.preset)}</b> · ${esc(c.modelo || 'sem modelo')} · ${c.local_de_fato ? 'neste computador ou rede local (o texto não vai para a internet)' : 'na nuvem: o texto escolhido é enviado para <b>' + esc(c.servidor) + '</b>'}${pronto ? '' : ' · <span class="ferr-a">falta ' + (!c.modelo ? 'escolher o modelo' : !c.base_url ? 'o endereço' : 'a chave da API') + '</span>'}`;
  }
  function formConfig() {
    const cx = el('ia-cfg'); if (!cx || !est.cfg) return; const c = est.cfg;
    cx.innerHTML = `<div class="row ferr-lin"><label>Serviço <select id="ia2-pre" class="campo">${est.presets.map(p => `<option value="${p.id}" ${p.id === c.preset ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label></div>
      <div class="small muted" id="ia2-dica">${esc(DICAS[c.preset] || '')}</div>
      <div class="row ferr-lin"><label>Endereço <input id="ia2-url" class="campo" size="46" value="${esc(c.base_url || '')}" placeholder="https://…/v1"></label></div>
      <div class="row ferr-lin"><label>Modelo <input id="ia2-mod" class="campo" size="30" list="ia2-mods" value="${esc(c.modelo || '')}" autocomplete="off"></label><datalist id="ia2-mods"></datalist><button class="btn sm" id="ia2-lm">Listar modelos</button></div>
      <div class="row ferr-lin"><label>Chave da API <input id="ia2-chave" class="campo" type="password" size="30" autocomplete="off" value="" placeholder="${c.tem_chave ? 'salva: ' + esc(c.chave_mascarada) + ' (deixe em branco)' : 'cole a chave aqui'}"></label>${c.tem_chave && /arquivo/.test(c.origem_chave || '') ? '<button class="btn sm" id="ia2-ac">Apagar chave</button>' : ''}</div>
      <div class="nota">A chave fica em <code>dados/ia/ia.json</code>, em texto simples, só neste computador, e vale apenas para o endereço em que foi digitada. Também valem as variáveis de ambiente (ANTHROPIC_API_KEY, GEMINI_API_KEY, OPENAI_API_KEY, DEEPSEEK_API_KEY, OPENROUTER_API_KEY). Modelo local não precisa de chave.</div>
      <div class="row ferr-lin"><label title="Em branco = padrão do modelo">Temperatura <input id="ia2-temp" class="campo" type="number" step="0.1" min="0" max="1.5" style="width:5em" value="${esc(String(c.temperatura == null ? '' : c.temperatura))}" placeholder="padrão"></label><label>Máx. tokens <input id="ia2-tok" class="campo" type="number" step="500" min="500" max="64000" style="width:7em" value="${c.max_tokens}"></label><label title="Quando o conferidor acha problema, a resposta volta ao modelo">Tentativas <input id="ia2-it" class="campo" type="number" min="1" max="4" style="width:4em" value="${c.max_iter}"></label><label>Espera (s) <input id="ia2-tempo" class="campo" type="number" min="20" max="1800" style="width:6em" value="${c.tempo_chamada}"></label></div>
      <label class="small">Preferências que vão em todo pedido (opcional)<textarea id="ia2-fix" class="campo tr-txt" rows="2" placeholder="Ex.: uso português europeu; prefira “aplicação” a “função”.">${esc(c.instrucoes_fixas || '')}</textarea></label>
      <div class="cl-bt"><button class="btn sm primary" id="ia2-sv">Salvar</button><button class="btn sm" id="ia2-ts" title="Manda um pedido mínimo, sem texto do documento">Testar conexão</button><span id="ia2-tst" class="small"></span></div>`;
    const pega = () => { const p = est.presets.find(x => x.id === el('ia2-pre').value) || {}; return { preset: el('ia2-pre').value, tipo: p.tipo || 'openai', base_url: el('ia2-url').value.trim(), modelo: el('ia2-mod').value.trim(), chave: el('ia2-chave').value, temperatura: el('ia2-temp').value, max_tokens: +el('ia2-tok').value, max_iter: +el('ia2-it').value, tempo_chamada: +el('ia2-tempo').value, instrucoes_fixas: el('ia2-fix').value }; };
    const diz = (t, cl) => { if (el('ia2-tst')) el('ia2-tst').innerHTML = `<span class="${cl || ''}">${esc(t)}</span>`; };
    el('ia2-pre').onchange = () => { const p = est.presets.find(x => x.id === el('ia2-pre').value); el('ia2-url').value = p.base_url; el('ia2-mod').value = p.modelo; el('ia2-chave').value = ''; el('ia2-chave').placeholder = p.chave ? 'cole a chave (em branco se já salvou uma para este endereço)' : 'não precisa'; el('ia2-dica').textContent = DICAS[p.id] || ''; el('ia2-mods').innerHTML = ''; const ac = el('ia2-ac'); if (ac) ac.remove(); diz('Clique em Salvar para usar este serviço.'); };
    el('ia2-sv').onclick = async () => { const r = await post('config', { salvar: pega() }); if (!r.ok) { diz(r.erro, 'ferr-e'); return; } est.cfg = r.config; formConfig(); resumoMotor(); if (T.iaBarra) T.iaBarra.recarrega(); T.aviso('Configuração da IA salva.', 2200); };
    el('ia2-ts').onclick = async () => { diz('testando…'); const r = await post('testar', { config: pega() }); if (r.ok) diz(`✓ conectou (${r.segundos}s). Falta salvar, se mudou algo.`, 'ferr-ok'); else diz(r.erro, 'ferr-e'); };
    el('ia2-lm').onclick = async () => { diz('buscando a lista…'); const r = await post('modelos', { config: pega() }); if (!r.ok) { diz(r.erro, 'ferr-e'); return; } el('ia2-mods').innerHTML = r.modelos.map(m => `<option value="${esc(m)}">`).join(''); diz(r.modelos.length + ' modelo(s): apague o campo Modelo e clique nele para escolher.'); };
    const ac = el('ia2-ac'); if (ac) ac.onclick = async () => { const r = await post('config', { salvar: { apagar_chave: true } }); if (r.ok) { est.cfg = r.config; formConfig(); resumoMotor(); if (T.iaBarra) T.iaBarra.recarrega(); } };
  }

  /* ---------------------------------------------------------------- a aba */
  function ajustaAcao() {
    caixa.querySelectorAll('[data-acao]').forEach(b => b.classList.toggle('primary', b.dataset.acao === est.acao));
    el('ia-lg').hidden = est.acao !== 'traduzir'; el('ia-lx').hidden = est.acao !== 'latex'; el('ia-lh').hidden = est.acao !== 'demonstracao';
    el('ia-ped').placeholder = est.acao === 'pedido' ? 'O que a IA deve fazer? Ex.: “transforme esta lista em um parágrafo”, “troque a notação u_n por x_n” (Ctrl+Enter envia)' : 'Instruções extras (opcional)';
  }
  function aba(c, aj) {
    ajuda = aj || ajuda; caixa = c;
    c.innerHTML = `<div class="nota">Uma IA age no seu texto <b>quando você pede</b>: por API (Claude, Gemini, OpenAI, DeepSeek…) ou com um modelo local. Um conferidor do WTeX verifica fórmulas, rótulos, citações e ambientes. <b>Nada muda sem você clicar em Aplicar.</b> A IA pode errar, principalmente em matemática.</div>
      <div class="ia-barra"><span id="ia-motor" class="small"></span><button class="btn sm" id="ia-abre-cfg">⚙ Configurar</button></div>
      <div id="ia-cfg" class="ferr-bloco ia-cfg" ${est.aberto ? '' : 'hidden'}></div>
      <label class="ck small" title="Barra embaixo da tela, para usar a IA também na Biblioteca, no Gráfico e na Animação. Só aparece com a IA configurada."><input type="checkbox" id="ia-barra-ck"> Mostrar a barra de IA embaixo, em todas as áreas</label>
      <div class="ia-acoes">${ACOES.map(([k, n, d]) => `<button type="button" class="btn sm" data-acao="${k}" title="${esc(d)}">${n}</button>`).join('')}</div>
      <div class="row ferr-lin" id="ia-lg"><label>Para <select id="ia-idi" class="campo"><option value="en">inglês</option><option value="pt">português</option><option value="fr">francês</option><option value="es">espanhol</option><option value="de">alemão</option><option value="it">italiano</option></select></label></div>
      <div id="ia-lx"><div class="row ferr-lin"><button class="btn sm" id="ia-pega-erro">Pegar os erros da última compilação</button></div><textarea id="ia-erro" class="campo tr-txt" rows="2" placeholder="Mensagem de erro do compilador (opcional)"></textarea></div>
      <div id="ia-lh" class="row ferr-lin"><label class="ck" title="Só vale sem instrução extra. Conta pura = todas as relações provadas simbolicamente pelo SymPy e, fora das fórmulas, só palavras de ligação. Desigualdades, integrais e argumentos em palavras vão para a IA."><input type="checkbox" id="ia-hib"> ∑ Híbrido: se for só conta, resolve com o SymPy, sem IA</label></div>
      <textarea id="ia-ped" class="campo tr-txt" rows="3"></textarea>
      <div class="row ferr-lin"><span class="small muted">O que a IA vai ler:</span>${Object.entries(ONDE).map(([k, n]) => `<label class="ck"><input type="radio" class="ia-onde-${k}" name="ia-onde" value="${k}" ${k === est.onde ? 'checked' : ''}> ${n}</label>`).join('')}<button class="btn sm" id="ia-atualiza" title="Pega de novo a seleção ou o parágrafo">↻</button></div>
      <div id="ia-fonte"></div>
      <div class="cl-bt"><button class="btn primary" id="ia-vai">▶ Enviar à IA</button><button class="btn sm" id="ia-ver" title="Mostra exatamente o texto que sairia, sem enviar">Ver o que será enviado</button><button class="btn sm" id="ia-para" hidden>■ Cancelar</button></div>
      <div id="ia-aviso"></div><div id="ia-previa"></div><div id="ia-res"></div>`;
    el('ia-barra-ck').checked = !T.iaBarra || T.iaBarra.ligada(); el('ia-barra-ck').onchange = ev => { if (T.iaBarra) T.iaBarra.liga(ev.target.checked); };
    el('ia-hib').checked = est.hibrido; el('ia-hib').onchange = ev => { est.hibrido = ev.target.checked; salvaOpc(); el('ia-previa').innerHTML = ''; };
    el('ia-idi').value = est.idioma; el('ia-ped').value = est.pedido; el('ia-erro').value = est.erro;
    const limpaPrevia = () => { el('ia-previa').innerHTML = ''; el('ia-aviso').innerHTML = ''; };
    c.querySelector('.ia-acoes').onclick = ev => { const b = ev.target.closest('[data-acao]'); if (!b) return; est.acao = b.dataset.acao; salvaOpc(); ajustaAcao(); limpaPrevia(); };
    el('ia-idi').onchange = ev => { est.idioma = ev.target.value; salvaOpc(); limpaPrevia(); };
    el('ia-ped').oninput = ev => { est.pedido = ev.target.value; limpaPrevia(); };
    el('ia-ped').onkeydown = ev => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); envia(el('ia-vai')); } };
    el('ia-erro').oninput = ev => { est.erro = ev.target.value; };
    el('ia-pega-erro').onclick = () => {
      const l = (T.problemas && T.problemas.errosCompilacao) ? T.problemas.errosCompilacao() : [];
      if (!l.length) { T.aviso('Não há erros guardados da última compilação.', 2500); return; }
      const ls = doc().split('\n');
      est.erro = l.slice(0, 8).map(e => (e.linha ? 'linha ' + e.linha + ' (' + (ls[e.linha - 1] || '').trim().slice(0, 160) + '): ' : '') + e.msg).join('\n'); el('ia-erro').value = est.erro;
    };
    c.querySelectorAll('input[name=ia-onde]').forEach(r => { r.onchange = () => { est.onde = r.value; limpaPrevia(); atualizaFonte(); }; });
    el('ia-atualiza').onclick = () => { limpaPrevia(); atualizaFonte(); };
    el('ia-vai').onclick = () => envia(el('ia-vai'));
    el('ia-para').onclick = cancela;
    el('ia-ver').onclick = async () => {
      if (el('ia-previa').innerHTML) { el('ia-previa').innerHTML = ''; return; }
      const f = fonteAtual(); if (!f) { T.aviso('Escolha o texto primeiro.', 2000); return; }
      const p = await post('previa', corpo(f)); if (!p.ok) { T.aviso(p.erro, 4000); return; }
      if (p.nada_enviado) { el('ia-previa').innerHTML = '<div class="ferr-bloco ferr-ok">∑ Nada será enviado: este trecho é só conta, e o SymPy resolve sozinho.</div>'; return; }
      el('ia-previa').innerHTML = `<div class="ferr-bloco"><div class="small">Destino: <b>${esc(p.servidor)}</b>${p.local ? ' (local)' : ''} · modelo ${esc(p.modelo || '—')} · ${p.caracteres.toLocaleString('pt-BR')} caracteres</div><div class="mt small muted">INSTRUÇÕES DO WTEX</div><pre class="ia-trecho">${esc(p.sistema)}</pre><div class="mt small muted">SEU PEDIDO E O TEXTO</div><pre class="ia-trecho">${esc(p.mensagem)}</pre></div>`;
    };
    el('ia-res').onclick = cliqueResultado;
    el('ia-abre-cfg').onclick = () => { est.aberto = !est.aberto; el('ia-cfg').hidden = !est.aberto; };
    ajustaAcao(); resumoMotor(); formConfig(); mostraResultado();
    if (est.onde !== 'nada') atualizaFonte(); else mostraFonte();
    post('config').then(r => { if (caixa !== c) return; if (!r.ok) { el('ia-motor').innerHTML = `<span class="ferr-e">${esc(r.erro || 'Falhou.')}</span>`; return; } est.cfg = r.config; est.presets = r.presets; resumoMotor(); formConfig(); });
    /* uma seleção nova no TeX ou no Visual atualiza a prévia do texto (clicar dentro da aba não a perde) */
    if (!c.dataset.iaSel) {
      c.dataset.iaSel = '1'; let t = 0;
      const ouve = () => { if (!c.isConnected) { document.removeEventListener('selectionchange', ouve); return; } if (caixa !== c || est.onde !== 'selecao' || c.contains(document.activeElement)) return; const s = window.getSelection(), a = document.activeElement; if (!(a && a.id === 'cod') && (!s || s.isCollapsed)) return; clearTimeout(t); t = setTimeout(() => { const n = ajuda.selecao(); if (n && (!est.fonte || n.texto.trim() !== est.fonte.texto.trim())) { est.fonte = pegaFonte('selecao'); mostraFonte(); } }, 500); };
      document.addEventListener('selectionchange', ouve);
    }
    if (est.job) acompanha();
  }
  /** outra aba entrega um trecho (ex.: Tradução com o motor IA): deixa a ação e o texto prontos; NADA é enviado sem o clique em Enviar */
  function prepara(p) {
    est.acao = p.acao || est.acao; if (p.idioma) est.idioma = p.idioma;
    if (p.texto) { est.onde = 'selecao'; est.fonte = p.origem && p.origem.texto === p.texto ? Object.assign({ onde: 'selecao' }, p.origem) : { onde: 'selecao', texto: p.texto, origem: 'colado' }; est.preparado = true; }
    salvaOpc();
  }
  /** a barra de baixo (ia_barra.js) usa este mesmo painel: pedido livre sobre o texto escolhido */
  function pedir(pedido, onde) {
    if (!caixa || !caixa.isConnected) return;
    est.acao = 'pedido'; est.pedido = pedido; est.onde = onde;
    el('ia-ped').value = pedido; const r = caixa.querySelector('.ia-onde-' + onde); if (r) r.checked = true;
    ajustaAcao(); envia(el('ia-vai'));
  }
  const dono = c => caixa === c;
  const temSelecao = () => { const s = ajuda.selecao && ajuda.selecao(); if (!s || !s.texto.trim()) return false; const p = document.getElementById('papel'), a = document.getElementById('cod');
    return s.origem === 'tex' ? !!a && a.selectionEnd > a.selectionStart : !!p; };
  window.TexIAUI = { aba, diff, prepara, pedir, dono, temSelecao, respostaHTML };
})();
