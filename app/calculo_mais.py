# -*- coding: utf-8 -*-
"""WTeX — mais operações de cálculo simbólico com passos (só SymPy, nada para baixar).

Cada operação recebe o texto LaTeX do usuário e devolve o mesmo formato de ferramentas.calcular:
  {'ok': True, 'variavel', 'tex', 'texto', 'entrada_tex', 'passos': [...]}  ou  {'ok': False, 'erro'}
Operações: fracoes_parciais, desigualdade, det, inversa, posto, transposta, autovalores, edo, soma, convergencia,
           integral_multipla, gradiente, hessiana, implicita, divisao, mdc, complexo
"""
import re
import sympy as sp
import conferir as C
import passos as PS
from passos import P, L, M_, LIMITE_PASSOS

OPS_MAIS = ['fracoes_parciais', 'desigualdade', 'det', 'inversa', 'posto', 'transposta', 'autovalores', 'edo', 'soma', 'convergencia',
            'integral_multipla', 'gradiente', 'hessiana', 'implicita', 'divisao', 'mdc', 'complexo', 'laplace', 'laplace_inversa', 'fourier']


class Erro(Exception):
    pass


def _prep(tex, texto_doc):
    C._DOM['reais'] = True
    C._MACROS.clear()
    C._MACROS.update(C.le_macros(texto_doc or ''))
    simb = {'__euler__': bool(re.search(r'(?<![A-Za-z\\])e\^|\\exp\b', tex + (texto_doc or '')))}
    tex = re.sub(r'^\s*(\$\$?|\\\[|\\\()|(\$\$?|\\\]|\\\))\s*$', '', tex.strip())
    tex = re.sub(r'\\label\{[^}]*\}', '', tex)
    return tex, simb


def _tr(s, simb):
    try:
        return C.traduz(s, simb)
    except C.Nao as e:
        raise Erro('Não consegui interpretar “%s”: %s' % (s.strip()[:60], e))
    except Exception as e:
        raise Erro('Não consegui interpretar “%s” (%s)' % (s.strip()[:60], type(e).__name__))


def _lado_direito(tex, simb):
    partes = C.divide_relacoes(C.limpa(tex))
    return _tr(partes[0][0] if len(partes) == 1 else partes[-1][0], simb)


def _var(expr, variavel, pref=('x', 't', 's', 'y', 'z', 'k', 'n')):
    if variavel and variavel.strip():
        nome = variavel.strip().lstrip('\\')
        return next((s for s in expr.free_symbols if s.name == nome), sp.Symbol(nome, real=True))
    livres = sorted(expr.free_symbols, key=lambda s: s.name)
    if not livres:
        return sp.Symbol('x', real=True)
    return next((s for p in pref for s in livres if s.name == p), livres[0])


def _ok(variavel, tex_res, texto, entrada=None, passos=None, com=True, extra=None):
    r = {'ok': True, 'variavel': variavel, 'tex': tex_res, 'texto': str(texto)}
    if entrada:
        r['entrada_tex'] = entrada
    if com and passos:
        r['passos'] = passos
    if extra:
        r.update(extra)
    return r


def _inteiro(sym_expr, k):
    """k real -> k inteiro positivo (limites e somatórios mais robustos)"""
    kk = sp.Symbol(k.name, integer=True, positive=True)
    return sym_expr.xreplace({k: kk}), kk


# ====================================================================== frações parciais
LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'


def passos_apart(expr, x):
    out = [P('expressão original', L(expr), 0)]
    num, den = sp.fraction(sp.together(expr))
    if den.is_number or not den.has(x):
        out.append(P('não é uma fração com polinômio no denominador', L(expr), 0))
        return out, expr
    res = sp.apart(expr, x)
    pn, pd = sp.Poly(num, x), sp.Poly(den, x)
    quociente = sp.S.Zero
    if pn.degree() >= pd.degree():
        q, r = sp.div(pn, pd)
        quociente, num = q.as_expr(), r.as_expr()
        out.append(P('grau do numerador ≥ grau do denominador: divide os polinômios primeiro', L(sp.Mul(pn.as_expr(), 1 / pd.as_expr(), evaluate=False)) + ' = ' + L(quociente) + (r' + \frac{%s}{%s}' % (L(num), L(den)) if num != 0 else ''), 0))
        if num == 0:
            out.append(P('resultado', L(expr) + ' = ' + L(res), 0))
            return out, res
    c0, fatores = sp.factor_list(den)
    out.append(P('fatorando o denominador', L(den) + ' = ' + L(sp.factor(den)), 0))
    num = sp.simplify(num / c0)
    den_u = sp.Mul(*[f ** m for f, m in fatores])
    idx = 0
    termos, coefs = [], []
    for f, m in fatores:
        d = sp.degree(f, x)
        for j in range(1, m + 1):
            cs = [sp.Symbol(LETRAS[(idx + i) % len(LETRAS)]) for i in range(d)]
            idx += d
            coefs += cs
            poli = sum(c * x ** (d - 1 - i) for i, c in enumerate(cs))
            termos.append(poli / f ** j)
    ansatz = sp.Add(*termos)
    out.append(P('forma das frações parciais (um termo para cada fator; fator repetido gera uma potência a cada grau)', r'\frac{%s}{%s} = %s' % (L(num), L(den_u), ' + '.join(L(t) for t in termos)), 0))
    rhs = sp.expand(sp.cancel(ansatz * den_u))
    out.append(P('multiplicando os dois lados pelo denominador', L(num) + ' = ' + L(rhs), 0))
    eqs = sp.Poly(sp.expand(num - rhs), x).all_coeffs()
    out.append(P('igualando os coeficientes de cada potência de %s' % M_(x), r'\begin{cases} ' + r' \\ '.join(L(sp.Eq(e, 0)) for e in eqs if e != 0) + r' \end{cases}', 0))
    sol = sp.solve(eqs, coefs, dict=True)
    if sol:
        sol = sol[0]
        out.append(P('resolvendo o sistema', ',\\ '.join('%s = %s' % (L(c), L(sol.get(c, c))) for c in coefs), 0))
        final = quociente + ansatz.subs(sol)
        out.append(P('substituindo os coeficientes', L(expr) + ' = ' + L(final), 0))
    out.append(P('resultado', L(expr) + ' = ' + L(res), 0))
    return out, res


def op_fracoes_parciais(tex, simb, variavel, com):
    expr = _lado_direito(tex, simb)
    x = _var(expr, variavel)
    passos, res = passos_apart(expr, x)
    return _ok(x.name, L(res), res, L(expr), passos, com)


