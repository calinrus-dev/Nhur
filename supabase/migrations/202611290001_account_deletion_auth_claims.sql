begin;

create or replace function public.nhur_delete_account(expected_account uuid, confirmed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  claims jsonb := auth.jwt();
  session_claim text := claims->>'session_id';
  current_seconds numeric := extract(epoch from statement_timestamp());
begin
  if account is null or expected_account is distinct from account then
    raise exception 'Account changed' using errcode = '42501';
  end if;
  if jsonb_typeof(claims->'amr') is distinct from 'array' or session_claim is null
    or session_claim !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise exception 'Sign in again' using errcode = 'NH401';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(claims->'amr') method
    where method->>'method' in ('password','oauth','otp','magiclink','totp','mfa/totp','webauthn')
      and case when jsonb_typeof(method->'timestamp') = 'number' then
        -- Auth and PostgreSQL can differ by a few seconds. Keep the five-minute expiry.
        (method->>'timestamp')::numeric between current_seconds - 300 and current_seconds + 30
      else false end
  ) then raise exception 'Sign in again' using errcode = 'NH401'; end if;

  -- Lock in the same order as Auth account deletion (user, then session).
  perform id from auth.users where id=account for update;
  if not found then return; end if;
  perform id from auth.sessions
    where id=session_claim::uuid and user_id=account
      and (not_after is null or not_after > statement_timestamp()) for update;
  if not found then raise exception 'Sign in again' using errcode = 'NH401'; end if;
  if confirmed is true then
    delete from auth.users where id=account;
  end if;
end $$;

commit;
