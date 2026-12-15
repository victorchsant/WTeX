/* Editor de Vídeo — posições prontas para a câmera (ou qualquer vídeo): cantos, formatos, layouts de tela + câmera e troca de
 * layout a partir do cursor. Também avisa quando a câmera cobre um texto ou uma fórmula do editor. */
(() => {
  'use strict';
  const LR = window.LR;
  const App = () => window.LRapp, E = () => window.E;
  const CHAVE = 'wtex_lr_camlayout';
  const PADRAO = { canto: 'id', tam: 'M', formato: 'arredondado', margem: 40, borda: 0, corBorda: '#ffffff', sombra: true };
  const preferencia = () => { try { return Object.assign({}, PADRAO, JSON.parse(localStorage.getItem(CHAVE) || '{}')); } catch (e) { return Object.assign({}, PADRAO); } };
  const guarda = (o) => { try { localStorage.setItem(CHAVE, JSON.stringify(o)); } catch (e) { /* sem armazenamento */ } };

  /* medidas do vídeo original (guardadas no clipe: o desenho e o render precisam delas) */
  function natural(c) {
    if (Array.isArray(c.nat) && c.nat[0] > 0 && c.nat[1] > 0) return c.nat;
    const e = E() && E().cena && E().cena.estados.get(c.id), v = e && e.st && e.st.v;
    if (v && v.videoWidth) c.nat = [v.videoWidth, v.videoHeight];
    return c.nat || [1280, 720];
  }
  /* o tamanho antes da escala, já com o recorte */
  function base(c) { const [w, h] = natural(c), r = c.params.recorte; if (r === 'quadrado' || r === 'círculo') { const l = Math.min(w, h); return [l, l]; } return [w, h]; }
  const poeSombra = (c, liga, s) => { c.fx = Object.assign({}, LR.FX_PAD, c.fx || {}); c.fx.sombra = liga ? +(22 / s).toFixed(1) : 0; };
  function limpa(c) { const p = c.params; p.recorte = 'original'; p.cantos = 0; p.borda = 0; p.opacidade = 1; poeSombra(c, false, 1); c.rot = undefined; }
  /* coloca o clipe, com escala s, centrado em (x, y) a partir do meio da tela */
  const poe = (c, s, x, y) => { c.escala = +s.toFixed(4); c.x = Math.round(x); c.y = Math.round(y); };

  function encaixa(c, p, m = 0) { limpa(c); const [w, h] = base(c); poe(c, Math.min((p.largura - 2 * m) / w, (p.altura - 2 * m) / h), 0, 0); }
  function cheia(c, p) { limpa(c); const [w, h] = base(c); poe(c, Math.max(p.largura / w, p.altura / h), 0, 0); }          // cobre a tela inteira
  const LARGURAS = { P: 0.18, M: 0.25, G: 0.34 }, LARGURAS_EM_PE = { P: 0.3, M: 0.42, G: 0.55 };

  /* geometria da câmera num canto: {s, x, y, w, h} em pixels do vídeo final */
  function noCanto(c, p, o, canto) {
    const [w, h] = base(c), emPe = p.altura > p.largura;
    let larg = (emPe ? LARGURAS_EM_PE : LARGURAS)[o.tam] * p.largura;
    if (o.formato === 'círculo' || o.formato === 'quadrado') larg *= 0.72;          // quadrados da mesma largura pareceriam muito maiores
    const s = larg / w, W = w * s, H = h * s, sx = canto[1] === 'd' ? 1 : -1, sy = canto[0] === 'i' ? 1 : -1;          // canto: s|i (superior/inferior) + e|d
    return { s, w: W, h: H, x: sx * (p.largura / 2 - o.margem - W / 2), y: sy * (p.altura / 2 - o.margem - H / 2) };
  }
  function formata(c, o) {
    const pr = c.params;
    pr.recorte = o.formato === 'círculo' ? 'círculo' : o.formato === 'quadrado' ? 'quadrado' : 'original';
    pr.opacidade = 1;
  }
  function acabamento(c, o, s) {          // cantos e borda são desenhados antes da escala: converte para os pixels pedidos no vídeo
    const pr = c.params;
    pr.cantos = o.formato === 'arredondado' || o.formato === 'quadrado' ? Math.round(28 / s) : 0;
    pr.borda = o.borda ? +(o.borda / s).toFixed(1) : 0; pr.corBorda = o.corBorda;
    poeSombra(c, o.sombra, s);
  }
  function canto(c, p, o) { limpa(c); formata(c, o); const g = noCanto(c, p, o, o.canto); poe(c, g.s, g.x, g.y); acabamento(c, o, g.s); }
  function ladoALado(tela, cam, p, o) {
    const m = o.margem, areaT = p.largura * 0.7 - 1.5 * m, areaC = p.largura * 0.3 - 1.5 * m;
    limpa(tela); const [tw, th] = base(tela), st = Math.min(areaT / tw, (p.altura - 2 * m) / th);
    poe(tela, st, -p.largura / 2 + m + areaT / 2, 0);
    limpa(cam); formata(cam, Object.assign({}, o, { formato: o.formato === 'círculo' ? 'círculo' : 'arredondado' }));
    const [cw, ch] = base(cam), sc = Math.min(areaC / cw, (p.altura - 2 * m) / ch);
    poe(cam, sc, p.largura / 2 - m - areaC / 2, 0); acabamento(cam, Object.assign({}, o, { formato: o.formato === 'círculo' ? 'círculo' : 'arredondado' }), sc);
  }
  function emCimaEmbaixo(tela, cam, p, o) {          // pensado para vídeo em pé (Shorts)
    const m = o.margem, aw = p.largura - 2 * m, ah = p.altura / 2 - 1.5 * m;
    limpa(tela); const [tw, th] = base(tela); poe(tela, Math.min(aw / tw, ah / th), 0, -p.altura / 4);
    limpa(cam); formata(cam, Object.assign({}, o, { formato: 'arredondado' })); const [cw, ch] = base(cam), sc = Math.min(aw / cw, ah / ch);
    poe(cam, sc, 0, p.altura / 4); acabamento(cam, Object.assign({}, o, { formato: 'arredondado' }), sc);
  }
  function aplicaPar(nome, tela, cam, p, o) {
    if (nome === 'canto') { encaixa(tela, p); canto(cam, p, o); }
    else if (nome === 'lado') ladoALado(tela, cam, p, o);
    else if (nome === 'pilha') emCimaEmbaixo(tela, cam, p, o);
    else if (nome === 'camera') { encaixa(tela, p); cheia(cam, p); }
    else if (nome === 'tela') { encaixa(tela, p); canto(cam, p, o); cam.params.opacidade = 0; poeSombra(cam, false, 1); }
  }

  /* o outro vídeo da mesma gravação que está no ar junto com este */
  function par(c) {
    if (!c.grav) return null;
    const outro = c.grav.papel === 'camera' ? 'tela' : 'camera';
    const junto = (k) => Math.min(k.ini + k.dur, c.ini + c.dur) - Math.max(k.ini, c.ini);
    return E().proj.clipes.filter((k) => k.tipo === 'video' && k.grav && k.grav.id === c.grav.id && k.grav.papel === outro && junto(k) > 0.05).sort((a, b) => junto(b) - junto(a))[0] || null;
  }
  const animado = (c) => !!((c.chaves && c.chaves.length) || (c.chavesPar && c.chavesPar.length) || (c.chavesCor && c.chavesCor.length));
  /* corta o vídeo no instante t e devolve a parte da direita (ou o próprio, se o corte cairia na ponta) */
  function corta(c, t) {
    const esq = Math.round((t - c.ini) * 100) / 100;
    if (esq < 0.15 || esq > c.dur - 0.15) return c;
    const dir = JSON.parse(JSON.stringify(c)); dir.id = 'c' + Math.random().toString(36).slice(2, 8);
    dir.ini = Math.round((c.ini + esq) * 100) / 100; dir.dur = Math.round((c.dur - esq) * 100) / 100; dir.in = +((c.in || 0) + esq * (+c.params.vel || 1)).toFixed(3);
    c.dur = esq;
    if (dir.fx) dir.fx.entrada = 'nenhuma'; if (c.fx) c.fx.saida = 'nenhuma';
    E().proj.clipes.splice(E().proj.clipes.indexOf(c) + 1, 0, dir);
    return dir;
  }

  /* quanto a câmera cobre dos textos, fórmulas e gráficos do editor, em cada canto, no tempo em que ela está no ar */
  function cobertura(cam) {
    const S = E(), palco = document.querySelector('#palco'), p = S.proj, o = preferencia(), t0 = S.t;
    const rets = { atual: (() => { const [w, h] = base(cam); return { x: cam.x, y: cam.y, w: w * cam.escala, h: h * cam.escala }; })() };
    for (const k of ['se', 'sd', 'ie', 'id']) rets[k] = noCanto(cam, p, o, k);
    const area = Object.fromEntries(Object.keys(rets).map((k) => [k, 0])), nomes = new Set();
    for (let i = 0; i < 10; i++) {
      S.cena.setTempo(cam.ini + (cam.dur * (i + 0.5)) / 10, false);
      const P = palco.getBoundingClientRect(), esc = P.width / p.largura || 1;
      for (const c of p.clipes) {
        const d = LR.registro[c.tipo], e = S.cena.estados.get(c.id);
        if (!e || !d || d.audio || d.midia || c.tipo === 'transicao' || e.w.style.display === 'none' || +e.w.style.opacity < 0.05) continue;
        const r = e.inner.getBoundingClientRect(); if (r.width < 2) continue;
        const el = { x0: (r.left - P.left) / esc - p.largura / 2, x1: (r.right - P.left) / esc - p.largura / 2, y0: (r.top - P.top) / esc - p.altura / 2, y1: (r.bottom - P.top) / esc - p.altura / 2 };
        for (const [k, q] of Object.entries(rets)) {
          const a = Math.max(0, Math.min(el.x1, q.x + q.w / 2) - Math.max(el.x0, q.x - q.w / 2)) * Math.max(0, Math.min(el.y1, q.y + q.h / 2) - Math.max(el.y0, q.y - q.h / 2));
          area[k] += a; if (k === 'atual' && a > 400) nomes.add(d.nome);
        }
      }
    }
    App().setT(t0);
    const melhor = ['id', 'ie', 'sd', 'se'].reduce((m, k) => (area[k] < area[m] - 1 ? k : m), 'id');
    return { cobre: area.atual > 4000, nomes: [...nomes], melhor, livre: area[melhor] <= 4000, area };
  }
  const NOME_CANTO = { se: 'superior esquerdo', sd: 'superior direito', ie: 'inferior esquerdo', id: 'inferior direito' };
  function textoCobertura(cam) {
    if (cam.params.opacidade === 0) return '';
    const r = cobertura(cam);
    if (!r.cobre) return '';
    return `A câmera cobre: ${r.nomes.join(', ') || 'um elemento do vídeo'}.` + (r.area[r.melhor] < r.area.atual * 0.5 ? ` O canto ${NOME_CANTO[r.melhor]} ${r.livre ? 'está livre' : 'cobre bem menos'}.` : ' Tente um tamanho menor ou o layout lado a lado.');
  }
  function avisaCobertura(cam) { const t = textoCobertura(cam); if (t) App().aviso('⚠ ' + t, true); return t; }

  /* ---------- painel "Posição rápida" do vídeo selecionado ---------- */
  function blocoLayout(I, c) {
    const o = preferencia(), outro = par(c), cam = outro ? (c.grav.papel === 'camera' ? c : outro) : c, tela = outro ? (c.grav.papel === 'tela' ? c : outro) : null;
    const d = document.createElement('details'); d.className = 'lay-bloco'; d.open = !!c.grav; d.innerHTML = `<summary>Posição rápida ${outro ? '(tela e câmera)' : '(câmera ou vídeo)'}</summary>
      ${outro ? `<div class="fila"><button data-par="canto">Câmera no canto</button><button data-par="lado">Lado a lado</button><button data-par="camera">Câmera cheia</button><button data-par="tela">Só a tela</button><button data-par="pilha" title="Pensado para vídeo em pé (Shorts)">Em cima e embaixo</button></div>
      <label class="gv-ck"><input type="checkbox" class="lay-cursor"> Trocar só a partir do cursor (corta a tela e a câmera aqui)</label>` : ''}
      <div class="dica">${outro ? 'Canto da câmera:' : 'Levar este vídeo para um canto:'}</div>
      <div class="lay-cantos"><button data-canto="se" title="Canto superior esquerdo">↖</button><button data-canto="sd" title="Canto superior direito">↗</button><button data-canto="ie" title="Canto inferior esquerdo">↙</button><button data-canto="id" title="Canto inferior direito">↘</button></div>
      <div class="grade2"><label>Tamanho<select class="lay-tam"><option value="P">pequeno</option><option value="M">médio</option><option value="G">grande</option></select></label>
      <label>Formato<select class="lay-formato"><option value="retângulo">retângulo</option><option value="arredondado">cantos arredondados</option><option value="quadrado">quadrado</option><option value="círculo">círculo</option></select></label>
      <label>Margem (px)<input class="lay-margem" type="number" min="0" max="300" step="10"></label><label>Borda (px)<input class="lay-borda" type="number" min="0" max="30" step="2"></label>
      <label>Cor da borda<input class="lay-cor" type="color"></label><label class="gv-ck"><input type="checkbox" class="lay-sombra"> Sombra</label></div>
      <div class="fila">${outro ? '' : '<button data-so="cheia">Cobrir a tela</button><button data-so="encaixa">Caber inteiro</button>'}</div><div class="lay-aviso" aria-live="polite"></div>`;
    I.appendChild(d);
    const q = (s) => d.querySelector(s);
    q('.lay-tam').value = o.tam; q('.lay-formato').value = o.formato; q('.lay-margem').value = o.margem; q('.lay-borda').value = o.borda; q('.lay-cor').value = o.corBorda; q('.lay-sombra').checked = !!o.sombra;
    const le = () => Object.assign(preferencia(), { tam: q('.lay-tam').value, formato: q('.lay-formato').value, margem: Math.max(0, +q('.lay-margem').value || 0), borda: Math.max(0, +q('.lay-borda').value || 0), corBorda: q('.lay-cor').value, sombra: q('.lay-sombra').checked });
    const aplica = (fn) => {
      const S = E(), p = S.proj, aPartir = !!(q('.lay-cursor') && q('.lay-cursor').checked);
      let alvoCam = cam, alvoTela = tela;
      if (aPartir && (S.t < cam.ini + 0.15 || S.t > cam.ini + cam.dur - 0.15)) return App().aviso('Leve o cursor para o meio do trecho em que o layout vai mudar.', true);
      if ([alvoCam, alvoTela].some((k) => k && animado(k))) return App().aviso('Este vídeo tem animação gravada (quadros-chave). Limpe a animação antes de usar uma posição pronta.', true);
      App().snap();
      if (aPartir) { alvoCam = corta(cam, S.t); alvoTela = tela ? corta(tela, S.t) : null; }
      fn(alvoCam, alvoTela, p, preferencia());
      S.sel = alvoCam.id; S.layAberto = true;
      App().montarCena(); App().tlRender(); App().camadasLista(); App().agendarSalvar(); App().setT(S.t + (aPartir ? 0.01 : 0)); App().inspetor();
      setTimeout(() => { const t = textoCobertura(alvoCam), cx = document.querySelector('.lay-bloco .lay-aviso'); if (cx) cx.textContent = t ? '⚠ ' + t : ''; }, 350);
    };
    d.querySelectorAll('[data-canto]').forEach((b) => (b.onclick = () => { const n = Object.assign(le(), { canto: b.dataset.canto }); guarda(n); aplica((k, t, p) => { if (t) encaixa(t, p); canto(k, p, n); }); }));
    d.querySelectorAll('[data-par]').forEach((b) => (b.onclick = () => { guarda(le()); aplica((k, t, p, n) => aplicaPar(b.dataset.par, t, k, p, n)); }));
    d.querySelectorAll('[data-so]').forEach((b) => (b.onclick = () => aplica((k, t, p) => (b.dataset.so === 'cheia' ? cheia : encaixa)(k, p))));
    d.querySelectorAll('select, input:not(.lay-cursor)').forEach((x) => (x.onchange = () => guarda(le())));
    if (E().layAberto) d.open = true;
    d.ontoggle = () => { E().layAberto = d.open; };
  }

  LR.layouts = { preferencia, encaixa, cheia, canto, aplicaPar, corta, par, cobertura, avisaCobertura, natural, noCanto };
  LR.blocoLayout = blocoLayout;
})();
