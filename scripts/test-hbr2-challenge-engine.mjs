import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {
  HBR2_CHALLENGE_ENGINE_VERSION,
  validateState,
  simulateBazingaOrder,
  findGoalPath,
  replayScenarioSolution,
  validateScenarioArtifact
} from '../worker/hbr2-challenge-engine.mjs';

const state={
  a:[
    {x:500,y:0,vx:0,vy:0},
    {x:100,y:-120,vx:0,vy:0},
    {x:100,y:120,vx:0,vy:0}
  ],
  d:[
    {x:505,y:65,vx:0,vy:0},
    {x:250,y:-180,vx:0,vy:0},
    {x:250,y:180,vx:0,vy:0}
  ],
  b:{x:521.25,y:0,vx:0,vy:0},
  own:0,
  ang:0
};
assert.ok(HBR2_CHALLENGE_ENGINE_VERSION.includes('bazinga'));
assert.equal(validateState(state),true);
assert.equal(validateState({...state,a:state.a.slice(0,2)}),false);

const shot=simulateBazingaOrder(state,{
  mv:[null,null,null],
  k:{i:0,t:'chute',x:550,y:0}
},{defenders:false});
assert.equal(shot.ev.end,'gol','o motor copiado deve reconhecer a bola entrando no gol');
assert.equal(shot.ev.kicks.filter(k=>k.kind==='chute').length,1);

const guarded=simulateBazingaOrder(state,{
  mv:[null,null,null],
  k:{i:0,t:'chute',x:550,y:0}
},{defenders:true});
assert.ok(Array.isArray(guarded.F));
assert.ok(guarded.s.d.length===3,'o modo de validação mantém goleiro e defensores');

const noSolutionArtifact={scenarioCount:5,scenarios:[]};
assert.equal(validateScenarioArtifact(noSolutionArtifact),false);

const map=JSON.parse(await fs.readFile(new URL('../BAZINGA.hbs',import.meta.url),'utf8'));
assert.equal(map.width,620);
assert.equal(map.height,270);
assert.equal(map.name,'Futsal x3  by Bazinga from HaxMaps');

const probe=findGoalPath(state,{budgetMs:100,seed:'ci-smoke-probe'});
assert.ok(probe,'o solver deve encontrar uma sequência de gol no cenário controlado dentro de 100ms');
assert.equal(probe.actions.filter(a=>a.type==='shoot').length,1);
assert.equal(probe.proof.goalConfirmed,true);
assert.equal(probe.proof.defendersActive,true);
assert.equal(probe.proof.replayed,true);
assert.equal(replayScenarioSolution({s:state,solution:{orders:probe.orders}}).ok,true);
console.log(JSON.stringify({
  ok:true,
  engine:HBR2_CHALLENGE_ENGINE_VERSION,
  validatedMap:'BAZINGA.hbs 620x270',
  directGoalPhysics:shot.ev.end,
  activeDefenseRetained:guarded.s.d.length===3,
  solverSmoke:probe?'found_goal':'no_candidate_within_100ms'
},null,2));
