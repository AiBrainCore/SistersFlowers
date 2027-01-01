#!/usr/bin/env bash
# Production deploy on Superdata VPS — pull main, build, restart.
# Usage:
#   bash scripts/deploy-production.sh           # rebuild only when git moved
#   bash scripts/deploy-production.sh force     # always rebuild (webhook / recovery)
#   FORCE_DEPLOY=1 bash scripts/deploy-production.sh
#
# True zero-downtime-during-build: compile into .next.new via NEXT_DIST_DIR so
# the live `.next` stays on disk the whole time. Swap + restart only after
# Build OK. Stale locks (>25m) are cleared so a hung npm build cannot brick forever.
set -euo pipefail

APP_DIR="${APP_DIR:-/var/www/sisters-flowers}"
BRANCH="${BRANCH:-main}"
LOCK_FILE="${LOCK_FILE:-/tmp/sisters-flowers-deploy.lock}"
LOCK_PID_FILE="${LOCK_PID_FILE:-/tmp/sisters-flowers-deploy.pid}"
LOG_FILE="${LOG_FILE:-/var/log/sisters-flowers-deploy.log}"
STALE_LOCK_MINUTES="${STALE_LOCK_MINUTES:-25}"
MODE="${1:-auto}"
if [ "${FORCE_DEPLOY:-0}" = "1" ]; then
  MODE="force"
fi
SCRIPT_SELF="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
# Hash before git reset — compare after pull to decide whether to re-exec.
if [ -z "${SF_DEPLOY_SCRIPT_HASH:-}" ]; then
  SF_DEPLOY_SCRIPT_HASH="$(sha256sum "$SCRIPT_SELF" 2>/dev/null | awk '{print $1}')"
  export SF_DEPLOY_SCRIPT_HASH
fi

clear_stale_lock() {
  if [ ! -f "$LOCK_FILE" ]; then
    return 0
  fi
  # Busybox/GNU find: delete lock if older than N minutes
  find "$LOCK_FILE" -mmin "+${STALE_LOCK_MINUTES}" -print -delete 2>/dev/null | while read -r _; do
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) cleared stale deploy lock (>${STALE_LOCK_MINUTES}m)" | tee -a "$LOG_FILE"
  done
  if [ -f "$LOCK_PID_FILE" ]; then
    old_pid="$(cat "$LOCK_PID_FILE" 2>/dev/null || true)"
    if [ -n "${old_pid:-}" ] && ! kill -0 "$old_pid" 2>/dev/null; then
      rm -f "$LOCK_FILE" "$LOCK_PID_FILE"
      echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) cleared deploy lock (pid $old_pid dead)" | tee -a "$LOG_FILE"
    fi
  fi
}

# Re-exec after git sync inherits fd 9 (flock). Skip re-open so we keep the lock.
if [ "${SF_DEPLOY_LOCK_HELD:-0}" != "1" ]; then
  clear_stale_lock
  exec 9>"$LOCK_FILE"
  if [ "$MODE" = "force" ]; then
    # GitHub webhook must not lose to a short cron noop — wait up to 2 minutes.
    if ! flock -w 120 9; then
      echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) force deploy: lock busy >120s — abort" | tee -a "$LOG_FILE"
      exit 1
    fi
  elif ! flock -n 9; then
    echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) deploy already running — skip" | tee -a "$LOG_FILE"
    exit 0
  fi
  export SF_DEPLOY_LOCK_HELD=1
fi
echo "$$" >"$LOCK_PID_FILE"
trap 'rm -f "$LOCK_PID_FILE"' EXIT

