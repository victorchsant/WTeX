"""tempo de compilação por tamanho do texto, no servidor de teste (8847); documentos inventados"""
import json, random, time, urllib.request

def gera(secoes, comEqs=True):
    r = random.Random(3)
    L = [r'\documentclass[11pt]{article}', r'\usepackage{amsmath,amssymb,amsthm}', r'\usepackage[utf8]{inputenc}', r'\newtheorem{teo}{Teorema}', r'\begin{document}', r'\title{Documento grande}\author{A}\date{}\maketitle', r'\tableofcontents']
    for s in range(secoes):
        L.append(r'\section{Seção %d}\label{s%d}' % (s, s))
        for p in range(6):
            L.append('Parágrafo %d.%d com texto corrido, referência à Seção~\\ref{s%d} e fórmula $f_{%d}(x)=\\int_0^1 x^{%d}\\,dx=\\frac{1}{%d}$.' % (s, p, r.randrange(secoes), s, p, p + 1))
        if comEqs:
            L.append(r'\begin{teo}\label{t%d} Para todo $n\in\mathbb{N}$, $\sum_{k=1}^{n} k = \frac{n(n+1)}{2}$. \end{teo}' % s)
            L.append(r'\begin{align} a_{%d} &= \sum_{k=0}^{%d} \binom{%d}{k} x^k, \\ b_{%d} &= \prod_{j=1}^{%d} (1+j^{-2}). \end{align}' % (s, s % 9 + 2, s % 9 + 2, s, s % 7 + 2))
    L.append(r'\end{document}')
    return '\n'.join(L)

def compila(texto, caminho=''):
    t0 = time.time()
    req = urllib.request.Request('http://127.0.0.1:8847/api/compilar', data=json.dumps({'texto': texto, 'caminho': caminho}).encode('utf-8'), headers={'Content-Type': 'application/json'})
    r = json.loads(urllib.request.urlopen(req, timeout=590).read().decode('utf-8'))
    return time.time() - t0, r

if __name__ == '__main__':
    for n in (5, 50, 250, 800):
        t = gera(n)
        a, r = compila(t)
        b, r2 = compila(t)
        print(f'{n:4d} seções · {t.count(chr(10)) + 1:6d} linhas · {len(t) // 1024:5d} KB · 1ª {a:6.1f} s · 2ª {b:6.1f} s · páginas {r.get("paginas")} · ok={r.get("ok")}', flush=True)
