/* WTeX — modelos prontos do formato Animação: apresentações beamer com a fala de cada slide em \note{…} (viram vídeo com narração).
   Os modelos de animações do LRender (HTML/Manim) ficam na galeria do próprio editor LRender (T.animacaoLR.modelos()). */
(function (T) {
  'use strict';
  if (!T.galeria) return;
  const CAB = `\\documentclass[aspectratio=169]{beamer}
\\usepackage[utf8]{inputenc}
\\usepackage[T1]{fontenc}
\\usepackage[brazil]{babel}
\\usepackage{amsmath,amssymb,amsthm}
\\usepackage{pgfplots}\\pgfplotsset{compat=1.18}
\\usetheme{Madrid}
\\setbeamertemplate{navigation symbols}{}
`;
  const M = [];
  const add = (grupo, icone, nome, desc, corpo, dica) => M.push({ id: 'a' + M.length, grupo, icone, nome, desc, dica, texto: () => CAB + corpo });

  add('Aulas', '🎓', 'Aula curta: definição, exemplo e resumo', 'Capa, motivação, definição, exemplo resolvido e resumo. Cada slide já tem a fala.', `\\title{Título da aula}
\\subtitle{Tema de hoje}
\\author{Seu nome}
\\date{}
\\begin{document}
\\frame{\\titlepage \\note{Olá! Neste vídeo vamos aprender o conceito de hoje de forma rápida e direta.}}
\\begin{frame}{Por que isso importa?}
  \\begin{itemize}
    \\item Aparece em muitos problemas
    \\item Simplifica contas longas
  \\end{itemize}
  \\note{Antes da definição, vale entender por que esse assunto aparece com tanta frequência e o que ele nos permite fazer.}
\\end{frame}
\\begin{frame}{Definição}
  \\begin{block}{Definição}
    Uma função $f$ é \\emph{contínua} em $a$ se $\\displaystyle\\lim_{x\\to a} f(x)=f(a)$.
  \\end{block}
  \\note{Dizemos que a função é contínua em a quando o limite de f de x, quando x tende a a, é igual ao valor da função em a.}
\\end{frame}
\\begin{frame}{Exemplo}
  Calcule $\\displaystyle\\lim_{x\\to 2}(x^2+1)$.
  \\[ \\lim_{x\\to 2}(x^2+1)=2^2+1=5 \\]
  \\note{Como a função é um polinômio, basta substituir x por dois. Dois ao quadrado mais um dá cinco.}
\\end{frame}
\\begin{frame}{Resumo}
  \\begin{enumerate}
    \\item Definição de continuidade
    \\item Como verificar com limites
  \\end{enumerate}
  \\note{Para resumir: vimos a definição de continuidade e como verificá-la usando limites. Até a próxima!}
\\end{frame}
\\end{document}
`);
  add('Aulas', '∎', 'Demonstração de teorema', 'Enunciado, ideia da prova, passos e conclusão.', `\\title{Demonstração do teorema}
\\author{Seu nome}
\\date{}
\\newtheorem{teo}{Teorema}
\\begin{document}
\\frame{\\titlepage \\note{Vamos demonstrar um resultado clássico, passo a passo.}}
\\begin{frame}{Enunciado}
  \\begin{teo}
    Se $a,b>0$, então $\\dfrac{a+b}{2}\\ge\\sqrt{ab}$.
  \\end{teo}
  \\note{O teorema diz que a média aritmética de dois números positivos é sempre maior ou igual à média geométrica.}
\\end{frame}
\\begin{frame}{Ideia da prova}
  Partir de $(\\sqrt a-\\sqrt b)^2\\ge 0$.
  \\note{A ideia é começar de uma desigualdade que sabemos ser verdadeira: um quadrado nunca é negativo.}
\\end{frame}
\\begin{frame}{Prova}
  \\begin{align*}
    (\\sqrt a-\\sqrt b)^2 &\\ge 0\\\\
    a-2\\sqrt{ab}+b &\\ge 0\\\\
    \\frac{a+b}{2} &\\ge \\sqrt{ab}
  \\end{align*}
  \\note{Desenvolvendo o quadrado, obtemos a menos duas vezes a raiz de a b mais b, maior ou igual a zero. Passando o termo do meio para o outro lado e dividindo por dois, chegamos à desigualdade desejada.}
\\end{frame}
\\begin{frame}{Conclusão}
  A igualdade vale se, e somente se, $a=b$. \\hfill $\\blacksquare$
  \\note{A igualdade acontece exatamente quando a é igual a b. Isso conclui a demonstração.}
\\end{frame}
\\end{document}
`);
  add('Aulas', '✏', 'Resolução de exercício passo a passo', 'Enunciado, estratégia, cálculo em etapas e verificação da resposta.', `\\title{Exercício resolvido}
\\author{Seu nome}
\\date{}
\\begin{document}
\\frame{\\titlepage \\note{Vamos resolver um exercício calmamente, explicando cada passo.}}
\\begin{frame}{Enunciado}
  Resolva a equação $x^2-5x+6=0$.
  \\note{O exercício pede para resolver a equação x ao quadrado menos cinco x mais seis igual a zero.}
\\end{frame}
\\begin{frame}{Estratégia}
  Fatorar o trinômio procurando dois números de soma $5$ e produto $6$.
  \\note{Vamos procurar dois números cuja soma seja cinco e cujo produto seja seis.}
\\end{frame}
\\begin{frame}{Resolução}
  \\begin{align*}
    x^2-5x+6&=0\\\\
    (x-2)(x-3)&=0\\\\
    x=2\\ \\text{ou}\\ x&=3
  \\end{align*}
  \\note{Os números dois e três servem. Então a equação fatora como x menos dois vezes x menos três. Cada fator igual a zero dá uma solução: x igual a dois ou x igual a três.}
\\end{frame}
\\begin{frame}{Verificação}
  $2^2-5\\cdot 2+6=0$ \\quad e \\quad $3^2-5\\cdot 3+6=0$.
  \\note{Para conferir, substituímos os dois valores na equação original e obtemos zero nos dois casos.}
\\end{frame}
\\end{document}
`);
  add('Aulas', '📈', 'Resultados: gráfico e tabela', 'Slide com gráfico pgfplots e outro com tabela de dados.', `\\title{Resultados}
\\author{Seu nome}
\\date{}
\\begin{document}
\\frame{\\titlepage \\note{Apresento a seguir os principais resultados.}}
\\begin{frame}{Comportamento da função}
  \\begin{center}
  \\begin{tikzpicture}
    \\begin{axis}[width=9cm, height=5.5cm, xlabel=$x$, ylabel=$y$, grid=major]
      \\addplot[blue, thick, domain=0:6, samples=80]{x^2/6};
    \\end{axis}
  \\end{tikzpicture}
  \\end{center}
  \\note{O gráfico mostra que a função cresce de forma cada vez mais rápida à medida que x aumenta.}
\\end{frame}
\\begin{frame}{Tabela de valores}
  \\begin{center}
  \\begin{tabular}{c|cccc}
    $x$ & 0 & 2 & 4 & 6\\\\ \\hline
    $f(x)$ & 0 & 0{,}67 & 2{,}67 & 6
  \\end{tabular}
  \\end{center}
  \\note{A tabela confirma a leitura do gráfico, com alguns valores numéricos.}
\\end{frame}
\\begin{frame}{Conclusão}
  Crescimento quadrático.
  \\note{Concluímos que o crescimento é quadrático. Obrigado pela atenção.}
\\end{frame}
\\end{document}
`);

  T.modelosAnimacao = {
    lista: M,
    abre() {
      const usa = async it => {
          const pasta = (T.pastas && T.pastas.raiz && T.pastas.raiz()) || (T.S.caminho ? T.S.caminho.replace(/[\\/][^\\/]*$/, '') : '');
          const d = await T.post('/api/dialogo', { salvar: true, pasta, nome: 'video_' + it.nome.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 24) + '.tex', tipo: 'tex' }).catch(() => ({}));
          if (!d.caminho) return;
          const cam = /\.tex$/i.test(d.caminho) ? d.caminho : d.caminho + '.tex';
          const r = await T.post('/api/salvar', { caminho: cam, texto: it.texto(), forcar: true });
          if (r && r.erro) return T.aviso('Não consegui salvar: ' + r.erro, 5000);
          if (T.pastas) T.pastas.atualiza();
          T.animacaoArq.abre(cam); T.aviso('Modelo criado: ' + cam.split(/[\\/]/).pop(), 3500);
      };
      T.galeria({
        chave: 'slides', titulo: 'Modelos de vídeo de slides', sub: 'beamer com a fala de cada slide em \\note{…}', itens: M, aoEscolher: usa,
        arquivo: { accept: '.tex', valida: t => (/\\documentclass/.test(t) ? '' : 'O arquivo precisa ser um .tex completo (com \\documentclass).'), usar: u => usa({ nome: u.nome, texto: () => u.conteudo }) },
      });
    }
  };
})(window.WTeX);
