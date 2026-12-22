"""WTeX — servidor local (só biblioteca padrão do Python). A interface é HTML/JS em web/."""
import os
import socket
import subprocess
import sys
import urllib.request

import caminhos

caminhos.prepara()          # versão instalada: os dados ficam em %LOCALAPPDATA%\WTeX (antes de qualquer módulo que leia WTEX_DADOS)

import abrir_pedido


def _entrega_cedo():
    """duplo clique num arquivo com o WTeX já aberto: entrega o arquivo a ele e sai (antes da tela de abertura, que senão ficaria esperando)"""
    arqs = [a for a in sys.argv[1:] if not a.startswith('--') and abrir_pedido.caminho_valido(os.path.abspath(a))]
    if arqs and abrir_pedido.entrega(int(os.environ.get('WTEX_PORTA') or 8791), [os.path.abspath(a) for a in arqs]):
        abrir_pedido.traz_janela()
        sys.exit(0)


if __name__ == '__main__':
    _entrega_cedo()


def _splash_cedo():
    """abertura de carregamento (splash.py): é a PRIMEIRA coisa que o programa faz, antes dos outros imports e de ligar o servidor"""
    try:
        from pathlib import Path
        arq = Path(__file__).resolve().parent / 'splash.py'
        porta = int(os.environ.get('WTEX_PORTA') or 8791)
        if not arq.exists() or os.environ.get('WTEX_SEM_SPLASH') or any(a in sys.argv for a in ('--sem-navegador', '--janela-existente')):
            return
        try:          # programa já rodando (nova janela): a abertura espera esta janela ficar pronta de novo
            urllib.request.urlopen('http://127.0.0.1:%d/api/pronto?reset=1' % porta, timeout=0.3).read()
        except Exception:
            pass
        exe = sys.executable
        if exe.lower().endswith('python.exe') and Path(exe).with_name('pythonw.exe').exists():
            exe = str(Path(exe).with_name('pythonw.exe'))
        subprocess.Popen([exe, str(arq), 'http://localhost:%d' % porta], creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    except Exception:
        pass


if __name__ == '__main__':
    _splash_cedo()
import base64
import gzip
import hashlib
import html as html_mod
import json
import mimetypes
import os
import re
import shutil
import subprocess
import sys
import threading
import time
import unicodedata
import uuid
import traceback
import urllib.request
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, quote, unquote, urlparse

import precomp

import outros_sistemas  # noqa: E402  (o que muda fora do Windows)

BASE = Path(__file__).resolve().parent
WEB = BASE / 'web'
RAIZ = BASE.parent
DADOS = caminhos.dados()            # WTEX_DADOS e WTEX_PORTA servem para testar sem mexer no programa em uso
EXEMPLO = RAIZ / 'exemplos' / 'exemplo.tex'
PORTA = int(os.environ.get('WTEX_PORTA') or 8791)
SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)      # programas de linha de comando (MiKTeX, PowerShell, poppler) não abrem a janela preta do prompt
ESTADO = {'ping': 0.0, 'fechando': 0.0, 'janela': False, 'inicio': time.time(), 'trocando': 0.0, 'pronto': False, 'ping_ini': 0.0, 'esperados': None, 'servidos': set(), 'pag': 0.0}
for p in ('backups', 'build', 'rascunhos'):
    (DADOS / p).mkdir(parents=True, exist_ok=True)


def chave(caminho):
    return hashlib.sha1(str(caminho).lower().encode('utf-8')).hexdigest()[:10]


def ler_texto(caminho):
    bruto = Path(caminho).read_bytes()
    bom = bruto.startswith(b'\xef\xbb\xbf')
    try:
        texto, enc = bruto.decode('utf-8-sig' if bom else 'utf-8'), 'utf-8'
    except UnicodeDecodeError:
        texto, enc = bruto.decode('cp1252', 'replace'), 'cp1252'
    return texto, enc, bom


def recentes(adiciona=None):
    arq = DADOS / 'recentes.json'
    try:
        lista = json.loads(arq.read_text(encoding='utf-8'))
    except Exception:
        lista = []
    if adiciona:
        lista = [adiciona] + [x for x in lista if x.lower() != adiciona.lower()]
        arq.write_text(json.dumps(lista[:12], ensure_ascii=False), encoding='utf-8')
    return [x for x in lista if Path(x).exists()][:12]


def guarda_backup(caminho, auto=False):
    """cópia do arquivo antes de sobrescrever. No salvamento automático só se o último backup tiver mais de 10 min
    (assim o backup é o estado de antes de uma sequência de edições, e não uma cópia por pausa na digitação)."""
    p = Path(caminho)
    if not p.exists():
        return
    pasta = DADOS / 'backups' / f'{chave(p)}_{re.sub(r"[^A-Za-z0-9_.-]", "_", p.stem)[:30]}'
    pasta.mkdir(parents=True, exist_ok=True)
    existentes = sorted(pasta.glob('*.tex'))
    if auto and existentes and time.time() - existentes[-1].stat().st_mtime < 600:
        return
    shutil.copyfile(p, pasta / (time.strftime('%Y%m%d_%H%M%S') + '.tex'))          # copyfile: a data da cópia é "agora" (a regra dos 10 min usa ela)
    for velho in sorted(pasta.glob('*.tex'))[:-40]:
        velho.unlink(missing_ok=True)


_FIM_PS = '<<<WTEX_FIM>>>'
_PSQ = {'p': None}
_PSQ_TRAVA = threading.Lock()
_PS_LACO = ("Add-Type -AssemblyName System.Windows.Forms; [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false); "
            "while ($true) { $l = [Console]::In.ReadLine(); if ($null -eq $l) { break }; "
            "try { Invoke-Expression ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($l))) } catch { }; "
            "[Console]::Out.WriteLine('" + _FIM_PS + "'); [Console]::Out.Flush() }")


def _ps_quente():
    """processo do PowerShell já com o Windows Forms carregado, esperando comandos (um por linha, em base64)"""
    p = _PSQ['p']
    if p is None or p.poll() is not None:
        cod = base64.b64encode(_PS_LACO.encode('utf-16-le')).decode('ascii')
        p = _PSQ['p'] = subprocess.Popen(['powershell', '-NoProfile', '-STA', '-NonInteractive', '-EncodedCommand', cod], stdin=subprocess.PIPE,
                                         stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, creationflags=SEM_JANELA)
    return p


def aquece_animacao():
    """deixa pronto, em segundo plano, o que a Animação precisa (Python do render, Kokoro, vozes): abrir o formato deixa de esperar vários segundos"""
    try:
        time.sleep(1.5)
        import video
        from lrender import ambiente
        video.vozes_windows()
        video.motores()
        ambiente.detecta()
    except Exception:
        pass


def aquece_ps():
    try:
        with _PSQ_TRAVA:
            _ps_quente()
    except Exception:
        pass


def _ps_rapido(script):
    """roda o script no PowerShell aquecido; se falhar, cai para um PowerShell novo"""
    try:
        with _PSQ_TRAVA:
            p = _ps_quente()
            p.stdin.write((base64.b64encode(script.encode('utf-8')).decode('ascii') + '\n').encode('ascii')); p.stdin.flush()
            saida = []
            while True:
                linha = p.stdout.readline()
                if not linha:
                    raise RuntimeError('powershell encerrou')
                t = linha.decode('utf-8', 'ignore').rstrip('\r\n')
                if t == _FIM_PS:
                    break
                saida.append(t)
            return '\n'.join(saida).strip()
    except Exception:
        _PSQ['p'] = None
        return _ps("Add-Type -AssemblyName System.Windows.Forms\n[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding($false)\n" + script)


def _ps(script):
    codificado = base64.b64encode(script.encode('utf-16-le')).decode('ascii')
    r = subprocess.run(['powershell', '-NoProfile', '-STA', '-NonInteractive', '-EncodedCommand', codificado], capture_output=True, timeout=600, creationflags=SEM_JANELA)
    return r.stdout.decode('utf-8', 'ignore').strip()


# o que o "+" das guias de arquivo (e o Abrir) aceita. Texto abre numa guia de documento; PDF, na guia PDF; imagem, no visor
_TIPOS_LATEX = '*.tex;*.ltx;*.sty;*.cls;*.bib;*.bst;*.bbl;*.dtx;*.ins;*.def;*.cfg;*.tikz;*.aux;*.log;*.toc;*.lof;*.lot;*.out;*.blg;*.nav;*.snm;*.vrb;*.idx;*.ind;*.fls;*.fdb_latexmk'
_TIPOS_TEXTO = '*.txt;*.md;*.markdown;*.csv;*.tsv;*.json'
_TIPOS_IMAGEM = '*.png;*.jpg;*.jpeg;*.gif;*.svg;*.webp'
FILTRO_ABRIR = '|'.join([
    'Arquivos que o WTeX abre', ';'.join((_TIPOS_LATEX, _TIPOS_TEXTO, _TIPOS_IMAGEM, '*.pdf')),
    'Documentos LaTeX (*.tex)', '*.tex;*.ltx',
    'Arquivos do LaTeX (.sty .cls .bib .bbl .log …)', _TIPOS_LATEX,
    'Arquivos de texto', _TIPOS_TEXTO,
    'Imagens', _TIPOS_IMAGEM,
    'Arquivos PDF (*.pdf)', '*.pdf',
    'Todos os arquivos (*.*)', '*.*'])
# destes não se compila: compilar gravaria <nome>.log, <nome>.aux… ao lado, por cima de arquivos que já existam com esse nome
NAO_COMPILA = {e.lstrip('*') for e in (_TIPOS_LATEX + ';' + _TIPOS_TEXTO).split(';')} - {'.tex', '.ltx'}


def dialogo(salvar, pasta, nome, tipo='tex'):
    pasta = (pasta or str(Path.home() / 'Desktop')).replace("'", "''")
    nome = (nome or f'documento.{tipo}').replace("'", "''")
    classe = 'SaveFileDialog' if salvar else 'OpenFileDialog'
    if tipo == 'pasta' and not outros_sistemas.WINDOWS:
        return outros_sistemas.dialogo(salvar, pasta.replace("''", "'"), nome, tipo, '')
    if tipo == 'pasta':
        return _ps_rapido(f"""
$dono = New-Object System.Windows.Forms.Form -Property @{{TopMost = $true; ShowInTaskbar = $false; Opacity = 0; Width = 1; Height = 1; StartPosition = 'CenterScreen'}}
$dono.Show(); $dono.Activate()
$d = New-Object System.Windows.Forms.FolderBrowserDialog
$d.SelectedPath = '{pasta}'; $d.Description = 'Escolha a pasta'
if ($d.ShowDialog($dono) -eq 'OK') {{ Write-Output $d.SelectedPath }}
$dono.Close()
""")
    filtro = {'wgeo': 'Desenho Wgeometry (*.wgeo)|*.wgeo|Todos os arquivos (*.*)|*.*', 'tikz': 'Código TikZ (*.tikz)|*.tikz|Todos os arquivos (*.*)|*.*', 'py': 'Script matplotlib (*.py)|*.py|Todos os arquivos (*.*)|*.*', 'wfun': 'Funções e geometria (*.wfun)|*.wfun|Todos os arquivos (*.*)|*.*', 'w3d': 'Gráfico 3D (*.w3d)|*.w3d|Todos os arquivos (*.*)|*.*', 'wsim': 'Simulação (*.wsim)|*.wsim|Todos os arquivos (*.*)|*.*', 'grafico': 'Arquivos do Gráfico (*.wgeo;*.wfun;*.w3d;*.wd3;*.wsim;*.tikz;*.py)|*.wgeo;*.wfun;*.w3d;*.wd3;*.wsim;*.tikz;*.py|Todos os arquivos (*.*)|*.*', 'animacao': 'Slides (*.tex;*.pdf)|*.tex;*.pdf|Todos os arquivos (*.*)|*.*', 'html': 'Página da Web (*.html)|*.html|Todos os arquivos (*.*)|*.*', 'pdf': 'Arquivos PDF (*.pdf)|*.pdf|Todos os arquivos (*.*)|*.*', 'wtexsessao': 'Sessão do WTeX (*.wtexsessao)|*.wtexsessao|Todos os arquivos (*.*)|*.*', 'importar': 'Documentos (*.docx;*.odt;*.md;*.html;*.htm;*.txt;*.pdf)|*.docx;*.odt;*.md;*.markdown;*.html;*.htm;*.txt;*.pdf|Todos os arquivos (*.*)|*.*'}.get(tipo, 'Documentos LaTeX (*.tex)|*.tex|Todos os arquivos (*.*)|*.*')
    if tipo == 'abrir':
        filtro = FILTRO_ABRIR
    if not outros_sistemas.WINDOWS:
        return outros_sistemas.dialogo(salvar, pasta.replace("''", "'"), nome.replace("''", "'"), tipo, filtro)
    return _ps_rapido(f"""
$dono = New-Object System.Windows.Forms.Form -Property @{{TopMost = $true; ShowInTaskbar = $false; Opacity = 0; Width = 1; Height = 1; StartPosition = 'CenterScreen'}}
$dono.Show(); $dono.Activate()
$d = New-Object System.Windows.Forms.{classe}
$d.Filter = '{filtro}'
$d.InitialDirectory = '{pasta}'
{"$d.FileName = '" + nome + "'; $d.DefaultExt = '" + tipo + "'; $d.OverwritePrompt = $true" if salvar else ("$d.Multiselect = $false" if tipo == 'wtexsessao' else "$d.Multiselect = $true")}
if ($d.ShowDialog($dono) -eq 'OK') {{ $d.FileNames | ForEach-Object {{ Write-Output $_ }} }}
$dono.Close()
""")


TIPOS_PASTA = {'.wgeo': 'geo', '.wfun': 'wfun', '.w3d': 'w3d', '.wd3': 'wd3', '.wscn': 'wscn', '.wsim': 'wsim', '.tikz': 'tikz', '.py': 'py', '.tex': 'tex', '.pdf': 'pdf', '.png': 'img', '.jpg': 'img', '.jpeg': 'img', '.gif': 'img', '.svg': 'img', '.webp': 'img', '.bmp': 'img',
               '.txt': 'txt', '.md': 'txt', '.csv': 'txt', '.json': 'txt', '.tsv': 'txt',
               '.sty': 'latex', '.cls': 'latex', '.bib': 'latex', '.bbl': 'latex', '.aux': 'latex', '.log': 'latex', '.toc': 'latex', '.out': 'latex', '.lof': 'latex', '.lot': 'latex',
               '.blg': 'latex', '.bst': 'latex', '.def': 'latex', '.cfg': 'latex', '.ltx': 'latex', '.dtx': 'latex', '.ins': 'latex', '.fls': 'latex', '.fdb_latexmk': 'latex', '.synctex': 'latex', '.nav': 'latex', '.snm': 'latex', '.wtexsessao': 'txt'}


_OCR_JOBS = {}


def _ocr_documento(jid, pdf):
    """OCR do PDF inteiro em segundo plano, página por página; o texto sai montado como um .tex completo"""
    j = _OCR_JOBS[jid]
    try:
        import ocr_pdf
        paginas, usados, pt = [], set(), 0
        for n in range(1, j['total'] + 1):
            if j['cancelar']:
                j['erro'] = 'cancelado'; break
            try:
                r = ocr_pdf.ler_pagina(pdf, n, _ps_rapido)
                paginas.append((n, r['tex'])); usados |= set(r.get('ambientes') or []); pt += r.get('idioma') == 'pt'
            except Exception as e:
                traceback.print_exc()
                paginas.append((n, f'% (não consegui ler esta página: {e})'))
            j['feito'] = n
        if not j['cancelar']:
            j['tex'] = ocr_pdf.documento_tex(paginas, usados, 'pt' if pt else 'en')
    except Exception as e:
        traceback.print_exc(); j['erro'] = str(e)
    j['pronto'] = True
    for k in [k for k in _OCR_JOBS if k != jid][:-5]:          # só guarda as últimas tarefas
        _OCR_JOBS.pop(k, None)


def lista_pasta(caminho, todos=False):
    """entradas de uma pasta: {nome, dir, tipo, tam}; pastas primeiro; por padrão só os tipos que o WTeX abre (todos=True mostra tudo). Sem ocultos."""
    base = Path(caminho)
    itens = []
    with os.scandir(base) as it:
        for e in it:
            nome = e.name
            if nome.startswith('.') or nome.startswith('$'):
                continue
            try:
                if e.is_dir(follow_symlinks=False):
                    itens.append({'nome': nome, 'dir': True})
                    continue
                suf = Path(nome).suffix.lower()
                tipo = TIPOS_PASTA.get(suf) or ('latex' if nome.lower().endswith('.synctex.gz') else None)
                if tipo is None and not todos:
                    continue
                itens.append({'nome': nome, 'dir': False, 'tipo': tipo or 'outro', 'tam': e.stat().st_size})
            except OSError:
                continue
            if len(itens) > 4000:
                break
    itens.sort(key=lambda x: (not x['dir'], x['nome'].lower()))
    pai = str(base.parent) if base.parent != base else ''
    return {'caminho': str(base), 'pai': pai, 'itens': itens}


EXT_IMG = {'.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.svg': 'image/svg+xml', '.webp': 'image/webp'}


def nome_seguro(nome):
    """nome de arquivo que o LaTeX aceita bem: ASCII, sem espaços nem acentos"""
    base = unicodedata.normalize('NFKD', nome).encode('ascii', 'ignore').decode('ascii')
    base = re.sub(r'[^A-Za-z0-9_.-]+', '_', base).strip('._')
    return base or 'imagem'


def guarda_imagem(caminho, nome, dados):
    """copia a imagem para <pasta do .tex>/figuras/ (sem sobrescrever outra diferente) e devolve o caminho relativo"""
    pasta = Path(caminho).parent / 'figuras'
    pasta.mkdir(parents=True, exist_ok=True)
    seguro = nome_seguro(nome)
    stem, ext = os.path.splitext(seguro)
    destino, n = pasta / seguro, 1
    while destino.exists() and destino.read_bytes() != dados:
        n += 1
        destino = pasta / f'{stem}-{n}{ext}'
    if not destino.exists():
        destino.write_bytes(dados)
    return 'figuras/' + destino.name


