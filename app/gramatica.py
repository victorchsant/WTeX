# -*- coding: utf-8 -*-
"""WTeX — verificador de gramática: o LanguageTool (LGPL, Java) rodando localmente.

O WTeX só conversa com um servidor LanguageTool na própria máquina (127.0.0.1); o texto do documento nunca vai para a internet. O servidor é ligado sob demanda e
desligado depois de alguns minutos sem uso. Precisa de Java 17 ou mais novo (o LanguageTool 6.6+ exige) e da pasta do LanguageTool; ambos podem ser baixados pelo
botão da aba Gramática (só quando o usuário pede) e ficam em <dados>/languagetool e <dados>/jre. Também vale um Java/LanguageTool já instalados (JAVA_HOME, PATH,
variável WTEX_LANGUAGETOOL com a pasta que contém languagetool-server.jar).
Os endereços de download ficam em CONFIG (podem ser trocados num arquivo app/gramatica.json: {"url_lt": "...", "url_jre": "..."})."""
import json
import os
import re
import shutil
import socket
import subprocess
import threading
import time
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
DADOS = Path(os.environ.get('WTEX_DADOS') or (RAIZ / 'dados'))
PORTA = int(os.environ.get('WTEX_LT_PORTA') or 8081)
PASTA_LT = DADOS / 'languagetool'
PASTA_JRE = DADOS / 'jre'
PASTA_HARPER = DADOS / 'harper'
CONFIG = {
    'url_lt': 'https://internal1.languagetool.org/snapshots/LanguageTool-latest-snapshot.zip',
    'url_jre': 'https://api.adoptium.net/v3/binary/latest/17/ga/windows/x64/jre/hotspot/normal/eclipse',
    'url_harper': 'https://github.com/Automattic/harper/releases/latest/download/harper-ls-x86_64-pc-windows-msvc.zip', 'mb_harper': 15,
    'mb_lt': 262, 'mb_jre': 55,
    'ocioso_min': 15,          # desliga o servidor depois de tanto tempo sem verificações
}
try:
    CONFIG.update(json.loads((Path(__file__).resolve().parent / 'gramatica.json').read_text(encoding='utf-8')))
except Exception:
    pass
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
_est = {'proc': None, 'erro': '', 'ultimo_uso': 0.0, 'vigia': False, 'inst': {}}
_trava = threading.Lock()


def _url(caminho=''):
    return 'http://127.0.0.1:%d%s' % (PORTA, caminho)          # 127.0.0.1: no Windows "localhost" tenta ::1 primeiro e cada conexão perde ~2 s


def _porta_aberta():
    s = socket.socket()
    s.settimeout(0.25)
    try:
        s.connect(('127.0.0.1', PORTA))
        return True
    except Exception:
        return False
    finally:
        s.close()


def ativo():
    if not _porta_aberta():
        return False
    try:
        urllib.request.urlopen(_url('/v2/languages'), timeout=4)
        return True
    except Exception:
        return False


def versao_java(exe):
    """número principal do Java (17, 21…) ou 0"""
    try:
        r = subprocess.run([str(exe), '-version'], capture_output=True, timeout=15, creationflags=SEM_JANELA)
        saida = (r.stderr or r.stdout).decode('utf-8', 'ignore')
        m = re.search(r'version "(\d+)(?:\.(\d+))?', saida)
        if not m:
            return 0
        return int(m.group(2) or 0) if m.group(1) == '1' else int(m.group(1))          # "1.8.0" = Java 8
    except Exception:
        return 0


_JAVA_CACHE = {'t': 0.0, 'v': None}


def acha_java():
    if _JAVA_CACHE['v'] is not None and time.time() - _JAVA_CACHE['t'] < 60 and (_JAVA_CACHE['v'][0] is None or Path(_JAVA_CACHE['v'][0]).is_file()):
        return _JAVA_CACHE['v']
    r = _acha_java()
    _JAVA_CACHE.update(t=time.time(), v=r)
    return r


