// Avaliação humana do THOR — núcleo servidor.
// Identidade vem só da sessão assinada; o navegador nunca prova quem é.
// Registros guardam apenas IDs internos (avaliador-1/2), nunca nome/e-mail.
// Histórico append-only: nenhuma rota apaga ou sobrescreve avaliação.
// Modelo de preferência só muda com aprovação do João (versão nova +
// rollback); missão, física e tactical-knowledge.json intactos.
import { interpretReview, analyzePlay, interpretDivergence } from '../review/interpret.mjs';
import { bifurcationChoiceExplanation } from '../bifurcation/engine.mjs';
import { derivePreferenceWeights, applyPreferenceModel,
  sorteadaBeforeAfter, reviewComment } from '../bifurcation/preference.mjs';
import { PRIMARY_FOCUS, SECONDARY_FOCUSES, DEFAULT_SECONDARY_FOCUS,
  CHALLENGE_SLOTS, DAILY_REVIEW_COUNT, isOfficialReviewSlot, reviewItemIndex,
  isNearDuplicateExperience } from '../challenge/from-memory.mjs';

const COOKIE = 'thor_review_session';
const TTL = 12 * 60 * 60;
const enc = new TextEncoder();
const PLAY_RATINGS = new Set(['boa', 'mais_ou_menos', 'ruim']);
const PLAYER_RATINGS = new Set(['bom', 'neutro', 'ruim']);
export const REVIEWER_IDS = ['avaliador-1', 'avaliador-2', 'avaliador-3', 'avaliador-4', 'avaliador-5'];
export const OWNER_REVIEWER_ID = 'avaliador-1';
// Privacidade do adm (jojos): convidado NUNCA vê voto/nota/comentário/opinião
// do adm, nem depois de votar. Adm vê convidados depois do próprio voto
// (independência antes). Vale pra avaliação, bifurcação, métricas e relatório.
const canSeeReviewer = (me, reviewerId) =>
  me?.role === 'owner' || reviewerId !== OWNER_REVIEWER_ID;
const visibleTo = (me, records) => records.filter(r => canSeeReviewer(me, r.reviewerId));
const ASPECTS = ['passes', 'finalizacao', 'posicionamento', 'movimentacao', 'tatica', 'cobertura', 'oportunidades', 'decisao', 'resultado'];


export function dedupeDailyChallenges(challenges) {
  // Legado oficial-18h (= lance 1) + oficial-18h-1..5 no mesmo dia era 6/5
  // com lance 1 duplicado: o numerado manda, o legado sai da lista/contagem
  // (registro preservado no store, só não duplica na tela).
  const numbered = new Set(challenges
    .filter(c => /^oficial-18h-[1-5]$/.test(c.slot || ''))
    .map(c => c.date));
  const seen = new Set();
  return challenges.filter(c => {
    if ((c.slot || 'oficial-18h') === 'oficial-18h' && numbered.has(c.date)) return false;
    const key = c.date + ':' + (c.slot || 'oficial-18h');
    if (seen.has(key)) return false;
    seen.add(key); return true;
  });
}

