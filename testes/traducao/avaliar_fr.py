"""avalia francês -> inglês e francês -> português (este passa pelo inglês), com e sem as correções; --detalhes mostra todas as frases"""
import json
import sys
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI))
sys.path.insert(0, str(AQUI.parent.parent / 'app'))
import avaliar as A  # noqa: E402
import traducao as T  # noqa: E402

corpus = json.loads((AQUI / 'corpus_fr.json').read_text(encoding='utf-8'))
for de, para in (('fr', 'en'), ('fr', 'pt'), ('en', 'fr'), ('pt', 'fr')):
    for m in (False, True):
        notas, q, linhas = [], 0, []
        for it in corpus:
            s, _ = T.traduz_texto(it[de], para, de, melhorias=m)
            q += A.matematica(s) != A.matematica(it[de])
            n = A.chrf(s, it[para])
            notas.append(n)
            linhas.append((n, it[de], s, it[para]))
        print('%s->%s %-4s chrF %.1f  matemática quebrada %d' % (de, para, 'com' if m else 'sem', sum(notas) / len(notas), q))
        if m and '--detalhes' in sys.argv and de == 'fr':
            for n, o, s, r in sorted(linhas):
                print('   %5.1f | %s\n         => %s\n         ref %s' % (n, o, s, r))
detec = sum(T.detectar(it['fr']) == 'fr' for it in corpus), sum(T.detectar(it['pt']) == 'pt' for it in corpus), sum(T.detectar(it['en']) == 'en' for it in corpus)
print('idioma detectado certo (fr, pt, en) de %d: %s' % (len(corpus), detec))
