"""Leitura dos PDFs: enunciados pela camada de texto, recortes, equações destacadas e reconstrução com OCR."""
import re, subprocess, uuid, unicodedata
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)      # programas de linha de comando (pdftoppm, MiKTeX) não abrem a janela preta do prompt
from pathlib import Path
import importlib


class _Preguicoso:
    """importa a biblioteca só quando algo dela é usado: o servidor abre ~0,5 s mais rápido (cv2, numpy e pdfplumber são pesados)"""
    def __init__(self, nome): self._n = nome; self._m = None
    def __getattr__(self, k):
        if self._m is None: self._m = importlib.import_module(self._n)
        return getattr(self._m, k)


cv2 = _Preguicoso('cv2')
np = _Preguicoso('numpy')
pdfplumber = _Preguicoso('pdfplumber')
from db import DADOS

TIPOS = {
    'theorem': 'teo', 'lemma': 'lema', 'proposition': 'prop', 'corollary': 'coro', 'definition': 'def',
    'remark': 'obs', 'example': 'ex', 'assumption': 'hip', 'conjecture': 'conj', 'claim': 'afirm',
    'notation': 'not', 'hypothesis': 'hip', 'condition': 'cond', 'problem': 'prob',
    # rótulos em português (chaves sem acento: ver tipo_de)
    'teorema': 'teo', 'lema': 'lema', 'proposicao': 'prop', 'corolario': 'coro', 'definicao': 'def', 'observacao': 'obs', 'exemplo': 'ex', 'hipotese': 'hip',
    'conjectura': 'conj', 'afirmacao': 'afirm', 'notacao': 'not', 'condicao': 'cond', 'problema': 'prob',
}
PALAVRAS = ('Theorem|Lemma|Proposition|Corollary|Definition|Remark|Example|Assumption|Conjecture|Claim|Notation|Hypothesis|Condition|Problem'
            '|Teorema|Lema|Proposi[çc][ãa]o|Corol[áa]rio|Defini[çc][ãa]o|Observa[çc][ãa]o|Exemplo|Hip[óo]tese|Conjectura|Afirma[çc][ãa]o|Nota[çc][ãa]o|Condi[çc][ãa]o|Problema')


def tipo_de(palavra):
    """'Theorem', 'Teorema', 'DEFINIÇÃO'… -> código do tipo"""
    return TIPOS[''.join(c for c in unicodedata.normalize('NFD', palavra.lower()) if not unicodedata.combining(c))]

CAB = re.compile(r'^(' + PALAVRAS + r')(?![a-z])\s*([0-9]+(?:\.[0-9]+)*[a-z]?)?', re.I)
CAB_TUDO = re.compile(r'^(' + PALAVRAS + r')(?![a-z])\s*([0-9]+(?:\.[0-9]+)*[a-z]?)?\s*[.:]?\s*(?:\(([^)]{1,90})\)\s*[.:]?)?\s*', re.I)
CAB_FORTE = re.compile(r'^(' + PALAVRAS + r')\s*[0-9]+(?:\.[0-9]+)*[a-z]?\s*[.:]', re.I)
# em português "Prova"/"Demonstração" só contam como início de prova se vierem com ponto, dois-pontos ou "do/da …" (senão "Prova disso é…" contaria)
_PROVA_PT = r'(?:Demonstra[çc][ãa]o|Prova)'
PROVA = re.compile(r'^(?:Proof(?![a-z])|' + _PROVA_PT + r'(?=\s*[.:(]|\s+(?:do|da|de|dos|das)\s+(?:' + PALAVRAS + r')))', re.I)
PROVA_DE = re.compile(r'^(?:Proof of|' + _PROVA_PT + r'\s+(?:do|da|de))\s+(' + PALAVRAS + r')\s*([0-9]+(?:\.[0-9]+)*[a-z]?)', re.I)
SECAO = re.compile(r'^([0-9]+(\.[0-9]+)*\.?\s*[A-Z])')
FONTES_MATEMATICAS = ('cmmi', 'cmsy', 'cmex', 'msbm', 'msam', 'mathitalic', 'mathsymbols', 'mathextension', 'mtmi', 'mtsyn', 'symbol', 'stix')
XTOL = 1.5


def _negrito(fn):
    f = (fn or '').lower()
    return any(k in f for k in ('bold', 'bx', 'demi', 'semibold', 'medi', '-bd', 'heavy', 'cmb', 'sfbx', 'cmssbx', 'ptmb'))


