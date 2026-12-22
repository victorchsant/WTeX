/* Diagramas: nós = enunciados (ou notas), setas = relações. Salvo automaticamente em dados/biblioteca.db */

/* ---------- lista de diagramas ---------- */
rota(/^\/diagramas$/, async () => {
  const [lista0, ps] = await Promise.all([api('GET', '/diagramas'), api('GET', '/papers')]);
  /* dentro de uma pasta/sessão (ex.: "Exemplos e testes"), só os diagramas feitos com os artigos dela */
  let lista = lista0, pastaEsc = '';
  if (escopo !== '__todas') {
    try {
      const cfg = await api('GET', '/config'), meus = ps.filter(p => pastaDoArtigo(p, cfg.pasta) === escopo); pastaEsc = escopo;
      const ens = new Set((await Promise.all(meus.map(p => api('GET', '/enunciados?paper=' + p.id)))).flat().map(e => e.id));
      const dados = await Promise.all(lista0.map(d => api('GET', '/diagramas/' + d.id)));
      lista = lista0.filter((d, i) => { const nos = ((dados[i] && (typeof dados[i].dados === 'string' ? JSON.parse(dados[i].dados || '{}') : dados[i].dados)) || {}).nos || [], us = nos.filter(n => n.enun_id); return us.some(n => ens.has(n.enun_id)); });
    } catch (e) { lista = lista0; }
  }
  view(`<div class="card"><div class="row sb"><h2>Diagramas${pastaEsc ? ` <span class="tag" title="Só os diagramas feitos com os artigos desta pasta. Escolha outra em Textos.">📁 ${ESC(pastaEsc)}</span>` : ''}</h2><div class="row"><button class="btn primary" id="novo">＋ Novo diagrama</button><button class="btn" id="ss-abre-dg" title="Abrir um arquivo .wsessao (análises e diagramas) numa pasta com os mesmos PDFs">📂 Abrir sessão…</button>
    <select class="field" id="dp"><option value="">… a partir de um artigo</option>${ps.filter(p => p.n_enunciados).map(p => `<option value="${p.id}">${ESC(p.nome)} (${p.n_enunciados})</option>`).join('')}</select></div></div>
    <p class="muted small" style="margin:6px 0 0">Monte mapas com os enunciados (definições, teoremas…) e ligue-os por relações: usa, implica, generaliza… “A partir de um artigo” já traz todos os enunciados dele e as relações detectadas.</p></div>
    <div class="stats" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">${lista.map(d => `<div class="stat dg-cartao" style="cursor:pointer;position:relative" data-id="${d.id}"><a class="dg-titulo" href="#/diagramas/${d.id}" title="Abrir este diagrama"><b style="font-size:1.05rem">${ESC(d.nome)}</b></a><span>atualizado ${ESC((d.atualizado || '').replace('T', ' ').slice(0, 16))}</span>
      <div class="row" style="margin-top:6px"><a class="btn sm" href="#/diagramas/${d.id}">Abrir</a><button class="btn sm" data-dup="${d.id}">Duplicar</button><button class="btn sm" data-arq="${d.id}" title="Salvar este diagrama, com os artigos analisados que ele usa, como arquivo .wsessao">💾 Arquivo</button></div><button class="dg-x" data-del="${d.id}" title="Excluir este diagrama" aria-label="Excluir este diagrama">✕</button></div>`).join('') || '<div class="muted">Nenhum diagrama ainda.</div>'}</div>`);
  $('#novo').onclick = async () => { const nome = prompt('Nome do diagrama:', 'Novo diagrama'); if (!nome) return; const r = await api('POST', '/diagramas', {nome, dados: dadosVazios()}); location.hash = '#/diagramas/' + r.id; };
  $('#dp').onchange = async ev => {
    const pid = ev.target.value; if (!pid) return;
    const id = await diagramaDoArtigo(+pid, ps.find(x => x.id === +pid).nome); location.hash = '#/diagramas/' + id;
  };
  $$('.stat[data-id]').forEach(c => c.onclick = ev => { if (ev.target.closest('a,button')) return; location.hash = '#/diagramas/' + c.dataset.id; });          // o cartão inteiro abre o diagrama
  $$('[data-arq]').forEach(b => b.onclick = ev => { ev.stopPropagation(); const d = lista.find(x => String(x.id) === b.dataset.arq); salvaSessao({diagramas: [d.id], nome: 'diagrama-' + d.nome.replace(/[^\w-]+/g, '-'), rotulo: 'o diagrama'}); });
  $('#ss-abre-dg').onclick = () => abreSessao('', () => location.reload());
  $$('[data-dup]').forEach(b => b.onclick = async ev => { ev.stopPropagation(); const d = await api('GET', '/diagramas/' + b.dataset.dup); const r = await api('POST', '/diagramas', {nome: d.nome + ' (cópia)', dados: d.dados}); location.hash = '#/diagramas/' + r.id; });
  $$('[data-del]').forEach(b => b.onclick = async ev => { ev.stopPropagation(); const d = lista.find(x => String(x.id) === b.dataset.del); if (!await confirmaJanela('Excluir o diagrama', `O diagrama “${d ? d.nome : ''}” será excluído. Os artigos e enunciados não são afetados, mas esta ação não pode ser desfeita.`, 'Excluir', true)) return; await api('DELETE', '/diagramas/' + b.dataset.del); render(); });
}, 'dg');

/** cria um diagrama com todos os enunciados (e relações) de um artigo; devolve o id */
async function diagramaDoArtigo(pid, nome) {
  const [ens, rels] = await Promise.all([api('GET', '/enunciados?paper=' + pid), api('GET', '/relacoes?paper=' + pid)]);
  const dg = dadosVazios(); let k = 0; const mapa = {};
  ens.forEach(e => { const id = 'n' + (++k); mapa[e.id] = id; dg.nos.push({id, x: 0, y: 0, enun_id: e.id}); });
  rels.forEach(r => { if (mapa[r.origem] && mapa[r.destino]) dg.arestas.push({id: 'a' + (dg.arestas.length + 1), de: mapa[r.origem], para: mapa[r.destino], tipo: r.tipo, rotulo: ''}); });
  dg.cont = {n: k, a: dg.arestas.length};
  const E = {}; ens.forEach(e => E[e.id] = e); layoutCamadas(dg, E); dg.empilhar = true;          // as alturas dos cartões só se sabem na tela: acerta ao abrir
  return (await api('POST', '/diagramas', {nome, dados: dg})).id;
}
const dadosVazios = () => ({nos: [], arestas: [], vista: {x: 40, y: 40, k: 1}, cont: {n: 0, a: 0}, formato: ls.get('formato_seta', 'orto'), anim: ls.get('anim_setas', ''), rotulos: ls.get('rotulos_setas', 'sempre'), espessura: ls.get('espessura_seta', 'normal')});
const FORMATOS_SETA = [['orto', 'em ângulo'], ['reta', 'retas'], ['curva', 'curvas']];
const CAIXAS = {
  forma: ['Forma', [['redonda', 'arredondada'], ['suave', 'cantos suaves'], ['reta', 'reta, com pontas']]],
  etiqueta: ['Etiqueta do tipo', [['pilula', 'arredondada (pílula)'], ['suave', 'cantos suaves'], ['reta', 'reta']]],
  conteudo: ['Conteúdo', [['completo', 'texto (5 linhas)'], ['resumo', 'texto curto (2 linhas)'], ['titulo', 'só o título']]],
  cor: ['Cor', [['borda', 'faixa colorida'], ['cheia', 'fundo colorido'], ['neutra', 'sem cor']]],
  largura: ['Largura', [['estreita', 'estreita'], ['normal', 'normal'], ['larga', 'larga']]]
};
const LARGURAS = {estreita: 190, normal: 250, larga: 320};
const NOMES_SETA = [['sempre', 'sempre visíveis'], ['sel', 'só na seta escolhida'], ['nunca', 'ocultos']];
const ESPESSURAS = [['fina', 'fina', 1.4], ['normal', 'normal', 2], ['grossa', 'grossa', 3]];
/** estilos prontos de um clique: formato, nomes e espessura das setas */
const ESTILOS_PRONTOS = {
  limpo: {nome: 'Limpo', dica: 'setas em ângulo, nomes só na seta escolhida', formato: 'orto', rotulos: 'sel', espessura: 'normal'},
  detalhado: {nome: 'Detalhado', dica: 'setas em ângulo com o nome de cada relação', formato: 'orto', rotulos: 'sempre', espessura: 'normal'},
  curvas: {nome: 'Curvas', dica: 'setas curvas, sem nomes', formato: 'curva', rotulos: 'nunca', espessura: 'fina'},
  retas: {nome: 'Retas', dica: 'linhas retas e finas, sem nomes', formato: 'reta', rotulos: 'nunca', espessura: 'fina'}
};

