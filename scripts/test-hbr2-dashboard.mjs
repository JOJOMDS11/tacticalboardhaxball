import vm from "node:vm";
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';

const html = await fs.readFile(new URL('../public/hbr2-modelos.html', import.meta.url), 'utf8');

const dashboardScript = html.split('<script>')
  .map(script => script.split('</script>')[0])
  .find(script => script.includes('const CHALLENGE_VERSIONS'));
assert.ok(dashboardScript, 'the dashboard controller must be present');
assert.doesNotThrow(() => new vm.Script(dashboardScript), 'the dashboard JavaScript must parse before deployment');

assert.match(html, /18:00 · Novo desafio diário/);
assert.match(html, /22:00 · Preparação das jogadas da semana/);
assert.match(html, /id="dailyChallengeLink"/);
assert.match(html, /id="newBetaCard"/, "the dashboard must include a dedicated next-Beta banner");
assert.match(html, /id="newBetaSelfAssessment"/, "the latest THOR self-assessment must be displayed");
assert.match(html, /id="reportModal"/, "the report must open inside the dashboard");
assert.match(html, /id="reportModalContent"/, "the report popout must show the fetched markdown");
assert.match(html, /async function openReport\(date\)/, "the selected version report must load in the popout");
assert.match(html, /node\("button", "report-open", "Relatório ↗"\)/, "Relatório must be a modal button instead of an external tab");
assert.match(html, /reportClose/, "the report popout must have a close control");
assert.match(html, /card\.hidden = version < 1/, "the current V1 assessment must be visible before V2 exists");
assert.match(html, /function renderNewBeta\(index\)/);
assert.match(html, /NOVA BETA DO THOR/);
assert.match(html, /newEvidenceItems/);
assert.match(html, /id="logoutBtn"/, "the protected dashboard must expose logout");
assert.match(html, /\/hbr2-desafio\/versions\.json/);
assert.match(html, /function renderDailyChallenge\(index\)/);
assert.match(html, /function renderTechnicalProgress\(model, report(?:, technicalSummary = null)?\)/);
assert.match(html, /technicalProgressFill/);
assert.match(html, /technicalTargetMarker/);
assert.match(html, /id="technicalRefreshBtn"/, "the technical panel must have its own published-data refresh control");
assert.match(html, /tecnica\/summary\.json/, "the dashboard must also fetch the separately published technical summary");
assert.match(html, /technicalTargetProgressValue/, "the dashboard must show progress as a share of the 80% target");
assert.match(html, /addEventListener\("click", refreshTechnicalProgress\)/, "the technical refresh control must only refetch published technical JSON");
assert.match(html, /id="understandingPanel"/, "the dashboard must show observed knowledge and validated tactical understanding");
assert.match(html, /id="observedCoverageValue"/, "the dashboard must distinguish observed domain coverage");
assert.match(html, /id="verifiedUnderstandingValue"/, "validated understanding must be a separate metric");
assert.match(html, /id="playJudgmentAccuracyValue"/, "the dashboard must show provisional play-judgment accuracy");
assert.match(html, /id="playerEvaluationAccuracyValue"/, "the dashboard must show player-performance classification accuracy");
assert.match(html, /classification\.playJudgment/, "the dashboard must render held-out play classification metrics");
assert.match(html, /classification\.playerPerformance/, "the dashboard must render held-out player classification metrics");
assert.match(html, /understanding\/summary\.json/, "the dashboard must read the published understanding audit");
assert.match(html, /understanding\/latest\.json/, "the dashboard must resolve the latest independent understanding audit");
assert.match(html, /loadLatestUnderstanding\(\)/, "the dashboard must load the audit independently from the selected candidate date");
assert.doesNotMatch(html, /rawUrl\(date, "understanding\/summary\.json"\)/, "the dashboard must not request an audit under a candidate date that may not exist");
assert.match(html, /renderUnderstandingAudit\(understandingSummary, model, technicalReport\)/, "the selected version must render the latest audit and its technical metrics");
assert.match(html, /refresh\(\{ preferLatest: true \}\)/, "manual refresh must move to the latest published version");
assert.match(html, /Esta acurácia não representa o percentual de entendimento tático/, "technical accuracy must not be presented as Haxball understanding");

assert.match(html, /minimumDistinctMatches\) \|\| 50/);
assert.match(html, /minimumValidationMatches\) \|\| 10/);
assert.match(html, /minimumLabeledEvents\) \|\| 1000/);
assert.match(html, /minimumValidationEvents\) \|\| 100/);
assert.match(html, /state\.cache\.clear\(\)/, 'manual refresh must invalidate same-day cached JSON');
assert.match(html, /let refreshInProgress = false/, 'dashboard refreshes must not overlap');
assert.match(html, /window\.setInterval\(\(\) => \{ if \(!document\.hidden\) refresh\(\{ preferLatest: false \}\); \}, 60000\)/, 'an open dashboard must refresh the current selection every minute while visible');
assert.match(html, /document\.addEventListener\("visibilitychange"/, 'the dashboard must refresh when the tab becomes visible again');
assert.match(html, /getJson\(CHALLENGE_VERSIONS\)/);
assert.doesNotMatch(html, /api\.github\.com\/repos\/.*\/contents\/modelos-desafio/, 'refresh must not list the GitHub Contents API');
assert.doesNotMatch(html, /api\/challenge\/.*(train|benchmark|prepare)/, 'dashboard refresh must not start VPS training or generation');

const manifest = JSON.parse(await fs.readFile(new URL('../public/hbr2-desafio/versions.json', import.meta.url), 'utf8'));
assert.ok(manifest.latest && manifest.latest.date && manifest.latest.path, 'the published daily-player manifest must expose the latest playable HTML');
assert.ok(manifest.latest.version >= 1, 'the manifest must expose the Beta version number');
console.log('HBR2 dashboard schedule, static refresh and neural progress checks passed.');
