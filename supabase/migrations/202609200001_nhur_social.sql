-- Nhur social slice. Apply with the Supabase migration role.
-- Private tables are never exposed through PostgREST. Authenticated clients use
-- two narrowly scoped RPCs; RLS also denies direct access by default.
begin;
create schema if not exists nhur_private;
revoke all on schema nhur_private from public, anon, authenticated;

create table nhur_private.profiles (
 user_id uuid primary key references auth.users(id) on delete cascade,
 data jsonb not null default '{"name":"Explorador","bio":"Un universo por descubrir.","interests":"Arte, historias y mundos por crear","avatar":"spark","identities":{}}',
 updated_at timestamptz not null default now()
);
create table nhur_private.spaces (
 id text primary key, name text not null, description text not null default '',
 category text not null, art text not null check(art in ('pixel','world','role')),
 accent text not null check(accent in ('cyan','violet','rose','amber')),
 rules jsonb not null default '[]' check(jsonb_typeof(rules)='array'),
 visibility text not null default 'public' check(visibility in ('public','private'))
);
create table nhur_private.channels (
 id text primary key, space_id text not null references nhur_private.spaces(id) on delete cascade,
 name text not null, description text not null default '',
 accent text check(accent in ('cyan','violet','rose','amber')),
 unique(id,space_id)
);
create table nhur_private.memberships (
 user_id uuid references auth.users(id) on delete cascade,
 space_id text references nhur_private.spaces(id) on delete cascade,
 joined_at timestamptz not null default now(), primary key(user_id,space_id)
);
create table nhur_private.entries (
 id uuid primary key, author_id uuid not null references auth.users(id) on delete cascade,
 author_name text not null, space_id text references nhur_private.spaces(id) on delete cascade,
 channel_id text, title text not null check(length(btrim(title)) between 1 and 120),
 body text not null check(length(btrim(body)) between 1 and 12000),
 art text check(art in ('pixel','world','role')), created_at timestamptz not null default now(),
 check(channel_id is null or space_id is not null),
 foreign key(channel_id,space_id) references nhur_private.channels(id,space_id)
);
create table nhur_private.messages (
 id uuid primary key, channel_id text not null references nhur_private.channels(id) on delete cascade,
 author_id uuid not null references auth.users(id) on delete cascade, author_name text not null,
 body text not null check(length(btrim(body)) between 1 and 2000), created_at timestamptz not null default now()
);
create table nhur_private.reports (
 id uuid primary key, reporter_id uuid not null references auth.users(id) on delete cascade,
 entry_id uuid not null references nhur_private.entries(id) on delete cascade,
 reason text not null check(length(btrim(reason)) between 1 and 500),
 created_at timestamptz not null default now(), status text not null default 'open' check(status in ('open','reviewed','resolved'))
);
create table nhur_private.blocks (
 owner_id uuid references auth.users(id) on delete cascade, blocked_id uuid references auth.users(id) on delete cascade,
 primary key(owner_id,blocked_id), check(owner_id<>blocked_id)
);
create table nhur_private.receipts (
 owner_id uuid references auth.users(id) on delete cascade, operation_id uuid,
 payload jsonb not null, created_at timestamptz not null default now(), primary key(owner_id,operation_id)
);
create index entries_latest on nhur_private.entries(created_at desc);
create index messages_channel_latest on nhur_private.messages(channel_id,created_at desc);
create index blocks_reverse on nhur_private.blocks(blocked_id,owner_id);
create index memberships_space on nhur_private.memberships(space_id,user_id);

alter table nhur_private.profiles enable row level security;
alter table nhur_private.spaces enable row level security;
alter table nhur_private.channels enable row level security;
alter table nhur_private.memberships enable row level security;
alter table nhur_private.entries enable row level security;
alter table nhur_private.messages enable row level security;
alter table nhur_private.reports enable row level security;
alter table nhur_private.blocks enable row level security;
alter table nhur_private.receipts enable row level security;
revoke all on all tables in schema nhur_private from public, anon, authenticated;

