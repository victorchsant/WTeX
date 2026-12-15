# -*- coding: utf-8 -*-
"""WTeX — conversão entre modelos de documento: artigo (article/amsart…) ⇄ apresentação (beamer).
artigo_para_beamer: cada seção vira seção do beamer; enunciados, provas, figuras, tabelas e equações ganham quadros próprios; textos longos são
repartidos; opcionalmente cada quadro recebe \\note{…} com um rascunho da fala (que o vídeo de slides da guia Animação usa como narração).
beamer_para_artigo: quadros viram seções/parágrafos, blocos viram enunciados ou parágrafos, sobreposições e comandos de slide somem e as notas viram texto."""
import re

PREDEFINIDOS_BEAMER = {'theorem', 'corollary', 'definition', 'definitions', 'fact', 'lemma', 'proof', 'example', 'examples', 'block', 'alertblock', 'exampleblock'}
ENUNCIADOS_PADRAO = {'theorem', 'teorema', 'lemma', 'lema', 'proposition', 'proposicao', 'proposição', 'corollary', 'corolario', 'corolário', 'definition', 'definicao', 'definição',
                     'example', 'exemplo', 'remark', 'observacao', 'observação', 'conjecture', 'conjectura', 'claim', 'fact', 'axiom', 'axioma', 'notation', 'notacao', 'notação', 'problem', 'exercise', 'exercicio', 'exercício'}
PROVAS = {'proof', 'prova', 'demonstracao', 'demonstração'}
MATEMATICOS = {'equation', 'equation*', 'align', 'align*', 'gather', 'gather*', 'multline', 'multline*', 'eqnarray', 'eqnarray*', 'flalign', 'flalign*', 'displaymath'}
REMOVE_NO_BEAMER = ('geometry', 'fancyhdr', 'titlesec', 'titling', 'setspace', 'parskip', 'indentfirst', 'lineno', 'endnotes', 'natbib_x')
NIVEIS = {'part': 0, 'chapter': 1, 'section': 2, 'subsection': 3, 'subsubsection': 4}


# ---------------------------------------------------------------------- utilidades de LaTeX
def tira_comentarios(t):
    return re.sub(r'(?<!\\)%[^\n]*', '', t)


def acha_fim_env(t, i, nome):
    """posição (início, fim) do \\end{nome} que fecha o \\begin{nome} cujo conteúdo começa em i (considera aninhamento)"""
    p = re.compile(r'\\(begin|end)\{' + re.escape(nome) + r'\}')
    n = 1
    for m in p.finditer(t, i):
        n += 1 if m.group(1) == 'begin' else -1
        if n == 0:
            return m.start(), m.end()
    return len(t), len(t)


def le_grupo(t, i):
    """texto dentro do {…} que abre em t[i] e a posição depois dele"""
    d, j = 0, i
    while j < len(t):
        c = t[j]
        if c == '\\':
            j += 2
            continue
        if c == '{':
            d += 1
        elif c == '}':
            d -= 1
            if d == 0:
                return t[i + 1:j], j + 1
        j += 1
    return t[i + 1:], len(t)


def le_opcional(t, i):
    """[…] logo em i (com espaços antes); devolve (texto|None, nova posição)"""
    m = re.compile(r'\s*\[').match(t, i)
    if not m:
        return None, i
    d, j = 0, m.end() - 1
    while j < len(t):
        if t[j] == '[':
            d += 1
        elif t[j] == ']':
            d -= 1
            if d == 0:
                return t[m.end():j], j + 1
        elif t[j] == '{':
            _, j = le_grupo(t, j)
            continue
        j += 1
    return None, i


