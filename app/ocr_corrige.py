"""Correções por código dos erros SISTEMÁTICOS do pix2tex (catalogados com testes/ocr_gabarito) e escolhas pela camada de texto do PDF.
corrige_formula(tex, ref): ref = texto (unicode) dos caracteres do PDF naquela fórmula, ou '' (página escaneada)."""
import re

OPS = 'lim sup inf max min sin cos tan cot sec csc log ln exp det tr arg dim ker deg gcd Pr sinh cosh tanh liminf limsup'.split()
_OPS_L = {o.lower(): o for o in OPS}
GREGO = {'alpha': 'α', 'beta': 'β', 'gamma': 'γ', 'delta': 'δ', 'epsilon': 'εϵ', 'varepsilon': 'εϵ', 'zeta': 'ζ', 'eta': 'η', 'theta': 'θϑ', 'vartheta': 'ϑθ', 'iota': 'ι',
         'kappa': 'κ', 'lambda': 'λ', 'mu': 'μ', 'nu': 'ν', 'xi': 'ξ', 'pi': 'πϖ', 'rho': 'ρϱ', 'varrho': 'ϱρ', 'sigma': 'σς', 'tau': 'τ', 'upsilon': 'υ', 'phi': 'φϕ', 'varphi': 'ϕφ',
         'chi': 'χ', 'psi': 'ψ', 'omega': 'ω'}
PARECIDO = {'nu': 'v', 'rho': 'p', 'omega': 'w', 'eta': 'n', 'mu': 'u', 'kappa': 'k', 'chi': 'x', 'iota': 'i', 'tau': 't', 'upsilon': 'u', 'psi': 'y', 'alpha': 'a', 'epsilon': 'e'}


def _grupo(s, i):
    """índice logo depois do grupo {…} que começa em s[i]=='{' (ou -1)"""
    n = 0
    for j in range(i, len(s)):
        if s[j] == '{' and (j == 0 or s[j - 1] != '\\'):
            n += 1
        elif s[j] == '}' and s[j - 1] != '\\':
            n -= 1
            if n == 0:
                return j + 1
    return -1


def _chaves_externas(t):
    """{\\frac{a}{b}} -> \\frac{a}{b} quando o grupo está solto (início, depois de = + - , ( ou espaço), nunca em ^ _ ou argumento de comando"""
    out, i = [], 0
    while i < len(t):
        if t[i] == '{' and re.match(r'\{\s*\\(frac|dfrac|sqrt|binom|hat|bar|overline|tilde|widehat|widetilde|vec|dot)\b', t[i:]):
            ant = ''.join(out).rstrip()[-1:] if out else ''
            fim = _grupo(t, i)
            if fim > 0 and (ant == '' or ant in '=+-,(<>' or ant == '$') and re.match(r'\s*(?:[=+\-,)<>_^(]|\\[A-Za-z]|[A-Za-z0-9]|$)', t[fim:]):
                out.append(t[i + 1:fim - 1].strip()); i = fim; continue
        out.append(t[i]); i += 1
    return ''.join(out)


def _normas(t):
    r"""pares de barras viram \| (norma): \left|\right| ou || no começo (antes de letra/comando) e no fim (depois de letra, antes de _ ^ ) etc.)"""
    NORMA = '\\|'
    t = re.sub(r'\\left\s*\|\s*\\left\s*\|', lambda m: '\\left\\|', t)
    t = re.sub(r'\\right\s*\|\s*\\right\s*\|', lambda m: '\\right\\|', t)
    t = re.sub(r'\\left\s*\\\|(.*?)\\right\s*\\\|', lambda m: NORMA + m.group(1) + NORMA, t, flags=re.S)          # \left\|x\right\| -> \|x\|
    t = re.sub(r'\\left\s*\|\s*\\right\s*\|', lambda m: NORMA, t)
    prof = [0]

    def sem_par(m):                                                  # \right| sem \left| antes = barra dupla de fechar mal lida
        if m.group(0).startswith('\\left'):
            prof[0] += 1
            return m.group(0)
        if prof[0] > 0:
            prof[0] -= 1
            return m.group(0)
        return NORMA
    if '\\|' in t:
        t = re.sub(r'\\left\s*\\?[|(\[{.]|\\right\s*\\?[|)\]}.]', lambda m: sem_par(m) if m.group(0).replace(' ', '') in ('\\right|',) or m.group(0).startswith('\\left') or prof[0] > 0 else m.group(0), t)
    t = re.sub(r'\\left\s*\|\s*\|', lambda m: NORMA, t)
    t = re.sub(r'\|\s*\\right\s*\|', lambda m: NORMA, t)
    achados = []
    for m in re.finditer(r'(?<![\\|])\|\s*\|(?!\|)', t):
        a = t[:m.start()].rstrip()[-1:]
        c = t[m.end():][:1]
        abre = (a == '' or a in '=+-,(<>[{:;') and (c.isalnum() or c == '\\')
        fecha = a != '' and (a.isalnum() or a in '})') and (c == '' or c in '_^)}],=+-<>\\' or c.isspace())
        achados.append((m.start(), m.end(), abre or fecha))
    for s, e, ok in reversed(achados):
        if ok:
            t = t[:s] + NORMA + t[e:]
    return t


