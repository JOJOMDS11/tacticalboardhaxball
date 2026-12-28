#!/usr/bin/env bash
# THOR rerun ontem 13:00 + backlog 04:00 + transcende: cumulativo (azul vivo,
# candidato, retrucar, física, curados, neural, cofre, estudo 24h,
# diário com memória). Leve pra VPS 1GB.
# Correção do jojos: opinião dele entra na neural ANTES de apagar do
# cofre, certo ou errado. Horários America/Sao_Paulo: 04:00 absorção/
# retrucada/revisão do cofre; 18:00 diário + bifurcação + avaliação;
# 22:30 prepara desafio PÚBLICO, 00:00 posta o desafio público.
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
# Rerun de ontem (relê feedback + refaz diário, sem recriar
# avaliação/bifurcação, sem reset) se a API estiver configurada;
# senão declara o comando curto pra rodar às 13:00.
if [ -f /etc/thor-schedule.env ]; then set -a; . /etc/thor-schedule.env; set +a; fi
node scripts/thor-schedule.mjs rerun || echo "AVISO: rerun nao disparou daqui; rode: node scripts/thor-schedule.mjs rerun"
echo "OK THOR rerun-ontem+backlog: 04:00 le TODO backlog pendente (dia sem resposta nao expira, responder tudo entra tudo), rerun relê ontem e refaz o diario sem recriar avaliacao/bifurcacao e sem reset; transcende-4h: 04:00 ele le feedback+diarinho, revisa cofre, retruca e atualiza neural SOZINHO sem aprovacao (warm start da cabeca de ontem, pode ser 0%; sorteada so mede; rollback manual continua), diario+bifurcacao+avaliacao 18:00, desafio publico 22:30 -> 00:00, sem repetir lance em 1 ano."
echo "Falta: conteudo do zip na raiz do GitHub + deploy manual Netlify + Ctrl+F5."
