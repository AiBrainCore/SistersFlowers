#!/usr/bin/env bash
# Import all 5 locked IVORY cast heroes (+ optional shop stills) to production.
# Approves each as hero for media and applies the creative package when available.
# Does NOT enable paid generation and does NOT call fal.
#
# Preferred one-shot for Albert (artifact; Mac must NOT use Python to decode pack):
#   download BOTH from agent artifacts into ~/Downloads:
#     ONE-SHOT-import-ivory-cast5-to-production.sh
#     ivory-cast5-pack.tgz
#   bash ~/Downloads/ONE-SHOT-import-ivory-cast5-to-production.sh
#   (script prefers sibling .tgz; else decodes embedded pack with macOS `base64 -D`)
#
# Or from a local directory of personazas-*.png:
#   IVORY_CAST_DIR=~/Downloads/ivory-cast5 \
#   CONFIRM=IMPORT_IVORY_CAST5 \
#   bash scripts/mac-import-ivory-cast5.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
if [ -f "$ROOT/secrets/server.env" ]; then
  set -a
  # shellcheck source=/dev/null
  source "$ROOT/secrets/server.env"
  set +a
fi

if [ "${CONFIRM:-}" != "IMPORT_IVORY_CAST5" ]; then
  echo "Refusing: set CONFIRM=IMPORT_IVORY_CAST5"
  exit 1
fi

CAST_DIR="${IVORY_CAST_DIR:-}"
PACK_TGZ="${IVORY_CAST_TGZ:-}"
if [ -z "$PACK_TGZ" ] && [ -z "$CAST_DIR" ]; then
  echo "BLOCKER: set IVORY_CAST_DIR=/path/with/personazas-{ivory,mochi,rosie,romeo,cookie}.png"
  echo "Or IVORY_CAST_TGZ=/path/to/ivory-cast5-pack.tgz"
  echo "Or use the embedded ONE-SHOT artifact (recommended)."
  exit 1
fi

VPS="${VPS:-${SSH_USER:-root}@${SSH_HOST:-45.117.171.54}}"
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
SCP_BASE=(scp -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
  SCP_BASE=(sshpass -e scp -o StrictHostKeyChecking=accept-new)
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ -n "$PACK_TGZ" ]; then
  cp "$PACK_TGZ" "$TMP/ivory-cast5.tgz"
else
  mkdir -p "$TMP/pack/heroes"
  for key in ivory mochi rosie romeo cookie; do
    src="$CAST_DIR/personazas-$key.png"
    if [ ! -f "$src" ]; then
      echo "BLOCKER: missing $src"
      exit 1
    fi
    cp "$src" "$TMP/pack/heroes/"
  done
  tar -czf "$TMP/ivory-cast5.tgz" -C "$TMP/pack" .
fi

# Reuse the same remote importer as the ONE-SHOT (kept next to this script when generated),
# or a minimal copy shipped in-repo under scripts/data if present.
IMPORTER="$ROOT/scripts/data/import-ivory-cast5.cjs"
if [ ! -f "$IMPORTER" ]; then
  echo "BLOCKER: missing $IMPORTER — use ONE-SHOT-import-ivory-cast5-to-production.sh from artifacts"
  exit 1
fi

echo "== Import IVORY cast-5 to production =="
echo "VPS: $VPS"
echo "No paid generation. No fal."

"${SCP_BASE[@]}" "$TMP/ivory-cast5.tgz" "$VPS:/tmp/sf-ivory-cast5.tgz"
"${SCP_BASE[@]}" "$IMPORTER" "$VPS:/tmp/sf-import-cast5.cjs"

"${SSH_BASE[@]}" "$VPS" bash -s -- "$APP_DIR" <<'REMOTE'
set -euo pipefail
APP_DIR="$1"
cd "$APP_DIR"
set -a
# shellcheck disable=SC1091
source .env
set +a
REMOTE_DIR="/tmp/sf-ivory-cast5-pack"
rm -rf "$REMOTE_DIR"
mkdir -p "$REMOTE_DIR"
tar -xzf /tmp/sf-ivory-cast5.tgz -C "$REMOTE_DIR"
if [ ! -d node_modules/@prisma/client ]; then
  echo "BLOCKER: @prisma/client missing on VPS"
  exit 2
fi
# Node resolves modules from the script path — must run inside APP_DIR, not /tmp.
cp /tmp/sf-import-cast5.cjs "$APP_DIR/.tmp-sf-import-cast5.cjs"
PACK_DIR="$REMOTE_DIR" node "$APP_DIR/.tmp-sf-import-cast5.cjs"
rm -f /tmp/sf-ivory-cast5.tgz /tmp/sf-import-cast5.cjs "$APP_DIR/.tmp-sf-import-cast5.cjs"
rm -rf "$REMOTE_DIR"
REMOTE

echo "Done. Open the printed pilotUrl and continue the Wan shot."
