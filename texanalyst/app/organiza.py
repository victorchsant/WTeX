"""TexAnalyst — organização da biblioteca: ler o título/ano de cada PDF, renomear o arquivo pelo título e arrumar os PDFs em pastas.
Tudo passa por uma PRÉVIA (propostas) e só depois é aplicado; a última operação pode ser desfeita (dados/historico_organiza.json)."""
import json
import os
import re
import time
from collections import Counter
from pathlib import Path

import db

HIST = db.DADOS / 'historico_organiza.json'
CABECALHO = re.compile(r'^(journal|jour\.|computers? and|proceedings|annals|communications|comm\.|nonlinear analysis|applied|international|transactions|bulletin|archive|available online|contents lists|research article|original article|article|preprint|arxiv|mathematical|mathematics|siam|elsevier|springer|abstract|ann\.|j\.|commun\.).*(journal|applications|mathematics|mathematical|analysis|sciences|physics|equations|society|letters|review)?', re.I)
LIXO_TITULO = re.compile(r'^(untitled|microsoft word|document\d*|slide \d+|arxiv|paper|article|manuscript|no title)|\.(pdf|docx?|tex|dvi|dvi)$', re.I)


# ------------------------------------------------------------------ leitura de título e ano
def _limpa_titulo(t):
    t = re.sub(r'\s+', ' ', t).strip(' .,;:·•*')
    t = re.sub(r'(\w)- (\w)', r'\1\2', t) if re.search(r'\w- [a-z]', t) else t          # hifenização de fim de linha
    return t


def titulo_do_pdf(caminho):
    """(título, ano) lidos do PDF: o título é o bloco de maior fonte no alto da 1ª página (senão os metadados); o ano vem dos metadados ou do texto da 1ª página"""
    import pdfplumber
    titulo, ano = '', ''
    with pdfplumber.open(caminho) as pdf:
        meta = pdf.metadata or {}
        pg = pdf.pages[0]
        H = float(pg.height)
        try:
            ps = [w for w in pg.extract_words(extra_attrs=['size']) if w['top'] < 0.55 * H and w['top'] > 0.035 * H and w['size'] >= 8 and len(w['text'].strip()) > 0]
        except Exception:
            ps = []
        if ps:
            linhas = {}
            for w in ps:
                linhas.setdefault(round(w['top'] / 2.0), []).append(w)
            ordem = sorted(linhas.values(), key=lambda ws: min(x['top'] for x in ws))
            info = [(min(x['top'] for x in ws), max(x['size'] for x in ws), ' '.join(x['text'] for x in sorted(ws, key=lambda x: x['x0']))) for ws in ordem]
            tamanhos = sorted({round(s * 2) / 2 for _, s, _ in info}, reverse=True)
            for s in tamanhos:                     # do maior para o menor corpo de letra: o primeiro bloco que parece título
                bloco, ult, achou = [], None, None
                for top, tam, tx in info + [(1e9, 0, '')]:
                    if abs(tam - s) <= 0.6 and (ult is None or top - ult[0] < 2.4 * ult[1]):
                        bloco.append(tx); ult = (top, tam)
                    else:
                        if bloco:
                            cand = _limpa_titulo(' '.join(bloco))
                            if len(cand.split()) >= 3 and 12 <= len(cand) <= 260 and not LIXO_TITULO.search(cand) and not CABECALHO.search(cand):
                                achou = cand
                                break
                        bloco, ult = ([tx], (top, tam)) if abs(tam - s) <= 0.6 else ([], None)
                if achou:
                    titulo = achou
                    break
        m = str(meta.get('Title') or '').strip()
        if not titulo and 8 <= len(m) <= 260 and not LIXO_TITULO.search(m) and not CABECALHO.search(m) and len(m.split()) >= 3:
            titulo = _limpa_titulo(m)
        cd = str(meta.get('CreationDate') or '')
        mm = re.search(r'(19[5-9]\d|20[0-3]\d)', cd)
        try:
            texto = (pg.extract_text() or '')[:6000]
        except Exception:
            texto = ''
        hoje = time.localtime().tm_year
        pub = [int(a) for a in re.findall(r'(?:©|\(c\)|copyright|received|accepted|published|revised|available online|submitted)[^\n]{0,60}?\b(19[5-9]\d|20[0-3]\d)\b', texto, flags=re.I) if int(a) <= hoje + 1]
        anos = [int(a) for a in re.findall(r'\b(19[5-9]\d|20[0-3]\d)\b', texto) if int(a) <= hoje + 1]
        if pub:
            ano = str(max(pub))
        elif anos:
            ano = str(sorted(Counter(anos).items(), key=lambda kv: (-kv[1], -kv[0]))[0][0])
        elif mm:
            ano = mm.group(1)
    return titulo, ano


