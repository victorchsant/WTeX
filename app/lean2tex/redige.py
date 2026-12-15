# -*- coding: utf-8 -*-
"""WTeX · Lean → LaTeX: redator. Recebe o que o extrator (extrai.lean) tirou do próprio Lean e escreve um RASCUNHO em português:
enunciados, demonstrações com conectivos e, em comentário no .tex, a tática e o objetivo de cada passo.

Regras: as fórmulas vêm sempre das expressões do Lean (nunca são reescritas aqui); o que não for reconhecido aparece destacado, sem adivinhação.
O texto explica O QUE cada passo faz; quem garante a demonstração é o Lean, no arquivo original."""
import re

RELACOES = {'Eq': '=', 'LE.le': r'\le', 'LT.lt': '<', 'GE.ge': r'\ge', 'GT.gt': '>', 'Iff': r'\iff', 'Dvd.dvd': r'\mid'}


# ------------------------------------------------------------------------------------------------ pequenos auxiliares
UNI = {'ℕ': r'\mathbb{N}', 'ℤ': r'\mathbb{Z}', 'ℚ': r'\mathbb{Q}', 'ℝ': r'\mathbb{R}', 'ℂ': r'\mathbb{C}', '→': r'\to', '←': r'\leftarrow', '↔': r'\leftrightarrow', '∀': r'\forall',
       '∃': r'\exists', '∧': r'\wedge', '∨': r'\vee', '¬': r'\neg', '≤': r'\le', '≥': r'\ge', '≠': r'\ne', '⟨': r'\langle', '⟩': r'\rangle', '·': r'\cdot', '∣': r'\mid',
       '∈': r'\in', '∉': r'\notin', '⊢': r'\vdash', '↦': r'\mapsto', '×': r'\times', '∑': r'\sum', '∏': r'\prod', '∅': r'\emptyset', '∪': r'\cup', '∩': r'\cap', '⊆': r'\subseteq',
       '∘': r'\circ', '⁻': r'^{-}', '¹': r'^{1}', '²': r'^{2}', '³': r'^{3}', '₀': r'_{0}', '₁': r'_{1}', '₂': r'_{2}', '₃': r'_{3}', '‖': r'\Vert', '√': r'\surd', '≃': r'\simeq',
       'α': r'\alpha', 'β': r'\beta', 'γ': r'\gamma', 'δ': r'\delta', 'ε': r'\varepsilon', 'λ': r'\lambda', 'μ': r'\mu', 'π': r'\pi', 'σ': r'\sigma', 'φ': r'\varphi', 'ψ': r'\psi',
       'ω': r'\omega', 'θ': r'\theta', 'η': r'\eta', 'τ': r'\tau', 'ρ': r'\rho', 'ξ': r'\xi', 'Σ': r'\Sigma', 'Π': r'\Pi', '▸': r'\blacktriangleright', '‹': '<', '›': '>', '…': r'\ldots', '𝓝': r'\mathcal{N}'}
ESC = {'\\': r'\textbackslash{}', '{': r'\{', '}': r'\}', '$': r'\$', '&': r'\&', '#': r'\#', '%': r'\%', '_': r'\_', '^': r'\textasciicircum{}', '~': r'\textasciitilde{}'}


def tt(s):
    """texto do Lean (com símbolos) em fonte de máquina que o pdflatex aceita"""
    out = []
    for c in s:
        if c in ESC:
            out.append(ESC[c])
        elif c in UNI:
            out.append(r'\ensuremath{%s}' % UNI[c])
        elif ord(c) < 128 or c in 'áàâãéêíóôõúçÁÀÂÃÉÊÍÓÔÕÚÇ':
            out.append(c)
        else:
            out.append('?')
    return r'\texttt{%s}' % ''.join(out).replace('--', '-{}-')


def conserta_tt(tex):
    """o extrator põe \\lean{...} com os símbolos do Lean dentro: troca por comandos que o pdflatex aceita"""
    def um(m):
        return r'\lean{%s}' % ''.join(r'\ensuremath{%s}' % UNI[c] if c in UNI else (c if ord(c) < 128 else '?') for c in m.group(1))
    return re.sub(r'\\lean\{((?:[^{}]|\\[{}]|\{[^{}]*\})*)\}', um, tex)


def M(f):
    """fórmula (dict do extrator ou texto) em modo matemático"""
    return '$%s$' % conserta_tt(f['tex'] if isinstance(f, dict) else f)


def junta(itens):
    itens = [i for i in itens if i]
    if len(itens) < 2:
        return ''.join(itens)
    return ', '.join(itens[:-1]) + ' e ' + itens[-1]


def comentario(s):
    return ' '.join(s.split())[:220]


