// Aceitação do mapa do THOR por FÍSICA + DIMENSÕES + JOGADORES, não pelo
// nome. Nome é só registro: mapa renomeado com a física certa entra; mapa
// com nome certo e física/dimensão errada não entra.
// Referência: BAZINGA.hbs — 620x270, fundo 550x240, gol de 160,
// bola r6.25/bCoef0.4/damping0.99/invMass1.5, jogador bCoef0/accel0.11/
// kickingAccel0.083/kick5, 3x3 simultâneo.
// v4 (29/12): ingest-log da VPS provou decisao por nome fragil
// (nome_nao_e_bazinga_x3 derrubando "Futsal x3  by Bazinga" com dois
// espacos, observed null). Bump de versao faz o ingest limpar os
// descartados antigos do manifest e reprocessar o backlog pelo filtro
// de dimensao/fisica/3x3; a coleta tambem reabre descartado de versao
// velha. Nome continua so pista normalizada, nunca decisao.
export const MAP_FILTER_VERSION = 4;
export const BAZINGA_X3 = Object.freeze({
  width: 620, height: 270, bgWidth: 550, bgHeight: 240,
  goalWidth: 160, goalCount: 2,
  ballRadius: 6.25, ballBcoef: 0.4, ballDamping: 0.99, ballInvMass: 1.5,
  playerRadius: 15, playerBcoef: 0, playerAccel: 0.11,
  playerKickingAccel: 0.083, playerKickStrength: 5,
  // physicsSha256 visto nos registros reais da memória (schemaVersion 2)
  physicsSha256: ['338a4bc34556e110869c5dd35c33157e7ac39c6988a73924a75eb849b9351532'],
});

const near = (value, expected, tol = 0.011) =>
  Number.isFinite(Number(value)) && Math.abs(Number(value) - expected) <= tol;
const present = value => value !== null && value !== undefined && value !== '';

export function normalizeStadiumName(name) {
  return String(name ?? '').normalize('NFKC').toLowerCase()
    .replace(/[×✘]/g, 'x').replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');
}
// Só dica/registro — nunca decide aceitação sozinho.
export function nameLooksBazingaX3(name) {
  const norm = normalizeStadiumName(name);
  return norm.includes('bazinga') && /(^| )futsal ?x ?3( |$)/.test(norm);
}

function physicsEvidence(s) {
  if (s.physicsSha256 && BAZINGA_X3.physicsSha256.includes(String(s.physicsSha256)))
    return { ok: true, via: 'physicsSha256', checked: 1, matched: 1 };
  const fields = [
    ['ballRadius', s.ballRadius ?? s.ballPhysics?.radius],
    ['ballBcoef', s.ballBcoef ?? s.ballPhysics?.bCoef],
    ['ballDamping', s.ballDamping ?? s.ballPhysics?.damping],
    ['ballInvMass', s.ballInvMass ?? s.ballPhysics?.invMass],
    ['playerRadius', s.playerRadius ?? s.playerPhysics?.radius],
    ['playerBcoef', s.playerBcoef ?? s.playerPhysics?.bCoef],
    ['playerAccel', s.playerAccel ?? s.playerPhysics?.acceleration],
    ['playerKickingAccel', s.playerKickingAccel ?? s.playerPhysics?.kickingAcceleration],
    ['playerKickStrength', s.playerKickStrength ?? s.playerPhysics?.kickStrength],
  ].filter(([, value]) => present(value));
  const matched = fields.filter(([key, value]) => near(value, BAZINGA_X3[key], 0.0011));
  // Física provada: pelo menos 3 parâmetros presentes e TODOS batendo.
  return { ok: fields.length >= 3 && matched.length === fields.length,
    via: 'parametros', checked: fields.length, matched: matched.length };
}

function rosterEvidence(roster) {
  if (!roster) return { ok: null, red: null, blue: null };
  const red = Number(roster.red ?? roster.redCount ?? roster.rosterSize?.red);
  const blue = Number(roster.blue ?? roster.blueCount ?? roster.rosterSize?.blue);
  if (!Number.isFinite(red) || !Number.isFinite(blue)) return { ok: null, red: null, blue: null };
  return { ok: red === 3 && blue === 3, red, blue };
}

