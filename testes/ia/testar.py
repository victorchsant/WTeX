"""testes da aba IA e dos provedores, contra o servidor falso (nada vai para a internet; nenhuma chave real).
  python testar.py"""
import json
import os
import sys
import tempfile
import threading
import time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
TMP = tempfile.mkdtemp(prefix='wtex_ia_')
os.environ['WTEX_DADOS'] = TMP          # nunca a pasta dados de verdade
for v in ('ANTHROPIC_API_KEY', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'OPENAI_API_KEY', 'DEEPSEEK_API_KEY', 'OPENROUTER_API_KEY', 'WTEX_IA_CHAVE', 'WLEAN_IA_CHAVE'):
    os.environ.pop(v, None)
sys.path.insert(0, str(AQUI))
sys.path.insert(0, str(AQUI.parent.parent / 'app'))
import falso_servidor as F  # noqa: E402
import ia_provedores as P  # noqa: E402
import ia_texto as T  # noqa: E402
import wlean_ia as W  # noqa: E402

srv = F.abre(0)
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d' % srv.server_address[1]
falhas, feitos = [], [0]


def ok(cond, nome, extra=''):
    feitos[0] += 1
    if not cond:
        falhas.append(nome)
        print('  FALHOU: %s %s' % (nome, extra))


def cfg(tipo, modelo, **kw):
    base = BASE + ('/v1beta' if tipo == 'gemini' else '' if tipo == 'anthropic' else '/v1')
    return dict({'tipo': tipo, 'base_url': base, 'modelo': modelo, 'chave': 'segredo-123456' if tipo != 'openai' else '', 'temperatura': '', 'max_tokens': 2000, 'tempo_chamada': 30, 'max_iter': 2}, **kw)


def erro_de(f):
    try:
        f()
    except P.ErroIA as e:
        return str(e)
    return ''


print('provedores')
for tipo, cabecalho in (('openai', None), ('anthropic', 'x-api-key'), ('gemini', 'x-goog-api-key')):
    F.PEDIDOS.clear()
    r = P.chama_detalhado(cfg(tipo, 'falso-bom'), 'Responda apenas com a palavra: pronto', [{'role': 'user', 'content': 'oi'}])
    ok(r == {'texto': 'pronto', 'truncado': False}, tipo + ': resposta (sem o texto de "pensamento")', r)
    p = F.PEDIDOS[-1]
    cab = {k.lower(): v for k, v in p['cab'].items()}
    ok('segredo' not in p['caminho'], tipo + ': chave fora da URL')
    if cabecalho:
        ok(cab.get(cabecalho) == 'segredo-123456', tipo + ': chave no cabeçalho certo')
    else:
        ok('authorization' not in cab, 'local sem chave: sem Authorization')
    ok('temperature' not in p['corpo'] and 'temperature' not in p['corpo'].get('generationConfig', {}), tipo + ': temperatura em branco não é enviada')
    e = erro_de(lambda: P.chama_detalhado(cfg(tipo, 'falso-401', chave='segredo-123456'), 's', [{'role': 'user', 'content': 'x'}]))
    ok('401' in e and 'segredo-123456' not in e, tipo + ': erro 401 sem repetir a chave', e)
    e = erro_de(lambda: P.chama_detalhado(cfg(tipo, 'falso-redireciona', chave='segredo-123456'), 's', [{'role': 'user', 'content': 'x'}]))
    ok('redirecionamento' in e, tipo + ': não segue redirecionamento', e)
    r = P.chama_detalhado(cfg(tipo, 'falso-sem-temperatura', temperatura=0.3), 'Responda apenas com a palavra: pronto', [{'role': 'user', 'content': 'x'}])
    ok(r['texto'] == 'pronto', tipo + ': tenta de novo sem temperatura')
r = P.chama_detalhado(cfg('openai', 'falso-usa-completion-tokens'), 'Responda apenas com a palavra: pronto', [{'role': 'user', 'content': 'x'}])
ok(r['texto'] == 'pronto', 'openai: troca para max_completion_tokens')
ok(P.lista_modelos(cfg('gemini', '')) == ['falso-bom', 'falso-quebra'], 'gemini: lista paginada só com generateContent')
ok(P.lista_modelos(cfg('openai', ''))[0] == 'falso-bom', 'openai: lista de modelos')
u, c = P.monta({'tipo': 'gemini', 'base_url': P.PRESETS[1]['base_url'], 'modelo': 'models/gemini-3.8-flash', 'max_tokens': 100}, 'S', [{'role': 'user', 'content': 'a'}, {'role': 'assistant', 'content': 'b'}])
ok(u == 'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent' and [x['role'] for x in c['contents']] == ['user', 'model'], 'gemini: URL e papéis', u)
ok('http sem criptografia' in erro_de(lambda: P.chama_detalhado({'tipo': 'openai', 'base_url': 'http://exemplo.com/v1', 'modelo': 'm', 'chave': 'k'}, 's', [])) or
   'sem criptografia' in erro_de(lambda: P.chama_detalhado({'tipo': 'openai', 'base_url': 'http://exemplo.com/v1', 'modelo': 'm', 'chave': 'k'}, 's', [])), 'chave não vai por http para fora')
