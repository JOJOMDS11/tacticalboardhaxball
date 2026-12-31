#!/usr/bin/env node
// Espera a absorcao THOR ficar idle antes do Cofre (sem sobrepor).
// Se seguir ativa apos o limite, sai com erro em vez de rodar junto.
import { execFileSync } from "node:child_process";
const units = ["jojo-thor-absorption.service", "thor-absorption-watchdog.service", "thor-absorption.service"];
const maxMs = Number(process.env.THOR_COFRE_WAIT_ABSORPTION_MS) || 90 * 60 * 1000;
const pollMs = Number(process.env.THOR_COFRE_WAIT_POLL_MS) || 10000;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function busy() {
  return units.filter((u) => {
    try { const s = execFileSync("systemctl", ["show", "-p", "ActiveState", "--value", u], { encoding: "utf8" }).trim(); return s === "active" || s === "activating" || s === "reloading"; } catch { return false; }
  });
}
const deadline = Date.now() + maxMs;
for (;;) {
  const b = busy();
  if (!b.length) { console.log("Absorcao idle; Cofre pode rodar."); break; }
  if (Date.now() >= deadline) { console.error("ALERTA: absorcao segue ativa (" + b.join(",") + "); Cofre adiado para nao sobrepor."); process.exit(1); }
  console.log("Aguardando absorcao terminar antes do Cofre: " + b.join(","));
  await sleep(pollMs);
}
