"""Records the GIFs of the README (docs/gifs) from the real program, in English, with invented content.

    python desenvolvimento/readme_gifs/gerar.py                 all GIFs
    python desenvolvimento/readme_gifs/gerar.py modos calcular  only some (modos pdf conferir calcular grafico editor biblioteca wgeometry lrender)
    python desenvolvimento/readme_gifs/gerar.py --saida PASTA   write somewhere else (to look at them before replacing docs/gifs)

Needs playwright (with Edge or Chromium), Pillow, the WTeX libraries and a LaTeX distribution. Close any WTeX/TexAnalyst test
running on ports 8855/8856 first.  The scenes follow the product video: light theme, Visual mode first, statements coloured,
the TeX tab with coloured environments, and a slow zoom into the part that matters."""
import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import comum as C  # noqa: E402
from gravador import Gravador  # noqa: E402

sys.stdout.reconfigure(encoding='utf-8')
ARGS = sys.argv[1:]
SAI = C.SAIDA
if '--saida' in ARGS:
    i = ARGS.index('--saida')
    SAI = Path(ARGS[i + 1])
    del ARGS[i:i + 2]
SAI.mkdir(parents=True, exist_ok=True)
CENAS = ARGS or ['modos', 'pdf', 'conferir', 'calcular', 'grafico', 'editor', 'biblioteca', 'wgeometry', 'lrender']

ARTIGO = r'''\documentclass{article}
\usepackage{amsmath,amssymb,amsthm}
\newtheorem{definition}{Definition}
\newtheorem{lemma}[definition]{Lemma}
\newtheorem{proposition}[definition]{Proposition}
\newtheorem{theorem}[definition]{Theorem}
\newtheorem{corollary}[definition]{Corollary}
\title{Cauchy sequences: a short sample}\author{Sample}\date{}
\begin{document}\maketitle
\begin{definition}[Convergence] A sequence $(x_n)$ converges to $L$ if the terms get close to $L$.\end{definition}
\begin{definition}[Cauchy] A sequence is Cauchy if its terms get close to each other.\end{definition}
\begin{lemma}[Boundedness] By Definition 2, every Cauchy sequence is bounded.\end{lemma}
\begin{proposition}[Convergent] By Definition 1 and Definition 2, every convergent sequence is Cauchy.\end{proposition}
\begin{theorem}[Completeness] By Lemma 3 and Proposition 4, a real sequence is Cauchy if and only if it converges.\end{theorem}
\begin{corollary}[Series] By Theorem 5, an absolutely convergent series converges.\end{corollary}
\begin{corollary}[Monotone] By Theorem 5 and Lemma 3, a bounded monotone sequence converges.\end{corollary}
\end{document}
'''


def salva(g, nome, cores=96):
    g.salva(SAI / (nome + '.gif'), cores=cores)


def compila(pg, g=None, limite=60):
    for _ in range(limite):
        if g:
            g.espera(700, 1)
        else:
            pg.wait_for_timeout(700)
        if not pg.evaluate("document.querySelector('#bt-compilar').disabled"):
            break
    pg.wait_for_timeout(2500)


def api_ta(rota, dados=None, metodo=None):
    base = 'http://127.0.0.1:%d/' % C.PORTA_TA
    h = {'Origin': base.rstrip('/'), 'Sec-Fetch-Site': 'same-origin', 'Content-Type': 'application/json'}
    r = urllib.request.urlopen(urllib.request.Request(base + 'api/' + rota, headers=h, method=metodo, data=json.dumps(dados).encode() if dados is not None else None), timeout=300)
    return json.loads(r.read())


def semeia_biblioteca():
    """an invented article in the Library (compiled here), analysed by TexAnalyst"""
    pasta = C.TRABALHO / 'artigos'
    pasta.mkdir(exist_ok=True)
    (pasta / 'sample.tex').write_text(ARTIGO, encoding='utf-8')
    subprocess.run(['pdflatex', '-interaction=nonstopmode', '--disable-installer', 'sample.tex'], cwd=pasta, capture_output=True, timeout=180)
    pdfs = C.TRABALHO / 'biblioteca'
    pdfs.mkdir(exist_ok=True)
    shutil.copy(pasta / 'sample.pdf', pdfs / 'Cauchy sequences - sample.pdf')
    api_ta('adicionar-pasta', {'pasta': str(pdfs)})
    api_ta('analisar-todos', {})
    t0 = time.time()
    while time.time() - t0 < 90:
        ps = api_ta('papers')
        if ps and ps[0].get('n_enunciados'):
            break
        time.sleep(1)
    api_ta('papers/%d/relacoes-auto' % ps[0]['id'], {})


