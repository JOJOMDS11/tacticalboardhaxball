import assert from 'node:assert/strict';
import { extractTechniqueEvents, trainTechnicalLearning, evaluateTechnicalModelOnHoldout } from '../worker/hbr2-technical-learning.mjs';

function makeMatch(matchIndex, kind='mixed'){
  const samples=[];
  for(let frame=0;frame<46;frame++){
    let ball;
    if(frame<=4)ball=[100,0];
    else if(frame<=7)ball=[100+(frame-4)*10,0];
    else if(frame<=12)ball=[130,0];
    else if(frame<=18)ball=[130+(frame-12)*35,0];
    else if(frame<=22)ball=[340+(frame-18)*13,0];
    else if(frame===23)ball=[418,0];
    else ball=[418+(frame-23)*13,0];
    const keeperY=matchIndex%3===0?0:matchIndex%3===1?125:-125;
    const players=[
      {id:'r1',team:'red',x:frame<12?100:392,y:0,angle:0},
      {id:'r2',team:'red',x:130,y:0,angle:0},
      {id:'r3',team:'red',x:220,y:90,angle:0},
      {id:'b1',team:'blue',x:510,y:keeperY,angle:Math.PI},
      {id:'b2',team:'blue',x:360,y:70,angle:Math.PI},
      {id:'b3',team:'blue',x:300,y:-80,angle:Math.PI}
    ];
    let carrierTeam='red';
    if(frame>=5&&frame<=7)carrierTeam=null;
    if(frame>=13&&frame<=18)carrierTeam=null;
    if(kind==='intercept'&&frame>=6&&frame<=10)carrierTeam='blue';
    samples.push({ball,players,carrierTeam,pressure:matchIndex%2?1:2});
  }
  return{sourceReplayId:'synthetic-'+matchIndex,matchIndex,stadium:{name:'Futsal x3 Bazinga HaxMaps',width:620,height:270},rosterSize:{red:3,blue:3},stateSamples:samples};
}
const rows=Array.from({length:30},(_,i)=>makeMatch(i,i%5===0?'intercept':'mixed'));
const extracted=extractTechniqueEvents(rows);
assert.ok(extracted.events.length>=30,'must extract shot/pass events from valid replay sequences');
assert.ok(extracted.events.every(e=>Array.isArray(e.x)&&e.x.length===16),'all technical examples must use the stable 16-feature schema');
assert.ok(extracted.events.some(e=>e.kind==='shot'),'must distinguish shots from passes');
assert.ok(extracted.events.some(e=>e.kind==='pass'),'must distinguish passes from shots');
assert.ok(extracted.events.every(e=>typeof e.actorKey==='string'&&e.actorKey.includes(':')),'each action must retain a match-scoped actor key for player evaluation');

const result=trainTechnicalLearning(rows);
assert.ok(result.report.distinctMatches>=20,'validation must be grouped by distinct matches');
assert.ok(result.report.validationMatches>0,'must reserve whole matches for validation');
assert.equal(result.report.targetAccuracy,0.8);
assert.equal(result.report.targetBalancedAccuracy,0.8);
assert.equal(result.report.achieved80,false,'small synthetic fixture cannot be declared 80% ready');
assert.ok(['trained','insufficient_data'].includes(result.report.status));
assert.ok(result.techniqueLibrary&&typeof result.techniqueLibrary==='object');
assert.ok(result.report.firstTouch&&result.report.afterControl);
const evaluationModel=result.model.status==='insufficient_data'
  ? {inputSize:16,classes:['poor','neutral','good'],w:[Array.from({length:16},()=>Array(16).fill(0)),Array.from({length:16},()=>Array(3).fill(0))],b:[Array(16).fill(0),Array(3).fill(0)]}
  : result.model;
const classification=evaluateTechnicalModelOnHoldout(rows,evaluationModel,{minimumActionsPerPlayer:1});
assert.ok(classification.playJudgment.examples>0,'play accuracy must be measured only on match holdouts');
assert.equal(classification.playJudgment.matches,result.report.validationMatches,'play evaluation must use the same full-match holdout split');
assert.ok(classification.playerPerformance.players>0,'player performance must aggregate multiple actions by match-scoped actor');
assert.ok(classification.playerPerformance.accuracy!==null,'player classification accuracy must be computed from holdout player groups');
assert.ok(result.report.note.includes('not human ground truth')||result.report.note.includes('proxies'));
// Formato real do ingest curado: players em array [x,y,team,id], equipes
// numéricas Haxball 1=red/2=blue, source ingest-rar. Antes: 0 eventos.
const curatedRows=rows.slice(0,6).map((row,i)=>({...row,source:'ingest-rar',
  sourceReplayId:'curado-'+i,
  stateSamples:row.stateSamples.map(sample=>({...sample,
    carrierTeam:sample.carrierTeam==='red'?1:2,
    players:sample.players.map(p=>[p.x,p.y,p.team==='red'?1:2,p.id])}))}));
const curatedExtracted=extractTechniqueEvents(curatedRows);
assert.ok(curatedExtracted.events.length>0,'curated ingest format must produce technical events');
assert.ok(curatedExtracted.events.every(e=>e.curated===true));
const curatedResult=trainTechnicalLearning([...rows,...curatedRows]);
assert.ok(curatedResult.report.curated.events>0);
assert.equal(curatedResult.report.curated.trainingWeight,2);
console.log(JSON.stringify({ok:true,events:extracted.events.length,distinctMatches:result.report.distinctMatches,validationMatches:result.report.validationMatches,status:result.report.status,achieved80:result.report.achieved80,classes:result.report.classCounts},null,2));
