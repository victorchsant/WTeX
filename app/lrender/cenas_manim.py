"""Cenas Manim prontas do Editor de Vídeo. Os valores escolhidos na tela chegam em LR_CENA (JSON); o formato e a cor de
fundo são os do projeto. Cada classe é uma cena completa do Manim: dá para copiar e adaptar."""
import json
import math
import os

from manim import *

P = json.loads(os.environ.get('LR_CENA') or '{}')

# quadro com o mesmo formato do vídeo (em retrato, 8 unidades de largura)
_prop = config.pixel_width / config.pixel_height
if _prop >= 1:
    config.frame_height, config.frame_width = 8.0, 8.0 * _prop
else:
    _larg = 13.6 if P.get('cena') == 'seno' else 8.0          # a cena do seno é deitada: em retrato, afasta a câmera
    config.frame_width, config.frame_height = _larg, _larg / _prop
config.background_color = P.get('fundo') or '#0b0f1a'

AZUL, LARANJA, VERDE = '#4aa3ff', '#ff9a3c', '#3ddc97'
_NOMES = {k: getattr(math, k) for k in dir(math) if not k.startswith('_')}
_NOMES.update(abs=abs, min=min, max=max, sen=math.sin, tg=math.tan, ln=math.log)


def num(chave, padrao):
    try:
        return float(str(P.get(chave, padrao)).replace(',', '.'))
    except ValueError:
        return float(padrao)


def funcao(expr, variaveis):
    codigo = compile(str(expr).replace('^', '**'), 'expressao', 'eval')
    return lambda *v: float(eval(codigo, {'__builtins__': {}}, dict(_NOMES, **dict(zip(variaveis, v)))))


def caber(grupo, larg=0.94, alt=0.94):
    """reduz o desenho se ele não couber no quadro"""
    k = min(1.0, config.frame_width * larg / grupo.width, config.frame_height * alt / grupo.height)
    return grupo.scale(k)


class Pitagoras(Scene):
    """Prova por rearranjo: os mesmos quatro triângulos deixam c² numa posição e a² + b² na outra."""

    def construct(self):
        a, b = abs(num('a', 3)) or 3.0, abs(num('b', 4)) or 4.0
        L = a + b
        k = min(5.2 / L, config.frame_width * 0.8 / L)
        O = np.array([-L * k / 2, -L * k / 2 - 0.5, 0])
        pt = lambda x, y: O + np.array([x * k, y * k, 0])
        quadro = Polygon(pt(0, 0), pt(L, 0), pt(L, L), pt(0, L), color=WHITE)
        tri = lambda *q: Polygon(*[pt(*v) for v in q], color=AZUL, fill_color=AZUL, fill_opacity=0.55, stroke_width=3)
        ts = VGroup(tri((0, 0), (a, 0), (0, b)), tri((L, 0), (L, a), (a, 0)), tri((L, L), (b, L), (L, a)), tri((0, L), (0, b), (b, L)))
        c2 = Polygon(pt(a, 0), pt(L, a), pt(b, L), pt(0, b), color=LARANJA, fill_color=LARANJA, fill_opacity=0.35)
        rot_c = MathTex('c^2', color=LARANJA).scale(1.3).move_to(pt(L / 2, L / 2))
        topo = MathTex('c^2', '=', 'a^2 + b^2').scale(1.3).to_edge(UP, buff=0.4)
        self.play(Create(quadro))
        self.play(LaggedStart(*[FadeIn(t) for t in ts], lag_ratio=0.3), run_time=1.6)
        self.play(FadeIn(c2), Write(rot_c))
        self.play(TransformFromCopy(rot_c, topo[0]))
        self.wait(0.8)
        self.play(FadeOut(c2), FadeOut(rot_c))
        # destino: dois retângulos a×b; sobram os quadrados a² e b²
        # o segundo triângulo fica; os outros só deslizam: (0, a), (-b, 0) e (a, -b)
        self.play(ts[0].animate.shift(pt(0, a) - pt(0, 0)), ts[2].animate.shift(pt(0, 0) - pt(b, 0)), ts[3].animate.shift(pt(a, 0) - pt(0, b)), run_time=2.2)
        qa = Polygon(pt(0, 0), pt(a, 0), pt(a, a), pt(0, a), color=VERDE, fill_color=VERDE, fill_opacity=0.35)
        qb = Polygon(pt(a, a), pt(L, a), pt(L, L), pt(a, L), color=LARANJA, fill_color=LARANJA, fill_opacity=0.35)
        ra = MathTex('a^2', color=VERDE).move_to(qa)
        rb = MathTex('b^2', color=LARANJA).move_to(qb)
        self.play(FadeIn(qa), FadeIn(qb), Write(ra), Write(rb))
        self.play(Write(topo[1]), TransformFromCopy(VGroup(ra, rb), topo[2]))
        self.wait(1.5)


