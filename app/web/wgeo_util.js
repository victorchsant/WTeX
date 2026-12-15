/* WTeX — Wgeometry: utilitários de expressões matemáticas (JavaScript, TikZ/pgfplots e Python/numpy) usados pelos modos Funções e 3D. */
(function (T) {
  'use strict';
  const FUN_JS = { sin: 'Math.sin', cos: 'Math.cos', tan: 'Math.tan', asin: 'Math.asin', acos: 'Math.acos', atan: 'Math.atan', atan2: 'Math.atan2', sinh: 'Math.sinh', cosh: 'Math.cosh', tanh: 'Math.tanh', exp: 'Math.exp', ln: 'Math.log', log: 'Math.log10', sqrt: 'Math.sqrt', cbrt: 'Math.cbrt', abs: 'Math.abs', floor: 'Math.floor', ceil: 'Math.ceil', round: 'Math.round', sign: 'Math.sign', min: 'Math.min', max: 'Math.max', pow: 'Math.pow', mod: '((a, b) => ((a % b) + b) % b)', gamma: 'window.WTeX.wg.gamma' };
  const FUN_PY = { gamma: "np.vectorize(__import__('math').gamma)", sin: 'np.sin', cos: 'np.cos', tan: 'np.tan', asin: 'np.arcsin', acos: 'np.arccos', atan: 'np.arctan', atan2: 'np.arctan2', sinh: 'np.sinh', cosh: 'np.cosh', tanh: 'np.tanh', exp: 'np.exp', ln: 'np.log', log: 'np.log10', sqrt: 'np.sqrt', cbrt: 'np.cbrt', abs: 'np.abs', floor: 'np.floor', ceil: 'np.ceil', sign: 'np.sign', min: 'np.minimum', max: 'np.maximum', pow: 'np.power' };
  const CONST = { pi: 1, e: 1 };
  const prep = s => String(s).replace(/π/g, 'pi').replace(/θ/g, 'th').replace(/(?<![A-Za-z_\d.])(\d+(?:\.\d+)?)(?=[a-df-zA-Z(])/g, '$1*').replace(/\)\s*(?=[a-zA-Z(\d])/g, ')*').replace(/\^/g, '**');

  /** expressão → função JS(...vars) ou null se inválida (identificadores desconhecidos, caracteres estranhos) */
  function compila(expr, vars) {
    vars = vars || [];
    if (!/^[0-9A-Za-zπθ_+\-*/^().,\s<>=!&|%]*$/.test(String(expr))) return null;
    let ruim = false;
    const js = prep(expr).replace(/[A-Za-z_][A-Za-z0-9_]*/g, id => (vars.includes(id) ? id : FUN_JS[id] ? FUN_JS[id] : id === 'pi' ? 'Math.PI' : id === 'e' ? 'Math.E' : (ruim = true, id)));
    if (ruim) return null;
    try { const f = new Function(...vars, '"use strict";return (' + js + ')'); f(...vars.map(() => 1)); return f; } catch (er) { return null; }
  }
  /** troca nomes (sliders) por seus valores numéricos no texto da expressão */
  const substitui = (expr, valores) => String(expr).replace(/[A-Za-zθ_][A-Za-z0-9_]*/g, id => (Object.prototype.hasOwnProperty.call(valores, id) ? '(' + valores[id] + ')' : id));

  /** expressão → sintaxe do pgf/pgfplots. mapa: { x: 'x' } nomes de variável → como escrevê-los (x ou \x) */
  function paraPgf(expr, mapa) {
    mapa = mapa || { x: 'x' };
    let s = prep(expr).replace(/\*\*/g, '^').replace(/\s+/g, '');
    const conv = str => {
      let r = '', i = 0;
      while (i < str.length) {
        const m = /^(sin|cos|tan|asin|acos|atan)\(/.exec(str.slice(i));
        if (m && (i === 0 || !/[A-Za-z0-9_]/.test(str[i - 1]))) {
          const a = i + m[1].length; let d = 0, k = a;
          for (; k < str.length; k++) { if (str[k] === '(') d++; else if (str[k] === ')') { d--; if (!d) break; } }
          if (k < str.length) { const dentro = conv(str.slice(a + 1, k)); r += /^a/.test(m[1]) ? 'rad(' + m[1] + '(' + dentro + '))' : m[1] + '((' + dentro + ') r)'; i = k + 1; continue; }
        }
        r += str[i++];
      }
      return r;
    };
    s = conv(s);
    s = s.replace(/\blog\(/g, 'log10(').replace(/\bln\(/g, 'ln(').replace(/\bpi\b/g, 'pi');
    return s.replace(/(?<![A-Za-z\\])([A-Za-z_][A-Za-z0-9_]*)(?!\()/g, (m, id) => (Object.prototype.hasOwnProperty.call(mapa, id) ? mapa[id] : m));
  }
  /** expressão → Python/numpy */
  function paraPy(expr) {
    return prep(expr).replace(/\*\*/g, '**').replace(/[A-Za-z_][A-Za-z0-9_]*/g, id => (FUN_PY[id] ? FUN_PY[id] : id === 'pi' ? 'np.pi' : id === 'e' ? 'np.e' : id));
  }
  /** função gamma (Lanczos); nos polos (0, −1, −2, …) devolve NaN, para o gráfico não riscar uma vertical */
  function gamma(x) {
    if (x < 0.5) { if (x < 0.012 && Math.abs(x - Math.round(x)) < 0.012) return NaN; return Math.PI / (Math.sin(Math.PI * x) * gamma(1 - x)); }
    x -= 1;
    const c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
    let a = c[0]; for (let i = 1; i < 9; i++) a += c[i] / (x + i);
    const s = x + 7.5; return Math.sqrt(2 * Math.PI) * Math.pow(s, x + 0.5) * Math.exp(-s) * a;
  }
  const num = v => { const r = Math.round(v * 1000) / 1000; return String(Object.is(r, -0) ? 0 : r); };
  const hex = c => (c || '#000000');
  const corTikz = (cores, c) => { c = (c || '#000000').toLowerCase(); if (c === '#000000') return 'black'; if (c === '#ffffff') return 'white'; if (!cores.has(c)) cores.set(c, 'wf' + (cores.size + 1)); return cores.get(c); };
  const defsCores = cores => [...cores].map(([h, n]) => `\\definecolor{${n}}{HTML}{${h.slice(1).toUpperCase()}}`);
  /** escolhe um passo "bonito" para os rótulos dos eixos */
  function passoBonito(alvo) { const e = Math.pow(10, Math.floor(Math.log10(alvo))), f = alvo / e; return (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * e; }
  T.wg = { gamma, compila, substitui, paraPgf, paraPy, num, hex, corTikz, defsCores, passoBonito, prep };
})(window.WTeX);
