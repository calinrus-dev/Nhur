-- Space settings, membership, roles and sanctions.
begin;

create function nhur_private.moment_value(value jsonb)
returns timestamptz language plpgsql stable set search_path='' as $$
declare result text := nhur_private.text_value(value,10,40);
begin
  perform nhur_private.require_valid(result ~ '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})$','Invalid date');
  return result::timestamptz;
exception when datetime_field_overflow or invalid_datetime_format then
  raise exception 'Invalid date' using errcode='22023';
end $$;
create function nhur_private.refresh_space(space_key text)
returns void language sql set search_path='' as $$
  select nhur_private.broadcast('space:'||space_key,'refresh','{}');
$$;
create function nhur_private.refresh_account(account uuid)
returns void language sql set search_path='' as $$
  select nhur_private.broadcast('user:'||account::text,'refresh','{}');
$$;

create function nhur_private.op_space_update(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  patch jsonb := operation->'patch';
  rule_list jsonb;
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','patch']);
  perform nhur_private.require_fields(patch,
    array['name','description','category','rules','visibility','art','accent','presentation']);
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_space'),'Permission required');
  if patch ? 'rules' then
    rule_list := nhur_private.text_list(patch->'rules',20,500);
    perform nhur_private.require_valid((select coalesce(sum(length(r)+1),0) from jsonb_array_elements_text(rule_list) r)<=2001,
      'Rules too long');
  end if;
  update nhur_private.spaces s set
    name=case when patch ? 'name' then nhur_private.catalog_text(patch->'name',1,60) else s.name end,
    description=case when patch ? 'description' then nhur_private.catalog_text(patch->'description',1,500) else s.description end,
    category=case when patch ? 'category' then nhur_private.catalog_text(patch->'category',1,40) else s.category end,
    rules=coalesce(rule_list,s.rules),
    visibility=case when patch ? 'visibility'
      then nhur_private.option_value(patch->'visibility',array['public','private']) else s.visibility end,
    art=case when patch ? 'art' then nhur_private.option_value(patch->'art',array['pixel','world','role']) else s.art end,
    accent=case when patch ? 'accent' then nhur_private.accent_value(patch->'accent') else s.accent end,
    presentation=case when patch ? 'presentation'
      then s.presentation || nhur_private.presentation_patch(patch->'presentation') else s.presentation end
  where s.id=sid;
  perform nhur_private.require_valid((select length(s.presentation::text)<=60000 from nhur_private.spaces s where s.id=sid),
    'Presentation too long');
  perform nhur_private.refresh_space(sid);
end $$;

create function nhur_private.op_space_leave(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare sid text := nhur_private.key_value(operation->'spaceId');
begin
  perform nhur_private.require_allowed(
    not exists(select 1 from nhur_private.spaces s where s.id=sid and s.owner_id=account),'The owner cannot leave');
  -- Staff, role and Channel access rows leave with the membership.
  delete from nhur_private.memberships where user_id=account and space_id=sid;
end $$;

-- ── Roles ───────────────────────────────────────────────────────────────────
create function nhur_private.op_role_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  item jsonb := operation->'role';
  role_key text;
  wanted text[];
  own_rank integer;
  new_rank integer;
  current_role_row nhur_private.space_roles%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','role']);
  perform nhur_private.require_fields(item,
    array['id','name','color','rank','permissions','customColor','background','glow','publishGlobal']);
  role_key := nhur_private.key_value(item->'id');
  perform nhur_private.require_valid(role_key not in ('admin','moderator'),'Reserved role');
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_roles'),'Permission required');
  own_rank := nhur_private.member_rank(account,sid);
  new_rank := case when item ? 'rank' then nhur_private.integer_value(item->'rank',0,899) else 10 end;
  select r.* into current_role_row from nhur_private.space_roles r where r.space_id=sid and r.id=role_key;
  perform nhur_private.require_allowed(new_rank<own_rank and coalesce(current_role_row.rank,0)<own_rank,'Role above your rank');
  select coalesce(array_agg(distinct p),'{}') into wanted
    from jsonb_array_elements_text(nhur_private.list_value(coalesce(item->'permissions','[]'),20)) p;
  if item ? 'publishGlobal' and nhur_private.flag_value(item->'publishGlobal') and not 'publish_global'=any(wanted)
  then wanted := wanted || 'publish_global'::text; end if;
  perform nhur_private.require_valid(wanted <@ nhur_private.known_permissions(),'Unknown permission');
  perform nhur_private.require_allowed(not exists(select 1 from unnest(wanted) p
    where not nhur_private.has_permission(account,sid,p) and not coalesce(p=any(current_role_row.permissions),false)),
    'Permission you do not hold');
  if current_role_row.id is null then
    perform nhur_private.require_valid(
      (select count(*) from nhur_private.space_roles r where r.space_id=sid)<50,'Role limit reached');
  end if;
  insert into nhur_private.space_roles(space_id,id,name,color,custom_color,background,glow,rank,permissions)
    values(sid,role_key,nhur_private.catalog_text(item->'name',1,40),nhur_private.accent_value(item->'color'),
      case when item ? 'customColor' then nhur_private.hex_value(item->'customColor') end,
      case when item ? 'background' then nhur_private.hex_value(item->'background') end,
      case when item ? 'glow' then nhur_private.flag_value(item->'glow') end,new_rank,wanted)
    on conflict(space_id,id) do update set name=excluded.name,color=excluded.color,custom_color=excluded.custom_color,
      background=excluded.background,glow=excluded.glow,rank=excluded.rank,permissions=excluded.permissions;
  perform nhur_private.refresh_space(sid);
end $$;

create function nhur_private.op_role_remove(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  role_key text := nhur_private.key_value(operation->'roleId');
begin
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_roles') and
    coalesce((select r.rank from nhur_private.space_roles r where r.space_id=sid and r.id=role_key),0)
      <nhur_private.member_rank(account,sid),'Role above your rank');
  -- Without its last row a restricted Channel would open to everybody.
  delete from nhur_private.channel_role_access a where a.space_id=sid and a.role_id=role_key
    and exists(select 1 from nhur_private.channel_role_access o where o.channel_id=a.channel_id and o.role_id<>role_key);
  delete from nhur_private.space_roles where space_id=sid and id=role_key;
  perform nhur_private.refresh_space(sid);
end $$;

-- `admin` and `moderator` name the two built-in levels.
create function nhur_private.op_role_assign(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  role_key text := nhur_private.key_value(operation->'roleId');
  target uuid := nhur_private.uuid_value(operation->'userId');
  assigned boolean := nhur_private.flag_value(operation->'on');
  own_rank integer;
  target_role nhur_private.space_roles%rowtype;
begin
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_roles') and
    (target=account or nhur_private.outranks(account,target,sid)),'Permission required');
  own_rank := nhur_private.member_rank(account,sid);
  if role_key in ('admin','moderator') then
    perform nhur_private.require_allowed(target<>account and
      own_rank>case role_key when 'admin' then 900 else 500 end,'Role above your rank');
    if assigned then
      perform nhur_private.require_valid(nhur_private.is_member(target,sid),'The person is not a member');
      insert into nhur_private.space_staff(space_id,user_id,level) values(sid,target,role_key)
        on conflict(space_id,user_id) do update set level=excluded.level;
    else
      delete from nhur_private.space_staff where space_id=sid and user_id=target and level=role_key;
    end if;
  else
    select r.* into target_role from nhur_private.space_roles r where r.space_id=sid and r.id=role_key;
    perform nhur_private.require_valid(target_role.id is not null,'Unknown role');
    perform nhur_private.require_allowed(target_role.rank<own_rank,'Role above your rank');
    if assigned then
      perform nhur_private.require_valid(nhur_private.is_member(target,sid),'The person is not a member');
      perform nhur_private.require_allowed(not exists(select 1 from unnest(target_role.permissions) p
        where not nhur_private.has_permission(account,sid,p)),'Permission you do not hold');
      insert into nhur_private.space_role_members(space_id,role_id,user_id) values(sid,role_key,target) on conflict do nothing;
    else
      delete from nhur_private.space_role_members where space_id=sid and role_id=role_key and user_id=target;
    end if;
  end if;
  perform nhur_private.refresh_space(sid);
end $$;

-- ── Sanctions ───────────────────────────────────────────────────────────────
create function nhur_private.sanction_permission(kind text)
returns text language sql immutable set search_path='' as $$
  select case kind when 'ban' then 'ban_members' when 'kick' then 'kick_members'
    when 'mute' then 'mute_members' when 'hide_profile' then 'hide_profiles' end;
$$;
create function nhur_private.moderation_json(a nhur_private.moderation_actions)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',a.id::text,'spaceId',a.space_id,'targetId',a.target_id::text,
    'actorId',coalesce(a.actor_id::text,''),'kind',a.kind,'reason',a.reason,'createdAt',nhur_private.iso_time(a.created_at),
    'expiresAt',nhur_private.iso_time(a.expires_at)) ||
    case when a.revoked_at is null then '{}'::jsonb
      else jsonb_build_object('revokedAt',nhur_private.iso_time(a.revoked_at)) end;
$$;

create function nhur_private.op_member_moderate(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'action';
  action_id uuid;
  sid text;
  target uuid;
  sanction text;
  until timestamptz;
begin
  perform nhur_private.require_fields(item,
    array['id','spaceId','targetId','actorId','kind','reason','createdAt','expiresAt','revokedAt']);
  action_id := nhur_private.uuid_value(item->'id');
  sid := nhur_private.key_value(item->'spaceId');
  target := nhur_private.uuid_value(item->'targetId');
  sanction := nhur_private.option_value(item->'kind',array['ban','kick','mute','hide_profile']);
  perform nhur_private.require_allowed(item->>'actorId'=account::text,'Author mismatch');
  if exists(select 1 from nhur_private.moderation_actions a
    where a.id=action_id and a.space_id=sid and a.actor_id=account) then return; end if;
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,nhur_private.sanction_permission(sanction))
    and nhur_private.outranks(account,target,sid),'Permission required');
  if sanction='kick' then
    perform nhur_private.require_valid(nhur_private.is_member(target,sid),'The person is not a member');
  elsif item->>'expiresAt' is not null then
    until := nhur_private.moment_value(item->'expiresAt');
    perform nhur_private.require_valid(until>statement_timestamp(),'The sanction has already ended');
  end if;
  insert into nhur_private.moderation_actions(id,space_id,target_id,actor_id,kind,reason,expires_at)
    values(action_id,sid,target,account,sanction,nhur_private.catalog_text(item->'reason',1,500),until);
  if sanction in ('ban','kick') then
    delete from nhur_private.memberships where user_id=target and space_id=sid;
  end if;
  perform nhur_private.refresh_account(target);
  if sanction='hide_profile' then
    perform nhur_private.broadcast_feature('space:'||sid,'{}',
      jsonb_build_object('spaceProfiles',jsonb_build_array(sid||':'||target::text)));
  end if;
  perform nhur_private.refresh_space(sid);