def achar_imagem(caminho, arquivo):
    """arquivo citado em \\includegraphics, relativo à pasta do .tex (a extensão pode faltar); só imagens exibíveis"""
    if not caminho or not arquivo:
        return None
    base = Path(caminho).parent
    cand = Path(os.path.normpath(str(base / arquivo)))
    tentativas = [cand] if cand.suffix.lower() in EXT_IMG else [Path(str(cand) + e) for e in ('.png', '.jpg', '.jpeg', '.gif', '.svg', '.webp')]
    for t in tentativas:
        if t.is_file() and t.suffix.lower() in EXT_IMG:
            return t
    return None


EXT_ABRIR = {'.tex', '.sty', '.cls', '.bib', '.bbl', '.png', '.jpg', '.jpeg', '.gif', '.svg', '.pdf', '.eps', '.bmp', '.tif', '.tiff', '.webp'}          # só estes tipos abrem pelo botão direito (nunca programas)
EXT_POR_TIPO = {'tex': ['.tex'], 'imagem': ['.png', '.jpg', '.jpeg', '.pdf', '.eps', '.gif', '.svg', '.bmp', '.tif', '.tiff', '.webp'], 'bib': ['.bib']}


def resolve_chamada(caminho, nome, tipo, pastas=None):
    """arquivo citado no .tex (\\input, \\includegraphics, \\bibliography…), relativo à pasta do .tex e às `pastas` extras (\\graphicspath); a extensão pode faltar"""
    nome = (nome or '').strip()
    if not nome:
        return None
    base = Path(caminho).parent if caminho else Path.cwd()
    exts = EXT_POR_TIPO.get(tipo, [])
    raiz = raiz_do_arquivo(caminho) if caminho else None
    bases = [raiz.parent, base] if raiz and raiz.parent != base else [base]          # numa parte, o LaTeX resolve a partir da pasta do principal
    for pasta in [b for b0 in bases for b in [b0] + [b0 / p for p in (pastas or [])]]:
        cand = Path(os.path.normpath(str(pasta / nome)))
        for t in [cand] + [Path(str(cand) + e) for e in exts]:
            if t.is_file() and t.suffix.lower() in EXT_ABRIR:
                return t
    return None


def abre_documentacao(pacote):
    """documentação do pacote: `texdoc` do MiKTeX/TeX Live; sem ele (ou sem o pacote), a página do CTAN no navegador padrão"""
    if not re.fullmatch(r'[A-Za-z0-9_.+-]{1,60}', pacote or ''):
        return {'ok': False, 'erro': 'nome de pacote inválido'}
    exe = achar('texdoc')
    if exe:
        try:
            r = subprocess.run([exe, pacote], capture_output=True, timeout=25, creationflags=SEM_JANELA)
            if r.returncode == 0:
                return {'ok': True, 'via': 'texdoc'}
        except (subprocess.TimeoutExpired, OSError):
            pass
    webbrowser.open('https://ctan.org/pkg/' + pacote)
    return {'ok': True, 'via': 'ctan'}


def imagens_embutidas(corpo):
    """no HTML exportado, troca /api/imagem?… por data: URIs (o arquivo fica autossuficiente)"""
    def troca(m):
        qs = parse_qs(html_mod.unescape(m.group(1)))
        img = achar_imagem(qs.get('caminho', [''])[0], qs.get('arquivo', [''])[0])
        if not img:
            return m.group(0)
        return f'src="data:{EXT_IMG[img.suffix.lower()]};base64,' + base64.b64encode(img.read_bytes()).decode('ascii') + '"'
    return re.sub(r'src="/api/imagem\?([^"]+)"', troca, corpo)


def css_katex_embutido():
    """katex.min.css com as fontes embutidas (data:), para o HTML exportado funcionar sozinho"""
    pasta = WEB / 'vendor' / 'katex'
    css = (pasta / 'katex.min.css').read_text(encoding='utf-8')

    def troca(m):
        arq = pasta / 'fonts' / m.group(1)
        if not arq.exists():
            return m.group(0)
        return 'url(data:font/woff2;base64,' + base64.b64encode(arq.read_bytes()).decode('ascii') + ')'
    css = re.sub(r'url\(fonts/([^)]+\.woff2)\)', troca, css)
    css = re.sub(r',url\(fonts/[^)]+\) format\("(?:woff|truetype)"\)', '', css)          # alternativas que não existem no pacote
    return css


def html_exportado(titulo, corpo, colorir):
    esc = lambda t: (t or '').replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    estilo = css_katex_embutido() + '\n' + (WEB / 'exporta.css').read_text(encoding='utf-8')
    return (f'<!doctype html>\n<html lang="pt-BR">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n'
            f'<title>{esc(titulo)}</title>\n<meta name="generator" content="WTeX">\n<style>\n{estilo}\n</style>\n</head>\n<body>\n'
            f'<article class="papel{" colorir" if colorir else ""}">\n{imagens_embutidas(corpo)}\n</article>\n</body>\n</html>\n')


def achar(exe):
    achado = shutil.which(exe)
    if achado:
        return achado
    cands = [Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'MiKTeX' / 'miktex' / 'bin' / 'x64',          # MiKTeX só para o usuário
             Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'MiKTeX' / 'miktex' / 'bin' / 'x64',          # MiKTeX para todos os usuários
             Path(os.environ.get('ProgramFiles(x86)', 'C:/Program Files (x86)')) / 'MiKTeX' / 'miktex' / 'bin']
    if Path('C:/texlive').is_dir():
        cands += sorted(Path('C:/texlive').glob('*/bin/win*'), reverse=True)          # TeX Live
    for d in cands:
        for ext in ('.exe', '.bat', '.cmd'):
            if (d / (exe + ext)).exists():
                return str(d / (exe + ext))
    return None


def aproveita_auxiliares(caminho, pasta):
    """Traz para a pasta de build os auxiliares que outro editor já gerou ao lado do .tex (<nome>.aux/.toc/.out/.bbl…):
    a primeira compilação no WTeX deixa de precisar de 3 passes e as citações (.bbl) já aparecem."""
    if not caminho:
        return
    fonte = Path(caminho)
    if not fonte.parent.exists():
        return
    for ext in ('.aux', '.toc', '.lof', '.lot', '.out', '.nav', '.snm', '.bbl'):
        origem = fonte.with_suffix(ext)
        destino = pasta / ('wtex' + ext)
        try:
            if origem.exists() and (not destino.exists() or (ext == '.bbl' and origem.stat().st_mtime > destino.stat().st_mtime)):
                shutil.copyfile(origem, destino)
        except OSError:
            pass

# ---------------------------------------------------------------- pacotes LaTeX ausentes (MiKTeX / TeX Live), descobertos na hora da compilação
EXT_PACOTE = r'(?:sty|cls|def|clo|fd|cfg|ldf|bbx|cbx|lbx|bst|tfm|pfb|enc|map|mf|ins|dtx)'
_MANIFESTO = {'caminho': None, 'mtime': None, 'idx': None}
_INSTALADOS = {'t': 0.0, 'ids': None}


def distribuicao_tex():
    """qual TeX está instalado: {'tipo': 'miktex', 'cli': miktex.exe, 'pdflatex': …} | {'tipo': 'texlive', 'cli': tlmgr, …} | None"""
    exe = achar('pdflatex')
    if not exe:
        return None
    pasta = Path(exe).parent
    mk = pasta / 'miktex.exe'
    if mk.exists() or 'miktex' in str(pasta).lower():
        return {'tipo': 'miktex', 'cli': str(mk) if mk.exists() else achar('miktex'), 'pdflatex': exe}
    tl = achar('tlmgr')
    return {'tipo': 'texlive' if tl else 'outro', 'cli': tl, 'pdflatex': exe}


def manifesto_miktex():
    """banco de pacotes do MiKTeX (arquivo -> pacotes que o contêm), lido do próprio MiKTeX; None se não achar"""
    cands = []
    for var in ('LOCALAPPDATA', 'APPDATA', 'ProgramData', 'ProgramFiles'):
        base = os.environ.get(var)
        if base and Path(base).is_dir():
            cands += list(Path(base).glob('MiKTeX*/miktex/cache/packages/*/package-manifests.ini'))
            cands += list(Path(base).glob('MiKTeX*/miktex/config/package-manifests.ini'))
    cands = [c for c in cands if c.is_file()]
    if not cands:
        return None
    arq = max(cands, key=lambda c: c.stat().st_mtime)
    if _MANIFESTO['caminho'] == arq and _MANIFESTO['mtime'] == arq.stat().st_mtime and _MANIFESTO['idx'] is not None:
        return _MANIFESTO['idx']
    idx, atual = {}, None
    with open(arq, encoding='utf-8', errors='ignore') as f:
        for linha in f:
            if linha.startswith('['):
                fim = linha.find(']')
                atual = linha[1:fim] if fim > 0 else None
                if atual and atual.startswith('_'):
                    atual = None
            elif atual and linha.startswith('run[]='):
                nome = linha[6:].strip().rsplit('/', 1)[-1].lower()
                lst = idx.setdefault(nome, [])
                if atual not in lst:
                    lst.append(atual)
    _MANIFESTO.update(caminho=arq, mtime=arq.stat().st_mtime, idx=idx)
    return idx


def pacotes_instalados_miktex(cli, forcar=False):
    """conjunto dos pacotes instalados (um comando só do MiKTeX; guardado por 2 minutos)"""
    if not forcar and _INSTALADOS['ids'] is not None and time.time() - _INSTALADOS['t'] < 120:
        return _INSTALADOS['ids']
    r = subprocess.run([cli, 'packages', 'list', '--template', '{id}|{isInstalled}'], capture_output=True, timeout=120, creationflags=SEM_JANELA)
    ids = {l.split('|')[0] for l in r.stdout.decode('utf-8', 'ignore').splitlines() if l.strip().endswith('|true')}
    _INSTALADOS.update(t=time.time(), ids=ids)
    return ids


def pacote_do_arquivo(dist, arquivo):
    """(pacote, certo?) de um arquivo ausente (algorithm2e.sty -> algorithm2e)"""
    nome = arquivo.lower().rsplit('/', 1)[-1]
    stem = nome.rsplit('.', 1)[0]
    if dist and dist['tipo'] == 'miktex':
        try:
            idx = manifesto_miktex()
        except Exception:
            idx = None
        cands = (idx or {}).get(nome) or []
        if cands:
            return (stem if stem in cands else sorted(cands, key=len)[0]), True
    elif dist and dist['tipo'] == 'texlive' and dist.get('cli'):
        try:
            r = subprocess.run([dist['cli'], 'search', '--global', '--file', '/' + nome], capture_output=True, timeout=60, creationflags=SEM_JANELA)
            m = re.search(r'^([A-Za-z0-9_.+-]+):\s*$', r.stdout.decode('utf-8', 'ignore'), re.M)
            if m:
                return m.group(1), True
        except Exception:
            pass
    return stem, False          # sem banco de pacotes: o nome do arquivo costuma ser o do pacote


def arquivos_do_documento(texto):
    """arquivos de pacote/classe/tema que o documento pede (\\usepackage, \\documentclass, \\RequirePackage, \\usetheme…), em ordem e sem repetir"""
    sem_com = re.sub(r'(?<!\\)%[^\n]*', '', texto)
    achados = []
    for m in re.finditer(r'\\(usepackage|RequirePackage|documentclass|LoadClass|usetheme|usecolortheme|usefonttheme|useoutertheme|useinnertheme)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', sem_com):
        cmd = m.group(1)
        for nome in [x.strip() for x in m.group(2).split(',') if x.strip()]:
            if not re.fullmatch(r'[A-Za-z0-9_.+\-]+', nome):
                continue
            if cmd in ('documentclass', 'LoadClass'):
                achados.append(nome + '.cls')
            elif cmd in ('usepackage', 'RequirePackage'):
                achados.append(nome if '.' in nome else nome + '.sty')
            else:
                achados.append('beamer' + cmd[3:] + nome + '.sty')          # \usetheme{X} -> beamerthemeX.sty, \usecolortheme{X} -> beamercolorthemeX.sty…
    vistos, saida = set(), []
    for a in achados:
        if a.lower() not in vistos:
            vistos.add(a.lower()); saida.append(a)
    return saida


def avisos_do_log(log, limite=40):
    """avisos do LaTeX e dos pacotes no log inteiro (o que o painel Problemas mostra mesmo quando o PDF sai): cada um com suas linhas de continuação"""
    out, vistos = [], set()
    linhas = log.splitlines()
    i = 0
    while i < len(linhas) and len(out) < limite:
        l = linhas[i]
        if re.match(r'^(LaTeX|LaTeX Font|Package \S+|Class \S+) Warning:', l):
            w = l
            j = i + 1
            while j < len(linhas) and (linhas[j].startswith('(') and re.match(r'^\(\S+\)\s{2,}', linhas[j]) or (linhas[j].strip() and not linhas[j].startswith(('!', 'LaTeX ', 'Package ', 'Class ', 'Overfull', 'Underfull', '[', '(', ')')) and j == i + 1 and len(w) > 60)):
                w += ' ' + linhas[j].strip()
                j += 1
            if w not in vistos:
                vistos.add(w)
                out.append(w.strip())
            i = j
        else:
            i += 1
    return out


def bloco_de_erro(linhas, i, maximo=24):
    """o erro do log (linha que começa com '!') até a linha 'l.N' que diz onde está no .tex (com contexto de macros ela pode vir bem depois das 9 linhas de antes)"""
    fim = min(len(linhas), i + maximo)
    for k in range(i + 1, fim):
        if re.match(r'^l\.\d+', linhas[k]):
            return '\n'.join(linhas[i:min(len(linhas), k + 2)])
        if linhas[k].startswith('! '):
            return '\n'.join(linhas[i:k])
    return '\n'.join(linhas[i:i + 9])


def arquivos_ausentes_no_log(log):
    """arquivos de pacote que o LaTeX disse não achar (o log do próprio documento)"""
    achados = re.findall(r"! LaTeX Error: File `([^']+)' not found", log) + re.findall(r"! I can't find file `([^']+)'", log) + re.findall(r"! Package \w+ Error: .*?File `([^']+)' not found", log)
    return [a for a in dict.fromkeys(achados) if re.search(r'\.' + EXT_PACOTE + r'$', a, re.I)]


def pacotes_faltando(texto, log, dist):
    """lista de {arquivo, pacote, certo}: o que o log pediu + os outros pacotes do documento que não estão instalados (para instalar tudo de uma vez)"""
    itens, vistos = [], set()

    def junta(arq, pacote, certo):
        if pacote not in vistos:
            vistos.add(pacote); itens.append({'arquivo': arq, 'pacote': pacote, 'certo': certo})
    for arq in arquivos_ausentes_no_log(log):
        pac, certo = pacote_do_arquivo(dist, arq)
        junta(arq, pac, certo)
    if itens and dist and dist['tipo'] == 'miktex' and dist.get('cli'):          # só quando já falhou por falta de arquivo: o resto do documento é conferido junto
        try:
            idx = manifesto_miktex() or {}
            instalados = pacotes_instalados_miktex(dist['cli']) if idx else set()
            for arq in arquivos_do_documento(texto):
                cands = idx.get(arq.lower())
                if cands:
                    stem = arq.lower().rsplit('.', 1)[0]
                    pac = stem if stem in cands else sorted(cands, key=len)[0]
                    if pac not in instalados:
                        junta(arq, pac, True)
        except Exception:
            traceback.print_exc()
    return itens


def instala_pacotes(pacotes):
    """instala os pacotes pelo próprio gerenciador do TeX (MiKTeX ou TeX Live); devolve {ok, saida}. Só é chamado depois de a pessoa autorizar na tela."""
    ids = [p for p in pacotes if re.fullmatch(r'[A-Za-z0-9_.+\-]{1,80}', str(p))]
    dist = distribuicao_tex()
    if not ids or not dist or not dist.get('cli'):
        return {'ok': False, 'saida': 'Não achei o gerenciador de pacotes do TeX (MiKTeX ou TeX Live).'}
    cmd = [dist['cli'], 'packages', 'install'] + ids if dist['tipo'] == 'miktex' else [dist['cli'], 'install'] + ids
    try:
        r = subprocess.run(cmd, capture_output=True, timeout=900, creationflags=SEM_JANELA)
    except subprocess.TimeoutExpired:
        return {'ok': False, 'saida': 'A instalação demorou mais de 15 minutos e foi interrompida (conexão lenta?).'}
    saida = (r.stdout.decode('utf-8', 'ignore') + '\n' + r.stderr.decode('utf-8', 'ignore')).strip()
    _INSTALADOS['ids'] = None
    return {'ok': r.returncode == 0, 'saida': saida[-1500:], 'pacotes': ids}


EXT_AO_LADO = ('.pdf', '.log', '.aux', '.toc', '.lof', '.lot', '.out', '.synctex.gz')


def salva_ao_lado(caminho, pasta):
    """copia o resultado da compilação (PDF, log, auxiliares, SyncTeX) para a pasta do .tex, com o nome do .tex; devolve os nomes que não deu para gravar (ex.: PDF aberto em outro programa)"""
    if not caminho:
        return []
    fonte = Path(caminho)
    if not fonte.parent.is_dir():
        return []
    falhas = []
    for ext in EXT_AO_LADO:
        origem = pasta / ('wtex' + ext)
        if not origem.exists():
            continue
        destino = fonte.parent / (fonte.stem + ext)
        try:
            shutil.copy2(origem, destino)
        except OSError:
            falhas.append(destino.name)
    return falhas


