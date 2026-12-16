# Animação (LRender)

Tem duas abas: **Apresentação** e **Editor de Vídeo**.

## Apresentação (Beamer)

- Abra um documento beamer e use **Preparar slides**. Cada quadro vira um slide; é possível mostrar cada passo de sobreposição como um slide separado.
- A fala de cada slide vem de `\note{...}` ou de um comentário `% fala: ...`, e pode ser escrita na tela. Slide sem fala fica mudo.
- **Voz sintética**: escolha o motor, o idioma e a voz em **Gerenciar vozes e idiomas**. Cada voz tem a própria licença, e algumas não permitem uso comercial.
- **Sua voz**: grave por slide, importe um áudio ou use **Gravar apresentação**, falando tudo de uma vez e passando os slides.
- **Levar para o Editor de Vídeo** cria um projeto com os slides e a narração.

## Editor de Vídeo

![O Editor de Vídeo: elementos à esquerda, palco no meio, linha do tempo embaixo.](img/editor-de-video.png)

![Tocar o vídeo na prévia.](img/video-tocar.gif)

- **Projeto**: crie ou escolha um no alto. Os arquivos importados ficam na pasta do projeto.
- **Elementos**: texto, fórmulas, contas passo a passo, curvas, pontos, formas, gráficos e outros. Clique para colocar na linha do tempo. O grupo **Matemática avançada** está descrito abaixo.
- **Camadas**: ordem do que aparece na tela.
- **Narração**: textos falados; também é possível gravar a sua voz.
- No palco, arraste para mover e use as alças para ampliar e girar.
- No elemento **Texto** dá para escolher a **Fonte** (entre as que vêm com o Windows) e o **Peso** (normal, seminegrito ou negrito). A escolha vale nos dois motores.
- **Peso animado:** preencha **Peso final** (100 a 900) e o texto passa do Peso inicial a ele, **uma vez** ou em **ida e volta**. Com a fonte **Bahnschrift** a mudança é contínua; nas outras ela acontece em degraus. No modo Manim, esse texto é desenhado pelo navegador.

## Matemática avançada

- **Curva paramétrica ou polar**, **campo de vetores**, **matriz ou tabela**, **anotação** (chave, seta, destaque), **grafo ou árvore**, **distribuição ou histograma** e **plano complexo**.
- **Curva implícita**: escreva a equação em x e y, como `x^2 + y^2 = 4`. Várias curvas se separam com `;`, e a letra `a` é um parâmetro que varia do início ao fim do clipe.
- **Superfície 3D**: `z = f(x, y)` girando. Escolha o giro inicial e final, a inclinação e as cores.
- **Geometria dinâmica**: uma linha por objeto, por exemplo `A = ponto(-3, 0)`, `c = circulo(O, A)`, `M = medio(A, B)`, `P = sobre(c, 30 + 100*s)`. A letra `s` vai de 0 a 1 durante o clipe, e tudo o que depende dela se move. Os pontos escritos com dois números podem ser arrastados no palco.

## Cenas Manim prontas

O botão **Cenas Manim**, ao lado de Importar mídia, gera uma animação completa e a coloca no cursor como um vídeo: teorema de Pitágoras, transformação linear, seno no círculo unitário, polinômios de Taylor, superfície 3D e sólido de revolução. Ajuste os valores antes de gerar. Precisa do Manim instalado, e as cenas em 3D demoram mais.

## Modelos e aulas prontas

No menu ☰ do editor, **Novo projeto a partir de modelo** abre a galeria.

- **Aulas completas**: derivada, integral e área, equação do 2º grau, teorema de Pitágoras e seno e cosseno. Cada uma tem várias cenas, transições e o **roteiro** da fala.
- Há também modelos de uma cena: aberturas, passos de equação, gráficos, dados e Shorts verticais.
- Os grupos **Curvas e superfícies**, **Geometria**, **Álgebra e dados** e **Efeitos** mostram os elementos de matemática avançada em uso.
- Na aba **Narração**, clique numa fala do roteiro para ir até ela. **Gerar a narração do roteiro** cria o áudio com a voz escolhida; um Ctrl+Z remove todas. Se preferir, grave a sua voz lendo o roteiro.
- Troque os textos à vontade. Se uma fala ficar mais longa, ajuste a cena na linha do tempo.

