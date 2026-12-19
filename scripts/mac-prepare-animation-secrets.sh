#!/usr/bin/env bash
# Prepare production ANIMATION_SECRETS_KEY for owner fal.ai key storage.
# Run from a Mac that already has SSH access to the Sisters Flowers VPS.
# Cloud agents usually cannot reach Superdata :22 — do not invent a local substitute.
#
#   bash scripts/mac-prepare-animation-secrets.sh
#
# Rules:
# - Never print the encryption key.
# - Never change an existing suitable key.
# - Never enter or copy a fal.ai API key.
# - Keep paid generation / voice / lip-sync / publishing off.
# - Restart sisters-flowers only when a new key must be loaded.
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
SECRETS_DIR="${SECRETS_DIR:-/etc/sisters-flowers}"
SECRETS_FILE="${SECRETS_FILE:-$SECRETS_DIR/animation-secrets.env}"
BACKUP_DIR="${BACKUP_DIR:-/root/sisters-flowers-backups}"

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
fi

echo "== Sisters Flowers animation secrets prepare =="
echo "VPS target: $VPS"
echo "App dir: $APP_DIR"
echo "No secret values will be printed."

"${SSH_BASE[@]}" "$VPS" bash -s -- "$APP_DIR" "$SERVICE" "$SECRETS_DIR" "$SECRETS_FILE" "$BACKUP_DIR" <<'REMOTE'
set -euo pipefail
APP_DIR="$1"
SERVICE="$2"
SECRETS_DIR="$3"
SECRETS_FILE="$4"
BACKUP_DIR="$5"
ENV_FILE="$APP_DIR/.env"

say() { printf '%s\n' "$*"; }
has_key_line() {
  local file="$1"
  [ -f "$file" ] || return 1
  grep -qE '^ANIMATION_SECRETS_KEY=.+' "$file"
}
key_length_from_file() {
  local file="$1"
  python3 - "$file" <<'PY'
import sys
path = sys.argv[1]
try:
    text = open(path, "r", encoding="utf-8").read()
except FileNotFoundError:
    print(0)
    raise SystemExit(0)
for line in text.splitlines():
    if line.startswith("ANIMATION_SECRETS_KEY="):
        value = line.split("=", 1)[1].strip().strip('"').strip("'")
        print(len(value))
        raise SystemExit(0)
print(0)
PY
}
env_has_suitable_key() {
  local file="$1"
  has_key_line "$file" || return 1
  local length
  length="$(key_length_from_file "$file")"
  [ "$length" -ge 32 ]
}

