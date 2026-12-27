import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { identifyPlayers, resolveMentions, relations } from '../adapters/players.mjs';
import { adaptHbr2Play, reportHbr2Play, saveHbr2Report } from '../adapters/hbr2-replay.mjs';
import { appendReview, readHistory } from '../review/review-journal.mjs';

const row = {
  sourceReplayId: 'synthetic', matchIndex: 0,
  stateSamples: [
    { frame: 10, carrierTeam: 'red', ball: [1, 2], players: [
      { id: 'r1', team: 'red', x: 0, y: 0 }, { id: 'b1', team: 'blue', x: 5, y: 0 },
      { id: 'r2', team: 'red', x: 2, y: 1 }, { team: 'blue', x: 8, y: 2 }
    ] },
    { frame: 11, carrierTeam: 'blue', ball: [4, 2], players: [
      { id: 'r1', team: 'red', x: 1, y: 0 }, { id: 'b1', team: 'blue', x: 4, y: 0 }
    ] }
  ]
};
const roster = [
  { matchKey: 'synthetic:0', team: 'red', playerId: 'r1', jersey: 2, role: 'defensor' },
  { matchKey: 'synthetic:0', team: 'blue', playerId: 'b1', jersey: 2, role: 'GK' },
  { matchKey: 'synthetic:0', team: 'red', playerId: 'r2', jersey: 9, role: 'atacante' }
];
const input = { row, roster, missionId: 'm', playId: 'p', startIndex: 0, endIndex: 1 };
test('identidades têm escopo e não usam índice como ID', () => {
  const p = identifyPlayers(row, roster).players;
  assert.equal(p.length, 3);
  assert.equal(p.find(x => x.playerId === 'b1').role, 'GK');
  assert.equal(resolveMentions('camisa 2', p)[0].status, 'unknown');
  const red = resolveMentions('camisa 2 vermelho', p)[0];
  assert.equal(red.status, 'resolved');
  assert.equal(relations(p, red.playerKey).teammates.length, 1);
  assert.equal(relations(p, red.playerKey).opponents.length, 1);
});
test('GK e posições ausentes permanecem desconhecidos', () => {
  const p = identifyPlayers(row).players;
  assert.equal(resolveMentions('goleiro', p)[0].status, 'unknown');
  assert.equal(p.every(x => x.role === null && x.jersey === null), true);
  assert.equal(identifyPlayers({ ...row, sourceReplayId: '' }).unknown, true);
});
test('posse vem da amostra e contradições exigem referência temporal', () => {
  const adapted = adaptHbr2Play(input);
  const reference = 'synthetic:0:sample:0:possession_red';
  const reviews = [
    { missionId: 'm', playId: 'p', reviewerId: 'a', rating: 'boa', comment: 'Posse era do time vermelho',
      references: { possession_red: reference } },
    { missionId: 'm', playId: 'p', reviewerId: 'b', rating: 'ruim', comment: 'Posse não era do time vermelho',
      references: { possession_red: reference } }
  ];
  const report = reportHbr2Play({ adapted, reviews });
  assert.equal(report.analysis.reviewers[0].assessment[0].conclusion, 'concorda com a evidência');
  assert.equal(report.analysis.reviewers[1].assessment[0].conclusion, 'discorda da evidência');
  assert.equal(report.analysis.comparisons[0].result, 'contradição factual');
  assert.equal(report.analysis.ratingAgreement.percent, 0);
});
test('eventos fora da janela e proxies não viram fatos', () => {
  const adapted = adaptHbr2Play({ ...input, recordedEvents: [
    { sourceReplayId: 'other', matchIndex: 0, origin: 'recorded_event', id: 'x', frame: 10,
      kind: 'pass_completed', value: true },
    { sourceReplayId: 'synthetic', matchIndex: 0, origin: 'recorded_event', id: 'y', frame: 99,
      kind: 'pass_completed', value: true }
  ], extractor: () => ({ events: [{ matchKey: 'synthetic:0', kind: 'pass', judgment: 'good' }] }) });
  assert.equal(adapted.proxies.length, 1);
  assert.equal(adapted.evidence.some(e => e.kind === 'pass_completed'), false);
});
test('evento explicitamente registrado mantém associação ao jogador', () => {
  const adapted = adaptHbr2Play({ ...input, recordedEvents: [{
    sourceReplayId: 'synthetic', matchIndex: 0, origin: 'recorded_event', id: 'pass1',
    frame: 10, kind: 'pass_completed', value: true, actorId: 'r1', team: 'red'
  }] });
  const e = adapted.evidence.find(x => x.id === 'pass1');
  assert.equal(e.actorPlayerKey, adapted.players.find(p => p.playerId === 'r1').key);
});
test('históricos e relatórios por jogada preservam revisões', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'thor-integration-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const r = { missionId: 'm', playId: 'p', reviewerId: 'a', rating: 'boa', comment: 'camisa 2 azul' };
  const first = await appendReview(dir, r);
  await appendReview(dir, { ...r, reviewerId: 'b', rating: 'ruim' });
  await appendReview(dir, { ...r, rating: 'mais_ou_menos', expectedRevision: 1 });
  assert.equal((await readHistory(dir, 'm', 'p', 'a')).length, 2);
  const saved = await saveHbr2Report(dir, { adapted: adaptHbr2Play(input), reviews: [first] });
  assert.equal(saved.analysis.playerMentions[0].players[0].status, 'resolved');
});
test('recusa associação acidental a outra jogada', () => {
  assert.throws(() => reportHbr2Play({ adapted: adaptHbr2Play(input),
    reviews: [{ missionId: 'm', playId: 'other', reviewerId: 'a', rating: 'boa' }] }), /outra jogada/);
});
test('entrada offline grava relatório sem executar o ciclo', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'thor-cli-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'input.json');
  await fs.writeFile(file, JSON.stringify({ ...input, reviews: [
    { missionId: 'm', playId: 'p', reviewerId: 'a', rating: 'boa', comment: 'camisa 2 azul' }
  ] }));
  const cli = fileURLToPath(new URL('../analyze.mjs', import.meta.url));
  const result = await promisify(execFile)(process.execPath, [cli, file, path.join(dir, 'out')]);
  assert.equal(JSON.parse(result.stdout).ok, true);
  assert.equal((await fs.readdir(path.join(dir, 'out', 'analyses'))).length, 1);
});
test('compatibilidade com extrator HBR2 existente', async t => {
  if (!process.env.HBR2_EXTRACTOR_MODULE) return t.skip('Informe HBR2_EXTRACTOR_MODULE.');
  const { extractTechniqueEvents } = await import(pathToFileURL(process.env.HBR2_EXTRACTOR_MODULE).href);
  const samples = [];
  for (let frame = 0; frame < 46; frame++) {
    let ball;
    if (frame <= 4) ball = [100, 0];
    else if (frame <= 7) ball = [100 + (frame - 4) * 10, 0];
    else if (frame <= 12) ball = [130, 0];
    else if (frame <= 18) ball = [130 + (frame - 12) * 35, 0];
    else if (frame <= 22) ball = [340 + (frame - 18) * 13, 0];
    else if (frame === 23) ball = [418, 0];
    else ball = [418 + (frame - 23) * 13, 0];
    samples.push({ ball, carrierTeam: (frame >= 5 && frame <= 7) || (frame >= 13 && frame <= 18) ? null : 'red',
      players: [
        { id: 'r1', team: 'red', x: frame < 12 ? 100 : 392, y: 0, angle: 0 },
        { id: 'r2', team: 'red', x: 130, y: 0, angle: 0 },
        { id: 'r3', team: 'red', x: 220, y: 90, angle: 0 },
        { id: 'b1', team: 'blue', x: 510, y: 125, angle: Math.PI },
        { id: 'b2', team: 'blue', x: 360, y: 70, angle: Math.PI },
        { id: 'b3', team: 'blue', x: 300, y: -80, angle: Math.PI }
      ] });
  }
  const adapted = adaptHbr2Play({ ...input, row: { ...row, stateSamples: samples },
    startIndex: 0, endIndex: 45, extractor: extractTechniqueEvents });
  assert.ok(Array.isArray(adapted.proxies));
  assert.ok(adapted.proxies.length > 0);
  assert.equal(adapted.evidence.some(e => e.kind === 'pass_completed'), false);
});
