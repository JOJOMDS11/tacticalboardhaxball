// Bifurcação A/B do THOR — sistema SECUNDÁRIO (a avaliação humana, com
// 5 lances/dia e todas as opções, é o principal).
//
// Três bifurcações por dia: 1 decisão com a bola, 1 de movimentação sem
// bola e 1 defensiva. Duas vêm da maior dúvida do THOR e uma é sorteada
// dentro da categoria da vaga sorteada; só a sorteada mede evolução e ela
// NUNCA treina. Cada bifurcação muda a decisão de um único jogador: A e B
// partem do mesmo estado real da memória, usam a mesma versão do controlador
// e as mesmas sementes (números aleatórios comuns por tick/jogador/ação), os
// seis jogadores decidem autonomamente a cada estado e o ramo termina com
// desfecho: gol, gol contra, chute sem gol (defesa ficou com a bola ou
// segundo chute resolvido), posse controlada do adversário, posse mantida
// por 7s sem finalizar, bola morta ou, em último caso, 12 segundos. Antes
// eram só gol/posse/8s e a maioria cortava no meio, sem fim.
//
// Honestidade sobre o controlador: o repo não tinha controlador pros seis
// jogadores (o motor de desafios só roteiriza atacantes vermelhos contra
// defensores azuis). Este é o controlador v1, heurístico e determinístico,
// com as constantes de física do Bazinga x3 já usadas no motor de desafios
// (jogador raio 15, aceleração 0,11, damping 0,96; bola raio 6,25, damping
// 0,99, impulso de chute 7,5; campo 550x240, gol meia-altura 80). Ele não é
// a rede neural, não treina nada e não toca modelo ativo/física oficial.
// Se o estado não tiver os seis jogadores identificáveis, a geração para e
// avisa — nada é fabricado.
import { createHash } from 'node:crypto';
import { EXTRAPOLATION_TYPICAL_MS, extrapolationTicks,
  perceivedState, detectMechanicsSignals, mechanicsSpeech,
  mechanicsKnowledge, MECHANICS_VERSION } from './mechanics.mjs';
export { EXTRAPOLATION_TYPICAL_MS, extrapolationTicks, perceivedState,
  detectMechanicsSignals, mechanicsSpeech, mechanicsKnowledge,
  MECHANICS_VERSION };

export const BIFURCATION_VERSION = 'thor-bifurcation-v2';
export const BIFURCATION_PHYSICS_VERSION = 'bazinga-motor-kick-v1';
export const THOR_CONTROLLER_VERSION = 'thor-controller-heuristic-v2';
export const BIFURCATION_CATEGORIES = ['com_bola', 'sem_bola', 'defensiva'];
export const DAILY_QUOTA = Object.freeze({ com_bola: 1, sem_bola: 1, defensiva: 1 });
export const DAILY_BIFURCATION_COUNT = 3;
export const BRANCH_MAX_TICKS = 720; // 12 segundos a 60 ticks/s (frames a cada 6 ticks = teto de 121 do servidor)
export const MIN_REPETITIONS = 30;
export const MAX_REPETITIONS = 100;
// Teto de candidatos retidos por categoria na geração em streaming: os de
// maior dúvida (seleção exata) + reservatório uniforme (sorteada). A memória
// real tem milhares de candidatos; reter todos estourava o heap da VPS.
export const CANDIDATE_DOUBT_CAP_PER_CATEGORY = 60;
export const CANDIDATE_RANDOM_CAP_PER_CATEGORY = 60;

const sha = text => createHash('sha256').update(String(text)).digest('hex');
// Coleção curada (ingest-rar) fura a fila: dentro de cada categoria ela é
// escolhida antes da memória antiga; dúvida/sorteio valem dentro dela.
export const isCuratedCandidate = c => c?.provenance?.curated === true ||
  c?.provenance?.collectionSource === 'ingest-rar';
const curatedTier = c => isCuratedCandidate(c) ? 0 : 1;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const round1 = v => Math.round(v * 10) / 10;

