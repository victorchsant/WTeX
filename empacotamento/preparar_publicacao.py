# -*- coding: utf-8 -*-
"""Prepara tudo o que vai para o GitHub, numa pasta FORA do projeto (nada é publicado nem criado dentro dele):
  <destino>/repositorio/                    a árvore que vai para o Git (só o que o .gitignore aceita; inclui testes e empacotamento)
  <destino>/WTeX-<versão>-arquivos-soltos.zip   para baixar, descompactar e usar (instalar.bat / instalar.sh), sem testes
  <destino>/WTeX-Eco-Setup-<versão>.exe         o instalador do Windows (gere antes: python empacotamento/windows/gera_instalador.py)
  <destino>/PUBLICAR.md                     o passo a passo para publicar
Uso:  python empacotamento/preparar_publicacao.py [destino]     (padrão: ../WTeX-para-publicar, ao lado do projeto)"""
import json
import re
import shutil
import sys
import zipfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
RAIZ = AQUI.parent
sys.path.insert(0, str(AQUI / 'windows'))
import gera_instalador as G  # noqa: E402

SEM_TESTES = ('testes/', 'desenvolvimento/', '.github/', 'docs/gifs/')          # os GIFs ficam só no repositório (o README os mostra)


def main():
    destino = Path(sys.argv[1]) if len(sys.argv) > 1 else RAIZ.parent / 'WTeX-para-publicar'
    versao = re.match(r'[\d.]+', json.loads((RAIZ / 'app' / 'sobre.json').read_text(encoding='utf-8'))['versao']).group(0)
    lista = [f for f in G.arquivos_do_git() if not G.PROIBIDOS.search(f)]
    ruins = [f for f in G.arquivos_do_git() if G.PROIBIDOS.search(f)]
    assert not ruins, ruins
    if destino.exists():
        shutil.rmtree(destino / 'repositorio', ignore_errors=True)
    (destino / 'repositorio').mkdir(parents=True, exist_ok=True)
    for f in lista:
        d = destino / 'repositorio' / f
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(RAIZ / f, d)
    zpath = destino / ('WTeX-Eco-%s-arquivos-soltos.zip' % versao)
    with zipfile.ZipFile(zpath, 'w', zipfile.ZIP_DEFLATED) as z:
        for f in lista:
            if not f.startswith(SEM_TESTES):
                z.write(RAIZ / f, 'WTeX-Eco-%s/%s' % (versao, f))
    exe = G.SAIDA / ('WTeX-Eco-Setup-%s.exe' % versao)
    if exe.is_file():
        shutil.copy2(exe, destino / exe.name)
    (destino / 'PUBLICAR.md').write_text(PUBLICAR.replace('VERSAO', versao), encoding='utf-8')
    print('repositorio: %d arquivos | zip: %.1f MB | instalador: %s' % (len(lista), zpath.stat().st_size / 1e6, 'sim' if exe.is_file() else 'NÃO (gere antes)'))
    print('destino:', destino)


PUBLICAR = """# Como publicar o WTeX VERSAO (nada disto foi feito ainda)

1. No GitHub, crie um repositório vazio chamado `WTeX-Eco` (sem README nem licença).
2. Na pasta `repositorio`:
   ```
   git init -b main
   git add .
   git commit -m "WTeX VERSAO"
   git remote add origin https://github.com/SEU-USUARIO/WTeX-Eco.git
   git push -u origin main
   ```
3. Em Releases > Novo release (tag `vVERSAO`), anexe `WTeX-Eco-Setup-VERSAO.exe` e `WTeX-Eco-VERSAO-arquivos-soltos.zip`.
4. Preencha `repositorio` e `contato` em `app/sobre.json` se quiser (hoje estão vazios).
5. O GitHub Actions (`.github/workflows/testes.yml`) roda um teste simulado de Linux a cada envio; é o primeiro teste "de verdade" em Linux.

Antes de publicar: o instalador não foi testado num Windows limpo, e o Linux/macOS não foi testado em máquina real.
"""

if __name__ == '__main__':
    main()
