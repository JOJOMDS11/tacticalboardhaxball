import test from "node:test";
import assert from "node:assert/strict";
import { validateBifCandidate, selectDailyBifurcations } from "../worker/bif-generator.mjs";

function candidate(id,category,uncertainty=1) {
  const initialState={ball:{x:0,y:0},players:[1,2,3,4,5,6]};
  const decisions=Array.from({length:6},(_,i)=>({playerId:"p"+i,team:i<3?"red":"blue",autonomous:true,policySource:"thor",decision:{x:i,y:0}}));
  const b=structuredClone(decisions); b[2].decision={x:99,y:0};
  return {id,category,uncertainty,autonomous:true,policySource:"thor",engineVersion:"engine",modelVersion:"thor",seed:"seed-"+id,
    initialState,fork:{playerId:"p2"},repetitions:100,frames:480,terminationReason:"timeout",branches:{A:{initialState,seed:"seed-"+id,engineVersion:"engine",modelVersion:"thor",decisions},
    B:{initialState,seed:"seed-"+id,engineVersion:"engine",modelVersion:"thor",decisions:b}}};
}
test("requires six autonomous THOR decisions and exactly one changed player",()=>{
  const row=candidate("a","passing");
  assert.equal(validateBifCandidate(row).ok,true);
  row.branches.B.decisions[3].decision.x=22;
  assert.ok(validateBifCandidate(row).errors.includes("exactly_one_player_decision_must_differ"));
});
test("does not publish when 3/1/1 quota is unavailable",()=>{
  const result=selectDailyBifurcations([candidate("p1","passing"),candidate("o1","off_ball"),candidate("d1","defense")]);
  assert.equal(result.published,false);
});
test("selects exactly five, one random evaluation and four uncertainty training votes",()=>{
  const rows=[candidate("p1","passing",1),candidate("p2","passing",2),candidate("p3","passing",3),
    candidate("p4","passing",4),candidate("o1","off_ball",5),candidate("o2","off_ball",2),candidate("d1","defense",4)];
  const result=selectDailyBifurcations(rows,{random:()=>0});
  assert.equal(result.published,true);
  assert.equal(result.scenarios.length,5);
  assert.equal(result.scenarios.filter(row=>row.purpose==="evaluation").length,1);
  assert.equal(result.scenarios.filter(row=>row.purpose==="train").length,4);
  assert.deepEqual(result.quota,{passing:3,off_ball:1,defense:1});
});