// Aleatório comum pareado: o mesmo (semente, tick, jogador, ação) devolve o
// mesmo número nos ramos A e B, mesmo depois de os estados divergirem.
export function pairedRandom(seed, tick, playerId, action) {
  const h = sha([seed, tick, playerId, action].join(':'));
  return parseInt(h.slice(0, 8), 16) / 0xffffffff;
}
function seededRng(seed) {
  let state = parseInt(sha(seed).slice(0, 8), 16) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const attackDir = team => team === 'red' ? 1 : -1;
const goalOf = team => ({ x: attackDir(team) * 550, y: 0 });
const ownGoalOf = team => ({ x: -attackDir(team) * 550, y: 0 });
const otherTeam = team => team === 'red' ? 'blue' : 'red';
const roleLabel = p => (p.role || 'VL') + ' ' + (p.team === 'blue' ? 'azul' : 'vermelho');

// Papel vem cru da amostra do replay: pode vir nulo, repetido (dois PV)
// ou faltando. Regra do jojos (28/12/2026): sempre GK, VL e PV por
// time, nunca dois PV. Conjunto ja valido fica como esta; conjunto
// invalido e remontado pela posicao real: mais perto do proprio gol
// e o GK, o do meio e o VL, o mais avancado e o PV. Sem isso a
// publicacao da bifurcacao tomava HTTP 400 e o dia nao saia (29/12).
export function normalizeBifurcationRoles(players) {
  if (!Array.isArray(players)) return players;
  for (const team of ['red', 'blue']) {
    const mates = players.filter(q => q && q.team === team);
    if (mates.length !== 3) continue;
    const roleOf = q => String(q.role || q.label || '').trim().toUpperCase().split(/\s+/)[0];
    const atuais = mates.map(roleOf).sort().join(',');
    if (atuais === 'GK,PV,VL') {
      for (const q of mates) { q.role = roleOf(q); q.label = q.role + ' ' + (team === 'blue' ? 'azul' : 'vermelho'); }
      continue;
    }
    const profundidade = q => (team === 'red' ? 1 : -1) * (Number(q.x) || 0);
    const ordenados = mates.slice().sort((a, b) => profundidade(a) - profundidade(b));
    ['GK', 'VL', 'PV'].forEach((role, i) => {
      ordenados[i].role = role;
      ordenados[i].label = role + ' ' + (team === 'blue' ? 'azul' : 'vermelho');
    });
  }
  return players;
}

// Estado inicial a partir da amostra da decisão da experiência real.
// Velocidades estimadas das amostras vizinhas reais; sem vizinha, zero.
function initialStateOf(experience) {
  const samples = experience.play?.samples || [];
  const start = experience.provenance?.windowStartIndex ?? 0;
  const decisionIndex = (experience.provenance?.sampleIndex ?? start) - start;
  const idx = clamp(decisionIndex, 0, samples.length - 1);
  const sample = samples[idx];
  if (!sample?.ball || !Array.isArray(sample.players) || sample.players.length < 6) return null;
  const prev = samples[Math.max(0, idx - 1)], next = samples[Math.min(samples.length - 1, idx + 1)];
  const dt = Math.max(1, (next?.frame ?? idx + 1) - (prev?.frame ?? idx - 1));
  const velocityOf = (get) => {
    const a = get(prev), b = get(next);
    if (!a || !b) return { vx: 0, vy: 0 };
    return { vx: clamp((b.x - a.x) / dt, -6, 6), vy: clamp((b.y - a.y) / dt, -6, 6) };
  };
  const players = sample.players.slice(0, 6).map(p => {
    const id = String(p.id);
    const v = velocityOf(s => (s?.players || []).find(q => String(q.id) === id && q.team === p.team));
    return { id, team: p.team, role: p.role || null, label: p.label || null,
      x: p.x, y: p.y, ...v };
  });
  const perTeam = { red: 0, blue: 0 };
  for (const p of players) perTeam[p.team]++;
  if (perTeam.red !== 3 || perTeam.blue !== 3) return null;
  normalizeBifurcationRoles(players);
  const ballV = velocityOf(s => s?.ball);
  const carrier = players.find(p => String(p.id) === String(sample.carrierId)) ||
    players.slice().sort((a, b) => dist(a, sample.ball) - dist(b, sample.ball))[0];
  const carrierTeam = sample.carrierTeam || carrier?.team || null;
  return {
    tick: sample.frame ?? null,
    ball: { x: sample.ball.x, y: sample.ball.y, ...ballV },
    players,
    carrierId: carrier && dist(carrier, sample.ball) <= 45 ? carrier.id : null,
    carrierTeam
  };
}

function laneOpenness(state, from, to, team) {
  // Distância do defensor mais próximo ao segmento from->to (maior = livre).
  let best = Infinity;
  for (const p of state.players.filter(q => q.team !== team)) {
    const dx = to.x - from.x, dy = to.y - from.y, len2 = dx * dx + dy * dy || 1;
    const t = clamp(((p.x - from.x) * dx + (p.y - from.y) * dy) / len2, 0, 1);
    best = Math.min(best, Math.hypot(p.x - (from.x + dx * t), p.y - (from.y + dy * t)));
  }
  return best;
}
function spaceAround(state, point, team) {
  const ds = state.players.filter(q => q.team !== team).map(q => dist(q, point));
  return ds.length ? Math.min(...ds) : 200;
}

// Nota heurística da opção (a "opinião" do controlador v1). Dúvida alta =
// notas parecidas. Não é probabilidade calibrada da rede neural.
export function scoreOption(state, focal, option) {
  const dir = attackDir(focal.team);
  const target = option.target;
  const progress = dir * (target.x - focal.x);
  const lane = laneOpenness(state, focal, target, focal.team);
  const space = spaceAround(state, target, focal.team);
  switch (option.kind) {
    case 'pass': return progress * 0.012 + Math.min(lane, 120) * 0.02 +
      Math.min(space, 150) * 0.012 - dist(focal, target) * 0.004;
    case 'shoot': {
      const goal = goalOf(focal.team);
      const angle = Math.abs(Math.atan2(target.y - focal.y, dir * (goal.x - focal.x)));
      return 2.2 - dist(focal, goal) * 0.006 - angle * 1.4 +
        Math.min(spaceAround(state, focal, focal.team), 100) * 0.01;
    }
    case 'dribble': return progress * 0.014 + Math.min(space, 150) * 0.014 -
      Math.max(0, 60 - lane) * 0.02;
    case 'run': return progress * 0.010 + Math.min(space, 160) * 0.016 -
      Math.abs(target.y) * 0.002;
    case 'press': return 2.4 - dist(focal, state.ball) * 0.008 +
      Math.min(lane, 100) * 0.004;
    case 'cover': {
      const goal = ownGoalOf(focal.team);
      const laneToGoal = laneOpenness(state, state.ball, goal, otherTeam(focal.team));
      return 1.2 + Math.max(0, 90 - laneToGoal) * 0.012 -
        dist(focal, target) * 0.003;
    }
    case 'hold': return 0.8 + Math.min(spaceAround(state, focal, focal.team), 120) * 0.006;
    default: return 0;
  }
}
export function doubtOf(scoreA, scoreB) {
  const pA = 1 / (1 + Math.exp(-(scoreA - scoreB)));
  const entropy = -(pA * Math.log2(pA || 1e-9) + (1 - pA) * Math.log2(1 - pA || 1e-9));
  return { pA, doubt: clamp(entropy, 0, 1) };
}

function optionsFor(state, focal, category, experience) {
  const teammates = state.players.filter(p => p.team === focal.team && p.id !== focal.id);
  const dir = attackDir(focal.team);
  if (category === 'com_bola') {
    const passes = teammates.map(p => ({
      kind: 'pass', targetPlayerId: p.id,
      label: 'Passar pro ' + roleLabel(p),
      target: { x: clamp(p.x + dir * 35, -520, 520), y: clamp(p.y, -215, 215) }
    }));
    if (experience.kind === 'shot' || Math.abs(focal.x) > 300) {
      const bestPass = passes.sort((a, b) =>
        scoreOption(state, focal, b) - scoreOption(state, focal, a))[0];
      return [
        { kind: 'shoot', label: 'Chutar pro gol',
          target: { x: dir * 550, y: focal.y >= 0 ? -42 : 42 } },
        bestPass
      ];
    }
    return passes.slice(0, 2);
  }
  if (category === 'sem_bola') {
    const laneY = focal.y >= 0 ? -150 : 150;
    return [
      { kind: 'run', label: roleLabel(focal) + ' ataca o espaço livre',
        target: { x: clamp(focal.x + dir * 190, -500, 500), y: clamp(focal.y * 0.45, -200, 200) } },
      { kind: 'run', label: roleLabel(focal) + ' abre na outra faixa pra dar opção',
        target: { x: clamp(focal.x + dir * 90, -500, 500), y: laneY } }
    ];
  }
  // defensiva
  if (focal.role === 'GK') {
    const goal = ownGoalOf(focal.team);
    return [
      { kind: 'cover', label: roleLabel(focal) + ' fica na linha do gol',
        target: { x: goal.x + dir * 28, y: clamp(state.ball.y * 0.55, -62, 62) } },
      { kind: 'press', label: roleLabel(focal) + ' sai do gol pra fechar o ângulo',
        target: { x: clamp((goal.x + state.ball.x) / 2, -520, 520),
          y: clamp(state.ball.y * 0.8, -180, 180) } }
    ];
  }
  const goal = ownGoalOf(focal.team);
  return [
    { kind: 'press', label: roleLabel(focal) + ' pressiona quem tá com a bola',
      target: { x: state.ball.x, y: state.ball.y } },
    { kind: 'cover', label: roleLabel(focal) + ' cobre a linha do gol',
      target: { x: clamp((state.ball.x + goal.x) / 2, -520, 520),
        y: clamp(state.ball.y * 0.6, -180, 180) } }
  ];
}

function focalFor(state, category, experience) {
  const actorTeam = experience.provenance?.actorTeam || state.carrierTeam;
  const actor = state.players.find(p => p.id === String(experience.provenance?.actorId) &&
    p.team === actorTeam) || state.players.find(p => p.id === state.carrierId);
  if (!actor) return null;
  if (category === 'com_bola') return actor;
  if (category === 'sem_bola') {
    const mates = state.players.filter(p => p.team === actor.team && p.id !== actor.id);
    // Quem mais se mexeu na janela real é o movimento sem bola em questão.
    const samples = experience.play?.samples || [];
    const displacement = p => {
      const pts = samples.map(s => (s.players || []).find(q => String(q.id) === p.id && q.team === p.team)).filter(Boolean);
      if (pts.length < 2) return 0;
      return Math.hypot(pts.at(-1).x - pts[0].x, pts.at(-1).y - pts[0].y);
    };
    return mates.sort((a, b) => displacement(b) - displacement(a))[0] || null;
  }
  const defenders = state.players.filter(p => p.team !== actor.team);
  if (experience.kind === 'shot') {
    return defenders.find(p => p.role === 'GK') ||
      defenders.sort((a, b) => dist(a, state.ball) - dist(b, state.ball))[0] || null;
  }
  return defenders.filter(p => p.role !== 'GK')
    .sort((a, b) => dist(a, state.ball) - dist(b, state.ball))[0] ||
    defenders[0] || null;
}

export const CONTACT_DISTANCE = 21.25; // raio jogador 15 + raio bola 6,25
export function optionsAreDistinct(a, b) {
  if (!a || !b) return false;
  if (a.kind !== b.kind) return true;
  return Math.hypot(a.target.x - b.target.x, a.target.y - b.target.y) >= 40;
}
// Divergência VISUAL entre os replays A e B: diferença mínima de JSON não
// basta (o Jojo viu A e B "iguais" com frames tecnicamente diferentes).
// Exige bola ou focal afastados de verdade em vários quadros amostrados.
export const MIN_VISUAL_DIVERGENCE = 60;
export const MIN_DIVERGENT_FRAMES = 3;
export function branchVisualDivergence(simulation, focalPlayerId = null) {
  const a = simulation?.branches?.A?.representative;
  const b = simulation?.branches?.B?.representative;
  if (!a?.frames?.length || !b?.frames?.length)
    return { max: 0, divergentFrames: 0, firstDivergentTick: null };
  const posOf = (frame, id) => {
    const row = (frame.players || []).find(r => Array.isArray(r) ? r[0] === id : r.id === id);
    return Array.isArray(row) ? [row[3], row[4]] : row ? [row.x, row.y] : null;
  };
  const ballOf = frame => Array.isArray(frame.ball) ? frame.ball
    : frame.ball ? [frame.ball.x, frame.ball.y] : null;
  let max = 0, divergentFrames = 0, firstDivergentTick = null;
  for (const fa of a.frames) {
    const fb = b.frames.reduce((best, f) =>
      Math.abs((f.tick ?? 0) - (fa.tick ?? 0)) < Math.abs((best.tick ?? 0) - (fa.tick ?? 0)) ? f : best, b.frames[0]);
    if (Math.abs((fb.tick ?? 0) - (fa.tick ?? 0)) > 6) continue;
    let d = 0;
    const ba = ballOf(fa), bb = ballOf(fb);
    if (ba && bb) d = Math.max(d, Math.hypot(ba[0] - bb[0], ba[1] - bb[1]));
    const ids = focalPlayerId ? [focalPlayerId]
      : (fa.players || []).map(r => Array.isArray(r) ? r[0] : r.id);
    for (const id of ids) {
      const pa = posOf(fa, id), pb = posOf(fb, id);
      if (pa && pb) d = Math.max(d, Math.hypot(pa[0] - pb[0], pa[1] - pb[1]));
    }
    if (d > max) max = d;
    if (d >= 30) { divergentFrames++; if (firstDivergentTick === null) firstDivergentTick = fa.tick ?? null; }
  }
  return { max: Math.round(max * 10) / 10, divergentFrames, firstDivergentTick };
}
export function branchesAreDistinct(simulation, focalPlayerId = null) {
  const a = simulation?.branches?.A?.representative;
  const b = simulation?.branches?.B?.representative;
  if (!a || !b) return false;
  if (JSON.stringify([a.outcome, a.endTick, a.frames]) ===
      JSON.stringify([b.outcome, b.endTick, b.frames])) return false;
  const divergence = branchVisualDivergence(simulation, focalPlayerId);
  return divergence.max >= MIN_VISUAL_DIVERGENCE &&
    divergence.divergentFrames >= MIN_DIVERGENT_FRAMES;
}

// Candidatos de UMA experiência real (no máximo um por categoria). Quem
// chama em streaming consome e libera a experiência em seguida.
export function candidatesForExperience(experience) {
  const out = [];
  const state = initialStateOf(experience);
  if (!state || !state.carrierTeam) return out;
  const mechanicsSignals = detectMechanicsSignals(experience.play?.samples);
  for (const category of BIFURCATION_CATEGORIES) {
    const focal = focalFor(state, category, experience);
    if (!focal) continue;
    // Com a bola, o focal precisa ser o portador real em contato: se a
    // decisão forçada não puder acontecer, A e B sairiam idênticos.
    if (category === 'com_bola' && (state.carrierId !== focal.id ||
        dist(focal, state.ball) > CONTACT_DISTANCE)) continue;
    const [a, b] = optionsFor(state, focal, category, experience);
    if (!a || !b || !optionsAreDistinct(a, b)) continue;
    const scoreA = scoreOption(state, focal, a);
    const scoreB = scoreOption(state, focal, b);
    const { pA, doubt } = doubtOf(scoreA, scoreB);
    out.push({
      candidateId: experience.playId + ':' + category,
      playId: experience.playId,
      category,
      kind: experience.kind,
      curated: experience.provenance?.curated === true,
      provenance: experience.provenance,
      initialState: state,
      mechanicsSignals,
      focalPlayerId: focal.id,
      focalLabel: roleLabel(focal),
      focalTeam: focal.team,
      options: [
        { id: 'A', ...a, score: round1(scoreA * 100) / 100 },
        { id: 'B', ...b, score: round1(scoreB * 100) / 100 }
      ],
      thorPreference: { preferred: pA >= 0.5 ? 'A' : 'B',
        probabilityA: Math.round(pA * 1000) / 1000, doubt: Math.round(doubt * 1000) / 1000 },
      doubt
    });
  }
  return out;
}

// Candidatos a partir das experiências reais elegíveis da memória. Um por
// categoria por experiência; a seleção diária usa no máximo uma categoria
// da mesma experiência. (Versão em lote, só pra listas pequenas/testes; a
// geração na VPS usa o coletor com teto abaixo, em streaming.)
export function bifurcationCandidates(experiences) {
  const out = [];
  for (const experience of experiences || []) out.push(...candidatesForExperience(experience));
  return out;
}

// Coletor com teto de memória: por categoria retém só os candidatos de
// maior dúvida (a seleção por dúvida continua exata) e um reservatório
// uniforme determinístico pra sorteada continuar sorteio de verdade entre
// todos os candidatos válidos, sem reter milhares deles. Candidatos já
// usados em dias anteriores são descartados na entrada.
export const NEAR_DUPLICATE_SAMPLE_GAP = 240;
export function isNearDuplicateExperience(a, b) {
  const pa = a?.provenance || a, pb = b?.provenance || b;
  if (!pa?.matchKey || pa.matchKey !== pb?.matchKey) return false;
  if (!Number.isFinite(pa.sampleIndex) || !Number.isFinite(pb.sampleIndex)) return false;
  return Math.abs(pa.sampleIndex - pb.sampleIndex) < NEAR_DUPLICATE_SAMPLE_GAP;
}
export function createBifurcationCandidateCollector({
  date, usedCandidateIds = [], usedPlayIds = [], usedExperiences = [],
  seedSalt = '',
  doubtCap = CANDIDATE_DOUBT_CAP_PER_CATEGORY,
  randomCap = CANDIDATE_RANDOM_CAP_PER_CATEGORY
} = {}) {
  const used = new Set(usedCandidateIds);
  const usedPlays = new Set([...usedPlayIds, ...usedCandidateIds,
    ...usedExperiences.map(e => e?.playId).filter(Boolean)]);
  const byCategory = new Map(BIFURCATION_CATEGORIES.map(category => [category, {
    top: [], reservoir: [], curatedReservoir: [], seen: 0, curatedSeen: 0,
    rng: seededRng('thor-bifurcacao-reservoir:' + date + ':' + seedSalt + ':' + category)
  }]));
  let totalCandidates = 0;
  const tieKey = c => sha('thor-bifurcacao-duvida:' + date + ':' + seedSalt + ':' +
    c.category + ':' + c.candidateId);
  const byDoubt = (a, b) => curatedTier(a) - curatedTier(b) ||
    Math.round(b.doubt * 1000) - Math.round(a.doubt * 1000) ||
    tieKey(a).localeCompare(tieKey(b));
  const better = (a, b) => byDoubt(a, b) < 0;
  function addCandidate(candidate) {
    totalCandidates++;
    if (used.has(candidate.candidateId) || usedPlays.has(candidate.playId)) return;
    if (usedExperiences.some(e => isNearDuplicateExperience(candidate, e))) return;
    const bucket = byCategory.get(candidate.category);
    if (!bucket) return;
    // Maior dúvida: mantém os doubtCap melhores, ordenados.
    if (bucket.top.length < doubtCap) {
      bucket.top.push(candidate);
      bucket.top.sort(byDoubt);
    } else if (doubtCap > 0 && better(candidate, bucket.top[bucket.top.length - 1])) {
      bucket.top[bucket.top.length - 1] = candidate;
      bucket.top.sort(byDoubt);
    }
    // Reservatório uniforme (algoritmo R) pra vaga sorteada. Curados têm
    // reservatório próprio pra furar a fila sem virar sorteio viciado neles.
    if (isCuratedCandidate(candidate)) {
      bucket.curatedSeen++;
      if (bucket.curatedReservoir.length < randomCap) bucket.curatedReservoir.push(candidate);
      else if (randomCap > 0) {
        const j = Math.floor(bucket.rng() * bucket.curatedSeen);
        if (j < randomCap) bucket.curatedReservoir[j] = candidate;
      }
    }
    bucket.seen++;
    if (bucket.reservoir.length < randomCap) bucket.reservoir.push(candidate);
    else if (randomCap > 0) {
      const j = Math.floor(bucket.rng() * bucket.seen);
      if (j < randomCap) bucket.reservoir[j] = candidate;
    }
  }
  return {
    addCandidate,
    addExperience(experience) {
      for (const candidate of candidatesForExperience(experience)) addCandidate(candidate);
    },
    finish() {
      const byId = new Map();
      for (const bucket of byCategory.values()) {
        const inReservoir = new Set([...bucket.reservoir, ...bucket.curatedReservoir].map(c => c.candidateId));
        for (const candidate of bucket.top)
          byId.set(candidate.candidateId,
            inReservoir.has(candidate.candidateId) ? { ...candidate, randomPool: true } : candidate);
        for (const candidate of [...bucket.curatedReservoir, ...bucket.reservoir])
          if (!byId.has(candidate.candidateId)) byId.set(candidate.candidateId, { ...candidate, randomPool: true });
      }
      const candidates = [...byId.values()];
      return { candidates, totalCandidates, retainedCandidates: candidates.length,
        doubtCapPerCategory: doubtCap, randomCapPerCategory: randomCap };
    }
  };
}

// Seleção do dia: cota 1/1/1, uma vaga sorteada (categoria sorteada entre as
// vagas; dentro dela, candidato ao acaso), as outras duas por maior
// dúvida. Determinística por data; nunca repete candidato nem experiência
// no mesmo dia; sem candidato suficiente numa categoria, para e avisa.
export function selectDailyBifurcations(candidates, date, usedCandidateIds = [],
  { usedPlayIds = [], usedExperiences = [], seedSalt = '' } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw new Error('Data inválida. Use AAAA-MM-DD.');
  const used = new Set(usedCandidateIds);
  // usedCandidateIds pode trazer candidateId OU playId: experiência usada em
  // qualquer categoria/dia nunca volta em outra categoria.
  const usedPlays = new Set([...usedPlayIds, ...usedCandidateIds,
    ...usedExperiences.map(e => e?.playId).filter(Boolean)]);
  const tieKey = c => sha('thor-bifurcacao-duvida:' + date + ':' + seedSalt + ':' +
    c.category + ':' + c.candidateId);
  const byDoubt = (a, b) => curatedTier(a) - curatedTier(b) ||
    Math.round(b.doubt * 1000) - Math.round(a.doubt * 1000) ||
    tieKey(a).localeCompare(tieKey(b));
  const attempt = (strictNear) => {
    const rng = seededRng('thor-bifurcacao:' + date + ':' + seedSalt);
    const slots = ['com_bola', 'sem_bola', 'defensiva'];
    const randomCategory = slots[Math.floor(rng() * slots.length)];
    const picked = [], pickedPlays = new Set();
    const nearPickedOrUsed = c => strictNear &&
      (picked.some(p => isNearDuplicateExperience(c, p)) ||
       usedExperiences.some(e => isNearDuplicateExperience(c, e)));
    const poolOf = category => (candidates || []).filter(c =>
      c.category === category && !used.has(c.candidateId) &&
      !usedPlays.has(c.playId) && !pickedPlays.has(c.playId) && !nearPickedOrUsed(c));
    const randomEligible = poolOf(randomCategory);
    // Curados furam a fila também na sorteada: havendo curado elegível na
    // categoria, a vaga sai dele — mesmo fora do reservatório. Só sem
    // curado elegível é que o reservatório comum manda.
    const curatedEligible = randomEligible.filter(isCuratedCandidate);
    const reservoir = randomEligible.filter(c => c.randomPool);
    const baseRandomPool = curatedEligible.length ? curatedEligible
      : reservoir.length ? reservoir : randomEligible;
    const randomPool = baseRandomPool
      .slice().sort((a, b) => tieKey(a).localeCompare(tieKey(b)));
    if (!randomPool.length) return null;
    const randomPick = randomPool[Math.floor(rng() * randomPool.length)];
    picked.push({ ...randomPick, selectionMode: 'sorteada', measuredOnly: true, trainingEligible: false });
    pickedPlays.add(randomPick.playId);
    for (const category of BIFURCATION_CATEGORIES) {
      const needed = DAILY_QUOTA[category] - (category === randomCategory ? 1 : 0);
      if (!needed) continue;
      const pool = poolOf(category).sort(byDoubt);
      if (pool.length < needed) return null;
      for (const candidate of pool.slice(0, needed)) {
        picked.push({ ...candidate, selectionMode: 'duvida', measuredOnly: false, trainingEligible: true });
        pickedPlays.add(candidate.playId);
      }
    }
    if (picked.length !== 3 || pickedPlays.size !== 3 ||
        new Set(picked.map(i => i.candidateId)).size !== 3 ||
        new Set(picked.map(i => i.category)).size !== 3) return null;
    const order = { com_bola: 0, sem_bola: 1, defensiva: 2 };
    picked.sort((a, b) => order[a.category] - order[b.category]);
    return { ok: true, date, randomCategory, seedSalt: seedSalt || null,
      items: picked.map((item, i) => ({ ...item, slot: i + 1,
        itemId: date + '-' + (i + 1) + '-' + item.category })) };
  };
  // Estrito, sem relaxar: nem experiência igual nem lance vizinho da mesma
  // partida (parece a mesma jogada). Sem 3 distintas, avisa — nunca repete.
  return attempt(true) || { ok: false, date,
    reason: 'Sem 3 experiências distintas (1 por categoria) fora das já usadas; nada foi fabricado nem reciclado.' };
}

// --- Simulação autônoma dos seis (controlador v1) ---
// Constantes do motor do projeto (worker/hbr2-challenge-engine.mjs):
// chute é impulso FIXO kickStrength 5 × invMass da bola 1,5 = 7,5, na
// direção do ângulo do portador, que gira no máximo 0,16 rad/tick com a
// bola em contato (21,25). Nada de chute instantâneo pra qualquer lado
// nem força variável atravessando o próprio disco.
const PHYS = { playerRadius: 15, playerAccel: 0.11, playerDamping: 0.96,
  kickingAccel: 0.083, ballRadius: 6.25, ballDamping: 0.99,
  kickStrength: 5, ballInvMass: 1.5, kickImpulse: 7.5, kickAngleStep: 0.16,
  halfWidth: 550, halfHeight: 240, goalHalfHeight: 80,
  playerLimitX: 605, playerLimitY: 255 };
export const BIFURCATION_PHYSICS = Object.freeze({ ...PHYS,
  contactDistance: CONTACT_DISTANCE, version: BIFURCATION_PHYSICS_VERSION });
const CONTACT = PHYS.playerRadius + PHYS.ballRadius;

function runToward(p, target, accel = PHYS.playerAccel) {
  const dx = target.x - p.x, dy = target.y - p.y, len = Math.hypot(dx, dy);
  const maxSpeed = accel / (1 - PHYS.playerDamping);
  const speed = Math.min(maxSpeed, Math.sqrt(Math.max(0, 2 * accel * len)));
  let ax = (len > 0 ? dx / len * speed : 0) - p.vx;
  let ay = (len > 0 ? dy / len * speed : 0) - p.vy;
  const change = Math.hypot(ax, ay);
  if (change > accel) { ax *= accel / change; ay *= accel / change; }
  p.vx += ax; p.vy += ay;
}
function resolvePair(a, b) {
  const min = PHYS.playerRadius * 2, dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d >= min) return;
  const nx = d > 1e-7 ? dx / d : 1, ny = d > 1e-7 ? dy / d : 0;
  const overlap = (min - d) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap;
  b.x += nx * overlap; b.y += ny * overlap;
}