create function nhur_private.text_value(value jsonb, minimum integer, maximum integer)
returns text language plpgsql immutable set search_path='' as $$
declare result text;
begin
 if coalesce(jsonb_typeof(value),'null')<>'string' then raise exception 'Expected text' using errcode='22023'; end if;
 result=value#>>'{}';
 if length(btrim(result))<minimum or length(result)>maximum then raise exception 'Text length invalid' using errcode='22023'; end if;
 return result;
end $$;

create function nhur_private.can_read_space(space_key text, account uuid)
returns boolean language sql stable set search_path='' as $$
 select exists(select 1 from nhur_private.spaces s where s.id=space_key and
 (s.visibility='public' or exists(select 1 from nhur_private.memberships m where m.space_id=s.id and m.user_id=account)));
$$;

create function nhur_private.display_name(account uuid, space_key text, channel_key text)
returns text language sql stable set search_path='' as $$
 select coalesce(nullif(data->'identities'->>channel_key,''),nullif(data->'identities'->>space_key,''),data->>'name','Explorador')
 from nhur_private.profiles where user_id=account;
$$;

create function public.nhur_apply_operation(operation_id uuid, operation jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 account uuid:=auth.uid(); previous jsonb; kind text; value jsonb; sid text; cid text; entity_id uuid; target uuid; chosen_name text;
begin
 if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if operation_id is null or coalesce(jsonb_typeof(operation),'null')<>'object' or length(operation::text)>60000 then raise exception 'Invalid operation' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(account::text||operation_id::text,0));
 select r.payload into previous from nhur_private.receipts r where r.owner_id=account and r.operation_id=nhur_apply_operation.operation_id;
 if found then
  if previous<>operation then raise exception 'Operation identifier reused' using errcode='22023'; end if;
  return;
 end if;
 insert into nhur_private.profiles(user_id) values(account) on conflict do nothing;
 kind=operation->>'type';
 case kind
 when 'join' then
  sid=nhur_private.text_value(operation->'spaceId',1,128);
  if not exists(select 1 from nhur_private.spaces where id=sid and visibility='public') then raise exception 'Invitation required' using errcode='42501'; end if;
  insert into nhur_private.memberships(user_id,space_id) values(account,sid) on conflict do nothing;
 when 'entry' then
  value=operation->'entry';
  if value->>'authorId' is distinct from account::text then raise exception 'Author mismatch' using errcode='42501'; end if;
  sid=value->>'spaceId'; cid=value->>'channelId'; entity_id=(value->>'id')::uuid;
  if sid is not null and not exists(select 1 from nhur_private.memberships where user_id=account and space_id=sid) then raise exception 'Membership required' using errcode='42501'; end if;
  if cid is not null and not exists(select 1 from nhur_private.channels where id=cid and space_id=sid) then raise exception 'Invalid channel' using errcode='22023'; end if;
  chosen_name=nhur_private.display_name(account,sid,cid);
  insert into nhur_private.entries(id,author_id,author_name,space_id,channel_id,title,body,art)
  values(entity_id,account,chosen_name,sid,cid,nhur_private.text_value(value->'title',1,120),nhur_private.text_value(value->'body',1,12000),value->>'art');
 when 'message' then
  value=operation->'message'; cid=nhur_private.text_value(value->'channelId',1,128); entity_id=(value->>'id')::uuid;
  if value->>'authorId' is distinct from account::text then raise exception 'Author mismatch' using errcode='42501'; end if;
  select space_id into sid from nhur_private.channels where id=cid;
  if sid is null or not exists(select 1 from nhur_private.memberships where user_id=account and space_id=sid) then raise exception 'Membership required' using errcode='42501'; end if;
  insert into nhur_private.messages(id,channel_id,author_id,author_name,body)
  values(entity_id,cid,account,nhur_private.display_name(account,sid,cid),nhur_private.text_value(value->'body',1,2000));
 when 'profile' then
  value=operation->'profile';
  perform nhur_private.text_value(value->'name',1,40);
  perform nhur_private.text_value(value->'bio',0,240);
  perform nhur_private.text_value(value->'interests',0,160);
  perform nhur_private.text_value(value->'avatar',0,128);
  if coalesce(jsonb_typeof(value->'identities'),'null')<>'object' then raise exception 'Invalid identities' using errcode='22023'; end if;
  if (select count(*) from jsonb_each(value->'identities'))>128 then raise exception 'Too many identities' using errcode='22023'; end if;
  if exists(select 1 from jsonb_each(value->'identities') i where length(i.key)>128 or jsonb_typeof(i.value)<>'string' or length(i.value#>>'{}')>40) then raise exception 'Invalid identity' using errcode='22023'; end if;
  update nhur_private.profiles set data=jsonb_build_object('name',value->'name','bio',value->'bio','interests',value->'interests','avatar',value->'avatar','identities',value->'identities'),updated_at=now() where user_id=account;
 when 'report' then
  value=operation->'report'; entity_id=(value->>'entryId')::uuid;
  if not exists(select 1 from nhur_private.entries e where e.id=entity_id and (e.space_id is null or nhur_private.can_read_space(e.space_id,account))) then raise exception 'Entry not accessible' using errcode='42501'; end if;
  insert into nhur_private.reports(id,reporter_id,entry_id,reason) values((value->>'id')::uuid,account,entity_id,nhur_private.text_value(value->'reason',1,500));
 when 'block' then
  target=(operation->>'userId')::uuid;
  if target=account then raise exception 'Cannot block self' using errcode='22023'; end if;
  insert into nhur_private.blocks(owner_id,blocked_id) values(account,target) on conflict do nothing;
 else raise exception 'Unknown operation' using errcode='22023';
 end case;
 insert into nhur_private.receipts(owner_id,operation_id,payload) values(account,operation_id,operation);
end $$;

create function public.nhur_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare account uuid:=auth.uid(); result jsonb;
begin
 if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
 insert into nhur_private.profiles(user_id) values(account) on conflict do nothing;
 select jsonb_build_object(
 'profile',(select data from nhur_private.profiles where user_id=account),
 'spaces',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'description',s.description,'category',s.category,'art',s.art,'accent',s.accent,'rules',s.rules,'visibility',s.visibility) order by s.name) from nhur_private.spaces s where nhur_private.can_read_space(s.id,account)),'[]'),
 'channels',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',c.id,'spaceId',c.space_id,'name',c.name,'description',c.description,'accent',c.accent))) from nhur_private.channels c where nhur_private.can_read_space(c.space_id,account)),'[]'),
 'memberships',coalesce((select jsonb_agg(space_id) from nhur_private.memberships where user_id=account),'[]'),
 'blocked',coalesce((select jsonb_agg(blocked_id::text) from nhur_private.blocks where owner_id=account),'[]'),
 'entries',coalesce((select jsonb_agg(jsonb_build_object('id',e.id::text,'spaceId',e.space_id,'channelId',e.channel_id,'authorId',e.author_id::text,'authorName',e.author_name,'title',e.title,'body',e.body,'art',e.art,'createdAt',to_char(e.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) order by e.created_at desc)
  from (select e.* from nhur_private.entries e where (e.space_id is null or nhur_private.can_read_space(e.space_id,account))
   and not exists(select 1 from nhur_private.blocks b where (b.owner_id=account and b.blocked_id=e.author_id) or (b.blocked_id=account and b.owner_id=e.author_id))
   order by e.created_at desc limit 200) e),'[]'),
 'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id::text,'channelId',m.channel_id,'authorId',m.author_id::text,'authorName',m.author_name,'body',m.body,'createdAt',to_char(m.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) order by m.created_at)
  from (select m.* from nhur_private.messages m join nhur_private.channels c on c.id=m.channel_id join nhur_private.memberships member on member.space_id=c.space_id and member.user_id=account
   where not exists(select 1 from nhur_private.blocks b where (b.owner_id=account and b.blocked_id=m.author_id) or (b.blocked_id=account and b.owner_id=m.author_id))
   order by m.created_at desc limit 500) m),'[]')
 ) into result;
 return result;
end $$;

revoke all on all functions in schema nhur_private from public, anon, authenticated;
revoke all on function public.nhur_snapshot() from public, anon;
revoke all on function public.nhur_apply_operation(uuid,jsonb) from public, anon;
grant execute on function public.nhur_snapshot() to authenticated;
grant execute on function public.nhur_apply_operation(uuid,jsonb) to authenticated;
commit;

