#!/usr/bin/env bash
set -euo pipefail

# Dedicated AWS EC2 endpoint using the reserved Elastic IP.
EXPECTED_PUBLIC_IP="18.116.232.141"
ROOMS_HOST="${EXPECTED_PUBLIC_IP}.sslip.io"
WEB_ORIGINS="https://haxballboard.netlify.app,https://tacticalboardhaxball.netlify.app"
SERVICE="jojo-haxball-rooms.service"
CADDYFILE="/etc/caddy/Caddyfile"
DROPIN_DIR="/etc/systemd/system/${SERVICE}.d"
DROPIN_FILE="${DROPIN_DIR}/10-public-origin.conf"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Execute com sudo: sudo bash deploy/configure-rooms-public-endpoint.sh"
  exit 1
fi

for command in curl caddy systemctl; do
  command -v "${command}" >/dev/null 2>&1 || {
    echo "Comando obrigatório não encontrado: ${command}"
    exit 1
  }
done

if ! systemctl is-active --quiet "${SERVICE}"; then
  echo "O serviço ${SERVICE} não está ativo. Instale/inicie o servidor de salas primeiro."
  exit 1
fi

if ! systemctl is-active --quiet caddy; then
  echo "Caddy não está ativo. Verifique a instalação do Caddy antes de continuar."
  exit 1
fi

CURRENT_PUBLIC_IP="$(curl -4 -fsS https://api.ipify.org)"
if [[ "${CURRENT_PUBLIC_IP}" != "${EXPECTED_PUBLIC_IP}" ]]; then
  echo "IP público desta VPS: ${CURRENT_PUBLIC_IP}"
  echo "O endpoint preparado aponta para ${EXPECTED_PUBLIC_IP}.sslip.io."
  echo "Por segurança, não alterei o Caddy. Atualize .env.production e este script se o IP mudou."
  exit 1
fi

if [[ ! -f "${CADDYFILE}" ]]; then
  echo "Caddyfile não encontrado em ${CADDYFILE}."
  exit 1
fi

curl --fail --silent http://127.0.0.1:3400/health >/dev/null || {
  echo "O servidor de salas não respondeu em http://127.0.0.1:3400/health."
  exit 1
}

if ! grep -Fq "${ROOMS_HOST} {" "${CADDYFILE}"; then
  cp -a "${CADDYFILE}" "${CADDYFILE}.backup-rooms-$(date +%Y%m%d-%H%M%S)"
  cat >> "${CADDYFILE}" <<EOF

# JOJO Haxball shared rooms — HTTPS via sslip.io
${ROOMS_HOST} {
    reverse_proxy 127.0.0.1:3400
}
EOF
fi

install -d -m 0755 "${DROPIN_DIR}"
cat > "${DROPIN_FILE}" <<EOF
[Service]
Environment="ROOMS_ALLOWED_ORIGINS=${WEB_ORIGINS}"
EOF

caddy validate --config "${CADDYFILE}" --adapter caddyfile
systemctl daemon-reload
systemctl restart "${SERVICE}"
systemctl reload caddy

echo "Aguardando o HTTPS e o certificado..."
for attempt in $(seq 1 20); do
  if curl --fail --silent --show-error "https://${ROOMS_HOST}/health"; then
    echo
    echo "Endpoint de salas pronto: https://${ROOMS_HOST}"
    exit 0
  fi
  sleep 3
done

echo "O proxy foi configurado, mas o teste HTTPS ainda falhou."
echo "Verifique se as portas TCP 80 e 443 estão abertas no firewall da VPS e no firewall da nuvem."
journalctl -u caddy -n 40 --no-pager || true
exit 1
