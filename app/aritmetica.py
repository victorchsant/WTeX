# -*- coding: utf-8 -*-
"""Passo a passo de contas numéricas (expressões só com números): 2+(3-4)*10, \\frac{12}{18}, 2^{3}+\\sqrt{16}…

Segue a ordem das operações: primeiro o que está dentro de parênteses, frações e raízes; depois potências e raízes; depois multiplicações e divisões
(da esquerda para a direita); por fim somas e subtrações (da esquerda para a direita). Cada passo mostra a expressão inteira reescrita.
Devolve (passos, valor, tex_da_entrada) ou levanta ValueError se a entrada não for uma conta puramente numérica.
"""
import ast
import re

import sympy as sp

LIMITE = 60
PRIO = {'pow': 1, 'sqrt': 1, 'frac': 1, 'neg': 2, 'mul': 2, 'div': 2, 'add': 3, 'sub': 3}
BIN = ('add', 'sub', 'mul', 'div', 'pow', 'frac')


class N:
    __slots__ = ('k', 'a', 'b', 'v')

    def __init__(self, k, a=None, b=None, v=None):
        self.k, self.a, self.b, self.v = k, a, b, v


def num(v):
    return N('num', v=v)


# ------------------------------------------------------------------ leitura
def _grupo(s, i):
    """s[i] == '{': devolve (conteúdo, índice depois do '}')"""
    if i >= len(s) or s[i] != '{':
        raise ValueError('esperava {')
    nivel, j = 0, i
    while j < len(s):
        if s[j] == '{':
            nivel += 1
        elif s[j] == '}':
            nivel -= 1
            if nivel == 0:
                return s[i + 1:j], j + 1
        j += 1
    raise ValueError('chave sem fechar')


def _conv(s):
    out, i = '', 0
    while i < len(s):
        m = re.compile(r'\\(?:d|t)?frac|\\sqrt').match(s, i)
        if not m:
            out += s[i]
            i += 1
            continue
        i = m.end()
        while i < len(s) and s[i] == ' ':
            i += 1
        if m.group(0).endswith('sqrt'):
            if i < len(s) and s[i] == '[':
                raise ValueError('raiz de índice n não suportada')
            a, i = _grupo(s, i)
            out += 'SQRT(' + _conv(a) + ')'
        else:
            a, i = _grupo(s, i)
            while i < len(s) and s[i] == ' ':
                i += 1
            b, i = _grupo(s, i)
            out += 'FRAC(' + _conv(a) + ',' + _conv(b) + ')'
    return out.replace('{', 'EXP(').replace('}', ')')


def _prepara(tex):
    s = tex.strip()
    s = re.sub(r'\s*[=?]\s*$', '', s)
    for a in (r'\left', r'\right', r'\displaystyle', r'\,', r'\;', r'\!', r'\ ', '$'):
        s = s.replace(a, '')
    s = s.replace('\\cdot', '*').replace('\\times', '*').replace('×', '*').replace('·', '*').replace('\\div', '/').replace('÷', '/').replace(':', '/').replace('−', '-')
    s = _conv(s)
    s = s.replace('^', '**')
    s = re.sub(r'(\d|\))\s*(?=\(|FRAC\(|SQRT\()', r'\1*', s)
    s = re.sub(r'(?<![A-Za-z_0-9])\(', 'PAR(', s)
    return s


def _no(n):
    if isinstance(n, ast.Constant) and isinstance(n.value, (int, float)) and not isinstance(n.value, bool):
        return num(sp.Rational(repr(n.value)) if isinstance(n.value, float) else sp.Integer(n.value))
    if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.USub, ast.UAdd)):
        c = _no(n.operand)
        if isinstance(n.op, ast.UAdd):
            return c
        return num(-c.v) if c.k == 'num' else N('neg', c)
    if isinstance(n, ast.BinOp):
        k = {ast.Add: 'add', ast.Sub: 'sub', ast.Mult: 'mul', ast.Div: 'div', ast.Pow: 'pow'}.get(type(n.op))
        if not k:
            raise ValueError('operação não suportada')
        return N(k, _no(n.left), _no(n.right))
    if isinstance(n, ast.Call) and isinstance(n.func, ast.Name) and not n.keywords:
        f, args = n.func.id, n.args
        if f == 'PAR' and len(args) == 1:
            return N('par', _no(args[0]))
        if f == 'EXP' and len(args) == 1:
            return N('exp', _no(args[0]))
        if f == 'SQRT' and len(args) == 1:
            return N('sqrt', _no(args[0]))
        if f == 'FRAC' and len(args) == 2:
            return N('frac', _no(args[0]), _no(args[1]))
    raise ValueError('não é uma conta numérica')


