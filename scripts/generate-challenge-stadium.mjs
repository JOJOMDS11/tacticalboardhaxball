import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeReplay } from '../src/replay/core/analyze.js';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const sourceDirectory = join(projectRoot, 'scripts', '.challenge-source');
const outputDirectory = join(projectRoot, 'public', 'assets');
const outputFile = join(outputDirectory, 'challenge-stadium.json');
const sourceParts = (await readdir(sourceDirectory))
  .filter(file => /^mayb\.hbr2\.part\d+$/i.test(file))
  .sort();
assert.ok(sourceParts.length, 'The uploaded x3 do jojos HBR2 stadium source is required.');

const encoded = (await Promise.all(sourceParts.map(file => readFile(join(sourceDirectory, file), 'utf8')))).join('');
const replayBytes = Buffer.from(encoded, 'base64');
const replaySha256 = createHash('sha256').update(replayBytes).digest('hex');
assert.equal(replaySha256, 'a9d1a4d1e77963f5bb76ffc6d637b69d62f3217003bc1f4f05ff99f9a7ab1775',
  'The source HBR2 fixture must match the previously provided stadium replay.');
assert.equal(replayBytes.subarray(0, 4).toString('ascii'), 'HBR2', 'The source must be an HBR2 replay.');

const analysis = analyzeReplay(new Uint8Array(replayBytes), {
  positionsEvery: 0,
  collectPlayerPos: false,
  maxTicks: 60 * 60 * 60,
  maxInflatedBytes: 128 * 1024 * 1024,
  progressEvery: 12000
});
const stadium = analysis.matches?.[0]?.stadium || null;
assert.ok(stadium, 'analyzeReplay > matches[0].stadium must exist.');
assert.match(String(stadium.name || ''), /x3\s*do\s*jojos/i,
  'The replay must contain the requested x3 do jojos stadium, not another map.');
assert.ok(Array.isArray(stadium.vertexes) && stadium.vertexes.length, 'Stadium vertices are required.');
assert.ok(Array.isArray(stadium.segments) && stadium.segments.length, 'Stadium segments are required.');
assert.ok(Array.isArray(stadium.discs) && stadium.discs.length, 'Stadium discs are required.');
assert.ok(Array.isArray(stadium.goals) && stadium.goals.length >= 2, 'Both stadium goals are required.');

const payload = {
  source: 'analyzeReplay > matches[0].stadium',
  replaySha256,
  matchIndex: 0,
  stadium,
  challengeField: { halfWidth: 550, halfHeight: 240, goalHalfHeight: 80 }
};
await mkdir(outputDirectory, { recursive: true });
await writeFile(outputFile, JSON.stringify(payload), 'utf8');
console.log('[challenge-stadium] extracted', JSON.stringify({
  name: stadium.name, width: stadium.width, height: stadium.height,
  vertices: stadium.vertexes.length, segments: stadium.segments.length,
  discs: stadium.discs.length, goals: stadium.goals.length,
  replaySha256, outputBytes: Buffer.byteLength(JSON.stringify(payload))
}));
