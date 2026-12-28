const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
function teamOf(value) {
  const s = normalize(value);
  if (['red', 'r', '0', 'vermelho', 'vermelha'].includes(s)) return 'red';
  if (['blue', 'b', '1', 'azul'].includes(s)) return 'blue';
  return null;
}
function roleOf(value) {
  const s = normalize(value);
  if (['gk', 'goalkeeper', 'goleiro'].includes(s)) return 'GK';
  if (['vl', 'volante', 'meio', 'meia'].includes(s)) return 'VL';
  if (['pv', 'pivo', 'attacker', 'forward', 'atacante'].includes(s)) return 'PV';
  if (['defender', 'defensor'].includes(s)) return 'defender';
  return null;
}
export function replayKey(row) {
  if (typeof row?.sourceReplayId !== 'string' || !row.sourceReplayId ||
      !Number.isInteger(row.matchIndex) || row.matchIndex < 0) return null;
  return row.sourceReplayId + ':' + row.matchIndex;
}
// Identity is scoped to the match and team. Array positions are never player IDs.
export function identifyPlayers(row, roster = []) {
  const matchKey = replayKey(row);
  if (!matchKey) return { matchKey: null, players: [], unknown: true };
  const byKey = new Map();
  for (const sample of Array.isArray(row.stateSamples) ? row.stateSamples : []) {
    for (const player of Array.isArray(sample.players) ? sample.players : []) {
      const id = player?.id ?? player?.playerId;
      const team = teamOf(player?.team);
      if ((typeof id !== 'string' && typeof id !== 'number') || String(id) === '' || !team) continue;
      const key = JSON.stringify([matchKey, team, String(id)]);
      if (!byKey.has(key)) byKey.set(key, { key, matchKey, playerId: String(id), team,
        jersey: null, role: null, name: null, identitySource: 'replay_sample' });
    }
  }
  for (const p of byKey.values()) {
    const matches = roster.filter(r => r.matchKey === matchKey && teamOf(r.team) === p.team &&
      r.playerId != null && String(r.playerId) === p.playerId);
    if (matches.length !== 1) continue;
    const r = matches[0];
    p.jersey = Number.isInteger(r.jersey) && r.jersey >= 0 ? r.jersey : null;
    p.role = roleOf(r.role);
    p.name = typeof r.name === 'string' && r.name.trim() ? r.name.trim() : null;
    p.identitySource = 'replay_sample_and_supplied_roster';
  }
  return { matchKey, players: [...byKey.values()], unknown: byKey.size === 0 };
}
export function resolveMentions(text, players) {
  const s = normalize(text);
  const teamHints = [...new Set((s.match(/\b(?:azul|vermelho|vermelha)\b/g) || []).map(teamOf))];
  const team = teamHints.length === 1 ? teamHints[0] : null;
  const pool = team ? players.filter(p => p.team === team) : players;
  const mentions = [];
  function add(mention, matches) {
    mentions.push({ mention, status: matches.length === 1 ? 'resolved' : 'unknown',
      playerKey: matches.length === 1 ? matches[0].key : null });
  }
  for (const m of s.matchAll(/\bcamisa\s+(\d+)\b/g))
    add(m[0], pool.filter(p => p.jersey === Number(m[1])));
  // Função GK/VL/PV (+ sinônimos), com time quando citado: "VL azul",
  // "movimentação do pivô vermelho", "o goleiro" (sem time = ambíguo se houver 2).
  for (const m of s.matchAll(/\b(gk|vl|pv|goleiro|volante|pivo|atacante|defensor)\b(?:\s+(?:do|da|de)\s+(?:time\s+)?(vermelho|vermelha|azul)|\s+(vermelho|vermelha|azul))?/g)) {
    const hinted = m[2] || m[3];
    const scoped = hinted ? players.filter(p => p.team === teamOf(hinted)) : pool;
    const matches = scoped.filter(p => p.role === roleOf(m[1]));
    mentions.push({ mention: m[0], role: roleOf(m[1]), team: hinted ? teamOf(hinted) : team,
      status: matches.length === 1 ? 'resolved' : 'unknown',
      playerKey: matches.length === 1 ? matches[0].key : null,
      label: matches.length === 1 ? (matches[0].label || (matches[0].role + ' ' + (matches[0].team === 'blue' ? 'azul' : 'vermelho'))) : null });
  }
  // "fulano/cara/ele" sem função nem nome: não resolve, pede esclarecimento.
  for (const m of s.matchAll(/\b(fulano|fulana)\b/g))
    mentions.push({ mention: m[0], role: null, team, status: 'unknown', playerKey: null, label: null });
  for (const p of pool) {
    const name = p.name && normalize(p.name);
    if (name && (' ' + s.split(/[^a-z0-9]+/).join(' ') + ' ').includes(' ' + name + ' ') &&
        !mentions.some(m => m.mention === name))
      add(name, pool.filter(q => q.name && normalize(q.name) === name));
  }
  return mentions;
}
export function relations(players, playerKey) {
  const actor = players.find(p => p.key === playerKey);
  if (!actor) return { teammates: [], opponents: [], status: 'unknown' };
  return { status: 'known', teammates: players.filter(p => p.team === actor.team && p.key !== actor.key).map(p => p.key),
    opponents: players.filter(p => p.team !== actor.team).map(p => p.key) };
}
