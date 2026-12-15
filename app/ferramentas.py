"""WTeX — ferramentas em Python para quem escreve em LaTeX (etapa 1 do plano):
  revisar(texto, caminho)      referências/citações/rótulos/figuras/.bib, estatísticas por seção, mapa de teoremas, notação e estilo
  calcular(tex, op, ...)       simplificar, expandir, fatorar, derivar, integrar, série, resolver, limite, valor numérico (SymPy), devolvendo LaTeX
  grafico(exprs, ...)          gráfico de f(x): código pgfplots (sem dependências) e figura PNG/PDF (matplotlib)
  tabela_de_dados(...)         CSV/Excel -> tabular (booktabs)
  bib_de_doi(doi) / bib_de_arxiv(id) / anexa_bib(...)   entrada BibTeX por DOI ou arXiv (precisa de internet)
Tudo roda no computador; só as buscas de DOI/arXiv usam a internet (envia apenas o DOI ou o identificador)."""
import base64
import csv
import io
import os
import re
import urllib.parse
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path


# ====================================================================== utilidades
def sem_comentarios(t):
    """troca os comentários por espaços (mantém posições e linhas)"""
    return re.sub(r'(?<!\\)%[^\n]*', lambda m: ' ' * len(m.group(0)), t)


def linha_de(t, pos):
    return t.count('\n', 0, pos) + 1


def _grupo(t, i):
    """texto do {…} que abre em t[i] e índice depois dele, ou (None, i)"""
    if i >= len(t) or t[i] != '{':
        return None, i
    d = 0
    for j in range(i, len(t)):
        if t[j] == '\\':
            continue
        if t[j] == '{' and t[j - 1] != '\\':
            d += 1
        elif t[j] == '}' and t[j - 1] != '\\':
            d -= 1
            if d == 0:
                return t[i + 1:j], j + 1
    return None, i


# ====================================================================== .bib
OBRIGATORIOS = {
    'article': [('author',), ('title',), ('journal', 'journaltitle'), ('year', 'date')],
    'book': [('author', 'editor'), ('title',), ('publisher',), ('year', 'date')],
    'inproceedings': [('author',), ('title',), ('booktitle',), ('year', 'date')],
    'incollection': [('author',), ('title',), ('booktitle',), ('publisher',), ('year', 'date')],
    'phdthesis': [('author',), ('title',), ('school', 'institution'), ('year', 'date')],
    'mastersthesis': [('author',), ('title',), ('school', 'institution'), ('year', 'date')],
    'techreport': [('author',), ('title',), ('institution',), ('year', 'date')],
    'unpublished': [('author',), ('title',), ('note',)],
    'misc': [('title',)],
}


def le_bib(texto):
    """[{tipo, chave, campos:{nome: valor}, linha}] de um arquivo .bib"""
    entradas = []
    for m in re.finditer(r'@(\w+)\s*([{(])', texto):
        tipo = m.group(1).lower()
        if tipo in ('comment', 'preamble', 'string'):
            continue
        ini = m.end() - 1
        fim = _grupo(texto, ini)[1] if m.group(2) == '{' else texto.find(')', ini) + 1
        corpo = texto[ini + 1:fim - 1]
        ch = re.match(r'\s*([^,\s]+)\s*,', corpo)
        if not ch:
            continue
        resto = corpo[ch.end():]; campos = {}; k = 0
        while k < len(resto):
            mf = re.compile(r'\s*([A-Za-z][\w-]*)\s*=\s*').match(resto, k)
            if not mf:
                k += 1; continue
            k = mf.end()
            if resto[k:k + 1] == '{':
                v, k2 = _grupo(resto, k)
                v = v if v is not None else ''
            elif resto[k:k + 1] == '"':
                f = resto.find('"', k + 1)
                while f > 0 and resto[f - 1] == '\\':
                    f = resto.find('"', f + 1)
                v = resto[k + 1:f if f > 0 else len(resto)]; k2 = (f if f > 0 else len(resto)) + 1
            else:
                mm = re.compile(r'[^,}\s]+').match(resto, k)
                v = mm.group(0) if mm else ''; k2 = k + len(v)
            campos[mf.group(1).lower()] = re.sub(r'\s+', ' ', v).strip(); k = k2
            mv = re.compile(r'\s*,?').match(resto, k); k = mv.end()
        entradas.append({'tipo': tipo, 'chave': ch.group(1), 'campos': campos, 'linha': linha_de(texto, m.start())})
    return entradas


def _bib_arquivos(sem, base):
    nomes = []
    for m in re.finditer(r'\\bibliography\s*\{([^}]*)\}', sem):
        nomes += [n.strip() for n in m.group(1).split(',') if n.strip()]
    for m in re.finditer(r'\\addbibresource\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', sem):
        nomes.append(m.group(1).strip())
    achados = []
    for n in nomes:
        p = (base / (n if n.lower().endswith('.bib') else n + '.bib')) if base else None
        achados.append((n, p if p and p.is_file() else None))
    return achados


# ====================================================================== revisar
CMD_REF = r'(?:ref|eqref|autoref|cref|Cref|pageref|nameref|vref|labelcref)'
CMD_CITE = r'(?:cite[a-zA-Z]*|parencite|textcite|footcite|autocite|nocite|citep|citet|citealp|citeauthor|citeyear)'
TEOREMAS_PADRAO = {'theorem': 'Teorema', 'lemma': 'Lema', 'proposition': 'Proposição', 'corollary': 'Corolário', 'definition': 'Definição',
                   'remark': 'Observação', 'example': 'Exemplo', 'conjecture': 'Conjectura', 'claim': 'Afirmação', 'assumption': 'Hipótese',
                   'notation': 'Notação', 'fact': 'Fato', 'axiom': 'Axioma', 'problem': 'Problema', 'question': 'Pergunta'}
PRECISAM_PROVA = {'theorem', 'lemma', 'proposition', 'corollary', 'claim', 'conjecture', 'teorema', 'lema', 'proposicao', 'corolario', 'thm', 'lem', 'prop', 'cor'}


def _novo_item(tipo, nivel, linha, msg, **extra):
    d = {'tipo': tipo, 'nivel': nivel, 'linha': linha, 'msg': msg}
    d.update(extra)
    return d


def _referencias(texto, sem, base):
    itens = []
    rotulos = defaultdict(list)
    for m in re.finditer(r'\\label\s*\{([^}]*)\}', sem):
        rotulos[m.group(1).strip()].append(linha_de(texto, m.start()))
    usados = Counter(); onde_ref = []
    for m in re.finditer(r'\\' + CMD_REF + r'\*?\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', sem):
        for ch in [c.strip() for c in m.group(1).split(',') if c.strip()]:
            usados[ch] += 1; onde_ref.append((ch, linha_de(texto, m.start())))
    for ch, ls in rotulos.items():
        if len(ls) > 1:
            itens.append(_novo_item('rotulo', 'erro', ls[1], f'Rótulo “{ch}” repetido (linhas {", ".join(map(str, ls))})', chave=ch))
    for ch, l in onde_ref:
        if ch not in rotulos:
            itens.append(_novo_item('ref', 'erro', l, f'Referência a “{ch}”, que não tem \\label (vai aparecer como ?? no PDF)', chave=ch))
    for ch, ls in rotulos.items():
        if ch not in usados and not re.match(r'^(sec|chap|eq|fig|tab|thm|lem|prop|cor|def|rem|ex)[:\-_.]', ch):
            itens.append(_novo_item('rotulo', 'info', ls[0], f'Rótulo “{ch}” nunca é referenciado', chave=ch))
        elif ch not in usados and ch.startswith(('sec', 'fig', 'tab', 'thm', 'lem', 'prop', 'cor')):
            itens.append(_novo_item('rotulo', 'info', ls[0], f'Rótulo “{ch}” nunca é referenciado', chave=ch))
    return itens, rotulos


