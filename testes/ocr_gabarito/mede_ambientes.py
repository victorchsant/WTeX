"""Mede o OCR de PÁGINAS inteiras com enunciados (texto + matemática em linha + equações em destaque).
Uso: python mede_ambientes.py [digital|scan|ambos] [n_max]
Compara com o LaTeX de origem separando (a) PALAVRAS do texto (taxa de erro de palavras) e (b) MATEMÁTICA (tokens normalizados)."""
import sys, re, json, time, subprocess, base64, unicodedata
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'app'))
sys.path.insert(0, str(Path(__file__).parent))
import ocr_pdf as O
from metrica import tokens, dist_edicao

RAIZ = Path('C:/wtex_t/ocr_gab/amb')
MODO = sys.argv[1] if len(sys.argv) > 1 else 'ambos'
NMAX = int(sys.argv[2]) if len(sys.argv) > 2 else 10 ** 6
ROTULOS = {'teorema', 'lema', 'definição', 'proposição', 'corolário', 'demonstração', 'theorem', 'lemma', 'definition', 'proposition', 'corollary', 'proof'}


def ps(script):
    r = subprocess.run(['powershell', '-NoProfile', '-NonInteractive', '-EncodedCommand', base64.b64encode(script.encode('utf-16-le')).decode()], capture_output=True)
    return r.stdout.decode('utf-8', 'ignore')


_MAT = re.compile(r'(\$[^$]*\$|\\\[.*?\\\]|\\begin\{(?:equation|align|gather)\*?\}.*?\\end\{(?:equation|align|gather)\*?\})', re.S)


def segmentos(tex):
    """(palavras do texto, [matemática...]) de um trecho LaTeX (fonte ou saída do OCR)"""
    tex = re.sub(r'\\begin\{(\w+)\}\s*\[([^\]]*)\]', r' \2 ', tex)           # título opcional do ambiente vira palavras
    tex = re.sub(r'\\(begin|end)\{(theorem|lemma|definition|proposition|corollary|proof)\}', ' ', tex)
    tex = re.sub(r'(?m)^\s*%.*$', ' ', tex)
    partes = _MAT.split(tex)
    palavras, mats = [], []
    for i, p in enumerate(partes):
        if i % 2:
            mats.append(p)
        else:
            p = re.sub(r'\\(text|emph|textbf|textit)\{([^}]*)\}', r'\2', p).replace('--', ' ').replace('–', ' ').replace('~', ' ')
            p = re.sub(r'\\[A-Za-z]+', ' ', p)
            for w in re.split(r'\s+', p):
                w = unicodedata.normalize('NFC', w).strip('.,;:()[]{}"\'').lower()
                if w and w not in ROTULOS and not re.fullmatch(r'\d+(\.\d+)*\.?', w) and w != '\\':
                    palavras.append(w)
    return palavras, mats


def compara(gold, saida):
    pg, mg = segmentos(gold); ps_, ms = segmentos(saida)
    wer = dist_edicao(pg, ps_) / max(1, len(pg))
    from difflib import SequenceMatcher
    rec = sum(b.size for b in SequenceMatcher(None, pg, ps_, autojunk=False).get_matching_blocks()) / max(1, len(pg))          # palavras do gabarito achadas, na ordem (palavras a mais, como matemática lida como texto, não contam contra)
    tg, ts = [], []
    for m in mg:
        tg += tokens(m) + ['§']
    for m in ms:
        ts += tokens(m) + ['§']
    mer = dist_edicao(tg, ts) / max(1, len(tg))
    ng = {' '.join(tokens(m)) for m in mg}; ns = {' '.join(tokens(m)) for m in ms}
    seg_ok = len(ng & ns) / max(1, len(ng))
    return wer, mer, seg_ok, len(mg), len(ms), rec


def main():
    blocos = sorted(RAIZ.glob('[0-9][0-9].tex'))[:NMAX]
    res = []
    for arq in blocos:
        nome = arq.stem
        gold = re.search(r'\\begin\{document\}\n(.*)\\end\{document\}', arq.read_text(encoding='utf-8'), re.S).group(1)
        for modo in (['digital', 'scan'] if MODO == 'ambos' else [MODO]):
            pdf = RAIZ / (nome + ('_scan.pdf' if modo == 'scan' else '.pdf'))
            t = time.time()
            try:
                r = O.ler_pagina(pdf, 1, ps)
            except Exception as e:
                print(nome, modo, 'ERRO', e); continue
            wer, mer, seg, ng, ns, rec = compara(gold, r['tex'])
            res.append({'bloco': nome, 'modo': modo, 'rec': rec, 'wer': wer, 'mer': mer, 'seg': seg, 'gold': gold, 'saida': r['tex'], 's': round(time.time() - t, 1)})
            print(f'{nome} {modo:7s} palavras-erro {100 * wer:5.1f}% (achadas {100 * rec:3.0f}%)  matemática-erro {100 * mer:5.1f}%  segmentos-exatos {100 * seg:3.0f}% ({ns}/{ng})  {time.time() - t:4.1f}s', flush=True)
    (RAIZ / f'resultado_{MODO}.json').write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding='utf-8')
    for modo in ('digital', 'scan'):
        rs = [r for r in res if r['modo'] == modo]
        if rs:
            m = lambda k: 100 * sum(r[k] for r in rs) / len(rs)
            print(f'== {modo}: palavras achadas {m("rec"):.0f}%  palavras-erro {m("wer"):.1f}%  matemática-erro {m("mer"):.1f}%  segmentos exatos {m("seg"):.0f}%  ({len(rs)} páginas)')


main()
