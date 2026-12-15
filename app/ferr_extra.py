"""Ferramentas extras (etapa 1): revisão que segue \\input/\\include, leitura do log de compilação e conversão com pandoc."""
import os
import re
import shutil
import subprocess
from pathlib import Path

import ferramentas as F

RE_INCL = re.compile(r'^\s*\\(input|include|subfile|subfileinclude)\s*\{([^}]*)\}\s*(?:%.*)?$')
RE_IMPORT = re.compile(r'^\s*\\(import|subimport)\s*\{([^}]*)\}\s*\{([^}]*)\}\s*(?:%.*)?$')


def _acha(base, nome):
    nome = nome.strip()
    for c in (base / nome, Path(str(base / nome) + '.tex')):
        if c.is_file():
            return c
    return None


def _le(p, sobrescreve):
    if sobrescreve and str(p.resolve()) in sobrescreve:
        return sobrescreve[str(p.resolve())]
    return p.read_text(encoding='utf-8', errors='replace')


def _corpo(t):
    """parte incluída que é um documento completo (\\subfile): só o que está dentro do document"""
    m = re.search(r'\\begin\{document\}(.*)\\end\{document\}', t, re.S)
    return m.group(1).strip('\n') if m else t


def expande(caminho, texto=None, sobrescreve=None, max_prof=12):
    """texto do arquivo com os \\input/\\include trocados pelo conteúdo. Devolve (texto, mapa) onde mapa[i] = (caminho do arquivo, linha) da linha i do texto expandido."""
    raiz = Path(caminho)
    base = raiz.parent
    linhas, mapa, vistos = [], [], set()
    sobrescreve = dict(sobrescreve or {})
    if texto is not None:
        sobrescreve[str(raiz.resolve())] = texto

    def vai(arq, prof, corpo):
        chave = str(arq.resolve())
        t = _le(arq, sobrescreve).replace('\r\n', '\n')
        if corpo:
            t = _corpo(t)
        vistos.add(chave)
        for n, lin in enumerate(t.split('\n'), 1):
            m = RE_INCL.match(lin); mi = RE_IMPORT.match(lin)
            alvo = None
            if m and prof < max_prof:
                alvo = _acha(base, m.group(2))
            elif mi and prof < max_prof:
                alvo = _acha(base / mi.group(2), mi.group(3))
            if alvo and str(alvo.resolve()) not in vistos:
                vai(alvo, prof + 1, True)
                vistos.discard(str(alvo.resolve()))
            else:
                linhas.append(lin); mapa.append((str(arq), n))
        vistos.discard(chave)
    vai(raiz, 0, False)
    return '\n'.join(linhas), mapa


def revisar_projeto(texto, caminho, raiz_fn=None):
    """revisão completa seguindo os arquivos incluídos; cada item ganha 'arquivo' e a linha dentro dele"""
    if not caminho:
        return F.revisar(texto, caminho)
    cam = Path(caminho)
    raiz = raiz_fn(caminho, texto) if raiz_fn else None
    topo = raiz or cam
    sob = {str(cam.resolve()): texto}
    try:
        exp, mapa = expande(str(topo), None, sob)
    except OSError:
        return F.revisar(texto, caminho)
    if len(mapa) == texto.count('\n') + 1 and not raiz:
        r = F.revisar(texto, caminho)
        r['projeto'] = False
        return r
    r = F.revisar(exp, str(topo))

    def mapeia(d):
        if isinstance(d, dict) and isinstance(d.get('linha'), int) and 1 <= d['linha'] <= len(mapa):
            arq, lin = mapa[d['linha'] - 1]
            d['arquivo'] = arq; d['linha'] = lin; d['arquivo_nome'] = Path(arq).name
        return d
    for k in ('problemas', 'teoremas', 'notacao', 'estilo', 'secoes'):
        for d in r.get(k, []):
            mapeia(d)
    r['projeto'] = True
    r['arquivos'] = sorted({a for a, _ in mapa})
    r['topo'] = str(topo)
    return r


# ---------------------------------------------------------------------- log de compilação
def _junta_linhas(log):
    """o LaTeX quebra o log em 79 colunas: junta as linhas cheias com a seguinte"""
    out, atual = [], ''
    for l in log.replace('\r\n', '\n').split('\n'):
        atual += l
        if len(l) == 79:
            continue
        out.append(atual); atual = ''
    if atual:
        out.append(atual)
    return out


