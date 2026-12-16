/* WTeX — leitura do .tex em blocos, numeração e referências.
   Regra de ouro: serializar(parse(texto)) === texto. Cada bloco guarda o texto original (src) e o espaço depois dele (ws);
   só o que o usuário edita é regravado. O que o programa não entende vira bloco "bruto" e volta idêntico. */
(function (G) {
  'use strict';

  const SEC = { part: -1, chapter: 0, section: 1, subsection: 2, subsubsection: 3, paragraph: 4, subparagraph: 5 };
  const MATH_ENVS = new Set(['equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'multline', 'multline*', 'eqnarray', 'eqnarray*', 'displaymath', 'flalign', 'flalign*', 'alignat', 'alignat*']);
  const LIST_ENVS = new Set(['itemize', 'enumerate', 'description']);
  const TEXT_ENVS = new Set(['center', 'quote', 'quotation', 'flushleft', 'flushright', 'abstract']);
  const FLOAT_ENVS = new Set(['figure', 'figure*', 'table', 'table*']);
  const VERBATIM = new Set(['verbatim', 'verbatim*', 'lstlisting', 'minted', 'comment']);
  const RAW_CMDS = new Set(['printindex', 'printbibliography', 'makeindex', 'maketitle', 'tableofcontents', 'listoffigures', 'listoftables', 'newpage', 'clearpage', 'cleardoublepage', 'pagebreak', 'bibliography', 'bibliographystyle',
    'appendix', 'input', 'include', 'newcommand', 'renewcommand', 'providecommand', 'def', 'DeclareMathOperator', 'usepackage', 'newtheorem', 'theoremstyle', 'numberwithin',
    'setcounter', 'addtocounter', 'vspace', 'hspace', 'bigskip', 'medskip', 'smallskip', 'setlength', 'graphicspath', 'label', 'printbibliography', 'frontmatter', 'mainmatter', 'backmatter',
    'newenvironment', 'renewenvironment', 'let', 'newif', 'newgeometry', 'restoregeometry', 'tikzset', 'pgfplotsset', 'usetikzlibrary', 'lstset', 'newtcolorbox', 'newmdenv', 'newlength', 'newsavebox', 'pgfmathsetmacro', 'AtBeginDocument', 'gdef', 'xdef', 'edef', 'geometry', 'pagestyle', 'thispagestyle', 'hypersetup', 'title', 'author', 'date', 'thanks', 'keywords', 'subjclass']);
  const DEFAULT_THM = {
    theorem: 'Theorem', lemma: 'Lemma', proposition: 'Proposition', corollary: 'Corollary', definition: 'Definition', example: 'Example', remark: 'Remark', conjecture: 'Conjecture',
    claim: 'Claim', notation: 'Notation', problem: 'Problem', question: 'Question', fact: 'Fact', assumption: 'Assumption', exercise: 'Exercise', observation: 'Observation',
    hypothesis: 'Hypothesis', axiom: 'Axiom', thm: 'Theorem', lem: 'Lemma', prop: 'Proposition', cor: 'Corollary', defn: 'Definition', dfn: 'Definition', rem: 'Remark', rmk: 'Remark',
    ex: 'Example', conj: 'Conjecture', teorema: 'Teorema', lema: 'Lema', proposicao: 'Proposição', corolario: 'Corolário', definicao: 'Definição', exemplo: 'Exemplo', observacao: 'Observação'
  };
  const STYLE_OF = { definition: 'definition', example: 'definition', exercise: 'definition', problem: 'definition', question: 'definition', notation: 'definition', assumption: 'definition',
    remark: 'remark', note: 'remark', claim: 'remark', fact: 'plain', observation: 'remark', rem: 'remark', rmk: 'remark', ex: 'definition', defn: 'definition', dfn: 'definition',
    definicao: 'definition', exemplo: 'definition', observacao: 'remark' };

  // ---------------------------------------------------------------- utilidades de texto
  /** índice da chave que fecha a aberta em s[i] (ignora \{ \} e comentários); -1 se não achar */
  function fechaChave(s, i, abre = '{', fecha = '}') {
    let d = 0;
    for (let k = i; k < s.length; k++) {
      const c = s[k];
      if (c === '\\') { k++; continue; }
      if (c === '%') { while (k < s.length && s[k] !== '\n') k++; continue; }
      if (c === abre) d++;
      else if (c === fecha) { d--; if (d === 0) return k; }
    }
    return -1;
  }

  /** fim do \end{nome} que fecha o \begin{nome} cujo "}" está antes de `de`; devolve {ini, fim} */
  function fimAmbiente(s, de, nome) {
    if (VERBATIM.has(nome)) {
      const p = s.indexOf('\\end{' + nome + '}', de);
      return p < 0 ? null : { ini: p, fim: p + nome.length + 6 };
    }
    const re = /(?<!\\)%[^\n]*|\\(begin|end)\{([^}\n]*)\}/g;
    re.lastIndex = de;
    let d = 1, m;
    while ((m = re.exec(s))) {
      if (m[1] === undefined) continue;
      if (m[2] !== nome) continue;
      if (m[1] === 'begin') d++;
      else if (--d === 0) return { ini: m.index, fim: m.index + m[0].length };
    }
    return null;
  }

  function semComentarios(s) {
    return s.replace(/(^|[^\\])%[^\n]*/g, '$1');
  }

  function fimDaLinha(s, i) {
    const p = s.indexOf('\n', i);
    return p < 0 ? s.length : p;
  }

  /** "a=1, b={x,y}, c" -> { a: '1', b: 'x,y', c: 'true' } */
  function parseOpts(txt) {
    const r = {}, partes = []; let d = 0, ini = 0;
    for (let q = 0; q <= txt.length; q++) {
      const c = txt[q];
      if (c === '{' || c === '[') d++; else if (c === '}' || c === ']') d--;
      else if ((c === ',' && d === 0) || q === txt.length) { partes.push(txt.slice(ini, q)); ini = q + 1; }
    }
    for (const x of partes) { const e = x.indexOf('='); if (e > 0) r[x.slice(0, e).trim()] = x.slice(e + 1).trim().replace(/^\{|\}$/g, ''); else if (x.trim()) r[x.trim()] = 'true'; }
    return r;
  }
  /** opções de mdframed/tcolorbox -> aparência da caixa (cores por nome, espessura em pt, lados com linha) */
  function caixaDeOpts(o) {
    const num = v => { const n = parseFloat(v); return isNaN(n) ? null : n; }, falso = k => o[k] === 'false';
    return { linha: o.linecolor || o.colframe || null, fundo: o.backgroundcolor || o.colback || null, larg: num(o.linewidth || o.boxrule), raio: num(o.roundcorner || o.arc),
      lados: { t: !falso('topline'), b: !falso('bottomline'), l: !falso('leftline'), r: !falso('rightline') } };
  }
  const CAIXAS_GENERICAS = /^(mdframed|framed|tcolorbox|shaded|snugshade|leftbar)$/;

  // ---------------------------------------------------------------- preâmbulo: teoremas, macros, idioma
  function lerPreambulo(texto) {
    const t = semComentarios(texto);
    const cfg = { thm: {}, macros: {}, macrosTxt: {}, eqDentro: null, proofname: null, classe: '', titulo: '', autor: '', data: '', idioma: 'en' };
    let m;
    const cls = /\\documentclass(?:\[[^\]]*\])?\{([^}]*)\}/.exec(t);
    if (cls) cfg.classe = cls[1];
    const ee = /^%\s*>>>\s*WTeX: estilo dos enunciados\s*=\s*(\w+)/m.exec(texto);          // bloco gravado pelo WTeX (estilo_enunciados.js); está num comentário, por isso lê o texto bruto
    if (ee) cfg.estiloEnun = ee[1];
    cfg.estiloEnv = {}; for (const o of texto.matchAll(/^%\s*WTeX-env\s+(\w+)\s*=\s*(\w+)/gm)) cfg.estiloEnv[o[1]] = o[2];          // exceções por tipo de enunciado
    const babel = /\\usepackage\[([^\]]*)\]\{babel\}/.exec(t);
    if (babel && /portug|brazil/i.test(babel[1])) cfg.idioma = 'pt';
    else if (babel && /spanish/i.test(babel[1])) cfg.idioma = 'es';
    else if (babel && /french/i.test(babel[1])) cfg.idioma = 'fr';
    // \theoremstyle e \newtheorem, na ordem em que aparecem
    const re = /\\theoremstyle\{(\w+)\}|\\newtheorem(\*?)\{(\w+)\}(?:\[(\w+)\])?\{([^}]*)\}(?:\[(\w+)\])?/g;
    let estilo = 'plain';
    while ((m = re.exec(t))) {
      if (m[1]) { estilo = m[1]; continue; }
      cfg.thm[m[3]] = { nome: m[3], titulo: m[5], estrela: !!m[2], compartilha: m[4] || null, dentro: m[6] || null, estilo };
    }
    { // thmtools: \declaretheorem[name=Teorema, sibling=outro, numberwithin=section, numbered=no, style=…]{nome}
      const estilosThm = {}; for (const ms of t.matchAll(/\\declaretheoremstyle\s*(?:\[((?:[^\[\]]|\[[^\]]*\])*)\])?\s*\{(\w[\w-]*)\}/g)) estilosThm[ms[2]] = ms[1] || '';
      const reD = /\\declaretheorem\s*(?:\[((?:[^\[\]]|\[[^\]]*\])*)\])?\s*\{(\w+)\}/g;
      while ((m = reD.exec(t))) {
        const o = parseOpts(m[1] || ''), nome = m[2];
        let est = o.style || 'plain'; if (estilosThm[est] !== undefined) est = /itshape|slshape/.test(estilosThm[est]) ? 'plain' : 'definition';
        cfg.thm[nome] = { nome, titulo: o.name || (nome[0].toUpperCase() + nome.slice(1)), estrela: o.numbered === 'no' || o.numbered === 'false', compartilha: o.sibling || o.sharenumber || null, dentro: o.numberwithin || null, estilo: est };
      }
    }
    for (const [k, v] of Object.entries(DEFAULT_THM)) if (!cfg.thm[k]) cfg.thm[k] = { nome: k, titulo: v, estrela: false, compartilha: null, dentro: null, estilo: STYLE_OF[k] || 'plain', padrao: true };
    cfg.beamer = cfg.classe === 'beamer';          // slides: a estrutura de enunciados muda (quadros, blocos, teoremas sem número)
    if (cfg.beamer) {
      cfg.beamerNumerado = /\\setbeamertemplate\s*\{theorems\}\s*\[[^\]]*numbered/.test(t);          // no beamer os teoremas não têm número, a menos que o preâmbulo peça
      const pt = cfg.idioma === 'pt', es = cfg.idioma === 'es', fr = cfg.idioma === 'fr';
      const nomes = { theorem: pt ? 'Teorema' : es ? 'Teorema' : fr ? 'Théorème' : 'Theorem', corollary: pt ? 'Corolário' : es ? 'Corolario' : fr ? 'Corollaire' : 'Corollary', definition: pt ? 'Definição' : es ? 'Definición' : fr ? 'Définition' : 'Definition',
        definitions: pt ? 'Definições' : 'Definitions', fact: pt ? 'Fato' : es ? 'Hecho' : fr ? 'Fait' : 'Fact', lemma: pt ? 'Lema' : es ? 'Lema' : fr ? 'Lemme' : 'Lemma', example: pt ? 'Exemplo' : es ? 'Ejemplo' : fr ? 'Exemple' : 'Example', examples: pt ? 'Exemplos' : 'Examples' };
      for (const [k, v] of Object.entries(nomes)) { if (!cfg.thm[k] || cfg.thm[k].padrao) cfg.thm[k] = { nome: k, titulo: v, estrela: false, compartilha: null, dentro: null, estilo: STYLE_OF[k] || (k === 'example' || k === 'examples' || k === 'definition' || k === 'definitions' ? 'definition' : 'plain') }; }          // os ambientes que o beamer já traz (padrao=false: aparecem no seletor de tipo)
      for (const [k, v] of Object.entries({ block: 'Bloco', alertblock: 'Bloco de alerta', exampleblock: 'Bloco de exemplo' })) cfg.thm[k] = { nome: k, titulo: v, estrela: false, compartilha: null, dentro: null, estilo: 'plain', blocoBeamer: true };
    }
    if (/\\numberwithin\{equation\}\{(\w+)\}/.test(t)) cfg.eqDentro = /\\numberwithin\{equation\}\{(\w+)\}/.exec(t)[1];
    else if (/\\(?:re)?newcommand\*?\{\\theequation\}\{\\thesection\./.test(t)) cfg.eqDentro = 'section';
    if ((m = /\\renewcommand\*?\{\\proofname\}\{([^}]*)\}/.exec(t))) cfg.proofname = m[1];
    { const mq = /\\(?:re)?newcommand\*?\s*\{?\\qedsymbol\}?\s*\{|\\def\\qedsymbol\s*\{/.exec(t);          // símbolo de fim de prova do documento (\renewcommand{\qedsymbol}{$\blacksquare$})
      if (mq) { let d = 1, k = mq.index + mq[0].length; while (k < t.length && d) { const c = t[k]; if (c === '\\') k++; else if (c === '{') d++; else if (c === '}') d--; k++; } cfg.qedsymbol = t.slice(mq.index + mq[0].length, k - 1); } }
    // macros (KaTeX): \newcommand{\x}[n]{...}  \newcommand\x{...}  \DeclareMathOperator{\x}{...}  \def\x{...}
    const reMac = /\\(?:re)?newcommand\*?\s*(?:\{(\\[A-Za-z]+)\}|(\\[A-Za-z]+))\s*(?:\[(\d)\])?\s*(\[[^\]]*\])?\s*\{|\\providecommand\*?\s*(?:\{(\\[A-Za-z]+)\}|(\\[A-Za-z]+))\s*(?:\[(\d)\])?\s*(\[[^\]]*\])?\s*\{|\\DeclareMathOperator(\*?)\s*\{(\\[A-Za-z]+)\}\s*\{|\\def\s*(\\[A-Za-z]+)((?:#\d)*)\s*\{/g;
    while ((m = reMac.exec(t))) {
      const abre = m.index + m[0].length - 1;
      const fim = fechaChave(t, abre);
      if (fim < 0) continue;
      const corpo = t.slice(abre + 1, fim);
      if (m[10]) { cfg.macros[m[10]] = (m[9] ? '\\operatorname*{' : '\\operatorname{') + corpo + '}'; cfg.macrosTxt[m[10]] = { n: 0, corpo: corpo }; continue; }
      if (m[11]) { cfg.macros[m[11]] = corpo; cfg.macrosTxt[m[11]] = { n: (m[12] || '').length / 2, corpo }; continue; }
      const nome = m[1] || m[2] || m[5] || m[6];
      const n = +(m[3] || m[7] || 0);
      if (m[4] || m[8]) continue;            // argumento opcional com valor padrão: o KaTeX não suporta
      cfg.macros[nome] = corpo; cfg.macrosTxt[nome] = { n, corpo };
    }
    // cores: \definecolor{nome}{modelo}{valores}
    cfg.cores = {};
    const reCor = /\\definecolor\s*\{([^}]+)\}\s*\{(rgb|RGB|HTML|gray|cmyk)\}\s*\{([^}]*)\}/g;
    while ((m = reCor.exec(t))) {
      const v = m[3].split(',').map(x => x.trim()), f = x => Math.round(Math.max(0, Math.min(1, +x)) * 255); let css = null;
      if (m[2] === 'rgb' && v.length === 3) css = `rgb(${f(v[0])},${f(v[1])},${f(v[2])})`;
      else if (m[2] === 'RGB' && v.length === 3) css = `rgb(${+v[0]},${+v[1]},${+v[2]})`;
      else if (m[2] === 'HTML') css = '#' + m[3].trim();
      else if (m[2] === 'gray') css = `rgb(${f(v[0])},${f(v[0])},${f(v[0])})`;
      else if (m[2] === 'cmyk' && v.length === 4) { const [c, mg, y, k] = v.map(Number); css = `rgb(${Math.round(255 * (1 - c) * (1 - k))},${Math.round(255 * (1 - mg) * (1 - k))},${Math.round(255 * (1 - y) * (1 - k))})`; }
      if (css) cfg.cores[m[1].trim()] = css;
    }
    // caixas (\newmdenv, \newtcolorbox) e ambientes do usuário (\newenvironment{defin}[1][Definição]{\begin{defbox}\textbf{#1.}…}{…}):
    // os que abrem uma caixa com um título viram "enunciados" do documento (numeração, cor, Estrutura); os de lista continuam listas
    cfg.caixas = {};
    const reCx = /\\newmdenv\s*(?:\[((?:[^\[\]]|\[[^\]]*\])*)\])?\s*\{(\w+)\}|\\newtcolorbox\s*(?:\[[^\]]*\])?\{(\w+)\}(?:\[[^\]]*\])*\s*\{/g;
    while ((m = reCx.exec(t))) {
      if (m[2]) cfg.caixas[m[2]] = caixaDeOpts(parseOpts(m[1] || ''));
      else { const ab = m.index + m[0].length - 1, fi = fechaChave(t, ab); if (fi > 0) cfg.caixas[m[3]] = caixaDeOpts(parseOpts(t.slice(ab + 1, fi))); }
    }
    const contReset = {};
    for (const mc of t.matchAll(/\\newcounter\{(\w+)\}\s*(?:\[(\w+)\])?/g)) contReset[mc[1]] = mc[2] || null;
    cfg.listEnvs = new Set(); cfg.envs = {}; cfg.textEnvs = new Set(); cfg.provaEnvs = {};
    const reEnv = /\\(?:re)?newenvironment\*?\s*\{([^}]+)\}\s*(?:\[(\d)\]\s*)?(?:\[([^\]]*)\]\s*)?\{/g;
    while ((m = reEnv.exec(t))) {
      const nome = m[1].trim(), abre = m.index + m[0].length - 1, fim = fechaChave(t, abre); if (fim < 0) continue;
      const begin = t.slice(abre + 1, fim);
      const ehLista = /\\begin\{(?:list|itemize|enumerate|description|trivlist)\}|\\trivlist\b/.test(begin);
      if (ehLista) cfg.listEnvs.add(nome);
      const pr = /^\s*\\begin\{proof\}(?:\[([^\]]*)\])?\s*$/.exec(begin);          // \newenvironment{solucao}{\begin{proof}[Solução]}{\end{proof}}: vale como demonstração com outro nome
      if (pr) { cfg.provaEnvs[nome] = pr[1] || ''; continue; }
      const cx = /\\begin\{(\w+)\}/.exec(begin);
      const caixa = cx && (cfg.caixas[cx[1]] || (CAIXAS_GENERICAS.test(cx[1]) ? {} : null));
      if (!caixa) { if (!ehLista) cfg.textEnvs.add(nome); continue; }
      let titulo = nome, modelo = null, contador = null, corTitulo = null, ponto = '', quebra = false;
      const resto = begin.slice(cx.index + cx[0].length), tb = /\\textbf\s*\{/.exec(resto);
      if (tb) {
        const ini = tb.index + tb[0].length - 1, f = fechaChave(resto, ini);
        let txt = f > 0 ? resto.slice(ini + 1, f) : '';
        const cc = /\\(?:text)?color\s*\{([^}]*)\}/.exec(txt); if (cc) corTitulo = cc[1];
        txt = txt.replace(/\\color\s*\{[^}]*\}/g, '').replace(/\\textcolor\s*\{[^}]*\}\s*\{([^{}]*)\}/g, '$1').replace(/\\!/g, '').trim();
        const th = /\\the(\w+)/.exec(txt); if (th) { contador = th[1]; txt = txt.replace(/\\the\w+/, '').trim(); }
        if (/\.$/.test(txt)) { ponto = '.'; txt = txt.replace(/\.$/, '').trim(); }
        if (txt.includes('#1')) { modelo = txt; titulo = txt.replace('#1', m[3] !== undefined ? m[3] : nome); } else titulo = txt || nome;
        quebra = f > 0 && /^\s*\\par\b/.test(resto.slice(f + 1));
      }
      const d = { nome, titulo, modelo, optDefault: m[3] !== undefined ? m[3] : '', optTitulo: modelo !== null, estrela: !contador, compartilha: null, dentro: contador ? (contReset[contador] || null) : null,
        estilo: 'caixa', caixa, corTitulo, ponto, quebra };
      cfg.envs[nome] = d;
      if (!ehLista) cfg.thm[nome] = d;
    }
    // numeração das seções (\renewcommand{\thesection}{1.\arabic{section}}) e títulos sem número (\titleformat com rótulo vazio)
    { const mp = /\\renewcommand\*?\s*\{\\thesection\}\s*\{([^{}]*?)\\arabic\{section\}([^{}]*)\}/.exec(t); cfg.secPre = mp ? mp[1] : ''; cfg.secPos = mp ? mp[2] : ''; }
    cfg.semNumero = new Set(); cfg.secCor = {};
    for (const mt of t.matchAll(/\\titleformat\*?\s*\{\\(chapter|section|subsection|subsubsection|paragraph)\}(?:\[[^\]]*\])?\s*\{((?:[^{}]|\{(?:[^{}]|\{[^{}]*\})*\})*)\}\s*\{((?:[^{}]|\{[^{}]*\})*)\}/g)) {
      const nv = { chapter: 0, section: 1, subsection: 2, subsubsection: 3, paragraph: 4 }[mt[1]];
      if (!mt[3].trim()) cfg.semNumero.add(nv);
      const cc = /\\color\s*\{([^}]*)\}/.exec(mt[2]); if (cc) cfg.secCor[nv] = cc[1];
    }
    // macros que avançam um contador e criam um rótulo (ex.: \refitem{chave}{texto}): cada uso recebe o número seguinte
    cfg.macrosContador = {};
    for (const [nome, mac] of Object.entries(cfg.macrosTxt)) {
      const passos = {}; let m2; const rePasso = /\\(?:refstepcounter|stepcounter)\{([^}]+)\}/g;
      while ((m2 = rePasso.exec(mac.corpo))) passos[m2[1]] = (passos[m2[1]] || 0) + 1;
      if (!Object.keys(passos).length) continue;
      const lab = /\\label\{([^}]*)\}/.exec(mac.corpo);
      cfg.macrosContador[nome] = { n: mac.n, passos, rotulo: lab ? lab[1] : null };
    }
    // quantas \footnote cada macro do usuário produz (\cor{texto}{nota} etc.), para a numeração das notas
    cfg.macrosNotas = {};
    const notasDe = (txt, prof) => {
      let n = (txt.match(/\\footnote\b/g) || []).length;
      if (prof < 4) for (const [nome, mac] of Object.entries(cfg.macrosTxt)) { const usos = (txt.match(new RegExp(nome.replace(/\\/g, '\\\\') + '(?![A-Za-z])', 'g')) || []).length; if (usos) n += usos * notasDe(mac.corpo, prof + 1); }
      return n;
    };
    for (const [nome, mac] of Object.entries(cfg.macrosTxt)) { const n = notasDe(mac.corpo, 1); if (n) cfg.macrosNotas[nome] = n; }
    // \newif\ifX (e \Xtrue logo em seguida = começa verdadeiro) e as macros que mexem em flags / definem macros com \gdef
    cfg.flagsIni = {};
    for (const mn of t.matchAll(/\\newif\s*\\if(\w+)(\s*\\\1true)?/g)) cfg.flagsIni[mn[1]] = !!mn[2];
    const tokenEstado = new RegExp('\\\\(?:' + (Object.keys(cfg.flagsIni).map(f => f + '(?:true|false)|if' + f).concat(['[gx]?def', 'edef']).join('|')) + ')(?![A-Za-z])');
    cfg.macrosEstado = new Set();
    for (let rodada = 0; rodada < 5; rodada++) for (const [nome, mac] of Object.entries(cfg.macrosTxt)) {
      if (cfg.macrosEstado.has(nome)) continue;
      if (tokenEstado.test(mac.corpo) || [...cfg.macrosEstado].some(o => mac.corpo.includes(o + '') && new RegExp(o.replace(/\\/g, '\\\\') + '(?![A-Za-z])').test(mac.corpo))) cfg.macrosEstado.add(nome);
    }
    const pega = c => { const mm = new RegExp('\\\\' + c + '\\s*(?:\\[[^\\]]*\\])?\\{').exec(t); if (!mm) return ''; const a = mm.index + mm[0].length - 1; const f = fechaChave(t, a); return f < 0 ? '' : t.slice(a + 1, f); };
    cfg.titulo = pega('title'); cfg.autor = pega('author'); cfg.data = pega('date');
    return cfg;
  }

  // ---------------------------------------------------------------- leitura dos blocos
  function lerSecao(s, i) {
    const m = /^\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)(\*?)/.exec(s.slice(i, i + 20));
    if (!m) return null;
    let j = i + m[0].length;
    while (s[j] === ' ') j++;
    let curto = '';
    if (s[j] === '[') { const f = fechaChave(s, j, '[', ']'); if (f < 0) return null; curto = s.slice(j + 1, f); j = f + 1; }
    while (s[j] === ' ') j++;
    if (s[j] !== '{') return null;
    const f = fechaChave(s, j);
    if (f < 0) return null;
    const tIni = j + 1, tFim = f;
    let fim = f + 1;
    const lab = /^[ \t]*\n?[ \t]*\\label\{[^}\n]*\}/.exec(s.slice(fim, fim + 120));
    if (lab) fim += lab[0].length;
    return { kind: 'secao', end: fim, meta: { nivel: SEC[m[1]], cmd: m[1], estrela: !!m[2], tIni: tIni - i, tFim: tFim - i } };
  }

  /** condicionais do TeX: acha o \else e o \fi do \ifX que abre em s[..j) (aninhados contam); flags = \newif conhecidos */
  const IFS_TEX = /^(ifx|ifnum|ifdim|ifodd|ifcase|ifdefined|ifundefined|iftrue|iffalse|ifvmode|ifhmode|ifmmode|ifcat|ifinner|ifvoid|ifhbox|ifvbox|ifeof)$/;
  function acharFi(s, j, b, flags) {
    const re = /\\([A-Za-z]+)(?![A-Za-z])/g; re.lastIndex = j; let d = 0, m, el = -1;
    while ((m = re.exec(s)) && m.index < b) {
      const ls = s.lastIndexOf('\n', m.index) + 1; if (s.slice(ls, m.index).replace(/\\%/g, '').includes('%')) continue;          // dentro de comentário
      const n = m[1];
      if (n === 'fi') { if (d === 0) return { elseIni: el, elseFim: el >= 0 ? el + 5 : -1, fiIni: m.index, fim: m.index + m[0].length }; d--; }
      else if (n === 'else') { if (d === 0 && el < 0) el = m.index; }
      else if (n.startsWith('if') && ((flags && n.slice(2) in flags) || IFS_TEX.test(n))) d++;
    }
    return null;
  }
  /** executa, sem desenhar, o que o texto faz com o estado do TeX (\Xtrue/\Xfalse, \gdef/\def), expandindo as macros do usuário que mexem nele */
  function simulaEstado(t, est, cfg, prof) {
    let i = 0;
    while (i < t.length) {
      i = t.indexOf('\\', i); if (i < 0) break;
      const m = /^\\([A-Za-z]+)/.exec(t.slice(i, i + 60)); if (!m) { i += 2; continue; }
      const nome = m[1]; let j = i + m[0].length;
      const mt = /^(\w+?)(true|false)$/.exec(nome);
      if (mt && mt[1] in est.flags) { est.flags[mt[1]] = mt[2] === 'true'; i = j; continue; }
      if (nome.startsWith('if') && nome.slice(2) in est.flags) {
        const f = acharFi(t, j, t.length, est.flags);
        if (f) { const v = est.flags[nome.slice(2)], a1 = f.elseIni >= 0 ? f.elseIni : f.fiIni; simulaEstado(v ? t.slice(j, a1) : (f.elseIni >= 0 ? t.slice(f.elseFim, f.fiIni) : ''), est, cfg, prof + 1); i = f.fim; continue; }
      }
      if (/^(gdef|def|edef|xdef)$/.test(nome)) {
        const mm = /^\s*\\([A-Za-z]+)((?:#\d)*)\s*\{/.exec(t.slice(j, j + 120));
        if (mm) { const ab = j + mm[0].length - 1, fi = fechaChave(t, ab); if (fi > 0) { est.defs['\\' + mm[1]] = { n: mm[2].length / 2, corpo: t.slice(ab + 1, fi) }; i = fi + 1; continue; } }
      }
      const mac = est.defs['\\' + nome] || (cfg.macrosEstado && cfg.macrosEstado.has('\\' + nome) ? cfg.macrosTxt['\\' + nome] : null);
      if (mac && prof < 7) {
        let k = j; const args = [];
        for (let q = 0; q < mac.n; q++) { while (/\s/.test(t[k] || '')) k++; if (t[k] !== '{') break; const f = fechaChave(t, k); if (f < 0) break; args.push(t.slice(k + 1, f)); k = f + 1; }
        if (args.length === mac.n) { simulaEstado(mac.corpo.replace(/#(\d)/g, (x, d) => (args[+d - 1] !== undefined ? args[+d - 1] : x)), est, cfg, prof + 1); i = k; continue; }
      }
      i = j;
    }
  }

  /** s[ini..fim) termina com um argumento de comando aberto (\lateral{ … sem fechar)? { solto no começo da linha não conta */
  function chaveAbertaDeArg(s, ini, fim) {
    const pilha = [];
    for (let k = ini; k < fim; k++) {
      const ch = s[k];
      if (ch === '\\') { k++; continue; }
      if (ch === '%') { while (k < fim && s[k] !== '\n') k++; continue; }
      if (ch === '{') pilha.push(k); else if (ch === '}') pilha.pop();
    }
    if (!pilha.length) return false;
    const q = pilha[pilha.length - 1]; return q > ini && /[A-Za-z}\]*]/.test(s[q - 1]);
  }
  function inicioDeBloco(linha) {
    const l = linha.replace(/^[ \t]+/, '');
    if (/^\\begin\{/.test(l) || l.startsWith('\\[') || l.startsWith('$$')) return true;
    if (/^\\(part|chapter|section|subsection|subsubsection|paragraph|subparagraph)\*?\s*(\[|\{)/.test(l)) return true;
    const m = /^\\([A-Za-z]+)/.exec(l);
    return !!(m && RAW_CMDS.has(m[1]) && m[1] !== 'label' && m[1] !== 'hspace' && m[1] !== 'vspace' && m[1] !== 'thanks');
  }

  function lerBloco(s, i, cfg) {
    const c = s[i];
    if (c === '%') {
      let j = fimDaLinha(s, i);
      for (;;) {
        const prox = j + 1;
        if (prox < s.length && /^[ \t]*%/.test(s.slice(prox, fimDaLinha(s, prox)))) j = fimDaLinha(s, prox); else break;
      }
      return { kind: 'comentario', end: j, meta: {} };
    }
    if (s.startsWith('\\begin{', i)) {
      const m = /^\\begin\{([^}\n]*)\}/.exec(s.slice(i, i + 80));
      if (m) {
        const nome = m[1];
        const f = fimAmbiente(s, i + m[0].length, nome);
        if (f) {
          let kind = 'bruto';
          if (cfg.thm[nome] && !/^(proof|document)$/.test(nome)) kind = 'enunciado';
          else if (nome === 'proof' || (cfg.provaEnvs && nome in cfg.provaEnvs)) kind = 'prova';
          else if (MATH_ENVS.has(nome)) kind = 'equacao';
          else if (LIST_ENVS.has(nome) || (cfg.listEnvs && cfg.listEnvs.has(nome))) kind = 'lista';
          else if ((cfg.caixas && cfg.caixas[nome]) || CAIXAS_GENERICAS.test(nome)) kind = 'ambiente';
          else if (TEXT_ENVS.has(nome) || (cfg.textEnvs && cfg.textEnvs.has(nome))) kind = 'ambiente';
          else if (nome === 'thebibliography') kind = 'bibliografia';
          else if (FLOAT_ENVS.has(nome)) kind = 'flutuante';
          return { kind, end: f.fim, meta: { env: nome, cIni: m[0].length, cFim: f.ini - i } };
        }
      }
    }
    if (s.startsWith('\\[', i)) { const p = s.indexOf('\\]', i + 2); if (p > 0) return { kind: 'equacao', end: p + 2, meta: { env: '\\[' } }; }
    if (s.startsWith('$$', i)) { const p = s.indexOf('$$', i + 2); if (p > 0) return { kind: 'equacao', end: p + 2, meta: { env: '$$' } }; }
    if (c === ']' && /^\][ \t]*(?:\r?\n|$)/.test(s.slice(i, i + 4))) return { kind: 'bruto', end: i + 1, meta: { cmd: 'fechacolchete' } };          // o ] que fecha um \twocolumn[ … ]
    if (c === '\\') {
      if (s.startsWith('\\twocolumn[', i)) return { kind: 'bruto', end: i + 11, meta: { cmd: 'twocolumn' } };          // \twocolumn[ título largo ]: abre e fecha como marcas escondidas
      const sec = lerSecao(s, i);
      if (sec) return sec;
      const m = /^\\([A-Za-z]+)/.exec(s.slice(i, i + 40));
      if (m && RAW_CMDS.has(m[1])) {
        // comando(s) soltos: vai até o fim da linha, estendendo enquanto houver chaves abertas
        let j = fimDaLinha(s, i);
        for (;;) {
          let d = 0; const trecho = s.slice(i, j);
          for (let k = 0; k < trecho.length; k++) { const ch = trecho[k]; if (ch === '\\') { k++; continue; } if (ch === '%') { const nl = trecho.indexOf('\n', k); if (nl < 0) break; k = nl; continue; } if (ch === '{') d++; else if (ch === '}') d--; }          // % comenta só o resto da LINHA (antes parava de contar o trecho todo e o \author engolia o documento)
          if (d > 0 && j < s.length) j = fimDaLinha(s, j + 1); else break;
        }
        return { kind: 'bruto', end: j, meta: { cmd: m[1] } };
      }
    }
    // parágrafo: até a linha em branco ou o início de outro bloco
    let j = fimDaLinha(s, i);
    for (;;) {
      if (j >= s.length) break;
      const iniProx = j + 1, fimProx = fimDaLinha(s, iniProx);
      const prox = s.slice(iniProx, fimProx);
      // dentro de \comando{ … } ainda aberto o parágrafo continua (até 80 linhas), mesmo com ambiente ou linha em branco no argumento
      if (!(chaveAbertaDeArg(s, i, j) && s.slice(i, j).split('\n').length < 80) && (/^\s*$/.test(prox) || inicioDeBloco(prox))) break;
      j = fimProx;
    }
    return { kind: 'paragrafo', end: j, meta: {} };
  }

  function lerCorpo(texto, cfg) {
    const blocos = [];
    let i = 0;
    while (i < texto.length && /\s/.test(texto[i])) i++;
    const lead = texto.slice(0, i);
    while (i < texto.length) {
      const b = lerBloco(texto, i, cfg);
      let end = b.end <= i ? i + 1 : b.end;
      let k = end;
      while (k < texto.length && /\s/.test(texto[k])) k++;
      // sem quebra de linha: espaços no fim da linha pertencem ao bloco anterior só até a quebra
      blocos.push(Object.assign({ id: novoId(), kind: b.kind, src: texto.slice(i, end), ws: texto.slice(end, k) }, b.meta));
      i = k;
    }
    return { lead, blocos };
  }

  let _id = 0;
  function novoId() { return 'b' + (++_id); }

  /** divide o arquivo em preâmbulo / corpo / fim */
  function parse(texto) {
    const re = /(?<!\\)%[^\n]*|\\begin\{document\}|\\end\{document\}/g;
    let m, ini = -1, fim = -1;
    while ((m = re.exec(texto))) {
      if (m[0] === '\\begin{document}' && ini < 0) ini = m.index + m[0].length;
      else if (m[0] === '\\end{document}') fim = m.index;
    }
    let pre = '', corpo = texto, post = '';
    if (ini >= 0) {
      pre = texto.slice(0, ini);
      if (fim >= ini) { corpo = texto.slice(ini, fim); post = texto.slice(fim); } else corpo = texto.slice(ini);
    }
    const cfg = lerPreambulo(texto);
    cfg.temEstado = Object.keys(cfg.flagsIni).length > 0 || /\\(?:gdef|xdef)\b/.test(semComentarios(texto));          // flags/definições globais do TeX no texto
    cfg.temMargem = /\\marginpar\b/.test(semComentarios(texto));          // notas laterais (Cornell): o Visual reserva uma coluna à direita
    const { lead, blocos } = lerCorpo(corpo, cfg);
    const doc = { pre, lead, blocos, post, cfg, fragmento: ini < 0, eol: texto.includes('\r\n') ? '\r\n' : '\n' };
    numerar(doc);
    return doc;
  }

  function serializar(doc) {
    return doc.pre + doc.lead + doc.blocos.map(b => b.src + b.ws).join('') + doc.post;
  }

  /** lê só o corpo editado (um trecho) e devolve blocos novos */
  function parseTrecho(texto, cfg) {
    const { blocos } = lerCorpo(texto, cfg);
    return blocos;
  }

  // ---------------------------------------------------------------- equações dentro de um bloco
  const NUM_ENVS = new Set(['equation', 'align', 'gather', 'multline', 'eqnarray', 'flalign', 'alignat']);

  /** linhas de um ambiente de várias linhas (separadas por \\ no nível 0) */
  function linhasDoAmbiente(corpo) {
    const linhas = []; let ini = 0, d = 0, ch = 0;          // d: \begin…\end abertos; ch: chaves abertas (\substack{a \\ b} não quebra a linha da equação)
    const porCr = new Set();          // linhas terminadas por \cr (o TeX puro: no eqnarray não numera a linha)
    for (let k = 0; k < corpo.length; k++) {
      const c = corpo[k];
      if (c === '{') { ch++; continue; } if (c === '}') { ch = Math.max(0, ch - 1); continue; }
      if (c === '\\') {
        if (corpo[k + 1] === '\\' && d === 0 && ch === 0) { linhas.push(corpo.slice(ini, k)); k++; if (corpo[k + 1] === '*') k++; ini = k + 1; continue; }
        if (d === 0 && ch === 0 && corpo.startsWith('\\cr', k) && !/[A-Za-z]/.test(corpo[k + 3] || '')) { porCr.add(linhas.length); linhas.push(corpo.slice(ini, k)); k += 2; ini = k + 1; continue; }          // \cr separa linhas como \\
        if (/^\\begin\{/.test(corpo.slice(k, k + 7))) d++;
        else if (/^\\end\{/.test(corpo.slice(k, k + 5))) d--;
        k++; continue;
      }
      if (c === '%') { while (k < corpo.length && corpo[k] !== '\n') k++; }
    }
    linhas.push(corpo.slice(ini));
    const res = linhas.filter((l, idx) => idx < linhas.length - 1 || l.trim() !== ''); res.cr = porCr;
    return res;
  }

  /** acha os ambientes numeráveis em src; devolve [{s,e,env,estrela,linhas:[{tem,num?,labels}]}] */
  function ambientesDeEquacao(src) {
    const res = [];
    const re = /(?<!\\)%[^\n]*|\\begin\{(equation|align|gather|multline|eqnarray|flalign|alignat)(\*?)\}/g;
    let m;
    while ((m = re.exec(src))) {
      if (m[1] === undefined) continue;
      const nome = m[1];
      const abre = m.index + m[0].length;
      const f = fimAmbiente(src, abre, nome + m[2]);
      if (!f) continue;
      const corpo = src.slice(abre, f.ini);
      const linhas = nome === 'equation' || nome === 'multline' ? [corpo] : linhasDoAmbiente(corpo);
      res.push({
        s: m.index, e: f.fim, env: nome, estrela: !!m[2], cs: abre, ce: f.ini,
        linhas: linhas.map((l, idx) => ({ num: !m[2] && !(linhas.cr && linhas.cr.has(idx)) && !/\\(nonumber|notag)\b/.test(l) && !/\\tag\b/.test(l) && l.trim() !== '' && !/\\intertext\b/.test(l), labels: [...l.matchAll(/\\label\{([^}]*)\}/g)].map(x => x[1]), tag: (/\\tag\*?\{([^}]*)\}/.exec(l) || [])[1] }))
      });
      re.lastIndex = f.fim;
    }
    return res;
  }

  // ---------------------------------------------------------------- numeração e rótulos
  const ROMANO = n => { const t = [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]; let r = ''; for (const [v, s] of t) while (n >= v) { r += s; n -= v; } return r; };
  const LETRA = n => String.fromCharCode(64 + n);

  function numerar(doc) {
    const cfg = doc.cfg;
    const temCap = doc.blocos.some(b => b.kind === 'secao' && b.nivel === 0);
    const sec = [0, 0, 0, 0, 0, 0];           // capítulo, seção, subseção, ...
    let apendice = false;
    const cont = {};                          // contadores de enunciados (por mestre)
    let eq = 0, fig = 0, tab = 0;
    const labels = {};                        // rótulo -> {texto, tipo}
    const bib = {};                           // chave -> número
    const secNum = nivel => {
      const partes = []; const a = temCap ? 0 : 1;
      for (let k = a; k <= nivel; k++) {
        let v = sec[k];
        if (k === a && apendice) v = LETRA(v); else if (v === 0 && k > a) v = 0;
        partes.push(v);
      }
      if (cfg.secPre !== undefined && (cfg.secPre || cfg.secPos) && !temCap && !apendice && partes.length) partes[0] = cfg.secPre + partes[0] + cfg.secPos;
      return partes.join('.');
    };
    const nivelDe = nome => ({ part: -1, chapter: 0, section: 1, subsection: 2, subsubsection: 3 })[nome] ?? 1;
    const mestre = d => (d.compartilha && cfg.thm[d.compartilha]) ? cfg.thm[d.compartilha] : d;
    const reinicia = nivel => {
      for (const k of Object.keys(cont)) { const d = cfg.thm[k]; if (d && d.dentro && nivelDe(d.dentro) >= nivel) cont[k] = 0; }
      if (cfg.eqDentro && nivelDe(cfg.eqDentro) >= nivel) eq = 0;
    };
    let nBib = 0;
    let fnTotal = 0;
    let ultNum = '';                          // número do último contador passado (seção, enunciado, figura): é o que um \label solto (ex.: logo após o \section) recebe
    const estado = cfg.temEstado ? { flags: Object.assign({}, cfg.flagsIni), defs: {} } : null;
    const contadores = {};                    // contadores de LaTeX (\refstepcounter…): o valor antes de cada bloco fica em b.cont0
    const cm = cfg.macrosContador || {}, nomesCm = Object.keys(cm);
    const reMacroUso = nomesCm.length ? new RegExp('(' + nomesCm.map(n => n.replace(/[\\]/g, '\\\\')).join('|') + ')(?![A-Za-z])', 'g') : null;
    for (const b of doc.blocos) {
      b.num = ''; b.eqs = null;
      b.cont0 = Object.assign({}, contadores);
      b.est0 = estado ? JSON.parse(JSON.stringify(estado)) : null;          // flags e macros definidas com \gdef antes deste bloco
      if (estado && b.kind !== 'comentario') simulaEstado(semComentarios(b.src), estado, cfg, 0);
      b.fn0 = fnTotal;                                    // notas de rodapé antes deste bloco (numeração contínua)
      if (b.kind !== 'comentario') {
        const limpoFn = semComentarios(b.src);
        fnTotal += (limpoFn.match(/\\footnote\b/g) || []).length;
        for (const [nome, qtd] of Object.entries(cfg.macrosNotas || {})) fnTotal += qtd * (limpoFn.match(new RegExp(nome.replace(/\\/g, '\\\\') + '(?![A-Za-z])', 'g')) || []).length;
      }
      if (b.kind !== 'comentario' && (reMacroUso || /\\(?:ref)?stepcounter\b/.test(b.src))) {
        const limpo = semComentarios(b.src);
        for (const mm of limpo.matchAll(/\\(?:refstepcounter|stepcounter)\{([^}]+)\}/g)) contadores[mm[1]] = (contadores[mm[1]] || 0) + 1;
        if (reMacroUso) {
          reMacroUso.lastIndex = 0; let mu;
          while ((mu = reMacroUso.exec(limpo))) {
            const info = cm[mu[1]]; let k = mu.index + mu[0].length; const args = [];
            for (let q = 0; q < info.n; q++) { while (/\s/.test(limpo[k] || '')) k++; if (limpo[k] !== '{') break; const f = fechaChave(limpo, k); if (f < 0) break; args.push(limpo.slice(k + 1, f)); k = f + 1; }
            if (args.length !== info.n) continue;
            for (const [c, n] of Object.entries(info.passos)) contadores[c] = (contadores[c] || 0) + n;
            if (info.rotulo) { const nome = info.rotulo.replace(/#(\d)/g, (x, d) => (args[+d - 1] !== undefined ? args[+d - 1] : x)); labels[nome] = { texto: String(contadores[Object.keys(info.passos)[0]]), tipo: 'ref', nome: '' }; }
          }
        }
      }
      if (b.kind === 'secao') {
        if (b.nivel <= 3 && !b.estrela && b.nivel >= 0) {
          sec[b.nivel]++; for (let k = b.nivel + 1; k < sec.length; k++) sec[k] = 0;
          b.num = secNum(b.nivel); reinicia(b.nivel);
        } else if (b.nivel >= 0 && b.nivel <= 3) { /* com asterisco: sem número */ }
        b.titulo = b.src.slice(b.tIni, b.tFim);
      } else if (b.kind === 'bruto' && b.cmd === 'appendix') {
        apendice = true; sec.fill(0); reinicia(0);
      } else if (b.kind === 'enunciado') {
        const d = cfg.thm[b.env];
        if (d && !d.estrela && !(cfg.beamer && !cfg.beamerNumerado)) {          // beamer: sem número (a não ser que o preâmbulo ative)
          const m = mestre(d); const chave = m.nome;
          cont[chave] = (cont[chave] || 0) + 1;
          const pre = m.dentro ? secNum(nivelDe(m.dentro)) + '.' : '';
          b.num = pre + cont[chave];
        }
      } else if (b.kind === 'flutuante') {
        if (/^figure/.test(b.env)) b.num = String(++fig); else b.num = String(++tab);
      } else if (b.kind === 'bibliografia') {
        for (const mm of b.src.matchAll(/\\bibitem(?:\[[^\]]*\])?\{([^}]*)\}/g)) bib[mm[1]] = ++nBib;
      }
      b.secTxt = !temCap && sec[1] > 0 ? secNum(1) : '';          // seção em que o bloco está (para \thesection nos rótulos de lista)
      // rótulos e equações dentro do bloco
      const amb = (b.kind === 'equacao' || b.kind === 'enunciado' || b.kind === 'prova' || b.kind === 'lista' || b.kind === 'ambiente' || b.kind === 'paragrafo') ? ambientesDeEquacao(b.src) : [];
      b.eqs = amb;
      if (b.kind === 'equacao' && (b.env === '\\[' || b.env === '$$' || b.env === 'displaymath')) { /* sem número */ }
      for (const a of amb) {
        const pre = cfg.eqDentro ? secNum(nivelDe(cfg.eqDentro)) + '.' : '';
        let esperando = [];          // eqnarray: rótulo numa linha sem número (terminada por \cr ou com \nonumber) vale o número da próxima linha numerada, como no LaTeX
        for (const l of a.linhas) {
          if (l.tag) l.numTxt = l.tag;
          else if (l.num) { eq++; l.numTxt = pre + eq; if (a.env === 'multline') { /* uma só */ } }
          for (const lab of l.labels) labels[lab] = { texto: l.numTxt || '?', tipo: 'eq', nome: 'Equation' };
          if (a.env !== 'eqnarray') continue;
          if (!l.numTxt) esperando.push(...l.labels);
          else { for (const lab of esperando) labels[lab] = { texto: l.numTxt, tipo: 'eq', nome: 'Equation' }; esperando = []; }
        }
        if (a.env === 'multline' || a.env === 'equation') { /* uma linha */ }
      }
      const dentro = (pos) => amb.some(a => pos >= a.s && pos < a.e);
      for (const mm of b.src.matchAll(/\\label\{([^}]*)\}/g)) {
        if (dentro(mm.index)) continue;
        if (b.kind === 'secao') { labels[mm[1]] = { texto: b.num, tipo: 'sec', nome: 'Section' }; if (b.num) ultNum = b.num; }
        else if (b.kind === 'enunciado') labels[mm[1]] = { texto: b.num, tipo: 'thm', nome: (cfg.thm[b.env] || {}).titulo };
        else if (b.kind === 'flutuante') labels[mm[1]] = { texto: b.num, tipo: 'fig', nome: /^figure/.test(b.env) ? 'Figure' : 'Table' };
        else if (!labels[mm[1]]) labels[mm[1]] = { texto: ultNum, tipo: 'outro' };
      }
      if (b.kind === 'secao' && b.num) ultNum = b.num; else if ((b.kind === 'enunciado' || b.kind === 'flutuante') && b.num) ultNum = b.num;
    }
    doc.labels = labels; doc.bib = bib;
    doc.temCapitulo = temCap;
    return doc;
  }

  // ---------------------------------------------------------------- estrutura (barra lateral) e movimentos
  /** [ini, fim) de blocos que andam juntos com o bloco idx */
  function unidade(doc, idx) {
    const b = doc.blocos[idx];
    if (b.kind === 'secao') {
      let j = idx + 1;
      while (j < doc.blocos.length && !(doc.blocos[j].kind === 'secao' && doc.blocos[j].nivel <= b.nivel)) j++;
      return [idx, j];
    }
    if (b.kind === 'enunciado' && doc.blocos[idx + 1] && doc.blocos[idx + 1].kind === 'prova') return [idx, idx + 2];
    return [idx, idx + 1];
  }

  /** move a unidade de idx para a posição `alvo` (índice de inserção no vetor original) */
  function mover(doc, idx, alvo) {
    const [a, z] = unidade(doc, idx);
    if (alvo >= a && alvo <= z) return false;
    const brancas = doc.eol + doc.eol, temLinha = ws => /\n[ \t]*\n/.test(ws);
    const velhoUlt = doc.blocos[doc.blocos.length - 1];
    const fimOriginal = velhoUlt.ws;
    if (!temLinha(velhoUlt.ws)) velhoUlt.ws = brancas;          // deixa de ser o último: precisa de linha em branco depois
    const trecho = doc.blocos.splice(a, z - a);
    if (alvo > z) alvo -= (z - a);
    doc.blocos.splice(alvo, 0, ...trecho);
    const ultMov = trecho[trecho.length - 1];
    if (!temLinha(ultMov.ws)) ultMov.ws = brancas;
    doc.blocos[doc.blocos.length - 1].ws = fimOriginal;           // o espaço do fim do arquivo fica com quem for o último
    return true;
  }

  function arrumaEspacos(doc, fim) {
    const n = doc.blocos.length;
    doc.blocos.forEach((b, i) => {
      if (i < n - 1) { if (!/\n[ \t]*\n/.test(b.ws)) b.ws = doc.eol + doc.eol; }
      else b.ws = fim !== undefined ? fim : (b.ws || doc.eol);
    });
  }

  const NOMES_NIVEL = ['chapter', 'section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph'];
  /** muda o nível de uma seção (e de todas as subseções dentro dela) em `delta` */
  function mudarNivel(doc, idx, delta) {
    const [a, z] = unidade(doc, idx);
    for (let k = a; k < z; k++) {
      const b = doc.blocos[k];
      if (b.kind !== 'secao') continue;
      const novo = b.nivel + delta;
      if (novo < 0 || novo > 5) return false;
    }
    for (let k = a; k < z; k++) {
      const b = doc.blocos[k];
      if (b.kind !== 'secao') continue;
      b.src = b.src.replace(/^\\[a-z]+/, '\\' + NOMES_NIVEL[b.nivel + delta]);
      b.nivel += delta; b.cmd = NOMES_NIVEL[b.nivel];
      b.tIni += 0;
    }
    // reler os blocos alterados (as posições do título mudam com o nome do comando)
    for (let k = a; k < z; k++) if (doc.blocos[k].kind === 'secao') { const r = lerSecao(doc.blocos[k].src, 0); if (r) Object.assign(doc.blocos[k], r.meta); }
    return true;
  }

  const G_ = { acharFi, parseOpts, caixaDeOpts, parse, serializar, parseTrecho, numerar, unidade, mover, mudarNivel, lerPreambulo, fechaChave, fimAmbiente, ambientesDeEquacao, linhasDoAmbiente, arrumaEspacos, semComentarios, ROMANO, LETRA, SEC, MATH_ENVS, LIST_ENVS, DEFAULT_THM };
  if (typeof module !== 'undefined' && module.exports) module.exports = G_;
  G.TexParser = G_;
})(typeof window !== 'undefined' ? window : globalThis);
