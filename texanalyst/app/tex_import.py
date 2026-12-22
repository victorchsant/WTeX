# -*- coding: utf-8 -*-
"""Artigos a partir do CÓDIGO LaTeX (.tex, .sty, .cls, .bib, .bbl, .tikz… ou um .zip/.tar.gz do projeto).

O projeto é compilado numa pasta do programa (nada é escrito na pasta da pessoa; sem --shell-escape) para gerar o PDF do leitor.
Os enunciados, as provas, os rótulos, as citações e a bibliografia vêm do código; o PDF só diz ONDE cada um está."""
import base64, hashlib, io, json, os, re, shutil, subprocess, tarfile, zipfile
from pathlib import Path

SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
MAX_ENVIO = 120 * 1024 * 1024          # projeto enviado, já descompactado
EXTENSOES = {'.tex', '.ltx', '.sty', '.cls', '.bib', '.bbl', '.bst', '.def', '.cfg', '.clo', '.fd', '.tikz', '.pgf', '.pdf_tex', '.ist', '.dtx', '.ins',
             '.png', '.jpg', '.jpeg', '.pdf', '.eps', '.svg', '.csv', '.dat', '.txt', '.code', '.lua', '.py', '.enc', '.map', '.tfm', '.otf', '.ttf'}

# nome impresso (em vários idiomas) -> tipo do TexAnalyst
NOMES = [('def', r'defini|definition|d[ée]finition'), ('not', r'nota[çc][ãa]o|notation|notaci'), ('cond', r'condi'), ('hip', r'hip[óo]tese|hypoth|assumption|suposi|hip[óo]tesis'),
         ('ex', r'exemplo|example|exemple|ejemplo'), ('lema', r'^lema|lemm'), ('prop', r'proposi'), ('teo', r'teorema|theorem|th[ée]or[èe]me|main theorem'),
         ('coro', r'corol'), ('afirm', r'claim|afirma|assertion|fact|fato'), ('conj', r'conje'), ('obs', r'observa|remark|remarque|nota\b|note\b'), ('prob', r'problem|quest|exerc')]
AMBIENTES = {'theorem': 'Theorem', 'thm': 'Theorem', 'teorema': 'Teorema', 'teo': 'Teorema', 'lemma': 'Lemma', 'lem': 'Lemma', 'lema': 'Lema',
             'proposition': 'Proposition', 'prop': 'Proposition', 'proposicao': 'Proposição', 'corollary': 'Corollary', 'cor': 'Corollary', 'corolario': 'Corolário',
             'definition': 'Definition', 'defn': 'Definition', 'definicao': 'Definição', 'remark': 'Remark', 'rem': 'Remark', 'observacao': 'Observação',
             'example': 'Example', 'exemplo': 'Exemplo', 'conjecture': 'Conjecture', 'claim': 'Claim'}


def tipo_do_nome(nome):
    n = nome.lower()
    return next((t for t, p in NOMES if re.search(p, n)), '')


# ------------------------------------------------------------------ leitura do código
def le(arq):
    b = Path(arq).read_bytes()
    try:
        return b.decode('utf-8-sig')
    except UnicodeDecodeError:
        return b.decode('cp1252', 'replace')


def sem_comentarios(t):
    t = re.sub(r'\\begin\{(verbatim\*?|lstlisting|minted|comment)\}.*?\\end\{\1\}', ' ', t, flags=re.S)
    return re.sub(r'(?<!\\)((?:\\\\)*)%[^\n]*', r'\1', t)


def grupo(t, i, abre='{', fecha='}'):
    """(conteúdo, posição depois) do grupo que começa em t[i] (pulando espaços); (None, i) se não houver"""
    j = i
    while j < len(t) and t[j] in ' \t\r\n':
        j += 1
    if j >= len(t) or t[j] != abre:
        return None, i
    nivel, chaves, k = 0, 0, j
    while k < len(t):
        c = t[k]
        if c == '\\':
            k += 2; continue
        if abre != '{':
            chaves += (c == '{') - (c == '}')
        if chaves == 0:
            nivel += (c == abre) - (c == fecha)
            if nivel == 0:
                return t[j + 1:k], k + 1
        k += 1
    return None, i


