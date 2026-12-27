import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const MAX_ITEMS = 2000;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const point = p => {
  const x = Number(p?.x), y = Number(p?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > 550 || Math.abs(y) > 240) throw fail('Posição fora do campo.');
  return { x: Math.round(x), y: Math.round(y), vx: 0, vy: 0 };
};

// Só aceita o que o editor produz, dentro de limites.
const int = (v, lo, hi, d) => Number.isInteger(v) ? Math.min(hi, Math.max(lo, v)) : d;
const xy = q => { const p = point({ x: q?.[0], y: q?.[1] }); return [p.x, p.y]; };
const list = (v, n) => Array.isArray(v) ? v.slice(0, n) : [];
const blue = p => ({ ...point(p), ...(p?.fix === true ? { fix: true } : {}), ...(list(p?.ops, 3).length ? { ops: list(p.ops, 3).map(point) } : {}) });
const red = p => ({ ...point(p), ...(p?.go ? { go: point(p.go) } : {}) });
const speed = v => Number.isFinite(v) ? Math.max(-6, Math.min(6, v)) : 0;
const ball = b => ({ ...point(b), vx: speed(b?.vx), vy: speed(b?.vy) });
const extras = s => ({
  regras: { mov: int(s.regras?.mov, 0, 3, 3), passes: int(s.regras?.passes, 0, 6, 4), min: int(s.regras?.min, 0, 5, 0),
    etapas: int(s.regras?.etapas, 1, 6, 4), vidas: int(s.regras?.vidas, 1, 5, 3), linha: int(s.regras?.linha, -550, 250, -550) },
  ideias: list(s.ideias, 5).map(p => list(p, 2).map(xy)),
  desenhos: list(s.desenhos, 40).map(f => ({ t: ['livre', 'seta', 'linha', 'circulo'].includes(f?.t) ? f.t : 'linha',
    c: /^#[0-9a-f]{6}$/i.test(f?.c) ? f.c : '#ffe14a', p: list(f?.p, 80).map(xy) })).filter(f => f.p.length > 1)
});

export function createCommunityChallengeStore(dataDir) {
  const file = path.join(dataDir, 'community-challenges.json');
  let items = [];
  try { items = JSON.parse(fs.readFileSync(file, 'utf8')).items || []; }
  catch (error) { if (error.code !== 'ENOENT') throw error; }

  function persist() {
    fs.mkdirSync(dataDir, { recursive: true });
    fs.writeFileSync(file + '.tmp', JSON.stringify({ items }), { mode: 0o600 });
    fs.renameSync(file + '.tmp', file);
  }
  function requireGoogle(profile) {
    if (profile?.provider !== 'google') throw fail('Entre com o Google para criar ou dar nota.', 401);
  }
  function view(item, viewerId) {
    const votes = Object.values(item.ratings);
    return {
      id: item.id, title: item.title, author: item.author, createdAt: item.createdAt, s: item.s,
      votes: votes.length,
      average: votes.length ? Math.round(votes.reduce((a, b) => a + b, 0) / votes.length * 10) / 10 : 0,
      mine: item.authorId === viewerId,
      myRating: (viewerId && item.ratings[viewerId]) || 0
    };
  }
  return {
    list(viewerId = '') {
      return { latestAt: items.at(-1)?.createdAt || 0, items: items.slice(-100).reverse().map(i => view(i, viewerId)) };
    },
    create(profile, body) {
      requireGoogle(profile);
      const title = String(body?.title || '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
      if (title.length < 3) throw fail('Dê um nome com pelo menos 3 letras.');
      const s = body?.s;
      if (s?.a?.length !== 3 || !(s?.d?.length >= 1 && s.d.length <= 3) || ![0, 1, 2, null].includes(s.own)) throw fail('Cenário inválido: confira os jogadores e a bola.');
      if (items.length >= MAX_ITEMS) throw fail('Limite de desafios atingido.', 503);
      const item = {
        id: randomUUID(), title, authorId: profile.id,
        author: profile.nicknameSet === false ? 'Jogador' : profile.displayName,
        createdAt: Date.now(), ratings: {},
        s: { a: s.a.map(red), d: s.d.map(blue), b: ball(s.b), ...([0, 1, 2].includes(s.passador) ? { passador: s.passador } : {}), own: s.own, ang: 0, ...extras(s) }
      };
      items.push(item); persist();
      return view(item, profile.id);
    },
    rate(profile, id, stars) {
      requireGoogle(profile);
      const item = items.find(i => i.id === id);
      if (!item) throw fail('Desafio não encontrado.', 404);
      if (item.authorId === profile.id) throw fail('Você não pode dar nota no seu próprio desafio.', 403);
      if (![1, 2, 3, 4, 5].includes(stars)) throw fail('A nota vai de 1 a 5.');
      item.ratings[profile.id] = stars; persist();
      return view(item, profile.id);
    }
  };
}
