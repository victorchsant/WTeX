# -*- coding: utf-8 -*-
"""WTeX — cálculo simbólico COM PASSOS (SymPy).

Cada função devolve uma lista de passos [{'regra': 'texto em português', 'tex': 'LaTeX', 'nivel': 0|1|2}].
`nivel` > 0 marca um sub‑passo (a conta de uma parte, dentro de outra regra).
  derivada      regras: constante, soma, constante multiplicando, produto, quociente, potência, cadeia, exponencial, log
  integral      usa o motor de passos do SymPy (manualintegrate) traduzido para português
  limite        substituição direta, L'Hôpital (várias vezes) e resultado; 1^∞, 0^0 e ∞^0 pelo logaritmo
  equação       1º e 2º grau (isolar / discriminante / Bhaskara), fatoração + produto nulo, resultado
  Taylor        derivada e valor em cada ordem
Quando não há uma explicação passo a passo para o caso, a lista traz só a conta e o resultado (nunca inventa passos).
"""
import sympy as sp
from sympy import Derivative, Add, Mul, Pow, S

LIMITE_PASSOS = 60


def L(e):
    try:
        return sp.latex(e, ln_notation=True)
    except Exception:
        return str(e)


def M_(e):
    """uma fórmula dentro do TÍTULO de um passo: a tela desenha o que está entre $…$ (e a cópia em LaTeX já a recebe pronta)"""
    return '$' + L(e) + '$'


def P(regra, tex, nivel=0):
    return {'regra': regra, 'tex': tex, 'nivel': nivel}


# ====================================================================== derivadas
_TAB = {
    sp.sin: (lambda g: sp.cos(g), 'seno'), sp.cos: (lambda g: -sp.sin(g), 'cosseno'), sp.tan: (lambda g: 1 / sp.cos(g) ** 2, 'tangente'),
    sp.exp: (lambda g: sp.exp(g), 'exponencial'), sp.log: (lambda g: 1 / g, 'logaritmo natural'),
    sp.asin: (lambda g: 1 / sp.sqrt(1 - g ** 2), 'arco seno'), sp.acos: (lambda g: -1 / sp.sqrt(1 - g ** 2), 'arco cosseno'), sp.atan: (lambda g: 1 / (1 + g ** 2), 'arco tangente'),
    sp.sinh: (lambda g: sp.cosh(g), 'seno hiperbólico'), sp.cosh: (lambda g: sp.sinh(g), 'cosseno hiperbólico'), sp.tanh: (lambda g: 1 / sp.cosh(g) ** 2, 'tangente hiperbólica'),
}


def _regra_derivada(f, x):
    """(nome da regra, expressão com derivadas ainda não feitas, [partes a derivar depois])"""
    def D(g):
        return Derivative(g, x)
    if not f.has(x):
        return ('derivada de uma constante', S.Zero, [])
    if f == x:
        return ('derivada de x', S.One, [])
    if f.is_Add:
        com_x = [t for t in f.args if t.has(x)]
        nome = 'regra da soma' + (' (as constantes têm derivada 0)' if len(com_x) < len(f.args) else '')
        return (nome, Add(*[D(t) for t in com_x], evaluate=False) if len(com_x) > 1 else D(com_x[0]), com_x)
    if f.is_Mul:
        const = [a for a in f.args if not a.has(x)]
        var = [a for a in f.args if a.has(x)]
        if const:
            c, g = Mul(*const), Mul(*var)
            return ('constante multiplicando: sai da derivada', Mul(c, D(g), evaluate=False), [g])
        num, den = f.as_numer_denom()
        if den.has(x):
            return ('regra do quociente', Mul(Add(Mul(D(num), den, evaluate=False), Mul(-1, num, D(den), evaluate=False), evaluate=False), Pow(den, -2), evaluate=False), [num, den])
        termos = []
        for i in range(len(var)):
            termos.append(Mul(*[D(a) if j == i else a for j, a in enumerate(var)], evaluate=False))
        return ('regra do produto', Add(*termos, evaluate=False), var)
    if f.is_Pow:
        b, e = f.as_base_exp()
        if not e.has(x):
            if b == x:
                return ('regra da potência', e * x ** (e - 1), [])
            return ('regra da potência com a regra da cadeia', Mul(e, Pow(b, e - 1), D(b), evaluate=False), [b])
        if not b.has(x):
            if b == sp.E:
                return ('exponencial com a regra da cadeia', Mul(f, D(e), evaluate=False), [e])
            return ('exponencial de base constante (regra da cadeia)', Mul(f, sp.log(b), D(e), evaluate=False), [e])
        return ('derivação logarítmica (base e expoente variáveis)', Mul(f, Add(Mul(D(e), sp.log(b), evaluate=False), Mul(e, D(b), Pow(b, -1), evaluate=False), evaluate=False), evaluate=False), [e, b])
    if f.is_Function and len(f.args) == 1 and f.func in _TAB:
        g = f.args[0]
        dfun, nome = _TAB[f.func]
        if g == x:
            return ('derivada do ' + nome, dfun(x), [])
        return ('regra da cadeia (' + nome + ')', Mul(dfun(g), D(g), evaluate=False), [g])
    return ('derivada pelo SymPy (sem regra didática para esta forma)', sp.diff(f, x), [])


def _deriva_rec(f, x, out, nivel):
    if f.is_Pow:
        b_, e_ = f.as_base_exp()
        if b_.has(x) and e_.has(x) and b_ != sp.E:          # x^x, x^{sen x}, (ln x)^x…: derivação logarítmica explicada em etapas
            g = sp.expand_log(e_ * sp.log(b_), force=True)
            dg = sp.diff(g, x)
            out.append(P('derivação logarítmica (base e expoente dependem de x): chamamos y = f e tomamos ln dos dois lados',
                         'y = ' + L(f) + r' \;\Rightarrow\; \ln y = ' + L(e_) + r'\,\ln\!\left(' + L(b_) + r'\right)', nivel))
            out.append(P('derivamos os dois lados em x: à esquerda, regra da cadeia (ln y)\' = y\'/y',
                         r"\frac{y'}{y} = \frac{d}{dx}\left(" + L(g) + r"\right)", nivel))
            _deriva_rec(g, x, out, nivel + 1)
            exp = f * dg
            out.append(P('isolamos y\' (multiplicamos por y = f)', r"y' = y\cdot\left(" + L(dg) + r"\right) = " + L(f) + r"\cdot\left(" + L(dg) + r"\right)", nivel))
            return exp
    nome, exp, subs = _regra_derivada(f, x)
    out.append(P(nome, L(Derivative(f, x)) + ' = ' + L(exp), nivel))
    for g in subs:
        if g.has(x) and g != x and len(out) < LIMITE_PASSOS:
            _deriva_rec(g, x, out, nivel + 1)
    return exp


def passos_derivada(expr, x, ordem=1):
    out = []
    atual = expr
    for k in range(1, max(1, int(ordem or 1)) + 1):
        if ordem and int(ordem) > 1:
            out.append(P('%dª derivada' % k + (': deriva o resultado da anterior' if k > 1 else ''), L(Derivative(expr, (x, k))) + (' = ' + L(Derivative(atual, x)) if k > 1 else ''), 0))
        top = _deriva_rec(atual, x, out, 0)
        junto = top.doit() if hasattr(top, 'doit') else top
        final = sp.simplify(sp.diff(atual, x))
        if sp.srepr(junto) != sp.srepr(final):
            out.append(P('juntando as derivadas', L(Derivative(atual, x)) + ' = ' + L(junto), 0))
        out.append(P('simplificando' if sp.srepr(junto) != sp.srepr(final) else 'resultado', L(Derivative(atual, x)) + ' = ' + L(final), 0))
        atual = final
    return out, atual


# ====================================================================== integrais
def _nome_trig(r):
    return type(r).__name__


def _I(f, v, lim=None):
    """a integral escrita: com os limites, quando a conta é de uma integral definida"""
    return L(sp.Integral(f, (v, lim[0], lim[1]))) if lim else L(sp.Integral(f, v))


def _colchete(F, lim=None):
    """a primitiva; na integral definida, entre colchetes com os limites"""
    return r'\left[ %s \right]_{%s}^{%s}' % (L(F), L(lim[0]), L(lim[1])) if lim else L(F)


def _no_limite(g, v, ponto, lado):
    """o valor da substituição u = g no extremo (limite lateral, se preciso); None se não der um valor"""
    try:
        val = None if ponto in (sp.oo, -sp.oo) else g.subs(v, ponto)
        if val is None or val.has(sp.nan, sp.zoo):
            val = sp.limit(g, v, ponto, lado)
        if val.has(sp.nan, sp.zoo, sp.AccumBounds, sp.Limit):
            return None
        return val
    except Exception:
        return None


def _txt(e):
    """a expressão no TEXTO de um passo (que não passa pelo KaTeX): x^2 - 1 em vez do código LaTeX"""
    return sp.sstr(e).replace('**', '^').replace('_u', 'u').replace('Abs(', 'módulo(').replace('oo', '∞')


_AMOSTRAS = ('-7.3', '-3.1', '-1.63', '-0.71', '-0.23', '0.37', '0.83', '1.41', '2.9', '6.2', '11.7')


def modulo(F, f, v):
    """ln|g| no lugar de ln g nos logaritmos que a INTEGRAÇÃO criou e cujo argumento pode ser negativo. Só troca se a derivada do resultado
    continuar igual ao integrando (conferida numericamente, inclusive onde g é negativo). ln(x²+1) e os logaritmos do próprio integrando ficam."""
    import mpmath as mp
    try:
        if not F.has(sp.log) or F.has(sp.I, sp.Integral, sp.Piecewise):
            return F
        do_integrando = {g.args[0] for g in sp.sympify(f).atoms(sp.log)}
        alvos = [g for g in F.atoms(sp.log) if g.args[0] not in do_integrando and g.args[0].has(v) and g.args[0].is_positive is not True]
        if not alvos:
            return F
        outros = sorted((F.free_symbols | sp.sympify(f).free_symbols) - {v}, key=lambda s: s.name)
        troca = {s: sp.Float(x, 30) for s, x in zip(outros, ('2.7', '5.3', '1.9', '0.6', '3.4', '4.2'))}
        pontos = [mp.mpf(x) for x in _AMOSTRAS]
        negativos = []
        for g in alvos:          # o argumento é mesmo negativo em algum ponto? (x + √(x²+1) não precisa de módulo)
            fg = sp.lambdify(v, g.args[0].subs(troca), 'mpmath')
            for p in pontos:
                try:
                    y = fg(p)
                    if mp.im(y) == 0 and mp.re(y) < 0:
                        negativos.append(g)
                        break
                except Exception:
                    pass
        if not negativos:
            return F
        Fm = F.xreplace({g: sp.log(sp.Abs(g.args[0])) for g in negativos})
        fm = sp.lambdify(v, Fm.subs(troca), 'mpmath')
        ff = sp.lambdify(v, sp.sympify(f).subs(troca), 'mpmath')
        certos = 0
        for p in pontos:
            try:
                alvo = ff(p)
                if mp.im(alvo) != 0 or not mp.isfinite(alvo) or abs(alvo) > 1e6:
                    continue
                d = mp.diff(fm, p)
            except Exception:
                continue
            if abs(d - alvo) > 1e-6 * (1 + abs(alvo)):
                return F
            certos += 1
        return Fm if certos >= 3 else F
    except Exception:
        return F