def _sem_chaves_da_celula(c):
    """{ x } -> x quando as chaves envolvem a célula inteira"""
    c = c.strip()
    while c.startswith('{') and c.endswith('}'):
        n = 0
        for i, ch in enumerate(c):
            n += (ch == '{') - (ch == '}')
            if n == 0 and i < len(c) - 1:
                return c
        c = c[1:-1].strip()
    return c


def _ambientes(t):
    r"""matrizes/cases/alinhamentos como o MFR e o pix2tex escrevem: \left( \begin{matrix}…\end{matrix} \right) -> pmatrix, células sem chaves, sem \\ no fim"""
    def corpo(s):
        linhas = [l for l in re.split(r'\\\\', s)]
        linhas = [l for l in linhas if l.strip()]
        return r' \\ '.join(' & '.join(_sem_chaves_da_celula(c) for c in re.split(r'(?<!\\)&', l)) for l in linhas)
    amb = {'(': 'pmatrix', '[': 'bmatrix', '|': 'vmatrix', '\\|': 'Vmatrix', '\\{': 'Bmatrix'}

    def matriz(m):
        return '\\begin{%s}' % amb[m.group(1).strip()] + corpo(m.group(2)) + '\\end{%s}' % amb[m.group(1).strip()]
    t = re.sub(r'\\left\s*(\\\||\\\{|\(|\[|\|)\s*\\begin\{(?:matrix|array)\}(?:\{[lcr ]*\})?(.*?)\\end\{(?:matrix|array)\}\s*\\right\s*(?:\\\||\\\}|\)|\]|\||\.)', matriz, t, flags=re.S)
    t = re.sub(r'\\begin\{(cases|aligned|array|matrix|pmatrix|bmatrix|vmatrix)\}(\{[lcr ]*\})?(.*?)\\end\{\1\}',
               lambda m: '\\begin{%s}' % ('aligned' if m.group(1) == 'array' and (m.group(2) or '').replace(' ', '') in ('{l}', '{rl}', '{r}', '') else m.group(1)) + ((m.group(2) or '') if m.group(1) == 'array' and (m.group(2) or '').replace(' ', '') not in ('{l}', '{rl}', '{r}', '') else '')
               + corpo(m.group(3)) + '\\end{%s}' % ('aligned' if m.group(1) == 'array' and (m.group(2) or '').replace(' ', '') in ('{l}', '{rl}', '{r}', '') else m.group(1)), t, flags=re.S)
    return t


# ------------------------------------------------------------------ \begin{cases} e textos dentro de fórmulas (catalogado em testes/ocr_gabarito/cases.txt)
_ACENTUA = {'a': 'á', 'e': 'é', 'i': 'í', 'o': 'ó', 'u': 'ú', 'A': 'Á', 'E': 'É', 'I': 'Í', 'O': 'Ó', 'U': 'Ú'}
_PT_ACENTOS = {'contrario': 'contrário', 'impar': 'ímpar', 'nao': 'não', 'entao': 'então', 'funcao': 'função', 'definicao': 'definição', 'solucao': 'solução',
               'condicao': 'condição', 'caso contrario': 'caso contrário', 'senao': 'senão', 'tambem': 'também', 'numero': 'número', 'unico': 'único'}


def _acentos_pt(s):
    """palavras comuns do português que os motores leem sem acento (só dentro de \text{…})"""
    def f(m):
        w = m.group(0); r = _PT_ACENTOS.get(w.lower())
        return (r[:1].upper() + r[1:] if w[:1].isupper() else r) if r else w
    return re.sub(r'[A-Za-z]+', f, s)


