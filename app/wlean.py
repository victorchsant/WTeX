"""WLean — Lean + dossiê de revisão para o WTeX (módulo separável; vai virar plataforma própria).
  estado()            Lean instalado? versão, caminho, tarefa de instalação em andamento
  instala()           baixa o elan (gerenciador oficial do Lean, github.com/leanprover/elan) para dados/wlean/elan e o Lean estável (núcleo, sem Mathlib)
  verifica(codigo)    roda `lean` no código e devolve mensagens [{linha, coluna, nivel, msg}], contando os `sorry`
  MODELOS             modelos prontos (núcleo do Lean, verificados) e modelos Mathlib (precisam do Mathlib; ainda não verificados aqui)
  dossie.py           dossiê de revisão + esqueleto Lean + prompt para IA, a partir de um .tex
Tudo local; só a instalação usa a internet. O Lean verifica a prova; o WLean não decide nada por conta própria."""
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.request
import zipfile
from pathlib import Path

AQUI = Path(__file__).resolve().parent
PASTA = Path(os.environ.get('WTEX_DADOS') or (AQUI.parent / 'dados')) / 'wlean'
# WTEX_ELAN / WTEX_MATHLIB: usar um Lean já instalado em outro lugar (os testes usam o Lean real, gravando numa pasta de teste)
_DE_FORA = bool(os.environ.get('WTEX_ELAN') or os.environ.get('WTEX_MATHLIB'))
ELAN = Path(os.environ.get('WTEX_ELAN') or (PASTA / 'elan'))
URL_ELAN = 'https://github.com/leanprover/elan/releases/download/v4.4.0/elan-x86_64-pc-windows-msvc.zip'
_T = {'baixando': False, 'msg': '', 'erro': '', 'inicio': 0}
_SEM_JANELA = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
PASTA_ML = Path(os.environ.get('WTEX_MATHLIB') or (PASTA / 'mathlib'))
_M = {'instalando': False, 'msg': '', 'etapa': '', 'erro': '', 'inicio': 0, 'log': []}
TESTE_ML = "import Mathlib.Data.Real.Basic\nimport Mathlib.Tactic.NormNum\nexample : (2 : ℝ) + 2 = 4 := by norm_num\n"


def _acha_git():
    g = shutil.which('git')
    if g:
        return g
    for c in (r'C:\Program Files\Git\cmd\git.exe', r'C:\Program Files (x86)\Git\cmd\git.exe', r'C:\Program Files\Git\bin\git.exe'):
        if os.path.exists(c):
            return c
    base = Path(os.environ.get('LOCALAPPDATA', '')) / 'GitHubDesktop'
    if base.is_dir():
        for g in sorted(base.glob('app-*/resources/app/git/cmd/git.exe'), reverse=True):
            return str(g)
    return ''


def _env():
    e = dict(os.environ)
    e['ELAN_HOME'] = str(ELAN)
    extra = [str(ELAN / 'bin')]
    g = _acha_git()
    if g:
        extra.append(str(Path(g).parent))
    e['PATH'] = os.pathsep.join(extra) + os.pathsep + e.get('PATH', '')
    return e


def acha():
    for p in (ELAN / 'bin' / 'lean.exe', ELAN / 'bin' / 'lean'):
        if p.exists():
            return str(p)
    return shutil.which('lean')


def _versao():
    exe = acha()
    if not exe:
        return ''
    try:
        r = subprocess.run([exe, '--version'], capture_output=True, timeout=40, env=_env(), creationflags=_SEM_JANELA)
        if r.returncode == 0:
            return r.stdout.decode('utf-8', 'replace').strip()
    except Exception:
        pass
    return ''


