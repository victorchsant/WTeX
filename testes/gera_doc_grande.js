// Gera um documento LaTeX inventado, grande e "bagunçado", para testar o organizador: node gera_doc_grande.js saida.tex [secoes]
const fs = require('fs');
const [, , saida, n = '300'] = process.argv;
const L = ['\\documentclass[12pt]{article}', '\\usepackage{amsmath,amsthm,amssymb}', '\\newtheorem{theorem}{Teorema}[section]', '\\newtheorem{definition}{Definição}', '\\newcommand{\\R}{\\mathbb{R}}', '\\begin{document}', '\\title{Documento   de teste}', '\\maketitle'];
for (let i = 1; i <= +n; i++) {
  L.push(`\\section{Seção ${i}}`, `   Texto    da seção ${i}   com   espaços   extras e um pouco de $x_{${i}}^2   +  1$ em linha.   `, '',
    '', `\\begin{definition}`, `Uma   definição   número ${i}.`, `\\end{definition}`, `\\begin{theorem}[Teste ${i}]`, '\\label{thm:' + i + '}', `Seja $f:\\R\\to\\R$ contínua.`,
    '\\begin{enumerate}', `\\item primeiro   item`, `   \\item segundo item que continua`, '      na outra linha', '\\end{enumerate}', '\\begin{align}', `a_${i} &= b_${i}  \\\\`, `   c &= d`, '\\end{align}', '\\end{theorem}',
    '\\begin{proof}', 'Imediato   pela   definição. % comentário   com   espaços   ', '\\end{proof}', '\\[', '  \\int_0^1   f(x)\\,dx  ', '\\]', '');
}
L.push('\\end{document}', '');
fs.writeFileSync(saida, L.join('\n'), 'utf8'); console.log(saida, fs.statSync(saida).size, 'bytes');
