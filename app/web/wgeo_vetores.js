/* WTeX — Wgeometry, Simulação: vetores ligados às propriedades dos corpos.
   No editor: velocidade inicial (vx, vy, vz) e força aplicada (fx, fy) são setas que se arrastam; a rotação inicial (ω) é uma seta curva;
   a aceleração é consequência das forças, por isso é só mostrada. No programa gerado: as mesmas setas ao vivo e um painel do corpo clicado.
   Aqui ficam as contas, o desenho, as alças e o trecho em Python; quem usa é wgeo_scene.js. */
(function (T) {
  'use strict';
  const r3 = v => Math.round(v * 1000) / 1000;
  /** quantos metros de seta vale 1 unidade de cada grandeza (com o tamanho em 1×) */
  const K = { v: 1 / 3, f: 1 / 20, a: 1 / 10 };
  const COR = { v: '#2e7d32', f: '#e65100', a: '#ad1457', w: '#6a1b9a' };
  const NOMES = { v: 'velocidade', f: 'força', a: 'aceleração', w: 'rotação ω' };
  const PADRAO = { v: true, f: true, a: false, w: true, comp: false, val: true, esc: 1 };
  const opcoes = E => Object.assign({}, PADRAO, E.vet || {});
  const podeGirar = (E, o) => E.dim === 2 && o.forma === 'bloco' && !o.fixa;          // só os blocos 2D giram na simulação
  const modulo = v => Math.hypot(v[0], v[1], v[2] || 0);
  const anguloDe = (x, y) => r3(Math.atan2(y, x) * 180 / Math.PI);

  /** aceleração no instante inicial: as mesmas forças do programa (sem contatos com chão, obstáculos e outros corpos) */
  function aceleracoes(E, pontoLig) {
    const um = t => E.objs.find(o => o.tipo === t), massas = E.objs.filter(o => o.tipo === 'massa');
    const g = um('gravidade'), ar = um('ar'), ce = um('campoe'), cb = um('campob');
    const ang = g ? (g.az || 0) * Math.PI / 180 : 0, ele = g ? (E.dim === 3 ? (g.el || 0) : 0) * Math.PI / 180 : 0;
    const G = g ? [g.g * Math.cos(ele) * Math.cos(ang), E.dim === 2 ? g.g * Math.sin(ang) : g.g * Math.cos(ele) * Math.sin(ang), g.g * Math.sin(ele)] : [0, 0, 0];
    const F = new Map(massas.map(o => [o.id, [0, 0, 0]]));
    massas.forEach(o => {
      if (o.fixa) return;
      const f = F.get(o.id), v = [o.vx || 0, o.vy || 0, o.vz || 0], q = +o.q || 0, b = ar ? +ar.b || 0 : 0, m = +o.m || 1;
      for (let k = 0; k < 3; k++) f[k] += m * G[k] - b * v[k];
      f[0] += (+o.fx || 0) + (ce ? q * (ce.ex || 0) : 0); f[1] += (+o.fy || 0) + (ce ? q * (ce.ey || 0) : 0); f[2] += (+o.fz || 0) + (ce ? q * (ce.ez || 0) : 0);
      if (cb) { f[0] += q * (v[1] * (cb.bz || 0) - v[2] * (cb.by || 0)); f[1] += q * (v[2] * (cb.bx || 0) - v[0] * (cb.bz || 0)); f[2] += q * (v[0] * (cb.by || 0) - v[1] * (cb.bx || 0)); }
    });
    const ke = ce ? +ce.ke || 0 : 50;
    for (let i = 0; i < massas.length; i++) for (let j = i + 1; j < massas.length; j++) {
      const a = massas[i], b = massas[j], qa = +a.q || 0, qb = +b.q || 0; if (!qa || !qb) continue;
      const d = [a.x - b.x, a.y - b.y, a.z - b.z], r2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 + 0.02, r = Math.sqrt(r2), k = ke * qa * qb / r2;
      for (let c = 0; c < 3; c++) { F.get(a.id)[c] += k * d[c] / r; F.get(b.id)[c] -= k * d[c] / r; }
    }
    E.objs.filter(o => o.tipo === 'lig').forEach(l => {
      const A = massas.find(o => o.id === l.a), B = massas.find(o => o.id === l.b); if (!A || !B) return;
      const pa = pontoLig(A, l.la), pb = pontoLig(B, l.lb), d = [pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]], L = Math.hypot(...d) || 1e-9, u = d.map(x => x / L);
      if (l.modo === 'corda' && L <= l.l0) return;
      const vr = [(B.vx || 0) - (A.vx || 0), (B.vy || 0) - (A.vy || 0), (B.vz || 0) - (A.vz || 0)].reduce((s, x, c) => s + x * u[c], 0), f = l.k * (L - l.l0) + l.c * vr;
      for (let c = 0; c < 3; c++) { F.get(A.id)[c] += f * u[c]; F.get(B.id)[c] -= f * u[c]; }
    });
    return new Map(massas.map(o => [o.id, o.fixa ? [0, 0, 0] : F.get(o.id).map(x => x / (+o.m || 1))]));
  }

  /** seta com cabeça (coordenadas de tela) e rótulo opcional */
  function seta(ctx, a, b, cor, rotulo, tracejada) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 2) return;
    const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L, c = Math.min(10, L * 0.45);
    ctx.save(); ctx.strokeStyle = ctx.fillStyle = cor; ctx.lineWidth = tracejada ? 1.4 : 2.4; ctx.lineCap = 'round'; ctx.setLineDash(tracejada ? [5, 4] : []);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0] - ux * c * 0.7, b[1] - uy * c * 0.7); ctx.stroke(); ctx.setLineDash([]);
    ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - ux * c - uy * c * 0.55, b[1] - uy * c + ux * c * 0.55); ctx.lineTo(b[0] - ux * c + uy * c * 0.55, b[1] - uy * c - ux * c * 0.55); ctx.closePath(); ctx.fill();
    if (rotulo) {
      ctx.font = '600 11px "Segoe UI", system-ui, sans-serif'; ctx.textBaseline = 'middle'; ctx.textAlign = ux < -0.3 ? 'right' : ux > 0.3 ? 'left' : 'center';
      const x = b[0] + ux * 8, y = b[1] + uy * 10; ctx.lineWidth = 3.5; ctx.strokeStyle = '#ffffffe0'; ctx.lineJoin = 'round'; ctx.strokeText(rotulo, x, y); ctx.fillText(rotulo, x, y);
    }
    ctx.restore();
  }
  const VAR = { v: ['vx', 'vy', 'vz'], f: ['fx', 'fy', 'fz'] };
  const vetorDe = (o, g) => VAR[g].map(k => +o[k] || 0);
  const pontaDe = (E, o, g, vec) => { const k = K[g] * opcoes(E).esc; return [o.x + vec[0] * k, o.y + vec[1] * k, o.z + (vec[2] || 0) * k]; };

  /** raio (em pixels) do arco da rotação, por fora do corpo */
  const raioGiroPx = (o, esc) => Math.hypot(o.w || 0.4, o.h || 0.4) / 2 * esc + 12;
  const GRAUS_POR_W = 30;          // 1 rad/s desenha 30° de arco; a alça vai de −6 a +6 rad/s (valores maiores: pelo campo)
  const varreduraW = w => { const g = Math.max(-300, Math.min(300, w * GRAUS_POR_W)); return g; };
  function arcoGiro(ctx, centro, r, w, rotulo) {
    const a0 = -Math.PI / 2, a1 = a0 - varreduraW(w) * Math.PI / 180;          // na tela o y cresce para baixo: anti-horário = ângulo menor
    if (Math.abs(w) < 0.02) return;
    ctx.save(); ctx.strokeStyle = ctx.fillStyle = COR.w; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.arc(centro[0], centro[1], r, a0, a1, w > 0); ctx.stroke();
    const px = centro[0] + r * Math.cos(a1), py = centro[1] + r * Math.sin(a1), s = w > 0 ? -1 : 1, tx = -Math.sin(a1) * s, ty = Math.cos(a1) * s;
    ctx.beginPath(); ctx.moveTo(px + tx * 8, py + ty * 8); ctx.lineTo(px - ty * 5, py + tx * 5); ctx.lineTo(px + ty * 5, py - tx * 5); ctx.closePath(); ctx.fill();
    if (rotulo) { ctx.font = '600 11px "Segoe UI", system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3.5; ctx.strokeStyle = '#ffffffe0'; ctx.textBaseline = 'middle'; ctx.strokeText(rotulo, centro[0], centro[1] + r + 10); ctx.fillText(rotulo, centro[0], centro[1] + r + 10); }
    ctx.restore();
  }

  /** todas as setas da cena, por cima dos corpos */
  function desenha(ctx, E, sel, tela, esc, pontoLig) {
    const op = opcoes(E), acel = op.a ? aceleracoes(E, pontoLig) : null;
    E.objs.filter(o => o.tipo === 'massa' && !o.fixa).forEach(o => {
      const c = tela(o.x, o.y, o.z), dest = o.id === sel;
      const uma = (g, vec, nome, uni) => {
        if (modulo(vec) < 1e-6) return;
        const p = tela(...pontaDe(E, o, g, vec)); seta(ctx, c, p, COR[g], op.val || dest ? `${nome} ${r3(+modulo(vec).toFixed(2))} ${uni}` : '');
      };
      if (op.v) {
        const v = vetorDe(o, 'v'); uma('v', v, 'v', 'm/s');
        // com uma componente zero, a outra é o próprio vetor: não se desenha
        if (op.comp && Math.abs(v[0]) > 1e-6 && Math.abs(v[1]) > 1e-6) { seta(ctx, c, tela(...pontaDe(E, o, 'v', [v[0], 0, 0])), COR.v, dest ? 'vx ' + r3(v[0]) : '', true); seta(ctx, c, tela(...pontaDe(E, o, 'v', [0, v[1], 0])), COR.v, dest ? 'vy ' + r3(v[1]) : '', true); }
      }
      if (op.f) uma('f', vetorDe(o, 'f'), 'F', 'N');
      if (acel) uma('a', acel.get(o.id), 'a₀', 'm/s²');
      if (op.w && podeGirar(E, o)) arcoGiro(ctx, c, raioGiroPx(o, esc), +o.w0 || 0, op.val || dest ? `ω ${r3(+o.w0 || 0)} rad/s` : '');
    });
  }

  /** alças das setas do corpo selecionado; com a grandeza zerada aparece um botão redondo para puxar a seta */
  function alcas(E, o, esc) {
    if (!o || o.tipo !== 'massa' || o.fixa) return [];
    const op = opcoes(E), out = [], raio = o.forma === 'bloco' ? Math.hypot(o.w, o.h) / 2 : o.r;
    ['v', 'f'].forEach(g => {
      if (!op[g]) return;
      const vec = vetorDe(o, g), zero = modulo(vec) * K[g] * op.esc * esc < 14, d = raio + 26 / esc;
      const toco = [o.x + d * 0.87, o.y + d * (g === 'v' ? 0.5 : -0.5), o.z];
      out.push({ k: 'vet', g, p: zero ? toco : pontaDe(E, o, g, vec), toco: zero });
    });
    if (op.w && podeGirar(E, o)) {
      const rp = raioGiroPx(o, esc) / esc, a = (90 + varreduraW(+o.w0 || 0)) * Math.PI / 180;
      out.push({ k: 'giro', p: [o.x + rp * Math.cos(a), o.y + rp * Math.sin(a), o.z] });
    }
    return out;
  }
  function desenhaAlca(ctx, a, s) {
    const cor = a.k === 'giro' ? COR.w : COR[a.g];
    ctx.save(); ctx.lineWidth = 2; ctx.strokeStyle = cor; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(s[0], s[1], a.toco ? 8 : 5.5, 0, 7); ctx.fill(); ctx.stroke();
    if (a.toco || a.k === 'giro') { ctx.fillStyle = cor; ctx.font = 'bold 10px "Segoe UI", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(a.k === 'giro' ? 'ω' : a.g === 'v' ? 'v' : 'F', s[0], s[1] + 0.5); }
    ctx.restore();
  }
  /** arrastar uma alça muda a propriedade do corpo. m = ponto do mundo sob o mouse; shift = ângulos de 15 em 15° / valores inteiros */
  function aplica(E, a, o, m, shift, esc) {
    const op = opcoes(E), dx = m[0] - o.x, dy = m[1] - o.y;
    if (a.k === 'giro') {
      let g = Math.atan2(dy, dx) * 180 / Math.PI - 90; g = ((g + 540) % 360) - 180;
      let w = g / GRAUS_POR_W; w = shift ? Math.round(w) : Math.round(w * 10) / 10; o.w0 = Math.abs(w) < 0.15 ? 0 : w; return;
    }
    let x = dx, y = dy;
    if (Math.hypot(x, y) * esc < 10) { x = 0; y = 0; }
    else if (shift) { const L = Math.hypot(x, y), an = Math.round(Math.atan2(y, x) / (Math.PI / 12)) * Math.PI / 12; x = L * Math.cos(an); y = L * Math.sin(an); }
    const k = K[a.g] * op.esc, casas = a.g === 'v' ? 20 : 2;          // passos de 0,05 m/s e 0,5 N
    o[VAR[a.g][0]] = r3(Math.round(x / k * casas) / casas); o[VAR[a.g][1]] = r3(Math.round(y / k * casas) / casas);
  }
  /** campos "módulo" e "ângulo" ligados às componentes */
  function polar(o, g) { const v = vetorDe(o, g); return { mod: r3(Math.hypot(v[0], v[1])), ang: Math.hypot(v[0], v[1]) < 1e-9 ? 0 : anguloDe(v[0], v[1]) }; }
  function dePolar(o, g, mod, ang) { const a = ang * Math.PI / 180; o[VAR[g][0]] = r3(mod * Math.cos(a)); o[VAR[g][1]] = r3(mod * Math.sin(a)); }

  /* ------------------------------------------------------------------ trecho Python do programa gerado */
  /** linhas de "controles" do programa: viram as chaves e o deslizante do menu lateral */
  function controlesPy(E) {
    const op = opcoes(E), n = b => (b ? 1 : 0);
    return ['', '# ---- vetores desenhados sobre os corpos (chaves do menu; teclas V, A, F, W e C) ----',
      `MOSTRA_V = ${n(op.v)}   # @liga "Vetor velocidade"`, `MOSTRA_A = ${n(op.a)}   # @liga "Vetor aceleração"`, `MOSTRA_F = ${n(op.f)}   # @liga "Força resultante"`,
      `MOSTRA_W = ${n(op.w)}   # @liga "Rotação (blocos)"`, `MOSTRA_COMP = ${n(op.comp)}   # @liga "Componentes x e y"`, `ESCALA_VETOR = ${r3(op.esc)}   # @param 0.2 3 "Tamanho das setas"`];
  }
  const NUCLEO_PY = `
COR_V, COR_A, COR_F, COR_W = (46, 125, 50), (173, 20, 87), (230, 81, 0), (106, 27, 154)   # @fixo
fonte_p = None
escolhido = None   # corpo clicado: mostra o painel com as grandezas dele


def seta(a, b, cor, rotulo="", fina=False):
    """seta de a até b (pixels da tela) com rótulo opcional"""
    global fonte_p
    L = math.hypot(b[0] - a[0], b[1] - a[1])
    if L < 3:
        return
    L2 = min(L, 220.0)   # setas enormes (um choque, por exemplo) são encurtadas no desenho
    ux, uy = (b[0] - a[0]) / L, (b[1] - a[1]) / L
    fim = (a[0] + ux * L2, a[1] + uy * L2)
    c = min(11.0, L2 * 0.45)
    pygame.draw.line(tela, cor, a, (fim[0] - ux * c * 0.7, fim[1] - uy * c * 0.7), 1 if fina else 3)
    pygame.draw.polygon(tela, cor, [fim, (fim[0] - ux * c - uy * c * 0.55, fim[1] - uy * c + ux * c * 0.55), (fim[0] - ux * c + uy * c * 0.55, fim[1] - uy * c - ux * c * 0.55)])
    if rotulo:
        fonte_p = fonte_p or pygame.font.SysFont("segoeui,arial", 13, bold=True)
        t = fonte_p.render(rotulo, True, cor)
        tela.blit(t, (fim[0] + ux * 8 - (t.get_width() if ux < -0.3 else 0 if ux > 0.3 else t.get_width() / 2), fim[1] + uy * 10 - t.get_height() / 2))


def arco_giro(centro, r, w, cor, rotulo=""):
    """seta curva da velocidade angular: o sentido da seta é o sentido do giro; o tamanho do arco cresce com |w|"""
    if abs(w) < 0.05:
        return
    varre = max(-300.0, min(300.0, w * 30.0))
    pts = [(centro[0] + r * math.cos(math.radians(90 + varre * i / 24.0)), centro[1] - r * math.sin(math.radians(90 + varre * i / 24.0))) for i in range(25)]
    pygame.draw.lines(tela, cor, False, pts, 3)
    ux, uy = pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1]
    n = math.hypot(ux, uy) or 1.0
    ux, uy = ux / n, uy / n
    x, y = pts[-1]
    pygame.draw.polygon(tela, cor, [(x + ux * 9, y + uy * 9), (x - uy * 5.5, y + ux * 5.5), (x + uy * 5.5, y - ux * 5.5)])
    if rotulo:
        seta_texto = pygame.font.SysFont("segoeui,arial", 13, bold=True).render(rotulo, True, cor)
        tela.blit(seta_texto, (centro[0] - seta_texto.get_width() / 2, centro[1] - r - 20))


def grandezas(i):
    """velocidade, aceleração (medida na própria simulação, com contatos e ligações) e força resultante do corpo i"""
    v, a, m = est[i]["v"], est[i]["ac"], V(CORPOS[i]["m"])
    return v, a, [m * x for x in a], m


def desenha_vetores():
    for i, (e, c) in enumerate(zip(est, CORPOS)):
        if c["fixa"]:
            continue
        v, a, f, m = grandezas(i)
        base = para_tela(e["p"])[:2]
        destaque = i == escolhido
        for liga, vec, k, cor, nome, uni in ((MOSTRA_V, v, 1 / 3.0, COR_V, "v", "m/s"), (MOSTRA_A, a, 1 / 10.0, COR_A, "a", "m/s²"), (MOSTRA_F, f, 1 / 20.0, COR_F, "F", "N")):
            mod = math.sqrt(sum(x * x for x in vec))
            if not liga or mod < 0.05:
                continue
            ponta = para_tela([e["p"][j] + vec[j] * k * ESCALA_VETOR for j in range(3)])[:2]
            seta(base, ponta, cor, "%s %.1f %s" % (nome, mod, uni) if destaque else nome)
            if MOSTRA_COMP and destaque:
                for eixo, letra in ((0, "x"), (EIXO, "y" if DIM == 2 else "z")):
                    if abs(vec[eixo]) < 0.05 or abs(vec[eixo]) > mod * 0.999:   # nula, ou igual ao próprio vetor
                        continue
                    comp = [0.0, 0.0, 0.0]
                    comp[eixo] = vec[eixo]
                    seta(base, para_tela([e["p"][j] + comp[j] * k * ESCALA_VETOR for j in range(3)])[:2], cor, "%s%s %.1f" % (nome, letra, vec[eixo]), True)
        if MOSTRA_W and DIM == 2 and c["forma"] == "bloco":
            arco_giro(base, math.hypot(c["w"], c["h"]) / 2 * ESCALA * zoom + 12, e["w"], COR_W, "ω %.1f rad/s" % e["w"] if destaque else "")
    if escolhido is not None:
        painel_do_corpo(escolhido)


def painel_do_corpo(i):
    """liga as setas aos números: as mesmas cores, o módulo e a direção de cada uma"""
    e, c = est[i], CORPOS[i]
    x, y = para_tela(e["p"])[:2]
    pygame.draw.circle(tela, (255, 138, 0), (int(x), int(y)), max(14, int(c["r"] * ESCALA * zoom) + 8), 2)
    v, a, f, m = grandezas(i)

    def direcao(u):
        return "  (%.0f°)" % math.degrees(math.atan2(u[1], u[0])) if DIM == 2 and math.hypot(u[0], u[1]) > 0.05 else ""

    linhas = [(c["nome"] + "   massa %.2f kg" % m, (30, 30, 36)),
              ("posição  x %.2f  %s %.2f m" % (e["p"][0], "y" if DIM == 2 else "z", e["p"][EIXO]), (70, 70, 78)),
              ("v  %.2f m/s%s" % (math.sqrt(sum(q * q for q in v)), direcao(v)), COR_V),
              ("a  %.2f m/s²%s" % (math.sqrt(sum(q * q for q in a)), direcao(a)), COR_A),
              ("F  %.2f N%s" % (math.sqrt(sum(q * q for q in f)), direcao(f)), COR_F)]
    if DIM == 2 and c["forma"] == "bloco":
        linhas.append(("ω  %.2f rad/s   ângulo %.0f°" % (e["w"], math.degrees(e["a"]) % 360), COR_W))
    linhas.append(("energia cinética %.2f J" % (0.5 * m * sum(q * q for q in v) + (0.5 * m * (c["w"] ** 2 + c["h"] ** 2) / 12.0 * e["w"] ** 2 if DIM == 2 and c["forma"] == "bloco" else 0)), (70, 70, 78)))
    textos = [fonte.render(t, True, cor) for t, cor in linhas]
    larg = max(t.get_width() for t in textos) + 20
    caixa = pygame.Rect(LARGURA - larg - 10, 10, larg, 22 * len(textos) + 12)
    pygame.draw.rect(tela, (255, 255, 255), caixa, border_radius=8)
    pygame.draw.rect(tela, (150, 158, 175), caixa, 1, border_radius=8)
    for k, t in enumerate(textos):
        tela.blit(t, (caixa.x + 10, caixa.y + 8 + 22 * k))
`;
  T.wvet = { K, COR, NOMES, PADRAO, opcoes, podeGirar, aceleracoes, desenha, alcas, desenhaAlca, aplica, polar, dePolar, seta, controlesPy, NUCLEO_PY };
})(window.WTeX);
