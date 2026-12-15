# -*- coding: utf-8 -*-
"""Prepara o Python do WTeX instalado: cria o ambiente próprio (pasta ambiente\\) e instala as bibliotecas dos recursos escolhidos.

O ambiente enxerga o que já existe no Python do computador (--system-site-packages), então o que já está instalado não é baixado
de novo. Tudo vem das fontes oficiais pelo pip. Pode rodar de novo quando quiser, para reparar ou acrescentar recursos.
  python prepara_ambiente.py [--raiz PASTA] [--componentes "editor,biblioteca,biblioteca\\ocr"] [--simular] [--sem-pip] [--sem-pausa]
Sem --componentes, repete a última escolha. --simular só mostra o que faria; --sem-pip cria o ambiente sem baixar nada.
"""
import argparse
import json
import subprocess
import sys
import venv
from datetime import datetime
from pathlib import Path

AQUI = Path(__file__).resolve().parent


def principal():
    ap = argparse.ArgumentParser()
    ap.add_argument('--raiz', default=str(AQUI.parent.parent))
    ap.add_argument('--componentes')
    ap.add_argument('--simular', action='store_true')
    ap.add_argument('--sem-pip', action='store_true')
    ap.add_argument('--sem-pausa', action='store_true')
    a = ap.parse_args()
    raiz = Path(a.raiz).resolve()
    tabela = {c['nome']: c for c in json.loads((AQUI / 'componentes.json').read_text(encoding='utf-8'))['componentes']}
    escolha = raiz / 'componentes_instalados.json'
    if a.componentes is not None:
        nomes = [n.strip() for n in a.componentes.split(',') if n.strip()]
    else:
        try:
            nomes = json.loads(escolha.read_text(encoding='utf-8'))
        except (OSError, ValueError):
            nomes = []
    nomes = ['editor'] + [n for n in nomes if n in tabela and n != 'editor']

    registro = None if a.simular else open(raiz / 'instalacao.log', 'a', encoding='utf-8')

    def diz(texto=''):
        print(texto, flush=True)
        if registro:
            registro.write(texto + '\n')
            registro.flush()

    def roda(cmd):
        diz('> ' + ' '.join(cmd))
        if a.simular:
            return True
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace')
        for linha in p.stdout:
            diz('  ' + linha.rstrip())
        return p.wait() == 0

    diz('=== WTeX: preparando o ambiente (%s) ===' % datetime.now().strftime('%d/%m/%Y %H:%M'))
    diz('Python: %s (%s)' % (sys.version.split()[0], sys.executable))
    diz('Pasta : %s' % raiz)
    if sys.version_info < (3, 10):
        diz('O WTeX precisa do Python 3.10 ou mais novo.')
        return fim(1, a, registro)
    if not a.simular:
        escolha.write_text(json.dumps(nomes, ensure_ascii=False), encoding='utf-8')

    amb = raiz / 'ambiente'
    py = amb / 'Scripts' / 'python.exe'
    if not py.is_file():
        diz('\n[ambiente] criando o ambiente próprio do WTeX…')
        if not a.simular:
            try:
                venv.create(str(amb), system_site_packages=True, with_pip=True)
            except Exception as e:
                diz('Não consegui criar o ambiente: %s' % e)
                return fim(1, a, registro)
    if a.sem_pip:
        diz('Ambiente criado. Nada foi baixado (--sem-pip).')
        return fim(0, a, registro)
    pip = [str(py), '-m', 'pip', 'install', '--disable-pip-version-check', '--prefer-binary']
    falhas = []
    diz('\n[WTeX Editor] bibliotecas necessárias…')
    if not roda(pip + ['-r', str(raiz / 'requirements.txt')]):
        falhas.append('bibliotecas necessárias do editor')
    diz('\n[WTeX Editor] janela do programa…')
    if not roda(pip + ['--upgrade', '--target', str(raiz / 'app' / 'libs'), '-r', str(raiz / 'requirements-janela.txt')]):
        diz('Sem a janela própria, o WTeX abre no Edge ou no Chrome.')
    for nome in nomes:
        c = tabela[nome]
        if not c['pip']:
            continue
        diz('\n[%s]' % c['texto'])
        limite = c.get('python_abaixo_de')
        if limite and sys.version_info[:2] >= tuple(int(x) for x in limite.split('.')):
            diz('Aviso: parte deste recurso pode não existir para o Python %d.%d (precisa ser anterior ao %s).' % (*sys.version_info[:2], limite))
        if not roda(pip + c['pip']):
            falhas.append(c['texto'])          # um recurso que falha não impede os outros
            continue
        for extra in c.get('depois', []):
            if not roda([str(py)] + extra):
                falhas.append(c['texto'] + ' (passo final)')
    diz('')
    if falhas:
        diz('NÃO foi possível instalar: ' + '; '.join(falhas) + '.')
        diz('O restante continua valendo. Confira a internet e use "Reparar ou acrescentar recursos" no menu Iniciar. Detalhes em instalacao.log.')
    else:
        diz('Tudo pronto.')
    return fim(1 if falhas else 0, a, registro)


def fim(codigo, a, registro):
    if registro:
        registro.close()
    if codigo and not a.sem_pausa and not a.simular:
        try:
            input('\nPressione Enter para fechar…')
        except EOFError:
            pass
    return codigo


if __name__ == '__main__':
    try:
        sys.stdout.reconfigure(errors='replace')
    except (AttributeError, ValueError):
        pass
    sys.exit(principal())