def principais(pasta):
    """os .tex que são documentos inteiros"""
    saida = []
    for f in sorted(list(Path(pasta).rglob('*.tex')) + list(Path(pasta).rglob('*.ltx'))):
        try:
            if f.stat().st_size > 8 * 1024 * 1024:
                continue
            t = sem_comentarios(le(f))
        except OSError:
            continue
        if re.search(r'\\documentclass', t) and r'\begin{document}' in t and not re.search(r'\\documentclass\s*(\[[^\]]*\])?\s*\{(subfiles|standalone)\}', t):
            saida.append(f)
    return saida


def expande(arq, raiz, vistos=None, nivel=0):
    """o texto do arquivo com \\input, \\include, \\subfile e \\import abertos"""
    vistos = set() if vistos is None else vistos
    t = sem_comentarios(le(arq))

    def abre(m):
        nome = (m.group('dir') or '') + m.group('nome').strip()
        for base in (raiz, Path(arq).parent):
            for c in (base / nome, base / (nome + '.tex')):
                if c.is_file() and nivel < 12 and c.resolve() not in vistos and raiz.resolve() in c.resolve().parents:
                    vistos.add(c.resolve())
                    s = expande(c, raiz, vistos, nivel + 1)
                    if m.group('cmd') == 'subfile' and r'\begin{document}' in s:
                        s = s.split(r'\begin{document}', 1)[1].split(r'\end{document}', 1)[0]
                    return s
        return m.group(0)
    return re.sub(r'\\(?P<cmd>input|include|subfile|import|subimport)\b\s*(?:\*?\s*\{(?P<dir>[^{}]*/)\}\s*)?\{(?P<nome>[^{}]+)\}', abre, t)


def locais(texto, raiz):
    """os .sty/.cls do próprio projeto citados no documento (onde ficam \\newtheorem e macros)"""
    saida = ''
    for m in re.finditer(r'\\(usepackage|RequirePackage|documentclass|LoadClass)\s*(?:\[[^\]]*\])?\s*\{([^{}]+)\}', texto):
        for nome in m.group(2).split(','):
            f = raiz / (nome.strip() + ('.cls' if 'lass' in m.group(1) else '.sty'))
            if f.is_file():
                saida += '\n' + sem_comentarios(le(f))
    return saida


def ambientes(preambulo):
    """{ambiente: (nome impresso, tipo, numerado)}"""
    amb = {k: (v, tipo_do_nome(v), True) for k, v in AMBIENTES.items()}
    definidos = {}
    for m in re.finditer(r'\\(newtheorem|spnewtheorem|newmdtheoremenv)(\*?)\s*(?:\[[^\]]*\])?\s*\{([^{}]+)\}\s*(?:\[[^\]]*\])?\s*\{', preambulo):
        nome, _ = grupo(preambulo, m.end() - 1)
        if nome is not None:
            definidos[m.group(3).strip()] = (limpa_simples(nome), not m.group(2))
    for m in re.finditer(r'\\declaretheorem\s*(\[(?:[^\[\]]|\{[^{}]*\})*\])?\s*\{([^{}]+)\}', preambulo):
        o = m.group(1) or ''
        n = re.search(r'name\s*=\s*\{?([^,\]}]+)', o)
        for env in m.group(2).split(','):
            definidos[env.strip()] = (n.group(1).strip() if n else env.strip().capitalize(), 'numbered=no' not in o)
    for m in re.finditer(r'\\newtcbtheorem\s*(?:\[[^\]]*\])?\s*\{([^{}]+)\}\s*\{([^{}]+)\}', preambulo):
        definidos[m.group(1).strip()] = (m.group(2).strip(), True)
    for env, (nome, numerado) in definidos.items():
        amb[env] = (nome, tipo_do_nome(nome) or tipo_do_nome(env) or 'obs', numerado)
    return amb


