-- =====================================================================================================
-- Public booking page, read side (Phase 2). Visitors (anon) have no table grants; these SECURITY DEFINER
-- functions return exactly what a booking page shows and nothing else: no staff email/phone, no customers,
-- no booking details — availability inputs carry busy time ranges only.
-- Opening-hours / free-slot maths stays in packages/availability (CLAUDE.md); SQL only gathers inputs.
-- =====================================================================================================

-- A business takes online bookings while active and paid, in a live trial, or in past-due grace.
create or replace function app_private.accepting_bookings(b public.businesses)
returns boolean
language sql
stable
set search_path = ''
as $$
  select b.is_active
     and (b.subscription_status in ('active', 'past_due')
          or (b.subscription_status = 'trialing' and b.trial_ends_at > now()));
$$;
revoke all on function app_private.accepting_bookings(public.businesses) from public;

-- GET /public/businesses/:slug
create or replace function public.public_business(p_slug text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b public.businesses;
begin
  select * into b from public.businesses x where x.slug operator(extensions.=) p_slug::extensions.citext and x.is_active;
  if b.id is null then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;
  return jsonb_build_object(
    'business', jsonb_build_object(
      'id', b.id, 'name', b.name, 'slug', b.slug::text, 'logo_url', b.logo_url, 'address', b.address,
      'phone', b.phone, 'timezone', b.timezone, 'slot_minutes', b.slot_minutes, 'description', b.description,
      'google_maps_link', b.google_maps_link, 'show_pricing_tab', b.show_pricing_tab,
      'pricing_info', b.pricing_info, 'avg_rating', b.avg_rating, 'total_reviews', b.total_reviews,
      'accepting_bookings', app_private.accepting_bookings(b)),
    'services', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', s.id, 'name', s.name, 'description', s.description, 'duration_mins', s.duration_mins,
               'price', s.price,
               'currency', s.currency, 'category', s.category, 'icon', s.icon)
             order by s.display_order, s.name)
      from public.services s where s.business_id = b.id and s.is_active), '[]'),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', st.id, 'display_name', st.display_name, 'role_title', st.role_title, 'bio', st.bio,
               'photo_url', st.photo_url,
               'service_ids', coalesce((
                 select jsonb_agg(s.id order by s.display_order, s.name)
                 from public.services s
                 where s.business_id = b.id and s.is_active
                   and (s.staff_mode = 'any'
                        or exists (select 1 from public.staff_services ss
                                   where ss.service_id = s.id and ss.staff_id = st.id))), '[]'))
             order by st.display_name)
      from public.staff st where st.business_id = b.id and st.is_active), '[]'),
    'weekdays', coalesce((
      select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'is_open', h.is_open, 'open_min', h.open_min,
                                          'close_min', h.close_min) order by h.weekday)
      from public.business_hours h where h.business_id = b.id), '[]'),
    'special_days', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'is_closed', d.is_closed, 'open_min', d.open_min,
                                          'close_min', d.close_min, 'note', d.note) order by d.day)
      from public.special_days d
      where d.business_id = b.id and d.day >= (now() at time zone b.timezone)::date
        and d.day < (now() at time zone b.timezone)::date + 120), '[]'),
    'policy', (
      select jsonb_build_object('hours_notice', p.hours_notice, 'fee_type', p.fee_type, 'fee_amount', p.fee_amount,
                                'policy_text', p.policy_text)
      from public.cancellation_policies p where p.business_id = b.id)
  );
end;
$$;
revoke all on function public.public_business(text) from public;
grant execute on function public.public_business(text) to anon, authenticated, service_role;

-- Inputs for GET /public/businesses/:slug/availability (and server-side re-validation of a booking):
-- the shop's week + special day for p_date, the service length, eligible staff with their week and whether
-- they are off that day, and their busy ranges from the day before to the day after (UTC window; the
-- server buckets by local date).
create or replace function public.public_availability_inputs(p_slug text, p_service_id uuid, p_date date,
                                                             p_staff_id uuid default null)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b public.businesses;
  s public.services;
begin
  select * into b from public.businesses x where x.slug operator(extensions.=) p_slug::extensions.citext and x.is_active;
  if b.id is null then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;
  select * into s from public.services v where v.id = p_service_id and v.business_id = b.id and v.is_active;
  if s.id is null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;

  return jsonb_build_object(
    'business_id', b.id,
    'timezone', b.timezone,
    'slot_minutes', b.slot_minutes,
    'accepting_bookings', app_private.accepting_bookings(b),
    'duration_mins', s.duration_mins + s.buffer_mins,
    'weekdays', coalesce((
      select jsonb_agg(jsonb_build_object('weekday', h.weekday, 'is_open', h.is_open, 'open_min', h.open_min,
                                          'close_min', h.close_min) order by h.weekday)
      from public.business_hours h where h.business_id = b.id), '[]'),
    'special_day', (
      select jsonb_build_object('day', d.day, 'is_closed', d.is_closed, 'open_min', d.open_min,
                                'close_min', d.close_min, 'note', d.note)
      from public.special_days d where d.business_id = b.id and d.day = p_date),
    'staff', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', st.id,
               'week', (select jsonb_agg(jsonb_build_object('weekday', sh.weekday, 'is_working', sh.is_working,
                                                            'start_min', sh.start_min, 'end_min', sh.end_min)
                                         order by sh.weekday)
                        from public.staff_hours sh where sh.staff_id = st.id),
               'off', exists (select 1 from public.staff_time_off t
                              where t.staff_id = st.id and p_date between t.from_day and t.to_day),
               'busy', coalesce((
                 select jsonb_agg(jsonb_build_object('starts_at', a.starts_at, 'ends_at', a.ends_at)
                                  order by a.starts_at)
                 from public.appointments a
                 where a.staff_id = st.id and a.status in ('pending', 'accepted', 'completed')
                   and a.starts_at < (p_date + 2)::timestamp at time zone 'UTC'
                   and a.ends_at > (p_date - 1)::timestamp at time zone 'UTC'), '[]'))
             order by st.display_name, st.id)
      from public.staff st
      where st.business_id = b.id and st.is_active
        and (p_staff_id is null or st.id = p_staff_id)
        and (s.staff_mode = 'any'
             or exists (select 1 from public.staff_services ss where ss.service_id = s.id and ss.staff_id = st.id))),
      '[]')
  );
end;
$$;
revoke all on function public.public_availability_inputs(text, uuid, date, uuid) from public;
grant execute on function public.public_availability_inputs(text, uuid, date, uuid) to anon, authenticated, service_role;
