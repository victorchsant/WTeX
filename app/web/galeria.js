/* WTeX — galeria de modelos (janela com busca e categorias), usada pelos modelos do Gráfico (Wgeometry) e da Animação (LRender).
   T.galeria({ chave, titulo, itens: [{ id, nome, grupo, icone, desc, dica }], aoEscolher(item), arquivo: { accept: '.tex', valida(texto, ext), usar(meu) } })
   As abas e os modelos do usuário vêm de modelos_usuario.js */
(function (T) {
  'use strict';
  const esc = T.esc;
  T.galeria = function (opc) {
    const fundo = document.createElement('div'); fundo.className = 'dlg-fundo gal-fundo';
    const W = window.WModelos, chave = opc.chave || opc.titulo, prontas = [...new Set(opc.itens.map(i => i.grupo))];          // a ordem das abas prontas segue a dos itens
    let dados = null, grupo = 'Todos', busca = '', sel = null;
    const le = () => { dados = W.prepara(chave, prontas, opc.itens.map(i => i), i => i.grupo); };
    const acha = id => dados.itens.find(x => x.id === id);
    fundo.innerHTML = `<div class="gal-caixa" role="dialog" aria-modal="true"><div class="gal-cab"><b>${esc(opc.titulo)}</b><span class="muted small">${esc(opc.sub || '')}</span><span class="grow"></span>${opc.arquivo ? W.botoes() : ''}<input class="campo gal-busca" placeholder="Buscar…"><button type="button" class="btn sm" data-g="x">✕</button></div>
      <div class="gal-chips"></div><div class="gal-grade"></div><div class="gal-rod"><span class="muted small gal-info"></span><span class="grow"></span><button type="button" class="btn" data-g="x">Cancelar</button><button type="button" class="btn primary" data-g="ok">Usar este modelo</button></div></div>`;
    document.body.appendChild(fundo);
    const grade = fundo.querySelector('.gal-grade'), chips = fundo.querySelector('.gal-chips'), info = fundo.querySelector('.gal-info');
    const visiveis = () => dados.itens.filter(i => (grupo === 'Todos' || dados.naAba(i, grupo)) && (!busca || (i.nome + ' ' + (i.desc || '') + ' ' + i._aba).toLowerCase().includes(busca.toLowerCase())));
    const dica = () => { const it = acha(sel); info.textContent = it && it.dica ? it.dica : ''; };
    function desenha() {
      le(); if (grupo !== 'Todos' && !dados.abas.includes(grupo)) grupo = 'Todos';
      chips.innerHTML = ['Todos'].concat(dados.abas).map(g => `<button type="button" class="nv-chip${g === grupo ? ' on' : ''}" data-grupo="${esc(g)}">${esc(g)}</button>`).join('');
      const v = visiveis(); if (!v.some(i => i.id === sel)) sel = v[0] ? v[0].id : null;
      grade.innerHTML = v.map(i => `<button type="button" class="gal-cartao${i.id === sel ? ' sel' : ''}" data-id="${esc(i.id)}"><span class="gal-ic">${i._meu ? '📄' : i.icone || '▦'}</span><b>${esc(i.nome)}</b><span class="muted small">${esc(i.desc || '')}</span><span class="gal-tag">${esc(i._aba)}</span>${opc.arquivo ? W.botaoMais(i.id) : ''}</button>`).join('')
        || '<div class="muted">Nenhum modelo aqui. Use “＋ De arquivo” ou o “⋯” de um modelo para copiá-lo para esta aba.</div>';
      dica();
    }
    const fecha = () => { fundo.remove(); document.removeEventListener('keydown', tecla, true); };
    const ok = () => { const it = acha(sel); if (!it) return; fecha(); if (it._meu) opc.arquivo.usar(it); else opc.aoEscolher(it); };
    const tecla = ev => { if (document.querySelector('.wm-fundo')) return; if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(); } else if (ev.key === 'Enter' && !ev.target.closest('button')) { ev.preventDefault(); ok(); } };
    fundo.addEventListener('click', ev => {
      if (ev.target === fundo) return fecha();
      const mais = ev.target.closest('[data-wm-mais]'); if (mais) return W.menu(chave, prontas, acha(mais.dataset.wmMais), grupo, desenha);
      const wm = ev.target.closest('[data-wm]');
      if (wm) return wm.dataset.wm === 'abas' ? W.organizar(chave, prontas, desenha) : W.adicionar(chave, { prontas, accept: opc.arquivo.accept, valida: opc.arquivo.valida, aba: grupo }, u => { grupo = u.aba; sel = u.id; busca = ''; fundo.querySelector('.gal-busca').value = ''; desenha(); });
      const b = ev.target.closest('[data-g],[data-grupo],.gal-cartao'); if (!b) return;
      if (b.dataset.g === 'x') return fecha(); if (b.dataset.g === 'ok') return ok();
      if (b.dataset.grupo) { grupo = b.dataset.grupo; return desenha(); }
      if (b.classList.contains('gal-cartao')) { sel = b.dataset.id; grade.querySelectorAll('.gal-cartao').forEach(c => c.classList.toggle('sel', c === b)); dica(); }
    });
    fundo.addEventListener('dblclick', ev => { if (ev.target.closest('.gal-cartao') && !ev.target.closest('[data-wm-mais]')) ok(); });
    fundo.querySelector('.gal-busca').addEventListener('input', ev => { busca = ev.target.value; desenha(); });
    document.addEventListener('keydown', tecla, true); desenha(); setTimeout(() => fundo.querySelector('.gal-busca').focus(), 30);
  };
})(window.WTeX);
