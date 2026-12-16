/* WTeX — lista de comandos e ambientes do LaTeX para o preenchimento automático (autocompletar.js).
   comandos: [nome sem a barra, texto inserido (‸ marca onde fica o cursor), descrição]; ambientes: [nome, descrição, conteúdo inicial opcional]. */
(function (G) {
  'use strict';
  const C = [
    // estrutura
    ['documentclass', '\\documentclass{‸}', 'classe do documento'], ['usepackage', '\\usepackage{‸}', 'carrega um pacote'], ['begin', '\\begin{‸}', 'abre um ambiente'], ['end', '\\end{‸}', 'fecha um ambiente'],
    ['title', '\\title{‸}', 'título'], ['author', '\\author{‸}', 'autor'], ['date', '\\date{‸}', 'data'], ['maketitle', '\\maketitle', 'imprime o título'], ['tableofcontents', '\\tableofcontents', 'sumário'],
    ['part', '\\part{‸}', 'parte'], ['chapter', '\\chapter{‸}', 'capítulo'], ['section', '\\section{‸}', 'seção'], ['subsection', '\\subsection{‸}', 'subseção'], ['subsubsection', '\\subsubsection{‸}', 'subsubseção'],
    ['paragraph', '\\paragraph{‸}', 'parágrafo com título'], ['label', '\\label{‸}', 'rótulo'], ['ref', '\\ref{‸}', 'referência a um rótulo'], ['eqref', '\\eqref{‸}', 'referência a equação'], ['pageref', '\\pageref{‸}', 'página de um rótulo'],
    ['cite', '\\cite{‸}', 'citação'], ['citep', '\\citep{‸}', 'citação entre parênteses'], ['citet', '\\citet{‸}', 'citação no texto'], ['footnote', '\\footnote{‸}', 'nota de rodapé'], ['caption', '\\caption{‸}', 'legenda'],
    ['bibliography', '\\bibliography{‸}', 'arquivo .bib'], ['bibliographystyle', '\\bibliographystyle{‸}', 'estilo da bibliografia'], ['bibitem', '\\bibitem{‸}', 'item da bibliografia'], ['input', '\\input{‸}', 'inclui um arquivo'], ['include', '\\include{‸}', 'inclui um capítulo'],
    ['item', '\\item ‸', 'item de lista'], ['newcommand', '\\newcommand{\\‸}{}', 'novo comando'], ['renewcommand', '\\renewcommand{\\‸}{}', 'redefine um comando'], ['newtheorem', '\\newtheorem{‸}{}', 'novo enunciado'],
    ['DeclareMathOperator', '\\DeclareMathOperator{\\‸}{}', 'operador matemático'], ['newenvironment', '\\newenvironment{‸}{}{}', 'novo ambiente'], ['setlength', '\\setlength{‸}{}', 'define um comprimento'], ['pagestyle', '\\pagestyle{‸}', 'estilo de página'],
    ['includegraphics', '\\includegraphics[width=‸]{}', 'insere imagem'], ['centering', '\\centering', 'centraliza'], ['noindent', '\\noindent ', 'sem recuo'], ['newpage', '\\newpage', 'nova página'], ['clearpage', '\\clearpage', 'nova página (e descarrega figuras)'],
    ['hspace', '\\hspace{‸}', 'espaço horizontal'], ['vspace', '\\vspace{‸}', 'espaço vertical'], ['hline', '\\hline', 'linha horizontal da tabela'], ['url', '\\url{‸}', 'endereço'], ['href', '\\href{‸}{}', 'link'],
    // texto
    ['textbf', '\\textbf{‸}', 'negrito'], ['textit', '\\textit{‸}', 'itálico'], ['emph', '\\emph{‸}', 'ênfase'], ['underline', '\\underline{‸}', 'sublinhado'], ['texttt', '\\texttt{‸}', 'monoespaçado'], ['textsc', '\\textsc{‸}', 'versaletes'],
    ['textrm', '\\textrm{‸}', 'texto romano'], ['text', '\\text{‸}', 'texto dentro de fórmula'], ['textcolor', '\\textcolor{‸}{}', 'texto colorido'], ['colorbox', '\\colorbox{‸}{}', 'fundo colorido'], ['color', '\\color{‸}', 'cor'],
    ['tiny', '\\tiny', 'tamanho minúsculo'], ['small', '\\small', 'tamanho pequeno'], ['large', '\\large', 'tamanho grande'], ['Large', '\\Large', 'tamanho maior'], ['huge', '\\huge', 'tamanho enorme'],
    // matemática
    ['frac', '\\frac{‸}{}', 'fração'], ['dfrac', '\\dfrac{‸}{}', 'fração grande'], ['tfrac', '\\tfrac{‸}{}', 'fração pequena'], ['sqrt', '\\sqrt{‸}', 'raiz quadrada'], ['sum', '\\sum_{‸}^{}', 'somatório'], ['prod', '\\prod_{‸}^{}', 'produtório'],
    ['int', '\\int_{‸}^{}', 'integral'], ['iint', '\\iint', 'integral dupla'], ['oint', '\\oint', 'integral de linha fechada'], ['lim', '\\lim_{‸}', 'limite'], ['limsup', '\\limsup_{‸}', 'limite superior'], ['liminf', '\\liminf_{‸}', 'limite inferior'],
    ['sup', '\\sup_{‸}', 'supremo'], ['inf', '\\inf_{‸}', 'ínfimo'], ['max', '\\max', 'máximo'], ['min', '\\min', 'mínimo'], ['log', '\\log', 'logaritmo'], ['ln', '\\ln', 'log natural'], ['exp', '\\exp', 'exponencial'],
    ['sin', '\\sin', 'seno'], ['cos', '\\cos', 'cosseno'], ['tan', '\\tan', 'tangente'], ['sinh', '\\sinh', 'seno hiperbólico'], ['cosh', '\\cosh', 'cosseno hiperbólico'], ['arcsin', '\\arcsin', 'arco seno'], ['arctan', '\\arctan', 'arco tangente'],
    ['det', '\\det', 'determinante'], ['dim', '\\dim', 'dimensão'], ['ker', '\\ker', 'núcleo'], ['gcd', '\\gcd', 'mdc'], ['deg', '\\deg', 'grau'], ['partial', '\\partial', 'derivada parcial'], ['nabla', '\\nabla', 'nabla'], ['infty', '\\infty', 'infinito'],
    ['mathbb', '\\mathbb{‸}', 'letra duplicada (ℝ, ℕ…)'], ['mathcal', '\\mathcal{‸}', 'letra caligráfica'], ['mathfrak', '\\mathfrak{‸}', 'letra gótica'], ['mathbf', '\\mathbf{‸}', 'negrito matemático'], ['mathrm', '\\mathrm{‸}', 'romano matemático'],
    ['mathscr', '\\mathscr{‸}', 'letra script'], ['operatorname', '\\operatorname{‸}', 'nome de operador'], ['left', '\\left‸', 'delimitador que acompanha o tamanho'], ['right', '\\right‸', 'fecha o delimitador'],
    ['overline', '\\overline{‸}', 'barra em cima'], ['underbrace', '\\underbrace{‸}_{}', 'chave embaixo'], ['overbrace', '\\overbrace{‸}^{}', 'chave em cima'], ['hat', '\\hat{‸}', 'chapéu'], ['widehat', '\\widehat{‸}', 'chapéu largo'], ['tilde', '\\tilde{‸}', 'til'],
    ['vec', '\\vec{‸}', 'vetor'], ['bar', '\\bar{‸}', 'barra'], ['dot', '\\dot{‸}', 'ponto (derivada no tempo)'], ['ddot', '\\ddot{‸}', 'dois pontos'], ['binom', '\\binom{‸}{}', 'coeficiente binomial'], ['cdot', '\\cdot', 'ponto central'], ['times', '\\times', 'vezes'],
    ['cdots', '\\cdots', 'reticências no centro'], ['ldots', '\\ldots', 'reticências'], ['vdots', '\\vdots', 'reticências verticais'], ['ddots', '\\ddots', 'reticências na diagonal'], ['quad', '\\quad', 'espaço'], ['qquad', '\\qquad', 'espaço duplo'],
    ['leq', '\\leq', '≤'], ['geq', '\\geq', '≥'], ['neq', '\\neq', '≠'], ['approx', '\\approx', '≈'], ['equiv', '\\equiv', '≡'], ['sim', '\\sim', '∼'], ['simeq', '\\simeq', '≃'], ['cong', '\\cong', '≅'], ['propto', '\\propto', '∝'],
    ['in', '\\in', '∈'], ['notin', '\\notin', '∉'], ['subset', '\\subset', '⊂'], ['subseteq', '\\subseteq', '⊆'], ['supset', '\\supset', '⊃'], ['cup', '\\cup', '∪'], ['cap', '\\cap', '∩'], ['setminus', '\\setminus', '∖'], ['emptyset', '\\emptyset', '∅'],
    ['forall', '\\forall', '∀'], ['exists', '\\exists', '∃'], ['neg', '\\neg', '¬'], ['land', '\\land', '∧'], ['lor', '\\lor', '∨'], ['implies', '\\implies', '⟹'], ['iff', '\\iff', '⟺'], ['to', '\\to', '→'], ['mapsto', '\\mapsto', '↦'],
    ['rightarrow', '\\rightarrow', '→'], ['leftarrow', '\\leftarrow', '←'], ['Rightarrow', '\\Rightarrow', '⇒'], ['Leftarrow', '\\Leftarrow', '⇐'], ['leftrightarrow', '\\leftrightarrow', '↔'], ['Leftrightarrow', '\\Leftrightarrow', '⇔'],
    ['pm', '\\pm', '±'], ['mp', '\\mp', '∓'], ['div', '\\div', '÷'], ['circ', '\\circ', '∘'], ['otimes', '\\otimes', '⊗'], ['oplus', '\\oplus', '⊕'], ['langle', '\\langle', '⟨'], ['rangle', '\\rangle', '⟩'], ['lfloor', '\\lfloor', '⌊'], ['rfloor', '\\rfloor', '⌋'],
    ['lceil', '\\lceil', '⌈'], ['rceil', '\\rceil', '⌉'], ['mid', '\\mid', '| (tal que)'], ['perp', '\\perp', '⊥'], ['parallel', '\\parallel', '∥'], ['angle', '\\angle', '∠'], ['triangle', '\\triangle', '△'], ['square', '\\square', '□'], ['qed', '\\qedhere', 'marca de fim de prova'],
    ['alpha', '\\alpha', 'α'], ['beta', '\\beta', 'β'], ['gamma', '\\gamma', 'γ'], ['Gamma', '\\Gamma', 'Γ'], ['delta', '\\delta', 'δ'], ['Delta', '\\Delta', 'Δ'], ['epsilon', '\\epsilon', 'ϵ'], ['varepsilon', '\\varepsilon', 'ε'], ['zeta', '\\zeta', 'ζ'],
    ['eta', '\\eta', 'η'], ['theta', '\\theta', 'θ'], ['Theta', '\\Theta', 'Θ'], ['vartheta', '\\vartheta', 'ϑ'], ['iota', '\\iota', 'ι'], ['kappa', '\\kappa', 'κ'], ['lambda', '\\lambda', 'λ'], ['Lambda', '\\Lambda', 'Λ'], ['mu', '\\mu', 'μ'], ['nu', '\\nu', 'ν'],
    ['xi', '\\xi', 'ξ'], ['pi', '\\pi', 'π'], ['Pi', '\\Pi', 'Π'], ['rho', '\\rho', 'ρ'], ['sigma', '\\sigma', 'σ'], ['Sigma', '\\Sigma', 'Σ'], ['tau', '\\tau', 'τ'], ['upsilon', '\\upsilon', 'υ'], ['phi', '\\phi', 'ϕ'], ['varphi', '\\varphi', 'φ'],
    ['chi', '\\chi', 'χ'], ['psi', '\\psi', 'ψ'], ['Psi', '\\Psi', 'Ψ'], ['omega', '\\omega', 'ω'], ['Omega', '\\Omega', 'Ω'],
    // pgf/tikz e tabelas
    ['draw', '\\draw ‸;', 'TikZ: desenha'], ['node', '\\node at (‸) {};', 'TikZ: nó'], ['fill', '\\fill ‸;', 'TikZ: preenche'], ['multicolumn', '\\multicolumn{‸}{c}{}', 'células mescladas'], ['toprule', '\\toprule', 'linha superior (booktabs)'], ['midrule', '\\midrule', 'linha do meio (booktabs)'], ['bottomrule', '\\bottomrule', 'linha inferior (booktabs)']
  ];
  const E = [
    ['document', 'corpo do documento'], ['abstract', 'resumo'], ['itemize', 'lista com marcadores', '\\item ‸'], ['enumerate', 'lista numerada', '\\item ‸'], ['description', 'lista de descrição', '\\item[‸] '],
    ['equation', 'equação numerada'], ['equation*', 'equação sem número'], ['align', 'equações alinhadas (numeradas)'], ['align*', 'equações alinhadas'], ['gather', 'equações centralizadas'], ['gather*', 'equações centralizadas sem número'], ['multline', 'equação longa'],
    ['split', 'divide uma equação'], ['cases', 'definição por casos'], ['matrix', 'matriz'], ['pmatrix', 'matriz com ( )'], ['bmatrix', 'matriz com [ ]'], ['vmatrix', 'determinante'], ['array', 'matriz/tabela de fórmulas'],
    ['theorem', 'teorema'], ['lemma', 'lema'], ['proposition', 'proposição'], ['corollary', 'corolário'], ['definition', 'definição'], ['example', 'exemplo'], ['remark', 'observação'], ['proof', 'demonstração'], ['conjecture', 'conjectura'],
    ['figure', 'figura', '\\centering\n\\includegraphics[width=‸\\linewidth]{}\n\\caption{}\n\\label{fig:}'], ['table', 'tabela flutuante', '\\centering\n\\caption{}\n\\label{tab:}\n\\begin{tabular}{‸}\n\\end{tabular}'], ['tabular', 'tabela'],
    ['center', 'centralizado'], ['flushleft', 'alinhado à esquerda'], ['flushright', 'alinhado à direita'], ['quote', 'citação curta'], ['quotation', 'citação longa'], ['verbatim', 'texto literal'], ['minipage', 'minipágina'],
    ['tikzpicture', 'desenho TikZ'], ['thebibliography', 'bibliografia'], ['frame', 'slide (Beamer)'], ['columns', 'colunas (Beamer)'], ['lstlisting', 'código'], ['tcolorbox', 'caixa colorida']
  ];
  G.TexCmds = { comandos: C, ambientes: E };
})(window);
