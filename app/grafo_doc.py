# -*- coding: utf-8 -*-
"""WTeX — conexões do documento: quem usa o quê, a partir da estrutura já lida pelo dossiê (ambientes, demonstrações, rótulos, seções)
e dos \\ref / \\eqref / \\cref do texto. Local e determinístico (sem IA).

Nós: definições, resultados e equações soltas (rotuladas fora de qualquer enunciado ou demonstração) que alguém cita.
Ligações (sempre "o que é usado → quem usa"):
  enunciado   o enunciado cita o outro nó
  prova       a demonstração cita o outro nó
  equacao     cita uma equação que mora dentro do outro nó (é assim que um \\eqref liga um teorema a outro)
  conta       entre equações: o parágrafo que apresenta a equação B cita a equação A (indício de que B sai de A; confira)
Nada é deduzido pelo significado das frases: sem \\ref/\\eqref não há ligação."""
import re

import ferramentas as F
import dossie

AMB_MAT = r'(equation|align|gather|multline|eqnarray|flalign|alignat)'
_REF = re.compile(r'\\(?:' + F.CMD_REF + r')\*?\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}')
_ROT = re.compile(r'\\label\s*\{([^}]*)\}')


def _refs(trecho):
    return [c.strip() for m in _REF.finditer(trecho) for c in m.group(1).split(',') if c.strip()]


def _nome_no(r):
    return r.get('numero') or r.get('tipo') or '?'


