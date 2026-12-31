import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { buildDailyCandidateHtml, buildDailySummary, renderThorSelfAssessment, buildThorReflection, renderThorReflection } from '../worker/hbr2-model-cycle.mjs';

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

const futureShotWait = "const esperando=!!kickOrder&&kickOrder.t==='passe'&&!isTabela(o)&&kicked===0&&!!o.mv[kickOrder.i]&&dist(s.a[kickOrder.i],o.mv[kickOrder.i])>8;";
assert.ok(html.includes(futureShotWait), 'generated HBR2 candidates must keep the current pass-only movement wait');
// Regressao 31/12: template atual da VPS tem !o.pos?.[kickOrder.i] a mais;
// gerador rejeitava como ausente/duplicada e model-cycle nao criava latest.
const currentPosWait = "const esperando=!!kickOrder&&kickOrder.t==='passe'&&!isTabela(o)&&kicked===0&&!o.pos?.[kickOrder.i]&&!!o.mv[kickOrder.i]&&dist(s.a[kickOrder.i],o.mv[kickOrder.i])>8;";
const posTemplate = template.replace(futureShotWait, currentPosWait);
assert.notEqual(posTemplate, template, 'pos regression fixture must differ from base template');
const posHtml = buildDailyCandidateHtml(posTemplate, candidate, 31, 'https://18.116.232.141.sslip.io', summary);
assert.equal(posHtml.split(currentPosWait).length - 1, 1, 'current VPS template wait must be preserved exactly once');
assert.match(posHtml, /CRIAR JOGADOR/);
// Regressao 31/12: template atual da VPS ja vem sem o gate de login do
// playtest (0 ocorrencias); gerador nao pode exigir o trecho velho.
const loginGate = "   await Promise.race([ensureChallengeIdentity(),\n    new Promise((_,rej)=>setTimeout(()=>rej(new Error('timeout')),5000))]);\n   if(!challengeIdentity?.token)throw new Error('sem identidade');\n";
assert.equal(template.split(loginGate).length - 1, 1, 'login gate fixture must exist in base template');
const noLoginTemplate = template.replace(loginGate, '');
const noLoginHtml = buildDailyCandidateHtml(noLoginTemplate, candidate, 32, 'https://18.116.232.141.sslip.io', summary);
assert.equal(noLoginHtml.includes("throw new Error('sem identidade')"), false);
assert.match(noLoginHtml, /api\/challenge\/hbr2-playtest\/scenario/);
assert.match(noLoginHtml, /CRIAR JOGADOR/);

// Regressao 31/12: wording novo do say() na VPS (resumo esperado1 achado0),
// ja-transformado e duplicado/desconhecido barrando.
const oldSay = "say((GEN.hbr2?'THOR · ':'')+GEN.name+' · '+GEN.passCount+' passe(s) · '+\n  GEN.movementCount+' movimento(s) · próximo já engatilhado.');";
assert.equal(template.split(oldSay).length - 1, 1);
for (const variant of [
  "say('THOR gerou '+GEN.name+' com '+GEN.sol.length+' etapas.');",
  "say('HBR2 V'+window.HBR2_DAILY_CANDIDATE.version+' · '+GEN.name+' · playtest.');window.HBR2RefreshSummary?.();"
]) {
  const out = buildDailyCandidateHtml(template.replace(oldSay, variant), candidate, 33, 'https://18.116.232.141.sslip.io', summary);
  assert.equal(out.split('window.HBR2RefreshSummary?.();').length - 1, 1);
  assert.match(out, /CRIAR JOGADOR/);
}
assert.throws(() => buildDailyCandidateHtml(
  template.replace(oldSay, oldSay + "\n " + oldSay), candidate, 33, 'https://x', summary), /atualizar resumo/);
// Wording desconhecido/ausente nao barra mais; so duplicado barra.
assert.match(buildDailyCandidateHtml(
  template.replace(oldSay, "say('sem nome');"), candidate, 33, 'https://x', summary), /CRIAR JOGADOR/);
