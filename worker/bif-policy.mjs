const REQUIRED_PLAYERS = 6;

/**
 * Strict adapter for the installed THOR decision function.
 * It deliberately contains no tactical heuristics or scripted fallback.
 */
export function createSixPlayerThorController({ decidePlayer } = {}) {
  if (typeof decidePlayer !== "function") {
    throw new Error("thor_policy_unavailable: refusing scripted or stationary fallback");
  }
  return {
    async decide({ state, roster, teamObjectives, context = {} }) {
      if (!state || !Array.isArray(roster) || roster.length !== REQUIRED_PLAYERS) {
        throw new TypeError("exactly_six_roster_players_required");
      }
      const ids = new Set();
      const teamCounts = new Map();
      const decisions = [];
      for (const player of roster) {
        if (!player || typeof player.id !== "string" || !player.id || ids.has(player.id)) {
          throw new TypeError("invalid_or_duplicate_player_id");
        }
        ids.add(player.id);
        const playerIndex = teamCounts.get(player.team) || 0;
        teamCounts.set(player.team, playerIndex + 1);
        const objective = teamObjectives?.[player.team];
        if (!objective) throw new Error("missing_team_objective_for_" + player.team);
        const result = await decidePlayer({ state, player, objective, context });
        if (!result || typeof result !== "object" || Array.isArray(result) || result.autonomous !== true) {
          throw new Error("thor_policy_returned_non_autonomous_decision_for_" + player.id);
        }
        if (!result.decision || typeof result.decision !== "object" || Array.isArray(result.decision)) {
          throw new Error("thor_policy_returned_invalid_decision_for_" + player.id);
        }
        decisions.push({ playerId:player.id, team:player.team, playerIndex, role:player.role || null,
          autonomous:true, policySource:"thor", decision:result.decision,
          policyVersion:String(result.policyVersion || "unknown") });
      }
      if (teamCounts.size !== 2 || [...teamCounts.values()].some(count => count !== 3) || new Set(Object.values(teamObjectives).map(value => JSON.stringify(value))).size !== 2) {
        throw new Error("expected_two_teams_with_three_players_each");
      }
      return { autonomous:true, policySource:"thor", playerCount:decisions.length, decisions };
    }
  };
}
