#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Execute com sudo: sudo bash deploy/configure-challenge-google-login.sh CLIENT_ID"
  exit 1
fi

CLIENT_ID="${1:-}"
if [[ ! "${CLIENT_ID}" =~ ^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$ ]]; then
  echo "Informe o OAuth Client ID do tipo Web criado no Google Cloud."
  echo "Exemplo de formato: 1234567890-abcdef.apps.googleusercontent.com"
  exit 1
fi

SERVICE="jojo-haxball-rooms.service"
DROPIN_DIR="/etc/systemd/system/${SERVICE}.d"
DROPIN_FILE="${DROPIN_DIR}/30-challenge-google.conf"

if ! systemctl cat "${SERVICE}" >/dev/null 2>&1; then
  echo "Serviço ${SERVICE} não encontrado; não alterei nada."
  exit 1
fi

install -d -m 0755 "${DROPIN_DIR}"
if [[ -f "${DROPIN_FILE}" ]]; then
  cp -a "${DROPIN_FILE}" "${DROPIN_FILE}.backup-$(date +%Y%m%d-%H%M%S)"
fi
printf '[Service]\nEnvironment="GOOGLE_CLIENT_ID=%s"\n' "${CLIENT_ID}" > "${DROPIN_FILE}"
chmod 0644 "${DROPIN_FILE}"

systemctl daemon-reload
systemctl restart "${SERVICE}"
if ! curl --retry 10 --retry-delay 2 --retry-connrefused -fsS http://127.0.0.1:3400/health; then
  echo
  echo "Health check falhou. Verifique o serviço antes de continuar."
  journalctl -u "${SERVICE}" -n 40 --no-pager || true
  exit 1
fi

echo
echo "Login Google opcional habilitado no servidor. O modo visitante continua disponível."
