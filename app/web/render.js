/* WTeX — blocos do .tex -> HTML (cópia aproximada do que sai no PDF). Fórmulas pelo KaTeX. */
(function (G) {
  'use strict';
  const P = G.TexParser;
  const { fechaChave, fimAmbiente } = P;

  const MACROS_EXTRA = {
    '\\bm': '\\boldsymbol{#1}', '\\mathbbm': '\\mathbb{#1}', '\\mbox': '\\text{#1}', '\\qedhere': '', '\\mathscr': '\\mathcal{#1}',
    '\\ensuremath': '#1', '\\intertext': '\\text{#1}', '\\nonumber': '', '\\notag': '', '\\bold': '\\mathbf{#1}', '\\Bbbk': '\\mathbb{k}',
    '\\eqref': '(\\text{#1})', '\\ref': '\\text{#1}', '\\hfill': '\\quad', '\\textup': '\\text{#1}', '\\slash': '/', '\\Z': '\\mathbb{Z}'
  };
  delete MACROS_EXTRA['\\Z'];

  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const semTags = h => h.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

  const ACENTOS = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307' };
  const ACENTOS_LETRA = { c: '\u0327', v: '\u030C', u: '\u0306', H: '\u030B', k: '\u0328', r: '\u030A', d: '\u0323', b: '\u0331' };
  const SIMBOLOS = { LaTeX: 'L<sup class="la">a</sup>T<sub class="te">e</sub>X', TeX: 'T<sub class="te">e</sub>X', ldots: '…', dots: '…', textellipsis: '…', S: '§', P: '¶', ss: 'ß', o: 'ø', O: 'Ø', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', l: 'ł', L: 'Ł', i: 'ı', j: 'ȷ', textbackslash: '\\', textasciitilde: '~', textbullet: '•', textendash: '–', textemdash: '—', copyright: '©', pounds: '£', dag: '†', ddag: '‡', textregistered: '®', texttrademark: '™', textdegree: '°', euro: '€', quad: '\u2003', qquad: '\u2003\u2003', enspace: '\u2002', ',': '\u2009' };
  const DECL = { bf: 'b', bfseries: 'b', it: 'i', itshape: 'i', sl: 'i', slshape: 'i', em: 'em', sc: 'sc', scshape: 'sc', tt: 'tt', ttfamily: 'tt', sf: 'sf', sffamily: 'sf', rm: 'rm', rmfamily: 'rm', normalfont: 'rm', upshape: 'rm', mdseries: 'rm',
    tiny: 'z1', scriptsize: 'z2', footnotesize: 'z3', small: 'z4', normalsize: 'z5', large: 'z6', Large: 'z7', LARGE: 'z8', huge: 'z9', Huge: 'z10', centering: 'ctr', raggedright: 'rr', raggedleft: 'rl' };
  const CMD_ESTILO = { textbf: 'b', textit: 'i', textsl: 'i', emph: 'em', textsc: 'sc', texttt: 'tt', textrm: 'rm', textsf: 'sf', underline: 'u', textup: 'rm', textmd: 'rm', textnormal: 'rm', mbox: 'rm', hbox: 'rm', text: 'rm', textsuperscript: 'sup', textsubscript: 'sub', uline: 'u', textcolor: 'cor', colorbox: 'fundo', fbox: 'box', framebox: 'box' };
  const IGNORA_1 = new Set(['color', 'pagecolor', 'rowcolor', 'columncolor', 'vspace*', 'hspace*', 'vspace', 'hspace', 'vskip', 'hskip', 'phantom', 'hphantom', 'vphantom', 'thispagestyle', 'pagestyle', 'setlength', 'setcounter', 'addtocounter', 'pagenumbering', 'index', 'glossary', 'markboth', 'markright', 'bibliographystyle', 'linespread']);
  const IGNORA_0 = new Set(['newblock', 'normalcolor', 'arraybackslash', 'hrule', 'addlinespace', 'frenchspacing', 'twocolumn', 'onecolumn', 'textwidth', 'linewidth', 'noindent', 'indent', 'hfill', 'vfill', 'relax', 'protect', 'null', 'strut', 'raggedbottom', 'flushbottom', 'sloppy', 'fussy', 'nopagebreak', 'allowbreak', 'nolinebreak', 'break', 'clearpage', 'cleardoublepage', 'pagebreak', 'newpage', 'bigskip', 'medskip', 'smallskip', 'maketitle', 'unskip', 'ignorespaces', 'leavevmode', 'vss', 'hss', 'penalty', 'xspace', 'endfirsthead', 'endhead', 'endfoot', 'endlastfoot', 'centering', 'raggedright', 'raggedleft']);

  /* ------------------------------------------------------------ fórmulas */
  /** símbolo de fim de prova do documento: ■ (cheio), □ (vazio, o padrão do amsthm) ou o texto definido em \qedsymbol */
  let qedAtual = { html: '□', tex: '\\square' };
  function qedDoDoc(cfg) {
    const raw = String((cfg && cfg.qedsymbol) || '').replace(/\\ensuremath|\$|\\mathbin|\\[,;:!]|\\q?quad/g, '').trim();
    if (!raw) return { html: '□', tex: '\\square' };
    if (/blacksquare|∎|■|filledbox|\\rule|\\qed\b|\\blacktriangle/.test(raw)) return { html: '■', tex: '\\blacksquare' };
    if (/\\square|\\Box|\\openbox|□/.test(raw)) return { html: '□', tex: '\\square' };
    const txt = raw.replace(/\\(?:text|textbf|textit|mathrm|mathbf)\b|\\[A-Za-z]+\*?|[{}]/g, '').trim();
    return txt ? { html: esc(txt), tex: '\\text{' + txt.replace(/[\\{}]/g, '') + '}' } : { html: '□', tex: '\\square' };
  }
  function limpaMath(t) {
    return t.replace(/\\label\{[^}]*\}/g, '').replace(/\\qedhere/g, '\\quad ' + qedAtual.tex).replace(/\\nonumber|\\notag/g, '').replace(/\\protect(?![A-Za-z])\s*/g, '');          // \protect não existe no KaTeX
  }
  function mathHTML(tex, display, ctx) {
    try {
      const h = katex.renderToString(limpaMath(tex), { displayMode: display, throwOnError: false, errorColor: '#cc0000', strict: 'ignore', trust: false, output: 'html', macros: Object.assign({}, MACROS_EXTRA, (ctx || {}).macros) });
      return h.startsWith('<span class="katex-error"') ? h.replace(/>[^<]*<\/span>$/, m => '>' + m.slice(1, -7).replace(/ ?\\(?:tag\{[\d.A-Z]+\}|notag(?![A-Za-z]))/g, '').trim() + '</span>') : h;          // fórmula com erro mostra o código SEM o número que o próprio Visual põe
    } catch (e) { return `<span class="mathErr">${esc(tex)}</span>`; }
  }
  /** mensagem de erro do KaTeX (ou '') para a fórmula, usada pelo editor */
  function mathErro(tex, display, ctx) {
    try { katex.renderToString(limpaMath(tex), { displayMode: display, throwOnError: true, strict: 'ignore', trust: false, macros: Object.assign({}, MACROS_EXTRA, (ctx || {}).macros) }); return ''; }
    catch (e) { return String(e.message || e).replace(/^KaTeX parse error:\s*/, ''); }
  }

  /** TeX (do KaTeX) de um ambiente de equação numerado; a = item de ambientesDeEquacao */
  function eqTeX(src, a) {
    const bruto = src.slice(a.cs, a.ce).replace(/\\label\{[^}]*\}/g, '').replace(/\\qedhere/g, '\\quad ' + qedAtual.tex);
    const limpa = l => l.replace(/\\(nonumber|notag)\b/g, '');
    const tag = (n, l) => (n && !/\\tag\*?\{/.test(l || '') ? ` \\tag{${n}}` : '');          // linha que já traz \tag{…} do autor não ganha outro (o KaTeX acusa "Multiple \tag")
    if (a.env === 'equation') return limpa(bruto) + tag(a.linhas[0] && a.linhas[0].numTxt, bruto);
    let prefixo = '', corpo = bruto;
    if (a.env === 'alignat') { const m = /^\s*\{\d+\}/.exec(corpo); if (m) { prefixo = m[0].trim(); corpo = corpo.slice(m[0].length); } }
    let linhas = P.linhasDoAmbiente(corpo);
    const sem = a.estrela || !a.linhas.some(l => l.numTxt);          // nenhuma linha numerada: versão com * (o KaTeX numeraria align/gather sozinho)
    if (a.env === 'eqnarray') linhas = linhas.map(l => { const k = l.split('&'); return k.length === 3 ? k[0] + '&' + k[1] + k[2] : l; });
    if (a.env === 'multline') { const u = linhas.length - 1; linhas = linhas.map((l, i) => limpa(l) + (i === u ? tag(a.linhas[0] && a.linhas[0].numTxt, linhas.join('')) : '')); }
    else linhas = linhas.map((l, i) => { const n = a.linhas[i] && a.linhas[i].numTxt; return limpa(l) + (n ? tag(n, l) : (sem ? '' : ' \\notag')); });
    const env = { align: 'align', flalign: 'align', alignat: 'alignat', gather: 'gather', eqnarray: 'align', multline: 'gather' }[a.env] || 'align';
    const nomeEnv = env + (sem ? '*' : '');
    return `\\begin{${nomeEnv}}${prefixo} ${linhas.join(' \\\\ ')} \\end{${nomeEnv}}`;
  }

  /* ------------------------------------------------------------ texto */
  /** `fonte` = o trecho do .tex de onde veio `buf` e `ini` = onde ele começa no bloco: cada quebra de parágrafo (<span class="pb">) leva em data-s a posição onde começa o parágrafo seguinte (o "+" lateral insere ali) */
  function txt(buf, fonte, ini) {
    const partes = buf.split(/\n[ \t]*\n\s*/);
    let marcas = null;
    if (fonte && partes.length > 1) {
      marcas = []; const re = /\n[ \t]*\n\s*/g; let m;
      while ((m = re.exec(fonte))) marcas.push(ini + m.index + m[0].length);
      if (marcas.length !== partes.length - 1) marcas = null;
    }
    return partes.map((p, k) => {
      let t = esc(p.replace(/\s+/g, ' '));
      t = t.replace(/~/g, '\u00a0').replace(/---/g, '—').replace(/--/g, '–').replace(/``/g, '“').replace(/''/g, '”').replace(/(^| )`/g, '$1‘');
      return t + (k < partes.length - 1 ? `<span class="pb"${marcas ? ` data-s="${marcas[k]}"` : ''}></span>` : '');
    }).join('');
  }

  function pegaArg(s, j, b) {
    while (j < b && /[ \t]/.test(s[j])) j++;
    if (s[j] === '\n' && /^\n[ \t]*\{/.test(s.slice(j, j + 40))) j = s.indexOf('{', j);
    if (s[j] !== '{') return null;
    const f = fechaChave(s, j);
    if (f < 0 || f >= b + 1) return null;
    return { a: j + 1, b: f, next: f + 1 };
  }
  function pegaOpc(s, j, b) {
    let k = j; while (k < b && /[ \t]/.test(s[k])) k++;
    if (s[k] !== '[') return null;
    const f = fechaChave(s, k, '[', ']');
    if (f < 0 || f >= b) return null;
    return { a: k + 1, b: f, next: f + 1 };
  }

  function envolve(estilo, html, extra) {
    switch (estilo) {
      case 'b': return `<b>${html}</b>`; case 'i': return `<i>${html}</i>`; case 'em': return `<em>${html}</em>`;
      case 'sc': return `<span class="sc">${html}</span>`; case 'tt': return `<span class="tt">${html}</span>`;
      case 'sf': return `<span class="sf">${html}</span>`; case 'rm': return `<span class="rm">${html}</span>`; case 'u': return `<u>${html}</u>`;
      case 'sup': return `<sup>${html}</sup>`; case 'sub': return `<sub>${html}</sub>`; case 'box': return `<span class="fbox">${html}</span>`;
      case 'fundo': return extra ? `<span class="hl-fundo" style="background:${extra}">${html}</span>` : html;          // \colorbox{cor}{texto}: fundo colorido
      case 'cor': return extra ? `<span style="--tc:${extra};color:${extra}">${html}</span>` : html;          // --tc: o tema escuro clareia a cor
      case 'ctr': return `<div class="al-c">${html}</div>`; case 'rr': return `<div class="al-l">${html}</div>`; case 'rl': return `<div class="al-r">${html}</div>`;
      default: if (/^z\d+$/.test(estilo)) return `<span class="${estilo}">${html}</span>`; return html;
    }
  }

  function referencia(ctx, chave, modo) {
    const l = ctx.labels && ctx.labels[chave];
    const n = l ? (l.texto || '?') : '??';
    const cls = l ? 'ref' : 'ref sem';
    let t = modo === 'eqref' ? `(${n})` : n;
    if ((modo === 'autoref' || modo === 'cref') && l && l.nome) t = `${l.nome}&nbsp;${n}`;
    return `<span class="${cls}" data-k="${esc(chave)}">${t}</span>`;          // data-k: a caixinha (dicas.js) mostra o que foi referenciado
  }

  /** nome de cor do LaTeX -> cor CSS: cores do \definecolor, nomes padrão, mistura do xcolor (gray!65, blue!30!white) */
  function corCss(ctx, nome) {
    nome = (nome || '').trim(); if (!nome) return null;
    const cores = (ctx && ctx.cfg && ctx.cfg.cores) || {};
    const base = n => cores[n] || (/^[A-Za-z]+$/.test(n) ? n : null);
    const mix = /^([A-Za-z][A-Za-z0-9]*)!(\d{1,3})(?:!([A-Za-z][A-Za-z0-9]*))?$/.exec(nome);
    if (mix) { const a = base(mix[1]), c = mix[3] ? base(mix[3]) : 'white'; return a && c ? `color-mix(in srgb, ${a} ${mix[2]}%, ${c})` : null; }
    if (cores[nome]) return cores[nome];
    if (/^[A-Za-z]+$/.test(nome)) return nome;
    return /^#?[0-9a-fA-F]{6}$/.test(nome) ? '#' + nome.replace('#', '') : null;
  }
  function corModelo(modelo, v) {
    const n = v.split(',').map(x => +x.trim()), f = x => Math.round(Math.max(0, Math.min(1, x)) * 255);
    if (modelo === 'rgb' && n.length === 3) return `rgb(${f(n[0])},${f(n[1])},${f(n[2])})`;
    if (modelo === 'RGB' && n.length === 3) return `rgb(${n[0]},${n[1]},${n[2]})`;
    if (modelo === 'gray' && n.length === 1) return `rgb(${f(n[0])},${f(n[0])},${f(n[0])})`;
    if (modelo === 'HTML' && /^[0-9a-fA-F]{6}$/.test(v.trim())) return '#' + v.trim();
    return null;
  }

  const estadoDe = ctx => ctx.est || (ctx.est = { flags: Object.assign({}, (ctx.cfg && ctx.cfg.flagsIni) || {}), defs: {} });
  function substituiArgs(corpo, args) { return corpo.replace(/#(\d)/g, (m, k) => (args[+k - 1] !== undefined ? args[+k - 1] : m)); }

  /** converte s[a..b) (texto LaTeX) em HTML; as posições de s são sempre as do bloco inteiro */
  function rt(s, a, b, o) {
    const ctx = o.ctx;
    let out = '', buf = '', bufIni = a;
    const flush = () => { if (buf) { out += o.semPos ? txt(buf) : txt(buf, s.slice(bufIni, i), bufIni); buf = ''; } };
    let i = a;
    while (i < b) {
      if (buf === '') bufIni = i;          // onde começa (no .tex) o texto que está sendo juntado
      const c = s[i];
      if (c === '%') {
        let j = s.indexOf('\n', i); if (j < 0 || j > b) j = b;
        flush(); if (ctx.mostrarComentarios) out += `<span class="com">${esc(s.slice(i, j))}</span>`; else if (ctx.visual) out += `<span class="com-m" title="${esc(s.slice(i, j).replace(/^%+\s?/, ''))}">※</span>`;
        i = j; continue;
      }
      if (c === '$') {
        const dupla = s[i + 1] === '$';
        const abre = dupla ? 2 : 1;
        let j = i + abre, achou = -1;
        while (j < b) {
          if (s[j] === '\\') { j += 2; continue; }
          if (s[j] === '$' && (!dupla || s[j + 1] === '$')) { achou = j; break; }
          j++;
        }
        if (achou > 0) {
          flush();
          const interno = s.slice(i + abre, achou), fim = achou + abre;
          out += mathSpan(interno, dupla, i, fim, o);
          i = fim; continue;
        }
        buf += c; i++; continue;
      }
      if (c === '{') {
        const f = fechaChave(s, i);
        if (f < 0 || f >= b) { buf += c; i++; continue; }
        flush(); out += rt(s, i + 1, f, o); i = f + 1; continue;
      }
      if (c === '}') { i++; continue; }
      if (c !== '\\') { buf += c; i++; continue; }
      // ---- comandos
      const n1 = s[i + 1];
      if (n1 === '\\') {
        flush(); out += '<br>'; i += 2; if (s[i] === '*') i++;
        const op = pegaOpc(s, i, b); if (op && /^\s*[-\d.]/.test(s.slice(op.a, op.b))) i = op.next;
        continue;
      }
      if (n1 === '(' || n1 === '[') {
        const fecha = n1 === '(' ? '\\)' : '\\]';
        const p = s.indexOf(fecha, i + 2);
        if (p > 0 && p < b) { flush(); out += mathSpan(s.slice(i + 2, p), n1 === '[', i, p + 2, o); i = p + 2; continue; }
      }
      if (/[&%$#_{}]/.test(n1 || '')) { buf += n1; i += 2; continue; }
      if (n1 === ' ' || n1 === '\n') { buf += ' '; i += 2; continue; }
      if (n1 === ',' || n1 === ';' || n1 === ':') { buf += '\u2009'; i += 2; continue; }
      if (n1 === '!' || n1 === '/' || n1 === '-') { i += 2; continue; }
      if (n1 && ACENTOS[n1]) {
        let j = i + 2, ch = '';
        if (s[j] === '{') { const f = fechaChave(s, j); ch = s.slice(j + 1, f); j = f + 1; } else { ch = s[j] || ''; j++; }
        ch = ch.replace(/^\\i$/, 'ı').replace(/^\\j$/, 'ȷ');
        buf += (ch[0] || '') + ACENTOS[n1] + ch.slice(1); buf = buf.normalize('NFC'); i = j; continue;
      }
      if (!/[A-Za-z]/.test(n1 || '')) { buf += c; i++; continue; }
      const nome = /^[A-Za-z]+/.exec(s.slice(i + 1, i + 40))[0];
      let j = i + 1 + nome.length;
      if (s[j] === '*') j++;
      const resto = () => { while (j < b && /[ \t]/.test(s[j])) j++; };
      if (/^(item|only|uncover|visible|invisible|onslide|alert|textbf|textit|emph|textcolor|temporal|alt|action|structure|color|pause|textsl|textsc|underline)$/.test(nome)) {          // beamer: \item<2->, \only<3>{…}: a especificação de sobreposição não aparece
        const mo = /^<[^<>\n]{0,24}>/.exec(s.slice(j, j + 28)); if (mo) j += mo[0].length;
      }
      if (nome === 'pause') { i = j; continue; }
      if (/^(only|uncover|visible|onslide|action|temporal)$/.test(nome)) {          // o conteúdo aparece (a sobreposição só controla quando)
        const ar = pegaArg(s, j, b); if (ar) { flush(); out += rt(s, ar.a, ar.b, o); i = ar.next; continue; }
        i = j; continue;
      }
      if (nome === 'titlepage' && ctx.doc && /\\documentclass(\[[^\]]*\])?\{beamer\}/.test(ctx.doc.pre || '')) { flush(); out += tituloSlideHTML(ctx); i = j; continue; }
      if (ACENTOS_LETRA[nome] && (s[j] === '{' || (s[j] === ' ' && s[j + 1]))) {
        let ch, k = j; while (s[k] === ' ') k++;
        if (s[k] === '{') { const f = fechaChave(s, k); ch = s.slice(k + 1, f); j = f + 1; } else { ch = s[k]; j = k + 1; }
        buf += ((ch[0] || '') + ACENTOS_LETRA[nome] + ch.slice(1)).normalize('NFC'); i = j; continue;
      }
      // estado do TeX: \global, \newif, \Xtrue/\Xfalse, \ifX … \else … \fi, \gdef/\def (nada disso aparece como código)
      if (nome === 'global' || nome === 'protected') { i = j; resto(); continue; }
      if (nome === 'newif') { const mm = /^\s*\\if(\w+)/.exec(s.slice(j, j + 40)); i = j + (mm ? mm[0].length : 0); continue; }
      const fl = ctx.cfg && ctx.cfg.flagsIni;
      if (fl) {
        const mt = /^(\w+?)(true|false)$/.exec(nome);
        if (mt && mt[1] in fl) { estadoDe(ctx).flags[mt[1]] = mt[2] === 'true'; i = j; resto(); continue; }
        if (nome.startsWith('if') && nome.slice(2) in fl) {
          const f = P.acharFi(s, j, b, fl);
          if (f) { flush(); const v = estadoDe(ctx).flags[nome.slice(2)]; out += v ? rt(s, j, f.elseIni >= 0 ? f.elseIni : f.fiIni, o) : (f.elseIni >= 0 ? rt(s, f.elseFim, f.fiIni, o) : ''); i = f.fim; continue; }
        }
      }
      if (/^(gdef|def|edef|xdef)$/.test(nome)) {
        const mm = /^\s*\\([A-Za-z]+)((?:#\d)*)\s*\{/.exec(s.slice(j, j + 120));
        if (mm) { const ab = j + mm[0].length - 1, fi = fechaChave(s, ab); if (fi > 0 && fi < b) { estadoDe(ctx).defs['\\' + mm[1]] = { n: mm[2].length / 2, corpo: s.slice(ab + 1, fi) }; i = fi + 1; continue; } }
      }
      // ambientes
      if (nome === 'begin') {
        const an = pegaArg(s, j, b);
        if (an) {
          const envNome = s.slice(an.a, an.b);
          const f = fimAmbiente(s, an.next, envNome);
          if (f && f.fim <= b) {
            flush(); out += ambienteHTML(envNome, s, i, an.next, f.ini, f.fim, o);
            i = f.fim; continue;
          }
        }
        flush(); out += `<span class="cmd">\\begin</span>`; i = j; continue;
      }
      if (nome === 'end') { const an = pegaArg(s, j, b); i = an ? an.next : j; continue; }
      if (nome === 'item') { flush(); out += '<span class="bul">•</span> '; i = j; resto(); continue; }
      if (nome === 'color') {          // \color{red}…: troca a cor até o fim do grupo (como \bfseries faz com o negrito)
        let k = j; const mo = pegaOpc(s, k, b); if (mo) k = mo.next;
        const c1 = pegaArg(s, k, b), css = c1 ? (mo ? corModelo(s.slice(mo.a, mo.b), s.slice(c1.a, c1.b)) : corCss(ctx, s.slice(c1.a, c1.b))) : null;
        if (css) {
          flush(); i = c1.next; while (s[i] === ' ') i++;
          let h = envolve('cor', rt(s, i, b, o), css);
          if (/<div class=/.test(h)) h = h.replace(/^<span /, '<div ').replace(/<\/span>$/, '</div>');          // havia equação ou lista dentro: o invólucro é um bloco
          out += h; i = b; continue;
        }
      }
      if (DECL[nome] !== undefined) {
        flush(); const estilo = DECL[nome]; i = j;
        let h = envolve(estilo, rt(s, i, b, o));
        if (o.emLinha) h = h.replace(/^<div class="(al-[crl])">([\s\S]*)<\/div>$/, '<span class="$1 bloco-span">$2</span>');          // dentro de nota lateral/linha: um <div> quebraria o parágrafo
        out += h; i = b; continue;
      }
      if (CMD_ESTILO[nome]) {
        resto(); let extra = null;
        if (nome === 'textcolor' || nome === 'colorbox') {
          const mo = pegaOpc(s, j, b); if (mo) j = mo.next;          // \textcolor[rgb]{1,0,0}{…}
          const c1 = pegaArg(s, j, b); if (c1) { extra = s.slice(c1.a, c1.b); j = c1.next; }
          extra = extra ? (mo ? corModelo(s.slice(mo.a, mo.b), extra) : corCss(ctx, extra)) : null;
        }
        const ar = pegaArg(s, j, b);
        if (ar) { flush(); out += envolve(CMD_ESTILO[nome], rt(s, ar.a, ar.b, o), extra); i = ar.next; continue; }
      }
      if (nome === 'label') { const ar = pegaArg(s, j, b); if (ar) { flush(); if (ctx.mostrarRotulos) out += `<span class="rot">${esc(s.slice(ar.a, ar.b))}</span>`; i = ar.next; continue; } }
      if (/^(ref|eqref|autoref|cref|Cref|pageref|vref|nameref)$/.test(nome)) {
        const ar = pegaArg(s, j, b);
        if (ar) { flush(); const modo = nome === 'eqref' ? 'eqref' : (nome === 'autoref' || /cref/i.test(nome) ? 'autoref' : 'ref'); out += s.slice(ar.a, ar.b).split(',').map(k => referencia(ctx, k.trim(), modo)).join(', '); i = ar.next; continue; }
      }
      if (/^(cite|citep|citet|citealp|citeauthor|citeyear|parencite|textcite|nocite)$/.test(nome)) {
        let op = pegaOpc(s, j, b); let k2 = op ? op.next : j; const op2 = pegaOpc(s, k2, b); if (op2) { op = op2; k2 = op2.next; }
        const ar = pegaArg(s, k2, b);
        if (ar) {
          flush();
          if (nome !== 'nocite') {
            const chaves = s.slice(ar.a, ar.b).split(',').map(x => x.trim());
            const nums = chaves.map(k => (ctx.bib && ctx.bib[k]) ? ctx.bib[k] : k);
            out += `<span class="cit" data-k="${esc(chaves.join(','))}">[${nums.map(esc).join(', ')}${op ? ', ' + esc(s.slice(op.a, op.b)) : ''}]</span>`;
          }
          i = ar.next; continue;
        }
      }
      if (nome === 'footnote' || nome === 'thanks') {
        const ar = pegaArg(s, j, b);
        if (ar) {
          flush(); const n = ++ctx.fn, h = rt(s, ar.a, ar.b, o), marca = nome === 'thanks' ? '*' : n;
          if (ctx.notas) ctx.notas.push({ n: marca, html: h });          // aparece no pé do bloco
          out += `<sup class="fn" title="${esc(semTags(h))}">${marca}</sup>`; i = ar.next; continue;
        }
      }
      if (nome === 'url') { const ar = pegaArg(s, j, b); if (ar) { flush(); out += `<span class="url">${esc(s.slice(ar.a, ar.b))}</span>`; i = ar.next; continue; } }
      if (nome === 'href') { const u = pegaArg(s, j, b); const t = u && pegaArg(s, u.next, b); if (t) { flush(); out += `<span class="url" title="${esc(s.slice(u.a, u.b))}">${rt(s, t.a, t.b, o)}</span>`; i = t.next; continue; } }
      if (nome === 'caption' || nome === 'captionof' || nome === 'subcaption') {
        const op = pegaOpc(s, j, b); const ar = pegaArg(s, op ? op.next : j, b);
        if (ar) { flush(); const t = o.flt ? o.flt.tipo : 'Figure'; out += `<div class="cap"><b>${t}${o.flt && o.flt.num ? '&nbsp;' + o.flt.num : ''}.</b> ${rt(s, ar.a, ar.b, o)}</div>`; i = ar.next; continue; }
      }
      if (nome === 'includegraphics') {
        const op = pegaOpc(s, j, b); const ar = pegaArg(s, op ? op.next : j, b);
        if (ar) { flush(); out += imagemHTML(s.slice(ar.a, ar.b).trim(), op ? s.slice(op.a, op.b) : '', ctx); i = ar.next; continue; }
      }
      if (nome === 'today') { const loc = { pt: 'pt-BR', es: 'es-ES', fr: 'fr-FR' }[ctx.cfg.idioma] || 'en-US'; buf += new Date().toLocaleDateString(loc, { year: 'numeric', month: 'long', day: 'numeric' }); i = j; resto(); continue; }
      if (nome === 'par' || nome === 'medskip' || nome === 'bigskip' || nome === 'smallskip') { flush(); out += `<span class="pb"${o.semPos ? '' : ` data-s="${j}"`}></span>`; i = j; continue; }
      if (nome === 'verb' || nome === 'verb*' || nome === 'lstinline') {
        const d = s[j];
        if (d && d !== ' ' && d !== '\n' && d !== '{') { const f = s.indexOf(d, j + 1); if (f > 0 && f < b) { flush(); out += `<code class="verb">${esc(s.slice(j + 1, f))}</code>`; i = f + 1; continue; } }
        else if (d === '{') { const ar = pegaArg(s, j, b); if (ar) { flush(); out += `<code class="verb">${esc(s.slice(ar.a, ar.b))}</code>`; i = ar.next; continue; } }
      }
      if (nome === 'hrulefill' || nome === 'dotfill') { flush(); out += `<span class="fill${nome === 'dotfill' ? ' dot' : ''}"></span>`; i = j; continue; }
      if (nome === 'columnbreak') { i = j; resto(); continue; }
      if (nome === 'alert' || nome === 'structure') { const ar = pegaArg(s, j, b); if (ar) { flush(); out += `<strong class="alerta">${rt(s, ar.a, ar.b, o)}</strong>`; i = ar.next; continue; } }
      if (nome === 'tableofcontents') { flush(); out += sumarioHTML(ctx); i = j; continue; }
      if (nome === 'iffalse') { const f = s.indexOf('\\fi', j); if (f > 0 && f < b) { flush(); out += '<span class="com-m" title="trecho desligado com \\iffalse … \\fi">※</span>'; i = f + 3; continue; } }
      if (nome === 'lipsum') { const ar = pegaOpc(s, j, b); flush(); out += 'Lorem ipsum dolor sit amet, consectetuer adipiscing elit. Ut purus elit, vestibulum ut, placerat ac, adipiscing vitae, felis. Curabitur dictum gravida mauris.'; i = ar ? ar.next : j; continue; }
      if (nome === 'IEEEauthorblockN' || nome === 'IEEEauthorblockA') { const ar = pegaArg(s, j, b); if (ar) { flush(); out += `<div class="${nome === 'IEEEauthorblockN' ? 'afil-n' : 'afil'}">${rt(s, ar.a, ar.b, o)}</div>`; i = ar.next; continue; } }
      if (nome === 'address' || nome === 'affiliation' || nome === 'institute') { const op = pegaOpc(s, j, b); const ar = pegaArg(s, op ? op.next : j, b); if (ar) { flush(); out += `<div class="afil">${rt(s, ar.a, ar.b, o)}</div>`; i = ar.next; continue; } }
      if (nome === 'institution' || nome === 'city' || nome === 'country' || nome === 'department') { const ar = pegaArg(s, j, b); if (ar) { flush(); out += rt(s, ar.a, ar.b, o) + ' '; i = ar.next; continue; } }
      if (nome === 'email' || nome === 'ead') { const op = pegaOpc(s, j, b); const ar = pegaArg(s, op ? op.next : j, b); if (ar) { flush(); out += `<span class="email">${rt(s, ar.a, ar.b, o)}</span> `; i = ar.next; continue; } }
      if (nome === 'keywords') { const op = pegaOpc(s, j, b); const ar = pegaArg(s, op ? op.next : j, b); if (ar) { flush(); out += `<div class="kw"><b>${ctx.cfg.idioma === 'pt' ? 'Palavras-chave' : 'Keywords'}:</b> ${rt(s, ar.a, ar.b, o)}</div>`; i = ar.next; continue; } }
      if (nome === 'subjclass' || nome === 'corref' || nome === 'cortext' || nome === 'journal') { const op = pegaOpc(s, j, b); const ar = pegaArg(s, op ? op.next : j, b); i = ar ? ar.next : j; continue; }
      if (nome === 'markboth') { const a1 = pegaArg(s, j, b), a2 = a1 && pegaArg(s, a1.next, b); i = a2 ? a2.next : (a1 ? a1.next : j); continue; }
      if (nome === 'sep' || nome === 'and') { flush(); out += ', '; i = j; continue; }
      if (nome === 'IEEEPARstart') { const a1 = pegaArg(s, j, b), a2 = a1 && pegaArg(s, a1.next, b); if (a2) { flush(); out += `<span class="dropcap">${rt(s, a1.a, a1.b, o)}</span>${rt(s, a2.a, a2.b, o)}`; i = a2.next; continue; } }
      if (nome === 'block') { const a1 = pegaArg(s, j, b), a2 = a1 && pegaArg(s, a1.next, b); if (a2) { flush(); out += `<div class="blocoposter"><div class="bp-t">${rt(s, a1.a, a1.b, o)}</div><div>${rt(s, a2.a, a2.b, o)}</div></div>`; i = a2.next; continue; } }
      if (nome === 'column') { const ar = pegaArg(s, j, b); i = ar ? ar.next : j; continue; }
      if (nome === 'imprimircapa' || nome === 'imprimirfolhaderosto') { flush(); out += `<div class="marcador"><span class="mk-tit">${nome === 'imprimircapa' ? 'Capa' : 'Folha de rosto'}</span><span class="mk-nota">gerada pelo abnTeX2 com os dados do preâmbulo</span></div>`; i = j; if (s[i] === '*') i++; continue; }
      if (nome === 'textual' || nome === 'postextual' || nome === 'pretextual') { flush(); out += `<div class="pgbrk apx"><span>${({ textual: 'elementos textuais', postextual: 'elementos pós-textuais', pretextual: 'elementos pré-textuais' })[nome]}</span></div>`; i = j; continue; }
      if (nome === 'pdfbookmark') { let k = j; const op = pegaOpc(s, k, b); if (op) k = op.next; const a1 = pegaArg(s, k, b), a2 = a1 && pegaArg(s, a1.next, b); i = a2 ? a2.next : (a1 ? a1.next : j); continue; }
      if (nome === 'hrule') { flush(); out += '<hr class="hr-l">'; i = j; continue; }
      if (nome === 'newline' || nome === 'linebreak') { flush(); out += '<br>'; i = j; continue; }
      if (SIMBOLOS[nome] !== undefined) { flush(); out += SIMBOLOS[nome]; i = j; resto(); i = j; continue; }          // o TeX ignora os espaços depois de um comando (\textbackslash pause → \pause)
      if (nome === 'selectlanguage' || nome === 'babelprovide' || nome === 'languagename') { resto(); const ar = pegaArg(s, j, b); i = ar ? ar.next : j; continue; }
      if (nome === 'foreignlanguage' || nome === 'otherlanguage') { let k = j; const op = pegaOpc(s, k, b); if (op) k = op.next; const l1 = pegaArg(s, k, b); const tx = l1 && pegaArg(s, l1.next, b); if (tx) { flush(); out += rt(s, tx.a, tx.b, o); i = tx.next; continue; } }
      if (/^(vskip|hskip|kern|mkern|mskip|moveleft|moveright|raise|lower)$/.test(nome)) {          // medida solta: \vskip 0pt, \hskip 1em plus 1fil, \kern-2pt, \vskip\baselineskip
        const m = /^\s*(?:-?\s*[\d.]+\s*(?:true)?\s*(?:pt|em|ex|cm|mm|in|bp|pc|sp|dd|cc|mu|fil+|fill)\b(?:\s*(?:plus|minus)\s*-?\s*[\d.]+\s*(?:pt|em|ex|cm|mm|in|bp|pc|sp|dd|cc|mu|fil+|fill)\b)*|-?\s*[\d.]*\s*\\[A-Za-z]+)/.exec(s.slice(j, b));
        if (m) { resto(); i = j + m[0].length; continue; }
      }
      if (IGNORA_1.has(nome)) { resto(); const ar = pegaArg(s, j, b); i = ar ? ar.next : j; continue; }
      if (IGNORA_0.has(nome)) { i = j; resto(); continue; }
      if (nome === 'phantomsection' || nome === 'hline' || nome === 'cline' || nome === 'toprule' || nome === 'midrule' || nome === 'bottomrule') { i = j; continue; }
      if (nome === 'texorpdfstring') { const a1 = pegaArg(s, j, b), a2 = a1 && pegaArg(s, a1.next, b); if (a1 && a2) { flush(); out += rt(s, a1.a, a1.b, o); i = a2.next; continue; } }
      if (nome === 'marginpar') { const op = pegaOpc(s, j, b); const ar = pegaArg(s, op ? op.next : j, b); if (ar) { flush(); out += `<span class="marg">${rt(s, ar.a, ar.b, Object.assign({}, o, { emLinha: true }))}</span>`; i = ar.next; continue; } }
      if (nome === 'tagform' && s[j] === '@') { const ar = pegaArg(s, j + 1, b); if (ar) { flush(); out += '(' + rt(s, ar.a, ar.b, o) + ')'; i = ar.next; continue; } }
      if (nome === 'hyperref') { const op = pegaOpc(s, j, b); const ar = pegaArg(s, op ? op.next : j, b); if (ar) { flush(); out += rt(s, ar.a, ar.b, o); i = ar.next; continue; } }
      if (nome === 'sout' || nome === 'st') { const ar = pegaArg(s, j, b); if (ar) { flush(); out += `<s>${rt(s, ar.a, ar.b, o)}</s>`; i = ar.next; continue; } }
      if (nome === 'makebox' || nome === 'framebox' || nome === 'parbox') {          // [largura][posição]{texto}: só o texto
        let k = j; for (let q = 0; q < 2; q++) { const op = pegaOpc(s, k, b); if (op) k = op.next; }
        if (nome === 'parbox') { const w = pegaArg(s, k, b); if (w) k = w.next; }
        const ar = pegaArg(s, k, b); if (ar) { flush(); out += envolve(nome === 'framebox' ? 'box' : 'rm', rt(s, ar.a, ar.b, o)); i = ar.next; continue; }
      }
      if (/^(newcommand|renewcommand|providecommand|newenvironment|renewenvironment|definecolor|newcounter|DeclareMathOperator)$/.test(nome)) {          // definição no meio do texto: não aparece
        let k = j; while (k < b && /[ \t]/.test(s[k])) k++;
        if (s[k] === '\\') { k++; while (k < b && /[A-Za-z]/.test(s[k])) k++; } else { const a1 = pegaArg(s, k, b); if (a1) k = a1.next; }
        for (let q = 0; q < 4; q++) { const op = pegaOpc(s, k, b); if (op) { k = op.next; continue; } const ar = pegaArg(s, k, b); if (!ar) break; k = ar.next; if (q >= 1 && nome !== 'definecolor' && nome !== 'newenvironment' && nome !== 'renewenvironment') break; }
        i = k; continue;
      }
      if (/^(hangindent|hangafter|parindent|parskip|baselineskip|leftskip|rightskip)$/.test(nome)) { const mm = /^\s*=\s*-?[\d.]+\s*(?:[a-z]{2})?/.exec(s.slice(j, b)); i = j + (mm ? mm[0].length : 0); continue; }
      if (/^(settowidth|settoheight|rule|rlap|llap|clap|rowcolor|cellcolor)$/.test(nome)) {
        let k = j; const op = pegaOpc(s, k, b); if (op) k = op.next;
        const quantos = /^(rule|settowidth|settoheight)$/.test(nome) ? 2 : 1;
        for (let q = 0; q < quantos; q++) { const ar = pegaArg(s, k, b); if (ar) k = ar.next; }
        i = k; continue;
      }
      // contadores do LaTeX: \refstepcounter{c}, \stepcounter{c}, \thec, \arabic{c}
      if (/^(refstepcounter|stepcounter|addtocounter)$/.test(nome) && ctx.cont) { const ar = pegaArg(s, j, b); if (ar) { const c = s.slice(ar.a, ar.b).trim(); if (nome !== 'addtocounter') ctx.cont[c] = (ctx.cont[c] || 0) + 1; i = ar.next; continue; } }
      if (nome === 'arabic' && ctx.cont) { const ar = pegaArg(s, j, b); if (ar) { buf += String(ctx.cont[s.slice(ar.a, ar.b).trim()] || 0); i = ar.next; continue; } }
      if (ctx.cont && /^the[A-Za-z]+$/.test(nome) && ctx.cont[nome.slice(3)] !== undefined) { buf += String(ctx.cont[nome.slice(3)]); i = j; continue; }
      // macro do usuário (\newcommand), expandida no texto
      const mac = (ctx.est && ctx.est.defs['\\' + nome]) || (ctx.cfg && ctx.cfg.macrosTxt && ctx.cfg.macrosTxt['\\' + nome]);          // as chaves guardam a barra: '\\cor'
      if (mac && (o.prof || 0) < 6) {
        const args = []; let k = j;
        for (let q = 0; q < mac.n; q++) { const ar = pegaArg(s, k, b); if (!ar) break; args.push(s.slice(ar.a, ar.b)); k = ar.next; }
        if (args.length === mac.n) {
          flush();
          const exp = substituiArgs(mac.corpo, args);
          out += rt(exp, 0, exp.length, Object.assign({}, o, { prof: (o.prof || 0) + 1, semPos: true }));
          i = k; continue;
        }
      }
      flush(); out += `<span class="cmd">\\${nome}</span>`; i = j;
    }
    flush();
    return out;
  }

  /** \includegraphics: mostra a imagem de verdade (servida da pasta do .tex); sem arquivo ou formato não exibível, um marcador */
  function imagemHTML(arquivo, opcoes, ctx) {
    const marcador = txt => `<div class="img">🖼 ${esc(arquivo)}${txt ? ' <span class="muted">(' + txt + ')</span>' : ''}</div>`;
    if (!ctx.caminho) return marcador('salve o documento para ver a imagem');
    if (/\.pdf$/i.test(arquivo) || (!/\.[A-Za-z0-9]+$/.test(arquivo) && ctx.pdfFig && ctx.pdfFig(arquivo))) return `<div class="imgbox"><img class="figimg" src="/api/imagem?caminho=${encodeURIComponent(ctx.caminho)}&amp;arquivo=${encodeURIComponent(arquivo)}&amp;png=1" alt="${esc(arquivo)}" style="max-width:100%" onerror="this.outerHTML='&lt;div class=&quot;img&quot;&gt;🖼 ${esc(arquivo).replace(/'/g, '')} &lt;span class=&quot;muted&quot;&gt;(PDF não encontrado ou ilegível)&lt;/span&gt;&lt;/div&gt;'"></div>`;
    if (/\.(eps|ps)$/i.test(arquivo)) return marcador('PDF/EPS: aparece no PDF compilado').replace('<div class="img"', `<div class="img" data-chk="/api/imagem?caminho=${encodeURIComponent(ctx.caminho)}&amp;arquivo=${encodeURIComponent(arquivo)}&amp;existe=1" data-arq="${esc(arquivo)}"`);
    const w = /width\s*=\s*([0-9.]+)\s*\\(?:line|text|column)width/.exec(opcoes || ''), cm = /width\s*=\s*([0-9.]+\s*(?:cm|mm|in|pt|em))/.exec(opcoes || '');
    const largura = w ? `width:${Math.min(100, Math.round(+w[1] * 100))}%;` : cm ? `width:${cm[1].replace(/\s+/g, '')};` : '';
    const url = `/api/imagem?caminho=${encodeURIComponent(ctx.caminho)}&amp;arquivo=${encodeURIComponent(arquivo)}`;
    return `<div class="imgbox"><img class="figimg" src="${url}" alt="${esc(arquivo)}" style="${largura}max-width:100%"></div>`;
  }

  function mathSpan(interno, display, ini, fim, o) {
    const pos = o.semPos ? '' : ` data-s="${ini}" data-e="${fim}"`;
    const h = mathHTML(interno, display, o.ctx), dt = ` data-tex="${esc(interno.trim())}"`;          // o TeX vai junto: copiar do Visual devolve o código, não os caracteres do KaTeX (copia_visual.js)
    return display ? `<div class="mdisp mj"${pos}${dt}>${h}</div>` : `<span class="mj"${pos}${dt}>${h}</span>`;
  }

  /* ------------------------------------------------------------ ambientes dentro do texto */
  function ambienteHTML(nome, s, i0, cIni, cFim, iFim, o) {
    const ctx = o.ctx;
    const cfg = ctx.cfg;
    if (P.MATH_ENVS.has(nome)) {
      const a = (o.eqs || []).find(x => x.s === i0);
      let tex;
      const base = nome.replace('*', '');
      if (a) tex = base === 'displaymath' ? s.slice(a.cs, a.ce) : eqTeX(s, a);
      else {
        const loc = P.ambientesDeEquacao(s.slice(i0, iFim))[0];
        tex = base === 'displaymath' || !loc ? s.slice(cIni, cFim) : eqTeX(s.slice(i0, iFim), loc);
      }
      const pos = o.semPos ? '' : ` data-s="${i0}" data-e="${iFim}"`;
      return `<div class="mdisp mj"${pos} data-tex="${esc(String(tex).trim())}">${mathHTML(tex, true, ctx)}</div>`;
    }
    if (nome === 'itemize' || nome === 'enumerate' || nome === 'description' || (cfg.listEnvs && cfg.listEnvs.has(nome))) {
      const h = listaHTML(nome, s, cIni, cFim, o), e = cfg.envs && cfg.envs[nome];
      return e ? `<div class="thm st-caixa" style="${caixaEstilo(e.caixa, ctx)}"><span class="th"${estiloTitulo(e, ctx)}>${esc(e.titulo)}${e.ponto || ''}</span>${e.quebra ? '' : ' '}${h}</div>` : h;
    }
    if (cfg.caixas && (cfg.caixas[nome] || /^(mdframed|framed|tcolorbox|shaded|snugshade|leftbar)$/.test(nome))) {          // caixa do documento: com as cores e bordas da definição
      let k = cIni, c = cfg.caixas[nome] || {};
      const op = pegaOpc(s, k, cFim); if (op) { if (!cfg.caixas[nome]) c = P.caixaDeOpts(P.parseOpts(s.slice(op.a, op.b))); k = op.next; }
      return `<div class="caixa" style="${caixaEstilo(c, ctx)}">${rt(s, k, cFim, o)}</div>`;
    }
    if (/^(block|alertblock|exampleblock)$/.test(nome)) return blocoBeamerHTML(nome, s, cIni, cFim, o);          // beamer: caixa com título (azul / vermelha / verde)
    if (nome === 'columns') {          // beamer: colunas lado a lado ([T] = alinhadas pelo topo)
      const po = pegaOpc(s, cIni, cFim), al = po ? s.slice(po.a, po.b) : '';
      return `<div class="bm-cols" style="align-items:${/\bT\b|\bt\b/.test(al) ? 'flex-start' : /\bb\b/.test(al) ? 'flex-end' : 'center'}">${rt(s, po ? po.next : cIni, cFim, o)}</div>`;
    }
    if (nome === 'column') {
      let k = cIni; const po = pegaOpc(s, k, cFim); if (po) k = po.next;
      const ar = pegaArg(s, k, cFim); let w = ''; if (ar) { const mw = /^\s*([\d.]+)\s*\\(?:text|line)width/.exec(s.slice(ar.a, ar.b)); if (mw) w = `flex:0 0 calc(${(parseFloat(mw[1]) * 100).toFixed(1)}% - 8px);max-width:calc(${(parseFloat(mw[1]) * 100).toFixed(1)}% - 8px);`; k = ar.next; }
      return `<div class="bm-col" style="${w}">${rt(s, k, cFim, o)}</div>`;
    }
    if (nome === 'center') return `<div class="al-c">${rt(s, cIni, cFim, o)}</div>`;
    if (nome === 'flushleft') return `<div class="al-l">${rt(s, cIni, cFim, o)}</div>`;
    if (nome === 'flushright') return `<div class="al-r">${rt(s, cIni, cFim, o)}</div>`;
    if (nome === 'quote' || nome === 'quotation') return `<blockquote>${rt(s, cIni, cFim, o)}</blockquote>`;
    if (nome === 'abstract') return `<div class="abstract"><div class="abs-t">${ctx.cfg.idioma === 'pt' ? 'Resumo' : 'Abstract'}</div>${rt(s, cIni, cFim, o)}</div>`;
    if (/^(tikzpicture|axis|pgfpicture|tikzcd|forest)$/.test(nome)) return `<span class="figtikz" data-tkz="${encodeURIComponent(s.slice(i0, iFim).length < 30000 ? s.slice(i0, iFim) : '')}" title="Desenho TikZ: o código só se edita no Modo TeX">▦ Desenho (TikZ)</span>`;          // desenho dentro de outro texto (ex.: nota lateral)
    if (/^(tabular|tabular\*|array|tabularx|tabulary|longtable|longtable\*|supertabular)$/.test(nome)) return tabelaHTML(nome, s, cIni, cFim, o);
    if (nome === 'figure' || nome === 'table' || nome === 'figure*' || nome === 'table*') { const po = /^\s*\[[^\]]*\]/.exec(s.slice(cIni, cFim)); return `<figure class="flt">${rt(s, cIni + (po ? po[0].length : 0), cFim, Object.assign({}, o, { flt: { tipo: /^figure/.test(nome) ? 'Figure' : 'Table', num: '' } }))}</figure>`; }
    if (nome === 'proof') return provaHTML(s, cIni, cFim, o);
    if (cfg.thm[nome]) return enunciadoHTML(nome, s, cIni, cFim, o, '');
    if (nome === 'minipage') {          // [c]{0.3\textwidth}: colunas lado a lado
      let k = cIni; const po = pegaOpc(s, k, cFim), alin = po ? s.slice(po.a, po.b).trim() : 'c'; if (po) k = po.next;
      const ar = pegaArg(s, k, cFim); let w = '';
      if (ar) { const mw = /^\s*([\d.]+)\s*\\(?:text|line)width/.exec(s.slice(ar.a, ar.b)); if (mw) w = `width:calc(${(parseFloat(mw[1]) * 100).toFixed(1)}% - 1px);`; k = ar.next; }
      return `<div class="mini mp" style="${w}align-self:${alin === 't' ? 'flex-start' : alin === 'b' ? 'flex-end' : 'center'}">${rt(s, k, cFim, o)}</div>`;
    }
    if (nome === 'spacing' || nome === 'small' || nome === 'footnotesize' || nome === 'large') return `<div class="mini">${rt(s, cIni, cFim, o)}</div>`;
    if (VERB(nome)) return `<pre class="verb">${esc(s.slice(cIni, cFim).replace(/^\n/, ''))}</pre>`;
    return `<div class="env-desc"><span class="chip-env">${esc(nome)}</span>${rt(s, cIni, cFim, o)}</div>`;
  }
  const VERB = n => /^(verbatim\*?|lstlisting|minted|comment)$/.test(n);

  function listaHTML(nome, s, cIni, cFim, o) {
    const nivel = o.nivelLista || 0;
    // acha os \item do nível zero
    const re = /(?<!\\)%[^\n]*|\\begin\{([^}\n]*)\}|\\end\{([^}\n]*)\}|\\item\b/g;
    re.lastIndex = cIni;
    let d = 0, m; const itens = [];
    let opcoes = null; let k0 = cIni;
    const op = pegaOpc(s, cIni, cFim); if (op && nome === 'enumerate') { opcoes = s.slice(op.a, op.b); k0 = op.next; re.lastIndex = k0; }
    while ((m = re.exec(s)) && m.index < cFim) {
      if (m[0][0] === '%') continue;
      if (m[1] !== undefined) { if (/^(itemize|enumerate|description)$/.test(m[1])) d++; continue; }
      if (m[2] !== undefined) { if (/^(itemize|enumerate|description)$/.test(m[2])) d--; continue; }
      if (d === 0) {
        let k = m.index + m[0].length; let rotulo = null;
        const sp = /^<[^<>\n]{0,24}>/.exec(s.slice(k, k + 28)); if (sp) k += sp[0].length;          // beamer: \item<2->
        const o2 = pegaOpc(s, k, cFim); if (o2) { rotulo = s.slice(o2.a, o2.b); k = o2.next; }
        itens.push({ ini: k, rotulo, pos: m.index });
      }
    }
    itens.forEach((it, n) => { it.fim = n + 1 < itens.length ? itens[n + 1].pos : cFim; });
    const oo = Object.assign({}, o, { nivelLista: nivel + 1 });
    const fmt = formatoEnum(opcoes, nivel, o.ctx.secTxt);
    const marcas = itens.map((it, n) => (it.rotulo !== null ? rt(it.rotulo, 0, it.rotulo.length, Object.assign({}, o, { semPos: true })) : nome === 'enumerate' ? esc(fmt(n + 1)) : nome === 'itemize' ? '•' : ''));
    const larg = Math.max(1.4, ...marcas.map(m => m.replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/g, 'x').length * 0.6 + 0.4));          // o maior rótulo manda: todos os itens começam na mesma coluna
    const proprio = !/^(itemize|enumerate|description)$/.test(nome);
    let html = `<ul class="lst l-${nome}${proprio ? ' l-proprio' : ''}" style="--mkw:${larg.toFixed(2)}em">`;
    itens.forEach((it, n) => {
      let marca;
      if (it.rotulo !== null) marca = rt(it.rotulo, 0, it.rotulo.length, Object.assign({}, o, { semPos: true }));
      else if (nome === 'enumerate') marca = esc(fmt(n + 1));
      else if (nome === 'itemize') marca = ['•', '–', '∗', '·'][nivel % 4];
      else marca = '';
      html += `<li${o.semPos ? '' : ` data-s="${it.pos}" data-e="${it.fim}"`}><span class="mk${nome === 'description' ? ' dsc' : ''}">${marca}</span><div class="it">${rt(s, it.ini, it.fim, oo)}</div></li>`;
    });
    return html + '</ul>';
  }

  function formatoEnum(opcoes, nivel, secTxt) {
    const padrao = [n => n + '.', n => '(' + String.fromCharCode(96 + n) + ')', n => P.ROMANO(n).toLowerCase() + '.', n => String.fromCharCode(64 + n) + '.'][nivel % 4];
    if (!opcoes) return padrao;
    let p = opcoes.replace(/^.*label\s*=\s*/, '').replace(/,.*$/, '').replace(/\\textup\{|\\textrm\{|\\textbf\{/g, '');
    p = p.replace(/\\thesection/g, '\u0001').replace(/\\roman\*/, 'i').replace(/\\Roman\*/, 'I').replace(/\\alph\*/, 'a').replace(/\\Alph\*/, 'A').replace(/\\arabic\*/, '1').replace(/[{}]/g, '');
    const m = /([1aAiI])/.exec(p);
    if (!m) return padrao;
    const pre = p.slice(0, m.index), pos = p.slice(m.index + 1), t = m[1];
    return n => (pre + (t === '1' ? n : t === 'a' ? String.fromCharCode(96 + n) : t === 'A' ? String.fromCharCode(64 + n) : t === 'i' ? P.ROMANO(n).toLowerCase() : P.ROMANO(n)) + pos).replace(/\u0001/g, secTxt || '');
  }

  const ctx0 = o => o.ctx;
  /** especificação de colunas -> alinhamento de cada uma ('l' | 'c' | 'r'): |l|c|r|, p{3cm}, *{8}{>{\centering}p{1cm}|}, >{\raggedleft}X … */
  function colunasTabela(spec) {
    let t = spec;
    for (let n = 0; n < 4; n++) t = t.replace(/\*\{(\d+)\}\{((?:[^{}]|\{[^{}]*\})*)\}/g, (m, k, x) => x.repeat(Math.min(+k, 40)));
    const r = []; let i = 0, forca = null;
    while (i < t.length) {
      const c = t[i];
      if (c === '>' || c === '<' || c === '@' || c === '!') {
        let j = i + 1; if (t[j] === '{') { const f = fechaChave(t, j); const g = t.slice(j + 1, f < 0 ? t.length : f); if (c === '>') { if (/\\centering/.test(g)) forca = 'c'; else if (/\\raggedleft/.test(g)) forca = 'r'; else if (/\\raggedright/.test(g)) forca = 'l'; } j = f < 0 ? t.length : f + 1; }
        i = j; continue;
      }
      if (/[lcr]/.test(c)) { r.push(forca || c); forca = null; i++; continue; }
      if (/[pmbXY]/.test(c)) { r.push(forca || 'l'); forca = null; i++; if (t[i] === '{') { const f = fechaChave(t, i); i = f < 0 ? t.length : f + 1; } continue; }
      i++;
    }
    return r;
  }
  function tabelaHTML(nome, s, cIni, cFim, o) {
    let k = cIni;
    if (nome === 'tabular*' || nome === 'tabularx' || nome === 'tabulary') { const w = pegaArg(s, k, cFim); if (w) k = w.next; }
    const op = pegaOpc(s, k, cFim); if (op) k = op.next;
    const cols = pegaArg(s, k, cFim); let alin = [];
    if (cols) { k = cols.next; alin = colunasTabela(s.slice(cols.a, cols.b)); }
    let corpo = s.slice(k, cFim);
    if (/^(longtable|supertabular)\*?$/.test(nome)) corpo = corpo.replace(/\\endfirsthead[\s\S]*?\\endhead/, '').replace(/\\end(?:first)?head|\\end(?:last)?foot/g, '');
    const linhas = P.linhasDoAmbiente(corpo);
    const macCor = c => { const mm = ctx0(o).cfg.macrosTxt['\\' + c]; const r = mm && /^\s*\\cellcolor\{([^}]*)\}/.exec(mm.corpo); return r ? r[1] : null; };
    let html = '<table class="tex-tab">';
    const sem = Object.assign({}, o, { semPos: true });
    for (const l0 of linhas) {
      const l = P.semComentarios(l0);          // um % esconde o resto da linha, inclusive os & (senão as células deslocam)
      const temHline = /\\hline|\\midrule|\\toprule|\\bottomrule/.test(l);
      const limpo = l.replace(/\\(hline|midrule|toprule|bottomrule|cline\{[^}]*\})/g, '');
      const cel = []; let ini = 0, d = 0;
      for (let q = 0; q < limpo.length; q++) { const c = limpo[q]; if (c === '\\') { q++; continue; } if (c === '{') d++; else if (c === '}') d--; else if (c === '&' && d === 0) { cel.push(limpo.slice(ini, q)); ini = q + 1; } }
      cel.push(limpo.slice(ini));
      if (cel.length === 1 && cel[0].trim() === '') { continue; }
      const rc = /\\rowcolor\{([^}]*)\}/.exec(l); const bgLinha = rc ? corCss(o.ctx, rc[1]) : null;
      html += `<tr class="${temHline ? 'hl' : ''}"${bgLinha ? ` style="background:${bgLinha}"` : ''}>`;
      let col = 0;
      for (let c of cel) {
        let span = 1, a = alin[col] || 'l';
        const mc = /^\s*\\multicolumn\{(\d+)\}\{([^}]*)\}\{([\s\S]*)\}\s*$/.exec(c);
        if (mc) { span = +mc[1]; a = (mc[2].match(/[lcr]/) || ['c'])[0]; c = mc[3]; }
        const cc = /\\cellcolor\{([^}]*)\}/.exec(c) || (/\\([A-Za-z]+)/.exec(c) && [null, macCor(/\\([A-Za-z]+)/.exec(c)[1])]);
        const bg = cc && cc[1] ? corCss(o.ctx, cc[1]) : null;
        html += `<td colspan="${span}" class="a-${a}"${bg ? ` style="background:${bg}"` : ''}>${rt(c, 0, c.length, sem)}</td>`;
        col += span;
      }
      html += '</tr>';
    }
    return html + '</table>';
  }

  function provaHTML(s, cIni, cFim, o, titulo) {
    let k = cIni, cab = titulo || o.ctx.cfg.proofname || ({ pt: 'Demonstração', es: 'Demostración', fr: 'Démonstration' }[o.ctx.cfg.idioma] || 'Proof');
    const op = pegaOpc(s, k, cFim);
    let cabHTML = esc(cab);
    if (op) { cabHTML = rt(s, op.a, op.b, o); k = op.next; }
    qedAtual = qedDoDoc(o.ctx.cfg);          // \qedsymbol do documento (cheio ou vazio); \qedhere dentro da última equação põe o símbolo nela e a prova não ganha outro
    const aqui = /\\qedhere/.test(s.slice(k, cFim)), corpo = rt(s, k, cFim, o);
    return `<div class="proof"><span class="ph">${cabHTML}.</span> ${corpo}${aqui ? '' : `<span class="qed">${qedAtual.html}</span>`}</div>`;
  }

  /** aparência de uma caixa (\newmdenv/\newtcolorbox): cores, espessura, lados e cantos; o tema escuro escurece o fundo pelo CSS */
  function caixaEstilo(c, ctx) {
    c = c || {};
    const l = corCss(ctx, c.linha) || 'currentColor', f = corCss(ctx, c.fundo);
    const w = c.larg ? Math.max(1, Math.round(c.larg * 1.33 * 10) / 10) : 1, L = c.lados || { t: true, b: true, l: true, r: true };
    let st = `--cx-linha:${l};` + (f ? `--cx-fundo:${f};` : '');
    if (L.t && L.b && L.l && L.r) st += `border:${w}px solid var(--cx-linha);`;
    else st += ['top', 'bottom', 'left', 'right'].map((n, i) => `border-${n}:${[L.t, L.b, L.l, L.r][i] ? w + 'px solid var(--cx-linha)' : '0'};`).join('');
    if (c.raio) st += `border-radius:${c.raio}px;`;
    return st;
  }
  const estiloTitulo = (d, ctx) => { const c = d && d.corTitulo ? corCss(ctx, d.corTitulo) : null; return c ? ` style="--tc:${c};color:${c}"` : ''; };
  /** beamer: block / alertblock / exampleblock = caixa com título; teoremas e definições do beamer usam o mesmo desenho */
  function blocoBeamerHTML(nome, s, cIni, cFim, o) {
    let k = cIni; const sp = /^<[^<>\n]{0,24}>/.exec(s.slice(k, k + 28)); if (sp) k += sp[0].length;
    const ar = pegaArg(s, k, cFim); if (ar) k = ar.next;
    return `<div class="bm-bloco bm-${nome}"><div class="bm-bt">${ar ? rt(s, ar.a, ar.b, o) : '&nbsp;'}</div><div class="bm-bc">${rt(s, k, cFim, o)}</div></div>`;
  }

  function enunciadoHTML(nome, s, cIni, cFim, o, num) {
    const d = o.ctx.cfg.thm[nome];
    if (d && d.blocoBeamer) return blocoBeamerHTML(nome, s, cIni, cFim, o);
    if (d && o.ctx.cfg.beamer) {          // slides: teorema/definição/exemplo viram caixas do beamer, sem número
      let k = cIni; const so = /^<[^<>\n]{0,24}>/.exec(s.slice(k, k + 28)); if (so) k += so[0].length;
      let nota = ''; const op = pegaOpc(s, k, cFim); if (op) { nota = rt(s, op.a, op.b, o); k = op.next; }
      return `<div class="bm-bloco ${/^(example|examples|exemplo|exemplos|exercise)$/.test(nome) ? 'bm-exampleblock' : 'bm-block'}"><div class="bm-bt">${esc(d.titulo)}${num ? ' ' + esc(num) : ''}${nota ? ' (' + nota + ')' : ''}</div><div class="bm-bc">${rt(s, k, cFim, o)}</div></div>`;
    }
    let k = cIni, nota = '';
    const op = pegaOpc(s, k, cFim);
    if (op) { nota = rt(s, op.a, op.b, o); k = op.next; }
    // enunciado definido pelo usuário com \newenvironment[1][Título]: a opção SUBSTITUI o título (não é o "(Nome)" dos teoremas)
    const base = d && d.optTitulo && d.modelo ? esc(d.modelo).replace('#1', nota || esc(d.optDefault)) : esc(d ? d.titulo : nome);
    const cab = `${base}${num ? '&nbsp;' + num : ''}`;
    const ponto = d && d.ponto !== undefined ? d.ponto : '.', paren = nota && !(d && d.optTitulo);
    const cx = d && d.caixa ? ` style="${caixaEstilo(d.caixa, o.ctx)}"` : '';
    const eeId = (o.ctx.cfg.estiloEnv || {})[nome] || o.ctx.cfg.estiloEnun, ee = eeId && eeId !== 'classico' && !(d && d.caixa) ? ' ee-' + eeId : '';          // estilo escolhido em "Estilo dos enunciados"
    return `<div class="thm st-${d ? d.estilo : 'plain'}${ee} th-${nome.replace(/[^a-z]/gi, '')}"${cx}><span class="th"${estiloTitulo(d, o.ctx)}>${cab}${ponto}</span>${paren ? `<span class="th tn"> (${nota})</span>` : ''} ${d && d.quebra ? '<br>' : ''}${rt(s, k, cFim, o)}</div>`;
  }

  /* ------------------------------------------------------------ blocos */
  function novoCtx(doc, opcoes) {
    return Object.assign({ doc, cfg: doc.cfg, labels: doc.labels, bib: doc.bib, macros: doc.cfg.macros, fn: 0, mostrarComentarios: false, mostrarRotulos: false }, opcoes || {});
  }

  function tituloDoc(ctx) {
    const cfg = ctx.cfg, o = { ctx, semPos: true };
    const R = t => rt(t, 0, t.length, o);
    let h = '<div class="maketitle">';
    if (cfg.titulo) h += `<h1 class="titulo">${R(cfg.titulo)}</h1>`;
    if (cfg.autor) h += `<div class="autor">${R(cfg.autor.replace(/\\and/g, ' &nbsp;&nbsp; '))}</div>`;
    h += `<div class="data">${cfg.data ? R(cfg.data) : (/\\date\s*\{\s*\}/.test(ctx.doc.pre) ? '' : R('\\today'))}</div>`;
    return h + '</div>';
  }

  /** beamer: \titlepage = título, subtítulo, autor, instituição e data do preâmbulo */
  function tituloSlideHTML(ctx) {
    const pre = (ctx.doc && ctx.doc.pre) || '', o = { ctx, semPos: true }, R = t => rt(t, 0, t.length, o);
    const pega = cmd => { const m = new RegExp('\\\\' + cmd + '\\s*(?:\\[[^\\]]*\\])?\\s*\\{').exec(pre); if (!m) return ''; const ab = m.index + m[0].length - 1, fi = fechaChave(pre, ab); return fi > 0 ? pre.slice(ab + 1, fi) : ''; };
    const tit = pega('title') || ctx.cfg.titulo || '', sub = pega('subtitle'), au = pega('author') || ctx.cfg.autor || '', inst = pega('institute');
    const dt = /\\date\s*\{\s*\}/.test(pre) ? '' : (pega('date') || ctx.cfg.data || '\\today');
    return `<div class="bm-titulo">${tit ? `<div class="bm-tt">${R(tit)}</div>` : ''}${sub ? `<div class="bm-st">${R(sub)}</div>` : ''}${au ? `<div class="bm-au">${R(au.replace(/\\and/g, ' · '))}</div>` : ''}${inst ? `<div class="bm-in">${R(inst)}</div>` : ''}${dt ? `<div class="bm-dt">${R(dt)}</div>` : ''}</div>`;
  }

  function sumarioHTML(ctx) {
    const items = ctx.doc.blocos.filter(b => b.kind === 'secao' && b.nivel >= 0 && b.nivel <= 2 && !b.estrela);
    const o = { ctx, semPos: true };
    const titulo = ctx.cfg.idioma === 'pt' ? 'Sumário' : 'Contents';
    return `<div class="toc"><div class="toc-t">${titulo}</div>${items.map(b => `<div class="toc-i n${b.nivel}"><span class="tn">${b.num}</span> ${rt(b.src, b.tIni, b.tFim, o)}</div>`).join('')}</div>`;
  }

  /** o bloco em HTML; as notas de rodapé dele vêm numeradas logo abaixo, numa área pequena */
  function renderBloco(b, ctx) {
    ctx.notas = [];
    let h; try { h = renderBlocoBase(b, ctx); } finally { var notas = ctx.notas; ctx.notas = null; }
    if (h.includes('class="mini mp"')) h = `<div class="mp-linha">${h}</div>`;          // minipages seguidas ficam lado a lado, numa linha
    if (!notas.length || b.kind === 'comentario') return h;
    return h + `<div class="fnotas">${notas.map(x => `<div class="fnota"><sup>${x.n}</sup><span>${x.html}</span></div>`).join('')}</div>`;
  }
  function renderBlocoBase(b, ctx) {
    const o = { ctx, eqs: b.eqs || [] };
    const s = b.src;
    ctx.secTxt = b.secTxt || '';
    ctx.est = b.est0 ? JSON.parse(JSON.stringify(b.est0)) : undefined;          // flags e \gdef do TeX no ponto onde o bloco começa
    ctx.cont = Object.assign({}, b.cont0 || {});          // contadores do LaTeX (\refstepcounter…) no ponto onde o bloco começa
    switch (b.kind) {
      case 'secao': {
        const h = Math.max(1, Math.min(6, b.nivel + (b.nivel <= 0 ? 1 : 1)));
        const t = rt(s, b.tIni, b.tFim, o);
        const mostraNum = b.num && !(ctx.cfg.semNumero && ctx.cfg.semNumero.has(b.nivel));
        const num = mostraNum ? `<span class="sn">${b.num}</span> ` : '';
        const cc = ctx.cfg.secCor && ctx.cfg.secCor[b.nivel] ? corCss(ctx, ctx.cfg.secCor[b.nivel]) : null, sty = cc ? ` style="--tc:${cc};color:${cc}"` : '';
        if (b.nivel >= 4) return `<p class="runin"><b>${num}${t}.</b></p>`;
        return `<h${h} class="sec l${b.nivel}"${sty}>${num}${t}</h${h}>`;
      }
      case 'paragrafo':
        if (/^[{}\s]*$/.test(s)) return ctx.visual ? `<div class="oculto-vis" title="${esc(s.trim())}"></div>` : `<div class="bruto mini"><span class="chip-env">grupo</span><code>${esc(s.trim())}</code></div>`;          // { ou } soltos (abrem/fecham um grupo)
        return `<p>${rt(s, 0, s.length, o)}</p>`;
      case 'enunciado': return enunciadoHTML(b.env, s, b.cIni, b.cFim, o, b.num);
      case 'prova': return provaHTML(s, b.cIni, b.cFim, o, (ctx.cfg.provaEnvs || {})[b.env]);
      case 'equacao': {
        if (b.env === '\\[') return mathSpanBloco(s.slice(2, -2), b, ctx);
        if (b.env === '$$') return mathSpanBloco(s.slice(2, -2), b, ctx);
        return rt(s, 0, s.length, o);
      }
      case 'lista': return rt(s, 0, s.length, o);
      case 'ambiente':
        if (ctx.cfg.textEnvs && ctx.cfg.textEnvs.has(b.env)) return `<div class="amb-gen amb-usr"><span class="chip-env">${esc(b.env)}</span>${rt(s, b.cIni, b.cFim, o)}</div>`;          // ambiente definido no documento (\newenvironment) sem caixa
        return rt(s, 0, s.length, o);
      case 'flutuante': {
        const fo = Object.assign({}, o, { flt: { tipo: /^figure/.test(b.env) ? 'Figure' : 'Table', num: b.num } });
        const po = /^\s*\[[^\]]*\]/.exec(s.slice(b.cIni, b.cFim));          // [h], [htbp]… (posição) não aparece no texto
        return `<figure class="flt">${rt(s, b.cIni + (po ? po[0].length : 0), b.cFim, fo)}</figure>`;
      }
      case 'bibliografia': {
        const itens = s.slice(b.cIni, b.cFim).split(/\\bibitem(?:\[[^\]]*\])?\{[^}]*\}/).slice(1);
        const chaves = [...s.slice(b.cIni, b.cFim).matchAll(/\\bibitem(?:\[[^\]]*\])?\{([^}]*)\}/g)].map(m => m[1]);
        const ro = Object.assign({}, o, { semPos: true });
        return `<div class="bib"><div class="bib-t">${ctx.cfg.idioma === 'pt' ? 'Referências' : 'References'}</div>${itens.map((t, n) => `<div class="bib-i"><span class="bn">[${(ctx.bib && ctx.bib[chaves[n]]) || n + 1}]</span><div class="bib-tx">${rt(t, 0, t.length, ro)}</div></div>`).join('')}</div>`;
      }
      case 'comentario': {
        if (!ctx.visual) return `<div class="com-bl">${esc(s)}</div>`;
        // no modo visual: tira o % e as linhas só de enfeite (=====, -----); se só havia enfeite, vira uma linha fina
        const linhas = s.replace(/\s+$/, '').split('\n').map(l => l.replace(/^[ \t]*%+[ \t]?/, '')).filter(l => !/^[\s=\-#*_~+.]{4,}$/.test(l));
        return linhas.length ? `<div class="com-bl com-vis"><span class="com-ic">※</span>${esc(linhas.join('\n'))}</div>` : '<div class="com-hr"></div>';
      }
      case 'bruto': {
        if (ctx.visual && /^(tikzpicture|axis|pgfpicture|tikzcd|forest)$/.test(b.env || '')) return `<div class="figtikz" data-tkz="${encodeURIComponent(s.length < 30000 ? s : '')}" title="Desenho TikZ: o código só se edita no Modo TeX">▦ Desenho (TikZ)<small> — carregando a prévia…</small></div>`;
        if (/^(longtable|tabularx|tabulary|supertabular|tabular|minipage|multicols|titlepage)\*?$/.test(b.env || '')) return rt(s, 0, s.length, o);
        if (b.cmd === 'maketitle') return tituloDoc(ctx);
        if (b.cmd === 'tableofcontents') return sumarioHTML(ctx);
        if (b.cmd === 'newpage' || b.cmd === 'clearpage' || b.cmd === 'cleardoublepage' || b.cmd === 'pagebreak') return '<div class="pgbrk"><span>nova página</span></div>';
        if (b.cmd === 'appendix') return '<div class="pgbrk apx"><span>apêndice</span></div>';
        if (/^(medskip|bigskip|smallskip|vspace|vskip|noindent)$/.test(b.cmd || '') && !/[A-Za-z]/.test(s.replace(/\\(medskip|bigskip|smallskip|noindent|hrule)\b/g, '').replace(/\\(vspace|vskip)\*?(\[[^\]]*\])?(\{[^}]*\})?/g, '').replace(/\s+/g, ''))) {
          const n = (s.match(/\\bigskip/g) || []).length * 3 + (s.match(/\\medskip/g) || []).length * 2 + (s.match(/\\smallskip|\\vspace|\\vskip/g) || []).length || 1;
          return `<div class="espaco" style="height:${n * 0.5}em" title="espaço vertical (${esc(s.trim().replace(/\s+/g, ' '))})"></div>`;
        }
        if (b.cmd === 'selectlanguage') return `<div class="idioma-mudanca" title="${esc(s.trim())}"></div>`;
        if (ctx.visual && /^(title|author|date|subtitle|subjclass|markboth|journal|twocolumn|fechacolchete)$/.test(b.cmd || '')) return `<div class="oculto-vis" title="${esc(s.trim())}"></div>`;          // o \maketitle mostra o título e os autores
        if (ctx.visual && /^(keywords|address|email|affiliation|institute)$/.test(b.cmd || '')) return rt(s, 0, s.length, o);
        if (ctx.visual && /^(frontmatter|mainmatter|backmatter)$/.test(b.cmd || '')) return `<div class="pgbrk apx"><span>${({ frontmatter: 'pré-texto', mainmatter: 'texto principal', backmatter: 'pós-texto' })[b.cmd]}</span></div>`;
        if (ctx.visual && /^(listoftables|listoffigures|printindex|printbibliography|bibliography|input|include|subfile)$/.test(b.cmd || '')) {
          const arg = (/\{([^}]*)\}/.exec(s) || [, ''])[1].trim();
          const tit = { listoftables: ['Lista de tabelas', 'gerada na compilação'], listoffigures: ['Lista de figuras', 'gerada na compilação'], printindex: ['Índice remissivo', 'gerado na compilação'], printbibliography: ['Referências', 'gerada pelo BibLaTeX na compilação'], bibliography: ['Referências', 'arquivo(s) .bib: ' + arg], input: ['Arquivo incluído', arg + (/\.tex$/.test(arg) ? '' : '.tex')], include: ['Arquivo incluído', arg + '.tex'], subfile: ['Arquivo incluído', arg] }[b.cmd];
          const abrePt = /^(input|include|subfile)$/.test(b.cmd) && arg ? `<button type="button" class="mk-abrir" data-parte="${esc(arg)}" title="Abre este arquivo em uma guia (ou clique com o botão direito)">↗ Abrir parte</button>` : '';
          return `<div class="marcador" title="${esc(s.trim())}"><span class="mk-tit">${esc(tit[0])}</span><span class="mk-nota">${esc(tit[1])}</span>${abrePt}</div>`;
        }
        if (ctx.visual && b.env === 'frontmatter') {          // elsarticle: título, autores, endereços, resumo e palavras-chave
          const cp = s.slice(b.cIni, b.cFim), pega = c => { const m = new RegExp('\\\\' + c + '\\s*(?:\\[[^\\]]*\\])?\\s*\\{').exec(cp); if (!m) return ''; const f = fechaChave(cp, m.index + m[0].length - 1); return f > 0 ? cp.slice(m.index + m[0].length, f) : ''; };
          const ab = /\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}/.exec(cp), kw = /\\begin\{keyword\}([\s\S]*?)\\end\{keyword\}/.exec(cp), R2 = t => rt(t, 0, t.length, o);
          const autor = pega('author').replace(/\\corref\s*\{[^}]*\}/g, '');
          return `<div class="maketitle"><h1 class="titulo">${R2(pega('title'))}</h1><div class="autor">${R2(autor)}</div><div class="afil">${R2(pega('address'))}</div></div>${ab ? `<div class="abstract"><div class="abs-t">${ctx.cfg.idioma === 'pt' ? 'Resumo' : 'Abstract'}</div>${R2(ab[1].trim())}</div>` : ''}${kw ? `<div class="kw"><b>${ctx.cfg.idioma === 'pt' ? 'Palavras-chave' : 'Keywords'}:</b> ${R2(kw[1].replace(/\\sep/g, ';').trim())}</div>` : ''}`;
        }
        if (ctx.visual && b.env === 'frame') {          // beamer: cada slide vira um cartão com o título
          let k = b.cIni, tit = ''; const op = pegaOpc(s, k, b.cFim); if (op) k = op.next;
          const so = /^<[^<>\n]{0,24}>/.exec(s.slice(k, k + 28)); if (so) k += so[0].length;
          const a1 = pegaArg(s, k, b.cFim); if (a1) { tit = rt(s, a1.a, a1.b, o); k = a1.next; }
          let sub = ''; const a2 = a1 ? pegaArg(s, k, b.cFim) : null; if (a2 && /^\s*\{/.test(s.slice(k, a2.a))) { sub = rt(s, a2.a, a2.b, o); k = a2.next; }          // \begin{frame}{título}{subtítulo}
          const corpo = s.slice(k, b.cFim), mt = /^\s*\\frametitle\s*(?:<[^>]*>)?\s*\{/.exec(corpo);
          if (!tit && mt) { const ab = k + mt[0].length - 1, fi = fechaChave(s, ab); if (fi > 0) { tit = rt(s, ab + 1, fi, o); k = fi + 1; } }
          const ms = /^\s*\\framesubtitle\s*\{/.exec(s.slice(k, b.cFim)); if (ms) { const ab = k + ms[0].length - 1, fi = fechaChave(s, ab); if (fi > 0) { sub = rt(s, ab + 1, fi, o); k = fi + 1; } }
          const plano = !tit && /\\titlepage\b/.test(s.slice(k, b.cFim));
          return `<div class="slide${plano ? ' slide-capa' : ''}">${tit || !plano ? `<div class="slide-t">${tit || '&nbsp;'}${sub ? `<span class="slide-st">${sub}</span>` : ''}</div>` : ''}<div class="slide-c">${rt(s, k, b.cFim, o)}</div></div>`;
        }
        if (ctx.visual && b.env === 'letter') {          // carta: abertura, fecho, P.S., anexos…
          let k = b.cIni; const dest = pegaArg(s, k, b.cFim); let corpo = s.slice(dest ? dest.next : k, b.cFim);
          corpo = corpo.replace(/\\opening\s*\{([^}]*)\}/g, '\n\n$1\n\n').replace(/\\closing\s*\{([^}]*)\}/g, '\n\n$1\n\n').replace(/\\ps\s*\{([^}]*)\}/g, '\n\n$1\n\n').replace(/\\encl\s*\{([^}]*)\}/g, '\n\nAnexo: $1\n\n').replace(/\\cc\s*\{([^}]*)\}/g, '\n\nCópia para: $1\n\n');
          return `<div class="amb-gen carta"><span class="chip-env">carta</span>${dest ? `<div class="carta-dest">${rt(s, dest.a, dest.b, o)}</div>` : ''}${rt(corpo, 0, corpo.length, o)}</div>`;
        }
        if (ctx.visual && b.env && b.cIni !== undefined && !/^(verbatim\*?|Verbatim|lstlisting|minted|comment|alltt|filecontents\*?|tikzpicture|axis|pgfpicture|tikzcd|forest)$/.test(b.env)) {          // ambiente que o programa não conhece: mostra o conteúdo (o código abre pelo clique)
          return `<div class="amb-gen"><span class="chip-env">${esc(b.env)}</span>${rt(s, b.cIni, b.cFim, o)}</div>`;
        }
        if (/^(newcommand|renewcommand|providecommand|setlength|definecolor|setcounter|addtocounter|newcounter|usepackage|DeclareMathOperator|def|let|hypersetup|newgeometry|restoregeometry|geometry|newenvironment|renewenvironment|bibliographystyle|tikzset|pgfplotsset|usetikzlibrary|lstset|newtcolorbox|newmdenv|newtheorem|theoremstyle|newif|newlength|newsavebox|pgfmathsetmacro|AtBeginDocument|makeatletter|makeatother|pagestyle|thispagestyle|linespread|onehalfspacing|doublespacing|singlespacing|frenchspacing)$/.test(b.cmd || '')) {
          if (ctx.visual) return `<div class="oculto-vis" title="${esc(s.trim())}"></div>`;          // no Modo Visual as definições do preâmbulo/corpo não aparecem
          return `<div class="bruto mini"><span class="chip-env">\\${esc(b.cmd)}</span><code>${esc(s.replace(/\s+/g, ' ').slice(b.cmd.length + 1, 90))}${s.length > 90 ? '…' : ''}</code></div>`;
        }
        const etiqueta = b.cmd ? '\\' + b.cmd : (b.env ? b.env : 'bruto');
        const linhas = s.split('\n'); const curto = linhas.length > 6 ? linhas.slice(0, 6).join('\n') + '\n…' : s;
        return `<div class="bruto"><span class="chip-env">${esc(etiqueta)}</span><pre>${esc(curto)}</pre></div>`;
      }
    }
    return `<pre>${esc(s)}</pre>`;
  }

  function mathSpanBloco(interno, b, ctx) {
    return `<div class="mdisp mj" data-s="0" data-e="${b.src.length}" data-tex="${esc(String(interno).trim())}">${mathHTML(interno, true, ctx)}</div>`;
  }

  /** texto de um trecho como HTML "inline" (títulos na barra lateral etc.) */
  function inline(src, ctx) { return rt(src, 0, src.length, { ctx, semPos: true }); }

  /** TeX que o KaTeX recebe para uma fórmula completa (com delimitadores ou ambiente) */
  function texDaFormula(codigo) {
    let m;
    if ((m = /^\$\$([\s\S]*)\$\$$/.exec(codigo))) return { tex: m[1], display: true };
    if ((m = /^\$([\s\S]*)\$$/.exec(codigo))) return { tex: m[1], display: false };
    if ((m = /^\\\(([\s\S]*)\\\)$/.exec(codigo))) return { tex: m[1], display: false };
    if ((m = /^\\\[([\s\S]*)\\\]$/.exec(codigo))) return { tex: m[1], display: true };
    const a = P.ambientesDeEquacao(codigo)[0];
    if (a && a.s === 0 && a.e === codigo.length) return { tex: /displaymath/.test(a.env) ? codigo.slice(a.cs, a.ce) : eqTeX(codigo, a), display: true };
    return { tex: codigo, display: true };
  }

  /* figura que falta ao lado do .tex: o Visual não mostra imagem quebrada, mostra o nome do arquivo com um aviso (o LaTeX também reclama ao compilar) */
  function marcaFalta(el, arquivo) {
    if (!el || el.dataset.falta) return;
    const caixa = el.classList && el.classList.contains('imgbox') ? el : el.closest && el.closest('.imgbox');
    const alvo = caixa || el; alvo.dataset.falta = '1';
    alvo.innerHTML = `<div class="img falta">⚠ 🖼 ${esc(arquivo)} <span>(figura não encontrada ao lado do .tex — o PDF mostrará um quadro vazio)</span></div>`;
  }
  try {
    document.addEventListener('error', ev => { const im = ev.target; if (im && im.tagName === 'IMG' && im.classList.contains('figimg')) marcaFalta(im, im.getAttribute('alt') || 'imagem'); }, true);
    const verifica = raiz => (raiz.querySelectorAll ? raiz.querySelectorAll('.img[data-chk]:not([data-chk-feito])') : []).forEach(el => {
      el.setAttribute('data-chk-feito', '1');
      fetch(el.dataset.chk).then(r => r.json()).then(d => { if (d && d.existe === false) { el.classList.add('falta'); el.innerHTML = `⚠ 🖼 ${esc(el.dataset.arq)} <span>(figura não encontrada ao lado do .tex — o PDF mostrará um quadro vazio)</span>`; } }).catch(() => {});
    });
    new MutationObserver(ms => { for (const m of ms) m.addedNodes.forEach(n => { if (n.nodeType === 1) { if (n.matches && n.matches('.img[data-chk]')) verifica(n.parentNode || document); else verifica(n); } }); }).observe(document.documentElement, { childList: true, subtree: true });
  } catch (e) { /* sem DOM (testes): ignora */ }

  G.TexRender = { corCss, caixaEstilo, renderBloco, novoCtx, inline, mathHTML, mathErro, rt, esc, semTags, eqTeX, texDaFormula };
})(window);
