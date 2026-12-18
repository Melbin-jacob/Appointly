-- Double-booking guard (EXCLUDE no_double_booking) and D-02 pending holds.
begin;
select plan(9);

insert into auth.users (id, email, email_confirmed_at) values ('eeeeeeee-0000-4000-8000-000000000001', 'o@test.dev', now());
insert into public.businesses (id, owner_id, name, slug, address)
  values ('eeeeeeee-1111-4000-8000-000000000001', 'eeeeeeee-0000-4000-8000-000000000001', 'Shop', 'eshop', '1 St');
insert into public.staff (id, business_id, display_name)
  values ('eeeeeeee-2222-4000-8000-000000000001', 'eeeeeeee-1111-4000-8000-000000000001', 'Marcus B.'),
         ('eeeeeeee-2222-4000-8000-000000000002', 'eeeeeeee-1111-4000-8000-000000000001', 'Aisha M.');
insert into public.services (id, business_id, name) values ('eeeeeeee-3333-4000-8000-000000000001', 'eeeeeeee-1111-4000-8000-000000000001', 'Cut');
insert into public.customers (id, business_id, name) values
  ('eeeeeeee-4444-4000-8000-000000000001', 'eeeeeeee-1111-4000-8000-000000000001', 'A'),
  ('eeeeeeee-4444-4000-8000-000000000002', 'eeeeeeee-1111-4000-8000-000000000001', 'B');

create temporary table t_ids (k text primary key, v uuid);

-- Marcus 15:30–17:00 pending (first come).
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at)
values ('eeeeeeee-5555-4000-8000-000000000001', 'eeeeeeee-1111-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001',
        'eeeeeeee-2222-4000-8000-000000000001', 'eeeeeeee-3333-4000-8000-000000000001',
        now() + interval '3 days', now() + interval '3 days 90 minutes');

select ok((select hold_expires_at between now() + interval '23 hours 59 minutes' and now() + interval '24 hours 1 minute'
             from public.appointments where id = 'eeeeeeee-5555-4000-8000-000000000001'),
  'pending hold expires 24 h after the request when the start is further away (D-02)');

select throws_ok($$ insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at)
  values ('eeeeeeee-1111-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000002', 'eeeeeeee-2222-4000-8000-000000000001',
          'eeeeeeee-3333-4000-8000-000000000001', now() + interval '3 days 45 minutes', now() + interval '3 days 75 minutes') $$,
  '23P01', null, 'an overlapping request for the same staff member is refused while the first is pending');

select lives_ok($$ insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at)
  values ('eeeeeeee-1111-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000002', 'eeeeeeee-2222-4000-8000-000000000002',
          'eeeeeeee-3333-4000-8000-000000000001', now() + interval '3 days 45 minutes', now() + interval '3 days 75 minutes') $$,
  'a different staff member can take the same time');

select lives_ok($$ insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at, status)
  values ('eeeeeeee-1111-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000002', 'eeeeeeee-2222-4000-8000-000000000001',
          'eeeeeeee-3333-4000-8000-000000000001', now() + interval '3 days 90 minutes', now() + interval '3 days 120 minutes', 'accepted') $$,
  'a booking may start exactly when another ends');

update public.appointments set status = 'declined' where id = 'eeeeeeee-5555-4000-8000-000000000001';
select is((select hold_expires_at from public.appointments where id = 'eeeeeeee-5555-4000-8000-000000000001'), null,
  'hold is cleared once the request is decided');

select lives_ok($$ insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at)
  values ('eeeeeeee-1111-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000002', 'eeeeeeee-2222-4000-8000-000000000001',
          'eeeeeeee-3333-4000-8000-000000000001', now() + interval '3 days 30 minutes', now() + interval '3 days 60 minutes') $$,
  'a declined request frees the slot');

insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at)
values ('eeeeeeee-5555-4000-8000-000000000009', 'eeeeeeee-1111-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000001',
        'eeeeeeee-2222-4000-8000-000000000002', 'eeeeeeee-3333-4000-8000-000000000001',
        now() + interval '2 hours', now() + interval '2 hours 30 minutes');
select ok((select hold_expires_at = starts_at from public.appointments where id = 'eeeeeeee-5555-4000-8000-000000000009'),
  'pending hold never outlives the start time');

select throws_ok($$ insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at)
  values ('eeeeeeee-1111-4000-8000-000000000001', 'eeeeeeee-4444-4000-8000-000000000002', 'eeeeeeee-2222-4000-8000-000000000002',
          'eeeeeeee-3333-4000-8000-000000000001', now() + interval '1 day', now() + interval '1 day') $$,
  '23514', null, 'zero-length bookings are rejected');

select has_trigger('public', 'appointments', 'appointments_lock_schedule',
  'writes that claim staff time are serialised per staff member (no EXCLUDE deadlocks)');
select * from finish();
rollback;
