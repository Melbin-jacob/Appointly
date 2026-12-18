-- =====================================================================================================
-- Public booking page, write side (Phase 2). Visitors never write tables directly: every public write is
-- a SECURITY DEFINER function executable by `service_role` only, called from one server-only module
-- (apps/web/src/server/public-booking.ts) after it has checked Turnstile, the email verification token
-- (D-14) and the slot (packages/availability). Tokens are hashed with a server-side pepper before they
-- reach the database, so these functions only ever see hashes.
-- =====================================================================================================

-- ── Email one-time codes (D-14) ─────────────────────────────────────────────────────────────────────
create table public.email_verifications (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  email       extensions.citext not null check (char_length(email) <= 254),
  code_hash   text not null check (char_length(code_hash) = 64),
  attempts    smallint not null default 0,
  expires_at  timestamptz not null,
  consumed_at timestamptz,
  created_at  timestamptz not null default now()
);
create index email_verifications_email_idx on public.email_verifications (email, created_at desc);
alter table public.email_verifications enable row level security;
-- No policies and no grants: only the definer functions below touch this table.
revoke all on public.email_verifications from anon, authenticated;

-- POST /public/verify/start. At most 5 codes per email per business per hour; a new code replaces the
-- previous one. Returns the business name for the email body.
create or replace function public.start_email_verification(p_slug text, p_email text, p_code_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.businesses;
  v_email extensions.citext := btrim(p_email)::extensions.citext;
begin
  select * into b from public.businesses x
  where x.slug operator(extensions.=) p_slug::extensions.citext and x.is_active;
  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;
  if (select count(*) from public.email_verifications v
      where v.business_id = b.id and v.email operator(extensions.=) v_email
        and v.created_at > now() - interval '1 hour') >= 5 then
    raise exception using errcode = 'P0001', message = 'RATE_LIMITED';
  end if;
  update public.email_verifications v set consumed_at = now()
  where v.email operator(extensions.=) v_email and v.consumed_at is null;
  insert into public.email_verifications (business_id, email, code_hash, expires_at)
  values (b.id, v_email, p_code_hash, now() + interval '10 minutes');
  return jsonb_build_object('business_id', b.id, 'business_name', b.name);
end;
$$;

-- POST /public/verify/check. Checks the latest live code for the email; 5 wrong tries burn it. Returns
-- `{ok:false}` instead of raising so the attempt counter is committed.
create or replace function public.check_email_verification(p_email text, p_code_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.email_verifications;
begin
  select * into v from public.email_verifications x
  where x.email operator(extensions.=) btrim(p_email)::extensions.citext
    and x.consumed_at is null and x.expires_at > now()
  order by x.created_at desc
  limit 1
  for update;
  if not found or v.attempts >= 5 then
    return jsonb_build_object('ok', false);
  end if;
  if v.code_hash <> p_code_hash then
    update public.email_verifications x set attempts = x.attempts + 1 where x.id = v.id;
    return jsonb_build_object('ok', false);
  end if;
  update public.email_verifications x set consumed_at = now() where x.id = v.id;
  return jsonb_build_object('ok', true, 'business_id', v.business_id, 'email', v.email::text);
end;
$$;

-- ── Shared helpers ──────────────────────────────────────────────────────────────────────────────────
-- Active business by slug, or BUSINESS_NOT_FOUND.
create or replace function app_private.business_by_slug(p_slug text)
returns public.businesses
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  b public.businesses;
begin
  select * into b from public.businesses x
  where x.slug operator(extensions.=) p_slug::extensions.citext and x.is_active;
  if not found then
    raise exception using errcode = 'P0001', message = 'BUSINESS_NOT_FOUND';
  end if;
  return b;
end;
$$;

-- Find (by email) or create the business's customer record for a verified visitor. An existing record
-- keeps the owner's edits (name); a missing phone is filled in. Blocked clients are refused.
create or replace function app_private.public_customer(p_business_id uuid, p_customer jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id    uuid;
  v_name  text := nullif(btrim(coalesce(p_customer ->> 'name', '')), '');
  v_email text := nullif(btrim(coalesce(p_customer ->> 'email', '')), '');
  v_phone text := nullif(btrim(coalesce(p_customer ->> 'phone', '')), '');
begin
  if v_name is null or v_email is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  insert into public.customers (business_id, name, email, phone)
  values (p_business_id, v_name, v_email, v_phone)
  on conflict (business_id, email) where email is not null
  do update set phone = coalesce(public.customers.phone, excluded.phone)
  returning id into v_id;
  if exists (select 1 from public.blocked_clients k where k.business_id = p_business_id and k.customer_id = v_id) then
    raise exception using errcode = 'P0001', message = 'CLIENT_BLOCKED';
  end if;
  return v_id;
end;
$$;

-- ── POST /public/bookings ───────────────────────────────────────────────────────────────────────────
-- Creates a pending request addressed to one staff member (D-02 hold applies via trigger). The end is
-- computed here from the service (duration + buffer). A repeated Idempotency-Key returns the original
-- booking when the request matches, else IDEMPOTENCY_CONFLICT. Overlaps fail on the EXCLUDE constraint.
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
begin
  if not app_private.accepting_bookings(b) then
    raise exception using errcode = 'P0001', message = 'SUBSCRIPTION_INACTIVE';
  end if;

  select * into v from public.appointments a
  where a.business_id = b.id and a.idempotency_key = p_idempotency_key;
  if found then
    if v.service_id = p_service_id and v.staff_id = p_staff_id and v.starts_at = p_starts_at
       and exists (select 1 from public.customers c
                   where c.id = v.customer_id
                     and c.email operator(extensions.=) btrim(p_customer ->> 'email')::extensions.citext) then
      return jsonb_build_object('id', v.id, 'status', v.status, 'replayed', true);
    end if;
    raise exception using errcode = 'P0001', message = 'IDEMPOTENCY_CONFLICT';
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

  insert into public.appointments (id, business_id, customer_id, staff_id, service_id, starts_at, ends_at, status,
                                   source, note, manage_token_hash, idempotency_key)
  values (p_id, b.id, v_customer, p_staff_id, p_service_id, p_starts_at,
          p_starts_at + make_interval(mins => v_svc.duration_mins + v_svc.buffer_mins), 'pending', 'public',
          nullif(btrim(coalesce(p_note, '')), ''), p_manage_token_hash, p_idempotency_key)
  returning * into v;
  return jsonb_build_object('id', v.id, 'status', v.status, 'replayed', false);
end;
$$;

-- ── Manage link: view / cancel / review ─────────────────────────────────────────────────────────────
-- POST /public/bookings/:id/view. NOT_FOUND unless the token belongs to that booking.
create or replace function public.public_booking_view(p_id uuid, p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r jsonb;
begin
  select jsonb_build_object(
           'id', a.id, 'status', a.status, 'starts_at', a.starts_at, 'ends_at', a.ends_at,
           'business_name', b.name, 'business_slug', b.slug, 'timezone', b.timezone,
           'service_name', s.name, 'staff_name', st.display_name,
           'can_cancel', a.status in ('pending', 'accepted') and a.starts_at > now(),
           'can_review', a.status = 'completed'
                         and not exists (select 1 from public.reviews rv where rv.appointment_id = a.id))
    into r
  from public.appointments a
  join public.businesses b on b.id = a.business_id
  join public.services s on s.id = a.service_id
  join public.staff st on st.id = a.staff_id
  where a.id = p_id and a.manage_token_hash = p_token_hash;
  if r is null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  return r;
end;
$$;

-- POST /public/bookings/:id/cancel. Same late-cancel rule as staff cancels (DECISIONS: PRD §7.3 #6).
-- Repeating is a no-op.
create or replace function public.public_cancel_booking(p_id uuid, p_token_hash text, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  a        public.appointments;
  v_notice int;
begin
  select * into a from public.appointments x
  where x.id = p_id and x.manage_token_hash = p_token_hash
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if a.status = 'cancelled' then
    return jsonb_build_object('status', a.status, 'late_cancel', a.late_cancel, 'business_id', a.business_id,
                              'staff_id', a.staff_id, 'changed', false);
  end if;
  if a.status not in ('pending', 'accepted') or a.starts_at <= now() then
    raise exception using errcode = 'P0001', message = 'CONFLICT';
  end if;
  select p.hours_notice into v_notice from public.cancellation_policies p where p.business_id = a.business_id;
  update public.appointments t set
    status        = 'cancelled',
    cancelled_at  = now(),
    cancel_reason = nullif(btrim(coalesce(p_reason, '')), ''),
    late_cancel   = t.status = 'accepted' and t.starts_at - now() < make_interval(hours => coalesce(v_notice, 24))
  where t.id = p_id
  returning * into a;
  return jsonb_build_object('status', a.status, 'late_cancel', a.late_cancel, 'business_id', a.business_id,
                            'staff_id', a.staff_id, 'changed', true);
end;
$$;

-- POST /public/reviews. Completed bookings only, one review each (unique appointment_id → CONFLICT).
create or replace function public.public_submit_review(p_id uuid, p_token_hash text, p_rating int,
                                                       p_comment text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  a    public.appointments;
  v_id uuid;
begin
  select * into a from public.appointments x where x.id = p_id and x.manage_token_hash = p_token_hash;
  if not found then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if a.status <> 'completed' then
    raise exception using errcode = 'P0001', message = 'CONFLICT';
  end if;
  insert into public.reviews (business_id, customer_id, appointment_id, rating, comment)
  values (a.business_id, a.customer_id, a.id, p_rating, nullif(btrim(coalesce(p_comment, '')), ''))
  returning id into v_id;
  return v_id;
end;
$$;

-- ── POST /public/waitlist ───────────────────────────────────────────────────────────────────────────
-- A verified visitor asks to hear about openings. Repeating the same request returns the existing entry.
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

-- ── Grants: secret key only ────────────────────────────────────────────────────────────────────────
revoke all on function public.start_email_verification(text, text, text),
                       public.check_email_verification(text, text),
                       public.public_create_booking(uuid, text, uuid, uuid, timestamptz, jsonb, boolean, text, text, text),
                       public.public_booking_view(uuid, text),
                       public.public_cancel_booking(uuid, text, text),
                       public.public_submit_review(uuid, text, int, text),
                       public.public_join_waitlist(text, uuid, jsonb, date, date, uuid, text)
  from public, anon, authenticated;
grant execute on function public.start_email_verification(text, text, text),
                          public.check_email_verification(text, text),
                          public.public_create_booking(uuid, text, uuid, uuid, timestamptz, jsonb, boolean, text, text, text),
                          public.public_booking_view(uuid, text),
                          public.public_cancel_booking(uuid, text, text),
                          public.public_submit_review(uuid, text, int, text),
                          public.public_join_waitlist(text, uuid, jsonb, date, date, uuid, text)
  to service_role;
revoke all on function app_private.business_by_slug(text), app_private.public_customer(uuid, jsonb) from public;
