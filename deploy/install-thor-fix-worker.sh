#!/usr/bin/env bash
# SOMENTE fix SyntaxError do worker. Nada cumulativo.
set -euo pipefail
A=/opt/jojo-hbr2-agent
cd "$A"
node --check scripts/patch-thor-agent-map-filter.mjs
node scripts/patch-thor-agent-map-filter.mjs "$A/worker/hbr2-tactical-agent.mjs"
node --check "$A/worker/hbr2-tactical-agent.mjs"
echo "worker sintaxe OK"
for u in robo-replays.service religar-robo-replays.timer religar-robo-replays.service; do
  systemctl disable --now "$u" 2>/dev/null || true
done
systemctl restart jojo-hbr2-agent.service
sleep 3
systemctl is-active jojo-hbr2-agent.service || { journalctl -u jojo-hbr2-agent.service -n 20 --no-pager; exit 1; }
echo "jojo-hbr2-agent.service ATIVO — TheHax DESLIGADO"
