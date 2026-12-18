-- =====================================================================================================
-- Calendar + analytics (Phase 2).
--   * appointments.price: the service price at booking time (set by trigger on insert and when the service
--     changes), so revenue history does not move when the owner edits a price later.
--   * analytics_summary: owner-only aggregate over business-local dates (from..to inclusive), computed in
--     the database so no rows leave it.
-- =====================================================================================================

alter table public.appointments add column price numeric(10, 2) check (price >= 0);

update public.appointments a set price = s.price
from public.services s where s.id = a.service_id and a.price is null;

create or replace function app_private.appointments_set_price()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.service_id is distinct from old.service_id then
    select s.price into new.price from public.services s where s.id = new.service_id;
  end if;
  return new;
end;
$$;
revoke all on function app_private.appointments_set_price() from public;
create trigger appointments_set_price before insert or update of service_id on public.appointments
  for each row execute function app_private.appointments_set_price();

create or replace function public.analytics_summary(p_business_id uuid, p_from date, p_to date)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  v_tz       text;
  v_currency text;
  v          jsonb;
begin
  if not app_private.is_business_owner(p_business_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if p_to < p_from or p_to - p_from > 366 then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  select b.timezone, b.currency into v_tz, v_currency from public.businesses b where b.id = p_business_id;

  with appts as (
    select a.staff_id, a.status, a.price, a.starts_at at time zone v_tz as local_start
    from public.appointments a
    where a.business_id = p_business_id
      -- Index-friendly instant window (±1 day covers any offset), then exact local-date filter.
      and a.starts_at >= (p_from - 1)::timestamp at time zone 'UTC'
      and a.starts_at <  (p_to + 2)::timestamp at time zone 'UTC'
      and (a.starts_at at time zone v_tz)::date between p_from and p_to
  ),
  statuses as (
    select s, (select count(*) from appts where status = s)::int as n
    from unnest(array['pending', 'accepted', 'declined', 'cancelled', 'expired', 'completed', 'no_show']) s
  ),
  busiest as (
    select (extract(isodow from local_start)::int - 1) as weekday, extract(hour from local_start)::int as hour,
           count(*)::int as n
    from appts where status in ('pending', 'accepted', 'completed', 'no_show')
    group by 1, 2 order by n desc, weekday, hour limit 5
  ),
  by_staff as (
    select staff_id, count(*) filter (where status = 'completed')::int as completed,
           count(*) filter (where status = 'no_show')::int as no_shows
    from appts where status in ('completed', 'no_show')
    group by staff_id
  )
  select jsonb_build_object(
    'from', p_from,
    'to', p_to,
    'counts', (select jsonb_object_agg(s, n) from statuses),
    'revenue', jsonb_build_object(
      'amount', (select coalesce(sum(price), 0) from appts where status = 'completed'),
      'currency', v_currency),
    'no_show_rate', (select coalesce(round(100.0 * count(*) filter (where status = 'no_show')
                                           / nullif(count(*), 0))::int, 0)
                     from appts where status in ('completed', 'no_show')),
    'busiest', coalesce((select jsonb_agg(jsonb_build_object('weekday', weekday, 'hour', hour, 'count', n)
                                          order by n desc, weekday, hour) from busiest), '[]'),
    'by_staff', coalesce((select jsonb_agg(jsonb_build_object('staff_id', staff_id, 'completed', completed,
                                                              'no_shows', no_shows) order by completed desc)
                          from by_staff), '[]')
  ) into v;
  return v;
end;
$$;
revoke all on function public.analytics_summary(uuid, date, date) from public, anon;
grant execute on function public.analytics_summary(uuid, date, date) to authenticated;
