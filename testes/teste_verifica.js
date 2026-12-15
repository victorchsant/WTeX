// Testes do verificador (node testes/teste_verifica.js): documentos válidos não podem gerar problemas; erros típicos têm de ser achados e a 1ª sugestão tem de resolver
const V = require('../app/web/verifica.js'); const fs = require('fs'), path = require('path');
let ok = true; const falha = m => { ok = false; console.log('FALHOU:', m); };
const cod = r => r.map(d => d.codigo).join(',');

/* ---- válidos: nenhum problema ---- */
const validos = {
  'exemplo.tex': fs.readFileSync(__dirname + '/../exemplos/exemplo.tex', 'utf8'),
  'construções variadas': `\\documentclass{article}
\\usepackage{amsmath,amsthm}
\\newtheorem{theorem}{Teorema}
\\newcommand{\\R}{\\mathbb{R}}
\\newcommand\\N{\\mathbb{N}}
\\newcommand{\\norma}[1]{\\left\\lVert #1\\right\\rVert}
\\def\\foo#1{\\textbf{#1}}
\\newenvironment{caixa}{\\begin{center}\\begin{minipage}{.8\\textwidth}}{\\end{minipage}\\end{center}}
\\renewcommand{\\proofname}{Demonstração}
\\DeclareMathOperator{\\sen}{sen}
\\begin{document}
Texto com $x_1^2 + \\text{se } y_2 \\ge 0$ e \\texttt{a\\_b} e \\url{http://a.com/x_y#z} e \\verb|a_b$| e 50\\% de \\&.
\\begin{equation}\\label{eq:a}
  \\left\\{ \\begin{array}{ll} a_1 & b \\\\ c & d \\end{array} \\right. = \\sen x
\\end{equation}
\\begin{align}
  a &= b \\\\
    &= \\text{ver $x_1$ acima}
\\end{align}
\\[ \\frac{a_1}{b^2} \\]
\\begin{tabular}{|c|c|}\\hline a & b \\\\ \\hline \\end{tabular}
\\begin{theorem}[Nome]\\label{thm:um} Texto \\ref{eq:a} e \\eqref{eq:a} e \\ref{thm:um}.\\end{theorem}
\\begin{verbatim}
$ sem fechar { e x_1 & #
\\end{verbatim}
\\begin{tikzpicture}\\node at (0,0) {$x_1$}; \\draw (0,0) -- (1,1);\\end{tikzpicture}
\\begin{caixa} dentro \\end{caixa}
Mais: \\hyperref[sec_a_b]{texto} e \\includegraphics[width=.5\\linewidth]{fig_1.png} e \\cite[p.~3]{a_b} e \\url{http://x.com/?q=$1&r=2}.
\\newenvironment{lista}[1]{\\textbf{#1}\\begin{itemize}}{\\end{itemize}}
\\renewcommand{\\labelitemi}{$\\bullet$}
\\newcommand{\\refitem}[2]{\\bibitem{#1}#2}
\\newcommand{\\irpara}[1]{(ver \\ref{#1}, \\eqref{#1})}
\\newcommand{\\marca}[1]{\\label{#1}}
\\begin{thebibliography}{9}
\\refitem{Chem2011_1}{Autor, Título, 2011.}
\\refitem{Chem2013_2}{Autor, Outro, 2013.}
\\end{thebibliography}
Citações \\cite{Chem2011_1} e chaves soltas Chem2013_2 e \\irpara{eq:a}.
% comentário com $ e { sem fechar \\begin{x}
Fim.
\\end{document}
`,
  'fragmento sem preâmbulo': 'Um parágrafo com $a_i$ e \\emph{ênfase}.\n\n\\begin{itemize}\n\\item um\n\\item dois com \\textbf{negrito}\n\\end{itemize}\n',
};
for (const [nome, t] of Object.entries(validos)) { const r = V.verifica(t); if (r.length) falha(`válido “${nome}” gerou: ` + r.map(d => `${d.codigo}@${d.linha}:${d.msg}`).join(' | ')); }

