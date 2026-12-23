#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Execute com sudo: sudo bash deploy/configure-donation-email.sh"
  exit 1
fi

SECRET_DIR="/etc/jojo-haxball-rooms"
SECRET_FILE="${SECRET_DIR}/mercadopago.env"
SERVICE="jojo-haxball-rooms.service"

read -r -p "Seu e-mail para receber avisos de PIX aprovado: " RECIPIENT
if [[ ! "${RECIPIENT}" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; then
  echo "E-mail inválido."
  exit 1
fi

printf "Chave API do Resend (entrada oculta): "
IFS= read -r -s RESEND_KEY </dev/tty
printf "\n"
if [[ ! "${RESEND_KEY}" =~ ^re_[A-Za-z0-9_-]{10,}$ ]]; then
  unset RESEND_KEY
  echo "Chave inválida. Use uma API key do Resend (prefixo re_)."
  exit 1
fi

read -r -p "E-mail remetente verificado no Resend (ex.: doacoes@seudominio.com): " SENDER
if [[ ! "${SENDER}" =~ ^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$ ]]; then
  unset RESEND_KEY
  echo "Remetente inválido. Informe um endereço verificado no Resend."
  exit 1
fi

install -d -o root -g root -m 0750 "${SECRET_DIR}"
TMP="$(mktemp)"
trap 'rm -f "${TMP}"; unset RESEND_KEY' EXIT
if [[ -f "${SECRET_FILE}" ]]; then
  cp -a "${SECRET_FILE}" "${SECRET_FILE}.backup-$(date +%Y%m%d-%H%M%S)"
  grep -vE '^(MERCADOPAGO_PAYER_EMAIL|DONATION_NOTIFICATION_EMAIL|RESEND_API_KEY|DONATION_EMAIL_FROM)=' "${SECRET_FILE}" > "${TMP}" || true
fi
{
  cat "${TMP}"
  printf 'MERCADOPAGO_PAYER_EMAIL=%s\n' "${RECIPIENT}"
  printf 'DONATION_NOTIFICATION_EMAIL=%s\n' "${RECIPIENT}"
  printf 'RESEND_API_KEY=%s\n' "${RESEND_KEY}"
  printf 'DONATION_EMAIL_FROM=%s\n' "${SENDER}"
} > "${TMP}.new"
install -o root -g root -m 0600 "${TMP}.new" "${SECRET_FILE}"
rm -f "${TMP}.new"
unset RESEND_KEY RECIPIENT SENDER

systemctl restart "${SERVICE}"
for attempt in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3400/health >/dev/null; then break; fi
  sleep 2
done
CONFIG="$(curl --retry 5 --retry-delay 2 --retry-connrefused -fsS https://18.116.232.141.sslip.io/api/donations/pix/config)"
if [[ "${CONFIG}" != *'"notificationEmailConfigured":true'* || "${CONFIG}" != *'"payerEmailFallbackConfigured":true'* ]]; then
  echo "O serviço reiniciou, mas a configuração do e-mail não foi confirmada."
  echo "${CONFIG}"
  exit 1
fi
echo "E-mail de recebimento configurado. Credenciais salvas fora do repositório com permissão 0600."