class Redator:
    def __init__(self, fonte, dados):
        self.bytes = fonte.encode('utf-8')
        self.d = dados
        self.termos = dados.get('termos', [])
        self.nao_traduzidos = []          # táticas sem frase própria
        self.formulas_nao = []            # expressões sem tradução
        self.locais = {d['nome']: d for d in dados.get('declaracoes', [])}
        self.anunciado = None             # última meta anunciada com “resta verificar”
        self.formulas = []                # fórmulas postas no texto da declaração atual (para o conferidor)

    # ---------------------------------------------------------------- acesso ao código-fonte
    def src(self, ini, fim):
        return self.bytes[ini:fim].decode('utf-8', 'replace')

    def linha(self, pos):
        return self.bytes[:pos].count(b'\n') + 1

    def f(self, formula):
        """registra e devolve a fórmula em modo matemático"""
        s = M(formula)
        self.formulas.append(s)
        return s

    def termos_em(self, ini, fim):
        return [t for t in self.termos if t['ini'] >= ini and t['fim'] <= fim]

    def termo_exato(self, ini, fim):
        c = [t for t in self.termos if t['ini'] == ini and t['fim'] == fim]
        return c[-1]['info'] if c else None

    def escrito(self, t, nome):
        """o nome do resultado aparece mesmo naquele trecho do código?"""
        return re.search(r'(?<![\w\'])' + re.escape(nome.split('.')[-1]) + r'(?![\w\'])', self.src(t['ini'], t['fim'])) is not None

    def apoios(self, n, ignora=(), excluir=None):
        """o que a tática cita: hipóteses locais usadas e resultados (do arquivo ou da biblioteca)"""
        hips, lemas = [], []
        for t in self.termos_em(n['ini'], n['fim']):
            i = t['info']
            if any(t['ini'] >= a and t['fim'] <= b for a, b in ignora):
                continue
            if i['prova'] and i['local']:
                s = M(i['tipo'])
                if s not in hips and s != excluir:
                    hips.append(s)
            elif i['const'] and self.escrito(t, i['const']) and (i['prova'] or i['tipo']['cabeca'] in ('todo', 'implica')):
                nome = i['const']
                if nome in ('Eq.refl', 'rfl', 'And.intro', 'Exists.intro', 'Or.inl', 'Or.inr', 'Iff.intro') or nome.startswith('inst'):
                    continue
                if not i['prova']:
                    continue
                r = self.referencia(nome)
                if r not in lemas:
                    lemas.append(r)
        return hips, lemas

    def referencia(self, nome):
        d = self.locais.get(nome)
        if d:
            return (r'o Teorema~\ref{wl:%s}' if d['especie'] == 'teorema' else r'a Definição~\ref{wl:%s}') % nome
        return 'o resultado %s da biblioteca' % tt(nome)

    # ---------------------------------------------------------------- hipóteses
    @staticmethod
    def chave(h):
        return (h['var'], h['tipo']['lean'])

    def novas(self, antes, depois):
        if not antes:
            return list(depois['hips'])
        ids = {h.get('id') for h in antes['hips']}
        ficam = {h.get('id') for h in depois['hips']}
        # o Lean às vezes recria uma hipótese (outro id, mesmo conteúdo): essa não é nova. A que continua com o mesmo id não esconde uma nova igual
        recriadas = {self.chave(h) for h in antes['hips'] if h.get('id') not in ficam}
        return [h for h in depois['hips'] if h.get('id') not in ids and self.chave(h) not in recriadas]

    def renomeadas(self, antes, depois):
        """variáveis que passaram a ser escritas com outro nome porque uma nova tomou o nome delas"""
        antigas = {h['id']: h for h in antes['hips']}
        return ['Daqui em diante, a variável %s anterior é escrita %s.' % (M(antigas[h['id']]['var']), self.f(h['var']))
                for h in depois['hips'] if h['id'] in antigas and antigas[h['id']]['var'] != h['var'] and not h['prop']]

    def sumidas(self, antes, depois):
        ficam = {self.chave(h) for h in depois['hips']}
        return [h for h in antes['hips'] if self.chave(h) not in ficam]

    def apresenta(self, hips):
        """('Sejam $a, b \\in N$', 'que $P$ e $Q$')"""
        grupos, props = [], []
        for h in hips:
            if h['prop']:
                props.append(self.f(h['tipo']))
                continue
            tipo = None if h.get('tipoE') else h['tipo']
            k = tipo['lean'] if tipo else ('Prop' if h['tipo']['lean'] == 'Prop' else 'Type')
            if grupos and grupos[-1][0] == k:
                grupos[-1][2].append(h['var'])
            else:
                grupos.append((k, tipo, [h['var']]))
        dados = []
        for k, tipo, vs in grupos:
            v = ', '.join(vs)
            fin = r'\mathcal{P}_{\mathrm{fin}}\left('
            if tipo and tipo['tex'].startswith(fin) and tipo['tex'].endswith(r'\right)'):
                dados.append(self.f(r'%s \subseteq %s' % (v, tipo['tex'][len(fin):-len(r'\right)')])) + (' finitos' if len(vs) > 1 else ' finito'))
            elif tipo and tipo['tex'].startswith(r'\mathcal{P}\left(') and tipo['tex'].endswith(r'\right)'):
                dados.append(self.f(r'%s \subseteq %s' % (v, tipo['tex'][len(r'\mathcal{P}\left('):-len(r'\right)')])))
            elif tipo:
                dados.append(self.f(r'%s \in %s' % (v, tipo['tex'])))
            elif k == 'Prop':
                dados.append(self.f(v) + (' proposições' if len(vs) > 1 else ' uma proposição'))
            else:
                dados.append(self.f(v) + (' tipos (conjuntos)' if len(vs) > 1 else ' um tipo (conjunto)'))
        return dados, props

    def frase_novas(self, hips, rotulo_prop='Suponha que'):
        dados, props = self.apresenta(hips)
        s = []
        if dados:
            s.append(('Sejam ' if len(dados) > 1 or ',' in dados[0] else 'Seja ') + junta(dados) + '.')
        if props:
            s.append('%s %s.' % (rotulo_prop, junta(props)))
        return ' '.join(s)

    # ---------------------------------------------------------------- demonstração
    def prova(self, nos, pendentes=None, nivel=0):
        """sequência de táticas irmãs -> lista de parágrafos. `pendentes`: metas criadas por uma divisão, à espera do cabeçalho do caso"""
        pendentes = {} if pendentes is None else pendentes
        saida = []
        for n in nos:
            if not n['antes']:
                saida.extend(self.passo(n, pendentes, nivel))
                continue
            meta = n['antes'][0]
            if meta['id'] in pendentes:
                saida.append(pendentes.pop(meta['id']))
            saida.extend(self.passo(n, pendentes, nivel))
        return saida

    def registro(self, n):
        alvo = n['antes'][0]['alvo']['lean'] if n['antes'] else ''
        return '%% [lean l.%d] %s\n%%     objetivo: %s' % (self.linha(n['ini']), comentario(self.src(n['ini'], n['fim']).split('\n')[0]), comentario(alvo))

    def passo(self, n, pendentes, nivel):
        tipo = n['tipo'].split('.')[-1].strip('«»')
        texto = self.src(n['ini'], n['fim'])
        palavra = (re.match(r'\s*([A-Za-z_][A-Za-z_0-9?!\']*)', texto) or [None, ''])[1]
        g = n['antes'][0] if n['antes'] else None
        ids_antes = {x['id'] for x in n['antes']}
        criadas = [x for x in n['depois'] if x['id'] not in ids_antes]
        reg = self.registro(n)
        self.formulas_nao.extend(n.get('nao', []))
        if '«tactic_<;>_»' in n['tipo'] and n['filhos']:          # `a <;> b`: o Lean entrega `a` uma vez e `b` uma vez para CADA caso que ficou
            return [reg] + self.prova(n['filhos'], pendentes, nivel)
        metodo = getattr(self, 't_' + {'tacticRfl': 'rfl', 'tacticTrivial': 'trivial', 'calcTactic': 'calc', 'tacticHave__': 'have', 'tacticSuffices_': 'suffices', 'intros': 'intro',
                                        'rintro': 'intro', 'rcases': 'obtain', 'tacticUse_discharger__': 'use'}.get(tipo, palavra.rstrip('?!').replace("'", '')), None)
        if metodo is None:
            metodo = getattr(self, 't_' + tipo, None)
        if metodo is None:
            self.nao_traduzidos.append(comentario(texto.split('\n')[0]))
            corpo = [r'\passoNaoTraduzido{%s}' % tt(comentario(texto.split('\n')[0]))]
            if n['depois']:
                corpo.append('Depois dele, falta mostrar %s.' % self.f(n['depois'][0]['alvo']))
            return [reg] + corpo + self.prova(n['filhos'], pendentes, nivel + 1)
        return [reg] + metodo(n, g, criadas, texto, pendentes, nivel)

    def _depois_de(self, n, g):
        """a meta que continua a de g depois da tática (ou None, se foi fechada)"""
        ids = {x['id'] for x in n['antes'][1:]}
        resto = [x for x in n['depois'] if x['id'] not in ids]
        return resto[0] if resto else None

    def _laterais(self, n, pendentes, nivel):
        """provas escritas DENTRO de um termo (…(by tática)…): são condições que o termo exige"""
        if not n['filhos']:
            return []
        return ['Isso exige a condição lateral a seguir.', r'\begin{quote}'] + self._filhos(n, pendentes, nivel) + [r'\end{quote}']

    def _filhos(self, n, pendentes, nivel):
        return self.prova(n['filhos'], pendentes, nivel + 1)

    # --- introduções
    def t_intro(self, n, g, criadas, texto, pendentes, nivel):
        if len(criadas) > 1:
            return self._divide(n, g, criadas, pendentes, 'Separamos em %d casos.' % len(criadas))
        d = self._depois_de(n, g)
        if d is None:
            return ['Introduzindo as hipóteses, o resultado é imediato.']
        nv = self.novas(g, d)
        if g['alvo']['cabeca'] == 'Not':
            dados, props = self.apresenta(nv)
            oque = ('exista%s %s tais que %s' % ('m' if len(dados) > 1 or ',' in dados[0] else '', junta(dados), junta(props))).replace(' tais que ', ' tal que ') if dados and props else junta(props or dados or [self.f(d['alvo'])])
            return ['Suponha, por absurdo, que %s. Vamos chegar a uma contradição.' % oque]
        s = ' '.join(self.renomeadas(g, d) + [self.frase_novas(nv)])
        if d['alvo']['lean'] != g['alvo']['lean']:
            s += ' Queremos mostrar que %s.' % self.f(d['alvo'])
        return [s.strip()]

    # --- eliminações
    def t_obtain(self, n, g, criadas, texto, pendentes, nivel):
        if len(criadas) > 1:
            fonte = self._fonte(n, g, criadas[0])
            return self._divide(n, g, criadas, pendentes, '%shá %d casos.' % (como(fonte), len(criadas)))
        d = self._depois_de(n, g)
        if d is None:
            return self._casos_filhos(n, g, pendentes, nivel, 'Analisamos os casos.')
        fonte = self._fonte(n, g, d)
        nv = self.novas(g, d)
        dados, props = self.apresenta(nv)
        inicio = como(fonte) or 'Das hipóteses, '
        if dados:
            s = inicio + 'existe%s %s%s.' % ('m' if len(dados) > 1 or ',' in dados[0] else '', junta(dados), (' tal que ' + junta(props)) if props else '')
        else:
            s = inicio + 'obtemos %s.' % junta(props)
        return [s] + (self._laterais(n, pendentes, nivel) if re.search(r':=\s*(?!by\b)', texto) else self._filhos(n, pendentes, nivel))

    def _fonte(self, n, g, d):
        """de onde vêm os novos objetos: a hipótese desmontada ou o resultado citado depois de ':='"""
        sumiu = [h for h in self.sumidas(g, d) if h['prop']]
        if sumiu:
            return junta([self.f(h['tipo']) for h in sumiu])
        novos = {M(h['tipo']) for h in self.novas(g, d) if h['prop']}          # o que está sendo obtido não é motivo de si mesmo
        hips, lemas = self.apoios(n)
        hips = [h for h in hips if h not in novos]
        if lemas:
            return 'vale ' + junta(lemas)
        if hips:
            return junta(hips[:2])
        m = re.search(r'(?:cases|rcases)\s+([A-Za-z_][\w\'₀-₉]*)', self.src(n['ini'], n['fim']))
        if m:
            h = next((h for h in g['hips'] if h['nome'] == m.group(1)), None)
            if h:
                return self.f(h['tipo']) if h['prop'] else self.f(r'%s \in %s' % (h['var'], h['tipo']['tex']))
        return ''

    def t_cases(self, n, g, criadas, texto, pendentes, nivel):
        if len(criadas) > 1 and not n['filhos']:
            alvo = (re.match(r'\s*cases\s+([^\s<;]+)', texto) or [None, ''])[1]
            h = next((h for h in g['hips'] if h['nome'] == alvo), None)
            if h and not h['prop']:
                return self._divide(n, g, criadas, pendentes, 'Analisamos os %d casos possíveis de %s.' % (len(criadas), self.f(h['var'])))
        if n['filhos'] and not criadas:
            alvo = (re.match(r'\s*cases\s+([^\s]+)', texto) or [None, ''])[1]
            h = next((h for h in g['hips'] if h['nome'] == alvo), None)
            quantos = len(self._grupos(n['filhos']))
            cab = 'Como vale %s, há %d casos.' % (self.f(h['tipo']), quantos) if h and h['prop'] else 'Analisamos os %d casos de %s.' % (quantos, self.f(h['var']) if h else tt(alvo))
            return self._casos_filhos(n, g, pendentes, nivel, cab)
        return self.t_obtain(n, g, criadas, texto, pendentes, nivel)

    # --- indução e divisões
    def _grupos(self, filhos):
        grupos = []
        for f in filhos:
            caso = f['antes'][0]['caso'] if f['antes'] else ''
            if grupos and grupos[-1][0] == caso:
                grupos[-1][1].append(f)
            else:
                grupos.append((caso, [f]))
        return grupos

    def _casos_filhos(self, n, g, pendentes, nivel, cabecalho, inducao=False):
        L = [cabecalho, r'\begin{itemize}']
        for i, (caso, nos) in enumerate(self._grupos(n['filhos']), 1):
            meta = nos[0]['antes'][0]
            nv = self.novas(g, meta)
            if inducao:
                dados = [h for h in nv if not h['prop']]
                ihs = [h for h in nv if h['prop']]
                titulo = 'Passo indutivo' if ihs else 'Caso base' if not dados else 'Caso %s' % tt(caso)
                s = r'\item \textbf{%s.} ' % titulo
                if dados:
                    s += self.frase_novas(dados) + ' '
                if ihs:
                    s += 'Como hipótese de indução, suponha que %s. ' % junta([self.f(h['tipo']) for h in ihs])
                s += 'Devemos mostrar que %s.' % self.f(meta['alvo'])
            else:
                s = r'\item \textbf{Caso %d.} ' % i + (self.frase_novas(nv) + ' ' if nv else '') + 'Queremos mostrar que %s.' % self.f(meta['alvo'])
            L.append(s)
            L.extend(self.prova(nos, pendentes, nivel + 1))
        L.append(r'\end{itemize}')
        return L

    def t_induction(self, n, g, criadas, texto, pendentes, nivel):
        var = (re.match(r'\s*induction\s+([^\s]+)', texto) or [None, '?'])[1]
        h = next((h for h in g['hips'] if h['nome'] == var), None)
        cab = 'Provamos por indução em %s.' % (self.f(h['var']) if h else tt(var))
        if n['filhos']:
            return self._casos_filhos(n, g, pendentes, nivel, cab, inducao=True)
        for x in criadas:
            nv = self.novas(g, x)
            ihs = [h for h in nv if h['prop']]
            ids = {q.get('id') for q in g['hips']}
            novos_dados = [q for q in x['hips'] if not q['prop'] and q.get('id') not in ids and h and q['tipo']['lean'] == h_var['tipo']['lean']] if (h_var := h) else [q for q in nv if not q['prop']]
            s = r'\medskip\noindent\textbf{%s.} ' % ('Passo indutivo' if ihs else 'Caso base')
            s += self.frase_novas(novos_dados)
            if ihs:
                s += ' Como hipótese de indução, suponha que %s.' % junta([self.f(h['tipo']) for h in ihs])
            pendentes[x['id']] = s + ' Devemos mostrar que %s.' % self.f(x['alvo'])
        return [cab]

    def _divide(self, n, g, criadas, pendentes, cabecalho, titulos=None):
        for i, x in enumerate(criadas):
            nv = self.novas(g, x)
            t = titulos[i] if titulos and i < len(titulos) else 'Caso %d' % (i + 1)
            s = r'\medskip\noindent\textbf{%s.} ' % t + (self.frase_novas(nv) + ' ' if nv else '') + 'Queremos mostrar que %s.' % self.f(x['alvo'])
            pendentes[x['id']] = s
        return [cabecalho]

    def t_constructor(self, n, g, criadas, texto, pendentes, nivel):
        if len(criadas) < 2:
            return ['Basta mostrar %s.' % self.f(criadas[0]['alvo'])] if criadas else []
        cab = g['alvo']['cabeca']
        if cab == 'Iff':
            return self._divide(n, g, criadas, pendentes, 'Provamos as duas implicações.', [r'($\Rightarrow$)', r'($\Leftarrow$)'])
        if cab == 'And':
            return self._divide(n, g, criadas, pendentes, 'Mostramos as duas partes separadamente.', ['Primeira parte', 'Segunda parte'])
        return self._divide(n, g, criadas, pendentes, 'Basta mostrar cada uma das condições a seguir.')

    def t_by_cases(self, n, g, criadas, texto, pendentes, nivel):
        return self._divide(n, g, criadas, pendentes, 'Consideramos separadamente os dois casos possíveis.')

    # --- conclusões por termo
    def _testemunha(self, n, texto):
        m = re.match(r'\s*(?:exact|refine\'?)\s*⟨\s*', texto)
        if not m:
            return None
        resto, prof, fim = texto[m.end():], 0, None
        for i, c in enumerate(resto):
            if c in '⟨([{':
                prof += 1
            elif c in '⟩)]}':
                prof -= 1
            elif c == ',' and prof == 0:
                fim = i
                break
        if fim is None:
            return None
        ini = n['ini'] + len(texto[:m.end()].encode('utf-8'))
        fi = ini + len(resto[:fim].rstrip().encode('utf-8'))
        info = self.termo_exato(ini, fi)
        return (info, (ini, fi)) if info and info['expr'] and not info['prova'] and not info['expr']['cabeca'].startswith('⟨') else None

    def t_exact(self, n, g, criadas, texto, pendentes, nivel):
        L = []
        ignora = []
        t = self._testemunha(n, texto) if g else None          # o alvo pode ser uma definição que esconde um “existe”
        if t:
            ignora.append(t[1])
            L.append('Tomamos %s como o elemento procurado.' % self.f(t[0]['expr']))
        if n['filhos']:
            primeiro = n['filhos'][0]['antes']
            if primeiro:
                L.append('Resta verificar que %s.' % self.f(primeiro[0]['alvo']))
                self.anunciado = M(primeiro[0]['alvo'])
            return L + self._filhos(n, pendentes, nivel)
        hips, lemas = self.apoios(n, ignora)
        if criadas:
            return L + ['Com isso%s, basta mostrar %s.' % ((', usando ' + junta(lemas)) if lemas else '', junta([self.f(x['alvo']) for x in criadas]))]
        alvo = self.f(g['alvo']) if g else 'o resultado'
        simples = re.match(r'\s*exact\s+([\w\'₀-₉]+)\s*$', texto)
        if simples and any(h['nome'] == simples.group(1) for h in g['hips']):
            return L + ['Mas %s é justamente uma das hipóteses.' % alvo]
        if lemas:
            return L + ['Portanto, %s segue %s%s.' % (alvo, de(junta(lemas)), (', usando ' + junta(hips)) if hips else '')]
        if g and g['alvo']['lean'] == 'False' and hips:
            return L + ['Chegamos a uma contradição combinando %s.' % junta(hips)]
        if hips == [alvo]:
            return L + ['Mas %s é justamente uma das hipóteses.' % alvo]
        if hips:
            return L + ['Portanto, %s segue combinando %s.' % (alvo, junta(hips))]
        return L + ['Isso estabelece %s.' % alvo]
    t_refine = t_exact

    def t_sorry(self, n, g, criadas, texto, pendentes, nivel):
        self.nao_traduzidos.append('sorry')
        return [r'\passoNaoTraduzido{\textbf{demonstração incompleta} (\texttt{sorry}): falta provar %s}' % self.f(g['alvo'])]

    def t_assumption(self, n, g, criadas, texto, pendentes, nivel):
        return ['Mas %s é justamente uma das hipóteses.' % self.f(g['alvo'])]

    def t_apply(self, n, g, criadas, texto, pendentes, nivel):
        hips, lemas = self.apoios(n)
        usa = junta(lemas) or junta(hips) or tt(texto[5:].strip())
        if not criadas:
            return ['O resultado segue %s.' % de(usa)]
        if len(criadas) == 1:
            return ['%s, basta mostrar %s.' % (maiuscula(por(usa)), self.f(criadas[0]['alvo']))]
        return self._divide(n, g, criadas, pendentes, '%s, basta verificar o que se pede a seguir.' % maiuscula(por(usa)), ['Condição %d' % (i + 1) for i in range(len(criadas))])

    def t_use(self, n, g, criadas, texto, pendentes, nivel):
        ts = [t['info'] for t in self.termos_em(n['ini'], n['fim']) if t['info']['expr']]
        w = self.f(ts[-1]['expr']) if ts else tt(texto[3:].strip())
        d = self._depois_de(n, g)
        return ['Tomamos %s.%s' % (w, (' Resta mostrar que %s.' % self.f(d['alvo'])) if d else ' Com essa escolha, a condição é imediata.')]

    def t_have(self, n, g, criadas, texto, pendentes, nivel):
        finais = [x for x in n['depois'] if any(h for h in self.novas(g, x))]
        nv = self.novas(g, finais[-1]) if finais else []
        if not nv:
            self.nao_traduzidos.append(comentario(texto.split('\n')[0]))
            return [r'\passoNaoTraduzido{%s}' % tt(comentario(texto.split('\n')[0]))] + self._filhos(n, pendentes, nivel)
        h = nv[-1]
        if not h['prop']:
            return ['Considere %s.' % self.f(r'%s \in %s' % (h['var'], h['tipo']['tex']))] + self._filhos(n, pendentes, nivel)
        afirm = self.f(h['tipo'])
        bloco = re.search(r':=\s*by\b', texto) is not None
        if n['filhos'] and bloco:
            return ['Afirmamos que %s. De fato:' % afirm, r'\begin{quote}'] + self._filhos(n, pendentes, nivel) + [r'\end{quote}', 'Isso prova a afirmação.']
        hips, lemas = self.apoios(n, excluir=afirm)
        porque = ([por(junta(lemas))] if lemas else []) + (['usando ' + junta(hips[:4])] if hips else [])
        return ['Temos %s%s.' % (afirm, (', ' + ', '.join(porque)) if porque else '')] + self._laterais(n, pendentes, nivel)

    def t_suffices(self, n, g, criadas, texto, pendentes, nivel):
        d = self._depois_de(n, g)
        L = ['Basta provar %s.' % self.f(d['alvo'])] if d else []
        return L + self._filhos(n, pendentes, nivel)

    def t_specialize(self, n, g, criadas, texto, pendentes, nivel):
        d = self._depois_de(n, g)
        nv = self.novas(g, d) if d else []
        return ['Particularizando a hipótese, obtemos %s.' % junta([self.f(h['tipo']) for h in nv])] if nv else ['Particularizamos uma das hipóteses.']

    # --- reescritas
    def _regras(self, n):
        out = []
        for t in self.termos_em(n['ini'], n['fim']):
            i = t['info']
            if i['prova'] and (i['local'] or (i['const'] and self.escrito(t, i['const']))):
                s = (self.referencia(i['const']) if i['const'] else self.f(i['tipo']))
                if s not in out:
                    out.append(s)
        return out

    def _muda(self, n, g, prefixo):
        d = self._depois_de(n, g)
        if d is None:
            return ['%s, o resultado segue.' % prefixo]
        if d['alvo']['lean'] != g['alvo']['lean']:
            return ['%s, basta mostrar que %s.' % (prefixo, self.f(d['alvo']))]
        nv = self.novas(g, d)
        if nv:
            return ['%s, obtemos %s.' % (prefixo, junta([self.f(h['tipo']) for h in nv if h['prop']] or [self.f(h['var']) for h in nv]))]
        return ['%s.' % prefixo]

    def t_rw(self, n, g, criadas, texto, pendentes, nivel):
        regras = self._regras(n)
        return self._muda(n, g, 'Reescrevendo com ' + (junta(regras) or tt(comentario(texto))))
    t_rewrite = t_nth_rewrite = t_rwa = t_rw

    def _simplifica(self, n, g, texto, como):
        regras = self._regras(n)
        return self._muda(n, g, como + ((' (usando %s)' % junta(regras)) if regras else ''))

    def t_simp(self, n, g, criadas, texto, pendentes, nivel):
        return self._simplifica(n, g, texto, r'Simplificando (\texttt{simp})')
    t_simp_all = t_dsimp = t_simp_arith = t_simp

    def t_simpa(self, n, g, criadas, texto, pendentes, nivel):
        return self._simplifica(n, g, texto, r'Simplificando (\texttt{simpa})')

    def t_unfold(self, n, g, criadas, texto, pendentes, nivel):
        nomes = texto.split()[1:]
        quem = junta([self.referencia(x) if x in self.locais else tt(x) for x in nomes if x != 'at' and re.match(r'[A-Za-z_]', x)])
        return self._muda(n, g, 'Pela definição (%s)' % quem)

    def t_show(self, n, g, criadas, texto, pendentes, nivel):
        d = self._depois_de(n, g)
        return ['Ou seja, queremos mostrar que %s.' % self.f(d['alvo'])] if d else []
    t_change = t_show

    def t_push_neg(self, n, g, criadas, texto, pendentes, nivel):
        return self._muda(n, g, 'Passando a negação para dentro')

    def t_subst(self, n, g, criadas, texto, pendentes, nivel):
        return self._muda(n, g, 'Fazendo a substituição')

    # --- absurdo
    def t_by_contra(self, n, g, criadas, texto, pendentes, nivel):
        d = self._depois_de(n, g)
        nv = [h for h in self.novas(g, d) if h['prop']] if d else []
        return ['Suponha, por absurdo, que %s.' % junta([self.f(h['tipo']) for h in nv])] if nv else ['Procedemos por absurdo.']

    def t_exfalso(self, n, g, criadas, texto, pendentes, nivel):
        return ['Basta chegar a uma contradição.']

    def t_contradiction(self, n, g, criadas, texto, pendentes, nivel):
        return ['Isso contradiz as hipóteses.']

    def t_absurd(self, n, g, criadas, texto, pendentes, nivel):
        return ['As hipóteses se contradizem, o que encerra este ponto.']

    def t_ext(self, n, g, criadas, texto, pendentes, nivel):
        d = self._depois_de(n, g)
        if d is None:
            return ['Por extensionalidade, o resultado segue.']
        return ['Basta mostrar a igualdade elemento a elemento. %s Queremos %s.' % (self.frase_novas(self.novas(g, d)), self.f(d['alvo']))]
    t_funext = t_ext

    # --- automações: dizem o método, não o raciocínio escondido
    def _auto(self, n, g, frase):
        d = self._depois_de(n, g)
        if d is None:
            if g['alvo']['lean'] == 'False':
                return ['%s e chegamos a uma contradição.' % re.sub(r',? (?:vale|segue que|verifica-se)$', '', frase)]
            if self.anunciado == M(g['alvo']):          # a fórmula acabou de ser escrita: não repete
                self.anunciado = None
                metodo = re.sub(r',? (?:vale|segue que|verifica-se)$', '', frase)
                return ['Isso segue %s.' % (metodo[0].lower() + metodo[1:])]
            return ['%s %s.' % (frase, self.f(g['alvo']))]
        return self._muda(n, g, frase.split(' obtemos')[0])

    def t_omega(self, n, g, criadas, texto, pendentes, nivel):
        if g['alvo']['cabeca'] not in RELACOES and g['alvo']['cabeca'] not in ('And', 'Or', 'Ne', 'Not') and self._depois_de(n, g) is None:
            return [r'Por aritmética linear (\texttt{omega}), as hipóteses disponíveis são contraditórias, o que encerra este ponto.']
        return self._auto(n, g, r'Por aritmética linear (\texttt{omega}), com as hipóteses disponíveis, vale')

    def t_linarith(self, n, g, criadas, texto, pendentes, nivel):
        hips, lemas = self.apoios(n)
        extra = junta(lemas + hips)
        return self._auto(n, g, r'Combinando linearmente as desigualdades disponíveis (\texttt{linarith}%s), segue que' % ((', com ' + extra) if extra else ''))

    def t_nlinarith(self, n, g, criadas, texto, pendentes, nivel):
        hips, lemas = self.apoios(n)
        extra = junta(lemas + hips)
        return self._auto(n, g, r'Por manipulação de desigualdades (\texttt{nlinarith}%s), segue que' % ((', com ' + extra) if extra else ''))

    def t_ring(self, n, g, criadas, texto, pendentes, nivel):
        return self._auto(n, g, r'Desenvolvendo as expressões (identidade algébrica, \texttt{ring}), verifica-se')
    t_ring_nf = t_ring

    def t_norm_num(self, n, g, criadas, texto, pendentes, nivel):
        return self._auto(n, g, r'Por cálculo direto (\texttt{norm\_num}), vale')

    def t_decide(self, n, g, criadas, texto, pendentes, nivel):
        return self._auto(n, g, r'Verificando diretamente os casos (\texttt{decide}), vale')

    def t_positivity(self, n, g, criadas, texto, pendentes, nivel):
        return self._auto(n, g, r'Como todos os termos são não negativos (\texttt{positivity}), vale')

    def t_rfl(self, n, g, criadas, texto, pendentes, nivel):
        return ['Os dois lados de %s coincidem por definição.' % self.f(g['alvo'])]

    def t_trivial(self, n, g, criadas, texto, pendentes, nivel):
        return ['%s é imediato.' % self.f(g['alvo'])]

    def t_aesop(self, n, g, criadas, texto, pendentes, nivel):
        return self._auto(n, g, r'Por busca automática de prova (\texttt{aesop}), vale')

    def t_tauto(self, n, g, criadas, texto, pendentes, nivel):
        return self._auto(n, g, r'Por lógica proposicional (\texttt{tauto}), vale')

    def t_push_cast(self, n, g, criadas, texto, pendentes, nivel):
        return self._muda(n, g, r'Reescrevendo as conversões entre tipos de número (\texttt{push\_cast})')
    t_norm_cast = t_exact_mod_cast = t_push_cast

    def t_field_simp(self, n, g, criadas, texto, pendentes, nivel):
        return self._muda(n, g, 'Eliminando os denominadores')

    # --- cadeias de cálculo
    def _passos_calc(self, n, texto):
        """um item por passo escrito: (relação do passo, tática que a prova ou None, frase da justificativa). None se algum passo não puder ser lido"""
        marcas = [m.start() for m in re.finditer(r'(?m)^\s*_\s', texto)]
        cortes = [0] + marcas + [len(texto)]
        provas = []
        for c in n['filhos']:
            provas.extend(c['filhos'] if c['tipo'].endswith('calcSteps') else [c])
        passos = []
        for a, b in zip(cortes, cortes[1:]):
            seg = texto[a:b].rstrip()
            if ':=' not in seg:
                return None
            ini = n['ini'] + len(texto[:a].encode('utf-8'))
            fim = ini + len(seg.encode('utf-8'))
            p = seg.index(':=') + 2
            termo = seg[p:].strip()
            if re.match(r'by\b', termo):
                dentro = [c for c in provas if ini <= c['ini'] < fim and c['antes']]
                if not dentro or dentro[0]['antes'][0]['alvo']['cabeca'] not in RELACOES:
                    return None
                passos.append((dentro[0]['antes'][0]['alvo'], justificativa(dentro[0], self)))
            else:          # justificado por um termo: o tipo do termo é a própria relação
                a_t = n['ini'] + len(texto[:a + p + len(seg[p:]) - len(seg[p:].lstrip())].encode('utf-8'))
                info = self.termo_exato(a_t, a_t + len(termo.encode('utf-8')))
                if not info or not info['prova'] or info['tipo']['cabeca'] not in RELACOES:
                    return None
                passos.append((info['tipo'], ('por ' + M(info['tipo'])) if info['local'] else tt(termo[:60])))
        return passos

    def t_calc(self, n, g, criadas, texto, pendentes, nivel):
        passos = self._passos_calc(n, texto)
        if not passos:          # algum passo ilegível: não monta uma cadeia pela metade
            self.nao_traduzidos.append('calc que não pude ler inteiro')
            fonte = [x for x in texto.split('\n') if x.strip()]
            return [r'\passoNaoTraduzido{cadeia de cálculo (nem todos os passos puderam ser lidos): \\ %s}' % r'\\ '.join(tt(x.strip()) for x in fonte)]
        linhas, anterior = [], None
        for alvo, just in passos:
            rel = RELACOES[alvo['cabeca']]
            esq, dirt = separa(alvo['tex'], rel)
            comeco = '' if esq == anterior else conserta_tt(esq)
            linhas.append('%s &%s %s%s' % (comeco, rel, conserta_tt(dirt), (r' && \text{(%s)}' % just) if just else ''))
            anterior = dirt
        bloco_tex = '\\begin{align*}\n' + ' \\\\\n'.join(linhas) + '\n\\end{align*}'
        self.formulas.append(bloco_tex)
        return ['Calculamos:', bloco_tex]


