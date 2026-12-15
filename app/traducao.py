# -*- coding: utf-8 -*-
"""WTeX — tradução offline PT <-> EN para texto matemático (CTranslate2 + modelos Argos/OPUS-MT, CC-BY 4.0). Nada sai do computador.

É o MESMO código usado pelo TexAnalyst (lá este arquivo é carregado por um atalho). A matemática, os comandos, os ambientes e os termos do glossário são
protegidos por marcadores durante a tradução; o conteúdo de \\textbf{…}, \\emph{…} etc. é traduzido junto com a frase.

Modelos (variantes):
  'pb'  português do Brasil (translate-en_pb / pb_en, ~66 MB cada) em <dados>/traducao  -> preferido quando instalado
  'pt'  o modelo português que veio com o TexAnalyst (translate-en_pt / pt_en) em <TexAnalyst>/modelos_traducao  -> reserva
"""
import json
import os
import re
import threading
import time
import urllib.request
import zipfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent
DADOS = Path(os.environ.get('WTEX_DADOS') or (RAIZ / 'dados'))
PASTA = DADOS / 'traducao'
PASTA_TA = (Path(os.environ['WTEX_TEXANALYST']) / 'modelos_traducao' if os.environ.get('WTEX_TEXANALYST') else
            next((p for p in (RAIZ / 'texanalyst' / 'modelos_traducao', RAIZ.parent / 'Leitor de Enunciados' / 'modelos_traducao') if p.is_dir()), RAIZ / 'texanalyst' / 'modelos_traducao'))
URL = 'https://argos-net.com/v1/translate-{par}-1_9.argosmodel'
MB = {'pb': 132, 'pt': 144, 'fr': 132}          # os dois sentidos juntos
IDIOMAS = ('pt', 'en', 'fr')          # francês <-> português passa pelo inglês (o Argos não tem o par direto)
_cache, _lock = {}, threading.Lock()
_inst = {}

MATEMATICA = re.compile(r'(\\\[.*?\\\]|\$\$.*?\$\$|\$[^$]*\$|\\\(.*?\\\))', re.S)

# ------------------------------------------------------------------ glossário de matemática: (inglês, português)
GLOSSARIO = [
    ('weak solution', 'solução fraca'), ('weak solutions', 'soluções fracas'), ('strong solution', 'solução forte'), ('strong solutions', 'soluções fortes'),
    ('classical solution', 'solução clássica'), ('classical solutions', 'soluções clássicas'), ('mild solution', 'solução branda'), ('global solution', 'solução global'),
    ('local solution', 'solução local'), ('bounded domain', 'domínio limitado'), ('smooth boundary', 'fronteira suave'), ('boundary', 'fronteira'),
    ('boundary condition', 'condição de fronteira'), ('boundary conditions', 'condições de fronteira'), ('initial data', 'dado inicial'), ('initial condition', 'condição inicial'),
    ('Sobolev space', 'espaço de Sobolev'), ('Sobolev spaces', 'espaços de Sobolev'), ('Banach space', 'espaço de Banach'), ('Hilbert space', 'espaço de Hilbert'),
    ('Hölder', 'Hölder'), ('Lipschitz continuous', 'Lipschitz contínua'), ('Cauchy sequence', 'sequência de Cauchy'), ('subsequence', 'subsequência'), ('sequence', 'sequência'),
    ('converges', 'converge'), ('converge', 'convergir'), ('almost everywhere', 'em quase todo ponto'), ('a.e.', 'q.t.p.'), ('if and only if', 'se, e somente se,'),
    ('there exists', 'existe'), ('there exist', 'existem'), ('for all', 'para todo'), ('for every', 'para todo'), ('such that', 'tal que'), ('uniformly', 'uniformemente'),
    ('uniformly bounded', 'uniformemente limitado'), ('compact embedding', 'imersão compacta'), ('embedding', 'imersão'), ('inequality', 'desigualdade'),
    ('Gronwall', 'Gronwall'), ('Young inequality', 'desigualdade de Young'), ('Poincaré inequality', 'desigualdade de Poincaré'), ('Sobolev inequality', 'desigualdade de Sobolev'),
    ('Hölder inequality', 'desigualdade de Hölder'), ('Cauchy–Schwarz', 'Cauchy–Schwarz'), ('blow-up', 'explosão em tempo finito'), ('blow up', 'explodir'),
    ('chemotaxis', 'quimiotaxia'), ('chemoattractant', 'quimioatraente'), ('chemotactic', 'quimiotático'), ('Navier–Stokes', 'Navier–Stokes'), ('velocity', 'velocidade'),
    ('pressure', 'pressão'), ('nonnegative', 'não negativa'), ('non-negative', 'não negativa'), ('positive constant', 'constante positiva'), ('constant', 'constante'),
    ('smooth', 'suave'), ('bounded', 'limitado'), ('convex', 'convexo'), ('compact', 'compacto'), ('open set', 'conjunto aberto'), ('neighborhood', 'vizinhança'),
    ('norm', 'norma'), ('estimate', 'estimativa'), ('estimates', 'estimativas'), ('Lemma', 'Lema'), ('Theorem', 'Teorema'), ('Proposition', 'Proposição'),
    ('Corollary', 'Corolário'), ('Definition', 'Definição'), ('Remark', 'Observação'), ('Proof', 'Demonstração'),
]
# termos compostos acrescentados depois dos testes (testes/traducao): o tradutor os desmontava ou trocava ("desigualdade de Gronwall", "variedade riemanniana")
GLOSSARIO_COMPOSTOS = [
    ('Gronwall inequality', 'desigualdade de Gronwall'), ('mean value property', 'propriedade do valor médio'), ('Riemannian manifold', 'variedade riemanniana'),
    ('Riemannian manifolds', 'variedades riemannianas'), ('compact manifold', 'variedade compacta'), ('metric space', 'espaço métrico'), ('compact support', 'suporte compacto'),
    ('fixed point argument', 'argumento de ponto fixo'), ('fixed point theorem', 'teorema do ponto fixo'), ('Morrey space', 'espaço de Morrey'), ('Morrey spaces', 'espaços de Morrey'),
    ('dominated convergence theorem', 'teorema da convergência dominada'), ('monotone convergence theorem', 'teorema da convergência monótona'), ('group homomorphism', 'homomorfismo de grupos'),
    ('measure space', 'espaço de medida'), ('right-hand side', 'lado direito'), ('left-hand side', 'lado esquerdo'), ('without loss of generality', 'sem perda de generalidade'),
    ('integral domain', 'domínio de integridade'), ('open ball of radius', 'bola aberta de raio'), ('closed ball of radius', 'bola fechada de raio'), ('minimizing sequence', 'sequência minimizante'),
    ('a priori estimates', 'estimativas a priori'), ('integration by parts', 'integração por partes'), ('law of large numbers', 'lei dos grandes números'), ('central limit theorem', 'teorema central do limite'),
    ('Besov space', 'espaço de Besov'), ('Besov spaces', 'espaços de Besov'), ('Lebesgue space', 'espaço de Lebesgue'), ('heat semigroup', 'semigrupo do calor'),
]
# palavras soltas que continuam protegidas no modo melhorado (o modelo erra a tradução delas); as outras palavras soltas ficam com o tradutor, porque
# trocá-las por marcadores quebrava a ordem e a concordância da frase ("cada limitado sequência")
SIMPLES_PROTEGIDAS = {'chemotaxis', 'chemoattractant', 'chemotactic', 'quimiotaxia', 'quimioatraente', 'quimiotático', 'semigroup', 'semigrupo', 'subsequence', 'subsequência', 'embedding', 'imersão',
                      'Hölder', 'Gronwall', 'Navier–Stokes', 'Cauchy–Schwarz', 'Lemma', 'Theorem', 'Proposition', 'Corollary', 'Lema', 'Teorema', 'Proposição', 'Corolário'}
NOMES_PROPRIOS = ('Sobolev', 'Banach', 'Hilbert', 'Hölder', 'Lipschitz', 'Cauchy', 'Gronwall', 'Young', 'Poincaré', 'Navier', 'Morrey', 'Besov', 'Lebesgue', 'Riemann')
ARQ_GLOSSARIO = DADOS / 'glossario_traducao.json'


def glossario(de, para):
    """pares (termo_origem, termo_destino), maiores primeiro; acrescenta o arquivo do usuário ({"en-pt": {"term": "termo"}})"""
    base = GLOSSARIO + GLOSSARIO_COMPOSTOS
    pares = [(a, b) for a, b in base] if (de, para) == ('en', 'pt') else [(b, a) for a, b in base]
    for arq in (ARQ_GLOSSARIO, DADOS / 'glossario.json', PASTA_TA.parent / 'dados' / 'glossario.json'):
        try:
            pares += list(json.loads(arq.read_text(encoding='utf-8')).get('%s-%s' % (de, para), {}).items())
        except Exception:
            pass
    return sorted(set(pares), key=lambda p: -len(p[0]))


# ------------------------------------------------------------------ modelos
def _pasta_modelo(variante, de, para):
    if 'fr' in (de, para):
        par = '%s_%s' % (de, para)
        d = PASTA / par / ('translate-%s-1_9' % par)
    elif variante == 'pb':
        par = 'en_pb' if de == 'en' else 'pb_en'
        d = PASTA / par / ('translate-%s-1_9' % par)
    else:
        par = '%s_%s' % (de, para)
        d = PASTA_TA / ('translate-%s-1_9' % par) / ('translate-%s-1_9' % par)
    return d if (d / 'model' / 'model.bin').exists() else None


def instalado(variante):
    pares = (('en', 'fr'), ('fr', 'en')) if variante == 'fr' else (('en', 'pt'), ('pt', 'en'))
    return all(_pasta_modelo(variante, de, para) for de, para in pares)