def estado():
    exe = acha()
    v = _versao() if exe and not _T['baixando'] else ''
    return {'instalado': bool(v), 'caminho': exe or '', 'versao': v, 'elan': (ELAN / 'bin' / 'elan.exe').exists(), 'baixando': _T['baixando'],
            'msg': _T['msg'], 'erro': _T['erro'], 'segundos': int(time.time() - _T['inicio']) if _T['baixando'] else 0,
            'mathlib': (PASTA_ML / '.mathlib_ok').exists(), 'mathlib_instalando': _M['instalando'], 'mathlib_msg': _M['msg'], 'mathlib_etapa': _M['etapa'], 'mathlib_erro': _M['erro'],
            'mathlib_segundos': int(time.time() - _M['inicio']) if _M['instalando'] else 0, 'git': bool(_acha_git())}


def _instala():
    try:
        PASTA.mkdir(parents=True, exist_ok=True)
        if not (ELAN / 'bin' / 'elan.exe').exists():
            _T['msg'] = 'baixando o elan (gerenciador do Lean)…'
            zip_ = PASTA / 'elan.zip'
            req = urllib.request.Request(URL_ELAN, headers={'User-Agent': 'WTeX'})
            with urllib.request.urlopen(req, timeout=60) as r, open(zip_, 'wb') as f:
                shutil.copyfileobj(r, f)
            with zipfile.ZipFile(zip_) as z:
                z.extractall(PASTA / 'elan_init')
            zip_.unlink(missing_ok=True)
            exe = next((PASTA / 'elan_init').rglob('elan-init.exe'), None)
            if not exe:
                raise RuntimeError('O pacote do elan não contém o elan-init.exe.')
            ELAN.mkdir(parents=True, exist_ok=True)
            r = subprocess.run([str(exe), '-y', '--no-modify-path', '--default-toolchain', 'none'], capture_output=True, env=_env(), timeout=600, creationflags=_SEM_JANELA)
            if r.returncode != 0:
                raise RuntimeError('elan-init falhou: ' + r.stderr.decode('utf-8', 'replace')[-300:])
            shutil.rmtree(PASTA / 'elan_init', ignore_errors=True)
        _T['msg'] = 'baixando o Lean estável (centenas de MB; pode levar alguns minutos)…'
        r = subprocess.run([str(ELAN / 'bin' / 'elan.exe'), 'toolchain', 'install', 'leanprover/lean4:stable'], capture_output=True, env=_env(), timeout=3000, creationflags=_SEM_JANELA)
        if r.returncode != 0:
            raise RuntimeError('Não consegui instalar o Lean: ' + (r.stderr or r.stdout).decode('utf-8', 'replace')[-400:])
        subprocess.run([str(ELAN / 'bin' / 'elan.exe'), 'default', 'leanprover/lean4:stable'], capture_output=True, env=_env(), timeout=120, creationflags=_SEM_JANELA)
        _T['msg'] = 'pronto'
    except Exception as e:
        _T['erro'] = str(e)
    finally:
        _T['baixando'] = False


def instala():
    if _T['baixando']:
        return {'ok': True, 'ja': True}
    _T.update(baixando=True, msg='começando…', erro='', inicio=time.time())
    threading.Thread(target=_instala, daemon=True).start()
    return {'ok': True}


def _versao_lean():
    v = _versao()
    m = re.search(r'version (\d+\.\d+\.\d+)', v)
    return m.group(1) if m else ''


