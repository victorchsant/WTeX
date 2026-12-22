# -*- coding: utf-8 -*-
"""Busca e download de referências: título, DOI ou número do arXiv.

Só roda quando a pessoa pede. Fontes: arXiv (export.arxiv.org), Crossref (dados de um DOI ou de um título) e OpenAlex
(cópia de acesso aberto). Só baixa o que está disponível de graça; sem isso, devolve o DOI para a pessoa acessar.
Nada da pessoa vai nos pedidos além do que ela digitou; a identificação é genérica."""
import difflib, ipaddress, json, os, re, socket, subprocess, unicodedata, urllib.parse, urllib.request, uuid
import xml.etree.ElementTree as ET
from pathlib import Path

AGENTE = 'TexAnalyst/0.1 (busca de referencias)'
TESTE = os.environ.get('TEXANALYST_REFS_TESTE') == '1'          # testes: servidor falso em http://127.0.0.1
ARXIV = os.environ.get('TEXANALYST_REFS_ARXIV') or 'https://export.arxiv.org/api/query'
ARXIV_PDF = os.environ.get('TEXANALYST_REFS_ARXIV_PDF') or 'https://arxiv.org/pdf/'
CROSSREF = os.environ.get('TEXANALYST_REFS_CROSSREF') or 'https://api.crossref.org/works'
OPENALEX = os.environ.get('TEXANALYST_REFS_OPENALEX') or 'https://api.openalex.org/works'
LIMITE = 80 * 1024 * 1024          # maior PDF aceito
RE_DOI = re.compile(r'10\.\d{4,9}/[^\s"<>]+', re.I)
RE_ARXIV = re.compile(r'(?:arxiv[:\s./]*(?:org/(?:abs|pdf)/)?\s*)?\b(\d{4}\.\d{4,5})(v\d+)?\b', re.I)
RE_ARXIV_VELHO = re.compile(r'\b([a-z-]+(?:\.[A-Z]{2})?/\d{7})(v\d+)?\b', re.I)
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
_guardados = {}          # chave -> resultado: o download usa só endereços que o próprio programa achou


def identifica(q):
    """('doi', x) | ('arxiv', x) | ('titulo', x)"""
    q = ' '.join((q or '').split())
    d = RE_DOI.search(q)
    if d:
        doi = d.group(0).rstrip('.,;)]}')
        a = re.match(r'10\.48550/arxiv\.(.+)', doi, re.I)          # DOI do próprio arXiv
        return ('arxiv', a.group(1)) if a else ('doi', doi)
    m = RE_ARXIV.search(q)
    if m and (re.search('arxiv', q, re.I) or q == m.group(0).strip()):
        return ('arxiv', m.group(1) + (m.group(2) or ''))
    m = RE_ARXIV_VELHO.search(q)
    if m and (re.search('arxiv', q, re.I) or q == m.group(0)):
        return ('arxiv', m.group(1) + (m.group(2) or ''))
    return ('titulo', q)


def normaliza(t):
    t = unicodedata.normalize('NFKD', t or '').encode('ascii', 'ignore').decode().lower()
    return ' '.join(re.findall(r'[a-z0-9]+', t))


def parecido(a, b):
    a, b = normaliza(a), normaliza(b)
    return difflib.SequenceMatcher(None, a, b).ratio() if a and b else 0.0


def _abre(url, aceita='*/*', tempo=25):
    req = urllib.request.Request(url, headers={'User-Agent': AGENTE, 'Accept': aceita})
    return urllib.request.urlopen(req, timeout=tempo)


def _json(url):
    with _abre(url, 'application/json') as r:
        return json.loads(r.read(8 * 1024 * 1024).decode('utf-8'))