/* ---------- layouts ---------- */
/** ordem de leitura: artigo, página, número do enunciado */
const chaveNo = E => n => { const e = E[n.enun_id]; return e ? [e.paper_id, e.pagina || 0, e.id] : [1e9, 0, 0]; };
const cmpNos = E => { const ch = chaveNo(E); return (a, b) => { const x = ch(a), y = ch(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; }; };
/** põe as colunas (ou linhas, em 'TB') no plano: no máximo `max` cartões por coluna, o resto vai para a coluna ao lado; colunas centradas entre si */
function poeColunas(cols, ordem, op) {
  const TB = op.dir === 'TB', LIN = op.max || 5, DX = op.dx || 350, DY = op.dy || 175, passoC = TB ? DY : DX, passoL = TB ? DX : DY;
  const maxLin = Math.max(1, ...ordem.map(c => Math.min(LIN, cols[c].length)));
  let desloc = 0;
  ordem.forEach(c => cols[c].forEach((n, i) => {
    const col = Math.floor(i / LIN), lin = i % LIN, nesta = Math.min(LIN, cols[c].length - col * LIN), comp = (maxLin - nesta) * passoL / 2;
    const a = (desloc + col) * passoC, b = lin * passoL + comp;
    n.x = TB ? b : a; n.y = TB ? a : b;
  }) || (desloc += Math.ceil(cols[c].length / LIN)));
  return {colunas: desloc, linhas: maxLin};
}
/** soltos (sem nenhuma relação) numa grade compacta depois do desenho principal, em vez de uma coluna comprida */
function poeSoltos(soltos, E, op, usado) {
  if (!soltos.length) return;
  const TB = op.dir === 'TB', DX = op.dx || 350, DY = op.dy || 175, ncol = Math.max(3, TB ? usado.linhas : usado.colunas), cmp = cmpNos(E);
  const base = usado.colunas ? (TB ? usado.colunas * DY : usado.linhas * DY) + 70 : 0;          // sem desenho principal: começa no topo
  soltos.sort(cmp).forEach((n, i) => { n.x = (i % ncol) * DX; n.y = base + Math.floor(i / ncol) * DY; });
}
/** camadas pelas relações: quem é usado fica à esquerda (ou em cima), quem usa à direita (ou embaixo); ordem dentro da camada pelo baricentro, para cruzar menos */
function layoutCamadas(dg, E, op = {}) {
  const filhos = {}, pais = {}; dg.nos.forEach(n => { filhos[n.id] = []; pais[n.id] = []; });          // filhos = o que fica À ESQUERDA do cartão
  dg.arestas.forEach(a => {          // vale o sentido em que a seta é DESENHADA: ela sai da esquerda e chega à direita
    const vira = (dg.sentido || 'basico') === 'basico' && !!INVERSO[a.tipo], de = vira ? a.para : a.de, para = vira ? a.de : a.para;
    if (filhos[de] && filhos[para] && de !== para) { filhos[para].push(de); pais[de].push(para); }
  });
  const ligado = n => filhos[n.id].length || pais[n.id].length, nos = dg.nos.filter(ligado), soltos = dg.nos.filter(n => !ligado(n));
  const prof = {}, vis = new Set();
  const f = id => { if (prof[id] !== undefined) return prof[id]; if (vis.has(id)) return 0; vis.add(id); const d = Math.max(-1, ...(filhos[id] || []).map(f)) + 1; vis.delete(id); return prof[id] = d; };
  nos.forEach(n => f(n.id));
  const cols = {}; nos.forEach(n => (cols[prof[n.id]] = cols[prof[n.id]] || []).push(n));
  const ordem = Object.keys(cols).map(Number).sort((a, b) => a - b), cmp = cmpNos(E), idx = {};
  ordem.forEach(c => cols[c].sort(cmp));
  const marca = () => ordem.forEach(c => cols[c].forEach((n, i) => idx[n.id] = cols[c].length > 1 ? i / (cols[c].length - 1) : 0.5));
  marca();
  const bary = n => { const vz = filhos[n.id].concat(pais[n.id]).filter(x => prof[x] !== prof[n.id]); return vz.length ? vz.reduce((s, x) => s + idx[x], 0) / vz.length : idx[n.id]; };
  for (let it = 0; it < 6; it++) (it % 2 ? ordem.slice().reverse() : ordem).forEach(c => { const b = {}; cols[c].forEach(n => b[n.id] = bary(n)); cols[c].sort((x, y) => b[x.id] - b[y.id] || cmp(x, y)); marca(); });
  const usado = poeColunas(cols, ordem, op);
  poeSoltos(soltos, E, op, usado);
}
/** colunas por tipo de enunciado: definições → lemas e proposições → teoremas → corolários → exemplos */
const GRUPOS_TIPO = [['def', 'not', 'hip', 'cond', 'prob'], ['lema', 'prop', 'obs', 'afirm', 'conj'], ['teo'], ['coro'], ['ex']];
function layoutPorTipo(dg, E, op = {}) {
  const cols = {}, cmp = cmpNos(E);
  dg.nos.forEach(n => { const e = E[n.enun_id], g = e ? GRUPOS_TIPO.findIndex(l => l.includes(e.tipo)) : -1; (cols[g < 0 ? 1 : g] = cols[g < 0 ? 1 : g] || []).push(n); });
  const ordem = Object.keys(cols).map(Number).sort((a, b) => a - b); ordem.forEach(c => cols[c].sort(cmp));
  poeColunas(cols, ordem, Object.assign({max: 6}, op));
}
function layoutGrade(dg, E, op = {}) {          // uma coluna por artigo (na ordem das páginas); artigo comprido continua na coluna ao lado
  const cols = {}, cmp = cmpNos(E); dg.nos.forEach(n => { const e = E[n.enun_id], k = e ? e.paper_id : 0; (cols[k] = cols[k] || []).push(n); });
  const ordem = Object.keys(cols).map(Number).sort((a, b) => a - b); ordem.forEach(c => cols[c].sort(cmp));
  poeColunas(cols, ordem, op);
}

/* ---------- animação do fluxo das setas (opcional; só na tela, não muda o diagrama) ---------- */
/** como as relações aparecem quando o sentido é "do básico ao resultado" (padrão): a seta segue o fluxo natural, de quem é usado para quem usa */
const INVERSO = {'usa': 'é usado em', 'exemplo de': 'tem como exemplo', 'caso particular de': 'tem como caso particular', 'contraexemplo de': 'tem como contraexemplo'};
const SENTIDOS = [['basico', 'do básico ao resultado (é usado em)'], ['escrito', 'como está escrito (usa)']];
const ANIMACOES = [['', 'não'], ['pontos', 'pontos'], ['cometa', 'cometa'], ['tracos', 'traços'], ['passo', 'construção'], ['onda', 'onda']];

/* ---------- idioma do que aparece NO diagrama (tipos dos cartões, nomes das setas, "Nota"): o do material dos artigos, ou o escolhido ---------- */
const IDIOMAS = {pt: 'português', en: 'inglês', fr: 'francês', es: 'espanhol'};
const TIPOS_LINGUA = {
  en: {def: 'Definition', not: 'Notation', cond: 'Condition', hip: 'Hypothesis', ex: 'Example', lema: 'Lemma', prop: 'Proposition', teo: 'Theorem', coro: 'Corollary', afirm: 'Claim', conj: 'Conjecture', obs: 'Remark', prob: 'Problem', nota: 'Note'},
  fr: {def: 'Définition', not: 'Notation', cond: 'Condition', hip: 'Hypothèse', ex: 'Exemple', lema: 'Lemme', prop: 'Proposition', teo: 'Théorème', coro: 'Corollaire', afirm: 'Assertion', conj: 'Conjecture', obs: 'Remarque', prob: 'Problème', nota: 'Note'},
  es: {def: 'Definición', not: 'Notación', cond: 'Condición', hip: 'Hipótesis', ex: 'Ejemplo', lema: 'Lema', prop: 'Proposición', teo: 'Teorema', coro: 'Corolario', afirm: 'Afirmación', conj: 'Conjetura', obs: 'Observación', prob: 'Problema', nota: 'Nota'}
};
const RELACOES_LINGUA = {          // chave = o nome em português (os dados continuam guardados assim)
  en: {'usa': 'uses', 'é usado em': 'is used in', 'implica': 'implies', 'generaliza': 'generalizes', 'caso particular de': 'special case of', 'tem como caso particular': 'has special case', 'equivale a': 'equivalent to', 'exemplo de': 'example of', 'tem como exemplo': 'has example', 'motiva': 'motivates', 'relacionado': 'related', 'contraexemplo de': 'counterexample to', 'tem como contraexemplo': 'has counterexample', 'dual de': 'dual of'},
  fr: {'usa': 'utilise', 'é usado em': 'est utilisé dans', 'implica': 'implique', 'generaliza': 'généralise', 'caso particular de': 'cas particulier de', 'tem como caso particular': 'a pour cas particulier', 'equivale a': 'équivaut à', 'exemplo de': 'exemple de', 'tem como exemplo': 'a pour exemple', 'motiva': 'motive', 'relacionado': 'lié', 'contraexemplo de': 'contre-exemple de', 'tem como contraexemplo': 'a pour contre-exemple', 'dual de': 'dual de'},
  es: {'usa': 'usa', 'é usado em': 'se usa en', 'implica': 'implica', 'generaliza': 'generaliza', 'caso particular de': 'caso particular de', 'tem como caso particular': 'tiene como caso particular', 'equivale a': 'equivale a', 'exemplo de': 'ejemplo de', 'tem como exemplo': 'tiene como ejemplo', 'motiva': 'motiva', 'relacionado': 'relacionado', 'contraexemplo de': 'contraejemplo de', 'tem como contraexemplo': 'tiene como contraejemplo', 'dual de': 'dual de'}
};
const PALAVRAS_LINGUA = {
  en: 'the of and is are for with let then there exists such any all if we assume suppose which has have be this from where when',
  pt: 'que não uma um com para são então existe seja sejam tal qualquer todo se como em no na dos das ao pelo pela onde quando satisfaz vale',
  fr: 'le la les des est une et pour avec soit soient alors il existe tel tout si nous on dans qui sur par où sont',
  es: 'el los las una es y para con sea sean entonces existe tal cualquier todo si como en del por donde cuando son que'
};
/** idioma predominante dos textos (matemática e comandos LaTeX não contam); sem pistas, português */
function idiomaDoTexto(textos) {
  const listas = Object.entries(PALAVRAS_LINGUA).map(([k, v]) => [k, new Set(v.split(' '))]), pontos = {pt: 0, en: 0, fr: 0, es: 0};
  textos.forEach(tx => (String(tx || '').replace(/\$\$[^$]*\$\$|\$[^$]*\$|\\\[[^\]]*\\\]|\\[a-zA-Z]+/g, ' ').toLowerCase().match(/[a-zà-ÿ]+/g) || []).forEach(p => listas.forEach(([k, s]) => { if (s.has(p)) pontos[k]++; })));
  const melhor = Object.entries(pontos).sort((a, b) => b[1] - a[1])[0];
  return melhor[1] ? melhor[0] : 'pt';
}

/** camada animada sobre as setas. O SVG é refeito a cada movimento, então a animação é recalculada pelo relógio e sobrevive ao redesenho.
 *  Com um bloco selecionado, anima só a cadeia dele (o que chega nele e o que sai dele). */
