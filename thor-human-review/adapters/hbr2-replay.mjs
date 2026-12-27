import { identifyPlayers, replayKey, resolveMentions, relations } from './players.mjs';
import { renderPlayReport } from '../review/report.mjs';
import { saveReport } from '../review/analysis-journal.mjs';

const kinds = new Set(['pass_completed', 'shot_on_target', 'cover_present', 'off_ball_run', 'goal_scored']);
const team = value => {
  const s = String(value ?? '').toLowerCase();
  return ['red', 'r', '0'].includes(s) ? 'red' : ['blue', 'b', '1'].includes(s) ? 'blue' : null;
};
// The caller supplies an explicit play window and, when available, recorded event sidecars.
// HBR2's technique extractor produces proxies without frame IDs. Keep them separate.
export function adaptHbr2Play({ row, missionId, playId, startIndex, endIndex, roster = [],
  recordedEvents = [], extractor = null }) {
  const matchKey = replayKey(row);
  if (!matchKey || typeof missionId !== 'string' || !missionId ||
      typeof playId !== 'string' || !playId) throw new Error('Origem da jogada incompleta');
  const samples = Array.isArray(row.stateSamples) ? row.stateSamples : [];
  if (!Number.isInteger(startIndex) || !Number.isInteger(endIndex) ||
      startIndex < 0 || endIndex < startIndex || endIndex >= samples.length)
    throw new Error('Janela de amostras inválida');
  const window = samples.slice(startIndex, endIndex + 1);
  const identity = identifyPlayers({ ...row, stateSamples: window }, roster);
  const frames = new Set(window.map(s => s?.frame).filter(f => Number.isFinite(f) && f >= 0));
  const evidence = [];
  const seen = new Set();
  for (const event of recordedEvents) {
    if (event?.sourceReplayId !== row.sourceReplayId || event.matchIndex !== row.matchIndex ||
        event.origin !== 'recorded_event' || !kinds.has(event.kind) || typeof event.value !== 'boolean' ||
        typeof event.id !== 'string' || !event.id || (event.frame != null && !frames.has(event.frame)) ||
        (event.sampleIndex != null && (!Number.isInteger(event.sampleIndex) ||
          event.sampleIndex < startIndex || event.sampleIndex > endIndex ||
          (event.frame != null && samples[event.sampleIndex]?.frame !== event.frame))) ||
        (!frames.has(event.frame) &&
          !(Number.isInteger(event.sampleIndex) && event.sampleIndex >= startIndex && event.sampleIndex <= endIndex))) continue;
    if (seen.has(event.id)) throw new Error('Identificador de evento duplicado');
    seen.add(event.id);
    const actors = identity.players.filter(p => event.actorId != null && String(event.actorId) === p.playerId &&
      (!event.team || team(event.team) === p.team));
    evidence.push({ id: event.id, kind: event.kind, value: event.value, frame: event.frame ?? null,
      sampleIndex: event.sampleIndex ?? null,
      missionId, playId, source: 'replay', provenance: 'supplied_recorded_event',
      actorPlayerKey: actors.length === 1 ? actors[0].key : null });
  }
  const timeline = window.map((sample, i) => ({
    sampleIndex: startIndex + i, frame: Number.isFinite(sample?.frame) ? sample.frame : null,
    possessionTeam: team(sample?.carrierTeam ?? sample?.possessionTeam ?? sample?.ballTeam)
  }));
  let previousTeam = null;
  for (const point of timeline) {
    if (point.possessionTeam && point.possessionTeam !== previousTeam) {
      for (const side of ['red', 'blue']) {
        const id = matchKey + ':sample:' + point.sampleIndex + ':possession_' + side;
        if (seen.has(id)) throw new Error('Identificador de evidência duplicado');
        seen.add(id);
        evidence.push({ id, kind: 'possession_' + side, value: point.possessionTeam === side,
          frame: point.frame, sampleIndex: point.sampleIndex, missionId, playId,
          source: 'replay', provenance: 'sample_possession_team' });
      }
    }
    previousTeam = point.possessionTeam;
  }
  let proxies = [];
  if (extractor) {
    const result = extractor([{ ...row, stateSamples: window }]);
    proxies = (result.events || []).filter(e => e.matchKey === matchKey).map(e => ({
      kind: e.kind, actorKey: e.actorKey, judgment: e.judgment,
      source: 'hbr2_derived_proxy', frame: null, reason: e.reason
    }));
  }
  return { missionId, playId, matchKey, players: identity.players, evidence, timeline, proxies,
    limits: ['Eventos registrados são fornecidos pelo chamador.',
      'Os proxies do extrator não comprovam fatos nem têm frame identificado.'] };
}
export function reportHbr2Play({ adapted, reviews, decision }) {
  for (const r of reviews) {
    if (r.missionId !== adapted.missionId || r.playId !== adapted.playId)
      throw new Error('Avaliação de outra jogada');
  }
  const result = renderPlayReport({ missionId: adapted.missionId, playId: adapted.playId,
    evidence: adapted.evidence, reviews, decision });
  const mentions = reviews.map(r => ({ reviewerId: r.reviewerId,
    players: resolveMentions(r.comment || '', adapted.players) }));
  const links = mentions.flatMap(r => r.players.filter(p => p.playerKey).map(p => ({
    reviewerId: r.reviewerId, playerKey: p.playerKey, scope: 'play_window',
    ...relations(adapted.players, p.playerKey)
  })));
  result.analysis.playerMentions = mentions;
  result.analysis.playerRelations = links;
  result.analysis.replayContext = { matchKey: adapted.matchKey, timeline: adapted.timeline,
    derivedProxies: adapted.proxies, limits: adapted.limits };
  result.markdown += '\n## Identidade dos jogadores\n' +
    mentions.map(r => '- ' + r.reviewerId + ' · ' + r.players.map(p =>
      p.mention + ' → ' + (p.playerKey || 'desconhecido')).join('; ')).join('\n') + '\n';
  return result;
}
export async function saveHbr2Report(root, input) {
  const report = reportHbr2Play(input);
  return saveReport(root, input.adapted.missionId, input.adapted.playId, report);
}