def texto_simples(t, limite=0):
    """tira comandos e deixa só o texto corrido (para notas de fala); contas viram "[fórmula]\""""
    t = re.sub(r'\\\[.*?\\\]', ' [fórmula] ', t, flags=re.S)
    t = re.sub(r'\$\$.*?\$\$', ' [fórmula] ', t, flags=re.S)
    t = re.sub(r'\$[^$]*\$', '[fórmula]', t)
    t = re.sub(r'\\begin\{(equation|align|gather|multline|eqnarray)\*?\}.*?\\end\{\1\*?\}', ' [fórmula] ', t, flags=re.S)
    t = re.sub(r'\\(label|ref|eqref|cite[a-z]*|footnote|index)\s*(\[[^\]]*\])?\{[^}]*\}', '', t)
    t = re.sub(r'\\(emph|textbf|textit|texttt|textsc|underline|alert|structure)\{([^{}]*)\}', r'\2', t)
    t = re.sub(r'\\[a-zA-Z]+\*?(\[[^\]]*\])?', ' ', t)
    t = re.sub(r'[{}~]', ' ', t)
    t = re.sub(r'\s+', ' ', t).strip()
    if limite and len(t) > limite:
        corte = t.rfind('. ', 0, limite)
        t = t[:corte + 1] if corte > limite // 2 else t[:limite].rsplit(' ', 1)[0] + '…'
    return t


def divide_frases(t):
    return [s.strip() for s in re.split(r'(?<=[.!?])\s+(?=[A-ZÁÉÍÓÚÂÊÔÃÕÇ\\$(])', t) if s.strip()]


# ---------------------------------------------------------------------- análise do artigo
def separa_documento(t):
    """(preâmbulo, corpo, fim) em torno de \\begin{document}…\\end{document}"""
    m = re.search(r'\\begin\{document\}', t)
    if not m:
        return t, '', ''
    fim = t.rfind('\\end{document}')
    return t[:m.start()], t[m.end():fim if fim > m.end() else len(t)], t[fim:] if fim > 0 else ''


def blocos(corpo):
    """lista de blocos do corpo: ('sec', nivel, titulo, estrela) · ('env', nome, opt, conteudo) · ('par', texto) · ('cmd', texto)"""
    saida, i, n = [], 0, len(corpo)
    corpo = tira_comentarios(corpo)
    n = len(corpo)
    pad_sec = re.compile(r'\\(part|chapter|section|subsection|subsubsection)(\*?)\s*(?:\[[^\]]*\])?\s*\{')
    pad_env = re.compile(r'\\begin\{([^}]+)\}')
    pad_cmd = re.compile(r'\\(maketitle|tableofcontents|listoffigures|listoftables|newpage|clearpage|bibliography|bibliographystyle|printbibliography|appendix|noindent|centering)\b')
    while i < n:
        while i < n and corpo[i] in ' \t\r\n':
            i += 1
        if i >= n:
            break
        m = pad_sec.match(corpo, i)
        if m:
            tit, j = le_grupo(corpo, m.end() - 1)
            rot = re.match(r'\s*\\label\{[^}]*\}', corpo[j:])
            saida.append(('sec', NIVEIS[m.group(1)], tit.strip(), bool(m.group(2)), rot.group(0).strip() if rot else ''))
            i = j + (rot.end() if rot else 0)
            continue
        m = pad_env.match(corpo, i)
        if m:
            nome = m.group(1)
            ini = m.end()
            opt, ini2 = le_opcional(corpo, ini) if nome not in ('thebibliography', 'tabular', 'verbatim', 'lstlisting') else (None, ini)
            a, b = acha_fim_env(corpo, ini2, nome)
            saida.append(('env', nome, opt, corpo[ini2:a].strip('\n'), corpo[i:b]))
            i = b
            continue
        if corpo.startswith('\\[', i):
            fim = corpo.find('\\]', i)
            fim = fim + 2 if fim > 0 else n
            saida.append(('env', 'displaymath', None, corpo[i + 2:fim - 2].strip(), corpo[i:fim]))
            i = fim
            continue
        m = pad_cmd.match(corpo, i)
        if m:
            fim = i + m.end() - i
            g = re.compile(r'(\s*\{[^}]*\})?').match(corpo, fim)
            fim = g.end()
            saida.append(('cmd', corpo[i:fim].strip()))
            i = fim
            continue
        # parágrafo: até linha em branco ou próximo bloco
        j = i
        while j < n:
            if corpo.startswith('\n', j) and re.match(r'\n[ \t]*\n', corpo[j:]):
                break
            if corpo[j] == '\\' and (pad_sec.match(corpo, j) or pad_env.match(corpo, j) or corpo.startswith('\\[', j)) and j > i:
                break
            j += 1
        saida.append(('par', corpo[i:j].strip()))
        i = j
    return [b for b in saida if not (b[0] == 'par' and not b[1])]


