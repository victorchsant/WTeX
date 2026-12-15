"""Modelos de teses/trabalhos de instituições: catálogo (modelos_instituicoes.json) + download sob demanda + criação do projeto."""
import json
import os
import re
import shutil
import subprocess
import urllib.request
import zipfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
CATALOGO = AQUI / 'modelos_instituicoes.json'
CACHE = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent / 'dados')) / 'modelos_cache'
UA = 'WTeX-modelos/1.0'


def _catalogo():
    return json.loads(CATALOGO.read_text(encoding='utf-8'))['modelos']


def lista():
    res = []
    for m in _catalogo():
        f = m.get('fonte') or {}
        zip_cache = CACHE / (m['id'] + '.zip')
        res.append(dict(m, so_link=(f.get('tipo') == 'link'), em_cache=zip_cache.exists()))
    return res


def _baixa(url, destino):
    """urllib primeiro; se falhar (SSL etc.), tenta o curl do sistema."""
    destino.parent.mkdir(parents=True, exist_ok=True)
    tmp = destino.with_suffix('.parte')
    try:
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=90) as r, open(tmp, 'wb') as o:
            shutil.copyfileobj(r, o)
    except Exception as e1:
        curl = shutil.which('curl')
        if not curl:
            raise RuntimeError('Não consegui baixar (%s) e o curl não está disponível.' % e1)
        r = subprocess.run([curl, '-L', '--fail', '--silent', '--show-error', '--max-time', '180', '-A', UA, '-o', str(tmp), url],
                           capture_output=True, timeout=200)
        if r.returncode != 0:
            tmp.unlink(missing_ok=True)
            raise RuntimeError('Falha no download: ' + (r.stderr.decode('utf-8', 'ignore').strip() or str(e1)))
    if not zipfile.is_zipfile(tmp):
        tmp.unlink(missing_ok=True)
        raise RuntimeError('O endereço não devolveu um .zip válido (a página pode ter mudado).')
    tmp.replace(destino)


def _pasta_livre(base):
    base = Path(base)
    if not base.exists() or not any(base.iterdir()):
        return base
    i = 2
    while Path('%s_%d' % (base, i)).exists():
        i += 1
    return Path('%s_%d' % (base, i))


def _seguro(destino, rel):
    alvo = (destino / rel).resolve()
    if destino.resolve() != alvo and destino.resolve() not in alvo.parents:
        raise RuntimeError('Caminho inseguro no zip: ' + rel)
    return alvo


def cria(id_, pasta_pai):
    m = next((x for x in _catalogo() if x['id'] == id_), None)
    if not m:
        raise RuntimeError('Modelo desconhecido.')
    f = m.get('fonte') or {}
    if f.get('tipo') == 'link':
        raise RuntimeError('Este modelo só é distribuído pelo site da instituição; abra a página, baixe o .zip e abra o .tex aqui.')
    pai = Path(pasta_pai)
    if not pai.is_dir():
        raise RuntimeError('A pasta escolhida não existe.')
    zip_cache = CACHE / (id_ + '.zip')
    if not zip_cache.exists():
        _baixa(f['zip'], zip_cache)
    destino = _pasta_livre(pai / re.sub(r'[^\w\-]+', '_', m['id']))
    destino.mkdir(parents=True, exist_ok=True)
    z = zipfile.ZipFile(zip_cache)
    nomes = [n for n in z.namelist() if not n.endswith('/')]
    n_arq = 0
    for reg in m.get('copiar') or [{'de': '', 'para': ''}]:
        de, para = reg.get('de', ''), reg.get('para', '')
        for n in nomes:
            if not n.startswith(de):
                continue
            rel = n[len(de):] if de.endswith('/') or not de else (para or Path(n).name)
            if de and not de.endswith('/'):
                if n != de:
                    continue
                rel = para or Path(n).name
            elif para:
                rel = para.rstrip('/') + '/' + rel
            if not rel or rel.startswith('/'):
                continue
            alvo = _seguro(destino, rel)
            alvo.parent.mkdir(parents=True, exist_ok=True)
            with z.open(n) as i, open(alvo, 'wb') as o:
                shutil.copyfileobj(i, o)
            n_arq += 1
    principal = destino / m['principal']
    if not principal.exists():
        achados = sorted(destino.rglob(Path(m['principal']).name))
        if achados:
            principal = achados[0]
        else:
            raise RuntimeError('Baixei o modelo, mas o arquivo principal (%s) não está nele; a fonte pode ter mudado.' % m['principal'])
    (destino / 'LEIA-ME_WTeX.txt').write_text(
        'Modelo: %s\nInstituição: %s\nSituação: %s\nLicença: %s\nFonte: %s\nPágina: %s\nCompilar com: %s (%s)\n'
        'Criado pelo WTeX a partir do modelo original; confira sempre as normas vigentes da instituição.\n' % (
            m['nome'], m['instituicao'], m['situacao'], m.get('licenca', ''), f.get('url') or f.get('zip', ''), m.get('pagina', ''),
            m.get('motor', 'pdflatex'), m.get('bibliografia', '')), encoding='utf-8')
    return {'pasta': str(destino), 'principal': str(principal), 'arquivos': n_arq}
