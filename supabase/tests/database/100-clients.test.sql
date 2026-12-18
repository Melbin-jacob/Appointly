-- Client records: who may read / note / tag / block a client.
begin;
select plan(15);

insert into auth.users (id, email, email_confirmed_at) values
  ('aa100000-0000-4000-8000-000000000001', 'owner@cl.dev', now()),
  ('aa100000-0000-4000-8000-000000000002', 'devon@cl.dev', now()),
  ('aa100000-0000-4000-8000-000000000003', 'marcus@cl.dev', now()),
  ('aa100000-0000-4000-8000-000000000004', 'rival@cl.dev', now());
insert into public.businesses (id, owner_id, name, slug, address) values
  ('aa100000-1111-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000001', 'CL Shop', 'cl-shop', '1 St'),
  ('aa100000-1111-4000-8000-000000000002', 'aa100000-0000-4000-8000-000000000004', 'Rival', 'cl-rival', '2 St');
insert into public.staff (id, business_id, user_id, display_name) values
  ('aa100000-2222-4000-8000-000000000001', 'aa100000-1111-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000002', 'Devon'),
  ('aa100000-2222-4000-8000-000000000002', 'aa100000-1111-4000-8000-000000000001', 'aa100000-0000-4000-8000-000000000003', 'Marcus');
insert into public.services (id, business_id, name) values
  ('aa100000-3333-4000-8000-000000000001', 'aa100000-1111-4000-8000-000000000001', 'Cut');
insert into public.customers (id, business_id, name) values
  ('aa100000-4444-4000-8000-000000000001', 'aa100000-1111-4000-8000-000000000001', 'Jordan (Devon''s)'),
  ('aa100000-4444-4000-8000-000000000002', 'aa100000-1111-4000-8000-000000000001', 'Sam (Marcus''s)');
insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at, status) values
  ('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000001', 'aa100000-2222-4000-8000-000000000001',
   'aa100000-3333-4000-8000-000000000001', now() + interval '1 day', now() + interval '1 day 30 min', 'accepted'),
  ('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000002', 'aa100000-2222-4000-8000-000000000002',
   'aa100000-3333-4000-8000-000000000001', now() + interval '1 day', now() + interval '1 day 30 min', 'accepted');

-- ── Staff Devon ─────────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aa100000-0000-4000-8000-000000000002');
select results_eq($$ select name from public.customers $$, $$ values ('Jordan (Devon''s)'::text) $$,
  'staff see only clients they have served');
select lives_ok($$ insert into public.client_notes (business_id, customer_id, note, created_by)
  values ('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000001', 'Likes a skin fade',
          'aa100000-0000-4000-8000-000000000002') $$, 'staff add notes on their own clients');
select throws_ok($$ insert into public.client_notes (business_id, customer_id, note, created_by)
  values ('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000002', 'Snooping',
          'aa100000-0000-4000-8000-000000000002') $$, '42501', null, 'staff cannot note a colleague''s client');
select throws_ok($$ insert into public.client_notes (business_id, customer_id, note, created_by)
  values ('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000001', 'As the owner',
          'aa100000-0000-4000-8000-000000000001') $$, '42501', null, 'notes cannot be written as someone else');
select throws_ok($$ select public.set_client_tags('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000001', '{VIP}') $$,
  'P0001', 'FORBIDDEN', 'staff cannot tag clients');
select throws_ok($$ insert into public.blocked_clients (business_id, customer_id)
  values ('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000001') $$, '42501', null,
  'staff cannot block clients');
select tests.clear_authentication();

-- ── Owner ───────────────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aa100000-0000-4000-8000-000000000001');
select is(public.set_client_tags('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000001',
            array[' VIP ', 'Regular', 'VIP', '']), array['Regular', 'VIP'],
  'tags are trimmed and de-duplicated');
select is(public.set_client_tags('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000001',
            array['Regular']), array['Regular'], 'setting tags replaces the set');
select is((select array_agg(tag) from public.client_tags where customer_id = 'aa100000-4444-4000-8000-000000000001'),
  array['Regular'], 'removed tags are deleted');
select throws_ok($$ select public.set_client_tags('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000001',
                     (select array_agg('t' || n) from generate_series(1, 21) n)) $$,
  'P0001', 'VALIDATION', 'at most 20 tags');
select lives_ok($$ insert into public.blocked_clients (business_id, customer_id, reason, blocked_by)
  values ('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000002', 'Abusive',
          'aa100000-0000-4000-8000-000000000001') $$, 'owner blocks a client');
select lives_ok($$ update public.blocked_clients set reason = 'Abusive to staff'
                  where customer_id = 'aa100000-4444-4000-8000-000000000002' $$, 'owner updates a block reason');
select throws_ok($$ update public.blocked_clients set customer_id = 'aa100000-4444-4000-8000-000000000001'
                    where customer_id = 'aa100000-4444-4000-8000-000000000002' $$, '42501', null,
  'a block cannot be moved to another client');
select tests.clear_authentication();

-- ── Another tenant ──────────────────────────────────────────────────────────────────────────────────
select tests.authenticate_as('aa100000-0000-4000-8000-000000000004');
select throws_ok($$ select public.set_client_tags('aa100000-1111-4000-8000-000000000001', 'aa100000-4444-4000-8000-000000000001', '{x}') $$,
  'P0001', 'FORBIDDEN', 'another owner cannot tag our clients');
select throws_ok($$ select public.set_client_tags('aa100000-1111-4000-8000-000000000002', 'aa100000-4444-4000-8000-000000000001', '{x}') $$,
  'P0001', 'NOT_FOUND', 'nor through their own business id');
select tests.clear_authentication();

select * from finish();
rollback;
