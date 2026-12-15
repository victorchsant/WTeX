# -*- coding: utf-8 -*-
"""Modo híbrido: o que é só conta fica com o SymPy (conferir.py) e não gasta IA nem Lean.

CRITÉRIO (de propósito rigoroso: um "conferido" falso é pior que gastar uma chamada de IA)
Um trecho é CONTA PURA quando TUDO o que ele afirma foi decidido pelo SymPy:
  1. há pelo menos um passo de conta;
  2. toda relação escrita virou um passo (nada ficou de fora: depois de \\quad, cadeia sem começo, texto dentro da fórmula…);
  3. não há símbolos de lógica, conjuntos ou setas (⇒, ∃, ∀, ∈, →…), referências nem citações;
  4. fora das fórmulas só há palavras de ligação ("temos", "logo", "para"…): qualquer argumento em palavras fica para a IA;
  5. condições (x>0) e definições (f(x) = …) vêm anunciadas como hipótese ("para", "seja", "onde"…), nunca como conclusão;
  6. nenhuma equação vem como condição ("se $x=1$ então", "para $x^2=4$", "onde $a+b=0$");
  7. cada passo é provado SIMBOLICAMENTE (inclusive integrais, somas e limites que o SymPy calcula exatamente), ou tem um
     contraexemplo. Passo só testado em números (desigualdades, o que o SymPy não fechou) NÃO conta: teste não é prova.
As variáveis são tratadas como reais QUAISQUER (a não ser que o documento declare "% conferir: positivas"): assim uma identidade
que só vale para positivos não passa como provada.

decisao:  'sympy'       conta pura, tudo provado           -> dispensa IA e Lean
          'sympy-erro'  conta pura, com contraexemplo      -> o erro já está achado: dispensa a IA
          'misto'       há contas, mas não só contas       -> vai para a IA/Lean (os passos já provados são informados)
          'fora'        não há conta que o SymPy confira   -> vai para a IA/Lean"""
import re
from collections import OrderedDict

_MEMORIA = OrderedDict()          # a tela pede a prévia e logo depois o envio: o mesmo trecho não é conferido duas vezes

# ---------------------------------------------------------------- vocabulário
_HIPOTESE = set('para pra se seja sejam sendo com onde quando dado dada dados dadas defina definimos definindo considere consideremos tome tomemos ponha pondo denote denotemos escreva '
                'for let where define given with put set pour soit soient où'.split())
_CONCLUSAO = set('logo então entao portanto assim donde daí dai temos vale valem obtemos obtém obtem segue resulta concluímos concluimos so thus hence then therefore get obtain have holds donc alors'.split())
_CONDICIONAL = set('se if quando when supondo suponha si'.split())          # antes de uma EQUAÇÃO: é condição, não afirmação
_LIGACAO = set('''e a o as os um uma de do da dos das em no na que como é-se tem-se obtém-se obtem-se segue-se
temos logo portanto assim então entao daí dai donde vale valem obtemos obtém obtem segue resulta concluímos concluimos
calculando calculo cálculo calculamos simplificando simplificamos expandindo expandimos fatorando desenvolvendo substituindo somando subtraindo multiplicando dividindo agrupando reorganizando reescrevendo derivando
direto diretamente conta contas note observe notar também além disso finalmente enfim primeiro depois agora disto isto isso
para pra todo todos toda todas qualquer cada com onde se seja sejam sendo quando dado dada dados dadas defina definimos definindo considere consideremos tome tomemos ponha pondo denote denotemos escreva
real reais número números numero numeros inteiro inteiros natural naturais variável variáveis
we have so thus hence therefore then and where for all every any let be get obtain it follows that compute computing expanding simplifying substituting adding subtracting multiplying dividing factoring
note the of a an with given define real numbers number integer integers natural indeed now finally
on donc alors ainsi et où pour tout soit soient avec réel réels entier entiers calculant'''.split())
_HIPOTESE_TEX = re.compile(r'^\s*[A-Za-z\\][\w\\]*(?:\s*,\s*[A-Za-z\\][\w\\]*)*\s*\\in\s*\\mathbb\s*\{?[NZQR]\}?(?:\s*\^\s*\{?[+*]\}?)?\s*[.,]?\s*$')
_LOGICA = re.compile(r'\\(?:Rightarrow|implies|impliedby|iff|Leftrightarrow|Leftarrow|Longrightarrow|Longleftrightarrow|exists|nexists|forall|notin|in(?![a-z])|ni(?![a-z])|subset\w*|supset\w*|to(?![a-z])|rightarrow|longrightarrow|leftarrow|'
                     r'mapsto|hookrightarrow|rightharpoonup|nearrow|searrow|downarrow|uparrow|sim(?![a-z])|simeq|cong|perp|parallel|propto|ll(?![a-z])|gg(?![a-z])|neg|land|lor|wedge|vee|vdash|models|mid(?![a-z])|colon|equiv|approx|neq|ne(?![a-z])|not)')
