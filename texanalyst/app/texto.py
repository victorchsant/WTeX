"""Reconstrução do texto de uma região do PDF a partir dos caracteres: índices e expoentes pela posição/tamanho,
matemática juntada em $...$ (com símbolos unicode convertidos em comandos LaTeX)."""
import re, unicodedata
from collections import Counter

from tex import _matematico, IGNORAR

FONTES_MATEMATICAS = ('cmmi', 'cmsy', 'cmex', 'msbm', 'msam', 'mathitalic', 'mathsymbols', 'mathextension', 'mtmi', 'mtsyn', 'symbol', 'stix', 'mtsy', 'mtex', 'mathematical', 'cmbsy', 'eufm', 'rsfs')
PONTUACAO = set('()[]{},.;:+-−=<>|/*∣‖')
PONTO_FINAL = set('.,;:')
ACENTOS = {'¯': '\\overline', 'ˉ': '\\overline', '̄': '\\overline', '˜': '\\widetilde', '~': '\\widetilde', 'ˆ': '\\widehat', '^': '\\widehat', '˙': '\\dot', '¨': '\\ddot'}
ESPECIAIS_MATEMATICA = {'%': r'\%', '#': r'\#', '&': r'\&', '_': r'\_', '~': r'\sim', '{': r'\{', '}': r'\}', '\\': r'\backslash', '$': r'\$', '^': r'\wedge'}


GATILHO_EXTRA = None          # opcional (WTeX): função(miolo)->bool que manda também esta matemática em linha para o OCR de fórmulas


def _eh_fonte_math(c):
    f = c['fontname'].lower()
    return any(k in f for k in FONTES_MATEMATICAS)


def _base(c, H):
    m = c.get('matrix')
    return H - m[5] if m else c['bottom'] - 0.22 * c['size']


def _texto_char(c):
    t = c['text']
    if t.startswith('(cid'):
        return '�'
    return unicodedata.normalize('NFKC', t) if len(t) == 1 and ord(t) > 0xfb00 else t


def _math_tex(t, grande=False):
    """caractere (já normalizado) -> LaTeX dentro de $...$"""
    if t == '�':
        return r'\text{[?]}'
    m = _matematico(t)
    if m is not None:
        return m + (' ' if m[-1:].isalpha() else '')
    if t in ESPECIAIS_MATEMATICA:
        return ESPECIAIS_MATEMATICA[t]
    if t in IGNORAR:
        return ''
    return t


def _grupo(chars):
    return ''.join(_math_tex(_texto_char(c)) for c in chars)


def reconstruir_regiao(todos, H, box, resolve=None):
    """todos: chars da página; box = (x0, topo, x1, base) em pontos. Devolve uma lista de linhas: {texto, top, bottom}.
    resolve(bbox) -> latex|None: chamado para trechos de matemática com símbolos ilegíveis (ex.: OCR do recorte)."""
    x0, t0, x1, b1 = box
    cs = [c for c in todos if c['text'].strip() and c['x0'] >= x0 - 3 and c['x1'] <= x1 + 3 and c['top'] >= t0 - 4 and c['bottom'] <= b1 + 4]
    if not cs:
        return []
    tam = Counter(round(c['size'], 1) for c in cs)
    S = max(tam.items(), key=lambda kv: (kv[1], kv[0]))[0]
    for c in cs:
        c['_b'] = _base(c, H)
    mains = [c for c in cs if c['size'] >= 0.86 * S]
    scripts = [c for c in cs if c['size'] < 0.86 * S]
    # --- linhas pelas bases dos caracteres principais
    mains.sort(key=lambda c: c['_b'])
    linhas, atual, ref = [], [], None
    for c in mains:
        if ref is None or c['_b'] - ref > 0.5 * S:
            if atual:
                linhas.append(atual)
            atual, ref = [c], c['_b']
        else:
            atual.append(c); ref = (ref * (len(atual) - 1) + c['_b']) / len(atual)
    if atual:
        linhas.append(atual)
    # --- índices e expoentes: ligados ao caractere principal mais próximo à esquerda
    for c in mains:
        c['_sup'], c['_sub'] = [], []
    soltos = []
    for s in scripts:
        pai, melhor = None, 1e9
        for c in mains:
            delta = s['_b'] - c['_b']
            if -0.7 * S <= delta <= 0.5 * S and c['x1'] <= s['x0'] + 0.7 * s['size']:
                d = s['x0'] - c['x1']
                custo = d + 0.6 * abs(delta)
                if d < 1.5 * S and custo < melhor:
                    pai, melhor = c, custo
        if pai is None:
            soltos.append(s); continue
        delta = s['_b'] - pai['_b']
        if delta < -0.18 * S:
            pai['_sup'].append(s)
        elif delta > 0.12 * S:
            pai['_sub'].append(s)
        else:
            soltos.append(s)
    # os "soltos" (ex.: versaletes, rodapés) entram como principais na linha mais próxima
    for s in soltos:
        alvo = min(linhas, key=lambda ln: abs(sum(x['_b'] for x in ln) / len(ln) - s['_b']))
        s['_sup'], s['_sub'] = [], []
        alvo.append(s)
    out = []
    for ln in sorted(linhas, key=lambda l: sum(x['_b'] for x in l) / len(l)):
        ln.sort(key=lambda c: c['x0'])
        toks = []
        for c in ln:
            t = _texto_char(c)
            sup = sorted(c['_sup'], key=lambda x: x['x0']); sub = sorted(c['_sub'], key=lambda x: x['x0'])
            fim = max([c['x1']] + [x['x1'] for x in sup + sub])
            topo = min([c['top']] + [x['top'] for x in sup + sub]); base_b = max([c['bottom']] + [x['bottom'] for x in sup + sub])
            math = _eh_fonte_math(c) or t == '�' or bool(sup or sub) or (_matematico(t) is not None)
            if math:
                tex = _math_tex(t)
                if sub:
                    tex += '_{' + _grupo(sub) + '}'
                if sup:
                    tex += '^{' + _grupo(sup) + '}'
            else:
                tex = t
            ponte = t in PONTUACAO or t.isdigit()
            toks.append({'t': t, 'tex': tex, 'math': math, 'ponte': ponte and not math, 'x0': c['x0'], 'x1': fim, 'top': topo, 'bottom': base_b, 'size': c['size'], 'acento': t in ACENTOS, 'cx': (c['x0'] + c['x1']) / 2})
        # acentos soltos (barra, til, chapéu) viram \overline{..} etc. sobre o caractere que ocupa a mesma posição horizontal
        for a in [k for k in toks if k['acento']]:
            alvo = next((k for k in toks if not k['acento'] and k['x0'] - 1 <= a['cx'] <= k['x1'] + 1), None)
            if alvo is not None:
                alvo['tex'] = ACENTOS[a['t']] + '{' + (alvo['tex'] if alvo['math'] else _math_tex(alvo['t'])) + '}'; alvo['math'] = True
        toks = [k for k in toks if not (k['acento'] and any((not o['acento'] and o['x0'] - 1 <= k['cx'] <= o['x1'] + 1) for o in toks))]
        if toks:
            out.append({'texto': _montar_linha(toks, S, resolve), 'top': min(k['top'] for k in toks), 'bottom': max(k['bottom'] for k in toks)})
    return [l for l in out if l['texto'].strip()]