def _arxiv(params):
    with _abre(ARXIV + '?' + urllib.parse.urlencode(params)) as r:
        raiz = ET.fromstring(r.read(8 * 1024 * 1024))
    ns = {'a': 'http://www.w3.org/2005/Atom', 'x': 'http://arxiv.org/schemas/atom'}
    saida = []
    for e in raiz.findall('a:entry', ns):
        ident = (e.findtext('a:id', '', ns) or '')
        m = re.search(r'/abs/(.+)$', ident)
        if not m:
            continue
        aid = m.group(1)
        saida.append({'titulo': ' '.join((e.findtext('a:title', '', ns) or '').split()),
                      'autores': ', '.join((a.findtext('a:name', '', ns) or '').strip() for a in e.findall('a:author', ns)),
                      'ano': (e.findtext('a:published', '', ns) or '')[:4], 'arxiv': aid,
                      'doi': e.findtext('x:doi', '', ns) or '', 'pdfs': [ARXIV_PDF + aid], 'fonte': 'arXiv',
                      'nomes': [[p[-1], ' '.join(p[:-1])] for p in ((a.findtext('a:name', '', ns) or '').split() for a in e.findall('a:author', ns)) if p]})
    return saida


def _de_crossref(w):
    ano = ((w.get('issued') or {}).get('date-parts') or [[None]])[0][0]
    return {'titulo': ' '.join((w.get('title') or [''])[0].split()), 'arxiv': '', 'doi': w.get('DOI') or '', 'ano': str(ano or ''),
            'autores': ', '.join(' '.join(x for x in (a.get('given'), a.get('family')) if x) for a in w.get('author') or []),
            'revista': (w.get('container-title') or [''])[0], 'pdfs': [], 'fonte': 'Crossref',
            'volume': w.get('volume') or '', 'numero': w.get('issue') or '', 'paginas': w.get('page') or '',
            'nomes': [[a['family'], a.get('given') or ''] for a in w.get('author') or [] if a.get('family')]}


def _abertos(doi):
    """endereços de PDF de acesso aberto que o OpenAlex conhece para este DOI"""
    try:
        w = _json(OPENALEX + '/https://doi.org/' + urllib.parse.quote(doi, safe='/'))
    except Exception:
        return []
    locais = [w.get('best_oa_location')] + (w.get('locations') or [])
    urls = []
    for loc in locais:
        if not loc:
            continue
        m = re.search(r'arxiv\.org/(?:abs|pdf)/([^?#]+?)(?:\.pdf)?$', (loc.get('landing_page_url') or '') + '', re.I)
        if m:
            urls.append(ARXIV_PDF + m.group(1))
        if loc.get('pdf_url') and loc.get('is_oa', True):
            urls.append(loc['pdf_url'])
    return list(dict.fromkeys(urls))