## Gravar a tela e a câmera

O botão **⏺ Gravar**, no alto do editor, grava direto para a linha do tempo. (O **Gravar (G)** de baixo é outra coisa: grava movimentos dos elementos.)

1. Escolha **Tela e câmera**, **Só a tela** ou **Só a câmera**, e se quer o microfone.
2. Na primeira vez, use **Testar este computador**. Ele grava 8 segundos, mostra os quadros por segundo e o volume, e não coloca nada na linha do tempo. Durante o teste, mexa na tela e fale.
3. Clique em **Começar a gravar**. O navegador pede autorização e **você escolhe** a tela, a janela ou a guia. Depois vem a contagem 3, 2, 1.
4. Pause ou pare pela barra no alto, ou com **Ctrl+Shift+8** (pausar) e **Ctrl+Shift+9** (parar). Dá para trocar de área do WTeX durante a gravação. Os atalhos só funcionam com a janela do WTeX em foco: se estiver gravando outro programa, volte ao WTeX para pausar ou parar, ou use o botão de parar o compartilhamento do navegador.

A tela, a câmera e a voz são gravadas **separadas** e entram alinhadas, a partir do cursor. Um Ctrl+Z retira a gravação da linha do tempo, mas os arquivos continuam na pasta `gravacoes` do projeto. Apague de lá o que não quiser guardar.

- **Antes de gravar**, feche notificações, conversas e o que tiver dados pessoais. A barra de gravação aparece na imagem quando a janela capturada é a do WTeX; o botão **–** a deixa pequena.
- **Marcar os meus cliques** desenha um anel onde você clicou. Só funciona quando o que foi capturado é a própria janela (ou guia) do WTeX, e não pega cliques dentro da Biblioteca.
- **Som do computador** só aparece quando o navegador oferece a opção na janela de escolha (em geral, ao compartilhar uma guia ou a tela inteira).
- Se a janela do WTeX não deixar capturar, abra o WTeX no navegador (Edge ou Chrome).
- Em computador modesto, feche outros programas. Se a câmera sair travada, grave a tela e a câmera em momentos separados.

### Posição da câmera

Selecione o vídeo e abra **Posição rápida**:

- **Cantos** (as quatro setas), tamanho pequeno, médio ou grande, margem, borda e sombra.
- **Formato**: retângulo, cantos arredondados, quadrado ou círculo.
- **Layouts**: câmera no canto, lado a lado, câmera cheia (boa para a abertura), só a tela, e em cima e embaixo (para vídeo em pé).
- **Trocar só a partir do cursor**: corta a tela e a câmera ali e muda apenas o que vem depois. Por exemplo, câmera cheia no começo e depois no canto.
- Se a câmera cobrir um texto, uma fórmula ou um gráfico **do editor**, aparece um aviso com um canto melhor. Ele não enxerga o que está dentro da imagem gravada.

Essas posições também servem para um vídeo importado. A remoção do fundo da câmera não existe.

## Vários clipes de uma vez

- **Ctrl+clique** ou **Shift+clique**, no palco, na linha do tempo ou em Camadas, seleciona vários. Arraste um para mover todos.
- No painel da direita: **alinhar** e **distribuir** (um só alinha em relação ao quadro), **agrupar** (**Ctrl+G**; **Ctrl+Shift+G** desfaz) e **bloquear**. Um clipe bloqueado não se move nem é apagado.
- **Marcadores**: o botão **Marca** (ou a tecla **M**) põe uma bandeira no cursor. Arraste para mover, dois cliques para dar um nome, botão direito para apagar. Os clipes encostam nos marcadores.

## Máscara e vídeo em reverso

- Em **Máscara**, no painel do elemento, imagem ou vídeo, escolha a forma (círculo, elipse, estrela, hexágono e outras). Ela pode ficar parada, abrir na entrada ou fechar na saída.
- No vídeo, o campo **Sentido** toca o trecho de trás para a frente.
- No modo Manim, esses elementos são desenhados pelo navegador.

