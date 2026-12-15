"""compara os modelos de tradução (pt-BR 'pb' x português 'pt') e o efeito das correções por código, num conjunto de frases matemáticas escritas para o teste.
Medida: chrF (F de n-gramas de caracteres, n=1..6, beta=2) contra a frase de referência — quanto maior, mais parecida; e se a matemática saiu intacta.
Uso: python avaliar.py [--detalhes pb|pt]"""
import json
import re
import sys
from collections import Counter
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parent.parent / 'app'))
import traducao as T  # noqa: E402


def ngramas(s, n):
    s = re.sub(r'\s+', ' ', s.strip())
    return Counter(s[i:i + n] for i in range(len(s) - n + 1))


def chrf(hip, ref, beta=2):
    pr, rc = [], []
    for n in range(1, 7):
        h, r = ngramas(hip, n), ngramas(ref, n)
        comum = sum((h & r).values())
        pr.append(comum / max(1, sum(h.values())))
        rc.append(comum / max(1, sum(r.values())))
    p, r = sum(pr) / 6, sum(rc) / 6
    return 100 * (1 + beta ** 2) * p * r / max(1e-9, beta ** 2 * p + r)


def matematica(s):
    return sorted(re.findall(r'\$[^$]*\$', s))


ARQ = 'corpus.json'


def roda(variante, sentido, melhorias):
    corpus = json.loads((AQUI / ARQ).read_text(encoding='utf-8'))
    de, para = sentido
    notas, quebradas, linhas, avisos = [], 0, [], 0
    for item in corpus:
        saida, av = T.traduz_texto(item[de], para, de, variante=variante, melhorias=melhorias)
        avisos += bool(av)
        if matematica(saida) != matematica(item[de]):
            quebradas += 1
        n = chrf(saida, item[para])
        notas.append(n)
        linhas.append((n, item[de], saida, item[para]))
    return sum(notas) / len(notas), quebradas, avisos, linhas


if __name__ == '__main__':
    if '--reservado' in sys.argv:
        ARQ = 'corpus_reservado.json'
        sys.argv.remove('--reservado')
    for q in [x for x in sys.argv[1:] if x.endswith('.json')]:
        ARQ = q
        sys.argv.remove(q)
    print('conjunto:', ARQ)
    print('%-8s %-8s %-14s %8s %18s %8s' % ('modelo', 'sentido', 'correções', 'chrF', 'matemática quebr.', 'avisos'))
    for v in ('pt', 'pb'):
        if not T.instalado(v):
            print(v, 'não instalado')
            continue
        for s in (('en', 'pt'), ('pt', 'en')):
            for m in (False, True):
                nota, q, a, _ = roda(v, s, m)
                print('%-8s %-8s %-14s %8.1f %18d %8d' % (v, '%s->%s' % s, 'com' if m else 'sem', nota, q, a))
    if len(sys.argv) > 2 and sys.argv[1] == '--detalhes':
        for s in (('en', 'pt'), ('pt', 'en')):
            _, _, _, linhas = roda(sys.argv[2], s, True)
            print('\n==== %s %s->%s: frases com nota mais baixa' % (sys.argv[2], *s))
            for n, orig, saida, ref in sorted(linhas)[:9]:
                print('%5.1f | %s\n      => %s\n      ref %s' % (n, orig, saida, ref))
