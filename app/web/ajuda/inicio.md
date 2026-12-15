# Primeiros passos

O WTeX é um editor de LaTeX com ferramentas para matemática e ciências exatas. Ele roda no seu computador.

## As quatro áreas

![A área Documento: a estrutura à esquerda, o modo Visual no meio e o PDF à direita.](img/visao-geral.png)

No alto da janela ficam as quatro áreas. Cada uma tem um atalho.

| Área | Parte | Para quê | Atalho |
|---|---|---|---|
| Biblioteca | TexAnalyst | artigos em PDF, enunciados, diagramas e OCR | Ctrl+Alt+4 |
| Documento | WTeX Editor | escrever e compilar LaTeX | Ctrl+Alt+1 |
| Gráfico | Wgeometry | desenho 2D e 3D, funções e simulações | Ctrl+Alt+2 |
| Animação | LRender | apresentação em Beamer e Editor de Vídeo | Ctrl+Alt+3 |

Sobre cada uma: [Editar o documento](#modos), [Biblioteca](#biblioteca), [Gráfico](#grafico) e [Animação](#animacao).

Quando a janela fica estreita, a barra de cima se ajusta: **Modo Híbrido** vira **Híbrido** (o mesmo com Visual e TeX) e as áreas viram um botão só, com a área atual; clique nele para escolher outra. Se ainda faltar espaço, saem o botão do tema e o do modo; as duas opções passam para o menu ☰. No extremo, saem também o logo e os botões ↶ ↷ (Ctrl+Z e Ctrl+Y continuam valendo). Com espaço de novo, tudo volta.

## Abrir arquivos

O **+** ao lado das guias, o menu ☰ > **Abrir** e **Ctrl+O** aceitam vários arquivos de uma vez:

| Tipo | Onde abre |
|---|---|
| `.tex` | numa guia de documento |
| Arquivos do LaTeX (`.sty`, `.cls`, `.bib`, `.bbl`, `.log`, `.aux`…) e de texto (`.txt`, `.md`, `.csv`, `.json`) | numa guia de documento, direto no código |
| PDF | na guia PDF, como no **+** de lá |
| Imagens (PNG, JPG, GIF, SVG, WebP) | num visor; com várias, use ‹ › ou as setas do teclado |

Só documentos `.tex` são compilados: com um `.bib` ou um `.log` aberto, o WTeX não compila, para não gravar arquivos por cima dos que já existem ao lado. Abrir um arquivo não o altera; ele só é gravado quando você edita.

Para mudar a ordem das abas abertas (arquivos ou PDFs), arraste a aba com o mouse; **Esc** cancela.

## O menu ☰

- **Novo documento**, **Abrir**, **Salvar** e **Salvar como**.
- **Modelos de instituições (teses)**.
- **Exportar o Visual como HTML**: grava um único arquivo .html com o que aparece no Visual.
- **Salvar sessão** e **Abrir sessão**: guardam quais arquivos .tex e PDFs estão abertos.
- **Abrir sessão de exemplos**: abre de uma vez exemplos de todas as áreas. **Restaurar exemplos** volta os arquivos de exemplo ao original.
- **Configurações**: aparência, documento, painéis e barras, idiomas e corretor.
- **Atalhos de teclado**, **Ajuda** e **Sobre**.

## Seus arquivos

- O .tex é salvo sozinho pouco depois de cada alteração, periodicamente quando algo ficou pendente, ao minimizar e ao fechar.
- Um documento novo, ainda sem arquivo, fica como rascunho até você usar **Salvar**.
- Se o arquivo mudar fora do WTeX, o salvamento automático para e avisa. **Salvar** decide qual versão vale.
- Cópias anteriores ficam na pasta `dados/backups` do programa.
- Abrir e salvar sem editar não altera o arquivo. Editar um bloco só muda aquele bloco.
- O que o programa não entende, como macros especiais, aparece como trecho bruto e volta idêntico ao salvar.

## Desfazer

Os botões ↶ ↷ do alto valem para o Visual e para o TeX. Fora dos campos de texto, Ctrl+Z e Ctrl+Y fazem o mesmo.

> O WTeX executa LaTeX, Python (Gráfico e Animação) e Lean com os arquivos que você abre. Abra só arquivos em que você confia.

## Sobre o desenvolvimento

Desenvolvido com o Claude Code - Anthropic.
