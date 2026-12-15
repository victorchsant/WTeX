// Estresse do organizador: textos grandes e casos feios (node testes/estresse_organizador.js)
const O = require('../app/web/organizador.js'); const fs = require('fs');
const ex = fs.readFileSync(__dirname + '/../exemplos/exemplo.tex', 'utf8');
const corpo = ex.slice(ex.indexOf('\\begin{document}'), ex.indexOf('\\end{document}'));
const casos = {
  'exemplo x70 (320 KB)': ex.repeat(70),
  'corpo x400': '\\documentclass{article}\n\\begin{document}\n' + corpo.repeat(400) + '\\end{document}\n',
  'linha gigante (2 MB, sem \\n)': 'palavra   '.repeat(200000),
  'um milhão de linhas curtas': 'a  b\n'.repeat(1000000),
  'verbatim sem fim': '\\begin{verbatim}\n' + 'x  y\n'.repeat(100000),
  'begin sem end x50000': '\\begin{itemize}\n\\item a   b\n'.repeat(50000),
  'end sem begin x50000': '\\end{itemize}\n  \\item a\n'.repeat(50000),
  'chaves abertas sem fim': '\\newcommand{\\a}{\n' + 'texto {  ainda\n'.repeat(50000),
  '$$ soltos': '$$  a  \n'.repeat(80000),
  'cifrões e porcentagens': '$ a % b \\% c $$ d \\$ e\n'.repeat(60000),
  'tudo em uma linha com 20000 begin': '\\begin{a}'.repeat(20000) + '\\end{a}'.repeat(20000) + '\n',
  'CRLF grande': ('\\begin{theorem}\r\n  texto   aqui  \r\n\\end{theorem}\r\n\r\n\r\n').repeat(60000),
  'tabs e espaços': ('\t\t  \\item   x\t\ty   \n').repeat(100000),
};
const LIMITE = 4000;          // serve para pegar travamento (tempo que dispara); este computador ocupado leva até ~2 s nos casos maiores
let lento = false;
for (const [nome, t] of Object.entries(casos)) {
  let r, erro = '', ms = Infinity;
  for (let vez = 0; vez < 3 && ms > LIMITE && !erro; vez++) {          // o tempo varia com o que mais o computador está fazendo: vale a melhor de até 3 medidas
    const t0 = Date.now(); try { r = O.organiza(t); } catch (e) { erro = ' ERRO ' + e.message; }
    ms = Math.min(ms, Date.now() - t0);
  }
  let idem = '';
  if (r !== undefined && ms < 5000) { const r2 = O.organiza(r); idem = r2 === r ? ' idempotente' : ' NÃO-IDEMPOTENTE'; }
  console.log(`${nome}: ${(t.length / 1024) | 0} KB -> ${ms} ms${erro}${idem}`);
  if (ms > LIMITE || erro) { lento = true; console.log(`FALHOU: ${nome} (${ms} ms${erro})`); }
}
process.exit(lento ? 1 : 0);
