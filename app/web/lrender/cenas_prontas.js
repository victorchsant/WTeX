/* Editor de Vídeo — cenas Manim prontas: escolher, ajustar os valores e gerar. O vídeo entra na linha do tempo, no cursor,
 * como um clipe de vídeo comum. As cenas estão em lrender/cenas_manim.py. */
(() => {
  'use strict';
  const LR = window.LR;
  const A = () => window.LRapp, E = () => window.E;
  const n = (k, r, v) => ({ k, r, v, t: 'number' }), t = (k, r, v) => ({ k, r, v, t: 'text' });
  const CENAS = [
    { id: 'pitagoras', nome: 'Teorema de Pitágoras', desc: 'Prova visual: os quatro triângulos mudam de lugar e c² vira a² + b².', campos: [n('a', 'Cateto a', 3), n('b', 'Cateto b', 4)] },
    { id: 'linear', nome: 'Transformação linear do plano', desc: 'A matriz deforma a grade, a base e o quadrado unitário; mostra o determinante.', campos: [n('a', 'a', 2), n('b', 'b', 1), n('c', 'c', 0.5), n('d', 'd', 1.5)] },
    { id: 'seno', nome: 'O seno no círculo unitário', desc: 'O ponto gira e a altura dele desenha o gráfico.', campos: [n('voltas', 'Voltas', 1)] },
    { id: 'taylor', nome: 'Polinômios de Taylor do seno', desc: 'P₁, P₃, P₅… se aproximando de sen x.', campos: [n('grau', 'Maior grau', 9)] },
    { id: 'superficie', nome: 'Superfície 3D girando', desc: 'z = f(x, y) com a câmera em volta (demora mais para gerar).', campos: [t('f', 'f(x, y)', 'sin(x)*cos(y)'), n('lim', 'Região: de −L a L', 3), n('giro', 'Segundos girando', 4)] },
    { id: 'revolucao', nome: 'Sólido de revolução', desc: 'A curva y = f(x) gira em torno do eixo x (demora mais para gerar).', campos: [t('f', 'f(x)', '0.1*x*x+0.5'), n('x0', 'x inicial', 0), n('x1', 'x final', 4)] },
  ];
  LR.CENAS_PRONTAS = CENAS;

  function abrir() {
    let d = document.querySelector('#dlg-cenas'); if (d) d.remove();
    d = document.createElement('dialog'); d.id = 'dlg-cenas';
    d.innerHTML = `<h3>Cenas Manim prontas</h3>
      <label>Cena<select id="cn-qual">${CENAS.map((c) => `<option value="${c.id}">${c.nome}</option>`).join('')}</select></label>
      <div class="dica" id="cn-desc"></div><div class="grade2" id="cn-campos"></div>
      <label>Qualidade<select id="cn-fator"><option value="0.667">média (mais rápida)</option><option value="1">a do projeto</option></select></label>
      <div class="dica" id="cn-estado"></div>
      <div class="fila"><button type="button" id="cn-gerar" class="primario">Gerar e inserir</button><button type="button" id="cn-fechar">Fechar</button></div>`;
    document.body.appendChild(d);
    const $ = (s) => d.querySelector(s);
    const campos = () => {
      const c = CENAS.find((o) => o.id === $('#cn-qual').value);
      $('#cn-desc').textContent = c.desc;
      $('#cn-campos').innerHTML = '';
      for (const f of c.campos) {
        const l = document.createElement('label'); l.textContent = f.r;
        const i = document.createElement('input'); i.type = f.t; if (f.t === 'number') i.step = 'any'; i.value = f.v; i.dataset.k = f.k; l.appendChild(i); $('#cn-campos').appendChild(l);
      }
    };
    $('#cn-qual').onchange = campos; campos();
    let rodando = false;
    $('#cn-fechar').onclick = () => d.close();
    $('#cn-gerar').onclick = async () => {
      if (rodando) return;
      rodando = true; $('#cn-gerar').disabled = true;
      const nome = E().nome, onde = Math.round(E().t * 100) / 100, params = {};
      d.querySelectorAll('[data-k]').forEach((i) => { params[i.dataset.k] = i.value; });
      const titulo = CENAS.find((o) => o.id === $('#cn-qual').value).nome;
      try {
        const { id } = await A().api('/api/lr/cena', { nome, cena: $('#cn-qual').value, params, fator: +$('#cn-fator').value });
        const t0 = Date.now();
        let j;
        do {
          await new Promise((ok) => setTimeout(ok, 1500));
          j = await A().api('/api/lr/render/estado?id=' + id);
          $('#cn-estado').textContent = `Gerando com o Manim… ${Math.round((Date.now() - t0) / 1000)} s`;
        } while (j.estado === 'rodando');
        if (j.estado !== 'pronto') throw new Error('O Manim não conseguiu gerar a cena:\n' + j.log.slice(-6).join('\n'));
        if (E().nome !== nome) { $('#cn-estado').textContent = `Pronto: o vídeo está na mídia do projeto ${nome}.`; return; }
        await inserir(j.arquivo, onde);
        $('#cn-estado').textContent = `“${titulo}” inserida em ${A().fmt(onde)}.`;
      } catch (e) {
        $('#cn-estado').textContent = e.message;
      } finally { rodando = false; $('#cn-gerar').disabled = false; }
    };
    d.showModal();
  }

  async function inserir(arq, ini) {
    const v = document.createElement('video'); v.preload = 'metadata'; v.src = A().urlP(arq);
    await new Promise((ok, erro) => { v.onloadedmetadata = ok; v.onerror = () => erro(new Error('Não consegui abrir o vídeo gerado.')); });
    const p = E().proj, trilha = p.trilhas.filter((t) => t.tipo === 'video').pop().id;
    const c = LR.novoClipe('video', trilha, ini, { arq });
    c.dur = c.total = Math.round(v.duration * 100) / 100; c.nat = [v.videoWidth, v.videoHeight];
    c.escala = Math.round(p.largura / v.videoWidth * 1000) / 1000;          // ocupa o quadro inteiro
    A().inserir(c);
  }

  const onde = document.querySelector('#b-importar') || [...document.querySelectorAll('button')].find((b) => /Importar mídia/.test(b.textContent));
  if (onde) {
    const b = document.createElement('button'); b.type = 'button'; b.id = 'b-cenas'; b.textContent = '🎬 Cenas Manim…'; b.title = 'Animações matemáticas prontas, feitas com o Manim';
    b.onclick = abrir; onde.insertAdjacentElement('afterend', b);
  }
})();
