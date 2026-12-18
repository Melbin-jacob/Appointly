-- Reliability counters (per business, by customer id) and business rating are derived by triggers.
begin;
select plan(13);

insert into auth.users (id, email, email_confirmed_at) values
  ('f0000000-0000-4000-8000-000000000001', 'owner@rel.dev', now()),
  ('f0000000-0000-4000-8000-000000000002', 'other@rel.dev', now());
insert into public.businesses (id, owner_id, name, slug, address) values
  ('f0000000-1111-4000-8000-000000000001', 'f0000000-0000-4000-8000-000000000001', 'Rel Shop', 'relshop', '1 St'),
  ('f0000000-1111-4000-8000-000000000002', 'f0000000-0000-4000-8000-000000000002', 'Other', 'relother', '2 St');
insert into public.staff (id, business_id, display_name) values
  ('f0000000-2222-4000-8000-000000000001', 'f0000000-1111-4000-8000-000000000001', 'Marcus B.'),
  ('f0000000-2222-4000-8000-000000000002', 'f0000000-1111-4000-8000-000000000002', 'Zed');
insert into public.services (id, business_id, name) values
  ('f0000000-3333-4000-8000-000000000001', 'f0000000-1111-4000-8000-000000000001', 'Cut'),
  ('f0000000-3333-4000-8000-000000000002', 'f0000000-1111-4000-8000-000000000002', 'Cut');
-- Two customers with the SAME name in one business, plus one in another business: counters must key on id.
insert into public.customers (id, business_id, name) values
  ('f0000000-4444-4000-8000-000000000001', 'f0000000-1111-4000-8000-000000000001', 'Sam Lee'),
  ('f0000000-4444-4000-8000-000000000002', 'f0000000-1111-4000-8000-000000000001', 'Sam Lee'),
  ('f0000000-4444-4000-8000-000000000003', 'f0000000-1111-4000-8000-000000000002', 'Sam Lee');

-- Four past bookings for customer 1, one for customer 2, one in the other business.
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status)
select ('f0000000-5555-4000-8000-00000000000' || n)::uuid, 'f0000000-1111-4000-8000-000000000001',
       case when n = 5 then 'f0000000-4444-4000-8000-000000000002' else 'f0000000-4444-4000-8000-000000000001' end::uuid,
       'f0000000-2222-4000-8000-000000000001', 'f0000000-3333-4000-8000-000000000001',
       now() - make_interval(days => 10 - n), now() - make_interval(days => 10 - n) + interval '30 minutes', 'accepted'
from generate_series(1, 5) as n;
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status)
values ('f0000000-5555-4000-8000-000000000009', 'f0000000-1111-4000-8000-000000000002', 'f0000000-4444-4000-8000-000000000003',
        'f0000000-2222-4000-8000-000000000002', 'f0000000-3333-4000-8000-000000000002',
        now() - interval '1 day', now() - interval '1 day' + interval '30 minutes', 'accepted');

select is((select total from public.client_reliability where customer_id = 'f0000000-4444-4000-8000-000000000001'), 0,
  'accepted (unanswered) bookings do not count as visits');

update public.appointments set status = 'completed' where id = 'f0000000-5555-4000-8000-000000000001';
update public.appointments set status = 'no_show'   where id in ('f0000000-5555-4000-8000-000000000002', 'f0000000-5555-4000-8000-000000000003');
update public.appointments set status = 'cancelled', late_cancel = true where id = 'f0000000-5555-4000-8000-000000000004';
update public.appointments set status = 'no_show'   where id = 'f0000000-5555-4000-8000-000000000009';

select results_eq(
  $$ select total, no_shows, late_cancels from public.client_reliability
     where customer_id = 'f0000000-4444-4000-8000-000000000001' $$,
  $$ values (3, 2, 1) $$,
  'completed + no-shows count as visits; no-shows and late cancels are counted');
select is((select last_visit from public.client_reliability where customer_id = 'f0000000-4444-4000-8000-000000000001'),
  (select starts_at from public.appointments where id = 'f0000000-5555-4000-8000-000000000001'),
  'last visit is the latest completed booking (no-shows are not visits)');
select is((select no_shows from public.client_reliability where customer_id = 'f0000000-4444-4000-8000-000000000002'), 0,
  'a different customer with the same name is unaffected (keyed by id, not name)');
select is((select no_shows from public.client_reliability where customer_id = 'f0000000-4444-4000-8000-000000000003'), 1,
  'reliability is per business');

-- Re-answering (idempotent retries) does not double count; correcting an answer moves the counter back.
update public.appointments set status = 'no_show' where id = 'f0000000-5555-4000-8000-000000000002';
select is((select no_shows from public.client_reliability where customer_id = 'f0000000-4444-4000-8000-000000000001'), 2,
  'repeating the same answer does not double count');
update public.appointments set status = 'completed' where id = 'f0000000-5555-4000-8000-000000000003';
select results_eq(
  $$ select total, no_shows from public.client_reliability where customer_id = 'f0000000-4444-4000-8000-000000000001' $$,
  $$ values (3, 1) $$, 'a corrected answer is reflected (recomputed, not incremented)');

-- The owner changing a booking through RLS still maintains the counters (definer trigger) …
select tests.authenticate_as('f0000000-0000-4000-8000-000000000001');
update public.appointments set status = 'no_show' where id = 'f0000000-5555-4000-8000-000000000005';
select tests.clear_authentication();
select is((select no_shows from public.client_reliability where customer_id = 'f0000000-4444-4000-8000-000000000002'), 1,
  'owner updates (as authenticated) maintain counters');

-- … but nobody can write the counters directly.
select tests.authenticate_as('f0000000-0000-4000-8000-000000000001');
select throws_ok($$ update public.client_reliability set no_shows = 0 $$, '42501', null,
  'authenticated users cannot edit reliability counters');
select throws_ok($$ update public.businesses set avg_rating = 5 where id = 'f0000000-1111-4000-8000-000000000001' $$,
  '42501', null, 'owners cannot edit their rating');
select tests.clear_authentication();

-- Rating.
insert into public.reviews (business_id, customer_id, appointment_id, rating) values
  ('f0000000-1111-4000-8000-000000000001', 'f0000000-4444-4000-8000-000000000001', 'f0000000-5555-4000-8000-000000000001', 5),
  ('f0000000-1111-4000-8000-000000000001', 'f0000000-4444-4000-8000-000000000001', 'f0000000-5555-4000-8000-000000000003', 4),
  ('f0000000-1111-4000-8000-000000000001', 'f0000000-4444-4000-8000-000000000002', 'f0000000-5555-4000-8000-000000000005', 4);
select results_eq(
  $$ select avg_rating, total_reviews from public.businesses where id = 'f0000000-1111-4000-8000-000000000001' $$,
  $$ values (4.3::numeric(2,1), 3) $$, 'rating is the rounded average and review count');
delete from public.reviews where appointment_id = 'f0000000-5555-4000-8000-000000000001';
select results_eq(
  $$ select avg_rating, total_reviews from public.businesses where id = 'f0000000-1111-4000-8000-000000000001' $$,
  $$ values (4.0::numeric(2,1), 2) $$, 'removing a review updates the rating');
delete from public.reviews where business_id = 'f0000000-1111-4000-8000-000000000001';
select results_eq(
  $$ select avg_rating, total_reviews from public.businesses where id = 'f0000000-1111-4000-8000-000000000001' $$,
  $$ values (0.0::numeric(2,1), 0) $$, 'no reviews → rating 0');

select * from finish();
rollback;
