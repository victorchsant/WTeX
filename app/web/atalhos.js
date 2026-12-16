/* WTeX — atalhos configuráveis: comentar / descomentar (Ctrl+T / Ctrl+U), negrito e itálico (Ctrl+B / Ctrl+I).
   Valem nos campos de código (guia TeX, editor de código do bloco, janelas) e no texto em edição do Visual/Híbrido; também aparecem no botão direito.
   A tela de configuração abre pelo menu ☰ > Atalhos de teclado e guarda as teclas em opc.atalhos.
   As funções puras (comentaLinhas, envolve, combo) não usam o DOM e têm teste em testes/teste_atalhos.js. */
(function (G) {
  'use strict';
  /* escopo: 'campo' (dentro de código/texto), 'fora' (fora dos campos), 'global'; duas ações conflitam se o escopo se sobrepõe */
  const ACOES = [
    { id: 'comentar', grupo: 'Texto e código', escopo: 'campo', nome: 'Comentar', dica: 'Código: põe % no começo das linhas · Texto: a seleção vira um comentário ※', padrao: 'Ctrl+T' },
    { id: 'descomentar', grupo: 'Texto e código', escopo: 'campo', nome: 'Descomentar', dica: 'Código: tira o % das linhas · Texto: o comentário ※ volta a ser texto', padrao: 'Ctrl+U' },
    { id: 'negrito', grupo: 'Texto e código', escopo: 'campo', nome: 'Negrito', dica: 'Código: \\textbf{…} (\\mathbf{…} em fórmula) · Texto: negrito', padrao: 'Ctrl+B' },
    { id: 'italico', grupo: 'Texto e código', escopo: 'campo', nome: 'Itálico', dica: 'Código: \\textit{…} (\\mathit{…} em fórmula) · Texto: itálico', padrao: 'Ctrl+I' },
    { id: 'formula', grupo: 'Texto e código', escopo: 'campo', nome: 'Inserir fórmula no texto', dica: 'Modos Visual e Híbrido, com o texto em edição', padrao: 'Ctrl+M' },
    { id: 'buscar', grupo: 'Texto e código', escopo: 'global', nome: 'Buscar e substituir', dica: 'Abre a busca no painel em uso (Visual, TeX ou PDF); F3 / Shift+F3 próxima / anterior', padrao: 'Ctrl+F' },
    { id: 'novo', grupo: 'Arquivo', escopo: 'global', nome: 'Novo documento', dica: '', padrao: 'Ctrl+N' },
    { id: 'abrir', grupo: 'Arquivo', escopo: 'global', nome: 'Abrir', dica: '', padrao: 'Ctrl+O' },
    { id: 'salvar', grupo: 'Arquivo', escopo: 'global', nome: 'Salvar', dica: 'Salva o arquivo do formato em uso (Documento, Gráfico ou Animação); com Shift em Gráfico = Salvar como', padrao: 'Ctrl+S' },
    { id: 'compilar', grupo: 'Arquivo', escopo: 'global', nome: 'Compilar', dica: 'Gera o PDF', padrao: 'F5' },
    { id: 'estrutura', grupo: 'Exibição', escopo: 'fora', nome: 'Mostrar / esconder a Estrutura', dica: 'Só fora dos campos de texto (dentro deles vale Negrito)', padrao: 'Ctrl+B' },
    { id: 'barras', grupo: 'Exibição', escopo: 'global', nome: 'Esconder / mostrar todas as barras', dica: '', padrao: 'Ctrl+Shift+B' },
    { id: 'faixa', grupo: 'Exibição', escopo: 'global', nome: 'Mostrar / esconder a faixa de ferramentas', dica: 'Modo Visual', padrao: 'Ctrl+Shift+T' },
    { id: 'telacheia', grupo: 'Exibição', escopo: 'global', nome: 'Tela cheia', dica: '', padrao: 'F11' },
    { id: 'formato1', grupo: 'Formatos', escopo: 'global', nome: 'Formato: Documento', dica: '', padrao: 'Ctrl+Alt+1' },
    { id: 'formato2', grupo: 'Formatos', escopo: 'global', nome: 'Formato: Gráfico', dica: '', padrao: 'Ctrl+Alt+2' },
    { id: 'formato3', grupo: 'Formatos', escopo: 'global', nome: 'Formato: Animação', dica: '', padrao: 'Ctrl+Alt+3' },
    { id: 'formato4', grupo: 'Formatos', escopo: 'global', nome: 'Formato: Biblioteca (TexAnalyst)', dica: '', padrao: 'Ctrl+Alt+4' },
    { id: 'ferramentas', grupo: 'Ferramentas', escopo: 'global', nome: 'Ferramentas (revisar, calcular, gráfico…)', dica: '', padrao: 'Ctrl+Alt+F' },
    { id: 'conferir', grupo: 'Ferramentas', escopo: 'global', nome: 'Conferir contas', dica: 'Confere as equações com o SymPy', padrao: 'Ctrl+Alt+K' },
    { id: 'mostrarpdf', grupo: 'Ferramentas', escopo: 'global', nome: 'Mostrar no PDF', dica: 'Localiza no PDF o trecho em edição', padrao: 'Ctrl+Alt+P' },
    { id: 'atalhos', grupo: 'Ajuda', escopo: 'global', nome: 'Abrir esta janela de atalhos', dica: '', padrao: 'F1' },
    { id: 'ajuda', grupo: 'Ajuda', escopo: 'global', nome: 'Abrir a ajuda', dica: 'Abre no assunto da área em uso', padrao: 'Shift+F1' },
    { id: 'des_sel', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Selecionar', dica: 'Letra sozinha, com o foco no desenho', padrao: 'V' },
    { id: 'des_line', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Linha', dica: '', padrao: 'L' },
    { id: 'des_arrow', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Seta', dica: '', padrao: 'A' },
    { id: 'des_rect', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Retângulo', dica: '', padrao: 'R' },
    { id: 'des_ellipse', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Elipse', dica: '', padrao: 'E' },
    { id: 'des_poly', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Polígono', dica: 'Enter ou botão direito termina', padrao: 'P' },
    { id: 'des_curve', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Curva', dica: '', padrao: 'C' },
    { id: 'des_func', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Gráfico de função', dica: '', padrao: 'G' },
    { id: 'des_axes', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Eixos', dica: '', padrao: 'X' },
    { id: 'des_text', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Texto', dica: '', padrao: 'T' },
    { id: 'des_img', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Imagem', dica: '', padrao: 'I' },
    { id: 'des_nbox', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Caixa de diagrama', dica: '', padrao: 'B' },
    { id: 'des_ndiamond', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Losango de diagrama', dica: '', padrao: 'D' },
    { id: 'des_conn', grupo: 'Desenho (ferramentas)', escopo: 'desenho', nome: 'Conector', dica: '', padrao: 'K' },
    { id: 'des_duplicar', grupo: 'Desenho (edição)', escopo: 'desenho', nome: 'Duplicar a forma selecionada', dica: '', padrao: 'Ctrl+D' },
    { id: 'sim_pausa', grupo: 'Simulação', escopo: 'sim', nome: 'Pausar / continuar', dica: 'Com o foco na simulação', padrao: 'Space' },
    { id: 'lr_tocar', grupo: 'Editor de Vídeo', escopo: 'lrender', nome: 'Tocar / pausar', dica: 'Aba Editor', padrao: 'Space' },
    { id: 'lr_dividir', grupo: 'Editor de Vídeo', escopo: 'lrender', nome: 'Dividir o clipe no cursor', dica: '', padrao: 'S' },
    { id: 'lr_duplicar', grupo: 'Editor de Vídeo', escopo: 'lrender', nome: 'Duplicar o clipe', dica: '', padrao: 'Ctrl+D' },
    { id: 'lr_inicio', grupo: 'Editor de Vídeo', escopo: 'lrender', nome: 'Voltar ao início', dica: '', padrao: 'Home' },
    { id: 'lr_prox', grupo: 'Editor de Vídeo', escopo: 'lrender', nome: 'Quadro seguinte', dica: '', padrao: 'ArrowRight' },
    { id: 'lr_ant', grupo: 'Editor de Vídeo', escopo: 'lrender', nome: 'Quadro anterior', dica: '', padrao: 'ArrowLeft' },
    { id: 'ensaio_prox', grupo: 'Apresentação', escopo: 'ensaio', nome: 'Próximo slide (gravando a narração)', dica: 'Durante a gravação contínua', padrao: 'Space' }
  ];
  /* atalhos que não mudam (só informativos na janela) */
  const FIXOS = [
    ['Edição', 'Ctrl+Z / Ctrl+Y', 'Desfazer e refazer (em Desenho e Simulação também)'],
    ['Edição', 'Ctrl+Shift+Z', 'Refazer'],
    ['Edição', 'Ctrl+C / Ctrl+X / Ctrl+V / Ctrl+A', 'Copiar, recortar, colar e selecionar tudo'],
    ['Edição', 'Ctrl+Enter', 'Aplica a edição aberta (fórmula, bloco, janela de código); no Pygame e no Python = executar'],
    ['Edição', 'Esc', 'Cancela a edição ou fecha a janela'],
    ['Edição', 'Tab / Enter', 'Aceita a sugestão do autocompletar (\\comandos, \\begin{ambientes}, \\cite e \\ref); no comando, Enter só aceita depois de escolher com as setas'],
    ['Edição', 'F3 / Shift+F3', 'Próxima / anterior ocorrência da busca aberta'],
    ['Exibição', 'Ctrl + roda do mouse', 'Zoom do documento e do PDF'],
    ['Desenho', 'Ctrl+A / Delete / setas', 'Selecionar tudo · apagar a forma · mover (Shift = 1 unidade)'],
    ['Desenho', 'Espaço (segurar)', 'Mover a tela'],
    ['Simulação', 'Delete / Esc', 'Apaga a peça selecionada · volta para Selecionar'],
    ['Editor de Vídeo', 'Delete / Ctrl+Z / Ctrl+Y', 'Apagar o clipe, desfazer e refazer'],
    ['Apresentação', 'Esc', 'Encerra a gravação contínua']
  ];
  const RESERVADOS = new Set(['Ctrl+Z', 'Ctrl+Y', 'Ctrl+Shift+Z', 'Ctrl+C', 'Ctrl+V', 'Ctrl+X', 'Ctrl+A', 'Ctrl+Enter', 'Escape', 'F3', 'Shift+F3']);
  const sobrepoe = (x, y) => x === 'global' || y === 'global' || x === y;

  /* ---- funções puras ---- */
  /** tecla do evento -> 'Ctrl+Shift+K' (null se for só uma tecla modificadora) */
  function combo(ev) {
    const k = ev.key; if (!k || ['Control', 'Shift', 'Alt', 'Meta', 'AltGraph'].includes(k)) return null;
    const nome = k === ' ' ? 'Space' : k.length === 1 ? k.toUpperCase() : k;
    return [(ev.ctrlKey || ev.metaKey) ? 'Ctrl' : '', ev.altKey ? 'Alt' : '', ev.shiftKey ? 'Shift' : '', nome].filter(Boolean).join('+');
  }
  /** comenta/descomenta as linhas tocadas pela seleção [s,e]; devolve { a, b, novo }: trocar v[a..b] por novo */
  function comentaLinhas(v, s, e, comentar) {
    const a = v.lastIndexOf('\n', s - 1) + 1, fim = e > s && v[e - 1] === '\n' ? e - 1 : e, f2 = v.indexOf('\n', fim), b = f2 < 0 ? v.length : f2;
    const linhas = v.slice(a, b).split('\n');
    const novas = linhas.map(l => (comentar ? (l.trim() === '' ? l : '% ' + l) : l.replace(/^([ \t]*)% ?/, '$1')));
    return { a, b, novo: novas.join('\n') };
  }
  /** envolve (ou desembrulha) a seleção com \cmd{…}; devolve { a, b, novo, selA, selB } (selA/selB relativos ao início de a) */
  function envolve(v, s, e, cmd) {
    const pre = '\\' + cmd + '{', sel = v.slice(s, e);
    if (sel.startsWith(pre) && sel.endsWith('}') && sel.length > pre.length) { const dentro = sel.slice(pre.length, -1); return { a: s, b: e, novo: dentro, selA: 0, selB: dentro.length }; }
    if (s >= pre.length && v.slice(s - pre.length, s) === pre && v[e] === '}') return { a: s - pre.length, b: e + 1, novo: sel, selA: 0, selB: sel.length };
    return { a: s, b: e, novo: pre + sel + '}', selA: pre.length, selB: pre.length + sel.length };
  }
  /** o evento corresponde ao atalho (mapa: id -> combinação)? ignoraShift = vale com ou sem Shift (ex.: Salvar / Salvar como) */
  function casaMapa(mapa, ev, id, ignoraShift) {
    const k = mapa[id]; if (!k) return false; const c = combo(ev); if (!c) return false;
    return c === k || (!!ignoraShift && c.replace('Shift+', '') === k.replace('Shift+', ''));
  }
  const api = { ACOES, FIXOS, RESERVADOS, combo, comentaLinhas, envolve, sobrepoe, casaMapa };
  G.TexAtalhos = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* ---- no navegador ---- */
  const T = () => G.WTeX, opcs = () => T().opc;
  const mapa = () => { const o = opcs().atalhos || {}, r = {}; ACOES.forEach(a => { r[a.id] = o[a.id] === undefined ? a.padrao : o[a.id]; }); return r; };
  const rotulo = id => mapa()[id] || '';
  api.mapa = mapa; api.rotulo = rotulo; api.casa = (ev, id, ignoraShift) => casaMapa(mapa(), ev, id, ignoraShift);
  const sel = '#cod, .ed-src, .cw-ta';

  function insere(ta, a, b, novo, selA, selB) {
    ta.focus(); ta.setSelectionRange(a, b);
    if (ta._cm || novo.length > 20000 || !document.execCommand('insertText', false, novo)) { ta.setRangeText(novo, a, b, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); }
    ta.setSelectionRange(a + selA, a + selB);
  }
  function emCodigo(ta, id) {
    const v = ta.value, s = ta.selectionStart, e = ta.selectionEnd;
    if (id === 'comentar' || id === 'descomentar') {
      const r = comentaLinhas(v, s, e, id === 'comentar'); if (r.novo === v.slice(r.a, r.b)) return false;
      insere(ta, r.a, r.b, r.novo, 0, r.novo.length); return true;
    }
    const mat = !!(ta._cw && ta._cw.matematica), cmd = (mat ? 'math' : 'text') + (id === 'negrito' ? 'bf' : 'it');
    const r = envolve(v, s, e, cmd); insere(ta, r.a, r.b, r.novo, r.selA, r.selB); return true;
  }
  const marca = () => { const S = T().S; if (S.ed && S.ed.rich) S.ed.rich.estado.mudou = true; };
  function emTexto(raiz, id) {
    const R = G.TexRico, ctx = T().S.ctx;
    raiz.focus({ preventScroll: true });
    let ok = false;
    if (id === 'negrito' || id === 'italico') { ok = document.execCommand(id === 'negrito' ? 'bold' : 'italic'); }
    else if (id === 'comentar') ok = R.comentarSelecao(ctx, marca);
    else ok = R.descomentar(ctx, marca);
    if (ok) raiz.dispatchEvent(new Event('input', { bubbles: true }));
    return ok;
  }
  function executa(id, alvo) {
    const ta = alvo.closest && alvo.closest(sel), raiz = alvo.closest && alvo.closest('.rico');
    if (ta) return emCodigo(ta, id);
    if (raiz && !alvo.closest('math-field')) return emTexto(raiz, id);
    return false;
  }
  document.addEventListener('keydown', ev => {
    if (ev.isComposing || !ev.target || !ev.target.closest) return;
    const c = combo(ev); if (!c) return;
    const m = mapa(), id = ['comentar', 'descomentar', 'negrito', 'italico'].find(k => m[k] && m[k] === c); if (!id) return;
    if (!ev.target.closest(sel + ', .rico') || ev.target.closest('math-field')) return;
    ev.preventDefault(); ev.stopPropagation(); executa(id, ev.target);
  }, true);

  /* ---- botão direito ---- */
  const com = id => { const k = rotulo(id); return k ? ` (${k})` : ''; };
  /** itens para campos de código com seleção (formato do menu de chamadas.js: { texto, acao }) */
  function itensCodigo(ta) {
    if (ta.selectionEnd <= ta.selectionStart) return [];
    const exec = c => () => { ta.focus(); try { document.execCommand(c); } catch (e) { /* ignora */ } };
    return [{ texto: 'Recortar', acao: exec('cut') }, { texto: 'Copiar', acao: exec('copy') },
      { texto: 'Comentar' + com('comentar'), acao: () => emCodigo(ta, 'comentar') }, { texto: 'Remover comentário' + com('descomentar'), acao: () => emCodigo(ta, 'descomentar') },
      { texto: 'Negrito' + com('negrito'), acao: () => emCodigo(ta, 'negrito') }, { texto: 'Itálico' + com('italico'), acao: () => emCodigo(ta, 'italico') }].concat(itemTraduzir(() => ({ texto: ta.value.slice(ta.selectionStart, ta.selectionEnd), origem: ta.id === 'cod' ? 'tex' : 'visual', ini: ta.selectionStart, fim: ta.selectionEnd })));
  }
  /** "Traduzir" nos menus do botão direito (o trecho é lido na hora de abrir o menu, enquanto a seleção existe) */
  function itemTraduzir(le) {
    if (!T().hooks.traduzTrecho) return [];
    const s = le(); if (!s || !String(s.texto || '').trim()) return [];
    return [{ texto: '🌐 Traduzir', acao: () => T().hooks.traduzTrecho(s) }];
  }
  const selecaoVisual = () => { let t = null; try { t = G.TexLatexDaSelecao && G.TexLatexDaSelecao(); } catch (e) { t = null; } return { texto: t || String(getSelection()), origem: 'visual' }; };
  /** itens para o texto em edição do Visual/Híbrido (botão direito sobre a seleção ou sobre um ※) */
  function itensVisual(ev) {
    const R = G.TexRico, chip = ev && ev.target && ev.target.closest && ev.target.closest('.rico .rc-com'), tem = !!R.selecaoDestacavel(), it = [];
    if (tem) it.push({ texto: 'Comentar' + com('comentar'), acao: () => emTexto(document.querySelector('.rico'), 'comentar') });
    if (chip) it.push({ texto: 'Remover comentário' + com('descomentar'), acao: () => { R.descomentar(T().S.ctx, marca, chip); chip.isConnected || marca(); } });
    else if (tem && document.querySelector('.rico .rc-com')) it.push({ texto: 'Remover comentário' + com('descomentar'), acao: () => emTexto(document.querySelector('.rico'), 'descomentar') });
    if (tem) it.push({ texto: 'Negrito' + com('negrito'), acao: () => emTexto(document.querySelector('.rico'), 'negrito') }, { texto: 'Itálico' + com('italico'), acao: () => emTexto(document.querySelector('.rico'), 'italico') });
    if (tem) it.push(...itemTraduzir(selecaoVisual));
    return it;
  }
  document.addEventListener('contextmenu', ev => {
    if (ev.defaultPrevented || ev.shiftKey) return;          // o corretor já abriu o menu dele; Shift+botão direito = menu do navegador
    const ta = ev.target && ev.target.matches && ev.target.matches(sel) ? ev.target : null; if (!ta) return;
    const Tc = T().chamadas, ch = Tc ? Tc.acharChamada(ta.value, ta.selectionStart) : null;
    const lista = (ch ? Tc.itens(ch, true) : []).concat(itensCodigo(ta), T().hooks.itensCodigoExtra ? T().hooks.itensCodigoExtra(ta, ev) : []);
    if (!lista.length || !Tc) return;          // sem seleção nem chamada: segue o menu do navegador (colar etc.)
    ev.preventDefault(); Tc.mostraMenu(ev.clientX, ev.clientY, lista);
  });
  const hooks = () => T().hooks;
  hooks().itensCodigoExtra = hooks().itensCodigoExtra || null;
  api.itensCodigo = itensCodigo; api.itensVisual = itensVisual; api.itemTraduzir = itemTraduzir; api.selecaoVisual = selecaoVisual;

  /* ---- tela de configuração (menu ☰ > Atalhos de teclado, ou a tecla configurada; F1 por padrão) ---- */
  let aberta = null;
  function abre() {
    if (aberta) { aberta.querySelector('.at-busca').focus(); return; }
    const esc = T().esc, f = document.createElement('div'); f.className = 'dlg-fundo'; aberta = f;
    let gravando = null, filtro = '', nota = '';
    const dono = (c, id) => { const m = mapa(), me = ACOES.find(x => x.id === id); return ACOES.filter(x => x.id !== id && m[x.id] === c && sobrepoe(x.escopo, me.escopo)); };
    const conflitos = () => { const m = mapa(), r = new Set(); ACOES.forEach(a => { if (m[a.id] && dono(m[a.id], a.id).length) r.add(a.id); }); return r; };
    const corpo = () => {
      const m = mapa(), conf = conflitos(), q = filtro.trim().toLowerCase();
      const bate = (...xs) => !q || xs.some(x => String(x).toLowerCase().includes(q));
      const grupos = []; ACOES.forEach(a => { let g = grupos.find(x => x[0] === a.grupo); if (!g) grupos.push(g = [a.grupo, []]); g[1].push(a); });
      let html = '';
      grupos.forEach(([g, itens]) => {
        const lin = itens.filter(a => bate(a.nome, a.dica, g, m[a.id])).map(a => `<tr${conf.has(a.id) ? ' class="at-conf"' : ''}><td><b>${esc(a.nome)}</b>${a.dica ? `<br><span class="small muted">${esc(a.dica)}</span>` : ''}${conf.has(a.id) ? '<br><span class="small at-avisa">Esta tecla também está em outra ação do mesmo lugar.</span>' : ''}</td>
          <td><button type="button" class="btn sm at-tecla ${gravando === a.id ? 'on' : ''}" data-grava="${a.id}">${gravando === a.id ? 'Pressione as teclas…' : (esc(m[a.id]) || 'desligado')}</button></td>
          <td><button type="button" class="btn sm" data-padrao="${a.id}" ${m[a.id] === a.padrao ? 'disabled' : ''} title="Voltar para ${esc(a.padrao)}">Padrão</button></td></tr>`);
        if (lin.length) html += `<tr class="at-gr"><th colspan="3">${esc(g)}</th></tr>` + lin.join('');
      });
      const fx = FIXOS.filter(x => bate(x[0], x[1], x[2]));
      if (fx.length) html += `<tr class="at-gr"><th colspan="3">Fixos (não mudam)</th></tr>` + fx.map(x => `<tr class="at-fixo"><td><span class="small muted">${esc(x[0])}</span> ${esc(x[2])}</td><td colspan="2"><kbd>${esc(x[1])}</kbd></td></tr>`).join('');
      return html || '<tr><td colspan="3" class="muted">Nenhum atalho encontrado.</td></tr>';
    };
    const desenhaCorpo = () => { f.querySelector('.at-tab').innerHTML = corpo(); const n = f.querySelector('.at-nota'); n.textContent = nota; n.hidden = !nota; f.querySelector('[data-a="todos"]').disabled = ACOES.every(a => mapa()[a.id] === a.padrao); };
    const monta = () => {
      f.innerHTML = `<div class="dlg-pacotes dlg-atalhos" role="dialog" aria-modal="true"><h3>Atalhos de teclado</h3>
        <p class="small muted">Clique na tecla para trocar (nos atalhos gerais use Ctrl, Alt ou F1–F12; no Desenho, Simulação, Editor de Vídeo e Apresentação vale a tecla sozinha); Backspace desliga o atalho; Esc cancela. Se a tecla já era de outra ação do mesmo lugar, ela passa para esta.</p>
        <input type="search" class="at-busca" placeholder="Buscar por ação ou tecla…" autocomplete="off" spellcheck="false">
        <div class="at-rola"><table class="at-tab"></table></div>
        <p class="small at-nota" hidden></p>
        <div class="dlg-bt"><button type="button" class="btn" data-a="todos">Restaurar todos</button><button type="button" class="btn" data-a="fechar">Fechar</button></div></div>`;
      f.querySelector('.at-busca').addEventListener('input', ev => { filtro = ev.target.value; desenhaCorpo(); });
      desenhaCorpo();
    };
    const salva = (id, c) => {
      const o = Object.assign({}, opcs().atalhos || {}); nota = '';
      if (c) dono(c, id).forEach(x => { o[x.id] = ''; nota = `“${c}” saiu de “${x.nome}” e agora é de “${ACOES.find(y => y.id === id).nome}”.`; });
      o[id] = c; opcs().atalhos = o; T().salvaOpc(); desenhaCorpo();
    };
    const grava = ev => {
      if (!gravando) return;
      ev.preventDefault(); ev.stopPropagation();
      if (ev.key === 'Escape') { gravando = null; desenhaCorpo(); return; }
      if (ev.key === 'Backspace' || ev.key === 'Delete') { const id = gravando; gravando = null; salva(id, ''); return; }
      const c = combo(ev); if (!c) return;
      const ac = ACOES.find(x => x.id === gravando), livre = ['desenho', 'sim', 'lrender', 'ensaio'].includes(ac.escopo);          // nesses lugares vale a tecla sozinha
      if (!livre && !/^(Shift\+)?F\d+$/.test(c) && !/^(Ctrl|Alt)\+/.test(c)) { nota = 'Use Ctrl ou Alt junto com a tecla (ou uma tecla F1–F12).'; desenhaCorpo(); return; }
      if (RESERVADOS.has(c)) { nota = c + ' já tem um uso fixo no programa.'; desenhaCorpo(); return; }
      const id = gravando; gravando = null; salva(id, c);
    };
    const fecha = () => { aberta = null; f.remove(); document.removeEventListener('keydown', tecla, true); };
    const tecla = ev => { if (gravando) { grava(ev); return; } if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(); } };
    f.addEventListener('click', ev => {
      const g = ev.target.closest('[data-grava]'); if (g) { gravando = gravando === g.dataset.grava ? null : g.dataset.grava; nota = ''; desenhaCorpo(); return; }
      const p = ev.target.closest('[data-padrao]'); if (p && !p.disabled) { const a = ACOES.find(x => x.id === p.dataset.padrao); salva(a.id, a.padrao); return; }
      if (ev.target.closest('[data-a="todos"]')) { opcs().atalhos = {}; T().salvaOpc(); nota = 'Todos os atalhos voltaram ao padrão.'; desenhaCorpo(); return; }
      if (ev.target.closest('[data-a="fechar"]') || ev.target === f) fecha();
    });
    monta(); document.addEventListener('keydown', tecla, true); document.body.appendChild(f); f.querySelector('.at-busca').focus();
  }
  /* F1 (ou a tecla configurada) abre a janela */
  document.addEventListener('keydown', ev => { if (api.casa(ev, 'atalhos')) { ev.preventDefault(); abre(); } else if (api.casa(ev, 'ajuda') && G.TexAjuda) { ev.preventDefault(); G.TexAjuda.ajuda(); } }, true);
  api.abre = abre;
})(typeof window !== 'undefined' ? window : globalThis);
