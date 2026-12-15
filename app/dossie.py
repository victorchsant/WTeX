"""WTeX — Etapa 7: dossiê de revisão para quem faz a checagem secundária de um .tex.
Tudo local e determinístico (sem IA, sem internet). Gera, a partir do documento:
  markdown   dossiê completo (visão geral, notação, definições, mapa de resultados, ordem de leitura, pontos a verificar, lista de checagem)
  tex        o mesmo dossiê como documento LaTeX compilável
  lean       esqueleto Lean 4 (um `theorem … := by sorry` por enunciado, com o enunciado em LaTeX e o esboço da prova nos comentários)
  prompt     texto pronto para colar numa IA (Claude etc.) pedindo a revisão, com o dossiê anexado
Módulo separável: só depende de ferramentas.py (revisão) e, opcionalmente, ferr_extra.py (projetos com \\input) e conferir.py."""
import re
from collections import Counter, defaultdict
from pathlib import Path

import ferramentas as F

# ---------------------------------------------------------------------- sinais que merecem olhar do revisor
LACUNAS = [  # (padrão, rótulo)  — afirmações que costumam esconder um passo não feito
    (r'\b(?:é|e|se[a-z]*)\s+(?:claro|óbvio|obvio|evidente|trivial)\b|\b(?:claramente|obviamente|trivialmente|evidentemente|facilmente|imediatamente)\b|\b(?:clearly|obviously|trivially|evidently|easily|immediately)\b|\bit is (?:easy|clear|obvious)\b|\b(?:easy|straightforward) to (?:see|check|verify)\b|\bsegue\s+(?:facilmente|imediatamente|diretamente)\b|\bfollows (?:easily|immediately|directly)\b', 'passo dado como óbvio'),
    (r'\banalogamente\b|\bsimilarly\b|\bde modo (?:análogo|semelhante)\b|\bde forma (?:análoga|semelhante)\b|\bthe (?:other|remaining) case[s]? (?:is|are) (?:similar|analogous)\b|\bos demais casos\b|\bcaso restante\b', 'caso tratado “por analogia”'),
    (r'\bdeixamos\b|\bfica (?:como )?exerc[ií]cio\b|\bleft (?:to|as an exercise for) the reader\b|\bexercise for the reader\b|\bomitimos\b|\bomitted\b|\bwe omit\b', 'passo deixado para o leitor'),
    (r'\bsem perda de generalidade\b|\bwithout loss of generality\b|\bwlog\b|\bs\.p\.g\b|\bpor simetria\b|\bby symmetry\b', 'redução (sem perda de generalidade / simetria) a justificar'),
    (r'\bé (?:bem )?conhecido\b|\bwell[- ]known\b|\bé sabido\b|\bé um resultado clássico\b|\bstandard (?:argument|result|fact)\b|\bargumento padrão\b|\bresultado padrão\b|\bpor um argumento (?:padrão|usual)\b|\bas is well known\b|\bcomo (?:se )?sabe\b', 'apoio em resultado “conhecido” sem citação'),
]
FERRAMENTAS = [  # (padrão, nome, o que conferir)
    (r'fubini|tonelli', 'Fubini/Tonelli', 'integrabilidade (ou positividade) que justifica trocar a ordem das integrais'),
    (r'converg[eê]ncia dominada|dominated convergence|\blebesgue\b.*converg|teorema de lebesgue', 'Convergência dominada', 'existência da dominante integrável'),
    (r'converg[eê]ncia monótona|monotone convergence|beppo', 'Convergência monótona', 'monotonicidade e positividade'),
    (r'\bfatou\b', 'Lema de Fatou', 'não negatividade das funções'),
    (r'troca(?:r|mos)? (?:o )?(?:limite|a ordem)|interchang\w+|inverter (?:a ordem|limite)|passa(?:r|mos)? (?:o )?limite (?:para dentro|sob)', 'Troca de limites/operações', 'hipótese que autoriza a troca (uniformidade, domínio, …)'),
    (r'h[öo]lder', 'Hölder', 'expoentes conjugados e integrabilidade dos fatores'),
    (r'cauchy[-–— ]schwarz|schwarz', 'Cauchy–Schwarz', 'espaço com produto interno'),
    (r'\bjensen\b', 'Jensen', 'convexidade/concavidade e medida de probabilidade'),
    (r'minkowski', 'Minkowski', 'norma p com p ≥ 1'),
    (r'\bgr[öo]nwall|gronwall', 'Gronwall', 'sinal e regularidade das funções'),
    (r'hahn[-–— ]banach', 'Hahn–Banach', 'espaço vetorial normado e subespaço'),
    (r'ponto fixo|fixed[- ]point|banach.*contra[çc]|contraction', 'Ponto fixo / contração', 'espaço completo e constante de contração < 1'),
    (r'zorn|axioma da escolha|axiom of choice|\bescolha dependente', 'Axioma da escolha / Zorn', 'necessidade real do axioma'),
    (r'arzel[àa]|ascoli', 'Arzelà–Ascoli', 'compacidade e equicontinuidade'),
    (r'bolzano|heine[-–— ]borel|compacidade|compactness|compacto', 'Compacidade', 'o conjunto é realmente compacto'),
    (r'teorema do valor (?:m[ée]dio|intermedi[áa]rio)|mean value theorem|intermediate value', 'Valor médio/intermediário', 'continuidade (e derivabilidade) no intervalo'),
    (r'indu[çc][ãa]o|induction', 'Indução', 'base, passo e a hipótese de indução usada corretamente'),
    (r'contradi[çc][ãa]o|absurdo|contradiction', 'Redução ao absurdo', 'a negação foi feita corretamente'),
    (r'l.hospital|l.h[ôo]pital', 'L’Hôpital', 'forma indeterminada e existência do limite da razão das derivadas'),
    (r'taylor', 'Taylor', 'regularidade e resto'),
    (r'teorema da divergência|divergence theorem|green|stokes', 'Divergência/Green/Stokes', 'regularidade do domínio e do campo'),
    (r'parseval|plancherel', 'Parseval/Plancherel', 'normalização da transformada'),
]
CMD_NOVOS = re.compile(r'\\(?:re)?newcommand\*?\s*\{?(\\[A-Za-z]+)\}?\s*(\[\d\])?\s*(\[[^\]]*\])?\s*\{', re.S)
DEF_ENVS = {'definition', 'definicao', 'definição', 'defn', 'defi', 'notation', 'notacao', 'convention'}


