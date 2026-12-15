# -*- coding: utf-8 -*-
"""Gera o código Manim equivalente a cada elemento matemático da linha do tempo.
Cada clipe vira uma cena `Clip_<id>` (fundo transparente, posição/escala já aplicadas); a composição final é feita
pelo ffmpeg (lrender/compor.py). O elemento é uma função do tempo: mesma temporização do modo HTML (elementos.js)."""

import hashlib
import json
import math

from . import projeto

# calibração: tamanho em px de CSS (usado no HTML) -> font_size / stroke_width do Manim
K_MATH = 0.703          # medido em 26/11/2026 contra o modo HTML (com 0,60 as fórmulas saíam com 85% do tamanho)
K_TEXTO = 0.552         # elemento "Texto" (com 0,60 saía com 109%)
K_TEXT = 0.60
FONTES_TEXTO = ('Segoe UI', 'Arial', 'Verdana', 'Georgia', 'Times New Roman', 'Cambria', 'Consolas', 'Segoe Print', 'Bahnschrift')          # as mesmas de web/lrender/elementos.js
PESOS_TEXTO = {'seminegrito': 'SEMIBOLD', 'normal': 'NORMAL', 'negrito': 'BOLD'}
VERSAO = 8  # muda o hash do cache quando o gerador muda

