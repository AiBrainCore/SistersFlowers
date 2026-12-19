#!/usr/bin/env bash
# Build Mac ONE-SHOT artifact (embeds pack as base64; decode uses BSD/GNU base64, not Python).
# Usage:
#   bash scripts/build-ivory-cast5-oneshot.sh /path/to/ivory-cast5-pack.tgz /path/to/out.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PACK_TGZ="${1:?pack tgz required}"
OUT="${2:?output .sh required}"
IMPORTER="$ROOT/scripts/data/import-ivory-cast5.cjs"

if [ ! -f "$PACK_TGZ" ]; then
  echo "BLOCKER: missing pack $PACK_TGZ" >&2
  exit 1
fi
if [ ! -f "$IMPORTER" ]; then
  echo "BLOCKER: missing $IMPORTER" >&2
  exit 1
fi

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
base64 < "$PACK_TGZ" | tr -d '\n' > "$TMP/pack.b64"
# Keep importer as plain text heredoc (small); no second base64 decode on Mac.
cp "$IMPORTER" "$TMP/import.cjs"

{
  cat <<'HDR'
#!/usr/bin/env bash
# ONE SHOT: all 5 IVORY cast heroes + shop stills + creative package.
# Prefer sibling ivory-cast5-pack.tgz (no decode). Else stream-decode embedded pack
# with macOS/Linux base64 — never Python (Mac kills Python on ~8MB base64 → Killed: 9).
#   bash ~/Downloads/ONE-SHOT-import-ivory-cast5-to-production.sh
set -euo pipefail

ROOT="${SF_ROOT:-$HOME/SistersFlowers}"
if [ -f "$ROOT/secrets/server.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/secrets/server.env"
  set +a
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

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
PACK_TGZ="$TMP/ivory-cast5.tgz"
CJS_FILE="$TMP/import-cast5.cjs"

# Importer (plain text, small)
cat > "$CJS_FILE" <<'IMPORT_CJS'
HDR
  cat "$TMP/import.cjs"
  cat <<'MID'
IMPORT_CJS

resolve_pack() {
  local candidates=(
    "${IVORY_CAST_TGZ:-}"
    "$SCRIPT_DIR/ivory-cast5-pack.tgz"
    "$HOME/Downloads/ivory-cast5-pack.tgz"
    "$HOME/Desktop/ivory-cast5-pack.tgz"
  )
  local c
  for c in "${candidates[@]}"; do
    if [ -n "$c" ] && [ -f "$c" ]; then
      echo "$c"
      return 0
    fi
  done
  return 1
}

decode_b64_file() {
  # $1 = .b64 path, $2 = output binary. No Python (Mac OOM → Killed: 9 on ~8MB).
  local in="$1" out="$2"
  case "$(uname -s)" in
    Darwin)
      base64 -D -i "$in" -o "$out"
      ;;
    *)
      base64 -d < "$in" > "$out"
      ;;
  esac
}

if PACK_SRC="$(resolve_pack)"; then
  echo "Using pack file (no base64 decode): $PACK_SRC"
  cp "$PACK_SRC" "$PACK_TGZ"
else
  echo "No sibling ivory-cast5-pack.tgz — decoding embedded pack with base64 (not Python)…"
  B64_FILE="$TMP/pack.b64"
  # Write to disk first (this already succeeded on Albert's Mac); only the Python decode was killed.
  cat > "$B64_FILE" <<'IVORY_PACK_B64'
MID
  cat "$TMP/pack.b64"
  echo
  cat <<'FOOT'
IVORY_PACK_B64
  decode_b64_file "$B64_FILE" "$PACK_TGZ"
  rm -f "$B64_FILE"
fi
if [ ! -s "$PACK_TGZ" ]; then
  echo "BLOCKER: empty pack after resolve/decode" >&2
  exit 2
fi

echo "== ONE SHOT: 5 cast heroes + shop + creative package → production =="
echo "VPS: $VPS"
echo "Pack bytes: $(wc -c < "$PACK_TGZ" | tr -d ' ')"
echo "No paid generation. No fal."

REMOTE_PACK="/tmp/sf-ivory-cast5.tgz"
REMOTE_DIR="/tmp/sf-ivory-cast5-pack"
"${SCP_BASE[@]}" "$PACK_TGZ" "$VPS:$REMOTE_PACK"
"${SCP_BASE[@]}" "$CJS_FILE" "$VPS:/tmp/sf-import-cast5.cjs"

"${SSH_BASE[@]}" "$VPS" bash -s -- "$APP_DIR" "$REMOTE_PACK" "$REMOTE_DIR" <<'REMOTE'
set -euo pipefail
APP_DIR="$1"
REMOTE_PACK="$2"
REMOTE_DIR="$3"
cd "$APP_DIR"
set -a
# shellcheck disable=SC1091
source .env
set +a
rm -rf "$REMOTE_DIR"
mkdir -p "$REMOTE_DIR"
tar -xzf "$REMOTE_PACK" -C "$REMOTE_DIR"
if [ ! -d node_modules/@prisma/client ]; then
  echo "BLOCKER: @prisma/client missing on VPS"
  exit 2
fi
# Node resolves modules from the script path — must run inside APP_DIR, not /tmp.
cp /tmp/sf-import-cast5.cjs "$APP_DIR/.tmp-sf-import-cast5.cjs"
PACK_DIR="$REMOTE_DIR" node "$APP_DIR/.tmp-sf-import-cast5.cjs"
rm -f "$REMOTE_PACK" /tmp/sf-import-cast5.cjs "$APP_DIR/.tmp-sf-import-cast5.cjs"
rm -rf "$REMOTE_DIR"
REMOTE

echo
echo "DONE. Open printed pilotUrl."
echo "Next in browser only: Prepare Wan permit → Enable paid → Run → Fetch → Emergency stop."
FOOT
} > "$OUT"

chmod +x "$OUT"
echo "Wrote $OUT ($(wc -c < "$OUT" | tr -d ' ') bytes)"
