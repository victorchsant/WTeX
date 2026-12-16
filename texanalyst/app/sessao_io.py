# -*- coding: utf-8 -*-
"""TexAnalyst: salvar e abrir SESSÕES de análise.

Um arquivo de sessão (.wsessao, JSON) leva as análises (enunciados e relações), as traduções e os diagramas dos artigos escolhidos, mas NÃO os PDFs.
Para abrir em outra pasta, os mesmos PDFs precisam estar lá: cada artigo é reconhecido pelo conteúdo do PDF (SHA-256), então o nome do arquivo ou a pasta podem mudar.
Abrir nunca apaga nada seu: os diagramas entram como novos (o nome ganha um número se já existir) e, num artigo que já tem análise, ela só é substituída se você pedir."""
import hashlib, json, re, time
from pathlib import Path

import db

FORMATO = 'wtex-sessao'
VERSAO = 1
CAMPOS_PAPER = ('nome', 'titulo', 'paginas', 'larg', 'alt', 'estado', 'analisado_em', 'segundos', 'autor', 'ano', 'chave', 'revista')
CAMPOS_ENUN = ('tipo', 'rotulo', 'numero', 'titulo', 'texto', 'texto_auto', 'regioes', 'pagina', 'status', 'ocr', 'criado', 'atualizado', 'prova')


def sha_arquivo(caminho):
    h = hashlib.sha256()
    with open(caminho, 'rb') as f:
        for bloco in iter(lambda: f.read(1 << 20), b''):
            h.update(bloco)
    return h.hexdigest()


def _chave_enun(e):
    """identifica um enunciado entre bibliotecas: tipo, número, página e começo do texto"""
    t = re.sub(r'\s+', ' ', (e.get('texto_auto') or e.get('texto') or '')).strip()[:40]
    return (e.get('tipo'), str(e.get('numero') or ''), int(e.get('pagina') or 0), t)


def exporta(paper_ids=None, pasta=None, diagrama_ids=None):
    """monta o pacote. paper_ids: lista; pasta: só os artigos dessa pasta; diagrama_ids: só estes diagramas (e os artigos que eles usam)"""
    ds = {r['id']: r for r in db.q('SELECT * FROM diagramas')}
    if diagrama_ids:
        diagrama_ids = [int(i) for i in diagrama_ids if int(i) in ds]
        ens_usados = set()
        for i in diagrama_ids:
            for n in (json.loads(ds[i]['dados'] or '{}').get('nos') or []):
                if n.get('enun_id'):
                    ens_usados.add(int(n['enun_id']))
        paper_ids = sorted({r['paper_id'] for r in db.q('SELECT paper_id FROM enunciados WHERE id IN (%s)' % ','.join('?' * len(ens_usados)), tuple(ens_usados))}) if ens_usados else []
    todos = db.q('SELECT * FROM papers ORDER BY nome')
    if paper_ids is not None:
        sel = {int(i) for i in paper_ids}
        todos = [p for p in todos if p['id'] in sel]
    elif pasta:
        base = str(Path(pasta)).lower().rstrip('\\/')
        todos = [p for p in todos if str(Path(p['caminho']).parent).lower().startswith(base)]
    papers, ids_enun, sem_arquivo = [], set(), []
    for p in todos:
        cam = Path(p['caminho'])
        if not cam.is_file():
            sem_arquivo.append(p['nome'])
            continue
        item = {'ref': p['id'], 'sha256': sha_arquivo(cam), 'arquivo': cam.name, 'enunciados': []}
        for c in CAMPOS_PAPER:
            item[c] = p[c]
        for e in db.q('SELECT * FROM enunciados WHERE paper_id=? ORDER BY pagina,id', (p['id'],)):
            d = {'ref': e['id']}
            for c in CAMPOS_ENUN:
                d[c] = e[c]
            item['enunciados'].append(d); ids_enun.add(e['id'])
        papers.append(item)
    rels = [{'origem': r['origem'], 'destino': r['destino'], 'tipo': r['tipo'], 'porque': r['porque'], 'auto': r['auto']}
            for r in db.q('SELECT * FROM relacoes') if r['origem'] in ids_enun and r['destino'] in ids_enun]
    diagramas = []
    for i, r in ds.items():
        if diagrama_ids is not None and i not in diagrama_ids:
            continue
        dados = json.loads(r['dados'] or '{}')
        usados = [int(n['enun_id']) for n in (dados.get('nos') or []) if n.get('enun_id')]
        if usados and not all(u in ids_enun for u in usados):
            continue          # usa artigos que não estão na sessão
        if not usados and diagrama_ids is None and papers:
            continue          # só notas: não é "da" sessão, entra só se for pedido
        diagramas.append({'nome': r['nome'], 'dados': dados})
    trad = []
    for t in db.q('SELECT * FROM traducoes'):
        m = re.fullmatch(r'e(\d+):(.+)', t['chave'] or '')
        if m and int(m.group(1)) in ids_enun:
            trad.append({'enun': int(m.group(1)), 'campo': m.group(2), 'lang': t['lang'], 'texto': t['texto'], 'origem_hash': t['origem_hash'], 'editado': t['editado']})
    return {'formato': FORMATO, 'versao': VERSAO, 'criado': time.strftime('%Y-%m-%dT%H:%M:%S'), 'papers': papers, 'relacoes': rels, 'diagramas': diagramas, 'traducoes': trad,
            'aviso_sem_arquivo': sem_arquivo}