with C.servidor() as b:
    doc = C.doc_demo()
    docerr = C.doc_demo('sequences_error.tex', erro=True)

    if 'modos' in CENAS:
        pg = C.abre(b, doc)
        C.visual(pg)
        papel = pg.locator('#papel')

        def role(loc, y):
            bb = loc.bounding_box(); pg.mouse.move(700, 500); pg.mouse.wheel(0, bb['y'] - y); pg.wait_for_timeout(900)

        par = papel.get_by_text('The precise notion', exact=False).first
        role(par, 360)
        g = Gravador(pg)
        g.legenda('Visual mode: click anywhere and type, no code'); g.espera(1500, 1)
        g.clicar(par, apos=500)
        pg.evaluate("(() => { const a = document.activeElement, r = document.createRange(), s = getSelection(); r.selectNodeContents(a); r.collapse(false); s.removeAllRanges(); s.addRange(r) })()")
        pg.wait_for_timeout(400); g.foto(300)
        texto = ' Next come the main results.'
        for k in range(0, len(texto), 3):
            pg.keyboard.type(texto[k:k + 3]); g.foto(90)
        g.espera(1200, 1)
        g.clicar('#bt-modo'); g.zoom('.modo-menu', 2.3); g.legenda('Hybrid mode: plain text; a formula opens its code'); g.espera(900, 1)
        g.clicar('.modo-menu [data-m="hibrido"]', apos=1300); g.zoom(None)
        eq = papel.locator('.katex-display').first
        role(eq, 330); g.espera(900, 1)
        g.clicar(eq, apos=1500); g.legenda('Edit the LaTeX with a live preview'); g.espera(900, 1)
        ta = pg.locator('.pop textarea.cw-ta')
        passos = ['n', r'n\ge n_0', r'n\ge n_0 \implies ', r'n\ge n_0 \implies |x_n-L|', r'n\ge n_0 \implies |x_n-L|<', r'n\ge n_0 \implies |x_n-L|<\varepsilon .']
        for v in passos:
            ta.fill('\\[\n\t' + v + '\n\\]'); pg.wait_for_timeout(350); g.foto(380)
        g.espera(900, 1)
        g.clicar(pg.locator('.pop button:has-text("Apply"), .pop button:has-text("Aplicar")'), apos=1300)
        g.clicar(pg.locator('.aba', has_text='TeX').first, apos=1500)
        g.legenda('TeX: the same document as code, environments in colour')
        pg.evaluate("document.querySelectorAll('*').forEach(e => { if (e.scrollTop > 0 && e.getBoundingClientRect().x > 250 && e.getBoundingClientRect().x < 1000) e.scrollTop = 0 })")
        g.espera(1800, 2); g.zoom((760, 400), 1.5); g.espera(1800, 2); g.zoom(None)
        salva(g, 'modos', cores=64); print('modos', pg.erros)
        pg.context.close()

    if 'pdf' in CENAS:
        pg = C.abre(b, doc)
        C.visual(pg)
        g = Gravador(pg)
        g.legenda('Compile and the PDF appears beside the text'); g.espera(900, 1)
        g.clicar('#bt-compilar', apos=300)
        compila(pg, g)
        g.espera(1200, 1)
        q = pg.evaluate(C.PDFJS, ['triangle', ''])
        g.legenda('Right-click the PDF: Locate in Visual'); g.espera(600, 1)
        g.clicar((q['x'], q['y']), direito=True, apos=900)
        g.zoom((q['x'] + 40, q['y'] + 20), 2.4); g.espera(900, 1)
        print('item', pg.get_by_text('Locate in Visual', exact=True).count(), pg.get_by_text('Localizar no Visual', exact=True).count())
        alvo = 'text="Locate in Visual"' if pg.get_by_text('Locate in Visual', exact=True).count() else 'text="Localizar no Visual"'
        g.clicar(alvo, apos=300); g.zoom(None); g.espera(1200, 1)
        g.legenda('The Visual scrolls to the matching passage'); g.espera(2400, 4)
        salva(g, 'pdf_localizar'); print('pdf', pg.erros)
        pg.context.close()

    if 'conferir' in CENAS or 'calcular' in CENAS:
        pg = C.abre(b, docerr)
        C.visual(pg)
        g = Gravador(pg)
        if 'conferir' in CENAS:
            rem = pg.locator('#papel').get_by_text('A quick sanity check', exact=False).first
            bb = rem.bounding_box(); pg.mouse.move(700, 500); pg.mouse.wheel(0, bb['y'] - 560); pg.wait_for_timeout(900)
            rem.click(); pg.wait_for_timeout(500)
            g.legenda('Click a block, open Tools: one panel with everything you use'); g.espera(900, 1)
            g.clicar('button:has-text("Tools")', apos=900); g.espera(1000, 1)
            g.legenda('Check calculations: SymPy verifies the equalities')
            g.clicar('.ferr-pop [data-aba="conferir"]', apos=900)
            g.clicar('.ferr-pop button:has-text("Block / selection")', apos=300)
            for _ in range(20):
                g.espera(700, 1)
                if pg.locator('.ferr-pop').get_by_text('falha em', exact=False).count():
                    break
            g.legenda('It found the wrong step: (x+1)² is not x²+x+1')
            g.zoom((g.vw / 2, g.vh * 0.4), 1.4); g.espera(3000, 2); g.zoom(None)
            salva(g, 'conferir_contas')
        if 'calcular' in CENAS:
            g.quadros = []
            g.clicar('.ferr-pop [data-aba="calcular"]', apos=800)
            g.legenda('Calculate: simplify, differentiate, integrate… and see the steps'); g.espera(900, 1)
            pg.evaluate("document.querySelector('.ferr-pop').style.height='640px'")
            g.digitar('#fc-f', r'\frac{x^2-1}{x-1}')
            g.clicar('#fc-go', apos=1500); g.zoom((750, 450), 1.9); g.espera(2400, 2); g.zoom(None)
            salva(g, 'calcular')
        print('ferr', pg.erros)
        pg.context.close()

    if 'grafico' in CENAS:
        pg = C.abre(b, doc)
        pg.locator('button', has_text='Graphics').first.click(); pg.wait_for_timeout(2500)
        C.esconde_arvore(pg)
        pg.locator('[data-da="modelos"]:visible').click(); pg.wait_for_timeout(1200)
        pg.get_by_text('Reticulado de subgrupos', exact=False).first.click(); pg.wait_for_timeout(500)
        pg.locator('button:has-text("Usar este modelo")').first.click(); pg.wait_for_timeout(1800)
        g = Gravador(pg)
        g.legenda('2D drawing: diagrams, shapes and 50+ ready-made models'); g.espera(1500, 1)
        g.legenda('Edit it freely and export as TikZ'); g.espera(1600, 1)
        g.clicar(pg.locator('button:visible', has_text=re.compile(r'^\W*3D$')).first, apos=2200); g.espera(600, 1)
        g.legenda('3D drawing: rotate the scene with the mouse'); g.arrastar((300, 320), (560, 260)); g.arrastar((560, 260), (360, 400))
        g.espera(500, 1)
        g.clicar(pg.locator('button:visible', has_text='Function').first, apos=1500)
        g.legenda('Functions with a slider that animates the graph'); g.zoom((170, 190), 1.7)
        g.clicar('button:visible:has-text("▶")', apos=100); g.zoom((700, 330), 1.4)
        for _ in range(12):
            pg.wait_for_timeout(260); g.foto(200)
        g.zoom(None)
        salva(g, 'grafico_funcao', cores=64); print('grafico', pg.erros)
        pg.context.close()

    if 'editor' in CENAS:
        pg = C.abre(b, doc)
        g = Gravador(pg)
        C.visual(pg)
        g.legenda('WTeX Editor: write in Visual, Hybrid or TeX'); g.espera(1200, 1)
        g.clicar(pg.get_by_text('Cauchy sequences', exact=False), apos=900); g.espera(800, 1)
        g.legenda('The outline takes you to any section')
        g.clicar('#bt-compilar', apos=300)
        compila(pg, g)
        g.legenda('The PDF beside the editor'); g.zoom((1260, 400), 1.8); g.espera(1400, 1); g.zoom(None)
        g.clicar(pg.locator('.aba', has_text='TeX').first, apos=900)
        g.legenda('The LaTeX code, in sync with the Visual'); g.espera(1600, 1)
        g.clicar(pg.locator('.aba', has_text='Visual').first, apos=700)
        salva(g, 'capa_editor'); print('editor', pg.erros)
        pg.context.close()

    if 'biblioteca' in CENAS:
        DEMO_TA = os.environ.get('README_TA_DEMO')          # optional: a ready-made TexAnalyst data folder (invented articles)
        if DEMO_TA:
            shutil.rmtree(C.TRABALHO / 'ta', ignore_errors=True)
            shutil.copytree(DEMO_TA, C.TRABALHO / 'ta')
        else:
            pg = C.abre(b, doc)
            pg.locator('button', has_text='Library').first.click(); pg.wait_for_timeout(9000)
            semeia_biblioteca()
            pg.context.close()
        pg = C.abre(b, doc)
        pg.locator('button', has_text='Library').first.click(); pg.wait_for_timeout(9000 if DEMO_TA else 6000)
        g = Gravador(pg)
        g.legenda('TexAnalyst: a library of articles, statements and diagrams'); g.espera(1200, 1)
        f = [x for x in pg.frames if str(C.PORTA_TA) in x.url][0]
        g.legenda('Articles are analysed: theorems, lemmas and definitions are found for you'); g.espera(1800, 1)
        g.clicar(f.locator('button, a, [role=tab]', has_text='Enunciados').first, apos=900)
        g.legenda('Every statement, filtered by type and by article'); g.espera(2000, 1)
        f.evaluate("() => { sessionStorage.setItem('ta_escopo', '__todas') }")
        g.clicar(f.locator('a', has_text='Diagramas').first, apos=1500)
        ops = f.eval_on_selector_all('select option', "os => os.map(o => o.textContent)")
        alvo = [o for o in ops if 'Primos' in o] or [o for o in ops if 'Cauchy' in o]
        if alvo:
            f.locator('select').last.select_option(label=alvo[0]); pg.wait_for_timeout(6500)
        g.legenda('Diagrams of how statements relate to each other')
        f.locator('#b-estilo').click()
        f.locator('#menu-estilo-dg select[data-k=formato]').select_option('curva'); pg.wait_for_timeout(1200)
        f.locator('#b-estilo').click(); pg.wait_for_timeout(300)          # fecha o menu de estilo
        f.locator('#b-mais').click(); f.locator('button', has_text='Ajustar o diagrama').first.click(); pg.wait_for_timeout(2000)
        g.espera(1200, 1)
        f.locator('#b-anim').select_option(value='cometa'); pg.wait_for_timeout(300)
        g.legenda('Animated arrows show the flow of the argument')
        for _ in range(18):
            pg.wait_for_timeout(200); g.foto(160)
        g.zoom(None)
        salva(g, 'capa_biblioteca'); print('biblioteca', pg.erros)

    if 'wgeometry' in CENAS:
        pg = C.abre(b, doc)
        pg.locator('button', has_text='Graphics').first.click(); pg.wait_for_timeout(1500); C.esconde_arvore(pg)
        pg.locator('button:visible', has_text=re.compile(r'^\W*3D$')).first.click(); pg.wait_for_timeout(2500)
        g = Gravador(pg)
        g.legenda('Wgeometry: 2D and 3D drawing, functions and simulations'); g.espera(1500, 1)
        g.legenda('Rotate the 3D scene with the mouse'); g.arrastar((260, 300), (460, 250)); g.arrastar((460, 250), (330, 380))
        g.clicar(pg.locator('button:visible', has_text='Simulation').first, apos=2000)
        g.clicar(pg.locator('button:visible', has_text=re.compile(r'^\W*Cena 2D$')).first, apos=1200)
        pg.get_by_text('MONTAGENS PRONTAS', exact=False).first.click(); pg.wait_for_timeout(700)
        g.legenda('Physics simulations from ready-made set-ups'); g.espera(800, 1)
        g.clicar(pg.locator('button:visible', has_text='Pêndulo duplo').first, apos=700)
        g.clicar((700, 330), apos=1500)
        g.clicar(pg.locator('button:visible', has_text='Executar').first, apos=800); g.zoom((1250, 310), 2.0)
        for _ in range(14):
            pg.wait_for_timeout(240); g.foto(220)
        g.zoom(None)
        salva(g, 'capa_wgeometry'); print('wgeometry', pg.erros)
        pg.context.close()

    if 'lrender' in CENAS:
        pg = C.abre(b, doc)
        pg.locator('button', has_text='Animation').first.click(); pg.wait_for_timeout(1500); C.esconde_arvore(pg)
        pg.locator('button:visible', has_text='Editor de Vídeo').first.click(); pg.wait_for_timeout(3000)
        g = Gravador(pg)
        g.legenda('LRender: presentations and mathematics videos'); g.espera(1500, 1)
        g.legenda('Formulas, animated graphs and narration on a timeline'); g.espera(1000, 1)
        fl = [x for x in pg.frames if '/lr/' in x.url][0]
        g.clicar(fl.get_by_text('Traçar uma função', exact=False), apos=1500); g.espera(900, 1)
        g.zoom((740, 340), 1.7)
        for k in range(16):                              # o tempo avança passo a passo: a captura é mais lenta que a reprodução
            fl.evaluate('t => LRapp.setT(t)', 0.24 * (k + 1)); pg.wait_for_timeout(120); g.foto(200)
        g.foto(1200)
        g.zoom(None)
        salva(g, 'capa_lrender'); print('lrender', pg.erros)
        pg.context.close()
