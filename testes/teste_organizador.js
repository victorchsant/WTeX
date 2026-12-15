// Testes do organizador (node testes/teste_organizador.js): resultado esperado, idempotência e exemplo do programa
const O = require('../app/web/organizador.js'); const fs = require('fs');
const amostra = `\\documentclass{article}
\\newcommand{\\foo}[1]{%
    \\textbf{#1}   %  negrito
  }


\\begin{document}
\\section{Teste}
Texto   com    espaços   extras.\t
\\begin{theorem}
Seja $x  =  1$.
\\begin{enumerate}
\\item um
      continua
\\item dois
\\end{enumerate}
\\end{theorem}
\\begin{verbatim}
   fica    como   está
\\end{verbatim}
\\[
  a   = b
\\]
\\begin{align}
a &= b \\\\
  c &= d
\\end{align}
% comentario   com   espacos
\\end{document}


`;
const esperado = `\\documentclass{article}
\\newcommand{\\foo}[1]{%
    \\textbf{#1} %  negrito
  }

\\begin{document}
\\section{Teste}
Texto com espaços extras.
\\begin{theorem}
  Seja $x = 1$.
  \\begin{enumerate}
    \\item um
    continua
    \\item dois
  \\end{enumerate}
\\end{theorem}
\\begin{verbatim}
   fica    como   está
\\end{verbatim}
\\[
  a = b
\\]
\\begin{align}
  a &= b \\\\
  c &= d
\\end{align}
% comentario   com   espacos
\\end{document}
`;
let ok = true; const falha = (m) => { ok = false; console.log('FALHOU:', m); };
const a = O.organiza(amostra, { unidade: '  ' });
if (a !== esperado) { falha('saída diferente'); const x = a.split('\n'), y = esperado.split('\n'); for (let i = 0; i < Math.max(x.length, y.length); i++) if (x[i] !== y[i]) console.log(i, JSON.stringify(x[i]), '!=', JSON.stringify(y[i])); }
if (O.organiza(a, { unidade: '  ' }) !== a) falha('não é idempotente');
// padrão: um Tab por nível (a linha de continuação "continua" fica com o recuo do item + 0: segue o mesmo nível dos itens)
const comTab = O.organiza(amostra);
if (O.organiza(comTab) !== comTab) falha('Tab: não é idempotente');
let dentro = false, corpo = false;          // só o recuo do corpo vira Tab: a continuação do \newcommand e o verbatim ficam como estão
const esperadoTab = esperado.split('\n').map(l => {
  if (/\\begin\{document\}/.test(l)) corpo = true;
  if (/\\begin\{verbatim\}/.test(l)) { dentro = true; return l; }
  if (/\\end\{verbatim\}/.test(l)) { dentro = false; return l; }
  return corpo && !dentro ? l.replace(/^( {2})+/, m => '\t'.repeat(m.length / 2)) : l;
}).join('\n');
if (comTab !== esperadoTab) falha('Tab: saída diferente: ' + JSON.stringify(comTab));
const so = O.organiza(amostra, { indent: false });
if (O.organiza(so, { indent: false }) !== so) falha('espaços: não é idempotente');
if (/ +\n/.test(so) && !/verbatim/.test(so)) falha('sobrou espaço no fim');
const ex = fs.readFileSync(__dirname + '/../exemplos/exemplo.tex', 'utf8'), b = O.organiza(ex);
if (O.organiza(b) !== b) falha('exemplo: não é idempotente');
const amb = O.ambientesPorLinha(amostra, ['theorem']);
if (amb[9] !== 'theorem' || amb[14] !== 'theorem' || amb[16] !== 'theorem' || amb[17] !== null || amb[8] !== null) falha('ambientes por linha: ' + amb.join(','));
console.log(ok ? 'organizador: tudo ok' : 'organizador: COM FALHAS');
process.exit(ok ? 0 : 1);
