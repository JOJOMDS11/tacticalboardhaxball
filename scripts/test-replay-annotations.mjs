import assert from 'node:assert/strict';
import {buildReplayPassLanes,cloneReplayAnnotations,findReplayBallCarrier,getFrameReplayAnnotations,getLatestReplayMove,getVisibleReplayAnnotations,normalizeReplayAnnotation,pointToSegmentDistance,traceReplayShot} from '../src/replay/annotations/model.js';
import {buildReplayAutoDetourPath} from '../src/replay/annotations/pathfinding.js';
const objects=cloneReplayAnnotations([
 {id:'move-a',type:'move',frameIndex:4,matchIndex:1,playerId:'7',origin:{x:0,y:0},dest:{x:20,y:10}},
 {id:'focus-b',ownerUid:'local',type:'focus',focusShape:'circle',frameIndex:4,matchIndex:1,p1:{x:4,y:5},p2:{x:12,y:14}},
 {id:'other-frame',type:'shadow',frameIndex:5,matchIndex:1,playerId:'7',origin:{x:0,y:0},dest:{x:2,y:2}},
 {id:'bookmark',type:'bookmark',label:'Erro',frameIndex:4,matchIndex:1,p1:{x:0,y:0}},
 {id:'wrong-type',type:'invalid'}
]);
assert.equal(objects.length,4,'unknown annotation types must be rejected');
assert.ok(normalizeReplayAnnotation({id:'shot-lane',type:'shot',p1:{x:0,y:0},p2:{x:50,y:0}}),'shot-lane annotations must be accepted and retained');
const attached=normalizeReplayAnnotation({id:'attached-arrow',type:'arrow',p1:{x:1,y:2},p2:{x:40,y:50},attachedPlayerId:'player-7',stepIndex:3,stageDurationMs:4500});
assert.equal(attached.attachedPlayerId,'player-7','trajectory annotations must preserve their attached player identity');
assert.equal(attached.stepIndex,3,'actions must retain the stage in which they were created');
assert.equal(attached.stageDurationMs,4500,'actions must retain the selected stage duration');
const ghost=normalizeReplayAnnotation({id:'ghost-7',type:'ghost',frameIndex:6,matchIndex:1,playerId:'7',origin:{x:10,y:10},dest:{x:40,y:30},loopStartFrame:6,loopEndFrame:8});
assert.ok(ghost,'ghost movement must be accepted as a position-only annotation');
assert.equal(getLatestReplayMove([ghost],'7',6,1).dest.x,40,'ghost position-only movement must apply at the frame where it was created');
assert.equal(getLatestReplayMove([ghost],'7',8,1),null,'loop visibility must not force a player position on every frame');
assert.equal(getVisibleReplayAnnotations([ghost],8,1).length,1,'ghost drawings must remain visible throughout the captured loop');
const loopLine=normalizeReplayAnnotation({id:'loop-line',type:'line',frameIndex:8,matchIndex:1,p1:{x:0,y:0},p2:{x:10,y:10},loopStartFrame:7,loopEndFrame:12});
assert.equal(loopLine.loopStartFrame,7,'loop annotations must preserve the selected interval');
assert.equal(getVisibleReplayAnnotations([loopLine],10,1).length,1,'loop annotations must stay visible across every frame in the captured interval');
assert.equal(getVisibleReplayAnnotations([loopLine],13,1).length,0,'loop annotations must disappear outside the captured interval');
assert.equal(getFrameReplayAnnotations(objects,4,1).length,3,'annotations must stay attached to their exact frame');
const pinned=getVisibleReplayAnnotations(objects,5,1,['local\u001ffocus-b']);
assert.equal(pinned.length,2,'Play keeps annotations already on screen, plus annotations on the current frame');
assert.ok(pinned.some(item=>item.id==='focus-b'),'a focus from the starting frame stays visible during playback');
assert.ok(pinned.some(item=>item.id==='other-frame'),'the current frame annotations remain visible');
assert.equal(getVisibleReplayAnnotations(objects,5,2,['local\u001ffocus-b']).some(item=>item.id==='focus-b'),false,'annotations never leak into a different match');
assert.equal(getLatestReplayMove(objects,'7',4,1).dest.x,20,'the proposed position must be recoverable');
assert.equal(getLatestReplayMove(objects,'7',5,1),null,'historical Shadow annotations must leave the actual replay position unchanged');
assert.equal(normalizeReplayAnnotation({id:'legacy-shadow',type:'shadow',playerId:'7',origin:{x:0,y:0},dest:{x:5,y:5}}).appliedPosition,false,'legacy Shadow annotations must normalize as visual-only markers');
const chainedMoves=cloneReplayAnnotations([
 {id:'move-first',type:'move',frameIndex:9,matchIndex:2,playerId:'ball',origin:{x:0,y:0},dest:{x:10,y:5}},
 {id:'move-second',type:'move',frameIndex:9,matchIndex:2,playerId:'ball',origin:{x:10,y:5},dest:{x:30,y:15}}
]);
assert.equal(getLatestReplayMove(chainedMoves,'ball',9,2).dest.x,30,'a later Mover action must continue from the previous proposed position');
assert.equal(pointToSegmentDistance({x:5,y:4},{x:0,y:0},{x:10,y:0}),4);
const autoDetour=buildReplayAutoDetourPath([{x:-120,y:0},{x:120,y:0}],{
  halfX:200,halfY:120,gridStep:12,padding:8,clearance:18,
  obstacles:[{x:0,y:0,radius:42}]
});
assert.ok(autoDetour&&autoDetour.length>=3,'an attached path must receive an automatic detour around a blocking player');
assert.deepEqual(autoDetour[0],{x:-120,y:0});
assert.deepEqual(autoDetour.at(-1),{x:120,y:0});
assert.ok(Math.max(...autoDetour.map(point=>Math.abs(point.y)))>42,'the detour must pass around the player instead of through its collision radius');
for(let index=1;index<autoDetour.length;index++){
  assert.ok(pointToSegmentDistance({x:0,y:0},autoDetour[index-1],autoDetour[index])>=41,
    'every segment of the detour must keep a safe margin around the player');
}
assert.equal(buildReplayAutoDetourPath([{x:-120,y:70},{x:120,y:70}],{
  halfX:200,halfY:120,obstacles:[{x:0,y:0,radius:42}]
}),null,'clear paths must remain straight without extra waypoints');
const wallDetour=buildReplayAutoDetourPath([{x:-110,y:-65},{x:110,y:65}],{
  halfX:180,halfY:120,gridStep:12,padding:8,clearance:15,
  walls:[{a:{x:-22,y:-8},b:{x:22,y:8},clearance:15}]
});
assert.ok(wallDetour&&wallDetour.length>=3,'the router must create a path around a stadium wall segment');
for(let index=1;index<wallDetour.length;index++){
  assert.ok(pointToSegmentDistance(wallDetour[index],{x:-22,y:-8},{x:22,y:8})>=0,
    'wall route points must remain finite');
}
const routedAnnotation=normalizeReplayAnnotation({
  id:'routed-line',type:'line',frameIndex:1,matchIndex:0,p1:{x:0,y:0},p2:{x:100,y:0},
  routePoints:[{x:0,y:0},{x:40,y:30},{x:100,y:0}]
});
assert.equal(routedAnnotation.routePoints.length,3,'editable detour points must survive annotation normalization and storage');

