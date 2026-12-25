-- Email codes (D-14) belong to one business. Before, starting a code at shop B used up an open code for the
-- same email at shop A, and checking ignored the shop. Starting now replaces only that business's open code,
-- and the check takes the slug.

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
  where v.business_id = b.id and v.email operator(extensions.=) v_email and v.consumed_at is null;
  insert into public.email_verifications (business_id, email, code_hash, expires_at)
  values (b.id, v_email, p_code_hash, now() + interval '10 minutes');
  return jsonb_build_object('business_id', b.id, 'business_name', b.name);
end;
$$;

-- POST /public/verify/check. The latest live code for this email at this business; 5 wrong tries burn it.
-- Returns `{ok:false}` instead of raising so the attempt counter is committed.
drop function public.check_email_verification(text, text);
create function public.check_email_verification(p_slug text, p_email text, p_code_hash text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.email_verifications;
begin
  select x.* into v from public.email_verifications x
  join public.businesses b on b.id = x.business_id
  where b.slug operator(extensions.=) p_slug::extensions.citext and b.is_active
    and x.email operator(extensions.=) btrim(p_email)::extensions.citext
    and x.consumed_at is null and x.expires_at > now()
  order by x.created_at desc
  limit 1
  for update of x;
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

revoke all on function public.check_email_verification(text, text, text) from public, anon, authenticated;
grant execute on function public.check_email_verification(text, text, text) to service_role;
