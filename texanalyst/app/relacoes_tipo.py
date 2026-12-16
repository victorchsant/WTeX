"""Tipo da relação entre dois enunciados, pelo vocabulário que cerca a citação ("Lemma 2.3", "Teorema 1.1"…).

Fica só o que dá para decidir com segurança por palavras: o resto continua "usa" (o padrão) e quem lê confere.
Português e inglês. A seta é sempre "origem <tipo> destino":
  usa · implica · generaliza · caso particular de · equivale a · exemplo de · motiva · relacionado · contraexemplo de · dual de
"""
import re

# ordem de força: quando o mesmo par aparece em várias frases, vale a relação mais específica
FORCA = ['generaliza', 'caso particular de', 'equivale a', 'dual de', 'contraexemplo de', 'exemplo de', 'implica', 'motiva', 'relacionado', 'usa']

I = re.I


def _r(*partes):
    return re.compile('|'.join(partes), I)


# o que vem ANTES da citação (a frase até ela). Cada regra vale só para o trecho final, perto da citação.
CASO = _r(r'special\s+case\s+of', r'particular\s+case\s+of', r'(?:is|are)\s+(?:an?\s+)?instance\s+of', r'caso\s+particular\s+d[eoa]s?', r'especializa[cç][aã]o\s+d[eoa]s?')
GENERALIZA = _r(r'generali[sz]\w*', r'\bextends?\b', r'\bextensions?\s+of\b', r'\bestende\b', r'\bestendem\b', r'extens[aã]o\s+d[eoa]s?')
EQUIVALE = _r(r'equivalent\s+(?:to|with)', r'\bequivalen[ct]e?s?\s+(?:a|ao|à)\b', r'\bequivale\b', r'\bequivalem\b', r'if\s+and\s+only\s+if', r'\biff\b', r'se\s+e\s+somente\s+se', r'\\iff', r'\\Leftrightarrow', r'⇔')
DUAL = _r(r'\bdual\b', r'\bdualidade\b')
CONTRA = _r(r'counter-?examples?', r'contra-?exemplos?')
EXEMPLIFICA = _r(r'illustrat\w*', r'exemplifi\w*', r'\bexamples?\s+of\b', r'\bexemplo\s+d[eoa]s?\b', r'\bilustra\w*')
IMPLICA = _r(r'\bimplies\b', r'\bimplica\b', r'\bimplicam\b', r'\bentails?\b', r'\bacarreta\b', r'leads?\s+to', r'\bconduz\s+a\b')
IMPLICADO_POR = _r(r'implied\s+by', r'implicad[oa]s?\s+por', r'\bfollows\s+from', r'\bsegue\s+d[eoa]s?\b', r'\bdecorre\s+d[eoa]s?\b', r'consequence\s+of', r'conseq[uü][eê]ncia\s+d[eoa]s?', r'corollary\s+of', r'coroll[aá]rio\s+d[eoa]s?')
MOTIVA = _r(r'\bmotivates?\b', r'\bmotiva\b', r'\bmotivam\b')
GENERALIZADO_POR = _r(r'generali[sz]ed\s+by', r'generalizad[oa]s?\s+por', r'extended\s+by', r'estendid[oa]s?\s+por')
VEJA = _r(r'\bsee\s+also\b', r'\bcf\.?\b', r'\bcompare\b', r'\bconfer\b', r'\bveja\b', r'\bver\s+tamb[eé]m\b', r'\banalog\w*', r'\banálog\w*', r'\bsimilar\w*', r'\bconverse\s+of\b', r'\bthe\s+converse\b', r'\brec[ií]proca\b', r'\bconvers[oa]\b', r'\brelated\s+to\b', r'\brelacionad\w+')
USA = _r(r'\bby\b', r'\busing\b', r'\bapplying\b', r'\bapply\b', r'\bfrom\b', r'\bvia\b', r'\bwith\b', r'\bpelo\b', r'\bpela\b', r'\bpor\b', r'\busando\b', r'\baplicando\b', r'\bde\b', r'\bem\s+virtude\b', r'\bem\s+vista\b')

# tipos de origem cujas citações sem verbo forte são só "relacionado" (comentários, notações…)
COMENTARIO = {'obs', 'not', 'hip', 'cond', 'prob'}
# tipos de destino que um exemplo ilustra
ILUSTRAVEIS = {'teo', 'lema', 'prop', 'coro', 'def', 'conj', 'afirm', 'cond', 'hip'}


def _inicio_da_frase(texto, pos):
    """começo da frase que contém a citação: depois do último '. ' (com maiúscula) ou ';' antes de pos"""
    ini = 0
    for m in re.finditer(r'(?<=[a-zà-ú\)\$\}])[.;:]\s+(?=[A-ZÀ-Ú\\$])|;\s+', texto[:pos]):
        ini = m.end()
    return max(ini, pos - 140)


def classifica(tipo_origem, tipo_destino, texto, ini, fim, onde='no enunciado'):
    """-> (tipo da relação, inverte, evidência)
    inverte = True quando a frase diz o contrário ("X é implicado por Y": a seta vai de Y para X)."""
    comeco = _inicio_da_frase(texto, ini)
    antes = texto[comeco:ini].strip()
    perto = antes[-60:]                    # a regra só vale se a palavra estiver perto da citação
    depois = texto[fim:fim + 70]
    seg = re.split(r'[.;]\s', depois, maxsplit=1)[0]          # o resto da frase depois da citação

    def acha(rx, trecho):
        m = rx.search(trecho)
        return m.group(0) if m else None

    if (e := acha(CASO, perto)):
        return 'caso particular de', False, e
    if (e := acha(GENERALIZADO_POR, perto)):
        return 'generaliza', True, e
    if (e := acha(GENERALIZA, perto)):
        return 'generaliza', False, e
    if (e := acha(EQUIVALE, perto)) or (e := acha(EQUIVALE, seg[:25])):
        return 'equivale a', False, e
    if (e := acha(DUAL, perto)) or (e := acha(DUAL, seg[:25])):
        return 'dual de', False, e
    if (e := acha(CONTRA, antes[-100:])) and tipo_origem in ('ex', 'obs'):
        return 'contraexemplo de', False, e
    if tipo_origem == 'ex' and tipo_destino in ILUSTRAVEIS:
        return 'exemplo de', False, 'exemplo citando ' + tipo_destino
    if (e := acha(EXEMPLIFICA, perto)):
        return 'exemplo de', False, e
    if (e := acha(IMPLICADO_POR, perto)):
        # "segue de / consequência de" é só uso; "implicado por" é implicação ao contrário
        if re.search(r'implied|implicad', e, I):
            return 'implica', True, e
        return 'usa', False, e
    if (e := acha(IMPLICA, perto)):
        return 'implica', False, e
    if (e := acha(MOTIVA, perto)):
        return 'motiva', False, e
    if (e := acha(VEJA, perto)):
        return 'relacionado', False, e
    if acha(USA, perto[-30:]) or onde == 'na prova':
        return 'usa', False, ''
    if tipo_origem in COMENTARIO:
        return 'relacionado', False, 'comentário citando ' + tipo_destino
    return 'usa', False, ''


def mais_forte(tipos):
    """a relação mais específica de uma lista de candidatas"""
    for t in FORCA:
        if t in tipos:
            return t
    return 'usa'
