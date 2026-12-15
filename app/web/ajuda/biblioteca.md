# Biblioteca (TexAnalyst)

A área **Biblioteca** abre o TexAnalyst dentro do WTeX. Ele é um programa ao lado do WTeX e é opcional.

## Biblioteca

- Escolha a pasta dos artigos em PDF e use **Escanear pasta**.
- A análise de um artigo encontra definições, teoremas, lemas, demonstrações e outros enunciados, em inglês e em português.
- **Organizar** renomeia os arquivos pelo título e os arruma em pastas. Há prévia antes e opção de desfazer.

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

- **Enunciados** e **Nota** acrescentam cartões. **Conectar**: clique na origem e depois no destino.
- O seletor **Seta** escolhe o formato: em ângulo, reta ou curva. Nos três, as setas se ajustam para não passar por cima nem por baixo dos cartões, e se refazem quando você arrasta um cartão.
- Clique numa seta para mudar a relação, o nome ou o formato só dela.
- Quando o nome de uma seta não cabe em lugar livre, ele aparece ao passar o mouse.
- **Organizar** arruma os cartões; **Mermaid** copia o diagrama como texto.

## Construtor

Monta um artigo com os enunciados escolhidos e o texto que você escrever entre eles.

- Escolha o modelo, o idioma, o título e as opções à esquerda.
- Arraste os blocos para reordenar.
- O programa gera o .tex com a bibliografia e compila o PDF.
- É possível traduzir tudo para português ou inglês. Revise a tradução.
