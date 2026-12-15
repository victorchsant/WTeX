# -*- coding: utf-8 -*-
"""Programas de álgebra que rodam no Windows sem WSL: PARI/GP, Maxima e Giac (guia Ferramentas > Álgebra).

Nada vem junto com o WTeX: cada programa é baixado da fonte oficial só quando a pessoa pede, em versão fixa e conferida por
tamanho e SHA-256, para <dados>/algebra. PARI/GP e Maxima rodam como processos à parte; o Giac roda no próprio navegador
(WebAssembly, num worker). Aqui também são montados os comandos de cada operação, na linguagem de cada um.

ATENÇÃO: o PARI roda no modo "secure" dele (sem system/extern). O Maxima não tem modo protegido: os comandos que mexem com
arquivos e programas são recusados por uma lista simples, que evita acidentes mas NÃO é uma caixa de areia.
"""
import glob
import hashlib
import os
import re
import shutil
import subprocess
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

import caminhos

SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
PROGRAMAS = {
    'giac': {'nome': 'Giac (Xcas)', 'versao': 'Xcas para navegador, publicado em 27/10/2025', 'arquivo': 'giacwasm.js', 'bytes': 19016229,
             'sha256': 'a39869bb02000d0baaf8a24907a57552ab4b63f1944b53c222db8fba2840cb7c', 'url': 'https://xcas.univ-grenoble-alpes.fr/backup/giacwasm.js',
             'site': 'https://xcas.univ-grenoble-alpes.fr', 'licenca': 'GPL-3.0 (site oficial)', 'baixa': '19 MB', 'ocupa': '19 MB',
             'para': 'cálculo e álgebra em geral; roda dentro do WTeX'},
    'pari': {'nome': 'PARI/GP', 'versao': '2.17.4', 'arquivo': 'gp64-2-17-4.exe', 'bytes': 13217302,
             'sha256': '518ea54d23832211356c99d1bb58b74a3f0acd354a965543e7bcca9b34030119', 'url': 'https://pari.math.u-bordeaux.fr/pub/pari/windows/gp64-2-17-4.exe',
             'site': 'https://pari.math.u-bordeaux.fr', 'licenca': 'GPL', 'baixa': '13 MB', 'ocupa': '13 MB', 'para': 'teoria dos números, polinômios, contas com muita precisão'},
    'maxima': {'nome': 'Maxima', 'versao': '5.50.0', 'arquivo': 'maxima-5.50.0-win64.exe', 'bytes': 259583115,
               'sha256': '40620bb3b1364ba22609dc751538acc95d62f21be18d017b4e53204cc9a271ab',
               'url': 'https://sourceforge.net/projects/maxima/files/Maxima-Windows/5.50.0-Windows/maxima-5.50.0-win64.exe/download',
               'site': 'https://maxima.sourceforge.io', 'licenca': 'GPL', 'baixa': '260 MB', 'ocupa': 'cerca de 300 MB (só o necessário para calcular)', 'para': 'cálculo e álgebra em geral, com saída em LaTeX'},
}
_jobs = {}
_trava = threading.Lock()


def pasta(ident=None):
    base = Path(os.environ.get('WTEX_ALGEBRA') or (caminhos.dados() / 'algebra'))
    return base / ident if ident else base


# ---------------------------------------------------------------- onde está cada um
def _maxima_em(base):
    """(sbcl, core) de uma pasta do Maxima, ou None"""
    base = Path(base)
    sbcl = base / 'bin' / 'sbcl.exe'
    cores = sorted(base.glob('lib/maxima/*/binary-sbcl/maxima.core'))
    return (sbcl, cores[-1]) if sbcl.is_file() and cores else None


def acha(ident):
    """caminho do programa em uso (o baixado pelo WTeX; no caso do Maxima e do PARI, também um já instalado no computador) ou None"""
    if ident == 'giac':
        f = pasta('giac') / 'giacwasm.js'
        return f if f.is_file() else None
    if ident == 'pari':
        f = pasta('pari') / PROGRAMAS['pari']['arquivo']
        if f.is_file():
            return f
        w = shutil.which('gp')
        return Path(w) if w and w.lower().endswith('.exe') else None
    if ident == 'maxima':
        candidatos = [pasta('maxima')] + [Path(p) for p in sorted(glob.glob(r'C:\maxima-*'), reverse=True) + sorted(glob.glob(r'C:\Program Files*\maxima*'), reverse=True)]
        for c in candidatos:
            if _maxima_em(c):
                return c
    return None