def _slug(s):
    s = re.sub(r'[^A-Za-z0-9_]+', '_', s).strip('_')
    return s or 'x'


def _limpa_ws(s):
    return re.sub(r'\n{3,}', '\n\n', re.sub(r'[ \t]+', ' ', s)).strip()


def _frases(corpo):
    """divide o texto em 'passos' (frases ou linhas de equação) para o esboço"""
    t = re.sub(r'\\label\s*\{[^}]*\}', '', corpo)
    guarda = []

    def protege(m):                                              # a matemática não pode ser cortada no meio
        guarda.append(re.sub(r'\s+', ' ', m.group(0)))
        return '\x00%d\x00' % (len(guarda) - 1)
    t = re.sub(r'\\begin\{(equation|align|gather|multline|eqnarray|displaymath)(\*?)\}.*?\\end\{\1\2\}|\$\$.*?\$\$|\\\[.*?\\\]|(?<!\\)\$[^$]*\$', protege, t, flags=re.S)
    partes = re.split(r'(?<=[.!?])\s+(?=[A-ZÀ-Ý\x00\\])|\n\s*\n', t)
    volta = lambda s: re.sub(r'\x00(\d+)\x00', lambda m: guarda[int(m.group(1))], s)
    return [_limpa_ws(volta(p)) for p in partes if len(_limpa_ws(volta(p))) > 3]


def _acha_fim(sem, ini, nome):
    ab, fe = re.compile(r'\\begin\{' + re.escape(nome) + r'\}'), re.compile(r'\\end\{' + re.escape(nome) + r'\}')
    d, pos = 1, ini
    while True:
        a, f = ab.search(sem, pos), fe.search(sem, pos)
        if not f:
            return None
        if a and a.start() < f.start():
            d += 1; pos = a.end()
        else:
            d -= 1; pos = f.end()
            if d == 0:
                return f
    return None


def _analisa_texto(corpo):
    """sinais de revisão dentro de um trecho: lacunas prováveis, ferramentas usadas, citações e referências"""
    plano = re.sub(r'\\(?:label|ref|eqref|cref|Cref|cite[a-z]*|autoref)\*?\s*(?:\[[^\]]*\])?\s*\{[^}]*\}', ' ', corpo)
    baixo = plano.lower()
    lac = []
    for pad, rot in LACUNAS:
        for m in re.finditer(pad, baixo):
            ini = max(0, m.start() - 50); fim = min(len(plano), m.end() + 50)
            lac.append({'tipo': rot, 'trecho': '…' + _limpa_ws(plano[ini:fim]) + '…'})
            break
    fer = []
    for pad, nome, conf in FERRAMENTAS:
        if re.search(pad, baixo):
            fer.append({'nome': nome, 'conferir': conf})
    cites = sorted({c.strip() for m in re.finditer(r'\\' + F.CMD_CITE + r'\*?\s*(?:\[[^\]]*\])*\s*\{([^}]*)\}', corpo) for c in m.group(1).split(',') if c.strip()})
    if cites:                                                      # “é conhecido” com citação na mesma prova já tem apoio
        lac = [x for x in lac if 'conhecido' not in x['tipo']]
    eqs = len(re.findall(r'\\begin\{(?:equation|align|gather|multline|eqnarray)\*?\}', corpo)) + len(re.findall(r'\$\$|\\\[', corpo)) // 2
    return lac, fer, cites, eqs


def _macros(sem):
    """\\newcommand/\\DeclareMathOperator/\\def do preâmbulo, com contagem de usos no corpo"""
    ini = re.search(r'\\begin\{document\}', sem)
    pre = sem[:ini.start()] if ini else ''
    corpo = sem[ini.end():] if ini else sem
    out = []
    for m in CMD_NOVOS.finditer(pre):
        _, fim = F._grupo(pre, m.end() - 1)
        exp = pre[m.end():fim - 1] if fim > m.end() else ''
        out.append({'nome': m.group(1), 'args': int(m.group(2)[1]) if m.group(2) else 0, 'def': _limpa_ws(exp), 'bruto': pre[m.start():fim]})
    for m in re.finditer(r'\\DeclareMathOperator\*?\s*\{(\\[A-Za-z]+)\}\s*\{([^}]*)\}', pre):
        out.append({'nome': m.group(1), 'args': 0, 'def': r'\operatorname{%s}' % m.group(2), 'bruto': m.group(0)})
    for o in out:
        o['usos'] = len(re.findall(re.escape(o['nome']) + r'(?![A-Za-z])', corpo))
    return out


def _termos_definidos(corpo):
    return [_limpa_ws(t) for m in re.finditer(r'\\(?:emph|textit|textbf|defn|index)\s*\{([^{}]{1,80})\}', corpo) for t in [m.group(1)]][:6]


