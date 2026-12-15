"""WTeX — equações do PDF DIGITAL reconstruídas pela GEOMETRIA (sem OCR de imagem).

No PDF digital os símbolos já estão certos (cada caractere tem fonte e código); o que falta é a ESTRUTURA. Ela vem das posições dos caracteres e dos traços
desenhados: barra de fração, vinculum da raiz, barra de \\overline, operadores grandes com limites, expoentes/índices por tamanho e linha de base,
acentos, negações (\\not), delimitadores grandes (\\left…\\right, binômios, matrizes).
Só aceita fontes Computer Modern / Latin Modern (+ AMS); em qualquer coisa que não entenda (setas empilhadas, delimitadores montados em peças, várias linhas
alinhadas, fontes desconhecidas) levanta Nao e o chamador cai no OCR de imagem (pix2tex).

latex_da_caixa(chars, regras, caixa, H) -> str | None
  chars = caracteres do pdfplumber da página; regras = traços horizontais finos [{x0,x1,top,bottom}]; caixa = (x0, topo, x1, base) em pontos; H = altura da página.
"""
import re
import unicodedata

OPS = 'lim sup inf max min sin cos tan cot sec csc log ln exp det tr arg dim ker deg gcd Pr sinh cosh tanh liminf limsup'.split()
OPS_LIMITES = {'lim', 'sup', 'inf', 'max', 'min', 'liminf', 'limsup', 'det', 'gcd', 'Pr'}          # limites embaixo (estilo display)
FAMILIAS = ('CMMI', 'CMSY', 'CMR', 'CMBX', 'CMEX', 'MSBM', 'MSAM', 'EUFM', 'CMTI', 'CMSS', 'CMTT', 'CMSL', 'CMBSY', 'LMMATH', 'LMROMAN', 'LMMI', 'LMSY', 'LMEX', 'LMR', 'LMBX', 'LMSS', 'SFRM', 'SFTI', 'SFBX', 'SFSL', 'SFSS', 'SFTT')

# cmex10 (pdfTeX dá o código como (cid:N))
OPERADORES = {80: r'\sum', 88: r'\sum', 81: r'\prod', 89: r'\prod', 82: r'\int', 90: r'\int', 72: r'\oint', 73: r'\oint', 83: r'\bigcup', 91: r'\bigcup', 84: r'\bigcap', 92: r'\bigcap',
              85: r'\biguplus', 93: r'\biguplus', 86: r'\bigwedge', 94: r'\bigwedge', 87: r'\bigvee', 95: r'\bigvee', 96: r'\coprod', 97: r'\coprod'}
ESQ = {0: '(', 16: '(', 18: '(', 32: '(', 2: '[', 20: '[', 34: '[', 8: r'\{', 26: r'\{', 40: r'\{', 10: r'\langle', 28: r'\langle', 42: r'\langle', 4: r'\lfloor', 22: r'\lfloor', 6: r'\lceil', 24: r'\lceil'}
DIR = {1: ')', 17: ')', 19: ')', 33: ')', 3: ']', 21: ']', 35: ']', 9: r'\}', 27: r'\}', 41: r'\}', 11: r'\rangle', 29: r'\rangle', 43: r'\rangle', 5: r'\rfloor', 23: r'\rfloor', 7: r'\rceil', 25: r'\rceil'}
BARRA_GRANDE = {12: '|', 13: r'\|', 30: '|', 31: r'\|'}
RADICAL = {112, 113, 114, 115}
LARGOS = {98: r'\widehat', 99: r'\widehat', 100: r'\widehat', 101: r'\widetilde', 102: r'\widetilde', 103: r'\widetilde'}
REMAP = {'−': '-', '∥': r'\|', '∣': '|', '′': "'", '⋅': r'\cdot', '·': r'\cdot', '∼': r'\sim', '∘': r'\circ', '◦': r'\circ', '⟨': r'\langle', '⟩': r'\rangle', '⌊': r'\lfloor', '⌋': r'\rfloor',
         '⌈': r'\lceil', '⌉': r'\rceil', '→': r'\rightarrow', '←': r'\leftarrow', '⇒': r'\Rightarrow', '⇔': r'\Leftrightarrow', '⇀': r'\rightharpoonup', '∅': r'\emptyset', '≃': r'\simeq', '≈': r'\approx',
         '≡': r'\equiv', '⊂': r'\subset', '⊆': r'\subseteq', '∪': r'\cup', '∩': r'\cap', '∀': r'\forall', '∃': r'\exists', '×': r'\times', '±': r'\pm', '∓': r'\mp', '∗': r'*', '⋆': r'\star', '⊗': r'\otimes',
         '⊕': r'\oplus', '∧': r'\wedge', '∨': r'\vee', '↦': r'\mapsto', '⟶': r'\longrightarrow', '≪': r'\ll', '≫': r'\gg', '∝': r'\propto', '⊥': r'\perp', '∠': r'\angle', '∖': r'\setminus', '♯': r'\sharp',
         '♭': r'\flat', 'φ': r'\varphi', 'ϕ': r'\phi', '≤': r'\le', '≥': r'\ge', '≠': r'\neq', '∉': r'\notin', '∞': r'\infty', '∂': r'\partial', '∇': r'\nabla', '∈': r'\in'}
