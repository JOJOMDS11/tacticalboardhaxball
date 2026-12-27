import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

const ID = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,95}$/;
const CHOICES = new Set(["A", "B", "both_good", "both_bad", "equivalent"]);
const PURPOSES = new Set(["train", "evaluation"]);

function safeId(value, label) {
  const id = String(value || "");
  if (!ID.test(id) || id === "." || id === "..") throw Object.assign(new Error("invalid_" + label), { status: 400 });
  return id;
}
function json(value) { return JSON.stringify(value) + "\n"; }

async function ensurePrivateDir(dir) {
  await fs.mkdir(dir, { recursive: true, mode: 0o700 });
  await fs.chmod(dir, 0o700);
  const stat = await fs.lstat(dir);
  if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("unsafe_store_directory");
}

async function atomicCreateOnly(destination, content) {
  const dir = path.dirname(destination);
  await ensurePrivateDir(dir);
  const temp = path.join(dir, ".pending-" + randomUUID());
  let handle;
  try {
    handle = await fs.open(temp, "wx", 0o600);
    await handle.writeFile(content, "utf8");
    await handle.sync();
    await handle.close();
    handle = null;
    await fs.link(temp, destination);
    await fs.unlink(temp);
    const directory = await fs.open(dir, "r");
    try { await directory.sync(); } finally { await directory.close(); }
    return true;
  } catch (error) {
    if (handle) await handle.close().catch(() => {});
    await fs.unlink(temp).catch(() => {});
    if (error.code === "EEXIST") return false;
    throw error;
  }
}