def _roda_stream(cmd, cwd, etapa):
    """roda um comando mostrando a última linha da saída; devolve o código de retorno"""
    _M['etapa'] = etapa
    p = subprocess.Popen(cmd, cwd=str(cwd), env=_env(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, creationflags=_SEM_JANELA)
    for lin in iter(p.stdout.readline, b''):
        s = lin.decode('utf-8', 'replace').strip()
        if s:
            _M['msg'] = s[:200]
            _M['log'].append(s)
            del _M['log'][:-200]
    p.wait()
    return p.returncode


def _instala_mathlib():
    try:
        if not _versao():
            raise RuntimeError('Instale o Lean primeiro.')
        if not _acha_git():
            raise RuntimeError('O Mathlib é baixado com o git, que não foi encontrado. Instale o Git para Windows (git-scm.com) e tente de novo.')
        v = _versao_lean()
        lake = str(ELAN / 'bin' / 'lake.exe')
        PASTA_ML.mkdir(parents=True, exist_ok=True)
        (PASTA_ML / 'lean-toolchain').write_text('leanprover/lean4:v%s\n' % v, encoding='utf-8')
        (PASTA_ML / 'lakefile.toml').write_text('name = "wlean"\ndefaultTargets = []\n\n[[require]]\nname = "mathlib"\ngit = "https://github.com/leanprover-community/mathlib4.git"\nrev = "v%s"\n' % v, encoding='utf-8')
        if not (PASTA_ML / '.lake' / 'packages' / 'mathlib' / 'Mathlib.lean').exists():
            rc = _roda_stream([lake, 'update'], PASTA_ML, 'baixando o código do Mathlib (git)')
            if rc != 0:
                raise RuntimeError('lake update falhou: ' + ' | '.join(_M['log'][-4:]))
        # o Lean que o Mathlib pede (o lean-toolchain dele) precisa estar instalado
        tc = (PASTA_ML / '.lake' / 'packages' / 'mathlib' / 'lean-toolchain')
        if tc.exists():
            (PASTA_ML / 'lean-toolchain').write_text(tc.read_text(encoding='utf-8'), encoding='utf-8')
        rc = _roda_stream([lake, 'exe', 'cache', 'get'], PASTA_ML, 'baixando o Mathlib já compilado (vários GB)')
        if rc != 0:
            raise RuntimeError('lake exe cache get falhou: ' + ' | '.join(_M['log'][-4:]))
        _M['etapa'] = 'testando'
        _M['msg'] = 'verificando um teorema com Mathlib…'
        (PASTA_ML / 'Teste.lean').write_text(TESTE_ML, encoding='utf-8')
        r = subprocess.run([lake, 'env', 'lean', 'Teste.lean'], cwd=str(PASTA_ML), env=_env(), capture_output=True, timeout=1800, creationflags=_SEM_JANELA)
        if r.returncode != 0:
            raise RuntimeError('O teste com Mathlib falhou: ' + (r.stdout + r.stderr).decode('utf-8', 'replace')[-500:])
        (PASTA_ML / '.mathlib_ok').write_text(v, encoding='utf-8')
        _M['msg'] = 'pronto'
    except Exception as e:
        _M['erro'] = str(e)
    finally:
        _M['instalando'] = False
        _M['etapa'] = ''


def instala_mathlib():
    if _M['instalando']:
        return {'ok': True, 'ja': True}
    _M.update(instalando=True, msg='começando…', etapa='preparando', erro='', inicio=time.time(), log=[])
    threading.Thread(target=_instala_mathlib, daemon=True).start()
    return {'ok': True}


_MSG = re.compile(r'^(?P<arq>.*?\.lean):(?P<l>\d+):(?P<c>\d+): (?P<n>error|warning|info)(?:\([^)]*\))?: ?(?P<m>.*)$')


def analisa_saida(texto, deslocamento=0):
    itens = []
    for lin in texto.replace('\r\n', '\n').split('\n'):
        m = _MSG.match(lin)
        if m:
            itens.append({'linha': int(m.group('l')) - deslocamento, 'coluna': int(m.group('c')) + 1, 'nivel': {'error': 'erro', 'warning': 'aviso', 'info': 'info'}[m.group('n')], 'msg': m.group('m')})
        elif itens and lin.strip():
            itens[-1]['msg'] += '\n' + lin
    return itens


def _roda(cmd, tempo, cwd):
    """como subprocess.run, mas no tempo esgotado encerra a ÁRVORE de processos: no Windows, matar o lake deixava o lean vivo,
    ocupando gigabytes de memória (e a leitura da saída ficava esperando por ele)"""
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=_env(), cwd=cwd, creationflags=_SEM_JANELA)
    try:
        saida, erro = p.communicate(timeout=tempo)
    except subprocess.TimeoutExpired:
        if os.name == 'nt':
            subprocess.run(['taskkill', '/F', '/T', '/PID', str(p.pid)], capture_output=True, creationflags=_SEM_JANELA)
        else:
            p.kill()
        try:
            p.communicate(timeout=20)
        except Exception:  # noqa: BLE001
            pass
        raise
    return saida, erro


