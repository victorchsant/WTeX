/* LRender — biblioteca de elementos (matemática, texto, mídia).
 * Cada elemento é uma FUNÇÃO PURA DO TEMPO LOCAL: quadro(estado, tl, clipe) desenha o que deve aparecer em tl
 * segundos depois do início do clipe. A prévia do editor e o render em HTML usam exatamente este código.
 * Para o modo Manim, lrender/manim_gen.py tem o equivalente de cada elemento marcado com manim:true.
 */
(function () {
  const LR = (window.LR = window.LR || {});
  const NS = 'http://www.w3.org/2000/svg';

  LR.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  LR.prog = (tl, a, b) => LR.clamp((tl - a) / Math.max(1e-6, b - a), 0, 1);
  LR.ease = (t) => { t = LR.clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  LR.S = (tag, attrs, pai) => {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs || {}) e.setAttribute(k, attrs[k]);
    if (pai) pai.appendChild(e);
    return e;
  };
  LR.H = (tag, css, pai, txt) => {
    const e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (txt != null) e.textContent = txt;
    if (pai) pai.appendChild(e);
    return e;
  };

  /* "sin(x)*x^2 + ln(x)" -> função JS. Aceita ^, ln, sen, tg, pi, e. */
  LR.fn = (expr) => {
    let s = String(expr == null ? '0' : expr)
      .replace(/\^/g, '**').replace(/\bln\b/g, 'log').replace(/\bsen\b/g, 'sin').replace(/\btg\b/g, 'tan')
      .replace(/\bpi\b/gi, 'PI').replace(/\be\b/g, 'E');
    try {
      const f = new Function('x', 'with(Math){ return (' + s + '); }');
      f(0);
      return (x) => { try { const v = f(x); return typeof v === 'number' ? v : NaN; } catch (e) { return NaN; } };
    } catch (e) { return () => NaN; }
  };

  LR.tex = (el, latex, display) => {
    try { window.katex.render(String(latex), el, { displayMode: display !== false, throwOnError: false }); }
    catch (e) { el.textContent = latex; }
  };

  /* ---------------- registro ---------------- */
  LR.registro = {};
  LR.ordem = [];
  LR.registrar = (d) => { LR.registro[d.id] = d; LR.ordem.push(d.id); };

  /* ---------------- gráfico base (eixos com a MESMA escala em x e y) ---------------- */
  LR.grafico = (el, p) => {
    const S = LR.S;
    const larg = +p.larg || 900, xs = p.xmax - p.xmin, ys = p.ymax - p.ymin;
    const unit = larg / xs, h = unit * ys, pad = 28, W = larg + 2 * pad, H = h + 2 * pad;
    const svg = S('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}` });
    svg.style.overflow = 'visible';
    const X = (x) => pad + (x - p.xmin) * unit, Y = (y) => pad + (p.ymax - y) * unit;
    const id = 'clip' + Math.random().toString(36).slice(2, 8);
    const cp = S('clipPath', { id }, S('defs', {}, svg));
    S('rect', { x: pad, y: pad, width: larg, height: h }, cp);
    const eixoCor = p.corEixo || '#7d8aa3';
    const y0 = LR.clamp(0, p.ymin, p.ymax), x0 = LR.clamp(0, p.xmin, p.xmax);
    // marcas
    const passo = (() => { for (const s of [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50]) if (s * unit >= 46) return s; return 100; })();
    const fmt = (v) => (Math.abs(v) < 1e-9 ? '0' : String(+v.toFixed(2)));
    if (p.grade === 'sim') {
      const gc = p.corGrade || '#24304d';
      for (let v = Math.ceil(p.xmin / passo) * passo; v <= p.xmax + 1e-9; v += passo) S('line', { x1: X(v), x2: X(v), y1: Y(p.ymin), y2: Y(p.ymax), stroke: gc, 'stroke-width': 1.6 }, svg);
      for (let v = Math.ceil(p.ymin / passo) * passo; v <= p.ymax + 1e-9; v += passo) S('line', { y1: Y(v), y2: Y(v), x1: X(p.xmin), x2: X(p.xmax), stroke: gc, 'stroke-width': 1.6 }, svg);
    }
    for (let v = Math.ceil(p.xmin / passo) * passo; v <= p.xmax + 1e-9; v += passo) {
      if (Math.abs(v) < 1e-9) continue;
      S('line', { x1: X(v), x2: X(v), y1: Y(y0) - 5, y2: Y(y0) + 5, stroke: eixoCor, 'stroke-width': 2 }, svg);
      const t = S('text', { x: X(v), y: Y(y0) + 24, fill: eixoCor, 'font-size': 15, 'text-anchor': 'middle' }, svg); t.textContent = fmt(v);
    }
    for (let v = Math.ceil(p.ymin / passo) * passo; v <= p.ymax + 1e-9; v += passo) {
      if (Math.abs(v) < 1e-9) continue;
      S('line', { y1: Y(v), y2: Y(v), x1: X(x0) - 5, x2: X(x0) + 5, stroke: eixoCor, 'stroke-width': 2 }, svg);
      const t = S('text', { x: X(x0) - 10, y: Y(v) + 5, fill: eixoCor, 'font-size': 15, 'text-anchor': 'end' }, svg); t.textContent = fmt(v);
    }
    S('line', { x1: X(p.xmin), x2: X(p.xmax), y1: Y(y0), y2: Y(y0), stroke: eixoCor, 'stroke-width': 2.5 }, svg);
    S('line', { x1: X(x0), x2: X(x0), y1: Y(p.ymin), y2: Y(p.ymax), stroke: eixoCor, 'stroke-width': 2.5 }, svg);
    if (p.rotx) { const t = S('text', { x: X(p.xmax) - 6, y: Y(y0) - 12, fill: eixoCor, 'font-size': 22, 'font-style': 'italic', 'text-anchor': 'end' }, svg); t.textContent = p.rotx; }
    if (p.roty) { const t = S('text', { x: X(x0) + 12, y: Y(p.ymax) + 20, fill: eixoCor, 'font-size': 22, 'font-style': 'italic' }, svg); t.textContent = p.roty; }
    const gC = S('g', { 'clip-path': `url(#${id})` }, svg);
    if (p.semEixos) [...svg.children].forEach((ch) => { if (ch.tagName !== 'defs' && ch !== gC) ch.remove(); });
    el.appendChild(svg);
    return { svg, gC, X, Y, unit, W, H, larg, h, pad, f: LR.fn(p.f), p };
  };
  /* caminho da função entre a e a+(b-a)*frac */
  LR.caminho = (G, a, b, frac) => {
    const n = Math.max(240, Math.round(G.larg / 2)), top = a + (b - a) * frac, lim = (G.p.ymax - G.p.ymin) * 40;
    let d = '', pen = false, ant = 0;
    for (let i = 0; i <= n; i++) {
      const x = a + (top - a) * (i / n), y = G.f(x);
      if (!isFinite(y) || Math.abs(y) > lim) { pen = false; continue; }
      if (pen && ((ant > G.p.ymax && y < G.p.ymin) || (ant < G.p.ymin && y > G.p.ymax))) pen = false;          // assíntota: passou de um lado de fora ao outro; não liga com um risco vertical
      ant = y;
      d += (pen ? 'L' : 'M') + G.X(x).toFixed(1) + ' ' + G.Y(y).toFixed(1);
      pen = true;
    }
    return d;
  };
  LR.rotuloGrafico = (el, p) => {
    if (!p.rotulo) return null;
    const d = LR.H('div', `color:${p.cor || '#4aa3ff'};font-size:34px;margin-bottom:6px;text-align:center`, el);
    LR.tex(d, p.rotulo, false);
    return d;
  };
  const colunaGrafico = (el) => { el.style.flexDirection = 'column'; };
  const leitura = (el) => LR.H('div', "margin-top:10px;color:#cfd8ea;font:600 26px 'Consolas','Courier New',monospace;text-align:center;min-height:34px", el);

  const GRAF = [
    { k: 'f', r: 'f(x) =', t: 'txt' }, { k: 'xmin', r: 'x mín', t: 'num', step: 0.5 }, { k: 'xmax', r: 'x máx', t: 'num', step: 0.5 },
    { k: 'ymin', r: 'y mín', t: 'num', step: 0.5 }, { k: 'ymax', r: 'y máx', t: 'num', step: 0.5 },
    { k: 'larg', r: 'Largura (px)', t: 'num', step: 20, min: 200, max: 1800 },
    { k: 'cor', r: 'Cor da curva', t: 'cor' }, { k: 'rotulo', r: 'Rótulo (LaTeX)', t: 'txt' },
  ];
  const GRAF_PAD = { f: 'sin(x)', xmin: -6.3, xmax: 6.3, ymin: -2, ymax: 2, larg: 900, cor: '#4aa3ff', rotulo: 'f(x)=\\operatorname{sen}x' };

  /* ---------------- FÓRMULA ---------------- */
  LR.registrar({
    id: 'formula', nome: 'Fórmula', grupo: 'Texto e fórmulas', icone: '∑', dur: 4, manim: true,
    padrao: { latex: 'e^{i\\pi}+1=0', tam: 96, cor: '#e8f0ff', anim: 'escrever' },
    campos: [{ k: 'latex', r: 'LaTeX', t: 'area' }, { k: 'tam', r: 'Tamanho (px)', t: 'num', step: 4, min: 12, max: 400 },
      { k: 'cor', r: 'Cor', t: 'cor' }, { k: 'anim', r: 'Entrada', t: 'sel', op: ['nenhuma', 'aparecer', 'escrever'] }],
    montar(el, c) {
      const d = LR.H('div', `font-size:${c.params.tam}px;color:${c.params.cor};white-space:nowrap`, el);
      LR.tex(d, c.params.latex, true);
      return { d };
    },
    quadro(st, tl, c) {
      const ta = Math.min(1.2, 0.4 * c.dur), a = c.params.anim;
      if (a === 'aparecer') st.d.style.opacity = LR.ease(LR.prog(tl, 0, ta));
      else if (a === 'escrever') { const p = LR.ease(LR.prog(tl, 0, ta * 1.5)); st.d.style.opacity = Math.min(1, p * 4); st.d.style.clipPath = `inset(-10% ${(1 - p) * 100}% -10% -2%)`; }
      else { st.d.style.opacity = 1; st.d.style.clipPath = 'none'; }
    },
  });

  /* ---------------- TEXTO ---------------- */
  /* fontes do elemento Texto: as que vêm com o Windows (o Manim usa o mesmo nome; manim_gen.py tem a mesma lista) */
  const FONTES = { 'Segoe UI': "'Segoe UI',Arial,sans-serif", 'Arial': 'Arial,sans-serif', 'Verdana': 'Verdana,sans-serif', 'Georgia': 'Georgia,serif',
    'Times New Roman': "'Times New Roman',serif", 'Cambria': 'Cambria,serif', 'Consolas': "Consolas,'Courier New',monospace", 'Segoe Print': "'Segoe Print',cursive",
    'Bahnschrift': "'LR Bahnschrift','Bahnschrift',sans-serif" };
  /* a Bahnschrift é variável: carregada do ARQUIVO o navegador desenha qualquer peso intermediário (pelo nome do sistema só há degraus) */
  if (typeof document !== 'undefined' && document.head) document.head.appendChild(document.createElement('style')).textContent = "@font-face{font-family:'LR Bahnschrift';src:url(/lr/fonte/bahnschrift.ttf);font-weight:300 700}";
  const PESOS = { seminegrito: 600, normal: 400, negrito: 700 };

  LR.registrar({
    id: 'texto', nome: 'Texto', grupo: 'Texto e fórmulas', icone: 'T', dur: 4, manim: true,
    padrao: { texto: 'Título da cena', tam: 72, cor: '#e8f0ff', larg: 1400, anim: 'aparecer', fonte: 'Segoe UI', peso: 'seminegrito' },
    campos: [{ k: 'texto', r: 'Texto', t: 'area' }, { k: 'tam', r: 'Tamanho (px)', t: 'num', step: 4, min: 12, max: 300 },
      { k: 'fonte', r: 'Fonte', t: 'sel', op: Object.keys(FONTES) }, { k: 'peso', r: 'Peso', t: 'sel', op: Object.keys(PESOS) },
      { k: 'pesoFim', r: 'Peso final, 100 a 900 (0 = não muda; suave na Bahnschrift)', t: 'num', step: 50, min: 0, max: 900, pad: 0, rec: true },
      { k: 'pesoRitmo', r: 'Mudança do peso', t: 'sel', op: ['uma vez', 'ida e volta'], se: (p) => +p.pesoFim > 0 },
      { k: 'cor', r: 'Cor', t: 'cor' }, { k: 'larg', r: 'Largura máx. (px)', t: 'num', step: 50, min: 200, max: 1900 },
      { k: 'anim', r: 'Entrada', t: 'sel', op: ['nenhuma', 'aparecer', 'maquina', 'desfoque por letra', 'brilho passando'] }],
    montar(el, c) {
      const p = c.params;
      const d = LR.H('div', `font:${PESOS[p.peso] || 600} ${p.tam}px ${FONTES[p.fonte] || FONTES['Segoe UI']};color:${p.cor};text-align:center;max-width:${p.larg}px;white-space:pre-wrap;line-height:1.25`, el);
      d.textContent = p.texto;
      let letras = null;
      if (p.anim === 'desfoque por letra') {          // cada letra vira uma peça; as palavras não se partem na quebra de linha
        d.textContent = ''; letras = [];
        for (const parte of String(p.texto).split(/(\s+)/)) {
          if (!parte) continue;
          if (/^\s+$/.test(parte)) { d.appendChild(document.createTextNode(parte)); continue; }
          const palavra = LR.H('span', 'display:inline-block;white-space:nowrap', d);
          for (const ch of Array.from(parte)) { const s = LR.H('span', 'display:inline-block', palavra); s.textContent = ch; letras.push(s); }
        }
      }
      return { d, texto: String(p.texto), letras };
    },
    quadro(st, tl, c) {
      const ta = Math.min(1, 0.4 * c.dur), a = c.params.anim;
      if (a === 'maquina') {
        const n = Math.floor(st.texto.length * LR.prog(tl, 0, Math.min(2.5, 0.6 * c.dur)));
        st.d.textContent = st.texto.slice(0, n);
        st.d.style.opacity = 1;
      } else if (a === 'desfoque por letra' && st.letras) {
        const n = st.letras.length, total = Math.min(2.4, 0.6 * c.dur), cada = Math.min(0.6, total * 0.6);
        st.d.style.opacity = 1;
        st.letras.forEach((s, i) => {          // cada letra entra em foco um pouco depois da anterior
          const q = LR.ease(LR.prog(tl, (i / Math.max(1, n - 1)) * (total - cada), (i / Math.max(1, n - 1)) * (total - cada) + cada));
          s.style.opacity = q; s.style.filter = q < 0.999 ? `blur(${((1 - q) * c.params.tam * 0.2).toFixed(2)}px)` : 'none'; s.style.transform = q < 0.999 ? `translateY(${((1 - q) * 0.22).toFixed(3)}em)` : 'none';
        });
      } else if (a === 'brilho passando') {          // um reflexo claro atravessa as letras, repetindo
        const fase = (tl % 2.6) / 2.6, pos = -30 + 160 * LR.ease(LR.clamp(fase / 0.7, 0, 1)), cor = c.params.cor;
        st.d.textContent = st.texto;
        st.d.style.backgroundImage = `linear-gradient(105deg, ${cor} ${pos - 18}%, #ffffff ${pos}%, ${cor} ${pos + 18}%)`;
        st.d.style.webkitBackgroundClip = 'text'; st.d.style.backgroundClip = 'text'; st.d.style.color = 'transparent';
        st.d.style.opacity = LR.ease(LR.prog(tl, 0, Math.min(0.6, 0.2 * c.dur)));
      } else { st.d.textContent = st.texto; st.d.style.opacity = a === 'aparecer' ? LR.ease(LR.prog(tl, 0, ta)) : 1; }
      if (+c.params.pesoFim > 0) {          // peso animado: do "Peso" até o peso final
        const w0 = PESOS[c.params.peso] || 600, w1 = LR.clamp(+c.params.pesoFim, 100, 900);
        const u = c.params.pesoRitmo === 'ida e volta' ? (1 - Math.cos(Math.PI * tl)) / 2 : LR.ease(LR.prog(tl, 0, 0.8 * c.dur));
        st.d.style.fontWeight = (w0 + (w1 - w0) * u).toFixed(1);
      }
    },
  });

  /* ---------------- PASSOS DE EQUAÇÃO ---------------- */
  LR.registrar({
    id: 'passos', nome: 'Passos de equação', grupo: 'Texto e fórmulas', icone: '≡', dur: 8, manim: true,
    padrao: { linhas: 'x^2-5x+6=0\n(x-2)(x-3)=0\nx=2 \\ \\text{ou} \\ x=3', tam: 72, cor: '#e8f0ff', destaque: '#ff9a3c' },
    campos: [{ k: 'linhas', r: 'Uma linha LaTeX por passo', t: 'area' }, { k: 'tam', r: 'Tamanho (px)', t: 'num', step: 4, min: 20, max: 200 },
      { k: 'cor', r: 'Cor', t: 'cor' }, { k: 'destaque', r: 'Cor do último passo', t: 'cor' }],
    montar(el, c) {
      el.style.flexDirection = 'column';
      const ls = String(c.params.linhas).split('\n').filter((s) => s.trim());
      const ds = ls.map((s) => { const d = LR.H('div', `font-size:${c.params.tam}px;margin:6px 0;white-space:nowrap`, el); LR.tex(d, s, true); return d; });
      return { ds };
    },
    quadro(st, tl, c) {
      const n = st.ds.length, janela = 0.85 * c.dur, atual = Math.min(n - 1, Math.floor(tl / (janela / n)));
      st.ds.forEach((d, i) => {
        const ini = (i / n) * janela, p = LR.ease(LR.prog(tl, ini, ini + 0.5));
        d.style.opacity = p;
        d.style.transform = `translateY(${(1 - p) * 18}px)`;
        d.style.color = i === atual ? c.params.destaque : c.params.cor;
      });
    },
  });

  /* ---------------- TRANSFORMAÇÃO DE FÓRMULA ---------------- */
  LR.registrar({
    id: 'transformar', nome: 'Transformar fórmula', grupo: 'Texto e fórmulas', icone: '⇄', dur: 5, manim: true,
    padrao: { a: '(a+b)^2', b: 'a^2+2ab+b^2', tam: 110, cor: '#e8f0ff' },
    campos: [{ k: 'a', r: 'Fórmula inicial', t: 'area' }, { k: 'b', r: 'Fórmula final', t: 'area' },
      { k: 'tam', r: 'Tamanho (px)', t: 'num', step: 4, min: 20, max: 300 }, { k: 'cor', r: 'Cor', t: 'cor' }],
    montar(el, c) {
      const mk = (s) => { const d = LR.H('div', `position:absolute;font-size:${c.params.tam}px;color:${c.params.cor};white-space:nowrap`, el); LR.tex(d, s, true); return d; };
      return { a: mk(c.params.a), b: mk(c.params.b) };
    },
    quadro(st, tl, c) {
      const ta = Math.min(1, 0.3 * c.dur), p = LR.ease(LR.prog(tl, 0.3 * c.dur, 0.3 * c.dur + 0.6 * Math.min(c.dur, 3)));
      st.a.style.opacity = Math.min(LR.ease(LR.prog(tl, 0, ta)), 1 - p);
      st.a.style.transform = `scale(${1 - 0.15 * p})`;
      st.b.style.opacity = p;
      st.b.style.transform = `scale(${0.85 + 0.15 * p})`;
    },
  });

  /* ---------------- CONTADOR ---------------- */
  LR.registrar({
    id: 'contador', nome: 'Contador animado', grupo: 'Texto e fórmulas', icone: '№', dur: 4, manim: true,
    padrao: { prefixo: 'n =', de: 0, ate: 100, casas: 0, tam: 110, cor: '#e8f0ff' },
    campos: [{ k: 'prefixo', r: 'Prefixo (LaTeX)', t: 'txt' }, { k: 'de', r: 'De', t: 'num', step: 1 }, { k: 'ate', r: 'Até', t: 'num', step: 1 },
      { k: 'casas', r: 'Casas decimais', t: 'num', step: 1, min: 0, max: 6 }, { k: 'tam', r: 'Tamanho (px)', t: 'num', step: 4, min: 20, max: 300 },
      { k: 'cor', r: 'Cor', t: 'cor' }],
    montar(el, c) {
      const box = LR.H('div', `display:flex;align-items:baseline;gap:24px;font-size:${c.params.tam}px;color:${c.params.cor}`, el);
      const pre = LR.H('div', '', box); LR.tex(pre, c.params.prefixo, false);
      const v = LR.H('div', "font-family:'Consolas','Courier New',monospace;font-weight:700;min-width:5ch;text-align:left", box);
      return { v };
    },
    quadro(st, tl, c) {
      const p = c.params, k = LR.ease(LR.prog(tl, 0.05 * c.dur, 0.9 * c.dur));
      st.v.textContent = (+p.de + (+p.ate - +p.de) * k).toFixed(+p.casas);
    },
  });

  /* ---------------- GRÁFICO: TRAÇAR FUNÇÃO ---------------- */
  LR.registrar({
    id: 'curva', nome: 'Traçar uma função', grupo: 'Gráficos animados', icone: '📈', dur: 4, manim: true,
    padrao: { ...GRAF_PAD }, campos: GRAF,
    montar(el, c) {
      colunaGrafico(el); LR.rotuloGrafico(el, c.params);
      const G = LR.grafico(el, c.params);
      const path = LR.S('path', { fill: 'none', stroke: c.params.cor, 'stroke-width': 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, G.gC);
      return { G, path };
    },
    quadro(st, tl, c) {
      const p = LR.ease(LR.prog(tl, 0.05 * c.dur, 0.75 * c.dur));
      st.path.setAttribute('d', LR.caminho(st.G, c.params.xmin, c.params.xmax, p));
    },
  });

  /* ---------------- GRÁFICO: PONTO PERCORRENDO A CURVA ---------------- */
  LR.registrar({
    id: 'ponto', nome: 'Ponto percorrendo a curva', grupo: 'Gráficos animados', icone: '●', dur: 5, manim: true,
    padrao: { ...GRAF_PAD, a: -6, b: 6, destaque: '#ff9a3c' },
    campos: [...GRAF, { k: 'a', r: 'x inicial', t: 'num', step: 0.5 }, { k: 'b', r: 'x final', t: 'num', step: 0.5 }, { k: 'destaque', r: 'Cor do ponto', t: 'cor' }],
    montar(el, c) {
      colunaGrafico(el); LR.rotuloGrafico(el, c.params);
      const G = LR.grafico(el, c.params), S = LR.S;
      S('path', { d: LR.caminho(G, c.params.xmin, c.params.xmax, 1), fill: 'none', stroke: c.params.cor, 'stroke-width': 6, opacity: 0.9 }, G.gC);
      const gu = S('g', {}, G.gC);
      const v = S('line', { stroke: c.params.destaque, 'stroke-width': 2.5, 'stroke-dasharray': '8 7' }, gu);
      const hh = S('line', { stroke: c.params.destaque, 'stroke-width': 2.5, 'stroke-dasharray': '8 7' }, gu);
      const dot = S('circle', { r: 13, fill: c.params.destaque }, G.gC);
      return { G, v, hh, dot, lei: leitura(el) };
    },
    quadro(st, tl, c) {
      const p = c.params, k = LR.ease(LR.prog(tl, 0.08 * c.dur, 0.92 * c.dur)), x = +p.a + (+p.b - +p.a) * k, y = st.G.f(x), G = st.G;
      if (!isFinite(y)) { st.dot.setAttribute('opacity', 0); return; }
      st.dot.setAttribute('opacity', 1);
      st.dot.setAttribute('cx', G.X(x)); st.dot.setAttribute('cy', G.Y(y));
      const y0 = LR.clamp(0, p.ymin, p.ymax), x0 = LR.clamp(0, p.xmin, p.xmax);
      st.v.setAttribute('x1', G.X(x)); st.v.setAttribute('x2', G.X(x)); st.v.setAttribute('y1', G.Y(y0)); st.v.setAttribute('y2', G.Y(y));
      st.hh.setAttribute('y1', G.Y(y)); st.hh.setAttribute('y2', G.Y(y)); st.hh.setAttribute('x1', G.X(x0)); st.hh.setAttribute('x2', G.X(x));
      st.lei.textContent = `x = ${x.toFixed(2)}     f(x) = ${y.toFixed(2)}`;
    },
  });

  /* ---------------- GRÁFICO: TANGENTE DESLIZANDO ---------------- */
  LR.registrar({
    id: 'tangente', nome: 'Tangente deslizando', grupo: 'Gráficos animados', icone: '↗', dur: 6, manim: true,
    padrao: { ...GRAF_PAD, f: 'x^2/2', xmin: -4, xmax: 4, ymin: -1, ymax: 8, larg: 800, a: -3, b: 3, destaque: '#ff9a3c', rotulo: 'f(x)=x^2/2' },
    campos: [...GRAF, { k: 'a', r: 'x inicial', t: 'num', step: 0.5 }, { k: 'b', r: 'x final', t: 'num', step: 0.5 }, { k: 'destaque', r: 'Cor da tangente', t: 'cor' }],
    montar(el, c) {
      colunaGrafico(el); LR.rotuloGrafico(el, c.params);
      const G = LR.grafico(el, c.params), S = LR.S;
      S('path', { d: LR.caminho(G, c.params.xmin, c.params.xmax, 1), fill: 'none', stroke: c.params.cor, 'stroke-width': 6 }, G.gC);
      const t = S('line', { stroke: c.params.destaque, 'stroke-width': 5, 'stroke-linecap': 'round' }, G.gC);
      const dot = S('circle', { r: 12, fill: c.params.destaque }, G.gC);
      return { G, t, dot, lei: leitura(el) };
    },
    quadro(st, tl, c) {
      const p = c.params, G = st.G, k = LR.ease(LR.prog(tl, 0.06 * c.dur, 0.94 * c.dur)), x = +p.a + (+p.b - +p.a) * k, h = 1e-4;
      const y = G.f(x), m = (G.f(x + h) - G.f(x - h)) / (2 * h), L = (p.xmax - p.xmin) * 0.16;
      if (!isFinite(y) || !isFinite(m)) { st.t.setAttribute('opacity', 0); st.dot.setAttribute('opacity', 0); return; }
      st.t.setAttribute('opacity', 1); st.dot.setAttribute('opacity', 1);
      st.t.setAttribute('x1', G.X(x - L)); st.t.setAttribute('y1', G.Y(y - m * L)); st.t.setAttribute('x2', G.X(x + L)); st.t.setAttribute('y2', G.Y(y + m * L));
      st.dot.setAttribute('cx', G.X(x)); st.dot.setAttribute('cy', G.Y(y));
      st.lei.textContent = `x = ${x.toFixed(2)}     inclinação = ${m.toFixed(2)}`;
    },
  });

  /* ---------------- GRÁFICO: ÁREA / SOMA DE RIEMANN ---------------- */
  LR.registrar({
    id: 'riemann', nome: 'Área sob a curva (Riemann)', grupo: 'Gráficos animados', icone: '▥', dur: 8, manim: true,
    padrao: { ...GRAF_PAD, f: 'x^2', xmin: -0.5, xmax: 3.5, ymin: -1, ymax: 10, larg: 320, a: 0, b: 3, niveis: '4, 8, 16, 32, 64', metodo: 'esq', destaque: '#ff9a3c', rotulo: '\\int_0^3 x^2\\,dx' },
    campos: [...GRAF, { k: 'a', r: 'a', t: 'num', step: 0.5 }, { k: 'b', r: 'b', t: 'num', step: 0.5 }, { k: 'niveis', r: 'Retângulos (n)', t: 'txt' },
      { k: 'metodo', r: 'Altura', t: 'sel', op: ['esq', 'dir', 'meio'] }, { k: 'destaque', r: 'Cor das barras', t: 'cor' }],
    montar(el, c) {
      colunaGrafico(el); LR.rotuloGrafico(el, c.params);
      const G = LR.grafico(el, c.params), S = LR.S;
      const gr = S('g', {}, G.gC);
      S('path', { d: LR.caminho(G, c.params.xmin, c.params.xmax, 1), fill: 'none', stroke: c.params.cor, 'stroke-width': 6 }, G.gC);
      const ns = String(c.params.niveis).split(/[,\s]+/).map(Number).filter((n) => n > 0);
      return { G, gr, ns: ns.length ? ns : [8], lei: leitura(el), ult: -1 };
    },
    quadro(st, tl, c) {
      const p = c.params, G = st.G, idx = Math.min(st.ns.length - 1, Math.floor(LR.prog(tl, 0.04 * c.dur, 0.96 * c.dur) * st.ns.length));
      if (idx === st.ult) return;
      st.ult = idx;
      const n = st.ns[idx], a = +p.a, b = +p.b, dx = (b - a) / n;
      st.gr.innerHTML = '';
      let soma = 0;
      for (let i = 0; i < n; i++) {
        const xe = a + i * dx, xs = p.metodo === 'dir' ? xe + dx : p.metodo === 'meio' ? xe + dx / 2 : xe, y = G.f(xs);
        if (!isFinite(y)) continue;
        soma += y * dx;
        const y0 = LR.clamp(0, p.ymin, p.ymax);
        LR.S('rect', { x: G.X(xe), y: Math.min(G.Y(y), G.Y(0)), width: Math.max(0.5, G.X(xe + dx) - G.X(xe)), height: Math.abs(G.Y(y) - G.Y(0)),
          fill: p.destaque, 'fill-opacity': 0.38, stroke: p.destaque, 'stroke-width': n > 40 ? 0.6 : 2 }, st.gr);
      }
      st.lei.textContent = `n = ${n}     soma = ${soma.toFixed(4)}`;
    },
  });

  /* ---------------- CÍRCULO TRIGONOMÉTRICO ---------------- */
  LR.registrar({
    id: 'circulo', nome: 'Círculo trigonométrico', grupo: 'Gráficos animados', icone: '◔', dur: 6, manim: true,
    padrao: { raio: 280, graus: 50, cor: '#4aa3ff', destaque: '#ff9a3c' },
    campos: [{ k: 'raio', r: 'Raio (px)', t: 'num', step: 10, min: 80, max: 480 }, { k: 'graus', r: 'Ângulo final (°)', t: 'num', step: 5, min: -360, max: 360 },
      { k: 'cor', r: 'Cor (cosseno)', t: 'cor' }, { k: 'destaque', r: 'Cor (seno)', t: 'cor' }],
    montar(el, c) {
      colunaGrafico(el);
      const R = +c.params.raio, pad = 40, W = 2 * R + 2 * pad, S = LR.S, cx = W / 2, cy = W / 2;
      const svg = S('svg', { width: W, height: W, viewBox: `0 0 ${W} ${W}` }); el.appendChild(svg);
      S('line', { x1: pad - 10, x2: W - pad + 10, y1: cy, y2: cy, stroke: '#7d8aa3', 'stroke-width': 2.5 }, svg);
      S('line', { y1: pad - 10, y2: W - pad + 10, x1: cx, x2: cx, stroke: '#7d8aa3', 'stroke-width': 2.5 }, svg);
      S('circle', { cx, cy, r: R, fill: 'none', stroke: '#e8f0ff', 'stroke-width': 3, opacity: 0.8 }, svg);
      const arco = S('path', { fill: 'none', stroke: '#e8f0ff', 'stroke-width': 4 }, svg);
      const raio = S('line', { x1: cx, y1: cy, stroke: '#e8f0ff', 'stroke-width': 5 }, svg);
      const cos = S('line', { stroke: c.params.cor, 'stroke-width': 7, 'stroke-linecap': 'round' }, svg);
      const sen = S('line', { stroke: c.params.destaque, 'stroke-width': 7, 'stroke-linecap': 'round' }, svg);
      const dot = S('circle', { r: 12, fill: '#e8f0ff' }, svg);
      return { R, cx, cy, arco, raio, cos, sen, dot, lei: leitura(el) };
    },
    quadro(st, tl, c) {
      const th = (+c.params.graus * Math.PI / 180) * LR.ease(LR.prog(tl, 0.08 * c.dur, 0.9 * c.dur)), { R, cx, cy } = st;
      const px = cx + R * Math.cos(th), py = cy - R * Math.sin(th), r2 = R * 0.22;
      st.raio.setAttribute('x2', px); st.raio.setAttribute('y2', py);
      st.cos.setAttribute('x1', cx); st.cos.setAttribute('y1', cy); st.cos.setAttribute('x2', px); st.cos.setAttribute('y2', cy);
      st.sen.setAttribute('x1', px); st.sen.setAttribute('y1', cy); st.sen.setAttribute('x2', px); st.sen.setAttribute('y2', py);
      st.dot.setAttribute('cx', px); st.dot.setAttribute('cy', py);
      const fim = Math.abs(th) < 1e-4 ? '' : `M${cx + r2} ${cy}A${r2} ${r2} 0 ${Math.abs(th) > Math.PI ? 1 : 0} ${th > 0 ? 0 : 1} ${cx + r2 * Math.cos(th)} ${cy - r2 * Math.sin(th)}`;
      st.arco.setAttribute('d', fim);
      st.lei.textContent = `θ = ${(th * 180 / Math.PI).toFixed(0)}°   cos θ = ${Math.cos(th).toFixed(3)}   sen θ = ${Math.sin(th).toFixed(3)}`;
    },
  });

  /* ---------------- MÍDIA (imagem / vídeo) e ÁUDIO ---------------- */
  const MIDIA_CAMPOS = [{ k: 'opacidade', r: 'Opacidade', t: 'num', step: 0.05, min: 0, max: 1 }, { k: 'cantos', r: 'Cantos arredondados (px)', t: 'num', step: 4, min: 0, max: 1000 },
    { k: 'espelhar', r: 'Espelhar', t: 'sel', op: ['não', 'horizontal', 'vertical'] }];
  const estiloMidia = (e, p) => {
    e.style.opacity = p.opacidade == null ? 1 : p.opacidade;
    if (+p.cantos) e.style.borderRadius = p.cantos + 'px';
    const sx = p.espelhar === 'horizontal' ? -1 : 1, sy = p.espelhar === 'vertical' ? -1 : 1;
    if (sx !== 1 || sy !== 1) e.style.transform = `scale(${sx},${sy})`;
  };
  LR.registrar({
    id: 'imagem', nome: 'Imagem', grupo: 'Mídia', icone: '🖼', dur: 4, midia: true, manim: false,
    padrao: { opacidade: 1, cantos: 0, espelhar: 'não' }, campos: MIDIA_CAMPOS,
    montar(el, c, base) { const i = new Image(); i.src = base + c.arq; i.draggable = false; estiloMidia(i, c.params); el.appendChild(i); return { i }; },
    quadro() {},
  });
  LR.registrar({
    id: 'video', nome: 'Vídeo', grupo: 'Mídia', icone: '🎞', dur: 4, midia: true, manim: false,
    padrao: { opacidade: 1, cantos: 0, espelhar: 'não', vel: 1, repetir: 'não' },
    campos: MIDIA_CAMPOS.concat([{ k: 'sentido', r: 'Sentido', t: 'sel', op: ['normal', 'reverso'] }, { k: 'vel', r: 'Velocidade (1 = normal)', t: 'num', step: 0.25, min: 0.25, max: 4 }, { k: 'repetir', r: 'Repetir em laço', t: 'sel', op: ['não', 'sim'] }]),
    montar(el, c, base) {
      const v = document.createElement('video'); v.src = base + c.arq; v.muted = true; v.preload = 'auto'; v.playsInline = true;
      estiloMidia(v, c.params);
      const p = c.params, recorte = p.recorte && p.recorte !== 'original', cliques = Array.isArray(p.cliques) && p.cliques.length;
      if (!recorte && !+p.borda && !cliques) { el.appendChild(v); return { v }; }
      const cx = LR.H('div', 'position:relative;line-height:0', el);
      cx.appendChild(v);
      if (recorte && Array.isArray(c.nat)) {          // quadrado ou círculo: o lado é a menor medida do vídeo; o excesso é cortado pelas bordas
        const lado = Math.min(c.nat[0], c.nat[1]);
        cx.style.width = cx.style.height = lado + 'px'; v.style.width = v.style.height = '100%'; v.style.objectFit = 'cover';
        v.style.borderRadius = '';
      }
      const raio = p.recorte === 'círculo' ? '50%' : (+p.cantos ? p.cantos + 'px' : '');
      if (raio) { cx.style.borderRadius = raio; v.style.borderRadius = raio; }
      if (+p.borda) cx.style.boxShadow = `0 0 0 ${+p.borda}px ${p.corBorda || '#ffffff'}`;
      return { v, cx, ondas: [] };
    },
    quadro(st, tl, c, ctx) {
      const vel = +c.params.vel || 1;
      const reverso = c.params.sentido === 'reverso';          // o mesmo trecho, de trás para a frente
      let alvo = (c.in || 0) + (reverso ? Math.max(0, c.dur - tl - 1 / 60) : tl) * vel;
      if (c.params.repetir === 'sim' && c.total) alvo = alvo % c.total;
      else if (c.total) alvo = Math.min(alvo, c.total - 0.02);
      if (st.cx && Array.isArray(c.params.cliques) && Array.isArray(c.nat)) {          // anel onde a pessoa clicou: [instante do vídeo, x 0-1, y 0-1]
        const [w, h] = c.nat, ativos = c.params.cliques.filter((k) => alvo >= k[0] && alvo < k[0] + 0.7);
        while (st.ondas.length < ativos.length) st.ondas.push(LR.H('div', 'position:absolute;border-radius:50%;pointer-events:none;box-sizing:border-box', st.cx));
        st.ondas.forEach((o, i) => {
          const k = ativos[i]; if (!k) { o.style.display = 'none'; return; }
          const q = (alvo - k[0]) / 0.7, R = w * (0.008 + 0.022 * LR.ease(q)), g = Math.max(2, w * 0.0035);
          o.style.display = 'block'; o.style.width = o.style.height = (2 * R) + 'px'; o.style.left = (k[1] * w - R) + 'px'; o.style.top = (k[2] * h - R) + 'px';
          o.style.border = `${g}px solid ${c.params.corClique || '#ff7a18'}`; o.style.background = 'rgba(255,122,24,.18)'; o.style.opacity = 1 - LR.ease(LR.clamp((q - 0.45) / 0.55, 0, 1));
        });
      }
      st.v.playbackRate = vel;
      if (ctx.tocando && !reverso) {
        if (Math.abs(st.v.currentTime - alvo) > 0.3) st.v.currentTime = alvo;
        if (st.v.paused) st.v.play().catch(() => {});
      } else {
        if (!st.v.paused) st.v.pause();
        if (Math.abs(st.v.currentTime - alvo) > 0.01 && !(ctx.tocando && st.v.seeking)) {
          if (ctx.esperar) ctx.esperar.push(new Promise((ok) => { const f = () => { st.v.removeEventListener('seeked', f); ok(); }; st.v.addEventListener('seeked', f); st.v.currentTime = alvo; setTimeout(ok, 4000); }));
          else st.v.currentTime = alvo;
        }
      }
    },
  });
  LR.registrar({ id: 'audio', nome: 'Áudio', grupo: 'Mídia', icone: '♪', dur: 4, audio: true, padrao: {}, campos: [], montar() {}, quadro() {} });

  /* clipe novo com os valores padrão do elemento */
  LR.novoClipe = (tipo, trilha, ini, extra) => {
    const d = LR.registro[tipo];
    return Object.assign({ id: 'c' + Math.random().toString(36).slice(2, 8), trilha, tipo, ini, dur: d.dur, x: 0, y: 0, escala: 1, camada: 0, fx: Object.assign({}, LR.FX_PAD), params: JSON.parse(JSON.stringify(d.padrao)) }, extra || {});
  };
})();