// Decisão do controlador pra um jogador sem bola / defensor.
function supportTarget(state, p, seed, tick) {
  const dir = attackDir(p.team);
  const ball = state.ball;
  const mates = state.players.filter(q => q.team === p.team);
  const carrierTeam = state.carrierTeam;
  if (p.role === 'GK') {
    const goal = ownGoalOf(p.team);
    const comeOut = carrierTeam !== p.team && Math.abs(ball.x - goal.x) < 170 &&
      pairedRandom(seed, tick, p.id, 'gk-sai') > 0.82;
    return comeOut
      ? { x: clamp((goal.x + ball.x) / 2, -530, 530), y: clamp(ball.y * 0.8, -170, 170) }
      : { x: goal.x + dir * 30, y: clamp(ball.y * 0.55, -64, 64) };
  }
  if (carrierTeam === p.team) {
    // Apoio: abre faixa e avança conforme a função.
    const lane = p.role === 'PV' ? clamp(ball.y * 0.4, -120, 120)
      : (p.y >= ball.y ? 150 : -150);
    return { x: clamp(ball.x + dir * (p.role === 'PV' ? 170 : 60), -500, 500),
      y: clamp(lane, -205, 205) };
  }
  if (carrierTeam && carrierTeam !== p.team) {
    const defenders = mates.filter(q => q.role !== 'GK')
      .sort((a, b) => dist(a, ball) - dist(b, ball));
    if (defenders[0]?.id === p.id) return { x: ball.x, y: ball.y }; // pressão
    const goal = ownGoalOf(p.team); // cobertura da linha do gol
    return { x: clamp((ball.x + goal.x) / 2, -520, 520), y: clamp(ball.y * 0.6, -180, 180) };
  }
  // Bola solta: só o mais perto de cada time disputa; os outros apoiam/cobrem.
  const nearest = mates.filter(q => q.role !== 'GK')
    .sort((a, b) => dist(a, ball) - dist(b, ball))[0];
  if (nearest?.id === p.id) return { x: ball.x, y: ball.y };
  const goal = ownGoalOf(p.team);
  return ball.x * dir > 0
    ? { x: clamp(ball.x + dir * 90, -500, 500), y: clamp(p.y >= ball.y ? 150 : -150, -205, 205) }
    : { x: clamp((ball.x + goal.x) / 2, -520, 520), y: clamp(ball.y * 0.6, -180, 180) };
}

