-- =====================================================================================================
-- Appointly — baseline schema (D-04). Replaces legacy migrations 001–005 (reference only, legacy/).
-- Fixes PRD §4.1 issues, folds in PRD §4.3, and applies D-01 (multi-business membership) and
-- D-02 (pending requests hold the slot).
--
-- Conventions
--   * Everything app-facing lives in `public`; RLS is ON for every table (CLAUDE.md "DO NOT").
--   * Helpers used by policies live in `app_private` (not exposed through the Data API).
--   * Weekday: 0 = Monday … 6 = Sunday. Times of day: minutes after midnight in the business time zone.
--   * Tenant consistency: child rows carry business_id and composite FKs so a row can never point at
--     another tenant's staff/service/customer.
--   * Grants are explicit (config: auto_expose_new_tables = false). `anon` gets nothing here; public
--     booking reads/writes arrive in Phase 2 as SECURITY DEFINER RPCs with narrow grants.
-- =====================================================================================================

create extension if not exists btree_gist with schema extensions;
create extension if not exists citext with schema extensions;
create extension if not exists pgcrypto with schema extensions;

create schema if not exists app_private;
revoke all on schema app_private from public;
grant usage on schema app_private to authenticated, service_role;

-- ── Generic helpers ────────────────────────────────────────────────────────────────────────────────
create or replace function app_private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Trial length (D-12). Single place; Stripe work in Phase 5 reads the same value from env for checkout.
create or replace function app_private.trial_days()
returns integer
language sql
immutable
set search_path = ''
as $$ select 14 $$;

-- ── businesses ─────────────────────────────────────────────────────────────────────────────────────
create table public.businesses (
  id                  uuid primary key default gen_random_uuid(),
  owner_id            uuid not null references auth.users (id) on delete restrict,
  name                text not null check (char_length(name) between 2 and 80),
  slug                extensions.citext not null unique
                        check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 40),
  address             text not null check (char_length(address) between 3 and 200),
  phone               text check (char_length(phone) <= 32),
  email               extensions.citext check (char_length(email) <= 254),
  logo_url            text,
  description         text check (char_length(description) <= 2000),
  google_maps_link    text check (char_length(google_maps_link) <= 500),
  show_pricing_tab    boolean not null default false,
  pricing_info        text check (char_length(pricing_info) <= 4000),
  timezone            text not null default 'America/Toronto' check (char_length(timezone) <= 64),
  slot_minutes        smallint not null default 30 check (slot_minutes in (15, 30, 45, 60)),
  currency            text not null default 'CAD' check (currency ~ '^[A-Z]{3}$'),
  avg_rating          numeric(2, 1) not null default 0,
  total_reviews       integer not null default 0,
  is_active           boolean not null default true,
  stripe_customer_id  text unique,
  subscription_status text not null default 'trialing'
                        check (subscription_status in ('trialing', 'active', 'past_due', 'canceled', 'restricted')),
  trial_ends_at       timestamptz not null default (now() + interval '14 days'),
  sms_enabled         boolean not null default false,
  sms_enabled_at      timestamptz,
  sms_enabled_by      uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
comment on column public.businesses.slug is 'Username and public booking slug: /book/<slug>.';
create index businesses_owner_idx on public.businesses (owner_id);
create trigger businesses_updated_at before update on public.businesses
  for each row execute function app_private.set_updated_at();

-- ── staff ──────────────────────────────────────────────────────────────────────────────────────────
create table public.staff (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  user_id          uuid references auth.users (id) on delete set null,
  display_name     text not null check (char_length(display_name) between 1 and 60),
  role_title       text check (char_length(role_title) <= 60),
  bio              text check (char_length(bio) <= 1000),
  photo_url        text,
  email            extensions.citext check (char_length(email) <= 254),
  phone            text check (char_length(phone) <= 32),
  color            text check (color ~ '^#[0-9a-fA-F]{6}$'),
  permission_level smallint not null default 1 check (permission_level between 1 and 5),
  is_active        boolean not null default true,
  joined_at        timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, business_id),
  unique (business_id, user_id) -- D-01: one staff row per person per business (user may join many businesses)
);
create index staff_business_active_idx on public.staff (business_id) where is_active;
create index staff_user_idx on public.staff (user_id) where user_id is not null;
create trigger staff_updated_at before update on public.staff
  for each row execute function app_private.set_updated_at();

