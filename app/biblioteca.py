# -*- coding: utf-8 -*-
"""WTeX — modo Biblioteca: o TexAnalyst (leitor de enunciados de artigos) dentro do WTeX.

O TexAnalyst continua sendo o programa de sempre (servidor próprio, banco e OCR dele). O WTeX só o liga quando o modo Biblioteca é aberto, mostra a interface
dentro da janela e encerra o servidor junto com o WTeX (o TexAnalyst confere o processo pai). O programa fica em WTeX/texanalyst
(ou na pasta indicada pela variável WTEX_TEXANALYST); onde fica a biblioteca do usuário é decidido em caminhos.py. A sessão "Exemplos e testes" (pasta biblioteca/Exemplos e testes do WTeX) é registrada
e analisada na primeira vez, SEM mexer na pasta principal da biblioteca do usuário."""
import json
import os
import socket
import subprocess
import sys
import threading
import time
import urllib.request
from pathlib import Path

import caminhos

RAIZ = Path(__file__).resolve().parent.parent
PORTA = int(os.environ.get('WTEX_BIBLIOTECA_PORTA') or 8780)
EXEMPLOS = RAIZ / 'biblioteca' / 'Exemplos e testes'
NOME_SESSAO = 'Exemplos e testes'
_estado = {'proc': None, 'erro': '', 'exemplos': None}


def _url(caminho=''):
    return 'http://127.0.0.1:%d%s' % (PORTA, caminho)          # 127.0.0.1 e não localhost: no Windows o localhost tenta ::1 primeiro e cada conexão perde ~2 s


def pasta_texanalyst():
    return caminhos.texanalyst()


def _porta_aberta(espera=0.25):
    """a porta aceita conexão? (no Windows uma conexão recusada demora ~2 s; com timeout curto, não esperamos pela recusa)"""
    s = socket.socket()
    s.settimeout(espera)
    try:
        s.connect(('127.0.0.1', PORTA))
        return True
    except Exception:
        return False
    finally:
        s.close()


def ativo(espera=0.25):
    if not _porta_aberta(espera):
        return False
    try:
        urllib.request.urlopen(_url('/api/config'), timeout=3)
        return True
    except Exception:
        return False


def _api(metodo, caminho, corpo=None, timeout=30):
    dados = json.dumps(corpo).encode('utf-8') if corpo is not None else None
    req = urllib.request.Request(_url('/api' + caminho), data=dados, method=metodo, headers={'Content-Type': 'application/json'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.loads(r.read().decode('utf-8') or 'null')


def estado():
    p = pasta_texanalyst()
    return {'instalado': bool(p), 'pasta': str(p) if p else '', 'rodando': ativo(), 'url': _url('/'), 'sessao': NOME_SESSAO, 'erro': _estado['erro']}


_trava = threading.Lock()


def inicia(espera=45):
    """liga o servidor do TexAnalyst (se ainda não estiver no ar); True quando responde"""
    with _trava:          # o aquecimento da abertura e o clique em Biblioteca podem chegar juntos: sem a trava subiam dois (o Windows deixa os dois usarem a mesma porta)
        return _inicia(espera)


def _inicia(espera):
    if ativo():
        return True
    p = pasta_texanalyst()
    if not p:
        _estado['erro'] = 'Não encontrei o TexAnalyst (a pasta texanalyst do WTeX). Se ele está em outro lugar, defina a variável WTEX_TEXANALYST com o caminho.'
        return False
    exe = str(caminhos.python_do_texanalyst(p) or sys.executable)
    env = dict(os.environ, TEXANALYST_PAI=str(os.getpid()), TEXANALYST_PORTA=str(PORTA), TEXANALYST_DADOS=str(caminhos.dados_texanalyst()), WTEX_APP=str(RAIZ / 'app'))
    try:
        _estado['proc'] = subprocess.Popen([exe, str(p / 'app' / 'servidor.py'), '--sem-navegador'], cwd=str(p / 'app'), env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                                           creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    except Exception as e:
        _estado['erro'] = 'Não consegui iniciar o TexAnalyst: %s' % e
        return False
    t0 = time.time()
    while time.time() - t0 < espera:
        if ativo(0.08):          # ligando: perguntas curtas e frequentes, para não somar meio segundo à espera
            _estado['erro'] = ''
            return True
        if _estado['proc'].poll() is not None:
            _estado['erro'] = 'O TexAnalyst fechou ao iniciar (código %s). Veja app\\servidor.log na pasta dele.' % _estado['proc'].returncode
            return False
        time.sleep(0.04)
    _estado['erro'] = 'O TexAnalyst demorou demais para responder.'
    return False


def exemplos_prontos():
    """já estão registrados todos os PDFs da sessão de exemplos?"""
    if not EXEMPLOS.is_dir():
        return True
    caminhos = {str(p).lower() for p in EXEMPLOS.glob('*.pdf')}
    ja = {str(p['caminho']).lower() for p in (_api('GET', '/papers') or [])}
    return caminhos <= ja


def prepara_exemplos():
    """registra os PDFs da sessão "Exemplos e testes" e põe na fila a análise dos que ainda são novos; devolve {'novos', 'analisando'}"""
    if not EXEMPLOS.is_dir():
        return {'novos': 0, 'analisando': 0}
    r = _api('POST', '/adicionar-pasta', {'pasta': str(EXEMPLOS)})
    ids = set(r.get('ids') or [])
    fila = 0
    for pp in _api('GET', '/papers') or []:
        if pp['id'] in ids and pp.get('estado') == 'novo':
            _api('POST', '/papers/%d/analisar' % pp['id'])
            fila += 1
    _estado['exemplos'] = {'novos': r.get('novos', 0), 'analisando': fila}
    return _estado['exemplos']


def _seguro(f):
    try:
        return f()
    except Exception as e:
        _estado['erro'] = 'exemplos: %s' % e


def cria_diagrama(nome, dados):
    """cria um diagrama NOVO na biblioteca do TexAnalyst (nunca sobrescreve um existente: o nome ganha um número)"""
    if not inicia():
        return {'ok': False, 'erro': _estado['erro'] or 'Não consegui ligar o TexAnalyst.'}
    ja = {d['nome'] for d in (_api('GET', '/diagramas') or [])}
    final, i = nome, 2
    while final in ja:
        final = '%s (%d)' % (nome, i)
        i += 1
    r = _api('POST', '/diagramas', {'nome': final, 'dados': dados})
    return {'ok': True, 'id': r['id'], 'nome': final, 'url': _url('/')}


def trata(met, p, corpo=None):
    """rotas /api/biblioteca/...: devolve (status, json)"""
    acao = p[len('/api/biblioteca/'):]
    if acao == 'estado':
        return 200, estado()
    if acao == 'iniciar' and met == 'POST':
        if not inicia():
            return 200, dict(estado(), ok=False)
        ex = {'em_segundo_plano': True}
        try:
            if not exemplos_prontos():          # só na primeira vez (ou se faltar algum): registra e analisa em segundo plano, sem segurar a abertura
                threading.Thread(target=lambda: _seguro(prepara_exemplos), daemon=True).start()
        except Exception as e:
            ex = {'erro': str(e)}
        return 200, dict(estado(), ok=True, exemplos=ex)
    return 404, {'erro': 'rota desconhecida'}