class TransformacaoLinear(Scene):
    """A matriz [[a, b], [c, d]] aplicada ao plano: vetores da base, quadrado unitário e determinante."""

    def construct(self):
        a, b, c, d = num('a', 2), num('b', 1), num('c', 0.5), num('d', 1.5)
        M = [[a, b], [c, d]]
        plano = NumberPlane(x_range=[-12, 12], y_range=[-12, 12], background_line_style={'stroke_color': '#2b3a5c', 'stroke_width': 2})
        fantasma = plano.copy().set_opacity(0.25)
        quad = Polygon(plano.c2p(0, 0), plano.c2p(1, 0), plano.c2p(1, 1), plano.c2p(0, 1), color=LARANJA, fill_color=LARANJA, fill_opacity=0.4)
        i = Vector([1, 0], color=VERDE)
        j = Vector([0, 1], color=AZUL)
        nome = MathTex(r'A=\begin{pmatrix}%g & %g\\ %g & %g\end{pmatrix}' % (a, b, c, d)).to_corner(UL).add_background_rectangle()
        self.add(fantasma)
        self.play(Create(plano), run_time=1.2)
        self.play(FadeIn(quad), GrowArrow(i), GrowArrow(j), Write(nome))
        self.wait(0.5)
        self.play(ApplyMatrix(M, plano), ApplyMatrix(M, quad),
                  Transform(i, Vector([a, c], color=VERDE)), Transform(j, Vector([b, d], color=AZUL)), run_time=3)
        det = MathTex(r'\det A = %g' % round(a * d - b * c, 4), color=LARANJA).to_corner(UR).add_background_rectangle()
        self.play(Write(det))
        self.wait(1.5)


class SenoNoCirculo(Scene):
    """O ponto gira no círculo unitário e a altura dele desenha o seno."""

    def construct(self):
        voltas = max(0.25, min(3.0, num('voltas', 1)))
        r = 1.5
        C = LEFT * 4.2
        x0, larg = -2.1, 7.6
        fim = voltas * TAU
        circulo = Circle(radius=r, color=WHITE).move_to(C)
        eixos = VGroup(Line(C + LEFT * (r + 0.3), C + RIGHT * (r + 0.3)), Line(C + DOWN * (r + 0.3), C + UP * (r + 0.3)),
                       Arrow([x0, 0, 0], [x0 + larg + 0.4, 0, 0], buff=0), Arrow([x0, -r - 0.4, 0], [x0, r + 0.6, 0], buff=0)).set_color('#7d8aa3')
        t = ValueTracker(0)
        ang = t.get_value
        P1 = lambda: C + r * np.array([math.cos(ang()), math.sin(ang()), 0])
        Q = lambda u: np.array([x0 + larg * u / fim, r * math.sin(u), 0])
        ponto = always_redraw(lambda: Dot(P1(), color=LARANJA))
        raio = always_redraw(lambda: Line(C, P1(), color=LARANJA))
        altura = always_redraw(lambda: Line([P1()[0], 0, 0], P1(), color=VERDE, stroke_width=6))
        curva = always_redraw(lambda: ParametricFunction(Q, t_range=[0, max(ang(), 0.001), 0.05], color=AZUL, stroke_width=6))
        guia = always_redraw(lambda: DashedLine(P1(), Q(ang()), color='#7d8aa3'))
        ponta = always_redraw(lambda: Dot(Q(ang()), color=AZUL))
        titulo = MathTex(r'y = \sin\theta').to_edge(UP)
        self.play(Create(circulo), Create(eixos), Write(titulo))
        self.add(raio, altura, guia, curva, ponto, ponta)
        self.play(t.animate.set_value(fim), run_time=6 * max(1.0, voltas), rate_func=linear)
        self.wait(1)


