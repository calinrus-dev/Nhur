-- Closes what a review of these rules found before they were published. Each function below replaces its last version.
begin;

-- ── Texts that PostgreSQL cannot read ───────────────────────────────────────
-- What a card or a file carries after its mark, or null when it cannot become jsonb: a wrong escape, a number that is too
-- large or thousands of nested lists. Every reader goes through here, because one of those would break each query it is in.
create function nhur_private.wire_json(body text, mark text)
returns jsonb language plpgsql immutable set search_path='' as $$
begin
  return substr(body,length(mark)+1)::jsonb;
exception when data_exception or program_limit_exceeded then return null;
end $$;

create or replace function nhur_private.message_preview(body text, deleted boolean)
returns text language plpgsql immutable set search_path='' as $$
declare content jsonb;
begin
  if deleted then return 'Mensaje eliminado'; end if;
  if body like '[nhur:chat:v1]%' then
    content := nhur_private.wire_json(body,'[nhur:chat:v1]');
    if content is null then return 'Mensaje con formato'; end if;
    return coalesce(nullif(btrim(left(content->>'text',160)),''),'Smart Blocks');
  elsif body like '[nhur:media]%' then
    content := nhur_private.wire_json(body,'[nhur:media]');
    return case content->>'kind' when 'image' then 'Imagen' when 'audio' then 'Audio' else 'Archivo' end;
  elsif body like '[nhur:sticker]%' then return 'Sticker';
  end if;
  return left(body,160);
end $$;

create or replace function nhur_private.message_text(body text)
returns text language plpgsql immutable set search_path='' as $$
declare content jsonb;
begin
  if body like '[nhur:media]%' or body like '[nhur:sticker]%' then return ''; end if;
  if body not like '[nhur:chat:v1]%' then return body; end if;
  content := nhur_private.wire_json(body,'[nhur:chat:v1]');
  if content is null then return body; end if;
  return concat_ws(' ',content->>'text',(select string_agg(b::text,' ')
    from jsonb_array_elements(case when jsonb_typeof(content->'blocks')='array' then content->'blocks' else '[]' end) b
    where b->>'type' not in ('image','video','file')));
end $$;

create or replace function nhur_private.message_images(body text)
returns integer language sql immutable set search_path='' as $$
  select case when body like '[nhur:media]%' then case when nhur_private.wire_json(body,'[nhur:media]')->>'kind'='image' then 1 else 0 end
    when body like '[nhur:chat:v1]%' then least(10,(select count(*)
      from jsonb_path_query(nhur_private.wire_json(body,'[nhur:chat:v1]'),'$.blocks[*] ? (@.type=="image")')))::integer
    else 0 end;
$$;
create or replace function nhur_private.document_blocks(body text)
returns jsonb language sql immutable set search_path='' as $$
  select case when body like '[nhur:document:v1]%' then coalesce((select b from (select nhur_private.wire_json(body,'[nhur:document:v1]') b) parsed
    where jsonb_typeof(b)='array'),'[]') end;
$$;