def por(s):
    """'o Teorema…' -> 'pelo Teorema…'"""
    if s.startswith('o '):
        return 'pelo ' + s[2:]
    if s.startswith('a '):
        return 'pela ' + s[2:]
    return 'por ' + s


def como(fonte):
    """'vale o resultado…' vira 'Pelo resultado…, '; uma hipótese vira 'Como $P$, '"""
    if not fonte:
        return ''
    if fonte.startswith('vale '):
        return maiuscula(por(fonte[5:])) + ', '
    return 'Como ' + fonte + ', '


def de(s):
    """'o Teorema…' -> 'do Teorema…'"""
    if s.startswith('o '):
        return 'do ' + s[2:]
    if s.startswith('a '):
        return 'da ' + s[2:]
    return 'de ' + s


def maiuscula(s):
    return s[:1].upper() + s[1:]


def separa(tex, rel):
    """divide 'A rel B' na relação do nível de fora"""
    prof = 0
    i = 0
    while i < len(tex):
        c = tex[i]
        if c == '{' or tex.startswith(r'\left', i):
            prof += 1
        elif c == '}' or tex.startswith(r'\right', i):
            prof -= 1
        if prof == 0 and tex.startswith(' ' + rel + ' ', i):
            return tex[:i], tex[i + len(rel) + 2:]
        i += 1
    return '', tex