# ---------------------------------------------------------------------- artigo → beamer
def _preambulo_beamer(pre, op):
    linhas, nomes_thm = [], []
    for l in pre.split('\n'):
        s = l.strip()
        if re.match(r'\\documentclass', s):
            continue
        m = re.match(r'\\usepackage(\[[^\]]*\])?\{([^}]*)\}', s)
        if m and any(p.strip() in REMOVE_NO_BEAMER for p in m.group(2).split(',')) and ',' not in m.group(2):
            continue
        if re.match(r'\\(pagestyle|thispagestyle|setlength\{\\(parindent|parskip|textwidth|textheight|oddsidemargin|evensidemargin|topmargin)\}|numberwithin|renewcommand\{\\(baselinestretch|theenumi|labelenumi)\})', s):
            continue
        m = re.match(r'\\newtheorem\*?\{([^}]+)\}', s)
        if m:
            nomes_thm.append(m.group(1))
            if m.group(1) in PREDEFINIDOS_BEAMER:
                linhas.append('% (comentado: o beamer já define este ambiente) ' + l)
                continue
            if '[' in s.split('}', 1)[1][:3] if '}' in s else False:
                pass
            # contadores atrelados a outro ambiente (ex.: [teorema]) ou a seção não existem no beamer da mesma forma: simplifica
            l = re.sub(r'(\\newtheorem\*?\{[^}]+\})\[[^\]]*\]', r'\1', l)
            l = re.sub(r'(\{[^}]*\})\[(section|chapter|subsection)\]\s*$', r'\1', l)
        linhas.append(l)
    cab = ['\\documentclass[aspectratio=169%s]{beamer}' % (',' + op['opcoes_classe'] if op.get('opcoes_classe') else '')]
    tema = op.get('tema', 'Madrid')
    extra = ['\\usetheme{%s}' % tema, '\\setbeamertemplate{navigation symbols}{}', '\\setbeamertemplate{theorems}[numbered]']
    if op.get('numero_quadro', True):
        extra.append('\\setbeamertemplate{footline}[frame number]')
    rotulos = {n.lower(): r for n, r in re.findall(r'\\newtheorem\*?\{(\w+)\}(?:\[[^\]]*\])?\{([^}]*)\}', pre)}
    return '\n'.join(cab + linhas + extra), nomes_thm, rotulos


class _Quadros:
    def __init__(self, op):
        self.op = op
        self.lista = []
        self.sec = ''
        self.sub = ''
        self.atual = None
        self.peso = 0

    def novo(self, titulo=None, fragil=False, quebra=False):
        t = titulo if titulo is not None else (self.sub or self.sec or '')
        self.atual = {'titulo': t, 'corpo': [], 'notas': [], 'fragil': fragil, 'quebra': quebra, 'cont': 0}
        self.lista.append(self.atual)
        self.peso = 0
        return self.atual

    def garante(self, peso):
        cap = self.op.get('capacidade', 900)
        if self.atual is None or (self.peso + peso > cap and self.peso > 0):
            cont = self.atual['cont'] + 1 if (self.atual and self.atual['titulo'] == (self.sub or self.sec) and self.peso > 0) else 0
            self.novo()
            self.atual['cont'] = cont
            if cont:
                self.atual['titulo'] += ' (cont.)'
        self.peso += peso
        return self.atual


