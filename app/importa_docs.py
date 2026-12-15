# -*- coding: utf-8 -*-
"""WTeX — importa documentos para LaTeX SEM programas externos (nada de pandoc):
  .docx (Word)      títulos, parágrafos, negrito/itálico/sublinhado, listas, tabelas, imagens, notas de rodapé, links, equações (OMML → LaTeX)
  .odt (LibreOffice) títulos, parágrafos, formatação, listas, tabelas, imagens, notas de rodapé, links
  .md / .markdown   títulos, ênfase, listas, código, citações, tabelas, imagens, links, matemática $…$
  .html / .htm      h1–h6, p, listas, tabelas, imagens, links, ênfase, código
  .txt              parágrafos (e títulos numerados / em maiúsculas)
  .pdf              texto (títulos por tamanho de letra, parágrafos, listas); equações e figuras não são reconhecidas
e exporta LaTeX para Markdown e texto puro.
Cada função devolve {'tex': str, 'figuras': [(nome, bytes)], 'avisos': [str]}; `importa()` grava tudo ao lado do original."""
import io
import re
import zipfile
import html as _html
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path

# ====================================================================== texto → LaTeX
_ESP = {'\\': r'\textbackslash{}', '&': r'\&', '%': r'\%', '$': r'\$', '#': r'\#', '_': r'\_', '{': r'\{', '}': r'\}', '~': r'\textasciitilde{}', '^': r'\textasciicircum{}'}
_GREGO = dict(zip('αβγδεζηθικλμνξοπρστυφχψω', 'alpha beta gamma delta epsilon zeta eta theta iota kappa lambda mu nu xi o pi rho sigma tau upsilon phi chi psi omega'.split()))
_GREGO.update(dict(zip('ΓΔΘΛΞΠΣΦΨΩ', 'Gamma Delta Theta Lambda Xi Pi Sigma Phi Psi Omega'.split())))
_GREGO.update({'ε': 'varepsilon', 'φ': 'varphi', 'ϑ': 'vartheta', 'ϕ': 'phi', 'ς': 'varsigma'})
_SIMB = {'≤': r'\le', '≥': r'\ge', '≠': r'\ne', '≈': r'\approx', '±': r'\pm', '∓': r'\mp', '×': r'\times', '÷': r'\div', '·': r'\cdot', '⋅': r'\cdot', '∞': r'\infty', '→': r'\to', '←': r'\leftarrow',
         '⇒': r'\Rightarrow', '⇔': r'\Leftrightarrow', '↔': r'\leftrightarrow', '∈': r'\in', '∉': r'\notin', '⊂': r'\subset', '⊆': r'\subseteq', '∪': r'\cup', '∩': r'\cap', '∅': r'\emptyset', '∀': r'\forall',
         '∃': r'\exists', '∂': r'\partial', '∇': r'\nabla', '∑': r'\sum', '∏': r'\prod', '∫': r'\int', '∬': r'\iint', '∭': r'\iiint', '∮': r'\oint', '√': r'\sqrt', '∝': r'\propto', '≡': r'\equiv', '∼': r'\sim',
         '≪': r'\ll', '≫': r'\gg', '∧': r'\wedge', '∨': r'\vee', '¬': r'\neg', '⊕': r'\oplus', '⊗': r'\otimes', '∘': r'\circ', '′': "'", '″': "''", '…': r'\ldots', '−': '-', '∙': r'\cdot', 'ℝ': r'\mathbb{R}',
         'ℕ': r'\mathbb{N}', 'ℤ': r'\mathbb{Z}', 'ℚ': r'\mathbb{Q}', 'ℂ': r'\mathbb{C}', 'ℏ': r'\hbar', 'ℓ': r'\ell', '∠': r'\angle', '⊥': r'\perp', '∥': r'\parallel', '△': r'\triangle', '°': r'^{\circ}'}
_TEXTO_UNI = {'≤': r'$\le$', '≥': r'$\ge$', '≠': r'$\ne$', '≈': r'$\approx$', '∞': r'$\infty$', '→': r'$\to$', '←': r'$\leftarrow$', '⇒': r'$\Rightarrow$', '∈': r'$\in$', '−': '$-$', '•': r'\textbullet{}',
              '±': r'$\pm$', '∑': r'$\sum$', '√': r'$\sqrt{\ }$', '\u00a0': '~', '\u2002': ' ', '\u2003': ' ', '\u2009': r'\,', '\u200b': '', '\u00ad': r'\-', '\ufeff': '', '\u2212': '$-$', '\uf0b7': r'\textbullet{}',
              '\u2022': r'\textbullet{}', '\u25cf': r'\textbullet{}', '\u2192': r'$\to$', '\u2264': r'$\le$', '\u2265': r'$\ge$', '°': r'\textdegree{}'}
_TEXTO_UNI.update({k: '$\\%s$' % v for k, v in _GREGO.items()})


def esc(t):
    """texto comum → LaTeX (caracteres especiais e símbolos que o pdflatex não conhece no texto)"""
    r = []
    for ch in t:
        if ch in _ESP:
            r.append(_ESP[ch])
        elif ch in _TEXTO_UNI:
            r.append(_TEXTO_UNI[ch])
        elif ch == '\t':
            r.append('~~~~')
        else:
            r.append(ch)
    return ''.join(r)


class Run:
    """pedaço de texto com formatação (fmt: conjunto de 'b','i','u','s','sup','sub','tt') ou LaTeX bruto"""
    __slots__ = ('texto', 'fmt', 'raw')

    def __init__(self, texto='', fmt=(), raw=False):
        self.texto = texto
        self.fmt = frozenset(fmt)
        self.raw = raw


_ENV = {'b': r'\textbf{%s}', 'i': r'\textit{%s}', 'u': r'\uline{%s}', 's': r'\sout{%s}', 'sup': r'\textsuperscript{%s}', 'sub': r'\textsubscript{%s}', 'tt': r'\texttt{%s}'}


def emite(runs, ignora=()):
    """junta os pedaços vizinhos de mesma formatação e escreve o LaTeX"""
    fund = []
    for r in runs:
        if fund and not r.raw and not fund[-1].raw and fund[-1].fmt == r.fmt:
            fund[-1] = Run(fund[-1].texto + r.texto, r.fmt)
        else:
            fund.append(r)
    saida = []
    for r in fund:
        if r.raw:
            saida.append(r.texto)
            continue
        s = esc(r.texto)
        if not s.strip():
            saida.append(s)
            continue
        ini = s[:len(s) - len(s.lstrip())]
        fim = s[len(s.rstrip()):]
        s = s.strip()
        for f in ('tt', 'b', 'i', 'u', 's', 'sup', 'sub'):
            if f in r.fmt and f not in ignora:
                s = _ENV[f] % s
        saida.append(ini + s + fim)
    return ''.join(saida)


def _salva_nome(nome, usados):
    base = re.sub(r'[^\w.\-]', '_', nome)
    n, k = base, 1
    while n in usados:
        stem, ext = (base.rsplit('.', 1) + [''])[:2]
        n = '%s_%d.%s' % (stem, k, ext) if ext else '%s_%d' % (stem, k)
        k += 1
    usados.add(n)
    return n


def _imagem_utilizavel(nome, dados, usados, avisos):
    """devolve (nome_final, bytes) com um formato que o pdflatex lê (png/jpg/pdf); converte gif/bmp/tif/webp com o PIL; None se não der"""
    ext = nome.rsplit('.', 1)[-1].lower() if '.' in nome else ''
    if ext in ('png', 'jpg', 'jpeg', 'pdf'):
        return _salva_nome(nome, usados), dados
    try:
        from PIL import Image
        im = Image.open(io.BytesIO(dados))
        buf = io.BytesIO()
        im.convert('RGBA' if im.mode in ('RGBA', 'LA', 'P') else 'RGB').save(buf, 'PNG')
        return _salva_nome(nome.rsplit('.', 1)[0] + '.png', usados), buf.getvalue()
    except Exception:
        avisos.append('Imagem “%s” não convertida (formato %s não lido pelo LaTeX): troque por PNG/JPG.' % (nome, ext or '?'))
        return None


