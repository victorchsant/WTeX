"""a tradução preserva o LaTeX? (fórmulas, referências, citações, ambientes, destaques, comentários)"""
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent.parent / 'app'))
import traducao as T  # noqa: E402

CASOS = [
    ('pt', r'Let $f$ be a \emph{continuous} function. See \cite{x} and Lemma~\ref{l1}.'),
    ('pt', r'We prove that the \textbf{weak solution} is unique. By Theorem~\ref{t2}, the estimate holds.'),
    ('en', r'Seja $u$ uma \emph{solução fraca}. Pelo Teorema~\ref{t1}, temos a estimativa~\eqref{e1}.'),
    ('pt', '\\begin{theorem}\\label{t1}\nLet $K$ be a compact set. Then $f$ attains its maximum on $K$.\n\\end{theorem}\n% internal comment\n\nThe proof is standard.\n\\begin{equation}\\label{e1}\n a^2+b^2=c^2\n\\end{equation}\nThis ends the section.'),
]


def itens(s):
    return sorted(re.findall(r'\$[^$]*\$|\\(?:cite|ref|eqref|label|begin|end|emph|textbf)\{[^{}]*?\}?(?=\}|)|%[^\n]*', s))


def chaves(s):
    return sorted(re.findall(r'\$[^$]*\$|\\(?:cite|ref|eqref|label|begin|end)\{[^{}]*\}|%[^\n]*', s)), sorted(re.findall(r'\\(emph|textbf)\{[^{}]+\}', s))


falhas = 0
for para, txt in CASOS:
    saida, avisos = T.traduz_texto(txt, para, livre=True)
    ok = chaves(txt) == chaves(saida)
    falhas += not ok
    print('OK  ' if ok else 'FALHA', '->', para)
    print('    ' + txt.replace('\n', ' ⏎ '))
    print('    ' + saida.replace('\n', ' ⏎ '))
    for a in avisos:
        print('    aviso:', a)
print('falhas:', falhas, 'de', len(CASOS))
