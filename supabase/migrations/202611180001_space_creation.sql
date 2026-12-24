begin;

alter table nhur_private.blocks add column display_label text;

alter table nhur_private.spaces
  add column owner_id uuid references auth.users(id) on delete set null;
create index spaces_owner on nhur_private.spaces(owner_id) where owner_id is not null;
create index channels_space on nhur_private.channels(space_id);
create view nhur_private.visible_entries as select e.* from nhur_private.entries e;
revoke all on nhur_private.visible_entries from public, anon, authenticated;

-- Match the persisted TypeScript contract, whose length limit uses UTF-16 units.
create function nhur_private.catalog_text(value jsonb, minimum integer, maximum integer)
returns text language plpgsql immutable set search_path='' as $$
declare result text := nhur_private.text_value(value, minimum, maximum);
begin
 if (minimum > 0 and result !~ '[^[:space:]]') or
    length(result) + length(regexp_replace(result, U&'[^\+010000-\+10FFFF]', '', 'g')) > maximum
 then raise exception 'Text length invalid' using errcode='22023'; end if;
 return result;
end $$;

create function nhur_private.catalog_id(value jsonb)
returns text language plpgsql immutable set search_path='' as $$
declare id text := nhur_private.text_value(value,36,36);
begin
 if id !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$'
 then raise exception 'Invalid catalog identifier' using errcode='22023'; end if;
 return id;
end $$;

-- Keep the original operation handler and its receipt history behind the same public RPC.
alter function public.nhur_apply_operation(uuid,jsonb) set schema nhur_private;
revoke all on function nhur_private.nhur_apply_operation(uuid,jsonb) from public, anon, authenticated;