const lanes=buildReplayPassLanes([
 {id:'a',name:'Fonte',team:'red',x:0,y:0,radius:15},
 {id:'b',name:'Livre',team:'red',x:100,y:0,radius:15},
 {id:'c',name:'Livre 2',team:'red',x:100,y:100,radius:15},
 {id:'x',name:'Adversário',team:'blue',x:50,y:0,radius:15}
],'a');
assert.equal(lanes.length,2);
assert.equal(lanes.find(lane=>lane.targetId==='b').blocked,true);
assert.equal(lanes.find(lane=>lane.targetId==='c').blocked,false);
const carrier=findReplayBallCarrier([{id:'far',team:'red',x:0,y:0},{id:'near',team:'blue',x:9,y:4}],{x:10,y:4});
assert.equal(carrier.player.id,'near','ball possession must follow the player closest to the ball');
assert.equal(Math.round(carrier.distance),1);
const actualTouch=findReplayBallCarrier([
 {id:'red-kicker',name:'Red Kicker',team:'red',x:-55,y:0},
 {id:'blue-near',name:'Blue Near',team:'blue',x:65,y:4}
],{x:10,y:4},{
 kicks:[{match:2,tick:180,player:'Red Kicker',playerId:'red-kicker',team:'Red'}],
 matchIndex:2,tick:220,maxKickAge:60
});
assert.equal(actualTouch.player.id,'red-kicker','recent HBR2 ball contact must identify the actual player in possession instead of whichever opponent is currently closer');
assert.equal(actualTouch.source,'kick');
const wrongMatchTouch=findReplayBallCarrier([
 {id:'red-kicker',team:'red',x:-55,y:0},
 {id:'blue-near',team:'blue',x:9,y:4}
],{x:10,y:4},{
 kicks:[{match:1,tick:218,playerId:'red-kicker'}],matchIndex:2,tick:220,maxKickAge:60
});
assert.equal(wrongMatchTouch.player.id,'blue-near','a touch from another connected match must not leak into current possession');
const expiredTouch=findReplayBallCarrier([
 {id:'red-kicker',team:'red',x:-55,y:0},
 {id:'blue-near',team:'blue',x:9,y:4}
],{x:10,y:4},{
 kicks:[{match:2,tick:100,playerId:'red-kicker'}],matchIndex:2,tick:220,maxKickAge:60
});
assert.equal(expiredTouch.player.id,'blue-near','stale touches must fall back to the current nearest player');
const receivedByOpponent=findReplayBallCarrier([
  {id:'red-kicker',name:'Red Kicker',team:'red',x:-55,y:0,radius:15},
  {id:'blue-receiver',name:'Blue Receiver',team:'blue',x:30,y:4,radius:15}
],{x:31,y:4},{
  kicks:[{match:2,tick:180,player:'Red Kicker',playerId:'red-kicker',team:'Red'}],
  matchIndex:2,tick:220,maxKickAge:120,ballRadius:10,contactPadding:8
});
assert.equal(receivedByOpponent.player.id,'blue-receiver','possession must leave the last kicker when an opponent physically receives the ball');
assert.equal(receivedByOpponent.player.team,'blue','the receiver team must follow the current replay-side mapping');
assert.equal(receivedByOpponent.source,'receiver');
const receivedByTeammate=findReplayBallCarrier([
  {id:'red-kicker',team:'red',x:-55,y:0,radius:15},
  {id:'red-receiver',team:'red',x:29,y:4,radius:15}
],{x:30,y:4},{
  kicks:[{match:2,tick:180,playerId:'red-kicker'}],
  matchIndex:2,tick:220,maxKickAge:120,ballRadius:10,contactPadding:8
});
assert.equal(receivedByTeammate.player.id,'red-receiver','a teammate who receives the pass must become the current carrier');
const ballInFlight=findReplayBallCarrier([
  {id:'red-kicker',team:'red',x:-48,y:0,radius:15},
  {id:'blue-near',team:'blue',x:45,y:4,radius:15}
],{x:0,y:4},{
  kicks:[{match:2,tick:180,playerId:'red-kicker'}],
  matchIndex:2,tick:220,maxKickAge:120,ballRadius:10,contactPadding:8
});
assert.equal(ballInFlight.player.id,'red-kicker','the last kicker must remain identified while the ball is in flight and nobody has reached it');
const shotGoal=traceReplayShot({x:0,y:0},{x:1,y:0},100,60,20);
assert.equal(shotGoal.goal,true,'a ray reaching the goal mouth must be classified as a goal');
assert.deepEqual(shotGoal.end,{x:100,y:0});
const shotWall=traceReplayShot({x:0,y:40},{x:0,y:1},100,60,20);
assert.equal(shotWall.goal,false,'a ray reaching a side wall must not be classified as a goal');
assert.deepEqual(shotWall.end,{x:0,y:60});
assert.equal(normalizeReplayAnnotation({type:'focus',p1:{x:'NaN',y:2}}).p1,undefined);
const passAction=normalizeReplayAnnotation({id:'pass-action',type:'pass',frameIndex:8,matchIndex:1,playerId:'ball',isBall:true,origin:{x:0,y:0},dest:{x:90,y:35}});
const kickAction=normalizeReplayAnnotation({id:'kick-action',type:'kick',frameIndex:8,matchIndex:1,playerId:'ball',isBall:true,origin:{x:90,y:35},dest:{x:220,y:-40}});
assert.equal(passAction.type,'pass','a pass must be a persisted Replay action');
assert.equal(kickAction.type,'kick','a shot must be a persisted Replay action');
assert.deepEqual([passAction.origin,passAction.dest],[{x:0,y:0},{x:90,y:35}],'pass origin and future ball position must survive persistence');
assert.deepEqual([kickAction.origin,kickAction.dest],[{x:90,y:35},{x:220,y:-40}],'shot target must survive persistence');
console.log('Replay annotation model tests passed.');
