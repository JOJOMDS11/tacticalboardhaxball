// Desafios da comunidade: criar, jogar e dar nota. Usa os globais do desafio.
(() => {
  const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
  const btn = (text, onclick, cls = '') => { const b = el('button', text, cls); b.type = 'button'; b.onclick = onclick; return b; };
  document.head.append(el('style', `#comunidade{position:fixed;inset:0;z-index:55;overflow:auto;background:#17151cf7;padding:16px;color:#f4f4f5}
#comunidade[hidden]{display:none}#comunidade>div{max-width:760px;margin:auto;display:flex;flex-direction:column;gap:10px}
#comunidade button{padding:10px 14px}#comunidade .item{border:1px solid #403747;border-radius:10px;padding:12px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#comunidade .item b{flex:1;min-width:180px}#comunidade .estrela{padding:6px 8px;color:#ffe14a}#comunidade canvas{width:100%;touch-action:none;border-radius:8px}
#comunidade input{padding:10px;font-size:16px}#comunidadeBtn.novo::after{content:" ●";color:#ffe14a;animation:pisca 1s infinite}@keyframes pisca{50%{opacity:.2}}`));

  const screen = el('div'); screen.id = 'comunidade'; screen.hidden = true;
  const box = el('div'); screen.append(box); document.body.append(screen);
  const open = btn('🌍 Desafios da comunidade', () => show()); open.id = 'comunidadeBtn';
  $('top').append(open);
  let playing = false, latest = 0;

  const isGoogle = () => challengeIdentity?.provider === 'google';
  const seen = () => { try { return Number(localStorage.getItem('jojoComunidadeVisto')) || 0; } catch (_) { return 0; } };
  const close = () => { screen.hidden = true; };
  const askLogin = () => { close(); $('contaBtn')?.click(); };

  async function show(note = '') {
    const status = el('small', note || 'Carregando...');
    box.replaceChildren(btn('✕ Fechar', close), el('h2', '🌍 Desafios da comunidade'),
      isGoogle() ? btn('＋ Criar meu desafio', editor) : btn('Entre com o Google para criar e dar nota', askLogin), status);
    screen.hidden = false;
    try {
      await ensureChallengeIdentity();
      const data = await challengeApi('/api/challenge/community');
      latest = data.latestAt;
      try { localStorage.setItem('jojoComunidadeVisto', String(latest)); } catch (_) {}
      open.classList.remove('novo');
      status.textContent = note || (data.items.length ? '' : 'Ainda não há desafios. Crie o primeiro!');
      data.items.forEach(item => box.append(card(item)));
    } catch (error) { status.textContent = 'Não deu para carregar: ' + error.message; }
  }

  function card(item) {
    const row = el('div', '', 'item');
    row.append(el('b', `${item.title} · por ${item.author}`), el('span', item.votes ? `★ ${item.average} (${item.votes})` : 'sem notas'), btn('▶ Jogar', () => play(item)));
    if (isGoogle() && !item.mine) {
      const stars = el('span');
      for (let i = 1; i <= 5; i++) stars.append(btn(i <= item.myRating ? '★' : '☆', async () => {
        try { await challengeApi(`/api/challenge/community/${item.id}/rate`, { method: 'POST', body: { stars: i } }); await show('Nota salva.'); }
        catch (error) { await show(error.message); }
      }, 'estrela'));
      row.append(stars);
    }
    return row;
  }

  function play(item) {
    close(); document.body.classList.remove('casa'); busy = 0; close0();
    // DIA=true: fora do Infinito e do ranking oficial.
    DIA = true; n = 5; lives = 3; playing = true;
    challengeRunId = null; challengeRunPromise = Promise.resolve(null);
    GEN = { name: item.title, s: copia(item.s) };
    load();
    $('nx').textContent = 'Dar nota / voltar';
    say(`${item.title} · desafio de ${item.author}`);
  }

  function editor() {
    const s = { a: [{ x: -100, y: 0 }, { x: 60, y: -120 }, { x: 60, y: 120 }], d: [{ x: 505, y: 0 }, { x: 180, y: -70 }, { x: 180, y: 70 }], b: { x: -79, y: 0 }, own: 0 };
    const canvas = el('canvas'); canvas.width = 1200; canvas.height = 540;
    const c = canvas.getContext('2d');
    const disc = (p, r, color, label) => {
      c.beginPath(); c.arc(600 + p.x, 270 + p.y, r, 0, 7); c.fillStyle = color; c.fill(); c.lineWidth = 3; c.strokeStyle = '#111'; c.stroke();
      if (label) { c.fillStyle = '#fff'; c.font = 'bold 13px Arial'; c.textAlign = 'center'; c.fillText(label, 600 + p.x, 275 + p.y); }
    };
    const paint = () => {
      c.fillStyle = '#585858'; c.fillRect(0, 0, 1200, 540); c.fillStyle = '#6e6e6e'; c.fillRect(50, 30, 1100, 480);
      c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(50, 30, 1100, 480); c.beginPath(); c.moveTo(600, 30); c.lineTo(600, 510); c.stroke();
      c.strokeRect(15, 190, 35, 160); c.strokeRect(1150, 190, 35, 160);
      s.a.forEach((p, i) => disc(p, 15, '#e55', NM[i])); s.d.forEach((p, i) => disc(p, 15, '#66f', NM[i])); disc(s.b, 10, '#fff');
    };
    let held = null;
    const at = e => { const r = canvas.getBoundingClientRect(); return { x: Math.round(cl((e.clientX - r.left) / r.width * 1200 - 600, 530)), y: Math.round(cl((e.clientY - r.top) / r.height * 540 - 270, 220)) }; };
    canvas.onpointerdown = e => { const p = at(e); held = [s.b, ...s.a, ...s.d].find(q => dist(p, q) < 24) || null; if (held) canvas.setPointerCapture(e.pointerId); };
    canvas.onpointermove = e => {
      if (!held) return;
      Object.assign(held, at(e));
      if (s.own != null && held === s.a[s.own]) s.b = { x: held.x + 21, y: held.y };
      paint();
    };
    canvas.onpointerup = () => {
      if (held === s.b) { const i = s.a.findIndex(q => dist(q, s.b) < 40); s.own = i < 0 ? null : i; if (i >= 0) s.b = { x: s.a[i].x + 21, y: s.a[i].y }; paint(); }
      held = null;
    };
    const title = el('input'); title.maxLength = 40; title.placeholder = 'Nome do desafio';
    const status = el('small');
    const publish = btn('Publicar', async () => {
      if (title.value.trim().length < 3) { status.textContent = 'Dê um nome com pelo menos 3 letras.'; return; }
      if (s.own == null) { status.textContent = 'Encoste a bola em um vermelho.'; return; }
      publish.disabled = true;
      try { await challengeApi('/api/challenge/community', { method: 'POST', body: { title: title.value, s } }); await show('Desafio publicado!'); }
      catch (error) { status.textContent = error.message; publish.disabled = false; }
    });
    box.replaceChildren(btn('‹ Voltar', () => show()), el('p', 'Arraste os vermelhos, os azuis e a bola. A bola precisa ficar com um vermelho.'), canvas, title, publish, status);
    paint();
  }

  const nextBefore = $('nx').onclick, homeBefore = window.inicio;
  $('nx').onclick = () => { if (!playing) return nextBefore(); window.inicio(); show(); };
  window.inicio = () => { playing = false; homeBefore(); };
  $('top').addEventListener('click', e => { if (e.target !== open) playing = false; }, true);

  if (challengeApiBase) fetch(challengeApiBase + '/api/challenge/community', { credentials: 'omit', cache: 'no-store' })
    .then(r => r.ok ? r.json() : null).then(d => { if (d && d.latestAt > seen()) open.classList.add('novo'); }).catch(() => {});
})();
