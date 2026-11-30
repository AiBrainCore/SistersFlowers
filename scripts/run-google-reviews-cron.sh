#!/usr/bin/env bash
# VPS cron wrapper: load .env and hit daily Google review sync (OpenAI web_search).
# Installed by enable-google-reviews-cron.sh / mac-enable-google-reviews-cron.sh.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
ENV_FILE="${ENV_FILE:-$APP_DIR/.env}"
URL="${GOOGLE_REVIEWS_CRON_URL:-https://sistersflowers.vn/api/cron/google-reviews}"
FORCE="${1:-}"

if [ ! -f "$ENV_FILE" ]; then
  echo "missing $ENV_FILE" >&2
  exit 1
fi

set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

if [ -z "${CRON_SECRET:-}" ]; then
  echo "CRON_SECRET missing in $ENV_FILE" >&2
  exit 1
fi

if [ -z "${OPENAI_API_KEY:-}" ]; then
  echo "OPENAI_API_KEY missing — sync will skip" >&2
fi

QS=""
if [ "$FORCE" = "force" ] || [ "$FORCE" = "--force" ] || [ "$FORCE" = "1" ]; then
  QS="?force=1"
fi

curl -fsS -H "Authorization: Bearer ${CRON_SECRET}" "${URL}${QS}"
echo
