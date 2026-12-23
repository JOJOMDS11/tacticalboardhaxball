#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Execute com sudo: sudo bash deploy/update-rooms-runtime.sh"
  exit 1
fi

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "${SCRIPT_DIR}/.." && pwd)"
APP_DIR="${JOJO_ROOMS_APP_DIR:-/opt/jojo-haxball-rooms}"
SERVICE="jojo-haxball-rooms.service"
SOURCE="${REPO_ROOT}/server/rooms-server.js"
TARGET="${APP_DIR}/server/rooms-server.js"

if [[ ! -f "${SOURCE}" ]]; then
  echo "Não encontrei o novo server/rooms-server.js na cópia limpa do repositório."
  exit 1
fi
if [[ ! -f "${TARGET}" ]]; then
  echo "Não encontrei o runtime instalado em ${TARGET}; não alterei nada."
  exit 1
fi
if ! systemctl cat "${SERVICE}" >/dev/null 2>&1; then
  echo "O serviço ${SERVICE} não está instalado; não alterei nada."
  exit 1
fi

BACKUP_DIR="${APP_DIR}/backups"
install -d -m 0755 "${BACKUP_DIR}" "${APP_DIR}/deploy"
BACKUP="${BACKUP_DIR}/rooms-server.js.backup-$(date +%Y%m%d-%H%M%S)"
cp -a "${TARGET}" "${BACKUP}"
install -m 0644 "${SOURCE}" "${TARGET}"
install -m 0755 "${SCRIPT_DIR}/configure-mercadopago-token.sh" "${APP_DIR}/deploy/configure-mercadopago-token.sh"
install -m 0755 "${SCRIPT_DIR}/configure-donation-email.sh" "${APP_DIR}/deploy/configure-donation-email.sh"
install -m 0755 "${SCRIPT_DIR}/configure-rooms-s3-storage.sh" "${APP_DIR}/deploy/configure-rooms-s3-storage.sh"
install -m 0755 "${SCRIPT_DIR}/apply-rooms-resource-limits.sh" "${APP_DIR}/deploy/apply-rooms-resource-limits.sh"
install -m 0755 "${SCRIPT_DIR}/update-rooms-runtime.sh" "${APP_DIR}/deploy/update-rooms-runtime.sh"

# Let the room server's persistence debounce flush before restarting the process.
sleep 2
if ! systemctl restart "${SERVICE}"; then
  echo "O serviço não reiniciou; restaurando o runtime anterior."
  install -m 0644 "${BACKUP}" "${TARGET}"
  systemctl restart "${SERVICE}" || true
  exit 1
fi

if ! curl --retry 10 --retry-delay 2 --retry-connrefused -fsS http://127.0.0.1:3400/health; then
  echo
  echo "O health check falhou. Restaurando o runtime anterior."
  install -m 0644 "${BACKUP}" "${TARGET}"
  systemctl restart "${SERVICE}" || true
  echo "Backup restaurado: ${BACKUP}"
  journalctl -u "${SERVICE}" -n 60 --no-pager || true
  exit 1
fi

echo
echo "Runtime atualizado e health check OK."
echo "Backup anterior: ${BACKUP}"
echo "Nenhum dado de sala foi removido."
