// Desafio diário de avaliação humana a partir da MEMÓRIA REAL do THOR.
//
// Fonte: replay-features.jsonl persistido pelo agente na VPS
// (/var/lib/jojo-hbr2-agent/replay-features.jsonl). Este módulo é somente
// leitura: nunca grava na memória, nunca usa arquivos .hbr2 de replays/,
// nunca inventa lance, jogador, frame ou evidência. Registro incompleto é
// rejeitado com motivo, não completado.
//
// Quem grava a memória: o agente HBR2 na VPS (fora deste repo).
// Quem consome hoje: worker/hbr2-technical-learning.mjs (eventos passe/chute),
// worker/hbr2-decision-evaluator.mjs (auditoria) e este gerador de desafios.
// A memória tática agregada é tactical-knowledge.json (motifs/contagens, sem
// lances individuais) — por isso o lance vem de replay-features.jsonl.
import { createHash } from 'node:crypto';
import { identifyPlayers, replayKey } from '../adapters/players.mjs';

export const MEMORY_SOURCE = 'replay-features.jsonl';
const WINDOW_BEFORE = 30;
const WINDOW_AFTER = 30;
const MIN_WINDOW_SAMPLES = 20;
const MIN_PLAYERS = 6; // Bazinga x3: 3 contra 3

const teamOf = value => {
  const t = String(value ?? '').toLowerCase();
  if (t === 'red' || t === 'r' || t === '0') return 'red';
  if (t === 'blue' || t === 'b' || t === '1') return 'blue';
  return null;
};
function ballOf(sample) {
  const b = sample?.ball;
  if (Array.isArray(b) && b.length >= 2 && Number.isFinite(+b[0]) && Number.isFinite(+b[1]))
    return { x: +b[0], y: +b[1] };
  if (b && Number.isFinite(+b.x) && Number.isFinite(+b.y)) return { x: +b.x, y: +b.y };
  return null;
}
function playersOf(sample) {
  return (Array.isArray(sample?.players) ? sample.players : [])
    .map((p, index) => ({
      index, team: teamOf(p?.team),
      id: p?.id ?? p?.playerId ?? null,
      x: +p?.x, y: +p?.y
    }))
    .filter(p => p.team && p.id !== null && String(p.id) !== '' &&
      Number.isFinite(p.x) && Number.isFinite(p.y));
}
const possessionOf = sample => teamOf(sample?.carrierTeam ?? sample?.possessionTeam ?? sample?.ballTeam);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const sha = text => createHash('sha256').update(text).digest('hex');