RE_RAIZ = re.compile(r'^\s*%\s*!\s*(?:TeX|TEX)\s+root\s*=\s*(.+?)\s*$', re.M | re.I)


def raiz_do_texto(caminho, texto):
    """parte de um projeto de vários arquivos: a linha `% !TEX root = ../main.tex` (nas primeiras linhas) aponta o arquivo principal. Devolve Path ou None."""
    if not caminho:
        return None
    m = RE_RAIZ.search('\n'.join((texto or '').split('\n')[:12]))
    if not m:
        return None
    r = Path(os.path.normpath(str(Path(caminho).parent / m.group(1).strip().strip('"'))))
    if r.suffix == '':
        r = r.with_suffix('.tex')
    return r if r.is_file() and r.resolve() != Path(caminho).resolve() else None


def raiz_do_arquivo(caminho):
    try:
        with open(caminho, 'r', encoding='utf-8', errors='replace') as f:
            return raiz_do_texto(caminho, f.read(2000))
    except OSError:
        return None


# o LaTeX pedindo outra passagem. A palavra "Rerun" sozinha não serve: com o preâmbulo pré-compilado o TeX imprime na tela a lista dos pacotes,
# onde aparece "Rerun checks for auxiliary files" (rerunfilecheck, que vem com o hyperref), e toda compilação rodaria três vezes
_PEDE_OUTRA = re.compile(r'Rerun(?! checks)(?!filecheck)|[Pp]lease (?:\(re\))?-?run LaTeX|[Pp]lease rerun|rerun LaTeX')


def pede_outra_passagem(log):
    junto = re.sub(r'(?m)^(.{79})\r?\n', r'\1', log)          # o TeX quebra as linhas do log na coluna 79, no meio das palavras
    return bool(_PEDE_OUTRA.search(junto))


def compilar(caminho, texto, rapido=True):
    raiz = raiz_do_texto(caminho, texto)
    if raiz:          # compila o arquivo principal; a parte aberta é salva antes (é por ela que o \input do principal a encontra)
        try:
            atual = Path(caminho).read_bytes()
            if atual != texto.encode('utf-8'):
                Path(caminho).write_bytes(texto.encode('utf-8'))
        except OSError as e:
            return {'ok': False, 'erro': 'Não consegui salvar a parte antes de compilar: %s' % e, 'log': ''}
        res = compilar(str(raiz), raiz.read_bytes().decode('utf-8', 'replace'), rapido)
        res['raiz'] = str(raiz)
        return res
    if caminho and Path(caminho).suffix.lower() in NAO_COMPILA:
        return {'ok': False, 'erro': 'Este arquivo (%s) não é um documento LaTeX, por isso não é compilado. Abra o .tex principal e compile por ele.' % Path(caminho).suffix, 'log': ''}
    pasta = DADOS / 'build' / (chave(caminho) if caminho else 'sem_nome')
    pasta.mkdir(parents=True, exist_ok=True)
    fonte = pasta / 'wtex.tex'
    fonte.write_bytes(texto.encode('utf-8'))          # bytes: write_text trocaria \r\n por \r\r\n no Windows (linha em branco depois de cada linha)
    for velho in list(pasta.glob('wtex.pdf')) + list(pasta.glob('pag_*.png')) + list(pasta.glob('pag_*.jpg')):
        velho.unlink(missing_ok=True)
    dist = distribuicao_tex()
    exe = dist['pdflatex'] if dist else None
    if not exe:
        return {'ok': False, 'erro': 'Não encontrei o LaTeX (pdflatex) neste computador. Instale o MiKTeX (https://miktex.org/download) ou o TeX Live e compile de novo.', 'log': '', 'sem_tex': True}
    flags_instalador = ['--disable-installer'] if dist['tipo'] == 'miktex' else []          # o WTeX é quem pergunta e instala; o instalador interno do MiKTeX podia ficar esperando uma janela invisível
    cwd = str(Path(caminho).parent) if caminho and Path(caminho).parent.exists() else str(pasta)
    log = ''
    aproveita_auxiliares(caminho, pasta)
    primeira = not (pasta / 'wtex.aux').exists()
    pasta_doc = str(Path(caminho).parent) if caminho else None
    pre = precomp.prepara(texto, pasta_doc, dist, DADOS) if rapido else None          # preâmbulo pré-compilado (se já houver um para este)
    flags_fmt = []
    if pre and pre['fmt']:
        fonte.write_bytes(pre['marcado'].encode('utf-8'))
        flags_fmt = ['-fmt=' + pre['fmt']]
    for passada in range(3):
        try:
            r = subprocess.run([exe, '-interaction=nonstopmode', '-synctex=1'] + flags_fmt + flags_instalador + [f'-output-directory={pasta}', str(fonte)], cwd=cwd, capture_output=True, timeout=300, creationflags=SEM_JANELA)
        except subprocess.TimeoutExpired:
            return {'ok': False, 'erro': 'tempo esgotado na compilação (300 s)', 'log': log}
        log = r.stdout.decode('utf-8', 'ignore')
        if flags_fmt and (r.returncode != 0 or log.startswith('!') or '\n!' in log):          # qualquer anormalidade na rápida: compila do jeito normal e é esse resultado que vale
            res = compilar(caminho, texto, rapido=False)
            if res.get('ok') and not res.get('com_erros'):          # o normal saiu limpo: o defeito era do formato
                precomp.marca_ruim(pre, log)
            return res
        if r.returncode != 0 and not (pasta / 'wtex.pdf').exists():
            break
        # só repete quando o LaTeX pede (referências/sumário mudaram); na primeira vez sempre repete uma vez
        if not (pede_outra_passagem(log) or (primeira and passada == 0)):
            break
    pdf = pasta / 'wtex.pdf'
    ok = pdf.exists()
    falhas_ao_lado = salva_ao_lado(caminho, pasta)          # o log e os auxiliares também ficam ao lado do .tex, mesmo quando deu erro
    erro = ''
    if not ok:
        linhas = log.splitlines()
        i = next((k for k, l in enumerate(linhas) if l.startswith('!')), None)
        erro = bloco_de_erro(linhas, i) if i is not None else log[-600:]
    paginas = 0
    if ok:
        mp = re.search(r'Output written on .*?\((\d+) pages?', log)          # o próprio log diz quantas páginas saíram: poupa rodar o pdfinfo (~0,6 s) a cada compilação
        if mp:
            paginas = int(mp.group(1))
            _NPAG[(str(pdf), pdf.stat().st_mtime)] = paginas
        else:
            paginas = conta_paginas(pdf)
    res = {'ok': ok, 'erro': erro.strip(), 'log': log[-4000:], 'paginas': paginas, 'avisos': avisos_do_log(log)}
    if ok and (r.returncode != 0 or log.count('\n!') or log.startswith('!')):          # o PDF saiu, mas o LaTeX reclamou de algo (figura que falta, comando indefinido…)
        linhas = log.splitlines(); blocos = []
        for k, l in enumerate(linhas):
            if l.startswith('!'):
                blocos.append(bloco_de_erro(linhas, k))
                if len(blocos) >= 8:
                    break
        if blocos:
            res['com_erros'] = '\n\n'.join(blocos)
    if falhas_ao_lado:
        res['ao_lado_falhou'] = falhas_ao_lado
    if flags_fmt:
        res['preambulo_rapido'] = True
    elif pre and ok and not res.get('com_erros'):
        precomp.cria_depois(pre, pasta_doc, dist)          # para a próxima compilação
    if not ok:
        try:
            faltando = pacotes_faltando(texto, log, dist)
        except Exception:
            traceback.print_exc(); faltando = []
        if faltando:
            res.update(faltando=faltando, distribuicao=dist['tipo'], pode_instalar=bool(dist.get('cli')))
    return res


def pdf_para(caminho):
    """PDF do documento: o mais novo entre a última compilação do WTeX e o <nome>.pdf ao lado do .tex. Devolve (origem, Path) ou None."""
    cands = []
    caminho = str(raiz_do_arquivo(caminho) or caminho) if caminho else caminho          # parte de projeto: o PDF é o do arquivo principal
    b = DADOS / 'build' / (chave(caminho) if caminho else 'sem_nome') / 'wtex.pdf'
    if b.exists():
        cands.append(('compilacao', b))
    if caminho:
        irmao = Path(caminho).with_suffix('.pdf')
        if irmao.exists():
            cands.append(('pasta', irmao))
    return max(cands, key=lambda c: c[1].stat().st_mtime) if cands else None


_NPAG = {}
_BIB = {}


def entradas_bib(caminho, nomes):
    """lê <pasta do .tex>/<nome>.bib e devolve {chave: {tipo, campos}}; guardado até o arquivo mudar"""
    base = Path(caminho).parent if caminho else None
    saida = {}
    if not base or not base.exists():
        return saida
    for nome in nomes:
        nome = nome.strip()
        if not nome or any(c in nome for c in '<>|?*"'):
            continue
        arq = (base / (nome if nome.lower().endswith('.bib') else nome + '.bib'))
        try:
            arq = arq.resolve()
            if not arq.is_file():
                continue
            chave = (str(arq), arq.stat().st_mtime)
            if chave not in _BIB:
                _BIB[chave] = parse_bib(ler_texto(arq)[0])
                if len(_BIB) > 20:
                    _BIB.pop(next(iter(_BIB)))
            saida.update(_BIB[chave])
        except OSError:
            continue
    return saida


def parse_bib(t):
    res = {}
    for m in re.finditer(r'@(\w+)\s*[{(]\s*([^,\s]+)\s*,', t):
        tipo = m.group(1).lower()
        if tipo in ('comment', 'string', 'preamble'):
            continue
        i, d = m.end(), 1
        while i < len(t) and d > 0:           # fim da entrada: chaves balanceadas
            c = t[i]
            if c == '{':
                d += 1
            elif c == '}':
                d -= 1
            i += 1
        corpo = t[m.end():i - 1]
        campos = {}
        for f in re.finditer(r'(\w+)\s*=\s*', corpo):
            k, j = f.group(1).lower(), f.end()
            if j >= len(corpo):
                continue
            if corpo[j] == '{':
                dd, q = 0, j
                while q < len(corpo):
                    if corpo[q] == '{':
                        dd += 1
                    elif corpo[q] == '}':
                        dd -= 1
                        if dd == 0:
                            break
                    q += 1
                v = corpo[j + 1:q]
            elif corpo[j] == '"':
                q = corpo.find('"', j + 1)
                v = corpo[j + 1:q if q > 0 else len(corpo)]
            else:
                q = re.compile(r'[,\s}]').search(corpo, j)
                v = corpo[j:q.start() if q else len(corpo)]
            campos.setdefault(k, re.sub(r'\s+', ' ', v).strip())
        res[m.group(2)] = {'tipo': tipo, 'campos': campos}
    return res




_TRAVA_NPAG = threading.Lock()


def conta_paginas(pdf):
    ch = (str(pdf), pdf.stat().st_mtime)
    if ch not in _NPAG:
        with _TRAVA_NPAG:          # a resposta da interface e o preparo em segundo plano pedem ao mesmo tempo: só um pdfinfo roda (o outro espera e usa o resultado)
            if ch not in _NPAG:
                _NPAG[ch] = _conta_paginas(pdf)
                if len(_NPAG) > 200:
                    _NPAG.pop(next(iter(_NPAG)))
    return _NPAG[ch]


def _conta_paginas(pdf):
    exe = achar('pdfinfo')
    if exe:
        try:
            r = subprocess.run([exe, str(pdf)], capture_output=True, timeout=30, creationflags=SEM_JANELA)
            saida = r.stdout.decode('utf-8', 'ignore')
            mt = re.search(r'Page size:\s+([\d.]+)\s+x\s+([\d.]+)', saida)
            if mt:
                _TAM_PAG[(str(pdf), pdf.stat().st_mtime)] = (float(mt.group(1)), float(mt.group(2)))          # o mesmo pdfinfo já traz o tamanho da página
            m = re.search(r'Pages:\s+(\d+)', saida)
            if m:
                return int(m.group(1))
        except Exception:
            pass
    try:
        import pdfplumber
        with pdfplumber.open(pdf) as d:
            return len(d.pages)
    except Exception:
        return 1


def localizar_arquivos(pedidos, pastas):
    """o navegador não informa o caminho de arquivos soltos: numa só varredura das pastas conhecidas e de Desktop/Documentos/Downloads,
    procura cada um (mesmo nome, tamanho e data de modificação). Devolve uma lista de caminhos (None = não achou)."""
    achados = [None] * len(pedidos); fim = time.time() + 4
    home = Path.home()
    raizes = [Path(p) for p in pastas if p] + [home / 'Desktop', home / 'Documents', home / 'Downloads', home / 'OneDrive']
    vistos = set(); pula = {'node_modules', '__pycache__', '$recycle.bin', 'appdata', '.git'}
    por_nome = {}
    for k, pd in enumerate(pedidos):
        por_nome.setdefault(str(pd.get('nome', '')).lower(), []).append(k)
    for raiz in raizes:
        if str(raiz).lower() in vistos or not raiz.is_dir():
            continue
        vistos.add(str(raiz).lower())
        for dp, dns, fns in os.walk(raiz):
            dns[:] = [d for d in dns if d.lower() not in pula]
            for fn in fns:
                for k in por_nome.get(fn.lower(), ()):
                    if achados[k]:
                        continue
                    f = Path(dp) / fn
                    try:
                        st = f.stat()
                    except OSError:
                        continue
                    if st.st_size == int(pedidos[k].get('tamanho', -1)) and abs(st.st_mtime * 1000 - float(pedidos[k].get('mtime', 0))) <= 2500:
                        achados[k] = str(f)
            if all(achados) or time.time() > fim:
                return achados
    return achados


def guarda_pdf_enviado(nome, dados):
    """PDF solto cujo original não foi encontrado: copia para dados\\pdfs (nome = hash do conteúdo + nome original)"""
    pasta = DADOS / 'pdfs'
    pasta.mkdir(parents=True, exist_ok=True)
    destino = pasta / (hashlib.sha1(dados).hexdigest()[:10] + '_' + nome_seguro(nome))
    if not destino.exists():
        destino.write_bytes(dados)
    return str(destino)


def pdf_de(qs):
    """PDF pedido: um arquivo qualquer (?arq=…, guias de PDF avulsos) ou o do documento (?caminho=…). Devolve (origem, Path, chave da pasta de cache) ou None."""
    arq = qs.get('arq', '')
    if arq:
        f = Path(arq)
        return ('externo', f, 'ext_' + chave(f)) if f.suffix.lower() == '.pdf' and f.is_file() else None
    cam = qs.get('caminho', '')
    achado = pdf_para(cam)
    return (achado[0], achado[1], chave(cam) if cam else 'sem_nome') if achado else None


_LINKS_PDF = {}          # (caminho, mtime) -> lista de links já lida


def links_pdf(pdf):
    """Links do PDF (o que o hyperref cria: \\ref, \\cite, \\href, \\url, sumário…) para a interface pôr áreas clicáveis sobre as imagens das páginas.
    Cada item: {p: página (1…), x, y, w, h: retângulo como fração da página (origem no canto superior esquerdo), u: endereço externo}
    ou {…, d: [página, fx, fy]} para links internos (fx, fy = ponto de chegada como fração da página). Precisa do pdfminer.six; sem ele devolve None."""
    chave_c = (str(pdf), pdf.stat().st_mtime_ns)
    if chave_c in _LINKS_PDF:
        return _LINKS_PDF[chave_c]
    try:
        from pdfminer.pdfdocument import PDFDocument
        from pdfminer.pdfpage import PDFPage
        from pdfminer.pdfparser import PDFParser
        from pdfminer.pdftypes import resolve1
        from pdfminer.psparser import PSLiteral
    except ImportError:
        return None
    nome = lambda o: (o.name if isinstance(getattr(o, 'name', None), str) else None) if isinstance(o, PSLiteral) else None
    saida = []
    with open(pdf, 'rb') as f:
        doc = PDFDocument(PDFParser(f))
        paginas = list(PDFPage.create_pages(doc))
        indice = {p.pageid: i for i, p in enumerate(paginas)}

        def destino(d):          # destino (nome ou lista) -> [página 1…, fx, fy] ou None
            d = resolve1(d)
            for _ in range(3):
                if isinstance(d, (bytes, PSLiteral)):
                    chave_d = d.name if isinstance(d, PSLiteral) else d
                    achou = None
                    for k in ([chave_d] + ([chave_d.decode('latin-1')] if isinstance(chave_d, bytes) else [])):
                        try:
                            achou = doc.get_dest(k); break
                        except Exception:
                            continue
                    d = resolve1(achou)
                elif isinstance(d, dict):
                    d = resolve1(d.get('D'))
                else:
                    break
            if not isinstance(d, list) or not d:
                return None
            pg = d[0]; alvo = indice.get(getattr(pg, 'objid', None))
            if alvo is None:
                return None
            x0, y0, x1, y1 = paginas[alvo].mediabox; w, h = (x1 - x0) or 1, (y1 - y0) or 1
            tipo = nome(d[1]) if len(d) > 1 else None
            num = lambda v: v if isinstance(v, (int, float)) else None
            fx = fy = 0.0
            if tipo == 'XYZ' and len(d) >= 4:
                fx = max(0.0, ((num(d[2]) if num(d[2]) is not None else x0) - x0) / w); fy = max(0.0, (y1 - (num(d[3]) if num(d[3]) is not None else y1)) / h)
            elif tipo in ('FitH', 'FitBH') and len(d) >= 3 and num(d[2]) is not None:
                fy = max(0.0, (y1 - num(d[2])) / h)
            return [alvo + 1, round(min(fx, 1.0), 5), round(min(fy, 1.0), 5)]

        for i, pg in enumerate(paginas):
            x0, y0, x1, y1 = pg.mediabox; w, h = (x1 - x0) or 1, (y1 - y0) or 1
            for a in (resolve1(pg.annots) or []):
                a = resolve1(a)
                if not isinstance(a, dict) or nome(resolve1(a.get('Subtype'))) != 'Link':
                    continue
                try:
                    rx0, ry0, rx1, ry1 = [float(resolve1(v)) for v in resolve1(a['Rect'])]
                except Exception:
                    continue
                rx0, rx1 = min(rx0, rx1), max(rx0, rx1); ry0, ry1 = min(ry0, ry1), max(ry0, ry1)
                item = {'p': i + 1, 'x': round((rx0 - x0) / w, 5), 'y': round((y1 - ry1) / h, 5), 'w': round((rx1 - rx0) / w, 5), 'h': round((ry1 - ry0) / h, 5)}
                if item['w'] <= 0 or item['h'] <= 0:
                    continue
                acao = resolve1(a.get('A'))
                if isinstance(acao, dict) and nome(resolve1(acao.get('S'))) == 'URI':
                    u = resolve1(acao.get('URI'))
                    item['u'] = u.decode('utf-8', 'replace') if isinstance(u, bytes) else str(u)
                elif isinstance(acao, dict) and nome(resolve1(acao.get('S'))) == 'GoTo':
                    item['d'] = destino(acao.get('D'))
                elif a.get('Dest') is not None:
                    item['d'] = destino(a.get('Dest'))
                if item.get('u') or item.get('d'):
                    saida.append(item)
    if len(_LINKS_PDF) > 20:
        _LINKS_PDF.clear()
    _LINKS_PDF[chave_c] = saida
    return saida


