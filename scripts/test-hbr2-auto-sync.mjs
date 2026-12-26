import assert from 'node:assert/strict';
import {
  assessKnowledgeRefresh,
  getOrCreateCandidateVersion,
  buildTacticalModel
} from '../worker/hbr2-model-cycle.mjs';

const date = '2026-12-26';
const baselineKnowledge = {
  sourceReplayCount: 10,
  acceptedMatchCount: 20,
  motifs: { wall_pass: 7, third_player_combination: 2, off_ball_run: 127 }
};
const stored = buildTacticalModel(baselineKnowledge, { date, modelId: 'stored-v2' });

const unchanged = assessKnowledgeRefresh(stored, baselineKnowledge, date);
assert.equal(unchanged.refresh, false);
assert.equal(unchanged.reason, 'unchanged');

const newerKnowledge = {
  sourceReplayCount: 11,
  acceptedMatchCount: 22,
  motifs: { wall_pass: 9, third_player_combination: 3, off_ball_run: 151 }
};
const changed = assessKnowledgeRefresh(stored, newerKnowledge, date);
assert.equal(changed.refresh, true);
assert.equal(changed.reason, 'new_knowledge');
assert.equal(changed.candidate.acceptedMatchCount, 22);
assert.equal(changed.candidate.sourceReplayCount, 11);

const regressed = assessKnowledgeRefresh(stored, {
  sourceReplayCount: 9,
  acceptedMatchCount: 19,
  motifs: { wall_pass: 9, off_ball_run: 151 }
}, date);
assert.equal(regressed.refresh, false);
assert.equal(regressed.reason, 'knowledge_regression');

const missingCandidate = assessKnowledgeRefresh(null, newerKnowledge, date);
assert.equal(missingCandidate.refresh, false);
assert.equal(missingCandidate.reason, 'candidate_missing');

const startingIndex = {
  schemaVersion: 1,
  items: [
    { version: 1, date, modelId: 'stored-v1', path: 'public/hbr2-desafio/' + date + '-v1.html' },
    { version: 2, date, modelId: 'stored-v2', path: 'public/hbr2-desafio/' + date + '-v2.html' }
  ]
};
const version3 = getOrCreateCandidateVersion(startingIndex, changed.candidate);
assert.equal(version3.entry.version, 3);
assert.equal(version3.index.items.length, 3);
assert.equal(version3.index.items[0].modelId, 'stored-v1');
assert.equal(version3.index.items[1].modelId, 'stored-v2');

const sameVersion = getOrCreateCandidateVersion(version3.index, changed.candidate);
assert.equal(sameVersion.entry.version, 3);
assert.equal(sameVersion.index.items.length, 3);

console.log('HBR2 auto-sync: detecção incremental, proteção contra regressão e histórico versionado OK.');