// Decisão do portador: passe, chute ou condução, por nota + ruído pareado.
function carrierDecision(state, carrier, seed, tick) {
  const dir = attackDir(carrier.team);
  // Urgência crescente: lance de bifurcação tem que resolver, não ficar
  // tocando de lado até cortar no meio. Depois de ~4,5s o chute ganha
  // nota, o alcance do chute abre e conduzir perde nota (igual A e B).
  const urgency = Math.min(3, Math.max(0, (tick - 270) / 150));
  const options = [];
  for (const mate of state.players.filter(q => q.team === carrier.team && q.id !== carrier.id)) {
    const option = { kind: 'pass', targetPlayerId: mate.id,
      target: { x: clamp(mate.x + dir * 40, -520, 520), y: clamp(mate.y, -215, 215) } };
    options.push({ ...option, score: scoreOption(state, carrier, option) });
  }
  const goal = goalOf(carrier.team);
  if (dist(carrier, goal) < 430 + urgency * 130) {
    const option = { kind: 'shoot', target: { x: goal.x, y: carrier.y >= 0 ? -42 : 42 } };
    options.push({ ...option, score: scoreOption(state, carrier, option) - 0.4 + urgency * 1.3 });
  }
  const dribble = { kind: 'dribble',
    target: { x: clamp(carrier.x + dir * 150, -510, 510),
      y: clamp(carrier.y * 0.55, -190, 190) } };
  options.push({ ...dribble, score: scoreOption(state, carrier, dribble) - 0.25 - urgency * 0.9 });
  for (const option of options)
    option.score += (pairedRandom(seed, tick, carrier.id, 'decide:' + option.kind +
      ':' + (option.targetPlayerId || '')) - 0.5) * 0.9;
  return options.sort((a, b) => b.score - a.score)[0];
}

