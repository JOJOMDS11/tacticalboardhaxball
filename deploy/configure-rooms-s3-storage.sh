#!/usr/bin/env bash
set -euo pipefail

if [[ "${EUID}" -ne 0 ]]; then
  echo "Execute com sudo: sudo bash deploy/configure-rooms-s3-storage.sh"
  exit 1
fi

SERVICE="jojo-haxball-rooms.service"
DROPIN_DIR="/etc/systemd/system/${SERVICE}.d"
DROPIN_FILE="${DROPIN_DIR}/30-private-s3.conf"

if ! systemctl cat "${SERVICE}" >/dev/null 2>&1; then
  echo "O serviço ${SERVICE} não está instalado."
  exit 1
fi

read -r -p "Nome do bucket S3 privado (criado na AWS): " BUCKET
if [[ ! "${BUCKET}" =~ ^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$ || "${BUCKET}" == *".."* ]]; then
  echo "Nome de bucket inválido."
  exit 1
fi

read -r -p "Região AWS do bucket [us-east-2]: " REGION
REGION="${REGION:-us-east-2}"
if [[ ! "${REGION}" =~ ^[a-z]{2}(-gov)?-[a-z]+-[0-9]+$ ]]; then
  echo "Região AWS inválida."
  exit 1
fi

install -d -o root -g root -m 0755 "${DROPIN_DIR}"
TEMP_FILE="$(mktemp)"
trap 'rm -f "${TEMP_FILE}"' EXIT
cat > "${TEMP_FILE}" <<EOF
[Service]
Environment="ROOMS_S3_BUCKET=${BUCKET}"
Environment="ROOMS_S3_REGION=${REGION}"
EOF
install -o root -g root -m 0644 "${TEMP_FILE}" "${DROPIN_FILE}"

systemctl daemon-reload
systemctl restart "${SERVICE}"

for attempt in $(seq 1 20); do
  if curl -fsS http://127.0.0.1:3400/health >/dev/null; then
    echo
    echo "Bucket ${BUCKET} configurado no serviço."
    echo "Região: ${REGION}"
    echo "O serviço reiniciou e o health check local respondeu."
    echo "Confirme também que o perfil IAM da EC2 permite s3:PutObject, s3:GetObject e s3:DeleteObject em arn:aws:s3:::${BUCKET}/rooms/*."
    exit 0
  fi
  sleep 2
done

echo "O serviço não passou no health check após a configuração."
journalctl -u "${SERVICE}" -n 60 --no-pager || true
exit 1
