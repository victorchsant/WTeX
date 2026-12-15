"""Gerador de TeX: monta um .tex de artigo a partir dos blocos escolhidos (seções, texto livre, enunciados)."""
import hashlib, os, re, shutil, subprocess, unicodedata
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)      # a janela preta do prompt não aparece ao compilar
from pathlib import Path
import db
from db import DADOS
from idioma import detectar

# tipo do enunciado -> (ambiente, nome pt, nome en, estilo amsthm)
ENV = {
    'teo': ('theorem', 'Teorema', 'Theorem', 'plain'), 'lema': ('lemma', 'Lema', 'Lemma', 'plain'),
    'prop': ('proposition', 'Proposição', 'Proposition', 'plain'), 'coro': ('corollary', 'Corolário', 'Corollary', 'plain'),
    'conj': ('conjecture', 'Conjectura', 'Conjecture', 'plain'), 'afirm': ('claim', 'Afirmação', 'Claim', 'plain'),
    'def': ('definition', 'Definição', 'Definition', 'definition'), 'ex': ('example', 'Exemplo', 'Example', 'definition'),
    'hip': ('assumption', 'Hipótese', 'Assumption', 'definition'), 'cond': ('condition', 'Condição', 'Condition', 'definition'),
    'prob': ('problem', 'Problema', 'Problem', 'definition'),
    'obs': ('remark', 'Observação', 'Remark', 'remark'), 'not': ('notation', 'Notação', 'Notation', 'remark'),
}
NUMERADOS_JUNTOS = ('theorem', 'lemma', 'proposition', 'corollary', 'conjecture', 'claim', 'definition', 'example', 'assumption', 'condition', 'problem')

GREGO = {'α': 'alpha', 'β': 'beta', 'γ': 'gamma', 'δ': 'delta', 'ε': 'varepsilon', 'ϵ': 'epsilon', 'ζ': 'zeta', 'η': 'eta', 'θ': 'theta', 'ϑ': 'vartheta',
         'ι': 'iota', 'κ': 'kappa', 'λ': 'lambda', 'μ': 'mu', 'ν': 'nu', 'ξ': 'xi', 'π': 'pi', 'ρ': 'rho', 'σ': 'sigma', 'τ': 'tau', 'υ': 'upsilon',
         'φ': 'phi', 'ϕ': 'varphi', 'χ': 'chi', 'ψ': 'psi', 'ω': 'omega', 'Γ': 'Gamma', 'Δ': 'Delta', 'Θ': 'Theta', 'Λ': 'Lambda', 'Ξ': 'Xi', 'Π': 'Pi',
         'Σ': 'Sigma', 'Υ': 'Upsilon', 'Φ': 'Phi', 'Ψ': 'Psi', 'Ω': 'Omega', 'ϱ': 'varrho', 'ς': 'varsigma', 'ϖ': 'varpi'}
SIMBOLOS = {'∈': 'in', '∉': 'notin', '≤': 'leq', '≥': 'geq', '≠': 'neq', '∞': 'infty', '∇': 'nabla', '∂': 'partial', '∫': 'int', '∑': 'sum', '∏': 'prod',
            '→': 'to', '←': 'leftarrow', '⇒': 'Rightarrow', '⇐': 'Leftarrow', '⇔': 'Leftrightarrow', '↦': 'mapsto', '×': 'times', '·': 'cdot', '±': 'pm', '∓': 'mp',
            '⊂': 'subset', '⊆': 'subseteq', '⊃': 'supset', '⊇': 'supseteq', '∩': 'cap', '∪': 'cup', '∀': 'forall', '∃': 'exists', '≈': 'approx', '∼': 'sim',
            '≡': 'equiv', '⟨': 'langle', '⟩': 'rangle', '∆': 'Delta', '√': 'surd', '∅': 'emptyset', '⊥': 'perp', '∘': 'circ', '≪': 'll', '≫': 'gg', '∧': 'wedge',
            '∨': 'vee', '⊗': 'otimes', '⊕': 'oplus', '†': 'dagger', '□': 'square', '△': 'triangle', '≃': 'simeq', '≅': 'cong', '∝': 'propto', '…': 'dots', '⋯': 'cdots'}
