"""testa a guarda do servidor local (app/guarda_local.py) com servidores de verdade em portas e pastas de teste.
Inclui a prova de que o ataque funcionava com a guarda desligada.   python testar_guarda.py"""
import http.client
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
RAIZ = Path(__file__).resolve().parents[2]
APP = RAIZ / 'app'
TA = Path(os.environ.get('WTEX_TEXANALYST') or (RAIZ.parent / 'Leitor de Enunciados')) / 'app'
TMP = Path(tempfile.mkdtemp(prefix='wtex_guarda_'))
falhas, feitos = [], [0]


def ok(cond, nome, extra=''):
    feitos[0] += 1
    if not cond:
        falhas.append(nome)
        print('  FALHOU:', nome, extra)


def pede(porta, metodo, caminho, corpo=None, cab=None, host=None):
    c = http.client.HTTPConnection('127.0.0.1', porta, timeout=15)
    c.putrequest(metodo, caminho, skip_host=True, skip_accept_encoding=True)
    c.putheader('Host', host or '127.0.0.1:%d' % porta)
    for k, v in (cab or {}).items():
        c.putheader(k, v)
    dados = None if corpo is None else (corpo if isinstance(corpo, bytes) else json.dumps(corpo).encode('utf-8'))
    if dados is not None:
        c.putheader('Content-Length', str(len(dados)))
    c.endheaders()
    if dados:
        c.send(dados)
    r = c.getresponse()
    t = r.read()
    c.close()
    return r.status, t.decode('utf-8', 'replace')


def sobe(porta, pasta_app, env, sem_guarda=False):
    e = dict(os.environ, PYTHONUTF8='1', **env)
    if sem_guarda:
        cmd = [sys.executable, '-c', 'import sys,runpy; sys.path.insert(0, r"%s"); sys.argv=["servidor.py","--sem-navegador"]; import guarda_local; guarda_local.recusa=lambda *a: False; runpy.run_path(r"%s", run_name="__main__")' % (pasta_app, pasta_app / 'servidor.py')]
    else:
        cmd = [sys.executable, str(pasta_app / 'servidor.py'), '--sem-navegador']
    log = open(TMP / ('srv%d.log' % porta), 'w', encoding='utf-8')
    p = subprocess.Popen(cmd, cwd=str(pasta_app), env=e, stdout=log, stderr=subprocess.STDOUT)
    for _ in range(100):
        try:
            pede(porta, 'GET', '/', None)
            return p
        except OSError:
            time.sleep(0.3)
    p.kill()
    raise RuntimeError('o servidor da porta %d não subiu' % porta)


SITE = {'Origin': 'https://site-qualquer.example', 'Sec-Fetch-Site': 'cross-site', 'Content-Type': 'text/plain'}          # o que um navegador manda num ataque "simples" (sem preflight)


def ataque(porta, destino):
    """um site tenta gravar um arquivo no computador pela rota de salvar do WTeX"""
    st, _ = pede(porta, 'POST', '/api/salvar', {'caminho': str(destino), 'texto': 'gravado por um site', 'forcar': True}, SITE)
    return st, destino.exists()