/* ---- inválidos: acha o erro; a 1ª sugestão corrige ---- */
const cabeca = '\\documentclass{article}\n\\usepackage{amsmath}\n\\begin{document}\n';
const casos = [
  ['chave aberta', cabeca + 'Texto com \\textbf{negrito sem fechar e mais texto.\n\nOutro parágrafo.\n\\end{document}\n', 'chave-aberta'],
  ['chave aberta (fim da linha)', cabeca + 'Frase \\emph{ênfase aqui\ncontinua.\n\n\\end{document}\n', 'chave-aberta'],
  ['chave sobrando', cabeca + 'Texto com chave} sobrando.\n\\end{document}\n', 'chave-sobrando'],
  ['chave aberta antes de \\end', cabeca + '\\begin{center}\n{\\bf algo\n\\end{center}\n\\end{document}\n', 'chave-aberta'],
  ['$ aberto', cabeca + 'Seja $x + 1 maior que zero.\n\nFim.\n\\end{document}\n', 'matematica-aberta'],
  ['$ aberto no fim do arquivo', cabeca + 'Seja $x\n', 'matematica-aberta'],
  ['\\( aberto', cabeca + 'Seja \\(x + 1 maior que zero.\n\nFim.\n\\end{document}\n', 'matematica-aberta'],
  ['falta \\end', cabeca + '\\begin{itemize}\n\\item um\n\\end{document}\n', 'falta-end'],
  ['falta \\end{document}', cabeca + 'Texto.\n', 'falta-end'],
  ['\\end trocado', cabeca + '\\begin{theorem}\nx\n\\end{lemma}\n\\end{document}\n', 'falta-end'],
  ['\\end sem begin', cabeca + 'x\n\\end{itemize}\n\\end{document}\n', 'end-sem-begin'],
  ['índice no texto', cabeca + 'A sequência x_1 converge.\n\\end{document}\n', 'falta-cifrao'],
  ['expoente no texto', cabeca + 'O valor n^2 cresce.\n\\end{document}\n', 'falta-cifrao'],
  ['& solto', cabeca + 'Tom & Jerry.\n\\end{document}\n', 'e-comercial'],
  ['# solto', cabeca + 'Item #3.\n\\end{document}\n', 'cerquilha'],
  ['ambiente com erro de digitação', cabeca + '\\begin{equaton}\na=b\n\\end{equaton}\n\\end{document}\n', 'ambiente-desconhecido'],
  ['\\left sem \\right', cabeca + '$\\left( a + b $\n\\end{document}\n', 'left-sem-right'],
  ['linha em branco em equação', cabeca + '\\begin{equation}\na = b\n\nc = d\n\\end{equation}\n\\end{document}\n', 'linha-em-branco-em-formula'],
  ['referência sem rótulo', cabeca + '\\begin{equation}\\label{eq:tri}a\\end{equation}\nVeja \\ref{eq:tria}.\n\\end{document}\n', 'ref-sem-rotulo'],
  ['rótulo repetido', cabeca + '\\label{a} \\label{a}\n\\end{document}\n', 'rotulo-repetido'],
  ['citação sem item', cabeca + 'Veja \\cite{rudn}.\n\\begin{thebibliography}{9}\\bibitem{rudin} W. Rudin.\\end{thebibliography}\n\\end{document}\n', 'cite-sem-item'],
];
for (const [nome, t, esperado] of casos) {
  const r = V.verifica(t), d = r.find(x => x.codigo === esperado);
  if (!d) { falha(`“${nome}”: não achou ${esperado} (achou: ${cod(r) || 'nada'})`); continue; }
  if (!d.sug.length) { falha(`“${nome}”: sem sugestão`); continue; }
  const corrigido = V.aplica(t, d.sug[0].edits), r2 = V.verifica(corrigido);
  if (r2.some(x => x.codigo === esperado && Math.abs(x.linha - d.linha) < 3 && x.msg === d.msg)) falha(`“${nome}”: a 1ª sugestão (${d.sug[0].rotulo}) não resolveu → ${cod(r2)}\n${corrigido}`);
}
// o texto de uma correção precisa ficar correto (casos pontuais)
const um = (t, c) => V.verifica(t).find(x => x.codigo === c);
let t1 = cabeca + 'Frase \\emph{ênfase aqui\ncontinua.\n\n\\end{document}\n', d1 = um(t1, 'chave-aberta');
if (!d1.sug.some(s => V.aplica(t1, s.edits).includes('\\emph{ênfase aqui}\ncontinua'))) falha('chave: sugestão “fim da linha” ausente: ' + d1.sug.map(s => s.rotulo).join(' / '));
let t2 = cabeca + 'A sequência x_1 converge.\n\\end{document}\n';
if (!um(t2, 'falta-cifrao').sug.some(s => V.aplica(t2, s.edits).includes('$x_1$ converge'))) falha('índice: não sugeriu $x_1$');
let t3 = cabeca + 'Veja \\ref{eq:tria}.\n\\label{eq:tri}\n\\end{document}\n';
if (!um(t3, 'ref-sem-rotulo').sug.some(s => V.aplica(t3, s.edits).includes('\\ref{eq:tri}'))) falha('ref: não sugeriu eq:tri');
let t4 = cabeca + '\\begin{equaton}\na=b\n\\end{equaton}\n\\end{document}\n', d4 = um(t4, 'ambiente-desconhecido');
if (!V.aplica(t4, d4.sug[0].edits).includes('\\end{equation}')) falha('ambiente: o \\end não foi renomeado junto');