def sete_zip():
    w = shutil.which('7z') or shutil.which('7za')
    if w:
        return w
    for p in (r'C:\Program Files\7-Zip\7z.exe', r'C:\Program Files (x86)\7-Zip\7z.exe'):
        if os.path.isfile(p):
            return p
    return None


def estado():
    out = []
    for ident, p in PROGRAMAS.items():
        onde = acha(ident)
        proprio = bool(onde) and str(onde).lower().startswith(str(pasta()).lower())
        out.append({'id': ident, **{k: p[k] for k in ('nome', 'versao', 'baixa', 'ocupa', 'licenca', 'site', 'para')}, 'instalado': bool(onde),
                    'proprio': proprio, 'onde': str(onde) if onde else '', 'job': _jobs.get(ident)})
    try:
        livre = shutil.disk_usage(str(caminhos.dados().anchor or 'C:\\')).free
    except OSError:
        livre = 0
    return {'programas': out, 'disco_livre_gb': round(livre / 1e9, 1), 'sete_zip': bool(sete_zip())}


# ---------------------------------------------------------------- instalar / remover
def _confere(arq, p):
    if arq.stat().st_size != p['bytes']:
        return 'o tamanho não confere (a fonte pode ter publicado outra versão)'
    h = hashlib.sha256()
    with open(arq, 'rb') as f:
        for bloco in iter(lambda: f.read(1 << 20), b''):
            h.update(bloco)
    return '' if h.hexdigest() == p['sha256'] else 'o SHA-256 não confere: o arquivo não é o esperado e não será usado'


def _instala_de(ident, arq, diz=lambda texto, frac: None):
    """instala a partir de um arquivo já baixado (conferido antes de qualquer uso)"""
    p = PROGRAMAS[ident]
    diz('conferindo o arquivo…', 0.9)
    ruim = _confere(arq, p)
    if ruim:
        raise ValueError(ruim)
    destino = pasta(ident)
    if ident in ('giac', 'pari'):
        destino.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(arq, destino / p['arquivo'])
    else:
        z = sete_zip()
        if not z:
            raise ValueError('para extrair o Maxima sem instalar nada preciso do 7-Zip, que não achei. Instale o 7-Zip, ou instale o Maxima pelo instalador oficial (%s): o WTeX o encontra sozinho.' % p['site'])
        diz('extraindo só o necessário para calcular…', 0.93)
        novo = destino.with_name(destino.name + '.novo')
        shutil.rmtree(novo, ignore_errors=True)
        # o instalador NÃO é executado (pediria administrador): o 7-Zip só lê o conteúdo; ficam de fora a interface wxMaxima, o gnuplot, o VTK e a documentação
        r = subprocess.run([z, 'x', '-y', '-o' + str(novo), str(arq), 'bin\\*', 'lib\\maxima\\*', 'share\\maxima\\*', 'share\\info\\*', '-x!bin\\wx*', '-x!bin\\contrib'],
                           capture_output=True, text=True, errors='replace', timeout=1200, creationflags=SEM_JANELA, stdin=subprocess.DEVNULL)
        if r.returncode != 0 or not _maxima_em(novo):
            shutil.rmtree(novo, ignore_errors=True)
            raise ValueError('a extração falhou: ' + (r.stderr or r.stdout)[-300:])
        shutil.rmtree(destino, ignore_errors=True)
        os.replace(novo, destino)


