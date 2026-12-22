# Ferramentas

Abra com **Ctrl+Alt+F** ou pelo botão **Ferramentas**. As abas podem ser arrastadas para mudar a ordem.

## Revisar

Lê o documento e aponta problemas de referências, citações, .bib, figuras, enunciados, notação e estilo. Também mostra contagens. Não altera nada.

## Calcular

![Derivada com o passo a passo.](img/ferramentas-calcular.png)

Cálculo simbólico: álgebra, equações, sistemas, derivadas, integrais, limites, séries, matrizes e equações diferenciais. Várias operações mostram o passo a passo, que pode ser inserido no documento ou copiado. O botão **Calcular** também existe na janela de edição de uma fórmula.

- **Copiar tudo (LaTeX)** leva o resultado, a condição (quando houver) e todos os passos com os títulos. O documento precisa de `amsmath` e `amssymb`.
- **Copiar passos** e **Inserir passos (align\*)** levam só as contas num ambiente `align*`; **Copiar resultado**, só o resultado.
- Nas integrais, o logaritmo sai como `ln|u|` quando o argumento pode ser negativo. Na integral definida, os limites acompanham as substituições.

## Álgebra (Giac, Maxima e PARI/GP)

A guia **Álgebra** faz a mesma conta em até três programas e compara. Na primeira vez, abra **Programas** e clique em **Baixar e instalar**: cada um vem do site oficial, em versão fixa e conferida, e só quando você pedir.

| Programa | Bom para | Ocupa |
|---|---|---|
| **Giac** | cálculo e álgebra em geral; roda dentro do WTeX | 19 MB |
| **Maxima** | cálculo e álgebra em geral, com LaTeX | cerca de 300 MB |
| **PARI/GP** | teoria dos números, polinômios, muita precisão | 13 MB |

- Escolha a **operação**, escreva a expressão como numa calculadora (`x^2*sin(x)`, `pi`, `e^x`, `inf`, `ln(x)`) e clique em **Calcular** (Enter nos campos; Ctrl+Enter na expressão).
- Com dois ou mais resultados, o Giac diz se são **equivalentes** (nas primitivas, a menos de uma constante). **Verde**: a diferença simplificou a zero. **Amarelo**: só foi conferido em três pontos. **Vermelho**: deram diferente nos pontos testados. A comparação é uma ajuda, não uma prova, e o próprio Giac é um dos programas comparados.
- **Hipóteses** (como `n > 0`) servem ao Maxima e ao Giac. Se o Maxima precisar de uma, ele pergunta, e o WTeX pede que você a escreva em vez de escolher por você.
- **Inserir no documento** coloca o LaTeX do resultado. Em **comando enviado** aparece o que foi mandado a cada programa.
- Nem todo programa faz tudo: o PARI avisa quando a operação não é para ele.
- **Modo livre**: escreva na linguagem do programa.

> O PARI roda no modo seguro dele. O Maxima não tem modo protegido: a guia recusa comandos que mexem com arquivos e programas, o que evita acidentes, mas não é uma proteção completa. Não cole nesse campo código em que você não confia.

Para o Maxima, a instalação sem administrador precisa do **7-Zip** (só são extraídas as partes que fazem contas). Sem ele, instale o Maxima pelo instalador oficial: o WTeX o encontra. GAP, Singular, Macaulay2 e SageMath não estão integrados.

## Conferir contas

**Ctrl+Alt+K** confere as equações com o SymPy.

Também há o botão **✓** ao lado do bloco no Visual e do ambiente na guia TeX, quando há o que conferir, e **✓ Conferir** na janela da fórmula. Cada passo sai com ✓, ✗ ou ?; clicar leva à linha no TeX.

> Uma conta que não pôde ser provada não está necessariamente errada, e um teste numérico não é demonstração. Leia o motivo mostrado em cada resultado.

## Gráfico, Referências, Projeto e Log

- **Gráfico**: gera um gráfico para o documento.
- **Referências**: busca um trabalho por título, DOI ou arXiv, põe na lista, gera a entrada `.bib` e baixa o PDF, quando há cópia livre, para a pasta `Referências`, ao lado do documento. A busca usa a internet.
  - **Organizar a lista** muda o formato dos nomes (sobrenome antes, ABNT, AMS, APA), ordena, tira repetidas e, se você marcar, completa os dados pela internet. Primeiro mostra como fica; só muda com **Aplicar**.
  - **A–Z Ordem alfabética** ordena por sobrenome (sem contar "de", "da", "van", "von"), iniciais, coautores, ano e título.
  - **Sugestões para a lista** pesquisa todas as entradas e sugere correções, uma a uma.
  - A mesma ferramenta abre ao clicar no título das referências no Visual e em **Organizar ▾** na guia TeX. Ela trabalha sobre `thebibliography`, não sobre o arquivo `.bib`.
- **Projeto**: mostra a árvore dos arquivos ligados por `\input` e `\include`.
- **Log**: lê o log da última compilação: erros, referências indefinidas e linhas que passam da margem.