def verifica(codigo, tempo=180):
    """roda o Lean no código. Devolve {ok, itens, erros, sorries, bruto}"""
    exe = acha()
    if not exe:
        return {'ok': False, 'erro': 'O Lean ainda não está instalado (use “Instalar Lean”).'}
    usa_ml = bool(re.search(r'^\s*import\s+Mathlib', codigo, re.M))
    if usa_ml and not (PASTA_ML / '.mathlib_ok').exists():
        return {'ok': False, 'erro': 'Este código usa Mathlib, que ainda não está instalado no WLean: abra WLean › Verificar em Lean › “Instalar Mathlib”. Os modelos “Núcleo” funcionam sem ele.'}
    tmp = PASTA / 'tmp'          # com Mathlib o Lean roda de dentro do projeto (cwd), mas o arquivo pode estar aqui
    tmp.mkdir(parents=True, exist_ok=True)
    arq = tmp / ('v%d_%d.lean' % (int(time.time() * 1000), threading.get_ident() % 100000))
    arq.write_text(codigo.replace('\r\n', '\n'), encoding='utf-8')
    try:
        if usa_ml:          # o Mathlib precisa do ambiente do projeto (lake env): carregar o Mathlib leva alguns segundos
            tempo = max(tempo, 300)
            saida, erro = _roda([str(ELAN / 'bin' / 'lake.exe'), 'env', 'lean', str(arq)], tempo, str(PASTA_ML))
        else:
            saida, erro = _roda([exe, str(arq)], tempo, str(tmp))
        bruto = (saida + b'\n' + erro).decode('utf-8', 'replace')
    except subprocess.TimeoutExpired:
        return {'ok': False, 'erro': 'O Lean passou de %d s: simplifique ou divida o código.' % tempo}
    finally:
        try:
            arq.unlink()
        except OSError:
            pass
    itens = analisa_saida(bruto)
    erros = sum(1 for i in itens if i['nivel'] == 'erro')
    sorries = sum(1 for i in itens if 'sorry' in i['msg'])
    return {'ok': True, 'itens': itens, 'erros': erros, 'sorries': sorries, 'verificado': erros == 0 and sorries == 0, 'bruto': bruto.strip()[:6000]}


# ---------------------------------------------------------------------- tamanhos e remoção (liberar o disco depois dos testes)
def _tamanho(pasta):
    total = 0
    for raiz, dirs, arqs in os.walk(str(pasta)):
        for a in arqs:
            try:
                total += os.lstat(os.path.join(raiz, a)).st_size
            except OSError:
                pass
    return total


def tamanhos():
    return {'ok': True, 'lean': _tamanho(ELAN) if ELAN.exists() else 0, 'mathlib': _tamanho(PASTA_ML) if PASTA_ML.exists() else 0}


def _apaga_arvore(pasta):
    def forca(func, caminho, _exc):          # arquivos do git são somente leitura no Windows
        try:
            os.chmod(caminho, 0o700)
            func(caminho)
        except OSError:
            pass
    shutil.rmtree(str(pasta), onerror=forca)


def remove(o_que):
    """o_que: 'mathlib' (só a biblioteca), 'lean' (Lean + Mathlib) ou 'tudo' (também as pastas de teste); a configuração da IA (ia.json) é mantida"""
    if _DE_FORA:
        return {'ok': False, 'erro': 'O Lean em uso veio de WTEX_ELAN/WTEX_MATHLIB (instalado fora desta pasta de dados): não é removido por aqui.'}
    if _T['baixando'] or _M['instalando']:
        return {'ok': False, 'erro': 'Há uma instalação em andamento: espere terminar.'}
    antes = tamanhos()
    if o_que in ('mathlib', 'lean', 'tudo') and PASTA_ML.exists():
        _apaga_arvore(PASTA_ML)
    if o_que in ('lean', 'tudo') and ELAN.exists():
        _apaga_arvore(ELAN)
    if o_que == 'tudo':
        for sub in ('tmp', 'elan_init'):
            if (PASTA / sub).exists():
                _apaga_arvore(PASTA / sub)
    return {'ok': True, 'liberado': antes['lean'] * (o_que in ('lean', 'tudo')) + antes['mathlib'], 'estado': estado()}


