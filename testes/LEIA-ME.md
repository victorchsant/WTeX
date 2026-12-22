# Tests

```
python testes\rodar.py                  everything that runs without downloading anything
python testes\rodar.py teste_ajuda.js   just one
```

`rodar.py` always uses test folders and ports: never the `dados` folder or the library of whoever is developing. It needs `node`
and the Python with WTeX's libraries. The translation tests copy the models from `dados/traducao`; without them, they are skipped.

Left out: `wlean/` (needs Lean installed), `browser_rolagem_desfazer.js` (a script to paste into the browser),
`diagnosticos_e_desempenho/` (measurements, with their own server), `ocr_gabarito/` (OCR measurements, with the engines installed)
and `ajuda_imagens/gerar.py` (rebuilds the Help screenshots and GIFs with invented data; run it when the interface changes).
The GIFs of the README are rebuilt by `desenvolvimento/readme_gifs/gerar.py`.

Run on their own (not part of `rodar.py`): `teste_referencias.py` (fake server), `teste_tex_import.py` (needs `pdflatex` and the
Python with the PDF libraries) and `node testes/teste_bibref.js`.

**When testing on screen, always open a copy of a document:** autosave writes to the open file.
