"""WLean com o Lean REAL instalado e uma IA local IMITADA (testes/ia/falso_servidor.py).
O Lean é o de dados/wlean (só para ler e executar); tudo o que o teste grava vai para uma pasta temporária.
  python testar_real.py            (--sem-mathlib pula a parte demorada)"""
import os
import sys
import tempfile
import threading
import time
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
RAIZ = Path(__file__).resolve().parents[2]
TMP = Path(tempfile.mkdtemp(prefix='wtex_wl_'))
os.environ['WTEX_DADOS'] = str(TMP)
os.environ['WTEX_ELAN'] = str(RAIZ / 'dados' / 'wlean' / 'elan')
os.environ['WTEX_MATHLIB'] = str(RAIZ / 'dados' / 'wlean' / 'mathlib')
for v in ('ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'GEMINI_API_KEY', 'WLEAN_IA_CHAVE'):
    os.environ.pop(v, None)
sys.path.insert(0, str(RAIZ / 'app'))
sys.path.insert(0, str(RAIZ / 'testes' / 'ia'))
import falso_servidor as F  # noqa: E402
import wlean  # noqa: E402
import wlean_ia as W  # noqa: E402
import dossie  # noqa: E402

falhas, feitos = [], [0]


def ok(c, n, extra=''):
    feitos[0] += 1
    print(('  ok     ' if c else '  FALHOU ') + n, '' if c else str(extra)[:600], flush=True)
    if not c:
        falhas.append(n)


def verif(codigo):
    t = time.time()
    r = wlean.verifica(codigo, tempo=600)
    r['seg'] = time.time() - t
    return r


est = wlean.estado()
print('Lean:', est['versao'], '| Mathlib:', est['mathlib'])
ok(est['instalado'], 'Lean encontrado')

print('verificação')
r = verif('theorem t (n : Nat) : n + 0 = n := by simp\n')
ok(r.get('verificado'), 'prova correta é aceita (%.1fs)' % r['seg'], r)
r = verif('theorem t : 2 + 2 = 5 := by decide\n')
ok(r.get('ok') and r['erros'] > 0 and not r['verificado'], 'prova falsa é recusada', r)
r = verif('theorem t (a b : Nat) : a + b = b + a := by sorry\n')
ok(r.get('ok') and r['erros'] == 0 and r['sorries'] == 1 and not r['verificado'], 'sorry não conta como verificado', r)
r = wlean.tenta_fechar('theorem t (a b : Nat) : a + b = b + a := by sorry\n', 0)
ok(r.get('ok') and r.get('fecharam'), 'tentar fechar o sorry acha tática: %s' % r.get('fecharam'), r)

print('modelos prontos')
mods = wlean.modelos(False)
for grupo, lista in (('núcleo', [m for m in mods if not m.get('mathlib')]), ('Mathlib', [m for m in mods if m.get('mathlib')])):
    if grupo == 'Mathlib' and ('--sem-mathlib' in sys.argv or not est['mathlib']):
        print('  (Mathlib pulada)')
        continue
    for m in lista:
        v = verif(m['codigo'])
        ok(v.get('ok') and v.get('erros') == 0 and (v.get('sorries', 0) > 0 if m['id'].endswith('esqueleto') else v.get('sorries') == 0), '%s: %s (%.0fs)' % (grupo, m['id'], v['seg']), v.get('erro') or [i['msg'][:150] for i in v.get('itens', [])][:3])

print('IA local imitada + Lean real (pela rede local, como com um modelo de verdade)')
srv = F.abre(0)
threading.Thread(target=srv.serve_forever, daemon=True).start()
BASE = 'http://127.0.0.1:%d/v1' % srv.server_address[1]


def usa(modelo, iter_=3):
    r = W.trata('ia-config', {'salvar': {'preset': 'ollama', 'tipo': 'openai', 'base_url': BASE, 'modelo': modelo, 'max_iter': iter_, 'taticas': False}})
    assert r['ok'], r


def ia(modo, **kw):
    r = W.trata('ia-iniciar', dict(modo=modo, **kw))
    if not r['ok']:
        return {'estado': 'recusado', 'erro': r['erro'], 'resultado': None, 'passos': []}
    for _ in range(1200):
        s = W.trata('ia-status', {'id': r['id']})
        if s['estado'] != 'rodando':
            return s
        time.sleep(0.5)
    return s


COD = 'theorem zero_soma (n : Nat) : 0 + n = n := by sorry\n'
usa('falso-lean')
ok(W.trata('ia-testar', {})['ok'], 'testar conexão')
ok('falso-bom' in W.trata('ia-modelos', {})['modelos'], 'listar modelos')
s = ia('provar', codigo=COD)
x = s['resultado'] or {}
ok(s['estado'] == 'ok' and x.get('verificado') and x.get('tentativas') == 2, 'provar: erra, o Lean aponta, acerta na 2ª', (s['estado'], s['erro'], [p['titulo'] for p in s['passos']]))
usa('falso-lean-teimoso', 2)
s = ia('provar', codigo=COD)
ok(s['estado'] == 'nao_provou' and not s['resultado']['verificado'], 'provar: prova errada nunca sai como verificada', s['estado'])
usa('falso-lean-trapaca', 2)
s = ia('provar', codigo=COD)
ok(s['estado'] == 'nao_provou' and any('proibido' in p['titulo'] for p in s['passos']), 'provar: axioma falso é recusado', [p['titulo'] for p in s['passos']])
usa('falso-lean')
s = ia('formalizar', texto='A soma de naturais é comutativa.')
ok(s['estado'] == 'ok' and 'Nat' in s['resultado']['codigo'] and s['resultado']['tentativas'] == 2, 'formalizar: 1º não compila, 2º compila', (s['estado'], s['erro'], [p['titulo'] for p in s['passos']]))
s = ia('explicar', codigo='theorem zero_soma (n : Nat) : 0 + n = n := by rfl\n')
ok(s['estado'] == 'ok' and 'Explicação do modelo falso' in s['resultado']['texto'], 'explicar erros', s)
s = ia('formalizar', texto=r'Para todo $x$ real, $(x+1)^2 = x^2+2x+1$.', hibrido=True)
ok(s['estado'] == 'ok' and s['resultado'].get('sympy'), 'híbrido: conta pura não chama IA nem Lean', s)
s = ia('formalizar', texto='Toda função contínua em um compacto é limitada.', hibrido=True)
ok(s['estado'] in ('ok', 'nao_provou') and not (s['resultado'] or {}).get('sympy'), 'híbrido: texto com argumento vai para a IA', s['estado'])
srv.shutdown()

print('esqueleto do dossiê no Lean')
tex = r'''\documentclass{article}\newtheorem{theorem}{Teorema}\newtheorem{lemma}{Lema}\newtheorem{definition}{Definição}\begin{document}
\section{A}\begin{definition}\label{d:p} Um número é par se é o dobro de um natural.\end{definition}
\begin{lemma}\label{l:a} Se $x>0$ então $x^2>0$.\end{lemma}\begin{proof} É claro que vale. \end{proof}
\begin{theorem}\label{t:b} Vale $x^4>0$ para $x>0$.\end{theorem}\begin{proof} Pelo Lema~\ref{l:a}, analogamente. \end{proof}\end{document}'''
d = dossie.gera(tex, None, None, {})
v = verif(d['lean'])
ok(v.get('ok') and v.get('erros') == 0 and v.get('sorries', 0) >= 2, 'o esqueleto gerado compila (só com sorry)', v.get('erro') or [i['msg'][:150] for i in v.get('itens', []) if i['nivel'] == 'erro'][:3])

print('\n%d verificações, %d falha(s)' % (feitos[0], len(falhas)))
sys.exit(1 if falhas else 0)
