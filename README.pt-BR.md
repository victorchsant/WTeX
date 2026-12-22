# WTeX Ecosystem

[English](README.md) · **Português**

### [⬇ Baixar para Windows](https://github.com/victorchsant/WTeX/releases/download/v0.1/WTeX-Eco-Setup.exe)

`WTeX-Eco-Setup.exe`, cerca de 6,5 MB · [todos os downloads](https://github.com/victorchsant/WTeX/releases) · na primeira execução o Windows pode avisar que o editor é desconhecido (o instalador ainda não é assinado): escolha **Mais informações > Executar assim mesmo**.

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

## Funcionalidades

Legenda: ✅ feito e testado · 🧪 feito, só em parte testado (a nota diz o que falta) · 🗺️ planejado ou esperado.

### WTeX Editor (Documento)

**Escrita**
- ✅ Três modos de edição no mesmo documento: **Visual** (texto e fórmulas sem código; fórmulas editadas com MathLive e desenhadas com KaTeX), **Híbrido** (texto direto; a fórmula abre uma janela com o LaTeX e uma prévia ao vivo) e **TeX** (o arquivo inteiro, com cores de sintaxe e de ambientes).
- ✅ Edição sem reescrever o arquivo: o que o programa não entende volta idêntico, então o que você não tocou no `.tex` nunca muda.
- ✅ Enunciados e demonstrações (teoremas, lemas, definições, exemplos…) em blocos coloridos, reconhecidos pelo preâmbulo (`\newtheorem`, thmtools, estilos do amsthm), com campos de nome e rótulo e botões "+" para acrescentar campos entre os blocos.
- ✅ Vários arquivos, um por guia; painéis que se movem e se combinam (Estrutura, Pastas, Símbolos, Visual, TeX, PDF, Ferramentas), colunas divididas e disposição para janela estreita.
- ✅ Estrutura com filtros por tipo e cores; busca (Ctrl+F) no Visual, no TeX e nos PDFs; salvamento automático; desfazer/refazer; realce de pares e verificador de erros na guia TeX (`\\`, parênteses, ambientes).
- ✅ Menu Inserir (campos, figuras, tabelas, símbolos), formatação, listas, notas de rodapé, citações e referências cruzadas com autocompletar, configurações do documento (classe, idioma, título, pacotes, teoremas).
- ✅ Modelos: documentos, artigos, Beamer, cartas, provas, teses e dissertações (os modelos de universidades são baixados das próprias fontes), com miniaturas.
- ✅ Suporte a documentos com macros e pacotes próprios (macros de texto, de numeração, `longtable`/`tabularx`, condicionais), com preâmbulo pré-compilado para compilar rápido.

**PDF**
- ✅ Compila com o seu LaTeX (MiKTeX ou TeX Live) com SyncTeX: do PDF para o texto (botão direito > Localizar no Visual/TeX) e do texto para o PDF.
- ✅ Visor de PDF com várias guias, lupa, modo escuro só na exibição, links clicáveis, imagem nítida em telas de alta densidade e OCR de um trecho selecionado.
- ✅ Instalação automática de pacotes LaTeX que faltarem (pergunta antes, ou instala sozinho se você escolher).

**Ferramentas de matemática**
- ✅ **Conferir contas**: o SymPy verifica as igualdades do documento (bloco, seleção ou documento todo), mostra o valor certo e uma pista, e nunca altera o arquivo sozinho.
- ✅ **Calcular com passos**: simplificar, expandir, fatorar, derivar, integrar, limites, equações, sistemas, EDOs, séries, matrizes e determinantes, com as regras de cada passo e LaTeX pronto para colar; 14 tabelas de fórmulas.
- ✅ **Programas de álgebra** oferecidos de dentro do programa: Giac/Xcas, Maxima e PARI/GP.
- ✅ **Modo de conta pura** (o SymPy prova o que consegue e nada é enviado a uma IA), usado pelo conferidor de demonstrações.
- 🧪 **WLean**: Lean 4 + Mathlib instalados sob pedido; formalização com IA, "tentar fechar o sorry", dossiê, grafo de ligações e rascunhos de Lean para LaTeX. O Lean foi testado de verdade; a IA, só com um servidor falso.

**Ajuda à escrita**
- ✅ **Revisar**: rótulos sem uso, enunciados sem demonstração, notação, estilo e estatísticas do documento, sem alterar o arquivo.
- ✅ **Corretor ortográfico** com vocabulário de matemática e nomes de matemáticos; **gramática** com LanguageTool (offline), Harper (inglês, leve) ou as regras próprias do WTeX, com um campo "verificar uma frase" que explica cada problema.
- ✅ **Tradução** português ⇄ inglês ⇄ francês, offline (Argos/OPUS-MT): seleção, parágrafo ou o documento inteiro (um arquivo novo; fórmulas, bibliografia e TikZ ficam intactos).
- 🧪 **IA do texto** (revisar, melhorar, traduzir, corrigir LaTeX, continuar, explicar, conferir demonstração) por Anthropic, Google Gemini, OpenAI, DeepSeek, OpenRouter, Ollama, LM Studio ou llama.cpp; nada é enviado sem o clique. Testada só com um servidor falso (nunca com chave de verdade).
- ✅ **OCR** de fórmulas e texto em PDFs (TexTeller, pix2text-mfr, RapidLatexOCR) com janela de correção.
- ✅ **Converter** Word, ODT, Markdown, HTML, TXT e PDF para LaTeX; exportar Markdown/texto; Artigo ⇄ Beamer.
- ✅ **Referências**: busca por título, DOI ou arXiv, download de cópias livres, organização da lista (formato dos nomes, ordem alfabética, repetidas) e sugestões para a lista toda, só quando você clica.
- ✅ Janela **Avisos** com abas de LaTeX, ortografia, cruzamentos e referências.
- ✅ Entradas BibTeX, visão do projeto, log da compilação, tabelas e histórico da área de transferência ("Transferência").

### TexAnalyst (Biblioteca, opcional)
- ✅ Biblioteca de artigos em PDF: analisa cada artigo e acha teoremas, lemas, definições, exemplos e demonstrações (rótulos em inglês e português), guarda recortes e verificações.
- ✅ Lê projetos **LaTeX** (`.tex`, `.zip`): compila e tira os enunciados do próprio código.
- ✅ Citações clicáveis no PDF, download de referências e diagrama de quem cita quem.
- ✅ Aba Enunciados com filtros por tipo e por artigo; cada enunciado abre no PDF de origem.
- ✅ **Diagramas** de relações entre enunciados, com setas que desviam dos cartões, vários estilos de seta e fluxo animado nas setas; relações automáticas.
- ✅ Ações pelo botão direito, três estilos de caixa, exportação em PNG, PDF, SVG e animação, e **sessões** (análises e diagramas salvos em arquivo e reabertos sobre os mesmos PDFs).
- ✅ Gera um `.tex` a partir dos enunciados escolhidos; renomeia os PDFs pelo título e os organiza em pastas (com prévia e desfazer).
- ✅ OCR para páginas escaneadas e fórmulas (o mesmo do editor); rótulos extras que podem ser mostrados ou escondidos.

### Wgeometry (Gráfico)
- ✅ **Desenho 2D** (vetores, formas, diagramas, fluxogramas, conectores que desviam das caixas, guias de alinhamento) e **desenho 3D** (sólidos, agrupar, anéis de giro, espelhar, exportar SVG), com mais de 50 modelos prontos.
- ✅ **Funções**: curvas, funções no plano e no espaço, controles deslizantes com parâmetros animados (estilo GeoGebra), exportação como TikZ, pgfplots ou Matplotlib.
- ✅ **Simulações** por modelo ou por cena 2D/3D: mecânica, óptica, eletricidade, treliças, relatividade, vetores; exportação como programa pygame independente, Matplotlib ou TikZ; 15 modelos de educação matemática.
- ✅ TikZ Editor, Matplotlib e uma área de Python.
- 🧪 Janela pygame com o mouse (testada por código, não à mão).

### LRender (Animação)
- ✅ **Apresentação**: slides Beamer transformados em vídeo com narração.
- ✅ **Editor de Vídeo**: linha do tempo com fórmulas, passos de equação, gráficos animados, áreas sob a curva, vetores, formas e texto (com peso animado), quadros-chave (posição, zoom, giro, opacidade, desfoque, cor), copiar/colar de animações, 5 aulas prontas e 27 modelos.
- ✅ Elementos de **matemática avançada**: curvas paramétricas, polares e implícitas, campos de vetores, superfícies 3D girando, geometria dinâmica, matrizes, grafos, distribuições e plano complexo; **cenas Manim prontas** (Pitágoras, transformação linear, seno no círculo, Taylor, superfícies e sólidos de revolução).
- ✅ Ferramentas de edição: seleção de vários, agrupar, alinhar e distribuir, bloquear, marcadores, máscara em forma, vídeo em reverso, fade e ducking no áudio, legendas a partir da narração, diagramas animados do TexAnalyst.
- ✅ Dois motores de render, **HTML** (Playwright + Chromium) e **Manim**; narração com vozes offline (Kokoro, Piper) e conferência de volume (LUFS).
- 🧪 Motor Manim (testado em projetos descartáveis; alguns efeitos passam pelo navegador); gravação de tela, câmera e voz (testada só com aparelhos simulados).

### No ecossistema todo
- ✅ Roda offline no seu computador; o servidor local só responde à própria página; os downloads só acontecem quando você pede.
- ✅ Interface em português e inglês (🧪 o inglês ainda não cobre a Biblioteca, o editor de vídeo e algumas mensagens), temas claro/escuro/automático, atalhos configuráveis.
- ✅ Instalador do Windows com as opções Essencial, Completa e Personalizada; instala para o usuário atual e nunca instala programas de terceiros sozinho.
- 🧪 Scripts de Linux e macOS (conferidos por simulação e por um teste automático no Linux, nunca em máquina de verdade).
- ✅ Ajuda dentro do programa (Shift+F1) com capturas e GIFs; testes automáticos (`python testes\rodar.py`).

## Planejado e esperado

- 🗺️ **Publicação:** repositório público, Releases do GitHub com o instalador e um ZIP, pacotes gerados automaticamente a cada versão e lista de licenças conferida para cada componente.
- 🗺️ **Testes em sistemas reais:** instalação num Windows limpo e no Windows 11, Linux e macOS de verdade, gravação com câmera, microfone e tela reais, teste das funções de IA com chave real.
- 🗺️ **Instalador assinado** (hoje o Windows avisa que o editor é desconhecido).
- 🗺️ **Interface toda em inglês** (Biblioteca, editor de vídeo, mensagens de revisão e conferência) e outros idiomas de interface.
- 🗺️ **Sincronização na nuvem** dos documentos, primeiro por uma pasta sincronizada (Google Drive, OneDrive, Dropbox) e, depois, por login direto.
- 🗺️ **Cálculo simbólico** com explicações de passos mais ricas e **modelagem 3D por extrusão** no Wgeometry.
- 🗺️ **WTeX + Lean**: ligar enunciados e demonstrações a arquivos Lean e mantê-los em sincronia.
- 🗺️ **Vídeo:** remoção do fundo da câmera, aulas e vídeos de divulgação sobre o WTeX, motores de tradução maiores e outros sistemas de álgebra (GAP; SageMath, Singular e Macaulay2 precisariam de WSL ou Cygwin).

## Construído sobre outros projetos

O WTeX não inclui a maior parte destes: eles são instalados pelo instalador ou baixados de dentro do programa, da fonte de cada projeto, e mantêm as próprias licenças (veja [THIRD_PARTY.md](THIRD_PARTY.md), em inglês).

| Função | Projetos |
|---|---|
| Composição e PDF | [MiKTeX](https://miktex.org) / [TeX Live](https://tug.org/texlive/), [pdfLaTeX](https://www.tug.org/applications/pdftex/), [poppler](https://poppler.freedesktop.org), [PDFium](https://pdfium.googlesource.com/pdfium/) via [pypdfium2](https://github.com/pypdfium2-team/pypdfium2), [PyMuPDF](https://github.com/pymupdf/PyMuPDF), [pdfminer.six](https://github.com/pdfminer/pdfminer.six), [pdfplumber](https://github.com/jsvine/pdfplumber) |
| Interface de edição | [KaTeX](https://github.com/KaTeX/KaTeX), [MathLive](https://github.com/arnog/mathlive), [CodeMirror](https://github.com/codemirror/codemirror5), [pywebview](https://github.com/r0x0r/pywebview), [Bottle](https://github.com/bottlepy/bottle), Microsoft Edge WebView2 |
| Matemática | [SymPy](https://github.com/sympy/sympy), [mpmath](https://github.com/mpmath/mpmath), [NumPy](https://github.com/numpy/numpy), [Giac/Xcas](https://www-fourier.univ-grenoble-alpes.fr/~parisse/giac.html), [Maxima](https://maxima.sourceforge.io), [PARI/GP](https://pari.math.u-bordeaux.fr), [Lean 4](https://github.com/leanprover/lean4), [Mathlib](https://github.com/leanprover-community/mathlib4), [elan](https://github.com/leanprover/elan) |
| Gráficos e simulação | [Matplotlib](https://github.com/matplotlib/matplotlib), [pygame](https://github.com/pygame/pygame), [TikZ Editor](https://github.com/dominikpeters/tikz-editor) (Dominik Peters), [Pillow](https://github.com/python-pillow/Pillow), [OpenCV](https://github.com/opencv/opencv) |
| Vídeo e voz | [Manim](https://github.com/ManimCommunity/manim), [Playwright](https://github.com/microsoft/playwright) + Chromium, [FFmpeg](https://ffmpeg.org), [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) / [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx), vozes do [Piper](https://github.com/rhasspy/piper), [eSpeak NG](https://github.com/espeak-ng/espeak-ng) |
| OCR | [TexTeller](https://github.com/OleehyO/TexTeller), [pix2text-mfr](https://huggingface.co/breezedeus/pix2text-mfr), [RapidLatexOCR](https://github.com/RapidAI/RapidLatexOCR), [RapidOCR](https://github.com/RapidAI/RapidOCR), [ONNX Runtime](https://github.com/microsoft/onnxruntime), [tokenizers / huggingface_hub](https://github.com/huggingface) |
| Idioma | [LanguageTool](https://github.com/languagetool-org/languagetool), [Harper](https://github.com/Automattic/harper), [pyspellchecker](https://github.com/barrust/pyspellchecker), [Argos Translate](https://github.com/argosopentech/argos-translate) com modelos [OPUS-MT](https://github.com/Helsinki-NLP/Opus-MT), [CTranslate2](https://github.com/OpenNMT/CTranslate2), [SentencePiece](https://github.com/google/sentencepiece), [Pandoc](https://github.com/jgm/pandoc) |
| Modelos | modelos de teses e artigos de universidades, baixados dos próprios repositórios (por exemplo IME-USP e Unicamp IC; a lista está em `app/modelos_instituicoes.json`) |
| Instalador e ferramentas | [Inno Setup](https://jrsoftware.org/isinfo.php), [pip](https://github.com/pypa/pip), [certifi](https://github.com/certifi/python-certifi), [tqdm](https://github.com/tqdm/tqdm) |

## Instalação (Windows)

**Pelo instalador** ([`WTeX-Eco-Setup.exe`](https://github.com/victorchsant/WTeX/releases/download/v0.1/WTeX-Eco-Setup.exe)): instale antes o Python (recomendado o 3.12) e uma distribuição LaTeX; o instalador procura os
dois, deixa escolher a pasta e os recursos e, se você quiser, associa os arquivos. Depois, abra o WTeX pelo menu Iniciar ou pelo atalho da área de trabalho. Como gerá-lo: `empacotamento/windows/LEIA-ME.md`.

### Alternativa: só os arquivos (sem instalador)

Para quem prefere não rodar um instalador ou quer ler e editar o código. Nada é registrado no Windows: o WTeX roda direto da própria pasta (só as bibliotecas Python vão para a sua instalação do Python).

1. Pegue os arquivos: baixe [`WTeX-Eco-source-files.zip`](https://github.com/victorchsant/WTeX/releases/download/v0.1/WTeX-Eco-source-files.zip) na página de Releases e extraia em qualquer lugar
   (ou use **Code > Download ZIP** nesta página, ou `git clone`).
2. Instale o [Python](https://www.python.org/downloads/) 3.10 ou mais novo (recomendado o 3.12) e uma distribuição LaTeX
   ([MiKTeX](https://miktex.org) ou [TeX Live](https://tug.org/texlive/)). Se faltar o Python, o `instalar.bat` oferece instalá-lo pelo winget.
3. Dê dois cliques em `instalar.bat`, uma única vez. Ele instala as bibliotecas Python de `requirements.txt` e a janela do programa.
4. Dê dois cliques em `iniciar.bat` para abrir o WTeX. Não há item no menu Iniciar nem associação de arquivos: crie um atalho para o
   `iniciar.bat` se quiser um.
5. Os recursos opcionais (dicionários, modelos de OCR e de tradução, vozes, gramática, Lean…) são baixados de dentro do programa,
   só quando você pede, da fonte de cada projeto. Recursos extras de Python: `requirements-opcionais.txt`.

Suas configurações e caches ficam na pasta `dados`, ao lado do programa; para atualizar, extraia os arquivos novos por cima da pasta
antiga e mantenha a `dados`.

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

---

*Desenvolvido com o Claude Code - Anthropic.*
