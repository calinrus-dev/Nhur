-- Profiles per Space, the profile card, Masks, follows, daily visits and reputation.
begin;

-- Everyone in a topic receives the same row. When a member must not see its author, the
-- topic only asks each reader to load again what it is allowed to see.
create function nhur_private.announce_space(space_key text, author uuid, upsert jsonb, remove jsonb)
returns void language plpgsql set search_path='' as $$
begin
  if exists(select 1 from nhur_private.blocks b join nhur_private.memberships m
      on m.space_id=space_key and m.user_id in (b.owner_id,b.blocked_id) and m.user_id<>author
      where author in (b.owner_id,b.blocked_id)) then
    perform nhur_private.refresh_space(space_key);
  else
    perform nhur_private.broadcast_feature('space:'||space_key,upsert,remove);
  end if;
end $$;

create or replace function nhur_private.profile_json(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select p.data || case when p.card='{}' then '{}'::jsonb else jsonb_build_object('card',p.card) end
  from nhur_private.profiles p where p.user_id=account;
$$;
-- Without a local picture the one of the account is shown.
create function nhur_private.space_profile_json(member nhur_private.memberships)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('userId',member.user_id::text,'spaceId',member.space_id,
      'name',coalesce(nhur_private.display_name(member.user_id,member.space_id,null),'Miembro'),
      'avatar',coalesce(l.avatar,p.card->>'photo'),'cover',coalesce(l.cover,p.card->>'cover'),
      'bio',coalesce(l.bio,''),'titles',coalesce(l.titles,'[]'),'joinedAt',nhur_private.iso_time(member.joined_at),
      'reputation',coalesce(l.reputation,0),'streak',coalesce(l.streak,0),
      'followerCount',(select count(*) from nhur_private.follows f where f.followed_id=member.user_id),
      'lastCheckIn',to_char(l.last_check_in,'YYYY-MM-DD'),'pinnedEntryIds',coalesce(l.pinned_entry_ids,'[]'))
    || case when l.theme is null then '{}'::jsonb else jsonb_build_object('theme',l.theme) end
  from (select 1) one
    left join nhur_private.space_profiles l on l.space_id=member.space_id and l.user_id=member.user_id
    left join nhur_private.profiles p on p.user_id=member.user_id;
$$;
create function nhur_private.profile_visible(account uuid, member nhur_private.memberships)
returns boolean language sql stable set search_path='' as $$
  select member.user_id=account or (not nhur_private.blocked_between(account,member.user_id)
    and (not nhur_private.is_restricted(member.user_id,member.space_id,array['hide_profile'])
      or nhur_private.has_permission(account,member.space_id,'hide_profiles')));
$$;
create function nhur_private.announce_profile(account uuid, space_key text)
returns void language plpgsql set search_path='' as $$
declare item jsonb;
begin
  select nhur_private.space_profile_json(m) into item from nhur_private.memberships m
    where m.user_id=account and m.space_id=space_key;
  if item is null then return; end if;
  if nhur_private.is_restricted(account,space_key,array['hide_profile']) then
    perform nhur_private.refresh_space(space_key);
  else
    perform nhur_private.announce_space(space_key,account,
      jsonb_build_object('spaceProfiles',jsonb_build_array(item)),'{}');
  end if;
end $$;

create function nhur_private.op_profile_card(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare item jsonb := operation->'card';
begin
  perform nhur_private.require_fields(item,array['photo','cover','theme','pronouns','status','links','pinnedEntryIds']);
  if item ? 'photo' then perform nhur_private.picture_value(item->'photo'); end if;
  if item ? 'cover' then perform nhur_private.picture_value(item->'cover'); end if;
  if item ? 'theme' then perform nhur_private.theme_value(item->'theme'); end if;
  if item ? 'pronouns' then perform nhur_private.catalog_text(item->'pronouns',0,40); end if;
  if item->>'status' is not null then
    perform nhur_private.require_fields(item->'status',array['emoji','text']);
    perform nhur_private.catalog_text(item->'status'->'emoji',0,16);
    perform nhur_private.catalog_text(item->'status'->'text',0,120);
  end if;
  if item ? 'links' then perform nhur_private.link_list(item->'links',10); end if;
  if item ? 'pinnedEntryIds' then perform nhur_private.entry_id_list(item->'pinnedEntryIds',12); end if;
  update nhur_private.profiles set card=item,updated_at=now() where user_id=account;
end $$;

create function nhur_private.op_space_profile_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  patch jsonb := operation->'patch';
begin
  perform nhur_private.require_fields(patch,array['name','avatar','cover','bio','theme','pinnedEntryIds']);
  perform nhur_private.require_allowed(nhur_private.can_write_space(account,sid),'Membership required');
  if patch ? 'pinnedEntryIds' then perform nhur_private.entry_id_list(patch->'pinnedEntryIds',12); end if;
  insert into nhur_private.space_profiles(space_id,user_id) values(sid,account) on conflict do nothing;
  update nhur_private.space_profiles l set
    name=case when patch ? 'name' then nullif(btrim(nhur_private.catalog_text(patch->'name',0,40)),'') else l.name end,
    avatar=case when patch ? 'avatar' then nhur_private.picture_value(patch->'avatar') else l.avatar end,
    cover=case when patch ? 'cover' then nhur_private.picture_value(patch->'cover') else l.cover end,
    bio=case when patch ? 'bio' then nhur_private.catalog_text(patch->'bio',0,2000) else l.bio end,
    theme=case when patch ? 'theme' then nhur_private.theme_value(patch->'theme') else l.theme end,
    pinned_entry_ids=coalesce(patch->'pinnedEntryIds',l.pinned_entry_ids),
    updated_at=now()
  where l.space_id=sid and l.user_id=account;
  perform nhur_private.announce_profile(account,sid);
end $$;

-- ── Masks ───────────────────────────────────────────────────────────────────
create function nhur_private.mask_json(m nhur_private.masks)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',m.id::text,'ownerId',m.owner_id::text,'spaceId',m.space_id,'name',m.name,
      'tagline',m.tagline,'avatar',m.avatar,'cover',m.cover,'color',m.color,'sections',m.sections,
      'updatedAt',nhur_private.iso_time(m.updated_at))
    || case when m.archived then '{"archived":true}'::jsonb else '{}'::jsonb end;
$$;
create or replace function nhur_private.mask_for_message(account uuid, space text, mask_id uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',m.id::text,'name',m.name,'avatar',m.avatar,'color',m.color)
  from nhur_private.masks m where m.id=mask_id and m.owner_id=account and m.space_id=space and not m.archived;
$$;
create function nhur_private.op_mask_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'mask';
  key uuid;
  sid text;
  saved nhur_private.masks%rowtype;
begin
  perform nhur_private.require_fields(item,array['id','ownerId','spaceId','name','tagline','avatar','cover','color',
    'sections','archived','updatedAt']);
  key := nhur_private.uuid_value(item->'id');
  sid := nhur_private.key_value(item->'spaceId');
  perform nhur_private.require_allowed(item->>'ownerId'=account::text,'Author mismatch');
  perform nhur_private.require_allowed(nhur_private.can_write_space(account,sid),'Membership required');
  perform pg_advisory_xact_lock(hashtextextended('nhur:masks:'||account::text,0));
  perform nhur_private.require_valid(exists(select 1 from nhur_private.masks m where m.id=key)
    or (select count(*) from nhur_private.masks m where m.owner_id=account and m.space_id=sid)<50,'Mask limit reached');
  insert into nhur_private.masks as m(id,owner_id,space_id,name,tagline,avatar,cover,color,sections,archived)
    values(key,account,sid,nhur_private.catalog_text(item->'name',1,60),nhur_private.catalog_text(item->'tagline',0,160),
      nhur_private.picture_value(item->'avatar'),nhur_private.picture_value(item->'cover'),
      nhur_private.hex_value(item->'color'),nhur_private.mask_sections(item->'sections'),
      case when item ? 'archived' then nhur_private.flag_value(item->'archived') else false end)
    on conflict(id) do update set name=excluded.name,tagline=excluded.tagline,avatar=excluded.avatar,cover=excluded.cover,
      color=excluded.color,sections=excluded.sections,archived=excluded.archived,updated_at=now()
      where m.owner_id=account and m.space_id=sid
    returning * into saved;
  perform nhur_private.require_allowed(saved.id is not null,'Mask of another account');
  perform nhur_private.announce_space(sid,account,
    case when saved.archived then '{}' else jsonb_build_object('masks',jsonb_build_array(nhur_private.mask_json(saved))) end,
    case when saved.archived then jsonb_build_object('masks',jsonb_build_array(key::text)) else '{}' end);
end $$;
create function nhur_private.op_mask_remove(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare gone nhur_private.masks%rowtype;
begin
  select m.* into gone from nhur_private.masks m where m.id=nhur_private.uuid_value(operation->'maskId') for update;
  if not found then return; end if;
  perform nhur_private.require_allowed(gone.owner_id=account,'Mask of another account');
  -- Messages keep the name and look the character had when it spoke.
  delete from nhur_private.masks where id=gone.id;
  perform nhur_private.broadcast_feature('space:'||gone.space_id,'{}',
    jsonb_build_object('masks',jsonb_build_array(gone.id::text)));
end $$;

create function nhur_private.op_follow(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target uuid := nhur_private.uuid_value(operation->'userId');
  following boolean := nhur_private.flag_value(operation->'on');
begin
  perform nhur_private.require_valid(target<>account,'Invalid account');
  if following then
    perform nhur_private.require_allowed(not nhur_private.blocked_between(account,target),'Account unavailable');
    perform nhur_private.require_valid(
      (select count(*) from nhur_private.follows f where f.follower_id=account)<2000,'Follow limit reached');
    insert into nhur_private.follows(follower_id,followed_id) values(account,target) on conflict do nothing;
  else
    delete from nhur_private.follows where follower_id=account and followed_id=target;
  end if;
end $$;

-- ── Reputation ──────────────────────────────────────────────────────────────
-- Taking part gives a little, up to a daily amount, so writing more never replaces coming back.
create function nhur_private.earn_reputation(account uuid, space_key text, points integer)
returns void language plpgsql set search_path='' as $$
declare today date := (statement_timestamp() at time zone 'UTC')::date;
begin
  if not exists(select 1 from nhur_private.memberships m where m.user_id=account and m.space_id=space_key) then return; end if;
  insert into nhur_private.space_profiles as l(space_id,user_id,reputation,earned_on,earned)
    values(space_key,account,points,today,points)
    on conflict(space_id,user_id) do update set
      reputation=l.reputation+least(points,40-case when l.earned_on=today then l.earned else 0 end),
      earned=least(40,points+case when l.earned_on=today then l.earned else 0 end),
      earned_on=today
    where l.earned_on is distinct from today or l.earned<40;
end $$;

create function nhur_private.op_check_in(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  visit date;
  today date := (statement_timestamp() at time zone 'UTC')::date;
begin
  visit := (nhur_private.moment_value(to_jsonb(nhur_private.text_value(operation->'day',10,10)||'T00:00:00Z'))
    at time zone 'UTC')::date;
  -- A local calendar day is at most one away from the server's.
  perform nhur_private.require_valid(visit between today-1 and today+1,'Day out of range');
  perform nhur_private.require_allowed(nhur_private.can_write_space(account,sid),'Membership required');
  insert into nhur_private.space_profiles(space_id,user_id) values(sid,account) on conflict do nothing;
  -- One visit per day: repeating it, or going back in time, changes nothing.
  update nhur_private.space_profiles l set
    streak=case when l.last_check_in=visit-1 then l.streak+1 else 1 end,
    reputation=l.reputation+nhur_private.check_in_reward(case when l.last_check_in=visit-1 then l.streak+1 else 1 end),
    last_check_in=visit
  where l.space_id=sid and l.user_id=account and (l.last_check_in is null or l.last_check_in<visit);
  if found then perform nhur_private.announce_profile(account,sid); end if;
end $$;
create function nhur_private.check_in_reward(streak integer)
returns integer language sql immutable set search_path='' as $$ select 5+least(streak-1,10); $$;
commit;