def _norm(n):
    """tira parênteses/chaves que já só envolvem um número"""
    if n.k == 'num':
        return n
    if n.k in ('par', 'exp'):
        c = _norm(n.a)
        return c if c.k == 'num' else N(n.k, c)
    return N(n.k, _norm(n.a) if n.a else None, _norm(n.b) if n.b else None, n.v)


# ------------------------------------------------------------------ escrita
def _dec_ok(v):
    return v.is_Rational and not v.is_Integer and all(p in (2, 5) for p in sp.factorint(v.q))


def _fmt_num(v, tex, dec):
    if dec and _dec_ok(v):
        k = max(sp.multiplicity(2, v.q), sp.multiplicity(5, v.q))
        sc = abs(v.p) * 10 ** k // v.q
        s = str(sc).rjust(k + 1, '0')
        s = s[:-k] + '.' + s[-k:]
        return ('-' if v < 0 else '') + s
    return sp.latex(v) if tex else str(v).replace('**', '^').replace('sqrt', '√').replace('*', '·')


def _env(s, tex):
    return r'\left(' + s + r'\right)' if tex else '(' + s + ')'


def _r(n, tex, dec, ctx=''):
    k = n.k
    if k == 'num':
        s = _fmt_num(n.v, tex, dec)
        if ctx in ('mulE', 'mulD', 'powB', 'addD', 'subD') and (n.v.is_negative or n.v.is_Add):
            if not (ctx == 'addD' and False):
                return _env(s, tex)
        return s
    if k == 'par':
        return _env(_r(n.a, tex, dec), tex)
    if k == 'exp':
        return _r(n.a, tex, dec)
    if k == 'neg':
        return '-' + _r(n.a, tex, dec, 'mulD')
    if k == 'sqrt':
        return (r'\sqrt{' + _r(n.a, tex, dec) + '}') if tex else '√(' + _r(n.a, tex, dec) + ')'
    if k == 'frac':
        return (r'\frac{' + _r(n.a, tex, dec) + '}{' + _r(n.b, tex, dec) + '}') if tex else '(' + _r(n.a, tex, dec) + ')/(' + _r(n.b, tex, dec) + ')'
    a, b = n.a, n.b
    if k == 'pow':
        e = b.a if b.k == 'par' else b
        return (_r(a, tex, dec, 'powB') + '^{' + _r(e, tex, dec) + '}') if tex else _r(a, tex, dec, 'powB') + '^' + _r(b, tex, dec, 'powB')
    op = {'add': ' + ', 'sub': ' - ' if tex else ' − ', 'mul': r' \cdot ' if tex else ' · ', 'div': r' \div ' if tex else ' ÷ '}[k]
    return _r(a, tex, dec, 'mulE' if k in ('mul', 'div') else '') + op + _r(b, tex, dec, {'add': 'addD', 'sub': 'subD', 'mul': 'mulD', 'div': 'mulD'}[k])


