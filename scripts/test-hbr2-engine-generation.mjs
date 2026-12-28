import assert from 'node:assert/strict';
import {
  generateInfiniteScenarioForAccount,
  replayScenarioSolution,
  validateBuildUpStartState,
  validateBazingaPlayerContactInvariant,
  HBR2_MINIMUM_BUILD_UP_PASSES,
  HBR2_MAXIMUM_BUILD_UP_PASSES,
  HBR2_MAXIMUM_MOVEMENT_ACTIONS,
  HBR2_MINIMUM_START_GOAL_DISTANCE,
  HBR2_STAGE_MOVEMENT_LIMIT_RANGE,
  HBR2_STAGE_PASS_LIMIT_RANGE,
  validateThorStageBudgets
} from '../worker/hbr2-challenge-engine.mjs';

// Fixture reproduces the compact tactical-memory contract consumed directly
// from /var/lib/jojo-hbr2-agent/tactical-knowledge.json. Counts are guidance,
// not labels or proof that the neural model has reached 80%.
const knowledge = {
  sourceReplayCount: 5,
  acceptedMatchCount: 7,
  motifs: {
    local_overload: 2292,
    pressure_attraction: 62,
    off_ball_run: 58,
    third_player_combination: 0,
    wall_pass: 4,
    switch_of_play: 0,
    press_escape: 2
  }
};
const physics = validateBazingaPlayerContactInvariant();
assert.equal(physics.ok, true, 'Bazinga player contact physics must remain intact');
assert.equal(HBR2_MINIMUM_BUILD_UP_PASSES, 1);
assert.equal(HBR2_MAXIMUM_BUILD_UP_PASSES, 3);
assert.equal(HBR2_MAXIMUM_MOVEMENT_ACTIONS, 5);
assert.equal(HBR2_MINIMUM_START_GOAL_DISTANCE, 650);
assert.deepEqual(HBR2_STAGE_MOVEMENT_LIMIT_RANGE, { minimum: 3, maximum: 5 });
assert.deepEqual(HBR2_STAGE_PASS_LIMIT_RANGE, { minimum: 1, maximum: 4 });

const outcomes = [];
const seeds = Number(process.env.SEEDS) || 10;
for (let index = 0; index < seeds; index++) {
  const diagnostics = {};
  const targetPasses = (index % 3) + 1;
  const result = await generateInfiniteScenarioForAccount({
    seed: 'thor-immediate-generation-regression-' + index,
    history: [],
    knowledge,
    budgetMs: 1100,
    totalBudgetMs: 7000,
    maxCandidates: 36,
    minimumPasses: HBR2_MINIMUM_BUILD_UP_PASSES,
    maximumPasses: HBR2_MAXIMUM_BUILD_UP_PASSES,
    targetPasses,
    diagnostics
  });
  outcomes.push({
    seed: index,
    targetPasses,
    ok: result.ok,
    resultMovementCount: result.ok ? result.scenario.solution.movementCount : 0,
    elapsedMs: Number(diagnostics.totalElapsedMs) || Number(diagnostics.elapsedMs) || 0,
    candidates: Number(diagnostics.candidatesEvaluated) || 0,
    tactics: diagnostics.templatesConsidered || [],
    failures: {
      pass: Number(diagnostics.passSearchFailed) || 0,
      possession: Number(diagnostics.possessionLostDuringBuildUp) || 0,
      shot: Number(diagnostics.shotSearchFailed) || 0,
      replay: Number(diagnostics.replayRejected) || 0,
      passReasons: diagnostics.passFailureReasons || {},
      passSamples: diagnostics.passFailureSamples || []
    }
  });
  assert.ok(outcomes.at(-1).candidates > 0, 'the bounded generator must evaluate candidates for each seed');
  assert.ok(outcomes.at(-1).tactics.length >= 6, 'the immediate search must span all six THOR-weighted tactic families');
  assert.ok(outcomes.at(-1).elapsedMs <= 7500, 'the generation request must stay within the 7-second budget plus one bounded simulation');
  if (result.ok) {
    const scenario = result.scenario;
    const start = validateBuildUpStartState(scenario.s);
    const replay = replayScenarioSolution(scenario, { minimumPasses: HBR2_MINIMUM_BUILD_UP_PASSES });
    assert.equal(start.ok, true, 'a published scenario must begin deep in the own half');
    assert.equal(replay.ok, true, 'every published solution must replay with active defense');
    assert.equal(scenario.solution.proof.goalConfirmed, true);
    assert.equal(scenario.solution.proof.defendersActive, true);
    assert.equal(scenario.solution.proof.replayed, true);
    assert.equal(scenario.solution.shotCount, 1);
    const passes = scenario.solution.orders.filter(order => order.k?.t === 'passe').length;
    const movements = scenario.solution.actions.filter(action => action.type === 'move').length;
    assert.equal(passes, targetPasses, 'the generated build-up must honor its selected pass count');
    assert.ok(passes >= 1 && passes <= 3, 'every scenario must use one to three passes');
    assert.ok(movements >= 1 && movements <= 5, 'every scenario must use one to five movement actions in total');
    assert.ok(scenario.solution.orders.every(order => Array.isArray(order.mv) && order.mv.length === 3));
    assert.equal(scenario.solution.orders.filter(order => order.k?.t === 'chute').length, 1);
    assert.equal(scenario.solution.shotCount, 1);
    assert.equal(validateThorStageBudgets(scenario.solution.orders, scenario.solution.stageBudgets), true, 'THOR must decide a legal 3-5 movement / 1-4 pass budget for every lance');
    assert.ok(scenario.solution.stageBudgets.every(budget => budget.decidedBy === 'THOR'));
  }
}

const valid = outcomes.filter(outcome => outcome.ok).length;
const observedPassCounts = [...new Set(outcomes.filter(outcome => outcome.ok).map(outcome => outcome.targetPasses))].sort();
console.log(JSON.stringify({
  test: 'THOR immediate generation across tactical-memory seeds',
  seeds,
  validatedScenarios: valid,
  successRate: Number((valid / seeds).toFixed(3)),
  observedPassCounts,
  outcomes
}, null, 2));
assert.ok(valid >= seeds * 0.8, 'at least 80% of variable-build-up scenarios must validate within the production 7-second generation budget');
assert.ok(observedPassCounts.includes(1) && observedPassCounts.includes(2) && observedPassCounts.includes(3), 'the regression seeds must prove one-, two- and three-pass patterns are all generated');
