/* WTeX — janela "Novo documento": modelos em branco (do totalmente vazio a artigo, relatório, livro, prova, slides, carta, tese…), cada um com uma
   miniatura desenhada pelo próprio Visual (o modelo é lido e desenhado em escala pequena). Pergunta idioma, título e autor e cria a guia. */
(function (G) {
  'use strict';
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  /* ---- os modelos: tex(o) devolve o texto; o = { pt, titulo, autor } ---- */
  const tit = (o, pt, en) => o.titulo || (o.pt ? pt : en), aut = (o, pt, en) => o.autor || (o.pt ? pt : en);
  const babel = o => (o.pt ? 'brazil' : 'english');
  const amb = o => o.pt
    ? String.raw`\newtheorem{teorema}{Teorema}[section]
\newtheorem{lema}[teorema]{Lema}
\newtheorem{proposicao}[teorema]{Proposição}
\newtheorem{corolario}[teorema]{Corolário}
\theoremstyle{definition}
\newtheorem{definicao}[teorema]{Definição}
\newtheorem{exemplo}[teorema]{Exemplo}
\theoremstyle{remark}
\newtheorem*{observacao}{Observação}
\renewcommand{\proofname}{Demonstração}`
    : String.raw`\newtheorem{theorem}{Theorem}[section]
\newtheorem{lemma}[theorem]{Lemma}
\newtheorem{proposition}[theorem]{Proposition}
\newtheorem{corollary}[theorem]{Corollary}
\theoremstyle{definition}
\newtheorem{definition}[theorem]{Definition}
\newtheorem{example}[theorem]{Example}
\theoremstyle{remark}
\newtheorem*{remark}{Remark}`;
  const MODELOS = [
    { id: 'vazio', nome: 'Em branco', desc: 'Arquivo totalmente vazio, sem nenhuma linha.', tex: () => '' },
    { id: 'minimo', nome: 'Mínimo', desc: 'Só o \\documentclass e o corpo do documento vazio.', tex: o => String.raw`\documentclass{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}

\begin{document}

\end{document}
` },
    { id: 'artigo', nome: 'Artigo', desc: 'Título, resumo, seções, enunciados e referências.', tex: o => String.raw`\documentclass[12pt,a4paper]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb,amsthm}
\usepackage{graphicx}
\usepackage{hyperref}

${amb(o)}

\title{${tit(o, 'Título do Artigo', 'Title of the Paper')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}}
\date{\today}

\begin{document}
\maketitle

\begin{abstract}
${o.pt ? 'Escreva aqui o resumo do trabalho.' : 'Write the abstract of the paper here.'}
\end{abstract}

\section{${o.pt ? 'Introdução' : 'Introduction'}}\label{sec:intro}
${o.pt ? 'Apresente o tema, a motivação e os objetivos.' : 'Present the topic, the motivation and the goals.'}

\section{${o.pt ? 'Desenvolvimento' : 'Main Results'}}\label{sec:main}
${o.pt ? 'Desenvolva o assunto, com definições, resultados e demonstrações.' : 'Develop the subject with definitions, results and proofs.'}

\section{${o.pt ? 'Conclusão' : 'Conclusion'}}
${o.pt ? 'Resuma as conclusões e os próximos passos.' : 'Summarize the conclusions and next steps.'}

\begin{thebibliography}{9}
\bibitem{ref1} ${o.pt ? 'Autor, \\emph{Título da obra}, Editora, Ano.' : 'Author, \\emph{Title of the work}, Publisher, Year.'}
\end{thebibliography}
\end{document}
` },
    { id: 'artigo2', nome: 'Artigo em duas colunas', desc: 'Formato de periódico, com resumo largo no alto.', tex: o => String.raw`\documentclass[10pt,twocolumn,a4paper]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb,amsthm}
\usepackage{graphicx}
\usepackage[margin=1.8cm]{geometry}

\title{${tit(o, 'Título do Artigo', 'Title of the Paper')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}}
\date{}

\begin{document}
\twocolumn[
  \maketitle
  \begin{abstract}
    ${o.pt ? 'Resumo do trabalho, em largura total.' : 'Abstract of the paper, in full width.'}
  \end{abstract}
]

\section{${o.pt ? 'Introdução' : 'Introduction'}}
${o.pt ? 'Texto em duas colunas.' : 'Text in two columns.'}

\section{${o.pt ? 'Resultados' : 'Results'}}
${o.pt ? 'Resultados e discussão.' : 'Results and discussion.'}

\section{${o.pt ? 'Conclusão' : 'Conclusion'}}
${o.pt ? 'Conclusões.' : 'Conclusions.'}

\begin{thebibliography}{9}
\bibitem{ref1} ${o.pt ? 'Autor, \\emph{Título}, Ano.' : 'Author, \\emph{Title}, Year.'}
\end{thebibliography}
\end{document}
` },
    { id: 'relatorio', nome: 'Relatório', desc: 'Capítulos, sumário, listas e apêndice.', tex: o => String.raw`\documentclass[12pt,a4paper,oneside]{report}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${o.pt ? 'portuguese' : 'english'}]{babel}
\usepackage{amsmath,amssymb}
\usepackage{graphicx}
\usepackage{booktabs}
\usepackage[a4paper,margin=2.5cm]{geometry}

\title{${tit(o, 'Título do Relatório', 'Report Title')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}}
\date{\today}

\begin{document}
\maketitle
\tableofcontents

\chapter{${o.pt ? 'Introdução' : 'Introduction'}}
${o.pt ? 'Contexto e objetivos do trabalho.' : 'Context and goals of the work.'}

\chapter{${o.pt ? 'Metodologia' : 'Methods'}}
\section{${o.pt ? 'Materiais' : 'Materials'}}
${o.pt ? 'Descreva os materiais e procedimentos.' : 'Describe the materials and procedures.'}

\chapter{${o.pt ? 'Resultados' : 'Results'}}
${o.pt ? 'Apresente os resultados.' : 'Present the results.'}

\chapter{${o.pt ? 'Conclusão' : 'Conclusion'}}
${o.pt ? 'Conclusões e trabalhos futuros.' : 'Conclusions and future work.'}

\appendix
\chapter{${o.pt ? 'Dados complementares' : 'Supplementary data'}}
\end{document}
` },
    { id: 'livro', nome: 'Livro', desc: 'Partes, capítulos, prefácio, enunciados e índice.', tex: o => String.raw`\documentclass[12pt,a4paper,twoside,openany]{book}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb,amsthm}

${amb(o)}

\title{${tit(o, 'Título do Livro', 'Book Title')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}}

\begin{document}
\frontmatter
\maketitle
\tableofcontents

\chapter*{${o.pt ? 'Prefácio' : 'Preface'}}
${o.pt ? 'Escreva o prefácio.' : 'Write the preface.'}

\mainmatter
\part{${o.pt ? 'Primeira parte' : 'Part One'}}
\chapter{${o.pt ? 'Primeiro capítulo' : 'First Chapter'}}
\section{${o.pt ? 'Primeira seção' : 'First Section'}}
${o.pt ? 'Texto do capítulo.' : 'Text of the chapter.'}

\chapter{${o.pt ? 'Segundo capítulo' : 'Second Chapter'}}
\section{${o.pt ? 'Outra seção' : 'Another Section'}}

\part{${o.pt ? 'Segunda parte' : 'Part Two'}}
\chapter{${o.pt ? 'Terceiro capítulo' : 'Third Chapter'}}

\backmatter
\end{document}
` },
    { id: 'notas', nome: 'Notas de aula', desc: 'Teoremas, definições, exemplos e demonstrações já configurados.', tex: o => String.raw`\documentclass[12pt,a4paper]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb,amsthm}
\usepackage{enumitem}
\usepackage{hyperref}
\numberwithin{equation}{section}

${amb(o)}

\newcommand{\R}{\mathbb{R}}
\newcommand{\N}{\mathbb{N}}

\title{${tit(o, 'Notas de Aula', 'Lecture Notes')}}
\author{${aut(o, 'Nome do Professor', 'Instructor Name')}}
\date{\today}

\begin{document}
\maketitle
\tableofcontents

\section{${o.pt ? 'Primeiro assunto' : 'First Topic'}}
\begin{${o.pt ? 'definicao' : 'definition'}}[${o.pt ? 'Nome' : 'Name'}]\label{def:um}
${o.pt ? 'Enuncie a definição.' : 'State the definition.'}
\end{${o.pt ? 'definicao' : 'definition'}}

\begin{${o.pt ? 'teorema' : 'theorem'}}\label{thm:um}
${o.pt ? 'Enuncie o teorema.' : 'State the theorem.'}
\end{${o.pt ? 'teorema' : 'theorem'}}
\begin{proof}
${o.pt ? 'Escreva a demonstração.' : 'Write the proof.'}
\end{proof}

\begin{${o.pt ? 'exemplo' : 'example'}}
${o.pt ? 'Dê um exemplo.' : 'Give an example.'}
\end{${o.pt ? 'exemplo' : 'example'}}

\section{${o.pt ? 'Segundo assunto' : 'Second Topic'}}
\end{document}
` },
    { id: 'lista', nome: 'Lista de exercícios', desc: 'Exercícios numerados com espaço para soluções.', tex: o => String.raw`\documentclass[12pt,a4paper]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${o.pt ? 'portuguese' : 'english'}]{babel}
\usepackage{amsmath,amssymb,amsthm}
\usepackage{enumitem}

\theoremstyle{definition}
\newtheorem{exercicio}{${o.pt ? 'Exercício' : 'Exercise'}}

\title{${tit(o, 'Lista de Exercícios', 'Problem Set')}}
\author{${aut(o, 'Disciplina / Professor', 'Course / Instructor')}}
\date{}

\begin{document}
\maketitle

\begin{exercicio}
${o.pt ? 'Enunciado do primeiro exercício.' : 'Statement of the first exercise.'}
\end{exercicio}

\begin{exercicio}
${o.pt ? 'Enunciado do segundo exercício, com itens:' : 'Statement of the second exercise, with parts:'}
\begin{enumerate}[label=(\alph*)]
  \item ${o.pt ? 'primeiro item;' : 'first part;'}
  \item ${o.pt ? 'segundo item.' : 'second part.'}
\end{enumerate}
\end{exercicio}
\end{document}
` },
    { id: 'prova', nome: 'Prova', desc: 'Cabeçalho com nome e matrícula e questões com pontuação.', tex: o => String.raw`\documentclass[12pt]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb}
\usepackage[a4paper,margin=2cm]{geometry}

\newcommand{\questao}[2]{\vspace{0.5cm}\noindent\textbf{${o.pt ? 'Questão' : 'Problem'} #1.} \hfill\textit{(#2 ${o.pt ? 'pontos' : 'points'})}\par\smallskip}

\begin{document}
\begin{center}
  {\Large\textbf{${tit(o, 'Prova de Disciplina', 'Course Exam')}}}\\[4pt]
  ${aut(o, 'Professor(a) e turma', 'Instructor and section')}
\end{center}

\noindent ${o.pt ? 'Nome' : 'Name'}: \hrulefill \quad ${o.pt ? 'Matrícula' : 'ID'}: \hrulefill

\questao{1}{2,0}
${o.pt ? 'Enunciado da primeira questão.' : 'Statement of the first problem.'}

\questao{2}{3,0}
${o.pt ? 'Enunciado da segunda questão.' : 'Statement of the second problem.'}

\questao{3}{5,0}
${o.pt ? 'Enunciado da terceira questão.' : 'Statement of the third problem.'}
\end{document}
` },
    { id: 'slides', nome: 'Apresentação', desc: 'Slides do beamer: título, roteiro, conteúdo e fim.', tex: o => String.raw`\documentclass[aspectratio=169]{beamer}
\usepackage[utf8]{inputenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb}
\usetheme{Madrid}

\title{${tit(o, 'Título da Apresentação', 'Presentation Title')}}
\author{${aut(o, 'Nome do Apresentador', 'Presenter Name')}}
\institute{${o.pt ? 'Instituição' : 'Institution'}}
\date{\today}

\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{${o.pt ? 'Roteiro' : 'Outline'}}
  \tableofcontents
\end{frame}

\section{${o.pt ? 'Primeiro tópico' : 'First Topic'}}
\begin{frame}{${o.pt ? 'Título do slide' : 'Slide title'}}
  \begin{itemize}
    \item ${o.pt ? 'Primeiro ponto' : 'First point'}
    \item ${o.pt ? 'Segundo ponto' : 'Second point'}
  \end{itemize}
\end{frame}

\begin{frame}{${o.pt ? 'Obrigado' : 'Thank you'}}
  \centering
  ${o.pt ? 'Perguntas?' : 'Questions?'}
\end{frame}

\end{document}
` },
    { id: 'carta', nome: 'Carta', desc: 'Carta formal com endereço, abertura e fecho.', tex: o => String.raw`\documentclass[11pt]{letter}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage[a4paper,margin=2.5cm]{geometry}

\signature{${aut(o, 'Nome do Remetente', 'Sender Name')}}
\address{${o.pt ? 'Rua Exemplo, 123\\\\Cidade -- UF' : '123 Example Street\\\\City, State'}}
\date{\today}

\begin{document}
\begin{letter}{${o.pt ? 'Nome do Destinatário\\\\Instituição' : 'Recipient Name\\\\Institution'}}
\opening{${o.pt ? 'Prezado(a) Senhor(a),' : 'Dear Sir or Madam,'}}

${o.pt ? 'Escreva aqui o corpo da carta.' : 'Write the body of the letter here.'}

\closing{${o.pt ? 'Atenciosamente,' : 'Sincerely,'}}
\end{letter}
\end{document}
` },
    { id: 'tese', nome: 'Tese ou dissertação', desc: 'Capa, resumo, agradecimentos, capítulos e referências.', tex: o => String.raw`\documentclass[12pt,a4paper,twoside]{report}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${o.pt ? 'brazil' : 'english'}]{babel}
\usepackage{amsmath,amssymb,amsthm}
\usepackage{graphicx}
\usepackage{setspace}
\usepackage[a4paper,left=3cm,right=2cm,top=3cm,bottom=2cm]{geometry}
\onehalfspacing

${amb(o)}

\begin{document}
\begin{titlepage}
  \centering
  {\large ${o.pt ? 'Universidade / Instituição' : 'University / Institution'}}\\[0.4cm]
  {\large ${o.pt ? 'Programa de Pós-Graduação' : 'Graduate Program'}}\\[3cm]
  {\Huge\bfseries ${tit(o, 'Título da Tese', 'Thesis Title')}}\\[2cm]
  {\large ${aut(o, 'Nome do Autor', 'Author Name')}}\\[3cm]
  {\large ${o.pt ? 'Orientador(a): Nome do Orientador' : 'Advisor: Advisor Name'}}\\
  \vfill
  \today
\end{titlepage}

\chapter*{${o.pt ? 'Agradecimentos' : 'Acknowledgements'}}
${o.pt ? 'Agradeça a quem contribuiu.' : 'Thank those who contributed.'}

\begin{abstract}
${o.pt ? 'Resumo da tese.' : 'Abstract of the thesis.'}
\end{abstract}

\tableofcontents

\chapter{${o.pt ? 'Introdução' : 'Introduction'}}
\chapter{${o.pt ? 'Revisão da literatura' : 'Literature Review'}}
\chapter{${o.pt ? 'Metodologia' : 'Methodology'}}
\chapter{${o.pt ? 'Resultados' : 'Results'}}
\chapter{${o.pt ? 'Conclusão' : 'Conclusion'}}

\begin{thebibliography}{9}
\bibitem{ref1} ${o.pt ? 'Autor, \\emph{Título}, Ano.' : 'Author, \\emph{Title}, Year.'}
\end{thebibliography}
\end{document}
` },
    { id: 'curriculo', nome: 'Currículo', desc: 'Página única com formação, experiência e contato.', tex: o => String.raw`\documentclass[11pt,a4paper]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage[a4paper,margin=2cm]{geometry}
\usepackage{enumitem}
\pagestyle{empty}
\setlist{nosep}

\begin{document}
\begin{center}
  {\LARGE\bfseries ${aut(o, 'Nome Completo', 'Full Name')}}\\[4pt]
  email@exemplo.com \quad|\quad (00) 00000-0000 \quad|\quad ${o.pt ? 'Cidade, UF' : 'City, State'}
\end{center}

\section*{${o.pt ? 'Formação' : 'Education'}}
\begin{itemize}
  \item \textbf{${o.pt ? 'Curso' : 'Degree'}} -- ${o.pt ? 'Instituição' : 'Institution'}, ${o.pt ? 'ano' : 'year'}
\end{itemize}

\section*{${o.pt ? 'Experiência' : 'Experience'}}
\begin{itemize}
  \item \textbf{${o.pt ? 'Cargo' : 'Position'}} -- ${o.pt ? 'Empresa' : 'Company'}, ${o.pt ? 'período' : 'period'}
\end{itemize}

\section*{${o.pt ? 'Habilidades' : 'Skills'}}
\begin{itemize}
  \item ${o.pt ? 'Habilidade um' : 'Skill one'}
  \item ${o.pt ? 'Habilidade dois' : 'Skill two'}
\end{itemize}
\end{document}
` },
    { id: 'fragmento', nome: 'Trecho para \\input', desc: 'Sem preâmbulo: só seções e texto, para incluir em outro arquivo.', tex: o => String.raw`\section{${tit(o, 'Título da seção', 'Section title')}}
${o.pt ? 'Escreva o texto desta parte.' : 'Write the text of this part.'}

\subsection{${o.pt ? 'Subseção' : 'Subsection'}}
${o.pt ? 'Mais texto.' : 'More text.'}
` }
  ];

  const CATS = [['todos', 'Todos'], ['basicos', 'Básicos'], ['artigos', 'Artigos e periódicos'], ['longos', 'Livros, relatórios e teses'], ['slides', 'Apresentações'], ['provas', 'Aulas, provas e listas'], ['outros', 'Cartas e outros']];
  const CAT_DE = { vazio: 'basicos', minimo: 'basicos', fragmento: 'basicos', artigo: 'artigos', artigo2: 'artigos', relatorio: 'longos', livro: 'longos', tese: 'longos', notas: 'provas', lista: 'provas', prova: 'provas', slides: 'slides', carta: 'outros', curriculo: 'outros' };
  MODELOS.forEach(m => { m.cat = m.cat || CAT_DE[m.id] || 'outros'; });

  /* ---- miniatura: o próprio Visual desenha o modelo em escala pequena ---- */
  function miniatura(m, o) {
    const texto = m.tex(o); const caixa = document.createElement('div'); caixa.className = 'nv-mini';
    if (!texto.trim()) { caixa.innerHTML = '<div class="nv-vazio"><span>página em branco</span></div>'; return caixa; }
    try {
      const P = G.TexParser, R = G.TexRender, doc = P.parse(texto); P.numerar(doc);
      const ctx = R.novoCtx(doc, { visual: true, mostrarComentarios: false, caminho: '' }); ctx.fn = 0;
      const html = doc.blocos.map(b => { try { return `<section class="bl k-${b.kind}">${R.renderBloco(b, ctx)}</section>`; } catch (e) { return ''; } }).join('');
      caixa.innerHTML = `<div class="nv-papel papel">${html}</div>`;
    } catch (e) { caixa.innerHTML = '<div class="nv-vazio"><span>prévia indisponível</span></div>'; }
    return caixa;
  }

  /* ---- a janela ---- */
  function abrir(aoCriar) {
    const T = G.WTeX, ls = T && T.ls;
    const lembra = (k, v) => { try { return ls ? ls.get(k, v) : v; } catch (e) { return v; } };
    let idioma = lembra('novoIdioma', 'pt'), escolhido = lembra('novoModelo', 'artigo'); if (!MODELOS.some(m => m.id === escolhido)) escolhido = 'artigo';
    const fundo = document.createElement('div'); fundo.className = 'nv-fundo';
    fundo.innerHTML = `<div class="nv-caixa" role="dialog" aria-label="Novo documento">
      <div class="nv-cab"><b>Novo documento</b><span class="muted">Escolha um modelo — a miniatura mostra como ele aparece no Visual</span><span class="grow"></span><button type="button" class="btn sm nv-inst" title="Teses e trabalhos de universidades (USP, Unicamp, MIT, Cambridge, Paris-Saclay, Rússia…)">🏛 Modelos de instituições…</button><button type="button" class="ic nv-x" title="Fechar (Esc)">✕</button></div>
      <div class="nv-cats"></div>
      <div class="nv-grade"></div>
      <div class="nv-rod">
        <label>Idioma <select class="nv-idioma"><option value="pt">Português</option><option value="en">English</option></select></label>
        <label>Título <input class="nv-titulo" placeholder="(opcional)"></label>
        <label>Autor <input class="nv-autor" placeholder="(opcional)"></label>
        <span class="grow"></span>
        <button type="button" class="btn nv-cancela">Cancelar</button><button type="button" class="btn nv-ok">Criar</button>
      </div></div>`;
    document.body.appendChild(fundo);
    const W = G.WModelos, prontas = CATS.slice(1).map(c => c[1]), nomeCat = id => (CATS.find(c => c[0] === id) || [0, id])[1];
    let dados = null, itens = [], cat = lembra('novoCat', 'Todos');
    const le = () => { dados = W.prepara('documento', prontas, MODELOS, m => nomeCat(m.cat)); itens = dados.itens.map(m => (m._meu ? Object.assign(m, { tex: () => m.conteudo }) : m)); if (cat !== 'Todos' && !dados.abas.includes(cat)) cat = 'Todos'; };
    le(); if (!itens.some(m => m.id === escolhido) && itens.length) escolhido = itens[0].id;
    const grade = fundo.querySelector('.nv-grade'), chips = fundo.querySelector('.nv-cats'), sel = fundo.querySelector('.nv-idioma'), inTit = fundo.querySelector('.nv-titulo'), inAut = fundo.querySelector('.nv-autor');
    sel.value = idioma;
    const opcoes = () => ({ pt: sel.value === 'pt', titulo: inTit.value.trim(), autor: inAut.value.trim() });
    const ordem = m => dados.abas.indexOf(m._aba);
    const visiveis = () => itens.map((m, k) => [m, k]).filter(([m]) => cat === 'Todos' || dados.naAba(m, cat)).sort((a, b) => (cat === 'Todos' ? ordem(a[0]) - ordem(b[0]) : 0) || a[1] - b[1]).map(x => x[0]);
    function desenhaChips() { chips.innerHTML = ['Todos'].concat(dados.abas).map(nome => `<button type="button" class="nv-chip${nome === cat ? ' on' : ''}" data-c="${esc(nome)}">${esc(nome)}</button>`).join('') + '<span class="grow"></span>' + W.botoes(); }
    function desenhaCartoes() {
      const o = { pt: sel.value === 'pt', titulo: '', autor: '' };
      le(); grade.innerHTML = ''; desenhaChips();
      const lista = visiveis(); if (!lista.some(m => m.id === escolhido) && lista.length) escolhido = lista[0].id;
      let grupo = '';
      lista.forEach(m => {
        if (cat === 'Todos' && m._aba !== grupo) { grupo = m._aba; const h = document.createElement('div'); h.className = 'nv-grupo'; h.textContent = grupo; grade.appendChild(h); }
        const c = document.createElement('button'); c.type = 'button'; c.className = 'nv-cartao' + (m.id === escolhido ? ' sel' : ''); c.dataset.id = m.id;
        c.appendChild(miniatura(m, o));
        const nome = document.createElement('span'); nome.className = 'nv-nome'; nome.textContent = m.nome;
        const desc = document.createElement('span'); desc.className = 'nv-desc muted'; desc.textContent = m.desc;
        c.appendChild(nome); c.appendChild(desc); c.style.position = 'relative'; c.insertAdjacentHTML('beforeend', W.botaoMais(m.id)); grade.appendChild(c);
      });
    }
    desenhaCartoes();
    const fecha = () => { fundo.remove(); document.removeEventListener('keydown', tecla, true); };
    const cria = () => {
      const m = itens.find(x => x.id === escolhido); if (!m) return;
      if (ls) { ls.set('novoIdioma', sel.value); ls.set('novoModelo', escolhido); }
      const texto = m.tex(opcoes()); fecha(); aoCriar(texto, m);
    };
    const marca = id => { escolhido = id; grade.querySelectorAll('.nv-cartao').forEach(c => c.classList.toggle('sel', c.dataset.id === id)); const c = grade.querySelector('.nv-cartao.sel'); if (c) c.scrollIntoView({ block: 'nearest' }); };
    grade.addEventListener('click', ev => { const mais = ev.target.closest('[data-wm-mais]'); if (mais) return W.menu('documento', prontas, itens.find(m => m.id === mais.dataset.wmMais), cat, desenhaCartoes); const c = ev.target.closest('.nv-cartao'); if (c) marca(c.dataset.id); });
    grade.addEventListener('dblclick', ev => { const c = !ev.target.closest('[data-wm-mais]') && ev.target.closest('.nv-cartao'); if (c) { marca(c.dataset.id); cria(); } });
    sel.addEventListener('change', desenhaCartoes);
    chips.addEventListener('click', ev => {
      const wm = ev.target.closest('[data-wm]');
      if (wm) return wm.dataset.wm === 'abas' ? W.organizar('documento', prontas, desenhaCartoes) : W.adicionar('documento', { prontas, accept: '.tex', aba: cat }, u => { cat = u.aba; escolhido = u.id; desenhaCartoes(); });
      const b = ev.target.closest('.nv-chip'); if (!b) return; cat = b.dataset.c; if (ls) ls.set('novoCat', cat); desenhaCartoes(); });
    fundo.querySelector('.nv-ok').onclick = cria; fundo.querySelector('.nv-cancela').onclick = fecha; fundo.querySelector('.nv-x').onclick = fecha;
    fundo.querySelector('.nv-inst').onclick = () => { fecha(); if (T && T.modelosInst) T.modelosInst.abre(); };
    fundo.addEventListener('mousedown', ev => { if (ev.target === fundo) fecha(); });
    function tecla(ev) {
      if (document.querySelector('.wm-fundo')) return;
      if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(); return; }
      if (ev.key === 'Enter' && !ev.target.closest('select, button')) { ev.preventDefault(); cria(); return; }
      if (/^Arrow(Left|Right|Up|Down)$/.test(ev.key) && !ev.target.closest('input, select')) {
        ev.preventDefault();
        const lista = visiveis(), cols = Math.max(1, Math.round(grade.clientWidth / (grade.querySelector('.nv-cartao').offsetWidth + 12))), i = lista.findIndex(m => m.id === escolhido);
        const passo = ev.key === 'ArrowLeft' ? -1 : ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowUp' ? -cols : cols;
        marca(lista[Math.max(0, Math.min(lista.length - 1, i + passo))].id);
      }
    }
    document.addEventListener('keydown', tecla, true);
    setTimeout(() => { const c = grade.querySelector('.nv-cartao.sel'); if (c) c.scrollIntoView({ block: 'nearest' }); }, 30);
  }

  G.TexNovo = { abrir, MODELOS, CATS, aux: { tit, aut, babel, amb } };
})(window);