def _italico(fn):
    f = (fn or '').lower()
    return any(k in f for k in ('ital', 'cmti', 'cmsl', 'oblique', 'slanted', 'sfti', 'sfsl', '-it'))


def _matematica(c):
    return any(k in c['fontname'].lower() for k in FONTES_MATEMATICAS) or c['text'].startswith('(cid')


def ler_img(caminho, flags=None):
    """cv2.imread não abre caminhos com acento no Windows: lê os bytes com numpy"""
    if flags is None:          # nunca como valor padrão do parâmetro: ele é calculado na partida e carregaria o cv2 (e o numpy) à toa
        flags = cv2.IMREAD_COLOR
    try:
        return cv2.imdecode(np.fromfile(str(caminho), dtype=np.uint8), flags)
    except Exception:
        return None


def grava_img(caminho, img):
    ok, buf = cv2.imencode('.png', img)
    buf.tofile(str(caminho))


def limpa(t):
    t = re.sub(r'\(cid:\d+\)', '', t)
    return re.sub(r'\s+', ' ', t).strip()


def info_pdf(caminho):
    with pdfplumber.open(caminho) as pdf:
        p = pdf.pages[0]
        return len(pdf.pages), float(p.width), float(p.height)


def _versalete(fn):
    f = (fn or '').lower()
    return any(k in f for k in ('csc', 'smallcap', 'small-cap', 'caps'))


def _base_fonte(fn):
    return re.sub(r'^[A-Z]{6}\+', '', fn or '')


def linhas_da_pagina(pag):
    out = []
    try:
        ls = pag.extract_text_lines(return_chars=True, strip=True, x_tolerance=XTOL)
    except Exception:
        return out
    for l in ls:
        cs = [c for c in (l.get('chars') or []) if c['text'].strip()]
        if not cs:
            continue
        f0 = _base_fonte(cs[0]['fontname'])
        resto = [_base_fonte(c['fontname']) for c in cs[10:40]] or [f0]
        dominante = max(set(resto), key=resto.count)
        out.append({'texto': l['text'], 'x0': l['x0'], 'x1': l['x1'], 'top': l['top'], 'bottom': l['bottom'],
                    'neg0': _negrito(cs[0]['fontname']), 'sc0': _versalete(cs[0]['fontname']), 'dif0': f0 != dominante,
                    'frac_it': sum(1 for c in cs if _italico(c['fontname'])) / len(cs),
                    'fm': sum(1 for c in cs if _matematica(c)) / len(cs)})
    return out


def _fecha(a):
    cab = CAB_TUDO.match(a['linhas'][0])
    corpo_ini = a['linhas'][0][cab.end():] if cab else a['linhas'][0]
    partes = [corpo_ini] + a['linhas'][1:]
    txt = ''
    for p in partes:
        p = p.strip()
        if not p:
            continue
        txt = (txt[:-1] + p) if txt.endswith('-') and p[:1].islower() else (txt + ' ' + p if txt else p)
    a['titulo'] = (cab.group(3) or '').strip() if cab else ''
    a['texto'] = limpa(txt)
    a['regioes'] = [{'pagina': pg, 'box': [round(v, 1) for v in b]} for pg, b in sorted(a['regs'].items())]
    a['pagina'] = a['regioes'][0]['pagina']
    a['prova'] = ''
    del a['linhas'], a['regs']
    return a


def _chave_cabecalho(l):
    return (re.sub(r'\d+', '#', re.sub(r'\s+', ' ', l['texto'].strip().lower())), round(l['top'] / 4))


def cabecalhos_repetidos(paginas_linhas):
    """linhas que se repetem em várias páginas na mesma altura (cabeçalho/rodapé/número de página)"""
    cont = {}
    for ls in paginas_linhas:
        for k in {_chave_cabecalho(l) for l in ls}:
            cont[k] = cont.get(k, 0) + 1
    minimo = max(3, int(0.2 * len(paginas_linhas)))
    return {k for k, v in cont.items() if v >= minimo}


def texto_de_regioes(pdf, regioes, fallback=''):
    """texto reconstruído pelos caracteres (índices/expoentes, matemática em $...$)"""
    import texto as _tx
    linhas = []
    for r in regioes:
        pag = pdf.pages[r['pagina'] - 1]
        try:
            linhas += [x['texto'] for x in _tx.reconstruir_regiao(pag.chars, float(pag.height), r['box'])]
        except Exception:
            return fallback
    txt = ''
    for l in linhas:
        l = l.strip()
        if not l:
            continue
        txt = (txt[:-1] + l) if txt.endswith('-') and l[:1].islower() else (txt + ' ' + l if txt else l)
    return re.sub(r'\s+', ' ', txt).strip() or fallback


