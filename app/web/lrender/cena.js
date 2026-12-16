/* LRender — cena: monta o palco (1 div por clipe visual) e o desenha em qualquer instante t.
 * Usada pela prévia do editor e pelo render em HTML (render.html), por isso são idênticos. */
(function () {
  const LR = window.LR;

  LR.duracaoTotal = (proj) => {
    let m = 0;
    for (const c of proj.clipes) m = Math.max(m, c.ini + c.dur);
    return proj.duracao && proj.duracao > 0 ? proj.duracao : Math.max(m, 1);
  };

  /* ---------- camadas: de baixo para cima (camada, depois trilha, depois ordem no projeto) ---------- */
  LR.ehVisual = (c) => LR.registro[c.tipo] && !LR.registro[c.tipo].audio;
  LR.visuais = (proj) => {
    const rank = {}; proj.trilhas.forEach((t, i) => { rank[t.id] = proj.trilhas.length - i; });
    return proj.clipes.map((c, i) => ({ c, i })).filter((o) => LR.ehVisual(o.c))
      .sort((a, b) => (a.c.camada || 0) - (b.c.camada || 0) || (rank[a.c.trilha] || 0) - (rank[b.c.trilha] || 0) || a.i - b.i).map((o) => o.c);
  };

  /* ---------- efeitos: entrada/saída, laço e filtros ---------- */
  LR.FX_PAD = { entrada: 'nenhuma', dEnt: 0.5, saida: 'nenhuma', dSai: 0.5, laco: 'nenhum', opac: 1, giro: 0, blur: 0, brilho: 1, contraste: 1, satur: 1, matiz: 0, cinza: 0, sepia: 0, inverter: 0, sombra: 0, luz: 0, luzCor: '' };
  LR.FX_ENTRADAS = ['nenhuma', 'fade', 'deslizar da esquerda', 'deslizar da direita', 'deslizar de cima', 'deslizar de baixo', 'zoom (cresce)', 'zoom (diminui)', 'girar', 'cair', 'desfocar', 'revelar (esq→dir)', 'revelar (cima→baixo)'];
  LR.FX_LACOS = ['nenhum', 'pulsar', 'flutuar', 'tremer', 'girar sem parar', 'piscar', 'luz pulsante'];
  /* a cor do brilho: a escolhida; sem escolha, a do próprio elemento */
  LR.corDaLuz = (c) => { const f = c.fx || {}, p = c.params || {}; return f.luzCor || p.cor || p.borda || p.preench || '#4aa3ff'; };
  LR.fxAtivo = (c) => { if (c.chavesCor && c.chavesCor.length) return true; const f = c.fx || {}, P = LR.FX_PAD; return Object.keys(P).some((k) => f[k] != null && f[k] !== P[k]); };
  const efeito = (tipo, p) => { // p: 0 (fora) .. 1 (normal)
    const q = 1 - p, D = 360;
    switch (tipo) {
      case 'fade': return { o: p };
      case 'deslizar da esquerda': return { o: p, tx: -q * D };
      case 'deslizar da direita': return { o: p, tx: q * D };
      case 'deslizar de cima': return { o: p, ty: -q * D };
      case 'deslizar de baixo': return { o: p, ty: q * D };
      case 'zoom (cresce)': return { o: p, s: 0.4 + 0.6 * p };
      case 'zoom (diminui)': return { o: p, s: 1.8 - 0.8 * p };
      case 'girar': return { o: p, r: -120 * q, s: 0.6 + 0.4 * p };
      case 'cair': return { o: p, ty: -q * 520 };
      case 'desfocar': return { o: p, b: q * 28 };
      case 'revelar (esq→dir)': return { clip: `inset(-5% ${q * 100}% -5% -5%)` };
      case 'revelar (cima→baixo)': return { clip: `inset(-5% -5% ${q * 100}% -5%)` };
      default: return {};
    }
  };
  LR.fxQuadro = (c, tl) => {
    const f = Object.assign({}, LR.FX_PAD, c.fx || {}, LR.temCor && LR.temCor(c) ? LR.corEm(c, tl) : null), r = { o: +f.opac, tx: 0, ty: 0, s: 1, r: +f.giro, b: +f.blur, clip: 'none' };
    const ap = (e) => { if (e.o != null) r.o *= e.o; r.tx += e.tx || 0; r.ty += e.ty || 0; r.s *= e.s || 1; r.r += e.r || 0; r.b += e.b || 0; if (e.clip) r.clip = e.clip; };
    if (f.entrada !== 'nenhuma') ap(efeito(f.entrada, LR.ease(LR.prog(tl, 0, +f.dEnt || 0.5))));
    if (f.saida !== 'nenhuma') ap(efeito(f.saida, LR.ease(LR.prog(c.dur - tl, 0, +f.dSai || 0.5))));
    const l = f.laco;
    if (l === 'pulsar') r.s *= 1 + 0.06 * Math.sin(tl * 2 * Math.PI / 1.2);
    else if (l === 'flutuar') r.ty += 10 * Math.sin(tl * 2 * Math.PI / 2.4);
    else if (l === 'tremer') { r.tx += 5 * Math.sin(tl * 61); r.ty += 4 * Math.sin(tl * 47 + 1); }
    else if (l === 'girar sem parar') r.r += tl * 40;
    else if (l === 'piscar') r.o *= 0.55 + 0.45 * Math.cos(tl * 2 * Math.PI / 0.8);
    const fl = [];
    if (r.b > 0.01) fl.push(`blur(${r.b.toFixed(1)}px)`);
    if (+f.brilho !== 1) fl.push(`brightness(${f.brilho})`);
    if (+f.contraste !== 1) fl.push(`contrast(${f.contraste})`);
    if (+f.satur !== 1) fl.push(`saturate(${f.satur})`);
    if (+f.matiz) fl.push(`hue-rotate(${f.matiz}deg)`);
    if (+f.cinza) fl.push(`grayscale(${f.cinza})`);
    if (+f.sepia) fl.push(`sepia(${f.sepia})`);
    if (+f.inverter) fl.push(`invert(${f.inverter})`);
    let luz = +f.luz || 0;
    if (l === 'luz pulsante') luz = (luz || 18) * (0.62 + 0.38 * Math.sin(tl * 2 * Math.PI / 1.6));
    if (luz > 0.01) { const cor = LR.corDaLuz(c); for (const k of [0.18, 0.5, 1]) fl.push(`drop-shadow(0 0 ${(luz * k).toFixed(1)}px ${cor})`); }          // três halos: um justo e dois largos
    if (+f.sombra) fl.push(`drop-shadow(0 ${(+f.sombra * 0.5).toFixed(1)}px ${(+f.sombra).toFixed(1)}px rgba(0,0,0,.65))`);
    r.filtro = fl.join(' ') || 'none';
    return r;
  };

  /* fundo: cor ou gradiente (2-3 cores + ângulo); imagem e vídeo entram como elemento por baixo de tudo */
  LR.fundoCss = (p) => {
    if (p.fundoTipo === 'gradiente') {
      const cs = [p.fundo || '#0b0f1a', p.fundo2 || '#16213a'].concat(p.fundo3 ? [p.fundo3] : []);
      return `linear-gradient(${+p.fundoAngulo || 0}deg,${cs.join(',')})`;
    }
    return p.fundo || '#0b0f1a';
  };

  LR.baseTransform = (s) => `translate(-50%,-50%) translate(${s.x}px,${s.y}px)` + (s.rot ? ` rotate(${s.rot}deg)` : '') + ` scale(${s.escala})`;

  LR.Cena = class {
    constructor(palco, proj, base) { this.palco = palco; this.proj = proj; this.base = base; this.estados = new Map(); this.transparente = false; this.somente = null; this.bg = null; }

    montar() {
      const p = this.proj, P = this.palco;
      LR.projAtual = p;
      P.innerHTML = '';
      P.style.cssText += `;position:relative;overflow:hidden;width:${p.largura}px;height:${p.altura}px;background:${this.transparente ? 'transparent' : LR.fundoCss(p)}`;
      this.estados = new Map(); this.bg = null;
      if (!this.transparente && (p.fundoTipo === 'imagem' || p.fundoTipo === 'video') && p.fundoArq) {
        const css = `position:absolute;left:0;top:0;width:100%;height:100%;object-fit:${p.fundoAjuste === 'conter' ? 'contain' : 'cover'};z-index:0`;
        if (p.fundoTipo === 'imagem') { const i = LR.H('img', css, P); i.src = this.base + p.fundoArq; this.bg = { tipo: 'imagem', e: i }; }
        else { const v = LR.H('video', css, P); v.src = this.base + p.fundoArq; v.muted = true; v.preload = 'auto'; v.playsInline = true; this.bg = { tipo: 'video', e: v }; }
      }
      this.mundo = LR.H('div', 'position:absolute;left:0;top:0;width:100%;height:100%;transform-origin:50% 50%', P);          // a câmera (zoom, giro, deslocamento) move este grupo; o fundo fica parado
      let z = 1;
      for (const c of LR.visuais(p)) if (!this.somente || c.id === this.somente) this.criar(c, z++);
    }

    criar(c, z) {
      const d = LR.registro[c.tipo];
      const w = LR.H('div', `position:absolute;left:50%;top:50%;width:max-content;display:none;z-index:${z}`, this.mundo || this.palco);
      w.dataset.id = c.id;
      const inner = LR.H('div', 'display:flex;align-items:center;justify-content:center;position:relative', w);
      const st = d.montar(inner, c, this.base);
      this.estados.set(c.id, { w, inner, st, z });
      this.posicionar(c);
    }

    posicionar(c) {
      const e = this.estados.get(c.id);
      if (e) { e.base = LR.baseTransform(LR.estadoBase(c)); e.w.style.transform = e.base; }
    }

    atualizar(c) {
      const e = this.estados.get(c.id), z = e ? e.z : 1;
      if (e) e.w.remove();
      this.estados.delete(c.id);
      if (LR.ehVisual(c)) this.criar(c, z);
    }

    async setTempo(t, tocando) {
      const esperar = [];
      if (this.bg && this.bg.tipo === 'video') {
        const v = this.bg.e, dur = v.duration, alvo = isFinite(dur) && dur > 0 ? t % dur : t;
        if (tocando) { if (Math.abs(v.currentTime - alvo) > 0.3) v.currentTime = alvo; if (v.paused) v.play().catch(() => {}); }
        else {
          if (!v.paused) v.pause();
          if (Math.abs(v.currentTime - alvo) > 0.01) esperar.push(new Promise((ok) => { const f = () => { v.removeEventListener('seeked', f); ok(); }; v.addEventListener('seeked', f); v.currentTime = alvo; setTimeout(ok, 4000); }));
        }
      }
      if (this.mundo) { if (LR.camAnimada(this.proj)) { const k = LR.camEm(this.proj, t); this.mundo.style.transform = `scale(${k.z}) rotate(${k.r}deg) translate(${-k.x}px,${-k.y}px)`; } else this.mundo.style.transform = ''; }
      for (const c of this.proj.clipes) {
        const e = this.estados.get(c.id);
        if (!e) continue;
        const tl = t - c.ini, vis = tl >= 0 && tl < c.dur - 1e-9;
        e.w.style.display = vis ? 'block' : 'none';
        if (vis) {
          LR.registro[c.tipo].quadro(e.st, tl, LR.temPar(c) ? Object.assign({}, c, { params: LR.parEm(c, tl) }) : c, { tocando: !!tocando, esperar: tocando ? null : esperar });
          const f = LR.fxQuadro(c, tl);
          const est = LR.estadoEm(c, tl); e.base = LR.baseTransform(est);          // posição, zoom, giro, opacidade e desfoque gravados (quadros-chave)
          e.w.style.opacity = f.o * est.opac; e.w.style.filter = est.blur > 0.01 ? (f.filtro === 'none' ? '' : f.filtro + ' ') + `blur(${est.blur.toFixed(2)}px)` : f.filtro; e.w.style.clipPath = f.clip;
          if (LR.mascaraCss) e.inner.style.clipPath = LR.mascaraCss(c, tl, e.inner.offsetWidth, e.inner.offsetHeight);
          e.w.style.transform = (e.base || '') + (f.tx || f.ty ? ` translate(${f.tx}px,${f.ty}px)` : '') + (f.r ? ` rotate(${f.r}deg)` : '') + (f.s !== 1 ? ` scale(${f.s})` : '');
        } else if (c.tipo === 'video' && e.st.v && !e.st.v.paused) e.st.v.pause();
      }
      if (esperar.length) await Promise.all(esperar);
    }
  };
})();