def _citacoes(texto, sem, base):
    itens = []
    chaves_bib = {}          # chave -> (arquivo, entrada)
    arqs = _bib_arquivos(sem, base)
    sem_arquivo = []
    entradas_por_arquivo = {}
    for nome, p in arqs:
        if p is None:
            sem_arquivo.append(nome); continue
        try:
            ent = le_bib(p.read_text(encoding='utf-8', errors='replace'))
        except OSError:
            sem_arquivo.append(nome); continue
        entradas_por_arquivo[p.name] = ent
        for e in ent:
            chaves_bib.setdefault(e['chave'], (p.name, e))
    for m in re.finditer(r'\\bibitem\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', sem):
        chaves_bib.setdefault(m.group(1).strip(), ('thebibliography', {'chave': m.group(1).strip(), 'tipo': 'bibitem', 'campos': {}, 'linha': linha_de(texto, m.start())}))
    for nome in sem_arquivo:
        l = next((linha_de(texto, m.start()) for m in re.finditer(r'\\(?:bibliography|addbibresource)', sem)), 1)
        itens.append(_novo_item('bib', 'erro', l, f'Arquivo de bibliografia “{nome}” não encontrado ao lado do .tex'))
    citados = Counter(); nocite_todos = False; onde = []
    for m in re.finditer(r'\\(' + CMD_CITE + r')\*?\s*(?:\[[^\]]*\]){0,2}\s*\{([^}]*)\}', sem):
        for ch in [c.strip() for c in m.group(2).split(',') if c.strip()]:
            if ch == '*' and m.group(1) == 'nocite':
                nocite_todos = True; continue
            citados[ch] += 1; onde.append((ch, linha_de(texto, m.start())))
    if chaves_bib or not sem_arquivo:
        for ch, l in onde:
            if ch not in chaves_bib and (arqs or 'thebibliography' in sem):
                itens.append(_novo_item('cite', 'erro', l, f'Citação “{ch}” não existe na bibliografia', chave=ch))
    if not nocite_todos:
        for arq, ents in entradas_por_arquivo.items():
            for e in ents:
                if e['chave'] not in citados:
                    itens.append(_novo_item('bib', 'info', e['linha'], f'{arq}: entrada “{e["chave"]}” não é citada no texto', chave=e['chave'], arquivo=arq))
    # qualidade do .bib
    for arq, ents in entradas_por_arquivo.items():
        vistas = Counter(e['chave'] for e in ents)
        for e in ents:
            if vistas[e['chave']] > 1:
                itens.append(_novo_item('bib', 'erro', e['linha'], f'{arq}: chave “{e["chave"]}” repetida', chave=e['chave'], arquivo=arq))
            for alt in OBRIGATORIOS.get(e['tipo'], []):
                if not any(e['campos'].get(a) for a in alt):
                    itens.append(_novo_item('bib', 'aviso', e['linha'], f'{arq}: “{e["chave"]}” ({e["tipo"]}) sem {"/".join(alt)}', chave=e['chave'], arquivo=arq))
            tit = e['campos'].get('title', '')
            letras = re.sub(r'[^A-Za-z]', '', re.sub(r'\{[^}]*\}', '', tit))
            if len(letras) > 12 and letras.isupper():
                itens.append(_novo_item('bib', 'aviso', e['linha'], f'{arq}: título de “{e["chave"]}” está todo em maiúsculas', chave=e['chave'], arquivo=arq))
            ano = e['campos'].get('year', '')
            if ano and not re.fullmatch(r'\d{4}[a-z]?', ano.strip('{} ')):
                itens.append(_novo_item('bib', 'aviso', e['linha'], f'{arq}: ano “{ano}” de “{e["chave"]}” não parece um ano', chave=e['chave'], arquivo=arq))
            au = e['campos'].get('author', '')
            if au and ' and ' not in au and ',' in au and au.count(',') > 1:
                itens.append(_novo_item('bib', 'aviso', e['linha'], f'{arq}: autores de “{e["chave"]}” devem ser separados por “and”', chave=e['chave'], arquivo=arq))
    return itens, citados, entradas_por_arquivo


def _arquivos(texto, sem, base):
    itens = []
    if not base:
        return itens
    for m in re.finditer(r'\\includegraphics\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', sem):
        nome = m.group(1).strip()
        cands = [base / nome] + [base / (nome + e) for e in ('.pdf', '.png', '.jpg', '.jpeg', '.eps', '.svg')]
        if not any(c.is_file() for c in cands):
            itens.append(_novo_item('fig', 'erro', linha_de(texto, m.start()), f'Figura “{nome}” não encontrada ao lado do .tex (o PDF sai com um quadro vazio)', chave=nome))
    for m in re.finditer(r'\\(input|include|subfile)\s*\{([^}]*)\}', sem):
        nome = m.group(2).strip()
        if not any(c.is_file() for c in (base / nome, base / (nome + '.tex'))):
            itens.append(_novo_item('arq', 'erro', linha_de(texto, m.start()), f'Arquivo \\{m.group(1)}{{{nome}}} não encontrado', chave=nome))
    return itens


# ---------------------------------------------------------------------- estatísticas
SECOES = ['part', 'chapter', 'section', 'subsection', 'subsubsection']
ENV_EQ = 'equation|align|alignat|gather|eqnarray|flalign|multline'


def _palavras_do_texto(t):
    t = re.sub(r'\\begin\{(?:' + ENV_EQ + r'|verbatim|lstlisting|tikzpicture|tabular|table|thebibliography)\*?\}.*?\\end\{[^}]*\}', ' ', t, flags=re.S)
    t = re.sub(r'\$\$.*?\$\$|\\\[.*?\\\]|\\\(.*?\\\)', ' ', t, flags=re.S)
    t = re.sub(r'(?<!\\)\$[^$]*\$', ' ', t)
    t = re.sub(r'\\(?:' + CMD_REF + '|' + CMD_CITE + r'|label|includegraphics|usepackage|documentclass|input|include|bibliography|bibliographystyle|begin|end|url|href)\*?\s*(?:\[[^\]]*\])*\s*\{[^}]*\}', ' ', t)
    t = re.sub(r'\\[A-Za-z]+\*?', ' ', t)
    return re.findall(r"[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’-]*", t)


def _estatisticas(texto, sem, rotulos, citados, ent_bib):
    ini = re.search(r'\\begin\{document\}', sem); fim = re.search(r'\\end\{document\}', sem)
    a = ini.end() if ini else 0; b = fim.start() if fim else len(sem)
    corpo = sem[a:b]
    cont_env = Counter(m.group(1) for m in re.finditer(r'\\begin\{([A-Za-z*]+)\}', corpo))
    n_eq = sum(v for k, v in cont_env.items() if k.rstrip('*') in ENV_EQ.split('|')) + len(re.findall(r'\\\[', corpo)) + len(re.findall(r'\$\$', corpo)) // 2
    n_inline = len(re.findall(r'(?<![\\$])\$(?!\$)[^$\n]+?(?<!\\)\$', corpo)) + len(re.findall(r'\\\(', corpo))
    teoremas = Counter()
    for k, v in cont_env.items():
        base_k = k.rstrip('*')
        if base_k != 'proof' and base_k not in ENV_EQ.split('|') and base_k in TEOREMAS_PADRAO:
            teoremas[base_k] += v
    # seções
    cortes = [(m.start(), SECOES.index(m.group(1)), m.group(2).strip()) for m in re.finditer(r'\\(part|chapter|section|subsection|subsubsection)\*?\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', corpo)]
    secoes = []
    for k, (pos, nivel, titulo) in enumerate(cortes):
        fim_s = cortes[k + 1][1 if False else 0] if k + 1 < len(cortes) else len(corpo)
        trecho = corpo[pos:fim_s]
        secoes.append({'titulo': re.sub(r'\s+', ' ', titulo), 'nivel': nivel, 'linha': linha_de(texto, a + pos),
                       'palavras': len(_palavras_do_texto(trecho)),
                       'equacoes': len(re.findall(r'\\begin\{(?:' + ENV_EQ + r')\*?\}', trecho)) + len(re.findall(r'\\\[', trecho)),
                       'figuras': len(re.findall(r'\\begin\{figure\*?\}', trecho)), 'tabelas': len(re.findall(r'\\begin\{table\*?\}', trecho))})
    return {'palavras': len(_palavras_do_texto(corpo)), 'equacoes': n_eq, 'formulas_no_texto': n_inline,
            'figuras': cont_env.get('figure', 0) + cont_env.get('figure*', 0), 'tabelas': cont_env.get('table', 0) + cont_env.get('table*', 0),
            'secoes': len([s for s in secoes if s['nivel'] == 2]), 'subsecoes': len([s for s in secoes if s['nivel'] >= 3]),
            'enunciados': dict(teoremas), 'demonstracoes': cont_env.get('proof', 0),
            'rotulos': len(rotulos), 'citacoes': sum(citados.values()), 'obras_citadas': len(citados),
            'entradas_bib': sum(len(v) for v in ent_bib.values()), 'linhas': texto.count('\n') + 1}, secoes