def _acha_java():
    """(caminho, versão) do melhor Java: o baixado pelo WTeX, JAVA_HOME ou o do PATH; (None, versão do que achou) se nenhum serve"""
    cands = []
    if PASTA_JRE.is_dir():
        cands += list(PASTA_JRE.rglob('bin/java.exe')) + list(PASTA_JRE.rglob('bin/java'))
    if os.environ.get('JAVA_HOME'):
        cands.append(Path(os.environ['JAVA_HOME']) / 'bin' / ('java.exe' if os.name == 'nt' else 'java'))
    w = shutil.which('java')
    if w:
        cands.append(Path(w))
    for base in (os.environ.get('ProgramFiles', 'C:/Program Files'), os.environ.get('ProgramFiles(x86)', 'C:/Program Files (x86)'), os.environ.get('LOCALAPPDATA', '')):
        if not base:
            continue
        for padrao in ('Android/Android Studio*/jbr/bin/java.exe', 'Eclipse Adoptium/*/bin/java.exe', 'Microsoft/jdk-*/bin/java.exe', 'Java/jdk-*/bin/java.exe', 'Java/jre-*/bin/java.exe', 'JetBrains/*/jbr/bin/java.exe', 'Programs/Eclipse Adoptium/*/bin/java.exe'):          # JDKs/JREs que outros programas já trouxeram (o Android Studio, por exemplo, traz o 17)
            cands += sorted(Path(base).glob(padrao), reverse=True)
    melhor = (None, 0)
    for c in cands:
        if c.is_file():
            v = versao_java(c)
            if v >= 17:
                return str(c), v
            melhor = (None, max(melhor[1], v))
    return melhor


def acha_jar():
    bases = [os.environ.get('WTEX_LANGUAGETOOL'), str(PASTA_LT)]
    for b in bases:
        if b and Path(b).is_dir():
            for j in Path(b).rglob('languagetool-server.jar'):
                return j
    return None


MOTORES = {
    'wtex': {'nome': 'Regras do WTeX (embutido)', 'ordem': 3, 'incluido': True, 'mb': 0,
             'desc': 'Já vem com o programa, nada a baixar. Só avisos de estilo para textos de Matemática/Exatas (“obviamente”, “é fácil ver que”, “sse”…); não corrige gramática nem ortografia. Serve de reserva e para computadores bem simples.'},
    'harper': {'nome': 'Harper', 'ordem': 2, 'mb': CONFIG['mb_harper'],
               'desc': 'Leve e muito rápido (milissegundos), sem Java e sem pedir memória: ~15 MB. Revisa só INGLÊS (gramática, ortografia e estilo); em outros idiomas ele não faz nada. Bom para computadores simples ou para quem escreve em inglês.'},
    'languagetool': {'nome': 'LanguageTool', 'ordem': 0, 'mb': CONFIG['mb_lt'],
                     'desc': 'Gramática, ortografia e estilo completos em português, inglês, espanhol, francês, alemão e italiano, mais o glossário e os avisos de estilo do WTeX. Roda só neste computador; precisa de Java 17 e de ~1,2 GB de memória enquanto verifica.'},
}
CONFIG_ARQ = DADOS / 'gramatica_config.json'


def motor_escolhido():
    try:
        return json.loads(CONFIG_ARQ.read_text(encoding='utf-8')).get('motor', 'auto')
    except Exception:
        return 'auto'


def escolher(i):
    if i != 'auto' and i not in MOTORES:
        return False
    DADOS.mkdir(parents=True, exist_ok=True)
    CONFIG_ARQ.write_text(json.dumps({'motor': i}), encoding='utf-8')
    return True


def lt_instalado():
    return bool(acha_jar()) or ativo()


