"""1) as correções de vocabulário não podem agir quando a palavra tem outro sentido; 2) palavra isolada responde pelo dicionário."""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent / 'app'))
import traducao as T  # noqa: E402

# (destino, texto, não pode aparecer, tem de aparecer)
CUIDADOS = [
    ('pt', 'The velocity field of the fluid is divergence free.', r'\bcorpo', r'campo'),
    ('pt', 'We study the magnetic field near the boundary.', r'\bcorpo', r'campo'),
    ('pt', 'A vector field on a manifold is a section of the tangent bundle.', r'\bcorpo', r'campo'),
    ('en', 'O corpo rígido gira em torno de um eixo.', r'\bfield', r'body'),
    ('en', 'Apresentamos várias aplicações práticas do método.', r'\bmaps?\b', r'application'),
    ('pt', 'You can solve this with paper and pencil.', r'artigo', r''),
    ('pt', 'The knife has a sharp edge.', r'ótim', r''),
]
TERMOS = [('en', 'field', 'corpo'), ('en', 'fields', 'corpo'), ('en', 'Ring', 'Anel'), ('en', 'kernel', 'núcleo'), ('en', 'surjective', 'sobrejetiva'), ('en', 'open ball', 'bola aberta'),
          ('en', 'manifolds', 'variedade'), ('en', 'eigenvalues', 'autovalor'), ('pt', 'núcleo', 'kernel'), ('pt', 'corpo', 'field'), ('pt', 'recíproca', 'converse'), ('pt', 'sequências', 'sequence'),
          ('pt', 'aplicação', 'map'), ('pt', 'autovetores', 'eigenvector')]
NAO_TERMO = [('en', 'We study fields.'), ('en', 'Let $x$ be a ring'), ('pt', 'o corpo é finito.')]

falhas = 0
print('--- cuidados (as correções não podem estragar outros sentidos)')
for para, texto, proibido, exigido in CUIDADOS:
    saida, _ = T.traduz_texto(texto, para, variante=None)
    ok = not re.search(proibido, saida, re.I) and (not exigido or re.search(exigido, saida, re.I))
    falhas += not ok
    print('OK   ' if ok else 'FALHA', texto, '=>', saida)
print('--- dicionário (palavra isolada)')
for de, termo, esperado in TERMOS:
    r = T._termo_isolado(termo, de)
    ok = bool(r) and (r[0].lower().startswith(esperado.lower()) or esperado.lower() in [x.lower() for x in r[2]])
    falhas += not ok
    print('OK   ' if ok else 'FALHA', de, repr(termo), '->', r[0] if r else None, '| opções', r[2] if r else None)
for de, texto in NAO_TERMO:
    ok = T._termo_isolado(texto, de) is None
    falhas += not ok
    print('OK   ' if ok else 'FALHA', 'frase não vira termo:', texto)
print('falhas:', falhas)
