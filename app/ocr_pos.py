"""WTeX (do TexAnalyst) — pós-processamento por código das fórmulas lidas (vale para qualquer motor de OCR).
pos(tex, motor): limpeza do que o motor costuma inventar (específica do TexTeller: \\boxed, \\quad\\boxed{\\phantom…}, \\stackrel{{…}}, \\mbox{\\boldmath$a$}…)
+ limpeza geral + as correções do WTeX (ocr_corrige.corrige_formula: \\| , nomes de operadores, matrizes, \\cdots…).
Os erros foram catalogados no gabarito de fórmulas (WTeX\\testes\\ocr_gabarito, cópia em testes\\ocr_gabarito)."""
import re

from ocr_corrige import corrige_formula, _grupo

_OPS_NOME = 'Res Ric Hess Tr Im Re Div Hom Ker Spec Aut End Sgn Id Lip Vol Area Cap Cov Var Supp'.split()
_GRANDES = r'\\(?:bigcap|bigcup|sum|prod|int|oint|coprod|bigoplus|bigotimes|bigvee|bigwedge|lim|limsup|liminf|max|min|sup|inf)'


def _sem_involucro(t, abre):
    """\\boxed{X} ocupando a fórmula toda -> X (repete enquanto houver)"""
    t = t.strip()
    while t.startswith(abre + '{'):
        f = _grupo(t, len(abre))
        if f != len(t):
            break
        t = t[len(abre) + 1:-1].strip()
    return t


def limpa_geral(t):
    t = t.strip()
    t = re.sub(r'\\(mathrm|rm|text)\{\s*\}', '', t)
    t = re.sub(r'(\\,|\\;|\\!|\\ |\\quad|\\qquad)+$', '', t)
    t = re.sub(r'(\\(it|rm)\s*\d?\s*)?[\\ ]*\(\s*\d+(\.\d+)*\s*\)\s*$', '', t)          # número da equação "(2.1)" que veio junto: o LaTeX numera sozinho
    t = re.sub(r'\{\}', '', t)
    t = re.sub(r'(\\(?:mathrm|text|textrm|mbox)\s*\{[^{}]*\})|(~\s*)+', lambda m: m.group(1) or ' ', t)          # o ~ dentro de \mathrm{…} é espaço entre palavras (ocr_corrige._textos usa)
    t = re.sub(r'\\left\s*\.\s*', '', t) if t.count('\\left') != t.count('\\right') else t
    return re.sub(r'\s+', ' ', t).strip()


def limpa_texteller(t):
    t = t.strip()
    # 1) "\quad\boxed{\phantom{\rule{0.0pt}{0.0pt}}}" no fim e "\." solto: lixo de quando o recorte tem sobra de papel
    while True:
        antes = t
        m = re.search(r'(?:\\q?quad|\\;|\\,|\\ )*\\boxed\{\s*\\phantom\{', t)
        if m:
            ini = t.index('\\boxed', m.start())
            f = _grupo(t, ini + len('\\boxed'))
            if f != -1 and t[f:].strip() == '':
                t = t[:m.start()].strip()
        t = re.sub(r'(?:\\q?quad|\\;|\\,|\\ )*\\\.\s*$', '', t)
        t = re.sub(r'\\\.(?=\s*\}\s*$)', '', t)
        t = re.sub(r'(?:\\q?quad|\\;|\\,|\\ )+(?=\}\s*$)', '', t)
        if t == antes:
            break
    # 2) \boxed{…} em volta de tudo (o modelo "emoldura" quando o recorte está folgado) e array de uma coluna sem \\ nem &
    t = _sem_involucro(t, '\\boxed')
    m = re.fullmatch(r'\\begin\{array\}\{[lcr]\}(.*)\\end\{array\}', t, flags=re.S)
    if m and '\\\\' not in m.group(1) and '&' not in m.group(1):
        t = m.group(1).strip()
    t = _sem_involucro(t, '\\boxed')
    # 3) \stackrel{{A}}{{B}} -> \overset{A}{B}; \underset{L}{\bigcap} -> \bigcap_{L}
    t = re.sub(r'\\stackrel\s*\{\{(.*?)\}\}\s*\{\{(.*?)\}\}', r'\\stackrel{\1}{\2}', t)
    t = re.sub(r'\\stackrel\s*\{\s*\\mathrm\s*\{\s*def\s*\}\s*\}', r'\\overset{\\text{def}}', t)
    t = re.sub(r'\\underset\s*\{([^{}]*)\}\s*\{\s*(' + _GRANDES + r')\s*\}', r'\2_{\1}', t)
    t = re.sub(r'\\overset\s*\{([^{}]*)\}\s*\{\s*(' + _GRANDES + r')\s*\}', r'\2^{\1}', t)
    t = re.sub(r'\^\{\\prime\}', "'", t)
    t = re.sub(r"'\{\\prime\}", "''", t)
    t = re.sub(r'\\xrightarrow\s*\{', r'\\xrightarrow{', t)
    t = re.sub(r'\\stackrel\{\s*([^{}]*?)\s*\}\{\s*\\rightarrow\s*\}', r'\\xrightarrow{\1}', t)
    t = re.sub(r'\\overset\{\s*([^{}]*?)\s*\}\{\s*\\rightarrow\s*\}', r'\\xrightarrow{\1}', t)
    # 4) \mbox{\boldmath$a$} -> a ; \text{\it g} -> g ; \text{Res} -> \operatorname{Res}
    t = re.sub(r'\\mbox\s*\{\s*\\boldmath\s*\$([^$]*)\$\s*\}', r'\1', t)
    t = re.sub(r'\\text\s*\{\s*\\it\s+([A-Za-z0-9]+)\s*\}', r'\1', t)
    t = re.sub(r'\\text\s*\{\s*(' + '|'.join(_OPS_NOME) + r')\s*\}', r'\\operatorname{\1}', t)
    return t.strip()


def pos(tex, motor='', ref=''):
    t = tex or ''
    if motor == 'texteller':
        t = limpa_texteller(t)
    t = limpa_geral(t)
    return corrige_formula(t, ref)
