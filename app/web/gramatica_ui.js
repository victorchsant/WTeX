/* WTeX — verificação de gramática (núcleo): usado pela aba Ferramentas > Gramática e pela verificação automática enquanto se escreve.
   Parte o texto em trechos, manda ao LanguageTool local só os trechos que mudaram (cache), aplica o glossário de Matemática/Exatas e as regras de estilo próprias
   e entrega os apontamentos ao painel Problemas (sublinhado + correção). */
(function () {
  'use strict';
  const T = window.WTeX, G = window.TexGramatica;
  if (!T || !G) return;
  const cache = new Map(), exCache = {}, ouvintes = new Set();
  const est = { ocupado: false, ultimoTexto: '', ultimoResumo: null, timer: 0 };
  const opc = () => T.opc || {};
  const salva = () => { try { T.salvaOpc && T.salvaOpc(); } catch (e) { /* sem opções */ } };

  async function exatas(idioma) {
    const lg = String(idioma || 'pt').split('-')[0].toLowerCase();
    if (!exCache[lg]) { let r = {}; try { r = await T.api('/api/gramatica/exatas?idioma=' + lg); } catch (e) { r = {}; } exCache[lg] = { gloss: new Set((r.glossario || []).map(w => w.toLowerCase())), regras: r.regras || [], desabilitadas: r.desabilitadas || [] }; }
    return exCache[lg];
  }
  /** verifica o documento aberto. opcoes: { idioma: 'auto'|código, onMsg(texto) } -> { ok, itens, descartados, novos, lotes, idioma, ms } ou { ok:false, erro } */
  async function analisa(texto, opcoes) {
    opcoes = opcoes || {}; const msg = t => { if (opcoes.onMsg) opcoes.onMsg(t); }, t0 = performance.now();
    let aviso = '', motorUsado = '';
    const sel = opcoes.idioma || 'auto', idioma = sel === 'auto' ? G.idioma(texto) : sel, ex = await exatas(idioma);
    const ls = G.lotes(texto, 6000), todos = []; let desc = 0, novos = 0, so = false;
    let motor = 'languagetool'; try { const e = await T.api('/api/gramatica/estado'); so = e.motor_em_uso === 'wtex'; motor = e.motor_em_uso; motorUsado = e.motor_em_uso; } catch (x) { so = false; }          // revisor embutido: só as regras de estilo do WTeX (sem LanguageTool)
    for (let k = 0; k < ls.length; k++) {
      const l = ls[k]; if (so) { todos.push(...G.regrasProprias(texto, l, ex.regras)); continue; }
      const chave = motor + '\u0000' + idioma + '\u0000' + ex.desabilitadas.join(',') + '\u0000' + JSON.stringify(l.anotacao); let ms = cache.get(chave);
      if (!ms) {
        msg((cache.size ? '' : '(a primeira verificação de cada idioma carrega as regras e pode levar até ~20 s; as seguintes são rápidas) ') + `Verificando ${k + 1}/${ls.length}…`);
        const r = await T.post('/api/gramatica/verificar', { anotacao: l.anotacao, idioma, desabilitadas: ex.desabilitadas });
        if (!r.ok) return { ok: false, erro: r.erro || 'Falhou.' };
        if (r.aviso) aviso = r.aviso;
        ms = r.matches || []; cache.set(chave, ms); if (cache.size > 600) cache.delete(cache.keys().next().value); novos++;
      }
      const m = G.mapeia(texto, l, ms); desc += m.descartados;
      const doRevisor = G.filtraGlossario(m.itens, texto, ex.gloss, idioma);
      todos.push(...doRevisor, ...G.regrasProprias(texto, l, ex.regras).filter(p => {
        if (!/^WTEX_G_/.test(p.regra)) return true;
        const junto = doRevisor.filter(d => d.ini < p.fim && d.fim > p.ini);
        junto.forEach(d => { if (p.sug.length && d.sug.some(s => (' ' + s.toLowerCase() + ' ').includes(' ' + p.sug[0].toLowerCase() + ' '))) d.explicaComo = p.regra; });          // a troca do revisor contém a nossa: a explicação específica vale mais
        return !junto.length;
      }));
    }
    todos.sort((a, b) => a.ini - b.ini);
    return { ok: true, itens: todos, descartados: desc, novos, lotes: ls.length, idioma, motor: motorUsado, aviso, ms: performance.now() - t0 };
  }
  /** verifica o documento aberto e põe os apontamentos no painel Problemas */
  async function verifica(opcoes) {
    const texto = T.problemas.textoAtual(), r = await analisa(texto, opcoes);
    if (!r.ok) return r;
    T.problemas.defineGramatica(texto, r.itens);
    est.ultimoTexto = texto; est.ultimoResumo = { total: r.itens.length, idioma: r.idioma, lotes: r.lotes, novos: r.novos, descartados: r.descartados, ms: r.ms };
    return r;
  }
  const avisa = r => ouvintes.forEach(f => { try { f(r); } catch (e) { /* ouvinte morto */ } });

  /* ---- verificação automática enquanto se escreve (opção em Ferramentas > Gramática) ---- */
  function agenda() {
    if (!opc().gramAuto) return; clearTimeout(est.timer);
    est.timer = setTimeout(rodaAuto, 2500);          // espera você parar de digitar
  }
  async function rodaAuto() {
    if (!opc().gramAuto) return;
    if (est.ocupado) { agenda(); return; }
    let texto; try { texto = T.problemas.textoAtual(); } catch (e) { return; }
    if (texto === est.ultimoTexto) return;
    est.ocupado = true; avisa({ auto: true, ocupado: true });
    try {
      let e = null; try { e = await T.api('/api/gramatica/estado'); } catch (x) { e = null; }
      if (!e || (e.motor_em_uso === 'languagetool' && (!e.instalado || !e.java))) { opc().gramAuto = false; salva(); T.aviso('Verificação de gramática automática desligada: falta instalar o LanguageTool (Ferramentas > Gramática).', 5000); avisa({ auto: true, desligou: true }); return; }
      const r = await verifica({ idioma: opc().gramIdioma || 'auto' });
      avisa(Object.assign({ auto: true }, r));
    } catch (x) { avisa({ auto: true, ok: false, erro: x.message }); }
    finally { est.ocupado = false; avisa({ auto: true, ocupado: false }); }
    try { if (T.problemas.textoAtual() !== est.ultimoTexto) agenda(); } catch (x) { /* sem documento */ }          // escreveu durante a verificação: roda de novo
  }
  function defineAuto(ligado) {
    opc().gramAuto = !!ligado; salva();
    if (ligado) { est.ultimoTexto = ''; agenda(); rodaAuto(); } else clearTimeout(est.timer);
  }
  const hooksAnt = { aoMudouDoc: T.hooks.aoMudouDoc, aoCod: T.hooks.aoCod };
  T.hooks.aoMudouDoc = function () { if (hooksAnt.aoMudouDoc) hooksAnt.aoMudouDoc.apply(this, arguments); agenda(); };
  T.hooks.aoCod = function () { if (hooksAnt.aoCod) hooksAnt.aoCod.apply(this, arguments); agenda(); };
  if (opc().gramAuto) setTimeout(agenda, 4000);          // já estava ligada na última vez: volta a valer depois da primeira edição

  window.TexGramaticaUI = {
    verifica, analisa, defineAuto, agenda,
    ouve(f) { ouvintes.add(f); return () => ouvintes.delete(f); },
    resumo: () => est.ultimoResumo, ocupado: () => est.ocupado,
    async adicionaPalavra(p) { const r = await T.post('/api/gramatica/dicionario', { palavra: p }); Object.keys(exCache).forEach(k => delete exCache[k]); return r.ok; }
  };
})();