CHARS_MATEMATICOS = {'ℝ': r'\mathbb{R}', 'ℕ': r'\mathbb{N}', 'ℤ': r'\mathbb{Z}', 'ℚ': r'\mathbb{Q}', 'ℂ': r'\mathbb{C}', 'ℍ': r'\mathbb{H}', '‖': r'\|', '∥': r'\|',
                     '′': "'", '−': '-', '⁄': '/'}
TEXTO = {'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬀ': 'ff', 'ﬃ': 'ffi', 'ﬄ': 'ffl', '’': "'", '‘': '`', '“': '``', '”': "''", '–': '--', '—': '---', '\u00a0': ' ', '•': r'\textbullet{}',
         '\u200b': '', '\ufb01': 'fi'}
ESPECIAIS = {'&': r'\&', '%': r'\%', '#': r'\#', '_': r'\_', '{': r'\{', '}': r'\}', '~': r'\textasciitilde{}', '^': r'\textasciicircum{}', '\\': r'\textbackslash{}', '$': r'\$'}
MATH_RE = re.compile(r'(\\\[.*?\\\]|\$\$.*?\$\$|\$[^$]*\$|\\\(.*?\\\))', re.S)


SOBRE = {'⁰': '^{0}', '¹': '^{1}', '²': '^{2}', '³': '^{3}', '⁴': '^{4}', '⁵': '^{5}', '⁶': '^{6}', '⁷': '^{7}', '⁸': '^{8}', '⁹': '^{9}', '⁺': '^{+}', '⁻': '^{-}',
         '₀': '_{0}', '₁': '_{1}', '₂': '_{2}', '₃': '_{3}', '₄': '_{4}', '₅': '_{5}', '₆': '_{6}', '₇': '_{7}', '₈': '_{8}', '₉': '_{9}', '°': '^{\\circ}', 'µ': '\\mu', 'Ω': '\\Omega',
         'ℓ': '\\ell', '∗': '\\ast', '∖': '\\setminus', '⊤': '\\top', '¬': '\\neg', '∠': '\\angle', '∣': '\\mid', '⌊': '\\lfloor', '⌋': '\\rfloor', '⌈': '\\lceil', '⌉': '\\rceil',
         '≲': '\\lesssim', '≳': '\\gtrsim', '⟶': '\\longrightarrow', '⟹': '\\Longrightarrow', '↔': '\\leftrightarrow', '↗': '\\nearrow', '⊊': '\\subsetneq', '∁': '\\complement'}
SOBRE['Ω'] = '\\Omega'     # sinal de ohm usado como Ω em alguns PDFs
SOBRE['µ'] = '\\mu'        # sinal de micro
IGNORAR = set('¯˜ˆ´¨˙ˇ˘˚¸̀́̂̃̄̅̇̈̊̌�⁡⁢⁣')


def _matematico(c):
    """comando matemático (sem $) para um caractere unicode, ou None"""
    if c in GREGO:
        return '\\' + GREGO[c]
    if c in SIMBOLOS:
        return '\\' + SIMBOLOS[c]
    if c in CHARS_MATEMATICOS:
        return CHARS_MATEMATICOS[c]
    if c in SOBRE:
        return SOBRE[c]
    return None


