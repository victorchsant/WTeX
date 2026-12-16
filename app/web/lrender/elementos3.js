/* LRender — elementos de matemática avançada: curva paramétrica/polar, campo de vetores, matriz/tabela, anotação (chave, seta, sublinhado…),
   grafo/árvore, distribuição/histograma e plano complexo. Mesmo contrato dos outros elementos (registrar: padrao, campos, montar, quadro). */
(function () {
  'use strict';
  const LR = window.LR, H = LR.H, S = LR.S, clamp = LR.clamp, prog = LR.prog, ease = LR.ease;
  const G3 = 'Matemática avançada';
  const num = (k, r, o) => Object.assign({ k, r, t: 'num', step: 1 }, o || {});
  const sel = (k, r, op, o) => Object.assign({ k, r, t: 'sel', op }, o || {});
  const cor = (k, r) => ({ k, r, t: 'cor' });
  const txt = (k, r, o) => Object.assign({ k, r, t: 'txt' }, o || {});
  const area = (k, r) => ({ k, r, t: 'area' });
  const hex = (h) => { h = String(h || '#888888').replace('#', ''); if (h.length === 3) h = h.split('').map((x) => x + x).join(''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) || 0); };
  const mix = (a, b, t) => { const A = hex(a), B = hex(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };
  const avalia = (e, def) => { const v = LR.fn(String(e == null ? '' : e).replace(/,/g, '.'))(0); return isFinite(v) ? v : def; };
  const fnT = (e) => LR.fn(String(e == null ? '0' : e).replace(/θ|\btheta\b|\bt\b/g, 'x'));          // expressões em t (ou θ)
  const fnXY = (e) => {
    const s = String(e == null ? '0' : e).replace(/\^/g, '**').replace(/\bln\b/g, 'log').replace(/\bsen\b/g, 'sin').replace(/\btg\b/g, 'tan').replace(/\bpi\b/gi, 'PI');
    try { const f = new Function('x', 'y', 'with(Math){ return (' + s + '); }'); f(0, 0); return (x, y) => { try { const v = f(x, y); return typeof v === 'number' ? v : NaN; } catch (er) { return NaN; } }; } catch (er) { return () => NaN; }
  };
  const palavras = (s) => String(s || '').match(/\$[^$]*\$|[^\s,;]+/g) || [];

  /* ======================= CURVA PARAMÉTRICA / POLAR ======================= */
  LR.registrar({
    id: 'parametrica', nome: 'Curva paramétrica / polar', grupo: G3, icone: '🌀', dur: 6, manim: false,
    padrao: { modo: 'paramétrica', fx: 'cos(t)*(1+0.5*cos(5*t))', fy: 'sin(t)*(1+0.5*cos(5*t))', r: '1+cos(t)', tmin: '0', tmax: '2*pi', xmin: -3, xmax: 3, ymin: -3, ymax: 3, larg: 900, grade: 'sim', cor: '#4aa3ff', espessura: 6, ponto: 'sim' },
    campos: [sel('modo', 'Tipo', ['paramétrica', 'polar'], { rec: true }),
      txt('fx', 'x(t)', { se: (p) => p.modo === 'paramétrica' }), txt('fy', 'y(t)', { se: (p) => p.modo === 'paramétrica' }), txt('r', 'r(θ) — use t no lugar de θ', { se: (p) => p.modo === 'polar' }),
      txt('tmin', 't mínimo (aceita pi)', { lin: 't' }), txt('tmax', 't máximo (aceita pi)', { lin: 't' }),
      num('xmin', 'x mín', { lin: 'x' }), num('xmax', 'x máx', { lin: 'x' }), num('ymin', 'y mín', { lin: 'y' }), num('ymax', 'y máx', { lin: 'y' }),
      num('larg', 'Largura (px) — a escala de x e y é sempre igual', { step: 50, min: 300, max: 1800 }), sel('grade', 'Grade', ['sim', 'não']),
      cor('cor', 'Cor da curva'), num('espessura', 'Espessura', { min: 1, max: 20 }), sel('ponto', 'Ponto percorrendo', ['sim', 'não'])],
    montar(el, c) {
      const p = c.params, G = LR.grafico(el, { f: '0', xmin: +p.xmin, xmax: +p.xmax, ymin: +p.ymin, ymax: +p.ymax, larg: +p.larg, grade: p.grade, rotx: 'x', roty: 'y' });
      const t0 = avalia(p.tmin, 0), t1 = avalia(p.tmax, 2 * Math.PI), N = 900, pts = [];
      const fx = fnT(p.fx), fy = fnT(p.fy), fr = fnT(p.r);
      for (let i = 0; i <= N; i++) {
        const t = t0 + (t1 - t0) * i / N;
        if (p.modo === 'polar') { const r = fr(t); pts.push([r * Math.cos(t), r * Math.sin(t)]); } else pts.push([fx(t), fy(t)]);
      }
      const path = S('path', { fill: 'none', stroke: p.cor, 'stroke-width': +p.espessura, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, G.gC);
      const dot = S('circle', { r: +p.espessura * 1.7, fill: p.cor, stroke: '#fff', 'stroke-width': 2 }, G.gC);
      return { G, pts, path, dot };
    },
    quadro(st, tl, c) {
      const p = c.params, k = ease(prog(tl, 0.05 * c.dur, 0.9 * c.dur)), n = Math.floor(k * (st.pts.length - 1));
      let d = '', pen = false;
      for (let i = 0; i <= n; i++) { const [x, y] = st.pts[i]; if (!isFinite(x) || !isFinite(y)) { pen = false; continue; } d += (pen ? 'L' : 'M') + st.G.X(x).toFixed(1) + ' ' + st.G.Y(y).toFixed(1); pen = true; }
      st.path.setAttribute('d', d);
      const u = st.pts[n]; st.dot.style.display = p.ponto === 'sim' && u && isFinite(u[0]) && isFinite(u[1]) ? '' : 'none';
      if (u && isFinite(u[0])) { st.dot.setAttribute('cx', st.G.X(u[0])); st.dot.setAttribute('cy', st.G.Y(u[1])); }
    },
  });

  /* ======================= CAMPO DE VETORES ======================= */
  LR.registrar({
    id: 'campovet', nome: 'Campo de vetores', grupo: G3, icone: '⇉', dur: 6, manim: false,
    padrao: { P: '-y', Q: 'x', xmin: -5, xmax: 5, ymin: -4, ymax: 4, larg: 1000, n: 15, escala: 'normalizada', comp: 0.8, cor: '#4aa3ff', cor2: '#ff9a3c', colorir: 'por módulo', grade: 'não', espessura: 3, entrada: 'varrer' },
    campos: [txt('P', 'P(x, y)  — componente em x'), txt('Q', 'Q(x, y)  — componente em y'),
      num('xmin', 'x mín', { lin: 'x' }), num('xmax', 'x máx', { lin: 'x' }), num('ymin', 'y mín', { lin: 'y' }), num('ymax', 'y máx', { lin: 'y' }),
      num('larg', 'Largura (px) — escala de x e y igual', { step: 50, min: 300, max: 1800 }), num('n', 'Setas por linha', { min: 5, max: 40 }),
      sel('escala', 'Comprimento', ['normalizada', 'proporcional ao módulo']), num('comp', 'Tamanho relativo', { step: 0.1, min: 0.2, max: 1.4 }),
      sel('colorir', 'Cor', ['por módulo', 'uma cor']), cor('cor', 'Cor (ou módulo pequeno)'), cor('cor2', 'Cor do módulo grande'), num('espessura', 'Espessura', { min: 1, max: 10 }),
      sel('grade', 'Grade', ['sim', 'não']), sel('entrada', 'Entrada', ['varrer', 'aparecer', 'nenhuma'])],
    montar(el, c) {
      const p = c.params, G = LR.grafico(el, { f: '0', xmin: +p.xmin, xmax: +p.xmax, ymin: +p.ymin, ymax: +p.ymax, larg: +p.larg, grade: p.grade, rotx: 'x', roty: 'y' });
      const P = fnXY(p.P), Q = fnXY(p.Q), nx = Math.max(2, Math.round(+p.n)), dx = (p.xmax - p.xmin) / (nx - 1), ny = Math.max(2, Math.round((p.ymax - p.ymin) / dx) + 1);
      const arrows = []; let maxm = 1e-9;
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const x = p.xmin + i * dx, y = p.ymin + j * dx, u = P(x, y), v = Q(x, y); if (!isFinite(u) || !isFinite(v)) continue;
        const m = Math.hypot(u, v); maxm = Math.max(maxm, m); arrows.push({ x, y, u, v, m });
      }
      const g = S('g', {}, G.gC);
      for (const a of arrows) {
        const f = a.m < 1e-9 ? 0 : (p.escala === 'normalizada' ? 1 / a.m : 1 / maxm) * (+p.comp) * dx * G.unit, L = a.m * f, ang = Math.atan2(-a.v, a.u);
        const cx = G.X(a.x), cy = G.Y(a.y), x0 = cx - Math.cos(ang) * L / 2, y0 = cy - Math.sin(ang) * L / 2, x1 = cx + Math.cos(ang) * L / 2, y1 = cy + Math.sin(ang) * L / 2;
        const colr = p.colorir === 'uma cor' ? p.cor : mix(p.cor, p.cor2, clamp(a.m / maxm, 0, 1)), hd = Math.min(Math.max(L * 0.32, 6), 16), w = +p.espessura;
        const ag = S('g', { stroke: colr, fill: colr, 'stroke-width': w, 'stroke-linecap': 'round' }, g);
        if (L > 1) {
          S('line', { x1: x0, y1: y0, x2: x1 - Math.cos(ang) * hd * 0.6, y2: y1 - Math.sin(ang) * hd * 0.6 }, ag);
          const bx = x1 - Math.cos(ang) * hd, by = y1 - Math.sin(ang) * hd;
          S('polygon', { points: `${x1},${y1} ${bx - Math.sin(ang) * hd * 0.45},${by + Math.cos(ang) * hd * 0.45} ${bx + Math.sin(ang) * hd * 0.45},${by - Math.cos(ang) * hd * 0.45}`, stroke: 'none' }, ag);
        } else S('circle', { cx, cy, r: w * 0.8, stroke: 'none' }, ag);
        a.g = ag; a.ord = (a.x - p.xmin) / (p.xmax - p.xmin);
      }
      return { G, arrows };
    },
    quadro(st, tl, c) {
      const p = c.params, T = c.dur;
      for (const a of st.arrows) {
        const k = p.entrada === 'nenhuma' ? 1 : p.entrada === 'aparecer' ? ease(prog(tl, 0.05 * T, 0.4 * T)) : ease(prog(tl, (0.05 + a.ord * 0.55) * T, (0.2 + a.ord * 0.55) * T));
        a.g.style.opacity = k;
      }
    },
  });

  /* ======================= MATRIZ / TABELA ======================= */
  const celulasDe = (s) => String(s || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => (l.includes(';') ? l.split(';').map((x) => x.trim()) : palavras(l)));
  const destaquesDe = (spec, nl, nc) => {
    const s = new Set();
    String(spec || '').split(/[\s]+/).filter(Boolean).forEach((t) => {
      let m;
      if ((m = /^l(\d+)$/i.exec(t))) for (let j = 0; j < nc; j++) s.add((+m[1] - 1) + ',' + j);
      else if ((m = /^c(\d+)$/i.exec(t))) for (let i = 0; i < nl; i++) s.add(i + ',' + (+m[1] - 1));
      else if (/^d$/i.test(t)) for (let i = 0; i < Math.min(nl, nc); i++) s.add(i + ',' + i);
      else if ((m = /^(\d+)[,.](\d+)$/.exec(t))) s.add((+m[1] - 1) + ',' + (+m[2] - 1));
    });
    return s;
  };
  LR.registrar({
    id: 'matriz', nome: 'Matriz / tabela', grupo: G3, icone: '▦', dur: 6, manim: false,
    padrao: { dados: '1 2 3\n4 5 6\n7 8 9', rotulo: '$A =$', estilo: 'colchetes', tam: 64, cor: '#e8f0ff', corDestaque: '#ff9a3c', destaque: 'd', entrada: 'célula a célula', espaco: 32 },
    campos: [area('dados', 'Conteúdo (uma linha por linha; células separadas por espaço, vírgula ou ;  — aceita $fórmula$)'), txt('rotulo', 'Rótulo à esquerda (opcional, aceita $…$)'),
      sel('estilo', 'Estilo', ['colchetes', 'parênteses', 'barras', 'tabela com bordas', 'sem borda']), num('tam', 'Tamanho do texto', { step: 4, min: 20, max: 200 }), num('espaco', 'Espaço entre células', { step: 4, min: 4, max: 120 }),
      cor('cor', 'Cor do texto'), txt('destaque', 'Destacar (l2 = linha 2 · c3 = coluna 3 · d = diagonal · 2,3 = célula)'), cor('corDestaque', 'Cor do destaque'),
      sel('entrada', 'Entrada', ['célula a célula', 'linha a linha', 'coluna a coluna', 'tudo junto', 'nenhuma'])],
    montar(el, c) {
      const p = c.params, dados = celulasDe(p.dados), nl = dados.length, nc = Math.max(1, ...dados.map((l) => l.length));
      const raiz = H('div', `display:flex;align-items:center;gap:${+p.tam * 0.4}px;color:${p.cor};font-size:${+p.tam}px;line-height:1.1`, el);
      if (p.rotulo) { const r = H('div', '', raiz); LR.misto(r, p.rotulo); }
      const b = +p.tam * 0.06 + 2, cx = p.estilo === 'colchetes' ? `border-top:${b}px solid ${p.cor};border-bottom:${b}px solid ${p.cor};` : '';
      const caixa = H('div', `display:flex;align-items:stretch;padding:${+p.tam * 0.15}px ${+p.tam * 0.25}px`, raiz);
      const barra = (lado) => { if (p.estilo === 'colchetes') return `${cx}border-${lado}:${b}px solid ${p.cor};width:${+p.tam * 0.18}px`; if (p.estilo === 'parênteses') return `border-${lado}:${b}px solid ${p.cor};border-radius:${lado === 'left' ? '60% 0 0 60% / 50% 0 0 50%' : '0 60% 60% 0 / 0 50% 50% 0'};width:${+p.tam * 0.18}px`; if (p.estilo === 'barras') return `border-${lado}:${b}px solid ${p.cor};width:${+p.tam * 0.12}px`; return 'width:0'; };
      if (p.estilo !== 'tabela com bordas' && p.estilo !== 'sem borda') H('div', barra('left') + ';margin-right:' + (+p.tam * 0.2) + 'px', caixa);
      const gr = H('div', `display:grid;grid-template-columns:repeat(${nc},auto);gap:${+p.tam * 0.25}px ${+p.espaco}px;align-items:center;justify-items:center`, caixa);
      if (p.estilo === 'tabela com bordas') gr.style.cssText += `;gap:0;border:${b / 2}px solid ${p.cor}`;
      if (p.estilo !== 'tabela com bordas' && p.estilo !== 'sem borda') H('div', barra('right') + ';margin-left:' + (+p.tam * 0.2) + 'px', caixa);
      const dst = destaquesDe(p.destaque, nl, nc), cel = [];
      for (let i = 0; i < nl; i++) for (let j = 0; j < nc; j++) {
        const d = H('div', p.estilo === 'tabela com bordas' ? `padding:${+p.tam * 0.18}px ${+p.espaco * 0.6}px;border:${b / 3}px solid ${p.cor}` : 'padding:2px 4px', gr);
        LR.misto(d, (dados[i] || [])[j] || ''); cel.push({ d, i, j, dst: dst.has(i + ',' + j) });
      }
      return { cel, nl, nc };
    },
    quadro(st, tl, c) {
      const p = c.params, T = c.dur, n = st.cel.length;
      st.cel.forEach((q, idx) => {
        const ord = p.entrada === 'linha a linha' ? q.i / Math.max(1, st.nl - 1) : p.entrada === 'coluna a coluna' ? q.j / Math.max(1, st.nc - 1) : idx / Math.max(1, n - 1);
        const k = p.entrada === 'nenhuma' ? 1 : p.entrada === 'tudo junto' ? ease(prog(tl, 0.05 * T, 0.3 * T)) : ease(prog(tl, (0.05 + ord * 0.4) * T, (0.18 + ord * 0.4) * T));
        q.d.style.opacity = k; q.d.style.transform = `translateY(${((1 - k) * 18).toFixed(1)}px)`;
        const h = q.dst ? ease(Math.sin(Math.PI * prog(tl, 0.58 * T, 0.88 * T))) : 0;          // o destaque acende e apaga
        q.d.style.color = h > 0.01 ? mix(p.cor, p.corDestaque, h) : ''; q.d.style.transform += ` scale(${(1 + 0.18 * h).toFixed(3)})`;
      });
    },
  });

  /* ======================= ANOTAÇÃO (chave, seta, sublinhado, destaque) ======================= */
  LR.registrar({
    id: 'anotacao', nome: 'Anotação (chave, seta, sublinhado…)', grupo: G3, icone: '⏟', dur: 4, manim: false,
    padrao: { tipo: 'chave', larg: 520, alt: 60, texto: '$n$ termos', cor: '#ff9a3c', espessura: 5, lado: 'baixo', tam: 44, entrada: 'desenhar' },
    campos: [sel('tipo', 'Tipo', ['chave', 'seta curva', 'sublinhado', 'sublinhado ondulado', 'retângulo', 'elipse', 'risco diagonal'], { rec: true }),
      num('larg', 'Comprimento / largura (px)', { step: 20, min: 40, max: 1800 }), num('alt', 'Altura / profundidade (px)', { step: 10, min: 10, max: 600 }),
      sel('lado', 'Lado da chave', ['baixo', 'cima', 'esquerda', 'direita'], { se: (p) => p.tipo === 'chave' }),
      txt('texto', 'Texto (opcional, aceita $…$)'), num('tam', 'Tamanho do texto', { step: 4, min: 16, max: 160 }), cor('cor', 'Cor'), num('espessura', 'Espessura', { min: 1, max: 24 }),
      sel('entrada', 'Entrada', ['desenhar', 'aparecer', 'nenhuma'])],
    montar(el, c) {
      const p = c.params, w = +p.larg, h = +p.alt, th = h, W = (p.tipo === 'chave' && (p.lado === 'esquerda' || p.lado === 'direita')) ? th : w, Hh = (p.tipo === 'chave' && (p.lado === 'esquerda' || p.lado === 'direita')) ? w : h;
      const vertical = p.tipo === 'chave' && (p.lado === 'esquerda' || p.lado === 'direita'), antes = p.tipo === 'chave' && (p.lado === 'cima' || p.lado === 'esquerda');
      const wrap = H('div', `display:flex;align-items:center;gap:${+p.tam * 0.2}px;flex-direction:${vertical ? 'row' : 'column'}${antes ? '-reverse' : ''};color:${p.cor};font-size:${+p.tam}px`, el);
      const svg = S('svg', { width: W + 12, height: Hh + 12, viewBox: `-6 -6 ${W + 12} ${Hh + 12}` }); svg.style.overflow = 'visible'; wrap.appendChild(svg);
      const at = { fill: 'none', stroke: p.cor, 'stroke-width': +p.espessura, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', pathLength: 1 };
      let d = '', cabeca = null, g = S('g', {}, svg);
      if (p.tipo === 'chave') {
        d = `M0 0 Q0 ${h * 0.7} ${w * 0.12} ${h * 0.7} L${w * 0.38} ${h * 0.7} Q${w * 0.5} ${h * 0.7} ${w * 0.5} ${h} Q${w * 0.5} ${h * 0.7} ${w * 0.62} ${h * 0.7} L${w * 0.88} ${h * 0.7} Q${w} ${h * 0.7} ${w} 0`;
        const tr = { baixo: '', cima: `translate(0 ${h}) scale(1 -1)`, esquerda: `matrix(0 1 -1 0 ${th} 0)`, direita: 'matrix(0 1 1 0 0 0)' }[p.lado];
        if (tr) g.setAttribute('transform', tr);
      } else if (p.tipo === 'seta curva') { d = `M0 ${h} C0 ${h * 0.15} ${w * 0.35} 0 ${w - 16} 4`; cabeca = `${w},4 ${w - 22},${-8} ${w - 22},16`; }
      else if (p.tipo === 'sublinhado') d = `M0 ${h / 2} L${w} ${h / 2}`;
      else if (p.tipo === 'sublinhado ondulado') { const n = Math.max(2, Math.round(w / 28)), s = w / n; d = `M0 ${h / 2}`; for (let i = 0; i < n; i++) d += ` q${s / 4} ${i % 2 ? h / 3 : -h / 3} ${s / 2} 0 t${s / 2} 0`; }
      else if (p.tipo === 'retângulo') d = `M10 0 H${w - 10} Q${w} 0 ${w} 10 V${h - 10} Q${w} ${h} ${w - 10} ${h} H10 Q0 ${h} 0 ${h - 10} V10 Q0 0 10 0 Z`;
      else if (p.tipo === 'elipse') { const rx = w / 2, ry = h / 2; d = `M${rx * 2} ${ry} A${rx} ${ry} 0 1 1 0 ${ry} A${rx} ${ry} 0 1 1 ${rx * 2} ${ry}`; }
      else d = `M0 ${h} L${w} 0`;
      const path = S('path', Object.assign({ d }, at), g);
      path.style.strokeDasharray = '1'; path.style.strokeDashoffset = '0';
      const ponta = cabeca ? S('polygon', { points: cabeca, fill: p.cor, stroke: 'none' }, g) : null;
      let rot = null; if (p.texto) { rot = H('div', 'text-align:center;white-space:nowrap', wrap); LR.misto(rot, p.texto); }
      return { path, ponta, rot, g };
    },
    quadro(st, tl, c) {
      const p = c.params, T = c.dur, k = p.entrada === 'nenhuma' ? 1 : ease(prog(tl, 0.05 * T, 0.5 * T)), kt = p.entrada === 'nenhuma' ? 1 : ease(prog(tl, 0.35 * T, 0.65 * T));
      if (p.entrada === 'desenhar') { st.path.style.strokeDashoffset = String(1 - k); st.path.style.opacity = k > 0 ? 1 : 0; } else st.path.style.opacity = k;
      if (st.ponta) st.ponta.style.opacity = p.entrada === 'desenhar' ? clamp((k - 0.85) / 0.15, 0, 1) : k;
      if (st.rot) st.rot.style.opacity = kt;
    },
  });

  /* ======================= GRAFO / ÁRVORE ======================= */
  LR.registrar({
    id: 'grafo', nome: 'Grafo / árvore', grupo: G3, icone: '⬡', dur: 7, manim: false,
    padrao: { nos: 'A B C D E F', arestas: 'A-B B-C B-D D-E D-F', layout: 'árvore', direcionado: 'não', larg: 900, alt: 560, raio: 34, tam: 34, cor: '#4aa3ff', corAresta: '#7d8aa3', caminho: 'A B D F', corCaminho: '#ff9a3c', entrada: 'em sequência' },
    campos: [txt('nos', 'Vértices (separados por espaço)'), area('arestas', 'Arestas: A-B (sem direção) · A>B (com seta) · A-B:5 (com peso)'),
      sel('layout', 'Disposição', ['árvore', 'círculo', 'grade']), sel('direcionado', 'Todas com seta', ['não', 'sim']),
      num('larg', 'Largura (px)', { step: 50, min: 300, max: 1800 }), num('alt', 'Altura (px)', { step: 50, min: 200, max: 1200 }), num('raio', 'Raio do vértice', { step: 2, min: 12, max: 100 }), num('tam', 'Tamanho do nome', { step: 2, min: 10, max: 100 }),
      cor('cor', 'Cor dos vértices'), cor('corAresta', 'Cor das arestas'), txt('caminho', 'Caminho a destacar (vértices em ordem)'), cor('corCaminho', 'Cor do caminho'),
      sel('entrada', 'Entrada', ['em sequência', 'juntos', 'nenhuma'])],
    montar(el, c) {
      const p = c.params, ns = palavras(p.nos), idx = new Map(ns.map((n, i) => [n, i])), W = +p.larg, Hh = +p.alt, r = +p.raio, pos = [];
      const arestas = palavras(p.arestas.replace(/\n/g, ' ')).map((t) => { const m = /^(.+?)([->])(.+?)(?::(.+))?$/.exec(t); return m && idx.has(m[1]) && idx.has(m[3]) ? { a: idx.get(m[1]), b: idx.get(m[3]), dir: m[2] === '>' || p.direcionado === 'sim', peso: m[4] } : null; }).filter(Boolean);
      if (p.layout === 'círculo') ns.forEach((n, i) => { const a = -Math.PI / 2 + 2 * Math.PI * i / ns.length; pos[i] = [W / 2 + (W / 2 - r - 6) * Math.cos(a), Hh / 2 + (Hh / 2 - r - 6) * Math.sin(a)]; });
      else if (p.layout === 'grade') { const nc = Math.ceil(Math.sqrt(ns.length * W / Hh)), nl = Math.ceil(ns.length / nc); ns.forEach((n, i) => { pos[i] = [(i % nc + 0.5) * W / nc, (Math.floor(i / nc) + 0.5) * Hh / nl]; }); }
      else {          // árvore: camadas por busca em largura a partir do primeiro vértice
        const viz = ns.map(() => []); arestas.forEach((e) => { viz[e.a].push(e.b); viz[e.b].push(e.a); });
        const niv = ns.map(() => -1); let maxn = 0;
        for (let s = 0; s < ns.length; s++) { if (niv[s] >= 0) continue; niv[s] = s === 0 ? 0 : maxn; const fila = [s]; while (fila.length) { const u = fila.shift(); for (const v of viz[u]) if (niv[v] < 0) { niv[v] = niv[u] + 1; maxn = Math.max(maxn, niv[v]); fila.push(v); } } }
        const camadas = []; niv.forEach((l, i) => { (camadas[l] = camadas[l] || []).push(i); });
        camadas.forEach((cm, l) => cm && cm.forEach((i, k) => { pos[i] = [(k + 0.5) * W / cm.length, camadas.length === 1 ? Hh / 2 : r + 6 + l * (Hh - 2 * r - 12) / (camadas.length - 1)]; }));
      }
      const svg = S('svg', { width: W, height: Hh, viewBox: `0 0 ${W} ${Hh}` }); svg.style.overflow = 'visible'; el.appendChild(svg);
      const gA = S('g', {}, svg), gN = S('g', {}, svg), cam = palavras(p.caminho).filter((x) => idx.has(x)).map((x) => idx.get(x));
      const emCam = (a, b) => { for (let i = 0; i < cam.length - 1; i++) if ((cam[i] === a && cam[i + 1] === b) || (cam[i] === b && cam[i + 1] === a)) return i; return -1; };
      const ar = arestas.map((e) => {
        const [x1, y1] = pos[e.a], [x2, y2] = pos[e.b], L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L, ex = x2 - ux * r, ey = y2 - uy * r, sx = x1 + ux * r, sy = y1 + uy * r;
        const g = S('g', {}, gA), ln = S('line', { x1: sx, y1: sy, x2: e.dir ? ex - ux * 10 : ex, y2: e.dir ? ey - uy * 10 : ey, stroke: p.corAresta, 'stroke-width': 4, 'stroke-linecap': 'round' }, g);
        let cab = null; if (e.dir) cab = S('polygon', { points: `${ex},${ey} ${ex - ux * 20 - uy * 8},${ey - uy * 20 + ux * 8} ${ex - ux * 20 + uy * 8},${ey - uy * 20 - ux * 8}`, fill: p.corAresta }, g);
        let pt = null; if (e.peso) { pt = S('text', { x: (x1 + x2) / 2 - uy * 16, y: (y1 + y2) / 2 + ux * 16 + 8, 'text-anchor': 'middle', 'font-size': +p.tam * 0.8, fill: '#e8f0ff', 'font-weight': 700 }, g); pt.textContent = e.peso; }
        return { e, g, ln, cab, pt, ci: emCam(e.a, e.b) };
      });
      const nos = ns.map((n, i) => { const g = S('g', {}, gN); const ci = S('circle', { cx: pos[i][0], cy: pos[i][1], r, fill: '#0b0f1a', stroke: p.cor, 'stroke-width': 5 }, g); const t = S('text', { x: pos[i][0], y: pos[i][1] + +p.tam * 0.35, 'text-anchor': 'middle', 'font-size': +p.tam, fill: '#e8f0ff', 'font-weight': 700 }, g); t.textContent = n; return { g, ci, i, ci2: cam.indexOf(i) }; });
      return { ar, nos, ncam: Math.max(1, cam.length - 1) };
    },
    quadro(st, tl, c) {
      const p = c.params, T = c.dur, n = st.nos.length;
      st.nos.forEach((q, i) => { const k = p.entrada === 'nenhuma' ? 1 : p.entrada === 'juntos' ? ease(prog(tl, 0.04 * T, 0.2 * T)) : ease(prog(tl, (0.04 + 0.4 * i / n) * T, (0.14 + 0.4 * i / n) * T)); q.g.style.opacity = k; q.g.style.transform = `scale(${(0.6 + 0.4 * k).toFixed(3)})`; q.g.style.transformBox = 'fill-box'; q.g.style.transformOrigin = 'center';
        const h = q.ci2 >= 0 ? ease(prog(tl, (0.6 + 0.3 * q.ci2 / st.ncam) * T, (0.66 + 0.3 * q.ci2 / st.ncam) * T)) : 0; q.ci.setAttribute('stroke', h > 0.5 ? p.corCaminho : p.cor); });
      st.ar.forEach((a, i) => { const base = p.entrada === 'nenhuma' ? 1 : p.entrada === 'juntos' ? ease(prog(tl, 0.1 * T, 0.3 * T)) : ease(prog(tl, (0.2 + 0.35 * i / Math.max(1, st.ar.length)) * T, (0.3 + 0.35 * i / Math.max(1, st.ar.length)) * T));
        a.g.style.opacity = base; const h = a.ci >= 0 ? ease(prog(tl, (0.6 + 0.3 * a.ci / st.ncam) * T, (0.7 + 0.3 * a.ci / st.ncam) * T)) : 0; const col = h > 0.5 ? p.corCaminho : p.corAresta; a.ln.setAttribute('stroke', col); if (a.cab) a.cab.setAttribute('fill', col); });
    },
  });

  /* ======================= DISTRIBUIÇÃO / HISTOGRAMA ======================= */
  const erf = (x) => { const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a), y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a); return s * y; };
  const cdf = (x, mu, sg) => 0.5 * (1 + erf((x - mu) / (sg * Math.SQRT2)));
  LR.registrar({
    id: 'distribuicao', nome: 'Distribuição / histograma', grupo: G3, icone: '🔔', dur: 6, manim: false,
    padrao: { modo: 'normal', mu: 0, sigma: 1, a: -1, b: 1, dados: '2 3 3 4 4 4 5 5 5 5 6 6 7', caixas: 6, larg: 1000, alt: 520, cor: '#4aa3ff', corArea: '#ff9a3c', valor: 'sim', media: 'sim' },
    campos: [sel('modo', 'Tipo', ['normal', 'histograma de dados'], { rec: true }),
      num('mu', 'Média μ', { step: 0.5, se: (p) => p.modo === 'normal' }), num('sigma', 'Desvio σ', { step: 0.1, min: 0.1, se: (p) => p.modo === 'normal' }),
      num('a', 'Área de a ...', { step: 0.5, lin: 'ab', se: (p) => p.modo === 'normal' }), num('b', '... até b', { step: 0.5, lin: 'ab', se: (p) => p.modo === 'normal' }),
      area('dados', 'Dados (números separados por espaço ou vírgula)'), num('caixas', 'Número de caixas', { min: 2, max: 40, se: (p) => p.modo !== 'normal' }),
      num('larg', 'Largura (px)', { step: 50, min: 300, max: 1800 }), num('alt', 'Altura (px)', { step: 20, min: 200, max: 1000 }), cor('cor', 'Cor'), cor('corArea', 'Cor da área / da média'),
      sel('valor', 'Mostrar a probabilidade (normal)', ['sim', 'não']), sel('media', 'Mostrar a média (histograma)', ['sim', 'não'])],
    montar(el, c) {
      const p = c.params, W = +p.larg, Hh = +p.alt, mL = 70, mB = 56, mT = 24, mR = 24, w = W - mL - mR, h = Hh - mT - mB;
      const svg = S('svg', { width: W, height: Hh, viewBox: `0 0 ${W} ${Hh}` }); svg.style.overflow = 'visible'; el.appendChild(svg);
      const eixo = (x0, y0, x1, y1) => S('line', { x1: x0, y1: y0, x2: x1, y2: y1, stroke: '#7d8aa3', 'stroke-width': 3 }, svg);
      eixo(mL, mT + h, mL + w, mT + h); eixo(mL, mT, mL, mT + h);
      const rot = (x, y, s, anc) => { const t = S('text', { x, y, 'text-anchor': anc || 'middle', 'font-size': 24, fill: '#9fb0cf' }, svg); t.textContent = s; return t; };
      const dado = palavras(p.dados.replace(/,/g, ' ')).map((x) => +x.replace(',', '.')).filter(isFinite);
      if (p.modo === 'normal') {
        const mu = +p.mu, sg = Math.max(0.01, +p.sigma), x0 = mu - 4 * sg, x1 = mu + 4 * sg, pico = 1 / (sg * Math.sqrt(2 * Math.PI)), X = (x) => mL + (x - x0) / (x1 - x0) * w, Y = (y) => mT + h - y / (pico * 1.1) * h;
        const dens = (x) => pico * Math.exp(-((x - mu) ** 2) / (2 * sg * sg));
        for (let k = -3; k <= 3; k++) rot(X(mu + k * sg), mT + h + 30, (+(mu + k * sg).toFixed(2)).toString());
        const a = clamp(Math.min(+p.a, +p.b), x0, x1), b = clamp(Math.max(+p.a, +p.b), x0, x1);
        let da = `M${X(a)} ${Y(0)}`; for (let i = 0; i <= 120; i++) { const x = a + (b - a) * i / 120; da += ` L${X(x).toFixed(1)} ${Y(dens(x)).toFixed(1)}`; } da += ` L${X(b)} ${Y(0)} Z`;
        const area = S('path', { d: da, fill: p.corArea, 'fill-opacity': 0.55, stroke: 'none' }, svg);
        let dc = ''; for (let i = 0; i <= 300; i++) { const x = x0 + (x1 - x0) * i / 300; dc += (i ? 'L' : 'M') + X(x).toFixed(1) + ' ' + Y(dens(x)).toFixed(1); }
        const curva = S('path', { d: dc, fill: 'none', stroke: p.cor, 'stroke-width': 6, 'stroke-linecap': 'round', pathLength: 1 }, svg); curva.style.strokeDasharray = '1';
        const pr = cdf(b, mu, sg) - cdf(a, mu, sg), lab = H('div', `position:absolute;left:${mL + w * 0.62}px;top:${mT + 8}px;color:${p.corArea};font-size:34px;white-space:nowrap`, el);
        el.style.position = 'relative'; LR.tex(lab, `P(${+a.toFixed(2)}\\le X\\le ${+b.toFixed(2)})\\approx ${(pr * 100).toFixed(1).replace('.', '{,}')}\\%`, false);
        return { normal: true, curva, area, lab };
      }
      const n = Math.max(2, Math.round(+p.caixas)), mn = Math.min(...dado, 0) === 0 && Math.min(...dado) >= 0 ? Math.min(...dado) : Math.min(...dado), mx = Math.max(...dado), larg = (mx - mn || 1) / n, cont = Array(n).fill(0);
      dado.forEach((v) => { cont[Math.min(n - 1, Math.floor((v - mn) / larg))]++; });
      const mc = Math.max(1, ...cont), bw = w / n, barras = cont.map((v, i) => { const r = S('rect', { x: mL + i * bw + 3, width: bw - 6, fill: p.cor, rx: 4 }, svg); rot(mL + i * bw + bw / 2, mT + h + 30, (+(mn + (i + 0.5) * larg).toFixed(1)).toString()); return { r, v }; });
      for (let k = 0; k <= mc; k += Math.max(1, Math.ceil(mc / 5))) rot(mL - 10, mT + h - k / mc * h + 8, String(k), 'end');
      const med = dado.reduce((s, v) => s + v, 0) / (dado.length || 1), mx0 = mL + (med - mn) / (mx - mn || 1) * w;
      const ml = S('line', { x1: mx0, y1: mT, x2: mx0, y2: mT + h, stroke: p.corArea, 'stroke-width': 4, 'stroke-dasharray': '10 8' }, svg);
      return { normal: false, barras, mc, h, mT, ml };
    },
    quadro(st, tl, c) {
      const p = c.params, T = c.dur;
      if (st.normal) { st.curva.style.strokeDashoffset = String(1 - ease(prog(tl, 0.05 * T, 0.5 * T))); st.area.style.opacity = ease(prog(tl, 0.5 * T, 0.75 * T)); st.lab.style.opacity = p.valor === 'sim' ? ease(prog(tl, 0.7 * T, 0.9 * T)) : 0; return; }
      st.barras.forEach((q, i) => { const k = ease(prog(tl, (0.05 + 0.5 * i / st.barras.length) * T, (0.2 + 0.5 * i / st.barras.length) * T)), hh = q.v / st.mc * st.h * k; q.r.setAttribute('height', hh); q.r.setAttribute('y', st.mT + st.h - hh); });
      st.ml.style.opacity = p.media === 'sim' ? ease(prog(tl, 0.7 * T, 0.85 * T)) : 0;
    },
  });

  /* ======================= PLANO COMPLEXO ======================= */
  const cplx = (s) => {
    s = String(s).replace(/\s+/g, '').replace(/,/g, '.'); if (!s) return null;
    let m = /^([+-]?)(\d*\.?\d*)i$/.exec(s); if (m) return [0, (m[1] === '-' ? -1 : 1) * (m[2] === '' ? 1 : +m[2])];
    m = /^([+-]?\d*\.?\d+)(?:([+-])(\d*\.?\d*)i)?$/.exec(s); if (m) return [+m[1], m[2] ? (m[2] === '-' ? -1 : 1) * (m[3] === '' ? 1 : +m[3]) : 0];
    return null;
  };
  const fmtC = (z) => { const f = (v) => +v.toFixed(2); const a = f(z[0]), b = f(z[1]); return b === 0 ? String(a) : a === 0 ? (Math.abs(b) === 1 ? (b < 0 ? '-i' : 'i') : b + 'i') : a + (b < 0 ? '-' : '+') + (Math.abs(b) === 1 ? '' : Math.abs(b)) + 'i'; };
  LR.registrar({
    id: 'complexo', nome: 'Plano complexo', grupo: G3, icone: 'ℂ', dur: 6, manim: false,
    padrao: { numeros: '3+2i\n-2+i\n1-3i', raizes: 0, lim: 4, larg: 760, grade: 'sim', cor: '#4aa3ff', setas: 'sim', rotulos: 'sim', conjugado: 'não', circulo: 'não', corRaiz: '#3ddc97' },
    campos: [area('numeros', 'Números complexos (um por linha: 3+2i, -i, 2…)'), num('raizes', 'Raízes n-ésimas da unidade (0 = nenhuma)', { min: 0, max: 24 }),
      num('lim', 'Limite dos eixos (±)', { step: 1, min: 1, max: 30, lin: 'pl' }), num('larg', 'Tamanho (px)', { step: 20, min: 300, max: 1400, lin: 'pl' }), sel('grade', 'Grade', ['sim', 'não']),
      cor('cor', 'Cor dos números'), cor('corRaiz', 'Cor das raízes'), sel('setas', 'Seta da origem', ['sim', 'não']), sel('rotulos', 'Rótulos', ['sim', 'não']), sel('conjugado', 'Mostrar conjugados', ['não', 'sim']), sel('circulo', 'Círculo unitário', ['não', 'sim'])],
    montar(el, c) {
      const p = c.params, L = +p.lim, G = LR.grafico(el, { f: '0', xmin: -L, xmax: L, ymin: -L, ymax: L, larg: +p.larg, grade: p.grade, rotx: 'Re', roty: 'Im' });
      const g = S('g', {}, G.gC), itens = [];
      if (p.circulo === 'sim' || +p.raizes > 0) S('circle', { cx: G.X(0), cy: G.Y(0), r: G.unit, fill: 'none', stroke: '#7d8aa3', 'stroke-width': 2, 'stroke-dasharray': '8 8' }, g);
      const zs = String(p.numeros).split('\n').map(cplx).filter(Boolean);
      const add = (z, colr, nome, tracejado) => {
        const x = G.X(z[0]), y = G.Y(z[1]), gi = S('g', {}, g);
        if (p.setas === 'sim' && !tracejado) S('line', { x1: G.X(0), y1: G.Y(0), x2: x, y2: y, stroke: colr, 'stroke-width': 4, 'stroke-linecap': 'round' }, gi);
        if (tracejado) S('line', { x1: x, y1: y, x2: G.X(z[0]), y2: G.Y(-z[1]), stroke: colr, 'stroke-width': 2, 'stroke-dasharray': '6 6', opacity: 0.6 }, gi);
        S('circle', { cx: x, cy: y, r: 9, fill: colr, stroke: '#fff', 'stroke-width': 2 }, gi);
        if (p.rotulos === 'sim') { const t = S('text', { x: x + 14, y: y - 14, 'font-size': 26, fill: colr, 'font-weight': 700 }, gi); t.textContent = nome; }
        itens.push(gi);
      };
      zs.forEach((z, i) => { add(z, p.cor, fmtC(z)); if (p.conjugado === 'sim' && z[1] !== 0) add([z[0], -z[1]], mix(p.cor, '#ffffff', 0.45), fmtC([z[0], -z[1]]), true); });
      const n = Math.round(+p.raizes); if (n > 0) {
        const pts = []; for (let k = 0; k < n; k++) pts.push([Math.cos(2 * Math.PI * k / n), Math.sin(2 * Math.PI * k / n)]);
        S('polygon', { points: pts.map((q) => G.X(q[0]) + ',' + G.Y(q[1])).join(' '), fill: p.corRaiz, 'fill-opacity': 0.12, stroke: p.corRaiz, 'stroke-width': 3 }, g);
        pts.forEach((q, k) => add(q, p.corRaiz, n <= 8 ? fmtC(q) : 'ω' + k));
      }
      return { itens };
    },
    quadro(st, tl, c) { const T = c.dur, n = st.itens.length; st.itens.forEach((g, i) => { const k = ease(prog(tl, (0.05 + 0.6 * i / Math.max(1, n)) * T, (0.18 + 0.6 * i / Math.max(1, n)) * T)); g.style.opacity = k; }); },
  });
})();
