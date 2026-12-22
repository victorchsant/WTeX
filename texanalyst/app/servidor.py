"""TexAnalyst: servidor local (biblioteca padrão) + API JSON. Abra http://localhost:8780"""
import json, mimetypes, os, queue, re, subprocess, sys, threading, time, traceback, urllib.request, webbrowser
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

import db, extrator, tex, idioma, relacoes_tipo

RAIZ = Path(__file__).resolve().parent
WEB = RAIZ / 'web'
PORTA = int(os.environ.get('TEXANALYST_PORTA') or 8780)          # TEXANALYST_PORTA: outra porta (testes)
CONFIG = db.DADOS / 'config.json'

# ------------------------------------------------------------------ tarefas em segundo plano
# duas filas: "analise" (PDFs inteiros, demoradas) e "geral" (OCR, tradução, rápidas), para as rápidas não esperarem as longas
filas = {'analise': queue.Queue(), 'geral': queue.Queue()}
tarefas = {}
_prox = [0]
_tl = threading.Lock()


def nova_tarefa(descricao, fn, fila='geral'):
    with _tl:
        _prox[0] += 1
        tid = _prox[0]
        tarefas[tid] = {'id': tid, 'descricao': descricao, 'estado': 'na fila', 'msg': '', 'inicio': 0, 'fim': 0}
    filas[fila].put((tid, fn))
    return tid


def trabalhador(nome):
    fila = filas[nome]
    while True:
        tid, fn = fila.get()
        t = tarefas[tid]
        t['estado'] = 'rodando'; t['inicio'] = time.time()
        try:
            fn(lambda m: t.__setitem__('msg', m))
            t['estado'] = 'concluída'
        except Exception as e:  # noqa: BLE001
            t['estado'] = 'erro'; t['msg'] = f'{type(e).__name__}: {e}'
            traceback.print_exc()
        t['fim'] = time.time()
        fila.task_done()


for _n in filas:
    threading.Thread(target=trabalhador, args=(_n,), daemon=True).start()


def tarefa_analisar(paper_id):
    def run(msg):
        p = db.q1('SELECT * FROM papers WHERE id=?', (paper_id,))
        t0 = time.time()
        lido = None
        if p.get('fonte'):          # artigo lido do código LaTeX: compila e tira os enunciados do .tex
            import tex_import
            try:
                lido = tex_import.analisar(p['fonte'], db.DADOS, msg)
            except Exception as e:          # não compilou: se há um PDF, lê o PDF como antes
                if not Path(p['caminho']).is_file():
                    raise
                msg(f'O código não compilou ({e}); lendo o PDF.')
        if lido:
            pdf, n, ens, meta, avisos = lido
            larg, alt = extrator.info_pdf(str(pdf))[1:]
            db.ex('UPDATE papers SET caminho=?, paginas=?, larg=?, alt=?, titulo=CASE WHEN IFNULL(titulo,\'\')=\'\' THEN ? ELSE titulo END, autor=CASE WHEN IFNULL(autor,\'\')=\'\' THEN ? ELSE autor END WHERE id=?',
                  (str(pdf), n, larg, alt, meta.get('titulo', ''), meta.get('autor', ''), paper_id))
            for f in (db.DADOS / 'paginas').glob(f'{paper_id}[-_]*'):
                f.unlink(missing_ok=True)
            for a in avisos:
                msg(a)
        else:
            n, ens = extrator.analisar(p['caminho'], lambda i, n, fase='': msg(f'{fase} página {i}/{n}'))
        # reconcilia com o que já existe: mantém o id (e relações, diagramas, documentos) dos enunciados que continuam;
        # preserva os editados/verificados/manuais; só atualiza o texto dos que ainda estão "automáticos"
        agora = db.agora()
        antigos = [x for x in db.q('SELECT * FROM enunciados WHERE paper_id=?', (paper_id,)) if x['status'] != 'manual']
        usados = set()
        for e in ens:
            par = next((x for x in antigos if x['id'] not in usados and x['tipo'] == e['tipo'] and x['numero'] == e['numero'] and x['pagina'] == e['pagina']), None) \
                or next((x for x in antigos if x['id'] not in usados and x['tipo'] == e['tipo'] and x['numero'] and x['numero'] == e['numero']), None)
            if par:
                usados.add(par['id'])
                sets = {'regioes': json.dumps(e['regioes']), 'texto_auto': e['texto'], 'pagina': e['pagina'], 'rotulo': e['rotulo'], 'atualizado': agora}
                if par['status'] == 'auto' and not par['ocr']:
                    sets['texto'] = e['texto']; sets['titulo'] = e['titulo']; sets['prova'] = e.get('prova', '')
                elif not par['prova']:
                    sets['prova'] = e.get('prova', '')
                db.ex('UPDATE enunciados SET ' + ','.join(k + '=?' for k in sets) + ' WHERE id=?', list(sets.values()) + [par['id']])
                (db.DADOS / 'recortes' / f"{par['id']}.png").unlink(missing_ok=True)
            else:
                db.ex('INSERT INTO enunciados (paper_id,tipo,rotulo,numero,titulo,texto,texto_auto,regioes,pagina,prova,criado,atualizado) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
                      (paper_id, e['tipo'], e['rotulo'], e['numero'], e['titulo'], e['texto'], e['texto'], json.dumps(e['regioes']), e['pagina'], e.get('prova', ''), agora, agora))
        for x in antigos:      # os automáticos que deixaram de existir saem (com as suas relações)
            if x['id'] not in usados and x['status'] == 'auto' and not x['ocr']:
                db.ex('DELETE FROM enunciados WHERE id=?', (x['id'],))
                db.ex('DELETE FROM relacoes WHERE origem=? OR destino=?', (x['id'], x['id']))
        db.ex("UPDATE papers SET estado='analisado', analisado_em=?, segundos=? WHERE id=?", (agora, round(time.time() - t0, 1), paper_id))
    return run


def tarefa_ocr(enun_id):
    def run(msg):
        import ocr
        e = db.enun(db.q1('SELECT * FROM enunciados WHERE id=?', (enun_id,)))
        p = db.q1('SELECT * FROM papers WHERE id=?', (e['paper_id'],))
        txt, ne = extrator.reconstruir(p['caminho'], e['regioes'], ocr.latex, msg)
        db.ex('UPDATE enunciados SET texto=?, ocr=1, status=CASE WHEN status=\'verificado\' THEN status ELSE \'ocr\' END, atualizado=? WHERE id=?',
              (txt, db.agora(), enun_id))
        msg(f'{ne} equações lidas')
    return run