/* ---- erros bobos de digitação: \\ fora de lugar, ( ) sem par, expoente duplo, % e \ soltos ---- */
const doc = c => cabeca + c + '\n\\end{document}\n', cods = t => V.verifica(t).map(d => d.codigo);
const deve = (nome, t, c) => { if (!cods(t).includes(c)) falha(nome + ': não achou ' + c + ' (achou ' + cods(t).join(',') + ')'); };
const nao = (nome, t) => { const r = V.verifica(t); if (r.length) falha(nome + ': acusou ' + r.map(d => d.codigo + '@' + d.linha).join(' ')); };
deve('\\\\ em equation', doc('\\begin{equation}\na = b \\\\ c = d\n\\end{equation}'), 'quebra-em-formula');
deve('\\\\ em $$', doc('$$ a = b \\\\ c = d $$'), 'quebra-em-formula');
deve('\\\\ em \\[ \\]', doc('\\[ a = b \\\\ c = d \\]'), 'quebra-em-formula');
deve('\\\\ no começo do parágrafo', doc('Texto.\n\n\\\\ Outro parágrafo.'), 'quebra-sem-linha');
deve('\\\\ no preâmbulo', '\\documentclass{article}\n\\\\\n\\begin{document}\nx\n\\end{document}\n', 'quebra-no-preambulo');
deve('\\\\ no fim do parágrafo', doc('Texto acabando assim\\\\\n\nOutro.'), 'quebra-no-fim');
deve('\\\\[ intervalo', doc('\\begin{align}\na &= b \\\\\n[0,1] &= c\n\\end{align}'), 'quebra-colchete');
deve('( sem )', doc('$f(x = (a+b)$'), 'parentese-aberto');
deve(') sobrando', doc('$f(x)) + 1$'), 'parentese-sobrando');
deve('expoente duplo', doc('$x^2^3$'), 'script-duplo');
deve('índice duplo', doc('$a_{i}_{j}$'), 'script-duplo');
deve('^ e _ misturados com repetição', doc('$a^b_c^d$'), 'script-duplo');
deve('% com texto depois', doc('Desconto de 20% para todos.'), 'percentual-comentario');
deve('\\ no fim da linha', doc('Texto\\\nseguinte'), 'barra-no-fim');
nao('\\\\ legítimos', doc('\\begin{align}\na &= b \\\\[2pt]\n  &= c\n\\end{align}\n\\begin{equation}\\begin{aligned} a &= b \\\\ &= c \\end{aligned}\\end{equation}\n\\begin{center}\\begin{tabular}{cc} a & b \\\\ c & d \\end{tabular}\\end{center}\nLinha um\\\\\nlinha dois.\n$\\begin{cases} a & b \\\\ c & d \\end{cases}$\n\\[ \\substack{a \\\\ b} \\]'));
nao('parênteses e scripts legítimos', doc('$x_1^2 + a_{i}^{j} + \\sum_{i=1}^{n} \\int_a^b f(x)\\,dx + [a,b) + (a,b] + \\left(\\frac12\\right.$ e $(1+x)^2_3$, $x^{2}{}^{3}$ e $f\'(x)$ e 20\\% e 20 % comentário\n'));
{ const t = doc('$f(x = (a+b)$'), d = um(t, 'parentese-aberto'); if (!V.aplica(t, d.sug[0].edits).includes('(a+b))$')) falha('parêntese: sugestão não fechou'); }
{ const t = doc('Desconto de 20% para todos.'), d = um(t, 'percentual-comentario'); if (!V.aplica(t, d.sug[0].edits).includes('20\\% para')) falha('percentual: sugestão'); }
{ const t = doc('\\begin{align}\na &= b \\\\\n[0,1] &= c\n\\end{align}'), d = um(t, 'quebra-colchete'); if (!V.aplica(t, d.sug[0].edits).includes('\\\\\n{}[0,1]')) falha('quebra-colchete: sugestão'); }

/* ---- desempenho ---- */
const ex = validos['exemplo.tex'], grande = ex.repeat(70); const t0 = Date.now(); V.verifica(grande); const ms = Date.now() - t0; console.log(`grande: ${(grande.length / 1024) | 0} KB em ${ms} ms`); if (ms > 1500) falha('lento');

/* ---- documentos de exemplo da pasta exemplos/ (e modelos/): válidos não podem acusar erro ---- */
function* tex(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) yield* tex(p); else if (/\.tex$/.test(e.name)) yield p; } }
for (const f of tex(path.join(__dirname, '..', 'exemplos'))) {
  const r = V.verifica(fs.readFileSync(f, 'utf8')), erros = r.filter(d => d.nivel === 'erro');
  if (erros.length && !/erro/i.test(path.basename(f))) falha(path.basename(f) + ': ' + erros.map(d => `${d.codigo}@${d.linha}`).join(' '));
}
console.log(ok ? 'verificador: tudo ok' : 'verificador: COM FALHAS'); process.exit(ok ? 0 : 1);
