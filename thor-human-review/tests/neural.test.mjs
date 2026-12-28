// THOR neural: aprende do feedback (prova held-out contra baseline),
// sorteada nunca treina, comentário/retrucada pesa, aprovação vira versão
// que influencia a decisão e rollback volta a rede junto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { initNeural, trainNeuralEpoch, evaluateExamples, pairFeatures,
  buildNeuralCandidate, neuralLogit, neuralParamCount,
  NEURAL_VERSION } from '../bifurcation/neural.mjs';
import { applyPreferenceModel } from '../bifurcation/preference.mjs';
import { createHandler, memoryStore } from '../server/core.mjs';

// Regra humana sintética que a heurística NÃO vê: escolher a opção com
// mais espaço no alvo. Score heurístico vem enganado (maior na opção
// apertada) — baseline erra; a rede tem que aprender a geometria.
function syntheticExamples(n, seedStart) {
  let seed = seedStart;
  const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648; };
  const out = [];
  for (let i = 0; i < n; i++) {
    const mk = () => ({ x: -100 + rng() * 450, y: -180 + rng() * 360 });
    const blues = [mk(), mk(), mk()], A = mk(), B = mk();
    const space = t => Math.min(...blues.map(b => Math.hypot(b.x - t.x, b.y - t.y)));
    const sA = space(A), sB = space(B);
    if (Math.abs(sA - sB) < 15) { i--; continue; }
    const state = { ball: { x: 0, y: 0 }, players: [
      { id: 'r1', team: 'red', role: 'GK', x: -500, y: 0 },
      { id: 'r2', team: 'red', role: 'VL', x: 0, y: 0 },
      { id: 'r3', team: 'red', role: 'PV', x: 150, y: 80 },
      ...blues.map((b, j) => ({ id: 'b' + j, team: 'blue',
        role: ['GK', 'VL', 'PV'][j], x: b.x, y: b.y }))] };
    const options = [
      { id: 'A', kind: 'pass', target: A, score: (sA < sB ? 1.6 : 0.9) + rng() * 0.3 },
      { id: 'B', kind: 'pass', target: B, score: (sB < sA ? 1.6 : 0.9) + rng() * 0.3 }];
    out.push({ pair: pairFeatures({ initialState: state, options,
      category: 'com_bola', focalPlayerId: 'r2' }),
      label: sA > sB ? 1 : 0 });
  }
  return out;
}

test('rede aprende regra que a heurística erra (held-out, baseline)', () => {
  const train = syntheticExamples(240, 42);
  const heldOut = syntheticExamples(160, 987654);
  const net = initNeural();
  const before = evaluateExamples(net, heldOut);
  assert.ok(before.heuristicAccuracy < 0.2,
    'baseline heurístico erra a regra: ' + before.heuristicAccuracy);
  for (let e = 0; e < 60; e++)
    trainNeuralEpoch(net, train, { lr: 0.08 * Math.pow(0.99, e) });
  const after = evaluateExamples(net, heldOut);
  assert.ok(after.neuralAccuracy > 0.9,
    'rede generaliza: ' + after.neuralAccuracy);
  assert.ok(after.logLoss < before.logLoss / 3,
    'logLoss cai: ' + before.logLoss + ' -> ' + after.logLoss);
  assert.ok(neuralParamCount(net) < 600, 'rede pequena pra VPS 1GB');
  // Trocar A/B inverte o logit (pesos compartilhados).
  const pair = heldOut[0].pair;
  assert.ok(Math.abs(neuralLogit(net, pair) +
    neuralLogit(net, { a: pair.b, b: pair.a })) < 1e-9);
});

const voteFixture = (i, overrides = {}) => ({
  voteId: 'voto-' + i, date: '2026-12-28', itemId: 'item-' + i,
  category: 'com_bola', choice: i % 2 ? 'B' : 'A',
  trainingEligible: true, measuredOnly: false, testOnly: false,
  comment: '', thorPreferred: 'A',
  snapshot: { focalPlayerId: 'r2',
    initialState: { ball: { x: 0, y: 0 }, players: [
      { id: 'r1', team: 'red', role: 'GK', x: -500, y: 0 },
      { id: 'r2', team: 'red', role: 'VL', x: 0, y: 0 },
      { id: 'r3', team: 'red', role: 'PV', x: 150, y: 80 },
      { id: 'b1', team: 'blue', role: 'GK', x: 505, y: 0 },
      { id: 'b2', team: 'blue', role: 'VL', x: 220 + i * 10, y: 60 },
      { id: 'b3', team: 'blue', role: 'PV', x: 180, y: -90 }] },
    options: [
      { id: 'A', kind: 'pass', label: 'Passar pro PV', target: { x: 180, y: 80 }, score: 1.1 },
      { id: 'B', kind: 'shoot', label: 'Chutar', target: { x: 550, y: 0 }, score: 0.9 }] },
  ...overrides });

