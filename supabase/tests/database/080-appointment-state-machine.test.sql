-- Appointment state machine: no direct writes; create / reschedule / decide / cancel / show-up RPCs enforce
-- who may act (owner, assigned staff) and which transitions are legal; reliability follows show-up answers.
begin;
select plan(34);

insert into auth.users (id, email, email_confirmed_at) values
  ('a8000000-0000-4000-8000-000000000001', 'owner@sm.dev', now()),
  ('a8000000-0000-4000-8000-000000000002', 'devon@sm.dev', now()),
  ('a8000000-0000-4000-8000-000000000003', 'marcus@sm.dev', now()),
  ('a8000000-0000-4000-8000-000000000004', 'stranger@sm.dev', now());
insert into public.businesses (id, owner_id, name, slug, address) values
  ('a8000000-1111-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000001', 'SM Shop', 'sm-shop', '1 St');
insert into public.cancellation_policies (business_id, hours_notice) values ('a8000000-1111-4000-8000-000000000001', 24);
insert into public.staff (id, business_id, user_id, display_name) values
  ('a8000000-2222-4000-8000-000000000001', 'a8000000-1111-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000002', 'Devon'),
  ('a8000000-2222-4000-8000-000000000002', 'a8000000-1111-4000-8000-000000000001', 'a8000000-0000-4000-8000-000000000003', 'Marcus');
insert into public.services (id, business_id, name, duration_mins) values
  ('a8000000-3333-4000-8000-000000000001', 'a8000000-1111-4000-8000-000000000001', 'Cut', 30);
insert into public.customers (id, business_id, name, email) values
  ('a8000000-4444-4000-8000-000000000001', 'a8000000-1111-4000-8000-000000000001', 'Jordan', 'jordan@sm.dev');

-- Fixture bookings, all Devon's unless noted. Times relative to now so the suite never goes stale.
create temporary table t_at as select date_trunc('hour', now()) + interval '10 days' as base;
grant select on t_at to authenticated;
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status, hold_expires_at) values
  -- 1 pending (for accept), 2 pending (owner declines), 3 pending with a lapsed hold
  ('a8000000-5555-4000-8000-000000000001', 'a8000000-1111-4000-8000-000000000001', 'a8000000-4444-4000-8000-000000000001',
   'a8000000-2222-4000-8000-000000000001', 'a8000000-3333-4000-8000-000000000001',
   (select base from t_at), (select base from t_at) + interval '30 min', 'pending', null),
  ('a8000000-5555-4000-8000-000000000002', 'a8000000-1111-4000-8000-000000000001', 'a8000000-4444-4000-8000-000000000001',
   'a8000000-2222-4000-8000-000000000001', 'a8000000-3333-4000-8000-000000000001',
   (select base from t_at) + interval '1 hour', (select base from t_at) + interval '90 min', 'pending', null),
  ('a8000000-5555-4000-8000-000000000003', 'a8000000-1111-4000-8000-000000000001', 'a8000000-4444-4000-8000-000000000001',
   'a8000000-2222-4000-8000-000000000001', 'a8000000-3333-4000-8000-000000000001',
   (select base from t_at) + interval '2 hours', (select base from t_at) + interval '150 min', 'pending', now() - interval '1 minute'),
  -- 4 accepted in 2 h (late-cancel window), 5 accepted in 3 h, 6 accepted started 1 h ago, 7 accepted in 1 h
  ('a8000000-5555-4000-8000-000000000004', 'a8000000-1111-4000-8000-000000000001', 'a8000000-4444-4000-8000-000000000001',
   'a8000000-2222-4000-8000-000000000001', 'a8000000-3333-4000-8000-000000000001',
   now() + interval '2 hours', now() + interval '150 min', 'accepted', null),
  ('a8000000-5555-4000-8000-000000000005', 'a8000000-1111-4000-8000-000000000001', 'a8000000-4444-4000-8000-000000000001',
   'a8000000-2222-4000-8000-000000000001', 'a8000000-3333-4000-8000-000000000001',
   now() + interval '3 hours', now() + interval '210 min', 'accepted', null),
  ('a8000000-5555-4000-8000-000000000006', 'a8000000-1111-4000-8000-000000000001', 'a8000000-4444-4000-8000-000000000001',
   'a8000000-2222-4000-8000-000000000001', 'a8000000-3333-4000-8000-000000000001',
   now() - interval '1 hour', now() - interval '30 min', 'accepted', null),
  ('a8000000-5555-4000-8000-000000000007', 'a8000000-1111-4000-8000-000000000001', 'a8000000-4444-4000-8000-000000000001',
   'a8000000-2222-4000-8000-000000000001', 'a8000000-3333-4000-8000-000000000001',
   now() + interval '1 hour', now() + interval '90 min', 'accepted', null),
  -- 8 accepted 20 days out (early cancel)
  ('a8000000-5555-4000-8000-000000000008', 'a8000000-1111-4000-8000-000000000001', 'a8000000-4444-4000-8000-000000000001',
   'a8000000-2222-4000-8000-000000000001', 'a8000000-3333-4000-8000-000000000001',
   (select base from t_at) + interval '10 days', (select base from t_at) + interval '10 days 30 min', 'accepted', null);

