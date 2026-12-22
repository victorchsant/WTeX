# TexAnalyst (Library area)

A library of PDF and LaTeX articles: it finds statements, keeps clippings, builds relation diagrams and generates a `.tex`. It is **optional**:
the editor works without it.

![A statement marked in an invented article.](../../app/web/ajuda/img/biblioteca-artigo.png)

![A diagram with arrows that route around the cards.](../../app/web/ajuda/img/diagrama-setas.png)

Diagrams can be exported (PNG, PDF, SVG, animated HTML or SVG) and saved, with the analyses, as a `.wsessao` session
that reopens on the same PDFs.

It also downloads references (arXiv, DOI), makes the citations in the PDF clickable and draws a who-cites-whom diagram.

## How it connects to WTeX

WTeX starts the TexAnalyst server, shows its interface in a frame and shuts it down together with itself (`app/biblioteca.py`).
It also works on its own, on port 8780.

## Where the code is (`texanalyst/app/`)

| File | Subject |
|---|---|
| `servidor.py` | local server and API |
| `db.py` | SQLite database |
| `extrator.py`, `texto.py`, `idioma.py` | reading the PDFs and rebuilding the text |
| `tex_import.py` | reading and compiling LaTeX projects |
| `refs.py` | searching, downloading and cross-referencing works |
| `organiza.py` | renaming by title and arranging in folders |
| `sessao_io.py` | saving and opening sessions |
| `relacoes_tipo.py` | detecting the kind of relation |
| `tex.py` | `.tex` generator |
| `web/` | interface (`app.js`, `diagramas.js`, `export_dg.js`, `tex.js`) |

The `ocr_*.py` and `traducao.py` files are shortcuts: the code lives in WTeX's `app/`, so both programs read and translate the same way.

## Data and tests

- The library lives in the folder given by `app/caminhos.py` (`TEXANALYST_DADOS` or `caminhos.json` change the location).
- To test, always use `TEXANALYST_DADOS` pointing at a throw-away folder and, when WTeX is the one under test, `WTEX_BIBLIOTECA_PORTA`
  with a free port. Without that, the test connects to a TexAnalyst that is already open.

## Known limits

The analysis uses the PDF's text layer and recognises labels in English and Portuguese. Scanned pages need OCR.
