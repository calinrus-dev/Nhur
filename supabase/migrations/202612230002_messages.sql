-- Messages with kind, Mask, reply, dice, mentions, reactions, edits and pins, for Channels
-- and directs, plus cursor history.
--
-- These functions hold the simplest rule that is safe on its own. The community
-- migrations replace them with `create or replace`, keeping names and parameters:
--   has_permission, can_read_channel, can_write_channel, message_rules, mask_for_message,
--   channel_listed, entry_listed, space_json, channel_json, entry_json, profile_json.
begin;

-- ── Rules ───────────────────────────────────────────────────────────────────
create function nhur_private.has_permission(account uuid, space_key text, permission text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.spaces s join nhur_private.memberships m
    on m.space_id=s.id and m.user_id=s.owner_id where s.id=space_key and s.owner_id=account);
$$;
create function nhur_private.can_read_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.channels c join nhur_private.memberships m
    on m.space_id=c.space_id and m.user_id=account where c.id=channel_key);
$$;
create function nhur_private.can_write_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.can_read_channel(account,channel_key);
$$;
-- Channel settings that depend on the content. `content` is
-- { kind, body, masked: boolean, edited: boolean }. Raises when the message is not accepted.
create function nhur_private.message_rules(account uuid, channel_key text, content jsonb)
returns void language plpgsql stable set search_path='' as $$ begin return; end $$;
-- { id, name, avatar, color } when the account may speak as that Mask in the Space.
create function nhur_private.mask_for_message(account uuid, space text, mask_id uuid)
returns jsonb language sql stable set search_path='' as $$ select null::jsonb $$;
create function nhur_private.channel_listed(c nhur_private.channels, account uuid)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.can_read_space(c.space_id,account);
$$;
create function nhur_private.entry_listed(e nhur_private.entries, account uuid)
returns boolean language sql stable set search_path='' as $$
  select (e.space_id is null or nhur_private.can_read_space(e.space_id,account))
    and not exists(select 1 from nhur_private.hidden_entries h where h.entry_id=e.id);
$$;

create function nhur_private.blocked_between(first_account uuid, second_account uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.blocks b where
    (b.owner_id=first_account and b.blocked_id=second_account) or
    (b.owner_id=second_account and b.blocked_id=first_account));
$$;
create function nhur_private.iso_time(moment timestamptz)
returns text language sql stable set search_path='' as $$
  select to_char(moment at time zone 'UTC','YYYY-MM-DD"T"HH24:MI:SS.MS"Z"');
$$;

-- ── Storage ─────────────────────────────────────────────────────────────────
alter table nhur_private.messages drop constraint messages_body_check;
alter table nhur_private.messages
  add column kind text not null default 'text' check(kind in ('text','action','narration','ooc','roll','system')),
  -- Name and look the character had when it spoke.
  add column mask jsonb check(jsonb_typeof(mask)='object'),
  add column reply_to uuid references nhur_private.messages(id) on delete set null,
  add column roll jsonb check(jsonb_typeof(roll)='object'),
  add column bubble text,
  add column mentions uuid[] not null default '{}',
  add column edited_at timestamptz,
  add column deleted_at timestamptz,
  -- Deleted by the team and not by its author.
  add column withdrawn boolean not null default false,
  add constraint messages_body_check check(length(body)<=4000 and (deleted_at is not null or length(btrim(body))>0));
alter table nhur_private.direct_messages drop constraint direct_messages_body_check;
alter table nhur_private.direct_messages
  add column kind text not null default 'text' check(kind in ('text','action','narration','ooc','roll')),
  add column reply_to uuid references nhur_private.direct_messages(id) on delete set null,
  add column roll jsonb check(jsonb_typeof(roll)='object'),
  add column bubble text,
  add column mentions uuid[] not null default '{}',
  add column edited_at timestamptz,
  add column deleted_at timestamptz,
  add constraint direct_messages_body_check check(length(body)<=4000 and (deleted_at is not null or length(btrim(body))>0));