def limpa_simples(s):
    return re.sub(r'\\[a-zA-Z]+\s*|[{}]', '', s).replace('~', ' ').strip()


def macros(preambulo):
    """comandos da pessoa: {nome: (n_args, padrão do 1º, corpo)} — trocados no texto para ele se entender sozinho"""
    saida = {}
    for m in re.finditer(r'\\(?:newcommand|renewcommand|providecommand)\*?\s*\{?\s*\\([a-zA-Z]+)\s*\}?\s*(?:\[(\d)\])?', preambulo):
        padrao, i = grupo(preambulo, m.end(), '[', ']')
        corpo, _ = grupo(preambulo, i)
        if corpo is not None and len(corpo) < 400:
            saida[m.group(1)] = (int(m.group(2) or 0), padrao, corpo)
    for m in re.finditer(r'\\def\s*\\([a-zA-Z]+)\s*(?=\{)', preambulo):
        corpo, _ = grupo(preambulo, m.end())
        if corpo is not None and len(corpo) < 400 and '#' not in corpo:
            saida[m.group(1)] = (0, None, corpo)
    for m in re.finditer(r'\\DeclareMathOperator(\*?)\s*\{\s*\\([a-zA-Z]+)\s*\}\s*(?=\{)', preambulo):
        corpo, _ = grupo(preambulo, m.end())
        saida[m.group(2)] = (0, None, r'\operatorname%s{%s}' % (m.group(1), corpo))
    # só o que o leitor de fórmulas não conhece de fábrica
    for nome in ('section', 'subsection', 'item', 'label', 'ref', 'cite', 'eqref', 'emph', 'textbf', 'textit', 'begin', 'end', 'proof', 'qedsymbol'):
        saida.pop(nome, None)
    return saida


def aplica_macros(t, defs):
    for _ in range(4):          # macros que usam macros
        mudou = False
        for m in reversed(list(re.finditer(r'\\([a-zA-Z]+)', t))):
            d = defs.get(m.group(1))
            if not d or len(t) > 60000:
                continue
            n, padrao, corpo = d
            i, args = m.end(), []
            if n and padrao is not None:
                a, i = grupo(t, i, '[', ']')
                args.append(padrao if a is None else a)
            while len(args) < n:
                a, j = grupo(t, i)
                if a is None:
                    u = re.match(r'\s*(\\[a-zA-Z]+|[^\s\\{}])', t[i:])          # \R x, \vec v: argumento sem chaves
                    if not u:
                        break
                    a, j = u.group(1), i + u.end()
                args.append(a); i = j
            if len(args) < n:
                continue
            novo = re.sub(r'#(\d)', lambda g: args[int(g.group(1)) - 1] if int(g.group(1)) <= len(args) else '', corpo).replace(r'\xspace', ' ').replace(r'\ensuremath', '')
            if not n and re.match(r'[a-zA-Z]', t[i:i + 1]) and re.search(r'\\[a-zA-Z]+$', novo):
                novo += ' '
            t = t[:m.start()] + novo + t[i:]
            mudou = True
        if not mudou:
            break
    return t


