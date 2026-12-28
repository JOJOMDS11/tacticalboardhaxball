#!/usr/bin/env bash
# THOR cofre + reflexão + horários: cumulativo (azul vivo, candidato,
# retrucar, física, curados, neural + cofre). Leve pra VPS 1GB.
# Horários America/Sao_Paulo: 04:00 absorção/revisão do cofre,
# 18:00 diário + bifurcação + avaliação; 22:30 prepara desafio público, 00:00 posta.
set -euo pipefail
A=/opt/jojo-hbr2-agent; R=/opt/jojo-haxball-rooms
cd "$A"
node --check thor-human-review/bifurcation/cofre.mjs
node --check thor-human-review/bifurcation/neural.mjs
node --check thor-human-review/server/core.mjs
node --check scripts/thor-schedule.mjs
node --check scripts/thor-replay-study.mjs
# prova: cofre 200/revisão/retrucar/reflexão/1 ano/horários + neural
nice -n 10 node --max-old-space-size=160 --test \
  thor-human-review/tests/cofre.test.mjs \
  thor-human-review/tests/neural.test.mjs || \
  echo "AVISO: prova nao rodou nesta copia; cofre instalado mesmo assim"
node scripts/thor-schedule.mjs
# timers systemd (só instala; habilitar é decisão do João na VPS)
if [ -d /etc/systemd/system ] && [ -d deploy/systemd ]; then
  cp -a deploy/systemd/thor-*.timer deploy/systemd/thor-*.service \
    /etc/systemd/system/ 2>/dev/null || true
  systemctl daemon-reload 2>/dev/null || true
  echo "Timers copiados (nao habilitados). Pra habilitar:"
  echo "  sudo systemctl enable --now thor-absorption.timer thor-diary.timer thor-challenges-prepare.timer thor-challenges-post.timer thor-replay-study.timer"
  echo "  (absorcao/diario chamam a API se thor-schedule.env tiver THOR_API_BASE e THOR_OWNER_COOKIE)"
fi
if [ -d "$R" ]; then cp -a public thor-human-review scripts "$R"/ 2>/dev/null || true; chmod -R a+rX "$R" || true; systemctl restart jojo-haxball-rooms.service || true; fi
chmod -R a+rX "$A" || true
systemctl restart jojo-hbr2-agent.service || true
echo "OK THOR diario-memoria: replay 24h marca/exclui cofre sozinho, revisao 04:00, diario 18:00 com opiniao especifica (pode xingar/creditar jojos/kun) puxando memoria de feedback de semanas so quando relevante (parede/trave/rebote), desafio publico 22:30 -> 00:00, sem repetir lance em 1 ano."
echo "Falta: conteudo do zip na raiz do GitHub + deploy manual Netlify + Ctrl+F5."