# ---------------------------------------------------------------------- mapa de teoremas
def _precisa_prova(env, tipo):
    return bool(env.lower() in PRECISAM_PROVA or re.search(r'(?i)teorem|lemma|lema|propos|corol', tipo))


def _mapa_teoremas(texto, sem):
    nomes = dict(TEOREMAS_PADRAO)
    for m in re.finditer(r'\\newtheorem\*?\s*\{([^}]*)\}\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', sem):
        nomes[m.group(1)] = m.group(2)
    for m in re.finditer(r'\\declaretheorem\s*(?:\[[^\]]*name\s*=\s*\{?([^,\]}]*)\}?[^\]]*\])?\s*\{([^}]*)\}', sem):
        nomes[m.group(2)] = (m.group(1) or m.group(2)).strip()
    amb = '|'.join(re.escape(n) for n in sorted(nomes, key=len, reverse=True))
    ocorr = []
    for m in re.finditer(r'\\begin\{(' + amb + r'|proof)(\*?)\}(?:\[([^\]]*)\])?', sem):
        nome = m.group(1)
        fim = re.compile(r'\\end\{' + re.escape(nome + m.group(2)) + r'\}').search(sem, m.end())
        if not fim:
            continue
        corpo = sem[m.end():fim.start()]
        rot = re.search(r'\\label\s*\{([^}]*)\}', corpo)
        ocorr.append({'env': nome, 'titulo_opc': (m.group(3) or '').strip(), 'linha': linha_de(texto, m.start()), 'rotulo': rot.group(1).strip() if rot else '',
                      'refs': sorted({c.strip() for r in re.finditer(r'\\' + CMD_REF + r'\*?\s*\{([^}]*)\}', corpo) for c in r.group(1).split(',') if c.strip()}), 'fim': fim.end()})
    enunciados = []; provas = []
    for o in ocorr:
        if o['env'] == 'proof':
            provas.append((o, len(enunciados)))          # quantos enunciados vêm antes dela
            continue
        e = {'env': o['env'], 'tipo': nomes.get(o['env'], o['env']), 'titulo': o['titulo_opc'], 'linha': o['linha'], 'rotulo': o['rotulo'],
             'usa_no_enunciado': o['refs'], 'demonstracao': None}
        e['precisa'] = _precisa_prova(e['env'], e['tipo']); enunciados.append(e)
    por_rotulo = {e['rotulo']: e for e in enunciados if e['rotulo']}
    soltas = []
    for o, antes in provas:          # 1º: a demonstração que diz de quem é, como \begin{proof}[Demonstração do Teorema~\ref{x}]
        alvos = [c.strip() for r in re.finditer(r'\\' + CMD_REF + r'\*?\s*\{([^}]*)\}', o['titulo_opc']) for c in r.group(1).split(',')]
        donos = [por_rotulo[c] for c in alvos if c in por_rotulo]
        if not donos:
            soltas.append((o, antes)); continue
        for dono in [d for d in donos if d['precisa']] or donos[:1]:
            dono['demonstracao'] = {'linha': o['linha'], 'usa': o['refs']}
    for o, antes in soltas:          # 2º: é do enunciado logo antes; observações, exemplos e definições no meio não ficam com a demonstração do teorema
        if not antes:
            continue
        dono = enunciados[antes - 1]
        if not dono['precisa']:
            k = antes - 2
            while k >= 0 and not enunciados[k]['precisa']:
                k -= 1
            if k >= 0 and not enunciados[k]['demonstracao']:
                dono = enunciados[k]
        if not dono['demonstracao']:
            dono['demonstracao'] = {'linha': o['linha'], 'usa': o['refs']}
    for e in enunciados:
        deps = set(e['usa_no_enunciado'])
        if e['demonstracao']:
            deps |= set(e['demonstracao']['usa'])
        e['depende_de'] = sorted(d for d in deps if d in por_rotulo and d != e['rotulo'])
        e['usado_por'] = []
    for e in enunciados:
        for d in e['depende_de']:
            por_rotulo[d]['usado_por'].append(e['rotulo'] or f'linha {e["linha"]}')
    saida = []
    for e in enunciados:
        saida.append({'env': e['env'], 'tipo': e['tipo'], 'titulo': e['titulo'], 'linha': e['linha'], 'rotulo': e['rotulo'], 'precisa_demonstracao': e['precisa'],
                      'tem_demonstracao': bool(e['demonstracao']), 'linha_demonstracao': e['demonstracao']['linha'] if e['demonstracao'] else None,
                      'depende_de': e['depende_de'], 'usado_por': e['usado_por']})
    return saida


# ---------------------------------------------------------------------- notação e estilo
PARES = [(r'\epsilon', r'\varepsilon'), (r'\phi', r'\varphi'), (r'\theta', r'\vartheta'), (r'\rho', r'\varrho'), (r'\kappa', r'\varkappa'),
         (r'\leq', r'\le', r'\leqslant'), (r'\geq', r'\ge', r'\geqslant'), (r'\to', r'\rightarrow'), (r'\emptyset', r'\varnothing'), (r'\ne', r'\neq'),
         (r'\ldots', r'\dots'), (r'\iff', r'\Leftrightarrow'), (r'\implies', r'\Rightarrow'), (r'\dfrac', r'\frac'), (r'\mathbb{R}', r'\R')]


