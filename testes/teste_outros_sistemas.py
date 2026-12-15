# -*- coding: utf-8 -*-
"""Simula Linux e macOS para o que muda fora do Windows (app/outros_sistemas.py). Nenhuma janela aparece: o tkinter é um falso.
Isto NÃO substitui um teste num computador com esses sistemas."""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
W = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(W / 'app'))
import outros_sistemas as O  # noqa: E402

falhas = feitos = 0


def ok(cond, nome, extra=''):
    global falhas, feitos
    feitos += 1
    if not cond:
        falhas += 1
        print('FALHOU:', nome, extra)


# 1) no Windows nada muda; fora dele a prioridade vira 0 (qualquer outro número daria erro)
if sys.platform == 'win32':
    ok(O.PRIORIDADE_BAIXA == 0x00004000, 'no Windows a prioridade baixa é a mesma de antes', O.PRIORIDADE_BAIXA)
codigo = (W / 'app' / 'outros_sistemas.py').read_text(encoding='utf-8')
ok("getattr(subprocess, 'BELOW_NORMAL_PRIORITY_CLASS', 0)" in codigo, 'fora do Windows a prioridade é 0')
for rel in ['app/%s' % p.name for p in (W / 'app').glob('*.py')] + ['app/lrender/rotas.py']:
    t = (W / rel).read_text(encoding='utf-8')
    ok(not re.search(r'creationflags=[^\n]*0x0', t), 'sem número do Windows em creationflags', rel)
    if rel != 'app/outros_sistemas.py':
        ok('os.startfile' not in t, 'sem os.startfile direto', rel)

# 2) abrir no programa padrão
pedidos = []
tinha, popen, mac = getattr(os, 'startfile', None), O.subprocess.Popen, O.MAC
try:
    if tinha:
        del os.startfile
    O.subprocess.Popen = lambda cmd, **kw: pedidos.append(cmd)
    for eh_mac, programa in ((False, 'xdg-open'), (True, 'open')):
        O.MAC = eh_mac
        pedidos.clear(); O.abre_no_sistema('/tmp/um arquivo ção.pdf')
        ok(pedidos == [[programa, '/tmp/um arquivo ção.pdf']], 'abre com ' + programa, pedidos)
finally:
    O.subprocess.Popen, O.MAC = popen, mac
    if tinha:
        os.startfile = tinha

# 3) as janelas de abrir e salvar, com um tkinter falso que anota o que recebeu
falso = Path(tempfile.mkdtemp(prefix='wtex_tk_'))
(falso / 'tkinter').mkdir()
(falso / 'tkinter' / '__init__.py').write_text('class Tk:\n    def withdraw(self): pass\n    def attributes(self, *a): pass\n    def destroy(self): pass\n', encoding='utf-8')
(falso / 'tkinter' / 'filedialog.py').write_text('''import json, os
def _a(nome, kw, volta):
    kw.pop('parent', None)
    open(os.environ['TK_LOG'], 'a', encoding='utf-8').write(json.dumps([nome, kw]) + '\\n')
    return '' if os.environ.get('TK_CANCELA') else volta
def askdirectory(**kw): return _a('pasta', kw, '/home/a/Documentos')
def asksaveasfilename(**kw): return _a('salvar', kw, '/home/a/artigo ção.tex')
def askopenfilenames(**kw): return _a('varios', kw, ('/home/a/um.tex', '/home/a/dois.tex'))
def askopenfilename(**kw): return _a('um', kw, '/home/a/s.wtexsessao')
''', encoding='utf-8')
os.environ.update(PYTHONPATH=str(falso), TK_LOG=str(falso / 'log.txt'))
FILTRO = 'Documentos LaTeX (*.tex)|*.tex|Todos os arquivos (*.*)|*.*'
ok(O.tipos_do_filtro(FILTRO) == [['Documentos LaTeX', ['*.tex']], ['Todos os arquivos', ['*']]], 'filtro convertido', O.tipos_do_filtro(FILTRO))
ok(O.dialogo(False, '/home/a', '', 'tex', FILTRO) == '/home/a/um.tex\n/home/a/dois.tex', 'abrir vários: um por linha')
ok(O.dialogo(True, '/home/a', "o'artigo.tex", 'tex', FILTRO) == '/home/a/artigo ção.tex', 'salvar com acento e apóstrofo')
ok(O.dialogo(False, '/home/a', '', 'pasta', '') == '/home/a/Documentos', 'escolher pasta')
ok(O.dialogo(False, '/home/a', '', 'wtexsessao', FILTRO) == '/home/a/s.wtexsessao', 'sessão: um arquivo só')
os.environ['TK_CANCELA'] = '1'
ok(O.dialogo(False, '/home/a', '', 'tex', FILTRO) == '', 'cancelar devolve vazio')
del os.environ['TK_CANCELA']
log = [json.loads(x) for x in (falso / 'log.txt').read_text(encoding='utf-8').splitlines()]
ok([x[0] for x in log] == ['varios', 'salvar', 'pasta', 'um', 'varios'], 'cada pedido usa a janela certa', [x[0] for x in log])
ok(log[1][1].get('initialfile') == "o'artigo.tex" and log[1][1].get('defaultextension') == '.tex', 'nome e extensão sugeridos', log[1])
del os.environ['PYTHONPATH']

# 4) scripts: fim de linha do Unix e sintaxe
for f in sorted((W / 'empacotamento').glob('*/*.sh')):
    ok(b'\r' not in f.read_bytes(), 'sem CR em ' + f.name)
    try:
        r = subprocess.run(['sh', '-n', str(f)], capture_output=True)
        ok(r.returncode == 0, 'sintaxe de ' + f.name, r.stderr[:200])
    except OSError:
        pass          # sem "sh" neste computador
ok(len(list((W / 'empacotamento').glob('*/*.sh'))) == 4, 'os quatro scripts existem')

print('outros sistemas: %d verificações, %d falha(s)' % (feitos, falhas))
sys.exit(1 if falhas else 0)
