# Biblioteca (TexAnalyst)

A área **Biblioteca** abre o TexAnalyst dentro do WTeX. Ele é um programa ao lado do WTeX e é opcional.

## Textos

- Escolha a pasta dos artigos em PDF e use **Escanear pasta**.
- A análise de um artigo encontra definições, teoremas, lemas, demonstrações e outros enunciados, em inglês e em português.
- **Organizar** renomeia os arquivos pelo título e os arruma em pastas. Há prévia antes e opção de desfazer.
- O botão de cantos, no alto, troca entre caixas arredondadas, intermediárias (o padrão) e retas.

## Arquivos LaTeX

- **Adicionar LaTeX…** recebe arquivos `.tex` (com os `.sty`, `.cls`, `.bib`, `.bbl` e figuras) ou um `.zip`/`.tar.gz` do projeto. **Escanear pasta** também acha os `.tex` principais.
- O projeto é compilado numa pasta separada, sem permitir que ele execute programas e sem instalar pacotes. Os enunciados vêm do código, com as equações em LaTeX.
- Se a compilação falhar e houver um PDF ao lado, a análise usa o PDF.

## Referências

- **Baixar referência** aceita título, DOI ou número do arXiv. Só baixa quando o resultado é o que você pediu e há cópia livre; senão mostra o link do DOI ou abre a pesquisa no Google.
- No artigo, as citações como [3] e os itens da bibliografia são clicáveis. **Referências**, no alto, lista tudo, e **Pesquisar todas** procura cada uma, só quando você clica.
- Citações no formato (Autor, ano) não ficam clicáveis.
- **Diagrama das referências** desenha quem cita quem entre os artigos mostrados.

## Salvar e abrir sessão

- **Salvar sessão** grava num arquivo `.wsessao` as análises, as relações e os diagramas dos artigos mostrados. Os PDFs não vão no arquivo. Também dá para salvar **um diagrama só**, no menu **⋯** dele.
- **Abrir sessão** pede o arquivo e a pasta com os **mesmos PDFs**. Cada artigo é reconhecido pelo conteúdo, então o nome e a pasta podem ser outros. Nada do que você já tem é apagado.

## Ler um artigo

![Os enunciados marcados na página e a lista ao lado (artigo de exemplo).](img/biblioteca-artigo.png)

- Cada enunciado encontrado aparece marcado na página. Confira o texto, porque a leitura automática pode errar.
- É possível corrigir o texto, reler as caixas, voltar ao texto automático ou marcar um enunciado à mão.
- **Ler equações (OCR)** lê as fórmulas com o motor escolhido em **OCR**.
- **Detectar relações** procura citações entre os enunciados, como "pelo Lema 2".

## Enunciados

Lista os enunciados de todos os artigos, com filtro por tipo, por artigo e por texto.

## Diagramas

![Trocar o formato das setas e arrastar um cartão: as setas se refazem.](img/diagrama-setas.gif)

Mapas de enunciados ligados por relações como "usa", "implica" e "generaliza".

- A lista mostra os diagramas da pasta escolhida em **Textos**. O **✕** no canto do bloco exclui, com confirmação.
- **Enunciados** e **Nota** acrescentam cartões. **Conectar**: clique na origem e depois no destino, ou arraste da bolinha na borda do cartão.
- O **botão direito** num cartão, numa seta ou no fundo abre as ações.
- O menu **🎨 Estilo** reúne o formato das setas (em ângulo, reta ou curva), o estilo das caixas, o sentido das relações e a organização. Nos três formatos, as setas se ajustam para não passar por cima nem por baixo dos cartões, e se refazem quando você arrasta um cartão.
- As setas seguem da esquerda para a direita. Num diagrama antigo, use **Arrumar tudo**.
- **Idioma do diagrama**, no menu Estilo: o do material, português, inglês, francês ou espanhol.
- Clique numa seta para mudar a relação, o nome ou o formato só dela.
- Quando o nome de uma seta não cabe em lugar livre, ele aparece ao passar o mouse.
- **Estilo** também arruma os cartões; em **Exportar** há imagem PNG, PDF, SVG, animação (HTML ou SVG) e cópia como Mermaid.
- O seletor de **animação** faz um fluxo percorrer as setas no sentido em que foram desenhadas.

## Construtor

Monta um artigo com os enunciados escolhidos e o texto que você escrever entre eles.

- Escolha o modelo, o idioma, o título e as opções à esquerda.
- Arraste os blocos para reordenar.
- O programa gera o .tex com a bibliografia e compila o PDF.
- É possível traduzir tudo para português ou inglês. Revise a tradução.
