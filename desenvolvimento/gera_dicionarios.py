# -*- coding: utf-8 -*-
"""Gera os dicionários do corretor (app/web/vendor/dic/<idioma>.txt) a partir das listas do pyspellchecker (MIT):
uma palavra por linha, em minúsculas, da mais frequente para a menos frequente.
Uso: python gera_dicionarios.py [idioma ...]   (padrão: pt en; também existem es fr de it nl ru ar eu lv ...)"""
import gzip, json, os, sys, urllib.request
BASE = 'https://raw.githubusercontent.com/barrust/pyspellchecker/master/spellchecker/resources/'
SAIDA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'web', 'vendor', 'dic')
NOMES = {'pt': 'português', 'en': 'inglês', 'es': 'espanhol', 'fr': 'francês', 'de': 'alemão', 'it': 'italiano'}
os.makedirs(SAIDA, exist_ok=True)
langs = sys.argv[1:] or ['pt', 'en']
for lang in langs:
    gz = os.path.join(os.environ.get('TEMP', '.'), lang + '.json.gz')
    if not os.path.exists(gz):
        urllib.request.urlretrieve(BASE + lang + '.json.gz', gz)
    d = json.load(gzip.open(gz, 'rt', encoding='utf-8'))
    palavras = sorted(((p.lower(), f) for p, f in d.items() if p), key=lambda x: -x[1])
    vistos, linhas = set(), []
    for p, f in palavras:
        if p not in vistos:
            vistos.add(p); linhas.append(p)
    with open(os.path.join(SAIDA, lang + '.txt'), 'w', encoding='utf-8', newline='\n') as f:
        f.write('\n'.join(linhas) + '\n')
    print(lang, len(linhas))
existentes = sorted(a[:-4] for a in os.listdir(SAIDA) if a.endswith('.txt') and a != 'LEIA-ME.txt')
with open(os.path.join(SAIDA, 'LEIA-ME.txt'), 'w', encoding='utf-8') as f:
    f.write('Listas de palavras do corretor ortográfico do WTeX (' + ', '.join(NOMES.get(l, l) for l in existentes) + ').\n'
            'Origem: projeto pyspellchecker (licença MIT), https://github.com/barrust/pyspellchecker — listas derivadas de legendas (OpenSubtitles) filtradas por dicionários.\n'
            'Geradas por desenvolvimento/gera_dicionarios.py (cada idioma só é carregado quando está marcado no menu do corretor).\n')
