/* LRender no WTeX — painéis redimensionáveis: lateral esquerda (Elementos/Camadas/Narração), inspetor da direita, altura da linha do tempo e largura dos rótulos
   das trilhas. Arraste as divisórias; duplo clique restaura o tamanho original. Os tamanhos ficam guardados. */
(function () {
  'use strict';
  const CH = 'wtex_lr_layout', PAD = { esq: 300, dir: 320, tl: 290, rot: 118 };
  const L = (() => { try { return Object.assign({}, PAD, JSON.parse(localStorage.getItem(CH) || '{}')); } catch (e) { return Object.assign({}, PAD); } })();
  const guarda = () => { try { localStorage.setItem(CH, JSON.stringify(L)); } catch (e) { /* sem armazenamento */ } };
  const $ = s => document.querySelector(s);
  const esq = $('#esq'), dir = $('#dir'), tl = $('#tl'), rot = $('#tl-rotulos'), centro = $('#centro');
  if (!esq || !dir || !tl || !centro) return;
  const aplica = () => { esq.style.width = L.esq + 'px'; dir.style.width = L.dir + 'px'; tl.style.height = L.tl + 'px'; if (rot) { rot.style.width = L.rot + 'px'; } window.dispatchEvent(new Event('resize')); };
  const lim = (v, a, b) => Math.max(a, Math.min(b, v));
  /** cria a divisória e liga o arraste: eixo 'x' ou 'y'; sinal = +1 (cresce arrastando para a direita/baixo) ou −1 */
  function divisoria(chave, eixo, sinal, min, max, classe) {
    const d = document.createElement('div'); d.className = 'lr-div ' + (eixo === 'x' ? 'lr-dv' : 'lr-dh') + ' ' + (classe || ''); d.title = 'Arraste para ajustar o tamanho (duplo clique restaura)';
    d.addEventListener('pointerdown', ev => {
      ev.preventDefault(); d.setPointerCapture(ev.pointerId); d.classList.add('on'); const p0 = eixo === 'x' ? ev.clientX : ev.clientY, v0 = L[chave];
      const mv = e => { L[chave] = lim(v0 + sinal * ((eixo === 'x' ? e.clientX : e.clientY) - p0), min, max); aplica(); };
      const up = () => { d.classList.remove('on'); d.removeEventListener('pointermove', mv); d.removeEventListener('pointerup', up); guarda(); };
      d.addEventListener('pointermove', mv); d.addEventListener('pointerup', up);
    });
    d.addEventListener('dblclick', () => { L[chave] = PAD[chave]; aplica(); guarda(); });
    return d;
  }
  esq.after(divisoria('esq', 'x', +1, 180, 620));
  dir.before(divisoria('dir', 'x', -1, 200, 640));
  tl.before(divisoria('tl', 'y', -1, 110, 640));
  if (rot) rot.after(divisoria('rot', 'x', +1, 70, 320, 'lr-dv-rot'));
  aplica();
})();
