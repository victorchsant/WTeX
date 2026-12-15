# -*- coding: utf-8 -*-
"""Abrir um arquivo (duplo clique no Explorador) no WTeX que já está aberto, em vez de abrir outra janela.

O segundo processo entrega o caminho ao servidor em uso (/api/pedidos); a página, que consulta essa rota a cada instante, abre o
arquivo numa guia da área certa. Se nenhuma janela estiver ouvindo, nada é entregue e o programa abre uma janela como sempre.
Só a biblioteca padrão: roda antes da tela de abertura.
"""
import json
import os
import sys
import time
import urllib.request
from pathlib import Path

EXTENSOES = {'.tex', '.sty', '.cls', '.bib', '.bbl', '.geo', '.wgeo', '.wfun', '.w3d', '.wsim', '.wd3', '.wscn', '.tikz', '.py'}
JANELA_VIVA = 6.0          # segundos desde a última consulta da página (ela consulta a cada ~1,5 s; escondida, o navegador espaça para até ~1 s a mais)

_fila = []
_ouviu = 0.0


# ---------------------------------------------------------------- no servidor
def caminho_valido(c):
    try:
        p = Path(c)
        return p.is_absolute() and p.suffix.lower() in EXTENSOES and p.is_file()
    except (OSError, ValueError, TypeError):
        return False


def recebe(caminhos):
    """um segundo processo quer entregar arquivos; só aceita se há uma janela ouvindo"""
    bons = [str(Path(c)) for c in caminhos if caminho_valido(c)]
    if not bons or time.time() - _ouviu > JANELA_VIVA:
        return {'entregue': False}
    _fila.extend(c for c in bons if c not in _fila)
    return {'entregue': True}


def retira():
    """a página pergunta se há algo para abrir"""
    global _ouviu
    _ouviu = time.time()
    saida = _fila[:]
    del _fila[:len(saida)]
    return {'abrir': saida}


# ---------------------------------------------------------------- no segundo processo
def entrega(porta, caminhos, espera=2.0):
    base = 'http://127.0.0.1:%d' % porta
    req = urllib.request.Request(base + '/api/pedidos', method='POST', data=json.dumps({'caminhos': [str(Path(c).resolve()) for c in caminhos]}).encode('utf-8'),
                                 headers={'Content-Type': 'application/json', 'Origin': base, 'Sec-Fetch-Site': 'same-origin'})
    try:
        with urllib.request.urlopen(req, timeout=espera) as r:
            return bool(json.loads(r.read().decode('utf-8')).get('entregue'))
    except Exception:
        return False


def traz_janela():
    """traz a janela do WTeX para a frente (o Windows permite porque este processo acabou de ser aberto pela pessoa)"""
    if sys.platform != 'win32' or os.environ.get('WTEX_SEM_SPLASH'):          # em teste, não mexe nas janelas
        return
    try:
        import ctypes
        from ctypes import wintypes
        u = ctypes.windll.user32
        achadas = []

        def olha(h, _):
            if not u.IsWindowVisible(h):
                return True
            t = ctypes.create_unicode_buffer(300)
            u.GetWindowTextW(h, t, 300)
            c = ctypes.create_unicode_buffer(80)
            u.GetClassNameW(h, c, 80)
            if (t.value == 'WTeX' or t.value.endswith(' — WTeX')) and c.value not in ('CabinetWClass', 'ExploreWClass'):          # uma pasta chamada WTeX não conta
                achadas.append(h)
            return True

        u.EnumWindows(ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)(olha), 0)
        if achadas:
            if u.IsIconic(achadas[0]):
                u.ShowWindow(achadas[0], 9)          # restaurar
            u.SetForegroundWindow(achadas[0])
    except Exception:
        pass