# ------------------------------------------------------------------ utilidades
def traduz_e_guarda(chave, original, para, livre=False, forcar=False):
    """traduz um campo e guarda em traducoes (não sobrescreve o que o usuário editou, salvo forcar)"""
    h = tex.sha(original)
    atual = tex.buscar_traducao(chave, para)
    if atual and not forcar and (atual['editado'] or atual['origem_hash'] == h):
        return False
    if idioma.detectar(original) == para or not original.strip():
        return False
    import traducao
    txt, avisos = traducao.traduz_texto(original, para, livre=livre)
    db.ex('INSERT OR REPLACE INTO traducoes (chave,lang,texto,origem_hash,editado,atualizado) VALUES (?,?,?,?,0,?)', (chave, para, txt, h, db.agora()))
    return True


def tarefa_traduzir_enunciado(enun_id, para, forcar=False):
    def run(msg):
        e = db.q1('SELECT * FROM enunciados WHERE id=?', (enun_id,))
        for campo in ('texto', 'titulo', 'prova'):
            if (e.get(campo) or '').strip():
                msg(f'traduzindo {campo} para {para}')
                traduz_e_guarda(f'e{enun_id}:{campo}', e[campo], para, False, forcar)
    return run


def itens_do_documento(d, alvo):
    """(chave, original, livre) de tudo que o documento usa e ainda não tem tradução para `alvo`"""
    cfg, blocos, ens, ps = dados_do_documento(d)
    itens, vistos = [], set()

    def add(chave, texto, livre):
        if not (texto or '').strip() or chave in vistos or idioma.detectar(texto) == alvo:
            return
        r = tex.buscar_traducao(chave, alvo)
        if r and (r['editado'] or r['origem_hash'] == tex.sha(texto)):
            return
        vistos.add(chave); itens.append((chave, texto, livre))
    for b in blocos:
        t = b.get('tipo')
        if t in ('secao', 'subsecao', 'subsubsecao') and cfg.get('traduzir_meus_textos', True):
            add('h' + tex.sha(b.get('titulo', '')), b.get('titulo', ''), False)
        elif t in ('texto', 'prova') and cfg.get('traduzir_meus_textos', True):
            add('h' + tex.sha((b.get('texto') or '').strip()), (b.get('texto') or '').strip(), True)
        elif t == 'enunciado':
            e = ens.get(b.get('enun_id'))
            if not e:
                continue
            add(f"e{e['id']}:texto", e['texto'], False)
            if b.get('titulo') is not None:
                if cfg.get('traduzir_meus_textos', True):
                    add('h' + tex.sha(b['titulo']), b['titulo'], False)
            else:
                add(f"e{e['id']}:titulo", e.get('titulo') or '', False)
            if b.get('incluir_prova'):
                add(f"e{e['id']}:prova", e.get('prova') or '', False)
    if cfg.get('traduzir_meus_textos', True):
        for k in ('titulo', 'resumo', 'palavras_chave'):
            v = (cfg.get(k) or '').strip()
            add('h' + tex.sha(v), v, k == 'resumo')
    return itens


def tarefa_traduzir_documento(doc_id, alvo):
    def run(msg):
        d = db.q1('SELECT * FROM documentos WHERE id=?', (doc_id,))
        itens = itens_do_documento(d, alvo)
        for i, (chave, original, livre) in enumerate(itens, 1):
            msg(f'{i}/{len(itens)}')
            traduz_e_guarda(chave, original, alvo, livre)
    return run


def carrega_config():
    try:
        return json.loads(CONFIG.read_text(encoding='utf-8'))
    except Exception:
        return {}


def salva_config(c):
    CONFIG.write_text(json.dumps(c, ensure_ascii=False, indent=1), encoding='utf-8')


def paper_resumo(r, n=None):
    r = dict(r)
    r['n_enunciados'] = db.q1('SELECT COUNT(*) AS n FROM enunciados WHERE paper_id=?', (r['id'],))['n'] if n is None else n
    return r


def varre_pasta(pasta):
    pasta = Path(pasta)
    if not pasta.is_dir():
        raise ValueError('Pasta não encontrada: ' + str(pasta))
    import tex_import
    novos, do_tex = 0, set()
    for f in tex_import.principais(pasta):          # primeiro os .tex: o PDF de mesmo nome ao lado é o mesmo artigo
        if db.DADOS in f.parents:
            continue
        ao_lado = str(f.with_suffix('.pdf'))
        do_tex.add(ao_lado.lower())
        if db.q1('SELECT id FROM papers WHERE fonte=?', (str(f),)):
            continue
        ja = db.q1('SELECT id FROM papers WHERE caminho=?', (ao_lado,))
        if ja:          # já estava como PDF: passa a ser lido do código na próxima análise
            db.ex('UPDATE papers SET fonte=? WHERE id=?', (str(f), ja['id']))
            continue
        if Path(ao_lado).is_file():          # o PDF já está pronto: mostra-o de imediato; a análise é que lê o código
            try:
                n, w, h = extrator.info_pdf(ao_lado)
                db.ex('INSERT INTO papers (caminho,nome,paginas,larg,alt,fonte) VALUES (?,?,?,?,?,?)', (ao_lado, f.stem, n, w, h, str(f)))
                novos += 1
                continue
            except Exception:
                pass
        novo_tex(f)
        novos += 1
    for f in sorted(pasta.rglob('*.pdf')):
        cam = str(f)
        if cam.lower() in do_tex or db.DADOS / 'tex' in f.parents or db.DADOS / 'tex_projetos' in f.parents or db.q1('SELECT id FROM papers WHERE caminho=?', (cam,)):
            continue
        try:
            n, w, h = extrator.info_pdf(cam)
        except Exception:
            continue
        db.ex('INSERT INTO papers (caminho,nome,paginas,larg,alt) VALUES (?,?,?,?,?)', (cam, f.stem, n, w, h))
        novos += 1
    return novos


def novo_tex(fonte):
    """artigo novo a partir de um .tex: entra na biblioteca e a compilação vai para a fila"""
    import tex_import
    ja = db.q1('SELECT id FROM papers WHERE fonte=?', (str(fonte),))
    if ja:
        return ja['id']
    nome = tex_import.nome_do_artigo(fonte)
    i = db.ex('INSERT INTO papers (caminho,nome,paginas,larg,alt,fonte) VALUES (?,?,0,612,792,?)',
              (str(tex_import.pasta_de_saida(db.DADOS, fonte) / 'artigo.pdf'), nome, str(fonte)))
    nova_tarefa('Compilar e analisar ' + nome, tarefa_analisar(i), 'analise')
    return i


REF = re.compile(r'\b(' + extrator.PALAVRAS + r')\s+([0-9]+(?:\.[0-9]+)*[a-z]?)', re.I)