def justificativa(tatica, r):
    nomes = {'omega': 'aritmética linear', 'ring': 'álgebra', 'ring_nf': 'álgebra', 'simp': 'simplificação', 'norm_num': 'cálculo', 'linarith': 'desigualdades lineares',
             'rfl': 'definição', 'decide': 'verificação direta', 'positivity': 'positividade', 'gcongr': 'monotonicidade', 'nlinarith': 'desigualdades'}
    t = r.src(tatica['ini'], tatica['fim'])
    w = (re.match(r'\s*([\w\']+)', t) or [None, ''])[1]
    if w in ('rw', 'rwa'):
        regras = r._regras(tatica)
        if regras:
            return 'por ' + junta(regras) if regras[0].startswith('$') else por(junta(regras))
    return nomes.get(w, w.replace('_', r'\_'))


# ------------------------------------------------------------------------------------------------ documento
PREAMBULO = r'''\documentclass[11pt,a4paper]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage[brazil]{babel}
\usepackage{amsmath,amssymb,amsthm,xcolor}
\usepackage[margin=2.5cm]{geometry}
\newtheorem{teorema}{Teorema}
\theoremstyle{definition}
\newtheorem{definicao}[teorema]{Definição}
% destaque para o que o conversor não soube traduzir: conferir à mão
\newcommand{\lean}[1]{\text{\colorbox{yellow!45}{\ttfamily #1}}}
\newcommand{\passoNaoTraduzido}[1]{\par\noindent\colorbox{yellow!45}{\parbox{.96\linewidth}{\textbf{Passo não traduzido:} #1}}\par}
\allowdisplaybreaks
\begin{document}
'''