export function challengeCalendar(challenges, today, expectedReviewers = 2) {
  // Avaliação humana principal: 5 lances oficiais por dia. Dia legado com
  // 1 lance (slot oficial-18h) continua válido e mostra 1/5, sem expirar.
  const official = dedupeDailyChallenges(challenges).filter(c => isOfficialReviewSlot(c.slot || 'oficial-18h'));
  const byDate = new Map();
  for (const c of official) {
    if (!byDate.has(c.date)) byDate.set(c.date, []);
    byDate.get(c.date).push(c);
  }
  const start = official.length ? official.map(c => c.date).sort()[0] : today;
  const end = today >= start ? today : start;
  const out = [];
  for (let d = new Date(start + 'T12:00:00Z'); d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const date = d.toISOString().slice(0, 10);
    const day = (byDate.get(date) || []).sort((a, b) =>
      (reviewItemIndex(a.slot) || 0) - (reviewItemIndex(b.slot) || 0));
    if (!day.length) {
      out.push({ date, slot: 'oficial-18h', state: 'pendente', check: false,
        total: 0, expected: DAILY_REVIEW_COUNT, evaluatedByMeCount: 0 });
      continue;
    }
    const mine = day.filter(c => c.evaluatedByMe).length;
    const allMine = mine === day.length && day.length >= DAILY_REVIEW_COUNT;
    const both = day.length >= DAILY_REVIEW_COUNT && day.every(c =>
      (c.evaluatedCount ?? (c.evaluatedBy || []).length) >= Math.max(1, expectedReviewers));
    out.push({ date, slot: 'oficial-18h', playKey: day[0].playKey, playId: day[0].playId,
      playKeys: day.map(c => c.playKey),
      total: Math.min(day.length, DAILY_REVIEW_COUNT), expected: DAILY_REVIEW_COUNT, evaluatedByMeCount: mine,
      state: both ? 'concluido' : allMine ? 'avaliado' : 'disponivel',
      check: !!(allMine || both),
      recovered: day.some(c => !!c.generatedAt && c.generatedAt.slice(0, 10) > date) });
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
    async delete(key) { return data.delete(key); },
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
// Senha de avaliador criado pelo adm: só hash PBKDF2 no servidor, nunca texto.
export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 210000 }, key, 256);
  return { algo: 'PBKDF2-SHA256', iterations: 210000,
    salt: Buffer.from(salt).toString('base64url'),
    hash: Buffer.from(bits).toString('base64url') };
}
export async function verifyPassword(password, stored) {
  if (!stored?.hash || !stored?.salt) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256',
      salt: Buffer.from(stored.salt, 'base64url'),
      iterations: stored.iterations || 210000 }, key, 256);
  return secretEqual(Buffer.from(bits).toString('base64url'), stored.hash);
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
    if (!REVIEWER_IDS.includes(data.reviewerId)) return null;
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
      status: PLAY_RATINGS.has(input.thor.rating) ? 'known' : 'unknown',
      summary: text(input.thor.summary, 2000),
      rating: PLAY_RATINGS.has(input.thor.rating) ? input.thor.rating : null,
      bestOption: text(input.thor.bestOption, 500),
      reason: text(input.thor.reason, 2000),
      source: text(input.thor.source, 200),
      unknownReason: PLAY_RATINGS.has(input.thor.rating) ? null
        : text(input.thor.unknownReason, 500) ||
          'THOR ainda não sabe: não há opinião registrada dele para este lance.',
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
  // Até 5 avaliadores independentes: 1 (jojos, owner) e 2 (kun) obrigatórios;
  // 3–5 opcionais, só entram com senha própria de 12+ caracteres, todas
  // distintas. Registros guardam só o ID interno, nunca nome/e-mail.
  const passwords = Object.fromEntries(REVIEWER_IDS.map((id, i) =>
    [id, env['THOR_REVIEW_PASSWORD_' + (i + 1)] || '']));
  const activeReviewers = REVIEWER_IDS.filter(id => passwords[id].length >= 12);
  const secret = env.THOR_REVIEW_SESSION_SECRET || '';
  const configured = secret.length >= 32 &&
    passwords['avaliador-1'].length >= 12 && passwords['avaliador-2'].length >= 12 &&
    REVIEWER_IDS.every(id => !passwords[id] || passwords[id].length >= 12) &&
    new Set(activeReviewers.map(id => passwords[id])).size === activeReviewers.length;
  const attempts = new Map();

  // Avaliadores criados pelo adm na página de modelos (limite 5 no total).
  // Registro versionado append-only; senha só como hash, nunca devolvida.
  async function evaluatorRecord(id) {
    const keys = await store.list('evaluators/' + id + '/');
    return keys.length ? store.get(keys[keys.length - 1]) : null;
  }
  async function evaluatorRegistry() {
    const out = [];
    for (const [i, id] of REVIEWER_IDS.entries()) {
      const record = await evaluatorRecord(id);
      const fromEnv = passwords[id].length >= 12;
      if (!fromEnv && !record?.passwordHash) continue;
      out.push({ reviewerId: id, slot: i + 1,
        name: record?.name || (id === 'avaliador-1' ? 'jojos' : id === 'avaliador-2' ? 'kun' : 'avaliador ' + (i + 1)),
        role: id === 'avaliador-1' ? 'owner' : 'guest',
        source: record?.passwordHash ? 'adm' : 'env',
        active: record ? record.active !== false : true,
        createdAt: record?.createdAt || null, updatedAt: record?.updatedAt || null });
    }
    return out;
  }
  async function currentActiveReviewers() {
    return (await evaluatorRegistry()).filter(e => e.active).map(e => e.reviewerId);
  }
  async function reviewerNames() {
    return Object.fromEntries((await evaluatorRegistry()).map(e => [e.reviewerId, e.name]));
  }
  async function session(request) {
    if (!configured) return null;
    const me = await readSession(cookieValue(request, COOKIE), secret);
    if (!me) return null;
    const record = await evaluatorRecord(me.reviewerId);
    if (record && record.active === false) return null; // desativado perde a sessão
    return me;
  }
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

  async function allReviews() {
    const out = [];
    for (const k of await store.list('reviews/')) {
      const r = await store.get(k); if (r) out.push(r);
    }
    return out.sort((a,b)=>String(a.recordedAt).localeCompare(String(b.recordedAt)));
  }
  async function absorptionRecords() {
    const out = [];
    for (const k of await store.list('absorption/')) {
      const r = await store.get(k); if (r) out.push(r);
    }
    return out.sort((a,b)=>String(a.absorbedAt).localeCompare(String(b.absorbedAt)));
  }
  const ABSORPTION_NOTE = 'Absorção diária às 04:00 America/Sao_Paulo: todo voto novo entra no diário e no candidato, sem esperar 50. Modelo ativo só muda com aprovação do João.';

  // Revelação da opinião do THOR: só depois do voto do próprio avaliador.
  // Sem rating registrado, é “ainda não sabe” — nunca inventar porquê.
  function thorReveal(play) {
    const thor = play?.thor || null;
    if (!thor || !PLAY_RATINGS.has(thor.rating)) return {
      status: 'unknown', rating: null, bestOption: null, reason: null,
      summary: null, source: thor?.source || null,
      message: thor?.unknownReason ||
        'THOR ainda não sabe: não há opinião registrada dele para este lance.' };
    return { status: 'known', rating: thor.rating,
      bestOption: thor.bestOption || null, reason: thor.reason || null,
      summary: thor.summary || null, source: thor.source || null,
      message: thor.reason || thor.summary ||
        'Opinião registrada do THOR, sem justificativa registrada.' };
  }
  const hiddenThor = () => ({ status: 'hidden', rating: null, bestOption: null,
    reason: null, summary: null,
    message: 'Opinião do THOR escondida até confirmares a tua avaliação.' });
  async function publicPlay(play, me) {
    const history = visibleTo(me, await reviewsOf(play.playKey));
    const mine = history.filter(r => r.reviewerId === me.reviewerId);
    const revealed = mine.length > 0;
    return { play: { ...play, thor: revealed ? thorReveal(play) : hiddenThor() },
      reviews: revealed ? history : mine, revealed };
  }

  return async function handler(request) {
    const url = new URL(request.url);
    const route = url.pathname.replace(/^\/api\/thor-review/, '') || '/';
    try {
      // Nomes de exibição pro login mostrar o nome criado (não 'avaliador 3').
      // Só slot+nome de quem está ativo; nenhuma senha/hash/opinião aqui.
      if (route === '/evaluators' && request.method === 'GET') {
        const evaluators = (await evaluatorRegistry()).filter(e => e.active)
          .map(e => ({ reviewerId: e.reviewerId, slot: e.slot, name: e.name }));
        return json({ evaluators });
      }
      if (route === '/login' && request.method === 'POST') {
        if (!configured) return json({ error: 'Avaliação ainda não configurada no servidor.' }, 503);
        const ip = request.headers.get('x-nf-client-connection-ip') || 'local';
        const now = Date.now(), att = attempts.get(ip);
        if (att && att.resetAt > now && att.count >= 8) return json({ error: 'Muitas tentativas. Aguarde.' }, 429);
        const body = await request.json().catch(() => ({}));
        const slot = Number(body.slot);
        const reviewerId = Number.isInteger(slot) && slot >= 1 && slot <= 5 ? 'avaliador-' + slot : null;
        const supplied = typeof body.password === 'string' ? body.password : '';
        const storedEvaluator = reviewerId ? await evaluatorRecord(reviewerId) : null;
        const passwordOk = !!supplied && storedEvaluator?.active !== false && (storedEvaluator?.passwordHash
          ? await verifyPassword(supplied, storedEvaluator.passwordHash)
          : !!passwords[reviewerId] && await secretEqual(supplied, passwords[reviewerId]));
        if (!reviewerId || !passwordOk) {
          attempts.set(ip, { count: (att && att.resetAt > now ? att.count : 0) + 1, resetAt: now + 600000 });
          return json({ error: 'Acesso ou senha incorretos.' }, 401);
        }
        attempts.delete(ip);
        const role = reviewerId === 'avaliador-1' ? 'owner' : 'guest';
        const token = await createSession(secret, reviewerId, role);
        return json({ ok: true, reviewerId, role, name: (await reviewerNames())[reviewerId] || reviewerId }, 200, {
          'Set-Cookie': COOKIE + '=' + token + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + TTL });
      }
      if (route === '/logout' && request.method === 'POST')
        return json({ ok: true }, 200, { 'Set-Cookie': COOKIE + '=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0' });

      const me = await session(request);
      if (!me) return json({ error: 'Sessão necessária.' }, 401);
      if (route === '/me') { const registry = await evaluatorRegistry();
        return json({ reviewerId: me.reviewerId, role: me.role,
          name: registry.find(e => e.reviewerId === me.reviewerId)?.name || me.reviewerId,
          evaluators: registry.filter(e => e.active).map(e => ({ reviewerId: e.reviewerId, slot: e.slot, name: e.name })),
          activeReviewers: registry.filter(e => e.active).map(e => e.reviewerId) }); }
      // Foco secundário configurável pelo João (owner). Persistido versionado,
      // nunca sobrescreve histórico. Só prioriza desafio/diário: sem treino
      // automático, sem tocar modelo ativo/física.
      if (route === '/focus' && request.method === 'GET') {
        const keys = await store.list('config/focus/');
        const saved = keys.length ? await store.get(keys[keys.length - 1]) : null;
        return json({ primaryFocus: PRIMARY_FOCUS, primaryFocusLabel: 'Chute, passe e física da bola',
          secondaryFocus: saved?.secondaryFocus || DEFAULT_SECONDARY_FOCUS,
          secondaryFocusLabel: SECONDARY_FOCUSES[saved?.secondaryFocus] || SECONDARY_FOCUSES[DEFAULT_SECONDARY_FOCUS],
          options: SECONDARY_FOCUSES, configuredBy: saved?.configuredBy || null,
          updatedAt: saved?.updatedAt || null, trainingStarted: false, modelTouched: false });
      }
      if (route === '/focus' && request.method === 'PUT') {
        if (me.role !== 'owner') return json({ error: 'Só o jojos configura o foco secundário.' }, 403);
        const body = await request.json().catch(() => ({}));
        if (!SECONDARY_FOCUSES[body.secondaryFocus]) return json({ error: 'Foco secundário inválido.' }, 400);
        const keys = await store.list('config/focus/');
        const version = keys.length + 1;
        const record = { secondaryFocus: body.secondaryFocus, configuredBy: me.reviewerId,
          updatedAt: new Date().toISOString(), version, trainingStarted: false, modelTouched: false };
        const ok = await store.setNew('config/focus/' + String(version).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, ...record, primaryFocus: PRIMARY_FOCUS,
          secondaryFocusLabel: SECONDARY_FOCUSES[body.secondaryFocus] });
      }

      if (route === '/plays' && request.method === 'GET') {
        const plays = await allPlays();
        const out = [];
        for (const play of plays) {
          const { samples, thor, ...rest } = play;
          const mine = (await reviewsOf(play.playKey))
            .filter(r => r.reviewerId === me.reviewerId);
          out.push({ ...rest, sampleCount: samples?.length || 0,
            thor: mine.length ? thorReveal(play) : hiddenThor(),
            evaluatedByMe: mine.length > 0 });
        }
        return json({ plays: out });
      }
      if (route === '/plays' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário cadastra jogadas.' }, 403);
        const play = validatePlay(await request.json().catch(() => ({})));
        const playKey = await playKeyOf(play);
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
        const view = await publicPlay(play, me);
        return json({ play: view.play, reviews: view.reviews,
          thorReveal: view.revealed ? view.play.thor : null });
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
        const interpretation = interpretReview({ reviewerId: me.reviewerId, rating: clean.rating, comment: clean.comment, references: clean.references, revision, players: play.players || [] });
        const record = { missionId: play.missionId, replayId: play.replayId, matchId: play.matchId, playId: play.playId,
          playKey: play.playKey, frameStart: play.frameStart, frameEnd: play.frameEnd,
          reviewerId: me.reviewerId, revision, recordedAt: new Date().toISOString(),
          ...clean, interpretation };
        const ok = await store.setNew('reviews/' + play.playKey + '/' + me.reviewerId + '/' + String(revision).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito de revisão, tente de novo.' }, 409);
        const allReviews = visibleTo(me, await reviewsOf(play.playKey));
        return json({ ok: true, revision, record,
          thorReveal: thorReveal(play), reviews: allReviews }, 201);
      }
      // Avaliação humana (principal): 5 lances oficiais por dia da memória
      // do THOR, nunca sobrescritos, dias anteriores sempre disponíveis.
      // Check verde = avaliador da sessão avaliou os 5; +Info mostra notas.
      if (route === '/challenges' && request.method === 'GET') {
        const keys = await store.list('challenges/');
        const out = [];
        for (const k of keys) {
          const challenge = await store.get(k);
          if (!challenge) continue;
          const history = await reviewsOf(challenge.playKey);
          const latest = visibleTo(me, REVIEWER_IDS
            .map(id => history.filter(r => r.reviewerId === id).at(-1)).filter(Boolean));
          const evaluatedByMe = latest.some(r => r.reviewerId === me.reviewerId);
          const myRaw = history.filter(r => r.reviewerId === me.reviewerId).at(-1) || null;
          out.push({ ...challenge, evaluatedByMe,
            // Resumo do THOR: minha resposta + opinião dele, só depois do
            // meu voto neste lance (antes: hidden, sem spoiler). myReview é
            // sempre só do avaliador da sessão — privacidade do adm intacta.
            myReview: myRaw ? { rating: myRaw.rating, stars: myRaw.stars,
              comment: myRaw.comment || '', aspects: myRaw.aspects || {},
              playerRatings: myRaw.playerRatings || [],
              revision: myRaw.revision, recordedAt: myRaw.recordedAt } : null,
            thor: evaluatedByMe
              ? thorReveal(await latestPlay(challenge.playKey))
              : hiddenThor(),
            evaluatedCount: latest.length,
            // Independência + privacidade do adm: nota/comentário de outro
            // convidado só depois do meu voto; do adm, convidado nunca vê.
            notes: (evaluatedByMe ? latest : latest.filter(r => r.reviewerId === me.reviewerId))
              .map(r => ({ reviewerId: r.reviewerId, revision: r.revision,
                rating: r.rating, stars: r.stars, comment: r.comment,
                recordedAt: r.recordedAt })) });
        }
        out.sort((a,b)=>a.date.localeCompare(b.date)||String(a.slot||'oficial-18h').localeCompare(String(b.slot||'oficial-18h')));
        const visible = dedupeDailyChallenges(out);
        return json({ challenges: visible, calendar: challengeCalendar(visible, todaySaoPaulo(), (await currentActiveReviewers()).filter(id => canSeeReviewer(me, id)).length) });
      }
      if (route === '/challenges' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário gera desafio diário.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date) return json({ error: 'Desafio precisa de date AAAA-MM-DD.' }, 400);
        const slot = body.slot === undefined ? 'oficial-18h-1' : body.slot;
        if (!CHALLENGE_SLOTS.includes(slot)) return json({ error: 'Slot inválido. Use teste ou oficial-18h-1..5.' }, 400);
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
        const allChallenges = [];
        for (const k of await store.list('challenges/')) { const c=await store.get(k); if(c) allChallenges.push(c); }
        if (allChallenges.some(c=>c.playId===play.playId)) return json({ error:'Experiência já usada em outro desafio; lance nunca repete.' },409);
        if (allChallenges.some(c=>isNearDuplicateExperience({provenance:play.origin}, c)))
          return json({ error:'Lance vizinho da mesma partida já usado (parece a mesma jogada); escolha experiência distinta.' },409);
        const versions = await store.list('plays/' + playKey + '/');
        if (!versions.length) {
          const record = { ...play, playKey, version: 1,
            registeredAt: new Date().toISOString(), registeredBy: me.reviewerId };
          const okPlay = await store.setNew('plays/' + playKey + '/000001.json', record);
          if (!okPlay) return json({ error: 'Conflito ao registrar a jogada do desafio.' }, 409);
        }
        const itemIndex = reviewItemIndex(slot);
        const challenge = { date, slot, itemIndex, dailyTotal: DAILY_REVIEW_COUNT, scheduledTime: isOfficialReviewSlot(slot)?'18:00':null, timezone:'America/Sao_Paulo', label: slot==='teste'?'Desafio de teste #00':'Avaliação humana · lance '+itemIndex+' de '+DAILY_REVIEW_COUNT+' · oficial 18h', playKey, playId: play.playId, title: play.title,
          provenance: play.origin, generatedAt: new Date().toISOString(),
          generator: text(body.generator, 80) || 'thor-daily-challenge-v1' };
        const ok = await store.setNew(challengeKey, challenge);
        if (!ok) {
          const winner = await store.get(challengeKey);
          return json({ ok: true, created: false, challenge: winner });
        }
        return json({ ok: true, created: true, challenge }, 201);
      }
      // --- Bifurcação A/B (secundária; avaliação humana é a principal) ---
      // 3/dia (1 com bola, 1 sem bola, 1 defensiva), 2 por dúvida + 1
      // sorteada que só mede evolução e nunca treina. SEM SPOILER: a escolha
      // do THOR, probabilidade, dúvida, estatísticas dos ramos e qual é a
      // sorteada só aparecem depois do voto confirmado; antes disso a API
      // nem manda esses campos. Voto confirmado trava, nunca é apagado.
      const bifurcationSetOf = async date => store.get('bifurcations/' + date + '.json');
      const bifurcationVotes = async () => {
        const out = [];
        for (const k of await store.list('bifurcation-votes/')) {
          const v = await store.get(k); if (v) out.push(v);
        }
        return out.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
      };
      // Conjunto legado de 5 (v1, já gerado) é TESTE: pode votar, mas
      // nunca treina nem mede evolução.
      // Versões do modelo de preferência (append-only): ativa = última.
      const modelVersions = async () => {
        const out = [];
        for (const k of await store.list('thor-model-versions/')) {
          const v = await store.get(k); if (v) out.push(v);
        }
        return out.sort((a, b) => a.version - b.version);
      };
      const activeModel = async () => (await modelVersions()).at(-1) || null;
      const thorLessons = async () => {
        const out = [];
        for (const k of await store.list('thor-lessons/')) {
          const l = await store.get(k); if (l) out.push(l);
        }
        return out.sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt));
      };
      const attachSimilarLessons = async (item, pub, date) => {
        if (!pub.myVote) return pub;
        const similar = (await thorLessons()).filter(l =>
          l.category === item.category &&
          !(l.date === date && l.itemId === item.itemId)).slice(-2);
        return similar.length ? { ...pub, similarLessons: similar.map(l => ({
          date: l.date, verdict: l.verdict, lesson: l.lesson,
          citation: 'Lição de lance parecido (' + l.date + '): ' + l.lesson })) } : pub;
      };
      const bifurcationReplies = async () => {
        const out = [];
        for (const k of await store.list('bifurcation-replies/')) {
          const r = await store.get(k); if (r) out.push(r);
        }
        return out.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
      };
      const isLegacyBifurcationSet = set => !!set &&
        (set.items?.length !== 3 || set.bifurcationVersion === 'thor-bifurcation-v1' ||
         set.testOnly === true);
      const voteEligibility = (set, item) => isLegacyBifurcationSet(set)
        ? { testOnly: true, measuredOnly: false, trainingEligible: false }
        : { testOnly: false, measuredOnly: !!item.measuredOnly,
            trainingEligible: !!item.trainingEligible };
      const publicBifurcationItem = (item, myVote, set = null) => {
        const eligibility = set ? voteEligibility(set, item)
          : { testOnly: !!item.testOnly, measuredOnly: !!item.measuredOnly,
              trainingEligible: !!item.trainingEligible };
        if (myVote) {
          // Resumo regenerado do estado guardado: conjunto antigo ganha o
          // porquê com números do lance, sem mudar voto nem preferência.
          const specific = bifurcationChoiceExplanation(item);
          const stored = item.thorPreference.explanation || {};
          return { ...item, ...eligibility, myVote,
            thorPreference: specific ? { ...item.thorPreference,
              explanation: { ...stored, ...specific,
                // Versão aprovada já decidiu: resumo/preferência guardados mandam.
                ...(item.thorPreference.modelVersion
                  ? { summary: stored.summary, bestOption: item.thorPreference.preferred }
                  : {}) } }
              : item.thorPreference };
        }
        // mechanicsSignals (parede/trave/fake candidato) só depois do voto:
        // antes seria spoiler do que acontece no lance.
        const { thorPreference, selectionMode, measuredOnly, trainingEligible,
          doubt, score, mechanicsSignals, ...rest } = item;
        return { ...rest, ...eligibility,
          options: item.options.map(({ score, ...o }) => o),
          simulation: { controllerVersion: item.simulation.controllerVersion,
            repetitions: item.simulation.repetitions,
            branches: Object.fromEntries(['A', 'B'].map(branch => [branch, {
              representative: { durationSeconds:
                  item.simulation.branches[branch].representative.durationSeconds,
                frames: item.simulation.branches[branch].representative.frames }
            }])) },
          myVote: null };
      };
      if (route === '/bifurcation' && request.method === 'GET') {
        const date = url.searchParams.get('date');
        const votes = await bifurcationVotes();
        const mine = votes.filter(v => v.reviewerId === me.reviewerId);
        // Evolução só pela sorteada já votada (nunca vaza preferência aberta).
        const measured = mine.filter(v => v.measuredOnly && !v.testOnly);
        const evolution = { measuredVotes: measured.length,
          thorMatchRate: measured.length
            ? measured.filter(v => v.choice === v.thorPreferred).length / measured.length
            : null,
          note: 'Só a bifurcação sorteada mede evolução; ela nunca treina.' };
        if (!date) {
          const sets = [];
          for (const k of await store.list('bifurcations/')) {
            const set = await store.get(k); if (!set) continue;
            sets.push({ date: set.date, items: set.items.length,
              testOnly: isLegacyBifurcationSet(set),
              votedByMe: mine.filter(v => v.date === set.date).length,
              generatedAt: set.generatedAt });
          }
          return json({ sets: sets.sort((a, b) => b.date.localeCompare(a.date)), evolution,
            trainingVotes: visibleTo(me, votes).filter(v => v.trainingEligible && !v.testOnly).length,
            nextAbsorption: '04:00 America/Sao_Paulo', absorptionNote: ABSORPTION_NOTE });
        }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return json({ error: 'Data inválida.' }, 400);
        const set = await bifurcationSetOf(date);
        if (!set) return json({ error: 'Sem bifurcações geradas neste dia.' }, 404);
        return json({ date: set.date, timezone: set.timezone,
          controllerVersion: set.controllerVersion, generatedAt: set.generatedAt,
          quota: set.quota, evolution, testOnly: isLegacyBifurcationSet(set),
          bifurcationVersion: set.bifurcationVersion || null,
          items: await (async () => {
            const lessons = await thorLessons();
            return set.items.map(item => {
              const myVote = mine.find(v => v.date === date && v.itemId === item.itemId) || null;
              const pub = publicBifurcationItem(item, myVote, set);
              if (!myVote) return pub; // lição só pós-voto, sem spoiler
              const similar = lessons.filter(l => l.category === item.category &&
                !(l.date === date && l.itemId === item.itemId)).slice(-2);
              return similar.length ? { ...pub, similarLessons: similar.map(l => ({
                date: l.date, verdict: l.verdict, lesson: l.lesson,
                citation: 'Lição de lance parecido (' + l.date + '): ' + l.lesson })) } : pub;
            });
          })() });
      }
      // Validação completa de um conjunto novo de 3 (cota, distintas,
      // A/B visualmente diferentes, física do motor, origem real).
      // Reusada na publicação e na substituição adm do dia.
      const validateBifurcationSet = async (body, date, includeExistingAsUsed = false) => {
        if (!Array.isArray(body.items) || body.items.length !== 3)
          return { error: 'Bifurcação diária exige date e exatamente 3 itens.', status: 400 };
        const quota = { com_bola: 0, sem_bola: 0, defensiva: 0 };
        let randomCount = 0;
        const itemIds = new Set(), candidateIds = new Set(), playIds = new Set();
        // Experiência já usada em outro dia nunca volta, em nenhuma categoria.
        const usedPlayIds = new Set();
        for (const k of await store.list('bifurcations/')) {
          const other = await store.get(k);
          if (!other || (other.date === date && !includeExistingAsUsed)) continue;
          for (const i of other.items || []) if (i.playId) usedPlayIds.add(i.playId);
        }
        for (const item of body.items) {
          if (!quota.hasOwnProperty(item?.category)) return { error: 'Categoria inválida.', status: 400 };
          quota[item.category]++;
          if (item.selectionMode === 'sorteada') {
            randomCount++;
            if (!item.measuredOnly || item.trainingEligible)
              return { error: 'A sorteada mede evolução e nunca treina.', status: 400 };
          } else if (item.selectionMode !== 'duvida' || !item.trainingEligible || item.measuredOnly)
            return { error: 'Item por dúvida precisa ser elegível a treino.', status: 400 };
          if (!item.itemId || itemIds.has(item.itemId)) return { error: 'itemId inválido ou repetido.', status: 400 };
          itemIds.add(item.itemId);
          if (!item.candidateId || candidateIds.has(item.candidateId) ||
              !item.playId || playIds.has(item.playId) || usedPlayIds.has(item.playId))
            return { error: 'As 3 bifurcações precisam ser experiências distintas e novas.', status: 400 };
          candidateIds.add(item.candidateId); playIds.add(item.playId);
          const near = body.items.some(other => other !== item &&
            other.provenance?.matchKey && other.provenance.matchKey === item.provenance?.matchKey &&
            Number.isFinite(other.provenance.sampleIndex) &&
            Number.isFinite(item.provenance?.sampleIndex) &&
            Math.abs(other.provenance.sampleIndex - item.provenance.sampleIndex) < 240);
          if (near) return { error: 'Lances vizinhos da mesma partida parecem a mesma jogada.', status: 400 };
          const players = item.initialState?.players || [];
          if (players.length !== 6 ||
              players.filter(p => p.team === 'red').length !== 3 ||
              players.filter(p => p.team === 'blue').length !== 3 ||
              !players.some(p => p.id === item.focalPlayerId))
            return { error: 'Estado inicial exige os seis jogadores e o focal.', status: 400 };
          if (!Array.isArray(item.options) || item.options.length !== 2 ||
              item.options[0].id !== 'A' || item.options[1].id !== 'B' ||
              !item.options.every(o => o.label && o.kind &&
                Number.isFinite(o.target?.x) && Number.isFinite(o.target?.y)))
            return { error: 'Opções A/B inválidas.', status: 400 };
          const reps = item.simulation?.repetitions;
          if (!Number.isInteger(reps) || reps < 30 || reps > 100 ||
              !['A', 'B'].every(branch =>
                Array.isArray(item.simulation?.branches?.[branch]?.representative?.frames) &&
                item.simulation.branches[branch].representative.frames.length >= 2 &&
                item.simulation.branches[branch].representative.frames.length <= 121))
            return { error: 'Simulação exige 30–100 repetições e execução representativa A/B.', status: 400 };
          if (!['A', 'B'].includes(item.thorPreference?.preferred) ||
              item.thorPreference?.explanation?.bestOption !== item.thorPreference.preferred ||
              !item.thorPreference?.explanation?.summary)
            return { error: 'Preferência do THOR com melhor opção e porquê ausente.', status: 400 };
          const [optA, optB] = item.options;
          const distinctOptions = optA.kind !== optB.kind ||
            Math.hypot(optA.target.x - optB.target.x, optA.target.y - optB.target.y) >= 40;
          const repA = item.simulation.branches.A.representative;
          const repB = item.simulation.branches.B.representative;
          // Diferença mínima de JSON não basta: A e B precisam divergir
          // VISUALMENTE (bola/focal longe em vários quadros), senão o
          // replay parece o mesmo e o voto não ensina nada.
          let maxDivergence = 0, divergentFrames = 0;
          for (const fa of repA.frames || []) {
            const fb = (repB.frames || []).reduce((best, f) =>
              Math.abs((f.tick ?? 0) - (fa.tick ?? 0)) < Math.abs((best.tick ?? 0) - (fa.tick ?? 0)) ? f : best,
              (repB.frames || [])[0] || {});
            if (Math.abs((fb.tick ?? 0) - (fa.tick ?? 0)) > 6) continue;
            let d = 0;
            const ball = f => Array.isArray(f.ball) ? f.ball : f.ball ? [f.ball.x, f.ball.y] : null;
            const ba = ball(fa), bb = ball(fb);
            if (ba && bb) d = Math.max(d, Math.hypot(ba[0] - bb[0], ba[1] - bb[1]));
            const pos = f => { const r = (f.players || []).find(r =>
              Array.isArray(r) ? r[0] === item.focalPlayerId : r.id === item.focalPlayerId);
              return Array.isArray(r) ? [r[3], r[4]] : r ? [r.x, r.y] : null; };
            const pa = pos(fa), pb = pos(fb);
            if (pa && pb) d = Math.max(d, Math.hypot(pa[0] - pb[0], pa[1] - pb[1]));
            if (d > maxDivergence) maxDivergence = d;
            if (d >= 30) divergentFrames++;
          }
          if (!distinctOptions || maxDivergence < 60 || divergentFrames < 3)
            return { error: 'Ramos A e B precisam divergir visualmente (bola/focal longe em vários quadros); candidato descartado.', status: 400 };
          if (item.simulation.physicsVersion !== 'bazinga-motor-kick-v1' ||
              item.simulation.physics?.kickImpulse !== 7.5 ||
              item.simulation.physics?.kickAngleStep !== 0.16)
            return { error: 'Física da bifurcação precisa seguir o motor (impulso fixo 7,5 e giro 0,16).', status: 400 };
          if (item.provenance?.source !== 'replay-features.jsonl')
            return { error: 'Bifurcação exige origem na memória real do THOR.', status: 400 };
        }
        if (quota.com_bola !== 1 || quota.sem_bola !== 1 || quota.defensiva !== 1 || randomCount !== 1)
          return { error: 'Cota diária é 1 com bola, 1 sem bola, 1 defensiva, com exatamente 1 sorteada.', status: 400 };
        return { ok: true };
      };
      if (route === '/bifurcation' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário gera bifurcações.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date) return json({ error: 'Bifurcação diária exige date e exatamente 3 itens.' }, 400);
        const existing = await bifurcationSetOf(date);
        if (existing) return json({ ok: true, created: false, date, items: existing.items.length });
        const valid = await validateBifurcationSet(body, date);
        if (!valid.ok) return json({ error: valid.error }, valid.status || 400);
        const model = await activeModel();
        const items = body.items.map(item => applyPreferenceModel(item, model));
        const record = { ...body, items, date, testOnly: false,
          modelVersion: model?.versionLabel || 'base',
          registeredAt: new Date().toISOString(),
          registeredBy: me.reviewerId, trainingStarted: false,
          modelTouched: !!model };
        const ok = await store.setNew('bifurcations/' + date + '.json', record);
        if (!ok) return json({ ok: true, created: false, date, items: 3 });
        return json({ ok: true, created: true, date, items: 3 }, 201);
      }
      if (route === '/bifurcation/replace-set' && request.method === 'POST') {
        // Adm substitui o conjunto do dia (ex.: A/B saíram iguais) por 3
        // novas JÁ geradas e validadas aqui (A/B divergem de verdade,
        // experiências novas, nem as do conjunto trocado voltam).
        // Segurança: só owner, confirma digitando a data, conjunto velho
        // arquivado (nunca apagado), e se já houver voto/resumo no dia a
        // troca é recusada (voto confirmado nunca muda de lance).
        if (me.role !== 'owner') return json({ error: 'Só o adm substitui o conjunto do dia.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date || body.confirm !== date)
          return json({ error: 'Confirma digitando a data exata.' }, 400);
        const existing = await bifurcationSetOf(date);
        if (!existing) return json({ error: 'Sem conjunto nesse dia pra substituir; gera pelo fluxo normal.' }, 404);
        const dayVotes = (await bifurcationVotes()).filter(v => v.date === date);
        const daySummaries = await store.list('bifurcation-summaries/' + date + '/');
        if (body.checkOnly === true)
          return json({ ok: true, date, canReplace: !dayVotes.length && !daySummaries.length,
            votes: dayVotes.length, summaries: daySummaries.length,
            items: existing.items?.length || 0,
            playIds: (existing.items || []).map(i => i.playId),
            candidateIds: (existing.items || []).map(i => i.candidateId) });
        if (dayVotes.length || daySummaries.length)
          return json({ error: 'Já tem voto confirmado nesse dia; não troco o conjunto (voto nunca muda de lance).' }, 409);
        const set = body.set;
        if (!set || set.date !== date)
          return json({ error: 'Conjunto novo precisa ter a mesma data.' }, 400);
        const valid = await validateBifurcationSet(set, date, true);
        if (!valid.ok) return json({ error: valid.error }, valid.status || 400);
        const replacedAt = new Date().toISOString();
        const archiveKey = 'bifurcations-replaced/' + date + '/' +
          replacedAt.replaceAll(':', '-') + '-' +
          (await sha(JSON.stringify(existing))).slice(0, 8) + '.json';
        const archived = await store.setNew(archiveKey, { archivedAt: replacedAt,
          replacedBy: me.reviewerId, reason: 'substituicao-adm', set: existing });
        if (!archived) return json({ error: 'Conflito ao arquivar o conjunto velho; nada trocado.' }, 409);
        const model = await activeModel();
        const record = { ...set, items: set.items.map(item =>
            applyPreferenceModel(item, model)), date, testOnly: false,
          modelVersion: model?.versionLabel || 'base',
          registeredAt: replacedAt, registeredBy: me.reviewerId,
          replacedAt, replacesPlayIds: (existing.items || []).map(i => i.playId),
          trainingStarted: false, modelTouched: false };
        await store.delete('bifurcations/' + date + '.json');
        const ok = await store.setNew('bifurcations/' + date + '.json', record);
        if (!ok) {
          await store.setNew('bifurcations/' + date + '.json', existing);
          return json({ error: 'Conflito na troca; conjunto velho restaurado.' }, 409);
        }
        return json({ ok: true, replaced: true, date, items: 3, archiveKey,
          playIds: record.items.map(i => i.playId),
          note: 'Conjunto velho arquivado, 3 novas distintas no ar.' });
      }
      if (route === '/bifurcation/delete-legacy' && request.method === 'POST') {
        // Adm apaga SÓ o conjunto legado de teste (5 itens/v1/testOnly),
        // com confirmação digitando a data. Conjunto novo de 3 nunca apaga
        // por aqui; votos antigos ficam guardados (são teste, fora do treino).
        if (me.role !== 'owner') return json({ error: 'Só o adm apaga o legado.' }, 403);
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.date) ? body.date : null;
        if (!date || body.confirm !== date)
          return json({ error: 'Confirma digitando a data exata.' }, 400);
        const existing = await bifurcationSetOf(date);
        if (!existing) return json({ ok: true, deleted: false, date, reason: 'Nada nesse dia.' });
        if (!isLegacyBifurcationSet(existing))
          return json({ error: 'Esse dia já tem o conjunto novo de 3; não apago.' }, 409);
        await store.delete('bifurcations/' + date + '.json');
        return json({ ok: true, deleted: true, date, items: existing.items?.length || 0,
          note: 'Legado de teste apagado do site; votos antigos preservados fora do treino.' });
      }
      if (route === '/bifurcation/votes' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' ? body.date : '';
        const set = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await bifurcationSetOf(date) : null;
        const item = set?.items.find(i => i.itemId === body.itemId);
        if (!item) return json({ error: 'Bifurcação não encontrada.' }, 404);
        if (!['A', 'B'].includes(body.choice))
          return json({ error: 'Escolhe A ou B antes de confirmar.' }, 400);
        const comment = typeof body.comment === 'string' ? body.comment.slice(0, 4000) : '';
        const voteId = await sha(JSON.stringify([date, item.itemId, me.reviewerId]));
        // Snapshot completo do voto: estado inicial, comandos, sementes e
        // versões guardados pra sempre, sem nome/e-mail (só ID interno).
        const record = { voteId, date, itemId: item.itemId, candidateId: item.candidateId,
          category: item.category, selectionMode: item.selectionMode,
          ...voteEligibility(set, item),
          reviewerId: me.reviewerId, choice: body.choice, comment,
          thorPreferred: item.thorPreference.preferred,
          modelVersion: item.thorPreference.modelVersion || 'base',
          thorProbabilityA: item.thorPreference.probabilityA,
          recordedAt: new Date().toISOString(), locked: true,
          snapshot: { initialState: item.initialState, focalPlayerId: item.focalPlayerId,
            options: item.options, provenance: item.provenance,
            seeds: item.simulation.seeds || [],
            controllerVersion: item.simulation.controllerVersion,
            bifurcationVersion: set.bifurcationVersion || null,
            branchStats: { A: { outcomeCounts: item.simulation.branches.A.outcomeCounts,
                frequentOutcome: item.simulation.branches.A.frequentOutcome },
              B: { outcomeCounts: item.simulation.branches.B.outcomeCounts,
                frequentOutcome: item.simulation.branches.B.frequentOutcome } } } };
        const ok = await store.setNew('bifurcation-votes/' + date + '/' + item.itemId +
          '/' + me.reviewerId + '.json', record);
        if (!ok) return json({ error: 'Voto já confirmado e travado nesta bifurcação.' }, 409);
        return json({ ok: true, vote: record,
          reveal: publicBifurcationItem(item, record, set), candidate: null,
          absorption: { nextRun: '04:00 America/Sao_Paulo', note: ABSORPTION_NOTE } }, 201);
      }
      // Resumo das 3 antes de confirmar: escolhas em rascunho podem mudar;
      // ao confirmar, o resumo vira registro imutável (hash das 3 escolhas)
      // e cada voto trava. Confirmar de novo com escolhas diferentes: 409.
      if (route === '/bifurcation/summary-confirm' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' ? body.date : '';
        const set = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await bifurcationSetOf(date) : null;
        if (!set) return json({ error: 'Sem bifurcações neste dia.' }, 404);
        const choices = Array.isArray(body.choices) ? body.choices : [];
        if (choices.length !== set.items.length ||
            !set.items.every(item => choices.some(c =>
              c.itemId === item.itemId && ['A', 'B'].includes(c.choice))))
          return json({ error: 'Resumo precisa das ' + set.items.length + ' escolhas (A ou B) antes de confirmar.' }, 400);
        const ordered = set.items.map(item => {
          const c = choices.find(x => x.itemId === item.itemId);
          return { itemId: item.itemId, category: item.category, choice: c.choice,
            comment: typeof c.comment === 'string' ? c.comment.slice(0, 4000) : '' };
        });
        const summaryHash = await sha(JSON.stringify([date, me.reviewerId,
          ordered.map(c => [c.itemId, c.choice])]));
        const summaryKey = 'bifurcation-summaries/' + date + '/' + me.reviewerId + '.json';
        const existingSummary = await store.get(summaryKey);
        if (existingSummary && existingSummary.summaryHash !== summaryHash)
          return json({ error: 'Resumo já confirmado e imutável; escolhas não podem mudar.' }, 409);
        const results = [];
        for (const choice of ordered) {
          const item = set.items.find(i => i.itemId === choice.itemId);
          const voteId = await sha(JSON.stringify([date, item.itemId, me.reviewerId]));
          const record = { voteId, date, itemId: item.itemId, candidateId: item.candidateId,
            category: item.category, selectionMode: item.selectionMode,
            ...voteEligibility(set, item),
            reviewerId: me.reviewerId, choice: choice.choice, comment: choice.comment,
            thorPreferred: item.thorPreference.preferred,
          modelVersion: item.thorPreference.modelVersion || 'base',
            thorProbabilityA: item.thorPreference.probabilityA,
            recordedAt: new Date().toISOString(), locked: true, summaryHash,
            snapshot: { initialState: item.initialState, focalPlayerId: item.focalPlayerId,
              options: item.options, provenance: item.provenance,
              seeds: item.simulation.seeds || [],
              controllerVersion: item.simulation.controllerVersion,
              bifurcationVersion: set.bifurcationVersion || null,
              branchStats: { A: { outcomeCounts: item.simulation.branches.A.outcomeCounts,
                  frequentOutcome: item.simulation.branches.A.frequentOutcome },
                B: { outcomeCounts: item.simulation.branches.B.outcomeCounts,
                  frequentOutcome: item.simulation.branches.B.frequentOutcome } } } };
          const created = await store.setNew('bifurcation-votes/' + date + '/' +
            item.itemId + '/' + me.reviewerId + '.json', record);
          if (!created) {
            const prior = await store.get('bifurcation-votes/' + date + '/' +
              item.itemId + '/' + me.reviewerId + '.json');
            if (prior && prior.choice !== choice.choice)
              return json({ error: 'Voto já travado difere do resumo em ' + item.itemId + '.' }, 409);
            results.push({ itemId: item.itemId, created: false, vote: prior });
          } else results.push({ itemId: item.itemId, created: true, vote: record });
        }
        let summary = existingSummary;
        if (!summary) {
          summary = { date, reviewerId: me.reviewerId, choices: ordered, summaryHash,
            confirmedAt: new Date().toISOString(), immutable: true };
          const okSummary = await store.setNew(summaryKey, summary);
          if (!okSummary) {
            summary = await store.get(summaryKey);
            if (summary.summaryHash !== summaryHash)
              return json({ error: 'Resumo já confirmado e imutável.' }, 409);
          }
        }
        return json({ ok: true, summary, results,
          reveal: await Promise.all(set.items.map(item => attachSimilarLessons(item,
            publicBifurcationItem(item,
              results.find(r => r.itemId === item.itemId)?.vote || null, set), date))),
          candidate: null,
          absorption: { nextRun: '04:00 America/Sao_Paulo', note: ABSORPTION_NOTE } }, existingSummary ? 200 : 201);
      }
      // Retrucar o THOR: só DEPOIS do próprio voto (sem spoiler antes),
      // texto livre append-only; entra na absorção das 04:00.
      if (route === '/bifurcation/reply' && request.method === 'POST') {
        const body = await request.json().catch(() => ({}));
        const date = typeof body.date === 'string' ? body.date : '';
        const set = /^\d{4}-\d{2}-\d{2}$/.test(date) ? await bifurcationSetOf(date) : null;
        const item = set?.items.find(i => i.itemId === body.itemId);
        if (!item) return json({ error: 'Bifurcação não encontrada.' }, 404);
        const myVote = (await bifurcationVotes()).find(v =>
          v.date === date && v.itemId === item.itemId && v.reviewerId === me.reviewerId);
        if (!myVote) return json({ error: 'Retrucar só depois de votar (sem spoiler).' }, 403);
        const replyText = typeof body.text === 'string' ? body.text.trim().slice(0, 4000) : '';
        if (!replyText) return json({ error: 'Escreve a retrucada.' }, 400);
        const keys = await store.list('bifurcation-replies/' + date + '/' +
          item.itemId + '/' + me.reviewerId + '/');
        const record = { replyId: await sha(JSON.stringify([date, item.itemId,
            me.reviewerId, keys.length + 1, replyText])),
          date, itemId: item.itemId, category: item.category,
          reviewerId: me.reviewerId, choice: myVote.choice,
          thorPreferred: item.thorPreference.preferred,
          text: replyText, recordedAt: new Date().toISOString(),
          trainingEligible: !!myVote.trainingEligible && !myVote.measuredOnly,
          measuredOnly: !!myVote.measuredOnly, testOnly: !!myVote.testOnly };
        const ok = await store.setNew('bifurcation-replies/' + date + '/' +
          item.itemId + '/' + me.reviewerId + '/' +
          String(keys.length + 1).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito, tenta de novo.' }, 409);
        return json({ ok: true, reply: record,
          absorption: { nextRun: '04:00 America/Sao_Paulo',
            note: 'Retrucada entra na absorção das 04:00.' } }, 201);
      }
      if (route === '/bifurcation/replies' && request.method === 'GET') {
        const date = url.searchParams.get('date'), itemId = url.searchParams.get('itemId');
        const mine = (await bifurcationReplies()).filter(r =>
          r.reviewerId === me.reviewerId &&
          (!date || r.date === date) && (!itemId || r.itemId === itemId));
        return json({ replies: mine });
      }
      // Métricas: concordância entre avaliadores, acerto do THOR contra os
      // votos, evolução só pela sorteada, pendentes e divergência
      // interpretada. Escopo anti-vazamento: itens que o solicitante já
      // votou (pendentes são só contagens).
      if (route === '/bifurcation/metrics' && request.method === 'GET') {
        const votes = await bifurcationVotes();
        const sets = [];
        for (const k of await store.list('bifurcations/')) {
          const set = await store.get(k); if (set) sets.push(set);
        }
        sets.sort((a, b) => a.date.localeCompare(b.date));
        const myKeys = new Set(votes.filter(v => v.reviewerId === me.reviewerId)
          .map(v => v.date + '/' + v.itemId));
        const scoped = visibleTo(me, votes).filter(v => !v.testOnly && myKeys.has(v.date + '/' + v.itemId));
        const byItem = new Map();
        for (const v of scoped) {
          const key = v.date + '/' + v.itemId;
          byItem.set(key, [...(byItem.get(key) || []), v]);
        }
        let pairs = 0, agreeing = 0, unanimous = 0, multi = 0;
        const kappaPairs = [];
        for (const itemVotes of byItem.values()) {
          if (itemVotes.length < 2) continue;
          multi++;
          if (new Set(itemVotes.map(v => v.choice)).size === 1) unanimous++;
          for (let i = 0; i < itemVotes.length; i++)
            for (let j = i + 1; j < itemVotes.length; j++) {
              pairs++;
              if (itemVotes[i].choice === itemVotes[j].choice) agreeing++;
            }
        }
        for (let i = 0; i < REVIEWER_IDS.length; i++)
          for (let j = i + 1; j < REVIEWER_IDS.length; j++) {
            const common = [...byItem.values()].map(itemVotes => [
              itemVotes.find(v => v.reviewerId === REVIEWER_IDS[i]),
              itemVotes.find(v => v.reviewerId === REVIEWER_IDS[j])]).filter(([a, b]) => a && b);
            if (common.length < 2) continue;
            const po = common.filter(([a, b]) => a.choice === b.choice).length / common.length;
            const pA1 = common.filter(([a]) => a.choice === 'A').length / common.length;
            const pA2 = common.filter(([, b]) => b.choice === 'A').length / common.length;
            const pe = pA1 * pA2 + (1 - pA1) * (1 - pA2);
            kappaPairs.push({ reviewers: [REVIEWER_IDS[i], REVIEWER_IDS[j]],
              items: common.length, agreement: po,
              kappa: pe >= 1 ? null : (po - pe) / (1 - pe) });
          }
        const thorBy = keyOf => {
          const groups = {};
          for (const v of scoped) {
            const key = keyOf(v);
            groups[key] = groups[key] || { votes: 0, thorMatch: 0 };
            groups[key].votes++;
            if (v.choice === v.thorPreferred) groups[key].thorMatch++;
          }
          for (const g of Object.values(groups))
            g.thorAccuracy = g.votes ? g.thorMatch / g.votes : null;
          return groups;
        };
        const measuredByDate = {};
        for (const v of scoped.filter(v => v.measuredOnly)) {
          measuredByDate[v.date] = measuredByDate[v.date] || { votes: 0, thorMatch: 0 };
          measuredByDate[v.date].votes++;
          if (v.choice === v.thorPreferred) measuredByDate[v.date].thorMatch++;
        }
        let cumVotes = 0, cumMatch = 0;
        const evolution = Object.entries(measuredByDate).sort(([a], [b]) => a.localeCompare(b))
          .map(([date, g]) => { cumVotes += g.votes; cumMatch += g.thorMatch;
            return { date, ...g, thorAccuracy: g.thorMatch / g.votes,
              cumulativeAccuracy: cumMatch / cumVotes }; });
        const pending = {};
        for (const id of (await currentActiveReviewers()).filter(id => me.role === 'owner' || id === me.reviewerId)) {
          const done = new Set(votes.filter(v => v.reviewerId === id)
            .map(v => v.date + '/' + v.itemId));
          const missing = sets.flatMap(set => set.items
            .filter(item => !done.has(set.date + '/' + item.itemId))
            .map(item => ({ date: set.date, itemId: item.itemId, category: item.category })));
          pending[id] = { pendingCount: missing.length, pending: missing.slice(0, 100) };
        }
        const divergence = [];
        for (const set of sets) for (const item of set.items) {
          const itemVotes = byItem.get(set.date + '/' + item.itemId) || [];
          if (itemVotes.length < 2) continue;
          const reading = interpretDivergence({ itemId: item.itemId, votes: itemVotes,
            players: (item.initialState?.players || []).map(p => ({
              key: p.id, team: p.team, role: p.role, label: p.label })) });
          if (reading.divergent || reading.comparisons.length)
            divergence.push({ date: set.date, category: item.category, ...reading });
        }
        const trainingVotes = visibleTo(me, votes).filter(v => v.trainingEligible && !v.testOnly).length;
        return json({ scope: 'itens já votados pelo solicitante; pendentes são contagens',
          activeReviewers: (await currentActiveReviewers()).filter(id => canSeeReviewer(me, id)),
          concordance: { itemsWithMultipleVotes: multi, pairs, agreeing,
            agreementRate: pairs ? agreeing / pairs : null,
            unanimousRate: multi ? unanimous / multi : null, kappaPairs },
          thorAccuracy: { overall: thorBy(() => 'geral').geral ||
              { votes: 0, thorMatch: 0, thorAccuracy: null },
            byCategory: thorBy(v => v.category),
            bySelectionMode: thorBy(v => v.selectionMode),
            note: 'Acerto contra o voto humano registrado, não verdade absoluta.' },
          evolution, pending, divergence,
          trainingVotes, nextAbsorption: '04:00 America/Sao_Paulo', absorptionNote: ABSORPTION_NOTE,
          trainingStarted: false, modelTouched: false });
      }
      if (route === '/bifurcation/candidates' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê candidatos de aprendizado.' }, 403);
        const out = [];
        for (const k of await store.list('bifurcation-candidates/')) {
          const c = await store.get(k); if (c) out.push(c);
        }
        const approvals = [];
        for (const k of await store.list('bifurcation-approvals/')) {
          const a = await store.get(k); if (a) approvals.push(a);
        }
        const versions = await modelVersions();
        return json({ candidates: out.map(c => ({ ...c,
            approval: approvals.find(a => a.candidateId === c.candidateId) || null })),
          activeModel: versions.at(-1) || null, modelVersions: versions,
          sorteadaBeforeAfter: sorteadaBeforeAfter(await bifurcationVotes(), versions) });
      }
      if (route === '/bifurcation/candidates/approve' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o João aprova candidato.' }, 403);
        const body = await request.json().catch(() => ({}));
        const candidate = typeof body.candidateId === 'string'
          ? await store.get('bifurcation-candidates/' + body.candidateId + '.json') : null;
        if (!candidate) return json({ error: 'Candidato não encontrado.' }, 404);
        const weights = candidate.preferenceWeights ||
          derivePreferenceWeights(await bifurcationVotes());
        const versions = await modelVersions();
        const version = versions.length + 1;
        const model = { version, versionLabel: 'v' + version,
          candidateId: candidate.candidateId, weights: weights.weights,
          votesUsed: weights.votesUsed, status: 'active',
          previousVersion: versions.at(-1)?.versionLabel || 'base',
          approvedBy: me.reviewerId, approvedAt: new Date().toISOString(),
          note: 'Versão nova aprovada pelo João: influencia a decisão dos próximos conjuntos. Rollback volta sem apagar histórico.' };
        const approval = { candidateId: candidate.candidateId, approvedBy: me.reviewerId,
          approvedAt: model.approvedAt, appliedToModel: true,
          modelVersion: model.versionLabel,
          note: 'Aprovado e aplicado como ' + model.versionLabel + '.' };
        const ok = await store.setNew('bifurcation-approvals/' + candidate.candidateId + '.json', approval);
        if (!ok) return json({ error: 'Candidato já aprovado.' }, 409);
        const okModel = await store.setNew('thor-model-versions/' +
          String(version).padStart(6, '0') + '.json', model);
        if (!okModel) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, approval, model }, 201);
      }
      if (route === '/bifurcation/model' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê o modelo.' }, 403);
        const versions = await modelVersions();
        return json({ activeModel: versions.at(-1) || null, modelVersions: versions,
          sorteadaBeforeAfter: sorteadaBeforeAfter(await bifurcationVotes(), versions) });
      }
      if (route === '/bifurcation/model/rollback' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o João faz rollback.' }, 403);
        const versions = await modelVersions();
        if (!versions.length) return json({ error: 'Sem versão aprovada pra voltar.' }, 409);
        const body = await request.json().catch(() => ({}));
        const target = Number.isInteger(body.toVersion)
          ? versions.find(v => v.version === body.toVersion)
          : versions.at(-2) || null;
        const version = versions.length + 1;
        const model = { version, versionLabel: 'v' + version,
          candidateId: target?.candidateId || null,
          weights: target?.weights || {}, votesUsed: target?.votesUsed || 0,
          status: 'active', rollbackOf: versions.at(-1).versionLabel,
          rollbackTo: target?.versionLabel || 'base',
          previousVersion: versions.at(-1).versionLabel,
          approvedBy: me.reviewerId, approvedAt: new Date().toISOString(),
          note: 'Rollback do João pra ' + (target?.versionLabel || 'base') +
            '; histórico preservado, próximos conjuntos usam esta versão.' };
        const ok = await store.setNew('thor-model-versions/' +
          String(version).padStart(6, '0') + '.json', model);
        if (!ok) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, model }, 201);
      }
      // Sincronização VPS + repositório privado de dados: exportação só do
      // proprietário; confirmação de publicação é registro append-only, o
      // voto em si nunca é editado nem apagado.
      if (route === '/bifurcation/votes/export' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário exporta votos.' }, 403);
        const votes = await bifurcationVotes();
        const synced = new Map();
        for (const k of await store.list('bifurcation-sync/')) {
          const ack = await store.get(k);
          if (ack) synced.set(ack.voteId, ack);
        }
        return json({ votes: votes.map(v => ({ ...v, sync: synced.get(v.voteId) || null })) });
      }
      if (route === '/bifurcation/votes/sync-ack' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o proprietário confirma sincronização.' }, 403);
        const body = await request.json().catch(() => ({}));
        const voteId = text(body.voteId, 80), repoCommit = text(body.repoCommit, 80);
        if (!voteId || !repoCommit) return json({ error: 'sync-ack exige voteId e repoCommit.' }, 400);
        const votes = await bifurcationVotes();
        if (!votes.some(v => v.voteId === voteId)) return json({ error: 'Voto não encontrado.' }, 404);
        const ack = { voteId, repoCommit, verifiedAt: new Date().toISOString(),
          verifiedBy: me.reviewerId };
        const keys = await store.list('bifurcation-sync/' + voteId + '/');
        const ok = await store.setNew('bifurcation-sync/' + voteId + '/' +
          String(keys.length + 1).padStart(6, '0') + '.json', ack);
        if (!ok) return json({ error: 'Conflito de sincronização, tente de novo.' }, 409);
        return json({ ok: true, ack }, 201);
      }
      // --- Adm (só jojos): avaliadores, avaliações do kun, absorção ---
      // Página de modelos é só do adm. Kun não vê adm nem modelos: estas
      // rotas são 403 pra guest e a borda bloqueia /hbr2-modelos.html.
      if (route === '/admin/evaluators' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê os avaliadores.' }, 403);
        const evaluators = await evaluatorRegistry();
        return json({ evaluators, limit: 5, total: evaluators.length,
          canCreate: evaluators.length < 5 });
      }
      if (route === '/admin/evaluators' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) cria avaliador.' }, 403);
        const body = await request.json().catch(() => ({}));
        const name = text(body.name, 60);
        const password = typeof body.password === 'string' ? body.password : '';
        if (!name) return json({ error: 'Nome do avaliador é obrigatório.' }, 400);
        if (password.length < 12) return json({ error: 'Senha precisa de pelo menos 12 caracteres.' }, 400);
        const registry = await evaluatorRegistry();
        if (registry.length >= 5) return json({ error: 'Limite de 5 avaliadores atingido.' }, 409);
        if (registry.some(e => e.name.toLowerCase() === name.toLowerCase()))
          return json({ error: 'Já existe avaliador com esse nome.' }, 409);
        const slot = REVIEWER_IDS.findIndex(id => !registry.some(e => e.reviewerId === id));
        if (slot < 0) return json({ error: 'Limite de 5 avaliadores atingido.' }, 409);
        const reviewerId = REVIEWER_IDS[slot];
        const record = { reviewerId, slot: slot + 1, name, active: true,
          passwordHash: await hashPassword(password),
          createdBy: me.reviewerId, createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(), version: 1 };
        const ok = await store.setNew('evaluators/' + reviewerId + '/000001.json', record);
        if (!ok) return json({ error: 'Conflito ao criar avaliador, tente de novo.' }, 409);
        const { passwordHash, ...safe } = record;
        return json({ ok: true, evaluator: { ...safe, role: 'guest', source: 'adm' },
          loginHint: 'Entra na avaliação escolhendo o acesso ' + (slot + 1) + ' (' + name + ') com a senha criada.' }, 201);
      }
      const evaluatorActiveMatch = route.match(/^\/admin\/evaluators\/(avaliador-[1-5])\/active$/);
      if (evaluatorActiveMatch && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) ativa/desativa avaliador.' }, 403);
        const reviewerId = evaluatorActiveMatch[1];
        if (reviewerId === 'avaliador-1')
          return json({ error: 'O adm (jojos) não pode ser desativado.' }, 400);
        const body = await request.json().catch(() => ({}));
        if (typeof body.active !== 'boolean') return json({ error: 'Informe active true ou false.' }, 400);
        const registry = await evaluatorRegistry();
        const current = registry.find(e => e.reviewerId === reviewerId);
        if (!current) return json({ error: 'Avaliador não encontrado.' }, 404);
        const previous = await evaluatorRecord(reviewerId);
        const version = (await store.list('evaluators/' + reviewerId + '/')).length + 1;
        const record = { ...(previous || {}), reviewerId, slot: current.slot,
          name: current.name, active: body.active,
          createdBy: previous?.createdBy || me.reviewerId,
          createdAt: previous?.createdAt || new Date().toISOString(),
          updatedBy: me.reviewerId, updatedAt: new Date().toISOString(), version };
        const ok = await store.setNew('evaluators/' + reviewerId + '/' +
          String(version).padStart(6, '0') + '.json', record);
        if (!ok) return json({ error: 'Conflito de versão, tente de novo.' }, 409);
        return json({ ok: true, evaluator: { reviewerId, slot: current.slot,
          name: current.name, active: body.active, role: current.role,
          source: current.source, updatedAt: record.updatedAt } });
      }
      // Adm vê avaliações dos outros (kun) só nos lances/itens em que o
      // próprio jojos já votou — antes disso, nada (sem spoiler pra ele).
      if (route === '/admin/reviews' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê as avaliações dos outros.' }, 403);
        const plays = await allPlays();
        const reviews = await allReviews();
        const names = await reviewerNames();
        const myPlayKeys = new Set(reviews.filter(r => r.reviewerId === me.reviewerId).map(r => r.playKey));
        const playByKey = new Map(plays.map(p => [p.playKey, p]));
        const latestByPlayReviewer = new Map();
        for (const r of reviews) latestByPlayReviewer.set(r.playKey + '/' + r.reviewerId, r);
        const humanReviews = [...latestByPlayReviewer.values()]
          .filter(r => r.reviewerId !== me.reviewerId && myPlayKeys.has(r.playKey))
          .map(r => ({ playKey: r.playKey, playId: r.playId,
            title: playByKey.get(r.playKey)?.title || null,
            reviewerId: r.reviewerId, reviewerName: names[r.reviewerId] || r.reviewerId, rating: r.rating, stars: r.stars,
            aspects: r.aspects, playerRatings: r.playerRatings,
            comment: r.comment, recordedAt: r.recordedAt, revision: r.revision }));
        const votes = await bifurcationVotes();
        const myItems = new Set(votes.filter(v => v.reviewerId === me.reviewerId)
          .map(v => v.date + '/' + v.itemId));
        const bifurcation = votes
          .filter(v => v.reviewerId !== me.reviewerId && myItems.has(v.date + '/' + v.itemId))
          .map(v => ({ date: v.date, itemId: v.itemId, category: v.category,
            reviewerId: v.reviewerId, reviewerName: names[v.reviewerId] || v.reviewerId, choice: v.choice, comment: v.comment,
            recordedAt: v.recordedAt, testOnly: !!v.testOnly }));
        return json({ humanReviews, bifurcationVotes: bifurcation,
          rule: 'Só aparece depois do voto do jojos no mesmo lance/item.' });
      }
      // Botão adm "Ver comentários dos avaliadores": só o jojos, só opinião
      // HUMANA dos outros (avaliação + bifurcação), mesmo antes de ele votar.
      // Nenhum campo do THOR entra aqui — sem spoiler da opinião dele.
      // Convidado (kun e cia) recebe 403 e nunca vê comentário do adm.
      if (route === '/admin/comments' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê os comentários dos avaliadores.' }, 403);
        const names = await reviewerNames();
        const plays = await allPlays();
        const playByKey = new Map(plays.map(p => [p.playKey, p]));
        const latest = new Map();
        for (const r of await allReviews()) latest.set(r.playKey + '/' + r.reviewerId, r);
        const humanReviews = [...latest.values()]
          .filter(r => r.reviewerId !== me.reviewerId)
          .map(r => ({ kind: 'avaliacao', playKey: r.playKey, playId: r.playId,
            title: playByKey.get(r.playKey)?.title || null,
            reviewerId: r.reviewerId, reviewerName: names[r.reviewerId] || r.reviewerId,
            rating: r.rating, stars: r.stars, aspects: r.aspects,
            playerRatings: r.playerRatings, comment: r.comment,
            recordedAt: r.recordedAt, revision: r.revision }))
          .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
        const bifVotes = (await bifurcationVotes())
          .filter(v => v.reviewerId !== me.reviewerId)
          .map(v => ({ kind: 'bifurcacao', date: v.date, itemId: v.itemId,
            category: v.category, reviewerId: v.reviewerId,
            reviewerName: names[v.reviewerId] || v.reviewerId,
            choice: v.choice, comment: v.comment, recordedAt: v.recordedAt,
            testOnly: !!v.testOnly }))
          .sort((a, b) => String(b.recordedAt).localeCompare(String(a.recordedAt)));
        return json({ humanReviews, bifurcationVotes: bifVotes,
          rule: 'Só adm. Só comentários humanos; opinião do THOR não entra aqui.' });
      }
      // Absorção diária 04:00 America/Sao_Paulo (timer na VPS chama esta
      // rota como adm): todo voto novo de avaliação + bifurcação entra no
      // diário de aprendizado e no candidato, sem esperar 50. Sorteada
      // nunca treina; legado de teste fora; modelo ativo intacto.
      if (route === '/absorption' && request.method === 'GET') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) vê o diário de aprendizado.' }, 403);
        const records = await absorptionRecords();
        return json({ schedule: '04:00 America/Sao_Paulo', note: ABSORPTION_NOTE,
          diary: records.map(r => r.diary), absorptions: records,
          latestCandidate: records.at(-1)?.candidate || null });
      }
      if (route === '/absorption/run' && request.method === 'POST') {
        if (me.role !== 'owner') return json({ error: 'Só o adm (jojos) roda a absorção.' }, 403);
        const previous = await absorptionRecords();
        const absorbedReviewKeys = new Set(previous.flatMap(r => r.absorbedReviewKeys || []));
        const absorbedVoteIds = new Set(previous.flatMap(r => r.absorbedVoteIds || []));
        const absorbedReplyIds = new Set(previous.flatMap(r => r.absorbedReplyIds || []));
        const reviews = await allReviews();
        const latestByPlayReviewer = new Map();
        for (const r of reviews) latestByPlayReviewer.set(r.playKey + '/' + r.reviewerId, r);
        const reviewKey = r => r.playKey + '/' + r.reviewerId + '/' + r.revision;
        const newReviews = [...latestByPlayReviewer.values()]
          .filter(r => !absorbedReviewKeys.has(reviewKey(r)));
        const votes = await bifurcationVotes();
        const newVotes = votes.filter(v => v.trainingEligible && !v.testOnly &&
          !v.measuredOnly && !absorbedVoteIds.has(v.voteId));
        const newReplies = (await bifurcationReplies())
          .filter(r => !r.testOnly && !absorbedReplyIds.has(r.replyId));
        const reviewedKeys0 = new Set(previous.flatMap(r => r.reviewedKeys || []));
        const hasUnreviewed = votes.some(v => v.comment?.trim() &&
          !reviewedKeys0.has('vote:' + v.voteId));
        if (!newReviews.length && !newVotes.length && !newReplies.length && !hasUnreviewed)
          return json({ ok: true, created: false,
            message: 'Nada novo pra absorver; diário sem duplicar.',
            latestCandidate: previous.at(-1)?.candidate || null });
        const themeCounts = {}, aspectCounts = {}, ratingCounts = {};
        let starsSum = 0;
        for (const r of newReviews) {
          ratingCounts[r.rating] = (ratingCounts[r.rating] || 0) + 1;
          starsSum += r.stars || 0;
          for (const [aspect, value] of Object.entries(r.aspects || {})) {
            aspectCounts[aspect] = aspectCounts[aspect] || {};
            aspectCounts[aspect][value] = (aspectCounts[aspect][value] || 0) + 1;
          }
          for (const o of r.interpretation?.observations || [])
            themeCounts[o.topic] = (themeCounts[o.topic] || 0) + 1;
        }
        const byCategory = {};
        for (const v of newVotes) {
          byCategory[v.category] = byCategory[v.category] || { votes: 0, thorMatch: 0 };
          byCategory[v.category].votes++;
          if (v.choice === v.thorPreferred) byCategory[v.category].thorMatch++;
        }
        const totalReviews = previous.reduce((n, r) => n + (r.counts?.reviews || 0), 0) + newReviews.length;
        const totalVotes = previous.reduce((n, r) => n + (r.counts?.bifurcationVotes || 0), 0) + newVotes.length;
        const date = todaySaoPaulo();
        const [y, m, d] = date.split('-');
        const topThemes = Object.entries(themeCounts).sort((a, b) => b[1] - a[1]).slice(0, 5)
          .map(([topic, count]) => topic + ' (' + count + 'x)');
        // Diário em fala normal: o que entrou, onde concordou/divergiu e
        // o que os comentários ensinaram — sem fingir aprendizado medido.
        const commentText = [...newReviews, ...newVotes, ...newReplies]
          .map(x => String(x.comment || x.text || '')).join(' \n').toLowerCase();
        const mechThemes = [
          [/fake|finta|engano/, 'fake shot/finta'],
          [/parede|tabela na parede/, 'drible/tabela na parede'],
          [/trave/, 'bola na trave'],
          [/extra|extrapolat/, 'extrapolation (extra 200)'],
          [/contra[- ]?ataque/, 'contra-ataque'],
          [/cobertura|cobrir/, 'cobertura'],
          [/press[aã]o|pressiona/, 'pressão'],
          [/goleiro|\bgk\b/, 'posicionamento do GK'],
          [/volante|\bvl\b/, 'função do VL'],
          [/piv[oô]|\bpv\b/, 'função do PV']
        ].filter(([re]) => re.test(commentText)).map(([, label]) => label);
        const lessons = [];
        if (newReviews.length) lessons.push('Absorvi ' + newReviews.length +
          ' avaliação(ões) humana(s), nota média ' +
          (starsSum / newReviews.length).toFixed(1) + '/5' +
          (topThemes.length ? '. O que mais me ensinaram: ' + topThemes.join(', ') : '') + '.');
        if (newVotes.length) {
          const match = newVotes.filter(v => v.choice === v.thorPreferred).length;
          lessons.push('Nas bifurcações, concordaram comigo em ' + match + ' de ' +
            newVotes.length + ' (' + Object.entries(byCategory)
              .map(([c, g]) => c.replace('_', ' ') + ' ' + g.thorMatch + '/' + g.votes)
              .join(', ') + '). Onde divergiram, o comentário de vocês pesa mais que minha nota.');
        }
        if (mechThemes.length) lessons.push('Nos comentários apareceu: ' +
          mechThemes.join(', ') + '. Fake shot e uso de cliente/OS eu não consigo ' +
          'confirmar pelo replay — guardo como ensino de vocês, não como fato medido.');
        if (newReplies.length) lessons.push('Li ' + newReplies.length +
          ' retrucada(s) de vocês depois do voto — texto entra no candidato, ' +
          'não vira verdade sozinho.');
        lessons.push('Minha visão nova ficou no candidato, esperando aprovação do João. ' +
          'Modelo ativo não mudou sozinho.');
        // Revisão junto da absorção 04:00 (sem horário separado): confere
        // comentário/retrucada, veredito e lição guardada pra citar depois.
        const reviewedKeys = new Set(previous.flatMap(r => r.reviewedKeys || []));
        const reviewEntries = [
          ...votes.filter(v => v.comment?.trim()).map(v => ({
            key: 'vote:' + v.voteId, date: v.date, itemId: v.itemId,
            category: v.category, reviewerId: v.reviewerId, choice: v.choice,
            thorPreferred: v.thorPreferred, text: v.comment })),
          ...(await bifurcationReplies()).map(r => ({
            key: 'reply:' + r.replyId, date: r.date, itemId: r.itemId,
            category: r.category, reviewerId: r.reviewerId, choice: r.choice,
            thorPreferred: r.thorPreferred, text: r.text }))
        ].filter(e => !reviewedKeys.has(e.key));
        const verdicts = [];
        for (const entry of reviewEntries) {
          const set = await bifurcationSetOf(entry.date);
          const item = set?.items.find(i => i.itemId === entry.itemId) || null;
          const reading = reviewComment({ text: entry.text, choice: entry.choice,
            thorPreferred: entry.thorPreferred, item });
          const verdict = { ...entry, ...reading,
            reviewedAt: new Date().toISOString(),
            verdictLabel: reading.verdict === 'tinha_razao' ? 'tinha razão'
              : reading.verdict === 'nao_tinha_razao' ? 'não tinha razão'
              : 'não confere' };
          verdicts.push(verdict);
          await store.setNew('thor-lessons/' + entry.date + '-' + entry.itemId +
            '-' + entry.reviewerId + '-' +
            (await sha(entry.key)).slice(0, 8) + '.json', verdict);
        }
        if (verdicts.length) lessons.push('Conferi os comentários: ' +
          verdicts.map(v => v.itemId + ' — ' + v.verdictLabel + '. ' + v.reason).join(' '));
        const preferenceWeights = derivePreferenceWeights(votes);
        const candidate = { candidateId: 'absorcao-' + date + '-' + (previous.length + 1),
          status: 'aguardando_aprovacao_do_joao', appliedToModel: false,
          preferenceWeights,
          trainingStarted: false, modelTouched: false,
          totalAbsorbedReviews: totalReviews, totalAbsorbedBifurcationVotes: totalVotes,
          note: ABSORPTION_NOTE };
        const record = { absorptionId: candidate.candidateId, date,
          schedule: '04:00 America/Sao_Paulo', absorbedAt: new Date().toISOString(),
          absorbedBy: me.reviewerId,
          counts: { reviews: newReviews.length, bifurcationVotes: newVotes.length,
            replies: newReplies.length },
          ratingCounts, aspectCounts, themeCounts, byCategory,
          absorbedReviewKeys: newReviews.map(reviewKey),
          absorbedVoteIds: newVotes.map(v => v.voteId),
          absorbedReplyIds: newReplies.map(r => r.replyId),
          reviewedKeys: reviewEntries.map(e => e.key), verdicts,
          replies: newReplies.map(r => ({ replyId: r.replyId, date: r.date,
            itemId: r.itemId, reviewerId: r.reviewerId, text: r.text })),
          diary: { date, title: d + '/' + m + '/' + y + ' — aprendi', lessons },
          candidate, trainingStarted: false, modelTouched: false };
        const ok = await store.setNew('absorption/' + String(previous.length + 1).padStart(6, '0') +
          '-' + record.absorptionId + '.json', record);
        if (!ok) return json({ error: 'Conflito de absorção, tente de novo.' }, 409);
        await store.setNew('bifurcation-candidates/' + candidate.candidateId + '.json',
          { ...candidate, trainingVotes: totalVotes, createdAt: record.absorbedAt });
        return json({ ok: true, created: true, absorption: record }, 201);
      }
      if (route === '/report' && request.method === 'GET') {
        const plays = await allPlays();
        const perPlay = [], themeCounts = {}, candidates = [];
        for (const play of plays) {
          const history = visibleTo(me, await reviewsOf(play.playKey));
          if (!history.some(r => r.reviewerId === me.reviewerId)) continue;
          const latest = REVIEWER_IDS.map(id => history.filter(r => r.reviewerId === id).at(-1)).filter(Boolean);
          const analysis = latest.length ? analyzePlay({ missionId: play.missionId, playId: play.playId,
            decision: play.thor ? { summary: play.thor.summary, rating: play.thor.rating, expectedEvidence: play.thor.expectedEvidence } : null,
            evidence: play.evidence || [], reviews: latest.map(r => ({ ...r, players: play.players || [] })) }) : null;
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
            matchId: play.matchId, playId: play.playId, title: play.title, thor: thorReveal(play),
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
