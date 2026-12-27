import test from "node:test";
import assert from "node:assert/strict";
import { createSixPlayerThorController } from "../worker/bif-policy.mjs";

const roster=Array.from({length:6},(_,i)=>({id:"p"+i,team:i<3?"red":"blue",role:"field"}));
const objectives={red:"attack",blue:"defend"};
test("fails closed when no real THOR policy is supplied",()=>{
  assert.throws(()=>createSixPlayerThorController({}),/thor_policy_unavailable/);
});
test("requests one autonomous decision for every roster member",async()=>{
  const seen=[];
  const controller=createSixPlayerThorController({decidePlayer:async input=>{
    seen.push(input.player.id);
    return {autonomous:true,policyVersion:"v14",decision:{moveTo:{x:input.player.id,y:0}}};
  }});
  const result=await controller.decide({state:{},roster,teamObjectives:objectives});
  assert.equal(result.playerCount,6);
  assert.deepEqual(seen,roster.map(player=>player.id));
  assert.ok(result.decisions.every(row=>row.policySource==="thor"&&row.autonomous));
});
test("rejects incomplete rosters and scripted decisions",async()=>{
  const controller=createSixPlayerThorController({decidePlayer:async()=>({autonomous:false,decision:{}})});
  await assert.rejects(()=>controller.decide({state:{},roster:roster.slice(0,5),teamObjectives:objectives}),/six_roster/);
  await assert.rejects(()=>controller.decide({state:{},roster,teamObjectives:objectives}),/non_autonomous/);
});