def acha_enunciados(corpo, amb):
    """[{env, titulo, corpo, rotulos, prova}] na ordem do documento"""
    nomes = '|'.join(re.escape(a) for a in sorted(amb, key=len, reverse=True))
    marcas = list(re.finditer(r'\\(begin|end)\s*\{(%s|proof|demonstracao|prova)(\*?)\}' % nomes, corpo))
    itens, pilha, provas = [], [], []
    for m in marcas:
        chave = m.group(2) + m.group(3)
        if m.group(1) == 'begin':
            pilha.append((chave, m))
            continue
        for k in range(len(pilha) - 1, -1, -1):
            if pilha[k][0] == chave:
                ini = pilha.pop(k)[1]
                titulo, i = grupo(corpo, ini.end(), '[', ']')
                miolo = corpo[i:m.start()]
                if m.group(2) in ('proof', 'demonstracao', 'prova'):
                    provas.append((ini.start(), miolo, titulo))
                else:
                    env = chave if chave in amb else m.group(2)
                    itens.append({'env': env, 'pos': ini.start(), 'fim': m.end(), 'titulo': titulo or '', 'corpo': miolo, 'estrela': bool(m.group(3)),
                                  'rotulos': re.findall(r'\\label\s*\{([^{}]+)\}', miolo), 'prova': ''})
                break
    itens.sort(key=lambda x: x['pos'])
    por_rotulo = {r: x for x in itens for r in x['rotulos']}
    for pos, miolo, titulo in sorted(provas):
        alvo = re.search(r'\\[cC]?ref\s*\{([^{}]+)\}', titulo or '')          # \begin{proof}[Proof of Theorem~\ref{x}]
        x = por_rotulo.get(alvo.group(1)) if alvo else next((y for y in reversed(itens) if y['fim'] <= pos), None)
        if x and not x['prova']:
            x['prova'] = miolo
    return itens


# ------------------------------------------------------------------ código -> texto que o programa mostra (matemática entre $)
def texto_limpo(t, ctx):
    t = aplica_macros(t, ctx['macros'])
    t = re.sub(r'\\(label|index|vspace|hspace|footnote)\*?\s*\{[^{}]*\}|\\(qedhere|noindent|medskip|smallskip|bigskip|newline|centering)\b', '', t)

    def cita(m):
        ns = ', '.join(ctx['cites'].get(k.strip(), k.strip()) for k in m.group(2).split(','))
        return '[%s%s]' % (ns, ', ' + m.group(1) if m.group(1) else '')
    t = re.sub(r'\\[a-zA-Z]*cite[a-zA-Z]*\*?\s*(?:\[([^\]]*)\])?\s*(?:\[[^\]]*\])?\s*\{([^{}]+)\}', cita, t)

    def ref(m):
        saida = []
        for k in m.group(2).split(','):
            k = k.strip()
            num = ctx['rotulos'].get(k, '?')
            nome = ctx['nomes'].get(k)          # o rótulo é de um enunciado: escreve o nome junto (é assim que as relações são achadas)
            if m.group(1) == 'eqref':
                saida.append('(%s)' % num)
            elif nome and not re.search(r'(%s)\w*[\s~.]*$' % '|'.join(p for _, p in NOMES), t[max(0, m.start() - 24):m.start()], re.I):
                saida.append('%s %s' % (nome, num))
            else:
                saida.append(num)
        return ', '.join(saida)
    t = re.sub(r'\\(ref|eqref|cref|Cref|autoref|vref)\*?\s*\{([^{}]+)\}', ref, t)
    for env, dentro in (('equation', ''), ('align', 'aligned'), ('gather', 'gathered'), ('multline', 'gathered'), ('eqnarray', 'aligned'), ('displaymath', ''), ('flalign', 'aligned')):
        t = re.sub(r'\\begin\{%s\*?\}(.*?)\\end\{%s\*?\}' % (env, env),
                   lambda m: '\n$$' + (r'\begin{%s}%s\end{%s}' % (dentro, m.group(1).replace(r'\nonumber', '').replace('&=&', '&='), dentro) if dentro else m.group(1)) + '$$\n', t, flags=re.S)
    t = t.replace(r'\[', '\n$$').replace(r'\]', '$$\n').replace(r'\(', '$').replace(r'\)', '$')
    partes = re.split(r'(\$\$.*?\$\$|(?<!\\)\$.*?(?<!\\)\$)', t, flags=re.S)
    for i in range(0, len(partes), 2):          # só fora da matemática
        p = partes[i]
        for _ in range(3):
            p = re.sub(r'\\(?:emph|textbf|textit|textsc|textrm|textsl|texttt|text|mbox|underline)\s*\{((?:[^{}]|\{[^{}]*\})*)\}', r'\1', p)
        p = re.sub(r'\\begin\{(?:itemize|enumerate|description)\}(\[[^\]]*\])?|\\end\{(?:itemize|enumerate|description)\}', '\n', p)
        p = re.sub(r'\\item\s*(?:\[([^\]]*)\])?', lambda m: '\n' + (m.group(1) or '•') + ' ', p)
        p = re.sub(r"``|''", '"', p.replace('~', ' ').replace(r'\,', ' ').replace('---', '—').replace('--', '–'))
        p = re.sub(r'\\(?:it|bf|rm|sc|em|sl|itshape|bfseries|upshape)\b\s*', '', p)
        partes[i] = re.sub(r'(?<!\\)[{}]', '', p)
    t = ''.join(partes)
    t = re.sub(r'[ \t]+', ' ', t)
    t = re.sub(r'(?<!\n)\n(?![\n•(\[$])', ' ', t)          # quebras de linha do código não são parágrafos
    return re.sub(r'\n\s*\n+', '\n\n', t).strip()


