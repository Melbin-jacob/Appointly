-- =====================================================================================================
-- Appointment state machine (Phase 2).
--   * Signed-in users lose direct INSERT/UPDATE on appointments: every write goes through the functions
--     below, which enforce who may do what and which status transitions are legal.
--   * Opening hours, staff windows and time off are validated in the API with packages/availability
--     (CLAUDE.md: no availability logic in SQL). The EXCLUDE constraint stays the final guard (SLOT_TAKEN).
--   * Callers who cannot see an appointment get NOT_FOUND (same as RLS would give them).
--
--   pending  ──decide(accept)──▶ accepted ──show-up(yes)──▶ completed
--      │  └──decide(decline)──▶ declined      └──show-up(no)───▶ no_show
--      ├──cancel──▶ cancelled ◀──cancel── accepted
--      └──hold lapses (cron, D-02)──▶ expired
-- =====================================================================================================

alter table public.appointments
  add column decision_note text check (char_length(decision_note) <= 500);

revoke insert, update on public.appointments from authenticated;
drop policy appointments_insert_owner on public.appointments;
drop policy appointments_update_owner on public.appointments;

-- Locks the row and returns it if the caller is its owner or assigned staff member; else NOT_FOUND.
create or replace function app_private.lock_appointment(p_id uuid, out appt public.appointments, out is_owner boolean)
language plpgsql
security definer
set search_path = ''
as $$
begin
  select * into appt from public.appointments a where a.id = p_id for update;
  if appt.id is null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  is_owner := app_private.is_business_owner(appt.business_id);
  if not is_owner and appt.staff_id is distinct from app_private.current_staff_id(appt.business_id) then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
end;
$$;
revoke all on function app_private.lock_appointment(uuid) from public;

-- Staff member must be active and belong to the business; service must be active, offered by that
-- staff member (staff_mode 'selected') and belong to the business.
create or replace function app_private.check_staff_service(p_business_id uuid, p_staff_id uuid, p_service_id uuid)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.staff s
                 where s.id = p_staff_id and s.business_id = p_business_id and s.is_active) then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  if not exists (
    select 1 from public.services v
    where v.id = p_service_id and v.business_id = p_business_id and v.is_active
      and (v.staff_mode = 'any'
           or exists (select 1 from public.staff_services ss where ss.service_id = v.id and ss.staff_id = p_staff_id))
  ) then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
end;
$$;
revoke all on function app_private.check_staff_service(uuid, uuid, uuid) from public;

-- POST /appointments (owner). Existing customer by id, or a new one (re-used when the email is known).
create or replace function public.create_appointment(
  p_business_id uuid,
  p_staff_id    uuid,
  p_service_id  uuid,
  p_starts_at   timestamptz,
  p_ends_at     timestamptz,
  p_status      text,
  p_customer_id uuid default null,
  p_customer    jsonb default null,
  p_note        text default null
)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_customer uuid := p_customer_id;
  v_email    text := nullif(btrim(coalesce(p_customer ->> 'email', '')), '');
  v          public.appointments;