def _baixa(ident, job):
    p = PROGRAMAS[ident]
    url = os.environ.get('WTEX_ALGEBRA_URL_' + ident.upper()) or p['url']          # a variável é só para testes
    tmp = pasta() / (p['arquivo'] + '.parte')
    try:
        pasta().mkdir(parents=True, exist_ok=True)
        precisa = p['bytes'] + (600_000_000 if ident == 'maxima' else 50_000_000)
        if shutil.disk_usage(str(pasta())).free < precisa:
            raise ValueError('há pouco espaço em disco (preciso de uns %.1f GB livres)' % (precisa / 1e9))
        req = urllib.request.Request(url, headers={'User-Agent': 'WTeX'})
        with urllib.request.urlopen(req, timeout=60) as r, open(tmp, 'wb') as f:
            lido = 0
            while True:
                bloco = r.read(1 << 17)
                if not bloco:
                    break
                if job.get('cancelar'):
                    raise ValueError('cancelado')
                f.write(bloco)
                lido += len(bloco)
                if lido > p['bytes'] + 1000:
                    raise ValueError('o arquivo é maior que o esperado (a fonte pode ter publicado outra versão)')
                job.update(texto='baixando: %.0f de %.0f MB' % (lido / 1e6, p['bytes'] / 1e6), fracao=0.88 * lido / p['bytes'])
        _instala_de(ident, tmp, lambda t, fr: job.update(texto=t, fracao=fr))
        job.update(estado='pronto', texto='instalado', fracao=1.0)
    except Exception as e:          # noqa: BLE001
        job.update(estado='erro', texto=str(e))
    finally:
        try:
            tmp.unlink()
        except OSError:
            pass


def instalar(ident):
    if ident not in PROGRAMAS:
        raise ValueError('programa desconhecido')
    with _trava:
        if _jobs.get(ident, {}).get('estado') == 'rodando':
            return _jobs[ident]
        job = _jobs[ident] = {'estado': 'rodando', 'texto': 'começando…', 'fracao': 0.0}
    threading.Thread(target=_baixa, args=(ident, job), daemon=True).start()
    return job


def cancelar(ident):
    if ident in _jobs:
        _jobs[ident]['cancelar'] = True


def remover(ident):
    """apaga só o que o WTeX baixou (nunca um programa instalado no computador)"""
    if ident not in PROGRAMAS:
        raise ValueError('programa desconhecido')
    shutil.rmtree(pasta(ident), ignore_errors=True)
    _jobs.pop(ident, None)


# ---------------------------------------------------------------- rodar
PERIGOSOS = {
    'maxima': re.compile(r':lisp|\?\s*[a-z_%]|\b(system|load|loadfile|batch|batchload|batch_string|writefile|appendfile|closefile|with_stdout|openw|opena|openr|open|save|stringout|compile_file|translate_file|define_variable_file|run_testsuite|bug_report|to_lisp|set_tex_environment_default_file)\s*\(', re.I),
    'pari': re.compile(r'\b(system|extern|externstr|install|write|write1|writebin|writetex|read|readstr|readvec|fileopen|fileextern|export|self)\s*\(|^\s*\\', re.I | re.M),
}


def perigo(motor, codigo):
    m = PERIGOSOS[motor].search(codigo or '')
    if not m:
        return ''
    return 'Por segurança, esta guia não aceita comandos que mexem com arquivos ou programas ("%s").' % m.group(0).strip()


def _executa(cmd, entrada, tempo, env=None, cwd=None):
    t0 = time.time()
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env, cwd=cwd, creationflags=SEM_JANELA)
    try:
        so, se = p.communicate(entrada.encode('utf-8'), timeout=tempo)
    except subprocess.TimeoutExpired:
        p.kill()
        p.communicate()
        return None, '', time.time() - t0
    return so.decode('utf-8', 'replace')[:200_000], se.decode('utf-8', 'replace')[-4000:], time.time() - t0


def _area():
    d = Path(tempfile.gettempdir()) / 'wtex_algebra'
    d.mkdir(parents=True, exist_ok=True)
    return d


