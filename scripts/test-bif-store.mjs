import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import fs from "node:fs/promises";
import { createBifStore } from "../server/bif-store.js";

async function fixture(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bif-store-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const store = createBifStore(dir); await store.init();
  await store.putCandidate({ id:"scenario-1", date:"2026-12-27", purpose:"train", fingerprint:"fp1", state:{x:1}, commands:[] });
  return { store, dir };
}

test("stores confirmed votes append-only and blocks duplicate evaluator vote", async t => {
  const { store } = await fixture(t);
  const input = { scenarioId:"scenario-1", evaluatorId:"owner", purpose:"train", choice:"A", confirmed:true, featureDelta:{progress:0.8} };
  const first = await store.confirmVote(input);
  assert.equal(first.status, "confirmed");
  await assert.rejects(() => store.confirmVote(input), /vote_already_confirmed/);
  assert.equal((await store.listVotes()).length, 1);
});

test("rejects unconfirmed votes and path traversal", async t => {
  const { store } = await fixture(t);
  await assert.rejects(() => store.confirmVote({scenarioId:"../x",choice:"A",purpose:"train",confirmed:true}), /invalid_scenario_id/);
  await assert.rejects(() => store.confirmVote({scenarioId:"scenario-1",choice:"A",purpose:"train",confirmed:false}), /vote_not_confirmed/);
});

test("candidate creation is create-only", async t => {
  const { store } = await fixture(t);
  assert.equal((await store.putCandidate({id:"scenario-2",date:"2026-12-27"})).created,true);
  assert.equal((await store.putCandidate({id:"scenario-2",date:"2026-12-27"})).created,false);
});

test("publishes a complete 3/1/1 daily set atomically and accepts its vote", async t => {
  const { store } = await fixture(t);
  const date="2026-12-28";
  const scenarios=[
    {id:"pass-1",date,category:"passing",purpose:"evaluation"},
    {id:"pass-2",date,category:"passing",purpose:"train"},
    {id:"pass-3",date,category:"passing",purpose:"train"},
    {id:"off-1",date,category:"off_ball",purpose:"train"},
    {id:"def-1",date,category:"defense",purpose:"train"}
  ];
  const first=await store.putDailySet(date,scenarios);
  assert.equal(first.created,true);
  assert.equal((await store.getDailyCandidates(date)).length,5);
  const second=await store.putDailySet(date,scenarios);
  assert.equal(second.created,false);
  const vote=await store.confirmVote({scenarioId:"pass-1",evaluatorId:"owner",purpose:"evaluation",choice:"A",confirmed:true});
  assert.equal(vote.status,"confirmed");
});
