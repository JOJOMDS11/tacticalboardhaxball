// Avaliação humana do THOR — núcleo servidor.
// Identidade vem só da sessão assinada; o navegador nunca prova quem é.
// Registros guardam apenas IDs internos (avaliador-1/2), nunca nome/e-mail.
// Histórico append-only: nenhuma rota apaga ou sobrescreve avaliação.
// Nada aqui toca modelo ativo, missão, física ou tactical-knowledge.json.
import { interpretReview, analyzePlay } from '../review/interpret.mjs';

const COOKIE = 'thor_review_session';
const TTL = 12 * 60 * 60;
const enc = new TextEncoder();
const PLAY_RATINGS = new Set(['boa', 'mais_ou_menos', 'ruim']);
const PLAYER_RATINGS = new Set(['bom', 'neutro', 'ruim']);
const ASPECTS = ['passes', 'finalizacao', 'posicionamento', 'movimentacao', 'tatica', 'cobertura', 'oportunidades', 'decisao', 'resultado'];


export function challengeCalendar(challenges, today) {
  const official = challenges.filter(c => (c.slot || 'oficial-18h') === 'oficial-18h');
  const byDate = new Map(official.map(c => [c.date, c]));
  const start = official.length ? official.map(c=>c.date).sort()[0] : today;
  const end = today >= start ? today : start;
  const out = [];
  for (let d = new Date(start+'T12:00:00Z'); d.toISOString().slice(0,10) <= end; d.setUTCDate(d.getUTCDate()+1)) {
    const date = d.toISOString().slice(0,10), c = byDate.get(date);
    if (!c) { out.push({date, slot:'oficial-18h', state:'pendente', check:false}); continue; }
    const both = (c.evaluatedBy||[]).length >= 2;
    out.push({date, slot:'oficial-18h', playKey:c.playKey, playId:c.playId,
      state: both ? 'concluido' : c.evaluatedByMe ? 'avaliado' : 'disponivel',
      check: !!(c.evaluatedByMe || both),
      recovered: !!c.generatedAt && c.generatedAt.slice(0,10) > date});
  }
  return out;
}
function todaySaoPaulo(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=t=>p.find(x=>x.type===t)?.value;return v('year')+'-'+v('month')+'-'+v('day');}

export function memoryStore() {
  const data = new Map();
  return {
    async get(key) { return data.has(key) ? structuredClone(data.get(key)) : null; },
    async setNew(key, value) {
      if (data.has(key)) return false;
      data.set(key, structuredClone(value)); return true;
    },
    async list(prefix) { return [...data.keys()].filter(k => k.startsWith(prefix)).sort(); },
    _data: data
  };
}

const b64u = bytes => Buffer.from(bytes).toString('base64url');
async function hmac(secret, text) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
  return { key, sig: new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(text))) };
}
async function sha(text) {
  return Buffer.from(await crypto.subtle.digest('SHA-256', enc.encode(text))).toString('hex');
}
async function secretEqual(a, b) {
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(b))]);
  const u = new Uint8Array(x), v = new Uint8Array(y); let m = 0;
  for (let i = 0; i < u.length; i++) m |= u[i] ^ v[i];
  return m === 0;
}
export async function createSession(secret, reviewerId, role) {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64u(enc.encode(JSON.stringify({ reviewerId, role, issuedAt: now, expiresAt: now + TTL, nonce: crypto.randomUUID() })));
  const { sig } = await hmac(secret, payload);
  return payload + '.' + b64u(sig);
}
export async function readSession(token, secret) {
  if (!token || token.length > 2048) return null;
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  try {
    const { key } = await hmac(secret, payload);
    const ok = await crypto.subtle.verify('HMAC', key, Buffer.from(signature, 'base64url'), enc.encode(payload));
    if (!ok) return null;
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (!['avaliador-1', 'avaliador-2'].includes(data.reviewerId)) return null;
    if (data.expiresAt <= now || data.expiresAt - data.issuedAt !== TTL) return null;
    return data;
  } catch { return null; }
}
function cookieValue(request, name) {
  for (const item of String(request.headers.get('cookie') || '').split(';')) {
    const i = item.indexOf('=');
    if (i >= 0 && item.slice(0, i).trim() === name) return item.slice(i + 1).trim();
  }
  return '';
}
const json = (body, status = 200, extra = {}) => new Response(JSON.stringify(body), {
  status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow', ...extra }
});
const text = (v, max = 200) => typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : null;
const stars = v => Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;

