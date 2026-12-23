import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { analyzeReplay, isReplayFile } from '../src/replay/core/analyze.js';

const bytes = new Uint8Array(await readFile(new URL('../test/fixtures/recording-01.hbr2', import.meta.url)));
assert.equal(isReplayFile(bytes), true, 'sample must have the HBR2 signature');

const result = analyzeReplay(bytes, {
  positionsEvery: 2,
  collectPlayerPos: false,
  maxTicks: 60 * 60 * 60,
  maxInflatedBytes: 128 * 1024 * 1024,
  progressEvery: 1200
});

assert.ok(result.header.version >= 1 && result.header.version <= 3, 'supported HBR2 version');
assert.ok(result.totalFrames > 0, 'must contain recorded ticks');
assert.ok(result.positions && result.positions.length > 10, 'must reconstruct recorded frames');
assert.ok(Array.isArray(result.teamColorEvents) && result.teamColorEvents.length > 0,
  'must preserve recorded red and blue team-color settings');
assert.ok(result.teamColorEvents[0].teams && result.teamColorEvents[0].teams.red && result.teamColorEvents[0].teams.blue,
  'must expose both recorded team color definitions');
assert.ok(result.playerEntries && result.playerEntries.length > 0, 'must identify players');
assert.ok(result.matches && result.matches.length > 0, 'must analyze at least one match');
const originalStadium = result.matches.map(match => match.stadium).find(stadium =>
  stadium && Array.isArray(stadium.vertexes) && Array.isArray(stadium.segments)
);
assert.ok(originalStadium, 'must retain the original stadium geometry from the HBR2 recording');
assert.ok(originalStadium.bg && Array.isArray(originalStadium.goals), 'must retain stadium surface and goal structures');
assert.ok(originalStadium.segments.every(segment =>
  Object.prototype.hasOwnProperty.call(segment, 'curveF') &&
  Object.prototype.hasOwnProperty.call(segment, 'center') &&
  Object.prototype.hasOwnProperty.call(segment, 'radius')
), 'must retain signed curve information and true arc geometry for stadium segments');
assert.ok(result.playerEntries.every(player => Object.prototype.hasOwnProperty.call(player, 'country') &&
  Object.prototype.hasOwnProperty.call(player, 'team') && Object.prototype.hasOwnProperty.call(player, 'number') &&
  Object.prototype.hasOwnProperty.call(player, 'avatar') && Object.prototype.hasOwnProperty.call(player, 'avatarOverride') &&
  Object.prototype.hasOwnProperty.call(player, 'teamColors')),
  'must preserve player country, team, jersey/avatar text and original team palette');
assert.ok(result.playerEntries.every(player => Object.prototype.hasOwnProperty.call(player, 'number')),
  'must retain the recorded player jersey number when present');
assert.ok(result.positions.some(frame => frame.ball), 'must include ball positions');
assert.ok(Array.isArray(result.kickPresses), 'must expose HBR2 kick/X input press events');
assert.ok(result.positions.some(frame => (frame.players || []).some(player => player.length >= 4)),
  'must retain the recorded player team beside every frame position');
console.log(JSON.stringify({
  ok: true,
  version: result.header.version,
  ticks: result.totalFrames,
  frames: result.positions.length,
  players: result.playerEntries.length,
  matches: result.matches.length,
  goals: (result.goalTimes || []).length
}, null, 2));