## Converter e Tabelas

- **Converter**: Word, ODT, Markdown, HTML, texto ou PDF para LaTeX; exporta para Markdown ou texto; passa de artigo para apresentação e o contrário. Revise o resultado, principalmente o que vem de PDF.
- **Tabelas**: fórmulas prontas, com busca.

## Gramática

- **Verificar uma frase**: digite uma frase para ver os problemas marcados, a sugestão e uma explicação. Quando não há explicação própria para a regra, o programa avisa.
- Verifica o documento, e pode verificar sozinho quando você para de digitar.
- Revisores: **LanguageTool** (vários idiomas, precisa de Java), **Harper** (só inglês) e as **Regras do WTeX**, embutidas. Os dois primeiros são baixados quando você pedir.
- Na revisão do documento, os apontamentos são sugestões: aparecem na ferramenta Gramática e sublinhados no TeX, e **não** entram no contador de alertas do alto.
- Nomes próprios e siglas (pessoas, instituições, ruas, cidades, como em afiliações) não são apontados como erro de ortografia.

## Transferência

Histórico do que você copiou no WTeX, para fixar, editar, buscar e inserir de novo. Há um botão para parar de gravar, útil ao copiar algo sigiloso.

## Tradução

- Traduz um trecho ou o parágrafo do cursor, com prévia, sem enviar nada para fora do computador depois que os modelos foram baixados.
- **Traduzir o documento inteiro** grava um arquivo novo; o original não muda. As células de tabelas são traduzidas uma a uma.
- O botão direito também oferece **Traduzir**.

> Tradução automática erra. Revise o texto, os destaques e as tabelas.

## IA do texto

Revisar, melhorar, traduzir, corrigir LaTeX, continuar, explicar, conferir demonstração ou fazer um pedido livre.

- Funciona com um serviço de IA, usando a sua chave, ou com um modelo no seu computador.
- **Ver o que será enviado** mostra o conteúdo antes. Com serviço externo, o texto enviado sai do seu computador.
- O texto só muda quando você clica em **Aplicar**, e dá para desfazer.
- Em "Conferir demonstração", o que for só conta pode ser resolvido pelo SymPy, sem IA.

## Ver o texto desenhado (TeX | Visual)

Nos campos das ferramentas que recebem ou mostram texto com LaTeX há o botão **TeX | Visual** (Calcular, Gramática, Tradução, Converter, Transferência, WLean e a ferramenta de IA). No Visual, o texto é desenhado como no modo Visual do editor, com as fórmulas em KaTeX e usando os comandos e ambientes do documento aberto. O texto em si não muda; um duplo clique no desenho volta ao código. A escolha é lembrada em cada campo.

## WLean

Verificação formal com o **Lean**. Monta um dossiê dos enunciados, verifica código Lean e tenta completar partes que faltam, sozinho ou com ajuda de IA. Precisa da instalação do Lean, que ocupa cerca de 10 GB e é feita só quando você pedir.

> O Lean confere o código Lean. Que esse código diga o mesmo que o seu enunciado é uma verificação que você precisa fazer.

### Ligações (quem usa o quê)

Monta um grafo das definições, teoremas, lemas e equações do documento a partir dos `\ref` e `\eqref`. Um `\eqref` para uma equação que está dentro de outro resultado liga os dois. Mostra também dependências circulares, referências a rótulos que não existem e resultados que ninguém cita. A figura pode ser copiada em TikZ ou Mermaid.

> Sem referência escrita não há ligação: o WTeX não deduz pelo sentido das frases. As ligações entre contas são um indício, para conferir.

**Criar diagrama no TexAnalyst** põe o grafo na sua biblioteca como um diagrama novo, com um cartão por item, para arrumar, anotar e exportar lá. Um diagrama que já existe não é sobrescrito.

### Formalizar e provar a partir do Dossiê

Em cada resultado da lista do Dossiê há **Formalizar** e **Formalizar e provar**. Antes de enviar, o WTeX mostra para qual serviço o texto vai. A IA só pode escrever a prova: se ela mudar o enunciado de um teorema ou uma definição, ou acrescentar comandos como `variable` e `notation`, a resposta é recusada. Confira sempre se o enunciado em Lean diz o mesmo que o do seu texto.

### Lean → LaTeX

Em "Verificar em Lean", escreve um **rascunho** em português que explica as demonstrações. As fórmulas vêm do próprio Lean; os passos que o conversor não conhece ficam destacados em amarelo, e o `.tex` guarda em comentário a tática e o objetivo de cada passo. Depois de revisar o texto (à mão ou com IA), use **Conferir fórmulas** para ver se alguma sumiu, mudou ou foi acrescentada.

> É um rascunho. O que `simp`, `omega`, `linarith` e outras automações fazem por dentro não aparece no texto. O conferidor olha as fórmulas, não o sentido das frases.