end $$;

create function nhur_private.op_member_restore(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare applied nhur_private.moderation_actions%rowtype;
begin
  select a.* into applied from nhur_private.moderation_actions a
    where a.id=nhur_private.uuid_value(operation->'actionId') for update;
  perform nhur_private.require_allowed(applied.id is not null and
    nhur_private.has_permission(account,applied.space_id,nhur_private.sanction_permission(applied.kind)) and
    nhur_private.outranks(account,applied.target_id,applied.space_id),'Permission required');
  update nhur_private.moderation_actions set revoked_at=statement_timestamp(),revoked_by=account
    where id=applied.id and revoked_at is null;
  perform nhur_private.refresh_account(applied.target_id);
end $$;

-- ── Reading ─────────────────────────────────────────────────────────────────
create function nhur_private.role_json(r nhur_private.space_roles, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('id',r.id,'name',r.name,'color',r.color,'rank',r.rank,
    'permissions',to_jsonb(r.permissions),'customColor',r.custom_color,'background',r.background,'glow',r.glow,
    'publishGlobal',case when 'publish_global'=any(r.permissions) then true end,
    'memberIds',case when nhur_private.is_member(account,r.space_id) then coalesce(
      (select jsonb_agg(m.user_id::text order by m.user_id) from nhur_private.space_role_members m
        where m.space_id=r.space_id and m.role_id=r.id),'[]') else '[]'::jsonb end));
$$;
create or replace function nhur_private.space_json(s nhur_private.spaces, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',s.id,'name',s.name,'description',s.description,'category',s.category,'art',s.art,
      'accent',s.accent,'rules',s.rules,'visibility',s.visibility,
      'memberCount',(select count(*) from nhur_private.memberships m where m.space_id=s.id))
    || case when s.owner_id=account then jsonb_build_object('ownerId',account::text) else '{}'::jsonb end
    || case when s.presentation='{}' and roles.items is null then '{}'::jsonb else jsonb_build_object('presentation',
      jsonb_build_object('icon','◈','layout','list','welcome','','slowMode',0,'requireReview',false,'allowLinks',true)
      || s.presentation || jsonb_build_object('roles',coalesce(roles.items,'[]'))) end
    || case when staff.admins is null then '{}'::jsonb else jsonb_build_object('admins',staff.admins) end
    || case when staff.moderators is null then '{}'::jsonb else jsonb_build_object('moderators',staff.moderators) end
  from (select jsonb_agg(nhur_private.role_json(r,account) order by r.rank desc,r.created_at,r.id) as items
      from nhur_private.space_roles r where r.space_id=s.id) roles,
    -- Members see who answers for the Space. The owner appears to them as administration.
    (select jsonb_agg(t.user_id::text order by t.user_id) filter(where t.level='admin') as admins,
        jsonb_agg(t.user_id::text order by t.user_id) filter(where t.level='moderator') as moderators
      from (select user_id,level from nhur_private.space_staff where space_id=s.id
        union all select s.owner_id,'admin' where s.owner_id<>account) t
      where nhur_private.is_member(account,s.id)) staff;
$$;

-- ── Invitations ─────────────────────────────────────────────────────────────
-- They are managed by everyone who may invite, and stop working when who made them no longer may.
create or replace function nhur_private.lock_invitation_owner(space_key text, account uuid)
returns void language plpgsql set search_path='' as $$
begin
  perform s.id from nhur_private.spaces s join nhur_private.memberships m on m.space_id=s.id
    where s.id=space_key and m.user_id=account for update of s,m;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,space_key,'manage_invites'),'Permission required');
