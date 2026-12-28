// Testes do desafio diário da memória do THOR (7 itens da missão).
// A fixture imita o SCHEMA de replay-features.jsonl só para testar o código;
// nenhum desafio real é gerado a partir dela nem publicado.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  parseReplayFeatures, auditMemory, extractExperiences, buildDailyChallenge,
  buildDailyReviewSet, createDailyReviewCollector
} from '../challenge/from-memory.mjs';
import { createHandler, memoryStore, challengeCalendar } from '../server/core.mjs';

function memoryRow(matchIndex) {
  const samples = [];
  for (let frame = 0; frame < 80; frame++) {
    let ball;
    if (frame <= 20) ball = [100, 0];
    else if (frame <= 24) ball = [100 + (frame - 20) * 10, 0];
    else if (frame <= 40) ball = [140, 0];
    else if (frame <= 46) ball = [140 + (frame - 40) * 35, 0];
    else ball = [350 + (frame - 46) * 13, 0];
    samples.push({
      frame: 1000 + frame, ball, carrierTeam: 'red',
      players: [
        { id: 'r1', team: 'red', x: frame < 40 ? 100 : 330, y: 0 },
        { id: 'r2', team: 'red', x: 140, y: 0 },
        { id: 'r3', team: 'red', x: 220, y: 90 },
        { id: 'b1', team: 'blue', x: 510, y: 0 },
        { id: 'b2', team: 'blue', x: 360, y: 70 },
        { id: 'b3', team: 'blue', x: 300, y: -80 }
      ]
    });
  }
  return {
    sourceReplayId: 'memoria-fixture-' + matchIndex, matchIndex,
    stadium: { name: 'Futsal x3 Bazinga HaxMaps' }, stateSamples: samples
  };
}
const rows = [memoryRow(0), memoryRow(1), memoryRow(2)];
const env = {
  THOR_REVIEW_PASSWORD_1: 'senha-dono-teste-123',
  THOR_REVIEW_PASSWORD_2: 'senha-convidado-teste-456',
  THOR_REVIEW_SESSION_SECRET: 'segredo-de-teste-com-mais-de-32-caracteres'
};
async function login(handler, slot, password) {
  const r = await handler(new Request('http://x/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot, password })
  }));
  assert.equal(r.status, 200);
  return (r.headers.get('set-cookie') || '').split(';')[0];
}
const req = (path, cookie, body) => new Request('http://x/api/thor-review' + path, {
  method: body ? 'POST' : 'GET',
  headers: { 'Content-Type': 'application/json', Cookie: cookie },
  body: body ? JSON.stringify(body) : undefined
});

test('1-3: desafio extraído de experiência da memória, origem rastreável, dados suficientes', () => {
  const audit = auditMemory(rows);
  assert.equal(audit.distinctMatches, 3);
  assert.ok(audit.eligibleExperiences >= 3);
  const result = buildDailyChallenge({ rows, date: '2026-12-28' });
  assert.equal(result.ok, true);
  assert.equal(result.challenge.provenance.source, 'replay-features.jsonl');
  assert.ok(result.challenge.provenance.sourceReplayId.startsWith('memoria-fixture-'));
  assert.equal(result.play.origin.kind, 'thor_memory');
  assert.equal(result.play.origin.sampleIndex, result.challenge.provenance.sampleIndex);
  assert.ok(result.play.samples.length >= 20);
  assert.ok(result.play.samples.every(s => s.ball && s.players.length >= 6));
  assert.equal(result.play.players.length, 6);
  assert.equal(result.play.frameStart, result.play.samples[0].frame);
  assert.equal(result.play.thor.rating, null); // sem interpretação inventada
  assert.equal(result.play.thor.status, 'unknown');
  assert.match(result.play.thor.unknownReason, /ainda não sabe/);
});

test('4: registros incompletos são rejeitados sem invenção', () => {
  const bad = [
    { matchIndex: 0, stateSamples: rows[0].stateSamples },              // sem origem
    { sourceReplayId: 'x', matchIndex: 0, stateSamples: [] },          // sem amostras
    { sourceReplayId: 'y', matchIndex: 0, stateSamples:                // sem jogadores
      rows[0].stateSamples.map(s => ({ ...s, players: [] })) },
    { sourceReplayId: 'z', matchIndex: 0, stateSamples:                // bola parada
      rows[0].stateSamples.map(s => ({ ...s, ball: [0, 0] })) }
  ];
  const { experiences, rejected } = extractExperiences(bad);
  assert.equal(experiences.length, 0);
  assert.ok(rejected.semOrigem >= 1 && rejected.semAmostras >= 1);
  const result = buildDailyChallenge({ rows: bad, date: '2026-12-28' });
  assert.equal(result.ok, false);
  assert.match(result.reason, /Nenhuma experiência elegível/);
  const parsed = parseReplayFeatures('{"a":1}\nlinha-quebrada\n');
  assert.equal(parsed.invalidLines, 1);
});