def titulo_nome(n):
    return tt(n)


def redige(fonte, dados, arquivo='prova.lean'):
    """devolve {tex, manifesto, nao_traduzidos, formulas_nao, erros_lean}"""
    r = Redator(fonte, dados)
    erros = [m for m in dados.get('mensagens', []) if m['nivel'] == 'erro']
    sorry = [m for m in dados.get('mensagens', []) if 'sorry' in m['msg']]
    L = [PREAMBULO, '% Rascunho gerado pelo WTeX a partir de ' + comentario(arquivo) + '. Quem garante as demonstrações é o Lean, no arquivo original;',
         '% o texto abaixo é uma explicação a revisar. As linhas "% [lean ...]" guardam a tática e o objetivo de cada passo.', '']
    if erros or sorry:
        motivo = ('o Lean acusa %d erro(s)' % len(erros)) if erros else 'há demonstração incompleta (sorry)'
        L.append(r'\noindent\colorbox{red!20}{\parbox{.96\linewidth}{\textbf{Atenção:} %s no arquivo de origem. Este rascunho NÃO corresponde a uma prova verificada.}}' % motivo)
        L.append('')
    manifesto = []
    for d in dados.get('declaracoes', []):
        r.formulas = []
        e = d['enunciado']
        r.formulas_nao.extend(d.get('nao', []))
        eh_teo = d['especie'] == 'teorema'
        amb = 'teorema' if eh_teo else 'definicao'
        L.append('%% wl:ini %s' % d['nome'])
        if d['doc']:
            L.append(r'\noindent\emph{%s}' % conserta_prosa(d['doc']))
        L.append(r'\begin{%s}[%s]\label{wl:%s}' % (amb, titulo_nome(d['nome']), d['nome']))
        hips = [dict(var=v['var'], prop=v['prop'], tipo=v['tipo'], tipoE=v.get('tipoE')) for v in e['vars']]
        intro = r.frase_novas(hips, 'Suponha que')
        concl = e['conclusao']
        if eh_teo:
            L.append((intro + ' Então ' if intro else '') + r.f(concl) + '.')
        else:
            args = ', '.join(v['var'] for v in e['vars'] if not v['prop'] and not v['implicito'])
            nome = r'\operatorname{%s}' % d['nome'].replace('_', r'\_') + (r'\left(%s\right)' % args if args else '')
            if e['corpo'] is None and e.get('equacoes'):
                linhas = []
                for q in e['equacoes']:
                    cond = (r' && \text{se } ' + r',\; '.join(conserta_tt(c) for c in q['conds'])) if q['conds'] else ''
                    linhas.append('%s &= %s%s' % (conserta_tt(q['esq']), conserta_tt(q['dir']), cond) if q['dir'] else '%s &%s' % (conserta_tt(q['esq']), cond))
                L.append((intro + ' ' if intro else '') + r'Definimos %s pelas equações a seguir (as que o Lean gera a partir da definição por casos).' % r.f(nome))
                L.append('\\begin{align*}\n' + ' \\\\\n'.join(linhas) + '\n\\end{align*}')
            elif e['corpo'] is None:
                trecho = '\n'.join(fonte.split('\n')[d['linha'] - 1:d['linhaFim']])
                L.append((intro + ' ' if intro else '') + r'Definimos %s pelo código a seguir (não consegui obter as equações).' % r.f(nome))
                L.append(r'\begin{quote}' + r'\\'.join(tt(x).replace(' ', '~') for x in trecho.split('\n') if x.strip()) + r'\end{quote}')
                r.nao_traduzidos.append('definição %s' % d['nome'])
            elif concl['tex'] == r'\text{Prop}':
                L.append((intro + ' ' if intro else '') + 'Dizemos que vale %s quando %s.' % (r.f(nome), r.f(e['corpo'])))
            else:
                L.append((intro + ' ' if intro else '') + 'Definimos %s por\n\\[\n%s := %s.\n\\]' % ('o valor abaixo', conserta_tt(nome), conserta_tt(e['corpo']['tex'])))
                r.formulas.append(conserta_tt(e['corpo']['tex']))
        L.append(r'\end{%s}' % amb)
        inicio_prova = len(L)
        enunciado = formulas_de('\n'.join(L[L.index('% wl:ini ' + d['nome']):]))
        if eh_teo:
            raizes = [t for t in dados.get('taticas', []) if d['linha'] <= r.linha(t['ini']) <= d['linhaFim']]
            L.append(r'\begin{proof}')
            bracos = bracos_de(fonte, d)
            if raizes and bracos:
                L.extend(paragrafos(prova_por_bracos(r, bracos, raizes)))
            elif raizes:
                L.extend(paragrafos(r.prova(raizes)))
            else:
                L.extend(paragrafos(prova_por_termo(r, fonte, d)))
            L.append(r'\end{proof}')
        L.append('%% wl:fim %s' % d['nome'])
        L.append('')
        manifesto.append({'nome': d['nome'], 'especie': d['especie'], 'enunciado': enunciado, 'prova': formulas_de('\n'.join(L[inicio_prova:]))})
    L.append(r'\end{document}')
    return {'tex': '\n'.join(L) + '\n', 'manifesto': manifesto, 'nao_traduzidos': r.nao_traduzidos, 'formulas_nao': sorted(set(r.formulas_nao)),
            'erros_lean': erros, 'sorries': len(sorry)}


