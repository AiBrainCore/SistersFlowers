#!/usr/bin/env bash
# One-time VPS unlock for the first Ivory Wan shot after budget approval.
# Daily series / episode work stays in Animation Studio admin UI — not this script.
#
#   CONFIRM=APPROVE_S01E01_BUDGET_0_80 bash scripts/mac-run-first-ivory-shot.sh
#
# Prerequisites on VPS:
# - fal key saved in Animation Studio provider settings (encrypted)
# - ANIMATION_SECRETS_KEY configured
# Never prints secrets.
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

SSH_BASE=(ssh -o StrictHostKeyChecking=accept-new)
if [ -n "${SSHPASS:-${SSH_PASS:-}}" ]; then
  export SSHPASS="${SSHPASS:-$SSH_PASS}"
  SSH_BASE=(sshpass -e ssh -o StrictHostKeyChecking=accept-new)
fi

echo "== First Ivory shot under S01E01 budget \$0.80 =="
echo "VPS: $VPS"
echo "This script only unlocks the server. The video is started in the Animation Studio UI."

# 1) Ensure paid authorization env is on (already done if paid_auth_ready=yes earlier)
AUTHORIZE=yes bash "$ROOT/scripts/mac-enable-animation-paid-auth.sh"

# 2) Creative package — optional; UI button on IVORY series page is preferred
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
# Write under APP_DIR so relative imports resolve. Avoid `tsx -e` (CJS, no top-level await).
TMP_SCRIPT="$APP_DIR/.tmp-enable-ivory-paid-pilot.ts"
cat > "$TMP_SCRIPT" <<'TS'
import { prisma } from "./src/lib/db.ts";

async function main() {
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
  const hero = ivory
    ? await prisma.animCharacterReference.findFirst({
        where: { seriesId: ivory.id, characterKey: "ivory", view: "hero", status: "approved" },
        orderBy: { createdAt: "desc" },
      })
    : null;
  const asset = hero?.assetId
    ? await prisma.animAsset.findUnique({ where: { id: hero.assetId } })
    : null;
  console.log(JSON.stringify({
    paidOn: true,
    publishing: false,
    ivoryHeroApproved: Boolean(hero),
    ivoryMediaApproved: Boolean(asset?.approved),
    seriesId: ivory?.id || "",
    openPilot: ivory ? `/admin/animation/series/${ivory.id}/pilot` : "",
    next: hero && asset?.approved
      ? "Open Pilot → Run first Wan 480p shot → Fetch → Emergency stop"
      : "In admin: Characters → approve Ivory hero + Approve for media, then Pilot → Run",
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

echo ""
echo "SERVER UNLOCK DONE — leave the terminal. First visual is in the browser:"
echo "1. https://sistersflowers.vn/admin/animation → open IVORY"
echo "2. If titles still look generic: click Apply creative package as drafts"
echo "3. Characters: approve Ivory hero + Approve for media (if not already)"
echo "4. Open Pilot / Test scene"
echo "5. Prepare first Wan 480p permit (if needed; turn paid off briefly only if the page asks)"
echo "6. Providers → Enable paid media for pilot (if paid not already on)"
echo "7. Pilot → Run first Wan 480p shot → Fetch result"
echo "8. Emergency stop paid media"
echo "Hard cap: first clip max \$0.10 · episode path \$0.80"
echo "You will NOT use terminal for every series — only rare server unlocks like this."
