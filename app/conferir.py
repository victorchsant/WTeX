"""WTeX — "Conferir contas": confere passo a passo as cadeias de igualdades e desigualdades dos ambientes de equação (align, eqnarray, equation, gather…) com o SymPy.
Para cada passo (linha seguinte da cadeia) devolve: ok / erro / não consegui traduzir ("nao"), com a diferença simplificada, um contraexemplo numérico e, quando dá, a pista do tipo do erro
(sinal trocado, fator que falta). A prova é simbólica quando o SymPy fecha, senão numérica (amostras aleatórias que obedecem às hipóteses).
Hipóteses: por padrão toda variável é real positiva; um comentário  % conferir: t>0, 0<tau<t, x>=1  no texto troca isso (vale para o documento inteiro).
Limites assumidos: só álgebra/cálculo elementar (frações, potências, raízes, funções, somas finitas, integrais simples). Normas, sup, limites, funções abstratas indexadas → "nao"."""
import itertools
import math
import random
import re
import threading
import time

import sympy as sp
from sympy.core.function import AppliedUndef


class Nao(Exception):
    """trecho que não sei traduzir (vira '?' no resultado)"""


# ------------------------------------------------------------------ limpeza e divisão em linhas / relações
ENVS = ('equation', 'align', 'alignat', 'gather', 'eqnarray', 'flalign', 'multline')
RE_ENV = re.compile(r'(?<!\\)%[^\n]*|\\begin\{(' + '|'.join(ENVS) + r')(\*?)\}')
RELACOES = [(r'\leqslant', '<='), (r'\geqslant', '>='), (r'\leq', '<='), (r'\geq', '>='), (r'\le', '<='), (r'\ge', '>='), (r'\neq', '!='), (r'\ne', '!='),
            (r'\approx', '~'), (r'\equiv', '=='), ('<=', '<='), ('>=', '>='), ('=', '='), ('<', '<'), ('>', '>')]
RELACOES.sort(key=lambda x: -len(x[0]))
GREGAS = 'alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi rho varrho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Sigma Phi Psi Omega'.split()
FUNCOES = {'sin': sp.sin, 'cos': sp.cos, 'tan': sp.tan, 'cot': sp.cot, 'sec': sp.sec, 'csc': sp.csc, 'sinh': sp.sinh, 'cosh': sp.cosh, 'tanh': sp.tanh,
           'log': sp.log, 'ln': sp.log, 'exp': sp.exp, 'arcsin': sp.asin, 'arccos': sp.acos, 'arctan': sp.atan}
# nomes usados em português e em outros livros: \operatorname{sen}, \tg, \cotg, \arctg, \senh… (também com \mathrm{sen} e \text{sen})
FUNCOES.update({'sen': sp.sin, 'tg': sp.tan, 'tgh': sp.tanh, 'th': sp.tanh, 'sh': sp.sinh, 'ch': sp.cosh, 'senh': sp.sinh, 'cotg': sp.cot, 'cotan': sp.cot, 'cosec': sp.csc, 'cossec': sp.csc,
                'arcsen': sp.asin, 'arctg': sp.atan, 'arccotg': sp.acot, 'arccot': sp.acot, 'arcsec': sp.asec, 'arccsc': sp.acsc, 'arccosec': sp.acsc, 'coth': sp.coth, 'cth': sp.coth, 'cotgh': sp.coth,
                'sech': sp.sech, 'csch': sp.csch, 'arcsinh': sp.asinh, 'arsinh': sp.asinh, 'arcsenh': sp.asinh, 'arccosh': sp.acosh, 'arcosh': sp.acosh, 'arctanh': sp.atanh, 'artanh': sp.atanh, 'arctgh': sp.atanh,
                'sgn': sp.sign, 'sign': sp.sign, 'lg': lambda a: sp.log(a, 10), 'abs': sp.Abs})


def _fecha_chave(s, i):
    """índice depois do grupo {…} que abre em s[i]"""
    d = 0
    for j in range(i, len(s)):
        if s[j] == '\\':
            continue
        if s[j] == '{' and s[j - 1] != '\\':
            d += 1
        elif s[j] == '}' and s[j - 1] != '\\':
            d -= 1
            if d == 0:
                return j + 1
    return len(s)


def acha_fim_ambiente(t, ini, nome):
    """posição do \\end{nome} que fecha o ambiente (conta ambientes do mesmo nome aninhados)"""
    d = 1; pos = ini
    padrao = re.compile(r'\\(begin|end)\{' + re.escape(nome) + r'\}')
    while True:
        m = padrao.search(t, pos)
        if not m:
            return -1
        d += 1 if m.group(1) == 'begin' else -1
        if d == 0:
            return m.start()
        pos = m.end()


def divide_linhas(corpo):
    """[(inicio, texto)] separado por \\\\ e \\cr no nível de fora (fora de chaves e de \\begin…\\end aninhados)"""
    linhas = []; ini = 0; d = 0; ch = 0; k = 0; n = len(corpo)
    while k < n:
        c = corpo[k]
        if c == '%':
            while k < n and corpo[k] != '\n':
                k += 1
            continue
        if c == '{':
            ch += 1
        elif c == '}':
            ch = max(0, ch - 1)
        elif c == '\\':
            if corpo.startswith('\\\\', k) and d == 0 and ch == 0:
                linhas.append((ini, corpo[ini:k])); k += 2
                if k < n and corpo[k] == '*':
                    k += 1
                m = re.match(r'\s*\[[^\]]*\]', corpo[k:])          # \\[2mm]
                if m:
                    k += m.end()
                ini = k; continue
            if d == 0 and ch == 0 and corpo.startswith('\\cr', k) and not (k + 3 < n and corpo[k + 3].isalpha()):
                linhas.append((ini, corpo[ini:k])); k += 3; ini = k; continue
            if corpo.startswith('\\begin{', k):
                d += 1
            elif corpo.startswith('\\end{', k):
                d -= 1
            k += 2; continue
        k += 1
    linhas.append((ini, corpo[ini:]))
    return [(i, l) for i, l in linhas if l.strip()]


_MACROS = {}          # \newcommand / \def / \DeclareMathOperator do documento: nome -> (n_argumentos, corpo)
_DOM = {'reais': False}          # False: variáveis reais positivas (padrão); True: reais quaisquer
_INTEIROS = set()


def _assume():
    """suposições dos símbolos: reais positivos (padrão) ou reais quaisquer (sem declarar positive, que True/False restringiria o sinal)"""
    return {'real': True} if _DOM['reais'] else {'real': True, 'positive': True}
          # variáveis declaradas inteiras (n \in \mathbb{N}, "% conferir: n inteiro")


def le_macros(texto):
    r"""macros simples do documento, para expandir antes de traduzir: \newcommand{\abs}[1]{|#1|}, \def\half{\frac12}, \DeclareMathOperator{\Res}{Res}"""
    macros = {}
    t = re.sub(r'(?<!\\)%[^\n]*', '', texto)
    for m in re.finditer(r'\\(?:re)?newcommand\*?|\\providecommand\*?|\\DeclareRobustCommand\*?', t):
        i = m.end()
        while i < len(t) and t[i] in ' \t\n':
            i += 1
        if t[i:i + 1] == '{':
            f = _fecha_chave(t, i); nome = t[i + 1:f - 1].strip(); i = f
        else:
            mm = re.match(r'\\[A-Za-z@]+', t[i:])
            if not mm:
                continue
            nome = mm.group(0); i += mm.end()
        if not nome.startswith('\\'):
            continue
        n = 0
        mm = re.match(r'\s*\[(\d)\]', t[i:])
        if mm:
            n = int(mm.group(1)); i += mm.end()
        if re.match(r'\s*\[', t[i:]):
            continue          # argumento opcional: não expando
        while i < len(t) and t[i] in ' \t\n':
            i += 1
        if t[i:i + 1] != '{':
            continue
        f = _fecha_chave(t, i); macros[nome[1:]] = (n, t[i + 1:f - 1])
    for m in re.finditer(r'\\[gex]?def\s*\\([A-Za-z@]+)((?:#\d)*)\s*(?=\{)', t):
        n = len(re.findall(r'#\d', m.group(2))); i = m.end(); f = _fecha_chave(t, i)
        macros[m.group(1)] = (n, t[i + 1:f - 1])
    for m in re.finditer(r'\\DeclareMathOperator\*?\s*\{\\([A-Za-z]+)\}\s*\{([^}]*)\}', t):
        macros[m.group(1)] = (0, '\\operatorname{' + m.group(2) + '}')
    return macros