-- ── Membership helpers (SECURITY DEFINER to avoid policy recursion; read-only, keyed on auth.uid()) ─
create or replace function app_private.is_business_owner(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.businesses b
    where b.id = p_business_id and b.owner_id = (select auth.uid())
  );
$$;

create or replace function app_private.current_staff_id(p_business_id uuid)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select s.id from public.staff s
  where s.business_id = p_business_id and s.user_id = (select auth.uid()) and s.is_active
  limit 1;
$$;

create or replace function app_private.is_business_member(p_business_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select app_private.is_business_owner(p_business_id)
      or app_private.current_staff_id(p_business_id) is not null;
$$;

revoke all on function app_private.is_business_owner(uuid), app_private.current_staff_id(uuid),
  app_private.is_business_member(uuid) from public;
grant execute on function app_private.is_business_owner(uuid), app_private.current_staff_id(uuid),
  app_private.is_business_member(uuid) to authenticated, service_role;

-- ── Hours ──────────────────────────────────────────────────────────────────────────────────────────
create table public.business_hours (
  business_id uuid not null references public.businesses (id) on delete cascade,
  weekday     smallint not null check (weekday between 0 and 6),
  is_open     boolean not null,
  open_min    smallint not null default 540,
  close_min   smallint not null default 1080,
  primary key (business_id, weekday),
  check (open_min >= 0 and close_min <= 1440 and open_min < close_min)
);

create table public.special_days (
  business_id uuid not null references public.businesses (id) on delete cascade,
  day         date not null,
  is_closed   boolean not null default true,
  open_min    smallint,
  close_min   smallint,
  note        text check (char_length(note) <= 120),
  primary key (business_id, day),
  check (is_closed or (open_min is not null and close_min is not null
                       and open_min >= 0 and close_min <= 1440 and open_min < close_min))
);

create or replace function app_private.special_days_cap()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.special_days where business_id = new.business_id) >= 60 then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = 'max 60 special days';
  end if;
  return new;
end;
$$;
create trigger special_days_cap before insert on public.special_days
  for each row execute function app_private.special_days_cap();

create table public.staff_hours (
  business_id uuid not null,
  staff_id    uuid not null,
  weekday     smallint not null check (weekday between 0 and 6),
  is_working  boolean not null,
  start_min   smallint not null default 540,
  end_min     smallint not null default 1080,
  primary key (staff_id, weekday),
  foreign key (staff_id, business_id) references public.staff (id, business_id) on delete cascade,
  check (start_min >= 0 and end_min <= 1440 and start_min < end_min)
);

create table public.staff_time_off (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null,
  staff_id    uuid not null,
  from_day    date not null,
  to_day      date not null,
  reason      text check (char_length(reason) <= 200),
  created_at  timestamptz not null default now(),
  foreign key (staff_id, business_id) references public.staff (id, business_id) on delete cascade,
  check (to_day >= from_day)
);
create index staff_time_off_staff_idx on public.staff_time_off (staff_id, from_day);

-- ── Services ───────────────────────────────────────────────────────────────────────────────────────
create table public.services (
  id            uuid primary key default gen_random_uuid(),
  business_id   uuid not null references public.businesses (id) on delete cascade,
  name          text not null check (char_length(name) between 1 and 80),
  description   text check (char_length(description) <= 1000),
  duration_mins integer not null default 30 check (duration_mins between 5 and 600),
  buffer_mins   integer not null default 0 check (buffer_mins between 0 and 120),
  price         numeric(10, 2) check (price >= 0),
  currency      text not null default 'CAD' check (currency ~ '^[A-Z]{3}$'),
  category      text check (char_length(category) <= 60),
  icon          text check (char_length(icon) <= 16),
  staff_mode    text not null default 'any' check (staff_mode in ('any', 'selected')),
  is_active     boolean not null default true,
  display_order integer not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (id, business_id)
);
create index services_business_active_idx on public.services (business_id, display_order) where is_active;
create trigger services_updated_at before update on public.services
  for each row execute function app_private.set_updated_at();