_RELACAO = re.compile(r'\\(?:leqslant|geqslant|leq|geq|le|ge|neq|ne|approx|equiv)(?![A-Za-z])|<=|>=|=|<|>')
_FUNC_EM_TEXTO = re.compile(r'\s*(?:sen|tg|senh|tgh|cotg|cossec|cosec|arcsen|arctg|arccotg|ln|log|exp|sin|cos|tan)\s*')


def _sem_comentarios(t):
    return re.sub(r'(?<!\\)((?:\\\\)*)%[^\n]*', r'\1', t)


def _fim_grupo(s, i):
    d = 0
    j = i
    while j < len(s):
        if s[j] == '\\':
            j += 2
            continue
        if s[j] == '{':
            d += 1
        elif s[j] == '}':
            d -= 1
            if d == 0:
                return j + 1
        j += 1
    return len(s)


def _sem_indices(s):
    """tira _{…}, ^{…}, _x e ^x: o '=' e o '\\to' de somatórios e limites não são afirmações"""
    out, i = [], 0
    while i < len(s):
        c = s[i]
        if c == '\\':
            out.append(s[i:i + 2])
            i += 2
            continue
        if c in '_^':
            j = i + 1
            while j < len(s) and s[j] == ' ':
                j += 1
            if j < len(s) and s[j] == '{':
                i = _fim_grupo(s, j)
            else:
                m = re.match(r'\\[A-Za-z]+|.', s[j:], re.S)
                i = j + (m.end() if m else 0)
            out.append(' ')
            continue
        out.append(c)
        i += 1
    return ''.join(out)


def _texto_da_formula(corpo):
    """(fórmula sem os \\text{…}, palavras que estavam neles)"""
    palavras = []

    def tira(m):
        if _FUNC_EM_TEXTO.fullmatch(m.group(1)):
            return m.group(0)
        palavras.append(m.group(1))
        return ' '
    s = re.sub(r'\\(?:text|textrm|textit|mbox|intertext|shortintertext)\s*\{((?:[^{}]|\{[^{}]*\})*)\}', tira, corpo)
    return s, ' '.join(palavras)


def _perde_com_quad(s):
    """conferir.py ignora o que vem depois de \\quad; se ali há mais conta, ela ficaria sem conferência"""
    for linha in re.split(r'\\\\|&', s):
        linha = re.sub(r'^\s*(?:\\q?quad\s*)+', '', linha)
        m = re.search(r'\\q?quad(?![A-Za-z])', linha)
        if m and re.search(r'[A-Za-z0-9=<>+\-]', re.sub(r'\\(?:q?quad|label\{[^}]*\}|nonumber|notag)', '', linha[m.end():])):
            return True
    return False


def _palavras(t):
    return [p.lower() for p in re.findall(r'[A-Za-zÀ-ÖØ-öø-ÿ]+(?:-se)?', t)]


