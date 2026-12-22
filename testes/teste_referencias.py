# -*- coding: utf-8 -*-
"""Busca e download de referências do TexAnalyst contra um servidor falso (nada sai do computador)."""
import http.server
import importlib.util
import json
import os
import sys
import tempfile
import threading
import urllib.parse
from pathlib import Path

PDF = b'%PDF-1.4\n% artigo inventado\n%%EOF\n'
FALHAS = 0


class Falso(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _manda(self, corpo, tipo='application/json', codigo=200):
        corpo = corpo if isinstance(corpo, bytes) else json.dumps(corpo).encode()
        self.send_response(codigo); self.send_header('Content-Type', tipo); self.end_headers(); self.wfile.write(corpo)

    def do_GET(self):
        u = urllib.parse.unquote(self.path)
        base = 'http://127.0.0.1:%d' % self.server.server_address[1]
        if u.startswith('/arxiv?'):
            if 'Invented+Theorem' in self.path or 'Invented Theorem' in u or '2101.00001' in u:
                x = ('<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>http://arxiv.org/abs/2101.00001v2</id><title>An Invented Theorem on Test Spaces</title>'
                     '<published>2021-01-02T00:00:00Z</published><author><name>Ana Exemplo</name></author></entry></feed>')
            else:
                x = '<feed xmlns="http://www.w3.org/2005/Atom"></feed>'
            return self._manda(x.encode(), 'application/atom+xml')
        if u.startswith('/pdf/2101.00001'):
            return self._manda(PDF, 'application/pdf')
        if u.startswith('/pago.pdf'):
            return self._manda(b'<html>sign in</html>', 'text/html')
        if u.startswith('/crossref/10.1234/fechado'):
            return self._manda({'message': {'title': ['A Closed Paper'], 'DOI': '10.1234/fechado', 'issued': {'date-parts': [[1999]]}, 'author': [{'given': 'B', 'family': 'Exemplo'}]}})
        if u.startswith('/crossref?'):
            return self._manda({'message': {'items': []}})
        if u.startswith('/openalex/https://doi.org/10.1234/fechado'):
            return self._manda({'best_oa_location': {'pdf_url': base + '/pago.pdf', 'is_oa': True}})
        self._manda({'erro': 'nada'}, codigo=404)


def confere(cond, nome):
    global FALHAS
    FALHAS += not cond
    print(('ok    ' if cond else 'FALHA ') + nome)


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Falso)
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = 'http://127.0.0.1:%d' % srv.server_address[1]
os.environ.update(TEXANALYST_REFS_TESTE='1', TEXANALYST_REFS_ARXIV=base + '/arxiv', TEXANALYST_REFS_ARXIV_PDF=base + '/pdf/',
                  TEXANALYST_REFS_CROSSREF=base + '/crossref', TEXANALYST_REFS_OPENALEX=base + '/openalex')
raiz = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('refs', raiz / 'texanalyst' / 'app' / 'refs.py')
refs = importlib.util.module_from_spec(spec); spec.loader.exec_module(refs)

confere(refs.identifica('https://doi.org/10.1000/xyz123.') == ('doi', '10.1000/xyz123'), 'reconhece DOI')
confere(refs.identifica('arXiv:2101.00001v2') == ('arxiv', '2101.00001v2'), 'reconhece arXiv')
confere(refs.identifica('10.48550/arXiv.2101.00001') == ('arxiv', '2101.00001'), 'DOI do arXiv vira arXiv')
confere(refs.identifica('Uma teoria de 2021')[0] == 'titulo', 'o resto é título')
confere(refs.titulo_da_referencia('A. Exemplo, “An Invented Theorem on Test Spaces”, J. Test 3 (2021).') == 'An Invented Theorem on Test Spaces', 'título entre aspas na bibliografia')

with tempfile.TemporaryDirectory() as tmp:
    res, avisos = refs.buscar('An Invented Theorem on Test Spaces')
    confere(len(res) == 1 and res[0]['exato'] and not avisos, 'busca por título acha o artigo')
    arq, _ = refs.baixar(res[0]['chave'], tmp)
    confere(arq is not None and arq.read_bytes() == PDF and arq.name == 'An Invented Theorem on Test Spaces.pdf', 'baixa o PDF do arXiv')
    arq2, _ = refs.baixar(res[0]['chave'], tmp)
    confere(arq2 is not None and arq2 != arq, 'não sobrescreve um arquivo que já existe')
    res, _ = refs.buscar('10.1234/fechado')
    arq, r = refs.baixar(res[0]['chave'], tmp)
    confere(arq is None and r['doi'] == '10.1234/fechado', 'sem cópia livre: devolve o DOI (página de login não vira PDF)')
    confere(len(list(Path(tmp).iterdir())) == 2, 'não sobra arquivo pela metade')
    g = refs.abre_google('10.1234/fechado')
    confere(g.startswith('https://www.google.com/search?q=%2210.1234%2Ffechado%22+doi'), 'pesquisa no Google com o DOI')
    confere('q=%22A+Title+Here%22+doi' in refs.endereco_google('A Title Here'), 'pesquisa no Google com o título')
    res, _ = refs.buscar('10.9999/desconhecido')
    confere(len(res) == 1 and not res[0]['exato'], 'DOI desconhecido: não conta como encontrado')
    res, _ = refs.buscar('Nothing like this exists anywhere')
    confere(res == [], 'busca sem resultado')
    refs.TESTE = False
    confere(not refs._url_permitida('http://exemplo.org/a.pdf') and not refs._url_permitida('https://127.0.0.1/a.pdf') and not refs._url_permitida('file:///etc/passwd'),
            'recusa endereço local e sem https')

srv.shutdown()
print('falhas:', FALHAS)
sys.exit(1 if FALHAS else 0)
