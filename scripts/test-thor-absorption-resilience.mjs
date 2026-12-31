#!/usr/bin/env node
// Testes locais (mock HTTP, sem tocar API real nem dados):
// 1 caminho feliz; 2 502 -> 409/lock preso -> sucesso;
// 3 falha repetida + alerta + watchdog idempotente.
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
let plan = [200]; let runCalls = 0;
const server = http.createServer((req, res) => {
  let raw = ""; req.on("data", (c) => { raw += c; }); req.on("end", () => {
    res.setHeader("content-type", "application/json");
    if (req.url === "/api/thor-review/login") { res.setHeader("set-cookie", "session=mock; Path=/"); res.end(JSON.stringify({ ok: true })); return; }
    if (req.url === "/api/thor-review/absorption/run") {
      runCalls += 1;
      const status = plan.length > 1 ? plan.shift() : plan[0];
      res.statusCode = status;
      res.end(JSON.stringify(status === 200 ? { ok: true, message: "mock ok" } : { ok: false, message: status === 409 ? "absorcao ja rodando" : "mock erro" }));
      return;
    }
    res.statusCode = 404; res.end(JSON.stringify({ ok: false }));
  });
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = "http://127.0.0.1:" + server.address().port;
function runAsync(args, opts) { return new Promise((resolve) => { const child = spawn(process.execPath, args, opts); let stdout = ""; let stderr = ""; child.stdout.on("data", (d) => { stdout += d; }); child.stderr.on("data", (d) => { stderr += d; }); child.on("close", (status) => resolve({ status, stdout, stderr })); }); }
async function runAbsorption(stateDir, extra) {
  return await runAsync(["scripts/absorb-thor-learning.mjs"], { encoding: "utf8", timeout: 30000, env: { ...process.env, THOR_ABSORPTION_API_BASE: base, HBR2_ADMIN_USER: "mock", HBR2_ADMIN_PASS: "mock", THOR_ABSORPTION_STATE_DIR: stateDir, THOR_ABSORPTION_RETRY_BASE_MS: "20", THOR_ABSORPTION_RETRY_MAX_MS: "80", THOR_ABSORPTION_409_MIN_MS: "30", THOR_ABSORPTION_HEARTBEAT_MS: "50", THOR_ABSORPTION_LOCK_STALE_MS: "300", THOR_ABSORPTION_LOCK_WAIT_MS: "3000", THOR_ABSORPTION_DEADLINE_MS: "8000", THOR_ABSORPTION_RUN_TIMEOUT_MS: "2000", THOR_ABSORPTION_LOGIN_TIMEOUT_MS: "2000", ...(extra || {}) } });
}
function assert(cond, label, detail) { if (!cond) { console.error("FALHOU: " + label + " " + (detail || "")); process.exitCode = 1; throw new Error(label); } console.log("PASS: " + label); }
const mk = () => fs.mkdtempSync(path.join(os.tmpdir(), "thor-absorcao-test-"));

// 1) Caminho feliz
plan = [200]; runCalls = 0;
let dir = mk(); let r = await runAbsorption(dir);
console.log(r.stdout.trim());
assert(r.status === 0 && runCalls === 1, "1 caminho feliz exit0 1 chamada", r.stderr);
assert(fs.readdirSync(dir).some((f) => f.startsWith("thor-absorcao-done-")), "1 marcador de sucesso criado");

// 2) 502 -> 409/lock preso -> sucesso, com lock local expirado
plan = [502, 409, 409, 200]; runCalls = 0; dir = mk();
fs.writeFileSync(path.join(dir, "thor-absorcao.lock"), JSON.stringify({ pid: 999999, heartbeatAt: new Date(Date.now() - 60000).toISOString() }) + "\n");
r = await runAbsorption(dir);
console.log(r.stdout.trim());
assert(r.status === 0 && runCalls === 4, "2 502->409->409->200 com lock expirado assumido", r.stderr);

// 3) Falha repetida + alerta + watchdog idempotente
plan = [502]; runCalls = 0; dir = mk();
r = await runAbsorption(dir, { THOR_ABSORPTION_DEADLINE_MS: "500" });
console.log((r.stdout + r.stderr).trim());
assert(r.status === 1 && runCalls >= 3, "3 atraso/falha repetida ate deadline exit1", "calls=" + runCalls);
const alertEnv = { ...process.env, THOR_ABSORPTION_STATE_DIR: dir };
let a1 = spawnSync(process.execPath, ["scripts/thor-absorption-alert.mjs", "teste"], { encoding: "utf8", env: alertEnv });
let a2 = spawnSync(process.execPath, ["scripts/thor-absorption-alert.mjs", "teste"], { encoding: "utf8", env: alertEnv });
console.log((a1.stderr + a2.stderr).trim());
assert(a2.stderr.includes("ALERTA REPETIDO"), "3 alerta de falha repetida");
plan = [200]; runCalls = 0;
r = await runAbsorption(dir, { THOR_ABSORPTION_WATCHDOG: "1" });
console.log(r.stdout.trim());
assert(r.status === 0 && runCalls === 1, "3 watchdog reroda e conclui", r.stderr);
r = await runAbsorption(dir, { THOR_ABSORPTION_WATCHDOG: "1" });
console.log(r.stdout.trim());
assert(r.status === 0 && runCalls === 1, "3 watchdog idempotente nao duplica");
server.close();
console.log("TODOS OS TESTES PASSARAM");
