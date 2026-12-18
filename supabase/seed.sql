-- =====================================================================================================
-- Local demo seed — runs after migrations on `supabase db reset` (and in CI). NEVER applied to hosted
-- projects: `supabase db push` does not seed.
--
-- "Mike's Luxury" barbershop (PRD §1) with staff Devon K., Marcus B., Aisha M.
-- Sign in locally (password for every demo user: demo-pass-2026):
--   owner  mike@example.com     → /admin
--   staff  devon@example.com · marcus@example.com · aisha@example.com
--
-- Dates are relative to the day you seed: "last week" and "next week" (Mon–Sat, all open days), in the
-- business time zone. Includes the PRD fixtures: Marcus busy 3:30–5:00 PM, a Friday special day 12–8 PM,
-- a 9 PM late close, a holiday closure, pending requests, and a repeat no-show client (red badge, ≥2).
-- =====================================================================================================

do $$
declare
  v_tz      text := 'America/Toronto';
  v_biz     uuid := '10000000-0000-4000-8000-000000000001';
  v_mike    uuid := '10000000-0000-4000-8000-0000000000a1';
  v_devon_u uuid := '10000000-0000-4000-8000-0000000000a2';
  v_marc_u  uuid := '10000000-0000-4000-8000-0000000000a3';
  v_aisha_u uuid := '10000000-0000-4000-8000-0000000000a4';
  v_devon   uuid := '10000000-0000-4000-8000-0000000000b1';
  v_marcus  uuid := '10000000-0000-4000-8000-0000000000b2';
  v_aisha   uuid := '10000000-0000-4000-8000-0000000000b3';
  v_cut     uuid := '10000000-0000-4000-8000-0000000000c1';
  v_beard   uuid := '10000000-0000-4000-8000-0000000000c2';
  v_combo   uuid := '10000000-0000-4000-8000-0000000000c3';
  v_shave   uuid := '10000000-0000-4000-8000-0000000000c4';
  v_kids    uuid := '10000000-0000-4000-8000-0000000000c5';
  v_groom   uuid := '10000000-0000-4000-8000-0000000000c6';
  v_jordan  uuid := '10000000-0000-4000-8000-0000000000d1'; -- repeat no-show
  v_priya   uuid := '10000000-0000-4000-8000-0000000000d2'; -- regular
  v_sam     uuid := '10000000-0000-4000-8000-0000000000d3'; -- late cancel
  v_lena    uuid := '10000000-0000-4000-8000-0000000000d4';
  v_omar    uuid := '10000000-0000-4000-8000-0000000000d5';
  v_chris   uuid := '10000000-0000-4000-8000-0000000000d6';
  v_last_mon date := (date_trunc('week', (now() at time zone v_tz)) - interval '7 days')::date;
  v_next_mon date := (date_trunc('week', (now() at time zone v_tz)) + interval '7 days')::date;
  v_user record;
