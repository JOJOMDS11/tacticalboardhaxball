#!/usr/bin/env bash
# Um comando: corrige filtro de mapa no agente, reprocessa quarentena com
# curados primeiro e reinicia o agente. Backup do worker fica ao lado dele.
set -euo pipefail
AGENT_DIR="${HBR2_AGENT_DIR:-/opt/jojo-hbr2-agent}"
DATA_DIR="${THOR_DATA_DIR:-/var/lib/jojo-hbr2-agent}"
cd "$AGENT_DIR"
node --check scripts/thor-map-filter.mjs
node --check scripts/patch-thor-agent-map-filter.mjs
node --check scripts/thor-reprocess-quarantine.mjs
node scripts/test-thor-map-filter.mjs
# 1) filtro do worker da fila (backup automático; sem reconhecer, não altera)
node scripts/patch-thor-agent-map-filter.mjs || \
  echo "AVISO: patch do worker não reconhecido — reprocesso abaixo usa o ingest corrigido mesmo assim."
# 2) curados primeiro, depois quarentena (dedup na memória, nada apagado)
THOR_DATA_DIR="$DATA_DIR" node --max-old-space-size=160 scripts/thor-reprocess-quarantine.mjs
# 3) agente volta com filtro novo
if systemctl list-unit-files jojo-hbr2-agent.service >/dev/null 2>&1; then
  systemctl restart jojo-hbr2-agent.service || true
fi
echo "Memória agora:"
wc -l "$DATA_DIR/replay-features.jsonl" || true
echo "OK: aceito por física/dimensões/jogadores, não pelo nome; curados furam a fila."