def monta(texto, caminho=None):
    """{'nos', 'ligacoes', 'avisos', 'ordem', 'ciclos', 'mermaid', 'tikz', 'resumo'}"""
    texto = texto.replace('\r\n', '\n')
    d = dossie.extrai(texto, caminho)
    sem = F.sem_comentarios(texto)
    nos, por_rot = [], {}
    blocos = []          # (início, fim, id do nó) de enunciados e demonstrações, em posições de linha
    contadores = {}
    for x in sorted(d['definicoes'] + d['resultados'], key=lambda r: r['linha']):
        especie = 'definicao' if x in d['definicoes'] else 'resultado'
        contadores[x['tipo']] = contadores.get(x['tipo'], 0) + 1
        no = {'id': 'n%d' % (len(nos) + 1), 'especie': especie, 'tipo': x['tipo'], 'nome': '%s %d' % (x['tipo'], contadores[x['tipo']]),
              'titulo': x.get('titulo') or ', '.join(x.get('termos') or [])[:60], 'rotulo': x['rotulo'], 'linha': x['linha'], 'secao': x.get('secao') or '',
              'enunciado': x['enunciado'], 'prova': (x.get('prova') or {}).get('texto') or '', 'linha_prova': (x.get('prova') or {}).get('linha') or 0,
              'precisa_prova': bool(x.get('precisa_prova'))}
        nos.append(no)
        if no['rotulo']:
            por_rot[no['rotulo']] = no['id']
    # equações: onde mora cada rótulo de equação
    inicio_linha = [0]
    for m in re.finditer('\n', sem):
        inicio_linha.append(m.end())
    faixa_no = []
    for no in nos:
        for trecho in (no['enunciado'], no['prova']):
            if trecho:
                p = texto.find(trecho)
                if p >= 0:
                    faixa_no.append((p, p + len(trecho), no['id']))
    dono = lambda pos: next((i for a, b, i in faixa_no if a <= pos < b), None)
    equacoes = {}
    for m in re.finditer(r'\\begin\{' + AMB_MAT + r'(\*?)\}.*?\\end\{\1\2\}', sem, re.S):
        for r in _ROT.finditer(m.group(0)):
            rot = r.group(1).strip()
            if rot in por_rot:
                continue
            corpo = re.sub(r'\\label\s*\{[^}]*\}', '', m.group(0))
            ant = max(sem.rfind('\n\n', 0, m.start()), sem.rfind('\\end{', 0, m.start()))          # o parágrafo que apresenta a equação
            equacoes[rot] = {'rotulo': rot, 'pos': m.start(), 'linha': F.linha_de(texto, m.start()), 'dono': dono(m.start()),
                             'tex': re.sub(r'\s+', ' ', re.sub(r'\\(?:begin|end)\{[^}]*\}', '', corpo)).strip()[:160],
                             'paragrafo': sem[max(0, ant):m.end()]}
    todos_rotulos = {r.group(1).strip() for r in _ROT.finditer(sem)}
    ligacoes, vistos = [], set()

    def liga(de, para, tipo, via='', linha=0):
        if de and para and de != para and (de, para, tipo, via) not in vistos:
            vistos.add((de, para, tipo, via))
            ligacoes.append({'de': de, 'para': para, 'tipo': tipo, 'via': via, 'linha': linha})

    soltas = {}

    def no_equacao(rot):
        """nó para uma equação que não está dentro de enunciado nem de demonstração (só se alguém a cita)"""
        if rot not in soltas:
            e = equacoes[rot]
            soltas[rot] = {'id': 'e%d' % (len(soltas) + 1), 'especie': 'equacao', 'tipo': 'Equação', 'nome': 'Equação', 'titulo': e['tex'], 'rotulo': rot, 'linha': e['linha'],
                           'secao': '', 'enunciado': e['tex'], 'prova': '', 'precisa_prova': False}
        return soltas[rot]['id']

    for no in list(nos):
        for onde, trecho, linha in (('enunciado', no['enunciado'], no['linha']), ('prova', no['prova'], no['linha_prova'])):
            for rot in _refs(F.sem_comentarios(trecho)):
                if rot in por_rot:
                    liga(por_rot[rot], no['id'], onde, rot, linha)
                elif rot in equacoes:
                    e = equacoes[rot]
                    if e['dono'] == no['id']:
                        continue          # conta interna do próprio resultado
                    liga(e['dono'] or no_equacao(rot), no['id'], 'equacao', rot, linha)
    # contas entre equações
    contas = []
    for rot, e in equacoes.items():
        for outro in dict.fromkeys(_refs(e['paragrafo'])):
            if outro in equacoes and outro != rot and equacoes[outro]['pos'] < e['pos']:
                contas.append({'de': outro, 'para': rot, 'linha': e['linha'], 'de_no': equacoes[outro]['dono'], 'para_no': e['dono']})
    for c in contas:          # no grafo, só entre equações soltas (as que moram em enunciados já aparecem pela ligação do nó)
        if not c['de_no'] and not c['para_no']:
            liga(no_equacao(c['de']), no_equacao(c['para']), 'conta', c['de'], c['linha'])
        elif c['de_no'] != c['para_no'] and not any(l['de'] == (c['de_no'] or no_equacao(c['de'])) and l['para'] == (c['para_no'] or no_equacao(c['para'])) for l in ligacoes):
            liga(c['de_no'] or no_equacao(c['de']), c['para_no'] or no_equacao(c['para']), 'conta', c['de'], c['linha'])
    nos += list(soltas.values())
    chave = {n['id']: n for n in nos}

    # ordem, ciclos (sem as contas, que são só indício), referências adiante
    dep = {n['id']: [] for n in nos}
    for l in ligacoes:
        if l['tipo'] != 'conta':
            dep[l['para']].append(l['de'])
    estado, ordem, ciclos = {}, [], []

    def visita(k, pilha):
        if estado.get(k) == 2:
            return
        if estado.get(k) == 1:
            ciclos.append(pilha[pilha.index(k):] + [k])
            return
        estado[k] = 1
        for x in dict.fromkeys(dep[k]):
            visita(x, pilha + [k])
        estado[k] = 2
        ordem.append(k)
    for n in sorted(nos, key=lambda n: n['linha']):
        visita(n['id'], [])
    usados = {l['de'] for l in ligacoes}
    ligados = usados | {l['para'] for l in ligacoes}
    nome = lambda i: chave[i]['nome'] + (' (%s)' % chave[i]['rotulo'] if chave[i]['rotulo'] else ' (linha %d)' % chave[i]['linha'])
    avisos = []
    for c in ciclos:
        avisos.append({'tipo': 'ciclo', 'nos': c, 'texto': 'Dependência circular: ' + ' → '.join(nome(i) for i in c)})
    for l in ligacoes:
        if l['tipo'] != 'conta' and chave[l['de']]['linha'] > chave[l['para']]['linha']:
            avisos.append({'tipo': 'adiante', 'nos': [l['de'], l['para']], 'texto': '%s usa %s, que só aparece depois (linha %d)' % (nome(l['para']), nome(l['de']), chave[l['de']]['linha'])})
    for n in nos:
        if n['especie'] == 'resultado' and n['id'] not in usados:
            avisos.append({'tipo': 'sem_uso', 'nos': [n['id']], 'texto': '%s não é citado por nenhum outro enunciado ou demonstração (pode ser um resultado final)' % nome(n['id'])})
        if n['especie'] == 'definicao' and n['id'] not in usados:
            avisos.append({'tipo': 'sem_uso', 'nos': [n['id']], 'texto': '%s não é citada por \\ref em nenhum lugar (o uso do termo sem \\ref não é detectado)' % nome(n['id'])})
        if n['precisa_prova'] and not n['prova']:
            avisos.append({'tipo': 'sem_prova', 'nos': [n['id']], 'texto': '%s está sem demonstração' % nome(n['id'])})
        if not n['rotulo']:
            avisos.append({'tipo': 'sem_rotulo', 'nos': [n['id']], 'texto': '%s não tem \\label: ninguém consegue citá-lo' % nome(n['id'])})
    faltam = sorted({r for r in _refs(sem) if r not in todos_rotulos})
    if faltam:
        avisos.append({'tipo': 'rotulo_inexistente', 'nos': [], 'texto': 'Referências a rótulos que não existem neste arquivo: ' + ', '.join(faltam[:20])})
    citadas = set(_refs(sem))
    nunca = [r for r in equacoes if r not in citadas]
    for n in nos:
        n.pop('prova', None)
        n['enunciado'] = n['enunciado'][:600]
    resumo = {'definicoes': sum(n['especie'] == 'definicao' for n in nos), 'resultados': sum(n['especie'] == 'resultado' for n in nos),
              'equacoes_soltas': len(soltas), 'ligacoes': len(ligacoes), 'por_equacao': sum(l['tipo'] == 'equacao' for l in ligacoes),
              'ciclos': len(ciclos), 'isolados': sum(n['id'] not in ligados for n in nos), 'equacoes_nunca_citadas': nunca}
    return {'nos': nos, 'ligacoes': ligacoes, 'avisos': avisos, 'ordem': ordem, 'ciclos': ciclos, 'contas': [{k: c[k] for k in ('de', 'para', 'linha')} for c in contas],
            'resumo': resumo, 'mermaid': mermaid(nos, ligacoes), 'tikz': tikz(nos, ligacoes), 'titulo': d['titulo']}


