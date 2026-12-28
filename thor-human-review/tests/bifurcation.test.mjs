// Testes da bifurcação A/B (14 itens: plano base + adendo GPT).
// Fixtures imitam o schema da memória só pra testar código; nenhum lance
// real é gerado nem publicado a partir delas.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { auditMemory } from '../challenge/from-memory.mjs';
import {
  bifurcationCandidates, selectDailyBifurcations, simulateBranch,
  simulateBifurcation, buildDailyBifurcationSet, pairedRandom, branchesAreDistinct, branchVisualDivergence,
  createBifurcationCandidateCollector, bifurcationChoiceExplanation
} from '../bifurcation/engine.mjs';
import { createHandler, memoryStore } from '../server/core.mjs';
import { cleanupCandidates, isProtectedVotePath } from '../../scripts/sync-thor-bifurcation-votes.mjs';

function memoryRow(m) {
  const samples = [];
  for (let f = 0; f < 100; f++) {
    const ball = f <= 20 ? [m * 7, 0] : f <= 30 ? [m * 7 + (f - 20) * 18, 10]
      : f <= 55 ? [180 + m * 7, 10] : [180 + m * 7 + (f - 55) * 16, -5];
    samples.push({ tick: 1000 + f * 3, ball, carrierTeam: 'red', players: [
      { id: 'r1', team: 'red', x: m * 7, y: 0 },
      { id: 'r2', team: 'red', x: 180 + m * 7, y: 10 },
      { id: 'r3', team: 'red', x: 120, y: -140 + f },
      { id: 'b1', team: 'blue', x: 505, y: 0 },
      { id: 'b2', team: 'blue', x: 300, y: 90 },
      { id: 'b3', team: 'blue', x: 260, y: -90 }
    ] });
  }
  return { sourceReplayId: 'fixture-' + m, matchIndex: m,
    stadium: { name: 'Bazinga', width: 620, height: 270 }, stateSamples: samples };
}
const rows = Array.from({ length: 10 }, (_, i) => memoryRow(i));
const audit = auditMemory(rows);
const env = {
  THOR_REVIEW_PASSWORD_1: 'senha-jojos-teste-123',
  THOR_REVIEW_PASSWORD_2: 'senha-kun-teste-456',
  THOR_REVIEW_PASSWORD_3: 'senha-avaliador3-789',
  THOR_REVIEW_PASSWORD_4: 'senha-avaliador4-abc',
  THOR_REVIEW_PASSWORD_5: 'senha-avaliador5-def',
  THOR_REVIEW_SESSION_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres'
};
async function login(handler, slot) {
  const r = await handler(new Request('http://x/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: String(slot), password: env['THOR_REVIEW_PASSWORD_' + slot] })
  }));
  assert.equal(r.status, 200, 'login slot ' + slot);
  return (r.headers.get('set-cookie') || '').split(';')[0];
}
const req = (path, cookie, body, method) => new Request('http://x/api/thor-review' + path, {
  method: method || (body ? 'POST' : 'GET'),
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: body ? JSON.stringify(body) : undefined
});
let cachedSet = null;
function dailySet(date = '2026-12-28') {
  if (!cachedSet || cachedSet.date !== date)
    cachedSet = buildDailyBifurcationSet({ experiences: audit.experiences, date, repetitions: 30 });
  return structuredClone(cachedSet);
}
function minimalSet(date) {
  const item = (slot, category, mode) => ({
    itemId: date + '-' + slot + '-' + category, slot,
    candidateId: 'cand-' + date + '-' + slot, playId: 'play-' + date + '-' + slot,
    category, kind: 'pass', selectionMode: mode,
    measuredOnly: mode === 'sorteada', trainingEligible: mode !== 'sorteada',
    focalPlayerId: 'r2', focalLabel: 'VL vermelho', focalTeam: 'red',
    provenance: { source: 'replay-features.jsonl', sourceReplayId: 'fixture', sampleIndex: 20 },
    initialState: { tick: 1000, ball: { x: 0, y: 0, vx: 0, vy: 0 }, carrierId: 'r2',
      carrierTeam: 'red', players: [
        { id: 'r1', team: 'red', role: 'GK', x: -500, y: 0 },
        { id: 'r2', team: 'red', role: 'VL', x: 0, y: 0 },
        { id: 'r3', team: 'red', role: 'PV', x: 150, y: 80 },
        { id: 'b1', team: 'blue', role: 'GK', x: 505, y: 0 },
        { id: 'b2', team: 'blue', role: 'VL', x: 220, y: 60 },
        { id: 'b3', team: 'blue', role: 'PV', x: 180, y: -90 }] },
    options: [
      { id: 'A', kind: 'pass', label: 'Passar pro PV vermelho', target: { x: 180, y: 80 }, score: 1 },
      { id: 'B', kind: 'pass', label: 'Passar pro GK vermelho', target: { x: -450, y: 0 }, score: 0.9 }],
    thorPreference: { preferred: 'A', probabilityA: 0.55, doubt: 0.99, explanation: { bestOption: 'A', summary: 'Melhor opção A porque teste.', branchReasons: { A: 'A teste', B: 'B teste' } } },
    simulation: { controllerVersion: 'thor-controller-heuristic-v1', physicsVersion: 'bazinga-motor-kick-v1', physics: { kickImpulse: 7.5, kickAngleStep: 0.16 }, repetitions: 30,
      seeds: ['s1'], branches: {
        A: { outcomeCounts: { tempo_esgotado: 30 }, frequentOutcome: 'tempo_esgotado', frequentShare: 1,
          representative: { durationSeconds: 8, frames: [0, 60, 120, 180, 480].map(tick => ({ tick, ball: [tick / 2, 0], players: [['r2', 'red', 'VL', tick / 3, 0]] })) } },
        B: { outcomeCounts: { tempo_esgotado: 30 }, frequentOutcome: 'tempo_esgotado', frequentShare: 1,
          representative: { durationSeconds: 8, frames: [0, 60, 120, 180, 480].map(tick => ({ tick, ball: [-tick / 2, 0], players: [['r2', 'red', 'VL', -tick / 3, 0]] })) } }
      } }
  });
  return { ok: true, date, timezone: 'America/Sao_Paulo',
    bifurcationVersion: 'thor-bifurcation-v2', controllerVersion: 'thor-controller-heuristic-v1',
    quota: { com_bola: 1, sem_bola: 1, defensiva: 1 }, generatedAt: date + 'T21:05:00.000Z',
    items: [item(1, 'com_bola', 'duvida'), item(2, 'sem_bola', 'sorteada'),
      item(3, 'defensiva', 'duvida')],
    trainingStarted: false, modelTouched: false, memoryMutated: false };
}

test('1: cota diária 1 com bola, 1 sem bola, 1 defensiva; 2 por dúvida', () => {
  const candidates = bifurcationCandidates(audit.experiences);
  assert.ok(candidates.length >= 15);
  const selection = selectDailyBifurcations(candidates, '2026-12-28');
  assert.equal(selection.ok, true);
  assert.equal(selection.items.length, 3);
  const quota = {};
  for (const item of selection.items) quota[item.category] = (quota[item.category] || 0) + 1;
  assert.deepEqual(quota, { com_bola: 1, sem_bola: 1, defensiva: 1 });
  assert.equal(selection.items.filter(i => i.selectionMode === 'duvida').length, 2);
  // Por dúvida = maior dúvida da categoria (fora a sorteada).
  for (const category of ['com_bola', 'sem_bola', 'defensiva']) {
    const doubts = selection.items.filter(i => i.category === category && i.selectionMode === 'duvida')
      .map(i => i.doubt);
    const rest = candidates.filter(c => c.category === category &&
      !selection.items.some(i => i.candidateId === c.candidateId || i.playId === c.playId ||
        (i.provenance?.matchKey && i.provenance.matchKey === c.provenance?.matchKey &&
         Math.abs(i.provenance.sampleIndex - c.provenance.sampleIndex) < 240))).map(c => c.doubt);
    if (doubts.length && rest.length) assert.ok(Math.min(...doubts) >= Math.max(...rest) - 0.001); // empate de dúvida (3 casas) desempata pela seed da data
  }
});

