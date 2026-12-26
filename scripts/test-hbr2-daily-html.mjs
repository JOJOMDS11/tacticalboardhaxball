import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { buildDailyCandidateHtml, buildDailySummary } from '../worker/hbr2-model-cycle.mjs';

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
  },
  sourceReplayCount: 5,
  acceptedMatchCount: 7,
  dataQuality: { confidence: 'baixa', minimumSuggestedMatches: 50 }
};

const comparison = {
  hasNewEvidence: false,
  newEvidence: [],
  increased: [],
  decreased: [],
  unchanged: 19
};
const evaluation = {
  status: 'sem_novas_evidencias',
  approvalEligible: false,
  baseline: { attempts: 6, generated: 5, uniqueFingerprints: 5, averagePasses: 1.2, averageMovements: 2 },
  proposed: { attempts: 6, generated: 6, uniqueFingerprints: 6, averagePasses: 1.5, averageMovements: 2.2 }
};
const summary = buildDailySummary(candidate, comparison, evaluation);
const html = buildDailyCandidateHtml(template, candidate, 1, 'https://18.116.232.141.sslip.io', summary);

assert.match(html, /Desafio HBR2 V1/);
assert.match(html, /HBR2 · V1 EXPERIMENTAL · PLAYTEST/);
assert.match(html, /não cria conta, não registra pontuação e não participa do ranking/);
assert.match(html, /hbr2-summary-grid/);
assert.match(html, /O que a HBR2 aprendeu/);
assert.match(html, /Jogadas geradas neste playtest/);
assert.match(html, /Atualizar resumo/);
assert.match(html, /hbr2-playtest\/summary/);
assert.match(html, /api\/challenge\/hbr2-playtest\/scenario/);
assert.match(html, /response\?\.source!=='HBR2_PLAYTEST'/);
assert.match(html, /response\?\.learning\?\.modelId!==window\.HBR2_DAILY_CANDIDATE\.modelId/);
assert.match(html, /response\?\.learning\?\.modelStatus!=='candidate'/);
assert.match(html, /hbr2NewPlaytestScenario/);
assert.match(template, /id="repeatSame" hidden>↻ Repetir esta jogada<\/button>/, 'the challenge template must carry same-scenario replay into future candidates');
assert.match(html, /\$\('repeatSame'\)\.hidden=!\(window\.HBR2_DAILY_CANDIDATE&&finalInfinite&&GEN\?\.hbr2\)/, 'the candidate must reveal replay only after an HBR2 loss');
assert.match(html, /GEN\.won=false;challengeRunId=null;challengeRunPromise=Promise\.resolve\(null\);challengeRunFinished=true;close\(\);load\(\)/, 'replay must restore the same scenario without ranking activity');
assert.match(html, /HBR2RefreshSummary/);
assert.match(html, /if\(window\.HBR2_DAILY_CANDIDATE\)return/);
assert.match(html, /if\(window\.HBR2_DAILY_CANDIDATE\)\{challengeRunId=null/);
assert.match(html, /if\(window\.HBR2_DAILY_CANDIDATE\)return null/);
assert.match(html, /#challenge-ranking,#rankBtn/);
assert.match(html, /https:\/\/18\.116\.232\.141\.sslip\.io/);
assert.equal(summary.acceptedMatchCount, 7);
assert.equal(summary.sourceReplayCount, 5);
assert.equal(summary.benchmark.candidate.uniqueFingerprints, 6);

// The experimental copy reuses the official Bazinga physics and does not
// mutate its source HTML or the production challenge page.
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
assert.equal(template.includes('hbr2-playtest/scenario'), false);

const server = await fs.readFile(new URL('../server/rooms-server.js', import.meta.url), 'utf8');
assert.match(server, /url\.pathname === '\/api\/challenge\/hbr2-playtest\/summary'/);
assert.match(server, /url\.pathname === '\/api\/challenge\/hbr2-playtest\/scenario'/);
assert.match(server, /source: 'HBR2_PLAYTEST'/);
assert.match(server, /generatedCount: stats\.generatedCount/);
assert.match(server, /uniqueCount: stats\.uniqueCount/);
assert.match(server, /hbr2PlaytestRateLimits/);

const playtestRouteStart = server.indexOf("if (req.method === 'POST' && url.pathname === '/api/challenge/hbr2-playtest/scenario')");
const playtestRouteEnd = server.indexOf("if (req.method === 'POST' && url.pathname === '/api/challenge/infinite/scenario')", playtestRouteStart);
assert.ok(playtestRouteStart >= 0 && playtestRouteEnd > playtestRouteStart);
const playtestRoute = server.slice(playtestRouteStart, playtestRouteEnd);
assert.equal(playtestRoute.includes('challengeRanking.profileForToken'), false);
assert.equal(playtestRoute.includes('challengeRanking.finishRun'), false);

assert.match(server, /path\.join\(DATA_DIR, 'hbr2-playtest'/);
assert.equal(server.includes("path.join(HBR2_AGENT_DATA_DIR, 'hbr2-playtest'"), false);
const installer = await fs.readFile(new URL('../deploy/install-hbr2-model-cycle.sh', import.meta.url), 'utf8');
assert.match(installer, /d:u:www-data:r-x/);
assert.match(installer, /setfacl -R -m u:www-data:r-X/);

console.log('HBR2 daily anonymous playtest HTML/API checks passed.');