def em_uso():
    """o revisor que será usado agora: o escolhido; 'auto' = o LanguageTool se instalado, senão as regras do WTeX"""
    e = motor_escolhido()
    if e == 'languagetool' and not lt_instalado():
        return 'wtex'
    if e == 'harper' and not acha_harper():
        return 'wtex'
    if e in MOTORES:
        return e
    return 'languagetool' if lt_instalado() else ('harper' if acha_harper() else 'wtex')


def remover(i):
    if i == 'harper':
        if _harper['lsp'] is not None:
            _harper['lsp'].fecha()
            _harper['lsp'] = None
        shutil.rmtree(PASTA_HARPER, ignore_errors=True)
        _est['inst'].pop('harper', None)
        return True
    if i != 'languagetool':
        return False
    parar()
    shutil.rmtree(PASTA_LT, ignore_errors=True)
    _est['inst'].pop('lt', None)
    return True


def acha_harper():
    for b in (os.environ.get('WTEX_HARPER'), str(PASTA_HARPER)):
        if b and Path(b).exists():
            if Path(b).is_file():
                return Path(b)
            for j in Path(b).rglob('harper-ls*.exe'):
                return j
            for j in Path(b).rglob('harper-ls'):
                if j.is_file():
                    return j
    w = shutil.which('harper-ls')
    return Path(w) if w else None


class _Lsp:
    """cliente mínimo de Language Server (JSON-RPC por stdio) para o harper-ls"""
    def __init__(self, exe):
        self.p = subprocess.Popen([str(exe), '--stdio'], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=SEM_JANELA)
        self.id = 0
        self.fila = []
        self.trava = threading.Lock()
        self.cv = threading.Condition()
        self.vivo = True
        threading.Thread(target=self._le, daemon=True).start()
        self.chama('initialize', {'processId': os.getpid(), 'rootUri': None, 'capabilities': {'textDocument': {'publishDiagnostics': {}, 'codeAction': {'codeActionLiteralSupport': {'codeActionKind': {'valueSet': ['quickfix']}}}}}}, espera=30)
        self.avisa('initialized', {})

    def _envia(self, obj):
        corpo = json.dumps(obj, ensure_ascii=False).encode('utf-8')
        self.p.stdin.write(b'Content-Length: %d\r\n\r\n' % len(corpo) + corpo)
        self.p.stdin.flush()

    def _le(self):
        try:
            while True:
                tam = 0
                while True:
                    l = self.p.stdout.readline()
                    if not l:
                        raise EOFError
                    l = l.strip()
                    if not l:
                        break
                    if l.lower().startswith(b'content-length:'):
                        tam = int(l.split(b':')[1])
                msg = json.loads(self.p.stdout.read(tam).decode('utf-8'))
                if msg.get('method') and 'id' in msg:          # pedido do servidor ao cliente: o harper-ls pede as configurações e só publica os diagnósticos depois de receber a resposta
                    try:
                        if msg['method'] == 'workspace/configuration':
                            self._envia({'jsonrpc': '2.0', 'id': msg['id'], 'result': [{'harper-ls': {'dialect': 'American', 'isolateEnglish': False}} for _ in (msg.get('params') or {}).get('items', [{}])]})
                        else:
                            self._envia({'jsonrpc': '2.0', 'id': msg['id'], 'result': None})
                    except Exception:
                        pass
                    continue
                with self.cv:
                    self.fila.append(msg)
                    self.cv.notify_all()
        except Exception:
            self.vivo = False
            with self.cv:
                self.cv.notify_all()

    def _espera(self, pred, timeout):
        fim = time.time() + timeout
        with self.cv:
            while True:
                for m in self.fila:
                    if pred(m):
                        self.fila.remove(m)
                        return m
                resta = fim - time.time()
                if resta <= 0 or not self.vivo:
                    return None
                self.cv.wait(min(resta, 0.5))

    def avisa(self, metodo, params):
        self._envia({'jsonrpc': '2.0', 'method': metodo, 'params': params})

    def chama(self, metodo, params, espera=30):
        self.id += 1
        i = self.id
        self._envia({'jsonrpc': '2.0', 'id': i, 'method': metodo, 'params': params})
        r = self._espera(lambda m: m.get('id') == i and 'method' not in m, espera)
        return (r or {}).get('result')

    def diagnosticos(self, uri, texto, espera=20):
        with self.trava:
            self.fila[:] = [m for m in self.fila if m.get('method') != 'textDocument/publishDiagnostics']
            self.avisa('textDocument/didOpen', {'textDocument': {'uri': uri, 'languageId': 'plaintext', 'version': 1, 'text': texto}})
            m = self._espera(lambda x: x.get('method') == 'textDocument/publishDiagnostics' and (x.get('params') or {}).get('uri') == uri, espera)
            diags = (m or {}).get('params', {}).get('diagnostics', []) if m else []
            for d in diags:
                try:
                    acoes = self.chama('textDocument/codeAction', {'textDocument': {'uri': uri}, 'range': d['range'], 'context': {'diagnostics': [d]}}, espera=5) or []
                except Exception:
                    acoes = []
                d['_sug'] = []
                for a in acoes:
                    for ed in (((a.get('edit') or {}).get('changes') or {}).get(uri) or []):
                        if ed.get('range') == d['range']:
                            d['_sug'].append(ed.get('newText', ''))
            self.avisa('textDocument/didClose', {'textDocument': {'uri': uri}})
            return diags

    def fecha(self):
        self.vivo = False
        try:
            self.p.terminate()
        except Exception:
            pass