def integral_real(f, v):
    """a primitiva como a mostramos"""
    return modulo(sp.integrate(f, v), f, v)


TRILHA = None          # os testes põem uma lista aqui para conferir cada substituição mostrada


def _fator_da_substituicao(f, v, g, u, h):
    """f(v) dv tem de ser igual a k·h(u) du com u = g(v). Devolve k (1 quando bate), ou None se não for uma constante"""
    try:
        pelo_u = h.subs(u, g) * sp.diff(g, v)
        if sp.simplify(f - pelo_u) == 0:
            return sp.S.One
        k = sp.simplify(f / pelo_u)
        return k if k.is_number and k.is_finite and k != 0 else None
    except Exception:
        return None


def _passos_integral_rec(r, out, nivel, lim=None, esperado=None):
    """esperado: o integrando que a linha anterior deixou. O SymPy 1.14 às vezes guarda na regra o integrando de ANTES de tirar a constante
    (x/(x²−1) onde a conta é de 2x/(x²−1)); sem isto a substituição mostrada ficava errada por um fator."""
    from sympy.integrals import manualintegrate as M
    if len(out) >= LIMITE_PASSOS:
        return
    v = r.variable
    f = r.integrand if esperado is None else esperado
    I = _I(f, v, lim)

    def direto(regra, F=None):
        out.append(P(regra, I + ' = ' + _colchete(integral_real(f, v) if F is None else F, lim), nivel))

    n = type(r).__name__
    if isinstance(r, M.ConstantRule):
        direto('integral de uma constante', f * v)
    elif isinstance(r, M.ConstantTimesRule):
        fator = '-' if r.constant == -1 else (L(r.constant) if not r.constant.is_Add else r'\left(%s\right)' % L(r.constant))
        out.append(P('a constante sai da integral', I + ' = ' + fator + _I(r.other, v, lim), nivel))
        _passos_integral_rec(r.substep, out, nivel + 1, lim, r.other)
    elif isinstance(r, M.PowerRule):
        direto('regra da potência: ∫ xⁿ dx = xⁿ⁺¹/(n+1)')
    elif isinstance(r, M.AddRule):
        out.append(P('a integral da soma é a soma das integrais', I + ' = ' + ' + '.join(_I(s.integrand, v, lim) for s in r.substeps).replace('+ -', '- '), nivel))
        for s in r.substeps:
            if len(out) < LIMITE_PASSOS:
                _passos_integral_rec(s, out, nivel + 1, lim)
    elif isinstance(r, M.URule):
        h = r.substep.integrand
        k = _fator_da_substituicao(f, v, r.u_func, r.u_var, h)
        if k is None:          # não deu para conferir a troca de variável: não mostra uma passagem que pode estar errada
            direto('resultado desta parte (a substituição não pôde ser conferida)')
            return
        if k != 1:
            h = k * h
        if TRILHA is not None:
            TRILHA.append((f, v, r.u_func, r.u_var, h, lim))
        novos = None
        if lim:          # os limites vão junto para a nova variável
            ua, ub = _no_limite(r.u_func, v, lim[0], '+'), _no_limite(r.u_func, v, lim[1], '-')
            if ua is not None and ub is not None:
                novos = (ua, ub)
        seta = r' \;\xrightarrow{\,%s = %s\,}\; ' % (L(r.u_var), L(r.u_func))
        if lim and novos is None:          # não deu para converter os limites: primitiva em u, volta para a variável e só então usa os limites
            out.append(P('substituição: u = %s (primeiro a primitiva)' % M_(r.u_func), _I(f, v) + seta + _I(h, r.u_var), nivel))
            _passos_integral_rec(r.substep, out, nivel + 1, None, h)
            direto('voltando para %s e usando os limites' % _txt(v))
            return
        regra = 'substituição: u = %s' % _txt(r.u_func)
        if novos:
            regra += ', trocando também os limites'
        out.append(P(regra, I + seta + _I(h, r.u_var, novos), nivel))
        if novos:
            out.append(P('os novos limites', r'%s = %s \;\Rightarrow\; %s = %s, \qquad %s = %s \;\Rightarrow\; %s = %s'
                         % (L(v), L(lim[0]), L(r.u_var), L(novos[0]), L(v), L(lim[1]), L(r.u_var), L(novos[1])), nivel))
        _passos_integral_rec(r.substep, out, nivel + 1, novos, h)
        if not lim:
            out.append(P('voltando para %s' % M_(v), _I(f, v) + ' = ' + L(integral_real(f, v)), nivel))
    elif isinstance(r, M.PartsRule):
        out.append(P('integração por partes: ∫ u dv = u v − ∫ v du', r'u = %s,\quad dv = %s\,d%s' % (L(r.u), L(r.dv), L(v)), nivel))
        if r.v_step is not None:
            out.append(P('calcula v = ∫ dv (uma primitiva)', r'v = ' + L(integral_real(r.dv, v)), nivel + 1))
        if r.second_step is None:
            direto('aplica a fórmula')
        else:
            uv = r.u * integral_real(r.dv, v)
            out.append(P('aplica a fórmula', I + ' = ' + _colchete(uv, lim) + ' - ' + _I(r.second_step.integrand, v, lim), nivel))
            _passos_integral_rec(r.second_step, out, nivel + 1, lim)
    elif isinstance(r, M.CyclicPartsRule):
        direto('integração por partes repetida (a integral original reaparece)')
    elif isinstance(r, M.RewriteRule):
        out.append(P('reescrevendo o integrando', I + ' = ' + _I(r.rewritten, v, lim), nivel))
        _passos_integral_rec(r.substep, out, nivel + 1, lim)
    elif isinstance(r, M.AlternativeRule):
        _passos_integral_rec(r.alternatives[0], out, nivel, lim, esperado)
    elif isinstance(r, M.ReciprocalRule):
        direto('integral de 1/x: logaritmo do módulo')
    elif isinstance(r, M.ExpRule):
        direto('integral da exponencial')
    elif isinstance(r, M.ArctanRule):
        direto('forma do arco tangente: ∫ dx/(x²+a²) = (1/a)·arctg(x/a)')
    elif isinstance(r, M.ArcsinRule):
        direto('forma do arco seno: ∫ dx/√(a²−x²) = arcsen(x/a)')
    elif isinstance(r, (M.SinRule, M.CosRule, M.TrigRule, M.Sec2Rule, M.Csc2Rule, M.SecTanRule, M.CscCotRule, M.SinhRule, M.CoshRule, M.HyperbolicRule)):
        direto('integral trigonométrica/hiperbólica básica')
    elif isinstance(r, M.CompleteSquareRule):
        out.append(P('completando o quadrado no denominador', I + ' = ' + _I(r.rewritten, v, lim), nivel))
        _passos_integral_rec(r.substep, out, nivel + 1, lim)
    elif isinstance(r, M.TrigSubstitutionRule):
        direto('substituição trigonométrica')
    elif isinstance(r, M.DontKnowRule):
        direto('sem passos para esta integral (resultado direto)')
    else:
        direto('regra ' + n)


def Integral_(f, v):
    return sp.Integral(f, v)


def passos_integral(expr, x, lim=None):
    """lim = (a, b): os passos são de uma integral definida e carregam os limites (sem a linha final com a constante)"""
    from sympy.integrals.manualintegrate import integral_steps
    out = []
    try:
        regra = integral_steps(expr, x)
        _passos_integral_rec(regra, out, 0, lim)
    except Exception:
        out = [P('sem passos para esta integral (resultado direto)', _I(expr, x, lim), 0)]
    res = integral_real(expr, x)
    if not lim:
        out.append(P('resultado (some a constante de integração)', L(sp.Integral(expr, x)) + ' = ' + L(res) + ' + C', 0))
    return out, res


def _confere_numerico(expr, x, a, b, candidato):
    """compara o candidato com a integral calculada por quadratura, com valores de teste para os parâmetros em que o integrando não explode.
    True só se houve pelo menos duas comparações e nenhuma discordou."""
    import itertools
    import mpmath as mp
    pars = sorted((expr.free_symbols | sp.sympify(a).free_symbols | sp.sympify(b).free_symbols) - {x}, key=lambda s: s.name)
    if len(pars) > 3:
        return False
    valores = [mp.mpf(s) for s in ('7.3', '-5.9', '0.37', '2.2', '-0.41', '1.13')]
    certos = 0
    for escolha in itertools.islice(itertools.permutations(valores, len(pars)), 60):
        troca = {p: sp.Float(str(v), 30) for p, v in zip(pars, escolha)}
        try:
            lo, hi = float(sp.N(sp.sympify(a).subs(troca))), float(sp.N(sp.sympify(b).subs(troca)))
            f = sp.lambdify(x, expr.subs(troca), 'mpmath')
            den = sp.lambdify(x, sp.denom(sp.together(expr)).subs(troca), 'mpmath')
            sinais = set()
            for i in range(401):
                p = mp.mpf(lo) + (mp.mpf(hi) - lo) * i / 400
                d = den(p)
                if mp.im(d) != 0 or abs(d) < 1e-6:
                    raise ValueError('explode')
                sinais.add(mp.re(d) > 0)
                if mp.im(f(p)) != 0:
                    raise ValueError('fora do domínio')
            if len(sinais) > 1:
                continue
            num = mp.quad(f, mp.linspace(lo, hi, 5))
            c = complex(sp.N(candidato.subs(troca), 25))
        except Exception:
            continue
        if abs(c - complex(num)) > 1e-7 * (1 + abs(complex(num))):
            return False
        certos += 1
        if certos >= 4:
            break
    return certos >= 2


def resultado_definida(expr, x, a, b):
    """(resultado, primitiva usada, nota). Quando F(b) − F(a) cairia no logaritmo de um número negativo ou de sinal desconhecido,
    usa ln|·|, mas só depois de conferir o valor numericamente."""
    F = sp.integrate(expr, x)
    res, usada, nota = None, F, ''
    try:
        if F.has(sp.log) and not F.has(sp.I, sp.Integral, sp.Piecewise):
            args = [g.args[0] for g in F.atoms(sp.log)]
            duvidoso = any(g.subs(x, p).is_positive is not True for g in args for p in (a, b) if p not in (sp.oo, -sp.oo))
            if duvidoso and not (a in (sp.oo, -sp.oo) or b in (sp.oo, -sp.oo)):
                Fm = F.replace(sp.log, lambda g: sp.log(sp.Abs(g)))
                cand = Fm.subs(x, b) - Fm.subs(x, a)
                if not cand.has(sp.nan, sp.zoo) and _confere_numerico(expr, x, a, b, cand):
                    res, usada = cand, Fm
                    den = sp.denom(sp.together(expr))
                    if den.has(x) and (expr.free_symbols | sp.sympify(a).free_symbols | sp.sympify(b).free_symbols) - {x}:
                        nota = 'Vale quando o denominador %s não se anula para %s entre %s e %s; se ele se anular nesse intervalo, a integral é imprópria.' % (
                            sp.sstr(den), x, sp.sstr(a), sp.sstr(b))
    except Exception:
        pass
    if res is None:
        res = sp.simplify(sp.integrate(expr, (x, a, b)))
    return res, usada, nota