test('5-6: dias anteriores permanecem e nova geração não sobrescreve', async () => {
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const guest = await login(handler, '2', env.THOR_REVIEW_PASSWORD_2);
  const day1 = buildDailyChallenge({ rows, date: '2026-12-28' });
  const day2 = buildDailyChallenge({ rows, date: '2026-12-29', usedPlayIds: [day1.challenge.playId] });
  assert.notEqual(day1.challenge.playId, day2.challenge.playId);

  let r = await handler(req('/challenges', owner, { date: day1.date, play: day1.play }));
  assert.equal(r.status, 201);
  r = await handler(req('/challenges', owner, { date: day2.date, play: day2.play }));
  assert.equal(r.status, 201);
  // Regerar o mesmo dia com outra jogada não substitui o desafio original.
  r = await handler(req('/challenges', owner, { date: day1.date, play: day2.play }));
  assert.equal(r.status, 200);
  assert.equal((await r.json()).challenge.playId, day1.challenge.playId);
  // Convidado não gera desafio.
  r = await handler(req('/challenges', guest, { date: '2026-12-30', play: day1.play }));
  assert.equal(r.status, 403);

  // Avalia o dia 1: check verde só pra quem avaliou, +Info com a nota.
  const list1 = await (await handler(req('/challenges', owner))).json();
  assert.equal(list1.challenges.length, 2);
  const playKey = list1.challenges[0].playKey;
  r = await handler(req('/reviews', owner, {
    playKey, rating: 'boa', stars: 4, aspects: {}, playerRatings: [],
    comment: 'Passou pro companheiro livre.', expectedRevision: 0
  }));
  assert.equal(r.status, 201);
  const mine = await (await handler(req('/challenges', owner))).json();
  assert.equal(mine.challenges[0].evaluatedByMe, true);
  assert.equal(mine.challenges[0].notes[0].stars, 4);
  assert.equal(mine.challenges[1].evaluatedByMe, false);
  const theirs = await (await handler(req('/challenges', guest))).json();
  assert.equal(theirs.challenges[0].evaluatedByMe, false);
  assert.equal(theirs.challenges[0].notes.length, 0); // independência: sem nota do outro antes do voto
  const guestPlay = await (await handler(req('/plays/' + playKey, guest))).json();
  assert.equal(guestPlay.reviews.length, 0);
  assert.equal(guestPlay.play.thor.status, 'hidden'); // sem spoiler da opinião
  assert.equal(guestPlay.thorReveal, null);
  r = await handler(req('/reviews', guest, {
    playKey, rating: 'ruim', stars: 2, aspects: {}, playerRatings: [],
    comment: 'Discordo do jojos.', expectedRevision: 0 }));
  assert.equal(r.status, 201);
  const revealed = await r.json();
  assert.equal(revealed.thorReveal.status, 'unknown');
  assert.match(revealed.thorReveal.message, /ainda não sabe/);
  assert.equal(revealed.reviews.length, 1); // privacidade: convidado nunca vê o adm, nem depois de votar
  assert.ok(!JSON.stringify(revealed).includes('Passou pro companheiro'))
  const theirsAfter = await (await handler(req('/challenges', guest))).json();
  assert.equal(theirsAfter.challenges[0].notes.length, 1);
  assert.equal(theirsAfter.challenges[0].notes[0].reviewerId, 'avaliador-2');
  assert.equal(theirsAfter.challenges[0].evaluatedCount, 1);
  const guestReport = await (await handler(req('/report', guest))).json();
  assert.ok(!JSON.stringify(guestReport).includes('Passou pro companheiro'), 'relatório do convidado sem adm');
  const ownerAfter = await (await handler(req('/challenges', owner))).json();
  assert.equal(ownerAfter.challenges[0].notes.length, 2, 'adm vê convidado depois do próprio voto');
});

test('7: geração não altera memória, modelo ativo nem tactical-knowledge', async () => {
  const before = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const result = buildDailyChallenge({ rows, date: '2026-12-28' });
  assert.equal(result.challenge.trainingStarted, false);
  assert.equal(result.challenge.modelTouched, false);
  assert.equal(result.challenge.memoryMutated, false);
  await handler(req('/challenges', owner, { date: result.date, play: result.play }));
  const after = createHash('sha256').update(JSON.stringify(rows)).digest('hex');
  assert.equal(after, before);
  const keys = await store.list('');
  assert.ok(keys.length > 0);
  assert.ok(keys.every(k => k.startsWith('challenges/') || k.startsWith('plays/')),
    'só desafios/jogadas são gravados: ' + keys.join(','));
  assert.ok(!keys.some(k => /tactical-knowledge|active|model/.test(k)));
});

test('8: teste e oficial-18h no mesmo dia, distintos, sem sobrescrever', async () => {
  const store = memoryStore(); const handler = createHandler({ store, env });
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const teste = buildDailyChallenge({ rows, date:'2026-12-27', slot:'teste' });
  const oficial = buildDailyChallenge({ rows, date:'2026-12-27', slot:'oficial-18h', usedPlayIds:[teste.challenge.playId] });
  assert.equal(teste.challenge.label,'Desafio de teste #00');
  assert.equal(oficial.challenge.scheduledTime,'18:00');
  assert.notEqual(teste.challenge.playId, oficial.challenge.playId);
  let r=await handler(req('/challenges',owner,{date:teste.date,slot:'teste',play:teste.play})); assert.equal(r.status,201);
  r=await handler(req('/challenges',owner,{date:oficial.date,slot:'oficial-18h',play:oficial.play})); assert.equal(r.status,201);
  r=await handler(req('/challenges',owner,{date:teste.date,slot:'teste',play:oficial.play}));
  assert.equal((await r.json()).challenge.playId, teste.challenge.playId);
  const list=await (await handler(req('/challenges',owner))).json();
  assert.equal(list.challenges.length,2);
  assert.deepEqual(list.challenges.map(c=>c.slot).sort(),['oficial-18h','teste']);
});