ok('Falta a chave' in erro_de(lambda: P.chama_detalhado(cfg('gemini', 'falso-bom', chave=''), 's', [])), 'gemini sem chave: aviso claro')

print('chaves presas ao endereço')
g, a = P.PRESETS[1], P.PRESETS[0]
T.CONFIG.salva(dict(a, preset='anthropic', chave='chave-da-anthropic-1111'), T._limites)
pub = T.CONFIG.publica()
ok(pub['tem_chave'] and pub['chave_mascarada'].endswith('1111') and 'chave-da' not in json.dumps(pub) and 'chaves' not in pub, 'a tela nunca recebe a chave inteira', pub)
ok(T.CONFIG.completa({'base_url': g['base_url'], 'tipo': 'gemini'})['chave'] == '', 'trocar o endereço não leva a chave')
ok(T.CONFIG.completa({'base_url': 'https://atacante.example/v1'})['chave'] == '', 'endereço estranho não recebe a chave')
ok(T.CONFIG.completa({'base_url': 'http://api.anthropic.com'})['chave'] == '', 'chave de https não vale em http')
T.CONFIG.salva(dict(g, preset='gemini', chave='chave-do-gemini-2222'), T._limites)
ok(T.CONFIG.completa()['chave'].endswith('2222') and T.CONFIG.completa({'base_url': a['base_url']})['chave'].endswith('1111'), 'cada endereço com a sua')
T.CONFIG.salva({'apagar_chave': True}, T._limites)
ok(T.CONFIG.completa()['chave'] == '' and T.CONFIG.completa({'base_url': a['base_url']})['chave'].endswith('1111'), 'apagar só a do endereço atual')
os.environ['GEMINI_API_KEY'] = 'do-ambiente-3333'
ok(T.CONFIG.completa()['chave'] == 'do-ambiente-3333' and T.CONFIG.completa({'base_url': 'https://atacante.example/v1'})['chave'] == '', 'variável de ambiente só no endereço oficial')
os.environ.pop('GEMINI_API_KEY')
os.environ['WTEX_IA_CHAVE'] = 'propria-4444'
ok(T.CONFIG.completa()['chave'] == 'propria-4444' and T.CONFIG.completa({'base_url': 'https://atacante.example/v1'})['chave'] == '', 'WTEX_IA_CHAVE só no endereço salvo')
os.environ.pop('WTEX_IA_CHAVE')
W.ARQ_CONFIG.parent.mkdir(parents=True, exist_ok=True)
W.ARQ_CONFIG.write_text(json.dumps({'preset': 'openai', 'tipo': 'openai', 'base_url': 'https://api.openai.com/v1', 'chave': 'antiga-5555'}), encoding='utf-8')
ok(W.le_config(True)['chave'] == 'antiga-5555' and W._CONFIG.completa({'base_url': g['base_url']})['chave'] == '', 'WLean: configuração antiga migra presa ao endereço')
W.salva_config({'modelo': 'x'})
ok('"chave"' not in W.ARQ_CONFIG.read_text(encoding='utf-8') and W.le_config(True)['chave'] == 'antiga-5555', 'WLean: salvar mantém a chave')
ok([p['id'] for p in W.PRESETS].count('gemini') == 1, 'WLean também tem o Gemini')

print('guarda das rotas')


def guarda(**h):
    return P.pedido_do_proprio_wtex(dict({'Host': '127.0.0.1:8790', 'Content-Type': 'application/json'}, **h), 8790)


ok(guarda() and guarda(Origin='http://127.0.0.1:8790', **{'Sec-Fetch-Site': 'same-origin'}), 'página do WTeX aceita')
ok(not guarda(Origin='https://site-qualquer.com'), 'outro site recusado')
ok(not guarda(Origin='null'), 'origem nula recusada')
ok(not guarda(Host='atacante.example:8790'), 'DNS rebinding recusado')
ok(not guarda(**{'Content-Type': 'text/plain'}), 'formulário sem preflight recusado')
ok(not guarda(**{'Sec-Fetch-Site': 'cross-site'}), 'cross-site recusado')