def buscar(consulta):
    """(resultados em ordem, avisos). Cada resultado ganha 'chave' (para baixar), 'parecido' e 'exato'."""
    tipo, valor = identifica(consulta)
    res, avisos = [], []
    if not valor:
        return res, ['Escreva o título, o DOI ou o número do arXiv.']

    def tenta(nome, fn):
        try:
            res.extend(fn())
        except Exception as e:          # noqa: BLE001  (sem internet, serviço fora do ar)
            avisos.append('O %s não conhece esse endereço (não achado).' % nome if getattr(e, 'code', 0) == 404 else '%s não respondeu (%s).' % (nome, type(e).__name__))
    if tipo == 'arxiv':
        tenta('arXiv', lambda: _arxiv({'id_list': valor}))
    elif tipo == 'doi':
        tenta('Crossref', lambda: [_de_crossref(_json(CROSSREF + '/' + urllib.parse.quote(valor, safe='/'))['message'])])
        if not res:          # DOI que o Crossref não conhece: ainda dá para tentar a cópia aberta e mostrar o endereço
            res.append({'titulo': '', 'autores': '', 'ano': '', 'arxiv': '', 'doi': valor, 'pdfs': [], 'fonte': 'DOI'})
        res[0]['doi'] = res[0]['doi'] or valor
    else:
        limpo = ' '.join(re.findall(r'\w+', valor))
        tenta('arXiv', lambda: _arxiv({'search_query': 'ti:"%s"' % limpo, 'max_results': 5}))
        tenta('Crossref', lambda: [_de_crossref(w) for w in _json(CROSSREF + '?' + urllib.parse.urlencode({'query.bibliographic': valor, 'rows': 5}))['message']['items']])
    juntos = []          # o mesmo trabalho nas duas fontes vira um só
    for r in res:
        igual = next((x for x in juntos if (r['doi'] and x['doi'].lower() == r['doi'].lower()) or (parecido(x['titulo'], r['titulo']) > 0.95 and (not x['ano'] or not r['ano'] or abs(int(x['ano']) - int(r['ano'])) <= 3))), None)
        if igual:
            igual['doi'] = igual['doi'] or r['doi']
            for campo in ('revista', 'volume', 'numero', 'paginas', 'nomes'):          # o que só uma das fontes sabe
                igual[campo] = igual.get(campo) or r.get(campo, '')
            if r['fonte'] == 'Crossref' and r.get('volume'):          # publicado numa revista: vale o ano e os nomes de lá
                igual['ano'] = r['ano'] or igual['ano']; igual['nomes'] = r['nomes'] or igual['nomes']
            igual['pdfs'] = igual['pdfs'] + [u for u in r['pdfs'] if u not in igual['pdfs']]
        else:
            juntos.append(r)
    for r in juntos:
        if tipo == 'titulo':
            # a consulta pode ser a linha inteira de uma bibliografia: conta também o título que aparece dentro dela
            dentro = len(normaliza(r['titulo'])) > 20 and normaliza(r['titulo']) in normaliza(valor) and len(normaliza(valor)) > len(normaliza(r['titulo'])) + 15
            r['parecido'] = 0.99 if dentro else round(parecido(valor, r['titulo']), 3)
        else:
            r['parecido'] = 1.0
        r['exato'] = r['parecido'] >= 0.98          # só começa a baixar sozinho quando o título é o mesmo (um parecido pode ser outro artigo)
        if r['fonte'] == 'DOI':
            r['exato'] = False          # o DOI não foi encontrado: a janela abre a pesquisa no Google
    juntos.sort(key=lambda r: (-r['parecido'], not r['pdfs']))
    for r in juntos[:6]:
        r['chave'] = uuid.uuid4().hex
        _guardados[r['chave']] = r
    while len(_guardados) > 300:
        _guardados.pop(next(iter(_guardados)))
    return juntos[:6], avisos


def _url_permitida(url):
    """só https para um endereço da internet (nada de rede local)"""
    u = urllib.parse.urlparse(url)
    if TESTE and u.hostname == '127.0.0.1':
        return True
    if u.scheme != 'https' or not u.hostname:
        return False
    try:
        ips = {i[4][0] for i in socket.getaddrinfo(u.hostname, 443)}
    except OSError:
        return False
    return all(ipaddress.ip_address(i.split('%')[0]).is_global for i in ips)