def extrai(texto, caminho=None):
    """estrutura do documento: {titulo, autor, resumo, macros, definicoes, resultados, secoes, ...}"""
    texto = texto.replace('\r\n', '\n')
    sem = F.sem_comentarios(texto)
    nomes = dict(F.TEOREMAS_PADRAO)
    for m in re.finditer(r'\\newtheorem\*?\s*\{([^}]*)\}\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', sem):
        nomes[m.group(1)] = m.group(2)
    for m in re.finditer(r'\\declaretheorem\s*(?:\[[^\]]*name\s*=\s*\{?([^,\]}]*)\}?[^\]]*\])?\s*\{([^}]*)\}', sem):
        nomes[m.group(2)] = (m.group(1) or m.group(2)).strip()
    amb = '|'.join(re.escape(n) for n in sorted(nomes, key=len, reverse=True))
    titulo = autor = ''
    m = re.search(r'\\title\s*(?:\[[^\]]*\])?\s*(\{)', sem)
    if m:
        titulo = _limpa_ws(re.sub(r'\\\\|\\thanks\{[^}]*\}', ' ', F._grupo(sem, m.start(1))[0] or ''))
    m = re.search(r'\\author\s*(?:\[[^\]]*\])?\s*(\{)', sem)
    if m:
        autor = _limpa_ws(re.sub(r'\\\\|\\and|\\thanks\{[^}]*\}', ', ', F._grupo(sem, m.start(1))[0] or ''))
    ab = re.search(r'\\begin\{abstract\}(.*?)\\end\{abstract\}', sem, re.S)
    resumo = _limpa_ws(ab.group(1)) if ab else ''
    ini = re.search(r'\\begin\{document\}', sem)
    a0 = ini.end() if ini else 0
    # seções
    secoes = [(m.start(), len(m.group(1)) if False else {'section': 1, 'subsection': 2, 'subsubsection': 3, 'chapter': 0}[m.group(1)], _limpa_ws(m.group(2)))
              for m in re.finditer(r'\\(chapter|section|subsection|subsubsection)\*?\s*(?:\[[^\]]*\])?\s*\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\}', sem)]
    secao_em = lambda pos: next((t for p, n, t in reversed(secoes) if p <= pos and n <= 1), '')
    # enunciados e demonstrações
    ocorr = []
    for m in re.finditer(r'\\begin\{(' + amb + '|proof)(\\*?)\\}(?:\\[([^\\]]*)\\])?', sem):
        nome = m.group(1) + m.group(2)
        fim = _acha_fim(sem, m.end(), nome)
        if not fim:
            continue
        ocorr.append({'env': m.group(1), 'opt': _limpa_ws(m.group(3) or ''), 'ini': m.start(), 'ci': m.end(), 'cf': fim.start(), 'fim': fim.end(), 'linha': F.linha_de(texto, m.start())})
    resultados, definicoes = [], []
    ultimo = None
    nomeadas = []          # demonstrações cujo título diz de quem são: [Demonstração do Teorema~\ref{thm:x}] pode estar em qualquer lugar
    for o in ocorr:
        corpo = texto[o['ci']:o['cf']]
        if o['env'] == 'proof':
            alvo = re.search(r'\\(?:' + F.CMD_REF + r')\*?\s*\{([^},]+)', o['opt'])
            if alvo:
                nomeadas.append((alvo.group(1).strip(), {'linha': o['linha'], 'texto': corpo.strip(), 'opt': o['opt']}))
            elif ultimo is not None and ultimo['prova'] is None:
                ultimo['prova'] = {'linha': o['linha'], 'texto': corpo.strip(), 'opt': o['opt']}
            continue
        rot = re.search(r'\\label\s*\{([^}]*)\}', corpo)
        base = {'env': o['env'], 'tipo': nomes.get(o['env'], o['env']), 'titulo': o['opt'], 'linha': o['linha'], 'rotulo': rot.group(1).strip() if rot else '',
                'secao': secao_em(o['ini']), 'enunciado': corpo.strip(), 'prova': None}
        if o['env'].lower() in DEF_ENVS or re.search(r'(?i)defin|notac|conven', base['tipo']):
            base['termos'] = _termos_definidos(corpo)
            definicoes.append(base); ultimo = None
        elif re.search(r'(?i)exemplo|example|remark|observa|nota|note|exerc|problem', base['tipo']):
            ultimo = None                                   # exemplos e observações não entram no mapa de resultados
        else:
            resultados.append(base); ultimo = base
    for rotulo, prova in nomeadas:
        dono = next((r for r in resultados if r['rotulo'] == rotulo), None)
        if dono is not None:
            dono['prova'] = prova
    # dependências (rótulos usados no enunciado/prova que são de outros resultados)
    por_rot = {r['rotulo']: r for r in resultados + definicoes if r['rotulo']}
    for r in resultados:
        r['precisa_prova'] = bool(r['env'].lower() in F.PRECISAM_PROVA or re.search(r'(?i)teorem|lemma|lema|propos|corol', r['tipo']))
        refs_en = {c.strip() for m in re.finditer(r'\\' + F.CMD_REF + r'\*?\s*\{([^}]*)\}', r['enunciado']) for c in m.group(1).split(',') if c.strip()}
        refs_pr = {c.strip() for m in re.finditer(r'\\' + F.CMD_REF + r'\*?\s*\{([^}]*)\}', r['prova']['texto']) for c in m.group(1).split(',') if c.strip()} if r['prova'] else set()
        r['usa'] = sorted(d for d in (refs_en | refs_pr) if d in por_rot and d != r['rotulo'])
        r['usa_eq'] = sorted(d for d in (refs_en | refs_pr) if d not in por_rot and d != r['rotulo'])      # equações, seções etc.
        r['usado_por'] = []
        lac, fer, cites, eqs = _analisa_texto(r['prova']['texto'] if r['prova'] else '')
        r.update({'lacunas': lac, 'ferramentas': fer, 'citacoes_prova': cites, 'equacoes_prova': eqs,
                  'passos': _frases(r['prova']['texto']) if r['prova'] else []})
        lac2, fer2, cites2, _ = _analisa_texto(r['enunciado'])
        r['citacoes_enunciado'] = cites2
    dono_eq = {}          # rótulo de equação -> o enunciado/definição onde ela está escrita (no enunciado ou na demonstração)
    for x in definicoes + resultados:
        for trecho in (x['enunciado'], (x.get('prova') or {}).get('texto') or ''):
            for m in re.finditer(r'\\label\s*\{([^}]*)\}', F.sem_comentarios(trecho)):
                rot = m.group(1).strip()
                if rot not in por_rot:
                    dono_eq.setdefault(rot, x)
    for r in resultados:
        r['usa_por_eq'] = {}          # rótulo do que é usado -> [equações por onde]
        for eq in r['usa_eq']:
            x = dono_eq.get(eq)
            if x is None or x is r or not x['rotulo']:
                continue
            r['usa_por_eq'].setdefault(x['rotulo'], []).append(eq)
        r['usa'] = sorted(set(r['usa']) | set(r['usa_por_eq']))
    for r in resultados:
        for d in r['usa']:
            if d in por_rot and por_rot[d] in resultados:
                por_rot[d]['usado_por'].append(r['rotulo'] or 'linha %d' % r['linha'])
    # identificadores e nomes Lean
    usados = Counter(); cont = Counter()
    for i, r in enumerate(resultados, 1):
        cont[r['env']] += 1
        r['id'] = 'R%d' % i
        r['numero'] = '%s %d' % (r['tipo'], cont[r['env']])
        nome = _slug(r['rotulo']) if r['rotulo'] else _slug(r['env']) + '_%d' % cont[r['env']]
        usados[nome] += 1
        r['lean'] = nome if usados[nome] == 1 else '%s_%d' % (nome, usados[nome])
    for i, d in enumerate(definicoes, 1):
        d['numero'] = d['tipo']
        d['lean'] = ('def_' + _slug(d['rotulo'].split(':', 1)[-1])) if d['rotulo'] else 'def_%d' % i
    # ordem de leitura (topológica) e ciclos
    dep = {r['rotulo'] or 'linha %d' % r['linha']: [x for x in r['usa'] if por_rot.get(x) in resultados] for r in resultados}
    chave = {r['rotulo'] or 'linha %d' % r['linha']: r for r in resultados}
    ordem, estado, ciclos = [], {}, []

    def visita(k, pilha):
        if estado.get(k) == 2:
            return
        if estado.get(k) == 1:
            ciclos.append(pilha[pilha.index(k):] + [k]); return
        estado[k] = 1
        for d in dep.get(k, []):
            if d in chave:
                visita(d, pilha + [k])
        estado[k] = 2; ordem.append(k)
    for r in resultados:
        visita(r['rotulo'] or 'linha %d' % r['linha'], [])
    base = F.revisar(texto, caminho)
    return {'titulo': titulo, 'autor': autor, 'resumo': resumo, 'macros': _macros(sem), 'definicoes': definicoes, 'resultados': resultados,
            'ordem_leitura': ordem, 'ciclos': ciclos, 'estatisticas': base['estatisticas'], 'problemas': base['problemas'], 'secoes': base['secoes'],
            'notacao': base['notacao'], 'arquivo': Path(caminho).name if caminho else ''}