begin
  if not app_private.is_business_owner(p_business_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if p_status not in ('pending', 'accepted') or p_starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  perform app_private.check_staff_service(p_business_id, p_staff_id, p_service_id);

  if v_customer is null then
    if p_customer is null or nullif(btrim(coalesce(p_customer ->> 'name', '')), '') is null then
      raise exception using errcode = 'P0001', message = 'VALIDATION';
    end if;
    if v_email is not null then
      select c.id into v_customer from public.customers c
      where c.business_id = p_business_id and c.email operator(extensions.=) v_email::extensions.citext;
    end if;
    if v_customer is null then
      insert into public.customers (business_id, name, email, phone)
      values (p_business_id, btrim(p_customer ->> 'name'), v_email,
              nullif(btrim(coalesce(p_customer ->> 'phone', '')), ''))
      returning id into v_customer;
    end if;
  elsif not exists (select 1 from public.customers c where c.id = v_customer and c.business_id = p_business_id) then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;

  insert into public.appointments (business_id, customer_id, staff_id, service_id, starts_at, ends_at, status,
                                   source, note, decided_by, decided_at)
  values (p_business_id, v_customer, p_staff_id, p_service_id, p_starts_at, p_ends_at, p_status, 'admin',
          nullif(btrim(coalesce(p_note, '')), ''),
          case when p_status = 'accepted' then auth.uid() end,
          case when p_status = 'accepted' then now() end)
  returning * into v;
  return v;
end;
$$;
revoke all on function public.create_appointment(uuid, uuid, uuid, timestamptz, timestamptz, text, uuid, jsonb, text)
  from public, anon;
grant execute on function public.create_appointment(uuid, uuid, uuid, timestamptz, timestamptz, text, uuid, jsonb, text)
  to authenticated;

-- PATCH /appointments/:id — move / reassign / change service / note. Keys present in p_patch change:
-- starts_at + ends_at (together), staff_id, service_id, note. Owner: pending or accepted. Assigned staff:
-- their own pending requests only, and never to someone else.
create or replace function public.reschedule_appointment(p_id uuid, p_patch jsonb)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  l       record := app_private.lock_appointment(p_id);
  a       public.appointments := l.appt;
  r       public.appointments := jsonb_populate_record(null::public.appointments, p_patch);
  v_moved boolean := p_patch ? 'starts_at';
  v       public.appointments;
begin
  if a.status not in ('pending', 'accepted') then
    raise exception using errcode = 'P0001', message = 'CONFLICT';
  end if;
  if not l.is_owner and (a.status <> 'pending' or (p_patch ? 'staff_id' and r.staff_id <> a.staff_id)) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if v_moved <> (p_patch ? 'ends_at') or (v_moved and (r.starts_at is null or r.starts_at <= now())) then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  if p_patch ? 'staff_id' or p_patch ? 'service_id' then
    perform app_private.check_staff_service(a.business_id, coalesce(r.staff_id, a.staff_id),
                                            coalesce(r.service_id, a.service_id));
  end if;

  update public.appointments t set
    starts_at  = case when v_moved then r.starts_at else t.starts_at end,
    ends_at    = case when v_moved then r.ends_at else t.ends_at end,
    staff_id   = case when p_patch ? 'staff_id' then r.staff_id else t.staff_id end,
    service_id = case when p_patch ? 'service_id' then r.service_id else t.service_id end,
    note       = case when p_patch ? 'note' then nullif(btrim(coalesce(r.note, '')), '') else t.note end,
    -- D-02: a hold never outlives the start time.
    hold_expires_at = case when t.status = 'pending' and v_moved
                           then least(t.created_at + interval '24 hours', r.starts_at) else t.hold_expires_at end,
    -- A moved accepted booking needs a fresh show-up prompt / reminder.
    reminder_sent      = case when v_moved then false else t.reminder_sent end,
    showup_prompted_at = case when v_moved then null else t.showup_prompted_at end
  where t.id = p_id
  returning * into v;
  return v;
end;
$$;
revoke all on function public.reschedule_appointment(uuid, jsonb) from public, anon;
grant execute on function public.reschedule_appointment(uuid, jsonb) to authenticated;

-- POST /appointments/:id/decision — assigned staff, or the owner ("Decide myself", D-08). Repeating the
-- same decision is a no-op; changing it is a CONFLICT. Lapsed holds cannot be accepted.
create or replace function public.decide_appointment(p_id uuid, p_accepted boolean, p_note text default null)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  a        public.appointments := (app_private.lock_appointment(p_id)).appt;
  v_target text := 'declined';
  v        public.appointments;
begin
  if p_accepted then
    v_target := 'accepted';
  end if;
  if a.status = v_target and a.decided_at is not null then
    return a;
  end if;
  if a.status <> 'pending' then
    raise exception using errcode = 'P0001', message = 'CONFLICT';
  end if;
  if a.hold_expires_at <= now() then
    raise exception using errcode = 'P0001', message = 'CONFLICT';
  end if;
  update public.appointments t set
    status        = v_target,
    decided_by    = auth.uid(),
    decided_at    = now(),
    decision_note = nullif(btrim(coalesce(p_note, '')), '')
  where t.id = p_id
  returning * into v;
  return v;
end;
$$;
revoke all on function public.decide_appointment(uuid, boolean, text) from public, anon;
grant execute on function public.decide_appointment(uuid, boolean, text) to authenticated;

-- POST /appointments/:id/cancel — owner or assigned staff, for pending/accepted bookings that have not
-- started. Late cancel defaults to "inside the policy's hours_notice" (DECISIONS: PRD §7.3 #6); the caller
-- may override it (e.g. the shop cancelled, so the client is not penalised). Repeating is a no-op.
create or replace function public.cancel_appointment(p_id uuid, p_reason text default null,
                                                     p_late_cancel boolean default null)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  a        public.appointments := (app_private.lock_appointment(p_id)).appt;
  v_notice int;
  v        public.appointments;
begin
  if a.status = 'cancelled' then
    return a;
  end if;
  if a.status not in ('pending', 'accepted') or a.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'CONFLICT';
  end if;
  select p.hours_notice into v_notice from public.cancellation_policies p where p.business_id = a.business_id;
  update public.appointments t set
    status        = 'cancelled',
    cancelled_at  = now(),
    cancel_reason = nullif(btrim(coalesce(p_reason, '')), ''),
    late_cancel   = coalesce(p_late_cancel,
                             t.status = 'accepted' and t.starts_at - now() < make_interval(hours => coalesce(v_notice, 24)))
  where t.id = p_id
  returning * into v;
  return v;
end;
$$;
revoke all on function public.cancel_appointment(uuid, text, boolean) from public, anon;
grant execute on function public.cancel_appointment(uuid, text, boolean) to authenticated;

-- POST /appointments/:id/show-up — from start + 5 min. Assigned staff answer once (repeat = no-op);
-- the owner may also correct an answer. Reliability counters follow via the appointments_reliability trigger.
create or replace function public.record_show_up(p_id uuid, p_showed boolean)
returns public.appointments
language plpgsql
security definer
set search_path = ''
as $$
declare
  l        record := app_private.lock_appointment(p_id);
  a        public.appointments := l.appt;
  v_target text := 'no_show';
  v        public.appointments;
begin
  if p_showed then
    v_target := 'completed';
  end if;
  if a.status = v_target then
    return a;
  end if;
  if not (a.status = 'accepted' or (l.is_owner and a.status in ('completed', 'no_show'))) then
    raise exception using errcode = 'P0001', message = 'CONFLICT';
  end if;
  if now() < a.starts_at + interval '5 minutes' then
    raise exception using errcode = 'P0001', message = 'CONFLICT';
  end if;
  update public.appointments t set status = v_target, show_up_by = auth.uid(), show_up_at = now()
  where t.id = p_id
  returning * into v;
  return v;
end;
$$;
revoke all on function public.record_show_up(uuid, boolean) from public, anon;
grant execute on function public.record_show_up(uuid, boolean) to authenticated;
