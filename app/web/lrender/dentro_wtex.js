/* Editor de Vídeo dentro do WTeX: a barra de cima passa a ser a do LRender (nome, menu, projeto, Gravar, Renderizar) e, logo abaixo, as guias dos modos
   do LRender (Apresentação | Editor de Vídeo). "Editor | Código" continuam nessa linha, à direita. Fora do WTeX nada muda. */
(function () {
  'use strict';
  let wtex = null;
  try { if (window.parent !== window && window.parent.WTeX) wtex = window.parent.WTeX; } catch (e) { /* outra origem: fora do WTeX */ }
  const abas = document.getElementById('abas');
  if (!wtex || !abas) return;
  const logo = document.querySelector('#topo .logo'); if (logo) logo.innerHTML = '<b>LR</b>ender';
  const linha = document.createElement('div'); linha.id = 'lr-linha';
  const modos = document.createElement('div'); modos.id = 'lr-modos'; modos.setAttribute('role', 'tablist');
  [['video', '🎞 Apresentação', 'Slides do documento com narração'], ['lrender', '🎬 Editor de Vídeo', 'Animações visuais, narração e render do vídeo']].forEach(([id, rotulo, dica]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.modoLr = id; b.textContent = rotulo; b.title = dica; b.className = id === 'lrender' ? 'on' : '';
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', id === 'lrender');
    b.onclick = () => { if (id !== 'lrender' && wtex.animacao) wtex.animacao.setModo(id); };
    modos.appendChild(b);
  });
  abas.before(linha); linha.appendChild(modos); linha.appendChild(abas);
  try { window.frameElement.dispatchEvent(new window.parent.Event('wtex-editor-pronto')); } catch (e) { /* o evento load do quadro também avisa */ }
})();
