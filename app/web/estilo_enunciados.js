/* WTeX — estilo visual dos enunciados (teoremas, definições, exemplos…): troca a aparência sem mexer nos \newtheorem.
   O estilo vira um bloco no fim do preâmbulo, entre marcas de comentário:
     % >>> WTeX: estilo dos enunciados = caixa
     …\usepackage{mdframed} e um \surroundwithmdframed[…]{ambiente} para cada enunciado do documento…
     % <<< WTeX: estilo dos enunciados
   "Clássico" = sem bloco (amsthm puro: itálico nos teoremas, redondo nas definições). Trocar de novo troca o bloco; clássico o remove.
   Funções puras: lista, detecta(pre), aplica(pre, id, cfg) — o diálogo fica no fim do arquivo. */
(function (G) {
  'use strict';
  const MARCA_I = '% >>> WTeX: estilo dos enunciados = ', MARCA_F = '% <<< WTeX: estilo dos enunciados';
  const reBloco = /\n?% >>> WTeX: estilo dos enunciados = \w+[\s\S]*?% <<< WTeX: estilo dos enunciados[ \t]*\r?\n?/;
  // cor por tipo de enunciado (o \theoremstyle de cada um): teorema-like = azul, definição = verde, observação = cinza
  const CORES = { plain: ['wtexTeo', '3B6FD4'], definition: ['wtexDef', '2F8F4E'], remark: ['wtexObs', '6B7280'] };
  const MARGENS = 'innertopmargin=6pt,innerbottommargin=6pt,innerleftmargin=9pt,innerrightmargin=9pt,skipabove=6pt,skipbelow=6pt';
  const ESTILOS = [
    { id: 'classico', nome: 'Clássico', desc: 'Sem caixas: teoremas em itálico, definições e exemplos em texto redondo (padrão do amsthm).', pacotes: [], opcoes: () => null },
    { id: 'caixa', nome: 'Caixas coloridas', desc: 'Moldura arredondada com fundo claro, cor por tipo — como na apostila de Cálculo.', pacotes: ['mdframed'], opcoes: c => `linecolor=${c},backgroundcolor=${c}!8,linewidth=1pt,roundcorner=4pt,${MARGENS}` },
    { id: 'barra', nome: 'Barra lateral', desc: 'Só uma barra colorida à esquerda e um fundo suave; discreto e limpo.', pacotes: ['mdframed'], opcoes: c => `linecolor=${c},backgroundcolor=${c}!6,linewidth=2.4pt,topline=false,bottomline=false,rightline=false,innertopmargin=4pt,innerbottommargin=4pt,innerleftmargin=9pt,innerrightmargin=4pt,skipabove=6pt,skipbelow=6pt` },
    { id: 'fundo', nome: 'Fundo sombreado', desc: 'Sem linhas: apenas um bloco de fundo colorido claro.', pacotes: ['mdframed'], opcoes: c => `hidealllines=true,backgroundcolor=${c}!10,${MARGENS}` },
    { id: 'moldura', nome: 'Moldura simples', desc: 'Quadro preto de linha fina, sem cor — bom para impressão em preto e branco.', pacotes: ['mdframed'], opcoes: () => `linecolor=black,linewidth=0.7pt,${MARGENS}` }
  ];
  const porId = id => ESTILOS.find(e => e.id === id);
  const semCom = t => t.replace(/(^|[^\\])%[^\n]*/g, '$1');

  /** estilo gravado no preâmbulo: padrão do documento e exceções por tipo de enunciado ('classico' se não há bloco) */
  function ler(pre) {
    const m = /^%\s*>>>\s*WTeX: estilo dos enunciados\s*=\s*(\w+)/m.exec(pre), r = { def: m && porId(m[1]) ? m[1] : 'classico', over: {} };
    for (const o of pre.matchAll(/^%\s*WTeX-env\s+(\w+)\s*=\s*(\w+)/gm)) if (porId(o[2])) r.over[o[1]] = o[2];
    return r;
  }
  const detecta = pre => ler(pre).def;
  /** estilo em vigor para um tipo de enunciado (a exceção, se houver, senão o padrão) */
  const detectaEnv = (pre, env) => { const s = ler(pre); return s.over[env] || s.def; };
  /** enunciados do documento que recebem moldura: os declarados por \newtheorem (ou thmtools), sem os que já têm caixa própria */
  function ambientes(cfg) { return Object.values((cfg && cfg.thm) || {}).filter(d => !d.padrao && d.estilo !== 'caixa' && !d.caixa && /^[A-Za-z]+$/.test(d.nome)); }
  function bloco(def, over, cfg, pre) {
    const envs = ambientes(cfg), est = d => porId(over[d.nome] || def), com = envs.filter(d => est(d).id !== 'classico');
    if (!com.length) return '';
    const linhas = [MARCA_I + def];
    Object.keys(over).forEach(k => { if (envs.some(d => d.nome === k)) linhas.push('% WTeX-env ' + k + ' = ' + over[k]); });
    const tem = p => new RegExp('\\\\usepackage(?:\\[[^\\]]*\\])?\\{[^}]*\\b' + p + '\\b[^}]*\\}').test(semCom(pre));
    const pac = new Set(); com.forEach(d => est(d).pacotes.forEach(p => pac.add(p)));
    const cores = com.some(d => est(d).id !== 'moldura');
    (cores ? ['xcolor'] : []).concat([...pac]).forEach(p => { if (!tem(p)) linhas.push('\\usepackage{' + p + '}'); });          // \definecolor{…}{HTML} precisa do xcolor
    if (cores) new Set(com.filter(d => est(d).id !== 'moldura').map(d => (CORES[d.estilo] ? d.estilo : 'plain'))).forEach(k => linhas.push(`\\definecolor{${CORES[k][0]}}{HTML}{${CORES[k][1]}}`));
    com.forEach(d => linhas.push(`\\surroundwithmdframed[${est(d).opcoes(CORES[d.estilo] ? CORES[d.estilo][0] : CORES.plain[0])}]{${d.nome}}`));
    linhas.push(MARCA_F);
    return linhas.join('\n');
  }
  /** preâmbulo com o estilo trocado (env = só esse tipo de enunciado; sem env = todos, apagando as exceções); o bloco novo vai logo antes de \begin{document} */
  function aplica(pre, id, cfg, env) {
    const s = ler(pre); let def = s.def, over = s.over;
    if (env) { if (id === def) delete over[env]; else over[env] = id; } else { def = id; over = {}; }
    const p = pre.replace(reBloco, '\n');
    const b = bloco(def, over, cfg, p); if (!b) return p === pre ? pre : p;
    const k = p.lastIndexOf('\\begin{document}');
    if (k < 0) return p.replace(/\s*$/, '') + '\n\n' + b + '\n';
    return p.slice(0, k).replace(/\s*$/, '') + '\n\n' + b + '\n\n' + p.slice(k);
  }
  const api = { ESTILOS, ler, detecta, detectaEnv, aplica, ambientes, MARCA_I };
  G.TexEstiloEnunciados = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;

  /* ---- diálogo (só no navegador) ---- */
  if (typeof document === 'undefined') return;
  /** env: tipo do enunciado que está sendo editado (oferece "só este tipo"); sem env, vale para todos */
  function abre(env) {
    const W = G.WTeX; if (!W || !W.S || !W.S.doc) return;
    const cfg = W.S.doc.cfg, envs = ambientes(cfg), n = envs.length, esc = W.esc;
    const d0 = env && envs.find(d => d.nome === env), nomeEnv = d0 ? d0.titulo : '';
    let escopo = d0 ? 'env' : 'todos';
    const f = document.createElement('div'); f.className = 'dlg-fundo';
    const miniatura = e => `<span class="ee-mini ee-${e.id}"><b>Teorema 1.</b> <i>Texto…</i></span>`;
    const desenha = () => {
      const pre = W.S.doc.pre, atual = escopo === 'env' ? detectaEnv(pre, env) : detecta(pre);
      f.innerHTML = `<div class="dlg-pacotes dlg-estilos" role="dialog" aria-modal="true"><h3>Estilo dos enunciados</h3>
        ${d0 ? `<div class="seg ee-escopo"><button type="button" class="btn sm ${escopo === 'env' ? 'on' : ''}" data-escopo="env">Só “${esc(nomeEnv)}”</button><button type="button" class="btn sm ${escopo === 'todos' ? 'on' : ''}" data-escopo="todos">Todos os enunciados</button></div>` : ''}
        <p class="small muted">${n ? (escopo === 'env' ? `Vale para todos os blocos “${esc(nomeEnv)}” do documento (o estilo é por tipo de enunciado).` : `Vale para os ${n} tipos de enunciado do documento (${envs.map(d => esc(d.nome)).join(', ')}) e apaga as exceções por tipo.`) + ' Os \\newtheorem não são alterados: o estilo é um bloco no fim do preâmbulo; “Clássico” o remove.' : 'Este documento não declara enunciados com \\newtheorem; não há o que estilizar.'}</p>
        <div class="ee-lista">${ESTILOS.map(e => `<button type="button" class="ee-op ${e.id === atual ? 'on' : ''}" data-id="${e.id}" ${n ? '' : 'disabled'}>${miniatura(e)}<span class="ee-t"><b>${esc(e.nome)}</b>${e.id === atual ? ' <span class="muted small">(atual)</span>' : ''}<br><span class="small muted">${esc(e.desc)}${e.pacotes.length ? ' Pacote: ' + e.pacotes.join(', ') + '.' : ''}</span></span></button>`).join('')}</div>
        <div class="dlg-bt"><button type="button" class="btn" data-a="fechar">Fechar</button></div></div>`;
    };
    desenha();
    const fecha = () => { f.remove(); document.removeEventListener('keydown', tecla, true); };
    const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(); } };
    f.addEventListener('click', ev => {
      const es = ev.target.closest('[data-escopo]');
      if (es) { escopo = es.dataset.escopo; desenha(); return; }
      const op = ev.target.closest('.ee-op');
      if (op && !op.disabled) {
        const id = op.dataset.id, porEnv = escopo === 'env'; fecha();
        if (W.fechaTudo) W.fechaTudo(true);          // o campo em edição entra no documento antes de trocar o preâmbulo
        const doc = W.S.doc;
        if (id === (porEnv ? detectaEnv(doc.pre, env) : detecta(doc.pre))) return;
        W.transacao(() => { doc.pre = aplica(doc.pre, id, W.S.doc.cfg, porEnv ? env : undefined); W.S.doc = W.P.parse(W.textoCompleto()); return true; });
        W.aviso && W.aviso(`Estilo ${porEnv ? 'de “' + nomeEnv + '”' : 'dos enunciados'}: ${porId(id).nome}` + (porId(id).pacotes.length ? ' (pacote mdframed — se faltar, o WTeX oferece instalar ao compilar)' : ''), 6000);
      } else if (ev.target.closest('[data-a="fechar"]') || ev.target === f) fecha();
    });
    document.addEventListener('keydown', tecla, true); document.body.appendChild(f);
  }
  G.TexEstiloEnunciados.abre = abre;
})(typeof window !== 'undefined' ? window : globalThis);
