-- =====================================================================================================
-- Cron jobs (D-09). Each function claims due rows (flag set in the same statement, skip locked, batched)
-- and returns them, so the job notifies only rows it claimed: overlapping or repeated runs never double-send.
-- Called with the secret key from /api/cron/* only.
-- =====================================================================================================

-- Hourly: 24 h reminders for accepted bookings starting in (now + 1 h, now + 24 h]. Rescheduling clears
-- reminder_sent, so a moved booking is reminded again.
create or replace function public.claim_due_reminders(p_limit int default 200)
returns table (appointment_id uuid)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select a.id from public.appointments a
    where a.status = 'accepted' and not a.reminder_sent
      and a.starts_at > now() + interval '1 hour' and a.starts_at <= now() + interval '24 hours'
    order by a.starts_at
    limit greatest(1, least(p_limit, 1000))
    for update skip locked
  )
  update public.appointments a set reminder_sent = true
  from due where a.id = due.id
  returning a.id;
$$;

-- Every 5 min: show-up prompt to the assigned staff member at start + 5 min, for accepted bookings with no
-- answer yet. Bookings that started more than a day ago are left to the owner (no late prompts).
create or replace function public.claim_showup_prompts(p_limit int default 200)
returns table (appointment_id uuid)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select a.id from public.appointments a
    where a.status = 'accepted' and a.showup_prompted_at is null and a.show_up_at is null
      and a.starts_at <= now() - interval '5 minutes' and a.starts_at > now() - interval '24 hours'
    order by a.starts_at
    limit greatest(1, least(p_limit, 1000))
    for update skip locked
  )
  update public.appointments a set showup_prompted_at = now()
  from due where a.id = due.id
  returning a.id;
$$;

-- Daily: trials that have ended without a subscription become `restricted` (no online bookings; billing
-- prompts the owner). Returns what the owner notification needs.
create or replace function public.expire_trials(p_limit int default 200)
returns table (business_id uuid, name text, owner_id uuid, owner_email text)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select b.id from public.businesses b
    where b.subscription_status = 'trialing' and b.trial_ends_at <= now()
    order by b.trial_ends_at
    limit greatest(1, least(p_limit, 1000))
    for update skip locked
  )
  update public.businesses b set subscription_status = 'restricted'
  from due where b.id = due.id
  returning b.id, b.name, b.owner_id, (select u.email::text from auth.users u where u.id = b.owner_id);
$$;

revoke all on function public.claim_due_reminders(int), public.claim_showup_prompts(int), public.expire_trials(int)
  from public, anon, authenticated;
grant execute on function public.claim_due_reminders(int), public.claim_showup_prompts(int), public.expire_trials(int)
  to service_role;