# ---------------------------------------------------------------------- contas (opcional)
def _contas(texto, orcamento=40):
    try:
        import conferir
        c = conferir.conferir(texto, orcamento=orcamento)
    except Exception as e:                                                   # SymPy ausente, tempo…
        return {'erro': str(e)}
    falhas = []
    for cad in c.get('cadeias', []):
        for p in cad.get('passos', []):
            if p.get('estado') in ('erro', 'falha', 'errado', 'diferente', 'nao', 'não'):
                falhas.append({'linha': cad.get('linha'), 'msg': p.get('msg') or p.get('estado'), 'passo': p.get('tex') or p.get('texto') or ''})
    return {'resumo': c.get('resumo', {}), 'falhas': falhas[:40], 'parcial': c.get('parcial', False)}


# ---------------------------------------------------------------------- checklist
CHECK_GERAL = [
    'Cada enunciado está completo: todas as hipóteses estão declaradas e a conclusão diz exatamente o que será usado depois.',
    'Os quantificadores (para todo / existe) e a ordem deles no enunciado conferem com o que a prova de fato mostra.',
    'Cada passo da demonstração segue do anterior ou de um resultado citado; os resultados internos citados vêm antes de quem os usa.',
    'Casos de borda (conjunto vazio, n = 0 ou 1, constante nula, divisão por zero) estão tratados ou excluídos nas hipóteses.',
    'Resultados externos citados são aplicados dentro das hipóteses em que valem (veja “Ferramentas e resultados externos” abaixo).',
    'Constantes e índices são consistentes entre enunciado, prova e aplicações posteriores (mesma notação, mesma dependência de parâmetros).',
    'Nenhuma demonstração usa, direta ou indiretamente, o próprio resultado que está sendo provado (veja “Ciclos de dependência”).',
    'Contas longas foram refeitas ou conferidas (use o botão Conferir contas do WTeX).',
]


def _enunciado_curto(s, n=1200):
    s = re.sub(r'\\label\s*\{[^}]*\}', '', s)
    s = _limpa_ws(s)
    return s if len(s) <= n else s[:n].rsplit(' ', 1)[0] + ' […]'


def _estado(r):
    if r['prova'] is None:
        return 'SEM DEMONSTRAÇÃO' if r['precisa_prova'] else 'sem prova (não exigida)'
    return 'com demonstração (l. %d)' % r['prova']['linha']


def _risco(r):
    pts = 0
    if r['precisa_prova'] and r['prova'] is None:
        pts += 5
    pts += 2 * len(r['lacunas']) + len(r['ferramentas']) + (1 if len(r['passos']) > 25 else 0) + (1 if r['equacoes_prova'] > 12 else 0)
    return 'alto' if pts >= 5 else 'médio' if pts >= 2 else 'baixo'


