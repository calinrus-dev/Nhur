-- Private groups: a conversation for up to 30 people, outside any Space.
-- A group is a Channel without a Space, so its messages, reactions, pins, files and history are the ones of a Channel.
-- Its messages go to the topic of each member, like directs, with only what that person may read.
begin;

alter table nhur_private.channels alter column space_id drop not null;
create table nhur_private.group_members (
  channel_id text not null references nhur_private.channels(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Whoever has been in it longest owns it.
  seat bigint generated always as identity,
  primary key(channel_id,user_id)
);
create index group_members_account on nhur_private.group_members(user_id);
create unique index group_members_order on nhur_private.group_members(channel_id,seat);
alter table nhur_private.group_members enable row level security;
revoke all on nhur_private.group_members from public, anon, authenticated;

create function nhur_private.group_owner(group_key text)
returns uuid language sql stable set search_path='' as $$
  select g.user_id from nhur_private.group_members g where g.channel_id=group_key order by g.seat limit 1;
$$;
create function nhur_private.refresh_group(group_key text)
returns void language sql set search_path='' as $$
  select nhur_private.refresh_account(g.user_id) from nhur_private.group_members g where g.channel_id=group_key;
$$;
-- What was said goes with the last person, also when an account is deleted.
create function nhur_private.drop_empty_group() returns trigger
language plpgsql set search_path='' as $$
begin
  delete from nhur_private.channels c where c.id=old.channel_id
    and not exists(select 1 from nhur_private.group_members g where g.channel_id=c.id);
  return null;
end $$;
create trigger drop_empty_group after delete on nhur_private.group_members
  for each row execute function nhur_private.drop_empty_group();

-- ── Access ──────────────────────────────────────────────────────────────────
create or replace function nhur_private.can_read_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.group_members g where g.channel_id=channel_key and g.user_id=account)
    or exists(select 1 from nhur_private.channels c join nhur_private.spaces s on s.id=c.space_id where c.id=channel_key
    and nhur_private.is_member(account,c.space_id)
    and (greatest(s.minimum_age,c.minimum_age)=0
      or nhur_private.reaches_place(account,s.owner_id,greatest(s.minimum_age,c.minimum_age)))
    and (c.archived_at is null or nhur_private.has_permission(account,c.space_id,'delete_channels'))
    and (c.access='open'
      or exists(select 1 from nhur_private.channel_members m where m.channel_id=c.id and m.user_id=account)
      or nhur_private.role_opens_channel(account,c.id,false)
      or nhur_private.has_permission(account,c.space_id,'view_private_channels')));
$$;
create or replace function nhur_private.can_write_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.channels c where c.id=channel_key and c.archived_at is null
    and nhur_private.can_read_channel(account,c.id)
    and (c.space_id is null or nhur_private.can_write_space(account,c.space_id))
    and (c.space_id is null
      or nhur_private.is_channel_staff(account,c.space_id)
      or nhur_private.role_opens_channel(account,c.id,true)
      or (c.kind<>'announcements'
        and not exists(select 1 from nhur_private.channel_role_access a where a.channel_id=c.id))));
$$;
-- Whether one account can write to another: they already talk, or that one takes messages from its Spaces.
create function nhur_private.reaches_direct(account uuid, peer uuid)
returns boolean language sql stable set search_path='' as $$
  select account<>peer and not nhur_private.blocked_between(account,peer) and not nhur_private.is_refused(peer)
    and coalesce(p.policy,'existing')<>'closed' and (
      exists(select 1 from nhur_private.direct_threads t
        where t.first_user=least(account,peer) and t.second_user=greatest(account,peer))
      or (coalesce(p.policy,'existing')='shared' and exists(select 1 from nhur_private.memberships a
        join nhur_private.memberships b using(space_id) where a.user_id=account and b.user_id=peer)))
  from (select 1) one left join nhur_private.direct_preferences p on p.user_id=peer;