# ====================================================================== estrutura do documento
def monta_documento(corpo, titulo='', autor='', classe='article', idioma='brazilian', so_corpo=False, pacotes_extra=(), data=''):
    if so_corpo:
        return corpo.strip() + '\n'
    pac = [r'\usepackage[utf8]{inputenc}', r'\usepackage[T1]{fontenc}', r'\usepackage[%s]{babel}' % idioma, r'\usepackage{amsmath,amssymb}', r'\usepackage{graphicx}', r'\usepackage[normalem]{ulem}',
           r'\usepackage{booktabs,array}', r'\usepackage[a4paper,margin=2.5cm]{geometry}', r'\usepackage{hyperref}'] + list(pacotes_extra)
    cab = '\\documentclass[12pt,a4paper]{%s}\n' % classe + '\n'.join(pac) + '\n'
    if titulo:
        cab += '\\title{%s}\n\\author{%s}\n\\date{%s}\n' % (titulo, autor, data)
    cab += '\n\\begin{document}\n' + ('\\maketitle\n' if titulo else '') + '\n'
    return cab + corpo.strip() + '\n\n\\end{document}\n'


def _tabular(linhas, larg_total=0.92):
    """linhas: lista de listas de (tex_da_celula, span); escreve o ambiente table/tabular"""
    ncol = max((sum(s for _, s in l) for l in linhas), default=0)
    if not ncol:
        return ''
    larg = [1] * ncol
    for l in linhas:
        c = 0
        for tex, s in l:
            if s == 1 and c < ncol:
                larg[c] = max(larg[c], min(len(re.sub(r'\\[a-zA-Z]+\{?|[{}]', '', tex)), 80))
            c += s
    curto = sum(larg) <= 70
    if curto:
        spec = '|' + '|'.join('l' for _ in range(ncol)) + '|'
    else:
        soma = float(sum(max(w, 6) for w in larg))
        spec = '|' + '|'.join('p{%.3f\\linewidth}' % (larg_total * max(w, 6) / soma) for w in larg) + '|'
    out = ['\\begin{center}', '\\small', '\\begin{tabular}{%s}' % spec, '\\hline']
    for l in linhas:
        cels = []
        for tex, s in l:
            tex = tex.strip()
            cels.append(tex if s == 1 else '\\multicolumn{%d}{|l|}{%s}' % (s, tex))
        out.append(' & '.join(cels) + ' \\\\ \\hline')
    out += ['\\end{tabular}', '\\end{center}']
    return '\n'.join(out)


def _figura(nome, largura_cm=0, legenda=''):
    larg = '\\linewidth' if (not largura_cm or largura_cm > 14) else '%.1fcm' % largura_cm
    s = '\\begin{figure}[h]\n\\centering\n\\includegraphics[width=%s]{%s}\n' % (larg, nome)
    if legenda:
        s += '\\caption{%s}\n' % legenda
    return s + '\\end{figure}'


# ====================================================================== OMML (equações do Word) → LaTeX
_M = '{http://schemas.openxmlformats.org/officeDocument/2006/math}'
_W = '{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'


def _mtxt(t):
    r = []
    for ch in t:
        if ch in _GREGO:
            r.append('\\' + _GREGO[ch] + ' ')
        elif ch in _SIMB:
            r.append(_SIMB[ch] + ' ')
        elif ch in '#$%&_{}':
            r.append('\\' + ch)
        else:
            r.append(ch)
    return ''.join(r)


def _filhos(el, nome):
    return [c for c in el if c.tag == _M + nome]


def _arg(el, nome):
    f = el.find(_M + nome)
    return omml(f) if f is not None else ''


def omml(el):
    """converte um elemento OMML (m:oMath, m:e, m:num…) em LaTeX"""
    tag = el.tag.replace(_M, '')
    if tag == 'r':
        t = ''.join(x.text or '' for x in el.iter(_M + 't'))
        estilo = el.find(_M + 'rPr/' + _M + 'sty')
        s = _mtxt(t)
        if estilo is not None and estilo.get(_M + 'val') in ('p', 'b'):
            nome = re.fullmatch(r'[A-Za-z]{2,}', t.strip() or '-')
            if nome:
                return '\\mathrm{%s}' % t.strip()
        return s
    if tag == 'f':
        tipo = el.find(_M + 'fPr/' + _M + 'type')
        if tipo is not None and tipo.get(_M + 'val') in ('noBar',):
            return '\\binom{%s}{%s}' % (_arg(el, 'num'), _arg(el, 'den'))
        return '\\frac{%s}{%s}' % (_arg(el, 'num'), _arg(el, 'den'))
    if tag == 'sSup':
        return '{%s}^{%s}' % (_arg(el, 'e'), _arg(el, 'sup'))
    if tag == 'sSub':
        return '{%s}_{%s}' % (_arg(el, 'e'), _arg(el, 'sub'))
    if tag == 'sSubSup':
        return '{%s}_{%s}^{%s}' % (_arg(el, 'e'), _arg(el, 'sub'), _arg(el, 'sup'))
    if tag == 'sPre':
        return '{}_{%s}^{%s}{%s}' % (_arg(el, 'sub'), _arg(el, 'sup'), _arg(el, 'e'))
    if tag == 'rad':
        g = _arg(el, 'deg').strip()
        return '\\sqrt%s{%s}' % ('[%s]' % g if g else '', _arg(el, 'e'))
    if tag == 'nary':
        ch = el.find(_M + 'naryPr/' + _M + 'chr')
        c = ch.get(_M + 'val') if ch is not None else '∫'
        op = _SIMB.get(c, '\\sum' if c == '∑' else c)
        sub, sup = _arg(el, 'sub'), _arg(el, 'sup')
        return '%s%s%s %s' % (op, '_{%s}' % sub if sub else '', '^{%s}' % sup if sup else '', _arg(el, 'e'))
    if tag == 'd':
        pr = el.find(_M + 'dPr')
        ini, fim, sep = '(', ')', '|'
        if pr is not None:
            b, e, s = pr.find(_M + 'begChr'), pr.find(_M + 'endChr'), pr.find(_M + 'sepChr')
            if b is not None:
                ini = b.get(_M + 'val', '')
            if e is not None:
                fim = e.get(_M + 'val', '')
            if s is not None:
                sep = s.get(_M + 'val', '|')
        mapa = {'{': r'\{', '}': r'\}', '': '.', '〈': r'\langle', '〉': r'\rangle', '⟨': r'\langle', '⟩': r'\rangle', '⌊': r'\lfloor', '⌋': r'\rfloor', '⌈': r'\lceil', '⌉': r'\rceil', '‖': r'\|'}
        ini, fim = mapa.get(ini, ini or '.'), mapa.get(fim, fim or '.')
        return '\\left%s %s \\right%s' % (ini, (' ' + sep + ' ').join(omml(e) for e in _filhos(el, 'e')), fim)
    if tag == 'func':
        nome = ''.join(x.text or '' for x in el.find(_M + 'fName').iter(_M + 't')).strip() if el.find(_M + 'fName') is not None else ''
        known = {'sin', 'cos', 'tan', 'cot', 'sec', 'csc', 'log', 'ln', 'exp', 'lim', 'max', 'min', 'arcsin', 'arccos', 'arctan', 'sinh', 'cosh', 'tanh', 'det', 'gcd', 'deg', 'dim', 'ker', 'sup', 'inf'}
        pre = '\\' + nome if nome in known else '\\operatorname{%s}' % nome
        return '%s %s' % (pre, _arg(el, 'e'))
    if tag == 'acc':
        ch = el.find(_M + 'accPr/' + _M + 'chr')
        c = ch.get(_M + 'val') if ch is not None else '̂'
        cmd = {'̂': 'hat', '̃': 'tilde', '̄': 'bar', '⃗': 'vec', '̇': 'dot', '̈': 'ddot', '̌': 'check', '́': 'acute', '̀': 'grave', '→': 'vec', '˙': 'dot'}.get(c, 'hat')
        return '\\%s{%s}' % (cmd, _arg(el, 'e'))
    if tag == 'bar':
        pos = el.find(_M + 'barPr/' + _M + 'pos')
        return ('\\underline{%s}' if pos is not None and pos.get(_M + 'val') == 'bot' else '\\overline{%s}') % _arg(el, 'e')
    if tag == 'limLow':
        return '\\underset{%s}{%s}' % (_arg(el, 'lim'), _arg(el, 'e')) if _arg(el, 'e').strip() not in ('lim', 'max', 'min') else '\\%s_{%s}' % (_arg(el, 'e').strip(), _arg(el, 'lim'))
    if tag == 'limUpp':
        return '\\overset{%s}{%s}' % (_arg(el, 'lim'), _arg(el, 'e'))
    if tag == 'groupChr':
        return _arg(el, 'e')
    if tag == 'm':
        linhas = [' & '.join(omml(e) for e in _filhos(mr, 'e')) for mr in _filhos(el, 'mr')]
        return '\\begin{matrix} %s \\end{matrix}' % ' \\\\ '.join(linhas)
    if tag == 'eqArr':
        return '\\begin{aligned} %s \\end{aligned}' % ' \\\\ '.join(omml(e) for e in _filhos(el, 'e'))
    if tag in ('box', 'borderBox', 'phant'):
        return _arg(el, 'e')
    if tag in ('oMath', 'e', 'num', 'den', 'sub', 'sup', 'deg', 'lim', 'fName', 'oMathPara'):
        return ''.join(omml(c) for c in el if c.tag.startswith(_M) and not c.tag.endswith('Pr'))
    return ''.join(omml(c) for c in el if c.tag.startswith(_M) and not c.tag.endswith('Pr'))


