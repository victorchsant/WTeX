// node testes/teste_aviso_bloco.js — o aviso tem de cair no bloco onde está o problema (mesma conta de problemas.js: marcaBlocos)
const P = require('../app/web/parser.js'), V = require('../app/web/verifica.js');
const casos = {
  lf: '\\documentclass{article}\n\\begin{document}\n\\section{A}\n\\label{sa}\n\nPrimeiro \\ref{sa}.\n\nSegundo com \\ref{nao} aqui.\n\nTerceiro.\n\\end{document}\n',
};
casos.crlf = casos.lf.replace(/\n/g, '\r\n');
let ok = true;
for (const nome in casos) {
  const doc = P.parse(casos[nome]); P.numerar(doc);
  const t = P.serializar(doc), tn = t.replace(/\r\n/g, '\n');
  let pos = doc.pre.length + doc.lead.length; const ini = []; doc.blocos.forEach(b => { ini.push(pos); pos += b.src.length + b.ws.length; });
  V.verifica(tn).forEach(d => {
    let k = 0; while (k + 1 < ini.length && ini[k + 1] <= d.ini) k++;
    const b = doc.blocos[k], txt = tn.slice(d.ini, d.ini + 12);
    const dentro = b.src.includes('nao');
    console.log(nome, d.codigo, JSON.stringify(txt), '-> bloco', k, JSON.stringify(b.src.slice(0, 25)), dentro ? 'ok' : 'ERRADO');
    if (!dentro) ok = false;
  });
}
console.log(ok ? 'ok' : 'FALHOU'); process.exit(ok ? 0 : 1);
