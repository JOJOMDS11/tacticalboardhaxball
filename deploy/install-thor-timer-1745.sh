#!/usr/bin/env bash
# THOR timer novo: 17:45 comeca a gerar avaliacao (5) + bifurcacao (3)
# sem postar; pronto antes, espera e posta 18:00 em ponto (+ diario);
# geracao passou das 18:00, posta na hora que ficar pronto.
# Substitui jojo-thor-daily-challenge.timer (18:00),
# jojo-thor-bifurcation.timer (18:05) e thor-diary.timer (18:00), que
# ficam instalados e DESLIGADOS (rollback = enable --now nos tres e
# disable --now thor-1745.timer). Absorcao 04:00, desafio publico
# 22:30/00:00, estudo 24h e model-cycle nao mudam.
set -euo pipefail
A=/opt/jojo-hbr2-agent
cd "$A"
node --check scripts/thor-1745-gerar-18h-postar.mjs
node --check thor-human-review/server/coletar-nomes-hbr2.mjs
node scripts/thor-1745-gerar-18h-postar.mjs --dry-run
cp -a deploy/systemd/thor-1745.timer deploy/systemd/thor-1745.service /etc/systemd/system/
systemctl daemon-reload
# Timers antigos de geracao/postagem das 18h: desligados pra nao duplicar.
for u in jojo-thor-daily-challenge.timer jojo-thor-bifurcation.timer thor-diary.timer; do
  systemctl disable --now "$u" 2>/dev/null || true
  echo "$u: $(systemctl is-enabled "$u" 2>/dev/null || echo nao-encontrado) (desligado, rollback possivel)"
done
# Stamp do Persistent: instalar depois das 17:45 NAO dispara catch-up
# hoje (hoje ja rodou/esta rodando no esquema velho). Vale de amanha.
mkdir -p /var/lib/systemd/timers
touch /var/lib/systemd/timers/stamp-thor-1745.timer
systemctl enable --now thor-1745.timer
systemctl list-timers --no-pager thor-1745.timer thor-absorption.timer \
  thor-challenges-prepare.timer thor-challenges-post.timer || true
chmod -R a+rX "$A" || true
chmod 600 "$A/thor-schedule.env" 2>/dev/null || true
echo "RESUMO: thor-1745.timer ligado (17:45 coleta nomes HBRA limite/cache + gera, 18:00 posta + diario nomes atualizados); antigos 18:00/18:05 desligados"
echo "Pra forcar hoje na mao (idempotente, posta ja): sudo systemctl start thor-1745.service"