def _notacao(texto, sem):
    ini = re.search(r'\\begin\{document\}', sem); corpo = sem[ini.end():] if ini else sem
    itens = []
    for grupo in PARES:
        cont = []
        for g in grupo:
            padrao = re.escape(g) + (r'(?![A-Za-z])' if g[-1].isalpha() else '')
            cont.append((g, len(re.findall(padrao, corpo))))
        usados = [(g, n) for g, n in cont if n > 0]
        if len(usados) > 1:
            primeira = min(linha_de(texto, ini.end() + m.start()) if ini else linha_de(texto, m.start()) for g, _ in usados[1:] for m in re.finditer(re.escape(g) + (r'(?![A-Za-z])' if g[-1].isalpha() else ''), corpo))
            itens.append(_novo_item('notacao', 'aviso', primeira, 'Mistura de símbolos equivalentes: ' + ', '.join(f'{g} ({n}×)' for g, n in usados) + ' — escolha um', chave=grupo[0]))
    # hífen x travessão em intervalos numéricos
    h = len(re.findall(r'(?<![-\d\\])\d+-\d+(?![-\d])', re.sub(r'\$[^$]*\$', ' ', corpo))); en = len(re.findall(r'\d+--\d+', corpo))
    if h and en:
        m1 = re.search(r'(?<![-\d\\])\d+-\d+(?![-\d])', sem)
        itens.append(_novo_item('notacao', 'aviso', linha_de(texto, m1.start()) if m1 else 1, f'Intervalos numéricos com hífen simples ({h}×) e com “--” ({en}×)'))
    # prefixos de rótulos
    seps = Counter()
    for m in re.finditer(r'\\label\s*\{([A-Za-z]+)([:\-_.])', sem):
        seps[m.group(2)] += 1
    if len(seps) > 1:
        itens.append(_novo_item('notacao', 'info', 1, 'Rótulos com separadores diferentes: ' + ', '.join(f'“{k}” ({v}×)' for k, v in seps.items())))
    # Theorem/theorem antes de ref
    mai = len(re.findall(r'(?<![.\n]\s)(?<!^)\b(Theorem|Lemma|Proposition|Corollary|Teorema|Lema|Proposição|Corolário)~?\\ref', corpo))
    mi = len(re.findall(r'\b(theorem|lemma|proposition|corollary|teorema|lema|proposição|corolário)~?\\ref', corpo))
    if mai and mi:
        itens.append(_novo_item('notacao', 'info', 1, f'“Teorema/Lema…” antes de \\ref ora com maiúscula ({mai}×) ora com minúscula ({mi}×)'))
    return itens


PARADAS = set('para como mais mas muito pela pelo pelas pelos entre sobre quando onde depois antes essa esse esta este isso isto também ainda sempre cada outro outra qualquer então porque assim apenas somente with that this from have been which their there where when then than into also each only such these those more most other some both does'.split())


def _estilo(texto, sem):
    itens = []
    ini = re.search(r'\\begin\{document\}', sem); a = ini.end() if ini else 0
    corpo = sem[a:]
    limpo = re.sub(r'\\begin\{(?:' + ENV_EQ + r'|tabular|tikzpicture|verbatim|lstlisting)\*?\}.*?\\end\{[^}]*\}', lambda m: ' ' * len(m.group(0)), corpo, flags=re.S)
    limpo = re.sub(r'\$\$.*?\$\$|\\\[.*?\\\]', lambda m: ' ' * len(m.group(0)), limpo, flags=re.S)
    limpo = re.sub(r'(?<!\\)\$[^$]*\$', lambda m: ' ' * len(m.group(0)), limpo)
    limpo = re.sub(r'\\(?:' + CMD_REF + '|' + CMD_CITE + r'|label)\*?\s*(?:\[[^\]]*\])*\s*\{[^}]*\}', lambda m: ' ' * len(m.group(0)), limpo)
    limpo = re.sub(r'\\(?:begin|end|bibliography|bibliographystyle|input|include|usepackage|includegraphics|url|href)\*?\s*(?:\[[^\]]*\])*\s*\{[^}]*\}', lambda m: ' ' * len(m.group(0)), limpo)
    limpo = re.sub(r'\\[A-Za-z]+\*?', lambda m: ' ' * len(m.group(0)), limpo)
    for m in re.finditer(r'[^.!?\n]+(?:\n(?![ \t]*\n)[^.!?\n]*)*[.!?]?', limpo):
        sent = m.group(0)
        palavras = re.findall(r"[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ'’-]*", sent)
        if len(palavras) > 45:
            itens.append(_novo_item('estilo', 'info', linha_de(texto, a + m.start()), f'Frase muito longa ({len(palavras)} palavras): considere dividir'))
        baixas = [p.lower() for p in palavras]
        for i, p in enumerate(baixas):
            if len(p) >= 6 and p not in PARADAS and p in baixas[max(0, i - 11):i]:
                itens.append(_novo_item('estilo', 'info', linha_de(texto, a + m.start()), f'Palavra “{p}” repetida em poucas palavras'))
                break
    return itens[:60]


def revisar(texto, caminho=None):
    """revisão completa do documento. caminho: Path do .tex (para achar .bib, figuras e \\input)."""
    texto = texto.replace('\r\n', '\n')
    sem = sem_comentarios(texto)
    base = Path(caminho).parent if caminho and Path(caminho).parent.is_dir() else None
    itens_ref, rotulos = _referencias(texto, sem, base)
    itens_cit, citados, ent_bib = _citacoes(texto, sem, base)
    problemas = itens_ref + itens_cit + _arquivos(texto, sem, base)
    est, secoes = _estatisticas(texto, sem, rotulos, citados, ent_bib)
    mapa = _mapa_teoremas(texto, sem)
    for e in mapa:
        if e['precisa_demonstracao'] and not e['tem_demonstracao']:
            problemas.append(_novo_item('prova', 'aviso', e['linha'], f'{e["tipo"]}{" “" + e["titulo"] + "”" if e["titulo"] else ""}: não tem demonstração', chave=e['rotulo']))
    notacao = _notacao(texto, sem); estilo = _estilo(texto, sem)
    ordem = {'erro': 0, 'aviso': 1, 'info': 2}
    problemas.sort(key=lambda x: (ordem[x['nivel']], x['linha']))
    resumo = Counter(p['nivel'] for p in problemas + notacao)
    return {'problemas': problemas, 'estatisticas': est, 'secoes': secoes, 'teoremas': mapa, 'notacao': notacao, 'estilo': estilo,
            'resumo': {'erros': resumo.get('erro', 0), 'avisos': resumo.get('aviso', 0), 'infos': resumo.get('info', 0)}}


# ====================================================================== calcular (SymPy)
OPERACOES = ['sistema', 'simplificar', 'expandir', 'fatorar', 'derivar', 'integrar', 'serie', 'resolver', 'limite', 'numerico', 'cancelar', 'trigsimp', 'integral_definida']


