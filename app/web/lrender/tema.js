/* LRender dentro do WTeX: copia as cores (claro/escuro) da janela do WTeX para as variáveis do editor e acompanha as mudanças de tema. */
(function () {
  'use strict';
  const MAPA = { '--bg': '--bg', '--painel': '--card', '--painel2': '--chip', '--borda': '--line', '--texto': '--ink', '--suave': '--muted', '--azul': '--accent', '--verde': '--ok', '--vermelho': '--bad', '--laranja': '--warn' };
  function aplica() {
    try {
      if (window.parent === window) return;
      const p = window.parent.document.documentElement, cs = window.parent.getComputedStyle(p), r = document.documentElement;
      for (const [k, v] of Object.entries(MAPA)) { const val = cs.getPropertyValue(v).trim(); if (val) r.style.setProperty(k, val); }
      r.dataset.tema = p.dataset.tema || '';
      r.style.colorScheme = (p.dataset.tema === 'escuro') ? 'dark' : 'light';
    } catch (e) { /* fora do WTeX: usa as cores próprias */ }
  }
  aplica();
  try { new window.parent.MutationObserver(aplica).observe(window.parent.document.documentElement, { attributes: true }); } catch (e) { /* sem acesso */ }
  setInterval(aplica, 2500);
})();