def camadas(nos, ligacoes):
    """posição em níveis: cada nó fica abaixo de tudo o que ele usa; devolve [[id, …] por nível], ordenados para cruzar pouco"""
    entra = {n['id']: [] for n in nos}
    for l in ligacoes:
        entra[l['para']].append(l['de'])
    nivel = {}

    def prof(k, pilha):
        if k in nivel:
            return nivel[k]
        if k in pilha:
            return 0
        v = max([prof(x, pilha | {k}) + 1 for x in entra[k]] or [0])
        nivel[k] = v
        return v
    for n in nos:
        prof(n['id'], frozenset())
    linhas = [[] for _ in range(max(nivel.values(), default=-1) + 1)]
    for n in sorted(nos, key=lambda n: n['linha']):
        linhas[nivel[n['id']]].append(n['id'])
    for _ in range(4):          # ordena pela média da posição dos vizinhos de cima
        for i in range(1, len(linhas)):
            pos = {k: j / max(1, len(linhas[a]) - 1) for a in range(i) for j, k in enumerate(linhas[a])}
            linhas[i].sort(key=lambda k: sum(pos.get(x, .5) for x in entra[k]) / max(1, len(entra[k])))
    return linhas


def _limpo(s):
    return re.sub(r'[\[\]{}()<>"|\\$#%&_^~]', ' ', s).strip()


