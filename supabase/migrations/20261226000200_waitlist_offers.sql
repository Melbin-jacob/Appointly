-- Waitlist offers (D-16 follow-up, D-20): when a booked time frees up, every matching waitlist entry is
-- emailed at once and the first to book gets it (first come, first served). One offer per entry per day.
-- Booking a matching time marks the entry Booked.

alter table public.waitlist add column offered_at timestamptz;
comment on column public.waitlist.offered_at is 'Last waitlist offer email; at most one per 24 h.';

-- Server only (secret key). Claims the entries to email for a freed booking and stamps them, so a retry or a
-- second freed time the same day does not email them again. The caller sends the emails.
create function public.claim_waitlist_offers(p_appointment_id uuid)
returns table (waitlist_id uuid, name text, email text, locale text, service_id uuid, staff_id uuid, day date)
language sql
security definer
set search_path = ''
as $$
  with freed as (
    select a.business_id, a.customer_id, a.service_id, a.staff_id,
           (a.starts_at at time zone b.timezone)::date as day
    from public.appointments a
    join public.businesses b on b.id = a.business_id
    where a.id = p_appointment_id
      and a.status in ('declined', 'cancelled', 'expired')
      and a.starts_at > now()
      and b.is_active
  ), offered as (
    update public.waitlist w set offered_at = now()
    from freed f, public.customers c
    where w.business_id = f.business_id
      and w.status in ('waiting', 'notified')
      and (w.service_id is null or w.service_id = f.service_id)
      and (w.staff_id is null or w.staff_id = f.staff_id)
      and f.day between w.date_from and coalesce(w.date_to, w.date_from)
      and w.customer_id <> f.customer_id
      and (w.offered_at is null or w.offered_at < now() - interval '24 hours')
      and c.id = w.customer_id and c.business_id = w.business_id and c.email is not null
    returning w.id, c.name, c.email::text, c.locale, f.service_id, w.staff_id, f.day
  )
  select * from offered;
$$;
revoke all on function public.claim_waitlist_offers(uuid) from public, anon, authenticated;
grant execute on function public.claim_waitlist_offers(uuid) to service_role;

-- Booking a time that an open entry asked for (same customer, service, day in range) closes the entry.
create function app_private.waitlist_mark_booked()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.waitlist w set status = 'booked'
  from public.businesses b
  where b.id = new.business_id
    and w.business_id = new.business_id
    and w.customer_id = new.customer_id
    and w.status in ('waiting', 'notified')
    and (w.service_id is null or w.service_id = new.service_id)
    and (new.starts_at at time zone b.timezone)::date between w.date_from and coalesce(w.date_to, w.date_from);
  return null;
end;
$$;
create trigger appointments_waitlist_booked
  after insert on public.appointments
  for each row when (new.status in ('pending', 'accepted'))
  execute function app_private.waitlist_mark_booked();
