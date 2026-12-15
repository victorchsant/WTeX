# -*- coding: utf-8 -*-
"""Camada comum das IAs do WTeX (aba IA e WLean): provedores, chamadas HTTP e guarda das chaves. Só biblioteca padrão.

Formatos
  anthropic   API de mensagens da Anthropic            POST {base}/v1/messages
  gemini      API do Google Gemini                      POST {base}/models/{modelo}:generateContent
  openai      compatível com a OpenAI                   POST {base}/chat/completions
              (OpenAI, DeepSeek, OpenRouter, Ollama, LM Studio, llama.cpp, vLLM…)

Chaves
  Cada chave fica presa ao ENDEREÇO (servidor) para o qual foi digitada: trocar o preset ou o endereço nunca leva a chave
  de um serviço para outro. Variáveis de ambiente só valem para o endereço oficial do serviço. Redirecionamentos são
  recusados (o cabeçalho com a chave iria junto) e a chave não vai por http sem criptografia para fora da rede local."""
import ipaddress
import json
import os
import re
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import quote, urlparse

PRESETS = [
    {'id': 'anthropic', 'nome': 'Anthropic (Claude) — API', 'tipo': 'anthropic', 'base_url': 'https://api.anthropic.com', 'modelo': 'claude-sonnet-5-5', 'chave': True, 'local': False},
    {'id': 'gemini', 'nome': 'Google Gemini — API', 'tipo': 'gemini', 'base_url': 'https://generativelanguage.googleapis.com/v1beta', 'modelo': 'gemini-3.8-flash', 'chave': True, 'local': False},
    {'id': 'openai', 'nome': 'OpenAI — API', 'tipo': 'openai', 'base_url': 'https://api.openai.com/v1', 'modelo': '', 'chave': True, 'local': False},
    {'id': 'deepseek', 'nome': 'DeepSeek — API', 'tipo': 'openai', 'base_url': 'https://api.deepseek.com/v1', 'modelo': '', 'chave': True, 'local': False},
    {'id': 'openrouter', 'nome': 'OpenRouter — API', 'tipo': 'openai', 'base_url': 'https://openrouter.ai/api/v1', 'modelo': '', 'chave': True, 'local': False},
    {'id': 'ollama', 'nome': 'Ollama — local', 'tipo': 'openai', 'base_url': 'http://localhost:11434/v1', 'modelo': '', 'chave': False, 'local': True},
    {'id': 'lmstudio', 'nome': 'LM Studio — local', 'tipo': 'openai', 'base_url': 'http://localhost:1234/v1', 'modelo': '', 'chave': False, 'local': True},
    {'id': 'llamacpp', 'nome': 'llama.cpp / vLLM — local', 'tipo': 'openai', 'base_url': 'http://localhost:8080/v1', 'modelo': '', 'chave': False, 'local': True},
    {'id': 'personalizado', 'nome': 'Personalizado (compatível com OpenAI)', 'tipo': 'openai', 'base_url': '', 'modelo': '', 'chave': False, 'local': False},
]

# variáveis de ambiente aceitas, só para o servidor oficial de cada serviço
_VARS_POR_SERVIDOR = {
    'api.anthropic.com': ('ANTHROPIC_API_KEY',),
    'generativelanguage.googleapis.com': ('GEMINI_API_KEY', 'GOOGLE_API_KEY'),
    'api.openai.com': ('OPENAI_API_KEY',),
    'api.deepseek.com': ('DEEPSEEK_API_KEY',),
    'openrouter.ai': ('OPENROUTER_API_KEY',),
}


class ErroIA(Exception):
    pass


# ====================================================================== endereços
def servidor_de(base_url):
    """'https://api.x.com/v1' -> 'api.x.com' (com a porta, se houver); é a "etiqueta" da chave"""
    try:
        u = urlparse((base_url or '').strip())
        if u.scheme not in ('http', 'https') or not u.hostname:
            return ''
        return u.hostname.lower() + (':%d' % u.port if u.port else '')
    except ValueError:
        return ''


def eh_local(base_url):
    """True se o endereço é este computador ou a rede local"""
    h = (urlparse(base_url or '').hostname or '').lower()
    if h == 'localhost' or h.endswith('.localhost') or h.endswith('.local'):
        return True
    try:
        ip = ipaddress.ip_address(h)
    except ValueError:
        return False
    return ip.is_loopback or ip.is_private


def etiqueta(base_url):
    """onde a chave fica guardada: servidor + http/https (uma chave de https não vale para http)"""
    s = servidor_de(base_url)
    return (urlparse(base_url).scheme + '://' + s) if s else ''


