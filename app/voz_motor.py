"""WTeX — gerenciador de vozes (TTS): escolher o motor, baixar e remover idiomas/vozes.
Motores: Kokoro (um modelo com vários idiomas), Piper (uma voz por idioma, centenas de vozes) e a voz do Windows (já instalada).
Nada vem junto com o WTeX: os arquivos são baixados das fontes oficiais quando a pessoa pede (GitHub thewh1teagle/kokoro-onnx, rhasspy/piper e rhasspy/piper-voices)."""
import json
import os
import shutil
import subprocess
import sys
import tarfile
import threading
import urllib.request
import zipfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
PASTA = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent / 'dados')) / 'vozes'
KOKORO_DIR = PASTA / 'kokoro'
PIPER_DIR = PASTA / 'piper'
VOZES_DIR = PIPER_DIR / 'voices'
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
UA = 'WTeX-vozes/1.0'
URL_KOKORO = 'https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/'
ARQ_KOKORO = {'kokoro-v1.0.onnx': 325532387, 'voices-v1.0.bin': 28214398}
URL_PIPER_API = 'https://api.github.com/repos/rhasspy/piper/releases/latest'
URL_PIPER_VOZES = 'https://huggingface.co/rhasspy/piper-voices/resolve/main/'
_jobs = {}
_trava = threading.Lock()

# idiomas do Kokoro: prefixo da voz -> (código do idioma no kokoro_onnx, nome)
KOKORO_IDIOMAS = [('pt-br', 'Português (Brasil)', ['pf_dora', 'pm_alex', 'pm_santa']),
                  ('en-us', 'Inglês (EUA)', ['af_heart', 'af_bella', 'af_nicole', 'af_sarah', 'af_sky', 'am_adam', 'am_michael', 'am_puck']),
                  ('en-gb', 'Inglês (Reino Unido)', ['bf_emma', 'bf_isabella', 'bm_george', 'bm_lewis']),
                  ('es', 'Espanhol', ['ef_dora', 'em_alex', 'em_santa']),
                  ('fr-fr', 'Francês', ['ff_siwis']),
                  ('it', 'Italiano', ['if_sara', 'im_nicola']),
                  ('hi', 'Hindi', ['hf_alpha', 'hf_beta', 'hm_omega', 'hm_psi']),
                  ('ja', 'Japonês', ['jf_alpha', 'jf_gongitsune', 'jm_kumo']),
                  ('cmn', 'Chinês (mandarim)', ['zf_xiaobei', 'zf_xiaoni', 'zm_yunjian', 'zm_yunxi'])]


def lang_da_voz_kokoro(voz):
    for cod, _, vs in KOKORO_IDIOMAS:
        if voz in vs:
            return cod
    return {'a': 'en-us', 'b': 'en-gb', 'e': 'es', 'f': 'fr-fr', 'h': 'hi', 'i': 'it', 'j': 'ja', 'p': 'pt-br', 'z': 'cmn'}.get((voz or 'p')[0], 'pt-br')


# ---------------------------------------------------------------------- download com progresso
def _job(id_):
    with _trava:
        return _jobs.setdefault(id_, {'ativo': False, 'msg': '', 'pct': 0.0, 'erro': ''})