def abre_endereco(url):
    """abre um endereço externo (do PDF) no navegador padrão; só http, https e mailto"""
    if not re.match(r'(?i)(https?://|mailto:)[^\s]+$', url or ''):
        return {'ok': False, 'erro': 'endereço não permitido'}
    webbrowser.open(url)
    return {'ok': True}


def sincronizar(achado, pagina, x, y):
    """SyncTeX inverso: (página, x, y em pontos, origem no canto superior esquerdo) -> arquivo e linha do .tex. None se o PDF não tem dados."""
    origem, pdf, _ = achado
    if not any((pdf.with_suffix(e)).exists() for e in ('.synctex.gz', '.synctex')):
        return None
    qb = quadros_beamer(pdf)
    if qb:          # beamer: página -> quadro -> linha em que o quadro começa
        try:
            k = next((q for q, (a_, b_) in qb.items() if a_ <= pagina <= b_), None)
            fonte_tex = pdf.with_suffix('.tex')
            if k and fonte_tex.is_file():
                qs = linhas_dos_quadros(fonte_tex.read_text(encoding='utf-8', errors='replace'))
                if k <= len(qs):
                    ind = indice_synctex(pdf)
                    nome = next((n for n in (ind['tags'].values() if ind else []) if n.endswith('.tex')), fonte_tex.name)
                    return {'arquivo': nome, 'linha': qs[k - 1][0] + 1, 'coluna': -1, 'origem': origem}
        except Exception:
            pass
    try:
        r = procura_inversa(pdf, pagina, x, y)
    except Exception:
        r = None
    if r and r[0]:
        return {'arquivo': r[0], 'linha': r[1], 'coluna': -1, 'origem': origem}
    miktex = Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'MiKTeX' / 'miktex' / 'bin' / 'x64' / 'synctex.exe'
    exe = str(miktex) if miktex.exists() else achar('synctex')
    if not exe:
        return None
    r = subprocess.run([exe, 'edit', '-o', f'{pagina}:{x:.2f}:{y:.2f}:{pdf}'], cwd=str(pdf.parent), capture_output=True, timeout=30, creationflags=SEM_JANELA)
    saida = r.stdout.decode('utf-8', 'ignore')
    entrada = re.search(r'^Input:(.*)$', saida, re.M)
    linha = re.search(r'^Line:(\d+)\s*$', saida, re.M)
    coluna = re.search(r'^Column:(-?\d+)\s*$', saida, re.M)
    if not entrada or not linha:
        return None
    return {'arquivo': entrada.group(1).strip(), 'linha': int(linha.group(1)), 'coluna': int(coluna.group(1)) if coluna else -1, 'origem': origem}


_TAM_PAG = {}
_SYNC = {}
REC_SYNC = re.compile(r'^([(hvxkg$])(\d+),(\d+):(-?\d+),(-?\d+)')
REC_CAIXA = re.compile(r'^[(h](\d+),(\d+):(-?\d+),(-?\d+):(-?\d+),(-?\d+),(-?\d+)')


def indice_synctex(pdf):
    """lê o .synctex(.gz) do PDF e guarda, para cada (arquivo, linha), onde ela caiu no PDF (página, x, y em pontos). Guardado até o arquivo mudar."""
    for ext in ('.synctex.gz', '.synctex'):
        arq = pdf.with_suffix(ext)
        if arq.exists():
            break
    else:
        return None
    chave = (str(arq), arq.stat().st_mtime)
    if chave in _SYNC:
        return _SYNC[chave]
    abre = gzip.open if str(arq).endswith('.gz') else open
    with abre(arq, 'rt', encoding='utf-8', errors='replace') as f:
        linhas = f.read().split('\n')
    tags, mag, unit, dentro, pagina = {}, 1000.0, 1.0, False, 0
    caixas, folhas, por_pagina = {}, {}, {}
    for l in linhas:
        if not dentro:
            if l.startswith('Input:'):
                n, _, caminho = l[6:].partition(':')
                if n.isdigit():
                    tags[int(n)] = caminho
            elif l.startswith('Magnification:'):
                mag = float(l[14:] or 1000)
            elif l.startswith('Unit:'):
                unit = float(l[5:] or 1)
            elif l.startswith('Content:'):
                dentro = True
            continue
        if l.startswith('{'):
            try:
                pagina = int(l[1:])
            except ValueError:
                pass
            continue
        m = REC_SYNC.match(l)
        if not m:
            continue
        k = (int(m.group(2)), int(m.group(3)))
        val = (pagina, int(m.group(4)), int(m.group(5)))
        if m.group(1) in '(h':
            mc = REC_CAIXA.match(l)
            if mc:
                por_pagina.setdefault(pagina, []).append(tuple(int(v) for v in mc.groups()))          # tag, linha, x, y, largura, altura, profundidade
            caixas.setdefault(k, val)          # caixas de linha: o que o SyncTeX usa primeiro
        folhas.setdefault(k, val)
    fator = unit * mag / 1000.0 / 65781.76
    por_tag = {}
    for (t, ln) in list(caixas) + list(folhas):
        por_tag.setdefault(t, set()).add(ln)
    ind = {'tags': {t: Path(c.replace('\\', '/')).name.lower() for t, c in tags.items()}, 'caixas': caixas, 'folhas': folhas, 'fator': fator, 'linhas': {t: sorted(v) for t, v in por_tag.items()}, 'por_pagina': por_pagina}
    _SYNC[chave] = ind
    if len(_SYNC) > 6:
        _SYNC.pop(next(iter(_SYNC)))
    return ind


def procura_linha(pdf, fonte, linha):
    """(página, x, y em pontos) da linha do .tex segundo o SyncTeX, ou None"""
    ind = indice_synctex(pdf)
    if not ind or not fonte:
        return None
    nome = Path(fonte.replace('\\', '/')).name.lower()
    tag = next((t for t, n in ind['tags'].items() if n == nome), None)
    if tag is None:          # o PDF copiado para a pasta do .tex veio da compilação do WTeX: o SyncTeX dele cita wtex.tex (o mesmo texto do documento)
        tag = next((t for t, n in ind['tags'].items() if n == 'wtex.tex'), None)
    if tag is None or tag not in ind['linhas']:
        return None
    ls = ind['linhas'][tag]
    alvo = next((l for l in ls if l >= linha), ls[-1])          # a linha pedida pode não ter texto: a seguinte
    val = ind['caixas'].get((tag, alvo)) or ind['folhas'].get((tag, alvo))
    return (val[0], val[1] * ind['fator'], val[2] * ind['fator']) if val else None


def procura_inversa(pdf, pagina, x, y):
    """SyncTeX inverso interno: (página, x, y em pontos) -> (nome do arquivo, linha) da menor caixa que está sobre (ou mais perto de) o ponto"""
    ind = indice_synctex(pdf)
    if not ind:
        return None
    cx, cy = x / ind['fator'], y / ind['fator']
    melhor, chave = None, None
    for tag, linha, bx, by, bw, bh, bd in ind['por_pagina'].get(pagina, ()):
        topo, base = by - bh, by + bd
        dx = max(bx - cx, 0, cx - (bx + bw))
        dy = max(topo - cy, 0, cy - base)
        d = dx * dx + dy * dy
        k = (d, max(1, bw) * max(1, bh + bd))
        if chave is None or k < chave:
            melhor, chave = (tag, linha), k
    if not melhor or chave[0] > (40.0 / ind['fator']) ** 2:          # clique longe de qualquer texto (> 40 pt)
        return None
    return ind['tags'].get(melhor[0], ''), melhor[1]


def tamanho_pagina(pdf):
    """largura x altura da primeira página em pontos (pdfinfo), guardado até o arquivo mudar"""
    chave = (str(pdf), pdf.stat().st_mtime)
    if chave not in _TAM_PAG:
        exe = achar('pdfinfo'); tam = (612.0, 792.0)
        if exe:
            try:
                r = subprocess.run([exe, str(pdf)], capture_output=True, timeout=30, creationflags=SEM_JANELA)
                m = re.search(r'Page size:\s+([\d.]+)\s+x\s+([\d.]+)', r.stdout.decode('utf-8', 'ignore'))
                if m:
                    tam = (float(m.group(1)), float(m.group(2)))
            except Exception:
                pass
        _TAM_PAG[chave] = tam
    return _TAM_PAG[chave]


REC_NAV = re.compile(r'\\headcommand\s*\{\\beamer@framepages\s*\{(\d+)\}\{(\d+)\}')
_NAV = {}


def quadros_beamer(pdf):
    """beamer: {nº do quadro (1, 2, 3… na ordem do documento): (primeira página, última página)} lido do .nav (\beamer@framepages); o SyncTeX do beamer só anota o \end{frame}, então não serve para localizar linhas. None se não for beamer"""
    nav = pdf.with_suffix('.nav')
    if not nav.exists():
        return None
    chave = (str(nav), nav.stat().st_mtime)
    if chave not in _NAV:
        q = {k: (int(m.group(1)), int(m.group(2))) for k, m in enumerate(REC_NAV.finditer(nav.read_text(encoding='utf-8', errors='replace')), 1)}
        _NAV.clear(); _NAV[chave] = q
    return _NAV[chave] or None


def linhas_dos_quadros(texto):
    """[(linha em que o quadro começa, linha em que termina)] na ordem do documento (1-based); ignora o que está em comentário"""
    ini, quadros = None, []
    for i, l in enumerate(texto.split('\n'), 1):
        s = re.sub(r'(?<!\\)%.*', '', l)
        if re.search(r'\\begin\{frame\}', s) and ini is None:
            ini = i
        if re.search(r'\\end\{frame\}', s) and ini is not None:
            quadros.append((ini, i)); ini = None
    return quadros


def quadro_da_linha(texto, linha):
    """índice (1-based) do quadro que contém a linha; entre quadros (\section, comentários): o próximo; depois do último: o último"""
    qs = linhas_dos_quadros(texto)
    for k, (a, b) in enumerate(qs, 1):
        if linha <= b:
            return k
    return len(qs) or None


def sincronizar_direto(achado, fonte, linha):
    """SyncTeX direto: (linha do .tex) -> página e posição (fração da página) no PDF. None se o PDF não tem dados ou não reconhece o arquivo."""
    origem, pdf, _ = achado
    if not any((pdf.with_suffix(e)).exists() for e in ('.synctex.gz', '.synctex')):
        return None
    qb = quadros_beamer(pdf)
    if qb:          # beamer: pelo quadro (as sobreposições fazem vários páginas por quadro: vai à primeira)
        try:
            src = Path(fonte).read_text(encoding='utf-8', errors='replace') if fonte and Path(fonte).is_file() else pdf.with_suffix('.tex').read_text(encoding='utf-8', errors='replace')
            k = quadro_da_linha(src, linha)
            if k in qb:
                return {'pagina': qb[k][0], 'fx': 0.5, 'fy': 0.03}
        except Exception:
            pass
    achou = procura_linha(pdf, fonte, linha)          # rápido: sem chamar programas externos
    if achou:
        w, h = tamanho_pagina(pdf)
        return {'pagina': achou[0], 'fx': min(1.0, max(0.0, achou[1] / w)), 'fy': min(1.0, max(0.0, (achou[2] - 8.0) / h))}
    if indice_synctex(pdf):          # o índice próprio já foi lido e a linha não está nele: o synctex.exe (até 9 chamadas de 30 s) daria o mesmo e só faria esperar
        return None
    miktex = Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'MiKTeX' / 'miktex' / 'bin' / 'x64' / 'synctex.exe'
    exe = str(miktex) if miktex.exists() else achar('synctex')
    if not exe or not fonte:
        return None
    nomes = []
    for n in (fonte, fonte.replace('\\', '/'), Path(fonte).name, './' + Path(fonte).name):          # o SyncTeX guarda o caminho do jeito que o LaTeX o viu
        if n not in nomes:
            nomes.append(n)
    for l in (linha, linha + 1, max(1, linha - 1)):          # a linha pedida pode não ter texto (linha em branco, comentário): tenta as vizinhas
        for n in nomes:
            r = subprocess.run([exe, 'view', '-i', f'{l}:0:{n}', '-o', str(pdf)], cwd=str(pdf.parent), capture_output=True, timeout=30, creationflags=SEM_JANELA)
            saida = r.stdout.decode('utf-8', 'ignore')
            campos = {k: re.search(r'^' + k + r':(-?[\d.]+)\s*$', saida, re.M) for k in ('Page', 'x', 'v', 'H')}
            if campos['Page'] and campos['v']:
                w, h = tamanho_pagina(pdf)
                v = float(campos['v'].group(1)); alt = float(campos['H'].group(1)) if campos['H'] else 8.0
                return {'pagina': int(campos['Page'].group(1)), 'fx': min(1.0, max(0.0, float(campos['x'].group(1)) / w)), 'fy': min(1.0, max(0.0, (v - alt) / h))}
    return None


ORTOGRAFIA = DADOS / 'ortografia.json'


def idiomas_ortografia():
    try:
        return json.loads(ORTOGRAFIA.read_text(encoding='utf-8')).get('idiomas') or ['pt-BR', 'en-US']
    except Exception:
        return ['pt-BR', 'en-US']


def aplica_ortografia(idiomas):
    """grava no perfil da janela do WTeX os idiomas do corretor (Chromium: spellcheck.dictionaries; Edge: editor_proofing_languages). Vale ao reabrir a janela."""
    pref = DADOS / 'janela' / 'Default' / 'Preferences'
    if not pref.exists():
        return False
    try:
        d = json.loads(pref.read_text(encoding='utf-8'))
        sp = d.setdefault('spellcheck', {})
        sp['dictionaries'] = list(idiomas); sp['dictionary'] = ''
        epl = d.setdefault('browser', {}).setdefault('editor_proofing_languages', {})
        for lang in set(list(epl.keys()) + list(idiomas)):
            on = lang in idiomas or any(lang.split('-')[0] == i.split('-')[0] for i in idiomas)
            epl.setdefault(lang, {})['Spelling'] = on
        pref.write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8')
        return True
    except Exception:
        return False


_PALAVRAS = {}


