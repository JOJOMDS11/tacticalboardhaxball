#!/usr/bin/env bash
set -euo pipefail
if [[ "${EUID}" -ne 0 ]]; then echo "Execute com sudo."; exit 1; fi
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="${HBR2_SOURCE_DIR:-$(cd -- "${SCRIPT_DIR}/.." && pwd)}"
AGENT_DIR="${HBR2_AGENT_DIR:-/opt/jojo-hbr2-agent}"
DATA_DIR="${HBR2_DATA_DIR:-/var/lib/jojo-hbr2-agent}"
# extrator de .rar
if ! command -v bsdtar >/dev/null && ! command -v 7z >/dev/null && ! command -v unrar >/dev/null; then
  echo "Instalando libarchive-tools (bsdtar) pra abrir o .rar..."
  apt-get update -qq && apt-get install -y -qq libarchive-tools
fi
install -d -o hbr2-agent -g hbr2-agent -m 0750 "$AGENT_DIR/scripts" "$DATA_DIR/replay-inbox"
cp -r "$SOURCE_DIR/src" "$AGENT_DIR/"
install -o hbr2-agent -g hbr2-agent -m 0640 "$SOURCE_DIR/scripts/ingest-thor-replays.mjs" "$AGENT_DIR/scripts/"
# pako 1.0.11 (parser HBR2 do repo) — pequeno, só se faltar
if [[ ! -d "$AGENT_DIR/node_modules/pako" ]]; then
  cd "$AGENT_DIR" && npm install --no-save --ignore-scripts pako@1.0.11
fi
chown -R hbr2-agent:hbr2-agent "$AGENT_DIR/src" "$AGENT_DIR/node_modules" 2>/dev/null || true
install -m 0644 "$SOURCE_DIR/deploy/systemd/jojo-thor-replay-ingest.service" /etc/systemd/system/
install -m 0644 "$SOURCE_DIR/deploy/systemd/jojo-thor-replay-ingest.timer" /etc/systemd/system/
node --check "$AGENT_DIR/scripts/ingest-thor-replays.mjs"
systemctl daemon-reload
systemctl enable --now jojo-thor-replay-ingest.timer
echo "Ingest instalado: timer 00:20 America/Sao_Paulo (Persistent), RAM teto 320M, checkpoint por arquivo."
echo "1) Sobe o .rar pra: $DATA_DIR/replays-103.rar  (arrasta no MobaXterm pra /home/ubuntu e: sudo mv ~/NOME.rar $DATA_DIR/replays-103.rar)"
echo "2) Rodar agora sem esperar: sudo systemctl start jojo-thor-replay-ingest.service"
echo "3) Acompanhar: sudo journalctl -u jojo-thor-replay-ingest.service -f"
echo "Relatório: $DATA_DIR/thor-ingest-report.json — modelo ativo NÃO é tocado; memória cresce e os geradores das 18h usam."
