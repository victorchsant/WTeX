# -*- coding: utf-8 -*-
"""Ambiente do LRender dentro do WTeX: qual Python tem o Playwright (render HTML) e o Manim (render Manim), e se o ffmpeg existe.
O editor funciona sem eles (a prévia é no navegador); só o botão Renderizar precisa. Instalação opcional por job em segundo plano."""
import json
import os
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

from . import projeto
from .ferr import FFMPEG

SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
_cache = {}
JOB = {'ativo': False, 'msg': '', 'erro': '', 'pct': 0.0}


def _cfg():
    try:
        return json.loads((projeto.DADOS / 'config.json').read_text(encoding='utf-8'))
    except Exception:
        return {}


def _candidatos():
    c = _cfg(); vistos, r = set(), []
    cand = [c.get('python_render'), sys.executable, shutil.which('python'), 'C:/Python310/python.exe', 'C:/Python311/python.exe', 'C:/Python312/python.exe']
    for p in (Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'Python').glob('Python3*'):
        cand.append(str(p / 'python.exe'))
    for p in cand:
        if p and Path(p).is_file() and str(Path(p).resolve()).lower() not in vistos:
            vistos.add(str(Path(p).resolve()).lower()); r.append(str(p))
    return r


_TEM = {}
_TRAVA = threading.RLock()


def _tem(py, mod):
    """o módulo existe nesse Python? find_spec não importa (importar o manim demorava vários segundos); uma só chamada por Python"""
    if py not in _TEM:
        try:
            r = subprocess.run([py, '-c', 'import importlib.util as u; print(*[u.find_spec(m) is not None for m in ("playwright", "manim")])'], capture_output=True, timeout=60, stdin=subprocess.DEVNULL, creationflags=SEM_JANELA)
            a = r.stdout.decode().split()
            if not (r.returncode == 0 and len(a) == 2):
                return False          # a pergunta falhou: não guarda, para perguntar de novo depois
            _TEM[py] = {'playwright': a[0] == 'True', 'manim': a[1] == 'True'}
        except Exception:
            return False
    return _TEM[py][mod]


def _chromium(py):
    """(tem o navegador do Playwright?, motivo quando não)"""
    try:
        r = subprocess.run([py, '-c', 'from playwright.sync_api import sync_playwright as s\np=s().start()\nimport os\nprint(os.path.exists(p.chromium.executable_path))\np.stop()'],
                           capture_output=True, timeout=90, stdin=subprocess.DEVNULL, creationflags=SEM_JANELA)
        saida = r.stdout.decode('utf-8', 'replace').strip()
        if saida.endswith('True'):
            return True, ''
        if saida.endswith('False'):
            return False, 'o navegador Chromium do Playwright não está baixado'
        linhas = [x for x in r.stderr.decode('utf-8', 'replace').strip().splitlines() if x.strip()]
        return False, 'o teste do Playwright falhou: ' + (linhas[-1][:300] if linhas else 'código %s' % r.returncode)
    except subprocess.TimeoutExpired:
        return False, 'o teste do Playwright não respondeu em 90 s (computador ocupado?)'
    except Exception as e:
        return False, 'não consegui testar o Playwright: %s' % e


def detecta(forca=False):
    """{'python', 'playwright', 'chromium', 'manim', 'ffmpeg'}: o melhor Python encontrado (o que tem mais coisas)"""
    with _TRAVA:
        return _detecta(forca)


def _detecta(forca):
    if _cache and not forca:
        r = _cache['r']
        if (r['chromium'] and r['manim']) or time.time() - _cache['quando'] < 45:          # faltando algo, confere de novo depois de um tempo (pode ter sido passageiro)
            return r
        _TEM.clear()
    if forca:
        _TEM.clear()
    melhor = None
    for py in _candidatos():
        pw = _tem(py, 'playwright'); mn = _tem(py, 'manim'); pont = int(pw) * 2 + int(mn)
        if melhor is None or pont > melhor[0]:
            melhor = (pont, py, pw, mn)
        if pont == 3:
            break
    py, pw, mn = (melhor[1], melhor[2], melhor[3]) if melhor else ('', False, False)
    tem_chromium, motivo = _chromium(py) if pw else (False, 'o Python "%s" não tem o pacote playwright' % (py or '(nenhum encontrado)'))
    r = {'python': py, 'playwright': pw, 'chromium': tem_chromium, 'motivo': motivo, 'manim': mn, 'ffmpeg': shutil.which('ffmpeg') is not None or Path(FFMPEG).is_file()}
    _cache['r'] = r; _cache['quando'] = time.time()
    return r


def instala_playwright():
    """pip install playwright + playwright install chromium no Python escolhido (≈150 MB; só quando a pessoa pede)"""
    if JOB['ativo']:
        return
    JOB.update(ativo=True, msg='instalando o Playwright…', erro='', pct=0.1)

    def f():
        try:
            py = detecta(True)['python'] or sys.executable
            r = subprocess.run([py, '-m', 'pip', 'install', 'playwright'], capture_output=True, timeout=1800, creationflags=SEM_JANELA)
            if r.returncode != 0:
                raise RuntimeError('pip falhou: ' + (r.stdout + r.stderr).decode('utf-8', 'ignore')[-400:])
            JOB.update(msg='baixando o Chromium (≈150 MB)…', pct=0.5)
            r = subprocess.run([py, '-m', 'playwright', 'install', 'chromium'], capture_output=True, timeout=3600, creationflags=SEM_JANELA)
            if r.returncode != 0:
                raise RuntimeError('playwright install falhou: ' + (r.stdout + r.stderr).decode('utf-8', 'ignore')[-400:])
            JOB.update(msg='pronto', pct=1.0)
        except Exception as e:  # noqa: BLE001
            JOB['erro'] = str(e)
        finally:
            JOB['ativo'] = False
            _cache.clear()
    threading.Thread(target=f, daemon=True).start()
