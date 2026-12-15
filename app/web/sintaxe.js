/* WTeX — coloração de sintaxe LaTeX para a guia TeX (como num editor de código) e paletas de cores.
   tokens(texto) -> [[inicio, fim, classe]] (sem sobreposição, em ordem); html(texto, tokens, a, b) -> HTML do texto com <i class="sx-…"> só entre a e b.
   Texto sem coloração entra intacto: remover as marcas devolve exatamente o texto original (a camada fica alinhada com o campo). */
(function (G) {
  'use strict';
  /* classes: c comentário, k \begin/\end, e nome do ambiente, s estrutura (\section, \item…), d definições (\usepackage, \newcommand…),
     f comando, a argumento de \label/\ref/\cite…, m texto de matemática, md delimitadores de matemática, x símbolos (& ~ \\ ^ _), b chaves, v verbatim */
  const AMB_MAT = new Set(['equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'multline', 'multline*', 'eqnarray', 'eqnarray*', 'flalign', 'flalign*', 'alignat', 'alignat*', 'displaymath', 'math']);
  const AMB_VERB = new Set(['verbatim', 'verbatim*', 'Verbatim', 'lstlisting', 'minted', 'comment', 'alltt']);
  const ESTRUTURA = new Set('chapter part section subsection subsubsection paragraph subparagraph title author date maketitle tableofcontents appendix item caption footnote'.split(' '));
  const DEFINICOES = new Set('documentclass usepackage RequirePackage newcommand renewcommand providecommand DeclareMathOperator newtheorem theoremstyle newenvironment renewenvironment def let setlength setcounter newcounter definecolor input include bibliography bibliographystyle geometry hypersetup newif'.split(' '));
  const ARGUMENTOS = new Set('label ref eqref autoref cref Cref pageref nameref cite citep citet url href'.split(' '));
  const RE_CMD = /\\([A-Za-z@]+\*?|[^])/y, RE_TEXTO = /[^%\\${}&~^_\n]+/y, RE_AMB = /^\{([^}\n]*)\}/;

  function tokens(t, op) {          // op.matematica: o texto todo é fórmula (janela de fórmula): o que não é comando já sai como matemática
    const out = [], n = t.length; let i = 0, mat = op && op.matematica ? 'amb' : null, verb = null;
    const poe = (s, e, c) => { if (e > s && c) out.push([s, e, c]); };
    while (i < n) {
      if (verb) { const k = t.indexOf('\\end{' + verb + '}', i), e = k < 0 ? n : k; poe(i, e, verb === 'comment' ? 'c' : 'v'); i = e; verb = null; continue; }
      const c = t[i];
      if (c === '%') { let j = t.indexOf('\n', i); if (j < 0) j = n; poe(i, j, 'c'); i = j; continue; }
      if (c === '\\') {
        RE_CMD.lastIndex = i; const m = RE_CMD.exec(t); if (!m) { i++; continue; }
        const nome = m[1], fim = i + m[0].length;
        if (/^[A-Za-z@]/.test(nome)) {
          const base = nome.replace(/\*$/, '');
          if (base === 'begin' || base === 'end') {
            poe(i, fim, 'k'); i = fim;
            const me = RE_AMB.exec(t.slice(i, i + 80));
            if (me) {
              const nm = me[1]; poe(i, i + 1, 'b'); poe(i + 1, i + 1 + nm.length, 'e'); poe(i + 1 + nm.length, i + me[0].length, 'b'); i += me[0].length;
              if (base === 'begin') { if (AMB_VERB.has(nm)) verb = nm; else if (AMB_MAT.has(nm)) mat = 'amb'; } else if (AMB_MAT.has(nm)) mat = null;
            }
            continue;
          }
          if (nome === 'verb' || nome === 'verb*') {
            poe(i, fim, 'f'); const d = t[fim];
            if (d && d !== '\n' && d !== ' ') { const k = t.indexOf(d, fim + 1), nl = t.indexOf('\n', fim); if (k > 0 && (nl < 0 || k < nl)) { poe(fim, k + 1, 'v'); i = k + 1; continue; } }
            i = fim; continue;
          }
          poe(i, fim, ARGUMENTOS.has(base) ? 'f' : ESTRUTURA.has(base) ? 's' : DEFINICOES.has(base) ? 'd' : 'f'); i = fim;
          if (ARGUMENTOS.has(base)) {          // [opção] e {argumento}
            let j = i;
            if (t[j] === '[') { const k = t.indexOf(']', j); if (k > 0 && k - j < 80 && !t.slice(j, k).includes('\n')) { poe(j, j + 1, 'b'); poe(j + 1, k, 'a'); poe(k, k + 1, 'b'); j = k + 1; } }
            if (t[j] === '{') { const k = t.indexOf('}', j); if (k > 0 && k - j < 200) { poe(j, j + 1, 'b'); poe(j + 1, k, 'a'); poe(k, k + 1, 'b'); j = k + 1; } }
            i = j;
          }
          continue;
        }
        if (nome === '[') { poe(i, fim, 'md'); mat = '['; }
        else if (nome === ']') { poe(i, fim, 'md'); mat = null; }
        else if (nome === '(') { poe(i, fim, 'md'); mat = '('; }
        else if (nome === ')') { poe(i, fim, 'md'); mat = null; }
        else if (nome === '\\') poe(i, fim, 'x');
        else poe(i, fim, 'f');
        i = fim; continue;
      }
      if (c === '$') {
        if (t[i + 1] === '$') { poe(i, i + 2, 'md'); mat = mat === '$$' ? null : '$$'; i += 2; }
        else { poe(i, i + 1, 'md'); mat = mat === '$' ? null : (mat || '$'); i++; }
        continue;
      }
      if (c === '{' || c === '}') { poe(i, i + 1, 'b'); i++; continue; }
      if (c === '&' || c === '~') { poe(i, i + 1, 'x'); i++; continue; }
      if (mat && (c === '^' || c === '_')) { poe(i, i + 1, 'x'); i++; continue; }
      if (c === '\n') { if (mat === '$' && /^[ \t]*\n/.test(t.slice(i + 1, i + 80))) mat = null; i++; continue; }          // $ sem fechar não vira matemática pelo resto do arquivo
      RE_TEXTO.lastIndex = i; const r = RE_TEXTO.exec(t);
      if (r) { poe(i, i + r[0].length, mat ? 'm' : null); i += r[0].length; } else i++;
    }
    return out;
  }

  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  function html(t, toks, a, b) {
    a = Math.max(0, a || 0); b = b === undefined ? t.length : Math.min(t.length, b);
    let lo = 0, hi = toks.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (toks[mid][1] <= a) lo = mid + 1; else hi = mid; }          // primeiro token que termina depois de a
    let h = esc(t.slice(0, a)), p = a;
    for (let k = lo; k < toks.length; k++) {
      const [s, e, c] = toks[k]; if (s >= b) break;
      const ss = Math.max(s, a), ee = Math.min(e, b);
      if (ss > p) h += esc(t.slice(p, ss));
      h += '<i class="sx-' + c + '">' + esc(t.slice(ss, ee)) + '</i>'; p = ee;
    }
    return h + esc(t.slice(p));
  }

  /* ---- paletas (nomes das classes -> cores); bg/fg só valem quando a paleta traz o próprio fundo */
  const P = (nome, bg, fg, c, k, e, s, d, f, a, m, md, x, b, v, sel) => ({ nome, bg, fg, sel, cores: { c, k, e, s, d, f, a, m, md, x, b, v } });
  const PALETAS = {
    dark: P('Dark+ (VS Code)', '#1e1e1e', '#d4d4d4', '#6a9955', '#c586c0', '#4ec9b0', '#dcdcaa', '#c586c0', '#569cd6', '#ce9178', '#b5cea8', '#d7ba7d', '#d16969', '#808080', '#ce9178', 'rgba(38,79,120,.8)'),
    light: P('Light+ (VS Code)', '#ffffff', '#1f1f1f', '#008000', '#af00db', '#267f99', '#795e26', '#af00db', '#0000ff', '#a31515', '#098658', '#811f3f', '#e50000', '#777777', '#a31515', 'rgba(173,214,255,.8)'),
    monokai: P('Monokai', '#272822', '#f8f8f2', '#75715e', '#f92672', '#fd971f', '#a6e22e', '#f92672', '#66d9ef', '#e6db74', '#ae81ff', '#fd971f', '#f92672', '#a59f85', '#e6db74', 'rgba(73,72,62,.9)'),
    dracula: P('Dracula', '#282a36', '#f8f8f2', '#6272a4', '#ff79c6', '#ffb86c', '#50fa7b', '#ff79c6', '#8be9fd', '#f1fa8c', '#bd93f9', '#ff79c6', '#ff5555', '#9aa0b8', '#f1fa8c', 'rgba(68,71,90,.9)'),
    onedark: P('One Dark', '#282c34', '#abb2bf', '#5c6370', '#c678dd', '#56b6c2', '#e5c07b', '#c678dd', '#61afef', '#98c379', '#d19a66', '#e06c75', '#e06c75', '#7f848e', '#98c379', 'rgba(62,68,81,.9)'),
    solclaro: P('Solarized claro', '#fdf6e3', '#586e75', '#93a1a1', '#859900', '#2aa198', '#cb4b16', '#859900', '#268bd2', '#b58900', '#6c71c4', '#d33682', '#dc322f', '#93a1a1', '#b58900', 'rgba(238,232,213,.95)'),
    solescuro: P('Solarized escuro', '#002b36', '#93a1a1', '#586e75', '#859900', '#2aa198', '#cb4b16', '#859900', '#268bd2', '#b58900', '#6c71c4', '#d33682', '#dc322f', '#657b83', '#b58900', 'rgba(7,54,66,.95)'),
    github: P('GitHub claro', '#ffffff', '#24292f', '#6e7781', '#cf222e', '#116329', '#8250df', '#cf222e', '#0550ae', '#0a3069', '#953800', '#cf222e', '#cf222e', '#8c959f', '#0a3069', 'rgba(221,244,255,.95)')
  };
  /* "Automático": cores de Dark+ no tema escuro e de Light+ no claro, sobre o fundo do próprio programa */
  G.TexSintaxe = { tokens, html, esc, PALETAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = G.TexSintaxe;
})(typeof window !== 'undefined' ? window : globalThis);