def artigo_para_beamer(texto, op=None):
    """devolve {'texto', 'quadros', 'avisos'}; opções: nivel_secao, enunciado_proprio, provas ('quadro'|'omitir'), notas (bool), tema, capacidade, secao_titulo, sumario, bibliografia"""
    op = dict({'provas': 'quadro', 'notas': False, 'tema': 'Madrid', 'capacidade': 900, 'secao_titulo': False, 'sumario': True, 'bibliografia': True, 'nota_max': 420}, **(op or {}))
    texto = texto.replace('\r\n', '\n')
    pre, corpo, _ = separa_documento(texto)
    if re.search(r'\\documentclass(\[[^\]]*\])?\{beamer\}', pre):
        raise ValueError('O documento já é uma apresentação beamer.')
    novo_pre, nomes_thm, rotulos = _preambulo_beamer(pre, op)
    enunciados = {n.lower() for n in nomes_thm} | ENUNCIADOS_PADRAO
    corpo = re.sub(r'\\(?:sub)?paragraph\*?\{([^{}]*)\}', r'\\textbf{\1}.', corpo)
    Q = _Quadros(op)
    avisos = []
    titulo_resumo = ''
    for b in blocos(corpo):
        tp = b[0]
        if tp == 'cmd':
            c = b[1]
            if c.startswith('\\maketitle'):
                Q.lista.append({'titulo': None, 'corpo': ['\\titlepage'], 'notas': ['Apresentação do trabalho: título, autores e data.'] if op['notas'] else [], 'fragil': False, 'quebra': False, 'cont': 0, 'especial': 'titulo'})
            elif c.startswith('\\tableofcontents') and op['sumario']:
                Q.lista.append({'titulo': 'Sumário', 'corpo': ['\\tableofcontents'], 'notas': ['Roteiro do que veremos a seguir.'] if op['notas'] else [], 'fragil': False, 'quebra': False, 'cont': 0})
            elif c.startswith('\\bibliography{') and op['bibliografia']:
                Q.lista.append({'titulo': 'Referências', 'corpo': [re.sub(r'^\\bibliography', '\\\\bibliography', c)], 'notas': [], 'fragil': False, 'quebra': True, 'cont': 0, 'bib': True})
            elif c.startswith('\\bibliographystyle'):
                Q.estilo_bib = c
            continue
        if tp == 'sec':
            _, nivel, tit, estrela, rot = b
            if nivel <= 2:
                Q.sec, Q.sub = tit, ''
                Q.lista.append({'titulo': None, 'corpo': ['\\section%s{%s}' % ('*' if estrela else '', tit)], 'notas': [], 'fragil': False, 'quebra': False, 'cont': 0, 'especial': 'secao'})
                if op['secao_titulo']:
                    Q.lista.append({'titulo': tit, 'corpo': ['\\centering\\Large %s' % tit], 'notas': ['Começamos a seção: %s.' % texto_simples(tit)] if op['notas'] else [], 'fragil': False, 'quebra': False, 'cont': 0})
            else:
                Q.sub = tit
                Q.lista.append({'titulo': None, 'corpo': ['\\subsection%s{%s}' % ('*' if estrela else '', tit)], 'notas': [], 'fragil': False, 'quebra': False, 'cont': 0, 'especial': 'secao'})
            Q.atual = None
            Q.peso = 0
            continue
        if tp == 'par':
            txt = b[1]
            frases = divide_frases(txt) if len(txt) > op['capacidade'] else [txt]
            for f in frases:
                q = Q.garante(len(f))
                q['corpo'].append(f)
                q['notas'].append(f)
            continue
        _, nome, opt, cont, bruto = b
        nl = nome.lower()
        if nl in enunciados:
            q = Q.novo(titulo=None)
            q['titulo'] = (rotulos.get(nl) or nome.replace('_', ' ').capitalize()) + (' (%s)' % texto_simples(opt) if opt else '')
            q['corpo'].append(bruto)
            q['notas'].append(('Enunciado. ' + (opt + '. ' if opt else '')) + cont)
            Q.atual, Q.peso = None, 0
        elif nl in PROVAS:
            if op['provas'] == 'omitir':
                continue
            q = Q.novo(titulo='Demonstração' + ((' — ' + (Q.sub or Q.sec)) if (Q.sub or Q.sec) else ''), quebra=True)
            q['corpo'].append(bruto)
            q['notas'].append(cont)
            Q.atual, Q.peso = None, 0
        elif nl in ('abstract', 'resumo'):
            q = Q.novo(titulo='Resumo' if re.search(r'brazil|portuguese|spanish|french', pre) else 'Abstract')
            q['corpo'].append(cont)
            q['notas'].append(cont)
            Q.atual, Q.peso = None, 0
        elif nl in ('figure', 'figure*', 'table', 'table*'):
            q = Q.novo(titulo=(Q.sub or Q.sec or ('Figura' if 'figure' in nl else 'Tabela')))
            cap = re.search(r'\\caption\{', cont)
            q['corpo'].append(bruto)
            if cap:
                q['notas'].append('Observe a %s: ' % ('figura' if 'figure' in nl else 'tabela') + texto_simples(le_grupo(cont, cap.end() - 1)[0]))
            Q.atual, Q.peso = None, 0
        elif nl == 'thebibliography':
            q = Q.novo(titulo='Referências', quebra=True)
            q['corpo'].append(bruto)
            Q.atual, Q.peso = None, 0
        elif nl in ('verbatim', 'lstlisting', 'minted', 'Verbatim'.lower()):
            q = Q.novo(fragil=True)
            q['corpo'].append(bruto)
            Q.atual, Q.peso = None, 0
        elif nl in MATEMATICOS or nl == 'displaymath':
            q = Q.garante(150 + 40 * cont.count('\\\\'))
            q['corpo'].append(bruto)
            q['notas'].append('[fórmula]')
        else:
            q = Q.garante(150 + len(cont) // 2)
            q['corpo'].append(bruto)
            q['notas'].append(cont)
    saida = [novo_pre, '', '\\begin{document}']
    n_quadros = 0
    for q in Q.lista:
        if q.get('especial') == 'secao':
            saida.append(q['corpo'][0])
            continue
        if q.get('especial') == 'titulo':
            saida += ['\\begin{frame}', '  \\titlepage'] + (['  \\note{%%wtex-auto\n    %s}' % q['notas'][0]] if q['notas'] else []) + ['\\end{frame}', '']
            n_quadros += 1
            continue
        if not q['corpo']:
            continue
        op_q = []
        if q['fragil']:
            op_q.append('fragile')
        if q['quebra']:
            op_q.append('allowframebreaks')
        saida.append('\\begin{frame}%s%s' % ('[' + ','.join(op_q) + ']' if op_q else '', '{%s}' % q['titulo'] if q['titulo'] else ''))
        for c in q['corpo']:
            c = c if q['fragil'] else re.sub(r'(?m)^[ \t]+', '', c)
            saida.append('  ' + c.replace('\n', '\n  '))
        if op['notas'] and q['notas'] and not q['fragil']:
            fala = texto_simples(' '.join(q['notas']), op['nota_max'])
            if fala:
                saida.append('  \\note{%%wtex-auto\n    %s}' % fala)
        saida += ['\\end{frame}', '']
        n_quadros += 1
    saida.append('\\end{document}')
    if not any(q.get('especial') == 'titulo' for q in Q.lista):
        avisos.append('O artigo não tem \\maketitle: o beamer ficou sem quadro de título.')
    return {'texto': '\n'.join(saida) + '\n', 'quadros': n_quadros, 'avisos': avisos}


# ---------------------------------------------------------------------- beamer → artigo
def _limpa_slide(t):
    t = re.sub(r'\\(pause|vfill|vspace\*?\{[^}]*\}|hfill|bigskip|medskip|smallskip)\b', '', t)
    t = re.sub(r'<[0-9,\-+|:.a-z\s]*>', '', t)          # sobreposições <1-> <2,3>
    t = re.sub(r'\\(only|onslide|uncover|visible|invisible|alt|temporal)\s*(<[^>]*>)?\{', r'{', t)
    t = re.sub(r'\\(alert|structure)\{', r'\\emph{', t)
    t = re.sub(r'\\(tiny|scriptsize|footnotesize|small|large|Large|LARGE|huge|Huge)\b', '', t)
    t = re.sub(r'\\begin\{center\}\s*\\end\{center\}', '', t)
    return t


def _blocos_slide(t, op):
    """converte o conteúdo de um quadro em texto de artigo"""
    saida, i, n = [], 0, len(t)
    pad_env = re.compile(r'\\begin\{([^}]+)\}')
    while i < n:
        m = pad_env.search(t, i)
        if not m:
            saida.append(t[i:])
            break
        saida.append(t[i:m.start()])
        nome = m.group(1)
        ini = m.end()
        a, b = acha_fim_env(t, ini, nome)
        cont = t[ini:a]
        if nome in ('block', 'alertblock', 'exampleblock'):
            tit, j = (le_grupo(cont, cont.index('{')) if '{' in cont[:3] or cont.lstrip().startswith('{') else ('', 0)) if cont.lstrip().startswith('{') else ('', 0)
            if cont.lstrip().startswith('{'):
                k = cont.index('{')
                tit, j = le_grupo(cont, k)
                cont = cont[j:]
            saida.append('\\paragraph{%s} %s' % (tit.strip(), _blocos_slide(cont, op).strip()) if tit.strip() else _blocos_slide(cont, op))
        elif nome in ('columns', 'column'):
            c2 = cont
            if nome == 'column':
                g = re.match(r'\s*(\[[^\]]*\])?\s*\{[^}]*\}', c2)
                c2 = c2[g.end():] if g else c2
            saida.append(_blocos_slide(c2, op))
        elif nome == 'frame':
            saida.append(cont)
        elif nome in ('theorem', 'lemma', 'definition', 'corollary', 'example', 'proof', 'fact', 'examples', 'definitions'):
            saida.append(t[m.start():b])
        else:
            saida.append(t[m.start():b])
        i = b
    return ''.join(saida)


def beamer_para_artigo(texto, op=None):
    op = dict({'titulos': 'subsecao', 'notas': 'texto', 'margem': '2.5cm', 'sumario': True}, **(op or {}))
    texto = texto.replace('\r\n', '\n')
    pre, corpo, _ = separa_documento(texto)
    if not re.search(r'\\documentclass(\[[^\]]*\])?\{beamer\}', pre):
        raise ValueError('O documento não é uma apresentação beamer.')
    linhas = []
    tem_geom = tem_graphicx = False
    for l in pre.split('\n'):
        s = l.strip()
        if re.match(r'\\documentclass', s):
            continue
        if s.startswith('\\subtitle'):
            sub = le_grupo(s, s.index('{'))[0] if '{' in s else ''
            linhas.append('% subtítulo da apresentação: ' + sub)
            continue
        if re.match(r'\\(usetheme|usecolortheme|usefonttheme|useinnertheme|useoutertheme|setbeamer\w*|beamertemplatenavigationsymbolsempty|AtBeginSection|AtBeginSubsection|institute\b)', s):
            if s.startswith('\\institute'):
                linhas.append(s.replace('\\institute', '\\thanks', 1) if False else '% ' + s)
            continue
        if re.match(r'\\usepackage(\[[^\]]*\])?\{[^}]*(beamerthemeX)[^}]*\}', s):
            continue
        if 'geometry' in s:
            tem_geom = True
        if 'graphicx' in s:
            tem_graphicx = True
        linhas.append(l)
    cab = ['\\documentclass[11pt,a4paper]{article}'] + linhas
    if not tem_geom:
        cab.append('\\usepackage[margin=%s]{geometry}' % op['margem'])
    if not tem_graphicx:
        cab.append('\\usepackage{graphicx}')
    if not re.search(r'amsthm', pre) and re.search(r'\\begin\{(theorem|lemma|definition|corollary|proof|example)\}', corpo):
        cab.append('\\usepackage{amsthm}')
        cab += ['\\newtheorem{theorem}{Teorema}', '\\newtheorem{lemma}[theorem]{Lema}', '\\newtheorem{corollary}[theorem]{Corolário}', '\\theoremstyle{definition}', '\\newtheorem{definition}[theorem]{Definição}', '\\newtheorem{example}[theorem]{Exemplo}']
        if re.search(r'babel', pre):
            pass
    cab = [l for l in cab if not re.match(r'\s*\\newtheorem\{(theorem|lemma|corollary|definition|example|fact)\}', l) or 'amsthm' not in pre] if False else cab
    out = ['\n'.join(cab), '', '\\begin{document}']
    corpo = corpo.replace('\\note{%wtex-auto', '\\note{@@AUTO@@')
    corpo = tira_comentarios(corpo)
    i, n, avisos, quadros = 0, len(corpo), [], 0
    secao_atual = ['']
    secoes = re.compile(r'\\(section|subsection|subsubsection)\*?\s*\{')
    pad = re.compile(r'\\frame\s*\{|\\begin\{frame\}|\\(section|subsection|subsubsection)\*?\s*(?:\[[^\]]*\])?\s*\{|\\(tableofcontents|titlepage|maketitle)\b|\\begin\{thebibliography\}|\\bibliography\{[^}]*\}|\\bibliographystyle\{[^}]*\}|\\appendix\b')
    while i < n:
        m = pad.search(corpo, i)
        if not m:
            break
        s = m.group(0)
        if s.startswith('\\frame'):
            conteudo, fim = le_grupo(corpo, m.end() - 1)
            titulo = ''
            opt = None
        elif s.startswith('\\begin{frame}'):
            opt, j = le_opcional(corpo, m.end())
            titulo = ''
            while True:
                g = re.compile(r'\s*\{').match(corpo, j)
                if not g:
                    break
                tt, j2 = le_grupo(corpo, g.end() - 1)
                titulo = titulo or tt
                j = j2
            a, b = acha_fim_env(corpo, j, 'frame')
            conteudo, fim = corpo[j:a], b
        elif m.group(1) in ('section', 'subsection', 'subsubsection'):
            tit, fim = le_grupo(corpo, m.end() - 1)
            out.append('\\%s{%s}' % (m.group(1), tit))
            secao_atual[0] = tit.strip()
            i = fim
            continue
        elif m.group(2) == 'tableofcontents':
            if op['sumario']:
                out.append('\\tableofcontents\n')
            i = m.end()
            continue
        elif m.group(2) in ('maketitle', 'titlepage'):
            out.append('\\maketitle\n')
            i = m.end()
            continue
        elif s.startswith('\\begin{thebibliography}'):
            fim = acha_fim_env(corpo, m.end(), 'thebibliography')[1]
            out.append(corpo[m.start():fim])
            i = fim
            continue
        elif s.startswith('\\bibliography{') or s.startswith('\\bibliographystyle'):
            out.append(s)
            i = m.end()
            continue
        elif s.startswith('\\appendix'):
            out.append('\\appendix')
            i = m.end()
            continue
        else:
            i = m.end()
            continue
        i = fim
        # título e conteúdo do quadro
        mt = re.search(r'\\frametitle\s*\{', conteudo)
        if mt:
            titulo = titulo or le_grupo(conteudo, mt.end() - 1)[0]
            g, fimt = le_grupo(conteudo, mt.end() - 1)
            conteudo = conteudo[:mt.start()] + conteudo[fimt:]
        mt = re.search(r'\\framesubtitle\s*\{', conteudo)
        if mt:
            g, fimt = le_grupo(conteudo, mt.end() - 1)
            conteudo = conteudo[:mt.start()] + conteudo[fimt:]
        # notas de fala
        notas = []
        for mn in list(re.finditer(r'\\note\s*(?:<[^>]*>)?(?:\[[^\]]*\])?\s*\{', conteudo))[::-1]:
            g, fn = le_grupo(conteudo, mn.end() - 1)
            if not g.lstrip().startswith('@@AUTO@@'):
                notas.append(g.strip())
            conteudo = conteudo[:mn.start()] + conteudo[fn:]
        notas.reverse()
        if re.search(r'\\titlepage', conteudo):
            out.append('\\maketitle\n')
            continue
        if re.search(r'\\tableofcontents', conteudo) and len(re.sub(r'\\[a-z]+(\[[^\]]*\])?', '', conteudo).strip()) < 5:
            if op['sumario']:
                out.append('\\tableofcontents\n')
            continue
        conteudo = _limpa_slide(conteudo)
        conteudo = _blocos_slide(conteudo, op)
        # imagens soltas viram figuras
        def envolve_figura(mf):
            return '\\begin{figure}[h]\n\\centering\n%s\n\\end{figure}' % mf.group(0)
        if '\\begin{figure}' not in conteudo:
            conteudo = re.sub(r'\\includegraphics(\[[^\]]*\])?\{[^}]*\}', lambda mf: envolve_figura(mf), conteudo)
        conteudo = re.sub(r'\n[ \t]*\n[ \t]*\n+', '\n\n', conteudo).strip()
        if not conteudo and not notas:
            continue
        bloco = []
        eh_resumo = re.fullmatch(r'\s*(resumo|abstract|resumen|résumé)\s*', titulo, re.I)
        if eh_resumo:
            bloco.append('\\begin{abstract}\n%s\n\\end{abstract}' % conteudo)
            conteudo = ''
        elif titulo.strip() and titulo.strip() != secao_atual[0]:
            if op['titulos'] == 'subsecao':
                bloco.append('\\subsection*{%s}' % titulo.strip())
            elif op['titulos'] == 'paragrafo':
                bloco.append('\\paragraph{%s}' % titulo.strip())
        if conteudo:
            bloco.append(conteudo if 'verbatim' in conteudo else re.sub(r'(?m)^[ \t]+', '', conteudo))
        if notas and op['notas'] == 'texto':
            bloco.append('\n\n'.join(notas))
        elif notas and op['notas'] == 'comentario':
            bloco.append('\n'.join('% ' + x.replace('\n', '\n% ') for x in notas))
        out.append('\n\n'.join(bloco) + '\n')
        quadros += 1
    out.append('\\end{document}')
    return {'texto': '\n'.join(out) + '\n', 'quadros': quadros, 'avisos': avisos}


def tipo_do_documento(texto):
    m = re.search(r'\\documentclass(?:\[[^\]]*\])?\{([^}]*)\}', tira_comentarios(texto))
    cl = m.group(1).strip() if m else ''
    return {'classe': cl, 'tipo': 'beamer' if cl == 'beamer' else ('artigo' if cl else 'desconhecido')}


def converte(texto, direcao=None, op=None):
    t = tipo_do_documento(texto)
    direcao = direcao or ('para_artigo' if t['tipo'] == 'beamer' else 'para_beamer')
    r = beamer_para_artigo(texto, op) if direcao == 'para_artigo' else artigo_para_beamer(texto, op)
    r['direcao'] = direcao
    r['origem'] = t
    return r