def trecho_texto(t):
    """texto comum (fora de $...$): escapa caracteres especiais e junta os símbolos unicode vizinhos num único $...$"""
    toks = []   # (é_matemática, texto)
    for c in t:
        if c in TEXTO:
            toks.append((False, TEXTO[c])); continue
        if c in ESPECIAIS:
            toks.append((False, ESPECIAIS[c])); continue
        m = _matematico(c)
        if m is not None:
            toks.append((True, m)); continue
        if c in IGNORAR:
            continue
        if c.isascii() or c == '\n' or (ord(c) < 0x250 and c.isalpha()):
            toks.append((False, c)); continue
        if unicodedata.category(c).startswith(('M', 'Z', 'C')):
            continue
        n = unicodedata.normalize('NFKD', c)
        if n != c and n.isascii() and n.strip():      # letras matemáticas em itálico/negrito etc.
            toks.append((True, n)); continue
        toks.append((False, r'\textbf{[?]}'))
    out, i = [], 0
    while i < len(toks):
        if not toks[i][0]:
            out.append(toks[i][1]); i += 1; continue
        partes, j = [], i
        while j < len(toks):
            if toks[j][0]:
                partes.append(toks[j][1]); j += 1
            elif toks[j][1] == ' ' and j + 1 < len(toks) and toks[j + 1][0]:
                j += 1                                  # espaço entre dois símbolos: continua no mesmo $...$
            else:
                break
        out.append('$' + ' '.join(partes) + '$'); i = j
    return ''.join(out)


def texto_para_tex(texto):
    """texto do enunciado (misto: texto do PDF + \\[...\\] / $...$ em LaTeX) -> LaTeX compilável"""
    partes = MATH_RE.split(texto or '')
    out = []
    for p in partes:
        if not p:
            continue
        if MATH_RE.fullmatch(p):
            out.append(p)
        else:
            out.append(trecho_texto(p))
    r = ''.join(out)
    r = re.sub(r'[ \t]*\n[ \t]*', '\n', r.strip())
    return re.sub(r'(?<!\\\])\n(?!\\\[)', ' ', r)


def esc(t):
    return ''.join(ESPECIAIS.get(c, TEXTO.get(c, c)) for c in (t or ''))


def chave_de(nome):
    s = unicodedata.normalize('NFKD', nome).encode('ascii', 'ignore').decode()
    return re.sub(r'[^A-Za-z0-9]+', '', s.title())[:24] or 'ref'


def sha(t):
    return hashlib.sha1((t or '').encode('utf-8')).hexdigest()[:16]


def buscar_traducao(chave, lang):
    return db.q1('SELECT * FROM traducoes WHERE chave=? AND lang=?', (chave, lang))


CONFIG_PADRAO = {'traducao': 'original', 'traduzir_meus_textos': True, 'modelo': 'article', 'idioma': 'brazilian', 'tamanho': '11pt', 'titulo': 'Título do trabalho', 'autor': '', 'data': '\\today',
                 'resumo': '', 'palavras_chave': '', 'motor': 'pdflatex', 'citar': True, 'numeracao_secao': True, 'extra_preambulo': ''}


