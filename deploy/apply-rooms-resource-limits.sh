#!/usr/bin/env bash
set -euo pipefail
umask 077

SERVICE="\${ROOMS_SYSTEMD_SERVICE:-jojo-haxball-rooms.service}"
HEALTH_URL="\${ROOMS_HEALTH_URL:-http://127.0.0.1:3400/health}"
DROPIN_DIR="/etc/systemd/system/\${SERVICE}.d"
LIMITS_FILE="\${DROPIN_DIR}/limits.conf"
STAMP="$(date -u +%Y%m%d-%H%M%S)"
BACKUP=""
TMP=""

if [[ "\${EUID}" -ne 0 ]]; then
  echo "Execute como root: sudo bash deploy/apply-rooms-resource-limits.sh" >&2
  exit 1
fi
command -v systemctl >/dev/null 2>&1 || { echo "systemctl não encontrado." >&2; exit 1; }
command -v curl >/dev/null 2>&1 || { echo "curl não encontrado." >&2; exit 1; }
systemctl is-active --quiet "\${SERVICE}" || { echo "O serviço \${SERVICE} não está ativo; nenhuma alteração foi feita." >&2; exit 1; }

install -d -m 0755 "\${DROPIN_DIR}"
if [[ -f "\${LIMITS_FILE}" ]]; then
  BACKUP="\${LIMITS_FILE}.backup-\${STAMP}"
  install -m 0600 "\${LIMITS_FILE}" "\${BACKUP}"
fi

rollback() {
  echo "Falha na aplicação. Restaurando o drop-in anterior..." >&2
  if [[ -n "\${BACKUP}" && -f "\${BACKUP}" ]]; then
    install -m 0644 "\${BACKUP}" "\${LIMITS_FILE}"
  else
    rm -f "\${LIMITS_FILE}"
  fi
  systemctl daemon-reload || true
  systemctl restart "\${SERVICE}" || true
}

TMP="$(mktemp "\${DROPIN_DIR}/.limits.conf.XXXXXX")"
trap '[[ -z "\${TMP}" ]] || rm -f "\${TMP}"' EXIT
cat > "\${TMP}" <<'EOF'
[Service]
MemoryHigh=192M
MemoryMax=256M
CPUQuota=100%
TasksMax=64
LimitNOFILE=256
EOF
chmod 0644 "\${TMP}"
mv -f "\${TMP}" "\${LIMITS_FILE}"
TMP=""

systemctl daemon-reload
# Allow the room server's 350 ms persistence debounce to flush before the restart.
sleep 2
if ! systemctl restart "\${SERVICE}"; then
  rollback
  exit 1
fi

for attempt in $(seq 1 30); do
  if curl -fsS --max-time 2 "\${HEALTH_URL}" | grep -Eq '"ok"[[:space:]]*:[[:space:]]*true'; then
    echo "Limites do systemd aplicados e health check OK."
    if [[ -n "\${BACKUP}" ]]; then
      echo "Backup do drop-in anterior: \${BACKUP}"
    else
      echo "Não havia drop-in anterior; o arquivo limits.conf pode ser removido manualmente para reverter."
    fi
    echo "Nenhum dado de sala foi removido."
    exit 0
  fi
  sleep 1
done

rollback
echo "Health check falhou. Confira o serviço e os logs do systemd." >&2
exit 1