# ====================================================================== configuração (um arquivo por uso)
class Config:
    def __init__(self, arquivo, padrao, var_propria):
        self.arquivo = Path(arquivo)
        self.padrao = dict(padrao)
        self.var_propria = var_propria          # ex.: WTEX_IA_CHAVE (vale para o endereço configurado)

    def _cru(self):
        c = dict(self.padrao)
        try:
            if self.arquivo.exists():
                c.update(json.loads(self.arquivo.read_text(encoding='utf-8')))
        except Exception:
            pass
        c['chaves'] = dict(c.get('chaves') or {})
        antiga = c.pop('chave', '')          # formato anterior: uma chave só
        if antiga and etiqueta(c.get('base_url')):
            c['chaves'].setdefault(etiqueta(c['base_url']), antiga)
        return c

    def _chave_para(self, c, digitada=None):
        """chave que vale para c['base_url']: a digitada agora, a guardada para esse servidor ou a do ambiente"""
        if digitada and not str(digitada).startswith('•'):
            return str(digitada).strip(), 'digitada'
        base = c.get('base_url') or ''
        k = c.get('chaves', {}).get(etiqueta(base))
        if k:
            return k, 'arquivo'
        s = servidor_de(base)
        if s and urlparse(base).scheme == 'https':
            for v in _VARS_POR_SERVIDOR.get(s, ()):
                if os.environ.get(v):
                    return os.environ[v], 'ambiente (%s)' % v
        if s and os.environ.get(self.var_propria):
            if etiqueta(base) == etiqueta(self._cru().get('base_url')):          # só no endereço salvo, nunca num digitado na hora
                return os.environ[self.var_propria], 'ambiente (%s)' % self.var_propria
        return '', ''

    def completa(self, mudancas=None):
        """configuração para chamar o modelo (COM a chave). mudancas = o que está na tela e ainda não foi salvo"""
        c = self._cru()
        digitada = None
        if mudancas:
            digitada = mudancas.get('chave')
            for k, v in mudancas.items():
                if k not in ('chave', 'chaves'):
                    c[k] = v
        c['chave'], c['origem_chave'] = self._chave_para(c, digitada)
        c.pop('chaves', None)
        return c

    def publica(self):
        """o que a tela pode ver: a chave nunca sai inteira"""
        c = self.completa()
        ch = c.pop('chave', '') or ''
        c['tem_chave'] = bool(ch)
        c['chave_mascarada'] = ('•' * 8 + ch[-4:]) if len(ch) > 8 else ('•' * len(ch))
        c['local_de_fato'] = eh_local(c.get('base_url'))
        c['servidor'] = servidor_de(c.get('base_url'))
        return c

    def salva(self, novo, limites):
        c = self._cru()
        for k in self.padrao:
            if k not in ('chave', 'chaves') and k in novo:
                c[k] = novo[k]
        c['base_url'] = str(c.get('base_url') or '').strip()
        nova = str(novo.get('chave') or '').strip()
        et = etiqueta(c['base_url'])
        if nova and not nova.startswith('•'):
            if not et:
                raise ErroIA('Preencha o endereço (base_url) antes de salvar a chave.')
            c['chaves'][et] = nova
        if novo.get('apagar_chave'):
            c['chaves'].pop(et, None)
        limites(c)
        self.arquivo.parent.mkdir(parents=True, exist_ok=True)
        self.arquivo.write_text(json.dumps(c, ensure_ascii=False, indent=1), encoding='utf-8')
        return self.publica()


