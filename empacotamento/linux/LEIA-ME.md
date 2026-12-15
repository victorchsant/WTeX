# Linux (experimental)

**Not yet tested on a computer running Linux.** What differs from Windows is in `app/outros_sistemas.py`;
it was only checked by simulation (`testes/teste_outros_sistemas.py`).

## Install and start

Before: Python 3.10 or newer with `tkinter` and `venv`, a LaTeX distribution (TeX Live), `poppler-utils` and, preferably, Chrome,
Chromium or Edge. `instalar.sh --dependencias` shows the right command for your system.

In the project folder:

```sh
sh instalar.sh --so-conferir    # shows what is missing, installs nothing
sh instalar.sh --dependencias   # shows the system command (apt, dnf, pacman, zypper) and asks before running it
sh instalar.sh                  # creates ambiente/ and installs requirements.txt
sh instalar.sh --atalho         # adds WTeX to the application menu
sh iniciar.sh                   # starts WTeX
```

`poppler-utils` (the `pdftotext` command) is needed to locate points in the PDF. User data lives in the project folder (`dados/`).

## What does not work or may fail

- A window without the system title bar: only exists on Windows.
- Windows voices and Windows' own OCR reader: do not exist (other voices and OCR engines are optional).
- Lean, Maxima, Giac and PARI/GP downloaded from inside the program: the packages offered are the Windows ones.
- Automatic installation of LaTeX packages: tested only with MiKTeX; the TeX Live path was not tested.
- Optional programs (grammar, Harper, translation, pandoc): not checked on this system.
