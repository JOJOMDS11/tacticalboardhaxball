// Offline HBR2 tactical-understanding audit.
// This module is read-only with respect to training, active models and challenge generation.
import { extractTechniqueEvents } from './hbr2-technical-learning.mjs';

export const HBR2_UNDERSTANDING_AUDIT_VERSION = 'hbr2-understanding-audit-v1';
export const HBR2_UNDERSTANDING_DOMAINS = Object.freeze([
  'possession',
  'spatialStructure',
  'pressureAndCover',
  'passing',
  'receiving',
  'finishing',
  'goalkeeper',
  'offBallMovement',
  'transitions'
]);
export const HBR2_UNDERSTANDING_REQUIREMENTS = Object.freeze({
  observationsPerDomain: 30,
  matchesPerDomain: 5,
  humanReviewedDecisions: 200,
  independentMatches: 50,
  reviewersPerDecision: 2,
  minimumReviewerKappa: 0.6
});

const validLabels = new Set(['poor', 'neutral', 'good']);
const clamp01 = value => Math.max(0, Math.min(1, value));
const round = value => value == null ? null : Number(value.toFixed(4));
const teamOf = value => {
  const team = String(value ?? '').toLowerCase();
  if (team === 'red' || team === 'r' || team === '0') return 'red';
  if (team === 'blue' || team === 'b' || team === '1') return 'blue';
  return '';
};
const ballOf = sample => {
  const ball = sample?.ball;
  if (Array.isArray(ball) && ball.length >= 2 && Number.isFinite(+ball[0]) && Number.isFinite(+ball[1])) {
    return { x: +ball[0], y: +ball[1] };
  }
  if (ball && Number.isFinite(+ball.x) && Number.isFinite(+ball.y)) return { x: +ball.x, y: +ball.y };
  return null;
};
const playersOf = sample => (Array.isArray(sample?.players) ? sample.players : [])
  .map((player, index) => ({
    id: String(player?.id ?? player?.playerId ?? index),
    team: teamOf(player?.team),
    x: Number(player?.x),
    y: Number(player?.y)
  }))
  .filter(player => player.team && Number.isFinite(player.x) && Number.isFinite(player.y));
const possessionOf = sample => teamOf(sample?.carrierTeam ?? sample?.possessionTeam ?? sample?.ballTeam);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const matchIdOf = (row, index) => String(row?.sourceReplayId || row?.replayId || row?.matchId || 'unknown-' + index)
  + ':' + String(row?.matchIndex ?? 0);

function emptyDomain() {
  return Object.fromEntries(HBR2_UNDERSTANDING_DOMAINS.map(name => [name, { observations: 0, matchIds: new Set() }]));
}
function addEvidence(domain, name, matchId, amount = 1) {
  domain[name].observations += amount;
  domain[name].matchIds.add(matchId);
}
function eventMatchId(event) {
  return String(event?.matchKey || '');
}
function buildDomainEvidence(rows, events) {
  const domain = emptyDomain();
  const eventsByMatch = new Map();
  for (const event of events) {
    const key = eventMatchId(event);
    if (!eventsByMatch.has(key)) eventsByMatch.set(key, []);
    eventsByMatch.get(key).push(event);
  }

  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    const matchId = matchIdOf(row, rowIndex);
    const samples = Array.isArray(row?.stateSamples) ? row.stateSamples : [];
    let previousPossession = '';
    let previousPlayers = new Map();

    for (const sample of samples) {
      const ball = ballOf(sample);
      const players = playersOf(sample);
      const possession = possessionOf(sample);
      if (ball && possession) addEvidence(domain, 'possession', matchId);
      if (ball && players.length >= 6) addEvidence(domain, 'spatialStructure', matchId);

      if (ball && possession && players.length >= 6) {
        const attackers = players.filter(player => player.team === possession);
        const defenders = players.filter(player => player.team !== possession);
        const carrier = attackers.slice().sort((a, b) => distance(a, ball) - distance(b, ball))[0];
        if (carrier && defenders.length) {
          const nearestDefender = Math.min(...defenders.map(player => distance(player, carrier)));
          if (Number.isFinite(nearestDefender)) addEvidence(domain, 'pressureAndCover', matchId);
        }
      }

      if (possession && previousPossession && possession !== previousPossession) {
        addEvidence(domain, 'transitions', matchId);
      }
      if (possession) previousPossession = possession;

      if (possession && players.length >= 6) {
        const attackers = players.filter(player => player.team === possession);
        const nearestToBall = attackers.slice().sort((a, b) => distance(a, ball || { x: 0, y: 0 }) - distance(b, ball || { x: 0, y: 0 }))[0];
        let movingWithoutBall = 0;
        for (const player of attackers) {
          const key = player.team + ':' + player.id;
          const previous = previousPlayers.get(key);
          if (player.id !== nearestToBall?.id && previous && distance(player, previous) >= 0.5) movingWithoutBall++;
        }
        if (movingWithoutBall) addEvidence(domain, 'offBallMovement', matchId, movingWithoutBall);
      }
      previousPlayers = new Map(players.map(player => [player.team + ':' + player.id, player]));
    }

    const matchEvents = eventsByMatch.get(matchId) || [];
    for (const event of matchEvents) {
      if (event.kind === 'pass') {
        addEvidence(domain, 'passing', matchId);
        if (event.reason !== 'missing_start_ball' && event.reason !== 'missing_reception_ball') {
          addEvidence(domain, 'receiving', matchId);
        }
      }
      if (event.kind === 'shot') {
        addEvidence(domain, 'finishing', matchId);
        if (event.goalkeeperReachabilityKnown) addEvidence(domain, 'goalkeeper', matchId);
      }
    }
  }
  return Object.fromEntries(Object.entries(domain).map(([name, value]) => [name, {
    observations: value.observations,
    distinctMatches: value.matchIds.size,
    coverage: round(
      Math.min(1, value.observations / HBR2_UNDERSTANDING_REQUIREMENTS.observationsPerDomain) *
      Math.min(1, value.matchIds.size / HBR2_UNDERSTANDING_REQUIREMENTS.matchesPerDomain)
    )
  }]));
}

