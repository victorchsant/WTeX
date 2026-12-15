/* WTeX — o que a guia Calcular copia ou insere em LaTeX. Sem acesso à tela: o teste roda este arquivo no Node e compila a saída.
   Nos TÍTULOS dos passos, o que está entre $…$ já é matemática; o resto é texto comum e precisa ser protegido. */
(function (G) {
  'use strict';
  /* símbolos que aparecem nos títulos -> como escrever no pdfLaTeX (o teste acusa um que falte) */
  const MATH = {
    '∫': '\\int', 'Σ': '\\Sigma', 'Π': '\\Pi', '∑': '\\sum', '√': '\\sqrt{\\ }', 'Δ': '\\Delta', 'π': '\\pi', 'μ': '\\mu', 'λ': '\\lambda', 'τ': '\\tau', 'σ': '\\sigma', 'φ': '\\varphi', 'θ': '\\theta',
    '→': '\\to', '←': '\\leftarrow', '↔': '\\leftrightarrow', '⇒': '\\Rightarrow', '≤': '\\leq', '≥': '\\geq', '≠': '\\neq', '≈': '\\approx', '∞': '\\infty', '∈': '\\in', '∂': '\\partial', '∇': '\\nabla',
    '·': '\\cdot', '×': '\\times', '÷': '\\div', '±': '\\pm', '−': '-', '∅': '\\emptyset', 'ℒ': '\\mathcal{L}', 'ᵀ': '^{T}', 'ⁿ': '^{n}', 'ᵢ': '_{i}', 'ⱼ': '_{j}', 'ₖ': '_{k}', 'ˣ': '^{x}', 'ᵏ': '^{k}',
    '⁰': '^{0}', '¹': '^{1}', '²': '^{2}', '³': '^{3}', '⁴': '^{4}', '⁵': '^{5}', '⁺': '^{+}', '⁻': '^{-}', '₀': '_{0}', '₁': '_{1}', '₂': '_{2}', '₃': '_{3}', 'ₙ': '_{n}', '₊': '_{+}', '₋': '_{-}', '∓': '\mp', '∀': '\forall', '∃': '\exists', '⁻': '^{-}', 'ξ': '\\xi', 'ζ': '\\zeta', 'η': '\\eta', 'α': '\\alpha', 'β': '\\beta', 'ω': '\\omega', 'Ω': '\\Omega', '∪': '\\cup', '∩': '\\cap', '½': '\\tfrac{1}{2}', '′': "'"
  };
  const TEXTO = { '…': '\\dots{}', '–': '--', '—': '---', '“': '``', '”': "''", '‘': '`', '’': "'", 'ª': '\\textordfeminine{}', 'º': '\\textordmasculine{}', '\u00a0': '~' };
  const ESPECIAIS = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', '#': '\\#', '%': '\\%', '&': '\\&', '_': '\\_', '^': '\\textasciicircum{}', '~': '\\textasciitilde{}', '<': '$<$', '>': '$>$', '|': '$|$' };

  /** texto de um título (ou da nota) pronto para o LaTeX */
  function texto(s) {
    return String(s == null ? '' : s).split(/(\$[^$]+\$)/).map((parte, i) => {
      if (i % 2) return parte;          // já é $matemática$
      let saida = '';
      for (const ch of parte) {
        if (ESPECIAIS[ch] !== undefined) saida += ESPECIAIS[ch];
        else if (MATH[ch] !== undefined) saida += '$' + MATH[ch] + '$';
        else if (TEXTO[ch] !== undefined) saida += TEXTO[ch];
        else saida += ch;
      }
      return saida.replace(/\$\$/g, '{}');          // dois símbolos seguidos: $a$$b$ viraria fórmula em destaque
    }).join('').replace(/\$\{\}\$/g, '');
  }

  /** os caracteres de um título que o pdfLaTeX não aceitaria */
  function semTraducao(s) {
    return [...String(s || '').replace(/\$[^$]+\$/g, '')].filter(ch => ch.charCodeAt(0) > 255 && MATH[ch] === undefined && TEXTO[ch] === undefined);
  }

  /** a linha do resultado, como na tela */
  const completo = r => (r.entrada_tex ? `${r.entrada_tex} ${r.rel || '='} ${r.tex}${r.sufixo_tex || ''}` : r.tex);

  /** tudo o que está na tela: resultado, condição e passo a passo (precisa de amsmath e amssymb) */
  function tudo(r) {
    const linhas = ['% WTeX — Calcular (precisa de \\usepackage{amsmath,amssymb})', '\\[', '  ' + completo(r), '\\]'];
    if (r.nota) linhas.push('\\noindent\\textit{' + texto(r.nota) + '}');
    const passos = r.passos || [];
    if (passos.length) {
      linhas.push('', '\\medskip\\noindent\\textbf{Passo a passo}', '');
      passos.forEach((p, i) => {
        const recuo = Math.min(p.nivel || 0, 4) * 1.5;
        linhas.push('\\par\\noindent' + (recuo ? `\\hspace*{${recuo}em}` : '') + `\\textbf{${i + 1}.} ` + texto(p.regra));
        if (p.tex) linhas.push('\\[', '  ' + p.tex, '\\]');
      });
    }
    return linhas.join('\n') + '\n';
  }

  /** posição do primeiro " = " que não está dentro de chaves nem de um ambiente (o da seta "u = …" fica dentro de chaves); -1 se não houver */
  function igualDeFora(tex) {
    let chaves = 0, ambiente = 0;
    for (let i = 0; i < tex.length; i++) {
      const ch = tex[i];
      if (ch === '\\') {
        if (tex.startsWith('\\begin{', i)) ambiente++;
        else if (tex.startsWith('\\end{', i)) ambiente--;
        const m = /^\\([A-Za-z]+|.)/.exec(tex.slice(i, i + 30)); if (m) i += m[0].length - 1;
        continue;
      }
      if (ch === '{') chaves++;
      else if (ch === '}') chaves--;
      else if (ch === '=' && !chaves && !ambiente && tex[i - 1] === ' ' && tex[i + 1] === ' ') return i;
    }
    return -1;
  }

  /** os passos num ambiente align*, com o título de cada um entre as linhas */
  function alinhados(passos) {
    const linhas = (passos || []).filter(p => p.tex).map(p => {
      const i = igualDeFora(p.tex);
      return { regra: texto(p.regra), tex: i < 0 ? '&' + p.tex : p.tex.slice(0, i) + '&' + p.tex.slice(i) };
    });
    let s = '\\begin{align*}\n';
    linhas.forEach((l, i) => { if (i) s += '  \\intertext{' + l.regra + '}\n'; s += '  ' + l.tex + (i < linhas.length - 1 ? ' \\\\' : '') + '\n'; });
    return s + '\\end{align*}';
  }

  const api = { texto, semTraducao, completo, tudo, alinhados, igualDeFora };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else G.WTeXCalcLatex = api;
})(typeof window !== 'undefined' ? window : globalThis);
