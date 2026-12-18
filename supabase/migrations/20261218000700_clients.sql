-- =====================================================================================================
-- Client records (Phase 2).
--   * Notes: staff may only add notes on clients they have served (they cannot see the others anyway);
--     the owner may add notes on any client. Notes are always written as the caller.
--   * Tags: replaced as a set in one transaction (owner).
--   * Blocks: the owner may update the reason of an existing block.
-- =====================================================================================================

drop policy client_notes_insert on public.client_notes;
create policy client_notes_insert on public.client_notes for insert to authenticated
  with check (
    created_by = (select auth.uid())
    and (
      app_private.is_business_owner(business_id)
      or exists (
        select 1 from public.appointments a
        where a.customer_id = client_notes.customer_id
          and a.staff_id = app_private.current_staff_id(client_notes.business_id)
      )
    )
  );

-- Re-blocking updates the reason (upsert) — only these columns.
grant update (reason, blocked_by, blocked_at) on public.blocked_clients to authenticated;

-- PUT /clients/:id/tags (owner): make the tag set exactly p_tags (trimmed, de-duplicated, max 20).
create or replace function public.set_client_tags(p_business_id uuid, p_customer_id uuid, p_tags text[])
returns text[]
language plpgsql
security invoker
set search_path = ''
as $$
declare v text[];
begin
  if not app_private.is_business_owner(p_business_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if not exists (select 1 from public.customers c where c.id = p_customer_id and c.business_id = p_business_id) then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  select coalesce(array_agg(distinct t order by t), '{}') into v
  from (select btrim(x) as t from unnest(coalesce(p_tags, '{}')) as x) s
  where t <> '';
  if cardinality(v) > 20 then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;

  delete from public.client_tags ct
  where ct.business_id = p_business_id and ct.customer_id = p_customer_id and ct.tag <> all (v);
  insert into public.client_tags (business_id, customer_id, tag)
  select p_business_id, p_customer_id, t from unnest(v) as t
  on conflict do nothing;
  return v;
end;
$$;
revoke all on function public.set_client_tags(uuid, uuid, text[]) from public, anon;
grant execute on function public.set_client_tags(uuid, uuid, text[]) to authenticated;