def _limpa_prosa(t):
    t = re.sub(r'\\(?:label|vspace|hspace)\*?\s*\{[^}]*\}', ' ', t)
    t = re.sub(r'\\begin\{[A-Za-z]+\*?\}(?:\s*\[[^\]]*\])?(?:\{\d+\})?|\\end\{[A-Za-z]+\*?\}', ' ', t)
    t = re.sub(r'\\(?:qed|qedhere|square|blacksquare|noindent|medskip|smallskip|bigskip|par|item|newline|linebreak)(?![A-Za-z])', ' ', t)
    t = re.sub(r'\\(?:textbf|textit|emph|textsc|underline)\s*\{', ' {', t)
    t = re.sub(r'\$\$|\$|\\\[|\\\]|\\\(|\\\)', ' ', t)
    return re.sub(r'\\\\|~|\\[,;:! ]', ' ', t)


def _veio_como_hipotese(lacuna, anterior_hip, palavra_ant):
    """as palavras antes da fórmula a anunciam como hipótese/definição? -> (sim, palavra que anunciou)"""
    ps = _palavras(re.sub(r'\\[A-Za-z]+', ' ', _limpa_prosa(lacuna)))
    for p in reversed(ps):
        if p in _HIPOTESE:
            return True, p
        if p in _CONCLUSAO:
            return False, p
    segue = anterior_hip and all(p in ('e', 'and', 'et') for p in ps)          # "se $x>0$ e $y=1$": o "se" vale para as duas
    # só vírgula ("para todo $x$, $…$"): a segunda pode ser a afirmação; com "e" (ou depois de "se") ela continua sendo condição
    return segue, (palavra_ant if segue and (ps or palavra_ant in _CONDICIONAL) else '')


def _rel_tex(r):
    return {'<=': r'\le', '>=': r'\ge', '!=': r'\ne', '~': r'\approx', '==': r'\equiv'}.get(r, r)