def roda_pari(codigo, tempo=60):
    exe = acha('pari')
    if not exe:
        return {'ok': False, 'erro': 'O PARI/GP não está instalado.'}
    ruim = perigo('pari', codigo)
    if ruim:
        return {'ok': False, 'erro': ruim}
    entrada = codigo.replace('\r', '') + '\nquit\n'
    so, se, t = _executa([str(exe), '-q', '-f', '--default', 'secure=1', '--default', 'breakloop=0', '--default', 'output=0', '--default', 'parisizemax=268435456'], entrada, tempo, cwd=str(_area()))
    if so is None:
        return {'ok': False, 'erro': 'Passou do limite de %d s e foi interrompido.' % tempo, 'segundos': round(t, 2)}
    texto = so.strip()
    linhas_erro = [l for l in (texto + '\n' + se).split('\n') if l.lstrip().startswith('***') and 'Warning' not in l]
    if linhas_erro:
        return {'ok': False, 'erro': '\n'.join(l.strip().lstrip('* ') for l in linhas_erro[:6]), 'segundos': round(t, 2)}
    return {'ok': True, 'texto': texto, 'latex': '', 'segundos': round(t, 2)}


def _cmd_maxima(base):
    sbcl, core = _maxima_em(base)
    return [str(sbcl), '--core', str(core), '--noinform', '--dynamic-space-size', '512', '--end-runtime-options', '--eval', '(cl-user::run)', '--end-toplevel-options', '--very-quiet']


def _grupo(s, i):
    """s[i] == '{': índice logo depois da chave que fecha"""
    n = 0
    for k in range(i, len(s)):
        if s[k] == '{' and (k == 0 or s[k - 1] != '\\'):
            n += 1
        elif s[k] == '}' and s[k - 1] != '\\':
            n -= 1
            if not n:
                return k + 1
    return -1


def limpa_latex(tex):
    r"""o LaTeX do Maxima é do TeX antigo: {{a}\over{b}} vira \frac{a}{b}, e as matrizes viram o ambiente pmatrix"""
    s = (tex or '').strip().replace('$$', '')
    s = s.replace('\\ifx\\endpmatrix\\undefined\\pmatrix{\\else\\begin{pmatrix}\\fi', '\\begin{pmatrix}')
    s = s.replace('\\ifx\\endpmatrix\\undefined}\\else\\end{pmatrix}\\fi', '\\end{pmatrix}')
    s = re.sub(r'\\cr\s*(?=\\end\{pmatrix\})', '', s).replace('\\cr', '\\\\')
    for _ in range(60):
        i = s.find('}\\over{')
        if i < 0:
            break
        # a chave que abre o numerador fecha em i; antes dela vem a chave que abraça a fração toda
        ini = next((k for k in range(i, -1, -1) if s[k] == '{' and _grupo(s, k) == i + 1), -1)
        fim = _grupo(s, i + 6)
        if ini < 1 or fim < 0 or s[ini - 1] != '{' or fim >= len(s) or s[fim] != '}':
            break
        s = s[:ini - 1] + '\\frac' + s[ini:i + 1] + s[i + 6:fim] + s[fim + 1:]
    return ' '.join(s.split())


def _erros_maxima(se):
    """as mensagens de erro do Maxima (vão para o canal de erros, junto com avisos que não interessam)"""
    se = re.sub(r'WARNING: Maxima is unable to set up the help system\.\s*\(Details:.*?\)\s*', '', se.replace('\r', ''), flags=re.S)
    linhas = [l.strip() for l in se.split('\n') if l.strip() and not l.strip().startswith(('-- an error', 'To debug', 'WARNING', 'STYLE-WARNING', ';'))]
    erro = '-- an error' in se or re.search(r'incorrect syntax|Syntax error', se, re.I)
    linhas = [re.sub(r'^.*?\.mac:(?:\d+:)*\s*', '', l) for l in linhas]          # sem o caminho do arquivo temporário
    return '\n'.join(linhas[:6])[:600] if erro else ''