def passos_integral_definida(expr, x, a, b):
    out, _ = passos_integral(expr, x, (a, b))
    res, F, _nota = resultado_definida(expr, x, a, b)
    out.append(P('primitiva em %s' % x, r'F(%s) = %s' % (L(x), L(F)), 0))
    Fb, Fa = F.subs(x, b), F.subs(x, a)
    out.append(P('teorema fundamental do cálculo: F(b) − F(a)', _I(expr, x, (a, b)) + r' = F(%s) - F(%s) = \left(%s\right) - \left(%s\right)' % (L(b), L(a), L(Fb), L(Fa)), 0))
    out.append(P('resultado', _I(expr, x, (a, b)) + ' = ' + L(res), 0))
    return out, res


# ====================================================================== limites
def _indeterminada(e):
    return e in (sp.nan, sp.zoo) or (e.has(sp.nan) or e.has(sp.zoo))


# ====================================================================== equações
def passos_equacao(expr, x):
    """resolve expr = 0"""
    out = []
    eq0 = sp.Eq(expr, 0)
    out.append(P('equação', L(eq0), 0))
    try:
        poly = sp.Poly(sp.expand(expr), x)
    except Exception:
        poly = None
    if poly is not None and poly.degree() == 1:
        a, b = poly.all_coeffs()
        out.append(P('equação do 1º grau: a·x + b = 0', r'a = %s,\quad b = %s' % (L(a), L(b)), 0))
        out.append(P('isolando x', r'%s = -\frac{b}{a} = %s' % (L(x), L(sp.simplify(-b / a))), 0))
    elif poly is not None and poly.degree() == 2:
        a, b, c = poly.all_coeffs()
        d = sp.simplify(b ** 2 - 4 * a * c)
        out.append(P('equação do 2º grau: a·x² + b·x + c = 0', r'a = %s,\quad b = %s,\quad c = %s' % (L(a), L(b), L(c)), 0))
        out.append(P('discriminante', r'\Delta = b^2 - 4ac = %s' % L(d), 0))
        sols = sp.solve(eq0, x)
        raiz = r'\sqrt{\Delta}'
        out.append(P('fórmula de Bhaskara', r'%s = \frac{-b \pm \sqrt{\Delta}}{2a} = \frac{%s \pm %s}{%s}' % (L(x), L(-b), L(sp.sqrt(d)) if d.is_number else raiz, L(2 * a)), 0))
        if d.is_number and d < 0:
            out.append(P('Δ < 0: não há raiz real', '', 1))
    elif poly is not None and poly.degree() > 2:
        fat = sp.factor(expr)
        if fat != expr:
            out.append(P('fatorando', L(fat) + ' = 0', 0))
            if fat.is_Mul:
                out.append(P('produto nulo: cada fator igual a zero', r'\ ' + r' \quad\text{ou}\quad '.join('%s = 0' % L(f) for f in fat.args if f.has(x)), 0))
    else:
        out.append(P('resolvendo', L(eq0), 0))
    sols = sp.solve(eq0, x)
    out.append(P('solução', L(x) + r' \in \{' + ', '.join(L(s) for s in sols) + r'\}' if sols else L(x) + r' \in \emptyset', 0))
    return out, sols


# ====================================================================== Taylor
def passos_taylor(expr, x, p0, ordem):
    out = []
    n = int(ordem or 5)
    out.append(P('fórmula de Taylor', r'f(%s) = \sum_{k=0}^{%d} \frac{f^{(k)}(%s)}{k!}(%s - %s)^k' % (L(x), n, L(p0), L(x), L(p0)), 0))
    atual = expr
    soma = 0
    for k in range(n + 1):
        val = sp.simplify(atual.subs(x, p0))
        out.append(P('k = %d' % k, r'f^{(%d)}(%s) = %s,\quad \frac{f^{(%d)}(%s)}{%d!} = %s' % (k, L(p0), L(val), k, L(p0), k, L(sp.simplify(val / sp.factorial(k)))), 1))
        soma += val / sp.factorial(k) * (x - p0) ** k
        atual = sp.diff(atual, x)
    out.append(P('resultado', L(sp.expand(soma)), 0))
    return out, soma


# ====================================================================== auxiliares de exibição
def _par(e):
    """LaTeX com parênteses se for soma ou negativo"""
    s = L(e)
    try:
        if e.is_Add or e.could_extract_minus_sign():
            return r'\left(' + s + r'\right)'
    except Exception:
        pass
    return s


def _termos(e):
    return list(e.args) if e.is_Add else [e]


def _unico_simbolo(e):
    livres = sorted(e.free_symbols, key=lambda s: s.name)
    if not livres:
        return None
    return next((s for s in livres if s.name == 'x'), livres[0]) if len(livres) == 1 else None


# ====================================================================== expandir
def _distribui(acc, f, out, nivel):
    """(acc)(f): distribui cada termo de um nos termos do outro e agrupa"""
    bruto = ' + '.join(r'%s \cdot %s' % (_par(ta), _par(tb)) for ta in _termos(acc) for tb in _termos(f))
    novo = sp.expand(acc * f)
    out.append(P('propriedade distributiva: cada termo de um fator multiplica cada termo do outro', r'%s\,%s = %s' % (_par(acc), _par(f), bruto), nivel))
    out.append(P('efetuando os produtos e agrupando os termos semelhantes', r'= %s' % L(novo), nivel))
    return novo


def _expande_item(item, out, nivel):
    if item.is_Pow and item.base.is_Add and item.exp.is_Integer and 2 <= item.exp <= 5:
        n = int(item.exp)
        out.append(P('potência de uma soma = produto repetido', r'%s^{%d} = %s' % (_par(item.base), n, r'\,'.join([_par(item.base)] * n)), nivel))
        acc = item.base
        for _ in range(n - 1):
            if len(out) >= LIMITE_PASSOS:
                break
            acc = _distribui(acc, item.base, out, nivel + 1)
        return sp.expand(item)
    if item.is_Mul and any(a.is_Add or (a.is_Pow and a.base.is_Add and a.exp.is_Integer and a.exp > 1) for a in item.args):
        fatores = []
        for a in item.args:
            if a.is_Pow and a.base.is_Add and a.exp.is_Integer and 2 <= a.exp <= 5:
                fatores += [a.base] * int(a.exp)
            else:
                fatores.append(a)
        fatores.sort(key=lambda a: (0 if not a.is_Add else 1))          # monômios primeiro
        acc = fatores[0]
        for f in fatores[1:]:
            if len(out) >= LIMITE_PASSOS:
                break
            if acc.is_Add or f.is_Add:
                acc = _distribui(acc, f, out, nivel)
            else:
                acc = sp.expand(acc * f)
        return sp.expand(item)
    return sp.expand(item)


def passos_expandir(expr):
    out = [P('expressão original', L(expr), 0)]
    res = sp.expand(expr)
    if res == expr:
        out.append(P('já está expandida', L(expr), 0))
        return out, res
    ativos = [t for t in _termos(expr) if sp.expand(t) != t]
    if len(ativos) > 1 and expr.is_Add:
        for k, t in enumerate(ativos):
            out.append(P('termo %d da soma' % (k + 1), L(t), 0))
            _expande_item(t, out, 1)
        out.append(P('somando tudo e agrupando os termos semelhantes', L(expr) + ' = ' + L(res), 0))
    else:
        _expande_item(expr, out, 0)
        out.append(P('resultado', L(expr) + ' = ' + L(res), 0))
    return out, res


# ====================================================================== fatorar
def _raiz_exata(e, syms):
    """raiz quadrada de e se for um polinômio (símbolos tratados como positivos); senão None"""
    pos = {s: sp.Symbol(s.name, positive=True) for s in syms}
    volta = {v: k for k, v in pos.items()}
    try:
        r = sp.sqrt(sp.expand(e).xreplace(pos)).xreplace(volta)
        return r if r.is_polynomial(*syms) else None
    except Exception:
        return None


def _fatora_quadrado_soma(q, out, nivel):
    """diferença de quadrados e trinômio quadrado perfeito; True se tratou"""
    syms = sorted(q.free_symbols, key=lambda s: s.name)
    if q.is_Add and len(q.args) == 2:
        a, b = q.args
        for u, w in ((a, b), (b, a)):
            if w.could_extract_minus_sign():
                ru, rw = _raiz_exata(u, syms), _raiz_exata(-w, syms)
                if ru is not None and rw is not None and sp.expand((ru - rw) * (ru + rw) - q) == 0:
                    out.append(P('diferença de quadrados: a² − b² = (a − b)(a + b)', r'%s = (%s)^2 - (%s)^2 = \left(%s - %s\right)\left(%s + %s\right)' % (L(q), L(ru), L(rw), L(ru), L(rw), L(ru), L(rw)), nivel))
                    return True
    if q.is_Add and len(q.args) == 3:
        f = sp.factor(q)
        base, e = f.as_base_exp()
        if e == 2 and base.is_Add:
            out.append(P('trinômio quadrado perfeito: a² ± 2ab + b² = (a ± b)²', r'%s = %s' % (L(q), L(f)), nivel))
            return True
    return False


def _fatora_polinomio(q, out, nivel):
    x = _unico_simbolo(q)
    if x is None:
        return
    try:
        poly = sp.Poly(q, x)
    except Exception:
        return
    grau = poly.degree()
    if grau == 2:
        a, b, c = poly.all_coeffs()
        d = sp.simplify(b ** 2 - 4 * a * c)
        raizes = sp.solve(q, x)
        out.append(P('trinômio do 2º grau: raízes pela fórmula de Bhaskara', r'a = %s,\ b = %s,\ c = %s,\quad \Delta = b^2 - 4ac = %s' % (L(a), L(b), L(c), L(d)), nivel))
        if len(raizes) == 2 and all(r.is_rational for r in raizes):
            r1, r2 = raizes
            out.append(P('raízes', r'%s_1 = %s,\quad %s_2 = %s' % (L(x), L(r1), L(x), L(r2)), nivel))
            out.append(P('forma fatorada: a(x − x₁)(x − x₂)', r'%s = %s\left(%s\right)\left(%s\right)' % (L(q), L(a), L(sp.expand(x - r1)), L(sp.expand(x - r2))), nivel))
        else:
            out.append(P('as raízes não são racionais: não fatora em fatores com coeficientes racionais', '', nivel))
    elif grau >= 3:
        atual = q
        for _ in range(4):
            try:
                rs = sp.roots(sp.Poly(atual, x), filter='Q')
            except Exception:
                break
            if not rs:
                break
            r = sorted(rs, key=lambda z: (abs(z), z))[0]
            quoc, resto = sp.div(sp.Poly(atual, x), sp.Poly(x - r, x))
            out.append(P('teste de raiz racional: %s = %s' % (M_(x), M_(r)), r'q\left(%s\right) = %s \;\Rightarrow\; \left(%s\right)\ \text{é fator}' % (L(r), L(sp.simplify(atual.subs(x, r))), L(sp.expand(x - r))), nivel))
            out.append(P('dividindo o polinômio por (x − r)', r'%s = \left(%s\right)\left(%s\right)' % (L(atual), L(sp.expand(x - r)), L(quoc.as_expr())), nivel))
            atual = quoc.as_expr()
            if sp.Poly(atual, x).degree() <= 2:
                break
        if atual != q and sp.factor(atual) != atual:
            out.append(P('fatorando o que sobrou', L(atual) + ' = ' + L(sp.factor(atual)), nivel))


