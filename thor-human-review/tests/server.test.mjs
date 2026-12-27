import test from 'node:test';
import assert from 'node:assert/strict';
import { createHandler, memoryStore } from '../server/core.mjs';

const env = { THOR_REVIEW_PASSWORD_1: 'senha-dono-teste-1', THOR_REVIEW_PASSWORD_2: 'senha-convidado-teste-2',
  THOR_REVIEW_SESSION_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres' };
function app() { const store = memoryStore(); return { store, handler: createHandler({ store, env }) }; }
async function call(handler, path, { method = 'GET', body, cookie } = {}) {
  const res = await handler(new Request('https://exemplo.test/api/thor-review' + path, {
    method, headers: { 'Content-Type': 'application/json', ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) }));
  return { status: res.status, data: await res.json().catch(() => ({})), cookie: res.headers.get('set-cookie')?.split(';')[0] };
}
async function login(handler, slot, password) {
  const r = await call(handler, '/login', { method: 'POST', body: { slot, password } });
  assert.equal(r.status, 200, JSON.stringify(r.data)); return r.cookie;
}
const play = { missionId: 'v14', replayId: 'replay-1', matchId: '1', playId: 'lance-1', frameStart: 10, frameEnd: 90,
  players: [{ playerKey: 'red:7', team: 'red', label: 'Vermelho 7', jersey: 7, role: 'atacante' }],
  evidence: [{ id: 'ev1', kind: 'pass_completed', value: true, frame: 40, source: 'replay', missionId: 'v14', playId: 'lance-1' }],
  thor: { summary: 'Passe completo registrado.', rating: 'boa' },
  samples: [{ frame: 10, ball: { x: 400, y: 180 }, players: [{ id: 7, team: 'red', x: 380, y: 180 }] }] };

test('dois avaliadores independentes, sem sobrescrever e sem identidade forjada', async () => {
  const { handler, store } = app();
  assert.equal((await call(handler, '/plays')).status, 401);
  assert.equal((await call(handler, '/login', { method: 'POST', body: { slot: '1', password: env.THOR_REVIEW_PASSWORD_2 } })).status, 401);
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const guest = await login(handler, '2', env.THOR_REVIEW_PASSWORD_2);
  assert.equal((await call(handler, '/plays', { method: 'POST', body: play, cookie: guest })).status, 403);
  const created = await call(handler, '/plays', { method: 'POST', body: play, cookie: owner });
  assert.equal(created.status, 201);
  const playKey = created.data.playKey;
  const comment = '  O passe foi completo, mas deveria ter passado para o companheiro livre.  ';
  const r1 = await call(handler, '/reviews', { method: 'POST', cookie: owner, body: {
    playKey, reviewerId: 'avaliador-2', rating: 'boa', stars: 4, comment,
    aspects: { passes: 'boa' }, playerRatings: [{ playerKey: 'red:7', rating: 'bom', stars: 5 }] } });
  assert.equal(r1.status, 201, JSON.stringify(r1.data));
  assert.equal(r1.data.record.reviewerId, 'avaliador-1'); // corpo ignorado, vale a sessão
  assert.equal(r1.data.record.comment, comment); // original integral
  assert.equal(r1.data.record.stars, 4);
  const r2 = await call(handler, '/reviews', { method: 'POST', cookie: guest, body: {
    playKey, rating: 'ruim', stars: 2, comment: 'O chute foi precipitado.' } });
  assert.equal(r2.status, 201);
  // Correção vira revisão 2 do dono; convidado intacto.
  const r3 = await call(handler, '/reviews', { method: 'POST', cookie: owner, body: {
    playKey, rating: 'mais_ou_menos', stars: 3, comment: 'Revendo: decisão correta, mesmo sem gol.', expectedRevision: 1 } });
  assert.equal(r3.data.revision, 2);
  const detail = await call(handler, '/plays/' + playKey, { cookie: guest });
  assert.equal(detail.data.reviews.length, 3);
  assert.deepEqual(detail.data.reviews.map(r => r.reviewerId + ':' + r.revision),
    ['avaliador-1:1', 'avaliador-1:2', 'avaliador-2:1']);
  for (const r of detail.data.reviews) {
    assert.equal('name' in r, false); assert.equal('email' in r, false);
  }
  // Sem rota de apagar/sobrescrever.
  assert.equal((await call(handler, '/reviews', { method: 'DELETE', cookie: owner })).status, 404);
  assert.equal([...store._data.keys()].filter(k => k.startsWith('reviews/')).length, 3);
  const report = await call(handler, '/report', { cookie: guest });
  assert.equal(report.data.modelTouched, false);
  assert.equal(report.data.trainingAuthorized, false);
  assert.ok(report.data.learningCandidates.every(c => c.requiresOwnerApproval && !c.appliedToModel));
  assert.equal(report.data.plays[0].thorDivergence.length, 2); // dono rev2 e convidado divergem do THOR 'boa'
});

test('validação: estrelas, jogador fora da jogada e revisão desatualizada', async () => {
  const { handler } = app();
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const { data } = await call(handler, '/plays', { method: 'POST', body: play, cookie: owner });
  for (const body of [
    { playKey: data.playKey, rating: 'boa', stars: 6 },
    { playKey: data.playKey, rating: 'boa', stars: 3, playerRatings: [{ playerKey: 'blue:9', rating: 'bom', stars: 3 }] },
    { playKey: data.playKey, rating: 'boa', stars: 3, expectedRevision: 5 }
  ]) assert.ok([400, 409].includes((await call(handler, '/reviews', { method: 'POST', body, cookie: owner })).status));
});

test('sessão adulterada não passa', async () => {
  const { handler } = app();
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const forged = owner.replace(/.$/, owner.endsWith('a') ? 'b' : 'a');
  assert.equal((await call(handler, '/me', { cookie: forged })).status, 401);
});
