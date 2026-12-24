-- Channel settings, order, groups, access and the rules each message must meet.
begin;

create function nhur_private.channel_features(c nhur_private.channels)
returns jsonb language sql stable set search_path='' as $$
  select '{"masks":"optional","dice":true,"media":true,"links":true,"reactions":true}'::jsonb || coalesce(c.features,'{}');
$$;

-- Replaces the owner-only handler: whoever manages Channels can open one.
create function nhur_private.op_create_channel(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'channel';
  sid text;
  cid text;
begin
  if jsonb_typeof(item) is distinct from 'object' then raise exception 'Invalid channel fields' using errcode='22023'; end if;
  perform nhur_private.require_valid(item - array['id','spaceId','name','description']='{}'::jsonb and
    operation - array['type','channel']='{}'::jsonb,'Invalid channel fields');
  sid := nhur_private.catalog_text(item->'spaceId',1,128);
  cid := nhur_private.catalog_id(item->'id');
  perform nhur_private.require_valid(cid<>sid,'Invalid catalog identifier');
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_channels'),
    'Owner membership required, or a role that manages Channels');
  perform nhur_private.require_valid(
    (select count(*) from nhur_private.channels c where c.space_id=sid)<100,'Channel limit reached');
  insert into nhur_private.channels(id,space_id,name,description)
    values(cid,sid,nhur_private.catalog_text(item->'name',1,60),nhur_private.catalog_text(item->'description',0,240));
end $$;