def expande(t):
    """troca as macros do documento pelo corpo delas (como o TeX: substituição de texto, com #1…#9)"""
    if not _MACROS or '\\' not in t:
        return t
    for _ in range(6):
        res = []; i = 0; n = len(t); mudou = False
        while i < n:
            if t[i] == '\\':
                m = re.match(r'\\([A-Za-z@]+)', t[i:])
                if m and m.group(1) in _MACROS:
                    k, corpo = _MACROS[m.group(1)]; j = i + m.end(); args = []; ok = True
                    for _q in range(k):
                        while j < n and t[j] in ' \t\n':
                            j += 1
                        if j < n and t[j] == '{':
                            f = _fecha_chave(t, j); args.append(t[j + 1:f - 1]); j = f
                        elif j < n:
                            mm = re.match(r'\\[A-Za-z]+|.', t[j:], re.S); args.append(mm.group(0)); j += mm.end()
                        else:
                            ok = False; break
                    if ok:
                        c2 = corpo
                        for q in range(k, 0, -1):
                            c2 = c2.replace('#%d' % q, args[q - 1])
                        res.append(' ' + c2 + ' '); i = j; mudou = True; continue
                if m:
                    res.append(m.group(0)); i += m.end(); continue
                res.append(t[i:i + 2]); i += 2; continue
            res.append(t[i]); i += 1
        t = ''.join(res)
        if not mudou:
            break
    return t


def limpa(t):
    """tira o que não é matemática da conta: rótulos, \\nonumber, espaçamentos, \\left/\\right, comentários, texto de condição depois de \\quad; expande as macros do documento"""
    t = re.sub(r'(?<!\\)%[^\n]*', '', t)
    t = expande(t)
    t = re.sub(r'\\(?:mathrm|operatorname|mathup)\{d\}', 'd', t)
    t = re.sub(r'\\mathrm\{e\}', 'e', t)
    t = re.sub(r'\\begin\{(cases|array|matrix|pmatrix|bmatrix|vmatrix|Vmatrix|smallmatrix|tabular)\*?\}.*?\\end\{\1\*?\}', lambda m: ' \\cases ', t, flags=re.S)
    t = re.sub(r'\\(begin|end)\{(aligned|split|gathered|alignedat)\}(\{[^}]*\})?', ' ', t)
    t = re.sub(r'^\s*(?:\\q?quad\s*)+', '', t)          # \quad no começo da coluna é só espaço
    corte = re.search(r'\\(quad|qquad|intertext)\b|\\(?:text|mbox|textrm)\b(?!\s*\{\s*(?:' + '|'.join(sorted(FUNCOES, key=len, reverse=True)) + r')\s*\})', t)          # "= … \quad \text{para } t>0": a condição não é parte da conta (\text{sen} é nome de função e fica)
    if corte:
        t = t[:corte.start()]
    t = re.sub(r'\\(label|tag\*?|nonumber|notag)(\{[^}]*\})?', '', t)
    t = re.sub(r'\\(left|right|bigl|bigr|Bigl|Bigr|biggl|biggr|big|Big|bigg|Bigg|displaystyle|textstyle|scriptstyle|limits|nolimits)\b', '', t)
    t = re.sub(r'\\[,;:! ]|\\hspace\*?\{[^}]*\}|\\vspace\*?\{[^}]*\}|~', ' ', t)
    t = t.replace('&', ' ').replace('\\dfrac', '\\frac').replace('\\tfrac', '\\frac').replace('\\cdot', '*').replace('\\times', '*')
    t = re.sub(r'[,.;]\s*$', '', t.strip())
    return t.strip()


def divide_relacoes(t):
    """[(texto, relacao_antes)]: separa nos sinais =, ≤, ≥, <, > do nível de fora (fora de chaves, que guardam índices como \sum_{k=1})"""
    partes = []; ini = 0; ch = 0; k = 0; rel = None; n = len(t)
    while k < n:
        c = t[k]
        if c == '{':
            ch += 1
        elif c == '}':
            ch = max(0, ch - 1)
        elif ch == 0:
            achou = None
            for tok, nome in RELACOES:
                if t.startswith(tok, k):
                    if tok.startswith('\\') and k + len(tok) < n and t[k + len(tok)].isalpha():
                        continue          # \le dentro de \left, \leftarrow…
                    achou = (tok, nome); break
            if achou:
                partes.append((t[ini:k], rel)); rel = achou[1]; k += len(achou[0]); ini = k; continue
        if c == '\\':          # pula o comando inteiro (um \alpha, um \,)
            k += 1
            if k < n and t[k].isalpha():
                while k < n and t[k].isalpha():
                    k += 1
            else:
                k += 1
            continue
        k += 1
    partes.append((t[ini:], rel))
    return partes


# ------------------------------------------------------------------ LaTeX -> SymPy (subconjunto)
TOK = re.compile(r'\s*(\\[A-Za-z]+|\\.|\d+(?:\.\d+)?|[A-Za-z]|[{}()\[\]^_+\-*/|,\'=<>!])')


def tokeniza(s):
    toks = []; pos = 0
    while pos < len(s):
        m = TOK.match(s, pos)
        if not m:
            if s[pos:].strip() == '':
                break
            raise Nao('símbolo ' + s[pos:pos + 6].strip())
        toks.append(m.group(1)); pos = m.end()
    return toks


