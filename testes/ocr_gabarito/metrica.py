"""Normalização e distância para comparar LaTeX: escrita diferente da MESMA fórmula não conta como erro
(chaves, \\left/\\right, \\mathrm vs \\operatorname, \\hat vs \\widehat, "d x" vs "dx", \\leq vs \\le …).
Obs.: as chaves são ignoradas, então x_{n+1} e x_n+1 não se distinguem (aceitável para medir fidelidade de símbolos)."""
import re

OPS = 'lim sup inf max min sin cos tan cot sec csc log ln exp det tr arg dim ker deg gcd Pr sinh cosh tanh liminf limsup'.split()
EQUIV = {r'\dfrac': r'\frac', r'\tfrac': r'\frac', r'\leq': r'\le', r'\geq': r'\ge', r'\to': r'\rightarrow', r'\ne': r'\neq', r'\varnothing': r'\emptyset',
         r'\gets': r'\leftarrow', r'\dots': r'\ldots', r'\cdots': r'\ldots', r'\hdots': r'\ldots', r'\ldotp': '.', r'\cdot\cdot\cdot': r'\ldots',
         r'\lbrace': '{', r'\rbrace': '}', r'\mid': '|', r'\vert': '|', r'\Vert': r'\|', r'\prime': "'", r'\widehat': r'\hat', r'\widetilde': r'\tilde',
         r'\bar': r'\overline', r'\triangle': r'\Delta', r'\boldsymbol': r'\mathbf', r'\bf': r'\mathbf', r'\implies': r'\Rightarrow', r'\iff': r'\Leftrightarrow',
         r'\longrightarrow': r'\rightarrow', r'\Longrightarrow': r'\Rightarrow', r'\land': r'\wedge', r'\lor': r'\vee', r'\lnot': r'\neg', r'\setminus': r'\backslash'}
IGNORA = {r'\,', r'\;', r'\!', r'\:', r'\ ', r'\quad', r'\qquad', '~', r'\displaystyle', r'\textstyle', r'\scriptstyle', r'\limits', r'\nolimits', r'\mathop',
          '{', '}', r'\left', r'\right', r'\big', r'\Big', r'\bigg', r'\Bigg', r'\bigl', r'\bigr', r'\Bigl', r'\Bigr', r'\biggl', r'\biggr', r'\mathit', r'\textit', r'\mathcal_', '.'}
_TOK = re.compile(r'\\[A-Za-z]+\*?|\\.|[A-Za-z]|\d|\S')


def _ops(t):
    def f(m):
        nome = m.group(2)
        return '\\' + nome + ' ' if nome in OPS else ' '.join(nome)
    return re.sub(r'\\(operatorname\*?|mathrm|text|textrm|rm|mathsf|textsf)\s*\{\s*([A-Za-z]+)\s*\}', f, t)


def tokens(t):
    t = t.strip()
    t = re.sub(r'^\\\[|\\\]$|^\$|\$$', '', t).strip()
    t = _ops(t)
    t = re.sub(r'\\(mathbb|mathbf|mathcal|mathscr|mathfrak|boldsymbol)\s*\{\s*([^{}]*)\s*\}', lambda m: ' '.join('\\' + m.group(1) + ' ' + c for c in m.group(2) if not c.isspace()), t)
    t = re.sub(r'\\(mathbb|mathbf|mathcal|mathscr|mathfrak)\s+([A-Za-z])', r'\\\1 \2', t)
    out = []
    for k in _TOK.findall(t):
        k = EQUIV.get(k, k)
        if k in IGNORA or k == '':
            continue
        out.append(k)
    j = ' '.join(out)
    j = j.replace(r'\ldots \ldots \ldots', r'\ldots').replace(r'\ldots \ldots', r'\ldots')
    return j.split()


def normaliza(t):
    return ' '.join(tokens(t))


def dist_edicao(a, b):
    """Levenshtein entre listas de tokens"""
    n, m = len(a), len(b)
    d = list(range(m + 1))
    for i in range(1, n + 1):
        p, d[0] = d[0], i
        for j in range(1, m + 1):
            p, d[j] = d[j], min(d[j] + 1, d[j - 1] + 1, p + (a[i - 1] != b[j - 1]))
    return d[m]