def analisa_log(log):
    """lê o .log do LaTeX e devolve os problemas com arquivo e linha: erros, referências/citações indefinidas, caixas cheias, pacotes e fontes"""
    linhas = _junta_linhas(log)
    pilha, itens, i = [], [], 0
    atual = lambda: next((p for p in reversed(pilha) if p), '')

    def anda(l):
        for m in re.finditer(r'\(([^()\s]+\.(?:tex|sty|cls|def|clo|cfg|fd|bbl|aux|ltx))|([()])', l):
            if m.group(1):
                pilha.append(m.group(1))
            elif m.group(2) == '(':
                pilha.append(None)
            elif pilha:
                pilha.pop()

    def add(nivel, tipo, msg, linha=None):
        arq = atual()
        itens.append({'nivel': nivel, 'tipo': tipo, 'msg': msg.strip(), 'linha': linha, 'arquivo': arq, 'arquivo_nome': Path(arq).name if arq else ''})
    while i < len(linhas):
        l = linhas[i]
        if l.startswith('!'):
            msg = l[1:].strip(); ln = None; ctx = ''
            for j in range(i + 1, min(i + 12, len(linhas))):
                m = re.match(r'l\.(\d+)\s*(.*)', linhas[j])
                if m:
                    ln = int(m.group(1)); ctx = m.group(2); break
            add('erro', 'erro', msg + (' — perto de: ' + ctx.strip()[:60] if ctx.strip() else ''), ln)
        elif 'LaTeX Warning: Reference' in l and 'undefined' in l:
            m = re.search(r"Reference `([^']*)' on page \d+ undefined on input line (\d+)", l)
            add('aviso', 'ref', 'Referência indefinida: ' + (m.group(1) if m else l), int(m.group(2)) if m else None)
        elif 'LaTeX Warning: Citation' in l and 'undefined' in l:
            m = re.search(r"Citation `([^']*)' on page \d+ undefined on input line (\d+)", l)
            add('aviso', 'cite', 'Citação indefinida: ' + (m.group(1) if m else l), int(m.group(2)) if m else None)
        elif 'LaTeX Warning: Label' in l and 'multiply defined' in l:
            add('aviso', 'rotulo', l.split('LaTeX Warning:')[1])
        elif 'LaTeX Warning: There were undefined references' in l or 'Rerun to get' in l:
            add('info', 'rerun', 'Compile mais uma vez para atualizar referências/sumário')
        elif l.startswith('Overfull \\hbox'):
            m = re.match(r'Overfull \\hbox \(([\d.]+)pt too wide\).*?lines? (\d+)(?:--(\d+))?', l)
            if m and float(m.group(1)) >= 1.0:
                add('aviso' if float(m.group(1)) >= 10 else 'info', 'overfull', f'Linha estoura a margem em {m.group(1)} pt', int(m.group(2)))
        elif l.startswith('Underfull \\hbox'):
            m = re.match(r'Underfull \\hbox \(badness (\d+)\).*?lines? (\d+)', l)
            if m and int(m.group(1)) >= 10000:
                add('info', 'underfull', f'Linha muito frouxa (badness {m.group(1)})', int(m.group(2)))
        elif l.startswith('Overfull \\vbox'):
            add('info', 'overfull', 'Página/caixa vertical estourou: ' + l[:80])
        elif re.match(r'(Package|Class) (\S+) Warning:', l):
            m = re.match(r'(Package|Class) (\S+) Warning:\s*(.*)', l)
            msg = m.group(3); ln = re.search(r'on input line (\d+)', msg)
            limpo = re.sub(r'\s+on input line \d+\.?$', '', msg)
            add('aviso', 'pacote', m.group(2) + ': ' + limpo, int(ln.group(1)) if ln else None)
        elif l.startswith('LaTeX Font Warning:') or l.startswith('Missing character:'):
            add('info', 'fonte', l[:120])
        anda(l)
        i += 1
    # repetições (a mesma mensagem no mesmo lugar) viram uma só, com contagem
    vistos, saida = {}, []
    for it in itens:
        k = (it['tipo'], it['msg'], it['arquivo'], it['linha'])
        if k in vistos:
            vistos[k]['vezes'] = vistos[k].get('vezes', 1) + 1
        else:
            vistos[k] = it; saida.append(it)
    ordem = {'erro': 0, 'aviso': 1, 'info': 2}
    saida.sort(key=lambda x: (ordem[x['nivel']], x['arquivo'], x['linha'] or 0))
    c = {n: sum(1 for x in saida if x['nivel'] == n) for n in ordem}
    return {'ok': True, 'itens': saida, 'resumo': {'erros': c['erro'], 'avisos': c['aviso'], 'infos': c['info']}}


def log_do_documento(caminho, raiz_fn=None):
    """lê o .log mais recente do documento (ao lado do .tex, ou da compilação do WTeX)"""
    if not caminho:
        return None
    p = Path(caminho)
    raiz = raiz_fn(caminho) if raiz_fn else None
    p = raiz or p
    cand = p.with_suffix('.log')
    return cand if cand.is_file() else None


# ---------------------------------------------------------------------- pandoc
FORMATOS = {'docx': 'docx', 'odt': 'odt', 'md': 'markdown', 'html': 'html5', 'epub': 'epub', 'rtf': 'rtf', 'txt': 'plain', 'tex': 'latex'}
ENTRADA = {'.tex': 'latex', '.md': 'markdown', '.docx': 'docx', '.odt': 'odt', '.html': 'html', '.htm': 'html', '.rtf': 'rtf', '.epub': 'epub'}