def analisa(texto, contexto='', orcamento=20):
    """-> {'decisao', 'dispensa', 'motivos': [], 'passos': [...], 'resumo': {'provados','errados','so_numericos','nao'}, 'relatorio'}
    contexto: preâmbulo (ou o documento inteiro), de onde saem as macros e a linha "% conferir: positivas"; nada dele é conferido"""
    vazio = {'decisao': 'fora', 'dispensa': False, 'motivos': [], 'passos': [], 'resumo': {'provados': 0, 'errados': 0, 'so_numericos': 0, 'nao': 0}, 'relatorio': '', 'dominio': 'reais'}
    try:
        import conferir as C
    except Exception as e:  # noqa: BLE001
        return dict(vazio, motivos=['O SymPy não está disponível (%s).' % e])
    texto = (texto or '').replace('\r\n', '\n')
    chave = (texto, contexto or '')
    if chave in _MEMORIA:
        return _MEMORIA[chave]
    texto = _sem_comentarios_mantendo_diretivas(texto)
    dom = C.le_hipoteses((contexto or '') + '\n' + texto)[1] or 'reais'
    try:
        r = C.conferir(texto, inline=True, dominio=dom, orcamento=orcamento, macros_de=contexto)
        formulas = C.acha_cadeias(texto, None, None, True)
    except Exception as e:  # noqa: BLE001
        return dict(vazio, motivos=['O conferidor falhou (%s).' % type(e).__name__])

    motivos = []

    def nao_e_so_conta(m):
        if m not in motivos:
            motivos.append(m)
    por_off = {c['off']: c for c in r['cadeias']}
    condicoes = {c['off'] for c in r['condicoes']}
    passos, prosa, fim_ant, hip_ant, palavra = [], [], 0, False, ''
    for l0, _nome, corpo, off in sorted(formulas, key=lambda x: x[3]):
        lacuna = texto[fim_ant:off]
        prosa.append(lacuna)
        fim_ant = off + len(corpo)
        hip, palavra = _veio_como_hipotese(_sem_comentarios(lacuna), hip_ant, palavra)
        hip_ant = hip
        limpo, ditas = _texto_da_formula(_sem_comentarios(corpo))
        prosa.append(' ' + ditas + ' ')
        limpo = re.sub(r'\\(?:label|tag\*?)\s*\{[^}]*\}|\\(?:notag|nonumber)', ' ', limpo)
        sem_ind = _sem_indices(limpo)
        trecho = ' '.join(corpo.split())[:80]
        if _HIPOTESE_TEX.match(sem_ind) and hip:
            continue
        if _LOGICA.search(sem_ind):
            nao_e_so_conta('há símbolo de lógica, conjunto, seta ou relação que o SymPy não prova: $%s$' % trecho)
        relacoes = len(_RELACAO.findall(sem_ind))
        if off in condicoes:
            if not hip:
                nao_e_so_conta('a condição $%s$ aparece como afirmação (não como hipótese)' % trecho)
            continue
        cadeia = por_off.get(off)
        if not cadeia:
            if relacoes:
                nao_e_so_conta('relação que não virou conta conferível: $%s$' % trecho)
            continue
        if relacoes != len(cadeia['passos']):
            nao_e_so_conta('parte de uma fórmula ficaria sem conferência (linha %d)' % l0)
        if _perde_com_quad(limpo):
            nao_e_so_conta('há conta depois de \\quad, que o conferidor não lê (linha %d)' % l0)
        conta = any(not (p['estado'] == 'nao' and p.get('msg', '').startswith('definição ou hipótese')) for p in cadeia['passos'])
        if hip and palavra and conta:          # "para $x^2=4$", "onde $a+b=0$", "se $x=1$": é condição, não uma afirmação a provar
            nao_e_so_conta('uma equação vem como condição (“%s …”, linha %d): o SymPy não usa condições desse tipo' % (palavra, l0))
        for p in cadeia['passos']:
            q = dict(p)
            if q['estado'] == 'nao' and q.get('msg', '').startswith('definição ou hipótese'):
                if not hip:
                    nao_e_so_conta('$%s %s %s$ pode ser uma conclusão, e o conferidor a lê como definição (linha %d)' % (q['esq_tex'], _rel_tex(q['rel']), q['dir_tex'], q['linha']))
                continue
            passos.append(q)
    prosa.append(texto[fim_ant:])

    corrida = _limpa_prosa(_sem_comentarios(' '.join(prosa)))
    comandos = sorted(set(re.findall(r'\\[A-Za-z]+', corrida)))
    if comandos:
        nao_e_so_conta('o texto usa %s (referência, citação ou comando que não é conta)' % ', '.join(comandos[:5]))
    estranhas = []
    for p in _palavras(re.sub(r'\\[A-Za-z]+(\s*\{[^}]*\})?', ' ', corrida)):
        if p not in _LIGACAO and p not in estranhas:
            estranhas.append(p)
    if estranhas:
        nao_e_so_conta('há argumento em palavras: “%s”' % '”, “'.join(estranhas[:6]))

    res = {'provados': 0, 'errados': 0, 'so_numericos': 0, 'nao': 0}
    for p in passos:
        if p['estado'] == 'ok':
            res['provados' if p.get('prova') == 'simbólica' else 'so_numericos'] += 1
        elif p['estado'] == 'erro':
            res['errados'] += 1
        else:
            res['nao'] += 1
    if res['so_numericos']:
        nao_e_so_conta('%d passo(s) só testado(s) em números (desigualdade, integral ou simplificação que o SymPy não fechou): teste não é prova' % res['so_numericos'])
    if res['nao']:
        nao_e_so_conta('%d passo(s) que o SymPy não sabe conferir' % res['nao'])
    if r.get('parcial'):
        nao_e_so_conta('a conferência passou do tempo e ficou incompleta')

    if not passos:
        decisao = 'fora'
        motivos = motivos or ['não há conta que o SymPy confira']
    elif motivos:
        decisao = 'misto'
    else:
        decisao = 'sympy-erro' if res['errados'] else 'sympy'
    saida = {'decisao': decisao, 'dispensa': decisao in ('sympy', 'sympy-erro'), 'motivos': motivos, 'passos': passos, 'resumo': res, 'dominio': dom}
    saida['relatorio'] = relatorio(saida)
    if not r.get('parcial'):          # resultado incompleto por falta de tempo não é guardado
        _MEMORIA[chave] = saida
        while len(_MEMORIA) > 16:
            _MEMORIA.popitem(last=False)
    return saida


