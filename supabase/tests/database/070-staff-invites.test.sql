-- Staff invites: owner-only table access; acceptance only via the secret-key RPC, validating status,
-- expiry and existing membership; acceptance creates a linked staff row + hours atomically.
begin;
select plan(19);

insert into auth.users (id, email, email_confirmed_at) values
  ('a7000000-0000-4000-8000-000000000001', 'owner@inv.dev', now()),
  ('a7000000-0000-4000-8000-000000000002', 'joiner@inv.dev', now()),
  ('a7000000-0000-4000-8000-000000000003', 'devon@inv.dev', now()),
  ('a7000000-0000-4000-8000-000000000004', 'other@inv.dev', now());
insert into public.businesses (id, owner_id, name, slug, address) values
  ('a7000000-1111-4000-8000-000000000001', 'a7000000-0000-4000-8000-000000000001', 'Inv Shop', 'inv-shop', '1 St');
insert into public.staff (id, business_id, user_id, display_name, color) values
  ('a7000000-2222-4000-8000-000000000001', 'a7000000-1111-4000-8000-000000000001',
   'a7000000-0000-4000-8000-000000000003', 'Devon K.', '#2F6F8F');
insert into public.staff_invites (id, business_id, token_hash, name, email, status, expires_at) values
  ('a7000000-4444-4000-8000-000000000001', 'a7000000-1111-4000-8000-000000000001', repeat('1', 64), 'Aisha', 'joiner@inv.dev', 'pending', now() + interval '1 day'),
  ('a7000000-4444-4000-8000-000000000002', 'a7000000-1111-4000-8000-000000000001', repeat('2', 64), 'Old', 'x@inv.dev', 'pending', now() - interval '1 minute'),
  ('a7000000-4444-4000-8000-000000000003', 'a7000000-1111-4000-8000-000000000001', repeat('3', 64), 'Gone', 'y@inv.dev', 'revoked', now() + interval '1 day'),
  ('a7000000-4444-4000-8000-000000000004', 'a7000000-1111-4000-8000-000000000001', repeat('4', 64), 'Dev', 'devon@inv.dev', 'pending', now() + interval '1 day');

create temporary table t_week as
select jsonb_agg(jsonb_build_object('weekday', d, 'is_working', d < 5, 'start_min', 600, 'end_min', 1080)) as w
from generate_series(0, 6) d;
grant select on t_week to authenticated, service_role;

-- ── Callers other than the server cannot accept ────────────────────────────────────────────────────
select tests.authenticate_as('a7000000-0000-4000-8000-000000000002');
select throws_ok($$ select public.accept_staff_invite(repeat('1', 64), 'a7000000-0000-4000-8000-000000000002',
                     'joiner@inv.dev', '{"display_name":"Aisha"}', (select w from t_week)) $$,
  '42501', null, 'a signed-in user cannot call the accept RPC directly');
select is((select count(*) from public.staff_invites)::int, 0, 'a non-owner cannot read invites');
select tests.clear_authentication();

select tests.authenticate_as_anon();
select throws_ok($$ select public.expire_staff_invites() $$, '42501', null, 'anon cannot run the expiry job');
select tests.clear_authentication();

-- ── Owner manages invites through RLS ───────────────────────────────────────────────────────────────
select tests.authenticate_as('a7000000-0000-4000-8000-000000000001');
select is((select count(*) from public.staff_invites)::int, 4, 'owner reads their invites');
select lives_ok($$ update public.staff_invites set status = 'revoked' where id = 'a7000000-4444-4000-8000-000000000004' $$,
  'owner can revoke');
select tests.clear_authentication();
update public.staff_invites set status = 'pending' where id = 'a7000000-4444-4000-8000-000000000004';