def _expande(regs, ip, l):
    r = regs.setdefault(ip, [l['x0'], l['top'], l['x1'], l['bottom']])
    r[0] = min(r[0], l['x0']); r[1] = min(r[1], l['top']); r[2] = max(r[2], l['x1']); r[3] = max(r[3], l['bottom'])


def analisar(caminho, progresso=None):
    achados, atual, prova = [], None, None

    def fecha_prova():
        nonlocal prova
        if prova and prova['alvo'] is not None:
            prova['alvo']['_prova_linhas'] = prova['linhas']
            prova['alvo']['_prova_regs'] = [{'pagina': pg, 'box': [round(v, 1) for v in b]} for pg, b in sorted(prova['regs'].items())]
        prova = None

    with pdfplumber.open(caminho) as pdf:
        n = len(pdf.pages)
        todas = []
        for ip, pag in enumerate(pdf.pages, 1):
            if progresso:
                progresso(ip, n, 'lendo')
            todas.append(linhas_da_pagina(pag))
        rep = cabecalhos_repetidos(todas)
        for ip, pag in enumerate(pdf.pages, 1):
            if progresso:
                progresso(ip, n, 'analisando')
            H = float(pag.height)
            prev_b = None
            for l in todas[ip - 1]:
                if l['top'] < H * 0.05 or l['bottom'] > H * 0.95 or _chave_cabecalho(l) in rep:
                    continue
                t = l['texto']
                m = CAB.match(t)
                eh_cab = bool(m) and (l['neg0'] or l['sc0'] or (l['dif0'] and bool(CAB_FORTE.match(t))))
                eh_prova = bool(PROVA.match(t))
                eh_secao = bool(SECAO.match(t)) and l['neg0'] and not m
                lacuna = prev_b is not None and (l['top'] - prev_b) > 4.5
                prev_b = l['bottom']
                if eh_cab or eh_prova or eh_secao:
                    if atual:
                        achados.append(_fecha(atual)); atual = None
                    fecha_prova()
                    if eh_prova and achados:
                        alvo = achados[-1]
                        mp = PROVA_DE.match(t)
                        if mp:
                            alvo = next((x for x in reversed(achados) if x['tipo'] == tipo_de(mp.group(1)) and x['numero'] == mp.group(2)), alvo)
                        prova = {'alvo': alvo, 'linhas': [t], 'n': 0, 'regs': {ip: [l['x0'], l['top'], l['x1'], l['bottom']]}}
                    if eh_cab:
                        atual = {'tipo': tipo_de(m.group(1)), 'rotulo': m.group(1).capitalize(), 'numero': m.group(2) or '',
                                 'linhas': [t], 'regs': {ip: [l['x0'], l['top'], l['x1'], l['bottom']]}, 'it': [(l['frac_it'], len(t))]}
                    continue
                if prova and not atual:
                    prova['linhas'].append(t); prova['n'] += 1; _expande(prova['regs'], ip, l)
                    if t.rstrip().endswith(('\u220e', '\u25a1', '\u25a0', '\u25fb')) or prova['n'] > 500:
                        fecha_prova()
                    continue
                if not atual:
                    continue
                fim = False
                corpo = atual['it'][1:] or atual['it']
                corpo_it = sum(f * k for f, k in corpo) / (sum(k for f, k in corpo) or 1)
                texto_puro = l['fm'] < 0.3 and l['frac_it'] < 0.15 and len(t) > 25
                if corpo_it > 0.45 and len(atual['linhas']) >= 2:
                    fim = texto_puro                      # corpo em itálico: termina no primeiro texto romano
                elif lacuna and ip in atual['regs'] and l['fm'] < 0.3 and l['frac_it'] < 0.2 and t[:1].isupper():
                    fim = atual['linhas'][-1].rstrip().endswith(('.', ':', ';'))
                if len(atual['linhas']) > 120:
                    fim = True
                if fim:
                    achados.append(_fecha(atual)); atual = None
                    continue
                atual['linhas'].append(t); atual['it'].append((l['frac_it'], len(t)))
                _expande(atual['regs'], ip, l)
        if atual:
            achados.append(_fecha(atual))
        fecha_prova()
        # texto final: reconstruído pelos caracteres (a versão por linhas fica como reserva)
        for a in achados:
            a.pop('it', None)
            txt = texto_de_regioes(pdf, a['regioes'], a['texto'])
            cab = CAB_TUDO.match(txt)
            a['texto'] = txt[cab.end():].strip() if cab else txt
            a['prova'] = ''
            if a.get('_prova_regs'):
                a['prova'] = texto_de_regioes(pdf, a['_prova_regs'], limpa(' '.join(a.get('_prova_linhas', []))))[:8000]
            a.pop('_prova_regs', None); a.pop('_prova_linhas', None)
    return n, achados


