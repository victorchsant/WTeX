# WTeX Ecosystem

A LaTeX editor and a set of tools for mathematics and the exact sciences, running on your own computer.
**English** · [Português](README.pt-BR.md)

### [⬇ Download for Windows](https://github.com/victorchsant/WTeX/releases/download/v0.1/WTeX-Eco-Setup.exe)

`WTeX-Eco-Setup.exe`, about 6.5 MB · [all downloads](https://github.com/victorchsant/WTeX/releases) · first run: Windows may warn about an unknown publisher (the installer is not signed yet): choose **More info > Run anyway**.

| Part | Area | What it does |
|---|---|---|
| **WTeX Editor** | Document | Visual, Hybrid and TeX modes, PDF, calculation tools, checking, grammar, translation, AI and Lean |
| **TexAnalyst** | Library | PDF articles, statements, diagrams and OCR (`texanalyst/`; **optional**) |
| **Wgeometry** | Graphics | 2D/3D drawing, functions and simulations |
| **LRender** | Animation | Presentations (Beamer) and a Video Editor |

| | |
|---|---|
| **WTeX Editor** (Document)<br>![WTeX Editor](docs/gifs/capa_editor.gif) | **TexAnalyst** (Library)<br>![TexAnalyst](docs/gifs/capa_biblioteca.gif) |
| **Wgeometry** (Graphics)<br>![Wgeometry](docs/gifs/capa_wgeometry.gif) | **LRender** (Animation)<br>![LRender](docs/gifs/capa_lrender.gif) |

> Work in progress. Tested on Windows 10 only. Linux and macOS: scripts are ready but **not yet tested** on those systems
> (the repository runs an automatic Linux test on every push).

Full guide: [installation](docs/INSTALLATION.md) · [machine requirements](docs/REQUIREMENTS.md). About each part:
[WTeX Editor](docs/parts/wtex-editor.md) · [TexAnalyst](docs/parts/texanalyst.md) · [Wgeometry](docs/parts/wgeometry.md) ·
[LRender](docs/parts/lrender.md).

## Features

Status tags: ✅ built and tested · 🧪 built, only partly tested (the note says what is missing) · 🗺️ planned or expected.

### WTeX Editor (Document)

**Writing**
- ✅ Three editing modes on the same document: **Visual** (text and formulas without code, formulas edited with MathLive and drawn with KaTeX), **Hybrid** (plain text; a formula opens a window with its LaTeX and a live preview) and **TeX** (the whole file, with syntax colouring and coloured environments).
- ✅ Round-trip editing: whatever the program does not understand is kept byte for byte, so untouched parts of your `.tex` never change.
- ✅ Statements and proofs (theorems, lemmas, definitions, examples…) shown as coloured blocks, recognised from the preamble (`\newtheorem`, thmtools, amsthm styles), with name and label fields and "+" buttons to add fields between blocks.
- ✅ Several files, one per tab; movable and combinable panels (Outline, Folders, Symbols, Visual, TeX, PDF, Tools), split columns, narrow-window layout.
- ✅ Outline with filters by type and colours; search (Ctrl+F) in Visual, TeX and PDFs; autosave; undo/redo; pair highlighting and an error checker for the TeX tab (`\\`, brackets, environments).
- ✅ Insert menu (fields, figures, tables, symbols), formatting, lists, footnotes, citations and cross-references with autocomplete, document settings (class, language, title, packages, theorems).
- ✅ Templates: documents, articles, Beamer, letters, exams, theses and dissertations (university templates are downloaded from their own sources), with thumbnails.
- ✅ Support for documents with their own macros and packages (text macros, numbering macros, `longtable`/`tabularx`, conditionals), with a precompiled preamble for fast compilation.

**PDF**
- ✅ Compile with your own LaTeX (MiKTeX or TeX Live) with SyncTeX: from the PDF to the text (right-click > Locate in Visual/TeX) and from the text to the PDF.
- ✅ PDF viewer with several tabs, magnifier, a dark mode applied only to the display, clickable links, crisp rendering on high-density screens and OCR of a selected region.
- ✅ Automatic installation of missing LaTeX packages (asks first, or installs by itself if you choose).

**Mathematics tools**
- ✅ **Check calculations**: SymPy verifies the equalities in the document (block, selection or whole document), shows the correct value and a hint, and never changes the file by itself.
- ✅ **Calculate with steps**: simplify, expand, factor, differentiate, integrate, limits, equations, systems, ODEs, series, matrices and determinants, with the rules used at each step and LaTeX ready to paste; 14 formula tables.
- ✅ **Algebra programs** offered from inside the app: Giac/Xcas, Maxima and PARI/GP.
- ✅ **Pure-calculation mode** (SymPy proves what it can, nothing is sent to an AI) used by the proof checker.
- 🧪 **WLean**: Lean 4 + Mathlib installed on request; formalisation with AI, "try to close the sorry", dossier, link graph and Lean-to-LaTeX drafts. Lean was tested for real; AI was tested only against a fake server.

**Writing assistance**
- ✅ **Review**: unused labels, statements without proofs, notation, style and document statistics, without changing the file.
- ✅ **Spell-checker** with maths vocabulary and mathematicians' names; **grammar** with LanguageTool (offline), Harper (English, light) or WTeX's own rules, with a "check one sentence" box that explains each problem.
- ✅ **Translation** Portuguese ⇄ English ⇄ French, offline (Argos/OPUS-MT): selection, paragraph or the whole document (a new file; formulas, bibliography and TikZ left intact).
- 🧪 **AI for the text** (review, improve, translate, fix LaTeX, continue, explain, check a proof) through Anthropic, Google Gemini, OpenAI, DeepSeek, OpenRouter, Ollama, LM Studio or llama.cpp; nothing is sent without a click. Tested only against a fake server (never with a real key).
- ✅ **OCR** of formulas and text from PDFs (TexTeller, pix2text-mfr, RapidLatexOCR) with a correction window.
- ✅ **Convert** Word, ODT, Markdown, HTML, TXT and PDF to LaTeX; export Markdown/text; Article ⇄ Beamer.
- ✅ **References**: search by title, DOI or arXiv, download open copies, organise the list (name styles, proper alphabetical order, duplicates) and get suggestions for the whole list, only when you click.
- ✅ **Warnings** window with LaTeX, spelling, cross-check and reference tabs.
- ✅ BibTeX entries, project overview, compilation log, tables, clipboard history ("Transfer").

### TexAnalyst (Library, optional)
- ✅ Library of PDF articles: analyses each article and finds theorems, lemmas, definitions, examples and proofs (English and Portuguese labels), keeps clippings and checks.
- ✅ Reads **LaTeX** projects (`.tex`, `.zip`): compiles them and takes the statements from the source itself.
- ✅ Clickable citations in the PDF, reference download and a who-cites-whom diagram.
- ✅ Statements tab with filters by type and article; every statement opens in its source PDF.
- ✅ **Diagrams** of relations between statements, with arrows that route around the cards, several arrow styles and animated arrow flow; automatic relations.
- ✅ Right-click actions, three box styles, export to PNG, PDF, SVG and animation, and **sessions** (analyses and diagrams saved as a file and reopened on the same PDFs).
- ✅ Generates a `.tex` from the selected statements; renames PDFs by title and arranges them in folders (with preview and undo).
- ✅ OCR for scanned pages and formulas (shared with the editor); optional labels that can be shown or hidden.

### Wgeometry (Graphics)
- ✅ **2D drawing** (vectors, shapes, diagrams, flowcharts, connectors that avoid boxes, alignment guides) and **3D drawing** (solids, grouping, rotation rings, mirroring, SVG export), with 50+ ready models.
- ✅ **Functions**: curves, functions in the plane and in space, sliders with animated parameters (GeoGebra-style), export as TikZ, pgfplots or Matplotlib.
- ✅ **Simulations** by templates or by a 2D/3D scene: mechanics, optics, electricity, trusses, relativity, vectors; export as a standalone pygame program, Matplotlib or TikZ; 15 mathematics-education models.
- ✅ TikZ Editor, Matplotlib and a Python workspace.
- 🧪 pygame window with the mouse (tested through code, not by hand).

### LRender (Animation)
- ✅ **Presentation**: Beamer slides turned into a narrated video.
- ✅ **Video Editor**: timeline with formulas, equation steps, animated graphs, areas under curves, vectors, shapes and text (with animated weight), keyframes (position, zoom, rotation, opacity, blur, colour), copy/paste of animations, 5 ready lessons and 27 templates.
- ✅ **Advanced mathematics** elements: parametric, polar and implicit curves, vector fields, rotating 3D surfaces, dynamic geometry, matrices, graphs, distributions and the complex plane; **ready Manim scenes** (Pythagoras, linear maps, sine on the circle, Taylor, surfaces and solids of revolution).
- ✅ Editing tools: multiple selection, group, align and distribute, lock, timeline markers, shape masks, reverse video, audio fades and ducking, captions from the narration, animated TexAnalyst diagrams.
- ✅ Two render engines, **HTML** (Playwright + Chromium) and **Manim**; narration with offline voices (Kokoro, Piper) and a loudness check (LUFS).
- 🧪 Manim engine (tested on throw-away projects; some effects pass through the browser); screen, camera and voice recording (tested only with simulated devices).

### Across the whole ecosystem
- ✅ Runs offline on your computer; the local server only answers its own page; downloads happen only when you ask.
- ✅ Interface in Portuguese and English (🧪 English does not yet cover the Library, the video editor or some results), light/dark/automatic themes, configurable shortcuts.
- ✅ Windows installer with Essential, Complete and Custom options; installs for the current user and never installs third-party programs by itself.
- 🧪 Linux and macOS scripts (checked by simulation and by an automatic Linux test, never on a real machine).
- ✅ Help inside the program (Shift+F1) with screenshots and GIFs; automatic tests (`python testes\rodar.py`).

## Planned and expected

- 🗺️ **Publishing:** public repository, GitHub Releases with the installer and a ZIP, packages built automatically for every version, and a checked license list for every component.
- 🗺️ **Testing on real systems:** installation on a clean Windows machine and on Windows 11, real Linux and macOS runs, recording with real camera/microphone/screen, a real-key test of the AI features.
- 🗺️ **Signed installer** (today Windows warns that the publisher is unknown).
- 🗺️ **Full English interface** (Library, video editor, review and check messages) and other interface languages.
- 🗺️ **Cloud sync** of documents through a synchronised folder first (Google Drive, OneDrive, Dropbox) and, later, direct login.
- 🗺️ **Symbolic calculation** with richer step-by-step explanations and **3D modelling by extrusion** in Wgeometry.
- 🗺️ **WTeX + Lean**: link statements and proofs to Lean files and keep them in sync.
- 🗺️ **Video:** background removal for the camera, lessons and promotional videos about WTeX, larger translation engines, and extra algebra systems (GAP; SageMath, Singular and Macaulay2 would need WSL or Cygwin).

## Built on other projects

WTeX does not bundle most of these: they are installed by the installer or downloaded from inside the program, from each project's own source, and keep their own licenses (see [THIRD_PARTY.md](THIRD_PARTY.md)).

| Role | Projects |
|---|---|
| Typesetting and PDF | [MiKTeX](https://miktex.org) / [TeX Live](https://tug.org/texlive/), [pdfLaTeX](https://www.tug.org/applications/pdftex/), [poppler](https://poppler.freedesktop.org), [PDFium](https://pdfium.googlesource.com/pdfium/) via [pypdfium2](https://github.com/pypdfium2-team/pypdfium2), [PyMuPDF](https://github.com/pymupdf/PyMuPDF), [pdfminer.six](https://github.com/pdfminer/pdfminer.six), [pdfplumber](https://github.com/jsvine/pdfplumber) |
| Editing interface | [KaTeX](https://github.com/KaTeX/KaTeX), [MathLive](https://github.com/arnog/mathlive), [CodeMirror](https://github.com/codemirror/codemirror5), [pywebview](https://github.com/r0x0r/pywebview), [Bottle](https://github.com/bottlepy/bottle), Microsoft Edge WebView2 |
| Mathematics | [SymPy](https://github.com/sympy/sympy), [mpmath](https://github.com/mpmath/mpmath), [NumPy](https://github.com/numpy/numpy), [Giac/Xcas](https://www-fourier.univ-grenoble-alpes.fr/~parisse/giac.html), [Maxima](https://maxima.sourceforge.io), [PARI/GP](https://pari.math.u-bordeaux.fr), [Lean 4](https://github.com/leanprover/lean4), [Mathlib](https://github.com/leanprover-community/mathlib4), [elan](https://github.com/leanprover/elan) |
| Graphics and simulation | [Matplotlib](https://github.com/matplotlib/matplotlib), [pygame](https://github.com/pygame/pygame), [TikZ Editor](https://github.com/dominikpeters/tikz-editor) (Dominik Peters), [Pillow](https://github.com/python-pillow/Pillow), [OpenCV](https://github.com/opencv/opencv) |
| Video and voice | [Manim](https://github.com/ManimCommunity/manim), [Playwright](https://github.com/microsoft/playwright) + Chromium, [FFmpeg](https://ffmpeg.org), [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) / [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx), [Piper](https://github.com/rhasspy/piper) voices, [eSpeak NG](https://github.com/espeak-ng/espeak-ng) |
| OCR | [TexTeller](https://github.com/OleehyO/TexTeller), [pix2text-mfr](https://huggingface.co/breezedeus/pix2text-mfr), [RapidLatexOCR](https://github.com/RapidAI/RapidLatexOCR), [RapidOCR](https://github.com/RapidAI/RapidOCR), [ONNX Runtime](https://github.com/microsoft/onnxruntime), [tokenizers / huggingface_hub](https://github.com/huggingface) |
| Language | [LanguageTool](https://github.com/languagetool-org/languagetool), [Harper](https://github.com/Automattic/harper), [pyspellchecker](https://github.com/barrust/pyspellchecker), [Argos Translate](https://github.com/argosopentech/argos-translate) with [OPUS-MT](https://github.com/Helsinki-NLP/Opus-MT) models, [CTranslate2](https://github.com/OpenNMT/CTranslate2), [SentencePiece](https://github.com/google/sentencepiece), [Pandoc](https://github.com/jgm/pandoc) |
| Templates | university thesis and article templates downloaded from their own repositories (for example IME-USP and Unicamp IC; the list is in `app/modelos_instituicoes.json`) |
| Installer and tooling | [Inno Setup](https://jrsoftware.org/isinfo.php), [pip](https://github.com/pypa/pip), [certifi](https://github.com/certifi/python-certifi), [tqdm](https://github.com/tqdm/tqdm) |

## Installation (Windows)

**With the installer** ([`WTeX-Eco-Setup.exe`](https://github.com/victorchsant/WTeX/releases/download/v0.1/WTeX-Eco-Setup.exe)): install [Python](https://www.python.org/downloads/)
(3.12 recommended) and a LaTeX distribution first. The installer looks for both, lets you choose the folder and the optional
features and, if you want, associates the file types. Then open WTeX from the Start menu or the desktop shortcut.
How the installer is built: `empacotamento/windows/LEIA-ME.md`.

### Alternative: files only (no installer)

For those who prefer not to run an installer, or who want to read and edit the code. Nothing is registered with Windows: WTeX runs
straight from its folder (only the Python libraries go to your Python installation).

1. Get the files: download [`WTeX-Eco-source-files.zip`](https://github.com/victorchsant/WTeX/releases/download/v0.1/WTeX-Eco-source-files.zip) from the Releases page and extract it anywhere
   (or use **Code > Download ZIP** on this page, or `git clone`).
2. Install [Python](https://www.python.org/downloads/) 3.10 or newer (3.12 recommended) and a LaTeX distribution
   ([MiKTeX](https://miktex.org) or [TeX Live](https://tug.org/texlive/)). If Python is missing, `instalar.bat` offers to install it
   through winget.
3. Double-click `instalar.bat` once. It installs the Python libraries listed in `requirements.txt` and the program window.
4. Double-click `iniciar.bat` to open WTeX. There is no Start-menu entry or file association: create a shortcut to `iniciar.bat`
   if you want one.
5. Optional features (dictionaries, OCR and translation models, voices, grammar checking, Lean…) are downloaded from inside the
   program, only when you ask, from each project's own source. Extra Python features: `requirements-opcionais.txt`.

Your settings and caches stay in the `dados` folder next to the program; to update, extract the new files over the old folder
and keep `dados`.

## Installation (Linux and macOS, experimental)

In a terminal, inside the project folder:

```sh
sh instalar.sh --so-conferir    # shows what is missing, installs nothing
sh instalar.sh --dependencias   # shows the command for your system (apt, dnf, pacman, zypper, brew) and asks before running it
sh instalar.sh                  # creates the Python environment in the folder and installs the libraries
sh instalar.sh --atalho         # (Linux) adds WTeX to the application menu
sh iniciar.sh                   # starts WTeX
```

Needs Python 3.10+, TeX Live and poppler-utils; Chrome, Chromium or Edge give the dedicated window (without them it opens in the
default browser). Details and limits: [Linux](empacotamento/linux/LEIA-ME.md) · [macOS](empacotamento/macos/LEIA-ME.md).

## In action

(An invented example document, recorded in WTeX itself. The program interface is available in Portuguese and English: menu ☰ >
Interface language. Parts of the Library and of the video editor are still shown in Portuguese in the English mode.)

**Three modes in the same document.** Visual (text and formulas without code), Hybrid (plain text; a formula opens a window with
its code) and TeX.

![The three modes](docs/gifs/modos.gif)

**PDF linked to the text.** Compile, then right-click any point of the PDF: the editor takes you to the matching passage.

![From the PDF to the text](docs/gifs/pdf_localizar.gif)

**Check calculations.** SymPy checks the equalities in the document and, when one is wrong, shows the correct value and a hint.

![Check calculations](docs/gifs/conferir_contas.gif)

**Calculate, step by step.** Simplifies, differentiates and integrates, and returns LaTeX ready to paste, with the rules used at
each step.

![Calculate](docs/gifs/calcular.gif)

**Review the document.** Unused references, statements without proofs, notation, style and the numbers in the text, without
changing the file.


**Graphics.** Functions with animated parameters, 2D drawing, 3D, simulations, TikZ and Matplotlib.

![Function graph](docs/gifs/grafico_funcao.gif)

## Folders

| Folder | Contents |
|---|---|
| `app/` | the program: a local Python server and the interface in `app/web/` (Help is in `app/web/ajuda/`; the Video Editor is in `app/lrender/` and `app/web/lrender/`) |
| `texanalyst/` | TexAnalyst (Library mode) |
| `exemplos/`, `exemplos_originais/`, `biblioteca/` | examples (the originals are used by "Restore examples") |
| `testes/` | tests (`python testes\rodar.py`; see `testes/LEIA-ME.md`) |
| `desenvolvimento/` | tools for developers (dictionaries, export CSS, the scripts that record the README GIFs) |
| `empacotamento/` | Windows installer; experimental Linux and macOS scripts |
| `docs/` | installation, machine requirements and one page for each part (`docs/pt-BR/` keeps the Portuguese versions) |

Kept **out of Git** (see `.gitignore`): `dados/` (everything that belongs to the user), `modelos_ocr/`, `app/libs/` and `particular/`.
Where the program looks for each thing is defined in `app/caminhos.py`.

## License

Copyright (C) 2026 Víctor Chaves Santos

`SPDX-License-Identifier: AGPL-3.0-or-later`

Free software under the **GNU Affero General Public License, version 3 or later** (`LICENSE`), with an
[additional permission for what the user generates](LICENSE-EXCEPTION.md). No warranty of any kind.

- **Documents, figures, programs and videos you create with WTeX are yours**, commercial use included (see the permission).
- Anyone who distributes WTeX, modified or not, or offers a modified version over a network, must offer the source code under the same license.
- The code license **does not allow using the WTeX name or logo to pass as the original project**.
- Third-party components, models, voices and data have **their own licenses** (`THIRD_PARTY.md`). Some voices do not allow commercial use.

## Security

WTeX runs a local server (`127.0.0.1` only) that accepts requests from its own page only. It runs LaTeX, Python (Graphics and
Animation) and Lean on the files you open: open only files you trust.

---

*Developed with Claude Code - Anthropic.*
