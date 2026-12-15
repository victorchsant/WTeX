"""Detecção simples de idioma (português x inglês) por palavras funcionais; ignora a matemática."""
import re

EN = set('the of and that is are for with let then there exists such any all if be we assume suppose which has have not as on in to by this from where when satisfies holds'.split())
PT = set('o a os as de do da dos das que e é são para com seja sejam então existe tal qualquer todo toda se não como em no na nos nas por este esta isto onde quando satisfaz vale um uma'.split())
MATEMATICA = re.compile(r'(\\\[.*?\\\]|\$\$.*?\$\$|\$[^$]*\$|\\\(.*?\\\))', re.S)


def detectar(texto):
    """'en', 'pt' ou '?'"""
    prosa = MATEMATICA.sub(' ', texto or '')
    palavras = re.findall(r"[A-Za-zÀ-ÿ]+", prosa.lower())
    if len(palavras) < 4:
        return '?'
    en = sum(1 for p in palavras if p in EN)
    pt = sum(1 for p in palavras if p in PT)
    if en >= 2 and en > pt * 1.3:
        return 'en'
    if pt >= 2 and pt > en * 1.3:
        return 'pt'
    return '?'