def le_titulos(ids=None, forcar=False):
    """preenche titulo/ano dos artigos que ainda não têm (nunca sobrescreve o que o usuário escreveu, salvo forcar); devolve quantos foram lidos"""
    rs = db.q('SELECT * FROM papers' + (' WHERE id IN (%s)' % ','.join('?' * len(ids)) if ids else ''), list(ids or []))
    n = 0
    for r in rs:
        if (r['titulo'] and r['ano'] and not forcar) or not Path(r['caminho']).exists():
            continue
        try:
            t, a = titulo_do_pdf(r['caminho'])
        except Exception:
            continue
        campos = {}
        if t and (forcar or not r['titulo']):
            campos['titulo'] = t
        if a and (forcar or not r['ano']):
            campos['ano'] = a
        if campos:
            db.ex('UPDATE papers SET ' + ','.join(k + '=?' for k in campos) + ' WHERE id=?', list(campos.values()) + [r['id']])
            n += 1
    return n


# ------------------------------------------------------------------ nomes
def limpa_nome(s, maximo=110):
    s = re.sub(r'[\\/:*?"<>|\r\n\t]+', ' ', s or '')
    s = re.sub(r'\s+', ' ', s).strip(' .')
    return s[:maximo].rstrip(' .')


def _sobrenome(autor):
    a = (autor or '').strip()
    if not a:
        return ''
    primeiro = re.split(r'\s*(?:;| and | e | & |,\s*(?=[A-Z][a-z]+\s+[A-Z]))', a)[0].strip()
    if ',' in primeiro:
        return primeiro.split(',')[0].strip()
    partes = primeiro.split()
    return partes[-1] if partes else ''


def _livre(destino, usados):
    """destino sem colidir com arquivo existente nem com outro item da mesma operação"""
    d = Path(destino)
    k = 2
    while (d.exists() or str(d).lower() in usados):
        d = Path(destino).with_name(f'{Path(destino).stem} ({k}){Path(destino).suffix}')
        k += 1
    return d


def propostas_renomear(ids=None, formato='{titulo}'):
    le_titulos(ids)
    rs = db.q('SELECT * FROM papers' + (' WHERE id IN (%s)' % ','.join('?' * len(ids)) if ids else '') + ' ORDER BY nome', list(ids or []))
    usados, out = set(), []
    for r in rs:
        atual = Path(r['caminho'])
        base = formato.replace('{titulo}', r['titulo'] or '').replace('{ano}', r['ano'] or '').replace('{autor}', _sobrenome(r['autor']))
        base = re.sub(r'\(\s*\)|\[\s*\]', '', base)
        base = re.sub(r'(^[\s\-–]+|[\s\-–]+$)', '', re.sub(r'\s*[-–]\s*[-–]\s*', ' - ', base))
        nome = limpa_nome(base)
        if not r['titulo'] or not nome:
            out.append({'id': r['id'], 'atual': atual.name, 'novo': atual.name, 'motivo': 'título não encontrado', 'ok': False})
            continue
        novo = atual.with_name(nome + atual.suffix)
        if novo == atual:
            out.append({'id': r['id'], 'atual': atual.name, 'novo': atual.name, 'motivo': 'já está com esse nome', 'ok': False})
            usados.add(str(atual).lower())
            continue
        novo = _livre(novo, usados)
        usados.add(str(novo).lower())
        out.append({'id': r['id'], 'atual': atual.name, 'novo': novo.name, 'destino': str(novo), 'titulo': r['titulo'], 'ok': True})
    return out


def pasta_base():
    try:
        cfg = json.loads((db.DADOS / 'config.json').read_text(encoding='utf-8'))
        p = (cfg.get('pasta') or '').strip()
    except Exception:
        p = ''
    return Path(p) if p and Path(p).is_dir() else None


