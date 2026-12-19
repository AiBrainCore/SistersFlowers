#!/usr/bin/env bash
# Set ANIMATION_PAID_MEDIA_AUTHORIZED=yes on the production VPS.
# This does NOT turn on paid generation in the database. The owner still enables
# paid media from /admin/animation/providers after an approved pilot permit.
#
#   bash scripts/mac-enable-animation-paid-auth.sh
#
# To turn the server authorization back off:
#   AUTHORIZE=no bash scripts/mac-enable-animation-paid-auth.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
if [ -f "$ROOT/secrets/server.env" ]; then
  set -a
  # shellcheck source=/dev/null
  source "$ROOT/secrets/server.env"
  set +a
fi

VPS="${VPS:-${SSH_USER:-root}@${SSH_HOST:-45.117.171.54}}"
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
SERVICE="${SERVICE:-sisters-flowers}"
AUTHORIZE="${AUTHORIZE:-yes}"

if [ "$AUTHORIZE" != "yes" ] && [ "$AUTHORIZE" != "no" ]; then
  echo "AUTHORIZE must be yes or no"
  exit 1
fi

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
fi

echo "== set ANIMATION_PAID_MEDIA_AUTHORIZED=$AUTHORIZE on $VPS =="
"${SSH_BASE[@]}" "$VPS" bash -s -- "$APP_DIR" "$SERVICE" "$AUTHORIZE" <<'REMOTE'
set -euo pipefail
APP_DIR="$1"
SERVICE="$2"
AUTHORIZE="$3"
ENV_FILE="$APP_DIR/.env"
touch "$ENV_FILE"
if grep -qE '^ANIMATION_PAID_MEDIA_AUTHORIZED=' "$ENV_FILE"; then
  TMP="$(mktemp)"
  grep -vE '^ANIMATION_PAID_MEDIA_AUTHORIZED=' "$ENV_FILE" >"$TMP"
  printf 'ANIMATION_PAID_MEDIA_AUTHORIZED=%s\n' "$AUTHORIZE" >>"$TMP"
  mv "$TMP" "$ENV_FILE"
else
  printf '\nANIMATION_PAID_MEDIA_AUTHORIZED=%s\n' "$AUTHORIZE" >>"$ENV_FILE"
fi
SERVICE_USER="$(systemctl show -p User --value "$SERVICE" 2>/dev/null || true)"
SERVICE_USER="${SERVICE_USER:-root}"
chmod 600 "$ENV_FILE"
chown "$SERVICE_USER:$SERVICE_USER" "$ENV_FILE"
echo "env_updated=yes authorize=$AUTHORIZE"
systemctl restart "$SERVICE"
sleep 3
ACTIVE="$(systemctl is-active "$SERVICE" || true)"
echo "service_active=$ACTIVE"
HTTP_CODE="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 20 https://sistersflowers.vn/admin/login || true)"
echo "login_http=$HTTP_CODE"
if [ "$ACTIVE" != "active" ] || [ "$HTTP_CODE" != "200" ]; then
  echo "BLOCKER: health check failed"
  exit 2
fi
echo "paid_auth_ready=$AUTHORIZE"
REMOTE

echo "Done. Owner next steps:"
echo "1. Approve first Wan 480p permit while paid generation is still off"
echo "2. Open /admin/animation/providers and Enable paid media for pilot"
echo "3. Open the Ivory pilot page and Run first Wan 480p shot"
echo "4. Fetch the result, then Emergency stop paid media"
