#!/usr/bin/env bash
set -euo pipefail
if [[ "${EUID}" -ne 0 ]]; then echo "Execute com sudo."; exit 1; fi
AGENT_DIR="${HBR2_AGENT_DIR:-/opt/jojo-hbr2-agent}"
# Duplicada fora: thor-absorption nunca mais roda junto da oficial.
systemctl disable --now thor-absorption.timer thor-absorption.service 2>/dev/null || true
systemctl mask thor-absorption.timer thor-absorption.service 2>/dev/null || true
install -d -o ubuntu -g ubuntu -m 0750 "$AGENT_DIR/scripts"
install -o ubuntu -g ubuntu -m 0640 "$AGENT_DIR/scripts/absorb-thor-learning.mjs" "$AGENT_DIR/scripts/absorb-thor-learning.mjs" 2>/dev/null || true
install -m 0644 "$AGENT_DIR/deploy/systemd/jojo-thor-absorption.service" /etc/systemd/system/jojo-thor-absorption.service
install -m 0644 "$AGENT_DIR/deploy/systemd/jojo-thor-absorption.timer" /etc/systemd/system/jojo-thor-absorption.timer
node --check "$AGENT_DIR/scripts/absorb-thor-learning.mjs"
systemctl daemon-reload
systemctl reset-failed jojo-thor-absorption.service thor-absorption.service 2>/dev/null || true
systemctl enable --now jojo-thor-absorption.timer
echo "RESUMO: absorcao unica 04:00 instalada | duplicada mascarada | retry+trava+leve"
