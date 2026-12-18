-- =====================================================================================================
-- Pending holds (D-02). Run by the `pending-holds` cron job (every 5 min) with the secret key.
--   * Escalate: a request unanswered for 12 h (hold still live) is flagged for the owner (`escalated_at`).
--   * Expire:   a request past `hold_expires_at` = min(created + 24 h, start) becomes `expired`, freeing the slot.
-- Both are idempotent (they only touch rows still in the source state), batched, and skip rows another
-- transaction holds (e.g. a staff decision in flight): those are picked up by the next run. Each returns
-- the affected rows so the job can notify (owner / customer) after the change is committed.
-- =====================================================================================================

create index appointments_escalation_idx on public.appointments (created_at)
  where status = 'pending' and escalated_at is null;

create or replace function public.escalate_pending_holds(p_limit int default 200)
returns table (appointment_id uuid, business_id uuid, staff_id uuid, customer_id uuid, starts_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select a.id from public.appointments a
    where a.status = 'pending' and a.escalated_at is null
      and a.created_at <= now() - interval '12 hours'
      and a.hold_expires_at > now()
    order by a.created_at
    limit greatest(1, least(p_limit, 1000))
    for update skip locked
  )
  update public.appointments a set escalated_at = now()
  from due where a.id = due.id
  returning a.id, a.business_id, a.staff_id, a.customer_id, a.starts_at;
$$;
revoke all on function public.escalate_pending_holds(int) from public, anon, authenticated;
grant execute on function public.escalate_pending_holds(int) to service_role;

create or replace function public.expire_pending_holds(p_limit int default 200)
returns table (appointment_id uuid, business_id uuid, staff_id uuid, customer_id uuid, starts_at timestamptz)
language sql
security definer
set search_path = ''
as $$
  with due as (
    select a.id from public.appointments a
    where a.status = 'pending' and a.hold_expires_at <= now()
    order by a.hold_expires_at
    limit greatest(1, least(p_limit, 1000))
    for update skip locked
  )
  update public.appointments a set status = 'expired'
  from due where a.id = due.id
  returning a.id, a.business_id, a.staff_id, a.customer_id, a.starts_at;
$$;
revoke all on function public.expire_pending_holds(int) from public, anon, authenticated;
grant execute on function public.expire_pending_holds(int) to service_role;