function animaSetas(cv, svg, nosEl, dg, noEscolhido, redesenha, visDe) {          // visDe(a) -> {de, para} no sentido DESENHADO (as animações seguem a seta como se vê, não como foi gravada)
  const NS = 'http://www.w3.org/2000/svg';
  let camada = null, chave = '|', itens = [], maior = 0, t0 = performance.now(), aceso = new Set();
  const cria = (nome, atr) => { const el = document.createElementNS(NS, nome); for (const k in atr) el.setAttribute(k, atr[k]); camada.appendChild(el); return el; };
  const entre = v => Math.max(0, Math.min(1, v));
  function niveis(arestas) {          // nível = maior caminho desde um ponto de partida (ciclos são cortados)
    const chega = {}, prof = {}, vis = new Set();
    arestas.forEach(a => (chega[a.para] = chega[a.para] || []).push(a.de));
    const f = id => { if (prof[id] !== undefined) return prof[id]; if (vis.has(id)) return -1; vis.add(id); const d = Math.max(-1, ...(chega[id] || []).map(f)) + 1; vis.delete(id); return prof[id] = d; };
    return f;
  }
  function cadeia(id, arestas) {
    const fica = new Set();
    for (const [a1, a2] of [['de', 'para'], ['para', 'de']]) { const fila = [id], vis = new Set(fila);
      while (fila.length) { const n = fila.pop(); arestas.forEach(a => { if (a[a1] !== n) return; fica.add(a); if (!vis.has(a[a2])) { vis.add(a[a2]); fila.push(a[a2]); } }); } }
    return arestas.filter(a => fica.has(a));
  }
  function monta() {
    camada = svg.querySelector('.anim-g'); itens = []; maior = 0; if (!camada || !dg.anim) return;
    camada.textContent = '';
    let ar = dg.arestas.filter(a => svg.querySelector(`.traco[data-t="${a.id}"]`)).map(a => { const v = visDe ? visDe(a) : a; return Object.assign({}, a, {de: v.de, para: v.para}); });
    const nivel = niveis(ar), s = noEscolhido(); if (s) ar = cadeia(s, ar);
    ar.forEach((a, i) => {
      const p = svg.querySelector(`.traco[data-t="${a.id}"]`), L = p.getTotalLength(), d = p.getAttribute('d'); if (!L) return;
      const cor = p.getAttribute('stroke') === 'var(--teo)' ? 'var(--teo)' : 'var(--accent)', nv = Math.max(0, nivel(a.de)), it = {a, p, L, cor, nv, i};
      const linha = (larg, op) => cria('path', {d, fill: 'none', stroke: cor, 'stroke-width': larg, 'stroke-opacity': op, 'stroke-linecap': 'round', opacity: 0});
      const bola = r => cria('circle', {r, fill: cor, opacity: 0});
      if (dg.anim === 'pontos') it.bolas = Array.from({length: Math.ceil(L / 150) || 1}, () => bola(5));
      else if (dg.anim === 'cometa') { it.caudas = [[90, 2.5, .25], [50, 3.5, .5], [20, 5, .9]].map(([len, larg, op]) => [linha(larg, op), len]); it.bolas = [bola(5.5)]; }
      else if (dg.anim === 'tracos') { it.linha = linha(3.5, 1); it.linha.setAttribute('stroke-dasharray', '9 13'); }
      else if (dg.anim === 'passo') { it.bolas = [bola(5)]; it.marca = p.getAttribute('marker-end'); it.nome = [...svg.querySelectorAll(`g.aresta[data-a="${a.id}"]`)]; }
      else if (dg.anim === 'onda') { it.halo = linha(11, 1); it.linha = linha(4, 1); it.linha.setAttribute('stroke-dasharray', `60 ${L + 200}`); }
      itens.push(it); maior = Math.max(maior, nv);
    });
  }
  const ponto = (el, p, s) => { const q = p.getPointAtLength(s); el.setAttribute('cx', q.x); el.setAttribute('cy', q.y); };
  function quadro(agora) {
    if (!cv.isConnected) return;          // saiu da tela: a animação acaba sozinha
    requestAnimationFrame(quadro);
    const nova = `${dg.anim || ''}|${dg.anim ? noEscolhido() || '' : ''}`;
    if (nova !== chave) { chave = nova; t0 = agora; redesenha(); camada = null; }
    if (!camada || camada !== svg.querySelector('.anim-g')) monta();
    const luz = new Set(), t = (agora - t0) / 1000;
    itens.forEach(it => {
      const {p, L, a} = it;
      if (dg.anim === 'pontos') { const volta = it.bolas.length * 150; it.bolas.forEach((b, k) => { const s = (t * 80 + k * 150) % volta; if (s > L) { b.setAttribute('opacity', 0); return; } ponto(b, p, s); b.setAttribute('opacity', entre(Math.min(s, L - s) / 18)); }); }
      else if (dg.anim === 'cometa') { const frente = (t * 220 + it.i * 67) % (L + 150);
        it.caudas.forEach(([el, len]) => { el.setAttribute('stroke-dasharray', `${len} ${L + 200}`); el.setAttribute('stroke-dashoffset', len - frente); el.setAttribute('opacity', 1); });
        ponto(it.bolas[0], p, Math.min(frente, L)); it.bolas[0].setAttribute('opacity', frente <= L ? 1 : 0); }
      else if (dg.anim === 'tracos') { it.linha.setAttribute('stroke-dashoffset', -t * 45); it.linha.setAttribute('opacity', 1); }
      else if (dg.anim === 'passo') { const tt = t % ((maior + 1) * .9 + 2.2), q = entre((tt - it.nv * .9) / .75), feito = q >= 1;
        p.style.strokeDasharray = feito ? '' : `${L} ${L}`; p.style.strokeDashoffset = feito ? '' : L * (1 - q); p.style.opacity = q > 0 ? '' : 0;
        if (it.marca) { if (feito) p.setAttribute('marker-end', it.marca); else p.removeAttribute('marker-end'); }
        it.nome.forEach(g => g.style.opacity = entre((tt - it.nv * .9 - .7) / .25));
        if (q > 0 && !feito) ponto(it.bolas[0], p, L * q); it.bolas[0].setAttribute('opacity', q > 0 && !feito ? 1 : 0);
        if (q > 0 && q < .4) luz.add(a.de); if (feito && tt - it.nv * .9 < 1.3) luz.add(a.para); }
      else if (dg.anim === 'onda') { const tt = t % ((maior + 1) * 1.1 + .7), q = (tt - it.nv * 1.1) / 1.1, vivo = q > 0 && q < 1;
        it.halo.setAttribute('opacity', vivo ? .28 * Math.sin(Math.PI * q) : 0); it.linha.setAttribute('opacity', vivo ? 1 : 0);
        it.linha.setAttribute('stroke-dashoffset', 60 - q * (L + 60));
        if (q > 0 && q < .3) luz.add(a.de); if (q > .75 && q < 1.15) luz.add(a.para); }
    });
    if (luz.size || aceso.size) { nosEl.querySelectorAll('.dn').forEach(el => el.classList.toggle('aceso', luz.has(el.dataset.n))); aceso = luz; }
  }
  requestAnimationFrame(quadro);
}

/* ---------- editor ---------- */
rota(/^\/diagramas\/(\d+)$/, async id => { await montaDiagrama(null, id, {}); }, 'dg');

/** editor de diagrama. raiz = elemento onde montar (null = a tela inteira); opc.compacto = versão estreita (gaveta do artigo);
 *  opc.aoAbrirEnun(e) = o que fazer ao pedir para ir ao enunciado; opc.expoe(api) recebe {adicionaEnun(id)} */