test('2: sorteada mede evolução, nunca treina; experiências distintas', () => {
  const selection = selectDailyBifurcations(bifurcationCandidates(audit.experiences), '2026-12-29');
  const random = selection.items.filter(i => i.selectionMode === 'sorteada');
  assert.equal(random.length, 1);
  assert.equal(random[0].measuredOnly, true);
  assert.equal(random[0].trainingEligible, false);
  assert.equal(new Set(selection.items.map(i => i.playId)).size, 3);
  assert.equal(new Set(selection.items.map(i => i.candidateId)).size, 3);
  const again = selectDailyBifurcations(bifurcationCandidates(audit.experiences), '2026-12-29',
    selection.items.map(i => i.candidateId));
  assert.ok(!again.items?.some(i => selection.items.some(s => s.candidateId === i.candidateId)));
});

test('3: um jogador muda, seis autônomos, mesma versão/sementes, fim com desfecho', () => {
  const set = dailySet();
  assert.equal(set.ok, true);
  for (const item of set.items) {
    assert.equal(item.initialState.players.length, 6);
    assert.equal(item.simulation.controllerVersion, 'thor-controller-heuristic-v3');
    for (const branch of ['A', 'B']) {
      const rep = item.simulation.branches[branch].representative;
      assert.ok(rep.endTick <= 1800); // teto 30s
      assert.ok(rep.frames.length <= 181);
      assert.ok(['gol_do_time_com_a_bola', 'gol_contra', 'chute_sem_gol',
        'posse_controlada_adversario', 'posse_mantida', 'bola_morta',
        'tempo_esgotado'].includes(rep.outcome));
      assert.equal(rep.frames[0].players.length, 6);
    }
  }
  // Aleatório pareado: mesma semente/tick/jogador/ação = mesmo número A e B.
  assert.equal(pairedRandom('s', 10, 'r2', 'decide:pass'), pairedRandom('s', 10, 'r2', 'decide:pass'));
  const item = set.items[0];
  const a1 = simulateBranch(item.initialState, item.focalPlayerId, item.options[0], { seed: 'x' });
  const a2 = simulateBranch(item.initialState, item.focalPlayerId, item.options[0], { seed: 'x' });
  assert.deepEqual(a1.frames, a2.frames); // determinístico por semente
  assert.throws(() => simulateBranch({ ...item.initialState, players: item.initialState.players.slice(0, 5) },
    item.focalPlayerId, item.options[0]), /seis jogadores/);
});

test('4: repetições 30–100 medindo tempo, desfecho frequente mostrado', () => {
  const item = dailySet().items[0];
  const sim = simulateBifurcation(item, { budgetMs: 30000 });
  assert.ok(sim.repetitions >= 30 && sim.repetitions <= 100);
  assert.ok(sim.pilotMs >= 1);
  assert.equal(sim.seeds.length, sim.repetitions);
  for (const branch of ['A', 'B']) {
    const total = Object.values(sim.branches[branch].outcomeCounts).reduce((s, n) => s + n, 0);
    assert.equal(total, sim.repetitions);
    assert.equal(sim.branches[branch].representative.outcome, sim.branches[branch].frequentOutcome);
  }
  assert.match(sim.commandVariation, /física idêntica/);
});

test('5: API valida cota e esconde preferência/sorteada/estatísticas antes do voto', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  const set = dailySet();
  let r = await handler(req('/bifurcation', guest, set));
  assert.equal(r.status, 403);
  r = await handler(req('/bifurcation', owner, set));
  assert.equal(r.status, 201);
  r = await handler(req('/bifurcation', owner, set));
  assert.equal(r.status, 200); // regerar não sobrescreve
  const bad = minimalSet('2026-12-30');
  bad.items[2].category = 'com_bola';
  r = await handler(req('/bifurcation', owner, bad));
  assert.equal(r.status, 400);
  const view = await (await handler(req('/bifurcation?date=2026-12-28', guest))).json();
  assert.equal(view.items.length, 3);
  for (const item of view.items) {
    assert.equal(item.thorPreference, undefined);
    assert.equal(item.selectionMode, undefined);
    assert.equal(item.simulation.branches.A.outcomeCounts, undefined);
    assert.ok(item.simulation.branches.A.representative.frames.length >= 2);
    assert.equal(item.options[0].score, undefined);
  }
});

test('6: resumo das 3 antes de confirmar; confirmado é imutável e revela', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  await handler(req('/bifurcation', owner, minimalSet('2026-12-28')));
  const choices = minimalSet('2026-12-28').items.map(item =>
    ({ itemId: item.itemId, choice: 'A', comment: 'o VL vermelho tinha opção melhor' }));
  let r = await handler(req('/bifurcation/summary-confirm', guest, { date: '2026-12-28', choices: choices.slice(0, 2) }));
  assert.equal(r.status, 400); // resumo incompleto não confirma
  r = await handler(req('/bifurcation/summary-confirm', guest, { date: '2026-12-28', choices }));
  assert.equal(r.status, 201);
  const body = await r.json();
  assert.equal(body.summary.immutable, true);
  assert.equal(body.reveal[0].thorPreference.preferred, 'A'); // revela só depois
  const changed = choices.map((c, i) => i === 0 ? { ...c, choice: 'B' } : c);
  r = await handler(req('/bifurcation/summary-confirm', guest, { date: '2026-12-28', choices: changed }));
  assert.equal(r.status, 409); // imutável
  r = await handler(req('/bifurcation/summary-confirm', guest, { date: '2026-12-28', choices }));
  assert.equal(r.status, 200); // mesmo resumo é idempotente
});

test('7: voto individual troca em rascunho, confirma trava, resultado depois', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  await handler(req('/bifurcation', owner, minimalSet('2026-12-28')));
  const itemId = minimalSet('2026-12-28').items[0].itemId;
  let r = await handler(req('/bifurcation/votes', guest,
    { date: '2026-12-28', itemId, choice: 'B', comment: 'cobertura do GK azul' }));
  assert.equal(r.status, 201);
  const body = await r.json();
  assert.equal(body.vote.locked, true);
  assert.equal(body.reveal.thorPreference.preferred, 'A');
  assert.ok(body.vote.snapshot.initialState);
  assert.ok(body.vote.snapshot.seeds.length >= 1);
  r = await handler(req('/bifurcation/votes', guest,
    { date: '2026-12-28', itemId, choice: 'A' }));
  assert.equal(r.status, 409); // travado
});