-- ── No direct writes ────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('a8000000-0000-4000-8000-000000000001');
select throws_ok($$ insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at)
  values ('a8000000-1111-4000-8000-000000000001', 'a8000000-4444-4000-8000-000000000001', 'a8000000-2222-4000-8000-000000000001',
          'a8000000-3333-4000-8000-000000000001', now() + interval '5 days', now() + interval '5 days 30 min') $$,
  '42501', null, 'owner cannot insert appointments directly');
select throws_ok($$ update public.appointments set status = 'completed' $$, '42501', null,
  'owner cannot update appointments directly');

-- ── create_appointment ──────────────────────────────────────────────────────────────────────────────
create temporary table t_created as
select * from public.create_appointment('a8000000-1111-4000-8000-000000000001', 'a8000000-2222-4000-8000-000000000002',
        'a8000000-3333-4000-8000-000000000001', (select base from t_at), (select base from t_at) + interval '30 min',
        'accepted', null, '{"name":"Riley","email":"Riley@sm.dev","phone":"+1 416 555 0100"}', ' VIP ');
select results_eq($$ select source, status, note, decided_by from t_created $$,
  $$ values ('admin'::text, 'accepted'::text, 'VIP'::text, 'a8000000-0000-4000-8000-000000000001'::uuid) $$,
  'owner books an accepted appointment for a new client');
select lives_ok($$ select public.create_appointment('a8000000-1111-4000-8000-000000000001', 'a8000000-2222-4000-8000-000000000002',
        'a8000000-3333-4000-8000-000000000001', (select base from t_at) + interval '1 day',
        (select base from t_at) + interval '1 day 30 min', 'pending', null, '{"name":"R.","email":"riley@SM.dev"}') $$,
  'second booking for the same email');
select is((select count(*)::int from public.customers where email = 'riley@sm.dev'), 1,
  'a known email re-uses the existing client');
select throws_ok($$ select public.create_appointment('a8000000-1111-4000-8000-000000000001', 'a8000000-2222-4000-8000-000000000002',
        'a8000000-3333-4000-8000-000000000001', now() - interval '1 hour', now() - interval '30 min', 'accepted',
        'a8000000-4444-4000-8000-000000000001') $$,
  'P0001', 'VALIDATION', 'cannot book in the past');
select throws_ok($$ select public.create_appointment('a8000000-1111-4000-8000-000000000001', 'a8000000-2222-4000-8000-000000000002',
        'a8000000-3333-4000-8000-000000000001', (select base from t_at) + interval '15 min',
        (select base from t_at) + interval '45 min', 'accepted', 'a8000000-4444-4000-8000-000000000001') $$,
  '23P01', null, 'overlapping booking is SLOT_TAKEN');
select tests.clear_authentication();

select tests.authenticate_as('a8000000-0000-4000-8000-000000000002');
select throws_ok($$ select public.create_appointment('a8000000-1111-4000-8000-000000000001', 'a8000000-2222-4000-8000-000000000001',
        'a8000000-3333-4000-8000-000000000001', now() + interval '6 days', now() + interval '6 days 30 min', 'accepted',
        'a8000000-4444-4000-8000-000000000001') $$,
  'P0001', 'FORBIDDEN', 'staff cannot create bookings');

-- ── decide_appointment ──────────────────────────────────────────────────────────────────────────────
select results_eq($$ select status, decided_by from public.decide_appointment('a8000000-5555-4000-8000-000000000001', true, 'See you') $$,
  $$ values ('accepted'::text, 'a8000000-0000-4000-8000-000000000002'::uuid) $$, 'assigned staff accepts');
select is((public.decide_appointment('a8000000-5555-4000-8000-000000000001', true)).status, 'accepted',
  'repeating the same decision is a no-op');
select throws_ok($$ select public.decide_appointment('a8000000-5555-4000-8000-000000000001', false) $$,
  'P0001', 'CONFLICT', 'a decision cannot be flipped');
select throws_ok($$ select public.decide_appointment('a8000000-5555-4000-8000-000000000003', true) $$,
  'P0001', 'CONFLICT', 'a lapsed hold cannot be accepted');
select tests.clear_authentication();

select tests.authenticate_as('a8000000-0000-4000-8000-000000000003');
select throws_ok($$ select public.decide_appointment('a8000000-5555-4000-8000-000000000002', true) $$,
  'P0001', 'NOT_FOUND', 'another staff member cannot decide (or see) the request');
select tests.clear_authentication();

select tests.authenticate_as('a8000000-0000-4000-8000-000000000004');
select throws_ok($$ select public.decide_appointment('a8000000-5555-4000-8000-000000000002', true) $$,
  'P0001', 'NOT_FOUND', 'a stranger cannot decide');
select tests.clear_authentication();

select tests.authenticate_as('a8000000-0000-4000-8000-000000000001');
select is((public.decide_appointment('a8000000-5555-4000-8000-000000000002', false)).status, 'declined',
  'owner overrides and declines');
