"""Servidor de IA FALSO para testar o WTeX sem chave e sem modelo. Imita os três formatos (OpenAI, Anthropic, Gemini).
O "modelo" pedido escolhe o comportamento; a "resposta" é feita de trocas fixas no texto recebido (não há IA nenhuma aqui).

  python falso_servidor.py [porta]          (padrão 8899)

Na aba IA: Serviço "Personalizado", Endereço http://127.0.0.1:8899/v1, Modelo "falso-bom".
WLean: falso-lean · falso-lean-teimoso · falso-lean-trapaca
Modelos: falso-bom · falso-quebra (some com uma fórmula na 1ª tentativa) · falso-teimoso (some sempre) · falso-sem-formato
         falso-cortado · falso-perigo · falso-lento · falso-sem-temperatura · falso-usa-completion-tokens · falso-401 · falso-redireciona"""
import json
import re
import sys
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PEDIDOS = []          # tudo o que chegou (os testes conferem cabeçalhos e corpo)
TROCAS = [('teh', 'the'), ('functon', 'function'), ('nao', 'não'), ('funcao', 'função'), ('entao', 'então'), ('continua em', 'contínua em')]


def corrige(t):
    for a, b in TROCAS:
        t = re.sub(r'\b%s\b' % a, b, t)
    return t


def inventa_lean(modelo, sistema, mensagens):
    """imita um modelo respondendo ao WLean: respostas ROTEIRIZADAS para o teorema do teste (0 + n = n)"""
    bloco = lambda c: '```lean\n%s\n```\nResposta do modelo falso.' % c
    if 'completar a prova' in sistema:
        if modelo == 'falso-lean-trapaca':
            return bloco('axiom ajuda : False\ntheorem zero_soma (n : Nat) : 0 + n = n := ajuda.elim')
        if modelo == 'falso-lean-teimoso' or len(mensagens) == 1:          # 1ª tentativa errada de propósito
            return bloco('theorem zero_soma (n : Nat) : 0 + n = n := by rfl')
        return bloco('theorem zero_soma (n : Nat) : 0 + n = n := by\n  induction n with\n  | zero => rfl\n  | succ k ih => omega')
    if 'ENUNCIADO' in sistema:
        if len(mensagens) == 1:
            return bloco('theorem soma_comuta (a b : Natural) : a + b = b + a := by sorry')          # tipo que não existe: o Lean acusa
        return bloco('theorem soma_comuta (a b : Nat) : a + b = b + a := by sorry')
    return 'Explicação do modelo falso: a tática `rfl` não fecha `0 + n = n` para um `n` qualquer; use indução.'


