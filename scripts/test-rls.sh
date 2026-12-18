#!/usr/bin/env bash
# Runs the pgTAP RLS suite.
#  * If a local Supabase stack is running (`pnpm supabase start`), uses `supabase test db` (CI path).
#  * Otherwise (or with RLS_USE_SHIM=1) falls back to a throwaway database on a plain local PostgreSQL (needs pgTAP + pg_prove),
#    with scripts/supabase-shim/shim.sql standing in for Supabase's auth schema and roles.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -z "${RLS_USE_SHIM:-}" ] && pnpm exec supabase status >/dev/null 2>&1; then
  exec pnpm exec supabase test db
fi

DB="${RLS_TEST_DB:-appointly_rls_test}"
PSQL=(psql -X -q -v ON_ERROR_STOP=1)
echo "supabase stack not running — using local PostgreSQL database '$DB' with the auth shim"
dropdb --if-exists "$DB"
createdb "$DB"
"${PSQL[@]}" -d "$DB" -f scripts/supabase-shim/shim.sql
"${PSQL[@]}" -d "$DB" -c "alter database \"$DB\" set search_path = public, extensions"
for f in supabase/migrations/*.sql; do
  "${PSQL[@]}" -d "$DB" -f "$f"
done
# Like `supabase db reset`: seed after migrations, so tests also run against a populated database.
"${PSQL[@]}" -d "$DB" -f supabase/seed.sql
pg_prove -d "$DB" --ext .sql -r supabase/tests/database