def mermaid(nos, ligacoes):
    L = ['flowchart TD']
    for n in nos:
        rot = _limpo(n['nome'] + (' — ' + n['rotulo'].replace(':', ' ') if n['rotulo'] else ''))
        forma = ('(["%s"])' if n['especie'] == 'definicao' else '{{"%s"}}' if n['especie'] == 'equacao' else '["%s"]')
        L.append('  %s%s' % (n['id'], forma % rot))
    juntas = {}
    for l in ligacoes:
        juntas.setdefault((l['de'], l['para']), []).append(l)
    for (a, b), ls in juntas.items():
        eq = [x['via'] for x in ls if x['tipo'] == 'equacao']
        seta = '-.->' if all(x['tipo'] in ('conta', 'enunciado') for x in ls) else '-->'
        L.append('  %s %s%s %s' % (a, seta, ('|%s|' % _limpo(', '.join(eq)).replace(':', ' ')) if eq else '', b))
    return '\n'.join(L) + '\n'


def _tex(s):
    return re.sub(r'([#%&_{}$])', r'\\\1', s.replace('\\', ' ').replace('^', ' ').replace('~', ' '))


def tikz(nos, ligacoes):
    """figura TikZ pronta para colar (\\usepackage{tikz} e \\usetikzlibrary{arrows.meta})"""
    linhas = camadas(nos, ligacoes)
    chave = {n['id']: n for n in nos}
    larg = max((len(x) for x in linhas), default=1)
    passo = min(4.2, max(3.1, 15.0 / max(1, larg)))
    L = [r'% precisa de \usepackage{tikz} e \usetikzlibrary{arrows.meta}',
         r'\begin{tikzpicture}[>={Stealth[length=2mm]}, no/.style={draw, rounded corners=2pt, align=center, font=\footnotesize, text width=2.6cm, inner sep=3pt},',
         r'  definicao/.style={no, fill=blue!8}, resultado/.style={no, fill=black!4}, equacao/.style={no, dashed}]']
    for i, linha in enumerate(linhas):
        for j, k in enumerate(linha):
            n = chave[k]
            x = (j - (len(linha) - 1) / 2) * passo
            texto = _tex(n['nome']) + (r'\\{\scriptsize\ttfamily %s}' % _tex(n['rotulo']) if n['rotulo'] else '')
            L.append(r'\node[%s] (%s) at (%.2f,%.2f) {%s};' % (n['especie'], k, x, -i * 2.0, texto))
    feitas = set()
    for l in ligacoes:
        if (l['de'], l['para']) in feitas:
            continue
        feitas.add((l['de'], l['para']))
        mesmo = all(x['tipo'] in ('conta', 'enunciado') for x in ligacoes if (x['de'], x['para']) == (l['de'], l['para']))
        L.append(r'\draw[->%s] (%s) -- (%s);' % (', densely dashed' if mesmo else '', l['de'], l['para']))
    L.append(r'\end{tikzpicture}')
    return '\n'.join(L) + '\n'


