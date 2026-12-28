import assert from 'node:assert/strict';
import {
  buildTacticalModel,
  compareTacticalModels,
  renderDailyReport,
  HBR2_MODEL_SCHEMA
} from '../worker/hbr2-model-cycle.mjs';
import { recommendTechnique } from '../worker/hbr2-technical-learning.mjs';
import { HBR2_CHALLENGE_ENGINE_VERSION, HBR2_MINIMUM_BUILD_UP_PASSES, HBR2_MAXIMUM_BUILD_UP_PASSES, HBR2_MAXIMUM_MOVEMENT_ACTIONS, HBR2_MINIMUM_START_GOAL_DISTANCE, validateBuildUpDepth, validateBuildUpStartState, replayScenarioSolution, validateBazingaPlayerContactInvariant } from '../worker/hbr2-challenge-engine.mjs';

const before = buildTacticalModel({
  sourceReplayCount: 5,
  acceptedMatchCount: 7,
  motifs: { wall_pass: 4, off_ball_run: 58 }
}, { date: '2026-12-26', modelId: 'baseline-test' });

const after = buildTacticalModel({
  sourceReplayCount: 6,
  acceptedMatchCount: 8,
  motifs: { wall_pass: 8, off_ball_run: 62, third_player_combination: 2, first_time_shot: 3, goalkeeper_save: 1 }
}, { date: '2026-12-27', modelId: 'candidate-test' });

assert.equal(HBR2_MODEL_SCHEMA, 'hbr2-tactical-model-v1');
assert.match(HBR2_CHALLENGE_ENGINE_VERSION, /^bazinga-inline-physics-v18-fila-passes-chute-mesmo-lance$/);
assert.equal(replayScenarioSolution(null).ok, false);
assert.equal(HBR2_MINIMUM_BUILD_UP_PASSES, 1);
assert.equal(HBR2_MAXIMUM_BUILD_UP_PASSES, 3);
assert.equal(HBR2_MAXIMUM_MOVEMENT_ACTIONS, 5);
assert.equal(HBR2_MINIMUM_START_GOAL_DISTANCE, 650);
const contactInvariant = validateBazingaPlayerContactInvariant();
assert.equal(contactInvariant.ok, true, 'players must collide and never overlap through each other, including coincident centers');
assert.ok(contactInvariant.distances.every(distance => distance >= 30), 'every overlapping pair must be separated to Bazinga contact distance');
assert.equal(contactInvariant.minimumDistance, 30, 'Bazinga player contact radius must remain 15 + 15');
const preferenceModel = { status:'trained', inputSize:16, w:[
  Array.from({length:16},()=>[0]),
  [[0,0,0]]
], b:[[0],[0,0,2]] };
const recommendation = recommendTechnique(preferenceModel, Array(16).fill(0));
assert.equal(recommendation.quality, 'good', 'the trained technical model must expose its learned class probabilities to the generator');
const deepStart = { a:[{x:-300,y:-50},{x:-220,y:40},{x:-140,y:80}], d:[{x:505,y:0},{x:-100,y:-30},{x:-40,y:50}], b:{x:-281,y:-50}, own:0, ang:0 };
const nearGoalStart = { ...deepStart, a:deepStart.a.map(p=>({...p,x:p.x+400})), b:{...deepStart.b,x:119} };
assert.equal(validateBuildUpStartState(deepStart).ok, true, 'a HBR2 attack must start deep, at least 650 units from the goal line');
assert.equal(validateBuildUpStartState(nearGoalStart).ok, false, 'a HBR2 attack must not start close to goal or with attackers in the attacking half');
assert.equal(validateBuildUpDepth([{ k: { t: 'chute' }, mv: [null, null, null] }]).ok, false, 'um chute isolado nunca pode encerrar uma jogada HBR2');
assert.equal(validateBuildUpDepth([{ k: { t: 'passe' }, mv: [null, null, null] }, { k: { t: 'chute' }, mv: [null, null, null] }]).ok, false, 'a jogada precisa incluir pelo menos um movimento planejado');
assert.equal(validateBuildUpDepth([{ k: { t: 'passe' }, mv: [{x: 1}, null, null] }, { k: { t: 'chute' }, mv: [null, null, null] }]).ok, true, 'one pass and one movement are a valid build-up');
assert.equal(validateBuildUpDepth([{ k: { t: 'passe' }, mv: [{x: 1}, null, null] }, { k: { t: 'passe' }, mv: [null, {x: 2}, null] }, { k: { t: 'passe' }, mv: [null, null, {x: 3}] }, { k: { t: 'chute' }, mv: [{x: 4}, null, null] }]).ok, true, 'three passes and four movements are allowed');
assert.equal(validateBuildUpDepth([{ k: { t: 'passe' }, mv: [{x: 1}, null, null] }, { k: { t: 'passe' }, mv: [null, {x: 2}, null] }, { k: { t: 'passe' }, mv: [null, null, {x: 3}] }, { k: { t: 'chute' }, mv: [{x: 4}, {x: 5}, null] }]).ok, true, 'five movement actions must be accepted');
const motifCountsShape = buildTacticalModel({ acceptedMatchCount: 2, motifCounts: { wall_pass: 3 } }, { date: '2026-12-28' });
assert.equal(motifCountsShape.generatorKnowledge.motifs.wall_pass, 3);
assert.equal(after.categories.passes.features.find(x => x.label === 'tabelinha / devolução').count, 8);
assert.equal(after.categories.finishing.features.find(x => x.label === 'finalização de primeira').count, 3);
assert.equal(after.categories.goalkeeper.features.find(x => x.label === 'defesa / bloqueio').count, 1);
assert.equal(after.categories.movement.features.find(x => x.label === 'corrida sem bola').count, 62);

const comparison = compareTacticalModels(before, after);
assert.equal(comparison.hasNewEvidence, true);
assert.ok(comparison.newEvidence.length >= 3);
assert.ok(comparison.motifDeltas.some(x => x.motif === 'third_player_combination' && x.delta === 2));

const report = renderDailyReport(after, comparison, { status: 'benchmark_indisponivel', approvalEligible: false });
assert.match(report, /Relatório HBR2/);
assert.match(report, /Finalizações/);
assert.match(report, /Goleiro/);
assert.match(report, /corrida sem bola/);
assert.match(report, /NÃO — mantenha o modelo ativo/);

const empty = buildTacticalModel({ sourceReplayCount: 1, acceptedMatchCount: 1 }, { date: '2026-12-28' });
assert.equal(empty.categories.finishing.status, 'sem_evidencia_explicita');
assert.equal(compareTacticalModels(before, empty).hasNewEvidence, false);

console.log('HBR2 daily model cycle checks passed.');
