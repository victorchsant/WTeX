/* Editor de Vídeo — máscara em forma: recorta qualquer elemento, imagem ou vídeo (círculo, elipse, retângulo arredondado,
 * triângulo, losango, hexágono, estrela), parada, abrindo na entrada ou fechando na saída. Só o navegador desenha isto. */
(() => {
  'use strict';
  const LR = window.LR;
  const A = () => window.LRapp;
  const FORMAS = ['nenhuma', 'círculo', 'elipse', 'retângulo arredondado', 'triângulo', 'losango', 'hexágono', 'estrela'];
  const PAD = { forma: 'nenhuma', tam: 100, cx: 50, cy: 50, anim: 'parada', dAnim: 1 };
  LR.MASCARA_PAD = PAD;

  const regular = (n, r0, r1) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n, r = r1 && i % 2 ? r1 : r0; return [r * Math.cos(a), r * Math.sin(a)]; });
  const UNIDADE = { 'triângulo': regular(3, 1), 'losango': regular(4, 1), 'hexágono': regular(6, 1), 'estrela': regular(10, 1, 0.45) };

  /** o clip-path de um elemento de w×h no instante tl */
  LR.mascaraCss = (c, tl, w, h) => {
    const m = c.mascara; if (!m || !m.forma || m.forma === 'nenhuma' || !w || !h) return '';
    const p = Object.assign({}, PAD, m), d = Math.max(0.05, +p.dAnim || 1);
    let k = p.tam / 100;
    if (p.anim === 'abrir na entrada') k *= LR.ease(LR.clamp(tl / d, 0, 1));
    else if (p.anim === 'fechar na saída') k *= LR.ease(LR.clamp((c.dur - tl) / d, 0, 1));
    const x = w * p.cx / 100, y = h * p.cy / 100, n = (v) => v.toFixed(1) + 'px', R = Math.min(w, h) / 2 * k;
    if (p.forma === 'círculo') return `circle(${n(R)} at ${n(x)} ${n(y)})`;
    if (p.forma === 'elipse') return `ellipse(${n(w / 2 * k)} ${n(h / 2 * k)} at ${n(x)} ${n(y)})`;
    if (p.forma === 'retângulo arredondado') {
      const a = w * k / 2, b = h * k / 2;
      return `inset(${n(y - b)} ${n(w - x - a)} ${n(h - y - b)} ${n(x - a)} round ${n(Math.min(a, b) * 0.25)})`;
    }
    return 'polygon(' + UNIDADE[p.forma].map(([u, v]) => `${n(x + u * R)} ${n(y + v * R)}`).join(',') + ')';
  };

  LR.blocoMascara = (I, c) => {
    if (!LR.ehVisual(c)) return;
    const det = document.createElement('details'); det.className = 'mascara';
    det.open = !!(c.mascara && c.mascara.forma !== 'nenhuma'); det.innerHTML = '<summary>Máscara (recorte em forma)</summary>';
    const v = () => Object.assign({}, PAD, c.mascara);
    const muda = (chave, valor) => {
      A().snap(); const m = v(); m[chave] = valor;
      if (m.forma === 'nenhuma') delete c.mascara; else c.mascara = m;
      A().setT(window.E.t); A().agendarSalvar();
    };
    const sel = (rotulo, chave, op) => {
      const l = document.createElement('label'); l.textContent = rotulo;
      const s = document.createElement('select'); s.dataset.masc = chave;
      for (const o of op) { const n = document.createElement('option'); n.textContent = o; s.appendChild(n); }
      s.value = v()[chave]; s.onchange = () => { muda(chave, s.value); if (chave === 'forma') A().inspetor(); }; l.appendChild(s); return l;
    };
    const num = (rotulo, chave, passo) => {
      const l = document.createElement('label'); l.textContent = rotulo;
      const i = document.createElement('input'); i.type = 'number'; i.step = passo; i.dataset.masc = chave; i.value = v()[chave];
      i.onchange = () => muda(chave, +i.value || 0); l.appendChild(i); return l;
    };
    det.appendChild(sel('Forma', 'forma', FORMAS));
    if (c.mascara && c.mascara.forma !== 'nenhuma') {
      const g = document.createElement('div'); g.className = 'grade2';
      g.append(num('Tamanho (%)', 'tam', 5), sel('Movimento', 'anim', ['parada', 'abrir na entrada', 'fechar na saída']), num('Centro x (%)', 'cx', 5), num('Centro y (%)', 'cy', 5), num('Tempo do movimento (s)', 'dAnim', 0.25));
      det.appendChild(g);
    }
    I.appendChild(det);
  };
})();