test('8: até 5 avaliadores independentes, sem nome/e-mail nos registros', async () => {
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const cookies = [];
  for (let slot = 1; slot <= 5; slot++) cookies.push(await login(handler, slot));
  const me5 = await (await handler(req('/me', cookies[4]))).json();
  assert.equal(me5.reviewerId, 'avaliador-5');
  assert.equal(me5.activeReviewers.length, 5);
  await handler(req('/bifurcation', cookies[0], minimalSet('2026-12-28')));
  const itemId = minimalSet('2026-12-28').items[0].itemId;
  for (const cookie of cookies) {
    const r = await handler(req('/bifurcation/votes', cookie,
      { date: '2026-12-28', itemId, choice: 'A' }));
    assert.equal(r.status, 201);
  }
  const exported = await (await handler(req('/bifurcation/votes/export', cookies[0]))).json();
  assert.equal(exported.votes.length, 5);
  assert.equal(new Set(exported.votes.map(v => v.reviewerId)).size, 5);
  assert.ok(!JSON.stringify(exported).includes('@'));
  // Sem senha 3–5 configurada, slot extra não entra.
  const handler2 = createHandler({ store: memoryStore(), env: {
    THOR_REVIEW_PASSWORD_1: env.THOR_REVIEW_PASSWORD_1,
    THOR_REVIEW_PASSWORD_2: env.THOR_REVIEW_PASSWORD_2,
    THOR_REVIEW_SESSION_SECRET: env.THOR_REVIEW_SESSION_SECRET } });
  const r = await handler2(new Request('http://x/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '3', password: env.THOR_REVIEW_PASSWORD_3 }) }));
  assert.equal(r.status, 401);
});

test('9: métricas concordância, acerto THOR, evolução e pendentes', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  await handler(req('/bifurcation', owner, minimalSet('2026-12-28')));
  const items = minimalSet('2026-12-28').items;
  const choices = items.map(item => ({ itemId: item.itemId, choice: 'A' }));
  await handler(req('/bifurcation/summary-confirm', owner, { date: '2026-12-28', choices }));
  await handler(req('/bifurcation/summary-confirm', guest,
    { date: '2026-12-28', choices: choices.map((c, i) => i === 0 ? { ...c, choice: 'B' } : c) }));
  const m = await (await handler(req('/bifurcation/metrics', owner))).json();
  assert.equal(m.concordance.itemsWithMultipleVotes, 3);
  assert.equal(m.concordance.agreementRate, 2 / 3);
  assert.ok(m.concordance.kappaPairs.length >= 1);
  assert.equal(m.thorAccuracy.overall.votes, 6);
  assert.equal(m.thorAccuracy.overall.thorAccuracy, 5 / 6);
  assert.equal(m.evolution.length, 1); // só a sorteada
  assert.equal(m.evolution[0].votes, 2);
  assert.equal(m.pending['avaliador-1'].pendingCount, 0);
  assert.equal(m.pending['avaliador-3'].pendingCount, 3);
});

test('10: divergência interpretada com GK/VL/PV resolvidos', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  await handler(req('/bifurcation', owner, minimalSet('2026-12-28')));
  const items = minimalSet('2026-12-28').items;
  await handler(req('/bifurcation/summary-confirm', owner, { date: '2026-12-28',
    choices: items.map(item => ({ itemId: item.itemId, choice: 'A',
      comment: 'a movimentação do VL vermelho foi boa porque abriu espaço' })) }));
  await handler(req('/bifurcation/summary-confirm', guest, { date: '2026-12-28',
    choices: items.map(item => ({ itemId: item.itemId, choice: 'B',
      comment: 'a movimentação do VL vermelho tava estranha e o GK azul sem cobertura' })) }));
  const m = await (await handler(req('/bifurcation/metrics', owner))).json();
  assert.ok(m.divergence.length >= 1);
  const first = m.divergence[0];
  assert.equal(first.divergent, true);
  assert.deepEqual(first.choices, { A: 1, B: 1 });
  assert.ok(JSON.stringify(first).includes('VL'));
});

test('11: sem esperar 50 — absorção diária 04:00 gera candidato e diário', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  await handler(req('/bifurcation', owner, minimalSet('2026-12-28')));
  const choices = minimalSet('2026-12-28').items.map(item => ({ itemId: item.itemId, choice: 'A' }));
  const voteResult = await (await handler(req('/bifurcation/summary-confirm', owner, { date: '2026-12-28', choices }))).json();
  assert.equal(voteResult.candidate, null, 'voto não espera 50 pra virar candidato');
  assert.match(voteResult.absorption.nextRun, /04:00/);
  await handler(req('/bifurcation/summary-confirm', guest, { date: '2026-12-28', choices }));
  // Kun não roda nem vê absorção.
  assert.equal((await handler(req('/absorption/run', guest, {}))).status, 403);
  assert.equal((await handler(req('/absorption', guest))).status, 403);
  const run = await handler(req('/absorption/run', owner, {}));
  assert.equal(run.status, 201);
  const { absorption } = await run.json();
  assert.equal(absorption.schedule, '04:00 America/Sao_Paulo');
  assert.equal(absorption.counts.bifurcationVotes, 4, '2 treino x 2 avaliadores; sorteada fora');
  assert.match(absorption.diary.title, /aprendi/);
  assert.equal(absorption.candidate.status, 'aguardando_aprovacao_do_joao');
  assert.equal(absorption.candidate.appliedToModel, false);
  // Rodar de novo sem voto novo não duplica diário.
  const again = await (await handler(req('/absorption/run', owner, {}))).json();
  assert.equal(again.created, false);
  const diary = await (await handler(req('/absorption', owner))).json();
  assert.equal(diary.diary.length, 1);
  // Aprovação continua só do João e não toca modelo ativo.
  let r = await handler(req('/bifurcation/candidates/approve', guest,
    { candidateId: absorption.candidate.candidateId }));
  assert.equal(r.status, 403);
  r = await handler(req('/bifurcation/candidates/approve', owner,
    { candidateId: absorption.candidate.candidateId }));
  assert.equal(r.status, 201);
  assert.equal((await r.json()).approval.appliedToModel, false);
  // Timer/script da VPS às 04:00.
  const timer = fs.readFileSync(new URL('../../deploy/systemd/jojo-thor-absorption.timer', import.meta.url), 'utf8');
  assert.match(timer, /04:00:00 America\/Sao_Paulo/);
  assert.match(timer, /Persistent=true/);
});

test('12: persistência VPS+repo privado sem sobrescrever conhecimento nem apagar voto', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  await handler(req('/bifurcation', owner, minimalSet('2026-12-28')));
  const itemId = minimalSet('2026-12-28').items[0].itemId;
  await handler(req('/bifurcation/votes', guest, { date: '2026-12-28', itemId, choice: 'A' }));
  let r = await handler(req('/bifurcation/votes/export', guest));
  assert.equal(r.status, 403);
  const exported = await (await handler(req('/bifurcation/votes/export', owner))).json();
  assert.equal(exported.votes[0].sync, null);
  r = await handler(req('/bifurcation/votes/sync-ack', owner,
    { voteId: exported.votes[0].voteId, repoCommit: 'abc123' }));
  assert.equal(r.status, 201);
  const after = await (await handler(req('/bifurcation/votes/export', owner))).json();
  assert.equal(after.votes[0].sync.repoCommit, 'abc123');
  assert.equal(after.votes[0].choice, 'A'); // voto em si nunca editado
  r = await handler(req('/bifurcation/votes', owner, null, 'DELETE'));
  assert.equal(r.status, 404); // não existe rota de apagar
  assert.equal(isProtectedVotePath('/var/lib/jojo-hbr2-agent/thor-bifurcation-votes/x.json'), true);
  assert.equal(isProtectedVotePath('/var/lib/jojo-hbr2-agent/tactical-knowledge.json'), true);
  assert.deepEqual(cleanupCandidates([
    '/var/lib/jojo-hbr2-agent/thor-bifurcation-votes/x.json',
    '/var/lib/jojo-hbr2-agent/tactical-knowledge.json',
    '/tmp/video-regeneravel.mp4']), ['/tmp/video-regeneravel.mp4']);
});