def variante_padrao():
    e = os.environ.get('WTEX_TRAD_VARIANTE') or ''
    if e and instalado(e):
        return e
    return 'pb' if instalado('pb') else 'pt'


def disponivel(de=None, para=None):
    if 'fr' in (de, para) and not instalado('fr'):
        return False, 'Os modelos de francês não estão instalados (aba Tradução > Baixar francês).'
    try:
        import ctranslate2  # noqa: F401
        import sentencepiece  # noqa: F401
    except Exception as e:
        return False, 'Falta uma biblioteca Python (%s). Instale com: pip install ctranslate2 sentencepiece' % e
    if not (instalado('pb') or instalado('pt')):
        return False, 'Nenhum modelo de tradução instalado (Ferramentas > Tradução > Baixar).'
    return True, ''


def _carrega(de, para, variante):
    chave = (de, para, 'fr' if 'fr' in (de, para) else variante)
    if chave not in _cache:
        import ctranslate2
        import sentencepiece as spm
        d = _pasta_modelo(variante, de, para)
        if d is None:
            raise FileNotFoundError('modelo de tradução %s->%s (%s) não encontrado' % (de, para, variante))
        tr = ctranslate2.Translator(str(d / 'model'), device='cpu', inter_threads=1, intra_threads=2)
        sp = spm.SentencePieceProcessor(model_proto=(d / 'sentencepiece.model').read_bytes())          # bytes: caminhos com acento (ex.: nome de usuário) no Windows
        _cache[chave] = (tr, sp)
    return _cache[chave]


def _mt(frases, de, para, variante):
    tr, sp = _carrega(de, para, variante)
    res = tr.translate_batch([sp.encode(f, out_type=str) for f in frases], beam_size=5, num_hypotheses=4, max_decoding_length=400, repetition_penalty=1.05)
    saida = []
    for frase, r in zip(frases, res):
        marcas = re.findall(r'\bZ[MG]\d+\b', frase)
        textos = [''.join(h).replace('▁', ' ').strip() for h in r.hypotheses]
        bons = [x for x in textos if all(len(re.findall(r'\b' + k + r'\b', x)) == 1 for k in marcas)]
        saida.append(bons[0] if bons else textos[0])
    return saida


SEPARA = re.compile(r'(?<=[.!?;:])\s+(?=[A-ZÀ-Ý])')
_frases = lambda txt: [f for f in SEPARA.split(txt) if f.strip()]

# ------------------------------------------------------------------ concordância e correções por código
MASC_FEM = {'o': 'a', 'um': 'uma', 'do': 'da', 'no': 'na', 'ao': 'à', 'pelo': 'pela', 'este': 'esta', 'esse': 'essa', 'aquele': 'aquela', 'deste': 'desta', 'desse': 'dessa',
            'os': 'as', 'uns': 'umas', 'dos': 'das', 'nos': 'nas', 'aos': 'às', 'pelos': 'pelas', 'estes': 'estas', 'esses': 'essas', 'naquele': 'naquela'}
FEM_MASC = {v: k for k, v in MASC_FEM.items()}
MASC_EXC = {'teorema', 'lema', 'problema', 'sistema', 'esquema', 'tema', 'axioma', 'dilema', 'diagrama', 'programa', 'limite', 'conjunto', 'espaço', 'domínio', 'ponto', 'dado', 'contorno'}
FEM_EXC = {'constante', 'norma', 'fronteira', 'sequência', 'subsequência', 'desigualdade', 'imersão', 'solução', 'soluções', 'condição', 'condições', 'estimativa', 'estimativas', 'vizinhança',
           'velocidade', 'pressão', 'quimiotaxia', 'hipótese', 'proposição', 'definição', 'observação', 'demonstração', 'explosão', 'função', 'funções', 'equação', 'equações'}


def _genero(termo):
    h = termo.split()[0].lower() if termo.split() else ''
    if h in FEM_EXC:
        return 'f'
    if h in MASC_EXC:
        return 'm'
    if h.endswith(('ção', 'ções', 'são', 'sões', 'dade', 'dades', 'ência', 'ências', 'ância', 'gem', 'ez', 'a', 'as')):
        return 'f'
    return 'm' if h.endswith(('o', 'os', 'or', 'ores', 'ão')) else '?'


def _concorda(out, tokens_g):
    """acerta artigos/contrações antes de um termo do glossário (o fronteira -> a fronteira)"""
    for k, termo in tokens_g.items():
        g = _genero(termo)
        if g == '?':
            continue
        mapa = MASC_FEM if g == 'f' else FEM_MASC
        out = re.sub(r'\b(' + '|'.join(map(re.escape, mapa)) + r')\b(\s+' + k + r')\b', lambda m: mapa[m.group(1).lower()] + m.group(2), out, flags=re.I)
    return out


def _arruma_pt(f):
    f = re.sub(r'^(Deixe|Deixemos|Vamos|Que o|Que a|Que os|Que as|Seja o|Seja a|Digamos que)\s+(?:(?:o|a|os|as)\s+)?', 'Seja ', f)
    f = re.sub(r'^(Assumir|Assumindo|Assumimos|Assuma|Suponha)\b(\s+que\b)?', 'Suponha que', f)
    f = re.sub(r'(?<=[,;] )(deixe|vamos|deixemos)\s+(?:(?:o|a)\s+)?', 'seja ', f)
    f = re.sub(r'\b(e|ou) (deixe|vamos)\s+(?:(?:o|a)\s+)?', r'\1 seja ', f)
    return f


# correções aprendidas com o conjunto de teste (testes/traducao): erros que o tradutor repete em texto matemático
REGRAS_PT = [
    (r'\bSeja (ZM\d+) ser\b', r'Seja \1'),                                    # "Let X be" -> "Seja X ser"
    (r'\bseja (ZM\d+) ser\b', r'seja \1'),
    (r'\bSeja (ZM\d+) (?:é|esteja|estar) ', r'Seja \1 '),
    (r'\bDeixe (ZM\d+) (?:ser|seja)\b', r'Seja \1'),
    (r'\b(?:Deixe|Deixar) (ZM\d+)\b', r'Seja \1'),
    (r'\b(?:Demonstramos|Provamos) isso\b', 'Provamos que'),
    (r'\bPara todos os\b(?= ZM)', 'Para todo'),
    (r'\bpara todos os\b(?= ZM)', 'para todo'),
    (r'\bpara todos (ZM\d+)', r'para todo \1'),
    (r'\bse, e somente se,,', 'se, e somente se,'),
    (r'\bem quase todo o lado\b|\bquase em toda parte\b|\bquase em todos os lugares\b', 'em quase todo ponto'),
    (r'\bPor outro mão\b', 'Por outro lado'),
    (r'^Que (ZM\d+) seja\b', r'Seja \1'),
    (r'\be que (ZM\d+) seja\b', r'e seja \1'),
    (r'\bLembre-se que\b', r'Lembre que'),
    (r'\bSegue-se d', r'Segue d'),
    (r'\bSuponha que por contradição que\b', r'Suponha por contradição que'),
    (r'\bse e somente se\b', r'se, e somente se,'),
]
REGRAS_EN = [
    (r'^(?:Be|Is) (ZM\d+)', r'Let \1 be'),
    (r'(?<=[,;] )be (ZM\d+)', r'let \1 be'),
    (r'^Either (ZM\d+)', r'Let \1 be'),
    (r'^(?:It is|Is|Either it is) (ZM\d+) (a|an)\b', r'Let \1 be \2'),
    (r'\bSo there is\b', 'Then there exists'),
    (r'\bin almost every point\b|\bin almost all points\b|\balmost everywhere point\b', 'almost everywhere'),
    (r'\bif and only if,', 'if and only if'),
    (r'\bweak solution fraca\b', 'weak solution'),
    (r'\bWe show that the\b(?= )', 'We show that the'),
    (r'\bdemonstration\b', 'proof'), (r'\bDemonstration\b', 'Proof'),
    (r'\b(Riemannian|compact|noncompact|smooth|closed|differentiable) variety\b', r'\1 manifold'),
    (r'\bvariety (Riemannian)\b', r'\1 manifold'),
    (r'\b(remains?|is|are|and) limited\b', r'\1 bounded'),
    (r'^Proof is by induction\b', r'The proof is by induction'),
    (r'\binduction in\b', r'induction on'),
    (r'\bPassing the limit\b', r'Passing to the limit'),
    (r'\b(?:ownership|property) of the average value\b', r'mean value property'),
    (r'\b(continuous|linear|bounded) application\b', r'\1 map'),
    (r'\b([Tt]he) application (?=ZM\d)', r'\1 map '),
]
# concordância de predicativos depois de substantivo feminino conhecido: "a solução ... é único" -> "é única"
_PRED = {'falso': 'falsa', 'verdadeiro': 'verdadeira', 'centrado': 'centrada', 'denotado': 'denotada', 'verdade': 'verdadeira', 'compacto': 'compacta', 'injetivo': 'injetiva', 'sobrejetivo': 'sobrejetiva', 'bijetivo': 'bijetiva', 'ótimo': 'ótima', 'autoadjunto': 'autoadjunta', 'único': 'única', 'limitado': 'limitada', 'contínuo': 'contínua', 'compacto': 'compacta', 'convexo': 'convexa', 'positivo': 'positiva', 'negativo': 'negativa', 'nulo': 'nula', 'fraco': 'fraca', 'definido': 'definida', 'bem definido': 'bem definida'}


