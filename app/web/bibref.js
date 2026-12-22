/* WTeX — referências: buscar um trabalho e organizar a lista \bibitem (nomes, formatos, ordem, repetidas).
   O mesmo painel aparece na janela de edição das referências (Visual), em Ferramentas e no "Organizar" da guia TeX.
   A parte de cima é só texto (testável fora do navegador). */
(function (G) {
  'use strict';

  /* ------------------------------------------------------------------ nomes dos autores */
  const PARTICULAS = /^(van|von|de|da|das|do|dos|del|della|der|den|di|du|la|le|ter)$/i;
  const SUFIXO = /^(Jr\.?|Sr\.?|Filho|Neto|Júnior|II|III|IV)$/;
  const limpa = s => s.replace(/~/g, ' ').replace(/\\textsc\{([^{}]*)\}/g, '$1').replace(/\s+/g, ' ').trim();
  const ehInicial = t => /^(?:\p{Lu}[\p{Ll}]?\.-?)+$/u.test(t) || /^\p{Lu}$/u.test(t);
  const maiusculo = s => s.length > 2 && s === s.toUpperCase() && /\p{Lu}{2}/u.test(s);
  const capitaliza = s => s.toLowerCase().replace(/(^|[\s\-'’])(\p{Ll})/gu, (m, a, l) => a + l.toUpperCase());

  /** "J. A. da Silva" | "Silva, J. A." -> {sobrenome, nomes}; null se não parece um nome de pessoa */
  function umNome(s, sobrenomePrimeiro) {
    s = limpa(s).replace(/[;,]+$/, '');
    if (!s) return null;
    let sob, nom;
    if (sobrenomePrimeiro) {
      const k = s.indexOf(',');
      sob = k < 0 ? s : s.slice(0, k).trim(); nom = k < 0 ? '' : s.slice(k + 1).trim();
    } else {
      const t = s.replace(/(\p{Lu}\.)(?=\p{Lu})/gu, '$1 ').split(' ');
      let i = t.length - 1, suf = '';
      if (i > 0 && SUFIXO.test(t[i])) suf = ' ' + t[i--];
      let j = i;
      while (j > 1 && PARTICULAS.test(t[j - 1])) j--;
      while (j < i && /^(de|da|das|do|dos)$/.test(t[j])) j++;          // em português: "Souza, M. de"
      sob = t.slice(j, i + 1).join(' ') + suf; nom = t.slice(0, j).join(' ');
    }
    if (/^(The|An|Le|La)\b/.test(nom) || /^(Project|Team|Group|Society|Consortium|Collaboration)$/i.test(sob)) return null;          // é uma instituição
    if (!sob || /\d|\\|[{}]/.test(sob + nom) || sob.split(' ').length > 4 || (nom && nom.split(' ').length > 5)) return null;
    if (!/^\p{Lu}|^(van|von|de|da|der|den|di|du|del)\b/iu.test(sob) || ehInicial(sob)) return null;
    if (nom && !nom.split(' ').every(x => ehInicial(x) || /^\p{Lu}[\p{L}'’\-]*$/u.test(x) || PARTICULAS.test(x))) return null;
    return { sobrenome: maiusculo(sob) ? capitaliza(sob) : sob, nomes: nom };
  }

  /** separa a entrada em {autores:[…], resto}; null quando os autores não são reconhecidos com segurança */
  function separa(texto) {
    const original = texto.trim(), t = decodifica(original);
    const marca = /\\(?:emph|textit|textsl)\s*\{|\{\\(?:em|it|sl)\b|``|“/.exec(t);
    const INI = "(?:\\p{Lu}[\\p{Ll}]?\\.[\\s~\\-]*)+", SOB = "(?:(?:van|von|de|da|der|den|di|du|del)[\\s~]+)*\\p{Lu}[\\p{L}'’\\-]+(?:[\\s~]+(?:Jr\\.|Filho|Neto))?";
    const inv = new RegExp('^(' + SOB + '(?:\\s+' + SOB + ')?),[\\s~]*(' + INI + '|\\p{Lu}[\\p{Ll}]+(?:\\s+' + INI + ')?(?=\\s*[.;]|\\s+(?:and|e|&)\\s))', 'u');
    const dir = new RegExp('^(?:' + INI + '(?:' + SOB + ')(?:\\s+' + SOB + ')?|\\p{Lu}[\\p{L}\\-]+(?:[\\s~]+' + INI + ')?[\\s~]+' + SOB + '(?:[\\s~]+' + SOB + ')?)', 'u');
    const LIGA = /^(?:\s*(?:;|,)\s*(?:(?:and|e|&)\s+)?|\s+(?:and|e|&)\s+)/;
    const le = (frag, re, primeiroSob) => {
      const autores = []; let pos = 0;
      while (pos < frag.length) {
        const m = re.exec(frag.slice(pos)); if (!m) break;
        const n = umNome(m[0], primeiroSob); if (!n) break;
        autores.push(n); pos += m[0].length;
        const l = LIGA.exec(frag.slice(pos)); if (!l) break;
        if (!re.test(frag.slice(pos + l[0].length))) break;
        pos += l[0].length;
      }
      return { autores, pos };
    };
    const corte = marca ? marca.index : t.length;
    for (const [re, sob] of [[inv, true], [dir, false]]) {
      const r = le(t.slice(0, corte), re, sob);
      if (!r.autores.length) continue;
      let resto = t.slice(r.pos);
      if (/^\s*et\s+al\.?/.test(resto)) { r.etal = true; resto = resto.replace(/^\s*et\s+al\.?/, ''); }
      const sep = /^\s*[,.:;]?\s*/.exec(resto)[0];
      resto = resto.slice(sep.length);
      // depois dos autores tem de vir o título: pontuação, ou a marca de itálico/aspas
      if (!resto || (!sep.trim() && !/\.\s*$/.test(t.slice(0, r.pos)) && !(marca && r.pos + sep.length >= corte))) continue;
      if (t !== original) {          // o resto (título etc.) fica como estava no código
        const k = original.indexOf(resto.slice(0, 8)); if (k >= 0) resto = original.slice(k);
      }
      return { autores: r.autores, etal: !!r.etal, resto };
    }
    return null;
  }

  const iniciais = n => n.split(/\s+/).filter(Boolean).map(x => (PARTICULAS.test(x) ? x : ehInicial(x) ? (x.endsWith('.') ? x : x + '.') : x.split('-').map(p => p[0] + '.').join('-'))).join(' ');
  function escreveNomes(autores, estilo, abreviar, etal) {
    const um = a => {
      const n = abreviar ? iniciais(a.nomes) : a.nomes;
      if (estilo === 'ams') return (n ? n + ' ' : '') + a.sobrenome;
      return (estilo === 'abnt' ? a.sobrenome.toUpperCase() : a.sobrenome) + (n ? ', ' + n : '');
    };
    const l = autores.map(um);
    let s;
    if (estilo === 'abnt' || estilo === 'sobrenome') s = l.join('; ');
    else if (estilo === 'apa') s = l.length > 1 ? l.slice(0, -1).join(', ') + ', \\& ' + l[l.length - 1] : l[0];
    else s = l.length > 2 ? l.slice(0, -1).join(', ') + ', and ' + l[l.length - 1] : l.join(' and ');
    return s + (etal ? ' et al.' : '');
  }
  const ponto = s => (/[.!?]$/.test(s) ? s : s + '.');

  /** entrada montada com os dados completos (vindos da busca) no estilo pedido */
  function monta(d, estilo, abreviar) {
    const autores = (d.nomes || []).map(([sobrenome, nomes]) => ({ sobrenome, nomes: nomes || '' }));
    if (!autores.length || !d.titulo) return null;
    const a = escreveNomes(autores, estilo, abreviar, false), tit = d.titulo.replace(/\.$/, '').replace(/([&%#])/g, '\\$1');
    const rev = (d.revista || '').replace(/([&%#])/g, '\\$1'), vol = d.volume || '', num = d.numero || '', pag = (d.paginas || '').replace(/-+/, '--'), ano = d.ano || '';
    const arx = d.arxiv && !rev ? 'arXiv:' + d.arxiv.replace(/v\d+$/, '') : '', doi = d.doi ? '\\url{https://doi.org/' + d.doi + '}' : '';
    const junta = l => l.filter(Boolean).join(', ');
    let s;
    if (estilo === 'abnt') s = ponto(a) + ' ' + ponto(tit) + ' ' + (rev ? ponto(junta(['\\textbf{' + rev + '}', vol && 'v.~' + vol, num && 'n.~' + num, pag && 'p.~' + pag, ano])) : ponto(junta([arx, ano])));
    else if (estilo === 'apa') s = ponto(a) + (ano ? ' (' + ano + ').' : '') + ' ' + ponto(tit) + (rev ? ' ' + ponto(junta(['\\emph{' + rev + '}', vol && '\\emph{' + vol + '}' + (num ? '(' + num + ')' : ''), pag])) : arx ? ' ' + ponto(arx) : '');
    else s = (estilo === 'sobrenome' ? ponto(a) + ' ' : a + ', ') + '\\emph{' + tit + '}, ' + ponto(rev ? junta([rev + (vol ? ' \\textbf{' + vol + '}' : '') + (ano ? ' (' + ano + ')' : ''), num && 'no.~' + num, pag]) : junta([arx, ano]));
    return s + (doi ? ' ' + doi : '');
  }

  /** os dados achados só substituem a entrada se não perderem nada: sem revista (só preprint), não trocam uma entrada publicada */
  function podeTrocar(texto, d) {
    const semEnd = texto.replace(/\\url\{[^}]*\}|10\.\d{4,9}\/\S+|arXiv[:\s]*\S+/gi, ' ');
    if (d.revista) return true;
    const m = /\\(?:emph|textit)\s*\{(?:[^{}]|\{[^{}]*\})*\}|``[^']*''/.exec(semEnd), depois = m ? semEnd.slice(m.index + m[0].length) : '';
    const sobra = depois.replace(/\b(1[89]|20)\d\d\b|preprint|arxiv|doi|to appear|submitted|no prelo/gi, '').replace(/[^\p{L}]+/gu, '');
    return !!m && !sobra;
  }

  /** o que procurar na internet para uma entrada: DOI, arXiv, o título, ou o texto sem os autores */
  function consultaDe(texto) {
    const doi = /10\.\d{4,9}\/[^\s{}]+/.exec(texto), arx = /arXiv[:\s]*(\d{4}\.\d{4,5})/i.exec(texto), tit = /\\(?:emph|textit)\s*\{([^{}]{12,})\}|``([^']{12,})''/.exec(texto);
    if (doi) return doi[0].replace(/[.,;]+$/, '');
    if (arx) return 'arXiv:' + arx[1];
    if (tit) return tit[1] || tit[2];
    const p = separa(texto);
    return (p ? p.resto : texto).replace(/\\[a-zA-Z]+\*?|[{}$]/g, ' ').slice(0, 300);
  }
  /** compara a entrada com o trabalho encontrado: {notas:[…], completa: texto novo ou null, doi: texto só com o DOI ou null} */
  function sugestoes(texto, d, estilo, abreviar) {
    const notas = [], plano = simples(decodifica(texto).replace(/\\[a-zA-Z]+\*?|[{}]/g, ' '));
    const anos = texto.replace(/\\url\{[^}]*\}|10\.\d{4,9}\/\S+|arXiv[:\s]*\S+/gi, ' ').match(/\b(1[89]|20)\d\d\b/g) || [];
    const publicada = !!d.revista, emPreprint = /\b(preprint|to appear|submitted|no prelo)\b/i.test(texto);
    if (publicada && emPreprint) notas.push('Já foi publicado: ' + d.revista + (d.ano ? ' (' + d.ano + ')' : '') + '.');
    else if (publicada && simples(d.revista).split(' ').every(w => w.length < 3 || !plano.includes(w.slice(0, 3)))) notas.push('Saiu em: ' + d.revista + '.');
    if (d.ano && anos.length && !anos.includes(String(d.ano)) && (publicada || !anos.length)) notas.push('O ano encontrado é ' + d.ano + ' (a entrada diz ' + anos[anos.length - 1] + ').');
    if (d.ano && !anos.length) notas.push('Falta o ano: ' + d.ano + '.');
    const extra = [d.volume && !new RegExp('\\b' + d.volume.replace(/\W/g, '') + '\\b').test(texto) && 'volume ' + d.volume, d.paginas && !texto.includes(d.paginas.split(/-+/)[0]) && 'páginas ' + d.paginas].filter(Boolean);
    if (extra.length) notas.push('Opcional: ' + extra.join(', ') + '.');
    const semDoi = d.doi && !texto.toLowerCase().includes(d.doi.toLowerCase());
    if (semDoi) notas.push('Opcional: DOI ' + d.doi + '.');
    const nova = notas.length && podeTrocar(texto, d) ? monta(d, estilo, abreviar) : null;
    return { notas, completa: nova && nova !== texto ? nova : null, doi: semDoi ? texto.replace(/\s*$/, '') + ' \\url{https://doi.org/' + d.doi + '}' : null };
  }

  /** só os nomes, no estilo pedido; o resto da entrada fica como está. null = autores não reconhecidos */
  function renomeia(texto, estilo, abreviar) {
    const p = separa(texto);
    if (!p) return null;
    const a = escreveNomes(p.autores, estilo, abreviar, p.etal);
    return (estilo === 'ams' ? a + ', ' : ponto(a) + ' ') + p.resto;
  }

  /* ------------------------------------------------------------------ ordem alfabética (critérios das bibliografias de matemática / ABNT)
     1. sobrenome do primeiro autor; partículas em minúscula (de, da, do, van, von, der…) não contam, as maiúsculas contam (De Rham);
        acentos e comandos de acento não mudam a ordem (Erd\H{o}s = Erdos);
     2. mesmo sobrenome: iniciais; 3. trabalho só daquele autor antes dos em coautoria, e os coautores em ordem;
     4. mesmos autores: ano (o mais antigo primeiro); 5. depois o título.
     Sem autor reconhecido: pelo título, sem o artigo inicial (o, a, os, as, um, the, a, an). */
  const ACENTOS = { "'": '\u0301', '`': '\u0300', '^': '\u0302', '"': '\u0308', '~': '\u0303', '=': '\u0304', '.': '\u0307', H: '\u030b', c: '\u0327', v: '\u030c', u: '\u0306', k: '\u0328', r: '\u030a' };
  const ESPECIAIS = { o: 'ø', O: 'Ø', l: 'ł', L: 'Ł', ss: 'ß', ae: 'æ', AE: 'Æ', i: 'i', j: 'j' };
  function decodifica(t) {          // \'e, {\"o}, Erd\H{o}s, \c c… -> letras
    return t.replace(/\{?\\(['`^"~=.]|[Hcvukr](?![a-zA-Z]))\s*(?:\{\\?([a-zA-Z])\}|\\?([a-zA-Z]))\}?/g, (m, a, l1, l2) => ((l1 || l2) + ACENTOS[a]).normalize('NFC'))
      .replace(/\{?\\(ss|ae|AE|o|O|l|L)(?![a-zA-Z])\s*(\{\})?\}?/g, (m, c) => ESPECIAIS[c]);
  }
  const simples = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/ø/gi, 'o').replace(/ł/gi, 'l').replace(/æ/gi, 'ae').replace(/ß/g, 'ss').toLowerCase().replace(/[^a-z0-9 ]+/g, '').replace(/\s+/g, ' ').trim();
  const sobrenomeDeOrdem = s => simples(s.replace(/^((de|da|das|do|dos|del|della|der|den|di|du|van|von|la|le|y|e)\s+)+/, ''));
  const tituloSimples = t => simples(decodifica(t).replace(/\\[a-zA-Z]+\*?/g, ' ').replace(/[{}$]/g, '')).replace(/^(o|a|os|as|um|uma|the|an) /, '');
  function chaveDeOrdem(texto) {
    const d = decodifica(texto), p = separa(d), ano = (/\b(1[89]|20)\d\d\b/.exec(texto.replace(/\\url\{[^}]*\}|10\.\d{4,9}\/\S+|arXiv[:\s]*\S+/gi, '')) || ['9999'])[0];
    if (!p) return { autores: [[tituloSimples(texto), '']], ano, titulo: tituloSimples(texto) };
    return { autores: p.autores.map(a => [sobrenomeDeOrdem(a.sobrenome), simples(a.nomes)]).concat(p.etal ? [['zzzz', '']] : []), ano, titulo: tituloSimples(p.resto) };
  }
  const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  function compara(x, y) {
    for (let i = 0; i < Math.max(x.autores.length, y.autores.length); i++) {
      if (!x.autores[i]) return -1;          // menos autores primeiro
      if (!y.autores[i]) return 1;
      const c = cmp(x.autores[i][0], y.autores[i][0]) || cmp(x.autores[i][1], y.autores[i][1]);
      if (c) return c;
    }
    return cmp(x.ano, y.ano) || cmp(x.titulo, y.titulo);
  }
  const assinatura = texto => limpa(texto.replace(/\\url\{[^}]*\}|\\[a-zA-Z]+\*?|[{}]/g, ' ')).normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '');

  /** chaves na ordem em que são citadas no documento */
  function citadas(doc) {
    const r = [], re = /\\[a-zA-Z]*cite[a-zA-Z]*\*?\s*(?:\[[^\]]*\]\s*){0,2}\{([^}]*)\}/g; let m;
    while ((m = re.exec(doc))) m[1].split(',').map(k => k.trim()).forEach(k => { if (k && !r.includes(k)) r.push(k); });
    return r;
  }
  function ordena(itens, ordem, doc) {
    if (ordem === 'alfa') return itens.map((it, k) => [chaveDeOrdem(it.texto), k, it]).sort((a, b) => compara(a[0], b[0]) || a[1] - b[1]).map(x => x[2]);
    if (ordem === 'citacao') { const c = citadas(doc || ''), pos = it => { const i = c.indexOf(it.chave); return i < 0 ? 1e9 : i; }; return itens.map((it, k) => [pos(it), k, it]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]); }
    return itens.slice();
  }
  function repetidas(itens) {          // chaves das entradas que repetem uma anterior
    const vistas = new Map(), r = new Map();
    itens.forEach(it => { const a = assinatura(it.texto); if (a.length > 20 && vistas.has(a)) r.set(it.chave, vistas.get(a)); else vistas.set(a, it.chave); });
    return r;
  }
  /* a lista inteira do documento */
  const RE_BLOCO = /(\\begin\{thebibliography\}\s*\{[^}]*\})([\s\S]*?)(\\end\{thebibliography\})/;
  function lista(doc) {
    const m = RE_BLOCO.exec(doc); if (!m) return null;
    const re = /\\bibitem\s*(?:\[([^\]]*)\])?\s*\{([^}]*)\}/g, marcas = []; let x;
    while ((x = re.exec(m[2]))) marcas.push({ pos: x.index, fim: x.index + x[0].length, rot: x[1], chave: x[2] });
    return { m, itens: marcas.map((a, k) => ({ rot: a.rot, chave: a.chave, texto: m[2].slice(a.fim, k + 1 < marcas.length ? marcas[k + 1].pos : m[2].length).trim() })) };
  }
  function escreveLista(doc, itens) {
    const l = lista(doc); if (!l) return doc;
    const larg = l.m[1].replace(/\{\d+\}$/, '{' + '9'.repeat(String(Math.max(1, itens.length)).length) + '}');
    return doc.slice(0, l.m.index) + larg + '\n' + itens.map(i => '\\bibitem' + (i.rot !== undefined && i.rot !== null ? '[' + i.rot + ']' : '') + '{' + i.chave + '} ' + i.texto).join('\n') + '\n' + l.m[3] + doc.slice(l.m.index + l.m[0].length);
  }

  /* ------------------------------------------------------------------ avisos: só o que pode prejudicar (volume, número e páginas não contam) */
  const semUrls = t => t.replace(/\\(?:url|href)\s*\{[^{}]*\}/g, ' ').replace(/\$[^$]*\$/g, ' ');
  const LOCALIZA = /10\.\d{4,9}\/\S+|arxiv|https?:\/\/|\\url\b|\\href\b/i;
  function confere(itens) {
    const avisos = [], vistas = new Set(), rep = repetidas(itens);
    itens.forEach(it => {
      const t = (it.texto || '').trim(), x = semUrls(t), diz = (nivel, msg) => avisos.push({ nivel, chave: it.chave, msg });
      if (vistas.has(it.chave)) diz('erro', 'Chave repetida: as citações só enxergam uma das entradas.'); vistas.add(it.chave);
      if (!t) { diz('erro', 'Entrada vazia.'); return; }
      if (/^Autor, Título, local, ano\.?$/i.test(t)) { diz('erro', 'Ainda está com o texto de exemplo.'); return; }
      if (/\?\?|\bTODO\b|\bXXX+\b|\[\?\]/.test(t)) diz('erro', 'Há um dado por preencher (??, TODO, XXX ou [?]).');
      let nivel = 0; for (const c of t.replace(/\\[{}\\]/g, '')) { nivel += (c === '{') - (c === '}'); if (nivel < 0) break; }
      if (nivel) diz('erro', 'Chaves { } desencontradas: pode impedir a compilação.');
      if (/(^|[^\\])&/.test(x)) diz('erro', 'Um “&” sem barra (escreva \\&).');
      if (/(^|[^\\])#/.test(x)) diz('erro', 'Um “#” sem barra (escreva \\#).');
      if (/(^|[^\\])%/.test(x)) diz('erro', 'Um “%” sem barra: o resto da linha some do PDF (escreva \\%).');
      if (/(^|[^\\])[_^]/.test(x.replace(/https?:\/\/\S+/g, ' '))) diz('erro', 'Um “_” ou “^” fora de fórmula: dá erro na compilação.');
      if (/(^|[^{\\])\bhttps?:\/\/\S*[_%#&]/.test(t.replace(/\\(?:url|href)\s*\{[^{}]*\}/g, ''))) diz('aviso', 'Endereço com caracteres especiais fora de \\url{…}.');
      if (/^\s*(\\(emph|textit)\s*\{|``|“)/.test(t)) diz('aviso', 'Sem autor.');
      const palavras = limpa(x.replace(/\\[a-zA-Z]+\*?|[{}]/g, ' ')).split(' ').filter(w => /\p{L}{2}/u.test(w));
      if (palavras.length < 3) diz('aviso', 'Parece incompleta: faltam autor ou título.');
      if (!/\b(1[89]|20)\d\d\b/.test(t) && !LOCALIZA.test(t)) diz('aviso', 'Sem ano.');
      const m = /\\(?:emph|textit)\s*\{(?:[^{}]|\{[^{}]*\})*\}|``[^']*''/.exec(t);
      if (m && !limpa(t.slice(m.index + m[0].length).replace(/\b(1[89]|20)\d\d\b/g, '')).replace(/[\s.,;:()]+/g, '') && !LOCALIZA.test(t) && !/\b(preprint|thesis|tese|dissertação|notes|notas)\b/i.test(t) && m.index > 0 && !/^\\textit|^\\emph/.test(t))
        diz('aviso', 'Não diz onde saiu: revista, editora ou “preprint”.');
      if (/\bdoi\b/i.test(x) && !/10\.\d{4,9}\/\S+/.test(t)) diz('aviso', 'O DOI está incompleto ou mal escrito.');
      if (rep.has(it.chave)) diz('aviso', 'Repete a obra de “' + rep.get(it.chave) + '”: ela aparece duas vezes na lista.');
    });
    return avisos;
  }
  /** entradas de .bib ({chave: {tipo, campos}}), só as usadas no texto */
  function confereBib(entradas, usadas) {
    const avisos = [];
    Object.keys(entradas || {}).filter(k => !usadas || usadas.includes(k) || usadas.includes('*')).forEach(k => {
      const e = entradas[k], c = e.campos || {}, tipo = (e.tipo || '').toLowerCase(), diz = (nivel, msg) => avisos.push({ nivel, chave: k, msg, bib: true });
      if (!c.author && !c.editor) diz('aviso', 'Sem autor.');
      if (!c.title) diz('erro', 'Sem título.');
      if (!c.year && !c.date) diz('aviso', 'Sem ano.');
      if (tipo === 'article' && !c.journal && !c.journaltitle) diz('aviso', 'Artigo sem o nome da revista.');
      if (tipo === 'book' && !c.publisher) diz('aviso', 'Livro sem editora.');
      if ((tipo === 'inproceedings' || tipo === 'incollection') && !c.booktitle) diz('aviso', 'Falta o nome do livro ou dos anais (booktitle).');
      if (c.doi && !/10\.\d{4,9}\/\S+/.test(c.doi)) diz('aviso', 'O DOI está incompleto ou mal escrito.');
      if (['title', 'journal', 'booktitle', 'publisher'].some(f => /(^|[^\\])[&#%]/.test(semUrls(c[f] || '')))) diz('erro', 'Um “&”, “#” ou “%” sem barra: dá erro na compilação.');
    });
    return avisos;
  }

  const API = { consultaDe, sugestoes, podeTrocar, decodifica, confere, confereBib, umNome, separa, escreveNomes, monta, renomeia, ordena, repetidas, citadas, lista, escreveLista };
  if (typeof module !== 'undefined' && module.exports) { module.exports = API; return; }
  G.BibRef = API;

  /* ------------------------------------------------------------------ o painel */
  const T = G.WTeX;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const post = (a, c) => T.post('/api/ferr/' + a, c);
  const ESTILOS = [['sobrenome', 'Sobrenome antes (Silva, J.)'], ['abnt', 'ABNT (SILVA, J.)'], ['ams', 'AMS / matemática (J. Silva)'], ['apa', 'APA (Silva, J. (2001))']];
  const url = x => (x.doi ? 'https://doi.org/' + encodeURI(x.doi) : x.arxiv ? 'https://arxiv.org/abs/' + encodeURI(x.arxiv) : '');
  const chaveNova = (x, usadas) => {
    const base = (((x.nomes || [])[0] || ['ref'])[0] + (x.ano || '')).normalize('NFKD').replace(/[^A-Za-z0-9]/g, '') || 'ref';
    let k = base, n = 97; while (usadas.has(k)) k = base + String.fromCharCode(n++); return k;
  };

  /** `alvo`: { itens(): [{chave, rot, texto}], troca(itens), documento(): texto do .tex, caminho() } */
  /** pesquisa a lista inteira na internet (só quando a pessoa pede) e mostra sugestões; nada muda sem um clique em cada uma */
  function revisarNaInternet(el, alvo) {
    const vez = el._vez = (el._vez || 0) + 1;
    const estilo = (() => { try { return JSON.parse(localStorage.getItem('wtex_bibref') || '{}').estilo || 'sobrenome'; } catch (e) { return 'sobrenome'; } })();
    const itens = alvo.itens();
    if (!itens.length) { el.innerHTML = '<div class="ferr-vazio">Não há \\bibitem neste documento.</div>'; return; }
    el.innerHTML = `<div class="row"><span class="nota br-and"></span><button type="button" class="btn sm br-parar">Parar</button></div><div class="br-lista"></div>`;
    const and = el.querySelector('.br-and'), corpo = el.querySelector('.br-lista'), parar = el.querySelector('.br-parar');
    let parou = false, achados = 0, semNada = 0;
    parar.onclick = () => { parou = true; };
    const cartao = (it, notas, acoes) => {
      const d = document.createElement('div'); d.className = 'br-item';
      d.innerHTML = `<b>${esc(it.chave)}</b><br>${notas.map(n => esc(n)).join('<br>')}<div class="row">${acoes.map((a, k) => `<button type="button" class="btn sm" data-k="${k}">${esc(a[0])}</button>`).join('')}</div>`;
      d.querySelectorAll('[data-k]').forEach(btn => btn.onclick = () => acoes[+btn.dataset.k][1](d, btn));
      corpo.appendChild(d);
    };
    const troca = (it, novo, d) => {
      const lista = alvo.itens(), x = lista.find(v => v.chave === it.chave && v.texto === it.texto);
      if (!x) { d.querySelector('.row').textContent = 'Essa entrada mudou: pesquise de novo.'; return; }
      x.texto = novo; alvo.troca(lista); it.texto = novo; d.querySelector('.row').textContent = '✓ Trocada. Desfazer: ↶ (Ctrl+Z).';
    };
    (async () => {
      for (let k = 0; k < itens.length && !parou && el._vez === vez; k++) {
        const it = itens[k];
        and.textContent = `Pesquisando ${k + 1} de ${itens.length}…`;
        let r; try { r = await post('ref-buscar', { q: consultaDe(it.texto) }); } catch (e) { r = { ok: false, erro: e.message }; }
        if (el._vez !== vez) return;
        if (!r.ok) { cartao(it, ['Não deu para pesquisar: ' + r.erro], []); break; }
        const x = r.itens.find(v => v.exato);
        if (!x) { semNada++; cartao(it, ['Não achei esse trabalho com segurança: confira autores e título.'], [['🔍 Google', () => post('ref-google', { q: consultaDe(it.texto) })]]); continue; }
        const s = sugestoes(it.texto, x, estilo, false);
        if (!s.notas.length) continue;
        achados++;
        const acoes = [];
        if (s.completa) acoes.push(['Usar a entrada completa', d => troca(it, s.completa, d)]);
        if (s.doi) acoes.push(['Só acrescentar o DOI', d => troca(it, s.doi, d)]);
        const notas = s.notas.slice(); if (s.completa) notas.push('Ficaria: ' + s.completa);
        cartao(it, notas, acoes);
      }
      if (el._vez !== vez) return;
      parar.hidden = true;
      and.textContent = (parou ? 'Parado. ' : 'Pronto. ') + (achados || semNada ? `${achados} com sugestão, ${semNada} não encontrada(s).` : 'Nenhuma sugestão.');
    })();
  }
  API.revisarNaInternet = revisarNaInternet;

  function painel(el, alvo, opcoes) {
    opcoes = opcoes || {};
    const pref = (() => { try { return JSON.parse(localStorage.getItem('wtex_bibref') || '{}'); } catch (e) { return {}; } })();
    const guarda = () => { try { localStorage.setItem('wtex_bibref', JSON.stringify(pref)); } catch (e) { /* sem armazenamento */ } };
    el.classList.add('bibref'); el.contentEditable = 'false'; el.dataset.hdr = '1';
    el.innerHTML = `<div class="row br-abas"><button type="button" class="btn sm" data-brs="buscar">🔎 Buscar referência</button><button type="button" class="btn sm" data-brs="org">⇅ Organizar a lista</button><button type="button" class="btn sm br-tudo" title="Procura cada entrada na internet e sugere o que corrigir ou completar. Nada muda sem você aceitar.">🌐 Sugestões para a lista</button></div><div class="br-sugs"></div>
      <div class="br-sec" data-sec="buscar" hidden><div class="row ferr-lin"><input class="campo br-q" placeholder="título, DOI ou arXiv"><button type="button" class="btn sm primary" data-i="ir">Buscar</button></div><div class="br-res"></div></div>
      <div class="br-sec" data-sec="org" hidden>
        <div class="row br-ops"><label>Formato <select class="campo br-est">${ESTILOS.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></label>
          <label>Ordem <select class="campo br-ord"><option value="">como está</option><option value="alfa">alfabética (sobrenome)</option><option value="citacao">de citação no texto</option></select></label></div>
        <div class="row br-ops"><label><input type="checkbox" class="br-abr"> Abreviar os nomes</label><label><input type="checkbox" class="br-rep" checked> Tirar repetidas</label>
          <label title="Procura cada obra na internet e, quando é a mesma, reescreve a entrada inteira no formato (revista, volume, páginas, DOI). Sem isso, só os nomes mudam."><input type="checkbox" class="br-web"> Completar os dados pela internet</label></div>
        <div class="row"><button type="button" class="btn sm primary" data-i="ver">Ver como fica</button><button type="button" class="btn sm" data-i="az" title="Só muda a ordem (o texto das entradas fica igual): sobrenome do primeiro autor, sem contar de/da/van/von; depois iniciais, coautores, ano e título. Sem autor, pelo título.">A–Z Ordem alfabética</button></div><div class="br-prev"></div></div>`;
    ['input', 'keydown', 'keyup', 'beforeinput', 'paste', 'change'].forEach(t => el.addEventListener(t, ev => ev.stopPropagation()));          // não mexer no documento enquanto se digita aqui
    const q = s => el.querySelector(s);
    q('.br-est').value = pref.estilo || 'sobrenome'; q('.br-ord').value = pref.ordem || ''; q('.br-abr').checked = !!pref.abreviar;
    const abre = nome => {
      el.querySelectorAll('[data-sec]').forEach(s => { s.hidden = s.dataset.sec !== nome || (!s.hidden && nome !== opcoes.aberta); });
      el.querySelectorAll('[data-brs]').forEach(b => b.classList.toggle('primary', !q(`[data-sec="${b.dataset.brs}"]`).hidden));
    };
    el.querySelectorAll('[data-brs]').forEach(b => b.onclick = ev => { ev.preventDefault(); opcoes.aberta = ''; abre(b.dataset.brs); });

    q('.br-tudo').onclick = () => revisarNaInternet(q('.br-sugs'), alvo);

    /* buscar */
    const res = q('.br-res');
    const google = t => post('ref-google', { q: t }).then(() => T.aviso('Pesquisa aberta no navegador.', 3000)).catch(e => T.aviso(e.message, 4000));
    const busca = async () => {
      const t = q('.br-q').value.trim(); if (!t) return;
      res.innerHTML = '<div class="nota">Procurando…</div>';
      let r; try { r = await post('ref-buscar', { q: t }); } catch (e) { r = { ok: false, erro: e.message }; }
      if (!r.ok) { res.innerHTML = `<div class="ferr-vazio">${esc(r.erro)}</div>`; return; }
      res.innerHTML = (r.avisos.length ? `<div class="nota">${esc(r.avisos.join(' '))}</div>` : '') + r.itens.slice(0, 5).map((x, k) => `<div class="br-item"><b>${esc(x.titulo || x.doi)}</b><br><span class="muted small">${esc([x.autores, x.ano, x.revista].filter(Boolean).join(' · '))}</span>
        <div class="row">${x.titulo ? `<button type="button" class="btn sm primary" data-add="${k}">+ Pôr na lista</button>` : ''}${opcoes.bibtex && (x.doi || x.arxiv) ? `<button type="button" class="btn sm" data-bt="${k}">❝ .bib</button>` : ''}<button type="button" class="btn sm" data-pdf="${k}">⤓ PDF</button>${url(x) ? `<a class="btn sm" href="${esc(url(x))}" target="_blank" rel="noopener noreferrer">↗ ${x.doi ? 'DOI' : 'arXiv'}</a>` : ''}</div></div>`).join('')
        + (r.itens.length ? '' : '<div class="ferr-vazio">Nada encontrado.</div>') + '<div class="row"><button type="button" class="btn sm" data-g="1">🔍 Pesquisar no Google</button></div><div class="nota" data-st></div>';
      const st = res.querySelector('[data-st]');
      res.querySelector('[data-g]').onclick = () => google(t);
      res.querySelectorAll('[data-add]').forEach(b => b.onclick = () => {
        const x = r.itens[+b.dataset.add], itens = alvo.itens(), texto = monta(x, q('.br-est').value, q('.br-abr').checked);
        if (!texto) { st.textContent = 'Faltam dados dos autores nesse resultado.'; return; }
        const chave = chaveNova(x, new Set(itens.map(i => i.chave)));
        itens.push({ chave, texto }); alvo.troca(itens); st.innerHTML = `✓ Posta na lista com a chave <code>${esc(chave)}</code> (cite com <code>\\cite{${esc(chave)}}</code>).`; b.disabled = true;
      });
      res.querySelectorAll('[data-bt]').forEach(b => b.onclick = () => { const x = r.itens[+b.dataset.bt]; opcoes.bibtex(x.arxiv || x.doi); });
      res.querySelectorAll('[data-pdf]').forEach(b => b.onclick = async () => {
        const x = r.itens[+b.dataset.pdf]; st.textContent = 'Baixando…';
        let d; try { d = await post('ref-baixar', { chave: x.chave, caminho: alvo.caminho() }); } catch (e) { d = { ok: false, erro: e.message }; }
        st.innerHTML = !d.ok ? esc(d.erro) : d.baixado ? `✓ <b>${esc(d.arquivo)}</b> salvo na pasta “Referências”, ao lado do documento.`
          : `Não achei uma cópia livre. ${url(x) ? `Acesse <a href="${esc(url(x))}" target="_blank" rel="noopener noreferrer">${esc(url(x))}</a> (pode pedir o acesso da sua instituição).` : 'Procure pelo título no site da editora.'}`;
      });
      if (!r.itens.some(x => x.exato)) google(t);
    };
    q('[data-i="ir"]').onclick = busca; q('.br-q').addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); busca(); } });

    /* organizar: primeiro mostra como fica; só muda com "Aplicar" */
    const prev = q('.br-prev');
    q('[data-i="az"]').onclick = () => {
      const itens = alvo.itens(), novos = ordena(itens, 'alfa');
      if (novos.every((x, k) => x === itens[k])) { prev.innerHTML = '<div class="nota">A lista já está em ordem alfabética.</div>'; return; }
      alvo.troca(novos); prev.innerHTML = '<div class="nota">✓ Lista em ordem alfabética (sobrenome, iniciais, coautores, ano, título). Desfazer: ↶ (Ctrl+Z).</div>';
    };
    q('[data-i="ver"]').onclick = async () => {
      const estilo = q('.br-est').value, ordem = q('.br-ord').value, abreviar = q('.br-abr').checked, web = q('.br-web').checked;
      Object.assign(pref, { estilo, ordem, abreviar }); guarda();
      const itens = alvo.itens(), doc = alvo.documento() || '';
      if (!itens.length) { prev.innerHTML = '<div class="ferr-vazio">A lista está vazia.</div>'; return; }
      const rep = q('.br-rep').checked ? repetidas(itens) : new Map();
      const novos = []; const notas = [];
      for (let k = 0; k < itens.length; k++) {
        const it = itens[k]; let texto = null, como = '';
        if (web && !rep.has(it.chave)) {
          prev.innerHTML = `<div class="nota">Procurando os dados: ${k + 1} de ${itens.length}…</div>`;
          try {
            const r = await post('ref-buscar', { q: consultaDe(it.texto) }), x = r.ok && r.itens.find(v => v.exato);
            if (x && podeTrocar(it.texto, x)) { texto = monta(x, estilo, abreviar); if (texto) como = 'dados de ' + x.fonte; }
          } catch (e) { /* sem internet: fica só a troca dos nomes */ }
        }
        if (!texto) { texto = renomeia(it.texto, estilo, abreviar); como = texto ? 'nomes reorganizados' : 'não reconheci os autores: fica como está'; }
        novos.push({ chave: it.chave, rot: it.rot, texto: texto || it.texto, antes: it.texto, como });
      }
      const semRep = novos.filter(i => !rep.has(i.chave)), ordenados = ordena(semRep, ordem, doc);
      const usadas = citadas(doc), sem = doc ? ordenados.filter(i => !usadas.includes(i.chave)).map(i => i.chave) : [];
      rep.forEach((orig, k) => notas.push(`“${k}” repete “${orig}” e sai da lista` + (usadas.includes(k) ? ` (as citações passam para “${orig}”: troque à mão)` : '') + '.'));
      if (sem.length) notas.push('Sem citação no texto: ' + sem.join(', ') + '.');
      prev.innerHTML = notas.map(n => `<div class="nota">${esc(n)}</div>`).join('') + ordenados.map((i, k) => `<label class="br-item${i.texto === i.antes ? ' igual' : ''}"><input type="checkbox" data-k="${k}" ${i.texto === i.antes ? '' : 'checked'}> <span><b>[${k + 1}] ${esc(i.chave)}</b> <span class="muted small">${esc(i.como)}</span><br>${i.texto === i.antes ? '' : `<span class="br-antes">${esc(i.antes)}</span><br>`}<span>${esc(i.texto)}</span></span></label>`).join('')
        + '<div class="row"><button type="button" class="btn sm primary" data-i="apl">Aplicar</button><button type="button" class="btn sm" data-i="canc">Cancelar</button></div>';
      prev.querySelector('[data-i="canc"]').onclick = () => { prev.innerHTML = ''; };
      prev.querySelector('[data-i="apl"]').onclick = () => {
        const marcados = new Set([...prev.querySelectorAll('[data-k]:checked')].map(c => +c.dataset.k));
        alvo.troca(ordenados.map((i, k) => ({ chave: i.chave, rot: i.rot, texto: marcados.has(k) ? i.texto : i.antes })));
        prev.innerHTML = '<div class="nota">✓ Lista organizada. Desfazer: ↶ (Ctrl+Z).</div>';
      };
    };
    if (opcoes.aberta) abre(opcoes.aberta);
    return { abre: n => { opcoes.aberta = n; abre(n); } };
  }
  API.painel = painel;
})(typeof window !== 'undefined' ? window : globalThis);