class Tradutor:
    def __init__(self, toks, simbolos):
        self.t = toks; self.i = 0; self.sim = simbolos; self.ligados = []; self.parar_d = 0

    # utilidades
    def ver(self, k=0):
        return self.t[self.i + k] if self.i + k < len(self.t) else None

    def pega(self):
        x = self.ver(); self.i += 1; return x

    def espera(self, x):
        if self.ver() != x:
            raise Nao('esperava ' + x)
        self.i += 1

    def simbolo(self, nome):
        if nome not in self.sim:
            self.sim[nome] = sp.Symbol(nome, **_assume())
        return self.sim[nome]

    FECHA = ('right', 'rfloor', 'rceil', 'rangle', 'rbrace', '}', 'rVert')

    def comeca_fator(self, x):
        if x is None:
            return False
        if x in ('(', '[', '|', '{'):
            return True
        if x[0] == '\\':
            return x[1:] not in self.FECHA
        return x[0].isalnum()

    def sub_tokens(self):
        """tokens do índice/limite _{…} ou _x (sem as chaves)"""
        ini = self.i; self.indice(); return [x for x in self.t[ini:self.i] if x not in ('{', '}')]

    # gramática
    def expr(self):
        v = self.termo()
        while self.ver() in ('+', '-'):
            op = self.pega(); w = self.termo()
            v = v + w if op == '+' else v - w
        return v

    def termo(self):
        v = self.unario()
        while True:
            x = self.ver()
            if x in ('*', '/'):
                self.pega(); w = self.unario(); v = v * w if x == '*' else v / w
            elif self.comeca_fator(x) and x != '|' and not (self.parar_d and self.eh_diferencial()):
                v = v * self.unario()
            else:
                return v

    def eh_diferencial(self):
        return self.ver() == 'd' and self.ver(1) is not None and (self.ver(1)[0].isalpha() or self.ver(1)[:1] == '\\')

    def unario(self):
        if self.ver() == '-':
            self.pega(); return -self.unario()
        if self.ver() == '+':
            self.pega(); return self.unario()
        return self.potencia()

    def expoente(self):
        if self.ver() == '{':
            self.pega(); v = self.expr(); self.espera('}'); return v
        x = self.pega()
        if x is None:
            raise Nao('expoente vazio')
        if x == '-':
            return -self.expoente()
        if x[0].isdigit():
            return sp.Rational(x) if '.' not in x else sp.Float(x)
        if x[0] == '\\':
            self.i -= 1; return self.atomo()
        return self.simbolo(x)

    def potencia(self):
        base = self.atomo()
        while self.ver() == '!':
            self.pega(); base = sp.factorial(base)
        if self.ver() == '^':
            self.pega(); e = self.expoente(); return base ** e
        return base

    def indice(self):
        """texto do índice _{…} ou _x"""
        if self.ver() == '{':
            ini = self.i; self.pega(); d = 1
            while d and self.ver() is not None:
                x = self.pega(); d += (x == '{') - (x == '}')
            return ''.join(self.t[ini + 1:self.i - 1])
        return self.pega() or ''

    def atomo(self):
        x = self.pega()
        if x is None:
            raise Nao('expressão incompleta')
        if x[0].isdigit():
            return sp.Rational(x) if '.' not in x else sp.Float(x)
        if x == '(':
            v = self.expr(); self.espera(')'); return v
        if x == '[':
            v = self.expr(); self.espera(']'); return v
        if x == '{':
            v = self.expr(); self.espera('}'); return v
        if x == '|':
            v = self.expr(); self.espera('|'); return sp.Abs(v)
        if x[0].isalpha() and len(x) == 1:
            return self.variavel(x)
        if x[0] == '\\':
            return self.comando(x[1:])
        raise Nao('símbolo ' + x)

    def variavel(self, nome):
        if nome == 'e' and (self.ver() == '^' or self.sim.get('__euler__')):
            return sp.E
        if nome in 'fgh' and self.ver() == '(':
            self.pega(); args = [self.expr()]
            while self.ver() == ',':
                self.pega(); args.append(self.expr())
            self.espera(')')
            return sp.Function(nome)(*args)
        if self.ver() == '_':
            self.pega(); nome = nome + '_' + self.indice()
        while self.ver() == "'":
            self.pega(); nome += "'"
        return self.simbolo(nome)

    def argumento(self):
        """argumento de função/raiz: {…}, (…) ou o próximo fator"""
        if self.ver() == '{':
            self.pega(); v = self.expr(); self.espera('}'); return v
        return self.potencia()

    def grupo_tokens(self, i):
        """(tokens dentro do {…} que abre em t[i], índice depois dele) ou (None, i)"""
        t = self.t
        if i >= len(t) or t[i] != '{':
            return None, i
        d = 0
        for j in range(i, len(t)):
            if t[j] == '{':
                d += 1
            elif t[j] == '}':
                d -= 1
                if d == 0:
                    return t[i + 1:j], j + 1
        return None, i

    def tenta_derivada(self):
        r"""\frac{d}{dx} f, \frac{d^2}{dx^2} f, \frac{\partial}{\partial x} f: operador de derivada. Devolve (ordem, variável), 'abstrata' ou None (e não consome nada)"""
        num, i1 = self.grupo_tokens(self.i)
        if num is None:
            return None
        num = [x for x in num if x not in ('{', '}')]
        den, i2 = self.grupo_tokens(i1)
        if den is None:
            return None
        den = [x for x in den if x not in ('{', '}')]
        if not num or num[0] not in ('d', '\\partial') or len(den) < 2 or den[0] != num[0]:
            return None
        if not (den[1].isalpha() or den[1][:1] == '\\'):
            return None
        ordem = 1; resto = num[1:]
        if resto[:1] == ['^']:
            if len(resto) < 2 or not resto[1].isdigit():
                return None
            ordem = int(resto[1]); resto = resto[2:]
        if resto:
            self.i = i2
            return 'abstrata'          # \frac{d f}{dx}: derivada de função
        self.i = i2
        return (ordem, den[1][1:] if den[1][0] == '\\' else den[1])

    def comando(self, nome):
        if nome == 'frac':
            x = self.ver()
            if x is not None and x.isdigit() and len(x) > 1:          # \frac32 do TeX: um dígito para cada argumento
                self.t[self.i:self.i + 1] = list(x)
            r = self.tenta_derivada()
            if r == 'abstrata':
                raise Nao('derivada de função abstrata')
            if r is not None:
                ordem, nv = r
                v = self.simbolo(nv); op = self.unario()
                res = sp.diff(op, v, ordem)
                if res.has(sp.Derivative):
                    raise Nao('derivada de função abstrata')
                return res
            a = self.argumento(); b = self.argumento(); return a / b
        if nome in ('binom', 'dbinom', 'tbinom'):
            a = self.argumento(); b = self.argumento(); return sp.binomial(a, b)
        if nome == 'sqrt':
            n = 2
            if self.ver() == '[':
                self.pega(); n = self.expr(); self.espera(']')
            return self.argumento() ** (sp.Integer(1) / n)
        if nome == 'operatorname':
            if self.ver() != '{':
                raise Nao('operador sem nome')
            nm = ''.join(x for x in self.sub_tokens() if x not in ('{', '}'))
            if nm in FUNCOES:
                nome = nm
            elif nm in ('Re', 'Im', 're', 'im'):
                if self.ver() == '(':
                    self.pega(); a = self.expr(); self.espera(')')
                else:
                    a = self.potencia()
                return sp.re(a) if nm.lower() == 're' else sp.im(a)
            elif nm in ('mdc', 'mmc', 'mcd', 'gcd', 'lcm'):
                self.espera('('); a = self.expr(); self.espera(','); b = self.expr(); self.espera(')')
                return sp.gcd(a, b) if nm in ('mdc', 'mcd', 'gcd') else sp.lcm(a, b)
            else:
                raise Nao('operador \\operatorname{' + nm + '} não conhecido (aceito: sen, cos, tg, cotg, sec, cosec, senh, arcsen, arctg, ln, log, exp, sgn, mdc, mmc, Re, Im…)')
        if nome in FUNCOES:
            base = None
            if nome == 'log' and self.ver() == '_':
                self.pega(); base = Tradutor(self.sub_tokens(), self.sim).expr()
            exp = None
            if self.ver() == '^':
                self.pega(); exp = self.expoente()
            if self.ver() == '(':
                self.pega(); a = self.expr(); self.espera(')')
            else:
                primeiro = self.ver()
                a = self.potencia()
                if primeiro is not None and primeiro[0].isdigit():          # \sin 2x = sin(2x)
                    while self.ver() is not None and not (self.parar_d and self.eh_diferencial()) and ((len(self.ver()) == 1 and self.ver().isalpha()) or (self.ver()[:1] == '\\' and self.ver()[1:] in GREGAS)):
                        a = a * self.potencia()
            r = FUNCOES[nome](a) if base is None else sp.log(a, base)
            return r ** exp if exp is not None else r
        if nome in GREGAS:
            if self.ver() == '_':
                self.pega(); return self.simbolo(nome + '_' + self.indice())
            return self.simbolo(nome)
        if nome == 'pi':
            return sp.pi
        if nome == 'infty':
            return sp.oo
        if nome in ('matv', 'matm'):
            idx = int(''.join(x for x in self.sub_tokens() if x not in ('{', '}')))
            if nome == 'matm':
                raise Nao('matriz sozinha não é um número (só confiro igualdades entre matrizes)')
            return _MATS[idx]
        if nome in ('sum', 'prod'):
            return self.somatorio(nome)
        if nome == 'int':
            return self.integral()
        if nome == 'lim':
            return self.limite()
        if nome in ('max', 'min'):
            abre = self.pega()
            if abre not in ('\\{', '('):
                raise Nao('\\' + nome + ' sem chaves')
            fecha = '\\}' if abre == '\\{' else ')'
            args = [self.expr()]
            while self.ver() == ',':
                self.pega(); args.append(self.expr())
            self.espera(fecha)
            return (sp.Max if nome == 'max' else sp.Min)(*args)
        if nome == 'lfloor':
            v = self.expr(); self.espera('\\rfloor'); return sp.floor(v)
        if nome == 'lceil':
            v = self.expr(); self.espera('\\rceil'); return sp.ceiling(v)
        if nome in ('mathrm', 'mathbf', 'boldsymbol', 'mathit', 'text', 'textrm', 'mathop', 'textnormal'):
            if self.ver() == '{':
                if nome in ('mathrm', 'text', 'textrm', 'mathop', 'textnormal'):          # \mathrm{sen} x, \text{sen}(x): nome de função, não letras multiplicadas
                    i0 = self.i
                    nm = ''.join(x for x in self.sub_tokens() if x not in ('{', '}'))
                    if nm in FUNCOES:
                        return self.comando(nm)
                    self.i = i0
                self.pega(); v = self.expr(); self.espera('}'); return v
        raise Nao('comando \\' + nome + ' não suportado')

    def limite(self):
        if self.ver() != '_':
            raise Nao('limite sem variável')
        self.pega(); sub = self.sub_tokens()
        seta = next((k for k, x in enumerate(sub) if x in ('\\to', '\\rightarrow')), None)
        if seta is None:
            raise Nao('limite sem seta')
        var = ''.join(sub[:seta]); alvo_t = sub[seta + 1:]; direcao = '+-'
        if len(alvo_t) >= 2 and alvo_t[-2] == '^' and alvo_t[-1] in ('+', '-'):
            direcao = alvo_t[-1]; alvo_t = alvo_t[:-2]
        alvo = Tradutor(alvo_t, self.sim).expr()
        v = self.simbolo(var); corpo = self.termo()
        r = com_tempo(lambda: sp.limit(corpo, v, alvo, direcao), 6, None)
        if r is None or r.has(sp.Limit) or r.has(sp.AccumBounds) or r is sp.nan:
            raise Nao('limite que o SymPy não conseguiu calcular')
        return r

    def somatorio(self, nome):
        if self.ver() != '_':
            raise Nao('somatório sem limites')
        self.pega(); sub = self.sub_tokens()
        if '=' not in sub:
            raise Nao('limites do somatório')
        k = sub.index('=')
        var = ''.join(sub[:k]); de = Tradutor(sub[k + 1:], self.sim).expr()
        if self.ver() != '^':
            raise Nao('somatório sem limite superior')
        self.pega()
        if self.ver() == '{':
            ini2 = self.i; self.indice(); ate_t = [x for x in self.t[ini2:self.i] if x not in ('{', '}')]
        else:
            ate_t = [self.pega()]
        ate = sp.oo if ate_t == ['\\infty'] else Tradutor(ate_t, self.sim).expr()
        v = self.simbolo(var)
        corpo = self.termo()
        return (sp.Sum if nome == 'sum' else sp.Product)(corpo, (v, de, ate))

    def integral(self):
        a = b = None
        if self.ver() == '_':
            self.pega(); a = Tradutor(self.sub_tokens(), self.sim).expr()
            if self.ver() == '^':
                self.pega()
                if self.ver() == '{':
                    ini2 = self.i; self.indice(); tt = [x for x in self.t[ini2:self.i] if x not in ('{', '}')]
                else:
                    tt = [self.pega()]
                b = sp.oo if tt == ['\\infty'] else Tradutor(tt, self.sim).expr()
        self.parar_d += 1
        corpo = self.expr()
        self.parar_d -= 1
        if self.ver() == 'd':
            self.pega()
        else:
            raise Nao('integral sem d…')
        v = self.pega()
        nomev = v[1:] if v and v[0] == '\\' else v
        var = self.simbolo(nomev)
        if a is None or b is None:
            raise Nao('integral indefinida')
        return sp.Integral(corpo, (var, a, b))