# ---------------------------------------------------------------------- tentar fechar os "sorry" com as táticas automáticas do Lean
TATICAS_NUCLEO = ['rfl', 'trivial', 'decide', 'simp', 'simp_arith', 'omega', 'assumption', 'exact?', 'simp_all', 'constructor <;> simp', 'intro h; simp_all', 'induction n <;> simp_all', 'cases n <;> simp_all']
TATICAS_MATHLIB = ['norm_num', 'ring', 'linarith', 'nlinarith [sq_nonneg (a - b), sq_nonneg (a + b)]', 'positivity', 'field_simp', 'tauto', 'aesop', 'gcongr', 'push_neg; simp', 'ring_nf', 'simp; ring', 'exact?']
_RE_SORRY = re.compile(r'\bsorry\b')


def _posicoes_sorry(codigo):
    """posições dos `sorry` que não estão em comentário de linha"""
    pos = []
    for m in _RE_SORRY.finditer(codigo):
        ini = codigo.rfind('\n', 0, m.start()) + 1
        if '--' in codigo[ini:m.start()]:
            continue
        pos.append(m.start())
    return pos


def tenta_fechar(codigo, indice=0, extras=None):
    """troca o `sorry` de número `indice` por cada tática automática (em paralelo) e diz quais fecham a meta. Devolve {ok, candidatas:[{tatica, ok, dica, itens}], total_sorry}"""
    from concurrent.futures import ThreadPoolExecutor
    pos = _posicoes_sorry(codigo)
    if not pos:
        return {'ok': False, 'erro': 'Não há nenhum `sorry` no código para tentar fechar.'}
    indice = max(0, min(int(indice or 0), len(pos) - 1))
    usa_ml = bool(re.search(r'^\s*import\s+Mathlib', codigo, re.M))
    cands = list(extras or []) + (TATICAS_MATHLIB if usa_ml else []) + TATICAS_NUCLEO
    vistos, lista = set(), []
    for c in cands:
        if c not in vistos:
            vistos.add(c)
            lista.append(c)
    ini = pos[indice]

    def um(tat):
        novo = codigo[:ini] + tat + codigo[ini + len('sorry'):]
        r = verifica(novo, tempo=90)
        if not r.get('ok'):
            return {'tatica': tat, 'ok': False, 'erro': r.get('erro', '')}
        dica = ''
        m = re.search(r'Try this:\s*(.+)', r.get('bruto', ''))
        if m:
            dica = re.sub(r'^\[[^\]]*\]\s*', '', m.group(1).strip())
        fechou = r['erros'] == 0 and r['sorries'] == 0 and (tat != 'exact?' or bool(dica))
        return {'tatica': tat, 'ok': fechou, 'dica': dica, 'itens': [i for i in r['itens'] if i['nivel'] == 'erro'][:1]}
    with ThreadPoolExecutor(max_workers=1 if usa_ml else 4) as ex:          # cada Lean com Mathlib ocupa muita memória: um por vez
        res = list(ex.map(um, lista))
    return {'ok': True, 'candidatas': res, 'total_sorry': len(pos), 'indice': indice, 'fecharam': [r['tatica'] for r in res if r.get('ok')]}


# ---------------------------------------------------------------------- modelos prontos
MODELOS = []


def _m(id_, titulo, area, codigo, mathlib=False, desc=''):
    MODELOS.append({'id': id_, 'titulo': titulo, 'area': area, 'mathlib': mathlib, 'desc': desc, 'codigo': codigo.strip('\n') + '\n'})


