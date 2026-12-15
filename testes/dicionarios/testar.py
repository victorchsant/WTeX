"""download dos dicionários (app/dicionarios.py) contra uma origem falsa neste computador: nada vem da internet.
  python testar.py            roda os testes
  python testar.py origem N   deixa a origem falsa ligada na porta N (para testar a tela)"""
import gzip
import json
import os
import sys
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
PALAVRAS = ('o a de que em um uma função contínua linear não temos teorema prova espaço operador seja então para todo existe limitada '
            'the of and a function continuous linear operator space theorem proof compact singular local convex let there exists non '
            'trivial degenerate decreasing').split()


def pacote():
    d = {w: 1000 - i for i, w in enumerate(PALAVRAS)}
    d.update({'palavra%d' % i: 1 for i in range(200)})
    return gzip.compress(json.dumps(d).encode('utf-8'))


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_GET(self):
        nome = self.path.rsplit('/', 1)[-1]
        if nome == 'de.json.gz':
            corpo = gzip.compress(b'{"pouco": 1}')          # arquivo que não parece dicionário
        elif nome == 'it.json.gz':
            self.send_response(404)
            self.end_headers()
            return
        else:
            corpo = pacote()
        self.send_response(200)
        self.send_header('Content-Length', str(len(corpo)))
        self.end_headers()
        self.wfile.write(corpo)


if __name__ == '__main__' and len(sys.argv) > 2 and sys.argv[1] == 'origem':
    ThreadingHTTPServer(('127.0.0.1', int(sys.argv[2])), H).serve_forever()

srv = ThreadingHTTPServer(('127.0.0.1', 0), H)
threading.Thread(target=srv.serve_forever, daemon=True).start()
tmp = Path(tempfile.mkdtemp(prefix='wtex_dic_'))
os.environ['WTEX_DADOS'] = str(tmp / 'dados')
os.environ['WTEX_DIC_URL'] = 'http://127.0.0.1:%d/' % srv.server_address[1]
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'app'))
import dicionarios as D  # noqa: E402

D.ANTIGA = tmp / 'sem_listas_antigas'          # simula quem clonou o repositório
falhas = []


def ok(c, n, extra=''):
    print(('  ok     ' if c else '  FALHOU ') + n, '' if c else extra)
    if not c:
        falhas.append(n)


def espera(i):
    for _ in range(200):
        j = D.estado()['idiomas'][i]['job']
        if j and (j['ok'] or j['erro']):
            return j
        time.sleep(0.05)
    return {}


ok(not any(v['instalado'] for v in D.estado()['idiomas'].values()), 'instalação nova não tem dicionários')
D.baixa('pt')
j = espera('pt')
arq = D.caminho('pt')
ok(j.get('ok') and arq and arq.read_text(encoding='utf-8').split('\n')[:3] == ['o', 'de', 'que'],'baixa e converte (mais frequentes primeiro)', j)
D.baixa('de')
ok(espera('de').get('erro') and not D.caminho('de'), 'arquivo que não é dicionário é recusado')
D.baixa('it')
ok(espera('it').get('erro') and not D.caminho('it'), 'erro de download é informado')
ok(not D.baixa('../x')['ok'] and D.caminho('../x') is None, 'idioma inválido recusado')
D.remove('pt')
ok(D.caminho('pt') is None, 'remove o que o WTeX baixou')
D.ANTIGA = Path(__file__).resolve().parents[2] / 'app' / 'web' / 'vendor' / 'dic'
if (D.ANTIGA / 'pt.txt').is_file():
    ok(D.caminho('pt') == D.ANTIGA / 'pt.txt', 'quem já tem as listas antigas continua usando')
    D.remove('pt')
    ok((D.ANTIGA / 'pt.txt').is_file(), 'remover não apaga as listas antigas')
print('\n%d falha(s)' % len(falhas))
sys.exit(1 if falhas else 0)