test('9: calendário não expira, estados e pendente entre dias', () => {
  const day = (date, evaluatedByMe, evaluatedCount, generatedAt) =>
    Array.from({ length: 5 }, (_, i) => ({ date, slot: 'oficial-18h-' + (i + 1),
      playKey: date + '-' + i, evaluatedByMe, evaluatedCount, generatedAt }));
  const cal = challengeCalendar([
    ...day('2026-12-27', true, 1, '2026-12-27T21:00:00Z'),
    {date:'2026-12-29',slot:'oficial-18h-1',playKey:'b',evaluatedByMe:false,evaluatedCount:0,generatedAt:'2026-12-30T21:00:00Z'},
    ...day('2026-12-30', true, 2)
  ], '2026-12-30');
  assert.deepEqual(cal.map(d=>d.state), ['avaliado','pendente','disponivel','concluido']);
  assert.deepEqual(cal.map(d=>d.total), [5,0,1,5]);
  assert.equal(cal[0].check, true); assert.equal(cal[2].recovered, true);
});


// Fixture no formato REAL da VPS (schemaVersion 2): tick, carrier/carrierTeam
// numéricos do Haxball (1=vermelho, 2=azul), campo 620x270, shotSamples e
// referenceSequences. Bola lenta de propósito: sem mudança de carrier e sem
// evidência registrada, o contato brusco sozinho não acharia decisão aqui.
function realFormatRow(matchIndex) {
  const samples = [];
  for (let i = 0; i < 90; i++) {
    const redHasBall = i < 40;
    const loose = i >= 40 && i < 43;
    samples.push({
      tick: i * 3,
      ball: { x: -60 + i, y: 0 },
      carrierTeam: loose ? null : (redHasBall ? 1 : 2),
      carrier: loose ? null : (redHasBall ? 7 : 12),
      pressure: 40, support: 80, overload: 0, width: 120,
      players: [
        { id: 7, team: 1, x: -70 + i, y: 0 },
        { id: 8, team: 1, x: -140, y: 60 },
        { id: 9, team: 1, x: -260, y: 0 },
        { id: 12, team: 2, x: -50 + i, y: 10 },
        { id: 13, team: 2, x: 140, y: -60 },
        { id: 14, team: 2, x: 260, y: 0 }
      ]
    });
  }
  return {
    schemaVersion: 2,
    sourceReplayId: 'memoria-real-fixture-' + matchIndex, matchIndex,
    stadium: { name: 'Futsal x3  by Bazinga from HaxMaps', width: 620, height: 270 },
    rosterSize: { red: 3, blue: 3 }, durationTicks: 10799, score: [1, 5],
    eventTotals: { kicks: 134, passes: 34, shots: 14, goals: 6 },
    tacticalMetrics: { sampledStates: 90 },
    referenceSequences: [{ type: 'pass', startTick: 30, team: 1, playerId: 7 }],
    shotSamples: [{ tick: 180, team: 2, playerId: 12 }],
    stateSamples: samples
  };
}

test('10: formato real da VPS gera decisão por carrier, shotSamples e referenceSequences', () => {
  const realRows = [realFormatRow(0)];
  const audit = auditMemory(realRows);
  assert.equal(audit.rejected.semDecisao, 0);
  assert.ok(audit.eligibleExperiences >= 3, 'elegíveis: ' + audit.eligibleExperiences);
  assert.ok(audit.decisionSources.carrierRelease >= 1, JSON.stringify(audit.decisionSources));
  assert.ok(audit.decisionSources.shotSamples >= 1);
  assert.ok(audit.decisionSources.referenceSequences >= 1);
  assert.equal(audit.format.samplesWithSixPlayers, 90);
  assert.ok(audit.format.samplesWithCarrier > 0);

  const { experiences } = extractExperiences(realRows);
  const bySource = source => experiences.find(e => e.provenance.decisionSource === source);
  // Mudança de carrier: quem soltou foi o vermelho id 7 (team 1 = red).
  const release = bySource('carrierRelease');
  assert.equal(release.provenance.actorTeam, 'red');
  assert.equal(release.provenance.actorId, '7');
  assert.equal(release.provenance.tick, 39 * 3);
  // shotSamples: finalização do azul id 12 (team 2 = blue) no tick registrado.
  const shot = bySource('shotSamples');
  assert.equal(shot.kind, 'shot');
  assert.equal(shot.provenance.actorTeam, 'blue');
  assert.equal(shot.provenance.tick, 180);
  // Janela usa tick como frame e equipes já traduzidas, 3 contra 3.
  assert.equal(shot.play.samples[0].frame, shot.play.frameStart);
  assert.ok(shot.play.samples.every(s => s.players.length === 6));
  assert.equal(shot.play.players.filter(p => p.team === 'red').length, 3);
  assert.equal(shot.play.players.filter(p => p.team === 'blue').length, 3);
  assert.ok(shot.play.samples.every(s => [null, 'red', 'blue'].includes(s.carrierTeam)));

  // Só mudança de posse (sem carrier) também é decisão real.
  const possessionOnly = realFormatRow(1);
  possessionOnly.shotSamples = [];
  possessionOnly.referenceSequences = [];
  possessionOnly.stateSamples = possessionOnly.stateSamples.map(s => ({ ...s, carrier: null }));
  const possessionAudit = auditMemory([possessionOnly]);
  assert.ok(possessionAudit.eligibleExperiences >= 1);
  assert.ok(possessionAudit.decisionSources.possessionChange >= 1);

  // Desafio de teste e oficial distintos a partir do formato real.
  const teste = buildDailyChallenge({ rows: realRows, date: '2026-12-27', slot: 'teste' });
  const oficial = buildDailyChallenge({ rows: realRows, date: '2026-12-27', slot: 'oficial-18h',
    usedPlayIds: [teste.challenge.playId] });
  assert.equal(teste.ok, true);
  assert.equal(oficial.ok, true);
  assert.notEqual(teste.challenge.playId, oficial.challenge.playId);
});

