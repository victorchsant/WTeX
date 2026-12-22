"""Banco de dados (SQLite, biblioteca padrão). Tudo fica em dados/biblioteca.db."""
import json, os, sqlite3, threading, time
from pathlib import Path

RAIZ = Path(__file__).resolve().parent
def _caminhos():
    """o módulo de caminhos do WTeX, carregado pelo arquivo: os dois programas têm módulos com o mesmo nome, então não entra no sys.path"""
    import importlib.util
    app = Path(os.environ.get('WTEX_APP') or (RAIZ.parents[1] / 'app'))
    spec = importlib.util.spec_from_file_location('wtex_caminhos', app / 'caminhos.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


DADOS = _caminhos().dados_texanalyst()          # TEXANALYST_DADOS: outra pasta de dados (testes; o WTeX usa a de sempre)
for sub in ('', 'paginas', 'recortes', 'tmp'):
    (DADOS / sub).mkdir(parents=True, exist_ok=True)

_lock = threading.RLock()
_con = sqlite3.connect(str(DADOS / 'biblioteca.db'), check_same_thread=False)
_con.row_factory = sqlite3.Row

SCHEMA = """
CREATE TABLE IF NOT EXISTS papers (
  id INTEGER PRIMARY KEY, caminho TEXT UNIQUE, nome TEXT, titulo TEXT DEFAULT '',
  paginas INTEGER DEFAULT 0, larg REAL DEFAULT 0, alt REAL DEFAULT 0,
  estado TEXT DEFAULT 'novo', analisado_em TEXT DEFAULT '', segundos REAL DEFAULT 0);
CREATE TABLE IF NOT EXISTS enunciados (
  id INTEGER PRIMARY KEY, paper_id INTEGER, tipo TEXT, rotulo TEXT DEFAULT '', numero TEXT DEFAULT '',
  titulo TEXT DEFAULT '', texto TEXT DEFAULT '', texto_auto TEXT DEFAULT '', regioes TEXT DEFAULT '[]',
  pagina INTEGER DEFAULT 0, status TEXT DEFAULT 'auto', ocr INTEGER DEFAULT 0,
  criado TEXT, atualizado TEXT);
CREATE INDEX IF NOT EXISTS ix_enun_paper ON enunciados(paper_id);
"""
SCHEMA += """
CREATE TABLE IF NOT EXISTS relacoes (
  id INTEGER PRIMARY KEY, origem INTEGER, destino INTEGER, tipo TEXT DEFAULT 'usa', porque TEXT DEFAULT '',
  auto INTEGER DEFAULT 0, UNIQUE(origem, destino, tipo));
CREATE TABLE IF NOT EXISTS diagramas (
  id INTEGER PRIMARY KEY, nome TEXT, dados TEXT DEFAULT '{}', criado TEXT, atualizado TEXT);
CREATE TABLE IF NOT EXISTS documentos (
  id INTEGER PRIMARY KEY, nome TEXT, config TEXT DEFAULT '{}', blocos TEXT DEFAULT '[]', criado TEXT, atualizado TEXT);
CREATE TABLE IF NOT EXISTS traducoes (
  chave TEXT, lang TEXT, texto TEXT DEFAULT '', origem_hash TEXT DEFAULT '', editado INTEGER DEFAULT 0, atualizado TEXT, PRIMARY KEY (chave, lang));
"""
with _lock:
    _con.executescript(SCHEMA)
    cols = {r['name'] for r in _con.execute('PRAGMA table_info(papers)').fetchall()}
    for c in ('autor', 'ano', 'chave', 'revista', 'fonte'):          # fonte: o .tex de onde o artigo é lido
        if c not in cols:
            _con.execute(f"ALTER TABLE papers ADD COLUMN {c} TEXT DEFAULT ''")
    colse = {r['name'] for r in _con.execute('PRAGMA table_info(enunciados)').fetchall()}
    if 'prova' not in colse:
        _con.execute("ALTER TABLE enunciados ADD COLUMN prova TEXT DEFAULT ''")
    _con.commit()


def agora():
    return time.strftime('%Y-%m-%dT%H:%M:%S')


def q(sql, params=()):
    with _lock:
        return [dict(r) for r in _con.execute(sql, params).fetchall()]


def q1(sql, params=()):
    r = q(sql, params)
    return r[0] if r else None


def ex(sql, params=()):
    with _lock:
        cur = _con.execute(sql, params)
        _con.commit()
        return cur.lastrowid


def enun(row):
    """linha do banco -> dicionário pronto para a interface"""
    if row is None:
        return None
    row = dict(row)
    row['regioes'] = json.loads(row.get('regioes') or '[]')
    return row