def palavras_pdf(pdf):
    """texto do PDF com a posição de cada palavra (pdftotext -bbox), em pontos; guarda em memória até a data do arquivo mudar"""
    chave = (str(pdf), pdf.stat().st_mtime)
    if chave in _PALAVRAS:
        return _PALAVRAS[chave]
    miktex = Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'MiKTeX' / 'miktex' / 'bin' / 'x64' / 'pdftotext.exe'
    exe = str(miktex) if miktex.exists() else achar('pdftotext')          # o pdftotext antigo do Git não tem -bbox
    if not exe:
        raise RuntimeError('pdftotext não encontrado (instale o MiKTeX).')
    r = subprocess.run([exe, '-bbox', str(pdf), '-'], capture_output=True, timeout=240, creationflags=SEM_JANELA | outros_sistemas.PRIORIDADE_BAIXA)          # prioridade baixa: não disputa com as páginas que você está vendo
    xml = r.stdout.decode('utf-8', 'ignore')
    paginas = []
    for pm in re.finditer(r'<page width="([\d.]+)" height="([\d.]+)">(.*?)</page>', xml, re.S):
        palavras = [[round(float(m.group(1)), 2), round(float(m.group(2)), 2), round(float(m.group(3)), 2), round(float(m.group(4)), 2), html_mod.unescape(m.group(5))]
                    for m in re.finditer(r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">(.*?)</word>', pm.group(3), re.S)]
        paginas.append({'w': float(pm.group(1)), 'h': float(pm.group(2)), 'p': palavras})
    if len(_PALAVRAS) > 8:
        _PALAVRAS.pop(next(iter(_PALAVRAS)))
    _PALAVRAS[chave] = paginas
    return paginas


LOTE = 6
_ULTIMO_PEDIDO = [0.0]          # quando foi pedida a última página (as que você está vendo têm prioridade sobre o preparo em segundo plano)
_SEM_FRENTE = threading.Semaphore(2)          # no máximo 2 páginas pedidas sendo desenhadas ao mesmo tempo (6 de uma vez deixavam todas lentas)
_TRAVAS = {}
_ULTIMA = {}
_PREPARADOS = set()
_TRAVA_GERAL = threading.Lock()


def _trava(chave):
    with _TRAVA_GERAL:
        return _TRAVAS.setdefault(chave, threading.Lock())


def _base(pasta, n, dpi, origem, pdf, lupa=0):
    return pasta / f'pag_{n}_{dpi if dpi > 0 else "w%d%s%s" % (-dpi, DESENHO, "L%d" % lupa if lupa else "")}_{origem}_{int(pdf.stat().st_mtime)}'


def _poda_larguras(pasta, n, atual, guarda=8):
    """cada largura de tela vira um arquivo: ficam só os mais recentes de cada página (zoom e redimensionar não enchem o disco)"""
    try:
        outros = sorted((f for f in pasta.glob('pag_%d_w*' % n) if f != atual), key=lambda f: f.stat().st_mtime, reverse=True)
        for f in outros[guarda - 1:]:
            f.unlink()
    except OSError:
        pass


_PDFIUM = {}
# o pdfium não é seguro entre threads: UMA trava para o programa inteiro (visor, TikZ, slides, OCR). Tudo que abre, desenha e FECHA acontece com ela ligada:
# fechar uma página depois de soltar a trava, enquanto outra tarefa desenhava, derrubava o WTeX (access violation)
_PDFIUM_TRAVA = sys.__dict__.setdefault('_wtex_pdfium_trava', threading.RLock())


RAPIDA = 3          # no lugar do número da lupa: a versão rápida da página
DOBRO_ATE = 1800          # largura (pixels) até a qual a página é desenhada em dobro e reduzida
LUPA_FINA_MAX = 3200          # até esta largura a lupa ganha uma 2ª passada fina (desenho 1,5x e reduzido); acima, a letra já é grande
LUPA_REFORCO = 1.2
DESENHO = 'r4'            # mudar quando o modo de desenhar mudar (entra no nome do arquivo guardado)


def _imagem_do_bitmap(bitmap, largura):
    """o desenho do pdfium como imagem do Pillow, cortado em `largura`. Página sem cor vira tons de cinza (mesmos pixels, um terço dos dados:
    reduzir e gravar ficam várias vezes mais rápidos). Chamar com a trava do pdfium ligada; a imagem devolvida não depende da memória do pdfium."""
    from PIL import Image
    try:
        import numpy as np
        a = bitmap.to_numpy()[:, :largura]
        amostra = a[::9, ::9]
        if (np.array_equal(amostra[..., 0], amostra[..., 1]) and np.array_equal(amostra[..., 1], amostra[..., 2])
                and np.array_equal(a[..., 0], a[..., 1]) and np.array_equal(a[..., 1], a[..., 2])):
            return Image.fromarray(a[..., 0].copy())
    except Exception:
        pass
    if bitmap.mode in ('BGR', 'BGRX'):          # conversão numa passada só (o caminho antigo fazia duas cópias)
        im = Image.frombuffer('RGB', (bitmap.width, bitmap.height), bitmap.buffer, 'raw', bitmap.mode, bitmap.stride, 1)
        return im.crop((0, 0, min(largura, im.width), im.height))
    im = bitmap.to_pil().convert('RGB')
    return im.crop((0, 0, min(largura, im.width), im.height))


_FAIXAS = None


def _reduz(im, largura, altura):
    """redução com filtro Lanczos, dividida em faixas desenhadas ao mesmo tempo (o filtro enxerga os vizinhos de fora da faixa: sai igual à de uma vez)"""
    global _FAIXAS
    from PIL import Image
    n = min(4, os.cpu_count() or 1)
    if n < 2 or im.width * im.height < 1500000 or altura < n * 8:
        return im.resize((largura, altura), Image.LANCZOS)
    if _FAIXAS is None:
        from concurrent.futures import ThreadPoolExecutor
        _FAIXAS = ThreadPoolExecutor(max_workers=n)
    im.load()
    escala = im.height / altura
    cortes = [round(altura * i / n) for i in range(n + 1)]
    partes = list(_FAIXAS.map(lambda i: im.resize((largura, cortes[i + 1] - cortes[i]), Image.LANCZOS, box=(0, cortes[i] * escala, im.width, cortes[i + 1] * escala)), range(n)))
    saida = Image.new(im.mode, (largura, altura))
    for i, parte in enumerate(partes):
        saida.paste(parte, (0, cortes[i]))
    return saida


def _reforco(largura):
    """na largura da tela as hastes das letras têm menos de 1 pixel e saem cinza-claras: uma curva (gama) as escurece, sem borrar nem criar halo.
    Quanto maior o zoom, menos reforço."""
    return 1.35 if largura <= 1000 else 1.2 if largura <= DOBRO_ATE else 1.0


def _imagens(pagina):
    """retângulos [x, y, largura, altura] (frações da página, a partir do canto de cima) das figuras em imagem postas direto na página.
    Chamar com a trava do pdfium ligada. Página girada ou imagem dentro de outro objeto: fica de fora."""
    import pypdfium2.raw as bruto
    try:
        if pagina.get_rotation():
            return []
        x0, y0, x1, y1 = pagina.get_bbox()
        w, h = x1 - x0, y1 - y0
        caixas = []
        for o in pagina.get_objects(filter=[bruto.FPDF_PAGEOBJ_IMAGE], max_depth=1):
            a, b, c, d = o.get_bounds() if hasattr(o, 'get_bounds') else o.get_pos()
            ix, iy = max(0.0, (a - x0) / w), max(0.0, (y1 - d) / h)
            fx, fy = min(1.0, (c - x0) / w), min(1.0, (y1 - b) / h)
            if fx - ix > 0.03 and fy - iy > 0.02:
                caixas.append([round(ix, 5), round(iy, 5), round(fx - ix, 5), round(fy - iy, 5)])
            if len(caixas) >= 24:
                break
        return caixas
    except Exception:
        return []


NITIDEZ_TELA, NITIDEZ_GRANDE = 0.55, 0.35          # quanto realçar as bordas (até DOBRO_ATE e na lupa; acima disso, letra grande, menos)


def _realca_bordas(im, forca):
    """nitidez leve (máscara de desfoque de meio pixel): as hastes das letras ficam firmes, sem halo visível. Com o cv2 custa poucos milissegundos"""
    try:
        import cv2
        import numpy as np
        from PIL import Image
        a = np.asarray(im)
        return Image.fromarray(cv2.addWeighted(a, 1 + forca, cv2.GaussianBlur(a, (0, 0), 0.6), -forca, 0))
    except Exception:
        from PIL import ImageFilter
        return im.filter(ImageFilter.UnsharpMask(radius=0.6, percent=int(forca * 100), threshold=0))


def _reforca(im, caixas, g, nitidez=0.0):
    """reforça o traço (curva) e as bordas (nitidez) da página, menos nas figuras (fotos não podem escurecer nem ganhar granulado)"""
    if g == 1.0 and not nitidez:
        return im
    novo = im.point([round(255 * (i / 255) ** g) for i in range(256)] * len(im.getbands())) if g != 1.0 else im.copy()
    if nitidez:
        novo = _realca_bordas(novo, nitidez)
    for x, y, w, h in caixas:
        c = (round(x * im.width), round(y * im.height), round((x + w) * im.width), round((y + h) * im.height))
        novo.paste(im.crop(c), c[:2])
    return novo


_FOTOS = {}


def fotos_da_pagina(achado, n):
    """as figuras da página que são FOTOS (pouco fundo branco): no modo escuro elas ficam com as cores originais em vez de invertidas.
    Gráficos e desenhos de fundo branco são invertidos junto com a página; uma imagem que ocupa quase a página toda (documento digitalizado) também."""
    if not achado:
        return []
    pdf = achado[1]
    chave = (str(pdf), pdf.stat().st_mtime_ns, n)
    if chave in _FOTOS:
        return _FOTOS[chave]
    import pypdfium2 as pdfium
    with _PDFIUM_TRAVA:
        doc = _documento_pdfium(pdfium, pdf)
        if n < 1 or n > len(doc):
            return []
        pagina = doc[n - 1]
        caixas = [c for c in _imagens(pagina) if c[2] * c[3] < 0.7]
        im = None
        if caixas:
            bitmap = pagina.render(scale=420 / pagina.get_size()[0])
            im = bitmap.to_pil().convert('RGB').copy()
            bitmap.close()
        pagina.close()
        del pagina, doc
    fotos = []
    for x, y, w, h in caixas:
        pedaco = im.crop((round(x * im.width), round(y * im.height), max(round(x * im.width) + 1, round((x + w) * im.width)), max(round(y * im.height) + 1, round((y + h) * im.height))))
        r, g, b = pedaco.split()
        from PIL import ImageChops
        menor = ImageChops.darker(ImageChops.darker(r, g), b).histogram()
        if sum(menor[233:]) / max(1, sum(menor)) < 0.45:
            fotos.append([x, y, w, h])
    if len(_FOTOS) > 600:
        _FOTOS.clear()
    _FOTOS[chave] = fotos
    return fotos


def _documento_pdfium(pdfium, pdf):
    """o PDF já aberto (no máximo 3). Chamar com a trava do pdfium ligada."""
    chave = (str(pdf), pdf.stat().st_mtime_ns)
    doc = _PDFIUM.get(chave)
    if doc is None:
        for k in list(_PDFIUM):
            if k[0] == chave[0]:
                try:
                    _PDFIUM.pop(k).close()
                except Exception:
                    pass
        if len(_PDFIUM) >= 3:
            try:
                _PDFIUM.pop(next(iter(_PDFIUM))).close()
            except Exception:
                pass
        doc = _PDFIUM[chave] = pdfium.PdfDocument(pdf.read_bytes())          # bytes: o arquivo não fica preso (o pdflatex precisa sobrescrever o PDF)
    return doc


def _escala(dpi, pagina):
    """dpi > 0: pontos por polegada. dpi < 0: -largura da imagem em pixels (a tela pede exatamente o que vai mostrar)."""
    return dpi / 72 if dpi > 0 else (-dpi) / pagina.get_size()[0]


def _renderiza_pdfium(pdf, de, ate, dpi, fmt, destino, lupa=0):
    """páginas de..ate pelo pdfium dentro do próprio programa: o PDF fica aberto, então cada página sai em ~0,1–0,3 s (o pdftoppm relê o arquivo todo a cada chamada: 1,5–3 s por página em PDFs com figuras)"""
    import pypdfium2 as pdfium
    for n in range(de, ate + 1):
        with _PDFIUM_TRAVA:
            doc = _documento_pdfium(pdfium, pdf)
            if n > len(doc):
                break
            pagina = doc[n - 1]
            # na largura da tela (dpi < 0) até DOBRO_ATE pixels: desenha em dobro e reduz com filtro Lanczos. Em letra pequena o pdfium,
            # no tamanho final, deforma alguns glifos; acima disso as letras já são grandes e o dobro só gastaria memória.
            # Na lupa: lupa=1 é a imagem rápida (tamanho final); lupa=2 é a fina (1,5x e reduzida), que a tela troca em seguida.
            if dpi > 0:
                vezes, g = 1, 1.0
            elif lupa == RAPIDA:          # primeira imagem de uma página que acabou de aparecer: direto no tamanho final (~3x mais rápido); a nítida vem em seguida
                vezes, g = 1, _reforco(-dpi)
            elif lupa:
                vezes, g = (1.5 if lupa == 2 and -dpi <= LUPA_FINA_MAX else 1), LUPA_REFORCO
            else:
                vezes, g = (2 if -dpi <= DOBRO_ATE else 1), _reforco(-dpi)
            nitidez = 0.0 if dpi > 0 else NITIDEZ_TELA if (lupa or -dpi <= DOBRO_ATE) else NITIDEZ_GRANDE
            figuras = _imagens(pagina) if (g != 1.0 or nitidez) else []
            bitmap = pagina.render(scale=_escala(dpi, pagina) * vezes)
            if dpi < 0:          # o pdfium arredonda para cima: 1 pixel a mais já faria o navegador reamostrar a página inteira
                im = _imagem_do_bitmap(bitmap, int(-dpi * vezes))
            else:
                im = bitmap.to_pil().copy()          # cópia: a imagem deixa de depender da memória do pdfium
            bitmap.close(); pagina.close()
            del bitmap, pagina, doc
        if dpi < 0:
            if vezes != 1:          # fora da trava do pdfium: reduzir não usa o pdfium
                im = _reduz(im, -dpi, max(1, round(im.height / vezes)))
            im = _reforca(im, figuras, g, nitidez)
        final = destino(n); tmp = final.with_name(final.name + '.tmp' + str(threading.get_ident()))
        if im.mode not in ('RGB', 'L'):
            im = im.convert('RGB')
        if fmt == 'jpg':
            im.convert('RGB').save(tmp, format='JPEG', quality=93, subsampling=0, optimize=True)          # 4:4:4: sem cor "borrada" em volta do texto
        else:
            im.save(tmp, format='PNG', compress_level=1)
        os.replace(tmp, final)


def _renderiza(pdf, de, ate, dpi, fmt, destino, baixa=False, lupa=0):
    """páginas de..ate -> imagens (pdfium em memória; se faltar, uma chamada do pdftoppm); destino(n) = Path final de cada página"""
    try:
        _renderiza_pdfium(pdf, de, ate, dpi, fmt, destino, lupa)
        return
    except Exception:
        pass          # sem pypdfium2 (ou PDF que ele não abre): segue com o pdftoppm
    exe = achar('pdftoppm') or 'pdftoppm'
    formato = ['-jpeg', '-jpegopt', 'quality=93,optimize=y'] if fmt == 'jpg' else ['-png']
    tmp = destino(de).parent / f'_lote_{os.getpid()}_{threading.get_ident()}_{de}'
    tamanho = ['-r', str(dpi)] if dpi > 0 else ['-scale-to-x', str(-dpi), '-scale-to-y', '-1']
    subprocess.run([exe] + tamanho + ['-f', str(de), '-l', str(ate)] + formato + [str(pdf), str(tmp)], check=True, capture_output=True, creationflags=SEM_JANELA | (outros_sistemas.PRIORIDADE_BAIXA if baixa else 0))          # em segundo plano: prioridade baixa, para não atrapalhar o que você está fazendo
    ext = '.jpg' if fmt == 'jpg' else '.png'
    for f in tmp.parent.glob(tmp.name + '-*' + ext):
        n = int(f.name[len(tmp.name) + 1:-len(ext)])
        os.replace(f, destino(n))


def espera_ocioso(minimo=0.9, limite=8.0):
    """o preparo em segundo plano espera o servidor ficar um instante sem pedidos de página (até `limite` segundos)"""
    ini = time.time()
    while time.time() - ini < limite and time.time() - _ULTIMO_PEDIDO[0] < minimo:
        time.sleep(0.15)


def prepara_pdf(achado):
    """em segundo plano: lê o SyncTeX e o texto do PDF; assim, ao localizar, já está pronto. As páginas não são desenhadas antes: a guia PDF pede cada uma
    na largura exata da tela, na hora (~0,1–0,3 s). (Antes todas eram desenhadas a 130 pontos por polegada, sem ninguém usar: disco, processador e espera.)"""
    if not achado:
        return
    origem, pdf, pasta_chave = achado
    chave = (str(pdf), pdf.stat().st_mtime)
    if chave in _PREPARADOS:
        return
    _PREPARADOS.add(chave)
    if len(_PREPARADOS) > 40:
        _PREPARADOS.pop()

    def silencioso(f, *a):
        try:
            f(*a)
        except Exception:
            pass

    def trabalho():
        espera_ocioso(0.4, 3.0)          # primeiro as páginas que você vê
        silencioso(indice_synctex, pdf)
        silencioso(palavras_pdf, pdf)
    threading.Thread(target=trabalho, daemon=True).start()


def pagina_png(achado, n, dpi, fmt='png', lupa=0):
    if not achado:
        return None
    origem, pdf, pasta_chave = achado
    pasta = DADOS / 'build' / pasta_chave
    pasta.mkdir(parents=True, exist_ok=True)
    _ULTIMA[pasta_chave] = n
    _ULTIMO_PEDIDO[0] = time.time()
    base = _base(pasta, n, dpi, origem, pdf, lupa)
    png = Path(str(base) + ('.jpg' if fmt == 'jpg' else '.png'))
    if not png.exists():
        # a página que você pediu vem primeiro: se o lote em segundo plano ainda não chegou nela, gera só esta página agora (o arquivo final entra por os.replace)
        trava = _trava((pasta_chave, dpi, fmt, lupa, (n - 1) // LOTE if fmt == 'png' else n, pdf.stat().st_mtime))
        livre = trava.acquire(blocking=False)
        try:
            if not png.exists():
                with _SEM_FRENTE:
                    _ULTIMO_PEDIDO[0] = time.time()
                    if not png.exists():
                        _renderiza(pdf, n, n, dpi, fmt, lambda k: Path(str(_base(pasta, k, dpi, origem, pdf, lupa)) + ('.jpg' if fmt == 'jpg' else '.png')), lupa=lupa)
        finally:
            if livre:
                trava.release()
        if dpi < 0 and png.exists():
            _poda_larguras(pasta, n, png)
    return png


def _versao():
    """o número fica só em app/sobre.json"""
    try:
        return str(json.loads((BASE / 'sobre.json').read_text(encoding='utf-8'))['versao']).split()[0]
    except Exception:
        return '?'


_refs = None


def busca_de_referencias():
    """o módulo refs.py do TexAnalyst (busca e download por título, DOI ou arXiv), ou None"""
    global _refs
    pasta = caminhos.texanalyst()
    if _refs is None and pasta and (pasta / 'app' / 'refs.py').is_file():
        import importlib.util
        spec = importlib.util.spec_from_file_location('ta_refs', pasta / 'app' / 'refs.py')
        _refs = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(_refs)
    return _refs


class H(BaseHTTPRequestHandler):
    server_version = 'WTeX/' + _versao()

    def log_message(self, *a):
        pass

    def _resp(self, codigo, corpo, tipo='application/json; charset=utf-8', cache=False):
        if isinstance(corpo, (dict, list)):
            corpo = json.dumps(corpo, ensure_ascii=False)
        if isinstance(corpo, str):
            corpo = corpo.encode('utf-8')
        self.send_response(codigo)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(corpo)))
        self.send_header('Cache-Control', 'private, max-age=86400' if cache else 'no-store')
        self.end_headers()
        self.wfile.write(corpo)

    def _arquivo(self, caminho, cache=False):
        caminho = Path(caminho)
        if not caminho.is_file():
            return self._resp(404, {'erro': 'não encontrado'})
        tipo = mimetypes.guess_type(str(caminho))[0] or 'application/octet-stream'
        if caminho.suffix in ('.mjs', '.js'):
            tipo = 'text/javascript'
        self._resp(200, caminho.read_bytes(), tipo, cache)

    def _corpo(self):
        n = int(self.headers.get('Content-Length') or 0)
        return json.loads(self.rfile.read(n).decode('utf-8')) if n else {}

    def do_GET(self):
        try:
            self._rota(self.command)
        except Exception as e:  # noqa: BLE001
            traceback.print_exc()
            self._resp(500, {'erro': f'{type(e).__name__}: {e}'})

    do_POST = do_PUT = do_DELETE = do_GET

    def _rota(self, met):
        u = urlparse(self.path)
        p = unquote(u.path)
        qs = {k: v[0] for k, v in parse_qs(u.query).items()}
        import guarda_local          # só a própria página do WTeX manda no servidor (um site aberto no navegador é recusado)
        if guarda_local.recusa(self, met, p):
            return
        if p.startswith('/api/wg/'):          # Wgeometry: simulações e pygame (pacote separável app/wgeo_py)
            import wgeo_py.servico as _wg
            try:
                n = int(self.headers.get('Content-Length') or 0)
                r = _wg.trata(self, met, p, qs, self.rfile.read(n) if n and met == 'POST' else b'')
            except Exception as e:
                traceback.print_exc()
                return self._resp(200, {'ok': False, 'erro': '%s: %s' % (type(e).__name__, e)})
            if r:
                return self._arquivo(r[1]) if r[0] == 'arquivo' else self._resp(r[0], r[1])
        if p.startswith('/api/algebra/'):          # Ferramentas > Álgebra: PARI/GP, Maxima e Giac (algebra.py)
            import algebra
            st, js = algebra.trata(met, p[len('/api/algebra/'):], self._corpo() if met == 'POST' else {})
            return self._resp(st, js)
        if p == '/algebra/giacwasm.js' and met == 'GET':          # o Giac baixado pela pessoa, para o worker do navegador
            import algebra
            arq = algebra.acha('giac')
            if not arq:
                return self._resp(404, {'erro': 'O Giac não está instalado.'})
            return self._resp(200, arq.read_bytes(), 'text/javascript; charset=utf-8')
        if p.startswith('/api/biblioteca/'):          # modo Biblioteca: o TexAnalyst dentro do WTeX (biblioteca.py)
            import biblioteca
            try:
                st, js = biblioteca.trata(met, p)
            except Exception as e:
                traceback.print_exc()
                st, js = 200, {'ok': False, 'erro': '%s: %s' % (type(e).__name__, e)}
            return self._resp(st, js)
        if p.startswith('/api/traducao/'):          # tradutor offline PT <-> EN (traducao.py, o mesmo do TexAnalyst)
            import traducao
            try:
                st, js = traducao.trata(met, p, self._corpo() if met == 'POST' else None)
            except Exception as e:
                traceback.print_exc()
                st, js = 200, {'ok': False, 'erro': '%s: %s' % (type(e).__name__, e)}
            return self._resp(st, js)
        if p.startswith('/api/gramatica/'):          # verificador de gramática: LanguageTool local (gramatica.py)
            import gramatica
            try:
                st, js = gramatica.trata(met, p, self._corpo() if met == 'POST' else None, qs)
            except Exception as e:
                traceback.print_exc()
                st, js = 200, {'ok': False, 'erro': '%s: %s' % (type(e).__name__, e)}
            return self._resp(st, js)
        if p == '/lr' or p.startswith('/lr/') or p.startswith('/api/lr/'):          # LRender (pacote separável app/lrender)
            import lrender.rotas as _lr
            if _lr.trata(self, met, p, qs):
                return
        if p.startswith('/editor/web') and met == 'GET':          # TikZ Editor baixado (tikz_motor.py), servido localmente
            import tikz_motor
            alvo = tikz_motor.caminho_de(p) if tikz_motor.instalado() else None
            if not alvo:
                return self._resp(404, {'erro': 'TikZ Editor não instalado'})
            return self._arquivo(alvo, cache=True)
        if p.startswith('/api/tikzmotor/') and met in ('GET', 'POST'):
            import tikz_motor
            acao = p[len('/api/tikzmotor/'):]
            if acao == 'baixar' and not tikz_motor.instalado() and not tikz_motor._estado['baixando']:
                threading.Thread(target=tikz_motor.instalar, daemon=True).start()
            elif acao == 'remover' and not tikz_motor._estado['baixando']:
                tikz_motor.remover()
            return self._resp(200, tikz_motor.estado())
        if not p.startswith('/api/'):
            rel = 'index.html' if p in ('', '/') else p.lstrip('/')
            alvo = (WEB / rel).resolve()
            if WEB.resolve() not in alvo.parents and alvo != WEB.resolve():
                return self._resp(403, {'erro': 'negado'})
            if not ESTADO['pronto']:          # andamento real da abertura: conta os arquivos da página já entregues (splash.py mostra a barra)
                if ESTADO['esperados'] is None and rel == 'index.html':
                    try:
                        txt = alvo.read_text(encoding='utf-8', errors='ignore')
                        ESTADO['esperados'] = {m.lstrip('/').split('?')[0] for m in re.findall(r'(?:src|href)="([^"#:]+\.(?:js|css|png|svg|json|woff2?))"', txt)} | {'index.html'}
                    except Exception:
                        ESTADO['esperados'] = set()
                if ESTADO['esperados'] is not None and rel in ESTADO['esperados']:
                    ESTADO['servidos'].add(rel)
            return self._arquivo(alvo)
        if p == '/api/sessao_exemplos' or p == '/api/sessao_exemplos/restaurar':          # sessão global de exemplos e modelos (abrir tudo de uma vez; restaurar os originais)
            import sessao_exemplos
            try:
                return self._resp(200, sessao_exemplos.restaura() if p.endswith('/restaurar') else sessao_exemplos.manifesto())
            except Exception as e:
                traceback.print_exc()
                return self._resp(200, {'ok': False, 'erro': '%s: %s' % (type(e).__name__, e)})
        if p == '/api/exemplo_animacao':          # exemplos que ficam abertos no formato Animação (beamer em Apresentação, projeto de vídeo no LRender)
            bm = RAIZ / 'exemplos' / 'modelos' / 'apresentacao_beamer.tex'
            return self._resp(200, {'beamer': str(bm) if bm.is_file() else '', 'projeto_lr': 'Exemplo'})
        if p == '/api/sobre/texto' and met == 'GET':          # abas Licença e Terceiros: só estes três arquivos, pelo nome fixo
            def _le(nome):
                return (RAIZ / nome).read_text(encoding='utf-8', errors='replace')
            try:
                if qs.get('qual') in ('licenca', ['licenca']):
                    return self._resp(200, {'ok': True, 'licenca': _le('LICENSE'), 'excecao': _le('LICENSE-EXCEPTION.md')})
                if qs.get('qual') in ('terceiros', ['terceiros']):
                    return self._resp(200, {'ok': True, 'terceiros': _le('THIRD_PARTY.md')})
                return self._resp(404, {'ok': False, 'erro': 'texto desconhecido'})
            except OSError as e:
                return self._resp(200, {'ok': False, 'erro': 'Não achei o arquivo: %s' % (e.filename or e)})
        if p == '/api/atualizacao' and met == 'POST':          # "Buscar atualização": só quando a pessoa clica
            import atualizacao
            try:
                info = json.loads((BASE / 'sobre.json').read_text(encoding='utf-8'))
            except Exception:
                info = {}
            return self._resp(200, atualizacao.verifica(info))
        if p == '/api/sobre':          # janela "Sobre" (clique no ícone do WTeX): sobre.json (editável) + o que a máquina tem
            info = {}
            try:
                info = json.loads((BASE / 'sobre.json').read_text(encoding='utf-8'))
            except Exception:
                pass
            try:
                dist = distribuicao_tex()
            except Exception:
                dist = None
            try:
                import biblioteca as _bib
                ta = _bib.pasta_texanalyst()
            except Exception:
                ta = None
            info.update({'python': sys.version.split()[0], 'sistema': sys.platform, 'latex': (dist or {}).get('tipo') or '', 'dados': str(DADOS), 'porta': PORTA, 'texanalyst': bool(ta), 'pasta': str(RAIZ)})
            return self._resp(200, info)
        if p == '/api/pronto':          # a página avisa que terminou de montar a janela; ?reset=1 (nova janela com o programa já rodando) volta a esperar; ?p=0.8 = etapa da montagem (0–1)
            if 'p' in qs:
                try:
                    ESTADO['pag'] = max(ESTADO['pag'], min(1.0, float(qs['p'])))
                except ValueError:
                    pass
                return self._resp(200, {'ok': True})
            ESTADO['pronto'] = 'reset' not in qs
            if 'reset' in qs:
                ESTADO['ping_ini'] = time.time()          # a janela nova ganha a sua própria espera de segurança
                ESTADO['servidos'] = set()
                ESTADO['pag'] = 0.0
            return self._resp(200, {'ok': True})
        if p == '/api/splash':          # a abertura (splash.py) fecha quando a janela do programa já está montada (ou, sem o aviso da página, 10 s depois do 1º contato)
            agora_ = time.time(); pronto_ = ESTADO['pronto'] or bool(ESTADO['ping_ini'] and agora_ - ESTADO['ping_ini'] > 10)
            esp = ESTADO['esperados']
            if pronto_:
                prog = 1.0
            elif esp:          # 10% servidor no ar + 15% index + até 60% pelos arquivos entregues; as etapas da página levam de 75% a 95%
                prog = 0.10 + 0.65 * (len(ESTADO['servidos']) / float(len(esp)))
                prog = max(prog, 0.75 + 0.20 * ESTADO['pag'] if ESTADO['pag'] > 0 else 0.0)
            else:
                prog = 0.10
            return self._resp(200, {'pronto': bool(pronto_), 'prog': round(min(prog, 1.0), 3)})
        if p == '/api/pedidos':          # arquivos abertos pelo Explorador com o WTeX já no ar (abrir_pedido.py)
            if met == 'POST':
                return self._resp(200, abrir_pedido.recebe(self._corpo().get('caminhos') or []))
            return self._resp(200, abrir_pedido.retira())
        if p == '/api/ping':
            ESTADO['ping'] = time.time()
            if not ESTADO['ping_ini']:
                ESTADO['ping_ini'] = ESTADO['ping']
            ESTADO['fechando'] = 0.0
            return self._resp(200, {'ok': True})
        if p == '/api/tema' and met == 'POST':          # lembra auto/claro/escuro para a abertura de carregamento (splash.py)
            corpo = self._corpo()
            t = (corpo.get('tema') or 'auto')
            try:
                (DADOS / 'tema.txt').write_text(t if t in ('auto', 'claro', 'escuro') else 'auto', encoding='utf-8')
                cores = corpo.get('cores')          # tema personalizado: a abertura usa estas cores
                if isinstance(cores, dict) and all(re.fullmatch(r'#[0-9a-fA-F]{6}', str(cores.get(k, ''))) for k in ('fundo', 'tinta', 'trilho', 'destaque')):
                    (DADOS / 'tema_cores.json').write_text(json.dumps({k: cores[k] for k in ('fundo', 'tinta', 'trilho', 'destaque')}), encoding='utf-8')
                else:
                    (DADOS / 'tema_cores.json').unlink(missing_ok=True)
            except OSError:
                pass
            return self._resp(200, {'ok': True})
        if p == '/api/fechando' and met == 'POST':
            ESTADO['fechando'] = time.time() + 8
            return self._resp(200, {'ok': True})
        if p == '/api/janela/trocar' and met == 'POST':          # menu ☰ > Janela sem a barra do Windows: abre a outra janela; a página atual se fecha depois
            sem = bool(self._corpo().get('sem'))
            ESTADO['trocando'] = time.time() + 45                 # o servidor não pode sair enquanto uma janela troca pela outra
            url = f"http://localhost:{self.server.server_address[1]}/"
            ok = abrir_janela(url, sem)
            if sem and not ok:
                ESTADO['trocando'] = 0.0
                return self._resp(200, {'ok': False, 'erro': 'As bibliotecas da janela sem moldura não estão instaladas (pasta app/libs).'})
            return self._resp(200, {'ok': True})
        if p == '/api/config':
            arq = DADOS / 'config.json'
            if met == 'POST':
                tmp = arq.with_name('config.json.tmp')
                tmp.write_text(json.dumps({'chaves': self._corpo().get('chaves', {})}, ensure_ascii=False), encoding='utf-8')
                os.replace(tmp, arq)
                return self._resp(200, {'ok': True})
            try:
                return self._resp(200, json.loads(arq.read_text(encoding='utf-8')))
            except Exception:
                return self._resp(200, {'chaves': {}})
        if p == '/api/inicial':
            return self._resp(200, {'caminho': str(EXEMPLO), 'recentes': recentes()})
        if p == '/api/recentes':
            return self._resp(200, recentes())
        if p == '/api/dialogo' and met == 'POST':
            b = self._corpo()
            saida = dialogo(bool(b.get('salvar')), b.get('pasta'), b.get('nome'), b.get('tipo', 'tex'))
            lista = [l.strip() for l in saida.splitlines() if l.strip()]          # "Abrir" aceita vários arquivos de uma vez
            return self._resp(200, {'caminho': lista[0] if lista else None, 'caminhos': lista})
        # ---- motores de OCR de fórmulas: lista, escolha, download (em segundo plano) e remoção (ocr_motores)
        if p == '/api/ocr/motores' and met == 'GET':
            import ocr_motores
            return self._resp(200, ocr_motores.lista())
        if p == '/api/ocr/motor' and met == 'POST':
            import ocr_motores
            try:
                ocr_motores.escolher(self._corpo().get('id', 'auto'))
            except ValueError as e:
                return self._resp(400, {'erro': str(e)})
            return self._resp(200, ocr_motores.lista())
        if p == '/api/ocr/baixar' and met == 'POST':
            import ocr_motores
            i = self._corpo().get('id')
            if i not in ocr_motores.MOTORES or ocr_motores.MOTORES[i].get('incluido'):
                return self._resp(400, {'erro': 'motor inválido'})
            if ocr_motores.instalado(i) or ocr_motores._estado.get(i, {}).get('baixando'):
                return self._resp(200, ocr_motores.lista())
            ocr_motores._estado.setdefault(i, {}).update(msg='na fila…', pct=0.0, erro='')

            def _baixa(i=i):
                try:
                    ocr_motores.baixar(i)
                except Exception:
                    traceback.print_exc()
            threading.Thread(target=_baixa, daemon=True).start()
            return self._resp(200, ocr_motores.lista())
        if p == '/api/ocr/remover' and met == 'POST':
            import ocr_motores
            i = self._corpo().get('id')
            if i not in ocr_motores.MOTORES:
                return self._resp(400, {'erro': 'motor inválido'})
            ocr_motores.remover(i)
            return self._resp(200, ocr_motores.lista())
        if p.startswith('/api/video/'):          # vídeo a partir de slides (video.py)
            import video
            acao = p[len('/api/video/'):]
            try:
                if acao == 'imagem' and met == 'GET':
                    pasta = video.pasta_do(qs.get('caminho', ''))
                    nome = ('t%03d.png' if qs.get('t') else 'p%03d.png') % int(qs.get('n', 1))
                    return self._arquivo(pasta / 'slides' / nome)
                if acao == 'audio' and met == 'GET':
                    arq = Path(qs.get('arq', '')).resolve()
                    if video.DADOS.resolve() not in arq.parents or arq.suffix != '.wav':
                        return self._resp(403, {'erro': 'negado'})
                    return self._arquivo(arq)
                b = self._corpo() if met == 'POST' else {}
                if acao == 'estado':
                    r = dict(video.motores(), progresso=dict(video._estado))
                    if b.get('caminho') or qs.get('caminho'):
                        r['projeto'] = video.carrega_projeto(b.get('caminho') or qs.get('caminho'))
                elif acao == 'vozes':
                    import voz_motor
                    r = voz_motor.catalogo()
                elif acao == 'vozes-instalar':
                    import voz_motor
                    voz_motor.instalar(b.get('item') or ''); r = {'ok': True, 'jobs': {k: dict(v) for k, v in voz_motor._jobs.items()}}
                elif acao == 'vozes-remover':
                    import voz_motor
                    voz_motor.remover(b.get('item') or ''); r = {'ok': True}
                elif acao == 'vozes-jobs':
                    import voz_motor
                    r = {'jobs': {k: dict(v) for k, v in voz_motor._jobs.items()}}
                elif acao == 'config':
                    video.salva_config(b); r = dict(video.motores(), progresso=dict(video._estado))
                elif acao == 'preparar':
                    r = {'ok': True, 'projeto': video.prepara(b.get('caminho') or '', b.get('texto') if b.get('texto') else None, distribuicao_tex(), bool(b.get('handout', True)), int(b.get('largura') or 1920))}
                elif acao == 'projeto':
                    video.salva_projeto(b.get('caminho') or '', b.get('projeto') or {}); r = {'ok': True}
                elif acao == 'voz':
                    cfg = b.get('config') or {}
                    out = video.sintetiza_lote([{'texto': b.get('texto') or '', 'voz': cfg.get('voz') or None, 'vel': cfg.get('vel')}], cfg.get('motor', 'windows'), video.pasta_do(b.get('caminho') or '') / 'audio')[0]
                    r = {'ok': 'erro' not in out, 'erro': out.get('erro'), 'dur': out.get('dur'), 'url': '/api/video/audio?arq=' + quote(out.get('arquivo', ''))}
                elif acao == 'gravacao':          # áudio gravado no microfone para um slide (base64 do navegador)
                    nome, dur = video.salva_gravacao(b.get('caminho') or '', int(b.get('pagina') or 1), base64.b64decode(b.get('dados') or ''), b.get('ext') or 'webm')
                    r = {'ok': True, 'audio': nome, 'dur': dur}
                elif acao == 'gravacao-continua':
                    nome, dur = video.salva_gravacao_continua(b.get('caminho') or '', base64.b64decode(b.get('dados') or ''), b.get('ext') or 'webm')
                    r = {'ok': True, 'arquivo': nome, 'dur': dur}
                elif acao == 'gravacao-ouvir':          # URL para tocar a gravação de um slide
                    arq = (video.pasta_do(b.get('caminho') or '') / (b.get('audio') or '')).resolve()
                    r = {'ok': arq.is_file(), 'url': '/api/video/audio?arq=' + quote(str(arq))}
                elif acao == 'render':
                    if video._estado['ativo']:
                        r = {'ok': False, 'erro': 'Já há um vídeo sendo gerado.'}
                    else:
                        threading.Thread(target=video.renderiza_video, args=(b.get('caminho') or '', b.get('projeto') or {}), daemon=True).start(); r = {'ok': True}
                elif acao == 'progresso':
                    r = dict(video._estado)
                elif acao == 'abrir':
                    alvo = Path(video._estado.get('saida') or '')
                    if alvo.is_file():
                        outros_sistemas.abre_no_sistema(alvo.parent if b.get('pasta') else alvo)
                    r = {'ok': alvo.is_file()}
                else:
                    return self._resp(404, {'erro': 'ação desconhecida'})
            except Exception as e:
                traceback.print_exc()
                return self._resp(200, {'ok': False, 'erro': str(e)})
            return self._resp(200, r)
        if p.startswith('/api/tikz/') and met == 'POST':          # desenho TikZ e matplotlib (tikz.py)
            b = self._corpo()
            try:
                import tikz
                acao = p[len('/api/tikz/'):]
                if acao == 'compilar':
                    r = tikz.compila(b.get('codigo') or '', b.get('preambulo') or '', b.get('pacotes') or [], b.get('bibliotecas') or [], distribuicao_tex(), DADOS, int(b.get('dpi') or 160), achar('pdftoppm'), b.get('arquivos') or None)
                elif acao == 'bloco':          # prévia de um tikzpicture no modo Visual (preâmbulo do próprio documento)
                    cam = b.get('caminho') or ''
                    r = tikz.compila_bloco(b.get('codigo') or '', b.get('pre') or '', str(Path(cam).parent) if cam else '', distribuicao_tex(), DADOS, int(b.get('dpi') or 192), achar('pdftoppm'))
                elif acao == 'matplotlib':
                    r = tikz.roda_matplotlib(b.get('codigo') or '', DADOS)
                elif acao == 'salvar':
                    orig = Path(b.get('pdf') or '').resolve()
                    if not any(str(orig).startswith(str((DADOS / d).resolve())) for d in ('tikz', 'mpl')) or not orig.is_file():
                        return self._resp(400, {'ok': False, 'erro': 'figura inválida'})
                    r = tikz.salva_figura(orig, b.get('caminho') or '', b.get('nome') or 'figura', b.get('formato') or 'pdf', b.get('png'))
                else:
                    return self._resp(404, {'erro': 'ação desconhecida'})
            except Exception as e:
                traceback.print_exc()
                return self._resp(200, {'ok': False, 'erro': 'Erro: ' + str(e)})
            return self._resp(200, r)
        if p == '/api/modelos/lista' and met == 'GET':          # modelos de teses de instituições (modelos_inst.py)
            import modelos_inst
            return self._resp(200, {'modelos': modelos_inst.lista()})
        if p == '/api/modelos/pagina' and met == 'POST':          # abre no navegador só endereços que constam do catálogo
            import modelos_inst
            u = self._corpo().get('url') or ''
            ok = any(u in (m.get('pagina'), m.get('norma'), (m.get('fonte') or {}).get('url')) for m in modelos_inst.lista())
            if ok:
                webbrowser.open(u)
            return self._resp(200 if ok else 400, {'ok': ok})
        if p == '/api/modelos/criar' and met == 'POST':
            import modelos_inst
            b = self._corpo()
            try:
                return self._resp(200, dict(ok=True, **modelos_inst.cria(b.get('id'), b.get('pasta'))))
            except Exception as e:
                return self._resp(200, {'ok': False, 'erro': str(e)})
        if p.startswith(('/api/ia/', '/api/wlean/')):          # chaves de API: só a própria página do WTeX fala com estas rotas
            import ia_provedores
            if not ia_provedores.pedido_do_proprio_wtex(self.headers, self.server.server_address[1]):
                return self._resp(403, {'ok': False, 'erro': 'Pedido recusado: não veio da página do WTeX.'})
        if p == '/api/dicionario' and met == 'GET':          # lista de palavras de um idioma do corretor (dicionarios.py)
            import dicionarios
            arq = dicionarios.caminho(qs.get('idioma', ''))
            return self._resp(200, arq.read_bytes(), 'text/plain; charset=utf-8', True) if arq else self._resp(404, {'erro': 'dicionário não instalado'})
        if p.startswith('/api/dicionarios/'):
            import dicionarios
            acao = p[len('/api/dicionarios/'):]
            if acao == 'estado' and met == 'GET':
                return self._resp(200, dicionarios.estado())
            if acao in ('baixar', 'remover') and met == 'POST':
                idioma = (self._corpo() or {}).get('idioma', '')
                return self._resp(200, dicionarios.baixa(idioma) if acao == 'baixar' else dicionarios.remove(idioma))
            return self._resp(404, {'erro': 'não encontrado'})
        if p.startswith('/api/ia/') and met == 'POST':          # IA do texto: API ou modelo local (ia_texto.py)
            b = self._corpo()
            try:
                import ia_texto
                return self._resp(200, ia_texto.trata(p[len('/api/ia/'):], b))
            except Exception as e:
                traceback.print_exc()
                return self._resp(200, {'ok': False, 'erro': 'IA: %s: %s' % (type(e).__name__, e)})
        if p.startswith('/api/wlean/') and met == 'POST':          # WLean: dossiê de revisão + Lean (wlean.py, dossie.py)
            b = self._corpo()
            try:
                import wlean
                return self._resp(200, wlean.trata(p[len('/api/wlean/'):], b, raiz_do_texto))
            except Exception as e:
                return self._resp(200, {'ok': False, 'erro': 'WLean: ' + str(e)})
        if p.startswith('/api/ferr/') and met == 'POST':          # ferramentas em Python (ferramentas.py): revisar, calcular, gráfico, tabela, BibTeX
            b = self._corpo()
            try:
                import ferramentas as F
                acao = p[len('/api/ferr/'):]
                if acao == 'revisar':
                    import ferr_extra
                    r = ferr_extra.revisar_projeto(b.get('texto') or '', b.get('caminho') or None, raiz_do_texto)
                elif acao == 'log':
                    import ferr_extra
                    lg = ferr_extra.log_do_documento(b.get('caminho') or '', raiz_do_arquivo)
                    r = ferr_extra.analisa_log(lg.read_text(encoding='utf-8', errors='replace')) if lg else {'ok': False, 'erro': 'Ainda não há log: compile o documento primeiro.'}
                    if lg:
                        r['arquivo_log'] = str(lg)
                elif acao == 'artigo-beamer':
                    import conversao
                    try:
                        r = dict(ok=True, **conversao.converte(b.get('texto') or '', b.get('direcao') or None, b.get('opcoes') or {}))
                    except ValueError as e:
                        r = {'ok': False, 'erro': str(e)}
                elif acao == 'pandoc-estado':
                    import ferr_extra
                    r = ferr_extra.pandoc_estado()
                elif acao == 'pandoc-instalar':
                    import ferr_extra
                    if not ferr_extra._INSTALA['baixando'] and not ferr_extra.acha_pandoc():
                        threading.Thread(target=ferr_extra.instala_pandoc, daemon=True).start()
                    r = ferr_extra.pandoc_estado()
                elif acao == 'converter':
                    import ferr_extra
                    r = ferr_extra.converte(b.get('caminho') or '', b.get('formato') or 'docx', None, b.get('bib') or None)
                elif acao == 'importar':          # .docx/.odt/.md/.html/.txt/.pdf -> .tex, sem pandoc (importa_docs.py)
                    import importa_docs
                    r = importa_docs.importa(b.get('origem') or '', b.get('opcoes') or {}, b.get('pasta') or None, b.get('nome') or None)
                elif acao == 'exportar-simples':          # .tex -> .md / .txt, sem pandoc
                    import importa_docs
                    r = importa_docs.exporta_simples(b.get('caminho') or '', b.get('formato') or 'md', b.get('texto'))
                elif acao == 'projeto':
                    r = F.projeto(b.get('caminho') or '', b.get('texto'))
                elif acao == 'calcular':
                    r = F.calcular(b.get('tex') or '', b.get('op') or 'simplificar', b.get('variavel') or None, b.get('texto') or '', b.get('a'), b.get('b'), b.get('ordem'), b.get('ponto'), bool(b.get('passos')))
                elif acao == 'grafico':
                    cam = b.get('caminho') or ''
                    pasta = (Path(cam).parent / 'figuras') if (b.get('salvar') and cam and Path(cam).parent.is_dir()) else None
                    if b.get('salvar') and not pasta:
                        return self._resp(200, {'ok': False, 'erro': 'Salve o documento antes: a figura vai para a pasta “figuras” ao lado do .tex.'})
                    r = F.grafico([x for x in (b.get('exprs') or []) if str(x).strip()], b.get('variavel') or 'x', b.get('a', -5), b.get('b', 5), b.get('texto') or '', b.get('titulo') or '',
                                  None, None, bool(b.get('grade', True)), pasta, b.get('nome') or 'grafico', None, b.get('ylim'))
                elif acao == 'tabela':
                    r = F.tabela_de_dados(b.get('conteudo') or '', b.get('nome') or 'dados.csv', bool(b.get('cabecalho', True)), b.get('legenda') or '', b.get('rotulo') or '', bool(b.get('decimal_ponto')), b.get('xlsx_base64'), b.get('folha'))
                elif acao == 'bib':
                    ent = (b.get('entrada') or '').strip()
                    r = F.bib_de_arxiv(ent) if re.search(r'arxiv|^\d{4}\.\d{4,5}|^[a-z\-]+/\d{7}', ent, re.I) else F.bib_de_doi(ent)
                elif acao in ('ref-buscar', 'ref-baixar', 'ref-google'):          # o mesmo buscador de referências do TexAnalyst
                    refs = busca_de_referencias()
                    if refs is None:
                        r = {'ok': False, 'erro': 'O TexAnalyst não está instalado junto: a busca de referências vem dele.'}
                    elif acao == 'ref-google':
                        r = {'ok': True, 'url': refs.abre_google(' '.join(str(b.get('q') or '').split())[:500])}
                    elif acao == 'ref-buscar':
                        itens, avisos = refs.buscar(b.get('q') or '')
                        r = {'ok': True, 'itens': [{k: v for k, v in x.items() if k != 'pdfs'} for x in itens], 'avisos': avisos}
                    else:
                        doc = Path(b.get('caminho') or '')
                        if not doc.is_file():
                            r = {'ok': False, 'erro': 'Salve o documento antes: o PDF vai para a pasta "Referências" ao lado dele.'}
                        else:
                            try:
                                arq, achado = refs.baixar(b.get('chave') or '', doc.parent / 'Referências')
                                r = {'ok': True, 'baixado': bool(arq), 'arquivo': arq.name if arq else '', 'doi': achado.get('doi', ''), 'arxiv': achado.get('arxiv', '')}
                            except ValueError as e:
                                r = {'ok': False, 'erro': str(e)}
                elif acao == 'bib-anexar':
                    r = F.anexa_bib(b.get('caminho') or '', b.get('bib') or '', b.get('arquivo') or None)
                else:
                    return self._resp(404, {'erro': 'ferramenta desconhecida'})
            except ImportError as e:
                return self._resp(200, {'ok': False, 'erro': 'Falta uma biblioteca neste Python: ' + str(e)})
            except Exception as e:
                traceback.print_exc()
                return self._resp(200, {'ok': False, 'erro': 'Erro na ferramenta: ' + str(e)})
            return self._resp(200, r)
        if p == '/api/conferir' and met == 'POST':          # confere as contas das equações com o SymPy (conferir.py)
            b = self._corpo()
            try:
                import conferir
                r = conferir.conferir(b.get('texto') or '', b.get('de'), b.get('ate'), inline=bool(b.get('inline', True)), dominio=b.get('dominio') or None)
            except ImportError as e:
                return self._resp(200, {'erro': 'Falta o SymPy neste Python (pip install sympy): ' + str(e)})
            except Exception as e:
                traceback.print_exc()
                return self._resp(200, {'erro': 'Erro ao conferir: ' + str(e)})
            return self._resp(200, r)
        if p == '/api/ocr/estado':
            try:
                import ocr_pdf
                return self._resp(200, ocr_pdf.estado())
            except Exception as e:
                return self._resp(200, {'camada': False, 'formula': False, 'erro': str(e)})
        if p == '/api/ocr/regiao' and met == 'POST':          # ?caminho=… ou ?arq=… (o mesmo do PDF mostrado); corpo: pagina, box (frações da página), modo
            b = self._corpo(); achado = pdf_de(qs)
            if not achado:
                return self._resp(404, {'erro': 'sem PDF'})
            try:
                import ocr_pdf
                r = ocr_pdf.ler_regiao(achado[1], int(b.get('pagina') or 1), [float(x) for x in b['box']], b.get('modo') or 'auto', _ps_rapido)
            except Exception as e:
                traceback.print_exc()
                return self._resp(200, {'ok': False, 'erro': str(e)})
            return self._resp(200, dict(r, ok=True))
        if p == '/api/ocr/documento' and met == 'POST':
            achado = pdf_de(qs)
            if not achado:
                return self._resp(404, {'erro': 'sem PDF'})
            jid = uuid.uuid4().hex[:10]
            _OCR_JOBS[jid] = {'feito': 0, 'total': conta_paginas(achado[1]) or 0, 'pronto': False, 'cancelar': False, 'erro': '', 'tex': '', 'nome': achado[1].stem}
            threading.Thread(target=_ocr_documento, args=(jid, achado[1]), daemon=True).start()
            return self._resp(200, {'id': jid, 'total': _OCR_JOBS[jid]['total']})
        if p == '/api/ocr/progresso':
            j = _OCR_JOBS.get(qs.get('id', ''))
            if not j:
                return self._resp(404, {'erro': 'tarefa não encontrada'})
            r = {k: j[k] for k in ('feito', 'total', 'pronto', 'erro', 'nome')}
            if j['pronto']:
                r['tex'] = j['tex']
            return self._resp(200, r)
        if p == '/api/ocr/cancelar' and met == 'POST':
            j = _OCR_JOBS.get(self._corpo().get('id', ''))
            if j:
                j['cancelar'] = True
            return self._resp(200, {'ok': True})
        if p == '/api/sessao':          # sessão = JSON com os arquivos abertos (.wtexsessao), gravado onde a pessoa escolher
            if met == 'POST':
                b = self._corpo(); destino = Path(b.get('destino') or '')
                if destino.suffix.lower() != '.wtexsessao' or not destino.parent.is_dir():
                    return self._resp(400, {'erro': 'destino inválido (use a extensão .wtexsessao em uma pasta existente)'})
                tmp = destino.with_name(destino.name + '.tmp')
                tmp.write_text(json.dumps(b.get('dados') or {}, ensure_ascii=False, indent=1), encoding='utf-8')
                os.replace(tmp, destino)
                return self._resp(200, {'ok': True, 'caminho': str(destino)})
            cam = Path(qs.get('caminho', ''))
            if cam.suffix.lower() != '.wtexsessao' or not cam.is_file():
                return self._resp(404, {'erro': 'sessão não encontrada'})
            try:
                dados = json.loads(cam.read_text(encoding='utf-8-sig'))
            except ValueError:
                return self._resp(400, {'erro': 'arquivo de sessão inválido'})
            ex = lambda c: bool(c) and Path(c).exists()
            dados['faltando'] = [c for c in list(dados.get('docs') or []) + list(dados.get('pdfs') or []) if not ex(c)]
            return self._resp(200, dados)
        if p == '/api/grafico/arquivo':          # arquivos de trabalho do formato Gráfico (.wgeo, .tikz, .py): ler e gravar
            EXT_GRAFICO = ('.wgeo', '.wfun', '.w3d', '.wd3', '.wscn', '.wsim', '.tikz', '.py')
            if met == 'GET':
                a = Path(qs.get('caminho', ''))
                if a.suffix.lower() not in EXT_GRAFICO or not a.is_file():
                    return self._resp(404, {'erro': 'arquivo não encontrado ou tipo não permitido'})
                return self._resp(200, {'texto': a.read_text(encoding='utf-8', errors='replace'), 'mtime': a.stat().st_mtime})
            if met == 'POST':
                b = self._corpo(); a = Path(b.get('caminho') or '')
                if a.suffix.lower() not in EXT_GRAFICO or not a.parent.is_dir():
                    return self._resp(400, {'erro': 'caminho inválido (use .wgeo, .tikz ou .py)'})
                a.write_bytes((b.get('texto') or '').encode('utf-8'))
                return self._resp(200, {'ok': True, 'mtime': a.stat().st_mtime})
        if p == '/api/pasta' and met == 'GET':
            cam = qs.get('caminho', '')
            if not cam or not Path(cam).is_dir():
                return self._resp(404, {'erro': 'pasta não encontrada: ' + cam})
            try:
                return self._resp(200, lista_pasta(cam, qs.get('todos') == '1'))
            except OSError as e:
                return self._resp(403, {'erro': str(e)})
        if p == '/api/resolver' and met == 'POST':          # arquivo citado no .tex -> caminho completo (ou None)
            b = self._corpo()
            r = resolve_chamada(b.get('caminho') or '', b.get('nome') or '', b.get('tipo') or 'tex', [str(x) for x in (b.get('pastas') or [])][:8])
            return self._resp(200, {'caminho': str(r) if r else None})
        if p == '/api/abrir-externo' and met == 'POST':     # abre no programa padrão do Windows (imagem, PDF, .bib…): só os tipos de EXT_ABRIR
            alvo = Path(self._corpo().get('caminho') or '')
            if not alvo.is_file() or alvo.suffix.lower() not in EXT_ABRIR:
                return self._resp(400, {'erro': 'arquivo não encontrado ou tipo não permitido'})
            outros_sistemas.abre_no_sistema(alvo)
            return self._resp(200, {'ok': True})
        if p == '/api/documentacao' and met == 'POST':
            return self._resp(200, abre_documentacao(self._corpo().get('pacote') or ''))
        if p == '/api/localizar' and met == 'POST':
            b = self._corpo()
            return self._resp(200, {'caminhos': localizar_arquivos(b.get('arquivos') or [], b.get('pastas') or [])})
        if p == '/api/pdf/enviar' and met == 'POST':          # corpo = bytes do PDF solto (original não localizado)
            n = int(self.headers.get('Content-Length') or 0)
            if not n or n > 300_000_000:
                return self._resp(400, {'erro': 'PDF inválido ou grande demais (máx. 300 MB)'})
            return self._resp(200, {'caminho': guarda_pdf_enviado(qs.get('nome', 'arquivo.pdf'), self.rfile.read(n))})
        if p == '/api/imagem':
            if met == 'POST':                                  # corpo = bytes da imagem; caminho do .tex e nome na URL
                n = int(self.headers.get('Content-Length') or 0)
                if not qs.get('caminho') or not n or n > 60_000_000:
                    return self._resp(400, {'erro': 'imagem inválida ou grande demais (máx. 60 MB)'})
                rel = guarda_imagem(qs['caminho'], qs.get('nome', 'imagem.png'), self.rfile.read(n))
                return self._resp(200, {'ok': True, 'relativo': rel})
            if qs.get('png') and qs.get('caminho') and qs.get('arquivo'):          # figura em PDF: a 1ª página como PNG (para o Visual mostrar)
                pdfp = Path(os.path.normpath(str(Path(qs['caminho']).parent / qs['arquivo'])))
                if pdfp.suffix.lower() != '.pdf':
                    pdfp = Path(str(pdfp) + '.pdf')
                if not pdfp.is_file():
                    return self._resp(404, {'erro': 'pdf não encontrado'})
                try:
                    import fitz
                    chave_pdf = hashlib.sha1((str(pdfp) + str(pdfp.stat().st_mtime)).encode('utf-8')).hexdigest()[:20]
                    alvo = DADOS / 'previas_pdf' / (chave_pdf + '.png')
                    if not alvo.exists():
                        alvo.parent.mkdir(parents=True, exist_ok=True)
                        fitz.open(str(pdfp))[0].get_pixmap(dpi=144, alpha=False).save(str(alvo))
                    return self._arquivo(alvo)
                except Exception as e:
                    return self._resp(500, {'erro': 'não consegui abrir o PDF: %s' % e})
            img = achar_imagem(qs.get('caminho', ''), qs.get('arquivo', ''))
            if qs.get('existe'):          # só confere se a figura está ao lado do .tex (o Visual avisa quando falta)
                return self._resp(200, {'existe': bool(img or resolve_chamada(qs.get('caminho', ''), qs.get('arquivo', ''), 'imagem'))})          # PDF/EPS e nome sem extensão também contam
            return self._arquivo(img) if img else self._resp(404, {'erro': 'imagem não encontrada'})
        if p == '/api/exportar-html' and met == 'POST':
            b = self._corpo()
            destino = Path(b['destino'])
            destino.write_text(html_exportado(b.get('titulo', ''), b['corpo'], bool(b.get('colorir'))), encoding='utf-8')
            return self._resp(200, {'ok': True, 'caminho': str(destino), 'bytes': destino.stat().st_size})
        if p == '/api/arquivo' and met == 'GET':
            cam = qs.get('caminho', '')
            if not cam or not Path(cam).is_file():
                return self._resp(404, {'erro': 'arquivo não encontrado: ' + cam})
            arq = Path(cam)
            if arq.stat().st_size > 8_000_000:
                return self._resp(413, {'erro': 'arquivo grande demais para abrir como texto (máx. 8 MB)'})
            with open(arq, 'rb') as f:
                if b'\x00' in f.read(8192):
                    return self._resp(415, {'erro': 'este arquivo é binário: não dá para abrir como texto'})
            texto, enc, bom = ler_texto(cam)
            recentes(cam)
            return self._resp(200, {'caminho': cam, 'texto': texto, 'enc': enc, 'bom': bom, 'mtime': Path(cam).stat().st_mtime})
        if p == '/api/salvar' and met == 'POST':
            b = self._corpo()
            cam = b['caminho']
            arq = Path(cam)
            if arq.exists() and not b.get('forcar') and b.get('mtime') and abs(arq.stat().st_mtime - float(b['mtime'])) > 1.5:
                return self._resp(409, {'erro': 'O arquivo foi alterado fora do WTeX desde que foi aberto.'})
            guarda_backup(cam, bool(b.get('auto')))
            dados = b['texto'].encode('utf-8' if b.get('enc', 'utf-8') == 'utf-8' else 'cp1252', 'replace')
            if b.get('bom'):
                dados = b'\xef\xbb\xbf' + dados
            tmp = arq.with_name(arq.name + '.wtex-tmp')
            tmp.write_bytes(dados)
            os.replace(tmp, arq)
            (DADOS / 'rascunhos' / (chave(cam) + '.tex')).unlink(missing_ok=True)
            recentes(cam)
            return self._resp(200, {'ok': True, 'mtime': arq.stat().st_mtime})
        if p == '/api/rascunho':
            cam = (qs.get('caminho') if met == 'GET' else self._corpo().get('caminho')) or ''
            arq = DADOS / 'rascunhos' / (chave(cam) + '.tex')
            if met == 'POST':
                arq.write_bytes(self._corpo()['texto'].encode('utf-8'))
                return self._resp(200, {'ok': True})
            if met == 'DELETE':
                arq.unlink(missing_ok=True)
                return self._resp(200, {'ok': True})
            if arq.exists():
                return self._resp(200, {'texto': arq.read_bytes().decode('utf-8', 'replace').replace('\r\r\n', '\r\n'), 'mtime': arq.stat().st_mtime})
            return self._resp(200, {'texto': None})
        if p == '/api/instalar-pacotes' and met == 'POST':          # só depois que a pessoa autorizou na tela
            return self._resp(200, instala_pacotes(self._corpo().get('pacotes') or []))
        if p == '/api/compilar' and met == 'POST':
            b = self._corpo()
            r = compilar(b.get('caminho') or '', b['texto'])
            if r.get('ok'):
                prepara_pdf(pdf_de({'caminho': b.get('caminho') or ''}))          # as páginas já vão sendo preparadas
            return self._resp(200, r)
        m = re.fullmatch(r'/api/pdf/pagina/(\d+)\.(png|jpg)', p)
        if m:
            if qs.get('w'):          # largura exata em pixels (a guia PDF pede o que vai mostrar, ponto por ponto)
                resolucao = -max(200, min(5000, int(qs['w'])))
            else:
                resolucao = max(60, min(400, int(qs.get('dpi', '130'))))
            png = pagina_png(pdf_de(qs), int(m.group(1)), resolucao, m.group(2), {'1': 1, '2': 2}.get(qs.get('lupa') or '', RAPIDA if qs.get('r') and qs.get('w') else 0))
            return self._arquivo(png, True) if png else self._resp(404, {'erro': 'ainda não compilado'})
        if p == '/api/pdf/info':
            achado = pdf_de(qs)
            if not achado:
                return self._resp(200, {'existe': False})
            paginas = conta_paginas(achado[1])
            prepara_pdf(achado)
            return self._resp(200, {'existe': True, 'origem': achado[0], 'mtime': achado[1].stat().st_mtime, 'paginas': paginas})
        if p == '/api/pdf/fotos':
            try:
                return self._resp(200, {'fotos': fotos_da_pagina(pdf_de(qs), int(qs.get('n') or 0))})
            except Exception as e:
                return self._resp(200, {'fotos': [], 'erro': str(e)})
        if p == '/api/pdf/links':
            achado = pdf_de(qs)
            if not achado:
                return self._resp(200, {'links': []})
            try:
                lista = links_pdf(achado[1])
            except Exception as e:
                return self._resp(200, {'links': [], 'erro': str(e)})
            return self._resp(200, {'links': lista or [], 'sem_leitor': lista is None})
        if p == '/api/abrir-url' and met == 'POST':
            return self._resp(200, abre_endereco(self._corpo().get('url') or ''))
        if p == '/api/bib':
            return self._resp(200, {'entradas': entradas_bib(qs.get('caminho', ''), [x for x in qs.get('nomes', '').split(',') if x])})
        if p == '/api/ortografia':
            if met == 'POST':
                b = self._corpo(); idi = [i for i in (b.get('idiomas') or []) if re.fullmatch(r'[a-z]{2}-[A-Z]{2}', str(i))] or ['pt-BR', 'en-US']
                ORTOGRAFIA.write_text(json.dumps({'idiomas': idi}), encoding='utf-8')
                return self._resp(200, {'ok': True, 'idiomas': idi, 'aplicado': aplica_ortografia(idi)})
            return self._resp(200, {'idiomas': idiomas_ortografia()})
        if p == '/api/pdf/ir':
            achado = pdf_de(qs)
            if not achado:
                return self._resp(404, {'erro': 'sem PDF'})
            fonte = str(achado[1].with_name('wtex.tex')) if achado[0] == 'compilacao' else qs.get('tex', '')
            try:
                r = sincronizar_direto(achado, fonte, int(qs.get('linha', '1')))
            except Exception as e:
                return self._resp(200, {'ok': False, 'erro': str(e)})
            return self._resp(200, dict(r, ok=True) if r else {'ok': False})
        if p == '/api/pdf/sincronizar':
            achado = pdf_de(qs)
            if not achado:
                return self._resp(404, {'erro': 'sem PDF'})
            try:
                if 'fx' in qs:          # posição como fração da página: dispensa ler o texto do PDF só para saber o tamanho
                    w, h = tamanho_pagina(achado[1])
                    x, y = float(qs['fx']) * w, float(qs['fy']) * h
                else:
                    x, y = float(qs.get('x', '0')), float(qs.get('y', '0'))
                r = sincronizar(achado, int(qs.get('pagina', '1')), x, y)
            except Exception as e:
                return self._resp(200, {'ok': False, 'erro': str(e)})
            return self._resp(200, dict(r, ok=True) if r else {'ok': False})
        if p == '/api/pdf/palavras':
            achado = pdf_de(qs)
            if not achado:
                return self._resp(404, {'erro': 'sem PDF'})
            try:
                return self._resp(200, {'paginas': palavras_pdf(achado[1])})
            except Exception as e:
                return self._resp(500, {'erro': str(e)})
        if p == '/api/pdf':
            achado = pdf_de(qs)
            return self._arquivo(achado[1]) if achado else self._resp(404, {'erro': 'sem PDF'})
        return self._resp(404, {'erro': 'rota desconhecida: ' + p})


def servidor_ativo(porta=PORTA):
    try:
        urllib.request.urlopen(f'http://localhost:{porta}/api/ping', timeout=1.5)
        return True
    except Exception:
        return False


def sem_moldura_ligado():
    """a opção "Janela sem a barra do Windows" do menu (fica em config.json, espelhada do localStorage)"""
    try:
        chaves = json.loads((DADOS / 'config.json').read_text(encoding='utf-8')).get('chaves', {})
        return bool(json.loads(chaves.get('wtex_opc', '{}')).get('semMoldura'))
    except Exception:
        return False


def abrir_sem_moldura(url):
    """janela sem barra de título (WebView2 via pywebview, em app/libs); False se as bibliotecas não estão lá"""
    host = RAIZ / 'app' / 'janela_sem_moldura.py'
    if not outros_sistemas.WINDOWS or not host.exists() or not (RAIZ / 'app' / 'libs' / 'webview').exists():          # a janela sem barra é só do Windows
        return False
    exe = sys.executable
    if exe.lower().endswith('python.exe') and (Path(exe).with_name('pythonw.exe')).exists() and sys.stdout is None:
        exe = str(Path(exe).with_name('pythonw.exe'))
    try:
        subprocess.Popen([exe, str(host), (url + '&sm=1') if '?' in url else (url.rstrip('/') + '/?sm=1')], creationflags=SEM_JANELA)
        return True
    except Exception:
        return False


def abrir_janela(url, sem=None):
    """abre o programa numa janela própria (modo aplicativo do Edge/Chrome: sem abas nem barra de endereço)"""
    if (sem_moldura_ligado() if sem is None else sem) and abrir_sem_moldura(url):
        return True
    bases = [os.environ.get('ProgramFiles(x86)'), os.environ.get('ProgramFiles'), os.environ.get('LOCALAPPDATA')]
    perfil = DADOS / 'janela'
    if not outros_sistemas.WINDOWS:
        for exe in outros_sistemas.navegadores_app():
            subprocess.Popen([exe, f'--app={url}', '--window-size=1500,920', '--no-first-run', '--no-default-browser-check', f'--user-data-dir={perfil}'])
            return True
    for base in [b for b in bases if b]:
        for exe in (Path(base) / 'Microsoft' / 'Edge' / 'Application' / 'msedge.exe', Path(base) / 'Google' / 'Chrome' / 'Application' / 'chrome.exe'):
            if exe.exists():
                subprocess.Popen([str(exe), f'--app={url}', '--window-size=1500,920', '--no-first-run', '--no-default-browser-check', f'--user-data-dir={perfil}'])
                return True
    webbrowser.open(url)
    return False


def vigia():
    """quando a janela do programa é fechada o servidor se encerra sozinho"""
    while True:
        time.sleep(3)
        if not ESTADO['janela']:
            continue
        agora = time.time()
        if agora < ESTADO['trocando']:
            continue
        # fechar a janela avisa (beacon) e o servidor sai em 8 s; sem aviso, só desiste depois de HORAS sem sinal
        # (o Edge segura os temporizadores de janelas minimizadas/em repouso: 3 min era pouco e derrubava o servidor com a janela aberta)
        fechou = (ESTADO['fechando'] and agora > ESTADO['fechando']) or (ESTADO['ping'] and agora - ESTADO['ping'] > 6 * 3600) \
            or (not ESTADO['ping'] and agora - ESTADO['inicio'] > 900)
        if fechou:
            os._exit(0)


class ServidorLocal(ThreadingHTTPServer):
    request_queue_size = 128          # a página pede uns 70 arquivos de uma vez; com a fila padrão (5) o Windows recusava alguns e parte do programa não carregava


class ServidorIPv6(ServidorLocal):
    address_family = socket.AF_INET6


def ouve_ipv6(porta):
    """o navegador tenta ::1 antes de 127.0.0.1 quando a URL é "localhost"; sem ninguém escutando lá, cada conexão esperava ~0,2 s (Windows).
    Escutar também em ::1 elimina essa espera sem mudar o endereço (e, com ele, as configurações salvas no navegador)."""
    try:
        s6 = ServidorIPv6(('::1', porta), H)
        threading.Thread(target=s6.serve_forever, daemon=True).start()
    except Exception:
        pass


def main():
    if sys.stdout is None or sys.stderr is None:          # pythonw: sem console, o registro vai para um arquivo
        log = open(DADOS / 'servidor.log', 'a', encoding='utf-8', buffering=1)
        sys.stdout = sys.stderr = log
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    sem_janela = '--sem-navegador' in sys.argv
    sufixo = ('?abrir=' + quote(str(Path(args[0]).resolve()))) if args else ''
    if '--sessao-exemplos' in sys.argv:          # abre já na sessão de exemplos (a mesma do menu ☰)
        sufixo += ('&' if sufixo else '?') + 'sessao=exemplos'
    if servidor_ativo():                                  # já está rodando: só abre outra janela
        if not sem_janela:
            abrir_janela(f'http://localhost:{PORTA}/{sufixo}')
        return
    srv = None
    for porta in range(PORTA, PORTA + 10):
        try:
            srv = ServidorLocal(('127.0.0.1', porta), H)
            ouve_ipv6(porta)
            break
        except OSError:
            continue
    if not srv:
        print('Nenhuma porta livre.')
        sys.exit(1)
    url = f'http://localhost:{srv.server_address[1]}/{sufixo}'
    print('WTeX'); print('  Endereço :', url); print('  Dados em :', DADOS)
    if outros_sistemas.WINDOWS:
        threading.Thread(target=aquece_ps, daemon=True).start()
    threading.Thread(target=aquece_animacao, daemon=True).start()          # o diálogo de arquivos abre sem esperar o PowerShell ligar
    if not os.environ.get('WTEX_SEM_SPLASH'):          # liga o TexAnalyst em segundo plano logo depois da abertura: o modo Biblioteca já nasce pronto
        def _aquece_biblioteca():
            try:
                import biblioteca
                if biblioteca.pasta_texanalyst():
                    biblioteca.inicia()
            except Exception:
                pass
        threading.Timer(3.0, _aquece_biblioteca).start()
    if not sem_janela:
        ESTADO['janela'] = '--navegador' not in sys.argv
        threading.Thread(target=vigia, daemon=True).start()
        if '--janela-existente' not in sys.argv:           # --janela-existente: reergue o servidor para uma janela que já está aberta
            threading.Timer(0.8, lambda: abrir_janela(url) if ESTADO['janela'] else webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
