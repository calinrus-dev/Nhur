begin;

create table nhur_private.space_invitations (
  id uuid primary key default gen_random_uuid(),
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  creator_id uuid not null references auth.users(id) on delete cascade,
  token_hash bytea not null unique,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  max_uses integer not null check(max_uses between 1 and 25),
  uses integer not null default 0 check(uses between 0 and max_uses),
  revoked_at timestamptz
);
create index invitations_space on nhur_private.space_invitations(space_id, created_at desc);
create table nhur_private.invitation_redemptions (
  invitation_id uuid not null references nhur_private.space_invitations(id) on delete cascade,
  account_id uuid not null references auth.users(id) on delete cascade,
  primary key(invitation_id, account_id)
);
alter table nhur_private.space_invitations enable row level security;
alter table nhur_private.invitation_redemptions enable row level security;
revoke all on nhur_private.space_invitations, nhur_private.invitation_redemptions from public, anon, authenticated;

create function nhur_private.lock_invitation_owner(space_key text, account uuid)
returns void language plpgsql set search_path='' as $$
begin
  perform s.id from nhur_private.spaces s join nhur_private.memberships m on m.space_id=s.id
    where s.id=space_key and s.owner_id=account and m.user_id=account for update of s,m;
  if not found then raise exception 'Owner membership required' using errcode='42501'; end if;
end $$;
revoke all on function nhur_private.lock_invitation_owner(text,uuid) from public, anon, authenticated;

create function public.nhur_issue_invitation(space_key text, lifetime_hours integer, use_limit integer)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  token text;
  issued uuid;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform nhur_private.lock_invitation_owner(space_key,account);
  if lifetime_hours is null or lifetime_hours not in (1,24,168) or use_limit is null or use_limit not in (1,5,25)
  then raise exception 'Invalid invitation limits' using errcode='22023'; end if;
  if (select count(*) from nhur_private.space_invitations where space_id=space_key and revoked_at is null
      and expires_at>clock_timestamp() and uses<max_uses)>=20
  then raise exception 'Too many active invitations' using errcode='NH429'; end if;
  -- Two independently sampled PostgreSQL v4 UUIDs provide 244 random bits.
  token := replace(gen_random_uuid()::text || gen_random_uuid()::text,'-','');
  insert into nhur_private.space_invitations(space_id,creator_id,token_hash,expires_at,max_uses)
    values(space_key,account,sha256(convert_to(token,'UTF8')),
           clock_timestamp()+make_interval(hours=>lifetime_hours),use_limit) returning id into issued;
  return jsonb_build_object('id',issued,'code',token);
end $$;

create function public.nhur_list_invitations(space_key text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare account uuid := auth.uid(); result jsonb;
begin
  if account is null or not exists (select 1 from nhur_private.owned_review_spaces(account) s where s=space_key)
  then raise exception 'Owner membership required' using errcode='42501'; end if;
  select coalesce(jsonb_agg(to_jsonb(q) order by q."createdAt" desc,q.id),'[]') into result from (
    select i.id,i.created_at as "createdAt",i.expires_at as "expiresAt",i.uses,i.max_uses as "maxUses"
      from nhur_private.space_invitations i where i.space_id=space_key and i.creator_id=account and i.revoked_at is null
      and i.expires_at>now() and i.uses<i.max_uses order by i.created_at desc,i.id limit 20
  ) q;
  return result;
end $$;

create function public.nhur_revoke_invitation(space_key text, invitation_id uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
  perform nhur_private.lock_invitation_owner(space_key,auth.uid());
  update nhur_private.space_invitations i set revoked_at=coalesce(i.revoked_at,now())
    where i.id=invitation_id and i.space_id=space_key;
  if not found then raise exception 'Unknown invitation' using errcode='22023'; end if;
end $$;

create function public.nhur_redeem_invitation(invite_code text)
returns text language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  token text;
  invitation nhur_private.space_invitations%rowtype;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if invite_code is null or length(invite_code)>80 then
    raise exception 'Invitation unavailable' using errcode='NH404';
  end if;
  token := lower(btrim(invite_code));
  if token !~ '^[0-9a-f]{64}$' then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
  select i.* into invitation from nhur_private.space_invitations i where i.token_hash=sha256(convert_to(token,'UTF8'));
  if not found then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
  -- Match the owner/membership -> invitation lock order used for revocation.
  perform s.id from nhur_private.spaces s join nhur_private.memberships m on m.space_id=s.id
    where s.id=invitation.space_id and s.owner_id=invitation.creator_id and m.user_id=s.owner_id for share of s,m;
  if not found then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
  select i.* into invitation from nhur_private.space_invitations i where i.id=invitation.id for update;
  if not found then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
  if exists (select 1 from nhur_private.invitation_redemptions where invitation_id=invitation.id and account_id=account) then
    if exists (select 1 from nhur_private.memberships where space_id=invitation.space_id and user_id=account)
    then return invitation.space_id; end if;
    -- Replaying an old success must not restore a membership that was removed.
    raise exception 'Invitation unavailable' using errcode='NH404';
  end if;
  if invitation.revoked_at is not null or invitation.expires_at<=clock_timestamp() or invitation.uses>=invitation.max_uses
  then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
  insert into nhur_private.memberships(user_id,space_id) values(account,invitation.space_id) on conflict do nothing;
  if found then
    update nhur_private.space_invitations set uses=uses+1 where id=invitation.id;
  end if;
  -- Existing members get the same retry semantics without consuming a place.
  insert into nhur_private.invitation_redemptions(invitation_id,account_id) values(invitation.id,account);
  return invitation.space_id;
end $$;

revoke all on function public.nhur_issue_invitation(text,integer,integer),public.nhur_list_invitations(text),
  public.nhur_revoke_invitation(text,uuid),public.nhur_redeem_invitation(text) from public, anon;
grant execute on function public.nhur_issue_invitation(text,integer,integer),public.nhur_list_invitations(text),
  public.nhur_revoke_invitation(text,uuid),public.nhur_redeem_invitation(text) to authenticated;
commit;
