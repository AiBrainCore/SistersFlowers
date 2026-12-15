#!/usr/bin/env bash
# Upload one local Ivory hero PNG into production private storage, register it,
# approve the reference, and approve the asset for media. No fal / no paid call.
#
#   IVORY_HERO=~/Downloads/ivory-hero-for-first-shot.png \
#   CONFIRM=IMPORT_IVORY_HERO_PNG \
#   bash scripts/mac-import-ivory-hero-png.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
if [ -f "$ROOT/secrets/server.env" ]; then
  set -a
  # shellcheck source=/dev/null
  source "$ROOT/secrets/server.env"
  set +a
fi

if [ "${CONFIRM:-}" != "IMPORT_IVORY_HERO_PNG" ]; then
  echo "Refusing: set CONFIRM=IMPORT_IVORY_HERO_PNG"
  exit 1
fi

HERO="${IVORY_HERO:-}"
if [ -z "$HERO" ]; then
  for candidate in \
    "$HOME/Downloads/ivory-hero-for-first-shot.png" \
    "$HOME/Downloads/personazas-ivory.png" \
    "$HOME/Desktop/personazas-ivory.png" \
    "$ROOT/../personazas-ivory.png"
  do
    if [ -f "$candidate" ]; then
      HERO="$candidate"
      break
    fi
  done
fi
if [ -z "$HERO" ] || [ ! -f "$HERO" ]; then
  echo "BLOCKER: set IVORY_HERO=/absolute/path/to/personazas-ivory.png"
  echo "This file lives in the Cursor agent artifacts as ivory-hero-for-first-shot.png — download it first."
  exit 1
fi

# Basic PNG magic check
if ! python3 - "$HERO" <<'PY'
import sys
path = sys.argv[1]
data = open(path, "rb").read(8)
sys.exit(0 if data == b"\x89PNG\r\n\x1a\n" else 1)
PY
then
  echo "BLOCKER: $HERO is not a PNG"
  exit 1
fi