ACENTOS = {'ˆ': r'\hat', '^': r'\hat', '˜': r'\tilde', '~': r'\tilde', '¯': r'\bar', 'ˉ': r'\bar', '˙': r'\dot', '¨': r'\ddot', '⃗': r'\vec', '̂': r'\hat', '̃': r'\tilde', '̄': r'\bar', '̇': r'\dot', '̈': r'\ddot'}
NEGA = {'=': r'\neq', r'\in': r'\notin', r'\subset': r'\not\subset', r'\subseteq': r'\nsubseteq', r'\sim': r'\nsim', r'\equiv': r'\not\equiv', '<': r'\nless', '>': r'\ngtr'}


class Nao(Exception):
    """a geometria não entende esta equação: o chamador usa o OCR de imagem"""


def _familia(fonte):
    f = (fonte or '').split('+')[-1].upper()
    for fam in FAMILIAS:
        if f.startswith(fam):
            return fam
    return None


_cache_mt = {}


def _tabela():
    """reaproveita a tabela unicode->LaTeX do TexAnalyst (texto._math_tex); sem ela, só ASCII e o REMAP"""
    if 'f' not in _cache_mt:
        try:
            import texto
            _cache_mt['f'] = lambda c: texto._math_tex(c).strip() or c
        except Exception:
            _cache_mt['f'] = lambda c: c
    return _cache_mt['f']


def _simbolo(txt):
    t = unicodedata.normalize('NFKC', txt) if len(txt) == 1 and ord(txt) > 0xfb00 else txt
    if t in REMAP:
        return REMAP[t]
    return _tabela()(t)


def _item(c):
    """caractere do pdfplumber -> item de layout (ou levanta Nao)"""
    fam = _familia(c['fontname'])
    t = c['text']
    m = c.get('matrix')
    base = c['_H'] - m[5] if m else c['bottom'] - 0.22 * c['size']
    it = {'x0': c['x0'], 'x1': c['x1'], 'top': c['top'], 'bot': c['bottom'], 'base': base, 'size': c['size'], 'fam': fam, 'kind': 'var', 'tex': ''}
    if fam is None:
        raise Nao('fonte ' + c['fontname'])
    mc = re.fullmatch(r'\(cid:(\d+)\)', t)
    if fam in ('CMEX', 'LMEX'):
        n = int(mc.group(1)) if mc else (ord(t) if len(t) == 1 else -1)
        if n in OPERADORES:
            it.update(kind='bigop', tex=OPERADORES[n]); return it
        if n in ESQ:
            it.update(kind='esq', tex=ESQ[n]); return it
        if n in DIR:
            it.update(kind='dir', tex=DIR[n]); return it
        if n in BARRA_GRANDE:
            it.update(kind='barrag', tex=BARRA_GRANDE[n]); return it
        if n in RADICAL:
            it.update(kind='rad', tex=r'\sqrt'); return it
        if n in LARGOS:
            it.update(kind='acento', tex=LARGOS[n], largo=True); return it
        raise Nao('cmex %s' % n)
    if mc:
        raise Nao('glifo sem unicode')
    if t == '√':
        it.update(kind='rad', tex=r'\sqrt'); return it
    if t == '̸' or (t == '/' and fam in ('CMSY', 'LMSY')):
        it.update(kind='nega', tex=r'\not'); return it
    if fam == 'MSBM' and t.isalpha() and t.isupper():
        it.update(tex=r'\mathbb{%s}' % t); return it
    if fam == 'EUFM' and t.isalpha():
        it.update(tex=r'\mathfrak{%s}' % t); return it
    if fam in ('CMSY', 'LMSY') and t.isalpha() and t.isascii() and t.isupper():
        it.update(tex=r'\mathcal{%s}' % t); return it
    if fam == 'MSAM' and t.isascii() and t.isalpha():
        raise Nao('msam')
    if t in ACENTOS and fam in ('CMMI', 'CMR', 'CMSY', 'LMMI', 'LMR', 'LMSY'):
        it.update(kind='acento', tex=ACENTOS[t], largo=False); return it
    if fam in ('CMR', 'CMSS', 'CMTT', 'LMROMAN', 'LMR', 'LMSS', 'SFRM', 'SFTI', 'SFBX', 'SFSL', 'SFSS', 'SFTT', 'CMTI', 'CMSL') and (t.isalpha() and (t.isascii() or fam.startswith('SF'))):
        it.update(kind='up', tex=t, letra=t); return it
    if fam in ('CMBX', 'LMBX') and t.isalnum():
        it.update(tex=(r'\mathbf{%s}' % t) if t.isalpha() else t); return it
    s = _simbolo(t)
    if s == '':
        raise Nao('símbolo vazio')
    it['tex'] = s
    if t.isdigit():
        it['kind'] = 'num'
    elif t in '.,;:':
        it['kind'] = 'pont'
    elif len(t) == 1 and not t.isalnum() and t not in '()[]{}|∥∣′':
        it['kind'] = 'op'
    return it


