-- D-19: the language a customer booked in, so their codes, confirmations and reminders arrive in it.
-- Null = not known (clients the owner adds by hand): messages fall back to the owner's saved language.
alter table public.customers
  add column locale text
    check (locale in ('en', 'fr', 'es', 'pt', 'pl', 'ar', 'hi', 'ta', 'zh'));

comment on column public.customers.locale is
  'Language of the latest online booking or waitlist request (D-19); null when unknown.';

-- Same as 20261218001000, plus the visitor's language: the latest request's language wins; an unknown or
-- missing value keeps what was stored.
create or replace function app_private.public_customer(p_business_id uuid, p_customer jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id     uuid;
  v_name   text := nullif(btrim(coalesce(p_customer ->> 'name', '')), '');
  v_email  text := nullif(btrim(coalesce(p_customer ->> 'email', '')), '');
  v_phone  text := nullif(btrim(coalesce(p_customer ->> 'phone', '')), '');
  v_locale text := p_customer ->> 'locale';
begin
  if v_name is null or v_email is null then
    raise exception using errcode = 'P0001', message = 'VALIDATION';
  end if;
  if v_locale is not null and v_locale not in ('en', 'fr', 'es', 'pt', 'pl', 'ar', 'hi', 'ta', 'zh') then
    v_locale := null;
  end if;
  insert into public.customers (business_id, name, email, phone, locale)
  values (p_business_id, v_name, v_email, v_phone, v_locale)
  on conflict (business_id, email) where email is not null
  do update set phone  = coalesce(public.customers.phone, excluded.phone),
                locale = coalesce(excluded.locale, public.customers.locale)
  returning id into v_id;
  if exists (select 1 from public.blocked_clients k where k.business_id = p_business_id and k.customer_id = v_id) then
    raise exception using errcode = 'P0001', message = 'CLIENT_BLOCKED';
  end if;
  return v_id;
end;
$$;

revoke all on function app_private.public_customer(uuid, jsonb) from public, anon, authenticated;