select lives_ok($$ select public.create_appointment('a8000000-1111-4000-8000-000000000001', 'a8000000-2222-4000-8000-000000000001',
        'a8000000-3333-4000-8000-000000000001', (select base from t_at) + interval '1 hour',
        (select base from t_at) + interval '90 min', 'accepted', 'a8000000-4444-4000-8000-000000000001') $$,
  'a declined request frees its slot');
select tests.clear_authentication();

-- ── cancel_appointment ──────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('a8000000-0000-4000-8000-000000000002');
select results_eq($$ select status, late_cancel, cancel_reason from public.cancel_appointment('a8000000-5555-4000-8000-000000000004', 'Client called') $$,
  $$ values ('cancelled'::text, true, 'Client called'::text) $$, 'cancelling inside hours_notice is a late cancel');
select is((public.cancel_appointment('a8000000-5555-4000-8000-000000000004')).cancel_reason, 'Client called',
  'repeating a cancel is a no-op');
select is((public.cancel_appointment('a8000000-5555-4000-8000-000000000008')).late_cancel, false,
  'cancelling well ahead is not late');
select throws_ok($$ select public.cancel_appointment('a8000000-5555-4000-8000-000000000006') $$,
  'P0001', 'CONFLICT', 'a booking that has started cannot be cancelled');
select tests.clear_authentication();

select tests.authenticate_as('a8000000-0000-4000-8000-000000000001');
select is((public.cancel_appointment('a8000000-5555-4000-8000-000000000005', 'Shop flooded', false)).late_cancel, false,
  'the canceller can waive the late flag (shop-initiated cancel)');
select is((select late_cancels from public.client_reliability where customer_id = 'a8000000-4444-4000-8000-000000000001'), 1,
  'late cancels feed client reliability');
select tests.clear_authentication();

-- ── record_show_up ──────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('a8000000-0000-4000-8000-000000000002');
select throws_ok($$ select public.record_show_up('a8000000-5555-4000-8000-000000000007', true) $$,
  'P0001', 'CONFLICT', 'show-up cannot be answered before start + 5 min');
select results_eq($$ select status, show_up_by from public.record_show_up('a8000000-5555-4000-8000-000000000006', false) $$,
  $$ values ('no_show'::text, 'a8000000-0000-4000-8000-000000000002'::uuid) $$, 'assigned staff reports a no-show');
select is((select no_shows from public.client_reliability where customer_id = 'a8000000-4444-4000-8000-000000000001'), 1,
  'no-show is counted');
select is((public.record_show_up('a8000000-5555-4000-8000-000000000006', false)).status, 'no_show',
  'repeating the answer is a no-op');
select throws_ok($$ select public.record_show_up('a8000000-5555-4000-8000-000000000006', true) $$,
  'P0001', 'CONFLICT', 'staff cannot change their answer');
select tests.clear_authentication();

select tests.authenticate_as('a8000000-0000-4000-8000-000000000001');
select is((public.record_show_up('a8000000-5555-4000-8000-000000000006', true)).status, 'completed',
  'owner can correct the answer');
select results_eq($$ select no_shows, total from public.client_reliability where customer_id = 'a8000000-4444-4000-8000-000000000001' $$,
  $$ values (0, 1) $$, 'reliability follows the correction');
select tests.clear_authentication();

-- ── reschedule_appointment ──────────────────────────────────────────────────────────────────────────
update public.appointments set status = 'pending', decided_at = null, decided_by = null, hold_expires_at = null
where id = 'a8000000-5555-4000-8000-000000000001';
select tests.authenticate_as('a8000000-0000-4000-8000-000000000002');
select results_eq($$ select starts_at = (select base from t_at) + interval '3 hours', hold_expires_at <= now() + interval '24 hours'
                     from public.reschedule_appointment('a8000000-5555-4000-8000-000000000001',
                       jsonb_build_object('starts_at', (select base from t_at) + interval '3 hours',
                                          'ends_at', (select base from t_at) + interval '210 min')) $$,
  $$ values (true, true) $$, 'staff can move their own pending request');
select throws_ok($$ select public.reschedule_appointment('a8000000-5555-4000-8000-000000000001',
                     '{"staff_id":"a8000000-2222-4000-8000-000000000002"}') $$,
  'P0001', 'FORBIDDEN', 'staff cannot hand a request to a colleague');
select throws_ok($$ select public.reschedule_appointment('a8000000-5555-4000-8000-000000000007', '{"note":"x"}') $$,
  'P0001', 'FORBIDDEN', 'staff cannot edit accepted bookings');
select tests.clear_authentication();

select tests.authenticate_as('a8000000-0000-4000-8000-000000000001');
select is((public.reschedule_appointment('a8000000-5555-4000-8000-000000000007',
           '{"staff_id":"a8000000-2222-4000-8000-000000000002"}')).staff_id, 'a8000000-2222-4000-8000-000000000002'::uuid,
  'owner reassigns an accepted booking');
select throws_ok($$ select public.reschedule_appointment('a8000000-5555-4000-8000-000000000004', '{"note":"x"}') $$,
  'P0001', 'CONFLICT', 'cancelled bookings cannot be rescheduled');
select tests.clear_authentication();

select * from finish();
rollback;