def passos_fatorar(expr, nivel=0, completo=True):
    if expr.is_Integer and completo:
        return passos_fatorar_inteiro(expr)
    out = [P('expressão original', L(expr), nivel)] if completo else []
    res = sp.factor(expr)
    if res == expr:
        out.append(P('já está fatorada (não há fatoração com coeficientes racionais)', L(expr), nivel))
        return out, res
    cur = expr
    try:
        ft = sp.factor_terms(expr)
    except Exception:
        ft = expr
    if ft != expr and ft.is_Mul:
        out.append(P('colocando o fator comum em evidência', L(expr) + ' = ' + L(ft), nivel))
        cur = ft
    for q in [p for p in sp.Mul.make_args(cur) if p.is_Add]:
        if len(out) >= LIMITE_PASSOS:
            break
        fq = sp.factor(q)
        if fq == q:
            continue
        if not _fatora_quadrado_soma(q, out, nivel):
            _fatora_polinomio(q, out, nivel)
    out.append(P('resultado', L(expr) + ' = ' + L(res), nivel))
    return out, res


# ====================================================================== cancelar / simplificar
def passos_cancelar(expr):
    out = [P('expressão original', L(expr), 0)]
    junto = sp.together(expr)
    if junto != expr:
        out.append(P('colocando tudo sobre um denominador comum', L(expr) + ' = ' + L(junto), 0))
    num, den = sp.fraction(junto)
    if den == 1:
        res = sp.simplify(expr)
        out.append(P('resultado', L(expr) + ' = ' + L(res), 0))
        return out, res
    fn, fd = sp.factor(num), sp.factor(den)
    if fn != num:
        out.append(P('fatorando o numerador', L(num) + ' = ' + L(fn), 1))
        out += passos_fatorar(num, 2, False)[0][:-1]
    if fd != den:
        out.append(P('fatorando o denominador', L(den) + ' = ' + L(fd), 1))
        out += passos_fatorar(den, 2, False)[0][:-1]
    out.append(P('frações com os polinômios fatorados', L(junto) + r' = \frac{%s}{%s}' % (L(fn), L(fd)), 0))
    comum = sp.gcd(num, den)
    res = sp.cancel(junto)
    if comum != 1 and not comum.is_number:
        out.append(P('cancelando o fator comum (diferente de zero)', r'\frac{%s}{%s} = %s' % (L(fn), L(fd), L(res)), 0))
    else:
        out.append(P('não há fator comum para cancelar', r'\frac{%s}{%s}' % (L(fn), L(fd)), 0))
    return out, res


def passos_simplificar(expr, op='simplificar'):
    try:
        racional = expr.is_rational_function()
    except Exception:
        racional = False
    if racional and not expr.is_polynomial():
        return passos_cancelar(expr)
    if expr.is_polynomial():
        # polinômio: expandir e agrupar termos semelhantes
        o, r = passos_expandir(expr)
        return o, sp.simplify(expr) if sp.simplify(expr) != r and sp.count_ops(sp.simplify(expr)) < sp.count_ops(r) else r
    res = sp.simplify(expr) if op != 'trigsimp' else sp.trigsimp(expr)
    out = [P('expressão original', L(expr), 0)]
    nome = 'aplicando identidades trigonométricas' if (expr.has(sp.sin, sp.cos, sp.tan) or op == 'trigsimp') else 'simplificando'
    out.append(P(nome, L(expr) + ' = ' + L(res), 0))
    return out, res


# ====================================================================== limites
def _rac(e, x):
    try:
        return e.is_rational_function(x)
    except Exception:
        return False


def passos_limite(expr, x, p0):
    out = []
    lim_tex = r'\lim_{%s \to %s}' % (L(x), L(p0))
    infinito = p0 in (sp.oo, -sp.oo)
    # 1) substituição direta
    if not infinito:
        try:
            direto = expr.subs(x, p0)
        except Exception:
            direto = None
        if direto is not None and not _indeterminada(direto) and not direto.has(sp.oo, -sp.oo):
            out.append(P('substituição direta (a função é contínua no ponto)', lim_tex + ' ' + L(expr) + ' = ' + L(direto), 0))
            res = sp.simplify(direto)
            if res != direto:
                out.append(P('simplificando', '= ' + L(res), 0))
            return out, res
        out.append(P('substituindo %s por %s: forma indeterminada ou infinita' % (M_(x), M_(p0)), lim_tex + ' ' + L(expr), 0))
    else:
        out.append(P('limite no infinito', lim_tex + ' ' + L(expr), 0))
    if not infinito:
        try:
            lm, lp = sp.limit(expr, x, p0, '-'), sp.limit(expr, x, p0, '+')
        except Exception:
            lm = lp = None
        if lm is not None and lm != lp:
            out.append(P('limites laterais', r'\lim_{%s \to %s^-} %s = %s,\qquad \lim_{%s \to %s^+} %s = %s' % (L(x), L(p0), L(expr), L(lm), L(x), L(p0), L(expr), L(lp)), 1))
            out.append(P('os limites laterais são diferentes: o limite não existe', lim_tex + ' ' + L(expr) + r' \;\text{não existe}', 0))
            return out, sp.nan
    num, den = sp.fraction(sp.together(expr))
    # 2) racional em ±∞: divide pelo termo dominante
    if infinito and _rac(expr, x) and den != 1:
        try:
            pn, pd = sp.Poly(num, x), sp.Poly(den, x)
            n, m = pn.degree(), pd.degree()
            k = max(n, m)
            out.append(P('divide numerador e denominador pela maior potência: %s' % M_(x ** k), lim_tex + r' \frac{%s}{%s} = %s \frac{%s}{%s}' % (L(num), L(den), lim_tex, L(sp.expand(num / x ** k)), L(sp.expand(den / x ** k))), 0))
            out.append(P('cada termo da forma c/%s^j (j > 0) tende a 0' % M_(x), r'\lim_{%s \to %s} \frac{c}{%s^{j}} = 0' % (L(x), L(p0), L(x)), 1))
            a, b = pn.LC(), pd.LC()
            if n == m:
                out.append(P('graus iguais: sobram só os coeficientes dominantes', lim_tex + r' \frac{%s}{%s} = \frac{%s}{%s}' % (L(num), L(den), L(a), L(b)), 0))
            elif n < m:
                out.append(P('grau do numerador menor: o denominador cresce mais rápido', lim_tex + r' \frac{%s}{%s} = 0' % (L(num), L(den)), 0))
            else:
                out.append(P('grau do numerador maior: o numerador cresce mais rápido (o sinal depende dos coeficientes e de %s → %s)' % (M_(x), M_(p0)), '', 0))
        except Exception:
            pass
        res = sp.limit(expr, x, p0)
        out.append(P('resultado', lim_tex + ' ' + L(expr) + ' = ' + L(res), 0))
        return out, res
    # 3) racional num ponto finito, 0/0: fatora e cancela
    if not infinito and _rac(expr, x) and den != 1:
        try:
            vn, vd = sp.limit(num, x, p0), sp.limit(den, x, p0)
        except Exception:
            vn = vd = None
        if vn == 0 and vd == 0:
            fn, fd = sp.factor(num), sp.factor(den)
            out.append(P('numerador → 0 e denominador → 0: forma 0/0; o fator (%s − %s) se repete' % (M_(x), M_(p0)), r'\frac{%s}{%s} = \frac{%s}{%s}' % (L(num), L(den), L(fn), L(fd)), 0))
            canc = sp.cancel(expr)
            out.append(P('cancelando o fator comum (para %s ≠ %s, que é o que importa no limite)' % (M_(x), M_(p0)), r'= %s' % L(canc), 0))
            val = canc.subs(x, p0)
            out.append(P('agora a substituição direta funciona', lim_tex + ' ' + L(canc) + ' = ' + L(val), 0))
            return out, sp.simplify(val)
    # 4) quociente: L'Hôpital
    cur_n, cur_d = num, den
    if den != 1:
        for k in range(1, 5):
            try:
                vn = sp.limit(cur_n, x, p0)
                vd = sp.limit(cur_d, x, p0)
            except Exception:
                break
            indet = (vn == 0 and vd == 0) or (vn in (sp.oo, -sp.oo) and vd in (sp.oo, -sp.oo))
            out.append(P('numerador → %s, denominador → %s' % (M_(vn), M_(vd)), r'\frac{%s}{%s}' % (L(vn), L(vd)) + (r' \;\Rightarrow\; \text{forma indeterminada}' if indet else ''), 1))
            if not indet:
                break
            dn, dd = sp.diff(cur_n, x), sp.diff(cur_d, x)
            out.append(P("regra de L'Hôpital (derivando numerador e denominador)", lim_tex + r' \frac{%s}{%s} = %s \frac{%s}{%s}' % (L(cur_n), L(cur_d), lim_tex, L(dn), L(dd)), 0))
            cur_n, cur_d = dn, dd
    res = sp.limit(expr, x, p0)
    out.append(P('resultado', lim_tex + ' ' + L(expr) + ' = ' + L(res), 0))
    return out, res


# ====================================================================== sistemas de equações
def _matriz_tex(M, n):
    linhas = []
    for i in range(M.rows):
        linhas.append(' & '.join(L(M[i, j]) for j in range(M.cols)))
    col = 'c' * n + '|' + 'c'
    return r'\left[\begin{array}{%s} %s \end{array}\right]' % (col, r' \\ '.join(linhas))


def _sistema_tex(eqs, vs):
    return r'\begin{cases} ' + r' \\ '.join(L(sp.Eq(e, 0)) for e in eqs) + r' \end{cases}'


def _fmt_sol(s):
    return ',\\ '.join('%s = %s' % (L(k), L(v)) for k, v in s.items())