# ====================================================================== desigualdades
def passos_desigualdade(f, rel, x):
    out = []
    simbolo = {'<': '<', '<=': r'\le', '>': '>', '>=': r'\ge'}[rel]
    out.append(P('passando tudo para o lado esquerdo', L(f) + ' ' + simbolo + ' 0', 0))
    junto = sp.together(f)
    num, den = sp.fraction(junto)
    out.append(P('fatorando numerador e denominador (os sinais dependem dos fatores)', r'\frac{%s}{%s}' % (L(sp.factor(num)), L(sp.factor(den))) if den != 1 else L(sp.factor(num)), 0))
    crit_n = sorted(set(sp.solve(num, x)), key=lambda z: float(sp.N(z))) if num.has(x) else []
    crit_d = sorted(set(sp.solve(den, x)), key=lambda z: float(sp.N(z))) if den.has(x) else []
    crit = sorted(set(crit_n + crit_d), key=lambda z: float(sp.N(z)))
    if crit:
        out.append(P('pontos críticos: raízes do numerador (f = 0) e do denominador (f não existe)', ',\\ '.join(L(c) + (r'\ (\text{num.})' if c in crit_n else r'\ (\text{den.})') for c in crit), 0))
    pontos = [-sp.oo] + crit + [sp.oo]
    linhas = []
    for i in range(len(pontos) - 1):
        lo, hi = pontos[i], pontos[i + 1]
        if lo == -sp.oo and hi == sp.oo:
            t = sp.Integer(0)
        elif lo == -sp.oo:
            t = sp.floor(sp.N(hi)) - 1
        elif hi == sp.oo:
            t = sp.floor(sp.N(lo)) + 1
        else:
            t = sp.nsimplify((sp.N(lo) + sp.N(hi)) / 2, rational=True, tolerance=1e-3)
        t = sp.nsimplify(t)
        v = sp.simplify(f.subs(x, t))
        sinal = '+' if v > 0 else ('-' if v < 0 else '0')
        linhas.append((lo, hi, t, v, sinal))
        out.append(P('sinal em %s: testando %s = %s' % (M_(sp.Interval.open(lo, hi)), M_(x), M_(t)), r'f\left(%s\right) = %s \;\Rightarrow\; \text{sinal } %s' % (L(t), L(v), sinal), 1))
    out.append(P('quadro de sinais', r'\begin{array}{%s} %s \\ \hline %s \end{array}' % ('|'.join('c' * len(linhas)), ' & '.join(L(sp.Interval.open(a, b)) for a, b, *_ in linhas), ' & '.join('%s' % s[4] for s in linhas)), 0))
    sol = sp.solve_univariate_inequality(sp.Rel(f, 0, rel), x, relational=False)
    out.append(P('quais intervalos satisfazem $%s 0$ (extremos: incluídos só se a desigualdade for ≤ ou ≥ e a função existir ali)' % simbolo, L(x) + r' \in ' + L(sol), 0))
    return out, sol


def op_desigualdade(tex, simb, variavel, com):
    partes = C.divide_relacoes(C.limpa(tex))
    if len(partes) != 2 or partes[1][1] not in ('<', '<=', '>', '>='):
        raise Erro('Escreva uma desigualdade com <, ≤, > ou ≥ (ex.: \\frac{x-1}{x+2} \\ge 0).')
    f = _tr(partes[0][0], simb) - _tr(partes[1][0], simb)
    x = _var(f, variavel)
    passos, sol = passos_desigualdade(f, partes[1][1], x)
    return _ok(x.name, L(x) + r' \in ' + L(sol), sol, None, passos, com)


# ====================================================================== matrizes
_MAT = re.compile(r'\\begin\{([pbvBV]?matrix|array)\}(\{[^}]*\})?(.*?)\\end\{\1\}', re.S)


def le_matriz(tex, simb):
    m = _MAT.search(tex)
    corpo = m.group(3) if m else tex
    linhas = [l.strip() for l in re.split(r'\\\\|\n|;', corpo) if l.strip()]
    if not linhas:
        raise Erro('Escreva a matriz, ex.: \\begin{pmatrix} 1 & 2 \\\\ 3 & 4 \\end{pmatrix}')
    cel = [[_tr(c, simb) for c in re.split(r'&', l) if c.strip()] for l in linhas]
    n = {len(r) for r in cel}
    if len(n) != 1:
        raise Erro('Todas as linhas da matriz precisam ter o mesmo número de colunas.')
    return sp.Matrix(cel)


def _mat_tex(M, coef=None):
    coef = M.cols if coef is None else coef
    col = 'c' * coef + (('|' + 'c' * (M.cols - coef)) if M.cols > coef else '')
    return r'\left[\begin{array}{%s} %s \end{array}\right]' % (col, r' \\ '.join(' & '.join(L(M[i, j]) for j in range(M.cols)) for i in range(M.rows)))


def _gauss_jordan(M, coef, out, nivel):
    """reduz as primeiras `coef` colunas a escada reduzida, anotando cada operação; devolve (M, pivôs)"""
    M = M.copy()
    lin = 0
    pivos = []
    for col in range(coef):
        r = next((i for i in range(lin, M.rows) if M[i, col] != 0), None)
        if r is None:
            continue
        if r != lin:
            M.row_swap(r, lin)
            out.append(P('troca das linhas L%d ↔ L%d' % (lin + 1, r + 1), _mat_tex(M, coef), nivel))
        p = M[lin, col]
        if p != 1:
            M[lin, :] = M[lin, :] / p
            out.append(P('L%d ← L%d ÷ (%s)' % (lin + 1, lin + 1, sp.sstr(p)), _mat_tex(M, coef), nivel))
        for i in range(M.rows):
            if i != lin and M[i, col] != 0:
                m = M[i, col]
                M[i, :] = M[i, :] - m * M[lin, :]
                out.append(P('L%d ← L%d − (%s)·L%d' % (i + 1, i + 1, sp.sstr(m), lin + 1), _mat_tex(M, coef), nivel))
        pivos.append(col)
        lin += 1
        if len(out) >= LIMITE_PASSOS * 2:
            break
    return M, pivos


def _quadrada(M):
    if M.rows != M.cols:
        raise Erro('Esta operação pede uma matriz quadrada (%d×%d não serve).' % (M.rows, M.cols))


def passos_det(M):
    n = M.rows
    out = [P('matriz', L(M) if False else _mat_tex(M), 0)]
    if n == 1:
        out.append(P('matriz 1×1: o determinante é o próprio elemento', r'\det = %s' % L(M[0, 0]), 0))
    elif n == 2:
        a, b, c, d = M[0, 0], M[0, 1], M[1, 0], M[1, 1]
        out.append(P('matriz 2×2: det = ad − bc', r'\det = %s\cdot%s - %s\cdot%s = %s' % (PS._par(a), PS._par(d), PS._par(b), PS._par(c), L(sp.simplify(a * d - b * c))), 0))
    elif n == 3:
        m = M
        pos = [(0, 0, 1, 1, 2, 2), (0, 1, 1, 2, 2, 0), (0, 2, 1, 0, 2, 1)]
        neg = [(0, 2, 1, 1, 2, 0), (0, 0, 1, 2, 2, 1), (0, 1, 1, 0, 2, 2)]
        tp = [r'%s\cdot%s\cdot%s' % (PS._par(m[a, b]), PS._par(m[c, d]), PS._par(m[e, f])) for a, b, c, d, e, f in pos]
        tn = [r'%s\cdot%s\cdot%s' % (PS._par(m[a, b]), PS._par(m[c, d]), PS._par(m[e, f])) for a, b, c, d, e, f in neg]
        out.append(P('regra de Sarrus: soma das diagonais principais − soma das diagonais secundárias', r'\det = %s - \left(%s\right)' % (' + '.join(tp), ' + '.join(tn)), 0))
        out.append(P('efetuando', r'\det = %s' % L(M.det()), 0))
    else:
        # expansão de Laplace pela linha (ou coluna) com mais zeros
        zl = [sum(1 for j in range(n) if M[i, j] == 0) for i in range(n)]
        zc = [sum(1 for i in range(n) if M[i, j] == 0) for j in range(n)]
        por_linha = max(zl) >= max(zc)
        k = zl.index(max(zl)) if por_linha else zc.index(max(zc))
        termos, tex_t = [], []
        for t in range(n):
            i, j = (k, t) if por_linha else (t, k)
            if M[i, j] == 0:
                continue
            menor = M.minor_submatrix(i, j)
            cof = (-1) ** (i + j) * M[i, j] * menor.det()
            termos.append(cof)
            tex_t.append(r'(-1)^{%d+%d}\cdot %s \cdot \det %s' % (i + 1, j + 1, PS._par(M[i, j]), _mat_tex(menor)))
        out.append(P('expansão de Laplace pela %s %d (a que tem mais zeros)' % ('linha' if por_linha else 'coluna', k + 1), r'\det = ' + ' + '.join(tex_t), 0))
        out.append(P('calculando cada cofator (determinantes menores)', ' + '.join(L(t) for t in termos) + ' = ' + L(sp.simplify(sum(termos))), 1))
    d = sp.simplify(M.det())
    out.append(P('resultado' + (' (≠ 0: a matriz é invertível)' if d != 0 else ' (= 0: matriz singular, não tem inversa)'), r'\det = %s' % L(d), 0))
    return out, d