_FORMULA = re.compile(r'\\begin\{align\*\}.*?\\end\{align\*\}|\\\[.*?\\\]|(?<!\\)\$(?:\\.|[^$\\])+\$', re.S)


def formulas_de(tex):
    """as fórmulas que estão de fato no texto (sem os comentários): é essa lista que o conferidor cobra"""
    return list(dict.fromkeys(_FORMULA.findall(re.sub(r'(?m)(?<!\\)%.*$', '', tex))))


def bracos_de(fonte, d):
    """os casos `| padrão => corpo` escritos direto no teorema (sem `by` antes do primeiro): [(padrão, corpo, início em bytes, fim)] ou []"""
    linhas = fonte.split('\n')
    base = len(('\n'.join(linhas[:d['linha'] - 1]) + ('\n' if d['linha'] > 1 else '')).encode('utf-8'))
    trecho = '\n'.join(linhas[d['linha'] - 1:d['linhaFim']])
    marcas = list(re.finditer(r'(?m)^[ \t]*\|[ \t]*(.*?)[ \t]*=>', trecho))
    if not marcas or re.search(r'\bby\b|\bmatch\b|\bfun\b', trecho[:marcas[0].start()]):
        return []
    recuo = min(len(m.group(0)) - len(m.group(0).lstrip()) for m in marcas)
    marcas = [m for m in marcas if len(m.group(0)) - len(m.group(0).lstrip()) == recuo]          # só os de fora (um `cases … with` interno é mais recuado)
    saida = []
    for i, m in enumerate(marcas):
        fim = marcas[i + 1].start() if i + 1 < len(marcas) else len(trecho)
        ini_b = base + len(trecho[:m.end()].encode('utf-8'))
        saida.append((m.group(1), trecho[m.end():fim].strip(), ini_b, base + len(trecho[:fim].encode('utf-8'))))
    return saida


