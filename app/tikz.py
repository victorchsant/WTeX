"""Desenho TikZ e matplotlib: compila um trecho como figura isolada (standalone) e devolve a imagem; roda código matplotlib; salva figuras."""
import base64
import hashlib
import io
import os
import re
import subprocess
import sys
import threading
import tempfile
from pathlib import Path

PACOTES_PADRAO = ['amsmath', 'amssymb', 'xcolor', 'graphicx']
BIBLIOTECAS_PADRAO = ['arrows.meta', 'calc', 'positioning', 'decorations.pathmorphing', 'patterns', 'shapes.geometric', 'intersections']


def _pdflatex(pdir, nome, dist, timeout=120, extra=None):
    exe = dist['pdflatex']
    flags = (['--disable-installer'] if dist['tipo'] == 'miktex' else []) + (extra or [])
    flag_janela = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
    r = subprocess.run([exe, '-interaction=nonstopmode', '-halt-on-error'] + flags + [nome + '.tex'], cwd=str(pdir), capture_output=True, timeout=timeout, creationflags=flag_janela)
    return r.stdout.decode('utf-8', 'ignore')


def _formato(tex, dist, pasta_dados):
    """formato pré-compilado do preâmbulo (pacotes + bibliotecas do TikZ): o preâmbulo é a maior parte dos ~4 s de cada desenho; com o formato a compilação cai para ~1,3 s.
    Só MiKTeX (mylatexformat). Cada formato tem ~16 MB e fica em dados/tikz/fmt/<hash do preâmbulo>; guarda os 6 mais recentes. Devolve o caminho sem extensão, ou None."""
    i = tex.find('\\begin{document}')
    if i < 0 or dist.get('tipo') != 'miktex':
        return None
    h = hashlib.sha1(tex[:i].encode('utf-8')).hexdigest()[:16]
    raiz = Path(pasta_dados) / 'tikz' / 'fmt'
    d = raiz / h
    fmt = d / 'figfmt.fmt'
    if fmt.exists():
        try:
            os.utime(fmt, None)
        except OSError:
            pass
        return str(d / 'figfmt')
    d.mkdir(parents=True, exist_ok=True)
    (d / 'figtex.tex').write_bytes((tex[:i] + '\\begin{document}\n\\end{document}\n').encode('utf-8'))
    try:
        subprocess.run([dist['pdflatex'], '-ini', '-interaction=nonstopmode', '--disable-installer', '-jobname=figfmt', '&pdflatex', 'mylatexformat.ltx', 'figtex.tex'], cwd=str(d), capture_output=True, timeout=120, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    except Exception:
        pass
    if not fmt.exists():
        import shutil
        shutil.rmtree(d, ignore_errors=True)
        return None
    antigos = sorted((x for x in raiz.iterdir() if (x / 'figfmt.fmt').exists()), key=lambda x: (x / 'figfmt.fmt').stat().st_mtime, reverse=True)[6:]
    for x in antigos:
        import shutil
        shutil.rmtree(x, ignore_errors=True)
    return str(d / 'figfmt')


def documento_isolado(codigo, preambulo='', pacotes=None, bibliotecas=None, borda=4):
    """`codigo`: um \\begin{tikzpicture}…\\end{tikzpicture} (ou pgfplots axis dentro dele). Devolve o .tex completo."""
    pacotes = list(dict.fromkeys(PACOTES_PADRAO + list(pacotes or [])))
    uso = ''.join('\\usepackage{%s}\n' % p for p in pacotes if re.fullmatch(r'[A-Za-z0-9_\-]+', p))
    libs = [b for b in dict.fromkeys(BIBLIOTECAS_PADRAO + list(bibliotecas or [])) if re.fullmatch(r'[A-Za-z0-9_.,\- ]+', b)]
    if 'tikzcd' in codigo and 'tikz-cd' not in pacotes:
        uso += '\\usepackage{tikz-cd}\n'
    tem_pgfplots = 'pgfplots' in pacotes or 'axis' in codigo
    extra = '\\usepackage{pgfplots}\\pgfplotsset{compat=newest}\n' if tem_pgfplots and 'pgfplots' not in pacotes else ''
    return ('\\documentclass[border=%dpt]{standalone}\n%s\\usepackage{tikz}\n%s\\usetikzlibrary{%s}\n%s\n\\begin{document}\n%s\n\\end{document}\n'
            % (borda, uso, extra, ','.join(libs), preambulo or '', codigo))


def compila(codigo, preambulo, pacotes, bibliotecas, dist, pasta_dados, dpi=160, pdftoppm=None, arquivos=None):
    """compila e devolve {'ok', 'png' (base64), 'largura', 'altura', 'pdf' (caminho), 'erro', 'faltando'}"""
    if not dist:
        return {'ok': False, 'erro': 'Não encontrei o LaTeX neste computador.'}
    tex = documento_isolado(codigo, preambulo, pacotes, bibliotecas)
    h = hashlib.sha1((tex + str(dpi) + ''.join(k + str(len(v)) for k, v in sorted((arquivos or {}).items()))).encode('utf-8')).hexdigest()[:20]
    pdir = Path(pasta_dados) / 'tikz' / h
    pdir.mkdir(parents=True, exist_ok=True)
    for rel, b64 in (arquivos or {}).items():          # imagens do desenho (figuras/…): gravadas ao lado do .tex temporário
        alvo = (pdir / rel).resolve()
        if pdir.resolve() in alvo.parents and alvo.suffix.lower() in ('.png', '.jpg', '.jpeg'):
            alvo.parent.mkdir(parents=True, exist_ok=True); alvo.write_bytes(base64.b64decode(b64))
    pdf = pdir / 'fig.pdf'
    log = ''
    if not pdf.exists():
        (pdir / 'fig.tex').write_bytes(tex.encode('utf-8'))
        try:
            fm = None
            try:
                fm = _formato(tex, dist, pasta_dados)
            except Exception:
                fm = None
            if fm:
                log = _pdflatex(pdir, 'fig', dist, extra=['-fmt=' + fm])
                if not pdf.exists():          # qualquer problema com o formato: refaz do jeito normal (a mensagem de erro sai do caminho completo)
                    fm = None
            if not fm:
                log = _pdflatex(pdir, 'fig', dist)
        except subprocess.TimeoutExpired:
            return {'ok': False, 'erro': 'Tempo esgotado ao compilar o desenho (120 s).'}
    if not pdf.exists():
        linhas = log.splitlines()
        i = next((k for k, l in enumerate(linhas) if l.startswith('!')), None)
        res = {'ok': False, 'erro': '\n'.join(linhas[i:i + 8]) if i is not None else log[-500:], 'log': log[-3000:]}
        falta = re.findall(r"File [`']([^']+)\.(?:sty|tex)' not found", log)
        if falta:
            res['faltando'] = [{'arquivo': f + '.sty', 'pacote': f} for f in falta]
        return res
    try:
        try:
            im = _primeira_pagina(pdf, dpi)
        except ImportError:          # sem pypdfium2: pdftoppm (poppler/MiKTeX)
            from PIL import Image
            exe = pdftoppm or 'pdftoppm'
            subprocess.run([exe, '-png', '-r', str(dpi), '-singlefile', str(pdf), str(pdir / 'pg')], capture_output=True, timeout=60, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            im = Image.open(pdir / 'pg.png'); im.load()
        buf = io.BytesIO(); im.save(buf, 'PNG')
        return {'ok': True, 'png': base64.b64encode(buf.getvalue()).decode('ascii'), 'largura': im.width, 'altura': im.height, 'pdf': str(pdf), 'dpi': dpi}
    except Exception as e:
        return {'ok': False, 'erro': 'A compilação deu certo, mas não consegui gerar a imagem: %s' % e}


def _primeira_pagina(pdf, dpi):
    """imagem (PIL) da página 1; abre, desenha e fecha com a trava única do pdfium (ele não é seguro entre threads)"""
    import pypdfium2 as pdfium
    with sys.__dict__.setdefault('_wtex_pdfium_trava', threading.RLock()):
        doc = pdfium.PdfDocument(pdf.read_bytes())
        try:
            pagina = doc[0]
            bitmap = pagina.render(scale=dpi / 72)
            im = bitmap.to_pil().copy()
            bitmap.close(); pagina.close()
        finally:
            doc.close()
    return im


def _nome_seguro(nome, padrao='figura'):
    n = re.sub(r'[^\w\-]+', '_', (nome or '').strip()).strip('_')
    return n or padrao


def salva_figura(origem_pdf, caminho_tex, nome, formato='pdf', png_b64=None):
    """copia a figura para <pasta do .tex>/figuras/<nome>.<formato>; devolve o caminho relativo para \\includegraphics"""
    base = Path(caminho_tex).parent
    if not caminho_tex or not base.is_dir():
        return {'ok': False, 'erro': 'Salve o documento antes: a figura vai para a pasta “figuras” ao lado do .tex.'}
    pasta = base / 'figuras'
    pasta.mkdir(exist_ok=True)
    nome = _nome_seguro(nome)
    alvo = pasta / (nome + '.' + formato)
    if formato == 'pdf':
        alvo.write_bytes(Path(origem_pdf).read_bytes())
    elif formato == 'png':
        alvo.write_bytes(base64.b64decode(png_b64 or ''))
    else:
        return {'ok': False, 'erro': 'formato inválido'}
    return {'ok': True, 'relativo': 'figuras/' + alvo.name, 'caminho': str(alvo)}


MOLDE_MPL = '''import sys, warnings
warnings.filterwarnings("ignore")
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
{usuario}
_f = plt.gcf()
_f.savefig(r"{saida_pdf}", bbox_inches="tight")
_f.savefig(r"{saida_png}", bbox_inches="tight", dpi=150)
'''


def roda_matplotlib(codigo, pasta_dados, timeout=60):
    """executa o código do usuário (é o próprio computador dele) em outro processo, com limite de tempo; devolve a imagem e o PDF"""
    h = hashlib.sha1(codigo.encode('utf-8')).hexdigest()[:20]
    pdir = Path(pasta_dados) / 'mpl' / h
    pdir.mkdir(parents=True, exist_ok=True)
    pdf, png = pdir / 'fig.pdf', pdir / 'fig.png'
    if not (pdf.exists() and png.exists()):
        script = pdir / 'script.py'
        script.write_text(MOLDE_MPL.format(usuario=codigo, saida_pdf=pdf, saida_png=png), encoding='utf-8')
        try:
            r = subprocess.run([sys.executable, '-E', str(script)], cwd=str(pdir), capture_output=True, timeout=timeout, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        except subprocess.TimeoutExpired:
            return {'ok': False, 'erro': 'O código demorou mais de %d s e foi interrompido.' % timeout}
        if r.returncode != 0 or not png.exists():
            err = r.stderr.decode('utf-8', 'ignore').strip().splitlines()
            return {'ok': False, 'erro': '\n'.join(err[-8:]) or 'O código não gerou figura.'}
    return {'ok': True, 'png': base64.b64encode(png.read_bytes()).decode('ascii'), 'pdf': str(pdf)}


# ---------------------------------------------------------------------- prévia de um bloco TikZ dentro do Visual (usa o preâmbulo do próprio documento)
_PACOTES_FORA = {'hyperref', 'geometry', 'fancyhdr', 'babel', 'polyglossia', 'biblatex', 'natbib', 'titlesec', 'setspace', 'microtype', 'parskip', 'caption', 'subcaption', 'float', 'tocloft', 'appendix',
                 'glossaries', 'makeidx', 'imakeidx', 'showkeys', 'lineno', 'cleveref', 'nameref', 'soul', 'todonotes', 'lipsum', 'inputenc', 'fontenc', 'cmap', 'csquotes', 'hyphenat', 'endnotes',
                 'footmisc', 'fullpage', 'layout', 'multicol', 'pdfpages', 'algorithm', 'algorithmic', 'algorithm2e', 'listings', 'minted', 'mdframed', 'framed', 'indentfirst', 'enumitem', 'authblk',
                 'abntex2cite', 'savetrees', 'a4wide', 'ntheorem', 'thmtools', 'tcolorbox', 'bookmark', 'ifthen_', 'epstopdf', 'pdflscape', 'rotating', 'afterpage', 'placeins', 'wrapfig', 'sidecap',
                 'natbib', 'cite', 'url', 'xurl', 'tocbibind', 'titletoc', 'sectsty', 'ragged2e', 'emptypage', 'nowidow', 'needspace', 'fancybox', 'fontspec', 'unicode-math', 'mathspec'}
_CMDS_MANTER = ('usetikzlibrary', 'tikzset', 'pgfplotsset', 'newcommand', 'renewcommand', 'providecommand', 'DeclareMathOperator', 'definecolor', 'colorlet', 'usepgfplotslibrary',
                'DeclarePairedDelimiter', 'def')
_RE_CMD_PRE = re.compile(r'\\(usepackage|RequirePackage|' + '|'.join(_CMDS_MANTER) + r')(?![A-Za-z@])')


def _fim_grupo(t, i):
    """índice depois do grupo {…} ou […] que começa em t[i] (balanceado); i se não houver grupo"""
    if i >= len(t) or t[i] not in '[{':
        return i
    abre, fecha = ('[', ']') if t[i] == '[' else ('{', '}')
    d = 0
    k = i
    while k < len(t):
        c = t[k]
        if c == '\\':
            k += 2
            continue
        if c == abre:
            d += 1
        elif c == fecha:
            d -= 1
            if d == 0:
                return k + 1
        k += 1
    return len(t)


def _pula_esp(t, i):
    while i < len(t) and t[i] in ' \t\r\n':
        i += 1
    return i


def _comando_completo(pre, m):
    """texto completo (nome + argumentos) do comando que casou em m; '' se não der para ler"""
    nome, i = m.group(1), m.end()
    if nome in ('usepackage', 'RequirePackage'):
        j = _pula_esp(pre, i)
        if j < len(pre) and pre[j] == '[':
            j = _pula_esp(pre, _fim_grupo(pre, j))
        return pre[m.start():_fim_grupo(pre, j)] if j < len(pre) and pre[j] == '{' else ''
    if nome in ('newcommand', 'renewcommand', 'providecommand'):
        j = _pula_esp(pre, i)
        if j < len(pre) and pre[j] == '*':
            j = _pula_esp(pre, j + 1)
        if j < len(pre) and pre[j] == '{':
            j = _fim_grupo(pre, j)
        elif j < len(pre) and pre[j] == '\\':
            mm = re.match(r'\\(?:[A-Za-z@]+|.)', pre[j:])
            j += len(mm.group(0)) if mm else 1
        else:
            return ''
        j = _pula_esp(pre, j)
        while j < len(pre) and pre[j] == '[':
            j = _pula_esp(pre, _fim_grupo(pre, j))
        return pre[m.start():_fim_grupo(pre, j)] if j < len(pre) and pre[j] == '{' else ''
    if nome == 'def':
        k = pre.find('{', i)
        return pre[m.start():_fim_grupo(pre, k)] if k >= 0 and '\n\n' not in pre[i:k] else ''
    if nome == 'definecolor' or nome == 'DeclareMathOperator' or nome == 'colorlet' or nome == 'DeclarePairedDelimiter':
        j = _pula_esp(pre, i)
        if nome == 'DeclareMathOperator' and j < len(pre) and pre[j] == '*':
            j += 1
        quant = 3 if nome == 'definecolor' else 2 if nome != 'DeclarePairedDelimiter' else 3
        for _ in range(quant):
            j = _pula_esp(pre, j)
            if j < len(pre) and pre[j] == '[':
                j = _fim_grupo(pre, j)
                j = _pula_esp(pre, j)
            j = _fim_grupo(pre, j)
        return pre[m.start():j]
    j = _pula_esp(pre, i)
    while j < len(pre) and pre[j] == '[':
        j = _pula_esp(pre, _fim_grupo(pre, j))
    return pre[m.start():_fim_grupo(pre, j)] if j < len(pre) and pre[j] == '{' else ''


def preambulo_para_bloco(pre):
    """do preâmbulo do documento, só o que um desenho isolado precisa (pacotes de matemática/figuras, bibliotecas TikZ, estilos, macros e cores)"""
    pre = re.sub(r'(?<!\\)%[^\n]*', '', pre or '')
    pre = re.sub(r'\\begin\{document\}.*', '', pre, flags=re.S)
    out = []
    pos = 0
    while True:
        m = _RE_CMD_PRE.search(pre, pos)
        if not m:
            break
        seg = _comando_completo(pre, m)
        pos = m.start() + max(len(seg), len(m.group(0)))
        if not seg:
            continue
        if m.group(1) in ('usepackage', 'RequirePackage'):
            nomes = re.search(r'\{([^}]*)\}\s*$', seg)
            if not nomes:
                continue
            lista = [x.strip() for x in nomes.group(1).split(',') if x.strip()]
            if any(x in _PACOTES_FORA for x in lista):
                bons = [x for x in lista if x not in _PACOTES_FORA]
                if not bons:
                    continue
                seg = r'\usepackage{%s}' % ','.join(bons)
        out.append(seg.strip())
    return '\n'.join(out)


def documento_do_bloco(codigo, pre):
    extra = preambulo_para_bloco(pre)
    tem = lambda nome: re.search(r'\\usepackage(?:\[[^\]]*\])?\{[^}]*\b%s\b[^}]*\}' % re.escape(nome), extra)
    base = []
    if not tem('amsmath'):
        base.append(r'\usepackage{amsmath}')
    if not tem('amssymb'):
        base.append(r'\usepackage{amssymb}')
    if not tem('xcolor'):
        base.append(r'\usepackage{xcolor}')
    if not tem('tikz'):
        base.append(r'\usepackage{tikz}')
    if ('axis' in codigo or 'pgfplots' in extra) and not tem('pgfplots'):
        base.append(r'\usepackage{pgfplots}\pgfplotsset{compat=newest}')
    if 'tikzcd' in codigo and not tem('tikz-cd'):
        base.append(r'\usepackage{tikz-cd}')
    if not re.search(r'\\usetikzlibrary', extra):
        base.append(r'\usetikzlibrary{arrows.meta,calc,positioning,shapes.geometric,decorations.pathmorphing,patterns,intersections}')
    if eh_beamer(pre):          # em slides, os desenhos usam sobreposições (\draw<2->, \only, \uncover, \pause) e \alert: só o beamer entende; o quadro é recortado depois
        m = re.search(r'\\documentclass\s*(?:\[([^\]]*)\])?\s*\{beamer\}', pre or '')
        ops = [o.strip() for o in (m.group(1) or '').split(',') if o.strip() and not o.strip().startswith('handout')] if m else []
        return ('\\documentclass[%s]{beamer}\n%s\n%s\n\\setbeamertemplate{navigation symbols}{}\n\\setbeamercolor{background canvas}{bg=white}\n\\setbeamercolor{normal text}{fg=black,bg=white}\n'
                '\\begin{document}\n\\begin{frame}[plain]\n\\centering\n%s\n\\end{frame}\n\\end{document}\n') % (','.join(['handout'] + ops), '\n'.join(base), extra, codigo)
    return '\\documentclass[border=3pt]{standalone}\n%s\n%s\n\\begin{document}\n%s\n\\end{document}\n' % ('\n'.join(base), extra, codigo)


def eh_beamer(pre):
    return bool(re.search(r'\\documentclass\s*(?:\[[^\]]*\])?\s*\{beamer\}', pre or ''))


def _recorta_branco(im, margem=8):
    """tira a margem branca em volta do desenho (página inteira do beamer → só a figura)"""
    from PIL import Image, ImageChops
    bg = Image.new(im.mode, im.size, (255, 255, 255) if im.mode == 'RGB' else 255)
    caixa = ImageChops.difference(im, bg).getbbox()
    if not caixa:
        return im
    x0, y0, x1, y1 = caixa
    return im.crop((max(0, x0 - margem), max(0, y0 - margem), min(im.width, x1 + margem), min(im.height, y1 + margem)))


def compila_bloco(codigo, pre, pasta_doc, dist, pasta_dados, dpi=192, pdftoppm=None):
    """compila um bloco TikZ do Visual; devolve {'ok','png'(base64),'largura','altura','dpi'} ou {'ok': False,'erro'}"""
    if not dist:
        return {'ok': False, 'erro': 'Não encontrei o LaTeX neste computador.'}
    tex = documento_do_bloco(codigo, pre)
    h = hashlib.sha1((tex + str(dpi) + str(pasta_doc or '')).encode('utf-8')).hexdigest()[:20]
    pdir = Path(pasta_dados) / 'tikz' / ('v' + h)
    pdir.mkdir(parents=True, exist_ok=True)
    pdf = pdir / 'fig.pdf'
    log = ''
    if not pdf.exists():
        (pdir / 'fig.tex').write_bytes(tex.encode('utf-8'))
        exe = dist['pdflatex']
        flags = ['--disable-installer'] if dist['tipo'] == 'miktex' else []
        env = dict(os.environ)
        if pasta_doc:
            if dist['tipo'] == 'miktex':
                flags.append('--include-directory=' + str(pasta_doc))
            env['TEXINPUTS'] = str(pasta_doc) + os.pathsep + env.get('TEXINPUTS', '')
        try:
            r = subprocess.run([exe, '-interaction=nonstopmode', '-halt-on-error'] + flags + ['fig.tex'], cwd=str(pdir), capture_output=True, timeout=90, env=env,
                               creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
            log = r.stdout.decode('utf-8', 'ignore')
        except subprocess.TimeoutExpired:
            return {'ok': False, 'erro': 'Tempo esgotado (90 s) ao compilar o desenho.'}
    if not pdf.exists():
        linhas = log.splitlines()
        i = next((k for k, l in enumerate(linhas) if l.startswith('!')), None)
        return {'ok': False, 'erro': '\n'.join(linhas[i:i + 4]) if i is not None else (log[-300:] or 'não compilou')}
    png = pdir / 'fig.png'
    try:
        if not png.exists():
            try:
                im = _primeira_pagina(pdf, dpi)
            except ImportError:
                import fitz
                d = fitz.open(str(pdf))
                pix = d[0].get_pixmap(dpi=dpi, alpha=False)
                from PIL import Image
                im = Image.frombytes('RGB', (pix.width, pix.height), pix.samples)
            if eh_beamer(pre):
                im = _recorta_branco(im.convert('RGB'))
            im.save(png, 'PNG')
        from PIL import Image
        im = Image.open(png)
        return {'ok': True, 'png': base64.b64encode(png.read_bytes()).decode('ascii'), 'largura': im.width, 'altura': im.height, 'dpi': dpi}
    except Exception as e:
        return {'ok': False, 'erro': 'Compilou, mas não consegui gerar a imagem: %s' % e}