def op_matriz(op, tex, simb, variavel, com):
    M = le_matriz(tex, simb)
    entrada = _mat_tex(M)
    if op == 'transposta':
        T = M.T
        passos = [P('matriz', entrada, 0), P('trocando linhas por colunas: (Aᵀ)ᵢⱼ = Aⱼᵢ', _mat_tex(T), 0)]
        return _ok('', _mat_tex(T), T, entrada + '^{T}', passos, com)
    if op == 'det':
        _quadrada(M)
        passos, d = passos_det(M)
        return _ok('', L(d), d, r'\det' + entrada, passos, com)
    if op == 'inversa':
        _quadrada(M)
        passos, inv = passos_inversa(M)
        if inv is None:
            r = _ok('', r'\text{a matriz não tem inversa (det = 0)}', 'singular', entrada, passos, com)
            r['rel'] = r'\;:\;'
            return r
        return _ok('', _mat_tex(inv), inv, entrada + '^{-1}', passos, com)
    if op == 'posto':
        out = [P('matriz', entrada, 0)]
        R, pivos = _gauss_jordan(M, M.cols, out, 1)
        out.append(P('forma escalonada reduzida: o posto é o número de linhas não nulas (pivôs)', _mat_tex(R), 0))
        out.append(P('resultado', r'\operatorname{posto}(A) = %d' % len(pivos), 0))
        return _ok('', '%d' % len(pivos), len(pivos), r'\operatorname{posto}' + entrada, out, com)
    if op == 'autovalores':
        _quadrada(M)
        passos, res = passos_autovalores(M)
        r = _ok('', res[0], res[1], entrada, passos, com)
        r['rel'] = r'\;\Rightarrow\;'          # a matriz não "é igual" aos autovalores
        return r
    raise Erro('Operação desconhecida: ' + op)


def passos_inversa(M):
    n = M.rows
    out = [P('matriz', _mat_tex(M), 0)]
    d = sp.simplify(M.det())
    out.append(P('o determinante precisa ser diferente de zero', r'\det = %s' % L(d), 0))
    if d == 0:
        out.append(P('det = 0: a matriz é singular, não existe inversa', '', 0))
        return out, None
    aug = M.row_join(sp.eye(n))
    out.append(P('montando [A | I] e aplicando operações elementares até obter [I | A⁻¹]', _mat_tex(aug, n), 0))
    R, pivos = _gauss_jordan(aug, n, out, 1)
    inv = R[:, n:]
    out.append(P('o lado direito é a inversa', r'A^{-1} = ' + _mat_tex(inv), 0))
    out.append(P('conferindo: A·A⁻¹ = I', r'A \cdot A^{-1} = ' + _mat_tex(sp.simplify(M * inv)), 1))
    return out, inv


def passos_autovalores(M):
    n = M.rows
    lam = sp.Symbol('lambda')
    out = [P('matriz', _mat_tex(M), 0)]
    B = M - lam * sp.eye(n)
    out.append(P('autovalores λ são as raízes de det(A − λI) = 0', r'A - \lambda I = ' + _mat_tex(B), 0))
    pc = sp.expand(B.det())
    out.append(P('polinômio característico', r'p(\lambda) = \det(A - \lambda I) = %s' % L(pc), 0))
    sub, raizes = PS.passos_equacao(pc, lam)
    for pp in sub[1:]:
        pp['nivel'] += 1
    out += sub[1:]
    mult = sp.roots(sp.Poly(pc, lam))
    vecs = []
    for r in sorted(mult, key=lambda z: sp.N(z) if z.is_real else 0):
        m = mult[r]
        N = M - r * sp.eye(n)
        out.append(P('autovetores para λ = %s (multiplicidade %d): resolver (A − λI)v = 0' % (M_(r), m), r'A - \left(%s\right)I = %s' % (L(r), _mat_tex(N)), 0))
        R, _ = _gauss_jordan(N, n, out, 1)
        ns = N.nullspace()
        for v in ns:
            vecs.append((r, m, v))
            out.append(P('vetor do núcleo (autovetor)', r'v = ' + L(sp.simplify(v)), 1))
        if len(ns) < m:
            out.append(P('só %d autovetor(es) independente(s) para multiplicidade %d: a matriz pode não ser diagonalizável' % (len(ns), m), '', 1))
    txt = r'\lambda \in \{' + ', '.join(L(r) + (r'^{(%d)}' % mult[r] if mult[r] > 1 else '') for r in mult) + r'\}'
    completo = txt + r',\quad ' + r',\ '.join(r'v_{%s} = %s' % (L(r), L(sp.simplify(v))) for r, m, v in vecs)          # o resultado mostra também os autovetores
    out.append(P('resultado', completo, 0))
    return out, (completo, str(dict(mult)))


# ====================================================================== EDO
_ORD = {1: r'\xi', 2: r'\zeta', 3: r'\eta'}
_ORD_NOME = {'xi': 1, 'zeta': 2, 'eta': 3}


def _prepara_edo(tex, simb, variavel):
    t = tex
    fn = None
    # notação de Leibniz: \frac{d^2 y}{d x^2}, \frac{dy}{dx}
    def leib(m):
        nonlocal fn
        ordem = int(m.group(1) or 1)
        fn = fn or m.group(2)
        return ' ' + _ORD[min(ordem, 3)] + ' '
    t = re.sub(r'\\frac\s*\{\s*d\s*(?:\^\s*\{?\s*(\d)\s*\}?)?\s*([A-Za-z])\s*\}\s*\{\s*d\s*[A-Za-z]\s*(?:\^\s*\{?\s*\d\s*\}?)?\s*\}', leib, t)
    # notação de apóstrofo: y', y'', y'(x)
    def ap(m):
        nonlocal fn
        fn = fn or m.group(1)
        return ' ' + _ORD[min(len(m.group(2)), 3)] + ' '
    t = re.sub(r"([A-Za-z])((?:'|\\prime|\^\{?\\prime\}?)+)(?:\(\s*[A-Za-z]\s*\))?", lambda m: ap(re.match(r"(.)(.*)", m.group(1) + re.sub(r'\\prime|\^|\{|\}', "'", m.group(2)))), t)
    if fn is None:
        raise Erro("Não achei a derivada: use y', y'' ou \\frac{dy}{dx} na equação diferencial.")
    t = re.sub(r'\b%s\s*\(\s*[A-Za-z]\s*\)' % fn, fn, t)
    partes = C.divide_relacoes(C.limpa(t))
    if len(partes) != 2 or partes[1][1] != '=':
        raise Erro('A equação diferencial precisa ter “=” (ex.: y\' + 2y = x).')
    e = _tr(partes[0][0], simb) - _tr(partes[1][0], simb)
    return e, fn