create table public.staff_services (
  business_id uuid not null,
  staff_id    uuid not null,
  service_id  uuid not null,
  primary key (staff_id, service_id),
  foreign key (staff_id, business_id) references public.staff (id, business_id) on delete cascade,
  foreign key (service_id, business_id) references public.services (id, business_id) on delete cascade
);
create index staff_services_service_idx on public.staff_services (service_id);

-- ── Invites (token stored hashed: HMAC-SHA256 with INVITE_TOKEN_PEPPER, computed server-side) ──────
create table public.staff_invites (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  token_hash  text not null unique check (char_length(token_hash) = 64),
  name        text not null check (char_length(name) between 1 and 60),
  email       extensions.citext not null check (char_length(email) <= 254),
  role_title  text check (char_length(role_title) <= 60),
  status      text not null default 'pending' check (status in ('pending', 'accepted', 'revoked', 'expired')),
  expires_at  timestamptz not null default (now() + interval '14 days'),
  accepted_by uuid references auth.users (id) on delete set null,
  accepted_at timestamptz,
  created_by  uuid references auth.users (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index staff_invites_business_idx on public.staff_invites (business_id, status);
create index staff_invites_expiry_idx on public.staff_invites (expires_at) where status = 'pending';

-- ── Customers (per business — PRD §4.1 issue 1) ───────────────────────────────────────────────────
create table public.customers (
  id               uuid primary key default gen_random_uuid(),
  business_id      uuid not null references public.businesses (id) on delete cascade,
  name             text not null check (char_length(name) between 1 and 100),
  email            extensions.citext check (char_length(email) <= 254),
  phone            text check (char_length(phone) <= 32),
  email_consent_at timestamptz,
  sms_consent_at   timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  unique (id, business_id)
);
create unique index customers_business_email_uq on public.customers (business_id, email) where email is not null;
create index customers_business_name_idx on public.customers (business_id, name);
create trigger customers_updated_at before update on public.customers
  for each row execute function app_private.set_updated_at();

-- ── Appointments (time ranges + exclusion constraint; replaces time_slots) ─────────────────────────
create table public.appointments (
  id                 uuid primary key default gen_random_uuid(),
  business_id        uuid not null references public.businesses (id) on delete cascade,
  customer_id        uuid not null,
  staff_id           uuid not null,
  service_id         uuid not null,
  starts_at          timestamptz not null,
  ends_at            timestamptz not null,
  status             text not null default 'pending'
                       check (status in ('pending', 'accepted', 'declined', 'cancelled', 'expired', 'completed', 'no_show')),
  source             text not null default 'public' check (source in ('public', 'admin', 'staff')),
  note               text check (char_length(note) <= 1000),
  owner_note         text check (char_length(owner_note) <= 1000),
  hold_expires_at    timestamptz,
  escalated_at       timestamptz,
  decided_by         uuid references auth.users (id) on delete set null,
  decided_at         timestamptz,
  show_up_by         uuid references auth.users (id) on delete set null,
  show_up_at         timestamptz,
  showup_prompted_at timestamptz,
  reminder_sent      boolean not null default false,
  cancelled_at       timestamptz,
  cancel_reason      text check (char_length(cancel_reason) <= 500),
  late_cancel        boolean not null default false,
  manage_token_hash  text unique check (char_length(manage_token_hash) = 64),
  idempotency_key    text check (char_length(idempotency_key) <= 100),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  foreign key (customer_id, business_id) references public.customers (id, business_id) on delete restrict,
  foreign key (staff_id, business_id) references public.staff (id, business_id) on delete restrict,
  foreign key (service_id, business_id) references public.services (id, business_id) on delete restrict,
  check (ends_at > starts_at),
  check (ends_at - starts_at <= interval '12 hours'),
  -- D-02: first come, first served — pending requests hold the slot too.
  constraint no_double_booking exclude using gist (
    staff_id with =,
    tstzrange(starts_at, ends_at, '[)') with &&
  ) where (status in ('pending', 'accepted', 'completed'))
);
create index appointments_business_start_idx on public.appointments (business_id, starts_at);
create index appointments_staff_start_idx on public.appointments (staff_id, starts_at);
create index appointments_customer_idx on public.appointments (customer_id);
create index appointments_reminder_idx on public.appointments (starts_at)
  where status = 'accepted' and not reminder_sent;
create index appointments_hold_idx on public.appointments (hold_expires_at) where status = 'pending';
create index appointments_showup_idx on public.appointments (starts_at)
  where status = 'accepted' and showup_prompted_at is null;
create unique index appointments_idempotency_uq on public.appointments (business_id, idempotency_key)
  where idempotency_key is not null;
create trigger appointments_updated_at before update on public.appointments
  for each row execute function app_private.set_updated_at();

-- D-02 hold: pending rows expire at min(created + 24 h, start).
create or replace function app_private.appointments_set_hold()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status = 'pending' and new.hold_expires_at is null then
    new.hold_expires_at := least(now() + interval '24 hours', new.starts_at);
  elsif new.status <> 'pending' then
    new.hold_expires_at := null;
  end if;
  return new;
end;
$$;
create trigger appointments_set_hold before insert or update of status on public.appointments
  for each row execute function app_private.appointments_set_hold();

-- ── Client records ─────────────────────────────────────────────────────────────────────────────────
create table public.client_reliability (
  business_id  uuid not null,
  customer_id  uuid not null,
  total        integer not null default 0,
  no_shows     integer not null default 0,
  late_cancels integer not null default 0,
  last_visit   timestamptz,
  note         text check (char_length(note) <= 500),
  primary key (business_id, customer_id),
  foreign key (customer_id, business_id) references public.customers (id, business_id) on delete cascade
);

create table public.client_notes (
  id                  uuid primary key default gen_random_uuid(),
  business_id         uuid not null,
  customer_id         uuid not null,
  note                text not null check (char_length(note) between 1 and 2000),
  created_by          uuid references auth.users (id) on delete set null,
  created_at          timestamptz not null default now(),
  foreign key (customer_id, business_id) references public.customers (id, business_id) on delete cascade
);
create index client_notes_customer_idx on public.client_notes (customer_id, created_at desc);

create table public.client_tags (
  business_id uuid not null,
  customer_id uuid not null,
  tag         text not null check (char_length(tag) between 1 and 40),
  primary key (business_id, customer_id, tag),
  foreign key (customer_id, business_id) references public.customers (id, business_id) on delete cascade
);

create table public.blocked_clients (
  business_id uuid not null,
  customer_id uuid not null,
  reason      text check (char_length(reason) <= 500),
  blocked_by  uuid references auth.users (id) on delete set null,
  blocked_at  timestamptz not null default now(),
  primary key (business_id, customer_id),
  foreign key (customer_id, business_id) references public.customers (id, business_id) on delete cascade
);

create table public.reviews (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  customer_id    uuid not null,
  appointment_id uuid not null unique references public.appointments (id) on delete cascade,
  rating         smallint not null check (rating between 1 and 5),
  comment        text check (char_length(comment) <= 2000),
  created_at     timestamptz not null default now(),
  foreign key (customer_id, business_id) references public.customers (id, business_id) on delete cascade
);
create index reviews_business_idx on public.reviews (business_id, created_at desc);

create table public.waitlist (
  id             uuid primary key default gen_random_uuid(),
  business_id    uuid not null references public.businesses (id) on delete cascade,
  customer_id    uuid not null,
  service_id     uuid,
  staff_id       uuid,
  date_from      date not null,
  date_to        date,
  preferred_time text check (char_length(preferred_time) <= 40),
  note           text check (char_length(note) <= 500),
  status         text not null default 'waiting' check (status in ('waiting', 'notified', 'booked', 'expired')),
  created_at     timestamptz not null default now(),
  foreign key (customer_id, business_id) references public.customers (id, business_id) on delete cascade,
  foreign key (service_id, business_id) references public.services (id, business_id) on delete cascade,
  foreign key (staff_id, business_id) references public.staff (id, business_id) on delete cascade,
  check (date_to is null or date_to >= date_from)
);
create index waitlist_business_idx on public.waitlist (business_id, status, date_from);

-- ── Policy, billing, notifications ─────────────────────────────────────────────────────────────────
create table public.cancellation_policies (
  business_id      uuid primary key references public.businesses (id) on delete cascade,
  hours_notice     integer not null default 24 check (hours_notice between 0 and 336),
  fee_type         text not null default 'none' check (fee_type in ('none', 'fixed', 'percentage')),
  fee_amount       numeric(10, 2) check (fee_amount >= 0),
  deposit_required boolean not null default false,
  deposit_amount   numeric(10, 2) check (deposit_amount >= 0),
  deposit_type     text not null default 'fixed' check (deposit_type in ('fixed', 'percentage')),
  policy_text      text check (char_length(policy_text) <= 4000),
  updated_at       timestamptz not null default now()
);
create trigger cancellation_policies_updated_at before update on public.cancellation_policies
  for each row execute function app_private.set_updated_at();

create table public.subscriptions (
  id                     uuid primary key default gen_random_uuid(),
  business_id            uuid not null references public.businesses (id) on delete cascade,
  stripe_subscription_id text unique,
  status                 text not null check (status in ('trialing', 'active', 'past_due', 'canceled', 'incomplete', 'unpaid')),
  staff_seats            integer not null default 0 check (staff_seats >= 0),
  current_period_start   timestamptz,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);
create index subscriptions_business_idx on public.subscriptions (business_id);
create trigger subscriptions_updated_at before update on public.subscriptions
  for each row execute function app_private.set_updated_at();

create table public.stripe_events (
  id           text primary key,
  type         text not null,
  received_at  timestamptz not null default now(),
  processed_at timestamptz
);

create table public.notifications (
  id                uuid primary key default gen_random_uuid(),
  business_id       uuid not null references public.businesses (id) on delete cascade,
  recipient_user_id uuid not null references auth.users (id) on delete cascade,
  appointment_id    uuid references public.appointments (id) on delete set null,
  kind              text not null check (char_length(kind) <= 40),
  title             text not null check (char_length(title) <= 200),
  body              text not null check (char_length(body) <= 2000),
  is_read           boolean not null default false,
  created_at        timestamptz not null default now()
);
create index notifications_recipient_idx on public.notifications (recipient_user_id, is_read, created_at desc);

create table public.push_tokens (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references auth.users (id) on delete cascade,
  expo_token   text not null unique check (char_length(expo_token) <= 200),
  platform     text not null check (platform in ('ios', 'android')),
  created_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index push_tokens_user_idx on public.push_tokens (user_id);

create table public.sms_audit (
  id          uuid primary key default gen_random_uuid(),
  business_id uuid not null references public.businesses (id) on delete cascade,
  enabled     boolean not null,
  note        text check (char_length(note) <= 500),
  changed_by  uuid references auth.users (id) on delete set null,
  changed_at  timestamptz not null default now()
);
create index sms_audit_business_idx on public.sms_audit (business_id, changed_at desc);

-- =====================================================================================================
-- Row-level security
-- =====================================================================================================
alter table public.businesses            enable row level security;
alter table public.staff                 enable row level security;
alter table public.business_hours        enable row level security;
alter table public.special_days          enable row level security;
alter table public.staff_hours           enable row level security;
alter table public.staff_time_off        enable row level security;
alter table public.services              enable row level security;
alter table public.staff_services        enable row level security;
alter table public.staff_invites         enable row level security;
alter table public.customers             enable row level security;
alter table public.appointments          enable row level security;
alter table public.client_reliability    enable row level security;
alter table public.client_notes          enable row level security;
alter table public.client_tags           enable row level security;
alter table public.blocked_clients       enable row level security;
alter table public.reviews               enable row level security;
alter table public.waitlist              enable row level security;
alter table public.cancellation_policies enable row level security;
alter table public.subscriptions         enable row level security;
alter table public.stripe_events         enable row level security;
alter table public.notifications         enable row level security;
alter table public.push_tokens           enable row level security;
alter table public.sms_audit             enable row level security;

-- Defence in depth: nobody but the roles granted below can touch these tables.
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;

-- businesses: members read; owner edits profile columns only (billing/SMS/ownership are server-managed).
grant select on public.businesses to authenticated;
grant update (name, address, phone, email, logo_url, description, google_maps_link, show_pricing_tab,
              pricing_info, timezone, slot_minutes) on public.businesses to authenticated;
create policy businesses_select_member on public.businesses for select to authenticated
  using (app_private.is_business_member(id));
create policy businesses_update_owner on public.businesses for update to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

-- staff: members read; owner adds/edits; a staff member edits their own profile columns.
-- user_id / permission_level / is_active are changed only by server RPCs (invite accept, remove access).
grant select on public.staff to authenticated;
grant insert (business_id, display_name, role_title, bio, photo_url, email, phone, color)
  on public.staff to authenticated;
grant update (display_name, role_title, bio, photo_url, email, phone, color) on public.staff to authenticated;
create policy staff_select_member on public.staff for select to authenticated
  using (app_private.is_business_member(business_id));
create policy staff_insert_owner on public.staff for insert to authenticated
  with check (app_private.is_business_owner(business_id));
create policy staff_update_owner_or_self on public.staff for update to authenticated
  using (app_private.is_business_owner(business_id) or user_id = (select auth.uid()))
  with check (app_private.is_business_owner(business_id) or user_id = (select auth.uid()));

-- business_hours / special_days / services / cancellation_policies: members read, owner writes.
grant select, insert, update, delete on public.business_hours, public.special_days, public.services
  to authenticated;
grant select, insert, update on public.cancellation_policies to authenticated;

create policy business_hours_select on public.business_hours for select to authenticated
  using (app_private.is_business_member(business_id));
create policy business_hours_write on public.business_hours for all to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));

create policy special_days_select on public.special_days for select to authenticated
  using (app_private.is_business_member(business_id));
create policy special_days_write on public.special_days for all to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));