def roda_maxima(codigo, tempo=60, expressao=False):
    """expressao=True: `codigo` é UMA expressão (das operações prontas) e voltam o texto e o LaTeX dela; senão é um programa livre"""
    base = acha('maxima')
    if not base:
        return {'ok': False, 'erro': 'O Maxima não está instalado.'}
    ruim = perigo('maxima', codigo)
    if ruim:
        return {'ok': False, 'erro': ruim}
    area = _area()
    cab = 'display2d:false$ linel:10000$ simp:true$\n'
    if expressao:
        corpo = cab + 'block([r:errcatch(%s)], if r=[] then print("<<ERRO>>") else (print("<<R>>"), print(string(first(r))), print("<<T>>"), print(tex1(first(r))), print("<<F>>")))$\n' % codigo.strip().rstrip(';$')
    else:
        corpo = cab + codigo.replace('\r', '').strip()
        if not corpo.endswith((';', '$')):
            corpo += ';'
        corpo += '\n'
    arq = area / ('conta_%d_%d.mac' % (os.getpid(), threading.get_ident()))
    arq.write_text(corpo, encoding='utf-8')
    raiz = Path(base).as_posix()
    env = dict(os.environ, MAXIMA_PREFIX=raiz, maxima_prefix=raiz, MAXIMA_USERDIR=area.as_posix(), MAXIMA_TEMPDIR=area.as_posix(), SBCL_HOME=str(Path(base) / 'bin'),
               PATH=str(Path(base) / 'bin') + os.pathsep + os.environ.get('PATH', ''))
    try:
        so, se, t = _executa(_cmd_maxima(base) + ['--batch=' + arq.as_posix()], 'n;\n' * 3, tempo, env=env, cwd=str(area))          # se o Maxima perguntar o sinal de algo, não fica parado
    finally:
        try:
            arq.unlink()
        except OSError:
            pass
    if so is None:
        return {'ok': False, 'erro': 'Passou do limite de %d s e foi interrompido (o Maxima pode ter feito uma pergunta, como o sinal de um parâmetro: declare antes com assume).' % tempo, 'segundos': round(t, 2)}
    so = so.replace('\r', '')
    # o Maxima às vezes pergunta o sinal de algo. Um resultado obtido com uma resposta automática seria um palpite escondido: é descartado
    pergunta = re.search(r'(?m)^((?:Is|Would) .+\?)\s*$', so)
    if pergunta:
        return {'ok': False, 'erro': 'O Maxima precisa de uma hipótese e perguntou: "%s" Escreva a resposta no campo "hipóteses" (por exemplo n > 0, ou equal(n, -1)) e calcule de novo.' % pergunta.group(1), 'segundos': round(t, 2)}
    erro = _erros_maxima(se + ('\n' + so if re.search(r'incorrect syntax', so) else ''))
    if expressao:
        m = re.search(r'<<R>>[ \t]*\n(.*?)\n[ \t]*<<T>>[ \t]*\n(.*?)\n[ \t]*<<F>>', so, re.S)          # o print do Maxima deixa um espaço no fim
        if m:
            return {'ok': True, 'texto': ''.join(m.group(1).split('\n')).strip(), 'latex': limpa_latex(' '.join(m.group(2).split('\n'))), 'segundos': round(t, 2)}
        return {'ok': False, 'erro': erro or 'O Maxima não conseguiu fazer a conta.', 'segundos': round(t, 2)}
    # programa livre: tira o cabeçalho do batch e o eco do nome do arquivo
    linhas = so.split('\n')
    for i, l in enumerate(linhas):
        if l.strip() == 'simp:true':
            linhas = linhas[i + 1:]
            break
    texto = '\n'.join(l for l in linhas if not l.strip().strip('"').endswith('.mac')).strip()
    if erro:
        return {'ok': False, 'erro': erro, 'texto': texto, 'segundos': round(t, 2)}
    return {'ok': True, 'texto': texto, 'latex': '', 'segundos': round(t, 2)}


# ---------------------------------------------------------------- operações prontas
FUNCOES = r'\b(sin|cos|tan|sec|csc|cot|asin|acos|atan|sinh|cosh|tanh|exp|ln|log|sqrt|abs|gamma)\s*\('
OPERACOES = [
    ('simplificar', 'Simplificar', ['expr']), ('expandir', 'Expandir', ['expr']), ('fatorar', 'Fatorar', ['expr']),
    ('derivar', 'Derivar', ['expr', 'var', 'ordem']), ('integrar', 'Integral indefinida', ['expr', 'var']), ('definida', 'Integral definida', ['expr', 'var', 'a', 'b']),
    ('limite', 'Limite', ['expr', 'var', 'a']), ('resolver', 'Resolver equação', ['expr', 'var']), ('sistema', 'Resolver sistema', ['expr', 'var']),
    ('taylor', 'Série de Taylor', ['expr', 'var', 'a', 'ordem']), ('edo', 'Equação diferencial (em y)', ['expr']),
    ('determinante', 'Matriz: determinante', ['expr']), ('inversa', 'Matriz: inversa', ['expr']), ('autovalores', 'Matriz: autovalores', ['expr']),
    ('fatorar_inteiro', 'Inteiro: fatorar', ['expr']), ('primo', 'Inteiro: é primo?', ['expr']), ('mdc', 'Inteiros: MDC', ['a', 'b']),
]


