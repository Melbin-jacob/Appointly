-- public.register_business / public.my_memberships (POST /auth/register-business, GET /me).
begin;
select plan(14);

insert into auth.users (id, email, email_confirmed_at) values
  ('dddddddd-0000-4000-8000-000000000001', 'new-owner@test.dev', now()),
  ('dddddddd-0000-4000-8000-000000000002', 'unconfirmed@test.dev', null),
  ('dddddddd-0000-4000-8000-000000000003', 'second@test.dev', now());

-- Unconfirmed email is refused.
select tests.authenticate_as('dddddddd-0000-4000-8000-000000000002');
select throws_ok($$ select public.register_business('Shop', 'shop-one', '1 Main St', null, 'America/Toronto') $$,
  'P0001', 'EMAIL_NOT_CONFIRMED', 'unconfirmed users cannot create a business');
select tests.clear_authentication();

-- Happy path.
select tests.authenticate_as('dddddddd-0000-4000-8000-000000000001');
select lives_ok($$ select public.register_business('  Mike''s Luxury  ', 'Mikes-Luxury', '1 King St W', '', 'America/Toronto') $$,
  'confirmed user can create a business');
select is((select slug::text from public.businesses), 'mikes-luxury', 'slug is normalised to lower case');
select is((select name from public.businesses), 'Mike''s Luxury', 'name is trimmed');
select is((select subscription_status from public.businesses), 'trialing', 'new business starts trialing');
select ok((select trial_ends_at between now() + interval '13 days 23 hours' and now() + interval '14 days 1 hour'
             from public.businesses), 'trial lasts 14 days (D-12)');
select is((select count(*) from public.business_hours where is_open)::int, 6, 'default hours: six open days');
select is((select is_open from public.business_hours where weekday = 6), false, 'default hours: Sunday closed');
select is((select array[open_min, close_min] from public.business_hours where weekday = 0), array[540, 1080]::smallint[],
  'default hours: 9:00–18:00');
select is((select count(*) from public.cancellation_policies)::int, 1, 'default cancellation policy created');
select results_eq($$ select role, slug from public.my_memberships() $$, $$ values ('owner'::text, 'mikes-luxury'::text) $$,
  'my_memberships lists the owned business');
select throws_ok($$ select public.register_business('Again', 'again-shop', '1 Main St', null, 'America/Toronto') $$,
  'P0001', 'ALREADY_HAS_BUSINESS', 'one owned business per account');
select tests.clear_authentication();

-- Slug collision and invalid zone.
select tests.authenticate_as('dddddddd-0000-4000-8000-000000000003');
select throws_ok($$ select public.register_business('Copy', 'MIKES-LUXURY', '1 Main St', null, 'America/Toronto') $$,
  'P0001', 'USERNAME_TAKEN', 'slug is unique, case-insensitively');
select throws_ok($$ select public.register_business('Shop', 'shop-two', '1 Main St', null, 'Mars/Olympus') $$,
  'P0001', 'VALIDATION', 'unknown time zones are rejected');
select tests.clear_authentication();

select * from finish();
rollback;