print('conferidor')
v = T.verifica
ant = r'Seja $f\colon X\to Y$ continua~\cite{rudin}. Pelo Lema~\ref{lem:a}, \[ \int_0^1 f = 1. \]'
ok(v(ant, ant.replace('continua', 'contínua'), True) == [], 'mudança só de texto passa')
ok(v(ant, ant.replace(r'\[ \int_0^1 f = 1. \]', r'\[\int_0^1 f=1\]'), True) == [], 'espaço e ponto final na fórmula não contam')
ok(v(r'$x \text{ se } y$', r'$x \text{ if } y$', True) == [], 'texto dentro de \\text pode ser traduzido')
for nome, novo in (('fórmula alterada', ant.replace('= 1', '= 2')), ('citação sumiu', ant.replace(r'~\cite{rudin}', '')), ('ref trocada', ant.replace('lem:a', 'lem:b')),
                   ('chave aberta', ant + ' {'), ('cifrão solto', ant + ' $'), ('ambiente aberto', ant + r' \begin{proof}'), ('vazio', '')):
    ok(any(i['nivel'] == 'erro' for i in v(ant, novo, True)), 'pega: ' + nome, v(ant, novo, True))
ok(all(i['nivel'] == 'aviso' for i in v(ant, ant.replace('= 1', '= 2'), False)), 'sem rigor, fórmula alterada é só aviso')
ok(v(r'50\% de \{x\} \\[2pt] ok', r'50\% de \{x\} \\[2pt] certo', True) == [], 'escapes e \\\\[2pt] não enganam')
ok(v('a % { comentário\n b', 'a % { comentário\n c', True) == [], 'chave dentro de comentário não conta')
for p in (r'\immediate\write18{del x}', r'\input{|"calc"}', r'\openout\f=x', r'\directlua{os.execute()}', r'\input{C:/Users/x}', r'\input{../segredo}'):
    ok(any(i['nivel'] == 'perigo' for i in v('texto', 'texto ' + p, False)), 'perigo: ' + p)
ok(not any(i['nivel'] == 'perigo' for i in v(r'\input{cap1}', r'\input{cap1} ok', False)), '\\input normal não é perigo')
ok(T.formulas(r'$a$ e \(b\) e $$c$$ \begin{align*}d\end{align*}') == ['$a$', r'\(b\)', '$$c$$', r'\begin{align*}d\end{align*}'], 'extrai os 4 tipos', T.formulas(r'$a$ e \(b\) e $$c$$ \begin{align*}d\end{align*}'))

print('leitura da resposta')
ok(T.le_resposta('Claro! o texto é abc', 'substituir', 'x')['formato_ok'] is False, 'conversa solta nunca vira texto do documento')
ok(T.le_resposta('```latex\nabc\n```', 'substituir', '  x\n')['texto'] == '  abc\n', 'bloco de código puro é aceito e mantém as pontas')
ok(T.le_resposta('Veja:\n```latex\nabc\n```', 'substituir', 'x')['formato_ok'] is False, 'código com conversa em volta não é aceito')


def roda(modelo, tipo='openai', espera=20, **b):
    T.CONFIG.salva({'preset': 'personalizado', 'tipo': tipo, 'base_url': cfg(tipo, modelo)['base_url'], 'modelo': modelo, 'chave': 'segredo-123456', 'max_iter': 2}, T._limites)
    r = T.trata('iniciar', dict({'acao': 'revisar', 'escopo': 'trecho'}, **b))
    if not r['ok']:
        return r
    t0 = time.time()
    while time.time() - t0 < espera:
        s = T.trata('status', {'id': r['id']})
        if s['estado'] != 'rodando':
            return s
        time.sleep(0.05)
    return s


print('ciclo completo (pedido -> modelo falso -> conferidor)')
TXT = 'A funcao $f$ nao e continua em teh ponto~\\ref{p}.'
for tipo in ('openai', 'anthropic', 'gemini'):
    s = roda('falso-bom', tipo, texto=TXT)
    r = s['resultado']
    ok(s['estado'] == 'ok' and r['tipo'] == 'substituir' and r['texto'] == F.corrige(TXT) and r['checagem'] == [] and r['tentativas'] == 1, tipo + ': revisar', s)
