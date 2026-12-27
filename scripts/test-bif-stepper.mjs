import test from "node:test";
import assert from "node:assert/strict";
import { simulateBazingaOrder } from "../worker/hbr2-challenge-engine.mjs";
import { createBifRuntime, stepBifFrame } from "../worker/bif-stepper.mjs";

test("one-frame red possession and movement matches the immutable reference simulator",()=>{
  const initial={
    a:[{x:-120,y:-30,vx:0,vy:0},{x:-250,y:90,vx:0,vy:0},{x:-300,y:-100,vx:0,vy:0}],
    d:[{x:500,y:200,vx:0,vy:0},{x:480,y:-200,vx:0,vy:0},{x:550,y:150,vx:0,vy:0}],
    b:{x:-100,y:-30,vx:0,vy:0},own:0,ang:0
  };
  const order={mv:[{x:-70,y:10},{x:-180,y:60},null]};
  const reference=simulateBazingaOrder(initial,order,{defenders:false}).F[0];
  const decisions=[
    {team:"red",playerIndex:0,autonomous:true,policySource:"thor",decision:{moveTo:order.mv[0]}},
    {team:"red",playerIndex:1,autonomous:true,policySource:"thor",decision:{moveTo:order.mv[1]}},
    {team:"red",playerIndex:2,autonomous:true,policySource:"thor",decision:{}},
    {team:"blue",playerIndex:0,autonomous:true,policySource:"thor",decision:{}},
    {team:"blue",playerIndex:1,autonomous:true,policySource:"thor",decision:{}},
    {team:"blue",playerIndex:2,autonomous:true,policySource:"thor",decision:{}}
  ];
  const result=stepBifFrame(initial,decisions,createBifRuntime(initial));
  const actual=result.frame;
  for(let i=0;i<3;i++)for(let axis=0;axis<2;axis++)assert.ok(Math.abs(actual.a[i][axis]-reference.a[i][axis])<1e-9);
  for(let axis=0;axis<2;axis++)assert.ok(Math.abs(actual.b[axis]-reference.b[axis])<1e-9);
  assert.ok(Math.abs(actual.v-reference.v)<1e-9);
});

test("requires six unique autonomous red/blue decisions",()=>{
  const initial={a:[{x:0,y:0,vx:0,vy:0},{x:-100,y:0,vx:0,vy:0},{x:-200,y:0,vx:0,vy:0}],
    d:[{x:100,y:0,vx:0,vy:0},{x:200,y:0,vx:0,vy:0},{x:300,y:0,vx:0,vy:0}],b:{x:20,y:0,vx:0,vy:0},own:0,ang:0};
  assert.throws(()=>stepBifFrame(initial,[]),/six_autonomous/);
});

test("branch runner enforces the eight-second maximum",()=>{
  const initial={a:[{x:0,y:0,vx:0,vy:0},{x:-100,y:0,vx:0,vy:0},{x:-200,y:0,vx:0,vy:0}],
    d:[{x:100,y:0,vx:0,vy:0},{x:200,y:0,vx:0,vy:0},{x:300,y:0,vx:0,vy:0}],b:{x:20,y:0,vx:0,vy:0},own:0,ang:0};
  assert.throws(()=>import("../worker/bif-stepper.mjs").then(m=>m.runBifBranch(initial,()=>[],{maxFrames:481})),/branch_frame_limit/);
});