def prova_por_bracos(r, bracos, raizes):
    L = ['A demonstração é feita por casos: há %d.' % len(bracos), r'\begin{itemize}']
    for padrao, corpo, ini, fim in bracos:
        L.append(r'\item \textbf{Caso} %s.' % tt(comentario(padrao)))
        dentro = [t for t in raizes if ini <= t['ini'] < fim]
        if dentro:
            if dentro[0]['antes']:
                L.append('Neste caso, queremos mostrar que %s.' % r.f(dentro[0]['antes'][0]['alvo']))
            L.extend(r.prova(dentro))
        else:          # não declaro o objetivo deste caso: o tipo registrado num termo como `rfl` é o genérico, não o do caso
            L.append('No Lean, este caso é resolvido diretamente pelo termo %s.' % tt(comentario(corpo)))
    L.append(r'\end{itemize}')
    return L


def prova_por_termo(r, fonte, d):
    """demonstração sem táticas. Se houver ramos `| padrão => …`, cada um é explicado; senão, a árvore do termo (que o próprio Lean montou) é narrada"""
    trecho = '\n'.join(fonte.split('\n')[d['linha'] - 1:d['linhaFim']])
    saida = []
    arvore = d['enunciado'].get('termo')
    bracos = [] if ':=' in trecho.split('\n|')[0] and not re.search(r':=\s*(fun\s*)?\n\s*\|', trecho) else re.findall(r'(?m)^\s*\|\s*(.*?)\s*=>', trecho)
    if bracos:
        saida.extend(['A demonstração é feita por casos, um para cada forma do argumento. No código, cada caso está escrito assim:',
                      r'\begin{itemize}'])
        linhas = [x for x in trecho.split('\n') if re.match(r'\s*\|', x)]
        saida.extend(r'\item %s' % tt(comentario(x.strip().lstrip('|').strip())) for x in linhas)
        saida.append(r'\end{itemize}')
        r.nao_traduzidos.append('demonstração por padrões: %s (cada caso é mostrado como está no código)' % d['nome'])
        saida.append(r'\passoNaoTraduzido{o raciocínio de cada caso não foi reescrito em palavras; confira no código acima.}')
        return saida
    if arvore:
        n = narra_termo(r, arvore, trecho)
        saida.extend(n)
    else:
        r.nao_traduzidos.append('demonstração sem táticas: %s' % d['nome'])
        saida.append(r'\passoNaoTraduzido{demonstração escrita sem táticas: %s}' % tt(comentario(trecho)))
    termo = trecho.split(':=', 1)[-1].strip()
    saida.append(r'\noindent{\small (No Lean, a demonstração é o termo %s.)}' % tt(comentario(termo)))
    return saida