def traduz(texto, simbolos):
    t = limpa(texto)
    if not t:
        raise Nao('vazio')
    proibido = re.search(r'\\\||\\Vert|\\lVert|\\sup|\\inf(?![A-Za-z])|\\nabla|\\partial|\\cases|\\mathbb|\\mathcal|\\overrightarrow|\\overline|\\hat|\\bar|\\vec|\\langle|\\cdots|\\ldots|\\dots', t)
    if proibido:
        m = proibido
        if m.group(0) == '\\cases':
            raise Nao('casos, matrizes e tabelas não são conferidos')
        raise Nao('contém ' + m.group(0) + ' (norma, ínfimo/supremo ou objeto abstrato): fora do que sei conferir')
    toks = tokeniza(t)
    tr = Tradutor(toks, simbolos)
    v = tr.expr()
    if tr.i < len(toks):
        raise Nao('sobrou ' + ''.join(toks[tr.i:tr.i + 4]))
    return v


# ------------------------------------------------------------------ hipóteses e amostragem
def le_hipoteses(texto):
    """% conferir: t>0, 0<tau<t, n inteiro, reais  ->  (lista de condições, domínio 'reais'|'positivo'|None)"""
    hs = []; dominio = None
    for m in re.finditer(r'(?m)^[ \t]*%\s*conferir\s*:\s*(.+)$', texto):
        for h in [x.strip() for x in m.group(1).split(',') if x.strip()]:
            if h.lower() in ('reais', 'real'):
                dominio = 'reais'
            elif h.lower() in ('positivas', 'positivo', 'positivos'):
                dominio = 'positivo'
            elif re.fullmatch(r'\\?[A-Za-z]+(?:_\{?\w+\}?)?\s+inteiros?', h):
                hs.append('inteiro ' + h.split()[0])
            else:
                hs.append(h)
    return hs, dominio


def atualiza_inteiros(hs):
    _INTEIROS.clear()
    for h in hs:
        if h.startswith('inteiro '):
            _INTEIROS.add(h.split(None, 1)[1].lstrip('\\'))


def converte_cond(h, simbolos):
    """'0<tau<t' -> função (valores dict) -> bool"""
    h = re.sub(r'\b(' + '|'.join(GREGAS) + r')\b', lambda m: chr(92) + m.group(1), h)          # tau -> \tau (nome do símbolo grego)
    h = h.replace('≤', '<=').replace('≥', '>=').replace('\\leq', '<=').replace('\\geq', '>=').replace('\\le', '<=').replace('\\ge', '>=')
    partes = re.split(r'(<=|>=|<|>)', h)
    if len(partes) < 3:
        raise Nao('hipótese ' + h)
    exprs = [Tradutor(tokeniza(p.strip().replace('\\', '\\')), simbolos).expr() for p in partes[0::2]]
    ops = partes[1::2]
    return exprs, ops