class _Redireciona(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if newurl.startswith('http://') and not TESTE:
            newurl = 'https://' + newurl[7:]
        if not _url_permitida(newurl):
            return None
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _baixa_pdf(url, destino):
    if not _url_permitida(url):
        return False
    abre = urllib.request.build_opener(_Redireciona, urllib.request.HTTPCookieProcessor())
    req = urllib.request.Request(url, headers={'User-Agent': AGENTE, 'Accept': 'application/pdf'})
    parcial = destino.with_suffix('.parcial')
    try:
        with abre.open(req, timeout=60) as r, open(parcial, 'wb') as f:
            inicio = r.read(1024)
            if b'%PDF' not in inicio:          # página de login, captcha, erro…: não é o artigo
                return False
            total = len(inicio); f.write(inicio)
            while True:
                pedaco = r.read(1 << 16)
                if not pedaco:
                    break
                total += len(pedaco)
                if total > LIMITE:
                    return False
                f.write(pedaco)
        parcial.replace(destino)
        return True
    except Exception:          # noqa: BLE001
        return False
    finally:
        parcial.unlink(missing_ok=True)


def nome_arquivo(r):
    base = r.get('titulo') or r.get('arxiv') or r.get('doi') or 'referencia'
    base = re.sub(r'[<>:"/\\|?*\x00-\x1f]+', ' ', re.sub(r'\$|\\[a-zA-Z]+|[{}]', ' ', base))
    return ' '.join(base.split())[:110].strip(' .') or 'referencia'


def baixar(chave, pasta):
    """(caminho ou None, resultado). Nunca sobrescreve um arquivo."""
    r = _guardados.get(chave)
    if not r:
        raise ValueError('Essa busca expirou: procure de novo.')
    urls = list(r['pdfs'])
    if r.get('doi'):
        urls += [u for u in _abertos(r['doi']) if u not in urls]
    if not urls:
        return None, r
    pasta = Path(pasta)
    pasta.mkdir(parents=True, exist_ok=True)
    nome, destino, n = nome_arquivo(r), None, 1
    destino = pasta / (nome + '.pdf')
    while destino.exists():
        n += 1
        destino = pasta / ('%s (%d).pdf' % (nome, n))
    for u in urls:
        if _baixa_pdf(u, destino):
            return destino, r
    return None, r


def cruzamento(artigos, max_externas=60):
    """quem cita quem entre os artigos dados, e as obras de fora citadas por 2 ou mais deles.
    `artigos`: [{id, titulo, nome, ano, autor, caminho}] -> (nós, setas, resumo) no formato dos diagramas"""
    nos, setas, sem_lista = [], [], []
    titulo = {a['id']: normaliza(a['titulo'] or a['nome']) for a in artigos}
    externas = []          # {'chave', 'item', 'quem': set()}
    feitas = set()
    for a in artigos:
        try:
            itens = bibliografia_guardada(a['caminho'])
        except Exception:          # noqa: BLE001  (PDF sem texto, apagado…)
            itens = []
        if not itens:
            sem_lista.append(a['titulo'] or a['nome'])
        for i in itens:
            tudo = normaliza(i['texto'] + ' ' + i['consulta'])
            alvo = next((b for b, t in titulo.items() if b != a['id'] and len(t) > 18 and t in tudo), None)
            if alvo is not None:
                feitas.add((a['id'], alvo))
                continue
            doi = identifica(i['url'] or i['consulta'])
            chave = doi[1].lower() if doi[0] != 'titulo' else normaliza(i['consulta'])
            if len(chave) < 8:
                continue
            x = next((e for e in externas if e['chave'] == chave or (doi[0] == 'titulo' and len(chave) > 30 and difflib.SequenceMatcher(None, e['chave'], chave).ratio() > 0.93)), None)
            if x is None:
                x = {'chave': chave, 'item': i, 'quem': set()}
                externas.append(x)
            x['quem'].add(a['id'])
    for a in artigos:
        nos.append({'id': 'p%d' % a['id'], 'artigo': a['id'], 'x': 0, 'y': 0,
                    'nota': (a['titulo'] or a['nome'])[:200] + (' (%s)' % a['ano'] if a.get('ano') else '')})
    comuns = sorted((e for e in externas if len(e['quem']) > 1), key=lambda e: -len(e['quem']))[:max_externas]
    for k, e in enumerate(comuns):
        nid = 'r%d' % k
        nos.append({'id': nid, 'referencia': e['item']['consulta'], 'url': e['item']['url'], 'x': 0, 'y': 0, 'nota': e['item']['texto'][:220]})
        feitas.update((q, nid) for q in e['quem'])
    for n, (de, para) in enumerate(sorted(feitas, key=str)):
        setas.append({'id': 'a%d' % (n + 1), 'de': 'p%d' % de, 'para': para if isinstance(para, str) else 'p%d' % para, 'tipo': 'usa', 'rotulo': 'citado por'})
    entre = sum(1 for _, para in feitas if not isinstance(para, str))
    return nos, setas, {'artigos': len(artigos), 'entre': entre, 'comuns': len(comuns), 'sem_lista': sem_lista}


def endereco_google(consulta):
    """pesquisa no Google pelo título (entre aspas) ou pelo DOI"""
    tipo, v = identifica(consulta)
    q = '"%s" doi' % v if tipo == 'doi' else 'arXiv %s' % v if tipo == 'arxiv' else '"%s" doi' % v.replace('"', ' ') if len(v) <= 160 else v[:300] + ' doi'
    return 'https://www.google.com/search?' + urllib.parse.urlencode({'q': q})


def abre_google(consulta):
    """abre a pesquisa no navegador padrão do computador (funciona também dentro da janela do programa)"""
    url = endereco_google(consulta)
    if not TESTE:
        import webbrowser
        webbrowser.open(url)
    return url


# ------------------------------------------------------------------ bibliografia de um artigo
def _texto_do_pdf(caminho):
    try:
        r = subprocess.run(['pdftotext', '-enc', 'UTF-8', str(caminho), '-'], capture_output=True, timeout=60, creationflags=SEM_JANELA)
        if r.returncode == 0 and r.stdout.strip():
            return r.stdout.decode('utf-8', 'replace')
    except Exception:          # noqa: BLE001
        pass
    import pdfplumber
    with pdfplumber.open(caminho) as d:
        return '\n'.join((p.extract_text() or '') for p in d.pages)


def bibliografia(caminho):
    """itens da lista de referências do PDF: [{'n', 'texto', 'consulta'}]"""
    do_codigo = Path(caminho).with_suffix('.bib.json')          # artigo vindo do .tex: a lista exata
    if do_codigo.is_file():
        return json.loads(do_codigo.read_text(encoding='utf-8'))
    t = _texto_do_pdf(caminho).replace('\r', '')
    cab = list(re.finditer(r'^\s*(?:\d+\.?\s+)?(References|REFERENCES|Bibliography|BIBLIOGRAPHY|Referências|REFERÊNCIAS|Referências Bibliográficas|Bibliografia)\s*$', t, re.M))
    if not cab:
        return []
    corpo = re.sub(r'-\n+(?=[a-zà-ü])', '', t[cab[-1].end():])
    marcas = list(re.finditer(r'(?:^[ \t\f]*|(?<=\.)[ \t]+)\[([A-Za-z+]{0,6}\d{0,4}[a-z]?)\](?=\s*[A-ZÀ-Ü“"‘,;—–_])', corpo, re.M)) or list(re.finditer(r'^\s*(\d{1,3})\.\s+(?=[A-ZÀ-Ü])', corpo, re.M))
    itens = []
    for i, m in enumerate(marcas[:400]):
        fim = marcas[i + 1].start() if i + 1 < len(marcas) else min(len(corpo), m.end() + 500)
        texto = ' '.join(l.strip() for l in corpo[m.end():fim].split('\n') if l.strip() and not l.strip().isdigit()).lstrip(' ,;—–_-')[:500]
        if len(texto) < 15:
            continue
        ident = identifica(texto)
        url = 'https://doi.org/' + ident[1] if ident[0] == 'doi' else 'https://arxiv.org/abs/' + ident[1] if ident[0] == 'arxiv' else ''
        if not url:
            w = re.search(r'https?://[^\s<>"]+', texto)
            url = w.group(0).rstrip('.,;)]') if w else ''
        itens.append({'n': m.group(1), 'texto': texto, 'url': url, 'consulta': ('arXiv:' + ident[1] if ident[0] == 'arxiv' else ident[1]) if ident[0] != 'titulo' else titulo_da_referencia(texto)})
    return itens


_bib = {}          # (caminho, data do arquivo) -> itens


def bibliografia_guardada(caminho):
    chave = (str(caminho), os.path.getmtime(caminho))
    if chave not in _bib:
        _bib[chave] = bibliografia(caminho)
        while len(_bib) > 40:
            _bib.pop(next(iter(_bib)))
    return _bib[chave]


def citacoes(caminho, pagina):
    """lugares da página onde há uma citação [n] de um item da bibliografia (ou o próprio item): [{'n', 'box': [x0, topo, x1, base]}] em pontos"""
    itens = {i['n']: i for i in bibliografia_guardada(caminho)}
    if not itens:
        return []
    import pdfplumber
    saida = []
    with pdfplumber.open(caminho) as d:
        if not 1 <= pagina <= len(d.pages):
            return []
        for linha in d.pages[pagina - 1].extract_text_lines(return_chars=True, strip=True, x_tolerance=1.5):
            texto, chars, ant = '', [], None
            for c in linha['chars']:
                if not c['text'].strip():
                    continue
                if ant is not None and c['x0'] - ant['x1'] > 1.5:
                    texto += ' '; chars.append(None)
                texto += c['text'][0]; chars.append(c); ant = c

            def caixa(ini, fim):
                cs = [c for c in chars[ini:fim] if c]
                return [round(min(c['x0'] for c in cs), 1), round(min(c['top'] for c in cs), 1), round(max(c['x1'] for c in cs), 1), round(max(c['bottom'] for c in cs), 1)] if cs else None
            num = re.match(r'(\d{1,3})\.\s', texto)          # bibliografia no estilo "12. Autor, …"
            if num and num.group(1) in itens and normaliza(itens[num.group(1)]['texto'])[:12] in normaliza(texto):
                saida.append({'n': num.group(1), 'box': caixa(0, len(texto))})
            for m in re.finditer(r'\[([^\[\]]{1,60})\]', texto):
                if m.start() == 0 and m.group(1) in itens and len(texto) > m.end() + 15 and normaliza(itens[m.group(1)]['texto'])[:12] in normaliza(texto):
                    saida.append({'n': m.group(1), 'box': caixa(0, len(texto))})          # a própria entrada da lista
                    continue
                for p in re.finditer(r'[^,;]+', m.group(1)):          # [3, 7]: cada número é clicável; [3, Lemma 2]: só o 3
                    n = p.group(0).strip()
                    if n in itens:
                        ini = m.start(1) + p.start() + (len(p.group(0)) - len(p.group(0).lstrip()))
                        b = caixa(ini, ini + len(n))
                        if b:
                            saida.append({'n': n, 'box': b})
    return saida


def titulo_da_referencia(texto):
    """palpite do título numa linha de bibliografia; sem palpite, a linha inteira"""
    m = re.search(r'[“"‘«]([^”"’»]{15,})[”"’»]', texto)
    if m:
        return m.group(1).strip(' ,.')
    # tira a lista de autores do começo ("A. Sobrenome, B. Outro and C. Mais, ")
    autor = r"(?:(?:[A-ZÀ-Ü][a-z]?\.[\s~-]*)+(?:(?:van|von|de|der|den|du|da)\s+)*[A-ZÀ-Ü][^\s,.]+(?:\s+[A-ZÀ-Ü][^\s,.]+)?)"
    sem = re.sub(r"^(?:%s(?:\s*,\s*|\s+(?:and|e|et|y|&)\s+|\s*:\s*))+" % autor, '', texto)
    if sem != texto:
        m = re.match(r"(.+?)(?=,\s+(?:[A-ZÀ-Ü][\w.]*\.\s|preprint|to appear|[A-ZÀ-Ü][a-zà-ü.]+(?:\s+[A-ZÀ-Ü][\w.]+)*\s+\d)|\.\s+[A-ZÀ-Ü]|\s*\(\d{4}\)|$)", sem)
        if m and len(m.group(1).split()) >= 3:
            return m.group(1).strip(' ,.')
        return texto
    partes = [p.strip() for p in re.split(r'(?<![A-Z])(?<!\b[A-Z][a-z])\.\s+|,\s+(?=[A-ZÀ-Ü][a-zà-ü]+\s+[a-zà-ü])', texto) if p.strip()]
    longas = [p for p in partes if len(p.split()) >= 4 and not re.match(r'^(and|in|vol|pp)\b', p, re.I)]
    return longas[0].strip(' ,.') if longas else texto
