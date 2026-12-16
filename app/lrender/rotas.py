# -*- coding: utf-8 -*-
"""Rotas do LRender dentro do servidor do WTeX. Módulo separável: o servidor só chama trata(h, met, rota, qs).
  /lr/            editor (HTML)               /lr/app/<arquivo>      JS/CSS do editor (e KaTeX do WTeX)
  /lr/p/<proj>/…  arquivos de um projeto      /api/lr/…              API (projetos, narração, mídia, render)"""
import json
import mimetypes
import os
import re
import subprocess
import sys
import threading
import time
import urllib.parse
import uuid
from pathlib import Path

from . import ambiente, audio_mix, importa_beamer, manim_gen, midia, narracao, projeto

RAIZ_APP = Path(__file__).resolve().parent.parent
WEB_LR = RAIZ_APP / 'web' / 'lrender'
WEB_KATEX = RAIZ_APP / 'web' / 'vendor' / 'katex'
JOBS = {}
mimetypes.add_type('application/javascript', '.js')
mimetypes.add_type('audio/wav', '.wav')


def _json(h, obj, code=200):
    b = json.dumps(obj, ensure_ascii=False).encode('utf-8')
    h.send_response(code); h.send_header('Content-Type', 'application/json; charset=utf-8'); h.send_header('Content-Length', str(len(b))); h.send_header('Cache-Control', 'no-store'); h.end_headers(); h.wfile.write(b)


def _texto(h, s, code=200, tipo='text/plain; charset=utf-8'):
    b = s.encode('utf-8')
    h.send_response(code); h.send_header('Content-Type', tipo); h.send_header('Content-Length', str(len(b))); h.send_header('Cache-Control', 'no-store'); h.end_headers(); h.wfile.write(b)


def _arquivo(h, caminho):
    """envia um arquivo com suporte a Range (a prévia de vídeo/áudio precisa)"""
    caminho = Path(caminho)
    if not caminho.is_file():
        return _texto(h, 'não encontrado', 404)
    tam = caminho.stat().st_size
    tipo = mimetypes.guess_type(str(caminho))[0] or 'application/octet-stream'
    ini, fim, code = 0, tam - 1, 200
    rg = h.headers.get('Range')
    if rg and rg.startswith('bytes='):
        a, _, b = rg[6:].partition('-'); ini = int(a) if a else 0; fim = min(int(b) if b else tam - 1, tam - 1); code = 206
    h.send_response(code); h.send_header('Content-Type', tipo); h.send_header('Accept-Ranges', 'bytes'); h.send_header('Content-Length', str(fim - ini + 1)); h.send_header('Cache-Control', 'no-store')
    if code == 206:
        h.send_header('Content-Range', 'bytes %d-%d/%d' % (ini, fim, tam))
    h.end_headers()
    try:
        with open(caminho, 'rb') as f:
            f.seek(ini); resto = fim - ini + 1
            while resto > 0:
                blk = f.read(min(1 << 20, resto))
                if not blk:
                    break
                h.wfile.write(blk); resto -= len(blk)
    except (ConnectionError, OSError):
        pass


def _arvore(nome):
    base = projeto.pasta(nome); saida = []
    for p in sorted(base.rglob('*')):
        rel = p.relative_to(base).as_posix()
        if '_quadros_html' in rel or '/media/videos' in rel or rel.startswith('manim/media') or '__pycache__' in rel or rel.endswith(('_job.json', '.txt')) and rel.startswith('audio/'):
            continue
        saida.append({'rel': rel, 'dir': p.is_dir(), 'tam': 0 if p.is_dir() else p.stat().st_size})
    return saida


def _picos(nome, arq):
    alvo = projeto.dentro(nome, arq); cache = alvo.with_name('.' + alvo.name + '.picos.json')
    if cache.exists() and cache.stat().st_mtime >= alvo.stat().st_mtime:
        return json.loads(cache.read_text())
    r = {'pps': 50, 'picos': audio_mix.picos(alvo, 50), 'dur': audio_mix.duracao(alvo)}
    cache.write_text(json.dumps(r)); return r


