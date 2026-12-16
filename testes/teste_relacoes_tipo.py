# tipo da relação pelo vocabulário (TexAnalyst): frases inventadas em português e inglês
import re, sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'texanalyst' / 'app'))
import relacoes_tipo as R
REF = re.compile(r'(Theorem|Lemma|Proposition|Teorema|Lema|Proposição)\s+[0-9.]+')
CASOS = [  # (tipo origem, tipo destino, frase, esperado, inverte)
    ('teo', 'teo', 'This is a special case of Theorem 2.1.', 'caso particular de', False),
    ('teo', 'teo', 'Este resultado é um caso particular do Teorema 2.1.', 'caso particular de', False),
    ('teo', 'teo', 'This theorem generalizes Theorem 1.2 to higher dimensions.', 'generaliza', False),
    ('teo', 'teo', 'Esta proposição estende o Teorema 1.2.', 'generaliza', False),
    ('teo', 'teo', 'Theorem 3.1 is generalized by Theorem 4.2.', 'generaliza', True),
    ('teo', 'teo', 'The statement is equivalent to Theorem 2.5.', 'equivale a', False),
    ('teo', 'teo', 'Este enunciado é equivalente ao Teorema 2.5.', 'equivale a', False),
    ('lema', 'teo', 'This is the dual of Theorem 2.5.', 'dual de', False),
    ('ex', 'teo', 'Take x = 1, which illustrates Theorem 2.5.', 'exemplo de', False),
    ('ex', 'teo', 'Por exemplo, aplicando o Teorema 3.2 obtemos o resultado.', 'exemplo de', False),
    ('ex', 'teo', 'The function f is a counterexample to Theorem 3.3.', 'contraexemplo de', False),
    ('teo', 'teo', 'This implies Theorem 2.7.', 'implica', False),
    ('teo', 'teo', 'Isto implica o Teorema 2.7.', 'implica', False),
    ('lema', 'teo', 'The Lemma is implied by Theorem 2.7.', 'implica', True),
    ('teo', 'lema', 'The proof follows from Lemma 2.3.', 'usa', False),
    ('teo', 'lema', 'Segue do Lema 2.3 que a série converge.', 'usa', False),
    ('coro', 'teo', 'By Theorem 2.2 the series converges.', 'usa', False),
    ('obs', 'teo', 'The converse of Theorem 1.3 is false.', 'relacionado', False),
    ('obs', 'teo', 'See also Theorem 1.3 for details.', 'relacionado', False),
    ('obs', 'teo', 'Compare com o Teorema 1.3.', 'relacionado', False),
    ('obs', 'teo', 'Theorem 1.3 will be used later.', 'relacionado', False),
    ('teo', 'teo', 'Then the claim holds, as in Theorem 1.3.', 'usa', False),
]
falhas = 0
for to, td, frase, esp, inv in CASOS:
    m = list(REF.finditer(frase))[-1]          # a citação é a última da frase (a primeira, quando existe, é o próprio sujeito)
    tipo, inverte, _ = R.classifica(to, td, frase, m.start(), m.end())
    ok = (tipo, inverte) == (esp, inv)
    falhas += not ok
    print(('ok    ' if ok else 'FALHA ') + frase[:60], '->', tipo, '(invertida)' if inverte else '', '' if ok else f'(esperado {esp}{" invertida" if inv else ""})')
assert R.mais_forte({'usa': 1, 'generaliza': 1}) == 'generaliza' and R.mais_forte({'usa': 1}) == 'usa'
print('falhas:', falhas)
sys.exit(1 if falhas else 0)
