-- =====================================================================================================
-- Staff management RPCs and image storage (Phase 2).
--   * Privileged staff columns (permission_level, is_active, user_id) have no column grant: they change
--     only through owner-checked SECURITY DEFINER functions here (and invite acceptance, next migration).
--   * Multi-row writes (create staff + default hours, replace hours, replace services) are atomic RPCs.
--   * Storage: public-read buckets, writes limited to the caller's own business folder.
-- =====================================================================================================

-- Owner-only lookup used by the definer functions below. Raises FORBIDDEN / NOT_FOUND.
create or replace function app_private.require_staff_owner(p_staff_id uuid)
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_business uuid;
begin
  select s.business_id into v_business from public.staff s where s.id = p_staff_id;
  if v_business is null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if not app_private.is_business_owner(v_business) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  return v_business;
end;
$$;
revoke all on function app_private.require_staff_owner(uuid) from public;
grant execute on function app_private.require_staff_owner(uuid) to authenticated;

-- POST /staff: a listed staff member (no login yet) + default working hours copied from the business.
create or replace function public.create_staff(p_business_id uuid, p_display_name text, p_role_title text default null,
                                               p_color text default null)
returns public.staff
language plpgsql
security invoker
set search_path = ''
as $$
declare v public.staff;
begin
  if not app_private.is_business_owner(p_business_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  insert into public.staff (business_id, display_name, role_title, color)
  values (p_business_id, btrim(p_display_name), nullif(btrim(p_role_title), ''), p_color)
  returning * into v;

  insert into public.staff_hours (business_id, staff_id, weekday, is_working, start_min, end_min)
  select p_business_id, v.id, h.weekday, h.is_open, h.open_min, h.close_min
  from public.business_hours h where h.business_id = p_business_id;
  return v;
end;
$$;
revoke all on function public.create_staff(uuid, text, text, text) from public, anon;
grant execute on function public.create_staff(uuid, text, text, text) to authenticated;

-- PATCH /staff/:id (owner): profile fields + permission level. Only keys present in p_patch change.
create or replace function public.owner_update_staff(p_staff_id uuid, p_patch jsonb)
returns public.staff
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.staff := jsonb_populate_record(null::public.staff, p_patch);
  v public.staff;
begin
  perform app_private.require_staff_owner(p_staff_id);
  update public.staff s set
    display_name     = case when p_patch ? 'display_name'     then r.display_name     else s.display_name end,
    role_title       = case when p_patch ? 'role_title'       then r.role_title       else s.role_title end,
    bio              = case when p_patch ? 'bio'              then r.bio              else s.bio end,
    photo_url        = case when p_patch ? 'photo_url'        then r.photo_url        else s.photo_url end,
    email            = case when p_patch ? 'email'            then r.email            else s.email end,
    phone            = case when p_patch ? 'phone'            then r.phone            else s.phone end,
    color            = case when p_patch ? 'color'            then r.color            else s.color end,
    permission_level = case when p_patch ? 'permission_level' then r.permission_level else s.permission_level end
  where s.id = p_staff_id
  returning * into v;
  return v;
end;
$$;
revoke all on function public.owner_update_staff(uuid, jsonb) from public, anon;
grant execute on function public.owner_update_staff(uuid, jsonb) to authenticated;

-- DELETE /staff/:id (owner): deactivate + unlink the login. History (appointments) is kept.
create or replace function public.deactivate_staff(p_staff_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform app_private.require_staff_owner(p_staff_id);
  update public.staff set is_active = false, user_id = null where id = p_staff_id;
end;
$$;
revoke all on function public.deactivate_staff(uuid) from public, anon;
grant execute on function public.deactivate_staff(uuid) to authenticated;

-- PUT /staff/me/hours and /staff/:id/hours: owner or that staff member (RLS on staff_hours decides).
create or replace function public.set_staff_hours(p_staff_id uuid, p_weekdays jsonb)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare v_business uuid;
begin
  select s.business_id into v_business from public.staff s where s.id = p_staff_id and s.is_active;
  if v_business is null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if not (app_private.is_business_owner(v_business) or app_private.current_staff_id(v_business) = p_staff_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  if jsonb_typeof(p_weekdays) is distinct from 'array'
     or jsonb_array_length(p_weekdays) <> 7
     or (select count(distinct (e ->> 'weekday')::int) from jsonb_array_elements(p_weekdays) e
         where (e ->> 'weekday')::int between 0 and 6) <> 7 then
    raise exception using errcode = 'P0001', message = 'VALIDATION', detail = 'one entry per weekday';
  end if;

  insert into public.staff_hours (business_id, staff_id, weekday, is_working, start_min, end_min)
  select v_business, p_staff_id, r.weekday, r.is_working, r.start_min, r.end_min
  from jsonb_to_recordset(p_weekdays) as r(weekday smallint, is_working boolean, start_min smallint, end_min smallint)
  on conflict (staff_id, weekday) do update
    set is_working = excluded.is_working, start_min = excluded.start_min, end_min = excluded.end_min;
end;
$$;
revoke all on function public.set_staff_hours(uuid, jsonb) from public, anon;
grant execute on function public.set_staff_hours(uuid, jsonb) to authenticated;

-- PUT /staff/me/services: exactly this set of services (owner or that staff member).
create or replace function public.set_staff_services(p_staff_id uuid, p_service_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare v_business uuid;
begin
  select s.business_id into v_business from public.staff s where s.id = p_staff_id and s.is_active;
  if v_business is null then
    raise exception using errcode = 'P0001', message = 'NOT_FOUND';
  end if;
  if not (app_private.is_business_owner(v_business) or app_private.current_staff_id(v_business) = p_staff_id) then
    raise exception using errcode = 'P0001', message = 'FORBIDDEN';
  end if;
  delete from public.staff_services ss where ss.staff_id = p_staff_id and ss.service_id <> all (p_service_ids);
  insert into public.staff_services (business_id, staff_id, service_id)
  select v_business, p_staff_id, x from unnest(p_service_ids) as x
  on conflict do nothing;
end;
$$;
revoke all on function public.set_staff_services(uuid, uuid[]) from public, anon;
grant execute on function public.set_staff_services(uuid, uuid[]) to authenticated;

-- =====================================================================================================
-- Storage (skipped where the storage schema does not exist, e.g. the Docker-less test shim)
--   logos/<business_id>/<file>                 owner writes
--   staff-photos/<business_id>/<staff_id>/<file> owner, or that staff member, writes
-- Both buckets are public-read (booking page), 2 MB, jpeg/png/webp only.
-- =====================================================================================================
create or replace function app_private.try_uuid(p text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
begin
  return p::uuid;
exception when others then
  return null;
end;
$$;
revoke all on function app_private.try_uuid(text) from public;
grant execute on function app_private.try_uuid(text) to authenticated;

do $do$
begin
  if to_regclass('storage.buckets') is null then
    raise notice 'storage schema not present — skipping buckets and storage policies';
    return;
  end if;

  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
    ('logos', 'logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp']),
    ('staff-photos', 'staff-photos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
  on conflict (id) do update
    set public = excluded.public, file_size_limit = excluded.file_size_limit,
        allowed_mime_types = excluded.allowed_mime_types;

  execute $p$
    create policy logos_owner_write on storage.objects for insert to authenticated
      with check (bucket_id = 'logos'
                  and app_private.is_business_owner(app_private.try_uuid((storage.foldername(name))[1])))
  $p$;
  execute $p$
    create policy logos_owner_modify on storage.objects for update to authenticated
      using (bucket_id = 'logos'
             and app_private.is_business_owner(app_private.try_uuid((storage.foldername(name))[1])))
  $p$;
  execute $p$
    create policy logos_owner_delete on storage.objects for delete to authenticated
      using (bucket_id = 'logos'
             and app_private.is_business_owner(app_private.try_uuid((storage.foldername(name))[1])))
  $p$;

  execute $p$
    create policy staff_photos_write on storage.objects for insert to authenticated
      with check (bucket_id = 'staff-photos' and (
        app_private.is_business_owner(app_private.try_uuid((storage.foldername(name))[1]))
        or app_private.current_staff_id(app_private.try_uuid((storage.foldername(name))[1]))
           = app_private.try_uuid((storage.foldername(name))[2])))
  $p$;
  execute $p$
    create policy staff_photos_modify on storage.objects for update to authenticated
      using (bucket_id = 'staff-photos' and (
        app_private.is_business_owner(app_private.try_uuid((storage.foldername(name))[1]))
        or app_private.current_staff_id(app_private.try_uuid((storage.foldername(name))[1]))
           = app_private.try_uuid((storage.foldername(name))[2])))
  $p$;
  execute $p$
    create policy staff_photos_delete on storage.objects for delete to authenticated
      using (bucket_id = 'staff-photos' and (
        app_private.is_business_owner(app_private.try_uuid((storage.foldername(name))[1]))
        or app_private.current_staff_id(app_private.try_uuid((storage.foldername(name))[1]))
           = app_private.try_uuid((storage.foldername(name))[2])))
  $p$;
end;
$do$;
