/* WTeX — idioma da interface (menu ☰ > Idioma da interface). Português é o padrão; English traduz a interface (barra, guias, menus, dicas, janelas e nomes dos modelos).
   Funciona por dicionário: o texto exato de cada elemento da interface (e os atributos title/placeholder) é trocado, inclusive em menus criados depois;
   o que não está no dicionário continua em português. O DOCUMENTO (Visual, código, PDF, janelas de edição) nunca é traduzido, nem os textos dos modelos de documento. */
(function () {
  'use strict';
  const T = window.WTeX;
  const EN = {
    // janela e barra superior
    'Minimizar': 'Minimize', 'Maximizar': 'Maximize', 'Fechar': 'Close', 'Menu e configurações': 'Menu and settings', 'Novo documento…': 'New document…', 'Abrir…': 'Open…',
    'Salvar': 'Save', 'Salvar como…': 'Save as…', 'Exportar o Visual como HTML…': 'Export the Visual as HTML…', 'Compilar': 'Compile',
    'Painéis (arraste as guias para combinar)': 'Panels (drag the tabs to combine them)', 'Estrutura': 'Outline', 'Símbolos': 'Symbols', 'Restaurar a disposição padrão': 'Restore the default layout',
    'Aparência': 'Appearance', 'Auto (claro 6h–18h)': 'Auto (light 6am–6pm)', 'Claro': 'Light', 'Escuro': 'Dark', 'Estilo reto (sem cantos arredondados)': 'Square style (no rounded corners)',
    'Colorir os enunciados no Visual': 'Color the statements in the Visual', 'Tamanho do texto': 'Text size', 'Largura da folha': 'Page width', 'Folha': 'Page', 'Larga': 'Wide', 'Medida': 'Width',
    'Mostrar no documento': 'Show in the document', 'Comentários (%)': 'Comments (%)', 'Rótulos (\\label)': 'Labels (\\label)', 'Corretor ortográfico': 'Spell checker', 'Ligado (Visual e TeX)': 'On (Visual and TeX)',
    'Exibir': 'Show', 'Barra superior': 'Top bar', 'Abas dos documentos': 'Document tabs', 'Barra de ferramentas (Visual e Híbrido)': 'Toolbar (Visual and Hybrid)', 'Guias dos painéis': 'Panel tabs',
    'Esconder / mostrar todas as barras': 'Hide / show all bars', 'Tela cheia': 'Full screen', 'Janela sem a barra do Windows': 'Window without the Windows title bar', '(reabre a janela)': '(reopens the window)',
    'Atalhos de teclado': 'Keyboard shortcuts', 'alterações não salvas': 'unsaved changes', 'alterações ainda não salvas': 'changes not saved yet', 'Nenhum problema encontrado no documento': 'No problems found in the document',
    'Tela cheia (F11)': 'Full screen (F11)', 'Modo de edição: TeX (por código LaTeX), Visual (sem código) ou Híbrido (texto direto; fórmulas pelo código)': 'Editing mode: TeX (LaTeX code), Visual (no code) or Hybrid (direct text; formulas by code)',
    'Modo TeX': 'TeX Mode', 'Modo Visual': 'Visual Mode', 'Modo Híbrido': 'Hybrid Mode', 'edição por código LaTeX': 'editing by LaTeX code', 'texto e fórmulas editados direto, sem código': 'text and formulas edited directly, no code',
    'texto direto; as fórmulas abrem a janela com o código': 'direct text; formulas open the code window',
    'Desfazer (Ctrl+Z)': 'Undo (Ctrl+Z)', 'Refazer (Ctrl+Y)': 'Redo (Ctrl+Y)', 'Salvar (Ctrl+S)': 'Save (Ctrl+S)', 'Compilar o documento inteiro em PDF (F5)': 'Compile the whole document to PDF (F5)',
    'Fechar este arquivo': 'Close this file', 'Abrir arquivo (Ctrl+O)': 'Open file (Ctrl+O)', 'Esconder as barras (Ctrl+Shift+B)': 'Hide the bars (Ctrl+Shift+B)',
    // idiomas
    'Idioma da interface': 'Interface language', 'Botão direito na palavra sublinhada: sugestões ou adicionar ao dicionário': 'Right-click an underlined word: suggestions or add to the dictionary',
    // barra de ferramentas (Visual / Híbrido)
    'Tipo do bloco em edição (parágrafo, seção, enunciado…)': 'Type of the block being edited (paragraph, section, statement…)', '— tipo do bloco —': '— block type —',
    'Parágrafo': 'Paragraph', 'Seção': 'Section', 'Subseção': 'Subsection', 'Subsubseção': 'Subsubsection', 'Teorema': 'Theorem', 'Lema': 'Lemma', 'Proposição': 'Proposition', 'Corolário': 'Corollary',
    'Definição': 'Definition', 'Exemplo': 'Example', 'Observação': 'Remark', 'Demonstração': 'Proof',
    'Negrito (Ctrl+B)': 'Bold (Ctrl+B)', 'Itálico (Ctrl+I)': 'Italic (Ctrl+I)', 'Sublinhado (Ctrl+U)': 'Underline (Ctrl+U)', 'Lista com marcadores': 'Bulleted list', '• Lista': '• List', 'Lista numerada': 'Numbered list', '1. Lista': '1. List',
    'Inserir fórmula no texto (ou digite $)': 'Insert a formula in the text (or type $)', '∑ Fórmula': '∑ Formula', 'Inserir equação numerada em destaque': 'Insert a numbered display equation', 'Equação': 'Equation',
    'Guia de símbolos': 'Symbols panel', 'Ω Símbolos ▾': 'Ω Symbols ▾', 'Adicionar um campo pronto (parágrafo, enunciado, seção…)': 'Add a ready-made field (paragraph, statement, section…)', '+ Campo ▾': '+ Field ▾',
    'Inserir imagem (ou arraste para o documento)': 'Insert an image (or drag it into the document)', 'Figura': 'Figure', 'Inserir tabela': 'Insert a table', 'Tabela': 'Table',
    'Citação de uma obra da bibliografia': 'Citation of a work from the bibliography', 'Citação ▾': 'Citation ▾', 'Referência a seção, enunciado ou equação': 'Reference to a section, statement or equation', 'Referência ▾': 'Reference ▾',
    'Mostrar no PDF o ponto em que você está (Ctrl+Alt+P)': 'Show in the PDF the point where you are (Ctrl+Alt+P)', '↗ PDF': '↗ PDF', 'Configurações do documento: classe, idioma, título, pacotes, teoremas…': 'Document settings: class, language, title, packages, theorems…',
    '⚙ Documento': '⚙ Document', '⚙ Configurações do documento': '⚙ Document settings', 'Esconder a barra de ferramentas (Ctrl+Shift+T); a alça ▾ no alto traz de volta': 'Hide the toolbar (Ctrl+Shift+T); the ▾ handle at the top brings it back',
    'Mostrar a barra de ferramentas (Ctrl+Shift+T)': 'Show the toolbar (Ctrl+Shift+T)', '▾ Barra de ferramentas': '▾ Toolbar',
    // estrutura
    'Arraste para combinar com outra guia': 'Drag to combine with another tab', 'Filtros por tipo e cores': 'Filters by type and colors', '▸ Filtros e cores': '▸ Filters and colors', 'Mostrar/ocultar na Estrutura': 'Show/hide in the Outline',
    'Seções': 'Sections', 'Escolher a cor': 'Choose the color', 'Parágrafos': 'Paragraphs', 'Outros': 'Other', 'Preâmbulo': 'Preamble', 'Subir uma linha': 'Move up one line', 'Descer uma linha': 'Move down one line',
    'Subir de nível (subseção → seção)': 'Promote (subsection → section)', 'Descer de nível (seção → subseção)': 'Demote (section → subsection)',
    'Arraste para ajustar a largura (duplo clique restaura)': 'Drag to adjust the width (double-click resets)', 'Ocultar a lateral esquerda': 'Hide the left side', 'Ocultar a lateral direita': 'Hide the right side',
    'Folha mais estreita': 'Narrower page', 'Folha mais larga': 'Wider page', 'Diminuir o zoom (Ctrl + roda do mouse)': 'Zoom out (Ctrl + mouse wheel)', 'Ajustado à janela: clique para 100%': 'Fit to window: click for 100%', 'Aumentar o zoom (Ctrl + roda do mouse)': 'Zoom in (Ctrl + mouse wheel)',
    // busca
    'Buscar no documento (Ctrl+F)': 'Search the document (Ctrl+F)', 'Buscar (Ctrl+F)': 'Search (Ctrl+F)', 'Buscar': 'Search', 'Anterior (Shift+Enter)': 'Previous (Shift+Enter)', 'Próximo (Enter)': 'Next (Enter)',
    'Diferenciar maiúsculas de minúsculas': 'Match case', 'Palavra inteira': 'Whole word', 'Substituir': 'Replace', 'Esconder (Esc)': 'Hide (Esc)', 'Substituir por': 'Replace with',
    'Substitui esta ocorrência e vai para a próxima': 'Replaces this match and goes to the next', 'Substitui todas as ocorrências': 'Replaces all matches', 'Todos': 'All', 'Buscar no PDF (Ctrl+F)': 'Search the PDF (Ctrl+F)', 'Buscar no código (Ctrl+F)': 'Search the code (Ctrl+F)',
    // PDF
    'Fechar este PDF': 'Close this PDF', 'Abrir PDF… (qualquer arquivo, vários de uma vez)': 'Open PDF… (any file, several at once)', 'Dividir a tela: ver dois PDFs, um em cima e outro embaixo': 'Split the view: see two PDFs, one above the other',
    'Atualizar o PDF: relê o arquivo e redesenha as páginas (se o documento ainda não tem PDF, compila)': 'Refresh the PDF: rereads the file and redraws the pages (compiles if the document has no PDF yet)', 'Zoom e lupa': 'Zoom and magnifier',
    'Ajustar à largura da guia (ao abrir, o PDF vem assim)': 'Fit to the tab width (PDFs open this way)', '↔ Largura': '↔ Width', 'Ajustar para ver a página inteira': 'Fit to see the whole page', '⤢ Página': '⤢ Page',
    'Cores do PDF só na tela (o arquivo não muda): Auto segue o tema do programa; clique para alternar Auto / Escuro / Claro': 'PDF colors on screen only (the file does not change): Auto follows the program theme; click to cycle Auto / Dark / Light',
    '◐ Auto': '◐ Auto', '☾ Escuro': '☾ Dark', '☀ Claro': '☀ Light', 'Zoom da página (100% = largura da guia)': 'Page zoom (100% = tab width)', 'Zoom': 'Zoom', 'Lupa': 'Magnifier', 'Círculo': 'Circle', 'Tamanho do círculo da lupa': 'Magnifier circle size', 'Ajustar à largura': 'Fit to width',
    'Aumento da lupa: clique e segure sobre a página (a roda do mouse também muda)': 'Magnifier strength: click and hold on the page (the mouse wheel also changes it)',
    'Arraste para mudar a altura dos dois visores': 'Drag to change the height of the two viewers', 'PDF mostrado aqui embaixo': 'PDF shown down here', 'Diminuir o zoom': 'Zoom out', 'Aumentar o zoom': 'Zoom in', 'Fechar a divisão': 'Close the split',
    'Clique em “Compilar” para gerar o PDF do documento inteiro. As páginas aparecem em sequência; role para baixo.': 'Click “Compile” to generate the PDF of the whole document. The pages appear in sequence; scroll down.',
    'Abra um PDF pelo “+” (ou compile o documento) e arraste a guia dele até aqui.': 'Open a PDF with “+” (or compile the document) and drag its tab here.',
    // guia TeX
    '✓ Aplicar': '✓ Apply', '↻ Recarregar': '↻ Reload', '▦ Ambientes': '▦ Environments', '↗ Ver no PDF': '↗ Show in PDF', '∑ Conferir': '∑ Check', '⋯ Mais': '⋯ More', 'Aplicar ao documento': 'Apply to the document', 'Recarregar do documento': 'Reload from the document', 'Organizar o código: indentação por ambiente e espaços extras': 'Organize the code: indentation by environment and extra spaces', 'Organizar ▾': 'Organize ▾',
    'Cores da sintaxe, fonte e tamanho do código': 'Syntax colors, font and code size', 'Aa ▾': 'Aa ▾', 'Fundo colorido por ambiente (teoremas, definições, provas…), com as cores da Estrutura': 'Background colored by environment (theorems, definitions, proofs…), with the Outline colors',
    'Fundo por ambiente': 'Background by environment', 'Mostra no PDF o ponto onde está o cursor (Ctrl+clique no código também)': 'Shows in the PDF the point where the cursor is (Ctrl+click in the code also works)', 'Ver no PDF': 'See in PDF',
    'Indentar por ambiente': 'Indent by environment', 'Remover espaços extras': 'Remove extra spaces', 'Recuo': 'Indent', '2 espaços': '2 spaces', '4 espaços': '4 spaces', '8 espaços': '8 spaces', 'Organizar agora': 'Organize now',
    'Não mexe em verbatim nem em comentários.': 'Does not touch verbatim or comments.', 'Colorir a sintaxe': 'Color the syntax', 'Cores': 'Colors', 'Automática (segue o tema)': 'Automatic (follows the theme)', 'Solarized claro': 'Solarized light', 'Solarized escuro': 'Solarized dark', 'GitHub claro': 'GitHub light',
    'Fonte': 'Font', 'Largura do Tab': 'Tab width', 'Tamanho': 'Size', 'Vale para a guia TeX e para as janelas de edição (fórmula, código, bloco); fica guardado.': 'Applies to the TeX tab and to the editing windows (formula, code, block); it is remembered.',
    // símbolos
    'Buscar símbolo (ex.: subset, arrow, \\alpha)…': 'Search symbol (e.g. subset, arrow, \\alpha)…', 'Clique para inserir no campo que você está editando. Fora de um campo, copia o código.': 'Click to insert into the field you are editing. Outside a field, it copies the code.',
    'Recentes': 'Recent', 'Os símbolos que você usar aparecem aqui.': 'The symbols you use appear here.', 'Letras gregas': 'Greek letters', 'Operadores': 'Operators', 'Relações': 'Relations', 'Setas': 'Arrows',
    'Conjuntos, lógica e números': 'Sets, logic and numbers', 'Cálculo e funções': 'Calculus and functions', 'Estruturas (modelos)': 'Structures (templates)', 'Delimitadores': 'Delimiters', 'Fontes e texto': 'Fonts and text',
    'Pontos, espaços e acentos': 'Dots, spaces and accents', 'Matrizes e sistemas': 'Matrices and systems', 'Símbolos raros e diversos': 'Rare and miscellaneous symbols',
    // adicionar campo (modelos)
    'Buscar modelo (ex.: teorema, lista, figura)…': 'Search template (e.g. theorem, list, figure)…', 'em branco': 'blank', 'Equação numerada': 'Numbered equation', 'equation com rótulo': 'equation with label', 'Texto': 'Text',
    'Parágrafo de introdução': 'Introduction paragraph', 'apresenta o tema e o objetivo': 'presents the topic and the goal', 'Parágrafo com fórmula': 'Paragraph with formula', 'texto com $…$ no meio': 'text with $…$ in the middle',
    'Parágrafo com referências': 'Paragraph with references', 'Observação em texto': 'Remark in text', 'destaque sem ambiente': 'highlight without an environment', 'itemize com 3 itens': 'itemize with 3 items', 'enumerate com 3 itens': 'enumerate with 3 items',
    'Lista (i), (ii), (iii)': 'List (i), (ii), (iii)', 'itens com numeração romana': 'items with roman numerals', 'Enunciados': 'Statements', '[Nome] e \\label para citar depois': '[Name] and \\label to cite later', 'enunciado seguido da prova': 'statement followed by its proof',
    'enunciado e resolução': 'statement and solution', 'ambiente proof': 'proof environment', 'Seção com introdução': 'Section with introduction', 'título + parágrafo de abertura': 'title + opening paragraph', 'Fórmulas': 'Formulas', 'Equação sem número': 'Unnumbered equation',
    'em destaque, \\[ … \\]': 'display, \\[ … \\]', 'Equações alinhadas': 'Aligned equations', 'align, uma por linha': 'align, one per line', 'Definição por casos': 'Definition by cases', 'chave com condições': 'brace with conditions', 'Matriz 2×2': '2×2 matrix',
    'pmatrix em destaque': 'pmatrix in display', 'imagem com legenda e rótulo': 'image with caption and label', '2 colunas com legenda': '2 columns with caption', 'Resumo': 'Abstract', 'ambiente abstract': 'abstract environment', 'Citação': 'Quote',
    'trecho recuado (quote)': 'indented passage (quote)', 'Comentário': 'Comment', 'não aparece no PDF': 'does not appear in the PDF', 'Quebra de página': 'Page break', 'Novo item': 'New item',
    // novo documento
    'Novo documento': 'New document', 'Escolha um modelo — a miniatura mostra como ele aparece no Visual': 'Choose a template — the thumbnail shows how it appears in the Visual', 'Fechar (Esc)': 'Close (Esc)', 'Básicos': 'Basic',
    'Artigos e periódicos': 'Articles and journals', 'Livros, relatórios e teses': 'Books, reports and theses', 'Apresentações': 'Presentations', 'Aulas, provas e listas': 'Classes, exams and exercise lists', 'Cartas e outros': 'Letters and others',
    'Em branco': 'Blank', 'Arquivo totalmente vazio, sem nenhuma linha.': 'Completely empty file, with no lines at all.', 'Mínimo': 'Minimal', 'Só o \\documentclass e o corpo do documento vazio.': 'Just the \\documentclass and an empty document body.',
    'Artigo': 'Article', 'Título, resumo, seções, enunciados e referências.': 'Title, abstract, sections, statements and references.', 'Artigo em duas colunas': 'Two-column article', 'Formato de periódico, com resumo largo no alto.': 'Journal format, with a wide abstract at the top.',
    'AMS (amsart)': 'AMS (amsart)', 'Artigo de matemática no estilo da American Mathematical Society.': 'Mathematics article in the American Mathematical Society style.', 'IEEE (conferência)': 'IEEE (conference)', 'IEEE (periódico)': 'IEEE (journal)',
    'Springer (LNCS)': 'Springer (LNCS)', 'Relatório': 'Report', 'Livro': 'Book', 'Tese ou dissertação': 'Thesis or dissertation', 'Apresentação': 'Presentation', 'Carta': 'Letter', 'Currículo': 'Résumé', 'Pôster científico': 'Scientific poster', 'Memorando / ofício': 'Memo / official letter',
    'Notas de aula': 'Lecture notes', 'Lista de exercícios': 'Exercise list', 'Prova': 'Exam', 'Resumo de congresso': 'Conference abstract', 'Idioma': 'Language', '(opcional)': '(optional)', 'Autor': 'Author', 'Cancelar': 'Cancel', 'Criar': 'Create',
    // botões das janelas de edição e avisos fixos
    'Aplicar': 'Apply', 'Excluir': 'Delete', 'Ctrl+Enter aplica · Esc cancela': 'Ctrl+Enter applies · Esc cancels', 'Fórmula': 'Formula', 'em destaque': 'display', 'no texto': 'inline', 'Citação ▾ ': 'Citation ▾',
    'Mostrar no TeX': 'Show in TeX', 'Mostrar no PDF': 'Show in PDF', 'Copiar': 'Copy', 'Mudar o tipo deste campo (ex.: Definição → Exemplo), mantendo o conteúdo': 'Change this field’s type (e.g. Definition → Example), keeping the content',
    'Problemas': 'Problems', 'Avisos': 'Warnings', '❝ Referências': '❝ References', 'Referências': 'References', 'Mostrar mais': 'Show more', 'Compilando…': 'Compiling…', 'PDF pronto': 'PDF ready', 'Erro na compilação': 'Compilation error', 'aberto': 'opened', 'Código aplicado ao documento.': 'Code applied to the document.',
    'PDF atualizado.': 'PDF refreshed.', 'PDF: ainda não compilado': 'PDF: not compiled yet', 'PDF: compilando o documento inteiro…': 'PDF: compiling the whole document…', 'PDF: erro na compilação': 'PDF: compilation error',
    'Pacotes LaTeX que faltarem': 'Missing LaTeX packages', 'Perguntar': 'Ask', 'Instalar sozinho': 'Install automatically', 'Não instalar': 'Do not install', 'Faltam pacotes LaTeX': 'LaTeX packages are missing',
    'Para compilar, este documento precisa de pacotes que ainda não estão instalados neste computador:': 'To compile, this document needs packages that are not installed on this computer yet:',
    'Instalar sozinho nas próximas vezes (sem perguntar)': 'Install automatically next time (do not ask)', 'Agora não': 'Not now', 'Instalar e compilar': 'Install and compile', 'Instalando pacotes…': 'Installing packages…',
    'O LaTeX não está instalado': 'LaTeX is not installed', 'Fechar': 'Close', 'Abrir a página de download do MiKTeX': 'Open the MiKTeX download page',
    'Imagem copiada': 'Image copied', 'Nenhum modelo encontrado.': 'No template found.',
    // áreas, barra de formatação e painel Ferramentas (acrescentado em 15/12/2026 para a documentação em inglês)
    'Biblioteca': 'Library', 'Documento': 'Document', 'Gráfico': 'Graphics', 'Animação': 'Animation', 'Pastas': 'Folders',
    '☰ Lista ▾': '☰ List ▾', '＋ Inserir ▾': '＋ Insert ▾', 'Formato ▾': 'Format ▾', 'Referências ▾': 'References ▾', '🛠 Ferramentas': '🛠 Tools',
    '🔎 Revisar': '🔎 Review', '∑ Calcular': '∑ Calculate', '🧮 Álgebra': '🧮 Algebra', '✓ Conferir': '✓ Check', '📈 Gráfico': '📈 Graph', '📁 Projeto': '📁 Project',
    '⇄ Converter': '⇄ Convert', '📚 Tabelas': '📚 Tables', '✎ Gramática': '✎ Grammar', '📎 Transferência': '📎 Transfer', '🌐 Tradução': '🌐 Translation', '🤖 IA': '🤖 AI',
    '✓ Conferir contas': '✓ Check calculations', 'Bloco / seleção': 'Block / selection', 'Documento todo': 'Whole document', 'fórmulas no meio do texto': 'formulas inside the text',
    'reais quaisquer': 'any real', 'Só erros': 'Errors only', 'Conferir de novo': 'Check again',
    'Escolha “Bloco / seleção” ou “Documento todo” para conferir as contas.': 'Choose “Block / selection” or “Whole document” to check the calculations.',
    'SymPy: álgebra, potências, frações, funções, somas e integrais simples': 'SymPy: algebra, powers, fractions, functions, sums and simple integrals',
    'Operação': 'Operation', 'Variável': 'Variable', 'passo a passo': 'step by step', 'Calcular': 'Calculate',
    'Sem título · ainda sem arquivo': 'Untitled · no file yet', '💾 Salvar': '💾 Save', '＋ Novo': '＋ New', '📂 Abrir': '📂 Open', 'Salvar automaticamente': 'Autosave',
    '✏ Desenho': '✏ Drawing', 'ƒ Função': 'ƒ Function', '🧪 Simulação': '🧪 Simulation', '🐍 Python': '🐍 Python', '🧩 TikZ Editor': '🧩 TikZ Editor',
    'Novo': 'New', 'Controle deslizante': 'Slider', 'passo': 'step', 'Função y = f(x)': 'Function y = f(x)', 'x de': 'x from', 'Curvas': 'Curves', 'Pontos': 'Points', 'Retas': 'Lines',
    'Formas': 'Shapes', 'grade': 'grid', 'eixos iguais': 'equal axes', '⤓ Inserir TikZ': '⤓ Insert TikZ', 'Adicionar': 'Add', 'Localizar no Visual': 'Locate in Visual', 'Localizar no TeX': 'Locate in TeX', 'Sobre o WTeX': 'About WTeX', 'ⓘ Sobre o WTeX': 'ⓘ About WTeX', 'Sobre': 'About', 'Licença': 'License', 'Terceiros': 'Third parties', 'Este computador': 'This computer', 'Atualização': 'Updates',
    'Repositório': 'Repository', 'Autoria': 'Author', 'Contato': 'Contact', 'Copiar': 'Copy', 'Abrir a ajuda': 'Open Help', 'Buscar atualização': 'Check for updates',
    'será divulgado aqui quando o projeto for publicado': 'will be shown here when the project is published',
    'Editor de LaTeX com modos Visual, Híbrido e TeX, gráficos 2D/3D, animações, ferramentas de cálculo e biblioteca de artigos (TexAnalyst), tudo rodando localmente.': 'LaTeX editor with Visual, Hybrid and TeX modes, 2D/3D graphics, animations, calculation tools and an article library (TexAnalyst), all running locally.',
    'AGPL-3.0-or-later (versão 3 ou posterior), com permissão adicional para o que o usuário gera': 'AGPL-3.0-or-later (version 3 or later), with an additional permission for what the user generates',
    'Tradução: modelos OPUS-MT empacotados pelo Argos Translate (CC-BY 4.0); CTranslate2 (MIT); SentencePiece (Apache-2.0)': 'Translation: OPUS-MT models packaged by Argos Translate (CC-BY 4.0); CTranslate2 (MIT); SentencePiece (Apache-2.0)',
    'Gramática: LanguageTool (LGPL-2.1), Harper (Apache-2.0)': 'Grammar: LanguageTool (LGPL-2.1), Harper (Apache-2.0)',
    'Verificação formal: Lean e Mathlib (Apache-2.0)': 'Formal verification: Lean and Mathlib (Apache-2.0)',
    'Vozes: Kokoro (Apache-2.0; instala phonemizer e eSpeak NG, GPL-3.0) e Piper (GPL-3.0; cada voz tem a própria licença)': 'Voices: Kokoro (Apache-2.0; installs phonemizer and eSpeak NG, GPL-3.0) and Piper (GPL-3.0; each voice has its own license)',
    'TikZ Editor de Dominik Peters (MIT)': 'TikZ Editor by Dominik Peters (MIT)', 'Lista completa: THIRD_PARTY.md': 'Full list: THIRD_PARTY.md', 'Desenvolvido com o Claude Code - Anthropic': 'Developed with Claude Code - Anthropic', 'Resumo': 'Summary',
    'Buscar atualização': 'Check for updates', 'Lendo…': 'Reading…', '⚙ Configurações do documento': '⚙ Document settings'
  };
  const REGRAS = [
    [/^Versão (.+?)(?: \(em desenvolvimento\))?$/, m => `Version ${m[1]}${/em desenvolvimento/.test(m[0]) ? ' (in development)' : ''}`],
    [/^(Copyright \(C\) \d{4} .+?)\. Software livre, sem nenhuma garantia\. O que você cria com o WTeX é seu\.$/, m => `${m[1]}. Free software, with no warranty. What you create with WTeX is yours.`],
    [/^PDF: (\d+) página(s?) · (última compilação|arquivo da pasta) em (.+)$/, (m) => `PDF: ${m[1]} page${m[2]} · ${m[3] === 'arquivo da pasta' ? 'file in the folder' : 'last compilation'} on ${m[4]}`],
    [/^(\d+) linhas?$/, m => `${m[1]} line${m[1] === '1' ? '' : 's'}`],
    [/^(.*) \((\d+) palavras suas\)\.$/, (m, t) => `${t(m[1])} (${m[2]} of your words).`],
    [/^salvo automaticamente às (.+)$/, m => `autosaved at ${m[1]}`],
    [/^(.+) com nome e rótulo$/, (m, t) => `${t(m[1])} with name and label`],
    [/^(.+) com demonstração$/, (m, t) => `${t(m[1])} with proof`],
    [/^(.+) com exemplo$/, (m, t) => `${t(m[1])} with example`],
    [/^(.+) com solução$/, (m, t) => `${t(m[1])} with solution`],
    [/^(.+) seguida de (.+)$/, (m, t) => `${t(m[1])} followed by ${m[2]}`],
    [/^Ir para o local de “(.+)”$/, m => `Go to the location of “${m[1]}”`],
    [/^Ir para a obra “(.+)”$/, m => `Go to the work “${m[1]}”`],
    [/^Abrir “(.+)” em nova guia$/, m => `Open “${m[1]}” in a new tab`],
    [/^Abrir a imagem “(.+)”$/, m => `Open the image “${m[1]}”`],
    [/^Documentação do pacote “(.+)”$/, m => `Documentation of the package “${m[1]}”`],
    [/^Abrir (.+\.bib) \(obra “(.+)”\)$/, m => `Open ${m[1]} (work “${m[2]}”)`],
    [/^Abrir (.+\.bib)$/, m => `Open ${m[1]}`]
  ];
  const traduzTxt = s => {
    const mt = /^(\s*)([\s\S]*?)(\s*)$/.exec(s), core = mt[2]; if (!core) return null;
    let r = EN[core];
    if (r === undefined) for (const [re, f] of REGRAS) { const m = re.exec(core); if (m) { r = f(m, c => (EN[c] !== undefined ? EN[c] : c)); break; } }
    return r === undefined ? null : mt[1] + r + mt[3];
  };
  const EXCL = '#papel, #cod, .rico, .ed-src, textarea, .katex, #pdf-paginas, #pdfwrap, #pdfwrap2, pre, code, .mj, math-field, [contenteditable=true], .dica-papel, .dica-ref, .ed-prev, script, style, .nd-previa, .nd-mini, .cw-wrap, svg, .mdisp';
  const orig = new WeakMap();          // nó de texto -> texto original; elemento -> { atributo: original }
  let ligado = false, fila = new Set();
  const fora = el => !el || (el.matches && el.matches(EXCL)) || (el.closest && el.closest(EXCL));

  function trataTexto(n) {
    const v = n.nodeValue; if (!/\p{L}/u.test(v)) return;
    const t = traduzTxt(v); if (t === null || t === v) return;
    if (!orig.has(n)) orig.set(n, v); n.nodeValue = t;
  }
  function trataEl(el) {
    for (const a of ['title', 'placeholder', 'aria-label']) {
      const v = el.getAttribute(a); if (!v) continue; const t = traduzTxt(v); if (t === null || t === v) continue;
      let o = orig.get(el); if (!o) orig.set(el, (o = {})); if (o[a] === undefined) o[a] = v; el.setAttribute(a, t);
    }
  }
  function varre(raiz) {
    if (raiz.nodeType === 3) { if (!fora(raiz.parentElement)) trataTexto(raiz); return; }
    if (raiz.nodeType !== 1 || fora(raiz)) return;
    trataEl(raiz);
    const w = document.createTreeWalker(raiz, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, { acceptNode: n => (n.nodeType === 1 && n.matches(EXCL) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
    let n; while ((n = w.nextNode())) { if (n.nodeType === 3) trataTexto(n); else trataEl(n); }
  }
  const obs = new MutationObserver(ms => {
    for (const m of ms) {
      if (m.type === 'childList') m.addedNodes.forEach(n => fila.add(n));
      else if (m.type === 'characterData') fila.add(m.target);
      else if (m.type === 'attributes') fila.add(m.target);
    }
    const f = fila; fila = new Set();          // direto, antes de pintar: nada aparece em português por um instante
    f.forEach(n => { try { if (n.isConnected) varre(n); } catch (e) { /* ignora */ } });
  });
  function restaura() {
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) {
      const o = orig.get(n); if (o === undefined) continue;
      if (n.nodeType === 3) n.nodeValue = o; else for (const a in o) n.setAttribute(a, o[a]);
      orig.delete(n);
    }
  }
  function liga(idioma) {
    const en = idioma === 'en';
    if (en === ligado) return;
    ligado = en; document.documentElement.lang = en ? 'en' : 'pt-BR';
    if (en) { varre(document.body); obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder', 'aria-label'] }); }
    else { obs.disconnect(); fila.clear(); restaura(); }
  }
  T.i18n = { liga, traduz: s => (ligado ? (traduzTxt(s) || s) : s), ativo: () => ligado, EN };
  liga(T.opc.idiomaUI || 'pt');
})();
