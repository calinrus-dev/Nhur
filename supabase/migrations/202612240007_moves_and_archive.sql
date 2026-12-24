-- Channels that move to another Space, and the whole copy of an account.
begin;

-- ── Moves ───────────────────────────────────────────────────────────────────
create table nhur_private.channel_forwards (
  channel_id text primary key references nhur_private.channels(id) on delete cascade,
  to_space_id text not null references nhur_private.spaces(id) on delete cascade,
  -- Null when the Channel became the whole Space.
  to_channel_id text references nhur_private.channels(id) on delete cascade,
  to_name text not null,
  moved_by uuid references auth.users(id) on delete set null,
  moved_at timestamptz not null default now()
);
create index channel_forwards_space on nhur_private.channel_forwards(to_space_id);
create index channel_forwards_target on nhur_private.channel_forwards(to_channel_id) where to_channel_id is not null;
create index channel_forwards_mover on nhur_private.channel_forwards(moved_by) where moved_by is not null;
create table nhur_private.channel_forward_guests (
  channel_id text not null references nhur_private.channel_forwards(channel_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key(channel_id,user_id)
);
create index channel_forward_guests_account on nhur_private.channel_forward_guests(user_id);
alter table nhur_private.channel_forwards enable row level security;
alter table nhur_private.channel_forward_guests enable row level security;
revoke all on nhur_private.channel_forwards, nhur_private.channel_forward_guests from public, anon, authenticated;

-- Whoever reads a Channel of a Space, or would if it were not archived.
create function nhur_private.channel_admits(account uuid, c nhur_private.channels)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.is_member(account,c.space_id)
    and exists(select 1 from nhur_private.spaces s where s.id=c.space_id and (greatest(s.minimum_age,c.minimum_age)=0
      or nhur_private.reaches_place(account,s.owner_id,greatest(s.minimum_age,c.minimum_age))))
    and (c.access='open'
      or exists(select 1 from nhur_private.channel_members m where m.channel_id=c.id and m.user_id=account)
      or nhur_private.role_opens_channel(account,c.id,false)
      or nhur_private.has_permission(account,c.space_id,'view_private_channels'));
$$;
create or replace function nhur_private.can_read_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.group_members g where g.channel_id=channel_key and g.user_id=account)
    or exists(select 1 from nhur_private.channels c where c.id=channel_key and nhur_private.channel_admits(account,c)
      and (c.archived_at is null or nhur_private.has_permission(account,c.space_id,'delete_channels')));
$$;
-- An archived Channel is still in the list of whoever read it when it says where it went.
create or replace function nhur_private.channel_listed(c nhur_private.channels, account uuid)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.can_see_channel(account,c.id) or (c.archived_at is not null and nhur_private.channel_admits(account,c)
    and exists(select 1 from nhur_private.channel_forwards f where f.channel_id=c.id));
