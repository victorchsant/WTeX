"""WTeX — preâmbulo pré-compilado do documento principal (compilar fica de 2 a 3 vezes mais rápido).

Como funciona: depois de uma compilação que saiu sem erros, um "formato" com os pacotes do preâmbulo é criado em segundo plano
(pacote mylatexformat do MiKTeX); a próxima compilação parte dele em vez de carregar tudo de novo.

Segurança: o formato só vale para o MESMO preâmbulo (e os mesmos arquivos locais que ele usa). Se a compilação rápida tiver
qualquer erro, o servidor compila de novo do jeito normal e vale o resultado normal; se o normal sai limpo, aquele formato é
marcado como ruim e não é mais usado. Comandos que não sobrevivem ao formato (índice remissivo, minted, biblatex…) ficam
de fora: a parte pré-compilada termina antes deles. Só MiKTeX e pdfLaTeX. WTEX_SEM_FMT=1 desliga."""
import hashlib
import os
import re
import shutil
import subprocess
import threading
from pathlib import Path

NOME = 'wtexfmt'
MARCA = '\\csname endofdump\\endcsname '
GUARDAR = 5          # quantos formatos ficam no disco (cada um tem de 15 a 25 MB)

# o que não pode estar na parte guardada: abre arquivos, escreve no PDF, lê auxiliares de outro documento ou muda o jeito de ler o texto
_FRAGEIS = re.compile(
    r'\\(?:makeindex|makeglossaries|makenomenclature|newwrite|openout|openin|write|immediate|externaldocument|tikzexternalize|includeonly|listfiles|pdfinfo|pdfcatalog|pdfobj|pdfmapfile|pdfmapline|ShellEscape|directlua)(?![A-Za-z@])'
    r'|\\begin\s*\{filecontents\*?\}'
    r'|\\(?:usepackage|RequirePackage)\s*(?:\[[^\]]*\])?\s*\{[^}]*(?<![A-Za-z0-9\-])(?:minted|biblatex|glossaries|glossaries-extra|imakeidx|makeidx|nomencl|fontspec|polyglossia|unicode-math|svg|pythontex|sagetex|minitoc|auto-pst-pdf|xr|xr-hyper|currfile|shellesc|catchfile|csvsimple|datatool)(?![A-Za-z0-9\-])[^}]*\}')

_trava = threading.Lock()
_criando = set()


def _sem_comentarios(t):
    """mesmo tamanho do original, com os comentários trocados por espaços (as posições continuam valendo)"""
    return re.sub(r'(?m)(?<!\\)%[^\n]*', lambda m: ' ' * len(m.group(0)), t)


def _nivel_zero(limpo, pos):
    antes = re.sub(r'\\[{}\\]', '  ', limpo[:pos])
    return antes.count('{') == antes.count('}')


def divide(texto):
    """(preâmbulo guardado, texto a compilar com a marca) ou None quando não vale a pena / não dá"""
    limpo = _sem_comentarios(texto)
    m = re.search(r'\\begin\s*\{document\}', limpo)
    if not m or not re.search(r'\\documentclass', limpo[:m.start()]) or 'endofdump' in texto or limpo.lstrip().startswith('%&'):
        return None
    fim = m.start()
    for f in _FRAGEIS.finditer(limpo, 0, m.start()):
        if _nivel_zero(limpo, f.start()):          # dentro de chaves (corpo de um \newcommand, \AtBeginDocument) não roda agora
            fim = f.start()
            break
    guardado = texto[:fim]
    if not re.search(r'\\(?:usepackage|RequirePackage)', limpo[:fim]) or not _nivel_zero(limpo, fim):
        return None
    marcado = texto if fim == m.start() else texto[:fim] + MARCA + texto[fim:]          # na MESMA linha: o SyncTeX continua valendo
    return guardado, marcado


