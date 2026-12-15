// Testes da coloração (node testes/teste_sintaxe.js): classes esperadas e a regra de ouro — sem as marcas, o texto volta idêntico
const X = require('../app/web/sintaxe.js'); const fs = require('fs');
let ok = true; const falha = m => { ok = false; console.log('FALHOU:', m); };
const amostra = `\\documentclass{article}
\\usepackage{amsmath}
% um comentário com $ e \\comando
\\begin{document}
\\section{Título} Texto com $x^2 + 1$ e \\textbf{negrito} \\label{sec:a} \\ref{sec:a}.
\\begin{equation}
 a_1 = \\frac{b}{c} \\\\
 d &= 3
\\end{equation}
\\begin{verbatim}
 \\isto $não é% colorido
\\end{verbatim}
\\[ y = 2 \\]
Texto \\verb|a$b| fim $ sem fechar

Outro parágrafo normal.
\\end{document}
`;
const toks = X.tokens(amostra);
const classe = (trecho, nth = 0) => { let p = -1; for (let k = 0; k <= nth; k++) p = amostra.indexOf(trecho, p + 1); const t = toks.find(([s, e]) => s <= p && p < e); return t ? t[2] : null; };
const esperar = (trecho, c, nth) => { const r = classe(trecho, nth); if (r !== c) falha(`${JSON.stringify(trecho)} deveria ser ${c}, é ${r}`); };
esperar('\\documentclass', 'd'); esperar('% um', 'c'); esperar('\\begin', 'k'); esperar('document', 'e', 1); esperar('\\section', 's');
esperar('x^2', 'm'); esperar('^', 'x'); esperar('\\textbf', 'f'); esperar('sec:a', 'a'); esperar('equation', 'e');
esperar('a_1', 'm'); esperar('\\\\', 'x'); esperar('&', 'x'); esperar('\\isto', 'v'); esperar('colorido', 'v');
esperar('\\[', 'md'); esperar('y = 2', 'm'); esperar('a$b', 'v'); esperar('Outro', null);
// regra de ouro: sem as marcas o texto é o mesmo (para qualquer janela)
const tira = h => h.replace(/<\/?i[^>]*>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
for (const [a, b] of [[0, amostra.length], [50, 200], [0, 0], [100, 100], [amostra.length - 5, amostra.length]]) if (tira(X.html(amostra, toks, a, b)) !== amostra) falha(`html(${a},${b}) alterou o texto`);
const ex = fs.readFileSync(__dirname + '/../exemplos/exemplo.tex', 'utf8'), te = X.tokens(ex);
if (tira(X.html(ex, te, 0, ex.length)) !== ex) falha('exemplo: texto alterado');
for (let k = 1; k < te.length; k++) if (te[k][0] < te[k - 1][1]) { falha('tokens sobrepostos'); break; }
// desempenho: ~320 KB
const grande = ex.repeat(70); const t0 = Date.now(), tg = X.tokens(grande), h = X.html(grande, tg, 0, 20000), ms = Date.now() - t0;
console.log(`grande: ${grande.length} caracteres, ${tg.length} tokens, ${ms} ms`); if (ms > 400) falha('lento: ' + ms);
console.log(ok ? 'sintaxe: tudo ok' : 'sintaxe: COM FALHAS'); process.exit(ok ? 0 : 1);