def narra_termo(r, a, trecho, nivel=0):
    """frases para um nó da árvore de um termo de prova; só cita resultados que o autor escreveu"""
    k = a['k']

    def escrito(nome):
        return re.search(r'(?<![\w\'])' + re.escape(nome.split('.')[-1]) + r'(?![\w\'])', trecho) is not None

    def nao(motivo):
        r.nao_traduzidos.append('parte do termo não explicada (%s)' % motivo)
        return [r'\passoNaoTraduzido{parte do termo não explicada (%s); aqui se prova %s}' % (motivo, r.f(a['alvo']))]
    if k == 'intro':
        hips = [dict(var=v['var'], prop=v['prop'], tipo=v['tipo'], tipoE=v.get('tipoE')) for v in a['vars']]
        s = r.frase_novas(hips)
        return [(s + ' Queremos mostrar que %s.' % r.f(a['corpo']['alvo'])).strip()] + narra_termo(r, a['corpo'], trecho, nivel)
    if k == 'hip':
        return ['%s é justamente uma das hipóteses.' % r.f(a['alvo'])]
    if k == 'refl':
        return ['Os dois lados de %s coincidem por definição.' % r.f(a['alvo'])]
    if k == 'testemunha':
        return ['Tomamos %s como o elemento procurado. Resta verificar que %s.' % (r.f(a['w']), r.f(a['corpo']['alvo']))] + narra_termo(r, a['corpo'], trecho, nivel)
    if k == 'ou':
        return ['Basta mostrar a %s alternativa, %s.' % ('primeira' if a['lado'] == 1 else 'segunda', r.f(a['corpo']['alvo']))] + narra_termo(r, a['corpo'], trecho, nivel)
    if k == 'par':
        sse = a['conectivo'] == 'sse'
        L = ['Provamos as duas implicações.' if sse else 'Mostramos as duas partes separadamente.', r'\begin{itemize}']
        for i, p in enumerate(a['partes']):
            titulo = (r'($\Rightarrow$)' if i == 0 else r'($\Leftarrow$)') if sse else ('Primeira parte' if i == 0 else 'Segunda parte')
            L.append(r'\item \textbf{%s.} Queremos mostrar que %s.' % (titulo, r.f(p['alvo'])))
            L.extend(narra_termo(r, p, trecho, nivel + 1))
        return L + [r'\end{itemize}']
    if k == 'absurdo':
        L = ['As informações disponíveis levam a uma contradição, de onde segue %s.' % r.f(a['alvo'])]
        for p in a['partes']:
            L.extend(narra_termo(r, p, trecho, nivel + 1))
        return L
    if k == 'casos':
        return nao('análise de casos por padrões')
    if k == 'aplica':
        nome = a['nome']
        if nome in ('And.left', 'And.right', 'Iff.mp', 'Iff.mpr') and a['provas']:
            parte = {'And.left': 'a primeira parte', 'And.right': 'a segunda parte', 'Iff.mp': 'a implicação direta', 'Iff.mpr': 'a implicação recíproca'}[nome]
            fonte_ = a['provas'][0]
            L = ['%s segue usando %s de %s.' % (r.f(a['alvo']), parte, r.f(fonte_['alvo']))]
            for p in a['provas'][1:]:
                L.extend(narra_termo(r, p, trecho, nivel + 1) if p['k'] != 'hip' else [])
            if fonte_['k'] != 'hip':
                L.extend(narra_termo(r, fonte_, trecho, nivel + 1))
            return L
        if nome and not escrito(nome):
            return nao('o Lean usou um resultado auxiliar que não está escrito no código')
        quem = r.referencia(nome) if nome else r.f(a['hip'])
        dados = junta([r.f(x) for x in a['dados']])
        diretas = [p for p in a['provas'] if p['k'] == 'hip']
        outras = [p for p in a['provas'] if p['k'] != 'hip']
        s = '%s segue %s' % (r.f(a['alvo']), de(quem))
        if dados:
            s += ', aplicad%s a %s' % ('a' if quem.startswith('a ') else 'o', dados)
        if diretas:
            s += ', usando %s' % junta(list(dict.fromkeys(r.f(p['alvo']) for p in diretas)))
        L = [maiuscula(s) + '.']
        if outras:
            L.append('Isso exige o que se prova a seguir.')
            L.append(r'\begin{itemize}')
            for p in outras:
                L.append(r'\item Prova de %s:' % r.f(p['alvo']))
                L.extend(narra_termo(r, p, trecho, nivel + 1))
            L.append(r'\end{itemize}')
        return L
    return nao('construção que o conversor não conhece')


def conserta_prosa(s):
    """comentário de documentação do Lean (texto livre, às vezes com `código`) em LaTeX"""
    partes = re.split(r'`([^`]*)`', ' '.join(s.split()))
    out = []
    for i, p in enumerate(partes):
        out.append(tt(p) if i % 2 else tt(p)[len(r'\texttt{'):-1])
    return ''.join(out)


def paragrafos(linhas):
    """separa em parágrafos, sem linhas em branco dentro de ambientes de fórmula"""
    out = []
    for x in linhas:
        if not x:
            continue
        out.append(x)
        if not x.startswith('%') and not x.startswith(r'\begin') and not x.startswith(r'\item'):
            out.append('')
    return out


# ------------------------------------------------------------------------------------------------ conferidor
def _norm(s):
    return re.sub(r'\s+', '', s)


def conferir(tex, manifesto):
    """o texto revisado (por você ou por uma IA) ainda traz TODAS as fórmulas, sem alteração e sem fórmulas novas? Devolve os problemas por declaração:
    {'nome', 'onde': 'enunciado' | 'demonstração' | 'fórmula nova' | 'marcas', 'falta': [fórmulas]}.
    “Fórmula nova” pega a alteração de uma só das cópias de uma fórmula repetida; uma fórmula acrescentada de propósito também aparece, para você decidir."""
    problemas = []
    for m in manifesto:
        ini = re.search(r'^%\s*wl:ini\s+' + re.escape(m['nome']) + r'\s*$', tex, re.M)
        fim = re.search(r'^%\s*wl:fim\s+' + re.escape(m['nome']) + r'\s*$', tex, re.M)
        if not ini or not fim or fim.start() < ini.end():
            problemas.append({'nome': m['nome'], 'falta': ['as marcas % wl:ini / % wl:fim desta declaração'], 'onde': 'marcas'})
            continue
        bloco = tex[ini.end():fim.start()]
        sem = _norm(re.sub(r'(?m)(?<!\\)%.*$', '', bloco))
        amb = 'teorema' if m['especie'] == 'teorema' else 'definicao'
        enu = re.search(r'\\begin\{%s\}(.*?)\\end\{%s\}' % (amb, amb), re.sub(r'(?m)(?<!\\)%.*$', '', bloco), re.S)
        faltam = [f for f in m['enunciado'] if _norm(f) not in _norm(enu.group(1) if enu else '')]
        if faltam:
            problemas.append({'nome': m['nome'], 'falta': faltam, 'onde': 'enunciado'})
        faltam = [f for f in dict.fromkeys(m['prova']) if _norm(f) not in sem]
        if faltam:
            problemas.append({'nome': m['nome'], 'falta': faltam, 'onde': 'demonstração'})
        conhecidas = {_norm(f) for f in m['enunciado'] + m['prova']}
        novas = [f for f in formulas_de(bloco) if _norm(f) not in conhecidas]
        if novas:
            problemas.append({'nome': m['nome'], 'falta': novas, 'onde': 'fórmula nova'})
    return problemas