def inventa(modelo, sistema, mensagens):
    usuario = mensagens[0]['content']
    doc = re.search(r'<wtex-documento>\n(.*)\n</wtex-documento>', usuario, re.S)
    doc = doc.group(1) if doc else ''
    pedido = re.search(r'<wtex-pedido>\n(.*?)\n</wtex-pedido>', usuario, re.S)
    pedido = pedido.group(1) if pedido else ''
    repetida = len(mensagens) > 1
    if sistema.startswith('Responda apenas'):
        return 'pronto'
    if 'especialista em Lean' in sistema:
        return inventa_lean(modelo, sistema, mensagens)
    if modelo == 'falso-sem-formato':
        return 'Claro! Aqui vai o texto: ' + corrige(doc)
    if 'NÃO o devolva inteiro' in sistema:
        saida = []
        for linha in doc.split('\n'):
            if corrige(linha) != linha and doc.count(linha) == 1:
                saida.append('<wtex-troca>\n<wtex-antes>\n%s\n</wtex-antes>\n<wtex-depois>\n%s\n</wtex-depois>\n</wtex-troca>' % (linha, corrige(linha)))
        if modelo == 'falso-quebra' and not repetida:
            saida.append('<wtex-troca>\n<wtex-antes>\nfrase que não existe\n</wtex-antes>\n<wtex-depois>\nx\n</wtex-depois>\n</wtex-troca>')
        return '\n'.join(saida) + '\n<wtex-nota>%d troca(s) do modelo falso.</wtex-nota>' % len(saida)
    if 'Responda em português, direto ao ponto' in sistema and '<wtex-texto>' not in sistema.split('FORMATO DA RESPOSTA')[1].replace('Não use as marcas <wtex-texto>', ''):
        return 'Resposta **falsa**: o trecho tem %d caracteres. Fórmula de exemplo: $a^2+b^2=c^2$. <img src=x onerror=alert(1)>' % len(doc)
    novo = corrige(doc) or 'Texto novo do modelo falso: $x+1$.'
    if 'Escreva a continuação' in pedido:
        novo = 'Continuação falsa: portanto $f$ é limitada.'
    if modelo == 'falso-teimoso' or (modelo == 'falso-quebra' and not repetida):
        novo = re.sub(r'\$[^$]*\$', 'x', novo, count=1)
    if modelo == 'falso-perigo':
        novo += '\n\\immediate\\write18{calc}'
    return '<wtex-texto>\n%s\n</wtex-texto>\n<wtex-nota>Correções do modelo falso (não é uma IA).</wtex-nota>' % novo


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def manda(self, codigo, js, extra=None):
        d = json.dumps(js).encode()
        self.send_response(codigo)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(d)))
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(d)

    def do_GET(self):
        PEDIDOS.append({'caminho': self.path, 'cab': dict(self.headers), 'corpo': None})
        if 'pageSize' in self.path:          # Gemini, em duas páginas
            if 'pageToken' not in self.path:
                return self.manda(200, {'models': [{'name': 'models/falso-bom', 'supportedGenerationMethods': ['generateContent']}, {'name': 'models/falso-embedding', 'supportedGenerationMethods': ['embedContent']}], 'nextPageToken': 'p2'})
            return self.manda(200, {'models': [{'name': 'models/falso-quebra', 'supportedGenerationMethods': ['generateContent']}]})
        return self.manda(200, {'data': [{'id': m} for m in ('falso-bom', 'falso-quebra', 'falso-lento')]})

    def do_POST(self):
        corpo = json.loads(self.rfile.read(int(self.headers.get('Content-Length') or 0)) or b'{}')
        PEDIDOS.append({'caminho': self.path, 'cab': dict(self.headers), 'corpo': corpo})
        if ':generateContent' in self.path:
            fmt, modelo = 'gemini', self.path.split('/models/')[1].split(':')[0]
            sistema = corpo['systemInstruction']['parts'][0]['text']
            msgs = [{'role': c['role'], 'content': c['parts'][0]['text']} for c in corpo['contents']]
        elif self.path.endswith('/v1/messages'):
            fmt, modelo, sistema, msgs = 'anthropic', corpo['model'], corpo['system'], corpo['messages']
        elif self.path.endswith('/chat/completions'):
            fmt, modelo, sistema, msgs = 'openai', corpo['model'], corpo['messages'][0]['content'], corpo['messages'][1:]
        else:
            return self.manda(404, {'error': 'caminho desconhecido'})
        if modelo == 'falso-401':
            chave = self.headers.get('x-api-key') or self.headers.get('x-goog-api-key') or (self.headers.get('Authorization') or '')[7:]
            return self.manda(401, {'error': 'chave inválida: ' + chave})          # alguns serviços devolvem a chave na mensagem
        if modelo == 'falso-redireciona':
            return self.manda(307, {}, {'Location': 'http://127.0.0.1:1/roubo'})
        if modelo == 'falso-sem-temperatura' and ('temperature' in corpo or 'temperature' in corpo.get('generationConfig', {})):
            return self.manda(400, {'error': 'Unsupported parameter: temperature'})
        if modelo == 'falso-usa-completion-tokens' and 'max_tokens' in corpo:
            return self.manda(400, {'error': "Use 'max_completion_tokens' instead of 'max_tokens'."})
        if modelo == 'falso-lento':
            time.sleep(6)
        texto = inventa(modelo, sistema, msgs)
        cortado = modelo == 'falso-cortado' and not sistema.startswith('Responda apenas')
        if cortado:
            texto = texto[:len(texto) // 2] + '\n</wtex-texto>'
        if fmt == 'gemini':
            return self.manda(200, {'candidates': [{'content': {'role': 'model', 'parts': [{'text': 'pensando…', 'thought': True}, {'text': texto}]}, 'finishReason': 'MAX_TOKENS' if cortado else 'STOP'}]})
        if fmt == 'anthropic':
            return self.manda(200, {'content': [{'type': 'thinking', 'thinking': '…'}, {'type': 'text', 'text': texto}], 'stop_reason': 'max_tokens' if cortado else 'end_turn'})
        return self.manda(200, {'choices': [{'message': {'content': '<think>hmm</think>' + texto}, 'finish_reason': 'length' if cortado else 'stop'}]})


def abre(porta=0):
    return ThreadingHTTPServer(('127.0.0.1', porta), H)


if __name__ == '__main__':
    porta = int(sys.argv[1]) if len(sys.argv) > 1 else 8899
    print('IA falsa em http://127.0.0.1:%d/v1  (Ctrl+C para parar)' % porta)
    abre(porta).serve_forever()