def _predicativo(frase):
    for nome in ('bola', 'variedade', 'matriz', 'aplicação', 'recíproca', 'solução', 'função', 'sequência', 'subsequência', 'norma', 'fronteira', 'desigualdade', 'estimativa', 'imersão', 'constante', 'equação'):
        for masc, fem in _PRED.items():
            frase = re.sub(r'(\b' + nome + r'\b(?:(?!\b(?:o|os|um|que se|e o)\b)[^.;]){0,60}?\b(?:é|está|permanece|fica) )' + masc + r'\b', r'\1' + fem, frase)
    frase = re.sub(r'\b(é|são) (injetiv|bijetiv|contínu|limitad)([ao]s?) e (sobrejetiv|limitad|compact|fechad)[ao](s?)\b', r'\1 \2\3 e \4\3', frase)          # "injetiva e sobrejetivo" -> "injetiva e sobrejetiva"
    frase = re.sub(r'\b((?:aplicação|função|sequência|subsequência|solução|série|matriz|variedade|norma|recíproca|bola|constante|desigualdade|estimativa)) (contínuo|limitado|compacto|convexo|injetivo|sobrejetivo|bijetivo|suave|holomorfo|autoadjunto|crescente|nulo|positivo|negativo)\b', lambda m: m.group(1) + ' ' + _PRED.get(m.group(2), m.group(2)[:-1] + 'a' if m.group(2).endswith('o') else m.group(2)), frase)
    return frase


# correções de vocabulário matemático: (padrão no ORIGINAL, [(padrão na tradução, troca)], padrão no original que desativa). Só agem quando o original tem a palavra,
# para não trocar "campo" por "corpo" num texto sobre campos vetoriais, por exemplo.
_I = re.I
CORRECOES = {
    ('en', 'pt'): [
        (r'\bfields?\b', [(r'\bcampos\b', 'corpos'), (r'\bcampo\b', 'corpo'), (r'\bCada campo\b', 'Todo corpo'), (r'\bCada corpo\b', 'Todo corpo')], r'vector field|scalar field|magnetic|electric|force field|velocity field|gravitational|\bfield of (?:study|research)'),
        (r'\bconverse\b', [(r'^O inverso\b', 'A recíproca'), (r'\bo inverso\b', 'a recíproca'), (r'\b([Aa]) conversa\b', r'\1 recíproca'), (r'\b([Oo]) inverso\b(?= não)', r'a recíproca')], None),
        (r'\bsurjective\b', [(r'\b(e|é|são) suspeit([oa]s?)\b', r'\1 sobrejetiv\2'), (r'\bsuspeit([oa]s?)\b', r'sobrejetiv\1'), (r'\bsubjec?tiv([oa]s?)\b', r'sobrejetiv\1')], None),
        (r'\bintegral domains?\b', [(r'\bdomínio(s?) integra(?:l|is)\b', r'domínio\1 de integridade')], None),
        (r'\bself-adjoint\b', [(r'\bauto(?:nomo|ônomo|-adjunt[oa]|adjunta)\b(?= (?:é|são)\b|\b)', 'autoadjunto'), (r'\bautônom[oa]\b', 'autoadjunto')], None),
        (r'\bsharp\b.*|\b(?:inequality|bound|estimate|constant)\b.*\bsharp\b', [(r'\b(é|são) (?:agud|afiad|nítid)([oa]s?)\b', r'\1 ótim\2'), (r'\b(?:agud|afiad)([oa]s?)\b', r'ótim\1')], r'sharp (?:interface|corner|edge|contrast)'),
        (r'\bpapers?\b', [(r'\b([Oo]|[Nn]este|[Dd]este|[Uu]m) (?:jornal|papel)\b', r'\1 artigo'), (r'\bjornal\b', 'artigo')], r'paper (?:and|or) pencil'),
        (r'\bargue\b', [(r'\bDiscutimos\b', 'Argumentamos'), (r'\bdiscutimos\b', 'argumentamos')], None),
        (r'\bmaps?\b', [(r'\bO mapa\b', 'A aplicação'), (r'\bo mapa\b', 'a aplicação'), (r'\bUm mapa\b', 'Uma aplicação'), (r'\bum mapa\b', 'uma aplicação'), (r'\bdo mapa\b', 'da aplicação'), (r'\bno mapa\b', 'na aplicação'),
                        (r'\bao mapa\b', 'à aplicação'), (r'\beste mapa\b', 'esta aplicação'), (r'\bmapas\b', 'aplicações'), (r'\bmapa\b', 'aplicação')], r'road map|\bmaps? of the\b'),
        (r'\bit is enough to show\b|\bit suffices to (?:show|prove)\b', [(r'^(?:É o suficiente|É suficiente|Basta apenas)(?: para)? (mostrar|provar|demonstrar)\b', r'Basta \1')], None),
        (r'\bthe sequence is bounded\b|\bis bounded\b', [(r'\b(sequência|função|solução|norma) está limitada\b', r'\1 é limitada')], None),
        (r'\bnonnegative\b', [(r'\bnão é negativo\b', 'é não negativo'), (r'\bnão é negativa\b', 'é não negativa')], None),
        (r'\blemma\b', [(r'\bde Lema\b', 'do Lema'), (r'\bem Lema\b', 'no Lema'), (r'\bpor Lema\b', 'pelo Lema'), (r'\bPor Lema\b', 'Pelo Lema')], None),
        (r'\btheorem\b', [(r'\bde Teorema\b', 'do Teorema'), (r'\bem Teorema\b', 'no Teorema'), (r'\bpor Teorema\b', 'pelo Teorema'), (r'\bPor Teorema\b', 'Pelo Teorema')], None),
        (r'\bin infinite dimensions?\b', [(r'\bem dimensões infinitas\b', 'em dimensão infinita')], None),
        (r'\bring with identity\b', [(r'\banel (comutativo )?com identidade\b', r'anel \1com unidade')], None),
        (r'\bfor the sake of completeness\b', [(r'^(?:Para o bem|Por uma questão|Por razões|Para fins|Em nome) d[ae] (?:integridade|completude|completeza|exaustividade)', r'Por completude'), (r'^Para completar\b', r'Por completude')], None),
        (r'\buniqueness\b', [(r'\bsingularidade\b', r'unicidade')], None),
        (r'\b(?:following|upper|lower|uniform) bound\b', [(r'\b(o|um) (seguinte )?limite\b(?! (?:superior|inferior|quando))', r'a \2cota'), (r'\blimite (superior|inferior)\b', r'cota \1')], None),
        (r'\bclosed and bounded\b', [(r'\bestá fechado e limitado\b', r'é fechado e limitado')], None),
        (r'\bstate (?:the )?(?:main )?(?:theorem|result|lemma)', [(r'\bDeclaramos\b', r'Enunciamos'), (r'\bdeclaramos\b', r'enunciamos')], None),
        (r'\bevery\b', [(r'^Cada (sequência|função|solução|matriz|aplicação|série|variedade)\b', r'Toda \1'), (r'\bcada (sequência|função|solução|matriz|aplicação|série|variedade)\b', r'toda \1'), (r'^Cada (conjunto|corpo|espaço|grupo|anel|operador|número|subconjunto|polinômio)\b', r'Todo \1'), (r'\bcada (conjunto|corpo|espaço|grupo|anel|operador|número|subconjunto|polinômio)\b', r'todo \1')], None),
        (r'\bweakly convergent subsequence\b', [(r'\buma (?:fraca convergência subsequência|subsequência de convergência fraca|fraca subsequência convergente)\b', r'uma subsequência fracamente convergente')], None),
        (r'Navier', [(r'\bequações Navier', r'equações de Navier')], None),
        (r'\bblows? up in finite time\b', [(r'\b(?:sopra|estoura|explode para cima)\b', r'explode')], None),
        (r'\btriangle inequality\b', [(r'\bdesigualdade do triângulo\b', r'desigualdade triangular')], None),
        (r'\bmatrix\b.*\bentries\b', [(r'\binscrições\b', r'entradas'), (r'\bverbetes\b', r'entradas')], None),
        (r'\bunit sphere\b', [(r'\besfera da unidade\b', r'esfera unitária')], None),
        (r'\bremains (?:valid|true)\b', [(r'\bpermanece válido\b', r'continua válido')], None),
    ],
    ('fr', 'en'): [
        (r'\bcorps\b', [(r'\bswitching (?:body|field)\b', 'commutative field'), (r'\bcommutative body\b', 'commutative field'), (r'\bbodies\b', 'fields'), (r'\bbody\b', 'field')], r'corps (?:humain|rigide|céleste)'),
        (r'\bnoyau\b', [(r'\bThe core\b', 'The kernel'), (r'\bthe core\b', 'the kernel'), (r'\bThe nucleus\b', 'The kernel'), (r'\bthe nucleus\b', 'the kernel')], r'noyau (?:atomique|de la cellule|dur)'),
        (r'\bvaleurs? propres?\b', [(r'\bown values\b', 'eigenvalues'), (r'\bproper values\b', 'eigenvalues'), (r'\bown value\b', 'eigenvalue')], None),
        (r'\bauto-?adjoint', [(r'\ban assistant operator\b', 'a self-adjoint operator'), (r'\bassistant\b', 'self-adjoint'), (r'\bauto-?adjoint\b', 'self-adjoint')], None),
        (r'\bréciproque\b', [(r'\b([Tt])he (?:reverse|inverse)\b', r'\1he converse'), (r'^Reciprocality is\b', 'The converse is'), (r'^(?:The )?[Rr]eciprocal(?:ity)? is\b', 'The converse is'), (r'\bthe reciprocal(?:ity)?\b', 'the converse')], None),
        (r'\bapplication\b', [(r'\b([Tt])he (\$[^$]*\$) application\b', r'\1he map \2'), (r'\b(continuous|linear) application\b', r'\1 map')], r'applications? (?:pratiques|industrielles)'),
        (r'\bvariété', [(r'\bvariety\b', 'manifold'), (r'\bvarieties\b', 'manifolds')], r'variété (?:de|des) (?:produits|situations)'),
        (r'\bsans bord\b', [(r'\bwithout (?:an )?edge\b', 'without boundary'), (r'\bwithout (?:a )?board\b', 'without boundary')], None),
        (r'\bsemi-?groupe', [(r'\bsemi-group\b', 'semigroup')], None),
        (r'\bcet article\b|\bdans cet article\b', [(r'\b([Tt])his article\b', r'\1his paper')], None),
        (r'\bsuite', [(r'\b([Tt])he (\$[^$]*\$) suite\b', r'\1he sequence \2'), (r'\bsuite of Cauchy\b', 'Cauchy sequence'), (r'\bCauchy suite\b', 'Cauchy sequence'), (r'\bsequence of Cauchy\b', 'Cauchy sequence'), (r'\bsuites\b', 'sequences'), (r'\bsuite\b', 'sequence')], r'ensuite|par la suite|à la suite|dans la suite'),
        (r'\bsoit vérifiée\b|\best vérifiée\b', [(r'\bis verified\b', 'holds'), (r'\bbe verified\b', 'hold')], None),
    ],
    ('pt', 'fr'): [], ('en', 'fr'): [],
    ('pt', 'en'): [
        (r'\brecíproca\b', [(r'\bReciprocalness\b', 'The converse'), (r'\breciprocalness\b', 'the converse'), (r'\b([Tt])he reciprocal\b', r'\1he converse'), (r'^Reciprocal\b', 'The converse')], None),
        (r'\bótim[oa]s?\b', [(r'\b(is|are) (?:great|excellent|optimum|good|very good)\b', r'\1 sharp'), (r'\b(inequality|estimate|bound|constant) (is|are) optimal\b', r'\1 \2 sharp')], None),
        (r'\bcorpos?\b', [(r'\bbodies\b', 'fields'), (r'\bbody\b', 'field'), (r'\bBody\b', 'Field')], r'corpo rígido|corpos rígidos|movimento'),
        (r'\bdomínios? de integridade\b', [(r'\bdomains? of integrity\b', 'integral domain'), (r'\bintegrity domains?\b', 'integral domain')], None),
        (r'\baplicaç(?:ão|ões)\b', [(r'\bapplications\b', 'maps'), (r'\bapplication\b', 'map')], r'aplicações (?:práticas|em|na|no|à|às)|aplicação (?:prática|em|na|no|à)'),
        (r'\bsobrejet', [(r'\b(?:super|sur|over|on)jective\b', 'surjective'), (r'\bsuperjective\b', 'surjective')], None),
        (r'\bnúcleo\b', [(r'\bnucleus\b', 'kernel'), (r'\b([Tt])he core\b', r'\1he kernel')], r'núcleo (?:atômico|da célula|celular)'),
        (r'\bbasta (?:mostrar|provar|demonstrar)\b', [(r'^Just (show|prove)\b', r'It is enough to \1'), (r'^Simply (show|prove)\b', r'It is enough to \1')], None),
        (r'\blado direito\b', [(r'\bright side\b', 'right-hand side')], None),
        (r'\blado esquerdo\b', [(r'\bleft side\b', 'left-hand side')], None),
        (r'\b(?:neste|este|o|deste) artigo\b', [(r'\b([Tt]his|[Tt]he) article\b', r'\1 paper')], None),
        (r'\batinge\b', [(r'\breaches (its (?:maximum|minimum))\b', r'attains \1')], None),
        (r'\bem um conjunto compacto\b|\bem um compacto\b', [(r'\bin a compact\b', 'on a compact')], None),
        (r'\bcom unidade\b', [(r'\bwith (?:a )?unit(?:y)?\b', 'with identity')], None),
        (r'\bAlém disso\b', [(r'^Besides, ', 'Moreover, ')], None),
        (r'\bindução (?:em|sobre)\b', [(r'\binduction in\b', 'induction on')], None),
        (r'\bidenticamente distribu', [(r'\bdistributed identically\b', 'identically distributed')], None),
        (r'\bdemonstração\b|\bprova\b', [(r'^Proof is\b', 'The proof is')], None),
        (r'\bunicidade\b', [(r'\boneness\b', r'uniqueness'), (r'\b(?:unicity|singleness)\b', r'uniqueness'), (r'^The only thing left to prove is', r'It remains to prove')], None),
        (r'\bResta (?:provar|mostrar|demonstrar)\b', [(r'^The only thing left to (prove|show) is', r'It remains to \1'), (r'^(?:Left|Remains) to ', r'It remains to ')], None),
        (r'raio ', [(r'\b([Tt])he (\$[^$]*\$) radius ball\b', r'\1he ball of radius \2'), (r'\b([Tt])he (\$[^$]*\$) radius open ball\b', r'\1he open ball of radius \2'), (r'\b([Tt])he (\$[^$]*\$) open ball\b', r'\1he open ball of radius \2')], None),
        (r'aplicação \$', [(r'\b([Tt])he (\$[^$]*\$) map\b', r'\1he map \2')], None),
        (r'desigualdade de ', [(r'\b(Applying|By|Using|From|by|using|applying) (H[öo]lder|Gronwall|Young|Sobolev|Poincar[eé]) inequality\b', r'\1 the \2 inequality')], None),
        (r'\bcota\b', [(r'\bquota\b', r'bound')], None),
        (r'\benunci', [(r'\benunciate\b', r'state')], None),
        (r'^Por completude', [(r'^(?:By|For) completeness,', r'For the sake of completeness,')], None),
        (r'semigrupo', [(r'\b([Ss])emi-group', r'\1emigroup'), (r'\bis analytical\b', r'is analytic')], None),
        (r'demonstração do lema|prova do lema', [(r'\bthe lemma proof\b', r'the proof of the lemma')], None),
        (r'\blimitad', [(r'\blimited\b', r'bounded')], None),
        (r'\breflexiv', [(r'\breflective\b', r'reflexive')], None),
        (r'\buniformemente\b', [(r'\bevenly\b', r'uniformly')], None),
        (r'\bPassando ao limite quando', [(r'\blimit when\b', r'limit as')], None),
        (r'teorema da convergência', [(r'\b(By|by|Using|using) (dominated|monotone) convergence theorem\b', r'\1 the \2 convergence theorem')], None),
        (r'\btoda?\b', [(r'\ball (?=(?:bounded|convergent|continuous) (?:sequence|function)\b)', r'every ')], None),
    ],
}


