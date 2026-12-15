# LRender (Animation area)

Two parts: **Presentation** (a video from Beamer slides, with a voice) and the **Video Editor** (a timeline with
mathematics elements).

![The Video Editor.](../../app/web/ajuda/img/editor-de-video.png)

![The same instant in both engines.](../../app/web/ajuda/img/ver-quadro.png)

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
| `app/web/lrender/elementos.js`, `elementos2.js` | the elements |
| `app/web/lrender/anim.js`, `cena.js` | keyframes and the stage |
| `app/web/lrender/aulas.js`, `modelos.js` | ready-made lessons and templates |
| `app/web/lrender/gravacao.js`, `app/lrender/gravacao.py` | recording screen, camera and voice |
| `app/lrender/manim_gen.py`, `render_manim.py`, `render_html.py`, `render_quadro.py` | renders |
| `app/lrender/analise.py`, `audio_mix.py` | warnings before the render and loudness in LUFS |

## When creating or changing an element

The HTML drawing (`elementos.js`) and the Manim generation (`manim_gen.py`) are two separate pieces of code: compare one frame in both.
Lists that must stay identical: the fonts of the Text element.

## Known limits

- In Manim, "write" and "transform" animate slightly differently; light effects go through the browser.
- Neither engine draws TikZ inside a formula.
- Screen and camera recording has only been tested with simulated devices.