def calcular(tex, op, variavel=None, texto_documento='', a=None, b=None, ordem=1, ponto=None, com_passos=False):
    """aplica uma operação do SymPy à fórmula e devolve o LaTeX do resultado. Reaproveita o tradutor LaTeX->SymPy do conferidor de contas."""
    import sympy as sp
    import conferir as C
    C._DOM['reais'] = True
    C._MACROS.clear(); C._MACROS.update(C.le_macros(texto_documento or ''))
    simbolos = {'__euler__': bool(re.search(r'(?<![A-Za-z\\])e\^|\\exp\b', tex + (texto_documento or '')))}
    tex = re.sub(r'^\s*(\$\$?|\\\[|\\\()|(\$\$?|\\\]|\\\))\s*$', '', tex.strip())
    tex = re.sub(r'\\label\{[^}]*\}', '', tex)
    if op == 'sistema':
        return _calcula_sistema(tex, variavel, simbolos, com_passos)
    if op in ('simplificar', 'numerico', 'expandir', 'cancelar'):          # conta só com números (2+(3-4)*10, \frac{12}{18}, 2^3+\sqrt{16}): passo a passo pela ordem das operações
        try:
            import aritmetica as AR
            pas, val, ent, dec = AR.passos_aritmetica(tex)
            res = {'ok': True, 'variavel': '', 'tex': AR.tex_resultado(val, dec), 'texto': str(val), 'entrada_tex': ent}
            if com_passos:
                res['passos'] = pas
            return res
        except ValueError as e:
            if 'divisão por zero' in str(e) or 'raiz quadrada de número negativo' in str(e):
                return {'ok': False, 'erro': 'Conta inválida: ' + str(e) + '.'}
        except Exception:
            pass
    import calculo_mais as CM
    if op in CM.OPS_MAIS:          # frações parciais, desigualdades, matrizes, EDO, somas, séries, integral múltipla, gradiente… (calculo_mais.py)
        return CM.calcula(tex, op, variavel, texto_documento, a, b, ordem, ponto, bool(com_passos))
    partes = C.divide_relacoes(C.limpa(tex))
    try:
        if op == 'resolver':
            if len(partes) >= 2 and partes[1][1] == '=':
                expr = C.traduz(partes[0][0], simbolos) - C.traduz(partes[1][0], simbolos)
            else:
                expr = C.traduz(partes[0][0], simbolos)
        else:
            expr = C.traduz(partes[0][0] if len(partes) == 1 else partes[-1][0], simbolos)          # com relação (a = b), usa o lado direito
    except C.Nao as e:
        return {'ok': False, 'erro': 'Não consegui interpretar a fórmula: ' + str(e)}
    except Exception as e:
        return {'ok': False, 'erro': 'Não consegui interpretar a fórmula (%s)' % type(e).__name__}
    livres = sorted(expr.free_symbols, key=lambda s: s.name)
    v = None
    if variavel:
        v = simbolos.get(variavel.strip().lstrip('\\')) or sp.Symbol(variavel.strip().lstrip('\\'), real=True)
    elif livres:
        v = next((s for s in livres if s.name in ('x', 't', 's', 'y', 'z')), livres[0])
    else:
        v = sp.Symbol('x', real=True)
    try:
        if op == 'simplificar':
            r = sp.simplify(expr)
        elif op == 'expandir':
            r = sp.expand(expr)
        elif op == 'fatorar':
            r = sp.factor(expr) if not expr.is_Integer else sp.Mul(*[sp.Pow(p_, k_, evaluate=False) if k_ > 1 else sp.Integer(p_) for p_, k_ in sp.factorint(int(expr)).items()], evaluate=False)
        elif op == 'cancelar':
            r = sp.cancel(sp.together(expr))
        elif op == 'trigsimp':
            r = sp.trigsimp(expr)
        elif op == 'derivar':
            r = sp.diff(expr, v, int(ordem or 1))
        elif op == 'integrar':
            import passos as PS
            r = PS.integral_real(expr, v)          # ln|u| onde o argumento pode ser negativo
        elif op == 'integral_definida':
            lo = C.traduz(str(a), simbolos) if a not in (None, '') else None; hi = C.traduz(str(b), simbolos) if b not in (None, '') else None
            if lo is None or hi is None:
                return {'ok': False, 'erro': 'Informe os limites a e b.'}
            import passos as PS
            r, _primitiva, nota_def = PS.resultado_definida(expr, v, lo, hi)
        elif op == 'serie':
            p0 = C.traduz(str(ponto), simbolos) if ponto not in (None, '') else 0
            r = sp.series(expr, v, p0, int(ordem or 6) + 1)
        elif op == 'limite':
            p0 = C.traduz(str(ponto), simbolos) if ponto not in (None, '') else 0
            r = sp.limit(expr, v, p0)
            if p0 not in (sp.oo, -sp.oo) and sp.limit(expr, v, p0, '-') != sp.limit(expr, v, p0, '+'):
                r = sp.nan          # laterais diferentes
        elif op == 'resolver':
            r = sp.solve(sp.Eq(expr, 0), v)
        elif op == 'numerico':
            val = {s: sp.Rational(1) for s in livres}
            r = sp.N(expr.subs(val), 12) if livres else sp.N(expr, 15)
        else:
            return {'ok': False, 'erro': 'Operação desconhecida: ' + str(op)}
    except Exception as e:
        return {'ok': False, 'erro': 'O SymPy não conseguiu: %s' % (str(e) or type(e).__name__)[:200]}
    if op == 'serie':
        r = r.removeO()
    if op == 'resolver':
        sol = [sp.latex(x, ln_notation=True) for x in r]
        res = {'ok': True, 'variavel': v.name, 'tex': (v.name + ' ' + (r'\in \{' + ', '.join(sol) + r'\}' if sol else r'\in \emptyset')), 'solucoes': sol, 'texto': str(r)}
    else:
        res = {'ok': True, 'variavel': v.name, 'tex': (r'\text{não existe (limites laterais diferentes)}' if r == sp.nan else sp.latex(r, ln_notation=True)), 'texto': str(r), 'entrada_tex': sp.latex(expr, ln_notation=True)}
        # o lado esquerdo é a OPERAÇÃO sobre a fórmula (∫, lim…): mostrar só a fórmula daria uma igualdade falsa
        corpo = sp.latex(expr, ln_notation=True)
        entre = r'\left(%s\right)' % corpo if expr.is_Add else corpo
        if op == 'integrar':
            res['entrada_tex'] = r'\int %s\,d%s' % (entre, sp.latex(v))
            if not r.has(sp.Integral):
                res['sufixo_tex'] = ' + C'
        elif op == 'integral_definida':
            res['entrada_tex'] = r'\int_{%s}^{%s} %s\,d%s' % (sp.latex(lo, ln_notation=True), sp.latex(hi, ln_notation=True), entre, sp.latex(v))
            if nota_def:
                res['nota'] = nota_def
        elif op == 'limite':
            res['entrada_tex'] = r'\lim_{%s \to %s} %s' % (sp.latex(v), sp.latex(p0), entre)
        elif op == 'serie':
            res['rel'] = r'\approx'
        elif op == 'numerico':          # diz com que valores a conta foi feita; usa ≈ quando é aproximada
            if livres:
                res['entrada_tex'] = r'\left. %s \right|_{%s}' % (corpo, r',\, '.join('%s = 1' % sp.latex(s_) for s_ in livres))
            try:
                exato = sp.nsimplify(expr.subs({s_: 1 for s_ in livres}))
                if exato.is_integer:
                    res['tex'] = sp.latex(exato)
                else:
                    res['rel'] = r'\approx'
            except Exception:
                res['rel'] = r'\approx'
        if op == 'derivar':          # lado esquerdo = a derivada (f'(x) se a entrada é "f(x) = …"; senão d/dx de …), nunca a própria função
            n = int(ordem or 1)
            nome = re.match(r'^\s*([A-Za-z]\w*)\s*\(\s*[A-Za-z]\w*\s*\)\s*$', partes[0][0]) if len(partes) >= 2 else None
            vl = sp.latex(v)
            if nome:
                f_ = nome.group(1)
                res['entrada_tex'] = ("%s%s(%s)" % (f_, "'" * n, vl)) if n <= 3 else "%s^{(%d)}(%s)" % (f_, n, vl)
            else:
                res['entrada_tex'] = (r'\frac{d%s}{d%s%s}' % ('' if n == 1 else '^{%d}' % n, vl, '' if n == 1 else '^{%d}' % n)) + r'\left(' + sp.latex(expr) + r'\right)'
    if com_passos:
        res['passos'] = _passos_da_operacao(op, expr, v, r, ordem, ponto, a, b, simbolos)
    return res


