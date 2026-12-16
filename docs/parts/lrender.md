# LRender (Animation area)

Two parts: **Presentation** (a video from Beamer slides, with a voice) and the **Video Editor** (a timeline with
mathematics elements).

![The Video Editor.](../../app/web/ajuda/img/editor-de-video.png)

![The same instant in both engines.](../../app/web/ajuda/img/ver-quadro.png)

## What is in the editor

- Text, formulas, equation steps, animated graphs, shapes, media and recording of screen, camera and voice.
- Advanced mathematics: parametric and implicit curves, vector fields, 3D surfaces, dynamic geometry, matrices, graphs,
  distributions, complex plane, and ready Manim scenes.
- Editing: keyframes, multiple selection, group, align, lock, markers, shape masks, reverse video, audio fades and ducking,
  captions from the narration, animated TexAnalyst diagrams.

## Two render engines

| Engine | Needs | How it draws |
|---|---|---|
| HTML | Playwright and Chromium | the same as the preview, frame by frame |
| Manim | Manim and LaTeX | mathematics elements in Manim; the rest goes through the browser |

Both use ffmpeg. To check without producing a video, the **Frame** button draws a single instant.

## Where the code is

| File | Subject |
|---|---|
| `app/video.py`, `voz_motor.py` | Presentation and voices |
| `app/web/lrender/app.js` | the editor screen |
| `app/web/lrender/elementos.js` to `elementos4.js` | the elements |
| `app/web/lrender/organizar.js`, `audio.js`, `mascara.js` | selection and alignment, sound and captions, masks |
| `app/web/lrender/cenas_prontas.js`, `app/lrender/cenas_manim.py`, `cena_pronta.py` | ready Manim scenes |
| `app/web/lrender/anim.js`, `cena.js` | keyframes and the stage |
| `app/web/lrender/aulas.js`, `modelos.js`, `modelos_mat.js` | ready-made lessons and templates |
| `app/web/lrender/gravacao.js`, `app/lrender/gravacao.py` | recording screen, camera and voice |
| `app/lrender/manim_gen.py`, `render_manim.py`, `render_html.py`, `render_quadro.py` | renders |
| `app/lrender/analise.py`, `audio_mix.py` | warnings before the render and loudness in LUFS |

## When creating or changing an element

The HTML drawing (`elementos.js`) and the Manim generation (`manim_gen.py`) are two separate pieces of code: compare one frame in both.
Lists that must stay identical: the fonts of the Text element.

## Known limits

- In Manim, "write" and "transform" animate slightly differently; light effects go through the browser.
- Neither engine draws TikZ inside a formula.
- Masks, reverse video and the advanced mathematics elements are drawn by the browser, also in the Manim engine.
- Caption times are estimated from the length of each piece.
- Ready 3D scenes take about a minute or more to generate.
- Screen and camera recording has only been tested with simulated devices.
