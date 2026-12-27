import fs from 'node:fs';
import path from 'node:path';
import { randomBytes, randomUUID, createHash, timingSafeEqual } from 'node:crypto';

const MAX_PROFILES = 25_000;
const MAX_RUNS = 100_000;
const VALID_BOARDS = new Set([
  'infinite-global', 'daily-challenge', 'challenge-global',
  'fixed-1', 'fixed-2', 'fixed-3', 'fixed-4', 'fixed-5'
]);

function hashToken(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}
function constantTimeMatch(raw, storedHash) {
  if (!raw || !storedHash) return false;
  const a = Buffer.from(hashToken(raw), 'hex');
  const b = Buffer.from(storedHash, 'hex');
  return a.length === b.length && timingSafeEqual(a, b);
}
function cleanDisplayName(value) {
  return String(value || '')
    .normalize('NFKC')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}
function emptyStats() {
  return {
    matchesPlayed: 0,
    totalWins: 0,
    totalPoints: 0,
    hardMatches: 0,
    fixedChallengesWon: 0,
    infiniteSessions: 0,
    infiniteWins: 0,
    bestScore: 0,
    lastPlayedAt: 0
  };
}
function safeAdd(left, right) {
  return Math.min(Number.MAX_SAFE_INTEGER, (Number(left) || 0) + (Number(right) || 0));
}
function normalizeStats(value) {
  const result = emptyStats();
  for (const key of Object.keys(result)) {
    const number = Number(value?.[key]);
    result[key] = Number.isSafeInteger(number) && number >= 0 ? number : 0;
  }
  return result;
}
function addRunStats(profile, run) {
  const stats = normalizeStats(profile.stats);
  const matchesInRun = run.board === 'challenge-global' ? Number(run.wins) || 5 : 1;
  stats.matchesPlayed = safeAdd(stats.matchesPlayed, matchesInRun);
  stats.totalWins = safeAdd(stats.totalWins, run.wins);
  stats.totalPoints = safeAdd(stats.totalPoints, run.score);
  stats.bestScore = Math.max(stats.bestScore, Number(run.score) || 0);
  if (run.hard) stats.hardMatches = safeAdd(stats.hardMatches, matchesInRun);
  if (run.board === 'challenge-global') {
    stats.fixedChallengesWon = safeAdd(stats.fixedChallengesWon, run.wins);
  } else if (String(run.board).startsWith('fixed-') && Number(run.wins) > 0) {
    stats.fixedChallengesWon = safeAdd(stats.fixedChallengesWon, 1);
  }
  if (run.board === 'infinite-global') {
    stats.infiniteSessions = safeAdd(stats.infiniteSessions, 1);
    stats.infiniteWins = safeAdd(stats.infiniteWins, run.wins);
  }
  stats.lastPlayedAt = Math.max(stats.lastPlayedAt, Number(run.finishedAt) || 0);
  profile.stats = stats;
}
function mergeStats(target, source) {
  const a = normalizeStats(target);
  const b = normalizeStats(source);
  return {
    matchesPlayed: safeAdd(a.matchesPlayed, b.matchesPlayed),
    totalWins: safeAdd(a.totalWins, b.totalWins),
    totalPoints: safeAdd(a.totalPoints, b.totalPoints),
    hardMatches: safeAdd(a.hardMatches, b.hardMatches),
    fixedChallengesWon: safeAdd(a.fixedChallengesWon, b.fixedChallengesWon),
    infiniteSessions: safeAdd(a.infiniteSessions, b.infiniteSessions),
    infiniteWins: safeAdd(a.infiniteWins, b.infiniteWins),
    bestScore: Math.max(a.bestScore, b.bestScore),
    lastPlayedAt: Math.max(a.lastPlayedAt, b.lastPlayedAt)
  };
}
function publicProfile(profile) {
  return {
    id: profile.id,
    displayName: profile.displayName,
    nicknameSet: profile.nicknameSet !== false,
    provider: profile.provider,
    createdAt: profile.createdAt,
    stats: normalizeStats(profile.stats),
    bests: { ...profile.bests }
  };
}
function isoWeekKey(date = new Date()) {
  const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((day - yearStart) / 86400000) + 1) / 7);
  return day.getUTCFullYear() + '-W' + String(week).padStart(2, '0');
}
function saoPauloDateKey(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return values.year + '-' + values.month + '-' + values.day;
}
function boardStorageKey(board, now = new Date()) {
  if (board === 'infinite-weekly') return 'infinite-weekly:' + isoWeekKey(now);
  if (board === 'daily-challenge') return 'daily-challenge:' + saoPauloDateKey(now);
  return board;
}

