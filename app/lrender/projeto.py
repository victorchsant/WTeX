# -*- coding: utf-8 -*-
"""Projetos do LRender: uma pasta por projeto em LRender/projetos/<nome>/ com project.json,
audio/ (narração e música), media/ (imagens e vídeos), render/ (saídas), manim/ (cenas geradas)."""
import json
import os
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent          # = WTeX/app
DADOS = Path(os.environ.get("WTEX_DADOS") or (RAIZ.parent / "dados")) / "lrender"
PROJETOS = DADOS / "projetos"
SUBPASTAS = ("audio", "media", "render", "manim")


def config():
    cfg = {"porta": int(os.environ.get("WTEX_PORTA") or 8791), "voz_padrao": "", "idioma": "pt-br", "velocidade_padrao": 1.1}
    p = DADOS / "config.json"
    if p.exists():
        cfg.update(json.loads(p.read_text(encoding="utf-8")))
    return cfg


def nome_valido(nome):
    nome = (nome or "").strip()
    if not re.fullmatch(r"[\w\- .()À-ÿ]{1,60}", nome) or nome in (".", ".."):
        raise ValueError("nome de projeto inválido")
    return nome


def pasta(nome):
    return PROJETOS / nome_valido(nome)


def dentro(nome, rel):
    """Caminho dentro do projeto, impedindo sair da pasta dele."""
    base = pasta(nome).resolve()
    alvo = (base / rel).resolve()
    if base != alvo and base not in alvo.parents:
        raise ValueError("caminho fora do projeto")
    return alvo


def listar():
    PROJETOS.mkdir(parents=True, exist_ok=True)
    return sorted(p.name for p in PROJETOS.iterdir() if p.is_dir())


def padrao(nome):
    return {
        "nome": nome, "largura": 1920, "altura": 1080, "fps": 30, "fundo": "#0b0f1a", "duracao": 0,
        "trilhas": [
            {"id": "V2", "nome": "Matemática", "tipo": "video"},
            {"id": "V1", "nome": "Mídia", "tipo": "video"},
            {"id": "A1", "nome": "Narração", "tipo": "audio"},
            {"id": "A2", "nome": "Música / áudio", "tipo": "audio"},
        ],
        "clipes": [],
    }


def carregar(nome):
    d = pasta(nome)
    f = d / "project.json"
    if not f.exists():
        d.mkdir(parents=True, exist_ok=True)
        for s in SUBPASTAS:
            (d / s).mkdir(exist_ok=True)
        salvar(nome, padrao(nome))
    return json.loads(f.read_text(encoding="utf-8"))


def salvar(nome, dados):
    d = pasta(nome)
    d.mkdir(parents=True, exist_ok=True)
    for s in SUBPASTAS:
        (d / s).mkdir(exist_ok=True)
    (d / "project.json").write_text(json.dumps(dados, ensure_ascii=False, indent=1), encoding="utf-8", newline="\n")


def duracao_total(proj):
    m = max([c["ini"] + c["dur"] for c in proj["clipes"]] or [1.0])
    return float(proj["duracao"]) if proj.get("duracao") else max(m, 1.0)


# ---------- camadas e efeitos (espelho de app/cena.js) ----------
FX_PAD = {"entrada": "nenhuma", "dEnt": 0.5, "saida": "nenhuma", "dSai": 0.5, "laco": "nenhum", "opac": 1, "giro": 0, "blur": 0,
          "brilho": 1, "contraste": 1, "satur": 1, "matiz": 0, "cinza": 0, "sepia": 0, "inverter": 0, "sombra": 0, "luz": 0, "luzCor": ""}


def animado(c, proj=None):
    """clipe com quadros-chave, giro/opacidade/desfoque fixos, ou projeto com câmera animada: só o Chromium (a mesma cena da prévia) sabe desenhar"""
    if c.get("chaves") or c.get("chavesCor") or c.get("chavesPar"):
        return True
    if proj and (proj.get("camera") or {}).get("chaves"):
        return True
    return bool(c.get("rot")) or (c.get("opac") is not None and float(c.get("opac")) != 1) or bool(c.get("blur"))


# animações de texto que o Manim não tem: o elemento vai para o navegador, para sair como na prévia
ANIM_SO_HTML = {'texto': ('desfoque por letra', 'brilho passando')}


def peso_animado(c):
    try:
        return c.get('tipo') == 'texto' and float((c.get('params') or {}).get('pesoFim') or 0) > 0
    except (TypeError, ValueError):
        return False


def so_html(c):
    if (c.get('mascara') or {}).get('forma') not in (None, '', 'nenhuma') or (c.get('params') or {}).get('sentido') == 'reverso':
        return True          # máscara em forma e vídeo em reverso: só o navegador desenha
    return (c.get('params') or {}).get('anim') in ANIM_SO_HTML.get(c.get('tipo'), ()) or peso_animado(c)


def fx_ativo(c):
    f = c.get("fx") or {}
    return any(k in f and f[k] is not None and f[k] != v for k, v in FX_PAD.items())


def visuais(proj):
    """Clipes visuais de baixo para cima: camada, depois trilha (a primeira trilha da lista fica em cima), depois ordem no projeto."""
    n = len(proj["trilhas"])
    rank = {t["id"]: n - i for i, t in enumerate(proj["trilhas"])}
    itens = [(c.get("camada", 0) or 0, rank.get(c["trilha"], 0), i, c) for i, c in enumerate(proj["clipes"]) if c.get("tipo") != "audio"]
    return [x[3] for x in sorted(itens, key=lambda x: x[:3])]
