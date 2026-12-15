/* WTeX — janelas Ajuda e Sobre. Os textos da ajuda ficam em web/ajuda/*.md (um por assunto). */
(function (G) {
  'use strict';
  /* assuntos: [arquivo, título, grupo] — a ordem é a da lista lateral */
  const ASSUNTOS = [
    ['inicio', 'Primeiros passos', 'Começo'],
    ['modos', 'Editar o documento', 'Documento (WTeX Editor)'],
    ['tex-pdf', 'TeX, compilação e PDF', 'Documento (WTeX Editor)'],
    ['ferramentas', 'Ferramentas', 'Documento (WTeX Editor)'],
    ['problemas', 'Erros, corretor e aparência', 'Documento (WTeX Editor)'],
    ['biblioteca', 'Biblioteca', 'Outras áreas'],
    ['grafico', 'Gráfico', 'Outras áreas'],
    ['animacao', 'Animação', 'Outras áreas'],
    ['atalhos', 'Atalhos de teclado', 'Consulta'],
    ['internet', 'Opcionais e privacidade', 'Consulta'],
    ['duvidas', 'Quando algo não funciona', 'Consulta']
  ];
  const DO_FORMATO = { documento: 'modos', grafico: 'grafico', animacao: 'animacao', biblioteca: 'biblioteca' };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const semAcento = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  /* ---- Markdown reduzido (só o que a ajuda e o THIRD_PARTY.md usam); tudo é escapado antes ---- */
  function emLinha(s) {
    const codigos = [];
    let t = esc(s).replace(/`([^`]+)`/g, (m, c) => { codigos.push(c); return '\u0001' + (codigos.length - 1) + '\u0001'; });
    t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (m, txt, url) => {
      if (url.startsWith('#')) return `<a href="#" data-ir="${url.slice(1)}">${txt}</a>`;
      if (/^https:\/\//.test(url)) return `<a href="${url}" target="_blank" rel="noopener noreferrer">${txt}</a>`;
      return txt;
    });
    return t.replace(/\u0001(\d+)\u0001/g, (m, i) => `<code>${codigos[+i]}</code>`);
  }
  /* imagens da ajuda: só as da própria pasta ajuda/img. Linha "![legenda](img/nome.png)"; os .gif aparecem parados e tocam quando a pessoa pede */
  const RE_FIG = /^!\[([^\]]*)\]\(img\/([a-z0-9-]+)\.(png|gif)\)\s*$/;
  function figura(m) {
    const alt = esc(m[1]), nome = m[2], capa = `ajuda/img/${nome}.png`;
    if (m[3] === 'gif') return `<figure class="aj-fig aj-gif"><button type="button" data-gif="ajuda/img/${nome}.gif" data-capa="${capa}" aria-pressed="false"><img src="${capa}" alt="${alt}" loading="lazy"><span class="aj-play">▶ Ver a animação</span></button><figcaption>${emLinha(m[1])}</figcaption></figure>`;
    return `<figure class="aj-fig"><button type="button" data-amplia="${capa}" title="Clique para ampliar"><img src="${capa}" alt="${alt}" loading="lazy"></button><figcaption>${emLinha(m[1])}</figcaption></figure>`;
  }
  function md(texto) {
    const linhas = String(texto).replace(/\r/g, '').split('\n'), h = [];
    let i = 0, lista = '';
    const fecha = () => { if (lista) { h.push(`</${lista}>`); lista = ''; } };
    while (i < linhas.length) {
      const l = linhas[i];
      let m;
      if (!l.trim()) { fecha(); i++; continue; }
      if ((m = RE_FIG.exec(l))) { fecha(); h.push(figura(m)); i++; continue; }
      if (/^```/.test(l)) { fecha(); const c = []; i++; while (i < linhas.length && !/^```/.test(linhas[i])) c.push(linhas[i++]); i++; h.push(`<pre>${esc(c.join('\n'))}</pre>`); continue; }
      if ((m = /^(#{1,4})\s+(.*)/.exec(l))) { fecha(); h.push(`<h${m[1].length + 1}>${emLinha(m[2])}</h${m[1].length + 1}>`); i++; continue; }
      if (/^\|/.test(l)) {
        fecha(); const t = []; while (i < linhas.length && /^\|/.test(linhas[i])) t.push(linhas[i++]);
        const celulas = x => x.replace(/^\||\|\s*$/g, '').split('|').map(c => c.trim());
        const corpo = t.filter((x, k) => !(k === 1 && /^[|\s:-]+$/.test(x)));
        h.push('<table>' + corpo.map((x, k) => '<tr>' + celulas(x).map(c => k ? `<td>${emLinha(c)}</td>` : `<th>${emLinha(c)}</th>`).join('') + '</tr>').join('') + '</table>');
        continue;
      }
      if (/^>\s?/.test(l)) { fecha(); const c = []; while (i < linhas.length && /^>\s?/.test(linhas[i])) c.push(linhas[i++].replace(/^>\s?/, '')); h.push(`<blockquote>${emLinha(c.join(' '))}</blockquote>`); continue; }
      if ((m = /^(\s*)(-|\d+\.)\s+(.*)/.exec(l))) {
        const tipo = m[2] === '-' ? 'ul' : 'ol';
        if (lista !== tipo) { fecha(); h.push(`<${tipo}>`); lista = tipo; }
        let item = m[3]; i++;
        while (i < linhas.length && /^\s{2,}\S/.test(linhas[i]) && !/^\s*(-|\d+\.)\s/.test(linhas[i])) item += ' ' + linhas[i++].trim();
        h.push(`<li>${emLinha(item)}</li>`); continue;
      }
      fecha();
      const p = [l]; i++;
      while (i < linhas.length && linhas[i].trim() && !RE_FIG.test(linhas[i]) && !/^(#{1,4}\s|\||>|```|\s*(-|\d+\.)\s)/.test(linhas[i])) p.push(linhas[i++]);
      h.push(`<p>${emLinha(p.join(' '))}</p>`);
    }
    fecha();
    return h.join('\n');
  }

  /* a lista de atalhos é montada na hora, com as teclas que a pessoa escolheu */
  function mdAtalhos() {
    const A = G.TexAtalhos; if (!A) return '# Atalhos de teclado\n\nNão disponível.';
    const mapa = A.mapa ? A.mapa() : {}, grupos = [];
    A.ACOES.forEach(a => { let g = grupos.find(x => x[0] === a.grupo); if (!g) grupos.push(g = [a.grupo, []]); g[1].push(a); });
    const linha = c => c.map(x => String(x).replace(/\|/g, '/')).join(' | ');
    return '# Atalhos de teclado\n\nEstas são as teclas em uso agora. Para mudar, use **menu ☰ > Atalhos de teclado**.\n\n'
      + grupos.map(([n, l]) => `## ${n}\n\n| Ação | Tecla |\n|---|---|\n` + l.map(a => `| ${linha([a.nome, (A.mapa ? mapa[a.id] : a.padrao) || 'desligado'])} |`).join('\n')).join('\n\n')
      + '\n\n## Atalhos fixos\n\n| Onde | Tecla | O que faz |\n|---|---|---|\n' + A.FIXOS.map(f => `| ${linha(f)} |`).join('\n');
  }

  const api = { ASSUNTOS, md, semAcento };
  G.TexAjuda = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof document === 'undefined') return;

  /* ---------------------------------------------------------------- janela (a mesma moldura para Ajuda e Sobre) */
  const T = () => G.WTeX;
  function janela(classe, titulo) {
    const f = document.createElement('div'); f.className = 'aj-fundo ' + classe; f.hidden = true;
    f.innerHTML = `<div class="aj-caixa" role="dialog" aria-modal="true" aria-label="${esc(titulo)}" tabindex="-1"><div class="aj-cab"><b>${esc(titulo)}</b><span class="grow"></span><button type="button" class="btn sm" data-fecha>Fechar</button></div><div class="aj-meio"></div></div>`;
    document.body.appendChild(f);
    let antes = null;
    const j = {
      el: f, meio: f.querySelector('.aj-meio'),
      abre() { if (f.hidden) antes = document.activeElement; f.hidden = false; f.querySelector('.aj-caixa').focus(); },
      fecha() { f.hidden = true; if (antes && antes.focus && antes.isConnected) antes.focus(); },
      aberta: () => !f.hidden
    };
    f.addEventListener('pointerdown', ev => { if (ev.target === f) j.fecha(); });
    f.querySelector('[data-fecha]').onclick = () => j.fecha();
    f.addEventListener('keydown', ev => { if (ev.key === 'Escape') { ev.stopPropagation(); j.fecha(); } else ev.stopPropagation(); });          // as teclas digitadas aqui não acionam atalhos do editor
    return j;
  }

  /* ---------------------------------------------------------------- Ajuda */
  let jAj = null, atual = 'inicio';
  const textos = {};
  async function texto(id) {
    if (id === 'atalhos') return mdAtalhos();
    if (textos[id] === undefined) { const r = await fetch('ajuda/' + id + '.md', { cache: 'no-cache' }); if (!r.ok) throw new Error('não achei o texto da ajuda (' + id + ')'); textos[id] = await r.text(); }
    return textos[id];
  }
  async function mostra(id) {
    if (!ASSUNTOS.some(a => a[0] === id)) id = 'inicio';
    atual = id;
    jAj.el.querySelectorAll('[data-assunto]').forEach(b => b.classList.toggle('on', b.dataset.assunto === id));
    const alvo = jAj.el.querySelector('.aj-texto');
    try { const h = md(await texto(id)); if (atual !== id) return; alvo.innerHTML = h; } catch (e) { alvo.innerHTML = `<p>${esc(e.message)}</p>`; }
    alvo.scrollTop = 0;
  }
  function lateral(filtrados) {
    let grupo = '';
    const l = filtrados || ASSUNTOS.map(a => ({ a }));
    jAj.el.querySelector('.aj-lista').innerHTML = l.length ? l.map(({ a, trecho }) => {
      const cab = a[2] !== grupo ? `<div class="aj-grupo">${esc(grupo = a[2])}</div>` : '';
      return cab + `<button type="button" data-assunto="${a[0]}" class="${a[0] === atual ? 'on' : ''}">${esc(a[1])}${trecho ? `<small>${esc(trecho)}</small>` : ''}</button>`;
    }).join('') : '<div class="aj-nada">Nada encontrado.</div>';
  }
  let pedido = 0;
  async function busca(q) {
    const n = ++pedido, termos = semAcento(q).split(/\s+/).filter(Boolean);
    if (!termos.length) { lateral(); return; }
    const todos = await Promise.all(ASSUNTOS.map(async a => { try { return { a, t: await texto(a[0]) }; } catch (e) { return { a, t: '' }; } }));
    if (n !== pedido) return;
    const achados = todos.map(({ a, t }) => {
      const linhas = (a[1] + '\n' + t).split('\n'), tudo = semAcento(linhas.join('\n'));
      if (!termos.every(x => tudo.includes(x))) return null;
      const melhor = linhas.slice(1).find(x => semAcento(x).includes(termos[0])) || '';
      const limpo = melhor.replace(/^!(?=\[)/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[#>*`|]+/g, ' ').replace(/^\s*-\s+/, '').replace(/\s+/g, ' ').trim();
      const k = Math.max(0, semAcento(limpo).indexOf(termos[0]) - 30);
      return { a, trecho: (k ? '…' : '') + limpo.slice(k, k + 90) + (limpo.length > k + 90 ? '…' : ''), peso: semAcento(a[1]).includes(termos[0]) ? 0 : 1 };
    }).filter(Boolean);
    lateral(achados);
    if (achados.length && !achados.some(x => x.a[0] === atual)) mostra((achados.find(x => !x.peso) || achados[0]).a[0]);
  }
  /** a imagem em tela cheia; clique ou Esc fecha */
  function amplia(botao) {
    const d = document.createElement('button'); d.type = 'button'; d.className = 'aj-grande'; d.title = 'Clique ou Esc para fechar';
    const img = document.createElement('img'); img.src = botao.dataset.amplia; img.alt = botao.querySelector('img').alt; d.appendChild(img);
    const sai = () => { d.remove(); botao.focus(); };
    d.onclick = sai;
    d.onkeydown = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); sai(); } };
    jAj.el.appendChild(d); d.focus();
  }
  function ajuda(id) {
    if (!jAj) {
      jAj = janela('aj-ajuda', 'Ajuda do WTeX');
      jAj.meio.innerHTML = '<nav class="aj-nav"><input type="search" class="campo aj-busca" placeholder="Buscar na ajuda…" autocomplete="off"><div class="aj-lista"></div></nav><div class="aj-texto" tabindex="0"></div>';
      jAj.meio.addEventListener('click', ev => {
        const b = ev.target.closest('[data-assunto]'); if (b) { mostra(b.dataset.assunto); return; }
        const a = ev.target.closest('a[data-ir]'); if (a) { ev.preventDefault(); mostra(a.dataset.ir); return; }
        const g = ev.target.closest('[data-gif]');
        if (g) {
          const toca = g.getAttribute('aria-pressed') !== 'true', img = g.querySelector('img');
          img.src = toca ? g.dataset.gif + '?t=' + Date.now() : g.dataset.capa;          // o endereço novo faz a animação recomeçar do início
          g.setAttribute('aria-pressed', String(toca)); g.querySelector('.aj-play').textContent = toca ? '■ Parar' : '▶ Ver a animação';
          return;
        }
        const z = ev.target.closest('[data-amplia]'); if (z) amplia(z);
      });
      jAj.meio.querySelector('.aj-busca').addEventListener('input', ev => busca(ev.target.value));
    }
    const f = T() && T().formatoAtual ? T().formatoAtual() : '';
    jAj.el.querySelector('.aj-busca').value = ''; pedido++;
    atual = id || DO_FORMATO[f] || 'inicio';
    lateral(); jAj.abre(); mostra(atual);
  }

  /* ---------------------------------------------------------------- Sobre */
  let jSo = null, abaSo = 'sobre', dados = null;
  const ABAS = [['sobre', 'Sobre'], ['licenca', 'Licença'], ['terceiros', 'Terceiros'], ['computador', 'Este computador'], ['atualizacao', 'Atualização']];
  const linha = (r, v) => v ? `<div class="sobre-l"><span class="muted small">${r}</span><span>${esc(String(v))}</span></div>` : '';
  const pega = async u => { const r = await fetch(u, { cache: 'no-store' }); if (!r.ok) throw new Error('erro ' + r.status); return r.json(); };
  async function desenhaSobre() {
    const alvo = jSo.el.querySelector('.aj-texto'), aba = abaSo;
    jSo.el.querySelectorAll('[data-abaso]').forEach(b => b.classList.toggle('on', b.dataset.abaso === aba));
    if (!dados) { try { dados = await pega('/api/sobre'); } catch (e) { dados = {}; } }
    const d = dados; let h = '';
    if (aba === 'sobre') {
      const repo = d.repositorio && /^https:\/\//.test(d.repositorio) ? `<a href="${esc(d.repositorio)}" target="_blank" rel="noopener noreferrer">${esc(d.repositorio)}</a> <button type="button" class="btn sm" data-copia="${esc(d.repositorio)}">Copiar</button>` : '<span class="muted">será divulgado aqui quando o projeto for publicado</span>';
      h = `<div class="sobre-topo"><img src="logo.png" alt="WTeX" class="sobre-logo"><div><div class="sobre-nome">${esc(d.nome || 'WTeX')}</div><div class="muted small">Versão ${esc(d.versao || '—')}</div></div></div>
        <p>${esc(d.descricao || '')}</p><div class="sobre-l"><span class="muted small">Repositório</span><span>${repo}</span></div>${linha('Licença', d.licenca)}${linha('Autoria', d.autor)}${linha('Contato', d.contato)}
        <p class="aj-aviso">${esc(d.autor ? 'Copyright (C) 2026 ' + d.autor + '. ' : '')}Software livre, sem nenhuma garantia. O que você cria com o WTeX é seu.</p>
        <p><button type="button" class="btn sm" data-abre-ajuda>Abrir a ajuda</button></p>`;
    } else if (aba === 'computador') {
      h = linha('Sistema', d.sistema) + linha('Python', d.python) + linha('LaTeX', d.latex || 'não encontrado') + linha('TexAnalyst (Biblioteca)', d.texanalyst ? 'instalado ao lado do WTeX' : 'não encontrado')
        + linha('Pasta do programa', d.pasta) + linha('Dados (sessão, cópias, caches)', d.dados) + linha('Endereço local', d.porta ? 'http://localhost:' + d.porta : '');
    } else if (aba === 'licenca' || aba === 'terceiros') {
      alvo.innerHTML = '<p class="muted">Lendo…</p>';
      let t; try { t = await pega('/api/sobre/texto?qual=' + aba); } catch (e) { t = { ok: false, erro: e.message }; }
      if (abaSo !== aba) return;
      if (!t.ok) h = `<p>${esc(t.erro || 'Não consegui ler.')}</p>`;
      else if (aba === 'licenca') h = md(t.excecao) + '<h3>GNU Affero General Public License, versão 3 (texto oficial, em inglês)</h3><p>O WTeX é distribuído sob esta versão ou, à sua escolha, qualquer versão posterior (<code>AGPL-3.0-or-later</code>).</p><pre class="aj-licenca">' + esc(t.licenca) + '</pre>';
      else h = ((d.creditos || []).length ? '<h3>Resumo</h3><ul>' + d.creditos.map(c => `<li>${esc(c)}</li>`).join('') + '</ul>' : '') + md(t.terceiros);
    } else {
      h = `<p>Versão instalada: <b>${esc(d.versao || '—')}</b></p><p class="muted small">A consulta é feita só quando você clica. Ela pergunta ao GitHub qual é a última versão publicada; nada seu é enviado, e nada é baixado ou instalado.</p>
        <p><button type="button" class="btn sm primary" data-buscar>Buscar atualização</button></p><div class="aj-atu" aria-live="polite"></div>`;
    }
    if (abaSo !== aba) return;
    alvo.innerHTML = h; alvo.scrollTop = 0;
  }
  async function buscaAtualizacao(botao) {
    const alvo = jSo.el.querySelector('.aj-atu'); botao.disabled = true; alvo.innerHTML = '<p class="muted">Consultando…</p>';
    let r; try { const x = await fetch('/api/atualizacao', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }); r = await x.json(); } catch (e) { r = { estado: 'erro', mensagem: 'Não consegui consultar: ' + e.message }; }
    botao.disabled = false;
    const pagina = r.pagina && /^https:\/\/github\.com\//.test(r.pagina) ? `<p><a href="${esc(r.pagina)}" target="_blank" rel="noopener noreferrer">Abrir a página da versão no GitHub</a></p>` : '';
    alvo.innerHTML = `<p class="aj-estado aj-${esc(r.estado || 'erro')}">${esc(r.mensagem || r.erro || 'Falha na consulta.')}</p>`
      + (r.data ? `<p class="muted small">Publicada em ${esc(r.data.split('-').reverse().join('/'))}</p>` : '') + (r.notas ? `<pre class="aj-notas">${esc(r.notas)}</pre>` : '') + pagina;
  }
  function sobre(aba) {
    if (!jSo) {
      jSo = janela('aj-sobre', 'Sobre o WTeX');
      jSo.meio.innerHTML = '<nav class="aj-nav"><div class="aj-lista">' + ABAS.map(([k, n]) => `<button type="button" data-abaso="${k}">${n}</button>`).join('') + '</div></nav><div class="aj-texto sobre-corpo" tabindex="0"></div>';
      jSo.meio.addEventListener('click', ev => {
        const b = ev.target.closest('[data-abaso]'); if (b) { abaSo = b.dataset.abaso; desenhaSobre(); return; }
        const c = ev.target.closest('[data-copia]'); if (c) { try { navigator.clipboard.writeText(c.dataset.copia); T().aviso('Copiado.', 1200); } catch (e) { /* sem área de transferência */ } return; }
        if (ev.target.closest('[data-abre-ajuda]')) { jSo.fecha(); ajuda('inicio'); return; }
        const u = ev.target.closest('[data-buscar]'); if (u) { buscaAtualizacao(u); return; }
        const a = ev.target.closest('a[data-ir]'); if (a) ev.preventDefault();
      });
    }
    abaSo = aba || 'sobre'; dados = null; jSo.abre(); desenhaSobre();
  }

  api.ajuda = ajuda; api.sobre = sobre;
  const logo = document.querySelector('.logo');
  if (logo) { logo.style.cursor = 'pointer'; logo.title = 'Sobre o WTeX'; logo.addEventListener('click', () => sobre()); }
})(typeof window !== 'undefined' ? window : globalThis);
