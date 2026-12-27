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
SOURCE_RANKING="${REPO_ROOT}/server/challenge-ranking-store.js"
SOURCE_HBR2_ENGINE="${REPO_ROOT}/worker/hbr2-challenge-engine.mjs"
SOURCE_HBR2_TECHNIQUE="${REPO_ROOT}/worker/hbr2-technical-learning.mjs"
TARGET="${APP_DIR}/server/rooms-server.js"
TARGET_RANKING="${APP_DIR}/server/challenge-ranking-store.js"
TARGET_HBR2_ENGINE="${APP_DIR}/worker/hbr2-challenge-engine.mjs"
TARGET_HBR2_TECHNIQUE="${APP_DIR}/worker/hbr2-technical-learning.mjs"

# When this script runs from the installed app directory, its source and target are
# the same files. Fetch a clean copy of the requested branch so we can back up
# the installed runtime before replacing it.
if [[ "${SOURCE}" == "${TARGET}" || "${SOURCE_RANKING}" == "${TARGET_RANKING}" || "${SOURCE_HBR2_ENGINE}" == "${TARGET_HBR2_ENGINE}" || "${SOURCE_HBR2_TECHNIQUE}" == "${TARGET_HBR2_TECHNIQUE}" ]]; then
  command -v git >/dev/null 2>&1 || {
    echo "Git não foi encontrado; instale Git para atualizar o runtime."
    exit 1
  }
  TEMP_SOURCE_DIR="$(mktemp -d /tmp/jojo-haxball-runtime-update.XXXXXX)"
  trap 'rm -rf "${TEMP_SOURCE_DIR}"' EXIT
  BRANCH="${ROOMS_BRANCH:-main}"
  if ! git clone --quiet --depth 1 --single-branch --branch "${BRANCH}" https://github.com/JOJOMDS11/tacticalboardhaxball.git "${TEMP_SOURCE_DIR}/repo"; then
    echo "Não foi possível baixar a branch ${BRANCH}; nenhum arquivo do runtime foi alterado."
    exit 1
  fi
  REPO_ROOT="${TEMP_SOURCE_DIR}/repo"
  SCRIPT_DIR="${REPO_ROOT}/deploy"
  SOURCE="${REPO_ROOT}/server/rooms-server.js"
  SOURCE_RANKING="${REPO_ROOT}/server/challenge-ranking-store.js"
  SOURCE_HBR2_ENGINE="${REPO_ROOT}/worker/hbr2-challenge-engine.mjs"
  SOURCE_HBR2_TECHNIQUE="${REPO_ROOT}/worker/hbr2-technical-learning.mjs"
fi

if [[ ! -f "${SOURCE}" || ! -f "${SOURCE_RANKING}" || ! -f "${SOURCE_HBR2_ENGINE}" || ! -f "${SOURCE_HBR2_TECHNIQUE}" ]]; then
  echo "Não encontrei os arquivos atualizados do runtime, ranking e motor HBR2 na cópia limpa do repositório."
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

HBR2_DATA_DIR="${HBR2_AGENT_DATA_DIR:-/var/lib/jojo-hbr2-agent}"
if [[ -d "${HBR2_DATA_DIR}" ]]; then
  command -v setfacl >/dev/null 2>&1 || {
    echo "Instale o pacote acl: sudo apt-get install -y acl"
    exit 1
  }
  setfacl -m u:www-data:--x -m d:u:www-data:r-- "${HBR2_DATA_DIR}"
  if [[ -f "${HBR2_DATA_DIR}/tactical-knowledge.json" ]]; then
    setfacl -m u:www-data:r-- "${HBR2_DATA_DIR}/tactical-knowledge.json"
  fi
fi


