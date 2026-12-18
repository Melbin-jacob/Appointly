-- Notifications: recipients only see their own rows; delivery bookkeeping is server-only; device tokens move.
begin;
select plan(11);

insert into auth.users (id, email, email_confirmed_at) values
  ('ac140000-0000-4000-8000-000000000001', 'owner@nt.dev', now()),
  ('ac140000-0000-4000-8000-000000000002', 'devon@nt.dev', now());
insert into public.businesses (id, owner_id, name, slug, address, subscription_status, trial_ends_at) values
  ('ac140000-1111-4000-8000-000000000001', 'ac140000-0000-4000-8000-000000000001', 'Note Shop', 'note-shop', '1 St', 'active', now());
insert into public.notifications (business_id, recipient_user_id, kind, title, body) values
  ('ac140000-1111-4000-8000-000000000001', 'ac140000-0000-4000-8000-000000000001', 'escalated', 'For owner', 'x'),
  ('ac140000-1111-4000-8000-000000000001', 'ac140000-0000-4000-8000-000000000002', 'requested', 'For Devon', 'y');
insert into public.notification_events (dedupe_key, business_id) values ('requested:x', 'ac140000-1111-4000-8000-000000000001');
insert into public.push_tickets (ticket_id, expo_token) values ('t1', 'ExponentPushToken[abc]');

select tests.authenticate_as('ac140000-0000-4000-8000-000000000002');
select is((select array_agg(title) from public.notifications), array['For Devon'], 'staff see only their own notifications');
select lives_ok($$ update public.notifications set is_read = true $$, 'recipients can mark read');
select throws_ok($$ update public.notifications set title = 'hacked' $$, '42501', null, 'but cannot rewrite them');
select throws_ok($$ insert into public.notifications (business_id, recipient_user_id, kind, title, body)
  values ('ac140000-1111-4000-8000-000000000001', 'ac140000-0000-4000-8000-000000000001', 'x', 'spoof', 'z') $$,
  '42501', null, 'nobody inserts notifications from the client');
select throws_ok($$ select * from public.notification_events $$, '42501', null, 'dispatch log is server-only');
select throws_ok($$ select * from public.push_tickets $$, '42501', null, 'push tickets are server-only');

select public.register_push_token('ExponentPushToken[dev1]', 'ios');
select is((select count(*)::int from public.push_tokens), 1, 'a user registers a device');
select tests.clear_authentication();

select tests.authenticate_as('ac140000-0000-4000-8000-000000000001');
select public.register_push_token('ExponentPushToken[dev1]', 'android');
select is((select count(*)::int from public.push_tokens), 1, 'signing in on the same phone moves the token to the new user');
select tests.clear_authentication();
select is((select user_id::text || platform from public.push_tokens where expo_token = 'ExponentPushToken[dev1]'),
  'ac140000-0000-4000-8000-000000000001android', 'one row, owned by the last user');

select tests.authenticate_as_anon();
select throws_ok($$ select public.register_push_token('ExponentPushToken[x]', 'ios') $$, '42501', null,
  'anon cannot register devices');
select throws_ok($$ select * from public.notifications $$, '42501', null, 'anon reads no notifications');
select tests.clear_authentication();

select * from finish();
rollback;
