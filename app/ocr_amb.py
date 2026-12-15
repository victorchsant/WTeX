"""WTeX — enunciados no resultado do OCR: "Lema 2.2. …", "Definição (Cauchy). …", "Theorem 1.3 …", "Proof. …" viram
\\begin{lemma} … \\end{lemma} (e o título entre colchetes), em português ou inglês.

envolve_enunciados(tex, regiao=False) -> (tex, usados, idioma)
  regiao=True : o texto é um trecho escolhido pela pessoa: o enunciado vai até o fim do trecho (ou até o próximo rótulo).
  regiao=False: página inteira: o enunciado inclui o parágrafo do rótulo e o que o continua (equações em destaque e linhas que seguem em minúscula).
"""
import re

PALAVRAS = {
    'theorem': r'Teorema|Theorem|Thm', 'lemma': r'Lema|Lemma', 'proposition': r'Proposi[çc][ãa]o|Proposition|Prop', 'corollary': r'Corol[áa]rio|Corollary|Cor',
    'definition': r'Defini[çc][ãa]o|Definition', 'remark': r'Observa[çc][ãa]o|Remark', 'example': r'Exemplo|Example', 'conjecture': r'Conjectura|Conjecture',
    'claim': r'Afirma[çc][ãa]o|Claim', 'notation': r'Nota[çc][ãa]o|Notation', 'assumption': r'Hip[óo]tese|Assumption|Hypothesis', 'problem': r'Problema|Problem',
    'fact': r'Fato|Fact', 'axiom': r'Axioma|Axiom', 'question': r'Pergunta|Question', 'proof': r'Demonstra[çc][ãa]o|Prova|Proof',
}
PT = re.compile(r'^(Teorema|Lema|Proposi|Corol|Defini|Observa|Exemplo|Conjectura|Afirma|Nota|Hip[óo]tese|Problema|Fato|Axioma|Pergunta|Demonstra|Prova)', re.I)
_ORDEM = sorted(((nome, alt) for nome, pat in PALAVRAS.items() for alt in pat.split('|')), key=lambda x: -len(x[1]))
_PALAVRA = '(?:' + '|'.join('(?P<%s>%s)' % (f'g{i}', alt) for i, (n, alt) in enumerate(_ORDEM)) + ')'
_NOME_GRUPO = {f'g{i}': n for i, (n, alt) in enumerate(_ORDEM)}
FIM = r'(?![A-Za-zÀ-ÿ])'
INICIO = re.compile(r'^\s*' + _PALAVRA + FIM + r'(?:\s+(?:of|do|da|de|dos|das)\s+[^.:\n]{1,60}?)?\s*(?P<num>\d+(?:\.\d+)*[a-z]?)?\s*(?:\((?P<tit>[^)\n]{1,90})\))?\s*(?P<pt>[.:])?', re.I)
_QED = re.compile(r'\s*(?:∎|□|■|\\qed|\$\\(?:square|blacksquare|Box)\$)\s*$')
_ALT_NUM = '|'.join(sorted({alt for n, alt in _ORDEM if n != 'proof'}, key=len, reverse=True))
_ALT_PROVA = '|'.join(sorted({alt for n, alt in _ORDEM if n == 'proof'}, key=len, reverse=True))
_CORTE = re.compile(r'(?<=[.;:!?$)])[ \t]+(?=(?:(?:' + _ALT_NUM + r')' + FIM + r'\s+\d+(?:\.\d+)*[a-z]?\s*(?:\([^)\n]*\))?\s*[.:]|(?:' + _ALT_PROVA + r')' + FIM + r'\s*[.:]))', re.I)


def _rotulo(par):
    """(ambiente, título, resto) se o parágrafo começa com um rótulo de enunciado; senão None"""
    m = INICIO.match(par)
    if not m:
        return None
    grupo = next((k for k in _NOME_GRUPO if m.groupdict().get(k)), None)
    if grupo is None:
        return None
    if not (m.group('num') or m.group('tit') or m.group('pt')):
        return None          # só a palavra solta no começo de uma frase ("Teorema de Pitágoras é…") não conta
    amb = _NOME_GRUPO[grupo]
    resto = par[m.end():].lstrip(' \t')
    return amb, (m.group('tit') or '').strip(), resto, bool(PT.match(par.strip()))