def passos_sistema(eqs, vs):
    """eqs: expressões (cada uma = 0); vs: lista de símbolos"""
    out = [P('sistema', _sistema_tex(eqs, vs), 0)]
    grau = max((sp.Poly(e, *vs).total_degree() for e in eqs), default=0)
    sols = []
    if grau <= 1:
        A, b = sp.linear_eq_to_matrix(eqs, vs)
        M = A.row_join(b)
        n = len(vs)
        out.append(P('forma matricial: matriz aumentada [A | b]', _matriz_tex(M, n), 0))
        lin = 0
        pivos = []
        for col in range(n):
            r = next((i for i in range(lin, M.rows) if M[i, col] != 0), None)
            if r is None:
                continue
            if r != lin:
                M.row_swap(r, lin)
                out.append(P('troca das linhas L%d ↔ L%d' % (lin + 1, r + 1), _matriz_tex(M, n), 1))
            p = M[lin, col]
            if p != 1:
                M[lin, :] = M[lin, :] / p
                out.append(P('L%d ← L%d ÷ (%s)' % (lin + 1, lin + 1, sp.sstr(p)), _matriz_tex(M, n), 1))
            for i in range(M.rows):
                if i != lin and M[i, col] != 0:
                    m = M[i, col]
                    M[i, :] = M[i, :] - m * M[lin, :]
                    out.append(P('L%d ← L%d − (%s)·L%d' % (i + 1, i + 1, sp.sstr(m), lin + 1), _matriz_tex(M, n), 1))
            pivos.append(col)
            lin += 1
            if len(out) >= LIMITE_PASSOS:
                break
        imposs = any(all(M[i, j] == 0 for j in range(n)) and M[i, n] != 0 for i in range(M.rows))
        if imposs:
            out.append(P('uma linha vira 0 = c (c ≠ 0): o sistema é impossível (sem solução)', _matriz_tex(M, n), 0))
            out.append(P('solução', r'\emptyset', 0))
            return out, []
        livres = [vs[j] for j in range(n) if j not in pivos]
        sol = sp.linsolve((A, b), *vs)
        if not livres:
            out.append(P('matriz escalonada reduzida: lê-se a solução', _matriz_tex(M, n), 0))
            t = list(sol)[0]
            d = dict(zip(vs, t))
            out.append(P('solução única', _fmt_sol(d), 0))
            return out, [d]
        out.append(P('há variáveis livres (%s): o sistema tem infinitas soluções' % ', '.join(M_(v) for v in livres), _matriz_tex(M, n), 0))
        t = list(sol)[0]
        d = dict(zip(vs, t))
        out.append(P('solução geral (as variáveis livres são parâmetros)', _fmt_sol(d), 0))
        return out, [d]
    # não linear (2 equações, 2 incógnitas): substituição
    if len(eqs) == 2 and len(vs) == 2:
        escolha = None
        for i, e in enumerate(eqs):
            for v in vs:
                try:
                    if sp.Poly(e, v).degree() == 1:
                        escolha = (i, v); break
                except Exception:
                    pass
            if escolha:
                break
        if escolha:
            i, v = escolha
            outro = [w for w in vs if w != v][0]
            j = 1 - i
            expr_v = sp.solve(eqs[i], v)[0]
            out.append(P('isolando %s na equação %d' % (M_(v), i + 1), L(v) + ' = ' + L(expr_v), 0))
            sub = sp.simplify(eqs[j].subs(v, expr_v))
            out.append(P('substituindo na equação %d' % (j + 1), L(sp.Eq(sub, 0)), 0))
            sub_passos, raizes = passos_equacao(sp.numer(sp.together(sub)), outro)
            for pp in sub_passos:
                pp['nivel'] += 1
            out += sub_passos
            for r in raizes:
                val = sp.simplify(expr_v.subs(outro, r))
                out.append(P('voltando para achar %s quando %s = %s' % (M_(v), M_(outro), M_(r)), L(v) + ' = ' + L(val), 1))
                sols.append({v: val, outro: r})
            sols = [{k: s[k] for k in vs} for s in sols]
            out.append(P('soluções (pares)', ',\\quad '.join('(' + ', '.join(L(s[k]) for k in vs) + ')' for s in sols) if sols else r'\emptyset', 0))
            return out, sols
    try:
        brutas = sp.solve(eqs, vs, dict=True)
    except Exception:
        brutas = []
    out.append(P('sem método passo a passo para este sistema; resultado do SymPy', ',\\quad '.join('(' + ', '.join(L(s.get(k, k)) for k in vs) + ')' for s in brutas) if brutas else r'\emptyset', 0))
    return out, brutas


# ====================================================================== limites com raízes (conjugado)
def _tem_raiz(e):
    return any(p.exp == sp.S.Half for p in e.atoms(sp.Pow))


def _passos_limite_conjugado(expr, x, p0):
    """multiplica e divide pelo conjugado; devolve (passos, resultado) ou None"""
    lim_tex = r'\lim_{%s \to %s}' % (L(x), L(p0))
    num, den = sp.fraction(sp.together(expr))
    alvos = [('num', num), ('den', den)] if den != 1 else [('tudo', num)]
    for lado, alvo in alvos:
        if alvo.is_Add and len(alvo.args) == 2 and _tem_raiz(alvo):
            a, b = alvo.args
            conj = a - b
            prod = sp.expand(a ** 2 - b ** 2)
            if lado == 'num':
                novo_bruto = Mul(Mul(num, conj, evaluate=False), Pow(Mul(den, conj, evaluate=False), -1), evaluate=False)
                novo = sp.simplify(prod / (den * conj))
                nome = 'multiplicando numerador e denominador pelo conjugado do numerador'
                bruto_tex = r'\frac{%s \cdot %s}{%s \cdot %s}' % (_par(num), _par(conj), _par(den), _par(conj))
            elif lado == 'den':
                novo = sp.simplify(num * conj / prod)
                nome = 'multiplicando numerador e denominador pelo conjugado do denominador'
                bruto_tex = r'\frac{%s \cdot %s}{%s \cdot %s}' % (_par(num), _par(conj), _par(den), _par(conj))
            else:
                novo = sp.simplify(prod / conj)
                nome = 'multiplicando e dividindo pelo conjugado: (a + b)(a − b) = a² − b²'
                bruto_tex = r'\frac{\left(%s\right)\left(%s\right)}{%s}' % (L(alvo), L(conj), L(conj))
            if novo == expr:
                continue
            out = [P(nome, lim_tex + ' ' + L(expr) + ' = ' + lim_tex + ' ' + bruto_tex, 0),
                   P('produto notável no numerador/denominador e simplificação', '= ' + lim_tex + ' ' + L(novo), 0)]
            sub, res = passos_limite(novo, x, p0, _conj=False)
            for pp in sub:
                pp['nivel'] += 1
            return out + sub, res
    return None


_passos_limite_base = passos_limite


# ====================================================================== limites fundamentais e potências indeterminadas
def _lim_tex(x, p0):
    return r'\lim_{%s \to %s}' % (L(x), L(p0))


def _finito(v):
    return v is not None and v.is_finite is True


def _lhopital(num, den, x, p0, out, nivel):
    """aplica L'Hôpital em num/den (já uma forma 0/0 ou ∞/∞); devolve o limite ou None"""
    lim = _lim_tex(x, p0)
    for _ in range(4):
        dn, dd = sp.diff(num, x), sp.diff(den, x)
        q = sp.cancel(sp.together(dn / dd))
        out.append(P("regra de L'Hôpital: deriva em cima e embaixo",
                     lim + r' \frac{%s}{%s} = %s \frac{%s}{%s} = %s %s' % (L(num), L(den), lim, L(dn), L(dd), lim, L(q)), nivel))
        v = sp.limit(q, x, p0)
        if _finito(v) or v in (sp.oo, -sp.oo):
            out.append(P('agora dá para calcular', lim + ' ' + L(q) + ' = ' + L(v), nivel))
            return v
        num, den = sp.fraction(q)
    return None


def _passos_produto(expr, x, p0):
    """forma 0·∞: vira quociente"""
    if not expr.is_Mul or any(f.is_Pow and f.exp.could_extract_minus_sign() for f in expr.args):
        return None          # quociente escrito como tal: o caminho dos quocientes explica melhor
    zeros, grandes, resto = [], [], []
    for f in expr.args:
        v = sp.limit(f, x, p0) if f.has(x) else f
        (zeros if v == 0 else grandes if v in (sp.oo, -sp.oo, sp.zoo) else resto).append(f)
    if not zeros or not grandes:
        return None
    z, g = Mul(*zeros), Mul(*grandes, *resto)
    lim = _lim_tex(x, p0)
    # o logaritmo fica em cima (derivar ln simplifica; derivar 1/ln complica)
    num, den = (g, 1 / z) if g.has(sp.log) or not z.has(sp.log) else (z, 1 / g)
    out = [P('forma 0·∞: um fator tende a 0 e o outro cresce sem limite, então o produto pode dar qualquer coisa', lim + ' ' + L(expr), 0),
           P('escreve o produto como quociente (dividir por 1/a é o mesmo que multiplicar por a)', L(expr) + r' = \frac{%s}{%s}' % (L(num), L(den)), 0)]
    v = _lhopital(num, den, x, p0, out, 1)
    res = sp.limit(expr, x, p0)
    if v is None or sp.simplify(v - res) != 0 and v != res:
        return None
    out.append(P('resultado', lim + ' ' + L(expr) + ' = ' + L(res), 0))
    return out, res


def _passos_potencia(expr, x, p0):
    """f(x)^g(x) nas formas 1^∞, 0^0 e ∞^0: toma o logaritmo, o que transforma a potência em produto.
    Não usa o limite de Euler (1 + 1/n)^n → e como regra: ele é justamente um dos casos que se quer justificar."""
    if not (expr.is_Pow and expr.base.has(x) and expr.exp.has(x)):
        return None
    f, g = expr.base, expr.exp
    lf, lg = sp.limit(f, x, p0), sp.limit(g, x, p0)
    infs = (sp.oo, -sp.oo, sp.zoo)
    if lf == 1 and lg in infs:
        forma, porque = r'1^\infty', 'a base chega perto de 1, mas nunca é 1, e o expoente cresce sem parar: os dois efeitos competem'
    elif lf == 0 and lg == 0:
        forma, porque = '0^0', 'base e expoente tendem a 0 e puxam o valor para lados diferentes'
    elif lf in infs and lg == 0:
        forma, porque = r'\infty^0', 'a base cresce sem parar enquanto o expoente tende a 0'
    else:
        return None
    res = sp.limit(expr, x, p0)
    lim = _lim_tex(x, p0)
    h, q = sp.log(f), 1 / g
    out = [P('forma $%s$: %s' % (forma, porque), lim + ' ' + L(expr), 0)]
    if p0 == sp.oo and x.name in ('n', 'k', 'm'):
        out.append(P('trata $%s$ como variável real (se o limite existe para $%s$ real, é o mesmo para $%s$ natural)' % (x.name, x.name, x.name), '', 0))
    out.append(P('chama a expressão de $y$ e toma o logaritmo: o expoente desce multiplicando', r'y = %s \;\Rightarrow\; \ln y = %s \cdot %s' % (L(expr), _par(g), L(h)), 0))
    out.append(P('escreve esse produto como quociente, para poder usar L\'Hôpital (agora é $%s$)' % (r'\frac{0}{0}' if lf == 1 or lg in infs else r'\frac{\infty}{\infty}'),
                 r'\ln y = \frac{%s}{%s}' % (L(h), L(q)), 0))
    v = _lhopital(h, q, x, p0, out, 1)
    if v is None:
        return None
    fim = sp.exp(v)
    if fim != res and sp.simplify(fim - res) != 0:
        return None
    out.append(P('logo $\\ln y \\to %s$. Como $y = e^{\\ln y}$ e a exponencial é contínua, $y \\to e^{%s}$' % (L(v), L(v)), lim + ' ' + L(expr) + ' = e^{' + L(v) + '}' + ('' if res == sp.exp(v, evaluate=False) else ' = ' + L(res)), 0))
    return out, res


