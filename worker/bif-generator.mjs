const CATEGORIES = Object.freeze({ passing: 3, off_ball: 1, defense: 1 });
const REQUIRED_SLOTS = Object.entries(CATEGORIES).flatMap(([category, count]) => Array(count).fill(category));

function stable(value) {
  if (Array.isArray(value)) return "[" + value.map(stable).join(",") + "]";
  if (value && typeof value === "object") return "{" + Object.keys(value).sort().map(key => JSON.stringify(key) + ":" + stable(value[key])).join(",") + "}";
  return JSON.stringify(value);
}
function validPlayerDecisions(branch) {
  const decisions = branch?.decisions;
  if (!Array.isArray(decisions) || decisions.length !== 6) return false;
  const ids = new Set();
  const teamCounts = new Map();
  const valid = decisions.every(item => {
    if (!item || typeof item.playerId !== "string" || !item.playerId || ids.has(item.playerId)) return false;
    ids.add(item.playerId);
    teamCounts.set(item.team, (teamCounts.get(item.team) || 0) + 1);
    return item.autonomous === true && item.policySource === "thor" &&
      item.decision && typeof item.decision === "object" && !Array.isArray(item.decision);
  });
  return valid && teamCounts.size === 2 && [...teamCounts.values()].every(count => count === 3);
}
export function validateBifCandidate(candidate) {
  const errors = [];
  if (!candidate || typeof candidate !== "object") return { ok:false, errors:["candidate_missing"] };
  if (!["passing","off_ball","defense"].includes(candidate.category)) errors.push("invalid_category");
  if (!candidate.autonomous || candidate.policySource !== "thor") errors.push("not_verified_thor_policy");
  if (!candidate.engineVersion || !candidate.modelVersion || !candidate.seed) errors.push("missing_reproducibility_metadata");
  if (!candidate.initialState || !candidate.fork || !candidate.branches?.A || !candidate.branches?.B) errors.push("incomplete_branch_package");
  const a = candidate.branches?.A, b = candidate.branches?.B;
  if (!validPlayerDecisions(a) || !validPlayerDecisions(b)) errors.push("each_branch_requires_six_autonomous_thor_decisions");
  if (stable(a?.initialState) !== stable(b?.initialState) || stable(a?.initialState) !== stable(candidate.initialState)) errors.push("initial_state_mismatch");
  if (a?.seed !== b?.seed || String(a?.engineVersion) !== String(b?.engineVersion) || String(a?.modelVersion) !== String(b?.modelVersion)) errors.push("branch_reproducibility_mismatch");
  if (a?.seed !== candidate.seed || a?.engineVersion !== candidate.engineVersion || a?.modelVersion !== candidate.modelVersion) errors.push("candidate_reproducibility_mismatch");
  if (Array.isArray(a?.decisions) && Array.isArray(b?.decisions) && a.decisions.length === 6 && b.decisions.length === 6) {
    const changed = [];
    for (let index=0; index<6; index++) {
      if (a.decisions[index].playerId !== b.decisions[index].playerId) errors.push("roster_order_mismatch");
      else if (stable(a.decisions[index].decision) !== stable(b.decisions[index].decision)) changed.push(a.decisions[index].playerId);
    }
    if (changed.length !== 1) errors.push("exactly_one_player_decision_must_differ");
    if (candidate.fork.playerId !== changed[0]) errors.push("fork_player_mismatch");
  }
  if (!Number.isFinite(Number(candidate.uncertainty)) || Number(candidate.uncertainty) < 0) errors.push("invalid_uncertainty");
  if (candidate.scriptedFallback === true) errors.push("scripted_fallback_forbidden");
  if (!Number.isInteger(candidate.repetitions) || candidate.repetitions < 30) errors.push("insufficient_branch_repetitions");
  if (!Number.isInteger(candidate.frames) || candidate.frames < 1 || candidate.frames > 480) errors.push("invalid_eight_second_frame_limit");
  if (!["goal","opponent_possession","timeout"].includes(candidate.terminationReason)) errors.push("invalid_branch_termination");
  return { ok: errors.length===0, errors };
}

/**
 * Select exactly five valid candidates with a 3/1/1 category quota.
 * One quota slot is sampled uniformly and its candidate is sampled uniformly
 * for evaluation. The remaining slots use highest uncertainty.
 * Returns no publication when any quota cannot be filled.
 */
export function selectDailyBifurcations(candidates, { random = Math.random } = {}) {
  if (!Array.isArray(candidates) || typeof random !== "function") throw new TypeError("invalid_selection_input");
  const valid = candidates.filter(candidate => validateBifCandidate(candidate).ok);
  const byCategory = Object.fromEntries(Object.keys(CATEGORIES).map(category => [category, valid.filter(candidate => candidate.category===category)]));
  if (Object.entries(CATEGORIES).some(([category, count]) => byCategory[category].length < count)) {
    return { published:false, reason:"insufficient_valid_candidates_for_3_1_1_quota", required:5, validCount:valid.length,
      available:Object.fromEntries(Object.entries(byCategory).map(([key, rows])=>[key,rows.length])) };
  }
  const evaluationSlot = Math.min(REQUIRED_SLOTS.length-1, Math.floor(Math.max(0,Math.min(0.999999999,Number(random())||0))*REQUIRED_SLOTS.length));
  const evaluationCategory = REQUIRED_SLOTS[evaluationSlot];
  const evaluationPool = byCategory[evaluationCategory];
  const evaluationIndex = Math.min(evaluationPool.length-1, Math.floor(Math.max(0,Math.min(0.999999999,Number(random())||0))*evaluationPool.length));
  const evaluation = evaluationPool[evaluationIndex];
  const selected = [{ ...evaluation, purpose:"evaluation", selection:"uniform-random" }];
  const remaining = Object.fromEntries(Object.entries(CATEGORIES));
  remaining[evaluationCategory]--;
  for (const [category, count] of Object.entries(remaining)) {
    const pool = byCategory[category].filter(candidate => candidate.id !== evaluation.id)
      .sort((a,b)=>Number(b.uncertainty)-Number(a.uncertainty));
    if (pool.length < count) return { published:false, reason:"insufficient_candidates_after_evaluation_selection", required:5, validCount:valid.length };
    for (const candidate of pool.slice(0,count)) selected.push({ ...candidate, purpose:"train", selection:"highest-uncertainty" });
  }
  return { published:true, scenarios:selected, evaluationScenarioId:evaluation.id,
    quota:{passing:3,off_ball:1,defense:1}, evaluationCategory };
}

/** Persist a fully validated five-item daily set using create-only storage. */
export async function publishDailyBifurcations(store, candidates, { date, random = Math.random } = {}) {
  if (!store || typeof store.putCandidate !== "function") throw new TypeError("bif_store_required");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ""))) throw new TypeError("valid_date_required");
  const selection = selectDailyBifurcations(candidates, { random });
  if (!selection.published) return selection;
  const published = [];
  for (const scenario of selection.scenarios) {
    const result = await store.putCandidate({ ...scenario, date, createdAt: new Date().toISOString() });
    if (!result.created) {
      return { published:false, reason:"daily_candidate_already_exists", existingCandidate:scenario.id, partialCount:published.length };
    }
    published.push(result.record);
  }
  return { published:true, date, evaluationScenarioId:selection.evaluationScenarioId, scenarios:published };
}
