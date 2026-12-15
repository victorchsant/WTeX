/* WTeX — barra de cima em janela estreita. Em vez de adivinhar pela largura, mede se os botões CABEM e compacta aos poucos, só o necessário:
   1) "Modo Híbrido" vira "Híbrido";  2) o seletor de áreas mostra só a área atual (clicar nela abre as outras);  3) sai o botão do tema;
   4) sai o botão do modo (Híbrido…);  5) sai o logo;  6) apertam-se os espaços;  7) por último, saem ↶ ↷ (Ctrl+Z e Ctrl+Y). O tema e o modo de edição continuam no menu ☰, que ganha essas opções quando eles saem.
   Com espaço de novo (janela maior ou maximizada), tudo volta. */
(function () {
  'use strict';
  const topo = document.querySelector('.topo'), seg = topo && topo.querySelector('.fmt-seg'), btModo = document.getElementById('bt-modo');
  if (!topo || !seg || !btModo) return;
  const PASSOS = ['t-curto', 't-recolhido', 't-sem-tema', 't-sem-modo', 't-sem-logo', 't-justo', 't-sem-desfaz'];

  /* o texto do botão de modo: o completo é o que o programa escreveu (inclusive traduzido); o curto é ele sem a palavra "Modo" */
  const curtoDe = t => t.replace(/^\s*Modo\s+/i, '').replace(/\s+Mode\s*$/i, '');
  function rotulo(curto) {
    const atual = btModo.textContent;
    if (curtoDe(atual) !== atual) btModo.dataset.cheio = atual;          // o programa acabou de escrever o texto completo
    const cheio = btModo.dataset.cheio || atual;
    const quero = curto ? curtoDe(cheio) : cheio;
    if (atual !== quero) btModo.textContent = quero;
  }

  /** os itens da barra cabem? (a mensagem de situação não conta: ela encolhe; senão a barra mudaria a cada mensagem) */
  function cabe() {
    const e = getComputedStyle(topo), folga = parseFloat(e.columnGap || e.gap) || 0;
    let soma = parseFloat(e.paddingLeft) + parseFloat(e.paddingRight), n = 0;          // na janela sem moldura o padding da direita é o lugar dos botões – □ ×
    for (const el of topo.children) {
      if (el.id === 'status' || el.classList.contains('grow')) continue;
      const s = getComputedStyle(el);
      if (s.display === 'none' || s.position === 'absolute' || s.position === 'fixed') continue;
      soma += el.getBoundingClientRect().width + parseFloat(s.marginLeft) + parseFloat(s.marginRight); n++;
    }
    return soma + Math.max(0, n - 1) * folga <= topo.clientWidth + 0.5;
  }

  /* o que decide o espaço, sem medir nada: largura, área, estilo e o que cada botão mostra. Há textos reescritos iguais de tempos em tempos
     (o ícone do tema, a cada 1,5 s): sem esta comparação a barra seria refeita à toa o tempo todo */
  function retrato() {
    const itens = [...topo.children].filter(el => el.id !== 'status').map(el => [el.id || el.tagName, el.hidden, el === btModo ? (btModo.dataset.cheio || '') : el === seg ? '' : el.textContent].join(':'));
    return [topo.clientWidth, document.body.dataset.fmt, document.documentElement.className, document.documentElement.dataset.estilo, btModo.classList.contains('on'), ...itens].join('|');
  }

  let marcado = 0, anterior = '', forcar = true;
  function ajusta() {
    marcado = 0;
    if (!topo.clientWidth) { forcar = true; return; }          // barra escondida
    if (curtoDe(btModo.textContent) !== btModo.textContent) btModo.dataset.cheio = btModo.textContent;
    const agora = retrato();
    const reescrito = topo.classList.contains('t-curto') && curtoDe(btModo.textContent) !== btModo.textContent;          // o programa devolveu o texto completo
    if (!forcar && !reescrito && agora === anterior) { obs.takeRecords(); return; }
    forcar = false;
    topo.classList.remove(...PASSOS); rotulo(false);
    for (const p of PASSOS) {
      if (cabe()) break;
      topo.classList.add(p);
      if (p === 't-curto') rotulo(true);
    }
    if (!topo.classList.contains('t-recolhido')) fechaLista();
    const dica = topo.classList.contains('t-recolhido') ? 'Área atual. Clique para ver as outras' : '';
    if (seg.title !== dica) seg.title = dica;
    anterior = retrato();
    obs.takeRecords();          // as mudanças feitas aqui não pedem outro ajuste
  }
  const pede = () => { if (!marcado) marcado = requestAnimationFrame(ajusta); };

  /* ---- a lista das áreas, quando o seletor está recolhido ---- */
  let lista = null;
  function fechaLista() {
    if (!lista) return;
    lista.remove(); lista = null; seg.classList.remove('aberto');
    document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', tecla, true); window.removeEventListener('blur', fechaLista);
  }
  const fora = ev => { if (lista && !lista.contains(ev.target) && !seg.contains(ev.target)) fechaLista(); };
  const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fechaLista(); } };
  function abreLista() {
    lista = document.createElement('div'); lista.className = 'ctxmenu areas-menu'; lista.setAttribute('role', 'menu');
    for (const b of seg.querySelectorAll('button[data-fmt]')) {
      const i = document.createElement('button'); i.type = 'button'; i.className = 'cm-i' + (b.classList.contains('on') ? ' on' : ''); i.setAttribute('role', 'menuitem');
      i.textContent = b.textContent; i.title = b.title; i.dataset.area = b.dataset.fmt;
      i.onclick = () => { const atual = b.classList.contains('on'); fechaLista(); if (!atual) b.click(); };          // quem troca de área continua sendo o botão de sempre
      lista.appendChild(i);
    }
    document.body.appendChild(lista); seg.classList.add('aberto');
    const r = seg.getBoundingClientRect();
    lista.style.left = Math.max(8, Math.min(r.left, innerWidth - lista.offsetWidth - 8)) + 'px'; lista.style.top = (r.bottom + 4) + 'px';
    document.addEventListener('pointerdown', fora, true); document.addEventListener('keydown', tecla, true); window.addEventListener('blur', fechaLista);          // clicar dentro da Biblioteca (um quadro) também fecha
  }
  seg.addEventListener('click', ev => {
    if (!topo.classList.contains('t-recolhido') || !ev.target.closest('button[data-fmt]')) return;
    if (!ev.isTrusted && !ev.target.closest('button.on')) return;          // o clique que a própria lista dá no botão escondido segue o caminho normal
    if (ev.target.closest('button.on')) { ev.stopPropagation(); if (lista) fechaLista(); else abreLista(); }
  }, true);

  const obs = new MutationObserver(pede);
  obs.observe(topo, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'hidden'] });
  obs.observe(document.body, { attributes: true, attributeFilter: ['data-fmt', 'class'] });
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'data-estilo'] });
  if (window.ResizeObserver) new ResizeObserver(pede).observe(topo);
  window.addEventListener('resize', () => { fechaLista(); pede(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { forcar = true; pede(); });          // a fonte muda as larguras
  ajusta();
})();
