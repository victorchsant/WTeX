/* WTeX — acentos e letras especiais escritos em LaTeX (\'e, \'{e}, {\'e}, \c{c}, \~a, \"o, \v{c}, \ss, \o, \l, \ae…) viram a letra de verdade para o corretor
   e para a revisão de gramática, que assim enxergam "Poincaré", "Gröbner", "Straße", "Erdős" e não pedaços de palavra.
   em(src, i): se em src[i] (uma "\" ou, para o corretor, um "{" que abre o grupo) começa uma dessas sequências, devolve { len, txt } (txt = a letra);
   substitui(s): troca todas num texto, mantendo o MESMO tamanho (a letra vem primeiro e o resto é preenchido com U+034F, invisível e que não quebra a palavra). */
(function (G) {
  'use strict';
  const CJ = '͏';
  const COMB = { "'": '́', '`': '̀', '^': '̂', '"': '̈', '~': '̃', '=': '̄', '.': '̇', v: '̌', u: '̆', H: '̋', k: '̨', r: '̊', c: '̧', d: '̣', b: '̱' };
  const ESP = { ss: 'ß', ae: 'æ', AE: 'Æ', oe: 'œ', OE: 'Œ', aa: 'å', AA: 'Å', o: 'ø', O: 'Ø', l: 'ł', L: 'Ł' };
  const A = "(['`^\"~=.])(?:\\{\\\\?([A-Za-z])\\}|\\\\?([A-Za-z]))";                         // \'e  \'{e}  \'\i  \'{\i}
  const B = '([vuHkrcdb])(?![A-Za-z])(?:\\s*\\{\\\\?([A-Za-z])\\}|\\s([A-Za-z]))';           // \c{c}  \c c  \v{s}  \H{o}
  const C = '(ss|ae|AE|oe|OE|aa|AA|o|O|l|L)(?![A-Za-z])';                                     // \ss  \o  \l  \ae
  const R = [
    [new RegExp('\\{\\\\' + A + '\\}', 'y'), 'a'], [new RegExp('\\{\\\\' + B + '\\}', 'y'), 'a'], [new RegExp('\\{\\\\' + C + '(?:\\{\\})?\\}', 'y'), 'c'],
    [new RegExp('\\\\' + A, 'y'), 'a'], [new RegExp('\\\\' + B, 'y'), 'a'], [new RegExp('\\\\' + C + '(?:\\{\\}|\\s(?=[A-Za-z]))?', 'y'), 'c']
  ];
  function em(src, i) {
    const c = src[i];
    if (c !== '\\' && !(c === '{' && src[i + 1] === '\\')) return null;
    if (c === '\\' && src[i - 1] === '\\') return null;          // "\\'" é quebra de linha seguida de aspas
    for (const [re, tipo] of R) {
      if (re.source.startsWith('\\{') !== (c === '{')) continue;
      re.lastIndex = i; const m = re.exec(src); if (!m) continue;
      let txt;
      if (tipo === 'c') txt = ESP[m[1]];
      else { const base = m[2] || m[3]; txt = (base + COMB[m[1]]).normalize('NFC'); }
      if (m[0].length < txt.length) continue;
      return { len: m[0].length, txt };
    }
    return null;
  }
  function substitui(s) {
    let out = '', p = 0;
    for (let i = 0; i < s.length; i++) {
      const c = s[i]; if (c !== '\\' && c !== '{') continue;
      const r = em(s, i); if (!r) continue;
      out += s.slice(p, i) + r.txt + CJ.repeat(r.len - r.txt.length); p = i + r.len; i = p - 1;
    }
    return p ? out + s.slice(p) : s;
  }
  G.TexAcentos = { em, substitui, CJ };
  if (typeof module !== 'undefined' && module.exports) module.exports = G.TexAcentos;
})(typeof window !== 'undefined' ? window : globalThis);