def _traduz(texto, motor):
    """a mesma escrita (pi, e, i, inf, ln) na linguagem de cada programa"""
    s = (texto or '').strip()
    if motor == 'maxima':
        s = re.sub(r'(?<![%\w])pi\b', '%pi', s)
        s = re.sub(r'(?<![%\w.])e(?=\s*\^|\b)(?![\w(])', '%e', s)
        s = re.sub(r'(?<![%\w])i\b(?!\w|\()', '%i', s)
        s = re.sub(r'-\s*inf\b', 'minf', s)
        s = re.sub(r'\+\s*inf\b', 'inf', s)
        return re.sub(r'\bln\s*\(', 'log(', s)
    if motor == 'giac':
        return re.sub(r'\blog\s*\(', 'ln(', s)
    s = re.sub(r'(?<![\w])pi\b', 'Pi', s)
    s = re.sub(r'(?<![\w.])e\s*\^', 'exp(1)^', s)
    s = re.sub(r'(?<![\w])i\b(?!\w|\()', 'I', s)
    s = re.sub(r'-\s*inf\b', '-oo', s)
    s = re.sub(r'\+?\s*\binf\b', '+oo', s)
    return re.sub(r'\bln\s*\(', 'log(', s)


def _lista(texto):
    return [x.strip() for x in re.split(r';|\n', texto or '') if x.strip()]


def _matriz(texto, motor):
    linhas = [[_traduz(c, motor) for c in l.split(',') if c.strip()] for l in _lista(texto)]
    if not linhas or len({len(l) for l in linhas}) != 1:
        raise ValueError('Escreva a matriz com as colunas separadas por vírgula e as linhas por ponto e vírgula, por exemplo 1,2; 3,4')
    if motor == 'maxima':
        return 'matrix(%s)' % ', '.join('[%s]' % ', '.join(l) for l in linhas)
    if motor == 'giac':
        return '[%s]' % ','.join('[%s]' % ','.join(l) for l in linhas)
    return '[%s]' % ';'.join(','.join(l) for l in linhas)


