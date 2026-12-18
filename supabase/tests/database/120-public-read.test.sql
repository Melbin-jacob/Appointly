-- Public booking page reads: anon gets the page through definer functions only, with no private data.
begin;
select plan(14);

insert into auth.users (id, email, email_confirmed_at) values
  ('ac120000-0000-4000-8000-000000000001', 'owner@pub.dev', now()),
  ('ac120000-0000-4000-8000-000000000002', 'devon@pub.dev', now());
insert into public.businesses (id, owner_id, name, slug, address, is_active, subscription_status, trial_ends_at) values
  ('ac120000-1111-4000-8000-000000000001', 'ac120000-0000-4000-8000-000000000001', 'Pub Shop', 'pub-shop', '1 St', true, 'trialing', now() + interval '5 days'),
  ('ac120000-1111-4000-8000-000000000002', 'ac120000-0000-4000-8000-000000000001', 'Gone Shop', 'gone-shop', '2 St', false, 'active', now()),
  ('ac120000-1111-4000-8000-000000000003', 'ac120000-0000-4000-8000-000000000001', 'Lapsed Shop', 'lapsed-shop', '3 St', true, 'trialing', now() - interval '1 day');
insert into public.staff (id, business_id, user_id, display_name, email, phone, is_active) values
  ('ac120000-2222-4000-8000-000000000001', 'ac120000-1111-4000-8000-000000000001', 'ac120000-0000-4000-8000-000000000002', 'Devon', 'devon-private@pub.dev', '+1 416 555 0000', true),
  ('ac120000-2222-4000-8000-000000000002', 'ac120000-1111-4000-8000-000000000001', null, 'Marcus', null, null, true),
  ('ac120000-2222-4000-8000-000000000003', 'ac120000-1111-4000-8000-000000000001', null, 'Former', null, null, false);
insert into public.services (id, business_id, name, duration_mins, buffer_mins, staff_mode, is_active) values
  ('ac120000-3333-4000-8000-000000000001', 'ac120000-1111-4000-8000-000000000001', 'Cut', 30, 5, 'any', true),
  ('ac120000-3333-4000-8000-000000000002', 'ac120000-1111-4000-8000-000000000001', 'Colour', 90, 0, 'selected', true),
  ('ac120000-3333-4000-8000-000000000003', 'ac120000-1111-4000-8000-000000000001', 'Retired', 30, 0, 'any', false);
insert into public.staff_services (business_id, staff_id, service_id) values
  ('ac120000-1111-4000-8000-000000000001', 'ac120000-2222-4000-8000-000000000002', 'ac120000-3333-4000-8000-000000000002');
insert into public.staff_time_off (business_id, staff_id, from_day, to_day) values
  ('ac120000-1111-4000-8000-000000000001', 'ac120000-2222-4000-8000-000000000002', '2027-02-01', '2027-02-02');
insert into public.customers (id, business_id, name, email) values
  ('ac120000-4444-4000-8000-000000000001', 'ac120000-1111-4000-8000-000000000001', 'Secret Client', 'secret@pub.dev');
insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at, status, note) values
  ('ac120000-1111-4000-8000-000000000001', 'ac120000-4444-4000-8000-000000000001', 'ac120000-2222-4000-8000-000000000001',
   'ac120000-3333-4000-8000-000000000001', '2027-02-01 15:00Z', '2027-02-01 15:35Z', 'accepted', 'private note'),
  ('ac120000-1111-4000-8000-000000000001', 'ac120000-4444-4000-8000-000000000001', 'ac120000-2222-4000-8000-000000000001',
   'ac120000-3333-4000-8000-000000000001', '2027-02-01 17:00Z', '2027-02-01 17:35Z', 'cancelled', null);

select tests.authenticate_as_anon();
create temporary table t_page as select public.public_business('PUB-SHOP') as p;
select is((select p -> 'business' ->> 'name' from t_page), 'Pub Shop', 'anon reads a business page (slug case-insensitive)');
select is((select (p -> 'business' ->> 'accepting_bookings')::boolean from t_page), true, 'live trial accepts bookings');
select is((select jsonb_agg(s ->> 'display_name' order by s ->> 'display_name') from t_page, jsonb_array_elements(p -> 'staff') s),
  '["Devon", "Marcus"]'::jsonb, 'only active staff are listed');
select ok((select p::text not like '%devon-private%' and p::text not like '%555 0000%' from t_page),
  'staff email and phone are never exposed');
select is((select s -> 'service_ids' from t_page, jsonb_array_elements(p -> 'staff') s where s ->> 'display_name' = 'Devon'),
  '["ac120000-3333-4000-8000-000000000001"]'::jsonb, '"selected" services list only their staff');
select is((select jsonb_array_length(p -> 'services') from t_page), 2, 'inactive services are hidden');
select throws_ok($$ select public.public_business('gone-shop') $$, 'P0001', 'BUSINESS_NOT_FOUND', 'inactive businesses are hidden');
select is((public.public_business('lapsed-shop') -> 'business' ->> 'accepting_bookings')::boolean, false,
  'an expired trial shows the page but takes no bookings');

create temporary table t_in as
select public.public_availability_inputs('pub-shop', 'ac120000-3333-4000-8000-000000000001', '2027-02-01') as i;
select is((select (i ->> 'duration_mins')::int from t_in), 35, 'blocked time = duration + buffer');
select is((select s -> 'busy' from t_in, jsonb_array_elements(i -> 'staff') s
           where s ->> 'id' = 'ac120000-2222-4000-8000-000000000001'),
  '[{"starts_at": "2027-02-01T15:00:00+00:00", "ends_at": "2027-02-01T15:35:00+00:00"}]'::jsonb,
  'busy ranges only (cancelled bookings free the time; no client or note)');
select ok((select i::text not like '%Secret%' and i::text not like '%private note%' from t_in), 'no client data leaks');
select is((select (s ->> 'off')::boolean from t_in, jsonb_array_elements(i -> 'staff') s
           where s ->> 'id' = 'ac120000-2222-4000-8000-000000000002'), true, 'time off is flagged');
select throws_ok($$ select public.public_availability_inputs('pub-shop', 'ac120000-3333-4000-8000-000000000003', '2027-02-01') $$,
  'P0001', 'NOT_FOUND', 'inactive services cannot be booked');
select throws_ok($$ select count(*) from public.appointments $$, '42501', null, 'anon still has no table access');
select tests.clear_authentication();

select * from finish();
rollback;
