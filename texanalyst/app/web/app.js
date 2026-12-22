/* TexAnalyst: interface (HTML + JS puro, KaTeX local). Módulos: app.js (base, biblioteca, artigo, enunciados), diagramas.js, tex.js */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const ESC = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const TIPOS = {          // a ordem é a de leitura: primeiro o que se define e supõe, depois os resultados
  def: ['Definição', 'def'], not: ['Notação', 'out'], cond: ['Condição', 'out'], hip: ['Hipótese', 'out'], ex: ['Exemplo', 'ex'],
  lema: ['Lema', 'prop'], prop: ['Proposição', 'prop'], teo: ['Teorema', 'teo'], coro: ['Corolário', 'coro'],
  afirm: ['Afirmação', 'out'], conj: ['Conjectura', 'out'], obs: ['Observação', 'out'], prob: ['Problema', 'out']
};
const RELACOES = ['usa', 'implica', 'generaliza', 'caso particular de', 'equivale a', 'exemplo de', 'motiva', 'relacionado', 'contraexemplo de', 'dual de'];
const STATUS = {auto: ['automático', 'warn'], ocr: ['lido por OCR', 'warn'], editado: ['editado', ''], verificado: ['verificado ✓', 'ok'], manual: ['manual', '']};
const corDe = t => (TIPOS[t] || ['', 'out'])[1];
const rotDe = t => (TIPOS[t] || [t])[0];
const hhmm = () => new Date().toTimeString().slice(0, 5);