def relacoes_auto(paper_id):
    """Acha as citações entre enunciados do artigo ("Lemma 2.3") e decide o tipo da relação pelo vocabulário em volta (relacoes_tipo).
    Citação sem palavra que a distinga fica como "usa". Setas criadas por você (auto=0) nunca são mexidas."""
    ens = db.q('SELECT id,tipo,numero,texto,prova FROM enunciados WHERE paper_id=?', (paper_id,))
    por = {(e['tipo'], e['numero']): e for e in ens if e['numero']}
    cand = {}          # (origem, destino) -> {tipo: motivo}
    for e in ens:
        for onde, fonte in (('no enunciado', e['texto']), ('na prova', e.get('prova') or '')):
            for m in REF.finditer(fonte):
                if re.search(r'\[\s*\d+[^\]]*$', fonte[max(0, m.start() - 14):m.start()]):
                    continue                     # citação de outro artigo: [3, Lemma 3.7]
                alvo = por.get((extrator.tipo_de(m.group(1)), m.group(2)))
                if not alvo or alvo['id'] == e['id']:
                    continue
                tipo, inverte, pista = relacoes_tipo.classifica(e['tipo'], alvo['tipo'], fonte, m.start(), m.end(), onde)
                par = (alvo['id'], e['id']) if inverte else (e['id'], alvo['id'])
                cand.setdefault(par, {}).setdefault(tipo, f"{onde}: cita {m.group(0)}" + (f" ({pista.strip()})" if pista else ''))
    novas = 0
    for (o, d), tipos in cand.items():
        tipo = relacoes_tipo.mais_forte(tipos)
        existe = db.q('SELECT id,tipo,auto FROM relacoes WHERE origem=? AND destino=?', (o, d))
        if any(not r['auto'] for r in existe) or any(r['tipo'] == tipo for r in existe):
            continue                             # você já ligou esse par, ou a relação já existe
        auto = [r for r in existe if r['auto']]
        if auto:                                 # detectada antes como "usa": passa para o tipo mais específico
            db.ex('UPDATE relacoes SET tipo=?, porque=? WHERE id=?', (tipo, tipos[tipo], auto[0]['id']))
        else:
            db.ex('INSERT INTO relacoes (origem,destino,tipo,porque,auto) VALUES (?,?,?,?,1)', (o, d, tipo, tipos[tipo]))
        novas += 1
    return novas


def dados_do_documento(d):
    blocos = json.loads(d['blocos'] or '[]'); cfg = json.loads(d['config'] or '{}')
    ids = sorted({b['enun_id'] for b in blocos if b.get('tipo') == 'enunciado' and b.get('enun_id')})
    ens = {r['id']: r for r in db.q('SELECT * FROM enunciados WHERE id IN (%s)' % ','.join('?' * len(ids)), ids)} if ids else {}
    ps = {r['id']: r for r in db.q('SELECT * FROM papers')}
    return cfg, blocos, ens, ps


