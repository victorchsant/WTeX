// node testes/teste_labels_soltos.js — \label logo após o \section (em outro bloco) deve receber o número da seção, como no PDF
const P = require('../app/web/parser.js');
const src = '\\documentclass{article}\n\\begin{document}\n\\section{A}\n\\label{sa}\n\nTexto.\n\n\\section{B}\n\nTexto \\label{sb} aqui.\n\n\\subsection{C}\n\\label{sc}\nx\n\\end{document}\n';
const d = P.parse(src); P.numerar(d);
const esperado = { sa: '1', sb: '2', sc: '2.1' };
let ok = true;
for (const k in esperado) if (!d.labels[k] || d.labels[k].texto !== esperado[k]) { ok = false; console.log('FALHOU', k, JSON.stringify(d.labels[k]), 'esperado', esperado[k]); }
console.log(ok ? 'ok' : d.blocos.map(b => b.kind + ':' + JSON.stringify(b.src.slice(0, 30))).join('\n'));
process.exit(ok ? 0 : 1);