test('11: jogadores por função GK/VL/PV e foco secundário prioriza sem treinar', async () => {
  const { experiences } = extractExperiences(rows);
  const play = experiences[0].play;
  const labels = play.players.map(p => p.label).sort();
  assert.deepEqual(labels, ['GK azul', 'GK vermelho', 'PV azul', 'PV vermelho', 'VL azul', 'VL vermelho']);
  assert.ok(play.samples.every(s => s.players.every(p => ['GK', 'VL', 'PV'].includes(p.role))));
  assert.ok(!JSON.stringify(play.players).includes('slot-'));
  // Foco padrão defesa/GK: desafio sai de lance do GK quando existe.
  const gk = buildDailyChallenge({ rows, date: '2026-12-28' });
  assert.equal(gk.challenge.secondaryFocus, 'defesa-posicionamento-gk');
  assert.equal(gk.challenge.primaryFocus, 'chute-passe-fisica-bola');
  assert.equal(gk.challenge.trainingStarted, false);
  // Foco configurável persiste na API; só owner muda; guest lê.
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const guest = await login(handler, '2', env.THOR_REVIEW_PASSWORD_2);
  let r = await handler(new Request('http://x/api/thor-review/focus', { headers: { Cookie: guest } }));
  assert.equal((await r.json()).secondaryFocus, 'defesa-posicionamento-gk');
  r = await handler(new Request('http://x/api/thor-review/focus', { method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: guest },
    body: JSON.stringify({ secondaryFocus: 'cobertura-vl' }) }));
  assert.equal(r.status, 403);
  r = await handler(new Request('http://x/api/thor-review/focus', { method: 'PUT',
    headers: { 'Content-Type': 'application/json', Cookie: owner },
    body: JSON.stringify({ secondaryFocus: 'cobertura-vl' }) }));
  assert.equal(r.status, 200);
  r = await handler(new Request('http://x/api/thor-review/focus', { headers: { Cookie: guest } }));
  const saved = await r.json();
  assert.equal(saved.secondaryFocus, 'cobertura-vl');
  assert.equal(saved.trainingStarted, false);
  assert.equal(saved.modelTouched, false);
});


test('11: avaliação humana gera 5 lances/dia e opinião conhecida só revela pós-voto', async () => {
  const { buildDailyReviewSet } = await import('../challenge/from-memory.mjs');
  const set = buildDailyReviewSet({ rows: [0,1,2,3,4,5].map(memoryRow), date: '2026-12-28' });
  assert.equal(set.ok, true);
  assert.equal(set.items.length, 5);
  assert.equal(new Set(set.items.map(i => i.play.playId)).size, 5);
  assert.deepEqual(set.items.map(i => i.slot),
    ['oficial-18h-1','oficial-18h-2','oficial-18h-3','oficial-18h-4','oficial-18h-5']);
  const handler = createHandler({ store: memoryStore(), env });
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const guest = await login(handler, '2', env.THOR_REVIEW_PASSWORD_2);
  const play = structuredClone(set.items[0].play);
  play.thor = { status: 'known', rating: 'ruim', bestOption: 'Passar pro VL vermelho',
    reason: 'O chute foi precipitado com companheiro livre.', summary: 'Ruim.' };
  let r = await handler(req('/challenges', owner,
    { date: '2026-12-28', slot: 'oficial-18h-1', play }));
  assert.equal(r.status, 201);
  const playKey = (await r.json()).challenge.playKey;
  const before = await (await handler(req('/plays/' + playKey, guest))).json();
  assert.equal(before.play.thor.status, 'hidden');
  assert.equal(before.play.thor.rating, null);
  r = await handler(req('/reviews', guest, { playKey, rating: 'boa', stars: 4,
    aspects: {}, playerRatings: [], comment: 'Achei boa.', expectedRevision: 0 }));
  const body = await r.json();
  assert.equal(body.thorReveal.status, 'known');
  assert.equal(body.thorReveal.rating, 'ruim');
  assert.equal(body.thorReveal.bestOption, 'Passar pro VL vermelho');
  assert.match(body.thorReveal.reason, /precipitado/);
});

