#!/usr/bin/env bash
# Enable daily Google review sync on production VPS (CRON_SECRET + crontab).
# Cloud agents cannot reach Superdata :22 — run from Mac (or any SSH host).
#
#   bash scripts/mac-enable-google-reviews-cron.sh
#   bash scripts/mac-enable-google-reviews-cron.sh --no-sync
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
DO_SYNC=1
for arg in "$@"; do
  case "$arg" in
    --no-sync) DO_SYNC=0 ;;
    --force-sync|-f) DO_SYNC=1 ;;
  esac
done

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
SCP_BASE=(scp -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
  SCP_BASE=(sshpass -e scp -o StrictHostKeyChecking=accept-new)
fi

echo "== sync scripts -> $VPS =="
"${SSH_BASE[@]}" "$VPS" "mkdir -p $APP_DIR/scripts"
"${SCP_BASE[@]}" \
  "$ROOT/scripts/run-google-reviews-cron.sh" \
  "$ROOT/scripts/enable-google-reviews-cron.sh" \
  "$VPS:$APP_DIR/scripts/"

echo "== enable cron + restart =="
"${SSH_BASE[@]}" "$VPS" bash -s -- "$APP_DIR" "$DO_SYNC" <<'REMOTE'
set -euo pipefail
APP_DIR="$1"
DO_SYNC="$2"
cd "$APP_DIR"
git fetch origin main 2>/dev/null || true
git pull --ff-only origin main 2>/dev/null || true
chmod +x scripts/run-google-reviews-cron.sh scripts/enable-google-reviews-cron.sh
if [ "$DO_SYNC" = "1" ]; then
  bash scripts/enable-google-reviews-cron.sh --force-sync
else
  bash scripts/enable-google-reviews-cron.sh
fi
code="$(curl -sS -o /tmp/sf-gr-cron.json -w '%{http_code}' --max-time 30 \
  https://sistersflowers.vn/api/cron/google-reviews || true)"
echo "probe_http=$code body=$(head -c 200 /tmp/sf-gr-cron.json 2>/dev/null || true)"
REMOTE

echo "DONE. Daily Google reviews cron enabled on VPS."
