-- Owner / staff / stranger / anon / cross-tenant access (CLAUDE.md workflow rule 3).
begin;
select plan(31);

-- ── Fixtures (superuser; deterministic ids) ─────────────────────────────────────────────────────────
-- Business A "Mike's Luxury": owner A, staff Devon (has login) and Marcus (has login). Business B: owner B.
insert into auth.users (id, email, email_confirmed_at) values
  ('aaaaaaaa-0000-4000-8000-000000000001', 'owner-a@test.dev', now()),
  ('bbbbbbbb-0000-4000-8000-000000000001', 'owner-b@test.dev', now()),
  ('aaaaaaaa-0000-4000-8000-0000000000d1', 'devon@test.dev', now()),
  ('aaaaaaaa-0000-4000-8000-0000000000e1', 'marcus@test.dev', now()),
  ('cccccccc-0000-4000-8000-000000000001', 'stranger@test.dev', now());

insert into public.businesses (id, owner_id, name, slug, address) values
  ('aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'Mike''s Luxury', 'iso-shop-a', '1 King St'),
  ('bbbbbbbb-1111-4000-8000-000000000001', 'bbbbbbbb-0000-4000-8000-000000000001', 'Other Shop', 'other-shop', '2 Queen St');

insert into public.staff (id, business_id, user_id, display_name) values
  ('aaaaaaaa-2222-4000-8000-0000000000d1', 'aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-0000000000d1', 'Devon K.'),
  ('aaaaaaaa-2222-4000-8000-0000000000e1', 'aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-0000000000e1', 'Marcus B.'),
  ('bbbbbbbb-2222-4000-8000-000000000001', 'bbbbbbbb-1111-4000-8000-000000000001', null, 'Bea');

insert into public.services (id, business_id, name, duration_mins) values
  ('aaaaaaaa-3333-4000-8000-000000000001', 'aaaaaaaa-1111-4000-8000-000000000001', 'Haircut', 30),
  ('bbbbbbbb-3333-4000-8000-000000000001', 'bbbbbbbb-1111-4000-8000-000000000001', 'Trim', 30);

insert into public.customers (id, business_id, name, email) values
  ('aaaaaaaa-4444-4000-8000-000000000001', 'aaaaaaaa-1111-4000-8000-000000000001', 'Jordan', 'jordan@test.dev'),
  ('aaaaaaaa-4444-4000-8000-000000000002', 'aaaaaaaa-1111-4000-8000-000000000001', 'Sam', 'sam@test.dev'),
  ('bbbbbbbb-4444-4000-8000-000000000001', 'bbbbbbbb-1111-4000-8000-000000000001', 'Jordan', 'jordan@test.dev');

insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status) values
  ('aaaaaaaa-5555-4000-8000-000000000001', 'aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-4444-4000-8000-000000000001',
   'aaaaaaaa-2222-4000-8000-0000000000d1', 'aaaaaaaa-3333-4000-8000-000000000001', '2027-01-04 15:00Z', '2027-01-04 15:30Z', 'pending'),
  ('aaaaaaaa-5555-4000-8000-000000000002', 'aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-4444-4000-8000-000000000002',
   'aaaaaaaa-2222-4000-8000-0000000000e1', 'aaaaaaaa-3333-4000-8000-000000000001', '2027-01-04 15:00Z', '2027-01-04 15:30Z', 'accepted'),
  ('bbbbbbbb-5555-4000-8000-000000000001', 'bbbbbbbb-1111-4000-8000-000000000001', 'bbbbbbbb-4444-4000-8000-000000000001',
   'bbbbbbbb-2222-4000-8000-000000000001', 'bbbbbbbb-3333-4000-8000-000000000001', '2027-01-04 15:00Z', '2027-01-04 15:30Z', 'accepted');

insert into public.staff_invites (business_id, token_hash, name, email) values
  ('aaaaaaaa-1111-4000-8000-000000000001', repeat('a', 64), 'Aisha M.', 'aisha@test.dev');

-- ── Owner A ─────────────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-0000-4000-8000-000000000001');
select is((select count(*) from public.businesses)::int, 1, 'owner sees only their business');
select is((select count(*) from public.staff)::int, 2, 'owner sees their staff');
select is((select count(*) from public.appointments)::int, 2, 'owner sees all their appointments');
select is((select count(*) from public.customers)::int, 2, 'owner sees all their customers');
select lives_ok($$ update public.businesses set name = 'Mike''s Luxury Barbers' where id = 'aaaaaaaa-1111-4000-8000-000000000001' $$,
  'owner can edit business profile');
select throws_ok($$ update public.businesses set subscription_status = 'active' where id = 'aaaaaaaa-1111-4000-8000-000000000001' $$,
  '42501', null, 'owner cannot change subscription status directly');
select is((select count(*) from public.businesses where id = 'bbbbbbbb-1111-4000-8000-000000000001')::int, 0,
  'owner cannot see another tenant''s business');
