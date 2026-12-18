-- Every table in `public` must have RLS enabled, and `anon` must hold no table privileges (CLAUDE.md);
-- the server's secret-key role must reach every table (new tables are not covered by the baseline grant).
begin;
select plan(4);

select is(
  (select array_agg(c.relname::text order by c.relname)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity),
  null,
  'every public table has row level security enabled'
);

select is(
  (select array_agg(distinct table_name::text order by table_name::text)
     from information_schema.role_table_grants
    where table_schema = 'public' and grantee = 'anon'),
  null,
  'anon has no direct table privileges in public'
);

select is(
  (select array_agg(p.proname::text order by p.proname)
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosecdef
      and has_function_privilege('anon', p.oid, 'execute')),
  -- Allowlist: read-only booking-page functions returning public data only (120-public-read).
  array['public_availability_inputs', 'public_business'],
  'anon can execute only the allowlisted public read functions'
);

select is(
  (select array_agg(c.relname::text order by c.relname)
     from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind = 'r'
      and not has_table_privilege('service_role', c.oid, 'select, insert, update, delete')),
  null,
  'the server (secret key) can reach every public table'
);

select * from finish();
rollback;