async function api(met, caminho, corpo) {
  const r = await fetch('/api' + caminho, {method: met, headers: {'Content-Type': 'application/json'}, body: corpo ? JSON.stringify(corpo) : undefined});
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { status('erro ao salvar', 'erro'); throw new Error(j.erro || r.status); }
  if (met !== 'GET' && !/\/(ocr|analisar|compilar|scan|relacoes-auto)/.test(caminho)) status('salvo ' + hhmm(), 'ok');
  return j;
}
function status(t, cls) { const el = $('#status'); el.textContent = t; el.className = 'pilula' + (cls ? ' ' + cls : ''); }
let toastT;
function toast(t) { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('on'), 3200); }
function math(el) {
  if (typeof renderMathInElement !== 'function') return;
  renderMathInElement(el, {throwOnError: false, delimiters: [{left: '$$', right: '$$', display: true}, {left: '\\[', right: '\\]', display: true}, {left: '\\(', right: '\\)', display: false}, {left: '$', right: '$', display: false}]});
}
function preview(el, texto, tipo) { el.className = 'preview t-' + corDe(tipo); el.textContent = texto || '(vazio)'; math(el); }
const view = (h, cheio) => { const v = $('#view'); v.innerHTML = h; v.classList.toggle('cheio', !!cheio); };
const chip = t => `<span class="chip ${corDe(t)}">${rotDe(t)}</span>`;
const nomeEnun = e => `${rotDe(e.tipo)}${e.numero ? ' ' + e.numero : ''}${e.titulo ? ' (' + e.titulo + ')' : ''}`;
const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
const ls = {get: (k, d) => { try { const v = localStorage.getItem('le_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem('le_' + k, JSON.stringify(v)); } catch (e) { /* ignora */ } }};

/* ---------------------------------------------------------- tema */
/* dentro do WTeX (modo Biblioteca) não há tema próprio: o WTeX manda as cores e o estilo e tudo aqui segue o dele */
if (window.parent !== window) {
  document.documentElement.dataset.embutido = '1';
  window.addEventListener('message', ev => {
    const d = ev.data; if (ev.source !== window.parent || !d || d.tipo !== 'wtex-tema') return;
    const r = document.documentElement;
    Object.entries(d.vars || {}).forEach(([k, v]) => { if (/^--[a-z-]+$/.test(k) && v) r.style.setProperty(k, v); });
    r.dataset.tema = d.tema === 'escuro' ? 'escuro' : 'claro'; r.style.colorScheme = r.dataset.tema === 'escuro' ? 'dark' : 'light';
    if (d.estilo === 'medio' || d.estilo === 'reto') r.dataset.estilo = d.estilo; else if (d.reto) r.dataset.estilo = 'reto'; else delete r.dataset.estilo;
    const aplicaIcones = () => window.IconesPB && window.IconesPB.define(d.icones || '');          // preto e branco: mesmo script do WTeX
    if (window.IconesPB) aplicaIcones();
    else if (d.icones && !document.getElementById('icones-pb-js')) { const s = document.createElement('script'); s.id = 'icones-pb-js'; s.src = ev.origin + '/icones_pb.js'; s.onload = aplicaIcones; document.head.appendChild(s); }
  });
  window.parent.postMessage({ tipo: 'wtex-tema-pedir' }, '*');
  /* a barra de IA do WTeX pede o texto da tela (só a janela que nos contém, no próprio computador); quem envia à IA é a pessoa, lá */
  window.addEventListener('message', ev => {
    if (ev.source !== window.parent || !ev.data || ev.data.tipo !== 'wtex-ia-contexto-pedir' || !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/.test(ev.origin)) return;
    const v = document.getElementById('view') || document.body;
    ev.source.postMessage({ tipo: 'wtex-ia-contexto', texto: v.innerText.slice(0, 60000) }, ev.origin);
  });
}
function aplicaTema() { if (document.documentElement.dataset.embutido) return; const t = ls.get('tema', 'auto'); if (t === 'auto') delete document.documentElement.dataset.tema; else document.documentElement.dataset.tema = t; $('#tema').textContent = {auto: '🌓', claro: '☀️', escuro: '🌙'}[t]; }
$('#voltar').onclick = () => history.back(); $('#avancar').onclick = () => history.forward();
document.addEventListener('keydown', e => { if (e.altKey && !e.ctrlKey && !e.shiftKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { const t = e.target; if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return; e.preventDefault(); e.key === 'ArrowLeft' ? history.back() : history.forward(); } });
$('#tema').onclick = () => { const o = ['auto', 'claro', 'escuro']; ls.set('tema', o[(o.indexOf(ls.get('tema', 'auto')) + 1) % 3]); aplicaTema(); toast('Tema: ' + ls.get('tema', 'auto')); };
aplicaTema();

/* ---------------------------------------------------------- estilo geral das caixas: arredondado ou reto (com pontas) */
const ESTILOS_CAIXA = [['arredondado', '▢', 'caixas arredondadas'], ['medio', '◻', 'cantos suaves (intermediário)'], ['reto', '◼', 'caixas retas, com pontas']];
function aplicaEstilo() { const e = ls.get('estilo', 'medio'), it = ESTILOS_CAIXA.find(x => x[0] === e) || ESTILOS_CAIXA[1]; if (e === 'reto' || e === 'medio') document.documentElement.dataset.estilo = e; else delete document.documentElement.dataset.estilo; $('#estilo').textContent = it[1]; $('#estilo').classList.toggle('on', e !== 'arredondado'); $('#estilo').title = 'Cantos das caixas: ' + it[2] + ' (clique para trocar: arredondado, intermediário, reto)'; }
$('#estilo').onclick = () => { const o = ESTILOS_CAIXA.map(x => x[0]), k = (o.indexOf(ls.get('estilo', 'medio')) + 1) % o.length; ls.set('estilo', o[k]); aplicaEstilo(); toast('Cantos das caixas: ' + ESTILOS_CAIXA[k][2]); };
aplicaEstilo();

/* ---------------------------------------------------------- rótulos extras (setas do diagrama, artigo nos cartões, nomes no PDF) */
const ROTULOS = [['setas', 'Nas setas do diagrama (usa, implica…)'], ['artigo', 'Nome do artigo nos cartões do diagrama'], ['pdf', 'Nomes dos enunciados na margem do PDF']];
function aplicaRotulos() {
  ROTULOS.forEach(([k]) => document.documentElement.toggleAttribute('data-sem-' + k, !ls.get('rot_' + k, true)));
  document.dispatchEvent(new Event('rotulos'));          // o diagrama aberto refaz as setas (os cartões mudam de altura)
}
$('#rotulos').onclick = ev => {
  ev.stopPropagation();
  const velho = document.getElementById('menu-rotulos'); if (velho) return velho.remove();
  const m = document.createElement('div'); m.id = 'menu-rotulos';
  m.innerHTML = '<b>Mostrar rótulos</b>' + ROTULOS.map(([k, n]) => `<label><input type="checkbox" data-k="${k}" ${ls.get('rot_' + k, true) ? 'checked' : ''}> ${n}</label>`).join('');
  m.onclick = e => e.stopPropagation();
  m.onchange = e => { ls.set('rot_' + e.target.dataset.k, e.target.checked); aplicaRotulos(); };
  document.body.appendChild(m);
  const r = ev.currentTarget.getBoundingClientRect(); m.style.top = r.bottom + 6 + 'px'; m.style.right = Math.max(8, innerWidth - r.right) + 'px';
};
document.addEventListener('click', () => { const m = document.getElementById('menu-rotulos'); if (m) m.remove(); });
document.addEventListener('keydown', e => { const m = document.getElementById('menu-rotulos'); if (m && e.key === 'Escape') m.remove(); });
aplicaRotulos();

/* ---------------------------------------------------------- ordem das abas (arrastar; no modo organizar, clicar leva a aba para o meio) */
const navEl = $('#nav');
const ordemAbas = () => [...navEl.children].map(a => a.dataset.t);
function aplicaOrdemAbas() {
  const salva = ls.get('abas', null); if (!Array.isArray(salva)) return;
  salva.forEach(t => { const a = navEl.querySelector(`[data-t="${t}"]`); if (a) navEl.appendChild(a); });          // abas novas (fora da lista salva) ficam no fim
  [...navEl.children].filter(a => !salva.includes(a.dataset.t)).forEach(a => navEl.appendChild(a));
}
aplicaOrdemAbas();
let organizando = false;
$('#abas-org').onclick = () => {
  organizando = !organizando; navEl.classList.toggle('organizando', organizando); $('#abas-org').classList.toggle('on', organizando);
  [...navEl.children].forEach(a => { a.draggable = organizando; });
  toast(organizando ? 'Organizar abas: arraste para mudar a ordem, ou clique numa aba para levá-la ao meio. Clique em ⇅ de novo para terminar.' : 'Ordem das abas salva.');
};
navEl.addEventListener('click', ev => {                              // no modo organizar, clicar NÃO navega: leva a aba para o meio
  if (!organizando) return;
  const a = ev.target.closest('a'); if (!a) return; ev.preventDefault(); ev.stopPropagation();
  const outros = [...navEl.children].filter(x => x !== a), meio = Math.floor(navEl.children.length / 2) - (navEl.children.length % 2 === 0 ? 1 : 0);
  outros.splice(meio, 0, a); outros.forEach(x => navEl.appendChild(x)); ls.set('abas', ordemAbas());
}, true);
let arrastada = null;
navEl.addEventListener('dragstart', ev => { if (!organizando) return; arrastada = ev.target.closest('a'); if (arrastada) { arrastada.classList.add('arrasta'); ev.dataTransfer.setData('text/plain', arrastada.dataset.t); } });
navEl.addEventListener('dragend', () => { if (arrastada) arrastada.classList.remove('arrasta'); $$('#nav a').forEach(a => a.classList.remove('alvo')); arrastada = null; });
navEl.addEventListener('dragover', ev => { if (!organizando || !arrastada) return; ev.preventDefault(); const a = ev.target.closest('a'); $$('#nav a').forEach(x => x.classList.toggle('alvo', x === a && x !== arrastada)); });
navEl.addEventListener('drop', ev => {
  if (!organizando || !arrastada) return; ev.preventDefault();
  const alvo = ev.target.closest('a'); if (!alvo || alvo === arrastada) return;
  const r = alvo.getBoundingClientRect(), depois = ev.clientX > r.left + r.width / 2;
  navEl.insertBefore(arrastada, depois ? alvo.nextSibling : alvo); ls.set('abas', ordemAbas());
});

/* ---------------------------------------------------------- janela: avisa o servidor que continua aberta (ele se encerra quando a janela fecha) */
const ping = () => fetch('/api/ping', {method: 'POST', body: '{}'}).catch(() => {});
ping(); setInterval(ping, 15000);
window.addEventListener('pagehide', () => { try { navigator.sendBeacon('/api/fechando', new Blob(['{}'], {type: 'application/json'})); } catch (e) { /* ignora */ } });

/* ---------------------------------------------------------- janela sem a barra do Windows (anfitrião pywebview: o servidor abre a página com ?sm=1) */
const SM = new URLSearchParams(location.search).get('sm') === '1';
(function iniciaSemMoldura() {
  if (!SM) return;
  document.documentElement.classList.add('sm');
  ['#sm-ctrl', '#sm-alca', '#sm-bordas'].forEach(q => { const e = $(q); if (e) e.hidden = false; });
  $('#sm-alca').hidden = true;
  const pw = () => window.pywebview && window.pywebview.api;
  const chama = (m, ...a) => { try { const f = pw(); return f && f[m] ? f[m](...a) : null; } catch (e) { return null; } };
  const sincroniza = async () => { const m = await chama('maximizada'); document.documentElement.classList.toggle('maxim', !!m); const b = $('#sm-max'); if (b) { b.innerHTML = m ? '&#10064;' : '&#9633;'; b.title = m ? 'Restaurar' : 'Maximizar'; } };
  $('#sm-min').onclick = () => chama('minimizar');
  $('#sm-max').onclick = async () => { await chama('alternar_maximizar'); sincroniza(); };
  $('#sm-fechar').onclick = () => chama('fechar');
  // arrastar: o deslocamento (px da tela) desde o início é aplicado pelo Python; rAF limita a frequência
  const gesto = (el, ev, aoMover) => {
    if (ev.button !== 0) return;
    ev.preventDefault();
    const x0 = ev.screenX, y0 = ev.screenY, k = window.devicePixelRatio || 1;
    let pend = null, vivo = true;
    const pronto = chama('gesto_inicio');
    const passo = () => { if (!vivo) return; if (pend) { const [dx, dy] = pend; pend = null; aoMover(Math.round(dx * k), Math.round(dy * k)); } requestAnimationFrame(passo); };
    const mv = e => { pend = [e.screenX - x0, e.screenY - y0]; };
    const fim = () => { vivo = false; if (pend) { const [dx, dy] = pend; pend = null; aoMover(Math.round(dx * k), Math.round(dy * k)); } el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', fim); el.removeEventListener('pointercancel', fim); try { el.releasePointerCapture(ev.pointerId); } catch (e) { /* ignora */ } sincroniza(); };
    try { el.setPointerCapture(ev.pointerId); } catch (e) { /* ignora */ }
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', fim); el.addEventListener('pointercancel', fim);
    Promise.resolve(pronto).then(() => requestAnimationFrame(passo));
  };
  const barra = $('.top');
  barra.addEventListener('pointerdown', ev => { if (ev.target.closest('button,input,select,textarea,a,.nav,.pilula')) return; gesto(barra, ev, (dx, dy) => chama('gesto_mover', dx, dy)); });
  barra.addEventListener('dblclick', ev => { if (ev.target.closest('button,input,select,textarea,a,.nav')) return; $('#sm-max').click(); });
  $('#sm-bordas').addEventListener('pointerdown', ev => { const b = ev.target.dataset && ev.target.dataset.b; if (b) gesto(ev.target, ev, (dx, dy) => chama('gesto_tamanho', b, dx, dy)); });
  window.addEventListener('pywebviewready', () => { sincroniza(); chama('titulo', document.title); });
  chama('titulo', document.title);
})();

/* ---------------------------------------------------------- motores de OCR de fórmulas (escolher / baixar / remover) */
async function abreMotores() {
  const fundo = document.createElement('div'); fundo.className = 'modal';
  fundo.innerHTML = '<div class="box" style="width:min(720px,94vw)"><div class="row sb"><h3>Motores de OCR de fórmulas</h3><button class="btn sm" id="mt-x">Fechar</button></div>' +
    '<div class="muted small">O motor lê a imagem de cada fórmula e devolve LaTeX; depois o programa aplica correções por código. Tudo roda no seu computador. Os modelos grandes são baixados uma vez, só se você quiser.</div><div id="mt-lista" class="scroll" style="padding:8px"></div></div>';
  document.body.appendChild(fundo);
  let vivo = true, tempo = null;
  const fecha = () => { vivo = false; clearTimeout(tempo); fundo.remove(); };
  fundo.querySelector('#mt-x').onclick = fecha;
  fundo.addEventListener('mousedown', e => { if (e.target === fundo) fecha(); });
  const carrega = async () => {
    if (!vivo) return;
    let d; try { d = await api('GET', '/ocr/motores'); } catch (e) { return; }
    const tem = d.motores.some(m => m.baixando);
    const linha = (m, extra) => `<label class="card flat" style="display:block;margin:6px 0;cursor:pointer"><div class="row sb"><span><input type="radio" name="mt" value="${m.id}" ${d.escolhido === m.id ? 'checked' : ''} ${(!m.instalado && m.id !== 'auto') ? 'disabled' : ''}> <b>${ESC(m.nome)}</b> ${m.em_uso ? '<span class="tag ok">em uso</span>' : ''} ${m.incluido ? '<span class="tag">já incluído</span>' : (m.instalado ? '<span class="tag ok">instalado</span>' : '<span class="tag warn">não instalado</span>')}</span><span class="small muted">${extra}</span></div><div class="small muted" style="margin:4px 0 0 22px">${ESC(m.desc)}</div></label>`;
    let h = `<label class="card flat" style="display:block;margin:6px 0;cursor:pointer"><span><input type="radio" name="mt" value="auto" ${d.escolhido === 'auto' ? 'checked' : ''}> <b>Automático</b></span> <span class="small muted">— usa o melhor motor instalado (hoje: ${d.em_uso ? ESC(d.motores.find(m => m.id === d.em_uso).nome) : 'nenhum'})</span></label>`;
    for (const m of d.motores) {
      const med = `acerto ≈ ${m.acerto}% · ~${m.seg} s/fórmula` + (m.mb ? ` · ${m.mb >= 1000 ? (m.mb / 1000).toFixed(2).replace('.', ',') + ' GB' : m.mb + ' MB'}` : '');
      let acao = '';
      if (m.baixando) acao = `<div class="small" style="margin:6px 0 0 22px">${ESC(m.msg)} <progress value="${(m.pct * 100).toFixed(0)}" max="100" style="width:160px;vertical-align:middle"></progress></div>`;
      else if (!m.incluido && !m.instalado) acao = `<div style="margin:6px 0 0 22px"><button type="button" class="btn sm primary" data-baixa="${m.id}">Baixar (${m.mb >= 1000 ? (m.mb / 1000).toFixed(2).replace('.', ',') + ' GB' : m.mb + ' MB'})</button>${m.erro ? ` <span class="small" style="color:var(--bad)">${ESC(m.erro)}</span>` : ''}</div>`;
      else if (!m.incluido) acao = `<div style="margin:6px 0 0 22px"><button type="button" class="btn sm bad" data-remove="${m.id}">Remover do computador</button></div>`;
      h += linha(m, med).replace('</label>', acao + '</label>');
    }
    fundo.querySelector('#mt-lista').innerHTML = h;
    fundo.querySelectorAll('input[name=mt]').forEach(r => r.onchange = async () => { await api('POST', '/ocr/motor', {id: r.value}); toast('Motor de OCR: ' + (r.value === 'auto' ? 'automático' : r.value)); carrega(); });
    fundo.querySelectorAll('[data-baixa]').forEach(b => b.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); b.disabled = true; await api('POST', '/ocr/baixar', {id: b.dataset.baixa}); toast('Download iniciado (acompanhe no canto da tela)'); carrega(); });
    fundo.querySelectorAll('[data-remove]').forEach(b => b.onclick = async ev => { ev.preventDefault(); ev.stopPropagation(); if (!confirm('Apagar o modelo ' + b.dataset.remove + ' deste computador? Você pode baixar de novo depois.')) return; await api('POST', '/ocr/remover', {id: b.dataset.remove}); carrega(); });
    clearTimeout(tempo); if (vivo) tempo = setTimeout(carrega, tem ? 1000 : 4000);
  };
  carrega();
}
$('#motores').onclick = abreMotores;

/* ---------------------------------------------------------- tarefas em segundo plano */
let pollT = null, aoConcluir = [];
async function pollTarefas() {
  let ts = [];
  try { ts = await api('GET', '/tarefas'); } catch (e) { return; }
  const ativas = ts.filter(t => t.estado === 'na fila' || t.estado === 'rodando');
  const box = $('#tarefas');
  const erros = ts.filter(t => t.estado === 'erro' && Date.now() / 1000 - t.fim < 20);
  if (ativas.length || erros.length) {
    box.hidden = false;
    box.innerHTML = `<b>Tarefas</b> ${ativas.length ? '(' + ativas.length + ')' : ''}` + [...ativas.slice(0, 5), ...erros].map(t => `<div class="small">${t.estado === 'erro' ? '⚠️' : t.estado === 'rodando' ? '⏳' : '🕓'} ${ESC(t.descricao)} <span class="muted">${ESC(t.msg || '')}</span></div>`).join('') + (ativas.length > 5 ? `<div class="muted small">… +${ativas.length - 5}</div>` : '');
  } else box.hidden = true;
  if (!ativas.length) { clearInterval(pollT); pollT = null; const f = aoConcluir; aoConcluir = []; f.forEach(fn => fn()); }
}
function observa(fn) { if (fn) aoConcluir.push(fn); if (!pollT) { pollT = setInterval(pollTarefas, 1500); pollTarefas(); } }

/* ---------------------------------------------------------- roteador */
const rotas = [];
const rota = (re, fn, aba) => rotas.push([re, fn, aba]);
let janelaLimpa = [];
const aoSair = fn => janelaLimpa.push(fn);
async function render() {
  janelaLimpa.forEach(f => f()); janelaLimpa = [];
  window.onmousemove = window.onmouseup = window.onkeydown = null; document.documentElement.classList.remove('dg-aberto');
  const h = location.hash.replace(/^#/, '') || '/';
  const [cam, qs] = h.split('?');
  const params = Object.fromEntries(new URLSearchParams(qs || ''));
  for (const [re, fn, aba] of rotas) {
    const m = re.exec(cam);
    if (m) { $$('#nav a').forEach(a => a.classList.toggle('on', a.dataset.t === aba)); try { await fn(...m.slice(1), params); } catch (e) { console.error(e); view(`<div class="card">⚠️ ${ESC(e.message)}</div>`); } return; }
  }
  view('<div class="card">Página não encontrada.</div>');
}
window.addEventListener('hashchange', render);

/* ---------------------------------------------------------- seletor de enunciados (usado em Diagramas e TeX) */
function seletor({titulo = 'Escolher enunciados', multi = true, ja = []} = {}) {
  return new Promise(async resolve => {
    const ps = await api('GET', '/papers');
    const m = document.createElement('div'); m.className = 'modal';
    m.innerHTML = `<div class="box"><div class="row sb"><h3>${ESC(titulo)}</h3><button class="btn sm" id="sx">✕</button></div>
      <div class="filtros" style="margin:0"><select class="field" id="s-paper"><option value="">todos os artigos</option>${ps.filter(p => p.n_enunciados).map(p => `<option value="${p.id}">${ESC(p.nome)} (${p.n_enunciados})</option>`).join('')}</select>
      <select class="field" id="s-tipo"><option value="">todos os tipos</option>${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select>
      <input class="field" id="s-q" placeholder="buscar…" style="flex:1;min-width:140px"></div>
      <div class="scroll" id="s-lista" style="min-height:200px"></div>
      <div class="row sb"><span class="muted small" id="s-n"></span><button class="btn primary" id="s-ok">${multi ? 'Adicionar' : 'Escolher'}</button></div></div>`;
    document.body.appendChild(m);
    const sel = new Set(), jaSet = new Set(ja);
    const fecha = v => { m.remove(); resolve(v); };
    const lista = async () => {
      const qs = new URLSearchParams(Object.entries({paper: $('#s-paper', m).value, tipo: $('#s-tipo', m).value, q: $('#s-q', m).value}).filter(([k, v]) => v)).toString();
      const es = await api('GET', '/enunciados' + (qs ? '?' + qs : ''));
      $('#s-lista', m).innerHTML = es.slice(0, 300).map(e => `<div class="it ${sel.has(e.id) ? 'marc' : ''}" data-id="${e.id}">${chip(e.tipo)}<b>${ESC(e.numero)}</b><span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${ESC(e.titulo || e.texto.slice(0, 110))}</span><span class="muted tiny">${ESC(e.paper_nome.slice(0, 22))} p.${e.pagina}</span>${jaSet.has(e.id) ? '<span class="tag">já está</span>' : ''}</div>`).join('') || '<div class="muted" style="padding:12px">Nada encontrado.</div>';
      if (es.length > 300) $('#s-lista', m).insertAdjacentHTML('beforeend', `<div class="muted small" style="padding:10px 12px">Mostrando 300 de ${es.length}. Escolha um artigo, um tipo ou busque para ver os outros.</div>`);
      $$('.it', m).forEach(it => it.onclick = () => { const id = +it.dataset.id; if (!multi) { fecha([id]); return; } sel.has(id) ? sel.delete(id) : sel.add(id); it.classList.toggle('marc'); $('#s-n', m).textContent = sel.size + ' selecionado(s)'; });
    };
    $('#sx', m).onclick = () => fecha([]);
    m.onclick = ev => { if (ev.target === m) fecha([]); };
    $('#s-ok', m).onclick = () => fecha([...sel]);
    $('#s-paper', m).onchange = lista; $('#s-tipo', m).onchange = lista; $('#s-q', m).oninput = debounce(lista, 250);
    lista();
  });
}

/* ---------------------------------------------------------- organizar a biblioteca: renomear pelo título e arrumar em pastas (com prévia e desfazer) */
function abreOrganiza(aoFim) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="box" style="width:min(900px,95vw)"><div class="row sb"><h3>Organizar a biblioteca</h3><button class="btn sm" id="o-x">Fechar</button></div>
    <div class="row"><button class="btn sm on" data-aba="renomear">Renomear pelo título</button><button class="btn sm" data-aba="pastas">Organizar em pastas</button><span class="grow"></span><button class="btn sm" id="o-desf" title="Volta a última renomeação ou mudança de pasta">↶ Desfazer a última operação</button></div>
    <div id="o-opc" class="row small"></div>
    <div class="row"><button class="btn primary" id="o-prev">Ver prévia</button><span class="muted small" id="o-info">Nada é alterado antes de você confirmar.</span></div>
    <div class="scroll" id="o-tab" style="min-height:140px"></div>
    <div class="row sb"><span class="muted small" id="o-sel"></span><button class="btn primary" id="o-ok" disabled>Aplicar</button></div></div>`;
  document.body.appendChild(m);
  let aba = 'renomear', itens = [];
  const fecha = () => { m.remove(); if (aoFim) aoFim(); };
  $('#o-x', m).onclick = fecha; m.addEventListener('mousedown', e => { if (e.target === m) fecha(); });
  const opcoes = () => {
    $('#o-opc', m).innerHTML = aba === 'renomear'
      ? `<label class="f" style="flex-direction:row;align-items:center;gap:6px">Formato do nome <select class="field" id="o-fmt"><option value="{titulo}">Título</option><option value="{autor} ({ano}) - {titulo}">Autor (ano) - Título</option><option value="{ano} - {titulo}">Ano - Título</option></select></label><span class="muted">O título é lido da 1ª página do PDF (ou dos metadados) e guardado em “Dados do artigo”; o que você já escreveu lá é respeitado.</span>`
      : `<label class="f" style="flex-direction:row;align-items:center;gap:6px">Critério <select class="field" id="o-crit"><option value="ano">Por ano de publicação</option><option value="autor">Por autor (campo “Autor(es)”)</option><option value="manual">Para uma pasta que eu escolher</option><option value="plana">Tirar de todas as subpastas (tudo na pasta principal)</option></select></label><input class="field" id="o-nome" placeholder="nome da pasta" style="display:none"><span class="muted">As pastas são criadas dentro da pasta da biblioteca; os arquivos são movidos de verdade.</span>`;
    const c = $('#o-crit', m); if (c) c.onchange = () => { $('#o-nome', m).style.display = c.value === 'manual' ? '' : 'none'; };
  };
  m.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { aba = b.dataset.aba; m.querySelectorAll('[data-aba]').forEach(x => x.classList.toggle('on', x === b)); itens = []; $('#o-tab', m).innerHTML = ''; $('#o-ok', m).disabled = true; $('#o-sel', m).textContent = ''; opcoes(); });
  opcoes();
  const resumo = () => { const n = m.querySelectorAll('#o-tab input[type=checkbox]:checked').length; $('#o-sel', m).textContent = `${n} arquivo(s) serão alterados`; $('#o-ok', m).disabled = !n; $('#o-ok', m).textContent = `Aplicar em ${n}`; };
  $('#o-prev', m).onclick = async () => {
    const info = $('#o-info', m); info.textContent = aba === 'renomear' ? 'Lendo os títulos dos PDFs… (alguns segundos)' : 'Montando a prévia…'; $('#o-prev', m).disabled = true;
    try {
      let r;
      if (aba === 'renomear') r = {itens: (await api('POST', '/biblioteca/propostas', {tipo: 'renomear', formato: $('#o-fmt', m).value})).itens};
      else r = await api('POST', '/biblioteca/propostas', {tipo: 'pastas', criterio: $('#o-crit', m).value, manual: ($('#o-nome', m).value || '').trim()});
      itens = r.itens;
      const tem = itens.filter(x => x.ok).length;
      info.textContent = `${tem} de ${itens.length} arquivo(s) com mudança.` + (r.base ? ' Pasta da biblioteca: ' + r.base : '');
      $('#o-tab', m).innerHTML = `<table><thead><tr><th></th><th>Arquivo atual</th><th>${aba === 'renomear' ? 'Novo nome (editável)' : 'Vai para a pasta'}</th></tr></thead><tbody>${itens.map((x, k) => `<tr class="${x.ok ? '' : 'muted'}"><td><input type="checkbox" data-k="${k}" ${x.ok ? 'checked' : 'disabled'}></td><td>${ESC(x.atual)}</td><td>${x.ok ? (aba === 'renomear' ? `<input class="field" data-nome="${k}" value="${ESC(x.novo)}" style="width:100%">` : `<b>${ESC(x.pasta)}</b> <span class="muted tiny">${x.de && x.de !== '.' ? 'de ' + ESC(x.de) : ''}</span>`) : `<span class="tiny">${ESC(x.motivo || '')}</span>`}</td></tr>`).join('')}</tbody></table>`;
      m.querySelectorAll('#o-tab input[type=checkbox]').forEach(c => c.onchange = resumo); resumo();
    } catch (e) { info.textContent = 'Erro: ' + e.message; }
    $('#o-prev', m).disabled = false;
  };
  $('#o-ok', m).onclick = async () => {
    const sel = [...m.querySelectorAll('#o-tab input[type=checkbox]:checked')].map(c => +c.dataset.k);
    const lista = sel.map(k => { const x = itens[k]; let dest = x.destino; if (aba === 'renomear') { const inp = m.querySelector(`[data-nome="${k}"]`); const nome = (inp ? inp.value : x.novo).replace(/[\\/:*?"<>|]+/g, ' ').trim(); if (!nome) return null; dest = x.destino.replace(/[^\\/]+$/, nome.toLowerCase().endsWith('.pdf') ? nome : nome + '.pdf'); } return {id: x.id, destino: dest}; }).filter(Boolean);
    if (!lista.length) return;
    if (!confirm(`${lista.length} arquivo(s) serão ${aba === 'renomear' ? 'renomeados' : 'movidos'} no disco. Dá para desfazer logo depois. Continuar?`)) return;
    $('#o-ok', m).disabled = true;
    try { const r = await api('POST', '/biblioteca/aplicar', {tipo: aba === 'renomear' ? 'renomear' : 'pastas', itens: lista}); toast(`${r.feitos} arquivo(s) alterado(s)` + (r.falhas.length ? `; ${r.falhas.length} falha(s): ${r.falhas[0].arquivo} — ${r.falhas[0].erro}` : '.')); fecha(); } catch (e) { toast('Erro: ' + e.message); }
  };
  $('#o-desf', m).onclick = async () => { if (!confirm('Desfazer a última operação de renomear/mover?')) return; try { const r = await api('POST', '/biblioteca/desfazer'); toast(r.erro || `${r.feitos} arquivo(s) voltaram ao lugar` + (r.falhas.length ? `; ${r.falhas.length} falha(s)` : '.')); if (!r.erro) fecha(); } catch (e) { toast('Erro: ' + e.message); } };
}

/* ---------------------------------------------------------- biblioteca */
/* escopo: pasta escolhida na Biblioteca. Quando é uma sessão (ex.: "Exemplos e testes", aberta pelo WTeX com ?pasta=), os números, a lista de artigos e os enunciados mostram só o que é dela */
let escopo = (() => { const u = new URLSearchParams(location.search).get('pasta'); try { if (u) sessionStorage.setItem('ta_escopo', u); return u || sessionStorage.getItem('ta_escopo') || '__todas'; } catch (e) { return u || '__todas'; } })();
const setEscopo = v => { escopo = v; try { sessionStorage.setItem('ta_escopo', v); } catch (e) { /* sem armazenamento */ } };
const pastaDoArtigo = (p, base) => { const c = (p.caminho || '').replace(/\\/g, '/'), b = (base || '').replace(/\\/g, '/').replace(/\/$/, ''); const d = c.slice(0, c.lastIndexOf('/')); return b && d.toLowerCase().startsWith(b.toLowerCase()) ? d.slice(b.length).replace(/^\//, '') : d.split('/').pop(); };

/* janela de confirmação do programa (no lugar do confirm() do navegador); resolve true/false */
function confirmaJanela(titulo, texto, rotuloOk = 'OK', perigo = false) {
  return new Promise(resolve => {
    const m = document.createElement('div'); m.className = 'modal'; m.style.zIndex = 80;
    m.innerHTML = `<div class="box" style="width:min(460px,94vw)" role="alertdialog" aria-modal="true"><h3 style="margin:0">${ESC(titulo)}</h3><p style="margin:0;line-height:1.45">${ESC(texto)}</p>
      <div class="row" style="justify-content:flex-end"><button class="btn" id="cj-n">Cancelar</button><button class="btn ${perigo ? 'bad' : 'primary'}" id="cj-s">${ESC(rotuloOk)}</button></div></div>`;
    document.body.appendChild(m);
    const fim = v => { document.removeEventListener('keydown', tecla, true); m.remove(); resolve(v); };
    const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fim(false); } else if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); fim(true); } };
    document.addEventListener('keydown', tecla, true);
    $('#cj-n', m).onclick = () => fim(false); $('#cj-s', m).onclick = () => fim(true); m.onmousedown = ev => { if (ev.target === m) fim(false); };
    $('#cj-n', m).focus();
  });
}
window.confirmaJanela = confirmaJanela;
/* ---------- sessões: salvar as análises e os diagramas como arquivo (.wsessao) e abrir numa pasta com os mesmos PDFs ---------- */
function salvaSessao(opc) {
  const qs = new URLSearchParams(); if (opc.ids && opc.ids.length) qs.set('ids', opc.ids.join(',')); if (opc.diagramas) qs.set('diagramas', opc.diagramas.join(',')); qs.set('nome', opc.nome || 'sessao');
  const a = document.createElement('a'); a.href = '/api/sessao/exportar?' + qs; a.download = (opc.nome || 'sessao') + '.wsessao'; document.body.appendChild(a); a.click(); a.remove();
  toast('Salvando ' + (opc.rotulo || 'a sessão') + '… o arquivo .wsessao leva análises, relações e diagramas, não os PDFs.');
}
function abreSessao(pastaPadrao, depois) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="box" style="width:min(620px,94vw)"><div class="row sb"><h3>📂 Abrir sessão</h3><button class="btn sm" id="ss-x">✕</button></div>
    <p class="muted small" style="margin:0">Escolha o arquivo .wsessao e a pasta onde estão os <b>mesmos PDFs</b>. Cada artigo é reconhecido pelo conteúdo do PDF, então o nome e a pasta podem ser outros. As análises e os diagramas entram sem apagar o que você já tem (os diagramas ganham um número se o nome já existir).</p>
    <input type="file" id="ss-arq" accept=".wsessao,.json" class="field">
    <input class="field" id="ss-pasta" placeholder="Pasta com os PDFs (subpastas incluídas)" value="${ESC(pastaPadrao || '')}">
    <label class="row small" style="gap:6px"><input type="checkbox" id="ss-sub"> substituir a análise dos artigos que já foram analisados aqui</label>
    <div id="ss-res" class="small"></div>
    <div class="row sb"><span class="muted small" id="ss-n"></span><button class="btn primary" id="ss-ok">Abrir sessão</button></div></div>`;
  document.body.appendChild(m);
  const fecha = () => m.remove(); $('#ss-x', m).onclick = fecha; m.onmousedown = ev => { if (ev.target === m) fecha(); };
  $('#ss-ok', m).onclick = async () => {
    const f = $('#ss-arq', m).files[0], pasta = $('#ss-pasta', m).value.trim();
    if (!f) { toast('Escolha o arquivo da sessão.'); return; } if (!pasta) { toast('Diga a pasta com os PDFs.'); return; }
    $('#ss-ok', m).disabled = true; $('#ss-n', m).textContent = 'Abrindo…';
    try {
      const pacote = JSON.parse(await f.text()), r = await api('POST', '/sessao/importar', {pacote, pasta, substituir: $('#ss-sub', m).checked});
      $('#ss-res', m).innerHTML = `<b>Pronto.</b> ${r.artigos} artigo(s) reconhecido(s), ${r.enunciados} enunciado(s), ${r.relacoes} relação(ões), ${r.diagramas} diagrama(s)` + (r.traducoes ? `, ${r.traducoes} tradução(ões)` : '') + '.'
        + (r.ja_analisados.length ? `<br>Já tinham análise aqui (mantida): ${r.ja_analisados.map(ESC).join('; ')}.` : '')
        + (r.sem_pdf.length ? `<br><span style="color:var(--warn)">Sem o PDF nesta pasta: ${r.sem_pdf.map(ESC).join('; ')}.</span>` : '')
        + (r.sem_enunciado_no_diagrama ? `<br>${r.sem_enunciado_no_diagrama} bloco(s) de diagrama ficaram de fora por falta do artigo.` : '');
      $('#ss-n', m).textContent = ''; $('#ss-ok', m).textContent = 'Fechar'; $('#ss-ok', m).disabled = false; $('#ss-ok', m).onclick = () => { fecha(); if (depois) depois(); };
    } catch (e) { $('#ss-res', m).innerHTML = `<span style="color:var(--bad)">Não deu: ${ESC(e.message)}</span>`; $('#ss-n', m).textContent = ''; $('#ss-ok', m).disabled = false; }
  };
}
window.salvaSessao = salvaSessao; window.abreSessao = abreSessao;
/* artigo a partir do código: escolher os arquivos (ou um .zip), enviar, compilar */
function adicionaTex() {
  const i = document.createElement('input'); i.type = 'file'; i.multiple = true;
  i.accept = '.tex,.ltx,.sty,.cls,.bib,.bbl,.bst,.def,.cfg,.clo,.tikz,.pgf,.zip,.gz,.tgz,.tar,.png,.jpg,.jpeg,.pdf,.eps';
  i.onchange = async () => {
    if (!i.files.length) return;
    try {
      toast('Enviando o projeto…');
      const arquivos = await Promise.all([...i.files].map(f => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok({nome: f.name, b64: String(r.result).split(',')[1] || ''}); r.onerror = erro; r.readAsDataURL(f); })));
      const x = await api('POST', '/tex/adicionar', {arquivos});
      toast(`${x.ids.length} documento(s) na fila: compilando o LaTeX…`);
      observa(() => { if (location.hash === '' || location.hash === '#/') render(); });
      render();
    } catch (e) { toast('Erro: ' + e.message); }
  };
  i.click();
}
/* cartão da referência clicada na página */
function cartaoReferencia(r, ev) {
  const velho = document.getElementById('cartao-ref'); if (velho) velho.remove();
  const m = document.createElement('div'); m.id = 'cartao-ref'; m.className = 'card';
  m.innerHTML = `<div class="small"><b>[${ESC(r.n)}]</b> ${ESC(r.texto)}</div><div class="row small" style="margin-top:8px">
    ${r.na_biblioteca ? `<a class="btn sm primary" href="#/paper/${r.na_biblioteca}">📄 Abrir (já está na biblioteca)</a>` : '<button class="btn sm primary" id="cr-baixa">⤓ Buscar e baixar</button>'}
    ${r.url ? `<a class="btn sm" href="${ESC(r.url)}" target="_blank" rel="noopener noreferrer">↗ Abrir o link</a>` : ''}<button class="btn sm" id="cr-x">Fechar</button></div>`;
  document.body.appendChild(m);
  m.style.left = Math.max(8, Math.min(ev.clientX, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, ev.clientY + 14 + m.offsetHeight > innerHeight ? ev.clientY - m.offsetHeight - 14 : ev.clientY + 14) + 'px';
  const fecha = () => { m.remove(); document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', esc); window.removeEventListener('hashchange', fecha); };
  const fora = e => { if (!m.contains(e.target)) fecha(); }, esc = e => { if (e.key === 'Escape') fecha(); };
  document.addEventListener('pointerdown', fora, true); document.addEventListener('keydown', esc); window.addEventListener('hashchange', fecha);
  $('#cr-x', m).onclick = fecha;
  const b = $('#cr-baixa', m); if (b) b.onclick = () => { fecha(); janelaReferencia(r.consulta); };
}

/* ---------- referências: buscar por título, DOI ou arXiv; baixar a cópia livre; sem ela, avisar e mostrar o DOI ---------- */
const enderecoRef = r => r.doi ? 'https://doi.org/' + encodeURI(r.doi) : (r.arxiv ? 'https://arxiv.org/abs/' + encodeURI(r.arxiv) : '');
function avisoSemPdf(r) {
  const url = enderecoRef(r), m = document.createElement('div'); m.className = 'modal'; m.style.zIndex = 70;
  m.innerHTML = `<div class="box" style="width:min(560px,94vw)" role="alertdialog" aria-modal="true"><h3 style="margin:0">Não deu para baixar automaticamente</h3>
    <p style="margin:0">${r.titulo ? '<b>' + ESC(r.titulo) + '</b><br>' : ''}Não achei uma cópia livre do PDF. ${url ? 'Acesse pelo endereço abaixo (pode pedir o acesso da sua instituição), salve o PDF na pasta da biblioteca e use <b>Escanear pasta</b>.' : 'Essa referência não tem DOI conhecido: procure pelo título no site da revista ou da editora.'}</p>
    ${url ? `<p style="margin:0;word-break:break-all"><a href="${ESC(url)}" target="_blank" rel="noopener noreferrer">${ESC(url)}</a></p>` : ''}
    <div class="row" style="justify-content:flex-end">${url ? '<button class="btn" id="av-c">⧉ Copiar o endereço</button>' : ''}<button class="btn" id="av-g">🔍 Pesquisar no Google</button><button class="btn primary" id="av-x">Entendi</button></div></div>`;
  document.body.appendChild(m);
  $('#av-x', m).onclick = () => m.remove(); m.onmousedown = ev => { if (ev.target === m) m.remove(); };
  $('#av-g', m).onclick = () => pesquisaGoogle(r.doi || r.titulo || r.arxiv);
  if (url) $('#av-c', m).onclick = () => { navigator.clipboard.writeText(url).then(() => toast('Endereço copiado.'), () => toast('Selecione o endereço e copie.')); };
}
async function pesquisaGoogle(q) {
  try { await api('POST', '/refs/google', {q}); toast('Pesquisa aberta no navegador.'); } catch (e) { toast('Não deu para abrir o navegador: ' + e.message); }
}
function janelaReferencia(consulta, depois) {
  const m = document.createElement('div'); m.className = 'modal'; m.style.zIndex = 60;
  m.innerHTML = `<div class="box" style="width:min(760px,95vw)"><div class="row sb"><h3>🔎 Baixar referência</h3><button class="btn sm" id="rf-x">Fechar</button></div>
    <div class="row"><input class="field" id="rf-q" style="flex:1;min-width:240px" placeholder="Título, DOI (10.…) ou número do arXiv (2101.00001)" value="${ESC(consulta || '')}"><button class="btn primary" id="rf-ok">Buscar e baixar</button><button class="btn" id="rf-g" title="Abre no navegador uma pesquisa pelo título ou DOI">🔍 Google</button></div>
    <p class="muted small" style="margin:0">A busca usa a internet (arXiv, Crossref e OpenAlex) e só baixa cópias livres. Quando o resultado é o mesmo que você pediu, o download começa sozinho.</p>
    <div id="rf-st" class="small"></div><div class="scroll" id="rf-res" style="max-height:52vh"></div></div>`;
  document.body.appendChild(m);
  let itens = [], mudou = false;
  const fecha = () => { m.remove(); if (mudou && depois) depois(); };
  $('#rf-x', m).onclick = fecha; m.onmousedown = ev => { if (ev.target === m) fecha(); };
  const st = t => { $('#rf-st', m).textContent = t; };
  const baixa = async (r, botao) => {
    if (botao) botao.disabled = true;
    st('Baixando “' + (r.titulo || r.doi || r.arxiv) + '”…');
    try {
      const x = await api('POST', '/refs/baixar', {chave: r.chave});
      if (x.baixado) { mudou = true; st('Baixado: ' + x.arquivo + ' (a análise já está na fila).'); if (botao) botao.textContent = '✓ Baixado'; observa(); toast('Referência baixada.'); }
      else { st('Sem cópia livre para baixar.'); if (botao) botao.disabled = false; avisoSemPdf(x); if (!x.doi && !x.arxiv) pesquisaGoogle(x.titulo || r.titulo); }
    } catch (e) { st('Erro: ' + e.message); if (botao) botao.disabled = false; }
  };
  const busca = async () => {
    const q = $('#rf-q', m).value.trim(); if (!q) { toast('Escreva o título, o DOI ou o número do arXiv.'); return; }
    $('#rf-ok', m).disabled = true; st('Procurando…'); $('#rf-res', m).innerHTML = '';
    try {
      const x = await api('POST', '/refs/buscar', {q}); itens = x.itens;
      st(x.avisos.join(' '));
      $('#rf-res', m).innerHTML = itens.map((r, k) => `<div class="card flat" style="padding:8px 12px;margin-bottom:6px"><b>${ESC(r.titulo || r.doi || r.arxiv)}</b><div class="muted small">${ESC([r.autores, r.ano, r.revista].filter(Boolean).join(' · '))}</div>
        <div class="row small" style="margin-top:6px"><button class="btn sm ${r.exato ? 'primary' : ''}" data-k="${k}">⤓ Baixar</button>${enderecoRef(r) ? `<a href="${ESC(enderecoRef(r))}" target="_blank" rel="noopener noreferrer">${ESC(r.doi ? 'DOI ' + r.doi : 'arXiv:' + r.arxiv)}</a>` : ''}<span class="tag">${ESC(r.fonte)}</span>${r.exato ? '<span class="tag ok">é o que você pediu</span>' : ''}</div></div>`).join('')
        || `<div class="muted" style="padding:10px">Nada encontrado. Confira o título ou use o DOI.</div>`;
      $$('[data-k]', m).forEach(b => b.onclick = () => baixa(itens[+b.dataset.k], b));
      if (itens.length && itens[0].exato) await baixa(itens[0], $('[data-k="0"]', m));
      else { await pesquisaGoogle(q); st((x.avisos.join(' ') + ' Não achei exatamente esse trabalho: abri uma pesquisa no Google no navegador.').trim()); }
    } catch (e) { st('Erro: ' + e.message); await pesquisaGoogle(q); }
    $('#rf-ok', m).disabled = false;
  };
  $('#rf-g', m).onclick = () => { const q = $('#rf-q', m).value.trim(); if (q) pesquisaGoogle(q); else toast('Escreva o título ou o DOI.'); };
  $('#rf-ok', m).onclick = busca; $('#rf-q', m).onkeydown = ev => { if (ev.key === 'Enter') busca(); };
  if (consulta) busca(); else $('#rf-q', m).focus();
}
async function janelaBibliografia(paperId) {
  const m = document.createElement('div'); m.className = 'modal';
  m.innerHTML = `<div class="box" style="width:min(820px,95vw)"><div class="row sb"><h3>📚 Referências deste artigo</h3><div class="row"><button class="btn sm" id="bi-todas" title="Procura cada referência na internet e mostra onde achar ou baixar. Só roda quando você clica.">🌐 Pesquisar todas</button><button class="btn sm" id="bi-x">Fechar</button></div></div><div class="small muted" id="bi-st">Lendo o PDF…</div><div class="scroll" id="bi-res" style="max-height:60vh"></div></div>`;
  document.body.appendChild(m);
  $('#bi-x', m).onclick = () => m.remove(); m.onmousedown = ev => { if (ev.target === m) m.remove(); };
  try {
    const {itens} = await api('GET', `/papers/${paperId}/referencias`);
    $('#bi-st', m).textContent = itens.length ? `${itens.length} referência(s). A leitura é automática: confira o texto na janela de busca antes de baixar.` : 'Não achei a lista de referências no texto deste PDF. Use “Baixar referência” na aba Textos.';
    $('#bi-res', m).innerHTML = itens.map((r, k) => `<div class="row" style="align-items:flex-start;flex-wrap:nowrap;margin-bottom:6px"><button class="btn sm" data-r="${k}">🔎</button><span class="small"><b>[${ESC(r.n)}]</b> ${ESC(r.texto)}</span></div>`).join('');
    $$('[data-r]', m).forEach(b => b.onclick = () => janelaReferencia(itens[+b.dataset.r].consulta));
    const todas = $('#bi-todas', m); if (!itens.length) todas.hidden = true;
    let rodando = false, parar = false;
    todas.onclick = async () => {
      if (rodando) { parar = true; return; }
      rodando = true; parar = false; todas.textContent = '■ Parar'; let livres = 0, achadas = 0, feitas = 0;
      for (const [k, r] of itens.entries()) {
        if (parar || !m.isConnected) break;
        const linha = $(`[data-r="${k}"]`, m).parentElement, alvo = linha.querySelector('.bi-sug') || linha.querySelector('span').appendChild(Object.assign(document.createElement('div'), {className: 'bi-sug muted'}));
        $('#bi-st', m).textContent = `Pesquisando ${k + 1} de ${itens.length}…`; feitas++;
        if (r.na_biblioteca) { alvo.textContent = '📄 Já está na sua biblioteca.'; continue; }
        try {
          const res = await api('POST', '/refs/buscar', {q: r.consulta}), x = res.itens.find(v => v.exato);
          if (!x) { alvo.innerHTML = 'Não achei com segurança. <button class="btn sm">Google</button>'; alvo.querySelector('button').onclick = () => pesquisaGoogle(r.consulta); continue; }
          achadas++; if (x.tem_pdf) livres++;
          const link = x.doi ? `https://doi.org/${x.doi}` : x.url;
          alvo.innerHTML = `${ESC([x.revista, x.ano, 'via ' + x.fonte].filter(Boolean).join(' · '))} ${x.tem_pdf ? '<button class="btn sm primary">⤓ Cópia livre</button>' : 'Sem cópia livre.'} ${link ? `<a href="${ESC(link)}" target="_blank" rel="noopener noreferrer">↗ Abrir</a>` : ''}`;
          const bx = alvo.querySelector('button'); if (bx) bx.onclick = () => janelaReferencia(r.consulta);
        } catch (e) { alvo.textContent = 'Não deu para pesquisar: ' + e.message; break; }
      }
      rodando = false; if (!m.isConnected) return;
      todas.textContent = '🌐 Pesquisar todas';
      $('#bi-st', m).textContent = `${parar ? 'Parado. ' : ''}${feitas} pesquisada(s): ${achadas} encontrada(s), ${livres} com cópia livre. Nada é baixado sem você pedir.`;
    };
  } catch (e) { $('#bi-st', m).textContent = 'Erro: ' + e.message; }
}
rota(/^\/$/, async () => {
  const [ps, cfg, ens] = await Promise.all([api('GET', '/papers'), api('GET', '/config'), api('GET', '/enunciados/resumo')]);          // ens: contagens {paper_id, tipo, status, n}
  const novos = ps.filter(p => p.estado === 'novo').length;
  let busca = '';
  let fp = escopo;          // ?pasta=Nome abre já nessa pasta (o WTeX usa para a sessão de exemplos)
  const pastaDe = p => { const c = (p.fonte || p.caminho || '').replace(/\\/g, '/'), b = (cfg.pasta || '').replace(/\\/g, '/').replace(/\/$/, ''); const d = c.slice(0, c.lastIndexOf('/')); return b && d.toLowerCase().startsWith(b.toLowerCase()) ? d.slice(b.length).replace(/^\//, '') : d.split('/').pop(); };
  view(`<div id="stats"></div>
    <div class="card" id="cardscan"><div class="row"><input class="field" id="pasta" style="flex:1;min-width:260px" placeholder="Pasta com os PDFs (subpastas incluídas), ex.: C:\\Users\\...\\Artigos" value="${ESC(cfg.pasta || '')}"><button class="btn primary" id="scan">Escanear pasta</button>
      <button class="btn" id="todos" ${novos ? '' : 'disabled'}>Analisar todos os novos (${novos})</button><button class="btn" id="org" title="Renomear os PDFs pelo título e organizar em pastas (com prévia e desfazer)">🗂 Organizar…</button><button class="btn" id="cruz" title="Cria um diagrama com os artigos listados aqui: quem cita quem, e as obras de fora citadas por dois ou mais deles">🕸 Diagrama das referências</button><button class="btn" id="tex-add" title="Ler um artigo do código LaTeX: o .tex (com .sty, .bib, figuras…) ou um .zip do projeto. O programa compila o PDF e tira os enunciados do código.">📄 Adicionar LaTeX…</button><button class="btn" id="ref-busca" title="Procurar um artigo pelo título, DOI ou número do arXiv e baixar o PDF quando houver cópia livre">🔎 Baixar referência…</button><button class="btn" id="ss-salva" title="Salvar as análises, relações e diagramas dos artigos mostrados como um arquivo .wsessao">💾 Salvar sessão</button><button class="btn" id="ss-abre" title="Abrir um arquivo .wsessao numa pasta com os mesmos PDFs">📂 Abrir sessão…</button></div>
      <p class="muted small" style="margin:6px 0 0">A análise lê a camada de texto do PDF (cerca de 0,5 s por página) e acha definições, teoremas, lemas etc.</p></div>
    <div class="card" style="padding:0"><div class="row sb" style="padding:10px 14px"><h3>Artigos</h3><div class="row"><select class="field" id="fpasta" title="Mostrar só os artigos de uma pasta"></select><input class="field" id="busca" placeholder="filtrar por nome ou título…" style="min-width:220px"></div></div><div id="tab"></div></div>`);
  const noEscopo = p => fp === '__todas' || pastaDe(p) === fp;
  const desenhaStats = () => {          // só o que é da pasta escolhida
    const P = ps.filter(noEscopo), ids = new Set(P.map(p => p.id)), E = ens.filter(e => ids.has(e.paper_id));
    const soma = l => l.reduce((t, e) => t + e.n, 0), por = {}; E.forEach(e => { por[e.tipo] = (por[e.tipo] || 0) + e.n; });
    const verif = soma(E.filter(e => e.status === 'verificado')), novosP = P.filter(p => p.estado === 'novo').length;
    $('#stats').innerHTML = `<div class="stats mini">${fp !== '__todas' ? `<div class="stat"><b>📁</b><span>${ESC(fp || '(pasta principal)')}</span></div>` : ''}<div class="stat"><b>${P.length}</b><span>artigos</span></div><div class="stat"><b>${P.length - novosP}</b><span>analisados</span></div><div class="stat"><b>${soma(E)}</b><span>enunciados</span></div><div class="stat"><b>${verif}</b><span>verificados</span></div>
      <div class="stat tipos"><span>por tipo</span><div class="row" style="margin:0;gap:4px">${Object.entries(por).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t, n]) => `<span class="chip ${corDe(t)}">${rotDe(t)} ${n}</span>`).join('') || '<span class="muted small">—</span>'}</div></div></div>`;
    for (const s of ['#pasta', '#scan', '#todos', '#org']) { const n = $(s); if (n) n.style.display = fp === '__todas' ? '' : 'none'; }          // dentro de uma pasta/sessão não há escanear nem analisar tudo; salvar e abrir sessão continuam
  };
  const tab = () => {
    const b0 = busca.toLowerCase();
    const f = ps.filter(p => (p.nome + ' ' + (p.titulo || '')).toLowerCase().includes(b0) && (fp === '__todas' || pastaDe(p) === fp));
    $('#tab').innerHTML = f.length ? `<table><thead><tr><th>Artigo</th><th>Págs.</th><th>Estado</th><th>Enunciados</th><th></th></tr></thead><tbody>${f.map(p => `<tr><td><a href="#/paper/${p.id}">${ESC(p.nome)}</a>${pastaDe(p) ? `<span class="tag" style="margin-left:6px" title="pasta">📁 ${ESC(pastaDe(p))}</span>` : ''}<div class="muted tiny">${ESC([p.autor, p.ano].filter(Boolean).join(', '))}</div></td><td>${p.paginas}</td>
      <td>${p.estado === 'analisado' ? '<span class="tag ok">analisado</span>' : '<span class="tag">novo</span>'}</td><td>${p.n_enunciados}</td>
      <td><button class="btn sm" data-an="${p.id}">${p.estado === 'analisado' ? 'Reanalisar' : 'Analisar'}</button></td></tr>`).join('')}</tbody></table>` : '<p class="muted" style="padding:14px">Nenhum artigo. Escaneie uma pasta acima.</p>';
    $$('[data-an]').forEach(b => b.onclick = async () => { await api('POST', `/papers/${b.dataset.an}/analisar`); toast('Análise na fila.'); observa(render); });
  };
  const montaPastas = () => {
    const cont = {}; ps.forEach(p => { const k = pastaDe(p); cont[k] = (cont[k] || 0) + 1; });
    const ks = Object.keys(cont).sort();
    if (fp !== '__todas' && !ks.includes(fp)) { fp = '__todas'; setEscopo(fp); }
    $('#fpasta').innerHTML = `<option value="__todas">📁 Todas as pastas (${ps.length})</option>` + ks.map(k => `<option value="${ESC(k)}">${ESC(k || '(pasta principal)')} (${cont[k]})</option>`).join('');
    $('#fpasta').value = fp; $('#fpasta').style.display = ks.length > 1 ? '' : 'none';
    $('#fpasta').onchange = e => { fp = e.target.value; setEscopo(fp); desenhaStats(); tab(); };
  };
  montaPastas();
  desenhaStats();
  $('#org').onclick = () => abreOrganiza(() => render());
  $('#ss-salva').onclick = () => salvaSessao({ids: ps.filter(noEscopo).map(p => p.id), nome: (fp && fp !== '__todas' ? fp : 'biblioteca').replace(/[^\w-]+/g, '-'), rotulo: 'a sessão'});
  $('#tex-add').onclick = () => adicionaTex();
  $('#cruz').onclick = async () => {
    const b = $('#cruz'); b.disabled = true; toast('Lendo as bibliografias…');
    try {
      const x = await api('POST', '/refs/diagrama', {ids: ps.filter(noEscopo).map(p => p.id)});
      toast(`${x.entre} citação(ões) entre os artigos, ${x.comuns} obra(s) citada(s) em comum` + (x.sem_lista.length ? `; sem bibliografia legível: ${x.sem_lista.length}` : ''));
      location.hash = '#/diagramas/' + x.id;
    } catch (e) { toast('Erro: ' + e.message); b.disabled = false; }
  };
  $('#ref-busca').onclick = () => janelaReferencia('', () => render());
  $('#ss-abre').onclick = () => abreSessao(fp === '__todas' ? (cfg.pasta || '') : ((cfg.pasta || '').replace(/[\\/]$/, '') + '\\' + fp), () => render());
  tab();
  $('#busca').oninput = e => { busca = e.target.value; tab(); };
  $('#scan').onclick = async () => { try { toast('Escaneando…'); const r = await api('POST', '/scan', {pasta: $('#pasta').value.trim()}); toast(r.novos + ' PDF(s) novo(s).'); render(); } catch (e) { toast('Erro: ' + e.message); } };
  $('#todos').onclick = async () => { const r = await api('POST', '/analisar-todos'); toast(r.enfileirados + ' artigo(s) na fila.'); observa(render); };
}, 'lib');

/* ---------------------------------------------------------- artigo: PDF + enunciados + relações */
rota(/^\/paper\/(\d+)$/, async (id, params) => {
  const [papers, ensP, rels0] = await Promise.all([api('GET', '/papers'), api('GET', '/enunciados?paper=' + id), api('GET', '/relacoes?paper=' + id)]);
  const paper = papers.find(p => p.id === +id);
  let ens = ensP, rels = rels0;
  let pag = +(params.p || 1), selId = params.e ? +params.e : (ens[0] ? ens[0].id : null), modo = 'sel', tipoNovo = 'teo';
  const sel = () => ens.find(e => e.id === selId);
  if (sel() && !params.p) pag = sel().pagina;
  const lado = ls.get('lado', window.innerWidth > 1300);
  view(`<div class="pw"><aside class="side ${lado ? '' : 'fechada'}" id="side"><div class="ti">Artigos</div>${papers.map(p => `<a href="#/paper/${p.id}" class="${p.id === +id ? 'on' : ''}" title="${ESC(p.nome)}"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${ESC(p.nome)}</span><small>${p.n_enunciados || ''}</small></a>`).join('')}</aside><div class="sep-v" id="sep-side" title="Arraste para mudar a largura (duplo clique: tamanho padrão)"></div>
    <div class="pmain"><div class="row sb" style="margin-bottom:10px"><div class="row"><button class="btn sm" id="lado" title="Mostrar/ocultar a lista de artigos">☰</button><a href="#/">Textos</a><span class="muted">/</span><h2>${ESC(paper.nome)}</h2><span class="grupo-vis"><button class="btn sm" id="t-pdf" title="Mostrar/ocultar a página do PDF">🗎 PDF</button><button class="btn sm" id="t-dir" title="Mostrar/ocultar o painel da direita (enunciados e diagrama)">☷ Painel</button></span><span class="muted small">${paper.paginas} págs. · <span id="cnt">${ens.length}</span> enunciados</span></div>
    <div class="row"><button class="btn sm" id="ocr-lote" title="Lê por OCR os trechos ilegíveis ([?]) de todos os enunciados deste artigo que ainda não foram revisados">∑ OCR dos [?] (<span id="n-pend">0</span>)</button><button class="btn sm" id="dg-abre" title="Mostrar o diagrama deste artigo na aba da direita, ao lado do PDF">🕸 Diagrama</button><button class="btn sm" id="rel-auto" title="Procura citações como “Lemma 2.3” dentro dos enunciados">🔗 Detectar relações</button><button class="btn sm" id="ref-art" title="A lista de referências deste artigo: procurar e baixar cada uma">📚 Referências</button><button class="btn sm" id="reanalisa">${paper.estado === 'analisado' ? 'Reanalisar' : 'Analisar'}</button></div></div>
    <details class="card flat" style="padding:6px 12px"><summary>Dados do artigo (usados na bibliografia do TeX)</summary><div class="grade2" style="grid-template-columns:2fr 1fr 80px 1fr">
      <label class="f">Autor(es)<input class="field" data-meta="autor" value="${ESC(paper.autor)}"></label><label class="f">Revista / fonte<input class="field" data-meta="revista" value="${ESC(paper.revista)}"></label>
      <label class="f">Ano<input class="field" data-meta="ano" value="${ESC(paper.ano)}"></label><label class="f">Chave BibTeX<input class="field" data-meta="chave" placeholder="automática" value="${ESC(paper.chave)}"></label>
      <label class="f" style="grid-column:1 / -1">Título<input class="field" data-meta="titulo" placeholder="${ESC(paper.nome)}" value="${ESC(paper.titulo)}"></label></div></details>
    <div class="paper" id="paper"><div class="viewer card"><div class="row sb" style="margin-bottom:8px"><div class="row"><button class="btn sm" id="ant">‹</button><input class="field" id="npag" type="number" min="1" max="${paper.paginas}" style="width:70px"><span class="muted small">/ ${paper.paginas}</span><button class="btn sm" id="prox">›</button></div>
      <div class="row"><button class="btn sm on" data-modo="sel">Selecionar</button><button class="btn sm" data-modo="marcar">＋ Marcar enunciado</button><button class="btn sm" data-modo="regiao" title="Desenhe mais um bloco para o enunciado selecionado (ex.: continua na outra coluna ou página)">＋ Bloco no selecionado</button><button class="btn sm" data-modo="formula">∑ Ler fórmula</button></div></div>
      <div class="row small" id="barra-modo" style="margin-bottom:6px" hidden>Tipo: <select class="field" id="tipoNovo">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select><span class="muted">arraste um retângulo sobre a página</span></div>
      <div class="rolagem" id="rolagem"></div></div>
    <div class="sep-v" id="sep-pv" title="Arraste para mudar a largura (duplo clique: metade e metade)"></div>
    <div class="pdir"><div class="abas-dir"><button class="on" id="ab-enun">☷ Enunciados</button><button id="ab-dg" title="O diagrama deste artigo, ao lado do PDF">🕸 Diagrama</button></div><div id="aba-enun"><div class="lista" id="lista"></div><div class="sep-h" id="sep-lista" title="Arraste para mudar a altura da lista (duplo clique: tamanho padrão)"></div><div id="editor"></div></div><div class="dg-aba" id="dg-lat" hidden><div class="row sb dl-cab"><div class="row"><select class="field" id="dl-sel"></select><button class="btn sm" id="dl-add" title="Põe no diagrama o enunciado que está selecionado no PDF">＋ Enunciado selecionado</button></div></div><div class="dl-raiz" id="dl-raiz"></div></div></div></div></div></div><div class="fbox card" id="fbox" hidden></div>`);
  /* diagrama na lateral direita */
  let dgApi = null;
  const dgLat = $('#dg-lat');
  const larguraDg = ls.get('dgLatW', 560); document.documentElement.style.setProperty('--dgw', larguraDg + 'px');
  async function mostraDg(did) {
    ls.set('dgLat_' + id, did); dgApi = null;
    await montaDiagrama($('#dl-raiz'), did, {compacto: true, expoe: a => { dgApi = a; }, aoAbrirEnun: e => { selId = e.id; if (e.pagina !== pag) pag = e.pagina; atualiza(); carregaPag(); }});
  }
  async function abreDg(abrir) {
    dgLat.hidden = !abrir; $('#aba-enun').hidden = abrir; $('#ab-enun').classList.toggle('on', !abrir); $('#ab-dg').classList.toggle('on', abrir); ls.set('dgLat', abrir);
    if (abrir && ls.get('pw_semdir', false)) { ls.set('pw_semdir', false); $('#paper').classList.remove('sem-dir'); $('#t-dir').classList.add('on'); }
    if (!abrir) { window.onkeydown = null; return; }
    const lista = await api('GET', '/diagramas');
    const meu = ls.get('dgLat_' + id, null), igual = lista.find(d => d.nome === paper.nome);
    $('#dl-sel').innerHTML = lista.map(d => `<option value="${d.id}">${ESC(d.nome)}</option>`).join('') + '<option value="novo">＋ Novo, com os enunciados deste artigo</option><option value="vazio">＋ Novo, vazio</option>';
    let alvo = lista.find(d => d.id === meu) ? meu : (igual ? igual.id : null);
    if (!alvo) { if (!ens.length) { alvo = (await api('POST', '/diagramas', {nome: paper.nome, dados: dadosVazios()})).id; } else { alvo = await diagramaDoArtigo(+id, paper.nome); } const l2 = await api('GET', '/diagramas'); $('#dl-sel').innerHTML = l2.map(d => `<option value="${d.id}">${ESC(d.nome)}</option>`).join('') + '<option value="novo">＋ Novo, com os enunciados deste artigo</option><option value="vazio">＋ Novo, vazio</option>'; }
    $('#dl-sel').value = alvo; await mostraDg(alvo);
  }
  $('#ref-art').onclick = () => janelaBibliografia(+id);
  $('#dg-abre').onclick = () => abreDg(dgLat.hidden);
  $('#ab-enun').onclick = () => abreDg(false); $('#ab-dg').onclick = () => { if (dgLat.hidden) abreDg(true); };
  $('#dl-sel').onchange = async ev => {
    let v = ev.target.value;
    if (v === 'novo') { v = await diagramaDoArtigo(+id, paper.nome + ' (2)'); }
    else if (v === 'vazio') { const nome = prompt('Nome do diagrama:', 'Novo diagrama'); if (!nome) { ev.target.value = ls.get('dgLat_' + id, ''); return; } v = (await api('POST', '/diagramas', {nome, dados: dadosVazios()})).id; }
    if (isNaN(+ev.target.value)) { const l2 = await api('GET', '/diagramas'); ev.target.innerHTML = l2.map(d => `<option value="${d.id}">${ESC(d.nome)}</option>`).join('') + '<option value="novo">＋ Novo, com os enunciados deste artigo</option><option value="vazio">＋ Novo, vazio</option>'; }
    ev.target.value = v; await mostraDg(+v);
  };
  $('#dl-add').onclick = () => { const e = sel(); if (!e) { toast('Selecione um enunciado no PDF ou na lista.'); return; } if (dgApi) dgApi.adicionaEnun(e.id); };
  if (ls.get('dgLat', false)) abreDg(true);
  $('#lado').onclick = () => { const s = $('#side'); s.classList.toggle('fechada'); ls.set('lado', !s.classList.contains('fechada')); };
  /* tamanho dos blocos da página do artigo: lista de artigos | PDF | enunciados (e a altura da lista); tudo lembrado */
  (() => {
    const raiz = document.documentElement.style, pap = $('#paper'), pw = $('.pw');
    const aplica = () => {
      const w = ls.get('pw_side', 0), v = ls.get('pw_pdf', 0), h = ls.get('pw_lista', 0);
      w ? raiz.setProperty('--side-w', w + 'px') : raiz.removeProperty('--side-w');
      v ? pap.style.setProperty('--pv', v + 'px') : pap.style.removeProperty('--pv');
      h ? raiz.setProperty('--lista-h', h + 'px') : raiz.removeProperty('--lista-h');
      pap.classList.toggle('sem-pdf', !!ls.get('pw_sempdf', false)); pap.classList.toggle('sem-dir', !!ls.get('pw_semdir', false));
      $('#t-pdf').classList.toggle('on', !ls.get('pw_sempdf', false)); $('#t-dir').classList.toggle('on', !ls.get('pw_semdir', false));
    };
    aplica();
    const arrasta = (el, eixo, valor, grava, limites, padrao) => {
      el.onpointerdown = ev => {
        ev.preventDefault(); const x0 = eixo === 'x' ? ev.clientX : ev.clientY, v0 = valor(); el.setPointerCapture(ev.pointerId); el.classList.add('arr');
        el.onpointermove = e => { const [lo, hi] = limites(), d = (eixo === 'x' ? e.clientX : e.clientY) - x0; grava(Math.round(Math.max(lo, Math.min(hi, v0 + d)))); };
        el.onpointerup = () => { el.onpointermove = el.onpointerup = null; el.classList.remove('arr'); };
      };
      el.ondblclick = () => { padrao(); };
    };
    arrasta($('#sep-side'), 'x', () => $('#side').offsetWidth, v => { ls.set('pw_side', v); aplica(); }, () => [170, Math.min(520, pw.offsetWidth - 420)], () => { ls.set('pw_side', 0); aplica(); });
    arrasta($('#sep-pv'), 'x', () => $('.viewer', pap).offsetWidth, v => { ls.set('pw_pdf', v); aplica(); }, () => [260, pap.offsetWidth - 12 - 300], () => { ls.set('pw_pdf', 0); aplica(); });
    arrasta($('#sep-lista'), 'y', () => $('#lista').offsetHeight, v => { ls.set('pw_lista', v); aplica(); }, () => [70, Math.max(120, window.innerHeight - 220)], () => { ls.set('pw_lista', 0); aplica(); });
    $('#t-pdf').onclick = () => { const novo = !ls.get('pw_sempdf', false); ls.set('pw_sempdf', novo); if (novo) ls.set('pw_semdir', false); aplica(); };
    $('#t-dir').onclick = () => { const novo = !ls.get('pw_semdir', false); ls.set('pw_semdir', novo); if (novo) ls.set('pw_sempdf', false); aplica(); };
  })();
  $$('[data-meta]').forEach(i => i.onchange = async () => { await api('PUT', `/papers/${id}/meta`, {[i.dataset.meta]: i.value}); toast('Dados do artigo salvos.'); });

  const rolagem = $('#rolagem');
  const LARG = paper.larg || 612, ALT = paper.alt || 792;      // página em pontos (as caixas são guardadas em pontos)
  rolagem.innerHTML = Array.from({length: paper.paginas}, (_, i) => `<div class="pagina" data-p="${i + 1}" style="aspect-ratio:${LARG} / ${ALT}"><img alt="página ${i + 1}" decoding="async"><div class="ov" data-p="${i + 1}"></div><div class="cits"></div></div>`).join('');
  const paginasEl = $$('.pagina', rolagem);
  const ovDe = p => paginasEl[p - 1].querySelector('.ov');

  function desenhaCaixas() {
    $$('.ov', rolagem).forEach(o => { o.innerHTML = ''; });
    ens.forEach(e => e.regioes.forEach((r, ri) => {
      if (!r.pagina || r.pagina > paper.paginas) return;
      const [x0, t, x1, b] = r.box, d = document.createElement('div');
      d.className = `caixa t-${corDe(e.tipo)}${e.id === selId ? ' sel' : ''}`;
      d.style.cssText = `left:${x0 / LARG * 100}%;top:${t / ALT * 100}%;width:${(x1 - x0) / LARG * 100}%;height:${(b - t) / ALT * 100}%`;
      d.dataset.e = e.id; d.dataset.r = ri;
      d.innerHTML = `<span class="rot">${ESC(nomeEnun(e)).replace(/ (\(.*)$/, '<span class="nm"> $1</span>')}${e.id === selId && e.regioes.length > 1 ? ` <b class="rx" title="Remover só este bloco">✕</b>` : ''}</span>` + (e.id === selId ? ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'].map(h => `<i class="al" data-h="${h}"></i>`).join('') : '');
      d.onclick = ev => { if (modo !== 'sel') return; ev.stopPropagation(); if (arrastou) { arrastou = false; return; } if (ev.target.closest('.rx')) { removeBloco(e, ri); return; } if (selId !== e.id) { selId = e.id; atualiza(); } };
      ovDe(r.pagina).appendChild(d);
    }));
  }
  // rolagem contínua para baixo: cada página só baixa a imagem quando está perto da tela (IntersectionObserver); a página atual acompanha a rolagem
  const carrega1 = el => { const im = $('img', el); if (!im.getAttribute('src')) { im.src = `/api/papers/${id}/pagina/${el.dataset.p}.png`; marcaCitacoes(el); } };
  /* as citações [n] e os itens da bibliografia ficam clicáveis na própria página */
  async function marcaCitacoes(el) {
    let x; try { x = await api('GET', `/papers/${id}/citacoes/${el.dataset.p}`); } catch (e) { return; }
    const camada = $('.cits', el);
    x.marcas.forEach(c => {
      const [x0, t, x1, b] = c.box, r = x.itens[c.n]; if (!r) return;
      const a = document.createElement('button'); a.className = 'cit'; a.type = 'button';
      a.style.cssText = `left:${(x0 - 1) / LARG * 100}%;top:${(t - 1) / ALT * 100}%;width:${(x1 - x0 + 2) / LARG * 100}%;height:${(b - t + 2) / ALT * 100}%`;
      a.title = `[${r.n}] ${r.texto}`; a.setAttribute('aria-label', 'Referência ' + r.n);
      a.onclick = ev => { ev.stopPropagation(); cartaoReferencia(r, ev); };
      camada.appendChild(a);
    });
  }
  const obs = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { carrega1(x.target); obs.unobserve(x.target); } }), {root: rolagem, rootMargin: '900px 0px'});
  paginasEl.forEach(p => obs.observe(p));
  let rolando = false, trava = 0;
  function paginaVisivel() {
    const ref = rolagem.scrollTop + rolagem.clientHeight * 0.3;
    let a = 1;
    for (const p of paginasEl) { if (p.offsetTop <= ref) a = +p.dataset.p; else break; }
    return a;
  }
  rolagem.addEventListener('scroll', () => {
    if (rolando) return; rolando = true;
    requestAnimationFrame(() => { rolando = false; if (Date.now() < trava) return; const a = paginaVisivel(); if (a !== pag) { pag = a; $('#npag').value = pag; } });
  }, {passive: true});
  function carregaPag() {          // vai até a página `pag` (rolagem suave curta; as vizinhas já vão sendo carregadas)
    $('#npag').value = pag; const el = paginasEl[pag - 1]; if (!el) return;
    carrega1(el); trava = Date.now() + 600;
    rolagem.scrollTo({top: el.offsetTop - 6, behavior: 'auto'});
  }

  /* editar os blocos (caixas) do enunciado selecionado: arrastar para mover, alças para redimensionar */
  let arrastou = false, edit = null;
  const salvaRegioes = async (e, msg) => { Object.assign(e, await api('PUT', '/enunciados/' + e.id, {regioes: e.regioes})); toast(msg || 'Bloco ajustado. Use “↻ Reler o texto das caixas” se quiser atualizar o texto.'); atualiza(); };
  function removeBloco(e, ri) { if (e.regioes.length < 2) return; e.regioes.splice(ri, 1); salvaRegioes(e, 'Bloco removido.'); }
  rolagem.addEventListener('pointerdown', ev => {
    if (modo !== 'sel' || ev.button !== 0 || ev.target.closest('.rx')) return;
    const al = ev.target.closest('.al'), cx = ev.target.closest('.caixa.sel');
    if (!cx) return;
    const e = ens.find(x => x.id === +cx.dataset.e); if (!e) return;
    const ri = +cx.dataset.r, ov = cx.closest('.ov'), rect = ov.getBoundingClientRect();
    edit = {e, ri, h: al ? al.dataset.h : 'mover', cx, rect, x0: ev.clientX, y0: ev.clientY, b0: e.regioes[ri].box.slice(), box: null, moveu: false};
    ev.preventDefault(); ev.stopPropagation();
  }, true);
  document.addEventListener('pointermove', ev => {
    if (!edit) return;
    const k = LARG / edit.rect.width, dx = (ev.clientX - edit.x0) * k, dy = (ev.clientY - edit.y0) * k;
    if (!edit.moveu && Math.hypot(ev.clientX - edit.x0, ev.clientY - edit.y0) < 3) return;
    edit.moveu = true;
    let [x0, t0, x1, b1] = edit.b0; const MIN = 10, h = edit.h;
    if (h === 'mover') { const w = x1 - x0, hh = b1 - t0; x0 = Math.max(0, Math.min(LARG - w, x0 + dx)); t0 = Math.max(0, Math.min(ALT - hh, t0 + dy)); x1 = x0 + w; b1 = t0 + hh; }
    else {
      if (h.includes('w')) x0 = Math.max(0, Math.min(x1 - MIN, x0 + dx));
      if (h.includes('e')) x1 = Math.min(LARG, Math.max(x0 + MIN, x1 + dx));
      if (h.includes('n')) t0 = Math.max(0, Math.min(b1 - MIN, t0 + dy));
      if (h.includes('s')) b1 = Math.min(ALT, Math.max(t0 + MIN, b1 + dy));
    }
    edit.box = [x0, t0, x1, b1].map(v => Math.round(v * 10) / 10);
    Object.assign(edit.cx.style, {left: x0 / LARG * 100 + '%', top: t0 / ALT * 100 + '%', width: (x1 - x0) / LARG * 100 + '%', height: (b1 - t0) / ALT * 100 + '%'});
  });
  document.addEventListener('pointerup', async () => {
    if (!edit) return; const d = edit; edit = null;
    if (!d.moveu || !d.box) return;
    arrastou = true; setTimeout(() => { arrastou = false; }, 250);
    d.e.regioes[d.ri].box = d.box;
    try { await salvaRegioes(d.e); } catch (err) { toast('Erro: ' + err.message); }
  });

  let ini = null, nova = null, ovAtivo = null;
  rolagem.addEventListener('mousedown', ev => {
    const ov = ev.target.closest('.ov'); if (!ov || modo === 'sel' || ev.button !== 0) return;
    ovAtivo = ov; const r = ov.getBoundingClientRect(); ini = [ev.clientX - r.left, ev.clientY - r.top];
    nova = document.createElement('div'); nova.className = 'nova'; ov.appendChild(nova); ev.preventDefault();
  });
  window.onmousemove = ev => { if (!ini) return; const r = ovAtivo.getBoundingClientRect(); const x = Math.max(0, Math.min(r.width, ev.clientX - r.left)), y = Math.max(0, Math.min(r.height, ev.clientY - r.top)); Object.assign(nova.style, {left: Math.min(ini[0], x) + 'px', top: Math.min(ini[1], y) + 'px', width: Math.abs(x - ini[0]) + 'px', height: Math.abs(y - ini[1]) + 'px'}); };
  window.onmouseup = async ev => {
    if (!ini) return; const ov = ovAtivo, r = ov.getBoundingClientRect(), pg = +ov.dataset.p;
    const x = Math.max(0, Math.min(r.width, ev.clientX - r.left)), y = Math.max(0, Math.min(r.height, ev.clientY - r.top));
    const k = LARG / r.width;
    const box = [Math.min(ini[0], x) * k, Math.min(ini[1], y) * k, Math.max(ini[0], x) * k, Math.max(ini[1], y) * k];
    ini = null; nova.remove(); pag = pg; $('#npag').value = pg;
    if (box[2] - box[0] < 12 || box[3] - box[1] < 8) return;
    try {
      if (modo === 'marcar') { const e = await api('POST', '/enunciados', {paper_id: +id, pagina: pg, box, tipo: tipoNovo}); ens.push(e); selId = e.id; toast('Enunciado marcado.'); atualiza(); }
      else if (modo === 'regiao') { const e = sel(); if (!e) { toast('Selecione um enunciado antes.'); return; } e.regioes.push({pagina: pg, box: box.map(v => Math.round(v * 10) / 10)}); modo = 'sel'; $$('[data-modo]').forEach(x => x.classList.toggle('on', x.dataset.modo === 'sel')); rolagem.classList.remove('desenha'); await salvaRegioes(e, 'Bloco acrescentado ao enunciado.'); }
      else if (modo === 'formula') { toast('Lendo a fórmula…'); const r2 = await api('POST', '/ocr-regiao', {paper_id: +id, pagina: pg, box}); mostraFormula(r2.latex); }
    } catch (e) { toast('Erro: ' + e.message); }
  };
  function mostraFormula(latex) {
    const f = $('#fbox'); f.hidden = false;
    f.innerHTML = `<div class="row sb"><b>Fórmula lida</b><button class="btn sm" id="fx">✕</button></div><div class="preview t-out" id="fp" style="margin:8px 0"></div><textarea class="field" id="ft" rows="3"></textarea>
      <div class="row" style="margin-top:6px"><button class="btn sm" id="fc">Copiar</button><button class="btn sm primary" id="fi" ${sel() ? '' : 'disabled'}>Inserir no enunciado selecionado</button></div>`;
    $('#ft').value = latex; const pv = () => preview($('#fp'), '\\[ ' + $('#ft').value + ' \\]', 'out'); pv(); $('#ft').oninput = pv;
    $('#fx').onclick = () => f.hidden = true;
    $('#fc').onclick = () => { navigator.clipboard.writeText($('#ft').value); toast('Copiado.'); };
    $('#fi').onclick = async () => { const e = sel(); const t = (e.texto ? e.texto + '\n' : '') + '\\[ ' + $('#ft').value + ' \\]'; Object.assign(e, await api('PUT', '/enunciados/' + e.id, {texto: t})); toast('Inserido.'); f.hidden = true; atualiza(); };
  }

  function atualiza() {
    $('#cnt').textContent = ens.length;
    const pend = ens.filter(e => e.status === 'auto' && e.texto.includes('[?]')).length; $('#n-pend').textContent = pend; $('#ocr-lote').disabled = !pend;
    const lista = $('#lista');
    lista.innerHTML = ens.length ? ens.map(e => `<div class="item ${e.id === selId ? 'sel' : ''}" data-id="${e.id}">${chip(e.tipo)}<b>${ESC(e.numero)}</b><span class="tt">${ESC(e.titulo || e.texto.slice(0, 90))}</span><span class="muted tiny">p.${e.pagina}</span>${e.texto.includes('[?]') ? '<span class="tag warn" title="tem símbolos ilegíveis: use o OCR">[?]</span>' : ''}<span class="tag ${(STATUS[e.status] || ['', ''])[1]}">${(STATUS[e.status] || [e.status])[0]}</span></div>`).join('')
      : '<div class="muted" style="padding:12px">Nenhum enunciado. Clique em Analisar, ou use “＋ Marcar enunciado” para desenhar à mão.</div>';
    $$('.item', lista).forEach(it => it.onclick = () => { selId = +it.dataset.id; const e = sel(); if (e) { if (e.pagina !== pag) { pag = e.pagina; carregaPag(); } } atualiza(); });
    desenhaCaixas(); editor();
  }
  function relacoesHtml(e) {
    const nome = i => { const x = ens.find(y => y.id === i); return x ? nomeEnun(x) : '#' + i; };
    const usa = rels.filter(r => r.origem === e.id), usadoPor = rels.filter(r => r.destino === e.id);
    const link = (r, outro) => `<span class="chip out" style="cursor:pointer" data-ir="${outro}" title="${ESC(r.porque || '')}">${ESC(r.tipo)} → ${ESC(nome(outro))}</span><button class="btn sm ghost" data-delrel="${r.id}" title="Remover relação">✕</button>`;
    return `<div class="card flat" style="margin-top:10px"><h4>Relações</h4>
      <div class="rel">${usa.length ? usa.map(r => link(r, r.destino)).join(' ') : '<span class="muted small">Este enunciado não aponta para outros.</span>'}</div>
      ${usadoPor.length ? `<div class="rel"><span class="muted small">Usado por:</span> ${usadoPor.map(r => `<span class="chip out" style="cursor:pointer" data-ir="${r.origem}">${ESC(nome(r.origem))}</span>`).join(' ')}</div>` : ''}
      <div class="row" style="margin-top:6px"><select class="field" id="r-tipo">${RELACOES.map(t => `<option>${t}</option>`).join('')}</select><select class="field" id="r-dest" style="flex:1;min-width:140px">${ens.filter(x => x.id !== e.id).map(x => `<option value="${x.id}">${ESC(nomeEnun(x))}</option>`).join('')}</select><button class="btn sm" id="r-add">＋ Relação</button></div></div>`;
  }
  function editor() {
    const e = sel(), ed = $('#editor');
    if (!e) { ed.innerHTML = ''; return; }
    ed.innerHTML = `<div class="card"><div class="row sb"><div class="row"><select class="field" id="e-tipo">${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}" ${k === e.tipo ? 'selected' : ''}>${v[0]}</option>`).join('')}</select>
      <input class="field" id="e-num" placeholder="nº" value="${ESC(e.numero)}" style="width:70px"><input class="field" id="e-tit" placeholder="título (opcional)" value="${ESC(e.titulo)}" style="flex:1;min-width:130px"></div><span class="tag ${(STATUS[e.status] || ['', ''])[1]}">${(STATUS[e.status] || [e.status])[0]}</span></div>
      <div class="preview t-${corDe(e.tipo)}" id="e-prev" style="margin:10px 0"></div>
      <textarea class="field" id="e-txt" rows="9" spellcheck="false">${ESC(e.texto)}</textarea>
      <div class="row" style="margin-top:8px"><button class="btn sm primary" id="e-ocr">∑ Ler equações (OCR)</button><button class="btn sm" id="e-ok">${e.status === 'verificado' ? '✓ Verificado' : 'Marcar como verificado'}</button><button class="btn sm" id="e-reler" title="Lê de novo o texto que está dentro das caixas do PDF (use depois de mudar o tamanho ou a posição delas)">↻ Reler o texto das caixas</button><span class="acoes-fim"><button class="btn sm" id="e-rev">Reverter ao automático</button><button class="btn sm bad" id="e-del">Excluir</button></span></div>
      <details><summary>Prova (texto do PDF${e.prova ? ', ' + e.prova.length + ' caracteres' : ': não encontrada'}): usada para detectar relações e opcional no TeX</summary><textarea class="field" id="e-prova" rows="6" spellcheck="false">${ESC(e.prova || '')}</textarea></details>
      <details id="e-tr"><summary>Tradução (português / inglês), editável</summary><div class="row" style="margin:6px 0"><select class="field" id="tr-lang"><option value="pt">Português</option><option value="en">English</option></select>
        <select class="field" id="tr-campo"><option value="texto">Texto</option><option value="titulo">Título</option><option value="prova">Prova</option></select><button class="btn sm primary" id="tr-go">Traduzir automaticamente</button><span class="muted small" id="tr-st"></span></div>
        <textarea class="field" id="tr-txt" rows="6" spellcheck="false"></textarea><div class="preview t-${corDe(e.tipo)}" id="tr-prev" style="margin-top:6px"></div></details>
      <details open><summary>Recorte original do PDF (p.${e.regioes.map(r => r.pagina).join(', ')})</summary><img class="recorte" src="/api/enunciados/${e.id}/recorte.png?v=${encodeURIComponent(e.atualizado)}" alt="recorte"></details>${relacoesHtml(e)}</div>`;
    preview($('#e-prev'), e.texto, e.tipo);
    const grava = async campos => { Object.assign(e, await api('PUT', '/enunciados/' + e.id, campos)); };
    $('#e-reler').onclick = async () => { if (e.status !== 'auto' && !confirm('O texto atual deste enunciado será substituído pelo texto lido das caixas. Continuar?')) return; try { Object.assign(e, await api('POST', `/enunciados/${e.id}/reler`)); toast('Texto relido das caixas.'); atualiza(); } catch (err) { toast('Erro: ' + err.message); } };
    $('#e-txt').oninput = ev => { preview($('#e-prev'), ev.target.value, e.tipo); salvaTxt(ev.target.value); };
    const salvaTxt = debounce(async v => { await grava({texto: v}); const it = $(`.item[data-id="${e.id}"] .tag`); if (it) { it.className = 'tag ' + (STATUS[e.status] || ['', ''])[1]; it.textContent = (STATUS[e.status] || [e.status])[0]; } }, 600);
    $('#e-prova').oninput = debounce(ev => grava({prova: ev.target.value}), 600);
    /* tradução */
    let trad = null;
    const mostraTrad = () => {
      const lang = $('#tr-lang').value, campo = $('#tr-campo').value, orig = e[campo] || '';
      const t = trad && trad[lang][campo], ja = trad && trad.idioma === lang;
      $('#tr-txt').value = t ? t.texto : (ja ? orig : ''); $('#tr-txt').readOnly = !!ja && !t;
      $('#tr-st').textContent = ja && !t ? `o original já está em ${lang === 'pt' ? 'português' : 'inglês'}` : !t ? 'ainda sem tradução' : t.editado ? 'editada por você' : t.defasada ? 'defasada (o original mudou)' : 'tradução automática';
      preview($('#tr-prev'), $('#tr-txt').value, e.tipo);
    };
    const carregaTrad = async () => { trad = await api('GET', `/enunciados/${e.id}/traducoes`); mostraTrad(); };
    $('#e-tr').ontoggle = () => { if ($('#e-tr').open && !trad) carregaTrad(); };
    $('#tr-lang').onchange = $('#tr-campo').onchange = mostraTrad;
    $('#tr-txt').oninput = ev => { preview($('#tr-prev'), ev.target.value, e.tipo); salvaTrad(ev.target.value); };
    const salvaTrad = debounce(async v => { await api('PUT', `/enunciados/${e.id}/traducao`, {lang: $('#tr-lang').value, campo: $('#tr-campo').value, texto: v}); await carregaTrad(); }, 700);
    $('#tr-go').onclick = async () => {
      const lang = $('#tr-lang').value, campo = $('#tr-campo').value, ex = trad && trad[lang][campo];
      if (ex && ex.editado && !confirm('Há uma tradução editada por você. Substituir pela tradução automática?')) return;
      await api('POST', `/enunciados/${e.id}/traduzir`, {para: lang, forcar: !!(ex && ex.editado) || !!(ex && ex.defasada)});
      toast('Traduzindo… (alguns segundos)'); observa(async () => { await carregaTrad(); toast('Tradução pronta.'); });
    };
    $('#e-tipo').onchange = async ev => { await grava({tipo: ev.target.value}); atualiza(); };
    $('#e-num').onchange = async ev => { await grava({numero: ev.target.value}); atualiza(); };
    $('#e-tit').onchange = async ev => { await grava({titulo: ev.target.value}); atualiza(); };
    $('#e-ok').onclick = async () => { await grava({status: e.status === 'verificado' ? 'editado' : 'verificado'}); atualiza(); };
    $('#e-rev').onclick = async () => { if (!confirm('Voltar ao texto automático? As suas edições deste enunciado serão perdidas.')) return; Object.assign(e, await api('POST', `/enunciados/${e.id}/reverter`)); atualiza(); };
    $('#e-del').onclick = async () => { if (!confirm('Excluir este enunciado?')) return; await api('DELETE', '/enunciados/' + e.id); ens = ens.filter(x => x.id !== e.id); selId = ens[0] ? ens[0].id : null; atualiza(); };
    $('#e-ocr').onclick = async () => { await api('POST', `/enunciados/${e.id}/ocr`); toast('Lendo equações… (cerca de 2 a 4 s por equação)'); observa(async () => { ens = await api('GET', '/enunciados?paper=' + id); atualiza(); toast('Equações lidas.'); }); };
    $$('[data-ir]', ed).forEach(c => c.onclick = () => { selId = +c.dataset.ir; const x = sel(); if (x && x.pagina !== pag) { pag = x.pagina; carregaPag(); } atualiza(); });
    $$('[data-delrel]', ed).forEach(b => b.onclick = async () => { await api('DELETE', '/relacoes/' + b.dataset.delrel); rels = await api('GET', '/relacoes?paper=' + id); atualiza(); });
    const add = $('#r-add'); if (add) add.onclick = async () => { const d = $('#r-dest').value; if (!d) return; await api('POST', '/relacoes', {origem: e.id, destino: +d, tipo: $('#r-tipo').value}); rels = await api('GET', '/relacoes?paper=' + id); atualiza(); };
  }

  $('#ant').onclick = () => { if (pag > 1) { pag--; carregaPag(); } };
  $('#prox').onclick = () => { if (pag < paper.paginas) { pag++; carregaPag(); } };
  $('#npag').onchange = ev => { pag = Math.max(1, Math.min(paper.paginas, +ev.target.value || 1)); carregaPag(); };
  $$('[data-modo]').forEach(b => b.onclick = () => { modo = b.dataset.modo; $$('[data-modo]').forEach(x => x.classList.toggle('on', x === b)); rolagem.classList.toggle('desenha', modo !== 'sel'); $('#barra-modo').hidden = modo !== 'marcar'; if (modo === 'regiao' && !sel()) { toast('Selecione um enunciado antes.'); modo = 'sel'; $$('[data-modo]').forEach(x => x.classList.toggle('on', x.dataset.modo === 'sel')); rolagem.classList.remove('desenha'); } });
  $('#tipoNovo').onchange = ev => tipoNovo = ev.target.value;
  $('#reanalisa').onclick = async () => { await api('POST', `/papers/${id}/analisar`); toast('Análise na fila.'); observa(render); };
  $('#ocr-lote').onclick = async () => { const r = await api('POST', `/papers/${id}/ocr-pendentes`); toast(r.enfileirados + ' enunciado(s) na fila de OCR (alguns segundos cada).'); observa(async () => { ens = await api('GET', '/enunciados?paper=' + id); atualiza(); toast('OCR em lote concluído.'); }); };
  $('#rel-auto').onclick = async () => { const r = await api('POST', `/papers/${id}/relacoes-auto`); rels = await api('GET', '/relacoes?paper=' + id); toast(r.novas + ' relação(ões) nova(s) encontrada(s).'); atualiza(); };
  atualiza(); carregaPag();
}, 'lib');

/* ---------------------------------------------------------- todos os enunciados */
rota(/^\/enunciados$/, async () => {
  const [ps0, cfg0] = await Promise.all([api('GET', '/papers'), api('GET', '/config')]);
  const ps = escopo === '__todas' ? ps0 : ps0.filter(p => pastaDoArtigo(p, cfg0.pasta) === escopo), idsEsc = new Set(ps.map(p => p.id));
  let filtro = {tipo: '', q: '', paper: ''}, limite = 80;
  view(`<div class="card"><h2>Enunciados${escopo !== '__todas' ? ` <span class="tag" title="Só os artigos desta pasta. Escolha outra em Textos.">📁 ${ESC(escopo)}</span>` : ''}</h2><div class="filtros" style="margin-top:8px"><select class="field" id="f-tipo"><option value="">todos os tipos</option>${Object.entries(TIPOS).map(([k, v]) => `<option value="${k}">${v[0]}</option>`).join('')}</select>
    <select class="field" id="f-paper"><option value="">todos os artigos</option>${ps.filter(p => p.n_enunciados).map(p => `<option value="${p.id}">${ESC(p.nome)} (${p.n_enunciados})</option>`).join('')}</select>
    <input class="field" id="f-q" placeholder="buscar no texto…" style="flex:1;min-width:200px"><span class="muted small" id="f-n"></span></div></div><div id="res"></div>`);
  async function lista() {
    const qs = new URLSearchParams(Object.entries(filtro).filter(([k, v]) => v)).toString();
    const es = (await api('GET', '/enunciados' + (qs ? '?' + qs : ''))).filter(e => idsEsc.has(e.paper_id));
    $('#f-n').textContent = es.length >= 20000 ? 'mais de 20.000 enunciados: filtre ou busque para ver os outros' : es.length + ' enunciado(s)';
    $('#res').innerHTML = es.slice(0, limite).map(e => `<div class="card" data-id="${e.id}"><div class="row sb"><div class="row">${chip(e.tipo)}<b>${ESC(nomeEnun(e))}</b><span class="muted small">${ESC(e.paper_nome)} · p.${e.pagina}</span></div>
      <div class="row"><span class="tag ${(STATUS[e.status] || ['', ''])[1]}">${(STATUS[e.status] || [e.status])[0]}</span><a class="btn sm" href="#/paper/${e.paper_id}?e=${e.id}">Abrir no artigo</a></div></div>
      <div class="preview t-${corDe(e.tipo)}" style="margin-top:8px" data-t="${e.id}"></div><details><summary>Recorte original</summary><img class="recorte" loading="lazy" data-src="/api/enunciados/${e.id}/recorte.png"></details></div>`).join('') + (es.length > limite ? `<div class="row" style="justify-content:center"><button class="btn" id="mais">Mostrar mais (${es.length - limite})</button></div>` : '');
    es.slice(0, limite).forEach(e => { const el = $(`[data-t="${e.id}"]`); if (el) preview(el, e.texto, e.tipo); });
    $$('#res details').forEach(d => d.ontoggle = () => { const im = $('img', d); if (d.open && !im.src) im.src = im.dataset.src; });
    const m = $('#mais'); if (m) m.onclick = () => { limite += 80; lista(); };
  }
  $('#f-tipo').onchange = e => { filtro.tipo = e.target.value; limite = 80; lista(); };
  $('#f-paper').onchange = e => { filtro.paper = e.target.value; limite = 80; lista(); };
  $('#f-q').oninput = debounce(e => { filtro.q = e.target.value; limite = 80; lista(); }, 300);
  lista();
}, 'enun');
