/* WTeX — tabelas de resultados prontos (Ferramentas > Tabelas): derivadas, integrais, limites, séries, identidades, etc.
   Formato de cada categoria: linhas "# Grupo" e "Nome :: LaTeX". Os textos usam String.raw (as barras invertidas valem como estão). */
(function (G) {
  'use strict';
  const CATS = [];
  const cat = (id, nome, icone, texto) => {
    const grupos = []; let g = null;
    texto.split('\n').forEach(l => {
      l = l.trim(); if (!l) return;
      if (l.startsWith('# ')) { g = { nome: l.slice(2), itens: [] }; grupos.push(g); return; }
      const i = l.indexOf(' :: '); if (i < 0 || !g) return;
      g.itens.push([l.slice(0, i).trim(), l.slice(i + 4).trim()]);
    });
    CATS.push({ id, nome, icone, grupos });
  };

  cat('der', 'Derivadas', '∂', String.raw`
# Regras
Constante :: \frac{d}{dx}(c) = 0
Constante multiplicando :: (c\,f)' = c\,f'
Soma e diferença :: (f \pm g)' = f' \pm g'
Produto :: (f\,g)' = f'\,g + f\,g'
Quociente :: \left(\frac{f}{g}\right)' = \frac{f'\,g - f\,g'}{g^{2}}
Regra da cadeia :: \bigl(f(g(x))\bigr)' = f'(g(x))\,g'(x)
Potência de função :: \bigl(f^{n}\bigr)' = n\,f^{\,n-1}\,f'
Função com expoente variável :: \bigl(f^{g}\bigr)' = f^{g}\left(g'\ln f + g\,\frac{f'}{f}\right)
Derivada da inversa :: \bigl(f^{-1}\bigr)'(y) = \frac{1}{f'(x)},\quad y = f(x)
Regra de Leibniz (derivada de ordem n) :: (f\,g)^{(n)} = \sum_{k=0}^{n}\binom{n}{k} f^{(k)}\,g^{(n-k)}
# Potências, exponenciais e logaritmos
Potência :: \frac{d}{dx}x^{n} = n\,x^{n-1}
Raiz quadrada :: \frac{d}{dx}\sqrt{x} = \frac{1}{2\sqrt{x}}
Inverso :: \frac{d}{dx}\frac{1}{x} = -\frac{1}{x^{2}}
Exponencial natural :: \frac{d}{dx}e^{x} = e^{x}
Exponencial de base a :: \frac{d}{dx}a^{x} = a^{x}\ln a
Logaritmo natural :: \frac{d}{dx}\ln x = \frac{1}{x}
Logaritmo de base a :: \frac{d}{dx}\log_a x = \frac{1}{x\ln a}
Módulo :: \frac{d}{dx}|x| = \frac{x}{|x|} = \operatorname{sgn}(x),\quad x \ne 0
x elevado a x :: \frac{d}{dx}x^{x} = x^{x}\,(\ln x + 1)
# Trigonométricas
Seno :: \frac{d}{dx}\sin x = \cos x
Cosseno :: \frac{d}{dx}\cos x = -\sin x
Tangente :: \frac{d}{dx}\tan x = \sec^{2}x
Cotangente :: \frac{d}{dx}\cot x = -\csc^{2}x
Secante :: \frac{d}{dx}\sec x = \sec x\,\tan x
Cossecante :: \frac{d}{dx}\csc x = -\csc x\,\cot x
# Trigonométricas inversas
Arco seno :: \frac{d}{dx}\arcsin x = \frac{1}{\sqrt{1-x^{2}}}
Arco cosseno :: \frac{d}{dx}\arccos x = -\frac{1}{\sqrt{1-x^{2}}}
Arco tangente :: \frac{d}{dx}\arctan x = \frac{1}{1+x^{2}}
Arco cotangente :: \frac{d}{dx}\operatorname{arccot} x = -\frac{1}{1+x^{2}}
Arco secante :: \frac{d}{dx}\operatorname{arcsec} x = \frac{1}{|x|\sqrt{x^{2}-1}}
# Hiperbólicas
Seno hiperbólico :: \frac{d}{dx}\sinh x = \cosh x
Cosseno hiperbólico :: \frac{d}{dx}\cosh x = \sinh x
Tangente hiperbólica :: \frac{d}{dx}\tanh x = \operatorname{sech}^{2}x
Arco seno hiperbólico :: \frac{d}{dx}\operatorname{arcsinh} x = \frac{1}{\sqrt{x^{2}+1}}
Arco cosseno hiperbólico :: \frac{d}{dx}\operatorname{arccosh} x = \frac{1}{\sqrt{x^{2}-1}},\quad x>1
Arco tangente hiperbólica :: \frac{d}{dx}\operatorname{arctanh} x = \frac{1}{1-x^{2}},\quad |x|<1
`);

  cat('int', 'Integrais indefinidas', '∫', String.raw`
# Básicas (some + C a todas)
Potência (n ≠ −1) :: \int x^{n}\,dx = \frac{x^{n+1}}{n+1}
Inverso :: \int \frac{dx}{x} = \ln|x|
Exponencial natural :: \int e^{x}\,dx = e^{x}
Exponencial de base a :: \int a^{x}\,dx = \frac{a^{x}}{\ln a}
Exponencial com coeficiente :: \int e^{ax}\,dx = \frac{e^{ax}}{a}
Logaritmo natural :: \int \ln x\,dx = x\ln x - x
Logaritmo de base a :: \int \log_a x\,dx = \frac{x\ln x - x}{\ln a}
Linear no denominador :: \int \frac{dx}{ax+b} = \frac{1}{a}\ln|ax+b|
Potência de linear (n ≠ −1) :: \int (ax+b)^{n}\,dx = \frac{(ax+b)^{n+1}}{a\,(n+1)}
# Trigonométricas
Seno :: \int \sin x\,dx = -\cos x
Cosseno :: \int \cos x\,dx = \sin x
Tangente :: \int \tan x\,dx = -\ln|\cos x|
Cotangente :: \int \cot x\,dx = \ln|\sin x|
Secante :: \int \sec x\,dx = \ln|\sec x + \tan x|
Cossecante :: \int \csc x\,dx = -\ln|\csc x + \cot x|
Secante ao quadrado :: \int \sec^{2}x\,dx = \tan x
Cossecante ao quadrado :: \int \csc^{2}x\,dx = -\cot x
Secante vezes tangente :: \int \sec x\tan x\,dx = \sec x
Cossecante vezes cotangente :: \int \csc x\cot x\,dx = -\csc x
Seno ao quadrado :: \int \sin^{2}x\,dx = \frac{x}{2} - \frac{\sin 2x}{4}
Cosseno ao quadrado :: \int \cos^{2}x\,dx = \frac{x}{2} + \frac{\sin 2x}{4}
Tangente ao quadrado :: \int \tan^{2}x\,dx = \tan x - x
Seno ao cubo :: \int \sin^{3}x\,dx = -\cos x + \frac{\cos^{3}x}{3}
Cosseno ao cubo :: \int \cos^{3}x\,dx = \sin x - \frac{\sin^{3}x}{3}
Seno de ax :: \int \sin(ax)\,dx = -\frac{\cos(ax)}{a}
Cosseno de ax :: \int \cos(ax)\,dx = \frac{\sin(ax)}{a}
Fórmula de redução do seno :: \int \sin^{n}x\,dx = -\frac{\sin^{n-1}x\cos x}{n} + \frac{n-1}{n}\int \sin^{n-2}x\,dx
Fórmula de redução do cosseno :: \int \cos^{n}x\,dx = \frac{\cos^{n-1}x\sin x}{n} + \frac{n-1}{n}\int \cos^{n-2}x\,dx
# Hiperbólicas
Seno hiperbólico :: \int \sinh x\,dx = \cosh x
Cosseno hiperbólico :: \int \cosh x\,dx = \sinh x
Tangente hiperbólica :: \int \tanh x\,dx = \ln\cosh x
Secante hiperbólica ao quadrado :: \int \operatorname{sech}^{2}x\,dx = \tanh x
# Racionais
Arco tangente :: \int \frac{dx}{x^{2}+a^{2}} = \frac{1}{a}\arctan\frac{x}{a}
Diferença de quadrados (1) :: \int \frac{dx}{x^{2}-a^{2}} = \frac{1}{2a}\ln\left|\frac{x-a}{x+a}\right|
Diferença de quadrados (2) :: \int \frac{dx}{a^{2}-x^{2}} = \frac{1}{2a}\ln\left|\frac{a+x}{a-x}\right|
x sobre soma de quadrados :: \int \frac{x\,dx}{x^{2}+a^{2}} = \frac{1}{2}\ln(x^{2}+a^{2})
Produto de lineares :: \int \frac{dx}{x(x+a)} = \frac{1}{a}\ln\left|\frac{x}{x+a}\right|
Quadrado do denominador :: \int \frac{dx}{(x^{2}+a^{2})^{2}} = \frac{x}{2a^{2}(x^{2}+a^{2})} + \frac{1}{2a^{3}}\arctan\frac{x}{a}
Derivada logarítmica :: \int \frac{f'(x)}{f(x)}\,dx = \ln|f(x)|
# Com raízes
Arco seno :: \int \frac{dx}{\sqrt{a^{2}-x^{2}}} = \arcsin\frac{x}{a}
Raiz de soma de quadrados :: \int \frac{dx}{\sqrt{x^{2}+a^{2}}} = \ln\left(x+\sqrt{x^{2}+a^{2}}\right)
Raiz de diferença de quadrados :: \int \frac{dx}{\sqrt{x^{2}-a^{2}}} = \ln\left|x+\sqrt{x^{2}-a^{2}}\right|
Raiz: a² − x² :: \int \sqrt{a^{2}-x^{2}}\,dx = \frac{x}{2}\sqrt{a^{2}-x^{2}} + \frac{a^{2}}{2}\arcsin\frac{x}{a}
Raiz: x² + a² :: \int \sqrt{x^{2}+a^{2}}\,dx = \frac{x}{2}\sqrt{x^{2}+a^{2}} + \frac{a^{2}}{2}\ln\left(x+\sqrt{x^{2}+a^{2}}\right)
Raiz: x² − a² :: \int \sqrt{x^{2}-a^{2}}\,dx = \frac{x}{2}\sqrt{x^{2}-a^{2}} - \frac{a^{2}}{2}\ln\left|x+\sqrt{x^{2}-a^{2}}\right|
x sobre raiz :: \int \frac{x\,dx}{\sqrt{x^{2}\pm a^{2}}} = \sqrt{x^{2}\pm a^{2}}
Secante inversa :: \int \frac{dx}{x\sqrt{x^{2}-a^{2}}} = \frac{1}{a}\operatorname{arcsec}\left|\frac{x}{a}\right|
# Funções inversas
Arco seno :: \int \arcsin x\,dx = x\arcsin x + \sqrt{1-x^{2}}
Arco cosseno :: \int \arccos x\,dx = x\arccos x - \sqrt{1-x^{2}}
Arco tangente :: \int \arctan x\,dx = x\arctan x - \frac{1}{2}\ln(1+x^{2})
# Produtos (por partes)
x vezes exponencial :: \int x\,e^{x}\,dx = (x-1)\,e^{x}
x² vezes exponencial :: \int x^{2}e^{x}\,dx = (x^{2}-2x+2)\,e^{x}
x vezes seno :: \int x\sin x\,dx = \sin x - x\cos x
x vezes cosseno :: \int x\cos x\,dx = \cos x + x\sin x
x vezes logaritmo :: \int x\ln x\,dx = \frac{x^{2}}{2}\ln x - \frac{x^{2}}{4}
ln ao quadrado :: \int \ln^{2}x\,dx = x\ln^{2}x - 2x\ln x + 2x
Exponencial vezes seno :: \int e^{ax}\sin bx\,dx = \frac{e^{ax}\,(a\sin bx - b\cos bx)}{a^{2}+b^{2}}
Exponencial vezes cosseno :: \int e^{ax}\cos bx\,dx = \frac{e^{ax}\,(a\cos bx + b\sin bx)}{a^{2}+b^{2}}
1 sobre x ln x :: \int \frac{dx}{x\ln x} = \ln|\ln x|
# Métodos
Integração por partes :: \int u\,dv = u\,v - \int v\,du
Substituição :: \int f\bigl(g(x)\bigr)\,g'(x)\,dx = \int f(u)\,du,\quad u = g(x)
Substituição trigonométrica (a² − x²) :: x = a\sin\theta,\quad \sqrt{a^{2}-x^{2}} = a\cos\theta,\quad dx = a\cos\theta\,d\theta
Substituição trigonométrica (x² + a²) :: x = a\tan\theta,\quad \sqrt{x^{2}+a^{2}} = a\sec\theta,\quad dx = a\sec^{2}\theta\,d\theta
Substituição trigonométrica (x² − a²) :: x = a\sec\theta,\quad \sqrt{x^{2}-a^{2}} = a\tan\theta,\quad dx = a\sec\theta\tan\theta\,d\theta
Substituição de Weierstrass :: t = \tan\frac{x}{2}:\quad \sin x = \frac{2t}{1+t^{2}},\ \ \cos x = \frac{1-t^{2}}{1+t^{2}},\ \ dx = \frac{2\,dt}{1+t^{2}}
Frações parciais (fator linear) :: \frac{P(x)}{(x-a)(x-b)} = \frac{A}{x-a} + \frac{B}{x-b}
Frações parciais (fator repetido) :: \frac{P(x)}{(x-a)^{2}} = \frac{A}{x-a} + \frac{B}{(x-a)^{2}}
Frações parciais (fator quadrático) :: \frac{P(x)}{(x-a)(x^{2}+bx+c)} = \frac{A}{x-a} + \frac{Bx+D}{x^{2}+bx+c}
`);

  cat('indef', 'Integrais definidas e especiais', '∮', String.raw`
# Propriedades
Teorema fundamental do cálculo :: \int_{a}^{b} f(x)\,dx = F(b) - F(a),\quad F' = f
Derivada da integral (Leibniz) :: \frac{d}{dx}\int_{a}^{x} f(t)\,dt = f(x)
Limites variáveis :: \frac{d}{dx}\int_{u(x)}^{v(x)} f(t)\,dt = f(v)\,v' - f(u)\,u'
Função ímpar :: \int_{-a}^{a} f(x)\,dx = 0 \quad (f \text{ ímpar})
Função par :: \int_{-a}^{a} f(x)\,dx = 2\int_{0}^{a} f(x)\,dx \quad (f \text{ par})
Valor médio :: f_{\text{med}} = \frac{1}{b-a}\int_{a}^{b} f(x)\,dx
Desigualdade triangular :: \left|\int_{a}^{b} f\right| \le \int_{a}^{b} |f|
# Notáveis
Gaussiana :: \int_{-\infty}^{\infty} e^{-x^{2}}\,dx = \sqrt{\pi}
Gaussiana com parâmetro :: \int_{-\infty}^{\infty} e^{-a x^{2}}\,dx = \sqrt{\frac{\pi}{a}},\quad a>0
Exponencial decrescente :: \int_{0}^{\infty} e^{-ax}\,dx = \frac{1}{a},\quad a>0
Seno cardinal (Dirichlet) :: \int_{0}^{\infty} \frac{\sin x}{x}\,dx = \frac{\pi}{2}
Seno cardinal ao quadrado :: \int_{0}^{\infty} \frac{\sin^{2}x}{x^{2}}\,dx = \frac{\pi}{2}
Arco tangente :: \int_{0}^{\infty} \frac{dx}{1+x^{2}} = \frac{\pi}{2}
Logaritmo :: \int_{0}^{1} \ln x\,dx = -1
Exponencial por cosseno :: \int_{0}^{\infty} e^{-ax}\cos bx\,dx = \frac{a}{a^{2}+b^{2}}
Exponencial por seno :: \int_{0}^{\infty} e^{-ax}\sin bx\,dx = \frac{b}{a^{2}+b^{2}}
Seno em um período :: \int_{0}^{\pi}\sin x\,dx = 2
Ortogonalidade do seno :: \int_{-\pi}^{\pi}\sin(mx)\sin(nx)\,dx = \pi\,\delta_{mn}\quad (m,n \ge 1)
Ortogonalidade do cosseno :: \int_{-\pi}^{\pi}\cos(mx)\cos(nx)\,dx = \pi\,\delta_{mn}\quad (m,n \ge 1)
Seno × cosseno :: \int_{-\pi}^{\pi}\sin(mx)\cos(nx)\,dx = 0
Integral de Frullani (caso simples) :: \int_{0}^{\infty}\frac{e^{-ax}-e^{-bx}}{x}\,dx = \ln\frac{b}{a},\quad a,b>0
Integral de ln(sen) :: \int_{0}^{\pi/2}\ln(\sin x)\,dx = -\frac{\pi}{2}\ln 2
Dirichlet-Fresnel :: \int_{0}^{\infty}\sin(x^{2})\,dx = \int_{0}^{\infty}\cos(x^{2})\,dx = \frac{1}{2}\sqrt{\frac{\pi}{2}}
Zeta :: \int_{0}^{\infty}\frac{x^{s-1}}{e^{x}-1}\,dx = \Gamma(s)\,\zeta(s),\quad s>1
# Gama e Beta
Definição da função Gama :: \Gamma(s) = \int_{0}^{\infty} t^{s-1}e^{-t}\,dt,\quad s>0
Fatorial :: \Gamma(n+1) = n!
Recorrência :: \Gamma(s+1) = s\,\Gamma(s)
Gama de 1/2 :: \Gamma\!\left(\tfrac{1}{2}\right) = \sqrt{\pi}
Reflexão de Euler :: \Gamma(s)\,\Gamma(1-s) = \frac{\pi}{\sin(\pi s)}
Função Beta :: B(a,b) = \int_{0}^{1} t^{a-1}(1-t)^{b-1}\,dt = \frac{\Gamma(a)\,\Gamma(b)}{\Gamma(a+b)}
Integrais de Wallis :: \int_{0}^{\pi/2}\sin^{n}x\,dx = \int_{0}^{\pi/2}\cos^{n}x\,dx = \frac{\sqrt{\pi}}{2}\,\frac{\Gamma\!\left(\frac{n+1}{2}\right)}{\Gamma\!\left(\frac{n}{2}+1\right)}
Fórmula de Stirling :: n! \sim \sqrt{2\pi n}\left(\frac{n}{e}\right)^{n}
# Aplicações da integral
Área entre curvas :: A = \int_{a}^{b} \bigl(f(x) - g(x)\bigr)\,dx,\quad f \ge g
Volume por discos :: V = \pi\int_{a}^{b} f(x)^{2}\,dx
Volume por arruelas :: V = \pi\int_{a}^{b} \bigl(R(x)^{2} - r(x)^{2}\bigr)\,dx
Volume por cascas cilíndricas :: V = 2\pi\int_{a}^{b} x\,f(x)\,dx
Comprimento de arco :: L = \int_{a}^{b}\sqrt{1 + f'(x)^{2}}\,dx
Comprimento de arco (paramétrico) :: L = \int_{t_0}^{t_1}\sqrt{x'(t)^{2} + y'(t)^{2}}\,dt
Área de superfície de revolução :: S = 2\pi\int_{a}^{b} f(x)\sqrt{1 + f'(x)^{2}}\,dx
Área em coordenadas polares :: A = \frac{1}{2}\int_{\alpha}^{\beta} r(\theta)^{2}\,d\theta
Centro de massa (barra) :: \bar{x} = \frac{\int x\,\rho(x)\,dx}{\int \rho(x)\,dx}
Integral dupla em polares :: \iint_{R} f\,dA = \iint f(r\cos\theta,\ r\sin\theta)\,r\,dr\,d\theta
Integral tripla em esféricas :: \iiint f\,dV = \iiint f\,\rho^{2}\sin\varphi\,d\rho\,d\varphi\,d\theta
Integral tripla em cilíndricas :: \iiint f\,dV = \iiint f\,r\,dr\,d\theta\,dz
Mudança de variáveis (Jacobiano) :: \iint f(x,y)\,dx\,dy = \iint f\bigl(x(u,v),y(u,v)\bigr)\left|\frac{\partial(x,y)}{\partial(u,v)}\right|du\,dv
`);

  cat('lim', 'Limites notáveis', '→', String.raw`
# Trigonométricos
Limite fundamental do seno :: \lim_{x\to 0}\frac{\sin x}{x} = 1
Tangente :: \lim_{x\to 0}\frac{\tan x}{x} = 1
Cosseno :: \lim_{x\to 0}\frac{1-\cos x}{x^{2}} = \frac{1}{2}
Cosseno (ordem 1) :: \lim_{x\to 0}\frac{1-\cos x}{x} = 0
Arco seno :: \lim_{x\to 0}\frac{\arcsin x}{x} = 1
Arco tangente :: \lim_{x\to 0}\frac{\arctan x}{x} = 1
Seno hiperbólico :: \lim_{x\to 0}\frac{\sinh x}{x} = 1
Seno − x :: \lim_{x\to 0}\frac{x-\sin x}{x^{3}} = \frac{1}{6}
Tangente − x :: \lim_{x\to 0}\frac{\tan x - x}{x^{3}} = \frac{1}{3}
# Exponenciais e logaritmos
Número e (inteiro) :: \lim_{n\to\infty}\left(1+\frac{1}{n}\right)^{n} = e
Número e (real) :: \lim_{x\to 0}(1+x)^{1/x} = e
Juros compostos :: \lim_{x\to\infty}\left(1+\frac{a}{x}\right)^{x} = e^{a}
Exponencial :: \lim_{x\to 0}\frac{e^{x}-1}{x} = 1
Exponencial de base a :: \lim_{x\to 0}\frac{a^{x}-1}{x} = \ln a
Logaritmo :: \lim_{x\to 0}\frac{\ln(1+x)}{x} = 1
Binômio :: \lim_{x\to 0}\frac{(1+x)^{a}-1}{x} = a
Exponencial − 1 − x :: \lim_{x\to 0}\frac{e^{x}-1-x}{x^{2}} = \frac{1}{2}
# No infinito (crescimento)
Exponencial vence potência :: \lim_{x\to\infty}\frac{x^{n}}{e^{x}} = 0
Potência vence logaritmo :: \lim_{x\to\infty}\frac{\ln x}{x^{a}} = 0,\quad a>0
Produto x ln x :: \lim_{x\to 0^{+}} x\ln x = 0
Produto x^a ln x :: \lim_{x\to 0^{+}} x^{a}\ln x = 0,\quad a>0
Raiz n-ésima de n :: \lim_{n\to\infty}\sqrt[n]{n} = 1
Raiz n-ésima de a :: \lim_{n\to\infty}\sqrt[n]{a} = 1,\quad a>0
x elevado a 1/x :: \lim_{x\to\infty} x^{1/x} = 1
Potência elevada a x :: \lim_{x\to 0^{+}} x^{x} = 1
Fatorial vs. potência :: \lim_{n\to\infty}\frac{a^{n}}{n!} = 0
Fatorial vs. n^n :: \lim_{n\to\infty}\frac{n!}{n^{n}} = 0
Razão de polinômios :: \lim_{x\to\infty}\frac{a_n x^{n}+\cdots}{b_m x^{m}+\cdots} = \begin{cases} 0 & n<m \\ a_n/b_m & n=m \\ \pm\infty & n>m \end{cases}
Série harmônica (Euler–Mascheroni) :: \lim_{n\to\infty}\left(\sum_{k=1}^{n}\frac{1}{k} - \ln n\right) = \gamma \approx 0{,}5772
Diferença de raízes :: \lim_{x\to\infty}\left(\sqrt{x^{2}+bx}-x\right) = \frac{b}{2}
# Regras
L'Hôpital :: \lim \frac{f}{g} = \lim\frac{f'}{g'}\quad \left(\tfrac{0}{0}\ \text{ou}\ \tfrac{\infty}{\infty}\right)
Teorema do confronto :: g \le f \le h,\ \ \lim g = \lim h = L \ \Rightarrow\ \lim f = L
Limite do produto :: \lim (f\,g) = \lim f\cdot\lim g
Limite do quociente :: \lim\frac{f}{g} = \frac{\lim f}{\lim g},\quad \lim g \ne 0
Formas indeterminadas :: \frac{0}{0},\ \frac{\infty}{\infty},\ 0\cdot\infty,\ \infty-\infty,\ 0^{0},\ 1^{\infty},\ \infty^{0}
Forma 1^∞ :: \lim f^{g} = e^{\lim g\,(f-1)}\quad (f\to 1,\ g\to\infty)
Definição ε–δ :: \forall\varepsilon>0\ \exists\delta>0:\ 0<|x-a|<\delta \Rightarrow |f(x)-L|<\varepsilon
`);

  cat('ser', 'Séries e somatórios', 'Σ', String.raw`
# Somatórios notáveis (finitos)
Constante :: \sum_{k=1}^{n} 1 = n
Soma dos inteiros (Gauss) :: \sum_{k=1}^{n} k = \frac{n(n+1)}{2}
Soma dos quadrados :: \sum_{k=1}^{n} k^{2} = \frac{n(n+1)(2n+1)}{6}
Soma dos cubos :: \sum_{k=1}^{n} k^{3} = \left[\frac{n(n+1)}{2}\right]^{2}
Soma das quartas potências :: \sum_{k=1}^{n} k^{4} = \frac{n(n+1)(2n+1)(3n^{2}+3n-1)}{30}
Soma dos ímpares :: \sum_{k=1}^{n} (2k-1) = n^{2}
Soma dos pares :: \sum_{k=1}^{n} 2k = n(n+1)
Progressão aritmética :: S_n = \frac{n\,(a_1 + a_n)}{2}
Progressão geométrica :: S_n = a_1\,\frac{1-r^{n}}{1-r},\quad r \ne 1
Soma geométrica a partir de 0 :: \sum_{k=0}^{n} r^{k} = \frac{1-r^{n+1}}{1-r}
Soma telescópica :: \sum_{k=1}^{n}\frac{1}{k(k+1)} = 1 - \frac{1}{n+1} = \frac{n}{n+1}
Telescópica (passo 2) :: \sum_{k=1}^{n}\frac{1}{k(k+2)} = \frac{3}{4} - \frac{2n+3}{2(n+1)(n+2)}
Soma de k·r^k :: \sum_{k=0}^{n} k\,r^{k} = \frac{r\bigl(1-(n+1)r^{n}+n\,r^{n+1}\bigr)}{(1-r)^{2}}
Soma de binomiais :: \sum_{k=0}^{n}\binom{n}{k} = 2^{n}
Soma alternada de binomiais :: \sum_{k=0}^{n}(-1)^{k}\binom{n}{k} = 0,\quad n\ge 1
Soma dos quadrados dos binomiais :: \sum_{k=0}^{n}\binom{n}{k}^{2} = \binom{2n}{n}
Binômio de Newton :: (a+b)^{n} = \sum_{k=0}^{n}\binom{n}{k}a^{n-k}b^{k}
Identidade de Pascal :: \binom{n}{k} = \binom{n-1}{k-1} + \binom{n-1}{k}
Números harmônicos :: H_n = \sum_{k=1}^{n}\frac{1}{k}
# Séries infinitas notáveis
Geométrica :: \sum_{k=0}^{\infty} r^{k} = \frac{1}{1-r},\quad |r|<1
Geométrica a partir de a :: \sum_{k=a}^{\infty} c\,r^{k} = \frac{c\,r^{a}}{1-r},\quad |r|<1
Derivada da geométrica :: \sum_{k=1}^{\infty} k\,r^{k-1} = \frac{1}{(1-r)^{2}},\quad |r|<1
Problema de Basileia :: \sum_{k=1}^{\infty}\frac{1}{k^{2}} = \frac{\pi^{2}}{6}
Zeta de 4 :: \sum_{k=1}^{\infty}\frac{1}{k^{4}} = \frac{\pi^{4}}{90}
Zeta de 6 :: \sum_{k=1}^{\infty}\frac{1}{k^{6}} = \frac{\pi^{6}}{945}
Série harmônica alternada :: \sum_{k=1}^{\infty}\frac{(-1)^{k+1}}{k} = \ln 2
Série de Leibniz–Gregory :: \sum_{k=0}^{\infty}\frac{(-1)^{k}}{2k+1} = \frac{\pi}{4}
Número e :: \sum_{k=0}^{\infty}\frac{1}{k!} = e
Ímpares ao quadrado :: \sum_{k=0}^{\infty}\frac{1}{(2k+1)^{2}} = \frac{\pi^{2}}{8}
Telescópica infinita :: \sum_{k=1}^{\infty}\frac{1}{k(k+1)} = 1
Produto de Wallis :: \frac{\pi}{2} = \prod_{n=1}^{\infty}\frac{4n^{2}}{4n^{2}-1}
Produto de Euler (seno) :: \frac{\sin \pi x}{\pi x} = \prod_{n=1}^{\infty}\left(1-\frac{x^{2}}{n^{2}}\right)
# Convergência
Teste do termo geral :: \lim a_k \ne 0 \ \Rightarrow\ \sum a_k \text{ diverge}
Série p :: \sum_{k=1}^{\infty}\frac{1}{k^{p}} \text{ converge} \iff p>1
Série harmônica :: \sum_{k=1}^{\infty}\frac{1}{k} = \infty
Teste da razão :: L = \lim\left|\frac{a_{k+1}}{a_k}\right|:\ \ L<1 \text{ converge},\ \ L>1 \text{ diverge},\ \ L=1 \text{ inconclusivo}
Teste da raiz :: L = \lim\sqrt[k]{|a_k|}:\ \ L<1 \text{ converge},\ \ L>1 \text{ diverge}
Teste da comparação :: 0\le a_k\le b_k:\ \ \sum b_k \text{ converge} \Rightarrow \sum a_k \text{ converge}
Comparação no limite :: \lim\frac{a_k}{b_k} = c \in (0,\infty) \ \Rightarrow\ \sum a_k \text{ e } \sum b_k \text{ têm o mesmo comportamento}
Teste da integral :: f \ge 0 \text{ decrescente}:\ \ \sum f(k) \text{ converge} \iff \int^{\infty} f(x)\,dx \text{ converge}
Teste de Leibniz (alternada) :: b_k \downarrow 0 \ \Rightarrow\ \sum (-1)^{k}b_k \text{ converge}
Convergência absoluta :: \sum |a_k| \text{ converge} \ \Rightarrow\ \sum a_k \text{ converge}
Erro da série alternada :: \left|S - S_n\right| \le b_{n+1}
Raio de convergência (razão) :: R = \lim\left|\frac{a_n}{a_{n+1}}\right|
Raio de convergência (Cauchy–Hadamard) :: \frac{1}{R} = \limsup \sqrt[n]{|a_n|}
`);

  cat('tay', 'Séries de Taylor e Maclaurin', 'T', String.raw`
# Fórmulas gerais
Série de Taylor :: f(x) = \sum_{n=0}^{\infty}\frac{f^{(n)}(a)}{n!}\,(x-a)^{n}
Série de Maclaurin (a = 0) :: f(x) = \sum_{n=0}^{\infty}\frac{f^{(n)}(0)}{n!}\,x^{n}
Resto de Lagrange :: R_n(x) = \frac{f^{(n+1)}(\xi)}{(n+1)!}\,(x-a)^{n+1},\quad \xi \text{ entre } a \text{ e } x
Polinômio de Taylor de grau 2 :: f(x) \approx f(a) + f'(a)(x-a) + \frac{f''(a)}{2}(x-a)^{2}
# Maclaurin das funções elementares
Exponencial :: e^{x} = \sum_{n=0}^{\infty}\frac{x^{n}}{n!} = 1 + x + \frac{x^{2}}{2!} + \frac{x^{3}}{3!} + \cdots \quad (x\in\mathbb{R})
Seno :: \sin x = \sum_{n=0}^{\infty}\frac{(-1)^{n}x^{2n+1}}{(2n+1)!} = x - \frac{x^{3}}{3!} + \frac{x^{5}}{5!} - \cdots
Cosseno :: \cos x = \sum_{n=0}^{\infty}\frac{(-1)^{n}x^{2n}}{(2n)!} = 1 - \frac{x^{2}}{2!} + \frac{x^{4}}{4!} - \cdots
Seno hiperbólico :: \sinh x = \sum_{n=0}^{\infty}\frac{x^{2n+1}}{(2n+1)!} = x + \frac{x^{3}}{3!} + \frac{x^{5}}{5!} + \cdots
Cosseno hiperbólico :: \cosh x = \sum_{n=0}^{\infty}\frac{x^{2n}}{(2n)!} = 1 + \frac{x^{2}}{2!} + \frac{x^{4}}{4!} + \cdots
Geométrica :: \frac{1}{1-x} = \sum_{n=0}^{\infty} x^{n} = 1 + x + x^{2} + \cdots \quad (|x|<1)
Geométrica alternada :: \frac{1}{1+x} = \sum_{n=0}^{\infty}(-1)^{n}x^{n} \quad (|x|<1)
Derivada da geométrica :: \frac{1}{(1-x)^{2}} = \sum_{n=0}^{\infty}(n+1)\,x^{n} \quad (|x|<1)
Logaritmo ln(1+x) :: \ln(1+x) = \sum_{n=1}^{\infty}\frac{(-1)^{n+1}x^{n}}{n} = x - \frac{x^{2}}{2} + \frac{x^{3}}{3} - \cdots \quad (-1<x\le 1)
Logaritmo ln(1−x) :: \ln(1-x) = -\sum_{n=1}^{\infty}\frac{x^{n}}{n} \quad (-1\le x<1)
Binomial :: (1+x)^{\alpha} = \sum_{n=0}^{\infty}\binom{\alpha}{n}x^{n} \quad (|x|<1),\quad \binom{\alpha}{n} = \frac{\alpha(\alpha-1)\cdots(\alpha-n+1)}{n!}
Raiz quadrada :: \sqrt{1+x} = 1 + \frac{x}{2} - \frac{x^{2}}{8} + \frac{x^{3}}{16} - \cdots \quad (|x|\le 1)
Arco tangente :: \arctan x = \sum_{n=0}^{\infty}\frac{(-1)^{n}x^{2n+1}}{2n+1} = x - \frac{x^{3}}{3} + \frac{x^{5}}{5} - \cdots \quad (|x|\le 1)
Arco tangente hiperbólica :: \operatorname{arctanh} x = \sum_{n=0}^{\infty}\frac{x^{2n+1}}{2n+1} \quad (|x|<1)
Arco seno :: \arcsin x = x + \frac{x^{3}}{6} + \frac{3x^{5}}{40} + \frac{5x^{7}}{112} + \cdots \quad (|x|\le 1)
Tangente :: \tan x = x + \frac{x^{3}}{3} + \frac{2x^{5}}{15} + \frac{17x^{7}}{315} + \cdots \quad \left(|x|<\tfrac{\pi}{2}\right)
Secante :: \sec x = 1 + \frac{x^{2}}{2} + \frac{5x^{4}}{24} + \frac{61x^{6}}{720} + \cdots
Gaussiana :: e^{-x^{2}} = \sum_{n=0}^{\infty}\frac{(-1)^{n}x^{2n}}{n!}
Seno cardinal :: \frac{\sin x}{x} = 1 - \frac{x^{2}}{6} + \frac{x^{4}}{120} - \cdots
Exponencial composta :: e^{\sin x} = 1 + x + \frac{x^{2}}{2} - \frac{x^{4}}{8} - \cdots
# Aproximações úteis (x pequeno)
Seno :: \sin x \approx x
Cosseno :: \cos x \approx 1 - \frac{x^{2}}{2}
Tangente :: \tan x \approx x
Exponencial :: e^{x} \approx 1 + x
Logaritmo :: \ln(1+x) \approx x
Binômio :: (1+x)^{a} \approx 1 + a\,x
# Fourier
Série de Fourier (período 2L) :: f(x) = \frac{a_0}{2} + \sum_{n=1}^{\infty}\left[a_n\cos\frac{n\pi x}{L} + b_n\sin\frac{n\pi x}{L}\right]
Coeficientes :: a_n = \frac{1}{L}\int_{-L}^{L} f(x)\cos\frac{n\pi x}{L}\,dx,\qquad b_n = \frac{1}{L}\int_{-L}^{L} f(x)\sin\frac{n\pi x}{L}\,dx
Onda quadrada (período 2π) :: f(x) = \frac{4}{\pi}\sum_{k=0}^{\infty}\frac{\sin\bigl((2k+1)x\bigr)}{2k+1}
Onda dente de serra :: f(x) = x = 2\sum_{n=1}^{\infty}\frac{(-1)^{n+1}}{n}\sin(nx),\quad -\pi<x<\pi
Identidade de Parseval :: \frac{1}{\pi}\int_{-\pi}^{\pi} f^{2}\,dx = \frac{a_0^{2}}{2} + \sum_{n=1}^{\infty}\left(a_n^{2}+b_n^{2}\right)
Forma complexa :: f(x) = \sum_{n=-\infty}^{\infty} c_n e^{i n x},\qquad c_n = \frac{1}{2\pi}\int_{-\pi}^{\pi} f(x)e^{-inx}\,dx
`);

  cat('trig', 'Trigonometria', 'θ', String.raw`
# Valores notáveis
Seno de 0°, 30°, 45°, 60°, 90° :: \sin:\ 0,\ \tfrac{1}{2},\ \tfrac{\sqrt{2}}{2},\ \tfrac{\sqrt{3}}{2},\ 1
Cosseno de 0°, 30°, 45°, 60°, 90° :: \cos:\ 1,\ \tfrac{\sqrt{3}}{2},\ \tfrac{\sqrt{2}}{2},\ \tfrac{1}{2},\ 0
Tangente de 0°, 30°, 45°, 60°, 90° :: \tan:\ 0,\ \tfrac{\sqrt{3}}{3},\ 1,\ \sqrt{3},\ \text{não existe}
Tabela completa :: \begin{array}{c|ccccc} \theta & 0 & \pi/6 & \pi/4 & \pi/3 & \pi/2 \\ \hline \sin\theta & 0 & \tfrac12 & \tfrac{\sqrt2}{2} & \tfrac{\sqrt3}{2} & 1 \\ \cos\theta & 1 & \tfrac{\sqrt3}{2} & \tfrac{\sqrt2}{2} & \tfrac12 & 0 \\ \tan\theta & 0 & \tfrac{\sqrt3}{3} & 1 & \sqrt3 & \text{—} \end{array}
Seno de 15° :: \sin 15^{\circ} = \frac{\sqrt{6}-\sqrt{2}}{4}
Cosseno de 15° :: \cos 15^{\circ} = \frac{\sqrt{6}+\sqrt{2}}{4}
Conversão de graus :: \text{rad} = \text{graus}\cdot\frac{\pi}{180}
# Identidades fundamentais
Relação fundamental :: \sin^{2}x + \cos^{2}x = 1
Tangente e secante :: 1 + \tan^{2}x = \sec^{2}x
Cotangente e cossecante :: 1 + \cot^{2}x = \csc^{2}x
Definição da tangente :: \tan x = \frac{\sin x}{\cos x}
Paridade :: \sin(-x) = -\sin x,\qquad \cos(-x) = \cos x,\qquad \tan(-x) = -\tan x
Periodicidade :: \sin(x+2\pi) = \sin x,\qquad \tan(x+\pi) = \tan x
Cofunções :: \sin\left(\tfrac{\pi}{2}-x\right) = \cos x,\qquad \cos\left(\tfrac{\pi}{2}-x\right) = \sin x
Suplementar :: \sin(\pi - x) = \sin x,\qquad \cos(\pi - x) = -\cos x
# Soma e diferença de arcos
Seno da soma :: \sin(a\pm b) = \sin a\cos b \pm \cos a\sin b
Cosseno da soma :: \cos(a\pm b) = \cos a\cos b \mp \sin a\sin b
Tangente da soma :: \tan(a\pm b) = \frac{\tan a \pm \tan b}{1 \mp \tan a\tan b}
# Arco duplo, triplo e metade
Seno do arco duplo :: \sin 2x = 2\sin x\cos x
Cosseno do arco duplo :: \cos 2x = \cos^{2}x - \sin^{2}x = 2\cos^{2}x - 1 = 1 - 2\sin^{2}x
Tangente do arco duplo :: \tan 2x = \frac{2\tan x}{1-\tan^{2}x}
Seno do arco triplo :: \sin 3x = 3\sin x - 4\sin^{3}x
Cosseno do arco triplo :: \cos 3x = 4\cos^{3}x - 3\cos x
Seno ao quadrado :: \sin^{2}x = \frac{1-\cos 2x}{2}
Cosseno ao quadrado :: \cos^{2}x = \frac{1+\cos 2x}{2}
Seno do arco metade :: \sin\frac{x}{2} = \pm\sqrt{\frac{1-\cos x}{2}}
Cosseno do arco metade :: \cos\frac{x}{2} = \pm\sqrt{\frac{1+\cos x}{2}}
Tangente do arco metade :: \tan\frac{x}{2} = \frac{\sin x}{1+\cos x} = \frac{1-\cos x}{\sin x}
# Produto e soma
Produto em soma (sen cos) :: \sin a\cos b = \tfrac{1}{2}\bigl[\sin(a+b) + \sin(a-b)\bigr]
Produto em soma (cos cos) :: \cos a\cos b = \tfrac{1}{2}\bigl[\cos(a-b) + \cos(a+b)\bigr]
Produto em soma (sen sen) :: \sin a\sin b = \tfrac{1}{2}\bigl[\cos(a-b) - \cos(a+b)\bigr]
Soma em produto (seno) :: \sin p + \sin q = 2\sin\frac{p+q}{2}\cos\frac{p-q}{2}
Diferença em produto (seno) :: \sin p - \sin q = 2\cos\frac{p+q}{2}\sin\frac{p-q}{2}
Soma em produto (cosseno) :: \cos p + \cos q = 2\cos\frac{p+q}{2}\cos\frac{p-q}{2}
Diferença em produto (cosseno) :: \cos p - \cos q = -2\sin\frac{p+q}{2}\sin\frac{p-q}{2}
Combinação linear :: a\sin x + b\cos x = \sqrt{a^{2}+b^{2}}\,\sin(x+\varphi),\quad \tan\varphi = \frac{b}{a}
# Triângulos
Lei dos senos :: \frac{a}{\sin A} = \frac{b}{\sin B} = \frac{c}{\sin C} = 2R
Lei dos cossenos :: c^{2} = a^{2} + b^{2} - 2ab\cos C
Área (dois lados e ângulo) :: A = \tfrac{1}{2}\,ab\,\sin C
Fórmula de Heron :: A = \sqrt{s(s-a)(s-b)(s-c)},\quad s = \frac{a+b+c}{2}
Teorema de Pitágoras :: a^{2} + b^{2} = c^{2}
Lei das tangentes :: \frac{a-b}{a+b} = \frac{\tan\frac{A-B}{2}}{\tan\frac{A+B}{2}}
# Exponencial complexa e hiperbólicas
Fórmula de Euler :: e^{i\theta} = \cos\theta + i\sin\theta
Identidade de Euler :: e^{i\pi} + 1 = 0
Seno por exponenciais :: \sin\theta = \frac{e^{i\theta} - e^{-i\theta}}{2i}
Cosseno por exponenciais :: \cos\theta = \frac{e^{i\theta} + e^{-i\theta}}{2}
De Moivre :: (\cos\theta + i\sin\theta)^{n} = \cos n\theta + i\sin n\theta
Seno hiperbólico :: \sinh x = \frac{e^{x} - e^{-x}}{2}
Cosseno hiperbólico :: \cosh x = \frac{e^{x} + e^{-x}}{2}
Relação hiperbólica :: \cosh^{2}x - \sinh^{2}x = 1
Hiperbólicas inversas :: \operatorname{arcsinh} x = \ln\left(x+\sqrt{x^{2}+1}\right),\qquad \operatorname{arccosh} x = \ln\left(x+\sqrt{x^{2}-1}\right)
# Trigonométricas inversas
Arco seno + arco cosseno :: \arcsin x + \arccos x = \frac{\pi}{2}
Arco tangente (soma) :: \arctan x + \arctan y = \arctan\frac{x+y}{1-xy}\quad (xy<1)
Arco tangente de 1/x :: \arctan x + \arctan\frac{1}{x} = \frac{\pi}{2}\quad (x>0)
Fórmula de Machin :: \frac{\pi}{4} = 4\arctan\frac{1}{5} - \arctan\frac{1}{239}
`);

  cat('alg', 'Álgebra', 'x', String.raw`
# Produtos notáveis
Quadrado da soma :: (a+b)^{2} = a^{2} + 2ab + b^{2}
Quadrado da diferença :: (a-b)^{2} = a^{2} - 2ab + b^{2}
Produto da soma pela diferença :: (a+b)(a-b) = a^{2} - b^{2}
Cubo da soma :: (a+b)^{3} = a^{3} + 3a^{2}b + 3ab^{2} + b^{3}
Cubo da diferença :: (a-b)^{3} = a^{3} - 3a^{2}b + 3ab^{2} - b^{3}
Quadrado de três termos :: (a+b+c)^{2} = a^{2}+b^{2}+c^{2} + 2ab + 2ac + 2bc
Soma de cubos :: a^{3} + b^{3} = (a+b)(a^{2} - ab + b^{2})
Diferença de cubos :: a^{3} - b^{3} = (a-b)(a^{2} + ab + b^{2})
Diferença de potências :: a^{n} - b^{n} = (a-b)\sum_{k=0}^{n-1} a^{\,n-1-k}\,b^{k}
Identidade de Sophie Germain :: a^{4} + 4b^{4} = (a^{2}+2b^{2}+2ab)(a^{2}+2b^{2}-2ab)
Binômio de Newton :: (a+b)^{n} = \sum_{k=0}^{n}\binom{n}{k}a^{n-k}b^{k}
Coeficiente binomial :: \binom{n}{k} = \frac{n!}{k!\,(n-k)!}
Identidade de Lagrange :: (a^{2}+b^{2})(c^{2}+d^{2}) = (ac+bd)^{2} + (ad-bc)^{2}
# Equações
Fórmula de Bhaskara :: x = \frac{-b \pm \sqrt{\Delta}}{2a},\quad \Delta = b^{2} - 4ac
Soma e produto das raízes (Girard–Vieta) :: x_1 + x_2 = -\frac{b}{a},\qquad x_1 x_2 = \frac{c}{a}
Forma fatorada :: ax^{2}+bx+c = a(x-x_1)(x-x_2)
Vértice da parábola :: V = \left(-\frac{b}{2a},\ -\frac{\Delta}{4a}\right)
Equação do 3º grau (Cardano, depressiva) :: t^{3} + pt + q = 0 \ \Rightarrow\ t = \sqrt[3]{-\tfrac{q}{2}+\sqrt{\tfrac{q^{2}}{4}+\tfrac{p^{3}}{27}}} + \sqrt[3]{-\tfrac{q}{2}-\sqrt{\tfrac{q^{2}}{4}+\tfrac{p^{3}}{27}}}
Teorema das raízes racionais :: \tfrac{p}{q}\ \text{raiz de}\ a_n x^{n}+\dots+a_0 \ \Rightarrow\ p \mid a_0,\ q \mid a_n
Teorema do resto :: P(x) = (x-a)\,Q(x) + P(a)
Relações de Girard (soma) :: \sum_{i} x_i = -\frac{a_{n-1}}{a_n}
Módulo :: |x| = a \iff x = \pm a,\qquad |x| < a \iff -a < x < a
Valor absoluto (desigualdade) :: |x|>a \iff x<-a \ \text{ou}\ x>a
# Logaritmos e potências
Logaritmo do produto :: \log_a(bc) = \log_a b + \log_a c
Logaritmo do quociente :: \log_a\frac{b}{c} = \log_a b - \log_a c
Logaritmo da potência :: \log_a b^{n} = n\log_a b
Mudança de base :: \log_a b = \frac{\ln b}{\ln a} = \frac{\log_c b}{\log_c a}
Inverso do logaritmo :: a^{\log_a b} = b,\qquad \log_a a^{x} = x
Produto de potências :: a^{m}a^{n} = a^{m+n}
Potência de potência :: (a^{m})^{n} = a^{mn}
Quociente de potências :: \frac{a^{m}}{a^{n}} = a^{m-n}
Potência de expoente racional :: a^{m/n} = \sqrt[n]{a^{m}}
Expoente negativo :: a^{-n} = \frac{1}{a^{n}}
Exponencial na base e :: a^{x} = e^{x\ln a}
# Desigualdades
Média aritmética–geométrica :: \frac{a+b}{2} \ge \sqrt{ab},\quad a,b\ge 0
Desigualdade triangular :: |a+b| \le |a| + |b|
Cauchy–Schwarz :: \left(\sum a_i b_i\right)^{2} \le \left(\sum a_i^{2}\right)\left(\sum b_i^{2}\right)
Desigualdade de Bernoulli :: (1+x)^{n} \ge 1 + nx,\quad x\ge -1,\ n\in\mathbb{N}
Cadeia de médias :: \tfrac{2}{\tfrac1a+\tfrac1b} \le \sqrt{ab} \le \tfrac{a+b}{2} \le \sqrt{\tfrac{a^{2}+b^{2}}{2}}
Desigualdade de Young :: ab \le \frac{a^{p}}{p} + \frac{b^{q}}{q},\quad \tfrac1p+\tfrac1q=1
# Números complexos
Unidade imaginária :: i^{2} = -1
Módulo :: |a+bi| = \sqrt{a^{2}+b^{2}}
Conjugado :: \overline{a+bi} = a-bi,\qquad z\bar z = |z|^{2}
Forma polar :: z = r\,(\cos\theta + i\sin\theta) = r\,e^{i\theta}
Produto na forma polar :: z_1 z_2 = r_1 r_2\,e^{i(\theta_1+\theta_2)}
Raízes n-ésimas :: \sqrt[n]{z} = \sqrt[n]{r}\,e^{i\frac{\theta + 2k\pi}{n}},\quad k=0,\dots,n-1
Raízes da unidade :: \omega_k = e^{2\pi i k/n},\qquad \sum_{k=0}^{n-1}\omega_k = 0
# Combinatória
Fatorial :: n! = n(n-1)\cdots 2\cdot 1
Permutações :: P_n = n!
Arranjos :: A(n,k) = \frac{n!}{(n-k)!}
Combinações :: C(n,k) = \binom{n}{k} = \frac{n!}{k!(n-k)!}
Permutações com repetição :: \frac{n!}{n_1!\,n_2!\cdots n_k!}
Combinações com repetição :: \binom{n+k-1}{k}
Princípio da inclusão–exclusão :: |A\cup B| = |A| + |B| - |A\cap B|
Números de Catalan :: C_n = \frac{1}{n+1}\binom{2n}{n}
Desarranjos :: D_n = n!\sum_{k=0}^{n}\frac{(-1)^{k}}{k!}
# Teoria dos números
Algoritmo da divisão :: a = bq + r,\quad 0 \le r < b
Identidade de Bézout :: \gcd(a,b) = ax + by
Relação mdc × mmc :: \gcd(a,b)\cdot\operatorname{lcm}(a,b) = ab
Pequeno teorema de Fermat :: a^{p} \equiv a \pmod p,\quad p\ \text{primo}
Teorema de Euler :: \gcd(a,n)=1 \Rightarrow a^{\varphi(n)} \equiv 1 \pmod n
Teorema de Wilson :: (p-1)! \equiv -1 \pmod p \iff p \text{ é primo}
Função φ de Euler :: \varphi(n) = n\prod_{p\mid n}\left(1-\frac{1}{p}\right)
Teorema chinês dos restos :: x\equiv a_i \pmod{n_i},\ \gcd(n_i,n_j)=1 \ \Rightarrow\ \exists!\ x \bmod N=\textstyle\prod n_i
`);

  cat('geo', 'Geometria', '△', String.raw`
# Áreas
Retângulo :: A = b\,h
Triângulo :: A = \frac{b\,h}{2}
Trapézio :: A = \frac{(B+b)\,h}{2}
Losango :: A = \frac{D\,d}{2}
Círculo :: A = \pi r^{2}
Setor circular :: A = \frac{\theta\,r^{2}}{2}\quad (\theta \text{ em rad})
Elipse :: A = \pi a b
Triângulo equilátero :: A = \frac{\sqrt{3}}{4}\,\ell^{2}
Polígono regular :: A = \frac{n\,\ell\,a_p}{2}\quad (a_p = \text{apótema})
Polígono pela fórmula do cadarço :: A = \frac12\left|\sum_{i=1}^{n}\bigl(x_i y_{i+1} - x_{i+1} y_i\bigr)\right|
# Comprimentos
Circunferência :: C = 2\pi r
Arco de circunferência :: \ell = \theta\,r\quad (\theta \text{ em rad})
Diagonal do quadrado :: d = \ell\sqrt{2}
Diagonal do cubo :: d = \ell\sqrt{3}
Altura do triângulo equilátero :: h = \frac{\ell\sqrt{3}}{2}
Perímetro da elipse (Ramanujan) :: P \approx \pi\left[3(a+b) - \sqrt{(3a+b)(a+3b)}\right]
# Volumes e superfícies
Cubo (volume) :: V = a^{3}
Paralelepípedo :: V = a\,b\,c
Prisma e cilindro :: V = A_b\,h = \pi r^{2}h
Pirâmide e cone :: V = \frac{A_b\,h}{3} = \frac{\pi r^{2}h}{3}
Esfera (volume) :: V = \frac{4}{3}\pi r^{3}
Esfera (área) :: S = 4\pi r^{2}
Cilindro (área total) :: S = 2\pi r(r+h)
Cone (área total) :: S = \pi r(r+g),\quad g = \sqrt{r^{2}+h^{2}}
Tronco de cone :: V = \frac{\pi h}{3}\left(R^{2} + R r + r^{2}\right)
Calota esférica :: V = \frac{\pi h^{2}}{3}(3r - h)
Toro :: V = 2\pi^{2} R\,r^{2},\qquad S = 4\pi^{2} R\,r
Elipsoide :: V = \frac{4}{3}\pi a b c
Relação de Euler (poliedros) :: V - E + F = 2
# Geometria analítica no plano
Distância entre pontos :: d = \sqrt{(x_2-x_1)^{2} + (y_2-y_1)^{2}}
Ponto médio :: M = \left(\frac{x_1+x_2}{2},\ \frac{y_1+y_2}{2}\right)
Equação da reta (declive) :: y - y_0 = m(x - x_0),\quad m = \frac{y_2-y_1}{x_2-x_1}
Equação geral da reta :: ax + by + c = 0
Distância ponto–reta :: d = \frac{|a x_0 + b y_0 + c|}{\sqrt{a^{2}+b^{2}}}
Ângulo entre retas :: \tan\theta = \left|\frac{m_2 - m_1}{1 + m_1 m_2}\right|
Retas perpendiculares :: m_1 m_2 = -1
Circunferência :: (x-a)^{2} + (y-b)^{2} = r^{2}
Elipse :: \frac{x^{2}}{a^{2}} + \frac{y^{2}}{b^{2}} = 1,\quad c^{2} = a^{2}-b^{2},\quad e = \frac{c}{a}
Hipérbole :: \frac{x^{2}}{a^{2}} - \frac{y^{2}}{b^{2}} = 1,\quad c^{2} = a^{2}+b^{2},\quad e = \frac{c}{a}
Parábola :: y^{2} = 4px\quad (\text{foco } (p,0),\ \text{diretriz } x=-p)
Área do triângulo por determinante :: A = \frac12\left|\det\begin{pmatrix} x_1 & y_1 & 1 \\ x_2 & y_2 & 1 \\ x_3 & y_3 & 1 \end{pmatrix}\right|
Coordenadas polares :: x = r\cos\theta,\quad y = r\sin\theta,\quad r = \sqrt{x^{2}+y^{2}}
# Geometria no espaço e vetores
Produto escalar :: \vec u\cdot\vec v = |\vec u||\vec v|\cos\theta = u_1v_1 + u_2v_2 + u_3v_3
Produto vetorial (módulo) :: |\vec u\times\vec v| = |\vec u||\vec v|\sin\theta
Produto vetorial (determinante) :: \vec u\times\vec v = \begin{vmatrix} \vec i & \vec j & \vec k \\ u_1 & u_2 & u_3 \\ v_1 & v_2 & v_3 \end{vmatrix}
Produto misto (volume) :: V = \bigl|\,\vec u\cdot(\vec v\times\vec w)\,\bigr|
Projeção :: \operatorname{proj}_{\vec v}\vec u = \frac{\vec u\cdot\vec v}{\vec v\cdot\vec v}\,\vec v
Equação do plano :: a(x-x_0) + b(y-y_0) + c(z-z_0) = 0
Distância ponto–plano :: d = \frac{|a x_0 + b y_0 + c z_0 + d|}{\sqrt{a^{2}+b^{2}+c^{2}}}
Esfera :: (x-a)^{2} + (y-b)^{2} + (z-c)^{2} = r^{2}
Coordenadas cilíndricas :: x = r\cos\theta,\ y = r\sin\theta,\ z = z
Coordenadas esféricas :: x = \rho\sin\varphi\cos\theta,\ y = \rho\sin\varphi\sin\theta,\ z = \rho\cos\varphi
`);

  cat('calc', 'Cálculo vetorial e várias variáveis', '∇', String.raw`
# Operadores
Gradiente :: \nabla f = \left(\frac{\partial f}{\partial x},\ \frac{\partial f}{\partial y},\ \frac{\partial f}{\partial z}\right)
Divergente :: \nabla\cdot\vec F = \frac{\partial F_1}{\partial x} + \frac{\partial F_2}{\partial y} + \frac{\partial F_3}{\partial z}
Rotacional :: \nabla\times\vec F = \begin{vmatrix} \vec i & \vec j & \vec k \\ \partial_x & \partial_y & \partial_z \\ F_1 & F_2 & F_3 \end{vmatrix}
Laplaciano :: \nabla^{2} f = \frac{\partial^{2} f}{\partial x^{2}} + \frac{\partial^{2} f}{\partial y^{2}} + \frac{\partial^{2} f}{\partial z^{2}}
Rotacional do gradiente :: \nabla\times(\nabla f) = \vec 0
Divergente do rotacional :: \nabla\cdot(\nabla\times\vec F) = 0
Derivada direcional :: D_{\vec u}f = \nabla f\cdot\vec u,\quad |\vec u| = 1
Regra da cadeia (duas variáveis) :: \frac{dz}{dt} = \frac{\partial z}{\partial x}\frac{dx}{dt} + \frac{\partial z}{\partial y}\frac{dy}{dt}
Derivação implícita :: \frac{dy}{dx} = -\frac{F_x}{F_y}
Plano tangente :: z - z_0 = f_x(x_0,y_0)(x-x_0) + f_y(x_0,y_0)(y-y_0)
Teorema de Schwarz :: \frac{\partial^{2} f}{\partial x\,\partial y} = \frac{\partial^{2} f}{\partial y\,\partial x}
# Otimização
Ponto crítico :: \nabla f(x_0,y_0) = \vec 0
Discriminante (teste da 2ª derivada) :: D = f_{xx}f_{yy} - f_{xy}^{2}
Classificação :: D>0,\ f_{xx}>0 \Rightarrow \text{mín.};\quad D>0,\ f_{xx}<0 \Rightarrow \text{máx.};\quad D<0 \Rightarrow \text{sela}
Multiplicadores de Lagrange :: \nabla f = \lambda\,\nabla g,\quad g(x,y)=0
Hessiana :: H = \begin{pmatrix} f_{xx} & f_{xy} \\ f_{yx} & f_{yy} \end{pmatrix}
# Integrais de linha e superfície
Integral de linha (campo escalar) :: \int_C f\,ds = \int_a^b f(\vec r(t))\,|\vec r\,'(t)|\,dt
Integral de linha (campo vetorial) :: \int_C \vec F\cdot d\vec r = \int_a^b \vec F(\vec r(t))\cdot\vec r\,'(t)\,dt
Teorema fundamental das integrais de linha :: \int_C \nabla f\cdot d\vec r = f(B) - f(A)
Teorema de Green :: \oint_C P\,dx + Q\,dy = \iint_D \left(\frac{\partial Q}{\partial x} - \frac{\partial P}{\partial y}\right)dA
Teorema de Stokes :: \oint_{\partial S}\vec F\cdot d\vec r = \iint_S (\nabla\times\vec F)\cdot d\vec S
Teorema da divergência (Gauss) :: \oint_{\partial V}\vec F\cdot d\vec S = \iiint_V \nabla\cdot\vec F\,dV
Área de superfície :: S = \iint_D \sqrt{1 + f_x^{2} + f_y^{2}}\,dA
Jacobiano em polares :: \frac{\partial(x,y)}{\partial(r,\theta)} = r
Jacobiano em esféricas :: \frac{\partial(x,y,z)}{\partial(\rho,\varphi,\theta)} = \rho^{2}\sin\varphi
# Curvas
Vetor tangente unitário :: \vec T = \frac{\vec r\,'(t)}{|\vec r\,'(t)|}
Curvatura :: \kappa = \frac{|\vec r\,'\times\vec r\,''|}{|\vec r\,'|^{3}}
Curvatura de y = f(x) :: \kappa = \frac{|f''|}{\left(1+f'^{2}\right)^{3/2}}
Fórmulas de Frenet–Serret :: \vec T\,' = \kappa\vec N,\qquad \vec N\,' = -\kappa\vec T + \tau\vec B,\qquad \vec B\,' = -\tau\vec N
`);

  cat('edo', 'Equações diferenciais e Laplace', 'y′', String.raw`
# EDOs de 1ª ordem
Separável :: \frac{dy}{dx} = g(x)\,h(y) \ \Rightarrow\ \int\frac{dy}{h(y)} = \int g(x)\,dx
Linear :: y' + P(x)\,y = Q(x) \ \Rightarrow\ y = \frac{1}{\mu}\left(\int \mu\,Q\,dx + C\right),\quad \mu = e^{\int P\,dx}
Bernoulli :: y' + P(x)\,y = Q(x)\,y^{n} \ \Rightarrow\ v = y^{1-n}\ \text{(vira linear)}
Homogênea (grau 0) :: y' = F\!\left(\tfrac{y}{x}\right) \ \Rightarrow\ y = v\,x
Exata :: M\,dx + N\,dy = 0,\quad \frac{\partial M}{\partial y} = \frac{\partial N}{\partial x} \ \Rightarrow\ \exists\,\Phi:\ \Phi_x = M,\ \Phi_y = N,\ \Phi = C
Fator integrante (M_y − N_x)/N :: \mu(x) = e^{\int \frac{M_y - N_x}{N}\,dx}
Existência e unicidade (Picard) :: y' = f(x,y),\ y(x_0)=y_0:\ \ f,\ f_y \text{ contínuas} \Rightarrow \text{solução única}
# EDOs lineares de 2ª ordem (coeficientes constantes)
Equação característica :: a y'' + b y' + c y = 0 \ \Rightarrow\ a r^{2} + b r + c = 0
Raízes reais distintas :: y = C_1 e^{r_1 x} + C_2 e^{r_2 x}
Raiz real dupla :: y = (C_1 + C_2 x)\,e^{r x}
Raízes complexas α ± βi :: y = e^{\alpha x}\bigl(C_1\cos\beta x + C_2\sin\beta x\bigr)
Solução geral não homogênea :: y = y_h + y_p
Coeficientes a determinar :: y_p \ \text{com a mesma forma de } g(x) \ (\text{multiplicar por } x^{s}\ \text{se houver ressonância})
Variação de parâmetros :: y_p = -y_1\int\frac{y_2\,g}{W}\,dx + y_2\int\frac{y_1\,g}{W}\,dx,\quad W = y_1y_2' - y_1'y_2
Wronskiano :: W(y_1,y_2) = \begin{vmatrix} y_1 & y_2 \\ y_1' & y_2' \end{vmatrix}
Euler–Cauchy :: x^{2}y'' + a x y' + b y = 0 \ \Rightarrow\ y = x^{r},\quad r(r-1) + a r + b = 0
Oscilador harmônico :: m\ddot x + k x = 0 \ \Rightarrow\ x = A\cos(\omega t + \varphi),\quad \omega = \sqrt{k/m}
Oscilador amortecido :: m\ddot x + c\dot x + kx = 0,\quad \text{subamortecido: } c^{2} < 4mk
# Modelos clássicos
Crescimento exponencial :: \frac{dy}{dt} = k y \ \Rightarrow\ y = y_0 e^{kt}
Crescimento logístico :: \frac{dy}{dt} = r y\left(1-\frac{y}{K}\right) \ \Rightarrow\ y = \frac{K}{1 + A e^{-rt}},\quad A = \frac{K-y_0}{y_0}
Resfriamento de Newton :: \frac{dT}{dt} = -k(T - T_a) \ \Rightarrow\ T = T_a + (T_0 - T_a)\,e^{-kt}
Circuito RC :: R\,\dot q + \frac{q}{C} = V \ \Rightarrow\ q = CV\left(1 - e^{-t/RC}\right)
Decaimento radioativo :: N(t) = N_0 e^{-\lambda t},\qquad t_{1/2} = \frac{\ln 2}{\lambda}
Presa–predador (Lotka–Volterra) :: \dot x = \alpha x - \beta x y,\qquad \dot y = \delta x y - \gamma y
# Transformada de Laplace
Definição :: \mathcal{L}\{f\}(s) = F(s) = \int_{0}^{\infty} e^{-st} f(t)\,dt
Constante :: \mathcal{L}\{1\} = \frac{1}{s}
Potência :: \mathcal{L}\{t^{n}\} = \frac{n!}{s^{n+1}}
Exponencial :: \mathcal{L}\{e^{at}\} = \frac{1}{s-a}
Seno :: \mathcal{L}\{\sin\omega t\} = \frac{\omega}{s^{2}+\omega^{2}}
Cosseno :: \mathcal{L}\{\cos\omega t\} = \frac{s}{s^{2}+\omega^{2}}
Seno hiperbólico :: \mathcal{L}\{\sinh at\} = \frac{a}{s^{2}-a^{2}}
Cosseno hiperbólico :: \mathcal{L}\{\cosh at\} = \frac{s}{s^{2}-a^{2}}
t vezes exponencial :: \mathcal{L}\{t\,e^{at}\} = \frac{1}{(s-a)^{2}}
Exponencial vezes seno :: \mathcal{L}\{e^{at}\sin\omega t\} = \frac{\omega}{(s-a)^{2}+\omega^{2}}
Exponencial vezes cosseno :: \mathcal{L}\{e^{at}\cos\omega t\} = \frac{s-a}{(s-a)^{2}+\omega^{2}}
t vezes seno :: \mathcal{L}\{t\sin\omega t\} = \frac{2\omega s}{(s^{2}+\omega^{2})^{2}}
t vezes cosseno :: \mathcal{L}\{t\cos\omega t\} = \frac{s^{2}-\omega^{2}}{(s^{2}+\omega^{2})^{2}}
Derivada :: \mathcal{L}\{f'\} = sF(s) - f(0)
Segunda derivada :: \mathcal{L}\{f''\} = s^{2}F(s) - s f(0) - f'(0)
Integral :: \mathcal{L}\left\{\int_{0}^{t} f(\tau)\,d\tau\right\} = \frac{F(s)}{s}
Multiplicação por t :: \mathcal{L}\{t\,f(t)\} = -F'(s)
Deslocamento em s :: \mathcal{L}\{e^{at}f(t)\} = F(s-a)
Deslocamento em t (degrau) :: \mathcal{L}\{u(t-a)\,f(t-a)\} = e^{-as}F(s)
Delta de Dirac :: \mathcal{L}\{\delta(t-a)\} = e^{-as}
Convolução :: \mathcal{L}\{f * g\} = F(s)\,G(s),\quad (f*g)(t) = \int_{0}^{t} f(\tau)g(t-\tau)\,d\tau
Função periódica :: \mathcal{L}\{f\} = \frac{1}{1-e^{-sT}}\int_{0}^{T} e^{-st}f(t)\,dt
Teorema do valor inicial :: \lim_{t\to 0^{+}} f(t) = \lim_{s\to\infty} sF(s)
Teorema do valor final :: \lim_{t\to\infty} f(t) = \lim_{s\to 0} sF(s)
# Transformada de Fourier
Definição :: \hat f(\omega) = \int_{-\infty}^{\infty} f(t)\,e^{-i\omega t}\,dt
Inversa :: f(t) = \frac{1}{2\pi}\int_{-\infty}^{\infty}\hat f(\omega)\,e^{i\omega t}\,d\omega
Exponencial bilateral :: e^{-a|t|} \longleftrightarrow \frac{2a}{a^{2}+\omega^{2}}
Gaussiana :: e^{-a t^{2}} \longleftrightarrow \sqrt{\frac{\pi}{a}}\,e^{-\omega^{2}/4a}
Delta de Dirac :: \delta(t) \longleftrightarrow 1
Pulso retangular :: \mathbf 1_{[-T,T]}(t) \longleftrightarrow \frac{2\sin(\omega T)}{\omega}
Derivada :: f'(t) \longleftrightarrow i\omega\,\hat f(\omega)
Convolução :: (f*g)(t) \longleftrightarrow \hat f(\omega)\,\hat g(\omega)
Parseval–Plancherel :: \int |f(t)|^{2}\,dt = \frac{1}{2\pi}\int |\hat f(\omega)|^{2}\,d\omega
`);

  cat('mat', 'Álgebra linear', '▦', String.raw`
# Determinantes e inversas
Determinante 2×2 :: \det\begin{pmatrix} a & b \\ c & d \end{pmatrix} = ad - bc
Inversa 2×2 :: \begin{pmatrix} a & b \\ c & d \end{pmatrix}^{-1} = \frac{1}{ad-bc}\begin{pmatrix} d & -b \\ -c & a \end{pmatrix}
Determinante 3×3 (Sarrus) :: \det A = aei + bfg + cdh - ceg - bdi - afh
Expansão de Laplace :: \det A = \sum_{j} (-1)^{i+j}\,a_{ij}\,\det M_{ij}
Determinante do produto :: \det(AB) = \det A\,\det B
Determinante da transposta :: \det A^{T} = \det A
Determinante da inversa :: \det A^{-1} = \frac{1}{\det A}
Determinante com escalar :: \det(cA) = c^{n}\det A
Matriz inversa pela adjunta :: A^{-1} = \frac{1}{\det A}\operatorname{adj}(A)
Inversa do produto :: (AB)^{-1} = B^{-1}A^{-1}
Transposta do produto :: (AB)^{T} = B^{T}A^{T}
Regra de Cramer :: x_i = \frac{\det A_i}{\det A}
Determinante de Vandermonde :: \det\bigl(x_i^{\,j-1}\bigr) = \prod_{i<j}(x_j - x_i)
# Autovalores
Equação característica :: \det(A - \lambda I) = 0
Autovetor :: A\vec v = \lambda\vec v,\quad \vec v \ne \vec 0
Traço e determinante :: \operatorname{tr}A = \sum\lambda_i,\qquad \det A = \prod \lambda_i
Polinômio característico 2×2 :: \lambda^{2} - (\operatorname{tr}A)\,\lambda + \det A = 0
Teorema de Cayley–Hamilton :: p_A(A) = 0
Diagonalização :: A = P D P^{-1},\quad D = \operatorname{diag}(\lambda_1,\dots,\lambda_n)
Potência de matriz diagonalizável :: A^{k} = P D^{k} P^{-1}
Teorema espectral :: A = A^{T} \Rightarrow A = Q\Lambda Q^{T},\ Q \text{ ortogonal}
Exponencial de matriz :: e^{At} = P\,e^{Dt}P^{-1}
# Espaços vetoriais
Teorema do posto–nulidade :: \dim\ker A + \operatorname{posto}A = n
Produto interno :: \langle u,v\rangle = \sum u_i v_i,\qquad \|u\| = \sqrt{\langle u,u\rangle}
Desigualdade de Cauchy–Schwarz :: |\langle u,v\rangle| \le \|u\|\,\|v\|
Projeção ortogonal :: \operatorname{proj}_v u = \frac{\langle u,v\rangle}{\langle v,v\rangle}\,v
Gram–Schmidt :: u_k = v_k - \sum_{j<k}\operatorname{proj}_{u_j}v_k
Matriz ortogonal :: Q^{T}Q = I
Mínimos quadrados (equação normal) :: A^{T}A\,\hat x = A^{T}b
Decomposição em valores singulares :: A = U\Sigma V^{T}
`);

  cat('est', 'Probabilidade e estatística', 'P', String.raw`
# Probabilidade
Probabilidade clássica :: P(A) = \frac{\text{casos favoráveis}}{\text{casos possíveis}}
Complementar :: P(A^{c}) = 1 - P(A)
União :: P(A\cup B) = P(A) + P(B) - P(A\cap B)
Condicional :: P(A\mid B) = \frac{P(A\cap B)}{P(B)}
Independência :: P(A\cap B) = P(A)\,P(B)
Probabilidade total :: P(B) = \sum_i P(B\mid A_i)\,P(A_i)
Teorema de Bayes :: P(A_i\mid B) = \frac{P(B\mid A_i)\,P(A_i)}{\sum_j P(B\mid A_j)\,P(A_j)}
# Medidas
Média :: \bar x = \frac{1}{n}\sum_{i=1}^{n} x_i
Variância amostral :: s^{2} = \frac{1}{n-1}\sum_{i=1}^{n}(x_i - \bar x)^{2}
Variância populacional :: \sigma^{2} = \frac{1}{N}\sum_{i=1}^{N}(x_i - \mu)^{2}
Desvio padrão :: s = \sqrt{s^{2}}
Esperança :: E[X] = \sum x\,p(x) \quad \text{ou} \quad \int x\,f(x)\,dx
Variância :: \operatorname{Var}(X) = E[X^{2}] - (E[X])^{2}
Propriedades da esperança :: E[aX+b] = aE[X] + b,\qquad E[X+Y] = E[X]+E[Y]
Propriedades da variância :: \operatorname{Var}(aX+b) = a^{2}\operatorname{Var}(X)
Covariância :: \operatorname{Cov}(X,Y) = E[XY] - E[X]E[Y]
Correlação :: \rho = \frac{\operatorname{Cov}(X,Y)}{\sigma_X\sigma_Y}
Desigualdade de Chebyshev :: P\bigl(|X-\mu| \ge k\sigma\bigr) \le \frac{1}{k^{2}}
Desigualdade de Markov :: P(X\ge a) \le \frac{E[X]}{a},\quad X\ge 0,\ a>0
# Distribuições discretas
Bernoulli :: P(X=1)=p,\quad E[X] = p,\quad \operatorname{Var}(X) = p(1-p)
Binomial :: P(X=k) = \binom{n}{k}p^{k}(1-p)^{n-k},\quad E[X]=np,\quad \operatorname{Var}(X)=np(1-p)
Geométrica :: P(X=k) = (1-p)^{k-1}p,\quad E[X]=\frac{1}{p},\quad \operatorname{Var}(X)=\frac{1-p}{p^{2}}
Poisson :: P(X=k) = \frac{\lambda^{k}e^{-\lambda}}{k!},\quad E[X] = \operatorname{Var}(X) = \lambda
Hipergeométrica :: P(X=k) = \frac{\binom{K}{k}\binom{N-K}{n-k}}{\binom{N}{n}},\quad E[X] = n\frac{K}{N}
Binomial negativa :: P(X=k) = \binom{k-1}{r-1}p^{r}(1-p)^{k-r},\quad E[X] = \frac{r}{p}
# Distribuições contínuas
Uniforme :: f(x) = \frac{1}{b-a},\quad E[X] = \frac{a+b}{2},\quad \operatorname{Var}(X) = \frac{(b-a)^{2}}{12}
Exponencial :: f(x) = \lambda e^{-\lambda x},\quad E[X] = \frac{1}{\lambda},\quad \operatorname{Var}(X) = \frac{1}{\lambda^{2}}
Normal :: f(x) = \frac{1}{\sigma\sqrt{2\pi}}\,e^{-\frac{(x-\mu)^{2}}{2\sigma^{2}}}
Normal padrão :: Z = \frac{X-\mu}{\sigma} \sim N(0,1)
Regra 68–95–99,7 :: P(|Z|\le 1) \approx 0{,}683,\quad P(|Z|\le 2) \approx 0{,}954,\quad P(|Z|\le 3) \approx 0{,}997
Gama :: f(x) = \frac{\lambda^{k}x^{k-1}e^{-\lambda x}}{\Gamma(k)},\quad E[X] = \frac{k}{\lambda}
Qui-quadrado :: \chi^{2}_k = \sum_{i=1}^{k} Z_i^{2},\quad E = k,\quad \operatorname{Var} = 2k
Beta :: f(x) = \frac{x^{a-1}(1-x)^{b-1}}{B(a,b)},\quad E[X] = \frac{a}{a+b}
# Inferência
Erro padrão da média :: \mathrm{EP} = \frac{\sigma}{\sqrt{n}}
Teorema central do limite :: \frac{\bar X - \mu}{\sigma/\sqrt{n}} \xrightarrow{d} N(0,1)
Intervalo de confiança (média, σ conhecido) :: \bar x \pm z_{\alpha/2}\,\frac{\sigma}{\sqrt{n}}
Intervalo de confiança (média, σ desconhecido) :: \bar x \pm t_{\alpha/2,\,n-1}\,\frac{s}{\sqrt{n}}
Estatística t :: t = \frac{\bar x - \mu_0}{s/\sqrt{n}}
Regressão linear simples :: \hat y = a + b x,\quad b = \frac{\sum (x_i-\bar x)(y_i-\bar y)}{\sum (x_i-\bar x)^{2}},\quad a = \bar y - b\bar x
Coeficiente de determinação :: R^{2} = 1 - \frac{\sum (y_i-\hat y_i)^{2}}{\sum (y_i-\bar y)^{2}}
Estatística qui-quadrado :: \chi^{2} = \sum \frac{(O_i - E_i)^{2}}{E_i}
`);

  cat('fis', 'Física e constantes', 'F', String.raw`
# Constantes
Velocidade da luz :: c = 299\,792\,458\ \mathrm{m/s}
Constante gravitacional :: G \approx 6{,}674\times 10^{-11}\ \mathrm{N\,m^{2}/kg^{2}}
Constante de Planck :: h = 6{,}626\,070\,15\times 10^{-34}\ \mathrm{J\,s}
Carga elementar :: e = 1{,}602\,176\,634\times 10^{-19}\ \mathrm{C}
Constante de Boltzmann :: k_B = 1{,}380\,649\times 10^{-23}\ \mathrm{J/K}
Número de Avogadro :: N_A = 6{,}022\,140\,76\times 10^{23}\ \mathrm{mol^{-1}}
Constante dos gases :: R = 8{,}314\ \mathrm{J/(mol\,K)}
Gravidade padrão :: g = 9{,}80665\ \mathrm{m/s^{2}}
Permissividade do vácuo :: \varepsilon_0 \approx 8{,}854\times 10^{-12}\ \mathrm{F/m}
Permeabilidade do vácuo :: \mu_0 \approx 1{,}2566\times 10^{-6}\ \mathrm{N/A^{2}}
Massa do elétron :: m_e \approx 9{,}109\times 10^{-31}\ \mathrm{kg}
Constantes matemáticas :: \pi \approx 3{,}14159265,\quad e \approx 2{,}71828183,\quad \varphi = \tfrac{1+\sqrt5}{2}\approx 1{,}61803399
# Mecânica
Velocidade média :: v = \frac{\Delta s}{\Delta t}
MRUV (velocidade) :: v = v_0 + a t
MRUV (posição) :: s = s_0 + v_0 t + \frac{a t^{2}}{2}
Torricelli :: v^{2} = v_0^{2} + 2a\,\Delta s
Segunda lei de Newton :: \vec F = m\,\vec a = \frac{d\vec p}{dt}
Energia cinética :: E_c = \frac{1}{2} m v^{2}
Energia potencial gravitacional :: E_p = m g h
Energia potencial elástica :: E_p = \frac{1}{2} k x^{2}
Trabalho :: W = \int \vec F\cdot d\vec r
Lei de Hooke :: F = -k x
Gravitação universal :: F = G\,\frac{m_1 m_2}{r^{2}}
Velocidade de escape :: v_e = \sqrt{\frac{2GM}{R}}
Terceira lei de Kepler :: T^{2} = \frac{4\pi^{2}}{GM}\,a^{3}
Período do pêndulo (pequenas oscilações) :: T = 2\pi\sqrt{\frac{L}{g}}
Período massa–mola :: T = 2\pi\sqrt{\frac{m}{k}}
Momento angular :: \vec L = \vec r\times\vec p,\qquad \vec\tau = \frac{d\vec L}{dt}
Momento de inércia (haste, centro) :: I = \frac{1}{12}mL^{2}
Momento de inércia (disco) :: I = \frac{1}{2}mR^{2}
Momento de inércia (esfera maciça) :: I = \frac{2}{5}mR^{2}
Projétil (alcance) :: R = \frac{v_0^{2}\sin 2\theta}{g}
# Ondas, termodinâmica e eletromagnetismo
Equação de onda :: \frac{\partial^{2} u}{\partial t^{2}} = v^{2}\frac{\partial^{2} u}{\partial x^{2}}
Onda harmônica :: y(x,t) = A\sin(kx - \omega t),\quad v = \frac{\omega}{k} = \lambda f
Efeito Doppler :: f' = f\,\frac{v \pm v_o}{v \mp v_s}
Gás ideal :: p V = n R T = N k_B T
Primeira lei da termodinâmica :: \Delta U = Q - W
Eficiência de Carnot :: \eta = 1 - \frac{T_f}{T_q}
Entropia :: dS = \frac{\delta Q_{\text{rev}}}{T}
Lei de Coulomb :: F = \frac{1}{4\pi\varepsilon_0}\frac{q_1q_2}{r^{2}}
Lei de Ohm :: V = R\,i
Potência elétrica :: P = V i = R i^{2}
Equações de Maxwell (vácuo) :: \nabla\cdot\vec E = \tfrac{\rho}{\varepsilon_0},\quad \nabla\cdot\vec B = 0,\quad \nabla\times\vec E = -\tfrac{\partial\vec B}{\partial t},\quad \nabla\times\vec B = \mu_0\vec J + \mu_0\varepsilon_0\tfrac{\partial\vec E}{\partial t}
Força de Lorentz :: \vec F = q\left(\vec E + \vec v\times\vec B\right)
Capacitor :: C = \frac{Q}{V},\qquad E = \frac{1}{2}CV^{2}
Indutor :: V = L\frac{di}{dt},\qquad E = \frac{1}{2}Li^{2}
Relatividade (fator de Lorentz) :: \gamma = \frac{1}{\sqrt{1 - v^{2}/c^{2}}}
Energia relativística :: E = \gamma m c^{2},\qquad E^{2} = (pc)^{2} + (mc^{2})^{2}
Equação de Schrödinger :: i\hbar\frac{\partial\psi}{\partial t} = \hat H\psi
Princípio de incerteza :: \Delta x\,\Delta p \ge \frac{\hbar}{2}
Energia do fóton :: E = h f = \frac{hc}{\lambda}
`);

  G.TexTabelas = CATS;
  if (typeof module !== 'undefined' && module.exports) module.exports = CATS;
})(typeof window !== 'undefined' ? window : globalThis);
