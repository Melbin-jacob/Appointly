-- D-19: a customer's language comes from their online requests; owners can read it, nobody else; values are checked.
begin;
select plan(8);

insert into auth.users (id, email, email_confirmed_at) values
  ('ac170000-0000-4000-8000-000000000001', 'owner@locale.dev', now()),
  ('ac170000-0000-4000-8000-000000000002', 'other@locale.dev', now());
insert into public.businesses (id, owner_id, name, slug, address, is_active, subscription_status, trial_ends_at) values
  ('ac170000-1111-4000-8000-000000000001', 'ac170000-0000-4000-8000-000000000001', 'Locale Shop', 'locale-shop', '1 St', true, 'active', now()),
  ('ac170000-1111-4000-8000-000000000002', 'ac170000-0000-4000-8000-000000000002', 'Other Shop', 'locale-other', '2 St', true, 'active', now());
insert into public.staff (id, business_id, display_name, is_active) values
  ('ac170000-2222-4000-8000-000000000001', 'ac170000-1111-4000-8000-000000000001', 'Devon', true);
insert into public.services (id, business_id, name, duration_mins, buffer_mins) values
  ('ac170000-3333-4000-8000-000000000001', 'ac170000-1111-4000-8000-000000000001', 'Cut', 30, 0);

set local role service_role;
select public.public_create_booking(gen_random_uuid(), 'locale-shop', 'ac170000-3333-4000-8000-000000000001',
  'ac170000-2222-4000-8000-000000000001', date_trunc('hour', now()) + interval '3 days',
  '{"name":"Élise","email":"elise@locale.dev","locale":"fr"}', false, repeat('a', 64), 'loc-1');
select is((select locale from public.customers where email = 'elise@locale.dev'), 'fr',
  'an online booking stores the visitor''s language');

select public.public_create_booking(gen_random_uuid(), 'locale-shop', 'ac170000-3333-4000-8000-000000000001',
  'ac170000-2222-4000-8000-000000000001', date_trunc('hour', now()) + interval '4 days',
  '{"name":"Élise","email":"elise@locale.dev"}', false, repeat('b', 64), 'loc-2');
select is((select locale from public.customers where email = 'elise@locale.dev'), 'fr',
  'a later request without a language keeps the stored one');

select public.public_create_booking(gen_random_uuid(), 'locale-shop', 'ac170000-3333-4000-8000-000000000001',
  'ac170000-2222-4000-8000-000000000001', date_trunc('hour', now()) + interval '5 days',
  '{"name":"Élise","email":"elise@locale.dev","locale":"en"}', false, repeat('c', 64), 'loc-3');
select is((select locale from public.customers where email = 'elise@locale.dev'), 'en',
  'the latest request''s language wins');

select public.public_create_booking(gen_random_uuid(), 'locale-shop', 'ac170000-3333-4000-8000-000000000001',
  'ac170000-2222-4000-8000-000000000001', date_trunc('hour', now()) + interval '6 days',
  '{"name":"Max","email":"max@locale.dev","locale":"xx; drop"}', false, repeat('d', 64), 'loc-4');
select is((select locale from public.customers where email = 'max@locale.dev'), null,
  'an unknown language is ignored, not stored');

select throws_ok($$ insert into public.customers (business_id, name, locale)
  values ('ac170000-1111-4000-8000-000000000001', 'Bad', 'de') $$,
  '23514', null, 'the column only takes supported languages');
reset role;

select tests.authenticate_as('ac170000-0000-4000-8000-000000000001');
select is((select locale from public.customers where email = 'elise@locale.dev'), 'en',
  'the owner reads the customer''s language');
select tests.clear_authentication();

select tests.authenticate_as('ac170000-0000-4000-8000-000000000002');
select is((select count(*)::int from public.customers where email = 'elise@locale.dev'), 0,
  'another business cannot see the customer (or their language)');
select tests.clear_authentication();

select tests.authenticate_as_anon();
select throws_ok($$ select locale from public.customers $$, '42501', null, 'visitors cannot read customers');
select tests.clear_authentication();

select * from finish();
rollback;
