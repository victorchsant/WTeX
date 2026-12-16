# LRender (área Animação)

Duas partes: **Apresentação** (vídeo a partir de slides Beamer, com voz) e **Editor de Vídeo** (linha do tempo com
elementos de matemática).

![O Editor de Vídeo.](../../../app/web/ajuda/img/editor-de-video.png)

![O mesmo instante nos dois motores.](../../../app/web/ajuda/img/ver-quadro.png)

## O que há no editor

- Texto, fórmulas, contas passo a passo, gráficos animados, formas, mídia e gravação da tela, da câmera e da voz.
- Matemática avançada: curvas paramétricas e implícitas, campos de vetores, superfícies 3D, geometria dinâmica, matrizes,
  grafos, distribuições, plano complexo e cenas Manim prontas.
- Edição: quadros-chave, seleção de vários, agrupar, alinhar, bloquear, marcadores, máscara em forma, vídeo em reverso,
  fade e ducking no áudio, legendas a partir da narração e diagramas animados do TexAnalyst.
- Máscara, reverso e os elementos avançados são desenhados pelo navegador, também no motor Manim.

## Dois motores de render

| Motor | Precisa de | Como desenha |
|---|---|---|
| HTML | Playwright e Chromium | igual à prévia, quadro a quadro |
| Manim | Manim e LaTeX | elementos matemáticos no Manim; o resto passa pelo navegador |

Os dois usam o ffmpeg. Para conferir sem gerar vídeo, o botão **Quadro** desenha um instante só.

## Onde está o código

| Arquivo | Assunto |
|---|---|
| `app/video.py`, `voz_motor.py` | Apresentação e vozes |
| `app/web/lrender/app.js` | tela do editor |
| `app/web/lrender/elementos.js` a `elementos4.js` | os elementos |
| `app/web/lrender/organizar.js`, `audio.js`, `mascara.js` | seleção e alinhamento, som e legendas, máscaras |
| `app/web/lrender/cenas_prontas.js`, `app/lrender/cenas_manim.py`, `cena_pronta.py` | cenas Manim prontas |
| `app/web/lrender/anim.js`, `cena.js` | quadros-chave e palco |
| `app/web/lrender/aulas.js`, `modelos.js`, `modelos_mat.js` | aulas prontas e modelos |
| `app/web/lrender/gravacao.js`, `app/lrender/gravacao.py` | gravar tela, câmera e voz |
| `app/lrender/manim_gen.py`, `render_manim.py`, `render_html.py`, `render_quadro.py` | renders |
| `app/lrender/analise.py`, `audio_mix.py` | aviso antes do render e volume em LUFS |

## Ao criar ou mudar um elemento

O desenho em HTML (`elementos.js`) e a geração para o Manim (`manim_gen.py`) são dois códigos: compare um quadro nos dois.
Listas que precisam ficar iguais: as fontes do elemento Texto.

## Limites conhecidos

- No Manim, "escrever" e "transformar" animam de um jeito um pouco diferente; efeitos de luz passam pelo navegador.
- Nenhum motor desenha TikZ dentro de uma fórmula.
- A gravação de tela e câmera só foi testada com aparelhos simulados.