try:
    envs = lambda n: {'WTEX_DADOS': str(TMP / ('dados%d' % n)), 'WTEX_SEM_SPLASH': '1', 'WTEX_PORTA': str(n), 'TEXANALYST_PORTA': '8867', 'TEXANALYST_DADOS': str(TMP / 'ta_dados')}

    print('1) sem a guarda (como estava antes)')
    p = sobe(8861, APP, envs(8861), sem_guarda=True)
    st, gravou = ataque(8861, TMP / 'invasao_antes.txt')
    p.kill(); p.wait()
    print('   o ataque %s (resposta %s)' % ('FUNCIONOU: o arquivo foi gravado' if gravou else 'não gravou', st))
    ok(gravou, 'confirmação de que a falha existia')

    print('2) WTeX com a guarda')
    p = sobe(8862, APP, envs(8862))
    P = 8862
    meu = {'Origin': 'http://127.0.0.1:%d' % P, 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json'}
    st, gravou = ataque(P, TMP / 'invasao_depois.txt')
    ok(st == 403 and not gravou, 'ataque de gravação barrado', (st, gravou))
    for nome, cab in (('formulário de outro site', {'Origin': 'https://x.example', 'Content-Type': 'application/x-www-form-urlencoded'}), ('origem nula', {'Origin': 'null'}),
                      ('outra porta local', {'Origin': 'http://127.0.0.1:9999', 'Sec-Fetch-Site': 'same-site'}), ('só Sec-Fetch cross-site', {'Sec-Fetch-Site': 'cross-site'}),
                      ('https na mesma porta', {'Origin': 'https://127.0.0.1:%d' % P})):
        for rota in ('/api/salvar', '/api/config', '/api/fechando', '/api/ferr/calcular', '/api/lr/render', '/api/wg/pg/parar', '/api/biblioteca/iniciar', '/api/tikzmotor/baixar', '/api/wlean/verificar', '/api/ia/config'):
            st, _ = pede(P, 'POST', rota, {}, cab)
            ok(st == 403, 'POST %s barrado (%s)' % (rota, nome), st)
    for metodo in ('PUT', 'DELETE'):
        ok(pede(P, metodo, '/api/config', {}, SITE)[0] == 403, metodo + ' de outro site barrado')
    for rota in ('/api/config', '/api/tikzmotor/baixar', '/api/fechando'):
        ok(pede(P, 'GET', rota, None, {'Sec-Fetch-Site': 'cross-site'})[0] == 403, 'GET %s por imagem/link de outro site barrado' % rota)
    ok(pede(P, 'GET', '/api/config', None, host='atacante.example:%d' % P)[0] == 403, 'DNS rebinding barrado (API)')
    ok(pede(P, 'GET', '/', None, host='atacante.example')[0] == 403, 'DNS rebinding barrado (página)')
    print('   usos legítimos')
    ok(pede(P, 'GET', '/', None)[0] == 200, 'abrir a página')
    ok(pede(P, 'GET', '/', None, {'Sec-Fetch-Site': 'none'}, host='localhost:%d' % P)[0] == 200, 'abrir por localhost')
    ok(pede(P, 'GET', '/icones_pb.js', None, {'Sec-Fetch-Site': 'cross-site'})[0] == 200, 'TexAnalyst carrega o script de ícones')
    ok(pede(P, 'GET', '/api/config', None, meu)[0] == 200, 'página lê a configuração')
    ok(pede(P, 'GET', '/api/ping', None)[0] == 200, 'programa local (abertura) sem Origin')
    destino = TMP / 'salvo_pela_pagina.tex'
    st, t = pede(P, 'POST', '/api/salvar', {'caminho': str(destino), 'texto': 'ok', 'forcar': True}, meu)
    ok(st == 200 and destino.exists(), 'página salva arquivo', (st, t[:200]))
    d2 = TMP / 'salvo_localhost.tex'
    st, _ = pede(P, 'POST', '/api/salvar', {'caminho': str(d2), 'texto': 'ok', 'forcar': True}, {'Origin': 'http://localhost:%d' % P, 'Content-Type': 'application/json'}, host='localhost:%d' % P)
    ok(st == 200 and d2.exists(), 'página aberta por localhost salva', st)
    ok(pede(P, 'POST', '/api/config', {}, dict(meu, **{'Content-Type': 'text/plain'}))[0] != 403, 'sendBeacon da própria página passa')
    # IPv6: o servidor também escuta em ::1
    try:
        c = http.client.HTTPConnection('::1', P, timeout=5); c.request('GET', '/api/ping', headers={'Host': 'localhost:%d' % P}); ok(c.getresponse().status == 200, 'localhost por IPv6'); c.close()
    except OSError:
        pass
    p.kill(); p.wait()

    print('3) TexAnalyst com a guarda')
    p = sobe(8863, TA, {'TEXANALYST_PORTA': '8863', 'TEXANALYST_DADOS': str(TMP / 'ta2')})
    P = 8863
    for rota in ('/api/config', '/api/scan', '/api/adicionar-pasta'):
        ok(pede(P, 'POST', rota, {'pasta': str(TMP)}, SITE)[0] == 403, 'TexAnalyst: POST %s de outro site barrado' % rota)
    ok(pede(P, 'GET', '/api/config', None, host='atacante.example')[0] == 403, 'TexAnalyst: DNS rebinding barrado')
    ok(pede(P, 'GET', '/', None, {'Sec-Fetch-Site': 'cross-site'}, host='127.0.0.1:%d' % P)[0] == 200, 'TexAnalyst: abre dentro do quadro do WTeX')
    ok(pede(P, 'GET', '/api/config', None)[0] == 200, 'TexAnalyst: o WTeX consulta por programa')
    ok(pede(P, 'GET', '/api/config', None, {'Origin': 'http://127.0.0.1:%d' % P, 'Sec-Fetch-Site': 'same-origin'})[0] == 200, 'TexAnalyst: a própria página')
    p.kill(); p.wait()
finally:
    shutil.rmtree(TMP, ignore_errors=True)

print('\n%d verificações, %d falha(s)' % (feitos[0], len(falhas)))
sys.exit(1 if falhas else 0)
