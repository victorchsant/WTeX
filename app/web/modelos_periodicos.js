/* WTeX — mais modelos para "Novo documento": estilos de periódicos (AMS, IEEE, APS/RevTeX, Elsevier, Springer LNCS, ACM), ABNT, pôster,
   variações de beamer (Berlin, Metropolis, Minimalista, Escuro, Seminário, Aula), memorando e resumo para congresso. Entram na lista do TexNovo. */
(function (G) {
  'use strict';
  const N = G.TexNovo; if (!N) return;
  const { tit, aut, babel, amb } = N.aux;
  const pt = (o, a, b) => (o.pt ? a : b);
  const novos = [
    /* ------------------------------------------------------------ periódicos */
    { id: 'amsart', cat: 'artigos', nome: 'AMS (amsart)', desc: 'Artigo de matemática no estilo da American Mathematical Society.', tex: o => String.raw`\documentclass[11pt]{amsart}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amssymb}
\usepackage{hyperref}

${amb(o)}

\begin{document}
\title{${tit(o, 'Título do Artigo', 'Title of the Paper')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}}
\address{${pt(o, 'Departamento de Matemática, Instituição, Cidade, País', 'Department of Mathematics, Institution, City, Country')}}
\email{autor@exemplo.org}
\subjclass[2020]{Primary 00A00; Secondary 00A05}
\keywords{${pt(o, 'palavra-chave um, palavra-chave dois', 'keyword one, keyword two')}}
\date{\today}

\begin{abstract}
${pt(o, 'Resumo do artigo.', 'Abstract of the paper.')}
\end{abstract}
\maketitle

\section{${pt(o, 'Introdução', 'Introduction')}}\label{sec:intro}
${pt(o, 'Apresente o problema e os resultados principais.', 'State the problem and the main results.')}

\section{${pt(o, 'Resultados principais', 'Main results')}}
\begin{${pt(o, 'teorema', 'theorem')}}\label{thm:main}
${pt(o, 'Enuncie o teorema principal.', 'State the main theorem.')}
\end{${pt(o, 'teorema', 'theorem')}}
\begin{proof}
${pt(o, 'Demonstração.', 'Proof.')}
\end{proof}

\begin{thebibliography}{9}
\bibitem{ref1} ${pt(o, 'Autor, \\emph{Título}, Editora, Ano.', 'Author, \\emph{Title}, Publisher, Year.')}
\end{thebibliography}
\end{document}
` },
    { id: 'ieee', cat: 'artigos', nome: 'IEEE (conferência)', desc: 'IEEEtran em duas colunas, com blocos de autor e palavras-chave.', tex: o => String.raw`\documentclass[conference]{IEEEtran}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb,amsthm}
\usepackage{graphicx}
\usepackage{cite}

\begin{document}
\title{${tit(o, 'Título do Artigo da Conferência', 'Conference Paper Title')}}

\author{\IEEEauthorblockN{${aut(o, 'Nome do Autor', 'Author Name')}}
\IEEEauthorblockA{${pt(o, 'Departamento', 'Department')}\\
${pt(o, 'Instituição', 'Institution')}\\
${pt(o, 'Cidade, País', 'City, Country')}\\
email@exemplo.org}}

\maketitle

\begin{abstract}
${pt(o, 'Resumo do trabalho (150 a 250 palavras).', 'Abstract of the work (150 to 250 words).')}
\end{abstract}

\begin{IEEEkeywords}
${pt(o, 'palavra-chave um, palavra-chave dois', 'keyword one, keyword two')}
\end{IEEEkeywords}

\section{${pt(o, 'Introdução', 'Introduction')}}
${pt(o, 'Texto da introdução.', 'Introduction text.')}

\section{${pt(o, 'Método', 'Method')}}
${pt(o, 'Descreva o método.', 'Describe the method.')}

\section{${pt(o, 'Resultados', 'Results')}}
${pt(o, 'Apresente os resultados.', 'Present the results.')}

\section{${pt(o, 'Conclusão', 'Conclusion')}}
${pt(o, 'Conclusões.', 'Conclusions.')}

\begin{thebibliography}{1}
\bibitem{ref1} ${pt(o, 'A.~Autor, ``Título do trabalho,\'\' \\emph{Periódico}, ano.', 'A.~Author, ``Title of the work,\'\' \\emph{Journal}, year.')}
\end{thebibliography}
\end{document}
` },
    { id: 'ieeej', cat: 'artigos', nome: 'IEEE (periódico)', desc: 'IEEEtran de revista, com a primeira letra destacada.', tex: o => String.raw`\documentclass[journal]{IEEEtran}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb}
\usepackage{graphicx}
\usepackage{cite}

\begin{document}
\title{${tit(o, 'Título do Artigo de Periódico', 'Journal Paper Title')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}%
\thanks{${pt(o, 'O autor está no Departamento, Instituição, Cidade, País (e-mail: autor@exemplo.org).', 'The author is with the Department, Institution, City, Country (e-mail: author@example.org).')}}}

\markboth{${pt(o, 'Periódico, Vol.\\ 1, N.\\ 1, ano', 'Journal, Vol.\\ 1, No.\\ 1, year')}}{}
\maketitle

\begin{abstract}
${pt(o, 'Resumo do trabalho.', 'Abstract of the work.')}
\end{abstract}

\begin{IEEEkeywords}
${pt(o, 'palavra-chave um, palavra-chave dois', 'keyword one, keyword two')}
\end{IEEEkeywords}

\section{${pt(o, 'Introdução', 'Introduction')}}
\IEEEPARstart{${pt(o, 'E', 'T')}}{${pt(o, 'ste', 'his')}} ${pt(o, 'trabalho apresenta...', 'paper presents...')}

\section{${pt(o, 'Desenvolvimento', 'Main Results')}}
${pt(o, 'Texto.', 'Text.')}

\section{${pt(o, 'Conclusão', 'Conclusion')}}
${pt(o, 'Conclusões.', 'Conclusions.')}

\begin{thebibliography}{1}
\bibitem{ref1} ${pt(o, 'A.~Autor, \\emph{Título}, Ano.', 'A.~Author, \\emph{Title}, Year.')}
\end{thebibliography}
\end{document}
` },
    { id: 'revtex', cat: 'artigos', nome: 'APS (RevTeX)', desc: 'Física: revtex4-2 em duas colunas com afiliação.', tex: o => String.raw`\documentclass[aps,pra,twocolumn,superscriptaddress,nofootinbib]{revtex4-2}
\usepackage[utf8]{inputenc}
\usepackage{graphicx}
\usepackage{amsmath,amssymb}

\begin{document}
\title{${tit(o, 'Título do Artigo', 'Title of the Paper')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}}
\email[]{autor@exemplo.org}
\affiliation{${pt(o, 'Departamento de Física, Instituição, Cidade, País', 'Department of Physics, Institution, City, Country')}}
\date{\today}

\begin{abstract}
${pt(o, 'Resumo do trabalho.', 'Abstract of the work.')}
\end{abstract}
\maketitle

\section{${pt(o, 'Introdução', 'Introduction')}}
${pt(o, 'Texto da introdução.', 'Introduction text.')}

\section{${pt(o, 'Modelo', 'Model')}}
\begin{equation}
  i\hbar\,\partial_t\psi = \hat H\psi.
\end{equation}

\section{${pt(o, 'Resultados', 'Results')}}
${pt(o, 'Resultados e discussão.', 'Results and discussion.')}

\begin{thebibliography}{9}
\bibitem{ref1} ${pt(o, 'A.~Autor, Rev. Mod. Phys. \\textbf{1}, 1 (2020).', 'A.~Author, Rev. Mod. Phys. \\textbf{1}, 1 (2020).')}
\end{thebibliography}
\end{document}
` },
    { id: 'elsevier', cat: 'artigos', nome: 'Elsevier (elsarticle)', desc: 'Pré-publicação com frontmatter, endereço e palavras-chave.', tex: o => String.raw`\documentclass[preprint,12pt]{elsarticle}
\usepackage[utf8]{inputenc}
\usepackage{amsmath,amssymb}
\usepackage{graphicx}

\journal{${pt(o, 'Nome do Periódico', 'Journal Name')}}

\begin{document}
\begin{frontmatter}
\title{${tit(o, 'Título do Artigo', 'Title of the Paper')}}
\author[inst1]{${aut(o, 'Nome do Autor', 'Author Name')}\corref{cor1}}
\ead{autor@exemplo.org}
\cortext[cor1]{${pt(o, 'Autor para correspondência', 'Corresponding author')}}
\address[inst1]{${pt(o, 'Departamento, Instituição, Cidade, País', 'Department, Institution, City, Country')}}

\begin{abstract}
${pt(o, 'Resumo do trabalho.', 'Abstract of the work.')}
\end{abstract}

\begin{keyword}
${pt(o, 'palavra um \\sep palavra dois', 'keyword one \\sep keyword two')}
\end{keyword}
\end{frontmatter}

\section{${pt(o, 'Introdução', 'Introduction')}}
${pt(o, 'Texto da introdução.', 'Introduction text.')}

\section{${pt(o, 'Métodos', 'Methods')}}
${pt(o, 'Descreva os métodos.', 'Describe the methods.')}

\section{${pt(o, 'Resultados e discussão', 'Results and discussion')}}
${pt(o, 'Resultados.', 'Results.')}

\section{${pt(o, 'Conclusões', 'Conclusions')}}
${pt(o, 'Conclusões.', 'Conclusions.')}

\begin{thebibliography}{00}
\bibitem{ref1} ${pt(o, 'A. Autor, Título, Periódico 1 (2020) 1--10.', 'A. Author, Title, Journal 1 (2020) 1--10.')}
\end{thebibliography}
\end{document}
` },
    { id: 'lncs', cat: 'artigos', nome: 'Springer (LNCS)', desc: 'Lecture Notes in Computer Science (llncs).', tex: o => String.raw`\documentclass[runningheads]{llncs}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage{amsmath,amssymb}
\usepackage{graphicx}

\begin{document}
\title{${tit(o, 'Título do Artigo', 'Contribution Title')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}}
\institute{${pt(o, 'Instituição, Cidade, País', 'Institution, City, Country')} \\ \email{autor@exemplo.org}}
\maketitle

\begin{abstract}
${pt(o, 'Resumo do trabalho (de 150 a 250 palavras).', 'Abstract of the work (150 to 250 words).')}
\keywords{${pt(o, 'palavra um \\and palavra dois', 'keyword one \\and keyword two')}}
\end{abstract}

\section{${pt(o, 'Introdução', 'Introduction')}}
${pt(o, 'Texto da introdução.', 'Introduction text.')}

\section{${pt(o, 'Trabalho proposto', 'Proposed Work')}}
\begin{theorem}
${pt(o, 'Enunciado.', 'Statement.')}
\end{theorem}

\section{${pt(o, 'Conclusão', 'Conclusion')}}
${pt(o, 'Conclusões.', 'Conclusions.')}

\begin{thebibliography}{8}
\bibitem{ref1} ${pt(o, 'Autor, A.: Título. Editora, Cidade (2020)', 'Author, A.: Title. Publisher, City (2020)')}
\end{thebibliography}
\end{document}
` },
    { id: 'acm', cat: 'artigos', nome: 'ACM (acmart)', desc: 'Conferência da ACM (sigconf), sem selo de direitos autorais.', tex: o => String.raw`\documentclass[sigconf,nonacm]{acmart}

\begin{document}
\title{${tit(o, 'Título do Artigo', 'Paper Title')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}}
\affiliation{%
  \institution{${pt(o, 'Instituição', 'Institution')}}
  \city{${pt(o, 'Cidade', 'City')}}
  \country{${pt(o, 'País', 'Country')}}}
\email{autor@exemplo.org}

\begin{abstract}
${pt(o, 'Resumo do trabalho.', 'Abstract of the work.')}
\end{abstract}

\keywords{${pt(o, 'palavra um, palavra dois', 'keyword one, keyword two')}}
\maketitle

\section{${pt(o, 'Introdução', 'Introduction')}}
${pt(o, 'Texto da introdução.', 'Introduction text.')}

\section{${pt(o, 'Abordagem', 'Approach')}}
${pt(o, 'Descreva a abordagem.', 'Describe the approach.')}

\section{${pt(o, 'Conclusão', 'Conclusion')}}
${pt(o, 'Conclusões.', 'Conclusions.')}

\begin{thebibliography}{9}
\bibitem{ref1} ${pt(o, 'Autor. 2020. Título. \\emph{Anais} (2020).', 'Author. 2020. Title. \\emph{Proceedings} (2020).')}
\end{thebibliography}
\end{document}
` },
    { id: 'abnt', cat: 'longos', nome: 'ABNT (TCC / monografia)', desc: 'abnTeX2: capa, folha de rosto, resumo, sumário e capítulos.', tex: o => String.raw`\documentclass[12pt,openright,oneside,a4paper,chapter=TITLE,section=TITLE,brazil]{abntex2}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage{lmodern}
\usepackage{graphicx}
\usepackage{amsmath,amssymb}

\titulo{${tit(o, 'Título do Trabalho', 'Título do Trabalho')}}
\autor{${aut(o, 'Nome do Autor', 'Nome do Autor')}}
\local{Cidade}
\data{\the\year}
\orientador{Prof. Nome do Orientador}
\instituicao{Universidade / Instituição}
\tipotrabalho{Trabalho de Conclusão de Curso}
\preambulo{Trabalho apresentado ao curso de Nome do Curso como requisito parcial para a obtenção do título de Nome do Título.}

\begin{document}
\imprimircapa
\imprimirfolhaderosto*

\begin{resumo}
Escreva aqui o resumo do trabalho.

\textbf{Palavras-chave}: palavra um. palavra dois.
\end{resumo}

\pdfbookmark[0]{\contentsname}{toc}
\tableofcontents*
\cleardoublepage

\textual
\chapter{Introdução}
Apresente o tema, o problema e os objetivos.

\chapter{Fundamentação teórica}
Revisão da literatura.

\chapter{Metodologia}

\chapter{Resultados}

\chapter{Considerações finais}

\postextual
\begin{thebibliography}{9}
\bibitem{ref1} AUTOR, A. \textbf{Título da obra}. Cidade: Editora, 2020.
\end{thebibliography}
\end{document}
` },
    { id: 'poster', cat: 'outros', nome: 'Pôster científico', desc: 'tikzposter A0 em duas colunas com blocos.', tex: o => String.raw`\documentclass[25pt,a0paper,portrait]{tikzposter}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb}

\title{${tit(o, 'Título do Pôster', 'Poster Title')}}
\author{${aut(o, 'Nome do Autor', 'Author Name')}}
\institute{${pt(o, 'Instituição', 'Institution')}}
\usetheme{Default}

\begin{document}
\maketitle
\begin{columns}
  \column{0.5}
  \block{${pt(o, 'Introdução', 'Introduction')}}{
    ${pt(o, 'Apresente o problema e a motivação.', 'State the problem and the motivation.')}
  }
  \block{${pt(o, 'Método', 'Method')}}{
    ${pt(o, 'Descreva o método.', 'Describe the method.')}
  }
  \column{0.5}
  \block{${pt(o, 'Resultados', 'Results')}}{
    ${pt(o, 'Resultados principais.', 'Main results.')}
  }
  \block{${pt(o, 'Conclusões', 'Conclusions')}}{
    ${pt(o, 'Conclusões e contato.', 'Conclusions and contact.')}
  }
\end{columns}
\end{document}
` },
    { id: 'memorando', cat: 'outros', nome: 'Memorando / ofício', desc: 'Cabeçalho De, Para, Assunto e data, texto e assinatura.', tex: o => String.raw`\documentclass[12pt,a4paper]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage[a4paper,margin=2.5cm]{geometry}
\pagestyle{empty}
\setlength{\parindent}{0pt}
\setlength{\parskip}{0.8em}

\begin{document}
{\Large\bfseries ${pt(o, 'MEMORANDO', 'MEMORANDUM')}}\hfill ${pt(o, 'Nº 000/2026', 'No.\\ 000/2026')}
\hrule\vspace{0.6em}

\begin{tabular}{@{}ll}
\textbf{${pt(o, 'De', 'From')}:} & ${aut(o, 'Nome do Remetente', 'Sender Name')} \\
\textbf{${pt(o, 'Para', 'To')}:} & ${pt(o, 'Nome do Destinatário', 'Recipient Name')} \\
\textbf{${pt(o, 'Assunto', 'Subject')}:} & ${tit(o, 'Assunto do memorando', 'Subject of the memo')} \\
\textbf{${pt(o, 'Data', 'Date')}:} & \today \\
\end{tabular}

\vspace{0.4em}\hrule\vspace{1em}

${pt(o, 'Escreva aqui o corpo do memorando.', 'Write the body of the memo here.')}

\vspace{2cm}
\begin{center}
\rule{6cm}{0.4pt}\\
${aut(o, 'Nome do Remetente', 'Sender Name')}
\end{center}
\end{document}
` },
    { id: 'resumoc', cat: 'artigos', nome: 'Resumo de congresso', desc: 'Uma página em duas colunas, com título, autores e palavras-chave.', tex: o => String.raw`\documentclass[10pt,a4paper,twocolumn]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb}
\usepackage[a4paper,margin=1.8cm]{geometry}
\pagestyle{empty}

\title{\vspace{-1cm}${tit(o, 'Título do Resumo', 'Abstract Title')}}
\author{${aut(o, 'Autor Um\\textsuperscript{1}, Autor Dois\\textsuperscript{2}', 'Author One\\textsuperscript{1}, Author Two\\textsuperscript{2}')}\\
{\small \textsuperscript{1}${pt(o, 'Instituição A', 'Institution A')}; \textsuperscript{2}${pt(o, 'Instituição B', 'Institution B')}}}
\date{}

\begin{document}
\twocolumn[
  \maketitle
  \begin{abstract}
  ${pt(o, 'Resumo do trabalho.', 'Abstract of the work.')}
  \end{abstract}
  \noindent\textbf{${pt(o, 'Palavras-chave', 'Keywords')}:} ${pt(o, 'palavra um; palavra dois', 'keyword one; keyword two')}
  \vspace{1em}
]

\section{${pt(o, 'Introdução', 'Introduction')}}
${pt(o, 'Texto.', 'Text.')}

\section{${pt(o, 'Resultados', 'Results')}}
${pt(o, 'Texto.', 'Text.')}

\begin{thebibliography}{9}
\bibitem{ref1} ${pt(o, 'Autor, \\emph{Título}, Ano.', 'Author, \\emph{Title}, Year.')}
\end{thebibliography}
\end{document}
` },

    /* ------------------------------------------------------------ apresentações (beamer) */
    ...[
      ['berlin', 'Beamer: Berlin', 'Tema Berlin: cabeçalho com seções e rodapé em três faixas.', 'Berlin', ''],
      ['warsaw', 'Beamer: Warsaw', 'Tema Warsaw com blocos arredondados e rodapé informativo.', 'Warsaw', ''],
      ['metropolis', 'Beamer: Metropolis', 'Tema moderno e limpo (metropolis), barra de progresso fina.', 'metropolis', ''],
      ['minimal', 'Beamer: Minimalista', 'Sem rodapé nem símbolos de navegação, só o conteúdo.', 'default', String.raw`\setbeamertemplate{navigation symbols}{}
\setbeamertemplate{footline}[frame number]
\usecolortheme{seahorse}`],
      ['escuro', 'Beamer: Escuro', 'Fundo escuro com texto claro, bom para salas escuras.', 'default', String.raw`\setbeamertemplate{navigation symbols}{}
\setbeamercolor{background canvas}{bg=black!90}
\setbeamercolor{normal text}{fg=white}
\setbeamercolor{frametitle}{fg=orange!90}
\setbeamercolor{title}{fg=orange!90}
\setbeamercolor{structure}{fg=orange!85!yellow}
\setbeamercolor{block title}{bg=orange!70!black,fg=white}
\setbeamercolor{block body}{bg=black!70,fg=white}`]
    ].map(([id, nome, desc, tema, extra]) => ({ id: 'beamer_' + id, cat: 'slides', nome, desc, tex: o => String.raw`\documentclass[aspectratio=169]{beamer}
\usepackage[utf8]{inputenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb}
\usetheme{${tema}}
${extra}

\title{${tit(o, 'Título da Apresentação', 'Presentation Title')}}
\subtitle{${pt(o, 'Subtítulo', 'Subtitle')}}
\author{${aut(o, 'Nome do Apresentador', 'Presenter Name')}}
\institute{${pt(o, 'Instituição', 'Institution')}}
\date{\today}

\begin{document}

\begin{frame}
  \titlepage
\end{frame}

\begin{frame}{${pt(o, 'Roteiro', 'Outline')}}
  \tableofcontents
\end{frame}

\section{${pt(o, 'Motivação', 'Motivation')}}
\begin{frame}{${pt(o, 'Por que isso importa', 'Why it matters')}}
  \begin{itemize}
    \item ${pt(o, 'Primeiro ponto', 'First point')}
    \item ${pt(o, 'Segundo ponto', 'Second point')}
  \end{itemize}
\end{frame}

\section{${pt(o, 'Resultados', 'Results')}}
\begin{frame}{${pt(o, 'Resultado principal', 'Main result')}}
  \begin{block}{${pt(o, 'Teorema', 'Theorem')}}
    ${pt(o, 'Enunciado do resultado.', 'Statement of the result.')}
  \end{block}
  \begin{equation*}
    e^{i\pi}+1=0
  \end{equation*}
\end{frame}

\begin{frame}{${pt(o, 'Obrigado', 'Thank you')}}
  \centering
  ${pt(o, 'Perguntas?', 'Questions?')}
\end{frame}

\end{document}
` })),
    { id: 'beamer_seminario', cat: 'slides', nome: 'Beamer: Seminário de pesquisa', desc: 'Contexto, resultados, referências e apêndice com slides extras.', tex: o => String.raw`\documentclass[aspectratio=169,11pt]{beamer}
\usepackage[utf8]{inputenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb,amsthm}
\usetheme{CambridgeUS}
\usecolortheme{beaver}
\setbeamertemplate{navigation symbols}{}
\setbeamertemplate{theorems}[numbered]

\title[${pt(o, 'Seminário', 'Seminar')}]{${tit(o, 'Título do Seminário', 'Seminar Title')}}
\author{${aut(o, 'Nome do Palestrante', 'Speaker Name')}}
\institute{${pt(o, 'Grupo de Pesquisa -- Instituição', 'Research Group -- Institution')}}
\date{\today}

\begin{document}
\begin{frame}\titlepage\end{frame}

\begin{frame}{${pt(o, 'Roteiro', 'Outline')}}
  \tableofcontents
\end{frame}

\section{${pt(o, 'Contexto', 'Background')}}
\begin{frame}{${pt(o, 'O problema', 'The problem')}}
  \begin{definition}
    ${pt(o, 'Definição central do trabalho.', 'Central definition of the work.')}
  \end{definition}
\end{frame}

\section{${pt(o, 'Resultados', 'Results')}}
\begin{frame}{${pt(o, 'Resultado principal', 'Main result')}}
  \begin{theorem}
    ${pt(o, 'Enunciado do teorema.', 'Statement of the theorem.')}
  \end{theorem}
  \begin{proof}[${pt(o, 'Ideia da prova', 'Idea of the proof')}]
    ${pt(o, 'Esboço.', 'Sketch.')}
  \end{proof}
\end{frame}

\begin{frame}[allowframebreaks]{${pt(o, 'Referências', 'References')}}
  \begin{thebibliography}{9}
    \bibitem{ref1} ${pt(o, 'Autor, \\emph{Título}, Ano.', 'Author, \\emph{Title}, Year.')}
  \end{thebibliography}
\end{frame}

\appendix
\begin{frame}{${pt(o, 'Slides extras', 'Backup slides')}}
  ${pt(o, 'Material de reserva para perguntas.', 'Backup material for questions.')}
\end{frame}
\end{document}
` },
    { id: 'beamer_aula', cat: 'slides', nome: 'Beamer: Aula com sobreposições', desc: 'Passos com \\pause, colunas e notas do apresentador.', tex: o => String.raw`\documentclass[aspectratio=169]{beamer}
\usepackage[utf8]{inputenc}
\usepackage[${babel(o)}]{babel}
\usepackage{amsmath,amssymb}
\usetheme{Boadilla}
\usecolortheme{whale}
\setbeamertemplate{navigation symbols}{}

\title{${tit(o, 'Título da Aula', 'Lecture Title')}}
\author{${aut(o, 'Nome do Professor', 'Instructor Name')}}
\institute{${pt(o, 'Disciplina -- Instituição', 'Course -- Institution')}}
\date{\today}

\begin{document}
\begin{frame}\titlepage\end{frame}

\begin{frame}{${pt(o, 'Objetivos da aula', 'Lesson goals')}}
  \begin{itemize}
    \item<1-> ${pt(o, 'Primeiro objetivo', 'First goal')}
    \item<2-> ${pt(o, 'Segundo objetivo', 'Second goal')}
    \item<3-> ${pt(o, 'Terceiro objetivo', 'Third goal')}
  \end{itemize}
  \note{${pt(o, 'Anotação para o professor: não aparece nos slides.', 'Note for the instructor: not shown on the slides.')}}
\end{frame}

\begin{frame}{${pt(o, 'Passo a passo', 'Step by step')}}
  \begin{columns}[T]
    \begin{column}{0.5\textwidth}
      ${pt(o, 'Texto à esquerda.', 'Text on the left.')}
      \pause
      \begin{alertblock}{${pt(o, 'Atenção', 'Careful')}}
        ${pt(o, 'Ponto importante.', 'Important point.')}
      \end{alertblock}
    \end{column}
    \begin{column}{0.5\textwidth}
      \begin{exampleblock}{${pt(o, 'Exemplo', 'Example')}}
        $f(x)=x^2$
      \end{exampleblock}
    \end{column}
  \end{columns}
\end{frame}

\begin{frame}{${pt(o, 'Resumo', 'Summary')}}
  ${pt(o, 'O que vimos hoje.', 'What we saw today.')}
\end{frame}
\end{document}
` }
  ];
  // ordem de exibição: o dialog agrupa por categoria; dentro dela mantém esta ordem
  novos.forEach(m => N.MODELOS.push(m));
})(window);
