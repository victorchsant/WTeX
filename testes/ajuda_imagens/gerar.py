"""Gera as imagens e os GIFs da ajuda (app/web/ajuda/img). Rode de novo quando a tela mudar:

    C:\\Python310\\python.exe testes\\ajuda_imagens\\gerar.py            (todas as cenas)
    C:\\Python310\\python.exe testes\\ajuda_imagens\\gerar.py grafico    (só uma)

Precisa de playwright (com o Chromium), Pillow e do pdflatex. Feche o WTeX de teste que esteja nas portas 8858/8859."""
import glob
import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import base as B  # noqa: E402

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
\begin{proposition}[Subsequence] By Lemma 3, a Cauchy sequence has a convergent subsequence.\end{proposition}
\begin{theorem}[Completeness] By Proposition 4 and Definition 1, every Cauchy sequence of real numbers converges.\end{theorem}
\begin{corollary}[Series] By Theorem 5, an absolutely convergent series converges.\end{corollary}
\end{document}
'''


def pdflatex():
    achado = shutil.which('pdflatex') or next(iter(glob.glob(r'C:\Users\*\AppData\Local\Programs\MiKTeX\miktex\bin\x64\pdflatex.exe')), None)
    if not achado:
        raise SystemExit('Não achei o pdflatex.')
    return achado


def caixa(pg, seletor):
    return pg.locator(seletor).first.bounding_box()


def coluna_visual(pg, topo=0, altura=600):
    b = caixa(pg, '#p-visual')
    return {'x': b['x'], 'y': b['y'] - topo, 'width': b['width'], 'height': min(altura, B.VISTA['height'] - b['y'] + topo)}


def do_zero(pg, sem_pdf=False):
    """volta a cópia do documento ao original e recarrega a página"""
    pg.wait_for_timeout(2500)          # deixa o salvamento automático terminar antes de trocar o arquivo
    pg.goto('about:blank')
    pg.wait_for_timeout(800)
    shutil.copy(B.RAIZ / 'exemplos' / 'exemplo2.tex', B.DOC)
    if sem_pdf:          # sem nenhum PDF anterior: a animação mostra ele aparecendo
        for f in list(B.DEMO.glob('sequencias.*')):
            if f.suffix != '.tex':
                f.unlink()
        shutil.rmtree(B.TRABALHO / 'dados' / 'build', ignore_errors=True)
        (B.TRABALHO / 'dados' / 'build').mkdir(parents=True)
    pg.goto(B.URL)
    pg.wait_for_function('window.WTeX && WTeX.S && WTeX.S.caminho', timeout=40000)
    if Path(pg.evaluate('WTeX.S.caminho')).resolve() != B.DOC.resolve():
        raise RuntimeError('o documento aberto não é a cópia de exemplo')
    pg.wait_for_timeout(3000)


# ------------------------------------------------------------------ cenas
def cena_documento(nav):
    pg = B.abre_wtex(nav)
    # visão geral, já com o PDF
    pg.click('#bt-compilar')
    pg.wait_for_function("(() => { const i = document.querySelector('#pdf-paginas img'); return i && i.complete && i.naturalWidth > 0; })()", timeout=180000)
    pg.wait_for_timeout(2500)
    B.foto(pg, 'visao-geral')

    # GIF: editar um parágrafo no Visual
    par = pg.locator('#papel section.bl.k-paragrafo', has_text='Seja').first
    rec = coluna_visual(pg, topo=0, altura=600)
    rec = {'x': rec['x'], 'y': 392, 'width': rec['width'], 'height': 300}
    g = B.Gravador(pg, rec)
    b = par.bounding_box()
    g.x, g.y = rec['x'] + 40, rec['y'] + 270
    pg.mouse.move(g.x, g.y)
    g.pausa(900)
    g.clicar((b['x'] + b['width'] * 0.55, b['y'] + b['height'] - 9), depois=700)
    g.pausa(700)
    fim = par.evaluate("""el => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); let n, ult = null; while ((n = w.nextNode())) if (n.textContent.includes('seguir.')) ult = n; const r = document.createRange(); const k = ult.textContent.indexOf('seguir.') + 7; r.setStart(ult, k - 1); r.setEnd(ult, k); const b = r.getBoundingClientRect(); return [b.right - 0.3, b.y + b.height / 2]; }""")
    g.clicar((fim[0], fim[1]), passos=7, depois=300)
    g.digitar(' Vamos defini-la agora.')
    g.pausa(900)
    g.clicar((rec['x'] + rec['width'] - 30, rec['y'] + 260), depois=800)
    g.pausa(400)
    g.salvar('editar-paragrafo', largura=720)

    # GIF: inserir um campo novo com o botão +
    do_zero(pg)
    bl = pg.locator('#papel section.bl.k-enunciado').nth(1)
    b = bl.bounding_box()
    rec2 = {'x': rec['x'], 'y': max(0, b['y'] - 330), 'width': 660, 'height': 440}
    g = B.Gravador(pg, rec2)
    g.x, g.y = rec2['x'] + 60, rec2['y'] + 380
    pg.mouse.move(g.x, g.y)
    g.pausa(800)
    g.mover((b['x'] + b['width'] * 0.35, b['y'] + b['height'] + 2))
    g.pausa(600)
    # o + que o programa mostrou junto do ponteiro (o mais próximo dele)
    perto = pg.evaluate("([x, y]) => [...document.querySelectorAll('#p-visual button.add-bt')].map((e, i) => { const r = e.getBoundingClientRect(); return [Math.hypot(r.x + r.width / 2 - x, r.y + r.height / 2 - y), i, r.width, r.x + r.width / 2, r.y + r.height / 2]; }).filter(v => v[2] > 0).sort((a, b) => a[0] - b[0])[0]", [g.x, g.y])
    if not perto or perto[0] > 260:
        raise RuntimeError('não achei o botão + perto do ponteiro: %s' % perto)
    g.mover((perto[3], perto[4]), passos=8)
    mais = (perto[3], perto[4])
    g.clicar(mais, depois=900)
    g.pausa(1400)
    g.salvar('botao-mais', largura=720)
    B.foto(pg, 'lista-de-modelos')
    pg.keyboard.press('Escape')
    pg.wait_for_timeout(500)

    # GIF: compilar
    do_zero(pg, sem_pdf=True)
    assert pg.locator('#pdf-paginas img').count() == 0, 'já havia PDF na tela'
    g = B.Gravador(pg)
    g.x, g.y = 700, 300
    pg.mouse.move(g.x, g.y)
    pg.evaluate(B.CURSOR_JS)
    g.pausa(800)
    g.clicar(pg.locator('#bt-compilar'), passos=12, depois=100)
    for _ in range(40):
        pg.wait_for_timeout(350)
        g.foto(110)
        if pg.evaluate("(() => { const b = document.querySelector('#bt-compilar'); const i = document.querySelector('#pdf-paginas img'); return !b.disabled && !!i && i.complete && i.naturalWidth > 0 && !/Compilando/.test(document.body.innerText); })()"):
            break
    pg.wait_for_timeout(1800)
    g.foto(1200)
    g.salvar('compilar', largura=900)

    # ferramentas: calcular com passo a passo
    pg.keyboard.press('Control+Alt+f')
    pg.wait_for_timeout(900)
    pg.locator('[data-aba=calcular]').first.click()
    pg.wait_for_timeout(500)
    pg.locator('#fc-f').fill(r'x^2 \sin(x)')
    valor = pg.evaluate("() => [...document.querySelector('#fc-op').options].find(o => /^deriv/i.test(o.textContent)).value")
    pg.locator('#fc-op').select_option(valor)
    pg.locator('#fc-go').click()
    pg.wait_for_timeout(3500)
    janela = pg.evaluate("""() => { let e = document.querySelector('#fc-f'); while (e && getComputedStyle(e).position !== 'fixed') e = e.parentElement; e.style.top = '40px'; e.style.height = '640px'; const r = e.getBoundingClientRect(); return {x: r.x, y: r.y, width: r.width, height: Math.min(r.height, innerHeight - r.y)}; }""")
    pg.wait_for_timeout(500)
    B.foto(pg, 'ferramentas-calcular', recorte=janela, largura=860)

    # lista de problemas (com um erro posto na cópia)
    do_zero(pg)
    pg.locator('.aba[data-p=tex]').first.click()
    pg.wait_for_timeout(700)
    pg.evaluate("""() => { const t = document.querySelector('#cod'); t.value = t.value.replace('A desigualdade \\\\eqref{eq:tri}', 'A desigualdade \\\\eqref{eq:trix}'); t.dispatchEvent(new Event('input', {bubbles: true})); }""")
    pg.wait_for_timeout(500)
    pg.locator('#cod-aplicar').click()
    pg.wait_for_timeout(2500)
    pg.locator('#bt-erros').click()
    pg.wait_for_timeout(1200)
    B.foto(pg, 'problemas')
    assert not pg.erros, pg.erros
    pg.close()


def cena_grafico(nav):
    pg = B.abre_wtex(nav, formato='grafico')
    pg.evaluate("() => { WTeX.desenho.abre(); WTeX.desenho.modo('desenhar'); }")
    pg.wait_for_timeout(1500)
    pg.evaluate("""() => {
      const S = WTeX.desenho.estado();
      const no = (id, x, y, t, forma = 'box') => ({id, t: 'node', pts: [[x, y], [x + 3, y + 1.3]], texto: t, s: {forma, stroke: '#000000', w: 0.4, fill: '#eef3ff'}});
      const liga = (id, de, para, rota, texto) => ({id, t: 'conn', de, para, pts: [], texto: texto || '', s: {rota, tip: '->', stroke: '#1d4ed8', w: 0.9}});
      S.formas = [no('a', 0, 0, 'Definição', 'round'), no('b', 10, 0, 'Teorema'), no('c', 5, -3.4, 'Lema'), no('d', 0, -6.6, 'Exemplo', 'oval'), no('e', 10, -6.6, 'Corolário'),
        liga('l1', 'a', 'b', 'orto', 'usa'), liga('l2', 'c', 'b', 'curva'), liga('l3', 'a', 'd', 'reta'), liga('l4', 'b', 'e', 'reta'), liga('l5', 'd', 'e', 'curva', 'ilustra')];
      WTeX.desenho.redesenha();
    }""")
    pg.wait_for_timeout(600)
    pg.locator('button[title^="Ajustar o zoom"]').first.click()
    pg.wait_for_timeout(700)
    meio_de = lambda ident: pg.evaluate("i => { const r = document.querySelector(`.de-tela svg [data-id='${i}']`).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }", ident)
    # seleciona a caixa antes de gravar: o painel lateral muda uma vez só e a tela já fica no tamanho final
    cx, cy = meio_de('c')
    pg.mouse.click(cx, cy)
    pg.wait_for_timeout(700)
    pg.locator('button[title^="Ajustar o zoom"]').first.click()
    pg.wait_for_timeout(900)
    cx, cy = meio_de('c')
    destino = (cx, (meio_de('a')[1] + meio_de('b')[1]) / 2)          # o Lema vai para o meio do caminho entre Definição e Teorema
    tela = caixa(pg, '.de-tela')
    painel = caixa(pg, '#p-desenho')          # sem o painel de pastas
    B.foto(pg, 'grafico-diagrama', recorte={'x': painel['x'], 'y': painel['y'], 'width': B.VISTA['width'] - painel['x'], 'height': B.VISTA['height'] - painel['y']})
    g = B.Gravador(pg, {'x': tela['x'], 'y': tela['y'], 'width': tela['width'], 'height': min(tela['height'], B.VISTA['height'] - tela['y'])})
    g.x, g.y = tela['x'] + 60, tela['y'] + tela['height'] - 60
    pg.mouse.move(g.x, g.y)
    g.pausa(700)
    g.arrastar((cx, cy), destino, passos=22)
    assert abs(meio_de('c')[1] - destino[1]) < 25, 'a caixa não foi arrastada'
    g.pausa(1600)
    g.arrastar(destino, (cx, cy), passos=18)
    g.pausa(700)
    g.salvar('setas-desviam', largura=760)
    assert not pg.erros, pg.erros
    pg.close()


def cena_biblioteca(nav):
    pasta = B.TRABALHO / 'artigos'
    pasta.mkdir(exist_ok=True)
    (pasta / 'sample.tex').write_text(ARTIGO, encoding='utf-8')
    subprocess.run([pdflatex(), '-interaction=nonstopmode', '--disable-installer', 'sample.tex'], cwd=pasta, capture_output=True, timeout=180)
    pdfs = B.TRABALHO / 'biblioteca'
    pdfs.mkdir(exist_ok=True)
    shutil.copy(pasta / 'sample.pdf', pdfs / 'Cauchy sequences - sample.pdf')
    B.api(B.URL_TA, 'adicionar-pasta', {'pasta': str(pdfs)})
    B.api(B.URL_TA, 'analisar-todos', {})
    t0 = time.time()
    while time.time() - t0 < 90:
        ps = B.api(B.URL_TA, 'papers')
        if ps and ps[0].get('n_enunciados'):
            break
        time.sleep(1)
    pid = ps[0]['id']
    B.api(B.URL_TA, 'papers/%d/relacoes-auto' % pid, {})
    pg = nav.new_page(viewport={'width': 1100, 'height': 680})
    pg.erros = []
    pg.on('pageerror', lambda e: pg.erros.append(str(e)))
    claro = "() => { document.documentElement.dataset.tema = 'claro'; }"
    pg.goto(B.URL_TA + '#/paper/%d' % pid)
    pg.wait_for_timeout(3500)
    pg.evaluate(claro)
    pg.wait_for_timeout(500)
    B.foto(pg, 'biblioteca-artigo')
    did = pg.evaluate('([p]) => diagramaDoArtigo(p, "Sequências de Cauchy")', [pid])
    d = B.api(B.URL_TA, 'diagramas/%d' % did)
    d['dados']['formato'] = 'orto'
    for i, no in enumerate(d['dados']['nos']):          # duas fileiras: os cartões ficam grandes o bastante para ler
        no['x'], no['y'] = (i % 3) * 360, (i // 3) * 240
    d['dados'].pop('empilhar', None)
    B.api(B.URL_TA, 'diagramas/%d' % did, {'nome': d['nome'], 'dados': d['dados']}, 'PUT')
    pg.goto(B.URL_TA + '#/diagramas/%d' % did)
    pg.wait_for_timeout(2500)
    pg.evaluate(claro)
    pg.wait_for_timeout(500)
    pg.locator('#b-mais').click(); pg.locator('button', has_text='Ajustar o diagrama').first.click()
    pg.wait_for_timeout(700)
    barra, area = caixa(pg, '.dgbar'), caixa(pg, '#cv')
    rec = {'x': barra['x'], 'y': barra['y'], 'width': barra['width'], 'height': min(area['y'] + area['height'], 680) - barra['y']}
    g = B.Gravador(pg, rec)
    g.x, g.y = rec['x'] + 80, rec['y'] + rec['height'] - 60
    pg.mouse.move(g.x, g.y)
    g.pausa(900)
    sel = pg.locator('#b-estilo')
    for valor, rotulo in (('curva', 'curvas'), ('reta', 'retas'), ('orto', 'em ângulo')):
        g.clicar(sel, passos=7, depois=80)
        pg.locator('#menu-estilo-dg select[data-k=formato]').select_option(valor)
        pg.mouse.click(5, 400)
        pg.wait_for_timeout(400)
        g.pausa(1600)
    n = pg.locator('.dn').nth(2).bounding_box()
    n = pg.locator('.dn').nth(1).bounding_box()          # o cartão do meio da primeira fileira desce para o meio das setas
    g.arrastar((n['x'] + n['width'] / 2, n['y'] + 14), (n['x'] + n['width'] * 1.15, n['y'] + n['height'] * 1.25))
    g.pausa(1200)
    g.salvar('diagrama-setas', largura=900)
    assert not pg.erros, pg.erros
    pg.close()


def cena_video(nav):
    proj = B.TRABALHO / 'dados' / 'lrender' / 'projetos' / 'Exemplo'
    shutil.rmtree(proj, ignore_errors=True)
    shutil.copytree(B.RAIZ / 'app' / 'lrender' / 'exemplo_modelo', proj)
    for s in ('audio', 'media', 'render'):
        (proj / s).mkdir(exist_ok=True)
    pg = nav.new_page(viewport=B.VISTA)
    pg.erros = []
    pg.on('pageerror', lambda e: pg.erros.append(str(e)))
    pg.goto(B.URL + 'lr/')
    pg.wait_for_function('window.E && E.proj', timeout=40000)
    pg.evaluate("() => { const s = document.querySelector('#sel-proj'); if (s.value !== 'Exemplo') { s.value = 'Exemplo'; s.dispatchEvent(new Event('change', {bubbles: true})); } }")
    pg.wait_for_timeout(2500)
    pg.evaluate('() => LRapp.setT(5.2)')
    pg.wait_for_timeout(900)
    B.foto(pg, 'editor-de-video')
    pg.locator('#b-quadro').click()
    pg.wait_for_timeout(400)
    pg.locator('[data-quadro="html,manim"]').click()
    pg.wait_for_function("() => document.querySelectorAll('#q-imagens img').length === 2 && [...document.querySelectorAll('#q-imagens img')].every(i => i.complete && i.naturalWidth) && !document.querySelector('[data-quadro=html]').disabled", timeout=180000)
    pg.wait_for_timeout(600)
    B.foto(pg, 'ver-quadro', recorte=caixa(pg, '#dlg-quadro'), largura=1000)
    pg.locator('#q-fechar').click()
    g = B.Gravador(pg)
    g.x, g.y = 600, 300
    pg.mouse.move(g.x, g.y)
    pg.evaluate('() => LRapp.setT(0)')
    pg.wait_for_timeout(500)
    g.pausa(700)
    g.clicar(pg.locator('#transporte button', has_text='▶').first, depois=100)
    for _ in range(60):          # para antes do fim: o último quadro (a capa) mostra o vídeo, não a tela vazia
        pg.wait_for_timeout(160)
        g.foto(200)
        if pg.evaluate('() => E.t') >= 6.0:
            break
    pg.locator('#transporte button', has_text=__import__('re').compile('▶|⏸|❚❚')).first.click()
    pg.wait_for_timeout(500)
    g.foto(400)
    g.salvar('video-tocar', largura=900, final=900)
    assert not pg.erros, pg.erros
    pg.close()


CENAS = {'documento': cena_documento, 'grafico': cena_grafico, 'biblioteca': cena_biblioteca, 'video': cena_video}

if __name__ == '__main__':
    quais = sys.argv[1:] or list(CENAS)
    with B.Servidores(biblioteca='biblioteca' in quais), sync_playwright() as p:
        nav = p.chromium.launch()
        falhas = []
        for q in quais:
            print('cena:', q)
            try:
                CENAS[q](nav)
            except Exception as e:  # noqa: BLE001
                falhas.append(q)
                print('  FALHOU: %s: %s' % (type(e).__name__, str(e)[:600]))
                for c in nav.contexts:
                    for pg in c.pages:
                        pg.screenshot(path=str(B.TRABALHO.parent / ('falha_%s.png' % q)))
                        pg.close()
        nav.close()
    print('terminado; falhas:', falhas)