_harper = {'lsp': None}


def _plano(anotacao):
    """texto que o revisor vê (texto + interpretAs) e, para cada caractere, a posição no original (ou -1 se veio de markup)"""
    s, mapa, pos = [], [], 0
    for p in anotacao:
        orig = p.get('text', p.get('markup', ''))
        if 'text' in p:
            s.append(orig)
            mapa.extend(range(pos, pos + len(orig)))
        elif p.get('interpretAs'):
            s.append(p['interpretAs'])
            mapa.extend([-1] * len(p['interpretAs']))
        pos += len(orig)
    return ''.join(s), mapa, ''.join(p.get('text', p.get('markup', '')) for p in anotacao)


def verifica_harper(anotacao, idioma):
    if (idioma or 'en').split('-')[0].lower() not in ('en', 'auto'):
        return {'matches': [], 'idioma': idioma, 'aviso': 'O Harper só revisa inglês.'}
    exe = acha_harper()
    if not exe:
        raise RuntimeError('O Harper não está instalado (aba Gramática > Escolher revisores).')
    if _harper['lsp'] is None or not _harper['lsp'].vivo or _harper['lsp'].p.poll() is not None:
        _harper['lsp'] = _Lsp(exe)
    _est['ultimo_uso'] = time.time()
    plano, mapa, original = _plano(anotacao)
    _harper['n'] = _harper.get('n', 0) + 1          # um endereço novo a cada pedido: o harper-ls manda um aviso vazio ao fechar o anterior, que não pode ser confundido com o resultado
    diags = _harper['lsp'].diagnosticos('file:///wtex/doc%d.txt' % _harper['n'], plano)
    linhas = plano.split('\n')
    acum = [0]
    for l in linhas:
        acum.append(acum[-1] + len(l) + 1)

    def pos(pt):
        # a posição do LSP é em unidades UTF-16; para texto sem caracteres fora do plano básico é igual ao índice
        return acum[min(pt['line'], len(linhas) - 1)] + pt['character']

    out = []
    for d in diags:
        a, b = pos(d['range']['start']), pos(d['range']['end'])
        ori = [mapa[k] for k in range(a, min(b, len(mapa))) if mapa[k] >= 0]
        if not ori:
            continue
        ini, fim = min(ori), max(ori) + 1
        c0 = max(0, ini - 20)
        out.append({'offset': ini, 'length': fim - ini, 'message': d.get('message', ''), 'curta': '', 'sug': list(dict.fromkeys(d.get('_sug', [])))[:6], 'regra': str(d.get('code', 'HARPER')), 'descricao': '',
                    'categoria': 'Harper', 'ctx': original[c0:fim + 20], 'ctx_ini': ini - c0, 'ctx_len': fim - ini})
    return {'matches': out, 'idioma': 'en-US'}