CABECALHO = '''# -*- coding: utf-8 -*-
# Gerado pelo LRender — não edite aqui: edite a linha do tempo.
import math
import os
import re
from manim import *
from manim.animation.animation import prepare_animation
import numpy as np

_NS = {k: getattr(math, k) for k in dir(math) if not k.startswith("_")}
_NS.update(ln=math.log, sen=math.sin, tg=math.tan, abs=abs, E=math.e, PI=math.pi)


def _fx(expr):
    """'sin(x)*x^2' -> função de x (NaN fora do domínio)."""
    code = compile(re.sub(r"\\^", "**", expr), "<f>", "eval")

    def f(x):
        try:
            return float(eval(code, {"__builtins__": {}}, dict(_NS, x=x)))
        except Exception:
            return float("nan")
    return f


def _seguro(f, lo, hi):
    """Limita a função à janela do gráfico (evita saltos enormes e NaN)."""
    span = hi - lo

    def g(x):
        y = f(x)
        if not math.isfinite(y):
            y = hi + span
        return max(lo - span, min(hi + span, y))
    return g


def _suave(t):
    """a mesma curva de aceleração do modo HTML (LR.ease): sem isto, no mesmo instante o ponto, o número ou o ângulo ficam em outro lugar"""
    t = min(max(t, 0.0), 1.0)
    return t * t * (3 - 2 * t)


def _texto(s, font_size, **kw):
    """Text desenhado grande e reduzido: em corpo pequeno o Pango afasta as letras ("1 0" no lugar de "10")"""
    return Text(s, font_size=96, **kw).scale(font_size / 96)


def _curva(ax, f, xmin, xmax, ymin, ymax, n=900, **estilo):
    """a curva recortada na janela do gráfico, como no modo HTML: o que sai por cima ou por baixo não é desenhado"""
    trechos, atual, ant = [], [], None
    if xmax - xmin < 1e-9:
        return VGroup()
    for i in range(n + 1):
        x = xmin + (xmax - xmin) * i / n
        y = f(x)
        if not math.isfinite(y):
            if len(atual) > 1:
                trechos.append(atual)
            atual, ant = [], None
            continue
        dentro = ymin <= y <= ymax
        if ant is not None and ((ant[1] > ymax and y < ymin) or (ant[1] < ymin and y > ymax)):          # assíntota
            ant = None
        if ant is not None:
            x0, y0, dentro0 = ant
            if dentro != dentro0:          # ponto exato em que a curva cruza a borda
                borda = ymax if max(y, y0) > ymax else ymin
                xc = x0 + (x - x0) * ((borda - y0) / (y - y0) if y != y0 else 0)
                if dentro:
                    atual = [(xc, borda)]
                else:
                    atual.append((xc, borda))
                    if len(atual) > 1:
                        trechos.append(atual)
                    atual = []
        if dentro:
            atual.append((x, y))
        ant = (x, y, dentro)
    if len(atual) > 1:
        trechos.append(atual)
    return VGroup(*[VMobject(**estilo).set_points_as_corners([ax.c2p(a, b) for a, b in tr]) for tr in trechos])


def _corta_segmento(p, q, xmin, xmax, ymin, ymax):
    """o pedaço do segmento p-q que fica dentro da janela (ou None)"""
    t0, t1 = 0.0, 1.0
    dx, dy = q[0] - p[0], q[1] - p[1]
    for a, b in ((-dx, p[0] - xmin), (dx, xmax - p[0]), (-dy, p[1] - ymin), (dy, ymax - p[1])):
        if abs(a) < 1e-12:
            if b < 0:
                return None
            continue
        r = b / a
        if a < 0:
            t0 = max(t0, r)
        else:
            t1 = min(t1, r)
        if t0 >= t1:
            return None
    return (p[0] + dx * t0, p[1] + dy * t0), (p[0] + dx * t1, p[1] + dy * t1)


def _tangente(ax, x, y, m, meio, janela, **estilo):
    s = _corta_segmento((x - meio, y - m * meio), (x + meio, y + m * meio), *janela)
    return VMobject() if s is None else Line(ax.c2p(*s[0]), ax.c2p(*s[1]), **estilo)


def _ponto(ax, x, y, janela, **estilo):
    d = Dot(ax.c2p(x, min(max(y, janela[2]), janela[3])), **estilo)
    return d if janela[2] - 1e-9 <= y <= janela[3] + 1e-9 else d.set_opacity(0)          # fora da janela: some, como no HTML


def _lin(a, b, **kw):
    return VMobject() if np.linalg.norm(np.array(b) - np.array(a)) < 1e-6 else Line(a, b, **kw)


def _trac(a, b, **kw):
    return VMobject() if np.linalg.norm(np.array(b) - np.array(a)) < 1e-6 else DashedLine(a, b, dash_length=0.08, **kw)


def _marcas(ax, xmin, xmax, ymin, ymax, passo, fs, lw):
    g = VGroup()
    cor = "#7d8aa3"
    y0, x0 = min(max(0, ymin), ymax), min(max(0, xmin), xmax)
    v = math.ceil(xmin / passo - 1e-9) * passo
    while v <= xmax + 1e-9:
        if abs(v) > 1e-9:
            p = ax.c2p(v, y0)
            g.add(Line(p + DOWN * 0.04, p + UP * 0.04, color=cor, stroke_width=lw))
            g.add(_texto(str(round(v, 2)).rstrip("0").rstrip(".") if v != int(v) else str(int(v)), fs, color=cor).next_to(p, DOWN, buff=0.1))
        v += passo
    v = math.ceil(ymin / passo - 1e-9) * passo
    while v <= ymax + 1e-9:
        if abs(v) > 1e-9:
            p = ax.c2p(x0, v)
            g.add(Line(p + LEFT * 0.04, p + RIGHT * 0.04, color=cor, stroke_width=lw))
            g.add(_texto(str(round(v, 2)).rstrip("0").rstrip(".") if v != int(v) else str(int(v)), fs, color=cor).next_to(p, LEFT, buff=0.1))
        v += passo
    return g


def _soma(f, a, b, n, metodo):
    dx = (b - a) / n
    s = 0.0
    for i in range(n):
        xe = a + i * dx
        xs = xe + dx if metodo == "dir" else xe + dx / 2 if metodo == "meio" else xe
        y = f(xs)
        if math.isfinite(y):
            s += y * dx
    return s


class _Parou(Exception):
    pass


class Base(Scene):
    # MODO "UM QUADRO SÓ": com a variável LR_QUADRO (instante do projeto, em segundos) a cena é montada exatamente como estaria
    # naquele instante, com self.add, sem gerar nenhum vídeo; `manim render -s` salva essa imagem.
    INI = 0.0

    def construct(self):
        try:
            self.corpo()
        except _Parou:
            pass

    def iniciar(self):
        self.t = 0.0
        v = os.environ.get('LR_QUADRO')
        self.alvo = None if v is None else max(0.0, float(v) - self.INI)

    def _parar(self):
        self.update_mobjects(0)          # atualiza o que depende de outras peças (always_redraw)
        raise _Parou()

    def tocar(self, *anims, rt=1.0, **kw):
        if all(type(a).__name__ not in ('Write', 'AddTextLetterByLetter') for a in anims):
            kw.setdefault('rate_func', _suave)
        if self.alvo is None:
            self.play(*anims, run_time=rt, **kw)
            self.t += rt
            return
        if self.alvo <= self.t + 1e-9:          # a animação ainda não começou
            self._parar()
        alfa = min(1.0, (self.alvo - self.t) / rt)
        prontas = [prepare_animation(a) for a in anims]
        for a in prontas:
            a.run_time = rt
            if 'rate_func' in kw:
                a.rate_func = kw['rate_func']
            a._setup_scene(self)
            a.begin()
        self.add_mobjects_from_animations(prontas)
        for a in prontas:
            a.interpolate(alfa)
        if alfa < 1.0:
            self._parar()
        for a in prontas:
            a.finish()
            a.clean_up_from_scene(self)
        self.t += rt

    def esperar_ate(self, T):
        if self.alvo is not None and T >= self.alvo - 1e-9:
            self.t = self.alvo
            self._parar()
        r = T - self.t
        if r > 1.0 / 60:
            if self.alvo is None:
                self.wait(r)
            self.t = T

'''