// Ja transformado seguro: cenario/validacao/API/patches nao reaplicam.
let transformed = template
  .replace("challengeApi('/api/challenge/infinite/scenario',{method:'POST',body:{}})",
    "challengeApi('/api/challenge/hbr2-playtest/scenario',{method:'POST',body:{candidateModelDate:window.HBR2_DAILY_CANDIDATE.date}})")
  .replace("response?.source!=='HBR2'",
    "response?.source!=='HBR2_PLAYTEST'||response?.learning?.modelDate!==window.HBR2_DAILY_CANDIDATE.date||response?.learning?.modelId!==window.HBR2_DAILY_CANDIDATE.modelId||response?.learning?.modelStatus!=='candidate'")
  .replace("async function initChallengeRanking(){\n  if(!challengeApiBase)",
    "async function initChallengeRanking(){\n  if(window.HBR2_DAILY_CANDIDATE)return;\n  if(!challengeApiBase)");
transformed = transformed.replace(/get\('api'\)\|\|(''|'https:[^']*')/, "get('api')||window.HBR2_DAILY_API_BASE__||''");
const transformedHtml = buildDailyCandidateHtml(transformed, candidate, 34, 'https://18.116.232.141.sslip.io', summary);
assert.equal(transformedHtml.split('if(window.HBR2_DAILY_CANDIDATE)return;').length - 1, 1);
assert.equal(transformedHtml.split("api/challenge/hbr2-playtest/scenario").length - 1, 1);

// Regressao 31/12 (abrir direto esperado1 achado0): TODOS os labels
// replaceHtml* toleram ausencia do trecho (template VPS muda de wording),
// um a um e todos juntos; duplicado continua barrando.
const apiLineFixture = template.split('\n').find(line => line.startsWith('const challengeApiBase='));
const patchTrechos = [
  ['goleiro avançando com a posse', 'if(i===0)target=goalkeeperTarget(b,ballPath,s.own!=null?s.a[s.own]:null,p);'],
  ['seletor de ponta das linhas', "$('c').onpointerdown=e=>"],
  ['controle para mover linhas', "const say=t=>$('msg').textContent=t;"],
  ['arrastar ponta da linha pelo mouse', "const p=pt(e);$('c').setPointerCapture(e.pointerId);"],
  ['faixa experimental', '</div>\n<div class="r" id="top"></div>'],
  ['API fallback', apiLineFixture],
  ['remover login do playtest', loginGate],
  ['requisição do cenário playtest', "challengeApi('/api/challenge/infinite/scenario',{method:'POST',body:{}})"],
  ['validação da origem candidata', "response?.source!=='HBR2'"],
  ['atualizar resumo após gerar jogada', oldSay],
  ['desativar ranking', 'async function initChallengeRanking(){\n  if(!challengeApiBase)'],
  ['bloquear início ranqueado', 'function startChallengeRankedRun(board){\n  challengeRunId=null;'],
  ['bloquear envio de pontos', 'async function finishChallengeRankedRun(score,wins,hardMode){\n  const runId=await challengeRunPromise;'],
  ['corrigir jogar novamente', "$('retry').onclick=()=>{close();if(DIA)"],
  ['novo playtest após vitória', "$('again').onclick=()=>{if(DIA)"],
  ['próxima jogada playtest', "$('nx').onclick=()=>{if(DIA)"],
  ['abrir direto no playtest', 'lives=3;load();void initChallengeRanking();'],
  ['ordem de movimento antes do chute', futureShotWait]
];
for (const [label, trecho] of patchTrechos) {
  assert.equal(template.split(trecho).length - 1, 1, 'fixture 1x: ' + label);
  const out = buildDailyCandidateHtml(template.replace(trecho, ''), candidate, 35, 'https://x', summary);
  assert.match(out, /hbr2-candidate-banner/, 'banner sem trecho: ' + label);
  assert.match(out, /CRIAR JOGADA/, 'criar jogada sem trecho: ' + label);
  assert.match(out, /CRIAR JOGADOR/, 'criar jogador sem trecho: ' + label);
  assert.match(out, /hbr2NewPlaytestScenario/, 'boot sem trecho: ' + label);
}
let semTodos = template;
for (const [, trecho] of patchTrechos) semTodos = semTodos.replace(trecho, '');
const semTodosHtml = buildDailyCandidateHtml(semTodos, candidate, 36, 'https://x', summary);
assert.match(semTodosHtml, /hbr2-candidate-banner/);
assert.match(semTodosHtml, /CRIAR JOGADA/);
assert.match(semTodosHtml, /hbr2NewPlaytestScenario/);
// Boot variante VPS (espacos/sem void) tambem abre direto.
const bootVariante = buildDailyCandidateHtml(
  template.replace('lives=3;load();void initChallengeRanking();', 'load(); initChallengeRanking();'),
  candidate, 37, 'https://x', summary);
assert.match(bootVariante, /hbr2NewPlaytestScenario/);
// Duplicado barra: abrir direto, faixa, cenario.
for (const trecho of ['lives=3;load();void initChallengeRanking();',
    '</div>\n<div class="r" id="top"></div>',
    "challengeApi('/api/challenge/infinite/scenario',{method:'POST',body:{}})"]) {
  assert.throws(() => buildDailyCandidateHtml(
    template.replace(trecho, trecho + '\n' + trecho), candidate, 38, 'https://x', summary));
}

assert.ok(html.includes('function goalkeeperTarget(b,path,carrier=null,keeper=null)'), 'generated THOR challenges must make the goalkeeper rush from its line when the carrier advances');
assert.ok(html.includes('goalkeeperTarget(b,ballPath,s.own!=null?s.a[s.own]:null,p)'), 'the live carrier and current goalkeeper position must drive goalkeeper movement');
assert.ok(html.includes('function beginActionEndpointDrag(p)'), 'generated challenges must allow grabbing the endpoint of an action line directly');
assert.ok(html.includes('if(!mode&&beginActionEndpointDrag(p))return;'), 'a mouse drag starting at the line endpoint must edit that action');
assert.ok(html.includes("k.kind==='passe'?'#35d9ff':'#ff48c4'"), 'pass and shot trajectories must use stable action colors');
assert.ok(
  html.includes("line(de,[m.x,m.y],'#ffe14a',1)") ||
  html.includes("line([s.a[i].x,s.a[i].y],[m.x,m.y],'#ffe14a',1)"),
  'movement lines must use the movement color, including dependent receive-and-run origins'
);

assert.match(html, /Desafio HBR2 V1/);
assert.match(html, /THOR · LABORATÓRIO PRIVADO V1 · SÓ ADM/);
assert.match(html, /noindex,nofollow/);
assert.match(html, /hbr2-summary-grid/);
assert.ok(html.indexOf('id="jojoLanguageBar"')>=0&&html.indexOf('id="jojoLanguageBar"')<html.indexOf('id="hbr2-candidate-banner"'), 'the candidate summary must be inserted after the language selector without removing it');
assert.match(html, /assets\/flags\/br\.svg[\s\S]*assets\/flags\/us\.svg[\s\S]*assets\/flags\/tr\.svg[\s\S]*assets\/flags\/es\.svg/, 'all four language flag icons must remain in the candidate HTML');
assert.match(html, /O que a HBR2 aprendeu/);
assert.match(html, /Jogadas geradas neste playtest/);
assert.match(html, /Atualizar resumo/);
// Latest estilo v25 (31/12): campo primeiro, box THOR do lado aberto,
// resumo do laboratorio recolhido embaixo, criar jogada/jogador junto ao campo.
assert.match(html, /id="hbr2-summary-details"/);
assert.ok(!html.includes('<details id="hbr2-summary-details" open'), 'lab summary must not start giant/open pushing the field down');
assert.match(html, /layout\.after\(banner\)/);
assert.match(html, /top\.after\(layout\)/);
assert.match(html, /classList\.remove\("painelThorFechado"\)/);
assert.match(html, /overflow-x:hidden!important/);
assert.match(html, /grid-template-columns:minmax\(0,1fr\) 340px!important/);
assert.match(html, /CRIAR JOGADA/);
assert.match(html, /CRIAR JOGADOR/);
assert.match(html, /bar\.after\(row\)/);
assert.ok(!/thorLabAcoesCampo\{[^}]*position:fixed/.test(html), 'criar jogador must sit by the field, not fixed in a corner');
assert.match(html, /Maior dificuldade dele/);
assert.match(html, /Pede uma jogada pro THOR/);
assert.match(html, /THOR, responde/);
assert.match(html, /hbr2-playtest\/summary/);
assert.match(html, /api\/challenge\/hbr2-playtest\/scenario/);
assert.match(html, /response\?\.source!=='HBR2_PLAYTEST'/);
assert.match(html, /response\?\.learning\?\.modelId!==window\.HBR2_DAILY_CANDIDATE\.modelId/);
assert.match(html, /response\?\.learning\?\.modelStatus!=='candidate'/);
assert.match(html, /hbr2NewPlaytestScenario/);
assert.match(html, /\"rollbackSupport\":\{\"schemaVersion\":1,\"checkpointPolicy\":\"before_each_move\",\"restoresExactStep\":true,\"cleanRestore\":true,\"adminControls\":true\}/, 'every generated daily candidate must declare the step-rollback contract');
assert.ok(html.includes('function hbr2CaptureCheckpoint(drawing)'), 'the generated candidate must capture the real state before a move');
assert.ok(html.includes('if(window.HBR2_DAILY_CANDIDATE)hbr2CaptureCheckpoint(order)'), 'each attempted move must save its checkpoint before simulation');
assert.ok(html.includes('function hbr2RestoreCheckpoint(checkpoint,clearDrawing=false)'), 'the generated candidate must restore the precise checkpoint');
assert.ok(html.includes('o=clearDrawing?empty():copia(checkpoint.drawing)'), 'the generated candidate must support both preserved and clean drawings');
assert.ok(html.includes("event.data?.type!=='HBR2_DEBUG_ACTION'"), 'the generated candidate must receive the admin lab restore actions');
assert.ok(html.includes("if(['1','2','3'].includes(key))"), 'the generated candidate must retain the step hotkeys');
assert.ok(html.includes("if(key==='r')"), 'the generated candidate must retain the failure hotkey');
assert.ok(html.includes('prepareRollbackHistory:'), 'the daily template must carry the rollback browser-test fixture into future candidates');
assert.match(template, /id="repeatSame" hidden>↻ Repetir esta jogada<\/button>/, 'the challenge template must carry same-scenario replay into future candidates');
assert.match(html, /\$\('repeatSame'\)\.hidden=!\(window\.HBR2_DAILY_CANDIDATE&&finalInfinite&&GEN\?\.hbr2&&!GEN\?\.won\)/, 'the challenge template must reveal same-scenario replay only after a failed experimental HBR2 run');
assert.match(html, /\$\('repeatSame'\)\.onclick=\(\)=>\{if\(!window\.HBR2_DAILY_CANDIDATE\|\|n!==5\|\|DIA\|\|!GEN\?\.hbr2\)return/, 'the replay control must be restricted to the secret HBR2 playtest');
assert.match(html, /challengeRunFinished=true;load\(\);say\('Repetindo a mesma jogada HBR2:/, 'replay must restore the same scenario without ranking activity');
const latest = await fs.readFile(new URL('../public/hbr2-desafio/latest.html', import.meta.url), 'utf8');
// latest.html hoje e loader privado: busca maior versao publicada na API.
assert.match(latest, /api\/thor-review\/lab\/versions/);
assert.match(latest, /api\/thor-review\/lab\/latest/);
assert.match(latest, /Sessão de adm expirada/);
const experimentalV1 = await fs.readFile(new URL('../public/hbr2-desafio/2026-12-26-v1.html', import.meta.url), 'utf8');
assert.ok(experimentalV1.includes('const esperando=!!kickOrder&&kicked===0&&!!o.mv[kickOrder.i]&&dist(s.a[kickOrder.i],o.mv[kickOrder.i])>8;'), 'dated HBR2 V1 keeps its historical future-point shot origin');
assert.match(experimentalV1, /\$\('repeatSame'\)\.hidden=!\(window\.HBR2_DAILY_CANDIDATE&&finalInfinite&&GEN\?\.hbr2&&!GEN\?\.won\)/, 'the exact V1 page must show replay only after a failed candidate playtest');
assert.match(experimentalV1, /\$\('repeatSame'\)\.onclick=\(\)=>\{if\(!window\.HBR2_DAILY_CANDIDATE\|\|n!==5\|\|DIA\|\|!GEN\?\.hbr2\)return/);
assert.match(experimentalV1, /hbr2ResetCheckpoints\(\);close\(\);lives=3;streak=0;infiniteScore=0;infiniteWins=0;challengeRunId=null;challengeRunPromise=Promise\.resolve\(null\);challengeRunFinished=true;load\(\)/, 'V1 replay must reset only the playtest checkpoint/run state and never submit ranking points');
assert.ok(experimentalV1.includes('hbr2CaptureCheckpoint(order)'), 'the published V1 must keep a checkpoint for every attempted step');
assert.ok(experimentalV1.includes('function hbr2RestoreCheckpoint(checkpoint,clearDrawing=false)'), 'the published V1 must expose the checkpoint restore behavior');
assert.ok(experimentalV1.includes('prepareRollbackHistory:'), 'the published V1 must retain the browser-test fixture');

assert.match(html, /HBR2RefreshSummary/);
assert.match(html, /if\(window\.HBR2_DAILY_CANDIDATE\)return/);
assert.match(html, /if\(window\.HBR2_DAILY_CANDIDATE\)\{challengeRunId=null/);
assert.match(html, /if\(window\.HBR2_DAILY_CANDIDATE\)return null/);
assert.match(html, /#challenge-ranking,#rankBtn/);
assert.match(html, /https:\/\/18\.116\.232\.141\.sslip\.io/);
assert.equal(summary.acceptedMatchCount, 7);
assert.equal(summary.sourceReplayCount, 5);
assert.equal(summary.benchmark.candidate.uniqueFingerprints, 6);
assert.equal(summary.assessment.improved, false, "the summary must not claim improvement without benchmark proof");
assert.equal(summary.comparison.newEvidenceItems.length, 0);
assert.match(summary.selfAssessment, /Nenhum padrão tático novo comprovado/);
assert.match(summary.selfAssessment, /Não recomendo promover a candidata/);
const selfAssessment = renderThorSelfAssessment(candidate, comparison, {
  status: "sem_novas_evidencias",
  approvalEligible: false,
  baseline: {
    attempts: 6, generated: 6, averagePasses: 2.5, averageMovements: 5.167,
    categoryDiversity: 3, technicalGuidanceShare: 0, threePlayerShare: 1,
    samples: Array.from({length: 6}, (_, index) => ({ index, fingerprint: "same-" + index }))
  },
  proposed: {
    attempts: 6, generated: 6, averagePasses: 2.833, averageMovements: 5.667,
    categoryDiversity: 4, technicalGuidanceShare: 1, threePlayerShare: 1,
    samples: Array.from({length: 6}, (_, index) => ({ index, fingerprint: index === 1 ? "new-one" : "same-" + index }))
  },
  qualityScore: { baseline: 0.95, proposed: 0.9667 }
});
assert.match(selfAssessment, /5 repetiram exatamente o desenho da referência/);
assert.match(selfAssessment, /meta de 85% de jogadas originais/);
const reflection = buildThorReflection(candidate, comparison, {
  status: "sem_novas_evidencias", approvalEligible: false,
  baseline: {
    attempts: 6, generated: 6, successRate: 1, averagePasses: 2.5, averageMovements: 5.167,
    categoryDiversity: 3, technicalGuidanceShare: 0, threePlayerShare: 1,
    samples: Array.from({length: 6}, (_, index) => ({ index, fingerprint: "same-" + index }))
  },
  proposed: {
    attempts: 6, generated: 6, successRate: 1, averagePasses: 2.833, averageMovements: 5.667,
    categoryDiversity: 4, technicalGuidanceShare: 1, threePlayerShare: 1,
    samples: Array.from({length: 6}, (_, index) => ({ index, fingerprint: index === 1 ? "new-one" : "same-" + index }))
  }
});
assert.equal(reflection.opinions.movement.verdict, "promissora_mas_nao_comprovada");
assert.equal(reflection.opinions.originality.verdict, "repeticao_acima_do_aceitavel");
assert.equal(reflection.revisions.length, 0);
assert.match(renderThorReflection(reflection), /O que considero crítico ou ruim/);
assert.match(renderThorReflection(reflection), /5\/6 cenários/);
const priorReflection = {
  date: "2026-12-25",
  opinions: {
    ...reflection.opinions,
    movement: { verdict: "em_revisao_por_sinal_de_regressao", reason: "opinião antiga de teste" }
  }
};
const laterReflection = buildThorReflection({
  ...candidate, date: "2026-12-27", acceptedMatchCount: 60,
  dataQuality: { confidence: "média", minimumSuggestedMatches: 50 }
}, comparison, {
  status: "sem_novas_evidencias", approvalEligible: false,
  baseline: { attempts: 6, generated: 6, successRate: 1, averagePasses: 2, averageMovements: 4, categoryDiversity: 3, technicalGuidanceShare: 0, threePlayerShare: 1 },
  proposed: { attempts: 6, generated: 6, successRate: 1, averagePasses: 2, averageMovements: 4.5, categoryDiversity: 3, technicalGuidanceShare: 1, threePlayerShare: 1 }
}, priorReflection);
assert.ok(laterReflection.revisions.some(item => item.topic === "movement" && item.previous === "em_revisao_por_sinal_de_regressao" && item.current === "favoravel_com_evidencia_ainda_limitada"));
assert.match(renderThorReflection(laterReflection), /eu classificava como/);
assert.match(selfAssessment, /soluções válidas 6\/6 → 6\/6/);
const improvedSummary = buildDailySummary(candidate, {
  hasNewEvidence: true,
  newEvidence: [{ feature: "passes.terceiro homem", previous: 0, current: 2, delta: 2 }],
  increased: [{ feature: "movement.apoio", previous: 10, current: 14, delta: 4 }],
  decreased: [],
  unchanged: 17
}, {
  status: "melhora_detectada",
  improved: true,
  approvalEligible: true,
  reason: "O benchmark encontrou melhora mensurável.",
  baseline: { attempts: 6, generated: 5, successRate: 5 / 6, uniqueFingerprints: 5, uniqueFingerprintShare: 5 / 6, averagePasses: 1.2, averageMovements: 2, multiPassShare: 0.4, threePlayerShare: 0.8, categoryDiversity: 2, exactlyOneShotShare: 1 },
  proposed: { attempts: 6, generated: 6, successRate: 1, uniqueFingerprints: 6, uniqueFingerprintShare: 1, averagePasses: 1.5, averageMovements: 2.2, multiPassShare: 0.7, threePlayerShare: 1, categoryDiversity: 3, exactlyOneShotShare: 1 }
});
assert.equal(improvedSummary.assessment.improved, true);
assert.equal(improvedSummary.comparison.newEvidenceItems[0].feature, "passes.terceiro homem");
assert.equal(improvedSummary.benchmark.candidate.threePlayerShare, 1);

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
const summaryService = await fs.readFile(new URL('../deploy/systemd/jojo-hbr2-model-summary.service', import.meta.url), 'utf8');
const cycleWorker = await fs.readFile(new URL('../worker/hbr2-model-cycle.mjs', import.meta.url), 'utf8');
assert.match(cycleWorker, /if \(command === 'summary'\) return summarize\(date\);/);
assert.match(summaryService, /hbr2-model-cycle\.mjs summary/);
assert.match(summaryService, /EnvironmentFile=-\/etc\/default\/jojo-hbr2-model-cycle/);
assert.match(installer, /jojo-hbr2-model-summary\.service/);
assert.match(installer, /d:u:www-data:r-x/);
assert.match(installer, /setfacl -R -m u:www-data:r-X/);

console.log('HBR2 daily anonymous playtest HTML/API checks passed.');