# ====================================================================== .docx
_NS_A = '{http://schemas.openxmlformats.org/drawingml/2006/main}'
_NS_R = '{http://schemas.openxmlformats.org/officeDocument/2006/relationships}'
_NS_WP = '{http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing}'
_RE_TIT = re.compile(r'^(?:heading|t[ií]tulo|titulo|überschrift|encabezado|rubrik)\s*(\d)$')


def _xml(z, nome):
    try:
        return ET.fromstring(z.read(nome))
    except KeyError:
        return None


class _Docx:
    def __init__(self, z, opcoes):
        self.z = z
        self.avisos = []
        self.figuras = []
        self.usados = set()
        self.estilos = {}
        self.num_tipo = {}
        self.rels = {}
        self.notas = {}
        self.titulo = ''
        self.subtitulo = ''
        self.cont_fig = 0
        self._estilos()
        self._numeracao()
        self._rels()
        self._notas()

    # ---- partes auxiliares
    def _estilos(self):
        r = _xml(self.z, 'word/styles.xml')
        if r is None:
            return
        for s in r.iter(_W + 'style'):
            sid = s.get(_W + 'styleId')
            n = s.find(_W + 'name')
            base = s.find(_W + 'basedOn')
            self.estilos[sid] = ((n.get(_W + 'val') if n is not None else sid).lower(), base.get(_W + 'val') if base is not None else None)

    def nome_estilo(self, sid):
        vistos = 0
        while sid and vistos < 6:
            n, base = self.estilos.get(sid, (sid.lower() if sid else '', None))
            if _RE_TIT.match(n) or n in ('title', 'subtitle', 'título', 'subtítulo', 'caption', 'legenda', 'quote', 'citação', 'citacao') or n.startswith(('list', 'lista')):
                return n
            sid, vistos = base, vistos + 1
        return (self.estilos.get(sid, ('', None))[0]) if sid else ''

    def _numeracao(self):
        r = _xml(self.z, 'word/numbering.xml')
        if r is None:
            return
        abstr = {}
        for a in r.iter(_W + 'abstractNum'):
            fm = {}
            for l in a.iter(_W + 'lvl'):
                f = l.find(_W + 'numFmt')
                fm[int(l.get(_W + 'ilvl', 0))] = f.get(_W + 'val') if f is not None else 'decimal'
            abstr[a.get(_W + 'abstractNumId')] = fm
        for n in r.iter(_W + 'num'):
            a = n.find(_W + 'abstractNumId')
            if a is not None:
                self.num_tipo[n.get(_W + 'numId')] = abstr.get(a.get(_W + 'val'), {})

    def _rels(self):
        r = _xml(self.z, 'word/_rels/document.xml.rels')
        if r is None:
            return
        for rel in r:
            self.rels[rel.get('Id')] = (rel.get('Target'), rel.get('TargetMode'))

    def _notas(self):
        for nome in ('word/footnotes.xml', 'word/endnotes.xml'):
            r = _xml(self.z, nome)
            if r is None:
                continue
            for n in list(r):
                i = n.get(_W + 'id')
                if i is None or n.get(_W + 'type') in ('separator', 'continuationSeparator'):
                    continue
                partes = [emite(self.inline(p)).strip() for p in n.iter(_W + 'p')]
                self.notas[('f' if 'foot' in nome else 'e') + i] = ' '.join(p for p in partes if p)

    # ---- imagens
    def imagem(self, drawing):
        blip = drawing.find('.//' + _NS_A + 'blip')
        if blip is None:
            return None
        rid = blip.get(_NS_R + 'embed')
        alvo = self.rels.get(rid, (None, None))[0]
        if not alvo:
            return None
        caminho = ('word/' + alvo) if not alvo.startswith('/') else alvo.lstrip('/')
        caminho = re.sub(r'[^/]+/\.\./', '', caminho)
        try:
            dados = self.z.read(caminho)
        except KeyError:
            return None
        ext = self.z.getinfo(caminho).filename.rsplit('.', 1)[-1] if '.' in caminho else 'png'
        self.cont_fig += 1
        r = _imagem_utilizavel('imagem%d.%s' % (self.cont_fig, ext), dados, self.usados, self.avisos)
        if not r:
            return None
        self.figuras.append(r)
        ex = drawing.find('.//' + _NS_WP + 'extent')
        cm = int(ex.get('cx', 0)) / 360000.0 if ex is not None else 0
        return r[0], cm

    # ---- texto corrido
    def inline(self, p, fmt_base=()):
        runs = []
        self._runs(p, runs, set(fmt_base))
        return runs

    def _fmt_run(self, r, base):
        f = set(base)
        pr = r.find(_W + 'rPr')
        if pr is None:
            return f

        def liga(tag):
            e = pr.find(_W + tag)
            return e is not None and e.get(_W + 'val', 'true') not in ('0', 'false', 'off', 'none')
        if liga('b'):
            f.add('b')
        if liga('i'):
            f.add('i')
        if liga('u'):
            f.add('u')
        if liga('strike') or liga('dstrike'):
            f.add('s')
        va = pr.find(_W + 'vertAlign')
        if va is not None:
            f.add({'superscript': 'sup', 'subscript': 'sub'}.get(va.get(_W + 'val'), 'x'))
            f.discard('x')
        rf = pr.find(_W + 'rFonts')
        if rf is not None and re.search(r'courier|consolas|mono|menlo', (rf.get(_W + 'ascii') or '').lower()):
            f.add('tt')
        return f

    def _runs(self, no, saida, base):
        for c in no:
            t = c.tag
            if t == _W + 'r':
                fmt = self._fmt_run(c, base)
                for x in c:
                    tx = x.tag
                    if tx == _W + 't':
                        saida.append(Run(x.text or '', fmt))
                    elif tx == _W + 'tab':
                        saida.append(Run('\t', fmt))
                    elif tx == _W + 'br':
                        saida.append(Run('\\newpage\n' if x.get(_W + 'type') == 'page' else '\\\\\n', raw=True))
                    elif tx == _W + 'noBreakHyphen':
                        saida.append(Run('-', fmt))
                    elif tx == _W + 'footnoteReference' or tx == _W + 'endnoteReference':
                        k = ('f' if tx == _W + 'footnoteReference' else 'e') + x.get(_W + 'id', '')
                        saida.append(Run('\\footnote{%s}' % self.notas.get(k, ''), raw=True))
                    elif tx in (_W + 'drawing', _W + 'pict'):
                        im = self.imagem(x) if tx == _W + 'drawing' else None
                        if im:
                            saida.append(Run('\\includegraphics[width=%s]{figuras/%s}' % ('\\linewidth' if im[1] > 14 or not im[1] else '%.1fcm' % im[1], im[0]), raw=True))
            elif t == _W + 'hyperlink':
                rid = c.get(_NS_R + 'id')
                url = self.rels.get(rid, ('', None))[0] if rid else None
                if url:
                    saida.append(Run('\\href{%s}{' % url.replace('%', '\\%').replace('#', '\\#'), raw=True))
                    self._runs(c, saida, base)
                    saida.append(Run('}', raw=True))
                else:
                    self._runs(c, saida, base)
            elif t in (_W + 'ins', _W + 'smartTag', _W + 'sdt', _W + 'sdtContent', _W + 'fldSimple', _W + 'customXml'):
                self._runs(c, saida, base)
            elif t == _M + 'oMath':
                saida.append(Run('$%s$' % omml(c).strip(), raw=True))
            elif t == _M + 'oMathPara':
                saida.append(Run('\\[ %s \\]' % ' \\\\ '.join(omml(m).strip() for m in c.iter(_M + 'oMath')), raw=True))

    def so_imagens(self, p):
        return list(p.iter(_W + 'drawing')) and not any((x.text or '').strip() for x in p.iter(_W + 't'))

    # ---- parágrafos e tabelas
    def num_info(self, p):
        pr = p.find(_W + 'pPr')
        if pr is None:
            return None
        n = pr.find(_W + 'numPr')
        sid = pr.find(_W + 'pStyle')
        nome = self.nome_estilo(sid.get(_W + 'val')) if sid is not None else ''
        if n is not None:
            ilvl = n.find(_W + 'ilvl')
            nid = n.find(_W + 'numId')
            nivel = int(ilvl.get(_W + 'val', 0)) if ilvl is not None else 0
            nid = nid.get(_W + 'val') if nid is not None else None
            if nid in (None, '0'):
                return None
            fm = self.num_tipo.get(nid, {}).get(nivel, 'decimal')
            return nivel, 'itemize' if fm in ('bullet', 'none') else 'enumerate'
        if nome.startswith(('list bullet', 'lista com marcadores', 'list paragraph', 'parágrafo da lista', 'paragrafo da lista')):
            m = re.search(r'(\d)$', nome)
            return (int(m.group(1)) - 1 if m else 0), 'itemize'
        if nome.startswith(('list number', 'lista numerada')):
            m = re.search(r'(\d)$', nome)
            return (int(m.group(1)) - 1 if m else 0), 'enumerate'
        return None

    def tabela(self, tbl):
        linhas = []
        for tr in tbl.findall(_W + 'tr'):
            lin = []
            for tc in tr.findall(_W + 'tc'):
                pr = tc.find(_W + 'tcPr')
                span = 1
                vm = None
                if pr is not None:
                    g = pr.find(_W + 'gridSpan')
                    span = int(g.get(_W + 'val', 1)) if g is not None else 1
                    vm = pr.find(_W + 'vMerge')
                partes = []
                for p in tc.findall(_W + 'p'):
                    s = emite(self.inline(p)).strip()
                    if s:
                        partes.append(s)
                txt = ' \\newline '.join(partes)
                if vm is not None and vm.get(_W + 'val') != 'restart':
                    txt = ''
                lin.append((txt, span))
            linhas.append(lin)
        return _tabular(linhas)

    def corpo(self):
        doc = _xml(self.z, 'word/document.xml')
        body = doc.find(_W + 'body')
        itens = list(body)
        out = []
        pilha = []
        legenda_pendente = None

        def fecha(ate=0):
            while len(pilha) > ate:
                out.append('  ' * (len(pilha) - 1) + '\\end{%s}' % pilha.pop())

        i = 0
        while i < len(itens):
            c = itens[i]
            i += 1
            if c.tag == _W + 'tbl':
                fecha()
                tab = self.tabela(c)
                if legenda_pendente:
                    tab = tab.replace('\\begin{center}', '\\begin{table}[h]\n\\centering\n\\caption{%s}' % legenda_pendente, 1).replace('\\end{center}', '\\end{table}', 1)
                    legenda_pendente = None
                out.append(tab + '\n')
                continue
            if c.tag != _W + 'p':
                continue
            pr = c.find(_W + 'pPr')
            sid = pr.find(_W + 'pStyle') if pr is not None else None
            nome = self.nome_estilo(sid.get(_W + 'val')) if sid is not None else ''
            jc = pr.find(_W + 'jc') if pr is not None else None
            alin = jc.get(_W + 'val') if jc is not None else ''
            info = self.num_info(c)
            m = _RE_TIT.match(nome)
            lvl_outline = None
            if pr is not None and pr.find(_W + 'outlineLvl') is not None:
                lvl_outline = int(pr.find(_W + 'outlineLvl').get(_W + 'val', 9))
            # equação em bloco
            if c.find('.//' + _M + 'oMathPara') is not None and not ''.join(x.text or '' for x in c.iter(_W + 't')).strip():
                fecha()
                ms = [omml(mm).strip() for mm in c.iter(_M + 'oMath')]
                out.append('\\begin{equation}\n  %s\n\\end{equation}\n' % ' \\\\ '.join(ms) if len(ms) == 1 else '\\begin{align*}\n  %s\n\\end{align*}\n' % ' \\\\ '.join(ms))
                continue
            # imagem sozinha (+ legenda logo depois)
            if self.so_imagens(c):
                fecha()
                nomes = []
                for d in c.iter(_W + 'drawing'):
                    im = self.imagem(d)
                    if im:
                        nomes.append(im)
                leg = ''
                if i < len(itens) and itens[i].tag == _W + 'p':
                    ps = itens[i].find(_W + 'pPr')
                    s2 = ps.find(_W + 'pStyle') if ps is not None else None
                    if s2 is not None and self.nome_estilo(s2.get(_W + 'val')) in ('caption', 'legenda'):
                        leg = re.sub(r'^\s*(Figura|Figure|Fig\.)\s*\d+\s*[:.\-–]?\s*', '', emite(self.inline(itens[i])).strip())
                        i += 1
                for n, cm in nomes:
                    self.figuras and None
                    out.append(_figura('figuras/' + n, cm, leg) + '\n')
                continue
            runs = self.inline(c)
            if not any((r.raw or r.texto.strip()) for r in runs) and info is None:
                if '\\newpage' in emite(runs):
                    fecha()
                    out.append('\\newpage\n')
                continue
            if info is not None and not m and nome not in ('title', 'título'):
                nivel, tipo = info
                if len(pilha) > nivel + 1:
                    fecha(nivel + 1)
                while len(pilha) < nivel + 1:
                    pilha.append(tipo)
                    out.append('  ' * (len(pilha) - 1) + '\\begin{%s}' % tipo)
                if pilha[nivel] != tipo:
                    out.append('  ' * nivel + '\\end{%s}' % pilha[nivel])
                    pilha[nivel] = tipo
                    out.append('  ' * nivel + '\\begin{%s}' % tipo)
                out.append('  ' * (nivel + 1) + '\\item ' + emite(runs).strip())
                continue
            fecha()
            tex = emite(runs, ignora=('b',) if (m or nome in ('title', 'subtitle', 'título', 'subtítulo')) else ()).strip()
            tex = re.sub(r'(\\\\\n?)+$', '', tex).strip()
            if nome in ('title', 'título'):
                self.titulo = self.titulo or tex
                continue
            if nome in ('subtitle', 'subtítulo'):
                self.subtitulo = tex
                continue
            if m or (lvl_outline is not None and lvl_outline < 4):
                n = int(m.group(1)) if m else lvl_outline + 1
                cmd = ['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph'][min(max(n, 1), 5) - 1]
                tex = re.sub(r'^\d+(\.\d+)*\.?\s+', '', tex)          # a numeração do Word vira a numeração do LaTeX
                out.append('\\%s{%s}\n' % (cmd, tex))
                continue
            if nome in ('caption', 'legenda'):
                if i < len(itens) and itens[i].tag == _W + 'tbl':
                    legenda_pendente = re.sub(r'^\s*(Tabela|Table|Quadro)\s*\d+\s*[:.\-–]?\s*', '', tex)
                else:
                    out.append('\\begin{center}\n\\small %s\n\\end{center}\n' % tex)
                continue
            if nome in ('quote', 'citação', 'citacao'):
                out.append('\\begin{quote}\n%s\n\\end{quote}\n' % tex)
                continue
            if alin in ('center',):
                out.append('\\begin{center}\n%s\n\\end{center}\n' % tex)
            elif alin == 'right':
                out.append('\\begin{flushright}\n%s\n\\end{flushright}\n' % tex)
            else:
                out.append(tex + '\n')
        fecha()
        return '\n'.join(out)


