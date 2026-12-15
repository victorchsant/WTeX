# -*- coding: utf-8 -*-
"""O que muda fora do Windows (Linux e macOS, suporte EXPERIMENTAL). No Windows nada daqui altera o comportamento.
Só biblioteca padrão."""
import json
import os
import subprocess
import sys

WINDOWS = sys.platform == 'win32'
MAC = sys.platform == 'darwin'

# número que só o Windows entende; nos outros sistemas, passar qualquer valor diferente de 0 em creationflags dá erro
PRIORIDADE_BAIXA = getattr(subprocess, 'BELOW_NORMAL_PRIORITY_CLASS', 0)


def abre_no_sistema(caminho):
    """abre um arquivo ou pasta no programa padrão"""
    if hasattr(os, 'startfile'):
        os.startfile(str(caminho))
        return
    subprocess.Popen(['open' if MAC else 'xdg-open', str(caminho)], stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


# a janela de escolha roda num processo à parte: o tkinter precisa estar na linha principal (no macOS, obrigatoriamente)
_JANELA = r'''
import json, sys
import tkinter
from tkinter import filedialog
p = json.loads(sys.argv[1])
raiz = tkinter.Tk(); raiz.withdraw()
try:
    raiz.attributes('-topmost', True)
except Exception:
    pass
op = {'parent': raiz, 'initialdir': p['pasta']}
if p['tipo'] == 'pasta':
    r = filedialog.askdirectory(title='Escolha a pasta', **op)
    r = [r] if r else []
else:
    op['filetypes'] = [tuple(x) for x in p['tipos']]
    if p['salvar']:
        r = filedialog.asksaveasfilename(initialfile=p['nome'], defaultextension=p['padrao'], **op)
        r = [r] if r else []
    elif p['varios']:
        r = list(filedialog.askopenfilenames(**op) or [])
    else:
        r = filedialog.askopenfilename(**op)
        r = [r] if r else []
raiz.destroy()
sys.stdout.buffer.write('\n'.join(r).encode('utf-8'))
'''


def tipos_do_filtro(filtro):
    """'Nome (*.a)|*.a;*.b|Todos os arquivos (*.*)|*.*'  ->  [['Nome', ['*.a', '*.b']], ['Todos os arquivos', ['*']]]"""
    partes, saida = filtro.split('|'), []
    for nome, mascaras in zip(partes[::2], partes[1::2]):
        saida.append([nome.split(' (')[0], ['*' if m == '*.*' else m for m in mascaras.split(';')]])
    return saida


def dialogo(salvar, pasta, nome, tipo, filtro):
    """o mesmo contrato da janela do Windows: os caminhos escolhidos, um por linha ('' se a pessoa cancelar)"""
    p = {'salvar': bool(salvar), 'pasta': pasta, 'nome': nome, 'tipo': tipo, 'padrao': '.' + tipo, 'varios': tipo != 'wtexsessao', 'tipos': tipos_do_filtro(filtro) if filtro else []}
    r = subprocess.run([sys.executable, '-c', _JANELA, json.dumps(p)], capture_output=True, timeout=600)
    if r.returncode != 0:
        raise RuntimeError('não consegui abrir a janela de arquivos. No Linux, instale o pacote do tkinter (por exemplo, python3-tk). ' + r.stderr.decode('utf-8', 'ignore')[-300:])
    return r.stdout.decode('utf-8', 'ignore').strip()


def navegadores_app():
    """navegadores que sabem abrir uma janela de aplicativo (sem abas), fora do Windows"""
    import shutil
    achados = [shutil.which(n) for n in ('google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge', 'microsoft-edge-stable')]
    if MAC:
        achados += ['/Applications/%s.app/Contents/MacOS/%s' % (n, n) for n in ('Google Chrome', 'Microsoft Edge', 'Chromium')]
    return [a for a in achados if a and os.path.exists(a)]
