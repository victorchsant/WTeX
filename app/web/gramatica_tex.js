/* WTeX — texto "anotado" do LaTeX para o verificador de gramática (LanguageTool): o que é texto de verdade vai como {text}, o resto (fórmulas, comandos, ambientes, comentários)
   como {markup}, com interpretAs quando a frase precisa de algo no lugar ("Seja X contínua", "[1]", "\n\n" entre parágrafos). A soma de todos os pedaços é EXATAMENTE o
   arquivo-fonte, então os deslocamentos devolvidos pelo LanguageTool valem direto no texto do documento. Sem dependências: roda no navegador e no Node (testes). */
(function (G) {
  'use strict';
  const MATH_ENVS = new Set(['equation', 'equation*', 'align', 'align*', 'alignat', 'alignat*', 'gather', 'gather*', 'multline', 'multline*', 'eqnarray', 'eqnarray*', 'displaymath', 'math', 'flalign', 'flalign*', 'split', 'cases', 'array', 'matrix', 'pmatrix', 'bmatrix', 'vmatrix']);
  const SKIP_ENVS = new Set(['verbatim', 'verbatim*', 'lstlisting', 'minted', 'tikzpicture', 'pgfpicture', 'tabular', 'tabular*', 'tabularx', 'longtable', 'thebibliography', 'comment', 'filecontents', 'filecontents*', 'algorithm', 'algorithmic', 'axis', 'forest', 'circuitikz', 'pspicture', 'asy', 'lstlisting*']);
  const ARG_ENVS = { minipage: 1, multicols: 1, 'tabular': 1, wrapfigure: 2, tcolorbox: 0 };
  const SECOES = new Set(['part', 'chapter', 'section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph', 'title', 'caption', 'subtitle', 'abstract']);
  // comandos cujo argumento NÃO é texto: viram markup inteiro. valor = [quantos argumentos { } consumir, interpretAs]
  const DROP = { label: [1, ''], ref: [1, '1'], eqref: [1, '(1)'], pageref: [1, '1'], autoref: [1, 'Teorema 1'], cref: [1, 'Teorema 1'], Cref: [1, 'Teorema 1'], vref: [1, '1'],
    cite: [1, '[1]'], citep: [1, '[1]'], citet: [1, 'Autor [1]'], citealp: [1, '1'], citeauthor: [1, 'Autor'], citeyear: [1, '2020'], nocite: [1, ''], url: [1, 'URL'], input: [1, ''], include: [1, ''],
    includegraphics: [1, ''], usepackage: [1, ''], RequirePackage: [1, ''], bibliography: [1, ''], bibliographystyle: [1, ''], hspace: [1, ' '], vspace: [1, ''], setlength: [2, ''], addtocounter: [2, ''],
    setcounter: [2, ''], newcommand: [2, ''], renewcommand: [2, ''], providecommand: [2, ''], newtheorem: [2, ''], theoremstyle: [1, ''], pagestyle: [1, ''], thispagestyle: [1, ''],
    definecolor: [3, ''], color: [1, ''], texorpdfstring: [2, ''], phantom: [1, ''], hphantom: [1, ''], vphantom: [1, ''], tag: [1, ''], index: [1, ''], glossary: [1, ''], newline: [0, '\n'], linebreak: [0, '\n'], pagebreak: [0, '\n\n'],
    ensuremath: [1, 'X'], mathbb: [1, 'X'], mathcal: [1, 'X'], mathrm: [1, 'X'], mathbf: [1, 'X'], mathfrak: [1, 'X'], operatorname: [1, 'X'], sqrt: [1, 'X'], frac: [2, 'X'], overline: [1, 'X'], hat: [1, 'X'], vec: [1, 'X'] };
  const SEM_ARG = { item: '\n\n', par: '\n\n', noindent: '', centering: '', small: '', large: '', Large: '', LARGE: '', huge: '', Huge: '', footnotesize: '', normalsize: '', scriptsize: '', tiny: '', maketitle: '', tableofcontents: '', newpage: '\n\n', clearpage: '\n\n',
    bigskip: '\n\n', medskip: '\n\n', smallskip: '\n\n', hfill: ' ', quad: ' ', qquad: ' ', ldots: '...', dots: '...', LaTeX: 'LaTeX', TeX: 'TeX', today: '1 de janeiro de 2020', and: ' ', hline: '', midrule: '', toprule: '', bottomrule: '', qed: '', qedhere: '', bf: '', it: '', em: '', rm: '', sf: '', tt: '', sc: '', cdot: 'X', times: 'X', ldotp: '.', textbackslash: '\\' };

  /** fecha o grupo { } que abre em i (s[i] === '{'); devolve o índice do '}' ou -1 */
  function fechaChave(s, i, limite) {
    let p = 0;
    for (let k = i; k < s.length && k < (limite || s.length); k++) {
      const c = s[k];
      if (c === '\\') { k++; continue; }
      if (c === '%') { const n = s.indexOf('\n', k); if (n < 0) return -1; k = n; continue; }
      if (c === '{') p++; else if (c === '}') { p--; if (!p) return k; }
    }
    return -1;
  }
  function fechaColchete(s, i) { const n = s.indexOf(']', i); return n < 0 || s.slice(i, n).includes('\n\n') ? -1 : n; }

  /** pedaços [{t:'text'|'mk', s, e, i}] cobrindo s inteiro, na ordem. i = interpretAs (só em mk). */
  function pedacos(src) {
    const out = []; let tIni = -1;
    const fechaTexto = fim => { if (tIni >= 0 && fim > tIni) out.push({ t: 'text', s: tIni, e: fim }); tIni = -1; };
    const mk = (a, b, i) => { fechaTexto(a); if (b > a) out.push({ t: 'mk', s: a, e: b, i: i || '' }); };
    const pilha = [];          // fechamento de cada { aberto por comando de texto: interpretAs do '}'
    const bd = src.search(/\\begin\{document\}/), be = src.lastIndexOf('\\end{document}');
    let i = 0; const n = src.length;
    if (bd >= 0) { const f = bd + '\\begin{document}'.length; mk(0, f, '\n\n'); i = f; }
    const fimCorpo = be >= 0 && be >= i ? be : n;
    while (i < fimCorpo) {
      const c = src[i];
      if (c === '%') { const e = src.indexOf('\n', i); const f = e < 0 || e > fimCorpo ? fimCorpo : e; mk(i, f, ''); i = f; continue; }
      if (c === '$') {
        const dbl = src[i + 1] === '$'; const delim = dbl ? '$$' : '$'; let k = i + delim.length, ok = -1;
        while (k < fimCorpo && k - i < 4000) { if (src[k] === '\\') { k += 2; continue; } if (src.startsWith(delim, k)) { ok = k; break; } if (src[k] === '\n' && src[k + 1] === '\n') break; k++; }
        if (ok > 0) { mk(i, ok + delim.length, 'X'); i = ok + delim.length; continue; }
        mk(i, i + 1, ''); i++; continue;
      }
      if (c === '~') { mk(i, i + 1, ' '); i++; continue; }
      if (c === '-' && src[i + 1] === '-') { const l = src[i + 2] === '-' ? 3 : 2; mk(i, i + l, l === 3 ? '—' : '–'); i += l; continue; }
      if ((c === '`' && src[i + 1] === '`') || (c === "'" && src[i + 1] === "'")) { mk(i, i + 2, '"'); i += 2; continue; }
      if (c === '{') { pilha.push(''); mk(i, i + 1, ''); i++; continue; }
      if (c === '}') { mk(i, i + 1, pilha.length ? pilha.pop() : ''); i++; continue; }
      if (c === '&') { mk(i, i + 1, ' '); i++; continue; }
      if (c !== '\\') { if (tIni < 0) tIni = i; i++; continue; }
      // ---- comandos
      const d = src[i + 1];
      if (d === undefined) { i++; continue; }
      if (d === '\\') { mk(i, i + 2, '\n'); i += 2; continue; }
      if (d === '(' || d === '[') { const fim = src.indexOf(d === '(' ? '\\)' : '\\]', i + 2); if (fim > 0 && fim < fimCorpo) { mk(i, fim + 2, 'X'); i = fim + 2; continue; } mk(i, i + 2, ''); i += 2; continue; }
      if ('%$&#_{}'.includes(d)) { mk(i, i + 2, d); i += 2; continue; }
      if (' ,;:!>/'.includes(d)) { mk(i, i + 2, d === ' ' || d === ',' ? ' ' : ''); i += 2; continue; }
      const ac = G.TexAcentos && G.TexAcentos.em(src, i);          // \'e \'{e} \c{c} \"o \v{s} \ss \o \l \ae… (acentos_tex.js)
      if (ac) { mk(i, i + ac.len, ac.txt); i += ac.len; continue; }
      const acento = /^\\(['`^"~=.])\{?\\?([A-Za-z])\}?/.exec(src.slice(i, i + 12));
      if (acento) { const marca = { "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃', '=': '̄', '.': '̇' }[acento[1]]; mk(i, i + acento[0].length, (acento[2] + marca).normalize('NFC')); i += acento[0].length; continue; }
      const cedilha = /^\\c\s*\{?([cC])\}?/.exec(src.slice(i, i + 8)); if (cedilha) { mk(i, i + cedilha[0].length, cedilha[1] === 'c' ? 'ç' : 'Ç'); i += cedilha[0].length; continue; }
      const nome = /^\\([A-Za-z@]+\*?)/.exec(src.slice(i, i + 40));
      if (!nome) { mk(i, i + 2, ''); i += 2; continue; }
      const nm = nome[1], base = nm.replace(/\*$/, ''); let j = i + nome[0].length;
      if (nm === 'begin' || nm === 'end') {
        const m = /^\{([^}]*)\}/.exec(src.slice(j, j + 60));
        if (!m) { mk(i, j, ''); i = j; continue; }
        const env = m[1]; j += m[0].length;
        if (nm === 'begin' && (MATH_ENVS.has(env) || SKIP_ENVS.has(env))) {
          const fim = src.indexOf('\\end{' + env + '}', j);
          if (fim > 0 && fim < n) { const f = fim + ('\\end{' + env + '}').length; mk(i, f, MATH_ENVS.has(env) ? 'X' : ''); i = f; continue; }
        }
        if (nm === 'begin') {
          while (src[j] === '[' && fechaColchete(src, j) > 0) j = fechaColchete(src, j) + 1;
          for (let q = ARG_ENVS[env] || 0; q > 0 && src[j] === '{'; q--) { const f = fechaChave(src, j); if (f < 0) break; j = f + 1; }
          mk(i, j, '\n\n'); i = j; continue;
        }
        mk(i, j, '\n\n'); i = j; continue;
      }
      if (base === 'href') { const m = /^\{[^}]*\}\{/.exec(src.slice(j, j + 400)); if (m) { mk(i, j + m[0].length, ''); pilha.push(''); i = j + m[0].length; continue; } }
      const SO_ARG1 = { textcolor: 1, colorbox: 1, fcolorbox: 2 };          // \textcolor{cor}{texto}: a(s) primeira(s) chave(s) é a cor, não texto; o último argumento continua sendo analisado
      if (SO_ARG1[base]) {
        let f = j; while (src[f] === '[' && fechaColchete(src, f) > 0) f = fechaColchete(src, f) + 1;
        for (let a = 0; a < SO_ARG1[base]; a++) { while (src[f] === ' ') f++; if (src[f] !== '{') break; const e = fechaChave(src, f); if (e < 0) break; f = e + 1; }
        while (src[f] === ' ') f++;
        if (src[f] === '{') { mk(i, f + 1, ''); pilha.push(''); i = f + 1; continue; }
        mk(i, f, ''); i = f; continue;
      }
      if (DROP[base]) {
        let f = j; const [q, interp] = DROP[base];
        while (src[f] === '[' && fechaColchete(src, f) > 0) f = fechaColchete(src, f) + 1;
        for (let a = 0; a < q; a++) { while (src[f] === ' ') f++; if (src[f] !== '{') break; const e = fechaChave(src, f); if (e < 0) break; f = e + 1; }
        mk(i, f, interp); i = f; continue;
      }
      if (base in SEM_ARG) { mk(i, j, SEM_ARG[base]); i = j; continue; }
      // comando com argumento de texto (\textbf{...}, \section{...}, \emph{...}…): só o comando e a chave são markup; o conteúdo continua sendo analisado
      let f = j;
      while (src[f] === '[' && fechaColchete(src, f) > 0) f = fechaColchete(src, f) + 1;
      if (src[f] === '{') { const fecha = SECOES.has(base) ? '\n\n' : ''; mk(i, f + 1, SECOES.has(base) ? '\n\n' : (base === 'footnote' ? ' ' : '')); pilha.push(fecha); i = f + 1; continue; }
      mk(i, j, ''); i = j;
    }
    fechaTexto(fimCorpo);
    if (fimCorpo < n) mk(fimCorpo, n, '\n\n');
    // une markups vizinhos e textos vizinhos (poucos pedaços = requisição menor)
    const un = [];
    out.forEach(p => { const u = un[un.length - 1]; if (u && u.t === p.t && u.e === p.s && p.t === 'text') u.e = p.e; else if (u && u.t === 'mk' && p.t === 'mk' && u.e === p.s && u.i === '' && p.i === '') u.e = p.e; else un.push(Object.assign({}, p)); });
    return un;
  }

  /** divide em lotes de até `max` caracteres, cortando só entre pedaços (um texto muito longo é partido em parágrafos antes) */
  function lotes(src, max) {
    max = max || 12000;
    const ps = [];
    pedacos(src).forEach(p => {
      if (p.t === 'text' && p.e - p.s > max) { let a = p.s; while (a < p.e) { let b = Math.min(p.e, a + max); if (b < p.e) { const c = src.lastIndexOf('\n\n', b); if (c > a) b = c + 2; } ps.push({ t: 'text', s: a, e: b }); a = b; } }
      else ps.push(p);
    });
    const r = []; let atual = null;
    ps.forEach(p => { if (!atual || (atual.fim - atual.ini) + (p.e - p.s) > max) { atual = { ini: p.s, fim: p.e, partes: [] }; r.push(atual); } atual.partes.push(p); atual.fim = p.e; });
    r.forEach(l => { l.anotacao = l.partes.map(p => p.t === 'text' ? { text: src.slice(p.s, p.e) } : (p.i ? { markup: src.slice(p.s, p.e), interpretAs: p.i } : { markup: src.slice(p.s, p.e) })); l.temTexto = l.partes.some(p => p.t === 'text' && /\p{L}{3}/u.test(src.slice(p.s, p.e))); });
    return r.filter(l => l.temTexto);
  }

  /** transforma os apontamentos do LanguageTool de um lote em itens com posição no arquivo-fonte inteiro (descarta o que não bate com o texto) */
  function mapeia(src, lote, matches) {
    const itens = []; let descartados = 0;
    matches.forEach(m => {
      const a = lote.ini + m.offset, b = a + m.length; if (m.length <= 0 || b > lote.fim) { descartados++; return; }
      const sobreMarkup = lote.partes.some(p => p.t === 'mk' && p.s < b && p.e > a);
      if (!sobreMarkup && m.ctx && src.slice(a, b) !== m.ctx.substr(m.ctx_ini, m.ctx_len)) { descartados++; return; }          // posição que não confere: melhor calar do que sublinhar o lugar errado
      let ini = a, fim = b, sug = sobreMarkup ? [] : (m.sug || []);
      if (sobreMarkup && m.ctx && src[a] && /[,;:.!?]/.test(src[a])) {          // "Put a space after the comma" antes de um \eqref/\cite: a correção é só inserir o espaço depois da pontuação (o markup não é tocado)
        const orig = m.ctx.substr(m.ctx_ini, m.ctx_len);
        if (orig && orig[0] === src[a] && (m.sug || []).some(s => s === orig[0] + ' ' + orig.slice(1))) { fim = a + 1; sug = [src[a] + ' ']; }
      }
      itens.push({ ini, fim, msg: m.message || m.curta || 'Possível erro', curta: m.curta, regra: m.regra, descricao: m.descricao, categoria: m.categoria, sug, sobreMarkup: sobreMarkup && !sug.length });
    });
    return { itens, descartados };
  }

  /** idioma do documento: opções do babel/polyglossia; senão, palavras frequentes */
  function idioma(src) {
    const mb = [...src.matchAll(/\\usepackage\[([^\]]*)\]\{babel\}/g)].pop();
    const op = mb ? mb[1].split(',').map(x => x.trim().toLowerCase()) : [];
    const MAPA = { brazil: 'pt-BR', brazilian: 'pt-BR', portuguese: 'pt-BR', portugues: 'pt-BR', english: 'en-US', american: 'en-US', usenglish: 'en-US', british: 'en-GB', ukenglish: 'en-GB', spanish: 'es', french: 'fr', german: 'de-DE', ngerman: 'de-DE', italian: 'it' };
    for (let k = op.length - 1; k >= 0; k--) if (MAPA[op[k]]) return MAPA[op[k]];
    const corpo = src.replace(/\\[A-Za-z]+|\$[^$]*\$|%.*$/gm, ' ').toLowerCase().slice(0, 40000), cont = rs => rs.reduce((s, w) => s + (corpo.match(new RegExp('\\s' + w + '\\s', 'g')) || []).length, 0);
    const pt = cont(['de', 'que', 'não', 'para', 'uma', 'os', 'com', 'dos']), en = cont(['the', 'of', 'and', 'is', 'that', 'for', 'with', 'are']);
    return pt > en ? 'pt-BR' : 'en-US';
  }

  /** o que o LanguageTool "vê" (texto + interpretAs) com o mapa de volta para a fonte: posição >= 0 = caractere de texto de verdade; -1 = veio de markup */
  function plano(src, lote) {
    let s = ''; const mapa = [];
    lote.partes.forEach(p => { if (p.t === 'text') { for (let k = p.s; k < p.e; k++) { s += src[k]; mapa.push(k); } } else if (p.i) { for (const c of p.i) { s += c; mapa.push(-1); } } });
    return { s, mapa };
  }
  /** regras de estilo próprias (app/gramatica_exatas/regras.json): expressões regulares sobre o texto corrido, nunca sobre fórmulas/comandos */
  function regrasProprias(src, lote, regras) {
    const itens = []; if (!regras || !regras.length) return itens;
    const pl = plano(src, lote);
    regras.forEach(r => {
      let re; try { re = new RegExp(r.padrao, (r.flags || '').replace(/g/g, '') + 'g'); } catch (e) { return; }
      let m; while ((m = re.exec(pl.s)) && m[0].length) {
        const a = pl.mapa[m.index], b = pl.mapa[m.index + m[0].length - 1];
        if (a >= 0 && b >= 0 && b - a === m[0].length - 1) {          // nas sugestões e na mensagem, $0 = trecho achado, $1, $2… = partes do padrão; a maiúscula inicial é conservada
          const poe = s => String(s).replace(/\$(\d)/g, (t, n) => m[+n] || ''), maiuscula = s => (/^\p{Lu}/u.test(m[0]) && s ? s[0].toUpperCase() + s.slice(1) : s);
          itens.push({ ini: a, fim: b + 1, msg: poe((r.mensagem || r.id).replace('{0}', m[0])), regra: r.id, categoria: r.categoria || 'Estilo (WTeX)', descricao: '', sug: (r.sugestoes || []).map(s => maiuscula(poe(s))), sobreMarkup: false, propria: true });
        }
      }
    });
    return itens;
  }
  const ORTOGRAFIA = /MORFOLOGIK|HUNSPELL|SPELLER|SPELLING|SPELLCHECK/i;
  /* ---- nomes próprios e siglas não são erro de ortografia (pessoas, instituições, ruas, cidades: o dicionário do revisor não os conhece) ---- */
  const MARCADO = /\$[^$]*\$|\\\([\s\S]*?\\\)|\\[A-Za-z@]+\*?|\\./g;          // fórmulas e comandos dentro do trecho apontado não são palavras
  const PALAVRAS = /\p{L}[\p{L}\p{M}'’\-]*/gu;
  const maiuscula = w => /^\p{Lu}/u.test(w);
  /** trechos do código onde só há nomes: autores, endereços, afiliações e a bibliografia */
  function zonasDeNomes(src) {
    const z = [], re = /\\(?:author|authors|address|curraddr|affil|affiliation|institute|institution|thanks|email|dedicatory|bibitem(?=\s*(?:\[[^\]]*\])?\s*\{)|advisor|supervisor|orientador)\b\s*(?:\[[^\]]*\]\s*)?\{/g;
    let m; while ((m = re.exec(src))) {
      if (/^\\bibitem/.test(m[0])) continue;
      let d = 1, k = m.index + m[0].length; for (; k < src.length && d; k++) { const c = src[k]; if (c === '\\') k++; else if (c === '{') d++; else if (c === '}') d--; }
      z.push([m.index, k]);
    }
    const bib = /\\begin\{thebibliography\}[\s\S]*?(\\end\{thebibliography\}|$)/g; while ((m = bib.exec(src))) z.push([m.index, m.index + m[0].length]);
    return z;
  }
  /* ---- avisos que não são erro num texto em LaTeX ---- */
  const TEM_FORMULA = /\$|\\\(|\\\[|\\math[a-z]+\{/;
  /** true = o apontamento nasce do código (fórmula/comando trocado por um substituto) ou do estilo normal de um texto matemático */
  function ehRuido(i, src, zonas) {
    const r = i.regra || '', trecho = src.slice(i.ini, i.fim), depois = src.slice(i.fim, i.fim + 40);
    if (/^WHITESPACE_RULE$|CONSECUTIVE_SPACES|DOUBLE_SPACE/.test(r)) return true;          // o LaTeX junta os espaços: dois seguidos nunca aparecem no PDF
    if (/WORD_REPEAT_BEGINNING/.test(r)) return true;          // “We … We … We”: é o jeito de escrever artigo
    if (TEM_FORMULA.test(trecho)) return true;          // o trecho apontado inclui uma fórmula (“space $H^2$” → “SpaceX”)
    if (/A_VS_AN/.test(r) && /^[\s~]*(?:\$|\\\(|\\(?:ref|eqref|cite[a-z]*)\b)/.test(depois)) return true;          // “a $d$-dimensional”: o revisor não sabe como a fórmula se lê
    if (/UPPERCASE_SENTENCE_START/.test(r) && /^(and|e|et|y|und)$/.test(trecho) && /^[\s~]*[\\{]/.test(depois)) return true;          // “… }} \ and \textbf{Nome}”: junta autores
    if (/\b(pole|hemisphere|equator)s?\b/i.test(trecho) && (i.sug || []).some(s => s !== trecho && s.toLowerCase() === trecho.toLowerCase())) return true;          // o polo e o hemisfério de uma esfera não são os da Terra
    const depoisDeFormula = /(?:\$|\\\)|\\\]|\\(?:eq)?ref\{[^{}]*\}|\\cite[a-z]*\{[^{}]*\})[\s~]*$/.test(src.slice(Math.max(0, i.ini - 60), i.ini));
    if (depoisDeFormula && /UPPERCASE_SENTENCE_START|UNLIKELY_OPENING_PUNCTUATION/.test(r)) return true;          // frase que começa com fórmula (“$M$ is …”) e vírgula depois dela são normais
    if (depoisDeFormula && /SPACE_BEFORE_PARENTHESIS/.test(r) && /^\((?:[ivx]+|[a-z]|\d+)\)/.test(src.slice(i.ini, i.ini + 8))) return true;          // “$(H_1)$(ii)”: o item (ii) da condição
    if (/ADVERB_OR_HYPHENATED_ADJECTIVE/.test(r) && /^unique\b/i.test(trecho)) return true;          // “unique bounded solution”
    if (!ORTOGRAFIA.test(r) && zonas.some(([a, b]) => i.ini >= a && i.ini < b && !/^\\(thanks|dedicatory)/.test(src.slice(a, a + 12)))) return true;          // autores, endereços e bibliografia não são frases
    return false;
  }
  /** H\"{o}lder, Poincar\'e → Hölder, Poincaré */
  const MARCA = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303' };
  const semComandoDeAcento = s => s.replace(/\\(['`^"~])\s*\{?\\?([A-Za-z])\}?/g, (m, a, l) => (l + MARCA[a]).normalize('NFC'));
  /** a palavra em `pos` abre uma frase? (começo do texto ou do parágrafo, depois de . ! ? :, de \item, de um ambiente ou de um título) */
  function abreFrase(src, pos) {
    let a = src.slice(Math.max(0, pos - 200), pos).replace(/(^|[^\\])%[^\n]*/g, '$1');
    if (/\n[ \t]*\n\s*(?:[{~]|\\[A-Za-z]+\*?\s*)*$/.test(a)) return true;          // parágrafo novo
    if (/(?:\\item(?:\[[^\]]*\])?|\\(?:begin|end)\{[^}]*\}(?:\[[^\]]*\])?|\\(?:sub)*section\*?\{|\\(?:title|caption|paragraph)\*?\{|\\\\(?:\[[^\]]*\])?)\s*(?:[{~]|\\[A-Za-z]+\*?\s*)*$/.test(a)) return true;
    a = a.replace(/\$[^$]*\$\s*$/, ' ').replace(/(?:\\[A-Za-z]+\*?(?:\{[^{}]*\})?|[{}~\s"'`(\[])+$/, '');
    return a === '' || /[.!?:]$/.test(a);
  }
  /** nomes que aparecem com maiúscula no meio de uma frase em outro ponto do texto (assim também valem no começo de uma frase) */
  function nomesNoMeio(src) {
    const s = new Set(), re = /[\p{Ll},;)]\s+(\p{Lu}[\p{L}\p{M}'’\-]+)/gu; let m;
    while ((m = re.exec(src))) { re.lastIndex = m.index + 1; if (/\\[A-Za-z]+\*?$/.test(src.slice(Math.max(0, m.index - 30), m.index + 1))) continue; s.add(m[1].toLowerCase()); }          // o fim de um comando (\item Palavra) não é meio de frase
    return s;
  }
  function ehNome(i, src, ctx, alemao) {
    if (ctx.zonas.some(([a, b]) => i.ini >= a && i.ini < b)) return true;
    const trecho = src.slice(i.ini, i.fim).replace(MARCADO, x => ' '.repeat(x.length));
    const ws = [...trecho.matchAll(PALAVRAS)]; if (!ws.length) return false;
    return ws.every(m => {
      const w = m[0], pos = i.ini + m.index;
      if ((w.match(/\p{Lu}/gu) || []).length >= 2) return true;          // sigla (TIMAS, PDEs) ou maiúscula no meio (McCann)
      const adiante = src.slice(pos + w.length, pos + w.length + 40);
      if ((w === 'et' && /^[\s~]*al\b/.test(adiante)) || (w === 'al' && /\bet[\s~]*$/.test(src.slice(Math.max(0, pos - 6), pos)))) return true;          // “et al.”
      if (!maiuscula(w) || alemao) return false;          // em alemão todo substantivo tem maiúscula: não dá para deduzir
      if (/^[\s~]*(?:et[\s~]+al\b|\\cite)/.test(adiante) || /(?:^|[\s{~(])\p{Lu}\.[\s~]*(?:\p{Lu}\.[\s~]*)*$/u.test(src.slice(Math.max(0, pos - 12), pos))) return true;          // “Roe et al.”, “Quill~\cite”, “Mara T. Voss”
      if (!abreFrase(src, pos)) return true;
      const depois = /^[ \t~]*\n?[ \t~]*(\p{L}[\p{L}\p{M}'’\-]*)/u.exec(src.slice(pos + w.length, pos + w.length + 60));
      return (!!depois && maiuscula(depois[1])) || ctx.meio.has(w.toLowerCase());          // “Zorvan Kell …”, ou o mesmo nome noutro ponto
    });
  }
  /** tira os apontamentos de ortografia sobre nomes próprios, siglas e palavras do glossário (nomes e termos de Matemática/Física); gloss = Set de palavras em minúsculas */
  function filtraGlossario(itens, src, gloss, idiomaDoTexto) {
    gloss = gloss || new Set();
    const alemao = /^de\b/i.test(idiomaDoTexto || ''); let ctx = null;
    const zonas = zonasDeNomes(src);
    return itens.filter(i => {
      if (ehRuido(i, src, zonas)) return false;
      if (!ORTOGRAFIA.test(i.regra || '')) return true;
      if (!ctx) ctx = { zonas, meio: nomesNoMeio(src) };
      if (ehNome(i, src, ctx, alemao)) return false;
      const lido = semComandoDeAcento(src.slice(i.ini, i.fim)).trim();
      if (lido !== src.slice(i.ini, i.fim).trim() && /^\p{Lu}[\p{L}'’\-]*$/u.test(lido)) return false;          // nome escrito com acento do LaTeX (H\"{o}lder)
      if (src.slice(i.ini, i.fim).replace(/[^\p{L}]/gu, '').length === 1) return false;          // uma letra só (f, x…) é nome de variável, não erro de ortografia
      const w = src.slice(i.ini, i.fim).replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '').toLowerCase(); if (!w) return true;
      if (gloss.has(w)) return false;
      const partes = w.split(/[-–—]/).filter(Boolean); return !(partes.length > 1 && partes.every(x => gloss.has(x)));
    });
  }

  const API = { pedacos, lotes, mapeia, idioma, fechaChave, plano, regrasProprias, filtraGlossario };
  G.TexGramatica = Object.assign(G.TexGramatica || {}, API);
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