def docx_para_tex(caminho, opcoes=None):
    op = opcoes or {}
    with zipfile.ZipFile(caminho) as z:
        d = _Docx(z, op)
        corpo = d.corpo()
        titulo, autor = d.titulo, ''
        meta = _xml(z, 'docProps/core.xml')
        if meta is not None:
            for e in meta.iter():
                if e.tag.endswith('}creator') and e.text:
                    autor = esc(e.text.strip())
                if e.tag.endswith('}title') and e.text and not titulo and False:
                    titulo = esc(e.text.strip())
    if d.subtitulo and titulo:
        titulo += '\\\\[0.5em]\\large ' + d.subtitulo
    if 'Equações' in corpo:
        pass
    tex = monta_documento(corpo, titulo, autor, op.get('classe', 'article'), op.get('idioma', 'brazilian'), bool(op.get('so_corpo')))
    if not any(l.strip() for l in corpo.split('\n')):
        d.avisos.append('Não achei texto no documento.')
    return {'tex': tex, 'figuras': d.figuras, 'avisos': d.avisos}


# ====================================================================== .odt
_O = {'text': 'urn:oasis:names:tc:opendocument:xmlns:text:1.0', 'office': 'urn:oasis:names:tc:opendocument:xmlns:office:1.0', 'style': 'urn:oasis:names:tc:opendocument:xmlns:style:1.0',
      'fo': 'urn:oasis:names:tc:opendocument:xmlns:xsl-fo-compatible:1.0', 'table': 'urn:oasis:names:tc:opendocument:xmlns:table:1.0', 'draw': 'urn:oasis:names:tc:opendocument:xmlns:drawing:1.0',
      'xlink': 'http://www.w3.org/1999/xlink', 'svg': 'urn:oasis:names:tc:opendocument:xmlns:svg-compatible:1.0'}


