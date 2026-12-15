// node testes/teste_visual_preserva.js — gravar no Visual não pode mexer no que não foi editado (linhas em branco, recuo, CRLF, comentários),
// e o que se digita fora do ambiente de uma fórmula de várias linhas não pode sumir
global.window = { TexParser: require('../app/web/parser.js'), TexRender: {} };
require('../app/web/rico.js');
const R = global.window.TexRico;
let falhas = 0, total = 0;
const t = (nome, saiu, esperado) => { total++; if (saiu !== esperado) { falhas++; console.log('FALHOU:', nome, '\n   saiu     ', JSON.stringify(saiu), '\n   esperado ', JSON.stringify(esperado)); } };

// orig: como está no arquivo; base: o que o editor grava sem edição (perde linhas em branco e muda o recuo)
const orig = 'Primeiro texto.\n\n\\begin{equation}\n    a=b\n\\end{equation}\n\nDepois da conta, segue.\n\\begin{itemize}\n\\item um;\n\\item dois.\n\\end{itemize}\n\nFim da prova.';
const base = 'Primeiro texto.\n\\begin{equation}\n  a=b\n\\end{equation}\nDepois da conta, segue.\n\\begin{itemize}\n  \\item um;\n  \\item dois.\n\\end{itemize}\nFim da prova.';
const muda = (a, b) => { if (!base.includes(a)) throw new Error('trecho fora da base: ' + a); return base.replace(a, b); };
const noOrig = (a, b) => orig.replace(a, b);
t('sem edição: volta o original', R.preservaEspacos(orig, base, base), orig);
t('palavra trocada', R.preservaEspacos(orig, base, muda('segue', 'vale')), noOrig('segue', 'vale'));
t('texto no começo do parágrafo depois da equação', R.preservaEspacos(orig, base, muda('Depois da', 'Logo, depois da')), noOrig('Depois da', 'Logo, depois da'));
t('palavra inserida no começo', R.preservaEspacos(orig, base, muda('Fim', 'Isto é o Fim')), noOrig('Fim', 'Isto é o Fim'));
t('apagar a primeira palavra de um parágrafo', R.preservaEspacos(orig, base, muda('Depois da', 'da')), noOrig('Depois da', 'da'));
t('acrescentar no fim de um parágrafo', R.preservaEspacos(orig, base, muda('Primeiro texto.', 'Primeiro texto. Mais.')), noOrig('Primeiro texto.', 'Primeiro texto. Mais.'));
t('acrescentar no fim de tudo', R.preservaEspacos(orig, base, base + ' Acabou.'), orig + ' Acabou.');
t('parágrafo novo (Enter)', R.preservaEspacos(orig, base, muda('conta, segue.', 'conta,\n\nsegue.')), noOrig('conta, segue.', 'conta,\n\nsegue.'));
t('conta alterada', R.preservaEspacos(orig, base, muda('a=b', 'a=b+7')), noOrig('a=b', 'a=b+7'));
t('item alterado mantém o recuo original', R.preservaEspacos(orig, base, muda('dois.', 'dois e três.')), noOrig('dois.', 'dois e três.'));
t('item novo', R.preservaEspacos(orig, base, muda('  \\item dois.', '  \\item dois;\n  \\item tres.')).includes('\\end{itemize}\n\nFim') ? 'ok' : 'perdeu', 'ok');
t('duas mudanças distantes', R.preservaEspacos(orig, base, muda('Primeiro', 'Um').replace('Fim', 'Final')), noOrig('Primeiro', 'Um').replace('Fim', 'Final'));
const crlf = orig.replace(/\n/g, '\r\n');
t('arquivo CRLF continua CRLF', R.preservaEspacos(crlf, base, muda('conta, segue.', 'conta,\n\nsegue.')), noOrig('conta, segue.', 'conta,\n\nsegue.').replace(/\n/g, '\r\n'));
const comO = 'antes % nota\n\ndepois', comB = 'antes % nota\ndepois';
t('comentário não engole o texto', R.preservaEspacos(comO, comB, 'antes % nota\ndepois mais'), 'antes % nota\n\ndepois mais');
t('base sem correspondência: grava o do editor', R.preservaEspacos('a b', 'a c', 'a d'), 'a d');
// textos grandes e mudanças grandes: rápido e sem perder conteúdo
const grande = Array.from({ length: 600 }, (_, k) => 'Linha ' + k + ' com texto.\n\n\\[ x_{' + k + '} \\]').join('\n\n'), gBase = grande.replace(/\n\n/g, '\n');
let ini = Date.now(); const g1 = R.preservaEspacos(grande, gBase, gBase.replace('Linha 10 ', 'Linha dez ').replace('Linha 590 ', 'Linha final '));
t('documento grande com duas mudanças', g1, grande.replace('Linha 10 ', 'Linha dez ').replace('Linha 590 ', 'Linha final '));
const trocaTudo = Array.from({ length: 700 }, (_, k) => 'OUTRA ' + k * 7).join('\n');
const g2 = R.preservaEspacos(grande, gBase, trocaTudo);
t('troca quase total: conteúdo do editor', g2.replace(/\s+/g, ''), trocaTudo.replace(/\s+/g, ''));
const ms = Date.now() - ini; if (ms > 3000) { falhas++; console.log('FALHOU: lento', ms); }

// várias linhas: o que fica fora do ambiente do campo não some
const mu = R.eqMulti('\\begin{align}\n  u &= 1 \\label{eq:u} \\\\\n  v &= 2\n\\end{align}');
const mf = R.mfDeMulti(mu);
t('campo sem mudança: código idêntico', R.serializaMulti(mu, mf, true), mu.codigo);
const tem = (nome, s, ...partes) => t(nome, partes.every(x => s.includes(x)) ? 'ok' : s, 'ok');
tem('digitado depois do fim (End)', R.serializaMulti(mu, mf + '+7', true), 'v &= 2 +7', '\\label{eq:u}');
tem('digitado antes do começo', R.serializaMulti(mu, 'w=' + mf, true), 'w= u &= 1');
tem('linha nova depois do fim', R.serializaMulti(mu, mf + '\\\\ t&=3', true), 'v &= 2 \\\\', 't&=3');
tem('ambiente apagado', R.serializaMulti(mu, 'z=0', true), 'z=0');
tem('ambiente interno igual', R.serializaMulti(mu, '\\begin{aligned}u &= \\begin{aligned}a\\\\b\\end{aligned} \\\\ v &= 2\\end{aligned}+9', true), '\\begin{aligned}a\\\\b\\end{aligned}', 'v &= 2 +9');

console.log('visual preserva: ' + total + ' caso(s), ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
