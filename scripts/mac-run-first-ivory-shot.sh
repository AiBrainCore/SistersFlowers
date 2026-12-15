#!/usr/bin/env bash
# Run the first authorized Wan 2.2 Turbo 480p Ivory shot on production.
# Budget must already be owner-approved (APPROVE S01E01 BUDGET $0.80).
#
#   CONFIRM=APPROVE_S01E01_BUDGET_0_80 bash scripts/mac-run-first-ivory-shot.sh
#
# Prerequisites on VPS:
# - fal key saved in Animation Studio provider settings (encrypted)
# - ANIMATION_SECRETS_KEY configured
# This script sets ANIMATION_PAID_MEDIA_AUTHORIZED=yes, enables paid media flags,
# prepares/approves the pilot permit path via admin instructions, and prints next UI steps.
# It does NOT print secrets.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck disable=SC1091
if [ -f "$ROOT/secrets/server.env" ]; then
  set -a
  # shellcheck source=/dev/null
  source "$ROOT/secrets/server.env"
  set +a
fi

if [ "${CONFIRM:-}" != "APPROVE_S01E01_BUDGET_0_80" ]; then
  echo "Refusing: set CONFIRM=APPROVE_S01E01_BUDGET_0_80"
  exit 1
fi

VPS="${VPS:-${SSH_USER:-root}@${SSH_HOST:-45.117.171.54}}"
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
SERVICE="${SERVICE:-sisters-flowers}"

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
fi

echo "== First Ivory shot under S01E01 budget \$0.80 =="
echo "VPS: $VPS"

# 1) Ensure paid authorization env is on
AUTHORIZE=yes bash "$ROOT/scripts/mac-enable-animation-paid-auth.sh"

# 2) Apply creative package if titles still generic
CONFIRM=APPLY_IVORY_CREATIVE_PACKAGE bash "$ROOT/scripts/mac-apply-ivory-creative-package.sh" || true

# 3) Enable paid media flags in DB (generation only; publishing stays off)
"${SSH_BASE[@]}" "$VPS" "bash -s" <<'REMOTE'
set -euo pipefail
APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
cd "$APP_DIR"
set -a
# shellcheck disable=SC1091
source .env
set +a
npx tsx -e '
import { prisma } from "./src/lib/db.ts";
await prisma.animStudioSetting.update({
  where: { id: "default" },
  data: {
    paidGenerationEnabled: true,
    paidMediaEnabled: true,
    paidVoiceEnabled: false,
    paidLipSyncEnabled: false,
    publishingEnabled: false,
  },
});
const ivory = await prisma.animSeries.findFirst({ where: { slug: "ivory" } });
const hero = ivory ? await prisma.animCharacterReference.findFirst({
  where: { seriesId: ivory.id, characterKey: "ivory", view: "hero", status: "approved" },
  orderBy: { createdAt: "desc" },
}) : null;
const asset = hero?.assetId ? await prisma.animAsset.findUnique({ where: { id: hero.assetId } }) : null;
console.log(JSON.stringify({
  paidOn: true,
  publishing: false,
  ivoryHeroApproved: Boolean(hero),
  ivoryMediaApproved: Boolean(asset?.approved),
  next: hero && asset?.approved
    ? "Open /admin/animation/series/"+ivory.id+"/pilot → Prepare permit (if needed) → Run first Wan 480p shot → Fetch result → Emergency stop"
    : "In admin: Character designs → approve Ivory hero + Approve asset for media, then open Pilot and Run first Wan 480p shot",
}, null, 2));
await prisma.$disconnect();
'
REMOTE

echo ""
echo "Owner UI (production):"
echo "1. /admin/animation → open IVORY → Character designs: approve Ivory hero + media"
echo "2. /admin/animation/series/<id>/pilot → Prepare first Wan 480p permit (paid off first if required)"
echo "3. If permit needs paid off: turn paid off, approve permit, re-enable paid, Run first Wan 480p shot"
echo "4. Fetch result, then Emergency stop paid media"
echo "Hard cap for this episode path: \$0.80. First clip max \$0.10."
