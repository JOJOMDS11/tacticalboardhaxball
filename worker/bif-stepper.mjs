/**
 * Frame-by-frame Bazinga x3 stepper for Bifurcacao.
 * Physics constants and collision equations mirror hbr2-challenge-engine.mjs.
 * Both teams' targets/actions come exclusively from the supplied THOR decisions.
 * Do not tune constants here independently of the reference engine.
 */
export const BIF_PHYSICS_REFERENCE = "bazinga-inline-physics-v16-variable-build-up-1to3-passes-1to5-moves";
export const BIF_PHYSICS_REFERENCE_STATUS = "not_yet_verified_against_installed_v14";
const PHYSICS = Object.freeze({
  player:Object.freeze({radius:15,invMass:0.5,bCoef:0,damping:0.96,acceleration:0.11,kickingAcceleration:0.083,kickingDamping:0.96,kickStrength:5}),
  ball:Object.freeze({radius:6.25,bCoef:0.4,invMass:1.5,damping:0.99})
});
const FIELD = Object.freeze({
  playerHalfWidth:620,playerHalfHeight:270,halfWidth:550,halfHeight:240,goalHalfHeight:80,
  ballWallSegments:[
    {a:[-550,240],b:[550,240],bCoef:1},{a:[-550,-240],b:[550,-240],bCoef:1},
    {a:[-550,80],b:[-550,240],bCoef:1.15},{a:[-550,-80],b:[-550,-240],bCoef:1.15},
    {a:[550,80],b:[550,240],bCoef:1.15},{a:[550,-240],b:[550,-80],bCoef:1.15},
    {a:[-557.5,80],b:[-557.5,240],bCoef:1},{a:[-557.5,-240],b:[-557.5,-80],bCoef:1},
    {a:[557.5,-240],b:[557.5,-80],bCoef:1},{a:[557.5,80],b:[557.5,240],bCoef:1}
  ],
  goalPocketSegments:[
    {a:[-550,-80],b:[-590,-80],bCoef:0.1},{a:[-590,-80],b:[-590,80],bCoef:0.1},{a:[-590,80],b:[-550,80],bCoef:0.1},
    {a:[550,-80],b:[590,-80],bCoef:0.1},{a:[590,-80],b:[590,80],bCoef:0.1},{a:[590,80],b:[550,80],bCoef:0.1}
  ],
  goalPosts:[{x:-550,y:80,radius:5,bCoef:0.5},{x:-550,y:-80,radius:5,bCoef:0.5},{x:550,y:80,radius:5,bCoef:0.5},{x:550,y:-80,radius:5,bCoef:0.5}]
});
const CONTACT = PHYSICS.player.radius + PHYSICS.ball.radius;
const KICK_IMPULSE = PHYSICS.player.kickStrength * PHYSICS.ball.invMass;
const PLAYER_X = FIELD.playerHalfWidth - PHYSICS.player.radius;
const PLAYER_Y = FIELD.playerHalfHeight - PHYSICS.player.radius;
const BALL_X = FIELD.halfWidth - PHYSICS.ball.radius;
const BALL_Y = FIELD.halfHeight - PHYSICS.ball.radius;
const clamp = (value, limit) => Math.max(-limit,Math.min(limit,value));
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const clone = value => JSON.parse(JSON.stringify(value));
function run(player,target,acceleration) {
  if (!target) return;
  const dx=target.x-player.x,dy=target.y-player.y,length=Math.hypot(dx,dy);
  const damping=PHYSICS.player.damping,maxSpeed=acceleration/(1-damping);
  const speed=Math.min(maxSpeed,Math.sqrt(Math.max(0,2*acceleration*length)));
  const wantedX=length>0?dx/length*speed:0,wantedY=length>0?dy/length*speed:0;
  let ax=wantedX-player.vx,ay=wantedY-player.vy;
  const change=Math.hypot(ax,ay);
  if(change>acceleration){ax*=acceleration/change;ay*=acceleration/change;}
  player.vx+=ax;player.vy+=ay;
}
function collideSegment(disc,segment,radius,restitution) {
  const ax=segment.a[0],ay=segment.a[1],dx=segment.b[0]-ax,dy=segment.b[1]-ay,length2=dx*dx+dy*dy;
  const t=length2?Math.max(0,Math.min(1,((disc.x-ax)*dx+(disc.y-ay)*dy)/length2)):0;
  const cx=ax+dx*t,cy=ay+dy*t,ox=disc.x-cx,oy=disc.y-cy,d=Math.hypot(ox,oy);
  if(d>=radius)return;
  let nx,ny;
  if(d>1e-7){nx=ox/d;ny=oy/d;}else{const length=Math.hypot(dx,dy)||1;nx=-dy/length;ny=dx/length;}
  disc.x=cx+nx*radius;disc.y=cy+ny*radius;
  const vn=disc.vx*nx+disc.vy*ny;
  if(vn<0){const impulse=(1+restitution)*vn;disc.vx-=impulse*nx;disc.vy-=impulse*ny;}
}
function collidePost(disc,post,radius,restitution) {
  const dx=disc.x-post.x,dy=disc.y-post.y,d=Math.hypot(dx,dy),minimum=radius+post.radius;
  if(d>=minimum)return;
  const nx=d>1e-7?dx/d:1,ny=d>1e-7?dy/d:0;
  disc.x=post.x+nx*minimum;disc.y=post.y+ny*minimum;
  const vn=disc.vx*nx+disc.vy*ny;
  if(vn<0){const impulse=(1+restitution)*vn;disc.vx-=impulse*nx;disc.vy-=impulse*ny;}
}
function resolveBallField(ball) {
  if(ball.x>-530&&ball.x<530&&ball.y>-225&&ball.y<225)return null;
  for(const wall of FIELD.ballWallSegments)collideSegment(ball,wall,PHYSICS.ball.radius,PHYSICS.ball.bCoef*wall.bCoef);
  for(const wall of FIELD.goalPocketSegments)collideSegment(ball,wall,PHYSICS.ball.radius,PHYSICS.ball.bCoef*wall.bCoef);
  for(const post of FIELD.goalPosts)collidePost(ball,post,PHYSICS.ball.radius,PHYSICS.ball.bCoef*post.bCoef);
  if(Math.abs(ball.y)<FIELD.goalHalfHeight&&ball.x>=557.5)return "red";
  if(Math.abs(ball.y)<FIELD.goalHalfHeight&&ball.x<=-557.5)return "blue";
  return null;
}
function resolvePlayerPair(a,b) {
  const minimum=PHYSICS.player.radius*2,dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
  if(d>=minimum)return;
  const nx=d>1e-7?dx/d:1,ny=d>1e-7?dy/d:0,overlap=minimum-d;
  const invA=PHYSICS.player.invMass,invB=PHYSICS.player.invMass,total=invA+invB;
  a.x-=nx*overlap*(invA/total);a.y-=ny*overlap*(invA/total);
  b.x+=nx*overlap*(invB/total);b.y+=ny*overlap*(invB/total);
  const closing=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
  if(closing<0){const impulse=-(1+PHYSICS.player.bCoef)*closing/total;a.vx-=impulse*invA*nx;a.vy-=impulse*invA*ny;b.vx+=impulse*invB*nx;b.vy+=impulse*invB*ny;}
}
function resolvePlayerPost(player,post) {
  const minimum=PHYSICS.player.radius+post.radius,dx=player.x-post.x,dy=player.y-post.y,d=Math.hypot(dx,dy);
  if(d>=minimum)return;
  const nx=d>1e-7?dx/d:1,ny=d>1e-7?dy/d:0;
  player.x=post.x+nx*minimum;player.y=post.y+ny*minimum;
  const vn=player.vx*nx+player.vy*ny;
  if(vn<0){player.vx-=vn*nx;player.vy-=vn*ny;}
}
function normalizePossession(state) {
  if(state.possession&&["red","blue"].includes(state.possession.team)&&Number.isInteger(state.possession.index)&&state.possession.index>=0&&state.possession.index<3)
    return {team:state.possession.team,index:state.possession.index};
  if(Number.isInteger(state.own)&&state.own>=0&&state.own<3)return {team:"red",index:state.own};
  return null;
}
export function createBifRuntime(state) {
  return { possession:normalizePossession(state), angle:Number(state.ang)||0, cooldown:0, lastPlayer:null, holdFrames:0, kickCount:0, frame:0, ended:false };
}
function validateState(state) {
  return Boolean(state&&Array.isArray(state.a)&&state.a.length===3&&Array.isArray(state.d)&&state.d.length===3&&state.b&&
    [...state.a,...state.d,state.b].every(p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Number.isFinite(p.vx||0)&&Number.isFinite(p.vy||0)));
}
function normalizeDecisions(decisions) {
  if(!Array.isArray(decisions)||decisions.length!==6)throw new TypeError("six_autonomous_player_decisions_required");
  const seen=new Set();
  return decisions.map(item=>{
    if(!item||!["red","blue"].includes(item.team)||!Number.isInteger(item.playerIndex)||item.playerIndex<0||item.playerIndex>2||
      item.autonomous!==true||item.policySource!=="thor"||!item.decision||typeof item.decision!=="object")
      throw new TypeError("invalid_or_non_autonomous_thor_decision");
    const key=item.team+":"+item.playerIndex;
    if(seen.has(key))throw new TypeError("duplicate_player_decision");
    seen.add(key);
    const moveTo=item.decision.moveTo;
    if(moveTo&&(!Number.isFinite(moveTo.x)||!Number.isFinite(moveTo.y)||Math.abs(moveTo.x)>610||Math.abs(moveTo.y)>255))throw new TypeError("invalid_move_target");
    const kick=item.decision.kick||null;
    if(kick&&(!["pass","shoot","kick"].includes(kick.type)||!kick.target||!Number.isFinite(kick.target.x)||!Number.isFinite(kick.target.y)||Math.abs(kick.target.x)>610||Math.abs(kick.target.y)>255))throw new TypeError("invalid_kick_target");
    return {team:item.team,index:item.playerIndex,moveTo:moveTo?{x:moveTo.x,y:moveTo.y}:null,kick};
  });
}
function frameSnapshot(state,runtime) {
  return {a:state.a.map(p=>[p.x,p.y]),d:state.d.map(p=>[p.x,p.y]),b:[state.b.x,state.b.y],
    v:Math.hypot(state.b.vx,state.b.vy),possession:runtime.possession?{...runtime.possession}:null,frame:runtime.frame};
}