# ------------------------------------------------------------------ bibliografia do código
def campos_bib(texto):
    saida = {}
    for m in re.finditer(r'@(\w+)\s*\{\s*([^,\s]+)\s*,', texto):
        if m.group(1).lower() in ('comment', 'string', 'preamble'):
            continue
        fim = texto.find('\n@', m.end())
        corpo, campos = texto[m.end():fim if fim > 0 else len(texto)], {}
        for c in re.finditer(r'(\w+)\s*=\s*', corpo):
            i = c.end()
            if i < len(corpo) and corpo[i] == '{':
                v, _ = grupo(corpo, i)
            else:
                g = re.match(r'"((?:[^"{}]|\{[^{}]*\})*)"|(\d+)', corpo[i:])
                v = (g.group(1) or g.group(2)) if g else None
            if v is not None:
                campos.setdefault(c.group(1).lower(), ' '.join(re.sub(r'[{}]|\\[a-zA-Z]+\s*|\\.', '', v).split()))
        saida[m.group(2)] = campos
    return saida


def bibliografia(corpo, bbl, bibs, cites):
    """itens [n] na forma que o leitor usa; o .bib dá o título e o DOI certos"""
    fonte = bbl if r'\bibitem' in bbl else corpo
    partes = re.split(r'\\bibitem\s*(?:\[(?:[^\[\]]|\[[^\]]*\])*\])?\s*\{([^{}]+)\}', fonte.split(r'\end{thebibliography}')[0])
    brutos = {partes[i].strip(): partes[i + 1] for i in range(1, len(partes) - 1, 2)}
    itens = []
    for k in list(brutos) or list(cites):
        c = bibs.get(k, {})
        texto = brutos.get(k, '')
        texto = re.sub(r'\\(?:href|url)\s*\{([^{}]*)\}', r' \1 ', texto).replace(r'\newblock', ' ').replace('~', ' ')
        texto = ' '.join(re.sub(r'\\[a-zA-Z]+\*?|[{}]|\\.|\$', '', texto).split())
        if not texto:
            texto = '. '.join(x for x in (c.get('author'), c.get('title'), c.get('journal') or c.get('booktitle') or c.get('publisher'), c.get('year')) if x)
        doi = c.get('doi') or (re.search(r'10\.\d{4,9}/[^\s,;]+', texto) or [''])[0].rstrip('.')
        arx = c.get('eprint') if re.match(r'\d{4}\.\d{4,5}|[a-z-]+/\d{7}', c.get('eprint', '')) else ''
        arx = arx or (re.search(r'arXiv[:\s]*(\d{4}\.\d{4,5}|[a-z-]+/\d{7})', texto, re.I) or ['', ''])[1]
        url = 'https://doi.org/' + doi if doi else 'https://arxiv.org/abs/' + arx if arx else c.get('url', '')
        if not url:
            w = re.search(r'https?://[^\s<>"]+', texto)
            url = w.group(0).rstrip('.,;)]') if w else ''
        itens.append({'n': cites.get(k, k), 'texto': texto or k, 'url': url, 'consulta': doi or ('arXiv:' + arx if arx else c.get('title', ''))})
    return itens


