# Código TeX, compilação e PDF

## Guia TeX

- Mostra o arquivo inteiro. O que você digita entra no documento depois de uma pausa, ou com **Aplicar**.
- **Organizar** indenta por ambiente e tira espaços sobrando.
- **Aa** muda as cores da sintaxe, a fonte e o tamanho.
- **Destacar** pinta um trecho só na tela: nada é escrito no .tex.
- **Ambientes** colore o fundo de cada enunciado e demonstração.
- **Tab** recua as linhas selecionadas; **Shift+Tab** desfaz o recuo.
- Em **Aa > Editor** há duas opções: **Atual** (padrão) e **CodeMirror**. Com o CodeMirror, a linha comprida quebra na tela continuando alinhada ao recuo dela; o arquivo não muda.

## Compilar

![Clique em Compilar: o botão gira e o PDF aparece ao lado.](img/compilar.gif)

Clique em **Compilar** ou aperte **F5**. O PDF aparece na guia PDF.

**Compilação rápida.** Depois de uma compilação sem erros, o WTeX prepara em segundo plano a parte do preâmbulo, e a compilação seguinte costuma ser bem mais rápida.

- Vale com o MiKTeX e o pdfLaTeX.
- Se o preâmbulo ou um arquivo local usado por ele mudar, o WTeX volta ao modo normal e prepara de novo.
- Se a compilação rápida apresentar qualquer problema, o WTeX compila do jeito normal, e é esse resultado que vale.
- Índice remissivo, `minted`, `biblatex` e alguns outros ficam fora da parte preparada.

**Vários arquivos.** Numa parte, a linha `% !TEX root = ../main.tex` faz o WTeX compilar o arquivo principal.

**Pacotes que faltam.** O WTeX mostra a lista e pergunta se deve instalar pelo gerenciador do seu LaTeX, o que precisa de internet. Em **Configurações > Documento** você escolhe: perguntar, instalar sozinho ou não instalar.

## Guia PDF

- **Zoom**: botões no canto, ou Ctrl + roda do mouse.
- **Lupa**: clique e segure sobre a página; a roda do mouse muda o aumento. A imagem aparece logo e, em seguida, fica um pouco mais fina.
- A seta ▾ mostra o ajuste à largura ou à página, as cores do PDF na tela e a lupa (aumento e tamanho).
- **PDF escuro**: as cores são invertidas só na tela; o arquivo não muda. As fotos continuam com as cores originais, também dentro da lupa. Gráficos e desenhos de fundo branco são invertidos junto com a página.
- Ao mudar o tamanho da área ou o zoom, as páginas são redesenhadas no tamanho novo.
- O botão de dividir a tela mostra um segundo PDF embaixo, só para leitura.
- **+** abre outros PDFs em novas guias. Arraste as guias para reordenar. Elas têm sempre a mesma largura; quando falta espaço, os botões descem para a linha de baixo.
- Os links do PDF funcionam quando o documento usa `hyperref`.
- **OCR** lê o texto e as fórmulas de um trecho do PDF, para copiar como TeX, ou do PDF inteiro, numa guia nova. Os motores são escolhidos e baixados em **Motores de OCR**.

## Ir do texto ao PDF e voltar

- **Ctrl+Alt+P**, ou o botão **↗ PDF**, leva ao ponto do PDF que corresponde ao que você está editando.
- Na guia TeX, **Ver no PDF** ou Ctrl+clique no código.
- No PDF, Ctrl+clique ou o botão direito levam de volta ao TeX ou ao Visual.
- Num PDF avulso que é outro texto, a opção de localizar não aparece.

## Buscar

**Ctrl+F** busca no painel em uso: Visual, TeX ou PDF. **F3** e **Shift+F3** vão à próxima e à anterior. No Visual e no TeX também é possível substituir. A troca no Visual nunca mexe em fórmulas nem em comandos. Enquanto você digita, os resultados só são **marcados** e a tela fica onde está (o resultado atual é o que está à vista, ou o primeiro dali para baixo); **Enter** ou ↓ leva até eles.

**Depois de compilar**, o PDF abre no ponto em que você está no Visual ou no TeX (no que usou por último, se os dois estiverem à vista). No começo do documento, ele abre no começo.

**Problemas (✖ no alto):** cada aviso mostra a linha, a coluna e o trecho com o ponto marcado; nos que falta fechar `}` ou `$`, mostra também onde o fechamento entra (passe o mouse nas correções para comparar). Clicar no trecho leva ao caractere no TeX, com um anel piscando. Nos erros de compilação, o WTeX usa o ponto em que o LaTeX parou ou, numa chave sem par, o lugar achado no texto. A janela de uma equação marca o `{` ou outro sinal sem par; clicar leva o cursor até ele.