function wilsonLower(successes, total, z = 1.96) {
  if (!total) return null;
  const p = successes / total;
  const z2 = z * z;
  const denominator = 1 + z2 / total;
  const center = (p + z2 / (2 * total)) / denominator;
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total) / denominator;
  return Math.max(0, center - margin);
}
function cohenKappa(pairs, field) {
  if (!pairs.length) return null;
  const labels = ['poor', 'neutral', 'good'];
  const total = pairs.length;
  const observed = pairs.filter(pair => pair.a[field] === pair.b[field]).length / total;
  const marginalA = Object.fromEntries(labels.map(label => [label, pairs.filter(pair => pair.a[field] === label).length / total]));
  const marginalB = Object.fromEntries(labels.map(label => [label, pairs.filter(pair => pair.b[field] === label).length / total]));
  const expected = labels.reduce((sum, label) => sum + marginalA[label] * marginalB[label], 0);
  if (1 - expected < 1e-9) return observed === 1 ? 1 : null;
  return (observed - expected) / (1 - expected);
}

export function scoreVerifiedUnderstanding(annotations = [], predictions = []) {
  const grouped = new Map();
  for (const annotation of Array.isArray(annotations) ? annotations : []) {
    if (!annotation || !annotation.eventId || !annotation.matchId || !annotation.reviewerId) continue;
    if (!validLabels.has(annotation.decisionQuality) || !validLabels.has(annotation.executionQuality)) continue;
    const key = String(annotation.eventId);
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key).push({
      eventId: key,
      matchId: String(annotation.matchId),
      reviewerId: String(annotation.reviewerId),
      decisionQuality: annotation.decisionQuality,
      executionQuality: annotation.executionQuality
    });
  }

  const pairs = [];
  for (const [eventId, reviews] of grouped) {
    const unique = [...new Map(reviews.map(review => [review.reviewerId, review])).values()]
      .sort((a, b) => a.reviewerId.localeCompare(b.reviewerId));
    if (unique.length >= HBR2_UNDERSTANDING_REQUIREMENTS.reviewersPerDecision) {
      pairs.push({ eventId, matchId: unique[0].matchId, a: unique[0], b: unique[1] });
    }
  }

  const decisionKappa = cohenKappa(pairs, 'decisionQuality');
  const executionKappa = cohenKappa(pairs, 'executionQuality');
  const consensus = pairs.filter(pair =>
    pair.a.decisionQuality === pair.b.decisionQuality &&
    pair.a.executionQuality === pair.b.executionQuality
  );
  const predictionMap = new Map((Array.isArray(predictions) ? predictions : [])
    .filter(item => item?.eventId && (item.evaluationSplit === 'holdout' || item.heldOut === true))
    .map(item => [String(item.eventId), item]));
  const evaluated = consensus.map(pair => ({ pair, prediction: predictionMap.get(pair.eventId) }))
    .filter(item => item.prediction &&
      validLabels.has(item.prediction.decisionQuality) &&
      validLabels.has(item.prediction.executionQuality));
  const decisionCorrect = evaluated.filter(item => item.prediction.decisionQuality === item.pair.a.decisionQuality).length;
  const executionCorrect = evaluated.filter(item => item.prediction.executionQuality === item.pair.a.executionQuality).length;
  const decisionAccuracy = evaluated.length ? decisionCorrect / evaluated.length : null;
  const executionAccuracy = evaluated.length ? executionCorrect / evaluated.length : null;
  const distinctMatches = new Set(consensus.map(pair => pair.matchId)).size;
  const enoughEvidence =
    evaluated.length >= HBR2_UNDERSTANDING_REQUIREMENTS.humanReviewedDecisions &&
    distinctMatches >= HBR2_UNDERSTANDING_REQUIREMENTS.independentMatches &&
    decisionKappa !== null && decisionKappa >= HBR2_UNDERSTANDING_REQUIREMENTS.minimumReviewerKappa &&
    executionKappa !== null && executionKappa >= HBR2_UNDERSTANDING_REQUIREMENTS.minimumReviewerKappa;

  return {
    status: enoughEvidence ? 'validated' : 'not_yet_measurable',
    verifiedUnderstandingPercent: enoughEvidence
      ? round(100 * (0.7 * decisionAccuracy + 0.3 * executionAccuracy))
      : null,
    decisionAccuracy: round(decisionAccuracy),
    executionAccuracy: round(executionAccuracy),
    reviewedPairs: pairs.length,
    consensusDecisions: consensus.length,
    evaluatedDecisions: evaluated.length,
    distinctMatches,
    reviewerAgreement: {
      decisionCohenKappa: round(decisionKappa),
      executionCohenKappa: round(executionKappa),
      requiredMinimum: HBR2_UNDERSTANDING_REQUIREMENTS.minimumReviewerKappa
    },
    requirements: HBR2_UNDERSTANDING_REQUIREMENTS,
    reason: enoughEvidence ? 'Validated against two-reviewer consensus on held-out decisions.' :
      'Need at least 200 predictions on consensus-reviewed decisions from 50 independent matches, with two-reviewer Cohen kappa >= 0.60 for both decision and execution.'
  };
}

