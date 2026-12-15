"""servidor FALSO com a mesma interface HTTP do LanguageTool (/v2/languages e /v2/check), só para testar a integração do WTeX sem baixar o LanguageTool.
Regras de brinquedo: palavra repetida ("the the", "de de"), "teh" -> "the", "estudou" depois de "alunos" -> "estudaram".
Os deslocamentos são sobre o texto ORIGINAL (texto + markup), que é como o LanguageTool responde quando recebe `data` anotado.
Uso: python mock_lt.py [porta]"""
import json
import re
import sys
import urllib.parse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORTA = int(sys.argv[1]) if len(sys.argv) > 1 else 8081


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _json(self, js):
        b = json.dumps(js).encode('utf-8')
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(b)))
        self.end_headers()
        self.wfile.write(b)

    def do_GET(self):
        if self.path.startswith('/v2/languages'):
            return self._json([{'name': 'Portuguese (Brazil)', 'code': 'pt', 'longCode': 'pt-BR'}, {'name': 'English (US)', 'code': 'en', 'longCode': 'en-US'}])
        self.send_response(404)
        self.end_headers()

    def do_POST(self):
        n = int(self.headers.get('Content-Length') or 0)
        campos = urllib.parse.parse_qs(self.rfile.read(n).decode('utf-8'))
        data = json.loads(campos.get('data', ['{}'])[0])
        partes = data.get('annotation', [])
        original = ''.join(p.get('text', p.get('markup', '')) for p in partes)
        plano = []          # (texto que o LanguageTool "vê", posição inicial no original)
        pos = 0
        for p in partes:
            if 'text' in p:
                plano.append((p['text'], pos))
            pos += len(p.get('text', p.get('markup', '')))
        ms = []
        for texto, base in plano:
            for m in re.finditer(r'\b(\w+)\s+\1\b', texto, re.I):
                ms.append((base + m.start(), m.end() - m.start(), 'Palavra repetida', 'REPEATED_WORDS', [m.group(1)]))
            for m in re.finditer(r'\bteh\b', texto):
                ms.append((base + m.start(), 3, 'Erro de digitação', 'MORFOLOGIK_MOCK', ['the']))
            for m in re.finditer(r'\balunos\s+(?:\S+\s+)?(estudou)\b', texto):
                ms.append((base + m.start(1), len('estudou'), 'Concordância: sujeito plural com verbo singular', 'CONCORDANCIA_MOCK', ['estudaram']))
        out = []
        for off, ln, msg, rid, sug in sorted(ms):
            a = max(0, off - 20)
            out.append({'message': msg, 'shortMessage': '', 'offset': off, 'length': ln, 'replacements': [{'value': s} for s in sug],
                        'context': {'text': original[a:off + ln + 20], 'offset': off - a, 'length': ln},
                        'rule': {'id': rid, 'description': msg, 'category': {'id': 'MOCK', 'name': 'Teste'}}})
        self._json({'language': {'code': campos.get('language', ['pt-BR'])[0]}, 'matches': out})


if __name__ == '__main__':
    ThreadingHTTPServer(('127.0.0.1', PORTA), H).serve_forever()