def propostas_pastas(ids=None, criterio='ano', manual=''):
    """criterio: 'ano' | 'autor' | 'manual' (nome da pasta em `manual`) | 'plana' (tira de todas as subpastas: tudo na pasta principal)"""
    le_titulos(ids) if criterio == 'ano' else None
    rs = db.q('SELECT * FROM papers' + (' WHERE id IN (%s)' % ','.join('?' * len(ids)) if ids else '') + ' ORDER BY nome', list(ids or []))
    base = pasta_base()
    if base is None:
        pais = {str(Path(r['caminho']).parent) for r in rs}
        base = Path(os.path.commonpath(pais)) if pais else None
    if base is None:
        return {'base': '', 'itens': []}
    usados, out = set(), []
    for r in rs:
        atual = Path(r['caminho'])
        try:
            atual.relative_to(base)
        except ValueError:
            out.append({'id': r['id'], 'atual': atual.name, 'pasta': '(fora da pasta da biblioteca)', 'ok': False, 'motivo': 'fora da pasta principal'})
            continue
        if criterio == 'ano':
            sub = r['ano'] or 'Sem ano'
        elif criterio == 'autor':
            sub = limpa_nome(_sobrenome(r['autor'])) or 'Sem autor'
        elif criterio == 'manual':
            sub = limpa_nome(manual)
        else:
            sub = ''
        alvo = (base / sub / atual.name) if sub else (base / atual.name)
        if alvo == atual:
            out.append({'id': r['id'], 'atual': atual.name, 'pasta': sub or '(pasta principal)', 'ok': False, 'motivo': 'já está nessa pasta'})
            usados.add(str(atual).lower())
            continue
        alvo = _livre(alvo, usados)
        usados.add(str(alvo).lower())
        out.append({'id': r['id'], 'atual': atual.name, 'pasta': sub or '(pasta principal)', 'novo': alvo.name, 'destino': str(alvo), 'de': str(atual.parent.relative_to(base)) or '.', 'ok': True})
    return {'base': str(base), 'itens': out}


# ------------------------------------------------------------------ aplicar e desfazer
def aplica(itens, base=None):
    """itens: [{id, destino}] -> move/renomeia os arquivos e atualiza o banco; devolve {feitos, falhas}"""
    feitos, falhas, hist = 0, [], []
    for it in itens:
        r = db.q1('SELECT * FROM papers WHERE id=?', (int(it['id']),))
        if not r:
            continue
        origem, destino = Path(r['caminho']), Path(it['destino'])
        try:
            if not origem.exists():
                raise FileNotFoundError('arquivo de origem não existe')
            if destino.exists():
                raise FileExistsError('já existe um arquivo com esse nome')
            if base is not None:
                destino.resolve().relative_to(Path(base).resolve())
            destino.parent.mkdir(parents=True, exist_ok=True)
            os.rename(origem, destino)
            db.ex('UPDATE papers SET caminho=?, nome=? WHERE id=?', (str(destino), destino.stem, r['id']))
            hist.append({'id': r['id'], 'de': str(origem), 'para': str(destino)})
            feitos += 1
        except Exception as e:
            falhas.append({'id': r['id'], 'arquivo': origem.name, 'erro': str(e)})
    if hist:
        HIST.write_text(json.dumps({'quando': db.agora(), 'itens': hist}, ensure_ascii=False), encoding='utf-8')
    return {'feitos': feitos, 'falhas': falhas}


def desfaz():
    """volta a última operação (renomear/mover) e apaga as pastas que ficaram vazias"""
    try:
        h = json.loads(HIST.read_text(encoding='utf-8'))
    except Exception:
        return {'feitos': 0, 'falhas': [], 'erro': 'Não há operação para desfazer.'}
    feitos, falhas = 0, []
    for it in reversed(h['itens']):
        try:
            para, de = Path(it['para']), Path(it['de'])
            if not para.exists():
                raise FileNotFoundError('arquivo não está mais no destino')
            if de.exists():
                raise FileExistsError('o nome antigo já está ocupado')
            de.parent.mkdir(parents=True, exist_ok=True)
            os.rename(para, de)
            db.ex('UPDATE papers SET caminho=?, nome=? WHERE id=?', (str(de), de.stem, it['id']))
            feitos += 1
            try:
                para.parent.rmdir()          # só remove se estiver vazia
            except OSError:
                pass
        except Exception as e:
            falhas.append({'id': it['id'], 'arquivo': Path(it['para']).name, 'erro': str(e)})
    if not falhas:
        HIST.unlink(missing_ok=True)
    return {'feitos': feitos, 'falhas': falhas}


def pastas_da_biblioteca():
    """subpastas (relativas à pasta principal) onde há artigos: [{pasta, n}]"""
    base = pasta_base()
    cont = Counter()
    for r in db.q('SELECT caminho FROM papers'):
        p = Path(r['caminho']).parent
        try:
            rel = str(p.relative_to(base)) if base else p.name
        except ValueError:
            rel = p.name
        cont['' if rel == '.' else rel] += 1
    return [{'pasta': k, 'n': v} for k, v in sorted(cont.items())]
