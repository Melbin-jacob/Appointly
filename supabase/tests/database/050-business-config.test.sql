-- set_business_hours / save_service RPCs (owner only, atomic) and the special-day cap on upsert.
begin;
select plan(16);

insert into auth.users (id, email, email_confirmed_at) values
  ('a5000000-0000-4000-8000-000000000001', 'owner@cfg.dev', now()),
  ('a5000000-0000-4000-8000-000000000002', 'staff@cfg.dev', now()),
  ('a5000000-0000-4000-8000-000000000003', 'rival@cfg.dev', now());
insert into public.businesses (id, owner_id, name, slug, address) values
  ('a5000000-1111-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000001', 'Cfg Shop', 'cfg-shop', '1 St'),
  ('a5000000-1111-4000-8000-000000000002', 'a5000000-0000-4000-8000-000000000003', 'Rival', 'cfg-rival', '2 St');
insert into public.staff (id, business_id, user_id, display_name) values
  ('a5000000-2222-4000-8000-000000000001', 'a5000000-1111-4000-8000-000000000001', 'a5000000-0000-4000-8000-000000000002', 'Devon K.'),
  ('a5000000-2222-4000-8000-000000000002', 'a5000000-1111-4000-8000-000000000001', null, 'Marcus B.'),
  ('a5000000-2222-4000-8000-000000000009', 'a5000000-1111-4000-8000-000000000002', null, 'Rival staff');

create temporary table t_week as
select jsonb_agg(jsonb_build_object('weekday', d, 'is_open', d < 5, 'open_min', 600, 'close_min', 1260)) as w
from generate_series(0, 6) d;
grant select on t_week to authenticated;

-- ── set_business_hours ─────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('a5000000-0000-4000-8000-000000000001');
select lives_ok($$ select public.set_business_hours('a5000000-1111-4000-8000-000000000001', 45, (select w from t_week)) $$,
  'owner sets hours and slot length');
select tests.clear_authentication();
select results_eq($$ select count(*)::int, min(open_min)::int, max(close_min)::int from public.business_hours
                     where business_id = 'a5000000-1111-4000-8000-000000000001' and is_open $$,
  $$ values (5, 600, 1260) $$, 'all seven days written (five open, 10:00–21:00)');
select is((select slot_minutes::int from public.businesses where id = 'a5000000-1111-4000-8000-000000000001'), 45,
  'slot length updated in the same call');

select tests.authenticate_as('a5000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.set_business_hours('a5000000-1111-4000-8000-000000000001', 30,
                    (select jsonb_path_query_array(w, '$[0 to 5]') from t_week)) $$,
  'P0001', 'VALIDATION', 'six days are rejected');
select throws_ok($$ select public.set_business_hours('a5000000-1111-4000-8000-000000000001', 20, (select w from t_week)) $$,
  '23514', null, 'slot length outside 15/30/45/60 is rejected');
select throws_ok($$ select public.set_business_hours('a5000000-1111-4000-8000-000000000002', 30, (select w from t_week)) $$,
  'P0001', 'FORBIDDEN', 'cannot set another business''s hours');
select tests.clear_authentication();

select tests.authenticate_as('a5000000-0000-4000-8000-000000000002');
select throws_ok($$ select public.set_business_hours('a5000000-1111-4000-8000-000000000001', 30, (select w from t_week)) $$,
  'P0001', 'FORBIDDEN', 'staff cannot change business hours');
select tests.clear_authentication();

-- ── save_service ───────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('a5000000-0000-4000-8000-000000000001');
create temporary table t_svc as
select (public.save_service('a5000000-1111-4000-8000-000000000001',
        '{"name":"Hot Towel Shave","duration_mins":30,"price":40,"staff_mode":"selected"}',
        p_staff_ids => array['a5000000-2222-4000-8000-000000000002']::uuid[])).*;
select tests.clear_authentication();
select results_eq($$ select name, duration_mins, currency, staff_mode from t_svc $$,
  $$ values ('Hot Towel Shave'::text, 30, 'CAD'::text, 'selected'::text) $$,
  'owner creates a service; currency defaults to the business currency');
select results_eq($$ select staff_id from public.staff_services where service_id = (select id from t_svc) $$,
  $$ values ('a5000000-2222-4000-8000-000000000002'::uuid) $$, 'selected staff recorded');

select tests.authenticate_as('a5000000-0000-4000-8000-000000000001');
select lives_ok($$ select public.save_service('a5000000-1111-4000-8000-000000000001', '{"price":45}', (select id from t_svc),
                    array['a5000000-2222-4000-8000-000000000001']::uuid[]) $$,
  'owner patches price and swaps the staff list');
select tests.clear_authentication();
select results_eq($$ select name, price from public.services where id = (select id from t_svc) $$,
  $$ values ('Hot Towel Shave'::text, 45.00::numeric) $$, 'patch only changes keys that were sent');
select results_eq($$ select staff_id from public.staff_services where service_id = (select id from t_svc) $$,
  $$ values ('a5000000-2222-4000-8000-000000000001'::uuid) $$, 'staff list replaced, not appended');

select tests.authenticate_as('a5000000-0000-4000-8000-000000000001');
select throws_ok($$ select public.save_service('a5000000-1111-4000-8000-000000000001', '{}', (select id from t_svc),
                    array[]::uuid[]) $$,
  'P0001', 'VALIDATION', 'a selected-staff service cannot end up with no staff');
select throws_ok($$ select public.save_service('a5000000-1111-4000-8000-000000000001',
                    '{"name":"Poach","staff_mode":"selected"}', p_staff_ids => array['a5000000-2222-4000-8000-000000000009']::uuid[]) $$,
  '23503', null, 'staff from another business cannot be attached');
select throws_ok($$ select public.save_service('a5000000-1111-4000-8000-000000000001', '{"price":1}',
                    'a5000000-9999-4000-8000-000000000009') $$,
  'P0001', 'NOT_FOUND', 'patching an unknown service is NOT_FOUND');
select tests.clear_authentication();

-- ── special-day cap: upserting an existing day at the cap still works ──────────────────────────────
insert into public.special_days (business_id, day)
select 'a5000000-1111-4000-8000-000000000001', current_date + d from generate_series(1, 60) d;
select lives_ok($$ insert into public.special_days (business_id, day, is_closed, open_min, close_min)
                   values ('a5000000-1111-4000-8000-000000000001', current_date + 1, false, 600, 900)
                   on conflict (business_id, day) do update set is_closed = excluded.is_closed,
                     open_min = excluded.open_min, close_min = excluded.close_min $$,
  'editing an existing special day at the 60-day cap is allowed');

select * from finish();
rollback;