def _montar_linha(toks, S, resolve=None):
    # espaços entre tokens: lacuna maior que ~0,2 do corpo
    esp = [False] * len(toks)
    for i in range(1, len(toks)):
        esp[i] = toks[i]['x0'] - toks[i - 1]['x1'] > 0.2 * S
    # trechos de matemática: sequências (math | ponte) com pelo menos um math, sem lacunas grandes
    marc = [None] * len(toks)
    i = 0
    while i < len(toks):
        if not (toks[i]['math'] or toks[i]['ponte']):
            i += 1; continue
        j = i
        while j + 1 < len(toks) and (toks[j + 1]['math'] or toks[j + 1]['ponte']) and (toks[j + 1]['x0'] - toks[j]['x1'] <= 0.55 * S):
            j += 1
        a, b = i, j
        while a <= b and not toks[a]['math'] and toks[a]['t'] not in '([{|':
            a += 1
        while b >= a and not toks[b]['math'] and toks[b]['t'] in PONTO_FINAL:
            b -= 1
        # fecha parênteses pendentes à direita
        abre = sum(toks[k]['t'] in '([' for k in range(a, b + 1)); fecha = sum(toks[k]['t'] in ')]' for k in range(a, b + 1))
        k = b + 1
        while abre > fecha and k <= j and toks[k]['t'] in ')]':
            fecha += 1; b = k; k += 1
        if a <= b and any(toks[k]['math'] for k in range(a, b + 1)):
            for k in range(a, b + 1):
                marc[k] = (a, b)
        i = j + 1
    texto, k = '', 0
    while k < len(toks):
        if marc[k]:
            a, b = marc[k]
            miolo = ''
            for m in range(a, b + 1):
                tx = toks[m]['tex'] if toks[m]['math'] else _math_tex(toks[m]['t'])
                if miolo and miolo[-1:].isalpha() and tx[:1].isalpha() and esp[m]:
                    miolo += ' '
                elif miolo and tx[:1].isalpha() and re.search(r'\\[A-Za-z]+$', miolo):
                    miolo += ' '
                miolo += tx
            if resolve and ('[?]' in miolo or (GATILHO_EXTRA and GATILHO_EXTRA(miolo))):
                caixa = (min(toks[m]['x0'] for m in range(a, b + 1)), min(toks[m]['top'] for m in range(a, b + 1)), max(toks[m]['x1'] for m in range(a, b + 1)), max(toks[m]['bottom'] for m in range(a, b + 1)))
                try:
                    lido = resolve(caixa)
                except Exception:
                    lido = None
                if lido:
                    miolo = lido
            texto += (' ' if (texto and esp[a]) else '') + '$' + miolo.strip() + '$'
            k = b + 1
        else:
            texto += (' ' if (texto and esp[k]) else '') + ('[?]' if toks[k]['t'] == '�' else toks[k]['t'])
            k += 1
    # sequências absurdas do mesmo símbolo (partes de chaves/limites grandes) viram uma só ocorrência
    texto = re.sub(r'((?:\\[A-Za-z]+ ?|[^\s\\$_^{}0-9.=\-]))(?:\s*\1){5,}', r'\1', texto)
    return texto.strip()
