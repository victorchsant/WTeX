/* Construtor (gerador de TeX): escolha enunciados em sequência, escreva o texto entre eles e gere um artigo em .tex (e PDF, se houver MiKTeX). */

const AMBIENTES = {teo: 'theorem', lema: 'lemma', prop: 'proposition', coro: 'corollary', conj: 'conjecture', afirm: 'claim', def: 'definition', ex: 'example', hip: 'assumption', cond: 'condition', prob: 'problem', obs: 'remark', not: 'notation'};
const CONFIG_TEX = {traducao: 'original', traduzir_meus_textos: true, modelo: 'article', idioma: 'brazilian', tamanho: '11pt', titulo: 'Título do trabalho', autor: '', data: '\\today', resumo: '', palavras_chave: '', motor: 'pdflatex', citar: true, numeracao_secao: true, extra_preambulo: ''};

rota(/^\/construtor$/, async () => {
  const lista = await api('GET', '/documentos');
  view(`<div class="card"><div class="row sb"><h2>Construtor</h2><button class="btn primary" id="novo">＋ Novo documento</button></div>
    <p class="muted small" style="margin:6px 0 0">Monte um artigo (em TeX/PDF) escolhendo os enunciados e escrevendo o texto entre eles. O programa gera o .tex (modelos article, amsart, report e duas colunas), com ambientes de teorema e bibliografia, e compila o PDF com o MiKTeX.</p></div>
    <div class="stats" style="grid-template-columns:repeat(auto-fill,minmax(250px,1fr))">${lista.map(d => `<div class="stat"><b style="font-size:1.05rem">${ESC(d.nome)}</b><span>atualizado ${ESC((d.atualizado || '').replace('T', ' ').slice(0, 16))}</span>
      <div class="row" style="margin-top:6px"><a class="btn sm" href="#/construtor/${d.id}">Abrir</a><button class="btn sm" data-dup="${d.id}">Duplicar</button><button class="btn sm bad" data-del="${d.id}">Excluir</button></div></div>`).join('') || '<div class="muted">Nenhum documento ainda.</div>'}</div>`);
  $('#novo').onclick = async () => { const nome = prompt('Nome do documento:', 'Meu artigo'); if (!nome) return; const r = await api('POST', '/documentos', {nome, config: {...CONFIG_TEX, titulo: nome}, blocos: []}); location.hash = '#/construtor/' + r.id; };
  $$('[data-dup]').forEach(b => b.onclick = async () => { const d = await api('GET', '/documentos/' + b.dataset.dup); const r = await api('POST', '/documentos', {nome: d.nome + ' (cópia)', config: d.config, blocos: d.blocos}); location.hash = '#/construtor/' + r.id; });
  $$('[data-del]').forEach(b => b.onclick = async () => { if (!confirm('Excluir este documento?')) return; await api('DELETE', '/documentos/' + b.dataset.del); render(); });
}, 'tex');

