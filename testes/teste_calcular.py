# -*- coding: utf-8 -*-
"""Calcular: todas as operações. Confere que nada aparece pela metade (lado esquerdo falso, Σ ou ∫ sem índices, código cru no título),
que o KaTeX desenha tudo, que ln|u| está certo (derivando o resultado) e que o "Copiar tudo (LaTeX)" e o align* COMPILAM no pdfLaTeX."""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

W = Path(__file__).resolve().parent.parent
os.environ.setdefault('WTEX_DADOS', tempfile.mkdtemp(prefix='wtex_calc_'))
sys.path.insert(0, str(W / 'app'))
sys.stdout.reconfigure(encoding='utf-8')
import mpmath as mp  # noqa: E402
import sympy as sp  # noqa: E402

import calculo_mais as CM  # noqa: E402
import ferramentas as F  # noqa: E402
import passos as PS  # noqa: E402

M2 = r'\begin{pmatrix} 2 & 1 \\ 1 & 2 \end{pmatrix}'
M4 = r'\begin{pmatrix} 1 & 2 \\ 3 & 4 \end{pmatrix}'
CASOS = [
    ('simplificar', r'\frac{x^2-1}{x-1}', {}), ('simplificar', r'\frac{2}{3}+\frac{1}{6}', {}), ('expandir', r'(x+2)^3', {}), ('fatorar', r'x^2-5x+6', {}), ('fatorar', '360', {}),
    ('cancelar', r'\frac{x^2-4}{x^2-4x+4}', {}), ('fracoes_parciais', r'\frac{3x+5}{(x-1)(x+2)}', {}), ('trigsimp', r'\sin^2 x + \cos^2 x', {}), ('divisao', r'\frac{x^3-2x+1}{x-3}', {}),
    ('mdc', r'\frac{x^2-1}{x^2-2x+1}', {}), ('mdc', r'\frac{12}{18}', {}), ('complexo', r'(3+4i)(1-2i)', {}),
    ('resolver', r'x^2-5x+6=0', {}), ('resolver', r'2x+3=7', {}), ('resolver', r'e^{2x}-3e^{x}+2=0', {}), ('sistema', 'x+y=3\n2x-y=0', {}), ('desigualdade', r'\frac{x-1}{x+2} \ge 0', {}),
    ('edo', r"y' + 2y = x", {}), ('edo', r"y'' - 3y' + 2y = 0", {}), ('edo', r'\frac{dy}{dx} = xy', {}),
    ('derivar', r'x^2 \sin x', {}), ('derivar', r'f(x) = \ln(x^2+1)', {}), ('derivar', r'x^4', {'ordem': 2}), ('implicita', r'x^2+y^2=25', {}), ('gradiente', r'x^2 y + y^3', {}), ('hessiana', r'x^2 y + y^3', {}),
    ('limite', r'\frac{\sin x}{x}', {'ponto': '0'}), ('limite', r'\frac{3x^2+1}{x^2-x}', {'ponto': r'\infty'}), ('limite', r'\frac{1}{x}', {'ponto': '0'}), ('limite', r'\frac{\sqrt{x+4}-2}{x}', {'ponto': '0'}),
    ('integrar', r'\frac{1}{x}', {}), ('integrar', r'\tan x', {}), ('integrar', r'\frac{x}{x^2-1}', {}), ('integrar', r'\ln x', {}), ('integrar', r'\sec x', {}), ('integrar', r'\frac{1}{x^2-4}', {}),
    ('integrar', r'x e^x', {}), ('integrar', r'\frac{1}{1+x^2}', {}), ('integrar', r'\frac{1}{2x+5}', {}), ('integrar', r'\cot x', {}), ('integrar', r'\frac{\ln x}{x}', {}), ('integrar', r'\frac{2x}{x^2+1}', {}),
    ('integral_definida', r'\frac{1}{a-t}', {'variavel': 't', 'a': '0', 'b': 'b'}), ('integral_definida', r'x^2', {'a': '0', 'b': '3'}), ('integral_definida', r'\frac{1}{x^2}', {'a': '1', 'b': r'\infty'}),
    ('integral_multipla', r'x^2 y', {'ponto': 'y:0,x ; x:0,1'}), ('integral_multipla', r'x y z', {'ponto': 'z:0,1 ; y:0,2 ; x:0,3'}), ('serie', r'e^x', {'ordem': 3}), ('serie', r'\ln x', {'ordem': 3, 'ponto': '1'}),
    ('soma', r'k^2', {'variavel': 'k', 'a': '1', 'b': 'n'}), ('soma', r'3k^2+k', {'variavel': 'k', 'a': '2', 'b': 'n'}), ('soma', r'\frac{1}{k(k+1)}', {'variavel': 'k', 'a': '1', 'b': r'\infty'}), ('soma', r'\frac{1}{2^k}', {'variavel': 'k', 'a': '0', 'b': r'\infty'}),
    ('convergencia', r'\frac{1}{k^2}', {'variavel': 'k', 'a': '1'}), ('convergencia', r'\frac{(-1)^k}{k}', {'variavel': 'k', 'a': '1'}), ('convergencia', r'\frac{1}{k}', {'variavel': 'k', 'a': '1'}),
    ('fourier', r'x', {'a': r'\pi'}), ('fourier', r'x^2', {'a': '1'}), ('laplace', r'3t^2 + e^{2t} - \sin t', {}), ('laplace_inversa', r'\frac{s+3}{(s-1)(s+2)}', {}),
    ('det', M4, {}), ('det', r'\begin{pmatrix} 2 & 0 & 1 \\ 1 & 3 & 2 \\ 1 & 1 & 4 \end{pmatrix}', {}), ('inversa', M4, {}), ('inversa', r'\begin{pmatrix} 1 & 2 \\ 2 & 4 \end{pmatrix}', {}),
    ('transposta', r'\begin{pmatrix} 1 & 2 & 3 \\ 4 & 5 & 6 \end{pmatrix}', {}), ('posto', r'\begin{pmatrix} 1 & 2 \\ 2 & 4 \end{pmatrix}', {}), ('autovalores', M2, {}),
    ('numerico', r'\sqrt{2} + \pi', {}), ('numerico', r'x^2 + 1', {}),
]