def _justifica_fundamental(expr, x, miolo, lim, res):
    X = L(x)
    ini = P('forma 0/0', lim + ' ' + L(expr), 0)
    if isinstance(miolo, sp.sin):
        return [ini, P('no círculo unitário, para $0 < |%s| < \\pi/2$, comparando as áreas do triângulo, do setor e do triângulo maior' % X, r'\cos %s < \frac{\operatorname{sen} %s}{%s} < 1' % (X, X, X), 0),
                P('quando $%s \\to 0$, $\\cos %s \\to 1$: os dois lados vão para 1' % (X, X), r'\cos %s \to 1' % X, 0),
                P('teorema do confronto: o que fica no meio também vai para 1', lim + ' ' + L(expr) + ' = 1', 0)], res
    if isinstance(miolo, sp.exp) or (miolo.is_Add and miolo.has(sp.exp)):
        f_, d_ = L(sp.exp(x)), r"f'(%s) = e^{%s}" % (X, X)
    elif isinstance(miolo, sp.log):
        f_, d_ = r'\ln(1+%s)' % X, r"f'(%s) = \frac{1}{1+%s}" % (X, X)
    elif isinstance(miolo, sp.tan):
        return [ini, P('separa a tangente em seno sobre cosseno', L(expr) + r' = \frac{\operatorname{sen} %s}{%s} \cdot \frac{1}{\cos %s}' % (X, X, X), 0),
                P('o primeiro fator tende a 1 (confronto no círculo unitário) e o segundo a $1/\\cos 0 = 1$', lim + ' ' + L(expr) + ' = 1', 0)], res
    elif miolo.has(sp.cos):
        sinal = '' if res > 0 else '-'
        return [ini, P('multiplica em cima e embaixo por $1 + \\cos %s$ e usa $1 - \\cos^2 = \\operatorname{sen}^2$' % X,
                       L(expr) + r' = %s\left(\frac{\operatorname{sen} %s}{%s}\right)^{2} \cdot \frac{1}{1+\cos %s}' % (sinal, X, X, X), 0),
                P('o quadrado tende a 1 (confronto no círculo unitário) e a outra fração a $1/2$', lim + ' ' + L(expr) + ' = ' + L(res), 0)], res
    else:
        return None
    return [ini, P('é a própria definição de derivada: com $f(%s) = %s$, o quociente é $\\frac{f(%s) - f(0)}{%s}$' % (X, f_, X, X), lim + r" \frac{f(%s) - f(0)}{%s - 0} = f'(0)" % (X, X), 0),
            P('deriva e calcula em 0', d_ + r" \;\Rightarrow\; f'(0) = " + L(res), 0)], res


def _passos_fundamental(expr, x, p0):
    """reconhece sen u/u, tg u/u, (e^u − 1)/u, (a^u − 1)/u, ln(1+u)/u, (1 − cos u)/u², arcsen u/u e arctg u/u"""
    num, den = sp.fraction(sp.together(expr))
    if den == 1 or not den.has(x):
        return None
    k_num, miolo = num.as_independent(x, as_Add=False)
    achado = None
    nomes = {sp.sin: r'\operatorname{sen}', sp.tan: r'\operatorname{tg}', sp.asin: r'\arcsin', sp.atan: r'\arctan'}
    if type(miolo) in nomes:
        u = miolo.args[0]
        achado = (u, 1, sp.S.One, miolo, r'\lim_{u \to 0} \frac{%s u}{u} = 1' % nomes[type(miolo)])
    elif isinstance(miolo, sp.log):
        u = sp.expand(miolo.args[0] - 1)
        achado = (u, 1, sp.S.One, miolo, r'\lim_{u \to 0} \frac{\ln\left(1+u\right)}{u} = 1')
    elif miolo.is_Add and len(miolo.args) == 2:
        c, t = miolo.as_coeff_Add()
        sinal = 1
        if c == 1:          # 1 - ...
            sinal, t = -1, -t
        if c in (1, -1):
            if isinstance(t, sp.exp):
                u = t.args[0]
                achado = (u, 1, sp.S.One, t - 1, r'\lim_{u \to 0} \frac{e^{u}-1}{u} = 1')
            elif t.is_Pow and t.base.is_number and t.exp.has(x):
                u = t.exp
                achado = (u, 1, sp.log(t.base), t - 1, r'\lim_{u \to 0} \frac{a^{u}-1}{u} = \ln a')
            elif isinstance(t, sp.cos):
                u = t.args[0]
                achado = (u, 2, sp.Rational(1, 2), 1 - t, r'\lim_{u \to 0} \frac{1-\cos u}{u^{2}} = \frac{1}{2}')
            if achado:
                k_num = k_num * (sinal if not isinstance(t, sp.cos) else -sinal)
    if achado is None:
        return None
    u, k, valor, F, regra = achado
    if not u.has(x) or sp.limit(u, x, p0) != 0:
        return None
    resto = sp.cancel(sp.together(k_num * u ** k / den))
    lr = sp.limit(resto, x, p0)
    res = sp.limit(expr, x, p0)
    if not _finito(lr) or (sp.simplify(valor * lr - res) != 0 and valor * lr != res):
        return None
    lim = _lim_tex(x, p0)
    ukk = u ** k
    if u == x and resto == 1 and p0 == 0:          # a expressão É o limite fundamental: justificar, não citar
        r = _justifica_fundamental(expr, x, miolo, lim, res)
        if r is not None:
            return r
    out = [P('forma 0/0 com um limite fundamental escondido', lim + ' ' + L(expr), 0),
           P('o limite fundamental que serve aqui (vale para qualquer $u$ que tende a 0)', regra, 0),
           P('aqui $u = %s$, que tende a 0; multiplica e divide por $%s$ para ele aparecer' % (L(u), L(ukk)),
             L(expr) + r' = \frac{%s}{%s} \cdot %s' % (L(F), L(ukk), _par(resto)), 0),
           P('o primeiro fator tende a $%s$ e o segundo a $%s$' % (L(valor), L(lr)), lim + ' ' + L(expr) + r' = %s \cdot %s = %s' % (_par(valor), _par(lr), L(res)), 0)]
    return out, res


def passos_limite(expr, x, p0, _conj=True):
    out, res = _passos_limite_base(expr, x, p0)
    if res is sp.nan:
        return out, res
    for especial in (_passos_potencia, _passos_fundamental, _passos_produto):
        # a potência vem antes da substituição direta: 0^0 dá "1" ao substituir, mas é indeterminado
        if especial is not _passos_potencia and out and out[0]['regra'].startswith('substituição direta'):
            break
        try:
            r = especial(expr, x, p0)
        except Exception:
            r = None
        if r is not None:
            return r
    if _conj and _tem_raiz(expr) and not (out and out[0]['regra'].startswith('substituição direta')):
        try:
            r = _passos_limite_conjugado(expr, x, p0)
        except Exception:
            r = None
        if r is not None:
            return r
    return out, res


# ====================================================================== equações com funções (isolando camada por camada)
_K = sp.Symbol('k', integer=True)


def _camadas(core, c, x, out, nivel, prof=0):
    """resolve core(x) = c descascando a função de fora para dentro; devolve lista de soluções (em x) ou None"""
    if prof > 6 or len(out) >= LIMITE_PASSOS:
        return None
    eq = lambda a, b: L(a) + ' = ' + L(b)
    if core == x:
        return [c]
    # coeficiente que multiplica
    if core.is_Mul:
        k = Mul(*[a for a in core.args if not a.has(x)])
        resto = Mul(*[a for a in core.args if a.has(x)])
        if k != 1 and resto.has(x):
            novo = sp.simplify(c / k)
            out.append(P('dividindo os dois lados por %s' % M_(k), eq(resto, novo), nivel))
            return _camadas(resto, novo, x, out, nivel, prof + 1)
        return None
    if core.is_Add:
        com = [a for a in core.args if a.has(x)]
        sem = [a for a in core.args if not a.has(x)]
        if len(com) == 1 and sem:
            novo = sp.simplify(c - Add(*sem))
            out.append(P('passando %s para o outro lado' % M_(Add(*sem)), eq(com[0], novo), nivel))
            return _camadas(com[0], novo, x, out, nivel, prof + 1)
        return None
    if core.is_Pow:
        b, e = core.as_base_exp()
        if b.has(x) and not e.has(x):
            if e.is_Rational and e.q == 2 and e.p == 1:                      # raiz quadrada
                out.append(P('elevando os dois lados ao quadrado (depois conferir: a raiz não é negativa)', eq(b, c ** 2) + (r',\quad ' + L(c) + r' \ge 0' if c.is_number is False or True else ''), nivel))
                if c.is_number and c < 0:
                    out.append(P('a raiz quadrada nunca é negativa: sem solução real', r'\emptyset', nivel))
                    return []
                return _camadas(b, c ** 2, x, out, nivel, prof + 1)
            n = e
            if n.is_Integer and n % 2 == 0:
                if c.is_number and c < 0:
                    out.append(P('potência par não dá resultado negativo: sem solução real', r'\emptyset', nivel))
                    return []
                r = sp.simplify(c ** (1 / n))
                out.append(P('tirando a raiz de índice %s (potência par: ± )' % M_(n), r'%s = \pm %s' % (L(b), L(r)), nivel))
                s1 = _camadas(b, r, x, out, nivel + 1, prof + 1) or []
                s2 = _camadas(b, -r, x, out, nivel + 1, prof + 1) if r != 0 else []
                return s1 + (s2 or [])
            r = sp.simplify(sp.real_root(c, n) if n.is_Integer else c ** (1 / n))
            out.append(P('tirando a raiz de índice %s' % M_(n), eq(b, r), nivel))
            return _camadas(b, r, x, out, nivel, prof + 1)
        if e.has(x) and not b.has(x):
            if c.is_number and c <= 0:
                out.append(P('uma potência de base positiva é sempre positiva: sem solução real', r'\emptyset', nivel))
                return []
            val = sp.simplify(sp.log(c) / sp.log(b))
            out.append(P('aplicando logaritmo de base %s aos dois lados' % M_(b), r'%s = \log_{%s}\left(%s\right) = %s' % (L(e), L(b), L(c), L(val)), nivel))
            return _camadas(e, val, x, out, nivel, prof + 1)
        return None
    if core.is_Function and len(core.args) == 1 and core.args[0].has(x):
        g = core.args[0]
        f = core.func
        if f == sp.exp:
            if c.is_number and c <= 0:
                out.append(P('e^u é sempre positivo: sem solução real', r'\emptyset', nivel))
                return []
            out.append(P('aplicando o logaritmo natural aos dois lados', eq(g, sp.log(c)), nivel))
            return _camadas(g, sp.log(c), x, out, nivel, prof + 1)
        if f == sp.log:
            out.append(P('aplicando a exponencial aos dois lados (e^ln u = u)', eq(g, sp.exp(c)), nivel))
            return _camadas(g, sp.exp(c), x, out, nivel, prof + 1)
        if f == sp.Abs:
            if c.is_number and c < 0:
                out.append(P('o módulo nunca é negativo: sem solução real', r'\emptyset', nivel))
                return []
            out.append(P('definição de módulo: |u| = c ⇔ u = c ou u = −c', r'%s = %s \quad\text{ou}\quad %s = %s' % (L(g), L(c), L(g), L(-c)), nivel))
            return (_camadas(g, c, x, out, nivel + 1, prof + 1) or []) + (_camadas(g, -c, x, out, nivel + 1, prof + 1) if c != 0 else [])
        if f in (sp.sin, sp.cos, sp.tan):
            if f != sp.tan and c.is_number and abs(c) > 1:
                out.append(P('o seno/cosseno só vale entre −1 e 1: sem solução real', r'\emptyset', nivel))
                return []
            if f == sp.sin:
                a = sp.asin(c)
                out.append(P('soluções gerais do seno (k inteiro): u = arcsen c + 2kπ  ou  u = π − arcsen c + 2kπ', r'%s = %s + 2k\pi \quad\text{ou}\quad %s = %s + 2k\pi' % (L(g), L(a), L(g), L(sp.simplify(sp.pi - a))), nivel))
                alvos = [a + 2 * _K * sp.pi, sp.pi - a + 2 * _K * sp.pi]
            elif f == sp.cos:
                a = sp.acos(c)
                out.append(P('soluções gerais do cosseno (k inteiro): u = ± arccos c + 2kπ', r'%s = \pm %s + 2k\pi' % (L(g), L(a)), nivel))
                alvos = [a + 2 * _K * sp.pi, -a + 2 * _K * sp.pi]
            else:
                a = sp.atan(c)
                out.append(P('soluções gerais da tangente (k inteiro): u = arctg c + kπ', r'%s = %s + k\pi' % (L(g), L(a)), nivel))
                alvos = [a + _K * sp.pi]
            sols = []
            for al in alvos:
                s = _camadas(g, al, x, out, nivel + 1, prof + 1)
                if s:
                    sols += s
            return sols
        if f in (sp.asin, sp.acos, sp.atan):
            inv = {sp.asin: sp.sin, sp.acos: sp.cos, sp.atan: sp.tan}[f]
            out.append(P('aplicando a função inversa aos dois lados', eq(g, inv(c)), nivel))
            return _camadas(g, sp.simplify(inv(c)), x, out, nivel, prof + 1)
    return None