def compila_hipoteses(hipoteses, simbolos):
    """cada hipótese ('0<tau<t') vira (simbolos_que_usa, [funções dos valores], [operadores])"""
    conds = []
    for h in hipoteses:
        if h.startswith('inteiro '):
            continue
        try:
            exprs, ops = converte_cond(h, simbolos)
        except Exception:
            continue
        sy = sorted(set().union(*[e.free_symbols for e in exprs]), key=lambda s: s.name)
        try:
            fs = [sp.lambdify(sy, e, 'math') for e in exprs]
        except Exception:
            continue
        conds.append((sy, fs, ops))
    return conds


def amostra(livres, conds, n, aleatorio):
    """n pontos {símbolo: valor} que obedecem às hipóteses que só falam de símbolos desta conta (amostragem por rejeição, em floats: rápida)"""
    nomes = {s for s in livres}
    uteis = [(sy, fs, ops) for sy, fs, ops in conds if set(sy) <= nomes and sy]
    pontos = []; tentativas = 0
    while len(pontos) < n and tentativas < 20000:
        tentativas += 1
        val = {s: (aleatorio.randint(1, 6) if s.name in _INTEIROS else aleatorio.uniform(0.15, 4.0)) * ((aleatorio.choice((-1, 1)) if _DOM['reais'] else 1)) for s in livres}
        ok = True
        for sy, fs, ops in uteis:
            try:
                vs = [f(*[val[s] for s in sy]) for f in fs]
            except Exception:
                ok = False; break
            for k, op in enumerate(ops):
                a, b = vs[k], vs[k + 1]
                if not ((op == '<' and a < b) or (op == '<=' and a <= b) or (op == '>' and a > b) or (op == '>=' and a >= b)):
                    ok = False; break
            if not ok:
                break
        if ok:
            pontos.append(val)
    return pontos


def com_tempo(f, segundos, padrao=None):
    """roda f() numa thread e desiste depois de `segundos` (o SymPy às vezes não termina)"""
    res = [padrao]
    def alvo():
        try:
            res[0] = f()
        except Exception:
            res[0] = padrao
    th = threading.Thread(target=alvo, daemon=True); th.start(); th.join(segundos)
    return res[0]


# ------------------------------------------------------------------ matrizes e determinantes
_MATS_TEX = []      # texto original de cada item de _MATS (para mostrar na tela)
_MATS = []          # valores calculados: \matv{i} = determinante (número/expressão), \matm{i} = matriz
_RE_DETM = re.compile(r'\\det\s*\\begin\{(pmatrix|bmatrix|matrix|Bmatrix)\}(.*?)\\end\{\1\}', re.S)
_RE_VMAT = re.compile(r'\\begin\{vmatrix\}(.*?)\\end\{vmatrix\}', re.S)
_RE_MATM = re.compile(r'\\begin\{(pmatrix|bmatrix|matrix|Bmatrix)\}(.*?)\\end\{\1\}', re.S)


def _le_celulas(corpo, simbolos):
    linhas = [l for l in re.split(r'\\\\', corpo) if l.strip()]
    cel = [[traduz(c, simbolos) for c in l.split('&')] for l in linhas]
    if not cel or len({len(r) for r in cel}) != 1:
        raise Nao('linhas da matriz com tamanhos diferentes')
    return sp.Matrix(cel)


def tokens_matrizes(texto, simbolos, mesmo_tamanho=False):
    """\\det\\begin{pmatrix}…, \\begin{vmatrix}… e \\begin{pmatrix}… viram \\matv{i} / \\matm{i}; com mesmo_tamanho=True o texto mantém o comprimento e as quebras de linha"""
    def sub(regex, tipo):
        nonlocal texto
        def f(m):
            try:
                M = _le_celulas(m.group(m.lastindex), simbolos)
                if tipo == 'det':
                    if M.rows != M.cols:
                        raise Nao('determinante de matriz não quadrada')
                    _MATS.append(M.det()); _MATS_TEX.append(m.group(0)); tok = '\\matv{%d}' % (len(_MATS) - 1)
                else:
                    _MATS.append(M); _MATS_TEX.append(m.group(0)); tok = '\\matm{%d}' % (len(_MATS) - 1)
            except Exception:
                return m.group(0)
            if mesmo_tamanho:
                return tok + re.sub(r'[^\n]', ' ', m.group(0)[len(tok):])
            return tok
        texto = regex.sub(f, texto)
    sub(_RE_DETM, 'det'); sub(_RE_VMAT, 'det'); sub(_RE_MATM, 'mat')
    return texto


def destokeniza(t):
    return re.sub(r'\\mat[vm]\{(\d+)\}', lambda m: _MATS_TEX[int(m.group(1))] if int(m.group(1)) < len(_MATS_TEX) else m.group(0), t)


def avalia_matricial(txt):
    """soma, produto, potência, transposta e inversa de matrizes (\\matm{i}) e escalares simples; devolve sp.Matrix ou expressão"""
    t = limpa(txt)
    t = re.sub(r'\\frac\{\s*(-?\d+)\s*\}\{\s*(\d+)\s*\}', r'Rational(\1,\2)', t)
    t = re.sub(r'\\matm\{(\d+)\}', r'M\1', t)
    t = re.sub(r'\^\{?\s*(?:T|\\top|\\mathsf\{T\}|\\intercal)\s*\}?', '.T', t)
    t = re.sub(r'\^\{\s*-1\s*\}', '**(-1)', t)
    t = re.sub(r'\^\{?\s*(\d+)\s*\}?', r'**\1', t)
    t = re.sub(r'(M\d+(?:\.T)?|\))\s*(?=M\d|\()', r'\1*', t)
    t = t.replace('{', '(').replace('}', ')')
    resto = re.sub(r'M\d+|Rational|\.T', '', t)
    if not re.fullmatch(r'[\d\s\+\-\*\(\)/,\.]*', resto):
        raise Nao('conta com matrizes que não sei interpretar')
    loc = {'M%d' % i: v for i, v in enumerate(_MATS) if isinstance(v, sp.MatrixBase)}
    loc['Rational'] = sp.Rational
    try:
        r = sp.sympify(t, locals=loc)
    except Exception:
        raise Nao('conta com matrizes que não consegui calcular')
    if isinstance(r, sp.MatrixBase) or hasattr(r, 'as_explicit'):
        r = sp.Matrix(r.as_explicit() if hasattr(r, 'as_explicit') else r)
        r = r.applyfunc(sp.simplify)
    return r


def confere_matrizes(Me, rel, Md, conds, simbolos, aleatorio):
    if rel != '=':
        raise Nao('só confiro igualdades entre matrizes')
    if not isinstance(Me, sp.MatrixBase) or not isinstance(Md, sp.MatrixBase):
        raise Nao('igualdade entre matriz e número: não conferida')
    if Me.shape != Md.shape:
        return {'estado': 'erro', 'msg': 'tamanhos diferentes: %d×%d e %d×%d' % (Me.rows, Me.cols, Md.rows, Md.cols), 'correto_tex': latex_curto(Me)}
    erros, nao = [], 0
    for i in range(Me.rows):
        for j in range(Me.cols):
            r = confere_passo(Me[i, j], '=', Md[i, j], conds, simbolos, aleatorio)
            if r['estado'] == 'erro':
                erros.append((i + 1, j + 1, r))
            elif r['estado'] == 'nao':
                nao += 1
    if erros:
        i, j, r = erros[0]
        out = {'estado': 'erro', 'msg': 'entrada (%d,%d) difere (%d de %d entradas erradas): %s' % (i, j, len(erros), Me.rows * Me.cols, r.get('msg', '')), 'correto_tex': latex_curto(Me)}
        if r.get('dif_tex'):
            out['dif_tex'] = r['dif_tex']
        return out
    if nao:
        return {'estado': 'nao', 'msg': 'não consegui conferir %d entrada(s) da matriz' % nao}
    return {'estado': 'ok', 'prova': 'simbólica', 'msg': 'ok (matriz %d×%d, entrada por entrada)' % (Me.rows, Me.cols)}


