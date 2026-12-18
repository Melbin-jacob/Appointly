-- =====================================================================================================
-- Derived counters (Phase 2): client reliability and business rating.
--
-- Both are recomputed from their source rows rather than incremented, so they can never drift and
-- re-running a transition (idempotent show-up answers, retries) cannot double count.
--
--   client_reliability (per business, keyed by customer id — CLAUDE.md business rules)
--     total        = answered visits: completed + no_show   (prototype markShowUp semantics, HANDOFF §6)
--     no_shows     = no_show
--     late_cancels = cancelled with late_cancel = true     (late = inside cancellation_policies.hours_notice,
--                                                           decided by the cancel RPC; DECISIONS "still open")
--     last_visit   = latest starts_at of a completed visit
--   businesses.avg_rating / total_reviews from reviews.
--
-- Trigger functions are SECURITY DEFINER: callers (owner via RLS, state-machine RPCs) have no write grant on
-- client_reliability or on businesses.avg_rating/total_reviews, and must not get one.
-- =====================================================================================================

create or replace function app_private.refresh_client_reliability(p_business_id uuid, p_customer_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.client_reliability as r (business_id, customer_id, total, no_shows, late_cancels, last_visit)
  select p_business_id, p_customer_id,
         count(*) filter (where a.status in ('completed', 'no_show')),
         count(*) filter (where a.status = 'no_show'),
         count(*) filter (where a.status = 'cancelled' and a.late_cancel),
         max(a.starts_at) filter (where a.status = 'completed')
  from public.appointments a
  where a.business_id = p_business_id and a.customer_id = p_customer_id
  on conflict (business_id, customer_id) do update
    set total        = excluded.total,
        no_shows     = excluded.no_shows,
        late_cancels = excluded.late_cancels,
        last_visit   = excluded.last_visit;
$$;

create or replace function app_private.appointments_reliability()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app_private.refresh_client_reliability(new.business_id, new.customer_id);
  if tg_op = 'UPDATE' and old.customer_id is distinct from new.customer_id then
    perform app_private.refresh_client_reliability(old.business_id, old.customer_id);
  end if;
  return null;
end;
$$;

-- Deletes are not handled: appointments are never deleted by the app (history is kept); cascades from a
-- customer/business delete remove the reliability row through its own FK.
create trigger appointments_reliability
  after insert or update of status, late_cancel, customer_id on public.appointments
  for each row execute function app_private.appointments_reliability();

create or replace function app_private.reviews_refresh_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_business_id uuid := coalesce(new.business_id, old.business_id);
begin
  update public.businesses b
     set avg_rating    = coalesce((select round(avg(r.rating)::numeric, 1) from public.reviews r
                                    where r.business_id = v_business_id), 0),
         total_reviews = (select count(*) from public.reviews r where r.business_id = v_business_id)
   where b.id = v_business_id;
  return null;
end;
$$;

create trigger reviews_refresh_rating
  after insert or update of rating or delete on public.reviews
  for each row execute function app_private.reviews_refresh_rating();

revoke all on function app_private.refresh_client_reliability(uuid, uuid),
  app_private.appointments_reliability(), app_private.reviews_refresh_rating() from public;
