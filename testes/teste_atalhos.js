// node testes/teste_atalhos.js — funções puras dos atalhos (comentar/descomentar linhas, \textbf/\textit, nome da combinação)
const A = require('../app/web/atalhos.js');
let ok = true; const falha = m => { ok = false; console.log('FALHOU:', m); };
const aplica = (v, r) => v.slice(0, r.a) + r.novo + v.slice(r.b);

let v = 'um\n  dois\n\ntres\nquatro';
let r = A.comentaLinhas(v, 4, 14, true);          // seleção cobre "dois", linha em branco e "tres"
if (aplica(v, r) !== 'um\n%   dois\n\n% tres\nquatro') falha('comentar várias linhas: ' + JSON.stringify(aplica(v, r)));
const c = aplica(v, r), s = c.indexOf('%   dois');
r = A.comentaLinhas(c, s, c.indexOf('tres') + 1, false);
if (aplica(c, r) !== 'um\n  dois\n\ntres\nquatro') falha('descomentar: ' + JSON.stringify(aplica(c, r)));
r = A.comentaLinhas('a\nb\n', 0, 4, true); if (aplica('a\nb\n', r) !== '% a\n% b\n') falha('seleção que termina no começo da linha seguinte não inclui essa linha: ' + JSON.stringify(aplica('a\nb\n', r)));
r = A.comentaLinhas('texto \\% fica', 0, 3, false); if (r.novo !== 'texto \\% fica') falha('\\% não é comentário');
r = A.comentaLinhas('x', 0, 0, true); if (aplica('x', r) !== '% x') falha('cursor sem seleção comenta a linha');
r = A.comentaLinhas('%% dois', 0, 0, false); if (aplica('%% dois', r) !== '% dois') falha('tira só um %');

// negrito / itálico
v = 'veja isto aqui';
r = A.envolve(v, 5, 9, 'textbf'); if (aplica(v, r) !== 'veja \\textbf{isto} aqui' || r.selA !== 8 || r.selB !== 12) falha('envolve: ' + JSON.stringify(r));
const w = aplica(v, r);
r = A.envolve(w, 13, 17, 'textbf'); if (aplica(w, r) !== v) falha('desembrulhar com a seleção dentro das chaves: ' + JSON.stringify(aplica(w, r)));
r = A.envolve(w, 5, w.indexOf('}') + 1, 'textbf'); if (aplica(w, r) !== v) falha('desembrulhar com a seleção no comando todo');
r = A.envolve('ab', 1, 1, 'textit'); if (aplica('ab', r) !== 'a\\textit{}b' || r.selA !== 8) falha('sem seleção: cursor dentro das chaves ' + JSON.stringify(r));
r = A.envolve('$x$', 1, 2, 'mathbf'); if (aplica('$x$', r) !== '$\\mathbf{x}$') falha('mathbf');
r = A.envolve(w, 13, 17, 'textit'); if (aplica(w, r) !== 'veja \\textbf{\\textit{isto}} aqui') falha('itálico dentro do negrito: ' + JSON.stringify(aplica(w, r)));

// combinação de teclas
const ev = (k, o) => Object.assign({ key: k, ctrlKey: false, shiftKey: false, altKey: false, metaKey: false }, o);
if (A.combo(ev('t', { ctrlKey: true })) !== 'Ctrl+T' || A.combo(ev('U', { ctrlKey: true, shiftKey: true })) !== 'Ctrl+Shift+U' || A.combo(ev('F5')) !== 'F5' || A.combo(ev('Control', { ctrlKey: true })) !== null || A.combo(ev('b', { metaKey: true })) !== 'Ctrl+B') falha('combo');
if (A.ACOES.slice(0, 4).map(a => a.padrao).join() !== 'Ctrl+T,Ctrl+U,Ctrl+B,Ctrl+I') falha('padrões');
{
  const ev = (k, o) => Object.assign({ key: k, ctrlKey: false, altKey: false, shiftKey: false }, o);
  const m = {}; A.ACOES.forEach(a => { m[a.id] = a.padrao; });
  if (!A.casaMapa(m, ev('s', { ctrlKey: true }), 'salvar')) falha('casa Ctrl+S');
  if (A.casaMapa(m, ev('s', { ctrlKey: true, shiftKey: true }), 'salvar')) falha('Shift não deveria casar');
  if (!A.casaMapa(m, ev('s', { ctrlKey: true, shiftKey: true }), 'salvar', true)) falha('ignoraShift');
  if (!A.casaMapa(m, ev('F5'), 'compilar')) falha('F5');
  if (!A.casaMapa(m, ev('k', { ctrlKey: true, altKey: true }), 'conferir')) falha('Ctrl+Alt+K');
  if (A.casaMapa(Object.assign({}, m, { salvar: '' }), ev('s', { ctrlKey: true }), 'salvar')) falha('desligado');
  if (!A.sobrepoe('global', 'campo') || A.sobrepoe('fora', 'campo')) falha('sobrepoe');
  const ids = A.ACOES.map(a => a.id); if (new Set(ids).size !== ids.length) falha('ids repetidos');
  // padrões não podem conflitar entre si (escopos que se sobrepõem)
  A.ACOES.forEach(a => A.ACOES.forEach(b => { if (a.id < b.id && a.padrao === b.padrao && A.sobrepoe(a.escopo, b.escopo)) falha('conflito de padrão', a.id, b.id); }));
}
console.log(ok ? 'atalhos: tudo ok' : 'atalhos: COM FALHAS'); process.exit(ok ? 0 : 1);
