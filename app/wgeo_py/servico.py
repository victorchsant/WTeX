# -*- coding: utf-8 -*-
"""Serviço do Wgeometry para Simulações e pygame: gerar programas, rodar (janela do pygame, matplotlib, gravação em vídeo) e instalar o pygame.
Módulo separável: o servidor do WTeX só chama trata(h, met, rota, qs, corpo)."""
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path

from . import gera as _gera

AQUI = Path(__file__).resolve().parent
DADOS = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent.parent / 'dados')) / 'wgeo'
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
_proc = {'p': None, 'log': [], 'ativo': False, 'inicio': 0.0, 'saida': []}
_inst = {'ativo': False, 'msg': '', 'erro': ''}
_cache_estado = {}


def python_exe():
    return sys.executable


def _tem(mod):
    try:
        return subprocess.run([python_exe(), '-c', 'import ' + mod], capture_output=True, timeout=60, creationflags=SEM_JANELA).returncode == 0
    except Exception:
        return False


def estado(forca=False):
    if _cache_estado and not forca:
        return dict(_cache_estado, instalando=dict(_inst), rodando=_proc['ativo'])
    e = {'python': python_exe(), 'pygame': _tem('pygame'), 'numpy': _tem('numpy'), 'matplotlib': _tem('matplotlib'), 'ffmpeg': bool(_ffmpeg())}
    _cache_estado.update(e)
    return dict(e, instalando=dict(_inst), rodando=_proc['ativo'])


def _ffmpeg():
    exe = shutil.which('ffmpeg')
    if exe:
        return exe
    c = Path(os.environ.get('ProgramData', 'C:/ProgramData')) / 'chocolatey' / 'bin' / 'ffmpeg.exe'
    return str(c) if c.is_file() else None


def instalar(pacote):
    if pacote not in ('pygame', 'numpy', 'matplotlib') or _inst['ativo']:
        return
    _inst.update(ativo=True, msg='instalando %s…' % pacote, erro='')

    def f():
        try:
            r = subprocess.run([python_exe(), '-m', 'pip', 'install', pacote], capture_output=True, timeout=1800, creationflags=SEM_JANELA)
            if r.returncode != 0:
                raise RuntimeError('pip falhou: ' + (r.stdout + r.stderr).decode('utf-8', 'ignore')[-400:])
            _inst['msg'] = 'pronto'
        except Exception as e:  # noqa: BLE001
            _inst['erro'] = str(e)
        finally:
            _inst['ativo'] = False
            _cache_estado.clear()
    threading.Thread(target=f, daemon=True).start()


def modelos():
    return json.loads((AQUI / 'modelos_wsim.json').read_text(encoding='utf-8'))


def pasta_de(codigo):
    p = DADOS / hashlib.sha1(codigo.encode('utf-8')).hexdigest()[:16]
    p.mkdir(parents=True, exist_ok=True)
    return p


def _roda_fundo(cmd, cwd, env, saida_glob):
    def f():
        try:
            p = subprocess.Popen(cmd, cwd=str(cwd), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, env=env, creationflags=SEM_JANELA if 'janela' not in str(env.get('WGEO_MODO', '')) else 0)
            _proc['p'] = p
            for l in p.stdout:
                _proc['log'].append(l.decode('utf-8', 'ignore').rstrip())
                del _proc['log'][:-200]
            p.wait()
            _proc['log'].append('— terminou (código %d) em %.1f s' % (p.returncode, time.time() - _proc['inicio']))
        except Exception as e:  # noqa: BLE001
            _proc['log'].append('erro: %s' % e)
        finally:
            try:
                _proc['saida'] = [str(x) for x in saida_glob(cwd)]          # monta o vídeo / lista as saídas ANTES de avisar que terminou
            except Exception as e:  # noqa: BLE001
                _proc['log'].append('erro ao reunir a saída: %s' % e)
            _proc['ativo'] = False
    threading.Thread(target=f, daemon=True).start()