test('candidato treina só no treino; sorteada mede e nunca treina', () => {
  const votes = [voteFixture(1), voteFixture(2), voteFixture(3),
    voteFixture(4, { measuredOnly: true, trainingEligible: false }),
    voteFixture(5, { testOnly: true, trainingEligible: false })];
  const candidate = buildNeuralCandidate(votes,
    { feedbackWeights: new Map([['voto-1', 3]]) });
  assert.equal(candidate.version, NEURAL_VERSION);
  assert.ok(candidate.weights.W1.length > 0);
  assert.equal(candidate.training.votesUsed, 3);
  assert.equal(candidate.training.weightedVotes, 5);
  assert.equal(candidate.sorteada.votes, 1);
  assert.match(candidate.sorteada.note, /nunca treinou/);
  // Sem voto suficiente, não finge treino.
  const empty = buildNeuralCandidate([voteFixture(9,
    { measuredOnly: true, trainingEligible: false })]);
  assert.equal(empty.weights, null);
  assert.match(empty.reason, /não treina/);
});

test('rede aprovada influencia a decisão com teto e declara no porquê', () => {
  const candidate = buildNeuralCandidate(
    [voteFixture(1), voteFixture(2), voteFixture(3), voteFixture(4)]);
  const item = { category: 'com_bola', focalPlayerId: 'r2',
    initialState: voteFixture(1).snapshot.initialState,
    options: voteFixture(1).snapshot.options,
    thorPreference: { preferred: 'A', probabilityA: 0.55,
      explanation: { bestOption: 'A', scoreA: 1.1, scoreB: 1.05,
        summary: 'Passe abre. Por isso A foi a melhor opção.' } } };
  const applied = applyPreferenceModel(item,
    { version: 1, versionLabel: 'v1', weights: {}, neural: candidate });
  assert.ok(applied.thorPreference.neural);
  assert.ok(Math.abs(applied.thorPreference.neural.influence) <= 0.75);
  assert.match(applied.thorPreference.explanation.summary, /rede neural/);
  // Sem rede aprovada, decisão base intacta.
  const base = applyPreferenceModel(item,
    { version: 1, versionLabel: 'v1', weights: {}, neural: null });
  assert.equal(base.thorPreference.neural, null);
});

test('aprovação grava a rede na versão; rollback volta sem rede', async () => {
  const env = { THOR_REVIEW_PASSWORD_1: 'senha-teste-neural-1',
    THOR_REVIEW_PASSWORD_2: 'senha-teste-neural-2',
    THOR_REVIEW_SESSION_SECRET: 'segredo-teste-neural-0123456789abcdef' };
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const login = await handler(new Request('http://x/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: env.THOR_REVIEW_PASSWORD_1 }) }));
  assert.equal(login.status, 200);
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const req = (path, body) => new Request('http://x/api/thor-review' + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookie },
    body: JSON.stringify(body) });
  const neural = buildNeuralCandidate(
    [voteFixture(1), voteFixture(2), voteFixture(3)]);
  await store.setNew('bifurcation-candidates/cand-neural.json', {
    candidateId: 'cand-neural', preferenceWeights: { weights: {}, votesUsed: 3 },
    neural, trainingVotes: 3 });
  const approve = await handler(req('/bifurcation/candidates/approve',
    { candidateId: 'cand-neural' }));
  assert.equal(approve.status, 201);
  const approved = await approve.json();
  assert.equal(approved.model.kind, 'neural-mlp+preference');
  assert.ok(approved.model.neural.weights.W1.length > 0);
  const rollback = await handler(req('/bifurcation/model/rollback', {}));
  assert.equal(rollback.status, 201);
  const rolled = await rollback.json();
  assert.equal(rolled.model.neural, null);
  assert.equal(rolled.model.rollbackTo, 'base');
});
