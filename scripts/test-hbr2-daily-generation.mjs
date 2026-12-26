import assert from 'node:assert/strict';
import { generateDailyScenarios, validateScenarioArtifact } from '../worker/hbr2-challenge-engine.mjs';

const result=await generateDailyScenarios({
  date:'2026-12-27',
  seed:'hbr2-ci-daily-pack-2026-12-27',
  budgetMs:450,
  maxCandidates:6,
  used:[]
});
assert.equal(result.ok,true,'o gerador precisa obter cinco cenários válidos: '+JSON.stringify(result.failures||[]));
assert.equal(result.scenarioCount,5);
assert.equal(result.scenarios.length,5);
assert.equal(validateScenarioArtifact(result),true,'o pacote precisa passar pela reprodução física completa');
assert.equal(result.scenarios.filter(s=>s.sourceMode==='original_synthetic').length,5);
assert.equal(result.scenarios.filter(s=>s.solution.actions.filter(a=>a.type==='shoot').length===1).length,5);
assert.equal(new Set(result.scenarios.map(s=>s.fingerprint)).size,5);
console.log(JSON.stringify({
  ok:true,
  scenarios:result.scenarioCount,
  originalSynthetic:result.provenance.originalSynthetic,
  adapted:result.provenance.replayInspiredAdapted,
  passes:result.scenarios.map(s=>s.solution.passCount),
  movements:result.scenarios.map(s=>s.solution.movementCount),
  shots:result.scenarios.map(s=>s.solution.shotCount),
  fullReplayValidation:result.validation.allGoalsConfirmed
},null,2));