say "== service identity =="
systemctl cat "$SERVICE" | awk '
  BEGIN { user="root"; envfile=""; unit="" }
  /^\[Service\]/ { in_service=1; next }
  /^\[/ { in_service=0 }
  in_service && /^User=/ { user=$0; sub(/^User=/, "", user) }
  in_service && /^EnvironmentFile=-?/ {
    envfile=$0
    sub(/^EnvironmentFile=-?/, "", envfile)
  }
  END {
    print "service_user=" user
    print "environment_file=" envfile
  }
'
SERVICE_USER="$(systemctl show -p User --value "$SERVICE" 2>/dev/null || true)"
SERVICE_USER="${SERVICE_USER:-root}"
ENV_FROM_UNIT="$(systemctl show -p EnvironmentFiles --value "$SERVICE" 2>/dev/null | awk '{print $1}' | head -1 || true)"
say "resolved_service_user=$SERVICE_USER"
say "resolved_environment_files=${ENV_FROM_UNIT:-none}"

say "== current file presence (names only) =="
if [ -f "$ENV_FILE" ]; then
  say "app_env=present mode=$(stat -c '%a' "$ENV_FILE") owner=$(stat -c '%U:%G' "$ENV_FILE")"
else
  say "app_env=missing"
fi
if [ -f "$SECRETS_FILE" ]; then
  say "secrets_file=present mode=$(stat -c '%a' "$SECRETS_FILE") owner=$(stat -c '%U:%G' "$SECRETS_FILE")"
else
  say "secrets_file=missing"
fi

say "== ANIMATION_SECRETS_KEY presence =="
ENV_OK=0
FILE_OK=0
if env_has_suitable_key "$ENV_FILE"; then ENV_OK=1; fi
if env_has_suitable_key "$SECRETS_FILE"; then FILE_OK=1; fi
say "app_env_suitable=$ENV_OK"
say "secrets_file_suitable=$FILE_OK"

if [ "$ENV_OK" = "1" ] || [ "$FILE_OK" = "1" ]; then
  if [ "$ENV_OK" = "1" ] && [ "$FILE_OK" = "0" ]; then
    say "Existing suitable key found in app .env. Leaving value unchanged."
    say "Creating secrets-file mirror from app .env without printing the value."
    mkdir -p "$SECRETS_DIR"
    umask 077
    grep -E '^ANIMATION_SECRETS_KEY=.+' "$ENV_FILE" | head -1 >"$SECRETS_FILE"
  elif [ "$FILE_OK" = "1" ] && [ "$ENV_OK" = "0" ]; then
    say "Existing suitable key found in secrets file. Leaving value unchanged."
    say "Mirroring into app .env without printing the value."
    touch "$ENV_FILE"
    if grep -qE '^ANIMATION_SECRETS_KEY=' "$ENV_FILE"; then
      TMP="$(mktemp)"
      grep -vE '^ANIMATION_SECRETS_KEY=' "$ENV_FILE" >"$TMP"
      grep -E '^ANIMATION_SECRETS_KEY=.+' "$SECRETS_FILE" | head -1 >>"$TMP"
      mv "$TMP" "$ENV_FILE"
    else
      grep -E '^ANIMATION_SECRETS_KEY=.+' "$SECRETS_FILE" | head -1 >>"$ENV_FILE"
    fi
  else
    say "Existing suitable key found. Leaving value unchanged."
  fi
  CREATED=0
else
  if has_key_line "$ENV_FILE" || has_key_line "$SECRETS_FILE"; then
    say "BLOCKER: ANIMATION_SECRETS_KEY exists but is shorter than 32 characters."
    say "Do not overwrite it automatically. Stop here."
    exit 2
  fi
  say "No suitable key found. Generating a new one with openssl rand -base64 48."
  NEW_KEY="$(openssl rand -base64 48)"
  if [ "${#NEW_KEY}" -lt 32 ]; then
    say "BLOCKER: generated key was unexpectedly short."
    unset NEW_KEY
    exit 3
  fi
  mkdir -p "$SECRETS_DIR"
  umask 077
  touch "$ENV_FILE"
  if grep -qE '^ANIMATION_SECRETS_KEY=' "$ENV_FILE"; then
    TMP="$(mktemp)"
    grep -vE '^ANIMATION_SECRETS_KEY=' "$ENV_FILE" >"$TMP"
    printf 'ANIMATION_SECRETS_KEY=%s\n' "$NEW_KEY" >>"$TMP"
    mv "$TMP" "$ENV_FILE"
  else
    printf '\nANIMATION_SECRETS_KEY=%s\n' "$NEW_KEY" >>"$ENV_FILE"
  fi
  printf 'ANIMATION_SECRETS_KEY=%s\n' "$NEW_KEY" >"$SECRETS_FILE"
  unset NEW_KEY
  CREATED=1
fi

say "== permissions by service user =="
# Prefer the live EnvironmentFile owner model. App code may also read the
# dedicated secrets file directly, so that file must be readable by the
# service user without making it world-readable.
chmod 600 "$ENV_FILE" "$SECRETS_FILE"
chown "$SERVICE_USER:$SERVICE_USER" "$ENV_FILE" "$SECRETS_FILE"
if [ "$SERVICE_USER" = "root" ]; then
  say "permissions=root-owned mode 600 on .env and secrets file"
else
  say "permissions=${SERVICE_USER}-owned mode 600 on .env and secrets file"
fi

say "== paid flags remain off =="
if command -v psql >/dev/null 2>&1 && [ -f "$ENV_FILE" ]; then
  DATABASE_URL="$(python3 - "$ENV_FILE" <<'PY'
import sys
path = sys.argv[1]
for line in open(path, encoding="utf-8"):
    if line.startswith("DATABASE_URL="):
        value = line.split("=", 1)[1].strip().strip('"').strip("'")
        print(value)
        break
PY
)"
  if [ -n "${DATABASE_URL:-}" ]; then
    psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -Atc \
      "UPDATE \"AnimStudioSetting\" SET \"paidGenerationEnabled\"=false, \"paidMediaEnabled\"=false, \"paidVoiceEnabled\"=false, \"paidLipSyncEnabled\"=false, \"publishingEnabled\"=false WHERE id='default' RETURNING id;" \
      >/tmp/sf-anim-paid-off.out
    say "paid_flags=forced_off"
  else
    say "paid_flags=skipped_no_database_url"
  fi