def _equacao_funcoes(expr, x, out):
    """resolve expr = 0 isolando a incógnita; None se a forma não for tratada"""
    com = [a for a in sp.Add.make_args(expr) if a.has(x)]
    sem = [a for a in sp.Add.make_args(expr) if not a.has(x)]
    if len(com) != 1:
        return None
    core = com[0]
    c = sp.simplify(-Add(*sem)) if sem else sp.S.Zero
    if sem:
        out.append(P('isolando o termo com %s' % M_(x), L(core) + ' = ' + L(c), 0))
    return _camadas(core, c, x, out, 0)


def _passos_equacao_poli(expr, x):
    """(versão polinomial anterior)"""
    return _passos_equacao_base(expr, x)


_passos_equacao_base = passos_equacao


def passos_equacao(expr, x):
    try:
        eh_poli = expr.is_polynomial(x)
    except Exception:
        eh_poli = False
    if eh_poli:
        return _passos_equacao_base(expr, x)
    out = [P('equação', L(sp.Eq(expr, 0)), 0)]
    sols = None
    try:
        sols = _equacao_funcoes(expr, x, out)
    except Exception:
        sols = None
    if sols is None:
        fat = sp.factor(expr)
        if fat.is_Mul and len([a for a in fat.args if a.has(x)]) > 1:
            out.append(P('fatorando', L(fat) + ' = 0', 0))
            out.append(P('produto nulo: cada fator igual a zero', r'\quad\text{ou}\quad '.join('%s = 0' % L(f) for f in fat.args if f.has(x)), 0))
        else:
            out.append(P('esta forma não tem um caminho algébrico direto: resultado do SymPy', '', 0))
        try:
            sols = sp.solve(sp.Eq(expr, 0), x)
        except Exception:
            sols = []
        out.append(P('solução', L(x) + r' \in \{' + ', '.join(L(s) for s in sols) + r'\}' if sols else L(x) + r' \in \emptyset', 0))
        return out, sols
    sols = list(dict.fromkeys(sp.simplify(s) for s in sols))
    # confere as soluções de equações com raízes/logaritmos/módulos (as simplificações podem criar soluções falsas)
    bons = []
    for s in sols:
        try:
            if _K in s.free_symbols:
                bons.append(s)
                continue
            v = sp.simplify(expr.subs(x, s))
            if v == 0 or (v.is_number and abs(sp.N(v)) < 1e-9):
                bons.append(s)
            elif v.is_number and (v.has(sp.nan, sp.zoo) or v.is_real is False):
                out.append(P('verificação: %s = %s não serve (a expressão não é real/definida)' % (M_(x), M_(s)), '', 1))
            else:
                out.append(P('verificação: %s = %s não satisfaz a equação original (solução estranha)' % (M_(x), M_(s)), '', 1))
        except Exception:
            bons.append(s)
    if bons and len(bons) == len(sols) and any(a for a in expr.atoms(sp.Pow) if a.exp == sp.S.Half) or any(expr.has(f) for f in (sp.log, sp.Abs)):
        out.append(P('verificando as soluções na equação original', ',\\ '.join(L(x) + ' = ' + L(s) for s in bons) if bons else r'\emptyset', 0))
    geral = any(_K in s.free_symbols for s in bons)
    txt = L(x) + r' \in \left\{' + ', '.join(L(s) for s in bons) + r'\right\}' if bons else L(x) + r' \in \emptyset'
    if geral:
        txt += r'\quad (k \in \mathbb{Z})'
    out.append(P('solução', txt, 0))
    return out, bons


# ====================================================================== sistemas (qualquer tamanho): eliminação por substituição
def _resolve_rec(eqs, vs, out, nivel):
    eqs = [sp.numer(sp.together(sp.simplify(e))) for e in eqs]
    eqs = [e for e in eqs if e != 0]
    if any(e.is_number and e != 0 for e in eqs):
        out.append(P('uma equação virou uma contradição (número ≠ 0): sem solução', r'\emptyset', nivel))
        return []
    vs_uso = [v for v in vs if any(e.has(v) for e in eqs)]
    if not eqs:
        return [{}]
    if len(vs_uso) == 1:
        v = vs_uso[0]
        e0 = eqs[0]
        sub, raizes = passos_equacao(e0, v)
        for pp in sub:
            pp['nivel'] += nivel
        out += sub
        bons = []
        for r in raizes:
            if all(sp.simplify(e.subs(v, r)) == 0 for e in eqs[1:]):
                bons.append({v: r})
        if len(bons) < len(raizes):
            out.append(P('descartando as raízes que não servem nas outras equações', '', nivel))
        return bons
    melhor = None
    for i, e in enumerate(eqs):
        for v in vs_uso:
            try:
                if sp.Poly(e, v).degree() == 1:
                    custo = sp.count_ops(e)
                    if melhor is None or custo < melhor[0]:
                        melhor = (custo, i, v)
            except Exception:
                pass
    if melhor is None:
        try:
            brutas = sp.solve(eqs, vs_uso, dict=True)
        except Exception:
            brutas = []
        out.append(P('nenhuma equação é linear em alguma incógnita: resultado do SymPy', '', nivel))
        return brutas
    _, i, v = melhor
    expr_v = sp.simplify(sp.solve(eqs[i], v)[0])
    out.append(P('isolando %s na equação %d' % (M_(v), i + 1), L(v) + ' = ' + L(expr_v), nivel))
    restantes = [e.subs(v, expr_v) for j, e in enumerate(eqs) if j != i]
    if len(restantes) == 1:
        out.append(P('substituindo na outra equação', L(sp.Eq(sp.simplify(restantes[0]), 0)), nivel))
    else:
        out.append(P('substituindo nas outras equações (o sistema ganha uma incógnita a menos)', r'\begin{cases} ' + r' \\ '.join(L(sp.Eq(sp.simplify(e), 0)) for e in restantes) + r' \end{cases}', nivel))
    sub = _resolve_rec(restantes, [w for w in vs_uso if w != v], out, nivel + 1)
    sols = []
    for s in sub:
        val = sp.simplify(expr_v.subs(s))
        out.append(P('voltando: %s com %s' % (M_(v), ', '.join('%s = %s' % (M_(k), M_(w)) for k, w in s.items())), L(v) + ' = ' + L(val), nivel + 1))
        d = dict(s)
        d[v] = val
        sols.append(d)
    return sols


_passos_sistema_base = passos_sistema


def passos_sistema(eqs, vs):
    grau = max((sp.Poly(e, *vs).total_degree() for e in eqs), default=0)
    if grau <= 1:
        return _passos_sistema_base(eqs, vs)
    out = [P('sistema não linear', _sistema_tex(eqs, vs), 0)]
    sols = _resolve_rec(eqs, list(vs), out, 0)
    sols = [{k: s[k] for k in vs if k in s} for s in sols]
    out.append(P('soluções', ',\\quad '.join('(' + ', '.join(L(s.get(k, k)) for k in vs) + ')' for s in sols) if sols else r'\emptyset', 0))
    return out, sols


# ====================================================================== equações: raiz isolada e substituição u = f(x)
def _confere(expr, x, cand, out, nivel, motivo):
    bons = []
    for s in cand:
        try:
            v = sp.simplify(expr.subs(x, s))
            ok = v == 0 or (v.is_number and v.is_real is not False and abs(sp.N(v)) < 1e-9)
        except Exception:
            ok = True
        if ok:
            bons.append(s)
        else:
            out.append(P('verificação: %s = %s não satisfaz a equação original (%s)' % (M_(x), M_(s), motivo), '', nivel))
    return bons


def _equacao_radical(expr, x):
    """um radical quadrado isolado + resto: raiz = −resto → eleva ao quadrado → confere"""
    raizes = [p for p in expr.atoms(sp.Pow) if p.exp == sp.S.Half and p.has(x)]
    if len(raizes) != 1:
        return None
    r = raizes[0]
    resto = sp.expand(expr - r) if False else sp.simplify(expr - r)
    if resto.has(r) or not resto.is_polynomial(x):
        return None
    out = [P('equação', L(sp.Eq(expr, 0)), 0),
           P('isolando a raiz', L(r) + ' = ' + L(sp.expand(-resto)), 0)]
    quad = sp.expand((-resto) ** 2 - r ** 2)
    out.append(P('elevando os dois lados ao quadrado (pode criar solução estranha: conferir depois)', L(sp.expand(r ** 2)) + ' = ' + L(sp.expand(resto ** 2)), 0))
    out.append(P('passando tudo para um lado', L(sp.Eq(quad, 0)), 0))
    if not quad.is_polynomial(x) or sp.Poly(quad, x).degree() < 1:
        return None
    sub, cand = _passos_equacao_base(quad, x)
    for pp in sub[1:]:
        pp['nivel'] += 1
    out += sub[1:]
    bons = _confere(expr, x, cand, out, 1, 'solução estranha criada ao elevar ao quadrado')
    out.append(P('soluções que servem na equação original', L(x) + r' \in \{' + ', '.join(L(s) for s in bons) + r'\}' if bons else L(x) + r' \in \emptyset', 0))
    return out, bons


