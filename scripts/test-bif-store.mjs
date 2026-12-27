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
