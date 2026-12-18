-- Pending holds (D-02): 12 h escalation and expiry at hold_expires_at; secret-key only; idempotent.
begin;
select plan(11);

insert into auth.users (id, email, email_confirmed_at) values
  ('a9000000-0000-4000-8000-000000000001', 'owner@ph.dev', now());
insert into public.businesses (id, owner_id, name, slug, address) values
  ('a9000000-1111-4000-8000-000000000001', 'a9000000-0000-4000-8000-000000000001', 'PH Shop', 'ph-shop', '1 St');
insert into public.staff (id, business_id, display_name) values
  ('a9000000-2222-4000-8000-000000000001', 'a9000000-1111-4000-8000-000000000001', 'Devon');
insert into public.services (id, business_id, name) values
  ('a9000000-3333-4000-8000-000000000001', 'a9000000-1111-4000-8000-000000000001', 'Cut');
insert into public.customers (id, business_id, name) values
  ('a9000000-4444-4000-8000-000000000001', 'a9000000-1111-4000-8000-000000000001', 'Jordan');

-- 1: 13 h old, start in 3 days → escalate. 2: 2 h old → nothing. 3: hold lapsed → expire.
-- 4: 13 h old but start already passed (hold = start) → expire, not escalate. 5: accepted → untouched.
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status,
                                 created_at, hold_expires_at) values
  ('a9000000-5555-4000-8000-000000000001', 'a9000000-1111-4000-8000-000000000001', 'a9000000-4444-4000-8000-000000000001',
   'a9000000-2222-4000-8000-000000000001', 'a9000000-3333-4000-8000-000000000001',
   now() + interval '3 days', now() + interval '3 days 30 min', 'pending', now() - interval '13 hours', now() + interval '11 hours'),
  ('a9000000-5555-4000-8000-000000000002', 'a9000000-1111-4000-8000-000000000001', 'a9000000-4444-4000-8000-000000000001',
   'a9000000-2222-4000-8000-000000000001', 'a9000000-3333-4000-8000-000000000001',
   now() + interval '4 days', now() + interval '4 days 30 min', 'pending', now() - interval '2 hours', now() + interval '22 hours'),
  ('a9000000-5555-4000-8000-000000000003', 'a9000000-1111-4000-8000-000000000001', 'a9000000-4444-4000-8000-000000000001',
   'a9000000-2222-4000-8000-000000000001', 'a9000000-3333-4000-8000-000000000001',
   now() + interval '5 days', now() + interval '5 days 30 min', 'pending', now() - interval '25 hours', now() - interval '1 hour'),
  ('a9000000-5555-4000-8000-000000000004', 'a9000000-1111-4000-8000-000000000001', 'a9000000-4444-4000-8000-000000000001',
   'a9000000-2222-4000-8000-000000000001', 'a9000000-3333-4000-8000-000000000001',
   now() - interval '10 min', now() + interval '20 min', 'pending', now() - interval '13 hours', now() - interval '10 min'),
  ('a9000000-5555-4000-8000-000000000005', 'a9000000-1111-4000-8000-000000000001', 'a9000000-4444-4000-8000-000000000001',
   'a9000000-2222-4000-8000-000000000001', 'a9000000-3333-4000-8000-000000000001',
   now() - interval '2 days', now() - interval '2 days' + interval '30 min', 'accepted', now() - interval '3 days', null);

select tests.authenticate_as('a9000000-0000-4000-8000-000000000001');
select throws_ok($$ select * from public.expire_pending_holds() $$, '42501', null, 'owners cannot run the hold job');
select throws_ok($$ select * from public.escalate_pending_holds() $$, '42501', null, 'owners cannot run escalation');
select tests.clear_authentication();

set local role service_role;
create temporary table t_esc as select * from public.escalate_pending_holds();
create temporary table t_exp as select * from public.expire_pending_holds();
reset role;

select set_has($$ select appointment_id from t_esc $$, $$ values ('a9000000-5555-4000-8000-000000000001'::uuid) $$,
  'a request unanswered for 12 h is escalated');
select set_hasnt($$ select appointment_id from t_esc $$,
  $$ values ('a9000000-5555-4000-8000-000000000002'::uuid), ('a9000000-5555-4000-8000-000000000004'::uuid) $$,
  'fresh requests and lapsed holds are not escalated');
select isnt((select escalated_at from public.appointments where id = 'a9000000-5555-4000-8000-000000000001'), null,
  'escalated_at is stamped');
select set_has($$ select appointment_id from t_exp $$,
  $$ values ('a9000000-5555-4000-8000-000000000003'::uuid), ('a9000000-5555-4000-8000-000000000004'::uuid) $$,
  'lapsed holds expire (24 h or start time)');
select results_eq($$ select status, hold_expires_at is null from public.appointments
                     where id = 'a9000000-5555-4000-8000-000000000003' $$,
  $$ values ('expired'::text, true) $$, 'expired requests leave pending and drop the hold');
select is((select status from public.appointments where id = 'a9000000-5555-4000-8000-000000000005'), 'accepted',
  'decided bookings are untouched');
select lives_ok($$ insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at)
  values ('a9000000-1111-4000-8000-000000000001', 'a9000000-4444-4000-8000-000000000001', 'a9000000-2222-4000-8000-000000000001',
          'a9000000-3333-4000-8000-000000000001', now() + interval '5 days', now() + interval '5 days 30 min') $$,
  'an expired request frees its slot');

set local role service_role;
select is((select count(*)::int from public.escalate_pending_holds() e
           where e.business_id = 'a9000000-1111-4000-8000-000000000001'), 0, 'escalation runs once per request');
select is((select count(*)::int from public.expire_pending_holds() e
           where e.business_id = 'a9000000-1111-4000-8000-000000000001'), 0, 'expiry is idempotent');
reset role;

select * from finish();
rollback;