def _junta_pecas(itens):
    """barras grandes montadas em peças (o mesmo glifo cmex repetido, empilhado) viram um item só"""
    out, pecas = [], [i for i in itens if i['kind'] == 'barrag']
    resto = [i for i in itens if i['kind'] != 'barrag']
    pecas.sort(key=lambda i: (round(i['x0']), i['top']))
    for i in pecas:
        u = out[-1] if out and out[-1]['kind'] == 'barrag' else None
        if u is not None and abs(u['x0'] - i['x0']) < 0.6 and i['top'] - u['bot'] <= 4 and u['tex'] == i['tex']:
            u['bot'] = max(u['bot'], i['bot']); u['top'] = min(u['top'], i['top']); u['base'] = (u['top'] + u['bot']) / 2
        else:
            out.append(dict(i))
    return resto + out


def _grp(s):
    s = s.strip()
    if len(s) == 1 or re.fullmatch(r'\\[A-Za-z]+', s) or re.fullmatch(r'\\math(?:bb|cal|bf|frak)\{.\}', s):
        return s
    return '{' + s + '}'


def _junta(partes):
    out = ''
    for p in partes:
        if not p:
            continue
        if out and re.search(r'\\[A-Za-z]+$', out) and re.match(r'[A-Za-z]', p):
            out += ' '
        out += p
    return out


def latex_da_caixa(chars, regras, caixa, H):
    """equação dentro de `caixa` (pontos) -> LaTeX, ou None se a geometria não entender"""
    try:
        return _latex(chars, regras, caixa, H)
    except Nao:
        return None
    except (IndexError, KeyError, ValueError, RecursionError, TypeError):
        return None


def _setas_sobre(cs, regras):
    """\\overrightarrow{…} e \\overleftarrow{…}: no PDF são traços e uma ponta de seta colados, ACIMA da letra. Devolve (caracteres sem essas
    peças, [(comando, peças, base)]). Só conta com o traço colado à seta e algo logo abaixo, sem barra de fração no meio."""
    achadas, longas, usados = [], [], set()
    for k, a in enumerate(cs):
        if a['text'] not in ('→', '←') or id(a) in usados:
            continue
        linha = [a]
        resto = [c for c in cs if c is not a and c['text'] in ('−', '→', '←') and abs(c['top'] - a['top']) < 0.8]
        mudou = True
        while mudou:
            mudou = False
            for c in resto:
                if c not in linha and any(c['x0'] <= o['x1'] + 0.8 and c['x1'] >= o['x0'] - 0.8 for o in linha):
                    linha.append(c); mudou = True
        if not any(c['text'] == '−' and min(c['x1'], a['x1']) - max(c['x0'], a['x0']) > 0.1 * (c['x1'] - c['x0']) for c in linha):
            continue          # sem o traço sobreposto é uma seta comum (inclusive a \\longrightarrow, que não tem letra logo abaixo)
        x0, x1, S = min(c['x0'] for c in linha), max(c['x1'] for c in linha), a['size']
        base = [c for c in cs if c not in linha and x0 - 1.5 <= (c['x0'] + c['x1']) / 2 <= x1 + 1.5 and 0.3 * S < c['top'] - a['top'] < 0.95 * S]
        if not base:          # sem nada logo abaixo: é uma seta LONGA (\longrightarrow), feita das mesmas peças; vira um símbolo só
            usados.update(id(c) for c in linha)
            longas.append(dict(a, text='⟶' if a['text'] == '→' else '⟵', x0=x0, x1=x1))
            continue
        if any(min(r['x1'], x1) - max(r['x0'], x0) > 0 and a['top'] + 0.3 * S < (r['top'] + r['bottom']) / 2 < min(c['top'] for c in base) + 0.2 * S for r in regras):
            continue
        usados.update(id(c) for c in linha)
        achadas.append((r'\overrightarrow' if a['text'] == '→' else r'\overleftarrow', linha, base))
    return [c for c in cs if id(c) not in usados] + longas, achadas