# francês: antes de traduzir, troca expressões matemáticas que o modelo erra por outras (também francesas) que ele traduz bem
PRE_FR = [
    (r'\bà bord (?:régulier|lisse)\b', 'avec une frontière lisse'),
    (r'\bun ouvert borné de\b', 'un sous-ensemble ouvert et borné de'),
    (r'\bun ouvert de\b', 'un sous-ensemble ouvert de'),
    (r'\bmorphisme(s?) de groupes\b', r'homomorphisme\1 de groupes'),
    (r'\bsous-groupe distingué\b', 'sous-groupe normal'),
    (r'\b(par|de) récurrence\b', r'\1 induction'),
    (r'\bpar récurrence sur\b', 'par induction sur'),
    (r'\b([Ll]a|[Uu]ne|[Tt]oute|[Cc]ette) suite\b(?! de la)', r'\1 séquence'),
    (r'\b([Ll]es|[Dd]es|[Cc]es) suites\b', r'\1 séquences'),
]


def _pre_frances(texto):
    for pad, novo in PRE_FR:
        texto = re.sub(pad, novo, texto)
    return texto


def _corrige_vocabulario(original, saida, de, para):
    for src, trocas, nao in CORRECOES.get((de, para), ()):
        if not re.search(src, original, _I) or (nao and re.search(nao, original, _I)):
            continue
        for pad, novo in trocas:
            saida = re.sub(pad, novo, saida)
    return saida


def _melhora(f, para):
    for pad, sub in (REGRAS_PT if para == 'pt' else REGRAS_EN):
        f = re.sub(pad, sub, f)
    return f


# ------------------------------------------------------------------ dicionário de termos (palavra ou expressão isolada: resposta pronta, sem o modelo)
ARQ_DICIONARIO = AQUI / 'traducao_dados' / 'dicionario.tsv'
ARQ_DICIONARIO_USUARIO = DADOS / 'dicionario_usuario.tsv'
_dic = {'mtime': None, 'itens': []}


def dicionario():
    """[(en, [pt…], área)] — o do usuário vem primeiro (vale por cima)"""
    arqs = [a for a in (ARQ_DICIONARIO_USUARIO, ARQ_DICIONARIO) if a.is_file()]
    chave = tuple((str(a), a.stat().st_mtime) for a in arqs)
    if chave != _dic['mtime']:
        itens, vistos = [], set()
        for a in arqs:
            for linha in a.read_text(encoding='utf-8').splitlines():
                if not linha.strip() or linha.lstrip().startswith('#'):
                    continue
                c = linha.split('\t')
                if len(c) < 2 or c[0].strip().lower() in vistos:
                    continue
                vistos.add(c[0].strip().lower())
                itens.append((c[0].strip(), [x.strip() for x in c[1].split(' / ') if x.strip()], c[2].strip() if len(c) > 2 else ''))
        _dic.update(mtime=chave, itens=itens)
    return _dic['itens']


def _formas(w):
    """a palavra como está e tentativas de singular (inglês e português)"""
    w = re.sub(r'\s+', ' ', w.strip().lower()).rstrip('.,;:')
    r = [w]
    for fim, troca in (('ies', 'y'), ('ões', 'ão'), ('ães', 'ão'), ('ais', 'al'), ('eis', 'el'), ('is', 'il'), ('res', 'r'), ('es', ''), ('s', '')):
        if w.endswith(fim) and len(w) > len(fim) + 2:
            r.append(w[:-len(fim)] + troca)
    return r


