-- =====================================================================================================
-- Notifications service (Phase 2). Delivery runs on the server with the secret key (server/notify/).
--   * notification_events: one row per (event, appointment) that has been dispatched, so retries, cron
--     reruns and repeated no-op decisions never send twice.
--   * push_tickets: Expo push tickets awaiting a receipt check (dead device tokens are pruned from it).
--   * register_push_token: a device token belongs to whoever signed in on it last.
-- =====================================================================================================

create table public.notification_events (
  dedupe_key  text primary key check (char_length(dedupe_key) <= 200),
  business_id uuid not null references public.businesses (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index notification_events_created_idx on public.notification_events (created_at);
alter table public.notification_events enable row level security;
revoke all on public.notification_events from anon, authenticated;

create table public.push_tickets (
  ticket_id  text primary key check (char_length(ticket_id) <= 100),
  expo_token text not null check (char_length(expo_token) <= 200),
  created_at timestamptz not null default now()
);
create index push_tickets_created_idx on public.push_tickets (created_at);
alter table public.push_tickets enable row level security;
revoke all on public.push_tickets from anon, authenticated;
-- The baseline's `grant all … to service_role` only covered tables that existed then: grant the newer ones
-- and make it the default for tables created later (pgTAP 001 checks every table).
grant select, insert, update, delete on public.notification_events, public.push_tickets,
  public.email_verifications to service_role;
alter default privileges in schema public grant select, insert, update, delete on tables to service_role;

-- POST /devices. A token is unique per device: signing in as someone else on the same phone moves it.
create or replace function public.register_push_token(p_token text, p_platform text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception using errcode = 'P0001', message = 'UNAUTHENTICATED';
  end if;
  insert into public.push_tokens (user_id, expo_token, platform)
  values (v_uid, p_token, p_platform)
  on conflict (expo_token) do update
    set user_id = v_uid, platform = excluded.platform, last_seen_at = now();
end;
$$;
revoke all on function public.register_push_token(text, text) from public, anon;
grant execute on function public.register_push_token(text, text) to authenticated;