def comando(operacao, motor, campos):
    """{'cmd': ...} ou {'nao': motivo}; levanta ValueError se faltar um campo"""
    c = {k: str(v or '').strip() for k, v in (campos or {}).items()}
    precisa = dict((o, f) for o, _, f in OPERACOES).get(operacao)
    if precisa is None:
        raise ValueError('operação desconhecida')
    for k in precisa:
        if k in ('expr', 'a', 'b') and not c.get(k):
            raise ValueError('Preencha o campo "%s".' % {'expr': 'expressão', 'a': 'a (ou ponto)', 'b': 'b'}[k])
    expr = c.get('expr', '')
    if any(len(v) > 4000 for v in c.values()) or any(ch in v for v in c.values() for ch in '"\\`$'):
        raise ValueError('Os campos não aceitam aspas, barra invertida, crase ou $.')
    for v in c.values():          # há programa que "completa" um parêntese esquecido e responde, calado, outra conta
        pilha = []
        for ch in v:
            if ch in '([{':
                pilha.append(ch)
            elif ch in ')]}' and (not pilha or pilha.pop() != '([{'[')]}'.index(ch)]):
                raise ValueError('Há parênteses ou colchetes fora de lugar em "%s".' % v[:80])
        if pilha:
            raise ValueError('Falta fechar parêntese ou colchete em "%s".' % v[:80])
    var = c.get('var') or 'x'
    if operacao != 'sistema' and not re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,20}', var):
        raise ValueError('A variável deve ser um nome simples, como x.')
    ordem = c.get('ordem') or ('5' if operacao == 'taylor' else '1')
    if not re.fullmatch(r'\d{1,3}', ordem) or not 1 <= int(ordem) <= 60:
        raise ValueError('A ordem deve ser um número de 1 a 60.')
    T = lambda s: _traduz(s, motor)
    e = T(expr)
    a, b = T(c.get('a', '')), T(c.get('b', ''))
    transc = bool(re.search(FUNCOES, expr, re.I))
    so_poli = {'nao': 'O PARI/GP trata funções como sin e exp como séries de potências; use o Maxima ou o Giac.'}
    sem = {'nao': 'O PARI/GP não tem esta operação em forma simbólica.'}
    if operacao in ('determinante', 'inversa', 'autovalores'):
        m = _matriz(expr, motor)
        return {'cmd': {'maxima': {'determinante': 'determinant(%s)', 'inversa': 'invert(%s)', 'autovalores': 'eigenvalues(%s)'},
                        'giac': {'determinante': 'det(%s)', 'inversa': 'inv(%s)', 'autovalores': 'eigenvals(%s)'},
                        'pari': {'determinante': 'matdet(%s)', 'inversa': '(%s)^(-1)', 'autovalores': 'polroots(charpoly(%s))'}}[motor][operacao] % m}
    if operacao in ('fatorar_inteiro', 'primo'):
        if not re.fullmatch(r'[0-9+\-*/^() ]{1,2000}', expr):
            raise ValueError('Aqui vale um número inteiro (pode usar contas, como 2^64-1).')
        return {'cmd': {'maxima': {'fatorar_inteiro': 'factor(%s)', 'primo': 'primep(%s)'}, 'giac': {'fatorar_inteiro': 'ifactor(%s)', 'primo': 'isprime(%s)'},
                        'pari': {'fatorar_inteiro': 'factor(%s)', 'primo': 'isprime(%s)'}}[motor][operacao] % e}
    if operacao == 'mdc':
        return {'cmd': 'gcd(%s, %s)' % (a, b)}
    if operacao == 'edo':
        if motor == 'pari':
            return sem
        if motor == 'giac':
            return {'cmd': 'desolve(%s, x, y)' % e}
        m = e.replace("y''", "'diff(y,x,2)").replace("y'", "'diff(y,x)")
        return {'cmd': 'ode2(%s, y, x)' % m}
    if operacao == 'sistema':
        eqs, vs = [T(q) for q in _lista(expr)], [v.strip() for v in (c.get('var') or 'x, y').split(',') if v.strip()]
        if not eqs or not all(re.fullmatch(r'[A-Za-z][A-Za-z0-9_]{0,20}', v) for v in vs):
            raise ValueError('Escreva as equações separadas por ; e as variáveis separadas por vírgula.')
        return sem if motor == 'pari' else {'cmd': 'solve([%s], [%s])' % (', '.join(eqs), ', '.join(vs))}
    if motor == 'maxima':
        m = {'simplificar': 'fullratsimp(trigsimp(%s))' % e, 'expandir': 'expand(%s)' % e, 'fatorar': 'factor(%s)' % e,
             'derivar': 'diff(%s, %s, %s)' % (e, var, ordem), 'integrar': 'integrate(%s, %s)' % (e, var), 'definida': 'integrate(%s, %s, %s, %s)' % (e, var, a, b),
             'limite': 'limit(%s, %s, %s)' % (e, var, a), 'resolver': 'solve(%s, %s)' % (e, var), 'taylor': 'taylor(%s, %s, %s, %s)' % (e, var, a, ordem)}
    elif motor == 'giac':
        m = {'simplificar': 'simplify(%s)' % e, 'expandir': 'expand(%s)' % e, 'fatorar': 'factor(%s)' % e,
             'derivar': 'diff(%s, %s, %s)' % (e, var, ordem), 'integrar': 'integrate(%s, %s)' % (e, var), 'definida': 'integrate(%s, %s, %s, %s)' % (e, var, a, b),
             'limite': 'limit(%s, %s, %s)' % (e, var, a), 'resolver': 'solve(%s, %s)' % (e, var), 'taylor': 'convert(series(%s, %s=%s, %s), polynom)' % (e, var, a, ordem)}
    else:
        if operacao == 'definida':
            if 'oo' in a + ' ' + b:
                return {'nao': 'Com limite infinito, o PARI/GP exige dizer como a função decai; use o Maxima ou o Giac.'}
            return {'cmd': 'intnum(%s = %s, %s, %s)' % (var, a, b, e), 'nota': 'cálculo numérico'}
        if operacao == 'limite':
            return sem
        if transc:
            return so_poli
        if operacao == 'integrar' and any(re.search(r'(?<![A-Za-z])%s(?![A-Za-z0-9_])' % var, parte) for parte in re.split(r'/', expr)[1:]):
            return {'nao': 'No PARI/GP a integral formal serve para polinômios; com a variável no denominador, use o Maxima ou o Giac.'}
        d = e
        for _ in range(int(ordem)):
            d = "deriv(%s, '%s)" % (d, var)
        if operacao == 'resolver':
            partes = e.split('=')
            if len(partes) > 2:
                raise ValueError('Escreva uma equação só.')
            poli = '(%s) - (%s)' % (partes[0], partes[1]) if len(partes) == 2 else e
            return {'cmd': 'polroots(%s)' % poli, 'nota': 'raízes numéricas de polinômio'}
        if operacao == 'taylor' and a not in ('0', ''):
            return {'nao': 'No PARI/GP, esta guia só faz a série em torno de 0.'}
        m = {'simplificar': e, 'expandir': e, 'fatorar': 'factor(%s)' % e, 'derivar': d, 'integrar': "intformal(%s, '%s)" % (e, var), 'taylor': '(%s) + O(%s^%d)' % (e, var, int(ordem) + 1)}
    return {'cmd': m[operacao]}