def prepara(e):
    """funções desconhecidas f(x) viram símbolos independentes; somas/integrais tentam virar fórmula fechada"""
    if e.has(sp.Sum) or e.has(sp.Product):
        r = com_tempo(lambda: e.doit(), 4, None)
        if r is None or r.has(sp.Sum) or r.has(sp.Product):
            raise Nao('somatório sem forma fechada que eu consiga calcular')
        e = r
    if e.has(sp.Integral):
        r = com_tempo(lambda: e.doit(), 4, None)
        if r is not None and not r.has(sp.Integral):
            e = r
    for integral in e.atoms(sp.Integral):          # g(x) dentro de \int ... dx depende da variável: tratá-lo como constante daria resultados falsos
        vs = {lim[0] for lim in integral.limits}
        if any(isinstance(f, AppliedUndef) and (f.free_symbols & vs) for f in integral.atoms(AppliedUndef)):
            raise Nao('integral de função abstrata (g(x)): fora do que sei conferir')
    e = e.replace(lambda x: isinstance(x, AppliedUndef), lambda x: sp.Symbol(str(x), **_assume()))
    return e


def latex_curto(e, limite=400):
    try:
        s = sp.latex(e)
    except Exception:
        s = str(e)
    return s if len(s) <= limite else s[:limite] + ' …'


def num(x):
    try:
        return '%.6g' % complex(x).real
    except Exception:
        return str(x)


def confere_passo(esq, rel, dir_, conds, simbolos, aleatorio):
    """devolve dict com estado/msg/dif_tex/contra/sugestao/prova"""
    import mpmath
    mpmath.mp.dps = 30
    E = prepara(esq); D = prepara(dir_)
    livres = sorted((E.free_symbols | D.free_symbols), key=lambda s: s.name)
    tem_int = E.has(sp.Integral) or D.has(sp.Integral)
    pontos = amostra(livres, conds, 6 if tem_int else 40, aleatorio) if livres else [{}]
    if livres and not pontos:
        pontos = [{s: 1.0 + 0.37 * k for k, s in enumerate(livres)}]
    try:
        fE = sp.lambdify(livres, E, 'mpmath'); fD = sp.lambdify(livres, D, 'mpmath')
    except Exception:
        return {'estado': 'nao', 'msg': 'não consegui calcular numericamente'}
    pares = []
    for val in pontos:
        args = [mpmath.mpf(val[s]) for s in livres]
        try:
            a = complex(fE(*args)); b = complex(fD(*args))
        except Exception:
            continue
        if any(x != x or abs(x) == float('inf') for x in (a, b)):
            continue
        pares.append((val, a, b))
    if not pares:
        return {'estado': 'nao', 'msg': 'não consegui calcular numericamente (fora do domínio das hipóteses?)'}

    def viola(a, b):
        d = a - b; escala = 1 + abs(a) + abs(b)
        if rel == '=':
            return abs(d) > 1e-9 * escala
        if rel in ('<=', '<'):
            return d.real > 1e-9 * escala or abs(d.imag) > 1e-7 * escala
        return d.real < -1e-9 * escala or abs(d.imag) > 1e-7 * escala
    falhas = [(v, a, b) for v, a, b in pares if viola(a, b)]
    if not falhas:
        prova = 'numérica'
        if rel == '=' and not tem_int:
            z = sp.expand(E - D)
            if z == 0:
                prova = 'simbólica'
            elif sp.count_ops(E - D) < 60:
                z = com_tempo(lambda: sp.simplify(E - D), 2, None)
                if z is not None and z == 0:
                    prova = 'simbólica'
        return {'estado': 'ok', 'prova': prova, 'msg': 'ok' if prova == 'simbólica' else 'ok (numérico, %d pontos)' % len(pares)}
    val, a, b = falhas[0]
    contra = ', '.join('%s=%.4g' % (s.name, v) for s, v in val.items())
    out = {'estado': 'erro'}
    if contra:
        out['contra'] = contra; out['msg'] = 'falha em ' + contra
    else:
        out['msg'] = 'os lados valem %s e %s' % (num(a), num(b))
    if rel == '=':
        dif = com_tempo(lambda: sp.simplify(E - D), 4, None) if sp.count_ops(E - D) < 120 else None
        if dif is not None:
            out['dif_tex'] = latex_curto(dif)
        if sp.count_ops(E) < 120:          # o que o lado esquerdo realmente vale (a forma mais curta que difere do que está escrito)
            cands = [c for c in (com_tempo(lambda: sp.simplify(E), 3, None), com_tempo(lambda: sp.expand(E), 2, None)) if c is not None and c != E and sp.count_ops(c) < 80]
            if cands:
                out['correto_tex'] = latex_curto(min(cands, key=sp.count_ops))
        soma = com_tempo(lambda: sp.simplify(E + D), 3, None) if livres else None
        if soma is not None and soma == 0:
            out['sugestao'] = 'os dois lados diferem só no sinal (um é o oposto do outro)'
        else:
            razoes = [aa / bb for v, aa, bb in pares if abs(bb) > 1e-12]
            dd = [aa - bb for v, aa, bb in pares]
            if len(razoes) >= 3 and all(abs(r - razoes[0]) < 1e-7 * (1 + abs(razoes[0])) for r in razoes):
                fr = sp.nsimplify(razoes[0].real, rational=True, tolerance=1e-7)
                out['sugestao'] = 'o lado esquerdo é %s vezes o direito (provável fator que falta ou sobra)' % str(fr)
            elif len(dd) >= 3 and all(abs(x - dd[0]) < 1e-7 * (1 + abs(dd[0])) for x in dd) and abs(dd[0]) > 1e-9:
                out['sugestao'] = 'a diferença é constante (%s): sobra ou falta uma parcela constante' % num(dd[0])
            elif dif is not None and sp.count_ops(dif) <= 8:
                out['sugestao'] = 'esquerdo − direito = %s: falta ou sobra essa parcela no lado direito' % sp.sstr(dif)
    else:
        out['msg'] = 'a desigualdade não vale' + (' em ' + contra if contra else ' (lados: %s e %s)' % (num(a), num(b)))
    return out


# ------------------------------------------------------------------ cadeias


def linha_de(texto, pos):
    return texto.count('\n', 0, pos) + 1


