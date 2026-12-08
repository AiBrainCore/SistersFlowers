#!/usr/bin/env bash
# Delete a duplicate studio order from production (frees sale-code sequence).
# Run from Mac with DB URL available (secrets/supabase.env or .env.local).
#
#   bash scripts/mac-delete-order.sh DL-261208-003
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CODE="${1:-}"
if [ -z "$CODE" ]; then
  echo "Usage: bash scripts/mac-delete-order.sh DL-261208-003"
  exit 1
fi

ENV_ARGS=()
if [ -f "$ROOT/.env.local" ]; then
  ENV_ARGS+=(--env-file="$ROOT/.env.local")
fi
if [ -f "$ROOT/secrets/supabase.env" ]; then
  ENV_ARGS+=(--env-file="$ROOT/secrets/supabase.env")
fi
if [ -f "$ROOT/.env" ]; then
  ENV_ARGS+=(--env-file="$ROOT/.env")
fi

cd "$ROOT"
echo "== dry-run $CODE =="
node "${ENV_ARGS[@]}" scripts/delete-order-by-code.mjs "$CODE"
echo "== apply delete =="
DELETE_ORDER_APPLY=1 node "${ENV_ARGS[@]}" scripts/delete-order-by-code.mjs "$CODE"
echo "DONE."
