# Componentes de terceiros

Levantamento de 25–26/11/2026. Nem tudo foi conferido na fonte original, e isto não é parecer jurídico.
A licença do WTeX não se aplica a estes itens.

## Incluídos no repositório
| Componente | Versão | Licença |
|---|---|---|
| KaTeX (JS, CSS, fontes) | 0.16.22 | MIT (`app/web/vendor/katex/LICENSE`) |
| MathLive (JS e fontes) | 0.111.1 | MIT (`app/web/vendor/mathlive/LICENSE.txt`) |

## Instalados pelo usuário (pip)
| Componente | Licença |
|---|---|
| SymPy, mpmath, NumPy | BSD |
| Matplotlib | PSF (própria do Matplotlib) |
| Pillow | MIT-CMU |
| pypdfium2 (com PDFium) | BSD-3-Clause / Apache-2.0 e licenças das dependências |
| pdfminer.six, pdfplumber, openpyxl, beautifulsoup4 | MIT |
| **PyMuPDF** | **AGPL-3.0** (ou licença comercial da Artifex) |
| pywebview / Bottle / pythonnet / proxy_tools | BSD-3-Clause / MIT / MIT / MIT |
| CTranslate2 / SentencePiece | MIT / Apache-2.0 |
| ONNX Runtime / tokenizers / huggingface_hub | MIT / Apache-2.0 / Apache-2.0 |
| OpenCV | Apache-2.0 |
| RapidLatexOCR / RapidOCR (pacotes) | Apache-2.0 declarada nos pacotes (pesos não conferidos) |
| pygame | LGPL-2.1 |
| Manim | MIT (com dependências próprias; pycairo é LGPL-2.1 ou MPL-1.1) |
| Playwright | Apache-2.0 |
| kokoro-onnx | MIT, mas instala **phonemizer (GPL-3.0+)** e **eSpeak NG (GPL-3.0)** |
| piper-tts | **GPL-3.0-or-later** |
| certifi, tqdm | MPL-2.0 (tqdm: MPL-2.0 e MIT) |

## Baixados de dentro do programa ou instalados à parte
| Componente | Licença |
|---|---|
| Modelos de tradução OPUS-MT, empacotados pelo Argos Translate | **CC-BY 4.0 (exige crédito)**: "OPUS-MT — Building open translation services for the World" |
| TexTeller (OleehyO) | Apache-2.0 |
| pix2text-mfr (breezedeus) | MIT |
| Kokoro-82M (modelo) | Apache-2.0 |
| Vozes do Piper | **cada voz tem a própria licença** (mostrada na tela de vozes; `app/vozes_licencas.json`) |
| Listas de palavras do corretor (via pyspellchecker) | projeto MIT; **licença dos dados não confirmada** |
| LanguageTool | LGPL-2.1 (com bibliotecas de licenças próprias) |
| Harper | Apache-2.0 |
| Pandoc | GPL-2.0-or-later |
| Giac/Xcas (`giacwasm.js`, do site oficial) | GPL-3.0 no site oficial (a página no SourceForge mostra GPLv2: **conferir**) |
| PARI/GP 2.17.4 | GPL (versão exata não conferida) |
| Maxima 5.50.0 (inclui o SBCL) | GPL (licenças das dependências não conferidas) |
| elan, Lean 4, Mathlib e pacotes | Apache-2.0 (Cli: MIT) |
| TikZ Editor (Dominik Peters) | MIT (dependências do pacote web não conferidas) |
| Modelos de teses e dissertações | conforme cada fonte (`app/modelos_instituicoes.json`) |
| MiKTeX/TeX Live, Java, FFmpeg, Poppler, Chromium, Git, WebView2 | licenças e termos próprios |
