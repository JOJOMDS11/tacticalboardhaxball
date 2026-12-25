import assert from 'node:assert/strict';
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyzeReplay } from '../src/replay/core/analyze.js';

const projectRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const replayDirectory = join(projectRoot, 'replays');
const outputDirectory = join(projectRoot, 'public', 'assets');
const outputFile = join(outputDirectory, 'challenge-stadium.json');
const replayFiles = (await readdir(replayDirectory))
  .filter(file => file.toLowerCase().endsWith('.hbr2'))
  .sort();

assert.ok(replayFiles.length, 'Challenge stadium generation requires at least one HBR2 replay fixture.');

const inspected = [];
let selected = null;

for (const filename of replayFiles) {
  const bytes = new Uint8Array(await readFile(join(replayDirectory, filename)));
  const analysis = analyzeReplay(bytes, {
    positionsEvery: 0,
    collectPlayerPos: false,
    maxTicks: 60 * 60 * 60,
    maxInflatedBytes: 128 * 1024 * 1024,
    progressEvery: 12000
  });
  // Keep the source contract explicit: use the stadium from the first analyzed match.
  const stadium = analysis.matches?.[0]?.stadium || null;
  const info = {
    file: filename,
    name: stadium?.name || null,
    width: stadium?.width ?? null,
    height: stadium?.height ?? null,
    vertexes: Array.isArray(stadium?.vertexes) ? stadium.vertexes.length : 0,
    segments: Array.isArray(stadium?.segments) ? stadium.segments.length : 0,
    discs: Array.isArray(stadium?.discs) ? stadium.discs.length : 0,
    goals: Array.isArray(stadium?.goals) ? stadium.goals.length : 0,
    keys: stadium && typeof stadium === 'object' ? Object.keys(stadium).sort() : []
  };
  inspected.push(info);
  if (!selected && /x3\\s*do\\s*jojos/i.test(String(stadium?.name || ''))) {
    selected = { filename, analysis, stadium };
  }
}

console.log('[challenge-stadium] analyzed matches[0].stadium: ' + JSON.stringify(inspected));

if (!selected) {
  throw new Error('Could not find the x3 do jojos stadium in matches[0].stadium. Inspected: ' + JSON.stringify(inspected));
}

assert.ok(Array.isArray(selected.stadium.vertexes) && selected.stadium.vertexes.length,
  'x3 do jojos stadium must retain its vertices.');
assert.ok(Array.isArray(selected.stadium.segments) && selected.stadium.segments.length,
  'x3 do jojos stadium must retain its segments.');

const payload = {
  source: 'analyzeReplay > matches[0].stadium',
  replay: selected.filename,
  matchIndex: 0,
  stadium: selected.stadium,
  challengeField: { halfWidth: 550, halfHeight: 240, goalHalfHeight: 80 }
};

await mkdir(outputDirectory, { recursive: true });
await writeFile(outputFile, JSON.stringify(payload), 'utf8');
console.log('[challenge-stadium] wrote ' + outputFile + ' from ' + selected.filename + ' (' +
  selected.stadium.vertexes.length + ' vertices, ' + selected.stadium.segments.length + ' segments).');