_m('nucleo-logica', 'Lógica proposicional', 'Núcleo', '''
/-! Lógica proposicional: cada teorema é uma tautologia provada com táticas. -/

theorem e_comuta (p q : Prop) : p ∧ q → q ∧ p := by
  intro ⟨hp, hq⟩
  exact ⟨hq, hp⟩

theorem ou_comuta (p q : Prop) : p ∨ q → q ∨ p := by
  intro h
  cases h with
  | inl hp => exact Or.inr hp
  | inr hq => exact Or.inl hq

theorem modus_tollens (p q : Prop) : (p → q) → ¬q → ¬p := by
  intro hpq hnq hp
  exact hnq (hpq hp)

theorem contrapositiva (p q : Prop) : (p → q) → (¬q → ¬p) := by
  intro h hq hp
  exact hq (h hp)

theorem distributiva (p q r : Prop) : p ∧ (q ∨ r) → (p ∧ q) ∨ (p ∧ r) := by
  intro ⟨hp, h⟩
  cases h with
  | inl hq => exact Or.inl ⟨hp, hq⟩
  | inr hr => exact Or.inr ⟨hp, hr⟩

theorem de_morgan (p q : Prop) : ¬(p ∨ q) → ¬p ∧ ¬q := by
  intro h
  exact ⟨fun hp => h (Or.inl hp), fun hq => h (Or.inr hq)⟩
''', desc='e, ou, implicação, negação; introdução e eliminação.')

_m('nucleo-quantificadores', 'Quantificadores', 'Núcleo', '''
/-! ∀ e ∃: como introduzir e usar cada um. -/

theorem existe_vale_para_algum {α : Type} (P : α → Prop) (h : ∀ x, P x) (a : α) : ∃ x, P x :=
  ⟨a, h a⟩

theorem troca_de_quantificadores {α β : Type} (R : α → β → Prop) : (∃ x, ∀ y, R x y) → ∀ y, ∃ x, R x y := by
  intro ⟨x, hx⟩ y
  exact ⟨x, hx y⟩

theorem negacao_do_para_todo {α : Type} (P : α → Prop) : (∃ x, ¬P x) → ¬(∀ x, P x) := by
  intro ⟨x, hx⟩ h
  exact hx (h x)

-- A volta da troca de quantificadores é FALSA em geral: ∀ y, ∃ x, R x y  não implica  ∃ x, ∀ y, R x y.
''', desc='a troca ∃∀ → ∀∃ vale; a volta, não.')

_m('nucleo-paridade', 'Paridade (definição e teoremas)', 'Núcleo', '''
/-! Definições próprias + teoremas sobre elas, com `omega` para a aritmética linear. -/

def Par (n : Nat) : Prop := ∃ k, n = 2 * k
def Impar (n : Nat) : Prop := ∃ k, n = 2 * k + 1

/-- A soma de dois pares é par. -/
theorem par_soma_par {a b : Nat} (ha : Par a) (hb : Par b) : Par (a + b) := by
  obtain ⟨x, hx⟩ := ha
  obtain ⟨y, hy⟩ := hb
  exact ⟨x + y, by omega⟩

/-- O sucessor de um par é ímpar. -/
theorem sucessor_de_par {n : Nat} (h : Par n) : Impar (n + 1) := by
  obtain ⟨k, hk⟩ := h
  exact ⟨k, by omega⟩

/-- Todo número é par ou ímpar. -/
theorem par_ou_impar (n : Nat) : Par n ∨ Impar n := by
  induction n with
  | zero => exact Or.inl ⟨0, rfl⟩
  | succ m ih =>
    cases ih with
    | inl h => exact Or.inr (sucessor_de_par h)
    | inr h =>
      obtain ⟨k, hk⟩ := h
      exact Or.inl ⟨k + 1, by omega⟩

/-- Nenhum número é par e ímpar ao mesmo tempo. -/
theorem nao_par_e_impar (n : Nat) : ¬(Par n ∧ Impar n) := by
  intro ⟨⟨a, ha⟩, ⟨b, hb⟩⟩
  omega
''', desc='definições com ∃, omega, indução simples.')

