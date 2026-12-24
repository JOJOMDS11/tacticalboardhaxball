import { analyzeReplay } from './core/analyze.js';

function createShotCollector() {
  const pendingKicks = [];
  const pendingShots = [];
  const pendingPasses = [];
  const kicks = [];
  const shots = [];
  const passes = [];
  const kickPresses = [];
  const lastInputByPlayer = new Map();
  let room = null;
  let base = null;
  let wrapped = null;
  return {
    kicks,
    shots,
    kickPresses,
    onEvent(event, tick, state) {
      // HBR2 input event (Ga): bit 16 is the X/kick button. Capture its rising edge,
      // even when the player is too far away to contact the ball.
      if (!event || !Number.isInteger(event.input) || event.P == null) return;
      const player = typeof state?.na === 'function' ? state.na(event.P) : null;
      const playerId = player && player.V != null ? player.V : event.P;
      const key = String(playerId);
      const input = Number(event.input) >>> 0;
      const previous = lastInputByPlayer.get(key) || 0;
      if ((input & 16) !== 0 && (previous & 16) === 0) {
        kickPresses.push({
          match: Math.max(0, ((state && state.statsListener && state.statsListener.match) || []).length - 1),
          player: player && player.w || '',
          playerId,
          team: player && player.ea && player.ea.w || '',
          tick: Number(tick) || 0
        });
      }
      lastInputByPlayer.set(key, input);
    },
    attach(target) {
      room = target;
      base = room.statsListener;
      if (!base) return;
      wrapped = Object.create(base);
      wrapped.onKick = (...args) => {
        const beforeMatches = base.match || [];
        const matchBefore = beforeMatches.length ? beforeMatches[beforeMatches.length - 1] : null;
        const beforeKicks = matchBefore && matchBefore.kicks ? matchBefore.kicks.length : 0;
        const beforeShots = matchBefore && matchBefore.shots ? matchBefore.shots.length : 0;
        const beforePasses = matchBefore && matchBefore.passes ? matchBefore.passes.length : 0;
        const result = base.onKick(...args);
        const afterMatches = base.match || [];
        const match = afterMatches.length ? afterMatches[afterMatches.length - 1] : null;
        const matchIndex = Math.max(0, afterMatches.length - 1);
        const playerDisc = args[0];
        const playerId = playerDisc && playerDisc.V != null ? playerDisc.V : null;
        const team = playerDisc && playerDisc.ea ? playerDisc.ea.w : '';
        const afterKicks = match && match.kicks ? match.kicks.length : beforeKicks;
        const afterShots = match && match.shots ? match.shots.length : beforeShots;
        const afterPasses = match && match.passes ? match.passes.length : beforePasses;
        for (let index = beforeKicks; index < afterKicks; index++) {
          const kick = match.kicks[index];
          pendingKicks.push({ match: matchIndex, player: kick.player || '', playerId, team, x: kick.x, y: kick.y });
        }
        for (let index = beforeShots; index < afterShots; index++) {
          const shot = match.shots[index];
          pendingShots.push({ match: matchIndex, player: shot.player || '', playerId, team, from: shot.from, to: shot.to });
        }
        for (let index = beforePasses; index < afterPasses; index++) {
          const pass = match.passes[index];
          if (!pass || typeof pass !== 'object' || !pass.lastShot || !pass.shot) continue;
          const previous = pass.lastShot, next = pass.shot, passer = pass.player || '';
          const passerDisc = (room.I || []).find(item => item && item.w === passer);
          const passerId = passerDisc && passerDisc.V != null ? passerDisc.V : null;
          const passTeam = passerDisc && passerDisc.ea ? passerDisc.ea.w :
            ((match.redTeam || []).includes(passer) ? 'Red' : ((match.blueTeam || []).includes(passer) ? 'Blue' : ''));
          const from = { x: Number(previous.x), y: Number(previous.y) };
          const to = { x: Number(next.x), y: Number(next.y) };
          if (![from.x, from.y, to.x, to.y].every(Number.isFinite)) continue;
          pendingPasses.push({ match: matchIndex, player: passer, playerId: passerId, team: passTeam, from, to });
        }
        return result;
      };
      room.statsListener = wrapped;
    },
    onTick(tick) {
      while (pendingKicks.length) kicks.push({ ...pendingKicks.shift(), tick });
      while (pendingShots.length) shots.push({ ...pendingShots.shift(), tick });
      while (pendingPasses.length) passes.push({ ...pendingPasses.shift(), tick });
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
      passes: match.passes || [],
      touches: match.touches || [],
      playerTime: (match.playerTime || []).map(entry => ({
        id: entry.id,
        nick: entry.nick || '',
        team: entry.team || '',
        from: Number(entry.from) || 0,
        to: Number(entry.to) || 0,
        ticks: Number(entry.ticks) || 0
      })),
      realSoccerMode: !!match.realSoccerMode,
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
        kicks: shotCollector.kicks,
        kickPresses: shotCollector.kickPresses,
        shots: shotCollector.shots,
        passes: shotCollector.passes
      }
    });
  } catch (error) {
    self.postMessage({ type: 'error', message: error && error.message ? error.message : 'Não foi possível decodificar o HBR2.' });
  }
};