"""Reanalisa resultado.json (formulas isoladas): acerto com a normalização atual + erros mais frequentes (token certo -> token lido).
Uso: python analisa.py <cm|times|amb...> [campo=saida|bruto]"""
import sys, json
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from metrica import tokens, dist_edicao

campo = sys.argv[2] if len(sys.argv) > 2 else 'saida'
tot = Counter(); n = ex = 0; ed = 0.0
for fonte in sys.argv[1].split(','):
    r = json.loads((Path('C:/wtex_t/ocr_gab') / fonte / 'resultado.json').read_text(encoding='utf-8'))
    for x in r:
        if campo == 'corrigido':          # reaplica limpeza + correções ao bruto salvo (sem rodar o OCR de novo)
            sys.path.insert(0, str(Path(__file__).resolve().parents[2] / 'app'))
            import ocr_pdf as _O, ocr_corrige as _C
            x['corrigido'] = _C.corrige_formula(_O.limpa_formula(x['bruto']), x.get('ref', ''))
        g, s = tokens(x['gold']), tokens(x[campo]); n += 1
        if g == s:
            ex += 1
        ed += dist_edicao(s, g) / max(1, len(g))
        for op, a0, a1, b0, b1 in SequenceMatcher(None, g, s, autojunk=False).get_opcodes():
            if op != 'equal':
                tot[(' '.join(g[a0:a1]) or '∅', ' '.join(s[b0:b1]) or '∅')] += 1
print(f'{campo}: exato {ex}/{n} = {100 * ex / n:.0f}%   distância média {100 * ed / n:.1f}%')
for (a, b), c in tot.most_common(45):
    print(f'{c:3d}  certo: {a:28s} lido: {b}')