falhas = feitos = 0


def ok(cond, nome, extra=''):
    global falhas, feitos
    feitos += 1
    if not cond:
        falhas += 1
        print('FALHOU:', nome, str(extra)[:400])


def sem_indices(tex):
    """um ∫ ou Σ que deveria ter limites e não tem (vale só para o que é soma ou integral definida)"""
    return re.search(r'\\sum(?![_\\a-zA-Z])', tex)


# todas as operações da lista da tela têm um caso aqui
ui = (W / 'app/web/ferramentas_ui.js').read_text(encoding='utf-8')
lista = ui[ui.index('const OPS_CALC'):ui.index('const DICA_CALC')]
na_tela = {m for m in re.findall(r"\['([a-z_]+)', '", lista)}
ok(na_tela and not na_tela - {c[0] for c in CASOS}, 'há um caso para cada operação da tela (%d)' % len(na_tela), na_tela - {c[0] for c in CASOS})

resultados = []
for op, tex, kw in CASOS:
    r = F.calcular(tex, op, com_passos=True, **kw)
    nome = '%s %s' % (op, tex[:40].replace('\n', ' ; '))
    if not r.get('ok'):
        ok(False, nome, r.get('erro')); continue
    resultados.append((nome, r))
    ok(r.get('tex'), nome + ': tem resultado')
    ok(op == 'numerico' or r.get('passos'), nome + ': tem passo a passo')
    for p in r.get('passos') or []:
        fora = re.sub(r'\$[^$]+\$', '', p['regra'])
        ok(not re.search(r'\\[a-zA-Z]|\{|\}|\*\*', fora), nome + ': código cru no título', p['regra'])
        ok(not CM.SEM_LIMITES.search(p['tex']) if hasattr(CM, 'SEM_LIMITES') else not sem_indices(p['tex']), nome + ': Σ sem índices', p['tex'])