SUPORTADOS = ("formula", "texto", "passos", "transformar", "contador", "curva", "ponto", "tangente", "riemann", "circulo")


def _px(c, proj):
    return proj.get("altura_projeto", proj["altura"]) / 8.0


def _esp(c, proj, px):
    """stroke_width do Manim equivalente a `px` pixels do HTML"""
    return round(px * 100.0 / _px(c, proj) * c["escala"], 3)


def _pos(c, proj):
    u = _px(c, proj)
    return f"[{c['x'] / u:.4f}, {-c['y'] / u:.4f}, 0]"


def _passo(larg, xs):
    unit = larg / xs
    for s in (0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50):
        if s * unit >= 46:
            return s
    return 100


def _prelude_grafico(c, proj, curva=False):
    p, u, esc = c["params"], _px(c, proj), c["escala"]
    xs, ys = p["xmax"] - p["xmin"], p["ymax"] - p["ymin"]
    janela = f"({p['xmin']}, {p['xmax']}, {p['ymin']}, {p['ymax']})"
    com_leitura = c["tipo"] in ("ponto", "tangente", "riemann")
    # no HTML é a COLUNA (rótulo + gráfico + leitura) que fica centrada; daqui sai quanto o meio dos eixos fica abaixo do ponto (x, y)
    desce = ((47 if p.get("rotulo") else 0) - (44 if com_leitura else 0)) / 2.0
    L = [
        f"XL = {p['larg'] / u:.4f}",
        f"YL = XL * {ys} / {xs}",
        f"F = _fx({p['f']!r})",
        f"JAN = {janela}",
        f"ax = Axes(x_range=[{p['xmin']}, {p['xmax']}, 1], y_range=[{p['ymin']}, {p['ymax']}, 1], x_length=XL, y_length=YL, tips=False, "
        f"axis_config=dict(color='#7d8aa3', stroke_width={_esp(dict(c, escala=1), proj, 2.5)}, include_ticks=False))",
        f"marcas = _marcas(ax, {p['xmin']}, {p['xmax']}, {p['ymin']}, {p['ymax']}, {_passo(p['larg'], xs)}, {K_TEXT * 15:.1f}, {_esp(dict(c, escala=1), proj, 2)})",
        "base = VGroup(ax, marcas)",
    ]
    if p.get("rotulo"):
        L += [f"rot = MathTex({chr(92) + 'textstyle ' + p['rotulo']!r}, font_size={K_MATH * 34:.1f}, color={p['cor']!r}).next_to(ax, UP, buff={38 / u:.4f})", "base.add(rot)"]
    L += [f"base.scale({esc})",
          f"base.shift(np.array({_pos(c, proj)}) + DOWN * {desce * esc / u:.4f} - ax.get_center())",
          "self.add(base)"]
    if curva:
        L += [f"curva = _curva(ax, F, *JAN, color={p['cor']!r}, stroke_width={_esp(c, proj, 6)})"]
    return L