else
  say "paid_flags=skipped_no_psql_or_env"
fi

say "== backup for restore =="
mkdir -p "$BACKUP_DIR"
BACKUP_PATH="$BACKUP_DIR/animation-secrets.env"
umask 077
cp -a "$SECRETS_FILE" "$BACKUP_PATH"
chown root:root "$BACKUP_PATH"
chmod 600 "$BACKUP_PATH"
say "backup=present_at_${BACKUP_PATH}_mode_600_root_only"

NEED_RESTART=0
if [ "${CREATED:-0}" = "1" ]; then
  NEED_RESTART=1
fi
# If the process environment still lacks the key, restart to load EnvironmentFile.
if systemctl show -p Environment --value "$SERVICE" 2>/dev/null | grep -q 'ANIMATION_SECRETS_KEY='; then
  say "process_env_has_key_name=yes"
else
  say "process_env_has_key_name=no"
  NEED_RESTART=1
fi

say "== recovery point before optional restart =="
systemctl is-active "$SERVICE" >/tmp/sf-anim-prev-active.txt || true
PREV_ACTIVE="$(cat /tmp/sf-anim-prev-active.txt)"
say "previous_active=$PREV_ACTIVE"
BUILD_ID_PATH="$APP_DIR/.next/BUILD_ID"
if [ -f "$BUILD_ID_PATH" ]; then
  say "previous_build_id=$(tr -d '\n' <"$BUILD_ID_PATH")"
else
  say "previous_build_id=missing"
fi

if [ "$NEED_RESTART" = "1" ]; then
  say "== controlled restart =="
  systemctl restart "$SERVICE"
  sleep 3
else
  say "== restart skipped; existing process already had suitable key material =="
fi

say "== health check =="
ACTIVE="$(systemctl is-active "$SERVICE" || true)"
say "service_active=$ACTIVE"
if [ "$ACTIVE" != "active" ]; then
  say "BLOCKER: service is not active after prepare."
  if [ -d "$APP_DIR/.next.prev" ]; then
    say "recovery_hint=.next.prev exists; investigate before fal key entry"
  fi
  exit 4
fi

HTTP_CODE="$(curl -sS -o /tmp/sf-anim-health.body -w '%{http_code}' --max-time 20 https://sistersflowers.vn/admin/login || true)"
say "login_http=$HTTP_CODE"
if [ "$HTTP_CODE" != "200" ]; then
  say "BLOCKER: admin login health check failed"
  exit 5
fi
SETTINGS_CODE="$(curl -sS -D /tmp/sf-anim-settings.headers -o /tmp/sf-anim-settings.body -w '%{http_code}' --max-time 20 https://sistersflowers.vn/admin/animation/settings/providers || true)"
SETTINGS_LOC="$(awk 'BEGIN{IGNORECASE=1} /^location:/{print $2}' /tmp/sf-anim-settings.headers | tr -d '\r' | head -1)"
say "settings_http=$SETTINGS_CODE"
say "settings_location=${SETTINGS_LOC:-none}"
if grep -q 'name="apiKey"' /tmp/sf-anim-settings.body; then
  say "BLOCKER: unsigned settings response exposed apiKey field"
  exit 6
fi
say "unsigned_settings_hides_form=yes"
say "created_new_key=${CREATED:-0}"
say "encryption_prepare=ready_for_owner_fal_key_entry"
say "NEXT: owner signs in and opens /admin/animation/settings/providers"
REMOTE

echo
echo "Done. Review the remote summary above."
echo "If encryption_prepare=ready_for_owner_fal_key_entry, open the admin providers settings page and enter the fal.ai key yourself."
echo "Paid generation stays off."
