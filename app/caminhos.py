# -*- coding: utf-8 -*-
"""Onde ficam as coisas do WTeX, num lugar só: dados do usuário, o TexAnalyst e a pasta de dados dele.

Há dois jeitos de rodar:
- pela pasta do projeto (desenvolvimento): os dados ficam em WTeX/dados, fora do Git;
- instalado (existe o arquivo instalado.json na pasta do programa, criado pelo instalador): os dados ficam em
  %LOCALAPPDATA%/WTeX/dados, separados do programa, para atualizar ou desinstalar sem apagar nada do usuário.

Um caminho especial pode ser escrito em <dados>/caminhos.json, por exemplo {"texanalyst_dados": "D:/minha biblioteca"}.
Este arquivo usa só a biblioteca padrão (o TexAnalyst também o carrega).
"""
import json
import os
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
INSTALADO = (RAIZ / 'instalado.json').is_file()
VIZINHAS = (RAIZ.parent / 'Leitor de Enunciados', RAIZ.parent / 'TexAnalyst')          # como era antes de o TexAnalyst vir para dentro do projeto


def dados():
    if os.environ.get('WTEX_DADOS'):
        return Path(os.environ['WTEX_DADOS'])
    if INSTALADO:
        if os.name != 'nt':          # Linux: ~/.local/share; macOS: ~/Library/Application Support
            base = Path(os.environ.get('XDG_DATA_HOME') or (Path.home() / ('Library/Application Support' if sys.platform == 'darwin' else '.local/share')))
            return base / 'WTeX' / 'dados'
        return Path(os.environ.get('LOCALAPPDATA') or Path.home() / 'AppData' / 'Local') / 'WTeX' / 'dados'
    return RAIZ / 'dados'


def prepara():
    """na versão instalada, avisa todos os módulos (e os processos filhos) onde ficam os dados; chamar antes de importá-los"""
    if INSTALADO and not os.environ.get('WTEX_DADOS'):
        d = dados()
        d.mkdir(parents=True, exist_ok=True)
        os.environ['WTEX_DADOS'] = str(d)


def configurados():
    try:
        return json.loads((dados() / 'caminhos.json').read_text(encoding='utf-8-sig'))
    except (OSError, ValueError):
        return {}


def texanalyst():
    """a pasta do TexAnalyst (a que tem app/servidor.py), ou None"""
    for c in (os.environ.get('WTEX_TEXANALYST'), RAIZ / 'texanalyst', *VIZINHAS):
        if c and (Path(c) / 'app' / 'servidor.py').is_file():
            return Path(c)
    return None


def dados_texanalyst():
    """a pasta com a biblioteca do usuário. Ordem: TEXANALYST_DADOS; caminhos.json; a biblioteca antiga ao lado (só no uso normal:
    em teste, com WTEX_DADOS, e na versão instalada ela nunca é usada sozinha); senão <dados>/texanalyst"""
    if os.environ.get('TEXANALYST_DADOS'):
        return Path(os.environ['TEXANALYST_DADOS'])
    escolhida = configurados().get('texanalyst_dados')
    if escolhida:
        return Path(escolhida)
    if not INSTALADO and not os.environ.get('WTEX_DADOS'):
        for v in VIZINHAS:
            if (v / 'app' / 'dados').is_dir():
                return v / 'app' / 'dados'
    return dados() / 'texanalyst'


def python_do_texanalyst(pasta):
    """o Python com as bibliotecas do TexAnalyst, se houver um ambiente próprio"""
    for base in (Path(pasta), RAIZ, *VIZINHAS):
        py = base / 'ambiente' / 'Scripts' / 'python.exe'
        if py.is_file():
            return py
    return None


def modelos_do_texanalyst(nome):
    """pasta de modelos baixados pelo TexAnalyst (modelos_ocr, modelos_traducao), para não baixar duas vezes"""
    bases = [Path(os.environ['WTEX_TEXANALYST'])] if os.environ.get('WTEX_TEXANALYST') else [RAIZ / 'texanalyst', *VIZINHAS]
    for b in bases:
        if (b / nome).is_dir():
            return b / nome
    return bases[0] / nome