-- ── Server (secret key) ─────────────────────────────────────────────────────────────────────────────
set local role service_role;
select throws_ok($$ select public.accept_staff_invite(repeat('9', 64), 'a7000000-0000-4000-8000-000000000002',
                     'joiner@inv.dev', '{"display_name":"Aisha"}', (select w from t_week)) $$,
  'P0001', 'INVITE_NOT_FOUND', 'unknown token');
select throws_ok($$ select public.accept_staff_invite(repeat('2', 64), 'a7000000-0000-4000-8000-000000000002',
                     'joiner@inv.dev', '{"display_name":"Aisha"}', (select w from t_week)) $$,
  'P0001', 'INVITE_EXPIRED', 'expired invite');
select throws_ok($$ select public.accept_staff_invite(repeat('3', 64), 'a7000000-0000-4000-8000-000000000002',
                     'joiner@inv.dev', '{"display_name":"Aisha"}', (select w from t_week)) $$,
  'P0001', 'INVITE_NOT_FOUND', 'revoked invite');
select throws_ok($$ select public.accept_staff_invite(repeat('4', 64), 'a7000000-0000-4000-8000-000000000003',
                     'devon@inv.dev', '{"display_name":"Devon"}', (select w from t_week)) $$,
  'P0001', 'CONFLICT', 'existing staff member cannot join twice');
select throws_ok($$ select public.accept_staff_invite(repeat('4', 64), 'a7000000-0000-4000-8000-000000000001',
                     'owner@inv.dev', '{"display_name":"Me"}', (select w from t_week)) $$,
  'P0001', 'CONFLICT', 'the owner cannot join their own business as staff');
select throws_ok($$ select public.accept_staff_invite(repeat('1', 64), 'a7000000-0000-4000-8000-000000000002',
                     'joiner@inv.dev', '{"display_name":"Aisha"}', '[]') $$,
  'P0001', 'VALIDATION', 'a full week of hours is required');

create temporary table t_joined as
select (public.accept_staff_invite(repeat('1', 64), 'a7000000-0000-4000-8000-000000000002', 'joiner@inv.dev',
        '{"display_name":" Aisha M. ","role_title":"Stylist"}', (select w from t_week))).*;
select results_eq($$ select display_name, role_title, email::text, user_id, is_active, joined_at is not null, color
                     from t_joined $$,
  $$ values ('Aisha M.'::text, 'Stylist'::text, 'joiner@inv.dev'::text, 'a7000000-0000-4000-8000-000000000002'::uuid,
             true, true, '#B5651D'::text) $$,
  'accepting creates a linked staff row with an unused colour');
select results_eq($$ select count(*)::int, count(*) filter (where is_working)::int from public.staff_hours
                     where staff_id = (select id from t_joined) $$,
  $$ values (7, 5) $$, 'accepting stores the chosen weekly hours');
select results_eq($$ select status, accepted_by from public.staff_invites where id = 'a7000000-4444-4000-8000-000000000001' $$,
  $$ values ('accepted'::text, 'a7000000-0000-4000-8000-000000000002'::uuid) $$, 'invite is marked accepted');
select is((public.accept_staff_invite(repeat('1', 64), 'a7000000-0000-4000-8000-000000000002', 'joiner@inv.dev',
           '{"display_name":"Aisha"}', (select w from t_week))).id, (select id from t_joined),
  'retrying with the same user is idempotent');
select throws_ok($$ select public.accept_staff_invite(repeat('1', 64), 'a7000000-0000-4000-8000-000000000004',
                     'other@inv.dev', '{"display_name":"Other"}', (select w from t_week)) $$,
  'P0001', 'INVITE_NOT_FOUND', 'an accepted invite cannot be reused by someone else');
select ok(public.expire_staff_invites() >= 1, 'expiry job reports how many invites it expired');
select is((select status from public.staff_invites where id = 'a7000000-4444-4000-8000-000000000002'), 'expired',
  'lapsed pending invites become expired');
select is(public.expire_staff_invites(), 0, 'running the expiry job again changes nothing');
reset role;

select * from finish();
rollback;