def passos_edo(eq0, ysym_nome, xname):
    x = sp.Symbol(xname, real=True)
    f = sp.Function(ysym_nome)
    y = f(x)
    Csym = sp.Symbol('C')
    subs = {}
    for s in eq0.free_symbols:
        if s.name == ysym_nome:
            subs[s] = y
        elif s.name in _ORD_NOME:
            subs[s] = sp.Derivative(y, (x, _ORD_NOME[s.name]))
    e = eq0.xreplace(subs)
    # as variáveis x do usuário são Symbol('x', real=True): ok
    eq = sp.Eq(e, 0)
    out = [P('equação diferencial', L(eq), 0)]
    ordem = sp.ode_order(e, y)
    out.append(P('ordem da equação: %d' % ordem, '', 0))
    try:
        dicas = sp.classify_ode(eq, y)
    except Exception:
        dicas = ()
    sol = None
    try:
        sol = sp.dsolve(eq, y)
        todas = list(sol) if isinstance(sol, (list, tuple)) else [sol]
        sol = todas[0]
    except Exception as ex:
        out.append(P('o SymPy não achou solução fechada para esta equação', str(ex)[:120], 0))
        return out, None
    yp = sp.Derivative(y, x)
    if ordem == 1 and '1st_linear' in dicas:
        try:
            ex = sp.expand(e)
            a1 = ex.coeff(yp)
            resto = sp.expand(ex - a1 * yp)
            a0 = resto.coeff(y)
            b = sp.simplify(resto - a0 * y)
            Pf, Q = sp.simplify(a0 / a1), sp.simplify(-b / a1)
            out.append(P('equação linear de 1ª ordem: forma padrão y\' + P(x)y = Q(x)', r"y' + %s\, y = %s" % (PS._par(Pf), L(Q)), 0))
            intP = sp.integrate(Pf, x)
            mu = sp.simplify(sp.exp(intP))
            out.append(P(r'fator integrante $\mu(x) = e^{\int P\,dx}$', r'\mu = e^{\int %s\,dx} = e^{%s}' % (L(Pf), L(intP)) + ('' if L(mu) == 'e^{%s}' % L(intP) else ' = ' + L(mu)), 0))
            out.append(P('multiplicando a equação por μ, o lado esquerdo vira a derivada de (μ·y)', r'\frac{d}{d%s}\left(%s\, y\right) = %s \cdot %s' % (L(x), PS._par(mu), PS._par(mu), PS._par(Q)), 0))
            Iq = sp.integrate(sp.simplify(mu * Q), x)
            out.append(P('integrando os dois lados', r'%s\, y = \int %s\,dx = %s + C' % (PS._par(mu), L(sp.simplify(mu * Q)), L(Iq)), 0))
            out.append(P('isolando y', r'y = %s' % L(sp.simplify((Iq + Csym) / mu)), 0))
        except Exception:
            pass
    elif ordem == 1 and 'separable' in dicas:
        try:
            Y = sp.Symbol('Y')
            p = sp.Symbol('p')
            fx = sp.solve(e.subs(yp, p), p)[0].subs(y, Y)
            sep = sp.separatevars(fx, dict=True, symbols=[x, Y])
            gx = sp.simplify(sep['coeff'] * sep[x])
            hy = sp.simplify(sep[Y])
            out.append(P('equação separável: y\' = g(x)·h(y)', r"y' = %s" % L(sp.simplify(fx.subs(Y, y))), 0))
            out.append(P('separando as variáveis (cada lado com uma só variável)', r'\frac{dy}{%s} = %s\,dx' % (PS._par(hy.subs(Y, y)) if hy != 1 else '1', L(gx)), 0))
            Ly, Rx = sp.integrate(1 / hy, Y), sp.integrate(gx, x)
            out.append(P('integrando os dois lados', r'%s = %s + C' % (L(Ly.subs(Y, y)), L(Rx)), 0))
            zeros = sp.solve(hy, Y)
            if zeros:
                out.append(P(r'atenção: onde h(y) = 0 também há soluções constantes (perdidas na divisão)', ',\\ '.join('y = %s' % L(z) for z in zeros), 1))
        except Exception:
            pass
    elif ordem >= 2 and any(d.startswith('nth_linear_constant_coeff') for d in dicas):
        try:
            r = sp.Symbol('r')
            ex = sp.expand(e)
            coefs = [ex.coeff(sp.Derivative(y, (x, k))) if k > 0 else None for k in range(ordem + 1)]
            resto = ex - sum(coefs[k] * sp.Derivative(y, (x, k)) for k in range(1, ordem + 1))
            coefs[0] = sp.expand(resto).coeff(y)
            g = sp.simplify(-(resto - coefs[0] * y))
            char = sp.expand(sum(coefs[k] * r ** k for k in range(ordem + 1)))
            out.append(P(r'equação linear com coeficientes constantes: tenta $y = e^{rx}$', r'\text{equação característica: } %s = 0' % L(char), 0))
            sub, raizes = PS.passos_equacao(char, r)
            for pp in sub[1:]:
                pp['nivel'] += 1
            out += sub[1:]
            mult = sp.roots(sp.Poly(char, r))
            ci = 0
            partes = []
            for rt in mult:
                for j in range(mult[rt]):
                    pot = x ** j if j else 1
                    if rt.is_real:
                        ci += 1
                        partes.append(r'C_{%d}\,%s e^{%s}' % (ci, L(pot) if j else '', L(rt * x)))
                    elif sp.im(rt) > 0:
                        a, bb = sp.re(rt), sp.im(rt)
                        ci += 2
                        ex_ = r'e^{%s}' % L(a * x) if a != 0 else ''
                        partes.append(r'%s%s\left(C_{%d}\cos(%s) + C_{%d}\sin(%s)\right)' % (L(pot) + r'\,' if j else '', ex_, ci - 1, L(bb * x), ci, L(bb * x)))
            kinds = r'raízes reais distintas: $e^{rx}$; raiz repetida: multiplica por $x$; complexas $a \pm bi$: $e^{ax}(\cos bx,\ \mathrm{sen}\, bx)$'
            out.append(P('solução da parte homogênea (%s)' % kinds, r'y_h = ' + ' + '.join(partes), 0))
            if g != 0:
                cs = {s: 0 for s in sol.rhs.free_symbols if s.name.startswith('C')}
                yp_ = sp.simplify(sol.rhs.subs(cs))
                out.append(P('lado direito ≠ 0: acha-se uma solução particular (coeficientes a determinar)', r'y_p = ' + L(yp_), 0))
                out.append(P('solução geral = homogênea + particular', r'y = y_h + y_p', 1))
        except Exception:
            pass
    else:
        nome = dicas[0] if dicas else 'sem classificação'
        out.append(P('método usado pelo SymPy: ' + nome, '', 0))
    res_tex = (r' \quad\text{ou}\quad ').join(L(s.lhs) + ' = ' + L(s.rhs) for s in todas)
    res_tex = res_tex.replace(L(y), ysym_nome + r'\left(' + L(x) + r'\right)')
    out.append(P('solução geral (C, C₁, C₂ … são constantes arbitrárias)', res_tex, 0))
    return out, todas


def op_edo(tex, simb, variavel, com):
    e, fn = _prepara_edo(tex, simb, variavel)
    xname = (variavel or '').strip() or 'x'
    passos, sol = passos_edo(e, fn, xname)
    if sol is None:
        raise Erro('O SymPy não conseguiu resolver esta equação diferencial.')
    x = sp.Symbol(xname, real=True)
    return _ok(xname, (r' \quad\text{ou}\quad ').join('%s(%s) = %s' % (fn, xname, L(s.rhs)) for s in sol), sol, None, passos, com)


