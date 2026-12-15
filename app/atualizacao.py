"""WTeX — "Buscar atualização": consulta a última versão publicada no GitHub. Só roda quando a pessoa clica.

Não envia nada do computador nem dos documentos (vai só o endereço público do projeto, com o nome genérico "WTeX") e não baixa
nem instala nada: apenas diz se há versão nova e dá o endereço da página. O que vem de fora é tratado como texto.
WTEX_API_GITHUB troca o endereço da consulta (usado nos testes, com um servidor falso no próprio computador)."""
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request

API = 'https://api.github.com'
LIMITE = 1_000_000          # bytes lidos, no máximo


def projeto_do_endereco(endereco):
    """('dono', 'nome') de um endereço https://github.com/dono/nome; None se não for um endereço desses"""
    m = re.fullmatch(r'https://github\.com/([A-Za-z0-9](?:[A-Za-z0-9-]{0,38}))/([A-Za-z0-9_.-]{1,100}?)(?:\.git)?/?', (endereco or '').strip())
    if not m or m.group(2) in ('.', '..'):
        return None
    return m.group(1), m.group(2)


def numeros(versao):
    """'v1.2.0 (beta)' -> (1, 2); zeros no fim não contam; None se não houver número"""
    m = re.search(r'\d+(?:\.\d+)*', str(versao or ''))
    if not m:
        return None
    n = [int(x) for x in m.group(0).split('.')]
    while len(n) > 1 and n[-1] == 0:
        n.pop()
    return tuple(n)


class _MesmoServidor(urllib.request.HTTPRedirectHandler):
    """o GitHub redireciona projetos renomeados; só segue se continuar no mesmo servidor"""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        a, b = urllib.parse.urlsplit(req.full_url), urllib.parse.urlsplit(newurl)
        if (a.scheme, a.netloc) != (b.scheme, b.netloc):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _pede(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'WTeX', 'Accept': 'application/vnd.github+json'})
    with urllib.request.build_opener(_MesmoServidor).open(req, timeout=15) as r:
        return json.loads(r.read(LIMITE).decode('utf-8', 'replace'))


def verifica(info):
    """info = sobre.json. Devolve {estado, mensagem, versao_atual, [versao_publicada, data, notas, pagina]}"""
    atual = str(info.get('versao') or '')
    base = {'versao_atual': atual}

    def fim(estado, mensagem, **mais):
        return dict(base, estado=estado, mensagem=mensagem, **mais)
    endereco = str(info.get('repositorio') or '').strip()
    if not endereco:
        return fim('sem_repositorio', 'O WTeX ainda não foi publicado: não há onde procurar versões novas. Quando houver, o endereço aparece aqui.')
    proj = projeto_do_endereco(endereco)
    if not proj:
        return fim('endereco_invalido', 'O endereço do repositório em app/sobre.json não é do tipo https://github.com/dono/projeto.')
    pagina_do_projeto = 'https://github.com/%s/%s' % proj
    api = (os.environ.get('WTEX_API_GITHUB') or API).rstrip('/')
    try:
        d = _pede('%s/repos/%s/%s/releases/latest' % ((api,) + proj))
    except urllib.error.HTTPError as e:
        if e.code == 404:
            return fim('sem_versao', 'Não há nenhuma versão publicada nesse endereço (ou o projeto não é público).', pagina=pagina_do_projeto)
        if e.code in (403, 429):
            return fim('limite', 'O GitHub recusou a consulta por excesso de pedidos. Tente de novo mais tarde.')
        return fim('erro', 'O GitHub respondeu com o erro %d.' % e.code)
    except (urllib.error.URLError, TimeoutError, OSError):
        return fim('sem_internet', 'Não consegui falar com o GitHub. Confira a internet e tente de novo.')
    except ValueError:
        return fim('erro', 'A resposta do GitHub não pôde ser lida.')
    if not isinstance(d, dict):
        return fim('erro', 'A resposta do GitHub não pôde ser lida.')
    publicada = str(d.get('tag_name') or d.get('name') or '')[:60]
    a, p = numeros(atual), numeros(publicada)
    if not p:
        return fim('erro', 'Não entendi o número da versão publicada (%s).' % (publicada or 'vazio'), pagina=pagina_do_projeto)
    pagina = str(d.get('html_url') or '')
    if not pagina.lower().startswith(pagina_do_projeto.lower() + '/'):          # só o endereço do próprio projeto vira link
        pagina = pagina_do_projeto + '/releases'
    mais = {'versao_publicada': publicada, 'data': str(d.get('published_at') or '')[:10], 'notas': str(d.get('body') or '')[:4000], 'pagina': pagina}
    if a is None or p > a:
        return fim('nova', 'Há uma versão mais nova: %s.' % publicada, **mais)
    if p == a:
        return fim('atual', 'Você está com a versão mais recente.', **mais)
    return fim('local_mais_nova', 'A sua versão é mais nova que a última publicada (%s).' % publicada, **mais)