def _monta_pecas(pecas):
    """[('t', texto), ('m', matemática)] -> \text{…} e matemática lado a lado; pontuação solta no fim volta para a matemática (x\ge 0,)"""
    pecas = [list(x) for x in pecas if x[1].strip() or (x[0] == 't' and x[1])]
    if len(pecas) >= 2 and pecas[-1][0] == 't' and pecas[-2][0] == 'm' and re.fullmatch(r'\s*[.,;:]+\s*', pecas[-1][1]):
        pecas[-2][1] = pecas[-2][1].strip() + pecas[-1][1].strip(); pecas.pop()
    out = []
    for k, (tipo, s) in enumerate(pecas):
        if tipo == 't':
            out.append('\\text{' + _acentos_pt(s) + '}' if s.strip() else '\\ ')
        else:
            out.append(s.strip())
    return ' '.join(out) if any(x[0] == 'm' for x in pecas) else ''.join(out)


def _texto_cifrao(corpo):
    """\text{se $x\geq 0$,} -> \text{se } x\geq 0, (o TexTeller mete $…$ dentro do \text)"""
    partes = corpo.split('$')
    if len(partes) < 3 or len(partes) % 2 == 0:
        return None
    return _monta_pecas([('t' if k % 2 == 0 else 'm', s) for k, s in enumerate(partes)])


def _texto_espacado(corpo):
    r"""\mathrm{ i f ~ n ~ i s ~ e v e n } (MFR: letras separadas, ~ = espaço entre palavras) -> \text{if } n \text{ is even}; palavras de 1 letra (menos a, e, o) são variáveis"""
    if re.search(r'[\\{}$]', corpo) or '~' not in corpo or not re.search(r'[A-Za-zÀ-ÿ\']\s+[A-Za-zÀ-ÿ\']', corpo):
        return None
    ini, fim = corpo.strip().startswith('~'), corpo.strip().endswith('~')
    palavras = [re.sub(r'\s+', '', w) for w in corpo.split('~')]
    palavras = [re.sub(r"'([aeiouAEIOU])", lambda m: _ACENTUA[m.group(1)], w) for w in palavras if w]
    if not palavras:
        return None
    pecas, atual = [], []
    for w in palavras:
        if len(w) == 1 and w.isalpha() and w not in 'aeoAEO' and len(palavras) > 1:
            if atual:
                pecas.append(('t', ' '.join(atual) + ' ')); atual = []
            pecas.append(('m', w))
        else:
            atual.append(w)
    if atual:
        pecas.append(('t', (' ' if pecas and pecas[-1][0] == 'm' else '') + ' '.join(atual)))
    if pecas and pecas[0][0] == 't' and ini:
        pecas[0] = ('t', ' ' + pecas[0][1])
    if pecas and pecas[-1][0] == 't' and fim:
        pecas[-1] = ('t', pecas[-1][1] + ' ')
    if len(pecas) == 1 and pecas[0][0] == 't':
        return '\\text{' + _acentos_pt(pecas[0][1]) + '}'
    return _monta_pecas(pecas)


def _textos(t):
    def f(m):
        r = _texto_cifrao(m.group(2)) if '$' in m.group(2) else _texto_espacado(m.group(2))
        if r is None:
            return '\\' + m.group(1) + '{' + _acentos_pt(m.group(2)) + '}' if m.group(1) in ('text', 'textrm', 'mbox') else m.group(0)
        return r
    return re.sub(r'\\(text|textrm|mathrm|mbox)\s*\{([^{}]*)\}', f, t)


def _corpo_cases(s):
    """linhas e células de um sistema: tira \\ do fim, células vazias ({} do alinhamento do MFR) e chaves em volta da célula"""
    linhas = [l for l in re.split(r'\\\\', s) if l.strip()]
    saida = []
    for l in linhas:
        cel = []
        for c in re.split(r'(?<!\\)&', l):
            while True:
                antes = c
                c = _sem_chaves_da_celula(c)
                c = re.sub(r'^\{\s*\}\s*', '', c.strip())
                if c == antes:
                    break
            if c.strip():
                cel.append(c.strip())
        saida.append(cel)
    if saida and len({len(c) for c in saida}) == 1:
        return r' \\ '.join(' & '.join(c) for c in saida)
    return r' \\ '.join(' & '.join(c) for c in saida)