# ====================================================================== somatórios
def _faulhaber(m, n):
    if m == 0:
        return n
    if m == 1:
        return n * (n + 1) / 2
    if m == 2:
        return n * (n + 1) * (2 * n + 1) / 6
    if m == 3:
        return (n * (n + 1) / 2) ** 2
    return sp.summation(sp.Symbol('i', integer=True) ** m, (sp.Symbol('i', integer=True), 1, n))


def passos_soma(expr, k, a, b):
    kk = sp.Symbol(k.name, integer=True)
    f = expr.xreplace({k: kk})
    inf = b in (sp.oo, sp.zoo)
    S = lambda e: r'\sum_{%s=%s}^{%s} %s' % (L(kk), L(a), L(b), e)
    out = [P('somatório', S(L(f)), 0)]
    res = None
    try:
        res = sp.summation(f, (kk, a, b))
    except Exception:
        res = None
    # polinômio
    if f.is_polynomial(kk) and not inf:
        poli = sp.Poly(sp.expand(f), kk)
        termos = [(c, m[0]) for m, c in poli.terms()]
        lin = ' + '.join((PS._par(c) + r' \cdot ' if c != 1 else '') + S(L(kk) + ('^{%d}' % m if m > 1 else '') if m > 0 else '1') for c, m in termos)
        if len(termos) > 1 or termos[0][0] != 1:
            out.append(P('linearidade: separa os termos e tira as constantes', S(L(f)) + ' = ' + lin, 0))
        nn = sp.Symbol('n', integer=True, positive=True)
        for c, m in termos:
            forma = sp.factor(_faulhaber(m, nn)) if m <= 3 else sp.factor(sp.summation(kk ** m, (kk, 1, nn)))
            nome = 'soma de 1 (n vezes)' if m == 0 else 'fórmula conhecida da soma de k^%d de 1 até n' % m if m > 1 else 'soma dos n primeiros inteiros (Gauss)'
            out.append(P(nome, r'\sum_{k=1}^{n} %s = %s' % (L(kk) + ('^{%d}' % m if m > 1 else '') if m > 0 else '1', L(forma)), 1))
        if a != 1:
            out.append(P('começa em %s: usa S(b) − S(a − 1)' % M_(a), S(L(f)) + r' = S(%s) - S(%s)' % (L(b), L(a - 1)), 1))
    else:
        # geométrica
        try:
            r = sp.simplify(f.subs(kk, kk + 1) / f)
            c = sp.simplify(f / r ** kk)
        except Exception:
            r = c = None
        if r is not None and not r.has(kk) and not c.has(kk) and r != 1:
            if inf:
                cond = r' \text{ (converge se } |%s| < 1\text{)}' % L(r)
                out.append(P('série geométrica: Σ c·r^k de k = a até ∞ = c·r^a/(1 − r), se |r| < 1', r'%s = %s\cdot \frac{%s^{%s}}{1 - %s}' % (S(L(f)), PS._par(c), PS._par(r), L(a), PS._par(r)) + cond, 0))
            else:
                out.append(P('soma finita da geométrica: c·(r^a − r^{b+1})/(1 − r)', r'%s = %s\cdot \frac{%s^{%s} - %s^{%s}}{1 - %s}' % (S(L(f)), PS._par(c), PS._par(r), L(a), PS._par(r), L(b + 1), PS._par(r)), 0))
        elif f.is_rational_function(kk) and not f.is_polynomial(kk):
            ap = sp.apart(f, kk)
            if ap != f:
                out.append(P('frações parciais do termo geral', L(f) + ' = ' + L(ap), 0))
                out.append(P('os termos se cancelam em sequência (soma telescópica): sobram só o começo e o fim', '', 1))
    if res is None or res.has(sp.Sum):
        out.append(P('não há fórmula elementar para este somatório', '', 0))
        return out, None
    out.append(P('resultado', S(L(f)) + ' = ' + L(sp.simplify(res)), 0))
    return out, res


def op_soma(tex, simb, variavel, a, b, com):
    expr = _lado_direito(tex, simb)
    k = _var(expr, variavel, pref=('k', 'n', 'i', 'j', 'm'))
    if a in (None, '') or b in (None, ''):
        raise Erro('Informe os limites “de” e “até” (pode usar \\infty).')
    lo, hi = _tr(str(a), simb), _tr(str(b), simb)
    passos, res = passos_soma(expr, k, lo, hi)
    if res is None:
        raise Erro('O SymPy não achou fórmula fechada para este somatório.')
    return _ok(k.name, r'\sum_{%s=%s}^{%s} %s = %s' % (k.name, L(lo), L(hi), L(expr), L(sp.simplify(res))), res, None, passos, com)