# ---------------------------------------------------------------------- Markdown
def markdown(d, contas=None):
    L = []
    P = L.append
    est = d['estatisticas']
    P('# Dossiê de revisão — %s' % (d['titulo'] or d['arquivo'] or 'documento'))
    if d['autor']:
        P('*Autoria:* %s  ' % d['autor'])
    P('*Gerado pelo WTeX (análise local do código-fonte; nada foi enviado para fora).*\n')
    P('## 1. Visão geral')
    if d['resumo']:
        P('**Resumo do autor:** ' + d['resumo'] + '\n')
    n_t = len(d['resultados']); sem_p = [r for r in d['resultados'] if r['precisa_prova'] and not r['prova']]
    P('- %d resultados (%s); %d demonstrações; %d definições; %d macros próprios.' % (
        n_t, ', '.join('%d %s' % (v, k) for k, v in Counter(r['tipo'] for r in d['resultados']).items()) or '—', sum(1 for r in d['resultados'] if r['prova']), len(d['definicoes']), len(d['macros'])))
    P('- %s palavras no corpo, %s linhas, %s rótulos, %s obras citadas.' % (est.get('palavras', '?'), est.get('linhas', '?'), est.get('rotulos', '?'), est.get('obras_citadas', '?')))
    P('- Resultados que precisam de demonstração e não têm: **%d**%s.' % (len(sem_p), (' (' + ', '.join(r['numero'] + (' `' + r['rotulo'] + '`' if r['rotulo'] else '') for r in sem_p) + ')') if sem_p else ''))
    alto = [r for r in d['resultados'] if _risco(r) == 'alto']
    P('- Resultados de risco alto para a revisão: **%d**%s.\n' % (len(alto), (' (' + ', '.join(r['id'] for r in alto) + ')') if alto else ''))
    if d['secoes']:
        P('**Estrutura:**\n')
        for s in d['secoes'][:80]:
            P('%s- %s' % ('  ' * max(0, (s.get('nivel', 1) or 1) - 1), s.get('titulo', '')))
        P('')
    P('## 2. Notação e macros\n')
    if d['macros']:
        P('| Comando | Significa | Usos |\n|---|---|---|')
        for m in d['macros']:
            P('| `%s%s` | `%s` | %d |' % (m['nome'], ''.join('{#%d}' % (i + 1) for i in range(m['args'])), m['def'].replace('|', '\\|')[:120], m['usos']))
        sem_uso = [m['nome'] for m in d['macros'] if m['usos'] == 0]
        if sem_uso:
            P('\n*Macros definidos e nunca usados:* ' + ', '.join('`%s`' % x for x in sem_uso))
    else:
        P('Nenhum macro próprio definido.')
    inc = [n for n in d['notacao']]
    if inc:
        P('\n**Possíveis inconsistências de notação:**\n')
        for n in inc[:15]:
            P('- l. %d: %s' % (n['linha'], n['msg']))
    P('\n## 3. Definições\n')
    if d['definicoes']:
        for x in d['definicoes']:
            P('- **%s** (l. %d)%s%s: %s' % (x['numero'], x['linha'], ' “%s”' % x['titulo'] if x['titulo'] else '', ' — termos: ' + ', '.join(x['termos']) if x['termos'] else '', _enunciado_curto(x['enunciado'], 400)))
    else:
        P('Nenhuma definição em ambiente próprio.')
    P('\n## 4. Mapa de resultados\n')
    P('| Id | Resultado | Seção | Estado | Depende de | Usado por | Risco |\n|---|---|---|---|---|---|---|')
    for r in d['resultados']:
        P('| %s | %s%s | %s | %s | %s | %s | %s |' % (r['id'], r['numero'], ' (%s)' % r['titulo'] if r['titulo'] else '', r['secao'] or '—', _estado(r),
                                                    ', '.join('`%s`' % x for x in r['usa']) or '—', ', '.join('`%s`' % x for x in r['usado_por']) or '—', _risco(r)))
    P('\n**Ordem de leitura sugerida** (cada resultado depois dos que ele usa): ' + ' → '.join('`%s`' % k for k in d['ordem_leitura']) if d['ordem_leitura'] else '')
    if d['ciclos']:
        P('\n**⚠ Ciclos de dependência** (possível argumento circular):')
        for c in d['ciclos']:
            P('- ' + ' → '.join('`%s`' % x for x in c))
    P('\n## 5. Resultado a resultado\n')
    for r in d['resultados']:
        P('### %s — %s%s  _(risco %s)_' % (r['id'], r['numero'], ' (%s)' % r['titulo'] if r['titulo'] else '', _risco(r)))
        P('*Linha %d%s · %s*\n' % (r['linha'], ' · rótulo `%s`' % r['rotulo'] if r['rotulo'] else '', _estado(r)))
        P('**Enunciado:**\n\n> ' + _enunciado_curto(r['enunciado']).replace('\n', '\n> ') + '\n')
        if r['usa']:
            P('**Usa:** ' + ', '.join('`%s`' % x + ((' (pela equação ' + ', '.join('`%s`' % e for e in r['usa_por_eq'][x]) + ')') if x in r.get('usa_por_eq', {}) else '') for x in r['usa']) + (' · equações/seções: ' + ', '.join('`%s`' % x for x in r['usa_eq'][:12]) if r['usa_eq'] else ''))
        if r['citacoes_prova'] or r['citacoes_enunciado']:
            P('**Obras citadas:** ' + ', '.join('`%s`' % x for x in sorted(set(r['citacoes_prova']) | set(r['citacoes_enunciado']))))
        if r['prova']:
            P('\n**Esboço da demonstração** (%d passos, %d equações):\n' % (len(r['passos']), r['equacoes_prova']))
            for i, p in enumerate(r['passos'][:40], 1):
                P('%d. %s' % (i, re.sub(r'\s+', ' ', p)[:260] + ('…' if len(p) > 260 else '')))
            if len(r['passos']) > 40:
                P('… (+%d passos)' % (len(r['passos']) - 40))
        if r['lacunas']:
            P('\n**⚠ Verificar com atenção:**')
            for x in r['lacunas']:
                P('- %s: “%s”' % (x['tipo'], x['trecho']))
        if r['ferramentas']:
            P('\n**Ferramentas/resultados externos usados:**')
            for x in r['ferramentas']:
                P('- %s — conferir: %s' % (x['nome'], x['conferir']))
        P('')
    P('## 6. Pontos a verificar (resumo)\n')
    todos = [(r, x) for r in d['resultados'] for x in r['lacunas']]
    if todos:
        for r, x in todos:
            P('- [ ] **%s** (l. %d): %s' % (r['id'], r['prova']['linha'] if r['prova'] else r['linha'], x['tipo']))
    else:
        P('Nenhum sinal de lacuna detectado pelas palavras-chave (isso não substitui a leitura).')
    ferr = defaultdict(list)
    for r in d['resultados']:
        for x in r['ferramentas']:
            ferr[x['nome']].append((r['id'], x['conferir']))
    if ferr:
        P('\n**Ferramentas e resultados externos, por uso:**\n')
        for nome, v in ferr.items():
            P('- [ ] %s em %s — %s' % (nome, ', '.join(i for i, _ in v), v[0][1]))
    if d['problemas']:
        P('\n**Problemas de consistência do documento** (referências, citações, figuras…):\n')
        for p in d['problemas'][:40]:
            P('- l. %d (%s): %s' % (p['linha'], p['nivel'], p['msg']))
    if contas is not None:
        P('\n## 7. Conferência automática das contas\n')
        if contas.get('erro'):
            P('Não foi possível rodar: ' + contas['erro'])
        else:
            P('Resumo: %s%s\n' % (contas.get('resumo'), ' (parcial: tempo esgotado)' if contas.get('parcial') else ''))
            for f in contas['falhas']:
                P('- [ ] l. %s: %s' % (f['linha'], f['msg']))
            if not contas['falhas']:
                P('Nenhum passo reprovado pelo SymPy.')
    P('\n## Lista de checagem do revisor\n')
    for c in CHECK_GERAL:
        P('- [ ] ' + c)
    return '\n'.join(L) + '\n'


