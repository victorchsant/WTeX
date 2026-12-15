# -*- coding: utf-8 -*-
"""Monta o instalador do Windows.
  python empacotamento\\windows\\gera_instalador.py              instalador de verdade
  python empacotamento\\windows\\gera_instalador.py --teste      ensaio: outra identidade e extensões inventadas (.tex-wtt …)
  ...  --so-palco                                                só copia os arquivos e confere, sem compilar

O pacote leva SOMENTE o que iria para o Git (respeita o .gitignore), menos testes e ferramentas de desenvolvimento. Assim nada
particular entra no instalador. Precisa do git e do Inno Setup 6. A versão vem de app/sobre.json (um lugar só).
"""
import argparse
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent.parent
SAIDA = AQUI / 'saida'

FORA_DO_PACOTE = ('testes/', 'desenvolvimento/', 'empacotamento/', 'docs/gifs/', '.git')          # os GIFs são só da página do GitHub (22 MB)
DENTRO_DO_PACOTE = ('empacotamento/windows/prepara_ambiente.py', 'empacotamento/windows/componentes.json')
PROIBIDOS = re.compile(r'(^|/)(particular|dados|libs|ambiente|modelos_ocr|modelos_traducao|__pycache__)/|\.(log|db|legado|exe|bak)$|(^|/)caminhos\.json$')


def arquivos_do_git():
    """a lista de arquivos que o git aceitaria, usando um repositório temporário fora do projeto (nada é criado dentro dele)"""
    with tempfile.TemporaryDirectory(prefix='wtex_git_') as tmp:
        subprocess.run(['git', 'init', '-q', '--bare', tmp], check=True)
        r = subprocess.run(['git', '--git-dir', tmp, '--work-tree', str(RAIZ), '-c', 'core.bare=false', '-c', 'core.quotepath=false', '-c', 'core.autocrlf=false',
                            'ls-files', '--others', '--exclude-standard', '-z'], cwd=str(RAIZ), capture_output=True, check=True)
    return sorted(x for x in r.stdout.decode('utf-8').split('\0') if x)


def monta_palco():
    palco = SAIDA / 'palco'
    shutil.rmtree(palco, ignore_errors=True)
    lista = [f for f in arquivos_do_git() if f in DENTRO_DO_PACOTE or not (f.startswith(FORA_DO_PACOTE) or f in ('instalar.bat', 'instalar.sh', 'iniciar.sh'))]          # instalar.bat é de quem usa a pasta do projeto
    ruins = [f for f in lista if PROIBIDOS.search(f)]
    if ruins:
        sys.exit('PAREI: arquivos que não podem ir no pacote: ' + ', '.join(ruins[:10]))
    for f in lista:
        d = palco / f
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(RAIZ / f, d)
    for essencial in ('app/servidor.py', 'app/caminhos.py', 'texanalyst/app/servidor.py', 'requirements.txt', 'LICENSE', 'WTeX.ico', 'exemplos/exemplo.tex', *DENTRO_DO_PACOTE):
        if essencial not in lista:
            sys.exit('PAREI: falta no pacote: ' + essencial)
    return palco, lista


def faz_icone_de_arquivo():
    """ícone dos arquivos do WTeX: uma folha com o logotipo"""
    destino = AQUI / 'arquivo_wtex.ico'
    if destino.is_file():
        return
    from PIL import Image, ImageDraw
    n = 256
    im = Image.new('RGBA', (n, n), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    folha = [(40, 8), (168, 8), (216, 56), (216, 248), (40, 248)]
    d.polygon(folha, fill=(255, 255, 255, 255))
    d.line(folha + [folha[0]], fill=(90, 100, 120, 255), width=6, joint='curve')
    d.polygon([(168, 8), (168, 56), (216, 56)], fill=(205, 212, 224, 255), outline=(90, 100, 120, 255))
    logo = Image.open(RAIZ / 'WTeX.png').convert('RGBA').resize((136, 136), Image.LANCZOS)
    im.alpha_composite(logo, (60, 88))
    im.save(destino, sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])