por = {n: r for n, r in resultados}
pega = lambda ini: next(r for n, r in resultados if n.startswith(ini))
# o lado esquerdo nunca é uma igualdade falsa
r = pega('det '); ok(r['entrada_tex'].startswith(r'\det\left[') and r['tex'] == '-2', 'determinante: det A = −2', r)
r = pega('inversa '); ok(r['entrada_tex'].endswith('^{-1}') and r'\det' not in r['tex'], 'inversa: A⁻¹ = matriz', r['entrada_tex'])
r = pega('transposta '); ok(r['entrada_tex'].endswith('^{T}'), 'transposta: Aᵀ = matriz', r['entrada_tex'])
r = pega('posto '); ok(r['entrada_tex'].startswith(r'\operatorname{posto}'), 'posto: posto A = n', r['entrada_tex'])
r = pega('autovalores '); ok('v_{' in r['tex'] and r.get('rel') == r'\;\Rightarrow\;', 'autovalores: o resultado traz os autovetores e não usa "="', r['tex'])
r = pega(r'numerico x^2'); ok(r'x = 1' in r.get('entrada_tex', '') and r['tex'] == '2', 'valor numérico diz que x = 1', r)
r = pega(r'numerico \sqrt'); ok(r.get('rel') == r'\approx', 'valor aproximado usa ≈', r.get('rel'))
r = pega('integral_definida ' + r'\frac{1}{x^2}'); ok(any(p['tex'].startswith(r'\lim_{t \to \infty') and r'\left(' in p['tex'] for p in r['passos']), 'imprópria: o limite mostra a função')
r = pega('convergencia ' + r'\frac{(-1)^k}{k}'); ok('CONDICIONALMENTE' in r['passos'][-1]['regra'], 'alternada: a última linha é a conclusão', r['passos'][-1]['regra'])
r = pega('fourier x'); ok(r'\frac{0}{2}' not in r['tex'] and r'\left(0\right)' not in r['tex'] and r'\pi x}{\pi}' not in r['tex'], 'Fourier sem termos nulos', r['tex'])
r = pega('desigualdade'); q = next(p['tex'] for p in r['passos'] if p['regra'] == 'quadro de sinais'); ok(r'\begin{array}{c|c|c}' in q, 'quadro de sinais: uma coluna por intervalo', q)
r = pega('divisao'); ok(any(r'\left(x - 3\right) \cdot' in p['tex'] for p in r['passos'] if 'verificação' in p['regra']), 'divisão: divisor entre parênteses')
r = pega('complexo'); ok(any(r'\cos\left(' in p['tex'] for p in r['passos'] if p['regra'] == 'forma polar'), 'forma polar com parênteses')
ok(r'\ln' in pega(r'resolver e^')['tex'] and r'\log' not in pega(r'resolver e^')['tex'], 'resolver escreve ln', pega(r'resolver e^')['tex'])

# ln|u|: aparece onde o argumento pode ser negativo, e a derivada do resultado continua sendo o integrando
x = sp.Symbol('x', real=True)
for f, com in ((1 / x, True), (sp.tan(x), True), (x / (x ** 2 - 1), True), (1 / (x ** 2 - 4), True), (1 / (2 * x + 5), True), (sp.cot(x), True), (sp.sec(x), True),
               (sp.log(x), False), (sp.log(x) / x, False), (2 * x / (x ** 2 + 1), False), (1 / (1 + x ** 2), False), (x * sp.exp(x), False), (1 / sp.sqrt(x ** 2 + 1), False)):
    P_ = PS.integral_real(f, x)
    ok(P_.has(sp.Abs) == com, 'módulo em ∫ %s: %s' % (f, 'sim' if com else 'não'), P_)
    g = sp.lambdify(x, P_, 'mpmath'); h = sp.lambdify(x, f, 'mpmath'); certos = errados = 0
    for p in ('-7.9', '-3.3', '-1.27', '-0.44', '0.29', '0.77', '1.31', '2.45', '5.8'):
        p = mp.mpf(p)
        try:
            alvo = h(p)
            if mp.im(alvo) != 0:
                continue
            d = mp.diff(g, p)
        except Exception:
            continue
        if not com and abs(mp.im(d)) > 1e-8:
            continue          # sem módulo a primitiva só vale onde o integrando original vale
        certos += abs(d - alvo) < 1e-6 * (1 + abs(alvo)); errados += abs(d - alvo) >= 1e-6 * (1 + abs(alvo))
    ok(certos >= 3 and not errados, "derivada da primitiva de %s" % f, (certos, errados, P_))