test('legado oficial-18h + 1..5 não vira 6/5 nem duplica lance 1', async () => {
  const { dedupeDailyChallenges } = await import('../server/core.mjs');
  const day = [{ date:'2026-12-27', slot:'oficial-18h', playKey:'legado' },
    ...[1,2,3,4,5].map(i => ({ date:'2026-12-27', slot:'oficial-18h-'+i, playKey:'k'+i }))];
  assert.deepEqual(dedupeDailyChallenges(day).map(c=>c.slot),
    ['oficial-18h-1','oficial-18h-2','oficial-18h-3','oficial-18h-4','oficial-18h-5']);
  const cal = challengeCalendar(day, '2026-12-27');
  assert.equal(cal[0].total, 5); assert.equal(cal[0].expected, 5);
  // dia só legado continua 1/5
  assert.equal(challengeCalendar([day[0]], '2026-12-27')[0].total, 1);
});

test('calendário agrupado por dia nas duas páginas: paginação máx. 5 dias, clicar dia começa, check pronto, espaço/setas', async () => {
  const fs = await import('node:fs');
  for (const file of ['public/hbr2-avaliacao.html', 'public/hbr2-bifurcacao.html']) {
    const page = fs.readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
    assert.match(page, /const DAYS_PER_PAGE=5/, file);
    assert.match(page, /slice\(calendarPage\*DAYS_PER_PAGE,calendarPage\*DAYS_PER_PAGE\+DAYS_PER_PAGE\)/, file + ' pagina 5 dias');
    assert.match(page, /máx\. '\+DAYS_PER_PAGE\+' dias por página/, file);
    assert.match(page, /data-day=/, file + ' dia clicável');
    assert.match(page, /✓ Pronto/, file + ' check pronto');
    assert.match(page, /e\.code==='Space'/, file + ' espaço play/pause');
    assert.match(page, /ArrowRight/, file + ' setas');
    assert.match(page, /ArrowLeft/, file + ' setas');
    assert.match(page, /id="calendarToggle"[^>]*aria-controls="dayBlockBody"/, file + ' setinha minimizar dias');
    assert.match(page, /id="dayBlockBody"/, file + ' corpo do bloco do dia');
    assert.match(page, /Minimizar dias/, file + ' minimizar');
    assert.match(page, /Expandir dias/, file + ' expandir');
    assert.match(page, /localStorage\.setItem\(KEY,c\?'1':'0'\)/, file + ' estado salvo');
    assert.match(page, /aria-expanded/, file + ' aria-expanded');
  }
  const avaliacao = fs.readFileSync(new URL('../../public/hbr2-avaliacao.html', import.meta.url), 'utf8');
  assert.match(avaliacao, /async function openDay\(date\)/, 'clicar dia começa os lances');
  assert.match(avaliacao, /dayChallenges\(date\)/, 'lances agrupados do dia');
  assert.match(avaliacao, /find\(c=>!c\.evaluatedByMe\)/, 'começa no primeiro não avaliado');
  const bifurcacao = fs.readFileSync(new URL('../../public/hbr2-bifurcacao.html', import.meta.url), 'utf8');
  assert.doesNotMatch(bifurcacao, /dateSelect/, 'sem select de dia solto');
  assert.match(bifurcacao, /find\(item=>!item\.myVote\)/, 'começa na primeira não votada');
});

test('avaliação nunca repete lance vizinho da mesma partida, nem no dia nem vs dias anteriores', async () => {
  const { selectDailyExperiences, isNearDuplicateExperience } =
    await import('../challenge/from-memory.mjs');
  const exp = (id, match, sample) => ({ playId: id, kind: 'pass',
    provenance: { matchKey: match, sampleIndex: sample, actorRole: 'GK' } });
  // 10 experiências vizinhas da mesma partida + 5 de partidas distintas
  const pool = [...Array(10)].map((_, i) => exp('viz' + i, 'm1', 1000 + i * 10))
    .concat([...Array(5)].map((_, i) => exp('ok' + i, 'm' + (i + 2), 500)));
  const picked = selectDailyExperiences(pool, '2026-12-28', [], 'nenhum', 5, 1);
  assert.equal(picked.length, 5);
  for (let i = 0; i < picked.length; i++)
    for (let j = i + 1; j < picked.length; j++)
      assert.equal(isNearDuplicateExperience(picked[i], picked[j]), false,
        'vizinhos no mesmo dia: ' + picked[i].playId + ' x ' + picked[j].playId);
  // vizinho de lance já usado em dia anterior também fica fora
  const used = [exp('usado', 'm2', 510)];
  const picked2 = selectDailyExperiences(pool, '2026-12-29', ['usado'], 'nenhum', 5, 1, used);
  assert.ok(!picked2.some(p => isNearDuplicateExperience(p, used[0])));
});

