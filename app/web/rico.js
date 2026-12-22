/* WTeX — modo de edição visual (sem código): o LaTeX de um bloco vira texto editável (HTML) e volta a LaTeX.
   Segurança: só se abre um bloco no modo visual se ele "dá a volta" sem perder nada (viavel); o que não cabe fica para o modo código. */
(function (G) {
  'use strict';
  const P = G.TexParser, R = G.TexRender;
  const fechaChave = P.fechaChave, fimAmbiente = P.fimAmbiente;

  const FMT = { textbf: 'b', textit: 'i', emph: 'em', textsl: 'i', underline: 'u', uline: 'u', texttt: 'code', textsc: 'sc', textrm: 'rm', textsf: 'sf' };
  const TAG_DE = { b: 'b', i: 'i', em: 'em', u: 'u', code: 'code', sc: 'span', rm: 'span', sf: 'span' };
  const ZW = String.fromCharCode(8204);             // marca invisível: "este travessão/aspa já era um caractere no texto original"
  const PROT = { '–': String.fromCharCode(3), '—': String.fromCharCode(4), '“': String.fromCharCode(5), '”': String.fromCharCode(6) };
  const OCULTOS = new Set(['noindent', 'indent', 'medskip', 'bigskip', 'smallskip', 'hfill', 'vfill', 'quad', 'qquad', 'centering', 'raggedright', 'raggedleft', 'clearpage', 'newpage', 'pagebreak', 'linebreak', 'newline']);
  const REF = /^(ref|eqref|autoref|cref|Cref|pageref|vref|nameref)$/, CITE = /^(cite|citep|citet|citealp|citeauthor|citeyear|parencite|textcite|nocite)$/;
  const LISTAS_BASE = ['itemize', 'enumerate', 'description'];
  const LISTAS = new Set(LISTAS_BASE);
  const AMB_CAIXA = new Set();          // caixas do documento (\newmdenv…) que se editam como texto corrido
  /** inclui os ambientes de lista do próprio documento (\newenvironment{lista}{\begin{list}…}) */
  function sincListas(ctx) {
    LISTAS.clear(); LISTAS_BASE.forEach(x => LISTAS.add(x)); AMB_CAIXA.clear();
    if (ctx && ctx.cfg && ctx.cfg.caixas) Object.keys(ctx.cfg.caixas).forEach(x => AMB_CAIXA.add(x));
    if (ctx && ctx.cfg && ctx.cfg.textEnvs) ctx.cfg.textEnvs.forEach(x => AMB_CAIXA.add(x));          // ambientes de texto do documento também se editam no texto
    if (ctx && ctx.cfg && ctx.cfg.listEnvs) ctx.cfg.listEnvs.forEach(x => LISTAS.add(x));
  }

  /* ------------------------------------------------------------ LaTeX -> árvore */
  function arg(s, j, b) {
    while (j < b && /[ \t]/.test(s[j])) j++;
    if (s[j] !== '{') return null;
    const f = fechaChave(s, j); if (f < 0 || f >= b) return null;
    return { a: j + 1, b: f, next: f + 1 };
  }
  function opc(s, j, b) {
    let k = j; while (k < b && /[ \t]/.test(s[k])) k++;
    if (s[k] !== '[') return null;
    const f = fechaChave(s, k, '[', ']'); if (f < 0 || f >= b) return null;
    return { a: k + 1, b: f, next: f + 1 };
  }
  function pushTexto(out, buf) {
    buf.split(/\n[ \t]*\n\s*/).forEach((p, k) => {
      if (k > 0) out.push({ t: 'par' });
      const t = p.replace(/\s+/g, ' ').replace(/[–—“”]/g, m => m + ZW).replace(/~/g, '\u00a0' + ZW).replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”');
      if (!t) return;
      const u = out[out.length - 1];
      if (u && u.t === 'txt') u.v += t; else out.push({ t: 'txt', v: t });
    });
  }

  /** s[a..b) -> lista de nós: txt, fmt, math, dmath, raw, ref, cite, label, br, par, lista */
  function lerTexto(s, a, b) {
    const out = []; let buf = '', i = a;
    const flush = () => { if (buf) { pushTexto(out, buf); buf = ''; } };
    const raw = (ini, fim, extra) => { flush(); out.push(Object.assign({ t: 'raw', src: s.slice(ini, fim) }, extra || {})); };
    while (i < b) {
      const c = s[i];
      if (c === '%') { let j = s.indexOf('\n', i); j = (j < 0 || j >= b) ? b : j + 1; raw(i, j, { com: true }); i = j; continue; }
      if (c === '$') {
        const dupla = s[i + 1] === '$', abre = dupla ? 2 : 1; let j = i + abre, ach = -1;
        while (j < b) { if (s[j] === '\\') { j += 2; continue; } if (s[j] === '$' && (!dupla || s[j + 1] === '$')) { ach = j; break; } j++; }
        if (ach > 0) { flush(); out.push({ t: dupla ? 'dmath' : 'math', src: s.slice(i + abre, ach), open: dupla ? '$$' : '$', close: dupla ? '$$' : '$' }); i = ach + abre; continue; }
        buf += '$'; i++; continue;                      // $ solto: texto (será escapado na volta)
      }
      if (c === '{') {
        const f = fechaChave(s, i);
        if (f < 0 || f >= b) { raw(i, i + 1); i++; continue; }
        raw(i, f + 1); i = f + 1; continue;            // grupo { … }: ficha (preservada como está)
      }
      if (c === '}') { raw(i, i + 1); i++; continue; }
      if (c !== '\\') { buf += c; i++; continue; }
      const n1 = s[i + 1];
      if (n1 === '\\') {
        let j = i + 2; if (s[j] === '*') j++;
        const o = opc(s, j, b); if (o && /^\s*[-\d.]/.test(s.slice(o.a, o.b))) j = o.next;
        flush(); out.push({ t: 'br', src: s.slice(i, j) }); i = j; continue;
      }
      if (n1 === '(' || n1 === '[') {
        const p = s.indexOf(n1 === '(' ? '\\)' : '\\]', i + 2);
        if (p > 0 && p < b) { flush(); out.push({ t: n1 === '[' ? 'dmath' : 'math', src: s.slice(i + 2, p), open: '\\' + n1, close: n1 === '(' ? '\\)' : '\\]' }); i = p + 2; continue; }
      }
      if (n1 && /[&%$#_{}]/.test(n1)) { buf += n1; i += 2; continue; }
      if (!n1 || !/[A-Za-z]/.test(n1)) {                // espaços (\, \; \ ) e acentos (\'e, \"{o}): ficha preservada
        let k = i + 2;
        if (n1 && /['`^"~=.]/.test(n1)) {
          if (s[k] === '{') { const f = fechaChave(s, k); k = f < 0 ? k + 1 : f + 1; }
          else if (s[k] === '\\') { const m2 = /^\\[A-Za-z]+/.exec(s.slice(k, k + 12)); k += m2 ? m2[0].length : 2; }
          else k += 1;
        }
        k = Math.min(b, k); raw(i, k); i = k; continue;
      }
      const nome = /^[A-Za-z]+/.exec(s.slice(i + 1, i + 40))[0]; let j = i + 1 + nome.length;
      if (s[j] === '*') j++;
      if (nome === 'begin') {
        const an = arg(s, j, b);
        if (an) {
          const env = s.slice(an.a, an.b), f = fimAmbiente(s, an.next, env);
          if (f && f.fim <= b) {
            flush();
            if (LISTAS.has(env)) out.push(lerLista(s, an.next, f.ini, env));
            else if (P.MATH_ENVS.has(env)) out.push({ t: 'dmath', src: s.slice(i, f.fim), env });
            else out.push({ t: 'raw', src: s.slice(i, f.fim), bloco: true });
            i = f.fim; continue;
          }
        }
        raw(i, j); i = j; continue;
      }
      if (FMT[nome]) { const ar = arg(s, j, b); if (ar) { flush(); out.push({ t: 'fmt', cmd: nome, f: lerTexto(s, ar.a, ar.b) }); i = ar.next; continue; } }
      if (nome === 'textcolor' || nome === 'colorbox') {          // destaque: cor do texto ou fundo colorido (ver destacar)
        let jj = j, modelo = null;
        if (s[jj] === '[') { const e = s.indexOf(']', jj); if (e > 0 && s.slice(jj + 1, e) === 'HTML') { modelo = 'HTML'; jj = e + 1; } }          // cor livre: [HTML]{RRGGBB}
        const c1 = arg(s, jj, b), c2 = c1 && arg(s, c1.next, b);
        if (c1 && c2 && (modelo ? /^[0-9A-Fa-f]{6}$/ : /^[A-Za-z0-9!.\- ]+$/).test(s.slice(c1.a, c1.b))) { flush(); out.push({ t: 'dest', cmd: nome, cor: s.slice(c1.a, c1.b).trim(), modelo, f: lerTexto(s, c2.a, c2.b) }); i = c2.next; continue; }
      }
      if (nome === 'label') { const ar = arg(s, j, b); if (ar) { raw(i, ar.next, { rotulo: true }); out[out.length - 1].t = 'label'; i = ar.next; continue; } }
      if (nome === 'par') { raw(i, j, { parc: true }); i = j; continue; }          // \par escrito no texto: ficha ¶ (a quebra por linha em branco é outra coisa)
      if (REF.test(nome) || CITE.test(nome)) {
        let k = j; const o1 = opc(s, k, b); if (o1) k = o1.next; const o2 = o1 ? opc(s, k, b) : null; if (o2) k = o2.next;
        const ar = arg(s, k, b); if (ar) { raw(i, ar.next); out[out.length - 1].t = REF.test(nome) ? 'ref' : 'cite'; i = ar.next; continue; }
      }
      if (nome === 'selectlanguage' || nome === 'babelprovide') { const ar = arg(s, j, b); if (ar) { raw(i, ar.next, { oculto: true }); i = ar.next; while (s[i] === ' ') i++; continue; } }
      if (OCULTOS.has(nome)) { raw(i, j, { oculto: true }); i = j; while (s[i] === ' ') i++; continue; }
      // comando desconhecido ou com argumentos: ficha com o comando e os argumentos que vêm colados
      let k = j; const o = opc(s, k, b); if (o) k = o.next;
      for (let q = 0; q < 3; q++) { if (s[k] !== '{') break; const f = fechaChave(s, k); if (f < 0 || f >= b) break; k = f + 1; }
      raw(i, k); i = k;
    }
    flush();
    return out;
  }

  function lerLista(s, cIni, cFim, env) {
    let k0 = cIni, opcoes = null;
    { const o = opc(s, cIni, cFim); if (o) { opcoes = s.slice(o.a, o.b); k0 = o.next; } }          // [label=…], [leftmargin=*]… em qualquer tipo de lista
    const re = /(?<!\\)%[^\n]*|\\begin\{([^}\n]*)\}|\\end\{([^}\n]*)\}|\\item\b/g; re.lastIndex = k0;
    let d = 0, m; const marcas = [];
    while ((m = re.exec(s)) && m.index < cFim) {
      if (m[0][0] === '%') continue;
      if (m[1] !== undefined) { if (LISTAS.has(m[1])) d++; continue; }
      if (m[2] !== undefined) { if (LISTAS.has(m[2])) d--; continue; }
      if (d === 0) { let k = m.index + m[0].length, rot = null; const o2 = opc(s, k, cFim); if (o2) { rot = s.slice(o2.a, o2.b); k = o2.next; } marcas.push({ ini: k, rot, pos: m.index }); }
    }
    const itens = marcas.map((x, n) => ({ rot: x.rot, f: lerTexto(s, x.ini, n + 1 < marcas.length ? marcas[n + 1].pos : cFim) }));
    return { t: 'lista', env, opcoes, itens };
  }

  /* ------------------------------------------------------------ equação simples (uma linha) */
  /* ---- equações de várias linhas (align, gather, flalign, alignat, multline): o campo de fórmula usa aligned/gathered e a numeração fica fora dele */
  const MARCAS = /\\label\{[^}]*\}|\\(?:nonumber|notag)\b|\\tag\*?\{[^}]*\}/g;
  function eqMulti(codigo) {
    const m = /^\\begin\{(align|gather|flalign|alignat|multline)(\*?)\}([\s\S]*)\\end\{\1\2\}$/.exec(codigo.trim()); if (!m) return null;
    let corpo = m[3], prefixo = '';
    if (m[1] === 'alignat') { const pm = /^\s*\{\d+\}/.exec(corpo); if (pm) { prefixo = pm[0].trim(); corpo = corpo.slice(pm[0].length); } }
    const linhas = P.linhasDoAmbiente(corpo).map(l => { const meta = []; const texto = l.replace(MARCAS, x => { meta.push(x); return ''; }).trim(); return { orig: l.trim(), texto, meta }; });
    return { env: m[1], estrela: !!m[2], prefixo, linhas, codigo: codigo.trim() };
  }
  const envMF = mu => (mu.env === 'gather' || mu.env === 'multline' ? 'gathered' : mu.env === 'alignat' ? 'alignedat' : 'aligned');
  const mfDeMulti = mu => { const e = envMF(mu); return `\\begin{${e}}${e === 'alignedat' ? (mu.prefixo || '{2}') : ''}${mu.linhas.map(l => l.texto).join(' \\\\ ')}\\end{${e}}`; };
  /** o campo de fórmula (aligned) -> código do ambiente; linhas que não mudaram voltam exatamente como estavam */
  /** o corpo do ambiente do campo, juntando o que foi digitado antes ou depois dele (com End o cursor sai do ambiente): nada se perde */
  function corpoDoCampo(latex) {
    const a = /\\begin\{(aligned|gathered|alignedat)\}(?:\{\d+\})?/.exec(latex); if (!a) return latex;          // o ambiente foi apagado: vale tudo o que está no campo
    const re = new RegExp('\\\\(begin|end)\\{' + a[1] + '\\}', 'g'); re.lastIndex = a.index + a[0].length;
    let d = 1, m; while ((m = re.exec(latex))) { d += m[1] === 'begin' ? 1 : -1; if (!d) break; }
    const ini = a.index + a[0].length, antes = latex.slice(0, a.index).trim(), meio = latex.slice(ini, m ? m.index : latex.length), depois = m ? latex.slice(m.index + m[0].length).trim() : '';
    return (antes ? antes + ' ' : '') + meio + (depois ? ' ' + depois : '');
  }
  function serializaMulti(mu, latexMF, numerar) {
    const corpo = corpoDoCampo(latexMF || '');
    const linhasMF = corpo.trim() || /\\begin\{/.test(latexMF || '') ? P.linhasDoAmbiente(corpo).map(l => l.trim()) : mu.linhas.map(l => l.texto);
    const sem = t => t.replace(/\s+/g, '');
    const iguais = linhasMF.length === mu.linhas.length && linhasMF.every((l, k) => sem(l) === sem(mu.linhas[k].texto));
    const estrela = numerar === null || numerar === undefined ? mu.estrela : !numerar;
    if (iguais && estrela === mu.estrela) return mu.codigo;
    const novas = linhasMF.map((l, k) => { const o = mu.linhas[k]; if (o && sem(l) === sem(o.texto)) return o.orig; return l + (o && o.meta.length ? ' ' + o.meta.join(' ') : ''); });
    return `\\begin{${mu.env}${estrela ? '*' : ''}}${mu.prefixo}\n  ${novas.join(' \\\\\n  ')}\n\\end{${mu.env}${estrela ? '*' : ''}}`;
  }
  function criaMulti(mu, ctx, aoMudar) {
    const w = criaMath(mfDeMulti(mu), true, ctx, aoMudar, { env: mu.env + (mu.estrela ? '*' : ''), multi: JSON.stringify(mu), numerar: mu.estrela ? '' : '1' });
    return w;
  }
  function eqSimples(codigo) {
    let m;
    const par = (abre, fecha, interno, env) => {
      const rotulos = [...interno.matchAll(/\\label\{[^}]*\}/g)].map(x => x[0]);
      let formula = interno.replace(/\\label\{[^}]*\}/g, '');
      const nonum = /\\(?:nonumber|notag)\b/.test(formula), tg = /\\tag\*?\{[^}]*\}/.exec(formula);
      formula = formula.replace(/\\(?:nonumber|notag)\b/g, '').replace(/\\tag\*?\{[^}]*\}/g, '').trim();
      return { abre, fecha, formula, rotulos, env, rotAntes: /^\s*\\label\{/.test(interno), nonum, tag: tg ? tg[0] : '' };
    };
    if ((m = /^(\$\$)([\s\S]*)(\$\$)$/.exec(codigo))) return par(m[1], m[3], m[2], false);
    if ((m = /^(\\\[)([\s\S]*)(\\\])$/.exec(codigo))) return par(m[1], m[3], m[2], false);
    if ((m = /^\\begin\{(equation\*?|displaymath)\}([\s\S]*)\\end\{\1\}$/.exec(codigo))) return par('', '', m[2], m[1]);
    return null;
  }

  /* ------------------------------------------------------------ árvore -> DOM */
  function configuraMF(mf, ctx) {
    mf.setAttribute('math-virtual-keyboard-policy', 'auto');          // o botão do teclado aparece quando a fórmula é clicada (ver estilo.css)
    try {
      const macros = {}; for (const [k, v] of Object.entries((ctx && ctx.cfg && ctx.cfg.macrosTxt) || {})) macros[k.slice(1)] = v.n ? { def: v.corpo, args: v.n } : v.corpo;
      mf.macros = Object.assign({}, (G.MathfieldElement && G.MathfieldElement.macros) || {}, macros);
    } catch (e) { /* sem macros */ }
  }
  /** fórmula editável no próprio texto (inline) ou em destaque */
  function criaMath(latex, display, ctx, aoMudar, extra) {
    const w = document.createElement(display ? 'div' : 'span');
    w.className = display ? 'rdisp' : 'rmath'; w.contentEditable = 'false'; w.dataset.latex = latex;
    Object.entries(extra || {}).forEach(([k, v]) => { if (v !== undefined && v !== null) w.dataset[k] = v; });
    if (!w.dataset.open && !w.dataset.env) { w.dataset.open = display ? '\\[' : '$'; w.dataset.close = display ? '\\]' : '$'; }
    if (G.TexRico && G.TexRico.hibrido) {          // Modo Híbrido: a fórmula aparece pronta (sem editor no texto); o clique abre a janela de código
      w.classList.add('hib'); w.title = 'Clique para editar o código da fórmula';
      desenhaPronta(w, latex, display, ctx);
      return w;
    }
    if (preguica && latex.trim()) {          // bloco com muitas fórmulas: cada uma fica só desenhada e ganha o editor no clique (criar dezenas de editores travava a tela por segundos)
      w.classList.add('preg'); w.title = 'Clique para editar esta fórmula'; desenhaPronta(w, latex, display, ctx);
      w._preg = { ctx, aoMudar };
      w.addEventListener('mousedown', ev => { if (ev.button === 0 && w.classList.contains('preg')) { ev.preventDefault(); ativaMath(w, ev.clientX, ev.clientY); } });
      return w;
    }
    montaMF(w, latex, ctx, aoMudar); return w;
  }
  let preguica = false;
  const MUITAS = 6;          // até este número de fórmulas o bloco abre com todos os editores prontos, como antes
  const temMuitasFormulas = t => (t.match(/(?<!\\)\$[^$]+\$|\\begin\{(?:equation|align|gather|multline|flalign|alignat|displaymath)\*?\}|\\\[|\\\(/g) || []).length > MUITAS;
  const desenhos = new WeakMap();          // por configuração do documento: código -> desenho (o mesmo é pedido na conferência e na montagem)
  function desenhaPronta(w, latex, display, ctx) {
    const code = display ? dispLatex(w) : (w.dataset.open || '$') + latex + (w.dataset.close || '$');
    try {
      if (!latex.trim() && !display) { w.innerHTML = '<span class="hib-vazia">∑</span>'; return; }
      const cfg = (ctx && ctx.cfg) || null; let m = cfg && desenhos.get(cfg); if (cfg && !m) desenhos.set(cfg, m = new Map());
      let h = m && m.get(code);
      if (h === undefined) { const { tex, display: d } = R.texDaFormula(code); h = R.mathHTML(tex, d, ctx); if (m) { m.set(code, h); if (m.size > 3000) m.delete(m.keys().next().value); } }
      w.innerHTML = h;
    } catch (e) { w.textContent = latex || '∑'; }
  }
  function montaMF(w, latex, ctx, aoMudar) {
    const mf = document.createElement('math-field'); mf.textContent = latex; configuraMF(mf, ctx);
    mf.addEventListener('input', () => { w.dataset.latex = mf.getValue('latex'); if (aoMudar) aoMudar(); });
    mf.addEventListener('move-out', ev => { const dir = ev.detail && ev.detail.direction; const r = document.createRange(); if (dir === 'forward' || dir === 'downward') r.setStartAfter(w); else r.setStartBefore(w); r.collapse(true); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); ev.preventDefault(); const raiz = w.closest('[contenteditable=true]'); if (raiz) raiz.focus({ preventScroll: true }); });
    w.textContent = ''; w.appendChild(mf); return mf;
  }
  /** fórmula só desenhada -> editor, já com o cursor (perto do ponto clicado) */
  function ativaMath(w, x, y) {
    if (!w.classList.contains('preg')) return w.querySelector('math-field');
    const d = w._preg || { ctx: G.WTeX && G.WTeX.S.ctx, aoMudar: null };
    w.classList.remove('preg'); w.removeAttribute('title');
    const mf = montaMF(w, w.dataset.latex || '', d.ctx, d.aoMudar);
    setTimeout(() => { if (!mf.isConnected) return; mf.focus({ preventScroll: true }); if (x !== undefined) { try { const k = mf.getOffsetFromPoint(x, y); if (k >= 0) mf.position = k; } catch (e) { /* fica no fim */ } } }, 30);
    return mf;
  }
  function ficha(n, ctx) {
    const e = document.createElement(n.bloco ? 'div' : 'span');
    if (n.parc) { e.className = 'rchip rc-par'; e.contentEditable = 'false'; e.dataset.src = n.src; e.textContent = '¶'; e.title = '\\par (quebra de parágrafo escrita no texto)'; return e; }
    e.className = 'rchip ' + (n.t === 'ref' ? 'rc-ref' : n.t === 'cite' ? 'rc-cite' : n.t === 'label' ? 'rc-label' : n.com ? 'rc-com' : n.oculto ? 'rc-oculto' : 'rc-raw');
    e.contentEditable = 'false'; e.dataset.src = n.src;
    if (n.t === 'label') return e;
    if (n.com) { e.textContent = '※'; e.title = 'Comentário (não aparece no PDF): ' + n.src.replace(/^[ \t]*%+[ \t]?/, '').trim() + ' — clique para editar'; e.style.cursor = 'pointer'; return e; }
    if (n.oculto) return e;
    try { e.innerHTML = R.rt(n.src, 0, n.src.length, { ctx, semPos: true, eqs: [] }); } catch (err) { e.textContent = n.src; }
    return e;
  }
  function inlineDe(nos, ctx, aoMudar) {
    const frag = document.createDocumentFragment();
    nos.forEach(n => {
      if (n.t === 'txt') frag.appendChild(document.createTextNode(n.v));
      else if (n.t === 'fmt') {
        const k = FMT[n.cmd], e = document.createElement(TAG_DE[k] || 'span'); e.dataset.cmd = n.cmd; if (k === 'sc') e.className = 'sc';
        e.appendChild(inlineDe(n.f, ctx, aoMudar)); frag.appendChild(e);
      } else if (n.t === 'dest') {
        const e = document.createElement('span'); e.dataset.dcmd = n.cmd; e.dataset.dcor = n.cor; if (n.modelo) e.dataset.dmodel = n.modelo; pintaDestaque(e, ctx);
        e.appendChild(inlineDe(n.f, ctx, aoMudar)); frag.appendChild(e);
      } else if (n.t === 'math') frag.appendChild(criaMath(n.src, false, ctx, aoMudar, { open: n.open, close: n.close }));
      else if (n.t === 'br') { const e = document.createElement('br'); e.dataset.src = n.src; frag.appendChild(e); }
      else if (n.t === 'lista') frag.appendChild(listaDe(n, ctx, aoMudar));
      else if (n.t === 'dmath') frag.appendChild(dispDe(n, ctx, aoMudar));
      else if (n.t === 'par') { /* ignorado dentro de itens */ }
      else frag.appendChild(ficha(n, ctx));
    });
    return frag;
  }
  function dispDe(n, ctx, aoMudar) {
    if (n.env) { const mu = eqMulti(n.src); if (mu) return criaMulti(mu, ctx, aoMudar); }
    const fs = n.env ? eqSimples(n.src) : { abre: n.open, fecha: n.close, formula: n.src.trim(), rotulos: [], env: false };
    if (!fs) { const f = ficha({ t: 'raw', src: n.src, bloco: true }, ctx); return f; }
    return criaMath(fs.formula, true, ctx, aoMudar, { open: fs.env ? '' : fs.abre, close: fs.env ? '' : fs.fecha, env: fs.env || '', rotulos: fs.rotulos.join(' '), rotAntes: fs.rotAntes ? '1' : '', nonum: fs.nonum ? '1' : '', tag: fs.tag || '' });
  }
  function listaDe(n, ctx, aoMudar) {
    const l = document.createElement(n.env === 'enumerate' ? 'ol' : 'ul'); l.dataset.env = n.env; if (n.opcoes) l.dataset.opcoes = n.opcoes;
    l.className = 'rlista ' + n.env;
    const rotTxt = r => r.replace(/\\[A-Za-z]+\*?/g, '').replace(/[{}$]/g, '').trim();          // o rótulo manual aparece como texto (sem os comandos), no lugar do marcador
    n.itens.forEach(it => {
      const li = document.createElement('li');
      if (it.rot !== null) { li.dataset.rot = it.rot; li.dataset.rotxt = rotTxt(it.rot); if (/\\textbf|\\bfseries/.test(it.rot)) li.dataset.rotb = '1'; }
      li.appendChild(inlineDe(it.f, ctx, aoMudar)); l.appendChild(li);
    });
    const larg = Math.max(1.4, ...n.itens.map(it => (it.rot === null ? 0 : rotTxt(it.rot).length * 0.6 + 0.4)));          // o maior rótulo manda: o texto começa na mesma coluna
    l.style.setProperty('--mkw', larg.toFixed(2) + 'em');
    return l;
  }
  /** nós -> fragmento: parágrafos separados por `par`; listas e fórmulas em destaque são blocos próprios; abertura=true deixa o 1º parágrafo solto (junto do cabeçalho) */
  function paraDom(nos, ctx, aoMudar, abertura) {
    const frag = document.createDocumentFragment(); let p = null, primeiro = true;
    const novoP = () => { if (primeiro && abertura) { primeiro = false; return frag; } primeiro = false; const e = document.createElement('p'); frag.appendChild(e); return e; };
    nos.forEach(n => {
      if (n.t === 'par') { p = null; return; }
      if (n.t === 'lista' || n.t === 'dmath') { p = null; primeiro = false; frag.appendChild(n.t === 'lista' ? listaDe(n, ctx, aoMudar) : dispDe(n, ctx, aoMudar)); return; }
      if (!p) p = novoP();
      p.appendChild(inlineDe([n], ctx, aoMudar));
    });
    if (!frag.childNodes.length) { const e = document.createElement('p'); e.appendChild(document.createElement('br')); frag.appendChild(e); }
    return frag;
  }

  /* ------------------------------------------------------------ DOM -> LaTeX */
  const MAPA = { '\\': '\\textbackslash{}', '&': '\\&', '%': '\\%', '$': '\\$', '#': '\\#', '_': '\\_', '{': '\\{', '}': '\\}', '^': '\\^{}', '~': '\\textasciitilde{}' };
  const escTxtBase = t => t.replace(/[\u200b\ufeff]/g, '').replace(/[\\&%$#_{}^~]/g, c => MAPA[c]).replace(/—/g, '---').replace(/–/g, '--').replace(/“/g, '``').replace(/”/g, "''");
  function escTxt(t) {
    let u = t; Object.entries(PROT).forEach(([c, p]) => { u = u.split(c + ZW).join(p); });          // os já existentes ficam como estão
    u = u.split(String.fromCharCode(160) + ZW).join(String.fromCharCode(7));          // ~ original
    u = escTxtBase(u).split(ZW).join('').split(String.fromCharCode(160)).join(' ');          // espaço duro criado pelo navegador = espaço comum
    u = u.split(String.fromCharCode(7)).join('~');
    Object.entries(PROT).forEach(([c, p]) => { u = u.split(p).join(c); });
    return u;
  }
  const CMD_DE = { B: 'textbf', STRONG: 'textbf', I: 'textit', EM: 'emph', U: 'underline', CODE: 'texttt', SUP: 'textsuperscript', SUB: 'textsubscript' };

  function inl(n) {
    if (n.nodeType === 3) return escTxt(n.nodeValue);
    if (n.nodeType !== 1) return '';
    const d = n.dataset || {};
    if (d.hdr !== undefined) return '';
    if (d.src !== undefined) return d.src;
    if (n.classList && n.classList.contains('rdisp')) return '\n' + dispLatex(n) + '\n';          // equação em destaque dentro de um trecho formatado
    if (d.latex !== undefined) return (d.open || '$') + d.latex + (d.close || '$');
    if (d.dcmd !== undefined) { const f = Array.from(n.childNodes).map(inl).join(''); return f.replace(/\s+/g, '') === '' ? f : `\\${d.dcmd}${d.dmodel ? '[' + d.dmodel + ']' : ''}{${d.dcor}}{${f}}`; }
    if (n.tagName === 'BR') return '\\\\\n';
    if (n.tagName === 'MATH-FIELD') return '';
    const filhos = Array.from(n.childNodes).map(inl).join('');
    const cmd = d.cmd || CMD_DE[n.tagName];
    if (cmd) return filhos.replace(/\s+/g, '') === '' ? filhos : `\\${cmd}{${filhos}}`;
    return filhos;
  }
  function dispLatex(n) {
    const d = n.dataset;
    if (d.multi) return serializaMulti(JSON.parse(d.multi), d.latex || '', d.numerar === '1');
    const lat = (d.latex || '').trim() + (d.nonum ? ' \\nonumber' : '') + (d.tag ? ' ' + d.tag : '');
    if (d.env) return d.rotAntes ? `\\begin{${d.env}}${d.rotulos ? d.rotulos : ''}\n  ${lat}\n\\end{${d.env}}` : `\\begin{${d.env}}\n  ${lat}${d.rotulos ? ' ' + d.rotulos : ''}\n\\end{${d.env}}`;
    return `${d.open || '\\['}\n  ${lat}\n${d.close || '\\]'}`;
  }
  function listaLatex(ul, nivel) {
    const env = ul.dataset.env || (ul.tagName === 'OL' ? 'enumerate' : 'itemize'), pad = '  '.repeat(nivel + 1), pre = '  '.repeat(nivel);
    const itens = [];
    Array.from(ul.children).forEach(li => {
      if (li.tagName !== 'LI') return;
      let txt = '', sub = '';
      Array.from(li.childNodes).forEach(c => { if (c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL')) sub += '\n' + listaLatex(c, nivel + 1); else txt += inl(c); });
      itens.push(`${pad}\\item${li.dataset.rot !== undefined ? '[' + li.dataset.rot + ']' : ''} ${txt.replace(/\n+$/, '').trim()}${sub}`);
    });
    return `${pre}\\begin{${env}}${ul.dataset.opcoes ? '[' + ul.dataset.opcoes + ']' : ''}\n${itens.join('\n')}\n${pre}\\end{${env}}`;
  }
  /** conteúdo editável (raiz) -> texto LaTeX do corpo */
  function paraLatex(root) {
    const pecas = []; let atual = '';
    // o navegador troca espaços das pontas por &nbsp; (vira ~): tira os ~ e espaços do começo e do fim do parágrafo
    const fecha = () => { if (atual.replace(/[\s~]+/g, '') !== '') pecas.push({ b: false, txt: atual.replace(/^[\s~]+|[\s~]+$/g, '') }); atual = ''; };
    const visita = n => {
      if (n.nodeType === 1) {
        const tag = n.tagName, d = n.dataset || {};
        if (d.hdr !== undefined) return;
        if (n.classList.contains('rdisp')) { fecha(); pecas.push({ b: true, txt: dispLatex(n) }); return; }
        if (tag === 'DIV' && d.src !== undefined) { fecha(); pecas.push({ b: true, txt: d.src }); return; }
        if (tag === 'UL' || tag === 'OL') { fecha(); pecas.push({ b: true, txt: listaLatex(n, 0) }); return; }
        if ((tag === 'P' || tag === 'DIV') && d.src === undefined && d.latex === undefined) { fecha(); Array.from(n.childNodes).forEach(visita); fecha(); return; }
      }
      atual += inl(n);
    };
    Array.from(root.childNodes).forEach(visita); fecha();
    let r = ''; pecas.forEach((p, k) => { if (k) r += (p.b || pecas[k - 1].b) ? '\n' : '\n\n'; r += p.txt; });
    return r;
  }
  const semEspaco = t => t.replace(/\s+/g, '');
  /** o texto sobrevive à ida e volta (árvore -> DOM -> LaTeX)? */
  function viavel(texto, ctx, abertura) {
    sincListas(ctx);
    try {
      const nos = lerTexto(texto, 0, texto.length), raiz = document.createElement('div');
      raiz.appendChild(paraDom(nos, ctx, null, abertura));
      return semEspaco(paraLatex(raiz)) === semEspaco(texto);
    } catch (e) { return false; }
  }

  /* ------------------------------------------------------------ gravar sem mexer no que não foi editado */
  /** texto -> caracteres visíveis, cada um com o espaço em branco que vem antes */
  function emPecas(t) {
    const c = [], ws = []; let esp = '';
    for (let i = 0; i < t.length; i++) { const x = t[i]; if (/\s/.test(x)) { esp += x; continue; } c.push(x); ws.push(esp); esp = ''; }
    return { c, ws, fim: esp };
  }
  /** menor sequência de operações de a para b (Myers): ['=', i, j] · ['-', i] · ['+', j]; mudança grande demais: o miolo inteiro é trocado */
  function diferencas(a, b) {
    let p = 0; while (p < a.length && p < b.length && a[p] === b[p]) p++;
    let s = 0; while (s < a.length - p && s < b.length - p && a[a.length - 1 - s] === b[b.length - 1 - s]) s++;
    const n = a.length - p - s, m = b.length - p - s, ops = [], miolo = [];
    for (let k = 0; k < p; k++) ops.push(['=', k, k]);
    const MAX = Math.min(n + m, 3000), v = new Int32Array(2 * MAX + 3), passos = []; let achou = -1;
    for (let d = 0; d <= MAX && achou < 0; d++) {
      for (let k = -d; k <= d; k += 2) {
        let x = (k === -d || (k !== d && v[MAX + 1 + k - 1] < v[MAX + 1 + k + 1])) ? v[MAX + 1 + k + 1] : v[MAX + 1 + k - 1] + 1, y = x - k;
        while (x < n && y < m && a[p + x] === b[p + y]) { x++; y++; }
        v[MAX + 1 + k] = x;
        if (x >= n && y >= m) { achou = d; break; }
      }
      passos.push(v.slice(MAX + 1 - d, MAX + 2 + d));          // diagonais -d..d deste passo
    }
    if (achou < 0) { for (let k = 0; k < n; k++) miolo.push(['-', p + k]); for (let k = 0; k < m; k++) miolo.push(['+', p + k]); } else {
      let x = n, y = m;
      for (let d = achou; d > 0; d--) {
        const ant = passos[d - 1], val = k => ant[k + d - 1], k = x - y;
        const baixo = k === -d || (k !== d && val(k - 1) < val(k + 1)), kk = baixo ? k + 1 : k - 1, xa = val(kk), ya = xa - kk;
        const xm = baixo ? xa : xa + 1, ym = xm - k;
        while (x > xm && y > ym) { x--; y--; miolo.push(['=', p + x, p + y]); }
        if (baixo) miolo.push(['+', p + ya]); else miolo.push(['-', p + xa]);
        x = xa; y = ya;
      }
      while (x > 0 && y > 0) { x--; y--; miolo.push(['=', p + x, p + y]); }
      miolo.reverse();
    }
    miolo.forEach(o => ops.push(o));
    for (let k = s; k > 0; k--) ops.push(['=', a.length - k, b.length - k]);
    return ops;
  }
  const semComentario = t => t.replace(/(?<!\\)((?:\\\\)*)%[^\n]*/g, '$1').replace(/\s+/g, '');
  let ultimoBase = -1;
  /** orig = código como estava; base = o que o editor grava SEM nenhuma edição; novo = o que grava agora.
      Onde o editor não mudou o espaçamento (base = novo), volta o do original: linhas em branco, quebras e recuo. */
  function preservaEspacos(orig, base, novo) {
    if (novo === base) return orig;
    if (semEspaco(base) !== semEspaco(orig)) return novo;          // sem correspondência letra a letra: não arrisca
    const o = emPecas(orig), b = emPecas(base), n = emPecas(novo), crlf = orig.includes('\r\n');
    const doNovo = w => (crlf ? w.replace(/\r?\n/g, '\r\n') : w);
    let r = '', lacuna = -1, inseriu = false, usado = -1; ultimoBase = -1;
    for (const op of diferencas(b.c, n.c)) {
      if (op[0] === '-') { if (lacuna < 0) { lacuna = op[1]; inseriu = false; usado = -1; } continue; }
      if (op[0] === '+') {
        const j = op[1];
        if (lacuna < 0) { lacuna = -2; inseriu = false; usado = -1; }
        let w = null;
        if (!inseriu) {          // o 1º caractere novo herda o espaço original do ponto em que entrou, se o editor não o mudou
          const aqui = lacuna >= 0 ? lacuna : ultimoBase + 1;          // inserção pura: logo depois do último caractere mantido
          if (aqui >= 0 && aqui < b.c.length && n.ws[j] === b.ws[aqui]) { w = o.ws[aqui]; usado = aqui; }
        }
        r += (w === null ? doNovo(n.ws[j]) : w) + n.c[j]; inseriu = true; continue;
      }
      const i = op[1], j = op[2];
      let w = null;
      if (lacuna >= 0 && !inseriu && n.ws[j] === b.ws[lacuna]) w = o.ws[lacuna];          // só apagou: o espaço de antes do trecho apagado continua
      else if (n.ws[j] === b.ws[i] && usado !== i) w = o.ws[i];
      r += (w === null ? doNovo(n.ws[j]) : w) + n.c[j]; lacuna = -1; inseriu = false; usado = -1; ultimoBase = i;
    }
    r += n.fim === b.fim ? o.fim : doNovo(n.fim);
    return semEspaco(r) === semEspaco(novo) && semComentario(r) === semComentario(novo) ? r : novo;          // conferência: o conteúdo (e o que está comentado) é o do editor
  }
  /* ------------------------------------------------------------ editor de um bloco */
  /** [início, fim) do corpo editável dentro de b.src (ou null se o tipo de bloco não tem edição visual) */
  function limitesCorpo(b) {
    const s = b.src;
    if (b.kind === 'paragrafo' || b.kind === 'lista') return [0, s.length];
    if (b.kind === 'secao') return [b.tIni, b.tFim];
    if (b.kind === 'enunciado' || b.kind === 'prova' || (b.kind === 'ambiente' && (/^(abstract|center|quote|quotation|flushleft|flushright)$/.test(b.env) || AMB_CAIXA.has(b.env)))) {
      let ini = b.cIni; const o = (b.kind === 'ambiente' && b.env !== 'abstract' && !AMB_CAIXA.has(b.env)) ? null : opc(s, ini, b.cFim); if (o) ini = o.next;
      return [ini, b.cFim];
    }
    return null;
  }
  function cabecalho(b, ctx) {
    const R_ = (t) => { try { return R.rt(t, 0, t.length, { ctx, semPos: true, eqs: [] }); } catch (e) { return R.esc(t); } };
    const s = b.src, d = b.kind === 'enunciado' ? (ctx.cfg.thm[b.env] || { titulo: b.env, estilo: 'plain' }) : null;
    let nota = ''; if (b.kind === 'enunciado' || b.kind === 'prova') { const o = opc(s, b.cIni, b.cFim); if (o) nota = R_(s.slice(o.a, o.b)); }
    return { d, nota, R_ };
  }
  /** monta o editor visual do bloco b; devolve {raiz, obtemTexto, mudou(), foco(x,y)} ou {inviavel:true} / null */
  function criaEditor(b, ctx, aoMudar) {
    sincListas(ctx);
    ctx = Object.assign({}, ctx); const fn0 = ctx.fn;          // cópia: as notas de rodapé incrementam ctx.fn ao desenhar e não podem mexer no contexto do programa
    if (b.est0) ctx = Object.assign({}, ctx, { est: JSON.parse(JSON.stringify(b.est0)) });          // os chips de macros veem os flags deste ponto do documento
    if (b.kind === 'comentario') return criaEditorComentario(b);
    if (b.kind === 'bibliografia') return criaEditorBib(b, ctx, aoMudar);
    const lim = limitesCorpo(b); if (!lim) return null;
    const corpo = b.src.slice(lim[0], lim[1]);
    const lead = /^\s*/.exec(corpo)[0], interno = corpo.slice(lead.length).replace(/\s+$/, ''), trail = corpo.slice(lead.length + interno.length);
    const abertura = b.kind === 'enunciado' || b.kind === 'prova' || b.kind === 'paragrafo' || b.kind === 'secao';
    const muitas = !!ctx.soTexto || temMuitasFormulas(interno), comPreguica = f => { preguica = muitas; try { return f(); } finally { preguica = false; } };
    if (!comPreguica(() => viavel(interno, ctx, abertura))) return { inviavel: true };
    ctx.fn = fn0;          // a checagem acima já desenhou as notas uma vez: volta ao número inicial antes de desenhar de verdade
    const estado = { mudou: false }; const sujar = () => { estado.mudou = true; if (aoMudar) aoMudar(); };
    const nos = lerTexto(interno, 0, interno.length), frag = comPreguica(() => paraDom(nos, ctx, sujar, abertura));
    let raiz;
    const hdr = (html, cls) => { const e = document.createElement('span'); e.className = cls || 'th'; e.dataset.hdr = '1'; e.contentEditable = 'false'; e.innerHTML = html; return e; };
    // nome entre colchetes (\begin{teorema}[Nome]): editável no cabeçalho quando é texto simples
    const notaOpc = (b.kind === 'enunciado' || b.kind === 'prova') ? opc(b.src, b.cIni, b.cFim) : null;
    const notaTxt = notaOpc ? b.src.slice(notaOpc.a, notaOpc.b) : null;
    let notaEl = null;
    if (notaTxt !== null && !/[\\$%{}]/.test(notaTxt)) {
      notaEl = document.createElement('span'); notaEl.className = b.kind === 'prova' ? 'ph' : 'th'; notaEl.dataset.hdr = '1'; notaEl.dataset.nota = '1';
      notaEl.contentEditable = 'true'; notaEl.textContent = notaTxt; notaEl.title = 'Nome do enunciado (opcional)';
      notaEl.addEventListener('keydown', ev => { if (ev.key === 'Enter') ev.preventDefault(); });
    }
    if (b.kind === 'secao') {
      raiz = document.createElement('h' + Math.max(1, Math.min(6, b.nivel + 1))); raiz.className = 'sec l' + b.nivel;
      if (b.num && !(ctx.cfg.semNumero && ctx.cfg.semNumero.has(b.nivel))) raiz.appendChild(hdr(b.num + ' ', 'sn'));
      raiz.appendChild(frag);
    } else if (b.kind === 'enunciado') {
      const { d, nota } = cabecalho(b, ctx); raiz = document.createElement('div'); raiz.className = 'thm st-' + (d ? d.estilo : 'plain');
      if (d && d.caixa) raiz.setAttribute('style', R.caixaEstilo(d.caixa, ctx));
      const tc = d && d.corTitulo ? R.corCss(ctx, d.corTitulo) : null, ponto = d && d.ponto !== undefined ? d.ponto : '.';
      const hdrT = html => { const e = hdr(html); if (tc) e.setAttribute('style', `--tc:${tc};color:${tc}`); return e; };
      const numTxt = b.num ? '&nbsp;' + b.num : '';
      if (d && d.optTitulo) {          // a opção [..] é o próprio título (substitui o padrão)
        if (notaEl) { notaEl.className = 'th'; if (tc) notaEl.setAttribute('style', `--tc:${tc};color:${tc}`); raiz.appendChild(notaEl); if (numTxt) raiz.appendChild(hdrT(numTxt)); }
        else raiz.appendChild(hdrT((nota || R.esc(d.optDefault || d.titulo)) + numTxt));
      } else {
        raiz.appendChild(hdrT(R.esc(d ? d.titulo : b.env) + numTxt)); if (notaEl) { raiz.appendChild(hdr(' (')); raiz.appendChild(notaEl); raiz.appendChild(hdr(')')); } else if (nota) raiz.appendChild(hdr(' (' + nota + ')'));
      }
      raiz.appendChild(hdrT(ponto + ' ')); raiz.appendChild(frag);
    } else if (b.kind === 'prova') {
      const { nota } = cabecalho(b, ctx); raiz = document.createElement('div'); raiz.className = 'proof';
      raiz.appendChild(notaEl || hdr(nota || R.esc((ctx.cfg.provaEnvs || {})[b.env] || ctx.cfg.proofname || ({ pt: 'Demonstração', es: 'Demostración', fr: 'Démonstration' }[ctx.cfg.idioma] || 'Proof')), 'ph')); raiz.appendChild(hdr('. ', 'ph')); raiz.appendChild(frag);
    } else if (b.kind === 'ambiente') {
      if (AMB_CAIXA.has(b.env)) { raiz = document.createElement('div'); raiz.className = 'caixa'; raiz.setAttribute('style', ctx.cfg.caixas[b.env] ? R.caixaEstilo(ctx.cfg.caixas[b.env], ctx) : ''); }
      else { raiz = document.createElement('div'); raiz.className = b.env === 'abstract' ? 'abstract' : (b.env === 'center' ? 'al-c' : b.env === 'flushright' ? 'al-r' : b.env === 'flushleft' ? 'al-l' : 'quote'); }
      if (b.env === 'abstract') { const t = document.createElement('div'); t.className = 'abs-t'; t.dataset.hdr = '1'; t.contentEditable = 'false'; t.textContent = ctx.cfg.idioma === 'pt' ? 'Resumo' : 'Abstract'; raiz.appendChild(t); }
      raiz.appendChild(frag);
    } else { raiz = document.createElement('div'); raiz.className = 'rich'; raiz.appendChild(frag); }
    raiz.classList.add('rico'); raiz.contentEditable = 'true'; raiz.spellcheck = false; raiz.dataset.tipo = b.kind;
    raiz.addEventListener('input', sujar);
    raiz.addEventListener('click', ev => { const c = ev.target.closest && ev.target.closest('.rc-com'); if (c && G.TexRico.aoComentario) G.TexRico.aoComentario(c, sujar); });          // comentário dentro do texto: edita pelo menu do plugin
    raiz.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && b.kind === 'secao') { ev.preventDefault(); return; }
      if (ev.key === '$' && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); inserirMath(raiz, ctx, '', sujar); }
    });
    /** copiar/recortar: a seleção que inclui fórmulas, citações etc. vai para a área de transferência como LaTeX ($…$, \cite{…}…), não como o texto desenhado */
    const latexDaSelecao = () => {
      const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return null;
      const r = sel.getRangeAt(0); if (!raiz.contains(r.commonAncestorContainer)) return null;
      const caixa = document.createElement('div'); caixa.appendChild(r.cloneContents());
      if (!caixa.querySelector('[data-latex],[data-src],[data-cmd],.rdisp,ul,ol,br')) return null;          // texto puro: o navegador já copia certo
      const t = paraLatex(caixa); return t.trim() ? t : null;
    };
    const copiaLatex = (ev, corta) => {
      let t = null; try { t = latexDaSelecao(); } catch (e) { t = null; }
      if (t === null) return;
      ev.preventDefault(); ev.clipboardData.setData('text/plain', t);
      if (corta) { getSelection().deleteFromDocument(); sujar(); }
    };
    raiz.addEventListener('copy', ev => copiaLatex(ev, false));
    raiz.addEventListener('cut', ev => copiaLatex(ev, true));
    raiz.addEventListener('beforeinput', ev => barraLatex(ev, raiz));
    raiz.addEventListener('paste', ev => {                              // colar sempre como texto simples (sem estilos de fora); código LaTeX colado vira fórmula/ficha
      ev.preventDefault(); const t = (ev.clipboardData || window.clipboardData).getData('text/plain');
      if (b.kind !== 'secao' && !ev.target.closest('[data-hdr]') && pareceLatex(t)) colaLatex(raiz, t, ctx, sujar); else document.execCommand('insertText', false, t);
    });
    const ed = {
      raiz, estado, lead, trail, lim,
      obtemTexto() { return preservaEspacos(b.src, base, ed.semFundir()); },
      semFundir() {
        let novo = paraLatex(raiz); if (b.kind === 'secao') novo = novo.replace(/\n+/g, ' ');
        let prefixo = b.src.slice(0, lim[0]);
        if (notaEl && notaOpc) {                                        // o nome editado volta para dentro dos colchetes (vazio: tira os colchetes)
          const nome = escTxt(notaEl.textContent).replace(/\s+/g, ' ').trim();
          prefixo = nome ? b.src.slice(0, notaOpc.a) + nome + b.src.slice(notaOpc.b, lim[0]) : b.src.slice(0, b.cIni) + b.src.slice(notaOpc.next, lim[0]);
        }
        return prefixo + lead + novo + trail + b.src.slice(lim[1]);
      }
    };
    const base = ed.semFundir();          // o que o editor gravaria sem nenhuma edição
    return ed;
  }
  /* ---- destaque: \colorbox{cor}{trecho} (fundo) ou \textcolor{cor}{trecho} (cor do texto) em volta da seleção do campo em edição */
  const PALETA_DESTAQUE = {
    fundo: [['yellow!55', 'Amarelo'], ['green!35', 'Verde'], ['cyan!30', 'Azul'], ['pink!45', 'Rosa'], ['orange!40', 'Laranja'], ['violet!25', 'Lilás'], ['gray!30', 'Cinza']],
    texto: [['red', 'Vermelho'], ['blue', 'Azul'], ['green!50!black', 'Verde'], ['orange', 'Laranja'], ['violet', 'Roxo'], ['gray', 'Cinza'], ['black', 'Preto']]
  };
  function pintaDestaque(e, ctx) {
    const c = e.dataset.dmodel ? '#' + e.dataset.dcor : (R.corCss(ctx, e.dataset.dcor) || e.dataset.dcor);
    if (e.dataset.dcmd === 'colorbox') { e.className = 'hl-fundo'; e.style.background = c; e.style.removeProperty('color'); }
    else { e.className = ''; e.style.color = c; e.style.setProperty('--tc', c); }
  }
  /** a seleção está num campo em edição (.rico), dentro de um único bloco de texto? devolve { raiz, range }.
      Triplo clique, arrastar até o fim da linha e começar antes do título ("Demonstração.") deixam a seleção "vazar" para fora do parágrafo: aqui ela é ajustada. */
  function selecaoDestacavel() {
    const sel = getSelection(); if (!sel.rangeCount || sel.isCollapsed) return null;
    const range = sel.getRangeAt(0).cloneRange(), no = range.commonAncestorContainer, el = no.nodeType === 1 ? no : no.parentElement;
    const raiz = el && el.closest && el.closest('.rico'); if (!raiz) return null;
    const hdrs = [...raiz.querySelectorAll('[data-hdr]')].filter(h => range.intersectsNode(h));
    if (hdrs.length) { const ult = hdrs[hdrs.length - 1]; if (range.comparePoint(ult, ult.childNodes.length) >= 0) range.setStartAfter(ult); }          // não inclui o título do enunciado/prova
    const blocos = [...raiz.querySelectorAll('p, li')].filter(p => !p.querySelector('p, li') && range.intersectsNode(p));
    if (blocos.length > 1) return null;
    if ([...raiz.querySelectorAll('.rdisp')].some(d => range.intersectsNode(d))) return null;          // equação em destaque no meio da seleção
    if (blocos.length === 0 && [...raiz.querySelectorAll('ul, ol')].some(d => range.intersectsNode(d))) return null;
    if (blocos.length === 1) { const p = blocos[0]; if (!p.contains(range.startContainer)) range.setStart(p, 0); if (!p.contains(range.endContainer)) range.setEnd(p, p.childNodes.length); }
    if (range.collapsed) return null;
    const caixa = document.createElement('div'); caixa.appendChild(range.cloneContents());
    if (caixa.querySelector('p,div,ul,ol,li,.rdisp,[data-hdr]')) return null;          // vários blocos (listas, equações em destaque): não dá para envolver
    return { raiz, range };
  }
  /** envolve a seleção; tipo 'fundo' | 'texto'; cor = nome xcolor (yellow!55, red…). Devolve true se aplicou */
  function destacar(tipo, cor, ctx, aoMudar) {
    const s = selecaoDestacavel(); if (!s) return false;
    const e = document.createElement('span'); e.dataset.dcmd = tipo === 'fundo' ? 'colorbox' : 'textcolor';
    if (ehHex(cor)) { e.dataset.dcor = cor.slice(1).toUpperCase(); e.dataset.dmodel = 'HTML'; } else e.dataset.dcor = cor;
    pintaDestaque(e, ctx);
    e.appendChild(s.range.extractContents()); s.range.insertNode(e);
    e.querySelectorAll('[data-dcmd]').forEach(x => { if (x.dataset.dcmd === e.dataset.dcmd) x.replaceWith(...x.childNodes); });          // destaque dentro de destaque do mesmo tipo: fica só o novo
    const sel = getSelection(), r = document.createRange(); r.selectNodeContents(e); sel.removeAllRanges(); sel.addRange(r);
    if (aoMudar) aoMudar(); return true;
  }
  /** tira o destaque dos trechos tocados pela seleção (ou do trecho onde está o cursor) */
  const CMD_DE_TIPO = { fundo: 'colorbox', texto: 'textcolor' };
  /** destaques tocados pela seleção (ou onde está o cursor); tipo: 'fundo' | 'texto' | undefined (os dois) */
  function destaquesTocados(raiz, tipo) {
    const sel = getSelection(); if (!sel.rangeCount) return [];
    const ok = x => !tipo || x.dataset.dcmd === CMD_DE_TIPO[tipo], range = sel.getRangeAt(0);
    let alvos = [...raiz.querySelectorAll('[data-dcmd]')].filter(x => ok(x) && range.intersectsNode(x));
    if (!alvos.length) { let el = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement; while (el && raiz.contains(el) && el !== raiz) { if (el.dataset && el.dataset.dcmd !== undefined && ok(el)) { alvos = [el]; break; } el = el.parentElement; } }
    return alvos;
  }
  function removeDestaque(raiz, aoMudar, tipo) {
    const alvos = destaquesTocados(raiz, tipo);
    alvos.forEach(x => x.replaceWith(...x.childNodes)); raiz.normalize();
    if (alvos.length && aoMudar) aoMudar(); return alvos.length > 0;
  }
  /* ---- comentário no texto (Ctrl+T / Ctrl+U e botão direito): a seleção vira um ※ (% …) e volta a ser texto */
  function comentarSelecao(ctx, aoMudar) {
    const s = selecaoDestacavel(); if (!s) return false;
    const caixa = document.createElement('div'); caixa.appendChild(s.range.cloneContents());
    const tex = paraLatex(caixa).replace(/\s*\n\s*/g, ' ').trim(); if (!tex) return false;
    const txt = '% ' + tex + '\n', frag = inlineDe(lerTexto(txt, 0, txt.length), ctx, aoMudar);
    const ult = frag.lastChild; s.range.deleteContents(); s.range.insertNode(frag);
    const sel = getSelection(), r = document.createRange(); r.setStartAfter(ult || s.range.endContainer); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
    if (aoMudar) aoMudar(); return true;
  }
  /** chips de comentário tocados pela seleção (ou o chip dado) voltam a ser texto */
  function descomentar(ctx, aoMudar, chip) {
    let alvos = [];
    if (chip) alvos = [chip];
    else { const sel = getSelection(); if (!sel.rangeCount) return false; const range = sel.getRangeAt(0), el = range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentElement, raiz = el && el.closest && el.closest('.rico'); if (!raiz) return false; alvos = [...raiz.querySelectorAll('.rc-com')].filter(x => range.intersectsNode(x)); }
    alvos.forEach(c => {
      const txt = (c.dataset.src || '').replace(/\s+$/, '').split('\n').map(l => l.replace(/^[ \t]*%+[ \t]?/, '')).join(' ').trim();
      c.replaceWith(inlineDe(lerTexto(txt, 0, txt.length), ctx, aoMudar));
    });
    if (alvos.length && aoMudar) aoMudar(); return alvos.length > 0;
  }
  /* cores livres: '#RRGGBB' (gravado como [HTML]{RRGGBB}); as últimas usadas ficam como bolinhas extras (opc.coresRecentes) */
  const ehHex = v => /^#[0-9a-fA-F]{6}$/.test(v || '');
  const cssDe = (ctx, v) => (ehHex(v) ? v : (R.corCss(ctx, v) || v));
  const CHAVE_COR = { fundo: 'destaqueFundo', texto: 'destaqueTexto' };
  const corAtual = tipo => { const o = G.WTeX && G.WTeX.opc; return (o && o[CHAVE_COR[tipo]]) || PALETA_DESTAQUE[tipo][0][0]; };
  const guardaCor = (tipo, v) => { const W = G.WTeX; if (W && W.opc) { W.opc[CHAVE_COR[tipo]] = v; if (ehHex(v)) W.opc.coresRecentes = [v.toLowerCase()].concat((W.opc.coresRecentes || []).filter(x => x.toLowerCase() !== v.toLowerCase())).slice(0, 6); if (W.salvaOpc) W.salvaOpc(); } };
  const recentes = () => ((G.WTeX && G.WTeX.opc && G.WTeX.opc.coresRecentes) || []).filter(ehHex);
  /** o seletor de cor do sistema tira o foco do campo: guarda a seleção ao abrir e a devolve antes de aplicar */
  function guardaSelecao() { const s = selecaoDestacavel(); return s ? { raiz: s.raiz, range: s.range.cloneRange() } : null; }
  function restauraSelecao(salvo) {
    if (selecaoDestacavel() || !salvo || !salvo.raiz.isConnected) return;
    salvo.raiz.focus({ preventScroll: true }); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(salvo.range);
  }
  function grupoCores(tipo, titulo, ctx, aplica) {
    const salvo = guardaSelecao(), vai = v => { restauraSelecao(salvo); if (selecaoDestacavel()) aplica(v); };
    const atual = corAtual(tipo);
    return { titulo, cores: PALETA_DESTAQUE[tipo].map(([v, n]) => ({ nome: n, css: cssDe(ctx, v), valor: v })).concat(recentes().map(h => ({ nome: 'Usada recentemente ' + h, css: h, valor: h }))),
      escolhe: vai, outra: { rotulo: 'Outra cor…', valor: ehHex(atual) ? atual : (tipo === 'fundo' ? '#ffe066' : '#d62728'), escolhe: vai } };
  }
  /** abre a paleta de cores (fundo e cor do texto) para a seleção atual */
  function abrePaletaDestaque(x, y, ctx, aoMudar, garante) {
    const P = G.TexPaleta; if (!P) return;
    const aplica = tipo => v => { guardaCor(tipo, v); if (garante) garante(); destacar(tipo, v, ctx, aoMudar); };
    const raiz = document.querySelector('.rico');
    P.abre(x, y, { grupos: [grupoCores('fundo', 'Fundo do trecho', ctx, aplica('fundo')), grupoCores('texto', 'Cor do texto', ctx, aplica('texto'))], rodape: [{ texto: 'Remover destaque', desativado: !(raiz && destaquesTocados(raiz, 'fundo').length), acao: () => { if (raiz) removeDestaque(raiz, aoMudar, 'fundo'); } },
      { texto: 'Remover cor', desativado: !(raiz && destaquesTocados(raiz, 'texto').length), acao: () => { if (raiz) removeDestaque(raiz, aoMudar, 'texto'); } }] });
  }
  /** itens do menu do botão direito (formato de chamadas.js: { texto, bolinha, acao, trocar }): clicar no texto aplica a cor atual; clicar na bolinha abre as cores para trocar (e aplica) */
  function itensDestaque(ctx, aoMudar, garante) {
    const P = G.TexPaleta, tem = !!selecaoDestacavel();
    const aplica = (tipo, v) => { if (garante) garante(); destacar(tipo, v, ctx, aoMudar); };
    const item = (tipo, texto) => ({ texto, desativado: !tem, bolinha: cssDe(ctx, corAtual(tipo)), acao: () => aplica(tipo, corAtual(tipo)),
      trocar: (x, y) => P.abre(x, y, { grupos: [grupoCores(tipo, tipo === 'fundo' ? 'Cor do destaque (fundo)' : 'Cor do texto', ctx, v => { guardaCor(tipo, v); aplica(tipo, v); })] }) });
    const it = [item('fundo', 'Destaque (fundo)'), item('texto', 'Cor (do texto)')];
    const raiz = document.querySelector('.rico');
    if (raiz && destaquesTocados(raiz, 'fundo').length) it.push({ texto: 'Remover destaque', acao: () => removeDestaque(raiz, aoMudar, 'fundo') });
    if (raiz && destaquesTocados(raiz, 'texto').length) it.push({ texto: 'Remover cor', acao: () => removeDestaque(raiz, aoMudar, 'texto') });
    return it;
  }
  /* ---- comandos LaTeX escritos direto no texto (sem $…$) */
  /** "\" digitado no texto: em vez de virar o caractere (\textbackslash{}), abre a janela de código (app.js) */
  function barraLatex(ev, raiz) {
    if (ev.inputType !== 'insertText' || ev.data !== '\\' || !G.TexRico.aoNovoComando) return;
    if (ev.target.closest && ev.target.closest('math-field, [data-hdr]')) return;
    ev.preventDefault(); setTimeout(() => G.TexRico.aoNovoComando(raiz), 0);
  }
  const CMD_MAT = new Set(('alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi varpi rho varrho sigma varsigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega ' +
    'frac dfrac tfrac binom sqrt sum prod int iint iiint oint lim limsup liminf sup inf max min sin cos tan cot sec csc sinh cosh tanh arcsin arccos arctan log ln exp det dim ker gcd deg ' +
    'infty nabla partial forall exists emptyset varnothing hbar ell Re Im aleph pm mp times div cdot circ ast star oplus otimes wedge vee cup cap setminus subset supset subseteq supseteq in notin ni ' +
    'leq geq le ge neq ne approx equiv sim simeq cong propto ll gg perp parallel mid to rightarrow leftarrow Rightarrow Leftarrow leftrightarrow Leftrightarrow longrightarrow longleftarrow mapsto implies iff ' +
    'mathbb mathcal mathfrak mathrm mathbf mathit mathsf mathscr boldsymbol operatorname vec hat bar tilde dot ddot widehat widetilde overline overrightarrow overleftarrow underbrace overbrace left right langle rangle lfloor rfloor lceil rceil Vert vert cdots ldots vdots ddots prime angle triangle square').split(/\s+/));
  /** o trecho começa por um comando que só existe na matemática (\alpha, \frac…, ou macro do documento feita deles): entra entre $…$ */
  function completaMath(codigo, ctx) {
    const t = codigo.trim(), m = /^\\([A-Za-z]+)/.exec(t);
    if (!m || /\$|\\\(|\\\[|\\begin\b|\\ensuremath\b/.test(t)) return t;
    let mat = CMD_MAT.has(m[1]);
    const mc = !mat && ctx && ctx.cfg && ctx.cfg.macrosTxt && ctx.cfg.macrosTxt['\\' + m[1]];
    if (mc) { const corpo = String(mc.corpo || ''); mat = !/\\(ensuremath|text[a-z]*\{|ref|eqref|cite)/.test(corpo) && [...corpo.matchAll(/\\([A-Za-z]+)/g)].some(x => CMD_MAT.has(x[1])); }
    return mat ? '$' + t + '$' : t;
  }
  /** o texto colado é LaTeX? (caminhos como C:\pasta\arquivo e preços em $ continuam texto) */
  const pareceLatex = t => /\\(?:(?:ref|eqref|autoref|cref|Cref|pageref|nameref|cite[a-z]*|textcite|parencite|label|item|begin|end|footnote|LaTeX|TeX)(?![A-Za-z])|[A-Za-z]+\*?\{|\(|\[)/.test(t)
    || /(?<!\\)\$(?=[^\s$])[^$\n]*[\\^_=][^$\n]*(?<=[^\s$])\$/.test(t);
  /** cola o trecho no ponto do cursor já interpretado ($…$ vira fórmula, \ref/\cite viram fichas); linha em branco continua abrindo parágrafo */
  function colaLatex(raiz, texto, ctx, aoMudar) {
    const partes = texto.replace(/\r/g, '').split(/\n[ \t]*\n\s*/).filter(x => x.trim() !== '');
    partes.forEach((parte, k) => {
      if (k) document.execCommand('insertParagraph');
      const sel = getSelection(); if (!sel.rangeCount || !raiz.contains(sel.anchorNode)) return;
      const r = sel.getRangeAt(0); r.deleteContents();
      const frag = inlineDe(lerTexto(parte, 0, parte.length), ctx, aoMudar), fim = document.createTextNode('\u200b');
      frag.appendChild(fim); r.insertNode(frag);
      const n = document.createRange(); n.setStartAfter(fim); n.collapse(true); sel.removeAllRanges(); sel.addRange(n);
    });
    if (aoMudar) aoMudar();
  }
  /** insere uma fórmula (em linha) no ponto do cursor e a coloca em edição */
  function inserirMath(raiz, ctx, latex, aoMudar) {
    const sel = getSelection(); if (!sel.rangeCount || !raiz.contains(sel.anchorNode)) { raiz.focus({ preventScroll: true }); }
    const w = criaMath(latex || '', false, ctx, aoMudar);
    const r = sel.rangeCount && raiz.contains(sel.anchorNode) ? sel.getRangeAt(0) : (() => { const x = document.createRange(); x.selectNodeContents(raiz); x.collapse(false); return x; })();
    r.deleteContents(); r.insertNode(w);
    const esp = document.createTextNode('\u200b'); w.after(esp);           // marca onde o texto continua depois da fórmula
    if (aoMudar) aoMudar();
    if (w.classList.contains('hib')) { if (!latex && G.TexRico.aoNovaFormula) setTimeout(() => G.TexRico.aoNovaFormula(w), 30); return w; }          // Híbrido: fórmula nova abre direto a janela de código
    setTimeout(() => { const mf = w.querySelector('math-field'); if (mf) { mf.focus({ preventScroll: true }); } }, 30);
    return w;
  }

  /** insere uma ficha (\ref{…}, \cite{…}) no ponto do cursor; sel = Range salvo (opcional) */
  function inserirFicha(raiz, tipo, src, ctx, sel) {
    const f = ficha({ t: tipo, src }, ctx);
    const s = getSelection();
    let r = sel || (s.rangeCount ? s.getRangeAt(0) : null);
    if (!r || !raiz.contains(r.startContainer)) { r = document.createRange(); r.selectNodeContents(raiz); r.collapse(false); }
    r.deleteContents(); r.insertNode(f);
    const esp = document.createTextNode('​'); f.after(esp);
    const nr = document.createRange(); nr.setStartAfter(esp); nr.collapse(true); s.removeAllRanges(); s.addRange(nr);
    return f;
  }

  /* ---- comentários (% …): texto simples, sem o % */
  function criaEditorComentario(b) {
    const linhas = b.src.replace(/\s+$/, '').split('\n').map(l => l.replace(/^[ \t]*%+[ \t]?/, ''));
    const raiz = document.createElement('div'); raiz.className = 'com-ed'; raiz.contentEditable = 'plaintext-only'; raiz.spellcheck = false; raiz.textContent = linhas.join('\n'); raiz.dataset.tipo = 'comentario';
    const estado = { mudou: false };
    raiz.addEventListener('input', () => { estado.mudou = true; });
    return {
      raiz, estado,
      obtemTexto() { return raiz.innerText.replace(/\r/g, '').replace(/\n+$/, '').split('\n').map(l => (l.trim() ? '% ' + l.replace(/\s+$/, '') : '%')).join('\n') + (/\s$/.test(b.src) ? b.src.slice(b.src.replace(/\s+$/, '').length) : ''); }
    };
  }

  /* ---- referências (thebibliography): uma linha por obra, com o texto editável e a chave das citações */
  function criaEditorBib(b, ctx, aoMudar) {
    const s = b.src, conteudo = s.slice(b.cIni, b.cFim);
    const mw = /^\s*\{[^}]*\}/.exec(conteudo), largura = mw ? mw[0].trim() : '{9}', resto = mw ? conteudo.slice(mw[0].length) : conteudo;
    const re = /\\bibitem(?:\[([^\]]*)\])?\{([^}]*)\}/g, marcas = []; let m;
    while ((m = re.exec(resto))) marcas.push({ pos: m.index, fim: m.index + m[0].length, rot: m[1], chave: m[2] });
    if (!marcas.length || resto.slice(0, marcas[0].pos).trim() !== '') return { inviavel: true };
    const itens = marcas.map((x, k) => ({ rot: x.rot, chave: x.chave, texto: resto.slice(x.fim, k + 1 < marcas.length ? marcas[k + 1].pos : resto.length).trim() }));
    if (!itens.every(it => viavel(it.texto, ctx, true))) return { inviavel: true };
    const estado = { mudou: false }; const sujar = () => { estado.mudou = true; if (aoMudar) aoMudar(); };
    const raiz = document.createElement('div'); raiz.className = 'bib rico rico-bib'; raiz.dataset.tipo = 'bibliografia';
    const t = document.createElement('div'); t.className = 'bib-t'; t.dataset.hdr = '1'; t.contentEditable = 'false'; t.textContent = ctx.cfg.idioma === 'pt' ? 'Referências' : 'References'; raiz.appendChild(t);
    const lista = document.createElement('div'); raiz.appendChild(lista);
    const linha = (it) => {
      const d = document.createElement('div'); d.className = 'bib-i'; if (it.rot !== undefined && it.rot !== null) d.dataset.rot = it.rot;
      const n = document.createElement('span'); n.className = 'bn'; n.contentEditable = 'false'; d.appendChild(n);
      const tx = document.createElement('div'); tx.className = 'bib-txt'; tx.contentEditable = 'true'; tx.spellcheck = false;
      tx.appendChild(paraDom(lerTexto(it.texto, 0, it.texto.length), ctx, sujar, true));
      tx.addEventListener('keydown', ev => { if (ev.key === 'Enter') ev.preventDefault(); if (ev.key === '$' && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); inserirMath(tx, ctx, '', sujar); } });
      tx.addEventListener('beforeinput', ev => barraLatex(ev, tx));
      tx.addEventListener('paste', ev => { ev.preventDefault(); const t = ((ev.clipboardData || window.clipboardData).getData('text/plain') || '').replace(/\s+/g, ' '); if (pareceLatex(t)) colaLatex(tx, t, ctx, sujar); else document.execCommand('insertText', false, t); });
      d.appendChild(tx);
      const ctl = document.createElement('span'); ctl.className = 'bib-ctl'; ctl.contentEditable = 'false';
      ctl.innerHTML = '<label title="Nome usado para citar esta obra no texto">chave <input class="bib-chave" spellcheck="false"></label><button type="button" class="bib-del" title="Remover esta referência">✕</button>';
      ctl.querySelector('input').value = it.chave; ctl.querySelector('input').addEventListener('input', sujar); d.appendChild(ctl);
      return d;
    };
    const numera = () => { [...lista.children].forEach((d, k) => { d.querySelector('.bn').textContent = '[' + (k + 1) + ']'; }); };
    itens.forEach(it => lista.appendChild(linha(it))); numera();
    if (G.BibRef && G.BibRef.painel) {          // buscar e organizar, na própria janela
      const ferr = document.createElement('div'); raiz.insertBefore(ferr, lista);
      G.BibRef.painel(ferr, {
        itens: () => [...lista.children].map(d => ({ rot: d.dataset.rot, chave: d.querySelector('.bib-chave').value.trim(), texto: paraLatex(d.querySelector('.bib-txt')).replace(/\n+/g, ' ') })),
        troca: novos => { lista.textContent = ''; novos.forEach(it => lista.appendChild(linha(it))); numera(); sujar(); },
        documento: () => G.WTeX.textoCompleto(), caminho: () => G.WTeX.S.caminho
      });
    }
    const add = document.createElement('button'); add.type = 'button'; add.className = 'bib-add'; add.contentEditable = 'false'; add.dataset.hdr = '1'; add.textContent = '+ Adicionar referência'; raiz.appendChild(add);
    raiz.addEventListener('input', sujar);
    raiz.addEventListener('click', ev => {
      const del = ev.target.closest('.bib-del'), ad = ev.target.closest('.bib-add'), com = ev.target.closest('.rc-com');
      if (del) { del.closest('.bib-i').remove(); numera(); sujar(); }
      else if (ad) {
        const usadas = new Set([...lista.querySelectorAll('.bib-chave')].map(i => i.value)); let k = lista.children.length + 1; while (usadas.has('ref' + k)) k++;
        const d = linha({ chave: 'ref' + k, texto: 'Autor, Título, local, ano.' }); lista.appendChild(d); numera(); sujar();
        const tx = d.querySelector('.bib-txt'); tx.focus(); const r = document.createRange(); r.selectNodeContents(tx); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r);
      } else if (com && G.TexRico.aoComentario) G.TexRico.aoComentario(com, sujar);
    });
    const edBib = {
      raiz, estado,
      foco() { const f = lista.querySelector('.bib-txt'); if (f) { f.focus(); const r = document.createRange(); r.selectNodeContents(f); r.collapse(false); const s2 = getSelection(); s2.removeAllRanges(); s2.addRange(r); } },
      obtemTexto() { return preservaEspacos(b.src, base, edBib.semFundir()); },
      semFundir() {
        const usadas = new Set();
        const txt = [...lista.children].map(d => {
          let chave = (d.querySelector('.bib-chave').value.trim().replace(/[^\w:.\-]/g, '_')) || 'ref', base = chave, k = 2; while (usadas.has(chave)) chave = base + '-' + (k++); usadas.add(chave);
          return '\\bibitem' + (d.dataset.rot !== undefined ? '[' + d.dataset.rot + ']' : '') + '{' + chave + '} ' + paraLatex(d.querySelector('.bib-txt')).replace(/\n+/g, ' ');
        });
        const larg = /^\{\d+\}$/.test(largura) ? '{' + '9'.repeat(String(Math.max(1, txt.length)).length) + '}' : largura;
        return s.slice(0, b.cIni) + larg + '\n' + txt.join('\n') + '\n' + s.slice(b.cFim);
      }
    };
    const base = edBib.semFundir();
    return edBib;
  }

  /* ---- tipo do campo: lista de tipos do documento e troca (sem perder o conteúdo) */
  const SECS = ['chapter', 'section', 'subsection', 'subsubsection', 'paragraph', 'subparagraph'];
  function opcoesTipo(cfg) {
    const o = [['p', 'Parágrafo'], ['n1', 'Seção'], ['n2', 'Subseção'], ['n3', 'Subsubseção']];
    const todos = Object.values(cfg.thm).filter(d => !d.estrela && d.nome !== 'proof');
    const dec = todos.filter(d => !d.padrao);
    (dec.length ? dec : todos.filter(d => ['theorem', 'lemma', 'proposition', 'corollary', 'definition', 'example', 'remark'].includes(d.nome))).forEach(d => o.push(['e:' + d.nome, d.titulo]));
    o.push(['proof', 'Demonstração']); return o;
  }
  const tipoDe = b => (b.kind === 'paragrafo' ? 'p' : b.kind === 'secao' ? 'n' + b.nivel : b.kind === 'enunciado' ? 'e:' + b.env : b.kind === 'prova' ? 'proof' : '');
  /** texto do campo já no tipo `destino` ('p', 'n1'…'n3', 'e:<env>', 'proof'); null se este campo não permite a troca */
  function trocaTipo(src, destino, cfg) {
    const t = src.replace(/^\s+|\s+$/g, ''), bl = P.parseTrecho(t, cfg);
    if (bl.length !== 1) return null;
    const b = bl[0], lim = limitesCorpo(b); if (!lim || !tipoDe(b)) return null;
    const corpo = t.slice(lim[0], lim[1]).trim();
    const alvo = destino === 'proof' ? 'proof' : destino.startsWith('e:') ? destino.slice(2) : '';
    if ((b.kind === 'enunciado' || b.kind === 'prova') && alvo) {          // enunciado <-> enunciado/demonstração: só troca o nome do ambiente
      const velho = b.env; if (velho === alvo) return t;
      return t.replace('\\begin{' + velho + '}', '\\begin{' + alvo + '}').replace(new RegExp('\\\\end\\{' + velho + '\\}\\s*$'), '\\end{' + alvo + '}');
    }
    if (destino === 'p') return corpo;
    if (/^n\d$/.test(destino)) {          // o título da seção é o texto; os \label iniciais vão para depois do título
      const ml = /^(?:\s*\\label\{[^}]*\})+/.exec(corpo), rot = ml ? ml[0].replace(/\s+/g, '') : '', txt = (ml ? corpo.slice(ml[0].length) : corpo).replace(/\s+/g, ' ').trim();
      return '\\' + SECS[+destino.slice(1)] + (b.kind === 'secao' && b.estrela ? '*' : '') + '{' + txt + '}' + rot;
    }
    return '\\begin{' + alvo + '}\n  ' + corpo + '\n\\end{' + alvo + '}';
  }

  /** código LaTeX de um trecho (uma fórmula) -> fragmento de DOM: em linha (dentro de um parágrafo) ou em blocos */
  function fragmentoDe(latex, ctx, aoMudar, emLinha) {
    const nos = lerTexto(latex, 0, latex.length);
    return emLinha ? inlineDe(nos, ctx, aoMudar) : paraDom(nos, ctx, aoMudar, true);
  }
  G.TexRico = { preservaEspacos, ativaMath, completaMath, pareceLatex, abrePaletaDestaque, comentarSelecao, descomentar, destacar, removeDestaque, itensDestaque, selecaoDestacavel, fragmentoDe, eqMulti, mfDeMulti, serializaMulti, opcoesTipo, tipoDe, trocaTipo, lerTexto, paraDom, paraLatex, viavel, criaEditor, inserirMath, inserirFicha, criaMath, eqSimples, dispLatex, limitesCorpo, configuraMF, escTxt };
})(window);
