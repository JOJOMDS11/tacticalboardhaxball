#!/usr/bin/env node
// THOR absorcao diaria resiliente.
// Regua: timer 03:20 America/Sao_Paulo, pronta/postada 04:00; se atrasar,
// continua tentando com backoff ate o deadline em vez de desistir.
// 409 (ja rodando no agent) e espera paciente, nao falha fatal: o lock
// do agent pode estar preso e expirar sozinho.
// Lock local com heartbeat: se o processo morrer, o heartbeat para e o
// watchdog assume apos THOR_ABSORPTION_LOCK_STALE_MS.
// Marcador de sucesso do dia torna reruns idempotentes.
import fs from "node:fs";
import path from "node:path";

const env = process.env;
const num = (name, def) => { const v = Number(env[name]); return Number.isFinite(v) && v > 0 ? v : def; };
const API_BASE = (env.THOR_ABSORPTION_API_BASE || env.HBR2_API_URL || env.THOR_REVIEW_API_URL || "").replace(/\/$/, "");
const STATE_DIR = env.THOR_ABSORPTION_STATE_DIR || "/tmp";
const LOCK = env.THOR_ABSORPTION_LOCK || path.join(STATE_DIR, "thor-absorcao.lock");
const DEADLINE_MS = num("THOR_ABSORPTION_DEADLINE_MS", 4 * 60 * 60 * 1000);
const RETRY_BASE_MS = num("THOR_ABSORPTION_RETRY_BASE_MS", 30000);
const RETRY_MAX_MS = num("THOR_ABSORPTION_RETRY_MAX_MS", 5 * 60 * 1000);
const CONFLICT_MIN_MS = num("THOR_ABSORPTION_409_MIN_MS", 60000);
const LOGIN_TIMEOUT_MS = num("THOR_ABSORPTION_LOGIN_TIMEOUT_MS", 15000);
const RUN_TIMEOUT_MS = num("THOR_ABSORPTION_RUN_TIMEOUT_MS", 10 * 60 * 1000);
const HEARTBEAT_MS = num("THOR_ABSORPTION_HEARTBEAT_MS", 15000);
const LOCK_STALE_MS = num("THOR_ABSORPTION_LOCK_STALE_MS", 90000);
const LOCK_WAIT_MS = num("THOR_ABSORPTION_LOCK_WAIT_MS", 10 * 60 * 1000);
const FORCE = env.THOR_ABSORPTION_FORCE === "1";
const WATCHDOG = env.THOR_ABSORPTION_WATCHDOG === "1";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const spDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const stamp = () => new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "medium" }).format(new Date());
const log = (...a) => console.log("[" + stamp() + " America/Sao_Paulo]", ...a);
const markerPath = () => path.join(STATE_DIR, "thor-absorcao-done-" + spDay() + ".json");
const failuresPath = () => path.join(STATE_DIR, "thor-absorcao-failures.json");

function alreadyDone() {
  if (FORCE) return false;
  try { return fs.existsSync(markerPath()); } catch { return false; }
}
function writeJson(file, obj) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(obj) + "\n");
}
function lockInfo() {
  try {
    const st = fs.statSync(LOCK);
    let hb = st.mtimeMs;
    try { const j = JSON.parse(fs.readFileSync(LOCK, "utf8")); if (j.heartbeatAt) hb = Math.max(hb, Date.parse(j.heartbeatAt) || 0); } catch {}
    return { ageMs: Date.now() - hb };
  } catch { return null; }
}
let heartbeatTimer = null;
let lockStartedAt = null;
function beat() {
  try { writeJson(LOCK, { pid: process.pid, startedAt: lockStartedAt, heartbeatAt: new Date().toISOString(), watchdog: WATCHDOG }); } catch {}
}
async function acquireLock() {
  fs.mkdirSync(path.dirname(LOCK), { recursive: true });
  const waitUntil = Date.now() + LOCK_WAIT_MS;
  for (;;) {
    if (alreadyDone()) return "done";
    try {
      const fd = fs.openSync(LOCK, "wx");
      lockStartedAt = new Date().toISOString();
      fs.writeSync(fd, JSON.stringify({ pid: process.pid, startedAt: lockStartedAt, heartbeatAt: lockStartedAt, watchdog: WATCHDOG }) + "\n");
      fs.closeSync(fd);
      heartbeatTimer = setInterval(beat, HEARTBEAT_MS);
      if (heartbeatTimer.unref) heartbeatTimer.unref();
      return "acquired";
    } catch (e) { if (e.code !== "EEXIST") throw e; }
    const info = lockInfo();
    if (!info) continue;
    if (info.ageMs > LOCK_STALE_MS) {
      log("Lock de absorcao expirado (heartbeat ha " + Math.round(info.ageMs / 1000) + "s); assumindo.");
      try { fs.unlinkSync(LOCK); } catch {}
      continue;
    }
    if (Date.now() >= waitUntil) return "busy";
    log("Absorcao ja rodando (heartbeat ha " + Math.round(info.ageMs / 1000) + "s); aguardando sem duplicar.");
    await sleep(Math.min(5000, Math.max(50, LOCK_STALE_MS / 3)));
  }
}
function releaseLock() {
  if (heartbeatTimer) clearInterval(heartbeatTimer);
  try { const j = JSON.parse(fs.readFileSync(LOCK, "utf8")); if (j.pid === process.pid) fs.unlinkSync(LOCK); } catch {}
}

