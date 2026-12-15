#!/usr/bin/env bash
# Approve Ivory hero + media for the first Wan shot on production.
# Works with code already on the VPS (register / decide / approveAssetForMedia).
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
set -a
# shellcheck disable=SC1091
source .env
set +a
TMP_SCRIPT="$APP_DIR/.tmp-prepare-ivory-hero-media.ts"
cat > "$TMP_SCRIPT" <<'TS'
import { prisma } from "./src/lib/db.ts";
import {
  decideCharacterReference,
  registerCharacterReference,
} from "./src/features/animation-studio/continuity-library.ts";
import { approveAssetForMedia } from "./src/features/animation-studio/media-generation.ts";

async function main() {
  const series = await prisma.animSeries.findFirst({ where: { slug: "ivory" } });
  if (!series) throw new Error("ivory missing");
  const owner = await prisma.staffUser.findFirst({ where: { role: "owner", active: true } });
  if (!owner) throw new Error("owner missing");
  const staff = { cityScope: owner.cityScope };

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
    reference = await registerCharacterReference({
      seriesId: series.id,
      assetId: preferred.id,
      characterKey: "ivory",
      view: "hero",
      origin: "candidate",
      notes: "Owner Mac prepare for first Wan shot",
      staffId: owner.id,
      staff,
    });
  }

  if (reference.status === "candidate") {
    reference = await decideCharacterReference({
      referenceId: reference.id,
      staffId: owner.id,
      approve: true,
      seriesId: series.id,
      staff,
    });
  }

  if (!reference.assetId) throw new Error("ivory_hero_image_missing");
  await approveAssetForMedia({
    seriesId: series.id,
    assetId: reference.assetId,
    staffId: owner.id,
    staff,
  });

  const asset = await prisma.animAsset.findUnique({ where: { id: reference.assetId } });
  console.log(JSON.stringify({
    referenceId: reference.id,
    assetId: reference.assetId,
    referenceStatus: reference.status,
    mediaApproved: Boolean(asset?.approved),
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
TS
npx tsx "$TMP_SCRIPT"
rm -f "$TMP_SCRIPT"
REMOTE

echo "Done. Open the printed pilotUrl — it should say the Ivory reference is ready."
