#!/usr/bin/env node
import crypto from 'node:crypto';

export const HBR2_CHALLENGE_ENGINE_VERSION = 'bazinga-inline-physics-v10-extracted-1';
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
function makeInitialState(template, rng) {
  const mirrorY = rng() < 0.5 ? -1 : 1;
  const points = template.points.map(([x,y]) => ({
    x: clampRange(x + randomBetween(rng,-34,34), -485, 485),
    y: clampRange(y * mirrorY + randomBetween(rng,-27,27), -215, 215),
    vx: 0, vy: 0
  }));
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
function techniqueModelPrediction(model,features){
 if(!model||!Array.isArray(model.w)||model.w.length!==2||!Array.isArray(features)||features.length!==model.inputSize)return null;
 try{
  const hidden=model.w[0][0].map((_,j)=>Math.tanh(model.b[0][j]+features.reduce((sum,value,i)=>sum+value*model.w[0][i][j],0)));
  const logits=model.w[1][0].map((_,j)=>model.b[1][j]+hidden.reduce((sum,value,i)=>sum+value*model.w[1][i][j],0));
  const maximum=Math.max(...logits),values=logits.map(value=>Math.exp(value-maximum)),total=values.reduce((a,b)=>a+b,0);
  const probabilities=values.map(value=>value/total),classes=model.classes||['poor','neutral','good'];
  const good=probabilities[classes.indexOf('good')]||0,poor=probabilities[classes.indexOf('poor')]||0;
  return{good,poor,score:good-poor,probabilities:Object.fromEntries(classes.map((name,index)=>[name,probabilities[index]]))};
 }catch(_){return null}
}
function techniqueWrapAngle(value){
 return Math.atan2(Math.sin(value),Math.cos(value));
}
function techniqueContact(state,owner,bodyAngle){
 const player=state.a[owner];
 const ballBearing=Math.atan2(state.b.y-player.y,state.b.x-player.x);
 const relative=techniqueWrapAngle(ballBearing-bodyAngle);
 const ahead=Math.cos(relative),side=Math.sin(relative);
 const zone=side<-0.28?'inside':side>0.28?'outside':'center';
 const libraryZone=zone==='inside'?'left':zone==='outside'?'right':'center';
 return{ahead,side,zone,libraryZone};
}
function techniqueBodyAngles(state,target,includeCurrent=true){
 const aim=Math.atan2(target.y-state.b.y,target.x-state.b.x);
 const current=Number.isFinite(state.ang)?state.ang:aim;
 const angles=includeCurrent?[current,aim,aim+0.42,aim-0.42]:[aim,aim+0.42,aim-0.42];
 const seen=new Set();
 return angles.filter(value=>{
  const key=Number(techniqueWrapAngle(value).toFixed(3));
  if(seen.has(key))return false;
  seen.add(key);return true;
 }).map(techniqueWrapAngle);
}
function techniqueIsFirstTouch(state,target,bodyAngle,holdFrames=0){
 const incomingSpeed=Math.hypot(state.b.vx||0,state.b.vy||0);
 const targetAngle=Math.atan2(target.y-state.b.y,target.x-state.b.x);
 const turning=Math.abs(techniqueWrapAngle(targetAngle-bodyAngle));
 return incomingSpeed>=0.8&&turning<=0.16&&Number(holdFrames||0)===0;
}
function techniqueCandidateScore(state,owner,target,kind,firstTouch,bodyAngle,library,model,report){
 const player=state.a[owner],angleToTarget=Math.atan2(target.y-state.b.y,target.x-state.b.x);
 const incomingSpeed=Math.hypot(state.b.vx||0,state.b.vy||0),incomingAngle=incomingSpeed>0.05?Math.atan2(state.b.vy,state.b.vx):(Number.isFinite(state.ang)?state.ang:0);
 const playerSpeed=Math.hypot(player.vx||0,player.vy||0),orientation=Number.isFinite(bodyAngle)?bodyAngle:(Number.isFinite(state.ang)?state.ang:0);
 const contact=techniqueContact(state,owner,orientation);
 const impulse=HAXBALL_KICK_IMPULSE||7.5;
 const outgoingSpeed=Math.hypot((player.vx||0)+Math.cos(angleToTarget)*impulse,(player.vy||0)+Math.sin(angleToTarget)*impulse);
 const nearestDefender=state.d.map(defender=>dist(defender,player)).sort((a,b)=>a-b)[0]??250;
 const keeper=state.d.slice().sort((a,b)=>b.x-a.x)[0]||{y:0,vy:0};
 const keeperGap=kind==='shot'?Math.abs(target.y-keeper.y):0;
 const pressure=clampRange((34-nearestDefender)/34,0,1);
 const aimError=kind==='shot'?clampRange(Math.abs(target.y)/80,0,1):clampRange(Math.abs(target.y-state.b.y)/500,0,1);
 const features=[
  clampRange(incomingSpeed/18,-1,1),Math.sin(incomingAngle),Math.cos(incomingAngle),
  clampRange(playerSpeed/12,-1,1),Math.sin(orientation),Math.cos(orientation),
  clampRange(contact.ahead,-1,1),clampRange(contact.side,-1,1),
  clampRange(outgoingSpeed/22,-1,1),Math.sin(angleToTarget),Math.cos(angleToTarget),
  pressure,clampRange(keeperGap/240,-1,1),firstTouch?1:0,aimError,clampRange((keeper.vy||0)/12,-1,1)
 ];
 const targetSide=target.y<-25?'upper':target.y>25?'lower':'center';
 const key=kind+':'+(firstTouch?'first_touch':'controlled')+':'+contact.libraryZone+':'+targetSide;
 const stats=library?.[key],usableStats=stats?.attempts>=30&&Number.isFinite(stats?.wilson95?.lower);
 const neural=techniqueModelPrediction(model,features);
 const accuracy=Number(report?.validation?.accuracy??model?.training?.validationAccuracy);
 const balanced=Number(report?.validation?.balancedAccuracy??model?.training?.validationBalancedAccuracy);
 const neuralUsable=Boolean(neural&&report?.distinctMatches>=50&&report?.validationMatches>=10&&Number.isFinite(accuracy)&&Number.isFinite(balanced)&&accuracy>=0.65&&balanced>=0.65);
 let score=null;
 if(usableStats)score=stats.wilson95.lower*2-1;
 if(neuralUsable)score=score===null?neural.score:score*(report?.achieved80?0.25:0.55)+neural.score*(report?.achieved80?0.75:0.45);
 return{key,stats,neural,score,usable:Boolean(usableStats||neuralUsable),firstTouch,bodyAngle:orientation,contactZone:contact.zone,libraryZone:contact.libraryZone,features};
}
function tryPass(state,rng,context={}){
 const owner=state.own,tactic=context.tactic||'',motifs=motifCounts(context.knowledge);
 const decoyProbability=clampRange(0.32+Math.log1p(motifNumber(motifs,'off_ball_run'))/18,0.32,0.68);
 if(!Number.isInteger(owner))return null;
 const receivers=shuffle([0,1,2].filter(i=>i!==owner),rng),validCandidates=[];
 for(const receiver of receivers){
  for(let variant=0;variant<3;variant++){
   let advance=randomBetween(rng,45,115);
   if(tactic==='counterattack')advance=randomBetween(rng,125,220);
   else if(tactic==='box_combination')advance=randomBetween(rng,45,85);
   else if(tactic==='press_escape')advance=randomBetween(rng,65,125);
   else if(tactic==='switch_play')advance=randomBetween(rng,90,155);
   let targetY=state.a[receiver].y+randomBetween(rng,-95,95);
   if(tactic==='switch_play')targetY=-state.a[receiver].y+randomBetween(rng,-32,32);
   else if(tactic==='box_combination')targetY=state.b.y*0.45+randomBetween(rng,-42,42);
   else if(tactic==='press_escape'){
    const nearest=state.d.slice(1).map(p=>({p,gap:dist(p,state.a[receiver])})).sort((a,b)=>a.gap-b.gap)[0];
    const away=nearest&&nearest.p.y>=state.a[receiver].y?-1:1;
    targetY=state.a[receiver].y+away*randomBetween(rng,55,110);
   }else if(tactic==='two_v_one'){
    const upper=state.d.slice(1).filter(p=>p.y<0).length;
    targetY=upper<=1?-randomBetween(rng,55,120):randomBetween(rng,55,120);
   }else if(tactic==='defensive_wall')targetY=-state.b.y*0.35+randomBetween(rng,-45,45);
   const target={x:clampRange(Math.max(state.a[receiver].x+randomBetween(rng,22,90),state.b.x+advance),-475,480),y:clampRange(targetY,-215,215)};
   const mv=[null,null,null];mv[receiver]=target;
   const decoys=[0,1,2].filter(i=>i!==owner&&i!==receiver),decoy=decoys[0];
   if(rng()<decoyProbability)mv[decoy]={x:clampRange(state.a[decoy].x+randomBetween(rng,25,105),-475,480),y:clampRange(state.a[decoy].y+randomBetween(rng,-105,105),-215,215)};
   for(const bodyAngle of techniqueBodyAngles(state,target)){
    const provisionalContact=techniqueContact(state,owner,bodyAngle);
    const provisionalFirst=techniqueIsFirstTouch(state,target,bodyAngle,0);
    const order={mv,k:{i:owner,t:'passe',x:target.x,y:target.y,bodyAngle,contactZone:provisionalContact.zone,technical:{firstTouch:provisionalFirst,contactZone:provisionalContact.zone,targetSide:target.y<-25?'upper':target.y>25?'lower':'center'}},to:receiver};
    timing(state,order);
    const result=sim(state,order,true);
    if(result.ev.pass!==1||result.s.own!==receiver)continue;
    const actualTarget=result.ev.aim||target;
    const firstTouch=techniqueIsFirstTouch(state,actualTarget,bodyAngle,order.k.h||0);
    const technique=techniqueCandidateScore(state,owner,actualTarget,'pass',firstTouch,bodyAngle,context.technicalLibrary||{},context.technicalModel||null,context.technicalReport||null);
    order.k.technical={firstTouch,contactZone:technique.contactZone,targetSide:actualTarget.y<-25?'upper':actualTarget.y>25?'lower':'center',libraryKey:technique.key,evidenceAttempts:technique.stats?.attempts||0,neuralPrediction:technique.neural?{good:technique.neural.good,poor:technique.neural.poor}:null};
    const kickRecord=result.ev.kicks?.[0];
    if(kickRecord){kickRecord.firstTouch=firstTouch;kickRecord.bodyAngle=bodyAngle;kickRecord.contactZone=technique.contactZone;kickRecord.targetSide=order.k.technical.targetSide}
    const movements=mv.map((point,player)=>point?{type:'move',player,target:{x:Number(point.x.toFixed(2)),y:Number(point.y.toFixed(2))}}:null).filter(Boolean);
    const candidate={state:result.s,order:clone(order),actions:[
      ...movements,
      {type:'pass',player:owner,receiver,target:{x:Number(actualTarget.x.toFixed(2)),y:Number(actualTarget.y.toFixed(2))},holdFrames:order.k.h||0,technical:clone(order.k.technical),simulatedFrames:result.F.length}
    ]};
    candidate.technicalScore=technique.usable?technique.score:null;
    validCandidates.push(candidate);
   }
  }
 }
 if(!validCandidates.length)return null;
 // Prefer well-supported families only when measured evidence exists; preserve 20% exploration.
 if(rng()>=0.2&&validCandidates.some(item=>item.technicalScore!==null)){
  validCandidates.sort((a,b)=>(b.technicalScore??-1)-(a.technicalScore??-1));
  const best=validCandidates[0];delete best.technicalScore;return best;
 }
 const selected=validCandidates[Math.floor(rng()*validCandidates.length)];
 delete selected.technicalScore;return selected;
}
function tryShot(state,rng,deadline=Infinity,technicalLibrary={},technicalModel=null,technicalReport=null){
 const owner=state.own;if(!Number.isInteger(owner))return null;
 const validCandidates=[];
 const targetYs=shuffle([-58,-29,0,29,58],rng);
 for(const y of targetYs){
  const target={x:550,y};
  for(const bodyAngle of techniqueBodyAngles(state,target)){
   if(Date.now()>=deadline)break;
   const provisionalFirst=techniqueIsFirstTouch(state,target,bodyAngle,0);
   const technique=techniqueCandidateScore(state,owner,target,'shot',provisionalFirst,bodyAngle,technicalLibrary,technicalModel,technicalReport);
   const order={mv:[null,null,null],k:{i:owner,t:'chute',x:550,y,bodyAngle,contactZone:technique.contactZone,technical:{firstTouch:provisionalFirst,contactZone:technique.contactZone,targetSide:y<-25?'upper':y>25?'lower':'center',libraryKey:technique.key,evidenceAttempts:technique.stats?.attempts||0,goodRate:technique.stats?.goodRate??null,neuralPrediction:technique.neural?{good:technique.neural.good,poor:technique.neural.poor}:null}}};
   const result=sim(state,order,true);
   const shotCount=result.ev.kicks.filter(k=>k.kind==='chute').length;
   if(result.ev.end!=='gol'||shotCount!==1)continue;
   const record=result.ev.kicks[0];
   if(record){record.firstTouch=provisionalFirst;record.bodyAngle=bodyAngle;record.contactZone=technique.contactZone;record.targetSide=order.k.technical.targetSide}
   validCandidates.push({
    order:clone(order),
    actions:[{type:'shoot',player:owner,target:{x:550,y},technical:clone(order.k.technical),simulatedFrames:result.F.length}],
    proof:{goalConfirmed:true,defendersActive:true,engine:HBR2_CHALLENGE_ENGINE_VERSION,simulatedFrames:result.F.length,shotCount:1},
    technicalScore:technique.usable?technique.score:null
   });
  }
  if(Date.now()>=deadline)break;
 }
 if(!validCandidates.length)return null;
 // Preserve exploration and prefer measured styles only when they have credible evidence.
 let selected;
 if(rng()>=0.2&&validCandidates.some(item=>item.technicalScore!==null)){
  validCandidates.sort((a,b)=>(b.technicalScore??-1)-(a.technicalScore??-1));
  selected=validCandidates[0];
 }else selected=validCandidates[Math.floor(rng()*validCandidates.length)];
 delete selected.technicalScore;
 return selected;
}
function replayOrders(initialState,orders) {
  if(!Array.isArray(orders)||!orders.length) return {ok:false,reason:'missing_orders'};
  let state=clone(initialState),shots=0,passes=0,totalFrames=0;
  for(let index=0;index<orders.length;index++) {
    const order=orders[index];
    if(!order||!Array.isArray(order.mv)||order.mv.length!==3||!order.k) return {ok:false,reason:'invalid_order'};
    const result=sim(state,order,true);
    totalFrames+=result.F.length;
    if(result.ev.end==='perdeu') return {ok:false,reason:'defensive_turnover',index};
    if(order.k.t==='passe') {
      passes++;
      if(result.ev.pass!==1) return {ok:false,reason:'pass_not_completed',index};
    } else if(order.k.t==='chute') {
      shots++;
      if(result.ev.end!=='gol'||index!==orders.length-1) return {ok:false,reason:'goal_not_confirmed',index};
    } else return {ok:false,reason:'unknown_action',index};
    state=result.s;
  }
  return {ok:shots===1,shots,passes,totalFrames,reason:shots===1?null:'shot_count_must_equal_one'};
}
export function replayScenarioSolution(scenario) {
  if(!scenario||!validateState(scenario.s)) return {ok:false,reason:'invalid_state'};
  return replayOrders(scenario.s,scenario.solution?.orders);
}
export function findGoalPath(initialState, options={}) {
  if(!validateState(initialState)) throw new Error('Estado inicial inválido: exige 3 atacantes, 3 defensores e posse válida no Bazinga x3.');
  const budgetMs=Math.max(50,Math.min(5000,Number(options.budgetMs)||650));
  const deadline=Date.now()+budgetMs;
  const rng=seededRandom(options.seed||fingerprint(initialState,'seed',[]));
  let attempts=0;
  while(Date.now()<deadline) {
    attempts++;
    let state=clone(initialState),actions=[],orders=[],failed=false;
    // Cada tentativa escolhe a própria profundidade; o limite é temporal e
    // rejeita a busca quando acaba o orçamento, nunca trunca uma jogada publicada.
    const motifs=motifCounts(options.knowledge);
    const continuationChance=clampRange(0.56+Math.log1p(motifNumber(motifs,'third_player_combination')+motifNumber(motifs,'wall_pass'))/35,0.56,0.78);
    let sequenceComplete=false;
    while(Date.now()<deadline) {
      if(rng()>=continuationChance) { sequenceComplete=true; break; }
      const step=tryPass(state,rng,{tactic:options.tactic,knowledge:options.knowledge,technicalLibrary:options.technicalLibrary||{},technicalModel:options.technicalModel||null,technicalReport:options.technicalReport||null});
      if(!step) { failed=true; break; }
      actions.push(...step.actions);
      orders.push(step.order);
      state=step.state;
      if(!Number.isInteger(state.own)) { failed=true; break; }
    }
    // Se o orçamento acabar no meio da sequência, descartar o candidato.
    // Nunca transformar uma sequência interrompida em solução publicável.
    if(failed || !sequenceComplete || Date.now()>=deadline || !Number.isInteger(state.own)) continue;
    const finish=tryShot(state,rng,deadline,options.technicalLibrary||{},options.technicalModel||null,options.technicalReport||null);
    if(!finish) continue;
    actions.push(...finish.actions);
    orders.push(finish.order);
    const shots=actions.filter(a=>a.type==='shoot').length;
    const passes=actions.filter(a=>a.type==='pass').length;
    if(shots!==1) continue;
    const verification=replayOrders(initialState,orders);
    if(!verification.ok) continue;
    return {
      actions,
      orders,
      passCount:passes,
      movementCount:actions.filter(a=>a.type==='move').length,
      proof:{...finish.proof,attempts,passCount:passes,movementCount:actions.filter(a=>a.type==='move').length,replayed:true,replayFrames:verification.totalFrames}
    };
  }
  return null;
}
export function generateSolvedScenario(options={}) {
  const seed=String(options.seed||crypto.randomUUID());
  const rng=seededRandom(seed);
  const template=options.template||TEMPLATES[randomInt(rng,0,TEMPLATES.length-1)];
  const used=options.used||[];
  const maxCandidates=Math.max(1,Math.min(100,Number(options.maxCandidates)||24));
  for(let candidate=0;candidate<maxCandidates;candidate++) {
    const state=makeInitialState(template,rng);
    if(nearDuplicate(state,template.id,used)) continue;
    const solution=findGoalPath(state,{seed:seed+':solver:'+candidate,budgetMs:options.budgetMs||650,tactic:template.id,knowledge:options.knowledge||{},technicalLibrary:options.technicalLibrary||{},technicalModel:options.technicalModel||null,technicalReport:options.technicalReport||null});
    if(!solution) continue;
    const id=crypto.createHash('sha256').update(seed+':'+candidate+':'+fingerprint(state,template.id,solution.actions)).digest('hex').slice(0,20);
    return {
      id,name:template.label,category:template.id,field:'BAZINGA.hbs',
      sourceMode:'original_synthetic',provenance:'original_synthetic',
      generatedAt:new Date().toISOString(),s:state,
      solution:{schemaVersion:2,actions:solution.actions,orders:solution.orders,passCount:solution.passCount,movementCount:solution.movementCount,shotCount:1,proof:solution.proof},
      fingerprint:fingerprint(state,template.id,solution.actions),
      technicalContext:{modelVersion:options.technicalModel?.version||null,readiness:options.technicalReport?.readiness||'not_loaded',targetAccuracy:0.8,selectedTechnique:solution.actions.find(action=>action.type==='shoot')?.technical||null},
      learningContext:{
        tactic:template.id,
        sourceReplayCount:Number(options.knowledge?.sourceReplayCount)||0,
        acceptedMatchCount:Number(options.knowledge?.acceptedMatchCount)||0,
        motifCounts:Object.fromEntries(template.motifs.map(key=>[key,motifNumber(motifCounts(options.knowledge),key)])),
        lowConfidence:(Number(options.knowledge?.acceptedMatchCount)||0)<50
      },
      _registry:{category:template.id,vector:stateVector(state)}
    };
  }
  return null;
}
export async function generateDailyScenarios(options={}) {
  const count=5;
  const used=(options.used||[]).slice();
  const rng=seededRandom(options.seed||new Date().toISOString());
  const knowledge=options.knowledge||{};
  const deadline=Date.now()+Math.max(1000,Math.min(30*60*1000,Number(options.totalBudgetMs)||12*60*1000));
  const templates=knowledgeWeightedOrder(TEMPLATES,knowledge,rng);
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
        template,used,budgetMs:Math.min(options.budgetMs||650,remaining),maxCandidates:options.maxCandidates||20,knowledge,technicalLibrary:options.technicalLibrary||{},technicalModel:options.technicalModel||null,technicalReport:options.technicalReport||null
      });
    }
    if(!accepted) {
      failures.push({slot:index+1,reason:'no_goal_solution_confirmed_with_active_defense'});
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
    validation:{engine:HBR2_CHALLENGE_ENGINE_VERSION,allGoalsConfirmed:true,activeDefense:true,exactlyOneShotEach:true,uniqueFingerprints:new Set(scenarios.map(s=>s.fingerprint)).size===5}
  };
}
export async function generateInfiniteScenarioForAccount(options={}) {
  const history=Array.isArray(options.history)?options.history:[];
  const result=generateSolvedScenario({
    seed:options.seed||crypto.randomUUID(),
    used:history,
    budgetMs:options.budgetMs||650,
    maxCandidates:options.maxCandidates||30,
    knowledge:options.knowledge||{},
    technicalLibrary:options.technicalLibrary||{},
    technicalModel:options.technicalModel||null,
    technicalReport:options.technicalReport||null
  });
  if(!result) return {ok:false,status:'rejected',reason:'no_goal_solution_confirmed_with_active_defense'};
  const {_registry,...scenario}=result;
  return {ok:true,scenario,historyEntry:_registry};
}
export function validateScenarioArtifact(bundle) {
  if(!bundle||bundle.scenarioCount!==5||!Array.isArray(bundle.scenarios)||bundle.scenarios.length!==5) return false;
  const ids=new Set(),fingerprints=new Set();
  for(const scenario of bundle.scenarios) {
    if(!scenario?.id||ids.has(scenario.id)||!validateState(scenario.s)||scenario.solution?.proof?.goalConfirmed!==true||
       scenario.solution?.proof?.defendersActive!==true||scenario.solution?.proof?.replayed!==true||scenario.solution?.shotCount!==1||
       scenario.solution?.actions?.filter(a=>a.type==='shoot').length!==1||!scenario.fingerprint||
       fingerprints.has(scenario.fingerprint)||!replayScenarioSolution(scenario).ok) return false;
    ids.add(scenario.id);fingerprints.add(scenario.fingerprint);
  }
  return true;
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
function ballFlightFrames(from,to,passer){
 const dx=to.x-from.x,dy=to.y-from.y,d=Math.hypot(dx,dy);
 if(d<1)return 1;
 const speed=Math.max(2,HAXBALL_KICK_IMPULSE+(passer.vx*dx+passer.vy*dy)/d);
 const ratio=1-d*(1-HAXBALL_PHYSICS.ball.damping)/speed;
 if(ratio<=0)return 120;
 return Math.max(1,Math.min(120,Math.ceil(Math.log(ratio)/Math.log(HAXBALL_PHYSICS.ball.damping))));
}
function passFutureTarget(S0,o,receiver){
 const player=S0.a[receiver],movement=o.mv&&o.mv[receiver]||null,passer=S0.a[o.k.i];
 const approachFrames=S0.own===o.k.i?0:Math.min(90,Math.ceil(dist(passer,S0.b)/1.5));
 let frames=Math.max(1,Math.min(120,approachFrames+Math.ceil(dist(S0.b,player)/HAXBALL_KICK_IMPULSE)));
 let projected={...player};
 for(let i=0;i<4;i++){
  projected=projectPlayer(player,movement,frames,HAXBALL_PHYSICS.player.acceleration);
  const aimAngle=Math.atan2(projected.y-S0.b.y,projected.x-S0.b.x);
  const initialBodyAngle=o.k?.bodyAngle??S0.ang??0;
  const turnAngle=Math.atan2(Math.sin(aimAngle-initialBodyAngle),Math.cos(aimAngle-initialBodyAngle));
  const turnFrames=Math.ceil(Math.abs(turnAngle)/0.16)+(o.k.h||0);
  frames=approachFrames+turnFrames+ballFlightFrames(S0.b,projected,passer);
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
function predictBallPath(b,maxFrames=90){
 const path=[{x:b.x,y:b.y}],q={...b},damping=HAXBALL_PHYSICS.ball.damping;
 for(let i=1;i<=maxFrames;i++){
  q.x+=q.vx;q.y+=q.vy;
  const goal=resolveBallField(q);
  path.push({x:q.x,y:q.y});
  if(goal){while(path.length<=maxFrames)path.push({x:q.x,y:q.y});break}
  q.vx*=damping;q.vy*=damping;
 }
 return path;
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
function goalkeeperTarget(b,path){
 let y=b.y;
 if(b.vx>0&&b.x<520){
  const frames=Math.max(0,(520-b.x)/Math.max(0.5,b.vx));
  y=ballAtFuture(path,Math.min(90,frames)).y;
 }
 return{x:505,y:cl(y,67)};
}
function sim(S0,o,def){
 const s=JSON.parse(JSON.stringify(S0)),b=s.b,F=[];
 const ev={dom:0,pass:0,end:null,kick:null,kicks:[],got:[],aim:null};
 let cd=0,kicked=0,last=null,turn=0,hold=0;
 const passReceiver=o.k&&o.k.t==='passe'?(Number.isInteger(o.to)?o.to:-1):-1;
 const kickOrder=o.k?{...o.k}:null;
 if(Number.isFinite(kickOrder?.bodyAngle))s.ang=kickOrder.bodyAngle;
 if(passReceiver>=0){
  const future=passFutureTarget(S0,o,passReceiver);
  kickOrder.x=future.x;kickOrder.y=future.y;
  ev.aim={x:future.x,y:future.y,receiver:passReceiver,frames:future.frames};
 }
 if(!def)s.d=[];
 for(let t=0;t<460&&!ev.end;t++){
  s.a.forEach((p,i)=>{
   let target=o.mv[i]||null;
   const isKicker=!!kickOrder&&kickOrder.i===i&&kicked===0;
   const acc=isKicker&&s.own===i?HAXBALL_PHYSICS.player.kickingAcceleration:HAXBALL_PHYSICS.player.acceleration;
   if(isKicker&&s.own!==i&&(!target||dist(p,target)<12))target=b;
   if(target)run(p,target,acc);
  });
  const ballPath=predictBallPath(b,90);
  s.d.forEach((p,i)=>{
   let target;
   if(i===0)target=goalkeeperTarget(b,ballPath);
   else if(s.own!=null){
    if(i===1)target={x:cl(b.x+18,590),y:cl(b.y,245)};
    else{
     const cover=s.a.filter((_,j)=>j!==s.own).sort((a,b)=>dist(a,s.d[1])-dist(b,s.d[1]))[0];
     target=cover?{x:cl(b.x+85,590),y:cl((b.y+cover.y)*0.5,245)}:{x:cl(b.x+65,590),y:cl(b.y,245)};
    }
   }else target=blueInterceptTarget(p,ballPath,i===1?0:6);
   if(t>0)run(p,target,HAXBALL_PHYSICS.player.acceleration);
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
   const p=s.a[s.own],movement=o.mv[s.own],waitingForMove=!!(kickOrder&&kickOrder.i===s.own&&movement&&dist(p,movement)>8),action=waitingForMove?null:kicked===0?kickOrder:kicked===1?o.f:null;
   if(action&&action.i===s.own){
    const wanted=Math.atan2(action.y-b.y,action.x-b.x);
    const difference=Math.atan2(Math.sin(wanted-s.ang),Math.cos(wanted-s.ang));
    const angleStep=cl(difference,0.16);
    s.ang+=angleStep;
    b.x=cl(p.x+Math.cos(s.ang)*PLAYER_BALL_CONTACT_DISTANCE,PLAYER_LIMIT_X);
    b.y=cl(p.y+Math.sin(s.ang)*PLAYER_BALL_CONTACT_DISTANCE,PLAYER_LIMIT_Y);
    b.vx=p.vx-Math.sin(s.ang)*PLAYER_BALL_CONTACT_DISTANCE*angleStep;
    b.vy=p.vy+Math.cos(s.ang)*PLAYER_BALL_CONTACT_DISTANCE*angleStep;
    if(Math.abs(difference)<=0.16){
     if(hold++>=(action.h||0)){
      const direction=s.ang,record={x:b.x,y:b.y,a:direction,bodyAngle:action.bodyAngle??direction,player:s.own,playerX:p.x,playerY:p.y,kind:action.t,firstTouch:action.technical?.firstTouch??false,contactZone:action.technical?.contactZone||'center',targetSide:action.technical?.targetSide||null};
      ev.kicks.push(record);ev.kick??=record;
      hold=0;b.vx=p.vx;b.vy=p.vy;
      b.vx+=Math.cos(direction)*HAXBALL_KICK_IMPULSE;
      b.vy+=Math.sin(direction)*HAXBALL_KICK_IMPULSE;
      s.own=null;kicked++;turn=0;cd=2;last=action.i;
     }else turn=1;
    }else{hold=0;turn=1;}
   }else{
    const movement=o.mv[s.own],desired=movement&&dist(p,movement)>8?Math.atan2(movement.y-p.y,movement.x-p.x):Math.hypot(p.vx,p.vy)>.18?Math.atan2(p.vy,p.vx):s.ang;
    const difference=Math.atan2(Math.sin(desired-s.ang),Math.cos(desired-s.ang)),angleStep=cl(difference,0.16);
    s.ang+=angleStep;
    b.x=cl(p.x+Math.cos(s.ang)*PLAYER_BALL_CONTACT_DISTANCE,PLAYER_LIMIT_X);
    b.y=cl(p.y+Math.sin(s.ang)*PLAYER_BALL_CONTACT_DISTANCE,PLAYER_LIMIT_Y);
    b.vx=p.vx-Math.sin(s.ang)*PLAYER_BALL_CONTACT_DISTANCE*angleStep;
    b.vy=p.vy+Math.cos(s.ang)*PLAYER_BALL_CONTACT_DISTANCE*angleStep;
   }
  }else{
   b.x+=b.vx;b.y+=b.vy;
   if(resolveBallField(b))ev.end='gol';
   b.vx*=HAXBALL_PHYSICS.ball.damping;b.vy*=HAXBALL_PHYSICS.ball.damping;
  }
  if(!ev.end){
   const redHits=s.a.map((p,i)=>({team:'red',i,d:dist(p,b)})).filter(q=>q.d<=PLAYER_BALL_CONTACT_DISTANCE&&!(cd&&q.i===last));
   const blueHits=s.d.map((p,i)=>({team:'blue',i,d:dist(p,b)})).filter(q=>q.d<=PLAYER_BALL_CONTACT_DISTANCE);
   if(s.own!=null){
    if(blueHits.length){ev.end='perdeu';ev.who=blueHits.sort((a,b)=>a.d-b.d)[0].i;}
   }else{
    const first=[...redHits,...blueHits].sort((a,b)=>a.d-b.d)[0];
    if(first?.team==='blue'){ev.end='perdeu';ev.who=first.i;}
    else if(first?.team==='red'){
     if(kicked===1&&o.k&&o.k.t==='passe'&&(passReceiver<0||first.i===passReceiver))ev.pass=1;
     if(!kicked)ev.dom=1;
     s.own=first.i;ev.got[first.i]=1;
     s.ang=Math.atan2(b.y-s.a[first.i].y,b.x-s.a[first.i].x);
     hold=0;
    }
   }
  }
  F.push({kn:kicked,a:s.a.map(p=>[p.x,p.y]),d:s.d.map(p=>[p.x,p.y]),b:[b.x,b.y],v:Math.hypot(b.vx,b.vy)});
  if(t>100&&!turn&&!(o.f&&kicked===1&&s.own===o.f.i)&&(s.own!=null?kicked||!o.k:Math.hypot(b.vx,b.vy)<0.4))break;
 }
 s.d=def?s.d:S0.d;
 for(const p of[...s.a,...s.d]){p.vx=p.vy=0}
 return{s,F,ev}
}
function timing(S0,o){if(!o.k)return;o.k.h=0;if(o.k.t!='passe')return;for(let d=0;d<=36;d+=6){o.k.h=d;if(sim(S0,o,true).ev.pass)return}o.k.h=0}

