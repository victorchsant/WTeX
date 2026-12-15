/* WTeX — Área de Transferência: guarda o que você copia dentro do WTeX (Ctrl+C/X em qualquer campo ou na folha, botões "Copiar"), para reaproveitar depois.
   Os itens ficam só neste computador (localStorage). Itens fixados ficam no topo e nunca são apagados sozinhos. A aba Ferramentas > Área de Transferência mostra o histórico. */
(function () {
  'use strict';
  const CHAVE = 'wtex_clip', MAX = 80, MAX_TXT = 20000;
  let itens = [], pausado = false; const ouvintes = new Set();
  try { const s = JSON.parse(localStorage.getItem(CHAVE) || 'null'); if (s && Array.isArray(s.itens)) { itens = s.itens; pausado = !!s.pausado; } } catch (e) { itens = []; }
  const salva = () => { try { localStorage.setItem(CHAVE, JSON.stringify({ itens, pausado })); } catch (e) { /* sem armazenamento */ } ouvintes.forEach(f => { try { f(); } catch (e) { /* ouvinte morto */ } }); };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function poda() {
    const livres = itens.filter(i => !i.fixo);
    if (livres.length > MAX) { const fora = new Set(livres.slice(MAX).map(i => i.id)); itens = itens.filter(i => !fora.has(i.id)); }
  }
  /** guarda um texto copiado (se já existe, sobe para o começo da lista) */
  function adiciona(texto, origem, forca) {
    texto = String(texto == null ? '' : texto); if (!texto.trim() || texto.length > MAX_TXT) return null;
    if (pausado && !forca) return null;
    const j = itens.findIndex(i => i.texto === texto);
    let it;
    if (j >= 0) { it = itens.splice(j, 1)[0]; it.t = Date.now(); it.vezes = (it.vezes || 1) + 1; } else it = { id: uid(), texto, fixo: false, t: Date.now(), origem: origem || 'copiado', vezes: 1 };
    // os fixados ficam na frente; o resto por ordem de uso
    const nPin = itens.filter(i => i.fixo).length; if (it.fixo) itens.unshift(it); else itens.splice(nPin, 0, it);
    poda(); salva(); return it;
  }
  const dado = id => itens.find(i => i.id === id);
  function fixa(id, v) {
    const it = dado(id); if (!it) return; it.fixo = v === undefined ? !it.fixo : !!v;
    itens = itens.filter(i => i !== it); const nPin = itens.filter(i => i.fixo).length;
    if (it.fixo) itens.unshift(it); else itens.splice(nPin, 0, it); salva();
  }
  function move(id, d) {          // reordena entre os fixados (d = -1 sobe, +1 desce)
    const pins = itens.filter(i => i.fixo), k = pins.findIndex(i => i.id === id); if (k < 0 || k + d < 0 || k + d >= pins.length) return;
    [pins[k], pins[k + d]] = [pins[k + d], pins[k]]; itens = pins.concat(itens.filter(i => !i.fixo)); salva();
  }
  const remove = id => { itens = itens.filter(i => i.id !== id); salva(); };
  const limpa = () => { itens = itens.filter(i => i.fixo); salva(); };
  const edita = (id, texto) => { const it = dado(id); if (it && String(texto).trim()) { it.texto = String(texto); salva(); } };

  /* ---- captura: Ctrl+C / Ctrl+X em qualquer lugar da janela ---- */
  const trechoSelecionado = () => {
    try { const l = window.TexLatexDaSelecao && window.TexLatexDaSelecao(); if (l) return l; } catch (e) { /* segue com a seleção normal */ }          // no Visual: o TeX das fórmulas (copia_visual.js)
    const a = document.activeElement;
    if (a && (a.tagName === 'TEXTAREA' || (a.tagName === 'INPUT' && /text|search|^$/i.test(a.type || ''))) && typeof a.selectionStart === 'number' && a.selectionEnd > a.selectionStart) { try { return a.value.slice(a.selectionStart, a.selectionEnd); } catch (e) { /* tipo sem seleção */ } }
    const s = window.getSelection && window.getSelection(); return s ? s.toString() : '';
  };
  const naoGravar = ev => { const el = ev.target && ev.target.closest ? ev.target.closest('input[type=password], [data-sem-clip]') : null; return !!el; };
  ['copy', 'cut'].forEach(tipo => document.addEventListener(tipo, ev => { if (naoGravar(ev)) return; const t = trechoSelecionado(); if (t) adiciona(t, 'copiado'); }, true));
  // botões "Copiar" do próprio WTeX usam a área de transferência do navegador: também entram na lista
  try {
    const cb = navigator.clipboard; if (cb && cb.writeText && !cb.__wtex) {
      const original = cb.writeText.bind(cb);
      cb.writeText = function (t) { try { adiciona(t, 'botão Copiar'); } catch (e) { /* segue */ } return original(t); };
      cb.__wtex = true;
    }
  } catch (e) { /* sem acesso à API */ }

  window.TexClip = {
    lista: () => itens.slice(), adiciona, fixa, move, remove, limpa, edita, dado,
    get pausado() { return pausado; }, pausa(v) { pausado = !!v; salva(); },
    ouve(f) { ouvintes.add(f); return () => ouvintes.delete(f); }
  };
})();