def _sem_parenteses(s):
    return re.sub(r'\s*\([^)]*\)', '', s).strip()


def consulta(termo, de):
    """entradas do dicionário para um termo isolado: [{'termo', 'traducoes', 'area'}]; vazio se não for um termo conhecido"""
    formas = _formas(termo)
    achados = []
    for en, pts, area in dicionario():
        if de == 'en':
            if en.lower() in formas:
                achados.append({'termo': en, 'traducoes': pts, 'area': area, 'forma': formas.index(en.lower())})
        else:
            for pt in pts:
                if _sem_parenteses(pt).lower() in formas:
                    achados.append({'termo': pt, 'traducoes': [en], 'area': area, 'forma': formas.index(_sem_parenteses(pt).lower())})
                    break
    achados.sort(key=lambda a: a['forma'])
    return achados


def busca_dicionario(q, limite=40):
    q = (q or '').strip().lower()
    if len(q) < 2:
        return []
    r = [{'en': en, 'pt': pts, 'area': area} for en, pts, area in dicionario() if q in en.lower() or any(q in p.lower() for p in pts)]
    r.sort(key=lambda x: (not (x['en'].lower().startswith(q) or any(p.lower().startswith(q) for p in x['pt'])), len(x['en'])))
    return r[:limite]


def _termo_isolado(texto, de):
    """o texto é só uma palavra/expressão curta que está no dicionário? devolve (tradução, entradas) ou None"""
    s = (texto or '').strip()
    if not s or len(s.split()) > 5 or re.search(r'[$\\{}\n]', s) or re.search(r'[.!?;]\s', s + ' ') and not s.lower().endswith('a.e.'):
        return None
    ac = consulta(s, de)
    if not ac:
        return None
    saida = []
    for a in ac:
        for tr in a['traducoes']:
            tr = _sem_parenteses(tr)
            if tr not in saida:
                saida.append(tr)
    principal = saida[0]
    if s[:1].isupper() and principal[:1].islower():
        principal = principal[:1].upper() + principal[1:]
    return principal, ac, saida


# ------------------------------------------------------------------ proteção do LaTeX
FORMATA = ('textbf', 'textit', 'emph', 'textsl', 'underline', 'textsc')          # o conteúdo é traduzido; o comando volta em volta da tradução
COMANDOS = r'\\(?:begin|end)\{[^{}]*\}(?:\[[^\]]*\])?|\\[A-Za-z]+\*?(?:\[[^\]]*\])?(?:\{[^{}]*\})*|\\[^A-Za-z]'
PROTEGE_LIVRE = re.compile(MATEMATICA.pattern + '|~?(?:' + COMANDOS + r')|~', re.S)
_FMT = re.compile(r'\\(' + '|'.join(FORMATA) + r')\{([^{}\\$]*)\}')


def _acha_trecho(frase, trecho):
    """posição (ini, fim) de `trecho` dentro de `frase`, tolerando flexão (contínuo/contínua) e troca de ordem das palavras; None se não achar"""
    pal = lambda s: [(m.start(), m.end(), m.group(0).lower()) for m in re.finditer(r'[A-Za-zÀ-ÿ0-9]+', s)]
    alvo = [w for _, _, w in pal(trecho)]
    f = pal(frase)
    if not alvo or len(alvo) > len(f):
        return None

    def igual(a, b):          # mesma palavra com outra terminação
        comum = 0
        while comum < min(len(a), len(b)) and a[comum] == b[comum]:
            comum += 1
        return a == b or (comum >= max(3, min(len(a), len(b)) - 2) and abs(len(a) - len(b)) <= 3)
    for ordenado in (True, False):
        for i in range(len(f) - len(alvo) + 1):
            jan = [w for _, _, w in f[i:i + len(alvo)]]
            a, b = (jan, alvo) if ordenado else (sorted(jan), sorted(alvo))
            if all(igual(x, y) for x, y in zip(a, b)):
                return f[i][0], f[i + len(alvo) - 1][1]
    return None


_ASPAS = re.compile(r'["“”«»]\s*([^"“”«»]{1,120}?)\s*["“”«»]')


def _por_aspas(txt, cmd, dentro, saida, de, para, variante, melhorias):
    """segunda tentativa: traduz a frase com o trecho entre aspas só para DESCOBRIR onde ele vai parar. A tradução normal (`saida`) nunca é trocada
    (as aspas mudam a tradução). Devolve `saida` com o destaque, ou None se não der para saber o lugar."""
    from difflib import SequenceMatcher
    marcado = txt.replace('\\%s{%s}' % (cmd, dentro), '"%s"' % dentro, 1)
    if marcado == txt or len(re.findall(r'["“”«»]', marcado)) != 2:          # a frase já tinha aspas: não dá para saber quais são as nossas
        return None
    marcado = _FMT.sub(lambda m: m.group(2), marcado)
    v = _traduz_prosa(marcado, de, para, [], True, variante, melhorias)
    achados = list(_ASPAS.finditer(v))
    if len(achados) != 1 or len(re.findall(r'["“”«»]', v)) != 2:
        return None
    lugar = _acha_trecho(saida, achados[0].group(1).strip(' .,;:'))
    if not lugar:          # as palavras mudaram ("core" na frase com aspas, "kernel" na normal): alinha as duas traduções palavra por palavra
        palavra = re.compile(r'\\[A-Za-z]+(?:\{[^{}]*\})*|\$[^$]*\$|[A-Za-zÀ-ÿ0-9]+')
        pv, ps = list(palavra.finditer(v)), list(palavra.finditer(saida))
        a, b = achados[0].start(1), achados[0].end(1)
        dentro_v = [k for k, m in enumerate(pv) if m.start() >= a and m.end() <= b]
        if not dentro_v:
            return None
        qi, qf = dentro_v[0], dentro_v[-1] + 1
        alvo = []
        for op, i1, i2, j1, j2 in SequenceMatcher(None, [m.group(0).lower() for m in pv], [m.group(0).lower() for m in ps], autojunk=False).get_opcodes():
            if i2 <= qi or i1 >= qf:
                continue
            if op == 'equal':
                alvo += range(j1 + max(0, qi - i1), j1 + min(i2, qf) - i1)
            elif op == 'replace' and i1 >= qi and i2 <= qf:
                alvo += range(j1, j2)
            elif op == 'replace' and i2 - i1 == j2 - j1:          # mesmo número de palavras dos dois lados: casam uma a uma
                alvo += [j1 + (k - i1) for k in range(max(i1, qi), min(i2, qf))]
            else:          # o bloco mistura palavras de dentro e de fora das aspas: não dá para saber onde começa e acaba
                return None
        if not alvo or alvo != list(range(alvo[0], alvo[-1] + 1)) or len(alvo) > (qf - qi) + 2:
            return None
        lugar = ps[alvo[0]].start(), ps[alvo[-1]].end()
    x, y = lugar
    trecho = saida[x:y]
    if re.search(r'[\\{}$]', trecho) or trecho.count(' ') > dentro.count(' ') + 2:
        return None
    return saida[:x] + '\\' + cmd + '{' + trecho + '}' + saida[y:]


def _traduz_prosa(txt, de, para, aviso, livre, variante, melhorias):
    mapa, fmts = {}, []

    def guarda(prefixo, valor):
        k = '%s%d' % (prefixo, len(mapa) + 1)
        mapa[k] = valor
        return k

    prot = txt
    if livre:          # \emph{ideia}: a frase é traduzida sem o comando; depois o trecho traduzido é localizado e recebe o comando de volta
        def sub_fmt(m):
            fmts.append((m.group(1), m.group(2)))
            return m.group(2)
        prot = _FMT.sub(sub_fmt, prot)
    prot = (PROTEGE_LIVRE if livre else MATEMATICA).sub(lambda m: ' ' + guarda('ZM', m.group(0)) + ' ', prot)
    termos = glossario(de, para)
    if not melhorias:          # comportamento antigo (o do TexAnalyst): só o glossário original, protegendo tudo
        orig = GLOSSARIO if (de, para) == ('en', 'pt') else [(b, a) for a, b in GLOSSARIO]
        termos = sorted(set(orig), key=lambda x: -len(x[0]))
    if 'fr' in (de, para):
        termos = []          # o glossário é português <-> inglês
    for termo, alvo in termos:
        if melhorias and ((' ' not in termo and termo not in SIMPLES_PROTEGIDAS) or termo in ('if and only if', 'se e somente se', 'se, e somente se,')):
            continue
        padrao = re.compile(r'(?<![A-Za-zÀ-ÿ])' + re.escape(termo) + r'(?![A-Za-zÀ-ÿ])', re.I)

        def sub_g(m, alvo=alvo):
            t = alvo
            if m.group(0)[:1].isupper() and t[:1].islower() and not (melhorias and m.group(0).startswith(NOMES_PROPRIOS) and m.start() > 0):
                t = t[:1].upper() + t[1:]
            elif melhorias and m.group(0)[:1].islower() and t[:1].isupper() and not t.startswith(NOMES_PROPRIOS):
                t = t[:1].lower() + t[1:]          # "the proof of the lemma" não vira "a Demonstração do Lema"
            return guarda('ZG', t)
        prot = padrao.sub(sub_g, prot)
    prot = re.sub(r'\s+', ' ', prot).strip()
    if not prot:
        return txt
    with _lock:
        saida = _mt(_frases(prot), de, para, variante)
    saida = [(_arruma_pt(f) if para == 'pt' else f) for f in saida]
    if melhorias and para in ('pt', 'en') and de in ('pt', 'en'):
        saida = [_melhora(f, para) for f in saida]
    elif melhorias and para == 'en':
        saida = [_melhora(f, para) for f in saida]
    out = ' '.join(saida)
    if para == 'pt':
        out = _concorda(out, {k: v for k, v in mapa.items() if k.startswith('ZG')})
    faltando = [k for k in mapa if len(re.findall(r'\b' + k + r'\b', out)) != 1]
    for k, v in sorted(mapa.items(), key=lambda kv: -len(kv[0])):
        out = re.sub(r'\b' + k + r'\b', lambda m, v=v: v, out)
    if melhorias:
        out = _corrige_vocabulario(txt, out, de, para)
    if melhorias and para == 'pt':
        out = _predicativo(out)
    if melhorias and txt[:1].isupper() and out[:1].islower():
        out = out[:1].upper() + out[1:]
    for nome in NOMES_PROPRIOS:          # o tradutor às vezes põe o nome de matemático em minúscula ("séquences de cauchy"): volta como no original
        if re.search(r'(?<![A-Za-zÀ-ÿ])' + nome + r'(?![A-Za-zÀ-ÿ])', txt):
            out = re.sub(r'(?<![A-Za-zÀ-ÿ\\])' + nome + r'(?![A-Za-zÀ-ÿ])', nome, out, flags=re.I)
    for cmd, dentro in fmts:
        # um nome próprio sozinho em destaque não vai ao tradutor ("Cauchy" isolado virava "Choux")
        alvo = dentro if dentro.strip() in NOMES_PROPRIOS else _traduz_prosa(dentro, de, para, [], False, variante, melhorias)
        lugar = _acha_trecho(out, alvo)
        if lugar:
            a, b = lugar
            out = out[:a] + '\\' + cmd + '{' + out[a:b] + '}' + out[b:]
            continue
        com_aspas = _por_aspas(txt, cmd, dentro, out, de, para, variante, melhorias)
        if com_aspas:
            out = com_aspas
        else:
            aviso.append('não achei onde repor o destaque \\%s{%s}: confira a frase' % (cmd, alvo))
    if faltando:
        aviso.append('%d marcador(es) alterado(s) pelo tradutor: confira fórmulas, comandos e termos' % len(faltando))
    out = re.sub(r'\s+([,.;:])', r'\1', out)
    if re.search(r'\d\\%', txt):          # "25\%" continua colado ao número
        out = re.sub(r'(\d) +(?=\\%)', r'\1', out)
    out = re.sub(r' +~', '~', out)
    return re.sub(r'[ \t]+', ' ', out).strip()