create policy services_select on public.services for select to authenticated
  using (app_private.is_business_member(business_id));
create policy services_write on public.services for all to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));

create policy cancellation_policies_select on public.cancellation_policies for select to authenticated
  using (app_private.is_business_member(business_id));
create policy cancellation_policies_write on public.cancellation_policies for all to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));

-- staff_hours / staff_time_off / staff_services: members read; owner or that staff member writes.
grant select, insert, update, delete on public.staff_hours, public.staff_time_off, public.staff_services
  to authenticated;

create policy staff_hours_select on public.staff_hours for select to authenticated
  using (app_private.is_business_member(business_id));
create policy staff_hours_write on public.staff_hours for all to authenticated
  using (app_private.is_business_owner(business_id) or staff_id = app_private.current_staff_id(business_id))
  with check (app_private.is_business_owner(business_id) or staff_id = app_private.current_staff_id(business_id));

create policy staff_time_off_select on public.staff_time_off for select to authenticated
  using (app_private.is_business_member(business_id));
create policy staff_time_off_write on public.staff_time_off for all to authenticated
  using (app_private.is_business_owner(business_id) or staff_id = app_private.current_staff_id(business_id))
  with check (app_private.is_business_owner(business_id) or staff_id = app_private.current_staff_id(business_id));