test('13: popout no fim do replay, rever não reabre, Avaliar sempre visível', () => {
  for (const file of ['public/hbr2-bifurcacao.html', 'public/hbr2-avaliacao.html']) {
    const html = fs.readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
    assert.match(html, /id="avaliarBtn"/, file);
    assert.match(html, /autoOpened/, file);
    assert.match(html, /rever nunca reabre|Rever lance/, file);
    assert.match(html, /id="voteModal"/, file);
  }
  const page = fs.readFileSync(new URL('../../public/hbr2-bifurcacao.html', import.meta.url), 'utf8');
  assert.match(page, /Resumo das 3/);
  assert.match(page, /id="playA"/);
  assert.match(page, /id="pickA"[^>]*>⭐ Escolher A como melhor opção/);
  assert.match(page, /id="pickB"[^>]*>⭐ Escolher B como melhor opção/);
  assert.match(page, /pickA.*openVote\('A'\)/);
  assert.match(page, /pickB.*openVote\('B'\)/);
  assert.match(page, /avaliarBtn.*openVote\(\)/, 'botão Avaliar mantido');
  assert.match(page, /syncPickButtons/);
  assert.match(page, /branchRevealA/);
  assert.match(page, /summary-confirm/);
  const central = fs.readFileSync(new URL('../../public/hbr2-modelos.html', import.meta.url), 'utf8');
  assert.match(central, /hbr2-bifurcacao\.html/);
  const edge = fs.readFileSync(new URL('../../netlify/edge-functions/thor-review-auth.js', import.meta.url), 'utf8');
  assert.match(edge, /hbr2-bifurcacao\.html/);
  assert.match(edge, /avaliador-5/);
  assert.match(edge, /hbr2-modelos\.html/, 'modelos só adm na borda');
  assert.match(edge, /Modelos é só do adm/);
});

test('14: mantém nota 1–5, GK/VL/PV e foco secundário', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1);
  const focus = await (await handler(req('/focus', owner))).json();
  assert.equal(focus.secondaryFocus, 'defesa-posicionamento-gk');
  const page = fs.readFileSync(new URL('../../public/hbr2-avaliacao.html', import.meta.url), 'utf8');
  assert.match(page, /Nota de 1 a 5/);
  assert.match(page, /GK<\/strong> goleiro, <strong>VL<\/strong> volante, <strong>PV<\/strong> pivô/);
  const set = dailySet();
  assert.ok(set.items.every(item => /^(GK|VL|PV) (vermelho|azul)$/.test(item.focalLabel)));
});

test('15: streaming + teto de candidatos gera as 3 com heap limitado (OOM VPS)', async () => {
  const { spawnSync } = await import('node:child_process');
  const os = await import('node:os');
  const path = await import('node:path');
  const { streamMemoryAudit } = await import('../challenge/from-memory.mjs');
  const { createBifurcationCandidateCollector } = await import('../bifurcation/engine.mjs');

  // Coletor: retém só o teto, preserva a maior dúvida e o reservatório.
  const all = bifurcationCandidates(audit.experiences);
  const collector = createBifurcationCandidateCollector({
    date: '2026-12-28', doubtCap: 5, randomCap: 5 });
  for (const candidate of all) collector.addCandidate(candidate);
  const pool = collector.finish();
  assert.equal(pool.totalCandidates, all.length);
  assert.ok(pool.retainedCandidates <= 30, 'pool retido ' + pool.retainedCandidates);
  assert.ok(pool.candidates.some(c => c.randomPool), 'reservatório da sorteada');
  for (const category of ['com_bola', 'sem_bola', 'defensiva']) {
    const globalMax = Math.max(...all.filter(c => c.category === category).map(c => c.doubt));
    const retainedMax = Math.max(...pool.candidates.filter(c => c.category === category).map(c => c.doubt));
    assert.equal(retainedMax, globalMax, 'maior dúvida preservada em ' + category);
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'thor-bifurcacao-oom-'));
  try {
    // Streaming confere com a auditoria em lote, sem reter experiências.
    const smallFile = path.join(dir, 'small.jsonl');
    fs.writeFileSync(smallFile, rows.map(r => JSON.stringify(r)).join('\n') + '\nlixo\n');
    let emitted = 0;
    const streamed = await streamMemoryAudit(smallFile, { onExperience: () => emitted++ });
    assert.equal(streamed.records, 10);
    assert.equal(streamed.invalidLines, 1);
    assert.equal(streamed.stateSamples, 1000);
    assert.equal(streamed.eligibleExperiences, audit.eligibleExperiences);
    assert.equal(emitted, audit.eligibleExperiences);
    assert.equal(streamed.experiences, undefined);

    // Fixture grande no formato da VPS: 24 partidas x 3.700 amostras
    // (88.800 amostras, ~1.440 experiências). O código antigo carregava
    // arquivo + amostras + janelas e estourava o heap de ~256 MB; o novo
    // tem que gerar as 3 num processo filho com heap de só 64 MB.
    const bigFile = path.join(dir, 'replay-features.jsonl');
    for (let m = 0; m < 24; m++) {
      const samples = [];
      for (let f = 0; f < 3700; f++) {
        const phase = f % 100;
        const ball = phase <= 20 ? [m * 3, 0]
          : phase <= 30 ? [m * 3 + (phase - 20) * 18, 10]
          : phase <= 55 ? [180 + m * 3, 10]
          : [180 + m * 3 + (phase - 55) * 16, -5];
        samples.push({ tick: 1000 + f * 3, ball, carrierTeam: 'red', players: [
          { id: 'r1', team: 'red', x: m * 3, y: 0 },
          { id: 'r2', team: 'red', x: 180 + m * 3, y: 10 },
          { id: 'r3', team: 'red', x: 120, y: -140 + phase },
          { id: 'b1', team: 'blue', x: 505, y: 0 },
          { id: 'b2', team: 'blue', x: 300, y: 90 },
          { id: 'b3', team: 'blue', x: 260, y: -90 }
        ] });
      }
      fs.appendFileSync(bigFile, JSON.stringify({
        sourceReplayId: 'fixture-grande-' + m, matchIndex: m,
        stadium: { name: 'Futsal x3  by Bazinga from HaxMaps', width: 620, height: 270 },
        stateSamples: samples }) + '\n');
    }
    const outDir = path.join(dir, 'saida');
    const childEnv = { ...process.env,
      HBR2_REPLAY_FEATURES_FILE: bigFile,
      THOR_BIFURCATION_OUTPUT_DIR: outDir,
      THOR_BIFURCATION_BUDGET_MS: '5000' };
    delete childEnv.THOR_REVIEW_API_URL;
    delete childEnv.THOR_REVIEW_PASSWORD_1;
    const child = spawnSync(process.execPath,
      ['--max-old-space-size=64',
        new URL('../../scripts/generate-thor-bifurcations.mjs', import.meta.url).pathname,
        '2026-12-28'],
      { env: childEnv, encoding: 'utf8', timeout: 180000, maxBuffer: 16 * 1024 * 1024 });
    assert.equal(child.status, 0, 'filho heap64: ' + (child.stderr || child.stdout));
    const report = JSON.parse(child.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.items.length, 3);
    assert.ok(report.candidates > 1000, 'candidatos totais ' + report.candidates);
    assert.ok(report.candidatePool <= 360, 'pool retido ' + report.candidatePool);
    assert.ok(fs.existsSync(path.join(outDir, '2026-12-28.json')));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});


