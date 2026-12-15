"""WTeX — motor opcional de desenho TikZ: o "TikZ Editor" de Dominik Peters (MIT, github.com/DominikPeters/tikz-editor).
Segue o modelo dos motores de OCR: nada vem junto com o WTeX; quando a pessoa pede, os arquivos da versão web são baixados
de tikz.dev/editor/web para dados/tikz_editor/site e passam a ser servidos pelo próprio WTeX em /editor/web/ (funciona sem internet depois)."""
import json
import os
import posixpath
import re
import shutil
import subprocess
import threading
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
PASTA = Path(os.environ.get('WTEX_DADOS') or (RAIZ.parent / 'dados')) / 'tikz_editor'
SITE = PASTA / 'site'
BASE_URL = 'https://tikz.dev'
INICIO = '/editor/web/'
INFO = {'nome': 'TikZ Editor', 'autor': 'Dominik Peters', 'licenca': 'MIT', 'repo': 'https://github.com/DominikPeters/tikz-editor', 'site': 'https://tikz.dev/editor', 'mb': 50,
        'desc': 'Editor visual completo de TikZ: arraste elementos e o código muda sem recompilar; lê TikZ que já existe; importa SVG/IPE/PPTX; exporta SVG, PDF e PNG.'}
_estado = {'baixando': False, 'msg': '', 'pct': 0.0, 'erro': ''}
UA = 'WTeX-motor-tikz/1.0'
EXT = r'js|css|wasm|woff2?|ttf|otf|json|png|svg|mjs|txt|tex|bin|data'


def instalado():
    return (SITE / 'editor' / 'web' / 'index.html').is_file() and (PASTA / 'ok.json').is_file()


def estado():
    d = dict(INFO, instalado=instalado(), **_estado)
    if d['instalado']:
        try:
            d['versao'] = json.loads((PASTA / 'ok.json').read_text(encoding='utf-8')).get('data', '')
        except Exception:
            pass
    return d


def _baixa(caminho):
    """bytes do arquivo ou None; urllib e, se falhar (SSL etc.), curl"""
    url = BASE_URL + caminho
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        return urllib.request.urlopen(req, timeout=60).read()
    except urllib.error.HTTPError:
        return None
    except Exception:
        curl = shutil.which('curl')
        if not curl:
            return None
        r = subprocess.run([curl, '-sL', '--fail', '--max-time', '120', '-A', UA, url], capture_output=True, timeout=130, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        return r.stdout if r.returncode == 0 else None


def _referencias(caminho, dados):
    """caminhos de outros arquivos citados dentro de um .html/.js/.css do aplicativo"""
    t = dados.decode('utf-8', 'ignore')
    base = posixpath.dirname(caminho if not caminho.endswith('/') else caminho + 'x')
    achados = set()
    for m in re.finditer(r'(?:src|href)="(/editor/web/[^"]+)"', t):
        achados.add(m.group(1))
    for m in re.finditer(r'["\'(`]((?:\./|\.\./|/editor/web/)[\w\-./]+\.(?:%s))["\'`)]' % EXT, t):
        q = m.group(1)
        achados.add(q if q.startswith('/') else posixpath.normpath(posixpath.join(base, q)))
    for m in re.finditer(r'new URL\(["\']([^"\']+)["\'],\s*import\.meta\.url', t):
        achados.add(posixpath.normpath(posixpath.join(base, m.group(1))))
    for m in re.finditer(r'["\']((?:assets/)?[\w\-]+-[\w\-]{6,10}\.(?:js|css|wasm|woff2?|json|png|svg))["\']', t):
        q = m.group(1)
        achados.add('/editor/web/' + (q if q.startswith('assets/') else 'assets/' + q))
    return {a for a in achados if a.startswith('/editor/web/')}


def instalar():
    """baixa a versão web (em segundo plano pelo chamador): rastreia os arquivos a partir da página inicial"""
    if _estado['baixando']:
        return
    _estado.update(baixando=True, msg='começando…', pct=0.0, erro='')
    tmp = PASTA / 'site_tmp'
    try:
        shutil.rmtree(tmp, ignore_errors=True)
        tmp.mkdir(parents=True, exist_ok=True)
        vistos, fila, falhas = set(), [INICIO], []
        trava = threading.Lock()
        n_ok = [0]

        def trabalha(c):
            d = _baixa(c)
            if d is None:
                with trava:
                    falhas.append(c)
                return set()
            dst = tmp / (c.lstrip('/') + ('index.html' if c.endswith('/') else ''))
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(d)
            with trava:
                n_ok[0] += 1
            return _referencias(c, d) if c.endswith(('/', '.js', '.css', '.html')) else set()
        with ThreadPoolExecutor(max_workers=8) as ex:
            while fila:
                lote = [c for c in dict.fromkeys(fila) if c not in vistos]
                fila = []
                vistos.update(lote)
                _estado['msg'] = 'baixando arquivos… (%d)' % len(vistos)
                for achou in ex.map(trabalha, lote):
                    fila.extend(x for x in achou if x not in vistos)
                _estado['pct'] = min(0.95, n_ok[0] / 320)
        if not (tmp / 'editor' / 'web' / 'index.html').is_file():
            raise RuntimeError('Não consegui baixar a página inicial do TikZ Editor (sem internet, ou o endereço mudou).')
        essenciais = [f for f in falhas if re.search(r'index-.*\.js$|\.css$', f)]
        if essenciais:
            raise RuntimeError('Faltaram arquivos essenciais: ' + ', '.join(essenciais[:3]))
        shutil.rmtree(SITE, ignore_errors=True)
        tmp.replace(SITE)
        (PASTA / 'ok.json').write_text(json.dumps({'data': time.strftime('%Y-%m-%d'), 'arquivos': n_ok[0], 'faltaram': len(falhas)}), encoding='utf-8')
        _estado.update(msg='pronto (%d arquivos)' % n_ok[0], pct=1.0)
    except Exception as e:
        _estado['erro'] = str(e)
        shutil.rmtree(tmp, ignore_errors=True)
    finally:
        _estado['baixando'] = False


def remover():
    shutil.rmtree(PASTA, ignore_errors=True)
    _estado.update(msg='', pct=0.0, erro='')


def caminho_de(url_path):
    """arquivo local para /editor/web/...; páginas sem arquivo caem no index.html (aplicativo de página única)"""
    rel = url_path.lstrip('/')
    base = SITE.resolve()
    alvo = (SITE / rel).resolve()
    if base not in alvo.parents:
        return None
    if alvo.is_file():
        return alvo
    if not Path(rel).suffix:
        idx = SITE / 'editor' / 'web' / 'index.html'
        return idx if idx.is_file() else None
    return None
