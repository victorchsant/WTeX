"""afirmações FALSAS ou sutis: nenhuma pode sair como 'sympy' (provada)"""
import os
import sys
import tempfile

sys.stdout.reconfigure(encoding='utf-8')
os.environ['WTEX_DADOS'] = tempfile.mkdtemp()
sys.path.insert(0, str(__import__('pathlib').Path(__file__).resolve().parents[2] / 'app'))
import hibrido as H

C = [
    ('limite bilateral que não existe |x|/x', r'Temos $\lim_{x \to 0} \frac{|x|}{x} = 1$.'),
    ('limite bilateral 1/x = infinito', r'Temos $\lim_{x \to 0} \frac{1}{x} = \infty$.'),
    ('limite lateral escrito 0^-', r'Temos $\lim_{x \to 0^-} \frac{1}{x} = \infty$.'),
    ('limite que oscila', r'Temos $\lim_{x \to \infty} \sin x = 0$.'),
    ('série divergente', r'Temos $\sum_{n=1}^{\infty} (-1)^n = -\frac{1}{2}$.'),
    ('série harmônica', r'Temos $\sum_{n=1}^{\infty} \frac{1}{n} = 0$.'),
    ('série geométrica sem |r|<1', r'Temos $\sum_{n=0}^{\infty} r^n = \frac{1}{1-r}$.'),
    ('integral divergente', r'Temos $\int_{-1}^{1} \frac{1}{x} \, dx = 0$.'),
    ('integral divergente 1/x^2', r'Temos $\int_{-1}^{1} \frac{1}{x^2} \, dx = -2$.'),
    ('log de produto sem positividade', r'Temos $\ln(xy) = \ln x + \ln y$.'),
    ('potência de potência', r'Temos $(x^2)^{1/2} = x$.'),
    ('raiz do produto', r'Temos $\sqrt{xy} = \sqrt{x}\sqrt{y}$.'),
    ('módulo', r'Temos $|x+y| = |x| + |y|$.'),
    ('sonho do calouro', r'Temos $(x+y)^2 = x^2+y^2$.'),
    ('fração', r'Temos $\frac{1}{x+y} = \frac{1}{x}+\frac{1}{y}$.'),
    ('derivada de |x|', r'Temos $\frac{d}{dx} |x| = 1$.'),
    ('arctan de tan', r'Temos $\arctan(\tan x) = x$.'),
    ('função abstrata linear', r'Temos $f(x+y) = f(x)+f(y)$.'),
    ('produto de funções abstratas', r'Temos $f(x)g(x) = g(x)f(x)+1$.'),
    ('derivada abstrata', r"Temos $(fg)' = f' g'$."),
    ('soma finita errada', r'Temos $\sum_{k=1}^{n} k = \frac{n^2}{2}$.'),
]
ruins = 0
for nome, t in C:
    a = H.analisa(t)
    falso = a['decisao'] == 'sympy'
    ruins += falso
    print('%-4s %-42s %-10s %s' % ('<<<<' if falso else '', nome, a['decisao'], [(p['estado'], p.get('prova'), p.get('msg', '')[:50]) for p in a['passos']][:2]), flush=True)
print('\nfalsos "provados":', ruins, 'de', len(C))