def _sem_comentarios_mantendo_diretivas(t):
    """comentários não são conta nem texto, mas as linhas "% conferir: …" valem; mantém as quebras de linha"""
    return '\n'.join(l if re.match(r'\s*%\s*conferir\s*:', l) else _sem_comentarios(l) for l in t.split('\n'))


def _passo_txt(p):
    base = 'linha %d do trecho: $%s %s %s$' % (p['linha'], p['esq_tex'], _rel_tex(p['rel']), p['dir_tex'])
    if p['estado'] == 'ok':
        return ('✓ ' if p.get('prova') == 'simbólica' else '≈ ') + base + (' — provado simbolicamente' if p.get('prova') == 'simbólica' else ' — passou em testes numéricos (não é prova)')
    if p['estado'] == 'erro':
        extra = (' — ' + p['sugestao']) if p.get('sugestao') else ''
        return '✖ ' + base + ' — ' + p.get('msg', 'não vale') + extra
    return '? ' + base + ' — ' + p.get('msg', 'não conferido')


def relatorio(a):
    cab = {'sympy': '**Conta pura, conferida só com o SymPy** (sem IA e sem Lean): todos os passos foram provados simbolicamente.',
           'sympy-erro': '**Conta pura, conferida só com o SymPy** (sem IA e sem Lean): há passo(s) com contraexemplo. Se falta uma hipótese no texto, escreva-a e confira de novo.',
           'misto': '**Não é só conta:** o SymPy conferiu o que pôde, e o resto precisa da IA ou do Lean.',
           'fora': '**O SymPy não tem o que decidir aqui.**'}[a['decisao']]
    linhas = [cab] + [_passo_txt(p) for p in a['passos'][:60]]
    if a['motivos'] and not a['dispensa']:
        linhas += ['', 'Por que não bastou o SymPy:'] + ['- ' + m for m in a['motivos'][:8]]
    if a['passos']:
        linhas += ['', 'Variáveis tratadas como %s; as identidades valem onde os dois lados estão definidos. A leitura do LaTeX é a do conferidor do WTeX.' % ('reais quaisquer' if a['dominio'] == 'reais' else 'reais positivos (declarado no documento)')]
    return '\n'.join(linhas)


def resumo_para_ia(a):
    """o que dizer à IA num trecho misto, para ela não refazer o que já está provado"""
    ok = [p for p in a['passos'] if p['estado'] == 'ok' and p.get('prova') == 'simbólica']
    ruins = [p for p in a['passos'] if p['estado'] == 'erro']
    if not ok and not ruins:
        return ''
    t = ['Conferência automática já feita com o SymPy:']
    if ok:
        t.append('Passos de conta PROVADOS simbolicamente (não precisa refazer; verifique só se são usados corretamente no argumento):')
        t += ['- $%s %s %s$' % (p['esq_tex'], _rel_tex(p['rel']), p['dir_tex']) for p in ok[:30]]
    if ruins:
        t.append('Passos com contraexemplo numérico (confirme se é erro ou se falta uma hipótese):')
        t += ['- $%s %s %s$ (%s)' % (p['esq_tex'], _rel_tex(p['rel']), p['dir_tex'], p.get('msg', '')) for p in ruins[:15]]
    return '\n'.join(t)
