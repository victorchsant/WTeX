/* organizador de referências: nomes, formatos, ordem e repetidas */
const B = require('../app/web/bibref.js');
let falhas = 0;
const confere = (c, n, x) => { if (!c) falhas++; console.log((c ? 'ok    ' : 'FALHA ') + n + (c ? '' : '  ' + JSON.stringify(x))); };
const nomes = t => { const p = B.separa(t); return p ? p.autores.map(a => a.sobrenome + '|' + a.nomes).join(';') : null; };
const casos = [
  ['J. A. Silva, \\emph{Um título longo}, Rev. 5 (2001).', 'Silva|J. A.'],
  ['J.~Silva and M. de Souza, \\textit{Outro título}, 1999.', 'Silva|J.;Souza|M. de'],
  ['Silva, J. A.; Souza, M. Título do livro. Editora, 2000.', 'Silva|J. A.;Souza|M.'],
  ['SILVA, J. A. Título do artigo. Revista, v. 2, 1990.', 'Silva|J. A.'],
  ['João Silva, Maria Souza, and Pedro Alves, ``A title of a paper\'\', J. Test (2002).', 'Silva|João;Souza|Maria;Alves|Pedro'],
  ['B. Green and T. Tao, The primes contain long progressions, Ann. of Math. 167 (2008).', 'Green|B.;Tao|T.'],
  ['J.-R. Chen, On the representation of a large even integer, Sci. Sinica 16 (1973).', 'Chen|J.-R.'],
  ['P. Erd\\H{o}s and P. Turán, On some sequences of integers, 1936.', 'Erdős|P.;Turán|P.'],
  ['The LaTeX Project, Documentation, 2020.', null],
  ['Organização das Nações Unidas. Relatório anual. 2020.', null],
];
casos.forEach(([t, e]) => confere(nomes(t) === e, 'autores: ' + t.slice(0, 45), nomes(t)));
const t = 'J. A. Silva and M. Souza, \\emph{Um título longo}, Rev. 5 (2001), 1--10.';
confere(B.renomeia(t, 'sobrenome') === 'Silva, J. A.; Souza, M. \\emph{Um título longo}, Rev. 5 (2001), 1--10.', 'sobrenome antes', B.renomeia(t, 'sobrenome'));
confere(B.renomeia(t, 'abnt').startsWith('SILVA, J. A.; SOUZA, M. \\emph{'), 'ABNT', B.renomeia(t, 'abnt'));
confere(B.renomeia(B.renomeia(t, 'sobrenome'), 'ams') === t, 'ida e volta dá o original', B.renomeia(B.renomeia(t, 'sobrenome'), 'ams'));
confere(B.renomeia('João Carlos Silva, Título de um artigo bom, 2001.', 'sobrenome', true) === 'Silva, J. C. Título de um artigo bom, 2001.', 'abreviar', B.renomeia('João Carlos Silva, Título de um artigo bom, 2001.', 'sobrenome', true));
const d = { nomes: [['Green', 'Ben'], ['Tao', 'Terence']], titulo: 'The primes & progressions', revista: 'Annals of Mathematics', volume: '167', numero: '2', paginas: '481-547', ano: '2008', doi: '10.4007/annals.2008.167.481' };
['sobrenome', 'abnt', 'ams', 'apa'].forEach(e => console.log('     ' + e + ': ' + B.monta(d, e, true)));
confere(B.monta(d, 'abnt', true).startsWith('GREEN, B.; TAO, T. The primes \\& progressions. \\textbf{Annals of Mathematics}, v.~167, n.~2, p.~481--547, 2008.'), 'montagem ABNT', B.monta(d, 'abnt', true));
const doc = 'Texto \\cite{b} e \\cite[p.~2]{a,c}.\n\\begin{thebibliography}{9}\n\\bibitem{a} Z. Zeta, Título de uma obra qualquer, 2000.\n\\bibitem{b} A. Alfa, Título de outra obra diferente, 2001.\n\\bibitem[X]{c} M. Meio, Título de mais uma obra aqui, 2002.\n\\bibitem{d} Z. Zeta, Título de uma obra qualquer, 2000.\n\\end{thebibliography}\nfim';
const l = B.lista(doc);
confere(l.itens.length === 4 && l.itens[2].rot === 'X', 'lê a lista', l.itens);
confere(B.ordena(l.itens, 'alfa').map(i => i.chave).join('') === 'bcad', 'ordem alfabética', B.ordena(l.itens, 'alfa').map(i => i.chave));
confere(B.ordena(l.itens, 'citacao', doc).map(i => i.chave).join('') === 'bacd', 'ordem de citação', B.ordena(l.itens, 'citacao', doc).map(i => i.chave));
confere(B.repetidas(l.itens).get('d') === 'a', 'acha a repetida', [...B.repetidas(l.itens)]);
const novo = B.escreveLista(doc, B.ordena(l.itens, 'alfa').slice(0, 3));
confere(novo.startsWith('Texto') && novo.endsWith('\\end{thebibliography}\nfim') && novo.indexOf('{b}') < novo.indexOf('{a}') && novo.includes('\\bibitem[X]{c}'), 'reescreve só a lista', novo);
const av = (texto, chave) => B.confere([{ chave: chave || 'x', texto }]).map(a => a.msg).join(' | ');
confere(av('B. Green and T. Tao, \\emph{The primes contain long progressions}, Ann. of Math. 167 (2008).') === '', 'aviso: entrada boa, mesmo sem número e páginas', av('B. Green and T. Tao, \\emph{The primes contain long progressions}, Ann. of Math. 167 (2008).'));
confere(av('J. Silva, \\emph{Um título qualquer de obra}, Revista.').includes('Sem ano'), 'aviso: sem ano');
confere(av('J. Silva, \\emph{Um título qualquer de obra}, 2001.').includes('onde saiu'), 'aviso: onde achar', av('J. Silva, \\emph{Um título qualquer de obra}, 2001.'));
confere(av('J. Silva, Um título qualquer, preprint, 2020.') === '', 'aviso: preprint com ano basta (DOI e link não são obrigatórios)', av('J. Silva, Um título qualquer, preprint, 2020.'));
const pre = 'I. Assani, \\emph{Pointwise convergence of averages}, preprint.';
const achado = { nomes: [['Assani', 'Idris']], titulo: 'Pointwise convergence of averages', revista: 'J. Anal. Math.', volume: '110', paginas: '241-269', ano: '2010', doi: '10.1007/x' };
const sg = B.sugestoes(pre, achado, 'sobrenome');
confere(sg.notas[0].startsWith('Já foi publicado') && sg.completa.includes('J. Anal. Math.') && sg.doi.endsWith('\\url{https://doi.org/10.1007/x}'), 'sugestão: preprint já publicado', sg);
const boa = B.sugestoes('B. Green and T. Tao, \\emph{The primes}, Annals of Mathematics 167 (2008), 481--547, \\url{https://doi.org/10.4007/y}.', { nomes: [['Green', 'B']], titulo: 'The primes', revista: 'Annals of Mathematics', volume: '167', paginas: '481-547', ano: '2008', doi: '10.4007/y' }, 'sobrenome');
confere(!boa.notas.length, 'sugestão: entrada completa não recebe nada', boa);
confere(!B.sugestoes('B. Green, \\emph{The primes}, Ann. of Math. (2008).', { nomes: [['Green', 'B']], titulo: 'The primes', revista: '', ano: '2004' }, 'sobrenome').notas.length, 'sugestão: preprint antigo não contradiz a publicada');
confere(av('J. Silva, Um título qualquer, preprint arXiv:2101.00001, 2021.') === '', 'aviso: preprint com arXiv é suficiente');
confere(av('J. Silva & M. Souza, Um título qualquer, Rev. 2001.').includes('&'), 'aviso: & sem barra');
confere(av('J. Silva, Ganho de 50% em testes, Rev. 2001.').includes('%'), 'aviso: % sem barra');
confere(av('J. Silva, Título, Rev. 2001, \\url{http://a.org/x_y%20}.') === '', 'aviso: endereço em \\url não incomoda', av('J. Silva, Título, Rev. 2001, \\url{http://a.org/x_y%20}.'));
confere(B.confere([{ chave: 'a', texto: 'A. Um, Primeiro título longo, Rev. 2000.' }, { chave: 'a', texto: 'B. Dois, Outro título diferente, Rev. 2001.' }]).some(a => a.msg.includes('Chave repetida')), 'aviso: chave repetida');
const bb = B.confereBib({ k: { tipo: 'article', campos: { author: 'A', title: 'T', year: '2000' } }, z: { tipo: 'book', campos: {} } }, ['k']);
confere(bb.length === 1 && bb[0].msg.includes('revista'), 'aviso: .bib só confere o que é citado', bb);
const ordem = l => B.ordena(l.map(([chave, texto]) => ({ chave, texto })), 'alfa').map(i => i.chave).join(' ');
const O = [['z', 'J. Zeta, Último de todos, 2000.'], ['rh', 'G. De Rham, Variedades diferenciáveis, 1955.'], ['w', 'B. L. van der Waerden, Álgebra moderna, 1930.'], ['er', 'P. Erd\\H{o}s, Sobre conjuntos, 1950.'],
  ['gt2', 'B. Green and T. Tao, Segundo trabalho juntos, 2010.'], ['g', 'B. Green, Trabalho sozinho, 2015.'], ['gt1', 'B. Green and T. Tao, Primeiro trabalho juntos, 2008.'], ['ga', 'A. Green, Outro Green, 2001.'], ['s', 'M. de Souza, Trabalho de Souza, 2000.'], ['o', 'O Manual Geral, edição única, 2001.']];
