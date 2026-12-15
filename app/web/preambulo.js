/* WTeX — configurações do documento feitas automaticamente no preâmbulo (sem o usuário escrever LaTeX).
   Funções puras sobre o texto do preâmbulo; cada uma devolve o preâmbulo novo. */
(function (G) {
  'use strict';
  const PA = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./parser.js') : G.TexParser;
  const fechaChave = PA.fechaChave;

  const fimDoc = pre => { const k = pre.lastIndexOf('\\begin{document}'); return k < 0 ? pre.length : k; };
  /** \nome[opc]{conteúdo} fora de comentários: {ini, fim, a, b} (a..b = conteúdo) */
  function achaCmd(t, nome) {
    const re = new RegExp('(?<!\\\\)%[^\\n]*|\\\\' + nome + '(?![A-Za-z])\\s*(\\[[^\\]]*\\])?\\s*\\{', 'g');
    let m;
    while ((m = re.exec(t))) {
      if (m[0][0] === '%') continue;
      const abre = m.index + m[0].length - 1, f = fechaChave(t, abre);
      if (f < 0) return null;
      return { ini: m.index, fim: f + 1, a: abre + 1, b: f };
    }
    return null;
  }
  function insereAntesDoc(pre, linhas) {
    const k = fimDoc(pre); const antes = pre.slice(0, k);
    return antes + (antes.endsWith('\n') || !antes ? '' : '\n') + linhas + '\n' + pre.slice(k);
  }
  function defineCmd(pre, nome, valor) {
    const c = achaCmd(pre, nome);
    if (c) return pre.slice(0, c.a) + valor + pre.slice(c.b);
    return insereAntesDoc(pre, `\\${nome}{${valor}}`);
  }
  function lerCmd(pre, nome) { const c = achaCmd(pre, nome); return c ? pre.slice(c.a, c.b) : null; }
  function removeCmd(pre, nome) {
    const c = achaCmd(pre, nome); if (!c) return pre;
    let fim = c.fim; if (pre[fim] === '\n') fim++;
    return pre.slice(0, c.ini) + pre.slice(fim);
  }

  /* ---- pacotes */
  function usepackages(pre) {
    const res = [], re = /(?<!\\)%[^\n]*|\\usepackage\s*(\[[^\]]*\])?\s*\{([^}]*)\}/g; let m;
    while ((m = re.exec(pre))) {
      if (m[0][0] === '%') continue;
      res.push({ ini: m.index, fim: m.index + m[0].length, opts: m[1] ? m[1].slice(1, -1) : '', nomes: m[2].split(',').map(x => x.trim()).filter(Boolean) });
    }
    return res;
  }
  const temPacote = (pre, nome) => usepackages(pre).some(u => u.nomes.includes(nome));
  function ligaPacote(pre, nome, opts) {
    if (temPacote(pre, nome)) return pre;
    const linha = `\\usepackage${opts ? '[' + opts + ']' : ''}{${nome}}`;
    const us = usepackages(pre);
    if (us.length) { let fim = us[us.length - 1].fim; const nl = pre.indexOf('\n', fim); fim = nl < 0 ? pre.length : nl; return pre.slice(0, fim) + '\n' + linha + pre.slice(fim); }
    const dc = achaCmd(pre, 'documentclass');
    if (dc) { const nl = pre.indexOf('\n', dc.fim); const fim = nl < 0 ? pre.length : nl; return pre.slice(0, fim) + '\n' + linha + pre.slice(fim); }
    return insereAntesDoc(pre, linha);
  }
  function desligaPacote(pre, nome) {
    const us = usepackages(pre).filter(u => u.nomes.includes(nome));
    for (let k = us.length - 1; k >= 0; k--) {
      const u = us[k];
      if (u.nomes.length === 1) { let fim = u.fim; if (pre[fim] === '\n') fim++; pre = pre.slice(0, u.ini) + pre.slice(fim); }
      else pre = pre.slice(0, u.ini) + `\\usepackage${u.opts ? '[' + u.opts + ']' : ''}{${u.nomes.filter(n => n !== nome).join(',')}}` + pre.slice(u.fim);
    }
    return pre;
  }
  function opcoesPacote(pre, nome) { const u = usepackages(pre).find(x => x.nomes.includes(nome)); return u ? u.opts : null; }
  function defineOpcoesPacote(pre, nome, opts) {
    const u = usepackages(pre).find(x => x.nomes.length === 1 && x.nomes[0] === nome);
    if (!u) return ligaPacote(desligaPacote(pre, nome), nome, opts);
    return pre.slice(0, u.ini) + `\\usepackage${opts ? '[' + opts + ']' : ''}{${nome}}` + pre.slice(u.fim);
  }
  const ligaOuDesliga = (pre, nome, on, opts) => on ? ligaPacote(pre, nome, opts) : desligaPacote(pre, nome);

  /* ---- classe do documento */
  function lerClasse(pre) {
    const m = /(?<!\\)\\documentclass\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/.exec(pre);
    return m ? { cls: m[2].trim(), opts: (m[1] || '').split(',').map(x => x.trim()).filter(Boolean), ini: m.index, fim: m.index + m[0].length } : null;
  }
  function defineClasse(pre, cls, opts) {
    const c = lerClasse(pre); const nova = `\\documentclass${opts.length ? '[' + opts.join(',') + ']' : ''}{${cls}}`;
    return c ? pre.slice(0, c.ini) + nova + pre.slice(c.fim) : nova + '\n' + pre;
  }

  /* ---- numeração de equações por seção, margens, espaçamento, idioma */
  function numeracaoEq(pre, on) {
    const tem = /\\numberwithin\s*\{equation\}\s*\{section\}/.test(pre);
    if (on && !tem) return insereAntesDoc(pre, '\\numberwithin{equation}{section}');
    if (!on && tem) return pre.replace(/[ \t]*\\numberwithin\s*\{equation\}\s*\{section\}[ \t]*\n?/g, '');
    return pre;
  }
  function lerMargem(pre) { const o = opcoesPacote(pre, 'geometry'); if (o === null) return null; const m = /margin\s*=\s*([0-9.]+)\s*cm/.exec(o); return m ? +m[1] : 0; }
  const margens = (pre, cm) => cm ? defineOpcoesPacote(pre, 'geometry', `margin=${cm}cm`) : desligaPacote(pre, 'geometry');
  function lerEspaco(pre) { return /\\doublespacing/.test(pre) ? 'duplo' : /\\onehalfspacing/.test(pre) ? '1.5' : 'simples'; }
  function espaco(pre, tipo) {
    pre = pre.replace(/[ \t]*\\(onehalfspacing|doublespacing|singlespacing)[ \t]*\n?/g, '');
    if (tipo === 'simples') return pre;
    pre = ligaPacote(pre, 'setspace');
    return insereAntesDoc(pre, tipo === 'duplo' ? '\\doublespacing' : '\\onehalfspacing');
  }
  function lerIdioma(pre) { const o = opcoesPacote(pre, 'babel'); if (o === null) return ''; const m = /(brazil|portuguese|english|spanish|french|german|italian)/.exec(o); return m ? m[1] : ''; }
  function idioma(pre, opt) {
    if (!opt) return desligaPacote(pre, 'babel');
    pre = defineOpcoesPacote(pre, 'babel', opt);
    pre = ligaPacote(pre, 'inputenc', 'utf8'); pre = ligaPacote(pre, 'fontenc', 'T1');
    return pre;
  }

  /* ---- teoremas */
  function lerTeoremas(pre) {
    const cfg = PA.lerPreambulo(pre + '\n\\begin{document}\\end{document}');
    return Object.values(cfg.thm).filter(d => !d.padrao).map(d => ({ nome: d.nome, titulo: d.titulo, estilo: d.estilo, estrela: d.estrela, compartilha: d.compartilha || '', dentro: d.dentro || '' }));
  }
  function reescreveTeoremas(pre, lista) {
    pre = pre.replace(/^[ \t]*\\(theoremstyle\s*\{[^}]*\}|newtheorem\*?\s*\{[^}]*\}(?:\s*\[[^\]]*\])?\s*\{[^}]*\}(?:\s*\[[^\]]*\])?)[ \t]*\r?\n?/gm, '');
    if (!lista.length) return pre;
    let estilo = null; const linhas = [];
    lista.forEach(t => {
      if (t.estilo !== estilo) { estilo = t.estilo; linhas.push(`\\theoremstyle{${estilo}}`); }
      linhas.push(`\\newtheorem${t.estrela ? '*' : ''}{${t.nome}}${t.compartilha ? '[' + t.compartilha + ']' : ''}{${t.titulo}}${t.dentro && !t.compartilha ? '[' + t.dentro + ']' : ''}`);
    });
    pre = ligaPacote(pre, 'amsthm');
    // entra depois da última linha \usepackage (ou antes de \begin{document})
    const us = usepackages(pre);
    if (us.length) { let fim = us[us.length - 1].fim; const nl = pre.indexOf('\n', fim); fim = nl < 0 ? pre.length : nl; return pre.slice(0, fim) + '\n\n' + linhas.join('\n') + pre.slice(fim); }
    return insereAntesDoc(pre, linhas.join('\n'));
  }

  /* ---- tudo junto: ler o estado atual e aplicar o formulário */
  function ler(pre) {
    const c = lerClasse(pre) || { cls: 'article', opts: [] };
    const tam = c.opts.find(o => /^\d+pt$/.test(o)) || '';
    const papel = c.opts.find(o => /paper$/.test(o)) || '';
    const dataTxt = lerCmd(pre, 'date');
    return {
      classe: c.cls, tamanho: tam, papel, duasColunas: c.opts.includes('twocolumn'), outrasOpcoes: c.opts.filter(o => o !== tam && o !== papel && o !== 'twocolumn'),
      idioma: lerIdioma(pre), titulo: lerCmd(pre, 'title') || '', autor: lerCmd(pre, 'author') || '',
      data: dataTxt === null ? 'hoje' : dataTxt === '' ? 'nenhuma' : dataTxt === '\\today' ? 'hoje' : dataTxt, margem: lerMargem(pre), espaco: lerEspaco(pre), eqSecao: /\\numberwithin\s*\{equation\}\s*\{section\}/.test(pre),
      pacotes: ['amsmath', 'amssymb', 'graphicx', 'hyperref', 'xcolor', 'tikz', 'booktabs', 'enumitem'].reduce((o, p) => { o[p] = temPacote(pre, p); return o; }, {}),
      teoremas: lerTeoremas(pre)
    };
  }
  function aplicar(pre, m) {
    const opts = [m.tamanho, m.papel, m.duasColunas ? 'twocolumn' : ''].concat(m.outrasOpcoes || []).filter(Boolean);
    pre = defineClasse(pre, m.classe, opts);
    pre = idioma(pre, m.idioma);
    if (m.titulo !== undefined) pre = m.titulo ? defineCmd(pre, 'title', m.titulo) : removeCmd(pre, 'title');
    if (m.autor !== undefined) pre = m.autor ? defineCmd(pre, 'author', m.autor) : removeCmd(pre, 'author');
    if (m.data !== undefined) pre = defineCmd(pre, 'date', m.data === 'hoje' ? '\\today' : m.data === 'nenhuma' ? '' : m.data);
    pre = margens(pre, m.margem); pre = espaco(pre, m.espaco); pre = numeracaoEq(pre, m.eqSecao);
    Object.keys(m.pacotes || {}).forEach(p => { pre = ligaOuDesliga(pre, p, m.pacotes[p]); });
    if (m.teoremas) pre = reescreveTeoremas(pre, m.teoremas);
    return pre;
  }

  const API = { achaCmd, defineCmd, lerCmd, removeCmd, usepackages, temPacote, ligaPacote, desligaPacote, defineOpcoesPacote, lerClasse, defineClasse, numeracaoEq, margens, espaco, idioma, lerTeoremas, reescreveTeoremas, ler, aplicar };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  G.TexPreambulo = API;
})(typeof window !== 'undefined' ? window : globalThis);