/** Advances exactly one 60 Hz physics frame. No tactical target is synthesized here. */
export function stepBifFrame(inputState, decisions, inputRuntime=createBifRuntime(inputState)) {
  if(!validateState(inputState))throw new TypeError("invalid_bazinga_state");
  const controls=normalizeDecisions(decisions);
  const state=clone(inputState),runtime=clone(inputRuntime);
  if(runtime.ended) return {state,runtime,frame:null,event:{type:"already_ended"}};
  const players=[...state.a,...state.d],controlByKey=new Map(controls.map(control=>[control.team+":"+control.index,control]));
  const possession=runtime.possession;
  const owner=possession?players[(possession.team==="red"?0:3)+possession.index]:null;
  const ownerControl=possession?controlByKey.get(possession.team+":"+possession.index):null;
  const kick=ownerControl?.kick||null;
  players.forEach((player,index)=>{
    const team=index<3?"red":"blue",playerIndex=index<3?index:index-3;
    const control=controlByKey.get(team+":"+playerIndex);
    const isOwner=Boolean(possession&&possession.team===team&&possession.index===playerIndex);
    const acceleration=isOwner&&kick?PHYSICS.player.kickingAcceleration:PHYSICS.player.acceleration;
    run(player,control?.moveTo,acceleration);
  });
  players.forEach((player,index)=>{
    player.x=clamp(player.x+player.vx,PLAYER_X);player.y=clamp(player.y+player.vy,PLAYER_Y);
    const isKicker=Boolean(possession&&possession.team===(index<3?"red":"blue")&&possession.index===(index<3?index:index-3)&&kick);
    const damping=isKicker?PHYSICS.player.kickingDamping:PHYSICS.player.damping;
    player.vx*=damping;player.vy*=damping;
  });
  for(let i=0;i<players.length;i++)for(let j=i+1;j<players.length;j++)resolvePlayerPair(players[i],players[j]);
  players.forEach(player=>FIELD.goalPosts.forEach(post=>resolvePlayerPost(player,post)));
  if(runtime.cooldown)runtime.cooldown--;
  let event=null;
  if(runtime.possession){
    const team=runtime.possession.team,index=runtime.possession.index,player=team==="red"?state.a[index]:state.d[index];
    const waitingForMove=Boolean(kick&&ownerControl?.moveTo&&distance(player,ownerControl.moveTo)>8);
    const desired=kick&&!waitingForMove?Math.atan2(kick.target.y-state.b.y,kick.target.x-state.b.x):
      (ownerControl?.moveTo&&distance(player,ownerControl.moveTo)>8?Math.atan2(ownerControl.moveTo.y-player.y,ownerControl.moveTo.x-player.x):
      Math.hypot(player.vx,player.vy)>.18?Math.atan2(player.vy,player.vx):runtime.angle);
    const difference=Math.atan2(Math.sin(desired-runtime.angle),Math.cos(desired-runtime.angle));
    const angleStep=clamp(difference,0.16);
    runtime.angle+=angleStep;
    state.b.x=clamp(player.x+Math.cos(runtime.angle)*CONTACT,PLAYER_X);
    state.b.y=clamp(player.y+Math.sin(runtime.angle)*CONTACT,PLAYER_Y);
    state.b.vx=player.vx-Math.sin(runtime.angle)*CONTACT*angleStep;
    state.b.vy=player.vy+Math.cos(runtime.angle)*CONTACT*angleStep;
    if(kick&&!waitingForMove){
      if(Math.abs(difference)<=0.16){
        if(runtime.holdFrames++ >= Math.max(0,Math.min(120,Math.floor(Number(kick.holdFrames)||0)))){
          const direction=runtime.angle;
          state.b.vx=player.vx+Math.cos(direction)*KICK_IMPULSE;
          state.b.vy=player.vy+Math.sin(direction)*KICK_IMPULSE;
          runtime.possession=null;runtime.kickCount++;runtime.holdFrames=0;runtime.cooldown=2;
          runtime.lastPlayer={team,index};
          event={type:"kick",team,playerIndex:index,kickType:String(kick.type||"kick"),target:{x:kick.target.x,y:kick.target.y}};
        }
      }else runtime.holdFrames=0;
    }
  }else{
    state.b.x+=state.b.vx;state.b.y+=state.b.vy;
    const goal=resolveBallField(state.b);
    if(goal){runtime.ended=true;event={type:"goal",scoringTeam:goal};}
    state.b.vx*=PHYSICS.ball.damping;state.b.vy*=PHYSICS.ball.damping;
  }
  if(!runtime.ended){
    const redHits=state.a.map((player,index)=>({team:"red",index,d:distance(player,state.b)}))
      .filter(hit=>hit.d<=CONTACT&&!(runtime.cooldown&&runtime.lastPlayer?.team==="red"&&hit.index===runtime.lastPlayer.index));
    const blueHits=state.d.map((player,index)=>({team:"blue",index,d:distance(player,state.b)}))
      .filter(hit=>hit.d<=CONTACT&&!(runtime.cooldown&&runtime.lastPlayer?.team==="blue"&&hit.index===runtime.lastPlayer.index));
    if(runtime.possession){
      const opponents=runtime.possession.team==="red"?blueHits:redHits;
      if(opponents.length){
        const first=opponents.sort((a,b)=>a.d-b.d)[0];
        runtime.possession={team:first.team,index:first.index};runtime.angle=Math.atan2(state.b.y-(first.team==="red"?state.a[first.index]:state.d[first.index]).y,state.b.x-(first.team==="red"?state.a[first.index]:state.d[first.index]).x);
        runtime.holdFrames=0;event={type:"possession_change",team:first.team,playerIndex:first.index};
      }
    }else{
      const first=[...redHits,...blueHits].sort((a,b)=>a.d-b.d)[0];
      if(first){
        runtime.possession={team:first.team,index:first.index};
        const player=first.team==="red"?state.a[first.index]:state.d[first.index];
        runtime.angle=Math.atan2(state.b.y-player.y,state.b.x-player.x);runtime.holdFrames=0;
        event={type:"possession_gained",team:first.team,playerIndex:first.index};
      }
    }
  }
  runtime.frame++;
  state.possession=runtime.possession?{...runtime.possession}:null;
  state.own=runtime.possession?.team==="red"?runtime.possession.index:null;
  state.ang=runtime.angle;
  return {state,runtime,frame:frameSnapshot(state,runtime),event};
}

