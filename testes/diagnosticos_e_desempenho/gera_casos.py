"""gera exemplos (inventados) de erros de preâmbulo e de pacotes, compila no servidor de teste e guarda os logs em casos.json"""
import json, random, sys, urllib.request

PORTA = 8847
BASE = r"""\documentclass[11pt]{article}
%PRE%
\begin{document}
\title{Teste}\author{A}\date{}
\maketitle
Texto de teste com $x^2+y^2=1$.
%CORPO%
\end{document}
"""
CASOS = [
    ('pacote_inexistente', r'\usepackage{amsmat}', '', 'pacote inexistente / typo de amsmath'),
    ('classe_inexistente', None, '', 'classe inexistente'),
    ('falta_graphicx', '', r'\includegraphics[width=3cm]{figura.png}', 'falta graphicx'),
    ('falta_amssymb', '', r'$\mathbb{R}$', 'falta amssymb'),
    ('falta_amsthm', '', r'\begin{proof} ok \end{proof}', 'ambiente proof sem amsthm'),
    ('option_clash_inputenc', r'\usepackage[utf8]{inputenc}' + '\n' + r'\usepackage[latin1]{inputenc}', '', 'option clash'),
    ('opcao_desconhecida', r'\usepackage[xyzlang]{babel}', '', 'idioma babel desconhecido'),
    ('comando_ja_definido', r'\newcommand{\R}{\mathbb{R}}' + '\n' + r'\newcommand{\R}{\mathbb{R}}' + '\n' + r'\usepackage{amssymb}', '', 'newcommand duas vezes'),
    ('renewcommand_indefinido', r'\renewcommand{\foo}{bar}', '', 'renewcommand de comando que não existe'),
    ('parametro_ilegal', r'\newcommand{\dois}[1]{#1 #2}', '', 'parâmetro #2 sem declarar'),
    ('tikzlibrary_inexistente', r'\usepackage{tikz}' + '\n' + r'\usetikzlibrary{foobar}', '', 'biblioteca tikz inexistente'),
    ('geometry_sem_pacote', r'\geometry{margin=2cm}', '', 'geometry sem usepackage'),
    ('setlength_vazio', r'\setlength{\parindent}{}', '', 'comprimento vazio'),
    ('theorem_duplicado', r'\usepackage{amsthm}' + '\n' + r'\newtheorem{thm}{Teorema}' + '\n' + r'\newtheorem{thm}{Theorem}', '', 'newtheorem repetido'),
    ('i_redefinido', r'\usepackage{amssymb}' + '\n' + r'\def\i{\mathbb I}', r"V\'{\i}ctor", 'i sem ponto redefinido'),
    ('unicode_math_pdflatex', r'\usepackage{unicode-math}', '', 'unicode-math em pdflatex'),
    ('fontspec_pdflatex', r'\usepackage{fontspec}', '', 'fontspec em pdflatex'),
    ('chave_sem_fechar_preambulo', r'\newcommand{\a}{\textbf{x}', '', 'chave sem fechar no preâmbulo'),
    ('falta_begin_document', None, '', 'sem begin document'),
    ('usepackage_no_corpo', '', r'\usepackage{amsmath}', 'usepackage depois de begin document'),
    ('ref_indefinida', '', r'Veja \ref{nada} e \cite{ninguem}.', 'referência/citação indefinida (aviso)'),
    ('label_duplicado', '', r'\section{A}\label{a}\section{B}\label{a} \ref{a}', 'label repetido (aviso)'),
    ('hyperref_ordem', r'\usepackage{hyperref}' + '\n' + r'\usepackage{cleveref}' + '\n' + r'\usepackage{xcolor}', '', 'ordem/opção de pacotes'),
    ('xcolor_clash', r'\usepackage[table]{xcolor}' + '\n' + r'\usepackage[dvipsnames]{xcolor}', '', 'option clash xcolor'),
    ('titulo_sem_title', '', '', 'author sem title'),
    ('undefined_env_align', '', r'\begin{align} a &= b \end{align}', 'align sem amsmath'),
    ('typo_pacote_espaco', r'\usepackage{graphics x}', '', 'espaço no nome do pacote'),
    ('natbib_sem_bib', r'\usepackage{natbib}', r'\bibliographystyle{plain}\bibliography{naoexiste}', 'bibliografia ausente'),
    ('encoding_t1_sem_pacote', r'\usepackage[T2A]{fontenc}', '', 'fontenc T2A sem fonte instalada'),
    ('caractere_unicode', '', 'ação ≤ ∞ — ok ✓', 'caracteres unicode sem inputenc'),
    ('booktabs_faltando', '', r'\begin{tabular}{c}\toprule a \\ \bottomrule\end{tabular}', 'booktabs ausente'),
    ('siunitx_faltando', '', r'\SI{3}{m}', 'siunitx ausente'),
    ('operatorname_sem_amsmath', '', r'$\operatorname{sen} x$', 'operatorname sem amsmath'),
    ('floatflt_inexistente', r'\usepackage{floatflt}', '', 'pacote raro/ausente'),
]


def monta(c):
    nome, pre, corpo, desc = c
    t = BASE
    if nome == 'classe_inexistente':
        t = t.replace('{article}', '{artcle}')
    if nome == 'falta_begin_document':
        t = t.replace('\\begin{document}', 'Texto solto antes.\n%SEM%')
    if nome == 'titulo_sem_title':
        t = t.replace('\\title{Teste}', '')
    return t.replace('%PRE%', pre or '').replace('%CORPO%', corpo or '')


def compila(texto):
    req = urllib.request.Request(f'http://127.0.0.1:{PORTA}/api/compilar', data=json.dumps({'texto': texto, 'caminho': ''}).encode('utf-8'), headers={'Content-Type': 'application/json'})
    return json.loads(urllib.request.urlopen(req, timeout=180).read().decode('utf-8'))


if __name__ == '__main__':
    semente = int(sys.argv[1]) if len(sys.argv) > 1 else 7
    random.Random(semente).shuffle(CASOS)
    saida = []
    for c in CASOS:
        t = monta(c)
        try:
            r = compila(t)
        except Exception as e:
            r = {'ok': False, 'erro': 'FALHA DA REQUISIÇÃO ' + str(e), 'log': ''}
        saida.append({'nome': c[0], 'desc': c[3], 'texto': t, 'ok': r.get('ok'), 'erro': r.get('erro', ''), 'log': r.get('log', ''), 'com_erros': r.get('com_erros', '')})
        print(c[0], 'ok' if r.get('ok') else 'ERRO', flush=True)
    json.dump(saida, open('C:/wtex_t/casos.json', 'w', encoding='utf-8'), ensure_ascii=False)