# ====================================================================== convergência de séries
def passos_convergencia(expr, k, a):
    f, kk = _inteiro(expr, k)
    out = [P('série', r'\sum_{%s=%s}^{\infty} %s' % (L(kk), L(a), L(f)), 0)]
    concl = None

    def lim(e, v=kk):
        try:
            return sp.limit(e, v, sp.oo)
        except Exception:
            return None

    # 1) termo geral
    L0 = lim(f)
    if L0 is not None:
        out.append(P('teste do termo geral: se aₖ não tende a 0, a série diverge', r'\lim_{k\to\infty} %s = %s' % (L(f), L(L0)), 0))
        if L0 != 0 and not (f.has((-1) ** kk) and L0.has(sp.AccumBounds)):
            if not (L0 == 0):
                out.append(P('o termo geral não tende a 0: a série DIVERGE', '', 0))
                return out, 'diverge'
    # 2) geométrica / p-série
    try:
        r = sp.simplify(f.subs(kk, kk + 1) / f)
    except Exception:
        r = None
    if r is not None and not r.has(kk):
        out.append(P('série geométrica de razão r', r'r = \frac{a_{k+1}}{a_k} = %s' % L(r), 0))
        if abs(r) < 1:
            out.append(P('|r| < 1: a série CONVERGE (soma = primeiro termo/(1 − r))', r'\text{soma} = %s' % L(sp.simplify(f.subs(kk, a) / (1 - r))), 0))
            return out, 'converge'
        out.append(P('|r| ≥ 1: a série DIVERGE', '', 0))
        return out, 'diverge'
    # 3) razão
    try:
        rz = lim(sp.simplify(sp.Abs(f.subs(kk, kk + 1) / f)))
    except Exception:
        rz = None
    if rz is not None and rz.is_number and not rz.has(sp.nan):
        out.append(P('teste da razão: L = lim |aₖ₊₁/aₖ|', r'L = %s' % L(rz), 0))
        if rz < 1:
            out.append(P('L < 1: a série converge ABSOLUTAMENTE', '', 0))
            return out, 'converge'
        if rz > 1:
            out.append(P('L > 1: a série DIVERGE', '', 0))
            return out, 'diverge'
        out.append(P('L = 1: o teste da razão é inconclusivo; tentando outro teste', '', 1))
    # 4) raiz
    try:
        rr = lim(sp.simplify(sp.Abs(f) ** (1 / kk)))
    except Exception:
        rr = None
    if rr is not None and rr.is_number and rr != 1 and not rr.has(sp.nan):
        out.append(P('teste da raiz: L = lim |aₖ|^{1/k}', r'L = %s' % L(rr), 0))
        out.append(P('L < 1: converge; L > 1: diverge', '', 1))
        return out, 'converge' if rr < 1 else 'diverge'
    # 5) alternada
    alt = f.has((-1) ** kk) or sp.simplify(f.subs(kk, kk + 1) / f).is_negative
    if f.has((-1) ** kk):
        b_k = sp.simplify(f / (-1) ** kk)
        out.append(P('série alternada aₖ = (−1)^k·bₖ: teste de Leibniz (bₖ → 0 e bₖ decrescente)', r'b_k = %s' % L(b_k), 0))
        lb = lim(b_k)
        dec = None
        try:
            dec = sp.simplify(b_k.subs(kk, kk + 1) - b_k)
            dec = sp.solve_univariate_inequality(dec <= 0, kk) if dec.is_polynomial() or True else None
        except Exception:
            dec = None
        out.append(P('lim bₖ', r'\lim_{k\to\infty} %s = %s' % (L(b_k), L(lb)), 1))
        if lb == 0:
            out.append(P('bₖ → 0 e (para k grande) decrescente: a série CONVERGE (pelo menos condicionalmente)', '', 0))
            # absoluta?
            ab, concl_abs = passos_convergencia(sp.Abs(b_k).xreplace({kk: k}), k, a)
            sub = [p for p in ab[1:]]
            for pp in sub:
                pp['nivel'] += 1
            out.append(P('agora a convergência absoluta: estuda a série dos módulos, Σ|aₖ| (as linhas recuadas são sobre ela)', '', 0))
            out += sub
            fim = {'converge': 'CONCLUSÃO: Σ|aₖ| converge, então a série converge ABSOLUTAMENTE', 'diverge': 'CONCLUSÃO: a série converge CONDICIONALMENTE (ela converge, mas Σ|aₖ| diverge)'}
            out.append(P(fim.get(concl_abs, 'CONCLUSÃO: a série converge; não decidi se a convergência é absoluta'), '', 0))
            return out, 'converge'
    # 6) comparação no limite com 1/k^p
    try:
        e_ = lim(sp.log(sp.Abs(f)) / sp.log(kk))
    except Exception:
        e_ = None
    if e_ is not None and e_.is_number and e_.is_finite:
        p = sp.nsimplify(-e_)
        Lc = lim(f * kk ** p)
        out.append(P('comparação no limite com a p-série 1/k^p (p = %s)' % M_(p), r'\lim_{k\to\infty} \frac{a_k}{1/k^{%s}} = %s' % (L(p), L(Lc)), 0))
        if Lc is not None and Lc.is_number and Lc != 0 and Lc.is_finite:
            if p > 1:
                out.append(P('Σ1/k^p converge para p > 1: a série CONVERGE', '', 0))
                return out, 'converge'
            out.append(P('Σ1/k^p diverge para p ≤ 1: a série DIVERGE', '', 0))
            return out, 'diverge'
    # 7) integral
    try:
        xs = sp.Symbol('x', positive=True)
        I = sp.integrate(f.xreplace({kk: xs}), (xs, a, sp.oo))
        out.append(P('teste da integral (termos positivos e decrescentes)', r'\int_{%s}^{\infty} %s\,dx = %s' % (L(a), L(f.xreplace({kk: xs})), L(I)), 0))
        if I.is_finite is True:
            out.append(P('a integral converge: a série CONVERGE', '', 0))
            return out, 'converge'
        if I == sp.oo:
            out.append(P('a integral diverge: a série DIVERGE', '', 0))
            return out, 'diverge'
    except Exception:
        pass
    out.append(P('nenhum teste elementar decidiu esta série', '', 0))
    return out, 'indeterminado'


def op_convergencia(tex, simb, variavel, a, com):
    expr = _lado_direito(tex, simb)
    k = _var(expr, variavel, pref=('k', 'n', 'i', 'j', 'm'))
    lo = _tr(str(a), simb) if a not in (None, '') else sp.Integer(1)
    passos, concl = passos_convergencia(expr, k, lo)
    txt = {'converge': r'\text{a série converge}', 'diverge': r'\text{a série diverge}', 'indeterminado': r'\text{não consegui decidir com os testes elementares}'}[concl]
    r = _ok(k.name, txt, concl, r'\sum_{%s=%s}^{\infty} %s' % (k.name, L(lo), L(expr)), passos, com)
    r['rel'] = r'\;:\;'          # não é uma igualdade: a série "é" convergente ou divergente
    return r


# ====================================================================== integral múltipla (iterada)
def op_integral_multipla(tex, simb, spec, com):
    expr = _lado_direito(tex, simb)
    if not spec or not spec.strip():
        raise Erro('Informe os limites de dentro para fora, ex.: y:0,x ; x:0,1')
    etapas = []
    for parte in re.split(r';', spec):
        if not parte.strip():
            continue
        m = re.match(r'\s*([A-Za-z])\s*[:=]\s*(.+?)\s*,\s*(.+?)\s*$', parte)
        if not m:
            raise Erro('Limites no formato variável:de,até (ex.: y:0,x ; x:0,1). Trecho: ' + parte)
        etapas.append((m.group(1), _tr(m.group(2), simb), _tr(m.group(3), simb)))
    out = [P('integrando (de dentro para fora)', L(expr), 0)]
    atual = expr
    for nome, lo, hi in etapas:
        v = next((s for s in atual.free_symbols if s.name == nome), sp.Symbol(nome, real=True))
        sub, F = PS.passos_integral(atual, v, (lo, hi))
        novo = sp.simplify(sp.integrate(atual, (v, lo, hi)))
        out.append(P('integral em %s de %s até %s' % (PS.M_(v), PS.M_(lo), PS.M_(hi)), r'\int_{%s}^{%s} %s\,d%s = \left[%s\right]_{%s}^{%s} = %s' % (L(lo), L(hi), L(atual), L(v), L(F), L(lo), L(hi), L(novo)), 0))
        for pp in sub:
            pp['nivel'] += 1
        out += sub
        atual = novo
    out.append(P('resultado', L(atual), 0))
    tex_i = ''.join(r'\int_{%s}^{%s}' % (L(lo), L(hi)) for nome, lo, hi in reversed(etapas)) + ' ' + L(expr) + ''.join(r'\,d%s' % n for n, _, _ in etapas)
    return _ok('', tex_i + ' = ' + L(atual), atual, None, out, com)


# ====================================================================== derivadas parciais: gradiente, hessiana, implícita
def op_gradiente(tex, simb, variavel, com, hessiana=False):
    expr = _lado_direito(tex, simb)
    if variavel and variavel.strip():
        vs = [next((s for s in expr.free_symbols if s.name == n), sp.Symbol(n, real=True)) for n in re.split(r'[,; ]+', variavel.strip()) if n]
    else:
        vs = sorted(expr.free_symbols, key=lambda s: s.name)
    if not vs:
        raise Erro('A função não tem variáveis.')
    out = [P('função', L(expr), 0)]
    parc = []
    for v in vs:
        sub, d = PS.passos_derivada(expr, v)
        out.append(P('derivada parcial em relação a %s (as outras variáveis são constantes)' % M_(v), r'\frac{\partial f}{\partial %s} = %s' % (L(v), L(d)), 0))
        for pp in sub[:-1]:
            pp['nivel'] += 1
        out += sub[:-1]
        parc.append(d)
    if not hessiana:
        res = r'\nabla f = \left(%s\right)' % ', '.join(L(d) for d in parc)
        out.append(P('gradiente: vetor das derivadas parciais', res, 0))
        return _ok(', '.join(v.name for v in vs), res, parc, None, out, com)
    n = len(vs)
    H = sp.zeros(n, n)
    for i in range(n):
        for j in range(n):
            H[i, j] = sp.simplify(sp.diff(parc[i], vs[j]))
            out.append(P('derivada segunda', r'\frac{\partial^2 f}{\partial %s\,\partial %s} = %s' % (L(vs[j]), L(vs[i]), L(H[i, j])), 1))
    out.append(P('matriz hessiana (simétrica se as derivadas segundas forem contínuas: teorema de Schwarz)', r'H = ' + _mat_tex(H), 0))
    return _ok(', '.join(v.name for v in vs), r'H = ' + _mat_tex(H), H, None, out, com)