def _acha_pdfs(pasta):
    pasta = Path(pasta)
    if not pasta.is_dir():
        raise ValueError('Pasta não encontrada: ' + str(pasta))
    return sorted(pasta.rglob('*.pdf'))


def importa(pacote, pasta, substituir=False, registra=None):
    """aplica o pacote. registra(pasta): função do servidor que cadastra os PDFs novos da pasta. Devolve um relatório."""
    if not isinstance(pacote, dict) or pacote.get('formato') != FORMATO:
        raise ValueError('Esse arquivo não é uma sessão do TexAnalyst.')
    if int(pacote.get('versao') or 0) > VERSAO:
        raise ValueError('A sessão foi salva por uma versão mais nova do programa.')
    pdfs = _acha_pdfs(pasta)
    if registra:
        registra(pasta)
    por_sha = {}
    for f in pdfs:
        try:
            por_sha.setdefault(sha_arquivo(f), f)
        except OSError:
            continue
    rel = {'artigos': 0, 'sem_pdf': [], 'enunciados': 0, 'relacoes': 0, 'diagramas': 0, 'traducoes': 0, 'ja_analisados': [], 'sem_enunciado_no_diagrama': 0}
    mapa_enun = {}
    for it in pacote.get('papers') or []:
        f = por_sha.get(it.get('sha256'))
        if not f:
            rel['sem_pdf'].append(it.get('arquivo') or it.get('nome'))
            continue
        dest = db.q1('SELECT * FROM papers WHERE caminho=?', (str(f),))
        if not dest:
            rel['sem_pdf'].append((it.get('arquivo') or it.get('nome')) + ' (não consegui cadastrar)')
            continue
        pid = dest['id']
        ja = db.q('SELECT * FROM enunciados WHERE paper_id=?', (pid,))
        if ja and substituir:
            for e in ja:
                db.ex('DELETE FROM relacoes WHERE origem=? OR destino=?', (e['id'], e['id']))
                db.ex("DELETE FROM traducoes WHERE chave LIKE ?", ('e%d:%%' % e['id'],))
            db.ex('DELETE FROM enunciados WHERE paper_id=?', (pid,)); ja = []
        existentes = {}
        for e in ja:
            existentes.setdefault(_chave_enun(dict(e)), e['id'])
        if ja:
            rel['ja_analisados'].append(it.get('nome'))
        else:
            db.ex("UPDATE papers SET titulo=?, estado='analisado', analisado_em=?, segundos=?, autor=?, ano=?, chave=?, revista=? WHERE id=?",
                  (it.get('titulo') or '', it.get('analisado_em') or db.agora(), it.get('segundos') or 0, it.get('autor') or '', it.get('ano') or '', it.get('chave') or '', it.get('revista') or '', pid))
        for e in it.get('enunciados') or []:
            k = _chave_enun(e)
            if k in existentes:
                mapa_enun[e['ref']] = existentes[k]; continue
            cols = ['paper_id'] + [c for c in CAMPOS_ENUN]
            vals = [pid] + [e.get(c) for c in CAMPOS_ENUN]
            novo = db.ex('INSERT INTO enunciados (%s) VALUES (%s)' % (','.join(cols), ','.join('?' * len(cols))), vals)
            mapa_enun[e['ref']] = novo; rel['enunciados'] += 1
        rel['artigos'] += 1
    for r in pacote.get('relacoes') or []:
        a, b = mapa_enun.get(r['origem']), mapa_enun.get(r['destino'])
        if a and b and a != b and not db.q1('SELECT id FROM relacoes WHERE origem=? AND destino=? AND tipo=?', (a, b, r['tipo'])):
            db.ex('INSERT INTO relacoes (origem,destino,tipo,porque,auto) VALUES (?,?,?,?,?)', (a, b, r['tipo'], r.get('porque') or '', r.get('auto') or 0)); rel['relacoes'] += 1
    for t in pacote.get('traducoes') or []:
        n = mapa_enun.get(t['enun'])
        if n and not db.q1('SELECT chave FROM traducoes WHERE chave=? AND lang=?', ('e%d:%s' % (n, t['campo']), t['lang'])):
            db.ex('INSERT OR IGNORE INTO traducoes (chave,lang,texto,origem_hash,editado,atualizado) VALUES (?,?,?,?,?,?)',
                  ('e%d:%s' % (n, t['campo']), t['lang'], t['texto'], t.get('origem_hash') or '', t.get('editado') or 0, db.agora())); rel['traducoes'] += 1
    nomes = {r['nome'] for r in db.q('SELECT nome FROM diagramas')}
    for d in pacote.get('diagramas') or []:
        dados = d.get('dados') or {}
        nos, vivos = [], set()
        for n in dados.get('nos') or []:
            if n.get('enun_id'):
                novo = mapa_enun.get(int(n['enun_id']))
                if not novo:
                    rel['sem_enunciado_no_diagrama'] += 1; continue
                n = dict(n, enun_id=novo)
            nos.append(n); vivos.add(n['id'])
        dados = dict(dados, nos=nos, arestas=[a for a in (dados.get('arestas') or []) if a.get('de') in vivos and a.get('para') in vivos])
        if not nos:
            continue
        nome, i = d.get('nome') or 'Diagrama', 2
        base = nome
        while nome in nomes:
            nome = '%s (%d)' % (base, i); i += 1
        nomes.add(nome)
        db.ex('INSERT INTO diagramas (nome,dados,criado,atualizado) VALUES (?,?,?,?)', (nome, json.dumps(dados, ensure_ascii=False), db.agora(), db.agora())); rel['diagramas'] += 1
    return rel
