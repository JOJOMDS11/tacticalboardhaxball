import http from "node:http";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { createBifStore } from "./bif-store.js";
import { buildBifPreferenceCandidate } from "../worker/bif-preference.mjs";

const HOST = process.env.BIF_HOST || "127.0.0.1";
const PORT = Number(process.env.BIF_PORT || 3410);
const DATA_DIR = process.env.BIF_DATA_DIR || "/var/lib/jojo-hbr2-agent/bifurcacao";
const SECRET = String(process.env.BIF_HMAC_SECRET || "");
const MAX_BODY = 64 * 1024;
const MAX_CLOCK_SKEW = 60_000;
const NONCE_TTL = 120_000;
const nonces = new Map();
const store = createBifStore(DATA_DIR);

function json(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Content-Length": Buffer.byteLength(body) });
  res.end(body);
}
function expectedSignature(method, pathname, timestamp, nonce, body) {
  const bodyHash = createHash("sha256").update(body).digest("hex");
  return createHmac("sha256", SECRET).update([method.toUpperCase(), pathname, timestamp, nonce, bodyHash].join("\n")).digest("hex");
}
function validSignature(req, pathname, body) {
  if (SECRET.length < 32) return false;
  const timestamp = String(req.headers["x-bif-timestamp"] || "");
  const nonce = String(req.headers["x-bif-nonce"] || "");
  const supplied = String(req.headers["x-bif-signature"] || "");
  if (!/^\d{13}$/.test(timestamp) || Math.abs(Date.now() - Number(timestamp)) > MAX_CLOCK_SKEW) return false;
  if (!/^[a-f0-9-]{20,80}$/i.test(nonce) || !/^[a-f0-9]{64}$/i.test(supplied)) return false;
  const expected = expectedSignature(req.method, pathname, timestamp, nonce, body);
  const a = Buffer.from(supplied, "hex"), b = Buffer.from(expected, "hex");
  if (a.length !== b.length || !timingSafeEqual(a, b)) return false;
  const now = Date.now();
  for (const [key, expires] of nonces) if (expires <= now) nonces.delete(key);
  if (nonces.size > 10000 || nonces.has(nonce)) return false;
  nonces.set(nonce, now + NONCE_TTL);
  return true;
}
async function readBody(req) {
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw Object.assign(new Error("payload_too_large"), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}
function localDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

await store.init();
const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, "http://127.0.0.1");
  const pathname = requestUrl.pathname;
  if (req.method === "GET" && pathname === "/health") return json(res, 200, { ok: true, service: "jojo-bifurcacao", storage: "private" });
  let body = "";
  try { body = await readBody(req); }
  catch (error) { return json(res, error.status || 400, { error: error.message }); }
  if (!validSignature(req, requestUrl.pathname + requestUrl.search, body)) return json(res, 401, { error: "unauthorized" });
  try {
    if (req.method === "GET" && pathname === "/api/day") {
      const date = new URL(req.url, "http://127.0.0.1").searchParams.get("date") || localDate();
      const [candidates, votes] = await Promise.all([store.getDailyCandidates(date), store.listVotes()]);
      const votesByScenario = new Map(votes.map(vote => [vote.scenarioId, vote]));
      const scenarios = candidates.map(candidate => {
        const vote = votesByScenario.get(candidate.id) || null;
        const branches = {};
        for (const label of ["A", "B"]) {
          const branch = candidate.branches?.[label] || {};
          branches[label] = {
            initialState:branch.initialState, seed:branch.seed, engineVersion:branch.engineVersion,
            modelVersion:branch.modelVersion, decisions:branch.decisions, commands:branch.commands,
            representative:branch.representative
          };
          if (vote) {
            branches[label].outcomeCounts = branch.outcomeCounts || null;
            branches[label].representativeOutcome = branch.representativeOutcome || null;
          }
        }
        const row = {
          id:candidate.id, title:candidate.title || candidate.name || null, category:candidate.category,
          purpose:candidate.purpose, date:candidate.date, fingerprint:candidate.fingerprint || null,
          engineVersion:candidate.engineVersion, modelVersion:candidate.modelVersion, seed:candidate.seed,
          fork:candidate.fork || null, branches, voted:Boolean(vote)
        };
        if (vote) row.revealed = {
          thorPrediction:candidate.thorPrediction || null, featureDelta:candidate.featureDelta || null,
          uncertainty:candidate.uncertainty ?? null, vote:{choice:vote.choice,failPoint:vote.failPoint,confirmedAt:vote.confirmedAt}
        };
        return row;
      });
      return json(res, 200, { date, scenarios });
    }
    if (req.method === "GET" && pathname === "/api/history") {
      const [votes, pending] = await Promise.all([store.listVotes(), store.listUnsyncedVotes()]);
      return json(res, 200, { votes: votes.map(({ evaluatorId, ...vote }) => vote), sync:{ confirmed:votes.length, pendingArchive:pending.length, archived:votes.length-pending.length } });
    }
    if (req.method === "POST" && pathname === "/api/vote") {
      const input = JSON.parse(body || "{}");
      const vote = await store.confirmVote(input);
      return json(res, 201, { ok: true, vote });
    }
    if (req.method === "POST" && pathname === "/api/preference-candidate") {
      const votes = await store.listVotes();
      const result = buildBifPreferenceCandidate(votes, { date: localDate() });
      if (!result.ok) return json(res, 409, result);
      const saved = await store.putPreferenceCandidate(result.candidate);
      return json(res, saved.created ? 201 : 200, { ok: true, created: saved.created, candidate: saved.record });
    }
    return json(res, 404, { error: "not_found" });
  } catch (error) {
    return json(res, error.status || 500, { error: error.status ? error.message : "internal_error" });
  }
});
server.listen(PORT, HOST, () => process.stdout.write("jojo-bifurcacao listening on " + HOST + ":" + PORT + "\n"));
