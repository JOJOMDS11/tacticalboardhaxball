import { analyzeReplay } from './core/analyze.js';

function createShotCollector() {
  const pending = [];
  const shots = [];
  let room = null;
  let base = null;
  let wrapped = null;
  return {
    shots,
    attach(target) {
      room = target;
      base = room.statsListener;
      if (!base) return;
      wrapped = Object.create(base);
      wrapped.onKick = (...args) => {
        const beforeMatches = base.match || [];
        const before = beforeMatches.length ? (beforeMatches[beforeMatches.length - 1].shots || []).length : 0;
        const result = base.onKick(...args);
        const afterMatches = base.match || [];
        const match = afterMatches.length ? afterMatches[afterMatches.length - 1] : null;
        const after = match && match.shots ? match.shots.length : before;
        if (after > before) {
          const shot = match.shots[after - 1];
          pending.push({ player: shot.player, playerId: args[0] && args[0].V != null ? args[0].V : null, from: shot.from, to: shot.to, team: args[0] && args[0].ea ? args[0].ea.w : null });
        }
        return result;
      };
      room.statsListener = wrapped;
    },
    onTick(tick) {
      while (pending.length) shots.push({ ...pending.shift(), tick });
    },
    detach() {
      if (room && room.statsListener === wrapped) room.statsListener = base;
      room = null;
    }
  };
}

self.onmessage = (event) => {
  const buffer = event.data && event.data.buffer;
  if (!(buffer instanceof ArrayBuffer)) {
    self.postMessage({ type: 'error', message: 'Arquivo de replay inválido.' });
    return;
  }
  const bytes = new Uint8Array(buffer);
  if (bytes.length < 12 || bytes[0] !== 72 || bytes[1] !== 66 || bytes[2] !== 82 || bytes[3] !== 50) {
    self.postMessage({ type: 'error', message: 'O arquivo não tem um cabeçalho HBR2 válido.' });
    return;
  }
  const view = new DataView(buffer);
  const version = view.getUint32(4, false);
  const totalTicks = view.getUint32(8, false);
  if (![1, 2, 3].includes(version)) {
    self.postMessage({ type: 'error', message: 'Versão HBR2 não suportada: ' + version });
    return;
  }
  if (!totalTicks || totalTicks > 60 * 60 * 60) {
    self.postMessage({ type: 'error', message: 'Replay vazio ou acima do limite de 60 minutos.' });
    return;
  }

  const shotCollector = createShotCollector();
  try {
    const result = analyzeReplay(bytes, {
      positionsEvery: 2,
      collectPlayerPos: false,
      maxTicks: 60 * 60 * 60,
      maxInflatedBytes: 128 * 1024 * 1024,
      progressEvery: 1200,
      collectors: [shotCollector],
      onProgress: progress => self.postMessage({ type: 'progress', progress })
    });
    const matches = (result.matches || []).map(match => ({
      redTeam: match.redTeam || [],
      blueTeam: match.blueTeam || [],
      scoreRed: match.scoreRed || 0,
      scoreAtStart: match.scoreAtStart || [0, 0],
      scoreBlue: match.scoreBlue || 0,
      shotsRed: match.shotsRed || 0,
      shotsBlue: match.shotsBlue || 0,
      kicksRed: match.kicksRed || 0,
      kicksBlue: match.kicksBlue || 0,
      passesRed: match.passesRed || 0,
      passesBlue: match.passesBlue || 0,
      possRed: match.possRed || 0,
      possBlue: match.possBlue || 0,
      goals: match.goals || [],
      touches: match.touches || [],
      spaceMode: !!match.spaceMode,
      player: (match.player || []).map(p => ({
        id: p.id, nick: p.nick, goals: p.goals || 0, assists: p.assists || 0, kicks: p.kicks || 0,
        team: (match.redTeam || []).includes(p.nick) ? 'Red' : ((match.blueTeam || []).includes(p.nick) ? 'Blue' : '')
      })),
      stadium: match.stadium || null,
      stadiumSummary: match.stadiumSummary ? { name: match.stadiumSummary.name, width: match.stadiumSummary.width, height: match.stadiumSummary.height } : null
    }));
    const goalTimes = (result.goalTimes || []).map(g => {
      const goal = ((matches[g.match] && matches[g.match].goals && matches[g.match].goals[g.goal]) || {});
      return { ...g, player: goal.scorer || '', currentScore: goal.currentScore || [0, 0] };
    });
    self.postMessage({
      type: 'complete',
      data: {
        header: result.header,
        totalFrames: result.totalFrames,
        positionsEvery: 2,
        positions: result.positions || [],
        playerEntries: result.playerEntries || [],
        playersAtEnd: result.playersAtEnd || [],
        teamColorEvents: result.teamColorEvents || [],
        matches,
        goalTimes,
        shots: shotCollector.shots
      }
    });
  } catch (error) {
    self.postMessage({ type: 'error', message: error && error.message ? error.message : 'Não foi possível decodificar o HBR2.' });
  }
};