async function attemptOnce() {
  let cookie = "";
  if (env.THOR_ABSORPTION_SKIP_LOGIN !== "1") {
    const user = env.HBR2_ADMIN_USER; const pass = env.HBR2_ADMIN_PASS || env.THOR_REVIEW_PASSWORD_1;
    if (!API_BASE || !pass) { const e = new Error("config ausente: HBR2_API_URL/HBR2_ADMIN_USER/HBR2_ADMIN_PASS"); e.fatal = true; throw e; }
    const login = await fetch(API_BASE + "/api/thor-review/login", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slot: 1, password: pass }), signal: AbortSignal.timeout(LOGIN_TIMEOUT_MS) });
    const loginBody = await login.json().catch(() => ({}));
    if (!login.ok || loginBody.ok === false) { const e = new Error("login HTTP " + login.status); e.status = login.status; e.fatal = [400, 401, 403, 404].includes(login.status); throw e; }
    const setCookie = typeof login.headers.getSetCookie === "function" ? login.headers.getSetCookie() : [login.headers.get("set-cookie")].filter(Boolean);
    cookie = setCookie.map((c) => String(c).split(";")[0]).join("; ");
  }
  const res = await fetch(API_BASE + "/api/thor-review/absorption/run", { method: "POST", headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) }, body: "{}", signal: AbortSignal.timeout(RUN_TIMEOUT_MS) });
  const body = await res.json().catch(() => ({}));
  if (res.ok && body.ok !== false) return body;
  const e = new Error("absorcao HTTP " + res.status + (body && body.message ? ": " + String(body.message).slice(0, 160) : ""));
  e.status = res.status;
  e.fatal = [400, 401, 403, 404, 422].includes(res.status);
  throw e;
}
function backoffMs(attempt, status) {
  let base = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * Math.pow(2, attempt));
  if (status === 409) base = Math.min(RETRY_MAX_MS, Math.max(base, CONFLICT_MIN_MS));
  return Math.round(base * (1 + Math.random() * 0.2));
}

async function main() {
  log((WATCHDOG ? "Watchdog de absorcao" : "Absorcao THOR") + " iniciando (deadline " + Math.round(DEADLINE_MS / 60000) + "min, run timeout " + Math.round(RUN_TIMEOUT_MS / 1000) + "s).");
  if (alreadyDone()) { log("Absorcao de hoje ja concluida (marcador " + spDay() + "); nada a fazer."); return 0; }
  const lockState = await acquireLock();
  if (lockState === "done") { log("Absorcao de hoje concluida enquanto aguardava o lock; nada a fazer."); return 0; }
  if (lockState === "busy") { log("Outra absorcao segue rodando com heartbeat fresco; watchdog nao duplica."); return 0; }
  const deadline = Date.now() + DEADLINE_MS;
  let attempt = 0;
  try {
    for (;;) {
      attempt += 1;
      try {
        const body = await attemptOnce();
        writeJson(markerPath(), { day: spDay(), finishedAt: new Date().toISOString(), attempts: attempt, watchdog: WATCHDOG, message: body && body.message ? String(body.message).slice(0, 200) : null });
        writeJson(failuresPath(), { count: 0, lastSuccessAt: new Date().toISOString() });
        log("Absorcao THOR concluida na tentativa " + attempt + ".");
        return 0;
      } catch (e) {
        const msg = e && e.message ? e.message : String(e);
        if (e && e.fatal) { console.error("Absorcao THOR falhou sem retry (erro fatal): " + msg); return 1; }
        const remaining = deadline - Date.now();
        if (remaining <= 0) { console.error("ALERTA: absorcao THOR nao concluiu ate o deadline. Ultimo erro: " + msg); return 1; }
        const wait = Math.min(backoffMs(attempt - 1, e && e.status), remaining);
        log("Tentativa " + attempt + " falhou (" + msg + "); nova tentativa em " + Math.round(wait / 1000) + "s, sem desistir.");
        await sleep(wait);
      }
    }
  } finally { releaseLock(); }
}
process.on("SIGTERM", () => { releaseLock(); process.exit(143); });
process.on("SIGINT", () => { releaseLock(); process.exit(130); });
main().then((code) => { process.exitCode = code; }).catch((e) => { console.error("Absorcao THOR erro inesperado: " + (e && e.message ? e.message : e)); releaseLock(); process.exitCode = 1; });