create policy staff_services_select on public.staff_services for select to authenticated
  using (app_private.is_business_member(business_id));
create policy staff_services_write on public.staff_services for all to authenticated
  using (app_private.is_business_owner(business_id) or staff_id = app_private.current_staff_id(business_id))
  with check (app_private.is_business_owner(business_id) or staff_id = app_private.current_staff_id(business_id));

-- staff_invites: owner only (lookup/accept by token go through server RPCs).
grant select, insert, update, delete on public.staff_invites to authenticated;
create policy staff_invites_owner on public.staff_invites for all to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));

-- customers: owner full; staff read customers they have (or had) an appointment with.
grant select, insert, update on public.customers to authenticated;
create policy customers_select on public.customers for select to authenticated
  using (
    app_private.is_business_owner(business_id)
    or exists (
      select 1 from public.appointments a
      where a.customer_id = customers.id
        and a.staff_id = app_private.current_staff_id(customers.business_id)
    )
  );
create policy customers_write_owner on public.customers for insert to authenticated
  with check (app_private.is_business_owner(business_id));
create policy customers_update_owner on public.customers for update to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));

-- appointments: owner full (no delete — history is kept); staff read their own.
-- Staff decisions / show-up answers go through state-machine RPCs (Phase 2), not direct UPDATE.
grant select, insert, update on public.appointments to authenticated;
create policy appointments_select on public.appointments for select to authenticated
  using (app_private.is_business_owner(business_id) or staff_id = app_private.current_staff_id(business_id));