select is((select count(*) from public.appointments where business_id = 'bbbbbbbb-1111-4000-8000-000000000001')::int, 0,
  'owner cannot see another tenant''s appointments');
select throws_ok($$ insert into public.staff (business_id, display_name) values ('bbbbbbbb-1111-4000-8000-000000000001', 'Spy') $$,
  '42501', null, 'owner cannot add staff to another tenant');
select throws_ok($$ insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at)
  values ('bbbbbbbb-1111-4000-8000-000000000001', 'bbbbbbbb-4444-4000-8000-000000000001', 'bbbbbbbb-2222-4000-8000-000000000001',
          'bbbbbbbb-3333-4000-8000-000000000001', '2027-02-01 15:00Z', '2027-02-01 15:30Z') $$,
  '42501', null, 'owner cannot create bookings in another tenant');
select throws_ok($$ select public.create_appointment('aaaaaaaa-1111-4000-8000-000000000001',
          'bbbbbbbb-2222-4000-8000-000000000001', 'aaaaaaaa-3333-4000-8000-000000000001', now() + interval '1 day',
          now() + interval '1 day 30 minutes', 'accepted', 'aaaaaaaa-4444-4000-8000-000000000001') $$,
  'P0001', 'VALIDATION', 'a booking cannot reference another tenant''s staff member');
select tests.clear_authentication();

-- ── Staff Devon (business A) ────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aaaaaaaa-0000-4000-8000-0000000000d1');
select is((select count(*) from public.businesses)::int, 1, 'staff sees their business');
select is((select count(*) from public.staff)::int, 2, 'staff sees teammates');
select is((select array_agg(id) from public.appointments), array['aaaaaaaa-5555-4000-8000-000000000001'::uuid],
  'staff sees only their own appointments');
select is((select array_agg(name) from public.customers), array['Jordan'], 'staff sees only their own clients');
select is((select count(*) from public.businesses where id = 'bbbbbbbb-1111-4000-8000-000000000001')::int, 0,
  'staff cannot see another tenant');
update public.businesses set name = 'Hijacked';
select is((select name from public.businesses), 'Mike''s Luxury Barbers', 'staff cannot edit the business');
update public.staff set bio = 'Fades' where id = 'aaaaaaaa-2222-4000-8000-0000000000d1';
select is((select bio from public.staff where id = 'aaaaaaaa-2222-4000-8000-0000000000d1'), 'Fades',
  'staff can edit their own profile');
update public.staff set bio = 'x' where id = 'aaaaaaaa-2222-4000-8000-0000000000e1';
select is((select bio from public.staff where id = 'aaaaaaaa-2222-4000-8000-0000000000e1'), null,
  'staff cannot edit a teammate''s profile');
select throws_ok($$ update public.staff set permission_level = 5 where id = 'aaaaaaaa-2222-4000-8000-0000000000d1' $$,
  '42501', null, 'staff cannot raise their own permission level');
select lives_ok($$ insert into public.staff_time_off (business_id, staff_id, from_day, to_day)
  values ('aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-0000000000d1', '2027-03-01', '2027-03-05') $$,
  'staff can add their own time off');
select throws_ok($$ insert into public.staff_time_off (business_id, staff_id, from_day, to_day)
  values ('aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-0000000000e1', '2027-03-01', '2027-03-05') $$,
  '42501', null, 'staff cannot add time off for a teammate');
select throws_ok($$ insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at)
  values ('aaaaaaaa-1111-4000-8000-000000000001', 'aaaaaaaa-4444-4000-8000-000000000001', 'aaaaaaaa-2222-4000-8000-0000000000d1',
          'aaaaaaaa-3333-4000-8000-000000000001', '2027-02-01 15:00Z', '2027-02-01 15:30Z') $$,
  '42501', null, 'staff cannot create bookings directly');
select throws_ok($$ update public.appointments set status = 'accepted' $$, '42501', null,
  'staff have no direct UPDATE on appointments');
select is((select status from public.appointments where id = 'aaaaaaaa-5555-4000-8000-000000000001'), 'pending',
  'staff cannot change booking status directly (state-machine RPC only)');
select is((select count(*) from public.staff_invites)::int, 0, 'staff cannot read invites');
select tests.clear_authentication();

-- ── Signed-in stranger ──────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('cccccccc-0000-4000-8000-000000000001');
select is((select count(*) from public.businesses)::int, 0, 'stranger sees no businesses');
select is((select count(*) from public.staff)::int, 0, 'stranger sees no staff');
select is((select count(*) from public.my_memberships())::int, 0, 'stranger has no memberships');
select tests.clear_authentication();

-- ── Anonymous visitor ───────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as_anon();
select throws_ok($$ select 1 from public.businesses $$, '42501', null, 'anon cannot read businesses');
select throws_ok($$ select 1 from public.appointments $$, '42501', null, 'anon cannot read appointments');
select tests.clear_authentication();

select * from finish();
rollback;
