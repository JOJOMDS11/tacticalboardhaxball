import assert from 'node:assert/strict';
import {
  generateInfiniteScenarioForAccount,
  replayScenarioSolution,
  validateBuildUpStartState,
  validateBazingaPlayerContactInvariant,
  HBR2_MINIMUM_BUILD_UP_PASSES,
  HBR2_MINIMUM_START_GOAL_DISTANCE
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
assert.equal(HBR2_MINIMUM_BUILD_UP_PASSES, 2);
assert.equal(HBR2_MINIMUM_START_GOAL_DISTANCE, 650);

const outcomes = [];
const seeds = Number(process.env.SEEDS) || 10;
for (let index = 0; index < seeds; index++) {
  const diagnostics = {};
  const result = await generateInfiniteScenarioForAccount({
    seed: 'thor-immediate-generation-regression-' + index,
    history: [],
    knowledge,
    budgetMs: 1100,
    totalBudgetMs: 7000,
    maxCandidates: 36,
    minimumPasses: HBR2_MINIMUM_BUILD_UP_PASSES,
    diagnostics
  });
  outcomes.push({
    seed: index,
    ok: result.ok,
    elapsedMs: Number(diagnostics.totalElapsedMs) || Number(diagnostics.elapsedMs) || 0,
    candidates: Number(diagnostics.candidatesEvaluated) || 0,
    tactics: diagnostics.templatesConsidered || [],
    failures: {
      pass: Number(diagnostics.passSearchFailed) || 0,
      possession: Number(diagnostics.possessionLostDuringBuildUp) || 0,
      shot: Number(diagnostics.shotSearchFailed) || 0,
      replay: Number(diagnostics.replayRejected) || 0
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
    assert.ok(scenario.solution.orders.filter(order => order.k?.t === 'passe').length >= 2);
    assert.equal(scenario.solution.orders.filter(order => order.k?.t === 'chute').length, 1);
  }
}

const valid = outcomes.filter(outcome => outcome.ok).length;
console.log(JSON.stringify({
  test: 'THOR immediate generation across tactical-memory seeds',
  seeds,
  validatedScenarios: valid,
  successRate: Number((valid / seeds).toFixed(3)),
  outcomes
}, null, 2));
assert.ok(valid >= seeds * 0.8, 'at least 80% of deterministic multi-pass scenario must validate within the production 7-second generation budget');
