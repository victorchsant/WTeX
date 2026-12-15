/* Diagramas: nós = enunciados (ou notas), setas = relações. Salvo automaticamente em dados/biblioteca.db */

/* ---------- lista de diagramas ---------- */
rota(/^\/diagramas$/, async () => {
  const [lista, ps] = await Promise.all([api('GET', '/diagramas'), api('GET', '/papers')]);
  view(`<div class="card"><div class="row sb"><h2>Diagramas</h2><div class="row"><button class="btn primary" id="novo">＋ Novo diagrama</button>
    <select class="field" id="dp"><option value="">… a partir de um artigo</option>${ps.filter(p => p.n_enunciados).map(p => `<option value="${p.id}">${ESC(p.nome)} (${p.n_enunciados})</option>`).join('')}</select></div></div>
    <p class="muted small" style="margin:6px 0 0">Monte mapas com os enunciados (definições, teoremas…) e ligue-os por relações: usa, implica, generaliza… “A partir de um artigo” já traz todos os enunciados dele e as relações detectadas.</p></div>
    <div class="stats" style="grid-template-columns:repeat(auto-fill,minmax(240px,1fr))">${lista.map(d => `<div class="stat" style="cursor:pointer" data-id="${d.id}"><b style="font-size:1.05rem">${ESC(d.nome)}</b><span>atualizado ${ESC((d.atualizado || '').replace('T', ' ').slice(0, 16))}</span>
      <div class="row" style="margin-top:6px"><a class="btn sm" href="#/diagramas/${d.id}">Abrir</a><button class="btn sm" data-dup="${d.id}">Duplicar</button><button class="btn sm bad" data-del="${d.id}">Excluir</button></div></div>`).join('') || '<div class="muted">Nenhum diagrama ainda.</div>'}</div>`);
  $('#novo').onclick = async () => { const nome = prompt('Nome do diagrama:', 'Novo diagrama'); if (!nome) return; const r = await api('POST', '/diagramas', {nome, dados: dadosVazios()}); location.hash = '#/diagramas/' + r.id; };
  $('#dp').onchange = async ev => {
    const pid = ev.target.value; if (!pid) return;
    const id = await diagramaDoArtigo(+pid, ps.find(x => x.id === +pid).nome); location.hash = '#/diagramas/' + id;
  };
  $$('[data-dup]').forEach(b => b.onclick = async ev => { ev.stopPropagation(); const d = await api('GET', '/diagramas/' + b.dataset.dup); const r = await api('POST', '/diagramas', {nome: d.nome + ' (cópia)', dados: d.dados}); location.hash = '#/diagramas/' + r.id; });
  $$('[data-del]').forEach(b => b.onclick = async ev => { ev.stopPropagation(); if (!confirm('Excluir este diagrama?')) return; await api('DELETE', '/diagramas/' + b.dataset.del); render(); });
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
const dadosVazios = () => ({nos: [], arestas: [], vista: {x: 40, y: 40, k: 1}, cont: {n: 0, a: 0}, formato: ls.get('formato_seta', 'orto'), anim: ls.get('anim_setas', '')});
const FORMATOS_SETA = [['orto', 'em ângulo'], ['reta', 'retas'], ['curva', 'curvas']];

/* ---------- layouts ---------- */
function layoutCamadas(dg, E) {
  const filhos = {}; dg.nos.forEach(n => filhos[n.id] = []);
  dg.arestas.forEach(a => { if (filhos[a.de]) filhos[a.de].push(a.para); });
  const prof = {}, vis = new Set();
  const f = id => { if (prof[id] !== undefined) return prof[id]; if (vis.has(id)) return 0; vis.add(id); const d = Math.max(-1, ...(filhos[id] || []).map(f)) + 1; vis.delete(id); return prof[id] = d; };
  dg.nos.forEach(n => f(n.id));
  const cols = {};
  dg.nos.forEach(n => (cols[prof[n.id]] = cols[prof[n.id]] || []).push(n));
  const chave = n => { const e = E[n.enun_id]; return e ? [e.paper_id, e.pagina, e.id] : [1e9, 0, 0]; };
  const LIN = 5; let desloc = 0;          // no máximo 5 nós por coluna: o excedente vai para colunas ao lado
  Object.keys(cols).sort((a, b) => a - b).forEach(c => {
    cols[c].sort((a, b) => { const x = chave(a), y = chave(b); return x[0] - y[0] || x[1] - y[1] || x[2] - y[2]; }).forEach((n, i) => { n.x = (desloc + Math.floor(i / LIN)) * 350; n.y = (i % LIN) * 160; });
    desloc += Math.ceil(cols[c].length / LIN);
  });
}
function layoutGrade(dg, E) {
  const porP = {}; dg.nos.forEach(n => { const e = E[n.enun_id]; (porP[e ? e.paper_id : 0] = porP[e ? e.paper_id : 0] || []).push(n); });
  Object.values(porP).forEach((ns, ci) => ns.sort((a, b) => ((E[a.enun_id] || {}).pagina || 0) - ((E[b.enun_id] || {}).pagina || 0)).forEach((n, i) => { n.x = ci * 350; n.y = i * 160; }));
}

/* ---------- animação do fluxo das setas (opcional; só na tela, não muda o diagrama) ---------- */
const ANIMACOES = [['', 'não'], ['pontos', 'pontos'], ['cometa', 'cometa'], ['tracos', 'traços'], ['passo', 'construção'], ['onda', 'onda']];

/** camada animada sobre as setas. O SVG é refeito a cada movimento, então a animação é recalculada pelo relógio e sobrevive ao redesenho.
 *  Com um bloco selecionado, anima só a cadeia dele (o que chega nele e o que sai dele). */
function animaSetas(cv, svg, nosEl, dg, noEscolhido, redesenha) {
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
    let ar = dg.arestas.filter(a => svg.querySelector(`.traco[data-t="${a.id}"]`));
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
  const salva = debounce(() => api('PUT', '/diagramas/' + id, {nome, dados: dg}), 500);
  const htmlDg = `<div class="dgbar">${opc.compacto ? '' : '<a class="btn sm" href="#/diagramas">← Diagramas</a>'}<input class="field" id="d-nome" value="${ESC(nome)}" style="flex:1 1 130px;min-width:110px;max-width:260px;font-weight:600">
    <button class="btn sm primary" id="b-enun">＋ Enunciados</button><button class="btn sm" id="b-nota">＋ Nota</button><button class="btn sm" id="b-con" title="Clique no nó de origem e depois no de destino">↗ Conectar</button>
    <select class="field" id="b-tipo">${RELACOES.map(t => `<option>${t}</option>`).join('')}</select><button class="btn sm" id="b-imp" title="Cria setas para as relações já detectadas entre os nós (detecte antes na tela do artigo: Detectar relações)">🔗 <span class="rot">Importar relações</span></button>
    <select class="field" id="b-form" title="Formato das setas. Nos três, elas se ajustam sozinhas para não passar por cima nem por baixo dos blocos.">${FORMATOS_SETA.map(([v, n]) => `<option value="${v}" ${(dg.formato || 'reta') === v ? 'selected' : ''}>Seta: ${n}</option>`).join('')}</select>
    <select class="field" id="b-anim" title="Animação do fluxo das setas (só na tela). Com um bloco selecionado, anima apenas a cadeia dele.">${ANIMACOES.map(([v, n]) => `<option value="${v}" ${(dg.anim || '') === v ? 'selected' : ''}>Animar: ${n}</option>`).join('')}</select>
    <select class="field" id="b-lay"><option value="">Organizar…</option><option value="cam">em camadas (por relações)</option><option value="grade">grade por artigo</option></select>
    <button class="btn sm" id="b-fit" title="Ajustar à tela">⤢ <span class="rot">Ajustar</span></button><button class="btn sm" id="b-mm" title="Copia o diagrama como texto Mermaid">⧉ <span class="rot">Mermaid</span></button></div>
    <div class="dg${opc.compacto ? ' compacto' : ''}"><div class="dgc" id="cv"><div class="mundo" id="mundo"><svg id="svg" width="1" height="1"></svg><div id="nos"></div></div>
      <div class="zoom"><button class="btn sm" id="z-mais">＋</button><button class="btn sm" id="z-menos">－</button></div>
      <div class="dg-dica" id="dica">Arraste o fundo para mover; roda do mouse = zoom; duplo clique no nó mostra o texto todo.</div></div><div class="lado" id="lado"></div></div>`;
  if (!raiz) view(htmlDg, true); else mount.innerHTML = htmlDg;
  const cv = $('#cv'), mundo = $('#mundo'), svg = $('#svg'), nosEl = $('#nos');
  const aplicaVista = () => { mundo.style.transform = `translate(${dg.vista.x}px,${dg.vista.y}px) scale(${dg.vista.k})`; };
  const por = nid => dg.nos.find(n => n.id === nid);

  function geomNo(nid) { const el = nosEl.querySelector(`[data-n="${nid}"]`); const n = por(nid); return el ? {x: n.x, y: n.y, w: el.offsetWidth, h: el.offsetHeight} : {x: n.x, y: n.y, w: 250, h: 70}; }
  function borda(g, alvoX, alvoY) {
    const cx = g.x + g.w / 2, cy = g.y + g.h / 2, dx = alvoX - cx, dy = alvoY - cy;
    if (!dx && !dy) return [cx, cy];
    const t = Math.min((g.w / 2) / (Math.abs(dx) || 1e-9), (g.h / 2) / (Math.abs(dy) || 1e-9));
    return [cx + dx * t, cy + dy * t];
  }
  function desenhaArestas() {
    const mk = (id, cor) => `<marker id="${id}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="${cor}"/></marker>`;
    let h = `<defs>${mk('seta-m', 'var(--muted)')}${mk('seta-a', 'var(--accent)')}${mk('seta-t', 'var(--teo)')}</defs>`, nomes = '';
    const vivas = dg.arestas.filter(a => por(a.de) && por(a.para)), blocos = {};
    dg.nos.forEach(n => blocos[n.id] = geomNo(n.id));          // posições e tamanhos de TODOS os cartões: as setas dão a volta neles
    const rotas = Rotas.todas(blocos, vivas.map(a => ({id: a.id, de: a.de, para: a.para, texto: a.rotulo || a.tipo, formato: a.formato || dg.formato || 'reta'})));
    vivas.forEach(a => {
      const gs = blocos[a.de], gt = blocos[a.para], rota = rotas[a.id];
      const c1 = [gs.x + gs.w / 2, gs.y + gs.h / 2], c2 = [gt.x + gt.w / 2, gt.y + gt.h / 2];
      const tracejada = a.tipo === 'relacionado' || a.tipo === 'motiva';
      const escolhida = a === sel || (sel && sel.id === a.id), teo = a.tipo === 'implica' || a.tipo === 'equivale a';
      const cor = escolhida ? 'var(--accent)' : (teo ? 'var(--teo)' : 'var(--muted)'), marc = escolhida ? 'seta-a' : (teo ? 'seta-t' : 'seta-m');
      // sem caminho (um cartão em cima do outro): traço simples entre as bordas
      const d = rota ? Rotas.svg(rota) : `M${borda(gs, c2[0], c2[1])} L${borda(gt, c1[0], c1[1])}`, txt = a.rotulo || a.tipo;
      h += `<path class="traco" data-t="${a.id}" d="${d}" fill="none" stroke="${cor}" stroke-width="2" ${tracejada ? 'stroke-dasharray="6 5"' : ''} marker-end="url(#${marc})"/><path class="aresta" data-a="${a.id}" d="${d}" fill="none" stroke="transparent" stroke-width="14"><title>${ESC(txt)}</title></path>`;
      const lugar = rota ? rota.rot : {x: (c1[0] + c2[0]) / 2, y: (c1[1] + c2[1]) / 2};
      if (lugar) nomes += `<g class="aresta${a.rotulo ? '' : ' auto'}" data-a="${a.id}" style="pointer-events:all;cursor:pointer" ${lugar.em_pe ? `transform="rotate(-90 ${lugar.x} ${lugar.y})"` : ''}><rect x="${lugar.x - txt.length * 3.6 - 5}" y="${lugar.y - 9}" width="${txt.length * 7.2 + 10}" height="18" rx="5" fill="var(--card)" stroke="${cor}"/><text x="${lugar.x}" y="${lugar.y + 4}" font-size="11" text-anchor="middle" fill="var(--ink)">${ESC(txt)}</text></g>`;
    });
    svg.innerHTML = h + '<g class="anim-g" style="pointer-events:none"></g>' + nomes;          // os nomes por último: nenhuma linha passa por cima deles
    $$('.aresta', svg).forEach(el => el.onclick = ev => { ev.stopPropagation(); sel = dg.arestas.find(a => a.id === el.dataset.a); lateral(); desenhaArestas(); });
  }
  function desenhaNos() {
    nosEl.innerHTML = dg.nos.map(n => {
      const e = E[n.enun_id];
      const corpo = e ? `<div class="cab">${chip(e.tipo)}<b>${ESC(e.numero || '')} ${ESC(e.titulo || '')}</b><span class="muted tiny art">${ESC(e.paper_nome ? e.paper_nome.slice(0, 18) : '')}</span></div><div class="tx" data-tx="${n.id}"></div>`
        : `<div class="cab"><b>📝 Nota</b></div><div class="tx" data-tx="${n.id}"></div>`;
      return `<div class="dn ${e ? 't-' + corDe(e.tipo) : 't-nota'} ${n.aberto ? 'aberto' : ''} ${sel && sel.id === n.id ? 'sel' : ''} ${srcCon === n.id ? 'src' : ''}" data-n="${n.id}" style="left:${n.x}px;top:${n.y}px">${corpo}</div>`;
    }).join('');
    dg.nos.forEach(n => { const el = nosEl.querySelector(`[data-tx="${n.id}"]`); const e = E[n.enun_id]; el.textContent = e ? e.texto.slice(0, n.aberto ? 4000 : 260) : (n.nota || 'Duplo clique para escrever…'); math(el); });
  }
  const desenha = () => { desenhaNos(); desenhaArestas(); aplicaVista(); };
  const aoRotulos = () => { if (cv.isConnected) desenha(); else document.removeEventListener('rotulos', aoRotulos); };
  document.addEventListener('rotulos', aoRotulos);

  /* painel lateral */
  function lateral() {
    const l = $('#lado');
    if (sel && sel.de) {   // aresta
      const a = sel;
      l.innerHTML = `<h4>Relação</h4><p class="small">${ESC(rotuloNo(a.de))} → ${ESC(rotuloNo(a.para))}</p><label class="f">Tipo<select class="field" id="a-tipo">${RELACOES.map(t => `<option ${t === a.tipo ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
        <label class="f" style="margin-top:6px">Rótulo (opcional)<input class="field" id="a-rot" value="${ESC(a.rotulo || '')}"></label>
        <label class="f" style="margin-top:6px">Formato desta seta<select class="field" id="a-form"><option value="">igual às outras</option>${FORMATOS_SETA.map(([v, n]) => `<option value="${v}" ${a.formato === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <div class="row" style="margin-top:8px"><button class="btn sm" id="a-inv">⇄ Inverter</button><button class="btn sm bad" id="a-del">Excluir</button></div>`;
      $('#a-tipo').onchange = ev => { a.tipo = ev.target.value; desenhaArestas(); salva(); };
      $('#a-rot').oninput = ev => { a.rotulo = ev.target.value; desenhaArestas(); salva(); };
      $('#a-form').onchange = ev => { if (ev.target.value) a.formato = ev.target.value; else delete a.formato; desenhaArestas(); salva(); };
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
        l.innerHTML = `<h4>Nota</h4><textarea class="field" id="n-txt" rows="6">${ESC(n.nota || '')}</textarea><div class="row" style="margin-top:8px"><button class="btn sm bad" id="n-del">Remover</button></div>`;
        $('#n-txt').oninput = ev => { n.nota = ev.target.value; const el = nosEl.querySelector(`[data-tx="${n.id}"]`); el.textContent = n.nota; salva(); };
      }
      $('#n-del').onclick = () => { dg.nos = dg.nos.filter(x => x !== n); dg.arestas = dg.arestas.filter(a => a.de !== n.id && a.para !== n.id); sel = null; desenha(); lateral(); salva(); };
    } else {
      l.innerHTML = `<h4>Como usar</h4><ul class="small" style="padding-left:18px"><li><b>＋ Enunciados</b>: escolha definições, teoremas… de qualquer artigo.</li><li><b>↗ Conectar</b>: clique no enunciado de origem e depois no de destino (a seta é “origem usa/implica… destino”).</li>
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
    const noEl = ev.target.closest('.dn'), ar = ev.target.closest('.aresta');
    if (ar || ev.target.closest('.zoom') || ev.target.closest('.dg-dica')) return;
    if (noEl) {
      const n = por(noEl.dataset.n);
      if (modoCon) {
        if (!srcCon) { srcCon = n.id; sel = n; desenhaNos(); toast('Agora clique no destino.'); }
        else if (srcCon !== n.id) { dg.arestas.push({id: 'a' + (++dg.cont.a), de: srcCon, para: n.id, tipo: $('#b-tipo').value, rotulo: ''}); srcCon = null; modoCon = false; $('#b-con').classList.remove('on'); sel = dg.arestas[dg.arestas.length - 1]; desenha(); lateral(); salva(); }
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
    if (arr.tipo === 'no') { arr.n.x = Math.round(arr.nx + dx / dg.vista.k); arr.n.y = Math.round(arr.ny + dy / dg.vista.k); arr.moveu = true; const el = nosEl.querySelector(`[data-n="${arr.n.id}"]`); el.style.left = arr.n.x + 'px'; el.style.top = arr.n.y + 'px'; redesenhaLogo(); }
    else { dg.vista.x = arr.vx + dx; dg.vista.y = arr.vy + dy; aplicaVista(); }
  };
  cv.onpointerup = () => { if (!arr) return; if (arr.moveu || arr.tipo === 'pan') salva(); arr = null; cv.classList.remove('pan'); };
  cv.ondblclick = ev => { const noEl = ev.target.closest('.dn'); if (!noEl) return; const n = por(noEl.dataset.n); if (E[n.enun_id]) { n.aberto = !n.aberto; desenha(); salva(); } else { sel = n; lateral(); const t = $('#n-txt'); if (t) t.focus(); } };
  cv.onwheel = ev => { ev.preventDefault(); zoom(ev.deltaY < 0 ? 1.12 : 1 / 1.12, ev.clientX, ev.clientY); };
  function zoom(f, cx, cy) {
    const r = cv.getBoundingClientRect(); cx = (cx ?? r.left + r.width / 2) - r.left; cy = (cy ?? r.top + r.height / 2) - r.top;
    const k = Math.max(0.2, Math.min(2.5, dg.vista.k * f)), real = k / dg.vista.k;
    dg.vista.x = cx - (cx - dg.vista.x) * real; dg.vista.y = cy - (cy - dg.vista.y) * real; dg.vista.k = k; aplicaVista(); salva();
  }
  /** depois de organizar: os cartões de cada coluna são empilhados pela altura REAL (cartões altos não ficam um em cima do outro) */
  function empilha() {
    const cols = {}; dg.nos.forEach(n => (cols[n.x] = cols[n.x] || []).push(n));
    Object.values(cols).forEach(ns => { ns.sort((a, b) => a.y - b.y); let base = null; ns.forEach(n => { if (base !== null && n.y < base + 44) n.y = Math.round(base + 44); base = n.y + geomNo(n.id).h; }); });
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
  $('#b-nota').onclick = () => { const bx = (-dg.vista.x + 60) / dg.vista.k, by = (-dg.vista.y + 60) / dg.vista.k; const n = adicionaNo({nota: ''}, bx, by); sel = n; desenha(); lateral(); salva(); };
  $('#b-con').onclick = () => { modoCon = !modoCon; srcCon = null; $('#b-con').classList.toggle('on', modoCon); toast(modoCon ? 'Clique no nó de origem.' : 'Modo conectar desligado.'); };
  $('#b-imp').onclick = () => importaRelacoes(false);
  $('#b-form').onchange = ev => { dg.formato = ev.target.value; ls.set('formato_seta', dg.formato); desenhaArestas(); salva(); };
  $('#b-anim').onchange = ev => { dg.anim = ev.target.value; ls.set('anim_setas', dg.anim); salva(); };
  $('#b-lay').onchange = ev => { const v = ev.target.value; ev.target.value = ''; if (v === 'cam') layoutCamadas(dg, E); else if (v === 'grade') layoutGrade(dg, E); else return; desenha(); empilha(); ajusta(); salva(); };
  $('#b-fit').onclick = ajusta;
  $('#z-mais').onclick = () => zoom(1.2); $('#z-menos').onclick = () => zoom(1 / 1.2);
  $('#b-mm').onclick = () => {
    const nm = n => `${n.id}["${rotuloNo(n.id).replace(/"/g, "'")}"]`;
    const t = 'flowchart LR\n' + dg.nos.map(n => '  ' + nm(n)).join('\n') + '\n' + dg.arestas.map(a => `  ${a.de} -- ${(a.rotulo || a.tipo).replace(/"/g, "'")} --> ${a.para}`).join('\n');
    navigator.clipboard.writeText(t); toast('Mermaid copiado.');
  };
  if (opc.expoe) opc.expoe({adicionaEnun: async eid => {
    if (dg.nos.some(n => n.enun_id === eid)) { toast('Esse enunciado já está no diagrama.'); return; }
    const bx = (-dg.vista.x + 30) / dg.vista.k, by = (-dg.vista.y + 30) / dg.vista.k; adicionaNo({enun_id: eid}, bx, by);
    await carregaE(); await importaRelacoes(true); desenha(); salva(); toast('Adicionado ao diagrama.');
  }});
  desenha(); lateral();
  animaSetas(cv, svg, nosEl, dg, () => sel && !sel.de && dg.arestas.some(a => a.de === sel.id || a.para === sel.id) ? sel.id : null, desenhaArestas);
  if (!dg.nos.some(n => n.x || n.y) && dg.nos.length) { layoutCamadas(dg, E); desenha(); dg.empilhar = true; }
  setTimeout(async () => {
    if (dg.empilhar) { try { await document.fonts.ready; } catch (e) { /* sem a API */ } empilha(); delete dg.empilhar; salva(); }          // diagrama novo: empilha pelas alturas medidas (uma vez só; depois valem as posições que a pessoa arrumar)
    desenhaArestas(); if (dg.nos.length && dg.vista.k === 1 && dg.vista.x === 40) ajusta();
  }, 80);
}
