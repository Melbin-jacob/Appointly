-- Booking extras (waitlist form): joining again for the same service, team member and first day updates the
-- existing entry's end date and preferred time instead of silently keeping the old ones. Exact repeats still
-- return the same id. Grants are unchanged (create or replace keeps them).
create or replace function public.public_join_waitlist(
  p_slug           text,
  p_service_id     uuid,
  p_customer       jsonb,
  p_date_from      date,
  p_date_to        date default null,
  p_staff_id       uuid default null,
  p_preferred_time text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  b          public.businesses := app_private.business_by_slug(p_slug);
  v_customer uuid;
  v_id       uuid;
begin
  if p_date_from < (now() at time zone b.timezone)::date or (p_date_to is not null and p_date_to < p_date_from)
     or p_date_from > (now() at time zone b.timezone)::date + 365 then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  if p_staff_id is not null then
    perform app_private.check_staff_service(b.id, p_staff_id, p_service_id);
  elsif not exists (select 1 from public.services s where s.id = p_service_id and s.business_id = b.id and s.is_active) then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  v_customer := app_private.public_customer(b.id, p_customer);

  select w.id into v_id from public.waitlist w
  where w.business_id = b.id and w.customer_id = v_customer and w.service_id = p_service_id
    and w.staff_id is not distinct from p_staff_id and w.date_from = p_date_from and w.status = 'waiting';
  if found then
    -- Same day asked again: keep one entry, with the latest end date and preferred time.
    update public.waitlist w
       set date_to = p_date_to, preferred_time = nullif(btrim(coalesce(p_preferred_time, '')), '')
     where w.id = v_id;
    return v_id;
  end if;
  if (select count(*) from public.waitlist w
      where w.business_id = b.id and w.customer_id = v_customer and w.status = 'waiting') >= 5 then
    raise exception using errcode = 'P0001', message = 'RATE_LIMITED';
  end if;
  insert into public.waitlist (business_id, customer_id, service_id, staff_id, date_from, date_to, preferred_time)
  values (b.id, v_customer, p_service_id, p_staff_id, p_date_from, p_date_to,
          nullif(btrim(coalesce(p_preferred_time, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;