def acha_cadeias(texto, de=None, ate=None, inline=False):
    """[(linha_inicial, nome, corpo, offset_do_corpo)] das equações que tocam o intervalo de linhas [de, ate]: ambientes (equation, align…), \[ \] e $$ $$;
    com inline=True também as fórmulas no meio do texto ($…$ e \(…\)) de um parágrafo explicativo"""
    res = []; pos = 0; ocupados = []
    for m in RE_ENV.finditer(texto):
        if m.group(1) is None or m.start() < pos:
            continue
        nome = m.group(1); est = m.group(2)
        d = 1; p2 = m.end(); fim = -1; fim_tag = -1
        rx = re.compile(r'\\(begin|end)\{' + re.escape(nome + (r'*' if est else '')) + r'\}')
        while True:
            mm = rx.search(texto, p2)
            if not mm:
                break
            d += 1 if mm.group(1) == 'begin' else -1
            if d == 0:
                fim = mm.start(); fim_tag = mm.end(); break
            p2 = mm.end()
        if fim < 0:
            continue
        pos = fim
        res.append((linha_de(texto, m.start()), nome + est, texto[m.end():fim], m.end()))
        ocupados.append((m.start(), fim_tag))
    for rx, nome in ((re.compile(r'(?<!\\)\$\$(.+?)(?<!\\)\$\$', re.S), '$$'), (re.compile(r'(?<!\\)\\\[(.+?)(?<!\\)\\\]', re.S), '\\['), ):
        for m in rx.finditer(texto):
            if any(a <= m.start() < b for a, b in ocupados):
                continue
            res.append((linha_de(texto, m.start()), nome, m.group(1), m.start(1)))
            ocupados.append((m.start(), m.end()))
    if inline:
        mascara = list(texto)
        for a, b in ocupados:
            for k in range(a, b):
                if mascara[k] != '\n':
                    mascara[k] = ' '
        for m in re.finditer(r'(?<!\\)%[^\n]*', texto):          # comentários não valem
            for k in range(m.start(), m.end()):
                mascara[k] = ' '
        mt = ''.join(mascara)
        for rx in (re.compile(r'\\\((.+?)\\\)', re.S), re.compile(r'(?<!\\)\$(?!\$)(.+?)(?<![\\$])\$', re.S)):
            for m in rx.finditer(mt):
                if len(m.group(1)) > 600:
                    continue
                res.append((linha_de(texto, m.start()), 'texto', texto[m.start(1):m.end(1)], m.start(1)))
                for k in range(m.start(), m.end()):
                    mascara[k] = ' '
            mt = ''.join(mascara)
    res.sort(key=lambda x: x[3])
    if de is not None:
        saida = []
        for l0, nome, corpo, off in res:
            l1 = l0 + corpo.count('\n')
            if l1 >= de and l0 <= (ate if ate is not None else de):
                saida.append((l0, nome, corpo, off))
        res = saida
    return res


ATOMO = re.compile(r"^-?\s*(?:[A-Za-z]|\\(?:" + '|'.join(GREGAS) + r"))(?:_\{?[A-Za-z0-9]+\}?)?'*(?:\([^()]*\))?$")
NUMERO = re.compile(r'^-?\s*\d+(?:\.\d+)?$')


def eh_atomo(tex):
    """um símbolo só (x, tau, x_1, f(x)): do lado esquerdo de '=' costuma ser definição ou hipótese, não conta a conferir"""
    return bool(ATOMO.match(tex.strip()))


def _condicao_simples(txt):
    partes = divide_relacoes(txt)
    if len(partes) < 2 or any(rel not in (None, '<', '<=', '>', '>=') for _, rel in partes):
        return None
    if not all(eh_atomo(p.strip()) or NUMERO.match(p.strip()) or p.strip() in (r'\infty',) for p, _ in partes):
        return None
    return partes


def _virgulas(txt):
    """divide em vírgulas de fora de chaves e parênteses"""
    out = []; ini = 0; d = 0
    for k, c in enumerate(txt):
        if c in '{([':
            d += 1
        elif c in '})]':
            d -= 1
        elif c == ',' and d == 0:
            out.append(txt[ini:k]); ini = k + 1
    out.append(txt[ini:])
    return [x.strip() for x in out if x.strip()]


RE_IN = re.compile(r'^\s*(.+?)\s*\\in\s*([\(\[])\s*(.+?)\s*,\s*(.+?)\s*([\)\]])\s*$')
RE_INT = re.compile(r'^\s*(.+?)\s*\\in\s*\\mathbb\{[NZ]\}\^?\{?\*?\}?\s*$')


def _in_cond(pc):
    m = RE_IN.match(pc)
    if m:
        v, a1, lo, hi, a2 = m.groups()
        if eh_atomo(v):
            return '%s %s %s %s %s' % (lo, '<' if a1 == '(' else '<=', v, '<' if a2 == ')' else '<=', hi)
    m = RE_INT.match(pc)
    if m and eh_atomo(m.group(1)):
        return 'inteiro ' + m.group(1).strip()
    return None


def eh_condicao(corpo):
    r"""'t>0', '0<tau<t', 'a,b>0', 's \in (2,3)', 'n \in \mathbb{N}': só desigualdades/pertinências entre símbolos e números; devolve a lista de hipóteses (texto) ou None"""
    txt = limpa(corpo)
    pedacos = _virgulas(txt)
    if not pedacos:
        return None
    hs = []
    ultimo = None
    for k, pc in enumerate(pedacos):
        h = _in_cond(pc)
        if h:
            hs.append(h); continue
        c = _condicao_simples(pc)
        if c is not None:
            if k == len(pedacos) - 1:
                ultimo = c
            hs.append(' '.join((rel or '') + ' ' + q.strip() for q, rel in c).strip()); continue
        if eh_atomo(pc) and k < len(pedacos) - 1:
            hs.append(('PENDENTE', pc)); continue
        return None
    saida = []
    for h in hs:
        if isinstance(h, tuple):          # "a, b > 0": a variável herda a condição do último pedaço
            if ultimo is None:
                return None
            saida.append(' '.join(((rel or '') + ' ' + (h[1] if q_i == 0 else q.strip())) for q_i, (q, rel) in enumerate(ultimo)).strip())
        else:
            saida.append(h)
    return saida


def registra_def(defs, lhs, expr):
    """lhs símbolo -> troca direta; f(x) com argumentos símbolos -> f(y) vira expr com x->y"""
    if isinstance(lhs, sp.Symbol):
        defs[('s', lhs.name)] = expr
    elif isinstance(lhs, AppliedUndef) and all(isinstance(x, sp.Symbol) for x in lhs.args):
        defs[('f', lhs.func.__name__)] = (lhs.args, expr)


def aplica_defs(e, defs):
    if not defs:
        return e
    for _ in range(3):
        antes = e
        e = e.replace(lambda x: isinstance(x, AppliedUndef) and ('f', x.func.__name__) in defs,
                      lambda x: defs[('f', x.func.__name__)][1].subs(dict(zip(defs[('f', x.func.__name__)][0], x.args)), simultaneous=True))
        sub = {s: defs[('s', s.name)] for s in e.free_symbols if ('s', s.name) in defs}
        if sub:
            e = e.subs(sub, simultaneous=True)
        if e == antes:
            break
    return e


def divide_colunas(bruto):
    """linha de align/flalign/eqnarray -> contas independentes: 'a &= b &\qquad c &= d' vira ['a = b', 'c = d']; 'x & = & y' vira ['x = y']"""
    cels = []; ini = 0; ch = 0; k = 0; n = len(bruto)
    while k < n:
        c = bruto[k]
        if c == '\\':
            k += 2; continue
        if c == '{':
            ch += 1
        elif c == '}':
            ch = max(0, ch - 1)
        elif c == '&' and ch == 0:
            cels.append(bruto[ini:k]); ini = k + 1
        k += 1
    cels.append(bruto[ini:])
    limpos = [limpa(c) for c in cels]

    def completo(s):
        pr = divide_relacoes(s)
        return len(pr) >= 2 and pr[-1][0].strip() != ''

    def comeca_com_relacao(s):
        pr = divide_relacoes(s)
        return len(pr) > 1 and pr[0][0].strip() == ''
    segs = []; atual = ''
    for cel in limpos:
        if not cel:
            continue
        if atual and completo(atual) and not comeca_com_relacao(cel):
            segs.append(atual); atual = cel
        else:
            atual = (atual + ' ' + cel).strip() if atual else cel
    if atual:
        segs.append(atual)
    return segs