def rodar(codigo, modo, segundos=8, fps=30):
    """modo: 'janela' (pygame, janela própria) · 'script' (roda e recolhe gif/mp4/png) · 'gravar' (pygame sem janela → mp4)"""
    if _proc['ativo']:
        raise RuntimeError('Já há um programa rodando: pare-o antes.')
    d = pasta_de(codigo + modo)
    prog = d / 'programa.py'
    prog.write_text(codigo, encoding='utf-8')
    for velho in list(d.glob('*.gif')) + list(d.glob('*.mp4')) + list(d.glob('*.png')):
        velho.unlink(missing_ok=True)
    shutil.rmtree(d / 'quadros', ignore_errors=True)
    env = dict(os.environ, PYTHONUTF8='1', PYTHONIOENCODING='utf-8', WGEO_MODO=modo)
    _proc.update(log=['iniciando (%s)…' % modo], ativo=True, inicio=time.time(), saida=[], pasta=str(d))
    if modo == 'janela':
        _roda_fundo([python_exe(), str(prog)], d, env, lambda c: [])
    elif modo == 'script':
        _roda_fundo([python_exe(), str(prog)], d, env, lambda c: sorted(Path(c).glob('*.gif')) + sorted(Path(c).glob('*.mp4')) + sorted(Path(c).glob('*.png')))
    elif modo == 'gravar':
        n = int(segundos * fps)
        quadros = d / 'quadros'

        def montar(c):
            ff = _ffmpeg()
            fr = sorted(quadros.glob('f_*.png'))
            if not ff or not fr:
                _proc['log'].append('Sem quadros gravados ou sem ffmpeg.')
                return []
            r = subprocess.run([ff, '-y', '-v', 'error', '-framerate', str(fps), '-i', str(quadros / 'f_%05d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', str(d / 'gravacao.mp4')], capture_output=True, creationflags=SEM_JANELA)
            _proc['log'].append('vídeo montado' if r.returncode == 0 else 'ffmpeg falhou: ' + r.stderr.decode('utf-8', 'ignore')[-200:])
            return [d / 'gravacao.mp4'] if r.returncode == 0 else []
        _roda_fundo([python_exe(), str(AQUI / 'gravar.py'), str(prog), str(quadros), str(n), str(fps)], d, env, montar)
    else:
        _proc['ativo'] = False
        raise ValueError('modo desconhecido')


def parar():
    p = _proc.get('p')
    if p and p.poll() is None:
        p.terminate()
    _proc['ativo'] = False


def log():
    return {'ativo': _proc['ativo'], 'log': list(_proc['log'])[-60:], 'saida': ['/api/wg/arquivo?arq=' + __import__('urllib.parse', fromlist=['quote']).quote(x) for x in _proc.get('saida', [])]}


def trata(h, met, rota, qs, corpo):
    """devolve (código, objeto) ou ('arquivo', Path); None se a rota não for deste módulo"""
    r = rota[len('/api/wg'):]
    if r == '/modelos':
        return 200, modelos()
    if r == '/estado':
        return 200, estado(bool(qs.get('forca')))
    if r == '/log':
        return 200, log()
    if r.startswith('/pg/') and met == 'GET':          # pygame embutido nas Simulações (pg_embed.py)
        from . import pg_embed
        if r == '/pg/proximo':
            return 200, pg_embed.proximo(qs.get('id', ''), int(qs.get('desde', 0) or 0))
        if r == '/pg/quadro':
            f = pg_embed.arquivo_quadro(qs.get('id', ''), qs.get('n', 0))
            return ('arquivo', f) if f else (404, {'erro': 'sem quadro'})
        if r == '/pg/log':
            return 200, pg_embed.log()
        if r == '/pg/modelos':
            return 200, json.loads((AQUI / 'modelos_pygame.json').read_text(encoding='utf-8'))
    if r == '/arquivo':
        a = Path(qs.get('arq', '')).resolve()
        if DADOS.resolve() not in a.parents or not a.is_file():
            return 403, {'erro': 'negado'}
        return 'arquivo', a
    if met != 'POST':
        return None
    d = json.loads(corpo.decode('utf-8') or '{}')
    if r.startswith('/pg/'):
        from . import pg_embed
        if r == '/pg/iniciar':
            return 200, {'ok': True, 'id': pg_embed.iniciar(d.get('codigo', ''))}
        if r == '/pg/estado':
            d_ = pg_embed.estado_dump(d.get('id', ''))
            return 200, ({'ok': True, 'estado': d_} if d_ else {'ok': False, 'erro': 'O programa não respondeu (precisa estar rodando e ser uma cena de simulação).'})
        if r == '/pg/parar':
            pg_embed.parar()
            return 200, {'ok': True}
        if r == '/pg/evento':
            return 200, {'ok': pg_embed.evento(d.get('id', ''), d.get('ev') or {})}
        if r == '/pg/analisa':
            return 200, dict(ok=True, **pg_embed.analisa(d.get('codigo', '')))
        if r == '/pg/valor':
            return 200, {'ok': True, 'codigo': pg_embed.grava_valor(d.get('codigo', ''), d.get('nome', ''), d.get('valor', 0))}
    if r == '/gera':
        return 200, {'ok': True, 'codigo': _gera.gera(d['tipo'], d['alvo'], d['dados'], d.get('nome', ''))}
    if r == '/instalar':
        instalar(d.get('pacote', ''))
        return 200, estado()
    if r == '/rodar':
        rodar(d.get('codigo', ''), d.get('modo', 'script'), float(d.get('segundos', 8)), int(d.get('fps', 30)))
        return 200, {'ok': True}
    if r == '/parar':
        parar()
        return 200, {'ok': True}
    return None