_LINHA_COMANDO = re.compile(r'^\s*(?:(?:\\(?:begin|end|label|maketitle|tableofcontents|newpage|clearpage|bigskip|medskip|smallskip|noindent|centering|vspace|hspace|input|include|includegraphics|bibliography|bibliographystyle|usepackage|documentclass|newcommand|renewcommand|newtheorem|theoremstyle|section\*?\{\}|qedhere)\b[^\n]*)|%[^\n]*|\\item\s*)?\s*$')


def traduz_texto(texto, para, de=None, livre=False, variante=None, melhorias=True):
    """traduz um texto (prosa + $…$ + \\[…\\]) para 'pt' ou 'en'. livre=True: LaTeX do usuário (protege comandos e ambientes, mantém a quebra em parágrafos e
    as linhas que são só comandos). Devolve (texto, avisos)."""
    de = de or ('en' if para == 'pt' else 'pt')
    variante = variante or variante_padrao()
    if de == 'fr' and melhorias:
        texto = _pre_frances(texto)
    if {de, para} == {'fr', 'pt'}:          # em duas etapas, pelo inglês
        meio, av1 = traduz_texto(texto, 'en', de, livre, variante, melhorias and para != 'fr')
        saida, av2 = traduz_texto(meio, para, 'en', livre, variante, melhorias)
        return saida, ['francês ↔ português é feito em duas etapas, pelo inglês: revise com mais atenção'] + av1 + av2
    aviso = []
    destacadas = r'(\\\[.*?\\\]|\$\$.*?\$\$)'
    if livre:          # equações em ambiente também ficam inteiras; verbatim/tikz idem
        destacadas = r'(\\\[.*?\\\]|\$\$.*?\$\$|\\begin\{(?:equation|align|gather|multline|eqnarray|displaymath|flalign|alignat|verbatim|lstlisting|tikzpicture|tabular)\*?\}.*?\\end\{(?:equation|align|gather|multline|eqnarray|displaymath|flalign|alignat|verbatim|lstlisting|tikzpicture|tabular)\*?\}|\n[ \t]*\n)'
    out = []
    for p in re.split(destacadas, texto or '', flags=re.S):
        if not p:
            continue
        if not p.strip() or re.match(r'\\\[|\$\$|\\begin\{(?:equation|align|gather|multline|eqnarray|displaymath|flalign|alignat|verbatim|lstlisting|tikzpicture|tabular)', p):
            out.append(p)
            continue
        blocos = [p]
        if livre:          # linhas que são só comandos (\begin{…}, \label, comentários) não vão para o tradutor
            blocos, atual = [], []
            for linha in p.split('\n'):
                if linha.lstrip().startswith('\\item') and atual:          # cada item de lista é traduzido à parte (e continua na sua linha)
                    blocos.append('\n'.join(atual))
                    atual = []
                if _LINHA_COMANDO.match(linha) and linha.strip():
                    if atual:
                        blocos.append('\n'.join(atual))
                        atual = []
                    blocos.append('\x00' + linha)
                else:
                    atual.append(linha)
            if atual:
                blocos.append('\n'.join(atual))
        pedacos = []
        for b in blocos:
            if b.startswith('\x00'):
                pedacos.append(b[1:])
                continue
            if not re.search(r'[A-Za-zÀ-ÿ]{2}', MATEMATICA.sub(' ', b)):
                pedacos.append(b)
                continue
            lead = re.match(r'\s*', b).group(0)
            trail = re.search(r'\s*$', b).group(0)
            pedacos.append(lead + _traduz_prosa(b.strip(), de, para, aviso, livre, variante, melhorias) + trail)
        out.append('\n'.join(pedacos))
    return ''.join(out), aviso


EN_PAL = set('the of and that is are for with let then there exists such any all if be we assume suppose which has have not as on in to by this from where when satisfies holds'.split())
PT_PAL = set('o a os as de do da dos das que e é são para com seja sejam então existe tal qualquer todo toda se não como em no na nos nas por este esta isto onde quando satisfaz vale um uma'.split())


FR_PAL = set('le la les des du une un est sont et soit soient donc pour nous dans avec ce cette ces qui sur pas ne on par au aux si alors il elle tout toute chaque existe tel telle montrons notons où'.split())


def detectar(texto):
    """'en', 'pt', 'fr' ou '?'"""
    bruto = MATEMATICA.sub(' ', re.sub(r'\\[A-Za-z]+', ' ', texto or '')).lower()
    palavras = re.findall(r'[a-zà-ÿ]+', bruto)
    pontos = {'en': sum(1 for p in palavras if p in EN_PAL), 'pt': sum(1 for p in palavras if p in PT_PAL), 'fr': sum(1 for p in palavras if p in FR_PAL)}
    pontos['pt'] += 2 * len(re.findall(r'[ãõ]|ção\b|\bnão\b|\bé\b', bruto))
    pontos['fr'] += 2 * len(re.findall(r"\b[ldnsqj]'|\bétant\b|\bsoit\b|è|ê\w*s\b|\boù\b", bruto.replace('’', "'")))
    melhor = max(pontos, key=pontos.get)
    resto = max(v for k, v in pontos.items() if k != melhor)
    return melhor if pontos[melhor] >= 1 and pontos[melhor] > resto * 1.2 else '?'


def precisa_traduzir(texto, para):
    return detectar(texto) != para


# ------------------------------------------------------------------ documento inteiro
# comandos cujo argumento é texto para o leitor (o tradutor protege o comando com o argumento: sem isto, títulos e legendas ficariam sem tradução)
_ARG_TEXTO = re.compile(r'\\(?:part|chapter|section|subsection|subsubsection|paragraph|subparagraph|title|subtitle|caption|footnote|frametitle|framesubtitle)\*?\s*(?:\[[^\]\n]*\]\s*)?\{')
_TITULO_AMB = re.compile(r'(\\begin\{(?:theorem|lemma|proposition|corollary|definition|remark|example|proof|conjecture|claim|assumption|teorema|lema|proposicao|corolario|definicao|obs|observacao|exemplo|prova|demonstracao|frame|block|alertblock|exampleblock)\*?\})(\[|\{)')
_GUARDA = re.compile(r'\\begin\{(thebibliography|verbatim\*?|lstlisting|minted|tikzpicture|filecontents\*?|comment|algorithm|algorithmic)\}.*?\\end\{\1\}|\\verb\*?(\W).*?\2', re.S)
_NOMES_AMB = [('Teorema', 'Theorem', 'Théorème'), ('Lema', 'Lemma', 'Lemme'), ('Proposição', 'Proposition', 'Proposition'), ('Corolário', 'Corollary', 'Corollaire'), ('Definição', 'Definition', 'Définition'),
              ('Observação', 'Remark', 'Remarque'), ('Exemplo', 'Example', 'Exemple'), ('Demonstração', 'Proof', 'Démonstration'), ('Conjectura', 'Conjecture', 'Conjecture'), ('Afirmação', 'Claim', 'Affirmation'),
              ('Hipótese', 'Assumption', 'Hypothèse'), ('Notação', 'Notation', 'Notation'), ('Problema', 'Problem', 'Problème'), ('Exercício', 'Exercise', 'Exercice'), ('Fato', 'Fact', 'Fait'), ('Axioma', 'Axiom', 'Axiome'), ('Questão', 'Question', 'Question')]
_BABEL = {'pt': 'brazil', 'en': 'english', 'fr': 'french'}


