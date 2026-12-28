// Cofre do THOR: 200 jogadas curtas em números, revisão 04:00 com ou
// sem feedback, aluno chato que defende/retruca ou aceita, reflexão
// 100% cabeça dele, diário/bifurcação/avaliação 18:00, desafio público
// 22:30 -> 00:00, opinião dele na neural antes de apagar do cofre
// (certo ou errado), sem repetir lance dentro de 1 ano.
import test from 'node:test';
import assert from 'node:assert/strict';
import { COFRE_CAP, cofreEntryFromItem, mergeCofre, reviewCofre,
  cofreStats, usedWithinYear, reflectAlone, THOR_SCHEDULE,
  studyCriterion, cofreEntryFromStudy, diaryQuality }
  from '../bifurcation/cofre.mjs';
import { buildNeuralCandidate } from '../bifurcation/neural.mjs';
import { createHandler, memoryStore } from '../server/core.mjs';

const itemFixture = (i, overrides = {}) => ({
  itemId: '2026-12-28-1-com_bola', candidateId: 'cand-' + i,
  playId: 'play-' + i, category: 'com_bola', focalPlayerId: 'r2',
  focalLabel: 'VL vermelho', selectionMode: 'duvida',
  provenance: { matchKey: 'm' + i, sampleIndex: i * 1000, curated: true },
  initialState: { ball: { x: 0, y: 0 }, players: [
    { id: 'r1', team: 'red', role: 'GK', x: -500, y: 0 },
    { id: 'r2', team: 'red', role: 'VL', x: 0, y: 0 },
    { id: 'r3', team: 'red', role: 'PV', x: 180, y: 80 },
    { id: 'b1', team: 'blue', role: 'GK', x: 505, y: 0 },
    { id: 'b2', team: 'blue', role: 'VL', x: 220, y: 60 },
    { id: 'b3', team: 'blue', role: 'PV', x: 180, y: -90 }] },
  options: [
    { id: 'A', kind: 'pass', label: 'Passar pro PV', target: { x: 180, y: 80 }, score: 1.1 },
    { id: 'B', kind: 'shoot', label: 'Chutar', target: { x: 550, y: 0 }, score: 0.9 }],
  thorPreference: { preferred: 'A', probabilityA: 0.55 },
  ...overrides });

test('jogada curta em números: leve, sem replay/frame/texto', () => {
  const entry = cofreEntryFromItem(itemFixture(1), { date: '2026-12-28' });
  assert.equal(entry.marca, 'duvida');
  assert.equal(entry.numbers.a.length, 29);
  assert.equal(entry.numbers.b.length, 29);
  assert.equal(entry.numbers.jogadores.length, 6);
  const bytes = JSON.stringify(entry).length;
  assert.ok(bytes < 1200, 'entrada leve: ' + bytes + ' bytes');
  assert.ok(!JSON.stringify(entry).includes('frames'));
});

test('teto duro de 200: dúvida/divergência fica, bom velho sai', () => {
  const entries = [];
  for (let i = 0; i < 260; i++) {
    const e = cofreEntryFromItem(itemFixture(i), { date: '2026-12-28' });
    if (i < 200) { e.marca = 'bom'; e.revisoesSemNovidade = 10; }
    else e.feedback = { votos: 2, concordam: 0, divergem: 2, retrucadas: 1, veredito: null };
    entries.push(e);
  }
  const merged = mergeCofre([], entries, { date: '2026-12-28' });
  assert.equal(merged.entries.length, COFRE_CAP);
  assert.equal(merged.evicted.length, 60);
  // As 60 com divergência (dúvida) sobrevivem todas.
  assert.equal(merged.entries.filter(e => e.feedback.divergem).length, 60);
  const stats = cofreStats(merged.entries);
  assert.ok(stats.kb < 250, 'cofre inteiro leve: ' + stats.kb + ' KB');
  // Mesma jogada atualiza, não duplica.
  const again = mergeCofre(merged.entries,
    [cofreEntryFromItem(itemFixture(259), { date: '2026-12-29' })],
    { date: '2026-12-29' });
  assert.equal(again.entries.length, COFRE_CAP);
  assert.equal(again.updated, 1);
});

test('revisão sem feedback: relê igual e declara, não finge', () => {
  const entry = cofreEntryFromItem(itemFixture(1), { date: '2026-12-28' });
  const r = reviewCofre([entry], { date: '2026-12-29' });
  assert.equal(r.summary.semFeedback, 1);
  assert.equal(r.summary.revisadas, 1);
  assert.equal(r.entries.length, 1);
  assert.match(r.diaryLines.join(' '), /sem feedback novo/);
  assert.match(r.diaryLines.join(' '), /Sem fingir/);
});