create policy appointments_insert_owner on public.appointments for insert to authenticated
  with check (app_private.is_business_owner(business_id));
create policy appointments_update_owner on public.appointments for update to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));

-- client_reliability: read like customers; written only by triggers (Phase 2).
grant select on public.client_reliability to authenticated;
create policy client_reliability_select on public.client_reliability for select to authenticated
  using (
    app_private.is_business_owner(business_id)
    or exists (
      select 1 from public.appointments a
      where a.customer_id = client_reliability.customer_id
        and a.staff_id = app_private.current_staff_id(client_reliability.business_id)
    )
  );

-- client_notes: owner + staff who served the client read; members add notes as themselves.
grant select, insert on public.client_notes to authenticated;
grant delete on public.client_notes to authenticated;
create policy client_notes_select on public.client_notes for select to authenticated
  using (
    app_private.is_business_owner(business_id)
    or exists (
      select 1 from public.appointments a
      where a.customer_id = client_notes.customer_id
        and a.staff_id = app_private.current_staff_id(client_notes.business_id)
    )
  );
create policy client_notes_insert on public.client_notes for insert to authenticated
  with check (app_private.is_business_member(business_id) and created_by = (select auth.uid()));
create policy client_notes_delete_owner on public.client_notes for delete to authenticated
  using (app_private.is_business_owner(business_id));