create function public.nhur_apply_operation(operation_id uuid, operation jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
 account uuid := auth.uid();
 kind text := operation->>'type';
 previous jsonb;
 item jsonb;
 sid text;
 cid text;
 rule text;
 rule_list jsonb;
 target uuid;
 label text;
begin
 if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
 if kind is null or kind not in ('create_space','create_channel','block','unblock') then
  perform nhur_private.nhur_apply_operation(operation_id, operation);
  return;
 end if;
 if operation_id is null or jsonb_typeof(operation) <> 'object' or length(operation::text)>60000
 then raise exception 'Invalid operation' using errcode='22023'; end if;

 perform pg_advisory_xact_lock(hashtextextended(account::text||operation_id::text,0));
 select r.payload into previous from nhur_private.receipts r
 where r.owner_id=account and r.operation_id=$1;
 if found then
  if previous<>operation then raise exception 'Operation identifier reused' using errcode='22023'; end if;
  return;
 end if;

 if kind in ('block','unblock') then
  if jsonb_typeof(operation->'userId') is distinct from 'string' or
     operation - (case when kind='block' then array['type','userId','name'] else array['type','userId'] end) <> '{}'::jsonb
  then raise exception 'Invalid account fields' using errcode='22023'; end if;
  target := (operation->>'userId')::uuid;
  if target=account then raise exception 'Invalid account' using errcode='22023'; end if;
  if kind='unblock' then
   delete from nhur_private.blocks where owner_id=account and blocked_id=target;
  else
   if operation ? 'name' then label := nhur_private.catalog_text(operation->'name',1,40); end if;
   insert into nhur_private.blocks(owner_id,blocked_id,display_label) values(account,target,label)
    on conflict(owner_id,blocked_id) do update set display_label=coalesce(excluded.display_label,nhur_private.blocks.display_label);
  end if;
 elsif kind='create_space' then
  item := operation->'space';
  if jsonb_typeof(item) is distinct from 'object' or
     item - array['id','name','description','category','art','rules','visibility'] <> '{}'::jsonb or
     operation - array['type','space','generalChannelId'] <> '{}'::jsonb
  then raise exception 'Invalid space fields' using errcode='22023'; end if;
  sid := nhur_private.catalog_id(item->'id');
  cid := nhur_private.catalog_id(operation->'generalChannelId');
  rule_list := item->'rules';
  if sid=cid or coalesce(item->>'visibility','') not in ('public','private') or
     coalesce(item->>'art','') not in ('pixel','world','role') or
     jsonb_typeof(rule_list) is distinct from 'array'
  then raise exception 'Invalid space configuration' using errcode='22023'; end if;
  if jsonb_array_length(rule_list)>20 then raise exception 'Too many rules' using errcode='22023'; end if;
  select coalesce(string_agg(nhur_private.catalog_text(r.value,1,500), E'\n' order by r.ordinality),'')
   into rule from jsonb_array_elements(rule_list) with ordinality r(value,ordinality);
  perform nhur_private.catalog_text(to_jsonb(rule),0,2000);
  perform pg_advisory_xact_lock(hashtextextended('nhur:spaces:'||account::text,0));
  if (select count(*) from nhur_private.spaces where owner_id=account)>=20
  then raise exception 'Space limit reached' using errcode='22023'; end if;
  insert into nhur_private.spaces(id,owner_id,name,description,category,art,accent,rules,visibility)
  values(sid,account,nhur_private.catalog_text(item->'name',1,60),nhur_private.catalog_text(item->'description',1,500),
   nhur_private.catalog_text(item->'category',1,40),item->>'art','cyan',rule_list,item->>'visibility');
  insert into nhur_private.memberships(user_id,space_id) values(account,sid);
  insert into nhur_private.channels(id,space_id,name,description)
   values(cid,sid,'General','Aquí empieza la conversación.');
 else
  item := operation->'channel';
  if jsonb_typeof(item) is distinct from 'object' or item - array['id','spaceId','name','description'] <> '{}'::jsonb or
     operation - array['type','channel'] <> '{}'::jsonb
  then raise exception 'Invalid channel fields' using errcode='22023'; end if;
  sid := nhur_private.catalog_text(item->'spaceId',1,128);
  cid := nhur_private.catalog_id(item->'id');
  if cid=sid then raise exception 'Invalid catalog identifier' using errcode='22023'; end if;
  -- The row locks serialize room creation and ownership/membership changes.
  perform s.id from nhur_private.spaces s join nhur_private.memberships m on m.space_id=s.id
   where s.id=sid and s.owner_id=account and m.user_id=account for update of s,m;
  if not found then raise exception 'Owner membership required' using errcode='42501'; end if;
  if (select count(*) from nhur_private.channels where space_id=sid)>=100
  then raise exception 'Channel limit reached' using errcode='22023'; end if;
  insert into nhur_private.channels(id,space_id,name,description)
   values(cid,sid,nhur_private.catalog_text(item->'name',1,60),nhur_private.catalog_text(item->'description',0,240));
 end if;
 insert into nhur_private.receipts(owner_id,operation_id,payload) values(account,operation_id,operation);
end $$;

create or replace function public.nhur_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare account uuid:=auth.uid(); result jsonb;
begin
 if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
 insert into nhur_private.profiles(user_id) values(account) on conflict do nothing;
 select jsonb_build_object(
 'profile',(select data from nhur_private.profiles where user_id=account),
 'spaces',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('ownerId',case when s.owner_id=account then account end,'id',s.id,'name',s.name,'description',s.description,'category',s.category,'art',s.art,'accent',s.accent,'rules',s.rules,'visibility',s.visibility)) order by s.name,s.id) from nhur_private.spaces s where nhur_private.can_read_space(s.id,account)),'[]'),
 'channels',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',c.id,'spaceId',c.space_id,'name',c.name,'description',c.description,'accent',c.accent)) order by c.name,c.id) from nhur_private.channels c where nhur_private.can_read_space(c.space_id,account)),'[]'),
 'memberships',coalesce((select jsonb_agg(space_id) from nhur_private.memberships where user_id=account),'[]'),
 'blockedAccounts',coalesce((select jsonb_agg(jsonb_build_object('userId',blocked_id::text,'name',display_label) order by blocked_id)
   from nhur_private.blocks where owner_id=account and display_label is not null),'[]'),
 'blocked',coalesce((select jsonb_agg(blocked_id::text) from nhur_private.blocks where owner_id=account),'[]'),
 'entries',coalesce((select jsonb_agg(jsonb_build_object('id',e.id::text,'spaceId',e.space_id,'channelId',e.channel_id,'authorId',e.author_id::text,'authorName',e.author_name,'title',e.title,'body',e.body,'art',e.art,'createdAt',to_char(e.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) order by e.created_at desc)
  from (select e.* from nhur_private.visible_entries e where (e.space_id is null or nhur_private.can_read_space(e.space_id,account))
   and not exists(select 1 from nhur_private.blocks b where (b.owner_id=account and b.blocked_id=e.author_id) or (b.blocked_id=account and b.owner_id=e.author_id))
   order by e.created_at desc limit 200) e),'[]'),
 'messages',coalesce((select jsonb_agg(jsonb_build_object('id',m.id::text,'channelId',m.channel_id,'authorId',m.author_id::text,'authorName',m.author_name,'body',m.body,'createdAt',to_char(m.created_at at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) order by m.created_at)
  from (select m.* from nhur_private.messages m join nhur_private.channels c on c.id=m.channel_id join nhur_private.memberships member on member.space_id=c.space_id and member.user_id=account
   where not exists(select 1 from nhur_private.blocks b where (b.owner_id=account and b.blocked_id=m.author_id) or (b.blocked_id=account and b.owner_id=m.author_id))
   order by m.created_at desc limit 500) m),'[]')
 ) into result;
 return result;
end $$;

revoke all on function nhur_private.catalog_text(jsonb,integer,integer), nhur_private.catalog_id(jsonb)
 from public, anon, authenticated;
revoke all on function public.nhur_apply_operation(uuid,jsonb) from public, anon;
grant execute on function public.nhur_apply_operation(uuid,jsonb) to authenticated;
commit;