def _calcula_sistema(tex, variavel, simbolos, com_passos):
    """sistema de equações: uma por linha (ou separadas por \\\\ ou ;), também aceita \\begin{cases}…\\end{cases}"""
    import sympy as sp
    import conferir as C
    import passos as PS
    t = re.sub(r'\\(begin|end)\{(cases|aligned|align\*?|array|gathered|split)\}(\{[^}]*\})?', '', tex)
    t = t.replace('&', '')
    brutas = [s.strip() for s in re.split(r'\\\\|\n|;', t) if s.strip()]
    eqs = []
    for s in brutas:
        partes = C.divide_relacoes(C.limpa(s))
        if len(partes) < 2 or partes[1][1] != '=':
            return {'ok': False, 'erro': 'Cada linha precisa ser uma equação (com “=”): ' + s[:60]}
        try:
            eqs.append(C.traduz(partes[0][0], simbolos) - C.traduz(partes[1][0], simbolos))
        except C.Nao as e:
            return {'ok': False, 'erro': 'Não consegui interpretar a equação “%s”: %s' % (s[:50], e)}
        except Exception as e:
            return {'ok': False, 'erro': 'Não consegui interpretar a equação “%s” (%s)' % (s[:50], type(e).__name__)}
    if len(eqs) < 2:
        return {'ok': False, 'erro': 'Escreva pelo menos duas equações, uma por linha (ou separadas por \\\\).'}
    livres = sorted(set().union(*[e.free_symbols for e in eqs]), key=lambda s: s.name)
    if variavel and variavel.strip():
        nomes = [n.strip().lstrip('\\') for n in re.split(r'[,; ]+', variavel) if n.strip()]
        vs = [next((s for s in livres if s.name == n), sp.Symbol(n, real=True)) for n in nomes]
    else:
        vs = livres
    if not vs:
        return {'ok': False, 'erro': 'Não há incógnitas nas equações.'}
    try:
        passos, sols = PS.passos_sistema(eqs, vs)
    except Exception as e:
        return {'ok': False, 'erro': 'O SymPy não conseguiu resolver o sistema: %s' % (str(e) or type(e).__name__)[:200]}
    nomes_v = ', '.join(sp.latex(v) for v in vs)
    if not sols:
        tex_r = r'\text{sem solução (sistema impossível)}'
    elif len(sols) == 1:
        s0 = sols[0]
        tex_r = r'\begin{cases} ' + r' \\ '.join('%s = %s' % (sp.latex(k), sp.latex(s0.get(k, k))) for k in vs) + r' \end{cases}'
    else:
        tex_r = '(' + nomes_v + r') \in \left\{' + ', '.join('(' + ', '.join(sp.latex(s.get(k, k)) for k in vs) + ')' for s in sols) + r'\right\}'
    res = {'ok': True, 'variavel': ', '.join(v.name for v in vs), 'tex': tex_r, 'texto': str(sols), 'entrada_tex': PS._sistema_tex(eqs, vs), 'solucoes': [str(s) for s in sols], 'rel': r'\;\Rightarrow\;'}
    if com_passos:
        res['passos'] = passos
    return res


def _passos_da_operacao(op, expr, v, r, ordem, ponto, a, b, simbolos):
    """lista de passos (passos.py) da operação; [] se não houver explicação passo a passo"""
    import sympy as sp
    import conferir as C
    import passos as PS
    try:
        if op == 'derivar':
            return PS.passos_derivada(expr, v, int(ordem or 1))[0]
        if op == 'integrar':
            return PS.passos_integral(expr, v)[0]
        if op == 'integral_definida':
            return PS.passos_integral_definida(expr, v, C.traduz(str(a), simbolos), C.traduz(str(b), simbolos))[0]
        if op == 'limite':
            return PS.passos_limite(expr, v, C.traduz(str(ponto), simbolos) if ponto not in (None, '') else 0)[0]
        if op == 'resolver':
            return PS.passos_equacao(expr, v)[0]
        if op == 'serie':
            return PS.passos_taylor(expr, v, C.traduz(str(ponto), simbolos) if ponto not in (None, '') else 0, int(ordem or 5))[0]
        if op == 'expandir':
            return PS.passos_expandir(expr)[0]
        if op == 'fatorar':
            return PS.passos_fatorar(expr)[0]
        if op == 'cancelar':
            return PS.passos_cancelar(expr)[0]
        if op in ('simplificar', 'trigsimp'):
            return PS.passos_simplificar(expr, op)[0]
    except Exception:
        return []
    return []


# ====================================================================== gráfico
def para_pgf(expr, var):
    """expressão do SymPy -> sintaxe do pgfplots (com trig em radianos)"""
    import sympy as sp
    s = sp.sstr(expr)
    s = s.replace('**', '^').replace('Abs(', 'abs(').replace('log(', 'ln(').replace('asin(', 'asin(').replace('exp(1)', 'exp(1)')
    s = re.sub(r'\bE\b', 'exp(1)', s); s = re.sub(r'\bpi\b', 'pi', s)
    s = re.sub(r'\b(\d+)\*\*?', r'\1*', s) if False else s
    return s.replace(var, 'x') if var != 'x' else s


def grafico(exprs, variavel='x', a=-5, b=5, texto_documento='', titulo='', rotulo_x=None, rotulo_y=None, grade=True, pasta=None, nome=None, legendas=None, ylim=None):
    """exprs: lista de fórmulas LaTeX f(x). Devolve código pgfplots + (se matplotlib existir) figura PNG/PDF salva em `pasta` + prévia em base64."""
    import sympy as sp
    import conferir as C
    C._DOM['reais'] = True
    C._MACROS.clear(); C._MACROS.update(C.le_macros(texto_documento or ''))
    simbolos = {'__euler__': bool(re.search(r'(?<![A-Za-z\\])e\^|\\exp\b', ' '.join(exprs) + (texto_documento or '')))}
    v = sp.Symbol(variavel, real=True)
    itens = []
    for k, tex in enumerate(exprs):
        tex = re.sub(r'^\s*[A-Za-z]\s*(?:\([A-Za-z]\))?\s*=\s*', '', tex.strip(), count=1) if re.match(r'^\s*[A-Za-z]\s*(\([A-Za-z]\))?\s*=', tex) else tex.strip()
        try:
            e = C.traduz(tex, simbolos)
        except C.Nao as err:
            return {'ok': False, 'erro': f'Fórmula {k + 1}: {err}'}
        except Exception as err:
            return {'ok': False, 'erro': f'Fórmula {k + 1}: não consegui interpretar ({type(err).__name__})'}
        livres = sorted(e.free_symbols, key=lambda s: s.name)
        sub = {s: sp.Symbol(variavel, real=True) for s in livres if s.name == variavel}
        outros = [s for s in livres if s.name != variavel]
        if outros:
            return {'ok': False, 'erro': f'Fórmula {k + 1} tem outras variáveis ({", ".join(s.name for s in outros)}): só pode ter “{variavel}”.'}
        e = e.xreplace(sub)
        itens.append((tex, e))
    a = float(a); b = float(b)
    if not a < b:
        return {'ok': False, 'erro': 'O intervalo precisa ter a < b.'}
    leg = legendas or [None] * len(itens)
    # --- código pgfplots
    linhas = [r'\begin{tikzpicture}', r'\begin{axis}[', f'  domain={a:g}:{b:g}, samples=200, trig format plots=rad,', '  axis lines=middle, xlabel={$%s$}, ylabel={$y$},' % variavel]
    if grade:
        linhas.append('  grid=both, grid style={gray!25},')
    if titulo:
        linhas.append('  title={%s},' % titulo)
    if ylim:
        linhas.append('  ymin=%g, ymax=%g,' % (ylim[0], ylim[1]))
    linhas.append('  legend pos=north west, unbounded coords=jump]')
    for (tex, e), lg in zip(itens, leg):
        linhas.append('\\addplot+[no marks, thick]{%s};' % para_pgf(e, variavel))
        linhas.append('\\addlegendentry{$%s$}' % (lg or tex))
    linhas += [r'\end{axis}', r'\end{tikzpicture}']
    res = {'ok': True, 'pgfplots': '\n'.join(linhas), 'pacotes': [r'\usepackage{pgfplots}', r'\pgfplotsset{compat=1.17}']}
    # --- matplotlib
    try:
        import matplotlib
        matplotlib.use('Agg')
        import matplotlib.pyplot as plt
        import numpy as np
    except Exception:
        res['aviso'] = 'matplotlib não instalado: só o código pgfplots foi gerado.'
        return res
    xs = np.linspace(a, b, 1200)
    fig, ax = plt.subplots(figsize=(6.2, 3.8), dpi=150)
    for (tex, e), lg in zip(itens, leg):
        try:
            f = sp.lambdify(v, e, 'numpy')
            with np.errstate(all='ignore'):
                ys = np.array(f(xs), dtype=float) if not isinstance(f(xs), (int, float)) else np.full_like(xs, float(f(xs)))
        except Exception as err:
            return {'ok': False, 'erro': f'Não consegui calcular {tex}: {err}'}
        lim = ylim[1] - ylim[0] if ylim else 1e3
        ys = np.where(np.abs(ys) > max(lim, 1e3) * 10, np.nan, ys)
        ax.plot(xs, ys, linewidth=1.8, label=('$' + (lg or sp.latex(e)) + '$'))
    if ylim:
        ax.set_ylim(*ylim)
    ax.axhline(0, color='black', linewidth=.6); ax.axvline(0, color='black', linewidth=.6)
    if grade:
        ax.grid(True, alpha=.3)
    ax.set_xlabel(rotulo_x or ('$' + variavel + '$')); ax.set_ylabel(rotulo_y or '$y$')
    if titulo:
        ax.set_title(titulo)
    ax.legend(loc='best'); fig.tight_layout()
    buf = io.BytesIO(); fig.savefig(buf, format='png'); res['previa'] = 'data:image/png;base64,' + base64.b64encode(buf.getvalue()).decode()
    if pasta:
        pasta = Path(pasta); pasta.mkdir(parents=True, exist_ok=True)
        base = re.sub(r'[^A-Za-z0-9_-]', '_', nome or 'grafico')
        k = 1
        while (pasta / f'{base}_{k}.pdf').exists():
            k += 1
        fig.savefig(pasta / f'{base}_{k}.pdf'); fig.savefig(pasta / f'{base}_{k}.png', dpi=200)
        res['arquivo'] = f'{pasta.name}/{base}_{k}.pdf'
        res['trecho'] = ('\\begin{figure}[h]\n  \\centering\n  \\includegraphics[width=0.75\\linewidth]{%s}\n  \\caption{Gráfico de %s.}\n  \\label{fig:%s-%d}\n\\end{figure}'
                         % (res['arquivo'], ', '.join('$' + (lg or tex) + '$' for (tex, e), lg in zip(itens, leg)), base.replace('_', '-'), k))
    plt.close(fig)
    return res


