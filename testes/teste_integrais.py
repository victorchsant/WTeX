# -*- coding: utf-8 -*-
"""Calcular: integrais com os limites. Confere (1) o resultado contra a integral numérica, (2) cada troca de limites na substituição,
(3) que o passo a passo de uma integral definida não tem integral sem limites, (4) o lado esquerdo de cada operação e (5) o KaTeX."""
import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

W = Path(__file__).resolve().parent.parent
os.environ.setdefault('WTEX_DADOS', tempfile.mkdtemp(prefix='wtex_int_'))
sys.path.insert(0, str(W / 'app'))
sys.stdout.reconfigure(encoding='utf-8')
import mpmath as mp  # noqa: E402
import sympy as sp  # noqa: E402

import ferramentas as F  # noqa: E402
import passos as PS  # noqa: E402

falhas = feitos = 0
todas = []          # fórmulas para o KaTeX


def ok(cond, nome, extra=''):
    global falhas, feitos
    feitos += 1
    if not cond:
        falhas += 1
        print('FALHOU:', nome, extra)


def quad(f, v, a, b):
    g = sp.lambdify(v, f, 'mpmath')
    lim = lambda p: mp.inf if p == sp.oo else -mp.inf if p == -sp.oo else mp.mpf(str(sp.N(p, 30)))
    a_, b_ = lim(a), lim(b)
    pontos = [a_, (a_ + b_) / 2, b_] if mp.isfinite(a_) and mp.isfinite(b_) else [a_, b_]
    return mp.quad(g, pontos)


def sem_limites(tex):
    """há algum sinal de integral sem limite de baixo? (\\int_ ou \\int\\limits_)"""
    return [m.start() for m in re.finditer(r'\\int(?!eger)(?:\\limits)?', tex) if not tex[m.end():m.end() + 1] == '_']


x, t, u = sp.symbols('x t u', real=True)
CASOS = [  # (integrando, a, b)  — LaTeX como a pessoa digita
    (r'x^2', '0', '3'), (r'x e^x', '0', '1'), (r'x^2 \sin(x)', '0', r'\pi'), (r'\sin(2x)\cos(2x)', '0', '1'), (r'\frac{x}{\sqrt{1+x^2}}', '0', '2'),
    (r'\frac{1}{1+x^2}', '0', '1'), (r'\frac{\ln x}{x}', '1', 'e'), (r'x e^{x^2}', '-1', '2'), (r'\cos^3 x', '0', r'\frac{\pi}{2}'), (r'\frac{1}{x^2-4}', '3', '5'),
    (r'\frac{1}{1-x}', '2', '3'), (r'\frac{1}{x-1}', '-3', '-2'), (r'\frac{x}{x^2-1}', '2', '3'), (r'\tan x', '0', '1'), (r'\sqrt{1-x^2}', '0', '1'),
    (r'\frac{1}{2x+5}', '0', '4'), (r'\sin(3x+1)', '0', '2'), (r'e^{-x}', '0', r'\infty'), (r'\frac{1}{\sqrt{x}}', '0', '1'), (r'\frac{1}{x^2}', '1', r'\infty'),
]
for tex, a, b in CASOS:
    r = F.calcular(tex, 'integral_definida', variavel='x', texto_documento='e^x', a=a, b=b, com_passos=True)
    if not r.get('ok'):
        ok(False, 'calcula ' + tex, r.get('erro')); continue
    ent = r['entrada_tex']
    ok(ent.startswith(r'\int_{') and not sem_limites(ent) and r'\,dx' in ent, 'o lado esquerdo é a integral com os limites: ' + tex, ent)
    todas.append(ent + ' = ' + r['tex'])
    passos = r.get('passos') or []
    ok(passos, 'tem passo a passo: ' + tex)
    for p in passos:
        todas.append(p['tex'])
        # as únicas integrais sem limites que podem aparecer são as que dizem ser uma primitiva
        if 'primeiro a primitiva' not in p['regra']:
            ruins = sem_limites(p['tex'])
            ok(not ruins or 'primitiva' in p['regra'] or p['nivel'] > 0 and any('primeiro a primitiva' in q['regra'] for q in passos), 'integral sem limites no passo "%s" (%s)' % (p['regra'], tex), p['tex'])
    # valor
    import conferir as C
    simb = {'__euler__': True}
    f = C.traduz(C.divide_relacoes(C.limpa(tex))[0][0], simb)
    lo, hi = C.traduz(a, simb), C.traduz(b, simb)
    v = next(iter(f.free_symbols))
    res, _prim, _nota = PS.resultado_definida(f, v, lo, hi)
    try:
        num = quad(f, v, lo, hi)
        ok(abs(complex(sp.N(res, 30)) - complex(num)) < 1e-6, 'valor de ∫ %s de %s a %s' % (tex, a, b), (str(res), complex(num)))
    except Exception as e:
        ok(False, 'comparação numérica ' + tex, repr(e))
    # cada substituição MOSTRADA: f(x) dx = h(u) du ponto a ponto e, com limites, a integral nova vale o mesmo
    for modo in ((lo, hi), None):
        PS.TRILHA = []
        PS.passos_integral(f, v, modo)
        for ff, vv, g, uu, h, lim in PS.TRILHA:
            difs = []
            for p in (0.17, 0.43, 0.61, 1.21, 1.9, 2.6, 3.7):
                try:
                    esq = complex(sp.N(ff.subs(vv, p), 20)); dir_ = complex(sp.N((h.subs(uu, g) * sp.diff(g, vv)).subs(vv, p), 20))
                    if esq == esq and dir_ == dir_:
                        difs.append(abs(esq - dir_) / (1 + abs(esq)))
                except Exception:
                    pass
            ok(difs and max(difs) < 1e-8, 'substituição u = %s mostrada em ∫ %s' % (g, tex), (str(ff), str(h), max(difs) if difs else None))
            if lim and sp.oo not in lim and not tex.startswith(r'rac{1}{\sqrt'):
                ua, ub = PS._no_limite(g, vv, lim[0], '+'), PS._no_limite(g, vv, lim[1], '-')
                if ua is not None and ub is not None:
                    try:
                        antes, depois = quad(ff, vv, *lim), quad(h, uu, ua, ub)
                        ok(abs(complex(antes) - complex(depois)) < 1e-6, 'troca de limites u = %s em ∫ %s' % (g, tex), (complex(antes), complex(depois), str(ua), str(ub)))
                    except Exception as e:
                        ok(False, 'troca de limites (numérico) ' + tex, repr(e))
    PS.TRILHA = None

