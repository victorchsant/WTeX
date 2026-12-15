# Wgeometry (área Gráfico)

Desenho 2D e 3D com saída em TikZ e Matplotlib, funções, simulações e uma área de Python.

![Diagrama no desenho 2D.](../../../app/web/ajuda/img/grafico-diagrama.png)

![As setas se refazem para não passar por cima das caixas.](../../../app/web/ajuda/img/setas-desviam.png)

## Onde está o código

| Arquivo (`app/web/`) | Assunto |
|---|---|
| `desenho.js`, `rotas.js` | desenho 2D e setas que desviam (`rotas.js` também serve aos Diagramas do TexAnalyst) |
| `wgeo_d3.js` | desenho 3D |
| `wgeo_funcoes.js`, `wgeo_3d.js` | funções no plano e no espaço |
| `wgeo_sim.js`, `wgeo_scene.js` | simulações por modelo e Cena 2D/3D |
| `wgeo_vetores.js`, `wgeo_optica.js` | vetores arrastáveis e óptica |
| `wgeo_pygame.js`, `wgeo_pg_pecas.js` | pygame dentro da janela |

Em Python: `app/tikz.py` compila o TikZ; `app/wgeo_py/` gera os programas independentes e roda o pygame sem janela
(`servico.py`, `gera.py`, `pg_embed.py`, `pg_runner.py`).

## O que o usuário gera

Os programas exportados levam dentro um pouco do código do WTeX; a permissão adicional da licença
([LICENSE-EXCEPTION.md](../../../LICENSE-EXCEPTION.md)) libera o uso do que o usuário gera.

## Limites conhecidos

- Na Cena 3D, caixas e sólidos giram só em torno do eixo z; não tombam.
- Na óptica e nos vetores não há saída para o Matplotlib.
- As simulações precisam do pygame, que o programa oferece instalar.
