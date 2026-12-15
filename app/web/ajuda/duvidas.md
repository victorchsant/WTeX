# Quando algo não funciona

## O PDF não compila

1. Abra a lista de problemas, no botão no alto, e comece pelo primeiro erro.
2. Veja a aba **Log**, em Ferramentas.
3. Se faltar um pacote, aceite a instalação ou instale pelo MiKTeX ou TeX Live.
4. Se aparecer que o LaTeX não foi encontrado, instale o MiKTeX ou o TeX Live.

## O PDF parece desatualizado

Compile de novo ou use o botão de atualizar da guia PDF. Se o PDF estiver aberto em outro programa, o WTeX pode não conseguir gravar a cópia ao lado do .tex.

## A compilação rápida não acontece

Ela só vale a partir da compilação seguinte a uma sem erros, e apenas com MiKTeX e pdfLaTeX. Sem o pacote `mylatexformat` do MiKTeX, o WTeX compila como sempre. Para desligar o recurso, defina a variável de ambiente `WTEX_SEM_FMT=1`.

## Uma tradução ou um OCR saiu errado

São leituras automáticas. Compare com o original. No OCR, experimente outro motor em **Motores de OCR**.

## O programa está lento

- Desligue o que não estiver usando: o LanguageTool e os modelos de OCR e de IA ocupam bastante memória.
- Feche guias de PDF grandes.
- Com 4 GB de memória, não use ao mesmo tempo LanguageTool, OCR pesado e Lean.

## Perdi uma alteração

Tente **↶**. Se o arquivo já foi fechado, procure uma cópia em `dados/backups`, na pasta do WTeX.

## Os exemplos mudaram

Menu ☰ > **Restaurar exemplos**.