s = roda('falso-quebra', texto=TXT)
ok(s['resultado']['tentativas'] == 2 and s['resultado']['checagem'] == [] and '$f$' in s['resultado']['texto'], 'conferidor devolve ao modelo e a 2ª tentativa passa', s)
s = roda('falso-teimoso', texto=TXT)
ok(s['resultado']['tentativas'] == 2 and any(i['nivel'] == 'erro' for i in s['resultado']['checagem']), 'modelo teimoso: resultado sai marcado com erro', s)
s = roda('falso-sem-formato', texto=TXT)
ok(s['resultado']['tipo'] == 'resposta', 'sem formato: só mostra, não aplica', s)
s = roda('falso-cortado', texto=TXT)
ok(s['resultado']['truncado'] and s['resultado']['tentativas'] == 1, 'resposta cortada é sinalizada (sem repetir)', s)
s = roda('falso-perigo', texto=TXT)
ok(any(i['nivel'] == 'perigo' for i in s['resultado']['checagem']), 'comando perigoso é sinalizado', s)
DOC = '\\documentclass{article}\n\\begin{document}\nA funcao $f$ nao existe.\n\nTudo certo aqui.\n\nTemos entao $x=1$.\n\\end{document}\n'
s = roda('falso-quebra', texto=DOC, escopo='documento')
r = s['resultado']
ok(r['tipo'] == 'trocas' and r['tentativas'] == 2 and len(r['trocas']) == 2 and all(t['ok'] for t in r['trocas']), 'documento: trocas, e a troca inexistente volta ao modelo', r)
ok(r['trocas'][0]['linha'] == 3 and T.aplica_trocas(DOC, r['trocas']) == F.corrige(DOC), 'documento: linhas e aplicação')
dup = [{'antes': 'x', 'depois': 'y'}, {'antes': 'não há', 'depois': 'y'}]
T.verifica_trocas('x e x', dup, True)
ok(not dup[0]['ok'] and '2 vezes' in dup[0]['motivo'] and not dup[1]['ok'], 'troca ambígua ou inexistente é recusada')
par = [{'antes': 'abre', 'depois': r'\begin{proof}'}, {'antes': 'fecha', 'depois': r'\end{proof}'}]
ok(T.verifica_trocas('abre meio fecha', par, False) == [], 'estrutura é conferida no conjunto das trocas')
s = roda('falso-bom', acao='explicar', texto=TXT)
ok(s['resultado']['tipo'] == 'resposta' and 'Resposta **falsa**' in s['resultado']['texto'], 'explicar: só resposta', s)
s = roda('falso-bom', acao='continuar', texto=TXT)
ok(s['resultado']['tipo'] == 'inserir', 'continuar: inserir', s)
s = roda('falso-bom', acao='pedido', pedido='arrume', texto=TXT)
ok(s['resultado']['tipo'] == 'substituir', 'pedido livre que altera', s)
s = roda('falso-bom', acao='pedido', escopo='nada', pedido='escreva uma frase')
ok(s['resultado']['tipo'] == 'inserir', 'pedido sem texto: inserir', s)
ok(not T.trata('iniciar', {'acao': 'pedido', 'texto': 'x'})['ok'] and not T.trata('iniciar', {'acao': 'revisar', 'texto': ' '})['ok']
   and not T.trata('iniciar', {'acao': 'revisar', 'escopo': 'nada'})['ok'] and not T.trata('iniciar', {'acao': 'zzz', 'texto': 'x'})['ok'], 'pedidos incompletos recusados')
ok(not T.trata('iniciar', {'acao': 'revisar', 'texto': 'x' * (T.MAX_CHARS + 1)})['ok'], 'texto grande demais recusado')
pv = T.trata('previa', {'acao': 'traduzir', 'idioma': 'fr', 'texto': TXT})
ok(pv['ok'] and TXT in pv['mensagem'] and 'francês' in pv['mensagem'] and pv['local'] and 'segredo' not in json.dumps(pv), 'prévia mostra o envio, sem a chave', pv)
r = T.trata('iniciar', {'acao': 'revisar', 'texto': TXT})
T.CONFIG.salva({'modelo': 'falso-lento'}, T._limites)
r = T.trata('iniciar', {'acao': 'revisar', 'texto': TXT})
time.sleep(0.4)
T.trata('cancelar', {'id': r['id']})
time.sleep(6.5)
s = T.trata('status', {'id': r['id']})
ok(s['estado'] == 'cancelado' and s['resultado'] is None, 'cancelar descarta a resposta que chega depois', s)
ok(T.trata('testar', {'config': {'modelo': 'falso-bom'}})['ok'], 'testar conexão')

print('WLean com os mesmos provedores')
for tipo in ('openai', 'anthropic', 'gemini'):
    ok(W.chama(cfg(tipo, 'falso-bom'), 'Responda apenas com a palavra: pronto', [{'role': 'user', 'content': 'x'}]) == 'pronto', 'WLean chama ' + tipo)

srv.shutdown()
print('\n%d verificações, %d falha(s)' % (feitos[0], len(falhas)))
sys.exit(1 if falhas else 0)
