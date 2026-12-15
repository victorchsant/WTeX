/* WTeX — organizador do código LaTeX (guia TeX): indentação por ambiente e remoção de espaços extras.
   Funções puras (texto -> texto), também usadas pelos testes em Node. Nunca mexe em verbatim/lstlisting/minted/comment nem no texto dos comentários (%). */
(function (G) {
  'use strict';
  const PROTEGIDOS = new Set(['verbatim', 'Verbatim', 'lstlisting', 'minted', 'comment', 'alltt']);
  const IGNORADOS = new Set(['document']);          // o conteúdo do documento não é recuado
  const UNIDADE = '	';          // padrão: um Tab por nível (como a tecla Tab do editor); opc.unidade troca por espaços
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

  /** organiza o texto. opc: { indent: true, espacos: true } */
  function organiza(texto, opc) {
    opc = Object.assign({ indent: true, espacos: true, unidade: UNIDADE }, opc || {});
    const eol = texto.includes('\r\n') ? '\r\n' : '\n';
    const termina = /\n$/.test(texto);
    const linhas = texto.replace(/\r\n/g, '\n').split('\n');
    if (termina) linhas.pop();
    const saida = []; let prot = null, prof = 0, aberto = 0, ultimaVazia = true; const dd = { aberto: false };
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
      saida.push(recuo + corpo + com);
      // estado para as próximas linhas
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

  G.TexOrg = { organiza, ambientesPorLinha };
  if (typeof module !== 'undefined' && module.exports) module.exports = G.TexOrg;
})(typeof window !== 'undefined' ? window : globalThis);
