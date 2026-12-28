#!/usr/bin/env bash
set -euo pipefail
if [[ "${EUID}" -ne 0 ]]; then echo "Execute com sudo."; exit 1; fi
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="${HBR2_SOURCE_DIR:-$(cd -- "${SCRIPT_DIR}/.." && pwd)}"
AGENT_DIR="${HBR2_AGENT_DIR:-/opt/jojo-hbr2-agent}"
for required in \
  "$SOURCE_DIR/scripts/absorb-thor-learning.mjs" \
  "$SOURCE_DIR/deploy/systemd/jojo-thor-absorption.service" \
  "$SOURCE_DIR/deploy/systemd/jojo-thor-absorption.timer"; do
  if [[ ! -s "$required" ]]; then echo "Arquivo necessário ausente: $required"; exit 1; fi
done
install -d -o ubuntu -g ubuntu -m 0750 "$AGENT_DIR/scripts"
install_file() {
  local source="$1" destination="$2" mode="$3" owner_group="${4:-}"
  if [[ -e "$destination" && "$source" -ef "$destination" ]]; then
    chmod "$mode" "$destination"
    if [[ -n "$owner_group" ]]; then chown "$owner_group" "$destination"; fi
  elif [[ -n "$owner_group" ]]; then
    install -o "${owner_group%:*}" -g "${owner_group#*:}" -m "$mode" "$source" "$destination"
  else
    install -m "$mode" "$source" "$destination"
  fi
}
install_file "$SOURCE_DIR/scripts/absorb-thor-learning.mjs" "$AGENT_DIR/scripts/absorb-thor-learning.mjs" 0640 "ubuntu:ubuntu"
install_file "$SOURCE_DIR/deploy/systemd/jojo-thor-absorption.service" /etc/systemd/system/jojo-thor-absorption.service 0644
install_file "$SOURCE_DIR/deploy/systemd/jojo-thor-absorption.timer" /etc/systemd/system/jojo-thor-absorption.timer 0644
node --check "$AGENT_DIR/scripts/absorb-thor-learning.mjs"
systemctl daemon-reload
systemctl enable --now jojo-thor-absorption.timer
echo "Absorção diária do THOR instalada: 04:00 America/Sao_Paulo, Persistent=true, sem esperar 50 votos."
echo "Usa THOR_REVIEW_API_URL + THOR_REVIEW_PASSWORD_1 de /etc/default/jojo-thor-daily-challenge (0600)."
echo "Rodar agora: sudo systemctl start jojo-thor-absorption.service"
echo "Resultado: sudo journalctl -u jojo-thor-absorption.service -n 30 --no-pager"
echo "Nada foi executado: modelo_ativo_alterado=NAO, votos_apagados=NAO."