def _o(p, n):
    return '{%s}%s' % (_O[p], n)


def odt_para_tex(caminho, opcoes=None):
    op = opcoes or {}
    avisos, figuras, usados = [], [], set()
    with zipfile.ZipFile(caminho) as z:
        cont = ET.fromstring(z.read('content.xml'))
        try:
            sty = ET.fromstring(z.read('styles.xml'))
        except KeyError:
            sty = None
        nomes_img = {n: z.read(n) for n in z.namelist() if n.startswith('Pictures/')}
    fmt_estilo, lista_num = {}, {}
    for raiz in [r for r in (cont, sty) if r is not None]:
        for s in raiz.iter(_o('style', 'style')):
            nome = s.get(_o('style', 'name'))
            tp = s.find(_o('style', 'text-properties'))
            f = set()
            if tp is not None:
                if tp.get(_o('fo', 'font-weight')) == 'bold':
                    f.add('b')
                if tp.get(_o('fo', 'font-style')) == 'italic':
                    f.add('i')
                if tp.get(_o('style', 'text-underline-style')) not in (None, 'none'):
                    f.add('u')
                if tp.get(_o('style', 'text-line-through-style')) not in (None, 'none'):
                    f.add('s')
                pos = tp.get(_o('style', 'text-position')) or ''
                if pos.startswith('super'):
                    f.add('sup')
                elif pos.startswith('sub'):
                    f.add('sub')
            fmt_estilo[nome] = f
        for ls in raiz.iter(_o('text', 'list-style')):
            lista_num[ls.get(_o('style', 'name'))] = 'enumerate' if ls.find(_o('text', 'list-level-style-number')) is not None else 'itemize'

    def inline(no, base, saida):
        if no.text and no.tag in (_o('text', 'p'), _o('text', 'h'), _o('text', 'span'), _o('text', 'a')):
            saida.append(Run(no.text, base))
        for c in no:
            t = c.tag
            if t == _o('text', 'span'):
                f = base | fmt_estilo.get(c.get(_o('text', 'style-name')), set())
                inline(c, f, saida)
            elif t == _o('text', 'a'):
                url = c.get(_o('xlink', 'href'), '')
                saida.append(Run('\\href{%s}{' % url.replace('%', '\\%').replace('#', '\\#'), raw=True))
                inline(c, base, saida)
                saida.append(Run('}', raw=True))
            elif t == _o('text', 's'):
                saida.append(Run(' ' * int(c.get(_o('text', 'c'), 1)), base))
            elif t == _o('text', 'tab'):
                saida.append(Run('\t', base))
            elif t == _o('text', 'line-break'):
                saida.append(Run('\\\\\n', raw=True))
            elif t == _o('text', 'note'):
                nb = c.find(_o('text', 'note-body'))
                partes = []
                if nb is not None:
                    for p in nb.iter(_o('text', 'p')):
                        r = []
                        inline(p, set(), r)
                        partes.append(emite(r).strip())
                saida.append(Run('\\footnote{%s}' % ' '.join(partes), raw=True))
            elif t == _o('draw', 'frame'):
                img = c.find(_o('draw', 'image'))
                if img is not None:
                    href = img.get(_o('xlink', 'href'), '')
                    dados = nomes_img.get(href)
                    if dados is not None:
                        r = _imagem_utilizavel(href.split('/')[-1], dados, usados, avisos)
                        if r:
                            figuras.append(r)
                            saida.append(Run('\\includegraphics[width=0.8\\linewidth]{figuras/%s}' % r[0], raw=True))
                else:
                    avisos.append('Objeto (equação, gráfico) do LibreOffice não convertido.')
            if c.tail:
                saida.append(Run(c.tail, base))

    def bloco(no, out, nivel_lista=0):
        for c in no:
            t = c.tag
            if t == _o('text', 'h'):
                r = []
                inline(c, set(), r)
                n = int(c.get(_o('text', 'outline-level'), 1))
                out.append('\\%s{%s}\n' % (['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph'][min(n, 5) - 1], emite(r, ('b',)).strip()))
            elif t == _o('text', 'p'):
                r = []
                f = fmt_estilo.get(c.get(_o('text', 'style-name')), set())
                inline(c, f, r)
                s = emite(r).strip()
                if s:
                    out.append(s + '\n')
            elif t == _o('text', 'list'):
                tipo = lista_num.get(c.get(_o('text', 'style-name')), 'itemize')
                out.append('  ' * nivel_lista + '\\begin{%s}' % tipo)
                for it in c.findall(_o('text', 'list-item')):
                    sub = []
                    bloco(it, sub, nivel_lista + 1)
                    txt = '\n'.join(sub).strip()
                    out.append('  ' * (nivel_lista + 1) + '\\item ' + txt)
                out.append('  ' * nivel_lista + '\\end{%s}' % tipo)
            elif t == _o('table', 'table'):
                linhas = []
                for tr in c.iter(_o('table', 'table-row')):
                    lin = []
                    for tc in tr:
                        if tc.tag not in (_o('table', 'table-cell'), _o('table', 'covered-table-cell')):
                            continue
                        if tc.tag == _o('table', 'covered-table-cell'):
                            continue
                        span = int(tc.get(_o('table', 'number-columns-spanned'), 1))
                        sub = []
                        bloco(tc, sub)
                        lin.append((' \\newline '.join(x.strip() for x in sub if x.strip()), span))
                    linhas.append(lin)
                out.append(_tabular(linhas) + '\n')
            elif t in (_o('text', 'section'), _o('office', 'text')):
                bloco(c, out, nivel_lista)

    corpo = []
    texto = cont.find('.//' + _o('office', 'text'))
    bloco(texto, corpo)
    tex = monta_documento('\n'.join(corpo), '', '', op.get('classe', 'article'), op.get('idioma', 'brazilian'), bool(op.get('so_corpo')))
    return {'tex': tex, 'figuras': figuras, 'avisos': avisos}


# ====================================================================== .md
_RE_MATH = re.compile(r'(\$\$.+?\$\$|\$[^$\n]+?\$)', re.S)


def _inline_md(s, avisos=None, figuras_dir='figuras'):
    """Markdown inline → LaTeX: protege código e matemática, depois ênfase, links, imagens"""
    guarda = []

    def protege(m):
        guarda.append(m.group(0))
        return '\x00%d\x00' % (len(guarda) - 1)
    s = re.sub(r'`([^`]+)`', lambda m: protege(re.match(r'(.*)', '\\texttt{%s}' % esc(m.group(1)))), s)
    s = _RE_MATH.sub(protege, s)
    s = re.sub(r'!\[([^\]]*)\]\(([^)\s]+)[^)]*\)', lambda m: protege(re.match(r'(.*)', '\\includegraphics[width=0.8\\linewidth]{%s}' % m.group(2))), s)
    s = re.sub(r'\[([^\]]+)\]\(([^)\s]+)[^)]*\)', lambda m: protege(re.match(r'(.*)', '\\href{%s}{%s}' % (m.group(2).replace('%', '\\%').replace('#', '\\#'), esc(m.group(1))))), s)
    s = re.sub(r'<(https?://[^>]+)>', lambda m: protege(re.match(r'(.*)', '\\url{%s}' % m.group(1))), s)
    s = esc(s)
    s = re.sub(r'\*\*\*(.+?)\*\*\*', r'\\textbf{\\textit{\1}}', s)
    s = re.sub(r'\*\*(.+?)\*\*|__(.+?)__', lambda m: '\\textbf{%s}' % (m.group(1) or m.group(2)), s)
    s = re.sub(r'(?<![\w*])\*(?!\s)(.+?)(?<!\s)\*(?![\w*])', r'\\textit{\1}', s)
    s = re.sub(r'(?<![\w_])_(?!\s)(.+?)(?<!\s)_(?![\w_])', r'\\textit{\1}', s)
    s = re.sub(r'~~(.+?)~~', r'\\sout{\1}', s)
    return re.sub(r'\x00(\d+)\x00', lambda m: guarda[int(m.group(1))], s)