// summary: stadiumSummary (width/height/bg*/goal*/ball*/player*/hashes) ou
// objeto .hbs (width/height/bg/ballPhysics/playerPhysics/goals).
// roster: {red,blue} simultâneo; sem roster, jogadores ficam "a conferir"
// (quem chama precisa provar 3x3 nas amostras — ingest faz isso).
export function assessBazingaX3Stadium(summary, roster = null) {
  const s = summary && typeof summary === 'object' ? summary : {};
  const dimensions = {
    width: s.width, height: s.height,
    ok: near(s.width, BAZINGA_X3.width, 0.01) && near(s.height, BAZINGA_X3.height, 0.01),
  };
  const bgWidth = s.bgWidth ?? s.bg?.width, bgHeight = s.bgHeight ?? s.bg?.height;
  const background = {
    ok: !present(bgWidth) && !present(bgHeight) ? null
      : near(bgWidth, BAZINGA_X3.bgWidth, 0.01) && near(bgHeight, BAZINGA_X3.bgHeight, 0.01),
  };
  const goalCount = s.goalCount ?? (Array.isArray(s.goals) ? s.goals.length : null);
  const goalWidth = s.goalWidth ?? (Array.isArray(s.goals) && s.goals[0]
    ? Math.hypot(s.goals[0].p1[0] - s.goals[0].p0[0], s.goals[0].p1[1] - s.goals[0].p0[1]) : null);
  const goals = {
    ok: !present(goalCount) && !present(goalWidth) ? null
      : (!present(goalCount) || Number(goalCount) === BAZINGA_X3.goalCount) &&
        (!present(goalWidth) || near(goalWidth, BAZINGA_X3.goalWidth, 0.01)),
  };
  const physics = physicsEvidence(s);
  const players = rosterEvidence(roster);
  const reasons = [];
  if (!dimensions.ok) reasons.push('dimensao_errada');
  if (background.ok === false) reasons.push('fundo_errado');
  if (goals.ok === false) reasons.push('gol_errado');
  if (!physics.ok) reasons.push('fisica_diferente');
  if (players.ok === false) reasons.push('nao_3x3');
  return {
    accepted: reasons.length === 0,
    reasons,
    nameHint: nameLooksBazingaX3(s.name),
    dimensions, background, goals, physics, players,
    // Medido de verdade, pra log/manifest nunca vir observed null.
    observed: {
      name: s.name ?? null,
      width: s.width ?? null, height: s.height ?? null,
      bgWidth: bgWidth ?? null, bgHeight: bgHeight ?? null,
      goalWidth: goalWidth ?? null, goalCount: goalCount ?? null,
      physicsSha256: s.physicsSha256 ?? null,
      physicsChecked: physics.checked, physicsMatched: physics.matched,
      players: { red: players.red, blue: players.blue },
    },
  };
}

export function isBazingaX3Stadium(summary, roster = null) {
  return assessBazingaX3Stadium(summary, roster).accepted;
}
// Compat: string (só nome) nunca aceita; objeto decide por física/dimensão.
export function isBazingaX3Map(input, roster = null) {
  if (!input || typeof input !== 'object') return false;
  return isBazingaX3Stadium(input, roster);
}
export function mapRejectReason(summary, roster = null) {
  const verdict = assessBazingaX3Stadium(summary, roster);
  return verdict.accepted ? null : verdict.reasons[0];
}

// Prioridade da fila: coleção curada sempre antes de scrap/quarentena comum.
const CURATED_MARK = /(ingest-rar|curad|replays-103|colecao|coleção)/i;
export function queuePriority(item) {
  const text = [item?.source, item?.collectionSource, item?.path, item?.file,
    item?.name, item?.filename, item?.id].filter(Boolean).join(' ');
  if (item?.curated === true || item?.priority === 'curated') return 0;
  return CURATED_MARK.test(text) ? 0 : 1;
}
export function compareReplayQueue(a, b) {
  const byPriority = queuePriority(a) - queuePriority(b);
  if (byPriority) return byPriority;
  const ta = Date.parse(a?.queuedAt || a?.createdAt || a?.enqueuedAt || '') || a?.mtimeMs || 0;
  const tb = Date.parse(b?.queuedAt || b?.createdAt || b?.enqueuedAt || '') || b?.mtimeMs || 0;
  if (ta !== tb) return ta - tb;
  return String(a?.path || a?.file || a?.name || a?.id || '')
    .localeCompare(String(b?.path || b?.file || b?.name || b?.id || ''));
}
export function sortReplayQueue(items) {
  return [...items].sort(compareReplayQueue);
}
