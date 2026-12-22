# Erros, corretor e aparência

## Avisos do documento

![Uma referência digitada errada: o WTeX mostra a linha e sugere a correção.](img/problemas.png)

O botão no alto mostra quantos erros e avisos há. Clique para ver a lista, com a linha, a explicação e correções de um clique.

- Aponta, entre outros: chaves, `$` ou ambientes sem fechar, referências sem `\label`, citações sem obra, rótulos repetidos e erros de digitação em nomes de ambientes.
- Se a compilação falhar, a lista inclui o erro do LaTeX com a linha.
- O verificador nunca altera nada sozinho.
- Se ele acusar algo que o seu projeto aceita, use **ignorar** ou **todos assim**. Isso fica guardado por arquivo e pode ser desfeito no rodapé da lista.

A janela tem quatro abas: **LaTeX**, **Ortografia**, **Cruzamentos** e **Referências**.

## Aba Referências

Aponta o que pode prejudicar uma entrada da bibliografia (`thebibliography` e as entradas citadas do `.bib`):

- **Erros:** entrada vazia ou com o texto de exemplo, dado por preencher (`??`, TODO), chaves desencontradas, `&`, `#`, `%` ou `_` sem barra, chave repetida.
- **Avisos:** falta de autor, título ou ano, não dizer onde o trabalho saiu, a mesma obra duas vezes.
- DOI, link, volume, número e páginas **não são exigidos**.

A conferência é feita no seu computador. **Pesquisar a lista e sugerir** procura cada entrada na internet, só quando você clica, e cada troca depende do seu aceite.

## Corretor ortográfico

- Em **Configurações > Idiomas e corretor** você liga o corretor e marca os idiomas.
- Os dicionários que faltarem são baixados quando você pedir.
- Botão direito na palavra sublinhada: sugestões, adicionar ao dicionário ou ignorar.
- Comandos, fórmulas e comentários não são verificados.

Para gramática, veja a aba Gramática em [Ferramentas](#ferramentas).

## Painéis

- Arraste uma guia para a barra de outra para juntá-las, ou para a borda de uma coluna para criar outra.
- Arraste para a parte de cima ou de baixo de um painel para dividir a coluna.
- **Configurações > Painéis e barras** fecha e reabre painéis e restaura a disposição padrão.
- **Ctrl+Shift+B** esconde e mostra todas as barras. **F11** liga a tela cheia.

## Aparência e idioma

- **Configurações > Aparência**: tema automático, claro, escuro ou personalizado; cor dos detalhes; ícones coloridos, em preto e branco ou sem ícones; estilo reto.
- No tema automático, o programa fica claro das 6h às 18h e escuro no restante.
- **Idioma da interface**: português ou inglês. A tradução da interface é parcial, e esta ajuda está só em português. O seu documento não é traduzido.

## Símbolos

A guia **Símbolos** tem uma paleta com busca, por exemplo `subset` ou `arrow`. Clique para inserir no campo em edição. Sem campo aberto, o comando é copiado.