export function validatePlay(input) {
  const missionId = text(input?.missionId), replayId = text(input?.replayId, 300),
    matchId = text(String(input?.matchId ?? '')), playId = text(input?.playId, 300);
  if (!missionId || !replayId || !matchId || !playId) throw new Error('Jogada precisa de missionId, replayId, matchId e playId.');
  const frameStart = Number.isFinite(input.frameStart) ? input.frameStart : null;
  const frameEnd = Number.isFinite(input.frameEnd) ? input.frameEnd : null;
  if (frameStart !== null && frameEnd !== null && frameEnd < frameStart) throw new Error('Intervalo de frames inválido.');
  const players = Array.isArray(input.players) ? input.players.slice(0, 30).map(p => {
    const playerKey = text(String(p?.playerKey ?? ''), 300);
    if (!playerKey) throw new Error('Jogador sem playerKey explícito.');
    // Nunca inventar identidade/camisa/função: só o que veio cadastrado.
    return { playerKey, team: ['red', 'blue'].includes(p.team) ? p.team : null,
      label: text(p.label, 80), jersey: Number.isInteger(p.jersey) ? p.jersey : null,
      role: text(p.role, 40) };
  }) : [];
  const samples = Array.isArray(input.samples) ? input.samples.slice(0, 2000) : [];
  return { missionId, replayId, matchId, playId, frameStart, frameEnd,
    title: text(input.title, 160), players, samples,
    evidence: Array.isArray(input.evidence) ? input.evidence.slice(0, 200) : [],
    thor: input.thor && typeof input.thor === 'object' ? {
      summary: text(input.thor.summary, 2000),
      rating: PLAY_RATINGS.has(input.thor.rating) ? input.thor.rating : null,
      expectedEvidence: input.thor.expectedEvidence ?? null } : null,
    // Origem rastreável (ex.: memória do THOR), só campos simples declarados.
    origin: input.origin && typeof input.origin === 'object' ? {
      kind: text(input.origin.kind, 60), source: text(input.origin.source, 120),
      sourceReplayId: text(String(input.origin.sourceReplayId ?? ''), 300),
      matchIndex: Number.isInteger(input.origin.matchIndex) ? input.origin.matchIndex : null,
      matchKey: text(input.origin.matchKey, 340),
      sampleIndex: Number.isInteger(input.origin.sampleIndex) ? input.origin.sampleIndex : null,
      windowStartIndex: Number.isInteger(input.origin.windowStartIndex) ? input.origin.windowStartIndex : null,
      windowEndIndex: Number.isInteger(input.origin.windowEndIndex) ? input.origin.windowEndIndex : null
    } : null };
}
export function validateReview(input, play) {
  if (!PLAY_RATINGS.has(input?.rating)) throw new Error('Nota da jogada inválida (boa, mais_ou_menos ou ruim).');
  const playStars = stars(input.stars);
  if (!playStars) throw new Error('Estrelas da jogada: inteiro de 1 a 5.');
  const comment = typeof input.comment === 'string' ? input.comment : '';
  if (comment.length > 8000) throw new Error('Comentário longo demais.');
  const aspects = {};
  for (const a of ASPECTS) if (PLAY_RATINGS.has(input.aspects?.[a])) aspects[a] = input.aspects[a];
  const known = new Set((play.players || []).map(p => p.playerKey));
  const playerRatings = (Array.isArray(input.playerRatings) ? input.playerRatings : []).map(p => {
    if (!known.has(p?.playerKey)) throw new Error('Jogador avaliado não pertence à jogada cadastrada.');
    if (!PLAYER_RATINGS.has(p.rating)) throw new Error('Nota do jogador inválida (bom, neutro ou ruim).');
    const s = stars(p.stars); if (!s) throw new Error('Estrelas do jogador: inteiro de 1 a 5.');
    return { playerKey: p.playerKey, rating: p.rating, stars: s,
      comment: typeof p.comment === 'string' ? p.comment.slice(0, 2000) : '' };
  });
  return { rating: input.rating, stars: playStars, aspects, playerRatings, comment,
    references: input.references && typeof input.references === 'object' ? input.references : {} };
}

