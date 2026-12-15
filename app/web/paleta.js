/* WTeX — paleta de cores flutuante (destaque de trechos). TexPaleta.abre(x, y, { grupos: [{ titulo, cores: [{ nome, css, valor }], escolhe(valor) }], rodape: [{ texto, desativado, acao }] })
   Os cliques não tiram o cursor/seleção do campo (mousedown é cancelado); fecha ao escolher, ao clicar fora ou com Esc. */
(function (G) {
  'use strict';
  let pal = null;
  const fecha = () => { if (pal) { pal.remove(); pal = null; } document.removeEventListener('pointerdown', fora, true); document.removeEventListener('keydown', tecla, true); };
  const fora = ev => { if (pal && !pal.contains(ev.target)) fecha(); };
  const tecla = ev => { if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); fecha(); } };
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  function abre(x, y, cfg) {
    fecha();
    pal = document.createElement('div'); pal.className = 'pal-dest';
    pal.innerHTML = cfg.grupos.map((g, gi) => `<div class="pal-t">${esc(g.titulo)}</div><div class="pal-linha">${g.cores.map((c, ci) => `<button type="button" class="pal-c" data-g="${gi}" data-c="${ci}" title="${esc(c.nome)}" aria-label="${esc(c.nome)}" style="background:${esc(c.css)}"></button>`).join('')}</div>${g.outra ? `<label class="pal-outra" title="Escolher qualquer cor"><input type="color" data-og="${gi}" value="${esc(g.outra.valor)}"><span>${esc(g.outra.rotulo || 'Outra cor…')}</span></label>` : ''}`).join('')
      + (cfg.rodape && cfg.rodape.length ? '<div class="pal-sep"></div>' + cfg.rodape.map((r, k) => `<button type="button" class="pal-bt" data-r="${k}" ${r.desativado ? 'disabled' : ''}>${esc(r.texto)}</button>`).join('') : '');
    document.body.appendChild(pal);
    pal.style.left = Math.max(4, Math.min(x, innerWidth - pal.offsetWidth - 8)) + 'px'; pal.style.top = Math.max(4, Math.min(y, innerHeight - pal.offsetHeight - 8)) + 'px';
    pal.addEventListener('mousedown', ev => ev.preventDefault());
    pal.addEventListener('change', ev => { const i = ev.target.closest('input[data-og]'); if (!i) return; const g = cfg.grupos[+i.dataset.og]; fecha(); g.outra.escolhe(i.value); });          // cor livre: aplica ao confirmar
    pal.addEventListener('click', ev => {
      const c = ev.target.closest('.pal-c'), r = ev.target.closest('.pal-bt');
      if (c) { const g = cfg.grupos[+c.dataset.g], cor = g.cores[+c.dataset.c]; fecha(); g.escolhe(cor.valor); }
      else if (r && !r.disabled) { const it = cfg.rodape[+r.dataset.r]; fecha(); it.acao(); }
    });
    document.addEventListener('pointerdown', fora, true); document.addEventListener('keydown', tecla, true);
  }
  G.TexPaleta = { abre, fecha };
})(typeof window !== 'undefined' ? window : globalThis);
