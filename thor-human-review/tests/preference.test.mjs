// Candidato aprovado influencia decisão (versão nova + rollback),
// antes×depois nas sorteadas, duas notas <1000 ruins, gol contra
// truncado declarado e retrucar o THOR depois do voto entrando na absorção.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, memoryStore } from '../server/core.mjs';
import { nota2000, bothBad, truncatedShare,
  derivePreferenceWeights, applyPreferenceModel } from '../bifurcation/preference.mjs';

const env = { THOR_REVIEW_PASSWORD_1: 'senha-jojos-teste-123',
  THOR_REVIEW_PASSWORD_2: 'senha-kun-teste-456',
  THOR_REVIEW_SESSION_SECRET: 'segredo-teste-preferencia-123456' };
async function login(handler, slot) {
  const r = await handler(new Request('http://x/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: String(slot), password: env['THOR_REVIEW_PASSWORD_' + slot] }) }));
  assert.equal(r.status, 200);
  return (r.headers.get('set-cookie') || '').split(';')[0];
}
const req = (path, cookie, body) => new Request('http://x/api/thor-review' + path, {
  method: body ? 'POST' : 'GET',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: body ? JSON.stringify(body) : undefined });

function minimalSet(date) {
  const item = (slot, category, mode) => ({
    itemId: date + '-' + slot + '-' + category, slot,
    candidateId: 'cand-' + date + '-' + slot, playId: 'play-' + date + '-' + slot,
    category, selectionMode: mode,
    measuredOnly: mode === 'sorteada', trainingEligible: mode !== 'sorteada',
    focalPlayerId: 'r2', focalLabel: 'VL vermelho', focalTeam: 'red',
    provenance: { source: 'replay-features.jsonl', sourceReplayId: 'fixture', sampleIndex: 20 + slot },
    initialState: { tick: 1000, ball: { x: 0, y: 0, vx: 0, vy: 0 }, carrierId: 'r2',
      carrierTeam: 'red', players: [
        { id: 'r1', team: 'red', role: 'GK', x: -500, y: 0 },
        { id: 'r2', team: 'red', role: 'VL', x: 0, y: 0 },
        { id: 'r3', team: 'red', role: 'PV', x: 150, y: 80 },
        { id: 'b1', team: 'blue', role: 'GK', x: 505, y: 0 },
        { id: 'b2', team: 'blue', role: 'VL', x: 220, y: 60 },
        { id: 'b3', team: 'blue', role: 'PV', x: 180, y: -90 }] },
    options: [
      { id: 'A', kind: 'pass', label: 'Passar pro PV vermelho', target: { x: 180, y: 80 } },
      { id: 'B', kind: 'shoot', label: 'Chutar pro gol', target: { x: 550, y: 0 } }],
    thorPreference: { preferred: 'A', probabilityA: 0.55, doubt: 0.99,
      explanation: { bestOption: 'A', scoreA: 1, scoreB: 0.9,
        summary: 'Passe abre o jogo. Por isso A foi a melhor opção.',
        branchReasons: { A: 'A teste', B: 'B teste' } } },
    simulation: { controllerVersion: 'thor-controller-heuristic-v1',
      physicsVersion: 'bazinga-motor-kick-v1',
      physics: { kickImpulse: 7.5, kickAngleStep: 0.16 }, repetitions: 100,
      seeds: ['s1'], branches: {
        A: { outcomeCounts: { posse_controlada_adversario: 83, tempo_esgotado: 17 },
          frequentOutcome: 'posse_controlada_adversario', frequentShare: 0.83,
          representative: { durationSeconds: 8, frames: [0, 60, 120, 480].map(tick =>
            ({ tick, ball: [tick / 2, 0], players: [['r2', 'red', 'VL', tick / 3, 0]] })) } },
        B: { outcomeCounts: { posse_controlada_adversario: 99, tempo_esgotado: 1 },
          frequentOutcome: 'posse_controlada_adversario', frequentShare: 0.99,
          representative: { durationSeconds: 8, frames: [0, 60, 120, 480].map(tick =>
            ({ tick, ball: [-tick / 2, 0], players: [['r2', 'red', 'VL', -tick / 3, 0]] })) } } } }
  });
  return { ok: true, date, timezone: 'America/Sao_Paulo',
    bifurcationVersion: 'thor-bifurcation-v2',
    controllerVersion: 'thor-controller-heuristic-v1',
    quota: { com_bola: 1, sem_bola: 1, defensiva: 1 },
    generatedAt: date + 'T21:05:00.000Z',
    items: [item(1, 'com_bola', 'duvida'), item(2, 'sem_bola', 'sorteada'),
      item(3, 'defensiva', 'duvida')] };
}

test('duas notas <1000 são ruins e gol contra truncado é declarado', () => {
  const item = minimalSet('2026-12-28').items[0];
  assert.equal(nota2000(item.simulation.branches.A.outcomeCounts, 100), 502);
  assert.equal(nota2000(item.simulation.branches.B.outcomeCounts, 100), 406);
  assert.equal(bothBad(item), true);
  assert.deepEqual(truncatedShare(item), { A: 0.17, B: 0.01, horizonSeconds: 8 });
});

test('retrucar só depois do voto; absorção pega texto; transcende sozinho e influencia; rollback volta', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  let r = await handler(req('/bifurcation', owner, minimalSet('2026-12-28')));
  assert.equal(r.status, 201);
  const itemId = minimalSet('2026-12-28').items[0].itemId;
  // Antes do voto: retrucar é spoiler, 403.
  r = await handler(req('/bifurcation/reply', owner,
    { date: '2026-12-28', itemId, text: 'discordo' }));
  assert.equal(r.status, 403);
  // Os dois escolhem B (chute) contra o THOR (A passe) nos de treino.
  const choices = minimalSet('2026-12-28').items.map(i => ({ itemId: i.itemId, choice: 'B' }));
  await handler(req('/bifurcation/summary-confirm', owner, { date: '2026-12-28', choices }));
  await handler(req('/bifurcation/summary-confirm', guest, { date: '2026-12-28', choices }));
  r = await handler(req('/bifurcation/reply', owner,
    { date: '2026-12-28', itemId, text: 'THOR, na B ele cobre melhor e gera contra-ataque, tu errou.' }));
  assert.equal(r.status, 201);
  const mine = await (await handler(req(
    '/bifurcation/replies?date=2026-12-28&itemId=' + itemId, owner))).json();
  assert.equal(mine.replies.length, 1);
  const guestReplies = await (await handler(req(
    '/bifurcation/replies?date=2026-12-28&itemId=' + itemId, guest))).json();
  assert.equal(guestReplies.replies.length, 0, 'kun não vê retrucada do jojos');

  const run = await handler(req('/absorption/run', owner, {}));
  assert.equal(run.status, 201);
  const { absorption } = await run.json();
  assert.equal(absorption.counts.replies, 1);
  // Revisão junto da absorção 04:00: B rendeu 406 × A 502.
  assert.equal(absorption.verdicts[0].verdict, 'nao_tinha_razao');
  assert.equal(absorption.verdicts[0].verdictLabel, 'não tinha razão');
  assert.match(absorption.diary.lessons.join(' '), /Conferi os comentários/);
  assert.match(absorption.diary.lessons.join(' '), /retrucada/);
  // Rede neural treinou na absorção com os votos de treino (4) e mediu
  // nas sorteadas (2) sem treinar nelas.
  assert.ok(absorption.candidate.neural.weights.W1.length > 0);
  assert.equal(absorption.candidate.neural.training.votesUsed, 4);
  assert.equal(absorption.candidate.neural.sorteada.votes, 2);
  assert.match(absorption.diary.lessons.join(' '), /rede neural/);
  assert.ok(absorption.candidate.preferenceWeights.weights.shoot > 0);
  assert.ok(absorption.candidate.preferenceWeights.weights.pass < 0);

  // Transcendência 04:00: versão ativa SOZINHA, sem aprovação.
  assert.equal(absorption.candidate.status, 'transcendeu_sozinho_04h');
  assert.equal(absorption.candidate.appliedToModel, true);
  assert.equal(absorption.candidate.modelVersion, 'v1');
  assert.equal(absorption.transcendence.semAprovacao, true);
  r = await handler(req('/bifurcation/candidates/approve', guest,
    { candidateId: absorption.candidate.candidateId }));
  assert.equal(r.status, 403);
  r = await handler(req('/bifurcation/candidates/approve', owner,
    { candidateId: absorption.candidate.candidateId }));
  assert.equal(r.status, 409, 'já transcendeu; aprovar de novo conflita');

  r = await handler(req('/bifurcation', owner, minimalSet('2026-12-29')));
  assert.equal(r.status, 201);
  const day2 = await (await handler(req('/bifurcation?date=2026-12-29', owner))).json();
  // Sem voto ainda: preferência escondida (sem spoiler).
  assert.equal(day2.items[0].thorPreference, undefined);
  const choices2 = minimalSet('2026-12-29').items.map(i => ({ itemId: i.itemId, choice: 'B' }));
  const confirm2 = await (await handler(req('/bifurcation/summary-confirm', owner,
    { date: '2026-12-29', choices: choices2 }))).json();
  assert.equal(confirm2.reveal[0].thorPreference.preferred, 'B',
    'versão aprovada virou a decisão de A pra B');
  assert.equal(confirm2.reveal[0].thorPreference.modelVersion, 'v1');
  assert.match(confirm2.reveal[0].thorPreference.explanation.summary, /versão v1/);
  assert.ok(confirm2.reveal[0].similarLessons?.length,
    'lição citada pós-voto em lance parecido');
  assert.match(confirm2.reveal[0].similarLessons[0].citation, /Lição de lance parecido/);

  // Antes × depois nas sorteadas.
  const model = await (await handler(req('/bifurcation/model', owner))).json();
  assert.equal(model.activeModel.versionLabel, 'v1');
  assert.equal(model.sorteadaBeforeAfter.before.votes, 2);
  assert.equal(model.sorteadaBeforeAfter.after.votes, 1);
  assert.equal(model.sorteadaBeforeAfter.after.accuracy, 1);

  // Rollback: versão nova com pesos da base, histórico preservado.
  r = await handler(req('/bifurcation/model/rollback', guest, {}));
  assert.equal(r.status, 403);
  r = await handler(req('/bifurcation/model/rollback', owner, {}));
  assert.equal(r.status, 201);
  const rolled = await r.json();
  assert.equal(rolled.model.versionLabel, 'v2');
  assert.equal(rolled.model.rollbackTo, 'base');
  assert.deepEqual(rolled.model.weights, {});
  r = await handler(req('/bifurcation', owner, minimalSet('2026-12-30')));
  assert.equal(r.status, 201);
  const choices3 = minimalSet('2026-12-30').items.map(i => ({ itemId: i.itemId, choice: 'A' }));
  const confirm3 = await (await handler(req('/bifurcation/summary-confirm', owner,
    { date: '2026-12-30', choices: choices3 }))).json();
  assert.equal(confirm3.reveal[0].thorPreference.preferred, 'A',
    'depois do rollback a decisão volta pra base');
});

test('pesos derivam só de voto de treino, sorteada fora', () => {
  const vote = (choice, measuredOnly) => ({ choice, measuredOnly,
    trainingEligible: !measuredOnly, category: 'com_bola',
    snapshot: { options: [{ id: 'A', kind: 'pass' }, { id: 'B', kind: 'shoot' }] } });
  const w = derivePreferenceWeights([vote('B', false), vote('B', true)]);
  assert.equal(w.votesUsed, 1);
  const item = minimalSet('2026-12-28').items[0];
  const applied = applyPreferenceModel(item,
    { version: 1, versionLabel: 'v1', weights: { shoot: 0.35, pass: -0.35 } });
  assert.equal(applied.thorPreference.preferred, 'B');
  assert.equal(applied.thorPreference.preferenceBias.flipped, true);
});
