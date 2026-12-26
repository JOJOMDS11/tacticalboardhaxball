#!/usr/bin/env bash
# Ativa o coletor TheHax e o worker HBR2 já instalados no VPS.
# Não baixa nem sobrescreve código da aplicação: valida a integração local antes de iniciar.
set -Eeuo pipefail

COLLECTOR_DIR="/opt/robo-replays"
COLLECTOR="$COLLECTOR_DIR/robo.js"
QUEUE_MODULE="$COLLECTOR_DIR/fila.js"
QUEUE_DIR="$COLLECTOR_DIR/fila"
HBR2_WORKER="/opt/jojo-hbr2-agent/worker/hbr2-tactical-agent.mjs"
HBR2_SERVICE="jojo-hbr2-agent.service"
COLLECTOR_SERVICE="robo-replays.service"
COLLECTOR_UNIT="/etc/systemd/system/$COLLECTOR_SERVICE"
NODE="/usr/bin/node"

die() {
  echo "ERRO: $*" >&2
  exit 1
}

[[ "$(id -u)" -eq 0 ]] || die "execute como root: sudo bash ativar-robos-hbr2.sh"
[[ -x "$NODE" ]] || die "Node não encontrado em $NODE"
id ubuntu >/dev/null 2>&1 || die "usuário ubuntu não encontrado"
getent group jojo-hbr2 >/dev/null || die "grupo jojo-hbr2 não existe"
[[ -f "$COLLECTOR" ]] || die "coletor local ausente: $COLLECTOR"
[[ -f "$QUEUE_MODULE" ]] || die "módulo da fila ausente: $QUEUE_MODULE"
[[ -f "$HBR2_WORKER" ]] || die "worker HBR2 ausente: $HBR2_WORKER"

grep -q "enqueueReplay" "$COLLECTOR" || die "robo.js não contém enqueueReplay; não vou iniciar um coletor que não alimente a fila"
grep -q "processQueueOnce" "$HBR2_WORKER" || die "worker HBR2 não contém processQueueOnce"
grep -q "await processQueueOnce" "$HBR2_WORKER" || die "loop principal do HBR2 não consome a fila"
grep -q "enqueueReplay" "$QUEUE_MODULE" || die "fila.js não exporta/implementa enqueueReplay"

[[ "$(systemctl show -p LoadState --value "$HBR2_SERVICE" 2>/dev/null)" == "loaded" ]] \
  || die "$HBR2_SERVICE não está instalado/carregado"
systemctl show "$HBR2_SERVICE" -p SupplementaryGroups --no-pager \
  | grep -q "jojo-hbr2" \
  || die "$HBR2_SERVICE não recebeu o grupo compartilhado jojo-hbr2"
# Recurso dedicado ao Neural HBR2: teto de 80% de CPU e 420 MiB de RAM.
# O coletor mantém o limite próprio de 35%/384 MiB definido abaixo.
HBR2_LIMITS_DIR="/etc/systemd/system/$HBR2_SERVICE.d"
HBR2_LIMITS_FILE="$HBR2_LIMITS_DIR/zzzz-hbr2-neural-resource-limits.conf"
install -d -o root -g root -m 0755 "$HBR2_LIMITS_DIR"
cat > "$HBR2_LIMITS_FILE" <<'UNIT'
[Service]
CPUQuota=80%
MemoryMax=420M
UNIT
systemctl daemon-reload
# Aplica imediatamente ao cgroup atual sem reiniciar o processo Neural que pode estar processando uma fila.
systemctl set-property --runtime "$HBR2_SERVICE" CPUQuota=80% MemoryMax=420M || die "não foi possível aplicar o limite de 80% CPU / 420 MiB ao Neural HBR2"
NEURAL_CPU_QUOTA="$(systemctl show "$HBR2_SERVICE" -p CPUQuotaPerSecUSec --value --no-pager)"
NEURAL_MEMORY_MAX="$(systemctl show "$HBR2_SERVICE" -p MemoryMax --value --no-pager)"
[[ "$NEURAL_CPU_QUOTA" == "800000" ]] || die "limite CPU do Neural não confirmou 80%: $NEURAL_CPU_QUOTA"
[[ "$NEURAL_MEMORY_MAX" == "440401920" ]] || die "limite de memória do Neural não confirmou 420 MiB: $NEURAL_MEMORY_MAX"