PASTA_PANDOC = Path(os.environ.get('WTEX_DADOS') or (Path(__file__).resolve().parent.parent / 'dados')) / 'pandoc'
_INSTALA = {'baixando': False, 'msg': '', 'erro': ''}
URL_PANDOC_FIXA = 'https://github.com/jgm/pandoc/releases/download/3.14/pandoc-3.14-windows-x86_64.zip'


def instala_pandoc():
    """baixa o pandoc portátil (zip oficial do GitHub jgm/pandoc) para a pasta de dados do WTeX; não mexe no resto do sistema"""
    import json, urllib.request, zipfile
    import modelos_inst
    if _INSTALA['baixando']:
        return
    _INSTALA.update(baixando=True, msg='procurando a versão atual…', erro='')
    try:
        url = URL_PANDOC_FIXA
        try:
            req = urllib.request.Request('https://api.github.com/repos/jgm/pandoc/releases/latest', headers={'User-Agent': 'WTeX'})
            ass = json.loads(urllib.request.urlopen(req, timeout=30).read())['assets']
            url = next(a['browser_download_url'] for a in ass if a['name'].endswith('windows-x86_64.zip'))
        except Exception:
            pass          # cai no endereço fixo
        PASTA_PANDOC.mkdir(parents=True, exist_ok=True)
        zip_ = PASTA_PANDOC / 'pandoc.zip'
        _INSTALA['msg'] = 'baixando (cerca de 45 MB)…'
        modelos_inst._baixa(url, zip_)
        _INSTALA['msg'] = 'extraindo…'
        with zipfile.ZipFile(zip_) as z:
            for n in z.namelist():
                if n.endswith('pandoc.exe'):
                    (PASTA_PANDOC / 'pandoc.exe').write_bytes(z.read(n))
                    break
            else:
                raise RuntimeError('O pacote baixado não contém o pandoc.exe.')
        zip_.unlink(missing_ok=True)
        _INSTALA['msg'] = 'pronto'
    except Exception as e:
        _INSTALA['erro'] = str(e)
    finally:
        _INSTALA['baixando'] = False


def acha_pandoc():
    local = PASTA_PANDOC / 'pandoc.exe'
    if local.is_file():
        return str(local)
    exe = shutil.which('pandoc')
    if exe:
        return exe
    for c in (Path(os.environ.get('LOCALAPPDATA', '')) / 'Pandoc' / 'pandoc.exe', Path(os.environ.get('ProgramFiles', 'C:/Program Files')) / 'Pandoc' / 'pandoc.exe'):
        if c.is_file():
            return str(c)
    return None


def pandoc_estado():
    exe = acha_pandoc()
    if not exe:
        return {'ok': False, 'instalado': False, 'baixando': _INSTALA['baixando'], 'msg': _INSTALA['msg'], 'erro_instalacao': _INSTALA['erro'], 'ajuda': 'O pandoc não está instalado. Use o botão para baixá-lo (cerca de 45 MB, do GitHub oficial jgm/pandoc) ou instale em https://pandoc.org/installing.html.'}
    try:
        v = subprocess.run([exe, '--version'], capture_output=True, timeout=15, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0)).stdout.decode('utf-8', 'ignore').splitlines()[0]
    except Exception:
        v = 'pandoc'
    return {'ok': True, 'instalado': True, 'versao': v}


def converte(origem, destino_fmt, saida_dir=None, bib=None, solto=True):
    """converte o arquivo `origem` (tex, md, docx…) para o formato pedido, ao lado dele (ou em saida_dir). Devolve o caminho do resultado."""
    exe = acha_pandoc()
    if not exe:
        return dict(pandoc_estado(), erro=pandoc_estado()['ajuda'])
    src = Path(origem)
    if not src.is_file():
        return {'ok': False, 'erro': 'Salve o documento antes de converter.'}
    de = ENTRADA.get(src.suffix.lower())
    para = FORMATOS.get(destino_fmt)
    if not de or not para:
        return {'ok': False, 'erro': 'Formato não suportado.'}
    pasta = Path(saida_dir) if saida_dir else src.parent
    ext = {'markdown': 'md', 'html5': 'html', 'plain': 'txt', 'latex': 'tex'}.get(para, para)
    alvo = pasta / (src.stem + ('_convertido' if ext == src.suffix.lstrip('.').lower() else '') + '.' + ext)
    cmd = [exe, '-f', de, '-t', para, '-o', str(alvo), str(src)]
    if solto and para in ('html5', 'latex'):
        cmd.insert(1, '-s')
    if para in ('html5',):
        cmd += ['--mathml']
    if de == 'latex' and bib:
        cmd += ['--citeproc', '--bibliography', str(bib)]
    r = subprocess.run(cmd, cwd=str(src.parent), capture_output=True, timeout=180, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    err = r.stderr.decode('utf-8', 'ignore').strip()
    if r.returncode != 0 or not alvo.exists():
        return {'ok': False, 'erro': err or 'O pandoc não gerou o arquivo.'}
    return {'ok': True, 'saida': str(alvo), 'avisos': err}