VPS="${VPS:-${SSH_USER:-root}@${SSH_HOST:-45.117.171.54}}"
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
REMOTE_PNG="/tmp/sf-ivory-hero-import.png"

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
SCP_BASE=(scp -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
  SCP_BASE=(sshpass -e scp -o StrictHostKeyChecking=accept-new)
fi

echo "== Import Ivory hero PNG to production =="
echo "Local file: $HERO"
echo "VPS: $VPS"
echo "No paid generation. No fal call."

"${SCP_BASE[@]}" "$HERO" "$VPS:$REMOTE_PNG"

"${SSH_BASE[@]}" "$VPS" "bash -s" <<REMOTE
set -euo pipefail
APP_DIR="${APP_DIR}"
REMOTE_PNG="${REMOTE_PNG}"
cd "\$APP_DIR"
if [ ! -f .env ]; then
  echo "missing .env"
  exit 1
fi
if [ ! -d node_modules/@prisma/client ]; then
  echo "BLOCKER: node_modules/@prisma/client missing — wait for deploy"
  exit 2
fi
set -a
# shellcheck disable=SC1091
source .env
set +a
TMP_SCRIPT="\$APP_DIR/.tmp-import-ivory-hero.cjs"
cat > "\$TMP_SCRIPT" <<'JS'
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

async function main() {
  const pngPath = process.env.REMOTE_PNG;
  const bytes = fs.readFileSync(pngPath);
  if (bytes.byteLength < 8 || !bytes.subarray(0, 8).equals(PNG_MAGIC)) {
    throw new Error("unsupported_media");
  }
  if (bytes.byteLength > 8 * 1024 * 1024) throw new Error("invalid_asset_size");

  const series = await prisma.animSeries.findFirst({ where: { slug: "ivory" } });
  if (!series) throw new Error("ivory missing");
  const owner = await prisma.staffUser.findFirst({ where: { role: "owner", active: true } });
  if (!owner) throw new Error("owner missing");
  const ivoryCharacter = await prisma.animCharacter.findFirst({
    where: { seriesId: series.id, key: "ivory" },
  });
  if (!ivoryCharacter) throw new Error("ivory character missing");

  const sha256 = crypto.createHash("sha256").update(bytes).digest("hex");
  const existing = await prisma.animAsset.findFirst({
    where: { seriesId: series.id, sha256, visibility: "private" },
    orderBy: { createdAt: "desc" },
  });

  let asset = existing;
  if (!asset) {
    const id = crypto.randomUUID();
    const storageKey = "private/" + series.id + "/" + id;
    const root = (process.env.ANIMATION_STUDIO_STORAGE_DIR || "").trim()
      || path.join(process.cwd(), ".data", "animation-studio");
    const full = path.resolve(root, storageKey);
    if (!full.startsWith(path.resolve(root) + path.sep)) throw new Error("invalid_storage_key");
    fs.mkdirSync(path.dirname(full), { recursive: true, mode: 0o700 });
    fs.writeFileSync(full, bytes, { mode: 0o600 });
    asset = await prisma.animAsset.create({
      data: {
        seriesId: series.id,
        characterId: ivoryCharacter.id,
        kind: "reference",
        storageKey,
        mimeType: "image/png",
        byteSize: bytes.byteLength,
        sha256,
        visibility: "private",
        approved: false,
        source: "upload",
      },
    });
  }

  let reference = await prisma.animCharacterReference.findFirst({
    where: {
      seriesId: series.id,
      characterKey: "ivory",
      assetId: asset.id,
      view: { not: "board" },
      status: { in: ["candidate", "approved"] },
    },
    orderBy: { createdAt: "desc" },
  });
  if (!reference) {
    const latest = await prisma.animCharacterReference.findFirst({
      where: { seriesId: series.id, characterKey: "ivory", view: "hero" },
      orderBy: { version: "desc" },
    });
    reference = await prisma.animCharacterReference.create({
      data: {
        seriesId: series.id,
        characterId: ivoryCharacter.id,
        characterKey: "ivory",
        assetId: asset.id,
        origin: "candidate",
        view: "hero",
        version: (latest?.version || 0) + 1,
        status: "candidate",
        sha256: asset.sha256,
        notes: "Mac import Ivory hero for first Wan shot",
        createdByStaffId: owner.id,
      },
    });
  }

  if (reference.status === "candidate") {
    reference = await prisma.\$transaction(async (tx) => {
      await tx.animCharacterReference.updateMany({
        where: {
          seriesId: series.id,
          characterKey: "ivory",
          view: reference.view,
          status: "approved",
          id: { not: reference.id },
        },
        data: { status: "superseded" },
      });
      const updated = await tx.animCharacterReference.updateMany({
        where: { id: reference.id, status: "candidate" },
        data: {
          status: "approved",
          decidedByStaffId: owner.id,
          decidedAt: new Date(),
        },
      });
      if (updated.count !== 1) throw new Error("invalid_transition");
      return tx.animCharacterReference.findUniqueOrThrow({ where: { id: reference.id } });
    });
  }

  await prisma.animAsset.update({
    where: { id: asset.id },
    data: { approved: true, characterId: ivoryCharacter.id },
  });

  console.log(JSON.stringify({
    imported: true,
    referenceId: reference.id,
    assetId: asset.id,
    sha256: asset.sha256,
    mediaApproved: true,
    pilotUrl: "https://sistersflowers.vn/admin/animation/series/" + series.id + "/pilot",
    paid: false,
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.\$disconnect();
    try { fs.unlinkSync(process.env.REMOTE_PNG); } catch (_) {}
  });
JS
REMOTE_PNG="\$REMOTE_PNG" node "\$TMP_SCRIPT"
rm -f "\$TMP_SCRIPT"
REMOTE

echo "Done. Open the printed pilotUrl — reference should be ready. Then Prepare Wan permit → Enable paid → Run."
