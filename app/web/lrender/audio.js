/* Editor de Vídeo — áudio: fade de entrada e saída, "abaixar na narração" (ducking) e legendas a partir das narrações.
 * O volume aqui é o mesmo cálculo de lrender/audio_mix.py, para a prévia soar como o vídeo pronto. */
(() => {
  'use strict';
  const LR = window.LR;
  const A = () => window.LRapp, E = () => window.E;
  const RAMPA = 0.3, EMENDA = 0.6;
  const ehFala = (o) => o.tipo === 'audio' && !(+o.abaixa > 0) && (!!o.texto || o.trilha === 'A1');

  /** trechos (segundos do projeto) em que há fala; pausas curtas são emendadas para a música não ficar subindo e descendo */
  LR.falas = (proj, menos) => {
    const l = proj.clipes.filter((o) => o !== menos && ehFala(o)).map((o) => [o.ini, o.ini + o.dur]).sort((a, b) => a[0] - b[0]), m = [];
    for (const [a, b] of l) { const u = m[m.length - 1]; if (u && a - u[1] < EMENDA) u[1] = Math.max(u[1], b); else m.push([a, b]); }
    return m;
  };
  LR.ganhoAudio = (proj, c, t) => {
    const tl = t - c.ini;
    let g = c.vol == null ? 1 : +c.vol;
    if (+c.fadeIn > 0) g *= LR.clamp(tl / c.fadeIn, 0, 1);
    if (+c.fadeOut > 0) g *= LR.clamp((c.dur - tl) / c.fadeOut, 0, 1);
    if (+c.abaixa > 0) {
      let k = 0;
      for (const [a, b] of LR.falas(proj, c)) k = Math.max(k, LR.clamp(Math.min((t - a + RAMPA) / RAMPA, (b + RAMPA - t) / RAMPA), 0, 1));
      g *= 1 - (1 - +c.abaixa) * k;
    }
    return g;
  };

  /* ---------- legendas ---------- */
  /** quebra a fala em pedaços que cabem numa linha: primeiro por frase, depois por vírgula e, se preciso, entre palavras */
  function pedacos(texto, max) {
    const limpo = String(texto).replace(/\s+/g, ' ').trim(), saida = [];
    for (const frase of limpo.match(/[^.!?…]+[.!?…]*["”’)]*\s*/g) || [limpo]) {
      let linha = '';
      for (const palavra of frase.trim().split(' ')) {
        if (linha && (linha + ' ' + palavra).length > max) { saida.push(linha); linha = palavra; }
        else linha = linha ? linha + ' ' + palavra : palavra;
        if (linha.length > max * 0.6 && /[,;:]$/.test(linha)) { saida.push(linha); linha = ''; }
      }
      if (linha) saida.push(linha);
    }
    return saida;
  }
  LR.legendar = (audios) => {
    const p = E().proj, com = audios.filter((a) => a.texto);
    if (!com.length) return A().aviso('Não há narração com texto. Gere a narração na guia Narração.', true);
    A().snap();
    const trilha = p.trilhas.find((t) => t.tipo === 'video').id, ids = new Set(com.map((a) => a.id));
    p.clipes = p.clipes.filter((c) => !ids.has(c.deNarracao));          // refazer substitui as legendas anteriores
    const tam = Math.round(Math.min(p.largura, p.altura) * 0.041), max = Math.max(16, Math.min(64, Math.floor(p.largura * 0.86 / (tam * 0.55))));
    const topo = Math.max(0, ...p.clipes.map((o) => o.camada || 0)) + 1;
    let n = 0;
    for (const a of com) {
      const partes = pedacos(a.texto, max), total = partes.reduce((s, x) => s + x.length, 0);
      let ini = a.ini;
      for (const texto of partes) {
        const dur = a.dur * texto.length / total, c = LR.novoClipe('legenda', trilha, Math.round(ini * 100) / 100, {});
        c.dur = Math.round(dur * 100) / 100; c.params.texto = texto; c.params.tam = tam; c.y = Math.round(p.altura * 0.38); c.camada = topo; c.deNarracao = a.id;
        p.clipes.push(c); ini += dur; n++;
      }
    }
    A().montarCena(); A().tlRender(); A().inspetor(); A().camadasLista(); A().setT(E().t); A().agendarSalvar();
    A().aviso(`${n} legendas criadas. Os tempos são proporcionais ao tamanho de cada trecho: confira e ajuste se precisar.`);
  };

  /* ---------- bloco no inspetor do clipe de áudio ---------- */
  LR.blocoAudio = (I, c) => {
    if (c.tipo !== 'audio') return;
    const caixa = document.createElement('div'); caixa.className = 'audio-extra';
    const g = document.createElement('div'); g.className = 'grade2';
    const num = (rotulo, chave, padrao, props) => {
      const l = document.createElement('label'); l.textContent = rotulo;
      const i = document.createElement('input'); i.type = 'number'; i.dataset.audio = chave; Object.assign(i, props); i.value = c[chave] == null ? padrao : c[chave];
      let tirou = false;
      i.oninput = () => { if (!tirou) { tirou = true; A().snap(); } const v = Math.max(0, +i.value || 0); if (v) c[chave] = v; else delete c[chave]; A().agendarSalvar(); };
      l.appendChild(i); g.appendChild(l);
    };
    num('Fade de entrada (s)', 'fadeIn', 0, { step: 0.5, min: 0 });
    num('Fade de saída (s)', 'fadeOut', 0, { step: 0.5, min: 0 });
    caixa.appendChild(g);
    const l = document.createElement('label'); l.textContent = 'Na narração, abaixar para';
    const s = document.createElement('select'); s.dataset.audio = 'abaixa';
    for (const [v, r] of [[0, 'não abaixar'], [0.5, '50% do volume'], [0.25, '25% do volume'], [0.12, '12% do volume']]) { const o = document.createElement('option'); o.value = v; o.textContent = r; s.appendChild(o); }
    s.value = c.abaixa || 0;
    s.onchange = () => { A().snap(); if (+s.value) c.abaixa = +s.value; else delete c.abaixa; A().agendarSalvar(); };
    l.appendChild(s); caixa.appendChild(l);
    const f = document.createElement('div'); f.className = 'fila';
    const bt = (rotulo, id, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = rotulo; b.dataset.audio = id; b.onclick = fn; f.appendChild(b); };
    if (c.texto) bt('💬 Legenda desta fala', 'legenda', () => LR.legendar([c]));
    bt('💬 Legendas de todas as falas', 'legendas', () => LR.legendar(E().proj.clipes.filter((o) => o.tipo === 'audio' && o.texto).sort((a, b) => a.ini - b.ini)));
    caixa.appendChild(f); I.appendChild(caixa);
  };
})();