def _continua(par):
    s = par.lstrip()
    return s.startswith('\\[') or s.startswith('\\begin{') or bool(s[:1].islower())


def envolve_enunciados(tex, regiao=False):
    if not tex or not tex.strip():
        return tex, set(), 'en'
    tex = _CORTE.sub('\n\n', tex)          # rótulo com número no meio da linha começa outro parágrafo
    pars = [p for p in re.split(r'\n\s*\n', tex.strip('\n'))]
    saida, usados, pt = [], set(), 0
    i = 0
    while i < len(pars):
        r = _rotulo(pars[i])
        if r is None:
            saida.append(pars[i]); i += 1; continue
        amb, tit, resto, ept = r
        pt += 1 if ept else 0
        corpo = [resto] if resto else []
        j = i + 1
        while j < len(pars) and _rotulo(pars[j]) is None and (regiao or _continua(pars[j])):
            corpo.append(pars[j]); j += 1
        texto = '\n\n'.join(corpo).strip()
        if amb == 'proof':
            texto = _QED.sub('', texto)
        usados.add(amb)
        cab = '\\begin{%s}%s' % (amb, ('[' + tit + ']') if tit and amb != 'proof' else '')
        saida.append(cab + '\n' + texto + '\n\\end{%s}' % amb)
        i = j
    return '\n\n'.join(saida), usados, ('pt' if pt else 'en')


# ---- declarações para o preâmbulo (documento novo feito pelo OCR do PDF inteiro)
ROTULO_PT = {'theorem': 'Teorema', 'lemma': 'Lema', 'proposition': 'Proposição', 'corollary': 'Corolário', 'definition': 'Definição', 'remark': 'Observação', 'example': 'Exemplo',
             'conjecture': 'Conjectura', 'claim': 'Afirmação', 'notation': 'Notação', 'assumption': 'Hipótese', 'problem': 'Problema', 'fact': 'Fato', 'axiom': 'Axioma', 'question': 'Pergunta'}
ROTULO_EN = {'theorem': 'Theorem', 'lemma': 'Lemma', 'proposition': 'Proposition', 'corollary': 'Corollary', 'definition': 'Definition', 'remark': 'Remark', 'example': 'Example',
             'conjecture': 'Conjecture', 'claim': 'Claim', 'notation': 'Notation', 'assumption': 'Assumption', 'problem': 'Problem', 'fact': 'Fact', 'axiom': 'Axiom', 'question': 'Question'}
ESTILO = {'definition': 'definition', 'example': 'definition', 'notation': 'definition', 'assumption': 'definition', 'problem': 'definition', 'question': 'definition', 'remark': 'remark', 'claim': 'remark'}


def declaracoes(usados, idioma='en'):
    """\\newtheorem (com \\theoremstyle) dos ambientes usados, numeração compartilhada com 'theorem'"""
    nomes = ROTULO_PT if idioma == 'pt' else ROTULO_EN
    ordem = ['theorem', 'lemma', 'proposition', 'corollary', 'conjecture', 'claim', 'fact', 'axiom', 'definition', 'example', 'notation', 'assumption', 'problem', 'question', 'remark']
    linhas, estilo = [], None
    base_amb = next((a for a in ordem if a in usados), None)          # o primeiro declarado numera; os outros dividem o contador com ele
    for amb in ordem:
        if amb not in usados:
            continue
        e = ESTILO.get(amb, 'plain')
        if e != estilo:
            linhas.append('\\theoremstyle{%s}' % e); estilo = e
        base = ('[%s]' % base_amb) if amb != base_amb else ''
        linhas.append('\\newtheorem{%s}%s{%s}' % (amb, base, nomes[amb]))
    return '\n'.join(linhas)