// Um ramo: decisão forçada do jogador focal no tick 0 (só ele muda entre A
// e B), depois os seis autônomos. Variação entre repetições é só no comando
// (alvo com jitter e atraso de reação), nunca na física.
export function simulateBranch(initialState, focalPlayerId, option, {
  seed = 'seed', jitter = 0, reactionDelay = 0, maxTicks = BRANCH_MAX_TICKS,
  collectFrames = true, extrapolationMs = EXTRAPOLATION_TYPICAL_MS
} = {}) {
  const state = structuredClone(initialState);
  for (const p of state.players) { p.vx = p.vx || 0; p.vy = p.vy || 0; }
  state.ball.vx = state.ball.vx || 0; state.ball.vy = state.ball.vy || 0;
  const focal = state.players.find(p => p.id === focalPlayerId);
  if (!focal || state.players.length !== 6)
    throw new Error('Bifurcação exige os seis jogadores e o jogador focal; sem controlador pros seis, para e avisa.');
  const attackingTeam = state.carrierTeam || focal.team;
  const jitterOf = (id, axis) => jitter
    ? (pairedRandom(seed, -1, id, 'jitter:' + axis) - 0.5) * 2 * jitter : 0;
  const forcedTarget = { x: option.target.x + jitterOf(focal.id, 'x'),
    y: option.target.y + jitterOf(focal.id, 'y') };
  let carrierId = state.carrierId, carrierTeam = state.carrierTeam;
  let kickCooldown = 0, lastKickerId = null, decisionAt = 24;
  let controlledTicks = 0, controlledTeam = null;
  // Ângulo do portador como no motor: a bola fica em contato nesse ângulo
  // e o chute só sai quando o giro (0,16 rad/tick) alcança a direção alvo.
  const initialCarrier = state.players.find(p => p.id === carrierId) || null;
  let carrierAngle = initialCarrier && dist(initialCarrier, state.ball) > 1
    ? Math.atan2(state.ball.y - initialCarrier.y, state.ball.x - initialCarrier.x)
    : (attackDir(attackingTeam) > 0 ? 0 : Math.PI);
  let pendingKick = null; // {playerId, target, kind} aguardando o giro
  let outcome = 'tempo_esgotado', endTick = maxTicks;
  // Métricas de evento medidas na simulação (nada inferido depois):
  // posse/recuperação, passe certo/interceptado, chute, contra-ataque
  // (recuperar e chutar em até 3s), avanço da bola e distâncias.
  const focalDir = attackDir(focal.team);
  const ev = { initialCarrierTeam: carrierTeam, focalPossessionTicks: 0,
    opponentPossessionTicks: 0, looseBallTicks: 0, focalPossessionEver: carrierTeam === focal.team,
    opponentPossessionEver: carrierTeam !== null && carrierTeam !== focal.team,
    recoveredPossession: false, recoveryTick: null, counterattack: false,
    passAttemptsFocalTeam: 0, passCompletedFocalTeam: 0, passInterceptedFocalTeam: 0,
    passAttemptsOpponent: 0, passCompletedOpponent: 0, passInterceptedOpponent: 0,
    shotsFocalTeam: 0, shotsOpponent: 0, stealsFocalTeam: 0, stealsOpponent: 0,
    maxBallProgress: focalDir * state.ball.x, minAttackGoalDistance: dist(state.ball, goalOf(focal.team)),
    minOwnGoalDistance: dist(state.ball, ownGoalOf(focal.team)),
    ballDistanceTravelled: 0, focalDistanceTravelled: 0, finalCarrierTeam: carrierTeam };
  let opponentHadBall = ev.opponentPossessionEver, pendingPass = null, currentTick = 0;
  let pendingShotTeam = null, shotsTaken = 0, deadBallTicks = 0;
  let sameTeamTicks = 0, sameTeam = null;
  let prevBallPos = { ...state.ball }, prevFocalPos = { x: focal.x, y: focal.y };
  const frames = [];
  const snapshot = tick => ({
    tick,
    ball: [round1(state.ball.x), round1(state.ball.y)],
    players: state.players.map(p => [p.id, p.team, p.role, round1(p.x), round1(p.y)]),
    carrierId
  });
  if (collectFrames) frames.push(snapshot(0));

  const kick = player => {
    const kind = pendingKick?.kind;
    if (kind === 'pass') {
      pendingPass = { team: player.team };
      if (player.team === focal.team) ev.passAttemptsFocalTeam++;
      else ev.passAttemptsOpponent++;
    } else if (kind === 'shoot') {
      pendingShotTeam = player.team; shotsTaken++;
      if (player.team === focal.team) {
        ev.shotsFocalTeam++;
        if (ev.recoveryTick !== null && currentTick - ev.recoveryTick <= 180)
          ev.counterattack = true;
      } else ev.shotsOpponent++;
    }
    // Impulso fixo do motor, na direção do ângulo atual do portador.
    state.ball.x = player.x + Math.cos(carrierAngle) * CONTACT;
    state.ball.y = player.y + Math.sin(carrierAngle) * CONTACT;
    state.ball.vx = player.vx + Math.cos(carrierAngle) * PHYS.kickImpulse;
    state.ball.vy = player.vy + Math.sin(carrierAngle) * PHYS.kickImpulse;
    lastKickerId = player.id;
    carrierId = null; carrierTeam = null; kickCooldown = 2;
    pendingKick = null; decisionAt = Infinity;
  };
  const turnToward = (player, target) => {
    const wanted = Math.atan2(target.y - state.ball.y, target.x - state.ball.x);
    const diff = Math.atan2(Math.sin(wanted - carrierAngle), Math.cos(wanted - carrierAngle));
    const step = clamp(diff, -PHYS.kickAngleStep, PHYS.kickAngleStep);
    carrierAngle += step;
    state.ball.x = clamp(player.x + Math.cos(carrierAngle) * CONTACT,
      -PHYS.playerLimitX, PHYS.playerLimitX);
    state.ball.y = clamp(player.y + Math.sin(carrierAngle) * CONTACT,
      -PHYS.playerLimitY, PHYS.playerLimitY);
    state.ball.vx = player.vx - Math.sin(carrierAngle) * CONTACT * step;
    state.ball.vy = player.vy + Math.cos(carrierAngle) * CONTACT * step;
    return Math.abs(diff) <= PHYS.kickAngleStep;
  };

  for (let tick = 1; tick <= maxTicks; tick++) { currentTick = tick;
    const carrier = state.players.find(p => p.id === carrierId) || null;
    // Decisão forçada (única diferença A/B) e decisões autônomas do portador.
    // Chute/passe não é instantâneo: agenda e gira até a direção, como o motor.
    if (tick === 1 + reactionDelay && (option.kind === 'pass' || option.kind === 'shoot') &&
        carrier?.id === focal.id) {
      pendingKick = { playerId: focal.id, target: forcedTarget, kind: option.kind };
    } else if (carrier && !pendingKick && tick >= decisionAt) {
      // Extra 200 como percepção: decide olhando o previsto, física real.
      const seen = perceivedState({ ...state, carrierTeam }, extrapolationMs);
      const seenCarrier = seen.players.find(p => p.id === carrier.id) || carrier;
      const decision = carrierDecision(seen, seenCarrier, seed, tick);
      if (decision.kind === 'dribble') decisionAt = tick + 26;
      else pendingKick = { playerId: carrier.id, kind: decision.kind,
        target: { x: decision.target.x + jitterOf(carrier.id, 'x'),
          y: decision.target.y + jitterOf(carrier.id, 'y') } };
    }
    // Percepção extra 200 uma vez por tick (VPS fraca): todos decidem
    // olhando o mesmo estado previsto; a física segue autoritativa.
    const seenTick = perceivedState({ ...state, carrierTeam }, extrapolationMs);
    for (const p of state.players) {
      let target;
      const forcedMove = p.id === focal.id && tick <= 50 &&
        ['run', 'press', 'cover', 'dribble', 'hold'].includes(option.kind);
      if (forcedMove) target = forcedTarget;
      else if (p.id === carrierId) {
        const dir = attackDir(p.team);
        target = { x: clamp(p.x + dir * 130, -515, 515), y: clamp(p.y * 0.6, -195, 195) };
      } else {
        const seenP = seenTick.players.find(q => q.id === p.id) || p;
        target = supportTarget(seenTick, seenP, seed, tick);
      }
      runToward(p, target, pendingKick?.playerId === p.id ? PHYS.kickingAccel : PHYS.playerAccel);
    }
    for (const p of state.players) {
      p.x = clamp(p.x + p.vx, -PHYS.playerLimitX, PHYS.playerLimitX);
      p.y = clamp(p.y + p.vy, -PHYS.playerLimitY, PHYS.playerLimitY);
      p.vx *= PHYS.playerDamping; p.vy *= PHYS.playerDamping;
    }
    for (let i = 0; i < state.players.length; i++)
      for (let j = i + 1; j < state.players.length; j++)
        resolvePair(state.players[i], state.players[j]);

    const nowCarrier = state.players.find(p => p.id === carrierId) || null;
    if (nowCarrier) {
      if (pendingKick?.playerId === nowCarrier.id) {
        if (turnToward(nowCarrier, pendingKick.target)) kick(nowCarrier);
      } else {
        pendingKick = null;
        const dir = attackDir(nowCarrier.team);
        const desired = Math.hypot(nowCarrier.vx, nowCarrier.vy) > 0.18
          ? Math.atan2(nowCarrier.vy, nowCarrier.vx) : (dir > 0 ? 0 : Math.PI);
        const diff = Math.atan2(Math.sin(desired - carrierAngle),
          Math.cos(desired - carrierAngle));
        const step = clamp(diff, -PHYS.kickAngleStep, PHYS.kickAngleStep);
        carrierAngle += step;
        state.ball.x = clamp(nowCarrier.x + Math.cos(carrierAngle) * CONTACT,
          -PHYS.playerLimitX, PHYS.playerLimitX);
        state.ball.y = clamp(nowCarrier.y + Math.sin(carrierAngle) * CONTACT,
          -PHYS.playerLimitY, PHYS.playerLimitY);
        state.ball.vx = nowCarrier.vx - Math.sin(carrierAngle) * CONTACT * step;
        state.ball.vy = nowCarrier.vy + Math.cos(carrierAngle) * CONTACT * step;
      }
      if (carrierId) {
        // Roubo: defensor encostado por tempo suficiente (ruído pareado).
        const thief = state.players.filter(p => p.team !== nowCarrier.team)
          .sort((a, b) => dist(a, state.ball) - dist(b, state.ball))[0];
        if (thief && dist(thief, state.ball) <= CONTACT + 4 &&
            pairedRandom(seed, tick, thief.id, 'roubo') > 0.988) {
          if (thief.team === focal.team) ev.stealsFocalTeam++; else ev.stealsOpponent++;
          carrierId = thief.id; carrierTeam = thief.team; decisionAt = tick + 20;
          pendingKick = null;
          carrierAngle = Math.atan2(state.ball.y - thief.y, state.ball.x - thief.x);
        }
      }
    } else {
      const prevBall = { x: state.ball.x, y: state.ball.y };
      state.ball.x += state.ball.vx; state.ball.y += state.ball.vy;
      state.ball.vx *= PHYS.ballDamping; state.ball.vy *= PHYS.ballDamping;
      if (Math.abs(state.ball.y) > PHYS.halfHeight - PHYS.ballRadius &&
          Math.abs(state.ball.x) < PHYS.halfWidth) {
        state.ball.y = Math.sign(state.ball.y) * (PHYS.halfHeight - PHYS.ballRadius);
        state.ball.vy *= -0.4;
      }
      if (Math.abs(state.ball.x) > PHYS.halfWidth + 7.5 &&
          Math.abs(state.ball.y) < PHYS.goalHalfHeight) {
        outcome = state.ball.x > 0 === (attackingTeam === 'red')
          ? 'gol_do_time_com_a_bola' : 'gol_contra';
        endTick = tick;
      } else if (Math.abs(state.ball.x) > PHYS.halfWidth - PHYS.ballRadius &&
          Math.abs(state.ball.y) >= PHYS.goalHalfHeight) {
        state.ball.x = Math.sign(state.ball.x) * (PHYS.halfWidth - PHYS.ballRadius);
        state.ball.vx *= -0.46;
      }
      if (kickCooldown > 0) kickCooldown--;
      if (outcome === 'tempo_esgotado') {
        // Colisão varrida segmento×disco: a bola solta nunca atravessa um
        // jogador entre dois ticks; o primeiro contato captura.
        let hit = null;
        for (const p of state.players) {
          if (kickCooldown > 0 && p.id === lastKickerId) continue;
          const dx = state.ball.x - prevBall.x, dy = state.ball.y - prevBall.y;
          const len2 = dx * dx + dy * dy || 1;
          const t = clamp(((p.x - prevBall.x) * dx + (p.y - prevBall.y) * dy) / len2, 0, 1);
          const cx = prevBall.x + dx * t, cy = prevBall.y + dy * t;
          const d = Math.hypot(p.x - cx, p.y - cy);
          if (d <= CONTACT && (!hit || t < hit.t)) hit = { p, t, cx, cy };
        }
        if (hit) {
          state.ball.x = hit.cx; state.ball.y = hit.cy;
          carrierId = hit.p.id; carrierTeam = hit.p.team;
          if (pendingPass) {
            const completed = pendingPass.team === carrierTeam;
            if (pendingPass.team === focal.team) {
              if (completed) ev.passCompletedFocalTeam++; else ev.passInterceptedFocalTeam++;
            } else if (completed) ev.passCompletedOpponent++;
            else ev.passInterceptedOpponent++;
            pendingPass = null;
          }
          decisionAt = tick + 22; pendingKick = null;
          carrierAngle = Math.atan2(state.ball.y - hit.p.y, state.ball.x - hit.p.x);
          // Chute resolvido é fim de lance: defesa ficou com a bola, ou já
          // é o segundo chute (rebote não vira lance infinito).
          if (pendingShotTeam && (carrierTeam !== pendingShotTeam || shotsTaken >= 2)) {
            outcome = 'chute_sem_gol'; endTick = tick;
          }
          pendingShotTeam = null;
        }
      }
    }
    // Posse controlada do adversário (time oposto ao que tinha a bola).
    if (carrierTeam && carrierTeam !== attackingTeam) {
      if (controlledTeam === carrierTeam) controlledTicks++;
      else { controlledTeam = carrierTeam; controlledTicks = 1; }
      if (controlledTicks >= 30 && outcome === 'tempo_esgotado') {
        outcome = 'posse_controlada_adversario'; endTick = tick;
      }
    } else { controlledTeam = null; controlledTicks = 0; }
    // Bola solta e quase parada por 0,7s: lance morreu, fim declarado.
    if (!carrierTeam && Math.hypot(state.ball.vx, state.ball.vy) < 0.4) {
      if (++deadBallTicks >= 42 && outcome === 'tempo_esgotado') {
        outcome = 'bola_morta'; endTick = tick;
      }
    } else deadBallTicks = 0;
    // Time que tinha a bola segurou 7s sem finalizar: fim com significado
    // (manteve a posse), em vez de cortar no meio tocando de lado.
    // Passe (bola solta a caminho de companheiro) não zera a contagem.
    if (carrierTeam === attackingTeam ||
        (!carrierTeam && sameTeam === attackingTeam)) {
      sameTeam = attackingTeam; sameTeamTicks++;
    } else { sameTeam = carrierTeam; sameTeamTicks = 0; }
    if (carrierTeam === attackingTeam && sameTeamTicks >= 420 &&
        outcome === 'tempo_esgotado') {
      outcome = 'posse_mantida'; endTick = tick;
    }

    if (carrierTeam === focal.team) {
      ev.focalPossessionTicks++; ev.focalPossessionEver = true;
      if (opponentHadBall && !ev.recoveredPossession) {
        ev.recoveredPossession = true; ev.recoveryTick = tick;
      }
    } else if (carrierTeam) {
      ev.opponentPossessionTicks++; ev.opponentPossessionEver = true; opponentHadBall = true;
    } else ev.looseBallTicks++;
    ev.finalCarrierTeam = carrierTeam;
    ev.maxBallProgress = Math.max(ev.maxBallProgress, focalDir * state.ball.x);
    ev.minAttackGoalDistance = Math.min(ev.minAttackGoalDistance, dist(state.ball, goalOf(focal.team)));
    ev.minOwnGoalDistance = Math.min(ev.minOwnGoalDistance, dist(state.ball, ownGoalOf(focal.team)));
    ev.ballDistanceTravelled += dist(state.ball, prevBallPos); prevBallPos = { ...state.ball };
    ev.focalDistanceTravelled += Math.hypot(focal.x - prevFocalPos.x, focal.y - prevFocalPos.y);
    prevFocalPos = { x: focal.x, y: focal.y };
    if (outcome === 'gol_do_time_com_a_bola' && attackingTeam === focal.team &&
        ev.recoveryTick !== null && tick - ev.recoveryTick <= 180) ev.counterattack = true;
    if (collectFrames && (tick % 6 === 0 || outcome !== 'tempo_esgotado')) frames.push(snapshot(tick));
    if (outcome !== 'tempo_esgotado') break;
    if (tick === maxTicks) endTick = tick;
  }
  const ticks = Math.max(1, endTick);
  return {
    outcome, endTick, durationSeconds: Math.round(endTick / 60 * 10) / 10,
    finalBall: { x: round1(state.ball.x), y: round1(state.ball.y) },
    eventStats: { ...ev,
      focalPossessionShare: ev.focalPossessionTicks / ticks,
      opponentPossessionShare: ev.opponentPossessionTicks / ticks,
      looseBallShare: ev.looseBallTicks / ticks,
      ballAdvance: ev.maxBallProgress - focalDir * initialState.ball.x,
      finalBallProgress: focalDir * state.ball.x,
      recoverySeconds: ev.recoveryTick === null ? null : ev.recoveryTick / 60 },
    frames
  };
}