def calcula(motor, corpo):
    """corpo = {operacao, campos, hipoteses} (operação pronta) ou {codigo} (livre); só PARI e Maxima (o Giac roda no navegador)"""
    tempo = max(5, min(300, int(corpo.get('tempo') or 60)))
    if 'codigo' in corpo:
        cod = str(corpo['codigo'])[:20000]
        return roda_pari(cod, tempo) if motor == 'pari' else roda_maxima(cod, tempo)
    g = comando(corpo.get('operacao'), motor, corpo.get('campos'))
    if 'nao' in g:
        return {'ok': False, 'nao': True, 'erro': g['nao']}
    hip = [h for h in _lista(str(corpo.get('hipoteses') or '')) if not any(ch in h for ch in '"\\`$()')]
    if motor == 'pari':
        r = roda_pari(g['cmd'], tempo)
    else:
        cmd = g['cmd']
        if hip:
            cmd = '(assume(%s), %s)' % (', '.join(_traduz(h, 'maxima') for h in hip), cmd)
        r = roda_maxima(cmd, tempo, expressao=True)
    r['cmd'] = g['cmd']
    r['nota'] = g.get('nota', '')
    return r


def trata(met, rota, corpo):
    """rotas /api/algebra/...: (status, dados)"""
    if rota == 'estado' and met == 'GET':
        return 200, dict(estado(), operacoes=[{'id': o, 'nome': n, 'campos': f} for o, n, f in OPERACOES])
    if met != 'POST':
        return 404, {'erro': 'rota desconhecida'}
    ident = str(corpo.get('id') or '')
    try:
        if rota == 'instalar':
            return 200, {'ok': True, 'job': instalar(ident)}
        if rota == 'cancelar':
            cancelar(ident)
            return 200, {'ok': True}
        if rota == 'remover':
            remover(ident)
            return 200, {'ok': True}
        if rota == 'comandos':
            saida = {}
            for m in ('giac', 'maxima', 'pari'):
                saida[m] = comando(corpo.get('operacao'), m, corpo.get('campos'))
            return 200, {'ok': True, 'comandos': saida}
        if rota == 'calcular' and corpo.get('motor') in ('pari', 'maxima'):
            return 200, calcula(corpo['motor'], corpo)
    except ValueError as e:
        return 200, {'ok': False, 'erro': str(e)}
    return 404, {'erro': 'rota desconhecida'}
