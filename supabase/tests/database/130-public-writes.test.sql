-- Public booking writes: secret key only; verification codes, bookings, manage link, waitlist, reviews.
begin;
select plan(35);

insert into auth.users (id, email, email_confirmed_at) values
  ('ac130000-0000-4000-8000-000000000001', 'owner@pw.dev', now());
insert into public.businesses (id, owner_id, name, slug, address, is_active, subscription_status, trial_ends_at) values
  ('ac130000-1111-4000-8000-000000000001', 'ac130000-0000-4000-8000-000000000001', 'Write Shop', 'write-shop', '1 St', true, 'active', now()),
  ('ac130000-1111-4000-8000-000000000002', 'ac130000-0000-4000-8000-000000000001', 'Lapsed', 'lapsed-write', '2 St', true, 'trialing', now() - interval '1 day');
insert into public.staff (id, business_id, display_name, is_active) values
  ('ac130000-2222-4000-8000-000000000001', 'ac130000-1111-4000-8000-000000000001', 'Devon', true),
  ('ac130000-2222-4000-8000-000000000002', 'ac130000-1111-4000-8000-000000000002', 'Lapsed Staff', true);
insert into public.services (id, business_id, name, duration_mins, buffer_mins) values
  ('ac130000-3333-4000-8000-000000000001', 'ac130000-1111-4000-8000-000000000001', 'Cut', 30, 5),
  ('ac130000-3333-4000-8000-000000000002', 'ac130000-1111-4000-8000-000000000002', 'Cut', 30, 0);
insert into public.cancellation_policies (business_id, hours_notice) values ('ac130000-1111-4000-8000-000000000001', 24)
  on conflict (business_id) do update set hours_notice = 24;

-- ── Grants ──────────────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select throws_ok($$ select public.start_email_verification('write-shop', 'a@b.dev', repeat('a', 64)) $$,
  '42501', null, 'anon cannot start a verification');
select throws_ok($$ select public.public_cancel_booking(gen_random_uuid(), repeat('a', 64)) $$,
  '42501', null, 'anon cannot call public write functions directly');
select throws_ok($$ select * from public.email_verifications $$, '42501', null, 'anon cannot read codes');
select tests.clear_authentication();
select tests.authenticate_as('ac130000-0000-4000-8000-000000000001');
select throws_ok($$ select public.public_create_booking(gen_random_uuid(), 'write-shop', 'ac130000-3333-4000-8000-000000000001',
  'ac130000-2222-4000-8000-000000000001', now() + interval '2 days', '{"name":"X","email":"x@y.dev"}', false, repeat('a', 64), 'k') $$,
  '42501', null, 'signed-in users cannot either (even the owner)');
select throws_ok($$ select * from public.email_verifications $$, '42501', null, 'owners cannot read codes');
select tests.clear_authentication();

set local role service_role;

-- ── Email verification ──────────────────────────────────────────────────────────────────────────────
select is(public.start_email_verification('WRITE-SHOP', 'Ana@PW.dev', repeat('1', 64)) ->> 'business_name', 'Write Shop',
  'a code starts (slug case-insensitive)');
select throws_ok($$ select public.start_email_verification('nope', 'ana@pw.dev', repeat('1', 64)) $$,
  'P0001', 'BUSINESS_NOT_FOUND', 'unknown business');
select is(public.check_email_verification('write-shop', 'ana@pw.dev', repeat('9', 64)) ->> 'ok', 'false', 'a wrong code fails');
reset role;
select is((select attempts from public.email_verifications where email = 'ana@pw.dev'::extensions.citext), 1::smallint,
  'the failed attempt is counted');
set local role service_role;
select is(public.check_email_verification('write-shop', 'ANA@pw.dev', repeat('1', 64)) ->> 'business_id',
  'ac130000-1111-4000-8000-000000000001', 'the right code passes (email case-insensitive) and names the business');
select is(public.check_email_verification('write-shop', 'ana@pw.dev', repeat('1', 64)) ->> 'ok', 'false', 'a code works once');