def _fecha(s, i, abre, fecha):
    """índice do fecho que casa com s[i] (== abre); -1 se não houver"""
    n, k = 0, i
    while k < len(s):
        c = s[k]
        if c == '\\':
            k += 2
            continue
        if c == abre:
            n += 1
        elif c == fecha:
            n -= 1
            if not n:
                return k
        k += 1
    return -1


def _traduz_argumentos(tex, traduz, avisos, para_cada=None):
    """traduz o conteúdo dos argumentos de texto (títulos, legendas, rodapés, títulos de teoremas), sem tocar no comando"""
    achados = []
    for padrao, abre_no_fim in ((_ARG_TEXTO, True), (_TITULO_AMB, False)):
        for m in padrao.finditer(tex):
            i = m.end() - 1 if abre_no_fim else m.start(2)
            abre = tex[i]
            f = _fecha(tex, i, abre, '}' if abre == '{' else ']')
            ini_linha = tex.rfind('\n', 0, m.start()) + 1
            if f < 0 or re.search(r'(?<!\\)%', tex[ini_linha:m.start()]):          # comentário
                continue
            achados.append((i + 1, f))
    # de trás para a frente (as posições anteriores continuam valendo); um argumento dentro de outro (rodapé num título) é traduzido junto com o de fora
    achados.sort()
    soltos, fim = [], -1
    for a, b in achados:
        if a > fim:
            soltos.append((a, b))
            fim = b
    for a, b in reversed(soltos):
        dentro = tex[a:b]
        if re.search(r'[A-Za-zÀ-ÿ]{2}', MATEMATICA.sub(' ', re.sub(r'\\[A-Za-z]+(\{[^{}]*\})?', ' ', dentro))):
            tex = tex[:a] + traduz(dentro).replace('\n', ' ') + tex[b:]
        if para_cada:
            para_cada()
    return tex


def _ajusta_preambulo(pre, de, para, avisos):
    novo = _BABEL.get(para)
    velhos = {'brazil', 'brazilian', 'portuguese', 'portuges', 'portugues', 'english', 'american', 'british', 'french', 'francais'}

    def babel(m):
        ops = [o.strip() for o in m.group(1).split(',')]
        ops = [o for o in ops if o.lower() not in velhos] + [novo]
        return '\\usepackage[' + ','.join(ops) + ']{babel}'
    pre, n = re.subn(r'\\usepackage\[([^\]]*)\]\{babel\}', babel, pre)
    if not n:
        avisos.append('o preâmbulo não usa \\usepackage[...]{babel}: confira o idioma de nomes como “Sumário”, “Figura” e da hifenização')
    col = {'pt': 0, 'en': 1, 'fr': 2}

    def nome(m):
        atual = m.group(2).strip()
        for linha in _NOMES_AMB:
            if atual.lower() == linha[col[de]].lower():
                return m.group(1) + linha[col[para]] + '}'
        avisos.append('nome de ambiente não reconhecido no preâmbulo: “%s” (ficou como estava)' % atual)
        return m.group(0)
    return re.sub(r'(\\newtheorem\*?\{[^{}]*\}(?:\[[^\]]*\])?\{)([^{}]*)\}', nome, pre)


def _blocos(corpo, maximo=2500):
    """parte o corpo em pedaços nas linhas em branco, sem cortar um ambiente de equação ou parágrafo no meio"""
    partes = re.split(r'(\n[ \t]*\n)', corpo)
    blocos, atual, aberto = [], '', 0
    for p in partes:
        atual += p
        aberto += len(re.findall(r'\\begin\{(?:equation|align|gather|multline|eqnarray|displaymath|flalign|alignat|tabular)\*?\}', p)) - len(re.findall(r'\\end\{(?:equation|align|gather|multline|eqnarray|displaymath|flalign|alignat|tabular)\*?\}', p))
        if len(atual) >= maximo and aberto <= 0:
            blocos.append(atual)
            atual = ''
    if atual:
        blocos.append(atual)
    return blocos


_TABELA = re.compile(r'\\begin\{(tabular\*?|tabularx|longtable)\}')


def _corta_celulas(corpo):
    """parte o corpo de uma tabela em [texto de célula, separador, ...] nos & e \\ que não estão dentro de chaves, fórmulas ou ambientes internos"""
    partes, ini, i, chaves, mat, amb = [], 0, 0, 0, False, 0
    while i < len(corpo):
        c = corpo[i]
        if c == '\\':
            if corpo.startswith('\\\\', i) and not chaves and not mat and not amb:
                m = re.match(r'\\\\\*?(?:\s*\[[^\]\n]*\])?', corpo[i:])
                partes += [corpo[ini:i], m.group(0)]
                i += len(m.group(0))
                ini = i
                continue
            if corpo.startswith('\\begin{', i):
                amb += 1
            elif corpo.startswith('\\end{', i):
                amb -= 1
            elif corpo.startswith(('\\(', '\\['), i):
                mat = True
            elif corpo.startswith(('\\)', '\\]'), i):
                mat = False
            i += 2
            continue
        if c == '%':
            f = corpo.find('\n', i)
            i = len(corpo) if f < 0 else f
            continue
        if c == '{':
            chaves += 1
        elif c == '}':
            chaves -= 1
        elif c == '$':
            mat = not mat
        elif c == '&' and not chaves and not mat and not amb:
            partes += [corpo[ini:i], '&']
            ini = i + 1
        i += 1
    partes.append(corpo[ini:])
    return partes


_REGUAS = re.compile(r'^(?:\s|%[^\n]*\n|\\(?:hline|toprule|midrule|bottomrule|endhead|endfirsthead|endfoot|endlastfoot|noalign\{[^{}]*\}|(?:cline|cmidrule)(?:\([^)]*\))?\{[^{}]*\}|addlinespace(?:\[[^\]]*\])?|rowcolor(?:\[[^\]]*\])?\{[^{}]*\}))*')


def _traduz_celula(cel, traduz):
    antes = _REGUAS.match(cel).group(0)
    resto = cel[len(antes):]
    texto = resto.rstrip()
    depois = resto[len(texto):]
    if not texto:
        return cel
    m = re.match(r'(\\multi(?:column|row)\s*\{[^{}]*\}\s*\{[^{}]*\}\s*\{)(.*)\}$', texto, re.S)
    if m:
        return antes + m.group(1) + _traduz_celula(m.group(2), traduz) + '}' + depois
    inteiro = re.match(r'(\\(?:textbf|textit|emph|textsc|underline)\{)([^{}]*)\}$', texto)
    if inteiro:          # célula toda em negrito/itálico (cabeçalho): traduz o conteúdo
        return antes + inteiro.group(1) + _traduz_celula(inteiro.group(2), traduz) + '}' + depois
    if not re.search(r'[A-Za-zÀ-ÿ]{2}', re.sub(r'\\[A-Za-z]+(\{[^{}]*\})?', ' ', MATEMATICA.sub(' ', texto))):
        return cel          # só números, fórmulas ou comandos
    novo = traduz(texto).replace('\n', ' ')
    if not re.search(r'[.!?]$', texto):          # o tradutor gosta de acrescentar ponto final
        novo = re.sub(r'(?<![.])\.$', '', novo)
    if texto[:1].isupper() and novo[:1].islower():
        novo = novo[:1].upper() + novo[1:]
    elif texto[:1].islower() and novo[:1].isupper() and not novo[:2].isupper():
        novo = novo[:1].lower() + novo[1:]
    return antes + novo + depois


def _traduz_tabelas(corpo, traduz, guarda_texto, avisos):
    """traduz o texto das células de cada tabular/tabularx/longtable e guarda a tabela pronta (o tradutor geral não passa por ela de novo)"""
    saida, pos, quantas = [], 0, 0
    while True:
        m = _TABELA.search(corpo, pos)
        if not m:
            saida.append(corpo[pos:])
            break
        nome = m.group(1)
        marca = re.compile(r'\\(begin|end)\{' + re.escape(nome) + r'\}')
        nivel, fim = 0, None
        for x in marca.finditer(corpo, m.start()):
            nivel += 1 if x.group(1) == 'begin' else -1
            if not nivel:
                fim = x
                break
        if fim is None:
            saida.append(corpo[pos:])
            break
        i = m.end()          # pula os argumentos: [pos], {largura} (tabular*/tabularx) e {colunas}
        quantos = 2 if nome in ('tabular*', 'tabularx') else 1
        while i < fim.start():
            k = re.compile(r'\s*').match(corpo, i).end()
            if corpo[k:k + 1] == '[':
                f = _fecha(corpo, k, '[', ']')
            elif corpo[k:k + 1] == '{' and quantos:
                f = _fecha(corpo, k, '{', '}')
                quantos -= 1
            else:
                break
            if f < 0:
                break
            i = f + 1
            if not quantos:
                break
        interior = corpo[i:fim.start()]
        interior = _traduz_tabelas(interior, traduz, lambda s: s, avisos)          # tabela dentro de célula
        partes = _corta_celulas(interior)
        for k in range(0, len(partes), 2):
            if not _TABELA.search(partes[k]):
                partes[k] = _traduz_celula(partes[k], traduz)
        saida.append(corpo[pos:m.start()])
        saida.append(guarda_texto(corpo[m.start():i] + ''.join(partes) + corpo[fim.start():fim.end()]))
        pos = fim.end()
        quantas += 1
    if quantas:
        aviso = 'tabelas: o texto das células foi traduzido uma célula por vez, sem o contexto da linha: revise'
        if aviso not in avisos:
            avisos.append(aviso)
    return ''.join(saida)


