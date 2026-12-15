// node testes/teste_gramatica_nomes.js — nomes próprios e siglas não são "erro de ortografia"; erro de digitação comum continua apontado
const G = require('../app/web/gramatica_tex.js');
const doc = String.raw`\documentclass{article}
\author{Joao Qwerty \\ {\small $^{1}$ Instituto Zzyx, Rua Nguem Alves}}
\title{A study}
\begin{document}
\maketitle
{\small $^{3}$ Zorvan Kell Institute of Mathematics and Applied Sciences (ZKIMAS), 8th Floor,} \\
{\small Building A, Zorvan Kell University, Quenta Wexel Street, Brandovia, Elsewhere.\vspace{1mm}}

We follow the ideas of Perelmann and of McKwan in this paper. Thsi is a typo. We use the methodd again.

Perelmann proved it. Teh result holds for every metrc.

\begin{itemize}
\item Speling matters here.
\end{itemize}

\begin{thebibliography}{9}
\bibitem{a} A. Xyzzy, Sur les varietes, 1999.
\end{thebibliography}
\end{document}`;
let falhas = 0, total = 0;
const casos = {          // palavra apontada pelo revisor -> deve continuar apontada?
  Qwerty: false, Zzyx: false, Nguem: false, '$^{3}$ Zorvan': false, ZKIMAS: false, 'Zorvan Kell': false, Quenta: false, Wexel: false, Brandovia: false,
  Perelmann: false, McKwan: false, Xyzzy: false, varietes: false,
  Thsi: true, methodd: true, Teh: true, metrc: true, Speling: true
};
for (const [trecho, fica] of Object.entries(casos)) {
  let ini = doc.indexOf(trecho), achou = 0;
  if (ini < 0) throw new Error('trecho fora do texto: ' + trecho);
  while (ini >= 0) {          // todas as ocorrências
    const r = G.filtraGlossario([{ ini, fim: ini + trecho.length, regra: 'MORFOLOGIK_RULE_EN_US' }], doc, new Set(), 'en-US');
    total++; achou++;
    if ((r.length === 1) !== fica) { falhas++; console.log('FALHOU:', trecho, '(ocorrência ' + achou + ')', fica ? 'deveria continuar apontada' : 'é nome: não deveria ser apontada'); }
    ini = doc.indexOf(trecho, ini + 1);
  }
}
const t = (nome, cond) => { total++; if (!cond) { falhas++; console.log('FALHOU:', nome); } };
const um = (w, regra, lg) => G.filtraGlossario([{ ini: doc.indexOf(w), fim: doc.indexOf(w) + w.length, regra }], doc, new Set(), lg).length;
t('apontamento que não é de ortografia fica, mesmo num nome', um('Perelmann', 'UPPERCASE_SENTENCE_START', 'en-US') === 1);
t('em alemão a maiúscula não basta para ser nome', um('Perelmann', 'GERMAN_SPELLER_RULE', 'de-DE') === 1);
t('sigla some também em alemão', um('ZKIMAS', 'GERMAN_SPELLER_RULE', 'de-DE') === 0);
console.log('nomes na gramática: ' + total + ' caso(s), ' + falhas + ' falha(s)');
process.exit(falhas ? 1 : 0);