-- Clients page with the millisecond timestamp they were given, so the column holds no more
-- precision than that. Otherwise rows inside the same millisecond would be skipped.
alter table nhur_private.messages alter column created_at set default date_trunc('milliseconds',now());
alter table nhur_private.direct_messages alter column created_at set default date_trunc('milliseconds',now());
update nhur_private.messages set created_at=date_trunc('milliseconds',created_at)
  where created_at<>date_trunc('milliseconds',created_at);
update nhur_private.direct_messages set created_at=date_trunc('milliseconds',created_at)
  where created_at<>date_trunc('milliseconds',created_at);

drop index nhur_private.messages_channel_latest;
create index messages_channel_page on nhur_private.messages(channel_id,created_at desc,id desc);
create index messages_latest on nhur_private.messages(created_at desc,id desc);
create index messages_replies on nhur_private.messages(reply_to) where reply_to is not null;
create index messages_author on nhur_private.messages(author_id);
create index direct_messages_page on nhur_private.direct_messages
  (least(sender_id,recipient_id),greatest(sender_id,recipient_id),created_at desc,id desc);
create index direct_messages_replies on nhur_private.direct_messages(reply_to) where reply_to is not null;

-- One table for both conversations: exactly one of the two references is set.
create table nhur_private.message_reactions (
  message_id uuid references nhur_private.messages(id) on delete cascade,
  direct_id uuid references nhur_private.direct_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  emoji text not null check(length(emoji) between 1 and 16),
  created_at timestamptz not null default clock_timestamp(),
  check(num_nonnulls(message_id,direct_id)=1),
  unique nulls not distinct(message_id,direct_id,user_id,emoji)
);
create index message_reactions_direct on nhur_private.message_reactions(direct_id) where direct_id is not null;
create index message_reactions_account on nhur_private.message_reactions(user_id);
create table nhur_private.message_pins (
  message_id uuid unique references nhur_private.messages(id) on delete cascade,
  direct_id uuid unique references nhur_private.direct_messages(id) on delete cascade,
  pinned_by uuid not null references auth.users(id) on delete cascade,
  pinned_at timestamptz not null default date_trunc('milliseconds',now()),
  check(num_nonnulls(message_id,direct_id)=1)
);
create index message_pins_account on nhur_private.message_pins(pinned_by);
alter table nhur_private.message_reactions enable row level security;
alter table nhur_private.message_pins enable row level security;
revoke all on nhur_private.message_reactions, nhur_private.message_pins from public, anon, authenticated;

-- ── JSON ────────────────────────────────────────────────────────────────────
-- Same wording as messagePreview in packages/domain.
create function nhur_private.message_preview(body text, deleted boolean)
returns text language plpgsql immutable set search_path='' as $$
declare content jsonb;
begin
  if deleted then return 'Mensaje eliminado'; end if;
  if body like '[nhur:chat:v1]%' then
    content := substr(body,length('[nhur:chat:v1]')+1)::jsonb;
    return coalesce(nullif(btrim(left(content->>'text',160)),''),'Smart Blocks');
  elsif body like '[nhur:media]%' then
    content := substr(body,length('[nhur:media]')+1)::jsonb;
    return case content->>'kind' when 'image' then 'Imagen' when 'audio' then 'Audio' else 'Archivo' end;
  elsif body like '[nhur:sticker]%' then return 'Sticker';
  end if;
  return left(body,160);
exception when invalid_text_representation then return 'Mensaje con formato';
end $$;

create function nhur_private.reactions_json(message_key uuid, direct_key uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_object_agg(r.emoji,r.accounts),'{}') from (
    select emoji, jsonb_agg(user_id::text order by created_at,user_id) as accounts
    from nhur_private.message_reactions where message_id=message_key or direct_id=direct_key group by emoji
  ) r;
$$;