def op_implicita(tex, simb, variavel, com):
    partes = C.divide_relacoes(C.limpa(tex))
    F = _tr(partes[0][0], simb) - (_tr(partes[1][0], simb) if len(partes) > 1 else 0)
    if variavel and ',' in variavel:
        nomes = [n.strip() for n in variavel.split(',')]
        x = next((s for s in F.free_symbols if s.name == nomes[0]), sp.Symbol(nomes[0], real=True))
        y = next((s for s in F.free_symbols if s.name == nomes[1]), sp.Symbol(nomes[1], real=True))
    else:
        livres = sorted(F.free_symbols, key=lambda s: s.name)
        x = next((s for s in livres if s.name == 'x'), livres[0])
        y = next((s for s in livres if s.name == 'y'), [s for s in livres if s != x][0])
    out = [P('curva F(x, y) = 0', L(sp.Eq(F, 0)), 0)]
    sx, Fx = PS.passos_derivada(F, x)
    sy, Fy = PS.passos_derivada(F, y)
    out.append(P('derivada parcial F_x (y constante)', r'F_{%s} = %s' % (L(x), L(Fx)), 0))
    out += [dict(p, nivel=p['nivel'] + 1) for p in sx[:-1]]
    out.append(P('derivada parcial F_y (x constante)', r'F_{%s} = %s' % (L(y), L(Fy)), 0))
    out += [dict(p, nivel=p['nivel'] + 1) for p in sy[:-1]]
    res = sp.simplify(-Fx / Fy)
    out.append(P('derivação implícita: dy/dx = −F_x / F_y (onde F_y ≠ 0)', r'\frac{d%s}{d%s} = -\frac{%s}{%s} = %s' % (L(y), L(x), L(Fx), L(Fy), L(res)), 0))
    return _ok('%s, %s' % (x.name, y.name), r"\frac{d%s}{d%s} = %s" % (L(y), L(x), L(res)), res, None, out, com)


# ====================================================================== polinômios: divisão e MDC
def passos_divisao(Pn, Qn, x):
    out = [P('dividindo', r'\frac{%s}{%s}' % (L(Pn), L(Qn)), 0)]
    q = sp.S.Zero
    r = sp.Poly(Pn, x)
    d = sp.Poly(Qn, x)
    if d.degree() < 1 and d.is_zero:
        raise Erro('Divisão por zero.')
    it = 0
    while not r.is_zero and r.degree() >= d.degree() and it < 12:
        t = sp.simplify(r.LC() / d.LC()) * x ** (r.degree() - d.degree())
        sub = (d.as_expr() * t)
        novo = sp.Poly(sp.expand(r.as_expr() - sub), x)
        out.append(P('divide o termo de maior grau: %s ÷ %s = %s' % (M_(r.LT()[1].as_expr() * r.LC() if False else sp.LT(r.as_expr(), x)), M_(sp.LT(d.as_expr(), x)), M_(t)), r'%s - %s \cdot \left(%s\right) = %s' % (L(r.as_expr()), L(t), L(d.as_expr()), L(novo.as_expr())), 0))
        q += t
        r = novo
        it += 1
    out.append(P('resto com grau menor que o do divisor: pára', r'\text{quociente } q = %s,\quad \text{resto } r = %s' % (L(q), L(r.as_expr())), 0))
    out.append(P('verificação: P = Q·q + r', L(Pn) + r' = \left(%s\right) \cdot \left(%s\right) + %s' % (L(Qn), L(q), PS._par(r.as_expr())), 1))
    return out, (q, r.as_expr())


def op_divisao(tex, simb, variavel, com):
    e = _lado_direito(tex, simb)
    num, den = sp.fraction(sp.together(e))
    if not den.has(*e.free_symbols) or not den.free_symbols:
        raise Erro('Escreva uma fração de polinômios, ex.: \\frac{x^3 - 2x + 1}{x - 3}')
    x = _var(e, variavel)
    passos, (q, r) = passos_divisao(sp.expand(num), sp.expand(den), x)
    return _ok(x.name, r'\frac{%s}{%s} = %s + \frac{%s}{%s}' % (L(num), L(den), L(q), L(r), L(den)), (q, r), None, passos, com)


def _divide_args(s):
    """separa 'a, b, c' nas vírgulas (ou ';') de fora dos parênteses"""
    nivel, cur, out = 0, '', []
    for ch in s:
        if ch in '({[':
            nivel += 1
        elif ch in ')}]':
            nivel -= 1
        if ch in ',;' and nivel == 0:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return [x.strip() for x in out if x.strip()]