# ====================================================================== tabela
ESPECIAIS = {'&': r'\&', '%': r'\%', '$': r'\$', '#': r'\#', '_': r'\_', '{': r'\{', '}': r'\}', '~': r'\textasciitilde{}', '^': r'\textasciicircum{}', '\\': r'\textbackslash{}'}


def _escapa(c):
    return ''.join(ESPECIAIS.get(ch, ch) for ch in c)


def _numero(c):
    return bool(re.fullmatch(r'[-+−]?\s*\d+(?:[.,]\d+)?(?:[eE][-+]?\d+)?\s*%?', c.strip()))


def tabela_de_dados(conteudo, nome='dados.csv', cabecalho=True, legenda='', rotulo='', decimal_ponto=False, base64_xlsx=None, folha=None, max_linhas=200, booktabs=True, centralizar=True):
    """CSV (texto) ou Excel (base64) -> código LaTeX da tabela"""
    if base64_xlsx:
        import openpyxl
        wb = openpyxl.load_workbook(io.BytesIO(base64.b64decode(base64_xlsx)), data_only=True)
        ws = wb[folha] if folha and folha in wb.sheetnames else wb.active
        linhas = [['' if c is None else (('%g' % c) if isinstance(c, float) else str(c)) for c in row] for row in ws.iter_rows(values_only=True)]
    else:
        amostra = conteudo[:4000]
        try:
            dial = csv.Sniffer().sniff(amostra, delimiters=',;\t|')
        except csv.Error:
            dial = csv.excel
        linhas = [r for r in csv.reader(io.StringIO(conteudo), dial)]
    linhas = [r for r in linhas if any(c.strip() for c in r)]
    if not linhas:
        return {'ok': False, 'erro': 'Arquivo vazio.'}
    n = max(len(r) for r in linhas)
    linhas = [r + [''] * (n - len(r)) for r in linhas]
    truncou = len(linhas) > max_linhas
    linhas = linhas[:max_linhas]
    corpo = linhas[1:] if cabecalho else linhas
    alinha = ''.join('r' if corpo and sum(_numero(r[k]) for r in corpo if r[k].strip()) >= max(1, 0.7 * sum(1 for r in corpo if r[k].strip())) else 'l' for k in range(n))
    def celula(c):
        c = c.strip()
        if decimal_ponto and _numero(c):
            c = c.replace(',', '.')
        return _escapa(c)
    top, mid, bot = (r'\toprule', r'\midrule', r'\bottomrule') if booktabs else (r'\hline', r'\hline', r'\hline')
    out = ['\\begin{table}[h]']
    if centralizar:
        out.append('  \\centering')
    out.append('  \\begin{tabular}{%s}' % alinha)
    out.append('    ' + top)
    if cabecalho:
        out.append('    ' + ' & '.join('\\textbf{%s}' % celula(c) for c in linhas[0]) + ' \\\\')
        out.append('    ' + mid)
    for r in corpo:
        out.append('    ' + ' & '.join(celula(c) for c in r) + ' \\\\')
    out.append('    ' + bot)
    out.append('  \\end{tabular}')
    if legenda:
        out.append('  \\caption{%s}' % legenda)
    if rotulo:
        out.append('  \\label{%s}' % rotulo)
    out.append('\\end{table}')
    return {'ok': True, 'tex': '\n'.join(out), 'linhas': len(linhas), 'colunas': n, 'alinhamento': alinha, 'truncou': truncou, 'pacotes': [r'\usepackage{booktabs}'] if booktabs else []}


# ====================================================================== BibTeX por DOI / arXiv
UA = 'WTeX/1.0 (editor LaTeX local)'


def _baixa(url, aceita=None, tempo=15):
    req = urllib.request.Request(url, headers={'User-Agent': UA, **({'Accept': aceita} if aceita else {})})
    with urllib.request.urlopen(req, timeout=tempo) as r:
        return r.read().decode('utf-8', 'replace')


def _sobrenome(autor):
    a = autor.split(' and ')[0].strip()
    a = a.split(',')[0] if ',' in a else a.split()[-1] if a.split() else a
    return re.sub(r'[^A-Za-z]', '', re.sub(r'\\.\{?(\w)\}?', r'\1', a)) or 'autor'


def _chave(entrada_campos):
    au = entrada_campos.get('author', '') or entrada_campos.get('editor', '')
    ano = re.search(r'\d{4}', entrada_campos.get('year', '') or entrada_campos.get('date', '') or '')
    tit = re.sub(r'[^A-Za-z ]', '', entrada_campos.get('title', '')).split()
    pal = next((w for w in tit if w.lower() not in ('the', 'a', 'an', 'on', 'of', 'and', 'for', 'in', 'to', 'uma', 'um', 'o', 'a', 'de', 'do', 'da')), '')
    return (_sobrenome(au) + (ano.group(0) if ano else '') + pal.capitalize()).strip() or 'obra'


def _reescreve(bib, chave=None):
    ents = le_bib(bib)
    if not ents:
        return bib.strip()
    e = ents[0]; ch = chave or _chave(e['campos'])
    campos = []
    ordem = ['author', 'title', 'journal', 'booktitle', 'publisher', 'school', 'institution', 'year', 'volume', 'number', 'pages', 'doi', 'url', 'eprint', 'archiveprefix', 'primaryclass']
    for k in sorted(e['campos'], key=lambda c: ordem.index(c) if c in ordem else 99):
        v = e['campos'][k]
        if k in ('month',) or not v:
            continue
        campos.append('  %s = {%s}' % (k, v))
    return '@%s{%s,\n%s\n}' % (e['tipo'], ch, ',\n'.join(campos))


