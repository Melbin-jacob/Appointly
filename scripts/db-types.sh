#!/usr/bin/env bash
# Regenerate packages/db/src/database.types.ts from the local Supabase database.
# Writes to a temp file first so a failed run (stack down) never truncates the committed types.
set -euo pipefail
out=packages/db/src/database.types.ts
tmp="$(mktemp)"
trap 'rm -f "$tmp"' EXIT
supabase gen types typescript --schema public >"$tmp"
if ! grep -q "export type Database" "$tmp"; then
  echo "db:types: generator produced no types (is the local stack running?)" >&2
  exit 1
fi
mv "$tmp" "$out"
prettier --write "$out" >/dev/null