select public.start_email_verification('write-shop', 'bo@pw.dev', repeat('2', 64));
select public.check_email_verification('write-shop', 'bo@pw.dev', repeat('0', 64)) from generate_series(1, 5);
select is(public.check_email_verification('write-shop', 'bo@pw.dev', repeat('2', 64)) ->> 'ok', 'false', '5 wrong tries burn the code');
-- Codes are per business: a code started at another shop neither replaces nor unlocks this one.
select public.start_email_verification('write-shop', 'cy@pw.dev', repeat('4', 64));
select public.start_email_verification('lapsed-write', 'cy@pw.dev', repeat('5', 64));
select is(public.check_email_verification('lapsed-write', 'cy@pw.dev', repeat('4', 64)) ->> 'ok', 'false',
  'a code does not work at another business');
select is(public.check_email_verification('write-shop', 'cy@pw.dev', repeat('4', 64)) ->> 'ok', 'true',
  'a code started at another business does not replace this one');
select public.start_email_verification('write-shop', 'bo@pw.dev', repeat('3', 64)) from generate_series(1, 4);
select throws_ok($$ select public.start_email_verification('write-shop', 'bo@pw.dev', repeat('3', 64)) $$,
  'P0001', 'RATE_LIMITED', 'at most 5 codes per email per hour');

-- ── Bookings ────────────────────────────────────────────────────────────────────────────────────────
create temporary table t_b as select public.public_create_booking(
  'ac130000-5555-4000-8000-000000000001', 'write-shop', 'ac130000-3333-4000-8000-000000000001',
  'ac130000-2222-4000-8000-000000000001', date_trunc('hour', now()) + interval '3 days',
  '{"name":"Ana","email":"ana@pw.dev","phone":"+1 416 555 0101"}', true, repeat('b', 64), 'key-1', ' hi ') as r;
select is((select r ->> 'status' from t_b), 'pending', 'a public booking is a pending request');
select is((select row(source, ends_at - starts_at, note, hold_expires_at is not null)::text from public.appointments
           where id = 'ac130000-5555-4000-8000-000000000001'), '(public,00:35:00,hi,t)',
  'source public, end = duration + buffer, hold set');
select ok((select email_consent_at is not null and sms_consent_at is not null and phone = '+1 416 555 0101'
           from public.customers where email = 'ana@pw.dev'::extensions.citext), 'customer created with consent timestamps');
select is(public.public_create_booking(gen_random_uuid(), 'write-shop', 'ac130000-3333-4000-8000-000000000001',
  'ac130000-2222-4000-8000-000000000001', date_trunc('hour', now()) + interval '3 days',
  '{"name":"Ana","email":"ANA@pw.dev"}', true, repeat('c', 64), 'key-1') ->> 'id',
  'ac130000-5555-4000-8000-000000000001', 'the same Idempotency-Key replays the original booking');
select throws_ok($$ select public.public_create_booking(gen_random_uuid(), 'write-shop', 'ac130000-3333-4000-8000-000000000001',
  'ac130000-2222-4000-8000-000000000001', date_trunc('hour', now()) + interval '4 days',
  '{"name":"Ana","email":"ana@pw.dev"}', true, repeat('c', 64), 'key-1') $$,
  'P0001', 'IDEMPOTENCY_CONFLICT', 'a different request with the same key is refused');
select throws_ok($$ select public.public_create_booking(gen_random_uuid(), 'write-shop', 'ac130000-3333-4000-8000-000000000001',
  'ac130000-2222-4000-8000-000000000001', date_trunc('hour', now()) + interval '3 days' + interval '10 minutes',
  '{"name":"Cy","email":"cy@pw.dev"}', false, repeat('d', 64), 'key-2') $$,
  '23P01', null, 'first come, first served: an overlapping request is refused');
select throws_ok($$ select public.public_create_booking(gen_random_uuid(), 'lapsed-write', 'ac130000-3333-4000-8000-000000000002',
  'ac130000-2222-4000-8000-000000000002', now() + interval '3 days', '{"name":"Cy","email":"cy@pw.dev"}', false,
  repeat('e', 64), 'key-3') $$, 'P0001', 'SUBSCRIPTION_INACTIVE', 'a lapsed trial takes no bookings');

insert into public.customers (id, business_id, name, email) values
  ('ac130000-4444-4000-8000-000000000009', 'ac130000-1111-4000-8000-000000000001', 'Blocked', 'blocked@pw.dev');
insert into public.blocked_clients (business_id, customer_id) values
  ('ac130000-1111-4000-8000-000000000001', 'ac130000-4444-4000-8000-000000000009');