// Repetições pareadas A/B: mede o tempo de um par piloto e escolhe entre
// 30 e 100 repetições pelo orçamento; mostra a execução do desfecho mais
// frequente de cada ramo (duração mediana entre as do desfecho modal).
export function simulateBifurcation(item, {
  seedBase = item.candidateId, budgetMs = 30000, repetitions = null
} = {}) {
  const paramsOf = rep => {
    const seed = seedBase + ':rep:' + rep;
    return { rep, seed,
      jitter: rep === 0 ? 0 : 14,
      reactionDelay: rep === 0 ? 0
        : Math.floor(pairedRandom(seed, -2, item.focalPlayerId, 'atraso') * 7) };
  };
  // Passada 1: só metadados (desfecho/duração), nenhum frame retido. Reter
  // os frames de até 100 pares A/B por item ajudava a estourar o heap.
  const runPairMeta = rep => {
    const { seed, jitter, reactionDelay } = paramsOf(rep);
    const meta = branch => {
      const result = simulateBranch(item.initialState, item.focalPlayerId,
        item.options[branch === 'A' ? 0 : 1],
        { seed, jitter, reactionDelay, collectFrames: false });
      return { outcome: result.outcome, endTick: result.endTick, eventStats: result.eventStats };
    };
    return { rep, seed, A: meta('A'), B: meta('B') };
  };
  const started = Date.now();
  const pairs = [runPairMeta(0)];
  const pilotMs = Math.max(1, Date.now() - started);
  const reps = repetitions
    ? clamp(Math.floor(repetitions), MIN_REPETITIONS, MAX_REPETITIONS)
    : clamp(Math.floor(budgetMs / pilotMs), MIN_REPETITIONS, MAX_REPETITIONS);
  for (let rep = 1; rep < reps; rep++) pairs.push(runPairMeta(rep));
  const countsOf = branch => {
    const counts = {};
    for (const pair of pairs) counts[pair[branch].outcome] =
      (counts[pair[branch].outcome] || 0) + 1;
    return counts;
  };
  const frequentOf = counts => Object.entries(counts)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0];
  const countsA = countsOf('A'), countsB = countsOf('B');
  const frequentA = frequentOf(countsA), frequentB = frequentOf(countsB);
  // Representativa é a MESMA repetição nos dois ramos (mesma semente, jitter
  // e atraso): a única diferença visual entre A e B é a decisão do focal.
  // patch1905: representativa com tempos A/B parecidos (10,9s x 1,0s
  // enviesa o voto); diferenca de duracao manda, soma desempata.
  const porTempoParecido = (x, y) =>
    (Math.abs(x.A.endTick - x.B.endTick) - Math.abs(y.A.endTick - y.B.endTick)) ||
    ((x.A.endTick + x.B.endTick) - (y.A.endTick + y.B.endTick));
  const bothModal = pairs.filter(pair =>
    pair.A.outcome === frequentA && pair.B.outcome === frequentB)
    .sort(porTempoParecido);
  const representativePool = bothModal.length ? bothModal
    : [...pairs].sort(porTempoParecido);
  const representativeMeta = representativePool[Math.floor(representativePool.length / 4)];
  const summarize = branch => {
    const counts = branch === 'A' ? countsA : countsB;
    const frequentOutcome = branch === 'A' ? frequentA : frequentB;
    // Passada 2: reexecuta só a repetição representativa (mesma semente =
    // mesmo resultado determinístico) pra capturar os frames dela.
    const { seed, jitter, reactionDelay } = paramsOf(representativeMeta.rep);
    const representative = simulateBranch(item.initialState, item.focalPlayerId,
      item.options[branch === 'A' ? 0 : 1], { seed, jitter, reactionDelay });
    const evs = pairs.map(pair => pair[branch].eventStats).filter(Boolean);
    const mean = key => evs.length
      ? Math.round(evs.reduce((sum, e) => sum + (e[key] || 0), 0) / evs.length * 1000) / 1000 : null;
    const count = key => evs.filter(e => e[key]).length;
    const total = key => evs.reduce((sum, e) => sum + (e[key] || 0), 0);
    const recoveryTimes = evs.map(e => e.recoverySeconds).filter(v => v !== null);
    return {
      outcomeCounts: counts,
      eventStats: evs.length ? {
        repetitions: evs.length,
        recoveredPossessionCount: count('recoveredPossession'),
        focalPossessionEverCount: count('focalPossessionEver'),
        opponentPossessionEverCount: count('opponentPossessionEver'),
        counterattackCount: count('counterattack'),
        finalFocalPossessionCount: evs.filter(e => e.finalCarrierTeam === item.focalTeam).length,
        passAttemptsFocalTeam: total('passAttemptsFocalTeam'),
        passCompletedFocalTeam: total('passCompletedFocalTeam'),
        passInterceptedFocalTeam: total('passInterceptedFocalTeam'),
        passAttemptsOpponent: total('passAttemptsOpponent'),
        passCompletedOpponent: total('passCompletedOpponent'),
        passInterceptedOpponent: total('passInterceptedOpponent'),
        shotsFocalTeam: total('shotsFocalTeam'), shotsOpponent: total('shotsOpponent'),
        stealsFocalTeam: total('stealsFocalTeam'), stealsOpponent: total('stealsOpponent'),
        focalPossessionShareMean: mean('focalPossessionShare'),
        opponentPossessionShareMean: mean('opponentPossessionShare'),
        looseBallShareMean: mean('looseBallShare'),
        ballAdvanceMean: mean('ballAdvance'),
        finalBallProgressMean: mean('finalBallProgress'),
        minAttackGoalDistanceMean: mean('minAttackGoalDistance'),
        minOwnGoalDistanceMean: mean('minOwnGoalDistance'),
        ballDistanceTravelledMean: mean('ballDistanceTravelled'),
        focalDistanceTravelledMean: mean('focalDistanceTravelled'),
        durationSecondsMean: Math.round(pairs.reduce((sum, pair) =>
          sum + pair[branch].endTick / 60, 0) / pairs.length * 100) / 100,
        recoverySecondsMean: recoveryTimes.length
          ? Math.round(recoveryTimes.reduce((a, b) => a + b, 0) / recoveryTimes.length * 100) / 100 : null
      } : null,
      frequentOutcome,
      frequentShare: Math.round(counts[frequentOutcome] / pairs.length * 1000) / 1000,
      representative: {
        seed, outcome: representative.outcome,
        endTick: representative.endTick,
        durationSeconds: representative.durationSeconds,
        frames: representative.frames
      }
    };
  };
  return {
    controllerVersion: THOR_CONTROLLER_VERSION,
    bifurcationVersion: BIFURCATION_VERSION,
    physicsVersion: BIFURCATION_PHYSICS_VERSION,
    physics: { kickImpulse: PHYS.kickImpulse, kickAngleStep: PHYS.kickAngleStep,
      contactDistance: CONTACT, note: 'Impulso fixo e giro do portador como no motor do projeto; controlador heurístico, não rede neural.' },
    repetitions: reps,
    pilotMs,
    budgetMs,
    elapsedMs: Date.now() - started,
    seeds: pairs.map(pair => pair.seed),
    commandVariation: 'jitter de alvo até 14 unidades e atraso de reação de 0 a 6 ticks; física idêntica em todas as repetições',
    perception: { extrapolationMs: EXTRAPOLATION_TYPICAL_MS,
      ticks: extrapolationTicks(), mechanicsVersion: MECHANICS_VERSION,
      note: 'Extra 200 como percepção dos agentes (decidem olhando o ' +
        'estado previsto 200 ms à frente, com rebote de parede/trave); ' +
        'física autoritativa inalterada. Fake shot e uso de cliente/OS ' +
        'não são observáveis no replay.' },
    representativeRep: representativeMeta.rep,
    branches: { A: summarize('A'), B: summarize('B') }
  };
}

// Explicação específica do lance: mede o estado inicial guardado no item
// (vale também pra conjunto antigo, sem regenerar nem mudar voto). Nada de
// frase por tipo de jogada: cada número abaixo sai das posições reais de
// focal, bola, companheiros, adversários e gols naquele estado.
const segmentDistance = (point, from, to) => {
  const dx = to.x - from.x, dy = to.y - from.y, len2 = dx * dx + dy * dy || 1;
  const t = clamp(((point.x - from.x) * dx + (point.y - from.y) * dy) / len2, 0, 1);
  return Math.hypot(point.x - (from.x + dx * t), point.y - (from.y + dy * t));
};
const nearestOpponent = (state, point, team) => state.players
  .filter(p => p.team !== team)
  .map(p => ({ player: p, label: roleLabel(p), distance: dist(p, point) }))
  .sort((a, b) => a.distance - b.distance)[0] || null;