def md_para_tex(texto, opcoes=None):
    op = opcoes or {}
    linhas = texto.replace('\r\n', '\n').split('\n')
    out, i, n = [], 0, len(linhas)
    pilha = []                      # (tipo, indent)
    titulo = ''
    avisos = []
    paragrafo = []

    def fecha_par():
        if paragrafo:
            out.append(_inline_md(' '.join(x.strip() for x in paragrafo)) + '\n')
            paragrafo.clear()

    def fecha_listas(ate=0):
        while len(pilha) > ate:
            out.append('  ' * (len(pilha) - 1) + '\\end{%s}' % pilha.pop()[0])

    while i < n:
        l = linhas[i]
        if re.match(r'^\s*```', l) or re.match(r'^\s*~~~', l):
            fecha_par()
            fecha_listas()
            i += 1
            cod = []
            while i < n and not re.match(r'^\s*(```|~~~)', linhas[i]):
                cod.append(linhas[i])
                i += 1
            i += 1
            out.append('\\begin{verbatim}\n' + '\n'.join(cod) + '\n\\end{verbatim}\n')
            continue
        if not l.strip():
            fecha_par()
            i += 1
            continue
        m = re.match(r'^(#{1,6})\s+(.*?)\s*#*\s*$', l)
        if m or (i + 1 < n and re.match(r'^(=+|-+)\s*$', linhas[i + 1]) and l.strip() and not re.match(r'^\s*([-*+]|\d+[.)])\s', l) and not paragrafo):
            fecha_par()
            fecha_listas()
            if m:
                nivel, txt = len(m.group(1)), m.group(2)
            else:
                nivel, txt = (1 if linhas[i + 1].startswith('=') else 2), l.strip()
                i += 1
            if nivel == 1 and not titulo and not any(x.startswith('\\section') for x in out):
                titulo = _inline_md(txt)
            else:
                out.append('\\%s{%s}\n' % (['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph', 'subparagraph'][max(0, min(nivel - (2 if titulo else 1), 5))], _inline_md(txt)))
            i += 1
            continue
        if re.match(r'^\s*([-*_])(\s*\1){2,}\s*$', l):
            fecha_par()
            fecha_listas()
            out.append('\\par\\noindent\\rule{\\linewidth}{0.4pt}\n')
            i += 1
            continue
        m = re.match(r'^(\s*)([-*+]|\d+[.)])\s+(.*)$', l)
        if m:
            fecha_par()
            ind = len(m.group(1).replace('\t', '    '))
            tipo = 'itemize' if m.group(2) in '-*+' else 'enumerate'
            while pilha and pilha[-1][1] > ind:
                out.append('  ' * (len(pilha) - 1) + '\\end{%s}' % pilha.pop()[0])
            if not pilha or pilha[-1][1] < ind:
                pilha.append((tipo, ind))
                out.append('  ' * (len(pilha) - 1) + '\\begin{%s}' % tipo)
            elif pilha[-1][0] != tipo:
                out.append('  ' * (len(pilha) - 1) + '\\end{%s}' % pilha.pop()[0])
                pilha.append((tipo, ind))
                out.append('  ' * (len(pilha) - 1) + '\\begin{%s}' % tipo)
            item = m.group(3)
            item = re.sub(r'^\[( |x|X)\]\s+', lambda mm: '$\\square$ ' if mm.group(1) == ' ' else '$\\boxtimes$ ', item)
            out.append('  ' * len(pilha) + '\\item ' + _inline_md(item))
            i += 1
            continue
        if re.match(r'^\s*>', l):
            fecha_par()
            fecha_listas()
            q = []
            while i < n and re.match(r'^\s*>', linhas[i]):
                q.append(re.sub(r'^\s*>\s?', '', linhas[i]))
                i += 1
            out.append('\\begin{quote}\n' + _inline_md(' '.join(q)) + '\n\\end{quote}\n')
            continue
        if '|' in l and i + 1 < n and re.match(r'^\s*\|?\s*:?-{2,}', linhas[i + 1]):
            fecha_par()
            fecha_listas()
            linhas_t = []
            while i < n and '|' in linhas[i]:
                if not re.match(r'^\s*\|?[\s:|-]+\|?\s*$', linhas[i]):
                    cel = [c.strip() for c in linhas[i].strip().strip('|').split('|')]
                    linhas_t.append([(_inline_md(c), 1) for c in cel])
                i += 1
            out.append(_tabular(linhas_t) + '\n')
            continue
        if re.match(r'^\s*\$\$', l) and not re.match(r'^\s*\$\$.*\$\$\s*$', l):
            fecha_par()
            fecha_listas()
            i += 1
            mat = []
            while i < n and not re.match(r'^\s*.*\$\$\s*$', linhas[i]):
                mat.append(linhas[i])
                i += 1
            mat.append(re.sub(r'\$\$\s*$', '', linhas[i]) if i < n else '')
            i += 1
            out.append('\\[\n' + '\n'.join(mat).strip() + '\n\\]\n')
            continue
        m = re.match(r'^\s*\$\$(.+)\$\$\s*$', l)
        if m:
            fecha_par()
            fecha_listas()
            out.append('\\[ %s \\]\n' % m.group(1).strip())
            i += 1
            continue
        if re.match(r'^\s*\[\^[^\]]+\]:', l):
            i += 1
            avisos.append('Definições de nota de rodapé ([^1]: …) não foram convertidas.')
            continue
        fecha_listas() if pilha and not re.match(r'^\s{2,}', l) else None
        paragrafo.append(l)
        i += 1
    fecha_par()
    fecha_listas()
    tex = monta_documento('\n'.join(out), titulo, '', op.get('classe', 'article'), op.get('idioma', 'brazilian'), bool(op.get('so_corpo')))
    return {'tex': tex, 'figuras': [], 'avisos': sorted(set(avisos))}


# ====================================================================== .html
def html_para_tex(texto, opcoes=None, pasta_origem=None):
    op = opcoes or {}
    from bs4 import BeautifulSoup, NavigableString
    soup = BeautifulSoup(texto, 'html.parser')
    for t in soup(['script', 'style', 'head', 'nav', 'footer', 'noscript', 'svg']):
        t.decompose()
    avisos, figuras, usados = [], [], set()
    titulo = ''

    def inl(no):
        if isinstance(no, NavigableString):
            return esc(re.sub(r'\s+', ' ', str(no)))
        nome = no.name
        filho = ''.join(inl(c) for c in no.children)
        if nome in ('b', 'strong'):
            return '\\textbf{%s}' % filho.strip() + (' ' if filho.endswith(' ') else '')
        if nome in ('i', 'em', 'cite'):
            return '\\textit{%s}' % filho.strip() + (' ' if filho.endswith(' ') else '')
        if nome in ('u', 'ins'):
            return '\\uline{%s}' % filho
        if nome in ('s', 'del', 'strike'):
            return '\\sout{%s}' % filho
        if nome in ('code', 'kbd', 'samp', 'tt'):
            return '\\texttt{%s}' % filho
        if nome == 'sup':
            return '\\textsuperscript{%s}' % filho
        if nome == 'sub':
            return '\\textsubscript{%s}' % filho
        if nome == 'br':
            return '\\\\\n'
        if nome == 'a':
            h = no.get('href', '')
            return '\\href{%s}{%s}' % (h.replace('%', '\\%').replace('#', '\\#'), filho) if h.startswith(('http', 'mailto')) else filho
        if nome == 'img':
            src = no.get('src', '')
            if pasta_origem and src and not src.startswith(('http', 'data:')):
                p = Path(pasta_origem) / src
                if p.is_file():
                    r = _imagem_utilizavel(p.name, p.read_bytes(), usados, avisos)
                    if r:
                        figuras.append(r)
                        return '\\includegraphics[width=0.8\\linewidth]{figuras/%s}' % r[0]
            avisos.append('Imagem “%s” não incluída (endereço da web ou arquivo ausente).' % src[:60])
            return ''
        return filho

    def blocos(no, out, nivel=0):
        for c in no.children:
            if isinstance(c, NavigableString):
                s = re.sub(r'\s+', ' ', str(c)).strip()
                if s:
                    out.append(esc(s) + '\n')
                continue
            n = c.name
            if n in ('h1', 'h2', 'h3', 'h4', 'h5', 'h6'):
                nonlocal titulo
                k = int(n[1])
                txt = inl(c).strip()
                if k == 1 and not titulo:
                    titulo = txt
                else:
                    out.append('\\%s{%s}\n' % (['section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph', 'subparagraph'][max(0, min(k - (2 if titulo else 1), 5))], txt))
            elif n in ('p', 'div', 'section', 'article', 'main', 'span', 'body', 'html', 'header', 'figure', 'figcaption', 'center'):
                if n in ('p', 'figcaption') or all(isinstance(x, NavigableString) or x.name in ('b', 'strong', 'i', 'em', 'a', 'span', 'code', 'sup', 'sub', 'u', 'br', 'img') for x in c.children):
                    s = inl(c).strip()
                    if s:
                        out.append(s + '\n')
                else:
                    blocos(c, out, nivel)
            elif n in ('ul', 'ol'):
                tipo = 'itemize' if n == 'ul' else 'enumerate'
                out.append('  ' * nivel + '\\begin{%s}' % tipo)
                for li in c.find_all('li', recursive=False):
                    sub = []
                    subl = [x for x in li.children if getattr(x, 'name', None) in ('ul', 'ol')]
                    txt = ''.join(inl(x) for x in li.children if x not in subl).strip()
                    out.append('  ' * (nivel + 1) + '\\item ' + txt)
                    for sl in subl:
                        blocos(sl.parent if False else _Wrap([sl]), out, nivel + 1)
                out.append('  ' * nivel + '\\end{%s}' % tipo)
            elif n == 'table':
                linhas = []
                for tr in c.find_all('tr'):
                    lin = [(inl(td).strip(), int(td.get('colspan', 1) or 1)) for td in tr.find_all(['td', 'th'], recursive=False)]
                    if lin:
                        linhas.append(lin)
                out.append(_tabular(linhas) + '\n')
            elif n == 'pre':
                out.append('\\begin{verbatim}\n' + c.get_text() + '\n\\end{verbatim}\n')
            elif n == 'blockquote':
                out.append('\\begin{quote}\n' + inl(c).strip() + '\n\\end{quote}\n')
            elif n == 'hr':
                out.append('\\par\\noindent\\rule{\\linewidth}{0.4pt}\n')
            elif n == 'img':
                s = inl(c)
                if s:
                    out.append('\\begin{center}\n' + s + '\n\\end{center}\n')
            else:
                blocos(c, out, nivel)

    class _Wrap:
        def __init__(self, l):
            self.children = l

    out = []
    blocos(soup, out)
    tex = monta_documento('\n'.join(out), titulo, '', op.get('classe', 'article'), op.get('idioma', 'brazilian'), bool(op.get('so_corpo')))
    return {'tex': tex, 'figuras': figuras, 'avisos': avisos}