_CASES_RE = re.compile(r'\\left\s*\\\{\s*\\begin\{(array|matrix|aligned|align\*?|cases)\}(?:(?<=array\})\s*\{[lcr\s]+\})?(.*?)\\end\{\1\}\s*\\right\s*\.', re.S)


def _cases(t):
    r"""\left\{ \begin{array}{l}…\end{array} \right.  (e matrix/aligned, que o MFR usa) -> \begin{cases}…\end{cases}, sem células vazias"""
    t = _CASES_RE.sub(lambda m: '\\begin{cases}' + _corpo_cases(m.group(2)) + '\\end{cases}', t)
    return t



def corrige_formula(tex, ref=''):
    t = tex.strip()
    if not t:
        return t
    t = _textos(t)
    t = _cases(t)
    t = re.sub(r'\\(textrm|mathrm|text|operatorname\*?)\s*\{\s*([A-Za-z](?:\s+[A-Za-z])+)\s*\}', lambda m: '\\' + m.group(1) + '{' + re.sub(r'\s+', '', m.group(2)) + '}', t)          # \textrm{S u p} -> \textrm{Sup}
    t = re.sub(r'\\(?:stackrel|overset)\s*\{\s*\\(?:textrm|mathrm|text|operatorname\*?)\s*\{\s*([A-Za-z]+)\s*\}\s*\}\s*(?=_)',
               lambda m: ('\\' + _OPS_L[m.group(1).lower()] + ' ') if m.group(1).lower() in _OPS_L else m.group(0), t)          # \stackrel{\textrm{Sup}}_{x} -> \sup_{x}
    t = re.sub(r'\\(mathcal|mathbb|mathbf)\s+([A-Za-z])(?![A-Za-z])', r'\\\1{\2}', t)                 # \mathcal D -> \mathcal{D}
    t = re.sub(r'\s+(?=[_^])', '', t)
    # fontes antigas/atalhos -> comandos padrão
    t = re.sub(r'\{\s*\\cal\s+([A-Za-z])\s*\}', r'\\mathcal{\1}', t)
    t = re.sub(r'\{\s*\\bf\s+([A-Za-z0-9]+)\s*\}', r'\\mathbf{\1}', t)
    t = re.sub(r'\\(?:operatorname\*?|mathrm|rm|text)\s*\{\s*([A-Za-z]+)\s*\}', lambda m: ('\\' + _OPS_L[m.group(1).lower()] + ' ') if m.group(1).lower() in _OPS_L else m.group(0), t)
    t = re.sub(r'\\operatorname\*?\s*\{\s*([A-Za-z]+)\s*\}', lambda m: ('\\' + _OPS_L[m.group(1).lower()] + ' ') if m.group(1).lower() in _OPS_L else m.group(0), t)
    t = re.sub(r'(\\cdot\s*){2,3}', r'\\cdots ', t)                                     # \cdot\cdot\cdot -> \cdots
    t = _ambientes(t)
    t = re.sub(r'\\root\s*(\{[^{}]*\}|\w+)\s*\\of\s*', lambda m: '\\sqrt[' + m.group(1).strip('{}') + ']', t)          # \root 3 \of {x} -> \sqrt[3]{x}
    t = re.sub(r'\\not\s*(\\to|=|\\rightarrow)', lambda m: '\\neq', t)                  # \not\to é o \neq mal lido
    t = _normas(t)
    t = _chaves_externas(t)
    t = re.sub(r'\\,\s*d\s+([A-Za-z])\b', r'\\,d\1', t)                                  # \, d x -> \,dx
    t = re.sub(r'\\left\s*\(\s*\\begin\{array\}\{[lcr ]+\}(.*?)\\end\{array\}\s*\\right\s*\)', r'\\begin{pmatrix}\1\\end{pmatrix}', t, flags=re.S)
    t = re.sub(r'\\left\s*\[\s*\\begin\{array\}\{[lcr ]+\}(.*?)\\end\{array\}\s*\\right\s*\]', r'\\begin{bmatrix}\1\\end{bmatrix}', t, flags=re.S)
    t = re.sub(r'\\left\s*\\\{\s*\\begin\{array\}\{[lcr ]+\}(.*?)\\end\{array\}\s*\\right\s*\.', r'\\begin{cases}\1\\end{cases}', t, flags=re.S)
    t = re.sub(r'\\begin\{array\}\{\s*r\s*l\s*\}(.*?)\\end\{array\}', r'\\begin{aligned}\1\\end{aligned}', t, flags=re.S)
    if ref:
        t = _com_ref(t, ref)
    return _compacta(t)


