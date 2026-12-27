// Editor dos desafios da comunidade + regras do criador durante o jogo.
(() => {
  const el = (t, txt = '', cls = '') => { const e = document.createElement(t); e.textContent = txt; e.className = cls; return e; };
  const btn = (txt, fn, cls = '') => { const b = el('button', txt, cls); b.type = 'button'; b.onclick = fn; return b; };
  const P = (x, y) => ({ x, y });
  const novo = () => ({ a: [P(-100, 0), P(60, -120), P(60, 120)], d: [P(505, 0), P(180, -70), P(180, 70)], b: P(-79, 0), own: 0, desenhos: [], ideias: [],
    regras: { mov: 3, passes: 4, min: 0, etapas: 4, vidas: 3, linha: -550 } });
  const AZUIS = { 'Losango': [[505, 0], [150, -60], [300, 60]], 'Pressão alta': [[505, 0], [-40, -60], [60, 60]], 'Fechado na área': [[505, 0], [390, -55], [390, 55]] };
  let S = novo(), tool = 'mover', hist = [], ideia = false;

  // Azul com destinos: a IA escolhe o que fica mais perto do caminho da bola; se a bola passa colada, intercepta.
  window.azulDoCriador = (p, i, padrao, caminho) => {
    if (!p.ops?.length || !caminho?.length) return padrao;
    const perto = q => Math.min(...caminho.map(c => dist(q, c)));
    return perto(p) < 60 ? padrao : p.ops.reduce((m, q) => perto(q) < perto(m) ? q : m);
  };

  function traco(c, f, ox, oy) {
    const p = f.p.map(([x, y]) => [ox + x, oy + y]), [a, z] = [p[0], p.at(-1)];
    c.strokeStyle = c.fillStyle = f.c; c.lineWidth = 4; c.beginPath();
    if (f.t === 'circulo') c.arc(a[0], a[1], Math.hypot(z[0] - a[0], z[1] - a[1]), 0, 7);
    else p.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
    c.stroke();
    if (f.t === 'seta') { const g = Math.atan2(z[1] - a[1], z[0] - a[0]); c.beginPath(); c.moveTo(...z); for (const d of [-.5, .5]) c.lineTo(z[0] - 16 * Math.cos(g + d), z[1] - 16 * Math.sin(g + d)); c.fill(); }
  }
  function extras(c, s, ox, oy, comIdeia) {
    s.desenhos?.forEach(f => traco(c, f, ox, oy));
    s.a.forEach(p => { if (p.go) traco(c, { t: 'seta', c: '#ff8a8a', p: [[p.x, p.y], [p.go.x, p.go.y]] }, ox, oy); });
    const { b } = s;
    if (s.own == null && Math.hypot(b.vx || 0, b.vy || 0) > .5) traco(c, { t: 'seta', c: '#fff', p: [[b.x, b.y], [b.x + b.vx * 30, b.y + b.vy * 30]] }, ox, oy);
    if (comIdeia) s.ideias?.forEach((p, i) => { c.setLineDash([10, 8]); traco(c, { t: 'seta', c: '#4cff7a', p }, ox, oy); c.setLineDash([]); c.font = 'bold 18px Arial'; c.fillText(i + 1, ox + p[0][0], oy + p[0][1] - 18); });
    const L = s.regras?.linha;
    if (L > -550) { c.setLineDash([6, 6]); c.strokeStyle = '#ff9f43'; c.lineWidth = 3; c.beginPath(); c.moveTo(ox + L, oy - 240); c.lineTo(ox + L, oy + 240); c.stroke(); c.setLineDash([]); }
  }

  // Regras no jogo.
  const desenhar = draw;
  draw = function (f) {
    desenhar(f); if (!s?.regras) return;
    x.save(); x.translate(600 + fieldPanX, 270 + fieldPanY); x.scale(fieldZoom, fieldZoom); extras(x, s, 0, 0, ideia); x.restore();
  };
  const jogar = $('go').onclick;
  $('go').onclick = e => {
    const r = s?.regras;
    if (r && !busy && o.k) {
      const total = passes + (o.k.t === 'passe') + (o.f?.t === 'passe'), chuta = o.k.t === 'chute' || (o.f && o.f.t !== 'passe');
      if (total > r.passes) return say(`Limite de ${r.passes} passes neste desafio.`);
      if (chuta && total < r.min) return say(`Faça pelo menos ${r.min} passes antes de chutar.`);
      if (!chuta && lance >= r.etapas) return say(`Última etapa (${r.etapas}): tem que chutar.`);
    }
    return jogar.call($('go'), e);
  };
  const fim = end;
  end = function (res, ordem) {
    const linha = s?.regras?.linha;
    if (linha > -550 && res.ev.kicks?.some(k => k.kind === 'chute' && k.playerX < linha)) {
      s = res.s; lives = Math.max(0, lives - 1); popup('Chute de antes da linha laranja não vale.'); return true;
    }
    return fim(res, ordem);
  };
  for (const id of ['retry', 'again']) {
    const antes = $(id).onclick;
    $(id).onclick = e => { const zerou = id === 'again' || !lives; antes.call($(id), e); if (s?.regras && zerou) { lives = s.regras.vidas; draw(); } };
  }
  const dica = btn('💡 Ideia do criador', () => { ideia = !ideia; draw(); });
  $('msg').after(dica); dica.hidden = true;
  setInterval(() => { dica.hidden = !s?.regras || !s.ideias?.length || document.body.classList.contains('casa'); }, 500);

  window.editorDesafio = ({ box, show, play }) => {
    const tela = box.parentElement, canvas = el('canvas'); canvas.width = 1200; canvas.height = 540;
    const c = canvas.getContext('2d'), status = el('small'), nome = el('input'), barra = el('div', '', 'barra'), regras = el('div', '', 'barra');
    nome.placeholder = 'Nome do desafio'; nome.maxLength = 40; nome.value = S.titulo || ''; nome.oninput = () => S.titulo = nome.value;
    tela.classList.add('editando'); document.body.style.minHeight = '960px';
    const sair = () => { tela.classList.remove('editando'); document.body.style.minHeight = ''; };
    const guardar = () => { hist.push(JSON.stringify(S)); if (hist.length > 50) hist.shift(); };
    const disco = (p, r, fill, txt) => { c.beginPath(); c.arc(600 + p.x, 270 + p.y, r, 0, 7); c.fillStyle = fill; c.fill(); c.lineWidth = 3; c.strokeStyle = '#111'; c.stroke(); if (txt) { c.fillStyle = '#fff'; c.font = 'bold 13px Arial'; c.textAlign = 'center'; c.fillText(txt, 600 + p.x, 275 + p.y); } };
    const pinta = () => {
      c.fillStyle = '#585858'; c.fillRect(0, 0, 1200, 540); c.fillStyle = '#6e6e6e'; c.fillRect(50, 30, 1100, 480);
      c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(50, 30, 1100, 480); c.beginPath(); c.moveTo(600, 30); c.lineTo(600, 510); c.stroke(); c.strokeRect(15, 190, 35, 160); c.strokeRect(1150, 190, 35, 160);
      extras(c, S, 600, 270, true);
      S.d.forEach((p, i) => p.ops?.forEach((q, j) => { traco(c, { t: 'seta', c: '#9aa0ff', p: [[p.x, p.y], [q.x, q.y]] }, 600, 270); disco(q, 11, '#4448', 'ABC'[j]); }));
      S.a.forEach((p, i) => disco(p, 15, '#e55', NM[i])); S.d.forEach((p, i) => disco(p, 15, '#66f', p.fix ? '■' : NM[i])); disco(S.b, 10, '#fff');
    };
    const ferramentas = [['mover', '✋ Mover'], ['bola', '⚽ Mover bola'], ['rolar', '➜ Bola rolando'], ['corre', '↝ Movimento vermelho'], ['rota', '↝ Movimento azul'], ['parar', '■ Azul parado'], ['ideia', '💡 Ideia de passe']];
    const ajuda = { mover: 'Arraste jogadores e bola.', bola: 'Coloque a bola onde quiser. Solte em cima de um vermelho para ele dominar.',
      rolar: 'Arraste na direção do passe (mais longe = mais forte). Começando num azul, o passe sai dele.', corre: 'Arraste de um vermelho: ele já começa correndo. Toque nele para tirar.', rota: 'Arraste de um azul até o destino (até 3: A, B, C). A IA escolhe na hora.', parar: 'Toque num azul para travar ou soltar.', ideia: 'Arraste o passe que você imaginou (até 5).' };
    const monta = () => {
      barra.replaceChildren(...ferramentas.map(([k, t]) => btn(t, () => { tool = k; status.textContent = ajuda[k]; monta(); }, k === tool ? 'on' : '')));
      const forma = el('select'); forma.append(new Option('Formação azul...', ''), ...Object.keys(AZUIS).map(k => new Option(k)));
      forma.onchange = () => { if (!forma.value) return; guardar(); S.d = AZUIS[forma.value].map(([px, py]) => P(px, py)); pinta(); };
      barra.append(forma,
        btn('↶ Desfazer', () => { if (hist.length) { S = JSON.parse(hist.pop()); monta(); pinta(); } }),
        btn('− Azul', () => { if (S.d.length > 1) { guardar(); S.d.pop(); pinta(); } }),
        btn('+ Azul', () => { if (S.d.length < 3) { guardar(); S.d.push(P(200, S.d.length * 60 - 90)); pinta(); } }),
        btn('⇅ Espelhar', () => { guardar(); const m = p => { p.y = -p.y; if (p.vy) p.vy = -p.vy; if (p.go) m(p.go); p.ops?.forEach(m); }; [...S.a, ...S.d, S.b].forEach(m); [...S.desenhos.map(f => f.p), ...S.ideias].flat().forEach(q => q[1] = -q[1]); pinta(); }),
        btn('⌫ Limpar', () => { guardar(); S.desenhos = []; S.ideias = []; S.a.forEach(p => delete p.go); parar(); S.d.forEach(p => { delete p.ops; delete p.fix; }); pinta(); }),
        btn('Novo', () => { guardar(); S = novo(); nome.value = ''; monta(); pinta(); }));
      regras.replaceChildren(...[['mov', 'Movimentos por etapa', 0, 3], ['passes', 'Máx. passes', 0, 6], ['min', 'Mín. passes p/ chutar', 0, 5], ['etapas', 'Máx. etapas', 1, 6], ['vidas', 'Vidas', 1, 5]].map(([k, t, lo, hi]) => {
        const rot = el('label', t + ' '), sel = el('select'); for (let v = lo; v <= hi; v++) sel.append(new Option(v));
        sel.value = S.regras[k]; sel.onchange = () => S.regras[k] = +sel.value; rot.append(sel); return rot;
      }));
      const rot = el('label', 'Linha de chute '), sel = el('select');
      [['Livre', -550], ['Só no ataque', 0], ['Só perto da área', 250]].forEach(([t, v]) => sel.append(new Option(t, v)));
      sel.value = S.regras.linha; sel.onchange = () => { S.regras.linha = +sel.value; pinta(); }; rot.append(sel); regras.append(rot);
    };
    let pega = null, risco = null, giro = null, corre = null;
    const parar = () => { delete S.b.vx; delete S.b.vy; delete S.passador; };
    const perto = (lista, p) => lista.filter(q => dist(p, q) < 24).sort((a, b) => dist(p, a) - dist(p, b))[0];
    const em = e => { const r = canvas.getBoundingClientRect(); return P(Math.round(cl((e.clientX - r.left) / r.width * 1200 - 600, 530)), Math.round(cl((e.clientY - r.top) / r.height * 540 - 270, 220))); };
    canvas.onpointerdown = e => {
      const p = em(e), azul = S.d.find((q, i) => i && dist(p, q) < 24); canvas.setPointerCapture(e.pointerId);
      if (tool === 'mover') { pega = perto([...S.a, ...S.d, S.b], p); if (pega) guardar(); if (pega === S.b) parar(); }
      else if (tool === 'bola') { guardar(); parar(); S.own = null; Object.assign(S.b, p); pega = S.b; }
      else if (tool === 'rolar') { guardar(); const i = S.d.indexOf(perto(S.d, p)), de = i < 0 ? p : P(S.d[i].x, S.d[i].y); giro = { de, i }; parar(); S.own = null; Object.assign(S.b, de); }
      else if (tool === 'corre') { const v = perto(S.a, p); if (!v) return; guardar(); delete v.go; corre = v; }
      else if (tool === 'rota') { if (!azul) return; guardar(); if ((azul.ops?.length || 0) >= 3) azul.ops = []; delete azul.fix; (azul.ops ||= []).push(p); pega = azul.ops.at(-1); }
      else if (tool === 'parar') { if (!azul) return; guardar(); azul.fix = !azul.fix; delete azul.ops; }
      else { guardar(); risco = [[p.x, p.y], [p.x, p.y]]; if (S.ideias.length >= 5) S.ideias.shift(); S.ideias.push(risco); }
      pinta();
    };
    canvas.onpointermove = e => {
      const p = em(e);
      if (pega) { Object.assign(pega, p); if (pega === S.a[S.own]) S.b = P(p.x + 21, p.y); else if (pega === S.b) S.own = null; }
      else if (corre) { if (dist(corre, p) > 20) corre.go = p; else delete corre.go; }
      else if (giro) {
        const d = dist(giro.de, p); if (d < 20) return;
        const ux = (p.x - giro.de.x) / d, uy = (p.y - giro.de.y) / d, v = cl(d / 50, 6), saida = giro.i < 0 ? 0 : 32;
        S.b = { x: Math.round(giro.de.x + ux * saida), y: Math.round(giro.de.y + uy * saida), vx: ux * v, vy: uy * v };
        if (giro.i >= 0) S.passador = giro.i;
      }
      else if (risco) { risco[1] = [p.x, p.y]; }
      else return;
      pinta();
    };
    canvas.onpointerup = canvas.onpointercancel = () => {
      if (pega === S.b) { const i = S.a.findIndex(q => dist(q, S.b) < 28); if (i >= 0) { S.own = i; S.b = P(S.a[i].x + 21, S.a[i].y); } }
      if (giro && !S.b.vx && !S.b.vy) status.textContent = 'Arraste mais longe para a bola rolar.';
      pega = risco = giro = corre = null; pinta();
    };
    const testar = btn('▶ Testar', () => { sair(); play({ title: nome.value || 'Teste', author: 'você', s: copia(S) }); });
    const publicar = btn('🚀 Publicar', async () => {
      if (nome.value.trim().length < 3) { status.textContent = 'Dê um nome com pelo menos 3 letras.'; return; }
      publicar.disabled = true;
      try { await challengeApi('/api/challenge/community', { method: 'POST', body: { title: nome.value, s: S } }); S = novo(); hist = []; sair(); await show('Desafio publicado!'); }
      catch (error) { status.textContent = error.message; publicar.disabled = false; }
    });
    const rodape = el('div', '', 'barra'); rodape.append(nome, testar, publicar);
    box.replaceChildren(btn('‹ Voltar', () => { sair(); show(); }), barra, canvas, regras, rodape, status);
    status.textContent = ajuda.mover; monta(); pinta();
  };
  document.head.append(el('style', `#comunidade.editando{background:#17151c}#comunidade.editando>div{max-width:1200px}#comunidade .barra{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
#comunidade .barra button.on{background:#8d12c9;border-color:#e9b7ff}#comunidade .barra input:not([type=color]){flex:1}#comunidade select{padding:6px}#comunidade input[type=color]{width:44px;height:36px;padding:2px}`));
})();
