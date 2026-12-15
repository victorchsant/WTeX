const katex = require('../app/web/vendor/katex/katex.min.js');
const cats = require('../app/web/simbolos.js');
const macros = { '\\bm': '\\boldsymbol{#1}', '\\mathbbm': '\\mathbb{#1}', '\\mathscr': '\\mathcal{#1}' };
let total = 0; const ruins = [];
for (const c of cats) {
  for (const s of c.s) {
    total++;
    const desenha = d => katex.renderToString(s, { throwOnError: true, strict: 'ignore', displayMode: d, macros: Object.assign({}, macros) });
    try { try { desenha(false); } catch (e1) { desenha(true); } }          // como no programa: o que só existe em destaque é desenhado em destaque
    catch (e) { ruins.push(c.n + ' | ' + s + ' -> ' + e.message.slice(0, 70)); }
  }
}
console.log('total', total, 'falhas', ruins.length);
console.log(ruins.join('\n'));
