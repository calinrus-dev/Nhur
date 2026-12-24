-- Notices with the app closed. The database decides who is told what, with the rules of `pushFor` in packages/domain, and
-- pg_net takes it to the push service of Expo, which delivers it through Google or Apple. docs/PUSH.md
begin;

-- Hosted projects offer the extension. Without it everything else works the same and nobody is told.
do $$
begin
  if exists(select 1 from pg_available_extensions where name='pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;
end $$;

-- ── Devices ─────────────────────────────────────────────────────────────────
create table nhur_private.push_devices (
  -- The address that Expo gives to one installation of the app. Whoever signed in there last keeps it.
  token text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  -- Signing out ends the session, and the notices with it.
  session_id uuid not null,
  platform text not null,
  time_zone text not null,
  -- What is silenced on this device: a Channel, a group or `dm:<userId>`.
  muted text[] not null,
  saved_at timestamptz not null default now(),
  -- One notice at a time is followed until its delivery, to learn when the app is no longer there: first the request of
  -- pg_net and the place of the device in it, then the ticket that Expo gave.
  request_id bigint,
  place integer,
  ticket text,
  sent_at timestamptz
);
create index push_devices_account on nhur_private.push_devices(user_id);
alter table nhur_private.push_devices enable row level security;
revoke all on nhur_private.push_devices from public, anon, authenticated;

create function public.nhur_push_register(device jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  address text;
  zone text;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform nhur_private.require_fields(device,array['token','platform','timeZone','muted']);
  address := nhur_private.text_value(device->'token',1,200);
  perform nhur_private.require_valid(address ~ '^Expo(nent)?PushToken\[[^][:space:][]+\]$','Invalid device');
  zone := nhur_private.text_value(device->'timeZone',1,64);
  -- An unknown one has to fail here, and not later while someone else sends a message.
  perform now() at time zone zone;
  perform nhur_private.count_write(account,'push_device',20);
  insert into nhur_private.push_devices(token,user_id,session_id,platform,time_zone,muted)
    values(address,account,(auth.jwt()->>'session_id')::uuid,nhur_private.option_value(device->'platform',array['android','ios']),
      zone,array(select jsonb_array_elements_text(nhur_private.text_list(device->'muted',250,160))))
    on conflict(token) do update set user_id=excluded.user_id,session_id=excluded.session_id,platform=excluded.platform,
      time_zone=excluded.time_zone,muted=excluded.muted,saved_at=now();
  delete from nhur_private.push_devices d where d.user_id=account and d.token not in (
    select k.token from nhur_private.push_devices k where k.user_id=account order by k.saved_at desc,k.token limit 10);
end $$;
create function public.nhur_push_discard(device_token text)
returns void language sql security definer set search_path='' as $$
  delete from nhur_private.push_devices d where d.token=device_token and d.user_id=auth.uid();
$$;
create function nhur_private.has_devices(account uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.push_devices d where d.user_id=account);
$$;

-- ── What it says ────────────────────────────────────────────────────────────
-- One line of a message, with the words of `messageLine` in packages/domain. This does not read the format, so it covers
-- everything from the first mark of a hidden fragment to the last one: it may hide more than the app, never less.
create function nhur_private.message_line(body text)
returns text language plpgsql immutable set search_path='' as $$
declare
  content jsonb;
  line text := body;
begin
  if body like '[nhur:media]%' then
    content := nhur_private.wire_json(body,'[nhur:media]');
    line := case content->>'kind' when 'audio' then 'Nota de voz' when 'image' then concat_ws(' · ','Imagen',content->>'name')
      else concat_ws(' · ','Archivo',content->>'name') end;
  elsif body like '[nhur:sticker]%' then
    line := concat_ws(' · ','Sticker',case substr(body,length('[nhur:sticker]')+1) when 'ghost' then 'Fantasma'
      when 'orbit' then 'Planeta' when 'spark' then 'Estrella' when 'coffee' then 'Café' end);
  elsif body like '[nhur:chat:v1]%' then
    line := coalesce(nullif(btrim(nhur_private.wire_json(body,'[nhur:chat:v1]')->>'text'),''),'Smart Blocks');
  end if;
  line := regexp_replace(line,'\|\|.+\|\|','▒▒▒▒▒▒');
  line := regexp_replace(line,'nhur:/[^\s<>"|*]+','Enlace de Nhur','gi');
  line := regexp_replace(line,'\*\*(\S(?:.*?\S)??)\*\*','\1','g');
  line := regexp_replace(line,'\*(\S(?:[^*\n]*?\S)??)\*','\1','g');
  line := btrim(regexp_replace(line,'\s+',' ','g'));
  return case when length(line)>180 then left(line,179)||'…' else line end;
end $$;
-- A lock screen is in front of every door, so a notice counts the warnings of the place and not only its own.
create function nhur_private.strictest_rating(variadic ratings jsonb[])
returns jsonb language sql immutable set search_path='' as $$
  select nhur_private.rating_value(jsonb_build_object('age',nhur_private.rated_age(variadic ratings),'reasons',
    (select coalesce(jsonb_agg(distinct reason),'[]') from unnest(ratings) r, jsonb_array_elements_text(r->'reasons') reason)));
$$;
create function nhur_private.told(line text, rating jsonb)
returns text language sql immutable set search_path='' as $$
  select case when rating is null then line else nhur_private.covered_line(rating) end;
$$;

-- ── Sending ─────────────────────────────────────────────────────────────────
-- Tells one person, on each device that can take it now. `thread` is the conversation when there is one, and `goal` a
-- `PushTarget`. Each person goes in their own request, so an address that Expo rejects only spoils theirs.
create function nhur_private.push_to(person uuid, thread text, title text, line text, goal jsonb)
returns void language plpgsql set search_path='' as $$
declare
  young boolean;
  notices jsonb;
  addresses text[];
  sent bigint;
begin
  if not nhur_private.has_devices(person) or nhur_private.is_refused(person)
    or to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then return; end if;
  young := nhur_private.is_minor(person);
  select array_agg(d.token order by d.token), jsonb_agg(
      jsonb_build_object('to',d.token,'title',title,'body',line,'data',goal,'priority','high')
      -- iOS stacks a thread. Android does not, so the latest notice takes the place of the one before.
      || case d.platform when 'ios' then jsonb_build_object('threadId',thread,'sound','default')
        else jsonb_build_object('tag',thread,'channelId','people') end
      -- What a phone without connection could not take before the night does not arrive during it.
      || case when young then jsonb_build_object('expiration',extract(epoch from
        (date_trunc('day',now() at time zone d.time_zone)+interval '22 hours') at time zone d.time_zone)::bigint) else '{}' end
      order by d.token) into addresses,notices
    from nhur_private.push_devices d
      join auth.sessions s on s.id=d.session_id and s.user_id=d.user_id and (s.not_after is null or s.not_after>now())
    where d.user_id=person and thread<>all(d.muted)
      -- Same hours as `quietHour` in packages/domain, on the clock of the device.
      and (not young or extract(hour from now() at time zone d.time_zone) between 8 and 21);
  if notices is null then return; end if;
  sent := net.http_post(url:='https://exp.host/--/api/v2/push/send',body:=notices);
  -- Writing to someone never waits for another message that is being told to them.
  update nhur_private.push_devices d set request_id=sent,place=array_position(addresses,d.token)-1,sent_at=now()
    where d.token in (select k.token from nhur_private.push_devices k where k.token=any(addresses)
      and k.request_id is null and k.ticket is null for update skip locked);
exception when others then
  -- An extension out of order, or a time zone that an update took away: what someone writes is not lost for that.
  raise warning 'Notice not sent: %', sqlerrm;
end $$;

-- ── Who is told ─────────────────────────────────────────────────────────────
create function nhur_private.push_direct() returns trigger
language plpgsql set search_path='' as $$
declare thread text := 'dm:'||new.sender_id::text;
begin
  if nhur_private.has_devices(new.recipient_id) and not nhur_private.blocked_between(new.sender_id,new.recipient_id)
    and nhur_private.reaches_age(new.recipient_id,nhur_private.rated_age(new.rating)) then
    perform nhur_private.push_to(new.recipient_id,thread,new.author_name,nhur_private.told(
        case new.kind when 'roll' then '🎲 '||new.body else nhur_private.message_line(new.body) end,new.rating),
      jsonb_build_object('to','chat','id',thread,'message','dmmsg:'||new.id::text));
  end if;
  return null;
end $$;
create trigger push_direct after insert on nhur_private.direct_messages
  for each row execute function nhur_private.push_direct();

-- In a Channel or a group, only whoever is mentioned or answered.
create function nhur_private.push_message() returns trigger
language plpgsql set search_path='' as $$
declare
  place text;
  line text;
  reader record;
begin
  select concat_ws(' · ',c.name,s.name),nhur_private.told(
      case new.kind when 'roll' then '🎲 '||new.body else nhur_private.message_line(new.body) end,
      nhur_private.strictest_rating(s.presentation->'rating',c.extras->'rating',new.rating)) into place,line
    from nhur_private.channels c left join nhur_private.spaces s on s.id=c.space_id where c.id=new.channel_id;
  for reader in select p.id,bool_or(p.answered) as answered from (
      select unnest(new.mentions) as id,false as answered
      union all select r.author_id,true from nhur_private.messages r where r.id=new.reply_to) p
    where p.id<>new.author_id and nhur_private.has_devices(p.id) group by p.id order by p.id
  loop
    if nhur_private.can_read_channel(reader.id,new.channel_id) and not nhur_private.blocked_between(reader.id,new.author_id)
      and nhur_private.reaches_age(reader.id,nhur_private.rated_age(new.rating)) then
      perform nhur_private.push_to(reader.id,new.channel_id,coalesce(new.mask->>'name',new.author_name)
          ||case when reader.answered then ' te respondió en ' else ' te mencionó en ' end||place,line,
        jsonb_build_object('to','chat','id',new.channel_id,'message',new.id::text));
    end if;
  end loop;
  return null;
end $$;
create trigger push_message after insert on nhur_private.messages
  for each row when (new.reply_to is not null or new.mentions<>'{}') execute function nhur_private.push_message();

create function nhur_private.push_answer() returns trigger
language plpgsql set search_path='' as $$
declare
  reader uuid := (select c.author_id from nhur_private.comments c where c.id=new.parent_id);
  rating jsonb;
  goal jsonb;
begin
  if reader=new.author_id or not nhur_private.has_devices(reader) or not nhur_private.can_read_comment(reader,new) then return null; end if;
  if new.entry_id is not null then
    select nhur_private.strictest_rating(s.presentation->'rating',c.extras->'rating',e.rating) into rating from nhur_private.entries e
      left join nhur_private.spaces s on s.id=e.space_id left join nhur_private.channels c on c.id=e.channel_id where e.id=new.entry_id;
    goal := jsonb_build_object('to','entry','id',new.entry_id::text,'comment',new.id::text);
  elsif new.page_id is not null then
    select nhur_private.strictest_rating(s.presentation->'rating',p.rating,p.published->'rating') into rating
      from nhur_private.wiki_pages p join nhur_private.spaces s on s.id=p.space_id where p.id=new.page_id;
    goal := jsonb_build_object('to','wiki','id',new.page_id::text);
  else
    select nhur_private.strictest_rating(s.presentation->'rating') into rating from nhur_private.spaces s where s.id=new.space_id;
    goal := jsonb_strip_nulls(jsonb_build_object('to','wall','id',new.wall_id::text,'space',new.space_id));
  end if;
  perform nhur_private.push_to(reader,new.parent_id::text,new.author_name||' respondió a tu comentario',
    nhur_private.told(nhur_private.message_line(new.body),rating),goal);
  return null;
end $$;
create trigger push_answer after insert on nhur_private.comments
  for each row when (new.parent_id is not null) execute function nhur_private.push_answer();

create function nhur_private.push_group() returns trigger
language plpgsql set search_path='' as $$
declare host uuid := nhur_private.group_owner(new.channel_id);
begin
  if new.user_id<>host and nhur_private.has_devices(new.user_id) and not nhur_private.blocked_between(new.user_id,host) then
    perform nhur_private.push_to(new.user_id,new.channel_id,coalesce((select nullif(p.data->>'name','') from nhur_private.profiles p
        where p.user_id=host),'Miembro')||' te ha añadido a un grupo',(select c.name from nhur_private.channels c where c.id=new.channel_id),
      jsonb_build_object('to','chat','id',new.channel_id));
  end if;
  return null;
end $$;
create trigger push_group after insert on nhur_private.group_members
  for each row execute function nhur_private.push_group();

-- Who moves a Channel invites its people to the Space where it goes. The invitation waits in the old Channel.
create function nhur_private.push_move() returns trigger
language plpgsql set search_path='' as $$
declare f record;
begin
  select k.moved_by,k.to_space_id,k.to_channel_id,k.to_name,c.name,c.space_id into f from nhur_private.channel_forwards k
    join nhur_private.channels c on c.id=k.channel_id where k.channel_id=new.channel_id;
  if nhur_private.has_devices(new.user_id) and not nhur_private.blocked_between(new.user_id,f.moved_by)
    and nhur_private.can_receive_back(new.user_id,f.to_space_id) then
    perform nhur_private.push_to(new.user_id,new.channel_id,
      coalesce(nhur_private.display_name(f.moved_by,f.space_id,null),'Miembro')||' te invita a un Entorno',
      'El Canal '||f.name||case when f.to_channel_id is null then ' ahora es un Entorno: «' else ' se ha mudado a otro Entorno, como «' end||f.to_name||'».',
      jsonb_build_object('to','chat','id',new.channel_id));
  end if;
  return null;
end $$;
create trigger push_move after insert on nhur_private.channel_forward_guests
  for each row execute function nhur_private.push_move();

-- The reason is between the team and that person, so it waits inside. The pause of a filter reaches someone who is writing.
create function nhur_private.push_measure() returns trigger
language plpgsql set search_path='' as $$
declare place text := (select s.name from nhur_private.spaces s where s.id=new.space_id);
begin
  perform nhur_private.push_to(new.target_id,new.id::text,
    case when new.decided_at is not null then 'Han respondido a tu recurso en '||place else place||case new.kind
      when 'remove' then ' retiró algo que publicaste' when 'warn' then ' te ha dado un aviso' when 'mute' then ' ha silenciado tus mensajes'
      when 'kick' then ' te ha sacado' else ' ha suspendido tu acceso' end end,
    case when new.decided_at is not null then 'Toca para leer la respuesta.'
      else 'Lee el motivo y pide una revisión si no estás de acuerdo.' end,
    jsonb_build_object('to','measure','id',new.id::text));
  return null;
end $$;
create trigger push_measure_taken after insert on nhur_private.measure_cases
  for each row when (not new.by_filter) execute function nhur_private.push_measure();
create trigger push_measure_answered after update of decided_at on nhur_private.measure_cases
  for each row when (old.decided_at is null and new.decided_at is not null) execute function nhur_private.push_measure();

-- ── Devices that are gone ───────────────────────────────────────────────────
-- Expo asks to stop writing to an app that was uninstalled. It says so when it takes a notice or, a quarter of an hour
-- later, in its receipt.
create function nhur_private.check_devices()
returns void language plpgsql set search_path='' as $$
declare
  d record;
  said jsonb;
  due text[];
  asked bigint;
begin
  delete from nhur_private.push_devices k where not exists(select 1 from auth.sessions s where s.id=k.session_id);
  if to_regclass('net._http_response') is null then return; end if;
  for d in select k.token,k.ticket,k.place,a.content from nhur_private.push_devices k join net._http_response a on a.id=k.request_id loop
    said := nhur_private.wire_json(d.content,'')->'data';
    said := case when d.ticket is null then said->d.place else said->d.ticket end;
    if said->'details'->>'error'='DeviceNotRegistered' then
      delete from nhur_private.push_devices where token=d.token;
    else
      update nhur_private.push_devices set request_id=null,ticket=case when d.ticket is null then said->>'id' end where token=d.token;
    end if;
  end loop;
  -- Answers are kept for some hours and receipts for a day. What was lost starts again with the next notice.
  update nhur_private.push_devices set request_id=null,ticket=null where sent_at<now()-interval '1 day';
  select array_agg(k.ticket) into due from (select p.ticket from nhur_private.push_devices p
    where p.request_id is null and p.ticket is not null and p.sent_at<now()-interval '15 minutes' limit 1000) k;
  if due is null then return; end if;
  asked := net.http_post(url:='https://exp.host/--/api/v2/push/getReceipts',body:=jsonb_build_object('ids',due));
  update nhur_private.push_devices set request_id=asked where ticket=any(due);
end $$;
create or replace function nhur_private.do_chores()
returns void language plpgsql set search_path='' as $$
declare due uuid;
begin
  for due in select p.id from nhur_private.proposals p where p.closed_at is null and p.withdrawn_at is null
      and p.closes_at<=statement_timestamp() order by p.closes_at limit 50 loop
    perform nhur_private.settle_proposal(due);
  end loop;
  delete from nhur_private.spaces s using nhur_private.space_closures c where c.space_id=s.id and c.erases_at<=statement_timestamp();
  update nhur_private.measure_cases set kept=null where kept is not null
    and created_at<statement_timestamp()-interval '30 days' and (appealed_at is null or decided_at is not null);
  delete from nhur_private.held_messages where held_at<statement_timestamp()-interval '30 days';
  delete from nhur_private.ownership_offers where expires_at<=statement_timestamp();
  delete from nhur_private.desk_claims where claimed_at<statement_timestamp()-interval '1 day';
  -- It reads what belongs to an extension, and the rest of the work does not wait for that.
  begin
    perform nhur_private.check_devices();
  exception when others then raise warning 'Devices not checked: %', sqlerrm;
  end;
end $$;

revoke all on all functions in schema nhur_private from public, anon, authenticated;
revoke all on function public.nhur_push_register(jsonb), public.nhur_push_discard(text) from public, anon;
grant execute on function public.nhur_push_register(jsonb), public.nhur_push_discard(text) to authenticated;
commit;
