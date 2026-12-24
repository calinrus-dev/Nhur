-- What people show of themselves, in the profile card, and the private folders of the library.
begin;

-- ── Profile card ────────────────────────────────────────────────────────────
-- Plans and purchases are not here yet, so every look of the contract is accepted.
create function nhur_private.cosmetics_value(value jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
begin
  perform nhur_private.require_fields(value,array['name','frame','aura','bubble']);
  if value ? 'name' then
    perform nhur_private.option_value(value->'name',array['plain','gradient','neon','holo','gold','frost','ember']);
  end if;
  if value ? 'frame' then
    perform nhur_private.option_value(value->'frame',
      array['none','ring','prism','orbit','flame','petals','circuit','laurel']);
  end if;
  if value ? 'aura' then
    perform nhur_private.option_value(value->'aura',array['none','halo','sparks','bubbles','snow','petals','storm']);
  end if;
  if value ? 'bubble' then
    perform nhur_private.require_valid(jsonb_typeof(value->'bubble')='string'
      and value->>'bubble' ~ '^bubble-[a-z]{1,30}$','Invalid bubble');
  end if;
  return value;
end $$;
-- What a pin points to may be out of reach for whoever looks. The id alone tells nothing.
create function nhur_private.profile_pins(value jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare item jsonb;
begin
  for item in select * from jsonb_array_elements(nhur_private.list_value(value,12)) loop
    case nhur_private.option_value(item->'kind',array['entry','mask','wiki','space','image','quote','link'])
    when 'image' then
      perform nhur_private.require_fields(item,array['kind','picture','caption']);
      perform nhur_private.require_valid(nhur_private.picture_value(item->'picture') is not null,'Invalid picture');
      if item ? 'caption' then perform nhur_private.catalog_text(item->'caption',0,80); end if;
    when 'quote' then
      perform nhur_private.require_fields(item,array['kind','text','author']);
      perform nhur_private.catalog_text(item->'text',1,240);
      if item ? 'author' then perform nhur_private.catalog_text(item->'author',0,40); end if;
    when 'link' then
      perform nhur_private.require_fields(item,array['kind','label','url']);
      perform nhur_private.catalog_text(item->'label',1,40);
      perform nhur_private.require_valid(length(nhur_private.link_value(item->'url'))<=300,'Invalid link');
    else
      perform nhur_private.require_fields(item,array['kind','id']);
      perform nhur_private.key_value(item->'id');
    end case;
  end loop;
  perform nhur_private.require_valid((select count(distinct p)=count(*) from jsonb_array_elements(value) p),'Pinned twice');
  return value;
end $$;

-- The card of the account goes with its profile in each Space, for everyone who can see that profile.
create or replace function nhur_private.space_profile_json(member nhur_private.memberships)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('userId',member.user_id::text,'spaceId',member.space_id,
      'name',coalesce(nhur_private.display_name(member.user_id,member.space_id,null),'Miembro'),
      'avatar',coalesce(l.avatar,p.card->>'photo'),'cover',coalesce(l.cover,p.card->>'cover'),
      'bio',coalesce(l.bio,''),'titles',coalesce(l.titles,'[]'),'joinedAt',nhur_private.iso_time(member.joined_at),
      'reputation',coalesce(l.reputation,0),'streak',coalesce(l.streak,0),
      'followerCount',(select count(*) from nhur_private.follows f where f.followed_id=member.user_id),
      'lastCheckIn',to_char(l.last_check_in,'YYYY-MM-DD'),'pinnedEntryIds',coalesce(l.pinned_entry_ids,'[]'))
    || case when l.theme is null then '{}'::jsonb else jsonb_build_object('theme',l.theme) end
    || case when coalesce(p.card,'{}')='{}' then '{}'::jsonb else jsonb_build_object('card',p.card) end
  from (select 1) one
    left join nhur_private.space_profiles l on l.space_id=member.space_id and l.user_id=member.user_id
    left join nhur_private.profiles p on p.user_id=member.user_id;
$$;
create or replace function nhur_private.op_profile_card(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare item jsonb := operation->'card';
begin
  perform nhur_private.require_fields(item,array['photo','cover','theme','pronouns','status','links','pinnedEntryIds',
    'pins','cosmetics']);
  perform nhur_private.require_valid(length(item::text)<=12000,'Card too long');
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
  if item ? 'pins' then perform nhur_private.profile_pins(item->'pins'); end if;
  if item ? 'cosmetics' then perform nhur_private.cosmetics_value(item->'cosmetics'); end if;
  update nhur_private.profiles set card=item,updated_at=now() where user_id=account;
  -- The Spaces beyond these find out with their next copy.
  perform nhur_private.announce_profile(account,m.space_id) from (
    select r.space_id from nhur_private.memberships r where r.user_id=account order by r.joined_at desc limit 40) m;
end $$;

-- ── Folders ─────────────────────────────────────────────────────────────────
create table nhur_private.entry_folders (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  parent_id uuid references nhur_private.entry_folders(id) on delete set null,
  name text not null,
  icon text not null,
  color text not null,
  updated_at timestamptz not null default now(),
  check(parent_id<>id)
);
create index entry_folders_owner on nhur_private.entry_folders(owner_id);
create index entry_folders_parent on nhur_private.entry_folders(parent_id) where parent_id is not null;
-- Drafts, templates and files may exist only on one device, so the id is not checked against anything.
create table nhur_private.entry_folder_items (
  owner_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check(kind in ('draft','entry','template','file')),
  item_id text not null,
  folder_id uuid not null references nhur_private.entry_folders(id) on delete cascade,
  position integer not null,
  -- Each thing is in one folder at most.
  primary key(owner_id,kind,item_id)
);
create index entry_folder_items_folder on nhur_private.entry_folder_items(folder_id,position);
alter table nhur_private.entry_folders enable row level security;
alter table nhur_private.entry_folder_items enable row level security;
revoke all on nhur_private.entry_folders, nhur_private.entry_folder_items from public, anon, authenticated;

create function nhur_private.folders_json(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',f.id::text,'ownerId',f.owner_id::text,'parentId',f.parent_id::text,
      'name',f.name,'icon',f.icon,'color',f.color,'updatedAt',nhur_private.iso_time(f.updated_at),
      'items',coalesce((select jsonb_agg(jsonb_build_object('kind',i.kind,'id',i.item_id) order by i.position)
        from nhur_private.entry_folder_items i where i.folder_id=f.id),'[]')) order by f.name,f.id),'[]')
  from nhur_private.entry_folders f where f.owner_id=account;
$$;

create function nhur_private.op_entry_folder_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'folder';
  key uuid;
  parent uuid;
  saved uuid;
begin
  perform nhur_private.require_fields(operation,array['type','folder']);
  perform nhur_private.require_fields(item,array['id','ownerId','parentId','name','icon','color','items','updatedAt']);
  key := nhur_private.uuid_value(item->'id');
  if item->>'parentId' is not null then parent := nhur_private.uuid_value(item->'parentId'); end if;
  perform nhur_private.require_allowed(item->>'ownerId'=account::text,'Owner mismatch');
  perform nhur_private.require_fields(n,array['kind','id']),
    nhur_private.option_value(n->'kind',array['draft','entry','template','file']),nhur_private.key_value(n->'id')
    from jsonb_array_elements(nhur_private.list_value(item->'items',500)) n;
  perform pg_advisory_xact_lock(hashtextextended('nhur:folders:'||account::text,0));
  perform nhur_private.require_valid(exists(select 1 from nhur_private.entry_folders f where f.id=key)
    or (select count(*) from nhur_private.entry_folders f where f.owner_id=account)<200,'Folder limit reached');
  -- The parent is of this account, not too deep and not inside the folder itself.
  perform nhur_private.require_valid(parent is null or (
    with recursive above as (
      select f.id,f.parent_id,1 as depth from nhur_private.entry_folders f where f.id=parent and f.owner_id=account
      union all select f.id,f.parent_id,a.depth+1 from nhur_private.entry_folders f join above a on f.id=a.parent_id
        where a.depth<8
    ) select count(*) between 1 and 7 and bool_and(a.id<>key) from above a),'Folder cannot go there');
  insert into nhur_private.entry_folders as f(id,owner_id,parent_id,name,icon,color)
    values(key,account,parent,btrim(nhur_private.catalog_text(item->'name',1,60)),
      nhur_private.catalog_text(item->'icon',0,40),nhur_private.hex_value(item->'color'))
    on conflict(id) do update set parent_id=excluded.parent_id,name=excluded.name,icon=excluded.icon,color=excluded.color,
      updated_at=now() where f.owner_id=account
    returning f.id into saved;
  perform nhur_private.require_allowed(saved is not null,'Folder of another account');
  delete from nhur_private.entry_folder_items where folder_id=key;
  insert into nhur_private.entry_folder_items(owner_id,kind,item_id,folder_id,position)
    select account,n->>'kind',n->>'id',key,min(place)::integer
    from jsonb_array_elements(item->'items') with ordinality list(n,place) group by n->>'kind',n->>'id'
    on conflict(owner_id,kind,item_id) do update set folder_id=excluded.folder_id,position=excluded.position;
  perform nhur_private.require_valid((select count(*) from nhur_private.entry_folder_items i where i.owner_id=account)<=5000,
    'Too many things in folders');
  -- Only the other devices of the account hear about it.
  perform nhur_private.refresh_account(account);
end $$;
-- Only the folder goes away: what it had moves to the one that held it.
create function nhur_private.op_entry_folder_remove(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare gone nhur_private.entry_folders%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','folderId']);
  perform pg_advisory_xact_lock(hashtextextended('nhur:folders:'||account::text,0));
  select f.* into gone from nhur_private.entry_folders f
    where f.id=nhur_private.uuid_value(operation->'folderId') and f.owner_id=account;
  if not found then return; end if;
  update nhur_private.entry_folders set parent_id=gone.parent_id where parent_id=gone.id;
  if gone.parent_id is not null then
    update nhur_private.entry_folder_items i set folder_id=gone.parent_id,position=i.position+(
        select coalesce(max(o.position),0) from nhur_private.entry_folder_items o where o.folder_id=gone.parent_id)
      where i.folder_id=gone.id;
  end if;
  delete from nhur_private.entry_folders where id=gone.id;
  perform nhur_private.refresh_account(account);
end $$;

insert into nhur_private.operation_kinds(kind,per_minute) values ('entry_folder_save',60),('entry_folder_remove',30);

alter function public.nhur_features() rename to community_features;
alter function public.community_features() set schema nhur_private;
create function public.nhur_features()
returns jsonb language sql stable security definer set search_path='' as $$
  select nhur_private.community_features() || jsonb_build_object('entryFolders',nhur_private.folders_json(auth.uid()));
$$;

revoke all on all functions in schema nhur_private from public, anon, authenticated;
revoke all on function public.nhur_features() from public, anon;
grant execute on function public.nhur_features() to authenticated;
commit;