def estado():
    java, vj = acha_java()
    jar = acha_jar()
    rod = ativo()          # um servidor já no ar (do usuário, ou o de testes) serve: então "instalado" e "Java" não precisam ser conferidos
    return {'instalado': bool(jar) or rod, 'java': bool(java) or rod, 'java_versao': vj or (0 if not rod else 17), 'java_caminho': java or '', 'rodando': rod, 'porta': PORTA, 'erro': _est['erro'], 'instalando': dict(_est['inst']),
            'url_lt': CONFIG['url_lt'], 'url_jre': CONFIG['url_jre'], 'mb_lt': CONFIG['mb_lt'], 'mb_jre': CONFIG['mb_jre'], 'pasta': str(PASTA_LT),
            'harper': bool(acha_harper()), 'mb_harper': CONFIG['mb_harper'], 'url_harper': CONFIG['url_harper'],
            'motor': motor_escolhido(), 'motor_em_uso': em_uso(), 'motores': {k: dict(v, id=k) for k, v in MOTORES.items()}}


def _vigia():
    while True:
        time.sleep(30)
        p = _est['proc']
        if p is None or p.poll() is not None:
            _est['vigia'] = False
            return
        if time.time() - _est['ultimo_uso'] > CONFIG['ocioso_min'] * 60:
            parar()
            return


def inicia(espera=90):
    """liga o servidor (se ainda não estiver no ar); True quando responde"""
    with _trava:
        if ativo():
            _est['ultimo_uso'] = time.time()
            return True
        java, vj = acha_java()
        jar = acha_jar()
        if not jar:
            _est['erro'] = 'O LanguageTool não está instalado (aba Gramática > Instalar).'
            return False
        if not java:
            _est['erro'] = 'Falta o Java 17 ou mais novo (achei %s). Use o botão Instalar na aba Gramática.' % (('Java ' + str(vj)) if vj else 'nenhum Java')
            return False
        cmd = [java, '-Xmx1200m', '-cp', str(jar), 'org.languagetool.server.HTTPServer', '--port', str(PORTA)]          # sem --public: só aceita conexões desta máquina
        try:
            _est['proc'] = subprocess.Popen(cmd, cwd=str(jar.parent), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=SEM_JANELA)
        except Exception as e:
            _est['erro'] = 'Não consegui iniciar o LanguageTool: %s' % e
            return False
        t0 = time.time()
        while time.time() - t0 < espera:
            if ativo():
                _est['erro'] = ''
                _est['ultimo_uso'] = time.time()
                if not _est['vigia']:
                    _est['vigia'] = True
                    threading.Thread(target=_vigia, daemon=True).start()
                threading.Thread(target=_aquece, daemon=True).start()
                return True
            if _est['proc'].poll() is not None:
                _est['erro'] = 'O LanguageTool fechou ao iniciar (código %s).' % _est['proc'].returncode
                return False
            time.sleep(0.3)
        _est['erro'] = 'O LanguageTool demorou demais para responder.'
        return False


def _aquece():
    """a primeira verificação de cada idioma carrega as regras (9–22 s); uma frase de teste em segundo plano deixa as seguintes em 0,2–1,5 s"""
    for lang, frase in (('pt-BR', 'Este e um teste.'), ('en-US', 'This is a test.')):
        try:
            campos = urllib.parse.urlencode({'language': lang, 'data': json.dumps({'annotation': [{'text': frase}]})}).encode('utf-8')
            urllib.request.urlopen(urllib.request.Request(_url('/v2/check'), data=campos), timeout=120).read()
        except Exception:
            return