# ------------------------------------------------------------------ HTTP
class H(BaseHTTPRequestHandler):
    server_version = 'LeitorEnunciados/0.1'

    def log_message(self, *a):
        pass

    def _resp(self, codigo, corpo, tipo='application/json; charset=utf-8', extra=None):
        if isinstance(corpo, (dict, list)):
            corpo = json.dumps(corpo, ensure_ascii=False)
        if isinstance(corpo, str):
            corpo = corpo.encode('utf-8')
        self.send_response(codigo)
        self.send_header('Content-Type', tipo)
        self.send_header('Content-Length', str(len(corpo)))
        self.send_header('Cache-Control', 'no-store')
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(corpo)

    def _arquivo(self, caminho):
        caminho = Path(caminho)
        if not caminho.is_file():
            return self._resp(404, {'erro': 'não encontrado'})
        tipo = mimetypes.guess_type(str(caminho))[0] or 'application/octet-stream'
        self._resp(200, caminho.read_bytes(), tipo)

    def _corpo(self):
        n = int(self.headers.get('Content-Length') or 0)
        if not n:
            return {}
        bruto = self.rfile.read(n)
        try:
            return json.loads(bruto.decode('utf-8'))
        except UnicodeDecodeError:
            return json.loads(bruto.decode('cp1252'))

    def do_GET(self):
        try:
            self._rota(self.command)
        except Exception as e:  # noqa: BLE001
            traceback.print_exc(); self._resp(500, {'erro': f'{type(e).__name__}: {e}'})

    do_POST = do_PUT = do_DELETE = do_GET

    def _rota(self, met):
        u = urlparse(self.path)
        p = unquote(u.path)
        qs = {k: v[0] for k, v in parse_qs(u.query).items()}
        import guarda_local          # só a própria página do TexAnalyst (ou um programa local) manda no servidor
        if guarda_local.recusa(self, met, p):
            return
        if not p.startswith('/api/'):
            rel = 'index.html' if p in ('', '/') else p.lstrip('/')
            if rel == 'rotas.js':          # as setas que desviam dos blocos: o MESMO arquivo do WTeX (Wgeometry e Diagramas desviam igual)
                return self._arquivo(Path(os.environ.get('WTEX_APP') or (RAIZ.parent.parent / 'app')) / 'web' / 'rotas.js')
            alvo = (WEB / rel).resolve()
            if WEB.resolve() not in alvo.parents and alvo != WEB.resolve():
                return self._resp(403, {'erro': 'proibido'})
            return self._arquivo(alvo)
        m = None
        # ---- configuração / varredura
        if p == '/api/config' and met == 'GET':
            return self._resp(200, carrega_config())
        if p == '/api/adicionar-pasta' and met == 'POST':          # registra os PDFs de uma pasta SEM mudar a pasta principal da biblioteca (usado pelo WTeX para a sessão de exemplos); devolve os ids
            pasta = self._corpo()['pasta']
            novos = varre_pasta(pasta)
            ids = [r['id'] for r in db.q('SELECT id,caminho FROM papers') if str(Path(r['caminho']).parent).lower().startswith(str(Path(pasta)).lower())]
            return self._resp(200, {'novos': novos, 'ids': ids})
        if p == '/api/sessao/exportar' and met == 'GET':          # salva análises + diagramas como arquivo (.wsessao): tudo, uma pasta, artigos escolhidos ou um diagrama
            import sessao_io
            qs = parse_qs(urlparse(self.path).query)
            ids = [int(x) for x in (qs.get('ids') or [''])[0].split(',') if x.strip().isdigit()] or None
            dgs = [int(x) for x in (qs.get('diagramas') or [''])[0].split(',') if x.strip().isdigit()] or None
            pasta = (qs.get('pasta') or [''])[0] or None
            pac = sessao_io.exporta(paper_ids=ids, pasta=None if ids or dgs else pasta, diagrama_ids=dgs)
            nome = re.sub(r'[^\w.-]+', '-', (qs.get('nome') or ['sessao'])[0]).strip('-') or 'sessao'
            return self._resp(200, json.dumps(pac, ensure_ascii=False), 'application/json; charset=utf-8', {'Content-Disposition': 'attachment; filename="%s.wsessao"' % nome})
        if p == '/api/sessao/importar' and met == 'POST':          # abre um arquivo de sessão numa pasta com os mesmos PDFs
            import sessao_io
            b = self._corpo()
            try:
                return self._resp(200, sessao_io.importa(b.get('pacote'), b.get('pasta') or '', bool(b.get('substituir')), registra=varre_pasta))
            except ValueError as e:
                return self._resp(400, {'erro': str(e)})
        if p == '/api/scan' and met == 'POST':
            b = self._corpo()
            c = carrega_config(); c['pasta'] = b['pasta']; salva_config(c)
            novos = varre_pasta(b['pasta'])
            return self._resp(200, {'novos': novos})
        # ---- referências: buscar (título, DOI, arXiv), baixar e ler a bibliografia de um artigo. Só com o clique da pessoa.
        if p == '/api/tex/adicionar' and met == 'POST':          # arquivos do projeto (.tex, .sty, .bib…) ou um .zip
            import tex_import
            if int(self.headers.get('Content-Length') or 0) > tex_import.MAX_ENVIO * 4 // 3:
                return self._resp(400, {'erro': 'Projeto grande demais.'})
            try:
                achados = tex_import.recebe(self._corpo().get('arquivos') or [], db.DADOS)
            except Exception as e:
                return self._resp(400, {'erro': str(e)})
            return self._resp(200, {'ids': [novo_tex(f) for f in achados[:20]]})
        if p == '/api/refs/diagrama' and met == 'POST':          # diagrama automático do cruzamento de referências dos artigos da sessão
            import refs, organiza
            ids = [int(i) for i in self._corpo().get('ids') or [] if str(i).isdigit()][:200]
            if not ids:
                return self._resp(400, {'erro': 'Não há artigos aqui.'})
            organiza.le_titulos(ids)
            arts = [a for a in db.q('SELECT * FROM papers WHERE id IN (%s)' % ','.join('?' * len(ids)), ids) if Path(a['caminho']).is_file()]
            nos, setas, resumo = refs.cruzamento(arts)
            dados = {'nos': nos, 'arestas': setas, 'vista': {'x': 20, 'y': 20, 'k': 0.9}, 'cont': {'n': len(nos), 'a': len(setas)}, 'sentido': 'basico', 'formato': 'reta'}
            i = db.ex('INSERT INTO diagramas (nome,dados,criado,atualizado) VALUES (?,?,?,?)',
                      ('Cruzamento de referências', json.dumps(dados, ensure_ascii=False), db.agora(), db.agora()))
            return self._resp(200, {'id': i, **resumo})
        if p == '/api/refs/buscar' and met == 'POST':
            import refs
            res, avisos = refs.buscar(self._corpo().get('q', ''))
            return self._resp(200, {'itens': [{k: v for k, v in r.items() if k != 'pdfs'} | {'tem_pdf': bool(r['pdfs'])} for r in res], 'avisos': avisos})
        if p == '/api/refs/google' and met == 'POST':          # a pesquisa no Google, no navegador da pessoa (o endereço é montado aqui)
            import refs
            q = ' '.join(str(self._corpo().get('q', '')).split())[:500]
            if not q:
                return self._resp(400, {'erro': 'nada para pesquisar'})
            return self._resp(200, {'url': refs.abre_google(q)})
        if p == '/api/refs/baixar' and met == 'POST':
            import refs
            base = carrega_config().get('pasta') or ''
            pasta = (Path(base) if base and Path(base).is_dir() else db.DADOS) / 'Referências'
            try:
                arq, r = refs.baixar(self._corpo().get('chave', ''), pasta)
            except ValueError as e:
                return self._resp(400, {'erro': str(e)})
            if not arq:
                return self._resp(200, {'baixado': False, 'doi': r.get('doi', ''), 'titulo': r.get('titulo', ''), 'arxiv': r.get('arxiv', '')})
            try:
                n, w, h = extrator.info_pdf(str(arq))
            except Exception:
                arq.unlink(missing_ok=True)
                return self._resp(200, {'baixado': False, 'doi': r.get('doi', ''), 'titulo': r.get('titulo', ''), 'arxiv': r.get('arxiv', '')})
            i = db.ex('INSERT INTO papers (caminho,nome,paginas,larg,alt,titulo,autor,ano,revista) VALUES (?,?,?,?,?,?,?,?,?)',
                      (str(arq), arq.stem, n, w, h, r.get('titulo', ''), r.get('autores', ''), r.get('ano', ''), r.get('revista') or ('arXiv:' + r['arxiv'] if r.get('arxiv') else '')))
            nova_tarefa('Analisar ' + arq.stem, tarefa_analisar(i), 'analise')
            return self._resp(200, {'baixado': True, 'id': i, 'arquivo': str(arq), 'titulo': r.get('titulo', '')})
        m = re.fullmatch(r'/api/papers/(\d+)/referencias', p)
        if m and met == 'GET':
            import refs
            pp = db.q1('SELECT * FROM papers WHERE id=?', (int(m.group(1)),))
            if not pp or not Path(pp['caminho']).is_file():
                return self._resp(404, {'erro': 'PDF não encontrado'})
            return self._resp(200, {'itens': refs.bibliografia_guardada(pp['caminho'])})
        m = re.fullmatch(r'/api/papers/(\d+)/citacoes/(\d+)', p)
        if m and met == 'GET':
            import refs
            pp = db.q1('SELECT * FROM papers WHERE id=?', (int(m.group(1)),))
            if not pp or not Path(pp['caminho']).is_file():
                return self._resp(404, {'erro': 'PDF não encontrado'})
            marcas = refs.citacoes(pp['caminho'], int(m.group(2)))
            itens = {}
            if marcas:
                meus = [(x['id'], refs.normaliza(x['titulo'])) for x in db.q("SELECT id,titulo FROM papers WHERE titulo<>'' AND id<>?", (pp['id'],))]
                usados = {x['n'] for x in marcas}
                for i in refs.bibliografia_guardada(pp['caminho']):
                    if i['n'] in usados:          # a referência já está na biblioteca?
                        t = refs.normaliza(i['texto'])
                        itens[i['n']] = dict(i, na_biblioteca=next((k for k, tt in meus if len(tt) > 20 and tt in t), None))
            return self._resp(200, {'marcas': marcas, 'itens': itens})
        # ---- traduções já guardadas de vários enunciados (cartões do diagrama noutro idioma)
        if p == '/api/traducoes-enunciados' and met == 'GET':
            alvo = qs.get('lang', 'en')
            saida = {}
            for i in [int(x) for x in qs.get('ids', '').split(',') if x.strip().isdigit()]:
                for campo in ('texto', 'titulo'):
                    r = tex.buscar_traducao(f'e{i}:{campo}', alvo)
                    if r:
                        saida.setdefault(str(i), {})[campo] = r['texto']
            return self._resp(200, saida)
        # ---- papers
        if p == '/api/papers' and met == 'GET':
            return self._resp(200, [paper_resumo(r, contagem.get(r['id'], 0)) for contagem in [{x['paper_id']: x['n'] for x in db.q('SELECT paper_id, COUNT(*) AS n FROM enunciados GROUP BY paper_id')}] for r in db.q('SELECT * FROM papers ORDER BY nome')])
        if p == '/api/analisar-todos' and met == 'POST':
            ids = [r['id'] for r in db.q("SELECT id FROM papers WHERE estado='novo' ORDER BY nome")]
            for i in ids:
                nome = db.q1('SELECT nome FROM papers WHERE id=?', (i,))['nome']
                nova_tarefa('Analisar ' + nome, tarefa_analisar(i), 'analise')
            return self._resp(200, {'enfileirados': len(ids)})
        m = re.fullmatch(r'/api/papers/(\d+)', p)
        if m and met == 'GET':
            r = db.q1('SELECT * FROM papers WHERE id=?', (int(m.group(1)),))
            return self._resp(200, paper_resumo(r)) if r else self._resp(404, {'erro': 'paper'})
        m = re.fullmatch(r'/api/papers/(\d+)/analisar', p)
        if m and met == 'POST':
            i = int(m.group(1)); r = db.q1('SELECT nome FROM papers WHERE id=?', (i,))
            return self._resp(200, {'tarefa': nova_tarefa('Analisar ' + r['nome'], tarefa_analisar(i), 'analise')})
        m = re.fullmatch(r'/api/papers/(\d+)/pagina/(\d+)\.png', p)
        if m and met == 'GET':
            r = db.q1('SELECT * FROM papers WHERE id=?', (int(m.group(1)),))
            return self._arquivo(extrator.pagina_png(r['caminho'], r['id'], int(m.group(2))))
        m = re.fullmatch(r'/api/papers/(\d+)/pdf', p)
        if m and met == 'GET':
            r = db.q1('SELECT * FROM papers WHERE id=?', (int(m.group(1)),))
            return self._arquivo(r['caminho'])
        # ---- organização da biblioteca: títulos, renomear, pastas (organiza.py)
        if p == '/api/biblioteca/titulos' and met == 'POST':
            import organiza
            return self._resp(200, {'lidos': organiza.le_titulos(self._corpo().get('ids'), bool(self._corpo().get('forcar')))})
        if p == '/api/biblioteca/pastas' and met == 'GET':
            import organiza
            return self._resp(200, organiza.pastas_da_biblioteca())
        if p == '/api/biblioteca/propostas' and met == 'POST':
            import organiza
            b = self._corpo()
            if b.get('tipo') == 'renomear':
                return self._resp(200, {'itens': organiza.propostas_renomear(b.get('ids'), b.get('formato') or '{titulo}')})
            return self._resp(200, organiza.propostas_pastas(b.get('ids'), b.get('criterio', 'ano'), b.get('manual', '')))
        if p == '/api/biblioteca/aplicar' and met == 'POST':
            import organiza
            b = self._corpo()
            base = organiza.pasta_base() if b.get('tipo') == 'pastas' else None
            return self._resp(200, organiza.aplica(b.get('itens', []), base))
        if p == '/api/biblioteca/desfazer' and met == 'POST':
            import organiza
            return self._resp(200, organiza.desfaz())
        # ---- enunciados
        if p == '/api/enunciados/resumo' and met == 'GET':          # só os números da tela inicial: baixar todos os enunciados para contá-los pesava vários MB
            return self._resp(200, db.q('SELECT paper_id, tipo, status, COUNT(*) AS n FROM enunciados WHERE paper_id IN (SELECT id FROM papers) GROUP BY paper_id, tipo, status'))
        if p == '/api/enunciados' and met == 'GET':
            cond, par = [], []
            if qs.get('paper'): cond.append('e.paper_id=?'); par.append(int(qs['paper']))
            if qs.get('tipo'): cond.append('e.tipo=?'); par.append(qs['tipo'])
            if qs.get('q'): cond.append('(e.texto LIKE ? OR e.titulo LIKE ?)'); par += ['%' + qs['q'] + '%'] * 2
            if qs.get('ids'): ids = [int(x) for x in qs['ids'].split(',') if x.strip().isdigit()]; cond.append('e.id IN (%s)' % ','.join('?' * len(ids))); par += ids
            sql = 'SELECT e.*, p.nome AS paper_nome FROM enunciados e JOIN papers p ON p.id=e.paper_id'
            if cond: sql += ' WHERE ' + ' AND '.join(cond)
            sql += ' ORDER BY p.nome, e.pagina, e.id LIMIT 20000'          # o filtro de pasta é feito na tela: um corte baixo esconderia pastas inteiras
            return self._resp(200, [db.enun(r) for r in db.q(sql, par)])
        if p == '/api/enunciados' and met == 'POST':
            b = self._corpo()
            pa = db.q1('SELECT * FROM papers WHERE id=?', (b['paper_id'],))
            box = [round(v, 1) for v in b['box']]
            txt = extrator.texto_da_caixa(pa['caminho'], b['pagina'], box)
            ag = db.agora()
            i = db.ex('INSERT INTO enunciados (paper_id,tipo,rotulo,numero,titulo,texto,texto_auto,regioes,pagina,status,criado,atualizado) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
                      (b['paper_id'], b.get('tipo', 'teo'), '', '', '', txt, txt, json.dumps([{'pagina': b['pagina'], 'box': box}]), b['pagina'], 'manual', ag, ag))
            return self._resp(200, db.enun(db.q1('SELECT * FROM enunciados WHERE id=?', (i,))))
        m = re.fullmatch(r'/api/enunciados/(\d+)', p)
        if m:
            i = int(m.group(1))
            if met == 'GET':
                return self._resp(200, db.enun(db.q1('SELECT * FROM enunciados WHERE id=?', (i,))))
            if met == 'PUT':
                b = self._corpo()
                campos = {k: b[k] for k in ('tipo', 'rotulo', 'numero', 'titulo', 'texto', 'status', 'prova') if k in b}
                if 'regioes' in b:
                    campos['regioes'] = json.dumps(b['regioes'])
                    (db.DADOS / 'recortes' / f'{i}.png').unlink(missing_ok=True)
                if 'texto' in b and 'status' not in b:
                    atual = db.q1('SELECT status FROM enunciados WHERE id=?', (i,))['status']
                    campos['status'] = 'verificado' if atual == 'verificado' else 'editado'
                campos['atualizado'] = db.agora()
                db.ex('UPDATE enunciados SET ' + ','.join(k + '=?' for k in campos) + ' WHERE id=?', list(campos.values()) + [i])
                return self._resp(200, db.enun(db.q1('SELECT * FROM enunciados WHERE id=?', (i,))))
            if met == 'DELETE':
                db.ex('DELETE FROM enunciados WHERE id=?', (i,))
                (db.DADOS / 'recortes' / f'{i}.png').unlink(missing_ok=True)
                return self._resp(200, {'ok': True})
        m = re.fullmatch(r'/api/enunciados/(\d+)/ocr', p)
        if m and met == 'POST':
            i = int(m.group(1))
            return self._resp(200, {'tarefa': nova_tarefa(f'Ler equações do enunciado {i}', tarefa_ocr(i))})
        m = re.fullmatch(r'/api/enunciados/(\d+)/reler', p)
        if m and met == 'POST':          # relê o texto a partir das caixas (depois de editar o tamanho/posição delas)
            i = int(m.group(1)); e = db.enun(db.q1('SELECT * FROM enunciados WHERE id=?', (i,)))
            pa = db.q1('SELECT * FROM papers WHERE id=?', (e['paper_id'],))
            import pdfplumber
            with pdfplumber.open(pa['caminho']) as pdf:
                txt = extrator.texto_de_regioes(pdf, e['regioes'], e['texto'])
            db.ex("UPDATE enunciados SET texto=?, texto_auto=?, ocr=0, status=CASE WHEN status='manual' THEN status ELSE 'editado' END, atualizado=? WHERE id=?", (txt, txt, db.agora(), i))
            (db.DADOS / 'recortes' / f'{i}.png').unlink(missing_ok=True)
            return self._resp(200, db.enun(db.q1('SELECT * FROM enunciados WHERE id=?', (i,))))
        m = re.fullmatch(r'/api/enunciados/(\d+)/reverter', p)
        if m and met == 'POST':
            i = int(m.group(1))
            db.ex("UPDATE enunciados SET texto=texto_auto, ocr=0, status='auto', atualizado=? WHERE id=?", (db.agora(), i))
            return self._resp(200, db.enun(db.q1('SELECT * FROM enunciados WHERE id=?', (i,))))
        m = re.fullmatch(r'/api/enunciados/(\d+)/recorte\.png', p)
        if m and met == 'GET':
            i = int(m.group(1)); dest = db.DADOS / 'recortes' / f'{i}.png'
            if not dest.exists():
                e = db.enun(db.q1('SELECT * FROM enunciados WHERE id=?', (i,)))
                pa = db.q1('SELECT * FROM papers WHERE id=?', (e['paper_id'],))
                extrator.recorte_png(pa['caminho'], e['regioes'], dest)
            return self._arquivo(dest)
        # ---- OCR de uma região desenhada (fórmula avulsa)
        # ---- motores de OCR de fórmulas: lista, escolha, download e remoção (ocr_motores)
        if p == '/api/ocr/motores' and met == 'GET':
            import ocr_motores
            return self._resp(200, ocr_motores.lista())
        if p == '/api/ocr/motor' and met == 'POST':
            import ocr_motores
            try:
                ocr_motores.escolher(self._corpo().get('id', 'auto'))
            except ValueError as e:
                return self._resp(400, {'erro': str(e)})
            return self._resp(200, ocr_motores.lista())
        if p == '/api/ocr/baixar' and met == 'POST':
            import ocr_motores
            i = self._corpo().get('id')
            if i not in ocr_motores.MOTORES or ocr_motores.MOTORES[i].get('incluido'):
                return self._resp(400, {'erro': 'motor inválido'})
            if ocr_motores.instalado(i) or ocr_motores._estado.get(i, {}).get('baixando'):
                return self._resp(200, {'tarefa': None})
            nome = ocr_motores.MOTORES[i]['nome']
            ocr_motores._estado.setdefault(i, {}).update(msg='na fila…', pct=0.0, erro='')
            return self._resp(200, {'tarefa': nova_tarefa(f'Baixar motor de OCR {nome}', lambda msg, i=i: ocr_motores.baixar(i, lambda tx, pct: msg(f'{tx} ({pct * 100:.0f}%)')), 'analise')})
        if p == '/api/ocr/remover' and met == 'POST':
            import ocr_motores
            i = self._corpo().get('id')
            if i not in ocr_motores.MOTORES:
                return self._resp(400, {'erro': 'motor inválido'})
            ocr_motores.remover(i)
            return self._resp(200, ocr_motores.lista())
        if p == '/api/ocr-regiao' and met == 'POST':
            import ocr
            b = self._corpo(); pa = db.q1('SELECT * FROM papers WHERE id=?', (b['paper_id'],))
            x0, t, x1, bt = b['box']
            return self._resp(200, {'latex': extrator.formula_da_caixa(pa['caminho'], b['pagina'], (x0 - 3, t - 3, x1 + 3, bt + 3), ocr.latex)})
        # ---- OCR em lote: enunciados do artigo que ainda têm símbolos ilegíveis [?]
        m = re.fullmatch(r'/api/papers/(\d+)/ocr-pendentes', p)
        if m and met == 'POST':
            i = int(m.group(1))
            alvos = [e for e in db.q("SELECT id,tipo,numero FROM enunciados WHERE paper_id=? AND status IN ('auto') AND texto LIKE '%[?]%' ORDER BY pagina,id", (i,))]
            for e in alvos:
                nova_tarefa(f"OCR {e['tipo']} {e['numero']}".strip(), tarefa_ocr(e['id']))
            return self._resp(200, {'enfileirados': len(alvos)})
        # ---- dados bibliográficos do artigo
        m = re.fullmatch(r'/api/papers/(\d+)/meta', p)
        if m and met == 'PUT':
            b = self._corpo(); i = int(m.group(1))
            campos = {k: b[k] for k in ('titulo', 'autor', 'ano', 'chave', 'revista') if k in b}
            if campos:
                db.ex('UPDATE papers SET ' + ','.join(k + '=?' for k in campos) + ' WHERE id=?', list(campos.values()) + [i])
            return self._resp(200, paper_resumo(db.q1('SELECT * FROM papers WHERE id=?', (i,))))
        # ---- relações
        m = re.fullmatch(r'/api/papers/(\d+)/relacoes-auto', p)
        if m and met == 'POST':
            return self._resp(200, {'novas': relacoes_auto(int(m.group(1)))})
        if p == '/api/relacoes' and met == 'GET':
            if qs.get('ids'):
                ids = [int(x) for x in qs['ids'].split(',') if x.strip().isdigit()]
                marc = ','.join('?' * len(ids)) or 'NULL'
                return self._resp(200, db.q(f'SELECT * FROM relacoes WHERE origem IN ({marc}) AND destino IN ({marc})', ids + ids))
            if qs.get('paper'):
                return self._resp(200, db.q('SELECT r.* FROM relacoes r JOIN enunciados e ON e.id=r.origem WHERE e.paper_id=?', (int(qs['paper']),)))
            return self._resp(200, db.q('SELECT * FROM relacoes'))
        if p == '/api/relacoes' and met == 'POST':
            b = self._corpo()
            db.ex('INSERT OR IGNORE INTO relacoes (origem,destino,tipo,porque,auto) VALUES (?,?,?,?,0)', (b['origem'], b['destino'], b.get('tipo', 'usa'), b.get('porque', '')))
            return self._resp(200, {'ok': True})
        m = re.fullmatch(r'/api/relacoes/(\d+)', p)
        if m and met == 'DELETE':
            db.ex('DELETE FROM relacoes WHERE id=?', (int(m.group(1)),)); return self._resp(200, {'ok': True})
        # ---- diagramas e documentos (mesma forma: lista, cria, lê, grava, apaga)
        for base, tabela, campos in (('diagramas', 'diagramas', ('nome', 'dados')), ('documentos', 'documentos', ('nome', 'config', 'blocos'))):
            if p == f'/api/{base}' and met == 'GET':
                return self._resp(200, db.q(f'SELECT id,nome,criado,atualizado FROM {tabela} ORDER BY atualizado DESC'))
            if p == f'/api/{base}' and met == 'POST':
                b = self._corpo(); ag = db.agora()
                vals = {'nome': b.get('nome') or 'Sem nome'}
                for c in campos[1:]:
                    vals[c] = json.dumps(b[c], ensure_ascii=False) if c in b else ('[]' if c == 'blocos' else '{}')
                i = db.ex(f'INSERT INTO {tabela} (' + ','.join(vals) + ',criado,atualizado) VALUES (' + ','.join('?' * len(vals)) + ',?,?)', list(vals.values()) + [ag, ag])
                return self._resp(200, {'id': i})
            m = re.fullmatch(rf'/api/{base}/(\d+)', p)
            if m:
                i = int(m.group(1))
                if met == 'GET':
                    r = db.q1(f'SELECT * FROM {tabela} WHERE id=?', (i,))
                    if not r:
                        return self._resp(404, {'erro': 'não encontrado'})
                    for c in campos[1:]:
                        r[c] = json.loads(r[c] or ('[]' if c == 'blocos' else '{}'))
                    return self._resp(200, r)
                if met == 'PUT':
                    b = self._corpo(); sets = {}
                    if 'nome' in b:
                        sets['nome'] = b['nome']
                    for c in campos[1:]:
                        if c in b:
                            sets[c] = json.dumps(b[c], ensure_ascii=False)
                    sets['atualizado'] = db.agora()
                    db.ex(f'UPDATE {tabela} SET ' + ','.join(k + '=?' for k in sets) + ' WHERE id=?', list(sets.values()) + [i])
                    return self._resp(200, {'ok': True})
                if met == 'DELETE':
                    db.ex(f'DELETE FROM {tabela} WHERE id=?', (i,)); return self._resp(200, {'ok': True})
        # ---- TeX
        m = re.fullmatch(r'/api/documentos/(\d+)/tex', p)
        if m and met == 'GET':
            d = db.q1('SELECT * FROM documentos WHERE id=?', (int(m.group(1)),))
            cfg, blocos, ens, ps = dados_do_documento(d)
            texto, cites, pend = tex.gerar(cfg, blocos, ens, ps)
            return self._resp(200, {'tex': texto, 'citados': cites, 'pendentes': len(pend)})
        m = re.fullmatch(r'/api/documentos/(\d+)/compilar', p)
        if m and met == 'POST':
            i = int(m.group(1)); d = db.q1('SELECT * FROM documentos WHERE id=?', (i,))
            cfg, blocos, ens, ps = dados_do_documento(d)
            texto, cites, pend = tex.gerar(cfg, blocos, ens, ps)
            return self._resp(200, tex.compilar(i, texto, (cfg or {}).get('motor', 'pdflatex')))
        m = re.fullmatch(r'/api/documentos/(\d+)/pdf-info', p)
        if m and met == 'GET':
            pdf = db.DADOS / 'tex' / m.group(1) / 'main.pdf'
            if not pdf.exists():
                return self._resp(404, {'erro': 'ainda não compilado'})
            import pdfplumber
            with pdfplumber.open(pdf) as d:
                return self._resp(200, {'paginas': len(d.pages)})
        m = re.fullmatch(r'/api/documentos/(\d+)/pagina/(\d+)\.png', p)
        if m and met == 'GET':
            pdf = db.DADOS / 'tex' / m.group(1) / 'main.pdf'
            if not pdf.exists():
                return self._resp(404, {'erro': 'ainda não compilado'})
            dpi = max(60, min(400, int(qs.get('dpi', '130'))))
            base = db.DADOS / 'tex' / m.group(1) / f"pag_{m.group(2)}_{dpi}_{int(pdf.stat().st_mtime)}"
            if not Path(str(base) + '.png').exists():
                extrator._pdftoppm(pdf, int(m.group(2)), dpi, saida=base, gray=False)
            return self._arquivo(Path(str(base) + '.png'))
        m = re.fullmatch(r'/api/documentos/(\d+)/pdf', p)
        if m and met == 'GET':
            return self._arquivo(db.DADOS / 'tex' / m.group(1) / 'main.pdf')
        # ---- traduções (PT <-> EN)
        m = re.fullmatch(r'/api/enunciados/(\d+)/traducoes', p)
        if m and met == 'GET':
            i = int(m.group(1)); e = db.q1('SELECT * FROM enunciados WHERE id=?', (i,))
            res = {'pt': {}, 'en': {}, 'idioma': idioma.detectar(e['texto'])}
            for r in db.q('SELECT * FROM traducoes WHERE chave LIKE ?', (f'e{i}:%',)):
                campo = r['chave'].split(':')[1]
                res[r['lang']][campo] = {'texto': r['texto'], 'editado': bool(r['editado']), 'defasada': (not r['editado']) and r['origem_hash'] != tex.sha(e.get(campo) or '')}
            return self._resp(200, res)
        m = re.fullmatch(r'/api/enunciados/(\d+)/traducao', p)
        if m and met == 'PUT':
            i = int(m.group(1)); b = self._corpo(); e = db.q1('SELECT * FROM enunciados WHERE id=?', (i,))
            campo = b.get('campo', 'texto')
            db.ex('INSERT OR REPLACE INTO traducoes (chave,lang,texto,origem_hash,editado,atualizado) VALUES (?,?,?,?,1,?)', (f'e{i}:{campo}', b['lang'], b['texto'], tex.sha(e.get(campo) or ''), db.agora()))
            return self._resp(200, {'ok': True})
        m = re.fullmatch(r'/api/enunciados/(\d+)/traduzir', p)
        if m and met == 'POST':
            i = int(m.group(1)); b = self._corpo()
            return self._resp(200, {'tarefa': nova_tarefa(f'Traduzir enunciado {i} para {b["para"].upper()}', tarefa_traduzir_enunciado(i, b['para'], bool(b.get('forcar'))))})
        m = re.fullmatch(r'/api/documentos/(\d+)/traduzir', p)
        if m and met == 'POST':
            i = int(m.group(1)); d = db.q1('SELECT * FROM documentos WHERE id=?', (i,)); cfg = json.loads(d['config'] or '{}')
            alvo = cfg.get('traducao')
            if alvo not in ('pt', 'en'):
                return self._resp(400, {'erro': 'Escolha “Tudo em português” ou “Tudo em inglês” no documento.'})
            n = len(itens_do_documento(d, alvo))
            return self._resp(200, {'pendentes': n, 'tarefa': nova_tarefa(f'Traduzir documento “{d["nome"]}” ({n} trechos)', tarefa_traduzir_documento(i, alvo)) if n else None})
        # ---- a janela avisa que está aberta (ping) ou fechando
        if p == '/api/ping':
            ESTADO['ping'] = time.time(); ESTADO['fechando'] = 0.0
            return self._resp(200, {'ok': True})
        if p == '/api/fechando' and met == 'POST':
            ESTADO['fechando'] = time.time() + 8
            return self._resp(200, {'ok': True})
        # ---- tarefas
        if p == '/api/tarefas' and met == 'GET':
            return self._resp(200, sorted(tarefas.values(), key=lambda t: -t['id'])[:30])
        return self._resp(404, {'erro': 'rota desconhecida: ' + p})