# ---------------------------------------------------------------------- LaTeX do dossiê
def _tex_seguro(s):
    """texto vindo do .tex para usar dentro de \\texttt/verbatim-like: troca caracteres especiais"""
    return (s.replace('\\', r'\textbackslash{}').replace('&', r'\&').replace('%', r'\%').replace('$', r'\$').replace('#', r'\#').replace('_', r'\_').replace('{', r'\{').replace('}', r'\}')
            .replace('^', r'\^{}').replace('~', r'\~{}'))


def _prosa(s):
    """escapa só o que quebraria o dossiê (prosa simples dos nossos textos)"""
    return s.replace('&', r'\&').replace('%', r'\%').replace('#', r'\#').replace('_', r'\_').replace('$', r'\$') if False else s


def _enunciado_tex(s):
    """enunciado com macros preservados, sem rótulos e com referências viradas em texto"""
    s = re.sub(r'\\label\s*\{[^}]*\}', '', s)
    s = re.sub(r'\\(?:c|C|auto|eq)?ref\*?\s*\{([^}]*)\}', lambda m: r'\textsf{[%s]}' % _tex_seguro(m.group(1)), s)
    s = re.sub(r'\\(?:cite[a-z]*)\*?\s*(?:\[[^\]]*\])*\s*\{([^}]*)\}', lambda m: r'\textsf{[%s]}' % _tex_seguro(m.group(1)), s)
    s = re.sub(r'\\begin\{(?:figure|table|tikzpicture)\*?\}.*?\\end\{(?:figure|table|tikzpicture)\*?\}', r'\\textit{[figura omitida]}', s, flags=re.S)
    return _limpa_ws(s)


def latex(d, contas=None):
    t = []
    P = t.append
    P(r'\documentclass[11pt]{article}')
    P(r'\usepackage[utf8]{inputenc}\usepackage[T1]{fontenc}\usepackage{lmodern}\usepackage{amsmath,amssymb,amsthm}')
    P(r'\usepackage[margin=2.2cm]{geometry}\usepackage{enumitem}\usepackage{xcolor}\usepackage{longtable}\usepackage{hyperref}')
    P(r'\setlength{\parindent}{0pt}\setlength{\parskip}{4pt}')
    for m in d['macros']:                                                   # macros do autor, para os enunciados renderizarem
        if m['nome'] not in (r'\\title', r'\\author'):
            P(m['bruto'].replace('\\renewcommand', '\\providecommand') if False else m['bruto'].replace('\\newcommand', '\\providecommand').replace('\\renewcommand', '\\providecommand'))
    P(r'\newcommand{\risco}[1]{\textcolor{#1}{\rule{0.6em}{0.6em}}}')
    P(r'\begin{document}')
    P(r'\begin{center}{\LARGE\bfseries Dossiê de revisão}\\[4pt]{\large %s}\\[2pt]%s\end{center}' % (_tex_seguro(d['titulo'] or d['arquivo'] or 'documento'), _tex_seguro(d['autor'])))
    P(r'\section*{1. Visão geral}')
    sem_p = [r for r in d['resultados'] if r['precisa_prova'] and not r['prova']]
    P(r'\begin{itemize}[nosep]')
    P(r'\item %d resultados, %d demonstrações, %d definições, %d macros próprios.' % (len(d['resultados']), sum(1 for r in d['resultados'] if r['prova']), len(d['definicoes']), len(d['macros'])))
    P(r'\item Sem demonstração (e exigida): \textbf{%d}%s.' % (len(sem_p), (' (' + ', '.join(_tex_seguro(r['id']) for r in sem_p) + ')') if sem_p else ''))
    P(r'\item Risco alto: \textbf{%d}.' % sum(1 for r in d['resultados'] if _risco(r) == 'alto'))
    P(r'\end{itemize}')
    P(r'\section*{2. Mapa de resultados}')
    P(r'\begin{longtable}{@{}llp{4.2cm}p{3.2cm}l@{}}\textbf{Id} & \textbf{Resultado} & \textbf{Estado} & \textbf{Depende de} & \textbf{Risco}\\\hline')
    cor = {'alto': 'red', 'médio': 'orange', 'baixo': 'green!50!black'}
    for r in d['resultados']:
        P(r'%s & %s%s & %s & %s & \risco{%s} %s\\' % (r['id'], _tex_seguro(r['numero']), _tex_seguro(' (%s)' % r['titulo']) if r['titulo'] else '', _tex_seguro(_estado(r)), _tex_seguro(', '.join(r['usa']) or '—'), cor[_risco(r)], _risco(r)))
    P(r'\end{longtable}')
    if d['ciclos']:
        P(r'\textbf{Ciclos de dependência:} ' + '; '.join(_tex_seguro(' → '.join(c)) for c in d['ciclos']) + '.')
    P(r'\section*{3. Resultado a resultado}')
    for r in d['resultados']:
        P(r'\subsection*{%s — %s%s}' % (r['id'], _tex_seguro(r['numero']), _tex_seguro(' (%s)' % r['titulo']) if r['titulo'] else ''))
        P(r'{\small linha %d%s · %s}\par' % (r['linha'], (' · rótulo \\texttt{%s}' % _tex_seguro(r['rotulo'])) if r['rotulo'] else '', _tex_seguro(_estado(r))))
        P(r'\begin{quote}%s\end{quote}' % _enunciado_tex(_enunciado_curto(r['enunciado'], 2500)))
        if r['usa']:
            P(r'\textbf{Usa:} ' + ', '.join(r'\texttt{%s}' % _tex_seguro(x) for x in r['usa']) + r'.\par')
        if r['passos']:
            P(r'\textbf{Esboço da demonstração} (%d passos):' % len(r['passos']))
            P(r'\begin{enumerate}[nosep,leftmargin=*]')
            for p in r['passos'][:30]:
                P(r'\item {\small ' + _tex_seguro(re.sub(r'\s+', ' ', p)[:220]) + '}')
            P(r'\end{enumerate}')
        if r['lacunas']:
            P(r'\textbf{\textcolor{red}{Verificar com atenção:}}')
            P(r'\begin{itemize}[nosep]')
            for x in r['lacunas']:
                P(r'\item %s: ``%s\textquotedblright' % (_tex_seguro(x['tipo']), _tex_seguro(x['trecho'])))
            P(r'\end{itemize}')
        if r['ferramentas']:
            P(r'\textbf{Resultados externos:} ' + '; '.join('%s (conferir: %s)' % (_tex_seguro(x['nome']), _tex_seguro(x['conferir'])) for x in r['ferramentas']) + '.')
    P(r'\section*{4. Lista de checagem do revisor}')
    P(r'\begin{itemize}[label=$\square$]')
    for c in CHECK_GERAL:
        P(r'\item ' + _tex_seguro(c))
    P(r'\end{itemize}')
    P(r'\end{document}')
    return '\n'.join(t) + '\n'


