#!/usr/bin/env bash
# One-shot on the VPS (root / VNC): set CRON_SECRET, install daily cron, restart app.
# Prefer from Mac: bash scripts/mac-enable-google-reviews-cron.sh
#
#   bash scripts/enable-google-reviews-cron.sh
#   bash scripts/enable-google-reviews-cron.sh --force-sync
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
ENV_FILE="$APP_DIR/.env"
CRON_FILE=/etc/cron.d/sisters-flowers-google-reviews
DO_SYNC=0
for arg in "$@"; do
  case "$arg" in
    --force-sync|-f) DO_SYNC=1 ;;
  esac
done

cd "$APP_DIR"
chmod +x scripts/run-google-reviews-cron.sh scripts/enable-google-reviews-cron.sh || true

if [ ! -f "$ENV_FILE" ]; then
  echo "Missing $ENV_FILE"
  exit 1
fi

if grep -qE '^CRON_SECRET=.+' "$ENV_FILE"; then
  echo "CRON_SECRET: already set"
else
  SECRET="$(openssl rand -hex 32)"
  if grep -q '^CRON_SECRET=' "$ENV_FILE"; then
    sed -i "s/^CRON_SECRET=.*/CRON_SECRET=${SECRET}/" "$ENV_FILE"
  else
    printf '\nCRON_SECRET=%s\n' "$SECRET" >>"$ENV_FILE"
  fi
  echo "CRON_SECRET: generated + written to .env"
fi

if grep -qE '^OPENAI_API_KEY=.+' "$ENV_FILE"; then
  echo "OPENAI_API_KEY: present"
else
  echo "WARN: OPENAI_API_KEY missing in .env — cron will auth but sync will skip"
fi

# Asia/Ho_Chi_Minh ≈ UTC+7 → 02:15 local ≈ 19:15 UTC previous day;
# keep UTC cron like other server jobs: 15 2 * * * = 09:15 ICT.
cat >"$CRON_FILE" <<EOF
# Sisters Flowers — daily Google review counts/quotes via OpenAI (no Places API)
SHELL=/bin/bash
PATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin
15 2 * * * root APP_DIR=${APP_DIR} ${APP_DIR}/scripts/run-google-reviews-cron.sh >>/var/log/sisters-flowers-google-reviews.log 2>&1
EOF
chmod 644 "$CRON_FILE"
echo "cron: installed $CRON_FILE (daily 02:15 UTC)"

systemctl restart sisters-flowers
sleep 2
systemctl is-active sisters-flowers

if [ "$DO_SYNC" = "1" ]; then
  echo "== force sync =="
  APP_DIR="$APP_DIR" bash "$APP_DIR/scripts/run-google-reviews-cron.sh" force || true
fi

echo
echo "GOOGLE REVIEWS CRON READY"
echo "- Endpoint: GET/POST /api/cron/google-reviews (Bearer CRON_SECRET)"
echo "- Log: /var/log/sisters-flowers-google-reviews.log"
echo "- Manual: bash $APP_DIR/scripts/run-google-reviews-cron.sh force"
