/* WTeX — organizador do código LaTeX (guia TeX): indentação por ambiente e remoção de espaços extras.
   Funções puras (texto -> texto), também usadas pelos testes em Node. Nunca mexe em verbatim/lstlisting/minted/comment nem no texto dos comentários (%). */
(function (G) {
  'use strict';
  const PROTEGIDOS = new Set(['verbatim', 'Verbatim', 'lstlisting', 'minted', 'comment', 'alltt']);
  const IGNORADOS = new Set(['document']);          // o conteúdo do documento não é recuado
  const UNIDADE = '	';          // padrão: um Tab por nível (como a tecla Tab do editor); opc.unidade troca por espaços
  /* linha em branco entre blocos: só no nível principal do documento e só em ambientes de enunciado, figuras e tabelas (lista fixa + os criados com \newtheorem).
     Fora disso (listas, fórmulas, tabelas internas, ambientes aninhados) nada é inserido: uma linha em branco vira novo parágrafo e mudaria o recuo do texto seguinte. */
  const BLOCOS = /^(theorem|lemma|proposition|corollary|definition|example|remark|proof|claim|conjecture|notation|problem|question|exercise|solution|observation|fact|axiom|assumption|hypothesis|note|figure|table|abstract|thm|lem|prop|cor|defn|def|rem|ex|exe|prf|teorema|lema|proposicao|corolario|definicao|exemplo|observacao|demonstracao)$/i;
  const SECAO = /^\\(?:part|chapter|section|subsection|subsubsection)\*?(?![A-Za-z])/;
  const PROF_MAX = 40;          // documentos com milhares de egin sem \end não viram linhas de espaços sem fim

  /** separa o código do comentário (o primeiro % que não está escapado) */
  function separa(l) {
    for (let i = 0; i < l.length; i++) {
      const c = l[i];
      if (c === '\\') { i++; continue; }
      if (c === '%') return [l.slice(0, i), l.slice(i)];
    }
    return [l, ''];
  }
  /** eventos de abertura/fechamento de ambientes no código de uma linha: +1 / -1 com o nome (display math = '[]' e '$$') */
  function eventos(cod, dd) {
    const ev = []; const re = /\\(begin|end)\{([^}]*)\}|\\\[|\\\]|(?<!\\)\$\$/g; let m;
    while ((m = re.exec(cod))) {
      if (m[1]) ev.push([m[1] === 'begin' ? 1 : -1, m[2], m.index]);
      else if (m[0] === '\\[') ev.push([1, '[]', m.index]);
      else if (m[0] === '\\]') ev.push([-1, '[]', m.index]);
      else { ev.push([dd.aberto ? -1 : 1, '$$', m.index]); dd.aberto = !dd.aberto; }
    }
    return ev;
  }
  const chaves = cod => { let n = 0; const s = cod.replace(/\\./g, ''); for (const c of s) { if (c === '{') n++; else if (c === '}') n--; } return n; };

  /** ambientes que ganham linha em branco em volta: a lista fixa mais os de \newtheorem{nome} do próprio texto */
  function blocosDe(texto) {
    const extra = new Set(), re = /\\newtheorem\*?\s*\{([^}]+)\}/g; let m;
    while ((m = re.exec(texto))) extra.add(m[1].trim());
    return nome => { const n = nome.replace(/\*$/, ''); return BLOCOS.test(n) || extra.has(n) || extra.has(nome); };
  }

  /** fórmula $…$ partida em várias linhas ("$" sozinho numa linha, o conteúdo na seguinte, "$" de novo sozinho): volta para uma linha só, junto do texto em volta.
      Só mexe no que está dentro de um mesmo parágrafo; deixa em paz comentários (%), $$…$$, \[…\], ambientes de fórmula e verbatim. */
  const SO_MATH = /^(equation|align|gather|multline|eqnarray|flalign|alignat|displaymath|math|split|cases|tikzpicture|axis|pgfpicture)\*?$/;
  const LINHA_DE_COMANDO = /^\s*\\(begin|end|section|subsection|subsubsection|chapter|part|paragraph|label|caption|title|author|date|documentclass|usepackage|newcommand|renewcommand|newtheorem|input|include|item)\b/;
  function juntaMath(t) {
    const n = t.length, reBegin = /\\begin\{([^}]*)\}/y; let out = '', ult = 0, i = 0;
    while (i < n) {
      const c = t[i];
      if (c === '\\') {
        reBegin.lastIndex = i; const m = reBegin.exec(t);
        if (m && (PROTEGIDOS.has(m[1]) || SO_MATH.test(m[1]))) { const f = t.indexOf('\\end{' + m[1] + '}', i); i = f < 0 ? n : f + m[1].length + 6; continue; }
        if (t[i + 1] === '[') { const f = t.indexOf('\\]', i + 2); i = f < 0 ? n : f + 2; continue; }
        i += 2; continue;
      }
      if (c === '%') { const e = t.indexOf('\n', i); i = e < 0 ? n : e; continue; }
      if (c !== '$') { i++; continue; }
      if (t[i + 1] === '$') { const f = t.indexOf('$$', i + 2); i = f < 0 ? n : f + 2; continue; }
      let k = i + 1, fim = -1, quebra = false;
      while (k < n) {
        const d = t[k];
        if (d === '\\') { k += 2; continue; }
        if (d === '%') break;          // comentário dentro da fórmula: não mexe
        if (d === '$') { fim = k; break; }
        if (d === '\n') { quebra = true; let j = k + 1; while (t[j] === ' ' || t[j] === '\t') j++; if (t[j] === '\n' || j >= n) break; }          // linha em branco = fim do parágrafo: a fórmula não fecha
        k++;
      }
      if (fim < 0) { i++; continue; }
      if (!quebra) { i = fim + 1; continue; }
      const inner = t.slice(i + 1, fim).replace(/[ \t]*\n[ \t]*/g, ' ').trim();
      let saiDe = i;          // início do que é substituído (pode puxar a fórmula para a linha de cima)
      const ls = t.lastIndexOf('\n', i - 1) + 1;
      if (ls > 0 && /^[ \t]*$/.test(t.slice(ls, i))) {
        const ps = t.lastIndexOf('\n', ls - 2) + 1, prev = t.slice(ps, ls - 1);
        if (prev.trim() && !/(^|[^\\])%/.test(prev) && !LINHA_DE_COMANDO.test(prev) && !/\\\\\s*$/.test(prev)) saiDe = ps + prev.replace(/[ \t]+$/, '').length;
      }
      out += t.slice(ult, saiDe) + (saiDe < i ? ' ' : '') + '$' + inner + '$';
      ult = fim + 1; i = fim + 1;
      const e = t.indexOf('\n', i);
      if (e >= 0 && !t.slice(i, e).trim()) {          // "$" era o último da linha: o texto que vem depois sobe junto
        const nl = e + 1, ne = t.indexOf('\n', nl), prox = t.slice(nl, ne < 0 ? n : ne);
        if (prox.trim() && !LINHA_DE_COMANDO.test(prox) && !/^\s*(%|\\\[|\$\$)/.test(prox)) { out += ' '; ult = nl + /^[ \t]*/.exec(prox)[0].length; i = ult; }
      }
    }
    return out + t.slice(ult);
  }

  /** organiza o texto. opc: { indent: true, espacos: true } */
  function organiza(texto, opc) {
    opc = Object.assign({ indent: true, espacos: true, quebras: false, juntaMath: false, unidade: UNIDADE }, opc || {});
    const ehBloco = opc.quebras ? blocosDe(texto) : null;
    const eol = texto.includes('\r\n') ? '\r\n' : '\n';
    const termina = /\n$/.test(texto);
    const linhas = (opc.juntaMath ? juntaMath(texto.replace(/\r\n/g, '\n')) : texto.replace(/\r\n/g, '\n')).split('\n');
    if (termina) linhas.pop();
    const saida = []; let prot = null, prof = 0, aberto = 0, ultimaVazia = true; const dd = { aberto: false };
    const pilha = []; let fechouBloco = false;          // pilha: ambientes abertos (sem os protegidos); fechouBloco: a linha anterior fechou um bloco do nível principal
    for (let k = 0; k < linhas.length; k++) {
      let l = linhas[k];
      if (prot) {          // dentro de verbatim etc.: a linha fica como está
        saida.push(l); ultimaVazia = false;
        if (new RegExp('\\\\end\\{' + prot + '\\}').test(l)) prot = null;
        continue;
      }
      let [cod, com] = separa(l);
      const temVerb = /\\verb\*?(.)/.test(cod);
      const lead = /^[ \t]*/.exec(cod)[0];
      let corpo = cod.slice(lead.length);
      if (opc.espacos && !temVerb) corpo = corpo.replace(/[ \t]{2,}/g, ' ');
      if (com) com = opc.espacos ? com.replace(/[ \t]+$/, '') : com;
      else if (opc.espacos) { const sem = corpo.replace(/[ \t]+$/, ''); corpo = (/\\$/.test(sem) && sem.length < corpo.length) ? sem + ' ' : sem; }
      const vazia = corpo === '' && com === '';
      if (vazia) {
        if (opc.espacos && (ultimaVazia)) continue;          // linhas em branco seguidas (e as do começo) viram uma só / nenhuma
        saida.push(opc.espacos ? '' : l); ultimaVazia = true; continue;
      }
      ultimaVazia = false;
      const ev = eventos(corpo, dd);
      let recuo = lead;
      if (opc.indent) {
        if (aberto > 0) recuo = lead;          // continuação de um argumento com várias linhas ({ … }): mantém o recuo do autor
        else {
          const fecha = /^(\\end\{([^}]*)\}|\\\])/.exec(corpo);
          const nome = fecha ? (fecha[2] || '[]') : '';
          const dedenta = fecha && !IGNORADOS.has(nome) && !PROTEGIDOS.has(nome) ? 1 : 0;
          recuo = opc.unidade.repeat(Math.max(0, prof - dedenta));
        }
      }
      if (ehBloco && aberto === 0 && saida.length) {          // linha em branco entre blocos do nível principal
        const ant = saida[saida.length - 1], antTxt = ant.trim();
        const nivelPrincipal = pilha.every(n => IGNORADOS.has(n));
        const ab = /^\\begin\{([^}]*)\}/.exec(corpo);
        const antesDeBloco = nivelPrincipal && ((ab && ehBloco(ab[1])) || SECAO.test(corpo));
        const depoisDeBloco = fechouBloco && nivelPrincipal && !/^\\(end|item|bibitem)\b/.test(corpo) && corpo[0] !== '}';
        if ((antesDeBloco || depoisDeBloco) && antTxt !== '' && !antTxt.startsWith('%') && !/^\\begin\{/.test(antTxt)) saida.push('');
      }
      fechouBloco = false;
      saida.push(recuo + corpo + com);
      // estado para as próximas linhas
      if (ehBloco) {
        const fe = /^\\end\{([^}]*)\}\s*$/.exec(corpo);
        for (const [d, nome] of ev) { if (PROTEGIDOS.has(nome)) continue; if (d > 0) pilha.push(nome); else { const q = pilha.lastIndexOf(nome); if (q >= 0) pilha.length = q; } }
        fechouBloco = !!fe && ehBloco(fe[1]) && pilha.every(n => IGNORADOS.has(n));
      }
      for (const [d, nome] of ev) {
        if (IGNORADOS.has(nome)) continue;
        if (d > 0 && PROTEGIDOS.has(nome)) { prot = nome; if (new RegExp('\\\\end\\{' + nome + '\\}').test(corpo)) prot = null; continue; }
        prof = Math.min(PROF_MAX, Math.max(0, prof + d));
      }
      aberto = Math.max(0, aberto + chaves(corpo));
    }
    while (opc.espacos && saida.length && saida[saida.length - 1] === '') saida.pop();
    return saida.join(eol) + (termina && saida.length ? eol : '');
  }

  /** para cada linha, o ambiente (entre os nomes pedidos) em que ela está, ou null; a linha do \begin e a do \end contam */
  function ambientesPorLinha(texto, nomes) {
    const alvo = new Set(nomes), linhas = texto.split('\n'), r = new Array(linhas.length).fill(null), pilha = [];
    let prot = null;
    for (let k = 0; k < linhas.length; k++) {
      if (prot) { r[k] = pilha.length ? pilha[pilha.length - 1] : null; if (new RegExp('\\\\end\\{' + prot + '\\}').test(linhas[k])) prot = null; continue; }
      const cod = separa(linhas[k])[0]; let marca = pilha.length ? pilha[pilha.length - 1] : null;
      const re = /\\(begin|end)\{([^}]*)\}/g; let m;
      while ((m = re.exec(cod))) {
        const nome = m[2];
        if (m[1] === 'begin') {
          if (alvo.has(nome)) { pilha.push(nome); if (!marca) marca = nome; else marca = nome; }
          else if (PROTEGIDOS.has(nome)) { prot = nome; }
        } else if (alvo.has(nome)) { const i = pilha.lastIndexOf(nome); if (i >= 0) pilha.length = i; }
      }
      r[k] = marca;
    }
    return r;
  }

  G.TexOrg = { organiza, ambientesPorLinha, juntaMath };
  if (typeof module !== 'undefined' && module.exports) module.exports = G.TexOrg;
})(typeof window !== 'undefined' ? window : globalThis);