_m('nucleo-inducao', 'Indução: soma dos n primeiros naturais', 'Núcleo', '''
/-! Indução em ℕ: 0 + 1 + … + n, e a fórmula de Gauss (dobro da soma = n(n+1)). -/

def soma : Nat → Nat
  | 0 => 0
  | n + 1 => soma n + (n + 1)

theorem soma_zero : soma 0 = 0 := rfl

/-- 2·(0+1+…+n) = n(n+1) -/
theorem gauss (n : Nat) : 2 * soma n = n * (n + 1) := by
  induction n with
  | zero => rfl
  | succ k ih =>
    show 2 * (soma k + (k + 1)) = (k + 1) * (k + 1 + 1)
    rw [Nat.mul_add, ih]
    simp only [Nat.mul_add, Nat.add_mul, Nat.mul_one, Nat.one_mul]
    omega
''', desc='definição recursiva e prova por indução (modelo de “prova por indução” do artigo).')

_m('nucleo-listas', 'Listas: reverso do reverso', 'Núcleo', '''
/-! Estruturas indutivas: definimos o reverso de uma lista e provamos que ele é involutivo. -/

def inverte {α : Type} : List α → List α
  | [] => []
  | x :: xs => inverte xs ++ [x]

theorem inverte_anexa {α : Type} (l m : List α) : inverte (l ++ m) = inverte m ++ inverte l := by
  induction l with
  | nil => simp [inverte]
  | cons x xs ih => simp [inverte, ih, List.append_assoc]

theorem inverte_inverte {α : Type} (l : List α) : inverte (inverte l) = l := by
  induction l with
  | nil => rfl
  | cons x xs ih => simp [inverte, inverte_anexa, ih]
''', desc='definição recursiva + dois lemas encadeados (o segundo usa o primeiro).')

_m('nucleo-esqueleto', 'Esqueleto: enunciado com sorry', 'Núcleo', '''
/-! Modelo de trabalho (o que o WLean gera a partir do .tex): enunciado, esboço em comentário e `sorry`.
    O Lean avisa “declaration uses sorry” até a prova estar completa. -/

/-- Lema (do texto): toda soma de dois ímpares é par. -/
theorem soma_de_impares (a b : Nat) (ha : ∃ k, a = 2 * k + 1) (hb : ∃ k, b = 2 * k + 1) : ∃ k, a + b = 2 * k := by
  /- esboço do .tex:
     1. Escreva a = 2x+1 e b = 2y+1.
     2. Então a+b = 2(x+y+1). -/
  sorry
''', desc='mostra o fluxo: sorry → completar → verificado.')

_m('mathlib-limite-unico', 'Unicidade do limite (ℝ)', 'Mathlib', '''
import Mathlib.Topology.MetricSpace.Basic

/-- Se a sequência converge para L e para M, então L = M. -/
theorem unicidade_do_limite (x : ℕ → ℝ) (L M : ℝ)
    (hL : Filter.Tendsto x Filter.atTop (nhds L)) (hM : Filter.Tendsto x Filter.atTop (nhds M)) : L = M :=
  tendsto_nhds_unique hL hM
''', True, 'o resultado, em uma linha, pela biblioteca.')

_m('mathlib-cauchy-converge', 'ℝ é completo: Cauchy ⇒ converge', 'Mathlib', '''
import Mathlib.Topology.MetricSpace.Cauchy
import Mathlib.Topology.Instances.Real.Lemmas

/-- Toda sequência de Cauchy em ℝ converge. -/
theorem cauchy_converge (x : ℕ → ℝ) (h : CauchySeq x) : ∃ L, Filter.Tendsto x Filter.atTop (nhds L) :=
  cauchySeq_tendsto_of_complete h
''', True, 'completude via CauchySeq.')

