# WTeX Ecosystem

[English](README.md) · **Português**

Editor de LaTeX e ferramentas para matemática e ciências exatas, rodando no seu computador.

| Parte | Área | O que faz |
|---|---|---|
| **WTeX Editor** | Documento | modos Visual, Híbrido e TeX, PDF, ferramentas de cálculo, conferência, gramática, tradução, IA e Lean |
| **TexAnalyst** | Biblioteca | artigos em PDF, enunciados, diagramas e OCR (`texanalyst/`; **opcional**) |
| **Wgeometry** | Gráfico | desenho 2D/3D, funções e simulações |
| **LRender** | Animação | Apresentação (Beamer) e Editor de Vídeo |

| | |
|---|---|
| **WTeX Editor** (Documento)<br>![WTeX Editor](docs/gifs/capa_editor.gif) | **TexAnalyst** (Biblioteca)<br>![TexAnalyst](docs/gifs/capa_biblioteca.gif) |
| **Wgeometry** (Gráfico)<br>![Wgeometry](docs/gifs/capa_wgeometry.gif) | **LRender** (Animação)<br>![LRender](docs/gifs/capa_lrender.gif) |

> Versão em desenvolvimento. Testado apenas no Windows 10. Linux e macOS: scripts prontos, mas **ainda não testados** nesses sistemas (o repositório roda um teste automático no Linux a cada envio).

Guia completo: [instalação](docs/pt-BR/INSTALACAO.md) · [requisitos](docs/pt-BR/REQUISITOS.txt). Sobre cada parte: [WTeX Editor](docs/pt-BR/partes/wtex-editor.md) ·
[TexAnalyst](docs/pt-BR/partes/texanalyst.md) · [Wgeometry](docs/pt-BR/partes/wgeometry.md) · [LRender](docs/pt-BR/partes/lrender.md).

## Instalação (Windows)

**Pelo instalador** (`WTeX-Eco-Setup-x.y.exe`, sem nenhum `.bat`): instale antes o Python (recomendado o 3.12) e uma distribuição LaTeX; o instalador procura os
dois, deixa escolher a pasta e os recursos e, se você quiser, associa os arquivos. Depois, abra o WTeX pelo menu Iniciar ou pelo atalho da área de trabalho. Como gerá-lo: `empacotamento/windows/LEIA-ME.md`.

**Pela pasta do projeto** (para quem baixa o código):

1. Instale o [Python](https://www.python.org/downloads/) 3.10 ou mais novo e uma distribuição LaTeX (MiKTeX ou TeX Live).
2. Rode `instalar.bat` (instala as bibliotecas de `requirements.txt`).
3. Abra com `iniciar.bat`.
4. O que for opcional (dicionários, modelos de OCR e tradução, vozes, gramática, Lean…) é baixado de dentro do programa,
   só quando você pedir, das fontes de cada projeto. Para os recursos extras em Python: `requirements-opcionais.txt`.

## Instalação (Linux e macOS, experimental)

Na pasta do projeto, em um terminal:

```sh
sh instalar.sh --so-conferir    # mostra o que falta, sem instalar nada
sh instalar.sh --dependencias   # mostra o comando do seu sistema (apt, dnf, pacman, zypper, brew) e pergunta se pode rodá-lo
sh instalar.sh                  # cria o ambiente Python na pasta e instala as bibliotecas
sh instalar.sh --atalho         # (Linux) coloca o WTeX no menu de aplicativos
sh iniciar.sh                   # abre o WTeX
```

Precisa de Python 3.10+, TeX Live e poppler-utils; o Chrome, Chromium ou Edge dão a janela própria (sem eles abre no navegador
padrão). Detalhes e limites: [Linux](empacotamento/linux/LEIA-ME.md) · [macOS](empacotamento/macos/LEIA-ME.md).

## Em ação

(Documento de exemplo inventado, gravado no próprio WTeX. A interface existe em português e inglês: menu ☰ > Idioma da interface.)

**Três modos no mesmo documento.** Visual (texto e fórmulas sem código), Híbrido (texto direto; a fórmula abre uma janela com o código) e TeX.

![Os três modos](docs/gifs/modos.gif)

**PDF ligado ao texto.** Compile e clique com o botão direito em qualquer ponto do PDF: o editor leva você ao trecho correspondente.

![Do PDF para o texto](docs/gifs/pdf_localizar.gif)

**Conferir contas.** O SymPy confere as igualdades do documento e, quando uma conta está errada, mostra o valor certo e a pista.

![Conferir contas](docs/gifs/conferir_contas.gif)

**Calcular com passo a passo.** Simplifica, deriva, integra e devolve LaTeX pronto para colar, com as regras usadas em cada passo.

![Calcular](docs/gifs/calcular.gif)

**Revisar o documento.** Referências sem uso, enunciados sem demonstração, notação, estilo e números do texto, sem alterar o arquivo.

![Revisar](docs/gifs/revisar.gif)

**Gráficos.** Funções com parâmetros animados, desenho 2D, 3D, simulações, TikZ e Matplotlib.

![Gráfico de função](docs/gifs/grafico_funcao.gif)

## Pastas

| Pasta | Conteúdo |
|---|---|
| `app/` | o programa: servidor local em Python e a interface em `app/web/` (a Ajuda está em `app/web/ajuda/`; o Editor de Vídeo, em `app/lrender/` e `app/web/lrender/`) |
| `texanalyst/` | o TexAnalyst (modo Biblioteca) |
| `exemplos/`, `exemplos_originais/`, `biblioteca/` | exemplos (as cópias originais servem para "Restaurar exemplos") |
| `testes/` | testes (`python testes
odar.py`; ver `testes/LEIA-ME.md`) |
| `desenvolvimento/` | ferramentas para quem desenvolve (dicionários, CSS de exportação) |
| `empacotamento/` | instalador do Windows; scripts experimentais de Linux e macOS |
| `docs/` | instalação, requisitos de máquina e uma página para cada parte (em inglês; `docs/pt-BR/` guarda as versões em português) |

Ficam **fora do Git** (veja `.gitignore`): `dados/` (tudo o que é do usuário), `modelos_ocr/`, `app/libs/` e `particular/`.
Onde o programa procura cada coisa está em `app/caminhos.py`.

## Licença

Copyright (C) 2026 Víctor Chaves Santos

`SPDX-License-Identifier: AGPL-3.0-or-later`

Software livre sob a **GNU Affero General Public License, versão 3 ou posterior** (`LICENSE`), com a
[permissão adicional para o que o usuário gera](LICENSE-EXCEPTION.md). Sem nenhuma garantia.

- **Documentos, figuras, programas e vídeos que você criar com o WTeX são seus**, inclusive para uso comercial (ver a permissão).
- Quem distribuir o WTeX, modificado ou não, ou oferecer uma versão modificada pela rede, precisa oferecer o código-fonte sob a mesma licença.
- A licença do código **não autoriza usar o nome ou o logotipo do WTeX para se passar pelo projeto original**.
- Componentes, modelos, vozes e dados de terceiros têm **as próprias licenças** (`THIRD_PARTY.md`). Algumas vozes não permitem uso comercial.

## Segurança

O WTeX é um programa com um servidor local (só `127.0.0.1`) que aceita pedidos apenas da própria página. Ele executa
LaTeX, Python (Gráfico e Animação) e Lean com os arquivos que você abrir: abra apenas arquivos de que você confia.