# ====================================================================== .txt
def txt_para_tex(texto, opcoes=None):
    op = opcoes or {}
    texto = texto.replace('\r\n', '\n')
    blocos = re.split(r'\n\s*\n', texto.strip())
    out = []
    for b in blocos:
        linhas = [l.rstrip() for l in b.split('\n') if l.strip()]
        if not linhas:
            continue
        if len(linhas) == 1 and len(linhas[0]) < 90:
            l = linhas[0].strip()
            m = re.match(r'^(\d+(?:\.\d+)*)[.)]?\s+(\S.*)$', l)
            if m and not l.endswith('.'):
                niv = m.group(1).count('.') + 1
                out.append('\\%s{%s}\n' % (['section', 'subsection', 'subsubsection'][min(niv, 3) - 1], esc(m.group(2))))
                continue
            if l.isupper() and len(l) > 3 and not l.endswith('.'):
                out.append('\\section{%s}\n' % esc(l.capitalize()))
                continue
        if all(re.match(r'^\s*([-*•]|\d+[.)])\s+', l) for l in linhas):
            tipo = 'enumerate' if re.match(r'^\s*\d', linhas[0]) else 'itemize'
            out.append('\\begin{%s}\n%s\n\\end{%s}\n' % (tipo, '\n'.join('  \\item ' + esc(re.sub(r'^\s*([-*•]|\d+[.)])\s+', '', l)) for l in linhas), tipo))
            continue
        out.append(esc(' '.join(re.sub(r'-$', '', l.strip()) if l.rstrip().endswith('-') and False else l.strip() for l in linhas)) + '\n')
    return {'tex': monta_documento('\n'.join(out), '', '', op.get('classe', 'article'), op.get('idioma', 'brazilian'), bool(op.get('so_corpo'))), 'figuras': [], 'avisos': []}


# ====================================================================== .pdf (texto)
def pdf_para_tex(caminho, opcoes=None):
    import fitz
    op = opcoes or {}
    doc = fitz.open(caminho)
    avisos = ['Do PDF vem só o texto: equações e figuras não são reconhecidas (para fórmulas use o OCR do WTeX).']
    paginas = []
    tamanhos = Counter()
    for pg in doc:
        d = pg.get_text('dict')
        blocos = []
        for b in d['blocks']:
            if b.get('type') != 0:
                continue
            linhas = []
            for l in b['lines']:
                spans = [s for s in l['spans'] if s['text'].strip()]
                if not spans:
                    continue
                for s in spans:
                    tamanhos[round(s['size'])] += len(s['text'])
                linhas.append(spans)
            if linhas:
                blocos.append((b['bbox'], linhas))
        paginas.append((pg.rect.height, blocos))
    if not tamanhos:
        return {'tex': monta_documento('% PDF sem texto (digitalizado?): use o OCR do WTeX\n', '', '', op.get('classe', 'article'), op.get('idioma', 'brazilian'), bool(op.get('so_corpo'))), 'figuras': [], 'avisos': ['O PDF não tem texto selecionável (parece digitalizado). Use o OCR.']}
    corpo = tamanhos.most_common(1)[0][0]
    grandes = sorted({t for t in tamanhos if t >= corpo * 1.18}, reverse=True)
    # cabeçalhos/rodapés repetidos
    repet = Counter()
    for h, bl in paginas:
        for bb, ls in bl:
            if bb[1] < h * 0.07 or bb[3] > h * 0.93:
                repet[re.sub(r'\d+', '#', ' '.join(s['text'] for l in ls for s in l).strip())] += 1
    out = []
    for h, bl in paginas:
        for bb, ls in bl:
            texto = ' '.join(' '.join(s['text'] for s in l).strip() for l in ls)
            chave = re.sub(r'\d+', '#', texto.strip())
            if (bb[1] < h * 0.07 or bb[3] > h * 0.93) and (repet[chave] >= 3 or re.fullmatch(r'\W*\d+\W*', texto)):
                continue
            tam = max(round(s['size']) for l in ls for s in l)
            if tam in grandes and len(texto) < 160:
                nivel = min(grandes.index(tam), 2)
                out.append('\\%s{%s}\n' % (['section', 'subsection', 'subsubsection'][nivel], esc(texto.strip())))
                continue
            itens = [' '.join(s['text'] for s in l).strip() for l in ls]
            if all(re.match(r'^(•|·|-|–|\d+[.)])\s*', t) for t in itens) and len(itens) >= 1:
                tipo = 'enumerate' if re.match(r'^\d', itens[0]) else 'itemize'
                out.append('\\begin{%s}\n%s\n\\end{%s}\n' % (tipo, '\n'.join('  \\item ' + esc(re.sub(r'^(•|·|-|–|\d+[.)])\s*', '', t)) for t in itens), tipo))
                continue
            partes = []
            for l in ls:
                for s in l:
                    f = set()
                    if s['flags'] & 16 or 'bold' in s['font'].lower():
                        f.add('b')
                    if s['flags'] & 2 or 'italic' in s['font'].lower() or 'oblique' in s['font'].lower():
                        f.add('i')
                    partes.append(Run(s['text'] + ' ', f))
            tex = emite(partes).strip()
            tex = re.sub(r'(\w)- (\w)', r'\1\2', tex)
            out.append(tex + '\n')
    tex = monta_documento('\n'.join(out), '', '', op.get('classe', 'article'), op.get('idioma', 'brazilian'), bool(op.get('so_corpo')))
    return {'tex': tex, 'figuras': [], 'avisos': avisos}