{
  echo "===== $(date -u +%Y-%m-%dT%H:%M:%SZ) deploy start mode=${MODE} ====="
  cd "$APP_DIR"

  git fetch origin "$BRANCH"
  LOCAL=$(git rev-parse HEAD)
  REMOTE=$(git rev-parse "origin/$BRANCH")

  NEED_BUILD=0
  DID_RESET=0
  # Survives re-exec: auto mode after git reset must still rebuild .next
  # (otherwise LOCAL==REMOTE + existing .next → false noop with stale assets).
  if [ "${SF_DEPLOY_NEED_BUILD:-0}" = "1" ]; then
    NEED_BUILD=1
  fi
  if [ "$LOCAL" != "$REMOTE" ]; then
    echo "Updating $LOCAL -> $REMOTE"
    git reset --hard "origin/$BRANCH"
    NEED_BUILD=1
    DID_RESET=1
  elif [ "$MODE" = "force" ] || [ "$NEED_BUILD" = "1" ]; then
    if [ "$MODE" = "force" ]; then
      echo "Git already at $LOCAL — force rebuild"
    else
      echo "Git already at $LOCAL — rebuild required after sync"
    fi
    git reset --hard "origin/$BRANCH"
    NEED_BUILD=1
    DID_RESET=1
  elif [ ! -f .next/BUILD_ID ] || [ ! -d .next/static ]; then
    echo "Missing .next build artifacts — rebuilding"
    NEED_BUILD=1
  else
    # A failed build leaves git at the new SHA and the previous .next in place.
    # Without this marker, later auto deploys would noop forever.
    BUILT_SHA=""
    if [ -f .deploy-built-sha ]; then
      BUILT_SHA="$(tr -d '[:space:]' < .deploy-built-sha)"
    fi
    if [ "$BUILT_SHA" != "$LOCAL" ]; then
      echo "Live build marker ${BUILT_SHA:-missing} does not match $LOCAL — rebuilding"
      NEED_BUILD=1
    else
      echo "Already up to date ($LOCAL) with .next present"
      if [ -f scripts/fix-nginx-perf.sh ]; then
        bash scripts/fix-nginx-perf.sh || echo "nginx perf fix skipped/failed (non-fatal)"
      fi
      echo "===== deploy noop ====="
      exit 0
    fi
  fi

  # Re-exec only when this script changed on disk — otherwise we keep NEED_BUILD
  # in the same bash process and rebuild immediately (avoids auto-noop races).
  if [ "$DID_RESET" = "1" ] && [ -z "${SF_DEPLOY_BOOTSTRAPPED:-}" ]; then
    SCRIPT_HASH_NOW="$(sha256sum "$SCRIPT_SELF" 2>/dev/null | awk '{print $1}')"
    if [ -n "${SF_DEPLOY_SCRIPT_HASH:-}" ] && [ -n "$SCRIPT_HASH_NOW" ] && [ "$SF_DEPLOY_SCRIPT_HASH" != "$SCRIPT_HASH_NOW" ]; then
      echo "Deploy script changed on disk — re-exec so updates apply"
      export SF_DEPLOY_BOOTSTRAPPED=1
      export SF_DEPLOY_LOCK_HELD=1
      export SF_DEPLOY_NEED_BUILD=1
      export FORCE_DEPLOY
      exec bash "$SCRIPT_SELF" "$MODE"
    fi
  fi

  if [ -f scripts/ensure-auth-env.mjs ]; then
    echo "Ensuring Supabase Auth public env on .env"
    node scripts/ensure-auth-env.mjs
  fi

  if [ -f .env ] && grep -qE '^VAPID_PUBLIC_KEY=.+' .env && grep -qE '^VAPID_PRIVATE_KEY=.+' .env; then
    echo "VAPID keys present in .env (staff push)"
  else
    echo "WARN: VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY missing in .env — staff phone alerts will show “not configured”."
    echo "      From Mac: bash scripts/mac-apply-vapid-env.sh"
  fi

  # Seed + prerender need more than one pooled connection.
  # Keep the pool modest (Supabase session/pooler caps) but high enough that
  # sitemap + shop static generation do not trip Prisma P2024 mid-build.
  if [ -f .env ]; then
    if grep -qE 'connection_limit=(1|5)\b' .env; then
      sed -i -E 's/connection_limit=(1|5)/connection_limit=10/g' .env
      echo "Raised DATABASE_URL connection_limit → 10 for build/runtime"
    fi
    if grep -q 'pool_timeout=' .env; then
      sed -i -E 's/pool_timeout=[0-9]+/pool_timeout=20/g' .env
      echo "Raised DATABASE_URL pool_timeout → 20s for build/runtime"
    elif grep -q 'connection_limit=' .env; then
      # Append pool_timeout beside an existing query string if missing.
      sed -i -E 's|(connection_limit=[0-9]+)|\1\&pool_timeout=20|g' .env
      echo "Added DATABASE_URL pool_timeout=20 for build/runtime"
    fi
  fi

  npm ci || npm install
  npx prisma generate

  # npm run build runs prisma migrate deploy before compiling. Refuse an
  # unknown/destructive pending migration while the previous app is live.
  # Manual releases must first ship a compatible app version, verify an
  # independently stored backup, and apply the migration separately.
  echo "Checking pending migrations before the sidecar build"
  if [ -f .env ]; then
    node --env-file=.env --import tsx scripts/deploy-migration-gate.ts
  else
    node --import tsx scripts/deploy-migration-gate.ts
  fi

  # tsconfig.json and next-env.d.ts typecheck the live `.next/types` tree.
  # Production compiles into `.next.new`, so refresh validators from the
  # checked-out source first. Run typegen with the default dist dir: setting
  # NEXT_DIST_DIR=.next.new makes Next rewrite tsconfig.json.
  # The running Node process does not read these TypeScript files.
  echo "Refreshing Next.js route types for the checked-out source"
  rm -rf .next/types .next/dev/types
  unset NEXT_DIST_DIR
  if ! npx next typegen; then
    echo "ERROR: next typegen failed"
    echo "Live .next left in place — site should still be up"
    exit 1
  fi
  if ! grep -q './.next/types/routes.d.ts' next-env.d.ts; then
    echo "ERROR: next-env.d.ts no longer points at live .next types"
    echo "Live .next left in place — site should still be up"
    exit 1
  fi
  git checkout -- tsconfig.json

  # Build into a sidecar distDir — live `.next` keeps serving throughout.
  export NEXT_DIST_DIR=".next.new"
  rm -rf .next.new
  echo "Building into $NEXT_DIST_DIR (live .next untouched)"

  set +e
  NODE_OPTIONS='--max-old-space-size=2048' npm run build
  BUILD_RC=$?
  set -e

  # next build rewrites tsconfig.json and next-env.d.ts to the sidecar dist dir.
  git checkout -- tsconfig.json
  cat > next-env.d.ts <<'EOF'
/// <reference types="next" />
/// <reference types="next/image-types/global" />
import "./.next/types/routes.d.ts";
import "./.next/types/root-params.d.ts";

// NOTE: This file should not be edited
// see https://nextjs.org/docs/app/api-reference/config/typescript for more information.
EOF

  if [ "$BUILD_RC" -ne 0 ] || [ ! -f .next.new/BUILD_ID ] || [ ! -d .next.new/static ]; then
    echo "ERROR: next build failed (rc=$BUILD_RC) or missing .next.new/static"
    rm -rf .next.new
    echo "Live .next left in place — site should still be up"
    exit 1
  fi

  echo "Build OK ($(cat .next.new/BUILD_ID)) — swapping into place"
  # Brief cutover: stop → swap → start so nothing reads a half-moved tree.
  systemctl stop sisters-flowers || true
  rm -rf .next.prev
  if [ -d .next ]; then
    mv .next .next.prev
  fi
  mv .next.new .next
  systemctl start sisters-flowers
  sleep 2
  if ! systemctl is-active --quiet sisters-flowers; then
    echo "ERROR: service failed to start after swap — restoring previous .next"
    systemctl stop sisters-flowers || true
    rm -rf .next
    if [ -d .next.prev ]; then
      mv .next.prev .next
    fi
    systemctl start sisters-flowers || true
    exit 1
  fi
  rm -rf .next.prev
  git rev-parse HEAD > .deploy-built-sha
  cat .next/BUILD_ID > .deploy-built-id
  systemctl --no-pager --full status sisters-flowers | head -15

  # Prefer nginx disk static when the HTTPS vhost still proxies /_next/static to Node.
  if [ -f scripts/fix-nginx-static.sh ]; then
    bash scripts/fix-nginx-static.sh || echo "nginx static fix skipped/failed (non-fatal)"
  fi

  # HTTP/2 + gzip for CSS/JS/XML. PageSpeed mobile LCP was stuck on HTTP/1.1
  # and uncompressed static assets.
  if [ -f scripts/fix-nginx-perf.sh ]; then
    bash scripts/fix-nginx-perf.sh || echo "nginx perf fix skipped/failed (non-fatal)"
  fi

  echo "===== deploy done ====="
} >>"$LOG_FILE" 2>&1
