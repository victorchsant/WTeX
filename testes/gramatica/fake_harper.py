"""harper-ls FALSO (servidor de linguagem por stdio) só para testar o cliente LSP do WTeX sem baixar o Harper de verdade.
Aponta "teh" -> "the" e "recieve" -> "receive". Uso: python fake_harper.py --stdio"""
import json
import re
import sys

ent, sai = sys.stdin.buffer, sys.stdout.buffer


def le():
    tam = 0
    while True:
        l = ent.readline()
        if not l:
            return None
        l = l.strip()
        if not l:
            break
        if l.lower().startswith(b'content-length:'):
            tam = int(l.split(b':')[1])
    return json.loads(ent.read(tam).decode('utf-8'))


def envia(o):
    b = json.dumps(o).encode('utf-8')
    sai.write(b'Content-Length: %d\r\n\r\n' % len(b) + b)
    sai.flush()


textos = {}
while True:
    m = le()
    if m is None:
        break
    met = m.get('method')
    if met == 'initialize':
        envia({'jsonrpc': '2.0', 'id': m['id'], 'result': {'capabilities': {'textDocumentSync': 1, 'codeActionProvider': True}}})
    elif met == 'textDocument/didOpen':
        td = m['params']['textDocument']
        textos[td['uri']] = td['text']
        diags = []
        for ln, linha in enumerate(td['text'].split('\n')):
            for r in re.finditer(r'\b(teh|recieve)\b', linha):
                diags.append({'range': {'start': {'line': ln, 'character': r.start()}, 'end': {'line': ln, 'character': r.end()}}, 'severity': 2, 'code': 'SpellCheck', 'source': 'Harper', 'message': 'Did you mean to spell “%s” this way?' % r.group(1)})
        envia({'jsonrpc': '2.0', 'method': 'textDocument/publishDiagnostics', 'params': {'uri': td['uri'], 'diagnostics': diags}})
    elif met == 'textDocument/codeAction':
        uri = m['params']['textDocument']['uri']
        rg = m['params']['range']
        linha = textos.get(uri, '').split('\n')[rg['start']['line']]
        palavra = linha[rg['start']['character']:rg['end']['character']]
        novo = {'teh': 'the', 'recieve': 'receive'}.get(palavra, palavra)
        envia({'jsonrpc': '2.0', 'id': m['id'], 'result': [{'title': 'Replace with: “%s”' % novo, 'kind': 'quickfix', 'edit': {'changes': {uri: [{'range': rg, 'newText': novo}]}}}]})
    elif met == 'shutdown':
        envia({'jsonrpc': '2.0', 'id': m['id'], 'result': None})
    elif met == 'exit':
        break