BACKUP_DIR="${APP_DIR}/backups"
install -d -m 0755 "${BACKUP_DIR}" "${APP_DIR}/deploy"
BACKUP="${BACKUP_DIR}/rooms-server.js.backup-$(date +%Y%m%d-%H%M%S)"
BACKUP_RANKING="${BACKUP_DIR}/challenge-ranking-store.js.backup-$(date +%Y%m%d-%H%M%S)"
BACKUP_HBR2_ENGINE="${BACKUP_DIR}/hbr2-challenge-engine.mjs.backup-$(date +%Y%m%d-%H%M%S)"
BACKUP_HBR2_TECHNIQUE="${BACKUP_DIR}/hbr2-technical-learning.mjs.backup-$(date +%Y%m%d-%H%M%S)"
if [[ -f "${TARGET_RANKING}" ]]; then cp -a "${TARGET_RANKING}" "${BACKUP_RANKING}"; fi
if [[ -f "${TARGET_HBR2_ENGINE}" ]]; then cp -a "${TARGET_HBR2_ENGINE}" "${BACKUP_HBR2_ENGINE}"; fi
if [[ -f "${TARGET_HBR2_TECHNIQUE}" ]]; then cp -a "${TARGET_HBR2_TECHNIQUE}" "${BACKUP_HBR2_TECHNIQUE}"; fi
cp -a "${TARGET}" "${BACKUP}"
install -d -m 0755 "$(dirname "${TARGET_HBR2_ENGINE}")"
install -m 0644 "${SOURCE}" "${TARGET}"
install -m 0644 "${SOURCE_RANKING}" "${TARGET_RANKING}"
install -m 0644 "${REPO_ROOT}/server/community-challenge-store.js" "${APP_DIR}/server/community-challenge-store.js"
install -m 0644 "${SOURCE_HBR2_ENGINE}" "${TARGET_HBR2_ENGINE}"
install -m 0644 "${SOURCE_HBR2_TECHNIQUE}" "${TARGET_HBR2_TECHNIQUE}"
install -m 0755 "${SCRIPT_DIR}/configure-mercadopago-token.sh" "${APP_DIR}/deploy/configure-mercadopago-token.sh"
install -m 0755 "${SCRIPT_DIR}/configure-donation-email.sh" "${APP_DIR}/deploy/configure-donation-email.sh"
install -m 0755 "${SCRIPT_DIR}/configure-challenge-google-login.sh" "${APP_DIR}/deploy/configure-challenge-google-login.sh"
install -m 0755 "${SCRIPT_DIR}/configure-rooms-s3-storage.sh" "${APP_DIR}/deploy/configure-rooms-s3-storage.sh"
install -m 0755 "${SCRIPT_DIR}/apply-rooms-resource-limits.sh" "${APP_DIR}/deploy/apply-rooms-resource-limits.sh"
install -m 0755 "${SCRIPT_DIR}/update-rooms-runtime.sh" "${APP_DIR}/deploy/update-rooms-runtime.sh"

# Let the room server's persistence debounce flush before restarting the process.
sleep 2
if ! systemctl restart "${SERVICE}"; then
  echo "O serviço não reiniciou; restaurando o runtime anterior."
  install -m 0644 "${BACKUP}" "${TARGET}"
  if [[ -f "${BACKUP_RANKING}" ]]; then install -m 0644 "${BACKUP_RANKING}" "${TARGET_RANKING}"; else rm -f "${TARGET_RANKING}"; fi
  if [[ -f "${BACKUP_HBR2_ENGINE}" ]]; then install -m 0644 "${BACKUP_HBR2_ENGINE}" "${TARGET_HBR2_ENGINE}"; else rm -f "${TARGET_HBR2_ENGINE}"; fi
  if [[ -f "${BACKUP_HBR2_TECHNIQUE}" ]]; then install -m 0644 "${BACKUP_HBR2_TECHNIQUE}" "${TARGET_HBR2_TECHNIQUE}"; else rm -f "${TARGET_HBR2_TECHNIQUE}"; fi
  systemctl restart "${SERVICE}" || true
  exit 1
fi

if ! curl --retry 10 --retry-delay 2 --retry-connrefused -fsS http://127.0.0.1:3400/health; then
  echo
  echo "O health check falhou. Restaurando o runtime anterior."
  install -m 0644 "${BACKUP}" "${TARGET}"
  if [[ -f "${BACKUP_RANKING}" ]]; then install -m 0644 "${BACKUP_RANKING}" "${TARGET_RANKING}"; else rm -f "${TARGET_RANKING}"; fi
  if [[ -f "${BACKUP_HBR2_ENGINE}" ]]; then install -m 0644 "${BACKUP_HBR2_ENGINE}" "${TARGET_HBR2_ENGINE}"; else rm -f "${TARGET_HBR2_ENGINE}"; fi
  systemctl restart "${SERVICE}" || true
  echo "Backup restaurado: ${BACKUP}"
  journalctl -u "${SERVICE}" -n 60 --no-pager || true
  exit 1
fi

# Install the separate daily tactical-model job only after the Rooms runtime is healthy.
HBR2_AGENT_DIR="${HBR2_AGENT_DIR:-/opt/jojo-hbr2-agent}"
if [[ -f "${REPO_ROOT}/deploy/install-hbr2-model-cycle.sh" ]]; then
  HBR2_SOURCE_DIR="${REPO_ROOT}" HBR2_APP_DIR="${APP_DIR}" HBR2_AGENT_DIR="${HBR2_AGENT_DIR}" HBR2_AGENT_DATA_DIR="${HBR2_DATA_DIR}" \
    bash "${REPO_ROOT}/deploy/install-hbr2-model-cycle.sh"
else
  echo "ERRO: instalador do ciclo diário HBR2 não encontrado em ${REPO_ROOT}/deploy."
  exit 1
fi

echo
echo "Runtime atualizado e health check OK."
echo "Backup anterior: ${BACKUP}"
echo "Nenhum dado de sala foi removido."