def _assinatura(guardado, pasta_doc, exe):
    h = hashlib.sha1(guardado.encode('utf-8'))
    try:
        h.update(('%s|%d' % (exe, int(os.path.getmtime(exe)))).encode('utf-8'))
    except OSError:
        pass
    if pasta_doc:
        base = Path(pasta_doc)
        nomes = set()
        for x in re.findall(r'\\(?:input|include|usepackage|RequirePackage|documentclass|LoadClass|usetheme)\s*(?:\[[^\]]*\])?\s*\{([^}]*)\}', guardado):
            nomes.update(n.strip() for n in x.split(',') if n.strip())
        locais = set()
        for n in nomes:
            for ext in ('', '.tex', '.sty', '.cls'):
                try:
                    p = base / (n + ext)
                    if p.is_file():
                        locais.add(p)
                except OSError:
                    pass
        try:
            for padrao in ('*.sty', '*.cls', '*.def', '*.cfg', '*.clo'):
                locais.update(list(base.glob(padrao))[:60])
        except OSError:
            pass
        for p in sorted(locais):
            try:
                h.update(p.name.encode('utf-8'))
                h.update(p.read_bytes())
            except OSError:
                pass
        h.update(str(base).encode('utf-8'))
    return h.hexdigest()[:20]


def prepara(texto, pasta_doc, dist, dados):
    """o que a compilação precisa saber: {pasta, guardado, marcado, fmt (caminho sem extensão, ou None se ainda não há)} ou None"""
    if os.environ.get('WTEX_SEM_FMT') or not dist or dist.get('tipo') != 'miktex':
        return None
    d = divide(texto)
    if not d:
        return None
    pasta = Path(dados) / 'fmt' / _assinatura(d[0], pasta_doc, dist['pdflatex'])
    if (pasta / 'ruim').exists():
        return None
    fmt = pasta / (NOME + '.fmt')
    if fmt.exists():
        try:
            os.utime(fmt, None)
        except OSError:
            pass
    return {'pasta': pasta, 'guardado': d[0], 'marcado': d[1], 'fmt': str(pasta / NOME) if fmt.exists() else None}


def marca_ruim(p, motivo=''):
    try:
        p['pasta'].mkdir(parents=True, exist_ok=True)
        (p['pasta'] / 'ruim').write_text(motivo[-2000:], encoding='utf-8')
        (p['pasta'] / (NOME + '.fmt')).unlink(missing_ok=True)
    except OSError:
        pass


def cria(p, pasta_doc, dist):
    """cria o formato (demora o mesmo que uma compilação do preâmbulo); True se saiu"""
    pasta = p['pasta']
    pasta.mkdir(parents=True, exist_ok=True)
    (pasta / (NOME + '.tex')).write_bytes((p['guardado'] + ('' if p['marcado'].startswith(p['guardado'] + '\\begin') else MARCA) + '\n\\begin{document}\n\\end{document}\n').encode('utf-8'))
    temp = NOME + '_novo'
    cmd = [dist['pdflatex'], '-ini', '-interaction=nonstopmode', '-halt-on-error', '--disable-installer', '-jobname=' + temp]
    if pasta_doc and Path(pasta_doc).is_dir():
        cmd.append('--include-directory=%s' % pasta_doc)          # \input e pacotes ao lado do .tex
    cmd += ['&pdflatex', 'mylatexformat.ltx', NOME + '.tex']          # nome relativo: as barras de um caminho do Windows seriam lidas como comandos
    try:
        r = subprocess.run(cmd, cwd=str(pasta), capture_output=True, timeout=240, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        saiu = r.returncode == 0 and (pasta / (temp + '.fmt')).exists()
    except Exception as e:  # noqa: BLE001
        saiu, r = False, e
    if not saiu:
        marca_ruim(p, 'o formato não foi criado\n' + getattr(r, 'stdout', b'').decode('utf-8', 'ignore') if hasattr(r, 'stdout') else str(r))
        return False
    os.replace(pasta / (temp + '.fmt'), pasta / (NOME + '.fmt'))          # só aparece depois de pronto
    _limpa(pasta.parent)
    return True


def cria_depois(p, pasta_doc, dist):
    """em segundo plano, um de cada vez por preâmbulo"""
    if not p or p['fmt']:
        return None
    chave = str(p['pasta'])
    with _trava:
        if chave in _criando:
            return None
        _criando.add(chave)

    def trabalha():
        try:
            cria(p, pasta_doc, dist)
        finally:
            with _trava:
                _criando.discard(chave)
    t = threading.Thread(target=trabalha, daemon=True)
    t.start()
    return t


def _limpa(raiz):
    try:
        com = sorted((x for x in raiz.iterdir() if (x / (NOME + '.fmt')).exists()), key=lambda x: (x / (NOME + '.fmt')).stat().st_mtime, reverse=True)
        for x in com[GUARDAR:]:
            shutil.rmtree(x, ignore_errors=True)
    except OSError:
        pass
