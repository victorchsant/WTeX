# Editar o documento

## Três modos

O botão do modo, no alto, alterna entre os três.

- **Modo TeX**: cada bloco é editado pelo código LaTeX, com prévia.
- **Modo Visual**: texto e fórmulas são editados direto, sem código. As fórmulas são campos no meio da linha: clique nelas, digite `$` ou use Ctrl+M para criar uma.
- **Modo Híbrido**: o texto é editado como no Visual, mas ao clicar numa fórmula abre a janela com o código LaTeX.

**Comandos sem `$`** (Visual e Híbrido): ao digitar `\` no meio do texto, abre a janela **Comando LaTeX**. Escreva `ef{…}`, `\eqref{…}`, `\cite{…}` (com a lista de rótulos e obras), `	extbf{…}` ou outro comando; **Enter** aplica e o trecho entra no texto já pronto (clicar no texto também aplica; Esc cancela). Um comando que só existe na matemática, como `lpha`, entra entre `$…$` sozinho. Um código LaTeX **colado** no texto também é reconhecido.

Ao clicar para editar, o trecho clicado **continua no mesmo lugar da tela**, com o cursor nele. Num campo com muitas fórmulas (mais de 6, como uma demonstração longa), elas ficam desenhadas e o editor de cada uma abre quando você clica nela; por isso o campo abre depressa.

No Visual, um bloco só abre para edição se puder voltar ao código sem perder nada. Desenhos TikZ, algumas tabelas e outros trechos especiais são editados pelo código.

## Editar um bloco

![Clique no parágrafo, escreva e clique fora para aplicar.](img/editar-paragrafo.gif)

- Clique no texto, no enunciado, na demonstração, na seção ou na lista.
- Clicar fora aplica. **Esc** cancela. **Ctrl+Enter** aplica.
- O ponto em que você clicou fica no mesmo lugar da tela quando o campo abre, já com o cursor nele.
- A barra de ferramentas muda o tipo do bloco, põe negrito, itálico e listas e insere fórmula, equação, símbolo, figura, tabela, citação e referência.
- No Híbrido, clicar em `\ref` ou `\eqref` abre uma caixa só para a chamada. Clicar no número de um item de lista abre o código do ambiente no item clicado.

## Inserir coisas novas

![Passe o mouse entre dois blocos e clique no botão + para abrir os modelos.](img/botao-mais.gif)

![A lista de modelos, com busca.](img/lista-de-modelos.png)

- O botão **+**, entre os blocos e no fim do documento, abre os modelos prontos: texto, enunciados, estrutura, fórmulas, figura, tabela, citação e outros.
- Dentro de enunciados, demonstrações e listas há botões **+** na margem, para inserir no meio.
- **Imagens**: arraste o arquivo para o Visual. Ela é copiada para a pasta `figuras`, ao lado do .tex. O documento precisa já estar salvo num arquivo.
- **Destaque**: selecione o trecho e use **Destaque** na barra ou no botão direito, para fundo colorido ou cor do texto.

## Estrutura

A guia **Estrutura** lista seções, enunciados, demonstrações e equações do arquivo.

- Clique num tipo, nos filtros, para mostrar ou esconder. O círculo escolhe a cor.
- Arraste um item para mudá-lo de lugar. Uma seção leva tudo o que está dentro dela, e um enunciado leva a demonstração que vem em seguida.
- Os botões de nível sobem ou descem o nível de uma seção. A numeração é refeita na hora.

## Configurar o documento sem código

O botão **Documento**, na barra, escolhe classe, tamanho da letra, papel, idioma, margens, título, autor, pacotes e tipos de enunciado. Tudo é escrito no preâmbulo e pode ser desfeito.

**Estilo dos enunciados** troca o visual das caixas de teorema e definição. A opção **Clássico** remove o estilo.

## Referências e citações

- Clique no título das referências para buscar um trabalho e organizar a lista (veja [Ferramentas](#ferramentas)).
- Parar o mouse sobre uma citação ou referência mostra a obra ou o que foi referenciado.
- O botão direito sobre a chamada leva ao `\label`, à obra, ao arquivo do `\input` ou à imagem.
- Ao digitar `\cite{`, `\ref{` ou `\eqref{` aparece a lista de opções. Setas escolhem; Enter ou Tab aceitam.
