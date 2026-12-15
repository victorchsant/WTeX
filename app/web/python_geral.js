/* WTeX — aba Python (Wgeometry): plataforma geral da linguagem para testar códigos rápidos. Editor com coloração de sintaxe nas MESMAS cores do TeX (classes sx-*, paleta
   escolhida em “Aa ▾” da guia TeX), ▶ Rodar (Ctrl+Enter), saída do programa, imagens e vídeos gerados (png, gif, mp4) e exemplos. Roda no Python do WTeX
   (pelo servidor, wgeo_py/servico.py); sem foco em matplotlib nem pygame. */
(function (T) {
  'use strict';
  const root = document.querySelector('#p-desenho [data-p=py]'); if (!root) return;
  const SX = window.TexSintaxe, esc = T.esc;
  const ls = { get(k, d) { try { const v = localStorage.getItem('wtex_py_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('wtex_py_' + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } } };
  let aoMudarCb = null, timer = 0;

  /* ---------------------------------------------------------------- coloração: classes iguais às do TeX */
  const KW = new Set('and as assert async await break class continue del elif else except finally for global if in is nonlocal not or pass raise return try while with yield'.split(' '));
  const DEF = new Set(['def', 'class', 'import', 'from', 'lambda']);
  const CONST = new Set(['True', 'False', 'None', 'self', 'cls', 'Ellipsis']);
  const BUILT = new Set('print len range int float str list dict set tuple sum min max abs round sorted enumerate zip map filter open input type isinstance bool any all reversed divmod pow repr format iter next hash id dir vars getattr setattr hasattr callable super object bytes complex frozenset slice chr ord hex bin oct exec eval'.split(' '));
  const RE_ID = /[A-Za-z_][A-Za-z0-9_]*/y, RE_NUM = /(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)[jJ]?/y, RE_DECO = /@[A-Za-z_][\w.]*/y;
  function fimString(t, i, q) {          // i = depois da aspa de abertura; devolve o índice depois da aspa de fechamento
    const n = t.length, tri = q.length === 3;
    while (i < n) {
      const c = t[i];
      if (c === '\\') { i += 2; continue; }
      if (tri ? t.startsWith(q, i) : c === q) return i + q.length;
      if (!tri && c === '\n') return i;          // string simples sem fechar: termina na linha
      i++;
    }
    return n;
  }
  function tokens(t) {
    const out = [], n = t.length; let i = 0, depoisDe = '';
    const poe = (s, e, c) => { if (e > s && c) out.push([s, e, c]); };
    while (i < n) {
      const c = t[i];
      if (c === '#') { let j = t.indexOf('\n', i); if (j < 0) j = n; poe(i, j, 'c'); i = j; continue; }
      if (c === '"' || c === "'") { const q = t.startsWith(c.repeat(3), i) ? c.repeat(3) : c, e = fimString(t, i + q.length, q); poe(i, e, q.length === 3 ? 'v' : 'a'); i = e; depoisDe = ''; continue; }
      if (c === '@' && /^[ \t]*$/.test(t.slice(t.lastIndexOf('\n', i - 1) + 1, i))) { RE_DECO.lastIndex = i; const m = RE_DECO.exec(t); if (m) { poe(i, i + m[0].length, 's'); i += m[0].length; continue; } }
      if (/[A-Za-z_]/.test(c)) {
        RE_ID.lastIndex = i; const m = RE_ID.exec(t), id = m[0], fim = i + id.length;
        if (/^[rRbBuUfF]{1,2}$/.test(id) && (t[fim] === '"' || t[fim] === "'")) { const q = t.startsWith(t[fim].repeat(3), fim) ? t[fim].repeat(3) : t[fim], e = fimString(t, fim + q.length, q); poe(i, e, q.length === 3 ? 'v' : 'a'); i = e; continue; }
        let cl = '';
        if (depoisDe === 'def' || depoisDe === 'class') cl = 's';
        else if (DEF.has(id)) cl = 'd'; else if (KW.has(id)) cl = 'k'; else if (CONST.has(id)) cl = 'e'; else if (BUILT.has(id)) cl = 'f';
        else { let j = fim; while (t[j] === ' ') j++; if (t[j] === '(') cl = 'f'; }
        poe(i, fim, cl); depoisDe = (id === 'def' || id === 'class') ? id : ''; i = fim; continue;
      }
      if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(t[i + 1] || ''))) { RE_NUM.lastIndex = i; const m = RE_NUM.exec(t); if (m && m[0]) { poe(i, i + m[0].length, 'm'); i += m[0].length; depoisDe = ''; continue; } }
      if ('()[]{}'.includes(c)) { poe(i, i + 1, 'b'); i++; continue; }
      if ('+-*/%=<>!&|^~'.includes(c)) { poe(i, i + 1, 'x'); i++; depoisDe = ''; continue; }
      if (c !== ' ' && c !== '\t' && c !== '\n') depoisDe = '';
      i++;
    }
    return out;
  }

  /* ---------------------------------------------------------------- exemplos */
  const EXEMPLOS = [
    ['Olá, mundo', 'print("Olá, mundo!")\nfor i in range(1, 6):\n    print(i, i ** 2)\n'],
    ['Primos até 50', 'def primo(n):\n    if n < 2:\n        return False\n    return all(n % d for d in range(2, int(n ** 0.5) + 1))\n\nprint([n for n in range(50) if primo(n)])\n'],
    ['Fibonacci e razão áurea', 'a, b = 1, 1\nfor _ in range(15):\n    a, b = b, a + b\n    print(a, round(b / a, 6))\n'],
    ['SymPy: derivada e integral', 'import sympy as sp\n\nx = sp.symbols("x")\nf = sp.sin(x) * sp.exp(-x)\nprint("f\'(x) =", sp.simplify(sp.diff(f, x)))\nprint("∫ f dx =", sp.simplify(sp.integrate(f, x)))\nprint("lim x→0 sen(x)/x =", sp.limit(sp.sin(x) / x, x, 0))\n'],
    ['NumPy: estatística', 'import numpy as np\n\nrng = np.random.default_rng(1)\ndados = rng.normal(10, 2, 1000)\nprint("média  :", dados.mean().round(3))\nprint("desvio :", dados.std().round(3))\nprint("mediana:", np.median(dados).round(3))\n'],
    ['Gráfico (matplotlib)', 'import numpy as np\nimport matplotlib\nmatplotlib.use("Agg")\nimport matplotlib.pyplot as plt\n\nx = np.linspace(0, 2 * np.pi, 300)\nplt.plot(x, np.sin(x), label="sen x")\nplt.plot(x, np.cos(x), label="cos x")\nplt.legend()\nplt.grid(alpha=0.3)\nplt.savefig("grafico.png", dpi=110)\nprint("gráfico salvo")\n'],
    ['Entrada e erro de exemplo', '# os erros aparecem em vermelho, com a linha\nlista = [1, 2, 3]\nprint(lista[10])\n']
  ];

  /* ---------------------------------------------------------------- interface */
  root.innerHTML = `
    <div class="py-barra"><button type="button" class="btn sm primary" data-py="roda" title="Rodar (Ctrl+Enter)">▶ Rodar</button><button type="button" class="btn sm" data-py="para" title="Parar o programa">■ Parar</button>
      <select class="campo py-ex" title="Exemplos"><option value="">Exemplos…</option>${EXEMPLOS.map((e, i) => `<option value="${i}">${esc(e[0])}</option>`).join('')}</select>
      <button type="button" class="btn sm" data-py="novo" title="Limpar o editor">Novo</button><button type="button" class="btn sm" data-py="copia">Copiar</button><span class="grow"></span><span class="py-est muted small"></span></div>
    <div class="py-corpo">
      <div class="py-ed cw-wrap py-wrap"><pre class="cw-sx py-sx" aria-hidden="true"></pre><textarea class="cw-ta py-ta" spellcheck="false" placeholder="# escreva um código Python e rode com Ctrl+Enter"></textarea></div>
      <div class="py-div" title="Arraste para ajustar a altura da saída"></div>
      <div class="py-saida"><div class="py-cab"><b>Saída</b><span class="grow"></span><button type="button" class="btn sm" data-py="limpa">Limpar</button></div><pre class="py-log"></pre><div class="py-midia"></div></div>
    </div>`;
  const $ = s => root.querySelector(s), ta = $('.py-ta'), pre = $('.py-sx'), log = $('.py-log'), midia = $('.py-midia'), est = $('.py-est');
  ta.value = ls.get('codigo', EXEMPLOS[0][1]);
  const colore = () => { const v = ta.value; pre.innerHTML = SX.html(v, tokens(v), 0, v.length) + '\n '; pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; };
  const salva = () => { ls.set('codigo', ta.value); if (aoMudarCb) aoMudarCb(); };
  ta.addEventListener('input', () => { colore(); clearTimeout(timer); timer = setTimeout(salva, 600); });
  ta.addEventListener('scroll', () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; });
  ta.addEventListener('keydown', ev => {
    if (ev.key === 'Tab') {          // Tab/Shift+Tab: recuo de 4 espaços (também em várias linhas)
      ev.preventDefault(); const a = ta.selectionStart, b = ta.selectionEnd;
      if (a === b && !ev.shiftKey) { ta.setRangeText('    ', a, b, 'end'); }
      else { const ini = ta.value.lastIndexOf('\n', a - 1) + 1, trecho = ta.value.slice(ini, b), novo = ev.shiftKey ? trecho.replace(/^( {1,4}|\t)/gm, '') : trecho.replace(/^/gm, '    '); ta.setRangeText(novo, ini, b, 'select'); }
      ta.dispatchEvent(new Event('input'));
    } else if (ev.key === 'Enter' && !ev.ctrlKey) {          // mantém o recuo da linha de cima (+4 depois de “:”)
      const a = ta.selectionStart, linha = ta.value.slice(ta.value.lastIndexOf('\n', a - 1) + 1, a), rec = /^[ \t]*/.exec(linha)[0] + (/:\s*$/.test(linha) ? '    ' : '');
      if (rec) { ev.preventDefault(); ta.setRangeText('\n' + rec, a, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input')); }
    }
  });
  new ResizeObserver(colore).observe(ta);
  (function () {          // altura da saída ajustável
    const dv = $('.py-div'), sa = $('.py-saida'); let h = ls.get('alturaSaida', 230); sa.style.height = h + 'px';
    dv.addEventListener('pointerdown', ev => { ev.preventDefault(); dv.setPointerCapture(ev.pointerId); const y0 = ev.clientY, v0 = h; const mv = e => { h = Math.max(70, Math.min(root.clientHeight - 140, v0 - (e.clientY - y0))); sa.style.height = h + 'px'; }; const up = () => { dv.removeEventListener('pointermove', mv); dv.removeEventListener('pointerup', up); ls.set('alturaSaida', h); }; dv.addEventListener('pointermove', mv); dv.addEventListener('pointerup', up); });
  })();

  /* ---------------------------------------------------------------- execução */
  let rodando = false, relogio = 0, t0 = 0;
  const colorirSaida = linhas => linhas.map(l => (/Traceback|Error|Exception|^\s+File "/.test(l) ? `<span class="py-erro">${esc(l)}</span>` : esc(l))).join('\n');
  async function roda() {
    if (rodando) return; const codigo = ta.value; if (!codigo.trim()) return;
    log.textContent = ''; midia.innerHTML = ''; est.textContent = 'rodando…'; rodando = true; t0 = performance.now();
    const r = await T.post('/api/wg/rodar', { codigo, modo: 'script', segundos: 8, fps: 30 }).catch(e => ({ ok: false, erro: e.message }));
    if (r.ok === false) { rodando = false; est.textContent = ''; log.innerHTML = `<span class="py-erro">${esc(r.erro || 'não consegui rodar')}</span>`; return; }
    clearInterval(relogio); relogio = setInterval(async () => {
      const l = await (await fetch('/api/wg/log')).json().catch(() => null); if (!l) return;
      log.innerHTML = colorirSaida(l.log.filter(x => !/^iniciando|^Hello from the pygame|^pygame \d/.test(x))); log.scrollTop = log.scrollHeight;
      est.textContent = l.ativo ? 'rodando… ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s' : 'terminou em ' + ((performance.now() - t0) / 1000).toFixed(1) + ' s';
      if (!l.ativo) {
        clearInterval(relogio); rodando = false;
        midia.innerHTML = (l.saida || []).map(u => /\.mp4/i.test(decodeURIComponent(u)) ? `<video controls src="${u}"></video>` : `<img src="${u}" alt="">`).join('');
      }
    }, 350);
  }
  async function para() { await T.post('/api/wg/parar', {}).catch(() => {}); est.textContent = 'parado'; }
  root.addEventListener('click', ev => {
    const b = ev.target.closest('[data-py]'); if (!b) return; const a = b.dataset.py;
    if (a === 'roda') roda(); else if (a === 'para') para(); else if (a === 'limpa') { log.textContent = ''; midia.innerHTML = ''; est.textContent = ''; }
    else if (a === 'novo') { ta.value = ''; colore(); salva(); ta.focus(); } else if (a === 'copia') navigator.clipboard.writeText(ta.value).then(() => T.aviso('Copiado.', 1500));
  });
  root.addEventListener('change', ev => { if (ev.target.classList.contains('py-ex') && ev.target.value !== '') { ta.value = EXEMPLOS[+ev.target.value][1]; ev.target.value = ''; colore(); salva(); } });
  root.addEventListener('keydown', ev => { if (ev.ctrlKey && ev.key === 'Enter') { ev.preventDefault(); roda(); } });

  const exporta = () => ta.value;
  const importa = s => { ta.value = s || ''; colore(); ls.set('codigo', ta.value); };
  const mostra = () => { colore(); setTimeout(() => { colore(); ta.focus({ preventScroll: true }); }, 30); };
  T.pythonGeral = { mostra, exporta, importa, aoMudar: cb => { aoMudarCb = cb; }, roda };
})(window.WTeX);
