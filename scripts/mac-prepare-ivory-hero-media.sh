#!/usr/bin/env bash
# Approve Ivory hero + media for the first Wan shot on production.
# Uses local node_modules/@prisma/client via plain Node (no npx tsx).
# Does NOT enable paid generation and does NOT call fal.
#
#   CONFIRM=PREPARE_IVORY_HERO_MEDIA bash scripts/mac-prepare-ivory-hero-media.sh
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
if [ -f "$ROOT/secrets/server.env" ]; then
  set -a
  # shellcheck source=/dev/null
  source "$ROOT/secrets/server.env"
  set +a
fi

if [ "${CONFIRM:-}" != "PREPARE_IVORY_HERO_MEDIA" ]; then
  echo "Refusing: set CONFIRM=PREPARE_IVORY_HERO_MEDIA"
  exit 1
fi

VPS="${VPS:-${SSH_USER:-root}@${SSH_HOST:-45.117.171.54}}"
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
fi

echo "== Prepare Ivory hero + media approval on VPS =="
echo "VPS: $VPS"
echo "No paid generation. No fal call."

"${SSH_BASE[@]}" "$VPS" "bash -s" <<'REMOTE'
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
cd "$APP_DIR"
if [ ! -f .env ]; then
  echo "missing .env"
  exit 1
fi
if [ ! -d node_modules/@prisma/client ]; then
  echo "BLOCKER: node_modules/@prisma/client missing in $APP_DIR"
  echo "Wait for deploy to finish (npm ci + prisma generate), then retry."
  exit 2
fi
set -a
# shellcheck disable=SC1091
source .env
set +a
TMP_SCRIPT="$APP_DIR/.tmp-prepare-ivory-hero-media.cjs"
cat > "$TMP_SCRIPT" <<'JS'
const { PrismaClient } = require("@prisma/client");
const prisma = new PrismaClient();

async function main() {
  const series = await prisma.animSeries.findFirst({ where: { slug: "ivory" } });
  if (!series) throw new Error("ivory missing");
  const owner = await prisma.staffUser.findFirst({ where: { role: "owner", active: true } });
  if (!owner) throw new Error("owner missing");

  let reference = await prisma.animCharacterReference.findFirst({
    where: {
      seriesId: series.id,
      characterKey: "ivory",
      view: { not: "board" },
      status: { in: ["candidate", "approved"] },
    },
    orderBy: { createdAt: "desc" },
  });

  if (!reference?.assetId) {
    const ivoryCharacter = await prisma.animCharacter.findFirst({
      where: { seriesId: series.id, key: "ivory" },
    });
    const assets = await prisma.animAsset.findMany({
      where: {
        seriesId: series.id,
        visibility: "private",
        mimeType: { startsWith: "image/" },
        NOT: { source: "mock" },
      },
      orderBy: { createdAt: "desc" },
      take: 60,
    });
    const preferred =
      assets.find((asset) => ivoryCharacter && asset.characterId === ivoryCharacter.id)
      || assets.find((asset) => asset.kind === "reference")
      || assets[0];
    if (!preferred) {
      throw new Error("ivory_hero_image_missing: upload a private Ivory hero image in Image import first");
    }
    const latest = await prisma.animCharacterReference.findFirst({
      where: { seriesId: series.id, characterKey: "ivory", view: "hero" },
      orderBy: { version: "desc" },
    });
    reference = await prisma.animCharacterReference.create({
      data: {
        seriesId: series.id,
        characterId: ivoryCharacter?.id || null,
        characterKey: "ivory",
        assetId: preferred.id,
        origin: "candidate",
        view: "hero",
        version: (latest?.version || 0) + 1,
        status: "candidate",
        sha256: preferred.sha256,
        notes: "Owner Mac prepare for first Wan shot",
        createdByStaffId: owner.id,
      },
    });
  }

  if (reference.status === "candidate") {
    reference = await prisma.$transaction(async (tx) => {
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

  if (!reference.assetId) throw new Error("ivory_hero_image_missing");
  const asset = await prisma.animAsset.findUnique({ where: { id: reference.assetId } });
  if (!asset || asset.seriesId !== series.id || asset.visibility !== "private") {
    throw new Error("reference_not_private");
  }
  if (asset.source === "mock") throw new Error("simulation_not_media");
  const refs = await prisma.animCharacterReference.findMany({
    where: { assetId: asset.id, seriesId: series.id },
  });
  const keys = new Set(refs.map((row) => row.characterKey).filter(Boolean));
  if (refs.some((row) => row.view === "board" && !row.characterKey) || keys.size > 1) {
    throw new Error("shared_board_not_media");
  }
  await prisma.animAsset.update({
    where: { id: asset.id },
    data: { approved: true },
  });

  console.log(JSON.stringify({
    referenceId: reference.id,
    assetId: reference.assetId,
    referenceStatus: reference.status,
    mediaApproved: true,
    pilotUrl: `https://sistersflowers.vn/admin/animation/series/${series.id}/pilot`,
    paid: false,
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
JS
node "$TMP_SCRIPT"
rm -f "$TMP_SCRIPT"
REMOTE

echo "Done. Open the printed pilotUrl — it should say the Ivory reference is ready."
echo "Or after deploy: Pilot → Prepare Ivory for first shot."
