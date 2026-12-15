const fs = require('fs'), path = require('path');
const P = require('../app/web/parser.js');
const raiz = process.argv[2];
function* andar(d, prof = 0) {
  let es; try { es = fs.readdirSync(d, { withFileTypes: true }); } catch (e) { return; }
  for (const e of es) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) { if (!/node_modules|\.git|ambiente|vendor/.test(e.name) && prof < 7) yield* andar(p, prof + 1); }
    else if (/\.tex$/i.test(e.name)) yield p;
  }
}
let n = 0, ruins = 0, tot = {}, lentos = [];
for (const f of andar(raiz)) {
  let t; try { t = fs.readFileSync(f); } catch (e) { continue; }
  let s = t.toString('utf8'); if (s.includes('�')) s = t.toString('latin1');
  const t0 = Date.now();
  let doc; try { doc = P.parse(s); } catch (e) { console.log('ERRO', f, e.message); ruins++; continue; }
  const ms = Date.now() - t0; if (ms > 300) lentos.push([f, ms]);
  const volta = P.serializar(doc);
  n++;
  if (volta !== s) { ruins++; let i = 0; while (volta[i] === s[i]) i++; console.log('DIFERE', f, 'em', i, JSON.stringify(s.slice(i - 20, i + 30))); }
  for (const b of doc.blocos) tot[b.kind] = (tot[b.kind] || 0) + 1;
}
console.log({ arquivos: n, ruins, tot }); if (lentos.length) console.log('lentos', lentos);