const r0 = v => Math.round(v);
const r2 = v => Math.round(v * 100) / 100;
const r3 = v => Math.round(v * 1000) / 1000;

// Decompõe scoreOption nos termos exatos da fórmula (mesmos pesos e tetos),
// pra matemática mostrar de onde saiu cada nota, sem conta paralela.
function scoreComponents(state, focal, option) {
  const dir = attackDir(focal.team), target = option.target;
  const progress = dir * (target.x - focal.x);
  const lane = laneOpenness(state, focal, target, focal.team);
  const space = spaceAround(state, target, focal.team);
  const c = (name, raw, weight, contribution) =>
    ({ name, raw: r2(raw), weight, contribution: r3(contribution) });
  switch (option.kind) {
    case 'pass': return [
      c('progresso do destino', progress, 0.012, progress * 0.012),
      c('folga da linha (teto 120)', Math.min(lane, 120), 0.02, Math.min(lane, 120) * 0.02),
      c('espaço no destino (teto 150)', Math.min(space, 150), 0.012, Math.min(space, 150) * 0.012),
      c('distância do passe', dist(focal, target), -0.004, -dist(focal, target) * 0.004)];
    case 'shoot': {
      const goal = goalOf(focal.team);
      const angle = Math.abs(Math.atan2(target.y - focal.y, dir * (goal.x - focal.x)));
      const focalSpace = spaceAround(state, focal, focal.team);
      return [
        c('base do chute', 1, 2.2, 2.2),
        c('distância focal→gol de ataque', dist(focal, goal), -0.006, -dist(focal, goal) * 0.006),
        c('ângulo pro canto (rad)', angle, -1.4, -angle * 1.4),
        c('espaço no focal (teto 100)', Math.min(focalSpace, 100), 0.01, Math.min(focalSpace, 100) * 0.01)];
    }
    case 'dribble': return [
      c('progresso do destino', progress, 0.014, progress * 0.014),
      c('espaço no destino (teto 150)', Math.min(space, 150), 0.014, Math.min(space, 150) * 0.014),
      c('aperto da linha abaixo de 60', Math.max(0, 60 - lane), -0.02, -Math.max(0, 60 - lane) * 0.02)];
    case 'run': return [
      c('progresso do destino', progress, 0.010, progress * 0.010),
      c('espaço no destino (teto 160)', Math.min(space, 160), 0.016, Math.min(space, 160) * 0.016),
      c('distância do destino ao centro |y|', Math.abs(target.y), -0.002, -Math.abs(target.y) * 0.002)];
    case 'press': return [
      c('base da pressão', 1, 2.4, 2.4),
      c('distância focal→bola', dist(focal, state.ball), -0.008, -dist(focal, state.ball) * 0.008),
      c('folga da linha até a bola (teto 100)', Math.min(lane, 100), 0.004, Math.min(lane, 100) * 0.004)];
    case 'cover': {
      const goal = ownGoalOf(focal.team);
      const laneToGoal = laneOpenness(state, state.ball, goal, otherTeam(focal.team));
      return [
        c('base da cobertura', 1, 1.2, 1.2),
        c('fecho da linha bola→gol próprio (90 − folga, piso 0)',
          Math.max(0, 90 - laneToGoal), 0.012, Math.max(0, 90 - laneToGoal) * 0.012),
        c('distância até o ponto de cobertura', dist(focal, target), -0.003, -dist(focal, target) * 0.003)];
    }
    case 'hold': return [
      c('base de manter posição', 1, 0.8, 0.8),
      c('espaço no focal (teto 120)', Math.min(space, 120), 0.006, Math.min(space, 120) * 0.006)];
    default: return [];
  }
}


export function humanDistance(d){const passos=Math.max(1,Math.round(d/30));const pct=Math.round(d/11);
 const perto=d<45?'colado':d<90?'perto':d<180?'a meia distância':d<350?'longe':'bem longe';
 return perto+' ('+passos+(passos===1?' passo':' passos')+', '+pct+'% do campo)';}
export function zoneLabel(x,y){const terco=x<-183?'perto do gol da esquerda':x>183?'perto do gol da direita':'no meio-campo';
 const faixa=y<-80?'faixa de cima':y>80?'faixa de baixo':'pelo meio';return terco+', '+faixa;}
export function bifurcationChoiceExplanation(item) {
  const state = item?.initialState;
  const focal = state?.players?.find(p => p.id === item.focalPlayerId);
  if (!state?.ball || !focal || item.options?.length !== 2) return null;
  const dir = attackDir(focal.team);
  const ownGoal = ownGoalOf(focal.team), attackGoal = goalOf(focal.team);
  const metricsOf = option => {
    const target = option.target;
    const receiver = option.targetPlayerId
      ? state.players.find(p => p.id === option.targetPlayerId) : null;
    const pressureTarget = nearestOpponent(state, receiver || target, focal.team);
    const laneFrom = ['pass', 'shoot'].includes(option.kind) ? state.ball : focal;
    const components = scoreComponents(state, focal, option);
    return {
      id: option.id, kind: option.kind, label: option.label,
      receiverLabel: receiver ? roleLabel(receiver) : null,
      target: { x: r0(target.x), y: r0(target.y) },
      progress: r0(dir * (target.x - focal.x)),
      lateralShift: r0(Math.abs(target.y - focal.y)),
      moveDistance: r0(dist(focal, target)),
      laneClearance: r0(laneOpenness(state, laneFrom, target, focal.team)),
      targetSpace: r0(spaceAround(state, target, focal.team)),
      pressureLabel: pressureTarget?.label || null,
      pressureDistance: pressureTarget ? r0(pressureTarget.distance) : null,
      focalBallDistance: r0(dist(focal, state.ball)),
      targetBallDistance: r0(dist(target, state.ball)),
      targetOwnGoalDistance: r0(dist(target, ownGoal)),
      targetAttackGoalDistance: r0(dist(target, attackGoal)),
      goalLaneDistance: r0(segmentDistance(target, state.ball, ownGoal)),
      receiverDistance: receiver ? r0(dist(focal, receiver)) : null,
      receiverOwnGoalDistance: receiver ? r0(dist(receiver, ownGoal)) : null,
      receiverAttackGoalDistance: receiver ? r0(dist(receiver, attackGoal)) : null,
      score: r3(components.reduce((sum, part) => sum + part.contribution, 0)),
      components
    };
  };
  const metrics = { A: metricsOf(item.options[0]), B: metricsOf(item.options[1]) };
  const preferred = metrics.A.score >= metrics.B.score ? 'A' : 'B';
  const other = preferred === 'A' ? 'B' : 'A';
  const p = metrics[preferred], o = metrics[other];
  const focalPressure = nearestOpponent(state, focal, focal.team);
  const ballPressure = nearestOpponent(state, state.ball, focal.team);
  const positions = state.players.map(pl => roleLabel(pl) + ': ' + zoneLabel(pl.x, pl.y)).join(' · ');

  // Porquê em fala normal do lance: 2 frases, sem distância nem jargão.
  const factsFor = (m, n, branch, rival) => {
    const facts = [];
    const add = (gain, text) => { if (gain > 0) facts.push({ gain, text }); };
    if (m.laneClearance - n.laneClearance >= 8) add((m.laneClearance - n.laneClearance) / 40,
      ['pass','shoot'].includes(m.kind)
        ? 'a linha de passe tá mais livre, com menos chance de corte'
        : 'o caminho dele tá mais livre, longe do marcador');
    if (['pass','run','dribble'].includes(m.kind) && m.progress >= 60 &&
        m.progress - n.progress >= 30 && m.laneClearance >= 25)
      add((m.progress - n.progress) / 50,
        m.kind === 'pass' ? 'o passe quebra a linha e abre espaço na frente'
          : 'ele quebra a linha e abre espaço na frente');
    if (m.pressureDistance !== null && n.pressureDistance !== null &&
        m.pressureDistance - n.pressureDistance >= 8)
      add((m.pressureDistance - n.pressureDistance) / 40,
        m.receiverLabel ? m.receiverLabel + ' recebe com mais espaço, longe do marcador'
          : 'ele termina com mais espaço, longe do marcador');
    if (['pass','run','dribble','shoot'].includes(m.kind) && m.progress - n.progress >= 15) add((m.progress - n.progress) / 60,
      m.kind === 'pass' ? 'a bola avança mais' : 'ele avança mais');
    if (['press','cover','run'].includes(m.kind) && n.targetBallDistance - m.targetBallDistance >= 15) add((n.targetBallDistance - m.targetBallDistance) / 60,
      'ele chega mais perto de quem tá com a bola');
    if (['press','cover'].includes(m.kind) && n.goalLaneDistance - m.goalLaneDistance >= 8) add((n.goalLaneDistance - m.goalLaneDistance) / 40,
      'ele fecha melhor o caminho pro gol');
    if (['run','dribble','shoot'].includes(m.kind) && n.targetAttackGoalDistance - m.targetAttackGoalDistance >= 15)
      add((n.targetAttackGoalDistance - m.targetAttackGoalDistance) / 60,
        'ele termina mais perto do gol');
    if (n.moveDistance - m.moveDistance >= 20) add((n.moveDistance - m.moveDistance) / 80,
      m.kind === 'pass' ? 'o passe é mais curto' : 'ele chega antes no ponto');
    return facts.sort((a, b) => b.gain - a.gain);
  };
  const gains = factsFor(p, o, preferred, other);
  const costs = factsFor(o, p, other, preferred);
  // Narrativa normal profunda: contexto do lance (pressão/prisão, marcador
  // fechando a outra opção, passe abrindo), sem jargão nem distância crua.
  const focalName = roleLabel(focal);
  const parts = [];
  if (focalPressure && focalPressure.distance < 90 && dist(focal, state.ball) < 60)
    parts.push(focalName + ' tava pressionado, com ' + focalPressure.label +
      ' em cima dele, e precisava sair da prisão sem entregar a bola');
  else if (focalPressure && focalPressure.distance < 90)
    parts.push(focalName + ' tava com ' + focalPressure.label +
      ' colado nele, então qualquer movimento errado fechava a jogada');
  else if (item.category === 'defensiva')
    parts.push('O perigo vinha pelo meio e ' + focalName +
      ' tinha que decidir entre sair na bola ou proteger o gol');
  else if (item.category === 'sem_bola')
    parts.push(focalName + ' tava sem a bola e o time precisava de uma opção de passe que não estivesse marcada');
  else
    parts.push(focalName + ' tinha a bola e precisava escolher a saída que o adversário não tinha fechado');
  if (p.kind === 'pass' && p.receiverLabel) {
    let t = 'Passando pro ' + p.receiverLabel + ', ele abre o passe';
    if (o.receiverLabel && o.pressureLabel && o.pressureDistance !== null && o.pressureDistance < 90)
      t += ' porque o ' + o.pressureLabel + ' marcou o ' + o.receiverLabel +
        ' e fechou a opção ' + other;
    if (p.pressureDistance !== null && p.pressureDistance >= 120)
      t += ', e o ' + p.receiverLabel + ' recebe livre, longe do marcador, pro time respirar';
    else if (p.laneClearance >= 40)
      t += ', com a linha livre e pouca chance de corte no caminho';
    parts.push(t);
  } else if (gains.length) {
    parts.push('Em ' + preferred + ', ' + gains[0].text +
      (gains[1] ? ' e ' + gains[1].text : ''));
  }
  if (p.progress >= 60 && p.laneClearance >= 25 && p.kind !== 'pass')
    parts.push('Isso quebra a linha do adversário e abre espaço na frente');
  if (costs.length && !(p.kind === 'pass' && o.pressureDistance !== null && o.pressureDistance < 90))
    parts.push('Em ' + other + ', ' + costs[0].text + ', mas não compensa o resto');
  const mech = mechanicsSpeech(item.mechanicsSignals);
  if (mech) parts.push(mech.replace(/\.$/, ''));
  const sentence1 = parts.join('. ') + '.';
  const sentence2 = 'Por isso ' + preferred + ' foi a melhor opção.';
  // Stats na fala (só diferença >=5 pontos nas repetições guardadas):
  // contra-ataque, passe cortado, bola nas costas, em linguagem de jogo.
  let statsSpeech = '';
  const sim = item.simulation;
  if (sim?.branches?.A && sim?.branches?.B) {
    const reps = sim.repetitions || 100;
    const ev = b => sim.branches[b].eventStats;
    const oc = b => sim.branches[b].outcomeCounts;
    const pctEv = (b, k) => ev(b) ? Math.round((ev(b)[k] || 0) / reps * 100) : null;
    const pctOc = (b, k) => oc(b) ? Math.round((oc(b)[k] || 0) / reps * 100) : null;
    const passRate = (b, ok, att) => ev(b) && ev(b)[att]
      ? Math.round(ev(b)[ok] / ev(b)[att] * 100) : null;
    const facts = [];
    const addStat = (label, a, b, lowerBetter) => {
      if (a === null || b === null) return;
      if ((lowerBetter ? a < b : a > b) && Math.abs(a - b) >= 5)
        facts.push({ diff: Math.abs(a - b),
          text: label + ' ' + a + '% em ' + preferred + ' contra ' + b + '% em ' + other });
    };
    addStat('gerou contra-ataque em', pctEv(preferred, 'counterattackCount'), pctEv(other, 'counterattackCount'));
    addStat('recuperou a posse em', pctEv(preferred, 'recoveredPossessionCount'), pctEv(other, 'recoveredPossessionCount'));
    addStat('terminou com a posse em', pctEv(preferred, 'finalFocalPossessionCount'), pctEv(other, 'finalFocalPossessionCount'));
    addStat('o passe cortado foi só', passRate(preferred, 'passInterceptedFocalTeam', 'passAttemptsFocalTeam'),
      passRate(other, 'passInterceptedFocalTeam', 'passAttemptsFocalTeam'), true);
    addStat('o passe certo foi', passRate(preferred, 'passCompletedFocalTeam', 'passAttemptsFocalTeam'),
      passRate(other, 'passCompletedFocalTeam', 'passAttemptsFocalTeam'));
    addStat('saiu gol em', pctOc(preferred, 'gol_do_time_com_a_bola'), pctOc(other, 'gol_do_time_com_a_bola'));
    addStat('tomou bola nas costas e o adversário ficou com a posse em',
      pctOc(preferred, 'posse_controlada_adversario'), pctOc(other, 'posse_controlada_adversario'), true);
    addStat('tomou gol em', pctOc(preferred, 'gol_contra'), pctOc(other, 'gol_contra'), true);
    addStat('finalizou e a defesa ficou com a bola em',
      pctOc(preferred, 'chute_sem_gol'), pctOc(other, 'chute_sem_gol'));
    addStat('manteve a posse até o fim em',
      pctOc(preferred, 'posse_mantida'), pctOc(other, 'posse_mantida'));
    const top = facts.sort((x, y) => y.diff - x.diff).slice(0, 3);
    if (top.length) statsSpeech = ' Nas ' + reps + ' repetições, ' +
      top.map(f => f.text).join(', ') + '.';
  }
  const scoreDiff = r3(metrics.A.score - metrics.B.score);
  const probabilityA = 1 / (1 + Math.exp(-scoreDiff));
  const entropy = -(probabilityA * Math.log2(probabilityA || 1e-9) +
    (1 - probabilityA) * Math.log2(1 - probabilityA || 1e-9));
  return {
    bestOption: preferred,
    summary: sentence1.replace(/ Por isso [AB] foi a melhor opção\.$/, '') + statsSpeech + ' ' + sentence2,
    metrics,
    positions,
    focalLabel: roleLabel(focal),
    focalBallDistance: r0(dist(focal, state.ball)),
    focalOwnGoalDistance: r0(dist(focal, ownGoal)),
    focalAttackGoalDistance: r0(dist(focal, attackGoal)),
    focalPressure: focalPressure
      ? { label: focalPressure.label, distance: r0(focalPressure.distance) } : null,
    ballPressure: ballPressure
      ? { label: ballPressure.label, distance: r0(ballPressure.distance) } : null,
    scoreA: metrics.A.score, scoreB: metrics.B.score, scoreDiff,
    probabilityA: r3(probabilityA), doubt: r3(clamp(entropy, 0, 1))
  };
}