$$;
create function nhur_private.op_channel_forward(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'forward';
  cid text := nhur_private.key_value(item->'channelId');
  sid text := nhur_private.key_value(item->'spaceId');
  goal text := nhur_private.key_value(item->'toSpaceId');
  room text;
  guests uuid[];
begin
  perform nhur_private.require_fields(operation,array['type','forward']);
  perform nhur_private.require_fields(item,array['channelId','spaceId','toSpaceId','toChannelId','toName','invited','movedBy','movedAt']);
  perform nhur_private.require_allowed(item->>'movedBy'=account::text,'Author mismatch');
  if item->>'toChannelId' is not null then room := nhur_private.key_value(item->'toChannelId'); end if;
  perform 1 from nhur_private.channels c where c.id=cid and c.space_id=sid for no key update;
  perform nhur_private.require_allowed(found and nhur_private.has_permission(account,sid,'delete_channels'),'Permission required');
  perform nhur_private.require_valid(goal<>sid and (room is null or exists(
    select 1 from nhur_private.channels c where c.id=room and c.space_id=goal)),'Invalid destination');
  select coalesce(array_agg(distinct nhur_private.uuid_value(p)),'{}') into guests
    from jsonb_array_elements(nhur_private.list_value(item->'invited',200)) p;
  -- Belonging to a Space is not enough to bring people into it: whoever moves a Channel has to be able to do both there.
  perform nhur_private.require_allowed(nhur_private.has_permission(account,goal,case when room is null then 'manage_space' else 'manage_channels' end)
    and (cardinality(guests)=0 or nhur_private.has_permission(account,goal,'manage_invites')),'Permission required in the destination');
  insert into nhur_private.channel_forwards as f(channel_id,to_space_id,to_channel_id,to_name,moved_by)
    values(cid,goal,room,btrim(nhur_private.catalog_text(item->'toName',1,60)),account)
    on conflict(channel_id) do update set to_space_id=excluded.to_space_id,to_channel_id=excluded.to_channel_id,
      to_name=excluded.to_name,moved_by=excluded.moved_by,moved_at=now();
  delete from nhur_private.channel_forward_guests where channel_id=cid;
  -- Only who reads the Channel today.
  insert into nhur_private.channel_forward_guests(channel_id,user_id)
    select cid,p from unnest(guests) p where p<>account and nhur_private.can_read_channel(p,cid);
  perform nhur_private.refresh_account(g.user_id) from nhur_private.channel_forward_guests g where g.channel_id=cid;
  perform nhur_private.refresh_space(sid);
end $$;
create function nhur_private.op_channel_follow(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  f nhur_private.channel_forwards%rowtype;
  invited boolean;
begin
  perform nhur_private.require_fields(operation,array['type','channelId']);
  select k.* into f from nhur_private.channel_forwards k where k.channel_id=nhur_private.key_value(operation->'channelId');
  invited := exists(select 1 from nhur_private.channel_forward_guests g where g.channel_id=f.channel_id and g.user_id=account);
  perform nhur_private.require_allowed(f.channel_id is not null and (invited or nhur_private.is_member(account,f.to_space_id)
    or exists(select 1 from nhur_private.spaces s where s.id=f.to_space_id and s.visibility='public')),'Not available');
  -- Bans, ages and closings are checked by the membership itself.
  insert into nhur_private.memberships(user_id,space_id) values(account,f.to_space_id) on conflict do nothing;
  if invited then
    insert into nhur_private.channel_members(channel_id,space_id,user_id) select c.id,c.space_id,account
      from nhur_private.channels c where c.id=f.to_channel_id and c.access='invite' on conflict do nothing;
  end if;
  perform nhur_private.refresh_account(account);
end $$;
-- Each one learns whether the invitation is theirs, not who else has one.
create function nhur_private.forwards_json(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('channelId',f.channel_id,'spaceId',c.space_id,'toSpaceId',f.to_space_id,
      'toChannelId',f.to_channel_id,'toName',f.to_name,'movedBy',coalesce(f.moved_by::text,''),'movedAt',nhur_private.iso_time(f.moved_at),
      'invited',coalesce((select jsonb_agg(g.user_id::text order by g.user_id) from nhur_private.channel_forward_guests g
        where g.channel_id=f.channel_id and (g.user_id=account or f.moved_by=account)),'[]')) order by f.moved_at,f.channel_id),'[]')
  from nhur_private.channel_forwards f join nhur_private.channels c on c.id=f.channel_id
  where nhur_private.channel_admits(account,c) or f.moved_by=account
    or exists(select 1 from nhur_private.channel_forward_guests g where g.channel_id=f.channel_id and g.user_id=account);
$$;

-- ── Copy of the account ─────────────────────────────────────────────────────
create table nhur_private.archive_starts (
  user_id uuid not null references auth.users(id) on delete cascade,
  part text not null,
  hour_start timestamptz not null default now(),
  used integer not null default 1,
  primary key(user_id,part)
);
alter table nhur_private.archive_starts enable row level security;
revoke all on nhur_private.archive_starts from public, anon, authenticated;
-- { rows, next }: what the account wrote, in the shapes of nhur_snapshot() and nhur_features(). Its directs and groups come
-- whole, with the other side; from Channels, only its own messages, which go by <conversationId>/<messageId>.
create function public.nhur_account_archive(section text, after_id text default null, page_size integer default 200)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  wanted integer := least(greatest(coalesce(page_size,200),1),200);
  mark uuid;
  after_place text;
  page jsonb;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform nhur_private.require_valid(coalesce(section in ('entries','comments','masks','wikiPages','conversations','messages','media'),false),'Unknown section');
  if after_id is null then
    -- One copy each hour, with room to start again after a cut.
    insert into nhur_private.archive_starts as a(user_id,part) values(account,section) on conflict(user_id,part) do update
      set used=case when a.hour_start<=now()-interval '1 hour' then 1 else a.used+1 end,
        hour_start=case when a.hour_start<=now()-interval '1 hour' then now() else a.hour_start end
      where a.hour_start<=now()-interval '1 hour' or a.used<3;
    if not found then raise exception 'Please wait before asking for another copy' using errcode='PT429'; end if;
  elsif section in ('messages','conversations') then
    after_place := split_part(after_id,'/',1);
    if section='messages' then mark := nhur_private.uuid_value(to_jsonb(split_part(after_id,'/',2))); end if;
  else
    mark := nhur_private.uuid_value(to_jsonb(after_id));
  end if;
  perform nhur_private.count_write(account,'archive',240);
  if section='entries' then
    select jsonb_agg(jsonb_build_array(e.id::text,nhur_private.entry_json(e,account)) order by e.id) into page from (
      select k.* from nhur_private.entries k where k.author_id=account and (mark is null or k.id>mark) order by k.id limit wanted+1) e;
  elsif section='comments' then
    select jsonb_agg(jsonb_build_array(c.id::text,nhur_private.comment_json(c,account)) order by c.id) into page from (
      select k.* from nhur_private.comments k where k.author_id=account and k.deleted_at is null and (mark is null or k.id>mark)
        order by k.id limit wanted+1) c;
  elsif section='masks' then
    select jsonb_agg(jsonb_build_array(m.id::text,nhur_private.mask_json(m)) order by m.id) into page from (
      select k.* from nhur_private.masks k where k.owner_id=account and (mark is null or k.id>mark) order by k.id limit wanted+1) m;
  elsif section='wikiPages' then
    select jsonb_agg(jsonb_build_array(p.id::text,nhur_private.wiki_page_json(p,account)) order by p.id) into page from (
      select k.* from nhur_private.wiki_pages k where k.author_id=account and (mark is null or k.id>mark) order by k.id limit wanted+1) p;
  elsif section='media' then
    select jsonb_agg(jsonb_build_array(f.id::text,jsonb_build_object('id',f.id::text,'mime',f.mime,'byteSize',f.size)) order by f.id) into page from (
      select k.* from nhur_private.media k where k.owner_id=account and (mark is null or k.id>mark) order by k.id limit wanted+1) f;
  elsif section='conversations' then
    select jsonb_agg(jsonb_build_array(c.id,c.item) order by c.id collate "C") into page from (
      select k.* from (
        select g->>'id' as id,g as item from jsonb_array_elements(nhur_private.groups_json(account)) g
        union all select 'dm:'||peer::text,jsonb_build_object('id','dm:'||peer::text,'name',coalesce(nullif(p.data->>'name',''),'Miembro'),
          'description','','spaceId',null,'channelId',null,'kind','text','access','private','ownerId',account::text,
          'participantIds',jsonb_build_array(account::text,peer::text))
        from (select case when t.first_user=account then t.second_user else t.first_user end as peer from nhur_private.direct_threads t
          where account in (t.first_user,t.second_user)) d left join nhur_private.profiles p on p.user_id=d.peer
          where not nhur_private.blocked_between(account,d.peer)) k
      where after_place is null or k.id collate "C">after_place collate "C" order by k.id collate "C" limit wanted+1) c;
  else
    select jsonb_agg(jsonb_build_array(m.place||'/'||m.id::text,m.item) order by m.place collate "C",m.id) into page from (
      select k.* from (
        select 'dm:'||(case when d.sender_id=account then d.recipient_id else d.sender_id end)::text as place,d.id,
          nhur_private.direct_message_json(d,account) as item from nhur_private.direct_messages d
          where account in (d.sender_id,d.recipient_id) and d.deleted_at is null and not nhur_private.blocked_between(d.sender_id,d.recipient_id)
        union all select w.channel_id,w.id,nhur_private.message_json(w,account) from nhur_private.messages w
          where w.deleted_at is null and (w.author_id=account or (not nhur_private.blocked_between(account,w.author_id)
            and exists(select 1 from nhur_private.group_members g where g.channel_id=w.channel_id and g.user_id=account)))) k
      where mark is null or k.place collate "C">after_place collate "C" or (k.place=after_place and k.id>mark)
      order by k.place collate "C",k.id limit wanted+1) m;
  end if;
  return jsonb_build_object('rows',coalesce((select jsonb_agg(item.value->1 order by item.position)
      from jsonb_array_elements(page) with ordinality item(value,position) where item.position<=wanted),'[]'),
    'next',case when jsonb_array_length(page)>wanted then page->(wanted-1)->>0 end);
end $$;

create or replace function nhur_private.all_features(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select nhur_private.community_features() || jsonb_build_object('entryFolders',nhur_private.folders_json(account),
    'careReports',nhur_private.care_reports_json(account),'conversations',nhur_private.groups_json(account))
    || nhur_private.governance_json(account) || jsonb_build_object('channelForwards',nhur_private.forwards_json(account));
$$;

insert into nhur_private.operation_kinds(kind,per_minute) values ('channel_forward',10),('channel_follow',20);
revoke all on all functions in schema nhur_private from public, anon, authenticated;
revoke all on function public.nhur_account_archive(text,text,integer) from public, anon;
grant execute on function public.nhur_account_archive(text,text,integer) to authenticated;
commit;