def parar():
    p = _est['proc']
    _est['proc'] = None
    if p is not None and p.poll() is None:
        try:
            p.terminate()
        except Exception:
            pass


def verifica(anotacao, idioma, desabilitadas=None, timeout=120):
    """anotacao: lista [{'text': …} | {'markup': …, 'interpretAs': …}]; devolve os apontamentos simplificados (offsets sobre texto+markup, como no original)"""
    if not ativo() and not inicia():
        raise RuntimeError(_est['erro'] or 'LanguageTool indisponível')
    _est['ultimo_uso'] = time.time()
    campos = {'language': idioma or 'auto', 'data': json.dumps({'annotation': anotacao}, ensure_ascii=False), 'enabledOnly': 'false'}
    if desabilitadas:
        campos['disabledRules'] = ','.join(desabilitadas)
    req = urllib.request.Request(_url('/v2/check'), data=urllib.parse.urlencode(campos).encode('utf-8'), headers={'Content-Type': 'application/x-www-form-urlencoded'})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        js = json.loads(r.read().decode('utf-8'))
    out = []
    for m in js.get('matches', []):
        rule = m.get('rule') or {}
        ctx = m.get('context') or {}
        out.append({'offset': m.get('offset', 0), 'length': m.get('length', 0), 'message': m.get('message', ''), 'curta': m.get('shortMessage', ''),
                    'sug': [x.get('value', '') for x in (m.get('replacements') or [])[:6]], 'regra': rule.get('id', ''), 'descricao': rule.get('description', ''),
                    'categoria': (rule.get('category') or {}).get('name', ''), 'ctx': ctx.get('text', ''), 'ctx_ini': ctx.get('offset', 0), 'ctx_len': ctx.get('length', 0)})
    return {'matches': out, 'idioma': (js.get('language') or {}).get('code', idioma)}


# ------------------------------------------------------------------ instalação (só quando o usuário pede)
def _baixa(url, destino, chave):
    _est['inst'][chave] = {'msg': 'baixando…', 'pct': 0.0}
    req = urllib.request.Request(url, headers={'User-Agent': 'WTeX'})
    with urllib.request.urlopen(req, timeout=60) as r, open(destino, 'wb') as f:
        total = int(r.headers.get('Content-Length') or 0)
        feito = 0
        while True:
            b = r.read(1 << 20)
            if not b:
                break
            f.write(b)
            feito += len(b)
            _est['inst'][chave] = {'msg': 'baixando… %d MB' % (feito >> 20), 'pct': (feito / total) if total else 0.0}


def _instala(que):
    chave = que
    try:
        DADOS.mkdir(parents=True, exist_ok=True)
        zpath = DADOS / ('_baixando_%s.zip' % que)
        _baixa(CONFIG[{'lt': 'url_lt', 'jre': 'url_jre', 'harper': 'url_harper'}[que]], zpath, chave)
        _est['inst'][chave] = {'msg': 'descompactando…', 'pct': 1.0}
        destino = {'lt': PASTA_LT, 'jre': PASTA_JRE, 'harper': PASTA_HARPER}[que]
        if destino.exists():
            shutil.rmtree(destino, ignore_errors=True)
        destino.mkdir(parents=True)
        with zipfile.ZipFile(zpath) as z:
            z.extractall(destino)
        zpath.unlink(missing_ok=True)
        _est['inst'][chave] = {'msg': 'pronto', 'pct': 1.0, 'ok': True}
    except Exception as e:
        _est['inst'][chave] = {'msg': 'falhou: %s' % e, 'pct': 0.0, 'erro': True}


def instalar(que):
    if que not in ('lt', 'jre', 'harper'):
        return False
    atual = _est['inst'].get(que) or {}
    if atual and not atual.get('ok') and not atual.get('erro'):
        return True          # já está baixando
    threading.Thread(target=_instala, args=(que,), daemon=True).start()
    return True