create or replace function nhur_private.message_content(item jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
  kind text := coalesce(item->>'kind','text');
  roll jsonb;
  text_body text;
begin
  if kind not in ('text','action','narration','ooc','roll') then
    raise exception 'Invalid message kind' using errcode='22023';
  end if;
  if kind='roll' then
    roll := nhur_private.roll_dice(item->'roll');
    return jsonb_build_object('kind',kind,'roll',roll,
      'body',concat_ws(' · ',roll->>'label',(roll->>'formula')||' = '||(roll->>'total')));
  end if;
  -- What each account owns is not here yet, so only the form is checked. Readers ignore a bubble they do not know.
  if item->>'bubble' !~ '^bubble-[a-z]{1,30}$' then
    raise exception 'Invalid bubble' using errcode='22023';
  end if;
  text_body := nhur_private.catalog_text(item->'body',1,4000);
  perform nhur_private.require_valid(not exists(select 1 from unnest(array['[nhur:chat:v1]','[nhur:media]']) mark
    where starts_with(text_body,mark) and jsonb_typeof(nhur_private.wire_json(text_body,mark)) is distinct from 'object'),'Invalid message');
  return jsonb_build_object('kind',kind,'body',text_body,'bubble',item->'bubble');
end $$;

create or replace function nhur_private.op_message_edit(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  text_body text := nhur_private.catalog_text(operation->'body',1,4000);
  target nhur_private.messages%rowtype;
  direct nhur_private.direct_messages%rowtype;
  sid text;
  matches jsonb;
begin
  -- Cards and files are sent, never written over another message.
  perform nhur_private.require_valid(lower(ltrim(text_body)) not like '[nhur:%','Plain text required');
  if operation->>'messageId' like 'dmmsg:%' then
    direct := nhur_private.readable_direct(account,operation->'messageId');
    if direct.sender_id<>account or direct.kind='roll'
    then raise exception 'Message cannot be edited' using errcode='42501'; end if;
    update nhur_private.direct_messages set body=text_body,edited_at=date_trunc('milliseconds',now()) where id=direct.id;
    return;
  end if;
  target := nhur_private.readable_message(account,operation->'messageId');
  if target.author_id<>account or target.kind in ('roll','system') or
     not nhur_private.can_write_channel(account,target.channel_id)
  then raise exception 'Message cannot be edited' using errcode='42501'; end if;
  perform nhur_private.message_rules(account,target.channel_id,jsonb_build_object('kind',target.kind,'body',text_body,
    'masked',target.mask is not null,'edited',true));
  -- An edit answers to the words and the links that the Space filters, or it would be the way around them.
  select c.space_id into sid from nhur_private.channels c where c.id=target.channel_id;
  if sid is not null and not nhur_private.is_steward(account,sid) then
    select nhur_private.filter_matches(jsonb_agg(r),text_body,0,account,sid) into matches
      from nhur_private.space_filters f, jsonb_array_elements(f.filters) r where f.space_id=sid and r->>'kind' in ('words','links');
    perform nhur_private.require_valid(not coalesce(jsonb_path_exists(matches,'$[*] ? (@.action=="hold" || @.action=="pause")'),false),
      'The team has to see this text first');
    if jsonb_array_length(matches)>0 then
      insert into nhur_private.held_messages(id,space_id,channel_id,author_id,action,reasons,message)
        values(target.id,sid,target.channel_id,account,'flag',(select jsonb_agg(m-'action') from jsonb_array_elements(matches) m),
          to_jsonb(target)||jsonb_build_object('body',text_body))
        on conflict(id) do update set reasons=excluded.reasons,message=excluded.message,held_at=now();
      perform nhur_private.refresh_team(sid);
    end if;
  end if;
  update nhur_private.messages set body=text_body,edited_at=date_trunc('milliseconds',now()) where id=target.id;
end $$;

-- ── The first operations ────────────────────────────────────────────────────
-- They kept the whole operation in their receipt and had no limit. Now they go through the registry like the others.
create function nhur_private.op_join(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare sid text := nhur_private.key_value(operation->'spaceId');
begin
  if not exists(select 1 from nhur_private.spaces where id=sid and visibility='public')
  then raise exception 'Invitation required' using errcode='42501'; end if;
  insert into nhur_private.memberships(user_id,space_id) values(account,sid) on conflict do nothing;
end $$;
create function nhur_private.op_profile(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'profile';
  names jsonb := item->'identities';
begin
  perform nhur_private.require_valid(coalesce(jsonb_typeof(names),'null')='object','Invalid identities');
  perform nhur_private.require_valid((select count(*) from jsonb_each(names))<=128,'Too many identities');
  perform nhur_private.require_valid(not exists(select 1 from jsonb_each(names) i
    where length(i.key)>128 or jsonb_typeof(i.value)<>'string' or length(i.value#>>'{}')>40),'Invalid identity');
  -- The card travels in the same object and has its own operation.
  update nhur_private.profiles set updated_at=now(),data=jsonb_build_object('name',nhur_private.text_value(item->'name',1,40),
    'bio',nhur_private.text_value(item->'bio',0,240),'interests',nhur_private.text_value(item->'interests',0,160),
    'avatar',nhur_private.text_value(item->'avatar',0,128),'identities',names) where user_id=account;
end $$;
create function nhur_private.op_block(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target uuid := nhur_private.uuid_value(operation->'userId');
  label text;
begin
  perform nhur_private.require_fields(operation,array['type','userId','name']);
  perform nhur_private.require_valid(target<>account,'Invalid account');
  perform nhur_private.lock_direct(account,target);
  if operation ? 'name' then label := nhur_private.catalog_text(operation->'name',1,40); end if;
  insert into nhur_private.blocks(owner_id,blocked_id,display_label) values(account,target,label)
    on conflict(owner_id,blocked_id) do update set display_label=coalesce(excluded.display_label,nhur_private.blocks.display_label);
end $$;
create function nhur_private.op_unblock(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare target uuid := nhur_private.uuid_value(operation->'userId');
begin
  perform nhur_private.require_fields(operation,array['type','userId']);
  perform nhur_private.lock_direct(account,target);
  delete from nhur_private.blocks where owner_id=account and blocked_id=target;
end $$;
create function nhur_private.op_create_space(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'space';
  sid text := nhur_private.catalog_id(item->'id');
  cid text := nhur_private.catalog_id(operation->'generalChannelId');
  written text;
begin
  perform nhur_private.require_fields(operation,array['type','space','generalChannelId']);
  perform nhur_private.require_fields(item,array['id','name','description','category','art','rules','visibility']);
  perform nhur_private.require_valid(sid<>cid and jsonb_array_length(nhur_private.list_value(item->'rules',20))>=0,'Invalid space configuration');
  select coalesce(string_agg(nhur_private.catalog_text(r.value,1,500),E'\n' order by r.ordinality),'')
    into written from jsonb_array_elements(item->'rules') with ordinality r(value,ordinality);
  perform nhur_private.catalog_text(to_jsonb(written),0,2000);
  perform pg_advisory_xact_lock(hashtextextended('nhur:spaces:'||account::text,0));
  perform nhur_private.require_valid((select count(*) from nhur_private.spaces where owner_id=account)<20,'Space limit reached');
  insert into nhur_private.spaces(id,owner_id,name,description,category,art,accent,rules,visibility)
    values(sid,account,nhur_private.catalog_text(item->'name',1,60),nhur_private.catalog_text(item->'description',1,500),
      nhur_private.catalog_text(item->'category',1,40),nhur_private.option_value(item->'art',array['pixel','world','role']),'cyan',
      item->'rules',nhur_private.option_value(item->'visibility',array['public','private']));
  insert into nhur_private.memberships(user_id,space_id) values(account,sid);
  insert into nhur_private.channels(id,space_id,name,description) values(cid,sid,'General','Aquí empieza la conversación.');
end $$;
insert into nhur_private.operation_kinds(kind,per_minute) values ('join',20),('profile',20),('block',40),('unblock',40),('create_space',5);

create or replace function public.nhur_apply_operation(operation_id uuid, operation jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  registered nhur_private.operation_kinds%rowtype;
  previous jsonb;
  receipt jsonb;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if coalesce(operation->>'type','') not in ('age_correct','block','unblock','space_leave','care_report')
    and nhur_private.is_refused(account) then raise exception 'Not available for this account' using errcode='42501'; end if;
  select k.* into registered from nhur_private.operation_kinds k where k.kind = operation->>'type';
  if not found then raise exception 'Unknown operation' using errcode='22023'; end if;
  if operation_id is null or length(operation::text) > 60000
  then raise exception 'Invalid operation' using errcode='22023'; end if;

  -- The digest recognises an exact retry without keeping a second copy of what people write.
  receipt := jsonb_build_object('type', registered.kind,
    'digest', encode(sha256(convert_to(operation::text,'UTF8')),'hex'));
  perform pg_advisory_xact_lock(hashtextextended(account::text||operation_id::text,0));
  select r.payload into previous from nhur_private.receipts r
    where r.owner_id=account and r.operation_id=$1;
  if found then
    -- Receipts written before the registry hold the whole operation.
    if previous not in (receipt, operation) then
      raise exception 'Operation identifier reused' using errcode='22023';
    end if;
    return;
  end if;

  if registered.per_minute is not null then
    perform nhur_private.count_write(account, registered.kind, registered.per_minute);
  end if;
  insert into nhur_private.profiles(user_id) values(account) on conflict do nothing;
  execute format('select nhur_private.%I($1,$2)', 'op_'||registered.kind) using account, operation;
  insert into nhur_private.receipts(owner_id,operation_id,payload) values(account,operation_id,receipt);
end $$;
drop function nhur_private.apply_before_registry(uuid,jsonb);
drop function nhur_private.apply_before_direct_messages(uuid,jsonb);
drop function nhur_private.nhur_apply_operation(uuid,jsonb);
-- A receipt only has to recognise its retry. The old ones let go of the copy that they kept.
update nhur_private.receipts set payload=jsonb_build_object('type',payload->>'type',
  'digest',encode(sha256(convert_to(payload::text,'UTF8')),'hex')) where not payload ? 'digest';

-- ── Files ───────────────────────────────────────────────────────────────────
-- What an account takes up: the real size of what it has uploaded plus what it said it would upload. The size that a client
-- states is not proof of anything, so the uploads without finishing are limited too.
create function nhur_private.media_usage(account uuid)
returns table(bytes bigint, unfinished bigint) language plpgsql stable set search_path='' as $$
begin
  if to_regclass('storage.objects') is null then
    return query select coalesce(sum(m.size),0)::bigint,0::bigint from nhur_private.media m where m.owner_id=account;
    return;
  end if;
  return query execute $query$
    with stored as (select o.name,coalesce((o.metadata->>'size')::bigint,0) as size from storage.objects o
      where o.bucket_id='media' and o.name like $1||'/%'),
    waiting as (select m.size,m.created_at from nhur_private.media m where m.owner_id=$1::uuid
      and not exists(select 1 from stored s where s.name=$1||'/'||m.id::text))
    select (coalesce((select sum(size) from stored),0)+coalesce((select sum(size) from waiting),0))::bigint,
      (select count(*) from waiting where created_at>now()-interval '1 day')$query$ using account::text;
end $$;

create or replace function public.nhur_media_register(media_id uuid, mime_type text, byte_size integer, place jsonb,
  pixel_width integer default null, pixel_height integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  peer uuid;
  used record;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if media_id is null or jsonb_typeof(place) is distinct from 'object'
  then raise exception 'Invalid file' using errcode='22023'; end if;
  if place - array['spaceId','channelId','userId'] <> '{}'::jsonb
  then raise exception 'Invalid file' using errcode='22023'; end if;
  peer := (place->>'userId')::uuid;
  if (place ? 'spaceId' and not exists(select 1 from nhur_private.memberships m
        where m.user_id=account and m.space_id=place->>'spaceId'))
    or (place ? 'channelId' and not nhur_private.can_write_channel(account,place->>'channelId'))
    or (place ? 'userId' and (nhur_private.blocked_between(account,peer) or not exists(
        select 1 from nhur_private.direct_threads t
        where t.first_user=least(account,peer) and t.second_user=greatest(account,peer))))
  then raise exception 'Place unavailable' using errcode='42501'; end if;

  perform pg_advisory_xact_lock(hashtextextended('nhur:media:'||account::text,0));
  -- A retry of the same upload keeps its registration, shown where it says now.
  update nhur_private.media m set space_id=place->>'spaceId',channel_id=place->>'channelId',peer_id=peer
    where m.id=media_id and m.owner_id=account and m.mime=mime_type and m.size=byte_size;
  if found then return; end if;
  select * into used from nhur_private.media_usage(account);
  if used.bytes+byte_size>262144000 or used.unfinished>=20
  then raise exception 'Storage limit reached' using errcode='NH413'; end if;
  perform nhur_private.count_write(account,'media',30);
  insert into nhur_private.media(id,owner_id,mime,size,width,height,space_id,channel_id,peer_id)
    values(media_id,account,mime_type,byte_size,pixel_width,pixel_height,place->>'spaceId',place->>'channelId',peer);
end $$;

-- ── Decisions of someone above ──────────────────────────────────────────────
-- Whoever decided something, or someone of at least the same rank. Nobody undoes what was decided above them.
create function nhur_private.may_undo(account uuid, decider uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select decider is null or decider=account
    or nhur_private.member_rank(account,space_key)>=nhur_private.member_rank(decider,space_key);
$$;

create or replace function nhur_private.op_member_restore(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare applied nhur_private.moderation_actions%rowtype;
begin
  select a.* into applied from nhur_private.moderation_actions a
    where a.id=nhur_private.uuid_value(operation->'actionId') for update;
  perform nhur_private.require_allowed(applied.id is not null and
    nhur_private.has_permission(account,applied.space_id,nhur_private.sanction_permission(applied.kind)) and
    nhur_private.outranks(account,applied.target_id,applied.space_id) and
    nhur_private.may_undo(account,applied.actor_id,applied.space_id),'Permission required');
  -- A measure keeps its own record of having been lifted.
  if exists(select 1 from nhur_private.measure_cases c where c.id=applied.id and c.lifted_at is null) then
    perform nhur_private.op_measure_lift(account,jsonb_build_object('type','measure_lift','caseId',applied.id,
      'reason','Levantada por el equipo','at',operation->'at'));
    return;
  end if;
  update nhur_private.moderation_actions set revoked_at=statement_timestamp(),revoked_by=account
    where id=applied.id and revoked_at is null;
  perform nhur_private.refresh_account(applied.target_id);
end $$;

create or replace function nhur_private.op_entry_moderate(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target nhur_private.entries%rowtype;
  measure text := nhur_private.option_value(operation->'action',array['hide','restore']);
  until timestamptz;
begin
  perform nhur_private.require_fields(operation,array['type','entryId','action','reason','expiresAt','at']);
  select e.* into target from nhur_private.entries e where e.id=nhur_private.uuid_value(operation->'entryId') for no key update;
  perform nhur_private.require_allowed(nhur_private.can_moderate_entry(account,target,'hide_entries')
    -- What was withdrawn only comes back with the permission that withdrew it.
    and (nhur_private.has_permission(account,target.space_id,'delete_entries') or not exists(
      select 1 from nhur_private.hidden_entries h where h.entry_id=target.id and h.kind='delete'))
    and not exists(select 1 from nhur_private.hidden_entries h where h.entry_id=target.id
      and not nhur_private.may_undo(account,h.actor_id,target.space_id)),'Permission required');
  if measure='restore' then
    delete from nhur_private.hidden_entries where entry_id=target.id;
  else
    if operation->>'expiresAt' is not null then
      until := nhur_private.moment_value(operation->'expiresAt');
      perform nhur_private.require_valid(until>statement_timestamp(),'The measure has already ended');
    end if;
    perform nhur_private.hide_entry(target,account,'hide',operation->>'reason',until);
  end if;
  perform nhur_private.refresh_account(target.author_id);
  perform nhur_private.refresh_space(target.space_id);
end $$;

create or replace function nhur_private.op_measure_apply(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'measure';
  content jsonb := nullif(item->'content','null');
  key uuid := nhur_private.uuid_value(item->'id');
  sid text := nhur_private.key_value(item->'spaceId');
  target uuid := nhur_private.uuid_value(item->'targetId');
  sort text := nhur_private.option_value(item->'kind',array['remove','warn','mute','kick','ban']);
  why text := btrim(nhur_private.catalog_text(item->'reason',1,500));
  until timestamptz;
  thing text;
  about uuid;
  rule jsonb;
  had jsonb;
  kept jsonb;
  label text;
  written nhur_private.entries%rowtype;
  said nhur_private.messages%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','measure','at']);
  perform nhur_private.require_fields(item,array['id','spaceId','targetId','kind','ruleId','reason','expiresAt','content','reportId','heldId']);
  if exists(select 1 from nhur_private.measure_cases c where c.id=key and c.actor_id=account) then return; end if;
  if content is not null then
    perform nhur_private.require_fields(content,array['kind','id']);
    thing := nhur_private.option_value(content->'kind',array['message','entry']);
    about := nhur_private.uuid_value(content->'id');
  end if;
  perform nhur_private.require_valid(sort<>'remove' or about is not null,'Nothing to remove');
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.can_measure(account,target,sid,sort,thing)
    and (about is null or nhur_private.can_measure(account,target,sid,'remove',thing)),'Permission required');
  if item->>'expiresAt' is not null then until := nhur_private.moment_value(item->'expiresAt'); end if;
  perform nhur_private.check_end(sort,until);
  if item->>'ruleId' is not null then
    select r into rule from jsonb_array_elements(nhur_private.charter_of(sid)->'rules') r where r->>'id'=item->>'ruleId';
    perform nhur_private.require_valid(rule is not null,'That rule has changed');
  end if;
  select jsonb_build_object('member',nhur_private.is_member(target,sid),
    'staff',(select t.level from nhur_private.space_staff t where t.space_id=sid and t.user_id=target),
    'roleIds',coalesce((select jsonb_agg(m.role_id order by m.role_id) from nhur_private.space_role_members m
      where m.space_id=sid and m.user_id=target),'[]'),
    'channelIds',coalesce((select jsonb_agg(m.channel_id) from nhur_private.channel_members m
      where m.space_id=sid and m.user_id=target),'[]')) into had;
  if thing='entry' then
    select e.* into written from nhur_private.entries e
      where e.id=about and e.author_id=target and e.space_id=sid for no key update;
    perform nhur_private.require_allowed(found,'Entry unavailable');
    label := written.title;
    -- One that someone above withdrew stays as they left it.
    if not exists(select 1 from nhur_private.hidden_entries h where h.entry_id=written.id
      and (h.kind='delete' or not nhur_private.may_undo(account,h.actor_id,sid)))
    then perform nhur_private.hide_entry(written,account,'hide',why,null); end if;
  elsif thing='message' then
    select m.* into said from nhur_private.messages m join nhur_private.channels c on c.id=m.channel_id
      where m.id=about and m.author_id=target and m.deleted_at is null and c.space_id=sid
        and nhur_private.can_read_channel(account,m.channel_id) for no key update of m;
    perform nhur_private.require_allowed(found,'Message unavailable');
    label := left(nhur_private.message_preview(said.body,false),500);
    kept := to_jsonb(said)||jsonb_build_object('reactions',coalesce((select jsonb_agg(jsonb_build_object('user_id',r.user_id,
      'emoji',r.emoji,'created_at',r.created_at)) from nhur_private.message_reactions r where r.message_id=about),'[]'));
    perform nhur_private.op_message_delete(account,jsonb_build_object('type','message_delete','messageId',about));
  end if;
  if sort in ('mute','kick','ban') then
    perform nhur_private.op_member_moderate(account,jsonb_build_object('type','member_moderate','action',jsonb_build_object(
      'id',key,'spaceId',sid,'targetId',target,'actorId',account,'kind',sort,'reason',why,'expiresAt',item->'expiresAt')));
  end if;
  if item->>'reportId' is not null then
    perform nhur_private.attend_report(account,sid,nhur_private.uuid_value(item->'reportId'),coalesce(rule->>'title',''));
  end if;
  if item->>'heldId' is not null then
    delete from nhur_private.held_messages h where h.id=nhur_private.uuid_value(item->'heldId') and h.space_id=sid and h.author_id=target;
  end if;
  insert into nhur_private.measure_cases(id,space_id,target_id,target_name,actor_id,by_owner,kind,rule_id,rule_title,reason,
      expires_at,content_kind,content_id,excerpt,kept,had,report_id)
    values(key,sid,target,left(coalesce(nhur_private.display_name(target,sid,null),'Miembro'),40),account,
      exists(select 1 from nhur_private.spaces s where s.id=sid and s.owner_id=account),sort,rule->>'id',
      coalesce(rule->>'title',''),why,until,thing,about,label,kept,had,
      case when item->>'reportId' is not null then nhur_private.uuid_value(item->'reportId') end);
  perform nhur_private.refresh_account(target);
  perform nhur_private.refresh_team(sid);
end $$;

-- ── Votes that apply by themselves ──────────────────────────────────────────
-- A role that opens a Channel or stands with the team is given by a person, even if it carries no permissions.
create or replace function nhur_private.applies_alone(space_key text, change jsonb)
returns boolean language sql stable set search_path='' as $$
  select case change->>'kind' when 'rule' then true when 'channel' then true
    when 'role' then exists(select 1 from nhur_private.space_roles r
      where r.space_id=space_key and r.id=change->>'roleId' and cardinality(r.permissions)=0 and r.rank<500
        and not exists(select 1 from nhur_private.channel_role_access a where a.space_id=r.space_id and a.role_id=r.id)) else false end;
$$;
-- Votes that a decision like that needs: one in ten people and never fewer than three, unless there are not so many.
create function nhur_private.binding_quorum(space_key text)
returns integer language sql stable set search_path='' as $$
  select least(1000,count(*),greatest(3,ceil(count(*)/10.0)))::integer from nhur_private.memberships m where m.space_id=space_key;
$$;

create or replace function nhur_private.op_proposal_open(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'proposal';
  key uuid := nhur_private.uuid_value(item->'id');
  sid text := nhur_private.key_value(item->'spaceId');
  names text[];
  closing timestamptz := nhur_private.moment_value(item->'closesAt');
  binds boolean;
begin
  perform nhur_private.require_fields(operation,array['type','proposal','at']);
  perform nhur_private.require_fields(item,array['id','spaceId','title','detail','options','change','closesAt','quorum']);
  if exists(select 1 from nhur_private.proposals p where p.id=key and p.author_id=account) then return; end if;
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.can_propose(account,sid),'You cannot propose here');
  select array_agg(btrim(nhur_private.catalog_text(o,1,60)) order by n) into names
    from jsonb_array_elements(nhur_private.list_value(item->'options',6)) with ordinality list(o,n);
  perform nhur_private.require_valid(cardinality(names)>=2
    and (select count(distinct lower(o))=count(*) from unnest(names) o),'Between two and six different options');
  -- Five minutes of margin for the clock of the device.
  perform nhur_private.require_valid(closing between statement_timestamp()+interval '55 minutes'
    and statement_timestamp()+interval '14 days 5 minutes','A vote lasts between one hour and 14 days');
  perform nhur_private.check_change(sid,item->'change');
  perform nhur_private.require_valid(not exists(select 1 from nhur_private.proposals p where p.space_id=sid and p.author_id=account
    and p.closed_at is null and p.withdrawn_at is null and p.closes_at>statement_timestamp()),'You already have an open vote');
  perform nhur_private.require_valid((select count(*) from nhur_private.proposals p where p.space_id=sid
    and p.closed_at is null and p.withdrawn_at is null and p.closes_at>statement_timestamp())<10,'Too many open votes');
  binds := (nhur_private.governance_of(sid)).binding and nhur_private.applies_alone(sid,item->'change');
  insert into nhur_private.proposals(id,space_id,author_id,author_name,title,detail,options,change,closes_at,quorum,binding)
    values(key,sid,account,left(coalesce(nhur_private.display_name(account,sid,null),'Miembro'),40),
      btrim(nhur_private.catalog_text(item->'title',1,100)),btrim(nhur_private.catalog_text(item->'detail',0,1000)),names,item->'change',
      closing,greatest(nhur_private.integer_value(item->'quorum',1,1000),case when binds then nhur_private.binding_quorum(sid) else 1 end),binds);
  perform nhur_private.announce_proposal(key);
end $$;

-- ── Closed Channels and walls ───────────────────────────────────────────────
create or replace function nhur_private.op_channel_update(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  cid text := nhur_private.key_value(operation->'channelId');
  patch jsonb := operation->'patch';
  sid text;
  room nhur_private.channels%rowtype;
  item jsonb;
  decoration jsonb := '{}';
begin
  perform nhur_private.require_fields(operation,array['type','channelId','patch']);
  perform nhur_private.require_fields(patch,array['name','description','access','accent','customColor','kind','groupId',
    'position','icon','cover','topic','rules','theme','slowMode','roleAccess','features','rating']);
  select c.* into room from nhur_private.channels c where c.id=cid for update;
  sid := room.space_id;
  -- Arranging Channels is not reading them: a closed one is changed by whoever is inside.
  perform nhur_private.require_allowed(coalesce(nhur_private.has_permission(account,sid,'manage_channels')
    and nhur_private.channel_admits(account,room),false),'Permission required');
  if patch ? 'icon' then decoration := decoration || jsonb_build_object('icon',nhur_private.catalog_text(patch->'icon',0,40)); end if;
  if patch ? 'cover' then decoration := decoration || jsonb_build_object('cover',nhur_private.picture_value(patch->'cover')); end if;
  if patch ? 'topic' then decoration := decoration || jsonb_build_object('topic',nhur_private.catalog_text(patch->'topic',0,500)); end if;
  if patch ? 'rules' then decoration := decoration || jsonb_build_object('rules',nhur_private.catalog_text(patch->'rules',0,4000)); end if;
  if patch ? 'theme' then decoration := decoration || jsonb_build_object('theme',nhur_private.theme_value(patch->'theme')); end if;
  if patch ? 'rating' then
    decoration := decoration || jsonb_build_object('rating',nhur_private.authored_rating(account,patch->'rating'));
  end if;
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
    extras=case when decoration->'rating'='null' then (c.extras || decoration) - 'rating' else c.extras || decoration end
  where c.id=cid;
  -- Closing a Channel keeps inside the person who closed it.
  if patch->>'access'='invite' and room.access='open' then
    insert into nhur_private.channel_members(channel_id,space_id,user_id) values(cid,sid,account) on conflict do nothing;
  end if;
end $$;

-- The global wall of a person is for whoever shares a Space with them. The same for everyone: a different answer would tell
-- who has said to be a minor.
create or replace function nhur_private.can_read_wall(account uuid, wall uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select account=wall or (not nhur_private.blocked_between(account,wall) and case when space_key is not null
    then nhur_private.is_member(account,space_key) and nhur_private.is_member(wall,space_key)
      and (not nhur_private.is_restricted(wall,space_key,array['hide_profile'])
        or nhur_private.has_permission(account,space_key,'hide_profiles'))
    else exists(select 1 from nhur_private.memberships a join nhur_private.memberships b using(space_id)
      where a.user_id=account and b.user_id=wall) end);
$$;

revoke all on all functions in schema nhur_private from public, anon, authenticated;
commit;