def _latex(chars, regras, caixa, H):
    x0, t, x1, b = caixa
    cs = []
    for c in chars:
        ym = (c['top'] + c['bottom']) / 2
        if x0 - 1 <= c['x0'] and c['x1'] <= x1 + 1 and t - 2 <= ym <= b + 2 and c['text'].strip():
            c = dict(c); c['_H'] = H; cs.append(c)
    if not cs:
        raise Nao('vazio')
    rs = [dict(r) for r in regras if x0 - 1 <= r['x0'] and r['x1'] <= x1 + 1 and t - 3 <= (r['top'] + r['bottom']) / 2 <= b + 3]
    cs, setas = _setas_sobre(cs, rs)
    pares = [(c, _item(c)) for c in cs]
    itens = [i for _c, i in pares]
    for comando, pecas, base in setas:
        filhos = [i for c, i in pares if c in base]
        if not filhos:
            continue
        tex = comando + '{' + _seq(filhos) + '}'
        itens = [i for i in itens if i not in filhos] + [_atomo(tex, filhos, None, _linha_base(filhos))]
    itens = _junta_pecas(itens)
    saida = _parse(itens, rs)
    saida = re.sub(r'\s+', ' ', saida).strip()
    if not saida or saida.count('{') != saida.count('}') or '{}' in saida:
        raise Nao('saída inválida')
    return saida


def _parse(itens, regras):
    itens = list(itens)
    # regras (barras de fração, vinculum de raiz, overline), das mais curtas para as mais longas: as de dentro viram átomos antes das de fora
    for r in sorted(regras, key=lambda r: r['x1'] - r['x0']):
        if r['x1'] - r['x0'] < 2.5:
            continue
        itens = _aplica_regra(itens, r)
    return _seq(itens)


def _tam(itens):
    s = [i['size'] for i in itens if i['kind'] not in ('bigop', 'esq', 'dir', 'rad', 'barrag', 'acento', 'nega')]
    return max(s) if s else max(i['size'] for i in itens)


def _atomo(tex, filhos, r, y, extra=None):
    S = _tam(filhos) if filhos else 10
    x0 = min(i['x0'] for i in filhos); x1 = max(i['x1'] for i in filhos)
    if r is not None:
        x0, x1 = min(x0, r['x0']), max(x1, r['x1'])
    return {'x0': x0, 'x1': x1, 'top': min(i['top'] for i in filhos), 'bot': max(i['bot'] for i in filhos), 'base': y, 'size': S, 'fam': 'atomo', 'kind': 'atomo', 'tex': tex}