test('16: física do motor — bola atrás, passe pra frente não atravessa o disco', () => {
  const players = [
    { id: 'r1', team: 'red', role: 'GK', x: -500, y: 0, vx: 0, vy: 0 },
    { id: 'r2', team: 'red', role: 'VL', x: 0, y: 0, vx: 0, vy: 0 },
    { id: 'r3', team: 'red', role: 'PV', x: 250, y: 0, vx: 0, vy: 0 },
    { id: 'b1', team: 'blue', role: 'GK', x: 505, y: 0, vx: 0, vy: 0 },
    { id: 'b2', team: 'blue', role: 'VL', x: 320, y: 120, vx: 0, vy: 0 },
    { id: 'b3', team: 'blue', role: 'PV', x: 320, y: -120, vx: 0, vy: 0 }];
  const state = { ball: { x: -21.25, y: 0, vx: 0, vy: 0 }, players,
    carrierId: 'r2', carrierTeam: 'red' };
  const result = simulateBranch(state, 'r2',
    { id: 'A', kind: 'pass', label: 'Passar pro PV vermelho', target: { x: 250, y: 0 } },
    { seed: 'atras', maxTicks: 120 });
  // Em nenhum quadro amostrado a bola está dentro do disco do portador,
  // e ela só vai pra frente depois de girar ao redor dele.
  for (const frame of result.frames) {
    const focal = frame.players.find(p => p[0] === 'r2');
    assert.ok(Math.hypot(frame.ball[0] - focal[3], frame.ball[1] - focal[4]) >= 20,
      'bola dentro do disco no tick ' + frame.tick);
  }
  assert.ok(result.frames.at(-1).ball[0] > 100, 'passe pra frente aconteceu após o giro');
});

test('17: A diferente de B garantido e legado de 5 é teste fora do treino', async () => {
  const set = dailySet();
  for (const item of set.items) {
    const a = item.simulation.branches.A.representative;
    const b = item.simulation.branches.B.representative;
    assert.notDeepEqual([a.outcome, a.endTick, a.frames], [b.outcome, b.endTick, b.frames]);
    assert.equal(branchesAreDistinct(item.simulation, item.focalPlayerId), true,
      'A e B divergem visualmente, não só no JSON');
    assert.ok(branchVisualDivergence(item.simulation, item.focalPlayerId).max >= 60);
    assert.equal(a.seed, b.seed, 'mesma repetição/semente nos dois ramos: só a decisão muda');
    assert.equal(item.thorPreference.explanation.bestOption, item.thorPreference.preferred);
    assert.ok(item.thorPreference.explanation.summary.length > 20);
  }
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  const legacy = minimalSet('2026-12-27');
  legacy.bifurcationVersion = 'thor-bifurcation-v1';
  legacy.items = [...legacy.items,
    { ...structuredClone(legacy.items[0]), itemId: '2026-12-27-4-com_bola', slot: 4 },
    { ...structuredClone(legacy.items[1]), itemId: '2026-12-27-5-sem_bola', slot: 5 }];
  await store.setNew('bifurcations/2026-12-27.json', legacy);
  const view = await (await handler(req('/bifurcation?date=2026-12-27', guest))).json();
  assert.equal(view.testOnly, true);
  assert.equal(view.items.length, 5);
  assert.ok(view.items.every(i => i.testOnly && !i.trainingEligible && !i.measuredOnly));
  const choices = legacy.items.map(item => ({ itemId: item.itemId, choice: 'A' }));
  const r = await handler(req('/bifurcation/summary-confirm', guest,
    { date: '2026-12-27', choices }));
  assert.equal(r.status, 201);
  const body = await r.json();
  assert.ok(body.results.every(x => x.vote.testOnly && !x.vote.trainingEligible));
  const m = await (await handler(req('/bifurcation/metrics', guest))).json();
  assert.equal(m.trainingVotes, 0);
  assert.equal(m.thorAccuracy.overall.votes, 0);
  assert.equal(m.evolution.length, 0);
});

test('16: adm cria avaliador (hash, limite 5, ativar/desativar); kun fora do adm', async () => {
  const store = memoryStore();
  const handler = createHandler({ store, env: {
    THOR_REVIEW_PASSWORD_1: env.THOR_REVIEW_PASSWORD_1,
    THOR_REVIEW_PASSWORD_2: env.THOR_REVIEW_PASSWORD_2,
    THOR_REVIEW_SESSION_SECRET: env.THOR_REVIEW_SESSION_SECRET } });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  assert.equal((await handler(req('/admin/evaluators', guest))).status, 403);
  assert.equal((await handler(req('/admin/evaluators', guest,
    { name: 'x', password: 'senha-longa-123' }))).status, 403);
  assert.equal((await handler(req('/admin/reviews', guest))).status, 403);
  assert.equal((await handler(req('/admin/comments', guest))).status, 403,
    'kun/convidado nunca vê comentários pelo botão adm');
  const created = await handler(req('/admin/evaluators', owner,
    { name: 'amigo', password: 'senha-amigo-1234' }));
  assert.equal(created.status, 201);
  const createdBody = await created.json();
  assert.equal(createdBody.evaluator.slot, 3);
  assert.ok(!JSON.stringify(createdBody).includes('senha-amigo'), 'senha nunca volta');
  const stored = [...store._data.values()].find(v => v.name === 'amigo');
  assert.ok(stored.passwordHash.hash && stored.passwordHash.salt, 'só hash guardado');
  assert.ok(!JSON.stringify(stored).includes('senha-amigo'), 'texto puro nunca guardado');
  // Novo avaliador loga no acesso 3; senha errada não.
  const loginBody = pw => new Request('http://x/api/thor-review/login', { method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '3', password: pw }) });
  assert.equal((await handler(loginBody('errada-errada-1'))).status, 401);
  const okLogin = await handler(loginBody('senha-amigo-1234'));
  assert.equal(okLogin.status, 200);
  const amigoCookie = (okLogin.headers.get('set-cookie') || '').split(';')[0];
  const amigoMe = await (await handler(req('/me', amigoCookie))).json();
  assert.equal(amigoMe.name, 'amigo', 'nome criado aparece, não avaliador 3');
  assert.equal(amigoMe.evaluators.find(e => e.slot === 3).name, 'amigo');
  const publicNames = await (await handler(new Request(
    'http://x/api/thor-review/evaluators'))).json();
  assert.equal(publicNames.evaluators.find(e => e.slot === 3).name, 'amigo',
    'login mostra o nome criado');
  assert.ok(!JSON.stringify(publicNames).includes('passwordHash'));
  // Desativar derruba login e sessão; reativar volta.
  let r = await handler(req('/admin/evaluators/avaliador-3/active', owner, { active: false }));
  assert.equal(r.status, 200);
  assert.equal((await handler(req('/me', amigoCookie))).status, 401);
  assert.equal((await handler(loginBody('senha-amigo-1234'))).status, 401);
  r = await handler(req('/admin/evaluators/avaliador-3/active', owner, { active: true }));
  assert.equal(r.status, 200);
  assert.equal((await handler(loginBody('senha-amigo-1234'))).status, 200);
  // Adm não desativa a si mesmo; limite 5 no total.
  assert.equal((await handler(req('/admin/evaluators/avaliador-1/active', owner,
    { active: false }))).status, 400);
  await handler(req('/admin/evaluators', owner, { name: 'quarto', password: 'senha-quarto-123' }));
  await handler(req('/admin/evaluators', owner, { name: 'quinto', password: 'senha-quinto-123' }));
  const sixth = await handler(req('/admin/evaluators', owner,
    { name: 'sexto', password: 'senha-sexto-1234' }));
  assert.equal(sixth.status, 409);
  const list = await (await handler(req('/admin/evaluators', owner))).json();
  assert.equal(list.total, 5);
  assert.equal(list.canCreate, false);
  assert.ok(!JSON.stringify(list).includes('passwordHash'));
  // Página de modelos: adm, formulário e sem headers que forçam preflight.
  const modelos = fs.readFileSync(new URL('../../public/hbr2-modelos.html', import.meta.url), 'utf8');
  assert.match(modelos, /evaluatorForm/);
  assert.match(modelos, /absorptionDiary/);
  assert.match(modelos, /adminReviews/);
  assert.match(modelos, /adminCommentsBtn/);
  assert.match(modelos, /Ver comentários dos avaliadores/);
  assert.match(modelos, /comments-sheet/, 'comentários em planilha, não lista gigante');
  assert.match(modelos, /comments-table/);
  assert.match(modelos, /adminCommentsPerPage = 5/, 'paginação padrão de 5');
  assert.match(modelos, /Próxima →/);
  assert.match(modelos, /Buscar avaliador, lance ou comentário/);
  assert.ok(!modelos.includes('"Cache-Control"'), 'sem header que força preflight CORS');
  assert.match(modelos, /fallbackUrls/);
  assert.match(modelos, /api\.github\.com/);
});

