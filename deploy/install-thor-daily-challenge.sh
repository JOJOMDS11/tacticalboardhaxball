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
  "$SOURCE_DIR/thor-human-review/challenge/from-memory.mjs" \
  "$SOURCE_DIR/thor-human-review/adapters/players.mjs" \
  "$SOURCE_DIR/scripts/generate-thor-daily-challenge.mjs" \
  "$SOURCE_DIR/deploy/systemd/jojo-thor-daily-challenge.service" \
  "$SOURCE_DIR/deploy/systemd/jojo-thor-daily-challenge.timer"; do
  if [[ ! -s "$required" ]]; then
    echo "Arquivo necessário ausente: $required"
    exit 1
  fi
done

if [[ ! -s "$DATA_DIR/replay-features.jsonl" ]]; then
  echo "Aviso: $DATA_DIR/replay-features.jsonl ainda não existe; o timer foi instalado, mas nenhum desafio será gerado até a memória existir. Nada é fabricado."
fi

install -d -o ubuntu -g ubuntu -m 0750 \
  "$AGENT_DIR/thor-human-review/challenge" \
  "$AGENT_DIR/thor-human-review/adapters" \
  "$AGENT_DIR/scripts" \
  "$DATA_DIR/thor-human-review-challenges"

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

install_file "$SOURCE_DIR/thor-human-review/challenge/from-memory.mjs" "$AGENT_DIR/thor-human-review/challenge/from-memory.mjs" 0644
install_file "$SOURCE_DIR/thor-human-review/adapters/players.mjs" "$AGENT_DIR/thor-human-review/adapters/players.mjs" 0644
install_file "$SOURCE_DIR/scripts/generate-thor-daily-challenge.mjs" "$AGENT_DIR/scripts/generate-thor-daily-challenge.mjs" 0640 "ubuntu:ubuntu"
install_file "$SOURCE_DIR/deploy/systemd/jojo-thor-daily-challenge.service" /etc/systemd/system/jojo-thor-daily-challenge.service 0644
install_file "$SOURCE_DIR/deploy/systemd/jojo-thor-daily-challenge.timer" /etc/systemd/system/jojo-thor-daily-challenge.timer 0644

node --check "$AGENT_DIR/thor-human-review/challenge/from-memory.mjs"
node --check "$AGENT_DIR/scripts/generate-thor-daily-challenge.mjs"
systemctl daemon-reload
systemctl enable --now jojo-thor-daily-challenge.timer

echo "Avaliação humana do THOR instalada: 5 lances/dia (principal), timer 18:00 America/Sao_Paulo, Persistent=true."
echo "Para registrar na avaliação humana, crie /etc/default/jojo-thor-daily-challenge (0600) com:"
echo "  THOR_REVIEW_API_URL=https://<site-netlify>"
echo "  THOR_REVIEW_PASSWORD_1=<senha do avaliador 1, a mesma do Netlify>"
echo "Gerar os 5 de hoje agora: sudo systemctl start jojo-thor-daily-challenge.service"
echo "Resultado: sudo journalctl -u jojo-thor-daily-challenge.service -n 60 --no-pager"
echo "Nada foi executado: treinamento=NAO, modelo_ativo_alterado=NAO, memoria_alterada=NAO."
