-- Test helpers shared by every pgTAP file. Runs first (alphabetical) and is NOT rolled back, so the
-- `tests` schema persists for the rest of the suite. Never shipped as a migration.
create extension if not exists pgtap with schema extensions;

create schema if not exists tests;
grant usage on schema tests to anon, authenticated, service_role;

-- Create an auth user (confirmed by default) and return its id.
create or replace function tests.create_user(p_email text, p_confirmed boolean default true)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid := gen_random_uuid();
begin
  insert into auth.users (id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
                          created_at, updated_at)
  values (v_id, 'authenticated', 'authenticated', p_email, case when p_confirmed then now() end,
          '{"provider":"email","providers":["email"]}', '{}', now(), now());
  return v_id;
end;
$$;

-- Act as an authenticated user for the rest of the transaction.
create or replace function tests.authenticate_as(p_user_id uuid)
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims',
    json_build_object('sub', p_user_id, 'role', 'authenticated', 'aud', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', p_user_id::text, true);
  execute 'set local role authenticated';
end;
$$;

-- Act as an anonymous visitor.
create or replace function tests.authenticate_as_anon()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'set local role anon';
end;
$$;

-- Back to the superuser test runner (bypasses RLS) for fixtures/assertions.
create or replace function tests.clear_authentication()
returns void
language plpgsql
as $$
begin
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
  execute 'reset role';
end;
$$;

grant execute on all functions in schema tests to anon, authenticated, service_role;

select plan(1);
select has_function('tests', 'authenticate_as', array['uuid'], 'test helpers installed');
select * from finish();