# ------------------------------------------------------------------ imagens
def _pdftoppm(pdf, pg, dpi, box=None, saida=None, gray=True):
    saida = saida or (DADOS / 'tmp' / (uuid.uuid4().hex))
    cmd = ['pdftoppm', '-r', str(dpi), '-f', str(pg), '-l', str(pg), '-png', '-singlefile']
    if gray:
        cmd.append('-gray')
    if box:
        s = dpi / 72
        x0, t, x1, b = box
        cmd += ['-x', str(max(0, int(x0 * s))), '-y', str(max(0, int(t * s))), '-W', str(int((x1 - x0) * s) + 1), '-H', str(int((b - t) * s) + 1)]
    cmd += [str(pdf), str(saida)]
    subprocess.run(cmd, check=True, capture_output=True, creationflags=SEM_JANELA)
    return Path(str(saida) + '.png')


def pagina_png(pdf, paper_id, pg, dpi=110):
    destino = DADOS / 'paginas' / f'{paper_id}_{pg}_{dpi}'
    p = Path(str(destino) + '.png')
    if not p.exists():
        _pdftoppm(pdf, pg, dpi, saida=destino, gray=False)
    return p


def recorte_png(pdf, regioes, destino, dpi=130, pad=4):
    """junta (na vertical) o recorte de cada região do enunciado"""
    imgs = []
    for r in regioes:
        x0, t, x1, b = r['box']
        box = (x0 - pad, t - pad, x1 + pad, b + pad)
        p = _pdftoppm(pdf, r['pagina'], dpi, box=box, gray=False)
        imgs.append(ler_img(p, cv2.IMREAD_COLOR)); p.unlink(missing_ok=True)
    W = max(i.shape[1] for i in imgs)
    folha = np.full((sum(i.shape[0] + 6 for i in imgs), W, 3), 255, np.uint8)
    y = 0
    for i in imgs:
        folha[y:y + i.shape[0], :i.shape[1]] = i; y += i.shape[0] + 6
    grava_img(destino, folha)
    return destino


# ------------------------------------------------------------------ equações destacadas
def _bandas(img):
    tinta = img < 140
    linhas = tinta.sum(axis=1) > 0
    bs, ini = [], None
    for y, v in enumerate(linhas):
        if v and ini is None:
            ini = y
        if not v and ini is not None:
            bs.append([ini, y]); ini = None
    if ini is not None:
        bs.append([ini, len(linhas)])
    alt = np.median([b[1] - b[0] for b in bs]) if bs else 10
    fund = []
    for b in bs:
        if fund and b[0] - fund[-1][1] <= max(3, 0.28 * alt):
            fund[-1][1] = b[1]
        else:
            fund.append(b)
    return fund, tinta


def _tira_numero(tinta_banda, W):
    """se há um grupo estreito de tinta isolado à direita (número da equação), devolve a coluna final do corpo"""
    cols = np.where(tinta_banda.sum(axis=0) > 0)[0]
    if len(cols) == 0:
        return None
    x0, x1 = int(cols.min()), int(cols.max())
    ult_corpo = x1
    for i in range(len(cols) - 1, 0, -1):
        if cols[i] - cols[i - 1] > 0.05 * W:
            if x1 - cols[i] < 0.14 * W:
                ult_corpo = int(cols[i - 1])
            break
    return x0, ult_corpo


