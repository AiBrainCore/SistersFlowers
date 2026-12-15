#!/usr/bin/env bash
# Apply the IVORY creative package on production (Issue #368).
# Run from a Mac that already has SSH access to the Sisters Flowers VPS.
# Cloud agents usually cannot reach Superdata :22.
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
npx tsx -e '
import { prisma } from "./src/lib/db.ts";
import { applyIvoryCreativePackage, previewIvoryCreativePackage } from "./src/features/animation-studio/ivory-creative-package.ts";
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
await prisma.$disconnect();
'
REMOTE

echo "Done. Next: approve Ivory hero media reference, then authorize one Wan 480p trial."