def gerar(cfg, blocos, enunciados, papers):
    """devolve (tex, chaves_citadas, pendentes). enunciados: {id: dict}; papers: {id: dict}.
    Com c['traducao'] = 'pt' ou 'en', usa as traduções guardadas (as que faltam entram no original e contam em pendentes)."""
    c = {**CONFIG_PADRAO, **(cfg or {})}
    alvo = c['traducao'] if c.get('traducao') in ('pt', 'en') else None
    if alvo:
        c['idioma'] = 'brazilian' if alvo == 'pt' else 'english'
    pt = c['idioma'] in ('brazilian', 'portuguese')
    pend = []

    def T(chave, original):
        if not alvo or not (original or '').strip() or detectar(original) == alvo:
            return original
        r = buscar_traducao(chave, alvo)
        if r and (r['editado'] or r['origem_hash'] == sha(original)):
            return r['texto']
        pend.append(chave)
        return original

    def Th(original):          # textos escritos pelo usuário: chave pelo conteúdo
        return T('h' + sha(original), original) if c.get('traduzir_meus_textos', True) else original
    usados, cites = set(), []
    corpo = []
    for b in blocos:
        t = b.get('tipo')
        if t in ('secao', 'subsecao', 'subsubsecao'):
            cmd = {'secao': 'section', 'subsecao': 'subsection', 'subsubsecao': 'subsubsection'}[t]
            corpo.append(f"\\{cmd}{'' if c['numeracao_secao'] else '*'}{{{esc(Th(b.get('titulo', '')))}}}\n")
        elif t == 'texto':
            corpo.append(Th((b.get('texto') or '').strip()) + '\n')
        elif t == 'enunciado':
            e = enunciados.get(b.get('enun_id'))
            if not e:
                corpo.append(f"% enunciado {b.get('enun_id')} não encontrado\n")
                continue
            amb = ENV.get(b.get('ambiente') or e['tipo'], ENV['teo'])
            usados.add(amb)
            corpo_tex = (b.get('texto_local') or '').strip() or texto_para_tex(T(f"e{e['id']}:texto", e['texto']))
            opcoes = []
            tit = (Th(b['titulo']) if b.get('titulo') is not None else T(f"e{e['id']}:titulo", e.get('titulo') or '')) or ''
            if tit:
                opcoes.append(esc(tit))
            if c['citar'] and b.get('mostrar_origem', True):
                pa = papers.get(e['paper_id'])
                if pa:
                    k = pa.get('chave') or chave_de(pa['nome'])
                    if k not in cites:
                        cites.append(k)
                    rot = f"{amb[1] if pt else amb[2]} {e['numero']}".strip()
                    opcoes.append(f"\\cite[{rot}]{{{k}}}" if e.get('numero') else f"\\cite{{{k}}}")
            op = '[' + '{' + '; '.join(opcoes) + '}' + ']' if opcoes else ''
            corpo.append(f"\\begin{{{amb[0]}}}{op}\n{corpo_tex}\n\\end{{{amb[0]}}}\n")
            if b.get('incluir_prova') and (e.get('prova') or '').strip():
                pr = re.sub(r'^\s*(Proof|Demonstração|Prova)( (of|de) [^.]{1,40})?\s*[.:]?\s*', '', T(f"e{e['id']}:prova", e['prova']).strip())
                pr = re.sub(r'[∎□■◻]\s*$', '', pr)
                corpo.append('\\begin{proof}\n' + texto_para_tex(pr) + '\n\\end{proof}\n')
        elif t == 'prova':
            corpo.append('\\begin{proof}\n' + Th((b.get('texto') or '').strip()) + '\n\\end{proof}\n')
    # preâmbulo
    amsart = c['modelo'] == 'amsart'
    classe = {'article': f"\\documentclass[{c['tamanho']},a4paper]{{article}}", 'amsart': f"\\documentclass[{c['tamanho']}]{{amsart}}",
              'report': f"\\documentclass[{c['tamanho']},a4paper]{{report}}", 'twocolumn': f"\\documentclass[{c['tamanho']},a4paper,twocolumn]{{article}}"}.get(c['modelo'])
    pre = [classe, '\\usepackage[utf8]{inputenc}', '\\usepackage[T1]{fontenc}', f"\\usepackage[{c['idioma']}]{{babel}}",
           '\\usepackage{amsmath,amssymb,amsthm,mathtools}']
    if not amsart:
        pre.append('\\usepackage[a4paper,margin=2.5cm]{geometry}')
    pre.append('\\usepackage{hyperref}')
    if any(a[0] in NUMERADOS_JUNTOS for a in usados):
        # 'theorem' é sempre declarado primeiro: é o contador comum de teoremas, lemas, definições, exemplos...
        pre.append('\\theoremstyle{plain}')
        nome_t = 'Teorema' if pt else 'Theorem'
        pre.append(f"\\newtheorem{{theorem}}{{{nome_t}}}[section]" if c['numeracao_secao'] and c['modelo'] != 'twocolumn_x' else f"\\newtheorem{{theorem}}{{{nome_t}}}")
    estilos = {}
    for amb in sorted(usados):
        if amb[0] != 'theorem':
            estilos.setdefault(amb[3], []).append(amb)
    for estilo in ('plain', 'definition', 'remark'):
        if estilo not in estilos:
            continue
        pre.append(f'\\theoremstyle{{{estilo}}}')
        for amb in estilos[estilo]:
            nome = amb[1] if pt else amb[2]
            if amb[0] in NUMERADOS_JUNTOS:
                pre.append(f"\\newtheorem{{{amb[0]}}}[theorem]{{{nome}}}")
            else:
                pre.append(f"\\newtheorem*{{{amb[0]}}}{{{nome}}}")
    if c.get('extra_preambulo'):
        pre.append(c['extra_preambulo'])
    pre.append(f"\\title{{{esc(Th(c['titulo']))}}}")
    pre.append(f"\\author{{{esc(c['autor'])}}}")
    pre.append(f"\\date{{{c['data']}}}")
    doc = ['\\begin{document}']
    resumo = f"\\begin{{abstract}}\n{Th(c['resumo'].strip())}\n\\end{{abstract}}\n" if c.get('resumo', '').strip() else ''
    kw = f"\\noindent\\textbf{{{'Palavras-chave' if pt else 'Keywords'}:}} {esc(Th(c['palavras_chave']))}\n" if c.get('palavras_chave', '').strip() else ''
    if amsart:
        doc += [resumo, '\\maketitle', kw]
    else:
        doc += ['\\maketitle', resumo, kw]
    doc += corpo
    if cites:
        doc.append('\\begin{thebibliography}{99}')
        for k in cites:
            pa = next((p for p in papers.values() if (p.get('chave') or chave_de(p['nome'])) == k), None)
            partes = [esc(pa.get('autor') or '')] if pa and pa.get('autor') else []
            titulo = (pa.get('titulo') or pa['nome']) if pa else k
            partes.append('\\emph{' + esc(titulo) + '}')
            if pa and pa.get('revista'):
                partes.append(esc(pa['revista']))
            if pa and pa.get('ano'):
                partes.append(esc(pa['ano']))
            doc.append(f"\\bibitem{{{k}}} " + '. '.join(partes) + '.')
        doc.append('\\end{thebibliography}')
    doc.append('\\end{document}')
    return '\n'.join(pre) + '\n\n' + '\n'.join(x for x in doc if x is not None) + '\n', cites, pend