# ---------------------------------------------------------------------- Lean
def _hibrido(d, texto, orcamento=60):
    """marca r['sympy'] nos resultados cujo ENUNCIADO e DEMONSTRAÇÃO são conta pura, toda provada pelo SymPy (critério em hibrido.py)"""
    import time

    import hibrido
    t0 = time.time()
    pre = texto.split('\\begin{document}')[0]
    d['hibrido_parcial'] = False
    for r in d['resultados']:
        if not r['prova']:
            continue
        resta = orcamento - (time.time() - t0)
        if resta <= 1:
            d['hibrido_parcial'] = True
            break
        enunciado = re.sub(r'\\label\s*\{[^}]*\}', '', r['enunciado'])
        a = hibrido.analisa(enunciado + '\n\n' + r['prova']['texto'], contexto=pre, orcamento=min(15, resta))
        if a['decisao'] == 'sympy':          # com contraexemplo NÃO é dispensado: é pendência do revisor
            r['sympy'] = a
        elif a['resumo']['errados']:
            r['sympy_erros'] = a


def _secao_hibrido(d):
    ok = [r for r in d['resultados'] if r.get('sympy')]
    ruins = [r for r in d['resultados'] if r.get('sympy_erros')]
    if not ok and not ruins:
        return ''
    L = ['', '## Modo híbrido (SymPy)', '']
    if ok:
        L += ['Enunciado e demonstração são só contas, todas provadas simbolicamente pelo SymPy (variáveis reais quaisquer, salvo declaração no documento). '
              '**Dispensam Lean e revisão por IA** quanto às contas:', '']
        for r in ok:
            L.append('- %s%s (linha %d): %d passo(s)' % (r['numero'], ' `%s`' % r['rotulo'] if r['rotulo'] else '', r['linha'], len(r['sympy']['passos'])))
    if ruins:
        L += ['', 'Passos com contraexemplo (conferir: erro ou hipótese que falta no texto):', '']
        for r in ruins:
            for p in [p for p in r['sympy_erros']['passos'] if p['estado'] == 'erro'][:5]:
                L.append('- %s (linha %d): $%s %s %s$ — %s' % (r['numero'], r['linha'], p['esq_tex'], p['rel'], p['dir_tex'], p.get('msg', '')))
    if d.get('hibrido_parcial'):
        L += ['', '_O tempo do modo híbrido acabou: os resultados restantes não foram analisados._']
    return '\n'.join(L) + '\n'


