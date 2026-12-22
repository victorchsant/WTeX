# WTeX Editor (área Documento)

Editor de LaTeX com modos Visual, Híbrido e TeX, PDF ao lado e ferramentas para matemática.

![A área Documento.](../../../app/web/ajuda/img/visao-geral.png)

## O que faz

- Edição visual do documento sem reescrever o que não foi tocado: o que o programa não entende volta idêntico.
- Compilação com o LaTeX do computador, com preâmbulo pré-compilado (MiKTeX e pdfLaTeX) e SyncTeX.
- PDF com lupa, modo escuro só na exibição, várias guias e OCR de trechos.
- Ferramentas: revisar, calcular com passos, álgebra em outros programas, conferir contas, gráficos, referências, converter,
  tabelas, gramática, tradução, IA opcional e WLean (verificação com Lean, grafo de ligações, rascunho de Lean para LaTeX).

## Onde está o código

| Arquivo | Assunto |
|---|---|
| `app/servidor.py` | servidor local, rotas, compilação e páginas do PDF |
| `app/web/app.js`, `parser.js`, `render.js` | interface, leitura do `.tex` e desenho do modo Visual |
| `app/conferir.py`, `hibrido.py` | Conferir contas e o modo de conta pura |
| `app/passos.py`, `calculo_mais.py`, `algebra.py` | cálculo com passos e Giac, Maxima e PARI/GP |
| `app/precomp.py` | preâmbulo pré-compilado |
| `app/gramatica.py`, `traducao.py` | gramática e tradução |
| `app/ia_texto.py`, `ia_provedores.py` | IA do texto (nada é enviado sem o clique) |
| `app/wlean.py`, `wlean_ia.py`, `dossie.py`, `grafo_doc.py`, `lean2tex/` | WLean |
| `app/ocr_*.py` | OCR (o mesmo código é usado pelo TexAnalyst) |
| `app/guarda_local.py` | o servidor só aceita pedidos da própria página |
| `app/outros_sistemas.py` | o que muda fora do Windows |

## Cuidados ao mexer

- O pdfium não aceita uso por várias tarefas ao mesmo tempo: tudo passa pela trava `_PDFIUM_TRAVA`, inclusive fechar páginas.
- A tela nunca é testada no arquivo de exemplo verdadeiro: o salvamento automático grava no arquivo aberto.
- Depois de mexer, rode `python testes\rodar.py`.

Ajuda ao usuário: `app/web/ajuda/` (assuntos `modos`, `tex-pdf`, `ferramentas` e `problemas`).