# ====================================================================== HTTP
class _SemRedirecionar(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ErroIA('O endereço respondeu com um redirecionamento (%d para %s). Por segurança o WTeX não segue: se o destino é de confiança, coloque-o no campo Endereço.' % (code, newurl[:200]))


_ABRE = urllib.request.build_opener(_SemRedirecionar)
_ABRE_LOCAL = urllib.request.build_opener(_SemRedirecionar, urllib.request.ProxyHandler({}))          # modelo local não passa por proxy


def _limpa(texto, chave):
    return texto.replace(chave, '•••') if chave and len(chave) > 5 else texto


def _confere_destino(cfg):
    base = (cfg.get('base_url') or '').strip()
    if not servidor_de(base):
        raise ErroIA('Configure um endereço (base_url) começando com http:// ou https://.')
    if cfg.get('chave') and urlparse(base).scheme == 'http' and not eh_local(base):
        raise ErroIA('A chave não é enviada por http (sem criptografia) para fora da rede local. Use o endereço https://.')


def _requisicao(url, corpo, cabecalhos, tempo, chave='', agente='WTeX'):
    dados = None if corpo is None else json.dumps(corpo).encode('utf-8')
    cab = dict({'User-Agent': agente}, **cabecalhos)
    if dados is not None:
        cab['Content-Type'] = 'application/json'
    req = urllib.request.Request(url, data=dados, headers=cab, method='GET' if dados is None else 'POST')
    abre = _ABRE_LOCAL if eh_local(url) else _ABRE
    try:
        with abre.open(req, timeout=tempo) as r:
            return json.loads(r.read().decode('utf-8', 'replace'))
    except ErroIA:
        raise
    except urllib.error.HTTPError as e:
        det = _limpa(e.read().decode('utf-8', 'replace'), chave)[:500]
        dica = {400: 'pedido recusado (confira o nome do modelo)', 401: 'chave recusada', 403: 'sem permissão (confira a chave e o plano)',
                404: 'não encontrado (confira o endereço e o nome do modelo)', 429: 'limite de uso atingido (espere um pouco ou confira o saldo)',
                500: 'erro interno do serviço', 503: 'serviço indisponível agora', 529: 'serviço sobrecarregado'}.get(e.code, 'erro')
        err = ErroIA('O serviço respondeu %d, %s: %s' % (e.code, dica, det))
        err.codigo, err.detalhe = e.code, det
        raise err
    except urllib.error.URLError as e:
        raise ErroIA('Não consegui falar com o serviço (%s). Para modelo local, confira se o programa dele está ligado e o endereço.' % getattr(e, 'reason', e))
    except TimeoutError:
        raise ErroIA('O modelo demorou mais de %d s para responder.' % tempo)
    except json.JSONDecodeError:
        raise ErroIA('A resposta do serviço veio em formato inesperado (o endereço está certo?).')
    except (OSError, ValueError) as e:
        raise ErroIA('Falha na comunicação: %s' % _limpa(str(e), chave))


def _cabecalhos(cfg):
    ch = cfg.get('chave') or ''
    if cfg.get('tipo') == 'anthropic':
        return {'x-api-key': ch, 'anthropic-version': '2023-06-01'}
    if cfg.get('tipo') == 'gemini':
        return {'x-goog-api-key': ch}          # no cabeçalho, nunca na URL
    return {'Authorization': 'Bearer ' + ch} if ch else {}


# ====================================================================== pedido ao modelo
def monta(cfg, sistema, mensagens):
    """(url, corpo) do pedido, no formato do provedor; mensagens = [{'role': 'user'|'assistant', 'content': str}]"""
    base = (cfg.get('base_url') or '').rstrip('/')
    modelo = (cfg.get('modelo') or '').strip()
    maxt = int(cfg.get('max_tokens') or 8192)
    temp = cfg.get('temperatura')
    temp = None if temp in (None, '') else float(temp)
    if cfg.get('tipo') == 'anthropic':
        corpo = {'model': modelo, 'max_tokens': maxt, 'system': sistema, 'messages': mensagens}
        if temp is not None:
            corpo['temperature'] = min(temp, 1.0)
        return base + '/v1/messages', corpo
    if cfg.get('tipo') == 'gemini':
        if modelo.startswith('models/'):
            modelo = modelo[7:]
        corpo = {'systemInstruction': {'parts': [{'text': sistema}]},
                 'contents': [{'role': 'model' if m['role'] == 'assistant' else 'user', 'parts': [{'text': m['content']}]} for m in mensagens],
                 'generationConfig': {'maxOutputTokens': maxt}}
        if temp is not None:
            corpo['generationConfig']['temperature'] = temp
        return base + '/models/' + quote(modelo, safe='') + ':generateContent', corpo
    corpo = {'model': modelo, 'max_tokens': maxt, 'messages': [{'role': 'system', 'content': sistema}] + mensagens, 'stream': False}
    if temp is not None:
        corpo['temperature'] = temp
    return base + '/chat/completions', corpo


def _extrai(cfg, r):
    """(texto, truncado) a partir da resposta do serviço"""
    tipo = cfg.get('tipo')
    try:
        if tipo == 'anthropic':
            if r.get('stop_reason') == 'refusal':
                raise ErroIA('O modelo recusou o pedido.')
            return ''.join(b.get('text', '') for b in r.get('content', []) if b.get('type') == 'text'), r.get('stop_reason') == 'max_tokens'
        if tipo == 'gemini':
            bloqueio = (r.get('promptFeedback') or {}).get('blockReason')
            if bloqueio:
                raise ErroIA('O Gemini bloqueou o pedido (%s).' % bloqueio)
            cand = (r.get('candidates') or [None])[0]
            if not cand:
                raise ErroIA('O Gemini não devolveu resposta: %s' % json.dumps(r)[:300])
            fim = cand.get('finishReason') or ''
            texto = ''.join(p.get('text', '') for p in (cand.get('content') or {}).get('parts', []) if not p.get('thought'))
            if fim not in ('', 'STOP', 'MAX_TOKENS', 'FINISH_REASON_UNSPECIFIED'):
                raise ErroIA('O Gemini interrompeu a resposta (%s).' % fim)
            if not texto and fim == 'MAX_TOKENS':
                raise ErroIA('O limite de tokens acabou antes da resposta (o modelo gasta parte dele “pensando”): aumente “Máx. tokens”.')
            return texto, fim == 'MAX_TOKENS'
        escolha = r['choices'][0]
        return escolha['message']['content'] or '', escolha.get('finish_reason') == 'length'
    except (KeyError, IndexError, TypeError, AttributeError):
        raise ErroIA('Resposta sem texto: %s' % json.dumps(r)[:300])


def chama_detalhado(cfg, sistema, mensagens, agente='WTeX'):
    """-> {'texto': str, 'truncado': bool}"""
    _confere_destino(cfg)
    if not (cfg.get('modelo') or '').strip():
        raise ErroIA('Escolha o nome do modelo.')
    if cfg.get('tipo') in ('anthropic', 'gemini') and not cfg.get('chave'):
        raise ErroIA('Falta a chave da API para este endereço (abra a Configuração da IA).')
    tempo = int(cfg.get('tempo_chamada') or 300)
    url, corpo = monta(cfg, sistema, mensagens)
    cab, ch = _cabecalhos(cfg), cfg.get('chave') or ''
    for _ in range(3):
        try:
            r = _requisicao(url, corpo, cab, tempo, ch, agente)
            break
        except ErroIA as e:          # modelos diferem nos parâmetros aceitos: ajusta e tenta de novo
            det = getattr(e, 'detalhe', '').lower()
            if getattr(e, 'codigo', 0) == 400 and 'max_completion_tokens' in det and 'max_tokens' in corpo and cfg.get('tipo') == 'openai':
                corpo['max_completion_tokens'] = corpo.pop('max_tokens')
            elif getattr(e, 'codigo', 0) == 400 and 'temperature' in det and ('temperature' in corpo or 'temperature' in corpo.get('generationConfig', {})):
                corpo.pop('temperature', None)
                corpo.get('generationConfig', {}).pop('temperature', None)
            else:
                raise
    else:
        raise ErroIA('O serviço continuou recusando os parâmetros do pedido.')
    texto, truncado = _extrai(cfg, r)
    texto = re.sub(r'<think>.*?</think>', '', texto, flags=re.S).strip()          # modelos que "pensam em voz alta"
    if not texto:
        raise ErroIA('O modelo respondeu vazio.')
    return {'texto': texto, 'truncado': bool(truncado)}


def lista_modelos(cfg, agente='WTeX'):
    _confere_destino(cfg)
    base = (cfg.get('base_url') or '').rstrip('/')
    cab, ch = _cabecalhos(cfg), cfg.get('chave') or ''
    if cfg.get('tipo') == 'gemini':
        nomes, pagina = [], ''
        for _ in range(10):
            r = _requisicao(base + '/models?pageSize=1000' + ('&pageToken=' + quote(pagina) if pagina else ''), None, cab, 20, ch, agente)
            nomes += [m.get('name', '').replace('models/', '', 1) for m in r.get('models', []) if 'generateContent' in m.get('supportedGenerationMethods', [])]
            pagina = r.get('nextPageToken') or ''
            if not pagina:
                break
        return sorted(n for n in nomes if n)
    r = _requisicao(base + ('/v1/models?limit=100' if cfg.get('tipo') == 'anthropic' else '/models'), None, cab, 20, ch, agente)
    try:
        return sorted(m.get('id', '') for m in r.get('data', []) if m.get('id'))
    except (AttributeError, TypeError):
        raise ErroIA('A lista de modelos veio em formato inesperado.')


# ====================================================================== guarda das rotas locais
def pedido_do_proprio_wtex(cabecalhos, porta):
    """as rotas de IA só aceitam a página do próprio WTeX: um site aberto no navegador não pode usar nem reconfigurar a IA"""
    validos = {'127.0.0.1:%d' % porta, 'localhost:%d' % porta, '[::1]:%d' % porta}
    if (cabecalhos.get('Host') or '').lower() not in validos:          # DNS rebinding
        return False
    origem = cabecalhos.get('Origin')
    if origem is not None and origem.lower() not in {'http://' + v for v in validos}:
        return False
    if (cabecalhos.get('Sec-Fetch-Site') or 'same-origin') not in ('same-origin', 'none'):
        return False
    return (cabecalhos.get('Content-Type') or '').split(';')[0].strip().lower() == 'application/json'