def equacoes(pdf, pg, box, chars_pagina, dpi=150):
    """equações destacadas dentro de box (pontos): lista de (x0,t,x1,b) em pontos"""
    p = _pdftoppm(pdf, pg, dpi, box=box)
    img = ler_img(p, cv2.IMREAD_GRAYSCALE); p.unlink(missing_ok=True)
    if img is None or img.size == 0:
        return []
    fund, tinta = _bandas(img)
    s = 72 / dpi
    W = img.shape[1]
    out = []
    for y0, y1 in fund:
        lim = _tira_numero(tinta[y0:y1], W)
        if lim is None:
            continue
        x0, x1 = lim
        top, bot = box[1] + y0 * s, box[1] + y1 * s
        dentro = [c for c in chars_pagina if c['top'] >= top - 2 and c['bottom'] <= bot + 2 and c['x0'] >= box[0] - 2 and c['x1'] <= box[2] + 2]
        if len(dentro) < 3:
            continue
        fm = sum(1 for c in dentro if _matematica(c)) / len(dentro)
        larg = (x1 - x0) * s
        regiao_larg = box[2] - box[0]
        alt = (y1 - y0) * s
        recuo = x0 * s > 0.05 * regiao_larg or abs((x0 + x1) / 2 * s - regiao_larg / 2) < 0.15 * regiao_larg
        if recuo and ((fm > 0.30 and larg < regiao_larg * 0.85) or (fm > 0.55 and alt > 14)):
            out.append((box[0] + x0 * s, top, box[0] + x1 * s, bot))
    return out


def _ocr_caixa(pdf, pg, caixa, ocr_latex, dpi=200):
    png = _pdftoppm(pdf, pg, dpi, box=(caixa[0] - 3, caixa[1] - 3, caixa[2] + 3, caixa[3] + 3))
    im = ler_img(png, cv2.IMREAD_COLOR); png.unlink(missing_ok=True)
    if im is None or im.size == 0:
        return None
    ok, buf = cv2.imencode('.png', im)
    return ocr_latex(buf.tobytes())


def _leitura_wtex():
    """o leitor de páginas do WTeX (geometria do PDF + várias leituras por fórmula), se ele estiver ao lado; senão None"""
    try:
        import ocr_pdf
        ocr_pdf._leitor()
        return ocr_pdf
    except Exception:          # noqa: BLE001
        return None


def _formato_enunciado(tex):
    """saída do WTeX (LaTeX com parágrafos) -> o formato guardado nos enunciados: texto corrido, equações destacadas em linha própria, sem escapes no texto"""
    partes = re.split(r'(\$[^$]*\$|\\\[.*?\\\])', tex, flags=re.S)
    tex = ''.join(p if i % 2 else re.sub(r'\\([%&#_])', r'\1', p) for i, p in enumerate(partes))
    tex = re.sub(r'\s+', ' ', tex).strip()
    return re.sub(r' ?(\\\[ .*? \\\]) ?', r'\n\1\n', tex).strip()


def reconstruir(pdf, regioes, ocr_latex, progresso=None):
    """texto do enunciado, com o MESMO leitor de páginas do WTeX: as equações saem primeiro pela geometria do PDF e, se preciso, por várias leituras de imagem
    conferidas com o texto. Sem o WTeX ao lado (ou se algo falhar), usa a leitura simples daqui. Devolve (texto, n_equações)."""
    O = _leitura_wtex()
    if O is None:
        return reconstruir_simples(pdf, regioes, ocr_latex, progresso)
    try:
        pedacos, n = [], 0
        for i, r in enumerate(regioes, 1):
            x0, t, x1, b = r['box']
            if progresso and len(regioes) > 1:
                progresso(f'trecho {i}/{len(regioes)}')
            res = O.ler_camada(Path(pdf), r['pagina'], (x0 - 1, t - 1, x1 + 1, b + 1), progresso=progresso)
            n += res['formulas']
            pedacos.append(res['tex'].strip())
    except Exception as e:          # noqa: BLE001
        print('OCR: o leitor do WTeX falhou, usando a leitura simples:', e)
        return reconstruir_simples(pdf, regioes, ocr_latex, progresso)
    txt = ''
    for p in pedacos:
        txt = (txt[:-1] + p) if txt.endswith('-') and p[:1].islower() else (txt + ' ' + p if txt else p)
    txt = _formato_enunciado(txt)
    cab = CAB_TUDO.match(txt)
    return (txt[cab.end():] if cab else txt).strip(), n