def _achar(motor):
    exe = shutil.which(motor)
    if exe:
        return exe
    base = Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'MiKTeX' / 'miktex' / 'bin' / 'x64' / (motor + '.exe')
    return str(base) if base.exists() else None


def compilar(doc_id, tex, motor='pdflatex'):
    pasta = DADOS / 'tex' / str(doc_id)
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / 'main.tex').write_text(tex, encoding='utf-8')
    (pasta / 'main.pdf').unlink(missing_ok=True)
    for velho in pasta.glob('pag_*.png'):
        velho.unlink(missing_ok=True)
    exe = _achar(motor)
    if not exe:
        return {'ok': False, 'erro': f'{motor} não encontrado (instale o MiKTeX).', 'log': ''}
    log = ''
    for _ in range(2):
        try:
            r = subprocess.run([exe, '-interaction=nonstopmode', '-halt-on-error', '--enable-installer', 'main.tex'], cwd=str(pasta), capture_output=True, timeout=240, creationflags=SEM_JANELA)
        except subprocess.TimeoutExpired:
            return {'ok': False, 'erro': 'tempo esgotado na compilação (240 s)', 'log': log}
        log = r.stdout.decode('utf-8', 'ignore')
        if r.returncode != 0:
            break
    ok = (pasta / 'main.pdf').exists()
    erro = ''
    if not ok:
        linhas = log.splitlines()
        i = next((k for k, l in enumerate(linhas) if l.startswith('!')), None)
        erro = '\n'.join(linhas[i:i + 9]) if i is not None else log[-600:]
    return {'ok': ok, 'erro': erro.strip(), 'log': log[-4000:]}