def _aplica_regra(itens, r):
    ry = (r['top'] + r['bottom']) / 2
    rad = next((i for i in itens if i['kind'] == 'rad' and abs(i['x1'] - r['x0']) <= 3.5 and abs(i['top'] - r['top']) < 1.2 * i['size'] + 6), None)
    if rad is not None:
        miolo = [i for i in itens if i is not rad and i['x0'] >= r['x0'] - 1.5 and i['x1'] <= r['x1'] + 2 and (i['top'] + i['bot']) / 2 >= ry - 0.2]
        if not miolo:
            raise Nao('raiz vazia')
        S = _tam(miolo)
        lb = _linha_base(miolo)
        grau = [i for i in itens if i is not rad and i not in miolo and i['size'] < 0.85 * S and rad['x0'] - 7 <= i['x0'] and i['x1'] <= rad['x0'] + 8 and i['base'] < lb - 0.15 * S]
        tex = r'\sqrt' + (('[' + _seq(grau) + ']') if grau else '') + '{' + _seq(miolo) + '}'
        resto = [i for i in itens if i is not rad and i not in miolo and i not in grau]
        resto.append(_atomo(tex, miolo + [rad], r, _linha_base(miolo)))
        return resto
    dentro = [i for i in itens if i['x0'] >= r['x0'] - 3 and i['x1'] <= r['x1'] + 3 and abs((i['top'] + i['bot']) / 2 - ry) < 4.5 * max(i['size'], 6)]
    acima = [i for i in dentro if (i['top'] + i['bot']) / 2 < ry]
    abaixo = [i for i in dentro if (i['top'] + i['bot']) / 2 >= ry]
    if not acima and not abaixo:
        return itens
    if acima and abaixo:
        tex = r'\frac{' + _seq(acima) + '}{' + _seq(abaixo) + '}'
        filhos = acima + abaixo
        y = ry + 0.25 * _tam(filhos)           # a barra fica na altura do eixo: a linha de base da fração está 0,25 em abaixo dela
    elif acima:
        tex, filhos, y = r'\underline{' + _seq(acima) + '}', acima, _linha_base(acima)
    else:
        tex, filhos, y = r'\overline{' + _seq(abaixo) + '}', abaixo, _linha_base(abaixo)
    resto = [i for i in itens if i not in filhos]
    resto.append(_atomo(tex, filhos, r, y))
    return resto


