/* LRender (no WTeX) — modelos de projeto prontos: abertura, aulas de álgebra e cálculo, geometria, dados, Shorts 9:16 e encerramento.
   Cada modelo monta uma linha do tempo com os elementos já configurados (fórmulas, gráficos animados, caixas, transições); é só trocar os textos. */
(() => {
  'use strict';
  const T = (tipo, ini, dur, params, extra) => {
    const r = LR.registro[tipo]; const tr = r.audio ? 'A1' : (r.midia ? 'V1' : 'V2');
    const c = LR.novoClipe(tipo, tr, ini, Object.assign({ dur }, extra || {})); Object.assign(c.params, params || {}); return c;
  };
  const V = { largura: 1080, altura: 1920 };
  const M = [
    { id: 'abertura', grupo: 'Abertura e encerramento', icone: '🎬', nome: 'Abertura com título', desc: 'Título grande, faixa de subtítulo e transição final.', build: () => ({ clipes: [T('texto', 0.3, 5, { texto: 'Título do vídeo', tam: 120, anim: 'aparecer' }, { y: -80 }), T('legenda', 1.4, 4, { texto: 'Subtítulo · Seu nome', tam: 46 }, { y: 150 }), T('transicao', 4.6, 1.2, { estilo: 'fade' })] }) },
    { id: 'encerramento', grupo: 'Abertura e encerramento', icone: '👋', nome: 'Encerramento com resumo', desc: 'Lista dos pontos principais e agradecimento.', build: () => ({ clipes: [T('texto', 0.2, 9, { texto: 'Resumo', tam: 90 }, { y: -330 }), T('lista', 0.8, 8, { itens: 'Primeiro ponto importante\nSegundo ponto importante\nTerceiro ponto, com $f(x)=x^2$', tam: 58 }, { y: 20 }), T('legenda', 6, 4, { texto: 'Obrigado por assistir!', tam: 52 }, { y: 400 })] }) },
    { id: 'definicao', grupo: 'Aulas', icone: '📘', nome: 'Definição, exemplo e fórmula', desc: 'Caixa de destaque com a definição, depois um exemplo em passos.', build: () => ({ clipes: [T('destaque', 0.3, 9, { titulo: 'Definição', texto: 'Uma função $f$ é contínua em $a$ se $\\lim_{x\\to a} f(x)=f(a)$.', tam: 54 }, { y: -190 }), T('passos', 3.2, 8, { linhas: '\\lim_{x\\to 2}(x^2+1)\n=2^2+1\n=5', tam: 78 }, { y: 210 })] }) },
    { id: 'equacao', grupo: 'Aulas', icone: '🧮', nome: 'Resolver uma equação passo a passo', desc: 'Título e passos de equação com o passo atual em destaque.', build: () => ({ clipes: [T('texto', 0.2, 12, { texto: 'Resolva: x² − 5x + 6 = 0', tam: 76 }, { y: -330 }), T('passos', 1.2, 11, { linhas: 'x^2-5x+6=0\n(x-2)(x-3)=0\nx-2=0 \\ \\text{ou} \\ x-3=0\nx=2 \\ \\text{ou} \\ x=3', tam: 78 }, { y: 60 })] }) },
    { id: 'transformar', grupo: 'Aulas', icone: '⇄', nome: 'Transformar uma fórmula em outra', desc: 'Produto notável: (a+b)² vira a² + 2ab + b².', build: () => ({ clipes: [T('texto', 0.2, 6, { texto: 'Quadrado da soma', tam: 80 }, { y: -300 }), T('transformar', 1, 5, { a: '(a+b)^2', b: 'a^2+2ab+b^2', tam: 130 })] }) },
    { id: 'funcao', grupo: 'Cálculo', icone: '📈', nome: 'Gráfico de função com ponto percorrendo', desc: 'A curva é traçada e depois um ponto percorre o gráfico.', build: () => ({ clipes: [T('curva', 0.3, 4, { f: 'sin(x)', rotulo: 'f(x)=\\operatorname{sen}x' }, { y: -40 }), T('ponto', 4.3, 6, { f: 'sin(x)', rotulo: 'f(x)=\\operatorname{sen}x' }, { y: -40 }), T('formula', 4.6, 5, { latex: 'f(x)=\\operatorname{sen}x', tam: 80 }, { y: 420 })] }) },
    { id: 'tangente', grupo: 'Cálculo', icone: '↗', nome: 'Derivada: a tangente deslizando', desc: 'Reta tangente passeando pela parábola, com a fórmula da derivada.', build: () => ({ clipes: [T('tangente', 0.3, 8, { f: 'x^2/2' }, { y: -30 }), T('formula', 2, 6, { latex: "f'(x)=x", tam: 84 }, { y: 430 })] }) },
    { id: 'riemann', grupo: 'Cálculo', icone: '▥', nome: 'Integral: soma de Riemann', desc: 'Retângulos cada vez mais finos aproximando a área.', build: () => ({ clipes: [T('riemann', 0.3, 10, { f: 'x^2', niveis: '4, 8, 16, 32, 64' }, { y: -30 }), T('formula', 1, 8, { latex: '\\int_0^3 x^2\\,dx = 9', tam: 80 }, { y: 430 })] }) },
    { id: 'trigonometrico', grupo: 'Geometria', icone: '◔', nome: 'Círculo trigonométrico', desc: 'O ângulo gira e mostra seno e cosseno.', build: () => ({ clipes: [T('circulo', 0.3, 8, { graus: 50 }, { x: -260 }), T('lista', 1, 7, { itens: '$\\cos\\theta$ = abscissa\n$\\sin\\theta$ = ordenada\n$\\sin^2\\theta+\\cos^2\\theta=1$', tam: 52, larg: 900 }, { x: 560, y: 0 })] }) },
    { id: 'vetores', grupo: 'Geometria', icone: '⭢', nome: 'Vetores no plano', desc: 'Plano cartesiano com vetores e sua soma.', build: () => ({ clipes: [T('plano', 0.2, 10, {}, { y: -30 }), T('vetores', 1.5, 8, {}, { y: -30 }), T('legenda', 3, 7, { texto: 'Soma de vetores: regra do paralelogramo', tam: 44 }, { y: 460 })] }) },
    { id: 'barras', grupo: 'Dados', icone: '▮', nome: 'Gráfico de barras com destaque', desc: 'Barras animadas e uma caixa com a conclusão.', build: () => ({ clipes: [T('barras', 0.3, 8, { dados: 'Jan:3\nFev:7\nMar:5\nAbr:9' }, { y: -80 }), T('destaque', 3, 6, { titulo: 'Conclusão', texto: 'Abril foi o melhor mês.', tam: 48, larg: 900 }, { y: 400 })] }) },
    { id: 'contador', grupo: 'Dados', icone: '№', nome: 'Número que cresce', desc: 'Contador animado com legenda explicativa.', build: () => ({ clipes: [T('contador', 0.3, 5, { prefixo: 'n =', de: 0, ate: 1000, tam: 160 }, { y: -50 }), T('legenda', 1.2, 4, { texto: 'Quantidade de casos analisados', tam: 46 }, { y: 250 })] }) },
    { id: 'short-curiosidade', grupo: 'Shorts 9:16', icone: '📱', nome: 'Short: curiosidade matemática', desc: 'Formato vertical com gancho, fórmula e legenda.', build: () => ({ ...V, clipes: [T('texto', 0.2, 6, { texto: 'Você sabia?', tam: 130, larg: 900 }, { y: -560 }), T('formula', 1.2, 6, { latex: 'e^{i\\pi}+1=0', tam: 130 }, { y: -80 }), T('legenda', 3, 4, { texto: 'A identidade de Euler', tam: 56 }, { y: 520 })] }) },
    { id: 'short-formula', grupo: 'Shorts 9:16', icone: '📱', nome: 'Short: fórmula em destaque', desc: 'Uma fórmula grande com explicação curta em lista.', build: () => ({ ...V, clipes: [T('formula', 0.3, 8, { latex: 'a^2+b^2=c^2', tam: 150 }, { y: -420 }), T('lista', 1.5, 7, { itens: 'Teorema de Pitágoras\nVale em triângulos retângulos', tam: 56, larg: 900 }, { y: 300 })] }) }
  ];
  LR.MODELOS = M;

  LR.galeriaModelos = (aoEscolher) => {
    if (!document.getElementById('mod-css')) {
      const s = document.createElement('style'); s.id = 'mod-css';
      s.textContent = '#mod-fundo{position:fixed;inset:0;background:#0009;display:flex;align-items:center;justify-content:center;z-index:99}#mod-caixa{width:min(900px,94vw);max-height:86vh;background:var(--painel);border:1px solid var(--borda);border-radius:12px;display:flex;flex-direction:column}#mod-caixa header{display:flex;gap:10px;align-items:center;padding:12px 16px;border-bottom:1px solid var(--borda)}#mod-g{overflow:auto;padding:12px 16px}#mod-g h4{margin:12px 0 6px}#mod-grade{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}.mod-c{text-align:left;padding:12px;border-radius:10px;display:flex;flex-direction:column;gap:4px;min-height:110px}.mod-c .i{font-size:24px}.mod-c.sel{border-color:var(--azul);box-shadow:0 0 0 2px var(--azul)}';
      document.head.appendChild(s);
    }
    const f = document.createElement('div'); f.id = 'mod-fundo';
    const W = window.WModelos, prontas = [...new Set(M.map((m) => m.grupo))]; let dados = null, sel = M[0].id;          // as aulas completas (aulas.js) entram na frente
    f.innerHTML = `<div id="mod-caixa"><header><b>Modelos de projeto</b><span class="dica">escolha um e troque os textos</span><span class="esp"></span>${W.botoes()}<button id="mod-x">✕</button></header><div id="mod-g"></div><header style="border-top:1px solid var(--borda);border-bottom:0"><span class="esp"></span><button id="mod-cancela">Cancelar</button><button id="mod-ok" class="primario">Criar projeto</button></header></div>`;
    document.body.appendChild(f);
    const g = f.querySelector('#mod-g');
    const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const desenha = () => {
      dados = W.prepara('animacao', prontas, M, (m) => m.grupo);
      if (!dados.itens.some((m) => m.id === sel)) sel = dados.itens[0] ? dados.itens[0].id : null;
      g.innerHTML = dados.abas.map((gr) => `<h4>${esc(gr)}</h4><div id="mod-grade">${dados.itens.filter((m) => dados.naAba(m, gr)).map((m) => `<button class="mod-c${m.id === sel ? ' sel' : ''}" data-id="${esc(m.id)}" data-g="${esc(gr)}" style="position:relative"><span class="i">${m._meu ? '📄' : m.icone}</span><b>${esc(m.nome)}</b><span class="dica">${esc(m.desc)}</span>${W.botaoMais(m.id)}</button>`).join('') || '<span class="dica">Aba vazia: use “＋ De arquivo” ou o “⋯” de um modelo.</span>'}</div>`).join('');
    };
    desenha();
    /* modelo vindo de arquivo (projeto.json): a f(x) é executada como código, então só passa conta */
    const FUNCAO_OK = /^(?:\s|\d|[.,+\-*/^()]|\b(?:x|e|pi|sin|sen|cos|tan|tg|asin|acos|atan|sinh|cosh|tanh|log|ln|exp|sqrt|abs|pow|min|max|floor|ceil)\b)+$/i;
    const valida = (texto) => {
      let p; try { p = JSON.parse(texto); } catch (e) { return 'O arquivo não é um JSON válido.'; }
      if (!p || !Array.isArray(p.clipes) || !p.clipes.length) return 'Não é um projeto do Editor de Vídeo (falta a lista de clipes).';
      for (const c of p.clipes) {
        if (!c || !Object.prototype.hasOwnProperty.call(LR.registro, c.tipo)) return 'Tipo de elemento desconhecido: ' + String(c && c.tipo).slice(0, 30);
        const fx = (c.params || {}).f; if (fx != null && !FUNCAO_OK.test(String(fx))) return 'Há uma f(x) que não é só conta: ' + String(fx).slice(0, 40);
      }
      return '';
    };
    const doArquivo = (u) => ({ nome: u.nome, build: () => { const p = JSON.parse(u.conteudo), r = {}; for (const k of ['largura', 'altura', 'fps', 'fundo', 'fundo2', 'fundoTipo', 'fundoAngulo', 'trilhas', 'camera', 'clipes']) if (p[k] != null) r[k] = p[k]; return r; } });
    const fecha = () => f.remove(), ok = () => { const m = dados.itens.find((x) => x.id === sel); if (!m) return; fecha(); aoEscolher(m._meu ? doArquivo(m) : m); };
    f.addEventListener('click', (e) => {
      const mais = e.target.closest('[data-wm-mais]'); if (mais) return W.menu('animacao', prontas, dados.itens.find((m) => m.id === mais.dataset.wmMais), mais.closest('.mod-c').dataset.g, desenha);
      const wm = e.target.closest('[data-wm]');
      if (wm) return wm.dataset.wm === 'abas' ? W.organizar('animacao', prontas, desenha) : W.adicionar('animacao', { prontas, accept: '.json', valida }, (u) => { sel = u.id; desenha(); });
      if (e.target === f || e.target.id === 'mod-x' || e.target.id === 'mod-cancela') return fecha(); if (e.target.id === 'mod-ok') return ok(); const c = e.target.closest('.mod-c'); if (c) { sel = c.dataset.id; g.querySelectorAll('.mod-c').forEach((x) => x.classList.toggle('sel', x.dataset.id === sel)); }
    });
    f.addEventListener('dblclick', (e) => { if (e.target.closest('.mod-c') && !e.target.closest('[data-wm-mais]')) ok(); });
  };
})();
