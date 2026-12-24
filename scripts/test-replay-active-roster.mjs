import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { analyzeReplay } from '../src/replay/core/analyze.js';
import { selectActiveReplayPlayers } from '../src/replay/active-roster.js';

const syntheticEntries = [
  { id: 1, name: 'Titular' },
  { id: 2, name: 'Reserva não utilizado' },
  { id: 3, name: 'Substituto' },
  { id: 4, name: 'Espectador' },
  { id: 5, name: 'Jogador que mudou de lado' },
  { id: 6, name: 'Titular' } // Same nickname as an active player, but a different replay ID that never played.
];
const syntheticMatches = [
  {
    playerTime: [
      { id: 1, nick: 'Titular', team: 'red', ticks: 900 },
      { id: 2, nick: 'Reserva não utilizado', team: 'red', ticks: 0 },
      { id: 5, nick: 'Jogador que mudou de lado', team: 'red', ticks: 120 }
    ],
    redTeam: ['Titular', 'Reserva não utilizado', 'Jogador que mudou de lado'],
    blueTeam: []
  },
  {
    playerTime: [
      { id: 3, nick: 'Substituto', team: 'blue', ticks: 350 },
      { id: 5, nick: 'Jogador que mudou de lado', team: 'blue', ticks: 400 }
    ],
    redTeam: [],
    blueTeam: ['Substituto', 'Jogador que mudou de lado']
  }
];
const syntheticActive = selectActiveReplayPlayers(syntheticEntries, syntheticMatches);
assert.deepEqual(
  syntheticActive.map(entry => [entry.name, entry.team]),
  [['Titular', 'red'], ['Substituto', 'blue'], ['Jogador que mudou de lado', 'blue']]
);
assert.ok(!syntheticActive.some(entry =>
  entry.name === 'Reserva não utilizado' || entry.name === 'Espectador' ||
  (entry.name === 'Titular' && String(entry.id) === '6')
), 'an idle lobby user must not be included just because their nickname matches a player who entered the field.');

const sampleDirectory = 'replays';
const sampleFiles = (await readdir(sampleDirectory)).filter(name => name.toLowerCase().endsWith('.hbr2')).sort();
assert.ok(sampleFiles.length >= 3, 'Expected at least the supplied x3/x4/x7 and soccer samples in replays/.');

const summaries = [];
for (const filename of sampleFiles) {
  const bytes = new Uint8Array(await readFile(join(sampleDirectory, filename)));
  const analysis = analyzeReplay(bytes, {
    positionsEvery: 0,
    collectPlayerPos: false,
    maxTicks: 60 * 60 * 60,
    maxInflatedBytes: 128 * 1024 * 1024,
    progressEvery: 12000
  });
  const entries = analysis.playerEntries || [];
  const matches = analysis.matches || [];
  const active = selectActiveReplayPlayers(entries, matches);
  assert.ok(active.length > 0, filename + ': no active field players were detected.');

  const trackedById = new Map();
  const trackedByName = new Map();
  for (const match of matches) {
    for (const playerTime of match.playerTime || []) {
      if (Number(playerTime.ticks) <= 0 || !playerTime.nick) continue;
      const side = testSideName(playerTime.team);
      if (!side) continue;
      trackedByName.set(playerTime.nick, side);
      if (playerTime.id !== undefined && playerTime.id !== null) trackedById.set(String(playerTime.id), side);
    }
  }
  if (trackedById.size) {
    const expected = entries.filter(entry => trackedById.has(String(entry.id))).map(entry => [
      String(entry.id), trackedById.get(String(entry.id))
    ]);
    assert.deepEqual(
      active.map(entry => [String(entry.id), entry.team]),
      expected,
      filename + ': follow roster must match exact player IDs with on-field time, including substitutes.'
    );
  } else if (trackedByName.size) {
    const expected = entries.filter(entry => trackedByName.has(entry.name)).map(entry => [
      String(entry.id), trackedByName.get(entry.name)
    ]);
    assert.deepEqual(active.map(entry => [String(entry.id), entry.team]), expected,
      filename + ': name fallback must match only on-field names when no player IDs were recorded.');
  }

  const activeIds = new Set(active.map(entry => String(entry.id)));
  const realSoccer = matches.some(match =>
    match.realSoccerMode || String(match.stadium?.name || '').toLowerCase().includes('real soccer')
  );
  summaries.push({
    file: filename,
    ticks: analysis.ticks,
    matches: matches.length,
    entries: entries.length,
    activePlayers: active.length,
    nonPlayingEntries: entries.filter(entry => !activeIds.has(String(entry.id))).length,
    playerTimeRows: matches.reduce((total, match) => total + (match.playerTime || []).length, 0),
    realSoccer
  });
}
console.log('ACTIVE ROSTER HBR2 FIXTURES ' + JSON.stringify(summaries));
console.log('PASS active roster excludes lobby-only users and unused substitutes while retaining actual substitutes.');

function testSideName(value) {
  const side = String(value || '').trim().toLowerCase();
  return side === 'red' || side === 'blue' ? side : '';
}