def traduz_documento(texto, para, de=None, variante=None, andamento=None, parar=None):
    """arquivo .tex inteiro -> (tex traduzido, avisos). andamento(feito, total); parar() -> True cancela (InterruptedError).
    O preâmbulo só tem o idioma do babel, os nomes dos teoremas e o título ajustados; bibliografia, verbatim e TikZ ficam como estão."""
    original = texto.replace('\r\n', '\n')
    if de in (None, '', 'auto'):
        d = detectar(original)
        de = d if d in IDIOMAS and d != para else ('en' if para != 'en' else 'pt')
    if de == para:
        raise ValueError('o documento já parece estar no idioma de destino')
    ok, erro = disponivel(de, para)
    if not ok:
        raise ValueError(erro)
    avisos, guardados = [], []

    def traduz(t):
        if parar and parar():
            raise InterruptedError('cancelado')
        saida, av = traduz_texto(t, para, de, livre=True, variante=variante)
        avisos.extend(av)
        return saida

    def guarda(m):
        guardados.append(m.group(0))
        return '\\wtexguardado{%d}' % (len(guardados) - 1)
    protegido = _GUARDA.sub(guarda, original)
    m = re.search(r'\\begin\{document\}', protegido)
    if m:
        pre, resto = protegido[:m.end()], protegido[m.end():]
        f = resto.rfind('\\end{document}')
        corpo, cauda = (resto[:f], resto[f:]) if f >= 0 else (resto, '')
    else:
        pre, corpo, cauda = '', protegido, ''
    if pre:
        pre = _ajusta_preambulo(pre, de, para, avisos)
        pre = _traduz_argumentos(pre, traduz, avisos)
        if para == 'fr':
            avisos.append('francês: se a compilação reclamar que falta um arquivo (por exemplo scalefnt.sty), instale o pacote quando o WTeX oferecer')
    corpo = _traduz_argumentos(corpo, traduz, avisos)

    def guarda_pronto(s):          # as tabelas já traduzidas ficam fora da passagem geral
        guardados.append(s)
        return '\\wtexguardado{%d}' % (len(guardados) - 1)
    corpo = _traduz_tabelas(corpo, traduz, guarda_pronto, avisos)
    blocos = _blocos(corpo)
    saida = []
    for i, b in enumerate(blocos):
        if andamento:
            andamento(i, len(blocos))
        lead = re.match(r'\s*', b).group(0)
        trail = re.search(r'\s*$', b).group(0) if b.strip() else ''
        saida.append(lead + traduz(b.strip()) + trail if b.strip() else b)
    if andamento:
        andamento(len(blocos), len(blocos))
    final = pre + ''.join(saida) + cauda
    tudo = final + ''.join(guardados)
    faltando = [i for i in range(len(guardados)) if tudo.count('\\wtexguardado{%d}' % i) != 1]
    if faltando:
        raise RuntimeError('um trecho protegido (bibliografia, verbatim ou TikZ) se perdeu na tradução; nada foi gravado')
    for _ in range(3):          # um trecho guardado pode conter outro (verbatim dentro de uma tabela)
        final = re.sub(r'\\wtexguardado\{(\d+)\}', lambda m: guardados[int(m.group(1))], final)
    if '\\begin{thebibliography}' in original:
        avisos.append('a bibliografia ficou como estava (referências não se traduzem)')
    for amb in ('equation', 'align', 'theorem', 'lemma', 'proof', 'itemize', 'enumerate', 'definition'):
        for tag in ('\\begin{%s' % amb, '\\end{%s' % amb):
            if original.count(tag) != final.count(tag):
                avisos.append('atenção: o número de “%s}” mudou (%d → %d); confira o documento' % (tag, original.count(tag), final.count(tag)))
    return final, list(dict.fromkeys(avisos))


_trabalhos = {}


def documento_inicia(texto, para, de=None, variante=None):
    if len(texto) > 1_500_000:
        raise ValueError('documento grande demais')
    jid = '%x' % int(time.time() * 1000)
    j = _trabalhos[jid] = {'estado': 'rodando', 'feito': 0, 'total': 0, 'parar': False, 't0': time.time()}

    def roda():
        try:
            tex, avisos = traduz_documento(texto, para, de, variante, andamento=lambda f, t: j.update(feito=f, total=t), parar=lambda: j['parar'])
            j.update(estado='pronto', texto=tex.replace('\n', '\r\n') if '\r\n' in texto else tex, avisos=avisos, seg=round(time.time() - j['t0'], 1))
        except InterruptedError:
            j.update(estado='cancelado')
        except Exception as e:          # noqa: BLE001
            j.update(estado='erro', erro=str(e))
    threading.Thread(target=roda, daemon=True).start()
    return jid


# ------------------------------------------------------------------ instalação (só quando o usuário pede)
def _instala(variante):
    pares = {'pb': ('en_pb', 'pb_en'), 'pt': ('en_pt', 'pt_en'), 'fr': ('en_fr', 'fr_en')}[variante]
    destino = PASTA_TA if variante == 'pt' else PASTA
    try:
        destino.mkdir(parents=True, exist_ok=True)
        for k, par in enumerate(pares):
            _inst[variante] = {'msg': 'baixando %s…' % par, 'pct': k / 2}
            arq = destino / ('_%s.argosmodel' % par)
            req = urllib.request.Request(URL.format(par=par), headers={'User-Agent': 'WTeX'})
            with urllib.request.urlopen(req, timeout=60) as r, open(arq, 'wb') as f:
                total, feito = int(r.headers.get('Content-Length') or 0), 0
                while True:
                    bloco = r.read(1 << 20)
                    if not bloco:
                        break
                    f.write(bloco)
                    feito += len(bloco)
                    _inst[variante] = {'msg': 'baixando %s… %d MB' % (par, feito >> 20), 'pct': (k + (feito / total if total else 0)) / 2}
            alvo = destino / (par if variante != 'pt' else 'translate-%s-1_9' % par)
            with zipfile.ZipFile(arq) as z:
                if any(n.startswith('/') or '..' in n for n in z.namelist()):
                    raise ValueError('arquivo com caminhos inválidos')
                z.extractall(alvo)
            arq.unlink(missing_ok=True)
        _inst[variante] = {'msg': 'pronto', 'pct': 1.0, 'ok': True}
    except Exception as e:
        _inst[variante] = {'msg': 'falhou: %s' % e, 'pct': 0.0, 'erro': True}


def instalar(variante):
    if variante not in ('pb', 'pt', 'fr'):
        return False
    atual = _inst.get(variante) or {}
    if not (atual and not atual.get('ok') and not atual.get('erro')):
        threading.Thread(target=_instala, args=(variante,), daemon=True).start()
    return True


def estado():
    ok, erro = disponivel()
    return {'pronto': ok, 'erro': erro, 'padrao': variante_padrao(), 'instalando': dict(_inst),
            'modelos': {'pb': {'nome': 'Argos pt-BR (OPUS-MT)', 'instalado': instalado('pb'), 'mb': MB['pb']}, 'pt': {'nome': 'Argos português (do TexAnalyst)', 'instalado': instalado('pt'), 'mb': MB['pt']},
                        'fr': {'nome': 'Argos francês ⇄ inglês (OPUS-MT)', 'instalado': instalado('fr'), 'mb': MB['fr']}}}


def trata(met, caminho, corpo=None):
    """rotas /api/traducao/...: devolve (status, json)"""
    acao = caminho[len('/api/traducao/'):]
    if acao == 'estado':
        return 200, estado()
    if acao == 'dicionario' and met == 'POST':
        return 200, {'ok': True, 'itens': busca_dicionario((corpo or {}).get('q', ''))}
    if acao == 'documento' and met == 'POST':          # inicia a tradução do documento inteiro (em segundo plano)
        b = corpo or {}
        try:
            return 200, {'ok': True, 'id': documento_inicia(b.get('texto') or '', b.get('para') or 'en', b.get('de'), b.get('variante'))}
        except ValueError as e:
            return 200, {'ok': False, 'erro': str(e)}
    if acao in ('documento/estado', 'documento/cancelar') and met == 'POST':
        j = _trabalhos.get((corpo or {}).get('id', ''))
        if not j:
            return 200, {'ok': False, 'erro': 'trabalho não encontrado'}
        if acao.endswith('cancelar'):
            j['parar'] = True
        return 200, dict({k: v for k, v in j.items() if k not in ('parar', 't0')}, ok=True)
    if acao == 'instalar' and met == 'POST':
        return 200, dict(estado(), ok=instalar((corpo or {}).get('variante', '')))
    if acao == 'traduzir' and met == 'POST':
        b = corpo or {}
        texto = b.get('texto') or ''
        if len(texto) > 60000:
            return 200, {'ok': False, 'erro': 'Trecho grande demais (máximo de 60 mil caracteres por vez): selecione um pedaço menor.'}
        para = b.get('para') or 'en'
        de = b.get('de') or None
        if de in (None, '', 'auto'):
            d = detectar(texto)
            de = d if d in IDIOMAS and d != para else ('en' if para != 'en' else 'pt')
        iso = _termo_isolado(texto, de) if 'fr' not in (de, para) else None          # o dicionário é inglês <-> português
        if iso:
            return 200, {'ok': True, 'texto': iso[0], 'avisos': [], 'de': de, 'para': para, 'variante': 'dicionário', 'seg': 0.0, 'dicionario': iso[1], 'opcoes': iso[2]}
        ok, erro = disponivel(de, para)
        if not ok:
            return 200, {'ok': False, 'erro': erro}
        t0 = time.time()
        try:
            saida, avisos = traduz_texto(texto, para, de, livre=True, variante=b.get('variante') or None)
        except Exception as e:
            return 200, {'ok': False, 'erro': str(e)}
        return 200, {'ok': True, 'texto': saida, 'avisos': avisos, 'de': de, 'para': para, 'variante': b.get('variante') or variante_padrao(), 'seg': round(time.time() - t0, 2)}
    return 404, {'erro': 'rota desconhecida'}