export function runBifBranch(initialState, decideFrame, { maxFrames=480, stopOnOpponentPossession=true, attackTeam="red" } = {}) {
  if(typeof decideFrame!=="function")throw new TypeError("thor_decision_provider_required");
  if(!Number.isInteger(maxFrames)||maxFrames<1||maxFrames>480)throw new RangeError("branch_frame_limit_must_be_1_to_480");
  let state=clone(initialState),runtime=createBifRuntime(state);
  const frames=[],events=[];
  for(let tick=0;tick<maxFrames&&!runtime.ended;tick++){
    const decisions=decideFrame({state:clone(state),runtime:clone(runtime),tick});
    if(decisions&&typeof decisions.then==="function")throw new TypeError("use_async_run_bif_branch_for_async_policy");
    const result=stepBifFrame(state,decisions,runtime);
    state=result.state;runtime=result.runtime;
    if(result.frame)frames.push(result.frame);
    if(result.event){events.push(result.event);if(result.event.type==="goal")break;
      if(stopOnOpponentPossession&&result.event.team&&result.event.team!==attackTeam&&["possession_change","possession_gained"].includes(result.event.type))break;}
  }
  return {state,runtime,frames,events,terminationReason:events.some(event=>event.type==="goal")?"goal":
    events.some(event=>event.team&&event.team!==attackTeam&&["possession_change","possession_gained"].includes(event.type))?"opponent_possession":"timeout"};
}
export async function runBifBranchAsync(initialState, decideFrame, options={}) {
  if(typeof decideFrame!=="function")throw new TypeError("thor_decision_provider_required");
  const maxFrames=options.maxFrames??480;
  if(!Number.isInteger(maxFrames)||maxFrames<1||maxFrames>480)throw new RangeError("branch_frame_limit_must_be_1_to_480");
  let state=clone(initialState),runtime=createBifRuntime(state);
  const frames=[],events=[];
  for(let tick=0;tick<maxFrames&&!runtime.ended;tick++){
    const decisions=await decideFrame({state:clone(state),runtime:clone(runtime),tick});
    const result=stepBifFrame(state,decisions,runtime);
    state=result.state;runtime=result.runtime;
    if(result.frame)frames.push(result.frame);
    if(result.event){events.push(result.event);if(result.event.type==="goal")break;
      if(options.stopOnOpponentPossession!==false&&result.event.team&&result.event.team!==(options.attackTeam||"red")&&["possession_change","possession_gained"].includes(result.event.type))break;}
  }
  return {state,runtime,frames,events,terminationReason:events.some(event=>event.type==="goal")?"goal":
    events.some(event=>event.type==="possession_change")?"opponent_possession":"timeout"};
}