def _baixa(url, destino, job, peso=1.0, base=0.0):
    destino = Path(destino); destino.parent.mkdir(parents=True, exist_ok=True)
    tmp = destino.with_suffix(destino.suffix + '.parte')
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=60) as r, open(tmp, 'wb') as o:
            total = int(r.headers.get('Content-Length') or 0); lido = 0
            while True:
                b = r.read(1 << 20)
                if not b:
                    break
                o.write(b); lido += len(b)
                if total:
                    job['pct'] = base + peso * lido / total
                    job['msg'] = 'baixando %s… %d de %d MB' % (destino.name, lido // 1048576, total // 1048576)
    except Exception as e1:
        curl = shutil.which('curl')
        if not curl:
            raise RuntimeError('Falha no download (%s) e o curl não está disponível.' % e1)
        job['msg'] = 'baixando %s…' % destino.name
        r = subprocess.run([curl, '-L', '--fail', '--silent', '--show-error', '--max-time', '1800', '-A', UA, '-o', str(tmp), url], capture_output=True, creationflags=SEM_JANELA)
        if r.returncode != 0:
            tmp.unlink(missing_ok=True)
            raise RuntimeError('Falha no download: ' + (r.stderr.decode('utf-8', 'ignore').strip() or str(e1)))
    tmp.replace(destino)


def _roda(id_, fn):
    j = _job(id_)
    if j['ativo']:
        return
    j.update(ativo=True, msg='começando…', pct=0.0, erro='')

    def alvo():
        try:
            fn(j)
            j.update(msg='pronto', pct=1.0)
        except Exception as e:  # noqa: BLE001
            j['erro'] = str(e)
        finally:
            j['ativo'] = False
    threading.Thread(target=alvo, daemon=True).start()


# ---------------------------------------------------------------------- Kokoro
def kokoro_modelo_ok():
    return all((KOKORO_DIR / n).is_file() and (KOKORO_DIR / n).stat().st_size > 1000 for n in ARQ_KOKORO)


def _instala_kokoro(j):
    tot = sum(ARQ_KOKORO.values()); feito = 0
    for n, tam in ARQ_KOKORO.items():
        _baixa(URL_KOKORO + n, KOKORO_DIR / n, j, tam / tot, feito / tot)
        feito += tam


def _instala_kokoro_pkg(j):
    j['msg'] = 'instalando o pacote kokoro-onnx no Python do WTeX (pode demorar alguns minutos)…'; j['pct'] = 0.3
    r = subprocess.run([sys.executable, '-m', 'pip', 'install', 'kokoro-onnx', 'soundfile'], capture_output=True, timeout=1800, creationflags=SEM_JANELA)
    if r.returncode != 0:
        raise RuntimeError('pip falhou: ' + r.stdout.decode('utf-8', 'ignore')[-400:] + r.stderr.decode('utf-8', 'ignore')[-300:])


# ---------------------------------------------------------------------- Piper
PKG_DIR = PIPER_DIR / 'pkg'


def piper_exe():
    """o Piper roda como pacote Python (piper-tts) instalado numa pasta própria do WTeX; devolve o Python que o executa ou None"""
    return sys.executable if (PKG_DIR / 'piper').is_dir() else None


def _env_piper():
    env = dict(os.environ); env['PYTHONPATH'] = str(PKG_DIR) + os.pathsep + env.get('PYTHONPATH', ''); env['PYTHONIOENCODING'] = 'utf-8'
    return env


def _instala_piper(j):
    """pip install --target dados/vozes/piper/pkg piper-tts (sem trazer cópias de numpy/onnxruntime se o Python do WTeX já tiver)"""
    PKG_DIR.mkdir(parents=True, exist_ok=True)
    j['msg'] = 'instalando o pacote piper-tts…'; j['pct'] = 0.2
    r = subprocess.run([sys.executable, '-m', 'pip', 'install', '--target', str(PKG_DIR), '--no-deps', 'piper-tts'], capture_output=True, timeout=900, creationflags=SEM_JANELA)
    if r.returncode != 0:
        raise RuntimeError('pip falhou: ' + (r.stdout + r.stderr).decode('utf-8', 'ignore')[-400:])
    for volta in range(6):          # instala só o que faltar (ex.: onnxruntime, numpy)
        j['pct'] = min(0.9, 0.4 + volta * 0.1)
        v = subprocess.run([sys.executable, '-c', 'import piper'], capture_output=True, timeout=120, env=_env_piper(), creationflags=SEM_JANELA)
        if v.returncode == 0:
            return
        import re as _re
        m = _re.search(r"No module named '([\w\-]+)", v.stderr.decode('utf-8', 'ignore'))
        if not m:
            raise RuntimeError('O pacote piper não carregou: ' + v.stderr.decode('utf-8', 'ignore')[-300:])
        j['msg'] = 'instalando a dependência %s…' % m.group(1)
        subprocess.run([sys.executable, '-m', 'pip', 'install', '--target', str(PKG_DIR), m.group(1)], capture_output=True, timeout=1200, creationflags=SEM_JANELA)
    raise RuntimeError('Não consegui completar as dependências do piper.')


def _lista_piper():
    cache = PIPER_DIR / 'voices.json'
    if not cache.is_file():
        PIPER_DIR.mkdir(parents=True, exist_ok=True)
        req = urllib.request.Request(URL_PIPER_VOZES + 'voices.json', headers={'User-Agent': UA})
        try:
            cache.write_bytes(urllib.request.urlopen(req, timeout=60).read())
        except Exception:
            curl = shutil.which('curl')
            if curl:
                subprocess.run([curl, '-sL', '--fail', '--max-time', '90', '-o', str(cache), URL_PIPER_VOZES + 'voices.json'], capture_output=True, creationflags=SEM_JANELA)
    try:
        return json.loads(cache.read_text(encoding='utf-8'))
    except Exception:
        return {}


def piper_voz_ok(chave):
    return (VOZES_DIR / (chave + '.onnx')).is_file() and (VOZES_DIR / (chave + '.onnx.json')).is_file()


def _instala_voz_piper(chave):
    def f(j):
        v = _lista_piper().get(chave)
        if not v:
            raise RuntimeError('Voz desconhecida: ' + chave)
        arqs = list(v['files'].items()); tot = sum(i['size_bytes'] for _, i in arqs) or 1; feito = 0
        for rel, info in arqs:
            _baixa(URL_PIPER_VOZES + rel, VOZES_DIR / Path(rel).name, j, info['size_bytes'] / tot, feito / tot)
            feito += info['size_bytes']
    return f


def piper_sintetiza(texto, chave, vel, saida):
    py = piper_exe()
    if not py:
        raise RuntimeError('O Piper não está instalado (use Gerenciar vozes).')
    if not piper_voz_ok(chave):
        raise RuntimeError('A voz %s não foi baixada (use Gerenciar vozes).' % chave)
    cmd = [py, '-m', 'piper', '-m', str(VOZES_DIR / (chave + '.onnx')), '-f', str(saida), '--length-scale', '%.3f' % (1.0 / max(0.3, float(vel or 1.0))), '--', texto]
    r = subprocess.run(cmd, capture_output=True, timeout=300, creationflags=SEM_JANELA, env=_env_piper())
    if r.returncode != 0 or not Path(saida).is_file():
        raise RuntimeError('Piper falhou: ' + r.stderr.decode('utf-8', 'ignore')[-300:])


# ---------------------------------------------------------------------- catálogo e ações
def catalogo(com_piper=True):
    from video import detecta_kokoro, vozes_windows
    k = detecta_kokoro(True)
    pip_ok = bool(k) or _pkg_kokoro_em_algum_python()
    from video import _acha_modelo
    res = {'kokoro': {'modelo': kokoro_modelo_ok() or bool(_acha_modelo()[0]), 'onde': (_acha_modelo()[0] or ''), 'pacote': pip_ok, 'mb': round(sum(ARQ_KOKORO.values()) / 1e6),
                      'idiomas': [{'codigo': c, 'nome': n, 'vozes': v} for c, n, v in KOKORO_IDIOMAS]},
           'piper': {'binario': bool(piper_exe()), 'mb': 20, 'idiomas': []},
           'windows': {'vozes': [{'id': a, 'nome': a + ' (' + b + ')'} for a, b in vozes_windows()]}}
    if com_piper:
        por = {}
        try:
            lics = json.loads((Path(__file__).resolve().parent / 'vozes_licencas.json').read_text(encoding='utf-8'))['vozes']
        except Exception:
            lics = {}
        for chave, v in _lista_piper().items():
            lg = v['language']; fam = lg['family']
            d = por.setdefault(fam, {'codigo': fam, 'nome': lg['name_english'] + ' / ' + lg['name_native'], 'vozes': []})
            d['vozes'].append({'licenca': (lics.get(chave) or {}).get('licenca', ''), 'classe': (lics.get(chave) or {}).get('classe', 'nao_lida'), 'id': chave, 'nome': '%s (%s, %s)' % (v['name'], lg['country_english'], v['quality']), 'mb': round(sum(i['size_bytes'] for i in v['files'].values()) / 1e6), 'instalada': piper_voz_ok(chave), 'regiao': lg['code']})
        res['piper']['idiomas'] = sorted(por.values(), key=lambda d: (d['codigo'] not in ('pt', 'en', 'es', 'fr'), d['nome']))
    res['jobs'] = {k: dict(v) for k, v in _jobs.items()}
    return res


def _pkg_kokoro_em_algum_python():
    from video import _pythons
    for py in _pythons():
        try:
            if subprocess.run([py, '-c', 'import kokoro_onnx, soundfile'], capture_output=True, timeout=40, creationflags=SEM_JANELA).returncode == 0:
                return True
        except Exception:
            pass
    return False


def instalar(item):
    """item: 'kokoro' (modelo), 'kokoro-pkg', 'piper' (programa) ou 'piper:<voz>'"""
    if item == 'kokoro':
        _roda(item, _instala_kokoro)
    elif item == 'kokoro-pkg':
        _roda(item, _instala_kokoro_pkg)
    elif item == 'piper':
        _roda(item, _instala_piper)
    elif item.startswith('piper:'):
        _roda(item, _instala_voz_piper(item[6:]))
    else:
        raise RuntimeError('item desconhecido')


def remover(item):
    if item == 'kokoro':
        shutil.rmtree(KOKORO_DIR, ignore_errors=True)
    elif item == 'piper':
        shutil.rmtree(PKG_DIR, ignore_errors=True); shutil.rmtree(PIPER_DIR / 'piper', ignore_errors=True)
    elif item.startswith('piper:'):
        for e in ('.onnx', '.onnx.json'):
            (VOZES_DIR / (item[6:] + e)).unlink(missing_ok=True)
    _jobs.pop(item, None)