ESTADO = {'ping': 0.0, 'fechando': 0.0, 'janela': False, 'inicio': time.time()}


def servidor_ativo(porta=PORTA):
    import socket
    s = socket.socket()
    s.settimeout(0.3)          # no Windows uma conexão recusada demora ~2 s: com timeout curto a abertura não espera por isso
    try:
        s.connect(('127.0.0.1', porta))
    except Exception:
        return False
    finally:
        s.close()
    try:
        urllib.request.urlopen(f'http://127.0.0.1:{porta}/api/config', timeout=3)
        return True
    except Exception:
        return False


SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


def abrir_sem_moldura(url):
    """janela sem a barra de título do Windows (WebView2 via pywebview, em app/libs); False se faltar algo"""
    host = RAIZ / 'janela_sem_moldura.py'
    if not host.exists() or not any((p / 'webview').exists() for p in (RAIZ / 'libs', RAIZ.parents[1] / 'app' / 'libs')):
        return False
    exe = sys.executable
    if exe.lower().endswith('python.exe') and Path(exe).with_name('pythonw.exe').exists() and sys.stdout is None:
        exe = str(Path(exe).with_name('pythonw.exe'))
    try:
        subprocess.Popen([exe, str(host), url.rstrip('/') + '/?sm=1'], creationflags=SEM_JANELA)
        return True
    except Exception:
        return False