def conferir_cadeia(l0, nome, corpo, off, texto, conds, simbolos, aleatorio, defs=None):
    defs = defs if defs is not None else {}
    if nome.startswith('alignat'):          # \begin{alignat}{2}: o {2} não é conta
        corpo = re.sub(r'^\s*\{\d+\}', lambda m: ' ' * len(m.group(0)), corpo)
    corpo = re.sub(r'\\(begin|end)\{(aligned|split|gathered|alignedat)\}(\{\d+\})?', lambda m: ' ' * len(m.group(0)), corpo)          # mesmo tamanho: os números das linhas não mudam
    corpo = tokens_matrizes(corpo, simbolos, True)          # \det\begin{pmatrix}…, vmatrix e pmatrix viram valores conferíveis
    corpo = re.sub(r'\\begin\{(cases|array|matrix|pmatrix|bmatrix|vmatrix|Vmatrix|smallmatrix|tabular)\*?\}.*?\\end\{\1\*?\}', lambda m: '\\cases' + re.sub(r'[^\n]', ' ', m.group(0)[6:]), corpo, flags=re.S)
    linhas_corpo = divide_linhas(corpo)
    if nome.startswith('multline') and linhas_corpo:          # multline: as linhas são pedaços de UMA expressão
        linhas_corpo = [(linhas_corpo[0][0], ' '.join(l[1] for l in linhas_corpo))]
    passos = []; estado = {'expr': None, 'tex': None}          # último lado direito (para a linha seguinte que começa com a relação)

    def processa(txt, linha, primeiro):
        seq = [(p.strip(), rel) for p, rel in divide_relacoes(txt)]          # [(trecho, relacao_que_vem_antes)]
        esq_expr = None
        if seq[0][0] == '' and len(seq) > 1:          # "&= …" / "&\\leq …": continua a cadeia da linha de cima
            if estado['tex'] is None or not primeiro:
                return
            seq[0] = (estado['tex'], None); esq_expr = estado['expr']
        if len(seq) < 2:
            return
        for k in range(1, len(seq)):
            e_tex = seq[k - 1][0]; d_tex, rel = seq[k]
            if rel is None or not d_tex:
                continue
            passo = {'linha': linha, 'rel': rel, 'esq_tex': destokeniza(e_tex), 'dir_tex': destokeniza(d_tex)}
            dir_expr = None
            try:
                if rel in ('!=', '~', '=='):
                    raise Nao('relação %s não conferida' % {'!=': '≠', '~': '≈', '==': '≡'}[rel])
                if '\\matm{' in e_tex or '\\matm{' in d_tex:          # igualdade entre matrizes: confere entrada por entrada
                    passo.update(confere_matrizes(avalia_matricial(e_tex), rel, avalia_matricial(d_tex), conds, simbolos, aleatorio))
                    passos.append(passo)
                    esq_expr = None
                    continue
                if k == 1 and seq[0][1] is None and esq_expr is None and rel == '=' and eh_atomo(e_tex):
                    dir_expr = aplica_defs(traduz(d_tex, simbolos), defs)
                    registra_def(defs, traduz(e_tex, simbolos), dir_expr)
                    raise Nao('definição ou hipótese (o lado esquerdo é um símbolo só): não conferida')
                esq = esq_expr if esq_expr is not None else aplica_defs(traduz(e_tex, simbolos), defs)
                dir_expr = aplica_defs(traduz(d_tex, simbolos), defs)
                passo.update(confere_passo(esq, rel, dir_expr, conds, simbolos, aleatorio))
            except Nao as e:
                passo.update(estado='nao', msg=str(e))
            except Exception as e:
                passo.update(estado='nao', msg='não consegui interpretar (%s)' % type(e).__name__)
            passos.append(passo)
            esq_expr = dir_expr
        estado['expr'] = esq_expr; estado['tex'] = seq[-1][0]

    for ini, bruto in linhas_corpo:
        linha = linha_de(texto, off + ini + (len(bruto) - len(bruto.lstrip())))
        segs = [limpa(bruto)] if nome.startswith('multline') or nome in ('$$', '\\[', 'texto') else divide_colunas(bruto)
        for si, txt in enumerate(segs):
            if txt:
                processa(txt, linha, si == 0)
    return {'linha': l0, 'env': nome, 'passos': passos}


_TRAVA = threading.Lock()          # a conferência usa estado global: uma de cada vez


def conferir(*args, **kwargs):
    with _TRAVA:
        return _conferir(*args, **kwargs)


def _conferir(texto, de=None, ate=None, limite=1000, inline=True, dominio=None, orcamento=45, macros_de=''):
    r"""confere as equações do texto (ou só as que tocam as linhas de..ate). inline=True inclui as fórmulas no meio do parágrafo e lê as hipóteses
    ("para $t>0$", "$0<tau<s$", "$n \in \mathbb{N}$") do próprio parágrafo. dominio: 'reais' (reais quaisquer) ou 'positivo' (padrão); a linha
    "% conferir: reais" no texto também vale. Para depois de `orcamento` segundos (resultado parcial). Devolve
    {'cadeias': [...], 'resumo': {...}, 'hipoteses': [...], 'condicoes': [...], 'parcial': bool, 'dominio': ...}"""
    t0 = time.time()
    texto = texto.replace('\r\n', '\n')
    globais, dom_dir = le_hipoteses(texto)
    dom = dominio or dom_dir or 'positivo'
    _DOM['reais'] = dom == 'reais'
    _MACROS.clear(); _MACROS.update(le_macros(macros_de or '')); _MACROS.update(le_macros(texto))          # macros_de: preâmbulo, quando `texto` é só um trecho
    _MATS.clear(); _MATS_TEX.clear()
    aleatorio = random.Random(12345)
    simbolos = {'__euler__': bool(re.search(r'(?<![A-Za-z\\])e\^|\\exp\b|\\mathrm\{e\}', texto))}          # o documento usa e^x: o e sozinho também é o número de Euler
    atualiza_inteiros(globais)
    conds_globais = compila_hipoteses(globais, simbolos)
    cadeias = []; condicoes = []; dinamicas = []; conds = conds_globais; paragrafo = -1; defs = {}; parcial = False
    todos = acha_cadeias(texto, None, None, inline)          # o parágrafo inteiro vale para hipóteses e definições, mesmo que só um trecho seja conferido
    dentro = lambda l0, corpo: de is None or (l0 + corpo.count('\n') >= de and l0 <= (ate if ate is not None else de))
    pars = [len(re.findall(r'\n[ \t]*\n', texto[:off])) for _, _, _, off in todos]
    alvo = {pars[k] for k, (l0, nome, corpo, off) in enumerate(todos) if dentro(l0, corpo)}          # parágrafos que têm algo dentro do intervalo
    for k, (l0, nome, corpo, off) in enumerate(todos):
        par = pars[k]
        if par not in alvo:
            continue
        if par != paragrafo:
            paragrafo = par; dinamicas = []; conds = conds_globais; defs = {}; atualiza_inteiros(globais)
        if nome in ('texto', '$$', '\\['):
            hs = eh_condicao(corpo)
            if hs:
                dinamicas.extend(hs); atualiza_inteiros(globais + dinamicas); conds = conds_globais + compila_hipoteses(dinamicas, simbolos)
                if dentro(l0, corpo):
                    condicoes.append({'linha': l0, 'off': off, 'tex': ', '.join(h.replace('inteiro ', '') + ' inteiro' if h.startswith('inteiro ') else h for h in hs)})
                continue
        if dentro(l0, corpo) and (len(cadeias) >= limite or time.time() - t0 > orcamento):
            parcial = True; break
        c = conferir_cadeia(l0, nome, corpo, off, texto, conds, simbolos, aleatorio, defs)
        if c['passos'] and dentro(l0, corpo):
            c['off'] = off; cadeias.append(c)
    resumo = {'ok': 0, 'erro': 0, 'nao': 0}
    for c in cadeias:
        for p in c['passos']:
            resumo[p['estado']] = resumo.get(p['estado'], 0) + 1
    return {'cadeias': cadeias, 'resumo': resumo, 'hipoteses': globais, 'condicoes': condicoes, 'parcial': parcial, 'dominio': dom}
