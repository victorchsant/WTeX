# Wgeometry (Graphics area)

2D and 3D drawing with TikZ and Matplotlib output, functions, simulations and a Python workspace.

![A diagram in the 2D drawing.](../../app/web/ajuda/img/grafico-diagrama.png)

![Arrows redraw themselves so they do not cross the boxes.](../../app/web/ajuda/img/setas-desviam.png)

## Where the code is

| File (`app/web/`) | Subject |
|---|---|
| `desenho.js`, `rotas.js` | 2D drawing and arrows that route around objects (`rotas.js` also serves TexAnalyst's Diagrams) |
| `wgeo_d3.js` | 3D drawing |
| `wgeo_funcoes.js`, `wgeo_3d.js` | functions in the plane and in space |
| `wgeo_sim.js`, `wgeo_scene.js` | template simulations and the 2D/3D Scene |
| `wgeo_vetores.js`, `wgeo_optica.js` | draggable vectors and optics |
| `wgeo_pygame.js`, `wgeo_pg_pecas.js` | pygame inside the window |

In Python: `app/tikz.py` compiles TikZ; `app/wgeo_py/` generates the standalone programs and runs pygame without a window
(`servico.py`, `gera.py`, `pg_embed.py`, `pg_runner.py`).

## What the user generates

Exported programs carry a little of WTeX's code inside; the license's additional permission
([LICENSE-EXCEPTION.md](../../LICENSE-EXCEPTION.md)) lets users use what they generate freely.

## Known limits

- In the 3D Scene, boxes and solids rotate only around the z axis; they do not tip over.
- Optics and vectors have no Matplotlib output.
- Simulations need pygame, which the program offers to install.