export function createChallengeRankingStore(dataDir) {
  const file = path.join(dataDir, 'challenge-ranking.json');
  const profiles = new Map();
  const runs = new Map();
  const tokenIndex = new Map();
  const googleIndex = new Map();
  let ready = true;
  let migratedGuestProfiles = false;

  function persist() {
    fs.mkdirSync(dataDir, { recursive: true });
    const snapshot = {
      version: 2,
      profiles: Array.from(profiles.values()),
      runs: Array.from(runs.values()).slice(-MAX_RUNS)
    };
    const temporary = file + '.tmp';
    fs.writeFileSync(temporary, JSON.stringify(snapshot), { mode: 0o600 });
    fs.renameSync(temporary, file);
  }

  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    if (![1, 2].includes(parsed?.version) || !Array.isArray(parsed.profiles) || !Array.isArray(parsed.runs)) {
      throw new Error('Formato do arquivo de ranking incompatível.');
    }
    const legacyVersion = parsed.version === 1;
    for (const item of parsed.profiles.slice(-MAX_PROFILES)) {
      if (!item || typeof item.id !== 'string' || typeof item.tokenHash !== 'string') continue;
      const provider = item.provider === 'google' ? 'google' : 'guest';
      const storedName = cleanDisplayName(item.displayName);
      const displayName = storedName || (provider === 'guest'
        ? 'Jogador-' + randomBytes(2).toString('hex').toUpperCase()
        : 'Jogador');
      if (provider === 'guest' && (item.nicknameSet !== true || !storedName || item.provider !== 'guest')) {
        migratedGuestProfiles = true;
      }
      const profile = {
        id: item.id,
        displayName,
        provider,
        googleSub: typeof item.googleSub === 'string' ? item.googleSub : '',
        // Older visitor records already have a generated public alias such as Jogador-ABCD.
        // Treat every non-Google profile as rankable after upgrade; Google still needs an alias.
        nicknameSet: provider === 'guest' ? true
          : typeof item.nicknameSet === 'boolean' ? item.nicknameSet : false,
        tokenHash: item.tokenHash,
        createdAt: Number(item.createdAt) || Date.now(),
        updatedAt: Number(item.updatedAt) || Date.now(),
        stats: normalizeStats(item.stats),
        bests: item.bests && typeof item.bests === 'object' ? { ...item.bests } : {}
      };
      profiles.set(profile.id, profile);
      tokenIndex.set(profile.tokenHash, profile.id);
      if (profile.googleSub) googleIndex.set(profile.googleSub, profile.id);
    }
    for (const item of parsed.runs.slice(-MAX_RUNS)) {
      if (!item || typeof item.id !== 'string' || typeof item.playerId !== 'string') continue;
      runs.set(item.id, item);
    }
    if (legacyVersion) {
      for (const run of runs.values()) {
        const profile = profiles.get(run.playerId);
        if (profile && Number(run.finishedAt) > 0) addRunStats(profile, run);
      }
    }
    if (legacyVersion || migratedGuestProfiles) {
      try { persist(); }
      catch (error) { console.error('[challenge-ranking] guest migration is available for this session but could not be persisted:', error.message); }
    }
  } catch (error) {
    if (error.code !== 'ENOENT') {
      ready = false;
      console.error('[challenge-ranking] arquivo persistido inválido; ranking bloqueado para evitar sobrescrever dados:', error.message);
    }
  }

  function issueToken(profile) {
    const token = randomBytes(32).toString('base64url');
    tokenIndex.delete(profile.tokenHash);
    profile.tokenHash = hashToken(token);
    tokenIndex.set(profile.tokenHash, profile.id);
    profile.updatedAt = Date.now();
    return token;
  }
  function profileForToken(token) {
    if (!ready) return null;
    const digest = hashToken(token || '');
    const id = tokenIndex.get(digest);
    const profile = id ? profiles.get(id) : null;
    return profile && constantTimeMatch(token, profile.tokenHash) ? profile : null;
  }
  function createProfile({ displayName, provider = 'guest', googleSub = '', nicknameSet = true } = {}) {
    if (!ready) throw Object.assign(new Error('O ranking está temporariamente indisponível.'), { status: 503 });
    if (profiles.size >= MAX_PROFILES) throw Object.assign(new Error('O limite de jogadores foi atingido.'), { status: 503 });
    const name = cleanDisplayName(displayName);
    if (name.length < 3) throw Object.assign(new Error('Escolha um apelido com pelo menos 3 caracteres.'), { status: 400 });
    const profile = {
      id: randomUUID(),
      displayName: name,
      nicknameSet: Boolean(nicknameSet),
      provider: provider === 'google' ? 'google' : 'guest',
      googleSub,
      tokenHash: '',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      stats: emptyStats(),
      bests: {}
    };
    profiles.set(profile.id, profile);
    if (googleSub) googleIndex.set(googleSub, profile.id);
    const token = issueToken(profile);
    persist();
    return { profile: publicProfile(profile), token };
  }
  function renameProfile(profile, displayName) {
    if (!ready) throw Object.assign(new Error('O ranking está temporariamente indisponível.'), { status: 503 });
    const name = cleanDisplayName(displayName);
    if (name.length < 3) throw Object.assign(new Error('O apelido precisa ter pelo menos 3 caracteres.'), { status: 400 });
    profile.displayName = name;
    profile.nicknameSet = true;
    profile.updatedAt = Date.now();
    persist();
    return publicProfile(profile);
  }
  function linkGoogle(profile, { sub, preserveStats = true, displayName } = {}) {
    if (!ready) throw Object.assign(new Error('O ranking está temporariamente indisponível.'), { status: 503 });
    const googleSubject = String(sub || '').trim();
    if (!googleSubject) throw Object.assign(new Error('Identidade Google inválida.'), { status: 400 });
    const requestedName = displayName == null ? '' : cleanDisplayName(displayName);
    if (displayName != null && String(displayName).trim() && requestedName.length < 3) {
      throw Object.assign(new Error('O nome público precisa ter pelo menos 3 caracteres.'), { status: 400 });
    }
    const keep = preserveStats !== false;
    const applyName = target => {
      if (requestedName) {
        target.displayName = requestedName;
        target.nicknameSet = true;
      }
      target.provider = 'google';
      target.googleSub = googleSubject;
      target.updatedAt = Date.now();
    };
    const existingId = googleIndex.get(googleSubject);
    if (existingId) {
      const existing = profiles.get(existingId);
      if (!existing) googleIndex.delete(googleSubject);
      else {
        if (profile && profile.id !== existing.id && keep) {
          for (const [key, best] of Object.entries(profile.bests || {})) {
            const old = existing.bests[key];
            if (!old || Number(best.score) > Number(old.score)) existing.bests[key] = best;
          }
          existing.stats = mergeStats(existing.stats, profile.stats);
          for (const run of runs.values()) if (run.playerId === profile.id) run.playerId = existing.id;
          profiles.delete(profile.id);
          tokenIndex.delete(profile.tokenHash);
          if (profile.googleSub) googleIndex.delete(profile.googleSub);
        }
        applyName(existing);
        const token = issueToken(existing);
        googleIndex.set(googleSubject, existing.id);
        persist();
        return { profile: publicProfile(existing), token, statsMerged: Boolean(profile && profile.id !== existing.id && keep) };
      }
    }
    if (!profile) {
      const createdName = requestedName || 'Jogador';
      const created = createProfile({
        displayName: createdName, provider: 'google', googleSub: googleSubject,
        nicknameSet: Boolean(requestedName)
      });
      return { ...created, statsMerged: false };
    }
    if (!keep) {
      const generatedName = requestedName || ('Jogador-' + randomBytes(3).toString('hex').toUpperCase());
      const created = createProfile({
        displayName: generatedName, provider: 'google', googleSub: googleSubject,
        nicknameSet: true
      });
      return { ...created, statsMerged: false };
    }
    if (profile.googleSub && profile.googleSub !== googleSubject) googleIndex.delete(profile.googleSub);
    applyName(profile);
    const token = issueToken(profile);
    googleIndex.set(googleSubject, profile.id);
    persist();
    return { profile: publicProfile(profile), token, statsMerged: true };
  }
  function startRun(profile, board) {
    if (!ready) throw Object.assign(new Error('O ranking está temporariamente indisponível.'), { status: 503 });
    if (!VALID_BOARDS.has(board)) throw Object.assign(new Error('Tipo de desafio inválido.'), { status: 400 });
    if (profile.nicknameSet === false) {
      throw Object.assign(new Error('Escolha seu nome público antes de registrar partidas no ranking.'), { status: 400 });
    }
    const now = Date.now();
    const run = { id: randomUUID(), playerId: profile.id, board, startedAt: now, finishedAt: 0, score: 0, wins: 0, hard: false };
    runs.set(run.id, run);
    while (runs.size > MAX_RUNS) runs.delete(runs.keys().next().value);
    persist();
    return { runId: run.id, board, startedAt: now };
  }
  function finishRun(profile, { runId, score, wins, hard }) {
    if (!ready) throw Object.assign(new Error('O ranking está temporariamente indisponível.'), { status: 503 });
    const run = runs.get(String(runId || ''));
    if (!run || run.playerId !== profile.id) throw Object.assign(new Error('Partida não encontrada ou não pertence a este jogador.'), { status: 404 });
    if (run.finishedAt) return { accepted: true, duplicate: true, score: run.score, board: run.board };
    const points = Number(score);
    const completedWins = Number(wins);
    if (!Number.isSafeInteger(points) || points < 0 || points > 5_000_000) throw Object.assign(new Error('Pontuação inválida.'), { status: 400 });
    if (!Number.isSafeInteger(completedWins) || completedWins < 0 || completedWins > 1000) throw Object.assign(new Error('Quantidade de vitórias inválida.'), { status: 400 });
    const duration = Date.now() - run.startedAt;
    if (points > 0 && duration < 1500) throw Object.assign(new Error('Partida curta demais para registrar essa pontuação.'), { status: 400 });
    if (run.board.startsWith('fixed-') && (completedWins !== 1 || points > 3000)) throw Object.assign(new Error('Resultado incompatível com um desafio fixo.'), { status: 400 });
    if (run.board === 'challenge-global' && (completedWins !== 5 || points > 15_000)) throw Object.assign(new Error('O placar do Desafio exige a pontuação dos cinco desafios oficiais.'), { status: 400 });
    if (run.board === 'daily-challenge' && (completedWins !== 1 || points > 3000)) throw Object.assign(new Error('Resultado incompatível com o Desafio Diário.'), { status: 400 });
    if (run.board === 'infinite-global' && points > completedWins * 3000) throw Object.assign(new Error('Pontuação incompatível com a sequência informada.'), { status: 400 });
    if (run.board === 'infinite-global' && points > 0 && completedWins < 1) throw Object.assign(new Error('A sequência informada não é válida.'), { status: 400 });

    run.finishedAt = Date.now();
    run.score = points;
    run.wins = completedWins;
    run.hard = Boolean(hard);
    run.durationMs = duration;
    if (points > 0) {
      const keys = run.board === 'infinite-global'
        ? ['infinite-global', boardStorageKey('infinite-weekly', new Date(run.finishedAt))]
        : [boardStorageKey(run.board)];
      for (const key of keys) {
        const previous = profile.bests[key];
        if (!previous || points > Number(previous.score)) {
          profile.bests[key] = { score: points, wins: completedWins, hard: run.hard, achievedAt: run.finishedAt };
        }
      }
    }
    addRunStats(profile, run);
    profile.updatedAt = Date.now();
    persist();
    return { accepted: true, duplicate: false, score: points, board: run.board, best: profile.bests[boardStorageKey(run.board, new Date(run.finishedAt))] || null };
  }
  function leaderboard(board, selfId = '') {
    if (!ready) throw Object.assign(new Error('O ranking está temporariamente indisponível.'), { status: 503 });
    if (!VALID_BOARDS.has(board) && board !== 'infinite-weekly') throw Object.assign(new Error('Ranking desconhecido.'), { status: 400 });
    const key = boardStorageKey(board);
    const entries = [];
    for (const profile of profiles.values()) {
      if (profile.nicknameSet === false) continue;
      const best = profile.bests[key];
      if (!best || !(Number(best.score) > 0)) continue;
      entries.push({
        playerId: profile.id,
        nickname: profile.displayName,
        score: Number(best.score) || 0,
        wins: Number(best.wins) || 0,
        hard: Boolean(best.hard),
        achievedAt: Number(best.achievedAt) || 0
      });
    }
    entries.sort((a, b) => b.score - a.score || a.achievedAt - b.achievedAt || a.nickname.localeCompare(b.nickname));
    const selfIndex = entries.findIndex(entry => entry.playerId === selfId);
    return {
      board,
      week: board === 'infinite-weekly' ? isoWeekKey() : null,
      date: board === 'daily-challenge' ? saoPauloDateKey() : null,
      entries: entries.slice(0, 50).map((entry, index) => ({ rank: index + 1, ...entry, isSelf: entry.playerId === selfId })),
      selfRank: selfIndex >= 0 ? selfIndex + 1 : null,
      selfScore: selfIndex >= 0 ? entries[selfIndex].score : null
    };
  }

  function history(profile, limit = 30) {
    if (!ready) throw Object.assign(new Error('O ranking está temporariamente indisponível.'), { status: 503 });
    const safeLimit = Math.max(1, Math.min(50, Number(limit) || 30));
    const entries = Array.from(runs.values())
      .filter(run => run.playerId === profile.id && Number(run.finishedAt) > 0)
      .sort((a, b) => Number(b.finishedAt) - Number(a.finishedAt))
      .slice(0, safeLimit)
      .map(run => ({
        board: run.board,
        mode: run.board === 'infinite-global' ? 'Infinito' : run.board === 'challenge-global' ? 'Desafio · conjunto de 5' : run.board === 'daily-challenge' ? 'Desafio Diário (local)' : 'Desafio ' + run.board.slice(-1),
        score: Number(run.score) || 0,
        wins: Number(run.wins) || 0,
        hard: Boolean(run.hard),
        finishedAt: Number(run.finishedAt) || 0,
        durationMs: Number(run.durationMs) || 0
      }));
    return { stats: normalizeStats(profile.stats), entries };
  }

  return {
    get ready() { return ready; },
    createProfile,
    profileForToken,
    renameProfile,
    linkGoogle,
    startRun,
    finishRun,
    leaderboard,
    history,
    publicProfile
  };
}
