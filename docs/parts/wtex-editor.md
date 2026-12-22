# WTeX Editor (Document area)

A LaTeX editor with Visual, Hybrid and TeX modes, the PDF beside the text, and tools for mathematics.

![The Document area.](../../app/web/ajuda/img/visao-geral.png)

## What it does

- Visual editing of the document without rewriting what was not touched: whatever the program does not understand comes back identical.
- Compilation with the LaTeX on your computer, with a precompiled preamble (MiKTeX and pdfLaTeX) and SyncTeX.
- A PDF viewer with magnifier, a dark mode applied only to the display, several tabs and OCR of selected regions.
- Tools: review, calculation with steps, algebra in other programs, checking calculations, graphs, references, converting,
  tables, grammar, translation, optional AI and WLean (verification with Lean, link graph, Lean-to-LaTeX drafts).

## Where the code is

| File | Subject |
|---|---|
| `app/servidor.py` | local server, routes, compilation and PDF pages |
| `app/web/app.js`, `parser.js`, `render.js` | interface, reading the `.tex` and drawing the Visual mode |
| `app/conferir.py`, `hibrido.py` | Check calculations and the pure-calculation mode |
| `app/passos.py`, `calculo_mais.py`, `algebra.py` | step-by-step calculation and Giac, Maxima and PARI/GP |
| `app/precomp.py` | precompiled preamble |
| `app/gramatica.py`, `traducao.py` | grammar and translation |
| `app/ia_texto.py`, `ia_provedores.py` | text AI (nothing is sent without a click) |
| `app/wlean.py`, `wlean_ia.py`, `dossie.py`, `grafo_doc.py`, `lean2tex/` | WLean |
| `app/ocr_*.py` | OCR (the same code is used by TexAnalyst) |
| `app/guarda_local.py` | the server only accepts requests from its own page |
| `app/outros_sistemas.py` | what changes outside Windows |

## Things to watch when changing it

- pdfium does not allow use from several threads at once: everything goes through the `_PDFIUM_TRAVA` lock, closing pages included.
- The interface is never tested on the real example file: autosave writes to the open file.
- After a change, run `python testes\rodar.py`.

User help: `app/web/ajuda/` (topics `modos`, `tex-pdf`, `ferramentas` and `problemas`).