_m('mathlib-triangular', 'Desigualdade triangular com ε/2', 'Mathlib', '''
import Mathlib.Data.Real.Basic
import Mathlib.Algebra.Order.Group.Abs
import Mathlib.Tactic.Linarith

theorem triangular_eps (a b c ε : ℝ) (h1 : |a - b| < ε / 2) (h2 : |b - c| < ε / 2) : |a - c| < ε := by
  have := abs_sub_le a b c
  linarith
''', True, 'o passo do ε/2 que aparece em quase toda prova de análise.')

_m('mathlib-raiz2', 'Irracionalidade de √2', 'Mathlib', '''
import Mathlib.NumberTheory.Real.Irrational

theorem raiz_de_2_irracional : Irrational (Real.sqrt 2) := irrational_sqrt_two
''', True, 'clássico.')

_m('mathlib-primos', 'Infinitude dos primos', 'Mathlib', '''
import Mathlib.Data.Nat.Prime.Infinite

theorem infinitos_primos (n : ℕ) : ∃ p, n ≤ p ∧ Nat.Prime p := Nat.exists_infinite_primes n
''', True, 'clássico.')


def modelos(sem_codigo=True):
    return [{k: v for k, v in m.items() if not (sem_codigo and k == 'codigo')} for m in MODELOS]


def trata(acao, b, raiz_fn=None):
    """chamado pelo servidor: /api/wlean/<acao>"""
    if acao == 'estado':
        return dict(ok=True, **estado())
    if acao == 'instalar':
        return instala()
    if acao == 'mathlib-instalar':
        return instala_mathlib()
    if acao == 'verificar':
        return verifica(b.get('codigo') or '')
    if acao == 'tentar-fechar':
        return tenta_fechar(b.get('codigo') or '', b.get('indice') or 0, b.get('extras'))
    if acao == 'modelos':
        return {'ok': True, 'modelos': modelos(False)}
    if acao == 'dossie':
        import dossie
        try:
            return dict(ok=True, **dossie.gera(b.get('texto') or '', b.get('caminho') or None, raiz_fn, b.get('opcoes') or {}))
        except Exception as e:
            return {'ok': False, 'erro': 'Não consegui gerar o dossiê: %s' % e}
    if acao == 'grafo':
        import grafo_doc
        try:
            return dict(ok=True, **grafo_doc.dados(b.get('texto') or '', b.get('caminho') or None, raiz_fn))
        except Exception as e:
            return {'ok': False, 'erro': 'Não consegui montar o grafo: %s' % e}
    if acao == 'grafo-diagrama':
        import biblioteca, grafo_doc
        try:
            g = grafo_doc.dados(b.get('texto') or '', b.get('caminho') or None, raiz_fn)
            if not g['nos']:
                return {'ok': False, 'erro': 'Não há definições nem resultados neste documento.'}
            nome = 'Ligações — ' + (g.get('titulo') or (Path(b['caminho']).stem if b.get('caminho') else 'documento'))[:80]
            return biblioteca.cria_diagrama(nome, grafo_doc.diagrama(g))
        except Exception as e:
            return {'ok': False, 'erro': 'Não consegui criar o diagrama: %s' % e}
    if acao == 'lean-tex':
        import lean2tex
        try:
            return lean2tex.converte(b.get('codigo') or '', b.get('nome') or 'prova.lean')
        except Exception as e:
            return {'ok': False, 'erro': 'Não consegui converter: %s' % e}
    if acao == 'lean-tex-conferir':
        import lean2tex
        return {'ok': True, 'problemas': lean2tex.conferir(b.get('tex') or '', b.get('manifesto') or [])}
    if acao == 'tamanhos':
        return tamanhos()
    if acao == 'remover':
        return remove(b.get('o_que') or '')
    if acao.startswith('ia-'):
        import wlean_ia
        r = wlean_ia.trata(acao, b)
        if r is not None:
            return r
    return {'ok': False, 'erro': 'ação desconhecida'}
