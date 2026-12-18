-- =====================================================================================================
-- Business configuration writes that touch more than one row/table go through RPCs so they are atomic
-- (CLAUDE.md "Auth/authz"). Both run as the CALLER (security invoker): RLS stays the boundary, and the
-- explicit owner check turns "RLS silently matched 0 rows" into a clear FORBIDDEN.
-- Payloads are jsonb in DB column names (snake_case), produced by packages/db mappers.
-- =====================================================================================================

-- PUT /business/hours: slot length + all seven weekdays in one transaction.
create or replace function public.set_business_hours(p_business_id uuid, p_slot_minutes integer, p_weekdays jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not app_private.is_business_owner(p_business_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if jsonb_typeof(p_weekdays) is distinct from 'array'
     or jsonb_array_length(p_weekdays) <> 7
     or (select count(distinct (e ->> 'weekday')::int) from jsonb_array_elements(p_weekdays) e
         where (e ->> 'weekday')::int between 0 and 6) <> 7 then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = 'one entry per weekday';
  end if;

  update public.businesses set slot_minutes = p_slot_minutes where id = p_business_id;

  insert into public.business_hours (business_id, weekday, is_open, open_min, close_min)
  select p_business_id, r.weekday, r.is_open, r.open_min, r.close_min
  from jsonb_to_recordset(p_weekdays) as r(weekday smallint, is_open boolean, open_min smallint, close_min smallint)
  on conflict (business_id, weekday) do update
    set is_open = excluded.is_open, open_min = excluded.open_min, close_min = excluded.close_min;
end;
$$;
revoke all on function public.set_business_hours(uuid, integer, jsonb) from public, anon;
grant execute on function public.set_business_hours(uuid, integer, jsonb) to authenticated;

-- POST /services and PATCH /services/:id: the service row and (optionally) who performs it.
--   p_service_id omitted/null → insert; otherwise patch only the keys present in p_service.
--   p_staff_ids  omitted/null → leave staff_services alone; otherwise make it exactly this set.
create or replace function public.save_service(p_business_id uuid, p_service jsonb,
                                               p_service_id uuid default null, p_staff_ids uuid[] default null)
returns public.services
language plpgsql
security invoker
set search_path = ''
as $$
declare
  r public.services := jsonb_populate_record(null::public.services, p_service);
  v public.services;
begin
  if not app_private.is_business_owner(p_business_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;

  if p_service_id is null then
    insert into public.services (business_id, name, description, duration_mins, buffer_mins, price, currency,
                                 category, icon, staff_mode, is_active, display_order)
    values (p_business_id, r.name, r.description, coalesce(r.duration_mins, 30), coalesce(r.buffer_mins, 0),
            r.price,
            coalesce(r.currency, (select b.currency from public.businesses b where b.id = p_business_id)),
            r.category, r.icon, coalesce(r.staff_mode, 'any'), coalesce(r.is_active, true),
            coalesce(r.display_order, 0))
    returning * into v;
  else
    update public.services s set
      name          = case when p_service ? 'name'          then r.name          else s.name end,
      description   = case when p_service ? 'description'   then r.description   else s.description end,
      duration_mins = case when p_service ? 'duration_mins' then r.duration_mins else s.duration_mins end,
      buffer_mins   = case when p_service ? 'buffer_mins'   then r.buffer_mins   else s.buffer_mins end,
      price         = case when p_service ? 'price'         then r.price         else s.price end,
      currency      = case when p_service ? 'currency'      then r.currency      else s.currency end,
      category      = case when p_service ? 'category'      then r.category      else s.category end,
      icon          = case when p_service ? 'icon'          then r.icon          else s.icon end,
      staff_mode    = case when p_service ? 'staff_mode'    then r.staff_mode    else s.staff_mode end,
      is_active     = case when p_service ? 'is_active'     then r.is_active     else s.is_active end,
      display_order = case when p_service ? 'display_order' then r.display_order else s.display_order end
    where s.id = p_service_id and s.business_id = p_business_id
    returning * into v;
    if not found then
      raise exception using errcode = 'P0001', message = 'NOT_FOUND';
    end if;
  end if;

  if p_staff_ids is not null then
    delete from public.staff_services ss where ss.service_id = v.id and ss.staff_id <> all (p_staff_ids);
    -- Composite FK (staff_id, business_id) rejects staff from another business (23503 → VALIDATION).
    insert into public.staff_services (business_id, staff_id, service_id)
    select p_business_id, x, v.id from unnest(p_staff_ids) as x
    on conflict do nothing;
  end if;

  if v.staff_mode = 'selected'
     and not exists (select 1 from public.staff_services ss where ss.service_id = v.id) then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = 'selected service needs staff';
  end if;

  return v;
end;
$$;
revoke all on function public.save_service(uuid, jsonb, uuid, uuid[]) from public, anon;
grant execute on function public.save_service(uuid, jsonb, uuid, uuid[]) to authenticated;

-- Special-day cap: editing an existing day (upsert) must not count itself.
create or replace function app_private.special_days_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.special_days
      where business_id = new.business_id and day <> new.day) >= 60 then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = 'max 60 special days';
  end if;
  return new;
end;
$$;
