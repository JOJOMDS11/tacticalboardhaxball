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
  "$SOURCE_DIR/thor-human-review/bifurcation/engine.mjs" \
  "$SOURCE_DIR/thor-human-review/challenge/from-memory.mjs" \
  "$SOURCE_DIR/thor-human-review/adapters/players.mjs" \
  "$SOURCE_DIR/scripts/generate-thor-bifurcations.mjs" \
  "$SOURCE_DIR/scripts/sync-thor-bifurcation-votes.mjs" \
  "$SOURCE_DIR/deploy/systemd/jojo-thor-bifurcation.service" \
  "$SOURCE_DIR/deploy/systemd/jojo-thor-bifurcation.timer" \
  "$SOURCE_DIR/deploy/systemd/jojo-thor-bifurcation-sync.service" \
  "$SOURCE_DIR/deploy/systemd/jojo-thor-bifurcation-sync.timer"; do
  if [[ ! -s "$required" ]]; then
    echo "Arquivo necessário ausente: $required"
    exit 1
  fi
done

if [[ ! -s "$DATA_DIR/replay-features.jsonl" ]]; then
  echo "Aviso: $DATA_DIR/replay-features.jsonl ainda não existe; timers instalados, nenhuma bifurcação será fabricada."
fi

install -d -o ubuntu -g ubuntu -m 0750 \
  "$AGENT_DIR/thor-human-review/bifurcation" \
  "$AGENT_DIR/thor-human-review/challenge" \
  "$AGENT_DIR/thor-human-review/adapters" \
  "$AGENT_DIR/scripts" \
  "$DATA_DIR/thor-bifurcations" \
  "$DATA_DIR/thor-bifurcation-votes"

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

install_file "$SOURCE_DIR/thor-human-review/bifurcation/engine.mjs" "$AGENT_DIR/thor-human-review/bifurcation/engine.mjs" 0644
install_file "$SOURCE_DIR/thor-human-review/challenge/from-memory.mjs" "$AGENT_DIR/thor-human-review/challenge/from-memory.mjs" 0644
install_file "$SOURCE_DIR/thor-human-review/adapters/players.mjs" "$AGENT_DIR/thor-human-review/adapters/players.mjs" 0644
install_file "$SOURCE_DIR/scripts/generate-thor-bifurcations.mjs" "$AGENT_DIR/scripts/generate-thor-bifurcations.mjs" 0640 "ubuntu:ubuntu"
install_file "$SOURCE_DIR/scripts/sync-thor-bifurcation-votes.mjs" "$AGENT_DIR/scripts/sync-thor-bifurcation-votes.mjs" 0640 "ubuntu:ubuntu"
for unit in jojo-thor-bifurcation.service jojo-thor-bifurcation.timer \
            jojo-thor-bifurcation-sync.service jojo-thor-bifurcation-sync.timer; do
  install_file "$SOURCE_DIR/deploy/systemd/$unit" "/etc/systemd/system/$unit" 0644
done

node --check "$AGENT_DIR/thor-human-review/bifurcation/engine.mjs"
node --check "$AGENT_DIR/scripts/generate-thor-bifurcations.mjs"
node --check "$AGENT_DIR/scripts/sync-thor-bifurcation-votes.mjs"
systemctl daemon-reload
systemctl enable --now jojo-thor-bifurcation.timer jojo-thor-bifurcation-sync.timer

echo "Bifurcação A/B instalada (secundária, 3/dia): geração 18:05 America/Sao_Paulo (Persistent=true, baixa prioridade), sync de votos a cada 15 min."
echo "Config em /etc/default/jojo-thor-daily-challenge (0600): THOR_REVIEW_API_URL e THOR_REVIEW_PASSWORD_1."
echo "Repo privado de dados (opcional, nunca a main do site): THOR_VOTES_REPO_DIR + THOR_VOTES_REPO_PRIVATE_CONFIRMED=1 no mesmo arquivo."
echo "Gerar hoje agora: sudo systemctl start jojo-thor-bifurcation.service"
echo "Auditoria de limpeza (só leitura): node /opt/jojo-hbr2-agent/scripts/sync-thor-bifurcation-votes.mjs --audit-cleanup"
echo "Nada foi executado: treinamento=NAO, modelo_ativo_alterado=NAO, memoria_alterada=NAO, votos_apagados=NAO."