class Taylor(Scene):
    """Polinômios de Taylor de sen(x) em 0, um grau de cada vez."""

    def construct(self):
        grau = int(max(1, min(19, num('grau', 9))))
        eixos = Axes(x_range=[-9, 9, 2], y_range=[-3, 3, 1], x_length=config.frame_width * 0.92, y_length=config.frame_width * 0.92 * 6 / 18, tips=False, axis_config={'color': '#7d8aa3'})
        base = eixos.plot(np.sin, color=WHITE, stroke_width=4)
        self.play(Create(eixos), Create(base))

        def poli(n):
            return lambda x: sum((-1) ** (m // 2) * x ** m / math.factorial(m) for m in range(1, n + 1, 2))

        def grafico(n):
            f = poli(n)
            xs = np.linspace(-9, 9, 1200)
            lim = 0.0          # só o trecho ligado à origem, enquanto cabe no gráfico
            for x in xs[xs >= 0]:
                if abs(f(x)) > 3.0:
                    break
                lim = x
            return eixos.plot(f, x_range=[-lim, lim, 0.02], color=LARANJA, stroke_width=5)

        atual, rotulo = None, None
        for n in range(1, grau + 1, 2):
            g = grafico(n)
            r = MathTex('P_{%d}(x)' % n, color=LARANJA).scale(1.2).to_edge(UP)
            if atual is None:
                self.play(Create(g), Write(r))
                atual, rotulo = g, r
            else:
                self.play(Transform(atual, g), Transform(rotulo, r), run_time=0.9)
            self.wait(0.4)
        self.wait(1.2)


class Superficie(ThreeDScene):
    """z = f(x, y) com a câmera girando."""

    def construct(self):
        f = funcao(P.get('f') or 'sin(x)*cos(y)', ('x', 'y'))
        lim = abs(num('lim', 3)) or 3.0
        k = 3.0 / lim
        eixos = ThreeDAxes(x_range=[-lim, lim, 1], y_range=[-lim, lim, 1], z_range=[-lim, lim, 1], x_length=6, y_length=6, z_length=6, axis_config={'color': '#c9d4ee'})
        sup = Surface(lambda u, v: eixos.c2p(u, v, max(-lim, min(lim, f(u, v)))), u_range=[-lim, lim], v_range=[-lim, lim], resolution=(20, 20), fill_opacity=0.9, stroke_width=0.5)
        sup.set_fill_by_value(axes=eixos, colorscale=[(BLUE_E, -lim / 2), (ManimColor(AZUL), 0), (ManimColor(LARANJA), lim / 2)], axis=2)
        self.set_camera_orientation(phi=68 * DEGREES, theta=-45 * DEGREES, zoom=0.85 if config.frame_width > config.frame_height else 0.6)
        self.play(Create(eixos))
        self.play(Create(sup), run_time=2.5)
        self.begin_ambient_camera_rotation(rate=0.35)
        self.wait(max(2.0, num('giro', 4)))


class SolidoDeRevolucao(ThreeDScene):
    """A região sob y = f(x) girando em torno do eixo x."""

    def construct(self):
        f = funcao(P.get('f') or '0.4*x*x/4+0.5', ('x',))
        a, b = num('x0', 0), num('x1', 4)
        if b <= a:
            a, b = 0.0, 4.0
        alto = max(abs(f(a + (b - a) * i / 100)) for i in range(101)) or 1.0
        lim = math.ceil(alto)
        eixos = ThreeDAxes(x_range=[a, b + 0.5, 1], y_range=[-lim, lim, 1], z_range=[-lim, lim, 1], x_length=7, y_length=2 * lim * min(1.0, 5 / (2 * lim)) if lim else 4,
                           z_length=2 * lim * min(1.0, 5 / (2 * lim)) if lim else 4, axis_config={'color': '#c9d4ee'})
        curva = ParametricFunction(lambda x: eixos.c2p(x, 0, f(x)), t_range=[a, b], color=LARANJA, stroke_width=6)
        self.set_camera_orientation(phi=90 * DEGREES, theta=-90 * DEGREES, zoom=0.9 if config.frame_width > config.frame_height else 0.6)
        centro = eixos.c2p((a + b) / 2, 0, 0)
        self.move_camera(frame_center=centro, run_time=0.1)
        self.play(Create(eixos), Create(curva), run_time=1.8)
        # a casca é feita de fatias prontas que vão aparecendo: recalcular a superfície a cada quadro deixava a cena muito lenta
        n = 24
        fatias = VGroup()
        for k in range(n):
            fatia = Surface(lambda x, u: eixos.c2p(x, f(x) * math.sin(u), f(x) * math.cos(u)), u_range=[a, b], v_range=[TAU * k / n, TAU * (k + 1) / n], resolution=(12, 1), fill_opacity=0.65, stroke_width=0.4)
            fatia.set_fill(ManimColor(AZUL), opacity=0.65)
            fatias.add(fatia)
        self.move_camera(phi=72 * DEGREES, theta=-62 * DEGREES, run_time=1.5)
        self.play(LaggedStart(*[FadeIn(s) for s in fatias], lag_ratio=0.6), run_time=3.5)
        self.begin_ambient_camera_rotation(rate=0.25)
        self.wait(2.5)


CENAS = {'pitagoras': 'Pitagoras', 'linear': 'TransformacaoLinear', 'seno': 'SenoNoCirculo', 'taylor': 'Taylor', 'superficie': 'Superficie', 'revolucao': 'SolidoDeRevolucao'}