rota(/^\/construtor\/(\d+)$/, async id => {
  const reg = await api('GET', '/documentos/' + id);
  let nome = reg.nome, cfg = {...CONFIG_TEX, ...reg.config}, blocos = reg.blocos || [], selB = blocos[0] ? blocos[0].id : null, cont = blocos.length + 100;
  let E = {};
  const carregaE = async () => { const ids = [...new Set(blocos.map(b => b.enun_id).filter(Boolean))].filter(i => !E[i]); if (ids.length) (await api('GET', '/enunciados?ids=' + ids.join(','))).forEach(e => E[e.id] = e); };
  await carregaE();
  const papers = await api('GET', '/papers');
  blocos.forEach((b, i) => { if (!b.id) b.id = 'b' + i; });
  const salva = debounce(async () => { await api('PUT', '/documentos/' + id, {nome, config: cfg, blocos}); gera(); }, 600);
  const marcaSalva = () => { status('salvando…'); salva(); };

  view(`<div class="row sb" style="margin-bottom:10px"><div class="row"><a href="#/construtor" class="btn sm">← Documentos</a><input class="field" id="t-nome" value="${ESC(nome)}" style="font-weight:600;min-width:220px"></div>
    <div class="row"><label class="small muted" title="Aumenta ou diminui todas as caixas do Construtor" style="display:flex;align-items:center;gap:6px">Tamanho <input type="range" id="zoom" min="70" max="140" step="5" value="100" style="width:110px"><span id="zoom-v" style="min-width:34px">100%</span></label><button class="btn sm" id="t-copia">Copiar .tex</button><button class="btn sm" id="t-baixa">Baixar .tex</button><button class="btn primary" id="t-comp">▶ Compilar PDF</button></div></div>
    <div class="cons" id="cons"><div class="cons-meio"><div class="card destaque"><div class="row sb"><h2>Estrutura do documento</h2><span class="muted small" id="b-cnt"></span></div><div class="row" style="margin:8px 0"><button class="btn sm" data-add="secao">＋ Seção</button><button class="btn sm" data-add="subsecao">＋ Subseção</button><button class="btn sm" data-add="texto">＋ Texto</button><button class="btn sm" data-add="prova">＋ Prova</button><button class="btn sm primary" id="b-enun">＋ Enunciados</button>
        <select class="field" id="b-paper" style="max-width:170px"><option value="">＋ todos de um artigo…</option>${papers.filter(p => p.n_enunciados).map(p => `<option value="${p.id}">${ESC(p.nome.slice(0, 40))}</option>`).join('')}</select></div>
        <div id="blocos"></div></div><div class="card" id="b-ed"></div></div><div class="cons-doc"><div class="card"><h3>Documento</h3><div class="grade2" style="margin-top:8px">
      <label class="f">Modelo<select class="field" data-c="modelo"><option value="article">article</option><option value="amsart">amsart (AMS)</option><option value="report">report</option><option value="twocolumn">article, 2 colunas</option></select></label>
      <label class="f">Idioma<select class="field" data-c="idioma"><option value="brazilian">Português (Brasil)</option><option value="english">English</option></select></label>
      <label class="f">Fonte<select class="field" data-c="tamanho"><option>10pt</option><option>11pt</option><option>12pt</option></select></label>
      <label class="f">Compilador<select class="field" data-c="motor"><option value="pdflatex">pdflatex</option><option value="xelatex">xelatex</option><option value="lualatex">lualatex</option></select></label>
      <label class="f" style="grid-column:1 / -1">Idioma do documento (tradução automática offline)<select class="field" data-c="traducao"><option value="original">Como estão os enunciados (sem traduzir)</option><option value="pt">Tudo em português</option><option value="en">Tudo em inglês</option></select></label>
      <div id="t-trad" style="grid-column:1 / -1"></div>
      <label class="f" style="grid-column:1 / -1">Título<input class="field" data-c="titulo"></label><label class="f">Autor(es)<input class="field" data-c="autor"></label><label class="f">Data<input class="field" data-c="data" placeholder="\\today"></label>
      <label class="f" style="grid-column:1 / -1">Resumo (abstract, em LaTeX)<textarea class="field" data-c="resumo" rows="2"></textarea></label><label class="f" style="grid-column:1 / -1">Palavras-chave<input class="field" data-c="palavras_chave"></label></div>
      <div class="row small" style="margin-top:8px"><label><input type="checkbox" data-c="citar"> citar o artigo de origem em cada enunciado</label><label><input type="checkbox" data-c="numeracao_secao"> seções numeradas</label>
        <label title="Traduz também título, resumo, seções e os textos que você escreveu entre os enunciados"><input type="checkbox" data-c="traduzir_meus_textos"> traduzir também os meus textos</label></div>
      <details style="margin-top:6px"><summary>Pacotes e comandos extras (preâmbulo)</summary><textarea class="field" data-c="extra_preambulo" rows="2" placeholder="\\usepackage{tikz}\n\\newcommand{\\R}{\\mathbb{R}}"></textarea></details></div>
      </div><div class="sep" id="sep1" title="Arraste para ajustar a largura (duplo clique restaura)"></div><div class="sep" id="sep2" title="Arraste para ajustar a largura (duplo clique restaura)"></div><div class="cons-prev"><div class="card"><div class="row sb"><div class="row"><button class="btn sm on" id="aba-tex">Arquivo .tex</button><button class="btn sm" id="aba-pdf">PDF</button></div><span class="muted small" id="t-info"></span></div><div id="pv-tex" style="margin-top:8px"><div class="texto-tex" id="t-tex">…</div></div><div id="pv-pdf" hidden style="margin-top:8px"><div class="row sb"><span class="muted small" id="p-info">ainda não compilado</span><a class="btn sm" id="p-baixa" hidden download="documento.pdf">⬇ Baixar PDF</a></div><div id="p-erro"></div><div id="vpdf" hidden><div class="row small" style="margin:6px 0"><button class="btn sm" id="pg-ant">‹</button><span id="pg-n" class="muted"></span><button class="btn sm" id="pg-prox">›</button><select class="field" id="pg-z" title="Tamanho da página"><option value="fit">ajustar</option><option value="1.25">125%</option><option value="1.5">150%</option><option value="2">200%</option></select><button class="btn sm on" id="lupa-bt" title="Lupa: clique e segure sobre a página">🔍 Lupa</button><label title="Aumento da lupa (roda do mouse com a lupa aberta)">×<select class="field" id="lupa-m"><option>2</option><option selected>3</option><option>4</option><option>5</option></select></label></div><div class="pdfwrap"><div class="pdfpg" id="pdfpg"><img id="pdfimg" alt="página do PDF" draggable="false"></div></div></div><p class="muted small" id="p-dica">Clique em “Compilar PDF”. Na primeira vez o MiKTeX pode baixar pacotes que faltarem.</p></div></div></div></div>`);

  /* configuração */
  $$('[data-c]').forEach(el => {
    const k = el.dataset.c;
    if (el.type === 'checkbox') { el.checked = !!cfg[k]; el.onchange = () => { cfg[k] = el.checked; marcaSalva(); }; }
    else { el.value = cfg[k] ?? ''; el.oninput = el.onchange = () => { cfg[k] = el.value; marcaSalva(); }; }
  });
  $('#t-nome').onchange = ev => { nome = ev.target.value || nome; marcaSalva(); };

  /* blocos */
  const rotuloBloco = b => {
    if (b.tipo === 'secao') return '§ ' + (b.titulo || '(seção)'); if (b.tipo === 'subsecao') return '   § ' + (b.titulo || '(subseção)');
    if (b.tipo === 'texto') return '¶ ' + ((b.texto || '').replace(/\s+/g, ' ').slice(0, 60) || '(texto)'); if (b.tipo === 'prova') return '∎ Prova ' + ((b.texto || '').replace(/\s+/g, ' ').slice(0, 40));
    const e = E[b.enun_id]; return e ? nomeEnun(e) + ' — ' + (e.paper_nome || '').slice(0, 24) : 'enunciado #' + b.enun_id;
  };
  const corBloco = b => { const e = E[b.enun_id]; return b.tipo === 'enunciado' && e ? corDe(e.tipo) : null; };
  function listaBlocos() {
    $('#b-cnt').textContent = blocos.length + ' blocos';
    $('#blocos').innerHTML = blocos.map((b, i) => `<div class="bl ${b.id === selB ? 'sel' : ''}" draggable="true" data-b="${b.id}"><span class="ic" title="Arraste para reordenar">⠿</span>${corBloco(b) ? `<span class="chip ${corBloco(b)}">${rotDe(E[b.enun_id].tipo)}</span>` : ''}<span class="tt">${ESC(rotuloBloco(b))}</span>
      <button class="btn sm ghost" data-up="${i}" title="Subir">↑</button><button class="btn sm ghost" data-dn="${i}" title="Descer">↓</button><button class="btn sm ghost" data-x="${i}" title="Remover">✕</button></div>`).join('') || '<div class="muted small">Adicione seções, texto e enunciados.</div>';
    $$('.bl', $('#blocos')).forEach(el => {
      el.onclick = ev => { if (ev.target.closest('button')) return; selB = el.dataset.b; listaBlocos(); editaBloco(); };
      el.ondragstart = ev => { ev.dataTransfer.setData('text/plain', el.dataset.b); el.classList.add('arrasta'); };
      el.ondragend = () => el.classList.remove('arrasta');
      el.ondragover = ev => ev.preventDefault();
      el.ondrop = ev => { ev.preventDefault(); const de = blocos.findIndex(b => b.id === ev.dataTransfer.getData('text/plain')), para = blocos.findIndex(b => b.id === el.dataset.b); if (de < 0 || para < 0 || de === para) return; const [x] = blocos.splice(de, 1); blocos.splice(para, 0, x); listaBlocos(); marcaSalva(); };
    });
    $$('[data-up]').forEach(b => b.onclick = () => { const i = +b.dataset.up; if (i > 0) { [blocos[i - 1], blocos[i]] = [blocos[i], blocos[i - 1]]; listaBlocos(); marcaSalva(); } });
    $$('[data-dn]').forEach(b => b.onclick = () => { const i = +b.dataset.dn; if (i < blocos.length - 1) { [blocos[i + 1], blocos[i]] = [blocos[i], blocos[i + 1]]; listaBlocos(); marcaSalva(); } });
    $$('[data-x]').forEach(b => b.onclick = () => { const i = +b.dataset.x; if (blocos[i].id === selB) selB = null; blocos.splice(i, 1); listaBlocos(); editaBloco(); marcaSalva(); });
  }
  const novoId = () => 'b' + (++cont);
  function editaBloco() {
    const b = blocos.find(x => x.id === selB), ed = $('#b-ed');
    if (!b) { ed.innerHTML = '<span class="muted small">Selecione um bloco para editar.</span>'; return; }
    if (b.tipo === 'secao' || b.tipo === 'subsecao') {
      ed.innerHTML = `<h4>${b.tipo === 'secao' ? 'Seção' : 'Subseção'}</h4><input class="field" id="e-t" style="width:100%;margin-top:6px" value="${ESC(b.titulo || '')}">`;
      $('#e-t').oninput = ev => { b.titulo = ev.target.value; listaBlocos(); marcaSalva(); };
    } else if (b.tipo === 'texto' || b.tipo === 'prova') {
      ed.innerHTML = `<h4>${b.tipo === 'texto' ? 'Texto (LaTeX livre)' : 'Prova (LaTeX)'}</h4><textarea class="field" id="e-t" rows="9" style="margin-top:6px" spellcheck="false" placeholder="Escreva aqui o texto entre os enunciados. Use $...$ para fórmulas. Para citar um enunciado, use \\ref{} se criar rótulos, ou escreva o número.">${ESC(b.texto || '')}</textarea>
        <div class="preview t-out" id="e-p" style="margin-top:8px"></div>`;
      const pv = () => preview($('#e-p'), b.texto || '', 'out'); pv();
      $('#e-t').oninput = ev => { b.texto = ev.target.value; pv(); listaBlocos(); marcaSalva(); };
    } else {
      const e = E[b.enun_id]; if (!e) { ed.innerHTML = '<span class="muted">Enunciado não encontrado (foi excluído?).</span>'; return; }
      const amb = b.ambiente || e.tipo;
      ed.innerHTML = `<div class="row sb"><h4>Enunciado</h4><a class="btn sm" href="#/paper/${e.paper_id}?e=${e.id}">Abrir no artigo</a></div><div class="row" style="margin:6px 0">${chip(e.tipo)}<b>${ESC(nomeEnun(e))}</b><span class="muted small">${ESC(e.paper_nome)} · p.${e.pagina}</span></div>
        <div class="grade2"><label class="f">Ambiente<select class="field" id="e-amb">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}" ${k === amb ? 'selected' : ''}>${v[0]} (${AMBIENTES[k]})</option>`).join('')}</select></label>
        <label class="f">Título no documento (opcional)<input class="field" id="e-tit" value="${ESC(b.titulo !== undefined ? b.titulo : (e.titulo || ''))}"></label></div>
        <label class="small" style="display:block;margin:6px 0"><input type="checkbox" id="e-or" ${b.mostrar_origem === false ? '' : 'checked'}> citar o artigo de origem</label>
        <label class="small" style="display:block;margin:6px 0"><input type="checkbox" id="e-pr" ${b.incluir_prova ? 'checked' : ''} ${e.prova ? '' : 'disabled'}> incluir a prova (texto do PDF${e.prova ? '' : ': não encontrada'})</label>
        <div class="preview t-${corDe(e.tipo)}" id="e-p"></div>
        <details style="margin-top:6px"><summary>Usar um texto diferente só neste documento (LaTeX)</summary><textarea class="field" id="e-loc" rows="6" spellcheck="false" placeholder="Vazio = usa o texto do enunciado, convertido automaticamente.">${ESC(b.texto_local || '')}</textarea></details>`;
      preview($('#e-p'), e.texto, e.tipo);
      $('#e-amb').onchange = ev => { b.ambiente = ev.target.value; marcaSalva(); };
      $('#e-tit').oninput = ev => { b.titulo = ev.target.value; marcaSalva(); };
      $('#e-or').onchange = ev => { b.mostrar_origem = ev.target.checked; marcaSalva(); };
      $('#e-pr').onchange = ev => { b.incluir_prova = ev.target.checked; marcaSalva(); };
      $('#e-loc').oninput = ev => { b.texto_local = ev.target.value; marcaSalva(); };
    }
  }
  $$('[data-add]').forEach(btn => btn.onclick = () => {
    const t = btn.dataset.add; const b = {id: novoId(), tipo: t}; if (t === 'secao' || t === 'subsecao') b.titulo = ''; else b.texto = '';
    const i = blocos.findIndex(x => x.id === selB); blocos.splice(i >= 0 ? i + 1 : blocos.length, 0, b); selB = b.id; listaBlocos(); editaBloco(); marcaSalva();
  });
  async function insere(ids) {
    if (!ids.length) return; const i = blocos.findIndex(x => x.id === selB); let pos = i >= 0 ? i + 1 : blocos.length;
    ids.forEach(eid => { const b = {id: novoId(), tipo: 'enunciado', enun_id: eid}; blocos.splice(pos++, 0, b); selB = b.id; });
    await carregaE(); listaBlocos(); editaBloco(); marcaSalva(); toast(ids.length + ' enunciado(s) adicionado(s).');
  }
  $('#b-enun').onclick = async () => insere(await seletor({titulo: 'Adicionar enunciados ao documento', ja: blocos.map(b => b.enun_id).filter(Boolean)}));
  $('#b-paper').onchange = async ev => { const pid = ev.target.value; ev.target.value = ''; if (!pid) return; const es = await api('GET', '/enunciados?paper=' + pid); insere(es.filter(e => !blocos.some(b => b.enun_id === e.id)).map(e => e.id)); };

  /* .tex e PDF */
  let texAtual = '';
  async function gera() {
    try {
      const r = await api('GET', `/documentos/${id}/tex`); texAtual = r.tex; $('#t-tex').textContent = r.tex; $('#t-info').textContent = r.tex.split('\n').length + ' linhas · ' + r.citados.length + ' referência(s)'; status('salvo ' + hhmm(), 'ok');
      const tb = $('#t-trad');
      if (cfg.traducao !== 'original' && r.pendentes) { tb.innerHTML = `<div class="card flat" style="padding:8px 10px;margin:0"><span class="small">⚠️ ${r.pendentes} trecho(s) ainda sem tradução (aparecem no idioma original).</span> <button class="btn sm primary" id="t-trad-go">Traduzir agora</button></div>`; $('#t-trad-go').onclick = traduzAgora; }
      else tb.innerHTML = cfg.traducao !== 'original' ? '<span class="small muted">✓ Todos os trechos traduzidos. Dá para editar cada tradução no enunciado (aba Biblioteca › artigo).</span>' : '';
    } catch (e) { $('#t-tex').textContent = 'Erro: ' + e.message; }
  }
  async function traduzAgora() {
    try { await api('PUT', '/documentos/' + id, {nome, config: cfg, blocos}); const r = await api('POST', `/documentos/${id}/traduzir`); if (!r.tarefa) { toast('Nada a traduzir.'); gera(); return; } toast(r.pendentes + ' trecho(s) na fila de tradução…'); observa(() => { gera(); toast('Tradução concluída.'); }); }
    catch (e) { toast('Erro: ' + e.message); }
  }
  $('#t-copia').onclick = () => { navigator.clipboard.writeText(texAtual); toast('.tex copiado.'); };
  $('#t-baixa').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([texAtual], {type: 'text/x-tex'})); a.download = (nome.replace(/[^\w\-]+/g, '_') || 'artigo') + '.tex'; a.click(); };
  $('#t-comp').onclick = async () => {
    aba('pdf'); const bt = $('#t-comp'); bt.disabled = true; $('#p-info').textContent = 'compilando… (pode levar até 1 minuto na primeira vez)'; $('#p-erro').innerHTML = '';
    try {
      await api('PUT', '/documentos/' + id, {nome, config: cfg, blocos});
      const r = await api('POST', `/documentos/${id}/compilar`);
      if (r.ok) { $('#p-dica').hidden = true; $('#p-info').textContent = 'compilado às ' + hhmm(); await abrePdf(); }
      else { $('#p-info').textContent = 'erro na compilação'; $('#p-erro').innerHTML = `<div class="erro-box">${ESC(r.erro || 'Falha desconhecida.')}</div><details><summary>Log</summary><pre class="small" style="white-space:pre-wrap">${ESC(r.log || '')}</pre></details>`; }
    } catch (e) { $('#p-info').textContent = 'erro'; $('#p-erro').innerHTML = `<div class="erro-box">${ESC(e.message)}</div>`; }
    bt.disabled = false;
  };
  /* ---- visualizador do PDF com lupa (clique e segure sobre a página) ---- */
  let pdfPag = 1, pdfTotal = 0, pdfV = 0, lupaOn = ls.get('lupa', true);
  const lupa = document.createElement('div'); lupa.className = 'lupa'; document.body.appendChild(lupa); aoSair(() => lupa.remove());
  async function abrePdf() {
    const r = await api('GET', `/documentos/${id}/pdf-info`);
    pdfTotal = r.paginas; pdfV = Date.now(); pdfPag = Math.max(1, Math.min(pdfPag, pdfTotal));
    $('#vpdf').hidden = false; $('#p-baixa').hidden = false; $('#p-baixa').href = `/api/documentos/${id}/pdf?v=${pdfV}`; carregaPagPdf();
  }
  function carregaPagPdf() {
    $('#pg-n').textContent = `página ${pdfPag} / ${pdfTotal}`;
    $('#pdfimg').src = `/api/documentos/${id}/pagina/${pdfPag}.png?dpi=130&v=${pdfV}`;
    const hi = `/api/documentos/${id}/pagina/${pdfPag}.png?dpi=300&v=${pdfV}`;          // versão nítida, usada só dentro da lupa
    new Image().src = hi; lupa.style.backgroundImage = `url(${hi})`;
  }
  const escondeLupa = () => { lupa.style.display = 'none'; $('#pdfpg').style.cursor = lupaOn ? 'zoom-in' : 'default'; };
  const moveLupa = ev => {
    const im = $('#pdfimg'), r = im.getBoundingClientRect(), m = +$('#lupa-m').value, L = lupa.offsetWidth || 230;
    const fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height;
    if (fx < 0 || fx > 1 || fy < 0 || fy > 1) { escondeLupa(); return; }
    lupa.style.display = 'block'; $('#pdfpg').style.cursor = 'none';   // esconde o ícone de lupa do mouse no centro da lente
    lupa.style.left = (ev.clientX - L / 2) + 'px'; lupa.style.top = (ev.clientY - L / 2) + 'px';
    lupa.style.backgroundSize = `${r.width * m}px ${r.height * m}px`; lupa.style.backgroundPosition = `${-(fx * r.width * m - L / 2)}px ${-(fy * r.height * m - L / 2)}px`;
  };
  const pgEl = $('#pdfpg');
  pgEl.onpointerdown = ev => { if (!lupaOn || ev.button > 0) return; try { pgEl.setPointerCapture(ev.pointerId); } catch (e) { /* ignora */ } moveLupa(ev); ev.preventDefault(); };
  pgEl.onpointermove = ev => { if (lupa.style.display === 'block') moveLupa(ev); };
  pgEl.onpointerup = pgEl.onpointercancel = escondeLupa;
  pgEl.onwheel = ev => { if (lupa.style.display !== 'block') return; ev.preventDefault(); const s = $('#lupa-m'); s.selectedIndex = Math.max(0, Math.min(s.options.length - 1, s.selectedIndex + (ev.deltaY < 0 ? 1 : -1))); moveLupa(ev); };
  const marcaLupa = () => { $('#lupa-bt').classList.toggle('on', lupaOn); $('#pdfpg').style.cursor = lupaOn ? 'zoom-in' : 'default'; };
  $('#lupa-bt').onclick = () => { lupaOn = !lupaOn; ls.set('lupa', lupaOn); marcaLupa(); toast(lupaOn ? 'Lupa ligada: clique e segure sobre a página.' : 'Lupa desligada.'); }; marcaLupa();
  $('#pg-ant').onclick = () => { if (pdfPag > 1) { pdfPag--; carregaPagPdf(); } };
  $('#pg-prox').onclick = () => { if (pdfPag < pdfTotal) { pdfPag++; carregaPagPdf(); } };
  $('#pg-z').onchange = ev => { $('#pdfimg').style.width = ev.target.value === 'fit' ? '100%' : (ev.target.value * 100) + '%'; };
  /* ---- regulador de tamanho: zoom das caixas e divisórias arrastáveis entre as colunas ---- */
  const cons = $('#cons');
  const aplicaLarg = () => { cons.style.setProperty('--c-doc', ls.get('c_doc', 270) + 'px'); cons.style.setProperty('--c-prev', ls.get('c_prev', 440) + 'px'); };
  aplicaLarg();
  const separador = (sep, chave, padrao, min, max, dir) => {
    sep.onpointerdown = ev => {
      try { sep.setPointerCapture(ev.pointerId); } catch (e) { /* ignora */ }
      const x0 = ev.clientX, v0 = ls.get(chave, padrao), z = parseFloat(cons.style.zoom) || 1;
      sep.onpointermove = e2 => { ls.set(chave, Math.round(Math.max(min, Math.min(max, v0 + dir * (e2.clientX - x0) / z)))); aplicaLarg(); };
      sep.onpointerup = () => { sep.onpointermove = sep.onpointerup = null; }; ev.preventDefault();
    };
    sep.ondblclick = () => { ls.set(chave, padrao); aplicaLarg(); };
  };
  separador($('#sep1'), 'c_doc', 270, 200, 520, 1); separador($('#sep2'), 'c_prev', 440, 300, 950, -1);
  const aplicaZoom = v => { cons.style.zoom = v / 100; $('#zoom-v').textContent = v + '%'; ls.set('zoom', v); };
  $('#zoom').value = ls.get('zoom', 100); aplicaZoom(+$('#zoom').value); $('#zoom').oninput = ev => aplicaZoom(+ev.target.value);
  function aba(qual) {
    $('#pv-tex').hidden = qual !== 'tex'; $('#pv-pdf').hidden = qual !== 'pdf';
    $('#aba-tex').classList.toggle('on', qual === 'tex'); $('#aba-pdf').classList.toggle('on', qual === 'pdf');
  }
  $('#aba-tex').onclick = () => aba('tex'); $('#aba-pdf').onclick = () => aba('pdf');
  listaBlocos(); editaBloco(); gera();
}, 'tex');
