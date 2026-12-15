"""consulta licenças nas APIs públicas do GitHub e do Hugging Face (só leitura de metadados e textos de licença)"""
import json
import re
import sys
import urllib.request

sys.stdout.reconfigure(encoding='utf-8')


def le(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'license-check', 'Accept': 'application/vnd.github+json' if 'api.github' in url else '*/*'})
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read().decode('utf-8', 'replace')


print('== GitHub')
for repo in ('KaTeX/KaTeX', 'arnog/mathlive', 'languagetool-org/languagetool', 'Automattic/harper', 'jgm/pandoc', 'leanprover/elan', 'leanprover/lean4', 'leanprover-community/mathlib4',
             'DominikPeters/tikz-editor', 'thewh1teagle/kokoro-onnx', 'thewh1teagle/espeakng-loader', 'espeak-ng/espeak-ng', 'bootphon/phonemizer', 'rhasspy/piper', 'OHF-Voice/piper1-gpl',
             'OleehyO/TexTeller', 'breezedeus/Pix2Text', 'argosopentech/argos-translate', 'barrust/pyspellchecker', 'hermitdave/FrequencyWords', 'RapidAI/RapidLatexOCR', 'RapidAI/RapidOCR',
             'lukas-blecher/LaTeX-OCR', 'r0x0r/pywebview', 'pythonnet/pythonnet', 'ManimCommunity/manim'):
    try:
        j = json.loads(le('https://api.github.com/repos/%s/license' % repo))
        txt = ''
        if (j.get('license') or {}).get('spdx_id') in (None, 'NOASSERTION'):
            import base64
            txt = ' | começo do arquivo: ' + ' '.join(base64.b64decode(j.get('content', '')).decode('utf-8', 'replace').split())[:220]
        print('%-34s %-14s %s%s' % (repo, (j.get('license') or {}).get('spdx_id'), j.get('name'), txt))
    except Exception as e:
        print('%-34s FALHOU %s' % (repo, e))

print('== Hugging Face')
for m in ('OleehyO/TexTeller', 'breezedeus/pix2text-mfr', 'hexgrad/Kokoro-82M', 'rhasspy/piper-voices'):
    try:
        j = json.loads(le('https://huggingface.co/api/models/' + m))
        print('%-30s %s' % (m, [t for t in j.get('tags', []) if t.startswith('license:')] or (j.get('cardData') or {}).get('license')))
    except Exception as e:
        print('%-30s FALHOU %s' % (m, e))

print('== pyspellchecker: origem das listas')
for u in ('https://raw.githubusercontent.com/barrust/pyspellchecker/master/README.rst', 'https://raw.githubusercontent.com/barrust/pyspellchecker/master/scripts/build_dictionary.py'):
    try:
        t = le(u)
        for l in t.split('\n'):
            if re.search(r'(?i)opensubtitles|hermitdave|frequencywords|licen|opus', l):
                print('  ', u.rsplit('/', 1)[1], '|', l.strip()[:200])
    except Exception as e:
        print(u, 'FALHOU', e)

print('== vozes do Piper (MODEL_CARD)')
try:
    vozes = json.loads(le('https://huggingface.co/rhasspy/piper-voices/raw/main/voices.json'))
except Exception:
    vozes = json.loads(le('https://huggingface.co/rhasspy/piper-voices/resolve/main/voices.json'))
alvo = sorted(k for k, v in vozes.items() if v['language']['family'] in ('pt', 'en', 'es', 'fr', 'it', 'de'))
print('   vozes no catálogo: %d no total, %d em pt/en/es/fr/it/de' % (len(vozes), len(alvo)))
from concurrent.futures import ThreadPoolExecutor


def cartao(k):
    arq = next((a for a in vozes[k]['files'] if a.endswith('MODEL_CARD')), None)
    if not arq:
        return k, 'sem MODEL_CARD', ''
    try:
        t = le('https://huggingface.co/rhasspy/piper-voices/raw/main/' + arq)
    except Exception as e:
        return k, 'falhou: %s' % e, ''
    lic = re.search(r'(?im)^\s*\*\s*License:\s*(.*)$', t)
    url = re.search(r'(?im)^\s*\*\s*URL:\s*(.*)$', t)
    return k, (lic.group(1).strip() if lic else 'não informada'), (url.group(1).strip() if url else '')


with ThreadPoolExecutor(6) as ex:
    for k, lic, url in ex.map(cartao, alvo):
        print('   %-34s %s  <%s>' % (k, lic[:90], url[:90]))