# KaTeX (tela) e pdfLaTeX (o que se copia)
tmp = Path(tempfile.mkdtemp(prefix='wtex_calc_tex_'))
(tmp / 'r.json').write_text(json.dumps([r for _, r in resultados], ensure_ascii=False, default=str), encoding='utf-8')
js = r"""
const fs=require('fs'),k=require(process.argv[1]),L=require(process.argv[2]),R=JSON.parse(fs.readFileSync(process.argv[3],'utf8'));
const ruins=[],faltam=new Set();let n=0;
const des=(s,d)=>{n++;try{k.renderToString(s,{throwOnError:true,strict:'ignore',displayMode:d})}catch(e){ruins.push(s.slice(0,120)+' -> '+e.message.slice(0,80))}};
let tudo='',alin='';
R.forEach((r,i)=>{des(L.completo(r),true);(r.passos||[]).forEach(p=>{if(p.tex)des(p.tex,true);(p.regra.match(/\$[^$]+\$/g)||[]).forEach(m=>des(m.slice(1,-1),false));L.semTraducao(p.regra).forEach(c=>faltam.add(c))});L.semTraducao(r.nota).forEach(c=>faltam.add(c));
 tudo+='\n% caso '+i+'\n'+L.tudo(r)+'\\bigskip\n'; if((r.passos||[]).some(p=>p.tex)) alin+='\n% caso '+i+'\n'+L.alinhados(r.passos)+'\n';});
const doc=c=>'\\documentclass{article}\n\\usepackage[T1]{fontenc}\n\\usepackage[utf8]{inputenc}\n\\usepackage{amsmath,amssymb}\n\\allowdisplaybreaks\n\\begin{document}\n'+c+'\n\\end{document}\n';
fs.writeFileSync(process.argv[4]+'/tudo.tex',doc(tudo));fs.writeFileSync(process.argv[4]+'/alinhados.tex',doc(alin));
const t='\\int x \\;\\xrightarrow{\\,u = a - t\\,}\\; \\int u = 2';
console.log(JSON.stringify({n,ruins,faltam:[...faltam],fora:L.igualDeFora(t)===t.lastIndexOf('='),dentro:L.igualDeFora('\\begin{cases} a = 1 \\end{cases}')}));
"""
try:
    s = subprocess.run(['node', '-e', js, str(W / 'app/web/vendor/katex/katex.min.js'), str(W / 'app/web/calc_latex.js'), str(tmp / 'r.json'), str(tmp)], capture_output=True, text=True, encoding='utf-8', timeout=200)
    j = json.loads(s.stdout.strip().splitlines()[-1])
    ok(not j['ruins'], 'KaTeX desenha as %d fórmulas da tela' % j['n'], j['ruins'][:4])
    ok(not j['faltam'], 'todo símbolo dos títulos tem tradução para LaTeX', j['faltam'])
    ok(j['fora'] and j['dentro'] == -1, 'o & do align* nunca cai dentro de chaves ou de um ambiente', j)
    sys.path.insert(0, str(W / 'app'))
    import servidor as S
    pdflatex = S.achar('pdflatex')
    if not pdflatex:
        print('(pdflatex não encontrado: a compilação não foi conferida)')
    else:
        for nome in ('tudo', 'alinhados'):
            c = subprocess.run([pdflatex, '-interaction=nonstopmode', '-halt-on-error', '--disable-installer', nome + '.tex'] if 'miktex' in pdflatex.lower() else [pdflatex, '-interaction=nonstopmode', '-halt-on-error', nome + '.tex'],
                               cwd=str(tmp), capture_output=True, timeout=300)
            log = (tmp / (nome + '.log')).read_text(encoding='utf-8', errors='replace') if (tmp / (nome + '.log')).exists() else c.stdout.decode('utf-8', 'replace')
            erro = log[log.find('\n!'):][:600] if '\n!' in log else ''
            if erro:
                m = re.search(r'\nl\.(\d+)', log)
                if m:
                    erro += ' | linha: ' + (tmp / (nome + '.tex')).read_text(encoding='utf-8').split('\n')[int(m.group(1)) - 1][:200]
            ok(c.returncode == 0 and (tmp / (nome + '.pdf')).exists(), 'o LaTeX copiado compila no pdfLaTeX (%s)' % nome, erro)
            if '--guardar' in sys.argv:
                shutil.copy(tmp / (nome + '.pdf'), Path(sys.argv[sys.argv.index('--guardar') + 1]) / ('calc_%s.pdf' % nome))
except OSError as e:
    print('(node não encontrado: tela e LaTeX não conferidos)', e)
finally:
    shutil.rmtree(tmp, ignore_errors=True)

print('calcular: %d operações, %d verificações, %d falha(s)' % (len(resultados), feitos, falhas))
sys.exit(1 if falhas else 0)