def _mdc_varios(vals, com):
    from math import gcd
    out = [P('algoritmo de Euclides: mdc(a, b) = mdc(b, a mod b); com vários números, acumula dois a dois', r'\gcd(%s)' % ', '.join(str(v) for v in vals), 0)]
    g, l = abs(vals[0]), abs(vals[0])
    for v in vals[1:]:
        x_, y_ = g, abs(v)
        out.append(P('mdc(%d, %d)' % (x_, y_), '', 1))
        while y_:
            out.append(P('%d = %d · %d + %d' % (x_, y_, x_ // y_, x_ % y_), '', 2))
            x_, y_ = y_, x_ % y_
        g = x_
        l = abs(l * v) // gcd(l, v) if gcd(l, v) else 0
    out.append(P('resultado (mmc = a·b / mdc, acumulado)', r'\gcd = %d,\quad \operatorname{mmc} = %d' % (g, l), 0))
    return _ok('', r'\gcd(%s) = %d,\ \operatorname{mmc} = %d' % (','.join(str(v) for v in vals), g, l), g, None, out, com)


def op_mdc(tex, simb, variavel, com):
    # formas "mdc(105, 15)", "mmc(12, 18)", "gcd(a, b)", "105, 15", "mdc(x^2-1, x^2-2x+1)"
    mf = re.match(r'^\s*(?:\\?(?:gcd|lcm|mdc|mmc|mcd)|\\operatorname\{(?:gcd|lcm|mdc|mmc)\})\s*(?:\\left)?\(\s*(.*?)\s*(?:\\right)?\)\s*$', tex, re.S)
    args = _divide_args(mf.group(1) if mf else tex) if (mf or re.search(r'[,;]', tex)) else None
    num = den = None
    if args and len(args) >= 2:
        if all(re.fullmatch(r'-?\d+', a_) for a_ in args):
            return _mdc_varios([int(a_) for a_ in args], com)
        if len(args) == 2:
            num, den = _lado_direito(args[0], simb), _lado_direito(args[1], simb)
            if not (num.free_symbols or den.free_symbols):
                return _mdc_varios([int(num), int(den)], com)
            tex = None
    mnum = re.match(r'^\s*\\frac\{\s*(-?\d+)\s*\}\{\s*(-?\d+)\s*\}\s*$', tex) if tex else None
    if num is not None and den is not None:
        e = num / den
        a = b = None
    elif mnum:
        a, b = int(mnum.group(1)), int(mnum.group(2))
        num, den = sp.Integer(a), sp.Integer(b)
    else:
        e = _lado_direito(tex, simb)
        num, den = sp.fraction(sp.together(e))
        a = b = None
    if not den.free_symbols:
        # números: \frac{a}{b} com inteiros -> mdc/mmc
        a, b = (int(num), int(den)) if a is None else (a, b)
        out = [P('algoritmo de Euclides: mdc(a, b) = mdc(b, a mod b)', r'\gcd(%d, %d)' % (a, b), 0)]
        x_, y_ = abs(a), abs(b)
        while y_:
            out.append(P('%d = %d · %d + %d' % (x_, y_, x_ // y_, x_ % y_), '', 1))
            x_, y_ = y_, x_ % y_
        g = x_
        out.append(P('resultado', r'\gcd = %d,\quad \operatorname{mmc} = \frac{|a b|}{\gcd} = %d' % (g, abs(a * b) // g if g else 0), 0))
        return _ok('', r'\gcd(%d,%d) = %d,\ \operatorname{mmc} = %d' % (a, b, g, abs(a * b) // g), g, None, out, com)
    x = _var(e, variavel)
    A, B = sp.Poly(sp.expand(num), x), sp.Poly(sp.expand(den), x)
    out = [P('algoritmo de Euclides para polinômios: mdc(A, B) = mdc(B, resto de A ÷ B)', r'A = %s,\quad B = %s' % (L(A.as_expr()), L(B.as_expr())), 0)]
    a_, b_ = A, B
    it = 0
    while not b_.is_zero and it < 10:
        q, r = sp.div(a_, b_)
        out.append(P('dividindo %s por %s' % (M_(a_.as_expr()), M_(b_.as_expr())), r'%s = \left(%s\right)\left(%s\right) + %s' % (L(a_.as_expr()), L(b_.as_expr()), L(q.as_expr()), L(r.as_expr())), 1))
        a_, b_ = b_, r
        it += 1
    g = a_.monic().as_expr() if not a_.is_zero else sp.S.Zero
    lcm = sp.simplify(sp.expand(num) * sp.expand(den) / g) if g != 0 else 0
    out.append(P('último resto não nulo (tornado mônico) é o mdc', r'\gcd(A, B) = %s' % L(g), 0))
    out.append(P('mmc(A, B) = A·B / mdc(A, B)', r'\operatorname{mmc}(A, B) = %s' % L(sp.factor(lcm)), 0))
    return _ok(x.name, r'\gcd = %s,\quad \operatorname{mmc} = %s' % (L(g), L(sp.factor(lcm))), g, None, out, com)


# ====================================================================== números complexos
def op_complexo(tex, simb, variavel, com):
    e = _lado_direito(tex, simb)
    i = next((s for s in e.free_symbols if s.name == 'i'), None)
    z0 = e.xreplace({i: sp.I}) if i is not None else e
    out = [P('número complexo', L(z0), 0)]
    z = sp.simplify(sp.expand(z0))
    a, b = sp.re(z), sp.im(z)
    out.append(P('forma algébrica a + bi (i² = −1)', L(sp.expand(z0)) + ' = ' + L(sp.simplify(z)), 0))
    out.append(P('parte real e parte imaginária', r'a = %s,\quad b = %s' % (L(a), L(b)), 1))
    out.append(P('conjugado: a − bi', r'\bar z = %s' % L(sp.conjugate(z)), 0))
    mod = sp.simplify(sp.sqrt(a ** 2 + b ** 2))
    out.append(P('módulo: |z| = √(a² + b²)', r'|z| = \sqrt{%s^2 + %s^2} = %s' % (PS._par(a), PS._par(b), L(mod)), 0))
    th = sp.simplify(sp.arg(z)) if z != 0 else 0
    out.append(P('argumento (ângulo com o eixo real, em (−π, π])', r'\theta = %s' % L(th), 0))
    out.append(P('forma polar', r'z = %s\left(\cos\left(%s\right) + i\,\sin\left(%s\right)\right)' % (L(mod), L(th), L(th)), 0))
    out.append(P('forma exponencial (Euler)', r'z = %s\, e^{i\left(%s\right)}' % (L(mod), L(th)), 0))
    return _ok('', L(sp.simplify(z)) + r',\quad |z| = ' + L(mod) + r',\quad \theta = ' + L(th), z, None, out, com)


# ====================================================================== Laplace e Fourier
def op_laplace(tex, simb, variavel, com, inversa):
    expr = _lado_direito(tex, simb)
    if inversa:
        v = _var(expr, variavel, pref=('s', 'p', 'x'))
        s = sp.Symbol('s', positive=True)
        t = sp.Symbol('t', positive=True)
        e = expr.xreplace({v: s})
        passos, res = PS.passos_laplace(e, t, s, True)
        return _ok('t', r'f(t) = ' + L(res), res, r'\mathcal{L}^{-1}\{%s\}' % L(e), passos, com)
    v = _var(expr, variavel, pref=('t', 'x'))
    t = sp.Symbol('t', positive=True)
    s = sp.Symbol('s', positive=True)
    e = expr.xreplace({v: t})
    passos, res = PS.passos_laplace(e, t, s, False)
    return _ok('s', r'F(s) = ' + L(res), res, r'\mathcal{L}\{%s\}' % L(e), passos, com)


def op_fourier(tex, simb, variavel, a, com):
    expr = _lado_direito(tex, simb)
    x = _var(expr, variavel)
    Lm = _tr(str(a), simb) if a not in (None, '') else sp.pi
    passos, serie = PS.passos_fourier(expr, x, Lm)
    return _ok(x.name, serie, serie, None, passos, com)


# ====================================================================== distribuidor
def calcula(tex, op, variavel=None, texto_doc='', a=None, b=None, ordem=1, ponto=None, com_passos=True):
    try:
        tex, simb = _prep(tex, texto_doc)
        if op == 'fracoes_parciais':
            return op_fracoes_parciais(tex, simb, variavel, com_passos)
        if op == 'desigualdade':
            return op_desigualdade(tex, simb, variavel, com_passos)
        if op in ('det', 'inversa', 'posto', 'transposta', 'autovalores'):
            return op_matriz(op, tex, simb, variavel, com_passos)
        if op == 'edo':
            return op_edo(tex, simb, variavel, com_passos)
        if op == 'soma':
            return op_soma(tex, simb, variavel, a, b, com_passos)
        if op == 'convergencia':
            return op_convergencia(tex, simb, variavel, a, com_passos)
        if op == 'integral_multipla':
            return op_integral_multipla(tex, simb, ponto, com_passos)
        if op == 'gradiente':
            return op_gradiente(tex, simb, variavel, com_passos)
        if op == 'hessiana':
            return op_gradiente(tex, simb, variavel, com_passos, hessiana=True)
        if op == 'implicita':
            return op_implicita(tex, simb, variavel, com_passos)
        if op == 'divisao':
            return op_divisao(tex, simb, variavel, com_passos)
        if op == 'mdc':
            return op_mdc(tex, simb, variavel, com_passos)
        if op == 'complexo':
            return op_complexo(tex, simb, variavel, com_passos)
        if op in ('laplace', 'laplace_inversa'):
            return op_laplace(tex, simb, variavel, com_passos, op == 'laplace_inversa')
        if op == 'fourier':
            return op_fourier(tex, simb, variavel, a, com_passos)
    except Erro as e:
        return {'ok': False, 'erro': str(e)}
    except Exception as e:
        return {'ok': False, 'erro': 'O SymPy não conseguiu: %s' % (str(e) or type(e).__name__)[:200]}
    return {'ok': False, 'erro': 'Operação desconhecida: ' + str(op)}
