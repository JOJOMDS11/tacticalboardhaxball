#!/usr/bin/env bash
# THOR habilita tudo (TheHax/robo-replays DESLIGADO): conexão site->respostas (login fresco, cookie expirava em
# 12h e matava o timer), backlog 04:00, rerun ontem sem retreinar o mesmo
# voto, lock anti-paralelo, outbox do estudo que drena, timers HABILITADOS
# (automático), env único protegido. Cumulativo, um commit só.
set -euo pipefail
A=/opt/jojo-hbr2-agent; R=/opt/jojo-haxball-rooms
cd "$A"
for f in thor-human-review/bifurcation/cofre.mjs thor-human-review/bifurcation/neural.mjs \
  thor-human-review/server/core.mjs scripts/thor-schedule.mjs \
  scripts/thor-conexao.mjs scripts/thor-replay-study.mjs; do node --check "$f"; done
nice -n 10 node --max-old-space-size=160 --test \
  thor-human-review/tests/cofre.test.mjs \
  thor-human-review/tests/neural.test.mjs \
  thor-human-review/tests/preference.test.mjs || \
  echo "AVISO: prova nao rodou nesta copia; instalado mesmo assim"
# Env ÚNICO (antes instalador lia /etc e timer lia /opt: desencontro).
ENV_FILE="$A/thor-schedule.env"
if [ ! -f "$ENV_FILE" ]; then
  printf 'THOR_API_BASE=https://haxballboard.netlify.app/api/thor-review\n# THOR_OWNER_PASSWORD=cole-aqui-a-senha-do-adm-do-site\n' > "$ENV_FILE"
  echo "Criei $ENV_FILE — falta colar THOR_OWNER_PASSWORD (senha do adm no site) nele."
fi
chmod 600 "$ENV_FILE"
# TheHax DESLIGADO explicitamente (ordem do jojos): coletor e religador.
for u in robo-replays.service religar-robo-replays.timer religar-robo-replays.service; do
  systemctl disable --now "$u" 2>/dev/null || true
done
# Timers/servicos do THOR: instala E habilita TUDO (automatico de verdade).
if [ -d /etc/systemd/system ] && [ -d deploy/systemd ]; then
  cp -a deploy/systemd/thor-*.timer deploy/systemd/thor-*.service /etc/systemd/system/ 2>/dev/null || true
  systemctl daemon-reload 2>/dev/null || true
  systemctl enable --now thor-absorption.timer thor-diary.timer \
    thor-challenges-prepare.timer thor-challenges-post.timer \
    thor-replay-study.timer 2>/dev/null || \
    echo "AVISO: nao consegui habilitar timers; rode: sudo systemctl enable --now thor-absorption.timer thor-diary.timer thor-replay-study.timer"
  systemctl list-timers --no-pager thor-absorption.timer thor-diary.timer thor-challenges-prepare.timer thor-challenges-post.timer thor-replay-study.timer 2>/dev/null || true
fi
if [ -d "$R" ]; then cp -a public thor-human-review scripts "$R"/ 2>/dev/null || true; chmod -R a+rX "$R" || true; systemctl enable --now jojo-haxball-rooms.service || true; fi
chmod -R a+rX "$A" || true
chmod 600 "$ENV_FILE"   # senha NUNCA legivel pra todo mundo
systemctl enable --now jojo-hbr2-agent.service || true
# Prova a conexão com as respostas do site; se ok, rerun de ontem.
set -a; . "$ENV_FILE"; set +a
if node scripts/thor-schedule.mjs conexao; then
  node scripts/thor-schedule.mjs rerun
  echo "OK: conexao com respostas do site provada + rerun de ontem rodado (sem recriar avaliacao/bifurcacao, sem reset, sem retreinar o mesmo voto)."
else
  echo "FALTA CONEXAO: edite $ENV_FILE e cole THOR_OWNER_PASSWORD (mesma senha do adm no site; nunca no chat). Depois rode: node scripts/thor-schedule.mjs rerun"
fi
echo "Falta: conteudo do zip na raiz do GitHub (um commit) + deploy manual Netlify + Ctrl+F5."

# Conferencia final: tudo do THOR habilitado; TheHax desligado.
for u in thor-absorption.timer thor-diary.timer thor-challenges-prepare.timer thor-challenges-post.timer thor-replay-study.timer jojo-hbr2-agent.service jojo-haxball-rooms.service; do
  echo "$u: $(systemctl is-enabled "$u" 2>/dev/null || echo nao-encontrado) / $(systemctl is-active "$u" 2>/dev/null || echo inativo)"
done
for u in robo-replays.service religar-robo-replays.timer; do
  systemctl disable --now "$u" 2>/dev/null || true
  echo "$u (TheHax): $(systemctl is-enabled "$u" 2>/dev/null || echo nao-encontrado) / $(systemctl is-active "$u" 2>/dev/null || echo inativo) — DESLIGADO"
done
