#!/usr/bin/env node
import crypto from 'node:crypto';
import { recommendTechnique } from './hbr2-technical-learning.mjs';

export const HBR2_CHALLENGE_ENGINE_VERSION = 'bazinga-inline-physics-v20-gk-abafa';
// Fila de ações do lance: k = 1ª ação, seq = seguintes (tabela/2º/3º passe e chute no mesmo lance).
export const chainOfOrder=o=>[o?.k,...(Array.isArray(o?.seq)?o.seq:o?.f?[o.f]:[])].filter(Boolean);
export const HBR2_STAGE_MOVEMENT_LIMIT_RANGE = Object.freeze({ minimum: 3, maximum: 5 });
export const HBR2_STAGE_PASS_LIMIT_RANGE = Object.freeze({ minimum: 1, maximum: 4 });
export const HBR2_MINIMUM_BUILD_UP_PASSES = 1;
export const HBR2_MAXIMUM_BUILD_UP_PASSES = 3;
export const HBR2_MAXIMUM_MOVEMENT_ACTIONS = 5;
export const HBR2_MINIMUM_START_GOAL_DISTANCE = 650;
export function validateBuildUpDepth(orders, minimumPasses = HBR2_MINIMUM_BUILD_UP_PASSES, maximumPasses = HBR2_MAXIMUM_BUILD_UP_PASSES) {
  const required = Math.max(1, Math.min(HBR2_MAXIMUM_BUILD_UP_PASSES, Math.floor(Number(minimumPasses) || HBR2_MINIMUM_BUILD_UP_PASSES)));
  const maximum = Math.max(required, Math.min(HBR2_MAXIMUM_BUILD_UP_PASSES, Math.floor(Number(maximumPasses) || HBR2_MAXIMUM_BUILD_UP_PASSES)));
  const passCount = Array.isArray(orders) ? orders.flatMap(order => chainOfOrder(order)).filter(a => a.t === 'passe').length : 0;
  const movementCount = Array.isArray(orders) ? orders.reduce((total, order) => total + (Array.isArray(order?.mv) ? order.mv.filter(Boolean).length : 0), 0) : 0;
  const passValid = passCount >= required && passCount <= maximum;
  const movementValid = movementCount >= 1 && movementCount <= HBR2_MAXIMUM_MOVEMENT_ACTIONS;
  return {
    ok: passValid && movementValid,
    passCount, movementCount, minimumPasses: required, maximumPasses: maximum,
    maximumMovements: HBR2_MAXIMUM_MOVEMENT_ACTIONS,
    reason: !passValid ? 'build_up_pass_count_out_of_range' : !movementValid ? 'movement_count_out_of_range' : null
  };
}
const clone = (value) => JSON.parse(JSON.stringify(value));
const clampRange = (value, min, max) => Math.max(min, Math.min(max, value));
function seededRandom(seed) {
  const digest = crypto.createHash('sha256').update(String(seed)).digest();
  let state = digest.readUInt32LE(0) || 0x9e3779b9;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const randomBetween = (rng, min, max) => min + rng() * (max - min);
const randomInt = (rng, min, max) => min + Math.floor(rng() * (max - min + 1));
function shuffle(values, rng) {
  const result = values.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function deriveThorStageBudgets(orders, seed = 'thor-stage-budgets') {
  const rng = seededRandom(String(seed) + ':stage-budgets:' + JSON.stringify(orders || []));
  return (Array.isArray(orders) ? orders : []).map((order, index) => {
    const actualMovements = (Array.isArray(order?.mv) ? order.mv.filter(Boolean).length : 0) + (order?.c ? 1 : 0);
    const actualPasses = chainOfOrder(order).filter(a=>a.t==='passe').length;
    // THOR chooses each lance's allowance inside João's ranges. The proved
    // solution is the floor, so a budget can never make its own play illegal.
    const movementLimit = Math.max(HBR2_STAGE_MOVEMENT_LIMIT_RANGE.minimum, actualMovements, randomInt(rng, HBR2_STAGE_MOVEMENT_LIMIT_RANGE.minimum, HBR2_STAGE_MOVEMENT_LIMIT_RANGE.maximum));
    const passLimit = Math.max(HBR2_STAGE_PASS_LIMIT_RANGE.minimum, actualPasses, randomInt(rng, HBR2_STAGE_PASS_LIMIT_RANGE.minimum, HBR2_STAGE_PASS_LIMIT_RANGE.maximum));
    return {
      stage: index + 1,
      movementLimit: Math.min(HBR2_STAGE_MOVEMENT_LIMIT_RANGE.maximum, movementLimit),
      passLimit: Math.min(HBR2_STAGE_PASS_LIMIT_RANGE.maximum, passLimit),
      decidedBy: 'THOR'
    };
  });
}
export function validateThorStageBudgets(orders, stageBudgets) {
  if (!Array.isArray(orders) || !Array.isArray(stageBudgets) || stageBudgets.length !== orders.length) return false;
  return orders.every((order, index) => {
    const budget = stageBudgets[index];
    const actualMovements = (Array.isArray(order?.mv) ? order.mv.filter(Boolean).length : 0) + (order?.c ? 1 : 0);
    const actualPasses = chainOfOrder(order).filter(a=>a.t==='passe').length;
    return budget?.decidedBy === 'THOR' &&
      Number.isInteger(budget.movementLimit) && budget.movementLimit >= HBR2_STAGE_MOVEMENT_LIMIT_RANGE.minimum && budget.movementLimit <= HBR2_STAGE_MOVEMENT_LIMIT_RANGE.maximum && budget.movementLimit >= actualMovements &&
      Number.isInteger(budget.passLimit) && budget.passLimit >= HBR2_STAGE_PASS_LIMIT_RANGE.minimum && budget.passLimit <= HBR2_STAGE_PASS_LIMIT_RANGE.maximum && budget.passLimit >= actualPasses;
  });
}
const TEMPLATES = Object.freeze([
  { id:'counterattack', label:'Contra-ataque', weight:10, motifs:['local_overload','off_ball_run'], points:[[-60,40],[0,-150],[20,150],[250,0],[80,60]] },
  { id:'two_v_one', label:'Dois contra um', weight:15, motifs:['local_overload','pressure_attraction'], points:[[150,-70],[180,110],[-120,0],[310,0],[20,30]] },
  { id:'box_combination', label:'Tabela na área', weight:14, motifs:['third_player_combination','wall_pass'], points:[[180,60],[300,20],[0,-100],[235,75],[385,-40]] },
  { id:'switch_play', label:'Virada de jogo', weight:18, motifs:['switch_of_play','off_ball_run'], points:[[150,-185],[260,180],[120,0],[205,-145],[270,-20]] },
  { id:'defensive_wall', label:'Muralha na frente', weight:17, motifs:['local_overload','cover_counter_lane'], points:[[100,0],[220,-140],[220,140],[255,-40],[265,55]] },
  { id:'press_escape', label:'Saída sob pressão', weight:26, motifs:['press_escape','pressure_attraction'], points:[[-270,100],[-150,-120],[0,80],[-200,60],[-60,-20]] }
]);
function motifCounts(knowledge={}) {
  return knowledge.motifs||knowledge.concepts||knowledge.patterns||{};
}
function motifNumber(motifs,key) {
  const value=motifs?.[key];
  if(typeof value==='number'&&Number.isFinite(value)) return Math.max(0,value);
  if(value&&typeof value.count==='number'&&Number.isFinite(value.count)) return Math.max(0,value.count);
  return 0;
}
function knowledgeWeightedOrder(values,knowledge,rng) {
  const motifs=motifCounts(knowledge),remaining=values.slice(),ordered=[];
  while(remaining.length) {
    const weights=remaining.map(item=>item.weight+item.motifs.reduce((sum,key)=>sum+Math.min(8,Math.log1p(motifNumber(motifs,key))),0));
    const total=weights.reduce((sum,value)=>sum+value,0);
    let cursor=rng()*total,index=0;
    for(;index<weights.length-1;index++){cursor-=weights[index];if(cursor<=0)break;}
    ordered.push(remaining.splice(index,1)[0]);
  }
  return ordered;
}
function makeInitialState(template, rng, targetPasses = 2) {
  const mirrorY = rng() < 0.5 ? -1 : 1;
  const points = template.points.map(([x,y]) => ({
    x: clampRange(x + randomBetween(rng,-34,34), -485, 485),
    y: clampRange(y * mirrorY + randomBetween(rng,-27,27), -215, 215),
    vx: 0, vy: 0
  }));
  if(targetPasses===1){
    // One-pass pattern starts with a short connection and a runner into the goal lane.
    // The ball starts exactly 650 units from the goal line; all attackers remain in their half.
    const laneY=clampRange(points[0].y*0.25+randomBetween(rng,-15,15),-35,35);
    const attackers=[
      {x:-119,y:laneY,vx:0,vy:0},
      {x:-5,y:clampRange(laneY+randomBetween(rng,-10,10),-50,50),vx:0,vy:0},
      {x:-210,y:clampRange(laneY+mirrorY*randomBetween(rng,55,85),-120,120),vx:0,vy:0}
    ];
    const defenders=[
      {x:505,y:0,vx:0,vy:0},
      {x:450,y:clampRange(laneY-mirrorY*145,-205,205),vx:0,vy:0},
      {x:450,y:clampRange(laneY+mirrorY*145,-205,205),vx:0,vy:0}
    ];
    const owner=0,carrier=attackers[owner];
    const ball={x:-100,y:clampRange(carrier.y+randomBetween(rng,-2,2),-225,225),vx:0,vy:0};
    return {a:attackers,d:defenders,b:ball,own:owner,ang:0};
  }
  // Nenhum atacante começa na metade ofensiva: deslocar a formação inteira
  // preserva as distâncias relativas e mantém a bola a pelo menos 650 unidades do gol.
  const rightmostAttackerX = Math.max(...points.slice(0,3).map(player => player.x));
  const startOffset = -150 - rightmostAttackerX;
  for (const player of points) player.x = clampRange(player.x + startOffset, -485, 485);
  const attackers = points.slice(0,3);
  const defenders = [{x:505,y:0,vx:0,vy:0},...points.slice(3,5)];
  const owner = randomInt(rng,0,2);
  const carrier = attackers[owner];
  const ball = {
    x: clampRange(carrier.x + 19,-535,535),
    y: clampRange(carrier.y + randomBetween(rng,-2,2),-225,225),
    vx:0,vy:0
  };
  return {a:attackers,d:defenders,b:ball,own:owner,ang:0};
}
function validateState(state) {
  if (!state || !Array.isArray(state.a) || state.a.length !== 3 ||
      !Array.isArray(state.d) || state.d.length !== 3 ||
      !state.b || !Number.isInteger(state.own) || state.own < 0 || state.own > 2) return false;
  const discs = [...state.a,...state.d,state.b];
  return discs.every(p => p && Number.isFinite(p.x) && Number.isFinite(p.y) &&
    p.x >= -610 && p.x <= 610 && p.y >= -255 && p.y <= 255 &&
    Number.isFinite(p.vx || 0) && Number.isFinite(p.vy || 0));
}
export function validateBuildUpStartState(state) {
  if (!validateState(state)) return { ok:false, reason:'invalid_start_state', minimumGoalDistance:HBR2_MINIMUM_START_GOAL_DISTANCE };
  const goalLineDistance = HAXBALL_FIELD.halfWidth - state.b.x;
  const attackersRemainInOwnHalf = state.a.every(player => player.x <= 0);
  const ok = goalLineDistance >= HBR2_MINIMUM_START_GOAL_DISTANCE && attackersRemainInOwnHalf;
  return {
    ok,
    goalLineDistance,
    minimumGoalDistance:HBR2_MINIMUM_START_GOAL_DISTANCE,
    attackersRemainInOwnHalf,
    reason:ok?null:goalLineDistance < HBR2_MINIMUM_START_GOAL_DISTANCE?'starting_ball_too_close_to_goal':'attacker_starts_in_attacking_half'
  };
}
function stateVector(state) {
  return [...state.a,...state.d,state.b].flatMap(p=>[
    Number((p.x/620).toFixed(3)),Number((p.y/270).toFixed(3))
  ]);
}
function fingerprint(state, category, actions) {
  const quantize = n => Math.round(n/8);
  const payload = {
    category,
    state:[...state.a,...state.d,state.b].map(p=>[quantize(p.x),quantize(p.y)]),
    actions:actions.map(a=>a.type)
  };
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}
function nearDuplicate(state, category, used) {
  const vector=stateVector(state);
  for(const prior of used||[]) {
    if(!Array.isArray(prior.vector) || prior.vector.length!==vector.length) continue;
    let sum=0;
    for(let i=0;i<vector.length;i++) sum+=(vector[i]-prior.vector[i])**2;
    const rms=Math.sqrt(sum/vector.length)*620;
    if(rms<22) return true;
  }
  return false;
}
function technicalFeatureVector(state, owner, target, kind, goalkeeper=null) {
  const player=state.a[owner],ball=state.b;
  const incomingSpeed=Math.hypot(ball.vx||0,ball.vy||0),incomingAngle=Math.atan2(ball.vy||0,ball.vx||0);
  const facing=Number(state.ang)||0,toBall=Math.atan2(ball.y-player.y,ball.x-player.x);
  const relative=Math.atan2(Math.sin(toBall-facing),Math.cos(toBall-facing));
  const outgoingAngle=Math.atan2(target.y-ball.y,target.x-ball.x);
  const outgoingSpeed=HAXBALL_KICK_IMPULSE+(player.vx*Math.cos(outgoingAngle)+player.vy*Math.sin(outgoingAngle));
  const defenders=state.d||[],pressure=defenders.length?Math.min(...defenders.map(p=>dist(p,player))):null;
  const keeperGap=kind==='shot'&&goalkeeper?Math.abs(target.y-goalkeeper.y):0;
  const aimError=kind==='shot'?Math.abs(target.y)/80:clampRange(Math.abs(target.y-ball.y)/Math.max(1,Math.abs(target.x-ball.x)),0,1);
  return [clampRange(incomingSpeed/18,-1,1),Math.sin(incomingAngle),Math.cos(incomingAngle),
    clampRange(Math.hypot(player.vx,player.vy)/12,-1,1),Math.sin(facing),Math.cos(facing),
    clampRange(Math.cos(relative),-1,1),clampRange(Math.sin(relative),-1,1),
    clampRange(outgoingSpeed/22,-1,1),Math.sin(outgoingAngle),Math.cos(outgoingAngle),
    clampRange(pressure==null?0:(34-pressure)/34,-1,1),clampRange(keeperGap/240,-1,1),
    0.5,clampRange(aimError,0,1),0];
}
function technicalQualityScore(model, library, state, owner, target, kind, goalkeeper=null) {
  const recommendation=recommendTechnique(model,technicalFeatureVector(state,owner,target,kind,goalkeeper));
  if(!recommendation)return null;
  let score=(recommendation.probabilities.good||0)-(recommendation.probabilities.poor||0);
  const matches=Number(model.training?.distinctMatches)||0;
  const evidenceWeight=model.training?.achieved80===true?1:Math.min(0.35,matches/50*0.35);
  score*=evidenceWeight;
  const player=state.a[owner],facing=Number(state.ang)||0;
  const contactAngle=Math.atan2(state.b.y-player.y,state.b.x-player.x)-facing;
  const contactSide=Math.sin(Math.atan2(Math.sin(contactAngle),Math.cos(contactAngle)));
  const zone=contactSide<-0.28?'left':contactSide>0.28?'right':'center';
  const outgoingAngle=Math.atan2(target.y-state.b.y,target.x-state.b.x);
  const side=kind==='shot'?(target.y<-25?'upper':target.y>25?'lower':'center'):(Math.sin(outgoingAngle)<-0.25?'upper':Math.sin(outgoingAngle)>0.25?'lower':'center');
  const family=kind+':unknown_touch:'+zone+':'+side,evidence=library?.[family];
  if(evidence?.confidence==='usable_for_comparison'&&Number(evidence.attempts)>=30&&Number.isFinite(evidence.goodRate))
    score+=clampRange(evidence.goodRate-(Number(evidence.poor)||0)/Number(evidence.attempts),-1,1)*0.15;
  return {score,recommendation};
}
// Busca dirigida ao gol: a saída é no campo de defesa, então cada passe precisa
// ganhar terreno e achar espaço. A simulação (física) é a única juíza.
function buildPassOrder(state, rng, tactic, motifs, movementBudget = HBR2_MAXIMUM_MOVEMENT_ACTIONS, targetPasses = 2) {
  const owner=state.own,ball=state.b;
  const candidates=[0,1,2].filter(i=>i!==owner);
  const receiver=targetPasses===1
    ?candidates.sort((left,right)=>state.a[right].x-state.a[left].x)[0]
    :shuffle(candidates,rng)[0];
  const from=state.a[receiver];
  const normalReach={counterattack:[140,330],box_combination:[60,230],press_escape:[70,260],switch_play:[110,300]}[tactic]||[80,290];
  const reach=normalReach;
  let targetY=targetPasses===1
    ?clampRange(ball.y+randomBetween(rng,-15,15),-215,215)
    :from.y+randomBetween(rng,-140,140);
  if(targetPasses!==1&&rng()<0.45) {
    if(tactic==='switch_play') targetY=(ball.y>=0?-1:1)*randomBetween(rng,70,200);
    else if(tactic==='box_combination') targetY=ball.y*0.45+randomBetween(rng,-60,60);
    else if(tactic==='defensive_wall') targetY=-ball.y*0.5+randomBetween(rng,-70,70);
  }
  const target={
    x:targetPasses===1?255:clampRange(Math.max(from.x,ball.x)+randomBetween(rng,...reach),-475,440),
    y:clampRange(targetY,-215,215)
  };
  const mv=[null,null,null];
  mv[receiver]=target;
  const mandatoryMovements=1;
  const maxAdditional=Math.max(0,Math.min(2,Math.floor(movementBudget)-mandatoryMovements));
  const runChance=clampRange(0.35+Math.log1p(motifNumber(motifs,'off_ball_run'))/22,0.35,0.75);
  const supportCandidates=[0,1,2].filter(player=>player!==receiver&&!(targetPasses===1&&player===owner));
  const support=shuffle(supportCandidates,rng)
    .filter(player=>rng()<runChance)
    .slice(0,maxAdditional);
  for(const player of support) {
    mv[player]={
      x:clampRange(state.a[player].x+randomBetween(rng,60,260),-475,470),
      y:clampRange(state.a[player].y+randomBetween(rng,-150,150),-215,215)
    };
  }
  return {mv,k:{i:owner,t:'passe',x:target.x,y:target.y},to:receiver};
}
function positionScore(state) {
  const carrier=state.a[state.own],blockers=state.d.slice(1);
  const space=Math.min(...blockers.map(p=>dist(p,carrier)));
  const beaten=blockers.filter(p=>p.x<state.b.x).length;
  return state.b.x+Math.min(space,150)*0.8+beaten*90;
}
function tryPass(state, rng, context={}, deadline=Infinity, movementBudget=HBR2_MAXIMUM_MOVEMENT_ACTIONS) {
  if(!Number.isInteger(state.own)) return null;
  const order=buildPassOrder(state,rng,context.tactic||'',motifCounts(context.knowledge),movementBudget,context.targetPasses||2);
  let result=null;
  for(const hold of [0,12,30]) {
    if(Date.now()>=deadline) return null;
    order.k.h=hold;
    result=sim(state,order,true);
    if(result.ev.pass===1) break;
  }
  const receiver=order.to;
  if(result.ev.pass!==1||result.ev.end==='perdeu'||result.s.own!==receiver){
    if(context.diagnostics&&!context.diagnostics.failedAttempt)
      context.diagnostics.failedAttempt={orders:[clone(order)],passCount:1,
        movementCount:order.mv.filter(Boolean).length,score:-9999,end:result.ev.end||null};
    const reason=result.ev.end==='perdeu'?'defensive_turnover':result.ev.pass!==1?'receiver_not_reached': 'different_red_player_received';
    if(context.diagnostics){
      context.diagnostics.passFailureReasons=context.diagnostics.passFailureReasons||{};
      context.diagnostics.passFailureReasons[reason]=(Number(context.diagnostics.passFailureReasons[reason])||0)+1;
      context.diagnostics.passFailureSamples=context.diagnostics.passFailureSamples||[];
      if(context.diagnostics.passFailureSamples.length<3)context.diagnostics.passFailureSamples.push({
        reason,owner:state.own,receiver,targetPasses:context.targetPasses,
        startBall:{x:Number(state.b.x.toFixed(1)),y:Number(state.b.y.toFixed(1))},
        startCarrier:{x:Number(state.a[state.own].x.toFixed(1)),y:Number(state.a[state.own].y.toFixed(1))},
        receiverStart:{x:Number(state.a[receiver].x.toFixed(1)),y:Number(state.a[receiver].y.toFixed(1))},
        carrierMove:order.mv[state.own],receiverMove:order.mv[receiver],aim:result.ev.aim,
        end:result.ev.end,possessor:result.s.own,finalBall:{x:Number(result.s.b.x.toFixed(1)),y:Number(result.s.b.y.toFixed(1))},
        frames:result.F.length,defender:result.ev.who??null
      });
    }
    return null;
  }
  const movements=order.mv.map((point,player)=>point?({
    type:'move',player,target:{x:Number(point.x.toFixed(2)),y:Number(point.y.toFixed(2))}
  }):null).filter(Boolean);
  const actualTarget={x:Number((result.ev.aim?.x??order.k.x).toFixed(2)),y:Number((result.ev.aim?.y??order.k.y).toFixed(2))};
  const learned=technicalQualityScore(context.technicalModel,context.techniqueLibrary,state,state.own,actualTarget,'pass');
  return {state:result.s,order:clone(order),actions:[...movements,{type:'pass',player:state.own,receiver,target:actualTarget,holdFrames:order.k.h,simulatedFrames:result.F.length}],technicalRecommendation:learned?.recommendation||null,bonus:(learned?.score||0)*120};
}
function tryShot(state, rng, deadline=Infinity, technicalModel=null, techniqueLibrary=null, movementBudget=HBR2_MAXIMUM_MOVEMENT_ACTIONS) {
  const owner=state.own;
  if(!Number.isInteger(owner)) return null;
  const angles=shuffle([-68,-48,-28,-10,10,28,48,68,0],rng);
  let best=null,bestScore=-Infinity;
  const maxRunners=Math.max(0,Math.min(2,Math.floor(movementBudget)));
  const runnerCounts=shuffle(Array.from({length:maxRunners+1},(_,index)=>index),rng);
  for(const y of angles) {
    if(Date.now()>=deadline) return null;
    for(const runnerCount of runnerCounts) {
      if(Date.now()>=deadline) return null;
      const mv=[null,null,null];
      const runners=shuffle([0,1,2].filter(i=>i!==owner),rng).slice(0,runnerCount);
      for(const player of runners) {
        const direction=state.a[player].y<=0?1:-1;
        mv[player]={
          x:clampRange(state.a[player].x+randomBetween(rng,35,125),-475,520),
          y:clampRange(state.a[player].y+direction*randomBetween(rng,18,92),-215,215)
        };
      }
      const order={mv,k:{i:owner,t:'chute',x:550,y}};
      const result=sim(state,order,true);
      const shotCount=result.ev.kicks.filter(k=>k.kind==='chute').length;
      if(result.ev.end==='gol' && shotCount===1) {
        const movements=mv.map((point,player)=>point?({
          type:'move',player,target:{x:Number(point.x.toFixed(2)),y:Number(point.y.toFixed(2))}
        }):null).filter(Boolean);
        const candidate={order:clone(order),actions:[...movements,{type:'shoot',player:owner,target:{x:550,y},simulatedFrames:result.F.length}],proof:{goalConfirmed:true,defendersActive:true,engine:HBR2_CHALLENGE_ENGINE_VERSION,simulatedFrames:result.F.length,shotCount:1}};
        const goalkeeper=result.s.d?.[0]||state.d?.[0]||null;
        const learned=technicalQualityScore(technicalModel,techniqueLibrary,state,owner,{x:550,y},'shot',goalkeeper);
        candidate.technicalRecommendation=learned?.recommendation||null;
        if(!learned)return candidate;
        if(learned.score>bestScore){best=candidate;bestScore=learned.score;}
      }
    }
  }
  return best;
}
function replayOrders(initialState,orders,minimumPasses=HBR2_MINIMUM_BUILD_UP_PASSES,maximumPasses=HBR2_MAXIMUM_BUILD_UP_PASSES) {
  if(!Array.isArray(orders)||!orders.length) return {ok:false,reason:'missing_orders'};
  const startValidation = validateBuildUpStartState(initialState);
  if (!startValidation.ok) return {ok:false,reason:startValidation.reason,minimumGoalDistance:startValidation.minimumGoalDistance,goalLineDistance:startValidation.goalLineDistance};
  let state=clone(initialState),shots=0,passes=0,totalFrames=0;
  for(let index=0;index<orders.length;index++) {
    const order=orders[index];
    if(!order||!Array.isArray(order.mv)||order.mv.length!==3||!order.k) return {ok:false,reason:'invalid_order'};
    const result=sim(state,order,true);
    totalFrames+=result.F.length;
    const chain=chainOfOrder(order);
    passes+=chain.filter(a=>a.t==='passe').length;
    shots+=chain.filter(a=>a.t==='chute').length;
    if(result.ev.end==='perdeu') return {ok:false,reason:'defensive_turnover',index};
    if(index<orders.length-1 && result.ev.end==='gol') return {ok:false,reason:'goal_before_last_order',index};
    if(index===orders.length-1 && result.ev.end!=='gol') return {ok:false,reason:'goal_not_confirmed',index};
    state=result.s;
  }
  const buildUp = validateBuildUpDepth(orders, minimumPasses, maximumPasses);
  if(!buildUp.ok) return {ok:false,shots,passes,totalFrames,passCount:buildUp.passCount,movementCount:buildUp.movementCount,reason:buildUp.reason,minimumPasses:buildUp.minimumPasses,maximumPasses:buildUp.maximumPasses};
  const oneShot=shots===1;
  return {ok:oneShot,shots,passes,totalFrames,passCount:buildUp.passCount,movementCount:buildUp.movementCount,minimumPasses:buildUp.minimumPasses,maximumPasses:buildUp.maximumPasses,reason:oneShot?null:'shot_count_must_equal_one'};
}
export function replayScenarioSolution(scenario, options={}) {
  if(!scenario||!validateState(scenario.s)) return {ok:false,reason:'invalid_state'};
  return replayOrders(scenario.s,scenario.solution?.orders,Math.max(HBR2_MINIMUM_BUILD_UP_PASSES,Math.floor(Number(options.minimumPasses??HBR2_MINIMUM_BUILD_UP_PASSES)||0)));
}
export function findGoalPath(initialState, options={}) {
  if(!validateState(initialState)) throw new Error('Estado inicial inválido: exige 3 atacantes, 3 defensores e posse válida no Bazinga x3.');
  const budgetMs=Math.max(50,Math.min(5000,Number(options.budgetMs)||650));
  const startedAt=Date.now(),deadline=startedAt+budgetMs;
  const rng=seededRandom(options.seed||fingerprint(initialState,'seed',[]));
  const minimumPasses=Math.max(1,Math.min(HBR2_MAXIMUM_BUILD_UP_PASSES,Math.floor(Number(options.minimumPasses??HBR2_MINIMUM_BUILD_UP_PASSES)||HBR2_MINIMUM_BUILD_UP_PASSES)));
  const maximumPasses=Math.max(minimumPasses,Math.min(HBR2_MAXIMUM_BUILD_UP_PASSES,Math.floor(Number(options.maximumPasses??HBR2_MAXIMUM_BUILD_UP_PASSES)||HBR2_MAXIMUM_BUILD_UP_PASSES)));
  const requestedTarget=Number(options.targetPasses);
  const targetPasses=Number.isInteger(requestedTarget)
    ?Math.max(minimumPasses,Math.min(maximumPasses,requestedTarget))
    :randomInt(rng,minimumPasses,maximumPasses);
  const diagnostics=options.diagnostics&&typeof options.diagnostics==='object'?options.diagnostics:null;
  const count=(key,amount=1)=>{if(diagnostics)diagnostics[key]=(Number(diagnostics[key])||0)+amount};
  const root={state:clone(initialState),actions:[],orders:[],assessments:[],score:positionScore(initialState)};
  let frontier=[root],attempts=0,passes=0,bestPartial=null;
  const notePartial=node=>{if(!node.orders.length)return;const cand={orders:node.orders,passCount:node.actions.filter(a=>a.type==='pass').length,movementCount:node.actions.filter(a=>a.type==='move').length,score:node.score};if(!bestPartial||cand.orders.length>bestPartial.orders.length||(cand.orders.length===bestPartial.orders.length&&cand.score>bestPartial.score))bestPartial=cand};
  const context={tactic:options.tactic,targetPasses,knowledge:options.knowledge,technicalModel:options.technicalModel,techniqueLibrary:options.techniqueLibrary,diagnostics};
  while(Date.now()<deadline) {
    if(!frontier.length) break;
    attempts++;
    const node=frontier.shift();notePartial(node);
    const currentMovementCount=node.actions.filter(action=>action.type==='move').length;
    if(node.orders.length===targetPasses&&node.state.b.x>=60) {
      const finish=tryShot(node.state,rng,deadline,options.technicalModel,options.techniqueLibrary,HBR2_MAXIMUM_MOVEMENT_ACTIONS-currentMovementCount);
      if(!finish) count('shotSearchFailed');
      else {
        const orders=[...node.orders,finish.order],actions=[...node.actions,...finish.actions];
        const verification=replayOrders(initialState,orders,targetPasses,targetPasses);
        if(!verification.ok) {
          count('replayRejected');
          if(diagnostics){
            diagnostics.replayReasons=diagnostics.replayReasons||{};
            diagnostics.replayReasons[verification.reason]=(Number(diagnostics.replayReasons[verification.reason])||0)+1;
          }
        } else {
          const assessments=finish.technicalRecommendation?[...node.assessments,finish.technicalRecommendation]:node.assessments;
          const passCount=actions.filter(a=>a.type==='pass').length;
          const movementCount=actions.filter(a=>a.type==='move').length;
          count('solutionsValidated');
          count('solverAttempts',attempts);
          count('passesFound',passes);
          if(diagnostics)diagnostics.elapsedMs=(Number(diagnostics.elapsedMs)||0)+(Date.now()-startedAt);
          const stageBudgets=deriveThorStageBudgets(orders,options.seed||'thor');
          return {
            actions,orders,passCount,movementCount,stageBudgets,
            proof:{...finish.proof,attempts,stageBudgets,passCount,minimumPasses:targetPasses,maximumPasses:targetPasses,targetPasses,movementCount,maximumMovements:HBR2_MAXIMUM_MOVEMENT_ACTIONS,replayed:true,replayFrames:verification.totalFrames,technicalDecisionSummary:assessments.length?{assessedActions:assessments.length,goodPreferred:assessments.filter(x=>x.quality==='good').length,neutralPreferred:assessments.filter(x=>x.quality==='neutral').length,poorPreferred:assessments.filter(x=>x.quality==='poor').length,meanConfidence:Number((assessments.reduce((sum,x)=>sum+(Number(x.confidence)||0),0)/assessments.length).toFixed(4))}:null}
          };
        }
      }
    }
    if(node.orders.length>=targetPasses) continue;
    const passesAfterThis=targetPasses-node.orders.length-1;
    const movementBudget=HBR2_MAXIMUM_MOVEMENT_ACTIONS-currentMovementCount-passesAfterThis;
    if(movementBudget<1) continue;
    let found=0;
    for(let i=0;i<14&&found<5&&Date.now()<deadline;i++) {
      const step=tryPass(node.state,rng,context,deadline,movementBudget);
      if(!step) continue;
      found++;passes++;
      frontier.push({
        state:step.state,
        actions:[...node.actions,...step.actions],
        orders:[...node.orders,step.order],
        assessments:step.technicalRecommendation?[...node.assessments,step.technicalRecommendation]:node.assessments,
        score:positionScore(step.state)+step.bonus-node.orders.length*40+randomBetween(rng,-80,80)
      });
    }
    if(!found) count('passSearchFailed');
    frontier.sort((a,b)=>b.score-a.score);
    frontier.length=Math.min(frontier.length,40);
  }
  count('solverAttempts',attempts);
  count('passesFound',passes);
  count('solverBudgetExpired');
  if(diagnostics)diagnostics.bestPartial=bestPartial||diagnostics.failedAttempt||null;
  if(diagnostics)diagnostics.elapsedMs=(Number(diagnostics.elapsedMs)||0)+(Date.now()-startedAt);
  return null;
}
export function generateSolvedScenario(options={}) {
  const seed=String(options.seed||crypto.randomUUID());
  const rng=seededRandom(seed);
  const knowledge=options.knowledge||{};
  const budgetMs=Math.max(50,Math.min(5000,Number(options.budgetMs)||650));
  const used=options.used||[];
  const maxCandidates=Math.max(1,Math.min(100,Number(options.maxCandidates)||24));
  const totalBudgetMs=Math.max(250,Math.min(30_000,Number(options.totalBudgetMs)||maxCandidates*budgetMs));
  const deadline=Date.now()+totalBudgetMs;
  const templateOrder=options.template?[options.template]:knowledgeWeightedOrder(TEMPLATES,knowledge,rng);
  const diagnostics=options.diagnostics&&typeof options.diagnostics==='object'?options.diagnostics:null;
  const minimumPasses=Math.max(1,Math.min(HBR2_MAXIMUM_BUILD_UP_PASSES,Math.floor(Number(options.minimumPasses??HBR2_MINIMUM_BUILD_UP_PASSES)||HBR2_MINIMUM_BUILD_UP_PASSES)));
  const maximumPasses=Math.max(minimumPasses,Math.min(HBR2_MAXIMUM_BUILD_UP_PASSES,Math.floor(Number(options.maximumPasses??HBR2_MAXIMUM_BUILD_UP_PASSES)||HBR2_MAXIMUM_BUILD_UP_PASSES)));
  const count=(key,amount=1)=>{if(diagnostics)diagnostics[key]=(Number(diagnostics[key])||0)+amount};
  if(diagnostics){
    diagnostics.byTactic=diagnostics.byTactic||{};
    diagnostics.totalBudgetMs=totalBudgetMs;
    diagnostics.maxCandidates=maxCandidates;
    diagnostics.templatesConsidered=templateOrder.map(item=>item.id);
  }
  for(let candidate=0;candidate<maxCandidates;candidate++) {
    const remaining=deadline-Date.now();
    if(remaining<50){count('generationBudgetExpired');break}
    const template=templateOrder[candidate%templateOrder.length];
    const category=diagnostics?(diagnostics.byTactic[template.id]||(diagnostics.byTactic[template.id]={candidates:0,duplicates:0,unsolved:0,validated:0})):null;
    if(category)category.candidates++;
    count('candidatesEvaluated');
    const targetPasses=Number.isInteger(Number(options.targetPasses))
      ?Math.max(minimumPasses,Math.min(maximumPasses,Number(options.targetPasses)))
      :randomInt(rng,minimumPasses,maximumPasses);
    const state=makeInitialState(template,rng,targetPasses);
    if(nearDuplicate(state,template.id,used)) { count('nearDuplicateRejected');if(category)category.duplicates++;continue; }
    const solverDiagnostics={};
    const solution=findGoalPath(state,{
      seed:seed+':solver:'+candidate+':'+template.id+':passes-'+targetPasses,
      budgetMs:Math.max(50,Math.min(budgetMs,remaining)),
      tactic:template.id,knowledge,
      minimumPasses,maximumPasses,targetPasses,
      technicalModel:options.technicalModel,techniqueLibrary:options.techniqueLibrary,
      diagnostics:solverDiagnostics
    });
    if(diagnostics){
      for(const [key,value] of Object.entries(solverDiagnostics)){
        if(key==='replayReasons'||key==='passFailureReasons'){
          diagnostics[key]=diagnostics[key]||{};
          for(const [reason,n] of Object.entries(value||{}))diagnostics[key][reason]=(Number(diagnostics[key][reason])||0)+Number(n||0);
        }else if(key==='passFailureSamples'){
          diagnostics.passFailureSamples=[...(diagnostics.passFailureSamples||[]),...(Array.isArray(value)?value:[])].slice(0,12);
        }else if(key!=='elapsedMs')diagnostics[key]=(Number(diagnostics[key])||0)+Number(value||0);
        else diagnostics.solverElapsedMs=(Number(diagnostics.solverElapsedMs)||0)+Number(value||0);
      }
    }
    if(!solution){count('unsolvedCandidates');if(category)category.unsolved++;continue}
    count('validatedCandidates');if(category)category.validated++;
    const id=crypto.createHash('sha256').update(seed+':'+candidate+':'+fingerprint(state,template.id,solution.actions)).digest('hex').slice(0,20);
    if(diagnostics)diagnostics.totalElapsedMs=totalBudgetMs-(deadline-Date.now());
    return {
      id,name:template.label,category:template.id,field:'BAZINGA.hbs',
      sourceMode:'original_synthetic',provenance:'original_synthetic',
      generatedAt:new Date().toISOString(),s:state,
      solution:{schemaVersion:3,actions:solution.actions,orders:solution.orders,stageBudgets:solution.stageBudgets,passCount:solution.passCount,movementCount:solution.movementCount,shotCount:1,proof:solution.proof},
      fingerprint:fingerprint(state,template.id,solution.actions),
      learningContext:{
        tactic:template.id,
        technicalModelUsed:options.technicalModel?.status!=='insufficient_data' && Array.isArray(options.technicalModel?.w),
        technicalDecisionSummary:solution.proof.technicalDecisionSummary||null,
        sourceReplayCount:Number(knowledge.sourceReplayCount)||0,
        acceptedMatchCount:Number(knowledge.acceptedMatchCount)||0,
        motifCounts:Object.fromEntries(template.motifs.map(key=>[key,motifNumber(motifCounts(knowledge),key)])),
        lowConfidence:(Number(knowledge.acceptedMatchCount)||0)<50
      },
      _registry:{category:template.id,vector:stateVector(state)}
    };
  }
  if(diagnostics)diagnostics.totalElapsedMs=totalBudgetMs-(deadline-Date.now());
  return null;
}
export async function generateDailyScenarios(options={}) {
  const count=5;
  const used=(options.used||[]).slice();
  const rng=seededRandom(options.seed||new Date().toISOString());
  const knowledge=options.knowledge||{};
  const deadline=Date.now()+Math.max(1000,Math.min(30*60*1000,Number(options.totalBudgetMs)||12*60*1000));
  const templates=knowledgeWeightedOrder(TEMPLATES,knowledge,rng);
  // REGRA do jojos: TODO desafio tem 3 lances (2 passes + chute).
  const passTargets=[2,2,2,2,2];
  const scenarios=[];
  const failures=[];
  for(let index=0;index<count;index++) {
    let accepted=null;
    for(let attempt=0;attempt<24&&!accepted&&Date.now()<deadline;attempt++) {
      const template=templates[(index+attempt)%templates.length];
      const remaining=Math.max(0,deadline-Date.now());
      if(remaining<100) break;
      accepted=generateSolvedScenario({
        seed:String(options.seed||'daily')+':'+index+':'+attempt+':'+crypto.randomUUID(),
        template,used,budgetMs:Math.min(options.budgetMs||1100,remaining),
        totalBudgetMs:Math.min(remaining,Math.max(250,Number(options.scenarioBudgetMs)||6500)),
        maxCandidates:options.maxCandidates||20,knowledge,technicalModel:options.technicalModel,techniqueLibrary:options.techniqueLibrary,
        minimumPasses:2,maximumPasses:2,targetPasses:passTargets[index]
      });
    }
    if(!accepted) {
      failures.push({slot:index+1,reason:'no_goal_solution_confirmed_with_active_defense',targetPasses:passTargets[index]});
      break;
    }
    used.push(accepted._registry);
    const {_registry,...publicScenario}=accepted;
    scenarios.push(publicScenario);
  }
  if(scenarios.length!==count) {
    return {ok:false,status:'incomplete',required:count,generated:scenarios.length,failures,scenarios};
  }
  return {
    ok:true,status:'ready',date:options.date||null,scenarioCount:5,scenarios,
    provenance:{originalSynthetic:5,replayInspiredAdapted:0,originalShare:1,adaptedShare:0},
    validation:{
      engine:HBR2_CHALLENGE_ENGINE_VERSION,allGoalsConfirmed:true,activeDefense:true,exactlyOneShotEach:true,
      passCounts:scenarios.map(scenario=>scenario.solution.passCount),
      movementCounts:scenarios.map(scenario=>scenario.solution.movementCount),
      variableBuildUp:false,lancesPorDesafio:3,uniqueFingerprints:new Set(scenarios.map(scenario=>scenario.fingerprint)).size===5
    }
  };
}
export async function generateInfiniteScenarioForAccount(options={}) {
  const history=Array.isArray(options.history)?options.history:[];
  const diagnostics=options.diagnostics&&typeof options.diagnostics==='object'?options.diagnostics:{};
  const result=generateSolvedScenario({
    seed:options.seed||crypto.randomUUID(),
    used:history,
    budgetMs:options.budgetMs||1100,
    totalBudgetMs:options.totalBudgetMs||7000,
    maxCandidates:options.maxCandidates||30,
    knowledge:options.knowledge||{},
    technicalModel:options.technicalModel,techniqueLibrary:options.techniqueLibrary,
    diagnostics,
    minimumPasses:Math.max(1,Math.min(HBR2_MAXIMUM_BUILD_UP_PASSES,Math.floor(Number(options.minimumPasses??HBR2_MINIMUM_BUILD_UP_PASSES)||HBR2_MINIMUM_BUILD_UP_PASSES))),
    maximumPasses:Math.max(1,Math.min(HBR2_MAXIMUM_BUILD_UP_PASSES,Math.floor(Number(options.maximumPasses??HBR2_MAXIMUM_BUILD_UP_PASSES)||HBR2_MAXIMUM_BUILD_UP_PASSES))),
    targetPasses:Number.isInteger(Number(options.targetPasses))?Number(options.targetPasses):undefined
  });
  if(!result) return {ok:false,status:'rejected',reason:'no_goal_solution_confirmed_with_active_defense',diagnostics};
  const {_registry,...scenario}=result;
  return {ok:true,scenario,historyEntry:_registry,diagnostics};
}
export function validateScenarioArtifact(bundle) {
  if(!bundle||bundle.scenarioCount!==5||!Array.isArray(bundle.scenarios)||bundle.scenarios.length!==5) return false;
  const ids=new Set(),fingerprints=new Set();
  for(const scenario of bundle.scenarios) {
    if(!scenario?.id||ids.has(scenario.id)||!validateState(scenario.s)||scenario.solution?.proof?.goalConfirmed!==true||
       scenario.solution?.proof?.defendersActive!==true||scenario.solution?.proof?.replayed!==true||scenario.solution?.shotCount!==1||scenario.solution?.orders?.length!==3||
       scenario.solution?.actions?.filter(a=>a.type==='shoot').length!==1||!validateThorStageBudgets(scenario.solution?.orders,scenario.solution?.stageBudgets)||!scenario.fingerprint||
       fingerprints.has(scenario.fingerprint)||!replayScenarioSolution(scenario,{minimumPasses:HBR2_MINIMUM_BUILD_UP_PASSES}).ok) return false;
    ids.add(scenario.id);fingerprints.add(scenario.fingerprint);
  }
  return true;
}
export function validateBazingaPlayerContactInvariant() {
  const minimumDistance=HAXBALL_PHYSICS.player.radius*2;
  const cases=[[{x:0,y:0,vx:1,vy:0},{x:20,y:0,vx:-1,vy:0}],[{x:0,y:0,vx:0,vy:0},{x:0,y:0,vx:0,vy:0}]];
  const distances=cases.map(([a,b])=>{resolvePlayerPair(a,b);return Math.hypot(a.x-b.x,a.y-b.y)});
  return {ok:distances.every(distance=>distance>=minimumDistance-1e-9),distances,minimumDistance,physicsVersion:HBR2_CHALLENGE_ENGINE_VERSION};
}
export function simulateBazingaOrder(initialState,order={},options={}) {
  if(!validateState(initialState)) throw new Error('Estado inicial inválido.');
  const normalized={...order,mv:Array.isArray(order.mv)?order.mv:[null,null,null]};
  return sim(initialState,normalized,options.defenders!==false);
}
export { validateState };
const HAXBALL_PHYSICS=Object.freeze({
 player:Object.freeze({radius:15,invMass:0.5,bCoef:0,damping:0.96,acceleration:0.11,kickingAcceleration:0.083,kickingDamping:0.96,kickStrength:5}),
 ball:Object.freeze({radius:6.25,bCoef:0.4,invMass:1.5,damping:0.99})
});
const HAXBALL_FIELD=Object.freeze({
 halfWidth:550,halfHeight:240,goalHalfHeight:80,
 playerHalfWidth:620,playerHalfHeight:270,
 ballWallSegments:[
  {a:[-550,240],b:[550,240],bCoef:1},
  {a:[-550,-240],b:[550,-240],bCoef:1},
  {a:[-550,80],b:[-550,240],bCoef:1.15},
  {a:[-550,-80],b:[-550,-240],bCoef:1.15},
  {a:[550,80],b:[550,240],bCoef:1.15},
  {a:[550,-240],b:[550,-80],bCoef:1.15},
  {a:[-557.5,80],b:[-557.5,240],bCoef:1},
  {a:[-557.5,-240],b:[-557.5,-80],bCoef:1},
  {a:[557.5,-240],b:[557.5,-80],bCoef:1},
  {a:[557.5,80],b:[557.5,240],bCoef:1}
 ],
 goalPocketSegments:[
  {a:[-550,-80],b:[-590,-80],bCoef:0.1},
  {a:[-590,-80],b:[-590,80],bCoef:0.1},
  {a:[-590,80],b:[-550,80],bCoef:0.1},
  {a:[550,-80],b:[590,-80],bCoef:0.1},
  {a:[590,-80],b:[590,80],bCoef:0.1},
  {a:[590,80],b:[550,80],bCoef:0.1}
 ],
 goalPosts:[
  {x:-550,y:80,radius:5,bCoef:0.5},
  {x:-550,y:-80,radius:5,bCoef:0.5},
  {x:550,y:80,radius:5,bCoef:0.5},
  {x:550,y:-80,radius:5,bCoef:0.5}
 ]
});
const PLAYER_BALL_CONTACT_DISTANCE=HAXBALL_PHYSICS.player.radius+HAXBALL_PHYSICS.ball.radius;
const HAXBALL_KICK_IMPULSE=HAXBALL_PHYSICS.player.kickStrength*HAXBALL_PHYSICS.ball.invMass;
const PASS_FORCE_MIN=.55,PASS_FORCE_MAX=1.25,BLUE_PERCEPTION_DELAY_FRAMES=12,RED_CONTROL_MAX_SPEED=7.2;
const passForceOf=action=>action?.t==='passe'?Math.max(PASS_FORCE_MIN,Math.min(PASS_FORCE_MAX,Number(action.force)||1)):1;
// Fila de ações do lance: k = 1ª ação, seq = seguintes (tabela/2º/3º passe e chute).
// o.f continua sendo seq[0] pra compatibilidade com desenhos antigos.
const chainOf=o=>[o?.k,...(Array.isArray(o?.seq)?o.seq:o?.f?[o.f]:[])].filter(Boolean);
const plannedPasses=o=>chainOf(o).filter(a=>a.t==='passe').length;
const plannedShot=o=>chainOf(o).some(a=>a.t==='chute');
// Tabela: a bola volta pra quem deu o 1º passe. Ele toca primeiro e corre depois (não leva a bola junto).
const isTabela=o=>o?.k?.t==='passe'&&chainOf(o).slice(1).some(a=>a.t==='passe'&&a.to===o.k.i);
const setSeq=(o,seq)=>{o.seq=seq;o.f=seq[0]||null;return o};
const appendAction=(o,action)=>setSeq(o,[...(Array.isArray(o.seq)?o.seq:o.f?[o.f]:[]),action]);
const PLAYER_MAX_SPEED=HAXBALL_PHYSICS.player.acceleration/(1-HAXBALL_PHYSICS.player.damping);
const PLAYER_LIMIT_X=HAXBALL_FIELD.playerHalfWidth-HAXBALL_PHYSICS.player.radius;
const PLAYER_LIMIT_Y=HAXBALL_FIELD.playerHalfHeight-HAXBALL_PHYSICS.player.radius;
const BALL_LIMIT_X=HAXBALL_FIELD.halfWidth-HAXBALL_PHYSICS.ball.radius;
const BALL_LIMIT_Y=HAXBALL_FIELD.halfHeight-HAXBALL_PHYSICS.ball.radius;
const cl=(v,a)=>Math.max(-a,Math.min(a,v)),dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
function run(q,t,acc){
 const dx=t.x-q.x,dy=t.y-q.y,l=Math.hypot(dx,dy);
 const damping=HAXBALL_PHYSICS.player.damping,maxSpeed=acc/(1-damping);
 const speed=Math.min(maxSpeed,Math.sqrt(Math.max(0,2*acc*l)));
 const wantedX=l>0?dx/l*speed:0,wantedY=l>0?dy/l*speed:0;
 let ax=wantedX-q.vx,ay=wantedY-q.vy;
 const change=Math.hypot(ax,ay);
 if(change>acc){ax*=acc/change;ay*=acc/change}
 q.vx+=ax;q.vy+=ay;
}
function projectPlayer(p,target,frames,acc=HAXBALL_PHYSICS.player.acceleration){
 const q={...p};
 for(let t=0;t<frames;t++){
  if(target)run(q,target,acc);
  q.x=cl(q.x+q.vx,PLAYER_LIMIT_X);q.y=cl(q.y+q.vy,PLAYER_LIMIT_Y);
  q.vx*=HAXBALL_PHYSICS.player.damping;q.vy*=HAXBALL_PHYSICS.player.damping;
 }
 return q;
}
function ballFlightFrames(from,to,passer,force=1){
 const dx=to.x-from.x,dy=to.y-from.y,d=Math.hypot(dx,dy);
 if(d<1)return 1;
 const speed=Math.max(2,HAXBALL_KICK_IMPULSE*force+(passer.vx*dx+passer.vy*dy)/d);
 const ratio=1-d*(1-HAXBALL_PHYSICS.ball.damping)/speed;
 if(ratio<=0)return 120;
 return Math.max(1,Math.min(120,Math.ceil(Math.log(ratio)/Math.log(HAXBALL_PHYSICS.ball.damping))));
}
function passFutureTarget(S0,o,receiver){
 const player=S0.a[receiver],movement=!o.dep?.[receiver]&&o.mv&&o.mv[receiver]||null,passer=S0.a[o.k.i];
 const approachFrames=S0.own===o.k.i?0:Math.min(90,Math.ceil(dist(passer,S0.b)/1.5));
 let frames=Math.max(1,Math.min(120,approachFrames+Math.ceil(dist(S0.b,player)/HAXBALL_KICK_IMPULSE)));
 let projected={...player};
 for(let i=0;i<4;i++){
  projected=projectPlayer(player,movement,frames,HAXBALL_PHYSICS.player.acceleration);
  const aimAngle=Math.atan2(projected.y-S0.b.y,projected.x-S0.b.x);
  const turnAngle=Math.atan2(Math.sin(aimAngle-(S0.ang||0)),Math.cos(aimAngle-(S0.ang||0)));
  const turnFrames=Math.ceil(Math.abs(turnAngle)/0.4)+(o.k.h||0);
  frames=approachFrames+turnFrames+ballFlightFrames(S0.b,projected,passer,passForceOf(o.k));
 }
 return{x:projected.x,y:projected.y,frames};
}
function collideDiscSegment(disc,segment,radius,restitution){
 const ax=segment.a[0],ay=segment.a[1],dx=segment.b[0]-ax,dy=segment.b[1]-ay;
 const length2=dx*dx+dy*dy;
 const t=length2?Math.max(0,Math.min(1,((disc.x-ax)*dx+(disc.y-ay)*dy)/length2)):0;
 const cx=ax+dx*t,cy=ay+dy*t,ox=disc.x-cx,oy=disc.y-cy,d=Math.hypot(ox,oy);
 if(d>=radius)return;
 let nx,ny;
 if(d>1e-7){nx=ox/d;ny=oy/d}else{const length=Math.hypot(dx,dy)||1;nx=-dy/length;ny=dx/length}
 disc.x=cx+nx*radius;disc.y=cy+ny*radius;
 const vn=disc.vx*nx+disc.vy*ny;
 if(vn<0){const impulse=(1+restitution)*vn;disc.vx-=impulse*nx;disc.vy-=impulse*ny}
}
function collideDiscPost(disc,post,radius,restitution){
 const dx=disc.x-post.x,dy=disc.y-post.y,d=Math.hypot(dx,dy),minimum=radius+post.radius;
 if(d>=minimum)return;
 const nx=d>1e-7?dx/d:1,ny=d>1e-7?dy/d:0;
 disc.x=post.x+nx*minimum;disc.y=post.y+ny*minimum;
 const vn=disc.vx*nx+disc.vy*ny;
 if(vn<0){const impulse=(1+restitution)*vn;disc.vx-=impulse*nx;disc.vy-=impulse*ny}
}
function resolveBallField(b){
 const ball=HAXBALL_PHYSICS.ball,r=ball.radius;
 for(const wall of HAXBALL_FIELD.ballWallSegments)collideDiscSegment(b,wall,r,ball.bCoef*wall.bCoef);
 for(const wall of HAXBALL_FIELD.goalPocketSegments)collideDiscSegment(b,wall,r,ball.bCoef*wall.bCoef);
 for(const post of HAXBALL_FIELD.goalPosts)collideDiscPost(b,post,r,ball.bCoef*post.bCoef);
 return b.x>=557.5&&Math.abs(b.y)<HAXBALL_FIELD.goalHalfHeight;
}
function resolvePlayerPair(a,b){
 const minimum=HAXBALL_PHYSICS.player.radius*2,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
 if(!d||d>=minimum)return;
 const nx=dx/d,ny=dy/d,overlap=minimum-d;
 const invA=HAXBALL_PHYSICS.player.invMass,invB=HAXBALL_PHYSICS.player.invMass,total=invA+invB;
 a.x-=nx*overlap*(invA/total);a.y-=ny*overlap*(invA/total);
 b.x+=nx*overlap*(invB/total);b.y+=ny*overlap*(invB/total);
 const closing=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
 if(closing<0){
  const impulse=-(1+HAXBALL_PHYSICS.player.bCoef)*closing/total;
  a.vx-=impulse*invA*nx;a.vy-=impulse*invA*ny;
  b.vx+=impulse*invB*nx;b.vy+=impulse*invB*ny;
 }
}
function resolvePlayerPost(p,post){
 const minimum=HAXBALL_PHYSICS.player.radius+post.radius,dx=p.x-post.x,dy=p.y-post.y,d=Math.hypot(dx,dy);
 if(d>=minimum)return;
 const nx=d>1e-7?dx/d:1,ny=d>1e-7?dy/d:0;
 p.x=post.x+nx*minimum;p.y=post.y+ny*minimum;
 const vn=p.vx*nx+p.vy*ny;
 if(vn<0){p.vx-=vn*nx;p.vy-=vn*ny}
}
function predictBallTrajectory(b,maxFrames=90,padGoal=false){
 const path=[{x:b.x,y:b.y}],bounces=[],q={...b},damping=HAXBALL_PHYSICS.ball.damping;
 for(let i=1;i<=maxFrames;i++){
  q.x+=q.vx;q.y+=q.vy;
  const beforeVx=q.vx,beforeVy=q.vy,goal=resolveBallField(q);
  if(Math.hypot(q.vx-beforeVx,q.vy-beforeVy)>.05)bounces.push({x:q.x,y:q.y});
  path.push({x:q.x,y:q.y});
  if(goal){
   if(padGoal)while(path.length<=maxFrames)path.push({x:q.x,y:q.y});
   return{path,bounces,goal:true};
  }
  q.vx*=damping;q.vy*=damping;
 }
 return{path,bounces,goal:false};
}
function predictBallPath(b,maxFrames=90){
 return predictBallTrajectory(b,maxFrames,true).path;
}
function predictKickTrajectory(k,maxFrames=170){
 const impulse=k.impulse||HAXBALL_KICK_IMPULSE;
 return predictBallTrajectory({
  x:k.x,y:k.y,
  vx:(k.vx||0)+Math.cos(k.a)*impulse,
  vy:(k.vy||0)+Math.sin(k.a)*impulse
 },maxFrames,false);
}
function ballAtFuture(path,frames){
 return path[Math.max(0,Math.min(path.length-1,Math.round(frames)))]||path[path.length-1];
}
function playerReachFrames(player,target){
 const d=dist(player,target),acc=HAXBALL_PHYSICS.player.acceleration;
 const damping=HAXBALL_PHYSICS.player.damping,terminal=acc*damping/(1-damping);
 const accelerateFrames=30,accelDistance=0.5*acc*accelerateFrames*accelerateFrames;
 if(d<=accelDistance)return Math.sqrt(2*d/acc);
 return accelerateFrames+(d-accelDistance)/terminal;
}
function blueInterceptTarget(player,path,offset=0){
 let best=path[0]||{x:0,y:0},bestGap=Infinity;
 for(let t=0;t<path.length;t+=3){
  const point=ballAtFuture(path,t+offset),eta=playerReachFrames(player,point),gap=eta-(t+offset);
  if(gap<bestGap){bestGap=gap;best=point}
  if(gap<=0)return point;
 }
 return best;
}
// IA AZUL (mesma no desafio, na solucao e no motor da VPS — se divergir,
// o gol vira falso): GK fecha angulo e sai no chute; azul mais perto
// pressiona quem tem a bola pelo lado do gol; o outro cobre a linha de
// passe pro recebedor mais perigoso. Sem fantasma: nao ve passe planejado,
// e depois que a bola sai tem atraso de percepcao (continua no ultimo alvo).
function blueTargetFor(s,p,i,ballPath){
 const b=s.b;
 if(i===0){
  // GK ESPERTO: sai do gol, fecha o angulo e ataca a bola solta.
  // Antes ele ficava plantado em x~470-505 com y pequeno: nao saia.
  if(s.own==null){
   // Bola solta vindo pro gol (chute/passe): vai no ponto de interceptacao,
   // mesmo que seja antes da area. Se a bola esta perto e lenta, sai nela.
   const hit=blueInterceptTarget(p,ballPath,0);
   const vel=Math.hypot(b.vx,b.vy);
   if(b.vx>0.5&&hit.x>90)return{x:Math.max(300,Math.min(515,hit.x-12)),y:cl(hit.y,120)};
   if(dist(p,b)<260&&vel<5.5)return{x:cl(b.x+b.vx*5,540),y:cl(b.y+b.vy*5,160)}; // ABAFAR bola solta perto
  }
  const carrier=s.own!=null?s.a[s.own]:null;
  const cx=carrier?carrier.x:b.x, cy=carrier?carrier.y:b.y;
  // Quanto mais perto o vermelho esta do gol, mais o GK SAI pra fechar:
  // cx=140 -> x~500 (fica), cx=300 -> x~428, cx=420 -> x~374 (saiu).
  // ABAFAR: portador perto e de frente pro gol -> GK sai NA BOLA,
  // nao fica plantado fechando angulo. Alvo colado entre portador e gol;
  // quanto mais perto, mais em cima dele (cx=380 -> alvo ~415 na altura dele).
  if(carrier&&cx>290){
   if(dist(p,b)<70)return{x:Math.min(540,b.x+carrier.vx*3),y:cl(b.y+carrier.vy*3,200)};
   if(Math.abs(cy)>=165)return{x:Math.max(440,Math.min(512,cx+40)),y:cl(cy*0.45,85)};
   const t=Math.max(0,Math.min(1,(cx-290)/150));
   return{x:Math.min(512,cx+58-38*t),y:cl(cy*(0.8+0.2*t),165)};
  }
  if(carrier&&cx>200&&Math.abs(cy)<130){
   return{x:Math.max(390,Math.min(500,cx+120)),y:cl(cy*0.85,130)};
  }
  const sai=Math.max(0,cx-120);
  const x=Math.max(365,Math.min(505,505-sai*0.45));
  // Acompanha a altura da bola/portador de verdade (antes y era ~metade).
  const y=cl(cy*150/(Math.max(50,550-cx)+150),74);
  return{x,y};
 }
 const perto=[1,2].sort((u,v)=>dist(s.d[u],b)-dist(s.d[v],b))[0];
 if(s.own!=null){
  const carrier=s.a[s.own];
  if(i===perto)return{x:cl(carrier.x+carrier.vx*7+15,590),y:cl(carrier.y+carrier.vy*7,245)};
  const recv=s.a.filter((_,j)=>j!==s.own).sort((u,v)=>v.x-u.x)[0];
  return recv?{x:cl(b.x+(recv.x-b.x)*0.58+18,590),y:cl(b.y+(recv.y-b.y)*0.58,245)}
             :{x:cl(b.x+70,590),y:cl(b.y,245)};
 }
 if(i===perto)return blueInterceptTarget(p,ballPath,0);
 const fut=ballAtFuture(ballPath,20);
 return{x:cl(fut.x+95,545),y:cl(fut.y*0.55,205)};
}
// primeiro azul que a bola encosta no trajeto deste frame
function blueContact(px,py,b,blues){
 const dx=b.x-px,dy=b.y-py,A=dx*dx+dy*dy,R=PLAYER_BALL_CONTACT_DISTANCE;let best=null;
 if(!A)return best;
 blues.forEach((q,i)=>{
  const fx=px-q.x,fy=py-q.y,B=fx*dx+fy*dy,C=fx*fx+fy*fy-R*R;
  if(B>=0)return;
  let t=0;
  if(C>0){const D=B*B-A*C;if(D<0)return;t=(-B-Math.sqrt(D))/A;if(t>1)return}
  if(!best||t<best.t)best={i,t};
 });
 return best;
}
// Devolução da tabela: segura só o necessário pra bola chegar junto com quem correu.
function esperaTabela(s,o,passe){
 const i=o.k.i,destino=o.mv[i];
 if(!isTabela(o)||passe?.t!=='passe'||passe.to!==i||!destino)return false;
 const falta=dist(s.a[i],destino);
 return falta>8&&falta/(PLAYER_MAX_SPEED*HAXBALL_PHYSICS.player.damping)>ballFlightFrames(s.b,passe,s.a[s.own],passForceOf(passe));
}
function sim(S0,o,def){
 const esperarMovimento=o.k?.t==='passe'&&(o.k.h||0)>0;
 let cur=esperarMovimento?{...o,dep:[false,false,false]}:o,r=simBase(S0,cur,def);
 if(o.k?.t!=='passe'||r.ev.end==='gol')return r;
 const sozinho=(base,i,fica)=>simBase(S0,{...base,k:{...o.k},mv:base.mv.map((q,j)=>j===i?null:q),...fica},def).ev.rec[i];
 if(!esperarMovimento&&!r.ev.rec.some(Boolean)){
  const dep=[false,false,false];
  o.mv.forEach((m,i)=>{if(m&&!(isTabela(o)&&i===o.k.i))dep[i]=!!sozinho(o,i,{f:null,c:null})});
  if(dep.some(Boolean)){cur={...o,dep};r=simBase(S0,cur,def)}
 }
 const j=o.f?.t==='passe'?o.f.to:null;
 if(!esperarMovimento&&Number.isInteger(j)&&!(isTabela(o)&&j===o.k.i)&&cur.mv[j]&&!cur.dep?.[j]&&r.ev.end!=='gol'&&r.ev.pass<2&&!r.ev.rec[j]&&sozinho(cur,j,{})){
  const dep=[...(cur.dep||[false,false,false])];dep[j]=true;
  r=simBase(S0,{...cur,dep},def);
 }
 return r;
}
function simBase(S0,o,def){
 if(o.k&&S0.own==null){
  const g=sim(S0,{...o,k:null,f:null,c:null},def).ev.got.findIndex(Boolean);
  if(g>=0&&g!==o.k.i&&g!==o.to)o.k.i=g;
 }
 const s=JSON.parse(JSON.stringify(S0)),b=s.b,F=[];
 const ev={dom:0,pass:0,end:null,kick:null,kicks:[],got:[],aim:null,rec:[],dep:o.dep||[]};
 let cd=0,kicked=0,last=null,turn=0,hold=0,lastKickFrame=-9999;
 const blueHome=s.d.map(p=>({x:p.x,y:p.y}));
 const blueLastTarget=s.d.map(p=>({x:p.x,y:p.y}));
 ev.bluePerceptionDelay=BLUE_PERCEPTION_DELAY_FRAMES;
 const passReceiver=o.k&&o.k.t==='passe'?(Number.isInteger(o.to)?o.to:-1):-1;
 const chain=chainOf(o);
 const kickOrder=o.k?{...o.k}:null;
 if(passReceiver>=0){
  const future=o.k?.manualTarget&&Number.isFinite(o.k.x)&&Number.isFinite(o.k.y)
    ?{x:o.k.x,y:o.k.y,frames:0}
    :passFutureTarget(S0,o,passReceiver);
  kickOrder.x=future.x;kickOrder.y=future.y;
  ev.aim={x:future.x,y:future.y,receiver:passReceiver,frames:future.frames,manual:Boolean(o.k?.manualTarget)};
 }
 if(!def)s.d=[];
 let alvo=null,levou=0,ballPrev=null;
 for(let t=0;t<900&&!ev.end;t++){
  const esperando=!!kickOrder&&!isTabela(o)&&kicked===0&&!!o.mv[kickOrder.i]&&dist(s.a[kickOrder.i],o.mv[kickOrder.i])>8;
  s.a.forEach((p,i)=>{
   const mv=o.dep?.[i]&&!ev.rec[i]?null:o.mv[i];
   if(mv||(p.go&&dist(p,p.go)<=8))delete p.go;
   let target=alvo&&(o.c?.i===i||o.pm?.i===i)?alvo:mv||p.go||null;
   const isKicker=!!kickOrder&&kickOrder.i===i&&kicked===0;
   const acc=isKicker&&s.own===i?HAXBALL_PHYSICS.player.kickingAcceleration:HAXBALL_PHYSICS.player.acceleration;
   if(isKicker&&s.own!==i&&(!target||dist(p,target)<12))target=b;
   if(target)run(p,target,acc);
  });
  const ballPath=predictBallPath(b,90);
  s.d.forEach((p,i)=>{
    if(p.fix||(s.passador===i&&t<40))return;
   // Azul não vê o passe PLANEJADO (sem fantasma), mas enxerga o jogo:
   // desde o 1º frame pressiona quem tem a bola, cobre a opção e o GK
   // acompanha — inclusive durante carregada e espera do passe. Depois que
   // a bola sai, o atraso de percepção só atrasa a troca pra interceptar:
   // ele continua correndo pro último alvo, nunca congela.
   const acc=HAXBALL_PHYSICS.player.acceleration*(i===0?1.12:.88);
   if(i!==0&&s.own==null&&kicked>0&&t-lastKickFrame<=BLUE_PERCEPTION_DELAY_FRAMES){
    run(p,blueLastTarget[i],acc);return;
   }
   let target=blueTargetFor(s,p,i,ballPath);
   blueLastTarget[i]={x:target.x,y:target.y};
   run(p,target,acc);
  });
  const players=[...s.a,...s.d];
  players.forEach((p,index)=>{
   p.x=cl(p.x+p.vx,PLAYER_LIMIT_X);p.y=cl(p.y+p.vy,PLAYER_LIMIT_Y);
   const red=index<s.a.length,playerIndex=red?index:index-s.a.length;
   const kicking=red&&kickOrder&&kickOrder.i===playerIndex&&kicked===0&&s.own===playerIndex;
   const damping=kicking?HAXBALL_PHYSICS.player.kickingDamping:HAXBALL_PHYSICS.player.damping;
   p.vx*=damping;p.vy*=damping;
  });
  for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++)resolvePlayerPair(players[i],players[j]);
  players.forEach(p=>HAXBALL_FIELD.goalPosts.forEach(post=>resolvePlayerPost(p,post)));
  if(cd)cd--;
  if(s.own!=null){
   const p=s.a[s.own],movement=o.mv[s.own],waitingForMove=esperando||(kicked>=1&&esperaTabela(s,o,chain[kicked]))||(kicked>=1&&!!chain[kicked]&&!!o.mv[s.own]&&dist(p,o.mv[s.own])>8)||(kicked>=1&&!!chain[kicked]&&o.pm?.i===s.own&&dist(p,o.pm)>8),leva=!!alvo&&!levou&&(s.own===o.c?.i||s.own===o.pm?.i)&&(dist(p,alvo)>8||!(levou=1)),action=waitingForMove||leva?null:kicked===0?kickOrder:chain[kicked]||null;
   if(action&&action.i===s.own){
    const wanted=Math.atan2(action.y-b.y,action.x-b.x);
    const difference=Math.atan2(Math.sin(wanted-s.ang),Math.cos(wanted-s.ang));
    const angleStep=cl(difference,0.4);
    s.ang+=angleStep;
    b.x=cl(p.x+Math.cos(s.ang)*PLAYER_BALL_CONTACT_DISTANCE,PLAYER_LIMIT_X);
    b.y=cl(p.y+Math.sin(s.ang)*PLAYER_BALL_CONTACT_DISTANCE,PLAYER_LIMIT_Y);
    b.vx=p.vx-Math.sin(s.ang)*PLAYER_BALL_CONTACT_DISTANCE*angleStep;
    b.vy=p.vy+Math.cos(s.ang)*PLAYER_BALL_CONTACT_DISTANCE*angleStep;
    if(Math.abs(difference)<=0.4){
     if(hold++>=(action.h||0)){
      const direction=s.ang,force=passForceOf(action),impulse=HAXBALL_KICK_IMPULSE*force,record={x:b.x,y:b.y,a:direction,vx:p.vx,vy:p.vy,player:s.own,playerX:p.x,playerY:p.y,kind:action.t,frame:t,hold:action.h||0,force,impulse,redAtRelease:s.a.map(q=>[q.x,q.y])};
      ev.kicks.push(record);ev.kick??=record;
      hold=0;b.vx=p.vx;b.vy=p.vy;
      b.vx+=Math.cos(direction)*impulse;
      b.vy+=Math.sin(direction)*impulse;
      s.own=null;kicked++;turn=0;cd=2;last=action.i;lastKickFrame=t;
     }else turn=1;
    }else{hold=0;turn=1;}
   }else{
    const movement=leva?alvo:(o.pm&&o.pm.i===s.own&&kicked>=1?o.pm:o.mv[s.own]),desired=movement&&dist(p,movement)>8?Math.atan2(movement.y-p.y,movement.x-p.x):Math.hypot(p.vx,p.vy)>.18?Math.atan2(p.vy,p.vx):s.ang;
    const difference=Math.atan2(Math.sin(desired-s.ang),Math.cos(desired-s.ang)),angleStep=cl(difference,0.4);
    s.ang+=angleStep;
    b.x=cl(p.x+Math.cos(s.ang)*PLAYER_BALL_CONTACT_DISTANCE,PLAYER_LIMIT_X);
    b.y=cl(p.y+Math.sin(s.ang)*PLAYER_BALL_CONTACT_DISTANCE,PLAYER_LIMIT_Y);
    b.vx=p.vx-Math.sin(s.ang)*PLAYER_BALL_CONTACT_DISTANCE*angleStep;
    b.vy=p.vy+Math.cos(s.ang)*PLAYER_BALL_CONTACT_DISTANCE*angleStep;
   }
  }else{
   const px=b.x,py=b.y;ballPrev={x:px,y:py};b.x+=b.vx;b.y+=b.vy;
   const hit=blueContact(px,py,b,s.d);
   if(hit){
    const q=s.d[hit.i];b.x=px+(b.x-px)*hit.t;b.y=py+(b.y-py)*hit.t;
    if(Math.hypot(b.vx,b.vy)>3.5){collideDiscPost(b,{x:q.x,y:q.y,radius:HAXBALL_PHYSICS.player.radius},HAXBALL_PHYSICS.ball.radius,.5);last=null;ev.rebote??={x:b.x,y:b.y}}
    else{ev.end='perdeu';ev.who=hit.i}
   }
   if(!ev.end&&resolveBallField(b))ev.end='gol';
   b.vx*=HAXBALL_PHYSICS.ball.damping;b.vy*=HAXBALL_PHYSICS.ball.damping;
  }
  if(!ev.end){
   // Dominio na curvinha: vale o trajeto da bola neste frame (segmento),
   // nao so a posicao final — passou na linha dele, dominou.
   const segDist=p=>{if(!ballPrev)return dist(p,b);const dx=b.x-ballPrev.x,dy=b.y-ballPrev.y,L=dx*dx+dy*dy;const u=L?Math.max(0,Math.min(1,((p.x-ballPrev.x)*dx+(p.y-ballPrev.y)*dy)/L)):0;return Math.hypot(p.x-(ballPrev.x+dx*u),p.y-(ballPrev.y+dy*u))};
   const redHits=s.a.map((p,i)=>({team:'red',i,d:Math.min(dist(p,b),segDist(p))})).filter(q=>q.d<=PLAYER_BALL_CONTACT_DISTANCE+10&&!(cd&&q.i===last));
   const blueHits=s.d.map((p,i)=>({team:'blue',i,d:dist(p,b)})).filter(q=>q.d<=PLAYER_BALL_CONTACT_DISTANCE);
   if(s.own!=null){
    if(blueHits.length){ev.end='perdeu';ev.who=blueHits.sort((a,b)=>a.d-b.d)[0].i;}
   }else{
    const first=[...redHits,...blueHits].sort((a,b)=>a.d-b.d)[0];
    if(first?.team==='blue'&&Math.hypot(b.vx,b.vy)<=3.5){ev.end='perdeu';ev.who=first.i;}
    else if(first?.team==='red'&&kicked>0&&Math.hypot(b.vx-s.a[first.i].vx,b.vy-s.a[first.i].vy)>RED_CONTROL_MAX_SPEED){ // velocidade RELATIVA: correndo junto na curva, domina
     const q=s.a[first.i];collideDiscPost(b,{x:q.x,y:q.y,radius:HAXBALL_PHYSICS.player.radius},HAXBALL_PHYSICS.ball.radius,.5);
     ev.rebote??={x:b.x,y:b.y};ev.strongPassBounce=first.i;last=first.i;cd=8;
     }
    else if(first?.team==='red'){
     if(kicked>=1&&chain[kicked-1]?.t==='passe'&&(kicked>1||passReceiver<0||first.i===passReceiver))ev.pass++;
     if(!kicked)ev.dom=1;
     s.own=first.i;ev.got[first.i]=1;
     if(kicked)ev.rec[first.i]=1;
     if(o.c&&!alvo&&kicked>=1&&o.c.i===first.i){const q=s.a[first.i],dx=o.c.x-q.x,dy=o.c.y-q.y,k=Math.min(1,80/(Math.hypot(dx,dy)||1));alvo={x:q.x+dx*k,y:q.y+dy*k}}
     if(o.pm&&!alvo&&kicked>=1&&o.pm.i===first.i)alvo={x:o.pm.x,y:o.pm.y}; // dominou -> MOVER mesmo, sem teto de carregar
     s.ang=Math.atan2(b.y-s.a[first.i].y,b.x-s.a[first.i].x);
     hold=0;
    }
   }
  }
  F.push({own:s.own,kn:kicked,a:s.a.map(p=>[p.x,p.y]),d:s.d.map(p=>[p.x,p.y]),b:[b.x,b.y],v:Math.hypot(b.vx,b.vy)});
  if(t>100&&!turn&&!(s.own==null&&kickOrder&&!kicked)&&!s.a.some((p,i)=>o.mv[i]&&!(o.dep?.[i]&&!ev.rec[i])&&!(alvo&&o.c.i===i)&&dist(p,o.mv[i])>8)&&!(alvo&&!levou&&(s.own===o.c?.i||s.own===o.pm?.i))&&!(chain[kicked]&&s.own===chain[kicked].i)&&(s.own!=null?kicked||!o.k:Math.hypot(b.vx,b.vy)<0.4))break;
 }
 delete s.passador;s.d=def?s.d:S0.d;
 for(const p of[...s.a,...s.d]){p.vx=p.vy=0}
 return{s,F,ev}
}

// Verificacao independente: re-simula na MESMA fisica/azul do navegador.
// Gol so se terminar em gol; perdeu a bola, acabou (corta os lances
// seguintes) e gol=false. Nunca gol falso.
export function verificarTentativa(initialState, orders) {
  if (!validateState(initialState) || !Array.isArray(orders) || !orders.length)
    return { gol:false, perdeu:false, end:null, orders:[], passes:0, movimentos:0 };
  let state=clone(initialState), end=null, perdeu=false; const usados=[];
  for (const order of orders) {
    const r=sim(state, clone(order), true);
    state=r.s; end=r.ev.end; usados.push(order);
    if (end==='perdeu') { perdeu=true; break; }
    if (end==='gol') break;
  }
  const chain=usados.flatMap(o=>chainOfOrder(o));
  return { gol:end==='gol'&&!perdeu, perdeu, end, orders:usados,
    passes:chain.filter(a=>a.t==='passe').length,
    movimentos:usados.reduce((t,o)=>t+(o.mv||[]).filter(Boolean).length,0) };
}
