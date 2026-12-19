#!/usr/bin/env bash
# Verify private Ivory reference can be granted + fetched externally (no paid fal generation).
# Does not re-import cast, does not change approvals, does not open private storage publicly.
#
#   CONFIRM=VERIFY_IVORY_PROVIDER_DELIVERY \
#   bash scripts/mac-verify-ivory-provider-delivery.sh
#
# Optional:
#   ASSET_ID=cmxofm4v5000111fc7bpnaica
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
if [ -f "$ROOT/secrets/server.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/secrets/server.env"
  set +a
fi

if [ "${CONFIRM:-}" != "VERIFY_IVORY_PROVIDER_DELIVERY" ]; then
  echo "Refusing: set CONFIRM=VERIFY_IVORY_PROVIDER_DELIVERY"
  exit 1
fi

VPS="${VPS:-${SSH_USER:-root}@${SSH_HOST:-45.117.171.54}}"
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
ASSET_ID="${ASSET_ID:-cmxofm4v5000111fc7bpnaica}"

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
fi

echo "== Verify Ivory provider delivery (no paid generation) =="
echo "VPS: $VPS"
echo "assetId: $ASSET_ID"

REMOTE_JSON="$("${SSH_BASE[@]}" "$VPS" bash -s -- "$APP_DIR" "$ASSET_ID" <<'REMOTE'
set -euo pipefail
APP_DIR="$1"
ASSET_ID="$2"
cd "$APP_DIR"
set -a
# shellcheck disable=SC1091
source .env
set +a

python3 - <<'PY'
import pathlib
env_path = pathlib.Path(".env")
text = env_path.read_text(encoding="utf-8") if env_path.exists() else ""
lines = [line for line in text.splitlines() if line.strip()]

def has(key: str) -> bool:
    return any(line.startswith(key + "=") and line.split("=", 1)[1].strip() for line in lines)

print("origin_configured=1" if has("ANIMATION_PROVIDER_ASSET_ORIGIN") or has("NEXT_PUBLIC_SITE_URL") or has("MAIL_PUBLIC_SITE_URL") else "origin_configured=0")
print("secret_material=1" if has("ANIMATION_PROVIDER_ASSET_SECRET") or has("ANIMATION_SECRETS_KEY") else "secret_material=0")
PY

cat > "$APP_DIR/.tmp-verify-provider-delivery.cjs" <<'CJS'
const { PrismaClient } = require("@prisma/client");
const { createHash, createHmac, randomBytes } = require("crypto");
const fs = require("fs");
const path = require("path");
const prisma = new PrismaClient();
const assetId = process.env.ASSET_ID;
const IMAGE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

function httpsOrigin(raw) {
  const origin = String(raw || "").trim().replace(/\/$/, "");
  if (!origin.startsWith("https://")) return "";
  try {
    const url = new URL(origin);
    if (url.username || url.password) return "";
    return url.protocol + "//" + url.host;
  } catch {
    return "";
  }
}
function grantSecret() {
  const dedicated = (process.env.ANIMATION_PROVIDER_ASSET_SECRET || "").trim();
  if (dedicated) return dedicated;
  const studio = (process.env.ANIMATION_SECRETS_KEY || "").trim();
  if (!studio) return "";
  return createHmac("sha256", studio).update("animation-provider-asset-v1").digest("base64url");
}
function providerOrigin() {
  const configured = httpsOrigin(process.env.ANIMATION_PROVIDER_ASSET_ORIGIN || "");
  if (configured) return configured;
  for (const candidate of [process.env.NEXT_PUBLIC_SITE_URL || "", process.env.MAIL_PUBLIC_SITE_URL || ""]) {
    const origin = httpsOrigin(candidate);
    if (!origin) continue;
    if (origin.includes("localhost") || origin.includes("127.0.0.1")) continue;
    return origin;
  }
  return "";
}
function storageRoot() {
  return (process.env.ANIMATION_STUDIO_STORAGE_DIR || "").trim() || path.join(process.cwd(), ".data", "animation-studio");
}

async function main() {
  const secret = grantSecret();
  const origin = providerOrigin();
  if (!secret || !origin) {
    console.log(JSON.stringify({ ok: false, error: "reference_url_unavailable", hasSecret: Boolean(secret), hasOrigin: Boolean(origin) }));
    process.exitCode = 2;
    return;
  }
  const asset = await prisma.animAsset.findUnique({ where: { id: assetId } });
  if (!asset) {
    console.log(JSON.stringify({ ok: false, error: "asset_missing" }));
    process.exitCode = 2;
    return;
  }
  if (!asset.approved || asset.visibility !== "private" || asset.kind !== "reference" || !IMAGE_TYPES.has(asset.mimeType)) {
    console.log(JSON.stringify({
      ok: false,
      error: "asset_not_media_ready",
      approved: asset.approved,
      visibility: asset.visibility,
      kind: asset.kind,
    }));
    process.exitCode = 2;
    return;
  }
  const full = path.resolve(storageRoot(), asset.storageKey);
  if (!fs.existsSync(full)) {
    console.log(JSON.stringify({ ok: false, error: "storage_file_missing", storageKey: asset.storageKey }));
    process.exitCode = 2;
    return;
  }
  const bytes = fs.readFileSync(full);
  const digest = createHash("sha256").update(bytes).digest("hex");
  if (digest !== asset.sha256) {
    console.log(JSON.stringify({ ok: false, error: "sha_mismatch" }));
    process.exitCode = 2;
    return;
  }
  const requestId = "verify-" + Date.now();
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  const nonce = randomBytes(16).toString("base64url");
  const payload = Buffer.from(JSON.stringify({
    assetId: asset.id,
    requestId,
    sha256: asset.sha256,
    exp: expiresAt.getTime(),
    nonce,
  })).toString("base64url");
  const token = payload + "." + createHmac("sha256", secret).update(payload).digest("base64url");
  await prisma.animProviderAssetGrant.create({
    data: {
      tokenHash: createHash("sha256").update(token).digest("hex"),
      assetId: asset.id,
      requestId,
      sha256: asset.sha256,
      expiresAt,
    },
  });
  console.log(JSON.stringify({
    ok: true,
    url: origin + "/api/animation/provider-assets/" + encodeURIComponent(token),
    byteSize: bytes.length,
    sha256: asset.sha256,
    mimeType: asset.mimeType,
    origin,
  }));
}
main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(async () => { await prisma.$disconnect(); });
CJS

ASSET_ID="$ASSET_ID" node "$APP_DIR/.tmp-verify-provider-delivery.cjs"
rm -f "$APP_DIR/.tmp-verify-provider-delivery.cjs"
REMOTE
)"

