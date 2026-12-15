// Roteiro de teste no navegador (colar no console / javascript_tool) — documento inventado de testes/gera_doc_grande.js (CRLF), aberto com ?abrir=...
// Serve para: (1) a tela não pula depois de aplicar uma equação (botão Aplicar ou clique fora);
//             (2) ↶/↷ restauram o texto exato, mesmo com a guia TeX nunca aberta (campo vazio/desatualizado);
//             (3) 30 ↶ seguidos nunca esvaziam o documento.
// Resultado esperado: antes == depois, desfez_igual e refez_igual verdadeiros, blocos_apos_30_desfazer > 0.
window.esp = ms => new Promise(r => setTimeout(r, ms));
window.prepara = async (minIdx) => {
  const c = document.querySelector('#centro'); const cr = () => c.getBoundingClientRect();
  const idx = WTeX.S.doc.blocos.findIndex((b, i) => i > minIdx && b.kind === 'enunciado' && /\\begin\{align\}/.test(b.src) && !/% /.test(b.src));
  WTeX.irParaBloco(idx, false); c.scrollTop += 120; await esp(500);
  const el = WTeX.elBloco(idx); const mj = [...el.querySelectorAll('.mj')].filter(m => m.dataset.s !== undefined)[1];
  c.scrollTop += mj.getBoundingClientRect().top - cr().top - 250; await esp(500);
  const refI = () => { const e = document.querySelector(`.bl[data-i="${idx - 2}"]`); return e ? Math.round(e.getBoundingClientRect().top - cr().top) : 'sem'; };
  return { idx, el, mj, refI, c };
};
window.ciclo = async (minIdx, rotulo, via) => {          // via: 'ok' (botão Aplicar) ou 'fora' (mousedown fora da janela)
  const p = await prepara(minIdx);
  const t0 = WTeX.textoCompleto(); const a = p.refI();
  WTeX.abrirFormula(p.el, p.mj); await esp(300);
  const ta = document.querySelector('.pop textarea'); ta.value = ta.value.replace('\\\\', '\\\\ % ' + rotulo + '\n'); ta.dispatchEvent(new Event('input'));
  if (via === 'fora') WTeX.elBloco(p.idx - 1).dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true })); else document.querySelector('.pop [data-a=ok]').click();
  await esp(1000);
  const t1 = WTeX.textoCompleto(); const out = { idx: p.idx, antes: a, depois: p.refI(), mudou: t0 !== t1 };
  document.querySelector('#bt-desfaz').click(); await esp(1000); out.desfez_igual = WTeX.textoCompleto() === t0;
  document.querySelector('#bt-refaz').click(); await esp(1000); out.refez_igual = WTeX.textoCompleto() === t1;
  return out;
};
window.desfazerNaoEsvazia = async () => {
  document.querySelector('#cod').value = '';          // guia TeX nunca aberta
  for (let k = 0; k < 30; k++) { document.querySelector('#bt-desfaz').click(); await esp(150); }
  return { blocos_apos_30_desfazer: WTeX.S.doc.blocos.length };
};