def _encerra_arvore(proc):
    """encerra o render e tudo o que ele abriu (Manim, LaTeX, ffmpeg, Chromium): terminate() sozinho deixava os filhos rodando"""
    if os.name == 'nt':
        subprocess.run(['taskkill', '/PID', str(proc.pid), '/T', '/F'], capture_output=True, stdin=subprocess.DEVNULL, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    else:
        proc.terminate()


def _acompanha(nome, cmd):
    """roda um render (ou um quadro) em segundo plano; o andamento sai em /render/estado?id="""
    jid = uuid.uuid4().hex[:8]
    env = dict(os.environ, PYTHONUTF8='1', PYTHONIOENCODING='utf-8', WTEX_DADOS=str(projeto.DADOS.parent))
    proc = subprocess.Popen(cmd, cwd=str(RAIZ_APP), stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace', env=env, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    JOBS[jid] = {'estado': 'rodando', 'progresso': 0.0, 'arquivo': None, 'log': [' '.join(cmd[1:])], 'proc': proc}

    def ler():
        j = JOBS[jid]
        for linha in proc.stdout:
            linha = linha.rstrip()
            if linha.startswith('PROGRESSO '):
                j['progresso'] = float(linha.split()[1])
            elif linha.startswith('ARQUIVO '):
                j['arquivo'] = Path(linha[8:]).resolve().relative_to(projeto.pasta(nome).resolve()).as_posix()
            else:
                j['log'].append(linha)
        proc.wait()
        j['estado'] = 'pronto' if proc.returncode == 0 and j['arquivo'] else ('cancelado' if proc.returncode in (1, -15) and not j['arquivo'] and j.get('cancelado') else 'erro')
    threading.Thread(target=ler, daemon=True).start()
    return jid


def _converte_gravacao(d):
    nome, arq, tipo = d['nome'], str(d['arq']).replace('\\', '/'), d.get('tipo', 'video')
    m = re.fullmatch(r'gravacoes/([A-Za-z0-9_\-]+)\.webm', arq)
    if not m or tipo not in ('video', 'audio'):
        raise ValueError('gravação inválida')
    amb = ambiente.detecta()
    saida = 'gravacoes/%s.%s' % (m.group(1), 'mp4' if tipo == 'video' else 'm4a')
    return _acompanha(nome, [amb['python'] or sys.executable, '-m', 'lrender.gravacao', '--nome', nome, '--arq', arq, '--tipo', tipo, '--dur', '%.3f' % float(d.get('dur') or 0), '--saida', saida])


def _quadro(h, d):
    """só um instante, em HTML ou com Manim (render/quadros/quadro_<modo>.png)"""
    nome, modo = d['nome'], d['modo']
    if modo not in ('html', 'manim'):
        raise ValueError('modo desconhecido')
    amb = ambiente.detecta()
    if not (amb['python'] and amb['playwright'] and amb['chromium']) or (modo == 'manim' and not amb['manim']):
        amb = ambiente.detecta(True)          # confere de novo antes de dizer que falta
    if not (amb['python'] and amb['playwright'] and amb['chromium']):
        raise RuntimeError('Ver o quadro precisa do navegador do Playwright, e %s. Python usado: %s. Se faltar mesmo, use “Instalar render HTML” no rodapé do Editor de Vídeo.'
                           % (amb.get('motivo') or 'ele não foi encontrado', amb['python'] or '(nenhum)'))
    if modo == 'manim' and not amb['manim']:
        raise RuntimeError('O quadro com Manim precisa do pacote manim neste Python: ' + amb['python'])
    projeto.carregar(nome)
    return _acompanha(nome, [amb['python'], '-m', 'lrender.render_quadro', '--nome', nome, '--modo', modo, '--t', '%.4f' % float(d['t']),
                             '--saida', 'render/quadros/quadro_%s.png' % modo, '--url', 'http://127.0.0.1:%d' % h.server.server_address[1]])


def _render(h, d):
    nome, modo = d['nome'], d['modo']; proj = projeto.carregar(nome); amb = ambiente.detecta()
    if not amb['python']:
        raise RuntimeError('Nenhum Python encontrado para o render.')
    if modo == 'html' and not (amb['playwright'] and amb['chromium']):
        raise RuntimeError('O render em HTML precisa do Playwright com o Chromium (Animação > Editor de Vídeo > Instalar o render HTML).')
    if modo != 'html' and not amb['manim']:
        raise RuntimeError('O render com Manim precisa do pacote manim neste Python: ' + amb['python'])
    stamp = time.strftime('%Y%m%d_%H%M%S'); saida = 'render/%s_%s_%s.mp4' % (nome, modo, stamp)
    porta = h.server.server_address[1]
    mod = 'lrender.render_html' if modo == 'html' else 'lrender.render_manim'
    cmd = [amb['python'], '-m', mod, '--nome', nome, '--saida', saida, '--fator', str(d.get('fator', 1.0)), '--fps', str(d.get('fps', proj['fps'])), '--url', 'http://127.0.0.1:%d' % porta]
    if modo == 'html':
        cmd += ['--workers', str(d.get('workers', 3))]
    alvo = float(d.get('alvo') or 0)
    if alvo:
        cmd += ['--alvo', '%.1f' % max(-30.0, min(-9.0, alvo))]
    return _acompanha(nome, cmd)


def trata(h, met, rota, qs):
    """devolve True se a rota é do LRender (e já respondeu)"""
    try:
        if rota in ('/lr', '/lr/'):
            _arquivo(h, WEB_LR / 'index.html'); return True
        if rota == '/lr/fonte/bahnschrift.ttf':          # a fonte variável do próprio Windows (não vai no pacote)
            _arquivo(h, Path(os.environ.get('WINDIR', r'C:\Windows')) / 'Fonts' / 'bahnschrift.ttf'); return True
        if rota == '/lr/app/linguagens.js':          # o realce de sintaxe é o mesmo do WTeX (app/web/linguagens.js)
            _arquivo(h, WEB_LR.parent / 'linguagens.js'); return True
        if rota.startswith('/lr/app/vendor/katex/'):
            alvo = (WEB_KATEX / rota[len('/lr/app/vendor/katex/'):]).resolve()
            if WEB_KATEX.resolve() not in alvo.parents:
                _texto(h, 'proibido', 403); return True
            _arquivo(h, alvo); return True
        if rota.startswith('/lr/app/'):
            alvo = (WEB_LR / rota[len('/lr/app/'):]).resolve()
            if WEB_LR.resolve() not in alvo.parents:
                _texto(h, 'proibido', 403); return True
            _arquivo(h, alvo); return True
        if rota.startswith('/lr/p/'):
            nome, _, rel = rota[len('/lr/p/'):].partition('/')
            _arquivo(h, projeto.dentro(nome, rel)); return True
        if not rota.startswith('/api/lr/'):
            return False
        r = rota[len('/api/lr'):]
        n = int(h.headers.get('Content-Length') or 0)
        corpo = h.rfile.read(n) if n and met == 'POST' else b''
        if met == 'GET':
            if r == '/estado':
                import video
                return _json(h, {'ambiente': ambiente.detecta(), 'instalando': dict(ambiente.JOB), 'vozes': len(narracao.vozes()), 'ffmpeg': video.ffmpeg() is not None}) or True
            if r == '/projetos':
                return _json(h, projeto.listar()) or True
            if r == '/projeto':
                return _json(h, projeto.carregar(qs['nome'])) or True
            if r == '/arvore':
                return _json(h, _arvore(qs['nome'])) or True
            if r == '/vozes':
                return _json(h, {'vozes': narracao.vozes(), 'padrao': narracao.padrao(), 'vel': projeto.config()['velocidade_padrao']}) or True
            if r == '/gif':
                return _json(h, midia.gif_para_mp4(qs['nome'], qs['arq'])) or True
            if r == '/peaks':
                return _json(h, _picos(qs['nome'], qs['arq'])) or True
            if r == '/manim_codigo':
                return _texto(h, manim_gen.gerar_script(projeto.carregar(qs['nome']))) or True
            if r == '/render/estado':
                j = JOBS.get(qs['id'])
                if not j:
                    return _json(h, {'erro': 'job desconhecido'}, 404) or True
                return _json(h, {k: j[k] for k in ('estado', 'progresso', 'arquivo')} | {'log': j['log'][-60:]}) or True
            _texto(h, 'não encontrado', 404); return True
        if met == 'POST':
            if r == '/upload_parte':          # gravação em andamento: cada pedaço é acrescentado ao arquivo (parte 0 = começar do zero)
                rel = qs['dest'].replace('\\', '/')
                if not re.fullmatch(r'gravacoes/[A-Za-z0-9_\-]+\.webm', rel):
                    return _json(h, {'erro': 'destino de gravação inválido'}, 400) or True
                dest = projeto.dentro(qs['nome'], rel); dest.parent.mkdir(parents=True, exist_ok=True)
                with open(dest, 'wb' if int(qs.get('n', 0)) == 0 else 'ab') as f:
                    f.write(corpo)
                return _json(h, {'ok': True, 'bytes': dest.stat().st_size}) or True
            if r == '/upload':
                dest = projeto.dentro(qs['nome'], qs['dest']); dest.parent.mkdir(parents=True, exist_ok=True); dest.write_bytes(corpo)
                return _json(h, {'arq': qs['dest'].replace('\\', '/'), 'dur': audio_mix.duracao(dest)}) or True
            d = json.loads(corpo.decode('utf-8') or '{}')
            if r == '/projeto/salvar':
                projeto.salvar(d['nome'], d['dados']); return _json(h, {'ok': True}) or True
            if r == '/projeto/novo':
                projeto.carregar(d['nome']); return _json(h, {'ok': True}) or True
            if r == '/narracao':
                rel, dur = narracao.gerar(d['nome'], d['texto'], d.get('voz'), d.get('vel')); return _json(h, {'arq': rel, 'dur': dur}) or True
            if r == '/cena':          # cena Manim pronta: gera o vídeo em midia/ do projeto
                amb = ambiente.detecta()
                if not amb['manim']:
                    raise RuntimeError('As cenas prontas precisam do pacote manim neste Python: ' + str(amb['python']))
                projeto.carregar(d['nome'])
                fator = max(0.25, min(2.0, float(d.get('fator') or 0.667)))
                return _json(h, {'id': _acompanha(d['nome'], [amb['python'], '-m', 'lrender.cena_pronta', '--nome', d['nome'], '--cena', str(d['cena']),
                                                              '--params', json.dumps(d.get('params') or {}), '--fator', str(fator)])}) or True
            if r == '/abrir':
                import outros_sistemas
                outros_sistemas.abre_no_sistema(projeto.dentro(d['nome'], d.get('rel', '.'))); return _json(h, {'ok': True}) or True
            if r == '/render':
                return _json(h, {'id': _render(h, d)}) or True
            if r == '/converter_gravacao':
                return _json(h, {'id': _converte_gravacao(d)}) or True
            if r == '/quadro':
                return _json(h, {'id': _quadro(h, d)}) or True
            if r == '/audio':          # volume atual da mistura e como fica com o alvo escolhido (só o áudio, não gera arquivo)
                a = float(d.get('alvo') or 0)
                return _json(h, audio_mix.regulagem(d['dados'], d['nome'], max(-30.0, min(-9.0, a)) if a else None)) or True
            if r == '/analise':          # antes do render: qual motor serve melhor para esta edição
                from . import analise
                return _json(h, analise.analisa(d['dados'], ambiente.detecta())) or True
            if r == '/render/cancelar':
                j = JOBS.get(d['id'])
                if j and j.get('proc') and j['proc'].poll() is None:
                    j['cancelado'] = True
                    _encerra_arvore(j['proc'])
                return _json(h, {'ok': True}) or True
            if r == '/importar_beamer':
                return _json(h, {'ok': True, 'projeto': importa_beamer.importa(d.get('caminho') or '', d.get('nome'))}) or True
            if r == '/restaurar_exemplo':          # volta o projeto "Exemplo" ao modelo original (o atual vira "Exemplo (anterior …)")
                import shutil, time as _t
                from . import projeto as _pj
                dest = _pj.PROJETOS / 'Exemplo'
                _pj.PROJETOS.mkdir(parents=True, exist_ok=True)
                if dest.exists():
                    shutil.move(str(dest), str(_pj.PROJETOS / ('Exemplo (anterior %s)' % _t.strftime('%Y%m%d-%H%M%S'))))
                shutil.copytree(str(_pj.RAIZ / 'lrender' / 'exemplo_modelo'), str(dest))
                for s in _pj.SUBPASTAS:
                    (dest / s).mkdir(exist_ok=True)
                return _json(h, {'ok': True}) or True
            if r == '/importar_video':
                from . import importa_beamer as _ib
                return _json(h, {'ok': True, 'projeto': _ib.importa_video(d['arquivo'], d.get('nome'))}) or True
            if r == '/instalar_render':
                ambiente.instala_playwright(); return _json(h, {'ok': True}) or True
        _texto(h, 'não encontrado', 404); return True
    except Exception as e:  # noqa: BLE001
        _json(h, {'erro': '%s: %s' % (type(e).__name__, e)}, 500); return True