def lean(d):
    arq = d['arquivo'] or 'documento.tex'
    L = ['-- import Mathlib   -- descomente quando for formalizar com a biblioteca Mathlib (instalação futura no WLean)', '', '/-!', '# Esqueleto gerado pelo WTeX a partir de `%s`' % arq,
         '', 'Cada enunciado do .tex virou um `theorem` com `sorry`. O enunciado original (LaTeX) está no comentário de documentação;',
         'troque `(sorry : Prop)` pela formalização e prove (o esboço da prova do texto está nos comentários). Ordem = ordem de leitura:',
         'cada resultado vem depois dos que usa. O WTeX não verifica a formalização: quem verifica é o Lean (`lake env lean arquivo.lean`).', '-/', '', 'set_option autoImplicit true', '']
    por = {r['rotulo'] or 'linha %d' % r['linha']: r for r in d['resultados']}
    pord = {x['rotulo']: x for x in d['definicoes'] if x['rotulo']}
    nome_lean = lambda k: (por.get(k) or pord.get(k) or {}).get('lean')
    todos = [por[k] for k in d['ordem_leitura'] if k in por]
    for x in d['definicoes']:
        L.append('/-- %s (linha %d)%s' % (x['numero'], x['linha'], ''))
        L.append(_enunciado_curto(x['enunciado'], 600).replace('-/', '- /'))
        L.append('-/')
        L.append('def %s : Type := sorry' % x['lean'])
        L.append('')
    for r in todos:
        if r.get('sympy'):
            L.append('-- %s (linha %d): só contas, provadas pelo SymPy (modo híbrido); sem esqueleto Lean.' % (r['numero'], r['linha']))
            L.append('')
            continue
        L.append('/-- **%s**%s (linha %d%s)' % (r['numero'], ' (%s)' % r['titulo'] if r['titulo'] else '', r['linha'], ', rótulo %s' % r['rotulo'] if r['rotulo'] else ''))
        L.append('')
        L.append('Enunciado no .tex:')
        L.append(_enunciado_curto(r['enunciado'], 1500).replace('-/', '- /'))
        if r['usa']:
            L.append('')
            por_onde = lambda x: nome_lean(x) + ((' (pela equação %s)' % ', '.join(r['usa_por_eq'][x])) if x in r.get('usa_por_eq', {}) else '')
            L.append('Usa: ' + ', '.join(por_onde(x) for x in r['usa'] if nome_lean(x)))
        L.append('-/')
        L.append('theorem %s : (sorry : Prop) := by' % r['lean'])
        if r['passos']:
            L.append('  /- esboço da prova do texto:')
            for i, p in enumerate(r['passos'][:15], 1):
                L.append('     %d. %s' % (i, re.sub(r'\s+', ' ', p)[:150].replace('-/', '- /')))
            L.append('  -/')
        if r['usa']:
            L.append('  -- aplicar: ' + ', '.join(nome_lean(x) for x in r['usa'] if nome_lean(x)))
        L.append('  sorry')
        L.append('')
    return '\n'.join(L)


# ---------------------------------------------------------------------- prompt para IA
def prompt(d, md, texto=None, incluir_fonte=False):
    p = ['Você é um revisor matemático rigoroso fazendo a CHECAGEM SECUNDÁRIA de um texto escrito em LaTeX.',
         'Abaixo está um dossiê estruturado gerado automaticamente (mapa de resultados, dependências, pontos suspeitos).' + (' Depois dele vai o código-fonte completo.' if incluir_fonte else ''),
         '', 'Tarefas:',
         '1. Para cada resultado, diga se o enunciado está bem formulado (hipóteses suficientes, quantificadores, casos de borda).',
         '2. Siga cada demonstração passo a passo; aponte passos não justificados, erros e saltos. Seja específico (resultado, linha, trecho).',
         '3. Para cada ferramenta externa usada (Fubini, convergência dominada, Hölder…), verifique se as hipóteses estão satisfeitas.',
         '4. Procure circularidade e dependências fora de ordem.',
         '5. Dê um veredito por resultado: CORRETO / CORRETO COM LACUNAS / INCORRETO / NÃO CONSEGUI VERIFICAR, e uma lista priorizada do que o autor deve consertar.',
         'Não invente referências; quando não tiver certeza, diga. Não reescreva o texto, só revise.', '', '=== DOSSIÊ ===', md]
    feitos = [r['numero'] for r in d['resultados'] if r.get('sympy')]
    if feitos:
        p.insert(-2, 'As contas destes resultados já foram provadas pelo SymPy e são só contas: NÃO os revise (ver “Modo híbrido” no dossiê): ' + ', '.join(feitos) + '.')
    if incluir_fonte and texto:
        p += ['', '=== CÓDIGO-FONTE (.tex) ===', texto]
    return '\n'.join(p)


# ---------------------------------------------------------------------- entrada
def gera(texto, caminho=None, raiz_fn=None, op=None):
    """op: {'contas': bool, 'fonte_no_prompt': bool}. Seguindo \\input quando o arquivo está em disco."""
    op = op or {}
    texto = texto.replace('\r\n', '\n')
    usado = texto
    if caminho:
        try:
            import ferr_extra
            raiz = raiz_fn(caminho, texto) if raiz_fn else None
            topo = raiz or Path(caminho)
            exp, mapa = ferr_extra.expande(str(topo), None, {str(Path(caminho).resolve()): texto})
            if len(mapa) != texto.count('\n') + 1 or raiz:
                usado = exp
        except Exception:
            pass
    d = extrai(usado, caminho)
    if op.get('hibrido'):
        _hibrido(d, usado)
    contas = _contas(usado) if op.get('contas') else None
    md = markdown(d, contas) + _secao_hibrido(d)
    return {'markdown': md, 'tex': latex(d, contas), 'lean': lean(d), 'prompt': prompt(d, md, usado, bool(op.get('fonte_no_prompt'))),
            'resumo': {'resultados': len(d['resultados']), 'definicoes': len(d['definicoes']), 'macros': len(d['macros']),
                       'sympy': sum(1 for r in d['resultados'] if r.get('sympy')),
                       'sem_prova': sum(1 for r in d['resultados'] if r['precisa_prova'] and not r['prova']),
                       'risco_alto': sum(1 for r in d['resultados'] if _risco(r) == 'alto'),
                       'lacunas': sum(len(r['lacunas']) for r in d['resultados']), 'ciclos': len(d['ciclos']), 'projeto': usado is not texto},
            'contas': contas,
            'itens': [{'numero': r['numero'], 'linha': r['linha'], 'rotulo': r['rotulo'], 'titulo': r['titulo'], 'sympy': bool(r.get('sympy')),
                       'enunciado': re.sub(r'\\label\s*\{[^}]*\}', '', r['enunciado']).strip(), 'prova': ((r.get('prova') or {}).get('texto') or '')[:6000]} for r in d['resultados']]}
