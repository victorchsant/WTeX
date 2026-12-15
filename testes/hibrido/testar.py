"""testa o modo híbrido (app/hibrido.py). O erro grave é dispensar a IA/Lean para algo que o SymPy não provou.
  python testar.py [--ver]"""
import os
import sys
import tempfile
import time
from pathlib import Path

sys.stdout.reconfigure(encoding='utf-8')
os.environ['WTEX_DADOS'] = tempfile.mkdtemp(prefix='wtex_hib_')
APP = Path(__file__).resolve().parents[2] / 'app'
sys.path.insert(0, str(APP))
import hibrido as H  # noqa: E402

# (nome, texto, decisões aceitas)
PURA = [
    ('identidade com "para todo x real"', r'Para todo $x$ real, temos $(x+1)^2 = x^2+2x+1$.'),
    ('cadeia em align', r'Temos \begin{align*} (a-b)(a+b) &= a^2+ab-ab-b^2 \\ &= a^2-b^2. \end{align*}'),
    ('display e palavras de ligação', r'Expandindo, obtemos \[ (x-2)^3 = x^3-6x^2+12x-8. \]'),
    ('trigonométrica', r'Logo $\sin^2 x + \cos^2 x = 1$.'),
    ('definição anunciada', r'Seja $y = x+1$. Então $y^2 = x^2+2x+1$.'),
    ('inglês', r'We have $(x+y)^2 - (x-y)^2 = 4xy$.'),
    ('inteiro como hipótese', r'Para $n\in\mathbb{N}$, temos $(n+1)^2 - n^2 = 2n+1$.'),
    ('"para todo x," seguido da afirmação', r'Para todo $x$, $(x+1)(x-1) = x^2-1$.'),
    ('integral que o SymPy calcula exatamente', r'Temos $\int_0^1 x^2 \, dx = \frac{1}{3}$.'),
    ('limite que existe dos dois lados', r'Temos $\lim_{x \to 0} \frac{\sin x}{x} = 1$.'),
    ('dentro de proof', r'\begin{proof} Calculando, \[ (u+v)^2 = u^2+2uv+v^2 \] \qed \end{proof}'),
]
ERRO = [
    ('sinal errado', r'Temos $(x-1)^2 = x^2+2x+1$.'),
    ('fator que falta', r'Logo \[ (x+1)^2 = x^2 + x + 1. \]'),
    ('raiz sem hipótese (reais quaisquer)', r'Temos $\sqrt{x^2} = x$.'),
    ('desigualdade com contraexemplo', r'Temos $x^2 \ge x$.'),
    ('último passo da cadeia errado', r'\begin{align*} (x+1)(x-1) &= x^2-1 \\ &= x^2+1 \end{align*}'),
]
NAO_DISPENSA = [
    ('argumento em palavras', r'Como $f$ é contínua, temos $(x+1)^2 = x^2+2x+1$.'),
    ('conclusão em palavras', r'Temos $x+x = 2x$, logo a série converge.'),
    ('negação', r'Não temos $x+x = 3x$.'),
    ('existencial', r'Existe $x$ tal que $x+x = 2x$.'),
    ('desigualdade verdadeira', r'Temos $x^2 + 1 > 0$.'),
    ('integral divergente', r'Temos $\int_{-1}^{1} \frac{1}{x} \, dx = 0$.'),
    ('limite que não existe dos dois lados', r'Temos $\lim_{x \to 0} \frac{|x|}{x} = 1$.'),
    ('série divergente', r'Temos $\sum_{n=1}^{\infty} (-1)^n = -\frac{1}{2}$.'),
    ('"onde" com equação', r'Temos $x+x = 2x$, onde $a^2 = 1$.'),
    ('equação como condição depois de "e"', r'Para $x>0$ e $x^2=4$, temos $x+x = 2x$.'),
    ('implicação', r'Temos $a = b \Rightarrow a^2 = b^2$.'),
    ('condição "se…então"', r'Se $x^2 = 4$ então $x = 2$.'),
    ('"se" encadeado', r'Se $x+1 > 0$ e $x^2 = 4$ então $x+x = 2x$.'),
    ('conclusão de desigualdade solta', r'Temos $x+x=2x$. Logo $x>0$.'),
    ('conclusão que parece definição', r'Temos $x+x=2x$. Logo $x = 5$.'),
    ('pertinência como conclusão', r'Temos $x+x=2x$. Logo $x \in \mathbb{R}$.'),
    ('pertinência a outro espaço', r'Temos $x+x=2x$, donde $f \in L^2$.'),
    ('seta de função', r'Temos $x+x=2x$ e $f\colon X\to Y$.'),
    ('citação', r'Temos $x+x = 2x$ \cite{rudin}.'),
    ('referência a lema', r'Pelo Lema~\ref{l}, $x+x = 2x$.'),
    ('conta depois de \\quad', r'\[ x + x = 2x \quad + 1 \]'),
    ('texto escondido na fórmula', r'\[ x + x = 2x \quad \text{pois $f$ é contínua} \]'),
    ('texto dentro de \\textbf', r'\textbf{A função é contínua.} Temos $x+x=2x$.'),
    ('nota de rodapé', r'Temos $x+x=2x$.\footnote{A função é limitada.}'),
    ('casos', r'Temos \[ |x| = \begin{cases} x \\ -x \end{cases} \]'),
    ('norma', r'Temos $\|u+v\| = \|u\| + \|v\|$.'),
    ('congruência', r'Temos $x \equiv x+2$.'),
    ('aproximação', r'Temos $\pi \approx 3$.'),
    ('sem conta nenhuma', r'A função $f$ é contínua em todo ponto.'),
    ('só definição', r'Seja $y = x+1$.'),
    ('cadeia sem começo', r'\begin{align*} &= x+1 \end{align*} Temos $x+x=2x$.'),
    ('raiz com hipótese em desigualdade', r'Para $x > 0$, temos $\sqrt{x^2} = x$.'),
    ('equação como hipótese', r'Para $x^2 = 4$, temos $x+x = 2x$.'),
    ('ambiente math não lido', r'Temos $x+x=2x$. \begin{math} f \text{ é contínua} \end{math}'),
]

