# -*- coding: utf-8 -*-
"""Dicionários do corretor ortográfico: não vêm no repositório do WTeX; a pessoa baixa o idioma que quiser, uma vez.

Fonte: listas do projeto pyspellchecker (código MIT; as frequências são derivadas do OpenSubtitles, e a licença dos DADOS
não está confirmada: ver THIRD_PARTY.md). O WTeX só converte o arquivo para "uma palavra por linha".
Onde ficam: dados/dicionarios/<idioma>.txt. Quem já tem as listas em app/web/vendor/dic (instalação antiga) continua usando."""
import gzip
import io
import json
import os
import threading
import urllib.request
from pathlib import Path

AQUI = Path(__file__).resolve().parent
PASTA = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent / 'dados')) / 'dicionarios'
ANTIGA = AQUI / 'web' / 'vendor' / 'dic'
# WTEX_DIC_URL: outra origem (os testes usam um servidor local)
BASE = os.environ.get('WTEX_DIC_URL') or 'https://raw.githubusercontent.com/barrust/pyspellchecker/master/spellchecker/resources/'
ORIGEM = 'projeto pyspellchecker (github.com/barrust/pyspellchecker)'
IDIOMAS = {'pt': 'Português', 'en': 'English', 'es': 'Español', 'fr': 'Français', 'de': 'Deutsch', 'it': 'Italiano'}
MAXIMO = 40_000_000
_jobs = {}
_trava = threading.Lock()


def caminho(idioma):
    """arquivo do dicionário instalado, ou None"""
    if idioma not in IDIOMAS:
        return None
    for p in (PASTA / (idioma + '.txt'), ANTIGA / (idioma + '.txt')):
        if p.is_file():
            return p
    return None


def estado():
    return {'ok': True, 'origem': ORIGEM, 'idiomas': {i: {'nome': n, 'instalado': bool(caminho(i)), 'job': dict(_jobs[i]) if i in _jobs else None} for i, n in IDIOMAS.items()}}


def converte(bruto_gz):
    """json.gz {palavra: frequência} -> texto com uma palavra por linha, da mais frequente para a menos"""
    d = json.loads(gzip.GzipFile(fileobj=io.BytesIO(bruto_gz)).read(MAXIMO * 4).decode('utf-8'))
    if not isinstance(d, dict) or len(d) < 100:
        raise ValueError('o arquivo não parece um dicionário')
    vistos, linhas = set(), []
    for p, _f in sorted(((str(p).lower(), f) for p, f in d.items() if p), key=lambda x: -x[1]):
        if p not in vistos and '\n' not in p:
            vistos.add(p)
            linhas.append(p)
    return '\n'.join(linhas) + '\n'


def _roda(idioma, job):
    try:
        req = urllib.request.Request(BASE + idioma + '.json.gz', headers={'User-Agent': 'WTeX-dicionarios/1.0'})
        pedacos, lido = [], 0
        with urllib.request.urlopen(req, timeout=90) as r:
            total = int(r.headers.get('Content-Length') or 0)
            while True:
                b = r.read(65536)
                if not b:
                    break
                lido += len(b)
                if lido > MAXIMO:
                    raise ValueError('arquivo grande demais')
                pedacos.append(b)
                job['pct'] = lido / total if total else 0
        job['msg'] = 'preparando…'
        texto = converte(b''.join(pedacos))
        PASTA.mkdir(parents=True, exist_ok=True)
        tmp = PASTA / (idioma + '.parte')
        tmp.write_text(texto, encoding='utf-8', newline='\n')
        tmp.replace(PASTA / (idioma + '.txt'))
        job.update(ok=True, msg='instalado', pct=1)
    except Exception as e:  # noqa: BLE001
        job.update(erro=True, msg='Não consegui baixar o dicionário: %s' % e)


def baixa(idioma):
    if idioma not in IDIOMAS:
        return {'ok': False, 'erro': 'Idioma desconhecido.'}
    with _trava:
        j = _jobs.get(idioma)
        if j and not j.get('ok') and not j.get('erro'):
            return {'ok': True}
        j = _jobs[idioma] = {'ok': False, 'erro': False, 'msg': 'baixando…', 'pct': 0}
    threading.Thread(target=_roda, args=(idioma, j), daemon=True).start()
    return {'ok': True}


def remove(idioma):
    """apaga só o que o WTeX baixou"""
    p = PASTA / (idioma + '.txt')
    if idioma in IDIOMAS and p.is_file():
        p.unlink()
    _jobs.pop(idioma, None)
    return {'ok': True}
