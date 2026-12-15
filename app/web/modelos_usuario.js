/* WTeX — abas e modelos do usuário, iguais em todas as janelas de modelos prontos:
   adicionar um modelo a partir de um arquivo, criar abas novas, esconder, mostrar, renomear e reordenar abas, e copiar um modelo pronto para uma aba sua.
   Cada janela tem a sua "chave"; tudo fica em localStorage['wtex_modelos_usuario'], que o WTeX guarda junto das outras preferências.
   Não depende de nada do WTeX: o Editor de Vídeo (quadro lrender) também carrega este arquivo. */
(function (G) {
  'use strict';
  const LS = 'wtex_modelos_usuario', MAX = 200000;
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const tudo = () => { try { return JSON.parse(localStorage.getItem(LS) || '{}') || {}; } catch (e) { return {}; } };
  const dados = chave => Object.assign({ extras: [], ocultas: [], ordem: [], itens: [], copias: {} }, tudo()[chave]);
  function grava(chave, d) {
    const t = tudo(); t[chave] = d;
    try { localStorage.setItem(LS, JSON.stringify(t)); return true; } catch (e) { alert('Não há espaço para guardar mais modelos. Exclua algum modelo seu e tente de novo.'); return false; }
  }
  /** todas as abas (inclusive as escondidas), na ordem escolhida */
  function todasAbas(chave, prontas) {
    const d = dados(chave), nomes = prontas.concat(d.extras.filter(n => !prontas.includes(n)));
    const pos = n => { const i = d.ordem.indexOf(n); return i < 0 ? d.ordem.length + nomes.indexOf(n) : i; };
    return nomes.slice().sort((a, b) => pos(a) - pos(b)).map(n => ({ nome: n, propria: !prontas.includes(n), oculta: d.ocultas.includes(n) }));
  }
  /** o que a janela desenha: abas visíveis e itens (os prontos + os do usuário), já sem os das abas escondidas */
  function prepara(chave, prontas, itens, abaDe) {
    const d = dados(chave), abas = todasAbas(chave, prontas).filter(a => !a.oculta).map(a => a.nome);
    const naAba = (it, aba) => it._aba === aba || (d.copias[aba] || []).includes(it.id);
    const meus = d.itens.map(u => Object.assign({ _meu: true, _aba: u.aba }, u));
    const lista = itens.map(it => Object.assign({}, it, { _aba: abaDe(it) })).concat(meus).filter(it => abas.some(a => naAba(it, a)));
    return { abas, itens: lista, naAba };
  }

  /* ---------------------------------------------------------------- caixas de diálogo */
  function estilo() {
    if (document.getElementById('wm-css')) return;
    const s = document.createElement('style'); s.id = 'wm-css';
    s.textContent = `.wm-fundo{position:fixed;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:5200}
.wm-caixa{width:min(520px,94vw);max-height:84vh;overflow:auto;background:var(--card,var(--painel,#fff));color:var(--ink,var(--texto,#222));border:1px solid var(--line,var(--borda,#8886));border-radius:12px;padding:14px 16px;box-shadow:0 18px 50px rgba(0,0,0,.35);font:14px/1.4 "Segoe UI",system-ui,sans-serif}
.wm-caixa h4{margin:0 0 8px;font-size:1.02rem}.wm-caixa p{margin:4px 0 10px;opacity:.75;font-size:.82rem}
.wm-caixa button,.wm-caixa input,.wm-caixa select,.wm-barra button{font:inherit;color:inherit;background:transparent;border:1px solid var(--line,var(--borda,#8886));border-radius:8px;padding:4px 10px}
.wm-caixa button,.wm-barra button{cursor:pointer}.wm-caixa select option{background:var(--card,var(--painel,#fff))}.wm-caixa button.p{background:var(--accent,#3b82f6);border-color:transparent;color:#fff}.wm-caixa button:disabled{opacity:.35;cursor:default}
.wm-lin{display:flex;gap:6px;align-items:center;padding:3px 0}.wm-lin .n{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.wm-lin.oculta .n{opacity:.45;text-decoration:line-through}
.wm-rod{display:flex;gap:8px;justify-content:flex-end;margin-top:12px;flex-wrap:wrap}.wm-campo{display:flex;flex-direction:column;gap:3px;margin:8px 0}.wm-erro{color:#dc2626;font-size:.84rem}
.wm-barra{display:inline-flex;gap:6px}.wm-barra button{font-size:.8rem;padding:2px 9px;white-space:nowrap}
.wm-mais{position:absolute;right:6px;bottom:6px;border:1px solid var(--line,var(--borda,#8886));background:var(--card,var(--painel,#fff));border-radius:7px;padding:0 7px;cursor:pointer;opacity:0;line-height:1.5}
*:hover>.wm-mais,.wm-mais:focus{opacity:1}`;
    document.head.appendChild(s);
  }
  function caixa(html, liga, aoFechar) {
    estilo();
    const f = document.createElement('div'); f.className = 'wm-fundo'; f.innerHTML = `<div class="wm-caixa" role="dialog" aria-modal="true">${html}</div>`; document.body.appendChild(f);
    const fecha = () => { if (!f.isConnected) return; f.remove(); window.removeEventListener('keydown', tecla, true); if (aoFechar) aoFechar(); };
    const tecla = ev => { if (!f.isConnected) return; if (ev.key === 'Escape') { ev.preventDefault(); fecha(); } ev.stopPropagation(); };          // a janela de trás não reage às teclas
    window.addEventListener('keydown', tecla, true);
    f.addEventListener('mousedown', ev => { ev.stopPropagation(); if (ev.target === f) fecha(); });
    f.addEventListener('click', ev => ev.stopPropagation());
    f.addEventListener('dblclick', ev => ev.stopPropagation());
    liga(f.firstChild, fecha);
  }

  /** organizar as abas: mostrar/esconder, ordem, criar, renomear e excluir */
  function organizar(chave, prontas, aoMudar) {
    caixa('', (c, fecha) => {
      const muda = f => { const d = dados(chave); f(d); if (grava(chave, d)) { desenha(); aoMudar(); } };
      const nomeLivre = (n, d) => n && n !== 'Todos' && !prontas.includes(n) && !d.extras.includes(n);
      function desenha() {
        const l = todasAbas(chave, prontas);
        c.innerHTML = `<h4>Organizar as abas</h4><p>Desmarque para esconder (os modelos dela somem da janela; nada é apagado). Use ↑ ↓ para mudar a ordem.</p>`
          + l.map((a, i) => `<div class="wm-lin${a.oculta ? ' oculta' : ''}"><input type="checkbox" data-ver="${esc(a.nome)}" ${a.oculta ? '' : 'checked'} title="Mostrar esta aba"><span class="n">${esc(a.nome)}</span>
            <button type="button" data-sobe="${i}" ${i ? '' : 'disabled'} title="Subir">↑</button><button type="button" data-desce="${i}" ${i < l.length - 1 ? '' : 'disabled'} title="Descer">↓</button>
            ${a.propria ? `<button type="button" data-ren="${esc(a.nome)}" title="Renomear">✎</button><button type="button" data-exc="${esc(a.nome)}" title="Excluir esta aba">🗑</button>` : ''}</div>`).join('')
          + `<div class="wm-lin" style="margin-top:8px"><input class="wm-nova" placeholder="Nome da aba nova" maxlength="40" style="flex:1"><button type="button" class="p" data-cria>＋ Nova aba</button></div>
          <div class="wm-erro"></div><div class="wm-rod"><button type="button" data-rest title="Volta a mostrar todas, na ordem original">Restaurar ordem e visibilidade</button><button type="button" data-fim>Fechar</button></div>`;
      }
      const cria = () => {
        const n = c.querySelector('.wm-nova').value.trim();
        if (!nomeLivre(n, dados(chave))) { c.querySelector('.wm-erro').textContent = n ? 'Já existe uma aba com esse nome.' : 'Escreva o nome da aba.'; return; }
        muda(d => { d.extras.push(n); if (d.ordem.length) d.ordem.push(n); });
      };
      c.addEventListener('keydown', ev => { if (ev.key === 'Enter' && ev.target.classList.contains('wm-nova')) cria(); });
      c.addEventListener('change', ev => { const n = ev.target.dataset.ver; if (n != null) muda(d => { d.ocultas = d.ocultas.filter(x => x !== n); if (!ev.target.checked) d.ocultas.push(n); }); });
      c.addEventListener('click', ev => {
        const b = ev.target.closest('button'); if (!b) return; const s = b.dataset;
        if (s.fim != null) return fecha();
        if (s.cria != null) return cria();
        if (s.rest != null) return muda(d => { d.ocultas = []; d.ordem = []; });
        if (s.sobe != null || s.desce != null) {
          const l = todasAbas(chave, prontas).map(a => a.nome), i = +(s.sobe != null ? s.sobe : s.desce), j = i + (s.sobe != null ? -1 : 1);
          [l[i], l[j]] = [l[j], l[i]]; return muda(d => { d.ordem = l; });
        }
        if (s.ren != null) {
          const novo = (prompt('Novo nome da aba:', s.ren) || '').trim(); if (!novo || novo === s.ren || !nomeLivre(novo, dados(chave))) return;
          const troca = x => (x === s.ren ? novo : x);
          return muda(d => { d.extras = d.extras.map(troca); d.ocultas = d.ocultas.map(troca); d.ordem = d.ordem.map(troca); d.itens.forEach(i => { i.aba = troca(i.aba); }); if (d.copias[s.ren]) { d.copias[novo] = d.copias[s.ren]; delete d.copias[s.ren]; } });
        }
        if (s.exc != null) {
          const n = dados(chave).itens.filter(i => i.aba === s.exc).length;
          if (!confirm('Excluir a aba “' + s.exc + '”' + (n ? ' e os ' + n + ' modelo(s) seus que estão nela?' : '?'))) return;
          return muda(d => { d.itens = d.itens.filter(i => i.aba !== s.exc); d.extras = d.extras.filter(x => x !== s.exc); d.ocultas = d.ocultas.filter(x => x !== s.exc); d.ordem = d.ordem.filter(x => x !== s.exc); delete d.copias[s.exc]; });
        }
      });
      desenha();
    });
  }

  /** novo modelo a partir de um arquivo: cfg = { prontas, accept: '.tex,.py', aba: 'atual', valida(texto, ext) -> mensagem de erro ou '' } */
  function adicionar(chave, cfg, aoMudar) {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = cfg.accept; inp.style.display = 'none'; inp.id = 'wm-arquivo';
    const velho = document.getElementById('wm-arquivo'); if (velho) velho.remove();
    document.body.appendChild(inp);
    inp.onchange = async () => {
      const a = inp.files[0]; inp.remove(); if (!a) return;
      const ext = (/\.([a-z0-9]+)$/i.exec(a.name) || [0, ''])[1].toLowerCase();
      let erro = '', texto = '';
      if (!cfg.accept.split(',').includes('.' + ext)) erro = 'Esta janela aceita: ' + cfg.accept.replace(/,/g, ', ') + '.';
      else if (a.size > MAX) erro = 'Arquivo grande demais (o limite é 200 KB).';
      else { texto = (await a.text()).replace(/^﻿/, ''); erro = !texto.trim() ? 'O arquivo está vazio.' : (cfg.valida ? cfg.valida(texto, ext) : ''); }
      if (erro) return caixa(`<h4>Não deu para adicionar</h4><p>${esc(erro)}</p><div class="wm-rod"><button type="button">Fechar</button></div>`, (c, fecha) => { c.querySelector('button').onclick = fecha; });
      const abas = todasAbas(chave, cfg.prontas).filter(x => !x.oculta).map(x => x.nome);
      const atual = abas.includes(cfg.aba) ? cfg.aba : (abas.includes('Meus modelos') ? 'Meus modelos' : '__meus');
      caixa(`<h4>Adicionar modelo do arquivo</h4><p>${esc(a.name)}</p>
        <label class="wm-campo">Nome<input class="wm-nome" maxlength="80" value="${esc(a.name.replace(/\.[^.]+$/, ''))}"></label>
        <label class="wm-campo">Descrição (opcional)<input class="wm-desc" maxlength="160"></label>
        <label class="wm-campo">Aba<select class="wm-aba">${(abas.includes('Meus modelos') ? '' : '<option value="__meus">Meus modelos</option>') + abas.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}</select></label>
        <div class="wm-rod"><button type="button" data-x>Cancelar</button><button type="button" class="p" data-ok>Adicionar</button></div>`, (c, fecha) => {
        c.querySelector('.wm-aba').value = atual;
        c.querySelector('[data-x]').onclick = fecha;
        c.querySelector('[data-ok]').onclick = () => {
          const d = dados(chave); let aba = c.querySelector('.wm-aba').value;
          if (aba === '__meus') { aba = 'Meus modelos'; if (!d.extras.includes(aba)) { d.extras.push(aba); if (d.ordem.length) d.ordem.push(aba); } d.ocultas = d.ocultas.filter(x => x !== aba); }
          const item = { id: 'u-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), aba, nome: c.querySelector('.wm-nome').value.trim() || a.name, desc: c.querySelector('.wm-desc').value.trim(), ext, conteudo: texto };
          d.itens.push(item);
          if (!grava(chave, d)) return;
          fecha(); aoMudar(item);
        };
      });
    };
    inp.click();
  }

  /** o "⋯" de um modelo: copiar para uma aba sua, tirar da aba ou excluir o modelo que é seu */
  function menu(chave, prontas, item, abaAtual, aoMudar) {
    const d = dados(chave), proprias = todasAbas(chave, prontas).filter(a => a.propria);
    const destinos = proprias.filter(a => a.nome !== item._aba && !(d.copias[a.nome] || []).includes(item.id));
    const copiado = (d.copias[abaAtual] || []).includes(item.id);
    caixa(`<h4>${esc(item.nome)}</h4>`
      + (destinos.length ? '<p>Mostrar também na aba:</p>' + destinos.map(a => `<div class="wm-lin"><span class="n">${esc(a.nome)}</span><button type="button" data-para="${esc(a.nome)}">Copiar</button></div>`).join('')
        : `<p>${proprias.length ? 'Já está em todas as suas abas.' : 'Para copiar este modelo, crie antes uma aba sua em “Abas”.'}</p>`)
      + `<div class="wm-rod">${copiado ? '<button type="button" data-tira>Tirar desta aba</button>' : ''}${item._meu ? '<button type="button" data-apaga>Excluir o modelo</button>' : ''}<button type="button" data-x>Fechar</button></div>`, (c, fecha) => {
      c.addEventListener('click', ev => {
        const b = ev.target.closest('button'); if (!b) return; const e = dados(chave);
        if (b.dataset.x != null) return fecha();
        if (b.dataset.para != null) (e.copias[b.dataset.para] = e.copias[b.dataset.para] || []).push(item.id);
        else if (b.dataset.tira != null) e.copias[abaAtual] = e.copias[abaAtual].filter(x => x !== item.id);
        else if (b.dataset.apaga != null) { if (!confirm('Excluir o modelo “' + item.nome + '”?')) return; e.itens = e.itens.filter(i => i.id !== item.id); Object.keys(e.copias).forEach(k => { e.copias[k] = e.copias[k].filter(x => x !== item.id); }); }
        if (grava(chave, e)) { fecha(); aoMudar(); }
      });
    });
  }

  /** pergunta com botões: resolve com o valor do botão clicado, ou '' se fechar (Esc ou clique fora) */
  function pergunta(titulo, texto, opcoes) {
    return new Promise(res => {
      let r = '';
      caixa(`<h4>${esc(titulo)}</h4><p>${esc(texto)}</p><div class="wm-rod">${opcoes.map(([v, n, p]) => `<button type="button" data-r="${v}"${p ? ' class="p"' : ''}>${esc(n)}</button>`).join('')}</div>`,
        (c, fecha) => { c.addEventListener('click', ev => { const b = ev.target.closest('[data-r]'); if (b) { r = b.dataset.r; fecha(); } }); const p = c.querySelector('button.p'); if (p) p.focus(); }, () => res(r));
    });
  }

  const botoes = () => { estilo(); return '<span class="wm-barra"><button type="button" data-wm="arquivo" title="Adicionar um modelo seu a partir de um arquivo">＋ De arquivo</button><button type="button" data-wm="abas" title="Criar, esconder, renomear e ordenar as abas">⚙ Abas</button></span>'; };
  const botaoMais = id => `<span class="wm-mais" role="button" tabindex="0" data-wm-mais="${esc(id)}" title="Copiar para uma aba sua, tirar ou excluir">⋯</span>`;

  G.WModelos = { pergunta, prepara, organizar, adicionar, menu, botoes, botaoMais, todasAbas, dados };
})(window);
