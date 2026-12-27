import test from "node:test";
import assert from "node:assert/strict";
import { simulateBifCandidate } from "../worker/bif-simulator.mjs";
import { validateBifCandidate } from "../worker/bif-generator.mjs";

const roster=Array.from({length:6},(_,i)=>({id:"p"+i,team:i<3?"red":"blue",role:"field"}));
const teamObjectives={red:"attack",blue:"defend"};
const initialState={
  a:[{x:-120,y:0,vx:0,vy:0},{x:-250,y:70,vx:0,vy:0},{x:-300,y:-70,vx:0,vy:0}],
  d:[{x:350,y:100,vx:0,vy:0},{x:400,y:-100,vx:0,vy:0},{x:450,y:0,vx:0,vy:0}],
  b:{x:-98.75,y:0,vx:0,vy:0},own:0,ang:0
};
const controller={async decide(){
  return {decisions:roster.map((player,index)=>({playerId:player.id,team:player.team,playerIndex:index%3,
    autonomous:true,policySource:"thor",policyVersion:"test-model",decision:{moveTo:player.team==="red"?initialState.a[index].x===undefined?{x:0,y:0}:{x:initialState.a[index].x,y:initialState.a[index].y}:{x:initialState.d[index-3].x,y:initialState.d[index-3].y}}}))};
}};
const alternatives={
  A:{autonomous:true,policySource:"thor",policyVersion:"test-model",decision:{moveTo:{x:-80,y:20}}},
  B:{autonomous:true,policySource:"thor",policyVersion:"test-model",decision:{moveTo:{x:-60,y:-20}}}
};
test("runs paired 30-repetition A/B self-play and keeps most-frequent representative only",async()=>{
  const candidate=await simulateBifCandidate({controller,initialState,roster,teamObjectives,category:"passing",
    playerId:"p0",alternatives,uncertainty:0.75,engineVersion:"bazinga-inline-physics-v16-variable-build-up-1to3-passes-1to5-moves",seed:"fixed-pair",repetitions:30,maxFrames:3});
  assert.equal(validateBifCandidate(candidate).ok,true);
  assert.equal(candidate.repetitions,30);
  assert.equal(candidate.branches.A.runs.length,30);
  assert.equal(candidate.branches.B.runs.length,30);
  assert.equal(candidate.branches.A.representative.frames.length,3);
  assert.equal(candidate.branches.A.runs[0].outcome,"timeout");
  assert.equal("frames" in candidate.branches.A.runs[0],false);
  const changed=candidate.branches.A.decisions.filter((row,index)=>JSON.stringify(row.decision)!==JSON.stringify(candidate.branches.B.decisions[index].decision));
  assert.equal(changed.length,1);
  assert.equal(changed[0].playerId,"p0");
});
test("rejects less than 30 repetitions and non-THOR alternatives",async()=>{
  await assert.rejects(()=>simulateBifCandidate({controller,initialState,roster,teamObjectives,category:"passing",playerId:"p0",alternatives,uncertainty:1,engineVersion:"bazinga-inline-physics-v16-variable-build-up-1to3-passes-1to5-moves",repetitions:29}),/repetitions_must/);
  await assert.rejects(()=>simulateBifCandidate({controller,initialState,roster,teamObjectives,category:"passing",playerId:"p0",
    alternatives:{A:{autonomous:true,policySource:"script",decision:{moveTo:{x:0,y:0}}},B:alternatives.B},uncertainty:1,engineVersion:"bazinga-inline-physics-v16-variable-build-up-1to3-passes-1to5-moves"}),/thor_generated/);
});