$$;
create or replace function nhur_private.op_direct_message(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  peer uuid := (operation->>'peerId')::uuid;
  content jsonb;
  reply uuid;
  mentioned uuid[];
  author text;
begin
  if operation - array['type','peerId','messageId','body','createdAt','kind','roll','replyTo','mentions','bubble','rating'] <> '{}'::jsonb
  then raise exception 'Invalid direct message fields' using errcode='22023'; end if;
  if peer is null or peer=account then raise exception 'Direct conversation unavailable' using errcode='42501'; end if;
  content := nhur_private.message_content(operation);
  perform nhur_private.direct_text(content->>'body',account,peer);
  perform nhur_private.lock_direct(account,peer);
  if not nhur_private.reaches_direct(account,peer) then raise exception 'Direct conversation unavailable' using errcode='42501'; end if;
  insert into nhur_private.direct_threads(first_user,second_user,last_at)
    values(least(account,peer),greatest(account,peer),now())
    on conflict(first_user,second_user) do update
      set last_at=greatest(nhur_private.direct_threads.last_at,excluded.last_at);
  select r.id into reply from nhur_private.direct_messages r where 'dmmsg:'||r.id::text=operation->'replyTo'->>'id'
    and least(r.sender_id,r.recipient_id)=least(account,peer)
    and greatest(r.sender_id,r.recipient_id)=greatest(account,peer) and r.deleted_at is null;
  if jsonb_typeof(operation->'mentions')='array' then
    select array_agg(p) into mentioned from unnest(array[account,peer]) p
      where p::text in (select jsonb_array_elements_text(operation->'mentions'));
  end if;
  select nullif(p.data->>'name','') into author from nhur_private.profiles p where p.user_id=account;
  insert into nhur_private.direct_messages(id,sender_id,recipient_id,author_name,body,kind,reply_to,roll,mentions,bubble,rating)
    values(nhur_private.catalog_id(operation->'messageId')::uuid,account,peer,coalesce(author,'Miembro'),
      content->>'body',content->>'kind',reply,content->'roll',coalesce(mentioned,'{}'),content->>'bubble',
      nhur_private.authored_rating(account,operation->'rating'));
end $$;

-- ── Operations ──────────────────────────────────────────────────────────────
create function nhur_private.op_group_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'group';
  key text;
  label text;
  people uuid[];
  removed uuid[];
begin
  perform nhur_private.require_fields(operation,array['type','group']);
  perform nhur_private.require_fields(item,array['id','name','memberIds']);
  key := nhur_private.uuid_value(item->'id')::text;
  label := btrim(nhur_private.catalog_text(item->'name',1,60));
  select coalesce(array_agg(p.person order by p.place),'{}') into people from (
    select nhur_private.uuid_value(value) as person,min(position) as place
    from jsonb_array_elements(nhur_private.list_value(item->'memberIds',30)) with ordinality list(value,position) group by 1) p
    where p.person<>account;
  perform nhur_private.require_valid(cardinality(people)<30,'Group too large');
  perform pg_advisory_xact_lock(hashtextextended('nhur:group:'||key,0));
  if not exists(select 1 from nhur_private.channels c where c.id=key) then
    perform nhur_private.require_valid(cardinality(people)>=2,'A group needs more people');
    perform nhur_private.require_valid(
      (select count(*) from nhur_private.group_members g where g.user_id=account)<200,'Group limit reached');
    insert into nhur_private.channels(id,name,description,access) values(key,label,'','invite');
    insert into nhur_private.group_members(channel_id,user_id) values(key,account);
  end if;
  perform nhur_private.require_allowed(nhur_private.group_owner(key)=account,'Only its owner changes a group');
  -- Nobody is brought in by someone who could not write to them.
  perform nhur_private.require_allowed(not exists(select 1 from unnest(people) p where not nhur_private.reaches_direct(account,p)
    and not exists(select 1 from nhur_private.group_members g where g.channel_id=key and g.user_id=p)),'Someone does not take your messages');
  update nhur_private.channels set name=label where id=key;
  with gone as (delete from nhur_private.group_members g
    where g.channel_id=key and g.user_id<>account and g.user_id<>all(people) returning g.user_id)
  select array_agg(user_id) into removed from gone;
  insert into nhur_private.group_members(channel_id,user_id)
    select key,p.person from unnest(people) with ordinality p(person,place) order by p.place on conflict do nothing;
  perform nhur_private.refresh_group(key);
  perform nhur_private.refresh_account(person) from unnest(removed) person;
end $$;
create function nhur_private.op_group_leave(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare key text := nhur_private.uuid_value(operation->'groupId')::text;
begin
  perform nhur_private.require_fields(operation,array['type','groupId']);
  -- What this person said stays with the rest.
  delete from nhur_private.group_members where channel_id=key and user_id=account;
  perform nhur_private.refresh_account(account);
  perform nhur_private.refresh_group(key);
end $$;
create or replace function nhur_private.op_message(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'message';
  cid text := nhur_private.text_value(item->'channelId',1,128);
  sid text;
  content jsonb;
  spoken jsonb;
  reply uuid;
  mentioned uuid[];
begin
  if item->>'authorId' is distinct from account::text then raise exception 'Author mismatch' using errcode='42501'; end if;
  select c.space_id into sid from nhur_private.channels c where c.id=cid;
  if not found or (sid is not null and not exists(select 1 from nhur_private.memberships where user_id=account and space_id=sid))
  then raise exception 'Membership required' using errcode='42501'; end if;
  if not nhur_private.can_write_channel(account,cid) then
    raise exception 'Channel is read only for this account' using errcode='42501';
  end if;
  content := nhur_private.message_content(item);
  if jsonb_typeof(item->'mask')='object' then
    spoken := nhur_private.mask_for_message(account,sid,nhur_private.catalog_id(item->'mask'->'id')::uuid);
    if spoken is null then raise exception 'Mask unavailable' using errcode='42501'; end if;
  end if;
  perform nhur_private.message_rules(account,cid,jsonb_build_object('kind',content->'kind','body',content->'body',
    'masked',spoken is not null,'edited',false));
  -- A quoted message or a person that is gone should not lose the text that was written.
  select r.id into reply from nhur_private.messages r where r.id::text=item->'replyTo'->>'id' and r.channel_id=cid
    and r.deleted_at is null and not nhur_private.blocked_between(account,r.author_id);
  if jsonb_typeof(item->'mentions')='array' then
    if jsonb_array_length(item->'mentions')>50 then raise exception 'Too many mentions' using errcode='22023'; end if;
    select array_agg(m.user_id) into mentioned from (
      select k.user_id from nhur_private.memberships k where k.space_id=sid
      union all select g.user_id from nhur_private.group_members g where g.channel_id=cid) m
      where m.user_id::text in (select jsonb_array_elements_text(item->'mentions'));
  end if;
  insert into nhur_private.messages(id,channel_id,author_id,author_name,body,kind,mask,reply_to,roll,mentions,bubble,rating)
  values((item->>'id')::uuid,cid,account,nhur_private.display_name(account,sid,cid),content->>'body',content->>'kind',
    spoken,reply,content->'roll',coalesce(mentioned,'{}'),content->>'bubble',
    nhur_private.authored_rating(account,item->'rating'));
end $$;
create or replace function nhur_private.op_message_pin(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target nhur_private.messages%rowtype;
  direct nhur_private.direct_messages%rowtype;
  sid text;
  used integer;
begin
  if jsonb_typeof(operation->'on') is distinct from 'boolean'
  then raise exception 'Invalid pin' using errcode='22023'; end if;
  if operation->>'messageId' like 'dmmsg:%' then
    direct := nhur_private.readable_direct(account,operation->'messageId');
    perform nhur_private.lock_direct(direct.sender_id,direct.recipient_id);
    select count(*) into used from nhur_private.message_pins p join nhur_private.direct_messages d on d.id=p.direct_id
      where least(d.sender_id,d.recipient_id)=least(direct.sender_id,direct.recipient_id)
        and greatest(d.sender_id,d.recipient_id)=greatest(direct.sender_id,direct.recipient_id);
  else
    target := nhur_private.readable_message(account,operation->'messageId');
    select c.space_id into sid from nhur_private.channels c where c.id=target.channel_id for no key update;
    if operation->>'channelId' is distinct from target.channel_id or not
       (coalesce(nhur_private.group_owner(target.channel_id)=account,false) or nhur_private.has_permission(account,sid,'manage_channels') or nhur_private.has_permission(account,sid,'delete_messages'))
    then raise exception 'Permission required' using errcode='42501'; end if;
    select count(*) into used from nhur_private.message_pins p join nhur_private.messages m on m.id=p.message_id
      where m.channel_id=target.channel_id;
  end if;
  if not (operation->>'on')::boolean then
    delete from nhur_private.message_pins p where p.message_id=target.id or p.direct_id=direct.id;
    return;
  end if;
  if used>=50 then raise exception 'Pin limit reached' using errcode='22023'; end if;
  insert into nhur_private.message_pins(message_id,direct_id,pinned_by) values(target.id,direct.id,account)
    on conflict do nothing;
end $$;
create or replace function nhur_private.guard_reaction() returns trigger
language plpgsql set search_path='' as $$
declare room nhur_private.channels%rowtype;
begin
  select c.* into room from nhur_private.channels c join nhur_private.messages m on m.channel_id=c.id where m.id=new.message_id;
  perform nhur_private.require_allowed(room.archived_at is null and (room.space_id is null or nhur_private.can_write_space(new.user_id,room.space_id))
    and (nhur_private.channel_features(room)->>'reactions')::boolean,'Reactions are not available here');
  return new;
end $$;

-- ── Topics ──────────────────────────────────────────────────────────────────
create function nhur_private.send_group(m nhur_private.messages)
returns void language sql set search_path='' as $$
  select nhur_private.broadcast('user:'||g.user_id::text,'direct',
    jsonb_build_object('message',nhur_private.message_json(m,g.user_id)))
  from nhur_private.group_members g where g.channel_id=m.channel_id and not nhur_private.blocked_between(g.user_id,m.author_id);
$$;
create function nhur_private.is_group(channel_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.channels c where c.id=channel_key and c.space_id is null);
$$;
create or replace function nhur_private.announce_message() returns trigger
language plpgsql set search_path='' as $$
declare topic text := 'channel:'||new.channel_id;
begin
  if nhur_private.is_group(new.channel_id) then
    perform nhur_private.send_group(new);
  elsif nhur_private.message_restricted(new) then
    perform nhur_private.broadcast(topic,'refresh','{}');
  elsif tg_op='INSERT' then
    perform nhur_private.broadcast(topic,'message',jsonb_build_object('message',nhur_private.message_json(new)));
  else
    perform nhur_private.broadcast(topic,'message_patch',jsonb_build_object('id',new.id::text,'patch',
      jsonb_strip_nulls(jsonb_build_object('body',new.body,'editedAt',nhur_private.iso_time(new.edited_at),
        'deletedAt',nhur_private.iso_time(new.deleted_at),'deletedBy',case when new.withdrawn then 'team' end))));
  end if;
  return null;
end $$;
create or replace function nhur_private.announce_reactions() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.broadcast('channel:'||m.channel_id,'message_patch',jsonb_build_object('id',m.id::text,
      'patch',jsonb_build_object('reactions',nhur_private.reactions_json(m.id,null))))
    from nhur_private.messages m
    where m.id in (select c.message_id from changed c) and m.deleted_at is null and not nhur_private.is_group(m.channel_id);
  perform nhur_private.send_group(m) from nhur_private.messages m
    where m.id in (select c.message_id from changed c) and m.deleted_at is null and nhur_private.is_group(m.channel_id);
  perform nhur_private.send_direct(d) from nhur_private.direct_messages d
    where d.id in (select c.direct_id from changed c) and d.deleted_at is null;
  return null;
end $$;
create or replace function nhur_private.announce_pin() returns trigger
language plpgsql set search_path='' as $$
declare
  pin nhur_private.message_pins := case when tg_op='INSERT' then new else old end;
  audience record;
begin
  -- A reader without an account id gets the Channel form of the pin.
  for audience in
    select 'channel:'||m.channel_id as topic, null::uuid as account from nhur_private.messages m where m.id=pin.message_id
      and not nhur_private.is_group(m.channel_id)
    union all select 'user:'||g.user_id::text, g.user_id from nhur_private.messages m
      join nhur_private.group_members g on g.channel_id=m.channel_id where m.id=pin.message_id
    union all select 'user:'||person::text, person from nhur_private.direct_messages d,
      unnest(array[d.sender_id,d.recipient_id]) person where d.id=pin.direct_id
  loop
    perform nhur_private.broadcast_feature(audience.topic,
      case when tg_op='INSERT' then jsonb_build_object('pins',jsonb_build_array(nhur_private.pin_json(pin,audience.account)))
        else '{}' end,
      case when tg_op='DELETE' then jsonb_build_object('pins',
        jsonb_build_array(coalesce(pin.message_id::text,'dmmsg:'||pin.direct_id::text))) else '{}' end);
  end loop;
  return null;
end $$;
create or replace function nhur_private.announce_channels() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.broadcast('space:'||c.space_id,'refresh','{}') 
    from (select distinct space_id from changed where space_id is not null) c;
  return null;
end $$;
create or replace function nhur_private.op_content_rate(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target jsonb := operation->'target';
  sort text;
  key uuid;
  direct boolean;
  author uuid;
  sid text;
  room text;
  kept jsonb;
  wanted jsonb := nhur_private.rating_value(operation->'rating');
begin
  perform nhur_private.require_fields(operation,array['type','target','rating','at']);
  perform nhur_private.require_fields(target,array['kind','id']);
  sort := nhur_private.option_value(target->'kind',array['entry','wiki','mask','message']);
  direct := sort='message' and coalesce(target->>'id' like 'dmmsg:%',false);
  key := nhur_private.uuid_value(case when direct then to_jsonb(substr(target->>'id',7)) else target->'id' end);
  if sort='entry' then
    select e.author_id,e.space_id,e.rating into author,sid,kept from nhur_private.entries e
      where e.id=key and nhur_private.can_read_entry(account,e.id) for no key update;
  elsif sort='wiki' then
    select p.author_id,p.space_id,p.rating into author,sid,kept from nhur_private.wiki_pages p
      where p.id=key and nhur_private.can_read_wiki(account,p.id) for no key update;
  elsif sort='mask' then
    select m.owner_id,m.space_id,m.rating into author,sid,kept from nhur_private.masks m
      where m.id=key and nhur_private.can_read_space(m.space_id,account) for no key update;
  elsif direct then
    select d.sender_id,d.rating into author,kept from nhur_private.direct_messages d
      where d.id=key and d.deleted_at is null and d.sender_id=account for no key update;
  else
    select m.author_id,c.space_id,m.channel_id,m.rating into author,sid,room,kept from nhur_private.messages m
      join nhur_private.channels c on c.id=m.channel_id
      where m.id=key and m.deleted_at is null and nhur_private.can_read_channel(account,m.channel_id) for no key update of m;
  end if;
  perform nhur_private.require_allowed(found and nhur_private.can_respond(account,sid),'Not available');
  if author is not distinct from account then
    perform nhur_private.require_allowed(not nhur_private.is_minor(account)
      or nhur_private.reaches_age(account,nhur_private.rated_age(wanted)),'Rating above your own age');
    -- Its author can make it stricter, not milder.
    perform nhur_private.require_allowed(not coalesce(kept ? 'team',false) or nhur_private.covers_rating(wanted,kept),
      'Marked by the team');
    if kept ? 'team' then wanted := wanted||'{"team":true}'; end if;
  else
    perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,case sort when 'entry' then 'hide_entries'
      when 'wiki' then 'review_entries' when 'mask' then 'hide_profiles' else 'delete_messages' end)
      and nhur_private.outranks(account,author,sid),'Permission required');
    wanted := wanted||'{"team":true}';
  end if;
  if sort='entry' then
    update nhur_private.entries set rating=wanted where id=key;
  elsif sort='wiki' then
    -- Also the approved text that everybody reads while an edit waits.
    update nhur_private.wiki_pages p set rating=wanted,published=case when p.published is null or wanted is null
      then p.published-'rating' else p.published||jsonb_build_object('rating',wanted) end where p.id=key;
  elsif sort='mask' then
    update nhur_private.masks set rating=wanted where id=key;
  elsif direct then
    update nhur_private.direct_messages set rating=wanted where id=key;
    perform nhur_private.refresh_account(p.person) from nhur_private.direct_messages d,
      unnest(array[d.sender_id,d.recipient_id]) p(person) where d.id=key;
    return;
  else
    -- The answers that quote it change with it.
    update nhur_private.messages set rating=wanted where id=key;
    perform nhur_private.broadcast('channel:'||room,'refresh','{}');
    perform nhur_private.refresh_group(room);
    return;
  end if;
  if sid is null then perform nhur_private.refresh_account(account); else perform nhur_private.refresh_space(sid); end if;
end $$;

-- ── Reading ─────────────────────────────────────────────────────────────────
-- `conversations` of the client: its groups, with the people in the order they arrived.
create function nhur_private.groups_json(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'name',c.name,'description','','spaceId',null,'channelId',null,
      'kind','text','access','private','ownerId',nhur_private.group_owner(c.id)::text,
      'participantIds',(select jsonb_agg(g.user_id::text order by g.seat) from nhur_private.group_members g where g.channel_id=c.id))
      order by c.name,c.id),'[]')
  from nhur_private.channels c join nhur_private.group_members mine on mine.channel_id=c.id and mine.user_id=account;
$$;
create or replace function nhur_private.community_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  readable text[];
  contacts jsonb;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  insert into nhur_private.profiles(user_id) values(account) on conflict do nothing;
  select coalesce(array_agg(c.id),'{}') into readable from nhur_private.channels c
    join nhur_private.memberships m on m.space_id=c.space_id and m.user_id=account
    where nhur_private.can_read_channel(account,c.id);
  readable := readable || array(select g.channel_id from nhur_private.group_members g where g.user_id=account);
  with history as (
    select case when t.first_user=account then t.second_user else t.first_user end as peer, t.last_at
    from nhur_private.direct_threads t where account in (t.first_user,t.second_user)
  ), shared as (
    select distinct b.user_id as peer, true as open from nhur_private.memberships a join nhur_private.memberships b using(space_id)
    join nhur_private.direct_preferences p on p.user_id=b.user_id and p.policy='shared'
    where a.user_id=account and b.user_id<>account
  ), mates as (
    -- Their names are needed to read a group, even without being able to write to them.
    select distinct b.user_id as peer from nhur_private.group_members a join nhur_private.group_members b using(channel_id)
    where a.user_id=account and b.user_id<>account
  ), visible as (
    select peer, h.last_at, coalesce(nullif(p.data->>'name',''),'Miembro') as name,
      coalesce(d.policy,'existing')<>'closed' and (h.last_at is not null or coalesce(s.open,false)) as writable
    from history h full join shared s using(peer) full join mates g using(peer)
    left join nhur_private.profiles p on p.user_id=peer
    left join nhur_private.direct_preferences d on d.user_id=peer
    where not nhur_private.blocked_between(account,peer)
    order by h.last_at desc nulls last, peer limit 500
  )
  select coalesce(jsonb_agg(jsonb_build_object('userId',peer,'name',name,'canSend',writable,'hasHistory',last_at is not null)
    order by last_at desc nulls last, peer),'[]') into contacts from visible;

  return jsonb_build_object(
    'profile',nhur_private.profile_json(account),
    'spaces',coalesce((select jsonb_agg(nhur_private.space_json(s,account) order by s.name,s.id)
      from nhur_private.spaces s where nhur_private.can_read_space(s.id,account)),'[]'),
    'channels',coalesce((select jsonb_agg(nhur_private.channel_json(c) order by c.name,c.id)
      from nhur_private.channels c where c.space_id is not null and nhur_private.channel_listed(c,account)),'[]'),
    'memberships',coalesce((select jsonb_agg(m.space_id) from nhur_private.memberships m where m.user_id=account),'[]'),
    'blocked',coalesce((select jsonb_agg(b.blocked_id::text) from nhur_private.blocks b where b.owner_id=account),'[]'),
    'blockedAccounts',coalesce((select jsonb_agg(jsonb_build_object('userId',b.blocked_id::text,'name',b.display_label)
      order by b.blocked_id) from nhur_private.blocks b where b.owner_id=account and b.display_label is not null),'[]'),
    'directPolicy',coalesce((select p.policy from nhur_private.direct_preferences p where p.user_id=account),'existing'),
    'directContacts',contacts,
    'entries',coalesce((select jsonb_agg(nhur_private.entry_json(e,account) order by e.created_at desc) from (
      select e.* from nhur_private.entries e
      where not nhur_private.blocked_between(account,e.author_id) and nhur_private.entry_listed(e,account)
      order by e.created_at desc limit 200) e),'[]'),
    'messages',coalesce((select jsonb_agg(nhur_private.message_json(c,account) order by c.created_at,c.id) from (
        select m.* from nhur_private.messages m
        where m.channel_id=any(readable) and not nhur_private.blocked_between(account,m.author_id)
        order by m.created_at desc,m.id desc limit 500) c),'[]')
      || coalesce((select jsonb_agg(nhur_private.direct_message_json(d,account) order by d.created_at,d.id) from (
        select m.* from nhur_private.direct_messages m
        where account in (m.sender_id,m.recipient_id) and not nhur_private.blocked_between(m.sender_id,m.recipient_id)
        order by m.created_at desc,m.id desc limit 500) d),'[]')
  );
end $$;
create or replace function nhur_private.all_features(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select nhur_private.community_features() || jsonb_build_object('entryFolders',nhur_private.folders_json(account),
    'careReports',nhur_private.care_reports_json(account),'conversations',nhur_private.groups_json(account));
$$;

insert into nhur_private.operation_kinds(kind,per_minute) values ('group_save',20),('group_leave',20);
revoke all on all functions in schema nhur_private from public, anon, authenticated;
commit;
