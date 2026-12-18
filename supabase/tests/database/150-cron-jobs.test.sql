-- Cron claim functions: secret key only; each due row is claimed exactly once.
begin;
select plan(12);

insert into auth.users (id, email, email_confirmed_at) values
  ('ac150000-0000-4000-8000-000000000001', 'owner@cron.dev', now());
insert into public.businesses (id, owner_id, name, slug, address, subscription_status, trial_ends_at) values
  ('ac150000-1111-4000-8000-000000000001', 'ac150000-0000-4000-8000-000000000001', 'Cron Shop', 'cron-shop', '1 St', 'trialing', now() - interval '1 hour'),
  ('ac150000-1111-4000-8000-000000000002', 'ac150000-0000-4000-8000-000000000001', 'Live Trial', 'live-trial', '2 St', 'trialing', now() + interval '3 days');
insert into public.staff (id, business_id, display_name) values
  ('ac150000-2222-4000-8000-000000000001', 'ac150000-1111-4000-8000-000000000001', 'Devon');
insert into public.services (id, business_id, name) values
  ('ac150000-3333-4000-8000-000000000001', 'ac150000-1111-4000-8000-000000000001', 'Cut');
insert into public.customers (id, business_id, name) values
  ('ac150000-4444-4000-8000-000000000001', 'ac150000-1111-4000-8000-000000000001', 'Jo');
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status) values
  -- 5: due reminder (in 20 h); 6: too soon (30 min); 7: too far (30 h); 8: pending (no reminder)
  ('ac150000-5555-4000-8000-000000000005', 'ac150000-1111-4000-8000-000000000001', 'ac150000-4444-4000-8000-000000000001',
   'ac150000-2222-4000-8000-000000000001', 'ac150000-3333-4000-8000-000000000001', now() + interval '20 hours', now() + interval '20 hours 30 minutes', 'accepted'),
  ('ac150000-5555-4000-8000-000000000006', 'ac150000-1111-4000-8000-000000000001', 'ac150000-4444-4000-8000-000000000001',
   'ac150000-2222-4000-8000-000000000001', 'ac150000-3333-4000-8000-000000000001', now() + interval '30 minutes', now() + interval '50 minutes', 'accepted'),
  ('ac150000-5555-4000-8000-000000000007', 'ac150000-1111-4000-8000-000000000001', 'ac150000-4444-4000-8000-000000000001',
   'ac150000-2222-4000-8000-000000000001', 'ac150000-3333-4000-8000-000000000001', now() + interval '30 hours', now() + interval '30 hours 30 minutes', 'accepted'),
  ('ac150000-5555-4000-8000-000000000008', 'ac150000-1111-4000-8000-000000000001', 'ac150000-4444-4000-8000-000000000001',
   'ac150000-2222-4000-8000-000000000001', 'ac150000-3333-4000-8000-000000000001', now() + interval '10 hours', now() + interval '10 hours 30 minutes', 'pending'),
  -- 1: started 10 min ago (prompt); 2: started 2 min ago (not yet); 3: two days ago (too late)
  ('ac150000-5555-4000-8000-000000000001', 'ac150000-1111-4000-8000-000000000001', 'ac150000-4444-4000-8000-000000000001',
   'ac150000-2222-4000-8000-000000000001', 'ac150000-3333-4000-8000-000000000001', now() - interval '10 minutes', now() - interval '6 minutes', 'accepted'),
  ('ac150000-5555-4000-8000-000000000002', 'ac150000-1111-4000-8000-000000000001', 'ac150000-4444-4000-8000-000000000001',
   'ac150000-2222-4000-8000-000000000001', 'ac150000-3333-4000-8000-000000000001', now() - interval '2 minutes', now() + interval '28 minutes', 'accepted'),
  ('ac150000-5555-4000-8000-000000000003', 'ac150000-1111-4000-8000-000000000001', 'ac150000-4444-4000-8000-000000000001',
   'ac150000-2222-4000-8000-000000000001', 'ac150000-3333-4000-8000-000000000001', now() - interval '2 days', now() - interval '2 days' + interval '30 minutes', 'accepted');

select tests.authenticate_as('ac150000-0000-4000-8000-000000000001');
select throws_ok($$ select * from public.claim_due_reminders() $$, '42501', null, 'owners cannot run reminder claims');
select throws_ok($$ select * from public.expire_trials() $$, '42501', null, 'or trial expiry');
select tests.clear_authentication();
select tests.authenticate_as_anon();
select throws_ok($$ select * from public.claim_showup_prompts() $$, '42501', null, 'anon cannot run show-up claims');
select tests.clear_authentication();

set local role service_role;
select is((select array_agg(appointment_id) from public.claim_due_reminders()),
  array['ac150000-5555-4000-8000-000000000005'::uuid], 'reminders: accepted bookings starting in 1–24 h only');
select is((select count(*)::int from public.claim_due_reminders()), 0, 'a reminder is claimed once');
select is((select array_agg(appointment_id) from public.claim_showup_prompts()),
  array['ac150000-5555-4000-8000-000000000001'::uuid], 'show-up: started 5+ min ago, within a day, unanswered');
select is((select count(*)::int from public.claim_showup_prompts()), 0, 'a prompt is claimed once');
select is((select array_agg(name) from public.expire_trials()), array['Cron Shop'], 'ended trials expire, live ones do not');
select is((select count(*)::int from public.expire_trials()), 0, 'expiry is idempotent');
reset role;

select is((select subscription_status from public.businesses where slug = 'cron-shop'), 'restricted', 'expired trial is restricted');
select is((select reminder_sent from public.appointments where id = 'ac150000-5555-4000-8000-000000000007'), false,
  'later bookings keep their reminder');
select tests.authenticate_as('ac150000-0000-4000-8000-000000000001');
select public.reschedule_appointment('ac150000-5555-4000-8000-000000000005', jsonb_build_object(
  'starts_at', now() + interval '22 hours', 'ends_at', now() + interval '22 hours 30 minutes'));
select tests.clear_authentication();
select is((select reminder_sent from public.appointments where id = 'ac150000-5555-4000-8000-000000000005'), false,
  'a rescheduled booking is reminded again');

select * from finish();
rollback;
