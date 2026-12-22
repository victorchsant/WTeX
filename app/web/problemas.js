/* WTeX — Problemas: botão do topo com a contagem, lista com correções de um clique, ondinhas no código (guia TeX), dica na linha do cursor,
   marca nos blocos do Visual e leitura dos erros da compilação (log do pdflatex) com sugestões. A análise em si está em verifica.js. */
(function () {
  'use strict';
  const T = window.WTeX, S = T.S, P = T.P, V = window.TexVerifica, opc = T.opc, $ = s => document.querySelector(s);
  const ta = $('#cod'), camadaErr = $('#cod-err'), dica = $('#cod-dica'), botao = $('#bt-erros');
  const norm = t => t.replace(/\r\n/g, '\n');
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  let doc = { texto: '', lista: [] }, tex = { texto: '', lista: [] }, compil = [];

  /* ---- pacote que traz cada comando/ambiente comum (sugestão \usepackage para "Undefined control sequence") ---- */
  const PACOTE = {
    includegraphics: 'graphicx', graphicspath: 'graphicx', rotatebox: 'graphicx', scalebox: 'graphicx', toprule: 'booktabs', midrule: 'booktabs', bottomrule: 'booktabs', cmidrule: 'booktabs',
    mathbb: 'amssymb', mathfrak: 'amssymb', checkmark: 'amssymb', square: 'amssymb', blacksquare: 'amssymb', leqslant: 'amssymb', geqslant: 'amssymb', nexists: 'amssymb', varnothing: 'amssymb',
    text: 'amsmath', dfrac: 'amsmath', tfrac: 'amsmath', binom: 'amsmath', operatorname: 'amsmath', eqref: 'amsmath', intertext: 'amsmath', substack: 'amsmath', boldsymbol: 'amsmath', xrightarrow: 'amsmath',
    bm: 'bm', textcolor: 'xcolor', colorbox: 'xcolor', definecolor: 'xcolor', url: 'hyperref', href: 'hyperref', hypersetup: 'hyperref', autoref: 'hyperref', tikz: 'tikz', draw: 'tikz', node: 'tikz',
    SI: 'siunitx', si: 'siunitx', num: 'siunitx', xcancel: 'cancel', cancel: 'cancel', lipsum: 'lipsum', multirow: 'multirow', multicolumn: null, cellcolor: 'colortbl', rowcolor: 'colortbl',
    lstlisting: 'listings', lstset: 'listings', lstinline: 'listings', caption: 'caption', captionof: 'caption', subcaption: 'subcaption', subfloat: 'subfig', mathscr: 'mathrsfs', cleardoublepage: null,
    mathbbm: 'bbm', setstretch: 'setspace', onehalfspacing: 'setspace', doublespacing: 'setspace', fancyhead: 'fancyhdr', fancyfoot: 'fancyhdr', pagestyle: null, geometry: 'geometry',
    enquote: 'csquotes', blindtext: 'blindtext', mathtools: 'mathtools', coloneqq: 'mathtools', abs: 'physics', qty: 'physics', dd: 'physics', ev: 'physics', ket: 'physics', bra: 'physics', ce: 'mhchem', pgfplotsset: 'pgfplots', addplot: 'pgfplots',
    FloatBarrier: 'placeins', tcbox: 'tcolorbox', tcolorbox: 'tcolorbox', mdframed: 'mdframed', algorithmic: 'algpseudocode', State: 'algpseudocode', theoremstyle: 'amsthm', qedhere: 'amsthm', proof: 'amsthm', iint: 'amsmath', iiint: 'amsmath'
  };
  const ENV_PACOTE = { align: 'amsmath', 'align*': 'amsmath', gather: 'amsmath', 'gather*': 'amsmath', multline: 'amsmath', flalign: 'amsmath', split: 'amsmath', cases: 'amsmath', pmatrix: 'amsmath', bmatrix: 'amsmath', vmatrix: 'amsmath', proof: 'amsthm', subfigure: 'subcaption', lstlisting: 'listings', tikzpicture: 'tikz', axis: 'pgfplots', multicols: 'multicol', longtable: 'longtable', tabularx: 'tabularx', algorithm: 'algorithm', frame: null, tcolorbox: 'tcolorbox', mdframed: 'mdframed', wrapfigure: 'wrapfig', minted: 'minted', itemize: null };
  const temPacote = (txt, p) => new RegExp('\\\\usepackage(?:\\[[^\\]]*\\])?\\{[^}]*\\b' + p + '\\b[^}]*\\}').test(txt);
  function editUsepackage(txt, p) {          // \usepackage{p} logo depois do \documentclass
    const m = /\\documentclass(?:\[[^\]]*\])?\{[^}]*\}[^\n]*\n?/.exec(txt); const pos = m ? m.index + m[0].length : 0;
    return { de: pos, ate: pos, texto: `\\usepackage{${p}}\n` };
  }

  /* ---- caracteres Unicode que o pdflatex (fonte T1) não conhece: o comando de fórmula equivalente ---- */
  const UNI = { '2713': '\\checkmark', '2714': '\\checkmark', '2717': '\\times', '2718': '\\times', '2192': '\\rightarrow', '2190': '\\leftarrow', '21D2': '\\Rightarrow', '21D0': '\\Leftarrow', '21D4': '\\Leftrightarrow', '2264': '\\leq', '2265': '\\geq', '2260': '\\neq', '2248': '\\approx', '221E': '\\infty', '2212': '-', '00D7': '\\times', '2208': '\\in', '2209': '\\notin', '2282': '\\subset', '2286': '\\subseteq', '2211': '\\sum', '222B': '\\int', '2200': '\\forall', '2203': '\\exists', '2205': '\\emptyset', '2227': '\\wedge', '2228': '\\vee', '00B1': '\\pm', '2026': '\\ldots', '2022': '\\bullet', '2605': '\\star', '03C0': '\\pi', '03B1': '\\alpha', '03B2': '\\beta', '03B5': '\\varepsilon', '03BB': '\\lambda', '03BC': '\\mu', '03C3': '\\sigma', '03C6': '\\varphi', '03C9': '\\omega' };
  /** "\mathbb allowed only in math mode": quando o log não aponta o ponto certo (erro ao montar título, índice, cabeçalho…), procura no texto o comando — ou um \newcommand que o usa —
      fora de $…$. Olha só linhas de texto (títulos, \caption, \author, \item e parágrafos), nunca definições. Devolve o nº da linha (1-based) ou 0. */
  function causaForaDeMat(texto, cmd) {
    if (!cmd) return null;
    const ls = texto.split('\n'), nomes = new Set([cmd]);
    ls.forEach(l => { const m = /^\s*\\(?:re)?newcommand\*?\s*\{?(\\[A-Za-z]+)\}?(?:\[\d\])?\s*\{(.*)$/.exec(l) || /^\s*\\def\s*(\\[A-Za-z]+)\s*\{(.*)$/.exec(l); if (m && m[2].includes(cmd) && !/\\ensuremath/.test(m[2])) nomes.add(m[1]); });
    const re = new RegExp('(' + [...nomes].map(n => n.replace(/\\/g, '\\\\') + '(?![A-Za-z])').join('|') + ')', 'g');
    const prio = /^\s*\\(?:(?:sub)*section|chapter|paragraph|caption|title|author|thanks|keywords|item)\b/;
    let achado = null;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i]; if (/^\s*%/.test(l) || /^\s*\\(?:re)?newcommand|^\s*\\def\b|^\s*\\DeclareMathOperator|^\s*\\usepackage/.test(l)) continue;
      const sem = l.replace(/\\\$/g, '  ').replace(/%.*$/, ''); re.lastIndex = 0; let m;
      while ((m = re.exec(sem))) { const antes = sem.slice(0, m.index); if (((antes.match(/\$/g) || []).length % 2 === 0) && !/\\\(|\\\[|\\begin\{(?:equation|align|gather|eqnarray|multline)/.test(antes)) { if (prio.test(l)) return { linha: i + 1, nome: m[1] }; if (!achado) achado = { linha: i + 1, nome: m[1] }; break; } }
    }
    return achado;
  }
  /* ---- auxiliares dos diagnósticos de preâmbulo e pacotes ---- */
  const CLASSES = ['article', 'report', 'book', 'letter', 'beamer', 'amsart', 'amsbook', 'memoir', 'scrartcl', 'scrreprt', 'scrbook', 'IEEEtran', 'elsarticle', 'revtex4-2', 'llncs', 'standalone', 'minimal', 'proc'];
  const PACOTES_COMUNS = ['amsmath', 'amssymb', 'amsthm', 'graphicx', 'geometry', 'hyperref', 'xcolor', 'tikz', 'pgfplots', 'babel', 'inputenc', 'fontenc', 'booktabs', 'array', 'enumitem', 'fancyhdr', 'setspace', 'natbib', 'biblatex', 'cleveref', 'siunitx', 'mathtools', 'listings', 'caption', 'subcaption', 'float', 'multirow', 'longtable', 'tabularx', 'microtype', 'lmodern', 'times', 'cite', 'url', 'bm', 'mathrsfs', 'esint', 'physics', 'algorithm', 'algpseudocode', 'tcolorbox', 'csquotes', 'lipsum', 'titlesec', 'ragged2e', 'verbatim', 'xspace', 'etoolbox', 'comment', 'wrapfig', 'epsfig', 'subfig', 'color', 'textcomp', 'upgreek', 'bbm', 'dsfont', 'cancel', 'mhchem', 'chemfig', 'braket', 'stmaryrd', 'mathdots', 'amsfonts', 'amscd', 'latexsym', 'ifthen', 'calc', 'verbatim', 'indentfirst', 'parskip', 'authblk', 'abstract', 'appendix', 'changepage', 'multicol', 'rotating', 'pdfpages', 'colortbl', 'soul', 'ulem', 'framed', 'mdframed', 'placeins', 'lastpage', 'tocloft', 'nomencl', 'glossaries', 'makeidx', 'imakeidx', 'cmap', 'lmodern', 'mathpazo', 'newtxtext', 'newtxmath'];
  const lev = (a, b) => { const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i, ...Array(n).fill(0)]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; };
  const maisParecido = (nome, lista) => { let melhor = null, dm = 99; lista.forEach(c => { const x = lev(nome.toLowerCase(), c.toLowerCase()); if (x < dm) { dm = x; melhor = c; } }); return melhor && dm <= Math.max(1, Math.floor(nome.length / 4)) ? melhor : null; };
  const iniLinha = (ls, n) => ls.slice(0, n - 1).reduce((s, l) => s + l.length + 1, 0);
  /** linha (1-based) do \usepackage / \RequirePackage / \documentclass que carrega o pacote (ou -1) */
  function linhaDoPacote(ls, pk) { const re = new RegExp('\\\\(?:usepackage|RequirePackage)(?:\\[[^\\]]*\\])?\\{[^}]*\\b' + pk.replace(/[-.]/g, '\\$&') + '\\b'); const i = ls.findIndex(l => re.test(l)); return i + 1 || (pk === 'fontenc' ? (ls.findIndex(l => /fontenc/.test(l)) + 1) : 0); }
  /** a { sem } no preâmbulo: a primeira linha em que um grupo abre e só termina quando outra definição já começou */
  function chaveAberta(ls) {
    let prof = 0, inicio = 0;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i].replace(/\\[\\{}%$&#_^~]/g, '  ').replace(/%.*$/, '');
      if (/^\s*\\begin\{document\}/.test(l)) return prof > 0 ? inicio : 0;
      if (prof > 0 && /^\s*\\(?:usepackage|newcommand|renewcommand|providecommand|newtheorem|def|DeclareMathOperator|setlength|begin)/.test(l)) return inicio;
      const antes = prof; for (const c of l) { if (c === '{') prof++; else if (c === '}') prof = Math.max(0, prof - 1); }
      if (antes === 0 && prof > 0) inicio = i + 1;
    }
    return 0;
  }
  /** "Label `x' multiply defined": o LaTeX diz isso tanto para dois \label{x} quanto para dois \bibitem{x} */
  function repetido(chave, ls) {
    const e = chave.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const acha = re => ls.map((l, i) => { const sem = l.replace(/(^|[^\\])%.*$/, '$1'), m = re.exec(sem); return m ? { linha: i + 1, col: m.index, larg: m[0].length } : null; }).filter(Boolean);
    const bib = acha(new RegExp('\\\\bibitem\\s*(?:\\[[^\\]]*\\])?\\s*\\{\\s*' + e + '\\s*\\}'));
    const rot = acha(new RegExp('\\\\z?label\\s*\\{\\s*' + e + '\\s*\\}|\\blabel\\s*=\\s*\\{?\\s*' + e + '(?=\\s*[,}\\]])'));
    const lista = bib.length >= 2 ? bib : rot.length ? rot : bib, onde = lista.length > 1 ? ' (linhas ' + lista.map(x => x.linha).join(' e ') + ')' : '';
    const alvo = lista[1] || lista[0], base = alvo ? { linha: alvo.linha, col: alvo.col, larg: alvo.larg } : { linha: 0 };
    if (lista === bib && bib.length) return Object.assign(base, { msg: `Referência da bibliografia “${chave}” repetida${onde}`, dicaTxt: `Há ${bib.length} \\bibitem{${chave}}. Os \\cite{${chave}} mostram o número do ÚLTIMO. Se são obras diferentes, dê outra chave a uma delas e troque os \\cite que se referem a ela; se é a mesma obra, apague a cópia.` });
    if (!rot.length) return Object.assign(base, { msg: `Rótulo “${chave}” repetido`, dicaTxt: `Não achei \\label{${chave}} nem \\bibitem{${chave}} neste arquivo: a definição pode estar num arquivo incluído (\\input) ou ser criada por um comando.` });
    return Object.assign(base, { msg: `Rótulo “${chave}” repetido${onde}`, dicaTxt: `Dois \\label{${chave}} iguais: \\ref e \\eqref vão apontar para o último. Renomeie um deles.` });
  }
  /** fancyhdr: o cabeçalho é mais alto que \headheight; a correção reserva a altura pedida no preâmbulo */
  function cabecalhoPequeno(w, ls, texto) {
    const tem = /\(([\d.]+)pt\)/.exec(w), pede = /at least\s*(?:\(fancyhdr\))?\s*([\d.]+)pt/.exec(w) || /\\headheight\}\{\s*([\d.]+)pt/.exec(w);
    const alt = pede ? (Math.ceil(+pede[1] * 10 - 0.001) / 10).toFixed(1) : null, virg = x => String(x).replace('.', ',');
    const nova = alt ? '\\setlength{\\headheight}{' + alt + 'pt}' : '', ja = /\\setlength\s*\{?\\headheight\}?\s*\{[^}]*\}/.exec(texto);
    let linha = linhaDoPacote(ls, 'fancyhdr'); const sug = [];
    if (ja) linha = texto.slice(0, ja.index).split('\n').length;
    if (alt) {
      if (ja) sug.push({ rotulo: `Mudar a altura do cabeçalho para ${virg(alt)} pt`, edits: [{ de: ja.index, ate: ja.index + ja[0].length, texto: nova }] });
      else { const bd = /\\begin\s*\{document\}/.exec(texto); if (bd) sug.push({ rotulo: `Reservar ${virg(alt)} pt para o cabeçalho (no preâmbulo)`, edits: [{ de: bd.index, ate: bd.index, texto: nova + '\n' }] }); }
    }
    return { msg: 'O cabeçalho da página é mais alto que o espaço reservado para ele' + (tem && alt ? ` (${virg(+tem[1])} pt reservados; precisa de ${virg(alt)} pt)` : ''), linha: Math.max(0, linha), sug,
      dicaTxt: 'Aviso do pacote fancyhdr, repetido a cada página. O PDF sai, mas o cabeçalho pode ficar fora do lugar. A correção escreve ' + (nova || '\\setlength{\\headheight}{…}') + ' no preâmbulo; o texto da página pode descer muito pouco.' };
  }
  /** avisos do log (LaTeX/pacotes) -> itens do painel, com linha quando dá */
  function avisosDoLog(lista, texto) {
    const ls = texto.split('\n'), out = [], vistos = new Set();
    (lista || []).forEach(w => {
      let m, d = null;
      if ((m = /Reference `([^']+)' on page \d+ undefined(?: on input line (\d+))?/.exec(w))) d = { msg: `Referência “${m[1]}” indefinida`, linha: +(m[2] || 0), dicaTxt: 'Não existe \\label{' + m[1] + '} (confira o nome) ou falta compilar de novo: o LaTeX só resolve referências na segunda compilação.' };
      else if ((m = /Citation `([^']+)' on page \d+ undefined(?: on input line (\d+))?/.exec(w))) d = { msg: `Citação “${m[1]}” sem entrada na bibliografia`, linha: +(m[2] || 0), dicaTxt: 'Confira a chave em \\bibitem{' + m[1] + '} ou no arquivo .bib; com BibTeX/biber é preciso compilar mais de uma vez.' };
      else if ((m = /Label `([^']+)' multiply defined/.exec(w))) d = repetido(m[1], ls);          // vale para \label e também para \bibitem
      else if (/There were (undefined references|multiply-defined labels)|Rerun to get|Label\(s\) may have changed/.test(w)) return;
      else if (/float specifier changed to/.test(w)) return;          // não é problema: o LaTeX só aceitou colocar a figura também no alto da página
      else if (/headheight is too small/.test(w)) d = cabecalhoPequeno(w, ls, texto);
      else if ((m = /Package hyperref Warning: (.*)/.exec(w))) d = { msg: 'hyperref: ' + m[1].replace(/\s+/g, ' ').slice(0, 110), linha: 0, dicaTxt: /Token not allowed/.test(m[1]) ? 'Um comando de fórmula ou formatação num título de seção/PDF bookmark: use \\texorpdfstring{fórmula}{texto simples}.' : '' };
      else if ((m = /(?:Package|Class) (\S+) Warning: ([\s\S]*)/.exec(w))) d = { msg: m[1] + ': ' + m[2].split('(' + m[1] + ')').join(' ').replace(/\s+/g, ' ').slice(0, 160), linha: +((/input line (\d+)/.exec(w) || [])[1] || 0), dicaTxt: '' };
      else if ((m = /LaTeX Font Warning: Font shape `([^']+)' undefined/.exec(w))) d = { msg: `Fonte “${m[1]}” indisponível (o LaTeX usou outra)`, linha: 0, dicaTxt: 'Geralmente negrito/itálico numa fonte que não os tem (ex.: \\textbf dentro de \\texttt com a fonte padrão). Troque a família ou carregue um pacote de fonte completo (lmodern).' };
      else if ((m = /LaTeX Warning: (.*)/.exec(w))) d = { msg: m[1].replace(/\s+/g, ' ').slice(0, 120), linha: +((/input line (\d+)/.exec(w) || [])[1] || 0), dicaTxt: /Float too large|float specifier changed/.test(w) ? 'A figura/tabela não coube onde pedido: use [htbp] ou diminua o tamanho.' : '' };
      if (!d) return; const chave = d.msg + '@' + d.linha; if (vistos.has(chave)) return; vistos.add(chave);
      const ini = d.linha ? iniLinha(ls, d.linha) : 0; const item = Object.assign({ origem: 'compilacao', nivel: 'aviso', sug: [], ini, fim: ini + (ls[d.linha - 1] || '').length }, d);
      if (d.col !== undefined) { item.ini = ini + d.col; item.fim = item.ini + d.larg; item.exato = true; }
      out.push(item);
    });
    return out;
  }
  /* ---- erros da compilação (log do pdflatex) -> problemas com linha e sugestões ---- */
  function lerLog(erro, log, texto) {
    const out = [], todo = (erro || '') + '\n' + (log || '');
    const blocos = []; const ls = todo.split(/\r?\n/);          // o log do MiKTeX vem com CRLF: sem isto o “l.N” do erro não era reconhecido
    for (let k = 0; k < ls.length; k++) if (ls[k].startsWith('! ')) { blocos.push(ls.slice(k, k + 26)); k += 1; }
    const linhasTxt = texto.split('\n'), vistos = new Set();
    blocos.forEach(b => {
      const msg = b[0].slice(2).trim(), lm = b.map(l => /^l\.(\d+)\s?(.*)$/.exec(l)).find(Boolean); const linha = lm ? +lm[1] : 0, contexto = lm ? lm[2] : '';
      if (/^==>|Emergency stop|Fatal error/i.test(msg)) return;          // linhas de rodapé do log, não são erros
      const chave = msg + '@' + linha; if (vistos.has(chave)) return; vistos.add(chave);
      const d = { origem: 'compilacao', msg: msg.replace(/\.$/, ''), linha, sug: [], dicaTxt: '' };
      const ini = linha ? linhasTxt.slice(0, linha - 1).reduce((s, l) => s + l.length + 1, 0) : 0; d.ini = ini; d.fim = ini + (linhasTxt[linha - 1] || '').length;
      pontoDoLog(d, contexto, linhasTxt);
      if (/allowed only in math mode/i.test(msg)) {
        const cmd = (/(\\[A-Za-z]+)\s+allowed only/.exec(msg) || [])[1], ach = (!linha || !contexto.trim()) ? causaForaDeMat(texto, cmd) : null, alvo = ach ? ach.linha : 0;
        if (ach && /^\\[ij]$/.test(ach.nome)) d.dicaTxt = 'Seu documento redefine ' + ach.nome + ' (que no LaTeX é o ' + (ach.nome === '\\i' ? 'i sem ponto' : 'j sem ponto') + ', usado em acentos como \\\'{' + ach.nome + '}) para uma letra de fórmula: por isso nomes acentuados no texto e na bibliografia quebram. Renomeie a macro (por exemplo \\bI) e use o novo nome nas fórmulas.';
        if (alvo) { d.linha = alvo; const ini2 = linhasTxt.slice(0, alvo - 1).reduce((s, l) => s + l.length + 1, 0); d.ini = ini2; d.fim = ini2 + (linhasTxt[alvo - 1] || '').length; d.msg += ' (provável causa na linha ' + alvo + ')'; }
        else if (!linha || !contexto.trim()) d.dicaTxt = 'O LaTeX não disse a linha exata (o erro aparece ao montar título, índice ou cabeçalho). Procure ' + (cmd || 'o comando') + ' — ou um \\newcommand que o use — em títulos de seção, \\caption, \\author ou texto fora de $…$.';
      }
      let m;
      if ((m = /Undefined control sequence/i.exec(msg))) {
        const cmd = (/(\\[A-Za-z@]+)\s*$/.exec(b.find(l => /^\\[A-Za-z@]+/.test(l) || /\\[A-Za-z@]+$/.test(l)) || '') || /(\\[A-Za-z@]+)\s*$/.exec(contexto) || [])[1];
        d.msg = 'Comando desconhecido' + (cmd ? ` ${cmd}` : '');
        const nome = cmd ? cmd.slice(1) : '', pac = nome in PACOTE ? PACOTE[nome] : undefined;
        if (pac && !temPacote(texto, pac)) d.sug.push({ rotulo: `Adicionar \\usepackage{${pac}} ao preâmbulo`, edits: [editUsepackage(texto, pac)] });
        else d.dicaTxt = 'Erro de digitação no nome do comando? Ou falta o pacote que o define.';
      } else if ((m = /Unicode character (\S+) \(U\+([0-9A-Fa-f]+)\)/i.exec(msg))) {
        const ch = m[1], hex = m[2].toUpperCase().padStart(4, '0'), cmd = UNI[hex];
        d.msg = `O caractere “${ch}” (U+${hex}) não existe na fonte do LaTeX`;
        d.dicaTxt = 'O pdflatex só desenha os caracteres que a fonte do documento tem. Troque pelo comando equivalente' + (cmd ? ` (${cmd})` : '') + ', declare o caractere no preâmbulo ou compile com XeLaTeX/LuaLaTeX.';
        if (cmd) {
          for (let dl = 0; dl <= 3; dl++) {          // o erro aponta o fim do parágrafo: procura o caractere nas linhas de cima
            const ln = linha - 1 - dl, ix = ln >= 0 ? (linhasTxt[ln] || '').indexOf(ch) : -1;
            if (ix >= 0) { const base = linhasTxt.slice(0, ln).reduce((s, l) => s + l.length + 1, 0) + ix; d.ini = base; d.fim = base + ch.length; d.sug.push({ rotulo: `Trocar “${ch}” por $${cmd}$`, edits: [{ de: base, ate: base + ch.length, texto: cmd === '-' ? '$-$' : `$${cmd}$` }] }); break; }
          }
          const pos = editUsepackage(texto, 'x'); const decl = `\\DeclareUnicodeCharacter{${hex.replace(/^0+/, '')}}{\\ensuremath{${cmd}}}\n`;
          d.sug.push({ rotulo: `Aceitar “${ch}” no documento inteiro (\\DeclareUnicodeCharacter)`, edits: [{ de: pos.de, ate: pos.ate, texto: decl }] });
        }
      } else if (/allowed only in math mode/i.test(msg)) { d.dicaTxt = (d.dicaTxt ? d.dicaTxt + ' ' : '') + 'Esse comando só vale dentro de fórmula: ponha a expressão entre $…$. Se vem de um \\newcommand (como \\R), defina-o com \\ensuremath{…} para funcionar também no texto; atenção a títulos de seção, \\caption e \\item.';
      } else if (/Missing \$ inserted/i.test(msg)) d.dicaTxt = 'Falta $…$ ao redor de uma fórmula (ou há _ ^ fora de fórmula, ou um $ sem par). Veja as sugestões nesta linha.';
      else if (/Extra \}, or forgotten \$/i.test(msg)) d.dicaTxt = 'Há uma } sobrando ou faltou fechar um $ antes desta linha.';
      else if (/(File ended while scanning|Runaway argument|Paragraph ended before)/i.test(msg)) d.dicaTxt = 'Uma { ficou sem a } correspondente (confira as chaves das linhas acima).';
      else if ((m = /Environment (\S+) undefined/i.exec(msg))) {
        const pac = ENV_PACOTE[m[1]]; d.msg = `Ambiente “${m[1]}” não existe`;
        if (pac && !temPacote(texto, pac)) d.sug.push({ rotulo: `Adicionar \\usepackage{${pac}} ao preâmbulo`, edits: [editUsepackage(texto, pac)] });
        else d.dicaTxt = 'Erro de digitação no nome do ambiente? Ou falta o pacote que o define.';
      } else if (/Missing \\begin\{document\}/i.test(msg)) d.dicaTxt = 'Falta \\begin{document} depois do preâmbulo (ou há texto antes dele).';
      else if ((m = /File `([^']+)' not found/i.exec(msg))) d.dicaTxt = `O arquivo ${m[1]} não foi encontrado: confira o nome e a pasta${/\.(sty|cls)$/.test(m[1]) ? ' (ou instale o pacote no MiKTeX)' : ''}.`;
      else if (/Too many \}'s/i.test(msg)) d.dicaTxt = 'Há mais } do que { (procure uma } sobrando).';
      else if (/Misplaced alignment tab character &/i.test(msg)) d.dicaTxt = '& fora de tabela: use \\& para o símbolo.';
      else if (/Misplaced \\noalign|Illegal parameter number|Use of \\\S+ doesn't match/i.test(msg)) d.dicaTxt = 'Confira a definição do comando e o número de argumentos.';
      preambuloEPacotes(d, msg, b, linhasTxt, texto);
      out.push(d);
    });
    // consequências de outro erro (mesma linha ou ponto de partida igual) não viram itens à parte
    const temBegin = /\\begin\{document\}/.test(texto), vm = new Set();
    return out.filter((d, i) => {
      const k = d.msg.replace(/\s*\(.*$/, '') + '|' + (/Missing \\begin|scheme/.test(d.msg) ? '' : d.linha); if (vm.has(k)) return false; vm.add(k);
      if (/Missing \\begin\{document\}/.test(d.msg) && temBegin && out.slice(0, i).some(x => /Undefined control sequence|Comando desconhecido|Environment|Ambiente|Illegal|Missing number/.test(x.msg) || x.linha === d.linha)) return false;
      if (/\\begin\{document\} ended by|Misplaced alignment tab/.test(d.msg) && out.slice(0, i).some(x => /Ambiente|Environment/.test(x.msg) && Math.abs(x.linha - d.linha) <= 1)) return false;
      return true;
    });
  }
  /** "l.12 texto até aqui": o LaTeX corta a linha onde parou. Acha esse pedaço na linha e marca o último comando ou caractere lido */
  function pontoDoLog(d, contexto, linhasTxt) {
    const ln = linhasTxt[d.linha - 1]; if (!d.linha || ln === undefined) return;
    const lido = contexto.replace(/^\.\.\./, '').replace(/\s+$/, ''); if (!lido) return;
    const k = ln.indexOf(lido); if (k < 0 || ln.indexOf(lido, k + 1) >= 0) return;          // não achou, ou aparece duas vezes: fica a linha inteira
    const fim = k + lido.length, m = /(\\[A-Za-z@]+\*?|\\.|\S)$/.exec(ln.slice(0, fim)); if (!m) return;
    const base = iniLinha(linhasTxt, d.linha); d.ini = base + fim - m[0].length; d.fim = base + fim; d.exato = true;
  }
  /** erro de abre/fecha na compilação: o LaTeX só percebe adiante; o verificador do texto sabe onde está o { ou o $ sem par */
  function apontaFechamento(d, lista) {
    const quais = /Too many \}'s|Extra \}/i.test(d.msg) ? ['chave-sobrando', 'chave-aberta', 'matematica-aberta']
      : /File ended while scanning|Runaway argument|Paragraph ended before|Missing \} inserted/i.test(d.msg) ? ['chave-aberta', 'matematica-aberta']
        : /Missing \$ inserted|Display math should end|Bad math environment delimiter/i.test(d.msg) ? ['matematica-aberta', 'falta-cifrao', 'fecha-sem-abrir']
          : /ended by \\end|\\begin\{[^}]*\} on input line/i.test(d.msg) ? ['falta-end', 'end-sem-begin'] : null;
    if (!quais) return;
    const perto = lista.filter(x => quais.includes(x.codigo) && (!d.linha || x.linha <= d.linha)).sort((a, b) => quais.indexOf(a.codigo) - quais.indexOf(b.codigo) || b.linha - a.linha)[0];
    if (!perto) return;
    if (d.linha && perto.linha !== d.linha) d.percebido = d.linha;
    d.linha = perto.linha; d.ini = perto.ini; d.fim = perto.fim; d.exato = true; d.onde = perto.msg;
    perto.sug.forEach(s => { if (d.sug.length < 4 && !d.sug.some(x => x.rotulo === s.rotulo)) d.sug.push(s); });
  }
  /** erros de preâmbulo e de pacotes: acha a linha certa no documento (o log aponta o arquivo do pacote), explica e sugere */
  function preambuloEPacotes(d, msg, b, linhasTxt, texto) {
    let m; const dica = x => { d.dicaTxt = d.dicaTxt ? d.dicaTxt + ' ' + x : x; };
    const vaiPara = n => { if (n > 0) { d.linha = n; d.ini = iniLinha(linhasTxt, n); d.fim = d.ini + (linhasTxt[n - 1] || '').length; } };
    // erros de pacote: a linha do log é a do arquivo .sty/.def; a que importa é a do \usepackage no documento
    const pk = (/Package (\S+) Error/i.exec(msg) || /for package (\S+?)\.?$/i.exec(msg) || [])[1] || (/Encoding (?:file|scheme)/.test(msg) ? 'fontenc' : '');
    if (pk && (d.linha > linhasTxt.length || !new RegExp(pk.replace(/[-.]/g, '\\$&')).test(linhasTxt[d.linha - 1] || ''))) { const n = pk === 'tikz' && /library/.test(msg) ? (linhasTxt.findIndex(l => /\\usetikzlibrary/.test(l)) + 1) : linhaDoPacote(linhasTxt, pk); if (n) { vaiPara(n); d.msg += ` (pacote ${pk}, linha ${n})`; } else d.linha = 0; }
    if ((m = /File `([^']+)\.(sty|cls)' not found/.exec(msg))) {
      const nome = m[1].replace(/\s+/g, ''), alvo = maisParecido(nome, m[2] === 'cls' ? CLASSES : PACOTES_COMUNS), n0 = linhasTxt.findIndex(l => /\\(?:usepackage|documentclass|RequirePackage)/.test(l) && l.replace(/\s+/g, '').includes(nome)) + 1, n = n0 || d.linha;
      if (n0) vaiPara(n0);          // o LaTeX aponta a linha seguinte ao \usepackage; a que importa é a do próprio pacote
      const ln = linhasTxt[n - 1] || '', ix = ln.indexOf(m[1].split('').join('') ) >= 0 ? ln.indexOf(m[1]) : ln.replace(/\s+/g, '').indexOf(nome) >= 0 ? ln.search(new RegExp(nome.split('').join('\\s*'))) : -1;
      if (alvo && alvo !== nome && ix >= 0) { const base = iniLinha(linhasTxt, n) + ix, m2 = new RegExp(nome.split('').map(c => c.replace(/[-.]/g, '\\$&')).join('\\s*')).exec(ln.slice(ix)); d.sug.unshift({ rotulo: `Trocar “${nome}” por “${alvo}”`, edits: [{ de: base, ate: base + (m2 ? m2[0].length : nome.length), texto: alvo }] }); d.dicaTxt = `${m[2] === 'cls' ? 'Classe' : 'Pacote'} “${nome}” não existe: erro de digitação? O mais parecido é “${alvo}”.`; }
      else if (m[2] === 'sty') dica('Se o pacote existe de verdade, ele não está instalado: o MiKTeX instala sob demanda (aparece o botão “Instalar agora”); se foi você que escreveu, confira o nome.');
      if (/\s/.test((ln.match(new RegExp('\\{[^}]*' + nome.split('').join('\\s*') + '[^}]*\\}')) || [''])[0].replace(/[{}]/g, '').trim()) && !/,/.test(ln)) dica('Há um espaço no meio do nome do pacote; o LaTeX o ignora e procura “' + nome + '”.');
    } else if (/Option clash for package (\S+?)\.?$/.test(msg)) { const p2 = /package (\S+?)\.?$/.exec(msg)[1]; d.msg = `Pacote “${p2}” carregado duas vezes com opções diferentes`; d.dicaTxt = `Junte as opções num só \\usepackage[...]{${p2}} ou, se um pacote carrega o outro por trás, declare antes \\PassOptionsToPackage{opção}{${p2}} (antes do \\documentclass).`; }
    else if ((m = /Unknown option [`'‘]([^'’`]+)['’] for package [`'‘]?(\S+?)['’]?\.?$/.exec(msg)) || (m = /Unknown option [`']([^']+)'/.exec(msg))) { dica(`A opção “${m[1]}” não existe${m[2] ? ' no pacote ' + m[2] : ''}. ` + (pk === 'babel' || /babel/.test(msg) ? 'Para português use brazilian ou portuguese; para inglês, english; francês: french; espanhol: spanish.' : 'Veja a documentação do pacote para as opções válidas.')); }
    else if ((m = /I did not find the tikz library '([^']+)'/.exec(msg))) dica(`A biblioteca “${m[1]}” do TikZ não existe. Nomes comuns: arrows.meta, positioning, calc, shapes.geometric, decorations.pathmorphing, patterns, fit, backgrounds, matrix.`);
    else if (/Command (\\\S+) already defined/.test(msg)) {
      const nome = /Command (\\\S+) already/.exec(msg)[1], ln = linhasTxt[d.linha - 1] || '';
      if (/\\newtheorem/.test(ln)) dica('O teorema/ambiente já foi declarado antes: apague esta repetição (ou use outro nome).');
      else { const ix = ln.indexOf('\\newcommand'); if (ix >= 0) { const base = iniLinha(linhasTxt, d.linha) + ix; d.sug.push({ rotulo: 'Trocar \\newcommand por \\renewcommand (redefinir)', edits: [{ de: base, ate: base + 11, texto: '\\renewcommand' }] }, { rotulo: 'Trocar por \\providecommand (só define se ainda não existe)', edits: [{ de: base, ate: base + 11, texto: '\\providecommand' }] }); } dica(`${nome} já existe (do LaTeX, de um pacote ou de outra definição sua). Renomeie ou use \\renewcommand se quer mesmo trocar.`); }
    } else if (/Command (\\\S+) undefined/.test(msg) && /LaTeX Error/.test(msg)) { const ln = linhasTxt[d.linha - 1] || '', ix = ln.indexOf('\\renewcommand'); if (ix >= 0) { const base = iniLinha(linhasTxt, d.linha) + ix; d.sug.push({ rotulo: 'Trocar \\renewcommand por \\newcommand (o comando ainda não existe)', edits: [{ de: base, ate: base + 13, texto: '\\newcommand' }] }); } dica('\\renewcommand só serve para comandos que já existem; este ainda não foi definido (ou o nome tem erro de digitação).'); }
    else if (/Missing number, treated as zero|Illegal unit of measure/.test(msg)) dica('Falta o número ou a unidade de um comprimento (pt, cm, mm, em): por exemplo \\setlength{\\parindent}{0pt}. Confira se um valor ficou vazio.');
    else if (/Can be used only in preamble/.test(msg)) {
      const ln = linhasTxt[d.linha - 1] || '', mp = /\\(?:usepackage|documentclass)(?:\[[^\]]*\])?\{[^}]*\}/.exec(ln);
      if (mp && /\\usepackage/.test(ln)) { const ini = iniLinha(linhasTxt, d.linha), mc = /\\documentclass(?:\[[^\]]*\])?\{[^}]*\}[^\n]*\n?/.exec(texto), pos = mc ? mc.index + mc[0].length : 0; d.sug.push({ rotulo: 'Mover este \\usepackage para o preâmbulo', edits: [{ de: ini, ate: ini + ln.length + 1, texto: '' }, { de: pos, ate: pos, texto: mp[0] + '\n' }] }); }
      dica('\\usepackage e \\documentclass só valem antes de \\begin{document}.');
    } else if (/fontspec|unicode-math|luacode|polyglossia/.test(msg + ' ' + b.join(' '))) dica('Esses pacotes (fontspec, unicode-math, polyglossia) só funcionam com XeLaTeX ou LuaLaTeX; o WTeX compila com pdflatex. Use lmodern/fontenc e inputenc, ou compile o arquivo com xelatex fora do WTeX.');
    else if (/Encoding (?:file|scheme)/.test(msg) && /T2A|T2B|T2C|X2|LGR|T5|OT2/.test(msg + b.join(' '))) dica('Falta a codificação de fontes desse alfabeto (cirílico, grego, vietnamita…): instale o pacote de fontes correspondente no MiKTeX (cyrillic, greek-fontenc, vntex…) ou remova a opção em \\usepackage[...]{fontenc}.');
    else if (/No \\title given/.test(msg)) { const ia = linhasTxt.findIndex(l => /\\author/.test(l)); const n = ia >= 0 ? ia + 1 : (linhasTxt.findIndex(l => /\\begin\{document\}/.test(l)) + 1); if (n) { const ini = iniLinha(linhasTxt, n); d.sug.push({ rotulo: 'Adicionar \\title{Título} antes de \\maketitle', edits: [{ de: ini, ate: ini, texto: '\\title{Título}\n' }] }); } dica('\\maketitle precisa de \\title{...} (e \\author, \\date se quiser).'); }
    else if (/File ended while scanning use of|Runaway argument|Paragraph ended before/.test(msg) && !d.linha) { const n = chaveAberta(linhasTxt); if (n) { vaiPara(n); d.msg += ` (a chave aberta nesta linha, ${n}, não fecha)`; } }
    else if (/Missing \\begin\{document\}/.test(msg) && !/\\begin\{document\}/.test(texto)) dica('O documento não tem \\begin{document} (e \\end{document} no fim).');
  }
  // as sugestões da análise estática na mesma linha (ou perto) também valem para o erro da compilação
  function juntaEstatico(d, lista) {
    if (!d.linha) return;
    lista.filter(x => Math.abs(x.linha - d.linha) <= 2 && x.nivel === 'erro').forEach(x => x.sug.forEach(s => { if (d.sug.length < 4) d.sug.push(s); }));
  }

  /* ---- ignorar: avisos que o projeto aceita (guardado por arquivo) ---- */
  const lerIgn = () => ((T.ls.get('probIgn', {}) || {})[S.caminho || ''] || []);
  const gravaIgn = l => { const todos = Object.assign({}, T.ls.get('probIgn', {}) || {}); if (l.length) todos[S.caminho || ''] = l; else delete todos[S.caminho || '']; T.ls.set('probIgn', todos); };
  const chaveIgn = d => d.codigo + '|' + d.msg, chaveTipo = d => d.codigo + '|*';
  let ocultos = 0;
  function filtra(lista) { const ign = new Set(lerIgn()); const r = lista.filter(d => !ign.has(chaveIgn(d)) && !ign.has(chaveTipo(d))); ocultos = lista.length - r.length; return r; }
  /* ---- gramática (LanguageTool): apontamentos do verificador entram como avisos, com sublinhado no TeX e correções de um clique ---- */
  let gram = { texto: '', lista: [] }, gramNaTela = '';
  /** enquanto você escreve, os apontamentos acompanham o texto: os que ficam antes da edição não mudam, os depois deslizam, os que tocam o trecho editado somem */
  function ajustaGram(t) {
    const a = gram.texto, b = t, m = Math.min(a.length, b.length); let p = 0, s = 0;
    while (p < m && a.charCodeAt(p) === b.charCodeAt(p)) p++;
    while (s < m - p && a.charCodeAt(a.length - 1 - s) === b.charCodeAt(b.length - 1 - s)) s++;
    const delta = b.length - a.length, fimAntigo = a.length - s, acum = []; let q = 0; b.split('\n').forEach(l => { acum.push(q); q += l.length + 1; });
    const linhaDe = pos => { let lo = 0, hi = acum.length - 1; while (lo < hi) { const k = (lo + hi + 1) >> 1; if (acum[k] <= pos) lo = k; else hi = k - 1; } return lo + 1; };
    const lista = [];
    const junto = trecho => /^[^\n.!?]{0,20}$/.test(trecho);          // a edição foi colada no trecho ou na palavra vizinha (o “s” de “these operator” é logo DEPOIS dele): o aviso já não vale
    gram.lista.forEach(d => {
      if (d.fim <= p) { if (!junto(a.slice(d.fim, p))) lista.push(d); }
      else if (d.ini >= fimAntigo) { if (!junto(a.slice(fimAntigo, d.ini))) lista.push(Object.assign({}, d, { ini: d.ini + delta, fim: d.fim + delta, linha: linhaDe(d.ini + delta), sug: d.sug.map(x => ({ rotulo: x.rotulo, edits: x.edits.map(e => ({ de: e.de + delta, ate: e.ate + delta, texto: e.texto })) })) })); }
    });
    gram = { texto: b, lista };
  }
  const comGram = (lista, t) => { if (gram.texto && gram.texto !== t) ajustaGram(t); return gram.texto === t ? lista.concat(gram.lista) : lista; };
  /* ---- execução da análise ---- */
  const textoDoc = () => norm(T.textoCompleto());
  function rodaDoc() {
    if (!S.doc) { doc = { texto: '', lista: [] }; atualiza(); return; }
    const t = textoDoc(); doc = { texto: t, lista: filtra(comGram(V.verifica(t), t)) };
    atualiza();
  }
  function rodaTex() {
    if (!T.Dock.visivel('tex') || !S.doc) { camadaErr.innerHTML = ''; dica.hidden = true; return; }
    const t = norm(ta.value); tex = t === doc.texto ? doc : { texto: t, lista: filtra(comGram(V.verifica(t), t)) };
    pintaOndas(); mostraDica();
  }
  let timer = 0, timerT = 0;
  function agenda(ms) { clearTimeout(timer); timer = setTimeout(rodaDoc, ms === undefined ? 700 : ms); }
  function agendaTex() { clearTimeout(timerT); timerT = setTimeout(rodaTex, Math.min(1500, 350 + ta.value.length / 200)); }

  /* ---- botão do topo ---- */
  /* os apontamentos de gramática/ortografia da revisão são sugestões: ficam na ferramenta Gramática e no sublinhado do TeX, fora dos alertas do alto */
  const alertas = () => doc.lista.filter(d => !d.gram);
  function contagem() { const l = alertas(), ce = compil.filter(d => d.nivel !== 'aviso').length, ne = l.filter(d => d.nivel === 'erro').length; return { e: ne + ce, a: l.length - ne + (compil.length - ce) }; }
  function atualiza() {
    const { e, a } = contagem();
    botao.className = 'ic bt-erros ' + (e ? 'tem-erro' : a ? 'tem-aviso' : 'ok');
    botao.textContent = e ? `✖ ${e}` : a ? `⚠ ${a}` : '✓';
    botao.title = e || a ? `${e} erro${e === 1 ? '' : 's'} e ${a} aviso${a === 1 ? '' : 's'} no documento — clique para ver e corrigir` : 'Nenhum problema encontrado no documento';
    marcaBlocos();
    if (pop) desenhaLista();
    const marca = doc.lista.filter(d => d.gram).map(d => d.ini + ':' + d.regra).join(); if (marca !== gramNaTela) { gramNaTela = marca; if (T.hooks.listaGram) T.hooks.listaGram(); }          // a lista da aba Gramática acompanha
  }

  /* ---- marcas nos blocos do Visual ---- */
  function inicioDosBlocos() { const r = []; let pos = norm(S.doc.pre + S.doc.lead).length; S.doc.blocos.forEach(b => { r.push(pos); pos += norm(b.src + b.ws).length; }); return r; }          /* os apontamentos contam no texto com \n: arquivo com \r\n andava uma posição por linha */
  function marcaBlocos() {
    document.querySelectorAll('#papel .bl.tem-erro, #papel .bl.tem-aviso').forEach(e => { e.classList.remove('tem-erro', 'tem-aviso'); e.removeAttribute('data-prob'); });
    if (!S.doc || doc.texto !== norm(T.textoCompleto())) return;
    const ini = inicioDosBlocos(), por = new Map();
    alertas().forEach(d => {
      let lo = 0, hi = ini.length - 1; if (!ini.length || d.ini < ini[0]) return;
      while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ini[m] <= d.ini) lo = m; else hi = m - 1; }
      if (lo > 0 && doc.texto[ini[lo] - 1] !== '\n' && !doc.texto.slice(ini[lo], d.ini).includes('\n')) lo--;          /* sobra na MESMA linha do bloco anterior (um } depois do título): a marca vai na linha que se vê */
      (por.get(lo) || por.set(lo, []).get(lo)).push(d);
    });
    por.forEach((ds, i) => { const el = T.elBloco(i); if (!el) return; el.classList.add(ds.some(d => d.nivel === 'erro') ? 'tem-erro' : 'tem-aviso'); el.dataset.prob = ds.slice(0, 3).map(d => { const r = V.trechoMarcado(doc.texto, d.ini, d.fim); return d.msg + ' — linha ' + r.linha + ', col. ' + r.col + ': ' + doc.texto.slice(Math.max(doc.texto.lastIndexOf('\n', d.ini - 1) + 1, d.ini - 25), d.ini) + ' ▶' + doc.texto.slice(d.ini, d.ini + 18).split('\n')[0]; }).join('\n'); });
  }
  if (T.hooks) { const antes = T.hooks.aoReconstruir; T.hooks.aoReconstruir = () => { if (antes) antes(); marcaBlocos(); }; }

  /* ---- ondinhas no código e dica na linha do cursor ---- */
  function pintaOndas() {
    const t = ta.value, l = tex.lista; if (!l.length) { camadaErr.innerHTML = ''; return; }
    let h = '', p = 0; const nt = norm(t), ok = nt === tex.texto;
    if (!ok) { camadaErr.innerHTML = ''; return; }
    const ordenadas = l.slice().sort((a, b) => a.ini - b.ini);
    ordenadas.forEach(d => { if (d.ini < p) return; const fim = Math.min(d.fim, nt.length); h += esc(t.slice(p, d.ini)) + `<mark class="e-${d.nivel}">` + esc(t.slice(d.ini, fim)) + '</mark>'; p = fim; });
    camadaErr.innerHTML = h + esc(t.slice(p)) + '\n '; camadaErr.scrollTop = ta.scrollTop; camadaErr.scrollLeft = ta.scrollLeft;
  }
  ta.addEventListener('scroll', () => { camadaErr.scrollTop = ta.scrollTop; camadaErr.scrollLeft = ta.scrollLeft; });
  function mostraDica() {
    if (!tex.lista.length || !(ta._cmFoco || document.activeElement === ta) || norm(ta.value) !== tex.texto) { dica.hidden = true; return; }
    const pos = ta.selectionStart, linha = tex.texto.slice(0, pos).split('\n').length;
    const aqui = tex.lista.filter(d => d.linha === linha || (pos >= d.ini && pos <= d.fim));
    if (!aqui.length) { dica.hidden = true; return; }
    const d = aqui[0];
    dica.innerHTML = `<span class="er-ic ${d.nivel}">${d.nivel === 'erro' ? '✖' : '⚠'}</span><span class="dica-msg" title="Ir para o ponto exato">${esc(d.msg)} <b>col. ${V.trechoMarcado(tex.texto, d.ini, d.fim).col}</b></span>` + d.sug.slice(0, 3).map((s, k) => `<button type="button" class="dica-fix" data-k="${k}" title="${esc(s.rotulo)}">${esc(s.rotulo)}</button>`).join('') + (aqui.length > 1 ? `<span class="muted">+${aqui.length - 1}</span>` : '');
    dica.hidden = false; dica._d = d;
  }
  ['keyup', 'click', 'focus'].forEach(e => ta.addEventListener(e, () => setTimeout(mostraDica, 0)));
  ta.addEventListener('blur', () => { setTimeout(() => { if (!dica.contains(document.activeElement)) dica.hidden = true; }, 200); });
  dica.addEventListener('mousedown', ev => ev.preventDefault());
  dica.addEventListener('click', ev => { if (ev.target.closest('.dica-msg') && dica._d && T.hooks.irNoTex) { T.hooks.irNoTex({ linha: dica._d.linha, ini: dica._d.ini, fim: dica._d.fim }); return; } const b = ev.target.closest('.dica-fix'); if (b && dica._d) corrige(tex, dica._d, dica._d.sug[+b.dataset.k], 'tex'); });
  ta.addEventListener('input', agendaTex);
  const aoCodAnt = T.hooks.aoCod; T.hooks.aoCod = () => { if (aoCodAnt) aoCodAnt(); agendaTex(); };

  /* ---- aplicar uma correção ---- */
  function corrige(base, d, s, origem) {
    if (!s) return;
    const atual = origem === 'tex' ? norm(ta.value) : textoDoc();
    if (atual !== base.texto) { T.aviso('O texto mudou desde a análise: confira de novo.', 3500); (origem === 'tex' ? rodaTex : rodaDoc)(); return; }
    const novo = V.aplica(base.texto, s.edits), pos = Math.min(...s.edits.map(e => e.de));
    if (d.gram) gram.lista = gram.lista.filter(x => !(x.ini < d.fim && x.fim > d.ini));          // a sugestão foi aplicada: o aviso (e o que se sobrepõe a ele) sai na hora
    const tv = T.Dock.visivel('tex');
    if (tv || origem === 'tex') {
      const topo = ta.scrollTop; ta.value = novo; ta.setSelectionRange(pos, pos); ta.scrollTop = topo; if (T.hooks.aoCod) T.hooks.aoCod();
      if (T.hooks.aplicaTexAgora) T.hooks.aplicaTexAgora(true);
    } else {
      const eol = S.doc.eol === '\r\n' ? novo.replace(/\n/g, '\r\n') : novo;
      T.transacao(() => { S.doc = P.parse(eol); return true; });
    }
    T.aviso('Corrigido: ' + s.rotulo, 3000);
    rodaDoc(); rodaTex();
    if (tv && T.hooks.estruturaIr) { /* mantém a vista */ }
  }

  /* ---- lista (popover) ---- */
  let pop = null;
  const fechaPop = () => { if (pop) { pop.remove(); pop = null; } document.removeEventListener('pointerdown', foraPop, true); document.removeEventListener('keydown', teclaPop, true); };
  const foraPop = ev => { if (pop && !pop.contains(ev.target) && ev.target !== botao) fechaPop(); };
  const teclaPop = ev => { if (ev.key === 'Escape') { ev.preventDefault(); fechaPop(); } };
  const DE_FECHAR = new Set(['chave-aberta', 'matematica-aberta', 'falta-end']);          // o que falta fechar: já mostra onde o fechamento entra
  /** a linha como fica com a correção s (a primeira mudança dela) */
  function comoFica(s) { const e = s.edits[0]; if (!e) return ''; const r = V.trechoMarcado(doc.texto, e.de, e.ate, e.texto); return `<span class="er-pos">com “${esc(s.rotulo)}” (linha ${r.linha}):</span><code>${r.html}</code>`; }
  /* ---- abas da janela: LaTeX (a de sempre, a única que conta no botão do alto), Ortografia e Revisar (só a 1ª parte: referências, citações, .bib e arquivos) */
  let abaPop = 'latex'; const rev = { dados: null, carregando: false, erro: '', texto: '' }; let ortoMemo = { texto: null, lista: [] };
  const abreFerr = k => { fechaPop(); if (window.TexDock && window.TexDock.abrir) window.TexDock.abrir('ferr_' + k); else if (T.ferramentas) T.ferramentas(k); };
  function itensOrto() {
    const O = T.ortografia, t = textoDoc();
    if (!O || !O.ativo()) return null;
    if (ortoMemo.texto !== t) ortoMemo = { texto: t, lista: O.itens(t).slice(0, 100).map(x => ({ ...x, linha: t.slice(0, x.ini).split('\n').length })) };
    return ortoMemo.lista;
  }
  function corpoOrto() {
    const l = itensOrto(), O = T.ortografia, btnFer = '<div class="er-sec er-ferr"><button type="button" class="btn sm" data-a="ir-gram">Abrir a ferramenta Gramática (revisão completa) →</button></div>';
    if (!l) return '<div class="er-lista">' + btnFer + '<div class="er-vazio">O corretor está desligado ou sem dicionário.<br><span class="muted">Ligue em ☰ › Configurações › Idiomas e corretor.</span></div></div>';
    if (!l.length) return '<div class="er-lista">' + btnFer + '<div class="er-vazio">✓ Nenhuma palavra fora do dicionário.<br><span class="muted">São as mesmas palavras sublinhadas de vermelho no TeX e no Visual. A gramática e o estilo ficam na ferramenta Gramática.</span></div></div>';
    return '<div class="er-lista">' + btnFer + '<div class="er-sec">' + l.length + ' palavra' + (l.length > 1 ? 's' : '') + ' fora do dicionário (as sublinhadas de vermelho)</div>' + l.map((x, k) => `<div class="er-item aviso" data-o="${k}"><div class="er-topo"><span class="er-ic aviso">⚠</span><span class="er-msg">“${esc(x.palavra)}”</span><button type="button" class="er-ir" data-a="ir-o">linha ${x.linha}</button></div>
      <div class="er-sugs"><span class="er-sug-lista"></span><button type="button" class="er-fix" data-a="dic-o">Adicionar ao dicionário</button></div></div>`).join('') + '</div>';
  }
  let geracaoSug = 0;
  function preencheSugs() {          // as sugestões chegam aos poucos: a aba abre na hora e os botões de troca aparecem em seguida
    const O = T.ortografia, g = ++geracaoSug, els = pop ? [...pop.querySelectorAll('.er-item[data-o] .er-sug-lista')] : [], pal = els.map(e => ortoMemo.lista[+e.closest('.er-item').dataset.o].palavra);
    if (O && pal.length) O.sugereAos(pal, (i, w, sug) => { if (els[i] && els[i].isConnected) els[i].innerHTML = sug.slice(0, 3).map(s => `<button type="button" class="er-fix" data-a="troca-o" data-s="${esc(s)}">${esc(s)}</button>`).join(''); }, () => g === geracaoSug && pop && abaPop === 'orto');
  }
  async function carregaRevisar() {
    if (rev.carregando || !T.revisarRefs) return;
    rev.carregando = true; rev.erro = ''; if (pop) desenhaLista();
    try { rev.dados = await T.revisarRefs(); rev.texto = textoDoc(); } catch (e) { rev.erro = e.message || 'Falhou.'; }
    rev.carregando = false; if (pop) desenhaLista();
  }
  function corpoRevisar() {
    const btnFer = '<div class="er-sec er-ferr"><button type="button" class="btn sm" data-a="ir-revisar">Abrir a ferramenta Revisar (enunciados, notação, estilo e números) →</button></div>';
    const com = h => '<div class="er-lista">' + btnFer + h + '</div>';
    if (rev.carregando) return com('<div class="er-vazio">Conferindo os cruzamentos…</div>');
    if (rev.erro) return com(`<div class="er-vazio">${esc(rev.erro)}</div>`);
    if (!rev.dados) return com('<div class="er-vazio">Clique em “Verificar de novo” para conferir os cruzamentos: referências, citações e arquivos que apontam para algo que não existe.</div>');
    const NV = { erro: '✖', aviso: '⚠', info: 'ℹ' };
    const itens = rev.dados.map((x, k) => `<div class="er-item ${x.nivel === 'erro' ? 'erro' : 'aviso'}" data-r="${k}"><div class="er-topo"><span class="er-ic ${x.nivel === 'erro' ? 'erro' : 'aviso'}">${NV[x.nivel] || '•'}</span><span class="er-msg">${esc(x.msg)}</span>${x.linha ? `<button type="button" class="er-ir" data-a="ir-r">${esc((x.arquivo_nome && x.arquivo && norm(x.arquivo) !== norm(T.S.caminho) ? x.arquivo_nome + ':' : '') + 'linha ' + x.linha)}</button>` : ''}</div></div>`).join('');
    return com('<div class="er-sec">Referências, citações, .bib e arquivos' + (rev.texto && rev.texto !== textoDoc() ? ' · o texto mudou: Verificar de novo' : '') + '</div>' + (itens || '<div class="er-vazio">✓ Nada de errado encontrado.</div>'));
  }
  /* aba Referências: o que pode prejudicar numa entrada da bibliografia (thebibliography e as entradas citadas do .bib) */
  const bibAv = { texto: null, lista: [], carregando: false };
  function itensRefs() {
    const B = window.BibRef; if (!B) return [];
    const t = textoDoc().replace(/\r\n/g, '\n');
    if (bibAv.texto === t) return bibAv.lista;
    const l = B.lista(t), usadas = B.citadas(t);
    const linhaDe = k => { const m = new RegExp('\\\\bibitem\\s*(\\[[^\\]]*\\])?\\s*\\{' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\}').exec(t); return m ? t.slice(0, m.index).split('\n').length : 0; };
    bibAv.texto = t; bibAv.lista = l ? B.confere(l.itens).map(x => ({ ...x, linha: linhaDe(x.chave) })) : [];
    const nomes = []; for (const m of t.matchAll(/\\bibliography\s*\{([^}]*)\}|\\addbibresource\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}/g)) (m[1] || m[2]).split(',').forEach(x => nomes.push(x.trim()));
    if (nomes.length && T.S.caminho) {
      bibAv.carregando = true;
      fetch('/api/bib?caminho=' + encodeURIComponent(T.S.caminho) + '&nomes=' + encodeURIComponent(nomes.join(','))).then(r => r.json()).then(r => {
        if (bibAv.texto !== t) return;
        bibAv.lista = bibAv.lista.concat(B.confereBib(r.entradas || {}, usadas)); bibAv.carregando = false; if (pop) desenhaLista();
      }).catch(() => { bibAv.carregando = false; });
    }
    return bibAv.lista;
  }
  function corpoRefs() {
    const l = itensRefs(), btn = '<div class="er-sec er-ferr"><button type="button" class="btn sm" data-a="ir-refs">Buscar e organizar referências →</button> <button type="button" class="btn sm" data-a="sug-refs" title="Procura cada entrada na internet e sugere o que corrigir ou completar. Só roda quando você clica.">🌐 Pesquisar a lista e sugerir</button></div><div id="er-sugref"></div>';
    const itens = l.map((x, k) => `<div class="er-item ${x.nivel}" data-b="${k}"><div class="er-topo"><span class="er-ic ${x.nivel}">${x.nivel === 'erro' ? '✖' : '⚠'}</span><span class="er-msg"><b>${esc(x.chave)}</b>${x.bib ? ' (.bib)' : ''}: ${esc(x.msg)}</span>${x.linha ? `<button type="button" class="er-ir">linha ${x.linha}</button>` : ''}</div></div>`).join('');
    return '<div class="er-lista">' + btn + (itens || '<div class="er-vazio">✓ Nada nas referências que possa prejudicar.<br><span class="muted">Confere autor, título, ano, onde achar o trabalho, caracteres que quebram a compilação e repetições. Volume, número e páginas não contam.</span></div>') + '</div>';
  }
  const sugEl = document.createElement('div'); sugEl.className = 'bibref';          // fica fora do redesenho: a pesquisa continua enquanto a janela é atualizada
  sugEl.addEventListener('click', ev => ev.stopPropagation());
  function abasHtml() {
    const nO = (itensOrto() || []).length, nR = rev.dados ? rev.dados.length : null;
    const b = (k, n, c) => `<button type="button" class="er-aba${abaPop === k ? ' sel' : ''}" data-aba="${k}"${k === 'revisar' ? ' title="Referências, citações, .bib e arquivos: o que aponta para algo que não existe"' : ''}>${n}${c ? ` <span class="muted">${c}</span>` : ''}</button>`;
    return `<div class="er-abas">${b('latex', 'LaTeX', '')}${b('orto', 'Ortografia', nO || '')}${b('revisar', 'Cruzamentos', nR || '')}${b('refs', 'Referências', itensRefs().length || '')}</div>`;
  }
  function desenhaLista() {
    const itens = [];
    compil.forEach((d, k) => itens.push({ k: 'c' + k, d, nivel: d.nivel === 'aviso' ? 'aviso' : 'erro', origem: 'compilacao' }));
    doc.lista.forEach((d, k) => { if (!d.gram) itens.push({ k: 'd' + k, d, nivel: d.nivel, origem: 'doc' }); });
    const cab = compil.length ? `<div class="er-sec">${compil.every(d => d.nivel === 'aviso') ? 'Avisos' : 'Erros e avisos'} da última compilação</div>` : '';
    const corpo = itens.length ? itens.map((it, n) => {
      const d = it.d, sec = (n === compil.length && compil.length && itens.length > compil.length) ? '<div class="er-sec">Análise do texto</div>' : '';
      const temPonto = d.linha && (it.origem === 'doc' || d.exato), tm = temPonto ? V.trechoMarcado(doc.texto, d.ini, d.fim) : null;
      const ponto = tm ? `<button type="button" class="er-trecho" title="Ir para este ponto exato no código"><span class="er-pos">linha ${tm.linha}, col. ${tm.col}</span><code>${tm.html}</code></button>` : '';
      const como = tm && d.sug.length ? `<div class="er-como"${DE_FECHAR.has(d.codigo) || d.onde ? '' : ' hidden'}>${comoFica(d.sug[0])}</div>` : '';
      return sec + `<div class="er-item ${it.nivel}" data-k="${it.k}"><div class="er-topo"><span class="er-ic ${it.nivel}">${it.nivel === 'erro' ? '✖' : '⚠'}</span><span class="er-msg">${esc(d.msg)}</span>${d.linha ? `<button type="button" class="er-ir" title="Ir para este ponto no código">linha ${d.linha}</button>` : '<span class="er-sem" title="O LaTeX não diz a linha deste aviso">sem linha</span>'}${it.origem === 'doc' ? '<button type="button" class="er-ign" data-a="ign" title="Ignorar só este aviso (neste arquivo)">ignorar</button><button type="button" class="er-ign" data-a="ign-tipo" title="Ignorar todos os avisos deste tipo (neste arquivo)">todos assim</button>' : ''}</div>` +
        (d.onde ? `<div class="er-dica">${esc(d.onde)}${d.percebido ? ' O LaTeX só percebeu na linha ' + d.percebido + '.' : ''}</div>` : '') + ponto + como +
        (d.dicaTxt ? `<div class="er-dica">${esc(d.dicaTxt)}</div>` : '') + (d.sug.length ? '<div class="er-sugs">' + d.sug.slice(0, 4).map((s, q) => `<button type="button" class="er-fix" data-s="${q}" title="${esc(s.rotulo)}">${esc(s.rotulo)}</button>`).join('') + '</div>' : '') + '</div>';
    }).join('') : '<div class="er-vazio">✓ Nenhum problema encontrado.<br><span class="muted">O verificador procura erros de sintaxe do LaTeX: parênteses, colchetes e chaves sem fechar, fórmulas e ambientes que abrem e não fecham (ou fecham sem ter aberto), símbolos fora do lugar, referências e citações sem destino e nomes de ambiente digitados errado.</span></div>';
    if (abaPop !== 'latex') { pop.innerHTML = `<div class="er-cab"><b>Avisos</b><span class="muted">${contagem().e} erros · ${contagem().a} avisos <span title="A contagem do botão só inclui os problemas de LaTeX">(LaTeX)</span></span><span class="grow"></span>${abaPop === 'revisar' ? '<button type="button" class="btn sm" data-a="reler-r">Verificar de novo</button>' : ''}</div>` + abasHtml() + (abaPop === 'orto' ? corpoOrto() : abaPop === 'refs' ? corpoRefs() : corpoRevisar()); pop._itens = itens; if (abaPop === 'orto') preencheSugs(); const vaga = pop.querySelector('#er-sugref'); if (vaga) vaga.appendChild(sugEl); return; }
        pop.innerHTML = `<div class="er-cab"><b>Avisos</b><span class="muted">${contagem().e} erros · ${contagem().a} avisos</span><span class="grow"></span><button type="button" class="btn sm" data-a="reler">Verificar de novo</button></div>${abasHtml()}<div class="er-lista">${cab}${corpo}${ocultos ? `<div class="er-sec">${ocultos} aviso${ocultos > 1 ? 's' : ''} ignorado${ocultos > 1 ? 's' : ''} <button type="button" class="er-ir" data-a="restaurar">mostrar de novo</button></div>` : ''}</div>`;
    pop._itens = itens;
  }
  botao.onclick = () => {
    if (pop) { fechaPop(); return; }
    rodaDoc(); abaPop = 'latex';
    pop = document.createElement('div'); pop.className = 'erros-pop'; document.body.appendChild(pop); desenhaLista();
    const r = botao.getBoundingClientRect(); pop.style.top = (r.bottom + 6) + 'px';
    const larg = pop.getBoundingClientRect().width;          // alinha à direita do botão, mas nunca sai da janela (janela estreita)
    pop.style.left = Math.max(8, Math.min(r.right + 4 - larg, innerWidth - larg - 8)) + 'px'; pop.style.right = 'auto';
    pop.addEventListener('click', ev => {
      const ab = ev.target.closest('[data-aba]'); if (ab) { abaPop = ab.dataset.aba; if (abaPop === 'revisar' && !rev.dados && !rev.carregando) carregaRevisar(); desenhaLista(); return; }
      if (ev.target.closest('[data-a="reler-r"]')) { carregaRevisar(); return; }
      if (ev.target.closest('[data-a="ir-gram"]')) { abreFerr('gramatica'); return; }
      if (ev.target.closest('[data-a="ir-revisar"]')) { abreFerr('revisar'); return; }
      if (ev.target.closest('[data-a="ir-refs"]')) { T.refsAba = 'org'; abreFerr('bib'); return; }
      if (ev.target.closest('[data-a="sug-refs"]')) { if (T.refsAlvo) window.BibRef.revisarNaInternet(sugEl, T.refsAlvo); return; }
      const rb = ev.target.closest('[data-b]');
      if (rb && abaPop === 'refs') { const x = bibAv.lista[+rb.dataset.b]; if (x && x.linha && T.hooks.irNoTex) T.hooks.irNoTex({ linha: x.linha }); return; }
      const io = ev.target.closest('[data-o]');
      if (io && abaPop === 'orto') {
        const x = ortoMemo.lista[+io.dataset.o], O = T.ortografia; if (!x) return;
        const tr = ev.target.closest('[data-a="troca-o"]'), dc = ev.target.closest('[data-a="dic-o"]');
        if (tr) { corrige({ texto: textoDoc() }, { ini: x.ini, fim: x.fim }, { rotulo: 'Trocar por “' + tr.dataset.s + '”', edits: [{ de: x.ini, ate: x.fim, texto: tr.dataset.s }] }, 'doc'); ortoMemo.texto = null; desenhaLista(); return; }
        if (dc) { O.adiciona(x.palavra); T.aviso('“' + x.palavra + '” adicionada ao dicionário.', 3000); ortoMemo.texto = null; desenhaLista(); return; }
        if (T.hooks.irNoTex) T.hooks.irNoTex({ linha: x.linha, ini: x.ini, fim: x.fim }); return;
      }
      const ir = ev.target.closest('[data-r]');
      if (ir && abaPop === 'revisar') { const x = rev.dados && rev.dados[+ir.dataset.r]; if (x && x.linha) { if (T.ferrVaiPara) T.ferrVaiPara(x.arquivo, x.linha); else if (T.hooks.irNoTex) T.hooks.irNoTex({ linha: x.linha }); } return; }
      if (ev.target.closest('[data-a="reler"]')) { rodaDoc(); return; }
      if (ev.target.closest('[data-a="restaurar"]')) { gravaIgn([]); rodaDoc(); rodaTex(); return; }
      const ig = ev.target.closest('.er-ign');
      if (ig) { const x0 = pop._itens.find(i => i.k === ig.closest('.er-item').dataset.k); if (x0) { const l = lerIgn(); l.push(ig.dataset.a === 'ign-tipo' ? chaveTipo(x0.d) : chaveIgn(x0.d)); gravaIgn(l); rodaDoc(); rodaTex(); } return; }
      const it = ev.target.closest('.er-item'); if (!it) return;
      const x = pop._itens.find(i => i.k === it.dataset.k); if (!x) return;
      const fix = ev.target.closest('.er-fix');
      if (fix) { corrige(doc, x.d, x.d.sug[+fix.dataset.s], 'doc'); return; }
      if (!x.d.linha) { T.aviso('O LaTeX não informou a linha deste erro; veja a dica abaixo da mensagem.', 4000); return; }
      const exato = x.origem === 'doc' || x.d.exato;
      if (T.hooks.irNoTex) T.hooks.irNoTex(exato && doc.texto === textoDoc() ? { linha: x.d.linha, ini: x.d.ini, fim: x.d.fim } : { linha: x.d.linha });
    });
    pop.addEventListener('mouseover', ev => {          // passar o mouse numa correção mostra como a linha fica com ela
      const fx = ev.target.closest('.er-fix'); if (!fx) return;
      const it = fx.closest('.er-item'), x = pop._itens.find(i => i.k === it.dataset.k), cx = it.querySelector('.er-como');
      if (x && cx && x.d.sug[+fx.dataset.s]) { cx.innerHTML = comoFica(x.d.sug[+fx.dataset.s]); cx.hidden = false; }
    });
    document.addEventListener('pointerdown', foraPop, true); document.addEventListener('keydown', teclaPop, true);
  };

  /* ---- ganchos do programa ---- */
  T.hooks.aoMudouDoc = () => agenda();
  T.problemas = {
    /** itens: [{ini, fim, msg, regra, descricao, categoria, sug:[texto…], sobreMarkup}] sobre o texto `texto` (o mesmo de T.textoCompleto()) */
    defineGramatica(texto, itens) {
      const ls = texto.split('\n'), acum = []; let p = 0; ls.forEach(l => { acum.push(p); p += l.length + 1; });
      const linhaDe = pos => { let lo = 0, hi = acum.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (acum[m] <= pos) lo = m; else hi = m - 1; } return lo + 1; };
      gram = { texto, lista: itens.map(i => ({ origem: 'doc', gram: true, nivel: 'aviso', codigo: 'gram:' + (i.regra || 'GERAL'), msg: i.msg, dicaTxt: [i.categoria, i.descricao].filter(Boolean).join(' — '), linha: linhaDe(i.ini), ini: i.ini, fim: i.fim, regra: i.regra,
        sug: (i.sug || []).slice(0, 5).map(s => ({ rotulo: s === '' ? 'Apagar' : 'Trocar por “' + s + '”', edits: [{ de: i.ini, ate: i.fim, texto: s }] })) })) };
      rodaDoc(); rodaTex();
    },
    limpaGramatica() { if (gram.texto || gram.lista.length) { gram = { texto: '', lista: [] }; rodaDoc(); rodaTex(); } },
    itensGram() { return doc.lista.filter(d => d.gram); },
    aplica(d, q) { corrige(doc, d, d.sug[q], 'doc'); },
    ignoraRegra(d) { const l = lerIgn(); l.push(chaveTipo(d)); gravaIgn(l); rodaDoc(); rodaTex(); },
    errosCompilacao: () => compil.filter(d => d.nivel !== 'aviso').map(d => ({ linha: d.linha, msg: d.msg })),          // usado pela aba IA (Corrigir LaTeX)
    textoAtual: () => textoDoc()
  };
  T.lerLog = (erro, log, texto) => lerLog(erro, log, texto); T.avisosDoLog = (l, texto) => avisosDoLog(l, texto);          // usado pelos testes de erros de preâmbulo (testes/)
  T.hooks.errosCompilacao = (erro, log, parcial, avisos) => {
    if (!erro && !log && !(avisos && avisos.length)) { compil = []; atualiza(); return; }
    const t = textoDoc(); if (doc.texto !== t) { doc = { texto: t, lista: filtra(comGram(V.verifica(t), t)) }; }
    compil = lerLog(erro, log, t); compil.forEach(d => { apontaFechamento(d, doc.lista); juntaEstatico(d, doc.lista); }); compil = compil.concat(avisosDoLog(avisos, t)); atualiza();
    if (compil.some(d => d.nivel !== 'aviso')) { T.aviso(parcial ? 'O PDF foi gerado, mas o LaTeX encontrou erros (por exemplo figura que falta): veja o botão “Problemas” (✖) no alto.' : 'A compilação falhou: veja os detalhes no botão “Problemas” (✖) no alto.', 6000); }
  };
  T.hooks.limpaErrosCompilacao = () => { if (compil.length) { compil = []; atualiza(); } };
  T.verificarAgora = () => { rodaDoc(); rodaTex(); };
  new MutationObserver(() => agenda(300)).observe($('#papel'), { childList: true });          // arquivo aberto ou trocado
  setTimeout(() => { rodaDoc(); rodaTex(); }, 600);
})();
