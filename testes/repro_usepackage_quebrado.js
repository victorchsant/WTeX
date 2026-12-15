// Reproduz: \usepackage[...] seguido de {pacote} na linha de baixo (inventado)
const fs = require('fs'), path = require('path'), vm = require('vm');
const web = path.join(__dirname, '..', 'app', 'web');
const ctx = { window: {}, console };
ctx.window = ctx; ctx.self = ctx;
vm.createContext(ctx);
for (const f of ['parser.js', 'organizador.js']) {
  try { vm.runInContext(fs.readFileSync(path.join(web, f), 'utf8'), ctx, { filename: f }); } catch (e) { console.log('erro ao carregar', f, e.message); }
}
const P = ctx.TexParser, O = ctx.TexOrg;
console.log('P:', !!P, 'O:', !!O, O && Object.keys(O));
const casos = {
  a_lin: '\\documentclass{article}\n\\usepackage[lmargin=2cm,rmargin=2cm]\n{geometry}\n\\begin{document}\nOi\n\\end{document}\n',
  b_pct: '\\documentclass{article}\n\\usepackage[lmargin=2cm,\n  rmargin=2cm]{geometry}\n\n\\usepackage[utf8]{inputenc}\n\\begin{document}\nOi\n\\end{document}\n',
  c_vazia: '\\documentclass{article}\n\\usepackage[lmargin=2cm,rmargin=2cm]%\n{geometry}\n\\begin{document}\nOi\n\\end{document}\n',
};
for (const [k, t] of Object.entries(casos)) {
  let s = t;
  try { s = P.serializar(P.parse(t)); } catch (e) { console.log(k, 'parse/serializar falhou', e.message); }
  console.log(k, 'roundtrip identico:', s === t);
  if (s !== t) console.log(JSON.stringify(s));
  if (O && O.organiza) {
    try { const o = O.organiza(t); console.log(k, 'organiza:', JSON.stringify(typeof o === 'string' ? o : o.texto)); } catch (e) { console.log(k, 'organiza falhou', e.message); }
  }
}
