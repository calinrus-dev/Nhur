-- Broadcast from the database. Every topic is private and clients cannot publish data:
-- they only send typing signals on `typing:` topics and presence on `space:` topics.
--   channel:<channelId>  message, message_patch, feature, refresh
--   space:<spaceId>      feature, refresh, presence
--   user:<userId>        direct, feature, refresh
--   typing:<channelId> and typing:dm:<lower userId>:<higher userId>
-- `refresh` asks the reader to load again what it is allowed to see.
begin;

-- The realtime schema belongs to the hosted service. Without it writes work the same.
create function nhur_private.broadcast(topic text, event text, payload jsonb)
returns void language plpgsql set search_path='' as $$
begin
  if to_regprocedure('realtime.send(jsonb,text,text,boolean)') is not null then
    perform realtime.send(payload,event,topic,true);
  end if;
end $$;
-- Rows of FeatureCollections that changed, and the keys of those that are gone.
-- Pins go by message id, Space profiles by spaceId:userId and votes by entryId:blockId:userId.
create function nhur_private.broadcast_feature(topic text, upsert jsonb, remove jsonb)
returns void language sql set search_path='' as $$
  select nhur_private.broadcast(topic,'feature',jsonb_build_object('upsert',upsert,'remove',remove));
$$;

-- Everyone in a topic receives the same text. When a member must not see this author, or the
-- quoted one, the topic only says that there is something new and each reader asks for it.
create function nhur_private.message_restricted(m nhur_private.messages)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.channels c join nhur_private.memberships p on p.space_id=c.space_id
      join nhur_private.blocks b on b.owner_id=m.author_id and b.blocked_id=p.user_id where c.id=m.channel_id)
    or exists(select 1 from nhur_private.messages r join nhur_private.channels c on c.id=r.channel_id
      join nhur_private.blocks b on r.author_id in (b.owner_id,b.blocked_id)
      join nhur_private.memberships p on p.space_id=c.space_id and p.user_id<>r.author_id
        and p.user_id in (b.owner_id,b.blocked_id) where r.id=m.reply_to);
$$;

create function nhur_private.announce_message() returns trigger
language plpgsql set search_path='' as $$
declare topic text := 'channel:'||new.channel_id;
begin
  if nhur_private.message_restricted(new) then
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
create trigger announce_message after insert or update of body,edited_at,deleted_at on nhur_private.messages
  for each row execute function nhur_private.announce_message();

create function nhur_private.send_direct(m nhur_private.direct_messages)
returns void language sql set search_path='' as $$
  select nhur_private.broadcast('user:'||person::text,'direct',
    jsonb_build_object('message',nhur_private.direct_message_json(m,person)))
  from unnest(array[m.sender_id,m.recipient_id]) person
  where not nhur_private.blocked_between(m.sender_id,m.recipient_id);
$$;
create function nhur_private.announce_direct() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.send_direct(new);
  return null;
end $$;
create trigger announce_direct after insert or update of body,edited_at,deleted_at on nhur_private.direct_messages
  for each row execute function nhur_private.announce_direct();

create function nhur_private.announce_reactions() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.broadcast('channel:'||m.channel_id,'message_patch',jsonb_build_object('id',m.id::text,
      'patch',jsonb_build_object('reactions',nhur_private.reactions_json(m.id,null))))
    from nhur_private.messages m
    where m.id in (select c.message_id from changed c) and m.deleted_at is null;
  perform nhur_private.send_direct(d) from nhur_private.direct_messages d
    where d.id in (select c.direct_id from changed c) and d.deleted_at is null;
  return null;
end $$;
-- Depth 0 leaves out the cascade of a deleted account, which would announce every old reaction.
create trigger announce_reaction_added after insert on nhur_private.message_reactions
  referencing new table as changed for each statement execute function nhur_private.announce_reactions();
create trigger announce_reaction_removed after delete on nhur_private.message_reactions
  referencing old table as changed for each statement when (pg_trigger_depth()=0)
  execute function nhur_private.announce_reactions();

create function nhur_private.announce_pin() returns trigger
language plpgsql set search_path='' as $$
declare
  pin nhur_private.message_pins := case when tg_op='INSERT' then new else old end;
  audience record;