def _linha_base(itens):
    b = sorted(i['base'] for i in itens)
    return b[len(b) // 2]


def _acentos_e_negacoes(itens):
    """acento sobre a letra, negação (\\not) sobre o símbolo: viram um átomo só"""
    itens = list(itens)
    for a in [i for i in itens if i['kind'] == 'acento']:
        if a not in itens:
            continue
        cx = (a['x0'] + a['x1']) / 2
        if a.get('largo'):
            alvo = [i for i in itens if i is not a and i['kind'] != 'acento' and a['x0'] - 3 <= (i['x0'] + i['x1']) / 2 <= a['x1'] + 3 and i['base'] > a['base'] - 1]
        else:
            cand = [i for i in itens if i is not a and i['kind'] not in ('acento', 'nega') and i['x0'] - 2.5 <= cx <= i['x1'] + 2.5]
            alvo = [min(cand, key=lambda i: abs((i['x0'] + i['x1']) / 2 - cx))] if cand else []
        if not alvo:
            raise Nao('acento solto')
        if a.get('largo'):
            miolo = _seq(alvo)
            tex = a['tex'] + '{' + miolo + '}'
        else:
            miolo = alvo[0]['tex']
            tex = a['tex'] + '{' + miolo + '}'
        for i in alvo + [a]:
            itens.remove(i)
        at = _atomo(tex, alvo, None, _linha_base(alvo))
        at['size'] = max(i['size'] for i in alvo)
        itens.append(at)
    for s in [i for i in itens if i['tex'] == '/' and i['kind'] not in ('nega',)]:
        if any(o is not s and o['kind'] not in ('nega', 'acento') and min(o['x1'], s['x1']) - max(o['x0'], s['x0']) > 0.6 * (s['x1'] - s['x0']) for o in itens):
            s['kind'] = 'nega'; s['tex'] = r'\not'
    for n in [i for i in itens if i['kind'] == 'nega']:
        cx = (n['x0'] + n['x1']) / 2
        cand = [i for i in itens if i is not n and i['kind'] not in ('nega', 'acento') and i['x0'] - 1 <= cx <= i['x1'] + 1]
        if not cand:
            cand = [i for i in itens if i is not n and i['kind'] not in ('nega', 'acento') and abs(i['x0'] - n['x1']) < 3]
        if not cand:
            raise Nao('negação solta')
        alvo = min(cand, key=lambda i: abs((i['x0'] + i['x1']) / 2 - cx))
        itens.remove(n); itens.remove(alvo)
        novo = dict(alvo); novo['tex'] = NEGA.get(alvo['tex'], r'\not' + alvo['tex']); novo['kind'] = 'op'
        itens.append(novo)
    return itens


def _delimitadores(itens):
    """barras grandes pareadas; (…) com várias linhas viram binômio/matriz"""
    itens = list(itens)
    barras = sorted([i for i in itens if i['kind'] == 'barrag'], key=lambda i: i['x0'])
    for k, b in enumerate(barras):
        b['kind'] = 'esq' if k % 2 == 0 else 'dir'
        b['tex'] = b['tex']
    if len(barras) % 2:
        raise Nao('barra grande sem par')
    while True:
        esqs = sorted([i for i in itens if i['kind'] == 'esq'], key=lambda i: i['x0'])
        feito = False
        pares = []
        pilha = []
        for i in sorted([i for i in itens if i['kind'] in ('esq', 'dir')], key=lambda i: i['x0']):
            if i['kind'] == 'esq':
                pilha.append(i)
            else:
                if not pilha:
                    raise Nao('delimitador sem par')
                pares.append((pilha.pop(), i))
        if pilha:
            raise Nao('delimitador sem par')
        for e, d in sorted(pares, key=lambda p: p[1]['x0'] - p[0]['x0']):
            interior = [i for i in itens if i is not e and i is not d and i['x0'] >= e['x1'] - 2.5 and i['x1'] <= d['x0'] + 2.5 and i['kind'] not in ('esq', 'dir')]
            if not interior:
                raise Nao('delimitador vazio')
            if any(i['kind'] in ('esq', 'dir') and e['x0'] < i['x0'] < d['x0'] for i in itens):
                continue            # há um par dentro: resolve o de dentro primeiro
            S = _tam(interior)
            grandes = sorted([i for i in interior if i['size'] >= 0.86 * S], key=lambda i: (i['top'] + i['bot']) / 2)
            linhas = []
            for i in grandes:
                cy = (i['top'] + i['bot']) / 2
                if linhas and abs(cy - linhas[-1]['cy']) < 0.6 * S:
                    linhas[-1]['it'].append(i); linhas[-1]['cy'] = (linhas[-1]['cy'] + cy) / 2
                else:
                    linhas.append({'cy': cy, 'it': [i]})
            if len(linhas) < 2 or any(i['kind'] == 'bigop' for i in interior):
                continue
            # várias linhas: células por lacunas horizontais
            lin_cel = []
            for ln in linhas:
                celulas, ult = [], None
                for i in sorted(ln['it'], key=lambda i: i['x0']):
                    if ult is not None and i['x0'] - ult > 0.75 * S:
                        celulas.append([i])
                    elif celulas:
                        celulas[-1].append(i)
                    else:
                        celulas.append([i])
                    ult = max(i['x1'], ult or 0)
                lin_cel.append(celulas)
            pequenos = [i for i in interior if i['size'] < 0.86 * S]
            def pos(i):
                cy = (i['top'] + i['bot']) / 2
                k = min(range(len(linhas)), key=lambda k: abs(linhas[k]['cy'] - cy))
                cs = lin_cel[k]
                j = min(range(len(cs)), key=lambda j: abs((min(x['x0'] for x in cs[j]) + max(x['x1'] for x in cs[j])) / 2 - (i['x0'] + i['x1']) / 2))
                return k, j
            for p in pequenos:
                k, j = pos(p)
                lin_cel[k][j].append(p)
            ncol = max(len(c) for c in lin_cel)
            if len(lin_cel) == 2 and ncol == 1 and e['tex'] == '(' and abs(linhas[1]['cy'] - linhas[0]['cy']) >= 1.28 * S:          # binômio: linhas mais afastadas que as de uma matriz
                tex = r'\binom{' + _seq(lin_cel[0][0]) + '}{' + _seq(lin_cel[1][0]) + '}'
            else:
                if any(len(c) != ncol for c in lin_cel):
                    raise Nao('matriz irregular')
                amb = {'(': 'pmatrix', '[': 'bmatrix', '|': 'vmatrix', r'\|': 'Vmatrix', r'\{': 'Bmatrix'}.get(e['tex'])
                if amb is None:
                    raise Nao('matriz com delimitador ' + e['tex'])
                tex = r'\begin{%s}' % amb + r' \\ '.join(' & '.join(_seq(cel) for cel in cs) for cs in lin_cel) + r'\end{%s}' % amb
            todos = interior
            for i in todos + [e, d]:
                itens.remove(i)
            itens.append(_atomo(tex, todos + [e, d], None, sum((l['cy'] for l in linhas)) / len(linhas) + 0.28 * S))          # o eixo fica entre as linhas
            feito = True
            break
        if not feito:
            break
    return itens


def _seq(itens):
    """sequência na horizontal, com expoentes/índices, operadores grandes e limites"""
    if not itens:
        return ''
    itens = _acentos_e_negacoes(itens)
    itens = _delimitadores(itens)
    itens = sorted(itens, key=lambda i: (i['x0'], i['top']))
    S = _tam(itens)
    norm = [i for i in itens if i['size'] >= 0.86 * S and i['kind'] not in ('bigop', 'esq', 'dir', 'rad', 'atomo')]
    if not norm:
        norm = [i for i in itens if i['kind'] not in ('bigop', 'esq', 'dir', 'rad')]
    Lb = _linha_base(norm) if norm else _linha_base(itens)
    for i in itens:
        if i['kind'] == 'atomo':          # átomo (fração, raiz…) cujo tamanho vem dos filhos: é "base" se está na linha principal, senão é índice/expoente
            i['_perto'] = abs(i['base'] - Lb) <= 0.25 * S
    # várias linhas empilhadas sem estrutura que a geometria conheça (alinhamentos, setas com texto em cima…): deixa para o OCR
    if norm and max(i['base'] for i in norm if i['kind'] != 'atomo' or i.get('_perto', True)) - min(i['base'] for i in norm if i['kind'] != 'atomo' or i.get('_perto', True)) > 1.15 * S:
        raise Nao('várias linhas')
    bases = [i for i in itens if (i['size'] >= 0.86 * S and i['kind'] != 'atomo') or i['kind'] in ('bigop', 'esq', 'dir') or (i['kind'] == 'atomo' and (i['_perto'] or i['size'] >= 0.86 * S) and (i['_perto'] or not norm))]
    pequenos = [i for i in itens if i not in bases]
    bases.sort(key=lambda i: i['x0'])
    bases = _palavras(bases, S)
    bases = _reticencias(bases)
    # limites embaixo/em cima de \sum \prod \lim \sup…, e depois de \int
    limites = {}
    livres = list(pequenos)
    for o in bases:
        eh_op = o['kind'] == 'bigop'
        eh_palavra = o['kind'] == 'palavra' and o.get('nome') in OPS_LIMITES
        if not (eh_op or eh_palavra):
            continue
        lado_dir = eh_op and o['tex'] in (r'\int', r'\oint')
        proximo = min([b['x0'] for b in bases if b['x0'] > o['x1'] + 0.5 and b['kind'] not in ('bigop',) or (b['kind'] == 'bigop' and b['x0'] > o['x1'] + 0.5)] or [1e9])
        if lado_dir:
            zona = [i for i in livres if abs(i['base'] - Lb) > 0.5 * S and o['x1'] - 3 <= i['x0'] <= min(o['x1'] + 1.6 * S, proximo - 0.5)]
        else:
            esquerda = [b for b in bases if b is not o and b['x1'] <= o['x0'] + 0.5]
            colado = lambda i: any(0 <= i['x0'] - b['x1'] + 0.5 < 1.7 and abs(i['base'] - b['base']) < 0.9 * S for b in esquerda)          # expoente/índice do símbolo da esquerda, não limite deste operador
            zona = [i for i in livres if abs(i['base'] - Lb) > 0.3 * S and o['x0'] - 1.6 * S <= (i['x0'] + i['x1']) / 2 <= o['x1'] + 1.6 * S and i['x0'] < proximo and not colado(i)]
            if eh_palavra:
                zona = [i for i in zona if abs(i['base'] - Lb) > 0.5 * S and (i['top'] + i['bot']) / 2 > o['top'] or i['base'] < Lb - 0.5 * S]
        ext = list(zona)
        mudou = bool(ext)
        while mudou:
            mudou = False
            lo, hi = min(z['x0'] for z in ext), max(z['x1'] for z in ext)
            for i in livres:
                if i not in ext and lo - 1 <= i['x0'] <= hi + 1 and abs(i['base'] - Lb) > 0.3 * S and i['x0'] < proximo:
                    ext.append(i); mudou = True
        for z in ext:
            livres.remove(z)
        limites[id(o)] = ext
    anexos = {id(b): [] for b in bases}
    for p in sorted(livres, key=lambda i: i['x0']):
        anterior = [b for b in bases if b['x0'] <= p['x0'] + 0.5 and b['kind'] != 'esq']
        if not anterior:
            raise Nao('índice sem base')
        anexos[id(max(anterior, key=lambda b: b['x0']))].append(p)
    saida = []
    for b in bases:
        tex = b['tex']
        if b['kind'] == 'esq':
            tex = r'\left' + tex
        elif b['kind'] == 'dir':
            tex = r'\right' + tex
        sup, sub = [], []
        for z in limites.get(id(b), []):
            (sup if z['base'] < Lb else sub).append(z)
        ps = anexos[id(b)]
        if ps:
            m1 = max(p['size'] for p in ps)
            primeiros = [p for p in ps if p['size'] >= 0.86 * m1]
            for p in ps:
                if p in primeiros:
                    ref = Lb if b['kind'] in ('bigop', 'dir') else b['base']
                    d = p['base'] - ref
                    (sup if (d < -0.15 * b['size'] or (b['kind'] == 'bigop' and d < 0)) else sub if d > 0.08 * b['size'] else sup).append(p)
                else:
                    ant = [q for q in primeiros if q['x0'] <= p['x0'] + 0.5]
                    alvo = min(ant, key=lambda q: (round(abs(q['x1'] - p['x0']), 1), abs(q['base'] - p['base']))) if ant else primeiros[0]          # o que termina onde este começa
                    (sup if alvo in sup else sub).append(p)
        if b['kind'] == 'esq' and (sup or sub):
            raise Nao('índice em delimitador')
        if b['kind'] == 'op' and (sup or sub) and b['tex'] in ('-', '+', '=', '<', '>', r'\rightarrow', r'\leftarrow', r'\longrightarrow', r'\Rightarrow', r'\Leftrightarrow', r'\mapsto', r'\rightharpoonup', r'\sim', r'\approx', r'\equiv'):
            raise Nao('índice em operador (símbolo empilhado)')
        if sub:
            tex += '_' + _grp(_seq(sub))
        if sup:
            txt = _seq(sup)
            tex += "'" if txt in ("'", r'\prime') else '^' + _grp(txt)
        saida.append(tex)
    return _junta(saida)


def _palavras(bases, S):
    """letras em fonte reta consecutivas viram uma palavra: \\lim, \\sup, \\max… ou \\mathrm{…}"""
    out, i = [], 0
    while i < len(bases):
        b = bases[i]
        if b['kind'] != 'up':
            out.append(b); i += 1; continue
        j = i
        while j + 1 < len(bases) and bases[j + 1]['kind'] == 'up' and bases[j + 1]['x0'] - bases[j]['x1'] < 0.27 * S and abs(bases[j + 1]['base'] - b['base']) < 0.3 * S:
            j += 1
        grupo = bases[i:j + 1]
        s = ''.join(g['letra'] for g in grupo)
        nome = s if s in OPS else None
        tex = ('\\' + s + ' ') if nome else (s if len(s) == 1 else r'\mathrm{' + s + '}')
        out.append({'x0': grupo[0]['x0'], 'x1': grupo[-1]['x1'], 'top': min(g['top'] for g in grupo), 'bot': max(g['bot'] for g in grupo), 'base': grupo[0]['base'], 'size': grupo[0]['size'],
                    'fam': 'CMR', 'kind': 'palavra', 'tex': tex, 'nome': nome})
        i = j + 1
    # palavras seguidas em fonte reta (mesmo "para todo") viram um \text{…} só
    fim, k = [], 0
    while k < len(out):
        w = out[k]
        if w['kind'] == 'palavra' and not w.get('nome') and len(w['tex']) > 1:
            m = k
            while m + 1 < len(out) and out[m + 1]['kind'] == 'palavra' and not out[m + 1].get('nome') and out[m + 1]['x0'] - out[m]['x1'] < 1.4 * S and abs(out[m + 1]['base'] - w['base']) < 0.3 * S:
                m += 1
            if m > k:
                grupo = out[k:m + 1]
                txt = ' '.join(re.sub(r'^\\mathrm\{|\}$', '', g['tex']) for g in grupo)
                w = {**grupo[0], 'x1': grupo[-1]['x1'], 'tex': r'\text{' + txt + '}'}
                fim.append(w); k = m + 1; continue
        fim.append(w); k += 1
    return fim


def _reticencias(bases):
    """três pontos seguidos viram \\ldots; três \\cdot viram \\cdots"""
    out, i = [], 0
    while i < len(bases):
        t = bases[i:i + 3]
        if len(t) == 3 and all(x['tex'] == '.' for x in t) and t[2]['x0'] - t[0]['x0'] < 4 * t[0]['size']:
            out.append({**t[0], 'x1': t[2]['x1'], 'tex': r'\ldots', 'kind': 'op'}); i += 3; continue
        if len(t) == 3 and all(x['tex'] == r'\cdot' for x in t) and t[2]['x0'] - t[0]['x0'] < 4 * t[0]['size']:
            out.append({**t[0], 'x1': t[2]['x1'], 'tex': r'\cdots', 'kind': 'op'}); i += 3; continue
        out.append(bases[i]); i += 1
    return out