# ------------------------------------------------------------------ compilar
def compila(fonte, saida, envs, msg):
    """gera saida/<nome>.pdf; devolve (pdf, avisos). `envs`: ambientes cujo número e página são anotados"""
    exe = shutil.which('pdflatex')
    texto = le(fonte)
    if re.search(r'\\usepackage(\[[^\]]*\])?\{[^}]*(fontspec|polyglossia|unicode-math)', texto) or re.search(r'%\s*!TeX\s+(program|TS-program)\s*=\s*(xe|lua)latex', texto, re.I):
        exe = shutil.which('lualatex' if 'lua' in texto.lower() else 'xelatex') or exe
    if not exe:
        raise ValueError('Não achei um LaTeX instalado (MiKTeX ou TeX Live).')
    saida.mkdir(parents=True, exist_ok=True)
    raiz, nome = fonte.parent, 'artigo'
    for d in raiz.rglob('*'):          # \include{capitulos/um} grava o .aux na mesma subpasta
        if d.is_dir() and len(d.relative_to(raiz).parts) <= 3 and not d.name.startswith('.'):
            (saida / d.relative_to(raiz)).mkdir(parents=True, exist_ok=True)
    for f in (saida / (nome + '.pdf'), saida / (nome + '.tamarks')):
        f.unlink(missing_ok=True)
    ganchos = ''.join(r'\AddToHook{env/%s/end}{\TAmarca{%s}}' % (e, e) for e in sorted(envs))
    codigo = (r'\makeatletter\newwrite\TAsaida\immediate\openout\TAsaida=\jobname.tamarks\relax'
              r'\def\TAmarca#1{\protected@write\TAsaida{}{#1|\@currentlabel|\thepage}}' + ganchos + r'\makeatother\input{' + fonte.name + '}')
    miktex = 'miktex' in subprocess.run([exe, '--version'], capture_output=True, creationflags=SEM_JANELA, timeout=60).stdout.decode('utf-8', 'replace').lower()
    args = [exe, '-interaction=nonstopmode', '-no-shell-escape', '-jobname=' + nome, '-output-directory=' + str(saida)] + (['--disable-installer'] if miktex else []) + [codigo]
    env = dict(os.environ, BIBINPUTS=str(raiz) + os.pathsep, BSTINPUTS=str(raiz) + os.pathsep, TEXINPUTS=str(raiz) + os.pathsep + os.environ.get('TEXINPUTS', ''))

    def roda(cmd, cwd):
        return subprocess.run(cmd, cwd=str(cwd), env=env, capture_output=True, timeout=300, creationflags=SEM_JANELA)
    msg('compilando o LaTeX (1ª passagem)')
    roda(args, raiz)
    aux = saida / (nome + '.aux')
    if aux.exists():
        a = le(aux)
        if r'\bibdata' in a and shutil.which('bibtex'):
            msg('bibliografia (bibtex)'); roda([shutil.which('bibtex'), nome], saida)
        elif (saida / (nome + '.bcf')).exists() and shutil.which('biber'):
            msg('bibliografia (biber)'); roda([shutil.which('biber'), '--input-directory', str(raiz), nome], saida)
    for n in (2, 3):
        msg('compilando o LaTeX (%dª passagem)' % n)
        roda(args, raiz)
    pdf = saida / (nome + '.pdf')
    log = le(saida / (nome + '.log')) if (saida / (nome + '.log')).exists() else ''
    erros = re.findall(r'^! (.+)$', log, re.M)
    if not pdf.exists():
        falta = re.search(r"File `([^']+)' not found", log)
        raise ValueError('O LaTeX não gerou o PDF. ' + ('Falta o arquivo ou pacote %s.' % falta.group(1) if falta else (erros[0] if erros else 'Veja o código.')))
    return pdf, erros[:3]


