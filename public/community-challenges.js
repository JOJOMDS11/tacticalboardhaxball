// Desafios da comunidade: criar, jogar e dar nota. Usa os globais do desafio.
(() => {
  const el = (tag, text = '', cls = '') => { const e = document.createElement(tag); e.textContent = text; e.className = cls; return e; };
  const btn = (text, onclick, cls = '') => { const b = el('button', text, cls); b.type = 'button'; b.onclick = onclick; return b; };
  document.head.append(el('style', `#comunidade{position:fixed;inset:0;z-index:55;overflow:auto;background:#17151cf7;padding:16px;color:#f4f4f5;box-sizing:border-box}
#comunidade[hidden]{display:none}#comunidade>div{max-width:760px;margin:0 auto;padding-top:8px;display:flex;flex-direction:column;gap:10px;box-sizing:border-box}
#comunidade h2{margin:4px 0}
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
  // patch2255: Esc fecha a comunidade; topo sempre visivel
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !screen.hidden) close(); });
  const close = () => { screen.hidden = true; screen.classList.remove('editando'); document.body.style.minHeight = ''; };
  const askLogin = () => { close(); $('contaBtn')?.click(); };

  async function show(note = '') {
    screen.classList.remove('editando');
    const status = el('small', note || 'Carregando...');
    box.replaceChildren(btn('✕ Fechar', close), el('h2', '🌍 Desafios da comunidade'),
      isGoogle() ? btn('＋ Criar meu desafio', editor) : btn('Entre com o Google para criar e dar nota', askLogin), status);
    screen.hidden = false; screen.scrollTop = 0;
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
    [...GEN.s.a, ...GEN.s.d, GEN.s.b].forEach(p => { p.vx ??= 0; p.vy ??= 0; }); GEN.s.ang ??= 0;
    load();
    lives = s.regras?.vidas ?? 3; draw();
    $('nx').textContent = 'Dar nota / voltar';
    say(`${item.title} · desafio de ${item.author}`);
  }

  const editor = () => window.editorDesafio({ box, show, play });

  const nextBefore = $('nx').onclick, homeBefore = window.inicio;
  $('nx').onclick = () => { if (!playing) return nextBefore(); window.inicio(); show(); };
  window.inicio = () => { playing = false; homeBefore(); };
  $('top').addEventListener('click', e => { if (e.target !== open) playing = false; }, true);

  if (challengeApiBase) fetch(challengeApiBase + '/api/challenge/community', { credentials: 'omit', cache: 'no-store' })
    .then(r => r.ok ? r.json() : null).then(d => { if (d && d.latestAt > seen()) open.classList.add('novo'); }).catch(() => {});
})();
