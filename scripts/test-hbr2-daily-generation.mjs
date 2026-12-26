import assert from 'node:assert/strict';
import { generateDailyScenarios, validateScenarioArtifact } from '../worker/hbr2-challenge-engine.mjs';

const result=await generateDailyScenarios({
  date:'2026-12-27',
  seed:'hbr2-ci-daily-pack-2026-12-27',
  budgetMs:450,
  maxCandidates:6,
  used:[],
  knowledge:{
    sourceReplayCount:4,
    acceptedMatchCount:5,
    motifs:{local_overload:1105,pressure_attraction:31,off_ball_run:31,third_player_combination:0,wall_pass:3,switch_of_play:0,press_escape:0}
  }
});
assert.equal(result.ok,true,'o gerador precisa obter cinco cenários válidos: '+JSON.stringify(result.failures||[]));
assert.equal(result.scenarioCount,5);
assert.equal(result.scenarios.length,5);
assert.equal(validateScenarioArtifact(result),true,'o pacote precisa passar pela reprodução física completa');
assert.equal(result.scenarios.filter(s=>s.sourceMode==='original_synthetic').length,5);
assert.equal(result.scenarios.filter(s=>s.solution.actions.filter(a=>a.type==='shoot').length===1).length,5);
assert.equal(new Set(result.scenarios.map(s=>s.fingerprint)).size,5);
assert.ok(result.scenarios.every(s=>s.learningContext.lowConfidence===true),'dados com menos de 50 partidas devem ser marcados como baixa confiança');
assert.ok(new Set(result.scenarios.map(s=>s.solution.passCount)).size>1,'a IA deve variar a quantidade de passes');
assert.ok(new Set(result.scenarios.map(s=>s.solution.movementCount)).size>1,'a IA deve variar a quantidade de movimentos');
console.log(JSON.stringify({
  ok:true,
  scenarios:result.scenarioCount,
  originalSynthetic:result.provenance.originalSynthetic,
  adapted:result.provenance.replayInspiredAdapted,
  learningConfidence:result.scenarios.map(s=>s.learningContext.lowConfidence?'low':'review'),
  passes:result.scenarios.map(s=>s.solution.passCount),
  movements:result.scenarios.map(s=>s.solution.movementCount),
  shots:result.scenarios.map(s=>s.solution.shotCount),
  fullReplayValidation:result.validation.allGoalsConfirmed
},null,2));