select throws_ok($$ select public.public_create_booking(gen_random_uuid(), 'write-shop', 'ac130000-3333-4000-8000-000000000001',
  'ac130000-2222-4000-8000-000000000001', now() + interval '6 days', '{"name":"B","email":"BLOCKED@pw.dev"}', false,
  repeat('f', 64), 'key-4') $$, 'P0001', 'CLIENT_BLOCKED', 'blocked clients cannot book');

-- ── Manage link ─────────────────────────────────────────────────────────────────────────────────────
select is(public.public_booking_view('ac130000-5555-4000-8000-000000000001', repeat('b', 64)) ->> 'staff_name', 'Devon',
  'the token opens its booking');
select throws_ok($$ select public.public_booking_view('ac130000-5555-4000-8000-000000000001', repeat('c', 64)) $$,
  'P0001', 'NOT_FOUND', 'a wrong token opens nothing');
update public.appointments set status = 'accepted' where id = 'ac130000-5555-4000-8000-000000000001';
select is(public.public_cancel_booking('ac130000-5555-4000-8000-000000000001', repeat('b', 64), 'sick') - 'business_id' - 'staff_id',
  '{"status":"cancelled","late_cancel":false,"changed":true}'::jsonb, 'cancel outside the notice window is not late');
select is(public.public_cancel_booking('ac130000-5555-4000-8000-000000000001', repeat('b', 64)) ->> 'changed', 'false',
  'cancelling again is a no-op');

select public.public_create_booking('ac130000-5555-4000-8000-000000000002', 'write-shop', 'ac130000-3333-4000-8000-000000000001',
  'ac130000-2222-4000-8000-000000000001', now() + interval '2 hours', '{"name":"Ana","email":"ana@pw.dev"}', false,
  repeat('9', 64), 'key-5');
update public.appointments set status = 'accepted' where id = 'ac130000-5555-4000-8000-000000000002';
select is(public.public_cancel_booking('ac130000-5555-4000-8000-000000000002', repeat('9', 64)) ->> 'late_cancel', 'true',
  'cancelling an accepted booking inside the notice window is late');

-- ── Reviews ─────────────────────────────────────────────────────────────────────────────────────────
insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status, manage_token_hash)
select 'ac130000-5555-4000-8000-000000000003', business_id, id, 'ac130000-2222-4000-8000-000000000001',
       'ac130000-3333-4000-8000-000000000001', now() - interval '3 days', now() - interval '3 days' + interval '35 minutes',
       'completed', repeat('7', 64)
from public.customers where email = 'ana@pw.dev'::extensions.citext;
select throws_ok($$ select public.public_submit_review('ac130000-5555-4000-8000-000000000001', repeat('b', 64), 5) $$,
  'P0001', 'CONFLICT', 'only completed bookings can be reviewed');
select isnt(public.public_submit_review('ac130000-5555-4000-8000-000000000003', repeat('7', 64), 5, 'great'), null,
  'a completed booking can be reviewed');
select throws_ok($$ select public.public_submit_review('ac130000-5555-4000-8000-000000000003', repeat('7', 64), 4) $$,
  '23505', null, 'one review per booking');

-- ── Waitlist ────────────────────────────────────────────────────────────────────────────────────────
create temporary table t_w as select public.public_join_waitlist('write-shop', 'ac130000-3333-4000-8000-000000000001',
  '{"name":"Ana","email":"ana@pw.dev"}', current_date + 3) as id;
select is(public.public_join_waitlist('write-shop', 'ac130000-3333-4000-8000-000000000001',
  '{"name":"Ana","email":"ana@pw.dev"}', current_date + 3), (select id from t_w), 'joining twice returns the same entry');
select is(public.public_join_waitlist('write-shop', 'ac130000-3333-4000-8000-000000000001',
  '{"name":"Ana","email":"ana@pw.dev"}', current_date + 3, current_date + 5, null, ' Evenings '), (select id from t_w),
  'joining again with new details keeps one entry');
select results_eq($$ select date_to, preferred_time from public.waitlist where id = (select id from t_w) $$,
  $$ values (current_date + 5, 'Evenings'::text) $$, '… and keeps the latest end date and preferred time');
select throws_ok($$ select public.public_join_waitlist('write-shop', 'ac130000-3333-4000-8000-000000000001',
  '{"name":"Ana","email":"ana@pw.dev"}', current_date - 3) $$, 'P0001', 'VALIDATION', 'past dates are refused');

reset role;
select * from finish();
rollback;
