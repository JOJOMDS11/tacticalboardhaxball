#!/usr/bin/env bash
set -euo pipefail
if [[ "${EUID}" -ne 0 ]]; then echo "Execute com sudo."; exit 1; fi
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
SOURCE_DIR="${HBR2_SOURCE_DIR:-$(cd -- "${SCRIPT_DIR}/.." && pwd)}"
AGENT_DIR="${HBR2_AGENT_DIR:-/opt/jojo-hbr2-agent}"
DATA_DIR="${HBR2_DATA_DIR:-/var/lib/jojo-hbr2-agent}"
SYSTEMD_DIR="${HBR2_SYSTEMD_DIR:-/etc/systemd/system}"
OWNER="${HBR2_OWNER:-hbr2-agent}"
GROUP="${HBR2_GROUP:-$OWNER}"
SOURCE_DIR="$(readlink -f "$SOURCE_DIR")"
mkdir -p "$AGENT_DIR" "$DATA_DIR" "$SYSTEMD_DIR"
AGENT_DIR="$(readlink -f "$AGENT_DIR")"
DATA_DIR="$(readlink -f "$DATA_DIR")"
SYSTEMD_DIR="$(readlink -f "$SYSTEMD_DIR")"

# extrator de .rar
if ! command -v bsdtar >/dev/null && ! command -v 7z >/dev/null && ! command -v unrar >/dev/null; then
  echo "Instalando libarchive-tools (bsdtar) pra abrir o .rar..."
  apt-get update -qq && apt-get install -y -qq libarchive-tools
fi

install -d -o "$OWNER" -g "$GROUP" -m 0750 \
  "$AGENT_DIR/scripts" "$DATA_DIR" "$DATA_DIR/replay-inbox"

# O zip pode ser extraido direto em /opt/jojo-hbr2-agent. Nesse caso origem e
# destino sao a mesma pasta: nao copiar src nem o script por cima deles mesmos.
if [[ "$SOURCE_DIR" == "$AGENT_DIR" ]]; then
  echo "Arquivos ja estao em $AGENT_DIR; pulando copia de src/scripts."
else
  install -d -o "$OWNER" -g "$GROUP" -m 0750 "$AGENT_DIR/src"
  cp -a "$SOURCE_DIR/src/." "$AGENT_DIR/src/"
  install -o "$OWNER" -g "$GROUP" -m 0640 \
    "$SOURCE_DIR/scripts/ingest-thor-replays.mjs" "$AGENT_DIR/scripts/"
fi

# pako 1.0.11 (parser HBR2 do repo) — pequeno, só se faltar
if [[ ! -d "$AGENT_DIR/node_modules/pako" ]]; then
  (cd "$AGENT_DIR" && npm install --no-save --ignore-scripts pako@1.0.11)
fi

chown -R "$OWNER:$GROUP" "$AGENT_DIR/src" "$AGENT_DIR/scripts"
if [[ -d "$AGENT_DIR/node_modules" ]]; then
  chown -R "$OWNER:$GROUP" "$AGENT_DIR/node_modules"
fi
chmod 0640 "$AGENT_DIR/scripts/ingest-thor-replays.mjs"
if [[ -f "$DATA_DIR/replays-103.rar" ]]; then
  chown "$OWNER:$GROUP" "$DATA_DIR/replays-103.rar"
  chmod 0640 "$DATA_DIR/replays-103.rar"
fi

install -m 0644 "$SOURCE_DIR/deploy/systemd/jojo-thor-replay-ingest.service" "$SYSTEMD_DIR/"
install -m 0644 "$SOURCE_DIR/deploy/systemd/jojo-thor-replay-ingest.timer" "$SYSTEMD_DIR/"
node --check "$AGENT_DIR/scripts/ingest-thor-replays.mjs"
systemctl daemon-reload
systemctl enable --now jojo-thor-replay-ingest.timer
echo "Ingest instalado: timer 00:20 America/Sao_Paulo (Persistent), RAM teto 320M, checkpoint por arquivo."
if [[ -f "$DATA_DIR/replays-103.rar" ]]; then
  echo ".rar encontrado em $DATA_DIR/replays-103.rar"
else
  echo "Falta o .rar em $DATA_DIR/replays-103.rar"
fi
echo "Rodar agora sem esperar: sudo systemctl start jojo-thor-replay-ingest.service"
echo "Acompanhar: sudo journalctl -u jojo-thor-replay-ingest.service -f"
echo "Relatório: $DATA_DIR/thor-ingest-report.json — modelo ativo NÃO é tocado; memória cresce e os geradores das 18h usam."
