"""revisão de privacidade antes do 1º commit: procura, só nos arquivos que IRIAM para o repositório (respeita o .gitignore
simples deste projeto), os termos passados e padrões de e-mail, chave de API e caminho de usuário. Mostra arquivo e quantidade.
  python privacidade.py "Meu Nome" meuusuario ...      (--linhas mostra os números das linhas)"""
import fnmatch
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
RAIZ = Path(__file__).resolve().parents[2]
linhas_tambem = '--linhas' in sys.argv
termos = [a for a in sys.argv[1:] if not a.startswith('--')]


def regras():
    g = RAIZ / '.gitignore'
    out = []
    if g.exists():
        for l in g.read_text(encoding='utf-8').splitlines():
            l = l.strip()
            if l and not l.startswith('#'):
                out.append((l.startswith('!'), l.lstrip('!')))
    return out


def ignorado(rel, rs):
    fora = False
    partes = rel.split('/')
    for nega, pad in rs:
        if pad.endswith('/'):
            p = pad.rstrip('/')
            casa = any(fnmatch.fnmatch('/'.join(partes[:i]), p) for i in range(1, len(partes))) or ('/' not in p and any(fnmatch.fnmatch(x, p) for x in partes[:-1]))
        else:
            casa = fnmatch.fnmatch(rel, pad) or ('/' not in pad and fnmatch.fnmatch(partes[-1], pad))
        if casa:
            fora = not nega
    return fora


PADROES = {'e-mail': re.compile(r'[\w.+-]+@(?:gmail|hotmail|outlook|yahoo|live)\.\w+', re.I),
           'chave de API': re.compile(r'\b(?:sk-ant-[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9]{32,}|AIza[0-9A-Za-z_-]{35}|ghp_[A-Za-z0-9]{36})\b'),
           'caminho de usuário': re.compile(r'[A-Za-z]:(?:\\\\|\\|/)+Users(?:\\\\|\\|/)+(?!x\b|NOME|usuario|<)[^\\/"\'\s%]+', re.I)}
for t in termos:
    PADROES['"%s"' % t] = re.compile(re.escape(t), re.I)

rs = regras()
total, vistos, bin_ = {}, 0, []
def arquivos():
    import os
    for pasta, subs, nomes in os.walk(RAIZ):
        base = Path(pasta).relative_to(RAIZ).as_posix()
        base = '' if base == '.' else base + '/'
        subs[:] = [s for s in subs if s != '.git' and not (base == '' and s == 'dados') and not ignorado(base + s + '/_', rs)]          # não entra no que é ignorado
        for n in nomes:
            yield Path(pasta) / n


for f in sorted(arquivos()):
    rel = f.relative_to(RAIZ).as_posix()
    if ignorado(rel, rs) or rel.endswith('privacidade.py') or f.stat().st_size > 20_000_000:
        continue
    vistos += 1
    bruto = f.read_bytes()
    texto = bruto.decode('utf-8', 'ignore')
    for nome, pad in PADROES.items():
        achados = list(pad.finditer(texto))
        if achados:
            extra = ''
            if linhas_tambem:
                extra = ' linhas ' + ','.join(sorted({str(texto.count('\n', 0, m.start()) + 1) for m in achados}, key=int)[:8])
            total.setdefault(nome, []).append('%s (%d)%s' % (rel, len(achados), extra))
    if f.suffix.lower() in ('.pdf', '.png', '.jpg', '.gz', '.dll', '.exe', '.onnx'):
        bin_.append(rel)
print('%d arquivos iriam para o repositório (%s .gitignore)' % (vistos, 'com' if rs else 'SEM'))
for nome, lista in total.items():
    print('\n%s: %d arquivo(s)' % (nome, len(lista)))
    for x in lista:
        print('   ', x)
if not total:
    print('nada encontrado')
print('\narquivos binários que iriam junto (conferir um a um; o texto dentro de PDF compactado NÃO é lido): %d' % len(bin_))
for x in bin_[:40]:
    print('   ', x)