def limpa_doi(s):
    s = s.strip()
    s = re.sub(r'^(?:https?://(?:dx\.)?doi\.org/|doi:\s*)', '', s, flags=re.I)
    return s.strip()


def bib_de_doi(doi):
    doi = limpa_doi(doi)
    if not re.match(r'^10\.\d{4,9}/\S+$', doi):
        return {'ok': False, 'erro': 'DOI inválido (formato 10.xxxx/…).'}
    try:
        bib = _baixa('https://doi.org/' + urllib.parse.quote(doi, safe='/:()'), 'application/x-bibtex; charset=utf-8')
    except Exception as e:
        return {'ok': False, 'erro': 'Não consegui buscar o DOI (sem internet ou DOI inexistente): %s' % (str(e)[:120])}
    return {'ok': True, 'bib': _reescreve(bib), 'fonte': 'doi.org'}


def bib_de_arxiv(ident):
    ident = ident.strip()
    ident = re.sub(r'^(?:(?:https?://)?(?:www\.)?arxiv\.org/(?:abs|pdf)/|arxiv:\s*)', '', ident, flags=re.I)
    ident = re.sub(r'(\.pdf)?(v\d+)?$', '', ident)
    if not re.match(r'^(\d{4}\.\d{4,5}|[a-z\-]+(\.[A-Z]{2})?/\d{7})$', ident):
        return {'ok': False, 'erro': 'Identificador do arXiv inválido (ex.: 1706.03762).'}
    try:
        xml = _baixa('http://export.arxiv.org/api/query?id_list=' + urllib.parse.quote(ident))
    except Exception as e:
        return {'ok': False, 'erro': 'Não consegui consultar o arXiv: %s' % (str(e)[:120])}
    ent = re.search(r'<entry>(.*?)</entry>', xml, re.S)
    if not ent or '<title>Error' in xml:
        return {'ok': False, 'erro': 'arXiv não encontrou esse identificador.'}
    e = ent.group(1)
    tit = re.sub(r'\s+', ' ', re.search(r'<title>(.*?)</title>', e, re.S).group(1)).strip()
    autores = ' and '.join(re.sub(r'\s+', ' ', a).strip() for a in re.findall(r'<author>\s*<name>(.*?)</name>', e, re.S))
    ano = re.search(r'<published>(\d{4})', e).group(1)
    prim = re.search(r'term="([^"]+)"', re.search(r'<arxiv:primary_category[^>]*>', e).group(0)) if re.search(r'<arxiv:primary_category', e) else None
    doi = re.search(r'<arxiv:doi[^>]*>(.*?)</arxiv:doi>', e)
    def sobrenome_ultimo(n):
        p = n.split(); return (p[-1] + ', ' + ' '.join(p[:-1])) if len(p) > 1 else n
    campos = {'author': ' and '.join(sobrenome_ultimo(a) for a in autores.split(' and ')), 'title': tit, 'year': ano, 'eprint': ident, 'archiveprefix': 'arXiv'}
    if prim:
        campos['primaryclass'] = prim.group(1)
    if doi:
        campos['doi'] = doi.group(1).strip()
    campos['url'] = 'https://arxiv.org/abs/' + ident
    ch = _chave(campos)
    return {'ok': True, 'bib': '@misc{%s,\n%s\n}' % (ch, ',\n'.join('  %s = {%s}' % (k, v) for k, v in campos.items())), 'fonte': 'arxiv.org'}


def anexa_bib(caminho_tex, bib, arquivo=None):
    """acrescenta a entrada a um .bib ao lado do .tex (cria referencias.bib se não houver); evita chave repetida"""
    base = Path(caminho_tex).parent
    if not base.is_dir():
        return {'ok': False, 'erro': 'Salve o documento antes (preciso da pasta do .tex).'}
    alvo = base / (arquivo or 'referencias.bib')
    nova = le_bib(bib)
    if not nova:
        return {'ok': False, 'erro': 'Entrada BibTeX inválida.'}
    chave = nova[0]['chave']
    existentes = le_bib(alvo.read_text(encoding='utf-8', errors='replace')) if alvo.exists() else []
    if any(e['chave'] == chave for e in existentes):
        return {'ok': False, 'erro': f'A chave “{chave}” já existe em {alvo.name}.', 'chave': chave}
    with open(alvo, 'a', encoding='utf-8', newline='') as f:
        f.write(('\n' if alvo.exists() and alvo.stat().st_size else '') + bib.strip() + '\n')
    return {'ok': True, 'arquivo': alvo.name, 'chave': chave}


# ------------------------------------------------------------------ projeto de vários arquivos
_RE_INCL = re.compile(r'\\(input|include|subfile|subfileinclude|import|subimport)\s*(?:\*?\s*)\{([^}]*)\}(?:\s*\{([^}]*)\})?')


_RE_RAIZ = re.compile(r'^\s*%\s*!\s*TeX\s+root\s*=\s*(.+?)\s*$', re.M | re.I)


def raiz_do_texto(caminho, texto):
    m = _RE_RAIZ.search(chr(10).join((texto or '').split(chr(10))[:12]))
    if not m:
        return None
    r = Path(os.path.normpath(str(Path(caminho).parent / m.group(1).strip().strip('"'))))
    if r.suffix == '':
        r = r.with_suffix('.tex')
    return r if r.is_file() and r.resolve() != Path(caminho).resolve() else None


def projeto(caminho, texto=None):
    """árvore de arquivos do projeto a partir do .tex principal (ou da parte, que aponta o principal por `% !TEX root = …`)"""
    if not caminho:
        return {'ok': False, 'erro': 'Salve o documento primeiro: a árvore parte da pasta do arquivo.'}
    p = Path(caminho)
    if texto is None and p.is_file():
        texto = p.read_text(encoding='utf-8', errors='replace')
    raiz = raiz_do_texto(caminho, texto or '')
    topo = raiz or p
    vistos, falta, total = set(), [], [0]

    def resolve(base, cmd, a, b):
        nome = (a + '/' + b) if cmd in ('import', 'subimport') and b else a
        cand = Path(str(base / nome))
        for t in (cand, Path(str(cand) + '.tex')):
            if t.is_file():
                return t
        return None

    def no(arq, base, prof):
        total[0] += 1
        try:
            t = arq.read_text(encoding='utf-8', errors='replace')
        except OSError:
            return {'nome': arq.name, 'caminho': str(arq), 'existe': False, 'filhos': []}
        item = {'nome': str(arq.relative_to(topo.parent)) if topo.parent in arq.parents else arq.name, 'caminho': str(arq), 'existe': True,
                'linhas': t.count('\n') + 1, 'atual': arq.resolve() == p.resolve(), 'filhos': []}
        if prof > 12 or str(arq.resolve()) in vistos:
            item['ciclo'] = str(arq.resolve()) in vistos
            return item
        vistos.add(str(arq.resolve()))
        sem = sem_comentarios(t)
        for m in _RE_INCL.finditer(sem):
            cmd, a, b = m.group(1), m.group(2).strip(), (m.group(3) or '').strip()
            for alvo in [x.strip() for x in a.split(',')] if cmd == 'include' else [a]:
                f = resolve(topo.parent, cmd, alvo, b)
                if f:
                    sub = no(f, f.parent, prof + 1); sub['linha'] = linha_de(sem, m.start()); sub['comando'] = cmd
                    item['filhos'].append(sub)
                else:
                    item['filhos'].append({'nome': alvo, 'caminho': '', 'existe': False, 'linha': linha_de(sem, m.start()), 'comando': cmd, 'filhos': []})
                    falta.append(alvo)
        return item
    arvore = no(topo, topo.parent, 0)
    return {'ok': True, 'raiz_declarada': str(raiz) if raiz else '', 'arvore': arvore, 'arquivos': total[0], 'faltando': falta}
