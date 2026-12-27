import assert from 'node:assert/strict';
import {
  buildThorUnderstandingAudit,
  scoreVerifiedUnderstanding
} from '../worker/hbr2-decision-evaluator.mjs';

const empty = buildThorUnderstandingAudit([]);
assert.equal(empty.status, 'offline_audit_only');
assert.equal(empty.verifiedUnderstandingPercent, null);
assert.equal(empty.verifiedUnderstandingStatus, 'not_yet_measurable');
assert.equal(empty.safety.trainsModel, false);
assert.equal(empty.safety.changesActiveModel, false);

const annotations = [];
const predictions = [];
for (let i = 0; i < 200; i++) {
  const eventId = 'event-' + i;
  const matchId = 'match-' + Math.floor(i / 4);
  const label = i % 3 === 0 ? 'good' : i % 3 === 1 ? 'neutral' : 'poor';
  for (const reviewerId of ['reviewer-a', 'reviewer-b']) {
    annotations.push({
      eventId, matchId, reviewerId,
      decisionQuality: label,
      executionQuality: label
    });
  }
  predictions.push({
    eventId,
    decisionQuality: label,
    executionQuality: label,
    evaluationSplit: 'holdout'
  });
}
const validated = scoreVerifiedUnderstanding(annotations, predictions);
assert.equal(validated.status, 'validated');
assert.equal(validated.verifiedUnderstandingPercent, 100);
assert.equal(validated.evaluatedDecisions, 200);
assert.equal(validated.distinctMatches, 50);

const weak = scoreVerifiedUnderstanding(annotations.slice(0, 20), predictions.slice(0, 10));
assert.equal(weak.status, 'not_yet_measurable');
assert.equal(weak.verifiedUnderstandingPercent, null);

const unheldOut = scoreVerifiedUnderstanding(
  annotations,
  predictions.map(({ evaluationSplit, ...item }) => item)
);
assert.equal(unheldOut.status, 'not_yet_measurable');
assert.equal(unheldOut.verifiedUnderstandingPercent, null, 'training-set predictions must never count as verified understanding');

console.log(JSON.stringify({
  ok: true,
  emptyAuditDoesNotInventUnderstanding: true,
  validatedPercent: validated.verifiedUnderstandingPercent,
  validationRequires200DecisionsAnd50Matches: true,
  outputIsOfflineOnly: true
}, null, 2));