## Som e legendas

Selecione um clipe de áudio:

- **Fade de entrada** e **de saída**, em segundos.
- **Na narração, abaixar para**: a música baixa enquanto há fala e volta depois.
- **Legenda desta fala** ou **de todas as falas**: cria as legendas a partir do texto da narração. Os tempos são proporcionais ao tamanho de cada trecho, então confira e ajuste se precisar. Criar de novo substitui as anteriores.

## Diagrama do TexAnalyst

Exporte o diagrama em **SVG** na Biblioteca e importe o arquivo como mídia. Ele entra como **Diagrama animado**: os cartões aparecem em camadas e as setas ganham o efeito escolhido (pontos, cometa, traços, passo a passo ou onda).

## Animar

- **Gravar (G)**: com ele ligado, mover, girar ou ampliar em um instante da linha do tempo grava o movimento.
- **Chave (K)**: marca um quadro-chave com o estado atual. Há também chaves de cor e de parâmetros do elemento.
- Os losangos na linha do tempo podem ser arrastados. O botão direito apaga.
- É possível copiar a animação de um elemento e colar em outro.

## Na linha do tempo

**Espaço** toca e pausa. **S** divide o clipe no cursor. **M** marca. **Ctrl+D** duplica. **Delete** apaga. **Home** volta ao início. As setas andam um quadro.

## Ver um quadro antes de renderizar

![O mesmo instante nos dois motores, lado a lado.](img/ver-quadro.png)

O botão **Quadro**, ao lado da linha do tempo, gera só o instante do cursor, como ele sairia no render em **HTML**, com **Manim**, ou nos **dois** para comparar. Nenhum vídeo é criado. No Manim, cada elemento leva alguns segundos.

## Efeitos de luz e de texto

- **Brilho luminoso** (em Efeitos e transições do clipe): halo colorido em volta de textos, fórmulas, gráficos e formas. Sem cor escolhida, usa a cor do elemento. O botão **Brilho** aplica de uma vez, e o movimento contínuo **luz pulsante** faz o halo respirar.
- No elemento **Texto**, a entrada **desfoque por letra** coloca as letras em foco uma a uma, e **brilho passando** faz um reflexo atravessar o texto.
- Esses efeitos são desenhados pelo navegador. No modo Manim, o elemento passa por ele automaticamente e sai igual à prévia.

## Renderizar

Clique em **Renderizar**. Antes de começar, a janela diz **qual motor é mais adequado para o que você editou**, por quê, e quem desenharia cada elemento. Há dois motores:

- **HTML**: usa o navegador Chromium, instalado quando você pedir. O vídeo segue o que aparece na prévia, e é a escolha certa quando há efeitos, quadros-chave ou câmera.
- **Manim**: precisa do Manim instalado. Desenha os elementos matemáticos, com a tipografia do LaTeX e a fórmula escrita traço a traço; o restante passa pelo navegador. Letras e números podem diferir um pouco da prévia.

Nenhum dos dois desenha TikZ dentro de uma fórmula: exporte o desenho como imagem.

### Volume do áudio

O volume é medido em **LUFS**, que é o volume percebido pelo ouvido, sem contar os silêncios. Quanto mais perto de zero, mais alto.

| Destino | Alvo |
|---|---|
| YouTube e redes sociais | −14 LUFS (já vem escolhido) |
| Aulas e podcast | −16 LUFS |
| Televisão | −23 LUFS |

- Um vídeo baixo soa mais fraco que os outros. Em geral o YouTube abaixa os altos, mas não aumenta os baixos.
- A janela de render mostra o volume do projeto, como ele ficará no vídeo e avisa de áudio mudo, picos no máximo, ganho exagerado ou som que possa ficar achatado.
- O ajuste vale para a mistura inteira. Para equilibrar uma fala com outra, mude o **Volume** de cada clipe.
- A prévia do editor toca sem o ajuste. Depois do render, aparece o volume medido no vídeo pronto.

Renderizar pode demorar vários minutos, conforme a duração e o computador.