export function buildThorUnderstandingAudit(rows = [], { annotations = [], predictions = [] } = {}) {
  const safeRows = Array.isArray(rows) ? rows : [];
  const validRows = safeRows.filter(row => Array.isArray(row?.stateSamples) && row.stateSamples.length >= 2);
  const events = extractTechniqueEvents(validRows).events;
  const domainEvidence = buildDomainEvidence(validRows, events);
  const domainCoverage = Object.values(domainEvidence).reduce((sum, item) => sum + item.coverage, 0) /
    Math.max(1, Object.keys(domainEvidence).length);
  const outcomeProxy = {
    events: events.length,
    byAction: {
      pass: events.filter(event => event.kind === 'pass').length,
      shot: events.filter(event => event.kind === 'shot').length
    },
    labels: Object.fromEntries(['good', 'neutral', 'poor'].map(label => [
      label, events.filter(event => event.judgment === label).length
    ])),
    warning: 'These are rule-derived replay-outcome proxies. They are not human ground truth, player intent, or a pure decision-quality score.'
  };
  const verified = scoreVerifiedUnderstanding(annotations, predictions);

  return {
    schemaVersion: 1,
    version: HBR2_UNDERSTANDING_AUDIT_VERSION,
    generatedAt: new Date().toISOString(),
    status: 'offline_audit_only',
    matches: {
      supplied: safeRows.length,
      valid: validRows.length,
      distinct: new Set(validRows.map((row, index) => matchIdOf(row, index))).size
    },
    observedDomainCoveragePercent: round(domainCoverage * 100),
    verifiedUnderstandingPercent: verified.verifiedUnderstandingPercent,
    verifiedUnderstandingStatus: verified.status,
    domains: domainEvidence,
    replayOutcomeProxy: outcomeProxy,
    decisionVsExecution: {
      decisionQuality: 'not_inferable_from_replay_outcome_alone',
      executionQuality: 'partially_observable; must be separated from tactical choice and validated against controlled/human-reviewed examples',
      nextRequiredEvidence: [
        'two human reviewers label the same decision points using clips cut before the outcome',
        'at least 200 reviewed decisions from at least 50 independent matches',
        'counterfactual pass options tested in the unchanged Bazinga x3 physics',
        'execution calibration data from controlled real-player passes'
      ]
    },
    validation: verified,
    safety: {
      trainsModel: false,
      changesActiveModel: false,
      changesChallengeGenerator: false,
      changesPhysics: false,
      mutatesReplayInput: false
    }
  };
}