test('17: adm vê kun só depois do próprio voto; absorção inclui avaliação humana', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  const play = { missionId: 'v14', replayId: 'replay-adm', matchId: '1', playId: 'lance-adm',
    players: [{ playerKey: 'red:2', team: 'red', label: 'VL vermelho', role: 'VL' }],
    samples: [{ tick: 1 }], thor: { rating: null } };
  const created = await (await handler(req('/plays', owner, play))).json();
  await handler(req('/reviews', guest, { playKey: created.playKey, rating: 'ruim', stars: 2,
    comment: 'o VL vermelho sem cobertura' }));
  let admin = await (await handler(req('/admin/reviews', owner))).json();
  assert.equal(admin.humanReviews.length, 0, 'antes do voto do jojos, kun escondido');
  const comments = await (await handler(req('/admin/comments', owner))).json();
  assert.equal(comments.humanReviews.length, 1,
    'botão adm vê comentário humano mesmo antes do voto do jojos');
  assert.equal(comments.humanReviews[0].reviewerName, 'kun');
  assert.equal(comments.humanReviews[0].comment, 'o VL vermelho sem cobertura');
  assert.ok(!('thor' in comments.humanReviews[0]) &&
    !JSON.stringify(comments).includes('thorPreference'),
    'sem spoiler/opinião do THOR no botão de comentários');
  assert.equal((await handler(req('/admin/comments', guest))).status, 403);
  await handler(req('/reviews', owner, { playKey: created.playKey, rating: 'boa', stars: 4,
    comment: 'o VL vermelho abriu bem' }));
  admin = await (await handler(req('/admin/reviews', owner))).json();
  assert.equal(admin.humanReviews.length, 1);
  assert.equal(admin.humanReviews[0].reviewerId, 'avaliador-2');
  const run = await (await handler(req('/absorption/run', owner, {}))).json();
  assert.equal(run.created, true);
  assert.equal(run.absorption.counts.reviews, 2, 'avaliação humana absorvida sem esperar 50');
});

test('18: mesma jogada nunca repete — distinta no dia, entre dias e com salt', async () => {
  const candidates = bifurcationCandidates(audit.experiences);
  const day1 = selectDailyBifurcations(candidates, '2026-12-28');
  assert.equal(day1.ok, true);
  assert.equal(new Set(day1.items.map(i => i.playId)).size, 3);
  assert.equal(new Set(day1.items.map(i => i.category)).size, 3);
  // Dia seguinte excluindo só os playIds: nenhuma experiência volta,
  // nem em outra categoria (candidateId diferente não salva).
  const day2 = selectDailyBifurcations(candidates, '2026-12-29', [],
    { usedPlayIds: day1.items.map(i => i.playId),
      usedExperiences: day1.items.map(i => ({ playId: i.playId, ...i.provenance })) });
  assert.equal(day2.ok, true);
  assert.ok(!day2.items.some(i => day1.items.some(d => d.playId === i.playId)));
  // Determinística por data, mas salt novo troca o conjunto do mesmo dia.
  const again = selectDailyBifurcations(candidates, '2026-12-28');
  assert.deepEqual(again.items.map(i => i.candidateId), day1.items.map(i => i.candidateId));
  const salted = selectDailyBifurcations(candidates, '2026-12-28', [], { seedSalt: 'regen-1' });
  assert.equal(salted.ok, true);
  assert.notDeepEqual(salted.items.map(i => i.candidateId), day1.items.map(i => i.candidateId));
  // API recusa conjunto com playId repetido de outro dia.
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1);
  assert.equal((await handler(req('/bifurcation', owner, minimalSet('2026-12-28')))).status, 201);
  const repeat = minimalSet('2026-12-29');
  repeat.items[0].playId = 'play-2026-12-28-1';
  assert.equal((await handler(req('/bifurcation', owner, repeat))).status, 400);
});

test('19: adm apaga legado de 5 do store, nunca o conjunto novo de 3', async () => {
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  const legacy = minimalSet('2026-12-27');
  legacy.items = [...legacy.items,
    { ...legacy.items[0], itemId: '2026-12-27-4-com_bola', slot: 4, candidateId: 'cand-x4', playId: 'play-x4' },
    { ...legacy.items[2], itemId: '2026-12-27-5-defensiva', slot: 5, candidateId: 'cand-x5', playId: 'play-x5' }];
  // Semeia direto no store via POST de outro dia não serve (exige 3):
  // usa o handler com conjunto novo e confere a proteção, e o legado
  // entra pelo store interno do teste de integração abaixo.
  assert.equal((await handler(req('/bifurcation/delete-legacy', guest,
    { date: '2026-12-27', confirm: '2026-12-27' }))).status, 403);
  assert.equal((await handler(req('/bifurcation/delete-legacy', owner,
    { date: '2026-12-27', confirm: 'errado' }))).status, 400);
  assert.equal((await handler(req('/bifurcation', owner, minimalSet('2026-12-27')))).status, 201);
  assert.equal((await handler(req('/bifurcation/delete-legacy', owner,
    { date: '2026-12-27', confirm: '2026-12-27' }))).status, 409,
    'conjunto novo de 3 nunca apaga por aqui');
  const store = memoryStore();
  await store.setNew('bifurcations/2026-12-27.json', legacy);
  const h2 = createHandler({ store, env });
  const o2 = await login(h2, 1);
  const del = await (await h2(req('/bifurcation/delete-legacy', o2,
    { date: '2026-12-27', confirm: '2026-12-27' }))).json();
  assert.equal(del.deleted, true); assert.equal(del.items, 5);
  assert.equal(await store.get('bifurcations/2026-12-27.json'), null);
  // Depois de apagar o legado, as 3 novas distintas entram.
  assert.equal((await h2(req('/bifurcation', o2, minimalSet('2026-12-27')))).status, 201);
});

