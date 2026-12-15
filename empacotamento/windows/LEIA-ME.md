# Windows installer

## Build

Needs Python, git and [Inno Setup 6](https://jrsoftware.org/isinfo.php).

```powershell
python empacotamento\windows\gera_instalador.py
```

The result goes to `empacotamento\windows\saida\` (outside Git). The **version** comes from `app/sobre.json`.

The package contains **only what would go to Git** (it respects `.gitignore`), minus `testes/`, `desenvolvimento/` and `instalar.bat`.
A new file that must not be distributed has to be in `.gitignore` or in one of those folders.

## When to build again

Only when **publishing a version**, not on every commit: raise the number in `app/sobre.json` and build. The Help is the files in
`app/web/ajuda/` and goes along. Touch `wtex.iss` only if you change the way it installs.

| To change… | Edit |
|---|---|
| offered features and the libraries of each | `componentes.json` (keep it in line with `requirements*.txt`) |
| associated extensions | `componentes.json` (a new extension the program should open: also in `app/abrir_pedido.py`) |
| text shown before installing | `antes.txt` |
| installer screens and rules | `wtex.iss` |

`gerado.iss` and `instalado.json` are recreated every time.

## How the installation works

- For the current user only, no administrator, into an **empty** folder (or one from a previous installation).
- Looks for Python 3.10 or newer (prefers 3.12), LaTeX and ffmpeg and shows what it found. Without Python it does not continue.
- `prepara_ambiente.py` creates `ambiente\` (seeing what the computer's Python already has) and downloads with pip only what was ticked.
- `instalado.json` marks the installed version: data goes to `%LOCALAPPDATA%\WTeX\dados` (`app/caminhos.py`).
- Updating over an existing installation does not overwrite the examples. Uninstalling keeps the data and the examples.
- Double-clicking a file while WTeX is open: it opens in a tab of the window that already exists (`app/abrir_pedido.py`).

## Rehearse without touching the real thing

```powershell
python empacotamento\windows\gera_instalador.py --teste
```

Builds **WTeX Teste**: another identity and invented extensions (`.tex-wtt`, `.wgeo-wtt`…). To install without downloading libraries:
`/VERYSILENT /DIR="C:\empty\folder" /SEMDEPENDENCIAS=1`. `/PYTHON="path\python.exe"` selects a Python.
`prepara_ambiente.py --simular` shows what would be downloaded.

## Not tested yet

- A computer without Python, LaTeX or the libraries (installation from scratch).
- The download of the libraries by the installer (the rehearsal used `--simular` and `--sem-pip`).
- The wizard screens clicked by a person (the rehearsal was silent).
- Windows 11; the user choosing the default program.
- The installer is not digitally signed: Windows (SmartScreen) will probably warn that the publisher is unknown.
