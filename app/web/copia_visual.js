/* WTeX — copiar do modo Visual com o LaTeX das fórmulas: ao selecionar um texto que tem fórmulas ($…$) e copiar (Ctrl+C / Ctrl+X / menu), o que vai para a área de
   transferência é o texto com o código TeX das fórmulas, e não os caracteres soltos do KaTeX ("f(x)=∫01x2dx"). Cada fórmula renderizada carrega o seu TeX em data-tex.
   Dentro de um bloco em edição (campo .rico) quem copia é o rico.js; aqui só vale para a folha em modo leitura. */
(function () {
  'use strict';
  const papel = () => document.getElementById('papel');
  /** o intervalo da seleção, ampliado para não cortar uma fórmula no meio */
  function intervalo(sel) {
    if (!sel || !sel.rangeCount || sel.isCollapsed) return null;
    const r = sel.getRangeAt(0).cloneRange(), p = papel(); if (!p || !p.contains(r.commonAncestorContainer)) return null;
    const mj = n => { const e = n && n.nodeType === 3 ? n.parentElement : n; return e && e.closest ? e.closest('.mj[data-tex]') : null; };
    const a = mj(r.startContainer), b = mj(r.endContainer);
    if (a) r.setStartBefore(a); if (b) r.setEndAfter(b);
    return r;
  }
  /** TeX da seleção (null = não é com a gente: nada selecionado, fora da folha ou dentro de um campo de edição) */
  function latexDaSelecao() {
    const sel = window.getSelection(), r = intervalo(sel); if (!r) return null;
    const ini = r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer;
    if (ini && ini.closest && ini.closest('.rico, textarea, input, [contenteditable="true"]')) return null;
    const frag = r.cloneContents(); if (!frag.querySelector('.mj[data-tex]') && !frag.querySelector('.katex')) return null;          // sem fórmulas: o navegador copia normalmente
    frag.querySelectorAll('.chip-env, .eq-barra, .marg, button').forEach(x => x.remove());          // rótulos e botões da interface não são texto do documento
    frag.querySelectorAll('.mj[data-tex]').forEach(m => { const t = m.getAttribute('data-tex').replace(/\s*\\tag\*?\{[^}]*\}/g, '').trim(); m.replaceWith(document.createTextNode(m.classList.contains('mdisp') ? '\\[' + t + '\\]' : '$' + t + '$')); });
    const tmp = document.createElement('div'); tmp.style.cssText = 'position:fixed;left:-99999px;top:0;width:900px;white-space:pre-wrap'; tmp.appendChild(frag); document.body.appendChild(tmp);
    let txt = ''; try { txt = tmp.innerText; } finally { tmp.remove(); }
    return txt.replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
  }
  function copia(ev, corta) {
    let t = null; try { t = latexDaSelecao(); } catch (e) { t = null; }
    if (t === null || !ev.clipboardData) return;
    ev.preventDefault(); ev.clipboardData.setData('text/plain', t);
    if (corta) { try { /* a folha em leitura não se edita por recorte */ } catch (e) { /* ignora */ } }
  }
  document.addEventListener('copy', ev => copia(ev, false), true);
  document.addEventListener('cut', ev => copia(ev, true), true);
  /* ---- realce da seleção nas fórmulas: o realce nativo do navegador não pinta o KaTeX (fica branco no meio da frase selecionada); aqui a fórmula selecionada ganha o mesmo azul ---- */
  let tSel = 0;
  function marcaSelecao() {
    tSel = 0; const p = papel(); if (!p) return;
    p.querySelectorAll('.mj.sel').forEach(e => e.classList.remove('sel'));
    const s = window.getSelection(); if (!s || !s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0); if (!p.contains(r.commonAncestorContainer)) return;
    const ini = r.startContainer.nodeType === 3 ? r.startContainer.parentElement : r.startContainer; if (ini && ini.closest && ini.closest('.rico, textarea, input')) return;
    p.querySelectorAll('.mj').forEach(m => { try { if (r.intersectsNode(m)) m.classList.add('sel'); } catch (e) { /* nó fora do documento */ } });
  }
  document.addEventListener('selectionchange', () => { if (!tSel) tSel = setTimeout(marcaSelecao, 40); });
  window.TexLatexDaSelecao = latexDaSelecao;
})();
