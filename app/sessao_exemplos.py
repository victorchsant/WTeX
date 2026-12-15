# -*- coding: utf-8 -*-
"""WTeX — sessão GLOBAL de exemplos e modelos (menu ☰ > "Abrir sessão de exemplos" / "Restaurar exemplos").

Uma sessão pronta que abre, de uma vez, exemplos de cada modo: documentos (artigo, beamer, testes do Conferir e das Ferramentas), arquivos do Gráfico (desenho, funções,
3D, TikZ, Python/pygame e cenas de simulação), o beamer e o projeto "Exemplo" da Animação e a sessão "Exemplos e testes" da Biblioteca. Serve para testes futuros e
apresentações. As cópias ORIGINAIS ficam em exemplos_originais\\ ; "Restaurar exemplos" copia tudo de volta (os arquivos que você editou nos exemplos são sobrescritos,
e o projeto Exemplo do LRender anterior é guardado ao lado)."""
import os
import shutil
import time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
ORIG = RAIZ / 'exemplos_originais'

DOCUMENTOS = ['exemplos/exemplo.tex', 'exemplos/beamer_visual_completo.tex', 'exemplos/beamer_tikz_visual.tex', 'exemplos/exemplo2.tex', 'exemplos/conferir_testes.tex', 'exemplos/ferramentas_testes.tex']
GRAFICO = ['exemplos/graficos/fluxograma.wgeo', 'exemplos/graficos/plano_funcao.wgeo', 'exemplos/graficos/seno_parametros.wfun', 'exemplos/graficos/familia_parabolas.wfun',
           'exemplos/graficos/sela.w3d', 'exemplos/graficos/toro.w3d', 'exemplos/graficos/grafo.tikz', 'exemplos/graficos/pgfplots.tikz', 'exemplos/graficos/histograma.py',
           'exemplos/graficos/bolas_pygame.py', 'exemplos/graficos/pendulo.wscn', 'exemplos/graficos/ondas.wscn', 'exemplos/graficos/torre3d.wscn']
ANIMACAO = ['exemplos/modelos/apresentacao_beamer.tex']


def _abs(lista):
    return [str(RAIZ / r) for r in lista if (RAIZ / r).is_file()]


def manifesto():
    return {'ok': True, 'documentos': _abs(DOCUMENTOS), 'grafico': _abs(GRAFICO), 'animacao': _abs(ANIMACAO), 'projeto_lr': 'Exemplo', 'biblioteca': True,
            'tem_originais': ORIG.is_dir()}


def restaura():
    """copia os originais de volta (exemplos e biblioteca) e refaz o projeto Exemplo do LRender"""
    if not ORIG.is_dir():
        return {'ok': False, 'erro': 'A pasta exemplos_originais não foi encontrada.'}
    n = 0
    for f in ORIG.rglob('*'):
        if f.is_file() and f.name != 'LEIA-ME.txt':
            dest = RAIZ / f.relative_to(ORIG)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(str(f), str(dest))
            n += 1
    lr = False
    try:
        modelo = RAIZ / 'app' / 'lrender' / 'exemplo_modelo'
        dest = Path(os.environ.get('WTEX_DADOS') or (RAIZ / 'dados')) / 'lrender' / 'projetos' / 'Exemplo'
        if modelo.is_dir():
            if dest.exists():
                shutil.move(str(dest), str(dest.with_name('Exemplo.antes_de_restaurar_' + time.strftime('%Y%m%d_%H%M%S'))))
            shutil.copytree(str(modelo), str(dest))
            lr = True
    except Exception:
        lr = False
    return {'ok': True, 'arquivos': n, 'projeto_lr': lr}
