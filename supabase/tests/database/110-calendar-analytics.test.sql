-- Price snapshot + owner analytics (business-local dates, status counts, revenue, no-show rate, busiest).
begin;
select plan(12);

insert into auth.users (id, email, email_confirmed_at) values
  ('ab110000-0000-4000-8000-000000000001', 'owner@an.dev', now()),
  ('ab110000-0000-4000-8000-000000000002', 'devon@an.dev', now());
insert into public.businesses (id, owner_id, name, slug, address, timezone) values
  ('ab110000-1111-4000-8000-000000000001', 'ab110000-0000-4000-8000-000000000001', 'AN Shop', 'an-shop', '1 St', 'America/Toronto');
insert into public.staff (id, business_id, user_id, display_name) values
  ('ab110000-2222-4000-8000-000000000001', 'ab110000-1111-4000-8000-000000000001', 'ab110000-0000-4000-8000-000000000002', 'Devon'),
  ('ab110000-2222-4000-8000-000000000002', 'ab110000-1111-4000-8000-000000000001', null, 'Marcus');
insert into public.services (id, business_id, name, price) values
  ('ab110000-3333-4000-8000-000000000001', 'ab110000-1111-4000-8000-000000000001', 'Cut', 30),
  ('ab110000-3333-4000-8000-000000000002', 'ab110000-1111-4000-8000-000000000001', 'Beard', 15);
insert into public.customers (id, business_id, name) values
  ('ab110000-4444-4000-8000-000000000001', 'ab110000-1111-4000-8000-000000000001', 'Jordan');

-- Monday 2027-01-04 in Toronto (UTC-5). The 21:00 local booking is 02:00 UTC on the 5th.
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status) values
  ('ab110000-5555-4000-8000-000000000001', 'ab110000-1111-4000-8000-000000000001', 'ab110000-4444-4000-8000-000000000001',
   'ab110000-2222-4000-8000-000000000001', 'ab110000-3333-4000-8000-000000000001', '2027-01-04 15:00Z', '2027-01-04 15:30Z', 'completed'),
  ('ab110000-5555-4000-8000-000000000002', 'ab110000-1111-4000-8000-000000000001', 'ab110000-4444-4000-8000-000000000001',
   'ab110000-2222-4000-8000-000000000001', 'ab110000-3333-4000-8000-000000000001', '2027-01-04 15:30Z', '2027-01-04 16:00Z', 'completed'),
  ('ab110000-5555-4000-8000-000000000003', 'ab110000-1111-4000-8000-000000000001', 'ab110000-4444-4000-8000-000000000001',
   'ab110000-2222-4000-8000-000000000002', 'ab110000-3333-4000-8000-000000000002', '2027-01-05 02:00Z', '2027-01-05 02:30Z', 'no_show'),
  ('ab110000-5555-4000-8000-000000000004', 'ab110000-1111-4000-8000-000000000001', 'ab110000-4444-4000-8000-000000000001',
   'ab110000-2222-4000-8000-000000000002', 'ab110000-3333-4000-8000-000000000001', '2027-01-04 17:00Z', '2027-01-04 17:30Z', 'cancelled'),
  -- Tuesday local (outside a Monday-only range)
  ('ab110000-5555-4000-8000-000000000005', 'ab110000-1111-4000-8000-000000000001', 'ab110000-4444-4000-8000-000000000001',
   'ab110000-2222-4000-8000-000000000001', 'ab110000-3333-4000-8000-000000000001', '2027-01-05 15:00Z', '2027-01-05 15:30Z', 'completed');

-- ── Price snapshot ──────────────────────────────────────────────────────────────────────────────────
select is((select price from public.appointments where id = 'ab110000-5555-4000-8000-000000000001'), 30.00::numeric,
  'insert snapshots the service price');
update public.services set price = 99 where id = 'ab110000-3333-4000-8000-000000000001';
select is((select price from public.appointments where id = 'ab110000-5555-4000-8000-000000000001'), 30.00::numeric,
  'later price edits do not rewrite history');
update public.appointments set service_id = 'ab110000-3333-4000-8000-000000000002' where id = 'ab110000-5555-4000-8000-000000000004';
select is((select price from public.appointments where id = 'ab110000-5555-4000-8000-000000000004'), 15.00::numeric,
  'changing the service re-snapshots the price');

-- ── Access ──────────────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('ab110000-0000-4000-8000-000000000002');
select throws_ok($$ select public.analytics_summary('ab110000-1111-4000-8000-000000000001', '2027-01-04', '2027-01-04') $$,
  'P0001', 'FORBIDDEN', 'staff cannot read analytics');
select tests.clear_authentication();

select tests.authenticate_as('ab110000-0000-4000-8000-000000000001');
select throws_ok($$ select public.analytics_summary('ab110000-1111-4000-8000-000000000001', '2027-01-05', '2027-01-04') $$,
  'P0001', 'VALIDATION', 'from must not be after to');
select throws_ok($$ select public.analytics_summary('ab110000-1111-4000-8000-000000000001', '2026-01-01', '2027-06-01') $$,
  'P0001', 'VALIDATION', 'at most a year at a time');

create temporary table t_mon as
select public.analytics_summary('ab110000-1111-4000-8000-000000000001', '2027-01-04', '2027-01-04') as s;
select is((select s -> 'counts' from t_mon),
  '{"pending":0,"accepted":0,"declined":0,"cancelled":1,"expired":0,"completed":2,"no_show":1}'::jsonb,
  'counts by business-local date (21:00 local counts on Monday even though it is Tuesday in UTC)');
select is((select s -> 'revenue' from t_mon), '{"amount":60.00,"currency":"CAD"}'::jsonb,
  'revenue = completed bookings at their snapshot price');
select is((select (s ->> 'no_show_rate')::int from t_mon), 33, 'no-show rate = no-shows / (completed + no-shows)');
select is((select s -> 'busiest' -> 0 from t_mon), '{"weekday":0,"hour":10,"count":2}'::jsonb,
  'busiest slot in local weekday/hour');
select is((select s -> 'by_staff' from t_mon),
  '[{"staff_id":"ab110000-2222-4000-8000-000000000001","completed":2,"no_shows":0},
    {"staff_id":"ab110000-2222-4000-8000-000000000002","completed":0,"no_shows":1}]'::jsonb,
  'per-staff completed and no-shows');
select is((public.analytics_summary('ab110000-1111-4000-8000-000000000001', '2027-01-05', '2027-01-05')
           -> 'counts' ->> 'completed')::int, 1, 'the next local day only has its own bookings');
select tests.clear_authentication();

select * from finish();
rollback;