def abrir_janela(url):
    """abre o programa numa janela própria: sem a barra do Windows (padrão) ou, se não der, no modo aplicativo do Edge/Chrome"""
    if '--moldura' not in sys.argv and abrir_sem_moldura(url):
        return True
    bases = [os.environ.get('ProgramFiles(x86)'), os.environ.get('ProgramFiles'), os.environ.get('LOCALAPPDATA')]
    for base in [b for b in bases if b]:
        for exe in (Path(base) / 'Microsoft' / 'Edge' / 'Application' / 'msedge.exe', Path(base) / 'Google' / 'Chrome' / 'Application' / 'chrome.exe'):
            if exe.exists():
                subprocess.Popen([str(exe), f'--app={url}', '--window-size=1500,920', '--no-first-run', '--no-default-browser-check'])
                return True
    webbrowser.open(url)
    return False


def vigia():
    """quando a janela do programa é fechada (e não há tarefas rodando), o servidor se encerra sozinho"""
    while True:
        time.sleep(3)
        if not ESTADO['janela']:
            continue
        ocupado = any(t['estado'] in ('na fila', 'rodando') for t in tarefas.values())
        agora = time.time()
        fechou = (ESTADO['fechando'] and agora > ESTADO['fechando']) or (ESTADO['ping'] and agora - ESTADO['ping'] > 180) \
            or (not ESTADO['ping'] and agora - ESTADO['inicio'] > 150)
        if fechou and not ocupado:
            os._exit(0)