def formula_da_caixa(pdf, pg, box, ocr_latex):
    """uma fórmula numa caixa desenhada à mão (pontos): geometria do PDF; senão, várias leituras da imagem conferidas com o texto; sem o WTeX, uma leitura"""
    O = _leitura_wtex()
    if O is not None:
        try:
            chars, H = O.chars_da_pagina(Path(pdf), pg)
            from ocr_geom import latex_da_caixa
            g = latex_da_caixa(chars, O.regras_do_pdf(Path(pdf), pg), tuple(box), H)
            if g:
                return g
            x0, t, x1, b = box
            ref = ''.join(c['text'] for c in sorted((c for c in chars if x0 - 2 <= c['x0'] <= x1 and t - 2 <= c['top'] <= b), key=lambda c: (round(c['top']), c['x0'])))
            tex = O.latex_formula(O.recorta(O.renderiza(Path(pdf), pg, 200), 200, tuple(box), pad=3), ref, rapido=False)[0]
            if tex:
                return tex
        except Exception as e:          # noqa: BLE001
            print('OCR: o leitor do WTeX falhou nesta fórmula:', e)
    x0, t, x1, b = box
    return _ocr_caixa(pdf, pg, (x0 - 1, t - 1, x1 + 1, b + 1), ocr_latex, 150) or ''


def reconstruir_simples(pdf, regioes, ocr_latex, progresso=None):
    """leitura simples (uma por fórmula), usada se o WTeX não estiver ao lado: reconstruído pelos caracteres; equações destacadas e trechos com símbolos ilegíveis
    são lidos por OCR. Devolve (texto, n_leituras)."""
    import texto as _tx
    pedacos, n_ocr = [], 0
    with pdfplumber.open(pdf) as doc:
        for r in regioes:
            pag = doc.pages[r['pagina'] - 1]
            box = r['box']
            chars = [c for c in pag.chars if c['text'].strip()]
            eqs = equacoes(pdf, r['pagina'], box, chars)
            latex = {}
            for k, e in enumerate(eqs):
                if progresso:
                    progresso(f'equação {k + 1}/{len(eqs)}')
                latex[k] = _ocr_caixa(pdf, r['pagina'], e, ocr_latex, 150)
                n_ocr += 1

            def resolve(caixa):
                nonlocal n_ocr
                cy = (caixa[1] + caixa[3]) / 2
                if any(e[1] - 2 <= cy <= e[3] + 2 for e in eqs):
                    return None                      # a linha inteira será substituída pela equação lida
                larg, alt = caixa[2] - caixa[0], max(caixa[3] - caixa[1], 1)
                if larg / alt > 16 or larg > 0.9 * (box[2] - box[0]):
                    return None                      # recorte comprido demais (texto misturado): o OCR de fórmulas só inventaria
                if progresso:
                    progresso('trecho de matemática ilegível')
                n_ocr += 1
                lido = _ocr_caixa(pdf, r['pagina'], caixa, ocr_latex, 200) or ''
                esperado = larg / 3.5 + 12
                if ('\\begin{array}' in lido or '\\slash' in lido or lido.count('\\!') > 4 or len(lido) > 5 * esperado or not lido.strip()):
                    return None                      # saída com cara de lixo: mantém o texto lido pelos caracteres
                return lido
            usadas = set()
            for l in sorted(_tx.reconstruir_regiao(pag.chars, float(pag.height), box, resolve), key=lambda x: x['top']):
                cy = (l['top'] + l['bottom']) / 2
                k = next((i for i, e in enumerate(eqs) if e[1] - 2 <= cy <= e[3] + 2), None)
                if k is None:
                    pedacos.append(('t', l['texto']))
                elif k not in usadas:
                    usadas.add(k)
                    pedacos.append(('e', latex[k] or ''))
    txt = ''
    for tipo, t in pedacos:
        if tipo == 'e':
            if t:
                txt += (' ' if txt else '') + '\\[ ' + t + ' \\]'
        else:
            t = t.strip()
            txt = (txt[:-1] + t) if txt.endswith('-') and t[:1].islower() else (txt + ' ' + t if txt else t)
    cab = CAB_TUDO.match(txt)
    if cab:
        txt = txt[cab.end():]
    return re.sub(r'[ \t]+', ' ', txt).strip().replace(' \\[', '\n\\[').replace('\\] ', '\\]\n'), n_ocr


def texto_da_caixa(pdf, pg, box):
    """texto da camada do PDF dentro de uma caixa desenhada à mão"""
    with pdfplumber.open(pdf) as doc:
        pag = doc.pages[pg - 1]
        ls = [l['texto'] for l in sorted(linhas_da_pagina(pag), key=lambda x: (x['top'], x['x0']))
              if box[1] - 1 <= (l['top'] + l['bottom']) / 2 <= box[3] + 1 and l['x1'] >= box[0] and l['x0'] <= box[2]]
    return limpa(' '.join(ls))
