export const REPLAY_ANNOTATION_TYPES = new Set([
  'stroke', 'line', 'arrow', 'shot', 'pass', 'kick', 'square', 'triangle', 'circle', 'focus', 'move', 'shadow', 'ghost', 'bookmark'
]);
const MAX_COORDINATE = 10000;
const finite = value => Number.isFinite(Number(value));
const point = value => value && finite(value.x) && finite(value.y)
  ? { x: Math.max(-MAX_COORDINATE, Math.min(MAX_COORDINATE, Number(value.x))),
      y: Math.max(-MAX_COORDINATE, Math.min(MAX_COORDINATE, Number(value.y))) }
  : null;
export function normalizeReplayAnnotation(value) {
  if (!value || typeof value !== 'object' || !REPLAY_ANNOTATION_TYPES.has(value.type)) return null;
  const normalized = {
    id: String(value.id || '').slice(0, 100), type: value.type,
    frameIndex: Math.max(0, Math.floor(Number(value.frameIndex) || 0)),
    matchIndex: Math.max(0, Math.floor(Number(value.matchIndex) || 0)),
    tick: Math.max(0, Number(value.tick) || 0), author: String(value.author || 'Convidado').slice(0, 40),
    ownerUid: String(value.ownerUid || '').slice(0, 100),
    stepIndex: Math.max(1, Math.min(30, Math.floor(Number(value.stepIndex) || 1))),
    stageDurationMs: Math.max(500, Math.min(10000, Math.floor(Number(value.stageDurationMs) || 3000))),
    color: /^#[0-9a-f]{6}$/i.test(String(value.color || '')) ? value.color : '#b917ff',
    width: Math.max(1, Math.min(20, Number(value.width) || 3)), visible: value.visible !== false,
    locked: Boolean(value.locked), createdAt: Math.max(0, Number(value.createdAt) || Date.now())
  };
  if (Array.isArray(value.points)) normalized.points = value.points.slice(0, 800).map(point).filter(Boolean);
  if (Array.isArray(value.routePoints)) normalized.routePoints = value.routePoints.slice(0, 160).map(point).filter(Boolean);
  ['p1', 'p2', 'origin', 'dest'].forEach(key => { const result = point(value[key]); if (result) normalized[key] = result; });
  if (value.playerId != null) normalized.playerId = String(value.playerId).slice(0, 100);
  if (value.attachedPlayerId != null) normalized.attachedPlayerId = String(value.attachedPlayerId).slice(0, 100);
  if (value.playerName) normalized.playerName = String(value.playerName).slice(0, 80);
  if (value.team) normalized.team = ['red','blue','spectator','ball'].includes(value.team) ? value.team : 'spectator';
  if (value.isBall != null) normalized.isBall = Boolean(value.isBall);
  if (value.focusShape) normalized.focusShape = ['circle','square','triangle'].includes(value.focusShape) ? value.focusShape : 'circle';
  if (value.appliedPosition != null) normalized.appliedPosition = Boolean(value.appliedPosition);
  else if (value.type === 'shadow') normalized.appliedPosition = false;
  if (value.label) normalized.label = String(value.label).slice(0, 60);
  const loopStart = Number(value.loopStartFrame), loopEnd = Number(value.loopEndFrame);
  if (Number.isInteger(loopStart) && loopStart >= 0 && Number.isInteger(loopEnd) && loopEnd > loopStart) {
    normalized.loopStartFrame = Math.min(1_000_000, loopStart);
    normalized.loopEndFrame = Math.min(1_000_000, loopEnd);
  }
  return normalized;
}
export function cloneReplayAnnotations(objects) {
  return (Array.isArray(objects) ? objects : []).map(normalizeReplayAnnotation).filter(Boolean).slice(-500);
}
export function getFrameReplayAnnotations(objects, frameIndex, matchIndex) {
  return (Array.isArray(objects) ? objects : []).filter(item =>
    item && Number(item.frameIndex) === Number(frameIndex) && Number(item.matchIndex) === Number(matchIndex) && item.visible !== false
  );
}
export function getVisibleReplayAnnotations(objects, frameIndex, matchIndex, retainedKeys = []) {
  const retained = new Set(Array.isArray(retainedKeys) ? retainedKeys : []);
  return (Array.isArray(objects) ? objects : []).filter(item => {
    if (!item || item.visible === false || Number(item.matchIndex) !== Number(matchIndex)) return false;
    const current = Number(item.frameIndex) === Number(frameIndex);
    const inLoop = Number.isInteger(Number(item.loopStartFrame)) && Number(frameIndex) >= Number(item.loopStartFrame) && Number(frameIndex) <= Number(item.loopEndFrame);
    const key = String(item.ownerUid || '') + '\u001f' + String(item.id || '');
    return current || inLoop || retained.has(key);
  });
}
export function getLatestReplayMove(objects, playerId, frameIndex, matchIndex) {
  const matches = getFrameReplayAnnotations(objects, frameIndex, matchIndex).filter(item =>
    (item.type === 'move' || item.type === 'shadow' || item.type === 'ghost') && item.appliedPosition !== false &&
    String(item.playerId) === String(playerId) && item.origin && item.dest
  );
  return matches[matches.length - 1] || null;
}
export function pointToSegmentDistance(pointValue, startValue, endValue) {
  const p=point(pointValue),a=point(startValue),b=point(endValue);if(!p||!a||!b)return Infinity;
  const dx=b.x-a.x,dy=b.y-a.y,lengthSquared=dx*dx+dy*dy;
  if(!lengthSquared)return Math.hypot(p.x-a.x,p.y-a.y);
  const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/lengthSquared));
  return Math.hypot(p.x-(a.x+t*dx),p.y-(a.y+t*dy));
}
export function buildReplayPassLanes(players, sourceId) {
  const list=Array.isArray(players)?players.filter(player=>player&&!player.isBall):[];
  const source=list.find(player=>String(player.id)===String(sourceId));
  if(!source||!['red','blue'].includes(source.team))return[];
  const teammates=list.filter(player=>player!==source&&player.team===source.team);
  const opponents=list.filter(player=>player.team!==source.team&&['red','blue'].includes(player.team));
  return teammates.map(target=>{
    const blockers=opponents.map(opponent=>({player:opponent,distance:pointToSegmentDistance(opponent,source,target)}))
      .filter(item=>item.distance<Math.max(18,Number(item.player.radius)||15)*1.45).sort((a,b)=>a.distance-b.distance);
    const blocker=blockers[0]||null;
    return{from:{x:Number(source.x),y:Number(source.y)},to:{x:Number(target.x),y:Number(target.y)},targetId:String(target.id),
      targetName:String(target.name||'Companheiro'),distance:Math.hypot(Number(target.x)-Number(source.x),Number(target.y)-Number(source.y)),
      blocked:Boolean(blocker),blockerId:blocker?String(blocker.player.id):null,blockerName:blocker?String(blocker.player.name||'Adversário'):null,
      clearance:blocker?blocker.distance:null};
  });
}