# o exemplo que o autor mostrou: parâmetros, logaritmo do módulo e nota
r = F.calcular(r'\frac{1}{a-t}', 'integral_definida', variavel='t', a='0', b='b', com_passos=True)
ok(r['entrada_tex'] == r'\int_{0}^{b} \frac{1}{a - t}\,dt', 'exemplo: lado esquerdo', r['entrada_tex'])
ok(r'\left|' in r['tex'] and 'não se anula' in r.get('nota', ''), 'exemplo: ln do módulo, com a condição', (r['tex'], r.get('nota')))
ok(all(not sem_limites(p['tex']) for p in r['passos']), 'exemplo: todo sinal de integral dos passos tem limites', [p['tex'] for p in r['passos'] if sem_limites(p['tex'])])
ok(any(r'u = a' in p['tex'] and r'a - b' in p['tex'] for p in r['passos'] if 'novos limites' in p['regra']), 'exemplo: os limites novos são mostrados')
a_, b_ = sp.symbols('a b', real=True)
res = PS.resultado_definida(1 / (a_ - t), t, 0, b_)[0]
for va, vb in ((5, 2), (-1, 3), (2, -4), (10, 9)):
    num = quad(1 / (va - t), t, 0, vb)
    ok(abs(float(res.subs({a_: va, b_: vb})) - float(num)) < 1e-9, 'exemplo com a=%s, b=%s' % (va, vb))

# integral dupla: os passos de dentro também levam os limites
r = F.calcular(r'x^2 y', 'integral_multipla', ponto='y:0,x ; x:0,1', com_passos=True)
ok(r['ok'] and r['tex'].endswith(r'\frac{1}{10}'), 'integral dupla: valor', r.get('tex'))
ok(all(not sem_limites(p['tex']) for p in r['passos']), 'integral dupla: sem integral sem limites', [p['tex'] for p in r['passos'] if sem_limites(p['tex'])])
todas += [p['tex'] for p in r['passos']]

# o lado esquerdo das outras operações é a operação, não só a fórmula
r = F.calcular(r'x^2 \sin(x)', 'integrar', com_passos=True)
ok(r['entrada_tex'].startswith(r'\int x^{2}') and r.get('sufixo_tex') == ' + C', 'indefinida: ∫ … dx = … + C', (r['entrada_tex'], r.get('sufixo_tex')))
todas += [p['tex'] for p in r['passos']] + [r['entrada_tex'] + ' = ' + r['tex'] + r['sufixo_tex']]
r = F.calcular(r'\frac{\sin x}{x}', 'limite', ponto='0')
ok(r['entrada_tex'].startswith(r'\lim_{x \to 0}'), 'limite: lim …', r['entrada_tex']); todas.append(r['entrada_tex'] + ' = ' + r['tex'])
r = F.calcular(r'e^x', 'serie', ordem=3)
ok(r.get('rel') == r'\approx', 'Taylor: usa ≈', r.get('rel')); todas.append('%s %s %s' % (r['entrada_tex'], r['rel'], r['tex']))
r = F.calcular(r'\frac{1}{k^2}', 'convergencia', variavel='k', a='1')
ok(r.get('rel') == r'\;:\;', 'convergência: não é uma igualdade', r.get('rel'))

# tudo o que vai para a tela é desenhado pelo KaTeX
tmp = Path(tempfile.mkdtemp()) / 'f.json'
tmp.write_text(json.dumps([f for f in todas if f]), encoding='utf-8')
js = "const k=require(process.argv[1]),l=JSON.parse(require('fs').readFileSync(process.argv[2],'utf8'));let r=[];for(const s of l){try{k.renderToString(s,{throwOnError:true,strict:'ignore',displayMode:true})}catch(e){r.push(s+' -> '+e.message.slice(0,90))}}console.log(JSON.stringify(r))"
try:
    s = subprocess.run(['node', '-e', js, str(W / 'app/web/vendor/katex/katex.min.js'), str(tmp)], capture_output=True, text=True, encoding='utf-8', timeout=120)
    ruins = json.loads(s.stdout.strip() or '["node não respondeu"]')
    ok(not ruins, 'KaTeX desenha as %d fórmulas' % len(todas), ruins[:3])
except OSError:
    print('(node não encontrado: KaTeX não conferido)')

print('integrais: %d verificações, %d falha(s)' % (feitos, falhas))
sys.exit(1 if falhas else 0)