def _equacao_substituicao(expr, x):
    """polinômio em exp(x), sin(x) ou cos(x): u = f(x)"""
    cands = []
    for e in expr.atoms(sp.exp):
        cands.append(('exp', e.args[0]))
    for f in (sp.sin, sp.cos):
        for e in expr.atoms(f):
            cands.append((f.__name__, e.args[0]))
    vistos = set()
    for tipo, arg in cands:
        if (tipo, arg) in vistos:
            continue
        vistos.add((tipo, arg))
        u = sp.Symbol('u')
        base = {'exp': sp.exp, 'sin': sp.sin, 'cos': sp.cos}[tipo]
        a0 = arg
        try:
            if tipo == 'exp':
                nova = expr.replace(lambda e: isinstance(e, sp.exp), lambda e: u ** sp.simplify(e.args[0] / a0))
            else:
                nova = expr.subs(base(a0), u)
        except Exception:
            continue
        if nova.has(x) or not nova.is_polynomial(u):
            continue
        poly = sp.Poly(nova, u)
        if poly.degree() < 2:
            continue
        out = [P('equação', L(sp.Eq(expr, 0)), 0),
               P('substituição: u = %s' % M_(base(a0)), L(sp.Eq(sp.expand(nova), 0)), 0)]
        sub, us = _passos_equacao_base(sp.expand(nova), u)
        for pp in sub[1:]:
            pp['nivel'] += 1
        out += sub[1:]
        sols = []
        for uv in us:
            out.append(P('voltando: %s = %s' % (M_(base(a0)), M_(uv)), L(base(a0)) + ' = ' + L(uv), 0))
            alvo = sp.Eq(base(a0) - uv, 0)
            sub2 = []
            s2 = _camadas(base(a0), uv, x, sub2, 1) if tipo != 'exp' or True else None
            if s2 is None:
                continue
            for pp in sub2:
                pp['nivel'] += 0
            out += sub2
            sols += s2
        sols = list(dict.fromkeys(sp.simplify(s) for s in sols))
        out.append(P('solução', L(x) + r' \in \left\{' + ', '.join(L(s) for s in sols) + r'\right\}' if sols else L(x) + r' \in \emptyset', 0))
        return out, sols
    return None


_passos_equacao_v2 = passos_equacao


def passos_equacao(expr, x):
    try:
        eh_poli = expr.is_polynomial(x)
    except Exception:
        eh_poli = False
    if not eh_poli:
        for tentativa in (_equacao_radical, _equacao_substituicao):
            try:
                r = tentativa(expr, x)
            except Exception:
                r = None
            if r is not None:
                return r
    return _passos_equacao_v2(expr, x)


# ====================================================================== integrais impróprias
def _singular_em(expr, x, ponto, lado):
    try:
        v = sp.limit(expr, x, ponto, lado)
        return v in (sp.oo, -sp.oo, sp.zoo) or v.has(sp.oo, -sp.oo, sp.zoo)
    except Exception:
        return False


_passos_integral_definida_base = passos_integral_definida


def passos_integral_definida(expr, x, a, b):
    inf_a, inf_b = a in (sp.oo, -sp.oo), b in (sp.oo, -sp.oo)
    sing_a = not inf_a and _singular_em(expr, x, a, '+')
    sing_b = not inf_b and _singular_em(expr, x, b, '-')
    if not (inf_a or inf_b or sing_a or sing_b):
        return _passos_integral_definida_base(expr, x, a, b)
    t = sp.Symbol('t', real=True)
    out = [P('integral imprópria (limite infinito ou integrando que explode num extremo): substitui o extremo problemático por t e toma o limite', r'\int_{%s}^{%s} %s\,d%s' % (L(a), L(b), L(expr), L(x)), 0)]
    lo, hi = (t if (inf_a or sing_a) else a), (t if (inf_b or sing_b) else b)
    passos_int, F = passos_integral(expr, x, (lo, hi))
    out += passos_int
    out.append(P('primitiva encontrada', r'F(%s) = %s' % (L(x), L(F)), 0))
    alvo = a if (inf_a or sing_a) else b
    lado = '' if (inf_a or inf_b) else ('^+' if (sing_a) else '^-')
    out.append(P('integral de a até t, pelo teorema fundamental', r'\int_{%s}^{%s} %s\,d%s = F(%s) - F(%s)' % (L(lo), L(hi), L(expr), L(x), L(hi), L(lo)), 0))
    try:
        Ft = sp.simplify(F.subs(x, hi) - F.subs(x, lo))
        out.append(P('substituindo', r'F(%s) - F(%s) = ' % (L(hi), L(lo)) + L(Ft), 1))
        res = sp.limit(Ft, t, alvo, '+' if sing_a else ('-' if sing_b else '+'))
    except Exception:
        res = sp.integrate(expr, (x, a, b))
    conv = res.is_finite is True
    try:
        corpo = r'\left( %s \right)' % L(Ft)
    except NameError:
        corpo = r'\int_{%s}^{%s} %s\,d%s' % (L(lo), L(hi), L(expr), L(x))
    out.append(P('limite quando $t \\to %s%s$' % (L(alvo), lado), r'\lim_{t \to %s%s} %s = %s' % (L(alvo), lado, corpo, L(res)), 0))
    out.append(P('a integral CONVERGE' if conv else 'o limite é infinito ou não existe: a integral DIVERGE', r'\int_{%s}^{%s} %s\,d%s = %s' % (L(a), L(b), L(expr), L(x), L(res)), 0))
    return out, res


# ====================================================================== Laplace, Fourier e fatoração de inteiros
def passos_laplace(expr, t, s, inversa=False):
    out = [P('função' if not inversa else 'F(s)', L(expr), 0)]
    if not inversa:
        termos = sp.Add.make_args(sp.expand(expr))
        if len(termos) > 1:
            out.append(P('linearidade: a transformada da soma é a soma das transformadas', r'\mathcal{L}\{f\} = ' + ' + '.join(r'\mathcal{L}\{%s\}' % L(x) for x in termos), 0))
        partes = []
        for x in termos:
            F = sp.laplace_transform(x, t, s, noconds=True)
            partes.append(F)
            out.append(P(r'pela tabela / definição $\int_{0}^{\infty} e^{-st} f(t)\,dt$', r'\mathcal{L}\{%s\} = %s' % (L(x), L(sp.simplify(F))), 1 if len(termos) > 1 else 0))
        res = sp.simplify(sum(partes))
        out.append(P('resultado', r'\mathcal{L}\{%s\}(s) = %s' % (L(expr), L(res)), 0))
        return out, res
    ap = sp.apart(expr, s) if expr.is_rational_function(s) else expr
    if ap != expr:
        out.append(P('frações parciais para reconhecer a tabela', L(expr) + ' = ' + L(ap), 0))
    termos = sp.Add.make_args(ap)
    partes = []
    for x in termos:
        f = sp.inverse_laplace_transform(x, s, t)
        partes.append(f)
        out.append(P('pela tabela: ℒ⁻¹', r'\mathcal{L}^{-1}\{%s\} = %s' % (L(x), L(sp.simplify(f))), 1 if len(termos) > 1 else 0))
    res = sp.simplify(sum(partes))
    out.append(P('resultado (para t ≥ 0; Heaviside = 1)', r'f(t) = %s' % L(res.replace(sp.Heaviside, lambda *a: 1)), 0))
    return out, res.replace(sp.Heaviside, lambda *a: 1)


def passos_fourier(expr, x, Lm):
    """série de Fourier de f em (−L, L): a0, an, bn"""
    n = sp.Symbol('n', integer=True, positive=True)
    out = [P('função em (−L, L) com L = %s' % M_(Lm), L(expr), 0)]
    out.append(P('coeficientes de Fourier', r'a_n = \frac{1}{L}\int_{-L}^{L} f(x)\cos\frac{n\pi x}{L}\,dx,\quad b_n = \frac{1}{L}\int_{-L}^{L} f(x)\sin\frac{n\pi x}{L}\,dx', 0))
    a0 = sp.simplify(sp.integrate(expr, (x, -Lm, Lm)) / Lm)
    out.append(P('termo constante a₀', r'a_0 = \frac{1}{L}\int_{-L}^{L} f\,dx = %s' % L(a0), 0))
    an = sp.simplify(sp.integrate(expr * sp.cos(n * sp.pi * x / Lm), (x, -Lm, Lm)) / Lm)
    bn = sp.simplify(sp.integrate(expr * sp.sin(n * sp.pi * x / Lm), (x, -Lm, Lm)) / Lm)
    par = sp.simplify(expr.subs(x, -x) - expr) == 0
    impar = sp.simplify(expr.subs(x, -x) + expr) == 0
    if par:
        out.append(P('f é par: todos os bₙ são 0', '', 1))
    if impar:
        out.append(P('f é ímpar: a₀ e todos os aₙ são 0', '', 1))
    out.append(P('aₙ', r'a_n = %s' % L(an), 0))
    out.append(P('bₙ', r'b_n = %s' % L(bn), 0))
    arg = L(sp.pi * n * x / Lm)          # com L = π fica "n x"; com L = 1, "π n x"
    termos = [r'\left(%s\right)\%s\left(%s\right)' % (L(c), fn, arg) for c, fn in ((an, 'cos'), (bn, 'sin')) if c != 0]
    partes = []
    if a0 != 0:
        partes.append(L(sp.simplify(a0 / 2)))
    if termos:
        dentro = ' + '.join(termos)
        partes.append(r'\sum_{n=1}^{\infty}' + (r'\left[%s\right]' % dentro if len(termos) > 1 else dentro))
    serie = r'f(x) \sim ' + (' + '.join(partes) or '0')
    out.append(P('série de Fourier', serie, 0))
    return out, serie


def passos_fatorar_inteiro(N):
    out = [P('número', L(N), 0)]
    N = int(N)
    if N < 2:
        out.append(P('só números inteiros maiores que 1 têm fatoração em primos', '', 0))
        return out, N
    n, d, fatores = N, 2, []
    while d * d <= n and len(out) < LIMITE_PASSOS:
        if n % d == 0:
            k = 0
            while n % d == 0:
                n //= d
                k += 1
            fatores.append((d, k))
            out.append(P('divisível por %d (%d vez%s)' % (d, k, 'es' if k > 1 else ''), r'\text{sobra } %d' % n, 0))
        d += 1 if d == 2 else 2
    if n > 1:
        fatores.append((n, 1))
        out.append(P('o que sobra (%d) não tem divisor ≤ √ do que sobra: é primo' % n, '', 0))
    tex = r' \cdot '.join('%d^{%d}' % (p, k) if k > 1 else '%d' % p for p, k in fatores)
    out.append(P('resultado', '%d = %s' % (N, tex), 0))
    divs = sp.divisors(N)
    out.append(P('quantidade de divisores = Π(kᵢ + 1)', r'\tau(%d) = %d,\quad \sigma(%d) = %d,\quad \varphi(%d) = %d' % (N, len(divs), N, sum(divs), N, sp.totient(N)), 1))
    return out, fatores
