/* WTeX — janela "🛠 Ferramentas": revisar o documento, calcular a fórmula selecionada, gráfico de f(x), tabela a partir de CSV/Excel e BibTeX por DOI/arXiv.
   O trabalho é feito no servidor em Python (ferramentas.py); esta janela só pede e mostra. Resultados podem ser inseridos no documento. */
(function (T) {
  'use strict';
  const esc = T.esc, $ = s => document.querySelector(s);
  let pop = null, aba = 'revisar', revisaoFeita = null;
  /** resultados prontos são autônomos: renderizam sem as macros do documento aberto (um \newcommand do usuário podia quebrar tudo) */
  const matTab = tex => { try { return T.R.mathHTML(tex, true, { macros: {} }); } catch (e) { return esc(tex); } };
  const mat = (tex, grande) => { try { return T.R.mathHTML(tex, !!grande, T.S.ctx); } catch (e) { return esc(tex); } };
  const docTexto = () => T.textoCompleto().replace(/\r\n/g, '\n');
  const post = async (acao, corpo) => { const r = await T.post('/api/ferr/' + acao, corpo); return r; };

  /* ---------------------------------------------------------------- inserir no documento */
  function texFoco() { return T.Dock.visivel('tex') ? $('#cod') : null; }
  function selecaoAtual() {
    const ta = texFoco();
    if (ta && ta.selectionEnd > ta.selectionStart) return ta.value.slice(ta.selectionStart, ta.selectionEnd);
    const fp = [...document.querySelectorAll('.pop')].find(p => p.querySelector('.vis') && !p.classList.contains('ferr-pop'));
    if (fp) return fp.querySelector('textarea').value;
    const s = String(getSelection() || '').trim(); return s;
  }
  function inserir(txt, opcoes) {
    opcoes = opcoes || {};
    const ta = texFoco();
    if (opcoes.pacotes && !ta && T.garantePacotes) T.garantePacotes(opcoes.pacotes);
    if (ta) {
      if (opcoes.pacotes) pacotesNoCampo(ta, opcoes.pacotes);
      const a = ta.selectionStart, b = opcoes.substitui ? ta.selectionEnd : ta.selectionStart;
      const pre = !opcoes.emLinha && a > 0 && ta.value[a - 1] !== '\n' ? '\n\n' : '', pos = !opcoes.emLinha ? '\n\n' : '';
      ta.setRangeText(pre + txt + pos, a, b, 'end'); ta.dispatchEvent(new InputEvent('input', { bubbles: true }));
      if (T.hooks.aplicaTexAgora) T.hooks.aplicaTexAgora(true);
      T.aviso('Inserido no documento.', 2200); return true;
    }
    T.fechaTudo(true);
    const idx = T.S.ed && T.S.ed.i >= 0 ? T.S.ed.i : T.S.doc.blocos.length - 1;
    T.aplicaEdicao(idx, txt, true); T.aviso('Inserido no documento.', 2200); return true;
  }
  T.inserirTexto = inserir;          // usado também pela guia Desenho
  /** guia TeX aberta: o texto do campo é que vale (é ele que vira o documento), então os \usepackage entram nele */
  function pacotesNoCampo(ta, nomes) {
    const v = ta.value, sem = v.replace(/(?<!\\)%[^\n]*/g, '');
    const falta = nomes.filter(n => !n.startsWith('tikzlib:') && !new RegExp('\\\\usepackage(?:\\[[^\\]]*\\])?\\{[^}]*\\b' + n + '\\b[^}]*\\}').test(sem));
    const libs = nomes.filter(n => n.startsWith('tikzlib:') && !new RegExp('\\\\usetikzlibrary\\{[^}]*\\b' + n.slice(8).replace(/\./g, '\\.') + '\\b[^}]*\\}').test(sem));
    if (!falta.length && !libs.length) return;
    const ini = v.indexOf('\\begin{document}'); const antes = ini < 0 ? v : v.slice(0, ini);
    let pos = -1; const re = /^[ \t]*\\usepackage[^\n]*$/gm; let m;
    while ((m = re.exec(antes))) pos = m.index + m[0].length;
    if (pos < 0) { const d = /^[ \t]*\\documentclass[^\n]*$/m.exec(antes); if (!d) return; pos = d.index + d[0].length; }
    const topo = ta.scrollTop;
    ta.setRangeText('\n' + falta.map(n => '\\usepackage{' + n + '}').concat(libs.map(n => '\\usetikzlibrary{' + n.slice(8) + '}')).join('\n'), pos, pos, 'preserve'); ta.scrollTop = topo;
  }
  const copia = txt => navigator.clipboard.writeText(txt).then(() => T.aviso('Copiado.', 1600)).catch(() => T.aviso('Não consegui copiar.', 2500));

  /* Álgebra (Giac, Maxima e PARI/GP): a tela fica em algebra_ui.js */
  const abaAlg = c => T.abaAlgebra(c, { inserir, copia });

  /* ---------------------------------------------------------------- janela */
  const ABAS = [['revisar', '🔎 Revisar'], ['calcular', '∑ Calcular'], ['algebra', '🧮 Álgebra'], ['conferir', '✓ Conferir'], ['grafico', '📈 Gráfico'], ['bib', '❝ Referências'], ['projeto', '📁 Projeto'], ['log', '📋 Log'], ['converter', '⇄ Converter'], ['tabelas', '📚 Tabelas'], ['gramatica', '✎ Gramática'], ['clip', '📎 Transferência'], ['traducao', '🌐 Tradução'], ['wlean', '∀ WLean'], ['ia', '🤖 IA']];
  const abasOrd = () => (window.TexDock && window.TexDock.ferr ? window.TexDock.ferr.map(([k]) => ABAS.find(a => a[0] === k)).filter(Boolean) : ABAS);          // na ordem que o usuário escolheu
  const barraAbas = () => abasOrd().map(([k, n]) => `<button type="button" class="btn sm" draggable="true" data-aba="${k}" title="Arraste para mudar a ordem">${n}</button>`).join('');
  const fecha = () => { if (pop) { pop.remove(); pop = null; } document.removeEventListener('keydown', tecla, true); };
  const tecla = ev => { if (ev.key === 'Escape' && pop) { ev.stopPropagation(); fecha(); } };

  function cria() {
    if (pop) return;
    pop = document.createElement('div'); pop.className = 'pop ferr-pop';
    pop.innerHTML = '<div class="cab"><b>🛠 Ferramentas</b><span class="grow"></span><button class="btn sm" data-a="fecha">Fechar</button></div>'
      + '<div class="ferr-abas ferr-abas-ord">' + barraAbas() + '</div><div class="ferr-corpo"></div>';
    document.body.appendChild(pop);
    pop.style.left = Math.max(8, (innerWidth - Math.min(860, innerWidth * .94)) / 2) + 'px'; pop.style.top = '60px';
    const cab = pop.querySelector('.cab'); let arr = null;
    cab.addEventListener('pointerdown', ev => { if (ev.target.closest('button')) return; const r = pop.getBoundingClientRect(); arr = [ev.clientX - r.left, ev.clientY - r.top]; cab.setPointerCapture(ev.pointerId); });
    cab.addEventListener('pointermove', ev => { if (arr) { pop.style.left = Math.max(0, ev.clientX - arr[0]) + 'px'; pop.style.top = Math.max(0, ev.clientY - arr[1]) + 'px'; } });
    cab.addEventListener('pointerup', () => { arr = null; });
    pop.addEventListener('click', ev => {
      const b = ev.target.closest('[data-a],[data-aba],.ferr-ir'); if (!b) return;
      if (b.dataset.a === 'fecha') fecha();
      else if (b.dataset.aba) { aba = b.dataset.aba; mostra(); }
      else if (b.classList.contains('ferr-ir') && b.dataset.l) vaiPara(b.dataset.f, +b.dataset.l);
    });
    const barra = pop.querySelector('.ferr-abas-ord'); let arrA = null;
    barra.addEventListener('dragstart', ev => { const b = ev.target.closest('[data-aba]'); if (b) { arrA = b.dataset.aba; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', arrA); } });
    barra.addEventListener('dragover', ev => { if (arrA && ev.target.closest('[data-aba]')) ev.preventDefault(); });
    barra.addEventListener('drop', ev => { const b = ev.target.closest('[data-aba]'); if (!arrA || !b || !window.TexDock) return; ev.preventDefault(); window.TexDock.ferrMover(arrA, b.dataset.aba); arrA = null; barra.innerHTML = barraAbas(); mostra(); });
    document.addEventListener('keydown', tecla, true);
  }
  function mostra() {
    if (!pop) return;
    pop.querySelectorAll('[data-aba]').forEach(b => b.classList.toggle('primary', b.dataset.aba === aba));
    const c = pop.querySelector('.ferr-corpo'); c.innerHTML = ''; c.dataset.tab = aba;
    ({ revisar: abaRevisar, calcular: abaCalcular, algebra: abaAlg, conferir: abaConferir, grafico: abaGrafico, bib: abaBib, projeto: abaProjeto, log: abaLog, converter: abaConverter, beamer: abaBeamer, tabelas: abaTabelas, gramatica: abaGramatica, clip: abaClip, traducao: abaTraducao, wlean: abaWLean, ia: abaIA })[aba](c);
  }
  document.addEventListener('click', ev => {          // títulos de seção (h4) das Ferramentas: clique recolhe/abre a seção, com seta
    const h = ev.target.closest && ev.target.closest('.ferr-corpo h4'); if (!h || ev.target.closest('button,a,input,select')) return;
    h.classList.toggle('fechado'); const fecha = h.classList.contains('fechado'); let n = h.nextElementSibling; while (n && n.tagName !== 'H4') { n.hidden = fecha; n = n.nextElementSibling; }
  });
  const abre = a => { if (a) aba = a; cria(); mostra(); };
  T.ferramentas = abre;
  T.calcularEm = (c, formula) => abaCalcular(c, { formula });          // Calcular dentro de outra janela (janela de edição da fórmula)
  /* as mesmas ferramentas como guias do dock (botão ＋ ao lado de Visual e TeX) */
  const ABA_FN = () => ({ revisar: abaRevisar, calcular: abaCalcular, algebra: abaAlg, conferir: abaConferir, grafico: abaGrafico, bib: abaBib, projeto: abaProjeto, log: abaLog, converter: abaConverter, beamer: abaBeamer, tabelas: abaTabelas, gramatica: abaGramatica, clip: abaClip, traducao: abaTraducao, wlean: abaWLean, ia: abaIA });
  if (window.TexDock) ABAS.forEach(([k]) => {
    window.TexDock.hooks['ferr_' + k] = { sempre: ['revisar', 'projeto', 'log'].includes(k), fn: c => {          // revisar/projeto/log refazem a cada vez que a guia fica ativa; as outras guardam o que foi digitado
      c.innerHTML = ''; c.classList.add('ferr-dock'); const box = document.createElement('div'); box.className = 'ferr-corpo'; box.dataset.tab = k; c.appendChild(box); ABA_FN()[k](box);
      if (!c.dataset.ligado) { c.dataset.ligado = '1'; c.addEventListener('click', ev => { const b = ev.target.closest('.ferr-ir'); if (b && b.dataset.l) vaiPara(b.dataset.f, +b.dataset.l); }); }
    } };
    const e0 = document.getElementById('p-ferr_' + k); if (e0 && e0.closest('.gcorpo')) setTimeout(() => window.TexDock.inicializa('ferr_' + k), 0);          // guia que já estava aberta quando o programa abriu
  });
  document.addEventListener('click', ev => { const b = ev.target.closest && ev.target.closest('#rb-ferramentas, #cod-ferr'); if (b) { ev.preventDefault(); abre(); } });
  document.addEventListener('keydown', ev => { if (window.TexAtalhos && window.TexAtalhos.casa(ev, 'ferramentas')) { ev.preventDefault(); abre(); } });

  /* ---------------------------------------------------------------- Projeto (vários .tex) */
  function abaProjeto(c) {
    c.innerHTML = '<div class="nota">Árvore dos arquivos do projeto (\\input, \\include, \\subfile, \\import). Clique em um nome para abrir a parte numa guia. '
      + 'Numa parte, a linha <code>% !TEX root = ../main.tex</code> faz o WTeX compilar o arquivo principal.</div><div class="ferr-res"><div class="nota">Lendo o projeto…</div></div>';
    const box = c.querySelector('.ferr-res');
    const no = n => {
      const nome = n.existe ? `<button type="button" class="btn sm ferr-abre" data-c="${esc(n.caminho)}">${esc(n.nome)}</button>` : `<span class="ferr-e">✖ ${esc(n.nome)} (não encontrado)</span>`;
      const info = (n.comando ? `<span class="nota">\\${n.comando} · linha ${n.linha}</span> ` : '') + (n.existe ? `<span class="nota">${n.linhas} linhas${n.atual ? ' · aberto agora' : ''}${n.ciclo ? ' · ⟲ já listado acima' : ''}</span>` : '');
      return `<li>${nome} ${info}${n.filhos.length ? '<ul>' + n.filhos.map(no).join('') + '</ul>' : ''}</li>`;
    };
    post('projeto', { caminho: T.S.caminho || '', texto: docTexto() }).then(r => {
      if (!r.ok) { box.innerHTML = `<div class="ferr-vazio">${esc(r.erro || 'Não consegui ler o projeto.')}</div>`; return; }
      box.innerHTML = `<div class="ferr-sum"><span class="ferr-i">${r.arquivos} arquivo(s)</span>${r.faltando.length ? `<span class="ferr-e">✖ ${r.faltando.length} não encontrado(s)</span>` : ''}</div>`
        + (r.raiz_declarada ? `<div class="nota">Esta parte aponta o principal: ${esc(r.raiz_declarada)}</div>` : '') + '<ul class="ferr-arv">' + no(r.arvore) + '</ul>';
      box.onclick = ev => { const b = ev.target.closest('.ferr-abre'); if (b) T.abrirCaminho(b.dataset.c); };
    }).catch(e => { box.innerHTML = `<div class="ferr-vazio">${esc(e.message)}</div>`; });
  }

  const norm = p => String(p || '').replace(/\\/g, '/').toLowerCase();
  /** vai até a linha; se for de outro arquivo do projeto, abre esse arquivo antes */
  async function vaiPara(arquivo, linha) {
    if (arquivo && norm(arquivo) !== norm(T.S.caminho)) { try { await T.abrirCaminho(arquivo); } catch (e) { T.aviso('Não consegui abrir ' + arquivo, 4000); return; } await new Promise(r => setTimeout(r, 400)); }
    if (linha && T.hooks.irNoTex) T.hooks.irNoTex({ linha });
  }
  const rotLinha = p => (p.arquivo_nome && p.arquivo && norm(p.arquivo) !== norm(T.S.caminho) ? p.arquivo_nome + ':' : '') + (p.linha || '');
  T.ferrVaiPara = vaiPara;          // usado pela janela de problemas (aba Revisar)
  T.revisarRefs = async () => { const r = await post('revisar', { texto: docTexto(), caminho: T.S.caminho || '' }); revisaoFeita = r; return r.problemas.filter(p => p.tipo !== 'prova'); };          // 1ª parte da Revisar: referências, citações, .bib e arquivos
  const btnLinha = p => p.linha ? `<button type="button" class="ferr-ir btn sm" data-l="${p.linha}" data-f="${esc(p.arquivo || '')}" title="Ir para ${esc(p.arquivo_nome || 'o TeX')}, linha ${p.linha}">${esc(rotLinha(p))}</button>` : '<span class="ferr-ir"></span>';

  /* ---------------------------------------------------------------- Log da compilação */
  function abaLog(c) {
    c.innerHTML = '<div class="row"><button class="btn sm primary" data-r="rodar">Ler o log</button><span class="nota">lê o .log da última compilação: erros, referências e citações indefinidas, caixas que estouram a margem, avisos de pacotes</span></div><div class="ferr-res"><div class="nota">Lendo…</div></div>';
    const box = c.querySelector('.ferr-res');
    const roda = async () => {
      box.innerHTML = '<div class="nota">Lendo…</div>';
      let r; try { r = await post('log', { caminho: T.S.caminho || '' }); } catch (e) { box.innerHTML = `<div class="ferr-vazio">${esc(e.message)}</div>`; return; }
      if (!r.ok) { box.innerHTML = `<div class="ferr-vazio">${esc(r.erro || 'Sem log.')}</div>`; return; }
      const it = r.itens.map(p => `<div class="ferr-it ${p.nivel}"><span class="ferr-ic">${NIVEL[p.nivel] || '•'}</span>${btnLinha(p)}<span>${esc(p.msg)}${p.vezes > 1 ? ` <span class="nota">(×${p.vezes})</span>` : ''}${p.arquivo_nome && !p.linha ? ` <span class="nota">${esc(p.arquivo_nome)}</span>` : ''}</span></div>`).join('');
      box.innerHTML = `<div class="ferr-sum"><span class="ferr-e">✖ ${r.resumo.erros} erros</span><span class="ferr-a">⚠ ${r.resumo.avisos} avisos</span><span class="ferr-i">ℹ ${r.resumo.infos} informações</span></div>` + (it || '<div class="nota">✓ Nada a apontar no log.</div>');
    };
    c.querySelector('[data-r=rodar]').onclick = roda; roda();
  }

  /* ---------------------------------------------------------------- Converter (pandoc) */
  function abaPandoc(c) {
    c.innerHTML = '<div class="nota">Converte o documento salvo com o <b>pandoc</b> (precisa estar instalado). O resultado é gravado ao lado do .tex.</div><div class="ferr-res"><div class="nota">Verificando o pandoc…</div></div>';
    const box = c.querySelector('.ferr-res');
    post('pandoc-estado', {}).then(e => {
      if (!e.instalado) {
        box.innerHTML = `<div class="ferr-vazio">${esc(e.ajuda)}</div><div class="row" style="margin-top:8px"><button class="btn sm primary" id="fv-baixa">Baixar o pandoc</button><span class="nota" id="fv-st">${esc(e.msg || '')}${e.erro_instalacao ? ' ✖ ' + esc(e.erro_instalacao) : ''}</span></div>`;
        const acompanha = async () => { const s = await post('pandoc-estado', {}); const st = box.querySelector('#fv-st'); if (!st) return; if (s.instalado) { abaPandoc(c); return; } st.textContent = s.erro_instalacao ? '✖ ' + s.erro_instalacao : (s.msg || ''); if (s.baixando) setTimeout(acompanha, 1200); else box.querySelector('#fv-baixa').disabled = false; };
        box.querySelector('#fv-baixa').onclick = async ev => { ev.target.disabled = true; await post('pandoc-instalar', {}); acompanha(); };
        if (e.baixando) acompanha();
        return;
      }
      box.innerHTML = `<div class="nota">${esc(e.versao)}</div><div class="row ferr-lin"><label>Converter para <select id="fv-fmt" class="campo"><option value="docx">Word (.docx)</option><option value="odt">LibreOffice (.odt)</option><option value="md">Markdown (.md)</option><option value="html">HTML com fórmulas (.html)</option><option value="epub">EPUB</option><option value="txt">Texto simples</option></select></label>
        <label>.bib (opcional) <input id="fv-bib" class="campo" placeholder="refs.bib — para as citações" size="18"></label><button class="btn sm primary" id="fv-go">Converter</button></div><div id="fv-res"></div>`;
      box.querySelector('#fv-go').onclick = async () => {
        const res = box.querySelector('#fv-res'); if (!T.S.caminho) { res.innerHTML = '<div class="ferr-vazio">Salve o documento primeiro.</div>'; return; }
        res.innerHTML = '<div class="nota">Convertendo…</div>';
        const bib = box.querySelector('#fv-bib').value.trim();
        const r = await post('converter', { caminho: T.S.caminho, formato: box.querySelector('#fv-fmt').value, bib: bib ? T.S.caminho.replace(/[^\\/]*$/, '') + bib : '' });
        res.innerHTML = r.ok ? `<div class="ferr-it ok"><span class="ferr-ic">✓</span><span>Gerado: <code>${esc(r.saida)}</code>${r.avisos ? `<div class="nota">${esc(r.avisos)}</div>` : ''}</span></div>` : `<div class="ferr-vazio">${esc(r.erro || 'Erro')}</div>`;
      };
    }).catch(e => { box.innerHTML = `<div class="ferr-vazio">${esc(e.message)}</div>`; });
  }

  /* ---------------------------------------------------------------- Converter (importar para LaTeX, exportar, artigo ⇄ beamer) */
  let convSub = 'importar';
  function abaConverter(c) {
    c.innerHTML = `<div class="ferr-abas conv-abas"><button type="button" class="btn sm" data-cs="importar">📥 Para LaTeX (Word, Markdown, PDF…)</button><button type="button" class="btn sm" data-cs="exportar">📤 Do documento aberto</button><button type="button" class="btn sm" data-cs="beamer">🔁 Artigo ⇄ Beamer</button><button type="button" class="btn sm" data-cs="tabela">▦ Dados → tabela (CSV, Excel)</button></div><div class="conv-corpo"></div>`;
    const corpo = c.querySelector('.conv-corpo');
    const mostraSub = () => {
      c.querySelectorAll('[data-cs]').forEach(b => b.classList.toggle('primary', b.dataset.cs === convSub));
      corpo.innerHTML = '';
      ({ importar: convImportar, exportar: convExportar, beamer: abaBeamer, tabela: abaTabela })[convSub](corpo);
    };
    c.querySelector('.conv-abas').addEventListener('click', ev => { const b = ev.target.closest('[data-cs]'); if (b) { convSub = b.dataset.cs; mostraSub(); } });
    mostraSub();
  }

  function convImportar(box) {
    const dirAtual = (T.S.caminho || '').replace(/[^\\/]*$/, '');
    box.innerHTML = `<div class="nota">Converte um arquivo <b>inteiro</b> para LaTeX, sem programas externos: Word (.docx, com equações, tabelas, listas, imagens e notas de rodapé), LibreOffice (.odt), Markdown (.md), página da web (.html), texto (.txt) e PDF (só o texto). O resultado é gravado ao lado do original; as imagens vão para <code>figuras/</code>.</div>
      <div class="row ferr-lin"><input id="ci-arq" class="campo" style="flex:1;min-width:220px" placeholder="caminho do arquivo (.docx, .odt, .md, .html, .txt, .pdf)" spellcheck="false"><button type="button" class="btn sm" id="ci-esc">Escolher arquivo…</button></div>
      <div class="row ferr-lin"><label>Classe <select id="ci-cl" class="campo"><option value="article">article (artigo)</option><option value="report">report (relatório)</option><option value="book">book (livro)</option></select></label>
        <label>Idioma <select id="ci-id" class="campo"><option value="brazilian">Português (BR)</option><option value="portuguese">Português (PT)</option><option value="english">English</option><option value="spanish">Español</option><option value="french">Français</option><option value="german">Deutsch</option><option value="italian">Italiano</option></select></label></div>
      <div class="row ferr-lin"><label class="ck" title="Grava só o conteúdo, sem \\documentclass e preâmbulo: para colar ou usar com \\input"><input type="checkbox" id="ci-corpo"> só o corpo (sem preâmbulo)</label><label class="ck"><input type="checkbox" id="ci-abre" checked> abrir o resultado no editor</label></div>
      <div class="row ferr-lin"><button type="button" class="btn sm primary" id="ci-go">Converter para LaTeX</button></div><div id="ci-res"></div>`;
    const q = s => box.querySelector(s);
    q('#ci-esc').onclick = async () => { try { const r = await T.post('/api/dialogo', { tipo: 'importar', pasta: dirAtual || undefined }); if (r && r.caminho) q('#ci-arq').value = r.caminho; } catch (e) { T.aviso('Não consegui abrir o seletor: ' + e.message, 3500); } };
    q('#ci-go').onclick = async () => {
      const res = q('#ci-res'), origem = q('#ci-arq').value.trim().replace(/^"|"$/g, '');
      if (!origem) { res.innerHTML = '<div class="ferr-vazio">Escolha um arquivo para converter.</div>'; return; }
      res.innerHTML = '<div class="nota">Convertendo…</div>'; q('#ci-go').disabled = true;
      let r; try { r = await post('importar', { origem, opcoes: { classe: q('#ci-cl').value, idioma: q('#ci-id').value, so_corpo: q('#ci-corpo').checked } }); } catch (e) { r = { ok: false, erro: e.message }; }
      q('#ci-go').disabled = false;
      if (!r.ok) { res.innerHTML = `<div class="ferr-vazio">${esc(r.erro || 'Não consegui converter.')}</div>`; return; }
      res.innerHTML = `<div class="ferr-it ok"><span class="ferr-ic">✓</span><span>Gerado: <code>${esc(r.saida)}</code> · ${r.linhas} linhas${r.figuras ? ' · ' + r.figuras + ' imagem(ns) em figuras/' : ''}</span></div>`
        + (r.avisos && r.avisos.length ? `<div class="ferr-aviso">${r.avisos.map(a => '⚠ ' + esc(a)).join('<br>')}</div>` : '')
        + `<div class="row"><button type="button" class="btn sm primary" data-i="abre">Abrir no editor</button><button type="button" class="btn sm" data-i="cp">Copiar o começo</button></div>
           <textarea class="ferr-ta" rows="10" readonly spellcheck="false">${esc(r.previa)}</textarea>`;
      res.querySelector('[data-i=abre]').onclick = () => T.abrirCaminho(r.saida);
      res.querySelector('[data-i=cp]').onclick = () => copia(r.previa);
      if (q('#ci-abre').checked) T.abrirCaminho(r.saida);
    };
  }

  function convExportar(box) {
    box.innerHTML = `<div class="nota">Do documento aberto (salvo em arquivo). <b>Markdown</b> e <b>texto puro</b> são feitos pelo próprio WTeX; Word, LibreOffice, HTML e EPUB usam o pandoc (abaixo).</div>
      <div class="row ferr-lin"><label>Formato <select id="ce-fmt" class="campo"><option value="md">Markdown (.md)</option><option value="txt">Texto puro (.txt)</option></select></label><button type="button" class="btn sm primary" id="ce-go">Converter</button></div><div id="ce-res"></div>
      <details class="conv-pandoc"><summary>Word, LibreOffice, HTML, EPUB… (pandoc)</summary><div class="conv-pan"></div></details>`;
    box.querySelector('#ce-go').onclick = async () => {
      const res = box.querySelector('#ce-res');
      res.innerHTML = '<div class="nota">Convertendo…</div>';
      const r = await post('exportar-simples', { caminho: T.S.caminho || '', formato: box.querySelector('#ce-fmt').value, texto: docTexto() });
      res.innerHTML = r.ok ? `<div class="ferr-it ok"><span class="ferr-ic">✓</span><span>Gerado: <code>${esc(r.saida || '(sem arquivo: salve o documento para gravar)')}</code></span></div><textarea class="ferr-ta" rows="10" readonly spellcheck="false">${esc(r.previa)}</textarea>` : `<div class="ferr-vazio">${esc(r.erro || 'Falhou.')}</div>`;
    };
    const det = box.querySelector('.conv-pandoc');
    let feito = false; det.addEventListener('toggle', () => { if (det.open && !feito) { feito = true; abaPandoc(det.querySelector('.conv-pan')); } });
  }

  /* ---------------------------------------------------------------- Artigo ⇄ Beamer */
  const tipoDoc = tex => { const m = /^[^%\n]*\\documentclass(?:\[[^\]]*\])?\{([^}]*)\}/m.exec(tex); return m ? (m[1].trim() === 'beamer' ? 'beamer' : 'artigo') : 'desconhecido'; };
  /** converte o texto e devolve {ok, texto, quadros, avisos, direcao}; usado pela janela e pelo formato Animação */
  async function converteDoc(tex, direcao, opcoes) { return post('artigo-beamer', { texto: tex, direcao, opcoes }); }
  T.converteDoc = converteDoc;
  function abaBeamer(c) {
    const tex = docTexto(), tipo = tipoDoc(tex), vaiBeamer = tipo !== 'beamer';
    const stem = (T.S.caminho || '').replace(/^.*[\\/]/, '').replace(/\.tex$/i, '') || 'documento';
    c.innerHTML = `<div class="nota">O documento aberto é ${tipo === 'beamer' ? 'uma <b>apresentação beamer</b>' : tipo === 'artigo' ? 'um <b>artigo</b>' : 'de classe desconhecida'}. Converte para o outro modelo mantendo macros, enunciados, fórmulas, figuras e referências; o original não é alterado.</div>
      <div class="row ferr-lin"><label>Direção <select id="fb-dir" class="campo"><option value="para_beamer" ${vaiBeamer ? 'selected' : ''}>Artigo → Beamer (slides)</option><option value="para_artigo" ${!vaiBeamer ? 'selected' : ''}>Beamer → Artigo</option></select></label></div>
      <div id="fb-op-b" class="fb-ops"><div class="row ferr-lin"><label>Tema <select id="fb-tema" class="campo"><option>Madrid</option><option>Berlin</option><option>CambridgeUS</option><option>Warsaw</option><option>Boadilla</option><option>Copenhagen</option><option>default</option></select></label>
        <label>Provas <select id="fb-provas" class="campo"><option value="quadro">cada prova num quadro</option><option value="omitir">omitir as provas</option></select></label>
        <label>Texto por quadro <input id="fb-cap" type="range" min="400" max="1600" step="100" value="900"></label></div>
        <div class="row ferr-lin"><label class="ck"><input id="fb-notas" type="checkbox"> rascunho da fala em \\note{…} (vira narração no vídeo de slides)</label><label class="ck"><input id="fb-sec" type="checkbox"> quadro de abertura em cada seção</label><label class="ck"><input id="fb-sum" type="checkbox" checked> sumário</label></div></div>
      <div id="fb-op-a" class="fb-ops" hidden><div class="row ferr-lin"><label>Títulos dos quadros <select id="fb-tit" class="campo"><option value="subsecao">subseções (\\subsection*)</option><option value="paragrafo">parágrafos (\\paragraph)</option><option value="nenhum">sem título</option></select></label>
        <label>Notas dos slides <select id="fb-nt" class="campo"><option value="texto">viram texto do artigo</option><option value="comentario">viram comentários %</option><option value="ignorar">ignorar</option></select></label></div></div>
      <div class="row"><button class="btn sm primary" id="fb-go">Converter</button><button class="btn sm" id="fb-cria" disabled title="Grava ao lado do arquivo atual e abre">Criar arquivo ao lado e abrir</button><button class="btn sm" id="fb-novo" disabled>Abrir como novo documento</button><button class="btn sm" id="fb-copia" disabled>Copiar</button></div>
      <div id="fb-res"></div>`;
    const dirSel = c.querySelector('#fb-dir'); let ultimo = null;
    const mostra = () => { const b = dirSel.value === 'para_beamer'; c.querySelector('#fb-op-b').hidden = !b; c.querySelector('#fb-op-a').hidden = b; }; dirSel.onchange = mostra; mostra();
    c.querySelector('#fb-go').onclick = async () => {
      const dir = dirSel.value, res = c.querySelector('#fb-res'); res.innerHTML = '<div class="nota">Convertendo…</div>';
      const op = dir === 'para_beamer' ? { tema: c.querySelector('#fb-tema').value, provas: c.querySelector('#fb-provas').value, capacidade: +c.querySelector('#fb-cap').value, notas: c.querySelector('#fb-notas').checked, secao_titulo: c.querySelector('#fb-sec').checked, sumario: c.querySelector('#fb-sum').checked }
        : { titulos: c.querySelector('#fb-tit').value, notas: c.querySelector('#fb-nt').value };
      const r = await converteDoc(tex, dir, op);
      if (!r.ok) { res.innerHTML = `<div class="ferr-vazio">${esc(r.erro || 'Erro')}</div>`; return; }
      ultimo = r; res.innerHTML = `<div class="ferr-sum"><span class="ferr-i">${r.quadros} ${dir === 'para_beamer' ? 'quadros' : 'blocos'} gerados</span>${(r.avisos || []).map(a => `<span class="ferr-a">⚠ ${esc(a)}</span>`).join('')}</div><textarea class="ferr-ta" rows="14" readonly spellcheck="false">${esc(r.texto)}</textarea>`;
      ['#fb-cria', '#fb-novo', '#fb-copia'].forEach(s => { c.querySelector(s).disabled = false; });
    };
    const sufixo = () => (dirSel.value === 'para_beamer' ? '_slides' : '_artigo');
    c.querySelector('#fb-novo').onclick = () => { if (ultimo) { T.novaGuia(ultimo.texto, { caminho: '', sujo: true }); T.aviso('Aberto como novo documento (ainda não salvo).', 3500); } };
    c.querySelector('#fb-copia').onclick = () => ultimo && copia(ultimo.texto);
    c.querySelector('#fb-cria').onclick = async () => {
      if (!ultimo) return; if (!T.S.caminho) return T.aviso('Salve o documento primeiro (a cópia vai ficar ao lado dele).', 4500);
      const cam = T.S.caminho.replace(/\.tex$/i, '') + sufixo() + '.tex';
      const r = await T.post('/api/salvar', { caminho: cam, texto: ultimo.texto, forcar: true }); if (r && r.erro) return T.aviso(r.erro, 5000);
      T.aviso('Criado: ' + cam.replace(/^.*[\\/]/, ''), 3500); if (T.pastas) T.pastas.atualiza(); T.abrirCaminho(cam);
    };
  }

  /* ---------------------------------------------------------------- WLean: dossiê de revisão + Lean */
  const wl = { aba: 'dossie', saida: null, modelos: null, timer: null, ver: 'markdown', codigo: '', ia: { modo: 'provar', job: null, texto: '' } };
  function abaWLean(c) {
    const pos = { dossie: 'Dossiê de revisão', ligacoes: '🕸 Ligações', lean: 'Verificar em Lean', ia: '🤖 IA', modelos: 'Modelos', inst: '⚙ Instalação' };
    clearTimeout(wl.timer);
    c.innerHTML = `<div class="nota"><b>WLean</b> — documentação para a checagem secundária e verificação formal. Tudo roda no seu computador; o Lean confere as provas, o WLean não decide nada sozinho.</div>
      <div class="row ferr-lin">${Object.entries(pos).map(([k, v]) => `<button class="btn sm ${wl.aba === k ? 'primary' : ''}" data-wl="${k}">${v}</button>`).join('')}</div><div id="wl-corpo"></div>`;
    c.querySelectorAll('[data-wl]').forEach(b => b.onclick = () => { wl.aba = b.dataset.wl; abaWLean(c); });
    ({ dossie: wlDossie, ligacoes: cx => window.WLeanExtras.ligacoes(cx, T, { docTexto, copia, salvaAoLado }), lean: wlLean, ia: wlIA, modelos: wlModelos, inst: wlInst })[wl.aba](c.querySelector('#wl-corpo'), c);
  }
  const salvaAoLado = async (sufixo, texto) => {
    if (!T.S.caminho) return T.aviso('Salve o documento primeiro: o arquivo vai ficar ao lado dele.', 4500);
    const cam = T.S.caminho.replace(/\.tex$/i, '') + sufixo;
    const r = await T.post('/api/salvar', { caminho: cam, texto, forcar: true }); if (r && r.erro) return T.aviso(r.erro, 5000);
    if (T.pastas) T.pastas.atualiza(); T.aviso('Criado: ' + cam.replace(/^.*[\\/]/, ''), 3500);
  };
  function wlDossie(c, raiz) {
    c.innerHTML = `<div class="row ferr-lin"><label class="ck"><input id="wl-contas" type="checkbox"> conferir as contas com SymPy (mais lento)</label><label class="ck"><input id="wl-fonte" type="checkbox"> incluir o .tex inteiro no prompt de IA</label><label class="ck" title="Resultados em que enunciado e prova são só contas, todas provadas simbolicamente, saem do esqueleto Lean e o prompt pede à IA que não os revise"><input id="wl-hib" type="checkbox" ${T.opc && T.opc.wlHibrido === false ? '' : 'checked'}> ∑ híbrido (SymPy dispensa Lean e IA)</label></div>
      <div class="row"><button class="btn sm primary" id="wl-go">Gerar dossiê</button></div><div id="wl-res"></div>`;
    const mostra = () => {
      const r = wl.saida, res = c.querySelector('#wl-res'); if (!r) return;
      const s = r.resumo, abas = [['markdown', 'Dossiê (.md)', '_dossie.md'], ['tex', 'Dossiê (.tex)', '_dossie.tex'], ['lean', 'Esqueleto Lean', '_esqueleto.lean'], ['prompt', 'Prompt para IA', null]];
      res.innerHTML = `<div class="ferr-sum"><span class="ferr-i">${s.resultados} resultados</span>${s.sympy ? `<span class="ferr-i">∑ ${s.sympy} resolvido(s) só com SymPy</span>` : ''}<span class="${s.sem_prova ? 'ferr-a' : 'ferr-i'}">${s.sem_prova} sem prova</span><span class="${s.risco_alto ? 'ferr-a' : 'ferr-i'}">${s.risco_alto} de risco alto</span><span class="ferr-i">${s.lacunas} pontos a verificar</span>${s.ciclos ? `<span class="ferr-a">${s.ciclos} ciclos</span>` : ''}</div>
        ${(r.itens || []).length ? `<details class="wl-itens" ${wl.itensAbertos ? 'open' : ''}><summary>Resultados do documento (${r.itens.length}): formalizar um a um com a IA</summary>${r.itens.map((x, k) => `<div class="wl-it"><b>${esc(x.numero)}</b>${x.titulo ? ' (' + esc(x.titulo) + ')' : ''} <span class="dim">linha ${x.linha}${x.rotulo ? ' · ' + esc(x.rotulo) : ''}</span> ${x.sympy ? '<span class="ferr-i small">∑ só SymPy</span>' : ''} <button class="btn sm" data-ia="formalizar" data-k="${k}" title="A IA escreve o enunciado em Lean e o Lean confere se compila (pede confirmação antes de enviar)">✍ Formalizar</button><button class="btn sm" data-ia="provar" data-k="${k}" title="Formaliza o enunciado e depois pede a prova, usando a demonstração do texto como guia; o Lean confere (pede confirmação antes de enviar)">🧩 Formalizar e provar</button><div class="wl-ia-item" data-slot="${k}"></div></div>`).join('')}</details>` : ''}
        <div class="row ferr-lin">${abas.map(([k, n]) => `<button class="btn sm ${wl.ver === k ? 'primary' : ''}" data-ver="${k}">${n}</button>`).join('')}</div>
        <textarea class="ferr-ta" rows="16" readonly spellcheck="false">${esc(r[wl.ver])}</textarea>
        <div class="row"><button class="btn sm" id="wl-cp">Copiar</button>${abas.find(a => a[0] === wl.ver)[2] ? '<button class="btn sm" id="wl-sv">Salvar ao lado do documento</button>' : ''}${wl.ver === 'lean' ? '<button class="btn sm" id="wl-vl">Verificar no Lean</button>' : ''}</div>`;
      const det = res.querySelector('.wl-itens'); if (det) det.ontoggle = () => { wl.itensAbertos = det.open; };
      window.WLeanExtras.iaNosItens(res, r.itens || [], T, { copia, salvaAoLado, docTexto, verificador: cod => { wl.codigo = cod; wl.aba = 'lean'; abaWLean(raiz); }, configurar: () => { wl.aba = 'ia'; abaWLean(raiz); } });
      res.querySelectorAll('[data-ver]').forEach(b => b.onclick = () => { wl.ver = b.dataset.ver; mostra(); });
      res.querySelector('#wl-cp').onclick = () => copia(r[wl.ver]);
      const sv = res.querySelector('#wl-sv'); if (sv) sv.onclick = () => salvaAoLado(abas.find(a => a[0] === wl.ver)[2], r[wl.ver]);
      const vl = res.querySelector('#wl-vl'); if (vl) vl.onclick = () => { wl.codigo = r.lean; wl.aba = 'lean'; abaWLean(raiz); };
    };
    c.querySelector('#wl-hib').onchange = ev => { if (T.opc) { T.opc.wlHibrido = ev.target.checked; T.salvaOpc && T.salvaOpc(); } };
    c.querySelector('#wl-go').onclick = async () => {
      const res = c.querySelector('#wl-res'); res.innerHTML = '<div class="nota">Analisando o documento…</div>';
      const r = await T.post('/api/wlean/dossie', { texto: docTexto(), caminho: T.S.caminho || '', opcoes: { contas: c.querySelector('#wl-contas').checked, fonte_no_prompt: c.querySelector('#wl-fonte').checked, hibrido: c.querySelector('#wl-hib').checked } });
      if (!r.ok) { res.innerHTML = `<div class="ferr-vazio">${esc(r.erro || 'Erro')}</div>`; return; }
      wl.saida = r; mostra();
    };
    mostra();
  }
  function wlLean(c, raiz) {
    c.innerHTML = `<div id="wl-est" class="nota">Verificando a instalação…</div>
      <textarea id="wl-cod" class="ferr-ta" rows="14" spellcheck="false" placeholder="Código Lean 4 (ou use a aba Modelos / o esqueleto do dossiê)"></textarea>
      <div class="row"><button class="btn sm primary" id="wl-ver">Verificar</button><button class="btn sm" id="wl-tf" title="Troca o primeiro sorry por cada tática automática do Lean (simp, omega, norm_num, linarith, aesop, exact?…) e mostra as que fecham a meta">Tentar fechar o sorry</button><button class="btn sm" id="wl-ia" title="Pede a uma IA (API ou modelo local) para escrever a prova; o Lean confere">🤖 Provar com IA</button><button class="btn sm" id="wl-lt" title="Escreve um rascunho em LaTeX que explica a demonstração, a partir do que o próprio Lean lê. Para revisar à mão ou com IA">📝 Lean → LaTeX</button></div><div id="wl-out"></div><div id="wl-ltr"></div>`;
    const cod = c.querySelector('#wl-cod'); cod.value = wl.codigo || '';
    cod.oninput = () => { wl.codigo = cod.value; };
    const est = async () => {
      const e = await T.post('/api/wlean/estado', {}); const box = c.querySelector('#wl-est'); if (!box || !box.isConnected) return;
      box.innerHTML = e.instalado ? `✓ ${esc(e.versao)} <span class="dim">· Mathlib ${e.mathlib ? 'instalado' : 'não instalado'}</span>${e.mathlib_instalando ? ' · ⏳ instalando o Mathlib…' : ''}` : `O Lean não está instalado. Use a aba <b>⚙ Instalação</b>.`;
      clearTimeout(wl.timer); if (e.mathlib_instalando) wl.timer = setTimeout(est, 4000);
    };
    est();
    c.querySelector('#wl-ia').onclick = () => { wl.aba = 'ia'; wl.ia.modo = 'provar'; abaWLean(raiz); };
    const lt = window.WLeanExtras.leanTex(c.querySelector('#wl-ltr'), () => cod.value, T, { copia, salvaAoLado });
    lt.mostra();
    c.querySelector('#wl-lt').onclick = lt.converte;
    c.querySelector('#wl-tf').onclick = async () => {
      const out = c.querySelector('#wl-out'); out.innerHTML = '<div class="nota">Testando as táticas automáticas (pode levar alguns minutos com o Mathlib)…</div>';
      const r = await T.post('/api/wlean/tentar-fechar', { codigo: cod.value, indice: 0 });
      if (!r.ok) { out.innerHTML = `<div class="ferr-vazio">${esc(r.erro)}</div>`; return; }
      const bons = r.candidatas.filter(x => x.ok);
      out.innerHTML = `<div class="ferr-sum"><span class="${bons.length ? 'ferr-i' : 'ferr-a'}">${bons.length ? '✓ ' + bons.length + ' tática(s) fecham a meta' : 'nenhuma tática automática fechou a meta'}</span><span class="nota">${r.candidatas.length} testadas · ${r.total_sorry} sorry no código</span></div>`
        + bons.map((x, k) => `<div class="wl-it"><code>${esc(x.dica || x.tatica)}</code> <button class="btn sm" data-ap="${k}">Aplicar no lugar do sorry</button></div>`).join('')
        + (bons.length ? '' : `<div class="nota">Dica: divida a prova em passos menores (<code>have</code>) ou use <b>🤖 Provar com IA</b>.</div>`);
      out.querySelectorAll('[data-ap]').forEach(b => b.onclick = () => {
        const x = bons[+b.dataset.ap], tat = x.dica || x.tatica, m = [...cod.value.matchAll(/\bsorry\b/g)].filter(mm => !/--/.test(cod.value.slice(cod.value.lastIndexOf('\n', mm.index) + 1, mm.index)))[r.indice];
        if (m) { cod.value = cod.value.slice(0, m.index) + tat + cod.value.slice(m.index + 5); wl.codigo = cod.value; T.aviso('Aplicado: ' + tat, 2500); }
      });
    };
    c.querySelector('#wl-ver').onclick = async () => {
      const out = c.querySelector('#wl-out'); out.innerHTML = '<div class="nota">Rodando o Lean…</div>';
      const r = await T.post('/api/wlean/verificar', { codigo: cod.value });
      if (!r.ok) { out.innerHTML = `<div class="ferr-vazio">${esc(r.erro)}</div>`; return; }
      out.innerHTML = `<div class="ferr-sum"><span class="${r.erros || r.sorries ? 'ferr-a' : 'ferr-i'}">${r.erros ? r.erros + ' erro(s)' : r.sorries ? 'sem erros, mas com sorry (prova incompleta)' : '✓ verificado pelo Lean'}</span></div>` +
        r.itens.map(i => `<div class="wl-it"><b>l. ${i.linha}:${i.coluna}</b> ${esc(i.nivel)} — <span style="white-space:pre-wrap">${esc(i.msg)}</span></div>`).join('');
    };
  }

  /* ---- IA: provar, formalizar e explicar erros (API na nuvem ou modelo local); o Lean sempre confere */
  const fmtBytes = n => n > 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n > 1e6 ? (n / 1e6).toFixed(0) + ' MB' : n > 1e3 ? (n / 1e3).toFixed(0) + ' KB' : n + ' B';
  async function wlIA(c, raiz) {
    const cfg0 = await T.post('/api/wlean/ia-config', {});
    const cfg = cfg0.config, presets = cfg0.presets, ia = wl.ia;
    const pronto = !!(cfg.modelo && cfg.base_url && (cfg.tem_chave || (presets.find(p => p.id === cfg.preset) || {}).chave === false));
    c.innerHTML = `<div class="nota"><b>IA + Lean:</b> a IA escreve a prova, o <b>Lean confere</b> (sem erro, sem <code>sorry</code>, sem axiomas extras). Se o Lean achar erros, eles voltam para a IA, até ${cfg.max_iter} tentativas.
        <b>Privacidade:</b> com a API na nuvem o código/enunciado vai para o serviço escolhido; com modelo local (Ollama, LM Studio…) nada sai do computador.</div>
      <details class="wl-cfg" ${pronto ? '' : 'open'}><summary>⚙ Configuração da IA ${pronto ? '<span class="dim">— ' + esc((presets.find(p => p.id === cfg.preset) || {}).nome || cfg.preset) + ' · ' + esc(cfg.modelo) + '</span>' : '<span class="ferr-a">— falta configurar</span>'}</summary>
        <div class="row ferr-lin"><label>Provedor <select id="ia-pre" class="campo">${presets.map(p => `<option value="${p.id}" ${p.id === cfg.preset ? 'selected' : ''}>${esc(p.nome)}</option>`).join('')}</select></label></div>
        <div class="row ferr-lin"><label>Endereço <input id="ia-url" class="campo" size="34" value="${esc(cfg.base_url)}"></label><label>Modelo <input id="ia-mod" class="campo" size="22" list="ia-mods" value="${esc(cfg.modelo)}" placeholder="nome do modelo"><datalist id="ia-mods"></datalist></label><button class="btn sm" id="ia-lm" title="Pergunta ao serviço quais modelos existem">Listar modelos</button></div>
        <div class="row ferr-lin" id="ia-linha-chave"><label>Chave da API <input id="ia-chave" class="campo" type="password" size="30" autocomplete="off" value="${esc(cfg.tem_chave ? cfg.chave_mascarada : '')}" placeholder="sk-…"></label>${cfg.tem_chave ? '<button class="btn sm" id="ia-ac">Apagar chave</button>' : ''}<span class="nota">fica só em <code>dados/wlean/ia.json</code> neste computador (ou nas variáveis ANTHROPIC_API_KEY / OPENAI_API_KEY)</span></div>
        <div class="row ferr-lin"><label>Temperatura <input id="ia-temp" class="campo" size="3" value="${cfg.temperatura}"></label><label>Tentativas <input id="ia-it" class="campo" size="2" value="${cfg.max_iter}"></label><label>Máx. tokens <input id="ia-tok" class="campo" size="5" value="${cfg.max_tokens}"></label>
          <label class="ck" title="Depois de cada resposta, troca os sorry que sobrarem por táticas automáticas (grátis e rápido)"><input id="ia-tat" type="checkbox" ${cfg.taticas ? 'checked' : ''}> táticas automáticas nos sorry</label></div>
        <div class="row"><button class="btn sm primary" id="ia-sv">Salvar</button><button class="btn sm" id="ia-ts">Testar conexão</button><span id="ia-tst" class="nota"></span></div>
        <div class="nota">Local: ligue o servidor (ex.: <code>ollama serve</code>), escolha o provedor “Ollama” ou “LM Studio” e o nome do modelo baixado. Modelos pequenos provam pouco; para provas difíceis, modelos grandes ou a API rendem mais.</div></details>
      <div class="row ferr-lin">${[['provar', '🧩 Provar'], ['formalizar', '✍ Formalizar (LaTeX → Lean)'], ['explicar', '💬 Explicar os erros']].map(([k, n]) => `<button class="btn sm ${ia.modo === k ? 'primary' : ''}" data-im="${k}">${n}</button>`).join('')}</div>
      <div id="ia-ent"></div><div class="row ferr-lin"><label style="flex:1">Instrução extra (opcional) <input id="ia-ins" class="campo" style="width:100%" placeholder="ex.: use indução; prefira omega; não use Mathlib"></label></div>
      <div class="row"><button class="btn sm primary" id="ia-go">Começar</button><button class="btn sm" id="ia-cn" hidden>Cancelar</button></div><div id="ia-prog"></div><div id="ia-res"></div>`;
    const q = s => c.querySelector(s);
    // ---- configuração
    const pegaCfg = () => ({ preset: q('#ia-pre').value, tipo: (presets.find(p => p.id === q('#ia-pre').value) || {}).tipo || 'openai', base_url: q('#ia-url').value.trim(), modelo: q('#ia-mod').value.trim(), chave: q('#ia-chave').value, temperatura: +q('#ia-temp').value, max_iter: +q('#ia-it').value, max_tokens: +q('#ia-tok').value, taticas: q('#ia-tat').checked });
    q('#ia-pre').onchange = () => { const p = presets.find(x => x.id === q('#ia-pre').value); q('#ia-url').value = p.base_url; if (p.modelo) q('#ia-mod').value = p.modelo; q('#ia-linha-chave').style.display = p.local ? 'none' : ''; };
    q('#ia-pre').onchange(); q('#ia-url').value = cfg.base_url; q('#ia-mod').value = cfg.modelo;
    q('#ia-sv').onclick = async () => { const r = await T.post('/api/wlean/ia-config', { salvar: pegaCfg() }); T.aviso(r.ok ? 'Configuração salva.' : 'Não consegui salvar.', 2500); if (r.ok) wlIA(c, raiz); };
    q('#ia-ts').onclick = async () => { q('#ia-tst').textContent = 'testando…'; const r = await T.post('/api/wlean/ia-testar', { config: pegaCfg() }); q('#ia-tst').innerHTML = r.ok ? `<span class="ferr-i">✓ conectou (${r.segundos}s)</span>` : `<span class="ferr-a">${esc(r.erro)}</span>`; };
    q('#ia-lm').onclick = async () => { const r = await T.post('/api/wlean/ia-modelos', { config: pegaCfg() }); if (!r.ok) { q('#ia-tst').innerHTML = `<span class="ferr-a">${esc(r.erro)}</span>`; return; } q('#ia-mods').innerHTML = r.modelos.map(m => `<option value="${esc(m)}">`).join(''); q('#ia-tst').textContent = r.modelos.length + ' modelo(s): clique no campo Modelo para escolher.'; };
    const ac = q('#ia-ac'); if (ac) ac.onclick = async () => { await T.post('/api/wlean/ia-config', { salvar: { apagar_chave: true } }); wlIA(c, raiz); };
    // ---- entrada por modo
    const ent = q('#ia-ent');
    const desenhaEnt = () => {
      c.querySelectorAll('[data-im]').forEach(b => b.classList.toggle('primary', b.dataset.im === ia.modo));
      if (ia.modo === 'formalizar') {
        ent.innerHTML = '<textarea id="ia-txt" class="ferr-ta" rows="7" spellcheck="false" placeholder="Enunciado em LaTeX ou em português (ex.: Seja (a_n) uma sequência de Cauchy em R; então (a_n) converge.)"></textarea><div class="row ferr-lin"><button class="btn sm" id="ia-sel">Usar o trecho selecionado do documento</button><label class="ck" title="Se o enunciado for só conta, o SymPy resolve e nem a IA nem o Lean são chamados (só sem instrução extra)"><input type="checkbox" id="ia-hibw"> ∑ híbrido: conta pura fica no SymPy</label></div>';
        const hb = ent.querySelector('#ia-hibw'); hb.checked = !(T.opc && T.opc.wlHibrido === false); hb.onchange = () => { if (T.opc) { T.opc.wlHibrido = hb.checked; T.salvaOpc && T.salvaOpc(); } };
        const t = ent.querySelector('#ia-txt'); t.value = ia.texto || ''; t.oninput = () => { ia.texto = t.value; };
        ent.querySelector('#ia-sel').onclick = () => { t.value = selecaoAtual() || ''; ia.texto = t.value; if (!t.value) T.aviso('Selecione um enunciado no documento (guia TeX).', 3500); };
      } else {
        ent.innerHTML = `<div class="nota">${ia.modo === 'provar' ? 'Código Lean com o enunciado e <code>sorry</code> onde falta a prova.' : 'Código Lean a explicar (os erros vêm do próprio Lean).'} É o mesmo editor da aba “Verificar”.</div><textarea id="ia-cod" class="ferr-ta" rows="9" spellcheck="false" placeholder="theorem exemplo (a b : Nat) : a + b = b + a := by\n  sorry"></textarea>`;
        const t = ent.querySelector('#ia-cod'); t.value = wl.codigo || ''; t.oninput = () => { wl.codigo = t.value; };
      }
    };
    c.querySelectorAll('[data-im]').forEach(b => b.onclick = () => { ia.modo = b.dataset.im; desenhaEnt(); q('#ia-res').innerHTML = ''; });
    desenhaEnt();
    // ---- execução e andamento
    const mostra = r => {
      const prog = q('#ia-prog'), res = q('#ia-res'); if (!prog || !prog.isConnected) return;
      prog.innerHTML = `<div class="nota">${r.estado === 'rodando' ? '⏳ ' : ''}${esc(r.atual)} <span class="dim">(${r.segundos}s)</span></div>` + r.passos.map(p => `<div class="wl-it"><span class="dim">${p.t}s</span> ${esc(p.titulo)}${p.itens && p.itens.length ? '<div class="nota" style="white-space:pre-wrap">' + esc(p.itens.slice(0, 3).map(i => 'l.' + i.linha + ' ' + i.msg.slice(0, 200)).join('\n')) + '</div>' : ''}</div>`).join('');
      q('#ia-cn').hidden = r.estado !== 'rodando'; q('#ia-go').disabled = r.estado === 'rodando';
      if (r.estado === 'rodando') return;
      ia.job = null;
      if (r.estado === 'falhou') { res.innerHTML = `<div class="ferr-vazio">${esc(r.erro || 'Falhou.')}</div>`; return; }
      if (r.estado === 'cancelado') { res.innerHTML = '<div class="nota">Cancelado.</div>'; return; }
      const x = r.resultado || {};
      if (x.sympy) { res.innerHTML = `<div class="ferr-sum"><span class="${x.decisao === 'sympy' ? 'ferr-i' : 'ferr-a'}">∑ Só com SymPy: sem IA e sem Lean</span></div><div class="wl-it" style="white-space:pre-wrap">${esc(x.texto)}</div><div class="nota">Para formalizar em Lean mesmo assim, desmarque o híbrido e comece de novo.</div>`; return; }
      if (x.texto !== undefined) { res.innerHTML = `<div class="ferr-sum"><span class="ferr-i">Explicação</span></div><div class="wl-it" style="white-space:pre-wrap">${esc(x.texto)}</div>`; return; }
      res.innerHTML = `<div class="ferr-sum"><span class="${x.verificado ? 'ferr-i' : 'ferr-a'}">${x.verificado ? '✓ verificado pelo Lean' : r.estado === 'ok' ? '✓ compila' : 'não consegui provar'}</span><span class="nota">${x.tentativas} tentativa(s)</span></div>${x.nota ? '<div class="nota">' + esc(x.nota) + '</div>' : ''}
        <textarea class="ferr-ta" rows="12" readonly spellcheck="false">${esc(x.codigo || '')}</textarea>
        <div class="row"><button class="btn sm primary" data-r="usa">Levar para o verificador</button><button class="btn sm" data-r="sv">Salvar ao lado do documento</button><button class="btn sm" data-r="cp">Copiar</button></div>`;
      res.querySelector('[data-r=usa]').onclick = () => { wl.codigo = x.codigo; wl.aba = 'lean'; abaWLean(raiz); };
      res.querySelector('[data-r=sv]').onclick = () => salvaAoLado(ia.modo === 'formalizar' ? '_enunciado.lean' : '_prova.lean', x.codigo);
      res.querySelector('[data-r=cp]').onclick = () => copia(x.codigo);
    };
    const acompanha = async () => {
      if (!ia.job || !c.isConnected) return;
      const r = await T.post('/api/wlean/ia-status', { id: ia.job }); if (!r.ok) { ia.job = null; return; }
      mostra(r); if (r.estado === 'rodando') { clearTimeout(wl.timer); wl.timer = setTimeout(acompanha, 1500); }
    };
    q('#ia-go').onclick = async () => {
      q('#ia-res').innerHTML = ''; q('#ia-prog').innerHTML = '<div class="nota">Começando…</div>';
      const r = await T.post('/api/wlean/ia-iniciar', { modo: ia.modo, codigo: wl.codigo || '', texto: ia.texto || '', instrucao: q('#ia-ins').value, hibrido: !(T.opc && T.opc.wlHibrido === false), contexto: docTexto().split('\\begin{document}')[0] });
      if (!r.ok) { q('#ia-prog').innerHTML = `<div class="ferr-vazio">${esc(r.erro)}</div>`; return; }
      ia.job = r.id; acompanha();
    };
    q('#ia-cn').onclick = async () => { if (ia.job) await T.post('/api/wlean/ia-cancelar', { id: ia.job }); };
    if (ia.job) acompanha();
  }

  /* ---- instalação: Lean, Mathlib, espaço em disco e remoção */
  async function wlInst(c, raiz) {
    c.innerHTML = '<div class="nota">Verificando…</div>';
    const e = await T.post('/api/wlean/estado', {});
    const lin = (ok, nome, det) => `<div class="wl-it"><b>${ok ? '✓' : '○'} ${nome}</b> <span class="dim">${det}</span></div>`;
    c.innerHTML = `<div class="nota">Tudo fica na pasta <code>dados/wlean</code> do WTeX e roda só na CPU (sem GPU). Dá para remover quando não precisar mais.</div>
      ${lin(e.instalado, 'Lean 4', e.instalado ? esc(e.versao) : (e.baixando ? '⏳ ' + esc(e.msg) + ' (' + e.segundos + 's)' : 'não instalado'))}
      ${lin(e.mathlib, 'Mathlib', e.mathlib ? 'instalada' : e.mathlib_instalando ? '⏳ ' + esc(e.mathlib_etapa || '') + ' — ' + Math.floor(e.mathlib_segundos / 60) + ' min' : 'não instalada (álgebra, análise, reais… alguns GB)')}
      ${e.mathlib_instalando ? `<div class="nota"><code style="font-size:.75rem">${esc(e.mathlib_msg || '')}</code></div>` : ''}${e.erro ? `<div class="ferr-vazio">${esc(e.erro)}</div>` : ''}${e.mathlib_erro ? `<div class="ferr-vazio"><b>Mathlib:</b> ${esc(e.mathlib_erro)}</div>` : ''}
      ${!e.git ? '<div class="ferr-aviso">O Git não foi encontrado: ele é necessário para baixar o Mathlib (git-scm.com).</div>' : ''}
      <div class="row ferr-lin"><button class="btn sm primary" id="wi-lean" ${e.instalado || e.baixando ? 'hidden' : ''}>Instalar Lean</button><button class="btn sm primary" id="wi-ml" ${!e.instalado || e.mathlib || e.mathlib_instalando ? 'hidden' : ''}>Instalar Mathlib</button></div>
      <div class="mt" style="margin-top:10px"><b>Espaço em disco e remoção</b></div>
      <div class="row ferr-lin"><button class="btn sm" id="wi-tam">Calcular o espaço usado</button><span id="wi-tt" class="nota"></span></div>
      <div class="row ferr-lin"><button class="btn sm" id="wi-rml" ${e.mathlib ? '' : 'disabled'}>Remover só o Mathlib</button><button class="btn sm" id="wi-rle" ${e.instalado ? '' : 'disabled'}>Remover o Lean e o Mathlib</button></div><div id="wi-res"></div>`;
    const q = s => c.querySelector(s);
    const refaz = () => { clearTimeout(wl.timer); wl.timer = setTimeout(() => { if (c.isConnected) wlInst(c, raiz); }, 4000); };
    if (e.baixando || e.mathlib_instalando) refaz();
    q('#wi-lean').onclick = async () => { await T.post('/api/wlean/instalar', {}); wlInst(c, raiz); };
    q('#wi-ml').onclick = async () => { if (!confirm('Instalar o Mathlib?\n\nSão alguns GB de download e de disco (a biblioteca já compilada) e leva vários minutos. Roda em segundo plano.')) return; await T.post('/api/wlean/mathlib-instalar', {}); wlInst(c, raiz); };
    q('#wi-tam').onclick = async () => { q('#wi-tt').textContent = 'calculando (pode levar um minuto)…'; const r = await T.post('/api/wlean/tamanhos', {}); q('#wi-tt').textContent = `Lean: ${fmtBytes(r.lean)} · Mathlib: ${fmtBytes(r.mathlib)}`; };
    const remove = async (o, txt) => { if (!confirm(txt + '\n\nIsso apaga arquivos de dados/wlean (a configuração da IA é mantida). Pode reinstalar depois.')) return; q('#wi-res').innerHTML = '<div class="nota">Removendo…</div>'; const r = await T.post('/api/wlean/remover', { o_que: o }); q('#wi-res').innerHTML = r.ok ? `<div class="ferr-it ok"><span class="ferr-ic">✓</span><span>Removido. Espaço liberado: ${fmtBytes(r.liberado)}.</span></div>` : `<div class="ferr-vazio">${esc(r.erro)}</div>`; if (r.ok) setTimeout(() => wlInst(c, raiz), 1500); };
    q('#wi-rml').onclick = () => remove('mathlib', 'Remover o Mathlib?');
    q('#wi-rle').onclick = () => remove('lean', 'Remover o Lean e o Mathlib?');
  }

  async function wlModelos(c, raiz) {
    if (!wl.modelos) { c.innerHTML = '<div class="nota">Carregando…</div>'; const r = await T.post('/api/wlean/modelos', {}); wl.modelos = r.modelos || []; }
    c.innerHTML = '<div class="nota">Modelos <b>Núcleo</b> rodam já com o Lean instalado (verificados). Os de <b>Mathlib</b> precisam da biblioteca Mathlib (botão “Instalar Mathlib” em Verificar em Lean).</div>' +
      wl.modelos.map(m => `<div class="wl-it"><b>${esc(m.titulo)}</b> <span class="dim">${esc(m.area)}</span> — ${esc(m.desc)} <button class="btn sm" data-m="${m.id}">Abrir no verificador</button></div>`).join('');
    c.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { wl.codigo = wl.modelos.find(m => m.id === b.dataset.m).codigo; wl.aba = 'lean'; abaWLean(raiz); });
  }

  /* ---------------------------------------------------------------- Revisar */
  const NIVEL = { erro: '✖', aviso: '⚠', info: 'ℹ' };
  function abaRevisar(c) {
    c.innerHTML = '<div class="row"><button class="btn sm primary" data-r="rodar">Revisar documento</button><span class="nota">referências, citações, .bib, figuras, enunciados, notação e estilo; só lê o arquivo, não altera nada</span></div><div class="ferr-res"><div class="nota">Revisando…</div></div>';
    const box = c.querySelector('.ferr-res');
    const roda = async () => {
      box.innerHTML = '<div class="nota">Revisando…</div>';
      let r; try { r = await post('revisar', { texto: docTexto(), caminho: T.S.caminho || '' }); } catch (e) { box.innerHTML = `<div class="ferr-vazio">${esc(e.message)}</div>`; return; }
      revisaoFeita = r; desenhaRevisao(box, r);
    };
    c.querySelector('[data-r=rodar]').onclick = roda;
    roda();
  }
  function lista(itens, vazio) {
    if (!itens.length) return `<div class="nota">${vazio}</div>`;
    return itens.map(p => `<div class="ferr-it ${p.nivel}"><span class="ferr-ic">${NIVEL[p.nivel] || '•'}</span>${btnLinha(p)}<span>${esc(p.msg)}</span></div>`).join('');
  }
  function desenhaRevisao(box, r) {
    const e = r.estatisticas, res = r.resumo;
    const est = [['Palavras', e.palavras], ['Equações', e.equacoes], ['Fórmulas no texto', e.formulas_no_texto], ['Figuras', e.figuras], ['Tabelas', e.tabelas], ['Seções', e.secoes], ['Subseções', e.subsecoes],
      ['Demonstrações', e.demonstracoes], ['Rótulos', e.rotulos], ['Citações', e.citacoes], ['Obras citadas', e.obras_citadas], ['Entradas no .bib', e.entradas_bib], ['Linhas', e.linhas]];
    const enun = Object.entries(e.enunciados || {}).map(([k, v]) => `${k}: ${v}`).join(' · ');
    let h = (r.projeto ? `<div class="nota">Projeto de vários arquivos: ${r.arquivos.length} arquivos analisados juntos (${r.arquivos.map(a => esc(a.split(/[\\/]/).pop())).join(', ')}).</div>` : '') + `<div class="ferr-sum"><span class="ferr-e">✖ ${res.erros} erros</span><span class="ferr-a">⚠ ${res.avisos} avisos</span><span class="ferr-i">ℹ ${res.infos} informações</span></div>`;
    h += '<h4>Referências, citações, .bib e arquivos</h4>' + lista(r.problemas.filter(p => p.tipo !== 'prova'), '✓ Nada de errado encontrado.');
    h += '<h4>Enunciados e demonstrações</h4>';
    if (!r.teoremas.length) h += '<div class="nota">Nenhum enunciado (teorema, lema, definição…) encontrado.</div>';
    else h += '<div class="ferr-teo">' + r.teoremas.map(t => {
      const sinal = !t.precisa_demonstracao ? '·' : t.tem_demonstracao ? '✓' : '⚠', semProva = t.precisa_demonstracao && !t.tem_demonstracao;
      const cl = !t.precisa_demonstracao ? '' : t.tem_demonstracao ? 'ok' : 'falta';
      return `<div class="ferr-it ${cl}"><span class="ferr-ic"${semProva ? ' title="Não tem demonstração"' : ''}>${sinal}</span>${btnLinha(t)}<span><b>${esc(t.tipo)}</b>${t.titulo ? ' (' + esc(t.titulo) + ')' : ''}${t.rotulo ? ' <code>' + esc(t.rotulo) + '</code>' : ''}${semProva ? ' <span class="ferr-sp">não tem demonstração</span>' : ''}`
        + (t.depende_de.length ? ` — usa: ${t.depende_de.map(x => '<code>' + esc(x) + '</code>').join(' ')}` : '') + (t.usado_por.length ? ` — usado por: ${t.usado_por.map(x => '<code>' + esc(x) + '</code>').join(' ')}` : '') + '</span></div>';
    }).join('') + '</div>';
    h += '<h4>Notação</h4>' + lista(r.notacao, '✓ Notação consistente.');
    h += '<h4>Estilo</h4>' + lista(r.estilo, '✓ Nada a apontar.');
    h += '<h4>Números do documento</h4><div class="ferr-grade">' + est.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('') + '</div>' + (enun ? `<div class="nota">Enunciados: ${esc(enun)}</div>` : '');
    if (r.secoes.length) h += '<table class="ferr-tab"><tr><th>Seção</th><th>linha</th><th>palavras</th><th>equações</th><th>fig.</th><th>tab.</th></tr>' + r.secoes.map(s => `<tr><td style="padding-left:${(s.nivel - 2) * 14}px">${esc(s.titulo)}</td><td>${s.linha}</td><td>${s.palavras}</td><td>${s.equacoes}</td><td>${s.figuras}</td><td>${s.tabelas}</td></tr>`).join('') + '</table>';
    box.innerHTML = h;
  }

  /* ---------------------------------------------------------------- Calcular */
  const OPS_CALC = [
    ['Álgebra', [['simplificar', 'Simplificar'], ['expandir', 'Expandir'], ['fatorar', 'Fatorar'], ['cancelar', 'Cancelar frações'], ['fracoes_parciais', 'Frações parciais'], ['trigsimp', 'Simplificar trigonometria'], ['divisao', 'Divisão de polinômios'], ['mdc', 'MDC e MMC'], ['complexo', 'Número complexo (use i)']]],
    ['Equações', [['resolver', 'Resolver (= 0)'], ['sistema', 'Sistema de equações'], ['desigualdade', 'Desigualdade'], ['edo', 'Equação diferencial (EDO)']]],
    ['Cálculo', [['derivar', 'Derivar'], ['implicita', 'Derivada implícita'], ['gradiente', 'Gradiente'], ['hessiana', 'Hessiana'], ['limite', 'Limite'], ['integrar', 'Integral indefinida'], ['integral_definida', 'Integral definida / imprópria'], ['integral_multipla', 'Integral dupla / tripla'], ['serie', 'Série de Taylor']]],
    ['Séries e somas', [['soma', 'Somatório'], ['convergencia', 'Convergência de série'], ['fourier', 'Série de Fourier'], ['laplace', 'Transformada de Laplace'], ['laplace_inversa', 'Laplace inversa']]],
    ['Matrizes', [['det', 'Determinante'], ['inversa', 'Inversa'], ['transposta', 'Transposta'], ['posto', 'Posto'], ['autovalores', 'Autovalores e autovetores']]],
    ['Numérico', [['numerico', 'Valor numérico (variáveis = 1)']]]
  ];
  const DICA_CALC = {
    sistema: 'uma equação por linha, ex.:\nx + y = 3\n2x - y = 0   (também vale \\begin{cases}…\\end{cases})',
    desigualdade: 'ex.: \\frac{x-1}{x+2} \\ge 0',
    edo: "ex.: y' + 2y = x     ou     y'' - 3y' + 2y = 0     ou     \\frac{dy}{dx} = xy",
    implicita: 'ex.: x^2 + y^2 = 25',
    gradiente: 'ex.: x^2 y + y^3',
    hessiana: 'ex.: x^2 y + y^3',
    integral_multipla: 'ex.: x y     (limites no campo ao lado, de dentro para fora: y:0,x ; x:0,1)',
    soma: 'termo geral em k, ex.: k^2   (limites ao lado; use \\infty para infinito)',
    convergencia: 'termo geral em k, ex.: \\frac{(-1)^k}{k}',
    det: '\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}', inversa: '\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}', transposta: '\\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}', posto: '\\begin{pmatrix} 1 & 2 \\\\ 2 & 4 \\end{pmatrix}', autovalores: '\\begin{pmatrix} 2 & 1 \\\\ 1 & 2 \\end{pmatrix}',
    fourier: 'f(x) em (−L, L), ex.: x^2   (L no campo ao lado)', laplace: 'f(t), ex.: 3t^2 + e^{2t} - \\sin t', laplace_inversa: 'F(s), ex.: \\frac{s+3}{(s-1)(s+2)}',
    divisao: 'ex.: \\frac{x^3 - 2x + 1}{x - 3}', mdc: 'ex.: \\frac{x^2-1}{x^2-2x+1}   ou   \\frac{12}{18}', fracoes_parciais: 'ex.: \\frac{3x+5}{(x-1)(x+2)}', complexo: 'ex.: (3+4i)(1-2i)'
  };
  const VAR_DICA = { sistema: 'x, y', gradiente: 'x, y', hessiana: 'x, y', implicita: 'x, y' };
  function abaConferir(c) { if (T.conferirMonta) T.conferirMonta(c); else c.innerHTML = '<div class="ferr-vazio">Conferir contas não está disponível.</div>'; }
  /* o que foi feito em Calcular fica guardado (operação, campos e o último resultado): volta ao reabrir a guia ou a janela da fórmula */
  const CALC_K = 'wtex_calc_estado';
  const lerCalc = () => { try { return JSON.parse(localStorage.getItem(CALC_K) || '{}') || {}; } catch (e) { return {}; } };
  const gravaCalc = o => { try { localStorage.setItem(CALC_K, JSON.stringify(Object.assign(lerCalc(), o))); } catch (e) { /* sem armazenamento */ } };
  function abaCalcular(c, opcoes) {
    opcoes = opcoes || {};
    const salvo = lerCalc(), sel = opcoes.formula !== undefined ? opcoes.formula : selecaoAtual();
    c.innerHTML = `<div class="nota">Cole ou use a fórmula selecionada (na guia TeX ou na janela de fórmula); o SymPy calcula e devolve LaTeX.</div>
      <textarea class="ferr-ta" id="fc-f" rows="2" spellcheck="false" placeholder="ex.: \\frac{x^2-1}{x-1}">${esc(sel || (opcoes.formula === undefined ? salvo.f || '' : ''))}</textarea>
      <div class="row ferr-lin"><label>Operação <select id="fc-op" class="campo">${OPS_CALC.map(([g, it]) => `<optgroup label="${g}">${it.map(([v, n]) => `<option value="${v}">${n}</option>`).join("")}</optgroup>`).join("")}</select></label>
        <label>Variável <input id="fc-v" class="campo" size="3" placeholder="auto"></label>
        <span id="fc-extra"></span><label title="Mostra as regras e as contas intermediárias (derivadas, integrais, limites, equações, Taylor)"><input type="checkbox" id="fc-passos" ${T.opc.calcPassos === false ? '' : 'checked'}> passo a passo</label><button class="btn sm primary" id="fc-go">Calcular</button></div><div class="ferr-res" id="fc-res"></div>`;
    const op = c.querySelector('#fc-op'), extra = c.querySelector('#fc-extra');
    const atualizaExtra = () => {
      const o = op.value;
      const ta = c.querySelector('#fc-f'), vi = c.querySelector('#fc-v');
      ta.rows = ['sistema', 'det', 'inversa', 'transposta', 'posto', 'autovalores', 'edo'].includes(o) ? 4 : 2; ta.placeholder = DICA_CALC[o] || 'ex.: \\frac{x^2-1}{x-1}';
      vi.placeholder = VAR_DICA[o] || 'auto'; vi.size = VAR_DICA[o] ? 8 : 3;
      const campo = (id, rot, tam, val) => `<label>${rot} <input id="${id}" class="campo" size="${tam}" value="${val}"></label> `;
      extra.innerHTML = o === 'derivar' ? campo('fc-ord', 'ordem', 2, '1') : o === 'serie' ? campo('fc-ord', 'ordem', 2, '5') + campo('fc-pt', 'em torno de', 4, '0') : o === 'limite' ? campo('fc-pt', 'quando →', 5, '0')
        : (o === 'integral_definida' || o === 'soma') ? campo('fc-a', 'de', 4, o === 'soma' ? '1' : '0') + campo('fc-b', 'até', 4, o === 'soma' ? 'n' : '1') : o === 'convergencia' ? campo('fc-a', 'de k =', 4, '1') : o === 'fourier' ? campo('fc-a', 'L =', 5, '\\pi') : o === 'integral_multipla' ? campo('fc-pt', 'limites (dentro → fora)', 22, 'y:0,x ; x:0,1') : '';
    };
    op.onchange = () => { atualizaExtra(); guarda(); }; atualizaExtra();
    if (salvo.op && [...op.options].some(o => o.value === salvo.op)) { op.value = salvo.op; atualizaExtra(); }
    if (salvo.v) c.querySelector('#fc-v').value = salvo.v;
    Object.entries(salvo.ex || {}).forEach(([id, v]) => { const e = extra.querySelector('#' + id); if (e) e.value = v; });
    c.addEventListener('input', () => { clearTimeout(c._gc); c._gc = setTimeout(() => guarda(), 400); });
    const val = id => (c.querySelector(id) || {}).value;
    const guarda = r => { const ex = {}; extra.querySelectorAll('input').forEach(i => { ex[i.id] = i.value; }); gravaCalc(Object.assign({ f: val('#fc-f'), op: op.value, v: val('#fc-v'), ex }, r ? { r } : {})); };
    function exibe(r) {
      const box = c.querySelector('#fc-res');
      const LX = window.WTeXCalcLatex, completo = LX.completo(r);
      /* o título de um passo pode ter fórmulas entre $…$: são desenhadas como as outras */
      const comFormulas = s => String(s).split(/(\$[^$]+\$)/).map((x, i) => (i % 2 ? mat(x.slice(1, -1), false) : esc(x))).join('');
      box.innerHTML = `<div class="ferr-math">${mat(completo, true)}</div>${r.nota ? `<div class="nota">${esc(r.nota)}</div>` : ''}<input class="campo ferr-src" readonly value="${esc(r.tex)}" onclick="this.select()">
        <div class="row"><button class="btn sm primary" data-i="tudo" title="Resultado, condição e passo a passo, prontos para colar num documento com amsmath e amssymb">Copiar tudo (LaTeX)</button><button class="btn sm" data-i="eq">Inserir como equação</button><button class="btn sm" data-i="in">Inserir no texto ($…$)</button><button class="btn sm" data-i="sub">Substituir a seleção</button><button class="btn sm" data-i="cp">Copiar resultado</button></div>`
        + (r.passos && r.passos.length ? `<div class="fc-passos"><div class="mt">Passo a passo</div>${r.passos.map((p, i) => `<div class="fc-passo" style="margin-left:${Math.min(p.nivel, 4) * 18}px"><div class="fc-regra"><b>${i + 1}.</b> ${comFormulas(p.regra)}</div>${p.tex ? `<div class="ferr-math">${mat(p.tex, true)}</div>` : ''}</div>`).join('')}
          <div class="row"><button class="btn sm" data-i="tudo">Copiar tudo (LaTeX)</button><button class="btn sm" data-i="passos">Inserir passos (align*)</button><button class="btn sm" data-i="passoscp">Copiar passos</button></div></div>` : (c.querySelector('#fc-passos').checked ? '<div class="nota">Sem passo a passo para esta operação.</div>' : ''));
      box.querySelectorAll('[data-i=tudo]').forEach(bt => { bt.onclick = () => copia(LX.tudo(r)); });
      const bp = box.querySelector('[data-i=passos]'); if (bp) { bp.onclick = () => inserir(LX.alinhados(r.passos)); box.querySelector('[data-i=passoscp]').onclick = () => copia(LX.alinhados(r.passos)); }
      box.querySelector('[data-i=eq]').onclick = () => inserir('\\begin{equation}\n  ' + completo + '\n\\end{equation}');
      box.querySelector('[data-i=in]').onclick = () => inserir('$' + r.tex + '$', { emLinha: true });
      box.querySelector('[data-i=sub]').onclick = () => { if (!texFoco()) { T.aviso('Substituir só funciona com a guia TeX aberta e o trecho selecionado.', 3500); return; } inserir('$' + r.tex + '$', { emLinha: true, substitui: true }); };
      box.querySelector('[data-i=cp]').onclick = () => copia(r.tex);
    }
    if (salvo.r && salvo.f !== undefined && val('#fc-f') === salvo.f) exibe(salvo.r);          // o último resultado volta, se a fórmula é a mesma
    c.querySelector('#fc-go').onclick = async () => {
      const box = c.querySelector('#fc-res'), v = id => (c.querySelector(id) || {}).value;
      box.innerHTML = '<div class="nota">Calculando…</div>';
      let r; try { r = await post('calcular', { tex: v('#fc-f'), op: op.value, variavel: v('#fc-v'), texto: docTexto(), a: v('#fc-a'), b: v('#fc-b'), ordem: v('#fc-ord'), ponto: v('#fc-pt'), passos: c.querySelector('#fc-passos').checked }); } catch (e) { box.innerHTML = `<div class="ferr-vazio">${esc(e.message)}</div>`; return; }
      if (!r.ok) { box.innerHTML = `<div class="ferr-vazio">${esc(r.erro)}</div>`; return; }
      T.opc.calcPassos = c.querySelector('#fc-passos').checked; T.salvaOpc();
      exibe(r); guarda(r);
    };
  }

  /* ---------------------------------------------------------------- Gramática (LanguageTool local, gramatica.py + gramatica_tex.js) */
  const GR_IDIOMAS = [['auto', 'Automático (pelo documento)'], ['pt-BR', 'Português (Brasil)'], ['pt-PT', 'Português (Portugal)'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['es', 'Español'], ['fr', 'Français'], ['de-DE', 'Deutsch'], ['it', 'Italiano']];
  /* ---------------------------------------------------------------- Área de Transferência (area_transf.js): histórico do que foi copiado, com fixados no topo */
  const CL_MATH_ENV = /^\\begin\{(equation|align|gather|multline|eqnarray|displaymath|flalign|alignat)\*?\}/;
  /** o item como no Visual: fórmulas e ambientes de equação em KaTeX; texto com $…$ e comandos pelo mesmo renderizador do Visual; senão texto simples */
  function clipHTML(txt, cru) {
    if (cru) return `<pre class="cl-cru">${esc(txt)}</pre>`;
    const R = T.R, ctx = (T.S && T.S.ctx) || { macros: {} }, s = txt.trim();
    try {
      if (/^\$\$[\s\S]*\$\$$/.test(s) || /^\\\[[\s\S]*\\\]$/.test(s) || CL_MATH_ENV.test(s) || /^\$[^$]+\$$/.test(s) || /^\\\([\s\S]*\\\)$/.test(s)) { const f = R.texDaFormula(s); return `<div class="cl-math">${R.mathHTML(f.tex, f.display, ctx)}</div>`; }
      const palavras = (s.replace(/\\[A-Za-z]+/g, ' ').match(/\p{L}{3,}/gu) || []).length;
      if (!/\$/.test(s) && /[\\^_{}]/.test(s) && palavras <= 3 && !/\n\s*\n/.test(s)) return `<div class="cl-math">${R.mathHTML(s, true, ctx)}</div>`;          // fragmento de fórmula sem $
      if (/[\\$]/.test(s)) return `<div class="cl-txt">${R.inline(s, ctx)}</div>`;          // texto com comandos e fórmulas: igual ao Visual
    } catch (e) { /* cai no texto simples */ }
    return `<div class="cl-txt">${esc(txt)}</div>`;
  }
  /* ---------------------------------------------------------------- IA do texto (ia_ui.js + ia_texto.py) */
  function abaIA(c) {
    if (!window.TexIAUI) { c.innerHTML = '<div class="ferr-e">O módulo da IA não carregou.</div>'; return; }
    window.TexIAUI.aba(c, { selecao: () => trSel, copia, inserir });
  }
  /* ---------------------------------------------------------------- Tradução offline PT ⇄ EN (traducao.py) */
  /** última seleção feita no TeX ou no Visual (clicar na aba não pode perdê-la) */
  let trSel = null;
  T.iaAjuda = { selecao: () => trSel, copia, inserir };          // para a barra de IA
  document.addEventListener('selectionchange', () => {
    const a = document.activeElement;
    if (a && a.id === 'cod') { if (a.selectionEnd > a.selectionStart) trSel = { texto: a.value.slice(a.selectionStart, a.selectionEnd), origem: 'tex', ini: a.selectionStart, fim: a.selectionEnd }; return; }
    const s = window.getSelection(), p = document.getElementById('papel'); if (!s || s.isCollapsed || !p || !s.rangeCount || !p.contains(s.getRangeAt(0).commonAncestorContainer)) return;
    let t = null; try { t = window.TexLatexDaSelecao && window.TexLatexDaSelecao(); } catch (e) { t = null; }
    t = t || s.toString(); if (t && t.trim()) trSel = { texto: t, origem: 'visual' };
  });
  /** tradução do documento inteiro: trabalho em segundo plano no servidor; o resultado vai para um arquivo novo */
  const trDoc = { id: '', saida: null, avisos: [], origem: '', para: '', seg: 0, rodando: false };
  function montaDocumento(c) {
    const el = id => c.querySelector('#' + id), res = el('trd-res'), bv = el('trd-vai'), bp = el('trd-para'), det = c.querySelector('.tr-doc');
    const nomeSaida = (cam, para, n) => cam.replace(/\.tex$/i, '') + '_' + para + (n > 1 ? n : '') + '.tex';
    const mostraPronto = () => {
      det.open = true;
      res.innerHTML = `<div><b>Pronto</b> em ${trDoc.seg} s.</div>${trDoc.avisos.length ? '<div class="ferr-aviso small">' + trDoc.avisos.slice(0, 12).map(a => '⚠ ' + esc(a)).join('<br>') + (trDoc.avisos.length > 12 ? `<br>… e mais ${trDoc.avisos.length - 12}` : '') + '</div>' : ''}<div class="cl-bt">${trDoc.origem ? '<button class="btn sm primary" data-trd="salva">Salvar ao lado do original e abrir</button>' : ''}<button class="btn sm" data-trd="guia">Abrir sem salvar</button><button class="btn sm" data-trd="copia">Copiar o código</button></div>`;
    };
    async function acompanha() {
      if (!c.isConnected) return;          // a aba foi fechada: continua no servidor e a aba retoma quando voltar
      let r; try { r = await T.post('/api/traducao/documento/estado', { id: trDoc.id }); } catch (x) { r = { ok: false, erro: x.message }; }
      if (!r.ok || r.estado === 'erro') { trDoc.rodando = false; bv.disabled = false; bp.hidden = true; res.innerHTML = `<span class="ferr-e">${esc(r.erro || 'Falhou.')}</span>`; return; }
      if (r.estado === 'cancelado') { trDoc.rodando = false; bv.disabled = false; bp.hidden = true; res.textContent = 'Cancelado.'; return; }
      if (r.estado === 'pronto') { Object.assign(trDoc, { rodando: false, saida: r.texto, avisos: r.avisos || [], seg: r.seg }); bv.disabled = false; bp.hidden = true; mostraPronto(); return; }
      res.innerHTML = r.total ? `Traduzindo parte ${Math.min(r.feito + 1, r.total)} de ${r.total}… <progress value="${r.feito}" max="${r.total}"></progress>` : 'Traduzindo os títulos…';
      setTimeout(acompanha, 700);
    }
    bv.onclick = async () => {
      let texto = ''; try { texto = T.textoCompleto(); } catch (e) { texto = ''; }
      if (!texto.trim()) { T.aviso('Não há documento aberto.', 2500); return; }
      const [de, para] = el('tr-dir').value.split('-'); bv.disabled = true; res.textContent = 'Iniciando…';
      const motor = (c.querySelector('#tr-motor') || {}).value;
      if (motor === 'ia') { bv.disabled = false; res.textContent = 'O documento inteiro é traduzido só pelo motor offline. Para usar a IA, abra a aba IA, escolha Traduzir e “o documento”.'; return; }
      const r = await T.post('/api/traducao/documento', { texto, de, para, variante: motor || undefined }).catch(x => ({ ok: false, erro: x.message }));
      if (!r.ok) { bv.disabled = false; res.innerHTML = `<span class="ferr-e">${esc(r.erro || 'Falhou.')}</span>`; return; }
      Object.assign(trDoc, { id: r.id, saida: null, origem: T.S.caminho || '', para, rodando: true }); bp.hidden = false; acompanha();
    };
    bp.onclick = () => T.post('/api/traducao/documento/cancelar', { id: trDoc.id });
    res.onclick = async ev => {
      const b = ev.target.closest('[data-trd]'); if (!b || !trDoc.saida) return;
      if (b.dataset.trd === 'copia') { copia(trDoc.saida); return; }
      if (b.dataset.trd === 'guia') { T.novaGuia(trDoc.saida, { caminho: '', sujo: true }); T.aviso('Aberto como novo documento (ainda não salvo).', 3500); return; }
      let cam = '';
      for (let n = 1; n < 100; n++) {          // nunca sobrescreve: procura um nome livre
        const tent = nomeSaida(trDoc.origem, trDoc.para, n);
        const existe = await T.api('/api/arquivo?caminho=' + encodeURIComponent(tent)).then(() => true, () => false);
        if (!existe) { cam = tent; break; }
      }
      if (!cam) return T.aviso('Não achei um nome livre para o arquivo.', 3500);
      const r = await T.post('/api/salvar', { caminho: cam, texto: trDoc.saida, forcar: true }); if (r && r.erro) return T.aviso(r.erro, 5000);
      T.aviso('Criado: ' + cam.replace(/^.*[\\/]/, ''), 3500); if (T.pastas) T.pastas.atualiza(); T.abrirCaminho(cam);
    };
    if (trDoc.rodando) { det.open = true; bv.disabled = true; bp.hidden = false; acompanha(); } else if (trDoc.saida) mostraPronto();
  }
  /** "Traduzir" do botão direito: abre a aba com o trecho e já traduz; se o trecho está em português, o destino é o inglês */
  let trPedido = null;
  T.hooks.traduzTrecho = sel => {
    if (!sel || !String(sel.texto || '').trim()) { T.aviso('Selecione um trecho primeiro.', 2500); return; }
    const lg = window.TexExplica ? window.TexExplica.idiomaDaFrase(sel.texto) : 'auto';
    trSel = sel; trPedido = { sel, dir: lg === 'pt-BR' ? 'auto-en' : 'auto-pt' };
    T.ferramentas('traducao');
  };
  function abaTraducao(c) {
    c.innerHTML = `<div class="nota">Tradução entre <b>português, inglês e francês</b> que roda só neste computador (francês ⇄ português passa pelo inglês). Fórmulas, comandos, referências e ambientes são preservados; o conteúdo de \\textbf e \\emph é traduzido. É um <b>rascunho</b>: revise antes de usar (depois, a aba Gramática ajuda).</div>
      <div id="tr-estado" class="ferr-bloco"></div>
      <div class="row ferr-lin"><select id="tr-dir" class="campo"><option value="auto-pt">Automático → português</option><option value="auto-en">Automático → inglês</option><option value="auto-fr">Automático → francês</option><option value="pt-en">Português → inglês</option><option value="en-pt">Inglês → português</option><option value="fr-pt">Francês → português</option><option value="fr-en">Francês → inglês</option><option value="pt-fr">Português → francês</option><option value="en-fr">Inglês → francês</option></select><label class="small muted" title="Com o que traduzir">Motor <select id="tr-motor" class="campo"><option value="">Offline (neste computador)</option></select></label>
        <button class="btn sm" id="tr-sel" title="Pega o trecho selecionado no TeX ou no Visual">Pegar seleção</button><button class="btn sm" id="tr-par" title="Pega o parágrafo onde está o cursor na guia TeX">Parágrafo do cursor</button></div>
      <div class="tr-cols"><div><div class="mt small muted">ORIGINAL</div><textarea id="tr-orig" class="campo tr-txt" rows="7" spellcheck="false" placeholder="Digite, cole ou use “Pegar seleção” (Ctrl+Enter traduz)"></textarea><div id="tr-vo" class="tr-ver"></div></div>
        <div><div class="mt small muted">TRADUÇÃO</div><textarea id="tr-dest" class="campo tr-txt" rows="7" spellcheck="false" placeholder="A tradução aparece aqui; pode editar antes de usar"></textarea><div id="tr-vd" class="tr-ver"></div></div></div>
      <div class="cl-bt"><button class="btn primary" id="tr-vai">🌐 Traduzir</button><button class="btn sm" id="tr-troca" title="Usa a tradução como original e inverte o sentido">⇄ Inverter</button><button class="btn sm" id="tr-copia">Copiar tradução</button><button class="btn sm" id="tr-abaixo" title="Insere a tradução logo abaixo do trecho (guia TeX)">Inserir abaixo</button><button class="btn sm" id="tr-subst" title="Troca o trecho selecionado na guia TeX pela tradução">Substituir seleção</button></div>
      <div class="cl-bt"><button class="btn sm" id="tr-rev" title="Revisa a tradução com o revisor escolhido na aba Gramática (LanguageTool, Harper ou as regras do WTeX)">✎ Revisar gramática da tradução</button><label class="ck" title="Revisa sozinho logo depois de traduzir"><input type="checkbox" id="tr-autorev" ${(T.opc && T.opc.trRevisa) ? 'checked' : ''}> revisar ao traduzir</label></div>
      <div id="tr-res" class="nota"></div><div id="tr-gram" class="tr-gram"></div><div id="tr-opcoes" class="tr-opcoes"></div>
      <details class="de-det tr-doc"><summary>Traduzir o documento inteiro</summary>
        <div class="nota">Traduz o <b>.tex inteiro</b> para o idioma escolhido acima, num <b>arquivo novo</b> (o original não muda). Também traduz título, títulos de seção, legendas, notas de rodapé e títulos de teoremas e o texto das células das tabelas, e ajusta o idioma do babel e os nomes dos teoremas. Bibliografia, verbatim e TikZ ficam como estão. É um <b>rascunho</b> de máquina: revise.</div>
        <div class="cl-bt"><button class="btn sm primary" id="trd-vai">📄 Traduzir o documento</button><button class="btn sm" id="trd-para" hidden>Cancelar</button></div>
        <div id="trd-res" class="nota"></div></details>
      <details class="de-det tr-dic"><summary>Dicionário de termos matemáticos</summary><input type="search" id="tr-q" class="campo" placeholder="Busque em inglês ou português (ex.: field, núcleo)…" autocomplete="off" spellcheck="false" style="width:100%;box-sizing:border-box"><div id="tr-achados" class="tr-achados"></div></details>`;
    const el = id => c.querySelector('#' + id); let origemAtual = null, tEst = 0;
    el('tr-dir').value = (T.opc && T.opc.trDir) || 'auto-pt';
    const previa = (campo, alvo) => { const v = el(campo).value.trim(); el(alvo).innerHTML = v && /[$\\]/.test(v) ? clipHTML(v, false) : ''; };
    async function estado() {
      let e; try { e = await T.api('/api/traducao/estado'); } catch (x) { el('tr-estado').innerHTML = `<div class="ferr-vazio">${esc(x.message)}</div>`; return; }
      const inst = e.instalando || {}, baix = Object.values(inst).some(v => v && !v.ok && !v.erro);
      let h = '';
      if (!e.pronto) { const v = inst.pb; h = `<div>${esc(e.erro)}</div>` + (v && !v.erro ? `<div class="om-acao">${esc(v.msg)} <progress value="${Math.round((v.pct || 0) * 100)}" max="100"></progress></div>` : `<button class="btn sm primary" id="tr-baixa">Baixar modelo pt-BR (≈ ${e.modelos.pb.mb} MB)</button>${v && v.erro ? ` <span class="ferr-e">${esc(v.msg)}</span>` : ''}`); }
      else h = `<span class="ferr-ok small">● pronto</span> <span class="small muted">${esc((e.modelos[e.padrao] || {}).nome || e.padrao)}</span>`;
      const fr = e.modelos.fr;
      if (fr && !fr.instalado) { const v = inst.fr; h += v && !v.erro && !v.ok ? `<div class="om-acao">${esc(v.msg)} <progress value="${Math.round((v.pct || 0) * 100)}" max="100"></progress></div>` : ` <button class="btn sm" id="tr-baixafr">Baixar francês (≈ ${fr.mb} MB)</button>${v && v.erro ? ` <span class="ferr-e">${esc(v.msg)}</span>` : ''}`; }
      el('tr-estado').innerHTML = h;
      const sm = el('tr-motor');          // só aparecem os motores que funcionam agora
      if (sm) {
        const ops = [];
        if (e.modelos.pb.instalado) ops.push(['pb', 'Offline: pt-BR (OPUS-MT)']);
        if (e.modelos.pt.instalado) ops.push(['pt', 'Offline: português do TexAnalyst']);
        if (!ops.length) ops.push(['', 'Offline (falta baixar o modelo)']);
        if (window.TexIAUI && window.TexIAUI.prepara) ops.push(['ia', '🤖 IA do texto (aba IA)']);
        const quer = (T.opc && T.opc.trMotor) || e.padrao;
        sm.innerHTML = ops.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
        sm.value = ops.some(o => o[0] === quer) ? quer : ops[0][0];
        sm.onchange = () => { if (T.opc) { T.opc.trMotor = sm.value; T.salvaOpc && T.salvaOpc(); } if (sm.value === 'ia') el('tr-res').textContent = 'Com a IA, o botão Traduzir leva o trecho para a aba IA: lá você vê o que será enviado e só então envia.'; else el('tr-res').textContent = ''; };
      }
      const bf = el('tr-baixafr'); if (bf) bf.onclick = async () => { bf.disabled = true; await T.post('/api/traducao/instalar', { variante: 'fr' }); estado(); };
      const b = el('tr-baixa'); if (b) b.onclick = async () => { b.disabled = true; await T.post('/api/traducao/instalar', { variante: 'pb' }); estado(); };
      clearTimeout(tEst); if (baix && c.isConnected) tEst = setTimeout(estado, 1200);
    }
    const pega = s => { if (!s) { T.aviso('Selecione um trecho no TeX ou no Visual primeiro.', 2500); return; } origemAtual = s; el('tr-orig').value = s.texto; el('tr-dest').value = ''; el('tr-vd').innerHTML = ''; previa('tr-orig', 'tr-vo'); el('tr-res').textContent = s.origem === 'tex' ? 'Trecho da guia TeX: dá para substituir ou inserir abaixo.' : 'Trecho do Visual (somente leitura): copie a tradução ou use “Inserir abaixo” com o cursor na guia TeX.'; };
    el('tr-sel').onclick = () => pega(trSel);
    el('tr-par').onclick = () => {
      const ta = document.getElementById('cod'); if (!ta || !ta.value) { T.aviso('Abra a guia TeX e ponha o cursor no parágrafo.', 2500); return; }
      const v = ta.value, p = ta.selectionStart; let a = v.lastIndexOf('\n\n', Math.max(0, p - 1)), b = v.indexOf('\n\n', p); a = a < 0 ? 0 : a + 2; b = b < 0 ? v.length : b;
      const dentro = v.slice(a, b), iBeg = dentro.indexOf('\\begin{document}'); if (iBeg >= 0) a += iBeg + 16; const iFim = v.slice(a, b).indexOf('\\end{document}'); if (iFim >= 0) b = a + iFim;          // o preâmbulo não é parágrafo
      while (a < b && /\s/.test(v[a])) a++; while (b > a && /\s/.test(v[b - 1])) b--;
      const bloco = v.slice(a, b); if (!bloco.trim()) { T.aviso('Não há parágrafo no cursor.', 2000); return; }
      pega({ texto: bloco, origem: 'tex', ini: a, fim: b });
    };
    async function traduz() {
      const texto = el('tr-orig').value; if (!texto.trim()) { T.aviso('Escreva ou pegue um trecho.', 2000); return; }
      const [d, para] = el('tr-dir').value.split('-'); if (T.opc) { T.opc.trDir = el('tr-dir').value; T.salvaOpc && T.salvaOpc(); }
      if (el('tr-motor').value === 'ia') { trSel = origemAtual && origemAtual.texto === texto ? origemAtual : { texto, origem: 'colado' }; window.TexIAUI.prepara({ acao: 'traduzir', idioma: para, texto, origem: trSel }); T.ferramentas('ia'); return; }          // a aba IA lê a “última seleção”
      const bt = el('tr-vai'); bt.disabled = true; el('tr-res').textContent = 'Traduzindo…';
      try {
        const r = await T.post('/api/traducao/traduzir', { texto, de: d, para, variante: el('tr-motor').value || undefined });
        if (!r.ok) { el('tr-res').innerHTML = `<span class="ferr-e">${esc(r.erro || 'Falhou.')}</span>`; return; }
        el('tr-dest').value = r.texto; previa('tr-dest', 'tr-vd');
        el('tr-gram').innerHTML = ''; ultimoPara = r.para; if (el('tr-autorev').checked) setTimeout(revisa, 30);
        el('tr-opcoes').innerHTML = r.opcoes ? `<span class="small muted">Do dicionário${r.dicionario[0].area ? ' (' + esc(r.dicionario[0].area) + ')' : ''}:</span> ` + r.opcoes.map(o => `<button type="button" class="btn sm" data-op="${esc(o)}">${esc(o)}</button>`).join('') : '';
        el('tr-res').innerHTML = `${r.de} → ${r.para} · ${r.seg} s` + (r.avisos.length ? `<div class="ferr-e">⚠ ${r.avisos.map(esc).join('<br>⚠ ')}</div>` : '');
      } catch (x) { el('tr-res').innerHTML = `<span class="ferr-e">${esc(x.message)}</span>`; } finally { bt.disabled = false; }
    }
    el('tr-vai').onclick = traduz;
    montaDocumento(c);
    /* ---- revisão de gramática da tradução, com o revisor da aba Gramática ---- */
    let ultimoPara = null;
    const COD_GRAM = { pt: 'pt-BR', en: 'en-US', fr: 'fr' };
    async function revisa() {
      const texto = el('tr-dest').value, UI = window.TexGramaticaUI, caixa = el('tr-gram');
      if (!texto.trim()) { T.aviso('Traduza (ou escreva a tradução) antes de revisar.', 2500); return; }
      if (!UI) { caixa.innerHTML = '<div class="ferr-e">O módulo de gramática não carregou.</div>'; return; }
      const para = el('tr-dir').value.split('-')[1], idioma = COD_GRAM[ultimoPara || para] || 'auto', bt = el('tr-rev'); bt.disabled = true; caixa.innerHTML = '<div class="muted small">Revisando…</div>';
      try {
        let e = null; try { e = await T.api('/api/gramatica/estado'); } catch (x) { e = null; }
        if (e && e.motor_em_uso === 'languagetool' && (!e.instalado || !e.java)) { caixa.innerHTML = '<div class="ferr-e">O LanguageTool não está pronto: instale ou escolha outro revisor na aba Gramática.</div>'; return; }
        const r = await UI.analisa(texto, { idioma, onMsg: m => { caixa.innerHTML = `<div class="muted small">${esc(m)}</div>`; } });
        if (!r.ok) { caixa.innerHTML = `<div class="ferr-e">${esc(r.erro || 'Falhou.')}</div>`; return; }
        const nomes = { languagetool: 'LanguageTool', harper: 'Harper', wtex: 'Regras do WTeX' }, rev = nomes[r.motor] || r.motor;
        const nota = r.motor === 'wtex' ? ' — este revisor só dá avisos de estilo, não corrige gramática' : (r.aviso ? ' — ' + r.aviso : '');
        const its = r.itens.filter(d => texto.slice(d.ini, d.fim));
        caixa.innerHTML = `<div class="small muted">Revisor: <b>${esc(rev)}</b> (${esc(r.idioma)}) · ${its.length ? its.length + ' apontamento' + (its.length > 1 ? 's' : '') : 'nenhum apontamento'}${esc(nota)}</div>` + its.slice(0, 40).map((d, k) => `<div class="gr-it" data-k="${k}"><div class="gr-msg">${esc(d.msg)}</div><div class="gr-ctx">…${esc(texto.slice(Math.max(0, d.ini - 30), d.ini))}<mark>${esc(texto.slice(d.ini, d.fim))}</mark>${esc(texto.slice(d.fim, d.fim + 30))}…</div><div class="gr-bt">${(d.sug || []).slice(0, 4).map((s, q) => `<button class="btn sm" data-q="${q}">→ ${s === '' ? '(apagar)' : '“' + esc(s) + '”'}</button>`).join('')}<button class="btn sm" data-sel="1">Mostrar</button></div></div>`).join('');
        caixa.onclick = ev => {
          const it = ev.target.closest('.gr-it'); if (!it) return; const d = its[+it.dataset.k], campo = el('tr-dest');
          if (campo.value !== texto) { T.aviso('A tradução mudou: revise de novo.', 2500); revisa(); return; }
          const q = ev.target.closest('[data-q]');
          if (q) { campo.value = texto.slice(0, d.ini) + d.sug[+q.dataset.q] + texto.slice(d.fim); previa('tr-dest', 'tr-vd'); revisa(); return; }
          if (ev.target.closest('[data-sel]')) { campo.focus(); campo.setSelectionRange(d.ini, d.fim); }
        };
      } catch (x) { caixa.innerHTML = `<div class="ferr-e">${esc(x.message)}</div>`; } finally { bt.disabled = false; }
    }
    el('tr-rev').onclick = revisa;
    el('tr-autorev').onchange = ev => { if (T.opc) { T.opc.trRevisa = ev.target.checked; T.salvaOpc && T.salvaOpc(); } };
    el('tr-opcoes').onclick = ev => { const b = ev.target.closest('[data-op]'); if (b) { el('tr-dest').value = b.dataset.op; previa('tr-dest', 'tr-vd'); } };
    let tBusca = 0;
    el('tr-q').oninput = () => { clearTimeout(tBusca); tBusca = setTimeout(async () => { const q = el('tr-q').value.trim(); if (q.length < 2) { el('tr-achados').innerHTML = ''; return; } const r = await T.post('/api/traducao/dicionario', { q }); el('tr-achados').innerHTML = r.itens.length ? r.itens.map(i => `<div class="tr-linha"><b>${esc(i.en)}</b><span>${i.pt.map(esc).join(' / ')}</span><i class="muted small">${esc(i.area)}</i></div>`).join('') : '<div class="muted small">Nada no dicionário. Você pode acrescentar em dados/dicionario_usuario.tsv (inglês, TAB, português).</div>'; }, 200); };
    el('tr-orig').addEventListener('keydown', ev => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); traduz(); } });
    el('tr-orig').oninput = () => { previa('tr-orig', 'tr-vo'); if (origemAtual && el('tr-orig').value !== origemAtual.texto) origemAtual = null; };
    el('tr-dest').oninput = () => previa('tr-dest', 'tr-vd');
    el('tr-troca').onclick = () => { const t = el('tr-dest').value; if (!t) return; el('tr-orig').value = t; el('tr-dest').value = ''; el('tr-vd').innerHTML = ''; origemAtual = null; const v = el('tr-dir').value; const [d0, p0] = v.split('-'); el('tr-dir').value = d0 === 'auto' ? 'auto-' + (p0 === 'pt' ? 'en' : 'pt') : p0 + '-' + d0; el('tr-gram').innerHTML = ''; ultimoPara = null; previa('tr-orig', 'tr-vo'); };
    el('tr-copia').onclick = () => { if (el('tr-dest').value) copia(el('tr-dest').value); };
    /** o trecho de origem ainda está igual no mesmo lugar do TeX? */
    const aindaLa = () => { const ta = document.getElementById('cod'); return origemAtual && origemAtual.origem === 'tex' && ta && ta.value.slice(origemAtual.ini, origemAtual.fim) === origemAtual.texto ? ta : null; };
    const aplica = (ta, ini, fim, texto) => { ta.setRangeText(texto, ini, fim, 'end'); ta.dispatchEvent(new InputEvent('input', { bubbles: true })); if (T.hooks.aplicaTexAgora) T.hooks.aplicaTexAgora(true); };
    el('tr-subst').onclick = () => { const t = el('tr-dest').value, ta = aindaLa(); if (!t) return; if (!ta) { T.aviso('Substituir só vale para um trecho pego da guia TeX que não mudou desde então.', 3500); return; } aplica(ta, origemAtual.ini, origemAtual.fim, t); origemAtual = null; T.aviso('Trecho substituído (Ctrl+Z desfaz).', 2500); };
    el('tr-abaixo').onclick = () => { const t = el('tr-dest').value; if (!t) return; const ta = aindaLa(); if (ta) { aplica(ta, origemAtual.fim, origemAtual.fim, '\n\n' + t); origemAtual = null; T.aviso('Tradução inserida abaixo do trecho.', 2200); } else inserir(t, {}); };
    const pedido = trPedido; trPedido = null;
    if (pedido) { el('tr-dir').value = pedido.dir; pega(pedido.sel); }
    else if (trSel && !el('tr-orig').value) pega(trSel);
    estado().then(() => { if (pedido && c.isConnected) traduz(); });
  }

  function abaClip(c) {
    const K = window.TexClip; if (!K) { c.innerHTML = '<div class="ferr-vazio">A Área de Transferência não carregou.</div>'; return; }
    const cru = new Set(), abertos = new Set(); let editando = null;
    c.innerHTML = `<div class="nota">Guarda o que você copia <b>aqui dentro do WTeX</b> (Ctrl+C/X em qualquer campo ou na folha, e os botões Copiar), para usar de novo. Fica só neste computador. <b>📌 Fixe</b> o que usa sempre: vai para o topo e não é apagado sozinho. Fórmulas e LaTeX aparecem como no modo Visual.</div>
      <div class="row ferr-lin"><input type="search" id="cl-q" class="campo" placeholder="Buscar nos itens…" style="flex:1;min-width:140px" autocomplete="off"><label class="ck" title="Para de gravar novas cópias (por exemplo, ao copiar algo sigiloso)"><input type="checkbox" id="cl-pausa" ${K.pausado ? 'checked' : ''}> pausar</label>
        <button class="btn sm" id="cl-sys" title="Traz para a lista o que está na área de transferência do sistema agora (copiado em outro programa)">Trazer do sistema</button><button class="btn sm" id="cl-limpa" title="Apaga os itens não fixados">Limpar</button></div>
      <details class="de-det cl-add"><summary>Adicionar um item</summary><textarea id="cl-novo" class="campo" rows="3" placeholder="Digite ou cole texto / LaTeX…" spellcheck="false"></textarea><div class="cl-bt"><button class="btn sm primary" id="cl-add">Adicionar</button><button class="btn sm" id="cl-addfix">Adicionar e fixar</button></div><div id="cl-novoprev" class="cl-prev"></div></details>
      <div id="cl-lista"></div>`;
    const el = id => c.querySelector('#' + id), hora = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
    function card(it, pins, k) {
      const ed = editando === it.id, longo = it.texto.length > 400 || it.texto.split('\n').length > 8;
      return `<div class="cl-it${it.fixo ? ' fixo' : ''}" data-id="${it.id}"><div class="cl-topo"><span class="muted small">${hora(it.t)} · ${esc(it.origem)}${it.vezes > 1 ? ' · ×' + it.vezes : ''}</span><span class="grow"></span>
        ${it.fixo && k > 0 ? '<button class="cl-b" data-a="sobe" title="Subir entre os fixados">▲</button>' : ''}${it.fixo && k < pins - 1 ? '<button class="cl-b" data-a="desce" title="Descer entre os fixados">▼</button>' : ''}
        <button class="cl-b" data-a="cru" title="${cru.has(it.id) ? 'Mostrar renderizado (como no Visual)' : 'Mostrar o código TeX'}">${cru.has(it.id) ? 'Visual' : 'TeX'}</button><button class="cl-b" data-a="edita" title="Editar o texto">✎</button>
        <button class="cl-b${it.fixo ? ' on' : ''}" data-a="fixa" title="${it.fixo ? 'Tirar do topo' : 'Fixar no topo'}">📌</button><button class="cl-b" data-a="apaga" title="Excluir">✕</button></div>
        ${ed ? `<textarea class="campo cl-ed" rows="4" spellcheck="false">${esc(it.texto)}</textarea><div class="cl-bt"><button class="btn sm primary" data-a="salva">Salvar</button><button class="btn sm" data-a="cancela">Cancelar</button></div>` : `<div class="cl-corpo${longo && !abertos.has(it.id) ? ' curto' : ''}">${clipHTML(it.texto, cru.has(it.id))}</div>${longo ? `<button class="cl-mais" data-a="mais">${abertos.has(it.id) ? 'mostrar menos' : 'mostrar tudo'}</button>` : ''}
        <div class="cl-bt"><button class="btn sm" data-a="copia">Copiar</button><button class="btn sm" data-a="insere" title="Insere no ponto do cursor (guia TeX)">Inserir no documento</button></div>`}</div>`;
    }
    function desenha() {
      if (!c.isConnected) return;
      const q = (el('cl-q').value || '').trim().toLowerCase(), todos = K.lista().filter(i => !q || i.texto.toLowerCase().includes(q)), pins = todos.filter(i => i.fixo), rec = todos.filter(i => !i.fixo);
      let h = '';
      if (pins.length) h += `<div class="mt small muted">FIXADOS</div>` + pins.map((i, k) => card(i, pins.length, k)).join('');
      if (rec.length) h += `<div class="mt small muted">RECENTES</div>` + rec.map(i => card(i, 0, 0)).join('');
      el('cl-lista').innerHTML = h || `<div class="ferr-vazio">${q ? 'Nada encontrado.' : 'Ainda não há nada. Copie um trecho (Ctrl+C) no WTeX e ele aparece aqui.'}</div>`;
    }
    el('cl-q').oninput = desenha;
    el('cl-pausa').onchange = ev => K.pausa(ev.target.checked);
    el('cl-limpa').onclick = () => { K.limpa(); };
    el('cl-sys').onclick = async () => { try { const t = await navigator.clipboard.readText(); if (!t.trim()) { T.aviso('A área de transferência do sistema está vazia.', 2000); return; } K.adiciona(t, 'do sistema', true); } catch (e) { T.aviso('O navegador não deixou ler a área de transferência (permita o acesso ou cole abaixo).', 4000); } };
    const novo = el('cl-novo'); novo.oninput = () => { el('cl-novoprev').innerHTML = novo.value.trim() ? clipHTML(novo.value, false) : ''; };
    const adicionaNovo = fixo => { const t = novo.value; if (!t.trim()) return; const it = K.adiciona(t, 'adicionado', true); if (it && fixo) K.fixa(it.id, true); novo.value = ''; el('cl-novoprev').innerHTML = ''; };
    el('cl-add').onclick = () => adicionaNovo(false); el('cl-addfix').onclick = () => adicionaNovo(true);
    el('cl-lista').onclick = ev => {
      const b = ev.target.closest('[data-a]'); if (!b) return; const card_ = b.closest('.cl-it'), id = card_.dataset.id, it = K.dado(id), a = b.dataset.a; if (!it) return;
      if (a === 'fixa') K.fixa(id); else if (a === 'apaga') K.remove(id); else if (a === 'sobe') K.move(id, -1); else if (a === 'desce') K.move(id, 1);
      else if (a === 'cru') { cru.has(id) ? cru.delete(id) : cru.add(id); desenha(); } else if (a === 'mais') { abertos.has(id) ? abertos.delete(id) : abertos.add(id); desenha(); }
      else if (a === 'edita') { editando = id; desenha(); } else if (a === 'cancela') { editando = null; desenha(); }
      else if (a === 'salva') { K.edita(id, card_.querySelector('.cl-ed').value); editando = null; desenha(); }
      else if (a === 'copia') copia(it.texto);
      else if (a === 'insere') inserir(it.texto, { emLinha: it.texto.length < 200 && !/\\begin\{|\n\s*\n/.test(it.texto) });
    };
    const solta = K.ouve(() => { if (!c.isConnected) { solta(); return; } if (editando) return; desenha(); });
    desenha();
  }

  /** janela "Revisores de gramática\": escolher, baixar ou remover — no mesmo estilo da janela Motores de OCR */
  async function abreRevisores(aoMudar) {
    if (document.querySelector('.ocr-motores')) return;
    const fundo = document.createElement('div'); fundo.className = 'ocr-motores';
    fundo.innerHTML = '<div class="om-box"><div class="om-cab"><b>Revisores de gramática</b><span class="grow"></span><button class="btn sm" data-x>Fechar</button></div>'
      + '<div class="nota">O revisor lê o texto do documento (sem as fórmulas) e aponta erros de gramática, ortografia e estilo. Tudo roda no seu computador: o texto nunca sai da máquina. Os componentes grandes são baixados uma vez, só se você quiser.</div><div class="om-lista"></div></div>';
    document.body.appendChild(fundo);
    let vivo = true, tempo = null;
    const fecha = () => { vivo = false; clearTimeout(tempo); fundo.remove(); document.removeEventListener('keydown', tc, true); if (aoMudar) aoMudar(); };
    const tc = ev => { if (ev.key === 'Escape') { ev.stopPropagation(); fecha(); } };
    document.addEventListener('keydown', tc, true);
    fundo.querySelector('[data-x]').onclick = fecha;
    fundo.addEventListener('mousedown', ev => { if (ev.target === fundo) fecha(); });
    const tam = mb => mb >= 1000 ? (mb / 1000).toFixed(2).replace('.', ',') + ' GB' : mb + ' MB';
    const carrega = async () => {
      if (!vivo) return;
      let e; try { e = await T.api('/api/gramatica/estado'); } catch (x) { return; }
      const inst = e.instalando || {}, baixando = Object.values(inst).some(v => v && !v.ok && !v.erro), lista = fundo.querySelector('.om-lista'), ms = e.motores || {};
      const prog = v => `<div class="om-acao">${esc(v.msg)} <progress value="${Math.round((v.pct || 0) * 100)}" max="100"></progress></div>`;
      const etiqueta = (ok, incl) => incl ? '<span class="om-tag">já incluído</span>' : ok ? '<span class="om-tag ok">instalado</span>' : '<span class="om-tag aviso">não instalado</span>';
      let h = `<label class="om-card"><input type="radio" name="gr-mt" value="auto" ${e.motor === 'auto' ? 'checked' : ''}> <b>Automático</b> <span class="nota">— usa o melhor revisor instalado (hoje: ${esc((ms[e.motor_em_uso] || {}).nome || e.motor_em_uso)})</span></label>`;
      // LanguageTool
      { const m = ms.languagetool || {}, ok = e.instalado, v = inst.lt; let acao = '';
        if (v && !v.ok && !v.erro) acao = prog(v);
        else if (!ok) acao = `<div class="om-acao"><button type="button" class="btn sm primary" data-baixa="lt">Baixar (${tam(m.mb || e.mb_lt)})</button>${v && v.erro ? ` <span class="om-erro">${esc(v.msg)}</span>` : ''}</div>`;
        else acao = `<div class="om-acao"><button type="button" class="btn sm" data-remove="lt">Remover do computador</button></div>`;
        h += `<label class="om-card"><div class="om-lin"><span><input type="radio" name="gr-mt" value="languagetool" ${e.motor === 'languagetool' ? 'checked' : ''} ${!ok ? 'disabled' : ''}> <b>${esc(m.nome || 'LanguageTool')}</b> ${e.motor_em_uso === 'languagetool' ? '<span class="om-tag ok">em uso</span>' : ''} ${etiqueta(ok, false)}</span><span class="nota">6 idiomas · ~1 GB de memória · ${tam(m.mb || e.mb_lt)}</span></div><div class="nota om-desc">${esc(m.desc || '')}</div>${acao}</label>`; }
      // Harper
      { const m = ms.harper || {}, ok = e.harper, v = inst.harper; let acao = '';
        if (v && !v.ok && !v.erro) acao = prog(v);
        else if (!ok) acao = `<div class="om-acao"><button type="button" class="btn sm primary" data-baixa="harper">Baixar (${tam(m.mb || e.mb_harper)})</button>${v && v.erro ? ` <span class="om-erro">${esc(v.msg)}</span>` : ''}</div>`;
        else acao = `<div class="om-acao"><button type="button" class="btn sm" data-remove="harper">Remover do computador</button></div>`;
        h += `<label class="om-card"><div class="om-lin"><span><input type="radio" name="gr-mt" value="harper" ${e.motor === 'harper' ? 'checked' : ''} ${!ok ? 'disabled' : ''}> <b>${esc(m.nome || 'Harper')}</b> ${e.motor_em_uso === 'harper' ? '<span class="om-tag ok">em uso</span>' : ''} ${etiqueta(ok, false)}</span><span class="nota">só inglês · sem Java · ${tam(m.mb || e.mb_harper)}</span></div><div class="nota om-desc">${esc(m.desc || '')}</div>${acao}</label>`; }
      // Java (componente do LanguageTool)
      { const v = inst.jre, ok = e.java; let acao = '';
        if (v && !v.ok && !v.erro) acao = prog(v);
        else if (!ok) acao = `<div class="om-acao"><button type="button" class="btn sm primary" data-baixa="jre">Baixar (${tam(e.mb_jre)})</button>${v && v.erro ? ` <span class="om-erro">${esc(v.msg)}</span>` : ''}</div>`;
        else acao = `<div class="om-acao muted">Java ${e.java_versao}${e.java_caminho ? ' em ' + esc(e.java_caminho) : ''}</div>`;
        h += `<div class="om-card om-comp"><div class="om-lin"><span><b>Java 17</b> ${etiqueta(ok, false)} <span class="om-tag">componente do LanguageTool</span></span><span class="nota">${tam(e.mb_jre)}</span></div><div class="nota om-desc">O LanguageTool precisa do Java 17 ou mais novo. Se já houver um no computador (por exemplo, o do Android Studio), ele é usado e nada é baixado.</div>${acao}</div>`; }
      // regras do WTeX
      { const m = ms.wtex || {};
        h += `<label class="om-card"><div class="om-lin"><span><input type="radio" name="gr-mt" value="wtex" ${e.motor === 'wtex' ? 'checked' : ''}> <b>${esc(m.nome || 'Regras do WTeX')}</b> ${e.motor_em_uso === 'wtex' ? '<span class="om-tag ok">em uso</span>' : ''} <span class="om-tag">já incluído</span></span><span class="nota">só estilo · sem memória extra</span></div><div class="nota om-desc">${esc(m.desc || '')}</div></label>`; }
      lista.innerHTML = h;
      lista.querySelectorAll('input[name=gr-mt]').forEach(r => r.onchange = async () => { await T.post('/api/gramatica/escolher', { id: r.value }); T.aviso('Revisor: ' + (r.value === 'auto' ? 'automático' : r.value), 2200); carrega(); });
      lista.querySelectorAll('[data-baixa]').forEach(b => b.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); b.disabled = true; await T.post('/api/gramatica/instalar', { que: b.dataset.baixa }); carrega(); });
      lista.querySelectorAll('[data-remove]').forEach(b => b.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); if (!confirm('Apagar ' + (b.dataset.remove === 'harper' ? 'o Harper' : 'o LanguageTool') + ' deste computador? Você pode baixar de novo depois.')) return; await T.post('/api/gramatica/remover', { id: b.dataset.remove }); carrega(); });
      clearTimeout(tempo); if (vivo) tempo = setTimeout(carrega, baixando ? 1000 : 4000);
    };
    carrega();
  }
  /** campo "Verificar uma frase": usa o mesmo revisor do documento e explica cada apontamento */
  let fraseGuardada = '';
  function montaFrase(c, UI) {
    const el = id => c.querySelector('#' + id), caixa = el('grf-res'), campo = el('grf-txt'), E = window.TexExplica;
    let itens = [], verificado = null, corrigida = '';
    campo.value = fraseGuardada;
    campo.oninput = () => { fraseGuardada = campo.value; if (verificado !== null && campo.value !== verificado) caixa.classList.add('velho'); };
    c.querySelector('.gr-frase').addEventListener('toggle', ev => { if (T.opc) { T.opc.gramFraseFechada = !ev.target.open; T.salvaOpc && T.salvaOpc(); } });
    const marcada = (texto, its) => {          // a frase com cada trecho apontado destacado e numerado
      let h = '', p = 0; its.forEach((d, k) => { const a = Math.max(p, d.ini); if (d.fim <= a) { h += `<sup>${k + 1}</sup>`; return; } h += esc(texto.slice(p, a)) + `<mark data-k="${k}">${esc(texto.slice(a, d.fim))}</mark><sup>${k + 1}</sup>`; p = d.fim; }); return h + esc(texto.slice(p));
    };
    const nomes = { languagetool: 'LanguageTool', harper: 'Harper', wtex: 'Regras do WTeX' };
    async function vai() {
      const texto = campo.value.trim(); if (!texto) { T.aviso('Digite uma frase.', 2000); campo.focus(); return; }
      if (texto.length > 3000) { T.aviso('Este campo é para uma frase ou um parágrafo curto (até 3000 caracteres). Para textos longos, use “Verificar o documento”.', 5000); return; }
      if (!UI || !E) { caixa.innerHTML = '<div class="ferr-e">O módulo de gramática não carregou.</div>'; return; }
      if (campo.value !== texto) campo.value = texto;
      const bt = el('grf-vai'); bt.disabled = true; caixa.classList.remove('velho'); caixa.innerHTML = '<div class="muted small">Verificando…</div>';
      try {
        let e = null; try { e = await T.api('/api/gramatica/estado'); } catch (x) { e = null; }
        if (e && e.motor_em_uso === 'languagetool' && (!e.instalado || !e.java)) { caixa.innerHTML = '<div class="ferr-e">O LanguageTool não está pronto: instale ou escolha outro revisor acima.</div>'; return; }
        const escolhido = el('grf-idioma').value, idioma = escolhido === 'auto' ? E.idiomaDaFrase(texto) : escolhido;
        const r = await UI.analisa(texto, { idioma, onMsg: m => { caixa.innerHTML = `<div class="muted small">${esc(m)}</div>`; } });
        if (!r.ok) { caixa.innerHTML = `<div class="ferr-e">${esc(r.erro || 'Falhou.')}</div>`; return; }
        itens = r.itens.filter(d => texto.slice(d.ini, d.fim)); verificado = texto;
        const fix = E.corrige(texto, itens); corrigida = fix.texto;
        let h = `<div class="small muted">Revisor: <b>${esc(nomes[r.motor] || r.motor)}</b> · idioma ${esc(r.idioma)} · ${itens.length ? itens.length + ' apontamento' + (itens.length > 1 ? 's' : '') : 'nenhum apontamento'}</div>`;
        if (r.motor === 'wtex') h += '<div class="ferr-aviso small">O revisor atual (regras do WTeX) só conhece alguns erros comuns e avisos de estilo. Para corrigir gramática de verdade, escolha o LanguageTool acima.</div>';
        if (r.motor === 'harper' && r.aviso) h += `<div class="ferr-aviso small">${esc(r.aviso)} Para esta frase, escolha o LanguageTool.</div>`;
        if (!itens.length) h += '<div class="grf-ok">✓ Nada encontrado. Isso não garante que a frase está certa: nenhum revisor pega todos os erros.</div>';
        else {
          h += `<div class="grf-frase">${marcada(texto, itens)}</div>`;
          if (fix.aplicadas) h += `<div class="grf-corr"><div class="small muted">SUGESTÃO DE FRASE (primeira correção de ${fix.aplicadas === itens.length ? 'cada apontamento' : fix.aplicadas + ' dos ' + itens.length + ' apontamentos'}; confira antes de usar)</div><div class="grf-nova">${esc(corrigida)}</div><div class="gr-bt"><button class="btn sm" data-copia="1">Copiar</button><button class="btn sm" data-usa="1" title="Põe a sugestão no campo e verifica de novo">Usar e verificar de novo</button></div></div>`;
          h += itens.map((d, k) => {
            const x = E.explica(d), trecho = texto.slice(d.ini, d.fim);
            return `<div class="grf-it" data-k="${k}"><div class="grf-cab"><b>${k + 1}.</b> <mark>${esc(trecho)}</mark> <span class="grf-tipo">${esc(x ? x.tipo : (d.categoria || 'Apontamento'))}</span></div>
              ${(d.sug || []).length ? `<div class="gr-bt"><span class="small muted">Trocar por:</span>${d.sug.slice(0, 5).map((s, q) => `<button class="btn sm" data-q="${q}">${s === '' ? '(apagar)' : esc(s)}</button>`).join('')}</div>` : '<div class="small muted">Sem troca automática: reescreva o trecho.</div>'}
              <div class="grf-msg"><span class="small muted">Revisor:</span> ${esc(d.msg)}</div>
              ${x ? `<div class="grf-porque"><b>Por quê:</b> ${esc(x.porque)}</div>${x.errado ? `<div class="grf-ex"><span class="small muted">Exemplo da regra</span><span class="grf-x">✗ ${esc(x.errado)}</span><span class="grf-c">✓ ${esc(x.certo)}</span></div>` : ''}` : '<div class="grf-porque muted small">O WTeX ainda não tem uma explicação própria para esta regra: vale a mensagem do revisor acima.</div>'}
              <div class="muted small">regra ${esc(d.regra || '')}</div></div>`;
          }).join('');
        }
        caixa.innerHTML = h;
      } catch (x) { caixa.innerHTML = `<div class="ferr-e">${esc(x.message)}</div>`; } finally { bt.disabled = false; }
    }
    const poe = t => { campo.value = t; fraseGuardada = t; vai(); };
    caixa.onclick = ev => {
      if (ev.target.closest('[data-copia]')) { copia(corrigida); return; }
      const velho = campo.value !== verificado;
      if (ev.target.closest('[data-usa]')) { if (velho) { T.aviso('A frase mudou: verifique de novo.', 2500); return; } poe(corrigida); return; }
      const m = ev.target.closest('mark[data-k]'); if (m) { const alvo = caixa.querySelector(`.grf-it[data-k="${m.dataset.k}"]`); if (alvo) { alvo.scrollIntoView({ block: 'nearest' }); alvo.classList.add('pisca'); setTimeout(() => alvo.classList.remove('pisca'), 1200); } return; }
      const q = ev.target.closest('[data-q]'), it = ev.target.closest('.grf-it');
      if (q && it) { if (velho) { T.aviso('A frase mudou: verifique de novo.', 2500); return; } const d = itens[+it.dataset.k]; poe(verificado.slice(0, d.ini) + d.sug[+q.dataset.q] + verificado.slice(d.fim)); }
    };
    el('grf-vai').onclick = vai;
    el('grf-sel').onclick = () => { if (!trSel) { T.aviso('Selecione um trecho no TeX ou no Visual primeiro.', 2500); return; } campo.value = trSel.texto.trim(); fraseGuardada = campo.value; vai(); };
    campo.addEventListener('keydown', ev => { if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); vai(); } });
  }
  function abaGramatica(c) {
    const UI = window.TexGramaticaUI, grApi = () => T.api('/api/gramatica/estado');
    c.innerHTML = `<div class="nota">Verifica a <b>gramática e o estilo</b> do texto com o <b>LanguageTool</b>, que roda só neste computador: o documento nunca sai da máquina. Fórmulas, comandos, ambientes e comentários são ignorados. Nomes e termos de Matemática/Física (Lipschitz, Sobolev, subharmônica…) não são tratados como erro, e há avisos de estilo para provas (“obviamente”, “é fácil ver que”…). Os apontamentos aparecem sublinhados no TeX e no botão ✖/⚠ do topo.</div>
      <div id="gr-estado" class="ferr-bloco"></div>
      <details class="de-det gr-frase" ${(T.opc && T.opc.gramFraseFechada) ? '' : 'open'}><summary>Verificar uma frase (com explicações)</summary>
        <textarea id="grf-txt" class="campo" rows="3" spellcheck="false" placeholder="Digite ou cole uma frase e aperte Enter (Shift+Enter pula linha). Fórmulas entre $…$ são ignoradas."></textarea>
        <div class="row ferr-lin"><select id="grf-idioma" class="campo" title="Idioma da frase"><option value="auto">Idioma: automático</option>${GR_IDIOMAS.slice(1).map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('')}</select><button class="btn primary" id="grf-vai">✎ Verificar a frase</button><button class="btn sm" id="grf-sel" title="Traz o trecho selecionado no TeX ou no Visual">Pegar seleção</button></div>
        <div id="grf-res" class="grf-res"></div></details>
      <div class="mt small muted">DOCUMENTO INTEIRO</div>
      <div class="row ferr-lin"><select id="gr-idioma" class="campo">${GR_IDIOMAS.map(([v, n]) => `<option value="${v}" ${((T.opc && T.opc.gramIdioma) || 'auto') === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select>
        <button class="btn primary" id="gr-verifica">✎ Verificar o documento</button><button class="btn sm" id="gr-limpa" title="Tira os sublinhados de gramática">Limpar</button><button class="btn sm" id="gr-para" title="Desliga o servidor do LanguageTool (libera a memória)">Desligar</button></div>
      <label class="ck" title="Depois de ~2,5 s sem digitar, verifica o texto de novo (só os trechos que mudaram); os sublinhados acompanham o que você escreve"><input type="checkbox" id="gr-auto" ${(T.opc && T.opc.gramAuto) ? 'checked' : ''}> Verificar automaticamente enquanto escrevo</label>
      <div id="gr-res" class="nota"></div><div id="gr-lista" class="gr-lista"></div>`;
    const el = id => c.querySelector('#' + id); let timerEst = 0;
    async function desenhaEstado() {
      let e; try { e = await grApi(); } catch (x) { if (el('gr-estado')) el('gr-estado').innerHTML = `<div class="ferr-vazio">${esc(x.message)}</div>`; return null; }
      if (!el('gr-estado')) return null;          // a aba mudou enquanto o estado chegava
      const inst = e.instalando || {}, baixando = Object.entries(inst).filter(([, v]) => v && !v.ok && !v.erro);
      const linha = (k, nome, mb, url) => { const v = inst[k]; return `<div class="gr-inst"><b>${nome}</b> <span class="muted small">(≈ ${mb} MB)</span> ${v ? `<span class="${v.erro ? 'ferr-e' : 'muted'}">${esc(v.msg)}${v.pct && !v.ok && !v.erro ? ' · ' + Math.round(v.pct * 100) + '%' : ''}</span>` : `<button class="btn sm" data-gr-inst="${k}">Baixar</button>`}<div class="muted small">Fonte: ${esc(url)}</div></div>`; };
      const em = e.motor_em_uso, ms = e.motores || {}, nomeEm = ms[em] ? ms[em].nome : em;
      let h = `<div class="gr-resumo"><span>Revisor: <b>${esc(nomeEm)}</b>${e.motor === 'auto' ? ' <span class="muted small">(automático)</span>' : ''} ${em === 'languagetool' ? (e.rodando ? '<span class="ferr-ok small">● ligado</span>' : '<span class="muted small">(liga na primeira verificação)</span>') : ''}</span><button class="btn sm" id="gr-rev">Escolher, baixar ou remover revisores…</button></div>`;
      if (e.erro) h += `<div class="ferr-e small">${esc(e.erro)}</div>`;
      el('gr-estado').innerHTML = h;
      const bRev = el('gr-estado').querySelector('#gr-rev'); if (bRev) bRev.onclick = () => abreRevisores(desenhaEstado);
      el('gr-estado').querySelectorAll('input[name=gr-motor]').forEach(r => { r.onchange = async () => { await T.post('/api/gramatica/escolher', { id: r.value }); desenhaEstado(); }; });
      el('gr-estado').querySelectorAll('[data-gr-rem]').forEach(b => { b.onclick = async () => { if (!b.dataset.conf) { b.dataset.conf = '1'; b.textContent = 'Apagar mesmo?'; setTimeout(() => { b.dataset.conf = ''; b.textContent = 'Remover'; }, 3000); return; } await T.post('/api/gramatica/remover', { id: 'languagetool' }); desenhaEstado(); }; });
      el('gr-estado').querySelectorAll('[data-gr-inst]').forEach(b => { b.onclick = async () => { b.disabled = true; await T.post('/api/gramatica/instalar', { que: b.dataset.grInst }); desenhaEstado(); }; });
      clearTimeout(timerEst); if (baixando.length && c.isConnected) timerEst = setTimeout(desenhaEstado, 1200);
      return e;
    }
    let geracaoGr = 0;
    let gramRodou = false;          // a revisão de gramática só vale depois de clicar em Verificar: antes disso a lista mostra só a ortografia e avisa que falta a revisão
    function lista() {
      if (!c.isConnected) return;
      const itsG = (T.problemas && T.problemas.itensGram()) || [], box = el('gr-lista'), txt = T.problemas ? T.problemas.textoAtual() : '';
      const O = T.ortografia, itsO = [], revisado = gramRodou || itsG.length > 0;          // palavras fora do dicionário (as mesmas sublinhadas de vermelho no TeX): entram na lista só junto com a revisão (depois de Verificar); o sublinhado no TeX e no Visual continua sempre
      if (revisado && O && O.ativo()) O.itens(txt).filter(x => !itsG.some(g => g.ini < x.fim && g.fim > x.ini)).slice(0, 150).forEach(x => itsO.push({ orto: true, ini: x.ini, fim: x.fim, linha: txt.slice(0, x.ini).split('\n').length, regra: 'ORTOGRAFIA_WTEX',
        msg: 'Palavra fora do dicionário: “' + x.palavra + '”', sug: [], palavra: x.palavra }));          // as sugestões chegam aos poucos, depois de a lista aparecer
      const its = itsO.concat(itsG);
      const cabSec = k => (k === 0 && itsO.length ? `<div class="gr-sec"><b>Ortografia</b> <span class="muted small">${itsO.length} palavra${itsO.length > 1 ? 's' : ''} fora do dicionário (as sublinhadas de vermelho no TeX)</span></div>` : '')
        + (k === itsO.length && itsG.length ? `<div class="gr-sec"><b>Gramática e estilo</b> <span class="muted small">${itsG.length} apontamento${itsG.length > 1 ? 's' : ''} da revisão</span></div>` : '');
      const rodape = revisado && !itsG.length ? '<div class="gr-sec"><b>Gramática e estilo</b> <span class="muted small">a revisão não encontrou apontamentos</span></div>' : '';
      if (!its.length) { box.innerHTML = rodape; return; }
      const ortog = d => d.orto || /MORFOLOGIK|HUNSPELL|SPELLER|SPELLING/i.test(d.regra || '');
      box.innerHTML = its.slice(0, 200).map((d, k) => `${cabSec(k)}<div class="gr-it" data-k="${k}"><div class="gr-msg"><span class="muted small">l.${d.linha}</span> ${esc(d.msg)}</div><div class="gr-ctx">…${esc(txt.slice(Math.max(0, d.ini - 30), d.ini))}<mark>${esc(txt.slice(d.ini, d.fim))}</mark>${esc(txt.slice(d.fim, d.fim + 30))}…</div>
        <div class="gr-bt">${d.sug.slice(0, 4).map((s, q) => `<button class="btn sm" data-q="${q}" title="${esc(s.rotulo)}">${esc(s.rotulo.replace(/^Trocar por /, '→ '))}</button>`).join('')}<button class="btn sm" data-ir="1">Ir</button>${ortog(d) ? '<button class="btn sm" data-dic="1" title="A palavra deixa de ser marcada em todos os documentos (dados/gramatica_dicionario.txt)">Adicionar ao dicionário</button>' : ''}<button class="btn sm" data-ign="1" title="${d.orto ? 'Não marca esta palavra até fechar o programa' : 'Esconde todos os apontamentos desta regra neste documento'}">${d.orto ? 'Ignorar palavra' : 'Ignorar regra'}</button></div></div>`).join('') + rodape + (its.length > 200 ? `<div class="muted small">…e mais ${its.length - 200}.</div>` : '');
      const gen = ++geracaoGr, faltam = its.map((d, k) => [d, k]).filter(([d]) => d.orto && !d.sug.length).slice(0, 200);
      if (O && faltam.length) O.sugereAos(faltam.map(([d]) => d.palavra), (i, w, sug) => {
        const [d, k] = faltam[i]; d.sug = sug.map(s => ({ rotulo: 'Trocar por “' + s + '”', edits: [{ de: d.ini, ate: d.fim, texto: s }] }));
        const bt = box.querySelector(`.gr-it[data-k="${k}"] .gr-bt`); if (bt) bt.insertAdjacentHTML('afterbegin', d.sug.slice(0, 4).map((s, q) => `<button class="btn sm" data-q="${q}" title="${esc(s.rotulo)}">${esc(s.rotulo.replace(/^Trocar por /, '→ '))}</button>`).join(''));
      }, () => gen === geracaoGr && c.isConnected);
      box.onclick = async ev => {
        const it = ev.target.closest('.gr-it'); if (!it) return; const d = its[+it.dataset.k];
        const q = ev.target.closest('[data-q]');
        if (q) { T.problemas.aplica(d, +q.dataset.q); lista(); setTimeout(verifica, 250); return; }
        if (ev.target.closest('[data-ign]')) { if (d.orto) O.ignora(txt.slice(d.ini, d.fim)); else T.problemas.ignoraRegra(d); lista(); return; }
        if (ev.target.closest('[data-dic]') && d.orto) { const w = txt.slice(d.ini, d.fim); O.adiciona(w); T.aviso('“' + w + '” adicionada ao dicionário.', 3000); lista(); return; }
        if (ev.target.closest('[data-dic]')) { const w = T.problemas.textoAtual().slice(d.ini, d.fim).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, ''); if (w && await UI.adicionaPalavra(w)) { T.aviso('“' + w + '” adicionada ao dicionário.', 2000); verifica(); } return; }
        if (T.hooks.irNoTex) T.hooks.irNoTex({ linha: d.linha, ini: d.ini, fim: d.fim });
      };
    }
    const resumo = r => {
      if (!r) return; if (r.ok === false) { el('gr-res').innerHTML = `<span class="ferr-e">${esc(r.erro || 'Falhou.')}</span>`; return; }
      el('gr-res').innerHTML = `${r.itens.length ? `<b>${r.itens.length}</b> apontamento${r.itens.length > 1 ? 's' : ''}` : '<b>Nenhum apontamento</b>'} · idioma ${esc(r.idioma)} · ${r.lotes} trecho${r.lotes > 1 ? 's' : ''} (${r.novos} novo${r.novos === 1 ? '' : 's'}) · ${(r.ms / 1000).toFixed(1)} s${r.descartados ? ` · ${r.descartados} descartado${r.descartados > 1 ? 's' : ''} por não bater com o texto` : ''}${r.auto ? ' · automático' : ''}`;
    };
    async function verifica() {
      if (UI.ocupado()) return; const e = await desenhaEstado(); if (!e || (e.motor_em_uso === 'languagetool' && (!e.instalado || !e.java))) { el('gr-res').textContent = 'Instale o que falta acima (ou escolha as regras do WTeX) para verificar.'; return; }
      const bt = el('gr-verifica'); bt.disabled = true; const sel = el('gr-idioma').value; if (T.opc) { T.opc.gramIdioma = sel; T.salvaOpc && T.salvaOpc(); }
      try { const r = await UI.verifica({ idioma: sel, onMsg: m => { el('gr-res').textContent = m; } }); gramRodou = true; resumo(r); lista(); desenhaEstado(); } catch (x) { el('gr-res').innerHTML = `<span class="ferr-e">${esc(x.message)}</span>`; } finally { bt.disabled = false; }
    }
    el('gr-verifica').onclick = verifica;
    T.hooks.listaGram = lista;
    montaFrase(c, UI);
    el('gr-limpa').onclick = () => { T.problemas.limpaGramatica(); gramRodou = false; lista(); el('gr-res').textContent = ''; };
    el('gr-para').onclick = async () => { await T.post('/api/gramatica/parar', {}); desenhaEstado(); };
    el('gr-auto').onchange = ev => { UI.defineAuto(ev.target.checked); if (ev.target.checked) el('gr-res').textContent = 'Verificação automática ligada: roda sozinha ~2,5 s depois que você para de digitar.'; };
    const solta = UI.ouve(r => { if (!c.isConnected) { solta(); return; } if (r.desligou) { el('gr-auto').checked = false; desenhaEstado(); } if (r.ocupado === true) el('gr-res').textContent = 'Verificando em segundo plano…'; else if (r.itens) { resumo(r); lista(); } else if (r.ok === false) resumo(r); });
    desenhaEstado(); lista();
  }

  /* ---------------------------------------------------------------- Tabelas de resultados prontos (tabelas.js) */
  function abaTabelas(c) {
    const CATS = window.TexTabelas || [];
    let atual = (T.opc && T.opc.tabCat) || CATS[0].id, filtro = '';
    c.innerHTML = `<div class="nota">Resultados prontos: derivadas, integrais, limites, séries, trigonometria, álgebra, geometria, EDOs, Laplace, álgebra linear, estatística e física. Clique em <b>Copiar</b> ou insira no documento.</div>
      <div class="row ferr-lin"><input type="search" id="tb-q" class="campo" placeholder="Buscar em todas as tabelas (ex.: seno, gaussiana, Stirling)…" style="flex:1;min-width:200px" autocomplete="off" spellcheck="false"></div>
      <div class="row ferr-lin tb-catbar"><span class="muted small">Categoria</span><div class="wf-grp"><button type="button" class="btn sm wf-grp-b" id="tb-catbt" aria-haspopup="true"></button><div class="wf-menu tb-catmenu" id="tb-catmenu" hidden></div></div></div>
      <div class="tb-cats" id="tb-cats" hidden>${CATS.map(k => `<button class="btn sm" data-cat="${k.id}" title="${esc(k.nome)}">${esc(k.icone)} ${esc(k.nome)}</button>`).join('')}</div>
      <div class="tb-lista" id="tb-lista"></div>`;
    const lista = c.querySelector('#tb-lista');
    const linha = (nome, tex, grupo) => `<div class="tb-item" data-tex="${esc(tex)}"><div class="tb-nome">${esc(nome)}${grupo ? ` <span class="muted">· ${esc(grupo)}</span>` : ''}</div>
      <div class="tb-form">${matTab(tex)}</div><div class="tb-bt"><button class="btn sm" data-i="cp">Copiar</button><button class="btn sm" data-i="eq">Inserir equação</button><button class="btn sm" data-i="in">No texto</button></div></div>`;
    const desenha = () => {
      c.querySelectorAll('[data-cat]').forEach(b => b.classList.toggle('on', !filtro && b.dataset.cat === atual));
      const q = filtro.trim().toLowerCase(); let h = '';
      if (q) {
        let n = 0;
        CATS.forEach(k => k.grupos.forEach(g => g.itens.forEach(([nome, tex]) => { if (n < 60 && (nome.toLowerCase().includes(q) || tex.toLowerCase().includes(q) || g.nome.toLowerCase().includes(q))) { h += linha(nome, tex, k.nome + ' › ' + g.nome); n++; } })));
        h = (h || '<div class="ferr-vazio">Nada encontrado.</div>') + (n >= 60 ? '<div class="nota">Mostrando as 60 primeiras; refine a busca.</div>' : '');
      } else {
        const k = CATS.find(x => x.id === atual) || CATS[0];
        h = k.grupos.map(g => `<div class="tb-grupo">${esc(g.nome)}</div>` + g.itens.map(([nome, tex]) => linha(nome, tex)).join('')).join('');
      }
      lista.innerHTML = h; lista.scrollTop = 0;
    };
    const catBt = c.querySelector('#tb-catbt'), catMenu = c.querySelector('#tb-catmenu');
    catMenu.innerHTML = CATS.map(k => `<button type="button" class="wf-mi" data-catm="${k.id}">${esc(k.icone)} ${esc(k.nome)}</button>`).join('');
    const rotCat = () => { const k = CATS.find(x => x.id === atual) || CATS[0]; catBt.innerHTML = esc(k.icone + ' ' + k.nome) + ' <span class="wf-seta">▾</span>'; };
    catBt.addEventListener('click', ev => { ev.stopPropagation(); catMenu.hidden = !catMenu.hidden; });
    catMenu.addEventListener('click', ev => { const b = ev.target.closest('[data-catm]'); if (!b) return; catMenu.hidden = true; atual = b.dataset.catm; filtro = ''; c.querySelector('#tb-q').value = ''; T.opc.tabCat = atual; T.salvaOpc(); desenha(); rotCat(); });
    document.addEventListener('click', ev => { if (!ev.target.closest('.tb-catbar')) catMenu.hidden = true; });
    rotCat();
    c.querySelector('#tb-cats').addEventListener('click', ev => { const b = ev.target.closest('[data-cat]'); if (!b) return; atual = b.dataset.cat; filtro = ''; c.querySelector('#tb-q').value = ''; T.opc.tabCat = atual; T.salvaOpc(); desenha(); });
    c.querySelector('#tb-q').addEventListener('input', ev => { filtro = ev.target.value; desenha(); });
    lista.addEventListener('click', ev => {
      const b = ev.target.closest('[data-i]'); if (!b) return; const tex = b.closest('.tb-item').dataset.tex;
      if (b.dataset.i === 'cp') copia(tex);
      else if (b.dataset.i === 'eq') inserir('\\begin{equation}\n  ' + tex + '\n\\end{equation}');
      else inserir('$' + tex + '$', { emLinha: true });
    });
    desenha();
  }

  /* ---------------------------------------------------------------- Gráfico */
  function abaGrafico(c) {
    c.innerHTML = `<div class="nota">Uma fórmula por linha, só com a variável escolhida. Gera a figura (PNG/PDF, matplotlib) e também o código pgfplots, que o LaTeX desenha sozinho.</div>
      <textarea class="ferr-ta" id="fg-f" rows="3" spellcheck="false">\\sin x
\\frac{x^2}{10}</textarea>
      <div class="row ferr-lin"><label>variável <input id="fg-v" class="campo" size="2" value="x"></label><label>de <input id="fg-a" class="campo" size="5" value="-6"></label><label>até <input id="fg-b" class="campo" size="5" value="6"></label>
        <label>título <input id="fg-t" class="campo" size="16"></label><label><input type="checkbox" id="fg-g" checked> grade</label><button class="btn sm primary" id="fg-go">Pré-visualizar</button></div><div class="ferr-res" id="fg-res"></div>`;
    const pega = () => ({ exprs: c.querySelector('#fg-f').value.split('\n'), variavel: c.querySelector('#fg-v').value || 'x', a: +c.querySelector('#fg-a').value, b: +c.querySelector('#fg-b').value, titulo: c.querySelector('#fg-t').value, grade: c.querySelector('#fg-g').checked, texto: docTexto(), caminho: T.S.caminho || '' });
    c.querySelector('#fg-go').onclick = async () => {
      const box = c.querySelector('#fg-res'); box.innerHTML = '<div class="nota">Gerando…</div>';
      let r; try { r = await post('grafico', pega()); } catch (e) { box.innerHTML = `<div class="ferr-vazio">${esc(e.message)}</div>`; return; }
      if (!r.ok) { box.innerHTML = `<div class="ferr-vazio">${esc(r.erro)}</div>`; return; }
      box.innerHTML = (r.previa ? `<img class="ferr-img" src="${r.previa}" alt="gráfico">` : '') + (r.aviso ? `<div class="nota">${esc(r.aviso)}</div>` : '')
        + `<details><summary>código pgfplots</summary><textarea class="ferr-ta" rows="9" readonly>${esc(r.pgfplots)}</textarea></details>
        <div class="row">${r.previa ? '<button class="btn sm primary" data-i="fig">Inserir figura (salva em figuras/)</button>' : ''}<button class="btn sm" data-i="pgf">Inserir código pgfplots</button><button class="btn sm" data-i="cp">Copiar pgfplots</button></div>`;
      const f = box.querySelector('[data-i=fig]');
      if (f) f.onclick = async () => {
        const s = await post('grafico', Object.assign(pega(), { salvar: true, nome: 'grafico' }));
        if (!s.ok) { T.aviso(s.erro, 5000); return; }
        inserir(s.trecho, { pacotes: ['graphicx'] }); T.aviso('Figura salva em ' + s.arquivo, 4000);
      };
      box.querySelector('[data-i=pgf]').onclick = () => inserir('\\begin{figure}[h]\n  \\centering\n' + r.pgfplots.split('\n').map(l => '  ' + l).join('\n') + '\n  \\caption{Gráfico.}\n\\end{figure}', { pacotes: ['pgfplots'] });
      box.querySelector('[data-i=cp]').onclick = () => copia(r.pgfplots);
    };
  }

  /* ---------------------------------------------------------------- Tabela */
  function abaTabela(c) {
    c.innerHTML = `<div class="nota">Escolha um arquivo CSV/TSV (separador detectado sozinho) ou Excel (.xlsx). Números ficam alinhados à direita e os símbolos especiais do LaTeX são protegidos.</div>
      <div class="row ferr-lin"><input type="file" id="ft-arq" accept=".csv,.tsv,.txt,.xlsx"><label><input type="checkbox" id="ft-cab" checked> primeira linha é cabeçalho</label><label><input type="checkbox" id="ft-dec"> vírgula decimal → ponto</label></div>
      <div class="row ferr-lin"><label>legenda <input id="ft-leg" class="campo" size="22"></label><label>rótulo <input id="ft-rot" class="campo" size="12" placeholder="tab:dados"></label><button class="btn sm primary" id="ft-go">Gerar tabela</button></div><div class="ferr-res" id="ft-res"></div>`;
    c.querySelector('#ft-go').onclick = async () => {
      const box = c.querySelector('#ft-res'), f = c.querySelector('#ft-arq').files[0];
      if (!f) { box.innerHTML = '<div class="ferr-vazio">Escolha um arquivo.</div>'; return; }
      box.innerHTML = '<div class="nota">Lendo…</div>';
      const corpo = { nome: f.name, cabecalho: c.querySelector('#ft-cab').checked, decimal_ponto: c.querySelector('#ft-dec').checked, legenda: c.querySelector('#ft-leg').value, rotulo: c.querySelector('#ft-rot').value };
      if (/\.xlsx$/i.test(f.name)) { const buf = new Uint8Array(await f.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); corpo.xlsx_base64 = btoa(s); }
      else corpo.conteudo = await f.text();
      let r; try { r = await post('tabela', corpo); } catch (e) { box.innerHTML = `<div class="ferr-vazio">${esc(e.message)}</div>`; return; }
      if (!r.ok) { box.innerHTML = `<div class="ferr-vazio">${esc(r.erro)}</div>`; return; }
      box.innerHTML = `<div class="nota">${r.linhas} linhas × ${r.colunas} colunas, alinhamento <code>${esc(r.alinhamento)}</code>${r.truncou ? ' — <b>truncada em 200 linhas</b>' : ''}</div><textarea class="ferr-ta" rows="11" readonly>${esc(r.tex)}</textarea>
        <div class="row"><button class="btn sm primary" data-i="ins">Inserir tabela</button><button class="btn sm" data-i="cp">Copiar</button></div>`;
      box.querySelector('[data-i=ins]').onclick = () => inserir(r.tex, { pacotes: ['booktabs'] });
      box.querySelector('[data-i=cp]').onclick = () => copia(r.tex);
    };
  }

  /* ---------------------------------------------------------------- BibTeX */
  /* a lista \begin{thebibliography} do documento, lida e reescrita onde o documento está aberto (guia TeX ou Visual) */
  const alvoDoDocumento = {
    itens() { const l = window.BibRef.lista(docTexto()); return l ? l.itens : []; },
    troca(itens) {
      const B = window.BibRef, ta = texFoco();
      if (ta && B.lista(ta.value)) { ta.value = B.escreveLista(ta.value, itens); ta.dispatchEvent(new InputEvent('input', { bubbles: true })); if (T.hooks.aplicaTexAgora) T.hooks.aplicaTexAgora(true); return; }
      T.fechaTudo(true);
      const i = T.S.doc.blocos.findIndex(x => x.kind === 'bibliografia');
      if (i >= 0) T.aplicaEdicao(i, B.escreveLista(T.S.doc.blocos[i].src, itens));
      else inserir('\\begin{thebibliography}{9}\n' + itens.map(x => '\\bibitem{' + x.chave + '} ' + x.texto).join('\n') + '\n\\end{thebibliography}');
    },
    documento: () => docTexto(), caminho: () => T.S.caminho
  };
  T.refsAlvo = alvoDoDocumento;          // a janela de Avisos usa o mesmo alvo
  function abaBib(c) {
    c.innerHTML = `<div id="fb-painel"></div><h4>Entrada BibTeX (.bib)</h4><div class="nota">Digite um DOI (10.1137/…), um endereço do arXiv ou o identificador (1706.03762). Só o DOI/identificador vai para a internet (doi.org e arxiv.org).</div>
      <div class="row ferr-lin"><input id="fb-id" class="campo" size="44" placeholder="10.1137/S0036144598347011  ou  arxiv.org/abs/1706.03762"><button class="btn sm" id="fb-go">Gerar entrada</button></div><div class="ferr-res" id="fb-res"></div>`;
    window.BibRef.painel(c.querySelector('#fb-painel'), alvoDoDocumento, { aberta: T.refsAba || 'buscar', bibtex: id => { c.querySelector('#fb-id').value = id; go(); } });
    T.refsAba = '';
    const entrada = async id => {
      const box = c.querySelector('#fb-res'); box.innerHTML = '<div class="nota">Buscando…</div>';
      let r; try { r = await post('bib', { entrada: id }); } catch (e) { box.innerHTML = `<div class="ferr-vazio">${esc(e.message)}</div>`; return; }
      if (!r.ok) { box.innerHTML = `<div class="ferr-vazio">${esc(r.erro)}</div>`; return; }
      box.innerHTML = `<div class="nota">Fonte: ${esc(r.fonte)} — você pode editar a entrada antes de adicionar.</div><textarea class="ferr-ta" id="fb-bib" rows="9" spellcheck="false">${esc(r.bib)}</textarea>
        <div class="row"><button class="btn sm primary" data-i="add">Adicionar ao .bib do documento</button><button class="btn sm" data-i="cite">Inserir \\cite{…}</button><button class="btn sm" data-i="cp">Copiar</button></div><div class="nota" id="fb-msg"></div>`;
      const chaveDe = () => ((c.querySelector('#fb-bib').value.match(/@\w+\s*\{\s*([^,\s]+)/) || [])[1] || '');
      box.querySelector('[data-i=add]').onclick = async () => {
        if (!T.S.caminho) { T.aviso('Salve o documento antes.', 3500); return; }
        const doc = docTexto(), m = /\\(?:bibliography|addbibresource)\s*(?:\[[^\]]*\])?\{([^}]*)\}/.exec(doc), arq = m ? m[1].split(',')[0].trim() : '';
        const a = await post('bib-anexar', { caminho: T.S.caminho, bib: c.querySelector('#fb-bib').value, arquivo: arq ? (/\.bib$/i.test(arq) ? arq : arq + '.bib') : null });
        c.querySelector('#fb-msg').innerHTML = a.ok ? `✓ Adicionado a <b>${esc(a.arquivo)}</b> (chave <code>${esc(a.chave)}</code>).${m ? '' : ' O documento ainda não tem <code>\\bibliography{referencias}</code>: acrescente antes de <code>\\end{document}</code>.'}` : `<span class="ferr-e">${esc(a.erro)}</span>`;
      };
      box.querySelector('[data-i=cite]').onclick = () => { const k = chaveDe(); if (k) inserir('\\cite{' + k + '}', { emLinha: true }); };
      box.querySelector('[data-i=cp]').onclick = () => copia(c.querySelector('#fb-bib').value);
    };
    const go = () => { const q = c.querySelector('#fb-id').value.trim(); if (q) entrada(q); };
    c.querySelector('#fb-go').onclick = go;
    c.querySelector('#fb-id').addEventListener('keydown', ev => { if (ev.key === 'Enter') go(); });
  }
})(window.WTeX);
