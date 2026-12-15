/* WTeX — menus da barra de ferramentas (Visual e Híbrido): "Lista ▾", "＋ Inserir ▾", "Formato ▾", "Referências ▾".
   Os botões dentro dos menus são os mesmos de antes (mesmos ids e atributos data-cmd), então os comandos continuam sendo tratados em modo_visual.js. */
(function () {
  'use strict';
  const barra = document.getElementById('ribbon'); if (!barra) return;
  let aberto = null;
  function fecha() {
    if (!aberto) return;
    aberto.menu.hidden = true; aberto.bt.classList.remove('on'); aberto = null;
    document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', tecla, true);
  }
  const fora = ev => { if (aberto && !aberto.menu.contains(ev.target) && !ev.target.closest('.rb-menu-bt')) fecha(); };
  const tecla = ev => { if (ev.key === 'Escape' && aberto) { ev.stopPropagation(); fecha(); } };
  function abre(bt) {
    const m = document.getElementById('rbm-' + bt.dataset.menu); if (!m) return;
    fecha(); m.hidden = false;
    const r = bt.getBoundingClientRect();
    m.style.left = Math.max(4, Math.min(r.left, innerWidth - m.offsetWidth - 8)) + 'px'; m.style.top = (r.bottom + 4) + 'px';
    bt.classList.add('on'); aberto = { menu: m, bt };
    document.addEventListener('pointerdown', fora, true); document.addEventListener('keydown', tecla, true);
  }
  barra.addEventListener('click', ev => {
    const bt = ev.target.closest('.rb-menu-bt');
    if (bt) { ev.stopPropagation(); ev.preventDefault(); if (aberto && aberto.bt === bt) fecha(); else abre(bt); return; }          // (não deixa o tratador dos botões da barra ver este clique)
    if (ev.target.closest('.rb-menu .rb-b')) setTimeout(fecha, 0);          // depois que o comando do item rodou (ele pode precisar da posição do item)
  }, true);
  barra.addEventListener('scroll', fecha, { passive: true });
  window.addEventListener('resize', () => { fecha(); barra.dispatchEvent(new Event('scroll')); });          // as setas ◀ ▶ aparecem/somem conforme a largura (o cálculo está em modo_visual.js e roda no evento de rolagem)
  setTimeout(() => barra.dispatchEvent(new Event('scroll')), 300);
  // habilita/desabilita os botões do menu como antes; o botão do menu fica cinza se todos os itens estão desabilitados
  new MutationObserver(() => {
    barra.querySelectorAll('.rb-menu-bt').forEach(bt => { const m = document.getElementById('rbm-' + bt.dataset.menu); if (m) bt.classList.toggle('desab', [...m.querySelectorAll('.rb-b')].every(b => b.disabled)); });
  }).observe(barra, { attributes: true, subtree: true, attributeFilter: ['disabled'] });
})();