begin
  -- A reader without an account id gets the Channel form of the pin.
  for audience in
    select 'channel:'||m.channel_id as topic, null::uuid as account from nhur_private.messages m where m.id=pin.message_id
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
create trigger announce_pin_added after insert on nhur_private.message_pins
  for each row execute function nhur_private.announce_pin();
create trigger announce_pin_removed after delete on nhur_private.message_pins
  for each row when (pg_trigger_depth()=0) execute function nhur_private.announce_pin();

create function nhur_private.announce_membership() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.broadcast('user:'||(case when tg_op='INSERT' then new.user_id else old.user_id end)::text,'refresh','{}');
  if tg_op='DELETE' then
    perform nhur_private.broadcast_feature('space:'||old.space_id,'{}',
      jsonb_build_object('spaceProfiles',jsonb_build_array(old.space_id||':'||old.user_id::text)));
  end if;
  return null;
end $$;
create trigger announce_membership_added after insert on nhur_private.memberships
  for each row execute function nhur_private.announce_membership();
create trigger announce_membership_removed after delete on nhur_private.memberships
  for each row when (pg_trigger_depth()=0) execute function nhur_private.announce_membership();

create function nhur_private.announce_block() returns trigger
language plpgsql set search_path='' as $$
declare pair nhur_private.blocks := case when tg_op='INSERT' then new else old end;
begin
  perform nhur_private.broadcast('user:'||person::text,'refresh','{}')
    from unnest(array[pair.owner_id,pair.blocked_id]) person;
  return null;
end $$;
create trigger announce_block_added after insert on nhur_private.blocks
  for each row execute function nhur_private.announce_block();
create trigger announce_block_removed after delete on nhur_private.blocks
  for each row when (pg_trigger_depth()=0) execute function nhur_private.announce_block();

create function nhur_private.announce_channels() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.broadcast('space:'||c.space_id,'refresh','{}') from (select distinct space_id from changed) c;
  return null;
end $$;
create trigger announce_channels_added after insert on nhur_private.channels
  referencing new table as changed for each statement execute function nhur_private.announce_channels();
create trigger announce_channels_changed after update on nhur_private.channels
  referencing new table as changed for each statement execute function nhur_private.announce_channels();
create trigger announce_channels_removed after delete on nhur_private.channels
  referencing old table as changed for each statement when (pg_trigger_depth()=0)
  execute function nhur_private.announce_channels();

-- Lives in `public` because the policies run it as the signed-in account. It only answers
-- about that account.
create function public.nhur_topic_access(topic text, publishing boolean)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  area text := split_part(topic,':',1);
  target text := substr(topic,length(split_part(topic,':',1))+2);
  pair text[];
begin
  if account is null or topic is null or target='' then return false; end if;
  case area
  when 'user' then return not publishing and target=account::text;
  when 'channel' then return not publishing and nhur_private.can_read_channel(account,target);
  when 'space' then
    return exists(select 1 from nhur_private.memberships m where m.user_id=account and m.space_id=target)
      and nhur_private.can_read_space(target,account);
  when 'typing' then
    pair := regexp_match(target,'^dm:([0-9a-f-]{36}):([0-9a-f-]{36})$');
    if pair is not null then
      return exists(select 1 from nhur_private.direct_threads t where account in (t.first_user,t.second_user)
        and t.first_user::text=pair[1] and t.second_user::text=pair[2]
        and not nhur_private.blocked_between(t.first_user,t.second_user));
    end if;
    return case when publishing then nhur_private.can_write_channel(account,target)
      else nhur_private.can_read_channel(account,target) end;
  else return false;
  end case;
end $$;

do $$
begin
  if to_regclass('realtime.messages') is null or to_regprocedure('realtime.topic()') is null then return; end if;
  execute $policy$create policy nhur_receive on realtime.messages for select to authenticated using (
    extension in ('broadcast','presence') and public.nhur_topic_access((select realtime.topic()),false))$policy$;
  execute $policy$create policy nhur_publish on realtime.messages for insert to authenticated with check (
    ((extension='broadcast' and (select realtime.topic()) like 'typing:%') or
     (extension='presence' and (select realtime.topic()) like 'space:%'))
    and public.nhur_topic_access((select realtime.topic()),true))$policy$;
end $$;

revoke all on all functions in schema nhur_private from public, anon, authenticated;
revoke all on function public.nhur_topic_access(text,boolean) from public, anon;
grant execute on function public.nhur_topic_access(text,boolean) to authenticated;
commit;
