#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/opt/jojo-haxball-rooms"
DATA_DIR="/var/lib/jojo-haxball-rooms"
REPO_URL="https://github.com/JOJOMDS11/tacticalboardhaxball.git"
BRANCH="feature/hbr2-original-stadium-rendering"

if [[ "${EUID}" -ne 0 ]]; then
  echo "Execute como root: sudo bash deploy/install-rooms-server.sh"
  exit 1
fi

NODE_BIN="$(command -v node || true)"
if [[ -z "${NODE_BIN}" ]]; then
  echo "Node.js não foi encontrado. Instale Node.js 20+ primeiro."
  exit 1
fi
if ! id www-data >/dev/null 2>&1; then
  echo "Usuário www-data não encontrado. Este instalador foi preparado para Ubuntu/Debian."
  exit 1
fi

if [[ -d "${APP_DIR}/.git" ]]; then
  git -C "${APP_DIR}" fetch origin "${BRANCH}"
  git -C "${APP_DIR}" checkout "${BRANCH}"
  git -C "${APP_DIR}" reset --hard "origin/${BRANCH}"
else
  mkdir -p "$(dirname "${APP_DIR}")"
  git clone --single-branch --branch "${BRANCH}" "${REPO_URL}" "${APP_DIR}"
fi

install -d -o www-data -g www-data -m 0750 "${DATA_DIR}"
install -m 0644 "${APP_DIR}/deploy/jojo-haxball-rooms.service.example" /etc/systemd/system/jojo-haxball-rooms.service
sed -i "s|/usr/bin/node|${NODE_BIN}|g" /etc/systemd/system/jojo-haxball-rooms.service
systemctl daemon-reload
systemctl enable jojo-haxball-rooms.service
if systemctl is-active --quiet jojo-haxball-rooms.service; then
  systemctl restart jojo-haxball-rooms.service
else
  systemctl start jojo-haxball-rooms.service
fi
sleep 1
curl --fail --silent http://127.0.0.1:3400/health
echo
echo "Rooms service instalado. Configure o domínio HTTPS no Caddy e VITE_ROOMS_API_URL no Netlify."