async function montaDiagrama(raiz, id, opc = {}) {
  const mount = raiz || document.getElementById('view');
  const $ = (s, r = mount) => r.querySelector(s), $$ = (s, r = mount) => [...r.querySelectorAll(s)];
  const reg = await api('GET', '/diagramas/' + id);
  const dg = Object.assign(dadosVazios(), {formato: 'reta'}, reg.dados); dg.cont = dg.cont || {n: dg.nos.length, a: dg.arestas.length};
  let nome = reg.nome, E = {}, sel = null, modoCon = false, srcCon = null;
  const carregaE = async () => { const ids = [...new Set(dg.nos.map(n => n.enun_id).filter(Boolean))].filter(i => !E[i]); if (ids.length) (await api('GET', '/enunciados?ids=' + ids.join(','))).forEach(e => E[e.id] = e); };
  await carregaE();
  if (dg.idioma === undefined) dg.idioma = ls.get('idioma_dg', '');          // '' = o idioma do material
  const material = () => idiomaDoTexto(dg.nos.map(n => E[n.enun_id]).filter(Boolean).map(e => e.texto));
  let idiomaAtual = 'pt';
  const atualizaIdioma = () => { idiomaAtual = dg.idioma || material(); };
  const relNome = nome => (RELACOES_LINGUA[idiomaAtual] || {})[nome] || nome;
  const tipoNome = t => (TIPOS_LINGUA[idiomaAtual] || {})[t] || (t === 'nota' ? 'Nota' : rotDe(t));
  const chipDg = t => `<span class="chip ${corDe(t)}">${tipoNome(t)}</span>`;
  const TRAD = {};          // 'en:12' -> {texto, titulo} (traduções guardadas, só quando dg.textos = 'trad')
  const campo = (e, c) => (dg.textos === 'trad' && TRAD[idiomaAtual + ':' + e.id] && TRAD[idiomaAtual + ':' + e.id][c]) || e[c];
  async function carregaTraducoes(pedir) {
    atualizaIdioma();
    if (dg.textos !== 'trad' || !['pt', 'en'].includes(idiomaAtual)) return 0;
    const ens = dg.nos.map(n => E[n.enun_id]).filter(e => e && idiomaDoTexto([e.texto]) !== idiomaAtual);
    if (!ens.length) return 0;
    const lang = idiomaAtual, r = await api('GET', `/traducoes-enunciados?lang=${lang}&ids=${ens.map(e => e.id).join(',')}`);
    Object.entries(r).forEach(([i, v]) => { TRAD[lang + ':' + i] = v; });
    const faltam = ens.filter(e => !(r[e.id] && r[e.id].texto));
    if (pedir && faltam.length) {
      for (const e of faltam) await api('POST', `/enunciados/${e.id}/traduzir`, {para: lang});
      toast(`Traduzindo ${faltam.length} enunciado(s)… os cartões mudam quando terminar.`);
      observa(async () => { if (!cv.isConnected) return; await carregaTraducoes(false); desenha(); });
    }
    return faltam.length;
  }
  const salva = debounce(() => api('PUT', '/diagramas/' + id, {nome, dados: dg}), 500);
  const htmlDg = `<div class="dgbar"><span class="dgg">${opc.compacto ? '' : '<a class="btn sm" href="#/diagramas">← Diagramas</a>'}<input class="field" id="d-nome" value="${ESC(nome)}" style="flex:1 1 130px;min-width:110px;max-width:260px;font-weight:600"></span>
    <span class="dgg"><button class="btn sm primary" id="b-enun" title="Adicionar enunciados ao diagrama">＋ <span class="rot">Enunciados</span></button><button class="btn sm" id="b-nota" title="Adicionar uma nota livre">＋ <span class="rot">Nota</span></button><button class="btn sm" id="b-con" title="Clique no bloco de origem e depois no de destino. Também dá para arrastar da bolinha que aparece na borda do bloco quando o mouse passa por ele.">↗ <span class="rot">Conectar</span></button>
    <select class="field" id="b-tipo" title="Tipo da relação criada ao conectar"></select></span>
    <span class="dgg"><button class="btn sm" id="b-estilo" title="Estilo das setas e das caixas, sentido das relações e jeitos de organizar o diagrama inteiro">🎨 <span class="rot">Estilo</span> ▾</button><select class="field" id="b-anim" title="Animação das setas do diagrama (efeito de fluxo)">${ANIMACOES.map(([v, n]) => `<option value="${v}">🎞 ${v ? n : 'sem animação'}</option>`).join('')}</select><button class="btn sm" id="b-exp" title="Exportar: imagem, PDF, SVG e animação">⤓ <span class="rot">Exportar</span> ▾</button><button class="btn sm" id="b-mais" title="Mais: importar relações, ajustar à tela, painel lateral, Mermaid" aria-label="Mais">⋯</button></span></div>
    <div class="dg${opc.compacto ? ' compacto' : ''}"><div class="dgc" id="cv"><div class="mundo" id="mundo"><svg id="svg" width="1" height="1"></svg><div id="nos"></div></div>
      <button class="dg-seta-lado" id="b-seta-lado" aria-label="Mostrar ou esconder o painel lateral"></button><div class="zoom"><button class="btn sm" id="z-mais">＋</button><button class="btn sm" id="z-menos">－</button></div>
      <div class="dg-dica" id="dica">Arraste o fundo para mover; roda do mouse = zoom; duplo clique no nó mostra o texto todo.</div></div><div class="lado" id="lado"></div></div>`;
  if (!raiz) view(htmlDg, true); else mount.innerHTML = htmlDg;
  const cv = $('#cv'), mundo = $('#mundo'), svg = $('#svg'), nosEl = $('#nos');
  let ladoAberto = ls.get('dg_lado', false);
  const mostraLado = ab => { ladoAberto = ab; ls.set('dg_lado', ab); $('.dg', mount).classList.toggle('sem-lado', !ab); const s = $('#b-seta-lado'); if (s) { s.textContent = ''; s.classList.toggle('abre', !ab); s.title = ab ? 'Esconder o painel lateral' : 'Abrir o painel lateral'; } };
  $('#b-seta-lado').onpointerdown = ev => ev.stopPropagation();
  $('#b-seta-lado').onclick = ev => { ev.stopPropagation(); mostraLado(!ladoAberto); };
  mostraLado(ladoAberto);
  /** estilo das caixas (forma, quanto texto mostram, cor e largura): vale para este diagrama e vira o padrão dos próximos */
  const aplicaCaixas = parte => {
    const c = dg.caixa = Object.assign({}, ...Object.keys(CAIXAS).map(k => ({[k]: ls.get('caixa_' + k, CAIXAS[k][1][0][0])})), dg.caixa || {}, parte || {});
    if (parte) Object.keys(parte).forEach(k => ls.set('caixa_' + k, parte[k]));
    Object.keys(CAIXAS).forEach(k => { nosEl.dataset[k] = c[k]; });
    nosEl.style.setProperty('--dn-w', (LARGURAS[c.largura] || 250) + 'px');
  };
  aplicaCaixas();
  const aplicaVista = () => { mundo.style.transform = `translate(${dg.vista.x}px,${dg.vista.y}px) scale(${dg.vista.k})`; };
  const por = nid => dg.nos.find(n => n.id === nid);
  /* sentido das setas: por padrão elas seguem o fluxo natural (do básico ao resultado), então "A usa B" aparece como B → A, "B é usado em A".
     Os dados continuam guardados como "usa" (de = quem usa); só o desenho e os textos mudam. */
  const invertida = a => (dg.sentido || 'basico') === 'basico' && !!INVERSO[a.tipo];
  const vis = a => invertida(a) ? {de: a.para, para: a.de, nome: relNome(INVERSO[a.tipo])} : {de: a.de, para: a.para, nome: relNome(a.tipo)};
  const nomeVis = tp => (dg.sentido || 'basico') === 'basico' ? (INVERSO[tp] || tp) : tp;
  const novaAresta = (origem, destino, tipo) => {          // origem → destino como está na tela
    const a = {id: 'a' + (++dg.cont.a), de: origem, para: destino, tipo, rotulo: ''};
    if (invertida(a)) { a.de = destino; a.para = origem; }
    dg.arestas.push(a); return a;
  };
  const preencheTipos = () => { const s = $('#b-tipo'), v = s.value; s.innerHTML = RELACOES.map(t => `<option value="${t}">${nomeVis(t)}</option>`).join(''); if (v) s.value = v; };
  preencheTipos();

  function geomNo(nid) { const el = nosEl.querySelector(`[data-n="${nid}"]`); const n = por(nid); return el ? {x: n.x, y: n.y, w: el.offsetWidth, h: el.offsetHeight} : {x: n.x, y: n.y, w: 250, h: 70}; }
  function borda(g, alvoX, alvoY) {
    const cx = g.x + g.w / 2, cy = g.y + g.h / 2, dx = alvoX - cx, dy = alvoY - cy;
    if (!dx && !dy) return [cx, cy];
    const t = Math.min((g.w / 2) / (Math.abs(dx) || 1e-9), (g.h / 2) / (Math.abs(dy) || 1e-9));
    return [cx + dx * t, cy + dy * t];
  }
  let ultimasRotas = {};          // caminhos da última vez que as setas foram calculadas (a bolinha da quebra precisa deles)
  function desenhaArestas() {
    const mk = (id, cor) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${cor}"/></marker>`;
    let h = `<defs>${mk('seta-m', 'var(--muted)')}${mk('seta-a', 'var(--accent)')}${mk('seta-t', 'var(--teo)')}</defs>`, nomes = '';
    const vivas = dg.arestas.filter(a => por(a.de) && por(a.para)), blocos = {};
    dg.nos.forEach(n => blocos[n.id] = geomNo(n.id));          // posições e tamanhos de TODOS os cartões: as setas dão a volta neles
    const modoNomes = dg.rotulos || 'sempre', esp = (ESPESSURAS.find(e => e[0] === (dg.espessura || 'normal')) || ESPESSURAS[1])[2];
    const mostra = a => modoNomes === 'sempre' || (modoNomes === 'sel' && sel && sel.id === a.id);          // nome fora do desenho: não reserva lugar nem aparece (a dica ao passar o mouse continua)
    const rotas = ultimasRotas = Rotas.todas(blocos, vivas.map(a => { const v = vis(a); return {id: a.id, de: v.de, para: v.para, texto: mostra(a) ? (a.rotulo || v.nome) : '', formato: a.formato || dg.formato || 'reta', q: a.q}; }));
    let alcas = '';
    vivas.forEach(a => {
      const v = vis(a), gs = blocos[v.de], gt = blocos[v.para], rota = rotas[a.id];
      const c1 = [gs.x + gs.w / 2, gs.y + gs.h / 2], c2 = [gt.x + gt.w / 2, gt.y + gt.h / 2];
      const tracejada = a.tipo === 'relacionado' || a.tipo === 'motiva';
      const escolhida = a === sel || (sel && sel.id === a.id), teo = a.tipo === 'implica' || a.tipo === 'equivale a';
      const cor = escolhida ? 'var(--accent)' : (teo ? 'var(--teo)' : 'var(--muted)'), marc = escolhida ? 'seta-a' : (teo ? 'seta-t' : 'seta-m');
      // sem caminho (um cartão em cima do outro): traço simples entre as bordas
      const d = rota ? Rotas.svg(rota) : `M${borda(gs, c2[0], c2[1])} L${borda(gt, c1[0], c1[1])}`, txt = a.rotulo || v.nome;
      h += `<path class="traco" data-t="${a.id}" d="${d}" fill="none" stroke="${cor}" stroke-width="${escolhida ? esp + 0.8 : esp}" ${tracejada ? 'stroke-dasharray="6 5"' : ''} marker-end="url(#${marc})"/><path class="aresta" data-a="${a.id}" d="${d}" fill="none" stroke="transparent" stroke-width="14"><title>${ESC(txt)}</title></path>`;
      const lugar = rota ? rota.rot : {x: (c1[0] + c2[0]) / 2, y: (c1[1] + c2[1]) / 2};
      if (escolhida && rota && rota.quebras) rota.quebras.forEach(q => { alcas += `<g class="alca" data-a="${a.id}" data-j="${q.j}" style="pointer-events:all;cursor:${q.ax ? 'ns-resize' : 'ew-resize'}"><title>Arraste para mover a quebra (duplo clique: volta ao automático)</title><circle cx="${q.x}" cy="${q.y}" r="8" fill="var(--card)" stroke="var(--accent)" stroke-width="2"/><circle cx="${q.x}" cy="${q.y}" r="2.6" fill="var(--accent)"/></g>`; });
      if (lugar && mostra(a)) nomes += `<g class="aresta${a.rotulo ? '' : ' auto'}" data-a="${a.id}" style="pointer-events:all;cursor:pointer" ${lugar.em_pe ? `transform="rotate(-90 ${lugar.x} ${lugar.y})"` : ''}><rect x="${lugar.x - txt.length * 3.6 - 5}" y="${lugar.y - 9}" width="${txt.length * 7.2 + 10}" height="18" rx="5" fill="var(--card)" stroke="${cor}"/><text x="${lugar.x}" y="${lugar.y + 4}" font-size="11" text-anchor="middle" fill="var(--ink)">${ESC(txt)}</text></g>`;
    });
    svg.innerHTML = h + '<g class="anim-g" style="pointer-events:none"></g>' + nomes + alcas;          // os nomes por último: nenhuma linha passa por cima deles
    $$('.aresta', svg).forEach(el => el.onclick = ev => { ev.stopPropagation(); sel = dg.arestas.find(a => a.id === el.dataset.a); lateral(); desenhaArestas(); });
  }
  function desenhaNos() {
    nosEl.innerHTML = dg.nos.map(n => {
      const e = E[n.enun_id];
      const corpo = e ? `<div class="cab">${chipDg(e.tipo)}<b>${ESC(e.numero || '')} ${ESC(campo(e, 'titulo') || '')}</b><span class="muted tiny art">${ESC(e.paper_nome ? (e.paper_nome.length > 18 ? e.paper_nome.slice(0, 17).trimEnd() + '…' : e.paper_nome) : '')}</span></div><div class="tx" data-tx="${n.id}"></div>`
        : `<div class="cab"><b>${n.artigo ? '📄 Artigo' : n.referencia ? '📚 Obra citada' : '📝 ' + tipoNome('nota')}</b></div><div class="tx" data-tx="${n.id}"></div>`;
      return `<div class="dn ${e ? 't-' + corDe(e.tipo) : 't-nota'} ${n.aberto ? 'aberto' : ''} ${sel && sel.id === n.id ? 'sel' : ''} ${srcCon === n.id ? 'src' : ''}" data-n="${n.id}" style="left:${n.x}px;top:${n.y}px">${corpo}<i class="pt pt-n" data-lado="n" title="Arraste até outro bloco para ligar"></i><i class="pt pt-e" data-lado="e" title="Arraste até outro bloco para ligar"></i><i class="pt pt-s" data-lado="s" title="Arraste até outro bloco para ligar"></i><i class="pt pt-w" data-lado="w" title="Arraste até outro bloco para ligar"></i></div>`;
    }).join('');
    dg.nos.forEach(n => { const el = nosEl.querySelector(`[data-tx="${n.id}"]`); const e = E[n.enun_id]; el.textContent = e ? campo(e, 'texto').slice(0, n.aberto ? 4000 : 260) : (n.nota || 'Duplo clique para escrever…'); math(el); });
  }
  const desenha = () => { atualizaIdioma(); desenhaNos(); desenhaArestas(); aplicaVista(); };
  const aoRotulos = () => { if (cv.isConnected) desenha(); else document.removeEventListener('rotulos', aoRotulos); };
  document.addEventListener('rotulos', aoRotulos);

  /* painel lateral */
  function lateral() {
    const l = $('#lado');
    if (sel && !ladoAberto) mostraLado(true);
    if (sel && sel.de) {   // aresta
      const a = sel;
      const va = vis(a);
      l.innerHTML = `<h4>Relação</h4><p class="small">${ESC(rotuloNo(va.de))} → ${ESC(rotuloNo(va.para))} <span class="muted">(${ESC(va.nome)})</span></p><label class="f">Tipo<select class="field" id="a-tipo">${RELACOES.map(t => `<option value="${t}" ${t === a.tipo ? 'selected' : ''}>${nomeVis(t)}</option>`).join('')}</select></label>
        <label class="f" style="margin-top:6px">Rótulo (opcional)<input class="field" id="a-rot" value="${ESC(a.rotulo || '')}"></label>
        <label class="f" style="margin-top:6px">Formato desta seta<select class="field" id="a-form"><option value="">igual às outras</option>${FORMATOS_SETA.map(([v, n]) => `<option value="${v}" ${a.formato === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <div class="row" style="margin-top:8px"><button class="btn sm" id="a-inv">⇄ Inverter</button><button class="btn sm bad" id="a-del">Excluir</button></div>`;
      $('#a-tipo').onchange = ev => { const antes = vis(a); a.tipo = ev.target.value; if (vis(a).de !== antes.de) [a.de, a.para] = [a.para, a.de]; desenhaArestas(); lateral(); salva(); };          // a seta não muda de direção na tela só porque o tipo mudou
      $('#a-rot').oninput = ev => { a.rotulo = ev.target.value; desenhaArestas(); salva(); };
      $('#a-form').onchange = ev => { if (ev.target.value) a.formato = ev.target.value; else delete a.formato; desenhaArestas(); salva(); };
      const aq = a.q && Object.keys(a.q).length;
      if ((a.formato || dg.formato || 'reta') === 'orto') $('#a-inv').parentNode.insertAdjacentHTML('beforebegin', `<div class="small muted" style="margin-top:8px">↔ Arraste a bolinha da seta para mover a quebra.${aq ? ' <button class="btn sm" id="a-auto">Quebra automática</button>' : ''}</div>`);
      if ($('#a-auto')) $('#a-auto').onclick = () => { delete a.q; desenhaArestas(); lateral(); salva(); };
      $('#a-inv').onclick = () => { [a.de, a.para] = [a.para, a.de]; desenhaArestas(); lateral(); salva(); };
      $('#a-del').onclick = () => { dg.arestas = dg.arestas.filter(x => x !== a); sel = null; desenhaArestas(); lateral(); salva(); };
    } else if (sel) {      // nó
      const n = sel, e = E[n.enun_id];
      if (e) {
        l.innerHTML = `<div class="row">${chip(e.tipo)}<b>${ESC(nomeEnun(e))}</b></div><div class="muted small">${ESC(e.paper_nome)} · p.${e.pagina}</div><div class="preview t-${corDe(e.tipo)}" id="l-prev" style="margin:8px 0"></div>
          <details open><summary>Recorte original</summary><img class="recorte" src="/api/enunciados/${e.id}/recorte.png?v=${encodeURIComponent(e.atualizado)}"></details>
          <div class="row" style="margin-top:8px">${opc.aoAbrirEnun ? '<button class="btn sm" id="n-abre">Ir ao PDF</button>' : `<a class="btn sm" href="#/paper/${e.paper_id}?e=${e.id}">Abrir no artigo</a>`}<button class="btn sm" id="n-rel">＋ Relacionados</button><button class="btn sm bad" id="n-del">Remover</button></div>`;
        preview($('#l-prev'), e.texto, e.tipo);
        $('#n-rel').onclick = () => adicionaRelacionados(n);
        if (opc.aoAbrirEnun) $('#n-abre').onclick = () => opc.aoAbrirEnun(e);
      } else {
        l.innerHTML = `<h4>${n.artigo ? 'Artigo' : n.referencia ? 'Obra citada' : 'Nota'}</h4>${n.artigo ? `<a class="btn sm" href="#/paper/${n.artigo}">📄 Abrir o artigo</a>` : ''}${n.referencia ? `<button class="btn sm" id="n-ref">⤓ Buscar e baixar</button> ${/^https?:/.test(n.url || '') ? `<a class="btn sm" href="${ESC(n.url)}" target="_blank" rel="noopener noreferrer">↗ Abrir o link</a>` : ''}` : ''}<textarea class="field" id="n-txt" rows="6">${ESC(n.nota || '')}</textarea><div class="row" style="margin-top:8px"><button class="btn sm bad" id="n-del">Remover</button></div>`;
        if (n.referencia) $('#n-ref').onclick = () => janelaReferencia(n.referencia);
        $('#n-txt').oninput = ev => { n.nota = ev.target.value; const el = nosEl.querySelector(`[data-tx="${n.id}"]`); el.textContent = n.nota; salva(); };
      }
      $('#n-del').onclick = () => { dg.nos = dg.nos.filter(x => x !== n); dg.arestas = dg.arestas.filter(a => a.de !== n.id && a.para !== n.id); sel = null; desenha(); lateral(); salva(); };
    } else {
      l.innerHTML = `<h4>Como usar</h4><ul class="small" style="padding-left:18px"><li><b>＋ Enunciados</b>: escolha definições, teoremas… de qualquer artigo.</li><li><b>↗ Conectar</b>: clique no enunciado de origem e depois no de destino (a seta sai do bloco de origem e vai ao de destino; por padrão a leitura é “origem é usado em destino”).</li>
        <li><b>🔗 Importar relações</b>: traz as setas detectadas automaticamente (“Detectar relações” na tela do artigo).</li><li>Clique numa seta ou num nó para editar. <kbd>Delete</kbd> remove o selecionado.</li></ul>
        <p class="small muted">${dg.nos.length} nós · ${dg.arestas.length} setas</p>`;
    }
  }
  const rotuloNo = nid => { const n = por(nid); const e = n && E[n.enun_id]; return e ? nomeEnun(e) : (n && n.nota ? 'nota' : '?'); };

  async function adicionaRelacionados(n) {
    const todas = await api('GET', '/relacoes');
    const vizinhos = todas.filter(r => r.origem === n.enun_id || r.destino === n.enun_id);
    const novos = [...new Set(vizinhos.map(r => r.origem === n.enun_id ? r.destino : r.origem))].filter(i => !dg.nos.some(x => x.enun_id === i));
    novos.forEach((i, k) => adicionaNo({enun_id: i}, n.x + 300, n.y + k * 150));
    await carregaE(); importaRelacoes(true); desenha(); toast(novos.length + ' enunciado(s) relacionado(s) adicionado(s).'); salva();
  }
  function adicionaNo(extra, x, y) { const n = Object.assign({id: 'n' + (++dg.cont.n), x, y}, extra); dg.nos.push(n); return n; }
  async function importaRelacoes(silencio) {
    const ids = dg.nos.map(n => n.enun_id).filter(Boolean); if (!ids.length) return;
    const rs = await api('GET', '/relacoes?ids=' + ids.join(',')); let novas = 0;
    rs.forEach(r => { const a = dg.nos.find(n => n.enun_id === r.origem), b = dg.nos.find(n => n.enun_id === r.destino); if (!a || !b) return;
      if (!dg.arestas.some(x => x.de === a.id && x.para === b.id && x.tipo === r.tipo)) { dg.arestas.push({id: 'a' + (++dg.cont.a), de: a.id, para: b.id, tipo: r.tipo, rotulo: ''}); novas++; } });
    if (!silencio) { toast(novas + ' seta(s) importada(s).'); desenhaArestas(); salva(); }
  }

  let marcado = 0;          // ao arrastar um cartão as setas se ajustam junto, sem acumular cálculos
  const redesenhaLogo = () => { if (!marcado) marcado = setTimeout(() => { marcado = 0; desenhaArestas(); }, 16); };

  /* interação: arrastar nós, mover o fundo, zoom */
  let arr = null;
  cv.onpointerdown = ev => {
    const alca = ev.target.closest('.alca');
    if (alca) {          // bolinha da quebra de uma seta em ângulo: arrasta a perna do meio
      const a = dg.arestas.find(x => x.id === alca.dataset.a), j = +alca.dataset.j, cx = +alca.querySelector('circle').getAttribute('cx'), cy = +alca.querySelector('circle').getAttribute('cy');
      const info = (ultimasRotas[a.id] && ultimasRotas[a.id].quebras || []).find(q => q.j === j);
      if (info) { arr = {tipo: 'alca', a, j, info, cx, cy, x0: ev.clientX, y0: ev.clientY, moveu: false}; cv.setPointerCapture(ev.pointerId); }
      return;
    }
    const pt = ev.target.closest('.pt');
    if (pt) {          // arrasta da bolinha da borda de um bloco até outro bloco: liga os dois
      const n0 = por(pt.closest('.dn').dataset.n), tipo = $('#b-tipo').value;
      const mundoXY = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left - dg.vista.x) / dg.vista.k, (e.clientY - r.top - dg.vista.y) / dg.vista.k]; };
      const g0 = geomNo(n0.id), p0 = {n: [g0.x + g0.w / 2, g0.y], s: [g0.x + g0.w / 2, g0.y + g0.h], e: [g0.x + g0.w, g0.y + g0.h / 2], w: [g0.x, g0.y + g0.h / 2]}[pt.dataset.lado];
      arr = {tipo: 'liga', n: n0, p0, moveu: false}; cv.setPointerCapture(ev.pointerId); sel = null; ev.preventDefault();
      cv.classList.add('ligando'); arr.mundoXY = mundoXY; return;
    }
    const noEl = ev.target.closest('.dn'), ar = ev.target.closest('.aresta');
    if (ar || ev.target.closest('.zoom') || ev.target.closest('.dg-dica')) return;
    if (noEl) {
      const n = por(noEl.dataset.n);
      if (modoCon) {
        if (!srcCon) { srcCon = n.id; sel = n; desenhaNos(); toast('Agora clique no destino.'); }
        else if (srcCon !== n.id) { novaAresta(srcCon, n.id, $('#b-tipo').value); srcCon = null; modoCon = false; $('#b-con').classList.remove('on'); sel = dg.arestas[dg.arestas.length - 1]; desenha(); lateral(); salva(); }
        return;
      }
      sel = n; arr = {tipo: 'no', n, x0: ev.clientX, y0: ev.clientY, nx: n.x, ny: n.y, moveu: false}; cv.setPointerCapture(ev.pointerId);
      $$('.dn', nosEl).forEach(e => e.classList.toggle('sel', e === noEl)); lateral();
    } else {
      sel = null; srcCon = null; arr = {tipo: 'pan', x0: ev.clientX, y0: ev.clientY, vx: dg.vista.x, vy: dg.vista.y}; cv.setPointerCapture(ev.pointerId); cv.classList.add('pan'); lateral(); desenhaNos(); desenhaArestas();
    }
  };
  cv.onpointermove = ev => {
    if (!arr) return;
    const dx = ev.clientX - arr.x0, dy = ev.clientY - arr.y0;
    if (arr.tipo === 'liga') {
      const [x, y] = arr.mundoXY(ev); let lin = svg.querySelector('#liga-tmp');
      if (!lin) { svg.insertAdjacentHTML('beforeend', '<path id="liga-tmp" fill="none" stroke="var(--accent)" stroke-width="2.4" stroke-dasharray="7 5" marker-end="url(#seta-a)" style="pointer-events:none"/>'); lin = svg.querySelector('#liga-tmp'); }
      lin.setAttribute('d', `M${arr.p0[0]},${arr.p0[1]} L${x},${y}`); arr.moveu = true;
      const alvo = document.elementFromPoint(ev.clientX, ev.clientY), no = alvo && alvo.closest ? alvo.closest('.dn') : null;
      $$('.dn', nosEl).forEach(e => e.classList.toggle('alvo', e === no && no.dataset.n !== arr.n.id)); return;
    }
    if (arr.tipo === 'alca') {
      const i = arr.info, k = dg.vista.k, pos = i.ax === 0 ? (arr.cx + dx / k) : (arr.cy + dy / k), t = (pos - i.de) / (i.ate - i.de);
      arr.a.q = arr.a.q || {}; arr.a.q[arr.j] = Math.round(Math.max(0.04, Math.min(0.96, t)) * 1000) / 1000; arr.moveu = true; redesenhaLogo(); return;
    }
    if (arr.tipo === 'no') { arr.n.x = Math.round(arr.nx + dx / dg.vista.k); arr.n.y = Math.round(arr.ny + dy / dg.vista.k); arr.moveu = true; const el = nosEl.querySelector(`[data-n="${arr.n.id}"]`); el.style.left = arr.n.x + 'px'; el.style.top = arr.n.y + 'px'; redesenhaLogo(); }
    else { dg.vista.x = arr.vx + dx; dg.vista.y = arr.vy + dy; aplicaVista(); }
  };
  cv.onpointerup = ev => {
    if (arr && arr.tipo === 'liga') {
      const l = svg.querySelector('#liga-tmp'); if (l) l.remove(); cv.classList.remove('ligando'); $$('.dn', nosEl).forEach(e => e.classList.remove('alvo'));
      const alvo = document.elementFromPoint(ev.clientX, ev.clientY), no = alvo && alvo.closest ? alvo.closest('.dn') : null;
      if (arr.moveu && no && no.dataset.n !== arr.n.id) { const a = novaAresta(arr.n.id, no.dataset.n, $('#b-tipo').value); sel = a; desenha(); lateral(); salva(); }
      else if (arr.moveu) toast('Solte sobre outro bloco para ligar.');
      arr = null; return;
    }
    if (!arr) return; if (arr.moveu || arr.tipo === 'pan') salva(); arr = null; cv.classList.remove('pan');
  };
  cv.ondblclick = ev => {
    const sob = document.elementFromPoint(ev.clientX, ev.clientY), alca = sob && sob.closest ? sob.closest('.alca') : null;          // com o ponteiro capturado o alvo do evento é o fundo, não a bolinha
    if (alca) { const a = dg.arestas.find(x => x.id === alca.dataset.a); if (a && a.q) { delete a.q[alca.dataset.j]; if (!Object.keys(a.q).length) delete a.q; desenhaArestas(); lateral(); salva(); } return; }
    const noEl = ev.target.closest('.dn'); if (!noEl) return; const n = por(noEl.dataset.n); if (E[n.enun_id]) { n.aberto = !n.aberto; desenha(); salva(); } else { sel = n; lateral(); const t = $('#n-txt'); if (t) t.focus(); }
  };
  cv.onwheel = ev => { ev.preventDefault(); zoom(ev.deltaY < 0 ? 1.12 : 1 / 1.12, ev.clientX, ev.clientY); };
  function zoom(f, cx, cy) {
    const r = cv.getBoundingClientRect(); cx = (cx ?? r.left + r.width / 2) - r.left; cy = (cy ?? r.top + r.height / 2) - r.top;
    const k = Math.max(0.2, Math.min(2.5, dg.vista.k * f)), real = k / dg.vista.k;
    dg.vista.x = cx - (cx - dg.vista.x) * real; dg.vista.y = cy - (cy - dg.vista.y) * real; dg.vista.k = k; aplicaVista(); salva();
  }
  /** depois de organizar: os cartões de cada coluna são empilhados pela altura REAL (cartões altos não ficam um em cima do outro) */
  function empilha() {
    const cols = {}; dg.nos.forEach(n => (cols[n.x] = cols[n.x] || []).push(n));
    Object.values(cols).forEach(ns => { ns.sort((a, b) => a.y - b.y); let base = null; ns.forEach(n => { if (base !== null && n.y < base + 60) n.y = Math.round(base + 60); base = n.y + geomNo(n.id).h; }); });
    desenha();
  }
  function ajusta() {
    if (!dg.nos.length) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    dg.nos.forEach(n => { const g = geomNo(n.id); x0 = Math.min(x0, g.x); y0 = Math.min(y0, g.y); x1 = Math.max(x1, g.x + g.w); y1 = Math.max(y1, g.y + g.h); });
    const r = cv.getBoundingClientRect(), k = Math.min(1.2, Math.min((r.width - 60) / (x1 - x0), (r.height - 60) / (y1 - y0)));
    dg.vista.k = k; dg.vista.x = (r.width - (x1 - x0) * k) / 2 - x0 * k; dg.vista.y = (r.height - (y1 - y0) * k) / 2 - y0 * k; aplicaVista(); salva();
  }
  window.onkeydown = ev => {
    if (/INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if (ev.key === 'Delete' && sel) { const b = $('#n-del') || $('#a-del'); if (b) b.click(); }
    if (ev.key === 'Escape') { modoCon = false; srcCon = null; $('#b-con').classList.remove('on'); desenhaNos(); }
  };

  /* barra */
  $('#d-nome').onchange = ev => { nome = ev.target.value || nome; salva(); };
  $('#b-enun').onclick = async () => {
    const ids = await seletor({titulo: 'Adicionar enunciados ao diagrama', ja: dg.nos.map(n => n.enun_id).filter(Boolean)});
    const novos = ids.filter(i => !dg.nos.some(n => n.enun_id === i)); if (!novos.length) return;
    const r = cv.getBoundingClientRect(), bx = (-dg.vista.x + 30) / dg.vista.k, by = (-dg.vista.y + 30) / dg.vista.k;
    novos.forEach((i, k) => adicionaNo({enun_id: i}, bx + (k % 3) * 290, by + Math.floor(k / 3) * 150));
    await carregaE(); await importaRelacoes(true); desenha(); salva(); toast(novos.length + ' adicionado(s).');
  };
  /* menu do botão direito: opções do bloco e da seta */
  const fechaCtx = () => { const m = document.getElementById('ctx-dg'); if (m) m.remove(); };
  const menuCtx = (ev, titulo, itens) => {
    fechaCtx(); const m = document.createElement('div'); m.id = 'ctx-dg';
    const html = its => its.map((it, i) => it.sep ? '<hr>' : it.sub ? `<div class="ci tem-sub"><span>${it.t}</span><span class="seta-sub">▸</span><div class="sub">${html(it.sub)}</div></div>` : `<button class="ci ${it.bad ? 'bad' : ''} ${it.on ? 'on' : ''}" data-i="${it.id}">${it.on ? '✓ ' : ''}${it.t}</button>`).join('');
    const reg = {}; const numera = its => its.forEach(it => { if (it.sub) numera(it.sub); else if (!it.sep) { it.id = 'i' + Object.keys(reg).length; reg[it.id] = it; } }); numera(itens);
    m.innerHTML = `<div class="ct">${ESC(titulo)}</div>` + html(itens);
    m.onclick = e => { e.stopPropagation(); const b = e.target.closest('[data-i]'); if (!b) return; const it = reg[b.dataset.i]; fechaCtx(); if (it && it.f) it.f(); };
    m.oncontextmenu = e => e.preventDefault();
    document.body.appendChild(m);
    const w = m.offsetWidth, h = m.offsetHeight; m.style.left = Math.max(6, Math.min(ev.clientX, innerWidth - w - 6)) + 'px'; m.style.top = Math.max(6, Math.min(ev.clientY, innerHeight - h - 6)) + 'px';
    if (ev.clientX + w + 190 > innerWidth) m.classList.add('sub-esq');
  };
  document.addEventListener('click', fechaCtx); document.addEventListener('keydown', e => { if (e.key === 'Escape') fechaCtx(); });
  cv.oncontextmenu = ev => {
    const noEl = ev.target.closest('.dn'), arEl = ev.target.closest('.aresta');
    if (!noEl && !arEl) { ev.preventDefault(); menuCtx(ev, 'Diagrama', [
      {t: '＋ Enunciados…', f: () => $('#b-enun').click()}, {t: '＋ Nota aqui', f: () => $('#b-nota').click()}, {sep: 1},
      {t: 'Organizar em camadas →', f: () => organiza('cam')}, {t: 'Organizar em camadas ↓', f: () => organiza('camTB')}, {t: 'Organizar por tipo', f: () => organiza('tipo')}, {sep: 1},
      {t: '✨ Arrumar tudo', f: () => { aplicaSetas(ESTILOS_PRONTOS.limpo); organiza('cam'); }}, {t: '⤢ Ajustar à tela', f: ajusta}]); return; }
    ev.preventDefault();
    if (noEl) {
      const n = por(noEl.dataset.n), e = E[n.enun_id]; sel = n; desenhaNos(); desenhaArestas(); lateral();
      const itens = [];
      if (e) itens.push(opc.aoAbrirEnun ? {t: '📄 Ir ao PDF', f: () => opc.aoAbrirEnun(e)} : {t: '📄 Abrir no artigo', f: () => { location.hash = `#/paper/${e.paper_id}?e=${e.id}`; }});
      itens.push({t: '↗ Ligar a partir deste bloco', f: () => { modoCon = true; srcCon = n.id; $('#b-con').classList.add('on'); desenhaNos(); toast('Agora clique no bloco de destino.'); }});
      if (e) itens.push({t: n.aberto ? '▤ Recolher o texto' : '▤ Mostrar o texto todo', f: () => { n.aberto = !n.aberto; desenha(); salva(); }}, {t: '＋ Relacionados…', f: () => adicionaRelacionados(n)});
      else itens.push({t: '✎ Editar a nota', f: () => { mostraLado(true); const x = $('#n-txt'); if (x) x.focus(); }});
      itens.push({sep: 1});
      const cad = dg.arestas.filter(a => a.de === n.id || a.para === n.id).length;
      itens.push({t: `🎯 Animar só a cadeia deste bloco${cad ? '' : ' (sem setas)'}`, f: () => { if (!dg.anim) { dg.anim = 'pontos'; ls.set('anim_setas', dg.anim); sincroniza(); } sel = n; desenhaArestas(); }});
      if (e) itens.push({t: '⧉ Copiar o LaTeX do enunciado', f: () => { navigator.clipboard.writeText(e.texto); toast('LaTeX copiado.'); }});
      itens.push({sep: 1}, {t: '🗑 Remover do diagrama', bad: 1, f: () => { dg.nos = dg.nos.filter(x => x !== n); dg.arestas = dg.arestas.filter(a => a.de !== n.id && a.para !== n.id); sel = null; desenha(); lateral(); salva(); }});
      menuCtx(ev, e ? nomeEnun(e) : 'Nota', itens);
    } else {
      const a = dg.arestas.find(x => x.id === arEl.dataset.a); if (!a) return; sel = a; desenhaArestas(); lateral();
      const va = vis(a);
      menuCtx(ev, `${rotuloNo(va.de)} → ${rotuloNo(va.para)}`, [
        {t: 'Tipo da relação', sub: RELACOES.map(tp => ({t: nomeVis(tp), on: a.tipo === tp, f: () => { const antes = vis(a); a.tipo = tp; if (vis(a).de !== antes.de) [a.de, a.para] = [a.para, a.de]; desenhaArestas(); lateral(); salva(); }}))},
        {t: 'Formato desta seta', sub: [{t: 'igual às outras', on: !a.formato, f: () => { delete a.formato; desenhaArestas(); salva(); }}].concat(FORMATOS_SETA.map(([v, nm]) => ({t: nm, on: a.formato === v, f: () => { a.formato = v; desenhaArestas(); salva(); }})))},
        {t: '✎ Escrever um nome só para esta seta…', f: () => { const r = prompt('Nome da seta (vazio = usar o nome da relação):', a.rotulo || ''); if (r === null) return; a.rotulo = r.trim(); desenhaArestas(); lateral(); salva(); }},
        {t: '⇄ Inverter o sentido', f: () => { [a.de, a.para] = [a.para, a.de]; desenhaArestas(); lateral(); salva(); }},
        ...(a.q && Object.keys(a.q).length ? [{t: '↺ Quebra automática', f: () => { delete a.q; desenhaArestas(); lateral(); salva(); }}] : []), {sep: 1},
        {t: '🗑 Excluir a seta', bad: 1, f: () => { dg.arestas = dg.arestas.filter(x => x !== a); sel = null; desenhaArestas(); lateral(); salva(); }}]);
    }
  };
  $('#b-nota').onclick = () => { const bx = (-dg.vista.x + 60) / dg.vista.k, by = (-dg.vista.y + 60) / dg.vista.k; const n = adicionaNo({nota: ''}, bx, by); sel = n; desenha(); lateral(); salva(); };
  $('#b-con').onclick = () => { modoCon = !modoCon; srcCon = null; $('#b-con').classList.toggle('on', modoCon); toast(modoCon ? 'Clique no nó de origem.' : 'Modo conectar desligado.'); };
  const organiza = v => {
    const op = {dx: (LARGURAS[(dg.caixa || {}).largura] || 250) + 100};          // o espaço entre colunas acompanha a largura das caixas
    if (v === 'cam') layoutCamadas(dg, E, op); else if (v === 'camTB') layoutCamadas(dg, E, Object.assign({dir: 'TB'}, op)); else if (v === 'tipo') layoutPorTipo(dg, E, op);
    else if (v === 'grade') layoutGrade(dg, E, op); else return false;
    dg.layout = v; desenha(); empilha(); ajusta(); salva(); return true;
  };
  const sincroniza = () => { preencheTipos(); const s = $('#b-anim'); if (s) s.value = dg.anim || ''; };
  sincroniza();          // o seletor já nasce mostrando a animação que o diagrama realmente tem
  const aplicaSetas = (parte) => {
    Object.assign(dg, parte); if (parte.sentido) ls.set('sentido_setas', dg.sentido); if ('anim' in parte) { ls.set('anim_setas', dg.anim); const sa = $('#b-anim'); if (sa) sa.value = dg.anim || ''; } ls.set('formato_seta', dg.formato); ls.set('rotulos_setas', dg.rotulos); ls.set('espessura_seta', dg.espessura);
    sincroniza(); desenhaArestas(); salva();
  };
  $('#b-estilo').onclick = ev => {
    ev.stopPropagation();
    const velho = document.getElementById('menu-estilo-dg'); if (velho) return velho.remove();
    const m = document.createElement('div'); m.id = 'menu-estilo-dg';
    const sel_ = (k, lista) => `<select class="field" data-k="${k}">${lista.map(([v, n]) => `<option value="${v}" ${(dg[k] || (k === 'rotulos' ? 'sempre' : k === 'espessura' ? 'normal' : k === 'sentido' ? 'basico' : '')) === v ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    const opcoes = (lista, atual) => lista.map(([v, n]) => `<option value="${v}" ${atual === v ? 'selected' : ''}>${n}</option>`).join('');
    m.innerHTML = `<b>Idioma do diagrama</b>
      <label>Tipos e setas <select class="field" data-g="idioma">${opcoes([['', `o do material (${IDIOMAS[material()]})`], ...Object.entries(IDIOMAS)], dg.idioma || '')}</select></label>
      <label>Textos dos cartões <select class="field" data-g="textos" title="A tradução é feita no seu computador (Ferramentas de tradução), só para português e inglês">${opcoes([['', 'como estão no PDF'], ['trad', 'traduzidos para o idioma acima']], dg.textos || '')}</select></label>
      <b>Estilo das setas</b>
      <div class="ms-prontos">${Object.entries(ESTILOS_PRONTOS).map(([k, e]) => `<button class="btn sm" data-p="${k}" title="${ESC(e.dica)}">${e.nome}</button>`).join('')}</div>
      <label>Formato ${sel_('formato', FORMATOS_SETA)}</label><label>Nomes das relações ${sel_('rotulos', NOMES_SETA)}</label>
      <label>Sentido das relações ${sel_('sentido', SENTIDOS)}</label>
      <label>Espessura ${sel_('espessura', ESPESSURAS.map(e => [e[0], e[1]]))}</label><label>Animação ${sel_('anim', ANIMACOES)}</label>
      <b>Estilo das caixas</b>
      ${Object.entries(CAIXAS).map(([k, [nome, ops]]) => `<label>${nome} <select class="field" data-c="${k}">${ops.map(([v, n]) => `<option value="${v}" ${((dg.caixa || {})[k] || ops[0][0]) === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`).join('')}
      <b>Organizar o diagrama inteiro</b>
      <div class="ms-prontos"><button class="btn sm" data-l="cam" title="Quem é usado à esquerda, quem usa à direita">Camadas →</button><button class="btn sm" data-l="camTB" title="Quem é usado em cima, quem usa embaixo">Camadas ↓</button><button class="btn sm" data-l="tipo" title="Definições, lemas, teoremas, corolários e exemplos, cada tipo na sua coluna">Por tipo</button><button class="btn sm" data-l="grade" title="Uma coluna por artigo, na ordem das páginas">Por artigo</button></div>
      <button class="btn primary sm" data-l="tudo" title="Estilo Limpo, camadas e ajuste à tela de uma vez">✨ Arrumar tudo</button>
      <span class="muted small">Enunciados sem nenhuma relação ficam numa grade à parte, embaixo.</span>`;
    m.onclick = e => e.stopPropagation();
    m.onchange = async e => { const k = e.target.dataset.k, c = e.target.dataset.c, g = e.target.dataset.g; if (g) {
      dg[g] = e.target.value; if (g === 'idioma') ls.set('idioma_dg', dg.idioma);
      salva(); atualizaIdioma();
      if (dg.textos === 'trad' && !['pt', 'en'].includes(idiomaAtual)) toast('A tradução dos textos existe só para português e inglês.');
      try { await carregaTraducoes(true); } catch (er) { toast('Tradução: ' + er.message); }
      desenha(); lateral();
    } else if (k) aplicaSetas({[k]: e.target.value}); else if (c) {
      const velha = LARGURAS[(dg.caixa || {}).largura] || 250;
      aplicaCaixas({[c]: e.target.value});
      if (c === 'largura') { const r = ((LARGURAS[e.target.value] || 250) + 100) / (velha + 100); dg.nos.forEach(n => { n.x = Math.round(n.x * r); }); }          // caixa mais larga: as colunas se afastam na mesma proporção
      empilha(); salva();
    } };
    m.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.p) { aplicaSetas(ESTILOS_PRONTOS[b.dataset.p]); m.querySelectorAll('select[data-k]').forEach(s => { s.value = dg[s.dataset.k] || s.value; }); }
      else if (b.dataset.l === 'tudo') { aplicaSetas(ESTILOS_PRONTOS.limpo); organiza('cam'); m.remove(); }
      else if (b.dataset.l) organiza(b.dataset.l);
    });
    document.body.appendChild(m);
    const r = ev.currentTarget.getBoundingClientRect(); m.style.top = r.bottom + 6 + 'px'; m.style.left = Math.max(8, Math.min(r.left, innerWidth - 330)) + 'px'; m.style.maxHeight = Math.max(160, innerHeight - r.bottom - 18) + 'px'; m.style.overflowY = 'auto';
  };
  document.addEventListener('click', () => { const m = document.getElementById('menu-estilo-dg'); if (m) m.remove(); });
  /* menus pequenos da barra: ⤓ Exportar e ⋯ Mais */
  const menuBarra = (botao, titulo, itens) => {
    const r = botao.getBoundingClientRect(); menuCtx({clientX: r.left, clientY: r.bottom + 4}, titulo, itens);
  };
  const ctxExport = () => ({svg, nosEl, cv, dg, geomNo, nome, anim: dg.anim || 'cometa', arestasVis: dg.arestas.filter(a => por(a.de) && por(a.para)).map(a => { const v = vis(a); return {id: a.id, de: v.de, para: v.para}; })});
  const exporta = async (fn, rotulo) => { if (!window.ExportDg) { toast('Exportação indisponível.'); return; } toast(rotulo + '…'); try { await fn(window.ExportDg, ctxExport()); toast('Pronto: o arquivo foi baixado.'); } catch (e) { toast('Não deu para exportar: ' + e.message); } };
  $('#b-anim').onchange = ev => aplicaSetas({anim: ev.target.value});
  $('#b-exp').onclick = ev => { ev.stopPropagation(); menuBarra(ev.currentTarget, 'Exportar o diagrama', [
    {t: '🖼 Imagem PNG', f: () => exporta((X, c) => X.png(c, 2), 'Gerando a imagem')},
    {t: '🖼 Imagem PNG, tamanho grande (3×)', f: () => exporta((X, c) => X.png(c, 3), 'Gerando a imagem')},
    {t: '📄 PDF', f: () => exporta((X, c) => X.pdf(c), 'Gerando o PDF')},
    {t: '⬡ SVG (vetorial)', f: () => exporta((X, c) => X.svg(c), 'Gerando o SVG')}, {sep: 1},
    {t: `▶ Animação em HTML (${(ANIMACOES.find(a => a[0] === (dg.anim || 'cometa')) || ['', 'cometa'])[1]})`, f: () => exporta((X, c) => X.animadoHtml(c), 'Gerando a animação')},
    {t: '▶ Animação em SVG animado', f: () => exporta((X, c) => X.animadoSvg(c), 'Gerando a animação')},
    {t: '⧉ Copiar como Mermaid', f: copiaMermaid}]); };
  $('#b-mais').onclick = ev => { ev.stopPropagation(); menuBarra(ev.currentTarget, 'Mais', [
    {t: '🔗 Importar relações detectadas', f: () => importaRelacoes(false)},
    {t: '💾 Salvar este diagrama como arquivo (.wsessao)', f: () => salvaSessao({diagramas: [id], nome: 'diagrama-' + (nome || 'sem-nome').replace(/[^\w-]+/g, '-'), rotulo: 'o diagrama'})},
    {t: `🏷 Nomes das setas: ${(NOMES_SETA.find(n => n[0] === (dg.rotulos || 'sempre')) || ['', ''])[1]} (trocar)`, f: () => { const o = NOMES_SETA.map(n => n[0]), k = (o.indexOf(dg.rotulos || 'sempre') + 1) % o.length; aplicaSetas({rotulos: o[k]}); toast('Nomes das setas: ' + NOMES_SETA[k][1]); }},
    {t: '⤢ Ajustar o diagrama à tela', f: ajusta},
    {t: ladoAberto ? '◨ Ocultar o painel lateral' : '◨ Mostrar o painel lateral', f: () => mostraLado(!ladoAberto)}]); };
  $('#z-mais').onclick = () => zoom(1.2); $('#z-menos').onclick = () => zoom(1 / 1.2);
  const copiaMermaid = () => {
    const noIdioma = n => { const e = E[n.enun_id]; return e ? `${tipoNome(e.tipo)}${e.numero ? ' ' + e.numero : ''}${campo(e, 'titulo') ? ' (' + campo(e, 'titulo') + ')' : ''}` : tipoNome('nota'); };
    const nm = n => `${n.id}["${noIdioma(n).replace(/"/g, "'")}"]`;
    const t = 'flowchart LR\n' + dg.nos.map(n => '  ' + nm(n)).join('\n') + '\n' + dg.arestas.map(a => { const v = vis(a); return `  ${v.de} -- ${(a.rotulo || v.nome).replace(/"/g, "'")} --> ${v.para}`; }).join('\n');
    navigator.clipboard.writeText(t); toast('Mermaid copiado.');
  };
  if (opc.expoe) opc.expoe({adicionaEnun: async eid => {
    if (dg.nos.some(n => n.enun_id === eid)) { toast('Esse enunciado já está no diagrama.'); return; }
    const bx = (-dg.vista.x + 30) / dg.vista.k, by = (-dg.vista.y + 30) / dg.vista.k; adicionaNo({enun_id: eid}, bx, by);
    await carregaE(); await importaRelacoes(true); desenha(); salva(); toast('Adicionado ao diagrama.');
  }});
  atualizaIdioma(); try { await carregaTraducoes(false); } catch (e) { /* sem tradução guardada */ }
  desenha(); lateral();
  animaSetas(cv, svg, nosEl, dg, () => sel && !sel.de && dg.arestas.some(a => a.de === sel.id || a.para === sel.id) ? sel.id : null, desenhaArestas, a => vis(a));
  if (!dg.nos.some(n => n.x || n.y) && dg.nos.length) { layoutCamadas(dg, E); desenha(); dg.empilhar = true; }
  setTimeout(async () => {
    if (dg.empilhar) { try { await document.fonts.ready; } catch (e) { /* sem a API */ } empilha(); delete dg.empilhar; salva(); }          // diagrama novo: empilha pelas alturas medidas (uma vez só; depois valem as posições que a pessoa arrumar)
    desenhaArestas(); if (dg.nos.length && dg.vista.k === 1 && dg.vista.x === 40) ajusta();
  }, 80);
}
