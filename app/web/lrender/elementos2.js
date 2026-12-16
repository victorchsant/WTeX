/* LRender — elementos extras: formas, ferramentas de aula e transições.
 * No modo Manim estes elementos são desenhados pelo Chromium (HTML) com fundo transparente e compostos pelo ffmpeg. */
(function () {
  const LR = window.LR, S = LR.S, H = LR.H;

  /* texto com trechos $...$ em LaTeX (inline) */
  LR.misto = (el, s) => {
    String(s).split(/(\$[^$]+\$)/).forEach((p) => {
      if (!p) return;
      if (p.length > 2 && p[0] === '$' && p[p.length - 1] === '$') { const sp = H('span', '', el); LR.tex(sp, p.slice(1, -1), false); }
      else el.appendChild(document.createTextNode(p));
    });
  };

  /* ---------------- FORMAS ---------------- */
  const FORMA_CAMPOS = [
    { k: 'larg', r: 'Largura (px)', t: 'num', step: 10, min: 4, max: 3000 }, { k: 'alt', r: 'Altura (px)', t: 'num', step: 10, min: 4, max: 3000 },
    { k: 'preench', r: 'Preenchimento', t: 'cor' }, { k: 'opac', r: 'Opacidade do preenchimento', t: 'num', step: 0.05, min: 0, max: 1 },
    { k: 'borda', r: 'Cor da borda', t: 'cor' }, { k: 'espessura', r: 'Espessura da borda (px)', t: 'num', step: 1, min: 0, max: 60 },
    { k: 'anim', r: 'Entrada', t: 'sel', op: ['nenhuma', 'aparecer', 'desenhar', 'crescer'] },
  ];
  const estrela = (w, h, n, int) => {
    let d = '';
    for (let i = 0; i < n * 2; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / n, r = i % 2 ? int : 1;
      d += (i ? 'L' : 'M') + (w / 2 + (w / 2) * r * Math.cos(a)).toFixed(1) + ' ' + (h / 2 + (h / 2) * r * Math.sin(a)).toFixed(1);
    }
    return d + 'Z';
  };
  const poligono = (w, h, n) => {
    let d = '';
    for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + (2 * Math.PI * i) / n; d += (i ? 'L' : 'M') + (w / 2 + (w / 2) * Math.cos(a)).toFixed(1) + ' ' + (h / 2 + (h / 2) * Math.sin(a)).toFixed(1); }
    return d + 'Z';
  };
  const FORMAS = {
    retangulo: { nome: 'Retângulo', icone: '▭', extra: [{ k: 'raio', r: 'Cantos arredondados (px)', t: 'num', step: 2, min: 0, max: 500 }], pad: { larg: 480, alt: 280, raio: 0 } },
    elipse: { nome: 'Círculo / elipse', icone: '◯', extra: [], pad: { larg: 300, alt: 300 } },
    triangulo: { nome: 'Triângulo', icone: '△', extra: [], pad: { larg: 360, alt: 320 } },
    estrela: { nome: 'Estrela', icone: '☆', extra: [{ k: 'pontas', r: 'Pontas', t: 'num', step: 1, min: 3, max: 12 }], pad: { larg: 320, alt: 320, pontas: 5 } },
    poligono: { nome: 'Polígono', icone: '⬡', extra: [{ k: 'lados', r: 'Lados', t: 'num', step: 1, min: 3, max: 16 }], pad: { larg: 320, alt: 320, lados: 6 } },
  };
  function formaCaminho(tipo, p) {
    const w = +p.larg, h = +p.alt, esp = +p.espessura || 0;
    if (tipo === 'retangulo') { const r = Math.min(+p.raio || 0, w / 2, h / 2); return `M${r} 0H${w - r}A${r} ${r} 0 0 1 ${w} ${r}V${h - r}A${r} ${r} 0 0 1 ${w - r} ${h}H${r}A${r} ${r} 0 0 1 0 ${h - r}V${r}A${r} ${r} 0 0 1 ${r} 0Z`; }
    if (tipo === 'elipse') return `M0 ${h / 2}A${w / 2} ${h / 2} 0 1 1 ${w} ${h / 2}A${w / 2} ${h / 2} 0 1 1 0 ${h / 2}Z`;
    if (tipo === 'triangulo') return `M${w / 2} 0L${w} ${h}L0 ${h}Z`;
    if (tipo === 'estrela') return estrela(w, h, Math.max(3, Math.round(+p.pontas || 5)), 0.42);
    if (tipo === 'poligono') return poligono(w, h, Math.max(3, Math.round(+p.lados || 6)));
    if (tipo === 'linha') return `M0 0L${w} 0`;
    if (tipo === 'seta') {
      const a = Math.max(18, esp * 3.2); let d = `M0 0L${w} 0M${w - a} ${-a * 0.55}L${w} 0L${w - a} ${a * 0.55}`;
      if (p.dupla === 'sim') d += `M${a} ${-a * 0.55}L0 0L${a} ${a * 0.55}`;
      return d;
    }
    return '';
  }
  for (const tipo of Object.keys(FORMAS)) {
    const F = FORMAS[tipo], ehLinha = false;
    LR.registrar({
      id: tipo, nome: F.nome, grupo: 'Formas', icone: F.icone, dur: 4, forma: true,
      padrao: Object.assign({ larg: 300, alt: 300, preench: '#4aa3ff', opac: 0.35, borda: '#4aa3ff', espessura: 5, anim: 'aparecer' }, ehLinha ? { preench: 'none', opac: 0, borda: '#ff9a3c' } : {}, F.pad),
      campos: (ehLinha ? FORMA_CAMPOS.filter((f) => !['alt', 'preench', 'opac'].includes(f.k)) : FORMA_CAMPOS).concat(F.extra),
      montar(el, c) {
        const p = c.params, w = +p.larg, h = ehLinha ? 0 : +p.alt, pad = Math.max(30, (+p.espessura || 0) * 4);
        const svg = S('svg', { width: w + 2 * pad, height: Math.max(h, 1) + 2 * pad, viewBox: `${-pad} ${-pad} ${w + 2 * pad} ${Math.max(h, 1) + 2 * pad}` }); svg.style.overflow = 'visible';
        el.appendChild(svg);
        const g = S('g', { transform: ehLinha ? '' : '' }, svg);
        const pt = S('path', { d: formaCaminho(tipo, Object.assign({}, p, { alt: h })), fill: ehLinha ? 'none' : p.preench, 'fill-opacity': ehLinha ? 0 : p.opac,
          stroke: p.borda, 'stroke-width': p.espessura, 'stroke-linejoin': 'round', 'stroke-linecap': p.ponta === 'redonda' || tipo === 'seta' ? 'round' : 'butt', pathLength: 1 }, g);
        return { svg, g, pt, w, h };
      },
      quadro(st, tl, c) {
        const a = c.params.anim, ta = Math.min(1, 0.35 * c.dur), k = LR.ease(LR.prog(tl, 0, ta));
        const { pt, g } = st;
        pt.removeAttribute('stroke-dasharray'); pt.removeAttribute('stroke-dashoffset'); g.style.transform = ''; g.style.opacity = 1; pt.style.fillOpacity = '';
        if (a === 'aparecer') g.style.opacity = k;
        else if (a === 'crescer') { g.style.opacity = k; g.style.transformOrigin = `${st.w / 2}px ${st.h / 2}px`; g.style.transform = `scale(${0.2 + 0.8 * k})`; }
        else if (a === 'desenhar') {
          const kk = LR.ease(LR.prog(tl, 0, Math.min(2, 0.6 * c.dur)));
          pt.setAttribute('stroke-dasharray', '1 1'); pt.setAttribute('stroke-dashoffset', 1 - kk);
          pt.style.fillOpacity = ehLinha ? 0 : (+c.params.opac) * LR.prog(kk, 0.7, 1);
        }
      },
    });
  }

  /* ---------------- LISTA DE TÓPICOS ---------------- */
  LR.registrar({
    id: 'lista', nome: 'Lista de tópicos', grupo: 'Ferramentas de aula', icone: '☰', dur: 8,
    padrao: { itens: 'Definição de limite\nContinuidade em um ponto\n$\\lim_{x\\to a} f(x)=f(a)$', tam: 56, cor: '#e8f0ff', marcador: '#ff9a3c', larg: 1300 },
    campos: [{ k: 'itens', r: 'Um tópico por linha (use $...$ para LaTeX)', t: 'area' }, { k: 'tam', r: 'Tamanho (px)', t: 'num', step: 2, min: 16, max: 200 },
      { k: 'cor', r: 'Cor do texto', t: 'cor' }, { k: 'marcador', r: 'Cor do marcador', t: 'cor' }, { k: 'larg', r: 'Largura máx. (px)', t: 'num', step: 50, min: 300, max: 1900 }],
    montar(el, c) {
      const p = c.params; el.style.flexDirection = 'column'; el.style.alignItems = 'flex-start';
      const ls = String(p.itens).split('\n').filter((s) => s.trim());
      const ds = ls.map((s) => {
        const d = H('div', `display:flex;gap:.45em;align-items:baseline;font:600 ${p.tam}px 'Segoe UI',Arial,sans-serif;color:${p.cor};margin:.22em 0;max-width:${p.larg}px`, el);
        H('span', `color:${p.marcador};font-size:.7em`, d, '●'); LR.misto(H('span', '', d), s); return d;
      });
      return { ds };
    },
    quadro(st, tl, c) {
      const n = st.ds.length, janela = 0.8 * c.dur;
      st.ds.forEach((d, i) => { const ini = (i / n) * janela, k = LR.ease(LR.prog(tl, ini, ini + 0.5)); d.style.opacity = k; d.style.transform = `translateX(${(1 - k) * -40}px)`; });
    },
  });

  /* ---------------- CAIXA DE DESTAQUE (teorema / definição) ---------------- */
  LR.registrar({
    id: 'destaque', nome: 'Caixa de destaque', grupo: 'Ferramentas de aula', icone: '❝', dur: 6,
    padrao: { titulo: 'Teorema', texto: 'Toda função contínua em $[a,b]$ é limitada.', tam: 52, cor: '#e8f0ff', borda: '#ff9a3c', fundo: '#16213a', larg: 1200 },
    campos: [{ k: 'titulo', r: 'Título', t: 'txt' }, { k: 'texto', r: 'Texto (use $...$ para LaTeX)', t: 'area' }, { k: 'tam', r: 'Tamanho (px)', t: 'num', step: 2, min: 16, max: 160 },
      { k: 'cor', r: 'Cor do texto', t: 'cor' }, { k: 'borda', r: 'Cor da borda e título', t: 'cor' }, { k: 'fundo', r: 'Cor do fundo', t: 'cor' }, { k: 'larg', r: 'Largura (px)', t: 'num', step: 50, min: 300, max: 1900 }],
    montar(el, c) {
      const p = c.params;
      const b = H('div', `width:${p.larg}px;box-sizing:border-box;padding:.6em .9em;border:4px solid ${p.borda};border-left-width:14px;border-radius:14px;background:${p.fundo};color:${p.cor};font:500 ${p.tam}px 'Segoe UI',Arial,sans-serif;line-height:1.3`, el);
      if (p.titulo) H('div', `color:${p.borda};font-weight:800;font-size:.8em;letter-spacing:.04em;text-transform:uppercase;margin-bottom:.2em`, b, p.titulo);
      LR.misto(H('div', '', b), p.texto);
      return { b };
    },
    quadro(st, tl, c) { const k = LR.ease(LR.prog(tl, 0, Math.min(0.8, 0.3 * c.dur))); st.b.style.opacity = k; st.b.style.transform = `translateY(${(1 - k) * 30}px)`; },
  });

  /* ---------------- LEGENDA (faixa de texto) ---------------- */
  LR.registrar({
    id: 'legenda', nome: 'Legenda / faixa', grupo: 'Ferramentas de aula', icone: '▬', dur: 4,
    padrao: { texto: 'Nome do conceito · Autor, 1854', tam: 44, cor: '#ffffff', fundo: '#000000', opac: 0.65 },
    campos: [{ k: 'texto', r: 'Texto', t: 'txt' }, { k: 'tam', r: 'Tamanho (px)', t: 'num', step: 2, min: 14, max: 160 }, { k: 'cor', r: 'Cor do texto', t: 'cor' },
      { k: 'fundo', r: 'Cor da faixa', t: 'cor' }, { k: 'opac', r: 'Opacidade da faixa', t: 'num', step: 0.05, min: 0, max: 1 }],
    montar(el, c) {
      const p = c.params, hex = p.fundo.replace('#', ''), rgb = [0, 2, 4].map((i) => parseInt(hex.substr(i, 2), 16));
      const b = H('div', `padding:.3em .9em;border-radius:10px;background:rgba(${rgb.join(',')},${p.opac});color:${p.cor};font:600 ${p.tam}px 'Segoe UI',Arial,sans-serif;white-space:nowrap`, el);
      LR.misto(b, p.texto);
      return { b };
    },
    quadro(st, tl, c) { const k = LR.ease(LR.prog(tl, 0, 0.4)); st.b.style.opacity = k; st.b.style.transform = `translateY(${(1 - k) * 20}px)`; },
  });

  /* ---------------- RETA NUMÉRICA ---------------- */
  LR.registrar({
    id: 'reta', nome: 'Reta numérica', grupo: 'Ferramentas de aula', icone: '↔', dur: 5,
    padrao: { de: -5, ate: 5, larg: 1200, a: -3, b: 3, cor: '#7d8aa3', destaque: '#ff9a3c', rotulo: 'x' },
    campos: [{ k: 'de', r: 'Início da reta', t: 'num', step: 1 }, { k: 'ate', r: 'Fim da reta', t: 'num', step: 1 }, { k: 'larg', r: 'Largura (px)', t: 'num', step: 50, min: 300, max: 1800 },
      { k: 'a', r: 'Ponto inicial', t: 'num', step: 0.5 }, { k: 'b', r: 'Ponto final', t: 'num', step: 0.5 }, { k: 'cor', r: 'Cor da reta', t: 'cor' }, { k: 'destaque', r: 'Cor do ponto', t: 'cor' }, { k: 'rotulo', r: 'Rótulo (LaTeX)', t: 'txt' }],
    montar(el, c) {
      const p = c.params, W = +p.larg, pad = 50, X = (v) => pad + ((v - p.de) / (p.ate - p.de)) * W;
      el.style.flexDirection = 'column';
      const svg = S('svg', { width: W + 2 * pad, height: 130, viewBox: `0 0 ${W + 2 * pad} 130` }); el.appendChild(svg);
      S('line', { x1: X(p.de) - 14, x2: X(p.ate) + 14, y1: 60, y2: 60, stroke: p.cor, 'stroke-width': 5, 'stroke-linecap': 'round' }, svg);
      const passo = (p.ate - p.de) > 24 ? 5 : 1;
      for (let v = Math.ceil(p.de / passo) * passo; v <= p.ate + 1e-9; v += passo) {
        S('line', { x1: X(v), x2: X(v), y1: 48, y2: 72, stroke: p.cor, 'stroke-width': 3 }, svg);
        const t = S('text', { x: X(v), y: 106, fill: p.cor, 'font-size': 26, 'text-anchor': 'middle' }, svg); t.textContent = String(v);
      }
      const ln = S('line', { y1: 60, y2: 60, stroke: p.destaque, 'stroke-width': 9, 'stroke-linecap': 'round', opacity: 0.8 }, svg);
      const dot = S('circle', { cy: 60, r: 17, fill: p.destaque }, svg);
      const lei = H('div', "margin-top:4px;color:#cfd8ea;font:600 34px Consolas,monospace", el);
      return { X, ln, dot, lei, p };
    },
    quadro(st, tl, c) {
      const p = st.p, k = LR.ease(LR.prog(tl, 0.08 * c.dur, 0.92 * c.dur)), v = +p.a + (+p.b - +p.a) * k;
      st.dot.setAttribute('cx', st.X(v)); st.ln.setAttribute('x1', st.X(+p.a)); st.ln.setAttribute('x2', st.X(v));
      st.lei.textContent = `${p.rotulo || 'x'} = ${v.toFixed(2)}`;
    },
  });

  /* ---------------- GRÁFICO DE BARRAS ---------------- */
  LR.registrar({
    id: 'barras', nome: 'Gráfico de barras', grupo: 'Ferramentas de aula', icone: '▮', dur: 5,
    padrao: { dados: 'A:3\nB:7\nC:5\nD:9', altura: 520, larg: 1000, cor: '#4aa3ff', destaque: '#ff9a3c' },
    campos: [{ k: 'dados', r: 'Um "rótulo:valor" por linha', t: 'area' }, { k: 'altura', r: 'Altura (px)', t: 'num', step: 20, min: 100, max: 1000 },
      { k: 'larg', r: 'Largura (px)', t: 'num', step: 20, min: 200, max: 1800 }, { k: 'cor', r: 'Cor das barras', t: 'cor' }, { k: 'destaque', r: 'Cor da maior barra', t: 'cor' }],
    montar(el, c) {
      const p = c.params, ds = String(p.dados).split('\n').map((s) => s.split(':')).filter((a) => a.length === 2 && isFinite(+a[1])).map((a) => [a[0].trim(), +a[1]]);
      const mx = Math.max(1e-9, ...ds.map((d) => d[1])), n = ds.length || 1, W = +p.larg, Hh = +p.altura, bw = (W / n) * 0.62;
      const svg = S('svg', { width: W + 40, height: Hh + 90, viewBox: `-20 -20 ${W + 40} ${Hh + 90}` }); el.appendChild(svg);
      S('line', { x1: 0, x2: W, y1: Hh, y2: Hh, stroke: '#7d8aa3', 'stroke-width': 3 }, svg);
      const bs = ds.map((d, i) => {
        const x = (W / n) * (i + 0.5) - bw / 2, cor = d[1] === mx ? p.destaque : p.cor;
        const r = S('rect', { x, width: bw, fill: cor, rx: 6 }, svg);
        const t = S('text', { x: x + bw / 2, y: Hh + 38, fill: '#cfd8ea', 'font-size': 30, 'text-anchor': 'middle' }, svg); t.textContent = d[0];
        const v = S('text', { x: x + bw / 2, fill: '#e8f0ff', 'font-size': 28, 'font-weight': 700, 'text-anchor': 'middle' }, svg);
        return { r, v, val: d[1] };
      });
      return { bs, mx, Hh };
    },
    quadro(st, tl, c) {
      st.bs.forEach((b, i) => {
        const k = LR.ease(LR.prog(tl, 0.05 * c.dur + i * 0.12, 0.05 * c.dur + i * 0.12 + 0.6 * c.dur)), h = (b.val / st.mx) * st.Hh * 0.92 * k;
        b.r.setAttribute('y', st.Hh - h); b.r.setAttribute('height', Math.max(0, h));
        b.v.setAttribute('y', st.Hh - h - 12); b.v.textContent = (b.val * k).toFixed(b.val % 1 ? 1 : 0);
      });
    },
  });

  /* ---------------- TRANSIÇÃO (cobre a tela entre dois trechos) ---------------- */
  LR.registrar({
    id: 'transicao', nome: 'Transição', grupo: 'Transições', icone: '◐', dur: 1.2, transicao: true,
    padrao: { estilo: 'fade', modo: 'cobrir e revelar', cor: '#000000' },
    campos: [{ k: 'estilo', r: 'Estilo', t: 'sel', op: ['fade', 'cortina', 'cortina vertical', 'iris', 'deslizar', 'persiana'] },
      { k: 'modo', r: 'Modo', t: 'sel', op: ['cobrir e revelar', 'só cobrir', 'só revelar'] }, { k: 'cor', r: 'Cor', t: 'cor' }],
    montar(el, c) {
      const P = LR.projAtual || { largura: 1920, altura: 1080 };
      const d = H('div', `width:${P.largura}px;height:${P.altura}px;background:${c.params.estilo === 'persiana' ? 'transparent' : c.params.cor};pointer-events:none`, el);
      return { d, W: P.largura, Hh: P.altura };
    },
    quadro(st, tl, c) {
      const p = c.params; let k = LR.prog(tl, 0, c.dur);
      if (p.modo === 'só cobrir') k = k * 0.5; else if (p.modo === 'só revelar') k = 0.5 + k * 0.5;
      const bell = 1 - Math.abs(2 * k - 1), d = st.d, W = st.W, Hh = st.Hh;
      d.style.opacity = 1; d.style.clipPath = 'none'; d.style.transform = '';
      if (p.estilo === 'fade') d.style.opacity = LR.ease(bell);
      else if (p.estilo === 'cortina') d.style.clipPath = k < 0.5 ? `inset(0 ${(1 - 2 * k) * 100}% 0 0)` : `inset(0 0 0 ${(2 * k - 1) * 100}%)`;
      else if (p.estilo === 'cortina vertical') d.style.clipPath = k < 0.5 ? `inset(0 0 ${(1 - 2 * k) * 100}% 0)` : `inset(${(2 * k - 1) * 100}% 0 0 0)`;
      else if (p.estilo === 'iris') d.style.clipPath = `circle(${LR.ease(bell) * 0.72 * Math.hypot(W, Hh)}px at 50% 50%)`;
      else if (p.estilo === 'deslizar') d.style.transform = `translateX(${k < 0.5 ? -(1 - 2 * k) * W : (2 * k - 1) * W}px)`;
      else if (p.estilo === 'persiana') {
        const n = 8, b = LR.ease(bell), per = W / n;
        d.style.background = `repeating-linear-gradient(90deg,${p.cor} 0,${p.cor} ${b * per}px,transparent ${b * per}px,transparent ${per}px)`;
      }
    },
  });

  /* =====================================================================================
   * EXTREMOS ANIMÁVEIS: setas, linhas e vetores. Cada extremo (k) tem posição final (kx, ky) e animação própria:
   * fixo | mover (de kdx,kdy até kx,ky) | oscilar (vai e volta entre os dois). */
  LR.extremo = (p, k, tl) => {
    const x = +p[k + 'x'] || 0, y = +p[k + 'y'] || 0, a = p[k + 'anim'];
    if (a === 'mover' || a === 'oscilar') {
      const dx = +p[k + 'dx'] || 0, dy = +p[k + 'dy'] || 0, ini = +p[k + 'ini'] || 0, dur = Math.max(0.05, +p[k + 'dur'] || 1);
      const e = a === 'mover' ? LR.ease(LR.prog(tl, ini, ini + dur)) : (tl < ini ? 0 : 0.5 - 0.5 * Math.cos(((tl - ini) / dur) * Math.PI * 2));
      return [dx + (x - dx) * e, dy + (y - dy) * e];
    }
    return [x, y];
  };
  /* campos do inspetor para um extremo; un = unidade mostrada */
  const camposExtremo = (k, titulo, un, passo, se) => {
    const f = (o) => Object.assign({ se }, o), movel = (p) => p[k + 'anim'] !== 'fixo' && (!se || se(p));
    return [f({ t: 'tit', r: titulo }),
      f({ k: k + 'x', r: 'x' + un, t: 'num', step: passo, lin: k + 'p' }), f({ k: k + 'y', r: 'y' + un, t: 'num', step: passo, lin: k + 'p' }),
      f({ k: k + 'anim', r: 'Animação deste extremo', t: 'sel', op: ['fixo', 'mover', 'oscilar'], rec: true }),
      { k: k + 'dx', r: 'Parte de x' + un, t: 'num', step: passo, lin: k + 'd', se: movel }, { k: k + 'dy', r: 'Parte de y' + un, t: 'num', step: passo, lin: k + 'd', se: movel },
      { k: k + 'ini', r: 'Começa em (s)', t: 'num', step: 0.1, min: 0, lin: k + 't', se: movel }, { k: k + 'dur', r: 'Dura (s)', t: 'num', step: 0.1, min: 0.1, lin: k + 't', se: movel }];
  };

  /* pontas */
  LR.PONTAS = ['nenhuma', 'seta', 'seta aberta', 'círculo', 'losango', 'quadrado', 'barra'];
  LR.ESTILOS_LINHA = ['sólida', 'tracejada', 'pontilhada'];
  const recuo = (t, L) => ({ seta: 0.85 * L, 'círculo': 0.8 * L, losango: 0.9 * L, quadrado: 0.7 * L }[t] || 0);
  const ponta = (g, tipo, x, y, ang, L, cor, esp) => {
    if (tipo === 'nenhuma') return;
    const ux = Math.cos(ang), uy = Math.sin(ang), nx = -uy, ny = ux, P = (a, b) => `${(x - ux * a + nx * b).toFixed(1)},${(y - uy * a + ny * b).toFixed(1)}`;
    if (tipo === 'seta') S('polygon', { points: `${P(0, 0)} ${P(L, L * 0.5)} ${P(L * 0.85, 0)} ${P(L, -L * 0.5)}`, fill: cor, stroke: cor, 'stroke-width': 1, 'stroke-linejoin': 'round' }, g);
    else if (tipo === 'seta aberta') S('polyline', { points: `${P(L, L * 0.5)} ${P(0, 0)} ${P(L, -L * 0.5)}`, fill: 'none', stroke: cor, 'stroke-width': esp, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    else if (tipo === 'círculo') S('circle', { cx: x - ux * L * 0.4, cy: y - uy * L * 0.4, r: L * 0.4, fill: cor }, g);
    else if (tipo === 'losango') S('polygon', { points: `${P(0, 0)} ${P(L * 0.45, L * 0.38)} ${P(L * 0.9, 0)} ${P(L * 0.45, -L * 0.38)}`, fill: cor }, g);
    else if (tipo === 'quadrado') S('polygon', { points: `${P(0, L * 0.35)} ${P(0, -L * 0.35)} ${P(L * 0.7, -L * 0.35)} ${P(L * 0.7, L * 0.35)}`, fill: cor }, g);
    else if (tipo === 'barra') S('line', { x1: x + nx * L * 0.5, y1: y + ny * L * 0.5, x2: x - nx * L * 0.5, y2: y - ny * L * 0.5, stroke: cor, 'stroke-width': esp, 'stroke-linecap': 'round' }, g);
  };
  /* desenha o segmento P1->P2 com estilo e pontas nos dois lados (limpa o grupo antes) */
  LR.desenhaSeta = (g, P1, P2, st) => {
    g.innerHTML = '';
    const dx = P2[0] - P1[0], dy = P2[1] - P1[1], n = Math.hypot(dx, dy); if (n < 0.5) return;
    const ang = Math.atan2(dy, dx), L = +st.tam || 30, esp = +st.espessura || 6, cor = st.cor, ux = dx / n, uy = dy / n;
    const r1 = Math.min(recuo(st.ponta1, L), n * 0.45), r2 = Math.min(recuo(st.ponta2, L), n * 0.45);
    const a = [P1[0] + ux * r1, P1[1] + uy * r1], b = [P2[0] - ux * r2, P2[1] - uy * r2];
    const dash = st.estilo === 'tracejada' ? `${esp * 2.6} ${esp * 1.8}` : st.estilo === 'pontilhada' ? `0.01 ${esp * 2.2}` : '';
    const ln = S('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], stroke: cor, 'stroke-width': esp, 'stroke-linecap': st.estilo === 'pontilhada' ? 'round' : 'butt' }, g);
    if (dash) ln.setAttribute('stroke-dasharray', dash);
    ponta(g, st.ponta2, P2[0], P2[1], ang, L, cor, esp);
    ponta(g, st.ponta1, P1[0], P1[1], ang + Math.PI, L, cor, esp);
  };
  const ESTILO_CAMPOS = [{ k: 'cor', r: 'Cor', t: 'cor' }, { k: 'espessura', r: 'Espessura (px)', t: 'num', step: 1, min: 1, max: 60, lin: 'es' }, { k: 'tam', r: 'Tamanho da ponta', t: 'num', step: 2, min: 8, max: 160, lin: 'es' },
    { k: 'estilo', r: 'Estilo da linha', t: 'sel', op: LR.ESTILOS_LINHA }, { k: 'ponta1', r: 'Ponta do início', t: 'sel', op: LR.PONTAS, lin: 'po' }, { k: 'ponta2', r: 'Ponta do fim', t: 'sel', op: LR.PONTAS, lin: 'po' }];

  /* EFEITOS DE SETA (os mesmos das setas animadas do diagrama do TexAnalyst).
   * d = caminho SVG da seta; tl = tempo da cena; atraso = quando esta seta "acorda" (usado em diagramas: camada a camada). */
  LR.EFEITOS_SETA = ['nenhum', 'pontos', 'cometa', 'traços', 'passo a passo', 'onda'];
  LR.efeitoSeta = (g, d, tipo, tl, cor, atraso, total) => {
    if (!tipo || tipo === 'nenhum') return;
    const base = S('path', { d, fill: 'none', stroke: 'none' }, g), L = base.getTotalLength(); if (!(L > 1)) return;
    const mk = (tag, a) => S(tag, a, g), t = Math.max(0, tl), s0 = +atraso || 0, T = Math.max(1, +total || 3);
    const lin = (larg, op, extra) => mk('path', Object.assign({ d, fill: 'none', stroke: cor, 'stroke-width': larg, 'stroke-opacity': op, 'stroke-linecap': 'round' }, extra || {}));
    const ponto = (pos, r, op) => { const q = base.getPointAtLength(Math.max(0, Math.min(L, pos))); mk('circle', { cx: q.x, cy: q.y, r, fill: cor, opacity: op }); };
    if (tipo === 'pontos') {
      const n = Math.max(1, Math.ceil(L / 150)), cic = n * 150;
      for (let k = 0; k < n; k++) { const pos = (t * 80 + k * 150) % cic; if (pos <= L) ponto(pos, 5, Math.min(1, pos / 30, (L - pos) / 30 + 0.2)); }
    } else if (tipo === 'cometa') {
      const tot = L + 150, h = (t * 220 + (L * 0.37)) % tot - 0;
      [[90, 2.5, 0.25], [50, 3.5, 0.5], [20, 5, 0.9]].forEach(([len, larg, op]) => lin(larg, op, { 'stroke-dasharray': `${len} ${L + 200}`, 'stroke-dashoffset': len - h }));
      if (h <= L) ponto(h, 5.5, 1);
    } else if (tipo === 'traços') {
      lin(3.5, 1, { 'stroke-dasharray': '9 13', 'stroke-dashoffset': -(t * 45) % 22 });
    } else if (tipo === 'passo a passo') {
      const u = (t % T) - s0, p = Math.max(0, Math.min(1, u / 0.75));
      if (u >= 0 && p > 0) { lin(3.5, 1, { 'stroke-dasharray': `${L} ${L}`, 'stroke-dashoffset': L * (1 - LR.ease(p)) }); if (p < 1) ponto(L * LR.ease(p), 5, 1); }
    } else if (tipo === 'onda') {
      const u = (t % T) - s0; if (u < 0 || u > 1.1) return;
      const f = u / 1.1; lin(11, 0.28 * Math.sin(Math.PI * f)); lin(4, 1, { 'stroke-dasharray': `60 ${L + 200}`, 'stroke-dashoffset': 60 - (L + 60) * f });
    }
  };

  /* ---------------- DIAGRAMA (exportado do TexAnalyst em SVG) ---------------- */
  LR.registrar({
    id: 'diagrama', nome: 'Diagrama animado', grupo: 'Mídia', icone: '🕸', dur: 8, midia: true, manim: false,
    padrao: { opacidade: 1, efeito: 'cometa', efcor: '#7f9cf5', camada: 0.9, entrada: 'camadas' },
    campos: [{ t: 'tit', r: 'Efeito das setas' }, { k: 'efeito', r: 'Efeito', t: 'sel', op: LR.EFEITOS_SETA, rec: true }, { k: 'efcor', r: 'Cor do efeito', t: 'cor' },
      { k: 'camada', r: 'Atraso entre camadas (s)', t: 'num', step: 0.1, min: 0, max: 5 }, { k: 'opacidade', r: 'Opacidade', t: 'num', step: 0.05, min: 0, max: 1 },
      { k: 'entrada', r: 'Entrada dos blocos', t: 'sel', op: ['nenhuma', 'camadas'] }],
    montar(el, c, base) {
      const st = { raiz: LR.H('div', 'line-height:0', el), pronto: false, setas: [], fx: null };
      fetch(base + c.arq).then((r) => r.text()).then((txt) => {
        st.raiz.innerHTML = txt.replace(/^<\?xml[^>]*>\s*/, '');
        const svg = st.raiz.querySelector('svg'); if (!svg) return; svg.style.overflow = 'visible';
        const arestas = [...svg.querySelectorAll('.traco[data-t]')].map((p) => ({ p, de: p.dataset.de, para: p.dataset.para, d: p.getAttribute('d') }));
        const chega = {}; arestas.forEach((a) => (chega[a.para] = chega[a.para] || []).push(a.de));
        const prof = {}, nivel = (id, vis = new Set()) => { if (prof[id] !== undefined) return prof[id]; if (vis.has(id)) return 0; vis.add(id); const d = Math.max(-1, ...(chega[id] || []).map((i) => nivel(i, vis))) + 1; vis.delete(id); return prof[id] = d; };
        arestas.forEach((a) => { a.nv = nivel(a.de); });
        st.maior = Math.max(0, ...arestas.map((a) => a.nv)); st.setas = arestas; st.fx = S('g', {}, svg.querySelector('#setas') || svg); st.svg = svg; st.pronto = true;
      }).catch(() => {});
      return st;
    },
    quadro(st, tl, c) {
      if (!st.pronto) return;
      const p = c.params, cam = +p.camada || 0, T = (st.maior + 1) * Math.max(0.3, cam) + 2.2, ef = p.efeito || 'nenhum';
      st.raiz.style.opacity = p.opacidade == null ? 1 : p.opacidade; st.fx.innerHTML = '';
      st.setas.forEach((a) => {
        const s0 = a.nv * Math.max(0.3, cam), t = ef === 'passo a passo' ? tl : tl;
        a.p.style.opacity = ef === 'passo a passo' ? ((tl % T) >= s0 ? 1 : 0) : 1;
        LR.efeitoSeta(st.fx, a.d, ef, t, p.efcor || '#7f9cf5', s0, T);
      });
      /* entrada dos blocos, camada a camada */
      const nos = st.svg.querySelectorAll('.dn'); if (p.entrada === 'camadas') nos.forEach((n, i) => { n.style.opacity = Math.min(1, Math.max(0, tl / 0.6 - i * 0.08)); });
    },
  });

  /* ---------------- SETA / LINHA ---------------- */
  const SETA_PAD = { ax: -250, ay: 0, aanim: 'fixo', adx: -250, ady: 120, aini: 0, adur: 1.5, bx: 250, by: 0, banim: 'fixo', bdx: -250, bdy: 0, bini: 0, bdur: 1.5,
    cor: '#ff9a3c', espessura: 8, tam: 36, estilo: 'sólida', ponta1: 'nenhuma', ponta2: 'seta', anim: 'desenhar', efeito: 'nenhum', efcor: '#ffffff' };
  const setaCompat = (p) => { if (p.ax === undefined) { const w = +p.larg || 500; Object.assign(p, SETA_PAD, { ax: -w / 2, bx: w / 2, adx: -w / 2, bdx: -w / 2, cor: p.borda || SETA_PAD.cor, espessura: p.espessura || 8, ponta2: p.dupla === 'sim' ? 'seta' : 'seta', ponta1: p.dupla === 'sim' ? 'seta' : 'nenhuma' }); } };
  for (const [id, nome, ic, p2] of [['seta', 'Seta', '➜', 'seta'], ['linha', 'Linha', '╱', 'nenhuma']]) {
    LR.registrar({
      id, nome, grupo: 'Formas', icone: ic, dur: 4,
      padrao: Object.assign({}, SETA_PAD, { ponta2: p2 }),
      campos: [...camposExtremo('a', 'Extremo inicial', ' (px)', 10), ...camposExtremo('b', 'Extremo final', ' (px)', 10), { t: 'tit', r: 'Estilo' }, ...ESTILO_CAMPOS,
        { k: 'anim', r: 'Entrada', t: 'sel', op: ['nenhuma', 'aparecer', 'desenhar'] },
        { t: 'tit', r: 'Efeito de fluxo na seta' }, { k: 'efeito', r: 'Efeito', t: 'sel', op: LR.EFEITOS_SETA, rec: true }, { k: 'efcor', r: 'Cor do efeito', t: 'cor', se: (p) => p.efeito && p.efeito !== 'nenhum' }],
      montar(el, c) {
        setaCompat(c.params);
        const svg = S('svg', { width: 1, height: 1, viewBox: '0 0 1 1' }); svg.style.overflow = 'visible'; el.appendChild(svg);
        const hit = S('line', { stroke: 'transparent', 'stroke-width': 30, 'pointer-events': 'stroke', 'stroke-linecap': 'round' }, svg);
        const g = S('g', {}, svg);
        return { svg, g, hit };
      },
      quadro(st, tl, c) {
        const p = c.params, P1 = LR.extremo(p, 'a', tl); let P2 = LR.extremo(p, 'b', tl);
        const k = p.anim === 'desenhar' ? LR.ease(LR.prog(tl, 0, Math.min(1.2, 0.4 * c.dur))) : 1;
        P2 = [P1[0] + (P2[0] - P1[0]) * k, P1[1] + (P2[1] - P1[1]) * k];
        st.g.style.opacity = p.anim === 'aparecer' ? LR.ease(LR.prog(tl, 0, Math.min(1, 0.35 * c.dur))) : 1;
        LR.desenhaSeta(st.g, P1, P2, p);
        if (p.efeito && p.efeito !== 'nenhum' && k >= 1) LR.efeitoSeta(st.g, `M${P1[0]} ${P1[1]}L${P2[0]} ${P2[1]}`, p.efeito, tl, p.efcor || '#ffffff', 0, 3);
        st.hit.setAttribute('x1', P1[0]); st.hit.setAttribute('y1', P1[1]); st.hit.setAttribute('x2', P2[0]); st.hit.setAttribute('y2', P2[1]);
      },
      alcas(c, st) {
        const p = c.params, L = [];
        for (const [k, nm] of [['a', 'início'], ['b', 'fim']]) {
          L.push({ nome: 'Extremo ' + nm, svg: st.svg, ux: +p[k + 'x'], uy: +p[k + 'y'], set: (x, y) => { p[k + 'x'] = Math.round(x); p[k + 'y'] = Math.round(y); } });
          if (p[k + 'anim'] !== 'fixo') L.push({ nome: 'Partida do extremo ' + nm, inicio: true, svg: st.svg, ux: +p[k + 'dx'], uy: +p[k + 'dy'], set: (x, y) => { p[k + 'dx'] = Math.round(x); p[k + 'dy'] = Math.round(y); } });
        }
        return L;
      },
    });
  }

  /* ---------------- PLANO CARTESIANO ---------------- */
  LR.registrar({
    id: 'plano', nome: 'Plano cartesiano', grupo: 'Plano e vetores', icone: '⊞', dur: 5,
    padrao: { xmin: -6, xmax: 6, ymin: -4, ymax: 4, larg: 1100, grade: 'sim', corEixo: '#7d8aa3', corGrade: '#24304d', rotx: 'x', roty: 'y', anim: 'desenhar' },
    campos: [{ k: 'xmin', r: 'x mín', t: 'num', step: 1, lin: 'x' }, { k: 'xmax', r: 'x máx', t: 'num', step: 1, lin: 'x' }, { k: 'ymin', r: 'y mín', t: 'num', step: 1, lin: 'y' }, { k: 'ymax', r: 'y máx', t: 'num', step: 1, lin: 'y' },
      { k: 'larg', r: 'Largura (px) — a escala de x e y é sempre igual', t: 'num', step: 50, min: 200, max: 1800 }, { k: 'grade', r: 'Grade', t: 'sel', op: ['sim', 'não'] },
      { k: 'corEixo', r: 'Cor dos eixos', t: 'cor' }, { k: 'corGrade', r: 'Cor da grade', t: 'cor' }, { k: 'rotx', r: 'Nome do eixo x', t: 'txt', lin: 'rt' }, { k: 'roty', r: 'Nome do eixo y', t: 'txt', lin: 'rt' },
      { k: 'anim', r: 'Entrada', t: 'sel', op: ['nenhuma', 'aparecer', 'desenhar'] }],
    montar(el, c) { const G = LR.grafico(el, Object.assign({ f: '0' }, c.params)); return { G }; },
    quadro(st, tl, c) {
      const a = c.params.anim, k = LR.ease(LR.prog(tl, 0, Math.min(1.5, 0.4 * c.dur))), sv = st.G.svg;
      sv.style.opacity = a === 'nenhuma' ? 1 : Math.min(1, k * 3);
      sv.style.clipPath = a === 'desenhar' ? `inset(-5% ${(1 - k) * 100}% -5% -5%)` : 'none';
    },
  });

  /* ---------------- VETORES NO PLANO (extremos animáveis) ---------------- */
  const VET_PAD = { plano: 'sim', grade: 'sim', lim: 5, larg: 760, n: '2', soma: 'sim', corSoma: '#ff9a3c', entrada: 'em sequência',
    cor: '#4aa3ff', espessura: 7, tam: 26, estilo: 'sólida', ponta1: 'nenhuma', ponta2: 'seta',
    cor1: '#4aa3ff', rot1: 'u', o1x: 0, o1y: 0, o1anim: 'fixo', o1dx: 0, o1dy: 0, o1ini: 0, o1dur: 1.5, p1x: 3, p1y: 1, p1anim: 'fixo', p1dx: 0, p1dy: 0, p1ini: 0, p1dur: 1.5,
    cor2: '#3ddc97', rot2: 'v', o2x: 3, o2y: 1, o2anim: 'fixo', o2dx: 0, o2dy: 0, o2ini: 0, o2dur: 1.5, p2x: 4, p2y: 3, p2anim: 'fixo', p2dx: 0, p2dy: 0, p2ini: 0, p2dur: 1.5,
    cor3: '#b388ff', rot3: 'w', o3x: 0, o3y: 0, o3anim: 'fixo', o3dx: 0, o3dy: 0, o3ini: 0, o3dur: 1.5, p3x: -2, p3y: 3, p3anim: 'fixo', p3dx: 0, p3dy: 0, p3ini: 0, p3dur: 1.5 };
  const vetCampos = [{ k: 'n', r: 'Quantidade de vetores', t: 'sel', op: ['1', '2', '3'], rec: true },
    { k: 'plano', r: 'Mostrar plano cartesiano', t: 'sel', op: ['sim', 'não'] }, { k: 'grade', r: 'Grade', t: 'sel', op: ['sim', 'não'] },
    { k: 'lim', r: 'Limite dos eixos (±)', t: 'num', step: 1, min: 2, max: 30, lin: 'pl' }, { k: 'larg', r: 'Tamanho (px)', t: 'num', step: 20, min: 300, max: 1400, lin: 'pl' },
    { k: 'entrada', r: 'Entrada', t: 'sel', op: ['em sequência', 'juntos', 'nenhuma'] },
    { k: 'soma', r: 'Mostrar soma do 1º com o 2º', t: 'sel', op: ['sim', 'não'] }, { k: 'corSoma', r: 'Cor da soma', t: 'cor' },
    { t: 'tit', r: 'Estilo (todos os vetores)' }, ...ESTILO_CAMPOS.filter((f) => f.k !== 'cor')];
  for (const i of [1, 2, 3]) {
    const se = (p) => +p.n >= i;
    vetCampos.push({ t: 'tit', r: `Vetor ${i}`, se }, { k: 'cor' + i, r: 'Cor', t: 'cor', se, lin: 'c' + i }, { k: 'rot' + i, r: 'Nome', t: 'txt', se, lin: 'c' + i });
    vetCampos.push(...camposExtremo('o' + i, `Vetor ${i} · origem`, '', 0.5, se), ...camposExtremo('p' + i, `Vetor ${i} · ponta`, '', 0.5, se));
  }
  const vetCompat = (p) => {
    if (p.vetores !== undefined && p.p1x === undefined) {
      Object.assign(p, VET_PAD);
      const vs = String(p.vetores).split('\n').map((s) => s.split(',').map(Number)).filter((a) => a.length === 2 && a.every(isFinite));
      p.n = String(Math.max(1, Math.min(3, vs.length || 1)));
      vs.slice(0, 3).forEach((v, i) => { p['p' + (i + 1) + 'x'] = v[0]; p['p' + (i + 1) + 'y'] = v[1]; p['o' + (i + 1) + 'x'] = 0; p['o' + (i + 1) + 'y'] = 0; });
      if (vs[1]) { p.o2x = vs[0][0]; p.o2y = vs[0][1]; p.p2x = vs[0][0] + vs[1][0]; p.p2y = vs[0][1] + vs[1][1]; }
    }
    for (const k in VET_PAD) if (p[k] === undefined) p[k] = VET_PAD[k];
  };
  LR.registrar({
    id: 'vetores', nome: 'Vetores no plano', grupo: 'Plano e vetores', icone: '⭢', dur: 7,
    padrao: Object.assign({}, VET_PAD), campos: vetCampos,
    montar(el, c) {
      vetCompat(c.params);
      const p = c.params, L = +p.lim, G = LR.grafico(el, { f: '0', xmin: -L, xmax: L, ymin: -L, ymax: L, larg: +p.larg, grade: p.grade, semEixos: p.plano !== 'sim', rotx: 'x', roty: 'y' });
      el.style.flexDirection = 'column';
      const gs = [1, 2, 3, 4].map(() => S('g', {}, G.svg)), tx = [1, 2, 3].map(() => { const t = S('text', { 'font-size': 30, 'font-style': 'italic', 'font-weight': 700 }, G.svg); return t; });
      return { G, gs, tx };
    },
    quadro(st, tl, c) {
      vetCompat(c.params);
      const p = c.params, G = st.G, n = +p.n, T = (x, y) => [G.X(x), G.Y(y)], dur = c.dur;
      const f = (i) => p.entrada === 'nenhuma' ? 1 : p.entrada === 'juntos' ? LR.ease(LR.prog(tl, 0.05 * dur, 0.3 * dur)) : LR.ease(LR.prog(tl, (0.05 + 0.2 * (i - 1)) * dur, (0.25 + 0.2 * (i - 1)) * dur));
      const est = (cor) => ({ cor, espessura: p.espessura, tam: p.tam, estilo: p.estilo, ponta1: p.ponta1, ponta2: p.ponta2 });
      const ext = {};
      for (let i = 1; i <= 3; i++) {
        const g = st.gs[i - 1], t = st.tx[i - 1];
        if (i > n) { g.innerHTML = ''; t.textContent = ''; continue; }
        const o = LR.extremo(p, 'o' + i, tl), q = LR.extremo(p, 'p' + i, tl), k = f(i); ext[i] = [o, q];
        const q2 = [o[0] + (q[0] - o[0]) * k, o[1] + (q[1] - o[1]) * k];
        LR.desenhaSeta(g, T(o[0], o[1]), T(q2[0], q2[1]), est(p['cor' + i]));
        const pt = T(q2[0], q2[1]); t.setAttribute('x', pt[0] + 12); t.setAttribute('y', pt[1] - 12); t.setAttribute('fill', p['cor' + i]); t.textContent = k > 0.5 ? p['rot' + i] : '';
      }
      const gs = st.gs[3]; gs.innerHTML = '';
      if (p.soma === 'sim' && n >= 2) {
        const [o1, q1] = ext[1], [o2, q2] = ext[2], k = p.entrada === 'nenhuma' ? 1 : LR.ease(LR.prog(tl, 0.65 * dur, 0.9 * dur));
        const fim = [o1[0] + (q1[0] - o1[0]) + (q2[0] - o2[0]), o1[1] + (q1[1] - o1[1]) + (q2[1] - o2[1])];
        LR.desenhaSeta(gs, T(o1[0], o1[1]), T(o1[0] + (fim[0] - o1[0]) * k, o1[1] + (fim[1] - o1[1]) * k), Object.assign(est(p.corSoma), { estilo: 'tracejada' }));
      }
    },
    alcas(c, st) {
      const p = c.params, G = st.G, L = +p.lim, out = [], un = (v) => Math.round(v * 10) / 10;
      for (let i = 1; i <= +p.n; i++) {
        for (const [k, nm] of [['o' + i, 'origem'], ['p' + i, 'ponta']]) {
          const setar = (kx, ky) => (ux, uy) => { p[kx] = un((ux - G.pad) / G.unit - L); p[ky] = un(L - (uy - G.pad) / G.unit); };
          out.push({ nome: `Vetor ${i} · ${nm}`, svg: G.svg, ux: G.X(+p[k + 'x']), uy: G.Y(+p[k + 'y']), set: setar(k + 'x', k + 'y') });
          if (p[k + 'anim'] !== 'fixo') out.push({ nome: `Vetor ${i} · partida da ${nm}`, inicio: true, svg: G.svg, ux: G.X(+p[k + 'dx']), uy: G.Y(+p[k + 'dy']), set: setar(k + 'dx', k + 'dy') });
        }
      }
      return out;
    },
  });
})();
