// Technical learning track for HBR2. This is deliberately separate from the tactical MLP.
// Replay labels are rule-derived proxies; ambiguous samples remain unknown and are never forced.
export const TECHNIQUE_VERSION = 'hbr2-technique-mlp-v1';
export const TECHNIQUE_CLASSES = Object.freeze(['poor', 'neutral', 'good']);
export const TECHNIQUE_FEATURES = Object.freeze([
  'incomingSpeed','incomingAngleSin','incomingAngleCos',
  'playerSpeed','bodyAngleSin','bodyAngleCos',
  'contactAhead','contactSide','outgoingSpeed','outgoingAngleSin','outgoingAngleCos',
  'defenderPressure','keeperGap','firstTime','aimError','keeperLateralSpeed'
]);
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const norm=(v,scale)=>clamp(Number(v||0)/scale,-1,1);
const wrapAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
const angle=(a,b)=>Math.atan2(b.y-a.y,b.x-a.x);
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
// Convenções reais da memória: legado 0=red/1=blue e Haxball 1=red/2=blue
// (ingest curado). Sem o 2 no registro, vale a legada.
const teamSchemeOfRow=row=>{
  for(const sample of Array.isArray(row?.stateSamples)?row.stateSamples:[]){
    if(String(sample?.carrierTeam)==='2')return 'haxball';
    for(const p of Array.isArray(sample?.players)?sample.players:[])
      if(String(Array.isArray(p)?p[2]:p?.team)==='2')return 'haxball';
  }
  return 'legacy';
};
let TEAM_SCHEME='legacy';
const teamOf=v=>{
  const t=String(v??'').toLowerCase();
  if(t==='red'||t==='r'||t==='vermelho')return 'red';
  if(t==='blue'||t==='b'||t==='azul')return 'blue';
  if(TEAM_SCHEME==='haxball')return t==='1'?'red':t==='2'?'blue':'';
  return t==='0'?'red':t==='1'?'blue':'';
};
function ballOf(sample){
  const b=sample?.ball;
  if(Array.isArray(b)&&b.length>=2&&Number.isFinite(+b[0])&&Number.isFinite(+b[1]))return{x:+b[0],y:+b[1]};
  if(b&&Number.isFinite(+b.x)&&Number.isFinite(+b.y))return{x:+b.x,y:+b.y};
  return null;
}
function playersOf(sample){
  return (Array.isArray(sample?.players)?sample.players:[])
    .map((p,index)=>Array.isArray(p)
      ? {index,team:teamOf(p[2]),id:p[3]??index,x:+p[0],y:+p[1],raw:{}}
      : {index,team:teamOf(p?.team),id:p?.id??p?.playerId??index,x:+p?.x,y:+p?.y,raw:p})
    .filter(p=>p.team&&Number.isFinite(p.x)&&Number.isFinite(p.y));
}
function possessionOf(sample){return teamOf(sample?.carrierTeam??sample?.possessionTeam??sample?.ballTeam)}
function nearest(items,point){
  let best=null,gap=Infinity;
  for(const item of items){const d=distance(item,point);if(d<gap){gap=d;best=item}}
  return best?{...best,distance:gap}:null;
}
function sampleDelta(a,b){
  if(!a||!b)return{x:0,y:0,speed:0,angle:0};
  const x=b.x-a.x,y=b.y-a.y,speed=Math.hypot(x,y);
  return{x,y,speed,angle:speed?Math.atan2(y,x):0};
}
function getPlayerVelocity(samples,index,player){
  const before=playersOf(samples[index-1]).find(p=>p.team===player.team&&String(p.id)===String(player.id));
  const after=playersOf(samples[index+1]).find(p=>p.team===player.team&&String(p.id)===String(player.id));
  const current=playersOf(samples[index]).find(p=>p.team===player.team&&String(p.id)===String(player.id))||player;
  const d=sampleDelta(before||current,after||current);
  return{x:d.x/2,y:d.y/2,speed:d.speed/2,angle:d.angle};
}
function explicitFacing(player){
  for(const key of ['angle','bodyAngle','facingAngle','direction'])if(Number.isFinite(+player.raw?.[key]))return{angle:+player.raw[key],observed:true};
  return null;
}
function predictedGoalCross(ball,velocity,dir){
  if(Math.abs(velocity.x)<0.05||Math.sign(velocity.x)!==dir)return null;
  const targetX=dir*550,frames=(targetX-ball.x)/velocity.x;
  if(!Number.isFinite(frames)||frames<0||frames>180)return null;
  const damping=0.99,travel=frames<1?frames:(1-Math.pow(damping,frames))/(1-damping);
  return{y:ball.y+velocity.y*travel,frames,within:Math.abs(ball.y+velocity.y*travel)<=80};
}
function findGoalkeeper(opponents,dir,ball){
  if(!opponents.length)return null;
  const ordered=opponents.slice().sort((a,b)=>dir>0?b.x-a.x:a.x-b.x);
  // Select the deepest defender; if several are close to the goal line, use the one
  // nearest to the predicted shot lane. This never assumes a player's real-world skill.
  const deepest=ordered[0];
  const sameLine=ordered.filter(p=>Math.abs(p.x-deepest.x)<55);
  return nearest(sameLine,ball)||deepest;
}
function possessionAt(samples,index){
  for(let i=index;i<Math.min(samples.length,index+12);i++){
    const value=possessionOf(samples[i]);
    if(value)return{team:value,index:i};
  }
  return null;
}
function inferFirstTouch(samples,index,team){
  const previous=possessionOf(samples[index-1]);
  if(!previous)return null;
  if(previous!==team)return true;
  let held=1;
  for(let i=index-2;i>=Math.max(0,index-8);i--){
    if(possessionOf(samples[i])===team)held++;
    else break;
  }
  return held<=2;
}
function judgePass(samples,index,team,kickerIndex){
  const startBall=ballOf(samples[index]);
  if(!startBall)return{label:'unknown',reason:'missing_start_ball'};
  let receptionIndex=-1,opponentInterception=false,nearestReceiverGap=Infinity;
  for(let j=index+1;j<=Math.min(samples.length-1,index+18);j++){
    const state=possessionAt(samples,j);
    if(state?.team&&state.team!==team){opponentInterception=true;break}
    if(state?.team===team){receptionIndex=state.index;break}
    const ball=ballOf(samples[j]);if(!ball)continue;
    const teammates=playersOf(samples[j]).filter(p=>p.team===team&&p.index!==kickerIndex);
    const n=nearest(teammates,ball);
    if(n)nearestReceiverGap=Math.min(nearestReceiverGap,n.distance);
    if(n&&n.distance<=24){receptionIndex=j;break}
  }
  if(opponentInterception)return{label:'poor',reason:'intercepted'};
  if(receptionIndex<0&&nearestReceiverGap>40)return{label:'poor',reason:'no_teammate_reception'};
  if(receptionIndex<0)return{label:'unknown',reason:'reception_ambiguous'};
  const endBall=ballOf(samples[receptionIndex]);
  if(!endBall)return{label:'unknown',reason:'missing_reception_ball'};
  const progress=Math.abs(endBall.x-startBall.x);
  const widthChange=Math.abs(endBall.y-startBall.y);
  const startOpponents=playersOf(samples[index]).filter(p=>p.team!==team);
  const endOpponents=playersOf(samples[receptionIndex]).filter(p=>p.team!==team);
  const startGap=nearest(startOpponents,startBall)?.distance??null;
  const endGap=nearest(endOpponents,endBall)?.distance??null;
  const pressureRelief=startGap!==null&&endGap!==null?endGap-startGap:0;
  if(progress>=35||widthChange>=55||pressureRelief>=18){
    return{label:'good',reason:progress>=35?'received_with_spatial_progress':widthChange>=55?'received_and_changed_playing_lane':'received_and_reduced_pressure',progress,widthChange,pressureRelief};
  }
  return{label:'neutral',reason:'received_without_clear_spatial_or_pressure_advantage',progress,widthChange,pressureRelief};
}
function judgeShot(onFrame,goalObserved,keeperGap,goalieMargin,releaseSpeed,opponentBlock,goalY){
  if(opponentBlock)return{label:'poor',reason:'blocked_before_goal'};
  if(!onFrame&&!goalObserved)return{label:'poor',reason:'off_target'};
  const nearPost=Math.abs(Number(goalY)||0)>=48;
  const goalkeeperOutOfPosition=keeperGap!==null&&keeperGap>=75;
  const hardToReach=goalieMargin!==null&&goalieMargin>12;
  const powerful=releaseSpeed>=7;
  if(goalObserved){
    if(powerful||(nearPost&&hardToReach)||(hardToReach&&!goalkeeperOutOfPosition)){
      return{label:'good',reason:'goal_with_difficult_trajectory',goalkeeperOutOfPosition,nearPost,hardToReach};
    }
    if(goalkeeperOutOfPosition)return{label:'neutral',reason:'goal_open_lane_keeper_out_of_position_execution_not_proven',goalkeeperOutOfPosition:true};
    return{label:'neutral',reason:'goal_but_execution_difficulty_not_proven'};
  }
  if(nearPost&&hardToReach)return{label:'good',reason:'accurate_corner_shot_outside_keeper_reach'};
  if(powerful&&nearPost)return{label:'good',reason:'powerful_accurate_shot_to_corner'};
  if(goalieMargin!==null&&goalieMargin<-12&&!powerful)return{label:'poor',reason:'on_frame_but_reachable_with_low_release_speed'};
  return{label:'neutral',reason:'on_frame_but_keeper_difficulty_uncertain'};
}
function qualityFamily(event){
  const type=event.kind,first=event.firstTime===true?'first_touch':event.firstTime===false?'controlled':'unknown_touch';
  const zone=event.contactZone||'unknown_zone';
  const side=event.targetSide||'unknown_side';
  return type+':'+first+':'+zone+':'+side;
}
function wilson(success,total,z=1.96){
  if(!total)return{lower:null,upper:null};
  const p=success/total,z2=z*z,den=1+z2/total,center=(p+z2/(2*total))/den;
  const half=z*Math.sqrt((p*(1-p)+z2/(4*total))/total)/den;
  return{lower:Number(Math.max(0,center-half).toFixed(4)),upper:Number(Math.min(1,center+half).toFixed(4))};
}
export function extractTechniqueEvents(rows){
  const events=[],rejected={invalidMatch:0,missingPlayerOrBall:0,ambiguousContact:0,notKickLike:0};
  for(const row of rows||[]){
    TEAM_SCHEME=teamSchemeOfRow(row);
    const curated=row?.source==='ingest-rar';
    const samples=Array.isArray(row?.stateSamples)?row.stateSamples:[];
    const matchKey=String(row?.sourceReplayId||'unknown')+':'+String(row?.matchIndex??0);
    let lastEvent=-99;
    for(let i=2;i<samples.length-3;i++){
      const ball=ballOf(samples[i]),before=ballOf(samples[i-1]),after=ballOf(samples[i+1]);
      const prior=ballOf(samples[i-2]),later=ballOf(samples[i+2]);
      if(!ball||!before||!after||!prior||!later){rejected.missingPlayerOrBall++;continue}
      const incoming=sampleDelta(before,ball),outgoing=sampleDelta(ball,after);
      const next=sampleDelta(after,later);
      const incomingTurn=wrapAngle(outgoing.angle-incoming.angle);
      const abrupt=outgoing.speed>=1.15&&(outgoing.speed>=incoming.speed*1.18+0.18||Math.abs(incomingTurn)>=0.48);
      if(!abrupt||i-lastEvent<4){rejected.notKickLike++;continue}
      const players=playersOf(samples[i]);
      if(players.length<6){rejected.missingPlayerOrBall++;continue}
      const team=possessionOf(samples[i])||possessionOf(samples[i-1]);
      const likelyKickers=team?players.filter(p=>p.team===team):players;
      const kicker=nearest(likelyKickers,ball);
      if(!kicker||kicker.distance>34){rejected.ambiguousContact++;continue}
      const defenders=players.filter(p=>p.team!==kicker.team);
      const pressure=nearest(defenders,kicker);
      const velocity=getPlayerVelocity(samples,i,kicker);
      const facing=explicitFacing(kicker)||{angle:velocity.speed>0.25?velocity.angle:angle(kicker,ball),observed:false};
      const relative=wrapAngle(angle(kicker,ball)-facing.angle);
      const contactSide=Math.sin(relative),contactAhead=Math.cos(relative);
      const contactZone=contactSide<-0.28?'left':contactSide>0.28?'right':'center';
      const dir=outgoing.x>=0?1:-1;
      const goal=predictedGoalCross(ball,outgoing,dir);
      const towardGoal=goal&&goal.within;
      const futurePossession=possessionAt(samples,i+2);
      const nearAttackingThird=Math.abs(ball.x)>300;
      const kind=nearAttackingThird&&Math.abs(outgoing.x)>Math.abs(outgoing.y)*1.15?'shot':'pass';
      const keeper=findGoalkeeper(defenders,dir,goal?{x:dir*550,y:goal.y}:ball);
      let keeperVelocity={speed:0,y:0};
      if(keeper){
        const priorKeeper=playersOf(samples[i-1]).find(p=>p.team===keeper.team&&String(p.id)===String(keeper.id));
        if(priorKeeper)keeperVelocity={speed:Math.abs(keeper.y-priorKeeper.y),y:keeper.y-priorKeeper.y};
      }
      const goalObserved=kind==='shot'&&samples.slice(i+1,Math.min(samples.length,i+18)).some(s=>{
        const p=ballOf(s);return p&&Math.abs(p.x)>=550&&Math.abs(p.y)<=80;
      });
      const keeperGap=goal&&keeper?Math.abs(goal.y-keeper.y):null;
      const timeToGoal=goal?.frames??null;
      const keeperReach=(keeperVelocity.speed*timeToGoal)+14;
      const keeperMargin=keeperGap==null?null:keeperGap-keeperReach;
      const goalBlock=kind==='shot'&&futurePossession?.team&&futurePossession.team!==kicker.team;
      const firstTime=inferFirstTouch(samples,i,kicker.team);
      const judgment=kind==='shot'
        ? (goal&&keeperMargin!=null?judgeShot(goal.within,goalObserved,keeperGap,keeperMargin,outgoing.speed,!!goalBlock,goal.y):{label:'unknown',reason:'insufficient_goalkeeper_or_trajectory_data'})
        : judgePass(samples,i,kicker.team,kicker.index);
      if(judgment.label==='unknown')continue;
      lastEvent=i;
      const targetSide=kind==='shot'?(goal?.y<-25?'upper':goal?.y>25?'lower':'center'):(outgoing.y<-0.25?'upper':outgoing.y>0.25?'lower':'center');
      const aimError=kind==='shot'&&goal?Math.abs(goal.y)/80:clamp(Math.abs(outgoing.y)/Math.max(1,Math.abs(outgoing.x)),0,1);
      const features=[
        norm(incoming.speed,18),Math.sin(incoming.angle),Math.cos(incoming.angle),
        norm(velocity.speed,12),Math.sin(facing.angle),Math.cos(facing.angle),
        clamp(contactAhead,-1,1),clamp(contactSide,-1,1),
        norm(outgoing.speed,22),Math.sin(outgoing.angle),Math.cos(outgoing.angle),
        norm(pressure?.distance==null?0:34-pressure.distance,34),
        norm(keeperGap??0,240),firstTime==null?0.5:firstTime?1:0,
        clamp(aimError,0,1),norm(keeperVelocity.speed,12)
      ];
      const event={
        curated, collectionSource:typeof row?.source==='string'?row.source:null,
        matchKey,actorKey:matchKey+':'+kicker.team+':'+String(kicker.id),actorTeam:kicker.team,kind,firstTime,contactZone,bodyAngleObserved:facing.observed,targetSide,
        incomingSpeed:Number(incoming.speed.toFixed(3)),outgoingSpeed:Number(outgoing.speed.toFixed(3)),
        incomingAngle:Number(incoming.angle.toFixed(4)),outgoingAngle:Number(outgoing.angle.toFixed(4)),
        bodyAngle:Number(facing.angle.toFixed(4)),contactAhead:Number(contactAhead.toFixed(4)),
        contactSide:Number(contactSide.toFixed(4)),pressureDistance:pressure?.distance??null,
        keeperGap,keeperReachMargin:keeperMargin,goalkeeperOutOfPosition:keeperGap!==null&&keeperGap>=75,goalkeeperReachabilityKnown:keeperGap!==null,goalObserved,judgment:judgment.label,reason:judgment.reason,
        x:features
      };
      events.push(event);
    }
  }
  return{events,rejected};
}
function hashText(value){
  let h=2166136261;for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,16777619)}
  return h>>>0;
}
function randMatrix(rows,cols,seed){
  let state=seed>>>0||1;const random=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return(state>>>0)/4294967296};
  const scale=Math.sqrt(2/(rows+cols));
  return Array.from({length:rows},()=>Array.from({length:cols},()=>((random()*2)-1)*scale));
}
function forward(model,x){
  const hidden=model.w[0][0].map((_,j)=>Math.tanh(model.b[0][j]+x.reduce((sum,v,i)=>sum+v*model.w[0][i][j],0)));
  const logits=model.w[1][0].map((_,j)=>model.b[1][j]+hidden.reduce((sum,v,i)=>sum+v*model.w[1][i][j],0));
  const max=Math.max(...logits),exp=logits.map(v=>Math.exp(v-max)),total=exp.reduce((a,b)=>a+b,0);
  return{hidden,p:exp.map(v=>v/total)};
}
function trainMlp(train,validation,epochs=120){
  const input=TECHNIQUE_FEATURES.length,hidden=16,classes=TECHNIQUE_CLASSES.length;
  const model={version:TECHNIQUE_VERSION,inputSize:input,hiddenSize:hidden,classes:[...TECHNIQUE_CLASSES],featureNames:[...TECHNIQUE_FEATURES],
    w:[randMatrix(input,hidden,0x71c3a5),randMatrix(hidden,classes,0x3a91fd)],b:[Array(hidden).fill(0),Array(classes).fill(0)]};
  const lr=0.012;
  for(let epoch=0;epoch<epochs;epoch++){
    const ordered=train.slice().sort((a,b)=>hashText(a.matchKey+':'+epoch)-hashText(b.matchKey+':'+epoch));
    for(const row of ordered){
      const step=lr*(Number(row.weight)||1);
      const f=forward(model,row.x),target=TECHNIQUE_CLASSES.indexOf(row.label),d2=f.p.slice();d2[target]-=1;
      const d1=Array(hidden).fill(0);
      for(let i=0;i<hidden;i++)for(let j=0;j<classes;j++){d1[i]+=model.w[1][i][j]*d2[j];model.w[1][i][j]-=step*f.hidden[i]*d2[j]}
      for(let j=0;j<classes;j++)model.b[1][j]-=step*d2[j];
      for(let i=0;i<hidden;i++)d1[i]*=(1-f.hidden[i]*f.hidden[i]);
      for(let i=0;i<input;i++)for(let j=0;j<hidden;j++)model.w[0][i][j]-=step*row.x[i]*d1[j];
      for(let j=0;j<hidden;j++)model.b[0][j]-=step*d1[j];
    }
  }
  const confusion=Array.from({length:classes},()=>Array(classes).fill(0));let correct=0;
  for(const row of validation){const p=forward(model,row.x).p,pred=p.indexOf(Math.max(...p)),actual=TECHNIQUE_CLASSES.indexOf(row.label);confusion[actual][pred]++;if(pred===actual)correct++}
  const recalls=confusion.map((row,i)=>row.reduce((a,b)=>a+b,0)?row[i]/row.reduce((a,b)=>a+b,0):null).filter(v=>v!==null);
  return{model,metrics:{examples:validation.length,accuracy:validation.length?correct/validation.length:null,balancedAccuracy:recalls.length?recalls.reduce((a,b)=>a+b,0)/recalls.length:null,confusion}};
}
export function trainTechnicalLearning(rows){
  return trainTechnicalLearningFromEvents(extractTechniqueEvents(rows));
}
export function trainTechnicalLearningFromEvents(extracted){
  const rows=null;
  const events=extracted.events,groups=[...new Set(events.map(e=>e.matchKey))].sort();
  const validationGroups=new Set(groups.filter(key=>hashText(key)%5===0));
  if(groups.length>1&&validationGroups.size===0)validationGroups.add(groups.at(-1));
  if(groups.length>1&&validationGroups.size===groups.length)validationGroups.delete(groups[0]);
  const examples=events.map(e=>({x:e.x,label:e.judgment,matchKey:e.matchKey,weight:e.curated?2:1,curated:e.curated===true}));
  const train=examples.filter(e=>!validationGroups.has(e.matchKey)),validation=examples.filter(e=>validationGroups.has(e.matchKey));
  const byFamily=new Map();
  for(const event of events){
    const key=qualityFamily(event),item=byFamily.get(key)||{attempts:0,good:0,neutral:0,poor:0,bodyAngleObserved:0};
    item.attempts++;item[event.judgment]++;if(event.bodyAngleObserved)item.bodyAngleObserved++;byFamily.set(key,item);
  }
  const techniqueLibrary=Object.fromEntries([...byFamily.entries()].sort((a,b)=>b[1].attempts-a[1].attempts).map(([key,v])=>{
    const judged=v.good+v.neutral+v.poor,interval=wilson(v.good,judged);
    return[key,{...v,goodRate:judged?Number((v.good/judged).toFixed(4)):null,wilson95:interval,
      confidence:judged>=30?'usable_for_comparison':'low_sample',minimumForComparison:30}];
  }));
  const modelReady=train.length>=30&&validation.length>=10&&new Set(train.map(e=>e.label)).size>=2;
  const trained=modelReady?trainMlp(train,validation):null;
  const metrics=trained?.metrics||{examples:validation.length,accuracy:null,balancedAccuracy:null,confusion:null};
  const classification=trained?evaluateTechnicalModelOnHoldout(rows,trained.model,{events}):{status:'not_available',playJudgment:{accuracy:null,balancedAccuracy:null,examples:0,matches:0},playerPerformance:{status:'not_yet_measurable',accuracy:null,balancedAccuracy:null,players:0,matches:0,minimumActionsPerPlayer:3}};
  const holdoutMatches=validationGroups.size;
  const acceptedMatches=groups.length;
  const enoughEvidence=acceptedMatches>=50&&holdoutMatches>=10&&events.length>=1000&&
    validation.length>=100&&metrics.accuracy!==null&&metrics.balancedAccuracy!==null;
  const achieved80=enoughEvidence&&metrics.accuracy>=0.8&&metrics.balancedAccuracy>=0.8;
  if(trained)trained.model.training={validationAccuracy:metrics.accuracy,validationBalancedAccuracy:metrics.balancedAccuracy,validationMatches:holdoutMatches,distinctMatches:acceptedMatches,examples:events.length,targetAccuracy:0.8,targetBalancedAccuracy:0.8,enoughEvidence,achieved80};
  const firstTouch=events.filter(e=>e.firstTime===true),controlled=events.filter(e=>e.firstTime===false);
  const aggregate=items=>({attempts:items.length,good:items.filter(e=>e.judgment==='good').length,neutral:items.filter(e=>e.judgment==='neutral').length,poor:items.filter(e=>e.judgment==='poor').length,meanOutgoingSpeed:items.length?Number((items.reduce((s,e)=>s+e.outgoingSpeed,0)/items.length).toFixed(3)):null});
  const firstTouchControlComparison=['slow','medium','fast','very_fast'].map((band,index)=>{
    const limits=[[0,4],[4,8],[8,12],[12,Infinity]][index];
    const inBand=events.filter(e=>e.incomingSpeed>=limits[0]&&e.incomingSpeed<limits[1]);
    const first=inBand.filter(e=>e.firstTime===true),after=inBand.filter(e=>e.firstTime===false);
    const mean=items=>items.length?Number((items.reduce((sum,event)=>sum+event.outgoingSpeed,0)/items.length).toFixed(3)):null;
    return{incomingSpeedBand:band,firstTouchAttempts:first.length,afterControlAttempts:after.length,firstTouchMeanOutgoingSpeed:mean(first),afterControlMeanOutgoingSpeed:mean(after),difference:first.length&&after.length?Number((mean(first)-mean(after)).toFixed(3)):null};
  });
  return{
    model:trained?.model||{version:TECHNIQUE_VERSION,status:'insufficient_data',inputSize:TECHNIQUE_FEATURES.length,classes:[...TECHNIQUE_CLASSES],featureNames:[...TECHNIQUE_FEATURES]},
    techniqueLibrary,
    report:{
      schemaVersion:1,version:TECHNIQUE_VERSION,status:trained?'trained':'insufficient_data',
      source:'HBR2 replay trajectories; labels from independent rule-based execution judge; ambiguous events excluded',
      eventCount:events.length,unknownOrRejected:extracted.rejected,
      curated:{events:events.filter(e=>e.curated).length,
        matches:new Set(events.filter(e=>e.curated).map(e=>e.matchKey)).size,
        trainingWeight:2,priority:'curated-ingest-first'},
      distinctMatches:acceptedMatches,trainingMatches:groups.length-holdoutMatches,validationMatches:holdoutMatches,
      classCounts:Object.fromEntries(TECHNIQUE_CLASSES.map(label=>[label,events.filter(e=>e.judgment===label).length])),
      validation:metrics,classification,targetAccuracy:0.8,targetBalancedAccuracy:0.8,
      evidenceRequirements:{minimumDistinctMatches:50,minimumValidationMatches:10,minimumLabeledEvents:1000,minimumValidationEvents:100},
      enoughEvidence,achieved80,readiness:achieved80?'achieved':'in_progress',
      firstTouch:aggregate(firstTouch),afterControl:aggregate(controlled),firstTouchControlComparison,
      bodyAngleObservedEvents:events.filter(e=>e.bodyAngleObserved).length,
      bodyAngleEstimatedEvents:events.filter(e=>!e.bodyAngleObserved).length,
      note:'80% is measured on whole matches excluded from training. Rule labels are proxies, not human ground truth; insufficient or ambiguous evidence never counts as a success.'
    }
  };
}
export function recommendTechnique(model,features){
  if(!model||model.status==='insufficient_data'||!Array.isArray(model.w)||!Array.isArray(features)||features.length!==model.inputSize)return null;
  const p=forward(model,features).p,index=p.indexOf(Math.max(...p));
  return{quality:TECHNIQUE_CLASSES[index],confidence:Number(p[index].toFixed(4)),probabilities:Object.fromEntries(TECHNIQUE_CLASSES.map((v,i)=>[v,Number(p[i].toFixed(4))]))};
}

