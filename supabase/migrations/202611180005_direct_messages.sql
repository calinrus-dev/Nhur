begin;

create table nhur_private.direct_preferences (
  user_id uuid primary key references auth.users(id) on delete cascade,
  policy text not null check (policy in ('shared','existing','closed'))
);
create table nhur_private.direct_threads (
  first_user uuid references auth.users(id) on delete cascade,
  second_user uuid references auth.users(id) on delete cascade,
  last_at timestamptz not null default now(),
  primary key(first_user,second_user), check(first_user<second_user)
);
create index direct_threads_second on nhur_private.direct_threads(second_user,last_at desc);
create table nhur_private.direct_messages (
  id uuid primary key,
  sender_id uuid not null references auth.users(id) on delete cascade,
  recipient_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  body text not null check(length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  check(sender_id<>recipient_id)
);
create index direct_messages_sender on nhur_private.direct_messages(sender_id,created_at desc);
create index direct_messages_recipient on nhur_private.direct_messages(recipient_id,created_at desc);
create index memberships_by_space on nhur_private.memberships(space_id,user_id);
alter table nhur_private.direct_threads enable row level security;
alter table nhur_private.direct_messages enable row level security;
alter table nhur_private.direct_preferences enable row level security;
revoke all on nhur_private.direct_threads, nhur_private.direct_messages, nhur_private.direct_preferences from public, anon, authenticated;

alter function public.nhur_apply_operation(uuid,jsonb) rename to apply_before_direct_messages;
alter function public.apply_before_direct_messages(uuid,jsonb) set schema nhur_private;
alter function public.nhur_snapshot() rename to snapshot_before_direct_messages;
alter function public.snapshot_before_direct_messages() set schema nhur_private;
revoke all on function nhur_private.apply_before_direct_messages(uuid,jsonb), nhur_private.snapshot_before_direct_messages() from public, anon, authenticated;

create function public.nhur_apply_operation(operation_id uuid, operation jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  kind text := operation->>'type';
  peer uuid;
  previous jsonb;
  receipt_payload jsonb;
  policy text;
  body_text text;
  message_id uuid;
  author text;
begin
  if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
  -- Serialize delivery with preference and block changes across sessions.
  if kind in ('block','unblock','direct_message') then
    peer := (case when kind='direct_message' then operation->>'peerId' else operation->>'userId' end)::uuid;
    perform pg_advisory_xact_lock(hashtextextended('nhur:direct:'||least(actor,peer)::text,0));
    perform pg_advisory_xact_lock(hashtextextended('nhur:direct:'||greatest(actor,peer)::text,0));
  elsif kind='direct_policy' then
    perform pg_advisory_xact_lock(hashtextextended('nhur:direct:'||actor::text,0));
  end if;
  if kind is null or kind not in ('direct_message','direct_policy') then
    perform nhur_private.apply_before_direct_messages(operation_id,operation);
    return;
  end if;
  if operation_id is null or jsonb_typeof(operation)<>'object' or length(operation::text)>16000
  then raise exception 'Invalid operation' using errcode='22023'; end if;
  -- A receipt verifies an exact retry without retaining a second copy of private text.
  receipt_payload := case when kind='direct_message' then jsonb_build_object('type',kind,'digest',
    encode(sha256(convert_to(operation::text,'UTF8')),'hex')) else operation end;
  perform pg_advisory_xact_lock(hashtextextended(actor::text||operation_id::text,0));
  select r.payload into previous from nhur_private.receipts r where r.owner_id=actor and r.operation_id=$1;
  if found then
    if previous<>receipt_payload then raise exception 'Operation identifier reused' using errcode='22023'; end if;
    return;
  end if;
  if kind='direct_policy' then
    policy := operation->>'policy';
    if operation - array['type','policy'] <> '{}'::jsonb or policy is null or policy not in ('shared','existing','closed')
    then raise exception 'Invalid message preference' using errcode='22023'; end if;
    insert into nhur_private.direct_preferences values(actor,policy)
      on conflict(user_id) do update set policy=excluded.policy;
  else
    if operation - array['type','peerId','messageId','body','createdAt'] <> '{}'::jsonb
    then raise exception 'Invalid direct message fields' using errcode='22023'; end if;
    message_id := nhur_private.catalog_id(operation->'messageId')::uuid;
    body_text := nhur_private.catalog_text(operation->'body',1,2000);
    if lower(ltrim(body_text)) like '[nhur:%' then raise exception 'Plain text required' using errcode='22023'; end if;
    select p.policy into policy from nhur_private.direct_preferences p where p.user_id=peer;
    if peer is null or actor=peer or policy='closed' or exists(
      select 1 from nhur_private.blocks b where (b.owner_id=actor and b.blocked_id=peer) or (b.owner_id=peer and b.blocked_id=actor)
    ) or not (
      exists(select 1 from nhur_private.direct_threads t where t.first_user=least(actor,peer) and t.second_user=greatest(actor,peer))
      or (coalesce(policy,'existing')='shared' and exists(
        select 1 from nhur_private.memberships a join nhur_private.memberships b using(space_id) where a.user_id=actor and b.user_id=peer))
    ) then raise exception 'Direct conversation unavailable' using errcode='42501'; end if;
    insert into nhur_private.direct_threads(first_user,second_user,last_at) values(least(actor,peer),greatest(actor,peer),now())
      on conflict(first_user,second_user) do update set last_at=greatest(nhur_private.direct_threads.last_at,excluded.last_at);
    select nullif(p.data->>'name','') into author from nhur_private.profiles p where p.user_id=actor;
    insert into nhur_private.direct_messages(id,sender_id,recipient_id,author_name,body)
      values(message_id,actor,peer,coalesce(author,'Miembro'),body_text);
  end if;
  insert into nhur_private.receipts(owner_id,operation_id,payload) values(actor,operation_id,receipt_payload);
end $$;

create function public.nhur_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor uuid := auth.uid();
  snapshot jsonb;
  contacts jsonb;
  messages jsonb;
  policy text;
begin
  if actor is null then raise exception 'Authentication required' using errcode='42501'; end if;
  snapshot := nhur_private.snapshot_before_direct_messages();
  select p.policy into policy from nhur_private.direct_preferences p where p.user_id=actor;
  with history as (
    select t.second_user as peer,t.last_at from nhur_private.direct_threads t where t.first_user=actor
    union all select t.first_user as peer,t.last_at from nhur_private.direct_threads t where t.second_user=actor
  ), shared as (
    select distinct b.user_id as peer from nhur_private.memberships a join nhur_private.memberships b using(space_id)
    join nhur_private.direct_preferences p on p.user_id=b.user_id and p.policy='shared'
    where a.user_id=actor and b.user_id<>actor
  ), eligible as (
    select coalesce(h.peer,s.peer) as peer, h.last_at from history h full join shared s on s.peer=h.peer
  ), visible as (
    select e.peer, e.last_at, coalesce(nullif(p.data->>'name',''),'Miembro') as name, coalesce(d.policy,'existing')<>'closed' as writable
    from eligible e left join nhur_private.profiles p on p.user_id=e.peer left join nhur_private.direct_preferences d on d.user_id=e.peer
    where not exists(select 1 from nhur_private.blocks b where (b.owner_id=actor and b.blocked_id=e.peer) or (b.owner_id=e.peer and b.blocked_id=actor))
    order by e.last_at desc nulls last, e.peer limit 500
  )
  select coalesce(jsonb_agg(jsonb_build_object('userId',peer,'name',name,'canSend',writable,'hasHistory',last_at is not null)
          order by last_at desc nulls last, peer),'[]') into contacts from visible;
  with visible as (
    select m.*, case when m.sender_id=actor then m.recipient_id else m.sender_id end as peer
    from nhur_private.direct_messages m where (m.sender_id=actor or m.recipient_id=actor) and
      not exists(select 1 from nhur_private.blocks b where (b.owner_id=m.sender_id and b.blocked_id=m.recipient_id)
        or (b.owner_id=m.recipient_id and b.blocked_id=m.sender_id))
    order by m.created_at desc,m.id limit 500
  )
  select coalesce(jsonb_agg(jsonb_build_object('id','dmmsg:'||id::text,'channelId','dm:'||peer::text,'authorId',sender_id::text,
    'authorName',author_name,'body',body,'createdAt',to_char(created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
    order by created_at,id),'[]') into messages from visible;
  return snapshot || jsonb_build_object('directPolicy',coalesce(policy,'existing'),'directContacts',contacts,
    'messages',coalesce(snapshot->'messages','[]')||messages);
end $$;

revoke all on function public.nhur_apply_operation(uuid,jsonb), public.nhur_snapshot() from public,anon;
grant execute on function public.nhur_apply_operation(uuid,jsonb), public.nhur_snapshot() to authenticated;
commit;