test('18: A/B visualmente iguais são descartados mesmo com JSON diferente', async () => {
  const frames = dx => [0, 60, 120, 180].map(tick => ({ tick,
    ball: [tick / 2 + dx, 0], players: [['r2', 'red', 'VL', tick / 3 + dx, 0]] }));
  const sim = dx => ({ branches: {
    A: { representative: { outcome: 'tempo_esgotado', endTick: 480, frames: frames(0) } },
    B: { representative: { outcome: 'tempo_esgotado', endTick: 480, frames: frames(dx) } } } });
  assert.equal(branchesAreDistinct(sim(0), 'r2'), false, 'idênticos fora');
  assert.equal(branchesAreDistinct(sim(5), 'r2'), false, 'diferença mínima invisível fora');
  assert.equal(branchesAreDistinct(sim(120), 'r2'), true, 'divergência visível passa');
  // API recusa conjunto com A/B visualmente iguais.
  const store = memoryStore(); const handler = createHandler({ store, env });
  const owner = await login(handler, 1);
  const bad = minimalSet('2026-12-30');
  for (const item of bad.items)
    item.simulation.branches.B.representative.frames =
      structuredClone(item.simulation.branches.A.representative.frames);
  const r = await handler(req('/bifurcation', owner, bad));
  assert.equal(r.status, 400);
  assert.match((await r.json()).error, /divergir visualmente/);
});