# ------------------------------------------------------------------ cálculo
def _valor(n):
    k = n.k
    if k == 'neg':
        return -n.a.v
    if k == 'sqrt':
        if n.a.v.is_negative:
            raise ValueError('raiz quadrada de número negativo')
        return sp.sqrt(n.a.v)
    a, b = n.a.v, n.b.v
    if k == 'add':
        return a + b
    if k == 'sub':
        return a - b
    if k == 'mul':
        return a * b
    if k in ('div', 'frac'):
        if b == 0:
            raise ValueError('divisão por zero')
        return a / b
    if k == 'pow':
        if a == 0 and b.is_negative:
            raise ValueError('divisão por zero (0 elevado a expoente negativo)')
        if b.is_Integer and abs(b) > 400 and abs(a) > 1:
            raise ValueError('potência grande demais')
        return sp.Pow(a, b)
    raise ValueError('operação desconhecida')


def _cands(n, d, out):
    k = n.k
    if k == 'num':
        return
    if k in BIN:
        if n.a.k == 'num' and n.b.k == 'num':
            out.append((d, PRIO[k], n))
        g = d + 1 if k == 'frac' else d
        _cands(n.a, g, out)
        _cands(n.b, g, out)
    elif k in ('neg', 'sqrt'):
        if n.a.k == 'num':
            out.append((d, PRIO[k], n))
        _cands(n.a, d + 1 if k == 'sqrt' else d, out)
    elif k in ('par', 'exp'):
        _cands(n.a, d + 1, out)


def _reduz(n, d, ad, ap, desc, dec):
    k = n.k
    if k == 'num':
        return n
    if k in BIN or k in ('neg', 'sqrt'):
        g = d + 1 if k in ('frac', 'sqrt') else d
        a = _reduz(n.a, g, ad, ap, desc, dec)
        b = _reduz(n.b, g, ad, ap, desc, dec) if n.b is not None else None
        if d == ad and PRIO[k] == ap and n.a.k == 'num' and (n.b is None or n.b.k == 'num'):
            v = _valor(n)
            desc.append('%s = %s' % (_r(n, False, dec), _fmt_num(v, False, dec)))
            return num(v)
        return N(k, a, b)
    return N(k, _reduz(n.a, d + 1, ad, ap, desc, dec))          # par / exp


NOMES = {1: 'potências, raízes e frações', 2: 'multiplicações e divisões, da esquerda para a direita', 3: 'somas e subtrações, da esquerda para a direita'}


def passos_aritmetica(tex):
    try:
        arv = ast.parse(_prepara(tex), mode='eval').body
        raiz = _norm(_no(arv))
    except (SyntaxError, ValueError, RecursionError) as e:
        raise ValueError(str(e))
    if raiz.k == 'num':
        raise ValueError('nada a calcular')
    dec = bool(re.search(r'\d\.\d', tex))
    out = [{'regra': 'expressão', 'tex': _r(raiz, True, dec), 'nivel': 0}]
    entrada = _r(raiz, True, dec)
    while raiz.k != 'num' and len(out) < LIMITE:
        c = []
        _cands(raiz, 0, c)
        if not c:
            raise ValueError('não consegui continuar')
        ad = max(x[0] for x in c)
        ap = min(x[1] for x in c if x[0] == ad)
        desc = []
        raiz = _norm(_reduz(raiz, 0, ad, ap, desc, dec))
        cat = ('dentro dos parênteses, frações ou raízes: ' if ad > 0 else ('primeiro: ' if len(out) == 1 else 'em seguida: ')) + NOMES[ap]
        out.append({'regra': cat + ' (' + '; '.join(desc) + ')', 'tex': _r(raiz, True, dec), 'nivel': 0})
    if raiz.k != 'num':
        raise ValueError('conta longa demais')
    v = raiz.v
    if len(out) > 1:
        out[-1]['regra'] = out[-1]['regra']
    return out, v, entrada, dec


def tex_resultado(v, dec):
    """valor final: inteiro, fração (com a forma decimal) ou número irracional (com valor aproximado)"""
    s = sp.latex(v)
    if v.is_Integer:
        return s
    if dec and _dec_ok(v):
        return _fmt_num(v, True, True)
    if v.is_Rational:
        d = sp.N(v, 10)
        return s + (' = ' + str(d).rstrip('0').rstrip('.') if _dec_ok(v) else r' \approx ' + str(sp.N(v, 8)))
    return s + r' \approx ' + str(sp.N(v, 8))