-- client_tags / blocked_clients / waitlist: owner manages; staff read tags.
grant select, insert, delete on public.client_tags, public.blocked_clients to authenticated;
grant select, insert, update, delete on public.waitlist to authenticated;
create policy client_tags_select on public.client_tags for select to authenticated
  using (app_private.is_business_member(business_id));
create policy client_tags_write on public.client_tags for all to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));
create policy blocked_clients_owner on public.blocked_clients for all to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));
create policy waitlist_owner on public.waitlist for all to authenticated
  using (app_private.is_business_owner(business_id)) with check (app_private.is_business_owner(business_id));

-- reviews: members read (public read via RPC in Phase 2); written via RPC only.
grant select on public.reviews to authenticated;
create policy reviews_select on public.reviews for select to authenticated
  using (app_private.is_business_member(business_id));

-- subscriptions / sms_audit: owner reads; written by webhooks / platform admin (service_role).
grant select on public.subscriptions, public.sms_audit to authenticated;
create policy subscriptions_select_owner on public.subscriptions for select to authenticated
  using (app_private.is_business_owner(business_id));
create policy sms_audit_select_owner on public.sms_audit for select to authenticated
  using (app_private.is_business_owner(business_id));

-- stripe_events: service_role only (RLS on, no policies).

-- notifications: recipient reads and marks read.
grant select on public.notifications to authenticated;
grant update (is_read) on public.notifications to authenticated;
create policy notifications_select_own on public.notifications for select to authenticated
  using (recipient_user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (recipient_user_id = (select auth.uid())) with check (recipient_user_id = (select auth.uid()));

-- push_tokens: each user manages their own devices.
grant select, insert, update, delete on public.push_tokens to authenticated;
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- =====================================================================================================
-- RPCs
-- =====================================================================================================

-- POST /auth/register-business. Runs as the calling user (auth.uid()); SECURITY DEFINER only so it can
-- create the business row, default hours and policy atomically. Requires a confirmed email (D-10).
create or replace function public.register_business(
  p_name     text,
  p_slug     text,
  p_address  text,
  p_phone    text,
  p_timezone text
)
returns public.businesses
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_email text;
  v_confirmed timestamptz;
  v_biz   public.businesses;
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHENTICATED';
  end if;

  select u.email, u.email_confirmed_at into v_email, v_confirmed from auth.users u where u.id = v_uid;
  if v_confirmed is null then
    raise exception using errcode = 'P0001', message = 'EMAIL_NOT_CONFIRMED';
  end if;

  if exists (select 1 from public.businesses b where b.owner_id = v_uid) then
    raise exception using errcode = 'P0001', message = 'ALREADY_HAS_BUSINESS';
  end if;

  if p_timezone is null or not exists (select 1 from pg_catalog.pg_timezone_names z where z.name = p_timezone) then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = 'timezone';
  end if;

  begin
    insert into public.businesses (owner_id, name, slug, address, phone, email, timezone, trial_ends_at)
    values (v_uid, btrim(p_name), lower(btrim(p_slug)), btrim(p_address), nullif(btrim(p_phone), ''), v_email,
            p_timezone, now() + make_interval(days => app_private.trial_days()))
    returning * into v_biz;
  exception
    when unique_violation then
      raise exception using errcode = 'P0001', message = 'USERNAME_TAKEN';
    when check_violation then
      raise exception using errcode = 'P0001', message = 'VALIDATION', detail = 'business';
  end;

  -- Default hours: Mon–Sat 9:00–18:00, Sunday closed (PRD §2.3).
  insert into public.business_hours (business_id, weekday, is_open, open_min, close_min)
  select v_biz.id, d, d < 6, 540, 1080 from generate_series(0, 6) as d;

  insert into public.cancellation_policies (business_id) values (v_biz.id);

  return v_biz;
end;
$$;
revoke all on function public.register_business(text, text, text, text, text) from public, anon;
grant execute on function public.register_business(text, text, text, text, text) to authenticated;

-- GET /me memberships: the caller's businesses (owner) and staff links. Invoker rights; RLS applies.
create or replace function public.my_memberships()
returns table (business_id uuid, business_name text, slug text, role text, staff_id uuid)
language sql
stable
security invoker
set search_path = ''
as $$
  select b.id, b.name, b.slug::text,
         case when b.owner_id = (select auth.uid()) then 'owner' else 'staff' end,
         s.id
  from public.businesses b
  left join public.staff s
    on s.business_id = b.id and s.user_id = (select auth.uid()) and s.is_active
  where b.owner_id = (select auth.uid()) or s.id is not null
  order by b.created_at;
$$;
revoke all on function public.my_memberships() from public, anon;
grant execute on function public.my_memberships() to authenticated;

-- =====================================================================================================
-- Realtime (decisions/outcomes appear live — ARCHITECTURE §3.10)
-- =====================================================================================================
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.appointments, public.notifications;
  end if;
end;
$$;