function branchExplanation(item, simulation) {
  const preferred = item.thorPreference.preferred;
  const other = preferred === 'A' ? 'B' : 'A';
  const stats = branch => simulation.branches[branch];
  const pct = branch => Math.round(stats(branch).frequentShare * 100);
  const outcome = branch => stats(branch).frequentOutcome.replaceAll('_', ' ');
  const reasonFor = branch => branch + ': ' + outcome(branch) + ' em ' +
    pct(branch) + '% das ' + simulation.repetitions + ' repetições.';
  const specific = bifurcationChoiceExplanation(item);
  return {
    bestOption: preferred,
    summary: specific?.summary ||
      'Sem medidas do lance guardadas; vale o desfecho nas repetições abaixo.',
    metrics: specific?.metrics || null,
    positions: specific?.positions || null,
    scoreA: specific?.scoreA ?? null, scoreB: specific?.scoreB ?? null,
    scoreDiff: specific?.scoreDiff ?? null,
    branchReasons: { A: reasonFor('A'), B: reasonFor('B') }
  };
}

export function buildDailyBifurcationSet({ experiences, candidates: pooledCandidates,
  totalCandidates, retainedCandidates, date, usedCandidateIds = [],
  usedPlayIds = [], usedExperiences = [], seedSalt = '',
  budgetMs = 30000, repetitions = null, generatedAt } = {}) {
  const candidates = pooledCandidates || bifurcationCandidates(experiences);
  const rejected = [];
  // A diferente de B garantido: se a execução representativa sair idêntica,
  // o candidato é descartado e a seleção tenta o próximo, sem fabricar.
  for (let attempt = 0; attempt < 25; attempt++) {
    const selection = selectDailyBifurcations(candidates, date,
      [...usedCandidateIds, ...rejected],
      { usedPlayIds, usedExperiences, seedSalt });
    if (!selection.ok) return { ...selection,
      candidates: totalCandidates ?? candidates.length,
      candidatePool: retainedCandidates ?? candidates.length,
      rejectedIdenticalBranches: rejected,
      trainingStarted: false, modelTouched: false, memoryMutated: false };
    const items = [];
    let identical = null;
    for (const item of selection.items) {
      const simulation = simulateBifurcation(item, { budgetMs, repetitions });
      simulation.visualDivergence = branchVisualDivergence(simulation, item.focalPlayerId);
      if (!branchesAreDistinct(simulation, item.focalPlayerId)) { identical = item; break; }
      items.push({
        itemId: item.itemId, slot: item.slot, candidateId: item.candidateId,
        playId: item.playId, category: item.category, kind: item.kind,
        selectionMode: item.selectionMode, measuredOnly: item.measuredOnly,
        trainingEligible: item.trainingEligible, testOnly: false,
        curated: isCuratedCandidate(item),
        priority: isCuratedCandidate(item) ? 'curated-ingest-first' : 'memory',
        focalPlayerId: item.focalPlayerId, focalLabel: item.focalLabel,
        focalTeam: item.focalTeam, provenance: item.provenance,
        initialState: item.initialState,
        mechanicsSignals: item.mechanicsSignals || null,
        options: item.options,
        thorPreference: { ...item.thorPreference,
          explanation: branchExplanation(item, simulation) },
        simulation
      });
    }
    if (identical) { rejected.push(identical.candidateId, identical.playId); continue; }
    return {
      ok: true, date, timezone: 'America/Sao_Paulo',
      bifurcationVersion: BIFURCATION_VERSION,
      controllerVersion: THOR_CONTROLLER_VERSION,
      physicsVersion: BIFURCATION_PHYSICS_VERSION, testOnly: false,
      quota: DAILY_QUOTA, randomCategory: selection.randomCategory, seedSalt: seedSalt || null,
      candidates: totalCandidates ?? candidates.length,
      candidatePool: retainedCandidates ?? candidates.length,
      rejectedIdenticalBranches: rejected,
      generatedAt: generatedAt || new Date().toISOString(),
      items,
      trainingStarted: false, modelTouched: false, memoryMutated: false
    };
  }
  return { ok: false, date,
    reason: 'Só apareceram candidatos com ramos A/B visualmente iguais; nada foi publicado nem fabricado.',
    rejectedIdenticalBranches: rejected,
    candidates: totalCandidates ?? candidates.length,
    candidatePool: retainedCandidates ?? candidates.length,
    trainingStarted: false, modelTouched: false, memoryMutated: false };
}
