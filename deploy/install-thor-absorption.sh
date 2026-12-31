#!/usr/bin/env bash
set -euo pipefail
if [[ "${EUID}" -ne 0 ]]; then echo "Execute com sudo."; exit 1; fi
AGENT_DIR="${HBR2_AGENT_DIR:-/opt/jojo-hbr2-agent}"
# Duplicada fora: thor-absorption nunca mais roda junto da oficial.
systemctl disable --now thor-absorption.timer thor-absorption.service 2>/dev/null || true
systemctl mask thor-absorption.timer thor-absorption.service 2>/dev/null || true
install -d -o ubuntu -g ubuntu -m 0755 "$AGENT_DIR/scripts"
install -d -o ubuntu -g ubuntu -m 0750 /var/lib/jojo-hbr2-agent/thor-absorption
for s in absorb-thor-learning.mjs thor-absorption-alert.mjs thor-absorption-wait-idle.mjs; do
  install -o ubuntu -g ubuntu -m 0644 "$AGENT_DIR/scripts/$s" "$AGENT_DIR/scripts/$s" 2>/dev/null || true
  node --check "$AGENT_DIR/scripts/$s"
done
for u in jojo-thor-absorption.service jojo-thor-absorption.timer thor-absorption-watchdog.service thor-absorption-watchdog.timer thor-absorption-alert.service thor-cofre-duvidas-pos-reflexao.service; do
  install -m 0644 "$AGENT_DIR/deploy/systemd/$u" "/etc/systemd/system/$u"
done
systemctl daemon-reload
systemctl reset-failed jojo-thor-absorption.service thor-absorption-watchdog.service thor-cofre-duvidas-pos-reflexao.service 2>/dev/null || true
systemctl enable --now jojo-thor-absorption.timer thor-absorption-watchdog.timer
echo "RESUMO: absorcao 03:20 America/Sao_Paulo (pronta 04:00) | watchdog pos-04:00 | alerta OnFailure | Cofre espera sem sobrepor | duplicada mascarada"