export function createHandler({ store, env }) {
  const passwords = { 'avaliador-1': env.THOR_REVIEW_PASSWORD_1 || '', 'avaliador-2': env.THOR_REVIEW_PASSWORD_2 || '' };
  const secret = env.THOR_REVIEW_SESSION_SECRET || '';
  const configured = secret.length >= 32 && passwords['avaliador-1'].length >= 12 &&
    passwords['avaliador-2'].length >= 12 && passwords['avaliador-1'] !== passwords['avaliador-2'];
  const attempts = new Map();

  async function session(request) { return configured ? readSession(cookieValue(request, COOKIE), secret) : null; }
  async function playKeyOf(play) { return sha(JSON.stringify([play.missionId, play.replayId, play.matchId, play.playId])); }
  async function latestPlay(key) {
    const keys = await store.list('plays/' + key + '/');
    if (!keys.length) return null;
    return store.get(keys[keys.length - 1]);
  }
  async function allPlays() {
    const keys = await store.list('plays/');
    const byKey = new Map();
    for (const k of keys) { const p = await store.get(k); if (p) byKey.set(p.playKey, p); }
    return [...byKey.values()];
  }
  async function reviewsOf(key) {
    const keys = await store.list('reviews/' + key + '/');
    const out = [];
    for (const k of keys) { const r = await store.get(k); if (r) out.push(r); }
    return out.sort((a, b) => a.reviewerId.localeCompare(b.reviewerId) || a.revision - b.revision);
  }

  return async function handler(request) {
    const url = new URL(request.url);
    const route = url.pathname.replace(/^\/api\/thor-review/, '') || '/';
    try {
      if (route === '/login' && request.method === 'POST') {
        if (!configured) return json({ error: 'Avaliação ainda não configurada no servidor.' }, 503);
        const ip = request.headers.get('x-nf-client-connection-ip') || 'local';
        const now = Date.now(), att = attempts.get(ip);
        if (att && att.resetAt > now && att.count >= 8) return json({ error: 'Muitas tentativas. Aguarde.' }, 429);
        const body = await request.json().catch(() => ({}));
        const reviewerId = body.slot === '2' || body.slot === 2 ? 'avaliador-2' : body.slot === '1' || body.slot === 1 ? 'avaliador-1' : null;
        const supplied = typeof body.password === 'string' ? body.password : '';
        if (!reviewerId || !supplied || !(await secretEqual(supplied, passwords[reviewerId]))) {
          attempts.set(ip, { count: (att && att.resetAt > now ? att.count : 0) + 1, resetAt: now + 600000 });
          return json({ error: 'Acesso ou senha incorretos.' }, 401);
        }
        attempts.delete(ip);
        const role = reviewerId === 'avaliador-1' ? 'owner' : 'guest';
        const token = await createSession(secret, reviewerId, role);
        return json({ ok: true, reviewerId, role }, 200, {
          'Set-Cookie': COOKIE + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + TTL });
      }
      if (route === '/logout' && request.method === 'POST')
        return json({ ok: true }, 200, { 'Set-Cookie': COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' });

      const me = await session(request);
      if (!me) return json({ error: 'Sessão necessária.' }, 401);
      if (route === '/me') return json({ reviewerId: me.reviewerId, role: me.role });

      if (route === '/plays' && request.method === 'GET') {
        const plays = await allPlays();
        return json({ plays: plays.map(({ samples, ...p }) => ({ ...p, sampleCount: samples?.length || 0 })) });
      }
      if (route === '/plays' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário cadastra jogadas.' }, 403);
        const play = validatePlay(await request.json().catch(() => ({})));
        const playKey = await playKeyOf(play);
        const sameDay = [];
        for (const k of await store.list('challenges/')) { const c=await store.get(k); if(c?.date===date) sameDay.push(c); }
        if (sameDay.some(c=>c.playId===play.playId)) return json({ error:'Experiência já usada em outro desafio deste dia; teste e oficial precisam ser distintos.' },409);
        const versions = await store.list('plays/' + playKey + '/');
        const record = { ...play, playKey, version: versions.length + 1, registeredAt: new Date().toISOString(), registeredBy: me.reviewerId };
        const ok = await store.setNew('plays/' + playKey + '/' + String(record.version).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, playKey, version: record.version }, 201);
      }
      const playMatch = route.match(/^\/plays\/([a-f0-9]{64})$/);
      if (playMatch && request.method === 'GET') {
        const play = await latestPlay(playMatch[1]);
        if (!play) return json({ error: 'Jogada não encontrada.' }, 404);
        return json({ play, reviews: await reviewsOf(playMatch[1]) });
      }
      if (route === '/reviews' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const play = typeof body.playKey === 'string' ? await latestPlay(body.playKey) : null;
        if (!play) return json({ error: 'Jogada não encontrada.' }, 404);
        // reviewerId do corpo é ignorado de propósito: vale a sessão.
        const clean = validateReview(body, play);
        const mine = (await reviewsOf(play.playKey)).filter(r => r.reviewerId === me.reviewerId);
        const expected = Number.isInteger(body.expectedRevision) ? body.expectedRevision : mine.length;
        if (expected !== mine.length) return json({ error: 'Revisão desatualizada.', currentRevision: mine.length }, 409);
        const revision = mine.length + 1;
        const interpretation = interpretReview({ reviewerId: me.reviewerId, rating: clean.rating, comment: clean.comment, references: clean.references, revision });
        const record = { missionId: play.missionId, replayId: play.replayId, matchId: play.matchId, playId: play.playId,
          playKey: play.playKey, frameStart: play.frameStart, frameEnd: play.frameEnd,
          reviewerId: me.reviewerId, revision, recordedAt: new Date().toISOString(),
          ...clean, interpretation };
        const ok = await store.setNew('reviews/' + play.playKey + '/' + me.reviewerId + '/' + String(revision).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito de revisão, tente de novo.' }, 409);
        return json({ ok: true, revision, record }, 201);
      }
      // Desafios diários da memória do THOR: um por dia, nunca sobrescrito,
      // dias anteriores sempre disponíveis. Check verde = avaliador da sessão
      // já avaliou; +Info mostra as notas registradas dos dois avaliadores.
      if (route === '/challenges' && request.method === 'GET') {
        const keys = await store.list('challenges/');
        const out = [];
        for (const k of keys) {
          const challenge = await store.get(k);
          if (!challenge) continue;
          const history = await reviewsOf(challenge.playKey);
          const latest = ['avaliador-1', 'avaliador-2']
            .map(id => history.filter(r => r.reviewerId === id).at(-1)).filter(Boolean);
          out.push({ ...challenge,
            evaluatedByMe: latest.some(r => r.reviewerId === me.reviewerId),
            evaluatedBy: latest.map(r => r.reviewerId),
            notes: latest.map(r => ({ reviewerId: r.reviewerId, revision: r.revision,
              rating: r.rating, stars: r.stars, comment: r.comment, recordedAt: r.recordedAt })) });
        }
        out.sort((a,b)=>a.date.localeCompare(b.date)||String(a.slot||'oficial-18h').localeCompare(String(b.slot||'oficial-18h')));
        return json({ challenges: out, calendar: challengeCalendar(out, todaySaoPaulo()) });
      }
      if (route === '/challenges' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário gera desafio diário.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date) return json({ error: 'Desafio precisa de date AAAA-MM-DD.' }, 400);
        const slot = body.slot === undefined ? 'oficial-18h' : body.slot;
        if (!['teste','oficial-18h'].includes(slot)) return json({ error: 'Slot inválido. Use teste ou oficial-18h.' }, 400);
        const challengeKey = 'challenges/' + date + '-' + slot + '.json';
        const existing = await store.get(challengeKey) || (slot==='oficial-18h' ? await store.get('challenges/' + date + '.json') : null);
        if (existing) return json({ ok: true, created: false, challenge: existing });
        const play = validatePlay(body.play || {});
        if (play.origin?.kind !== 'thor_memory' || !play.origin.sourceReplayId ||
            !Number.isInteger(play.origin.sampleIndex))
          return json({ error: 'Desafio diário exige origem thor_memory rastreável (sourceReplayId e sampleIndex da memória).' }, 400);
        if (!Array.isArray(play.samples) || play.samples.length < 20)
          return json({ error: 'Desafio diário exige a janela de amostras reais da memória (mínimo 20).' }, 400);
        const playKey = await playKeyOf(play);
        const sameDay = [];
        for (const k of await store.list('challenges/')) { const c=await store.get(k); if(c?.date===date) sameDay.push(c); }
        if (sameDay.some(c=>c.playId===play.playId)) return json({ error:'Experiência já usada em outro desafio deste dia; teste e oficial precisam ser distintos.' },409);
        const versions = await store.list('plays/' + playKey + '/');
        if (!versions.length) {
          const record = { ...play, playKey, version: 1,
            registeredAt: new Date().toISOString(), registeredBy: me.reviewerId };
          const okPlay = await store.setNew('plays/' + playKey + '/000001.json', record);
          if (!okPlay) return json({ error: 'Conflito ao registrar a jogada do desafio.' }, 409);
        }
        const challenge = { date, slot, scheduledTime: slot==='oficial-18h'?'18:00':null, timezone:'America/Sao_Paulo', label: slot==='teste'?'Desafio de teste':'Desafio oficial das 18h', playKey, playId: play.playId, title: play.title,
          provenance: play.origin, generatedAt: new Date().toISOString(),
          generator: text(body.generator, 80) || 'thor-daily-challenge-v1' };
        const ok = await store.setNew(challengeKey, challenge);
        if (!ok) {
          const winner = await store.get(challengeKey);
          return json({ ok: true, created: false, challenge: winner });
        }
        return json({ ok: true, created: true, challenge }, 201);
      }
      if (route === '/report' && request.method === 'GET') {
        const plays = await allPlays();
        const perPlay = [], themeCounts = {}, candidates = [];
        for (const play of plays) {
          const history = await reviewsOf(play.playKey);
          const latest = ['avaliador-1', 'avaliador-2'].map(id => history.filter(r => r.reviewerId === id).at(-1)).filter(Boolean);
          const analysis = latest.length ? analyzePlay({ missionId: play.missionId, playId: play.playId,
            decision: play.thor ? { summary: play.thor.summary, rating: play.thor.rating, expectedEvidence: play.thor.expectedEvidence } : null,
            evidence: play.evidence || [], reviews: latest }) : null;
          const thorDivergence = play.thor?.rating ? latest.filter(r => r.rating !== play.thor.rating)
            .map(r => ({ reviewerId: r.reviewerId, human: r.rating, thor: play.thor.rating })) : [];
          for (const r of latest) for (const o of r.interpretation?.observations || []) {
            themeCounts[o.topic] = (themeCounts[o.topic] || 0) + 1;
          }
          const starValues = latest.map(r => r.stars);
          const numericSignal = { scale: '1-5 estrelas', reviewers: latest.length,
            meanStars: starValues.length ? starValues.reduce((a, b) => a + b, 0) / starValues.length : null,
            starsByReviewer: Object.fromEntries(latest.map(r => [r.reviewerId, r.stars])),
            playerMeanStars: Object.fromEntries([...new Set(latest.flatMap(r => r.playerRatings.map(p => p.playerKey)))].map(k => {
              const v = latest.flatMap(r => r.playerRatings.filter(p => p.playerKey === k).map(p => p.stars));
              return [k, v.reduce((a, b) => a + b, 0) / v.length]; })),
            use: 'sinal numérico candidato para aprendizado supervisionado futuro; exige aprovação do proprietário, nenhum treino iniciado' };
          perPlay.push({ numericSignal, playKey: play.playKey, missionId: play.missionId, replayId: play.replayId,
            matchId: play.matchId, playId: play.playId, title: play.title, thor: play.thor,
            historyCount: history.length, latest, analysis, thorDivergence });
        }
        for (const [topic, count] of Object.entries(themeCounts))
          candidates.push({ topic, mentions: count, status: 'candidato',
            requiresOwnerApproval: true, appliedToModel: false,
            note: 'Candidato de conhecimento para revisão; nada foi aplicado ao modelo ativo.' });
        return json({ generatedAt: new Date().toISOString(), plays: perPlay, themeCounts,
          learningCandidates: candidates, trainingAuthorized: false, modelTouched: false });
      }
      return json({ error: 'Rota não encontrada.' }, 404);
    } catch (error) {
      return json({ error: String(error?.message || error) }, 400);
    }
  };
}
