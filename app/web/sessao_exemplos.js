/* WTeX — sessão GLOBAL de exemplos e modelos (menu ☰): abre de uma vez exemplos de cada modo para testes e apresentações.
   Documento: artigo, beamers, testes do Conferir e das Ferramentas. Gráfico: desenho, funções, 3D, TikZ, Python/pygame e cenas de simulação.
   Animação: beamer de exemplo e projeto "Exemplo" do LRender. Biblioteca: sessão "Exemplos e testes" do TexAnalyst.
   "Restaurar exemplos" copia de volta os originais (exemplos_originais\). Nada aqui mexe nos arquivos do usuário. */
(function (T) {
  'use strict';
  const nomeDe = c => String(c || '').split(/[\\/]/).filter(Boolean).pop() || '';
  const espera = ms => new Promise(r => setTimeout(r, ms));
  let rodando = false;

  async function abre() {
    if (rodando) return; rodando = true;
    try {
      const s = await T.api('/api/sessao_exemplos');
      if (!s.ok) { T.aviso('Não consegui montar a sessão de exemplos: ' + (s.erro || ''), 5000); return; }
      T.aviso('Abrindo a sessão de exemplos…', 3000);
      /* Gráfico: os arquivos de exemplo entram nas guias do formato */
      if (s.grafico.length && T.formatoAbre) { await T.formato('grafico'); for (const c of s.grafico) { await T.formatoAbre('grafico', c); await espera(60); } }
      /* Animação: beamer de exemplo (Apresentação) e o projeto Exemplo (LRender) */
      if (s.animacao.length && T.formatoAbre) { await T.formato('animacao'); for (const c of s.animacao) await T.formatoAbre('animacao', c); }
      /* Biblioteca: liga o TexAnalyst, que já abre na sessão "Exemplos e testes" */
      await T.formato('biblioteca'); await espera(400);
      /* Documento: abre os exemplos em guias e deixa o primeiro (artigo) à vista */
      await T.formato('documento');
      for (const c of s.documentos.slice(1)) if (T.abrirCaminho) await T.abrirCaminho(c, false, true);
      if (s.documentos[0] && T.abrirCaminho) await T.abrirCaminho(s.documentos[0], true, true);
      T.aviso('Sessão de exemplos aberta: ' + s.documentos.length + ' documentos, ' + s.grafico.length + ' arquivos de Gráfico, Animação e Biblioteca (use os botões no alto para passear).', 7000);
    } catch (e) { T.aviso('Sessão de exemplos: ' + e.message, 5000); }
    finally { rodando = false; }
  }

  async function restaura() {
    if (!confirm('Restaurar os exemplos?\n\nOs arquivos de exemplo (pastas exemplos e biblioteca\\Exemplos e testes) voltam ao original: o que você editou neles será sobrescrito. O projeto “Exemplo” do Editor de Vídeo é refeito (o anterior fica guardado ao lado).')) return;
    const r = await T.api('/api/sessao_exemplos/restaurar');
    if (!r.ok) { T.aviso('Não consegui restaurar: ' + (r.erro || ''), 5000); return; }
    T.aviso('Exemplos restaurados: ' + r.arquivos + ' arquivos' + (r.projeto_lr ? ' e o projeto Exemplo do Editor de Vídeo' : '') + '. Reabra a sessão para ver.', 6000);
  }
  T.sessaoExemplos = { abre, restaura, nomeDe };
})(window.WTeX);