# ------------------------------------------------------------------ ajustes para Matemática/Exatas (nossos arquivos, em app/gramatica_exatas; o do usuário em dados/)
EXATAS = Path(__file__).resolve().parent / 'gramatica_exatas'
DICIONARIO_USUARIO = DADOS / 'gramatica_dicionario.txt'
REGRAS_USUARIO = DADOS / 'gramatica_regras_usuario.json'


def _palavras(arq):
    try:
        linhas = Path(arq).read_text(encoding='utf-8').splitlines()
    except Exception:
        return []
    return [w for l in linhas if not l.strip().startswith('#') for w in re.split(r'\s+', l.strip()) if w]


def exatas(idioma):
    """glossário (nomes e termos que não devem ser tratados como erro de ortografia) e regras de estilo próprias, para o idioma (pt, en…)"""
    lg = (idioma or 'pt').split('-')[0].lower()
    gl = _palavras(EXATAS / 'glossario.txt') + _palavras(EXATAS / ('glossario_%s.txt' % lg)) + _palavras(DICIONARIO_USUARIO)
    web = Path(__file__).resolve().parent / 'web'          # as mesmas listas do corretor ortográfico: nomes valem em todos os idiomas, os termos em inglês só no inglês
    gl += _palavras(web / 'matematicos.txt') + (_palavras(web / 'matematica_en.txt') if lg == 'en' else [])
    cfg = {}
    try:
        cfg = json.loads((EXATAS / 'regras.json').read_text(encoding='utf-8'))
    except Exception:
        pass
    regras = list(cfg.get('regras', []))
    try:
        regras += json.loads(REGRAS_USUARIO.read_text(encoding='utf-8')).get('regras', [])
    except Exception:
        pass
    return {'glossario': sorted(set(gl)), 'regras': [r for r in regras if lg in (r.get('idiomas') or [lg])], 'desabilitadas': cfg.get('desabilitadas', [])}


def adiciona_palavra(palavra):
    palavra = (palavra or '').strip()
    if not palavra or re.search(r'\s', palavra) or len(palavra) > 80:
        return False
    DADOS.mkdir(parents=True, exist_ok=True)
    if palavra not in _palavras(DICIONARIO_USUARIO):
        with open(DICIONARIO_USUARIO, 'a', encoding='utf-8') as f:
            f.write(palavra + '\n')
    return True


def trata(met, caminho, corpo=None, qs=None):
    """rotas /api/gramatica/...: devolve (status, json)"""
    acao = caminho[len('/api/gramatica/'):]
    if acao == 'estado':
        return 200, estado()
    if acao.startswith('exatas'):
        return 200, exatas((qs or {}).get('idioma') or 'pt')
    if acao == 'dicionario' and met == 'POST':
        return 200, {'ok': adiciona_palavra((corpo or {}).get('palavra'))}
    if acao == 'escolher' and met == 'POST':
        return 200, dict(estado(), ok=escolher((corpo or {}).get('id', 'auto')))
    if acao == 'remover' and met == 'POST':
        return 200, dict(estado(), ok=remover((corpo or {}).get('id', '')))
    if acao == 'iniciar' and met == 'POST':
        return 200, dict(estado(), ok=inicia())
    if acao == 'parar' and met == 'POST':
        parar()
        return 200, estado()
    if acao == 'instalar' and met == 'POST':
        return 200, dict(estado(), ok=instalar((corpo or {}).get('que', '')))
    if acao == 'verificar' and met == 'POST':
        b = corpo or {}
        try:
            if em_uso() == 'harper':
                return 200, dict(verifica_harper(b.get('anotacao') or [], b.get('idioma') or 'en'), ok=True)
            return 200, dict(verifica(b.get('anotacao') or [], b.get('idioma') or 'auto', b.get('desabilitadas')), ok=True)
        except Exception as e:
            return 200, {'ok': False, 'erro': str(e)}
    return 404, {'erro': 'rota desconhecida'}