export function parseReplayFeatures(text) {
  const rows = [];
  let invalidLines = 0;
  for (const line of String(text ?? '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    try { rows.push(JSON.parse(line)); } catch { invalidLines++; }
  }
  return { rows, invalidLines };
}

// Um ponto de decisão = contato brusco com a bola (mesmo critério de detecção
// do extrator técnico existente), com janela de amostras reais ao redor.
function decisionPoints(row) {
  const samples = Array.isArray(row?.stateSamples) ? row.stateSamples : [];
  const points = [];
  let last = -99;
  for (let i = 2; i < samples.length - 3; i++) {
    const ball = ballOf(samples[i]), before = ballOf(samples[i - 1]), after = ballOf(samples[i + 1]);
    const prior = ballOf(samples[i - 2]), later = ballOf(samples[i + 2]);
    if (!ball || !before || !after || !prior || !later) continue;
    const incoming = { x: ball.x - before.x, y: ball.y - before.y };
    const outgoing = { x: after.x - ball.x, y: after.y - ball.y };
    const inSpeed = Math.hypot(incoming.x, incoming.y);
    const outSpeed = Math.hypot(outgoing.x, outgoing.y);
    const turn = Math.abs(Math.atan2(
      Math.sin(Math.atan2(outgoing.y, outgoing.x) - Math.atan2(incoming.y, incoming.x)),
      Math.cos(Math.atan2(outgoing.y, outgoing.x) - Math.atan2(incoming.y, incoming.x))));
    const abrupt = outSpeed >= 1.15 && (outSpeed >= inSpeed * 1.18 + 0.18 || turn >= 0.48);
    if (!abrupt || i - last < 4) continue;
    const players = playersOf(samples[i]);
    if (players.length < MIN_PLAYERS) continue;
    const team = possessionOf(samples[i]) || possessionOf(samples[i - 1]);
    const pool = team ? players.filter(p => p.team === team) : players;
    const kicker = pool.slice().sort((a, b) => dist(a, ball) - dist(b, ball))[0];
    if (!kicker || dist(kicker, ball) > 34) continue;
    last = i;
    const nearAttackingThird = Math.abs(ball.x) > 300;
    const kind = nearAttackingThird && Math.abs(outgoing.x) > Math.abs(outgoing.y) * 1.15
      ? 'shot' : 'pass';
    points.push({ sampleIndex: i, kind, actorTeam: kicker.team, actorId: String(kicker.id) });
  }
  return points;
}

function normalizeSample(sample) {
  const ball = ballOf(sample);
  if (!ball) return null;
  const players = playersOf(sample);
  if (players.length < MIN_PLAYERS) return null;
  return {
    frame: Number.isFinite(sample?.frame) ? sample.frame : null,
    ball,
    players: players.map(p => ({ id: String(p.id), team: p.team, x: p.x, y: p.y })),
    carrierTeam: possessionOf(sample)
  };
}

// Extrai experiências elegíveis. Rejeita sem inventar: sem origem, sem
// amostras suficientes, sem jogadores identificáveis ou janela curta demais.
export function extractExperiences(rows) {
  const experiences = [];
  const rejected = { semOrigem: 0, semAmostras: 0, semDecisao: 0, janelaCurta: 0, semJogadores: 0 };
  for (const row of rows || []) {
    const matchKey = replayKey(row);
    if (!matchKey) { rejected.semOrigem++; continue; }
    const samples = Array.isArray(row.stateSamples) ? row.stateSamples : [];
    if (samples.length < MIN_WINDOW_SAMPLES) { rejected.semAmostras++; continue; }
    const points = decisionPoints(row);
    if (!points.length) { rejected.semDecisao++; continue; }
    for (const point of points) {
      const startIndex = Math.max(0, point.sampleIndex - WINDOW_BEFORE);
      const endIndex = Math.min(samples.length - 1, point.sampleIndex + WINDOW_AFTER);
      const windowRaw = samples.slice(startIndex, endIndex + 1);
      const window = windowRaw.map(normalizeSample);
      if (window.length < MIN_WINDOW_SAMPLES || window.some(s => s === null)) {
        rejected.janelaCurta++; continue;
      }
      const identity = identifyPlayers({ ...row, stateSamples: windowRaw });
      if (identity.unknown || identity.players.length < MIN_PLAYERS) {
        rejected.semJogadores++; continue;
      }
      const playId = 'memoria-' + sha([matchKey, point.sampleIndex].join(':')).slice(0, 16);
      experiences.push({
        playId,
        kind: point.kind,
        provenance: {
          source: MEMORY_SOURCE,
          sourceReplayId: row.sourceReplayId,
          matchIndex: row.matchIndex,
          matchKey,
          sampleIndex: point.sampleIndex,
          windowStartIndex: startIndex,
          windowEndIndex: endIndex,
          actorTeam: point.actorTeam,
          actorId: point.actorId,
          stadium: typeof row.stadium?.name === 'string' ? row.stadium.name : null
        },
        play: {
          missionId: typeof row.missionId === 'string' && row.missionId ? row.missionId : 'hbr2-memoria',
          replayId: row.sourceReplayId,
          matchId: matchKey,
          playId,
          // Frame só quando a memória registrou; nunca inventado.
          frameStart: window[0].frame,
          frameEnd: window[window.length - 1].frame,
          title: (point.kind === 'shot' ? 'Finalização' : 'Passe') +
            ' da memória do THOR · ' + matchKey + ' · amostra ' + point.sampleIndex,
          players: identity.players.map(p => ({
            playerKey: p.key, team: p.team,
            label: p.name, jersey: p.jersey, role: p.role
          })),
          samples: window,
          evidence: [{
            id: playId + ':origem', kind: 'memory_experience',
            source: MEMORY_SOURCE, provenance: 'replay_features_persisted',
            sourceReplayId: row.sourceReplayId, matchIndex: row.matchIndex,
            sampleIndex: point.sampleIndex,
            windowStartIndex: startIndex, windowEndIndex: endIndex
          }],
          thor: {
            summary: 'Lance recuperado da memória persistente do THOR (' + MEMORY_SOURCE +
              '), decisão de ' + (point.kind === 'shot' ? 'finalização' : 'passe') +
              ' na amostra ' + point.sampleIndex + ' da partida ' + matchKey +
              '. Sem interpretação registrada do THOR para este lance: a avaliação humana é a referência.',
            rating: null, expectedEvidence: null
          },
          origin: {
            kind: 'thor_memory', source: MEMORY_SOURCE,
            sourceReplayId: row.sourceReplayId, matchIndex: row.matchIndex,
            matchKey, sampleIndex: point.sampleIndex,
            windowStartIndex: startIndex, windowEndIndex: endIndex
          }
        }
      });
    }
  }
  experiences.sort((a, b) => a.playId.localeCompare(b.playId));
  return { experiences, rejected };
}

export function auditMemory(rows, invalidLines = 0) {
  const matches = new Set();
  let samples = 0, rowsWithOrigin = 0;
  for (const row of rows || []) {
    const key = replayKey(row);
    if (key) { matches.add(key); rowsWithOrigin++; }
    if (Array.isArray(row?.stateSamples)) samples += row.stateSamples.length;
  }
  const { experiences, rejected } = extractExperiences(rows);
  return {
    source: MEMORY_SOURCE,
    records: (rows || []).length,
    invalidLines,
    recordsWithOrigin: rowsWithOrigin,
    distinctMatches: matches.size,
    stateSamples: samples,
    eligibleExperiences: experiences.length,
    rejected,
    experiences
  };
}

// Seleção determinística do dia, sem repetir experiência já usada em desafio
// anterior. Esgotou a memória elegível: retorna null, nunca recicla em silêncio.
export const CHALLENGE_SLOTS = ['teste','oficial-18h'];
export function selectDailyExperience(experiences, date, usedPlayIds = [], slot='oficial-18h') {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('Data inválida. Use AAAA-MM-DD.');
  const used = new Set(usedPlayIds);
  const fresh = (experiences || []).filter(e => !used.has(e.playId));
  if (!fresh.length) return null;
  const index = parseInt(sha('thor-desafio:' + date + ':' + slot).slice(0, 8), 16) % fresh.length;
  return fresh[index];
}

export function buildDailyChallenge({ rows, invalidLines = 0, date, slot='oficial-18h', usedPlayIds = [], generatedAt }) {
  if (!CHALLENGE_SLOTS.includes(slot)) throw new Error('Slot inválido. Use teste ou oficial-18h.');
  const audit = auditMemory(rows, invalidLines);
  const selected = selectDailyExperience(audit.experiences, date, usedPlayIds, slot);
  if (!selected) {
    return {
      ok: false, date, slot,
      reason: audit.eligibleExperiences === 0
        ? 'Nenhuma experiência elegível na memória: faltam registros com origem (sourceReplayId+matchIndex), stateSamples com bola e 6 jogadores identificáveis e um ponto de decisão detectável.'
        : 'Todas as experiências elegíveis já viraram desafio em dias anteriores; nada foi reciclado nem sobrescrito.',
      audit: { ...audit, experiences: undefined }
    };
  }
  return {
    ok: true, date, slot,
    challenge: {
      date, slot, scheduledTime: slot==='oficial-18h'?'18:00':null, timezone:'America/Sao_Paulo', label: slot==='teste'?'Desafio de teste':'Desafio oficial das 18h', playId: selected.playId, kind: selected.kind,
      provenance: selected.provenance,
      generatedAt: generatedAt || new Date().toISOString(),
      generator: 'thor-daily-challenge-v1',
      trainingStarted: false, modelTouched: false, memoryMutated: false
    },
    play: selected.play,
    audit: { ...audit, experiences: undefined }
  };
}