confere(ordem(O) === 'rh er ga g gt1 gt2 o s w z', 'alfabética: partículas, acentos, iniciais, coautores e ano', ordem(O));
confere(B.renomeia('M. de Souza, Um título de artigo, 2000.', 'abnt') === 'SOUZA, M. de. Um título de artigo, 2000.', 'partícula portuguesa vai com o nome', B.renomeia('M. de Souza, Um título de artigo, 2000.', 'abnt'));
confere(B.renomeia("P. Erd\\H{o}s, Sobre o conjunto de \\'indices, 1950.", 'sobrenome') === "Erdős, P. Sobre o conjunto de \\'indices, 1950.", 'acento no nome é reconhecido; o resto fica igual', B.renomeia("P. Erd\\H{o}s, Sobre o conjunto de \\'indices, 1950.", 'sobrenome'));
confere(!B.podeTrocar('B. Green, \\emph{The primes}, Ann. of Math. 167 (2008).', { revista: '' }), 'preprint não substitui o publicado');
confere(B.podeTrocar('B. Green, \\emph{The primes}, preprint.', { revista: '' }) && B.podeTrocar('x, Ann. 2008', { revista: 'Ann.' }), 'troca quando não perde nada');
console.log('falhas:', falhas);
process.exit(falhas ? 1 : 0);