test('aluno chato: diverge dos professores e retruca com número', () => {
  const entry = cofreEntryFromItem(itemFixture(2), { date: '2026-12-28',
    feedback: { votos: 2, concordam: 0, divergem: 2, retrucadas: 1,
      veredito: 'nao_tinha_razao' } });
  const r = reviewCofre([entry], { date: '2026-12-29' });
  assert.equal(r.summary.defende, 1);
  assert.equal(r.entries[0].postura, 'defende');
  assert.match(r.entries[0].textoRetrucada, /ainda defendo a opção A/);
  assert.match(r.entries[0].textoRetrucada, /convicção/);
});

test('aprendeu: veredito tinha razão + rede nova concorda = sai do cofre', () => {
  // Rede treinada pra escolher B (chute) nesses lances.
  const votes = [1, 2, 3, 4].map(i => ({
    voteId: 'v' + i, date: '2026-12-28', itemId: 'item-' + i,
    category: 'com_bola', choice: 'B', trainingEligible: true,
    measuredOnly: false, testOnly: false, comment: '', thorPreferred: 'A',
    snapshot: { focalPlayerId: 'r2',
      initialState: itemFixture(i).initialState,
      options: itemFixture(i).options } }));
  const neural = buildNeuralCandidate(votes);
  assert.ok(neural.weights);
  const entry = cofreEntryFromItem(itemFixture(5), { date: '2026-12-28',
    feedback: { votos: 2, concordam: 0, divergem: 2, retrucadas: 0,
      veredito: 'tinha_razao' } });
  const r = reviewCofre([entry], { date: '2026-12-29',
    neuralWeights: neural.weights });
  assert.equal(r.summary.mudouOpiniao, 1);
  assert.equal(r.removed.length, 1);
  assert.equal(r.removed[0].motivo, 'aprendeu');
  assert.match(r.diaryLines.join(' '), /vocês tinham razão/);
});

test('sem repetir lance dentro de 1 ano; depois de 1 ano libera', () => {
  const records = [{ date: '2026-01-10', items: [
    { playId: 'play-x', candidateId: 'cand-x',
      provenance: { matchKey: 'm1', sampleIndex: 500 } }] }];
  assert.ok(usedWithinYear(records, '2026-12-28').playIds.has('play-x'));
  assert.ok(usedWithinYear(records, '2027-01-09').playIds.has('play-x'));
  assert.ok(!usedWithinYear(records, '2027-01-10').playIds.has('play-x'));
  assert.ok(!usedWithinYear(records, '2027-06-01').playIds.has('play-x'));
});

test('reflexão 100% cabeça dele: ignora feedback, nota padrão próprio', () => {
  const entries = [];
  for (let i = 0; i < 12; i++) {
    const e = cofreEntryFromItem(itemFixture(i), { date: '2026-12-28',
      feedback: { votos: 5, concordam: 0, divergem: 5, retrucadas: 3,
        veredito: 'tinha_razao' } });
    entries.push(e);
  }
  const r = reflectAlone(entries, { date: '2026-12-29' });
  assert.match(r.fonte, /100% cabeca dele/);
  assert.ok(r.padroes.length >= 1);
  assert.ok(r.perguntas.length >= 1);
  assert.match(r.diaryLines[0], /refleti sozinho, sem ler feedback/);
  // Feedback não vaza pra reflexão.
  assert.ok(!JSON.stringify(r).includes('tinha_razao'));
  const small = reflectAlone(entries.slice(0, 2), { date: '2026-12-29' });
  assert.match(small.diaryLines.join(' '), /Amostra pequena/);
});

test('horários: 04:00 absorve, 18:00 diário/bifurcação/avaliação, 22:30/00:00 desafio público', () => {
  assert.deepEqual({ ...THOR_SCHEDULE }, {
    timezone: 'America/Sao_Paulo', absorcaoFeedback: '04:00',
    diarioReflexao: '18:00', bifurcacaoAvaliacao: '18:00',
    desafioPublicoPreparar: '22:30', desafioPublicoPostar: '00:00',
    estudoReplay: '24h' });
});

