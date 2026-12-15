# -*- coding: utf-8 -*-
"""Conversão de mídia: GIF animado -> MP4 (o editor e os renders tratam como vídeo em laço, quadro a quadro)."""

import subprocess

from . import audio_mix, projeto
from .ferr import FFMPEG, FFPROBE  # noqa: E402,F401


def gif_para_mp4(nome, arq):
    origem = projeto.dentro(nome, arq)
    destino = origem.with_suffix(".gif.mp4")
    if not destino.exists() or destino.stat().st_mtime < origem.stat().st_mtime:
        r = subprocess.run([FFMPEG, "-y", "-v", "error", "-i", str(origem), "-movflags", "+faststart", "-pix_fmt", "yuv420p",
                            "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-crf", "16", str(destino)],
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        if r.returncode != 0:
            raise RuntimeError("ffmpeg falhou ao converter o GIF: " + r.stderr[-400:])
    rel = destino.relative_to(projeto.pasta(nome).resolve()).as_posix()
    return {"arq": rel, "dur": audio_mix.duracao(destino)}
