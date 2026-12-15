/* WTeX — mudar a ordem das abas (arquivos e PDFs) arrastando com o mouse. Usa os mesmos eventos de um clique, que funcionam em qualquer janela:
   o "arrastar e soltar" do navegador falha na janela sem a barra do Windows. Esc cancela. */
(function () {
  'use strict';
  const T = window.WTeX;
  const TIPOS = [
    { aba: '#docs-abas .doc-aba', nao: '.dx', chave: e => e.dataset.i, solta: (de, para, antes) => T.reordenaDoc(+de, +para, antes) },
    { aba: '.pg-aba.pg-extra', nao: '.pg-x', chave: e => e.dataset.id, solta: (de, para, antes) => T.reordenaPdf(de, para, antes) }
  ];
  let g = null;          // o arrasto em curso
  const limpa = () => document.querySelectorAll('.arrastando-aba, .alvo-antes, .alvo-depois').forEach(e => e.classList.remove('arrastando-aba', 'alvo-antes', 'alvo-depois'));
  const abas = () => [...document.querySelectorAll(g.tipo.aba)];
  function alvoEm(x, y) {          // a aba sob o mouse (um pouco de folga em cima e embaixo)
    return abas().find(e => { const r = e.getBoundingClientRect(); return x >= r.left && x <= r.right && y >= r.top - 14 && y <= r.bottom + 14; }) || null;
  }
  function fim() { limpa(); document.documentElement.classList.remove('arrastando-abas'); g = null; }
  document.addEventListener('pointerdown', ev => {
    if (ev.button !== 0 || !ev.target.closest) return;
    const tipo = TIPOS.find(t => ev.target.closest(t.aba)); if (!tipo || ev.target.closest(tipo.nao)) return;
    const el = ev.target.closest(tipo.aba);
    g = { tipo, chave: tipo.chave(el), x: ev.clientX, y: ev.clientY, andando: false };
  }, true);
  document.addEventListener('pointermove', ev => {
    if (!g) return;
    if (!(ev.buttons & 1)) { fim(); return; }
    if (!g.andando) { if (Math.abs(ev.clientX - g.x) < 7 && Math.abs(ev.clientY - g.y) < 7) return; g.andando = true; document.documentElement.classList.add('arrastando-abas'); }
    ev.preventDefault(); limpa();          // as abas podem ter sido redesenhadas (salvamento automático): marca de novo a cada movimento
    const origem = abas().find(e => g.tipo.chave(e) === g.chave); if (origem) origem.classList.add('arrastando-aba');
    const alvo = alvoEm(ev.clientX, ev.clientY);
    if (alvo && g.tipo.chave(alvo) !== g.chave) { const r = alvo.getBoundingClientRect(); alvo.classList.add(ev.clientX < r.left + r.width / 2 ? 'alvo-antes' : 'alvo-depois'); }
  }, true);
  document.addEventListener('pointerup', ev => {
    if (!g) return;
    const a = g, alvo = a.andando ? alvoEm(ev.clientX, ev.clientY) : null;
    if (a.andando) {          // o "clique" que vem depois de um arrasto não troca de aba
      const engole = e => { e.stopPropagation(); e.preventDefault(); };
      document.addEventListener('click', engole, { capture: true, once: true }); setTimeout(() => document.removeEventListener('click', engole, true), 0);
    }
    const para = alvo && a.tipo.chave(alvo), antes = alvo ? ev.clientX < alvo.getBoundingClientRect().left + alvo.getBoundingClientRect().width / 2 : false;
    fim();
    if (para !== null && para !== undefined && para !== a.chave) a.tipo.solta(a.chave, para, antes);
  }, true);
  document.addEventListener('pointercancel', fim, true);
  document.addEventListener('keydown', ev => { if (g && g.andando && ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fim(); } }, true);
  document.addEventListener('dragstart', ev => { if (ev.target.closest && ev.target.closest('.doc-aba, .pg-aba')) ev.preventDefault(); }, true);
})();
