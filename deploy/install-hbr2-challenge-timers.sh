#!/usr/bin/env bash
set -euo pipefail

if [[ "$(id -u)" -ne 0 ]]; then
  echo "Execute com sudo: sudo bash install-hbr2-challenge-timers.sh" >&2
  exit 1
fi

REPO="https://raw.githubusercontent.com/JOJOMDS11/tacticalboardhaxball/hbr2-learning"
WORKER="/opt/jojo-hbr2-agent/worker"
UNIT="/etc/systemd/system"
DATA="/var/lib/jojo-hbr2-agent"

install -d -o ubuntu -g ubuntu -m 0750 "$WORKER" "$DATA" "$DATA/challenges"

curl -fsSL "$REPO/worker/hbr2-challenge-engine.mjs" -o "$WORKER/hbr2-challenge-engine.mjs"
curl -fsSL "$REPO/worker/hbr2-daily-challenge.mjs" -o "$WORKER/hbr2-daily-challenge.mjs"

curl -fsSL "$REPO/deploy/systemd/jojo-hbr2-daily-prepare.service" -o "$UNIT/jojo-hbr2-daily-prepare.service"
curl -fsSL "$REPO/deploy/systemd/jojo-hbr2-daily-prepare.timer" -o "$UNIT/jojo-hbr2-daily-prepare.timer"
curl -fsSL "$REPO/deploy/systemd/jojo-hbr2-daily-publish.service" -o "$UNIT/jojo-hbr2-daily-publish.service"
curl -fsSL "$REPO/deploy/systemd/jojo-hbr2-daily-publish.timer" -o "$UNIT/jojo-hbr2-daily-publish.timer"

chown ubuntu:ubuntu "$WORKER/hbr2-challenge-engine.mjs" "$WORKER/hbr2-daily-challenge.mjs"
chmod 0640 "$WORKER/hbr2-challenge-engine.mjs" "$WORKER/hbr2-daily-challenge.mjs"
chmod 0644 "$UNIT/jojo-hbr2-daily-prepare.service" "$UNIT/jojo-hbr2-daily-prepare.timer" "$UNIT/jojo-hbr2-daily-publish.service" "$UNIT/jojo-hbr2-daily-publish.timer"

sudo -u ubuntu env HBR2_AGENT_DATA_DIR="$DATA" /usr/bin/node "$WORKER/hbr2-daily-challenge.mjs" init-clock

systemctl daemon-reload
systemctl enable --now jojo-hbr2-daily-prepare.timer jojo-hbr2-daily-publish.timer

echo "Instalado. Os timers ficam isolados e nao reiniciam o coletor HBR2."
echo "Verifique: systemctl list-timers 'jojo-hbr2-daily-*'"
echo "Estado: sudo -u ubuntu env HBR2_AGENT_DATA_DIR=$DATA /usr/bin/node $WORKER/hbr2-daily-challenge.mjs status"
