#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Execute com sudo."
  exit 1
fi

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="${HBR2_SOURCE_DIR:-$(cd -- "${SCRIPT_DIR}/.." && pwd)}"
AGENT_DIR="${HBR2_AGENT_DIR:-/opt/jojo-hbr2-agent}"
DATA_DIR="${HBR2_AGENT_DATA_DIR:-/var/lib/jojo-hbr2-agent}"

for required in \
  "$SOURCE_DIR/worker/hbr2-decision-evaluator.mjs" \
  "$SOURCE_DIR/worker/hbr2-technical-learning.mjs" \
  "$SOURCE_DIR/scripts/run-hbr2-decision-audit.mjs" \
  "$SOURCE_DIR/deploy/systemd/jojo-hbr2-understanding-audit.service"; do
  if [[ ! -s "$required" ]]; then
    echo "Arquivo necessário ausente: $required"
    exit 1
  fi
done

if [[ ! -s "$DATA_DIR/replay-features.jsonl" ]]; then
  echo "Aviso: replay-features.jsonl ainda não existe; o serviço foi instalado, mas a auditoria só poderá rodar quando houver dados."
fi

install -d -o ubuntu -g ubuntu -m 0750 "$AGENT_DIR/worker" "$AGENT_DIR/scripts" "$DATA_DIR/decision-audit"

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

install_file "$SOURCE_DIR/worker/hbr2-decision-evaluator.mjs" "$AGENT_DIR/worker/hbr2-decision-evaluator.mjs" 0644
install_file "$SOURCE_DIR/worker/hbr2-technical-learning.mjs" "$AGENT_DIR/worker/hbr2-technical-learning.mjs" 0644
install_file "$SOURCE_DIR/scripts/run-hbr2-decision-audit.mjs" "$AGENT_DIR/scripts/run-hbr2-decision-audit.mjs" 0640 "ubuntu:ubuntu"
install_file "$SOURCE_DIR/deploy/systemd/jojo-hbr2-understanding-audit.service" /etc/systemd/system/jojo-hbr2-understanding-audit.service 0644

node --check "$AGENT_DIR/worker/hbr2-decision-evaluator.mjs"
node --check "$AGENT_DIR/worker/hbr2-technical-learning.mjs"
node --check "$AGENT_DIR/scripts/run-hbr2-decision-audit.mjs"
systemctl daemon-reload

echo "Auditor de entendimento do THOR instalado."
echo "Serviço: jojo-hbr2-understanding-audit.service (manual; sem timer)."
echo "Nada foi executado: treinamento=NAO, prepare=NAO, benchmark=NAO, modelo_ativo_alterado=NAO."
echo "Depois de encerrar a missão atual, execute: sudo systemctl start jojo-hbr2-understanding-audit.service"
echo "Consulte o resultado: sudo journalctl -u jojo-hbr2-understanding-audit.service -n 60 --no-pager"
