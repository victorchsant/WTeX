# Installation guide

WTeX runs on your computer: a Python program serves the interface to a window. It has been **tested on Windows 10 only**.
Machine requirements: [REQUIREMENTS.md](REQUIREMENTS.md). Portuguese version: [pt-BR](pt-BR/INSTALACAO.md).

## What to install first

| Program | What for | Required? |
|---|---|---|
| [Python](https://www.python.org/downloads/) 3.10 or newer (3.12 recommended) | running WTeX | yes |
| [MiKTeX](https://miktex.org/download) or TeX Live | compiling and producing the PDF | yes, to compile |
| Edge or Chrome | the program window and the Library mode | Edge already comes with Windows |
| [ffmpeg](https://ffmpeg.org/download.html) | videos | only for Animation |

When installing Python, tick **Add Python to PATH**.

## Windows, with the installer

1. Run `WTeX-Eco-Setup-x.y.exe`. It installs for your user only, without asking for administrator rights, and requires an empty folder.
2. Choose **Essential** (the editor only), **Complete** or **Custom**.
3. The installer looks for Python, LaTeX and ffmpeg and shows what it found. Without Python it does not continue.
4. The libraries you ticked are downloaded with `pip`, so you need an internet connection.
5. Open WTeX from the Start menu or the desktop shortcut.

The installer is not digitally signed: Windows will probably warn that the publisher is unknown. An installation on a computer with
nothing installed beforehand **has not been tested yet**. How the installer is built: [empacotamento/windows](../empacotamento/windows/LEIA-ME.md).

## Windows, from the project folder (files only, no installer)

Download `WTeX-Eco-source-files.zip` from the Releases page (or **Code > Download ZIP**, or `git clone`) and extract it anywhere. WTeX runs straight from that folder; there is no Start-menu entry or file association, so make a shortcut to `iniciar.bat` if you want one.

1. Run `instalar.bat`. If Python is missing, it offers to install it through winget; then it installs the libraries in `requirements.txt` and the dedicated window (`requirements-janela.txt`), and warns you if it cannot find LaTeX.
2. Start the program with `iniciar.bat`.

Your settings and caches stay in `dados\` next to the program. To update, extract the new files over the old folder and keep `dados\`.

## Linux and macOS (experimental, untested)

Download the files (or clone the repository) and, inside the folder, run `sh instalar.sh --dependencias` (it shows the command for your
system that installs Python, TeX Live and poppler, and asks before running it), then `sh instalar.sh` and `sh iniciar.sh`.
`sh instalar.sh --atalho` adds WTeX to the Linux application menu. More details: [Linux](../empacotamento/linux/LEIA-ME.md) ·
[macOS](../empacotamento/macos/LEIA-ME.md).

## Optional features

None of these come bundled. Each one is downloaded from inside the program, **only when you ask**, from the project's own source.

| Feature | Where to turn it on |
|---|---|
| Spell-checker dictionaries | Settings > Languages and spell-checker |
| Grammar (LanguageTool needs Java 17; Harper is English only) | Tools > Grammar |
| Offline translation | Tools > Translation |
| Formula OCR | PDF tab > OCR > OCR engines |
| Giac, Maxima and PARI/GP | Tools > Algebra > Programs |
| Lean and Mathlib (formal verification; several GB) | Tools > WLean > Installation |
| Pandoc | Tools > Convert |
| Voices | Animation > Manage voices and languages |

Features that depend on Python libraries are listed in `requirements-opcionais.txt`; you can install only the lines you want.
The license of each component is in [THIRD_PARTY.md](../THIRD_PARTY.md); some voices do not allow commercial use.

## Where your data lives

| How WTeX was installed | Folder |
|---|---|
| Project folder | `dados\`, inside the project |
| Installer | `%LOCALAPPDATA%\WTeX\dados` |

Uninstalling keeps your data and the examples. Your documents stay where you saved them.

## If something does not open

- The program log is `servidor.log`, in the data folder.
- WTeX uses port 8791 on your own computer. The `WTEX_PORTA` variable changes the port.
- In the program's Help (Shift+F1), see **When something does not work**.
