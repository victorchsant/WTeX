/* WTeX — campo de código das janelas de edição (fórmula, ficha de código, editor de código do bloco): coloração de sintaxe por trás do textarea,
   com a mesma paleta e fonte escolhidas em "Aa ▾" da guia TeX. O destaque dos pares { ( [ vem de pares.js (camada .cw-par ou .ed-hl). */
(function () {
  'use strict';
  const T = window.WTeX, SX = window.TexSintaxe;
  const ligada = () => T.opc.codSintaxe !== false;
  /** liga o campo: sem opções, cria a caixa (.cw-wrap) com as camadas de cor e de pares atrás do textarea; com `sx`, usa a camada de cor já existente (editor de bloco) */
  function liga(ta, op) {
    if (ta._cw) return ta._cw;
    op = op || {};
    let sx = op.sx;
    if (!sx) {
      const caixa = document.createElement('div'); caixa.className = 'cw-wrap';
      ta.before(caixa);
      sx = document.createElement('pre'); sx.className = 'cw-sx'; sx.setAttribute('aria-hidden', 'true');
      const par = document.createElement('pre'); par.className = 'cw-par'; par.setAttribute('aria-hidden', 'true');
      caixa.append(sx, par, ta);
    }
    ta.classList.add('cw-ta');
    const atualiza = () => {
      if (!ligada()) { if (sx.innerHTML) sx.innerHTML = ''; return; }
      const v = ta.value;
      sx.innerHTML = SX.html(v, SX.tokens(v, { matematica: !!op.matematica }), 0, v.length) + '\n ';
      sx.scrollTop = ta.scrollTop; sx.scrollLeft = ta.scrollLeft;
    };
    ta.addEventListener('input', atualiza);
    ta.addEventListener('scroll', () => { sx.scrollTop = ta.scrollTop; sx.scrollLeft = ta.scrollLeft; });
    ta._cw = { atualiza, matematica: !!op.matematica };
    atualiza();
    return ta._cw;
  }
  /** depois de mudar paleta/fonte/ligar-desligar: todas as janelas abertas acompanham */
  function atualizaTodos() { document.querySelectorAll('.cw-ta').forEach(t => { if (t._cw) t._cw.atualiza(); }); }

  /* ---- medidas num campo com QUEBRA AUTOMÁTICA de linha (a guia TeX): uma linha do código pode ocupar várias linhas na tela, então "linha × altura da linha" não vale */
  const COPIA = ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'letterSpacing', 'wordSpacing', 'lineHeight', 'tabSize', 'textTransform', 'textIndent', 'whiteSpace', 'wordWrap', 'overflowWrap', 'wordBreak', 'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'];
  /** altura (px, no conteúdo rolável) do ponto `off` (posição no texto): espelho invisível com o mesmo texto, fonte e largura */
  function yDoOffset(ta, off) {
    if (ta._yDoOffset) return ta._yDoOffset(off);          // CodeMirror: ele mesmo sabe as alturas
    const pai = ta.parentElement, cs = getComputedStyle(ta), esp = document.createElement('div');
    COPIA.forEach(p => { esp.style[p] = cs[p]; });
    Object.assign(esp.style, { position: 'absolute', visibility: 'hidden', left: '0', top: '0', width: ta.clientWidth + 'px', boxSizing: 'border-box', height: 'auto', overflow: 'hidden', pointerEvents: 'none', border: '0' });
    esp.textContent = ta.value.slice(0, off);
    const marca = document.createElement('span'); marca.textContent = '​'; esp.appendChild(marca); pai.appendChild(esp);
    const y = marca.offsetTop; esp.remove(); return y;
  }
  /** mapa EXATO: altura do começo de cada linha do código (a tela quebra as linhas compridas, então linha × altura não vale nem uma média serve).
      Uma medição só do texto todo, guardada até o texto, a largura ou a fonte mudarem. */
  const mapas = new WeakMap();
  function mapaLinhas(ta) {
    if (ta._yDaLinha) { const n = ta.value.split('\n').length; return { chave: '', v: ta.value, ys: Array.from({ length: n }, (_, i) => ta._yDaLinha(i + 1)), total: ta.scrollHeight }; }
    const v = ta.value, cs = getComputedStyle(ta), chave = ta.clientWidth + '|' + cs.fontFamily + '|' + cs.fontSize + '|' + cs.lineHeight + '|' + cs.letterSpacing + '|' + cs.tabSize;
    const c = mapas.get(ta); if (c && c.chave === chave && c.v === v) return c;
    if (!ta.clientWidth) {          // campo escondido (largura 0): não dá para medir a quebra; estimativa simples, sem guardar
      const lh = parseFloat(cs.lineHeight) || 18.85, n = v.split('\n').length; return { chave: '', v, ys: Array.from({ length: n }, (_, i) => i * lh), total: n * lh };
    }
    const pai = ta.parentElement, esp = document.createElement('div');
    COPIA.forEach(p => { esp.style[p] = cs[p]; });
    Object.assign(esp.style, { position: 'absolute', visibility: 'hidden', left: '0', top: '0', width: ta.clientWidth + 'px', boxSizing: 'border-box', height: 'auto', overflow: 'hidden', pointerEvents: 'none', border: '0' });
    const linhas = v.split('\n'), frag = document.createDocumentFragment();
    for (const l of linhas) { const d = document.createElement('div'); d.textContent = l || '\u200b'; frag.appendChild(d); }
    esp.appendChild(frag); pai.appendChild(esp);
    const ys = new Array(linhas.length), fi = esp.children;
    for (let i = 0; i < linhas.length; i++) ys[i] = fi[i].offsetTop;
    const total = esp.scrollHeight; esp.remove();
    const o = { chave, v, ys, total }; mapas.set(ta, o); return o;
  }
  /** altura do começo da linha `linha` (1…) do código */
  function yDaLinha(ta, linha) {
    if (ta._yDaLinha) return ta._yDaLinha(linha);
    const m = mapaLinhas(ta); return m.ys[Math.max(0, Math.min(m.ys.length - 1, linha - 1))];
  }
  /** linha do código (1…) que está na altura y do conteúdo rolável */
  function linhaDoY(ta, y) {
    if (ta._linhaDoY) return ta._linhaDoY(y);
    const ys = mapaLinhas(ta).ys; let lo = 0, hi = ys.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (ys[mid] <= y) lo = mid; else hi = mid - 1; }
    return lo + 1;
  }
  /** quantas linhas da tela cada linha do código ocupa, em média (≥ 1): para estimar quais linhas do código estão à vista sem medir tudo */
  function fatorQuebra(ta) {
    const lh = parseFloat(getComputedStyle(ta).lineHeight) || 18.85, v = ta.value; let n = 1; for (let k = v.indexOf('\n'); k >= 0; k = v.indexOf('\n', k + 1)) n++;
    return Math.max(1, (ta.scrollHeight - 16) / lh / n);
  }
  T.campoCodigo = { liga, atualizaTodos, yDoOffset, yDaLinha, linhaDoY, mapaLinhas, fatorQuebra };
})();