test('20: adm substitui conjunto do dia por 3 novas; velho arquivado, voto trava troca', async () => {
  const store = memoryStore(); const handler = createHandler({ store, env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  assert.equal((await handler(req('/bifurcation', owner, minimalSet('2026-12-27')))).status, 201);
  // Só adm, confirmação = data, checkOnly informa sem trocar.
  const fresh = () => { const s = minimalSet('2026-12-27');
    s.items.forEach((i, n) => { i.playId = 'play-novo-' + (n + 1); i.candidateId = 'cand-novo-' + (n + 1); });
    return s; };
  assert.equal((await handler(req('/bifurcation/replace-set', guest,
    { date: '2026-12-27', confirm: '2026-12-27', set: fresh() }))).status, 403);
  assert.equal((await handler(req('/bifurcation/replace-set', owner,
    { date: '2026-12-27', confirm: 'errado', set: fresh() }))).status, 400);
  const check = await (await handler(req('/bifurcation/replace-set', owner,
    { date: '2026-12-27', confirm: '2026-12-27', checkOnly: true }))).json();
  assert.equal(check.canReplace, true); assert.equal(check.votes, 0);
  assert.deepEqual(check.playIds, ['play-2026-12-27-1', 'play-2026-12-27-2', 'play-2026-12-27-3']);
  // Repetir experiência do conjunto trocado: recusado, velho continua.
  const repeat = fresh(); repeat.items[0].playId = 'play-2026-12-27-1';
  assert.equal((await handler(req('/bifurcation/replace-set', owner,
    { date: '2026-12-27', confirm: '2026-12-27', set: repeat }))).status, 400);
  // A/B visualmente iguais no conjunto novo: recusado.
  const equal = fresh();
  equal.items[0].simulation.branches.B.representative.frames =
    structuredClone(equal.items[0].simulation.branches.A.representative.frames);
  assert.equal((await handler(req('/bifurcation/replace-set', owner,
    { date: '2026-12-27', confirm: '2026-12-27', set: equal }))).status, 400);
  assert.equal((await store.get('bifurcations/2026-12-27.json')).items[0].playId,
    'play-2026-12-27-1', 'recusa não mexe no conjunto atual');
  // Troca válida: 3 novas no ar, velho arquivado (nunca apagado).
  const done = await (await handler(req('/bifurcation/replace-set', owner,
    { date: '2026-12-27', confirm: '2026-12-27', set: fresh() }))).json();
  assert.equal(done.replaced, true);
  assert.deepEqual(done.playIds, ['play-novo-1', 'play-novo-2', 'play-novo-3']);
  const archived = await store.get(done.archiveKey);
  assert.equal(archived.set.items[0].playId, 'play-2026-12-27-1');
  const now = await (await handler(req('/bifurcation?date=2026-12-27', owner))).json();
  assert.deepEqual(now.items.map(i => i.playId), done.playIds);
  assert.equal(now.items[0].myVote, null, 'sem spoiler no conjunto novo');
  // Com voto confirmado no dia, nova troca é recusada.
  assert.equal((await handler(req('/bifurcation/votes', owner,
    { date: '2026-12-27', itemId: now.items[0].itemId, choice: 'A' }))).status, 201);
  const check2 = await (await handler(req('/bifurcation/replace-set', owner,
    { date: '2026-12-27', confirm: '2026-12-27', checkOnly: true }))).json();
  assert.equal(check2.canReplace, false); assert.equal(check2.votes, 1);
  const again = fresh();
  again.items.forEach((i, n) => { i.playId = 'play-outro-' + (n + 1); i.candidateId = 'cand-outro-' + (n + 1); });
  assert.equal((await handler(req('/bifurcation/replace-set', owner,
    { date: '2026-12-27', confirm: '2026-12-27', set: again }))).status, 409);
  // Script de regeneração existe e gera antes de trocar.
  const script = fs.readFileSync(new URL('../../scripts/thor-bifurcation-regenerate.mjs',
    import.meta.url), 'utf8');
  assert.match(script, /checkOnly: true/);
  assert.match(script, /--no-publish/);
  assert.match(script, /--include-own-date-history/);
  assert.ok(script.indexOf('generate-thor-bifurcations') <
    script.indexOf("api('/bifurcation/replace-set', { date, confirm, set })"),
    'gera primeiro, troca depois');
});

test('privacidade: convidado nunca vê voto/opinião do adm, nem depois de votar; adm vê convidado', async () => {
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const owner = await login(handler, 1), guest = await login(handler, 2);
  const set = minimalSet('2026-12-28');
  await store.setNew('bifurcations/2026-12-28.json', set);
  // Adm vota primeiro com comentário; convidado vota depois no mesmo item.
  assert.equal((await handler(req('/bifurcation/votes', owner,
    { date: '2026-12-28', itemId: set.items[0].itemId, choice: 'A',
      comment: 'segredo do adm VL vermelho' }))).status, 201);
  assert.equal((await handler(req('/bifurcation/votes', guest,
    { date: '2026-12-28', itemId: set.items[0].itemId, choice: 'B',
      comment: 'opiniao do kun' }))).status, 201);
  // Métricas do convidado: sem adm em concordância/divergência/pendentes/contagens.
  const gm = await (await handler(req('/bifurcation/metrics', guest))).json();
  assert.equal(gm.concordance.pairs, 0, 'sem par com o adm');
  assert.equal(gm.divergence.length, 0);
  assert.deepEqual(Object.keys(gm.pending), ['avaliador-2']);
  assert.ok(!gm.activeReviewers.includes('avaliador-1'));
  assert.equal(gm.trainingVotes, 1, 'só voto visível (o próprio)');
  assert.ok(!JSON.stringify(gm).includes('segredo do adm'));
  // Adm, já votado no item, vê o convidado nas métricas e no adm.
  const om = await (await handler(req('/bifurcation/metrics', owner))).json();
  assert.equal(om.concordance.pairs, 1);
  const admin = await (await handler(req('/admin/reviews', owner))).json();
  assert.equal(admin.bifurcationVotes.length, 1);
  assert.equal(admin.bifurcationVotes[0].comment, 'opiniao do kun');
  // Candidatos de aprendizado: só adm.
  assert.equal((await handler(req('/bifurcation/candidates', guest))).status, 403);
});

test('curados ingest-rar furam a fila da bifurcação nas 3 categorias', () => {
  const curatedRows = Array.from({ length: 10 }, (_, i) =>
    ({ ...memoryRow(100 + i), source: 'ingest-rar' }));
  const mixedAudit = auditMemory([...rows, ...curatedRows]);
  const candidates = bifurcationCandidates(mixedAudit.experiences);
  const selection = selectDailyBifurcations(candidates, '2026-12-28');
  assert.equal(selection.ok, true);
  assert.ok(selection.items.every(i => i.provenance.curated === true),
    'dúvida e sorteada saem da coleção curada primeiro');
  assert.equal(selection.items.find(i => i.selectionMode === 'sorteada').trainingEligible, false);
  const collector = createBifurcationCandidateCollector({ date: '2026-12-28' });
  for (const e of mixedAudit.experiences) collector.addExperience(e);
  const pool = collector.finish();
  assert.ok(pool.candidates.some(c => c.randomPool && c.provenance.curated === true));
});


test('porquê narrativa normal profunda e eventos medidos', () => {
  const set = dailySet();
  for (const item of set.items) {
    const ex = bifurcationChoiceExplanation(item);
    assert.ok(ex, 'explicação do estado guardado');
    assert.ok((ex.summary.match(/\./g) || []).length >= 3, 'narrativa com contexto'); assert.match(ex.summary, /melhor opção/);
    assert.doesNotMatch(ex.summary, /passos|% do campo|un\.|destino|medidas|linha de [AB]/, 'fala normal do lance');
    assert.ok(ex.summary.length > 120 && ex.summary.length < 700, 'narrativa profunda sem textão: ' + ex.summary);
    assert.doesNotMatch(ex.summary, /ataca o espaço livre e dá opção|linha de passe tá mais livre/);
    for (const branch of ['A', 'B']) {
      const m = ex.metrics[branch];
      assert.ok(m.components.length >= 3, 'componentes da nota');
      const sum = m.components.reduce((a, c) => a + c.contribution, 0);
      assert.ok(Math.abs(sum - m.score) < 0.01, 'componentes somam a nota');
      assert.ok(Number.isFinite(m.laneClearance) && Number.isFinite(m.pressureDistance));
      const ev = item.simulation.branches[branch].eventStats;
      assert.ok(ev, 'eventos medidos nas repetições');
      assert.ok(ev.recoveredPossessionCount <= item.simulation.repetitions);
      assert.ok(ev.passCompletedFocalTeam + ev.passInterceptedFocalTeam <= ev.passAttemptsFocalTeam);
      assert.ok(ev.focalPossessionShareMean >= 0 && ev.focalPossessionShareMean <= 1);
    }
    assert.ok(Math.abs(ex.probabilityA - 1 / (1 + Math.exp(-ex.scoreDiff))) < 0.002);
    assert.ok(ex.doubt >= 0 && ex.doubt <= 1);
  }
});

test('mecânicas: extra 200 percepção, parede/trave detectados, fake/OS não observáveis', async () => {
  const { EXTRAPOLATION_TYPICAL_MS, extrapolationTicks, perceivedState,
    detectMechanicsSignals, mechanicsSpeech, mechanicsKnowledge } =
    await import('../bifurcation/mechanics.mjs');
  assert.equal(EXTRAPOLATION_TYPICAL_MS, 200);
  assert.equal(extrapolationTicks(), 12);
  // Percepção prevê rebote na parede sem tocar o estado autoritativo.
  const state = { ball: { x: 0, y: 228, vx: 0, vy: 4 },
    players: [{ id: 'r1', team: 'red', x: 0, y: 200, vx: 1, vy: 0 }] };
  const seen = perceivedState(state, 200);
  assert.ok(seen.ball.y < 234 && seen.ball.vy < 0, 'previsão rebate na parede');
  assert.equal(state.ball.y, 228, 'estado real intacto');
  assert.ok(seen.players[0].x > 0, 'jogador previsto à frente');
  // Amostras sintéticas: bola bate na parede e volta pro mesmo jogador.
  const samples = [];
  for (let f = 0; f <= 20; f++) {
    const y = f <= 10 ? 180 + f * 5.4 : 234 - (f - 10) * 4;
    samples.push({ frame: f * 3, ball: { x: 100, y },
      carrierId: f < 8 || f > 14 ? 'r1' : null,
      players: [
        { id: 'r1', team: 'red', x: 100, y: 205 },
        { id: 'b1', team: 'blue', x: 300, y: 0 }] });
  }
  const signals = detectMechanicsSignals(samples);
  assert.ok(signals.wallBounces.length >= 1, 'rebote na parede detectado');
  assert.ok(signals.wallDribbleCandidates.length >= 1, 'drible na parede candidato');
  assert.equal(signals.fakeShot.confirmed, false);
  assert.equal(signals.fakeShot.status, 'nao_observavel_no_replay');
  assert.equal(signals.osClient.observableInReplay, false);
  assert.equal(signals.extrapolation.observableInReplay, false);
  assert.match(mechanicsSpeech(signals), /parede/);
  const knowledge = mechanicsKnowledge();
  assert.match(knowledge.extrapolation.meaning, /200/);
  assert.match(knowledge.fakeShot.replay, /Não confirmável/);
  assert.match(knowledge.osClient.replay, /Não observável/);
  // Simulação declara percepção extra 200 sem mudar a física.
  const set = dailySet();
  for (const item of set.items) {
    assert.equal(item.simulation.perception.extrapolationMs, 200);
    assert.equal(item.simulation.perception.ticks, 12);
    assert.ok(item.mechanicsSignals, 'sinais anexados ao item');
    assert.equal(item.mechanicsSignals.fakeShot.confirmed, false);
  }
});

test('diário THOR fala normal e desafio celular otimizado', async () => {
  const fs2 = await import('node:fs');
  const core = fs2.readFileSync(new URL('../server/core.mjs', import.meta.url), 'utf8');
  assert.match(core, /Absorvi /, 'diário em fala normal');
  assert.match(core, /fake shot\/finta/, 'temas de mecânica nos comentários');
  assert.match(core, /não consigo ' \+\s*'confirmar pelo replay|confirmar pelo replay/);
  const modelos = fs2.readFileSync(new URL('../../public/hbr2-modelos.html', import.meta.url), 'utf8');
  assert.match(modelos, /Diário paginado \(5\/página\)/);
  const desafio = fs2.readFileSync(new URL('../../desafio-v24.html', import.meta.url), 'utf8');
  assert.match(desafio, /jojo-desafio-celular/);
  assert.match(desafio, /position:sticky;bottom:0/, 'ações fixas no dedão');
  assert.match(desafio, /safe-area-inset-bottom/);
  const pub = fs2.readFileSync(new URL('../../public/desafio-v13.html', import.meta.url), 'utf8');
  const robo = fs2.readFileSync(new URL('../../robo-replays/desafio-v13.html', import.meta.url), 'utf8');
  assert.equal(pub, desafio, 'cópias do desafio idênticas');
  assert.equal(robo, desafio, 'cópias do desafio idênticas');
});
