#!/usr/bin/env node
// Alerta de falha da absorcao THOR (systemd OnFailure).
// Conta falhas consecutivas no state dir; a partir da 2a, ALERTA REPETIDO.
// Webhook opcional via THOR_ALERT_WEBHOOK_URL (sem segredo no codigo).
import fs from "node:fs";
import path from "node:path";
const STATE_DIR = process.env.THOR_ABSORPTION_STATE_DIR || "/tmp";
const file = path.join(STATE_DIR, "thor-absorcao-failures.json");
let prev = { count: 0 };
try { prev = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
const count = (Number(prev.count) || 0) + 1;
const unit = process.argv[2] || "absorcao-thor";
const now = new Date().toISOString();
try { fs.mkdirSync(STATE_DIR, { recursive: true }); fs.writeFileSync(file, JSON.stringify({ count, lastFailureAt: now, lastUnit: unit }) + "\n"); } catch {}
const label = count >= 2 ? "ALERTA REPETIDO" : "ALERTA";
const text = label + ": absorcao THOR falhou (" + unit + "), falhas consecutivas=" + count + " em " + now + ". Watchdog pos-04:00 vai rerodar de forma idempotente.";
console.error(text);
const hook = process.env.THOR_ALERT_WEBHOOK_URL;
if (hook) {
  try { await fetch(hook, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }), signal: AbortSignal.timeout(10000) }); }
  catch (e) { console.error("Webhook de alerta falhou: " + (e && e.message ? e.message : e)); }
}
