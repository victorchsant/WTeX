const fs = require('fs');
const PP = require('../app/web/preambulo.js');
const PA = require('../app/web/parser.js');
const texto = fs.readFileSync(__dirname + '/../exemplos/exemplo.tex', 'utf8');
const doc = PA.parse(texto);
const pre = doc.pre;
let ok = 0, falhas = 0;
const t = (nome, cond) => { if (cond) ok++; else { falhas++; console.log('FALHOU:', nome); } };

const m = PP.ler(pre);
t('classe lida', m.classe === 'article' && m.tamanho === '12pt');
t('idioma lido', m.idioma === 'brazil');
t('titulo/autor', /Sequências/.test(m.titulo) && /Autor/.test(m.autor));
t('pacotes', m.pacotes.amsmath && m.pacotes.tikz && m.pacotes.hyperref && !m.pacotes.graphicx);
t('eqSecao', m.eqSecao === true);
t('teoremas', m.teoremas.length >= 6 && m.teoremas[0].nome === 'teorema' && m.teoremas[1].compartilha === 'teorema' && m.teoremas[0].dentro === 'section');

// mudar classe/tamanho
let p2 = PP.aplicar(pre, Object.assign({}, m, { classe: 'report', tamanho: '11pt', papel: 'a4paper' }));
t('documentclass novo', /\\documentclass\[11pt,a4paper\]\{report\}/.test(p2));
// ligar graphicx, desligar tikz
p2 = PP.aplicar(pre, Object.assign({}, m, { pacotes: Object.assign({}, m.pacotes, { graphicx: true, tikz: false }) }));
t('graphicx ligado', PP.temPacote(p2, 'graphicx')); t('tikz desligado', !PP.temPacote(p2, 'tikz') && !/usepackage\{tikz\}/.test(p2));
t('begin{document} intacto', p2.trimEnd().endsWith('\\begin{document}'));
// idempotência: aplicar o mesmo estado não muda a semântica (relido igual)
const m3 = PP.ler(PP.aplicar(pre, m));
t('idempotente', JSON.stringify(m3) === JSON.stringify(m));
// margens e espaçamento
p2 = PP.aplicar(pre, Object.assign({}, m, { margem: 2.5, espaco: '1.5' }));
t('geometry', /\\usepackage\[margin=2\.5cm\]\{geometry\}/.test(p2)); t('setspace', /\\onehalfspacing/.test(p2) && PP.temPacote(p2, 'setspace'));
const m4 = PP.ler(p2); t('margem relida', m4.margem === 2.5 && m4.espaco === '1.5');
p2 = PP.aplicar(p2, Object.assign({}, m4, { margem: null, espaco: 'simples' })); t('margens removidas', !PP.temPacote(p2, 'geometry') && !/onehalfspacing/.test(p2));
// título/autor/data
p2 = PP.aplicar(pre, Object.assign({}, m, { titulo: 'Novo título', autor: 'Fulana', data: 'nenhuma' }));
t('title', /\\title\{Novo título\}/.test(p2)); t('author', /\\author\{Fulana\}/.test(p2)); t('date vazio', /\\date\{\}/.test(p2));
p2 = PP.aplicar(pre, Object.assign({}, m, { titulo: '', data: 'hoje' })); t('title removido', !/\\title\{/.test(p2)); t('date hoje', /\\date\{\\today\}/.test(p2));
// idioma
p2 = PP.aplicar(pre, Object.assign({}, m, { idioma: 'english' })); t('babel english', /\\usepackage\[english\]\{babel\}/.test(p2) && !/brazil/.test(p2));
p2 = PP.aplicar(pre, Object.assign({}, m, { idioma: '' })); t('sem babel', !PP.temPacote(p2, 'babel'));
// teoremas: reescrever com um novo
const lista = m.teoremas.concat([{ nome: 'axioma', titulo: 'Axioma', estilo: 'plain', estrela: false, compartilha: 'teorema', dentro: '' }]);
p2 = PP.aplicar(pre, Object.assign({}, m, { teoremas: lista }));
const m5 = PP.ler(p2);
t('axioma novo', m5.teoremas.some(x => x.nome === 'axioma' && x.compartilha === 'teorema'));
t('mesmos teoremas', m5.teoremas.length === lista.length && m5.teoremas.slice(0, m.teoremas.length).every((x, i) => x.nome === m.teoremas[i].nome && x.estilo === m.teoremas[i].estilo));
// remover todos os teoremas
p2 = PP.aplicar(pre, Object.assign({}, m, { teoremas: [] })); t('sem newtheorem', !/\\newtheorem/.test(p2) && !/\\theoremstyle/.test(p2));
// o documento inteiro continua válido após a mudança (parse + serialização idêntica)
const novo = PA.serializar(Object.assign(doc, { pre: PP.aplicar(pre, Object.assign({}, m, { classe: 'report' })) }));
const reparse = PA.parse(novo); t('reparse ok', PA.serializar(reparse) === novo && reparse.blocos.length === doc.blocos.length);
console.log(ok + ' ok, ' + falhas + ' falhas');