class ServidorLocal(ThreadingHTTPServer):
    request_queue_size = 128          # a página pede muitos arquivos de uma vez; com a fila padrão (5) o Windows recusava alguns e a tela ficava em branco


def main():
    if sys.stdout is None or sys.stderr is None:          # pythonw: sem console, o registro vai para um arquivo
        log = open(db.DADOS / 'servidor.log', 'a', encoding='utf-8', buffering=1)
        sys.stdout = sys.stderr = log
    sem_janela = '--sem-navegador' in sys.argv
    if servidor_ativo():                                  # já está rodando: só abre outra janela
        if not sem_janela:
            abrir_janela(f'http://localhost:{PORTA}/')
        return
    srv = None
    for porta in range(PORTA, PORTA + 10):
        try:
            srv = ServidorLocal(('127.0.0.1', porta), H); break
        except OSError:
            continue
    if not srv:
        print('Nenhuma porta livre.'); sys.exit(1)
    url = f'http://localhost:{srv.server_address[1]}/'
    print('TexAnalyst'); print('  Endereço :', url); print('  Dados em :', db.DADOS); print('  Feche a janela do programa (ou esta, se houver) para encerrar.')
    pai = int(os.environ.get('TEXANALYST_PAI') or 0)
    if pai:          # aberto pelo WTeX: encerra quando o WTeX (processo pai) termina
        def _vigia_pai():
            if sys.platform != 'win32':          # Linux e macOS (experimental): o sinal 0 só pergunta se o processo existe
                while True:
                    time.sleep(5)
                    try:
                        os.kill(pai, 0)
                    except OSError:
                        os._exit(0)
            import ctypes
            k = ctypes.windll.kernel32
            while True:
                time.sleep(5)
                h = k.OpenProcess(0x1000, 0, pai)
                if not h:
                    os._exit(0)
                cod = ctypes.c_ulong(0); k.GetExitCodeProcess(h, ctypes.byref(cod)); k.CloseHandle(h)
                if cod.value != 259:
                    os._exit(0)
        threading.Thread(target=_vigia_pai, daemon=True).start()
    if not sem_janela:
        ESTADO['janela'] = '--navegador' not in sys.argv
        threading.Thread(target=vigia, daemon=True).start()
        threading.Timer(0.8, lambda: abrir_janela(url) if ESTADO['janela'] else webbrowser.open(url)).start()
    def _aquece():          # carrega as bibliotecas pesadas depois que o servidor já responde
        try:
            import cv2, numpy, pdfplumber  # noqa: F401
        except Exception:
            pass
    threading.Thread(target=_aquece, daemon=True).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