# ====================================================================== LaTeX → Markdown / texto
def tex_para_md(texto):
    t = re.sub(r'(?<!\\)%.*', '', texto.replace('\r\n', '\n'))
    m = re.search(r'\\begin\{document\}(.*)\\end\{document\}', t, re.S)
    cab = t[:m.start()] if m else ''
    corpo = m.group(1) if m else t
    titulo = re.search(r'\\title\{([^}]*)\}', cab)
    autor = re.search(r'\\author\{([^}]*)\}', cab)
    s = corpo.replace('\\maketitle', '')
    s = re.sub(r'\\begin\{(equation|align|gather|multline|eqnarray)\*?\}(.*?)\\end\{\1\*?\}', lambda mm: '\n$$\n' + re.sub(r'\\label\{[^}]*\}', '', mm.group(2)).strip() + '\n$$\n', s, flags=re.S)
    s = re.sub(r'\\\[(.*?)\\\]', lambda mm: '\n$$\n' + mm.group(1).strip() + '\n$$\n', s, flags=re.S)
    s = re.sub(r'\\\((.*?)\\\)', lambda mm: '$' + mm.group(1) + '$', s, flags=re.S)
    for k, p in (('section', '#'), ('subsection', '##'), ('subsubsection', '###'), ('paragraph', '####'), ('chapter', '#')):
        s = re.sub(r'\\%s\*?\{((?:[^{}]|\{[^{}]*\})*)\}' % k, lambda mm, p=p: '\n' + p + ' ' + mm.group(1) + '\n', s)
    s = re.sub(r'\\(?:textbf|mathbf)\{((?:[^{}]|\{[^{}]*\})*)\}', r'**\1**', s)
    s = re.sub(r'\\(?:textit|emph|mathit)\{((?:[^{}]|\{[^{}]*\})*)\}', r'*\1*', s)
    s = re.sub(r'\\texttt\{((?:[^{}]|\{[^{}]*\})*)\}', r'`\1`', s)
    s = re.sub(r'\\href\{([^}]*)\}\{((?:[^{}]|\{[^{}]*\})*)\}', r'[\2](\1)', s)
    s = re.sub(r'\\url\{([^}]*)\}', r'<\1>', s)
    s = re.sub(r'\\includegraphics(?:\[[^\]]*\])?\{([^}]*)\}', r'![](\1)', s)
    s = re.sub(r'\\caption\{((?:[^{}]|\{[^{}]*\})*)\}', r'*\1*', s)
    s = re.sub(r'\\footnote\{((?:[^{}]|\{[^{}]*\})*)\}', r' (\1)', s)
    s = re.sub(r'\\(?:cite|citep|citet)\{([^}]*)\}', r'[\1]', s)
    s = re.sub(r'\\(?:label|ref|eqref|vspace\*?|hspace\*?|noindent|centering|newpage|clearpage|par)(\{[^}]*\})?', '', s)
    s = re.sub(r'\\begin\{(?:figure|table|center|document)\*?\}(\[[^\]]*\])?|\\end\{(?:figure|table|center|document)\*?\}', '', s)
    s = re.sub(r'\\begin\{(itemize|enumerate)\}', '\n', s)
    s = re.sub(r'\\end\{(itemize|enumerate)\}', '\n', s)
    s = re.sub(r'\\item\s*(\[[^\]]*\])?', '\n- ', s)
    s = re.sub(r'\\begin\{(theorem|teorema|lemma|lema|proposition|corollary|definition|definicao|remark|example|proof|prova)\}(\[[^\]]*\])?', lambda mm: '\n**' + mm.group(1).capitalize() + '.** ', s)
    s = re.sub(r'\\end\{(theorem|teorema|lemma|lema|proposition|corollary|definition|definicao|remark|example|proof|prova)\}', '\n', s)
    s = re.sub(r'\\begin\{tabular\}\{[^}]*\}(.*?)\\end\{tabular\}', lambda mm: '\n' + _tab_md(mm.group(1)) + '\n', s, flags=re.S)
    s = re.sub(r'\\\\', '  \n', s)
    s = s.replace('\\&', '&').replace('\\%', '%').replace('\\_', '_').replace('\\#', '#').replace('\\$', '$').replace('``', '"').replace("''", '"').replace('~', ' ').replace('---', '—').replace('--', '–')
    s = re.sub(r'\n{3,}', '\n\n', s).strip() + '\n'
    cab_md = ''
    if titulo:
        cab_md += '# ' + titulo.group(1) + '\n\n'
    if autor:
        cab_md += '*' + autor.group(1) + '*\n\n'
    return cab_md + s


def _tab_md(corpo):
    linhas = [[c.strip() for c in l.replace('\\hline', '').split('&')] for l in re.split(r'\\\\', corpo) if l.replace('\\hline', '').strip()]
    if not linhas:
        return ''
    n = max(len(l) for l in linhas)
    linhas = [l + [''] * (n - len(l)) for l in linhas]
    out = ['| ' + ' | '.join(linhas[0]) + ' |', '|' + '---|' * n]
    out += ['| ' + ' | '.join(l) + ' |' for l in linhas[1:]]
    return '\n'.join(out)


def tex_para_txt(texto):
    s = tex_para_md(texto)
    s = re.sub(r'\*\*(.+?)\*\*', r'\1', s)
    s = re.sub(r'(?<!\*)\*(?!\s)(.+?)(?<!\s)\*(?!\*)', r'\1', s)
    s = re.sub(r'`([^`]+)`', r'\1', s)
    s = re.sub(r'^#+\s+', '', s, flags=re.M)
    s = re.sub(r'!\[\]\(([^)]*)\)', r'[figura: \1]', s)
    s = re.sub(r'\[([^\]]+)\]\((https?://[^)]+)\)', r'\1 (\2)', s)
    s = re.sub(r'^\$\$\s*$', '', s, flags=re.M)
    return s.strip() + '\n'


# ====================================================================== entrada principal
FORMATOS = {'.docx': 'docx', '.docm': 'docx', '.odt': 'odt', '.md': 'md', '.markdown': 'md', '.html': 'html', '.htm': 'html', '.txt': 'txt', '.pdf': 'pdf'}


def importa(origem, opcoes=None, pasta_saida=None, nome_saida=None):
    """converte `origem` em .tex (e grava as figuras em figuras/ ao lado)"""
    op = opcoes or {}
    src = Path(origem)
    if not src.is_file():
        return {'ok': False, 'erro': 'Arquivo não encontrado: ' + str(origem)}
    fmt = FORMATOS.get(src.suffix.lower())
    if not fmt:
        return {'ok': False, 'erro': 'Formato não suportado: %s (aceito: %s)' % (src.suffix, ', '.join(sorted(FORMATOS)))}
    try:
        if fmt == 'docx':
            r = docx_para_tex(str(src), op)
        elif fmt == 'odt':
            r = odt_para_tex(str(src), op)
        elif fmt == 'md':
            r = md_para_tex(src.read_text(encoding='utf-8', errors='replace'), op)
        elif fmt == 'html':
            r = html_para_tex(src.read_text(encoding='utf-8', errors='replace'), op, src.parent)
        elif fmt == 'txt':
            r = txt_para_tex(src.read_text(encoding='utf-8', errors='replace'), op)
        else:
            r = pdf_para_tex(str(src), op)
    except zipfile.BadZipFile:
        return {'ok': False, 'erro': 'O arquivo não é um %s válido (está corrompido ou é do formato antigo .doc/.odt?).' % fmt}
    except ImportError as e:
        return {'ok': False, 'erro': 'Falta uma biblioteca do Python: %s' % e}
    pasta = Path(pasta_saida) if pasta_saida else src.parent
    pasta.mkdir(parents=True, exist_ok=True)
    stem = nome_saida or src.stem
    alvo = pasta / (stem + '.tex')
    if alvo.exists() and not op.get('sobrescrever'):
        k = 1
        while (pasta / ('%s_convertido%s.tex' % (stem, '' if k == 1 else k))).exists():
            k += 1
        alvo = pasta / ('%s_convertido%s.tex' % (stem, '' if k == 1 else k))
    if r['figuras']:
        (pasta / 'figuras').mkdir(exist_ok=True)
        for n, dados in r['figuras']:
            (pasta / 'figuras' / n).write_bytes(dados)
    alvo.write_text(r['tex'], encoding='utf-8')
    return {'ok': True, 'saida': str(alvo), 'figuras': len(r['figuras']), 'avisos': r['avisos'], 'linhas': r['tex'].count('\n') + 1, 'previa': r['tex'][:4000], 'formato': fmt}


def exporta_simples(caminho_tex, formato, texto=None):
    """LaTeX → .md ou .txt ao lado do arquivo (sem pandoc)"""
    src = Path(caminho_tex) if caminho_tex else None
    if texto is None:
        if not src or not src.is_file():
            return {'ok': False, 'erro': 'Salve o documento antes de converter.'}
        texto = src.read_text(encoding='utf-8', errors='replace')
    saida = tex_para_md(texto) if formato == 'md' else tex_para_txt(texto)
    if not src:
        return {'ok': True, 'saida': '', 'previa': saida[:4000], 'texto': saida}
    alvo = src.with_suffix('.' + formato)
    if alvo.exists():
        alvo = src.with_name(src.stem + '_convertido.' + formato)
    alvo.write_text(saida, encoding='utf-8')
    return {'ok': True, 'saida': str(alvo), 'previa': saida[:4000]}
