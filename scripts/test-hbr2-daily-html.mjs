import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { buildDailyCandidateHtml } from '../worker/hbr2-model-cycle.mjs';

const template = await fs.readFile(new URL('../public/desafio-v13.html', import.meta.url), 'utf8');
const candidate = {
  schema: 'hbr2-tactical-model-v1',
  status: 'candidate',
  date: '2026-12-26',
  modelId: 'hbr2-2026-12-26-test',
  comparedTo: 'baseline-2026-12-26',
  approvalEligible: false,
  categories: {
    movement: {
      features: [
        { label: 'apoio', count: 2292, observed: true },
        { label: 'corrida sem bola', count: 58, observed: true }
      ]
    },
    passes: {
      features: [
        { label: 'tabelinha / devolução', count: 4, observed: true }
      ]
    }
  },
  generatorKnowledge: {
    schemaVersion: 1,
    sourceReplayCount: 5,
    acceptedMatchCount: 7,
    motifs: { local_overload: 2292, off_ball_run: 58, wall_pass: 4, press_escape: 2 }
  }
};

const html = buildDailyCandidateHtml(template, candidate, 1, 'https://18.116.232.141.sslip.io');
assert.match(html, /Desafio HBR2 V1/);
assert.match(html, /HBR2 · V1 EXPERIMENTAL/);
assert.match(html, /Não substitui o Desafio oficial/);
assert.match(html, /apoio: 2\.292/);
assert.match(html, /candidateModelDate:window\.HBR2_DAILY_CANDIDATE\.date/);
assert.match(html, /response\?\.source!=='HBR2_CANDIDATE'/);
assert.match(html, /response\?\.learning\?\.modelId!==window\.HBR2_DAILY_CANDIDATE\.modelId/);
assert.match(html, /response\?\.learning\?\.modelStatus!=='candidate'/);
assert.match(html, /HBR2_DAILY_API_BASE__/);
assert.match(html, /https:\/\/18\.116\.232\.141\.sslip\.io/);

// The candidate reuses the official Bazinga physics values; it does not tune
// physical constants from motif counts or modify the source HTML template.
for (const physicsValue of [
  'acceleration:0.11',
  'kickingAcceleration:0.083',
  'kickingDamping:0.96',
  'kickStrength:5',
  'damping:0.99',
  'bCoef:0.4'
]) {
  assert.ok(html.includes(physicsValue), 'missing Bazinga physics value: ' + physicsValue);
}
assert.equal(template.includes('hbr2-candidate-banner'), false);
assert.equal(template.includes('candidateModelDate:window.HBR2_DAILY_CANDIDATE.date'), false);

const server = await fs.readFile(new URL('../server/rooms-server.js', import.meta.url), 'utf8');
assert.match(server, /const candidateModelDate = String\(body\.candidateModelDate \|\| ''\)/);
assert.match(server, /candidateModel\?\.status === 'candidate'/);
assert.match(server, /responseSource = 'HBR2_CANDIDATE'/);
assert.match(server, /responseSource = 'HBR2'/);
assert.match(server, /source: responseSource/);

console.log('HBR2 daily experimental HTML checks passed.');
