# TexAnalyst (área Biblioteca)

Biblioteca de artigos em PDF e LaTeX: acha enunciados, guarda recortes, monta diagramas de relações e gera um `.tex`. É **opcional**:
o editor funciona sem ele.

![Um enunciado marcado num artigo inventado.](../../../app/web/ajuda/img/biblioteca-artigo.png)

![Diagrama com setas que desviam dos cartões.](../../../app/web/ajuda/img/diagrama-setas.png)

Os diagramas podem ser exportados (PNG, PDF, SVG, animação em HTML ou SVG) e salvos, com as análises, como uma sessão
`.wsessao` que reabre sobre os mesmos PDFs.

Também baixa referências (arXiv, DOI), deixa as citações do PDF clicáveis e desenha o diagrama de quem cita quem.

## Como se liga ao WTeX

O WTeX inicia o servidor do TexAnalyst, mostra a interface num quadro e o encerra junto (`app/biblioteca.py`).
Ele também funciona sozinho, na porta 8780.

## Onde está o código (`texanalyst/app/`)

| Arquivo | Assunto |
|---|---|
| `servidor.py` | servidor local e API |
| `db.py` | banco SQLite |
| `extrator.py`, `texto.py`, `idioma.py` | leitura dos PDFs e reconstrução do texto |
| `tex_import.py` | leitura e compilação de projetos LaTeX |
| `refs.py` | busca, download e cruzamento de referências |
| `organiza.py` | renomear pelo título e arrumar em pastas |
| `tex.py` | gerador de `.tex` |
| `sessao_io.py`, `relacoes_tipo.py` | salvar e abrir sessões; detectar o tipo de relação |
| `web/` | interface (`app.js`, `diagramas.js`, `export_dg.js`, `tex.js`) |

Os arquivos `ocr_*.py` e `traducao.py` são atalhos: o código vive em `app/` do WTeX, para os dois programas lerem e traduzirem igual.

## Dados e testes

- A biblioteca fica na pasta indicada por `app/caminhos.py` (`TEXANALYST_DADOS` ou `caminhos.json` mudam o lugar).
- Para testar, use sempre `TEXANALYST_DADOS` numa pasta descartável e, quando o WTeX for o teste, `WTEX_BIBLIOTECA_PORTA`
  numa porta livre. Sem isso, o teste se liga ao TexAnalyst que já estiver aberto.

## Limites conhecidos

A análise usa a camada de texto do PDF e reconhece rótulos em inglês e português. Páginas escaneadas precisam de OCR.
