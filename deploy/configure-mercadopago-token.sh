#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Execute com sudo: sudo bash deploy/configure-mercadopago-token.sh"
  exit 1
fi

SERVICE="jojo-haxball-rooms.service"
SECRET_DIR="/etc/jojo-haxball-rooms"
SECRET_FILE="${SECRET_DIR}/mercadopago.env"
DROPIN_DIR="/etc/systemd/system/${SERVICE}.d"
DROPIN_FILE="${DROPIN_DIR}/20-mercadopago.conf"
ENDPOINT="https://18.116.232.141.sslip.io"

if [[ ! -t 0 && ! -r /dev/tty ]]; then
  echo "Este script precisa de um terminal interativo para ler o token com segurança."
  exit 1
fi

printf "Access Token de PRODUÇÃO do Mercado Pago (a entrada ficará oculta): "
IFS= read -r -s TOKEN </dev/tty
printf "\n"

if [[ ! "${TOKEN}" =~ ^APP_USR-[A-Za-z0-9_-]{20,}$ ]]; then
  unset TOKEN
  echo "Formato inválido. Confira se copiou o Access Token de PRODUÇÃO (prefixo APP_USR-)."
  exit 1
fi

install -d -o root -g root -m 0750 "${SECRET_DIR}"
install -d -o root -g root -m 0755 "${DROPIN_DIR}"
if [[ -f "${SECRET_FILE}" ]]; then
  cp -a "${SECRET_FILE}" "${SECRET_FILE}.backup-$(date +%Y%m%d-%H%M%S)"
fi

umask 077
TEMP_SECRET="$(mktemp)"
if [[ -f "${SECRET_FILE}" ]]; then
  grep -E '^(MERCADOPAGO_PAYER_EMAIL|DONATION_NOTIFICATION_EMAIL|RESEND_API_KEY|DONATION_EMAIL_FROM)=' "${SECRET_FILE}" > "${TEMP_SECRET}" || true
fi
printf 'MERCADOPAGO_ACCESS_TOKEN=%s\n' "${TOKEN}" > "${TEMP_SECRET}.new"
cat "${TEMP_SECRET}" >> "${TEMP_SECRET}.new"
install -o root -g root -m 0600 "${TEMP_SECRET}.new" "${SECRET_FILE}"
rm -f "${TEMP_SECRET}" "${TEMP_SECRET}.new"
unset TOKEN
chown root:root "${SECRET_FILE}"
chmod 0600 "${SECRET_FILE}"

cat > "${DROPIN_FILE}" <<EOF
[Service]
EnvironmentFile=-${SECRET_FILE}
EOF
chown root:root "${DROPIN_FILE}"
chmod 0644 "${DROPIN_FILE}"

systemctl daemon-reload
systemctl restart "${SERVICE}"

echo "Verificando o servidor..."
for attempt in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3400/health >/dev/null; then break; fi
  sleep 2
done

CONFIG="$(curl --retry 5 --retry-delay 2 --retry-connrefused -fsS "${ENDPOINT}/api/donations/pix/config")"
if [[ "${CONFIG}" != *'"enabled":true'* ]]; then
  echo "O serviço reiniciou, mas o PIX ainda não apareceu como habilitado."
  echo "${CONFIG}"
  exit 1
fi

echo "PIX personalizado habilitado no backend."
echo "O Access Token está armazenado fora do projeto, com permissão 0600."
