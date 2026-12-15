# WTeX Ecosystem

A LaTeX editor and a set of tools for mathematics and the exact sciences, running on your own computer.
**English** · [Português](README.pt-BR.md)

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

## Installation (Windows)

**With the installer** (`WTeX-Eco-Setup-x.y.exe`, no `.bat` files involved): install [Python](https://www.python.org/downloads/)
(3.12 recommended) and a LaTeX distribution first. The installer looks for both, lets you choose the folder and the optional
features and, if you want, associates the file types. Then open WTeX from the Start menu or the desktop shortcut.
How the installer is built: `empacotamento/windows/LEIA-ME.md`.

**From the project folder** (for those who download the source):

1. Install [Python](https://www.python.org/downloads/) 3.10 or newer and a LaTeX distribution (MiKTeX or TeX Live).
2. Run `instalar.bat` (installs the libraries listed in `requirements.txt`).
3. Start the program with `iniciar.bat`.
4. Anything optional (dictionaries, OCR and translation models, voices, grammar checking, Lean…) is downloaded from inside the
   program, only when you ask, from each project's own source. Extra Python features: `requirements-opcionais.txt`.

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