create function nhur_private.op_channel_update(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  cid text := nhur_private.key_value(operation->'channelId');
  patch jsonb := operation->'patch';
  sid text;
  item jsonb;
  decoration jsonb := '{}';
begin
  perform nhur_private.require_fields(operation,array['type','channelId','patch']);
  perform nhur_private.require_fields(patch,array['name','description','access','accent','customColor','kind','groupId',
    'position','icon','cover','topic','rules','theme','slowMode','roleAccess','features']);
  select c.space_id into sid from nhur_private.channels c where c.id=cid for update;
  perform nhur_private.require_allowed(coalesce(nhur_private.has_permission(account,sid,'manage_channels'),false),
    'Permission required');
  if patch ? 'icon' then decoration := decoration || jsonb_build_object('icon',nhur_private.catalog_text(patch->'icon',0,40)); end if;
  if patch ? 'cover' then decoration := decoration || jsonb_build_object('cover',nhur_private.picture_value(patch->'cover')); end if;
  if patch ? 'topic' then decoration := decoration || jsonb_build_object('topic',nhur_private.catalog_text(patch->'topic',0,500)); end if;
  if patch ? 'rules' then decoration := decoration || jsonb_build_object('rules',nhur_private.catalog_text(patch->'rules',0,4000)); end if;
  if patch ? 'theme' then decoration := decoration || jsonb_build_object('theme',nhur_private.theme_value(patch->'theme')); end if;
  if patch ? 'features' then
    item := patch->'features';
    perform nhur_private.require_fields(item,array['masks','dice','media','links','reactions']);
    perform nhur_private.option_value(item->'masks',array['off','optional','required']);
    perform nhur_private.flag_value(item->field) from unnest(array['dice','media','links','reactions']) field;
  end if;
  if patch ? 'roleAccess' then
    perform nhur_private.list_value(patch->'roleAccess',50);
    perform nhur_private.require_valid(not exists(select 1 from jsonb_array_elements(patch->'roleAccess') a
      where not exists(select 1 from nhur_private.space_roles r where r.space_id=sid and r.id=a->>'roleId')
        and not exists(select 1 from nhur_private.channel_role_access o where o.channel_id=cid and o.role_id=a->>'roleId')),
      'Unknown role');
    delete from nhur_private.channel_role_access where channel_id=cid;
    for item in select * from jsonb_array_elements(patch->'roleAccess') loop
      perform nhur_private.require_fields(item,array['roleId','read','write']);
      insert into nhur_private.channel_role_access(channel_id,space_id,role_id,can_read,can_write)
        values(cid,sid,nhur_private.key_value(item->'roleId'),nhur_private.flag_value(item->'read'),
          nhur_private.flag_value(item->'write'));
    end loop;
  end if;
  update nhur_private.channels c set
    name=case when patch ? 'name' then nhur_private.catalog_text(patch->'name',1,60) else c.name end,
    description=case when patch ? 'description' then nhur_private.catalog_text(patch->'description',0,240) else c.description end,
    access=case when patch ? 'access' then nhur_private.option_value(patch->'access',array['open','invite']) else c.access end,
    accent=case when patch ? 'accent' then nhur_private.accent_value(patch->'accent') else c.accent end,
    custom_color=case when patch ? 'customColor' then nhur_private.hex_value(patch->'customColor') else c.custom_color end,
    kind=case when patch ? 'kind' then nhur_private.option_value(patch->'kind',
      array['text','roleplay','announcements','gallery','voice','stage']) else c.kind end,
    group_id=case when patch ? 'groupId' then
      case when patch->'groupId'='null' then null else nhur_private.key_value(patch->'groupId') end else c.group_id end,
    position=case when patch ? 'position' then nhur_private.integer_value(patch->'position',0,100000) else c.position end,
    slow_mode=case when patch ? 'slowMode' then nhur_private.integer_value(patch->'slowMode',0,21600) else c.slow_mode end,
    features=case when patch ? 'features' then patch->'features' else c.features end,
    extras=c.extras || decoration
  where c.id=cid;
  -- Closing a Channel keeps inside the person who closed it.
  if patch->>'access'='invite' then
    insert into nhur_private.channel_members(channel_id,space_id,user_id) values(cid,sid,account) on conflict do nothing;
  end if;
end $$;

create function nhur_private.op_channel_archive(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  cid text := nhur_private.key_value(operation->'channelId');
  archive boolean := nhur_private.flag_value(operation->'archived');
  sid text;
begin
  select c.space_id into sid from nhur_private.channels c where c.id=cid for update;
  perform nhur_private.require_allowed(coalesce(nhur_private.has_permission(account,sid,'delete_channels'),false),
    'Permission required');
  update nhur_private.channels set archived_at=case when archive then coalesce(archived_at,now()) end where id=cid;
end $$;

create function nhur_private.op_channel_arrange(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  item jsonb;
begin
  perform nhur_private.list_value(operation->'order',100);
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_channels'),'Permission required');
  for item in select * from jsonb_array_elements(operation->'order') loop
    perform nhur_private.require_fields(item,array['channelId','groupId','position']);
    perform nhur_private.key_value(item->'channelId');
    perform nhur_private.integer_value(item->'position',0,100000);
    if item->>'groupId' is not null then perform nhur_private.key_value(item->'groupId'); end if;
  end loop;
  perform nhur_private.require_valid(not exists(select 1 from jsonb_array_elements(operation->'order') o
    where not exists(select 1 from nhur_private.channels c where c.id=o->>'channelId' and c.space_id=sid)),'Invalid channel');
  update nhur_private.channels c set group_id=o.value->>'groupId',position=(o.value->>'position')::numeric::integer
    from jsonb_array_elements(operation->'order') o where c.id=o.value->>'channelId' and c.space_id=sid;
end $$;

create function nhur_private.group_json(g nhur_private.channel_groups)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',g.id,'spaceId',g.space_id,'name',g.name,'position',g.position);
$$;
create function nhur_private.op_channel_group_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'group';
  gid text;
  sid text;
  saved nhur_private.channel_groups%rowtype;
begin
  perform nhur_private.require_fields(item,array['id','spaceId','name','position']);
  gid := nhur_private.key_value(item->'id');
  sid := nhur_private.key_value(item->'spaceId');
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_channels'),'Permission required');
  perform nhur_private.require_valid(exists(select 1 from nhur_private.channel_groups g where g.id=gid)
    or (select count(*) from nhur_private.channel_groups g where g.space_id=sid)<30,'Group limit reached');
  insert into nhur_private.channel_groups as g(id,space_id,name,position)
    values(gid,sid,nhur_private.catalog_text(item->'name',1,60),nhur_private.integer_value(item->'position',0,100000))
    on conflict(id) do update set name=excluded.name,position=excluded.position where g.space_id=sid
    returning * into saved;
  perform nhur_private.require_allowed(saved.id is not null,'Group of another Space');
  perform nhur_private.broadcast_feature('space:'||sid,
    jsonb_build_object('channelGroups',jsonb_build_array(nhur_private.group_json(saved))),'{}');
end $$;
create function nhur_private.op_channel_group_remove(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  gid text := nhur_private.key_value(operation->'groupId');
  sid text;
begin
  select g.space_id into sid from nhur_private.channel_groups g where g.id=gid for update;
  if not found then return; end if;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_channels'),'Permission required');
  delete from nhur_private.channel_groups where id=gid;
  perform nhur_private.broadcast_feature('space:'||sid,'{}',jsonb_build_object('channelGroups',jsonb_build_array(gid)));
end $$;

create or replace function nhur_private.channel_json(c nhur_private.channels)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('id',c.id,'spaceId',c.space_id,'name',c.name,'description',c.description,
      'accent',c.accent,'customColor',c.custom_color,'access',nullif(c.access,'open'),'kind',nullif(c.kind,'text'),
      'groupId',c.group_id,'position',c.position,'slowMode',nullif(c.slow_mode,0),'features',c.features,
      'archivedAt',nhur_private.iso_time(c.archived_at),
      'memberIds',case when c.access='invite' then (select jsonb_agg(m.user_id::text order by m.user_id)
        from nhur_private.channel_members m where m.channel_id=c.id) end,
      'roleAccess',(select jsonb_agg(jsonb_build_object('roleId',a.role_id,'read',a.can_read,'write',a.can_write)
        order by a.role_id) from nhur_private.channel_role_access a where a.channel_id=c.id)))
    || c.extras;
$$;

-- ── What a message must meet ────────────────────────────────────────────────
-- Text a person can read in a message. Attachments carry addresses that are not links.
create function nhur_private.message_text(body text)
returns text language plpgsql immutable set search_path='' as $$
declare content jsonb;
begin
  if body like '[nhur:media]%' or body like '[nhur:sticker]%' then return ''; end if;
  if body not like '[nhur:chat:v1]%' then return body; end if;
  content := substr(body,length('[nhur:chat:v1]')+1)::jsonb;
  return concat_ws(' ',content->>'text',(select string_agg(b::text,' ')
    from jsonb_array_elements(case when jsonb_typeof(content->'blocks')='array' then content->'blocks' else '[]' end) b
    where b->>'type' not in ('image','video','file')));
exception when invalid_text_representation then return body;
end $$;
create function nhur_private.message_has_media(body text)
returns boolean language sql immutable set search_path='' as $$
  select body like '[nhur:media]%' or (body like '[nhur:chat:v1]%'
    and body ~ '"type"\s*:\s*"(image|video|file)"');
$$;

create or replace function nhur_private.message_rules(account uuid, channel_key text, content jsonb)
returns void language plpgsql stable set search_path='' as $$
declare
  room nhur_private.channels%rowtype;
  settings jsonb;
  house jsonb;
  staff boolean;
  body text := content->>'body';
  edited boolean := (content->>'edited')::boolean;
  masked boolean := (content->>'masked')::boolean;
  pause integer;
begin
  select c.* into room from nhur_private.channels c where c.id=channel_key;
  select s.presentation into house from nhur_private.spaces s where s.id=room.space_id;
  settings := nhur_private.channel_features(room);
  staff := nhur_private.is_channel_staff(account,room.space_id);
  if settings->>'masks'='off' and masked and not edited then
    raise exception 'This Channel does not use Masks' using errcode='22023';
  end if;
  -- Speaking out of character is how players step aside for a moment.
  if settings->>'masks'='required' and not masked and content->>'kind'<>'ooc' and not edited then
    raise exception 'This Channel requires a Mask' using errcode='22023';
  end if;
  if content->>'kind'='roll' and not (settings->>'dice')::boolean then
    raise exception 'This Channel does not use dice' using errcode='22023';
  end if;
  if not (settings->>'media')::boolean and nhur_private.message_has_media(body) then
    raise exception 'This Channel does not accept files' using errcode='22023';
  end if;
  if not staff and not ((settings->>'links')::boolean and coalesce((house->>'allowLinks')::boolean,true))
    and nhur_private.message_text(body) ~* 'https?://|www\.' then
    raise exception 'This Channel does not accept links' using errcode='22023';
  end if;
  pause := greatest(room.slow_mode,coalesce((house->>'slowMode')::integer,0));
  -- PT429 keeps the message in the client's queue until the wait is over.
  if not edited and not staff and pause>0 and exists(select 1 from nhur_private.messages m
    where m.channel_id=room.id and m.author_id=account
      and m.created_at>statement_timestamp()-make_interval(secs=>pause)) then
    raise exception 'Slow mode is active' using errcode='PT429';
  end if;
end $$;

create function nhur_private.guard_reaction() returns trigger
language plpgsql set search_path='' as $$
declare room nhur_private.channels%rowtype;
begin
  select c.* into room from nhur_private.channels c join nhur_private.messages m on m.channel_id=c.id where m.id=new.message_id;
  perform nhur_private.require_allowed(room.archived_at is null and nhur_private.can_write_space(new.user_id,room.space_id)
    and (nhur_private.channel_features(room)->>'reactions')::boolean,'Reactions are not available here');
  return new;
end $$;
create trigger guard_reaction before insert on nhur_private.message_reactions for each row
  when (new.message_id is not null) execute function nhur_private.guard_reaction();
commit;