export function createBifStore(rootDirectory) {
  const root = path.resolve(rootDirectory);
  const candidatesDir = path.join(root, "candidates");
  const votesDir = path.join(root, "votes");
  const modelsDir = path.join(root, "preference-candidates");
  const syncDir = path.join(root, "sync-markers");
  const daysDir = path.join(root, "days");

  async function init() {
    await ensurePrivateDir(root);
    await Promise.all([ensurePrivateDir(candidatesDir), ensurePrivateDir(votesDir), ensurePrivateDir(modelsDir), ensurePrivateDir(syncDir), ensurePrivateDir(daysDir)]);
  }

  async function readJson(file) {
    try {
      const stat = await fs.lstat(file);
      if (!stat.isFile() || stat.isSymbolicLink() || stat.size > 8 * 1024 * 1024) return null;
      return JSON.parse(await fs.readFile(file, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") return null;
      throw error;
    }
  }

  async function putCandidate(candidate) {
    const id = safeId(candidate?.id, "candidate_id");
    const date = String(candidate?.date || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw Object.assign(new Error("invalid_candidate_date"), { status: 400 });
    const record = { ...candidate, schemaVersion: 1, id, createdAt: candidate.createdAt || new Date().toISOString() };
    const created = await atomicCreateOnly(path.join(candidatesDir, date + "--" + id + ".json"), json(record));
    return { created, record };
  }

  async function getDailyCandidates(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date))) throw Object.assign(new Error("invalid_date"), { status: 400 });
    const dailySet = await readJson(path.join(daysDir, String(date) + ".json"));
    if (dailySet) return Array.isArray(dailySet.scenarios) ? dailySet.scenarios : [];
    let names = [];
    try { names = await fs.readdir(candidatesDir); } catch (error) { if (error.code !== "ENOENT") throw error; }
    const matching = names.filter(name => name.startsWith(date + "--") && name.endsWith(".json")).sort();
    const rows = [];
    for (const name of matching.slice(0, 20)) {
      const row = await readJson(path.join(candidatesDir, name));
      if (row) rows.push(row);
    }
    return rows;
  }

  async function putDailySet(date, scenarios) {
    if (!/^\\d{4}-\\d{2}-\\d{2}$/.test(String(date)) || !Array.isArray(scenarios) || scenarios.length !== 5) throw Object.assign(new Error("invalid_daily_set"), { status: 400 });
    const ids = new Set();
    const categoryCounts = { passing:0, off_ball:0, defense:0 };
    const purposeCounts = { train:0, evaluation:0 };
    for (const scenario of scenarios) {
      safeId(scenario?.id, "scenario_id");
      if (ids.has(scenario.id) || scenario.date !== date || !PURPOSES.has(scenario.purpose)) throw Object.assign(new Error("invalid_daily_set_scenario"), { status: 400 });
      ids.add(scenario.id);
      if (!(scenario.category in categoryCounts) || !(scenario.purpose in purposeCounts)) throw Object.assign(new Error("invalid_daily_set_quota"), { status:400 });
      categoryCounts[scenario.category]++;
      purposeCounts[scenario.purpose]++;
    }
    if (categoryCounts.passing!==3 || categoryCounts.off_ball!==1 || categoryCounts.defense!==1 || purposeCounts.evaluation!==1 || purposeCounts.train!==4) throw Object.assign(new Error("invalid_daily_set_quota"), { status:400 });
    const record = { schemaVersion:1, date, createdAt:new Date().toISOString(), scenarios };
    const created = await atomicCreateOnly(path.join(daysDir, date + ".json"), json(record));
    return { created, record };
  }

  async function confirmVote(input) {
    const scenarioId = safeId(input?.scenarioId, "scenario_id");
    const evaluatorId = safeId(input?.evaluatorId || "owner", "evaluator_id");
    if (!CHOICES.has(input?.choice)) throw Object.assign(new Error("invalid_choice"), { status: 400 });
    if (!PURPOSES.has(input?.purpose)) throw Object.assign(new Error("invalid_purpose"), { status: 400 });
    if (input?.confirmed !== true) throw Object.assign(new Error("vote_not_confirmed"), { status: 400 });
    let scenario = null;
    const dailyFiles = await fs.readdir(daysDir).catch(() => []);
    for (const name of dailyFiles.filter(name => name.endsWith(".json")).sort()) {
      const daily = await readJson(path.join(daysDir, name));
      const found = daily?.scenarios?.find(item => item?.id === scenarioId);
      if (found) { scenario = found; break; }
    }
    if (!scenario) {
      const candidateFiles = await fs.readdir(candidatesDir).catch(() => []);
      for (const name of candidateFiles.filter(name => name.endsWith(".json"))) {
        const candidate = await readJson(path.join(candidatesDir, name));
        if (candidate?.id === scenarioId) { scenario = candidate; break; }
      }
    }
    if (!scenario) throw Object.assign(new Error("scenario_not_found"), { status: 404 });
    if (scenario.purpose && scenario.purpose !== input.purpose) throw Object.assign(new Error("purpose_mismatch"), { status: 409 });
    const featureDelta = input.featureDelta && typeof input.featureDelta === "object" && !Array.isArray(input.featureDelta)
      ? Object.fromEntries(Object.entries(input.featureDelta).filter(([key, value]) =>
          /^[a-zA-Z0-9_.-]{1,80}$/.test(key) && Number.isFinite(Number(value))).slice(0, 128)
          .map(([key, value]) => [key, Math.max(-1e6, Math.min(1e6, Number(value)))]))
      : {};
    const vote = {
      schemaVersion: 1, voteId: randomUUID(), scenarioId, evaluatorId,
      purpose: input.purpose, choice: input.choice, confirmed: true, status: "confirmed",
      featureDelta, failPoint: typeof input.failPoint === "string" ? input.failPoint.slice(0, 240) : null,
      scenarioFingerprint: String(scenario.fingerprint || "").slice(0, 160),
      engineVersion: String(scenario.engineVersion || "").slice(0, 160),
      modelVersion: String(scenario.modelVersion || "").slice(0, 160),
      confirmedAt: new Date().toISOString()
    };
    const file = path.join(votesDir, scenarioId + "--" + evaluatorId + ".json");
    const created = await atomicCreateOnly(file, json(vote));
    if (!created) throw Object.assign(new Error("vote_already_confirmed"), { status: 409 });
    return vote;
  }

  async function listVotes() {
    const names = await fs.readdir(votesDir).catch(() => []);
    const rows = [];
    for (const name of names.filter(name => name.endsWith(".json")).sort()) {
      const row = await readJson(path.join(votesDir, name));
      if (row) rows.push(row);
    }
    return rows;
  }

  async function listUnsyncedVotes() {
    const [votes, markers] = await Promise.all([listVotes(), fs.readdir(syncDir).catch(() => [])]);
    const synced = new Set(markers.filter(name => name.endsWith(".json")).map(name => name.slice(0, -5)));
    return votes.filter(vote => !synced.has(vote.voteId));
  }

  async function markVoteSynced(voteId, metadata) {
    const id = safeId(voteId, "vote_id");
    return atomicCreateOnly(path.join(syncDir, id + ".json"), json({ voteId:id, syncedAt:new Date().toISOString(), ...metadata }));
  }

  async function putPreferenceCandidate(candidate) {
    const id = safeId(candidate?.modelId, "model_id");
    const record = { ...candidate, approved: false, status: "candidate" };
    const created = await atomicCreateOnly(path.join(modelsDir, id + ".json"), json(record));
    return { created, record };
  }

  async function summary(date) {
    const [candidates, votes] = await Promise.all([getDailyCandidates(date), listVotes()]);
    const voted = new Set(votes.map(vote => vote.scenarioId));
    return {
      date, candidateCount: candidates.length,
      confirmedCount: candidates.filter(candidate => voted.has(candidate.id)).length,
      pendingCount: candidates.filter(candidate => !voted.has(candidate.id)).length,
      votes: votes.filter(vote => vote.confirmedAt?.startsWith(date)).length
    };
  }

  return { init, putCandidate, putDailySet, getDailyCandidates, confirmVote, listVotes, listUnsyncedVotes, markVoteSynced, putPreferenceCandidate, summary };
}
