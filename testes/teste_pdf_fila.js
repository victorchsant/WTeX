// node testes/teste_pdf_fila.js — a fila de páginas do PDF (montaPaginas em app.js): só pede o que está perto da tela, as mais próximas primeiro, no máximo 2 por vez
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/../app/web/app.js', 'utf8');
const i = src.indexOf('const pend = new Set()'), j = src.indexOf('pdfObs = new IntersectionObserver', i);
if (i < 0 || j < 0) { console.log('FALHOU: trecho não encontrado'); process.exit(1); }
const trecho = src.slice(i, j);
let ok = true; const falha = m => { ok = false; console.log('FALHOU:', m); };

const ALTURA = 1000, TELA = { top: 0, bottom: 600 };
let rolagem = 0;
const mk = n => { const im = { src: null, ls: {}, getAttribute(k) { return k === 'src' ? this.src : null; }, addEventListener(e, f) { this.ls[e] = f; }, removeEventListener(e) { delete this.ls[e]; }, removeAttribute(k) { if (k === 'src') this.src = null; } };
  im.complete = false; im.naturalWidth = 0;
  return { dataset: { n }, im, querySelector: () => im, getBoundingClientRect() { const t = (n - 1) * ALTURA - rolagem; return { top: t, bottom: t + ALTURA - 100 }; } }; };
const relogios = []; const guardaRelogio = (f, ms) => { relogios.push({ f, ms }); return relogios.length; };          // relógio simulado: o teste não espera de verdade
const paginas = Array.from({ length: 25 }, (_, k) => mk(k + 1));
const pedidas = [];
const montar = new Function('wrapRect', 'rolouEm', 'pdfUrl', 'paginas', 'setTimeout', 'clearTimeout', `
  const pxDaPagina = () => 800, ajustaImg = () => {}, pdfUrlExata = n => pdfUrl(n);          // o visor pede a página na largura exata da tela
  const $ = () => ({ getBoundingClientRect: wrapRect });
  let rolouEm_ = rolouEm; const rolou = { get v() { return rolouEm_; } };
  ${trecho.replace(/rolouEm/g, 'rolou.v')}
  return { pend, bomba };`);
const { pend, bomba } = montar(() => TELA, 0, (n) => { pedidas.push(n); return 'p' + n; }, paginas, guardaRelogio, () => {});
paginas.forEach(d => { d.isConnected = true; });
const entra = (...ns) => ns.forEach(n => pend.add(paginas[n - 1]));
const termina = n => { const im = paginas[n - 1].im; im.ls.load && im.ls.load(); };

/* descida rápida: passam as páginas 1..15 e a rolagem para no fim; só vale o que está perto do fim */
rolagem = 23 * ALTURA; entra(1, 2, 3, 8, 12, 15, 22, 23, 24, 25); bomba();
if (pedidas.join() !== '24') falha('esperava só a 24 (à vista); a vizinha espera ela chegar. Veio ' + pedidas.join());
termina(24); bomba();
if (pedidas.join() !== '24,23,25' && pedidas.join() !== '24,23') falha('depois da visível, as vizinhas mais próximas: veio ' + pedidas.join());
if (pedidas.some(n => n < 20)) falha('pediu página que ficou para trás: ' + pedidas.join());
const antesDe = pedidas.length; entra(21); termina(23); bomba();          // nunca mais de 2 ao mesmo tempo
if (pedidas.length > antesDe + 1) falha('pediu mais de uma por vaga livre: ' + pedidas.join());
if (pend.has(paginas[0]) || pend.has(paginas[7])) falha('páginas distantes deviam ter saído da fila');
/* uma página cujo pedido falha volta à fila e é pedida de novo; a vaga é liberada */
const emVoo = () => paginas.filter(d => d.im.ls.load).map(d => d.dataset.n);
const falho = emVoo()[0]; if (!falho) falha('nenhuma página em curso para simular o erro');
const antes = pedidas.length; paginas[falho - 1].im.ls.error();
if (paginas[falho - 1].im.getAttribute('src') !== null) falha('depois do erro a imagem devia ficar livre para novo pedido');
relogios.filter(r => r.ms < 2000).forEach(r => r.f());
for (let k = 0; k < 6; k++) emVoo().filter(n => n !== falho).forEach(termina);          // as outras terminam e a vaga chega a ela
if (!pedidas.slice(antes).includes(falho)) falha('a página com erro (' + falho + ') não foi pedida de novo: ' + pedidas.slice(antes).join());
console.log(ok ? 'ok' : 'FALHOU'); process.exit(ok ? 0 : 1);