# Remote may print origin_configured lines before JSON — keep last JSON object line.
# Parse via file (not argv): Mac python3 often fails json.loads(sys.argv[1]) on long URLs → false BLOCKER.
VERIFY_FILE="$(mktemp)"
echo "$REMOTE_JSON" | tr -d '\r' | grep -E '^\{' | tail -n 1 > "$VERIFY_FILE"
echo "grant_json=$(cat "$VERIFY_FILE")"
if [ ! -s "$VERIFY_FILE" ]; then
  echo "BLOCKER: VPS returned no grant JSON"
  rm -f "$VERIFY_FILE"
  exit 2
fi
eval "$(python3 - "$VERIFY_FILE" <<'PY'
import json, shlex, sys
from pathlib import Path
row = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
ok = bool(row.get("ok"))
print("OK=" + ("true" if ok else "false"))
if ok:
    print("URL=" + shlex.quote(str(row["url"])))
    print("EXPECT_SHA=" + shlex.quote(str(row["sha256"])))
PY
)"
rm -f "$VERIFY_FILE"
if [ "${OK:-false}" != "true" ]; then
  echo "BLOCKER: VPS could not mint a private grant URL"
  exit 2
fi

TMP="$(mktemp)"
HTTP_CODE="$(curl -sS -o "$TMP" -w '%{http_code}' --max-time 30 "$URL" || true)"
echo "external_http=$HTTP_CODE"
if [ "$HTTP_CODE" != "200" ]; then
  echo "BLOCKER: external fetch of signed URL failed (is #376 deployed?)"
  rm -f "$TMP"
  exit 3
fi
python3 - "$TMP" "$EXPECT_SHA" <<'PY'
import hashlib, sys
path, expect = sys.argv[1], sys.argv[2]
data = open(path, "rb").read()
if data[:8] != bytes([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]):
    raise SystemExit("BLOCKER: response is not a PNG")
got = hashlib.sha256(data).hexdigest()
if got != expect:
    raise SystemExit(f"BLOCKER: sha mismatch {got} != {expect}")
print("external_png_ok=1")
print("external_sha_ok=1")
PY
rm -f "$TMP"

echo
echo "VERIFY OK. Private storage stayed private; https delivery works externally."
echo "Safe to retry Pilot Run First Shot."