"$NODE" --check "$COLLECTOR"
"$NODE" --check "$QUEUE_MODULE"
"$NODE" --check "$HBR2_WORKER"

# Confirma que o Playwright usado pelo coletor está instalado para o usuário do serviço.
runuser -u ubuntu -- env HOME=/home/ubuntu bash -c \
  'cd /opt/robo-replays && /usr/bin/node -e "require.resolve(\"playwright\")"' \
  >/dev/null 2>&1 \
  || die "Playwright não está resolvendo para ubuntu em /opt/robo-replays"

# Ambos os processos compartilham a fila pelo grupo jojo-hbr2.
install -d -o ubuntu -g jojo-hbr2 -m 2775 "$QUEUE_DIR"
chgrp -R jojo-hbr2 "$QUEUE_DIR"
find "$QUEUE_DIR" -type d -exec chmod 2775 {} +
find "$QUEUE_DIR" -type f -exec chmod g+rw {} +

# O HBR2 usa ProtectSystem=strict. Libera somente a pasta compartilhada da fila.
HBR2_DROPIN="/etc/systemd/system/$HBR2_SERVICE.d/override.conf"
install -d -o root -g root -m 0755 "$(dirname "$HBR2_DROPIN")"
touch "$HBR2_DROPIN"
if ! grep -qxF 'ReadWritePaths=/opt/robo-replays/fila' "$HBR2_DROPIN"; then
  printf '\nReadWritePaths=/opt/robo-replays/fila\n' >> "$HBR2_DROPIN"
fi

# O coletor roda como ubuntu e recebe jojo-hbr2 como grupo suplementar.
# Limites reduzem o risco de o Chromium competir com o worker num VPS de pouca RAM.
cat > "$COLLECTOR_UNIT" <<'UNIT'
[Unit]
Description=JOJO TheHax Replay Collector (shared HBR2 queue)
Wants=network-online.target
After=network-online.target
StartLimitIntervalSec=300
StartLimitBurst=5

[Service]
Type=simple
User=ubuntu
WorkingDirectory=/opt/robo-replays
Environment=HOME=/home/ubuntu
Environment=PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
SupplementaryGroups=jojo-hbr2
UMask=0002
ExecStart=/usr/bin/node /opt/robo-replays/robo.js
Restart=always
RestartSec=45
TimeoutStopSec=30
KillSignal=SIGINT
Nice=10
CPUQuota=35%
MemoryHigh=300M
MemoryMax=384M
MemorySwapMax=128M

[Install]
WantedBy=multi-user.target
UNIT

systemctl daemon-reload
systemctl enable "$COLLECTOR_SERVICE" >/dev/null

# Mantém o worker existente; não substitui sua configuração nem seus arquivos.
systemctl enable "$HBR2_SERVICE" >/dev/null 2>&1 || \
  echo "AVISO: HBR2 não pôde ser habilitado no boot; vou tentar iniciá-lo agora."

if ! systemctl is-active --quiet "$HBR2_SERVICE"; then
  systemctl start "$HBR2_SERVICE"
fi

sleep 3

if ! systemctl is-active --quiet "$COLLECTOR_SERVICE"; then
  systemctl start "$COLLECTOR_SERVICE"
fi

sleep 5

echo
echo "===== ESTADO DOS DOIS ROBÔS ====="
systemctl show "$COLLECTOR_SERVICE" "$HBR2_SERVICE" \
  -p Id -p LoadState -p ActiveState -p SubState -p MainPID --no-pager

echo
echo "===== PROCESSOS ====="
ps -eo pid,etime,rss,args | grep -E '[r]obo\.js|[h]br2-tactical-agent\.mjs' || true

echo
echo "===== MEMÓRIA ====="
free -h

echo
echo "===== LOGS RECENTES DO COLETOR ====="
journalctl -u "$COLLECTOR_SERVICE" -n 15 --no-pager || true

echo
echo "===== LOGS RECENTES DO HBR2 ====="
journalctl -u "$HBR2_SERVICE" -n 15 --no-pager || true

systemctl is-active --quiet "$COLLECTOR_SERVICE" || die "coletor não ficou ativo; veja os logs acima"
systemctl is-active --quiet "$HBR2_SERVICE" || die "HBR2 não ficou ativo; veja os logs acima"

echo
echo "OK: os dois serviços estão ativos. A fila compartilhada está sendo usada."