def gera_iss(teste):
    """componentes e associações a partir de componentes.json"""
    t = json.loads((AQUI / 'componentes.json').read_text(encoding='utf-8'))
    pref, suf = ('WTeXTeste', '-wtt') if teste else ('WTeX', '')
    l = ['; GERADO por gera_instalador.py a partir de componentes.json — não editar', '[Types]',
         'Name: "essencial"; Description: "Essencial (só o editor de documentos)"',
         'Name: "completa"; Description: "Completa (todos os recursos)"',
         'Name: "personalizada"; Description: "Personalizada"; Flags: iscustom', '', '[Components]']
    for c in t['componentes']:
        l.append('Name: "%s"; Description: "%s"; Types: %s%s' % (c['nome'], c['texto'], ' '.join(c['tipos']), '; Flags: fixed' if c.get('fixo') else ''))
    l += ['', '[Tasks]']
    for a in t['associacoes']:
        grupo = 'Arquivos do WTeX (abrem nele se nenhum outro programa os usar):' if a['propria'] else 'Colocar o WTeX em "Abrir com" (o programa padrão não é trocado):'
        l.append('Name: "assoc_%s"; Description: "%s"; GroupDescription: "%s"%s' % (a['ext'], a['texto'], grupo.replace('"', '""'), '' if a['marcada'] else '; Flags: unchecked'))
    l += ['', '[Registry]']
    reg = lambda chave, nome, valor, flags, tarefa, extra='': 'Root: HKA; Subkey: "%s"; ValueType: string; ValueName: "%s"; ValueData: "%s"; Flags: %s; Tasks: %s%s' % (chave, nome, valor, flags, tarefa, extra)
    for a in t['associacoes']:
        ext, pid, tarefa = '.' + a['ext'] + suf, '%s.%s' % (pref, a['ext']), 'assoc_' + a['ext']
        icone = '{app}\\arquivo_wtex.ico'
        cl = 'Software\\Classes\\' + pid
        l.append(reg(cl, '', a['texto'].replace(' (.%s)' % a['ext'], '') + (' (WTeX)' if not a['propria'] else ''), 'uninsdeletekey', tarefa))
        l.append(reg(cl + '\\DefaultIcon', '', icone, 'uninsdeletekey', tarefa))
        l.append(reg(cl + '\\shell\\open\\command', '', '""{app}\\ambiente\\Scripts\\pythonw.exe"" ""{app}\\app\\servidor.py"" ""%1""', 'uninsdeletekey', tarefa))
        l.append(reg('Software\\Classes\\' + ext + '\\OpenWithProgids', pid, '', 'uninsdeletevalue uninsdeletekeyifempty', tarefa))
        if a['propria']:
            l.append(reg('Software\\Classes\\' + ext, '', pid, 'uninsdeletevalue uninsdeletekeyifempty', tarefa, "; Check: SemDono('%s', '%s')" % (ext, pid)))
        else:
            l.append('Root: HKA; Subkey: "Software\\Classes\\%s"; Flags: uninsdeletekeyifempty; Tasks: %s' % (ext, tarefa))
        l.append(reg('Software\\%s\\Capabilities\\FileAssociations' % pref, ext, pid, 'uninsdeletevalue', tarefa))
    todas = ' or '.join('assoc_' + a['ext'] for a in t['associacoes'])
    l.append('Root: HKA; Subkey: "Software\\%s"; Flags: uninsdeletekeyifempty; Tasks: %s' % (pref, todas))
    l.append(reg('Software\\%s\\Capabilities' % pref, 'ApplicationName', pref, 'uninsdeletekey', todas))
    l.append(reg('Software\\%s\\Capabilities' % pref, 'ApplicationDescription', 'Editor de LaTeX e matemática', 'uninsdeletekey', todas))
    l.append(reg('Software\\RegisteredApplications', pref, 'Software\\%s\\Capabilities' % pref, 'uninsdeletevalue', todas))
    l += ['', '[Code]', 'function TemAssociacao: Boolean;', 'begin',
          "  Result := WizardIsTaskSelected('%s');" % "') or WizardIsTaskSelected('".join('assoc_' + a['ext'] for a in t['associacoes']), 'end;', '']
    (AQUI / 'gerado.iss').write_text('\n'.join(l), encoding='utf-8-sig')


def acha_iscc():
    for c in (shutil.which('iscc'), os.path.join(os.environ.get('LOCALAPPDATA', ''), 'Programs', 'Inno Setup 6', 'ISCC.exe'),
              r'C:\Program Files (x86)\Inno Setup 6\ISCC.exe', r'C:\Program Files\Inno Setup 6\ISCC.exe'):
        if c and os.path.isfile(c):
            return c
    sys.exit('Não achei o Inno Setup 6 (ISCC.exe).')


def principal():
    ap = argparse.ArgumentParser()
    ap.add_argument('--teste', action='store_true')
    ap.add_argument('--so-palco', action='store_true')
    a = ap.parse_args()
    sobre = json.loads((RAIZ / 'app' / 'sobre.json').read_text(encoding='utf-8'))
    m = re.match(r'\s*(\d+(?:\.\d+){0,3})', sobre.get('versao', ''))
    if not m:
        sys.exit('app/sobre.json precisa de uma "versao" que comece por número.')
    versao = m.group(1)
    SAIDA.mkdir(exist_ok=True)
    palco, lista = monta_palco()
    print('palco: %d arquivos, %.1f MB' % (len(lista), sum((palco / f).stat().st_size for f in lista) / 1e6))
    if a.so_palco:
        return
    faz_icone_de_arquivo()
    (AQUI / 'instalado.json').write_text(json.dumps({'versao': sobre['versao']}, ensure_ascii=False), encoding='utf-8')
    gera_iss(a.teste)
    cmd = [acha_iscc(), '/Qp', '/DVersao=' + versao, '/DVersaoTexto=' + sobre['versao'], '/DAutor=' + sobre.get('autor', 'WTeX'), '/DPalco=' + str(palco)]
    if a.teste:
        cmd.append('/DTeste')
    r = subprocess.run(cmd + [str(AQUI / 'wtex.iss')], cwd=str(AQUI))
    if r.returncode:
        sys.exit('O Inno Setup falhou (código %d).' % r.returncode)
    exe = SAIDA / ('%s-Setup-%s.exe' % ('WTeXTeste' if a.teste else 'WTeX-Eco', versao))
    print('instalador: %s (%.1f MB)' % (exe, exe.stat().st_size / 1e6))


if __name__ == '__main__':
    principal()