# ------------------------------------------------------------------ análise (mesmo formato do extrator de PDF)
def pasta_de_saida(dados, fonte):
    return Path(dados) / 'tex' / hashlib.sha1(str(fonte).encode('utf-8')).hexdigest()[:16]


def analisar(fonte, dados, msg=lambda *a: None):
    """(pdf, n_paginas, enunciados, meta, avisos)"""
    fonte = Path(fonte)
    if not fonte.is_file():
        raise ValueError('O arquivo .tex não está mais lá: %s' % fonte)
    raiz = fonte.parent
    tudo = expande(fonte, raiz)
    cabeca, _, corpo = tudo.partition(r'\begin{document}')
    pre = cabeca + locais(cabeca, raiz)
    amb, defs = ambientes(pre + corpo[:0]), macros(pre + corpo)
    itens = acha_enunciados(corpo, amb)
    saida = pasta_de_saida(dados, fonte)
    pdf, erros = compila(fonte, saida, {x['env'] for x in itens}, msg)

    aux = ''.join(le(f) for f in saida.rglob('*.aux'))
    rotulos = dict(re.findall(r'\\newlabel\{([^{}]+)\}\{\{([^{}]*)\}', aux))
    cites = {k: re.sub(r'[{}]', '', v) for k, v in re.findall(r'\\bibcite\{([^{}]+)\}\{\{?([^{}]*)\}', aux)}
    marcas = {}
    if (saida / 'artigo.tamarks').exists():
        for l in le(saida / 'artigo.tamarks').splitlines():
            p = l.split('|')
            if len(p) == 3:
                marcas.setdefault(p[0], []).append((re.sub(r'\\[a-zA-Z]+\s*|[{}]', '', p[1]).strip(), p[2]))
    vez, contagem = {}, {}
    for x in itens:
        nome, tipo, numerado = amb[x['env']]
        i = vez.get(x['env'], 0); vez[x['env']] = i + 1
        achada = marcas.get(x['env'], [])
        x.update(nome=nome, tipo=tipo or 'obs', numero=achada[i][0] if i < len(achada) and numerado and not x['estrela'] else '')
        if not x['numero'] and numerado and not x['estrela']:
            x['numero'] = next((rotulos[r] for r in x['rotulos'] if r in rotulos), '')
    ctx = {'macros': defs, 'cites': cites, 'rotulos': rotulos, 'nomes': {r: x['nome'] for x in itens for r in x['rotulos']}}

    import extrator
    msg('localizando os enunciados no PDF')
    n_pag, do_pdf = extrator.analisar(str(pdf), lambda i, n, fase='': msg(f'{fase} página {i}/{n}'))
    linhas = None
    ens, usados, ultima = [], set(), 1
    for x in itens:
        par = next((e for k, e in enumerate(do_pdf) if k not in usados and e['tipo'] == x['tipo'] and x['numero'] and e['numero'] == x['numero']), None)
        if par is not None:
            usados.add(do_pdf.index(par))
            regioes, pagina = par['regioes'], par['pagina']
        else:          # o leitor de PDF não o separou: acha a linha do título
            if linhas is None:
                import pdfplumber
                with pdfplumber.open(str(pdf)) as d:
                    linhas = [(i + 1, l) for i, p in enumerate(d.pages) for l in extrator.linhas_da_pagina(p)]
            alvo = re.compile(r'^\s*%s\s*%s' % (re.escape(x['nome']), re.escape(x['numero']) + r'\b' if x['numero'] else r'[.(:]'), re.I)
            achou = next(((p, l) for p, l in linhas if p >= ultima and alvo.match(l['texto'])), None)
            pagina = achou[0] if achou else ultima
            regioes = [{'pagina': pagina, 'box': [round(achou[1][k], 1) for k in ('x0', 'top', 'x1', 'bottom')]}] if achou else []
        ultima = max(ultima, pagina)
        ens.append({'tipo': x['tipo'], 'numero': x['numero'], 'rotulo': (x['rotulos'] or [''])[0], 'titulo': texto_limpo(x['titulo'], ctx),
                    'texto': texto_limpo(x['corpo'], ctx), 'prova': texto_limpo(x['prova'], ctx), 'regioes': regioes, 'pagina': pagina})

    bbl = le(saida / 'artigo.bbl') if (saida / 'artigo.bbl').exists() else next((le(f) for f in raiz.glob('*.bbl')), '')
    bibs = {}
    for f in raiz.rglob('*.bib'):
        bibs.update(campos_bib(le(f)))
    pdf.with_suffix('.bib.json').write_text(json.dumps(bibliografia(corpo, sem_comentarios(bbl), bibs, cites), ensure_ascii=False), encoding='utf-8')
    meta = {}
    for campo, cmd in (('titulo', 'title'), ('autor', 'author')):
        m = re.search(r'\\%s\s*(?:\[[^\]]*\])?\s*(?=\{)' % cmd, tudo)
        if m:
            v, _ = grupo(tudo, m.end())
            v = re.sub(r'\\thanks\s*\{(?:[^{}]|\{[^{}]*\})*\}', '', v or '')
            meta[campo] = ' '.join(texto_limpo(re.sub(r'\\\\|\\and\b', ', ', v), ctx).split())[:300]
    return pdf, n_pag, ens, meta, (['O LaTeX acusou: ' + erros[0]] if erros else [])


