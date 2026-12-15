/* LRender (no WTeX) — aulas completas: várias cenas em sequência, com transições e o roteiro da narração.
   O roteiro vai junto no projeto (proj.roteiro = [{ini, texto}]): nenhum áudio é criado sozinho; a pessoa gera com a voz sintética
   (botão na aba Narração) ou grava a própria voz lendo o texto. As falas são escritas como se leem ("xis ao quadrado", "agá"). */
(() => {
  'use strict';
  /* uma cena: [tipo, atraso, parâmetros, {x, y}, duração (opcional: até o fim da cena)] */
  const monta = (cenas) => () => {
    const clipes = [], roteiro = []; let t = 0;
    cenas.forEach((c, i) => {
      c.itens.forEach(([tipo, atraso, params, pos, dur]) => {
        const r = LR.registro[tipo], trilha = r.audio ? 'A1' : (r.midia ? 'V1' : 'V2');
        const k = LR.novoClipe(tipo, trilha, Math.round((t + atraso) * 100) / 100, Object.assign({ dur: dur || Math.round((c.dur - atraso) * 100) / 100 }, pos || {}));
        Object.assign(k.params, params || {}); k.camada = clipes.length; clipes.push(k);
      });
      roteiro.push({ ini: Math.round((t + 0.7) * 100) / 100, texto: c.fala });
      t += c.dur;
      if (i < cenas.length - 1) { const k = LR.novoClipe('transicao', 'V2', Math.round((t - 0.5) * 100) / 100, { dur: 1 }); k.camada = 900 + i; clipes.push(k); }
    });
    return { clipes, roteiro };
  };
  const titulo = (texto, sub, fala) => ({ dur: 7, fala, itens: [['texto', 0.3, { texto, tam: 104, larg: 1700, anim: 'aparecer' }, { y: -80 }], ['legenda', 1.5, { texto: sub, tam: 46 }, { y: 160 }]] });
  const alto = (texto) => ['texto', 0.2, { texto, tam: 72, larg: 1700 }, { y: -430 }];
  const resumo = (itens, fala, dur = 12) => ({ dur, fala, itens: [['texto', 0.2, { texto: 'Para lembrar', tam: 84 }, { y: -340 }], ['lista', 0.9, { itens: itens.join('\n'), tam: 56, larg: 1500 }, { y: 40 }]] });
  const aula = (id, icone, nome, desc, cenas) => ({ id, grupo: 'Aulas completas (com roteiro)', icone, nome, desc, aula: true, projeto: nome.replace('Aula: ', 'Aula - ').replace('2º', '2o'), build: monta(cenas) });

  const AULAS = [
    aula('aula-derivada', '↗', 'Aula: o que é a derivada', '4 cenas: a ideia, a reta tangente, a conta pelo limite e o resumo.', [
      titulo('O que é a derivada?', 'Uma aula curta de Cálculo', 'O que é a derivada? Em uma frase: é a inclinação do gráfico em cada ponto.'),
      { dur: 12, fala: 'Observe a reta que encosta na curva. Enquanto o ponto anda, a inclinação dela muda. Essa inclinação é a derivada.', itens: [alto('A reta tangente'), ['tangente', 0.8, { f: 'x^2/2', larg: 540 }, { y: 50 }], ['formula', 2.5, { latex: 'f(x)=\\frac{x^2}{2}', tam: 64 }, { x: 650, y: 0 }]] },
      { dur: 16, fala: 'Dividimos a variação da função pela variação de xis, e fazemos agá tender a zero. Para xis ao quadrado sobre dois, sobra apenas xis.', itens: [alto('Como calcular'), ['formula', 0.8, { latex: "f'(x)=\\lim_{h\\to 0}\\frac{f(x+h)-f(x)}{h}", tam: 70 }, { y: -245 }], ['passos', 3.5, { linhas: '\\frac{(x+h)^2/2-x^2/2}{h}\n=\\frac{2xh+h^2}{2h}\n=x+\\frac{h}{2}\n\\longrightarrow x \\quad (h\\to 0)', tam: 56 }, { y: 140 }]] },
      resumo(['A derivada é a inclinação da reta tangente', 'É o limite de $\\frac{f(x+h)-f(x)}{h}$ quando $h\\to 0$', "Se $f(x)=x^2/2$, então $f'(x)=x$"], 'Resumindo: a derivada mede a inclinação, é calculada por um limite, e no nosso exemplo ela vale xis.')
    ]),
    aula('aula-integral', '▥', 'Aula: integral e área', '4 cenas: a pergunta, somas de Riemann, a conta com a primitiva e o resumo.', [
      titulo('A integral e a área', 'Das somas de Riemann ao Teorema Fundamental', 'Como calcular a área que fica embaixo de uma curva?'),
      { dur: 13, fala: 'Cobrimos a região com retângulos. Quanto mais finos eles ficam, mais a soma das áreas se aproxima da área sob a curva.', itens: [alto('Somas de Riemann'), ['riemann', 0.8, { f: 'x^2', rotulo: 'f(x)=x^2', a: 0, b: 3, niveis: '3, 6, 12, 24, 48', xmin: -3.5, xmax: 3.5, ymin: -1, ymax: 10, larg: 420 }, { y: 50 }]] },
      { dur: 15, fala: 'Se a função é contínua, basta achar uma primitiva. De xis ao quadrado, é xis ao cubo sobre três. De zero a três, a integral vale nove.', itens: [alto('Teorema Fundamental do Cálculo'), ['formula', 0.8, { latex: "\\int_a^b f(x)\\,dx=F(b)-F(a),\\qquad F'=f", tam: 68 }, { y: -245 }], ['passos', 3.5, { linhas: '\\int_0^3 x^2\\,dx\n=\\left[\\frac{x^3}{3}\\right]_0^3\n=\\frac{27}{3}-0\n=9', tam: 58 }, { y: 140 }]] },
      resumo(['A integral definida mede a área com sinal', 'Ela é o limite das somas de Riemann', "Para $f$ contínua e $F'=f$: $\\int_a^b f = F(b)-F(a)$"], 'Para lembrar: a integral mede área com sinal, é um limite de somas, e para funções contínuas se calcula com uma primitiva.')
    ]),
    aula('aula-segundo-grau', '🧮', 'Aula: equação do 2º grau', '5 cenas: a fórmula, um exemplo resolvido, o gráfico e o discriminante.', [
      titulo('Equação do segundo grau', 'Fórmula, exemplo e gráfico', 'Vamos resolver equações do segundo grau e entender o que as raízes significam.'),
      { dur: 13, fala: 'Quando a é diferente de zero, as soluções saem desta fórmula. O número dentro da raiz se chama discriminante, ou delta.', itens: [alto('A fórmula'), ['formula', 0.8, { latex: 'ax^2+bx+c=0,\\qquad a\\neq 0', tam: 70 }, { y: -200 }], ['formula', 3, { latex: 'x=\\frac{-b\\pm\\sqrt{\\Delta}}{2a},\\qquad \\Delta=b^2-4ac', tam: 82 }, { y: 80 }]] },
      { dur: 15, fala: 'Um exemplo: xis ao quadrado, menos cinco xis, mais seis, igual a zero. O delta vale um, e as raízes são três e dois.', itens: [alto('Exemplo'), ['formula', 0.6, { latex: 'x^2-5x+6=0', tam: 80 }, { y: -250 }], ['passos', 2.2, { linhas: '\\Delta=(-5)^2-4\\cdot 1\\cdot 6=1\nx=\\frac{5\\pm 1}{2}\nx=3 \\quad\\text{ou}\\quad x=2', tam: 66 }, { y: 100 }]] },
      { dur: 11, fala: 'No gráfico, as raízes são os pontos em que a parábola cruza o eixo xis: em dois e em três.', itens: [alto('No gráfico'), ['curva', 0.8, { f: 'x^2-5*x+6', rotulo: 'f(x)=x^2-5x+6', xmin: -0.5, xmax: 5.5, ymin: -1.5, ymax: 7, larg: 420 }, { y: 20 }], ['legenda', 4, { texto: 'As raízes são onde a parábola cruza o eixo x', tam: 44 }, { y: 440 }]] },
      resumo(['$\\Delta>0$: duas raízes reais diferentes', '$\\Delta=0$: uma raiz real, repetida', '$\\Delta<0$: nenhuma raiz real'], 'O sinal do delta diz quantas raízes reais existem: duas, uma repetida, ou nenhuma.')
    ]),
    aula('aula-pitagoras', '📐', 'Aula: teorema de Pitágoras', '4 cenas: o enunciado, o triângulo 3-4-5, a conta e o resumo.', [
      titulo('Teorema de Pitágoras', 'Os lados do triângulo retângulo', 'Qual é a relação entre os lados de um triângulo retângulo?'),
      { dur: 14, fala: 'Em todo triângulo retângulo, o quadrado da hipotenusa é igual à soma dos quadrados dos catetos.', itens: [alto('O enunciado'),
        ['linha', 0.8, { ax: -250, ay: -190, bx: -250, by: 150, cor: '#4aa3ff', adur: 1 }, null], ['linha', 1.4, { ax: -250, ay: 150, bx: 200, by: 150, cor: '#4aa3ff' }, null], ['linha', 2, { ax: 200, ay: 150, bx: -250, by: -190, cor: '#ff9a3c' }, null],
        ['formula', 2.6, { latex: 'a', tam: 70 }, { x: -310, y: -20 }], ['formula', 2.8, { latex: 'b', tam: 70 }, { x: -25, y: 215 }], ['formula', 3, { latex: 'c', tam: 70, cor: '#ff9a3c' }, { x: 40, y: -75 }],
        ['formula', 5, { latex: 'c^2=a^2+b^2', tam: 100 }, { y: 360 }]] },
      { dur: 12, fala: 'Se os catetos medem três e quatro, a hipotenusa ao quadrado é nove mais dezesseis, ou seja, vinte e cinco. A hipotenusa mede cinco.', itens: [alto('Exemplo: catetos 3 e 4'), ['passos', 0.8, { linhas: 'c^2=3^2+4^2\nc^2=9+16=25\nc=5', tam: 88 }, { y: 20 }]] },
      resumo(['Vale para triângulos retângulos', '$c$ é o lado oposto ao ângulo reto', 'A recíproca também vale: se $c^2=a^2+b^2$, o ângulo oposto a $c$ é reto'], 'Lembre: o teorema vale em triângulos retângulos, e a recíproca também é verdadeira.')
    ]),
    aula('aula-seno-cosseno', '◔', 'Aula: seno e cosseno', '4 cenas: o círculo trigonométrico, o gráfico do seno e a relação fundamental.', [
      titulo('Seno e cosseno', 'Do círculo ao gráfico', 'De onde vêm o seno e o cosseno? De um ponto que anda sobre um círculo.'),
      { dur: 14, fala: 'No círculo de raio um, o cosseno do ângulo é a coordenada horizontal do ponto, e o seno é a coordenada vertical.', itens: [alto('O círculo trigonométrico'), ['circulo', 0.8, { graus: 50 }, { x: -430, y: 40 }], ['lista', 2.5, { itens: 'O círculo tem raio 1\n$\\cos\\theta$ é a abscissa do ponto\n$\\sin\\theta$ é a ordenada do ponto', tam: 50, larg: 800 }, { x: 440, y: 20 }]] },
      { dur: 12, fala: 'Marcando o seno para cada ângulo, aparece uma onda que se repete a cada volta completa.', itens: [alto('O gráfico do seno'), ['curva', 0.8, { f: 'sin(x)', rotulo: 'f(x)=\\sin x', xmin: -6.3, xmax: 6.3, ymin: -1.8, ymax: 1.8, larg: 1300 }, { y: 20 }], ['legenda', 4, { texto: 'O período é 2π: uma volta no círculo', tam: 44 }, { y: 440 }]] },
      { dur: 11, fala: 'E, pelo teorema de Pitágoras, o quadrado do seno mais o quadrado do cosseno é sempre igual a um.', itens: [alto('A relação fundamental'), ['formula', 1, { latex: '\\sin^2\\theta+\\cos^2\\theta=1', tam: 120 }, { y: -20 }], ['legenda', 4, { texto: 'Vale para qualquer ângulo', tam: 46 }, { y: 300 }]] }
    ])
  ];
  if (LR.MODELOS) LR.MODELOS.unshift(...AULAS);
})();
