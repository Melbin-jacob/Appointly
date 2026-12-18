-- Staff management RPCs: create (with default hours), owner edits incl. permission, deactivate (unlinks
-- login, keeps history), hours/services replacement by owner or self only.
begin;
select plan(17);

insert into auth.users (id, email, email_confirmed_at) values
  ('a6000000-0000-4000-8000-000000000001', 'owner@stf.dev', now()),
  ('a6000000-0000-4000-8000-000000000002', 'devon@stf.dev', now()),
  ('a6000000-0000-4000-8000-000000000003', 'aisha@stf.dev', now()),
  ('a6000000-0000-4000-8000-000000000004', 'rival@stf.dev', now());
insert into public.businesses (id, owner_id, name, slug, address) values
  ('a6000000-1111-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000001', 'Stf Shop', 'stf-shop', '1 St'),
  ('a6000000-1111-4000-8000-000000000002', 'a6000000-0000-4000-8000-000000000004', 'Rival', 'stf-rival', '2 St');
insert into public.business_hours (business_id, weekday, is_open, open_min, close_min)
select 'a6000000-1111-4000-8000-000000000001', d, d < 6, 540, case when d = 4 then 1260 else 1080 end
from generate_series(0, 6) d;
insert into public.staff (id, business_id, user_id, display_name) values
  ('a6000000-2222-4000-8000-000000000001', 'a6000000-1111-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000002', 'Devon K.'),
  ('a6000000-2222-4000-8000-000000000002', 'a6000000-1111-4000-8000-000000000001', 'a6000000-0000-4000-8000-000000000003', 'Aisha M.');
insert into public.services (id, business_id, name) values
  ('a6000000-3333-4000-8000-000000000001', 'a6000000-1111-4000-8000-000000000001', 'Cut'),
  ('a6000000-3333-4000-8000-000000000002', 'a6000000-1111-4000-8000-000000000001', 'Beard'),
  ('a6000000-3333-4000-8000-000000000009', 'a6000000-1111-4000-8000-000000000002', 'Rival cut');

create temporary table t_week as
select jsonb_agg(jsonb_build_object('weekday', d, 'is_working', d between 1 and 5, 'start_min', 600, 'end_min', 1080)) as w
from generate_series(0, 6) d;
grant select on t_week to authenticated;

-- ── create_staff ───────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('a6000000-0000-4000-8000-000000000001');
create temporary table t_new as
select (public.create_staff('a6000000-1111-4000-8000-000000000001', '  Marcus B. ', 'Barber', '#2F6F8F')).*;
select tests.clear_authentication();
select results_eq($$ select display_name, role_title, user_id is null, is_active from t_new $$,
  $$ values ('Marcus B.'::text, 'Barber'::text, true, true) $$, 'owner lists a staff member without a login');
select results_eq($$ select count(*)::int, count(*) filter (where is_working)::int, max(end_min)::int
                     from public.staff_hours where staff_id = (select id from t_new) $$,
  $$ values (7, 6, 1260) $$, 'new staff get the business hours as their default week');

select tests.authenticate_as('a6000000-0000-4000-8000-000000000002');
select throws_ok($$ select public.create_staff('a6000000-1111-4000-8000-000000000001', 'Ghost') $$,
  'P0001', 'FORBIDDEN', 'staff cannot add staff');
-- ── privileged columns ─────────────────────────────────────────────────────────────────────────────
select throws_ok($$ update public.staff set permission_level = 5 where id = 'a6000000-2222-4000-8000-000000000001' $$,
  '42501', null, 'staff cannot raise their own permission level directly');
select throws_ok($$ select public.owner_update_staff('a6000000-2222-4000-8000-000000000001', '{"permission_level":5}') $$,
  'P0001', 'FORBIDDEN', '… nor through the owner RPC');
select lives_ok($$ update public.staff set bio = 'Fades' where id = 'a6000000-2222-4000-8000-000000000001' $$,
  'staff can edit their own profile columns');
select tests.clear_authentication();

select tests.authenticate_as('a6000000-0000-4000-8000-000000000001');
select lives_ok($$ select public.owner_update_staff('a6000000-2222-4000-8000-000000000001',
                    '{"permission_level":3,"role_title":"Senior Barber"}') $$, 'owner updates role and permission');
select tests.clear_authentication();
select results_eq($$ select permission_level::int, role_title, bio from public.staff where id = 'a6000000-2222-4000-8000-000000000001' $$,
  $$ values (3, 'Senior Barber'::text, 'Fades'::text) $$, 'only the sent keys changed');

select tests.authenticate_as('a6000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.owner_update_staff('a6000000-2222-4000-8000-000000000001', '{"display_name":"x"}') $$,
  'P0001', 'FORBIDDEN', 'another business''s owner cannot edit this staff member');
select tests.clear_authentication();

-- ── hours / services: owner or self ────────────────────────────────────────────────────────────────
select tests.authenticate_as('a6000000-0000-4000-8000-000000000002');
select lives_ok($$ select public.set_staff_hours('a6000000-2222-4000-8000-000000000001', (select w from t_week)) $$,
  'staff set their own week');
select throws_ok($$ select public.set_staff_hours('a6000000-2222-4000-8000-000000000002', (select w from t_week)) $$,
  'P0001', 'FORBIDDEN', 'staff cannot set a colleague''s hours');
select lives_ok($$ select public.set_staff_services('a6000000-2222-4000-8000-000000000001',
                    array['a6000000-3333-4000-8000-000000000001', 'a6000000-3333-4000-8000-000000000002']::uuid[]) $$,
  'staff choose the services they perform');
select lives_ok($$ select public.set_staff_services('a6000000-2222-4000-8000-000000000001',
                    array['a6000000-3333-4000-8000-000000000002']::uuid[]) $$, 'and can narrow the list');
select throws_ok($$ select public.set_staff_services('a6000000-2222-4000-8000-000000000001',
                    array['a6000000-3333-4000-8000-000000000009']::uuid[]) $$,
  '23503', null, 'services of another business are rejected');
select tests.clear_authentication();
select results_eq($$ select service_id from public.staff_services where staff_id = 'a6000000-2222-4000-8000-000000000001' $$,
  $$ values ('a6000000-3333-4000-8000-000000000002'::uuid) $$, 'service list replaced, not appended');

-- ── deactivate ─────────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('a6000000-0000-4000-8000-000000000001');
select lives_ok($$ select public.deactivate_staff('a6000000-2222-4000-8000-000000000002') $$, 'owner removes Aisha');
select tests.clear_authentication();
select tests.authenticate_as('a6000000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.businesses), 0, 'a removed staff member loses access to the business');
select tests.clear_authentication();

select * from finish();
rollback;