# ------------------------------------------------------------------ projeto enviado pela janela
def recebe(arquivos, dados):
    """grava os arquivos enviados (ou o conteúdo de um .zip/.tar.gz) numa pasta nova e devolve os documentos principais"""
    conteudo, total = [], 0

    def poe(nome, dados_arq):
        nonlocal total
        partes = [p for p in re.split(r'[\\/]+', nome) if p not in ('', '.')]
        if not partes or '..' in partes or ':' in nome or Path(partes[-1]).suffix.lower() not in EXTENSOES:
            return
        total += len(dados_arq)
        if total > MAX_ENVIO or len(conteudo) > 3000:
            raise ValueError('Projeto grande demais.')
        conteudo.append((partes, dados_arq))
    for a in arquivos:
        nome, b = a['nome'], base64.b64decode(a['b64'])
        baixo = nome.lower()
        if baixo.endswith('.zip'):
            with zipfile.ZipFile(io.BytesIO(b)) as z:
                for i in z.infolist():
                    if not i.is_dir() and i.file_size <= MAX_ENVIO:
                        poe(i.filename, z.read(i))
        elif baixo.endswith(('.tar.gz', '.tgz', '.tar')):
            with tarfile.open(fileobj=io.BytesIO(b)) as z:
                for i in z.getmembers():
                    if i.isfile() and i.size <= MAX_ENVIO:
                        poe(i.name, z.extractfile(i).read())
        elif baixo.endswith('.gz'):          # fonte do arXiv com um arquivo só
            import gzip
            poe(Path(nome).stem + '.tex', gzip.decompress(b))
        else:
            poe(nome, b)
    if not conteudo:
        raise ValueError('Nada de LaTeX nesses arquivos.')
    rotulo = re.sub(r'[^\w.-]+', '_', Path(arquivos[0]['nome']).name.split('.')[0])[:40] or 'projeto'
    marca = hashlib.sha1(b''.join(b'/'.join(p.encode() for p in ps) + d for ps, d in conteudo)).hexdigest()[:8]
    pasta = Path(dados) / 'tex_projetos' / f'{rotulo}-{marca}'
    for partes, b in conteudo:
        f = pasta.joinpath(*partes)
        f.parent.mkdir(parents=True, exist_ok=True)
        f.write_bytes(b)
    achados = principais(pasta)
    if not achados:
        raise ValueError(r'Nenhum arquivo com \documentclass e \begin{document}: envie também o documento principal.')
    return achados


def nome_do_artigo(fonte):
    fonte = Path(fonte)
    return fonte.parent.name.rsplit('-', 1)[0] if fonte.stem.lower() in ('main', 'paper', 'article', 'artigo', 'ms') else fonte.stem