test('absorção revisa cofre sem feedback novo + diário 18:00 idempotente', async () => {
  const env = { THOR_REVIEW_PASSWORD_1: 'senha-teste-cofre-1',
    THOR_REVIEW_PASSWORD_2: 'senha-teste-cofre-2',
    THOR_REVIEW_SESSION_SECRET: 'segredo-de-teste-cofre-com-32-caracteres' };
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const login = await handler(new Request('http://x/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: env.THOR_REVIEW_PASSWORD_1 }) }));
  assert.equal(login.status, 200);
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const req = (path, method = 'POST', body = {}) =>
    handler(new Request('http://x/api/thor-review' + path, { method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: method === 'GET' ? undefined : JSON.stringify(body) }));
  // Conjunto de bifurcação já publicado (sem nenhum voto = sem feedback).
  const items = [1, 2, 3].map(i => ({ ...itemFixture(i),
    itemId: '2026-12-27-' + i + '-com_bola',
    category: ['com_bola', 'sem_bola', 'defensiva'][i - 1] }));
  await store.setNew('bifurcations/2026-12-27.json',
    { date: '2026-12-27', items, testOnly: false,
      bifurcationVersion: 'thor-bifurcation-v2' });
  const run = await req('/absorption/run');
  assert.equal(run.status, 201);
  const absorbed = await run.json();
  assert.equal(absorbed.absorption.cofre.reviewed, true);
  assert.equal(absorbed.absorption.cofre.stats.entradas, 3);
  assert.equal(absorbed.absorption.cofre.semFeedback, 3);
  assert.match(absorbed.absorption.diary.lessons.join(' '), /cofre/i);
  // Segunda rodada no mesmo dia sem novidade: não duplica diário.
  const again = await (await req('/absorption/run')).json();
  assert.equal(again.created, false);
  // Cofre visível só pro adm, com teto declarado.
  const cofre = await (await req('/cofre', 'GET')).json();
  assert.equal(cofre.cap, 200);
  assert.equal(cofre.stats.entradas, 3);
  // Diário das 18:00: reflexão própria, idempotente.
  const diary1 = await req('/diary/run');
  assert.equal(diary1.status, 201);
  const d1 = await diary1.json();
  assert.match(d1.diary.fonte, /100% cabeca dele/);
  const d2 = await (await req('/diary/run')).json();
  assert.equal(d2.created, false);
  const schedule = await (await req('/schedule', 'GET')).json();
  assert.equal(schedule.schedule.desafioPublicoPostar, '00:00');
  assert.equal(schedule.schedule.desafioPublicoPreparar, '22:30');
  assert.equal(schedule.schedule.diarioReflexao, '18:00');
  assert.equal(schedule.schedule.bifurcacaoAvaliacao, '18:00');
});

test('estudo replay: marca sozinho por critério dele, maioria não entra', () => {
  // Dúvida: apertado.
  const duvida = cofreEntryFromStudy(itemFixture(10), { date: '2026-12-28' });
  assert.equal(duvida.entry.criterio, 'duvida');
  assert.equal(duvida.entry.origem, 'estudo-replay');
  assert.match(duvida.entry.reflexao, /fiquei na dúvida/);
  // Excepcional: convicto + opção forte.
  const exc = cofreEntryFromStudy(itemFixture(11, {
    options: [
      { id: 'A', kind: 'pass', label: 'Passar', target: { x: 300, y: 0 }, score: 2.4 },
      { id: 'B', kind: 'hold', label: 'Segurar', target: { x: 0, y: 0 }, score: 0.1 }],
    thorPreference: { preferred: 'A', probabilityA: 0.93 } }),
    { date: '2026-12-28' });
  assert.equal(exc.entry.criterio, 'excepcional');
  assert.equal(exc.entry.marca, 'bom');
  // Normal: não marca (critério dele, cofre não é lixeira).
  const normal = studyCriterion(itemFixture(12, {
    thorPreference: { preferred: 'A', probabilityA: 0.68 } }), []);
  assert.equal(normal, null);
  // Parecida com a já guardada: não duplica.
  const parecida = cofreEntryFromStudy(itemFixture(13), {
    date: '2026-12-29', vaultEntries: [duvida.entry] });
  assert.equal(parecida.entry, null);
});

test('sem feedback por dias: exclui sozinho quando a cabeça muda', () => {
  const votes = [1, 2, 3, 4].map(i => ({
    voteId: 'v' + i, date: '2026-12-28', itemId: 'item-' + i,
    category: 'com_bola', choice: 'B', trainingEligible: true,
    measuredOnly: false, testOnly: false, comment: '', thorPreferred: 'A',
    snapshot: { focalPlayerId: 'r2',
      initialState: itemFixture(i).initialState,
      options: itemFixture(i).options } }));
  const neural = buildNeuralCandidate(votes);
  const entry = cofreEntryFromItem(itemFixture(20), { date: '2026-12-28' });
  entry.origem = 'estudo-replay'; // sem nenhum voto/feedback
  const r = reviewCofre([entry], { date: '2026-12-31',
    neuralWeights: neural.weights });
  assert.equal(r.summary.semFeedback, 1);
  assert.equal(r.removed.length, 1);
  assert.equal(r.removed[0].motivo, 'reviu_sozinho_mudou_de_ideia');
  assert.match(r.diaryLines.join(' '), /sem feedback de ninguém/);
});

test('diário: intervir só se fizer muita bosta', () => {
  const ok = diaryQuality({ amostra: 30, padroes: [{ tema: 'x' }],
    diaryLines: ['linha nova dele'] }, [{ lines: ['outra'] }]);
  assert.equal(ok.precisaIntervencao, false);
  const bosta = diaryQuality({ amostra: 30, padroes: [],
    diaryLines: ['mesma', 'mesma2'] },
    [{ lines: ['mesma', 'mesma2'] }]);
  assert.equal(bosta.precisaIntervencao, true);
  assert.ok(bosta.motivos.length >= 1);
});

import { feedbackMemories, diarySpecificOpinions, cofreThemes,
  cofreOpinionExamples } from '../bifurcation/cofre.mjs';
import { neuralProbabilityA, initNeural } from '../bifurcation/neural.mjs';

test('diário específico: puxa memória de semanas (parede/trave) só se relevante', () => {
  // Cofre com lances perto da parede/trave (alvo x alto, y perto da trave).
  const entries = [1, 2, 3].map(i => {
    const e = cofreEntryFromItem(itemFixture(100 + i, {
      options: [
        { id: 'A', kind: 'shoot', label: 'Chutar na parede', target: { x: 540, y: 110 }, score: 1.2 },
        { id: 'B', kind: 'pass', label: 'Passar', target: { x: 180, y: 80 }, score: 0.8 }] }),
      { date: '2026-12-27' });
    return e;
  });
  assert.ok(cofreThemes(entries).parede >= 1);
  assert.ok(cofreThemes(entries).trave >= 1);
  const memories = feedbackMemories({
    votes: [{ voteId: 'v-old', date: '2026-12-10', itemId: 'item-old',
      reviewerId: 'avaliador-1', choice: 'B', thorPreferred: 'A',
      category: 'com_bola',
      comment: 'quando chuta na parede perto da trave, sobra pro volante ou pro pivô na área' },
    { voteId: 'v-irrel', date: '2026-12-10', itemId: 'item-x',
      reviewerId: 'avaliador-2', choice: 'A', thorPreferred: 'A',
      category: 'defensiva', comment: 'cobertura do lado fraco estava ok' }],
    lessons: [{ key: 'k1', date: '2026-12-10', itemId: 'item-old',
      reviewerId: 'avaliador-1', verdict: 'nao_tinha_razao',
      text: 'quando chuta na parede perto da trave, sobra pro volante' }],
    names: { 'avaliador-1': 'jojos', 'avaliador-2': 'kun' } });
  const r = diarySpecificOpinions({ entries, memories, date: '2026-12-28' });
  assert.equal(r.opinioes.length, 1); // cobertura não voltou: não cita
  assert.match(r.diaryLines[0], /Puxei da memória/);
  assert.match(r.diaryLines[0], /há 18 dias/);
  assert.match(r.diaryLines[0], /opinião do jojos é boba, uma merda/);
  assert.match(r.diaryLines[0], /parede\/trave|trave\/parede/);
  assert.equal(r.memoriasPuxadas[0].autor, 'jojos');
  // Sem tema vivo no cofre: silêncio, não força opinião.
  const semTema = diarySpecificOpinions({
    entries: [cofreEntryFromItem(itemFixture(200), { date: '2026-12-27' })],
    memories, date: '2026-12-28' });
  assert.equal(semTema.opinioes.length, 0);
  // Memória citada ontem não repete hoje.
  const repetida = diarySpecificOpinions({ entries, memories,
    date: '2026-12-28',
    previousDiaries: [{ date: '2026-12-27',
      memoriasPuxadas: r.memoriasPuxadas }] });
  assert.equal(repetida.opinioes.length, 0);
});

test('diário específico: credita quem fez ele entender (kun)', () => {
  const entries = [1, 2].map(i => cofreEntryFromItem(itemFixture(300 + i, {
    options: [
      { id: 'A', kind: 'shoot', label: 'Parede', target: { x: 540, y: 110 }, score: 1.2 },
      { id: 'B', kind: 'pass', label: 'Passar', target: { x: 180, y: 80 }, score: 0.8 }] }),
    { date: '2026-12-27' }));
  const memories = feedbackMemories({
    votes: [{ voteId: 'v-kun', date: '2026-12-05', itemId: 'item-k',
      reviewerId: 'avaliador-2', choice: 'B', thorPreferred: 'A',
      category: 'com_bola',
      comment: 'chute na parede perto da trave sobra pro pivô, não força' }],
    lessons: [{ key: 'k2', date: '2026-12-05', itemId: 'item-k',
      reviewerId: 'avaliador-2', verdict: 'tinha_razao',
      text: 'chute na parede perto da trave sobra pro pivô' }],
    names: { 'avaliador-1': 'jojos', 'avaliador-2': 'kun' } });
  const r = diarySpecificOpinions({ entries, memories, date: '2026-12-28' });
  assert.equal(r.opinioes.length, 1);
  assert.equal(r.opinioes[0].postura, 'aprendeu');
  assert.match(r.diaryLines[0], /o kun fez eu entender/);
  assert.match(r.diaryLines[0], /Escolhi diferente por causa disso/);
});

test('opinião dele entra na neural antes de apagar: certo OU errado', () => {
  // Errado (professores divergiram, veredito contra): entra igual, com
  // o rótulo DELE. Certo (concordaram): entra também. Sorteada: fora.
  const errado = cofreEntryFromItem(itemFixture(401), { date: '2026-12-28',
    feedback: { votos: 2, concordam: 0, divergem: 2, retrucadas: 0,
      veredito: 'nao_tinha_razao' } });
  errado.motivo = 'bom_sem_novidade';
  const certo = cofreEntryFromItem(itemFixture(402, {
    thorPreference: { preferred: 'B', probabilityA: 0.2 } }),
    { date: '2026-12-28',
      feedback: { votos: 2, concordam: 2, divergem: 0, retrucadas: 0,
        veredito: 'tinha_razao' } });
  certo.motivo = 'duvida_resolvida';
  const sorteada = cofreEntryFromItem(itemFixture(403,
    { measuredOnly: true }), { date: '2026-12-28' });
  sorteada.motivo = 'bom_sem_novidade';
  const r = cofreOpinionExamples([errado, certo, sorteada],
    { date: '2026-12-29' });
  assert.equal(r.examples.length, 2);
  assert.equal(r.skippedMeasuredOnly, 1);
  assert.equal(r.examples[0].label, 1); // opinião dele: A, mesmo "errado"
  assert.equal(r.examples[0].professores, 'divergiram');
  assert.equal(r.examples[1].label, 0); // opinião dele: B
  assert.equal(r.examples[1].professores, 'concordaram');
  // Sem nenhum voto de professor, a opinião dele sozinha treina a rede
  // e puxa a probabilidade pra visão dele (ele lembra na cabeça).
  // Lances parecidos saindo do cofre com a mesma opinião dele (A):
  const parecidos = [401, 404, 405, 406].map(i => {
    const e = cofreEntryFromItem(itemFixture(i), { date: '2026-12-28',
      feedback: { votos: 2, concordam: 0, divergem: 2, retrucadas: 0,
        veredito: 'nao_tinha_razao' } });
    e.motivo = 'bom_sem_novidade'; return e; });
  const neural = buildNeuralCandidate([], {
    cofreExamples: cofreOpinionExamples(parecidos).examples });
  assert.ok(neural.weights, neural.reason);
  assert.equal(neural.training.votesUsed, 0);
  assert.equal(neural.training.cofreOpinionsUsed, 4);
  const pair = r.examples[0].pair;
  const antes = neuralProbabilityA(initNeural(), pair);
  const depois = neuralProbabilityA(neural.weights, pair);
  assert.ok(depois > antes, `rede aprendeu a opinião dele: ${antes} -> ${depois}`);
});

test('revisão: lance que sai carrega opinião final pra neural + declara', () => {
  const votes = [1, 2, 3, 4].map(i => ({
    voteId: 'v' + i, date: '2026-12-28', itemId: 'item-' + i,
    category: 'com_bola', choice: 'B', trainingEligible: true,
    measuredOnly: false, testOnly: false, comment: '', thorPreferred: 'A',
    snapshot: { focalPlayerId: 'r2',
      initialState: itemFixture(i).initialState,
      options: itemFixture(i).options } }));
  const neural = buildNeuralCandidate(votes);
  const entry = cofreEntryFromItem(itemFixture(410), { date: '2026-12-28',
    feedback: { votos: 2, concordam: 0, divergem: 2, retrucadas: 0,
      veredito: 'tinha_razao' } });
  const r = reviewCofre([entry], { date: '2026-12-29',
    neuralWeights: neural.weights });
  assert.equal(r.removed[0].motivo, 'aprendeu');
  // Opinião final (mudou pra B) é a que entra na neural; a antiga fica
  // registrada, não some.
  assert.equal(r.removed[0].opiniao.preferred, 'B');
  assert.equal(r.removed[0].opiniaoAnterior.preferred, 'A');
  assert.equal(r.neuralOpinions.examples.length, 1);
  assert.equal(r.neuralOpinions.examples[0].label, 0);
  assert.equal(r.summary.opinioesNaNeural, 1);
  assert.match(r.diaryLines.join(' '), /antes de apagar/i);
  assert.match(r.diaryLines.join(' '), /certo ou errado/);
});

test('estudo exclui -> opinião na fila antes de apagar -> absorção treina', async () => {
  const env = { THOR_REVIEW_PASSWORD_1: 'senha-teste-fila-1',
    THOR_REVIEW_PASSWORD_2: 'senha-teste-fila-2',
    THOR_REVIEW_SESSION_SECRET: 'segredo-de-teste-fila-com-32-caracteres!' };
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const login = await handler(new Request('http://x/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: env.THOR_REVIEW_PASSWORD_1 }) }));
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const req = (path, body = {}) =>
    handler(new Request('http://x/api/thor-review' + path, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(body) }));
  const entries = [501, 502].map(i =>
    cofreEntryFromItem(itemFixture(i), { date: '2026-12-28' }));
  const marca = await (await req('/cofre/estudo', { entries })).json();
  assert.equal(marca.marcadas, 2);
  // Ele exclui sozinho estudando: opinião capturada ANTES do delete.
  const exclui = await (await req('/cofre/estudo', { entries: [],
    excluir: entries.map(e => ({ playId: e.playId,
      motivo: 'excluiu_sozinho_estudando' })) })).json();
  assert.equal(exclui.excluidasSozinho.length, 2);
  assert.equal(exclui.opinioesNaFilaNeural, 2);
  assert.equal(exclui.stats.entradas, 0); // cofre apagado...
  const pending = await store.get('thor-neural-opinions/pending.json');
  assert.equal(pending.examples.length, 2); // ...opinião não se perdeu
  assert.equal(pending.examples[0].label, 1); // opinião dele (A)
  // Absorção das 04:00 acorda só pela fila e treina a neural com ela.
  const run = await req('/absorption/run');
  assert.equal(run.status, 201);
  const absorbed = await run.json();
  assert.equal(absorbed.absorption.candidate.neural.training.cofreOpinionsUsed, 2);
  assert.ok(absorbed.absorption.candidate.neural.weights);
  assert.equal(await store.get('thor-neural-opinions/pending.json'), null);
  assert.match(absorbed.absorption.diary.lessons.join(' '),
    /opinião\(ões\) minha\(s\)/);
});

test('transcendência 04:00: ativa sozinho sem aprovação + warm start', async () => {
  // Warm start: parte da cabeça ativa, não reseta; delta sorteada medido.
  const votes = [1, 2, 3].map(i => ({
    voteId: 'w' + i, date: '2026-12-28', itemId: 'item-' + i,
    category: 'com_bola', choice: 'B', trainingEligible: true,
    measuredOnly: false, testOnly: false, comment: '', thorPreferred: 'A',
    snapshot: { focalPlayerId: 'r2',
      initialState: itemFixture(i).initialState,
      options: itemFixture(i).options } }));
  const dia1 = buildNeuralCandidate(votes);
  const dia2 = buildNeuralCandidate(votes,
    { initialWeights: dia1.weights });
  assert.equal(dia1.training.warmStart, false);
  assert.equal(dia2.training.warmStart, true);
  assert.ok(dia2.weights);
  assert.ok('transcendenceDeltaPp' in dia2.sorteada);
  // Absorção vira versão ativa SEM ninguém aprovar.
  const env = { THOR_REVIEW_PASSWORD_1: 'senha-teste-transcende-1',
    THOR_REVIEW_PASSWORD_2: 'senha-teste-transcende-2',
    THOR_REVIEW_SESSION_SECRET: 'segredo-de-teste-transcende-32-caracteres!' };
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const login = await handler(new Request('http://x/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: env.THOR_REVIEW_PASSWORD_1 }) }));
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const req = (path, body = {}) =>
    handler(new Request('http://x/api/thor-review' + path, { method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: JSON.stringify(body) }));
  const entries = [601, 602].map(i =>
    cofreEntryFromItem(itemFixture(i), { date: '2026-12-28' }));
  await req('/cofre/estudo', { entries });
  await req('/cofre/estudo', { entries: [],
    excluir: entries.map(e => ({ playId: e.playId,
      motivo: 'excluiu_sozinho_estudando' })) });
  const absorbed = await (await req('/absorption/run')).json();
  const cand = absorbed.absorption.candidate;
  assert.equal(cand.status, 'transcendeu_sozinho_04h');
  assert.equal(cand.appliedToModel, true);
  assert.equal(absorbed.absorption.modelTouched, true);
  assert.equal(absorbed.absorption.transcendence.semAprovacao, true);
  const model = await store.get('thor-model-versions/000001.json');
  assert.equal(model.autoTranscended, true);
  assert.equal(model.approvedBy, 'thor-transcendencia-04h');
  assert.ok(model.neural.weights);
  assert.match(absorbed.absorption.diary.lessons.join(' '),
    /Transcendi: v1 já é minha cabeça ativa/);
  assert.doesNotMatch(absorbed.absorption.diary.lessons.join(' '),
    /esperando aprovação/);
});

test('backlog 04:00 lê tudo + rerun ontem refaz diário sem recriar/reset', async () => {
  const env = { THOR_REVIEW_PASSWORD_1: 'senha-teste-rerun-1',
    THOR_REVIEW_PASSWORD_2: 'senha-teste-rerun-2',
    THOR_REVIEW_SESSION_SECRET: 'segredo-de-teste-rerun-32-caracteres!!' };
  const store = memoryStore();
  const handler = createHandler({ store, env });
  const login = await handler(new Request('http://x/api/thor-review/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ slot: '1', password: env.THOR_REVIEW_PASSWORD_1 }) }));
  const cookie = (login.headers.get('set-cookie') || '').split(';')[0];
  const req = (path, method = 'POST', body = {}) =>
    handler(new Request('http://x/api/thor-review' + path, { method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: method === 'GET' ? undefined : JSON.stringify(body) }));
  const sp = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo',
    year: 'numeric', month: '2-digit', day: '2-digit' });
  const hoje = sp.format(new Date());
  const dia = n => { const d = new Date(hoje + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() - n); return d.toISOString().slice(0, 10); };
  const ontem = dia(1);
  // 3 dias sem responder; no 4º responde tudo de uma vez (backlog).
  for (const [n, d] of [[3, dia(3)], [2, dia(2)], [1, ontem]]) {
    const item = { ...itemFixture(700 + n), itemId: d + '-1-com_bola' };
    await store.setNew('bifurcations/' + d + '.json',
      { date: d, items: [item], testOnly: false,
        bifurcationVersion: 'thor-bifurcation-v2' });
    await store.setNew('bifurcation-votes/v' + n + '.json', {
      voteId: 'v' + n, date: d, itemId: item.itemId, category: 'com_bola',
      choice: 'B', trainingEligible: true, measuredOnly: false,
      testOnly: false, comment: 'parede perto da trave', thorPreferred: 'A',
      reviewerId: 'avaliador-1', recordedAt: new Date().toISOString(),
      snapshot: { focalPlayerId: 'r2', initialState: item.initialState,
        options: item.options } });
  }
  await store.setNew('plays/play-ontem/000001.json',
    { playKey: 'play-ontem', playId: 'play-ontem' });
  await store.setNew('thor-diary/' + ontem + '.json',
    { date: ontem, title: 'diário velho', lines: ['versão de ontem'],
      writtenAt: ontem + 'T21:00:00.000Z' });
  const setsAntes = (await store.list('bifurcations/')).length;
  // 04:00: lê TODO o backlog dos 3 dias de uma vez, sem corte de data.
  const abs = await (await req('/absorption/run')).json();
  assert.equal(abs.backlog.bifurcationVotes, 3);
  assert.equal(abs.backlog.dias.length, 3);
  assert.equal(abs.backlog.diaMaisAntigo, dia(3));
  assert.match(abs.absorption.diary.lessons.join(' '), /backlog pendente/);
  assert.equal(abs.absorption.candidate.totalAbsorbedBifurcationVotes, 3);
  // Rerun hoje 13:00: relê ontem + refaz o diário dele, sem recriar
  // avaliação/bifurcação, sem reset (warm start, histórico preservado).
  const rerun = await (await req('/absorption/run', 'POST',
    { rerunDate: ontem })).json();
  assert.equal(rerun.absorption.rerun.date, ontem);
  assert.equal(rerun.absorption.rerun.semReset, true);
  assert.deepEqual(rerun.semRecriar.antes, rerun.semRecriar.depois);
  assert.equal((await store.list('bifurcations/')).length, setsAntes);
  assert.equal(rerun.absorption.candidate.totalAbsorbedBifurcationVotes, 3);
  assert.equal(rerun.absorption.candidate.neural.training.warmStart, true);
  // Auditoria: rerun sem feedback novo NÃO retreina o mesmo voto nem
  // cria versão nova do modelo (cabeça não deriva sozinha).
  assert.equal(rerun.absorption.candidate.neural.training.votesUsed, 0);
  assert.equal(rerun.absorption.candidate.neural.semRetreino, true);
  assert.equal(rerun.absorption.modelTouched, false);
  assert.equal(rerun.absorption.transcendence.transcended, false);
  assert.equal((await store.list('thor-model-versions/')).length, 1);
  // Conexão site->respostas: pendente zerado depois da absorção.
  const conexao = await (await req('/conexao', 'GET')).json();
  assert.equal(conexao.conectado, true);
  assert.equal(conexao.pendenteProximaAbsorcao.bifurcationVotes, 0);
  assert.equal(conexao.modeloAtivo, 'v1');
  assert.equal(rerun.diaryRefeito.date, ontem);
  assert.equal(rerun.diaryRefeito.rerun.versaoAnteriorPreservada, true);
  const original = await store.get('thor-diary/' + ontem + '.json');
  assert.deepEqual(original.lines, ['versão de ontem']); // não resetou
  const diario = await (await req('/diary', 'GET')).json();
  const refeito = diario.diary.find(d => d.date === ontem);
  assert.ok(refeito.rerun, 'tela mostra o diário refeito');
  assert.ok(refeito.versoesPreservadas >= 1);
});

test('quadro avaliadores: todos, opinião específica, concorda ou não', async () => {
  const { diaryEvaluatorOpinions } = await import('../bifurcation/cofre.mjs');
  const r = diaryEvaluatorOpinions({
    names: { 'avaliador-1': 'jojos', 'avaliador-2': 'kun',
      'avaliador-3': 'avaliador 3' },
    reviews: [{ reviewerId: 'avaliador-3', comment: 'GK mal posicionado na parede' }],
    votes: [
      { reviewerId: 'avaliador-1', choice: 'B', thorPreferred: 'A',
        comment: 'tabela na parede e sobra pro PV' },
      { reviewerId: 'avaliador-2', choice: 'A', thorPreferred: 'A',
        comment: 'cobertura do VL fechando a linha' }],
    replies: [{ reviewerId: 'avaliador-1', text: 'retrucando: era B mesmo' }],
    verdicts: [{ reviewerId: 'avaliador-1', verdict: 'tinha_razao' }] });
  assert.equal(r.rows.length, 3, 'todos os avaliadores, não só jojos/kun');
  assert.match(r.rows[0].opiniao, /tinha razão/);
  assert.match(r.rows[0].trecho, /parede/);
  assert.equal(r.rows[2].avaliador, 'avaliador 3');
  assert.match(r.diaryLines.join(' '), /\*\*kun:\*\*/);
  assert.match(r.rows[0].debate, /Na bifurcação/);
  assert.match(r.rows[0].debate, /retrucou/);
  assert.match(r.rows[2].debate, /Na avaliação humana/);
  assert.match(r.rows[0].dissertacao, /Sobre ti:/);
  const comMemoria = diaryEvaluatorOpinions({
    names: { 'avaliador-2': 'kun' }, date: '2026-12-28',
    votes: [{ reviewerId: 'avaliador-2', choice: 'A', thorPreferred: 'A',
      comment: 'cobertura do VL de novo' }],
    memories: [{ reviewerId: 'avaliador-2', date: '2026-12-10',
      trecho: 'fecha a linha do VL', temas: ['cobertura', 'volante'] }] });
  assert.match(comMemoria.rows[0].memoriaAntiga,
    /Hoje finalmente entendi o que o kun quis dizer/);
});
