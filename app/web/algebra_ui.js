/* WTeX — Ferramentas > Álgebra: Giac, Maxima e PARI/GP (os que rodam no Windows sem WSL).
   Operações prontas (o comando de cada linguagem é montado pelo servidor, algebra.py, e mostrado para a pessoa ver e editar), comparação
   dos resultados com a ajuda do Giac, modo livre e a tela de instalar/remover cada programa. */
(function (T) {
  'use strict';
  const esc = T.esc;
  const NOMES = { giac: 'Giac', maxima: 'Maxima', pari: 'PARI/GP' }, ORDEM = ['giac', 'maxima', 'pari'];
  const pede = async (rota, corpo) => { const r = await fetch('/api/algebra/' + rota, corpo === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) }); return r.json(); };
  const ls = { get(k, d) { try { const v = localStorage.getItem('wtex_alg_' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('wtex_alg_' + k, JSON.stringify(v)); } catch (e) { /* sem armazenamento */ } } };

  /* ------------------------------------------------------------------ Giac (no navegador) */
  let G = null, seq = 0;
  function giacLiga() {
    if (G) return G.pronto;
    const w = new Worker('algebra_giac_worker.js'), espera = new Map();
    const meu = { w, espera };
    meu.pronto = new Promise((ok, no) => {
      const limite = setTimeout(() => no(new Error('o Giac não respondeu ao iniciar')), 90000);
      w.onerror = e => { clearTimeout(limite); no(new Error('não consegui carregar o Giac: ' + (e.message || 'erro'))); giacDesliga(); };
      w.onmessage = ev => {
        const d = ev.data;
        if (d.pronto) { clearTimeout(limite); ok(meu); return; }
        if (d.falhou) { clearTimeout(limite); no(new Error(d.falhou)); giacDesliga(); return; }
        const f = espera.get(d.id); if (f) { espera.delete(d.id); f(d); }
      };
    });
    G = meu; return meu.pronto;
  }
  function giacDesliga() { if (G) { G.w.terminate(); G = null; } }
  /** roda uma lista de comandos em sequência; devolve {r: [textos], ms} */
  async function giacRoda(comandos, segundos) {
    const g = await giacLiga(), id = ++seq;
    return new Promise((ok, no) => {
      const limite = setTimeout(() => { g.espera.delete(id); giacDesliga(); no(new Error('Passou do limite de ' + (segundos || 60) + ' s e foi interrompido.')); }, (segundos || 60) * 1000);
      g.espera.set(id, d => { clearTimeout(limite); if (d.erro) { giacDesliga(); no(new Error(d.erro)); } else ok(d); });
      g.w.postMessage({ id, comandos });
    });
  }
  const semAspas = s => String(s || '').replace(/^"([\s\S]*)"$/, '$1');
  const erroGiac = s => /(^|[\s"])(GIAC_ERROR|Error:|Erreur)|Bad Argument|syntax error|: parser/i.test(s);
  async function calculaGiac(cmd, hipoteses) {
    const vars = [], antes = hipoteses.map(h => { const m = /^\s*([A-Za-z]\w*)/.exec(h); if (m) vars.push(m[1]); return 'assume(' + h + ')'; });
    const d = await giacRoda(antes.concat(['wtexr:=(' + cmd + ')', 'wtexr', 'latex(wtexr)', 'purge(wtexr)'], vars.map(v => 'purge(' + v + ')')), 60);
    const n = antes.length; let texto = semAspas(d.r[n + 1]);
    const primeiro = d.r[n];
    if (texto === 'undef') return { ok: false, erro: 'O Giac não conseguiu (respondeu "undef"): confira a escrita e as hipóteses.', segundos: d.ms / 1000, cmd };
    if (erroGiac(primeiro) || erroGiac(texto)) return { ok: false, erro: semAspas(erroGiac(primeiro) ? primeiro : texto), segundos: d.ms / 1000 };
    let latex = semAspas(d.r[n + 2]);
    // em alguns resultados o Giac acrescenta o valor aproximado ("exp(1)=2.718…"): fica só a forma exata
    const aprox = /([^<>!:=])=\s*-?\d+\.\d+(?:e[+-]?\d+)?$/;
    if (!/^(solve|desolve)\(/.test(cmd) && aprox.test(texto)) { texto = texto.replace(aprox, '$1'); latex = latex.replace(/\s*=\s*-?\d+\.\d+.*$/, ''); }
    return { ok: true, texto, latex: erroGiac(latex) ? '' : latex, segundos: d.ms / 1000, cmd };
  }

  /* ------------------------------------------------------------------ comparação */
  const paraGiac = s => String(s).replace(/%pi\b/g, 'pi').replace(/%e\b/g, 'e').replace(/%i\b/g, 'i').replace(/\bPi\b/g, 'pi').replace(/\bI\b/g, 'i').replace(/\binf\b/g, 'infinity').replace(/\bminf\b/g, '(-infinity)').replace(/\+oo\b/g, 'infinity').replace(/-oo\b/g, '(-infinity)');
  const COMPARAVEIS = new Set(['simplificar', 'expandir', 'fatorar', 'derivar', 'integrar', 'definida', 'limite', 'determinante', 'mdc', 'taylor']);
  const PONTOS = [0.3137, 0.7261, 1.4142];
  /** compara dois resultados: {nivel: 'igual'|'pontos'|'diferente'|'nao', texto} */
  async function compara(operacao, campos, a, b) {
    const x = (campos.var || 'x').trim();
    const ea = paraGiac(a), eb = paraGiac(b);
    if ([ea, eb].some(t => /[\[\]{}=;]|matrix|O\(|integrate\(|int\(|limit\(|diff\(/.test(t))) return { nivel: 'formato', texto: 'não comparado (resposta em formato de lista ou tabela, ou conta não resolvida)' };
    const dif = '((' + ea + ')-(' + eb + '))', alvo = operacao === 'integrar' ? 'diff(' + dif + ',' + x + ')' : dif;          // primitivas podem diferir por uma constante
    const extra = operacao === 'integrar' ? ' (a menos de uma constante)' : '';
    const d = await giacRoda(['simplify(' + alvo + ')'], 40), s = semAspas(d.r[0]);
    if (/^(0|0\.0*)$/.test(s)) return { nivel: 'igual', texto: 'equivalentes' + extra + ': o Giac simplificou a diferença a 0' };
    const vals = await giacRoda(PONTOS.map(p => 'evalf(subst(' + alvo + ',' + x + '=' + p + '))'), 40);
    const nums = vals.r.map(v => Number(semAspas(v)));
    if (nums.every(v => Number.isFinite(v) && Math.abs(v) < 1e-8)) return { nivel: 'pontos', texto: 'iguais nos 3 pontos de teste' + extra + ' (a simplificação simbólica não chegou a 0)' };
    if (nums.some(v => Number.isFinite(v) && Math.abs(v) > 1e-6)) return { nivel: 'diferente', texto: 'DIFERENTES nos pontos de teste' + extra + ': confira as hipóteses e o domínio' };
    return { nivel: 'nao', texto: 'não consegui decidir se são equivalentes' };
  }

  /* ------------------------------------------------------------------ a guia */
  const ROTULOS = { expr: 'expressão', var: 'variável', ordem: 'ordem', a: 'a (ou ponto)', b: 'b' };
  const DICAS = {
    sistema: ['equações, separadas por ;', '2*a+b=3; a+3*b=5'], edo: ["equação em y, y' e y''", "y''+y=0"], determinante: ['matriz: colunas com vírgula, linhas com ;', '1,2; 3,4'], inversa: ['matriz: colunas com vírgula, linhas com ;', '2,1; 1,2'],
    autovalores: ['matriz: colunas com vírgula, linhas com ;', '2,1; 1,2'], fatorar_inteiro: ['número inteiro (pode usar contas)', '2^64-1'], primo: ['número inteiro (pode usar contas)', '2^61-1'], resolver: ['equação', 'x^2-5*x+6=0'], mdc: ['', '']
  };
  function abaAlgebra(c, ajuda) {
    c.classList.add('alg');
    c.innerHTML = `<div class="nota">Giac, Maxima e PARI/GP fazem a mesma conta e o WTeX compara. Escreva como numa calculadora: <code>x^2*sin(x)</code>, <code>pi</code>, <code>e^x</code>, <code>inf</code>, <code>ln(x)</code>. Tudo roda no seu computador.</div>
      <div class="alg-form">
        <label class="alg-l">Operação <select class="campo alg-op"></select></label>
        <label class="alg-l alg-c" data-k="expr"><span>expressão</span><textarea class="campo alg-expr" rows="2" spellcheck="false"></textarea></label>
        <div class="alg-lin">${['var', 'ordem', 'a', 'b'].map(k => `<label class="alg-l alg-c" data-k="${k}"><span>${ROTULOS[k]}</span><input class="campo" data-campo="${k}" spellcheck="false"></label>`).join('')}</div>
        <label class="alg-l alg-hip">hipóteses (opcional) <input class="campo alg-hipo" spellcheck="false" placeholder="a > 0; n > 0" title="Separe com ; — usadas pelo Maxima e pelo Giac"></label>
        <div class="alg-motores"></div>
        <div class="row"><button type="button" class="btn sm primary alg-go">Calcular</button><button type="button" class="btn sm alg-para" hidden>Parar o Giac</button><span class="muted small alg-est"></span></div>
      </div>
      <div class="alg-comp" aria-live="polite"></div><div class="alg-res"></div>
      <details class="alg-livre"><summary>Modo livre (escrever na linguagem de um programa)</summary>
        <div class="row"><select class="campo alg-lm">${ORDEM.map(m => `<option value="${m}">${NOMES[m]}</option>`).join('')}</select><button type="button" class="btn sm primary alg-lgo">Rodar (Ctrl+Enter)</button><button type="button" class="btn sm alg-lre" title="Esquece as variáveis definidas no Giac">Reiniciar o Giac</button></div>
        <textarea class="campo alg-lcod" rows="6" spellcheck="false" placeholder="Maxima:  f(t) := t^2$ diff(f(x), x);&#10;PARI:    factor(2^64-1)&#10;Giac:    factor(x^4-1)"></textarea>
        <pre class="alg-lsai" hidden></pre>
        <div class="muted small">No Giac as variáveis ficam guardadas entre uma execução e outra; no Maxima e no PARI cada execução começa do zero. O PARI roda no modo seguro dele. O Maxima não tem modo protegido: a guia recusa comandos de arquivos e programas, mas isso evita acidentes, não é uma proteção completa. Rode só o que você entende.</div>
      </details>
      <details class="alg-progs"><summary>Programas (instalar, remover, licenças)</summary><div class="alg-lista"></div></details>`;
    const $ = s => c.querySelector(s);
    let est = null, relogio = 0, ultimo = null;
    const instalado = m => !!(est && est.programas.find(p => p.id === m && p.instalado));
    function campos() { const v = { expr: $('.alg-expr').value }; c.querySelectorAll('[data-campo]').forEach(i => { v[i.dataset.campo] = i.value; }); return v; }
    function ajustaCampos() {
      const op = $('.alg-op').value, def = est.operacoes.find(o => o.id === op), usa = new Set(def.campos), d = DICAS[op];
      c.querySelectorAll('.alg-c').forEach(l => { l.hidden = !usa.has(l.dataset.k); });
      $('.alg-c[data-k=expr] span').textContent = d && d[0] ? d[0] : 'expressão'; $('.alg-expr').placeholder = d && d[1] ? d[1] : 'x^2*sin(x)';
      $('.alg-c[data-k=var] span').textContent = op === 'sistema' ? 'variáveis (com vírgula)' : 'variável';
      $('.alg-c[data-k=a] span').textContent = op === 'definida' ? 'de' : op === 'mdc' ? 'primeiro número' : 'ponto';
      $('.alg-c[data-k=b] span').textContent = op === 'mdc' ? 'segundo número' : 'até';
      const v = c.querySelector('[data-campo=var]'); if (op === 'sistema' && /^\w?$/.test(v.value)) v.value = 'a, b'; else if (op !== 'sistema' && v.value.includes(',')) v.value = 'x';
      $('.alg-hip').hidden = /inteiro|primo|mdc|determinante|inversa|autovalores/.test(op);
    }
    function motores() {
      const marc = ls.get('motores', {});
      $('.alg-motores').innerHTML = ORDEM.map(m => { const tem = instalado(m); return `<label class="ck${tem ? '' : ' alg-falta'}" title="${tem ? '' : 'Não instalado: veja “Programas”'}"><input type="checkbox" data-motor="${m}" ${tem && marc[m] !== false ? 'checked' : ''} ${tem ? '' : 'disabled'}> ${NOMES[m]}</label>`; }).join('')
        + (est.programas.some(p => p.instalado) ? '' : '<button type="button" class="btn sm primary alg-abre-progs">Instalar um programa</button>');
    }
    /* ---- lista de programas ---- */
    function listaProgs() {
      $('.alg-lista').innerHTML = `<div class="muted small">Nada vem junto com o WTeX: cada um é baixado da fonte oficial só quando você pede, em versão fixa e conferida (tamanho e SHA-256). Disco livre: <b>${est.disco_livre_gb} GB</b>.</div>`
        + est.programas.map(p => { const j = p.job, rod = j && j.estado === 'rodando';
          return `<div class="alg-prog"><div><b>${esc(p.nome)}</b> <span class="muted small">${esc(p.versao)} · ${esc(p.licenca)}</span><div class="muted small">${esc(p.para)}. Baixa ${esc(p.baixa)}; ocupa ${esc(p.ocupa)}. <a href="${esc(p.site)}" target="_blank" rel="noopener">site oficial</a></div>
            ${rod ? `<div class="alg-barra"><i style="width:${Math.round(100 * (j.fracao || 0))}%"></i></div><div class="small">${esc(j.texto)}</div>` : j && j.estado === 'erro' ? `<div class="small alg-erro">${esc(j.texto)}</div>` : ''}
            ${p.instalado && !p.proprio ? `<div class="muted small">Usando o que já está no computador: <code>${esc(p.onde)}</code></div>` : ''}
            ${p.id === 'maxima' && !p.instalado && !est.sete_zip ? '<div class="muted small">Para a instalação sem administrador é preciso o 7-Zip. Sem ele, use o instalador oficial: o WTeX encontra o Maxima sozinho.</div>' : ''}</div>
            <div>${rod ? `<button type="button" class="btn sm" data-canc="${p.id}">Cancelar</button>` : p.instalado ? (p.proprio ? `<button type="button" class="btn sm" data-rem="${p.id}">Remover</button>` : '<span class="small">✓ instalado</span>') : `<button type="button" class="btn sm primary" data-inst="${p.id}">Baixar e instalar</button>`}</div></div>`; }).join('');
    }
    async function atualiza() {
      try { est = await pede('estado'); } catch (e) { $('.alg-est').textContent = 'Não consegui falar com o programa: ' + e.message; return; }
      if (!$('.alg-op').options.length) {
        $('.alg-op').innerHTML = est.operacoes.map(o => `<option value="${o.id}">${esc(o.nome)}</option>`).join('');
        const g = ls.get('form', {});
        if (g.op) $('.alg-op').value = g.op;
        $('.alg-expr').value = g.expr === undefined ? 'x^2*sin(x)' : g.expr; $('.alg-hipo').value = g.hip || '';
        c.querySelectorAll('[data-campo]').forEach(i => { i.value = (g.campos || {})[i.dataset.campo] || { var: 'x', ordem: '', a: '0', b: '1' }[i.dataset.campo]; });
        if ($('.alg-op').selectedIndex < 0) $('.alg-op').value = 'integrar'; else if (!g.op) $('.alg-op').value = 'integrar';
        if (!est.programas.some(p => p.instalado)) $('.alg-progs').open = true;
      }
      ajustaCampos(); motores(); listaProgs();
      clearTimeout(relogio); if (est.programas.some(p => p.job && p.job.estado === 'rodando') && c.isConnected) relogio = setTimeout(atualiza, 1200);
    }
    /* ---- calcular ---- */
    function cartao(m) {
      let el = $(`.alg-res [data-m="${m}"]`);
      if (!el) { el = document.createElement('div'); el.className = 'alg-cartao'; el.dataset.m = m; $('.alg-res').appendChild(el); }
      return el;
    }
    function mostra(m, r) {
      const el = cartao(m), t = r.segundos !== undefined ? `<span class="muted small">${r.segundos < 1 ? Math.round(r.segundos * 1000) + ' ms' : r.segundos.toFixed(1) + ' s'}</span>` : '';
      el.className = 'alg-cartao' + (r.ok ? '' : r.nao ? ' nao' : ' erro');
      el.innerHTML = `<div class="alg-cab"><b>${NOMES[m]}</b> ${t}${r.nota ? ` <span class="muted small">(${esc(r.nota)})</span>` : ''}</div>`
        + (r.ok ? `<div class="alg-math"></div><pre class="alg-txt">${esc(r.texto)}</pre><div class="row">${r.latex ? '<button type="button" class="btn sm primary" data-a="ins">Inserir no documento</button><button type="button" class="btn sm" data-a="cpl">Copiar LaTeX</button>' : ''}<button type="button" class="btn sm" data-a="cp">Copiar texto</button></div>`
          : `<div class="${r.nao ? 'muted small' : 'alg-erro'}">${esc(r.erro || 'não deu certo')}</div>`)
        + (r.cmd ? `<details><summary class="muted small">comando enviado</summary><pre class="alg-cmd">${esc(r.cmd)}</pre><button type="button" class="btn sm" data-a="edita">Editar no modo livre</button></details>` : '');
      if (r.ok && r.latex) { const mt = el.querySelector('.alg-math'); try { window.katex.render(r.latex, mt, { displayMode: true, throwOnError: true }); } catch (e) { mt.textContent = r.latex; mt.classList.add('alg-cru'); } }
      el._r = r;
    }
    async function calcula() {
      if (!est) return;
      const operacao = $('.alg-op').value, v = campos(), hip = $('.alg-hip').hidden ? '' : $('.alg-hipo').value, ms = [...c.querySelectorAll('[data-motor]:checked')].map(i => i.dataset.motor);
      if (!ms.length) return T.aviso('Marque (ou instale) pelo menos um programa.', 3500);
      ls.set('form', { op: operacao, expr: v.expr, hip, campos: v });
      const g = await pede('comandos', { operacao, campos: v });
      $('.alg-res').innerHTML = ''; $('.alg-comp').innerHTML = ''; $('.alg-comp').className = 'alg-comp';
      if (!g.ok) { $('.alg-res').innerHTML = `<div class="ferr-vazio">${esc(g.erro)}</div>`; return; }
      const meu = ultimo = {}; $('.alg-go').disabled = true; $('.alg-est').textContent = 'calculando…';
      const feitos = {};
      ms.forEach(m => { cartao(m).innerHTML = `<div class="alg-cab"><b>${NOMES[m]}</b> <span class="muted small">calculando…</span></div>`; });
      await Promise.all(ms.map(async m => {
        let r;
        try {
          const cm = g.comandos[m];
          if (cm.nao) r = { ok: false, nao: true, erro: cm.nao };
          else if (m === 'giac') { $('.alg-para').hidden = false; r = await calculaGiac(cm.cmd, hip.split(';').map(s => s.trim()).filter(Boolean).filter(h => !/["\\`$()]/.test(h))); r.cmd = cm.cmd; $('.alg-para').hidden = true; }
          else r = await pede('calcular', { motor: m, operacao, campos: v, hipoteses: hip });
        } catch (e) { r = { ok: false, erro: e.message }; $('.alg-para').hidden = true; }
        if (ultimo !== meu) return;
        feitos[m] = r; mostra(m, r);
      }));
      if (ultimo !== meu) return;
      $('.alg-go').disabled = false; $('.alg-est').textContent = '';
      const certos = ORDEM.filter(m => feitos[m] && feitos[m].ok);
      if (certos.length >= 2 && COMPARAVEIS.has(operacao) && instalado('giac')) {
        const cx = $('.alg-comp'); cx.textContent = 'comparando os resultados…';
        const linhas = []; let pior = 'formato'; const peso = { formato: -1, igual: 0, pontos: 1, nao: 2, diferente: 3 };
        for (let i = 1; i < certos.length; i++) {
          let r; try { r = await compara(operacao, v, feitos[certos[0]].texto, feitos[certos[i]].texto); } catch (e) { r = { nivel: 'nao', texto: 'não consegui comparar: ' + e.message }; }
          if (ultimo !== meu) return;
          linhas.push(`<div><b>${NOMES[certos[0]]} × ${NOMES[certos[i]]}:</b> ${esc(r.texto)}</div>`); if (peso[r.nivel] > peso[pior]) pior = r.nivel;
        }
        cx.className = 'alg-comp ' + pior; cx.innerHTML = linhas.join('');
      }
    }
    /* ---- modo livre ---- */
    async function livre() {
      const m = $('.alg-lm').value, cod = $('.alg-lcod').value, sai = $('.alg-lsai'); if (!cod.trim()) return;
      if (!instalado(m)) return T.aviso(NOMES[m] + ' não está instalado: veja “Programas”.', 3500);
      sai.hidden = false; sai.className = 'alg-lsai'; sai.textContent = 'calculando…';
      try {
        if (m === 'giac') { const linhas = cod.split('\n').map(s => s.trim()).filter(Boolean); const d = await giacRoda(linhas, 60); sai.textContent = d.r.map(semAspas).join('\n'); }
        else { const r = await pede('calcular', { motor: m, codigo: cod }); sai.textContent = r.ok ? r.texto || '(sem saída)' : (r.texto ? r.texto + '\n' : '') + r.erro; sai.classList.toggle('erro', !r.ok); }
      } catch (e) { sai.textContent = e.message; sai.classList.add('erro'); }
    }
    c.addEventListener('click', async ev => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.classList.contains('alg-go')) calcula();
      else if (b.classList.contains('alg-para')) { giacDesliga(); b.hidden = true; ultimo = null; $('.alg-go').disabled = false; $('.alg-est').textContent = 'interrompido'; }
      else if (b.classList.contains('alg-lgo')) livre();
      else if (b.classList.contains('alg-lre')) { giacDesliga(); T.aviso('Giac reiniciado.', 1800); }
      else if (b.classList.contains('alg-abre-progs')) { $('.alg-progs').open = true; $('.alg-progs').scrollIntoView({ block: 'nearest' }); }
      else if (b.dataset.inst) {
        const p = est.programas.find(x => x.id === b.dataset.inst);
        if (!window.confirm(`Baixar e instalar o ${p.nome} ${p.versao}?\n\nBaixa ${p.baixa} do site oficial (${p.site}); ocupa ${p.ocupa}.\nLicença: ${p.licenca}.\nDisco livre agora: ${est.disco_livre_gb} GB.`)) return;
        await pede('instalar', { id: p.id }); atualiza();
      } else if (b.dataset.canc) { await pede('cancelar', { id: b.dataset.canc }); atualiza(); }
      else if (b.dataset.rem) { if (!window.confirm('Remover este programa que o WTeX baixou?')) return; if (b.dataset.rem === 'giac') giacDesliga(); await pede('remover', { id: b.dataset.rem }); atualiza(); }
      else if (b.dataset.a) {
        const el = b.closest('.alg-cartao'), r = el && el._r; if (!r) return;
        if (b.dataset.a === 'ins') ajuda.inserir('$' + r.latex + '$', { emLinha: true });
        else if (b.dataset.a === 'cpl') ajuda.copia(r.latex);
        else if (b.dataset.a === 'cp') ajuda.copia(r.texto);
        else if (b.dataset.a === 'edita') { $('.alg-livre').open = true; $('.alg-lm').value = el.dataset.m; $('.alg-lcod').value = r.cmd + (el.dataset.m === 'maxima' ? ';' : ''); $('.alg-lcod').focus(); }
      }
    });
    c.addEventListener('change', ev => {
      if (ev.target.classList.contains('alg-op')) { ajustaCampos(); $('.alg-res').innerHTML = ''; $('.alg-comp').innerHTML = ''; $('.alg-comp').className = 'alg-comp'; }
      else if (ev.target.dataset.motor) { const m = ls.get('motores', {}); m[ev.target.dataset.motor] = ev.target.checked; ls.set('motores', m); }
    });
    c.addEventListener('keydown', ev => {
      if (ev.key !== 'Enter') return;
      if (ev.target.classList.contains('alg-lcod')) { if (ev.ctrlKey) { ev.preventDefault(); livre(); } return; }
      if (ev.target.closest('.alg-form') && ev.target.tagName !== 'SELECT' && (ev.target.tagName !== 'TEXTAREA' || ev.ctrlKey)) { ev.preventDefault(); calcula(); }
    });
    atualiza();
  }
  T.abaAlgebra = abaAlgebra;
  T.algebra = { giacRoda, calculaGiac, compara, desliga: giacDesliga };
})(window.WTeX);
