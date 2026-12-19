#!/usr/bin/env bash
# Apply the IVORY creative package on production (Issue #368).
# Prefer the Animation Studio UI button instead when the VPS already has the latest app:
#   /admin/animation → IVORY → "Apply creative package as drafts"
#
#   CONFIRM=APPLY_IVORY_CREATIVE_PACKAGE bash scripts/mac-apply-ivory-creative-package.sh
#
# Rules:
# - Does not approve media references.
# - Does not enable paid generation.
# - Does not submit fal jobs.
# - Never prints secrets.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
if [ -f "$ROOT/secrets/server.env" ]; then
  set -a
  # shellcheck source=/dev/null
  source "$ROOT/secrets/server.env"
  set +a
fi

if [ "${CONFIRM:-}" != "APPLY_IVORY_CREATIVE_PACKAGE" ]; then
  echo "Refusing: set CONFIRM=APPLY_IVORY_CREATIVE_PACKAGE"
  exit 1
fi

VPS="${VPS:-${SSH_USER:-root}@${SSH_HOST:-45.117.171.54}}"
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
fi

echo "== Apply IVORY creative package on VPS =="
echo "VPS target: $VPS"
echo "App dir: $APP_DIR"
echo "Paid generation stays off. Media approvals stay manual."
echo "Tip: you can also click Apply creative package in /admin/animation (IVORY series)."

"${SSH_BASE[@]}" "$VPS" "bash -s" <<'REMOTE'
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
cd "$APP_DIR"
if [ ! -f .env ]; then
  echo "missing .env"
  exit 1
fi
set -a
# shellcheck disable=SC1091
source .env
set +a
# Write under APP_DIR so relative imports resolve. Avoid `tsx -e` (CJS, no top-level await).
TMP_SCRIPT="$APP_DIR/.tmp-apply-ivory-creative-package.ts"
cat > "$TMP_SCRIPT" <<'TS'
import { prisma } from "./src/lib/db.ts";
import {
  applyIvoryCreativePackage,
  previewIvoryCreativePackage,
} from "./src/features/animation-studio/ivory-creative-package.ts";

async function main() {
  const series = await prisma.animSeries.findFirst({ where: { slug: "ivory" } });
  if (!series) throw new Error("ivory missing");
  const owner = await prisma.staffUser.findFirst({ where: { role: "owner", active: true } });
  if (!owner) throw new Error("owner missing");
  const preview = await previewIvoryCreativePackage(series.id, { cityScope: owner.cityScope });
  console.log(JSON.stringify({
    currentTitle: preview.currentTitleEn,
    willUpdateTitle: preview.willUpdateSeriesTitle,
    episodeUpdates: preview.updatesEpisodeCount,
  }, null, 2));
  const result = await applyIvoryCreativePackage({
    seriesId: series.id,
    staffId: owner.id,
    staff: { cityScope: owner.cityScope },
    importBlackEnvelopeDraft: true,
    recordAlbertDesignLock: true,
  });
  await prisma.staffAuditLog.create({
    data: {
      staffId: owner.id,
      staffEmail: owner.email,
      staffName: owner.name,
      role: owner.role,
      action: "animation.ivory.albert_design_lock",
      entityType: "animation_series",
      entityId: series.id,
      summary: "Albert creative design lock — sheet 03 recorded with creative package apply",
    },
  });
  console.log(JSON.stringify({
    blackEnvelopeDraftId: result.blackEnvelopeDraftId,
    applied: true,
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
if [ -x "$APP_DIR/node_modules/.bin/tsx" ]; then
  "$APP_DIR/node_modules/.bin/tsx" "$TMP_SCRIPT"
else
  echo "BLOCKER: local node_modules/.bin/tsx missing (do not use npx tsx — it breaks @prisma/client resolution)"
  exit 2
fi
rm -f "$TMP_SCRIPT"
REMOTE

echo "Done. Next: Animation Studio UI — approve Ivory hero for media, then Pilot → first Wan shot."