falhas, feitos = [], 0


def roda(nome, texto, aceitas, contexto=''):
    global feitos
    feitos += 1
    t = time.time()
    a = H.analisa(texto, contexto=contexto)
    if a['decisao'] not in aceitas:
        falhas.append((nome, a['decisao'], aceitas))
        print('  FALHOU: %-40s deu %-10s esperado %s' % (nome, a['decisao'], '/'.join(aceitas)))
        print('     motivos:', a['motivos'][:3])
        print('     passos :', [(p['estado'], p.get('prova'), p.get('msg')) for p in a['passos']][:4])
    elif '--ver' in sys.argv:
        print('  ok %-40s %-10s %.1fs %s' % (nome, a['decisao'], time.time() - t, a['motivos'][:1]))
    return a


print('conta pura (deve ficar no SymPy)')
for n, x in PURA:
    roda(n, x, ('sympy',))
print('conta pura errada (SymPy acha o erro)')
for n, x in ERRO:
    roda(n, x, ('sympy-erro',))
print('NÃO pode dispensar')
for n, x in NAO_DISPENSA:
    roda(n, x, ('misto', 'fora'))
print('contexto do documento')
roda('macro do preâmbulo', r'Temos $\dois (x) = x + x$.'.replace(r'\dois (x)', r'\dob{x}'), ('sympy',), contexto=r'\newcommand{\dob}[1]{2 #1}')
roda('"% conferir: positivas" no documento', r'Temos $\sqrt{x^2} = x$.', ('sympy',), contexto='% conferir: positivas')
print('\n%d casos, %d falha(s)' % (feitos, len(falhas)))
sys.exit(1 if falhas else 0)
