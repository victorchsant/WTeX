// node testes/teste_estilo_enunciados.js — troca de estilo dos enunciados: ida, volta, idempotência; --gera <pasta> grava um .tex por estilo para compilar
const E = require('../app/web/estilo_enunciados.js'), P = require('../app/web/parser.js'); const fs = require('fs'), path = require('path');
let ok = true; const falha = m => { ok = false; console.log('FALHOU:', m); };
const base = String.raw`\documentclass{article}
\usepackage{amsmath,amsthm}
\newtheorem{teorema}{Teorema}[section]
\newtheorem{lema}[teorema]{Lema}
\theoremstyle{definition}
\newtheorem{definicao}[teorema]{Definição}
\theoremstyle{remark}
\newtheorem*{observacao}{Observação}

\begin{document}
\section{Um}
\begin{teorema}\label{t:a} Se $x>0$ então $x^2>0$. \end{teorema}
\begin{definicao} Um número é \emph{positivo} se $x>0$. \end{definicao}
\begin{observacao} Nada a ver com zero. \end{observacao}
\end{document}
`;
const info = t => { const d = P.parse(t); return { d, pre: d.pre, cfg: d.cfg }; };
const txt = d => P.serializar(d);
let { d, cfg } = info(base);
if (E.detecta(d.pre) !== 'classico') falha('detecta: deveria ser clássico');
if (E.ambientes(cfg).map(x => x.nome).join() !== 'teorema,lema,definicao,observacao') falha('ambientes: ' + E.ambientes(cfg).map(x => x.nome));
const geradas = {};
for (const e of E.ESTILOS) {
  const pre = E.aplica(d.pre, e.id, cfg), novo = base.replace(d.pre, pre); geradas[e.id] = novo;
  const d2 = P.parse(novo);
  if (e.id === 'classico') { if (novo !== base) falha('clássico sobre clássico deveria manter o texto'); continue; }
  if (E.detecta(d2.pre) !== e.id) falha(e.id + ': não detectou de volta');
  if (d2.cfg.estiloEnun !== e.id) falha(e.id + ': o parser não leu cfg.estiloEnun');
  if (!/\\surroundwithmdframed\[[^\]]*\]\{lema\}/.test(pre) || !/\\surroundwithmdframed\[[^\]]*\]\{observacao\}/.test(pre)) falha(e.id + ': faltou um ambiente');
  if (pre.indexOf('% <<<') > pre.indexOf('\\begin{document}')) falha(e.id + ': bloco depois do \\begin{document}');
  if (Object.keys(d2.cfg.thm).filter(k => !d2.cfg.thm[k].padrao).join() !== 'teorema,lema,definicao,observacao') falha(e.id + ': mudou os \\newtheorem');
  if (txt(d2) !== novo) falha(e.id + ': o documento não volta ao mesmo texto');
  // trocar de novo substitui (não acumula) e voltar ao clássico devolve o original
  const trocado = E.aplica(pre, 'barra', d2.cfg); if ((trocado.match(/>>> WTeX/g) || []).length !== 1) falha(e.id + ' -> barra: acumulou blocos');
  if (E.aplica(pre, 'classico', d2.cfg).replace(/\s+/g, '') !== d.pre.replace(/\s+/g, '')) falha(e.id + ' -> clássico: sobrou lixo');
  if (E.aplica(pre, e.id, d2.cfg) !== pre) falha(e.id + ': aplicar o mesmo estilo duas vezes mudou o texto');
}
// exceção por tipo: só o lema em barra, o resto clássico; depois padrão caixa mantém a exceção; "todos" apaga as exceções
{ let pre = E.aplica(d.pre, 'barra', cfg, 'lema'), n1 = base.replace(d.pre, pre), d1 = P.parse(n1);
  if (E.detectaEnv(pre, 'lema') !== 'barra' || E.detectaEnv(pre, 'teorema') !== 'classico') falha('exceção: detectaEnv');
  if ((pre.match(/\\surroundwithmdframed/g) || []).length !== 1|| !/\{lema\}/.test(pre)) falha('exceção: só o lema deveria ter moldura');
  if (d1.cfg.estiloEnv.lema !== 'barra') falha('exceção: parser não leu estiloEnv');
  if (P.serializar(d1) !== n1) falha('exceção: texto não volta igual');
  const pre2 = E.aplica(pre, 'caixa', d1.cfg); if (/WTeX-env/.test(pre2) || (pre2.match(/\\surroundwithmdframed/g) || []).length !== 4) falha('todos deveria apagar as exceções');
  const pre3 = E.aplica(pre2, 'classico', d1.cfg, 'definicao'); if (E.detectaEnv(pre3, 'definicao') !== 'classico' || (pre3.match(/\\surroundwithmdframed/g) || []).length !== 3) falha('exceção classico dentro do padrão caixa');
  if (E.aplica(pre, 'classico', d1.cfg, 'lema').replace(/\s+/g, '') !== d.pre.replace(/\s+/g, '')) falha('desfazer a única exceção deveria remover o bloco'); }
// já tem mdframed: não repete o \usepackage
{ const com = base.replace('\\usepackage{amsmath,amsthm}', '\\usepackage{amsmath,amsthm,mdframed}'), i = info(com), pre = E.aplica(i.pre, 'caixa', i.cfg); if ((pre.match(/\\usepackage\{mdframed\}/g) || []).length) falha('repetiu o \\usepackage{mdframed}'); }
// sem \newtheorem: nada a fazer
{ const sem = '\\documentclass{article}\n\\begin{document}\nx\n\\end{document}\n', i = info(sem); if (E.aplica(i.pre, 'caixa', i.cfg) !== i.pre) falha('sem enunciados deveria manter o preâmbulo'); }
const gi = process.argv.indexOf('--gera'); if (gi > 0) { const pasta = process.argv[gi + 1]; fs.mkdirSync(pasta, { recursive: true }); for (const [id, t] of Object.entries(geradas)) fs.writeFileSync(path.join(pasta, 'estilo_' + id + '.tex'), t); console.log('gerados em', pasta); }
console.log(ok ? 'estilo dos enunciados: tudo ok' : 'estilo dos enunciados: COM FALHAS'); process.exit(ok ? 0 : 1);
