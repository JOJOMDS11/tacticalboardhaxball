#!/usr/bin/env bash
set -euo pipefail

if [[ "$EUID" -ne 0 ]]; then
  echo "Execute com sudo."
  exit 1
fi

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="${HBR2_SOURCE_DIR:-$(cd -- "${SCRIPT_DIR}/.." && pwd)}"
APP_DIR="${HBR2_APP_DIR:-/opt/jojo-haxball-rooms}"
AGENT_DIR="${HBR2_AGENT_DIR:-/opt/jojo-hbr2-agent}"
DATA_DIR="${HBR2_AGENT_DATA_DIR:-/var/lib/jojo-hbr2-agent}"

if [[ ! -s "$DATA_DIR/tactical-knowledge.json" ]]; then
  echo "Memória HBR2 não encontrada ou vazia em $DATA_DIR/tactical-knowledge.json; não instalei o ciclo diário."
  exit 1
fi

for required in \
  "$SOURCE_DIR/worker/hbr2-model-cycle.mjs" \
  "$SOURCE_DIR/worker/hbr2-technical-learning.mjs" \
  "$SOURCE_DIR/public/desafio-v13.html" \
  "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-cycle.service" \
  "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-cycle.timer" \
  "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-summary.service" \
  "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-auto-sync.service" \
  "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-auto-sync.timer" \
  "$APP_DIR/worker/hbr2-challenge-engine.mjs"; do
  if [[ ! -f "$required" ]]; then
    echo "Arquivo necessário ausente: $required"
    exit 1
  fi
done

install -d -o ubuntu -g ubuntu -m 0750 "$AGENT_DIR/worker" "$AGENT_DIR/templates" "$DATA_DIR/models"
command -v setfacl >/dev/null 2>&1 || { echo "Instale o pacote acl para liberar leitura restrita ao serviço de salas."; exit 1; }
setfacl -m u:www-data:rx -m d:u:www-data:r-x "$DATA_DIR/models"
setfacl -R -m u:www-data:r-X "$DATA_DIR/models"
install -m 0644 "$SOURCE_DIR/worker/hbr2-model-cycle.mjs" "$AGENT_DIR/worker/hbr2-model-cycle.mjs"
install -m 0644 "$SOURCE_DIR/worker/hbr2-technical-learning.mjs" "$AGENT_DIR/worker/hbr2-technical-learning.mjs"
install -m 0644 "$SOURCE_DIR/worker/hbr2-technical-learning.mjs" "$APP_DIR/worker/hbr2-technical-learning.mjs"
install -o ubuntu -g ubuntu -m 0640 "$SOURCE_DIR/public/desafio-v13.html" "$AGENT_DIR/templates/desafio-base.html"
install -m 0644 "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-cycle.service" /etc/systemd/system/jojo-hbr2-model-cycle.service
install -m 0644 "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-cycle.timer" /etc/systemd/system/jojo-hbr2-model-cycle.timer
install -m 0644 "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-summary.service" /etc/systemd/system/jojo-hbr2-model-summary.service
install -m 0644 "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-auto-sync.service" /etc/systemd/system/jojo-hbr2-model-auto-sync.service
install -m 0644 "$SOURCE_DIR/deploy/systemd/jojo-hbr2-model-auto-sync.timer" /etc/systemd/system/jojo-hbr2-model-auto-sync.timer

if [[ ! -f /etc/default/jojo-hbr2-model-cycle ]]; then
  cat > /etc/default/jojo-hbr2-model-cycle <<EOF
HBR2_GITHUB_REPO=JOJOMDS11/tacticalboardhaxball
HBR2_GITHUB_BRANCH=main
HBR2_AGENT_DATA_DIR=$DATA_DIR
HBR2_MODELS_DIR=$DATA_DIR/models
HBR2_CHALLENGE_ENGINE_PATH=$APP_DIR/worker/hbr2-challenge-engine.mjs
HBR2_MODEL_BENCHMARK_SAMPLES=6
HBR2_MODEL_BENCHMARK_BUDGET_MS=350
EOF
  chmod 0600 /etc/default/jojo-hbr2-model-cycle
fi

systemctl daemon-reload
systemctl enable --now jojo-hbr2-model-cycle.timer
systemctl enable --now jojo-hbr2-model-auto-sync.timer

echo "Ciclo diário HBR2 instalado."
echo "Timer: 18:00 America/Sao_Paulo (gera modelo e HTML experimental antes da preparação diária)."
echo "Token do GitHub: configure HBR2_GITHUB_TOKEN em /etc/default/jojo-hbr2-model-cycle sem compartilhá-lo no chat."
echo "Sincronização incremental: verifica novos checkpoints a cada 10 minutos e só publica quando a memória tática muda."
echo "Para regenerar o relatório e a autoavaliação THOR sem retreinar nem promover o modelo: sudo systemctl start jojo-hbr2-model-summary.service"
echo "Consulte: sudo journalctl -u jojo-hbr2-model-summary.service -n 40 --no-pager"
