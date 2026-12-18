-- =====================================================================================================
-- Booking writes under concurrency (Phase 2 concurrency test).
--  1. Writers that claim time on the same staff member's schedule are serialised with a transaction-scoped
--     advisory lock (trigger below). Without it, two overlapping writes can each wait on the other's
--     uncommitted row in the EXCLUDE check and one dies with a deadlock (40P01 → 500) instead of 23P01
--     (SLOT_TAKEN). With it, the second writer waits, then fails the EXCLUDE check cleanly.
--  2. Parallel retries that share an Idempotency-Key used to be told SLOT_TAKEN for their own booking: the
--     public insert now catches the violation, looks the key up again (the winner has committed by then)
--     and replays it when the request matches.
-- =====================================================================================================

-- Runs before the row reaches the EXCLUDE index. Only rows that newly claim time take the lock: inserts in a
-- blocking status, and updates that move the range, change staff or turn a row back into a blocking status.
create or replace function app_private.appointments_lock_schedule()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status in ('pending', 'accepted', 'completed')
     and (tg_op = 'INSERT'
          or new.staff_id <> old.staff_id or new.starts_at <> old.starts_at or new.ends_at <> old.ends_at
          or old.status not in ('pending', 'accepted', 'completed')) then
    perform pg_advisory_xact_lock(hashtextextended('staff-schedule:' || new.staff_id::text, 0));
  end if;
  return new;
end;
$$;
revoke all on function app_private.appointments_lock_schedule() from public;
create trigger appointments_lock_schedule before insert or update of staff_id, starts_at, ends_at, status
  on public.appointments
  for each row execute function app_private.appointments_lock_schedule();

-- The booking already stored under this key: its replay payload when the request matches, IDEMPOTENCY_CONFLICT
-- when the key was used for something else, null when the key is new.
create or replace function app_private.booking_replay(p_business_id uuid, p_key text, p_service_id uuid,
                                                      p_staff_id uuid, p_starts_at timestamptz, p_email text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.appointments;
begin
  select * into v from public.appointments a
  where a.business_id = p_business_id and a.idempotency_key = p_key;
  if not found then
    return null;
  end if;
  if v.service_id = p_service_id and v.staff_id = p_staff_id and v.starts_at = p_starts_at
     and exists (select 1 from public.customers c
                 where c.id = v.customer_id
                   and c.email operator(extensions.=) btrim(p_email)::extensions.citext) then
    return jsonb_build_object('id', v.id, 'status', v.status, 'replayed', true);
  end if;
  raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT';
end;
$$;
revoke all on function app_private.booking_replay(uuid, text, uuid, uuid, timestamptz, text) from public;

create or replace function public.public_create_booking(
  p_id                uuid,
  p_slug              text,
  p_service_id        uuid,
  p_staff_id          uuid,
  p_starts_at         timestamptz,
  p_customer          jsonb,
  p_sms_consent       boolean,
  p_manage_token_hash text,
  p_idempotency_key   text,
  p_note              text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  b          public.businesses := app_private.business_by_slug(p_slug);
  v_svc      public.services;
  v_customer uuid;
  v          public.appointments;
  v_replay   jsonb;
begin
  if not app_private.accepting_bookings(b) then
    raise exception using errcode = 'P0001', message = 'SUBSCRIPTION_INACTIVE';
  end if;

  v_replay := app_private.booking_replay(b.id, p_idempotency_key, p_service_id, p_staff_id, p_starts_at,
                                        p_customer ->> 'email');
  if v_replay is not null then
    return v_replay;
  end if;

  if p_starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  perform app_private.check_staff_service(b.id, p_staff_id, p_service_id);
  select * into v_svc from public.services s where s.id = p_service_id;

  v_customer := app_private.public_customer(b.id, p_customer);
  update public.customers c set
    email_consent_at = coalesce(c.email_consent_at, now()),
    sms_consent_at   = case when p_sms_consent then coalesce(c.sms_consent_at, now()) else c.sms_consent_at end
  where c.id = v_customer;

  begin
    insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status,
                                     source, note, manage_token_hash, idempotency_key)
    values (p_id, b.id, v_customer, p_staff_id, p_service_id, p_starts_at,
            p_starts_at + make_interval(mins => v_svc.duration_mins + v_svc.buffer_mins), 'pending', 'public',
            nullif(btrim(coalesce(p_note, '')), ''), p_manage_token_hash, p_idempotency_key)
    returning * into v;
  exception when exclusion_violation or unique_violation then
    -- A concurrent request with the same key committed first (we waited on its row): replay it. Any other
    -- clash is a genuinely taken slot (23P01 → SLOT_TAKEN) or a key reused for a different request.
    v_replay := app_private.booking_replay(b.id, p_idempotency_key, p_service_id, p_staff_id, p_starts_at,
                                          p_customer ->> 'email');
    if v_replay is not null then
      return v_replay;
    end if;
    raise;
  end;
  return jsonb_build_object('id', v.id, 'status', v.status, 'replayed', false);
end;
$$;