test('botão chamativo Como funciona ao lado do play nas duas páginas + título bifurcação', async () => {
  const fs = await import('node:fs');
  for (const file of ['public/hbr2-avaliacao.html', 'public/hbr2-bifurcacao.html']) {
    const page = fs.readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
    assert.match(page, /id="howBtn" class="how-btn"[^>]*>❓ Como funciona/, file);
    assert.match(page, /Sem spoiler/, file);
    assert.match(page, /\$\('howBtn'\)\.onclick/, file);
  }
  const bif = fs.readFileSync(new URL('../../public/hbr2-bifurcacao.html', import.meta.url), 'utf8');
  assert.match(bif, /Escolha a melhor opção do lance: A ou B\?/);
});

test('Resumo do THOR: botão nas duas páginas, tuas respostas × opinião dele, sem spoiler/privacidade', async () => {
  const fs = await import('node:fs');
  for (const file of ['public/hbr2-avaliacao.html', 'public/hbr2-bifurcacao.html']) {
    const page = fs.readFileSync(new URL('../../' + file, import.meta.url), 'utf8');
    assert.match(page, /id="thorSummaryBtn"[^>]*>📋 Resumo do THOR/, file + ' botão fácil de achar');
    assert.match(page, /id="thorSummaryModal"/, file + ' modal do resumo');
    assert.match(page, /tuas respostas × opinião dele/, file);
    assert.match(page, /function openThorSummary\(\)/, file);
    assert.match(page, /function syncThorSummaryBtn\(\)/, file);
    assert.match(page, /concordaram/, file + ' badge concordância');
    assert.match(page, /divergiram/, file + ' badge divergência');
    assert.match(page, /Escondido até/, file + ' pendente sem spoiler');
    assert.match(page, /id="avaliarBtn"/, file + ' Avaliar mantido');
  }
  const bif = fs.readFileSync(new URL('../../public/hbr2-bifurcacao.html', import.meta.url), 'utf8');
  assert.match(bif, /summaryModal'\)\.hidden=true;openThorSummary\(\)/, 'confirmar abre o Resumo do THOR direto');
  const av = fs.readFileSync(new URL('../../public/hbr2-avaliacao.html', import.meta.url), 'utf8');
  assert.match(av, /pronto ✓<\/span>';openThorSummary\(\)/, 'dia completo abre o Resumo do THOR direto');
  // Sem enrolação: explicação simples primeiro, matemática recolhível, sem repetir melhor opção.
  assert.match(av, /Detalhe matemático/, 'detalhe recolhível na avaliação');
  for (const page of [bif, av]) {
    assert.doesNotMatch(page, /Melhor opção pelo controlador heurístico/, 'sem repetição enrolada');
  }
  assert.doesNotMatch(bif, /KIND_WHY|ataca o espaço livre e dá opção|linha de passe tá mais livre/, 'sem tautologia por tipo');
  assert.match(bif, /explanation\?\.summary/, 'porquê específico do lance');
  assert.match(bif, /Nota do THOR: A /, 'nota A');
  assert.match(bif, /\/2000/, 'nota /2000');
  assert.match(bif, /Estatísticas completas A × B/, 'tabela completa A/B');
  for (const label of ['Espaço de quem recebe','Quebra de linha','Contra-ataque','Passe cortado do time','Recuperou a posse','Gol do time','Tempo com a posse','Avanço máximo da bola','Diferença A − B'])
    assert.match(bif, new RegExp(label), 'estatística na tabela: ' + label);
  assert.doesNotMatch(bif, /Escala grossa|2000 é o teto|1000 é neutro|Leitura grossa|FÓRMULA ANTIGA|Onde cada um começa|faixa provável|un\.|IC95%|entropia/, 'sem explicar nota nem repetir detalhe');

  // API: myReview é só meu; thor escondido antes do voto, revelado depois.
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const guest = await login(handler, '2', env.THOR_REVIEW_PASSWORD_2);
  const day = buildDailyChallenge({ rows, date: '2026-12-28' });
  await handler(req('/challenges', owner, { date: day.date, play: day.play }));
  let list = await (await handler(req('/challenges', owner))).json();
  assert.equal(list.challenges[0].myReview, null);
  assert.equal(list.challenges[0].thor.status, 'hidden', 'sem spoiler antes de responder');
  const playKey = list.challenges[0].playKey;
  await handler(req('/reviews', owner, {
    playKey, rating: 'boa', stars: 4, aspects: { passes: 'boa' },
    playerRatings: [], comment: 'Resposta secreta do jojos.', expectedRevision: 0 }));
  list = await (await handler(req('/challenges', owner))).json();
  assert.equal(list.challenges[0].myReview.rating, 'boa');
  assert.equal(list.challenges[0].myReview.stars, 4);
  assert.equal(list.challenges[0].myReview.aspects.passes, 'boa');
  assert.equal(list.challenges[0].thor.status, 'unknown', 'depois do voto revela (ainda não sabe, sem inventar)');
  const guestList = await (await handler(req('/challenges', guest))).json();
  assert.equal(guestList.challenges[0].myReview, null);
  assert.equal(guestList.challenges[0].thor.status, 'hidden');
  assert.ok(!JSON.stringify(guestList).includes('Resposta secreta do jojos'),
    'kun nunca vê resposta/opinião do jojos no resumo');
});

test('sessão expirada: login na página, timeout e rota sem .html protegida', async () => {
  const { readFile } = await import('node:fs/promises');
  for (const f of ['public/hbr2-avaliacao.html', 'public/hbr2-bifurcacao.html']) {
    const s = await readFile(new URL('../../' + f, import.meta.url), 'utf8');
    assert.match(s, /showLogin/); assert.match(s, /Sessão expirada/);
    assert.match(s, /AbortSignal\.timeout\(10000\)/);
  }
  const edge = await readFile(new URL('../../netlify/edge-functions/thor-review-auth.js', import.meta.url), 'utf8');
  assert.match(edge, /'\/hbr2-bifurcacao'/); assert.match(edge, /'\/hbr2-avaliacao'/);
});

test('voltar ao lance avaliado restaura tudo salvo; próximo limpa tudo', async () => {
  const fs = await import('node:fs');
  const page = fs.readFileSync(new URL('../../public/hbr2-avaliacao.html', import.meta.url), 'utf8');
  // selectPlay sempre passa pela limpeza/restauração completa do formulário.
  assert.match(page, /function applySavedReview\(mine\)/);
  assert.match(page, /applySavedReview\(mine\); \/\/ sem salvo: limpa tudo; com salvo: restaura tudo/);
  assert.match(page, /rating=mine\?\.rating\|\|null/, 'jogada limpa/restaura');
  assert.match(page, /playStars=mine\?\.stars\|\|0/, 'nota limpa/restaura');
  assert.match(page, /aspectState=\{\.\.\.\(mine\?\.aspects\|\|\{\}\)\}/, 'aspectos limpam/restauram');
  assert.match(page, /\$\('comment'\)\.value=mine\?\.comment\|\|''/, 'texto limpa/restaura');
  assert.match(page, /\$\('modalComment'\)\.value=mine\?\.comment\|\|''/, 'texto do popout idem');
  assert.match(page, /savedPlayers=new Map\(\(mine\?\.playerRatings\|\|\[\]\)/, 'jogadores restauram do salvo');
  assert.match(page, /playerState\[p\.playerKey\]=\{rating:saved\?\.rating\|\|null,stars:saved\?\.stars\|\|0\}/,
    'jogador sem salvo zera, com salvo volta como estava');
  assert.match(page, /aria-pressed',String\(playerState\[p\.playerKey\]\.rating===v\)/,
    'botão do jogador já nasce marcado no salvo');
  assert.match(page, /Avaliação salva carregada/, 'avisa que carregou o salvo');

  // API: detalhe do lance devolve a revisão completa do próprio avaliador
  // (é dela que a página restaura); convidado não vê a do adm.
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const guest = await login(handler, '2', env.THOR_REVIEW_PASSWORD_2);
  const day = buildDailyChallenge({ rows, date: '2026-12-28' });
  await handler(req('/challenges', owner, { date: day.date, play: day.play }));
  const list = await (await handler(req('/challenges', owner))).json();
  const playKey = list.challenges[0].playKey;
  const detail0 = await (await handler(req('/plays/' + playKey, guest))).json();
  const playerKey = detail0.play.players[0].playerKey;
  await handler(req('/reviews', guest, {
    playKey, rating: 'mais_ou_menos', stars: 3, aspects: { passes: 'ruim' },
    playerRatings: [{ playerKey, rating: 'bom', stars: 4 }],
    comment: 'Texto do kun pra restaurar.', expectedRevision: 0 }));
  const detail = await (await handler(req('/plays/' + playKey, guest))).json();
  const mine = detail.reviews.filter(r => r.reviewerId === 'avaliador-2').at(-1);
  assert.equal(mine.rating, 'mais_ou_menos');
  assert.equal(mine.stars, 3);
  assert.equal(mine.aspects.passes, 'ruim');
  assert.equal(mine.comment, 'Texto do kun pra restaurar.');
  assert.deepEqual(mine.playerRatings.map(p => [p.playerKey, p.rating, p.stars]),
    [[playerKey, 'bom', 4]]);
  const ownerDetail = await (await handler(req('/plays/' + playKey, owner))).json();
  assert.equal(ownerDetail.reviews.filter(r => r.reviewerId === 'avaliador-1').length, 0,
    'adm sem voto próprio: formulário dele abre limpo, sem herdar o do kun');
});

test('curados ingest-rar furam a fila da avaliação sem reciclar usado', () => {
  const curated = [10, 11, 12, 13, 14, 15].map(i =>
    ({ ...memoryRow(i), source: 'ingest-rar', ingestedAt: '2026-12-28T03:15:00.000Z' }));
  const mixed = [...rows, ...curated];
  const audit = auditMemory(mixed);
  assert.equal(audit.curated.records, 6);
  assert.ok(audit.curated.eligibleExperiences > 0);
  const set = buildDailyReviewSet({ rows: mixed, date: '2026-12-28' });
  assert.equal(set.ok, true);
  assert.equal(set.items.length, 5);
  assert.ok(set.items.every(i => i.challenge.provenance.curated === true &&
    i.challenge.priority === 'curated-ingest-first'), '5 lances curados primeiro');
  const collector = createDailyReviewCollector({ date: '2026-12-28', cap: 5 });
  for (const e of audit.experiences) collector.addExperience(e);
  const pool = collector.finish();
  assert.ok(pool.retainedCuratedExperiences > 0);
  assert.ok(pool.experiences[0].provenance.curated === true);
});

test('janela de uma jogada: teto 30s, desfecho encerra antes, sem obrigacao', () => {
  const longRow = (matchIndex, ballOf, shotTick) => {
    const samples = [];
    for (let i = 0; i < 400; i++) samples.push({
      tick: i * 10, ball: ballOf(i), carrierTeam: 1, carrier: 7,
      players: [
        { id: 7, team: 1, x: ballOf(i).x - 20, y: 0 }, { id: 8, team: 1, x: -140, y: 60 },
        { id: 9, team: 1, x: -260, y: 0 }, { id: 12, team: 2, x: 300, y: 10 },
        { id: 13, team: 2, x: 140, y: -60 }, { id: 14, team: 2, x: 500, y: 0 }] });
    return { schemaVersion: 2, sourceReplayId: 'longa-' + matchIndex, matchIndex,
      stadium: { name: 'Futsal x3 Bazinga', width: 620, height: 270 },
      rosterSize: { red: 3, blue: 3 }, shotSamples: [{ tick: shotTick, team: 1, playerId: 7 }],
      referenceSequences: [], stateSamples: samples };
  };
  // Posse longa sem desfecho: janela fecha no teto, nao passa de 30s.
  const capped = extractExperiences([longRow(0, i => ({ x: -400 + i * 2, y: 0 }), 2000)])
    .experiences.find(e => e.provenance.decisionSource === 'shotSamples');
  assert.ok(capped, 'experiencia do chute existe');
  assert.ok(capped.provenance.windowSeconds <= 30, 'teto 30s: ' + capped.provenance.windowSeconds);
  assert.ok(capped.provenance.windowSeconds > 10, 'nao e mais a janela fixa de 10s');
  assert.equal(capped.provenance.windowEndReason, 'teto_30s');
  assert.ok(capped.play.samples.length <= 201);
  assert.equal(capped.play.samples[capped.provenance.decisionSampleOffset].frame, 2000);
  // Gol resolve antes: janela termina no desfecho, sem usar os 30s.
  const goal = extractExperiences([longRow(1, i => ({ x: -100 + i * 3, y: 0 }), 1800)])
    .experiences.find(e => e.provenance.decisionSource === 'shotSamples');
  assert.equal(goal.provenance.windowEndReason, 'gol');
  assert.ok(goal.provenance.windowSeconds < 30, 'gol encerra antes: ' + goal.provenance.windowSeconds);
});

test('replace-day: troca os 5 sem voto, recusa com voto, arquiva velhos', async () => {
  const store = memoryStore(); const handler = createHandler({ store, env });
  const owner = await login(handler, '1', env.THOR_REVIEW_PASSWORD_1);
  const guest = await login(handler, '2', env.THOR_REVIEW_PASSWORD_2);
  const mkSet = base => buildDailyReviewSet({
    rows: [0, 1, 2, 3, 4, 5].map(i => memoryRow(base + i)), date: '2026-12-28' });
  const first = mkSet(20), second = mkSet(40), third = mkSet(60);
  assert.equal(first.items.length, 5); assert.equal(second.items.length, 5);
  for (const item of first.items) {
    const r = await handler(req('/challenges', owner,
      { date: '2026-12-28', slot: item.slot, play: item.play }));
    assert.equal(r.status, 201);
  }
  let r = await handler(req('/challenges/replace-day', owner,
    { date: '2026-12-28', confirm: '2026-12-28', checkOnly: true }));
  assert.equal((await r.json()).canReplace, true);
  r = await handler(req('/challenges/replace-day', guest,
    { date: '2026-12-28', confirm: '2026-12-28', checkOnly: true }));
  assert.equal(r.status, 403);
  r = await handler(req('/challenges/replace-day', owner,
    { date: '2026-12-28', confirm: '2026-12-28',
      items: second.items.map(i => ({ slot: i.slot, play: i.play })) }));
  assert.equal(r.status, 200, await r.clone().text());
  const body = await r.json();
  assert.equal(body.replaced, true);
  assert.ok((await store.list('challenges-replaced/2026-12-28/')).length === 1, 'velhos arquivados');
  const list = await (await handler(req('/challenges', owner))).json();
  assert.deepEqual(list.challenges.map(c => c.playId).sort(),
    second.items.map(i => i.play.playId).sort());
  // Com voto confirmado, nao troca mais.
  await handler(req('/reviews', owner, { playKey: list.challenges[0].playKey,
    rating: 'boa', stars: 4, aspects: {}, playerRatings: [], comment: 'ok', expectedRevision: 0 }));
  r = await handler(req('/challenges/replace-day', owner,
    { date: '2026-12-28', confirm: '2026-12-28',
      items: third.items.map(i => ({ slot: i.slot, play: i.play })) }));
  assert.equal(r.status, 409);
});