def _compacta(t):
    r"""tira os espaços que o MFR põe entre todos os símbolos (x ^ { 2 } -> x^{2}), mantendo o que importa: depois de \comando antes de letra e o texto dentro de \text{…}"""
    guardados = []

    def guarda(m):
        corpo = re.sub(r'\s+', ' ', m.group(2))
        guardados.append('\\' + m.group(1) + '{' + (corpo if m.group(1) in ('text', 'textrm', 'mbox') else corpo.strip()) + '}')
        return '\x00%d\x00' % (len(guardados) - 1)
    t = re.sub(r'\\(text|textrm|mathrm|mbox)\s*\{([^{}]*)\}', guarda, t)
    out, ant = [], ''
    for m in re.finditer(r'\\[A-Za-z]+|\\.|\s+|\x00\d+\x00|.', t, flags=re.S):
        k = m.group(0)
        if k.isspace():
            ant = ant + ' ' if ant and not ant.endswith(' ') else ant
            if out:
                out.append(None)          # marca de espaço: só vale entre \comando e letra
            continue
        if out and out[-1] is None:
            out.pop()
            prev = next((x for x in reversed(out) if x is not None), '')
            if re.fullmatch(r'\\[A-Za-z]+', prev) and re.match(r'[A-Za-z]', k):
                out.append(' ')
            elif re.fullmatch(r'\\[A-Za-z]+', prev) and k.startswith('\x00'):
                out.append(' ')
            elif prev.startswith('\x00') and k.isalnum():
                out.append(' ')
            elif k in (r'\\',) or prev == r'\\':
                out.append(' ')
            elif prev.endswith('&') or k == '&':
                out.append(' ')
        out.append(k)
    s = ''.join(x for x in out if x is not None)
    return re.sub(r'\x00(\d+)\x00', lambda m: guardados[int(m.group(1))], s).strip()


def _com_ref(t, ref):
    """escolhas pela camada de texto do PDF: símbolo que o PDF não tem e um parecido que tem"""
    letras = set(ref)
    for nome, uni in GREGO.items():
        if re.search(r'\\' + nome + r'(?![A-Za-z])', t) and not any(u in letras for u in uni):
            par = PARECIDO.get(nome)
            if par and par in letras:
                t = re.sub(r'\\' + nome + r'(?![A-Za-z])\s*', par, t)
    def mc(m):
        c = m.group(1)
        return c.lower() if c not in letras and c.lower() in letras and c.upper() not in letras else m.group(0)
    t = re.sub(r'\\mathcal\s*\{\s*([A-Z])\s*\}', mc, t)
    return _letras(t, ref)


def _letras(t, ref):
    r"""letras soltas (fora de comandos): caixa trocada (U por u) e, se UMA letra lida não existe no PDF e UMA letra do PDF não foi lida, uma é a outra (x lido como \mathcal{D})"""
    from collections import Counter
    sem_cmd = re.sub(r'\\[A-Za-z]+', ' ', t)
    saida = Counter(re.findall(r'[A-Za-z]', re.sub(r'\\(?:mathcal|mathbb|mathbf)\s*\{([A-Za-z])\}', r'\1', sem_cmd)))
    no_pdf = Counter(c for c in ref if c.isascii() and c.isalpha())
    if not no_pdf:
        return t
    for c in list(saida):                                           # caixa: o PDF só tem a outra
        o = c.swapcase()
        if c not in no_pdf and o in no_pdf and (o not in saida or saida[o] == 0):
            t = re.sub(r'(?<![\\A-Za-z{])' + c + r'(?![A-Za-z])', o, t)
    sem_cmd = re.sub(r'\\[A-Za-z]+', ' ', t)
    saida = Counter(re.findall(r'[A-Za-z]', re.sub(r'\\(?:mathcal|mathbb|mathbf)\s*\{([A-Za-z])\}', r'\1', sem_cmd)))
    a_mais, a_menos = [c for c in saida if c not in no_pdf], [c for c in no_pdf if c not in saida]
    if len(a_mais) == 1 and len(a_menos) == 1:                      # voto: só há uma troca possível
        e, f = a_mais[0], a_menos[0]
        t = re.sub(r'\\(mathcal|mathbb|mathbf)\s*\{\s*' + e + r'\s*\}', f, t)
        t = re.sub(r'(?<![\\A-Za-z{])' + e + r'(?![A-Za-z])', f, t)
    return t
