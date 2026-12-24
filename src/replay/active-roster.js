function sideName(value) {
  const side = String(value || '').trim().toLowerCase();
  return side === 'red' || side === 'blue' ? side : '';
}

/**
 * Return only replay entries that actually spent time on the pitch.
 * playerTime is collected from live game-player discs, includes substitutes
 * when they enter, and excludes unused bench/lobby members. The roster arrays
 * are a compatibility fallback for older analysis payloads.
 */
export function selectActiveReplayPlayers(playerEntries = [], matches = []) {
  const activeTeamById = new Map();
  const activeTeamByName = new Map();

  for (const match of Array.isArray(matches) ? matches : []) {
    const playingTime = Array.isArray(match?.playerTime)
      ? match.playerTime.filter(entry =>
          entry && String(entry.nick || '').trim() && sideName(entry.team) && Number(entry.ticks) > 0
        )
      : [];

    if (playingTime.length) {
      for (const entry of playingTime) {
        const name = String(entry.nick).trim();
        const team = sideName(entry.team);
        activeTeamByName.set(name, team);
        if (entry.id !== undefined && entry.id !== null) activeTeamById.set(String(entry.id), team);
      }
      continue;
    }

    for (const name of Array.isArray(match?.redTeam) ? match.redTeam : []) {
      if (String(name || '').trim()) activeTeamByName.set(String(name).trim(), 'red');
    }
    for (const name of Array.isArray(match?.blueTeam) ? match.blueTeam : []) {
      if (String(name || '').trim()) activeTeamByName.set(String(name).trim(), 'blue');
    }
  }

  const hasStablePlayerIds = activeTeamById.size > 0;
  return (Array.isArray(playerEntries) ? playerEntries : [])
    .filter(entry => {
      if (!entry) return false;
      if (hasStablePlayerIds && entry.id !== undefined && entry.id !== null) {
        return activeTeamById.has(String(entry.id));
      }
      return activeTeamByName.has(String(entry.name || '').trim());
    })
    .map(entry => ({
      ...entry,
      team: entry.id !== undefined && entry.id !== null
        ? (activeTeamById.get(String(entry.id)) || activeTeamByName.get(String(entry.name || '').trim()))
        : activeTeamByName.get(String(entry.name || '').trim())
    }));
}