begin
  -- ── Auth users (confirmed; GoTrue needs '' rather than NULL in the token columns) ───────────────
  for v_user in
    select * from (values (v_mike, 'mike@example.com'), (v_devon_u, 'devon@example.com'),
                          (v_marc_u, 'marcus@example.com'), (v_aisha_u, 'aisha@example.com')) as u(id, email)
  loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
    values ('00000000-0000-0000-0000-000000000000', v_user.id, 'authenticated', 'authenticated', v_user.email,
            extensions.crypt('demo-pass-2026', extensions.gen_salt('bf')), now(), '', '', '', '',
            '{"provider":"email","providers":["email"]}', '{}', now(), now());
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (v_user.id::text, v_user.id,
            jsonb_build_object('sub', v_user.id::text, 'email', v_user.email, 'email_verified', true),
            'email', now(), now(), now());
  end loop;

  -- ── Business, hours, special days, policy ───────────────────────────────────────────────────────
  insert into public.businesses (id, owner_id, name, slug, address, phone, email, description, timezone,
                                 slot_minutes, trial_ends_at)
  values (v_biz, v_mike, 'Mike''s Luxury', 'mikes-luxury', '120 Queen St W, Toronto, ON', '+1 416 555 0100',
          'mike@example.com', 'Classic cuts, hot-towel shaves and beard work in downtown Toronto.', v_tz, 30,
          now() + interval '14 days');

  -- Mon–Wed 9–18, Thu–Fri 9–21 (late close), Sat 10–16, Sun closed.
  insert into public.business_hours (business_id, weekday, is_open, open_min, close_min) values
    (v_biz, 0, true, 540, 1080), (v_biz, 1, true, 540, 1080), (v_biz, 2, true, 540, 1080),
    (v_biz, 3, true, 540, 1260), (v_biz, 4, true, 540, 1260), (v_biz, 5, true, 600, 960),
    (v_biz, 6, false, 540, 1080);

  insert into public.special_days (business_id, day, is_closed, open_min, close_min, note) values
    (v_biz, v_next_mon + 11, false, 720, 1200, 'Late start — staff training'),  -- Friday after next, 12–8 PM
    (v_biz, v_next_mon + 14, true, null, null, 'Closed — holiday');              -- Monday in two weeks

  insert into public.cancellation_policies (business_id, hours_notice, fee_type, fee_amount, policy_text)
  values (v_biz, 24, 'fixed', 15, 'Please cancel at least 24 hours ahead. Late cancellations may be charged $15.');

  -- ── Staff (with logins), hours, services ────────────────────────────────────────────────────────
  insert into public.staff (id, business_id, user_id, display_name, role_title, bio, email, color, joined_at) values
    (v_devon,  v_biz, v_devon_u, 'Devon K.',  'Senior Barber', 'Fades and classic scissor cuts.', 'devon@example.com',  '#B8862B', now()),
    (v_marcus, v_biz, v_marc_u,  'Marcus B.', 'Barber',        'Beard sculpting and hot-towel shaves.', 'marcus@example.com', '#2F6F8F', now()),
    (v_aisha,  v_biz, v_aisha_u, 'Aisha M.',  'Stylist',       'Textured hair and full grooming.', 'aisha@example.com',  '#8F3F6B', now());

  insert into public.staff_hours (business_id, staff_id, weekday, is_working, start_min, end_min)
  select v_biz, s.id, d,
         case when s.id = v_devon then d between 0 and 4
              when s.id = v_marcus then d between 1 and 5
              else d in (0, 2, 3, 4, 5) end,
         case when s.id = v_aisha then 720 when s.id = v_marcus and d = 5 then 600 else 540 end,
         case when s.id = v_aisha and d in (3, 4) then 1260 when d = 5 then 960 else 1080 end
  from (values (v_devon), (v_marcus), (v_aisha)) as s(id), generate_series(0, 6) as d;

  insert into public.staff_time_off (business_id, staff_id, from_day, to_day, reason)
  values (v_biz, v_devon, v_next_mon + 3, v_next_mon + 4, 'Family trip');

  insert into public.services (id, business_id, name, description, duration_mins, price, category, icon,
                               staff_mode, display_order) values
    (v_cut,   v_biz, 'Haircut',         'Wash, cut and style.',                 30, 35, 'Hair',  '✂️', 'any',      1),
    (v_beard, v_biz, 'Beard Trim',      'Shape and line-up.',                   15, 20, 'Beard', '🧔', 'any',      2),
    (v_combo, v_biz, 'Cut & Beard',     'Haircut plus beard trim.',             45, 50, 'Hair',  '💈', 'any',      3),
    (v_shave, v_biz, 'Hot Towel Shave', 'Straight-razor shave with hot towels.', 30, 40, 'Beard', '🪒', 'selected', 4),
    (v_kids,  v_biz, 'Kids Cut',        'Under 12.',                            30, 25, 'Hair',  '🧒', 'any',      5),
    (v_groom, v_biz, 'Full Grooming',   'Cut, beard, shave and styling.',       90, 95, 'Hair',  '⭐', 'selected', 6);

  insert into public.staff_services (business_id, staff_id, service_id)
  select v_biz, s, svc from unnest(array[v_devon, v_marcus, v_aisha]) as s,
                            unnest(array[v_cut, v_beard, v_combo, v_kids]) as svc
  union all values (v_biz, v_marcus, v_shave), (v_biz, v_marcus, v_groom), (v_biz, v_aisha, v_groom);

  -- ── Customers ──────────────────────────────────────────────────────────────────────────────────
  insert into public.customers (id, business_id, name, email, phone, email_consent_at) values
    (v_jordan, v_biz, 'Jordan P.', 'jordan@example.com', '+1 416 555 0111', now()),
    (v_priya,  v_biz, 'Priya S.',  'priya@example.com',  '+1 416 555 0112', now()),
    (v_sam,    v_biz, 'Sam L.',    'sam@example.com',    '+1 416 555 0113', now()),
    (v_lena,   v_biz, 'Lena R.',   'lena@example.com',   null,              now()),
    (v_omar,   v_biz, 'Omar H.',   'omar@example.com',   '+1 416 555 0115', now()),
    (v_chris,  v_biz, 'Chris T.',  'chris@example.com',  null,              now());

  -- ── Appointments. at(day, minute) = that local wall time in the business zone ──────────────────
  create temporary table seed_appts (staff uuid, cust uuid, svc uuid, day date, start_min int, dur int,
                                     status text, late boolean default false, src text default 'public') on commit drop;
  insert into seed_appts (staff, cust, svc, day, start_min, dur, status, late) values
    -- last week (answered)
    (v_devon,  v_priya,  v_cut,   v_last_mon + 0, 600, 30, 'completed', false),
    (v_marcus, v_jordan, v_combo, v_last_mon + 1, 660, 45, 'no_show',   false),
    (v_aisha,  v_lena,   v_groom, v_last_mon + 2, 780, 90, 'completed', false),
    (v_devon,  v_jordan, v_cut,   v_last_mon + 3, 900, 30, 'no_show',   false),
    (v_marcus, v_omar,   v_shave, v_last_mon + 4, 960, 30, 'completed', false),
    (v_devon,  v_sam,    v_cut,   v_last_mon + 2, 570, 30, 'cancelled', true),
    (v_aisha,  v_priya,  v_combo, v_last_mon + 4, 1140, 45, 'completed', false),
    -- next week (upcoming)
    (v_marcus, v_omar,   v_groom, v_next_mon + 1, 930, 90, 'accepted',  false), -- Marcus busy 3:30–5:00 PM
    (v_devon,  v_priya,  v_cut,   v_next_mon + 0, 600, 30, 'accepted',  false),
    (v_aisha,  v_chris,  v_cut,   v_next_mon + 2, 780, 30, 'accepted',  false),
    (v_marcus, v_jordan, v_cut,   v_next_mon + 2, 660, 30, 'pending',   false), -- risky client → red badge
    (v_devon,  v_lena,   v_combo, v_next_mon + 1, 840, 45, 'pending',   false),
    (v_aisha,  v_sam,    v_kids,  v_next_mon + 4, 1200, 30, 'pending',  false); -- 8 PM on a 9 PM close

  insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at, status,
                                   late_cancel, source, decided_by, decided_at, show_up_by, show_up_at,
                                   cancelled_at, cancel_reason)
  select v_biz, a.cust, a.staff, a.svc,
         ((a.day + make_interval(mins => a.start_min)) at time zone v_tz),
         ((a.day + make_interval(mins => a.start_min + a.dur)) at time zone v_tz),
         a.status, a.late, a.src,
         case when a.status <> 'pending' then st.user_id end,
         case when a.status <> 'pending' then now() end,
         case when a.status in ('completed', 'no_show') then st.user_id end,
         case when a.status in ('completed', 'no_show') then ((a.day + make_interval(mins => a.start_min + 5)) at time zone v_tz) end,
         case when a.status = 'cancelled' then ((a.day + make_interval(mins => a.start_min - 120)) at time zone v_tz) end,
         case when a.status = 'cancelled' then 'Something came up' end
  from seed_appts a join public.staff st on st.id = a.staff;

  -- ── Reviews (rating trigger fills businesses.avg_rating / total_reviews) ────────────────────────
  insert into public.reviews (business_id, customer_id, appointment_id, rating, comment)
  select v_biz, a.customer_id, a.id, r.rating, r.comment
  from public.appointments a
  join (values (v_priya, 5, 'Best fade in the city.'), (v_lena, 5, 'Aisha is amazing.'), (v_omar, 4, null))
       as r(cust, rating, comment) on r.cust = a.customer_id
  where a.business_id = v_biz and a.status = 'completed'
    and a.id = (select a2.id from public.appointments a2 where a2.customer_id = r.cust and a2.status = 'completed'
                order by a2.starts_at limit 1);

  insert into public.client_notes (business_id, customer_id, note, created_by)
  values (v_biz, v_jordan, 'No-showed twice last week. Review before approving future bookings.', v_mike);
  insert into public.client_tags (business_id, customer_id, tag) values (v_biz, v_priya, 'VIP'), (v_biz, v_jordan, 'Risk');
end;
$$;
