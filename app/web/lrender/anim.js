/* LRender — animação por quadros-chave ("gravação"): o estado de um elemento (posição, zoom, giro, opacidade, desfoque) em qualquer instante, e o mesmo para a câmera.
   Usado pela prévia e pelo render em HTML (render.html), por isso saem iguais. Os tempos das chaves de um clipe são locais (0 = início do clipe); os da câmera, do vídeo. */
(function () {
  const LR = window.LR = window.LR || {};
  const limita = (u) => Math.max(0, Math.min(1, u));
  /* "como chegar" nesta chave: curva do trecho que termina nela */
  LR.RITMOS = {
    suave: (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2),
    linear: (u) => u,
    acelera: (u) => u * u * u,
    freia: (u) => 1 - Math.pow(1 - u, 3),
    'elástico': (u) => (u === 0 || u === 1 ? u : Math.pow(2, -10 * u) * Math.sin((u * 10 - 0.75) * (2 * Math.PI) / 3) + 1),
    quique: (u) => { const n = 7.5625, d = 2.75; if (u < 1 / d) return n * u * u; if (u < 2 / d) return n * (u -= 1.5 / d) * u + 0.75; if (u < 2.5 / d) return n * (u -= 2.25 / d) * u + 0.9375; return n * (u -= 2.625 / d) * u + 0.984375; },
    'passa do ponto': (u) => { const c = 1.70158, c3 = c + 1; return 1 + c3 * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); },
    degrau: (u) => (u >= 1 ? 1 : 0),
  };
  LR.PROPS_CLIPE = ['x', 'y', 'escala', 'rot', 'opac', 'blur'];
  LR.PROPS_CAMERA = ['x', 'y', 'z', 'r'];
  const CAM0 = { x: 0, y: 0, z: 1, r: 0 };
  LR.estadoBase = (c) => ({ x: +c.x || 0, y: +c.y || 0, escala: c.escala == null ? 1 : +c.escala, rot: +c.rot || 0, opac: c.opac == null ? 1 : +c.opac, blur: +c.blur || 0 });
  LR.animado = (c) => !!(c && c.chaves && c.chaves.length);
  /* Catmull-Rom: trajeto curvo passando pelas chaves */
  const catmull = (p0, p1, p2, p3, u) => 0.5 * ((2 * p1) + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u);
  function interpola(chaves, t, props, padrao, curva) {
    const n = chaves.length, val = (k, p) => (k[p] == null ? padrao[p] : +k[p]);
    const copia = (k) => { const r = {}; props.forEach((p) => { r[p] = val(k, p); }); return r; };
    if (t <= chaves[0].t) return copia(chaves[0]);
    if (t >= chaves[n - 1].t) return copia(chaves[n - 1]);
    let i = 0; while (i < n - 2 && t >= chaves[i + 1].t) i++;
    const a = chaves[i], b = chaves[i + 1], u = limita((t - a.t) / Math.max(1e-6, b.t - a.t)), e = (LR.RITMOS[b.ease] || LR.RITMOS.suave)(u), r = {};
    props.forEach((p) => { r[p] = val(a, p) + (val(b, p) - val(a, p)) * e; });
    if (curva && n > 2) { const a0 = chaves[Math.max(0, i - 1)], b1 = chaves[Math.min(n - 1, i + 2)]; ['x', 'y'].forEach((p) => { r[p] = catmull(val(a0, p), val(a, p), val(b, p), val(b1, p), limita(e)); }); }
    return r;
  }
  LR.estadoEm = (c, tl) => (LR.animado(c) ? interpola(c.chaves, tl, LR.PROPS_CLIPE, LR.estadoBase(c), !!c.curva) : LR.estadoBase(c));
  LR.camAnimada = (proj) => !!(proj && proj.camera && proj.camera.chaves && proj.camera.chaves.length);
  LR.camEm = (proj, t) => (LR.camAnimada(proj) ? interpola(proj.camera.chaves, t, LR.PROPS_CAMERA, CAM0, false) : Object.assign({}, CAM0));
  /** cria/atualiza a chave no instante t; a primeira gravação guarda também o estado inicial (t = 0) */
  LR.poeChave = (lista, t, valores, estadoInicial, tol) => {
    t = Math.max(0, Math.round(t * 1000) / 1000);
    if (!lista.length && t > 0.02) lista.push(Object.assign({ t: 0, ease: 'suave' }, estadoInicial));
    let k = lista.find((q) => Math.abs(q.t - t) <= (tol || 0.02));
    if (!k) { k = { t, ease: 'suave' }; lista.push(k); }
    Object.assign(k, valores);
    lista.sort((p, q) => p.t - q.t);
    return k;
  };

  /* ---- três trilhas de quadros-chave por clipe: movimento (chaves), cor (chavesCor) e extremos de setas/vetores (chavesPar) ---- */
  LR.TRILHAS_CHAVE = ['chaves', 'chavesCor', 'chavesPar'];
  /* efeitos de cor que podem mudar ao longo do tempo (o valor fixo continua em fx) */
  LR.PROPS_COR = ['brilho', 'contraste', 'satur', 'matiz', 'cinza', 'sepia', 'inverter', 'sombra'];
  const COR_PAD = { brilho: 1, contraste: 1, satur: 1, matiz: 0, cinza: 0, sepia: 0, inverter: 0, sombra: 0 };
  LR.corBase = (c) => { const r = {}; LR.PROPS_COR.forEach((p) => { r[p] = c.fx && c.fx[p] != null ? +c.fx[p] : COR_PAD[p]; }); return r; };
  LR.temCor = (c) => !!(c && c.chavesCor && c.chavesCor.length);
  LR.corEm = (c, tl) => (LR.temCor(c) ? interpola(c.chavesCor, tl, LR.PROPS_COR, LR.corBase(c), false) : LR.corBase(c));
  LR.temPar = (c) => !!(c && c.chavesPar && c.chavesPar.length);
  /** nomes dos parâmetros que têm quadros-chave (todas as chaves guardam todos eles) */
  LR.parGravados = (c) => { const s = new Set(); ((c && c.chavesPar) || []).forEach((k) => Object.keys(k).forEach((p) => { if (p !== 't' && p !== 'ease') s.add(p); })); return [...s]; };
  /** parâmetros do elemento no instante tl (os gravados são interpolados; os outros são os fixos) */
  LR.parEm = (c, tl) => (LR.temPar(c) ? Object.assign({}, c.params, interpola(c.chavesPar, tl, LR.parGravados(c), c.params, false)) : c.params);
  /** grava uma chave de extremos em tl com os valores `novos`; `antes` = valores que estavam na tela quando o gesto começou */
  LR.poePar = (c, tl, novos, antes, tol) => {
    c.chavesPar = c.chavesPar || [];
    const ja = LR.parGravados(c), todos = ja.slice();
    Object.keys(novos).forEach((p) => { if (!todos.includes(p)) { todos.push(p); c.chavesPar.forEach((k) => { k[p] = +antes[p]; }); } });          // parâmetro novo na trilha: as chaves antigas ficam com o valor de antes
    const agora = LR.parEm(c, tl), valores = {}, inicial = {};
    todos.forEach((p) => { valores[p] = novos[p] != null ? novos[p] : +agora[p]; inicial[p] = +antes[p]; });
    return LR.poeChave(c.chavesPar, tl, valores, inicial, tol);
  };

  /* ---- copiar e colar a animação entre clipes ---- */
  const clona = (v) => JSON.parse(JSON.stringify(v));
  LR.temAnimacao = (c) => LR.animado(c) || LR.temCor(c) || LR.temPar(c);
  LR.copiaAnim = (c) => {
    if (!LR.temAnimacao(c)) return null;
    const a = { tipo: c.tipo, dur: c.dur };
    if (LR.animado(c)) { a.chaves = clona(c.chaves); a.curva = !!c.curva; a.base = LR.estadoBase(c); }
    if (LR.temCor(c)) a.chavesCor = clona(c.chavesCor);
    if (LR.temPar(c)) a.chavesPar = clona(c.chavesPar);
    return a;
  };
  const r3 = (v) => Math.round(v * 1000) / 1000;
  /** aplica a animação copiada ao clipe `c` (substitui as trilhas que vieram na cópia). `relativo`: o objeto continua onde está e só repete o movimento. Devolve avisos. */
  LR.colaAnim = (c, a, relativo) => {
    const avisos = [], listas = LR.TRILHAS_CHAVE.filter((n) => a[n]), ultimo = Math.max(0, ...listas.map((n) => a[n][a[n].length - 1].t));
    const f = ultimo > c.dur + 1e-6 ? c.dur / ultimo : 1;          // não cabe no clipe: os tempos são comprimidos por igual
    if (f < 1) avisos.push('os tempos foram comprimidos para caber no clipe');
    const prepara = (lista) => clona(lista).map((k) => Object.assign(k, { t: r3(k.t * f) }));
    if (a.chaves) {
      const L = prepara(a.chaves);
      if (relativo) {
        const alvo = LR.estadoEm(c, 0), p0 = Object.assign({}, a.base, a.chaves[0]);
        L.forEach((k) => {
          ['x', 'y', 'rot'].forEach((p) => { k[p] = r3(alvo[p] + ((k[p] == null ? a.base[p] : k[p]) - p0[p])); });
          k.escala = r3(alvo.escala * ((k.escala == null ? a.base.escala : k.escala) / (p0.escala || 1)));
        });
      } else L.forEach((k) => { LR.PROPS_CLIPE.forEach((p) => { if (k[p] == null) k[p] = a.base[p]; }); });
      c.chaves = L; c.curva = a.curva;
    }
    if (a.chavesCor) { c.fx = Object.assign({}, LR.FX_PAD, c.fx || {}); c.chavesCor = prepara(a.chavesCor); }
    if (a.chavesPar) {
      const nomes = LR.parGravados({ chavesPar: a.chavesPar });
      if (c.tipo !== a.tipo || !nomes.every((p) => c.params && c.params[p] != null)) avisos.push('os extremos não foram colados (só valem entre elementos do mesmo tipo)');
      else {
        const L = prepara(a.chavesPar);
        if (relativo) { const alvo = LR.parEm(c, 0), p0 = a.chavesPar[0]; L.forEach((k) => nomes.forEach((p) => { k[p] = r3(+alvo[p] + (k[p] - p0[p])); })); }
        c.chavesPar = L;
      }
    }
    return avisos;
  };
  /** ao dividir um clipe em `d` segundos: ajusta as chaves da segunda metade `n` (cópia de `c`) para o novo início */
  LR.cortaChaves = (c, n, d) => {
    const estado = { chaves: () => LR.estadoEm(c, d), chavesCor: () => LR.corEm(c, d), chavesPar: () => { const p = LR.parEm(c, d), r = {}; LR.parGravados(c).forEach((q) => { r[q] = +p[q]; }); return r; } };
    LR.TRILHAS_CHAVE.forEach((nome) => {
      if (!(c[nome] && c[nome].length)) return;
      n[nome] = [Object.assign({ t: 0, ease: 'suave' }, estado[nome]())].concat(c[nome].filter((k) => k.t > d + 0.02).map((k) => Object.assign({}, k, { t: r3(k.t - d) })));
    });
  };
})();