create function nhur_private.message_json(m nhur_private.messages)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id',m.id::text,'channelId',m.channel_id,'authorId',m.author_id::text,'authorName',m.author_name,
    'body',m.body,'createdAt',nhur_private.iso_time(m.created_at),
    'kind',nullif(m.kind,'text'),'roll',m.roll,'bubble',m.bubble,
    'replyTo',(select jsonb_build_object('id',r.id::text,'authorName',coalesce(r.mask->>'name',r.author_name),
        'preview',nhur_private.message_preview(r.body,r.deleted_at is not null))
      from nhur_private.messages r where r.id=m.reply_to),
    'mentions',case when cardinality(m.mentions)>0 then to_jsonb(m.mentions) end,
    'reactions',nullif(nhur_private.reactions_json(m.id,null),'{}'),
    'editedAt',nhur_private.iso_time(m.edited_at),'deletedAt',nhur_private.iso_time(m.deleted_at),
    -- Readers learn that the team did it, not who.
    'deletedBy',case when m.withdrawn then 'team' end))
    -- Outside the strip: a Mask without a picture says `avatar: null`.
    || case when m.mask is null then '{}' else jsonb_build_object('mask',m.mask) end;
$$;
-- The quoted text of a blocked account stays hidden from the reader.
create function nhur_private.message_json(m nhur_private.messages, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select case when m.reply_to is not null and exists(select 1 from nhur_private.messages r
      where r.id=m.reply_to and nhur_private.blocked_between(account,r.author_id))
    then nhur_private.message_json(m) - 'replyTo' else nhur_private.message_json(m) end;
$$;
-- A direct is named after the other person, so its JSON depends on who reads it.
create function nhur_private.direct_message_json(m nhur_private.direct_messages, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id','dmmsg:'||m.id::text,
    'channelId','dm:'||(case when m.sender_id=account then m.recipient_id else m.sender_id end)::text,
    'authorId',m.sender_id::text,'authorName',m.author_name,'body',m.body,
    'createdAt',nhur_private.iso_time(m.created_at),'kind',nullif(m.kind,'text'),'roll',m.roll,'bubble',m.bubble,
    'replyTo',(select jsonb_build_object('id','dmmsg:'||r.id::text,'authorName',r.author_name,
        'preview',nhur_private.message_preview(r.body,r.deleted_at is not null))
      from nhur_private.direct_messages r where r.id=m.reply_to),
    'mentions',case when cardinality(m.mentions)>0 then to_jsonb(m.mentions) end,
    'reactions',nullif(nhur_private.reactions_json(null,m.id),'{}'),
    'editedAt',nhur_private.iso_time(m.edited_at),'deletedAt',nhur_private.iso_time(m.deleted_at)));
$$;
create function nhur_private.pin_json(p nhur_private.message_pins, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object(
    'channelId',case when p.message_id is not null
      then (select m.channel_id from nhur_private.messages m where m.id=p.message_id)
      else (select 'dm:'||(case when d.sender_id=account then d.recipient_id else d.sender_id end)::text
        from nhur_private.direct_messages d where d.id=p.direct_id) end,
    'messageId',coalesce(p.message_id::text,'dmmsg:'||p.direct_id::text),
    'pinnedBy',p.pinned_by::text,'pinnedAt',nhur_private.iso_time(p.pinned_at));
$$;
-- `pins` of FeatureCollections, for nhur_features().
create function nhur_private.pins_json(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(nhur_private.pin_json(p,account) order by p.pinned_at desc),'[]')
  from nhur_private.message_pins p
  left join nhur_private.messages m on m.id=p.message_id
  left join nhur_private.direct_messages d on d.id=p.direct_id
  where (nhur_private.can_read_channel(account,m.channel_id) and not nhur_private.blocked_between(account,m.author_id))
    or (account in (d.sender_id,d.recipient_id) and not nhur_private.blocked_between(d.sender_id,d.recipient_id));
$$;

create function nhur_private.space_json(s nhur_private.spaces, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('ownerId',case when s.owner_id=account then account end,
    'id',s.id,'name',s.name,'description',s.description,'category',s.category,'art',s.art,'accent',s.accent,
    'rules',s.rules,'visibility',s.visibility));
$$;
create function nhur_private.channel_json(c nhur_private.channels)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('id',c.id,'spaceId',c.space_id,'name',c.name,
    'description',c.description,'accent',c.accent));
