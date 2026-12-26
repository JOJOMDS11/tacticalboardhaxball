#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { trainTechnicalLearning } from './technical-learning.mjs';
import { publishNeuralArtifacts } from './publish-to-github.mjs';

const LABELS = ['retain_possession','progression','switch_play','escape_pressure','turnover','threat_zone'];
const CATS = [
 ['counterattack','Contra-ataque',10,'progression',[[-60,40],[0,-150],[20,150],[250,0],[80,60]]],
 ['two_v_one','Dois contra um',15,'progression',[[150,-70],[180,110],[-120,0],[310,0],[20,30]]],
 ['box_combination','Tabela na área',14,'threat_zone',[[180,60],[300,20],[0,-100],[235,75],[385,-40]]],
 ['switch_play','Virada de jogo',18,'switch_play',[[150,-185],[260,180],[120,0],[205,-145],[270,-20]]],
 ['defensive_wall','Muralha na frente',17,'turnover',[[100,0],[220,-140],[220,140],[255,-40],[265,55]]],
 ['press_escape','Saída sob pressão',26,'escape_pressure',[[-270,100],[-150,-120],[0,80],[-200,60],[-60,-20]]]
];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const stableHash=value=>{let h=2166136261;for(let i=0;i<String(value).length;i++){h^=String(value).charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0};
const rnd=(a,b)=>a+Math.random()*(b-a);
const normTeam=v=>String(v||'').toLowerCase();
const isMap=r=>/futsal\s*x\s*3/i.test(r?.stadium?.name||'')&&/bazinga/i.test(r?.stadium?.name||'')&&/haxmaps/i.test(r?.stadium?.name||'')&&r?.rosterSize?.red===3&&r?.rosterSize?.blue===3&&r?.stadium?.width===620&&r?.stadium?.height===270;
function features(s){
 const p=(s.players||[]).map(v=>({team:normTeam(v.team),x:+v.x,y:+v.y})).filter(v=>(v.team==='red'||v.team==='blue')&&Number.isFinite(v.x)&&Number.isFinite(v.y));
 const red=p.filter(v=>v.team==='red').sort((a,b)=>a.x-b.x||a.y-b.y),blue=p.filter(v=>v.team==='blue').sort((a,b)=>a.x-b.x||a.y-b.y);
 if(red.length!==3||blue.length!==3||!Array.isArray(s.ball))return null;
 const team=normTeam(s.carrierTeam),ball=s.ball;
 return [cl(+ball[0]/620,-1,1),cl(+ball[1]/270,-1,1),...red.concat(blue).flatMap(v=>[cl(v.x/620,-1,1),cl(v.y/270,-1,1)]),team?0:1,team==='red'?1:0,team==='blue'?1:0,cl(+s.pressure||0,0,3)/3,cl(+s.support||0,0,3)/3,s.overload?1:0,cl(+s.width||0,0,550)/550];
}
function label(a,b){
 const team=normTeam(a.carrierTeam),next=normTeam(b.carrierTeam);
 if(!team||!next)return null;if(next!==team)return 'turnover';
 const dx=+b.ball[0]-+a.ball[0],dy=+b.ball[1]-+a.ball[1];
 if(Math.abs(+b.ball[0])>=545)return 'threat_zone';
 if((+a.pressure||0)>=2&&(+b.pressure||0)<(+a.pressure||0))return 'escape_pressure';
 if(Math.abs(dy)>=80)return 'switch_play';if(Math.abs(dx)>=24)return 'progression';
 return 'retain_possession';
}
function randMatrix(n,m){const s=Math.sqrt(2/(n+m));return Array.from({length:n},()=>Array.from({length:m},()=>rnd(-s,s)))}
function dense(x,w,b,act=Math.tanh){return w[0].map((_,j)=>{let z=b[j];for(let i=0;i<x.length;i++)z+=x[i]*w[i][j];return act?act(z):z})}
function softmax(z){const m=Math.max(...z),e=z.map(v=>Math.exp(v-m)),sum=e.reduce((a,b)=>a+b,0);return e.map(v=>v/sum)}
const init=()=>({version:'jojo-hbr2-mlp-v1',inputSize:21,classes:LABELS,layers:[32,16,6],w:[randMatrix(21,32),randMatrix(32,16),randMatrix(16,6)],b:[Array(32).fill(0),Array(16).fill(0),Array(6).fill(0)]});
function forward(m,x){const a=dense(x,m.w[0],m.b[0]),b=dense(a,m.w[1],m.b[1]),p=softmax(dense(b,m.w[2],m.b[2],null));return{a,b,p}}
function predict(m,x){const p=forward(m,x).p;return{label:LABELS[p.indexOf(Math.max(...p))],confidence:Math.max(...p),p}}
function train(examples,epochs=40){
 if(examples.length<100)throw new Error('Precisa de pelo menos 100 transições válidas.');
 const matches=[...new Set(examples.map(e=>e.matchKey).filter(Boolean))].sort();
 if(matches.length<2)throw new Error('O treino tático exige pelo menos duas partidas independentes para separar validação sem vazamento.');
 const validationMatches=new Set(matches.filter(key=>stableHash(key)%5===0));
 if(!validationMatches.size)validationMatches.add(matches.at(-1));
 if(validationMatches.size===matches.length)validationMatches.delete(matches[0]);
 const tr=examples.filter(e=>!validationMatches.has(e.matchKey)),va=examples.filter(e=>validationMatches.has(e.matchKey));
 if(tr.length<50||va.length<10)throw new Error('A divisão por partida inteira não deixou amostras suficientes em treino e validação.');
 const m=init(),lr=.002;
 const history=[];let best=Infinity,bestW=null,bestB=null;
 for(let ep=0;ep<epochs;ep++){
  for(const e of tr.sort(()=>Math.random()-.5)){
   const f=forward(m,e.x),d3=f.p.slice();d3[e.y]-=1;
   const g2=Array(16).fill(0);for(let i=0;i<16;i++)for(let j=0;j<6;j++){m.w[2][i][j]-=lr*f.b[i]*d3[j];g2[i]+=m.w[2][i][j]*d3[j]}
   const d2=g2.map((v,i)=>v*(1-f.b[i]*f.b[i])),g1=Array(32).fill(0);
   for(let i=0;i<32;i++)for(let j=0;j<16;j++){m.w[1][i][j]-=lr*f.a[i]*d2[j];g1[i]+=m.w[1][i][j]*d2[j]}
   const d1=g1.map((v,i)=>v*(1-f.a[i]*f.a[i]));
   for(let i=0;i<21;i++)for(let j=0;j<32;j++)m.w[0][i][j]-=lr*e.x[i]*d1[j];
   for(let j=0;j<32;j++)m.b[0][j]-=lr*d1[j];for(let j=0;j<16;j++)m.b[1][j]-=lr*d2[j];for(let j=0;j<6;j++)m.b[2][j]-=lr*d3[j];
  }
  let loss=0,correct=0;for(const e of va){const p=forward(m,e.x).p;loss-=Math.log(Math.max(1e-8,p[e.y]));if(p.indexOf(Math.max(...p))===e.y)correct++}
  const metrics={epoch:ep+1,validationLoss:loss/va.length,validationAccuracy:correct/va.length};history.push(metrics);
  if(metrics.validationLoss<best){best=metrics.validationLoss;bestW=structuredClone(m.w);bestB=structuredClone(m.b)}
 }
 m.w=bestW;m.b=bestB;m.trainedAt=new Date().toISOString();m.training={examples:examples.length,trainExamples:tr.length,validationExamples:va.length,distinctMatches:matches.length,trainingMatches:matches.length-validationMatches.size,validationMatches:validationMatches.size,split:'whole_match_holdout',epochs,validationLoss:best,validationAccuracy:history.at(-1).validationAccuracy,labels:'weak labels from observed future ball/possession transitions'};m.history=history;return m;
}
function scenario(cat,base,adapted){
 let pts;
 if(adapted&&base){const atk=base.players.filter(p=>normTeam(p.team)==='blue'),def=base.players.filter(p=>normTeam(p.team)==='red');if(atk.length===3&&def.length===3){const mirror=+base.ball[0]>0?-1:1,flip=Math.random()<.5?-1:1;const move=p=>({x:cl(+p.x*mirror+rnd(-45,45),-500,500),y:cl(+p.y*flip+rnd(-35,35),-215,215),vx:0,vy:0});pts=[...atk.map(move),...def.map(move)]}}
 if(!pts){const flip=Math.random()<.5?-1:1;pts=cat.points.map(([x,y])=>({x:cl(x+rnd(-45,45),-500,500),y:cl(y*flip+rnd(-34,34),-215,215),vx:0,vy:0}))}
 const a=pts.slice(0,3),d=[{x:505,y:0,vx:0,vy:0},pts[3],pts[4]],b={x:cl(a[0].x+21,-530,530),y:a[0].y,vx:0,vy:0};
 const s={a,d,b,own:0,ang:0},ps=[...a.map(p=>({...p,team:'blue'})),...d.map(p=>({...p,team:'red'}))];
 const x=features({ball:[b.x,b.y],players:ps,carrierTeam:'blue',pressure:cat[0]==='press_escape'||cat[0]==='two_v_one'?2:1,support:1,overload:cat[0]==='two_v_one',width:cat[0]==='switch_play'?180:90});
 return {s,x};
}
async function main(){
 const args=new Map();for(let i=2;i<process.argv.length;i++)if(process.argv[i].startsWith('--'))args.set(process.argv[i].slice(2),process.argv[++i]);
 const input=args.get('input')||'/var/lib/jojo-hbr2-agent/replay-features.jsonl',out=args.get('output')||'/var/lib/jojo-hbr2-agent/neural',count=Math.max(1,Math.min(1000,+(args.get('count')||100)));
 const rows=(await fs.readFile(input,'utf8')).split(/\r?\n/).filter(Boolean).map(JSON.parse),examples=[],rejected=[];
 for(const r of rows){if(!isMap(r)){rejected.push({id:r.sourceReplayId,matchIndex:r.matchIndex});continue}const a=r.stateSamples||[];for(let i=0;i+5<a.length;i++){const x=features(a[i]),l=label(a[i],a[i+5]);if(x&&l)examples.push({x,y:LABELS.indexOf(l),matchKey:String(r.sourceReplayId||'unknown')+':'+String(r.matchIndex??0)})}}
 const acceptedRows=rows.filter(isMap);
 const technical=trainTechnicalLearning(acceptedRows);
 const model=train(examples),pool=acceptedRows.flatMap(r=>r.stateSamples||[]);
 const measuredFamilies=Object.entries(technical.techniqueLibrary).filter(([,v])=>v.attempts>=30&&v.goodRate!==null);
 const weakestFamily=measuredFamilies.sort((a,b)=>a[1].goodRate-b[1].goodRate)[0]?.[0]||'shot:first_touch_vs_controlled';
 const technicalHomework={version:technical.report.version,targetAccuracy:0.80,targetBalancedAccuracy:0.80,status:technical.report.status,readiness:technical.report.readiness,achieved80:technical.report.achieved80,validationAccuracy:technical.report.validation.accuracy,validationBalancedAccuracy:technical.report.validation.balancedAccuracy,distinctMatches:technical.report.distinctMatches,focusFamily:weakestFamily,selectionPolicy:measuredFamilies.length?'prioritize the lowest-confidence/lowest-good-rate measured family while retaining exploration':'explore first-touch versus controlled execution; no family has enough attempts for a reliable ranking'};
 const distribution=[];let left=count;for(let i=0;i<CATS.length;i++){const n=i===5?left:Math.floor(count*CATS[i][2]/100);for(let j=0;j<n;j++)distribution.push(CATS[i]);left-=n}
 while(distribution.length<count)distribution.push(CATS[distribution.length%6]);distribution.sort(()=>Math.random()-.5);
 const adapted=new Set(Array.from({length:count},(_,i)=>i).sort(()=>Math.random()-.5).slice(0,Math.floor(count*.15)));
 const scenarios=distribution.map((cat,i)=>{const source=adapted.has(i)?pool[Math.random()*pool.length|0]:null;let best=null;for(let k=0;k<30;k++){const candidate=scenario(cat,source,!!source),prediction=predict(model,candidate.x);if(!best||prediction.p[LABELS.indexOf(cat[3])]>best.score){best={...candidate,score:prediction.p[LABELS.indexOf(cat[3])],prediction}}}return{id:(Math.random().toString(16).slice(2)+i).slice(0,16),name:cat[1],category:cat[0],field:'BAZINGA.hbs',sourceMode:adapted.has(i)&&source?'replay_inspired_adapted':'original_synthetic',maxPlannedMoves:3,modelPrediction:{label:best.prediction.label,confidence:best.prediction.confidence,targetProbability:best.score},technicalHomework:{...technicalHomework,rotation:i%4===0?'first_touch':i%4===1?'after_control':i%4===2?'body_rotation':'contact_zone'},s:best.s}});
 await fs.mkdir(out,{recursive:true,mode:0o750});
 await fs.writeFile(path.join(out,'model.json'),JSON.stringify(model));
 await fs.writeFile(path.join(out,'technical-model.json'),JSON.stringify(technical.model));
 await fs.writeFile(path.join(out,'technique-report.json'),JSON.stringify(technical.report,null,2));
 await fs.writeFile(path.join(out,'technique-library.json'),JSON.stringify(technical.techniqueLibrary,null,2));
 await fs.writeFile(path.join(out,'training-report.json'),JSON.stringify({schemaVersion:2,acceptedRecords:rows.length-rejected.length,rejectedMatches:rejected,training:model.training,technicalLearning:technical.report,technicalHomework},null,2));
 const scenarioArtifact={schemaVersion:2,status:'trained',field:'BAZINGA.hbs',modelVersion:model.version,technicalModelVersion:technical.report.version,generatedAt:new Date().toISOString(),scenarioCount:scenarios.length,provenance:{originalSynthetic:scenarios.filter(s=>s.sourceMode==='original_synthetic').length,replayInspiredAdapted:scenarios.filter(s=>s.sourceMode==='replay_inspired_adapted').length},technicalHomework,scenarios};
 await fs.writeFile(path.join(out,'challenge-scenarios.json'),JSON.stringify(scenarioArtifact,null,2));
 await fs.writeFile(path.join(out,'challenge-seeds.jsonl'),scenarios.map(s=>JSON.stringify({id:s.id,category:s.category,sourceMode:s.sourceMode,field:s.field,technicalHomework:s.technicalHomework,modelPrediction:s.modelPrediction,s:s.s})).join('\\n')+'\\n');
 let publication={status:'pending_credentials',message:'Treino e artefatos locais concluídos; GitHub não foi atualizado porque HBR2_GITHUB_TOKEN não está configurado.'};
 if(process.env.HBR2_GITHUB_TOKEN||process.env.GH_TOKEN||process.env.GITHUB_TOKEN){publication=await publishNeuralArtifacts(out);}
 console.log(JSON.stringify({ok:true,examples:examples.length,metrics:model.training,technicalLearning:technical.report,scenarios:scenarios.length,rejected:rejected.length,publication,output:out},null,2));
}
main().catch(e=>{console.error(e.stack||e);process.exitCode=1});