export function findReplayBallCarrier(players, ball, options = {}) {
  if (!Array.isArray(players) || !ball) return null;
  const eligible = players.filter(player =>
    player && !player.isBall && !player.hidden && ['red', 'blue'].includes(player.team)
  );
  if (!eligible.length) return null;

  let nearest = null, nearestDistance = Infinity;
  for (const player of eligible) {
    const distance = Math.hypot(Number(player.x) - Number(ball.x), Number(player.y) - Number(ball.y));
    if (Number.isFinite(distance) && distance < nearestDistance) {
      nearest = player;
      nearestDistance = distance;
    }
  }

  const kicks = Array.isArray(options.kicks) ? options.kicks : [];
  const currentTick = Number(options.tick);
  const matchIndex = Number(options.matchIndex);
  const maxKickAge = Math.max(0, Number(options.maxKickAge ?? 120) || 0);
  let latestKick = null;
  for (const kick of kicks) {
    const tick = Number(kick?.tick);
    if (!Number.isFinite(tick) || !Number.isFinite(currentTick) || tick > currentTick) continue;
    if (Number.isFinite(matchIndex) && Number(kick.match) !== matchIndex) continue;
    if (currentTick - tick > maxKickAge) continue;
    if (!latestKick || tick > Number(latestKick.tick)) latestKick = kick;
  }

  if (latestKick) {
    const id = latestKick.playerId == null ? '' : String(latestKick.playerId);
    const name = String(latestKick.player || '').trim().toLocaleLowerCase();
    const kicker = eligible.find(item => id && String(item.id) === id)
      || eligible.find(item => name && String(item.name || '').trim().toLocaleLowerCase() === name);
    if (kicker) {
      const ballRadius = Math.max(0, Number(options.ballRadius ?? 10) || 0);
      const contactPadding = Math.max(0, Number(options.contactPadding ?? 8) || 0);
      const receiverRadius = Math.max(0, Number(nearest?.radius) || 15);
      const receiverContactDistance = ballRadius + receiverRadius + contactPadding;

      // Keep the last confirmed kicker while the ball is travelling. Once another
      // player physically reaches the ball, hand possession over to that receiver.
      if (nearest && String(nearest.id) !== String(kicker.id)
        && nearestDistance <= receiverContactDistance) {
        return { player: nearest, distance: nearestDistance, source: 'receiver', kick: latestKick };
      }
      const distance = nearest && String(nearest.id) === String(kicker.id)
        ? nearestDistance
        : Math.hypot(Number(kicker.x) - Number(ball.x), Number(kicker.y) - Number(ball.y));
      return { player: kicker, distance, source: 'kick', kick: latestKick };
    }
  }

  return nearest ? { player: nearest, distance: nearestDistance, source: 'distance', kick: null } : null;
}

export function traceReplayShot(origin, direction, halfX, halfY, goalHalfWidth) {
  const ox=Number(origin?.x),oy=Number(origin?.y),dx=Number(direction?.x),dy=Number(direction?.y);
  const hx=Math.abs(Number(halfX)),hy=Math.abs(Number(halfY));
  if (![ox,oy,dx,dy,hx,hy].every(Number.isFinite) || hx<=0 || hy<=0 || Math.hypot(dx,dy)<1e-6) return null;
  const candidates=[];
  if(dx>1e-9)candidates.push({t:(hx-ox)/dx,wall:'right'});
  if(dx< -1e-9)candidates.push({t:(-hx-ox)/dx,wall:'left'});
  if(dy>1e-9)candidates.push({t:(hy-oy)/dy,wall:'bottom'});
  if(dy< -1e-9)candidates.push({t:(-hy-oy)/dy,wall:'top'});
  const hit=candidates.filter(item=>item.t>=0).sort((a,b)=>a.t-b.t)[0];if(!hit)return null;
  const end={x:ox+dx*hit.t,y:oy+dy*hit.t},mouth=Math.max(0,Number(goalHalfWidth)||0);
  return {end,wall:hit.wall,goal:(hit.wall==='left'||hit.wall==='right')&&Math.abs(end.y)<=mouth,t:hit.t};
}