def _leitura(esc, expr_fmt):
    """Linha de texto monoespaçado abaixo do gráfico, atualizada a cada quadro."""
    return [f"lei = always_redraw(lambda: _texto({expr_fmt}, {K_TEXT * 26:.1f}, font='Consolas', weight=BOLD, color='#cfd8ea').next_to(ax, DOWN, buff=0.3))",
            "self.add(lei)"]


def corpo(c, proj):
    t, p, dur, esc, u = c["tipo"], c["params"], c["dur"], c["escala"], _px(c, proj)
    pos = _pos(c, proj)
    L = ["self.iniciar()"]
    if t == "formula":
        L += [f"m = MathTex({p['latex']!r}, font_size={K_MATH * p['tam']:.1f}, color={p['cor']!r})", f"m.scale({esc}).move_to({pos})"]
        ta = min(1.2, 0.4 * dur)
        L += {"aparecer": [f"self.tocar(FadeIn(m), rt={ta:.3f})"], "escrever": [f"self.tocar(Write(m), rt={ta * 1.5:.3f})"]}.get(p["anim"], ["self.add(m)"])
    elif t == "texto":
        fonte = p.get('fonte') if p.get('fonte') in FONTES_TEXTO else 'Segoe UI'
        peso = PESOS_TEXTO.get(p.get('peso'), 'SEMIBOLD')
        L += [f"m = _texto({p['texto']!r}, {K_TEXTO * p['tam']:.1f}, font={fonte!r}, weight={peso}, color={p['cor']!r})",
              f"if m.width > {p['larg'] / u:.3f}: m.scale_to_fit_width({p['larg'] / u:.3f})",
              f"m.scale({esc}).move_to({pos})"]
        if p["anim"] == "maquina":
            rt = min(2.5, 0.6 * dur)
            L += [f"self.tocar(AddTextLetterByLetter(m, time_per_char={rt / max(1, len(p['texto'])):.4f}, run_time={rt:.3f}), rt={rt:.3f})"]
        elif p["anim"] == "aparecer":
            L += [f"self.tocar(FadeIn(m), rt={min(1, 0.4 * dur):.3f})"]
        else:
            L += ["self.add(m)"]
    elif t == "passos":
        ls = [s for s in str(p["linhas"]).split("\n") if s.strip()]
        L += [f"ms = [MathTex(l, font_size={K_MATH * p['tam']:.1f}, color={p['cor']!r}) for l in {ls!r}]",
              f"VGroup(*ms).arrange(DOWN, buff=0.28).scale({esc}).move_to({pos})",
              f"n = len(ms); janela = {0.85 * dur:.4f}; prev = None",
              "for i, m in enumerate(ms):",
              "    self.esperar_ate(i / n * janela)",
              f"    anims = [FadeIn(m.set_color({p['destaque']!r}), shift=UP * 0.2)]",
              f"    if prev is not None: anims.append(prev.animate.set_color({p['cor']!r}))",
              "    self.tocar(*anims, rt=0.5); prev = m"]
    elif t == "transformar":
        L += [f"A = MathTex({p['a']!r}, font_size={K_MATH * p['tam']:.1f}, color={p['cor']!r}).scale({esc}).move_to({pos})",
              f"B = MathTex({p['b']!r}, font_size={K_MATH * p['tam']:.1f}, color={p['cor']!r}).scale({esc}).move_to({pos})",
              f"self.tocar(FadeIn(A), rt={min(1, 0.3 * dur):.3f})",
              f"self.esperar_ate({0.3 * dur:.3f})",
              f"rt = {0.6 * min(dur, 3):.3f}",
              "try:", "    self.tocar(TransformMatchingTex(A, B), rt=rt)", "except Exception:", "    self.tocar(ReplacementTransform(A, B), rt=rt)"]
    elif t == "contador":
        L += [f"pre = MathTex({p['prefixo']!r}, font_size={K_MATH * p['tam']:.1f}, color={p['cor']!r})",
              f"dec = DecimalNumber({p['de']}, num_decimal_places={int(p['casas'])}, font_size={K_MATH * p['tam']:.1f}, color={p['cor']!r})",
              # como no HTML: o lugar do número já fica reservado (5 dígitos), para o conjunto ficar centrado e não "andar" enquanto o número cresce
              f"vaga = MathTex('00000', font_size={K_MATH * p['tam']:.1f}).scale(1.1)",
              f"VGroup(pre, vaga).arrange(RIGHT, buff=0.45).scale({esc}).move_to({pos})",
              f"dec.scale({esc}).next_to(pre, RIGHT, buff={0.45 * esc:.3f})",
              f"dec.add_updater(lambda d: d.next_to(pre, RIGHT, buff={0.45 * esc:.3f}))",
              "self.add(pre, dec)",
              f"self.esperar_ate({0.05 * dur:.3f})",
              f"self.tocar(ChangeDecimalToValue(dec, {p['ate']}), rt={0.85 * dur:.3f}, rate_func=_suave)"]
    elif t == "curva":
        L += _prelude_grafico(c, proj)
        L += ["P = ValueTracker(0.0)",
              f"traco = always_redraw(lambda: _curva(ax, F, {p['xmin']}, {p['xmin']} + ({p['xmax']} - {p['xmin']}) * P.get_value(), JAN[2], JAN[3], color={p['cor']!r}, stroke_width={_esp(c, proj, 6)}))",
              "self.add(traco)",
              f"self.esperar_ate({0.05 * dur:.3f})", f"self.tocar(P.animate.set_value(1.0), rt={0.7 * dur:.3f}, rate_func=_suave)"]
    elif t == "ponto":
        L += _prelude_grafico(c, proj, curva=True)
        y0, x0 = min(max(0, p["ymin"]), p["ymax"]), min(max(0, p["xmin"]), p["xmax"])
        dest = p["destaque"]
        L += ["self.add(curva)", f"T = ValueTracker({p['a']})", f"G = _seguro(F, {p['ymin']}, {p['ymax']})",
              f"G = (lambda g: lambda x: min(max(g(x), {p['ymin']}), {p['ymax']}))(G)",
              f"dot = always_redraw(lambda: _ponto(ax, T.get_value(), F(T.get_value()), JAN, radius={13 / u * esc:.4f}, color={dest!r}))",
              f"gv = always_redraw(lambda: _trac(ax.c2p(T.get_value(), {y0}), ax.c2p(T.get_value(), G(T.get_value())), color={dest!r}, stroke_width={_esp(c, proj, 2.5)}))",
              f"gh = always_redraw(lambda: _trac(ax.c2p({x0}, G(T.get_value())), ax.c2p(T.get_value(), G(T.get_value())), color={dest!r}, stroke_width={_esp(c, proj, 2.5)}))",
              "self.add(gv, gh, dot)"]
        L += _leitura(esc, '"x = %.2f     f(x) = %.2f" % (T.get_value(), G(T.get_value()))')
        L += [f"self.esperar_ate({0.08 * dur:.3f})", f"self.tocar(T.animate.set_value({p['b']}), rt={0.84 * dur:.3f}, rate_func=_suave)"]
    elif t == "tangente":
        L += _prelude_grafico(c, proj, curva=True)
        L += ["self.add(curva)", f"T = ValueTracker({p['a']})", f"LL = {(p['xmax'] - p['xmin']) * 0.16:.4f}",
              "def _m(x):", "    h = 1e-4", "    return (F(x + h) - F(x - h)) / (2 * h)",
              "def _tang():",
              "    x = T.get_value(); y = F(x); m = _m(x)",
              "    if not (math.isfinite(y) and math.isfinite(m)): return VMobject()",
              f"    return _tangente(ax, x, y, m, LL, JAN, color={p['destaque']!r}, stroke_width={_esp(c, proj, 5)})",
              "tang = always_redraw(_tang)",
              f"dot = always_redraw(lambda: _ponto(ax, T.get_value(), F(T.get_value()), JAN, radius={12 / u * esc:.4f}, color={p['destaque']!r}))",
              "self.add(tang, dot)"]
        L += _leitura(esc, '"x = %.2f     inclinação = %.2f" % (T.get_value(), _m(T.get_value()))')
        L += [f"self.esperar_ate({0.06 * dur:.3f})", f"self.tocar(T.animate.set_value({p['b']}), rt={0.88 * dur:.3f}, rate_func=_suave)"]
    elif t == "riemann":
        L += _prelude_grafico(c, proj, curva=True)
        ns = [int(float(s)) for s in str(p["niveis"]).replace(",", " ").split() if float(s) > 0] or [8]
        it = {"dir": "right", "meio": "center"}.get(p["metodo"], "left")
        L += ["self.add(curva)", "prev = None", f"ns = {ns!r}", f"passo = {0.92 * dur:.4f} / len(ns)",
              f"alta = ax.plot((lambda g: lambda x: min(max(g(x), {p['ymin']}), {p['ymax']}))(_seguro(F, {p['ymin']}, {p['ymax']})), x_range=[{p['a']} - 1e-6, {p['b']} + 1e-6], use_smoothing=False)",
              "for i, n in enumerate(ns):",
              f"    self.esperar_ate({0.04 * dur:.4f} + i * passo)",
              f"    rects = ax.get_riemann_rectangles(alta, x_range=[{p['a']}, {p['b']}], dx=({p['b']} - {p['a']}) / n, input_sample_type={it!r}, "
              f"stroke_width=({_esp(c, proj, 0.6)} if n > 40 else {_esp(c, proj, 2)}), stroke_color={p['destaque']!r}, fill_opacity=0.38, color={p['destaque']!r}, blend=False)",
              f"    rects.set_fill({p['destaque']!r}, opacity=0.38).set_stroke({p['destaque']!r}, opacity=1)",
              f"    soma = _soma(F, {p['a']}, {p['b']}, n, {p['metodo']!r})",
              f"    txt = _texto('n = %d     soma = %.4f' % (n, soma), {K_TEXT * 26:.1f}, font='Consolas', weight=BOLD, color='#cfd8ea').next_to(ax, DOWN, buff=0.3)",
              "    if prev is not None: self.remove(*prev)",
              "    self.add(rects, txt); self.bring_to_front(curva); prev = (rects, txt)"]
    elif t == "circulo":
        R = p["raio"] / u
        L += [f"R = {R:.4f}",
              f"ejes = VGroup(Line(LEFT * (R + 0.2), RIGHT * (R + 0.2), color='#7d8aa3', stroke_width={_esp(c, proj, 2.5)}), Line(DOWN * (R + 0.2), UP * (R + 0.2), color='#7d8aa3', stroke_width={_esp(c, proj, 2.5)}))",
              f"circ = Circle(radius=R, color='#e8f0ff', stroke_width={_esp(c, proj, 3)}, stroke_opacity=0.8)",
              f"base = VGroup(ejes, circ).scale({esc}).move_to(np.array({pos}) + UP * {22 * esc / u:.4f})",
              "O = circ.get_center(); Rr = R * " + str(esc), "self.add(base)",
              "TH = ValueTracker(0.0)",
              "def _pt(th): return O + Rr * np.array([math.cos(th), math.sin(th), 0.0])",
              "def _pc(th): return O + Rr * np.array([math.cos(th), 0.0, 0.0])",
              "radio = always_redraw(lambda: _lin(O, _pt(TH.get_value()), color='#e8f0ff', stroke_width=%.3f))" % _esp(c, proj, 5),
              f"cosl = always_redraw(lambda: _lin(O, _pc(TH.get_value()), color={p['cor']!r}, stroke_width={_esp(c, proj, 7)}))",
              f"senl = always_redraw(lambda: _lin(_pc(TH.get_value()), _pt(TH.get_value()), color={p['destaque']!r}, stroke_width={_esp(c, proj, 7)}))",
              "dot = always_redraw(lambda: Dot(_pt(TH.get_value()), radius=%.4f, color='#e8f0ff'))" % (12 / u * esc),
              "arc = always_redraw(lambda: VMobject() if abs(TH.get_value()) < 1e-3 else Arc(radius=0.22 * Rr, start_angle=0, angle=TH.get_value(), arc_center=O, color='#e8f0ff', stroke_width=%.3f))" % _esp(c, proj, 4),
              "lei = always_redraw(lambda: _texto('θ = %d°   cos θ = %.3f   sen θ = %.3f' % (round(math.degrees(TH.get_value())), math.cos(TH.get_value()), math.sin(TH.get_value())), "
              f"{K_TEXT * 26:.1f}, font='Consolas', weight=BOLD, color='#cfd8ea').next_to(circ, DOWN, buff=0.3))",
              "self.add(radio, cosl, senl, arc, dot, lei)",
              f"self.esperar_ate({0.08 * dur:.3f})",
              f"self.tocar(TH.animate.set_value({math.radians(p['graus']):.6f}), rt={0.82 * dur:.3f}, rate_func=_suave)"]
    else:
        raise ValueError(f"elemento sem versão Manim: {t}")
    L += [f"self.esperar_ate({dur:.3f})"]
    return L


def classe(c, proj):
    corpo_l = corpo(c, proj)
    return f"class Clip_{c['id']}(Base):\n    INI = {float(c['ini']):.4f}\n\n    def corpo(self):\n" + "\n".join("        " + l for l in corpo_l) + "\n"


def clipes_manim(proj):
    return [c for c in proj["clipes"] if c.get("tipo") in SUPORTADOS and not projeto.fx_ativo(c) and not projeto.animado(c, proj) and not projeto.so_html(c)]


def hash_clipe(c, proj):
    d = {k: c[k] for k in ("tipo", "dur", "x", "y", "escala", "params")}
    d.update(W=proj["largura"], H=proj["altura"], fps=proj["fps"], v=VERSAO, km=K_MATH, kt=K_TEXT)
    return hashlib.md5(json.dumps(d, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()[:12]


def gerar_script(proj):
    partes = [CABECALHO]
    for c in clipes_manim(proj):
        partes.append(f"# clipe {c['id']}  ({c['tipo']})  início {c['ini']:.2f} s  duração {c['dur']:.2f} s")
        partes.append(classe(c, proj))
    if len(partes) == 1:
        partes.append("# (nenhum elemento matemático na linha do tempo ainda)\n")
    return "\n".join(partes)
