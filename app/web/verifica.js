/* WTeX — verificador de erros do LaTeX com sugestões de correção.
   verifica(texto) -> [{ ini, fim, linha, col, nivel: 'erro'|'aviso', codigo, msg, sug: [{ rotulo, edits: [{ de, ate, texto }] }] }]
   Acha chaves { } e fórmulas ($, $$, \( \), \[ \]) sem fechar ou sobrando, \begin/\end que não casam, \left/\right sem par, _ ^ & # fora de fórmula,
   referências e citações sem destino, nomes de ambiente com erro de digitação. Não altera nada: só aponta e sugere (aplica(texto, edits) faz a troca). */
(function (G) {
  'use strict';
  const AMB_MAT = new Set(['equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'multline', 'multline*', 'eqnarray', 'eqnarray*', 'flalign', 'flalign*', 'alignat', 'alignat*', 'displaymath', 'math', 'IEEEeqnarray', 'dmath', 'dmath*']);
  const AMB_VERB = new Set(['verbatim', 'verbatim*', 'Verbatim', 'lstlisting', 'minted', 'comment', 'alltt', 'filecontents', 'filecontents*']);
  const AMB_TABELA = new Set(['tabular', 'tabular*', 'tabularx', 'array', 'longtable', 'tabu', 'supertabular', 'xtabular', 'matrix', 'pmatrix', 'bmatrix', 'Bmatrix', 'vmatrix', 'Vmatrix', 'smallmatrix', 'cases', 'rcases', 'dcases', 'aligned', 'alignedat', 'gathered', 'split', 'subarray', 'tblr', 'NiceTabular', 'NiceArray', 'xalignat', 'xxalignat', 'eqnarray', 'eqnarray*', 'align', 'align*', 'flalign', 'flalign*', 'alignat', 'alignat*', 'tikzpicture', 'axis', 'tikzcd', 'forest', 'pgfpicture']);
  const AMB_LIVRE = new Set(['tikzpicture', 'axis', 'pgfpicture', 'forest', 'tikzcd', 'lstlisting', 'minted', 'verbatim', 'Verbatim', 'tabbing', 'pspicture', 'picture', 'filecontents', 'circuitikz', 'groupplot', 'semilogxaxis', 'semilogyaxis', 'loglogaxis']);
  const CONHECIDOS = new Set(('document abstract appendix array center flushleft flushright quote quotation verse itemize enumerate description list trivlist tabular tabular* tabularx table table* figure figure* minipage ' +
    'equation equation* align align* aligned alignat alignat* gather gather* gathered multline multline* flalign flalign* split eqnarray eqnarray* math displaymath cases matrix pmatrix bmatrix Bmatrix vmatrix Vmatrix smallmatrix ' +
    'theorem lemma proposition corollary definition example remark proof thebibliography titlepage verbatim verbatim* lstlisting tikzpicture axis frame block columns column picture sidewaystable sidewaysfigure ' +
    'subequations subfigure wrapfigure wraptable longtable algorithm algorithmic enumerate* itemize* tcolorbox adjustbox landscape sloppypar spacing singlespace doublespacing onehalfspace footnotesize small large Large ' +
    'otherlanguage multicols thm lem prop cor defn rem exa conj claim note notation assumption hypothesis problem exercise question solution').split(' '));
  const INLINE_CMDS = new Set('textbf textit emph underline texttt textsc textrm textsf textsl textup textmd textcolor textsuperscript textsubscript section subsection subsubsection chapter paragraph subparagraph label ref eqref cite href url mathbf mathrm mathcal mathbb mathit mathsf mathtt text mbox frac sqrt boldsymbol'.split(' '));
  const ARG_LIVRE = new Set('label ref eqref autoref cref Cref pageref nameref vref cite citep citet citealp citeauthor citeyear parencite textcite nocite url href input include includegraphics bibliography bibliographystyle addbibresource bibitem usepackage documentclass RequirePackage newcommand renewcommand providecommand DeclareMathOperator newtheorem newenvironment renewenvironment setcounter addtocounter setlength addtolength definecolor lstset hypersetup geometry graphicspath pgfplotsset tikzset usetikzlibrary newif newcounter theoremstyle numberwithin def gdef edef xdef let NewDocumentCommand DeclareRobustCommand DeclareDocumentCommand declaretheorem newtcolorbox lstdefinestyle colorlet graphicspath bibliographystyle pagestyle thispagestyle renewenvironment includepdf subfile externaldocument hyphenation selectlanguage babelprovide setmainfont setsansfont setmonofont fontspec'.split(' '));
  const DEF_CMDS = new Set('newcommand renewcommand providecommand newenvironment renewenvironment def gdef edef xdef NewDocumentCommand DeclareRobustCommand DeclareDocumentCommand NewDocumentEnvironment newtcolorbox DeclareMathOperator'.split(' '));
  const TEXTO_EM_MAT = new Set(['text', 'mbox', 'textrm', 'textit', 'textbf', 'textsf', 'texttt', 'hbox', 'fbox', 'intertext', 'shortintertext', 'tag', 'label', 'ref', 'eqref']);
  const RE_CMD = /\\([A-Za-z@]+\*?|[^])/y, RE_TEXTO = /[^%\\${}&~^_#\n]+/y;
  const EH_ESPACO = /\s/;

  function separa(l) { for (let i = 0; i < l.length; i++) { const c = l[i]; if (c === '\\') { i++; continue; } if (c === '%') return i; } return -1; }
  function dist(a, b, max) {          // distância de edição (com corte)
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const cur = [i]; let menor = i;
      for (let j = 1; j <= b.length; j++) { const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); cur[j] = v; if (v < menor) menor = v; }
      if (menor > max) return max + 1; prev = cur;
    }
    return prev[b.length];
  }
  const parecidos = (nome, lista, max) => lista.map(x => [x, dist(nome.toLowerCase(), x.toLowerCase(), max)]).filter(([x, d]) => d <= max && x !== nome).sort((p, q) => p[1] - q[1]).slice(0, 3).map(p => p[0]);

  function verifica(t, opc) {
    opc = opc || {};
    const n = t.length, diags = [];
    const ini = [0]; for (let k = t.indexOf('\n'); k >= 0; k = t.indexOf('\n', k + 1)) ini.push(k + 1);
    const linhaDe = p => { let lo = 0, hi = ini.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (ini[m] <= p) lo = m; else hi = m - 1; } return lo + 1; };
    const fimLinhaBruto = p => { const e = t.indexOf('\n', p); return e < 0 ? n : e; };
    const vazia = k => { const a = ini[k - 1]; if (a === undefined) return true; let e = fimLinhaBruto(a); return /^\s*$/.test(t.slice(a, e)); };
    /** posição logo depois do último caractere de código (sem comentário e sem espaços) da linha de p, nunca antes de p */
    const fimDaLinha = p => {
      const a = ini[linhaDe(p) - 1], e = fimLinhaBruto(p), ln = t.slice(a, e), c = separa(ln); let f = a + (c < 0 ? ln.length : c);
      while (f > a && EH_ESPACO.test(t[f - 1])) f--; return Math.max(f, p);
    };
    const ABRE_BLOCO = /^\s*\\(end|item|begin|section|subsection|subsubsection|chapter|paragraph|\[|\])/;
    const fimDoParagrafo = p => {
      let k = linhaDe(p), ult = k;
      while (k < ini.length) { k++; if (k > ini.length || vazia(k) || ABRE_BLOCO.test(t.slice(ini[k - 1], fimLinhaBruto(ini[k - 1])))) break; ult = k; }
      return fimDaLinha(Math.max(p, ini[ult - 1]));
    };
    const depoisDaPalavra = p => {          // índice logo depois da primeira palavra que vem depois de p (sem pontuação final)
      let k = p; while (k < n && (t[k] === ' ' || t[k] === '\t')) k++;
      const a = k; while (k < n && !/[\s{}$\\%]/.test(t[k])) k++;
      while (k > a && /[.,;:!?)]/.test(t[k - 1])) k--;
      return k > a ? k : -1;
    };
    const antesDe = p => { let k = p; while (k > 0 && EH_ESPACO.test(t[k - 1])) k--; return k; };          // recua sobre espaços e quebras de linha
    const ins = (de, texto) => ({ de, ate: de, texto });
    const dg = (ini0, fim0, nivel, codigo, msg, sug) => diags.push({ ini: ini0, fim: Math.max(fim0, ini0 + 1), linha: linhaDe(ini0), col: ini0 - ini[linhaDe(ini0) - 1] + 1, nivel, codigo, msg, sug: sug || [] });
    const trecho = (a, m) => { const s = t.slice(a, Math.min(n, a + m)).replace(/\s+/g, ' '); return s.length >= m ? s + '…' : s; };

    /** sugestões de onde colocar o fechamento (} $ \) \] $$) de algo aberto em p */
    function sugFechar(p, fecha, abreLen, antesDoFim) {
      const out = [], vistos = new Set(), add = (pos, rotulo) => { if (pos < 0 || vistos.has(pos)) return; vistos.add(pos); out.push({ rotulo, edits: [ins(pos, fecha)] }); };
      const l0 = linhaDe(p), pAbre = p + abreLen, pal = depoisDaPalavra(pAbre);
      const fl = fimDaLinha(pAbre), fp = fimDoParagrafo(pAbre);
      if (antesDoFim !== undefined) add(antesDe(antesDoFim.pos), `Fechar com ${fecha} antes de ${antesDoFim.rotulo}`);
      if (pal >= 0 && pal < fl) add(pal, `Fechar com ${fecha} depois de “${t.slice(Math.max(pAbre, t.lastIndexOf(' ', pal - 1) + 1), pal).trim() || t.slice(pAbre, pal).trim()}”`);
      add(fl, `Fechar com ${fecha} no fim da linha ${linhaDe(fl)}`);
      if (linhaDe(fp) !== linhaDe(fl)) add(fp, `Fechar com ${fecha} no fim do parágrafo (linha ${linhaDe(fp)})`);
      if (linhaDe(p) !== l0) { /* nada */ }
      return out;
    }

    /* ---- varredura ---- */
    const corpoM = /\\begin\s*\{document\}/.exec(t), corpoIni = corpoM ? corpoM.index + corpoM[0].length : 0;
    const docEnvs = new Set();
    { const re = /\\(?:newtheorem\*?|newenvironment|renewenvironment|newtcolorbox|declaretheorem(?:\[[^\]]*\])?|DeclareNewEnv|NewDocumentEnvironment|newmdenv|surroundwithmdframed|newlist|newfloat|newcounter)\s*\{([A-Za-z*@]+)\}/g; let m; while ((m = re.exec(t))) docEnvs.add(m[1]); }
    const userCmds = new Set(), defRanges = [];
    { const re = /\\(?:(?:re)?newcommand|providecommand|DeclareRobustCommand|NewDocumentCommand|DeclareDocumentCommand)\*?\s*\{?\s*\\([A-Za-z@]+)|\\[gex]?def\s*\\([A-Za-z@]+)/g; let m; while ((m = re.exec(t))) userCmds.add(m[1] || m[2]); }
    const multiArquivo = /\\(input|include|subfile|externaldocument|import)\b/.test(t);
    lastCmd.nome = ''; lastCmd.fim = -1;
    const envs = [], chaves = []; let mat = null, matIni = -1, matCont = 0, defPend = false, ultFechou = null, lefts = [], i = 0;
    const emDef = () => chaves.some(b => b.def), livre = () => chaves.some(b => b.livre), semEspecial = () => livre() || envs.some(e => AMB_LIVRE.has(e.nome));

    /** confere uma fórmula fechada (conteúdo de a até b): parênteses ( ) sem par e duplo ^ ou _ na mesma base */
    function analisaFormula(a, b) {
      if (a < 0 || b - a > 4000 || b <= a) return;
      const pil = [], sobra = [], temGrande = /\\(?:left|right|[bB]ig{1,2}[lr]?|lparen|rparen)\b/.test(t.slice(a, b));
      const pulaEsp = k => { while (k < b && EH_ESPACO.test(t[k])) k++; return k; };
      const operando = j => {          // fim do operando de ^ ou _ que começa em j; varre o que há dentro de um grupo
        j = pulaEsp(j); if (j >= b) return j;
        if (t[j] === '{') { let d = 0, k = j; for (; k < b; k++) { if (t[k] === '\\') { k++; continue; } if (t[k] === '{') d++; else if (t[k] === '}') { d--; if (!d) break; } } if (d) return b; varre(j + 1, k); return k + 1; }
        if (t[j] === '\\') { RE_CMD.lastIndex = j; const mm = RE_CMD.exec(t); return mm ? j + mm[0].length : j + 1; }
        return j + 1;
      };
      function varre(x, y) {
        let i2 = x;
        while (i2 < y) {
          const c = t[i2];
          if (c === '%') { i2 = Math.min(y, fimLinhaBruto(i2)); continue; }
          if (c === '\\') { RE_CMD.lastIndex = i2; const mm = RE_CMD.exec(t); i2 += mm ? mm[0].length : 1; continue; }
          if (c === '(') pil.push(i2);
          else if (c === ')') { if (pil.length) pil.pop(); else sobra.push(i2); }
          else if (c === '^' || c === '_') {
            const vistos = new Set([c]); let e = operando(i2 + 1), k = pulaEsp(e);
            while (k < y && (t[k] === '^' || t[k] === '_')) {
              const c2 = t[k];
              if (vistos.has(c2)) {
                dg(k, k + 1, 'erro', 'script-duplo', c2 === '^' ? 'Dois expoentes ^ seguidos na mesma base (Double superscript): agrupe com { }.' : 'Dois índices _ seguidos na mesma base (Double subscript): agrupe com { }.',
                  [{ rotulo: 'Remover este ' + c2 + ' e o que vem junto', edits: [{ de: k, ate: operando(k + 1), texto: '' }] }]);
                break;
              }
              vistos.add(c2); e = operando(k + 1); k = pulaEsp(e);
            }
            i2 = Math.max(e, i2 + 1); continue;
          }
          i2++;
        }
      }
      varre(a, b);
      if (temGrande) return;
      const fatia = t.slice(a, b);
      if (/\[[^\[\]()]*\)|\([^\[\]()]*\]/.test(fatia)) return;          // intervalos semiabertos [a,b)
      /* intervalos semiabertos com \lbrack/\rbrack ou com parênteses dentro ([f(a),f(b))): um ) sem ( que fecha um [ aberto antes, ou um ( sem ) cujo ] vem depois, é só o intervalo */
      const saldoColchete = (x, y) => {
        let d = 0;
        for (let k = x; k < y; k++) {
          if (t[k] === '\\') { if (t.startsWith('\\lbrack', k) && !/[A-Za-z]/.test(t[k + 7] || '')) { d++; k += 6; } else if (t.startsWith('\\rbrack', k) && !/[A-Za-z]/.test(t[k + 7] || '')) { d--; k += 6; } else k++; continue; }
          if (t[k] === '[') d++; else if (t[k] === ']') d--;
        }
        return d;
      };
      for (let k = sobra.length - 1; k >= 0; k--) if (saldoColchete(a, sobra[k]) > 0) sobra.splice(k, 1);
      for (let k = pil.length - 1; k >= 0; k--) if (saldoColchete(pil[k] + 1, b) < 0) pil.splice(k, 1);
      if (pil.length) dg(pil[0], pil[0] + 1, 'aviso', 'parentese-aberto', 'Parêntese ( aberto na fórmula sem o ) correspondente.', [{ rotulo: 'Inserir ) no fim da fórmula', edits: [ins(antesDe(b), ')')] }, { rotulo: 'Remover este (', edits: [{ de: pil[0], ate: pil[0] + 1, texto: '' }] }]);
      else if (sobra.length && !/(^|\n)\s*[A-Za-z0-9]\)/.test(fatia)) dg(sobra[0], sobra[0] + 1, 'aviso', 'parentese-sobrando', 'Parêntese ) na fórmula sem o ( correspondente.', [{ rotulo: 'Remover este )', edits: [{ de: sobra[0], ate: sobra[0] + 1, texto: '' }] }, { rotulo: 'Inserir ( no começo da fórmula', edits: [ins(a, '(')] }]);
    }
    /** \\ (quebra de linha): fora de lugar, com [ ] lido como espaço vertical, no começo ou no fim de parágrafo */
    function quebra(i0, fim0) {
      if (semEspecial()) return;
      let f = fim0; if (t[f] === '*') f++;
      let k = f; while (k < n && EH_ESPACO.test(t[k])) k++;
      const remove = { rotulo: 'Remover esta quebra \\\\', edits: [{ de: i0, ate: f, texto: '' }] };
      if (t[k] === '[') {
        const e = t.indexOf(']', k), cont = e > 0 && e - k < 40 ? t.slice(k + 1, e) : null;
        if (cont !== null && !/\\[A-Za-z]/.test(cont) && !/^\s*[-+]?\s*(\d*\.?\d+|\d+\.)?\s*(pt|mm|cm|in|em|ex|bp|pc|sp|dd|cc|mu)?\s*(plus[^\]]*|minus[^\]]*)?$/.test(cont))
          dg(i0, k + 1, 'erro', 'quebra-colchete', `\\\\ seguido de [${cont}]: o LaTeX lê isso como espaço vertical (Illegal unit of measure).`, [{ rotulo: 'Proteger o colchete: \\\\{}[…]', edits: [ins(k, '{}')] }]);
      }
      const tabela = envs.some(e => AMB_TABELA.has(e.nome));
      if (mat) {
        const dentro = chaves.some(b => b.pos > matIni);
        if (dentro) return;
        let uma = false, nomeAmb = '';
        if (mat === 'amb') { const e = [...envs].reverse().find(x => AMB_MAT.has(x.nome)); if (e && /^(equation\*?|displaymath|math|dmath\*?)$/.test(e.nome) && !envs.some(x => AMB_TABELA.has(x.nome) && x.pos > e.pos)) { uma = true; nomeAmb = e.nome; } }
        else if (mat === '$$' || mat === '[') { uma = !envs.some(x => AMB_TABELA.has(x.nome) && x.pos > matIni); nomeAmb = mat === '$$' ? '$$…$$' : '\\[…\\]'; }
        if (uma) dg(i0, f, 'erro', 'quebra-em-formula', `\\\\ dentro de ${nomeAmb} causa erro: essa fórmula tem uma linha só. Use align, aligned ou split para várias linhas.`, [remove]);
        return;
      }
      if (i0 < corpoIni && corpoM && !chaves.length) { dg(i0, f, 'erro', 'quebra-no-preambulo', '\\\\ fora de lugar, antes de \\begin{document}.', [remove]); return; }
      if (tabela) return;
      const p = antesDe(i0);
      if (i0 >= corpoIni && (p === 0 || /\n[ \t]*\n/.test(t.slice(p, i0)))) { dg(i0, f, 'erro', 'quebra-sem-linha', '\\\\ no começo de um parágrafo: não há linha para quebrar (There\'s no line here to end).', [remove]); return; }
      if (/^[ \t]*(%[^\n]*)?\r?\n[ \t]*\r?\n/.test(t.slice(f)) || /^\s*$/.test(t.slice(f))) dg(i0, f, 'aviso', 'quebra-no-fim', '\\\\ no fim do parágrafo não faz nada (e gera aviso de linha vazia).', [remove]);
    }
    function fechaMat(pos, marca) {          // fim de fórmula: confere \left / \right
      if (mat) analisaFormula(matCont, pos);
      lefts.forEach(l => dg(l.pos, l.pos + 5, 'aviso', 'left-sem-right', '\\left sem \\right correspondente.', [{ rotulo: 'Inserir \\right. antes do fim da fórmula', edits: [ins(pos, '\\right.')] }, { rotulo: 'Remover este \\left', edits: [{ de: l.pos, ate: l.pos + 5, texto: '' }] }]));
      lefts = []; mat = null; void marca;
    }
    function relataMatAberta(fechamento, posFim, extra) {
      if (!mat) return;
      const abre = mat === '$' ? 1 : mat === '$$' ? 2 : mat === '(' ? 2 : mat === '[' ? 2 : 0;
      if (mat === 'amb') { fechaMat(posFim); return; }
      const fecha = mat === '$' ? '$' : mat === '$$' ? '$$' : mat === '(' ? '\\)' : '\\]';
      dg(matIni, matIni + abre, 'erro', 'matematica-aberta', `Fórmula aberta com ${t.slice(matIni, matIni + abre)} não foi fechada${extra || ''}.`, sugFechar(matIni, fecha, abre));
      mat = null; lefts = [];
    }
    function relataChaveAberta(b, antesDoFim, motivo) {
      dg(b.pos, b.pos + 1, 'erro', 'chave-aberta', `Chave { aberta aqui não foi fechada${motivo || ''}${b.cmd ? ` (\\${b.cmd}{${trecho(b.pos + 1, 24)})` : ''}.`, sugFechar(b.pos, '}', 1, antesDoFim));
    }
    function paragrafoFim(pos) {
      if (mat === '$' || mat === '(') relataMatAberta(null, pos, ' antes do fim do parágrafo');
      else if (mat === '$$' || mat === '[') relataMatAberta(null, pos, ' antes do fim do parágrafo');
      else if (mat === 'amb') dg(pos, pos + 1, 'erro', 'linha-em-branco-em-formula', 'Linha em branco dentro de um ambiente de fórmula (o LaTeX não aceita).', [{ rotulo: 'Remover as linhas em branco', edits: [{ de: antesDe(pos), ate: pos + 1, texto: '' }] }]);
      for (let k = chaves.length - 1; k >= 0; k--) {
        const b = chaves[k];
        if (b.cmd && INLINE_CMDS.has(b.cmd) && !b.def && b.envLen === envs.length) { relataChaveAberta(b, undefined, ' antes do fim do parágrafo'); chaves.splice(k, 1); }
      }
    }

    while (i < n) {
      const c = t[i];
      if (c === '%') {
        if (i >= corpoIni && /\d/.test(t[i - 1] || '') && /^ [A-Za-zÀ-ÿ]/.test(t.slice(i + 1, i + 3)) && !emDef() && !semEspecial())
          dg(i, i + 1, 'aviso', 'percentual-comentario', '% começa um comentário e apaga o resto da linha. Para escrever o símbolo, use \\%.', [{ rotulo: 'Trocar por \\%', edits: [{ de: i, ate: i + 1, texto: '\\%' }] }]);
        const e = fimLinhaBruto(i); i = e; continue;
      }
      if (c === '\n') {
        // linha em branco (só espaços) logo depois = fim de parágrafo
        let k = i + 1; while (k < n && (t[k] === ' ' || t[k] === '\t' || t[k] === '\r')) k++;
        if ((k >= n || t[k] === '\n') && i + 1 <= n && !emDef()) { if (i >= corpoIni) paragrafoFim(i); }
        i++; continue;
      }
      if (c === '\\') {
        RE_CMD.lastIndex = i; const m = RE_CMD.exec(t); if (!m) { i++; continue; }
        const nome = m[1], fim = i + m[0].length, letra = /^[A-Za-z@]/.test(nome), base = nome.replace(/\*$/, '');
        if (!letra) {
          if (!emDef()) {
            if (nome === '[') { if (mat) dg(i, fim, 'erro', 'matematica-dentro', '\\[ dentro de uma fórmula.', []); else { mat = '['; matIni = i; matCont = fim; } }
            else if (nome === ']') { if (mat === '[') fechaMat(i); else if (!mat || mat !== 'amb') dg(i, fim, 'erro', 'fecha-sem-abrir', '\\] sem \\[ correspondente.', [{ rotulo: 'Remover este \\]', edits: [{ de: i, ate: fim, texto: '' }] }]); }
            else if (nome === '(') { if (!mat) { mat = '('; matIni = i; matCont = fim; } }
            else if (nome === '\\') quebra(i, fim);
            else if (nome === '\n' && !semEspecial()) dg(i, i + 1, 'aviso', 'barra-no-fim', 'Barra \\ no fim da linha: o LaTeX lê como um espaço. Foi sobra de digitação?', [{ rotulo: 'Remover a barra', edits: [{ de: i, ate: i + 1, texto: '' }] }]);
            else if (nome === ')') { if (mat === '(') fechaMat(i); else if (!mat) dg(i, fim, 'erro', 'fecha-sem-abrir', '\\) sem \\( correspondente.', [{ rotulo: 'Remover este \\)', edits: [{ de: i, ate: fim, texto: '' }] }]); }
          }
          i = fim; continue;
        }
        if (base === 'verb' || base === 'lstinline' || base === 'mintinline') {
          let k = fim; if (base === 'mintinline') { const f = t.indexOf('}', k); k = f < 0 ? k : f + 1; }
          const d = t[k]; if (d && d !== '\n' && d !== ' ' && d !== '{') { const f = t.indexOf(d, k + 1), nl = t.indexOf('\n', k); if (f > 0 && (nl < 0 || f < nl)) { i = f + 1; continue; } }
          if (d === '{') { const f = t.indexOf('}', k); if (f > 0) { i = f + 1; continue; } }
          i = fim; continue;
        }
        if (base === 'iffalse') { const f = t.indexOf('\\fi', fim); i = f < 0 ? n : f + 3; continue; }
        if (DEF_CMDS.has(base) && !['gdef'].includes(base)) defPend = true;
        else if (base === 'gdef') defPend = true;
        if (!emDef()) {
          if (base === 'begin' || base === 'end') {
            let k = fim; while (k < n && (t[k] === ' ')) k++;
            if (t[k] === '{') {
              const f = t.indexOf('}', k), nm = f < 0 ? '' : t.slice(k + 1, f);
              if (f > 0 && !/[\n{\\]/.test(nm) && nm) {
                if (base === 'begin') {
                  if (AMB_VERB.has(nm)) { const fv = t.indexOf('\\end{' + nm + '}', f); if (fv < 0) { dg(i, f + 1, 'erro', 'falta-end', `\\begin{${nm}} sem \\end{${nm}}.`, [{ rotulo: `Inserir \\end{${nm}} no fim do arquivo`, edits: [ins(n, (t.endsWith('\n') ? '' : '\n') + `\\end{${nm}}\n`)] }]); i = n; continue; } i = fv + nm.length + 6; continue; }
                  const ent = { nome: nm, pos: i, fimTag: f + 1, chavesEm: chaves.length, matAntes: mat, diagTipo: null };
                  if (!CONHECIDOS.has(nm) && !docEnvs.has(nm) && nm.length > 3) {
                    const alvo = parecidos(nm, [...CONHECIDOS, ...docEnvs].filter(x => x.length > 3), nm.length > 6 ? 2 : 1);
                    if (alvo.length) { const sug = alvo.map(a => ({ rotulo: `Trocar por “${a}”`, nome: a, edits: [{ de: k + 1, ate: f, texto: a }] })); dg(k + 1, f, 'aviso', 'ambiente-desconhecido', `Ambiente “${nm}” desconhecido. Erro de digitação?`, sug); ent.diagTipo = diags[diags.length - 1]; }
                  }
                  envs.push(ent);
                  if (nm === 'document') { /* corpo */ }
                  else if (AMB_MAT.has(nm)) { if (mat && mat !== 'amb') relataMatAberta(null, i, ` antes de \\begin{${nm}}`); mat = 'amb'; matIni = i; matCont = f + 1; lefts = []; }
                  lastCmd.fim = -1; i = f + 1; continue;
                }
                // \end
                if (AMB_MAT.has(nm) && mat && mat !== 'amb') relataMatAberta(null, i, ` antes de \\end{${nm}}`);
                let kk = envs.length - 1; while (kk >= 0 && envs[kk].nome !== nm) kk--;
                const tag = { de: i, ate: f + 1, texto: '' };
                if (kk < 0) {
                  const topo = envs[envs.length - 1];
                  const sug = []; if (topo) sug.push({ rotulo: `Trocar por \\end{${topo.nome}}`, edits: [{ de: k + 1, ate: f, texto: topo.nome }] });
                  sug.push({ rotulo: 'Remover este \\end', edits: [tag] });
                  dg(i, f + 1, 'erro', 'end-sem-begin', `\\end{${nm}} sem \\begin{${nm}} correspondente.`, sug);
                } else {
                  for (let q = envs.length - 1; q > kk; q--) {          // ambientes abertos dentro e não fechados
                    const e = envs[q];
                    while (chaves.length > e.chavesEm) relataChaveAberta(chaves.pop(), { pos: i, rotulo: `\\end{${nm}}` });
                    if (AMB_MAT.has(e.nome)) { fechaMat(i); }
                    dg(e.pos, e.fimTag, 'erro', 'falta-end', `\\begin{${e.nome}} (linha ${linhaDe(e.pos)}) não foi fechado antes de \\end{${nm}}.`, [{ rotulo: `Inserir \\end{${e.nome}} antes de \\end{${nm}}`, edits: [ins(antesDe(i), '\n\\end{' + e.nome + '}')] }, { rotulo: `Trocar este \\end{${nm}} por \\end{${e.nome}}`, edits: [{ de: k + 1, ate: f, texto: e.nome }] }]);
                  }
                  const e = envs[kk];
                  while (chaves.length > e.chavesEm) relataChaveAberta(chaves.pop(), { pos: i, rotulo: `\\end{${nm}}` });
                  if (e.diagTipo) e.diagTipo.sug.forEach(s => s.edits.push({ de: k + 1, ate: f, texto: s.nome }));          // trocar o nome do \end junto com o do \begin
                  if (AMB_MAT.has(nm)) { if (mat === 'amb') fechaMat(i); }
                  envs.length = kk;
                }
                lastCmd.fim = -1; i = f + 1; continue;
              }
            }
            i = fim; continue;
          }
          if (mat && (base === 'left')) { lefts.push({ pos: i }); i = fim; continue; }
          if (mat && base === 'right') { if (lefts.length) lefts.pop(); else dg(i, fim, 'aviso', 'right-sem-left', '\\right sem \\left correspondente.', [{ rotulo: 'Inserir \\left. no começo da fórmula', edits: [ins(matIni + (mat === 'amb' ? 0 : mat === '$' ? 1 : 2), '\\left.')] }, { rotulo: 'Remover este \\right', edits: [{ de: i, ate: fim, texto: '' }] }]); i = fim; continue; }
        }
        if (ARG_LIVRE.has(base) || base === 'hyperref') { const k = fim; if (t[k] === '[') { const f = t.indexOf(']', k); if (f > 0 && !t.slice(k, f).includes('\n')) { i = f + 1; lastCmd.nome = base; lastCmd.fim = fim; continue; } } }          // [opção] de \hyperref, \includegraphics…: sem checagem de _ ^
        // texto dentro de fórmula: \text{...} volta ao modo texto
        if (mat && TEXTO_EM_MAT.has(base)) { let k = fim; while (t[k] === ' ') k++; if (t[k] === '{') { chaves.push({ pos: k, cmd: base, envLen: envs.length, livre: ARG_LIVRE.has(base), def: false, matAntes: mat, texto: true }); mat = null; i = k + 1; continue; } }
        i = fim;
        // próximo { herda este comando (argumentos coladinhos): guarda
        ultFechou = ultFechou && ultFechou.fim === fim ? ultFechou : null;
        lastCmd.nome = base; lastCmd.fim = fim;
        continue;
      }
      if (c === '{' || c === '}') {
        if (c === '{') {
          // comando dono desta chave: o comando logo antes, ou o dono do grupo { } anterior colado nela (argumentos seguidos), pulando [opções]
          let k = i; while (k > 0 && (t[k - 1] === ' ' || t[k - 1] === '\t')) k--;
          while (k > 0 && t[k - 1] === ']') { const a = t.lastIndexOf('[', k - 1); if (a < 0 || t.slice(a, k).includes('\n')) break; k = a; while (k > 0 && (t[k - 1] === ' ' || t[k - 1] === '\t')) k--; }
          let cmd = null, def = false, liv = false;
          if (lastCmd.fim === k) cmd = lastCmd.nome;
          else if (ultFechou && ultFechou.fim === k) { cmd = ultFechou.cmd; def = ultFechou.def; liv = ultFechou.livre; }
          if (cmd && (ARG_LIVRE.has(cmd) || userCmds.has(cmd))) liv = true;
          if (cmd && DEF_CMDS.has(cmd)) def = true;
          if (defPend) { def = true; liv = true; defPend = false; }
          if (mat && cmd && TEXTO_EM_MAT.has(cmd)) { chaves.push({ pos: i, cmd, envLen: envs.length, livre: liv, def, matAntes: mat, texto: true }); mat = null; i++; continue; }
          chaves.push({ pos: i, cmd, envLen: envs.length, livre: liv, def });
        } else {
          if (!chaves.length) {
            dg(i, i + 1, 'erro', 'chave-sobrando', 'Chave } sem { correspondente.', [{ rotulo: 'Remover esta }', edits: [{ de: i, ate: i + 1, texto: '' }] }, { rotulo: 'Abrir { no começo da linha', edits: [ins(ini[linhaDe(i) - 1], '{')] }]);
          } else {
            const b = chaves.pop(); ultFechou = { fim: i + 1, cmd: b.cmd, def: b.def, livre: b.livre };
            if (b.def) defRanges.push([b.pos, i]);          // corpo de uma definição: \ref{#1} e \label{#1} daí não valem como uso
            if (b.texto) mat = b.matAntes;
          }
        }
        i++; continue;
      }
      if (emDef()) { i++; continue; }
      if (c === '$') {
        if (livre()) { i++; continue; }          // $ dentro de \url{…}, \label{…}… não abre fórmula
        if (t[i + 1] === '$') { if (mat === '$$') fechaMat(i); else if (!mat) { mat = '$$'; matIni = i; matCont = i + 2; } i += 2; continue; }
        if (mat === '$') fechaMat(i); else if (!mat) { mat = '$'; matIni = i; matCont = i + 1; }
        i++; continue;
      }
      if ((c === '_' || c === '^' || c === '&' || c === '#') && !mat && i >= corpoIni && !semEspecial()) {
        const tabela = envs.some(e => AMB_TABELA.has(e.nome));
        if (c === '&') {
          if (!tabela) dg(i, i + 1, 'aviso', 'e-comercial', '& fora de tabela ou ambiente alinhado: use \\& para o símbolo.', [{ rotulo: 'Trocar por \\&', edits: [{ de: i, ate: i + 1, texto: '\\&' }] }]);
        } else if (c === '#') {
          dg(i, i + 1, 'erro', 'cerquilha', '# só vale dentro de definições de comandos: use \\# para o símbolo.', [{ rotulo: 'Trocar por \\#', edits: [{ de: i, ate: i + 1, texto: '\\#' }] }]);
        } else {
          // _ ou ^ no texto: o LaTeX reclama "Missing $ inserted"; sugere pôr a fórmula entre $…$ (ou escapar o _)
          let a = i; while (a > 0 && /[A-Za-z0-9]/.test(t[a - 1])) a--;
          if (c === '_' && i - a >= 4 && /\d/.test(t.slice(a, i)) && /[A-Za-z]/.test(t.slice(a, i))) { i++; continue; }          // Chem2011_1 tem cara de chave/identificador, não de índice
          let b = i;
          for (let guarda = 0; guarda < 6 && (t[b] === '_' || t[b] === '^'); guarda++) {
            b++;
            if (t[b] === '{') { let d = 0, k = b; for (; k < n; k++) { if (t[k] === '\\') { k++; continue; } if (t[k] === '{') d++; else if (t[k] === '}') { d--; if (!d) break; } if (t[k] === '\n' && t[k + 1] === '\n') break; } b = d ? b + 1 : k + 1; }
            else if (t[b] === '\\') { RE_CMD.lastIndex = b; const mm = RE_CMD.exec(t); b = mm ? b + mm[0].length : b + 1; }
            else if (/[A-Za-z0-9+\-]/.test(t[b] || '')) b++;
          }
          const sug = [{ rotulo: `Pôr entre $…$: $${t.slice(a, b)}$`, edits: [{ de: a, ate: b, texto: '$' + t.slice(a, b) + '$' }] }];
          if (c === '_') sug.push({ rotulo: 'Trocar por \\_ (sublinhado de texto)', edits: [{ de: i, ate: i + 1, texto: '\\_' }] });
          dg(i, i + 1, 'erro', 'falta-cifrao', `${c} fora de fórmula: faltou $…$ ao redor de “${t.slice(a, b)}”.`, sug);
          i = Math.max(b, i + 1); continue;
        }
        i++; continue;
      }
      RE_TEXTO.lastIndex = i; const r = RE_TEXTO.exec(t);
      i += r ? r[0].length : 1;
    }

    /* ---- fim do arquivo ---- */
    relataMatAberta(null, n, ' até o fim do arquivo');
    chaves.forEach(b => { if (!b.def || true) relataChaveAberta(b, undefined, ' até o fim do arquivo'); });
    envs.forEach(e => {
      const ehDoc = e.nome === 'document';
      dg(e.pos, e.fimTag, 'erro', 'falta-end', `\\begin{${e.nome}} (linha ${linhaDe(e.pos)}) nunca foi fechado.`, [{ rotulo: ehDoc ? 'Inserir \\end{document} no fim do arquivo' : `Inserir \\end{${e.nome}} no fim do arquivo`, edits: [ins(n, (t.endsWith('\n') ? '' : '\n') + `\\end{${e.nome}}\n`)] }]);
    });

    /* ---- rótulos, referências e citações (fora dos comentários) ---- */
    let sem = ''; { let p0 = 0; for (let k = 0; k < ini.length; k++) { const a = ini[k], e = k + 1 < ini.length ? ini[k + 1] - 1 : n, ln = t.slice(a, e), c0 = separa(ln); sem += (c0 < 0 ? ln : ln.slice(0, c0) + ' '.repeat(ln.length - c0)) + (k + 1 < ini.length ? '\n' : ''); p0 = e; } void p0; }
    const emDefinicao = pos => defRanges.some(([a, b]) => pos > a && pos < b), chaveReal = k => !!k && !/[#\\{]/.test(k);
    const rotulos = new Map(); let m;
    const reL = /\\label\s*\{([^}\n]*)\}/g;
    while ((m = reL.exec(sem))) {
      const chave = m[1].trim(), pos = m.index + m[0].indexOf(m[1]);
      if (!chaveReal(chave) || emDefinicao(pos)) continue;
      if (rotulos.has(chave)) {
        let k = 2; while (rotulos.has(chave + '-' + k)) k++;
        dg(pos, pos + m[1].length, 'aviso', 'rotulo-repetido', `Rótulo “${chave}” repetido (já definido na linha ${linhaDe(rotulos.get(chave))}).`, [{ rotulo: `Renomear para “${chave}-${k}”`, edits: [{ de: pos, ate: pos + m[1].length, texto: chave + '-' + k }] }]);
      } else rotulos.set(chave, pos);
    }
    if (!multiArquivo && !opc.semReferencias) {
      const reR = /\\(ref|eqref|autoref|cref|Cref|pageref|nameref|vref)\s*(?:\[[^\]\n]*\])?\s*\{([^}\n]*)\}/g;
      while ((m = reR.exec(sem))) {
        const abre = m.index + m[0].lastIndexOf('{') + 1; let off = 0;
        m[2].split(',').forEach(parte => {
          const chave = parte.trim(), pos = abre + off + (parte.length - parte.trimStart().length); off += parte.length + 1;
          if (!chaveReal(chave) || rotulos.has(chave) || emDefinicao(pos)) return;
          const alvo = parecidos(chave, [...rotulos.keys()], Math.max(2, Math.floor(chave.length / 4)));
          const subs = [...rotulos.keys()].filter(x => x !== chave && (x.includes(chave) || chave.includes(x)) && !alvo.includes(x)).slice(0, 2);
          dg(pos, pos + chave.length, 'aviso', 'ref-sem-rotulo', `Referência a “${chave}”, mas não existe \\label{${chave}}.`, [...alvo, ...subs].slice(0, 3).map(a => ({ rotulo: `Você quis dizer “${a}”?`, edits: [{ de: pos, ate: pos + chave.length, texto: a }] })));
        });
      }
      const itens = new Set(), onde = new Map(); const reB = /\\bibitem\s*(?:\[[^\]\n]*\])?\s*\{([^}\n]*)\}/g;
      while ((m = reB.exec(sem))) {
        const ch = m[1].trim(); if (!chaveReal(ch) || emDefinicao(m.index)) continue;
        const pos = m.index + m[0].lastIndexOf(m[1]);
        if (itens.has(ch)) { let k = 2; while (itens.has(ch + '-' + k)) k++; dg(pos, pos + m[1].length, 'aviso', 'bibitem-repetido', `Referência da bibliografia “${ch}” repetida (já há um \\bibitem{${ch}} na linha ${linhaDe(onde.get(ch))}): os \\cite mostram o último.`, [{ rotulo: `Renomear este para “${ch}-${k}” (confira os \\cite)`, edits: [{ de: pos, ate: pos + m[1].length, texto: ch + '-' + k }] }]); }
        else { itens.add(ch); onde.set(ch, pos); }
      }
      if (itens.size && !/\\(bibliography|addbibresource)\b/.test(sem)) {
        const reC = /\\(cite[A-Za-z]*|parencite|textcite|nocite)\s*(?:\[[^\]\n]*\]\s*){0,2}\{([^}\n]*)\}/g;
        while ((m = reC.exec(sem))) {
          if (m[1] === 'nocite' && m[2].trim() === '*') continue;
          const abre = m.index + m[0].lastIndexOf('{') + 1; let off = 0;
          m[2].split(',').forEach(parte => {
            const chave = parte.trim(), pos = abre + off + (parte.length - parte.trimStart().length); off += parte.length + 1;
            if (!chaveReal(chave) || itens.has(chave) || emDefinicao(pos)) return;
            dg(pos, pos + chave.length, 'aviso', 'cite-sem-item', `Citação de “${chave}”, mas não há \\bibitem{${chave}}.`, parecidos(chave, [...itens], Math.max(2, Math.floor(chave.length / 4))).map(a => ({ rotulo: `Você quis dizer “${a}”?`, edits: [{ de: pos, ate: pos + chave.length, texto: a }] })));
          });
        }
      }
    }
    if (/\\begin\s*\{document\}/.test(sem) && !/\\documentclass\b/.test(sem)) {
      const mm = /\\begin\s*\{document\}/.exec(sem);
      dg(mm.index, mm.index + 6, 'aviso', 'sem-documentclass', 'Falta \\documentclass no começo do arquivo.', [{ rotulo: 'Inserir \\documentclass{article} no começo', edits: [ins(0, '\\documentclass{article}\n')] }]);
    }
    diags.sort((a, b) => a.ini - b.ini || (a.nivel === 'erro' ? -1 : 1));
    const vistos = new Set();
    return diags.filter(d => { const k = d.codigo + ':' + d.ini; if (vistos.has(k)) return false; vistos.add(k); return true; }).slice(0, 300);
  }
  const lastCmd = { nome: '', fim: -1 };
  const escH = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  /** pedaço da linha onde está `de`, com o trecho [de, ate) marcado (HTML); com `novo` (texto que a correção põe ali), mostra como a linha fica.
      Linhas compridas são cortadas em volta do ponto. devolve { html, linha, col } */
  function trechoMarcado(t, de, ate, novo) {
    de = Math.max(0, Math.min(de, t.length)); const a = t.lastIndexOf('\n', de - 1) + 1; let e = t.indexOf('\n', de); if (e < 0) e = t.length;
    const f = Math.max(de, Math.min(ate === undefined ? de + 1 : ate, e)), ant = t.slice(a, de), dep = t.slice(f, e);
    const antes = (ant.length > 46 ? '…' + ant.slice(-45) : ant).replace(/^\s+/, ''), depois = dep.length > 34 ? dep.slice(0, 33) + '…' : dep.replace(/\r$/, '');
    let meio;
    if (novo !== undefined) meio = (f > de ? '<del>' + escH(t.slice(de, f)) + '</del>' : '') + (novo ? '<ins>' + escH(novo.replace(/\n/g, '↵ ')) + '</ins>' : '');
    else meio = '<mark>' + (f > de && t.slice(de, f).replace(/\r/g, '') ? escH(t.slice(de, Math.min(f, de + 60))) + (f > de + 60 ? '…' : '') : '⏎') + '</mark>';
    return { html: escH(antes) + meio + escH(depois), linha: t.slice(0, a).split('\n').length, col: de - a + 1 };
  }
  /** avisos de abre/fecha (os que dizem respeito a um trecho solto, como o código da janela de fórmula) */
  const DE_FECHAMENTO = new Set(['chave-aberta', 'chave-sobrando', 'matematica-aberta', 'matematica-dentro', 'fecha-sem-abrir', 'falta-end', 'end-sem-begin', 'parentese-aberto', 'parentese-sobrando', 'left-sem-right', 'right-sem-left', 'script-duplo']);
  /** aplica as edições (sem sobreposição) ao texto */
  function aplica(t, edits) {
    return edits.slice().sort((a, b) => b.de - a.de || b.ate - a.ate).reduce((s, e) => s.slice(0, e.de) + e.texto + s.slice(e.ate), t);
  }
  G.TexVerifica = { verifica, aplica, trechoMarcado, DE_FECHAMENTO };
  if (typeof module !== 'undefined' && module.exports) module.exports = G.TexVerifica;
})(typeof window !== 'undefined' ? window : globalThis);
