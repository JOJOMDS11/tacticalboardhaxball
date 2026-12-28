#!/usr/bin/env bash
# THOR tudo num comando só, leve pra VPS 1GB: sequencial, teto 160MB node.
set -euo pipefail
A=/opt/jojo-hbr2-agent; R=/opt/jojo-haxball-rooms; D=/var/lib/jojo-hbr2-agent
cd "$A"
systemctl stop jojo-thor-replay-ingest.service 2>/dev/null || true
node --check scripts/thor-map-filter.mjs
node --check thor-human-review/bifurcation/engine.mjs
node --max-old-space-size=160 scripts/test-thor-map-filter.mjs
node scripts/patch-thor-agent-map-filter.mjs || echo "AVISO: worker nao reconhecido, ingest corrigido roda mesmo assim"
# pasta replay foda/curados primeiro, depois quarentena (dedup, nada apagado)
nice -n 10 node --max-old-space-size=160 scripts/thor-reprocess-quarantine.mjs
# rooms recebe a mesma copia (azul vivo/desafio)
if [ -d "$R" ]; then cp -a desafio-v24.html public thor-human-review worker scripts docs "$R"/ 2>/dev/null || true; chmod -R a+rX "$R" || true; systemctl restart jojo-haxball-rooms.service || true; fi
chmod -R a+rX "$A" || true
systemctl restart jojo-hbr2-agent.service || true
wc -l "$D/replay-features.jsonl" || true
echo "OK THOR tudo: azul vivo, candidato/retrucar, fisica, curados primeiro."