end $$;
create or replace function public.nhur_list_invitations(space_key text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  perform nhur_private.require_allowed(nhur_private.has_permission(auth.uid(),space_key,'manage_invites'),'Permission required');
  return (select coalesce(jsonb_agg(to_jsonb(q) order by q."createdAt" desc,q.id),'[]') from (
    select i.id,i.created_at as "createdAt",i.expires_at as "expiresAt",i.uses,i.max_uses as "maxUses"
    from nhur_private.space_invitations i where i.space_id=space_key and i.revoked_at is null
      and i.expires_at>now() and i.uses<i.max_uses order by i.created_at desc,i.id limit 20) q);
end $$;
create or replace function public.nhur_redeem_invitation(invite_code text)
returns text language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  token text := lower(btrim(invite_code));
  invitation nhur_private.space_invitations%rowtype;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if token is null or token !~ '^[0-9a-f]{64}$' then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
  select i.* into invitation from nhur_private.space_invitations i where i.token_hash=sha256(convert_to(token,'UTF8'));
  -- Same order of locks as revoking: Space and membership first, then the invitation.
  perform s.id from nhur_private.spaces s join nhur_private.memberships m on m.space_id=s.id
    where s.id=invitation.space_id and m.user_id=invitation.creator_id for share of s,m;
  if not nhur_private.has_permission(invitation.creator_id,invitation.space_id,'manage_invites')
  then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
  select i.* into invitation from nhur_private.space_invitations i where i.id=invitation.id for update;
  if not found then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
  if exists(select 1 from nhur_private.invitation_redemptions r where r.invitation_id=invitation.id and r.account_id=account) then
    -- Replaying an old success must not restore a membership that was removed.
    if not exists(select 1 from nhur_private.memberships m where m.space_id=invitation.space_id and m.user_id=account)
    then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
    return invitation.space_id;
  end if;
  if invitation.revoked_at is not null or invitation.expires_at<=clock_timestamp() or invitation.uses>=invitation.max_uses
  then raise exception 'Invitation unavailable' using errcode='NH404'; end if;
  insert into nhur_private.memberships(user_id,space_id) values(account,invitation.space_id) on conflict do nothing;
  if found then
    update nhur_private.space_invitations set uses=uses+1 where id=invitation.id;
  end if;
  -- Existing members can retry too, without taking a place.
  insert into nhur_private.invitation_redemptions(invitation_id,account_id) values(invitation.id,account);
  return invitation.space_id;
end $$;
commit;