def _nota_do_no(n, nomes=None):
    """texto do cartão no diagrama do TexAnalyst (ele desenha $…$ com KaTeX)"""
    corpo = n.get('enunciado') or ''
    nomes = nomes or {}          # “Definição~\ref{def:x}” vira o número do item (o cartão não resolve referências)
    corpo = re.sub(r'(?:\b[A-ZÀ-Ý]\w+~)?\\(?:eq|auto|c|C)?ref\*?\{([^}]*)\}', lambda m: nomes.get(m.group(1).strip(), '[' + m.group(1).strip() + ']'), corpo)
    corpo = re.sub(r'\\label\s*\{[^}]*\}', '', corpo)
    corpo = re.sub(r'\\begin\{(equation|align|gather|multline)\*?\}', '$$', corpo)
    corpo = re.sub(r'\\end\{(equation|align|gather|multline)\*?\}', '$$', corpo)
    corpo = re.sub(r'\\(?:emph|textit|textbf)\{([^{}]*)\}', r'\1', corpo)
    if n['especie'] == 'equacao' and '$' not in corpo:
        corpo = '$%s$' % corpo
    corpo = re.sub(r'[ \t]*\n[ \t]*', ' ', corpo).strip()
    cab = n['nome'] + (' [%s]' % n['rotulo'] if n['rotulo'] else '') + ((' — ' + n['titulo']) if n['especie'] != 'equacao' and n.get('titulo') else '')
    return cab + '\n' + (corpo[:420] + ('…' if len(corpo) > 420 else ''))


def diagrama(g):
    """o grafo no formato dos diagramas do TexAnalyst: um cartão de nota por item; a seta significa “a origem USA o destino” (o padrão de lá),
    por isso aponta de quem usa para o que é usado. À esquerda fica o que não depende de nada."""
    ordem = g.get('camadas') or camadas(g['nos'], g['ligacoes'])
    pos = {}
    for coluna, nivel in enumerate(ordem):
        for linha, k in enumerate(nivel):
            pos[k] = (coluna * 380, linha * 190)
    nomes = {n['rotulo']: (n['nome'] if n['especie'] != 'equacao' else '(%s)' % n['rotulo']) for n in g['nos'] if n['rotulo']}
    nos = [{'id': n['id'], 'x': pos[n['id']][0], 'y': pos[n['id']][1], 'nota': _nota_do_no(n, nomes)} for n in g['nos']]
    juntas = {}
    for l in g['ligacoes']:
        juntas.setdefault((l['para'], l['de']), []).append(l)          # (quem usa, o que é usado)
    arestas = []
    for (a, b), ls in juntas.items():
        eqs = sorted({x['via'] for x in ls if x['tipo'] == 'equacao'})
        so_conta = all(x['tipo'] == 'conta' for x in ls)
        arestas.append({'id': 'a%d' % (len(arestas) + 1), 'de': a, 'para': b, 'tipo': 'relacionado' if so_conta else 'usa',
                        'rotulo': ('pela ' + ', '.join(eqs)) if eqs else ('conta (indício)' if so_conta else '')})
    return {'nos': nos, 'arestas': arestas, 'vista': {'x': 40, 'y': 40, 'k': 0.8}, 'cont': {'n': len(nos), 'a': len(arestas)}, 'formato': 'orto', 'empilhar': True}


def dados(texto, caminho=None, raiz_fn=None):
    """para a tela: segue os \\input quando o arquivo está em disco e acrescenta a posição em níveis"""
    usado = texto.replace('\r\n', '\n')
    expandido = False
    if caminho:
        try:
            from pathlib import Path
            import ferr_extra
            raiz = raiz_fn(caminho, usado) if raiz_fn else None
            exp, mapa = ferr_extra.expande(str(raiz or Path(caminho)), None, {str(Path(caminho).resolve()): usado})
            if len(mapa) != usado.count('\n') + 1 or raiz:
                usado, expandido = exp, True
        except Exception:
            pass
    g = monta(usado, caminho)
    g['camadas'] = camadas(g['nos'], g['ligacoes'])
    g['expandido'] = expandido          # com \input, os números de linha são do projeto juntado, não do arquivo aberto
    return g
