/* WTeX — prévia dos desenhos TikZ no modo Visual: cada \begin{tikzpicture}…\end{tikzpicture} (também axis, tikzcd…) vira a imagem compilada,
   com o preâmbulo do próprio documento (pacotes, bibliotecas TikZ, estilos, macros e cores). O servidor compila (pdflatex + standalone) e guarda
   o resultado; aqui só se pede uma vez por desenho e se guarda em memória. Clique no desenho → abre o código no TeX. Sem LaTeX ou com erro: mostra o motivo. */
(function (T) {
  'use strict';
  const papel = document.getElementById('papel'); if (!papel) return;
  const cache = new Map();          // chave (código + preâmbulo) -> { ok, src, w } | { ok: false, erro }
  let fila = Promise.resolve(), timer = 0;
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return h + ':' + s.length; };
  const pre = () => { try { return (T.S && T.S.doc && T.S.doc.pre) || ''; } catch (e) { return ''; } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function pinta(el, r) {
    if (!el.isConnected) return;
    if (r.ok) {
      el.classList.add('pronto'); el.classList.remove('erro');
      el.innerHTML = `<img class="tkz-img" src="${r.src}" alt="Desenho TikZ" style="width:${r.w}px;max-width:100%">`;
      el.title = 'Desenho TikZ (prévia compilada). Para editar o código: Modo TeX.';
    } else {
      el.classList.add('erro');
      el.innerHTML = `▦ Desenho (TikZ)<small> — a prévia não compilou: ${esc((r.erro || '').split('\n')[0].slice(0, 120))}</small>`;
      el.title = r.erro || '';
    }
  }
  function pede(el, codigo) {
    const preambulo = pre(), chave = hash(codigo + '\u0001' + preambulo);
    if (cache.has(chave)) { pinta(el, cache.get(chave)); return; }
    el.dataset.chave = chave;
    fila = fila.then(async () => {
      if (!el.isConnected && !document.querySelector('.figtikz[data-chave="' + chave + '"]')) return;          // o desenho saiu da tela enquanto esperava
      let r;
      if (cache.has(chave)) r = cache.get(chave);
      else {
        try {
          const x = await T.post('/api/tikz/bloco', { codigo, pre: preambulo, caminho: T.S.caminho || '', dpi: 192 });
          r = x && x.ok ? { ok: true, src: 'data:image/png;base64,' + x.png, w: Math.round(x.largura * 96 / x.dpi) } : { ok: false, erro: (x && x.erro) || 'erro' };
        } catch (e) { r = { ok: false, erro: e.message }; }
        if (cache.size > 80) cache.delete(cache.keys().next().value);
        cache.set(chave, r);
      }
      document.querySelectorAll('.figtikz[data-chave="' + chave + '"]').forEach(x => pinta(x, r));
    }).catch(() => {});
  }
  function varre() {
    papel.querySelectorAll('.figtikz[data-tkz]:not(.pronto):not(.erro)').forEach(el => {
      if (el.dataset.chave) return;
      let codigo = ''; try { codigo = decodeURIComponent(el.dataset.tkz); } catch (e) { /* ignora */ }
      if (!codigo.trim()) return;
      pede(el, codigo.trim());
    });
  }
  const agenda = () => { clearTimeout(timer); timer = setTimeout(varre, 150); };
  new MutationObserver(agenda).observe(papel, { childList: true, subtree: true });
  agenda();
  T.tikzVisual = { varre, limpa: () => cache.clear() };
})(window.WTeX);