$$;
create function nhur_private.entry_json(e nhur_private.entries, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',e.id::text,'spaceId',e.space_id,'channelId',e.channel_id,'authorId',e.author_id::text,
    'authorName',e.author_name,'title',e.title,'body',e.body,'art',e.art,'createdAt',nhur_private.iso_time(e.created_at));
$$;
create function nhur_private.profile_json(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select data from nhur_private.profiles where user_id=account;
$$;

-- ── Content ─────────────────────────────────────────────────────────────────
-- Accepts d20, 2d6, 4d8+3. The numbers always come from here, never from the client.
create function nhur_private.roll_dice(request jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
  parts text[] := regexp_match(regexp_replace(nhur_private.text_value(request->'formula',2,40),'\s','','g'),
    '^(\d{1,3})?d(\d{1,4})([+-]\d{1,4})?$','i');
  amount integer := coalesce(parts[1],'1')::integer;
  sides integer := parts[2]::integer;
  modifier integer := coalesce(parts[3],'0')::integer;
  dice integer[];
begin
  if parts is null or amount not between 1 and 100 or sides not between 2 and 1000
  then raise exception 'Invalid dice formula' using errcode='22023'; end if;
  -- The first 32 bits of a v4 UUID come from the system's secure generator.
  select array_agg(('x'||left(gen_random_uuid()::text,8))::bit(32)::bigint % sides + 1)
    into dice from generate_series(1,amount);
  return jsonb_strip_nulls(jsonb_build_object(
    'formula',amount||'d'||sides||case when modifier<>0 then to_char(modifier,'FMSG9999') else '' end,
    'dice',dice,'sides',sides,'modifier',modifier,'total',(select sum(d) from unnest(dice) d)+modifier,
    'label',case when jsonb_typeof(request->'label')='string' and btrim(request->>'label')<>''
      then nhur_private.catalog_text(request->'label',1,80) end));
end $$;

-- Kind, body, dice and bubble of a new message, in the same shape for Channels and directs.
create function nhur_private.message_content(item jsonb)
returns jsonb language plpgsql volatile set search_path='' as $$
declare
  kind text := coalesce(item->>'kind','text');
  roll jsonb;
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
  return jsonb_build_object('kind',kind,'body',nhur_private.catalog_text(item->'body',1,4000),'bubble',item->'bubble');
end $$;

-- Directs hold plain text, a sticker or one file that its sender registered for this same conversation.
create function nhur_private.direct_text(body text, sender uuid, peer uuid)
returns void language plpgsql stable set search_path='' as $$
begin
  if lower(ltrim(body)) not like '[nhur:%' or body ~ '^\[nhur:sticker\][a-z]{1,20}$' then return; end if;
  if body not like '[nhur:media]%' or not exists(select 1 from nhur_private.media m
    where m.id::text=substr(body,length('[nhur:media]')+1)::jsonb->>'id' and m.owner_id=sender and m.peer_id=peer)
  then raise exception 'Plain text required' using errcode='22023'; end if;
end $$;

-- Delivery, preferences and blocks of two people are decided one at a time.
create function nhur_private.lock_direct(first_account uuid, second_account uuid)
returns void language plpgsql set search_path='' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('nhur:direct:'||least(first_account,second_account)::text,0));
  perform pg_advisory_xact_lock(hashtextextended('nhur:direct:'||greatest(first_account,second_account)::text,0));
end $$;

-- ── Operations ──────────────────────────────────────────────────────────────
create function nhur_private.op_message(account uuid, operation jsonb)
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
  if sid is null or not exists(select 1 from nhur_private.memberships where user_id=account and space_id=sid)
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
    select array_agg(m.user_id) into mentioned from nhur_private.memberships m
      where m.space_id=sid and m.user_id::text in (select jsonb_array_elements_text(item->'mentions'));
  end if;
  insert into nhur_private.messages(id,channel_id,author_id,author_name,body,kind,mask,reply_to,roll,mentions,bubble)
  values((item->>'id')::uuid,cid,account,nhur_private.display_name(account,sid,cid),content->>'body',content->>'kind',
    spoken,reply,content->'roll',coalesce(mentioned,'{}'),content->>'bubble');
end $$;

create function nhur_private.op_direct_message(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  peer uuid := (operation->>'peerId')::uuid;
  policy text;
  content jsonb;
  reply uuid;
  mentioned uuid[];
  author text;
begin
  if operation - array['type','peerId','messageId','body','createdAt','kind','roll','replyTo','mentions','bubble'] <> '{}'::jsonb
  then raise exception 'Invalid direct message fields' using errcode='22023'; end if;
  if peer is null or peer=account then raise exception 'Direct conversation unavailable' using errcode='42501'; end if;
  content := nhur_private.message_content(operation);
  perform nhur_private.direct_text(content->>'body',account,peer);
  perform nhur_private.lock_direct(account,peer);
  select p.policy into policy from nhur_private.direct_preferences p where p.user_id=peer;
  if policy='closed' or nhur_private.blocked_between(account,peer) or not (
    exists(select 1 from nhur_private.direct_threads t
      where t.first_user=least(account,peer) and t.second_user=greatest(account,peer))
    or (coalesce(policy,'existing')='shared' and exists(select 1 from nhur_private.memberships a
      join nhur_private.memberships b using(space_id) where a.user_id=account and b.user_id=peer))
  ) then raise exception 'Direct conversation unavailable' using errcode='42501'; end if;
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
  insert into nhur_private.direct_messages(id,sender_id,recipient_id,author_name,body,kind,reply_to,roll,mentions,bubble)
    values(nhur_private.catalog_id(operation->'messageId')::uuid,account,peer,coalesce(author,'Miembro'),
      content->>'body',content->>'kind',reply,content->'roll',coalesce(mentioned,'{}'),content->>'bubble');
end $$;

-- Locks and returns the message when the account can read it. Directs use the `dmmsg:` prefix.
create function nhur_private.readable_message(account uuid, message_key jsonb)
returns nhur_private.messages language plpgsql set search_path='' as $$
declare found_message nhur_private.messages%rowtype;
begin
  select m.* into found_message from nhur_private.messages m
    where m.id=nhur_private.catalog_id(message_key)::uuid for no key update;
  if not found or found_message.deleted_at is not null or
     not nhur_private.can_read_channel(account,found_message.channel_id) or
     nhur_private.blocked_between(account,found_message.author_id)
  then raise exception 'Message unavailable' using errcode='42501'; end if;
  return found_message;
end $$;
create function nhur_private.readable_direct(account uuid, message_key jsonb)
returns nhur_private.direct_messages language plpgsql set search_path='' as $$
declare found_message nhur_private.direct_messages%rowtype;
begin
  select m.* into found_message from nhur_private.direct_messages m
    where m.id=nhur_private.catalog_id(to_jsonb(substr(message_key#>>'{}',7)))::uuid for no key update;
  if not found or found_message.deleted_at is not null or
     account not in (found_message.sender_id,found_message.recipient_id) or
     nhur_private.blocked_between(found_message.sender_id,found_message.recipient_id)
  then raise exception 'Message unavailable' using errcode='42501'; end if;
  return found_message;
end $$;

create function nhur_private.op_message_react(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  choice text := nhur_private.text_value(operation->'emoji',1,16);
  target uuid;
  direct uuid;
begin
  if choice ~ '[A-Za-z<>[:space:]]' or jsonb_typeof(operation->'on') is distinct from 'boolean'
  then raise exception 'Invalid reaction' using errcode='22023'; end if;
  if operation->>'messageId' like 'dmmsg:%'
  then direct := (nhur_private.readable_direct(account,operation->'messageId')).id;
  else target := (nhur_private.readable_message(account,operation->'messageId')).id; end if;
  if not (operation->>'on')::boolean then
    delete from nhur_private.message_reactions r where (r.message_id=target or r.direct_id=direct)
      and r.user_id=account and r.emoji=choice;
    return;
  end if;
  insert into nhur_private.message_reactions(message_id,direct_id,user_id,emoji)
    values(target,direct,account,choice) on conflict do nothing;
  if (select count(distinct r.emoji) from nhur_private.message_reactions r
      where r.message_id=target or r.direct_id=direct)>20
  then raise exception 'Too many different reactions' using errcode='22023'; end if;
end $$;

create function nhur_private.op_message_edit(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  text_body text := nhur_private.catalog_text(operation->'body',1,4000);
  target nhur_private.messages%rowtype;
  direct nhur_private.direct_messages%rowtype;
begin
  if operation->>'messageId' like 'dmmsg:%' then
    direct := nhur_private.readable_direct(account,operation->'messageId');
    if direct.sender_id<>account or direct.kind='roll'
    then raise exception 'Message cannot be edited' using errcode='42501'; end if;
    perform nhur_private.direct_text(text_body,account,null);
    update nhur_private.direct_messages set body=text_body,edited_at=date_trunc('milliseconds',now()) where id=direct.id;
    return;
  end if;
  target := nhur_private.readable_message(account,operation->'messageId');
  if target.author_id<>account or target.kind in ('roll','system') or
     not nhur_private.can_write_channel(account,target.channel_id)
  then raise exception 'Message cannot be edited' using errcode='42501'; end if;
  perform nhur_private.message_rules(account,target.channel_id,jsonb_build_object('kind',target.kind,'body',text_body,
    'masked',target.mask is not null,'edited',true));
  update nhur_private.messages set body=text_body,edited_at=date_trunc('milliseconds',now()) where id=target.id;
end $$;

-- What was written is erased, not hidden. Only the place in the conversation remains.
create function nhur_private.op_message_delete(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  key uuid;
  sid text;
  target nhur_private.messages%rowtype;
begin
  if operation->>'messageId' like 'dmmsg:%' then
    key := nhur_private.catalog_id(to_jsonb(substr(operation->>'messageId',7)))::uuid;
    perform 1 from nhur_private.direct_messages where id=key and sender_id=account for no key update;
    if not found then raise exception 'Message unavailable' using errcode='42501'; end if;
    update nhur_private.direct_messages set body='',roll=null,reply_to=null,mentions='{}',edited_at=null,
      deleted_at=date_trunc('milliseconds',now()) where id=key and deleted_at is null;
    delete from nhur_private.message_reactions where direct_id=key;
    delete from nhur_private.message_pins where direct_id=key;
    return;
  end if;
  key := nhur_private.catalog_id(operation->'messageId')::uuid;
  -- Authors keep this right after leaving the Space.
  select m.* into target from nhur_private.messages m where m.id=key for no key update;
  if not found then raise exception 'Message unavailable' using errcode='42501'; end if;
  if target.author_id<>account then
    select c.space_id into sid from nhur_private.channels c where c.id=target.channel_id;
    -- `outranks` arrives with the hierarchy of the community migrations.
    if not nhur_private.has_permission(account,sid,'delete_messages') or
       not nhur_private.outranks(account,target.author_id,sid)
    then raise exception 'Permission required' using errcode='42501'; end if;
  end if;
  update nhur_private.messages set body='',mask=null,roll=null,reply_to=null,mentions='{}',edited_at=null,
    deleted_at=date_trunc('milliseconds',now()),withdrawn=target.author_id<>account where id=key and deleted_at is null;
  delete from nhur_private.message_reactions where message_id=key;
  delete from nhur_private.message_pins where message_id=key;
end $$;

create function nhur_private.op_message_pin(account uuid, operation jsonb)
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
       (nhur_private.has_permission(account,sid,'manage_channels') or nhur_private.has_permission(account,sid,'delete_messages'))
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

insert into nhur_private.operation_kinds(kind,per_minute) values
  ('message',null),('direct_message',null),
  ('message_react',120),('message_edit',40),('message_delete',60),('message_pin',20);
-- Earlier receipts kept the text. Deleting a message must leave no copy of it.
update nhur_private.receipts set payload=jsonb_build_object('type','message',
  'digest',encode(sha256(convert_to(payload::text,'UTF8')),'hex')) where payload->>'type'='message' and payload ? 'message';

-- ── Reading ─────────────────────────────────────────────────────────────────
create function public.nhur_channel_history(channel_key text, before_at timestamptz default null,
  before_id text default null, page_size integer default 50)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  wanted integer := least(greatest(coalesce(page_size,50),1),100);
  peer uuid;
  -- Messages of a direct reach the client with a prefix. Both spellings are valid cursors.
  cursor_id uuid := nullif(regexp_replace(before_id,'^dmmsg:',''),'')::uuid;
  page jsonb;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if (before_at is null) <> (cursor_id is null) then raise exception 'Invalid cursor' using errcode='22023'; end if;
  if channel_key like 'dm:%' then
    peer := nhur_private.catalog_id(to_jsonb(substr(channel_key,4)))::uuid;
    if peer=account or nhur_private.blocked_between(account,peer)
    then raise exception 'Conversation unavailable' using errcode='42501'; end if;
    select coalesce(jsonb_agg(nhur_private.direct_message_json(d,account) order by d.created_at desc,d.id desc),'[]')
      into page from (
        select m.* from nhur_private.direct_messages m
        where least(m.sender_id,m.recipient_id)=least(account,peer)
          and greatest(m.sender_id,m.recipient_id)=greatest(account,peer)
          and (before_at is null or (m.created_at,m.id)<(before_at,cursor_id))
        order by m.created_at desc,m.id desc limit wanted+1) d;
  else
    if not nhur_private.can_read_channel(account,channel_key)
    then raise exception 'Conversation unavailable' using errcode='42501'; end if;
    select coalesce(jsonb_agg(nhur_private.message_json(c,account) order by c.created_at desc,c.id desc),'[]')
      into page from (
        select m.* from nhur_private.messages m
        where m.channel_id=channel_key and (before_at is null or (m.created_at,m.id)<(before_at,cursor_id))
          and not nhur_private.blocked_between(account,m.author_id)
        order by m.created_at desc,m.id desc limit wanted+1) c;
  end if;
  -- One extra row tells whether there is more. The answer goes from oldest to newest.
  return jsonb_build_object('hasOlder',jsonb_array_length(page)>wanted,
    'messages',coalesce((select jsonb_agg(item.value order by item.position desc)
      from jsonb_array_elements(page) with ordinality item(value,position) where item.position<=wanted),'[]'));
end $$;

create or replace function public.nhur_snapshot()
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
  with history as (
    select case when t.first_user=account then t.second_user else t.first_user end as peer, t.last_at
    from nhur_private.direct_threads t where account in (t.first_user,t.second_user)
  ), shared as (
    select distinct b.user_id as peer from nhur_private.memberships a join nhur_private.memberships b using(space_id)
    join nhur_private.direct_preferences p on p.user_id=b.user_id and p.policy='shared'
    where a.user_id=account and b.user_id<>account
  ), visible as (
    select peer, h.last_at, coalesce(nullif(p.data->>'name',''),'Miembro') as name,
      coalesce(d.policy,'existing')<>'closed' as writable
    from history h full join shared s using(peer)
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
      from nhur_private.channels c where nhur_private.channel_listed(c,account)),'[]'),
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
drop function nhur_private.snapshot_before_direct_messages();

revoke all on all functions in schema nhur_private from public, anon, authenticated;
revoke all on function public.nhur_snapshot(), public.nhur_channel_history(text,timestamptz,text,integer) from public, anon;
grant execute on function public.nhur_snapshot(), public.nhur_channel_history(text,timestamptz,text,integer) to authenticated;
commit;
