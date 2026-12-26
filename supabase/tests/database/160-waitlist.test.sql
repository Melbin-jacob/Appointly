-- Waitlist: only the shop's owner reads or changes it (policy `waitlist_owner`); staff, other owners and anon
-- see nothing. Rows are written by `public_join_waitlist` (130-public-writes).
begin;
select plan(15);

insert into auth.users (id, email, email_confirmed_at) values
  ('aa160000-0000-4000-8000-000000000001', 'owner@wl.dev', now()),
  ('aa160000-0000-4000-8000-000000000002', 'devon@wl.dev', now()),
  ('aa160000-0000-4000-8000-000000000003', 'rival@wl.dev', now());
insert into public.businesses (id, owner_id, name, slug, address) values
  ('aa160000-1111-4000-8000-000000000001', 'aa160000-0000-4000-8000-000000000001', 'WL Shop', 'wl-shop', '1 St'),
  ('aa160000-1111-4000-8000-000000000002', 'aa160000-0000-4000-8000-000000000003', 'WL Rival', 'wl-rival', '2 St');
insert into public.staff (id, business_id, user_id, display_name) values
  ('aa160000-2222-4000-8000-000000000001', 'aa160000-1111-4000-8000-000000000001', 'aa160000-0000-4000-8000-000000000002', 'Devon');
insert into public.services (id, business_id, name) values
  ('aa160000-3333-4000-8000-000000000001', 'aa160000-1111-4000-8000-000000000001', 'Cut');
insert into public.customers (id, business_id, name, email) values
  ('aa160000-4444-4000-8000-000000000001', 'aa160000-1111-4000-8000-000000000001', 'Ana', 'ana@wl.dev'),
  ('aa160000-4444-4000-8000-000000000002', 'aa160000-1111-4000-8000-000000000002', 'Rival client', 'r@wl.dev');
insert into public.waitlist (id, business_id, customer_id, service_id, date_from) values
  ('aa160000-5555-4000-8000-000000000001', 'aa160000-1111-4000-8000-000000000001',
   'aa160000-4444-4000-8000-000000000001', 'aa160000-3333-4000-8000-000000000001', current_date + 3),
  ('aa160000-5555-4000-8000-000000000002', 'aa160000-1111-4000-8000-000000000002',
   'aa160000-4444-4000-8000-000000000002', null, current_date + 3);

-- ── Owner ───────────────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aa160000-0000-4000-8000-000000000001');
select results_eq($$ select id from public.waitlist $$,
  $$ values ('aa160000-5555-4000-8000-000000000001'::uuid) $$, 'the owner sees only their own waitlist');
select lives_ok($$ update public.waitlist set status = 'notified' where id = 'aa160000-5555-4000-8000-000000000001' $$,
  'the owner marks an entry contacted');
select is((select status from public.waitlist where id = 'aa160000-5555-4000-8000-000000000001'), 'notified',
  'the change sticks');
update public.waitlist set status = 'expired' where id = 'aa160000-5555-4000-8000-000000000002';
select tests.clear_authentication();
select is((select status from public.waitlist where id = 'aa160000-5555-4000-8000-000000000002'), 'waiting',
  'an owner cannot change another shop''s entry');

-- ── Staff ───────────────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aa160000-0000-4000-8000-000000000002');
select is_empty($$ select id from public.waitlist $$, 'staff do not see the waitlist');
update public.waitlist set status = 'expired' where id = 'aa160000-5555-4000-8000-000000000001';
select tests.clear_authentication();
select is((select status from public.waitlist where id = 'aa160000-5555-4000-8000-000000000001'), 'notified',
  'staff cannot change it');

-- ── Another owner / anon ────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aa160000-0000-4000-8000-000000000003');
select results_eq($$ select id from public.waitlist $$,
  $$ values ('aa160000-5555-4000-8000-000000000002'::uuid) $$, 'another owner sees only theirs');
select throws_ok($$ insert into public.waitlist (business_id, customer_id, date_from) values
  ('aa160000-1111-4000-8000-000000000001', 'aa160000-4444-4000-8000-000000000001', current_date) $$,
  '42501', null, 'nor adds to someone else''s');
select tests.authenticate_as_anon();
select throws_ok($$ select id from public.waitlist $$, '42501', null, 'anonymous visitors cannot read it');
select tests.clear_authentication();

-- ── Offers (D-20) ───────────────────────────────────────────────────────────────────────────────────
reset role;
insert into public.customers (id, business_id, name, email) values
  ('aa160000-4444-4000-8000-000000000003', 'aa160000-1111-4000-8000-000000000001', 'Bo', 'bo@wl.dev');
update public.waitlist set status = 'waiting', offered_at = null where id = 'aa160000-5555-4000-8000-000000000001';
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status)
select ('aa160000-6666-4000-8000-00000000000' || n)::uuid, 'aa160000-1111-4000-8000-000000000001',
       'aa160000-4444-4000-8000-000000000003', 'aa160000-2222-4000-8000-000000000001',
       'aa160000-3333-4000-8000-000000000001', s, s + interval '30 minutes', st
from (values (1, 'accepted', ((current_date + 3)::timestamp + interval '15 hours') at time zone 'America/Toronto'),
             (2, 'cancelled', ((current_date + 3)::timestamp + interval '16 hours') at time zone 'America/Toronto'),
             (3, 'cancelled', ((current_date + 4)::timestamp + interval '16 hours') at time zone 'America/Toronto'))
  as v(n, st, s);
set local role service_role;
select is((select count(*)::int from public.claim_waitlist_offers('aa160000-6666-4000-8000-000000000001')), 0,
  'a booking that still holds its time offers nothing');
select is((select email from public.claim_waitlist_offers('aa160000-6666-4000-8000-000000000002')), 'ana@wl.dev',
  'a freed time on a waited-for day offers it to the matching entry');
select is((select count(*)::int from public.claim_waitlist_offers('aa160000-6666-4000-8000-000000000002')), 0,
  'at most one offer per entry per day');
reset role;
update public.waitlist set offered_at = null where id = 'aa160000-5555-4000-8000-000000000001';
set local role service_role;
select is((select count(*)::int from public.claim_waitlist_offers('aa160000-6666-4000-8000-000000000003')), 0,
  'a freed time outside the waited-for dates offers nothing');
reset role;
select tests.authenticate_as('aa160000-0000-4000-8000-000000000001');
select throws_ok($$ select * from public.claim_waitlist_offers('aa160000-6666-4000-8000-000000000002') $$,
  '42501', null, 'owners cannot claim offers');
select tests.clear_authentication();
insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at)
values ('aa160000-1111-4000-8000-000000000001', 'aa160000-4444-4000-8000-000000000001',
        'aa160000-2222-4000-8000-000000000001', 'aa160000-3333-4000-8000-000000000001',
        ((current_date + 3)::timestamp + interval '16 hours') at time zone 'America/Toronto',
        ((current_date + 3)::timestamp + interval '16 hours 30 minutes') at time zone 'America/Toronto');
select is((select status from public.waitlist where id = 'aa160000-5555-4000-8000-000000000001'), 'booked',
  'booking a waited-for day marks the entry Booked');

select * from finish();
rollback;
