import test from "node:test";
import assert from "node:assert/strict";
import { generateDailyBifurcationSet } from "../worker/bif-daily-cycle.mjs";
import { BIF_PHYSICS_REFERENCE } from "../worker/bif-stepper.mjs";

const roster=Array.from({length:6},(_,i)=>({id:"p"+i,team:i<3?"red":"blue",role:"field"}));
const teamObjectives={red:"attack",blue:"defend"};
const initialState={
 a:[{x:-120,y:0,vx:0,vy:0},{x:-250,y:70,vx:0,vy:0},{x:-300,y:-70,vx:0,vy:0}],
 d:[{x:350,y:100,vx:0,vy:0},{x:400,y:-100,vx:0,vy:0},{x:450,y:0,vx:0,vy:0}],
 b:{x:-98.75,y:0,vx:0,vy:0},own:0,ang:0
};
const controller={async decide({state}){
 return {decisions:roster.map((player,index)=>({playerId:player.id,team:player.team,playerIndex:index%3,autonomous:true,
  policySource:"thor",policyVersion:"test-model",decision:{moveTo:player.team==="red"?state.a[index]:state.d[index-3]}}))};
}};
const alternatives={
 A:{autonomous:true,policySource:"thor",policyVersion:"test-model",decision:{moveTo:{x:-80,y:20}}},
 B:{autonomous:true,policySource:"thor",policyVersion:"test-model",decision:{moveTo:{x:-60,y:-20}}}
};
test("daily cycle publishes one complete 3/1/1 set after all A/B runs validate",async()=>{
 const inputs=[
  ...Array.from({length:3},(_,i)=>({provenance:"thor_live_policy_state",autonomous:true,policySource:"thor",engineVersion:BIF_PHYSICS_REFERENCE,
    initialState,roster,teamObjectives,category:"passing",playerId:"p0",alternatives,uncertainty:0.8-i*0.1,seed:"pass-"+i})),
  {provenance:"thor_live_policy_state",autonomous:true,policySource:"thor",engineVersion:BIF_PHYSICS_REFERENCE,initialState,roster,teamObjectives,category:"off_ball",playerId:"p1",alternatives,uncertainty:0.7,seed:"off-1"},
  {provenance:"thor_live_policy_state",autonomous:true,policySource:"thor",engineVersion:BIF_PHYSICS_REFERENCE,initialState,roster,teamObjectives,category:"defense",playerId:"p3",alternatives,uncertainty:0.6,seed:"def-1"}
 ];
 let saved=null;
 const result=await generateDailyBifurcationSet({
  stateProvider:async()=>inputs,controller,store:{putDailySet:async(date,scenarios)=>{saved={date,scenarios};return{created:true,record:{date,scenarios}};}},
  date:"2026-12-28",random:()=>0,repetitions:30,maxFrames:2,engineVersion:BIF_PHYSICS_REFERENCE
 });
 assert.equal(result.published,true);
 assert.equal(saved.scenarios.length,5);
 assert.deepEqual(saved.scenarios.reduce((counts,row)=>(counts[row.category]=(counts[row.category]||0)+1,counts),{}),{passing:3,off_ball:1,defense:1});
 assert.equal(saved.scenarios.filter(row=>row.purpose==="evaluation").length,1);
 assert.equal(saved.scenarios.filter(row=>row.purpose==="train").length,4);
});
test("refuses to run against unverified active physics version",async()=>{
 let called=false;
 const result=await generateDailyBifurcationSet({stateProvider:async()=>{called=true;return[];},controller,store:{putDailySet:async()=>({created:true})},
  date:"2026-12-28",engineVersion:"bazinga-inline-physics-v14-deep-start-goal-directed-search"});
 assert.equal(result.published,false);
 assert.equal(result.reason,"physics_version_not_verified_against_active_thor_engine");
 assert.equal(called,false);
});