export function evaluateTechnicalModelOnHoldout(rows, model, { minimumActionsPerPlayer = 3, events: suppliedEvents = null } = {}) {
  if (!model || model.status === 'insufficient_data' || !Array.isArray(model.w) ||
      !Array.isArray(model.classes) || !model.classes.length) {
    return {
      status: 'not_available',
      playJudgment: { accuracy: null, balancedAccuracy: null, examples: 0, matches: 0 },
      playerPerformance: { accuracy: null, balancedAccuracy: null, players: 0, matches: 0, minimumActionsPerPlayer }
    };
  }

  const events = Array.isArray(suppliedEvents) ? suppliedEvents : extractTechniqueEvents(rows).events;
  const matchKeys = [...new Set(events.map(event => event.matchKey))].sort();
  const validationMatches = new Set(matchKeys.filter(key => hashText(key) % 5 === 0));
  if (matchKeys.length > 1 && validationMatches.size === 0) validationMatches.add(matchKeys.at(-1));
  if (matchKeys.length > 1 && validationMatches.size === matchKeys.length) validationMatches.delete(matchKeys[0]);

  const confusion = Object.fromEntries(model.classes.map(actual =>
    [actual, Object.fromEntries(model.classes.map(predicted => [predicted, 0]))]));
  const playerGroups = new Map();
  let correct = 0;
  let examples = 0;

  for (const event of events) {
    if (!validationMatches.has(event.matchKey)) continue;
    const prediction = recommendTechnique(model, event.x);
    if (!prediction || !confusion[event.judgment] || !(prediction.quality in confusion[event.judgment])) continue;
    confusion[event.judgment][prediction.quality]++;
    examples++;
    if (prediction.quality === event.judgment) correct++;

    if (!event.actorKey) continue;
    let group = playerGroups.get(event.actorKey);
    if (!group) {
      group = { matchKey: event.matchKey, actual: Object.fromEntries(model.classes.map(label => [label, 0])), predicted: Object.fromEntries(model.classes.map(label => [label, 0])), actions: 0 };
      playerGroups.set(event.actorKey, group);
    }
    group.actual[event.judgment]++;
    group.predicted[prediction.quality]++;
    group.actions++;
  }

  const recalls = model.classes.map(label => {
    const total = Object.values(confusion[label] || {}).reduce((sum, value) => sum + value, 0);
    return total ? (confusion[label][label] || 0) / total : null;
  }).filter(value => value !== null);
  const playAccuracy = examples ? correct / examples : null;
  const playBalancedAccuracy = recalls.length ? recalls.reduce((sum, value) => sum + value, 0) / recalls.length : null;

  const groupLabel = counts => {
    const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
    if (!total) return null;
    const poorRate = (counts.poor || 0) / total;
    const goodRate = (counts.good || 0) / total;
    if (poorRate >= 0.5 && poorRate > goodRate) return 'poor';
    if (goodRate >= 0.5 && goodRate > poorRate) return 'good';
    return 'neutral';
  };
  const playerConfusion = Object.fromEntries(model.classes.map(actual =>
    [actual, Object.fromEntries(model.classes.map(predicted => [predicted, 0]))]));
  let assessedPlayers = 0;
  let playerCorrect = 0;
  for (const group of playerGroups.values()) {
    if (group.actions < minimumActionsPerPlayer) continue;
    const actual = groupLabel(group.actual);
    const predicted = groupLabel(group.predicted);
    if (!actual || !predicted || !playerConfusion[actual]) continue;
    playerConfusion[actual][predicted]++;
    assessedPlayers++;
    if (actual === predicted) playerCorrect++;
  }
  const playerRecalls = model.classes.map(label => {
    const total = Object.values(playerConfusion[label] || {}).reduce((sum, value) => sum + value, 0);
    return total ? (playerConfusion[label][label] || 0) / total : null;
  }).filter(value => value !== null);
  const playerAccuracy = assessedPlayers ? playerCorrect / assessedPlayers : null;
  const playerBalancedAccuracy = playerRecalls.length ? playerRecalls.reduce((sum, value) => sum + value, 0) / playerRecalls.length : null;
  const playerMatchCount = new Set([...playerGroups.values()]
    .filter(group => group.actions >= minimumActionsPerPlayer).map(group => group.matchKey)).size;

  return {
    status: examples ? 'provisional_rule_proxy' : 'not_available',
    source: 'whole-match holdout; rule-derived replay labels; no human ground truth',
    playJudgment: {
      accuracy: playAccuracy === null ? null : Number(playAccuracy.toFixed(4)),
      balancedAccuracy: playBalancedAccuracy === null ? null : Number(playBalancedAccuracy.toFixed(4)),
      examples, matches: validationMatches.size, confusion
    },
    playerPerformance: {
      status: assessedPlayers ? 'provisional_rule_proxy' : 'not_yet_measurable',
      accuracy: playerAccuracy === null ? null : Number(playerAccuracy.toFixed(4)),
      balancedAccuracy: playerBalancedAccuracy === null ? null : Number(playerBalancedAccuracy.toFixed(4)),
      players: assessedPlayers, matches: playerMatchCount, minimumActionsPerPlayer,
      confusion: playerConfusion,
      interpretation: 'Desempenho observado do atleta nesta partida, agregado de pelo menos ' + minimumActionsPerPlayer + ' ações; não representa habilidade permanente.'
    }
  };
}

export { qualityFamily, wilson };
