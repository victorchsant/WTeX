# Gráfico (Wgeometry)

Tem cinco abas: **Desenho**, **Função**, **Simulação**, **Python** e **TikZ Editor**.

## Desenho 2D

![Um diagrama feito com caixas e conectores.](img/grafico-diagrama.png)

![Ao arrastar a caixa para o caminho, a seta se quebra e passa por cima; ao sair, volta a ser reta.](img/setas-desviam.gif)

- Linhas, setas, retângulos, elipses, polígonos, curvas, gráficos de função, eixos, texto e imagens.
- **Cores**: ao lado do seletor ficam as 4 cores usadas por último. O **conta-gotas** pega a cor do ponto da tela em que você clicar (no tema escuro, o desenho mostra as cores verdadeiras enquanto ele está aberto). Se o navegador não tiver conta-gotas, clique num objeto do desenho para copiar a cor dele. Esc cancela.
- Copiar e colar, agrupar, bloquear, ocultar, camadas, posição e tamanho por número e guias de alinhamento.
- Exporta código TikZ e Matplotlib e imagens PNG, JPG, SVG e LaTeX.
- Com o foco no desenho, as ferramentas têm atalhos de uma letra. Veja [Atalhos](#atalhos).

**Diagramas.** Crie as caixas e use o conector para ligar duas delas.

- **Traçado**: reto, curvo ou em ângulo.
- **Desviar das caixas** (ligado por padrão) faz o conector se ajustar quando passaria por cima de outra caixa: o reto quebra, o curvo passa por fora e o em ângulo dá a volta. Com o caminho livre, o traço é o comum.
- **Organizar o diagrama** arruma as caixas em camadas, grade ou círculo.

## Desenho 3D

- Sólidos, vetores e planos; extrusão, revolução, pirâmides e cones.
- Escolha do plano de trabalho; mover e girar pelos eixos; editar faces, arestas e vértices.
- Selecionar vários com Ctrl+clique, agrupar e espelhar.
- Exporta imagens, SVG e TikZ.

## Função

Curvas, funções e geometria dinâmica, em 2D e 3D, com parâmetros que você move. Exporta TikZ e Matplotlib.

## Simulação

- **Cena 2D** e **Cena 3D**: monte uma cena de física com peças prontas, como massas, molas, hastes, blocos, sólidos, campos e chão. Há cenas prontas.
- Na Cena 2D há também circuitos de corrente contínua, treliças e **óptica**.
- **Pygame** executa o programa dentro da aba, com um menu feito a partir do código.
- **Modelos** traz simulações prontas de educação matemática, matemática, estatística, física, astronomia, biologia, química e engenharia.

### Educação matemática

No filtro **Educação matemática** (em **Modelos** ou em **Pygame > Programas**) há atividades para a sala de aula:

- **Contagem:** contar objetos, árvore de possibilidades, arranjos e combinações, caminhos numa grade, triângulo de Pascal.
- **Operações:** tabuada com retângulos (com desafio), tabuada no círculo, material dourado, saltos na reta numérica.
- **Números:** crivo de Eratóstenes, MDC e MMC com quadrados, frações.
- **Jogos, acaso e padrões:** torre de Hanói, soma de dois dados, somas que viram figuras.

Os controles ficam ao lado (número de discos, até que tabuada, quantas camisas etc.), alguns modelos também usam o mouse e o teclado, e o código fica aberto para mudar.

> As simulações são aproximações numéricas, boas para visualizar. Cenas com muitos blocos encostados podem ficar mais lentas.

### Vetores ligados aos corpos

As chaves **Vetores**, no alto da cena, mostram velocidade, força, aceleração, rotação e componentes. Selecione um corpo:

- **Velocidade** (verde) e **força aplicada** (laranja): arraste a ponta da seta. Quando o valor é zero, puxe o botão redondo **v** ou **F**. Os campos x/y e módulo/ângulo mudam junto, e o contrário também. Com Shift, o ângulo anda de 15 em 15°.
- **Rotação** (roxo, só nos blocos 2D): arraste a bolinha **ω** em volta do bloco. De −6 a 6 rad/s pela alça; valores maiores, pelo campo. Marque **controle** para ter um deslizante.
- **Aceleração** (rosa): é consequência das forças, por isso não se arrasta. No editor é a do instante inicial, sem contar contatos.

Ao executar, as setas se movem com os corpos, e a aceleração é medida na simulação, com contatos e ligações. **Clique num corpo** para ver um painel com as grandezas dele, nas mesmas cores. Teclas **V, A, F, W** e **C** ligam e desligam as setas.

### Óptica e feixes de luz

Em **Óptica: luz** há raio, feixe paralelo e fonte pontual (com opção de luz branca). Em **Óptica: peças**, espelhos plano e esférico, lentes, bloco, prisma, disco e anteparo. Os raios são desenhados enquanto você edita. Há cenas prontas no grupo **Óptica**.

- Alça cinza gira; quadrado muda o tamanho; o **losango roxo** é o foco: arraste para mudar a lente ou o espelho (do outro lado, vira divergente ou convexo).
- **Prolongamentos** continuam os raios para trás, onde está a imagem virtual.
- Ao executar, arraste as peças, gire com a roda do mouse e veja pulsos de luz.

O modelo é de **óptica geométrica**: não há interferência nos raios, a lente é fina e ideal, o vidro não reflete em parte e a dispersão é **exagerada** para ser vista. Na gota, a opção **Arco-íris** segue só o caminho com uma reflexão interna.

### Relatividade: massa grande

A peça **Massa grande** curva a luz como prevê a relatividade geral para uma massa **sem rotação** (métrica de Schwarzschild). Aparecem a lente gravitacional, a captura, a **esfera de fótons** (1,5 r_s) e o raio da sombra (2,60 r_s). Ao executar, os pulsos **se atrasam** perto da massa, como os vê um observador distante, e o texto no alto mostra o ritmo de um relógio parado no ponto do mouse.

> Com **uma** massa, o caminho da luz é o da teoria (calculado numericamente). Com **duas ou mais**, a soma é só uma aproximação. O tamanho de r_s é de ilustração: o do Sol é de uns 3 km. Não há rotação do buraco negro nem mudança de cor da luz desenhada.

### Pygame: peças prontas e código organizado

- **Inserir peça pronta** coloca no programa um controle (deslizante, cor, liga/desliga, lista, botão, grupo) ou um recurso (texto, menu dentro do programa, pausa, setas, arrastar, rastro, gráfico, vetor, salvar imagem). Cada parte vai para o lugar certo; **Ctrl+Z** no código desfaz.
- **Programa organizado** começa um código em seis seções: importações, controles, janela, estado, funções e laço principal.
- **Mapa do código** leva o cursor a cada seção.
- O **lápis** ao lado de um controle muda o rótulo e a faixa, vai à linha ou tira do menu.

Anotações, numa constante em MAIÚSCULAS no começo da linha: `@param min max "Rótulo"`, `@cor`, `@liga`, `@opcoes "A|B"`, `@botao`, `@fixo`. A linha `# @grupo "Nome"` abre um grupo no menu.

## Python e TikZ Editor

Os campos de código (Python, TikZ e os demais) têm o realce de sintaxe do editor.

- **Python**: editor para testar códigos, com saída e imagens.
- **TikZ Editor**: um editor de terceiros que é baixado quando você pedir.

> O código Python das cenas e da aba Python roda no seu computador. Execute só o que você entende ou em que confia.
