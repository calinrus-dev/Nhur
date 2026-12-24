-- Who each thing is for, the private age of each account, what a report is about and the crest of a role.
-- What an account does not reach stays in the database: it is not in its copy, its history or its topics.
begin;

-- ── Storage ─────────────────────────────────────────────────────────────────
-- Null is for everyone. Spaces keep theirs in `presentation` and Channels in `extras`.
alter table nhur_private.entries add column rating jsonb;
alter table nhur_private.wiki_pages add column rating jsonb;
alter table nhur_private.masks add column rating jsonb;
alter table nhur_private.messages add column rating jsonb;
alter table nhur_private.direct_messages add column rating jsonb;
-- Every read asks for this, and the settings of a Space can be long.
alter table nhur_private.spaces add column minimum_age integer not null
  generated always as (coalesce((presentation->'rating'->>'age')::integer,0)) stored;
alter table nhur_private.channels add column minimum_age integer not null
  generated always as (coalesce((extras->'rating'->>'age')::integer,0)) stored;
alter table nhur_private.space_roles
  add column icon text,
  add column shape text check(shape in ('shield','hexagon','star','gem','round','banner'));
-- Only its own account ever reads it.
create table nhur_private.ages (
  user_id uuid primary key references auth.users(id) on delete cascade,
  -- Missing when it was refused, because then it is not kept.
  birth_date date,
  refused boolean not null default false,
  declared_at timestamptz not null default now(),
  -- Waits for whoever runs the installation. The previous one counts meanwhile.
  correction_date date,
  correction_at timestamptz,
  -- Written by the answer of a verifier, never by the account.
  proof_threshold integer check(proof_threshold in (16,18)),
  proof_method text,
  proof_at timestamptz,
  check(not refused or birth_date is null),
  check(num_nonnulls(correction_date,correction_at) in (0,2)),
  check(num_nonnulls(proof_threshold,proof_method,proof_at) in (0,3))
);
alter table nhur_private.ages enable row level security;
revoke all on nhur_private.ages from public, anon, authenticated;

alter table nhur_private.reports add column category text;
alter table nhur_private.conduct_reports
  add column category text,
  -- Reports about a page of the wiki or a whole Space go against whoever answers for them.
  add column about text check(about in ('wiki','space')),
  add column page_id uuid references nhur_private.wiki_pages(id) on delete set null,
  alter column target_id drop not null,
  add check(target_id is not null or about is not null);
create index conduct_reports_page on nhur_private.conduct_reports(page_id) where page_id is not null;
-- The same thing can be reported again for something worse.
drop index nhur_private.conduct_reports_once;
create unique index conduct_reports_once on nhur_private.conduct_reports
  (reporter_id,target_id,space_id,message_id,direct_id,about,page_id,category) nulls not distinct
  where resolved_at is null and reporter_id is not null;

-- ── Ratings ─────────────────────────────────────────────────────────────────
-- { age, reasons } in the order of the list, or null when it says nothing. Only the server adds `team`.
create function nhur_private.rating_value(value jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  known text[] := array['violence','gore','horror','distress','substances','language','suggestive','flashing','spoiler'];
  minimum integer;
  chosen jsonb;
begin
  if coalesce(value,'null')='null' then return null; end if;
  perform nhur_private.require_fields(value,array['age','reasons','team']);
  minimum := nhur_private.integer_value(value->'age',0,18);
  perform nhur_private.require_valid(minimum in (0,16,18),'Invalid rating');
  perform nhur_private.option_value(r,known) from jsonb_array_elements(nhur_private.list_value(value->'reasons',9)) r;
  select coalesce(jsonb_agg(k order by n),'[]') into chosen from unnest(known) with ordinality list(k,n) where value->'reasons' ? k;
  return case when minimum>0 or chosen<>'[]' then jsonb_build_object('age',minimum,'reasons',chosen) end;
end $$;
-- What is inside asks at least for what is outside.
create function nhur_private.rated_age(variadic ratings jsonb[])
returns integer language sql immutable set search_path='' as $$
  select coalesce(max((r->>'age')::integer),0) from unnest(ratings) r;
$$;
create function nhur_private.covers_rating(rating jsonb, floor jsonb)
returns boolean language sql immutable set search_path='' as $$
  select nhur_private.rated_age(rating)>=nhur_private.rated_age(floor)
    and coalesce(rating->'reasons','[]') @> (floor->'reasons');
$$;
-- Same wording as `coveredLine` in packages/domain.
create function nhur_private.covered_line(rating jsonb)
returns text language sql immutable set search_path='' as $$
  select concat_ws(' · ','Mensaje tapado',case when nhur_private.rated_age(rating)>0 then '+'||(rating->>'age') end,
    (select string_agg(case r when 'violence' then 'Violencia' when 'gore' then 'Sangre o heridas' when 'horror' then 'Terror'
        when 'distress' then 'Temas duros' when 'substances' then 'Alcohol y drogas' when 'language' then 'Lenguaje fuerte'
        when 'suggestive' then 'Insinuaciones' when 'flashing' then 'Luces que parpadean' else 'Destripe' end,' · ' order by n)
      from jsonb_array_elements_text(rating->'reasons') with ordinality list(r,n)));
$$;

-- ── Age ─────────────────────────────────────────────────────────────────────
-- Who is born on 29 February has their birthday on 1 March.
create function nhur_private.years_since(born date)
returns integer language sql stable set search_path='' as $$
  select extract(year from age((statement_timestamp() at time zone 'UTC')::date,born))::integer;
$$;
-- under16, teen, adult or unknown, which is never treated as an adult.
create function nhur_private.age_band(account uuid)
returns text language sql stable set search_path='' as $$
  select coalesce((select case when nhur_private.years_since(a.birth_date)<16 then 'under16'
      when nhur_private.years_since(a.birth_date)<18 then 'teen' else 'adult' end
    from nhur_private.ages a where a.user_id=account and a.birth_date is not null),'unknown');
$$;
create function nhur_private.is_minor(account uuid)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.age_band(account) in ('under16','teen');
$$;
create function nhur_private.is_refused(account uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.ages a where a.user_id=account and a.refused);
$$;
-- A declared date opens +16, but +18 needs a check on top of it: saying one's age closes doors, it does not open them.
create function nhur_private.reaches_age(account uuid, minimum integer)
returns boolean language sql stable set search_path='' as $$
  select coalesce((select not a.refused and (minimum=0 or case
      when a.birth_date is null then coalesce(a.proof_threshold,0)>=minimum
      when minimum=16 then nhur_private.years_since(a.birth_date)>=16
      else nhur_private.years_since(a.birth_date)>=18 and coalesce(a.proof_threshold,0)>=18 end)
    from nhur_private.ages a where a.user_id=account),minimum=0);
$$;
-- Whoever opens a Space for adults can look after it before there is a way of checking their age.
create function nhur_private.reaches_place(account uuid, place_owner uuid, minimum integer)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.reaches_age(account,minimum)
    or (coalesce(place_owner=account,false) and nhur_private.age_band(account)='adult');
$$;
create function nhur_private.opens_space(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.spaces s where s.id=space_key
    and (s.minimum_age=0 or nhur_private.reaches_place(account,s.owner_id,s.minimum_age)));
$$;
create function nhur_private.age_json(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('birthDate',to_char(a.birth_date,'YYYY-MM-DD'),
    'declaredAt',nhur_private.iso_time(a.declared_at),'refused',case when a.refused then true end,
    'correction',case when a.correction_date is not null then jsonb_build_object(
      'birthDate',to_char(a.correction_date,'YYYY-MM-DD'),'at',nhur_private.iso_time(a.correction_at)) end,
    'proof',case when a.proof_threshold is not null then jsonb_build_object(
      'threshold',a.proof_threshold,'method',a.proof_method,'at',nhur_private.iso_time(a.proof_at)) end))
  from nhur_private.ages a where a.user_id=account;
$$;

create function nhur_private.birth_date_value(value jsonb)
returns date language plpgsql stable set search_path='' as $$
declare result date := (nhur_private.moment_value(to_jsonb(nhur_private.text_value(value,10,10)||'T00:00:00Z')) at time zone 'UTC')::date;
begin
  perform nhur_private.require_valid(nhur_private.years_since(result) between 0 and 120
    and result<=(statement_timestamp() at time zone 'UTC')::date,'Invalid date');
  return result;
end $$;
create function nhur_private.keep_age(account uuid, born date)
returns void language plpgsql set search_path='' as $$
declare too_young boolean := nhur_private.years_since(born)<14;
begin
  insert into nhur_private.ages(user_id,birth_date,refused) values(account,case when not too_young then born end,too_young)
    on conflict(user_id) do update set birth_date=excluded.birth_date,refused=excluded.refused,declared_at=now(),
      correction_date=null,correction_at=null;
  -- Only people they already talk to can write to a minor.
  if nhur_private.is_minor(account) then
    update nhur_private.direct_preferences set policy='existing' where user_id=account and policy='shared';
  end if;
  perform nhur_private.refresh_account(account);
end $$;
create function nhur_private.op_age_declare(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
begin
  perform nhur_private.require_fields(operation,array['type','birthDate','at']);
  perform pg_advisory_xact_lock(hashtextextended('nhur:age:'||account::text,0));
  -- Answering again until it opens is not a way in.
  perform nhur_private.require_allowed(not exists(select 1 from nhur_private.ages a
    where a.user_id=account and (a.refused or a.birth_date is not null)),'The date is already saved');
  perform nhur_private.keep_age(account,nhur_private.birth_date_value(operation->'birthDate'));
end $$;
create function nhur_private.op_age_correct(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare born date := nhur_private.birth_date_value(operation->'birthDate');
begin
  perform nhur_private.require_fields(operation,array['type','birthDate','at']);
  update nhur_private.ages a set correction_date=born,correction_at=now()
    where a.user_id=account and (a.refused or a.birth_date<>born) and a.correction_date is null;
  perform nhur_private.require_allowed(found,'Nothing to correct');
end $$;
-- For whoever runs the installation, from the database: settles the correction that an account asked for.
create function nhur_private.review_age(account uuid, accept boolean)
returns void language plpgsql set search_path='' as $$
declare wanted date;
begin
  select a.correction_date into wanted from nhur_private.ages a where a.user_id=account for update;
  perform nhur_private.require_valid(wanted is not null and accept is not null,'No correction waiting');
  if accept then
    perform nhur_private.keep_age(account,wanted);
  else
    update nhur_private.ages set correction_date=null,correction_at=null where user_id=account;
    perform nhur_private.refresh_account(account);
  end if;
end $$;

-- What stays when an author saves something: nobody marks above their own age, and the mark of the team is not lost.
create function nhur_private.authored_rating(account uuid, value jsonb, kept jsonb default null)
returns jsonb language plpgsql stable set search_path='' as $$
declare wanted jsonb := nhur_private.rating_value(value);
begin
  if kept ? 'team' then
    return case when nhur_private.covers_rating(wanted,kept) then wanted||'{"team":true}' else kept end;
  end if;
  perform nhur_private.require_allowed(not nhur_private.is_minor(account)
    or nhur_private.reaches_age(account,nhur_private.rated_age(wanted)),'Rating above your own age');
  return wanted;
end $$;

-- ── Access ──────────────────────────────────────────────────────────────────
-- These answer about ages. An account that was refused is stopped once, at the door of each read and of every operation.
create or replace function nhur_private.can_read_space(space_key text, account uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.spaces s where s.id=space_key and
    (s.visibility='public' or exists(select 1 from nhur_private.memberships m where m.space_id=s.id and m.user_id=account))
    and (s.minimum_age=0 or nhur_private.reaches_place(account,s.owner_id,s.minimum_age)))
    and not nhur_private.is_restricted(account,space_key,array['ban']);
$$;
create or replace function nhur_private.can_write_space(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.is_member(account,space_key) and nhur_private.opens_space(account,space_key)
    and not nhur_private.is_restricted(account,space_key,array['mute']);
$$;
-- Membership is another matter: saying that someone is not one because of their age would tell it.
create or replace function nhur_private.has_permission(account uuid, space_key text, permission text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.spaces s where s.id=space_key
    and (s.minimum_age=0 or nhur_private.reaches_place(account,s.owner_id,s.minimum_age))
    and (s.owner_id=account
      or exists(select 1 from nhur_private.space_staff t where t.space_id=s.id and t.user_id=account and
        (t.level='admin' or permission in ('view_private_channels','hide_entries','review_entries','delete_messages',
          'mute_members','hide_profiles','publish_global')))
      or exists(select 1 from nhur_private.space_roles r join nhur_private.space_role_members m
        on m.space_id=r.space_id and m.role_id=r.id
        where r.space_id=s.id and m.user_id=account and permission=any(r.permissions))))
    and nhur_private.is_member(account,space_key) and not nhur_private.is_refused(account);
$$;
create or replace function nhur_private.can_read_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.channels c join nhur_private.spaces s on s.id=c.space_id where c.id=channel_key
    and nhur_private.is_member(account,c.space_id)
    and (greatest(s.minimum_age,c.minimum_age)=0
      or nhur_private.reaches_place(account,s.owner_id,greatest(s.minimum_age,c.minimum_age)))
    and (c.archived_at is null or nhur_private.has_permission(account,c.space_id,'delete_channels'))
    and (c.access='open'
      or exists(select 1 from nhur_private.channel_members m where m.channel_id=c.id and m.user_id=account)
      or nhur_private.role_opens_channel(account,c.id,false)
      or nhur_private.has_permission(account,c.space_id,'view_private_channels')));
$$;
create or replace function nhur_private.can_see_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.can_read_channel(account,channel_key) or exists(
    select 1 from nhur_private.channels c join nhur_private.spaces s on s.id=c.space_id
    where c.id=channel_key and c.access='open' and c.archived_at is null and nhur_private.can_read_space(c.space_id,account)
      and (c.minimum_age=0 or nhur_private.reaches_place(account,s.owner_id,c.minimum_age)));
$$;
create or replace function nhur_private.entry_listed(e nhur_private.entries, account uuid)
returns boolean language sql stable set search_path='' as $$
  select (e.space_id is null or nhur_private.can_read_space(e.space_id,account))
    and ((e.review_status='published' and not nhur_private.entry_hidden(e.id)) or e.author_id=account
      or nhur_private.has_permission(account,e.space_id,'review_entries')
      or nhur_private.has_permission(account,e.space_id,'hide_entries'))
    and (e.audience is distinct from 'space' or nhur_private.is_member(account,e.space_id))
    and (e.channel_id is null or case when e.audience='channel'
      then nhur_private.can_read_channel(account,e.channel_id)
      else nhur_private.can_see_channel(account,e.channel_id) end)
    and (e.rating is null or e.author_id=account or nhur_private.reaches_place(account,
      (select s.owner_id from nhur_private.spaces s where s.id=e.space_id),nhur_private.rated_age(e.rating)));
$$;
create or replace function nhur_private.can_read_wiki(account uuid, page_key uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.wiki_pages p where p.id=page_key
    and nhur_private.can_read_space(p.space_id,account)
    and (coalesce(p.rating,p.published->'rating') is null or coalesce(p.author_id=account,false) or nhur_private.reaches_place(account,
      (select s.owner_id from nhur_private.spaces s where s.id=p.space_id),
      nhur_private.rated_age(p.rating,p.published->'rating')))
    and (p.author_id is null or not nhur_private.blocked_between(account,p.author_id))
    and (p.status='approved' or p.published is not null or p.author_id=account
      or (p.status<>'draft' and nhur_private.has_permission(account,p.space_id,'review_entries'))));
$$;
-- The global wall of a minor is only for people of their Spaces.
create or replace function nhur_private.can_read_wall(account uuid, wall uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select account=wall or (not nhur_private.blocked_between(account,wall) and case when space_key is not null
    then nhur_private.is_member(account,space_key) and nhur_private.is_member(wall,space_key)
      and (not nhur_private.is_restricted(wall,space_key,array['hide_profile'])
        or nhur_private.has_permission(account,space_key,'hide_profiles'))
    else (not nhur_private.is_minor(wall) and exists(select 1 from nhur_private.follows f
        where (f.followed_id=wall and f.follower_id=account) or (f.followed_id=account and f.follower_id=wall)))
      or exists(select 1 from nhur_private.memberships a join nhur_private.memberships b using(space_id)
        where a.user_id=account and b.user_id=wall) end);
$$;
create or replace function nhur_private.guard_membership() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.require_allowed(
    not nhur_private.is_restricted(new.user_id,new.space_id,array['ban']),'Access to this Space is suspended');
  perform nhur_private.require_allowed(not nhur_private.is_refused(new.user_id)
    and nhur_private.opens_space(new.user_id,new.space_id),'Not available for this account');
  return new;
end $$;
-- Nobody tells a whole Space when a minor is there.
create or replace function public.nhur_topic_access(topic text, publishing boolean)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  area text := split_part(topic,':',1);
  target text := substr(topic,length(split_part(topic,':',1))+2);
  pair text[];
begin
  if account is null or topic is null or target='' then return false; end if;
  if area<>'user' and nhur_private.is_refused(account) then return false; end if;
  case area
  when 'user' then return not publishing and target=account::text;
  when 'channel' then return not publishing and nhur_private.can_read_channel(account,target);
  when 'space' then
    return exists(select 1 from nhur_private.memberships m where m.user_id=account and m.space_id=target)
      and nhur_private.can_read_space(target,account) and not (publishing and nhur_private.is_minor(account));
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

-- ── What each reader receives ───────────────────────────────────────────────
-- A message for an older age keeps its place in the conversation and nothing of what it says.
create function nhur_private.shut_message(item jsonb)
returns jsonb language sql immutable set search_path='' as $$
  select (item - array['kind','roll','bubble','replyTo','mentions','mask']) || '{"body":""}';
$$;
create or replace function nhur_private.message_json(m nhur_private.messages)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id',m.id::text,'channelId',m.channel_id,'authorId',m.author_id::text,'authorName',m.author_name,
    'body',m.body,'createdAt',nhur_private.iso_time(m.created_at),
    'kind',nullif(m.kind,'text'),'roll',m.roll,'bubble',m.bubble,
    'replyTo',(select jsonb_build_object('id',r.id::text,'authorName',coalesce(r.mask->>'name',r.author_name),
        'preview',case when r.rating is not null and r.deleted_at is null then nhur_private.covered_line(r.rating)
          else nhur_private.message_preview(r.body,r.deleted_at is not null) end)
      from nhur_private.messages r where r.id=m.reply_to),
    'mentions',case when cardinality(m.mentions)>0 then to_jsonb(m.mentions) end,
    'reactions',nullif(nhur_private.reactions_json(m.id,null),'{}'),
    'editedAt',nhur_private.iso_time(m.edited_at),'deletedAt',nhur_private.iso_time(m.deleted_at),
    'rating',case when m.deleted_at is null then m.rating end,
    -- Readers learn that the team did it, not who.
    'deletedBy',case when m.withdrawn then 'team' end))
    -- Outside the strip: a Mask without a picture says `avatar: null`.
    || case when m.mask is null then '{}' else jsonb_build_object('mask',m.mask) end;
$$;
-- The quoted text of a blocked account stays hidden from the reader.
create or replace function nhur_private.message_json(m nhur_private.messages, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select case when m.rating is not null and m.author_id<>account and m.deleted_at is null
      and not nhur_private.reaches_age(account,nhur_private.rated_age(m.rating))
    then nhur_private.shut_message(nhur_private.message_json(m))
    when m.reply_to is not null and exists(select 1 from nhur_private.messages r
      where r.id=m.reply_to and nhur_private.blocked_between(account,r.author_id))
    then nhur_private.message_json(m) - 'replyTo' else nhur_private.message_json(m) end;
$$;
create or replace function nhur_private.direct_message_json(m nhur_private.direct_messages, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select case when m.rating is not null and m.sender_id<>account and m.deleted_at is null
      and not nhur_private.reaches_age(account,nhur_private.rated_age(m.rating))
    then nhur_private.shut_message(item) else item end from (select jsonb_strip_nulls(jsonb_build_object(
    'id','dmmsg:'||m.id::text,
    'channelId','dm:'||(case when m.sender_id=account then m.recipient_id else m.sender_id end)::text,
    'authorId',m.sender_id::text,'authorName',m.author_name,'body',m.body,
    'createdAt',nhur_private.iso_time(m.created_at),'kind',nullif(m.kind,'text'),'roll',m.roll,'bubble',m.bubble,
    'replyTo',(select jsonb_build_object('id','dmmsg:'||r.id::text,'authorName',r.author_name,
        'preview',case when r.rating is not null and r.deleted_at is null then nhur_private.covered_line(r.rating)
          else nhur_private.message_preview(r.body,r.deleted_at is not null) end)
      from nhur_private.direct_messages r where r.id=m.reply_to),
    'mentions',case when cardinality(m.mentions)>0 then to_jsonb(m.mentions) end,
    'reactions',nullif(nhur_private.reactions_json(null,m.id),'{}'),
    'editedAt',nhur_private.iso_time(m.edited_at),'deletedAt',nhur_private.iso_time(m.deleted_at),
    'rating',case when m.deleted_at is null then m.rating end)) as item) one;
$$;
create or replace function nhur_private.entry_json(e nhur_private.entries, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',e.id::text,'spaceId',e.space_id,'channelId',e.channel_id,'authorId',e.author_id::text,
      'authorName',e.author_name,'title',e.title,'body',e.body,'art',e.art,'createdAt',nhur_private.iso_time(e.created_at),
      'likeCount',(select count(*) from nhur_private.entry_likes l where l.entry_id=e.id),
      'commentCount',(select count(*) from nhur_private.comments c where c.entry_id=e.id and c.deleted_at is null))
    || jsonb_strip_nulls(jsonb_build_object('format',e.format,'cover',e.cover,'category',e.category,
      'coverStyle',e.cover_style,'tags',nullif(e.tags,'[]'),'audience',e.audience,'revision',nullif(e.revision,1),
      'editedAt',nhur_private.iso_time(e.edited_at),'rating',e.rating,
      'reviewStatus',case when nhur_private.entry_hidden(e.id) then 'hidden' else nullif(e.review_status,'published') end,
      'collaborators',(select jsonb_agg(jsonb_build_object('userId',c.user_id::text,'role',c.role,
          'name',coalesce(nhur_private.display_name(c.user_id,e.space_id,e.channel_id),'Miembro')) order by c.user_id)
        from nhur_private.entry_collaborators c
        where c.entry_id=e.id and not nhur_private.blocked_between(account,c.user_id))))
    -- The author reads the reason, not who decided it.
    || coalesce((select jsonb_build_object('moderation',jsonb_build_object('kind',h.kind,'reason',h.reason,
          'actorId',case when e.author_id=account then '' else coalesce(h.actor_id::text,'') end,
          'expiresAt',nhur_private.iso_time(h.expires_at)))
        from nhur_private.hidden_entries h
        where h.entry_id=e.id and h.reason is not null and nhur_private.entry_hidden(e.id)),'{}');
$$;
create or replace function nhur_private.mask_json(m nhur_private.masks)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',m.id::text,'ownerId',m.owner_id::text,'spaceId',m.space_id,'name',m.name,
      'tagline',m.tagline,'avatar',m.avatar,'cover',m.cover,'color',m.color,'sections',m.sections,
      'updatedAt',nhur_private.iso_time(m.updated_at))
    || case when m.rating is null then '{}'::jsonb else jsonb_build_object('rating',m.rating) end
    || case when m.archived then '{"archived":true}'::jsonb else '{}'::jsonb end;
$$;
create or replace function nhur_private.wiki_page_json(p nhur_private.wiki_pages)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',p.id::text,'spaceId',p.space_id,'categoryId',p.category_id,'title',p.title,
      'summary',p.summary,'cover',p.cover,'body',p.body,'infobox',p.infobox,'tags',p.tags,
      'authorId',coalesce(p.author_id::text,''),'authorName',p.author_name,'status',p.status,
      'createdAt',nhur_private.iso_time(p.created_at),'updatedAt',nhur_private.iso_time(p.updated_at))
    || case when p.rating is null then '{}'::jsonb else jsonb_build_object('rating',p.rating) end
    || case when p.review_note is null then '{}'::jsonb else jsonb_build_object('reviewNote',p.review_note) end;
$$;
create or replace function nhur_private.wiki_page_json(p nhur_private.wiki_pages, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select case when p.status='approved' then nhur_private.wiki_page_json(p) - 'reviewNote'
    when p.author_id=account or (p.status<>'draft' and nhur_private.has_permission(account,p.space_id,'review_entries'))
      then nhur_private.wiki_page_json(p)
    else (nhur_private.wiki_page_json(p) - array['reviewNote','rating']) || p.published || '{"status":"approved"}'::jsonb end;
$$;
create or replace function nhur_private.keep_wiki_page() returns trigger
language plpgsql set search_path='' as $$
begin
  new.author_name := 'Miembro';
  if new.status<>'approved' and new.published is not null then
    new.category_id := (select c.id from nhur_private.wiki_categories c
      where c.id=new.published->>'categoryId' and c.space_id=new.space_id);
    new.title := new.published->>'title';
    new.summary := new.published->>'summary';
    new.cover := new.published->>'cover';
    new.body := new.published->>'body';
    new.infobox := new.published->'infobox';
    new.tags := new.published->'tags';
    new.rating := new.published->'rating';
    new.status := 'approved';
    new.published := null;
  end if;
  return new;
end $$;
create or replace function nhur_private.role_json(r nhur_private.space_roles, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_strip_nulls(jsonb_build_object('id',r.id,'name',r.name,'color',r.color,'rank',r.rank,
    'permissions',to_jsonb(r.permissions),'customColor',r.custom_color,'background',r.background,'glow',r.glow,'icon',r.icon,'shape',r.shape,
    'publishGlobal',case when 'publish_global'=any(r.permissions) then true end,
    'memberIds',case when nhur_private.is_member(account,r.space_id) then coalesce(
      (select jsonb_agg(m.user_id::text order by m.user_id) from nhur_private.space_role_members m
        where m.space_id=r.space_id and m.role_id=r.id),'[]') else '[]'::jsonb end));
$$;

-- ── Topics ──────────────────────────────────────────────────────────────────
-- Everyone in a topic receives the same text, so what has an age only says that there is something new.
create or replace function nhur_private.message_restricted(m nhur_private.messages)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.rated_age(m.rating)>0
    or exists(select 1 from nhur_private.channels c join nhur_private.memberships p on p.space_id=c.space_id
      join nhur_private.blocks b on b.owner_id=m.author_id and b.blocked_id=p.user_id where c.id=m.channel_id)
    or exists(select 1 from nhur_private.messages r join nhur_private.channels c on c.id=r.channel_id
      join nhur_private.blocks b on r.author_id in (b.owner_id,b.blocked_id)
      join nhur_private.memberships p on p.space_id=c.space_id and p.user_id<>r.author_id
        and p.user_id in (b.owner_id,b.blocked_id) where r.id=m.reply_to);
$$;
create or replace function nhur_private.announce_entry(entry_key uuid, author uuid, upsert jsonb, remove jsonb)
returns void language plpgsql set search_path='' as $$
declare e nhur_private.entries%rowtype;
begin
  select * into e from nhur_private.entries where id=entry_key;
  if e.review_status='pending' or nhur_private.entry_hidden(e.id) then return; end if;
  if e.space_id is null then
    if author<>e.author_id then
      perform nhur_private.broadcast_feature('user:'||e.author_id::text,upsert,remove);
    end if;
  elsif greatest(nhur_private.rated_age(e.rating),(select c.minimum_age from nhur_private.channels c where c.id=e.channel_id))>0
    or exists(select 1 from nhur_private.blocks b join nhur_private.memberships m
      on m.space_id=e.space_id and m.user_id in (b.owner_id,b.blocked_id) and m.user_id not in (author,e.author_id)
      where author in (b.owner_id,b.blocked_id) or e.author_id in (b.owner_id,b.blocked_id)) then
    perform nhur_private.refresh_space(e.space_id);
  elsif e.channel_id is not null and (e.audience='channel' or not exists(select 1 from nhur_private.channels c
      where c.id=e.channel_id and c.access='open' and c.archived_at is null)) then
    perform nhur_private.broadcast_feature('channel:'||e.channel_id,upsert,remove);
  else
    perform nhur_private.broadcast_feature('space:'||e.space_id,upsert,remove);
  end if;
end $$;
create or replace function nhur_private.announce_page(page_key uuid)
returns void language plpgsql set search_path='' as $$
declare p nhur_private.wiki_pages%rowtype;
begin
  select * into p from nhur_private.wiki_pages where id=page_key;
  if p.status='approved' and p.author_id is not null and nhur_private.rated_age(p.rating)=0 then
    perform nhur_private.announce_space(p.space_id,p.author_id,
      jsonb_build_object('wikiPages',jsonb_build_array(nhur_private.wiki_page_json(p)-'reviewNote')),'{}');
  elsif p.status<>'draft' then
    perform nhur_private.refresh_space(p.space_id);
  end if;
end $$;

-- ── Writing with a rating ───────────────────────────────────────────────────
create or replace function nhur_private.op_message(account uuid, operation jsonb)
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
  insert into nhur_private.messages(id,channel_id,author_id,author_name,body,kind,mask,reply_to,roll,mentions,bubble,rating)
  values((item->>'id')::uuid,cid,account,nhur_private.display_name(account,sid,cid),content->>'body',content->>'kind',
    spoken,reply,content->'roll',coalesce(mentioned,'{}'),content->>'bubble',
    nhur_private.authored_rating(account,item->'rating'));
end $$;
create or replace function nhur_private.op_direct_message(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  peer uuid := (operation->>'peerId')::uuid;
  policy text;
  content jsonb;
  reply uuid;
  mentioned uuid[];
  author text;
begin
  if operation - array['type','peerId','messageId','body','createdAt','kind','roll','replyTo','mentions','bubble','rating'] <> '{}'::jsonb
  then raise exception 'Invalid direct message fields' using errcode='22023'; end if;
  if peer is null or peer=account then raise exception 'Direct conversation unavailable' using errcode='42501'; end if;
  content := nhur_private.message_content(operation);
  perform nhur_private.direct_text(content->>'body',account,peer);
  perform nhur_private.lock_direct(account,peer);
  select p.policy into policy from nhur_private.direct_preferences p where p.user_id=peer;
  if policy='closed' or nhur_private.blocked_between(account,peer) or nhur_private.is_refused(peer) or not (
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
  insert into nhur_private.direct_messages(id,sender_id,recipient_id,author_name,body,kind,reply_to,roll,mentions,bubble,rating)
    values(nhur_private.catalog_id(operation->'messageId')::uuid,account,peer,coalesce(author,'Miembro'),
      content->>'body',content->>'kind',reply,content->'roll',coalesce(mentioned,'{}'),content->>'bubble',
      nhur_private.authored_rating(account,operation->'rating'));
end $$;
create or replace function nhur_private.op_entry(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'entry';
  sid text := item->>'spaceId';
  cid text := item->>'channelId';
  reach text;
begin
  perform nhur_private.require_allowed(item->>'authorId'=account::text,'Author mismatch');
  if item->>'audience' is not null then
    reach := nhur_private.option_value(item->'audience',array['global','space','channel']);
  end if;
  perform nhur_private.check_entry_place(account,sid,cid,reach);
  insert into nhur_private.entries(id,author_id,author_name,space_id,channel_id,title,body,art,format,cover,cover_style,
      category,tags,audience,review_status,rating)
    values((item->>'id')::uuid,account,nhur_private.display_name(account,sid,cid),sid,cid,
      nhur_private.text_value(item->'title',1,120),nhur_private.entry_body(item->'body'),item->>'art',
      case when item->>'format' is not null then nhur_private.entry_format(item->'format') end,
      nhur_private.picture_value(item->'cover'),item->>'coverStyle',
      case when item->>'category' is not null then nullif(nhur_private.catalog_text(item->'category',0,40),'') end,
      case when item->'tags' is null then '[]' else nhur_private.text_list(item->'tags',12,40) end,
      reach,case when nhur_private.entry_waits(account,sid) then 'pending' else 'published' end,
      nhur_private.authored_rating(account,item->'rating'));
  if item ? 'collaborators' then
    perform nhur_private.save_collaborators((item->>'id')::uuid,account,sid,item->'collaborators');
  end if;
end $$;
create or replace function nhur_private.op_entry_edit(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  patch jsonb := operation->'patch';
  target nhur_private.entries%rowtype;
  content text;
  cid text;
  reach text;
begin
  perform nhur_private.require_fields(operation,array['type','entryId','revision','patch','at']);
  perform nhur_private.require_fields(patch,array['title','body','art','format','cover','coverStyle','category','tags',
    'audience','channelId','collaborators','rating']);
  select e.* into target from nhur_private.entries e where e.id=nhur_private.uuid_value(operation->'entryId') for no key update;
  perform nhur_private.require_allowed(nhur_private.can_edit_entry(account,target),'Entry cannot be edited');
  perform nhur_private.require_allowed(target.author_id=account or not patch ?| array['audience','channelId','collaborators'],
    'Only its author can change that');
  if nhur_private.integer_value(operation->'revision',1,2147483647)<>target.revision then
    raise exception 'There is a newer revision' using errcode='NH409';
  end if;
  content := case when patch ? 'body' then nhur_private.entry_body(patch->'body') else target.body end;
  -- Votes are kept by position: a question with votes must keep meaning the same.
  perform nhur_private.require_valid(not exists(
    select 1 from (select distinct v.block_id from nhur_private.block_votes v where v.entry_id=target.id) voted
    where nhur_private.poll_terms(content,voted.block_id) is distinct from nhur_private.poll_terms(target.body,voted.block_id)
      and nhur_private.poll_terms(content,voted.block_id) is not null),'A question with votes cannot change');
  cid := case when patch ? 'channelId' then patch->>'channelId' else target.channel_id end;
  reach := case when patch ? 'audience' then nhur_private.option_value(patch->'audience',array['global','space','channel'])
    else target.audience end;
  if patch ?| array['audience','channelId'] then
    perform nhur_private.check_entry_place(account,target.space_id,cid,reach);
  end if;
  if patch ? 'collaborators' then
    perform nhur_private.save_collaborators(target.id,account,target.space_id,patch->'collaborators');
  end if;
  update nhur_private.entries e set
    title=case when patch ? 'title' then nhur_private.text_value(patch->'title',1,120) else e.title end,
    body=content,
    art=case when patch ? 'art' then patch->>'art' else e.art end,
    format=case when patch ? 'format' then nhur_private.entry_format(patch->'format') else e.format end,
    cover=case when patch ? 'cover' then nhur_private.picture_value(patch->'cover') else e.cover end,
    cover_style=case when patch ? 'coverStyle' then patch->>'coverStyle' else e.cover_style end,
    category=case when patch ? 'category' then nullif(nhur_private.catalog_text(patch->'category',0,40),'') else e.category end,
    tags=case when patch ? 'tags' then nhur_private.text_list(patch->'tags',12,40) else e.tags end,
    rating=case when patch ? 'rating' then nhur_private.authored_rating(account,patch->'rating',e.rating) else e.rating end,
    channel_id=cid,audience=reach,revision=e.revision+1,edited_at=now(),
    -- Otherwise an approved Entry could become anything afterwards.
    review_status=case when nhur_private.entry_waits(account,e.space_id) then 'pending' else e.review_status end
  where e.id=target.id;
  perform nhur_private.refresh_account(person) from (
    select target.author_id as person union select c.user_id from nhur_private.entry_collaborators c where c.entry_id=target.id) p
    where person<>account;
  if patch ? 'rating' and target.space_id is not null then perform nhur_private.refresh_space(target.space_id); end if;
end $$;
create or replace function nhur_private.presentation_patch(value jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare item jsonb;
begin
  -- Roles have their own operations and their own hierarchy checks.
  perform nhur_private.require_fields(value,array['catalog','featuredEntryIds','customColor','glow','icon','layout',
    'welcome','slowMode','requireReview','allowLinks','theme','tagline','cover','avatar','language','tags','home',
    'levels','maskTemplates','rating']);
  perform nhur_private.require_valid(length(value::text)<=50000,'Presentation too long');
  if value ? 'catalog' then perform nhur_private.text_list(value->'catalog',20,40); end if;
  if value ? 'featuredEntryIds' then perform nhur_private.entry_id_list(value->'featuredEntryIds',50); end if;
  if value ? 'customColor' then perform nhur_private.hex_value(value->'customColor'); end if;
  if value ? 'glow' then perform nhur_private.flag_value(value->'glow'); end if;
  if value ? 'icon' then perform nhur_private.catalog_text(value->'icon',0,12); end if;
  if value ? 'layout' then perform nhur_private.option_value(value->'layout',array['list','cards']); end if;
  if value ? 'welcome' then perform nhur_private.catalog_text(value->'welcome',0,240); end if;
  if value ? 'slowMode' then
    perform nhur_private.require_valid(nhur_private.integer_value(value->'slowMode',0,60) in (0,5,15,30,60),'Invalid slow mode');
  end if;
  if value ? 'requireReview' then perform nhur_private.flag_value(value->'requireReview'); end if;
  if value ? 'allowLinks' then perform nhur_private.flag_value(value->'allowLinks'); end if;
  if value ? 'theme' then perform nhur_private.theme_value(value->'theme'); end if;
  if value ? 'tagline' then perform nhur_private.catalog_text(value->'tagline',0,160); end if;
  if value ? 'cover' then perform nhur_private.picture_value(value->'cover'); end if;
  if value ? 'avatar' then perform nhur_private.picture_value(value->'avatar'); end if;
  if value ? 'language' then perform nhur_private.catalog_text(value->'language',0,40); end if;
  if value ? 'tags' then perform nhur_private.text_list(value->'tags',12,40); end if;
  if value ? 'rating' then perform nhur_private.rating_value(value->'rating'); end if;
  if value ? 'home' then perform nhur_private.home_sections(value->'home'); end if;
  if value ? 'levels' then
    perform nhur_private.require_fields(value->'levels',array['enabled','names']);
    perform nhur_private.flag_value(value->'levels'->'enabled');
    for item in select * from jsonb_array_elements(nhur_private.list_value(value->'levels'->'names',20)) loop
      perform nhur_private.catalog_text(item,0,40);
    end loop;
  end if;
  if value ? 'maskTemplates' then
    for item in select * from jsonb_array_elements(nhur_private.list_value(value->'maskTemplates',12)) loop
      perform nhur_private.require_fields(item,array['id','name','description','sections']);
      perform nhur_private.key_value(item->'id');
      perform nhur_private.catalog_text(item->'name',1,60);
      perform nhur_private.catalog_text(item->'description',0,500);
      perform nhur_private.mask_sections(item->'sections');
    end loop;
  end if;
  return value;
end $$;
create or replace function nhur_private.op_space_update(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  patch jsonb := operation->'patch';
  rule_list jsonb;
  look jsonb;
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','patch']);
  perform nhur_private.require_fields(patch,
    array['name','description','category','rules','visibility','art','accent','presentation']);
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_space'),'Permission required');
  if patch ? 'rules' then
    rule_list := nhur_private.text_list(patch->'rules',20,500);
    perform nhur_private.require_valid((select coalesce(sum(length(r)+1),0) from jsonb_array_elements_text(rule_list) r)<=2001,
      'Rules too long');
  end if;
  if patch ? 'presentation' then look := nhur_private.presentation_patch(patch->'presentation'); end if;
  if look ? 'rating' then
    look := look || jsonb_build_object('rating',nhur_private.authored_rating(account,look->'rating'));
  end if;
  update nhur_private.spaces s set
    name=case when patch ? 'name' then nhur_private.catalog_text(patch->'name',1,60) else s.name end,
    description=case when patch ? 'description' then nhur_private.catalog_text(patch->'description',1,500) else s.description end,
    category=case when patch ? 'category' then nhur_private.catalog_text(patch->'category',1,40) else s.category end,
    rules=coalesce(rule_list,s.rules),
    visibility=case when patch ? 'visibility'
      then nhur_private.option_value(patch->'visibility',array['public','private']) else s.visibility end,
    art=case when patch ? 'art' then nhur_private.option_value(patch->'art',array['pixel','world','role']) else s.art end,
    accent=case when patch ? 'accent' then nhur_private.accent_value(patch->'accent') else s.accent end,
    -- For everyone is the same as saying nothing.
    presentation=case when look is null then s.presentation
      when look->'rating'='null' then (s.presentation || look) - 'rating' else s.presentation || look end
  where s.id=sid;
  perform nhur_private.require_valid((select length(s.presentation::text)<=60000 from nhur_private.spaces s where s.id=sid),
    'Presentation too long');
  perform nhur_private.refresh_space(sid);
end $$;
create or replace function nhur_private.op_channel_update(account uuid, operation jsonb)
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
    'position','icon','cover','topic','rules','theme','slowMode','roleAccess','features','rating']);
  select c.space_id into sid from nhur_private.channels c where c.id=cid for update;
  perform nhur_private.require_allowed(coalesce(nhur_private.has_permission(account,sid,'manage_channels'),false),
    'Permission required');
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
  if patch->>'access'='invite' then
    insert into nhur_private.channel_members(channel_id,space_id,user_id) values(cid,sid,account) on conflict do nothing;
  end if;
end $$;
create or replace function nhur_private.op_role_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  item jsonb := operation->'role';
  role_key text;
  wanted text[];
  own_rank integer;
  new_rank integer;
  current_role_row nhur_private.space_roles%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','role']);
  perform nhur_private.require_fields(item,
    array['id','name','color','rank','permissions','customColor','background','glow','publishGlobal','icon','shape']);
  role_key := nhur_private.key_value(item->'id');
  perform nhur_private.require_valid(role_key not in ('admin','moderator'),'Reserved role');
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_roles'),'Permission required');
  own_rank := nhur_private.member_rank(account,sid);
  new_rank := case when item ? 'rank' then nhur_private.integer_value(item->'rank',0,899) else 10 end;
  select r.* into current_role_row from nhur_private.space_roles r where r.space_id=sid and r.id=role_key;
  perform nhur_private.require_allowed(new_rank<own_rank and coalesce(current_role_row.rank,0)<own_rank,'Role above your rank');
  select coalesce(array_agg(distinct p),'{}') into wanted
    from jsonb_array_elements_text(nhur_private.list_value(coalesce(item->'permissions','[]'),20)) p;
  if item ? 'publishGlobal' and nhur_private.flag_value(item->'publishGlobal') and not 'publish_global'=any(wanted)
  then wanted := wanted || 'publish_global'::text; end if;
  perform nhur_private.require_valid(wanted <@ nhur_private.known_permissions(),'Unknown permission');
  perform nhur_private.require_allowed(not exists(select 1 from unnest(wanted) p
    where not nhur_private.has_permission(account,sid,p) and not coalesce(p=any(current_role_row.permissions),false)),
    'Permission you do not hold');
  if current_role_row.id is null then
    perform nhur_private.require_valid(
      (select count(*) from nhur_private.space_roles r where r.space_id=sid)<50,'Role limit reached');
  end if;
  insert into nhur_private.space_roles(space_id,id,name,color,custom_color,background,glow,rank,permissions,icon,shape)
    values(sid,role_key,nhur_private.catalog_text(item->'name',1,40),nhur_private.accent_value(item->'color'),
      case when item ? 'customColor' then nhur_private.hex_value(item->'customColor') end,
      case when item ? 'background' then nhur_private.hex_value(item->'background') end,
      case when item ? 'glow' then nhur_private.flag_value(item->'glow') end,new_rank,wanted,
      case when item ? 'icon' then nhur_private.catalog_text(item->'icon',1,40) end,
      case when item ? 'shape' then nhur_private.option_value(item->'shape',
        array['shield','hexagon','star','gem','round','banner']) end)
    on conflict(space_id,id) do update set name=excluded.name,color=excluded.color,custom_color=excluded.custom_color,
      background=excluded.background,glow=excluded.glow,rank=excluded.rank,permissions=excluded.permissions,
      icon=excluded.icon,shape=excluded.shape;
  perform nhur_private.refresh_space(sid);
end $$;
create or replace function nhur_private.op_mask_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'mask';
  key uuid;
  sid text;
  saved nhur_private.masks%rowtype;
begin
  perform nhur_private.require_fields(item,array['id','ownerId','spaceId','name','tagline','avatar','cover','color',
    'sections','archived','updatedAt','rating']);
  key := nhur_private.uuid_value(item->'id');
  sid := nhur_private.key_value(item->'spaceId');
  perform nhur_private.require_allowed(item->>'ownerId'=account::text,'Author mismatch');
  perform nhur_private.require_allowed(nhur_private.can_write_space(account,sid),'Membership required');
  perform pg_advisory_xact_lock(hashtextextended('nhur:masks:'||account::text,0));
  perform nhur_private.require_valid(exists(select 1 from nhur_private.masks m where m.id=key)
    or (select count(*) from nhur_private.masks m where m.owner_id=account and m.space_id=sid)<50,'Mask limit reached');
  insert into nhur_private.masks as m(id,owner_id,space_id,name,tagline,avatar,cover,color,sections,archived,rating)
    values(key,account,sid,nhur_private.catalog_text(item->'name',1,60),nhur_private.catalog_text(item->'tagline',0,160),
      nhur_private.picture_value(item->'avatar'),nhur_private.picture_value(item->'cover'),
      nhur_private.hex_value(item->'color'),nhur_private.mask_sections(item->'sections'),
      case when item ? 'archived' then nhur_private.flag_value(item->'archived') else false end,
      nhur_private.authored_rating(account,item->'rating',(select o.rating from nhur_private.masks o where o.id=key)))
    on conflict(id) do update set name=excluded.name,tagline=excluded.tagline,avatar=excluded.avatar,cover=excluded.cover,
      color=excluded.color,sections=excluded.sections,archived=excluded.archived,rating=excluded.rating,updated_at=now()
      where m.owner_id=account and m.space_id=sid
    returning * into saved;
  perform nhur_private.require_allowed(saved.id is not null,'Mask of another account');
  if nhur_private.rated_age(saved.rating)>0 then
    perform nhur_private.refresh_space(sid);
    return;
  end if;
  perform nhur_private.announce_space(sid,account,
    case when saved.archived then '{}' else jsonb_build_object('masks',jsonb_build_array(nhur_private.mask_json(saved))) end,
    case when saved.archived then jsonb_build_object('masks',jsonb_build_array(key::text)) else '{}' end);
end $$;
create or replace function nhur_private.op_wiki_page_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'page';
  key uuid;
  sid text;
  line jsonb;
  wanted text;
  reviewer boolean;
  old nhur_private.wiki_pages%rowtype;
begin
  perform nhur_private.require_fields(item,array['id','spaceId','categoryId','title','summary','cover','body','infobox',
    'tags','authorId','authorName','status','reviewNote','createdAt','updatedAt','rating']);
  key := nhur_private.uuid_value(item->'id');
  sid := nhur_private.key_value(item->'spaceId');
  -- A rejection comes from a review, never from saving.
  wanted := nhur_private.option_value(item->'status',array['draft','submitted','approved']);
  perform nhur_private.require_valid(wanted='draft' or btrim(item->>'body')<>'','Write the page before sending it');
  for line in select * from jsonb_array_elements(nhur_private.list_value(item->'infobox',40)) loop
    perform nhur_private.require_fields(line,array['label','value']);
    perform nhur_private.catalog_text(line->'label',0,80);
    perform nhur_private.catalog_text(line->'value',0,500);
  end loop;
  perform nhur_private.require_allowed(nhur_private.can_write_space(account,sid),'Membership required');
  reviewer := nhur_private.has_permission(account,sid,'review_entries');
  select p.* into old from nhur_private.wiki_pages p where p.id=key for update;
  if found then
    perform nhur_private.require_allowed(old.space_id=sid and
      (coalesce(old.author_id=account,false) or (reviewer and old.status<>'draft')),'Page unavailable');
  else
    perform nhur_private.require_allowed(item->>'authorId'=account::text,'Author mismatch');
    perform nhur_private.require_valid(
      (select count(*) from nhur_private.wiki_pages p where p.space_id=sid and p.author_id=account)<500,'Page limit reached');
  end if;
  -- Only a reviewer publishes directly. For anyone else, publishing means proposing.
  if wanted='approved' and not reviewer then wanted := 'submitted'; end if;
  insert into nhur_private.wiki_pages as p(id,space_id,category_id,title,summary,cover,body,infobox,tags,author_id,
      author_name,status,reviewed_by,rating)
    values(key,sid,case when item->>'categoryId' is not null then nhur_private.key_value(item->'categoryId') end,
      nhur_private.catalog_text(item->'title',1,120),nhur_private.catalog_text(item->'summary',0,500),
      nhur_private.picture_value(item->'cover'),nhur_private.catalog_text(item->'body',0,40000),item->'infobox',
      nhur_private.text_list(item->'tags',12,40),account,coalesce(nhur_private.display_name(account,sid,null),'Miembro'),
      wanted,case when wanted='approved' then account end,nhur_private.authored_rating(account,item->'rating',old.rating))
    on conflict(id) do update set category_id=excluded.category_id,title=excluded.title,summary=excluded.summary,
      cover=excluded.cover,body=excluded.body,infobox=excluded.infobox,tags=excluded.tags,status=excluded.status,
      reviewed_by=excluded.reviewed_by,rating=excluded.rating,updated_at=now(),
      review_note=case when excluded.status='draft' then p.review_note end,
      published=case when excluded.status='approved' then null
        when p.status='approved' then jsonb_build_object('categoryId',p.category_id,'title',p.title,'summary',p.summary,
          'cover',p.cover,'body',p.body,'infobox',p.infobox,'tags',p.tags,'updatedAt',nhur_private.iso_time(p.updated_at))
            || case when p.rating is null then '{}' else jsonb_build_object('rating',p.rating) end
        else p.published end;
  if wanted='approved' then perform nhur_private.reward_page(key); end if;
  perform nhur_private.announce_page(key);
end $$;

create function nhur_private.op_content_rate(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target jsonb := operation->'target';
  sort text;
  key uuid;
  direct boolean;
  author uuid;
  sid text;
  room text;
  kept jsonb;
  wanted jsonb := nhur_private.rating_value(operation->'rating');
begin
  perform nhur_private.require_fields(operation,array['type','target','rating','at']);
  perform nhur_private.require_fields(target,array['kind','id']);
  sort := nhur_private.option_value(target->'kind',array['entry','wiki','mask','message']);
  direct := sort='message' and coalesce(target->>'id' like 'dmmsg:%',false);
  key := nhur_private.uuid_value(case when direct then to_jsonb(substr(target->>'id',7)) else target->'id' end);
  if sort='entry' then
    select e.author_id,e.space_id,e.rating into author,sid,kept from nhur_private.entries e
      where e.id=key and nhur_private.can_read_entry(account,e.id) for no key update;
  elsif sort='wiki' then
    select p.author_id,p.space_id,p.rating into author,sid,kept from nhur_private.wiki_pages p
      where p.id=key and nhur_private.can_read_wiki(account,p.id) for no key update;
  elsif sort='mask' then
    select m.owner_id,m.space_id,m.rating into author,sid,kept from nhur_private.masks m
      where m.id=key and nhur_private.can_read_space(m.space_id,account) for no key update;
  elsif direct then
    select d.sender_id,d.rating into author,kept from nhur_private.direct_messages d
      where d.id=key and d.deleted_at is null and d.sender_id=account for no key update;
  else
    select m.author_id,c.space_id,m.channel_id,m.rating into author,sid,room,kept from nhur_private.messages m
      join nhur_private.channels c on c.id=m.channel_id
      where m.id=key and m.deleted_at is null and nhur_private.can_read_channel(account,m.channel_id) for no key update of m;
  end if;
  perform nhur_private.require_allowed(found and nhur_private.can_respond(account,sid),'Not available');
  if author is not distinct from account then
    perform nhur_private.require_allowed(not nhur_private.is_minor(account)
      or nhur_private.reaches_age(account,nhur_private.rated_age(wanted)),'Rating above your own age');
    -- Its author can make it stricter, not milder.
    perform nhur_private.require_allowed(not coalesce(kept ? 'team',false) or nhur_private.covers_rating(wanted,kept),
      'Marked by the team');
    if kept ? 'team' then wanted := wanted||'{"team":true}'; end if;
  else
    perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,case sort when 'entry' then 'hide_entries'
      when 'wiki' then 'review_entries' when 'mask' then 'hide_profiles' else 'delete_messages' end)
      and nhur_private.outranks(account,author,sid),'Permission required');
    wanted := wanted||'{"team":true}';
  end if;
  if sort='entry' then
    update nhur_private.entries set rating=wanted where id=key;
  elsif sort='wiki' then
    -- Also the approved text that everybody reads while an edit waits.
    update nhur_private.wiki_pages p set rating=wanted,published=case when p.published is null or wanted is null
      then p.published-'rating' else p.published||jsonb_build_object('rating',wanted) end where p.id=key;
  elsif sort='mask' then
    update nhur_private.masks set rating=wanted where id=key;
  elsif direct then
    update nhur_private.direct_messages set rating=wanted where id=key;
    perform nhur_private.refresh_account(p.person) from nhur_private.direct_messages d,
      unnest(array[d.sender_id,d.recipient_id]) p(person) where d.id=key;
    return;
  else
    -- The answers that quote it change with it.
    update nhur_private.messages set rating=wanted where id=key;
    perform nhur_private.broadcast('channel:'||room,'refresh','{}');
    return;
  end if;
  if sid is null then perform nhur_private.refresh_account(account); else perform nhur_private.refresh_space(sid); end if;
end $$;

-- A minor cannot open their directs to everyone in their Spaces.
create function nhur_private.op_direct_policy(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare wanted text := nhur_private.option_value(operation->'policy',array['shared','existing','closed']);
begin
  perform nhur_private.require_fields(operation,array['type','policy']);
  perform nhur_private.require_allowed(wanted<>'shared' or not nhur_private.is_minor(account),'Not available at your age');
  perform pg_advisory_xact_lock(hashtextextended('nhur:direct:'||account::text,0));
  insert into nhur_private.direct_preferences values(account,wanted)
    on conflict(user_id) do update set policy=excluded.policy;
end $$;

-- ── Reports ─────────────────────────────────────────────────────────────────
create function nhur_private.category_value(value jsonb)
returns text language sql immutable set search_path='' as $$
  select case when value is not null then nhur_private.option_value(value,array['minor_risk','self_harm','threat','illegal',
    'harassment','hate','sexual','impersonation','spam','rules','other']) end;
$$;
-- These also reach whoever runs the installation.
create function nhur_private.is_urgent(category text)
returns boolean language sql immutable set search_path='' as $$
  select coalesce(category in ('minor_risk','self_harm','threat','illegal'),false);
$$;
create or replace function nhur_private.can_resolve_report(account uuid, r nhur_private.conduct_reports)
returns boolean language sql stable set search_path='' as $$
  select r.target_id is distinct from account and (
    (r.space_id is not null and nhur_private.outranks(account,r.target_id,r.space_id) and case r.about
      when 'space' then false when 'wiki' then nhur_private.has_permission(account,r.space_id,'review_entries')
      else nhur_private.handles_reports(account,r.space_id) end)
    or (exists(select 1 from nhur_private.report_operators o where o.user_id=account)
      and (r.space_id is null or coalesce(r.about='space',false) or nhur_private.is_urgent(r.category)
        or exists(select 1 from nhur_private.spaces s where s.id=r.space_id and s.owner_id=r.target_id))));
$$;
create or replace function nhur_private.report_json(r nhur_private.conduct_reports)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',r.id::text,'spaceId',r.space_id,'userId',coalesce(r.target_id::text,''),'reason',r.reason,
      'createdAt',nhur_private.iso_time(r.created_at),
      'userName',coalesce(nhur_private.display_name(r.target_id,r.space_id,null),'Miembro'))
    || jsonb_strip_nulls(jsonb_build_object('messageId',coalesce(r.message_id::text,'dmmsg:'||r.direct_id::text),
      'channelId',(select m.channel_id from nhur_private.messages m where m.id=r.message_id),'excerpt',r.excerpt,'category',r.category,
      'resolution',case when r.resolved_at is not null then jsonb_build_object('outcome',r.outcome,'note',r.note,
        'actorId',coalesce(r.resolved_by::text,''),'at',nhur_private.iso_time(r.resolved_at)) end));
$$;
-- Tells everyone who can decide about it.
create function nhur_private.announce_conduct(r nhur_private.conduct_reports)
returns void language sql set search_path='' as $$
  select nhur_private.refresh_account(p.person) from (
    select s.owner_id as person from nhur_private.spaces s where s.id=r.space_id and s.owner_id is not null
    union select t.user_id from nhur_private.space_staff t where t.space_id=r.space_id
    union select m.user_id from nhur_private.space_role_members m where m.space_id=r.space_id
    union select o.user_id from nhur_private.report_operators o) p
  where nhur_private.can_resolve_report(p.person,r);
$$;
create or replace function nhur_private.op_message_report(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  why text := nhur_private.catalog_text(operation->'reason',1,500);
  key uuid;
  target uuid;
  sid text;
  written text;
  direct boolean := coalesce(operation->>'messageId' like 'dmmsg:%',false);
  saved nhur_private.conduct_reports%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','id','messageId','reason','category','at']);
  -- Having blocked the person does not take away the right to report them.
  if direct then
    key := nhur_private.catalog_id(to_jsonb(substr(operation->>'messageId',7)))::uuid;
    select d.sender_id,d.body into target,written from nhur_private.direct_messages d
      where d.id=key and d.deleted_at is null and account in (d.sender_id,d.recipient_id);
  else
    key := nhur_private.catalog_id(operation->'messageId')::uuid;
    select m.author_id,m.body,c.space_id into target,written,sid from nhur_private.messages m
      join nhur_private.channels c on c.id=m.channel_id
      where m.id=key and m.deleted_at is null and nhur_private.can_read_channel(account,m.channel_id);
  end if;
  perform nhur_private.require_allowed(target is not null,'Message unavailable');
  perform nhur_private.require_valid(target<>account,'Own message');
  insert into nhur_private.conduct_reports(id,reporter_id,target_id,space_id,message_id,direct_id,excerpt,reason,category)
    values(nhur_private.uuid_value(operation->'id'),account,target,sid,case when not direct then key end,
      case when direct then key end,
      case when written like '[nhur:%' then nhur_private.message_preview(written,false) else left(written,500) end,why,
      nhur_private.category_value(operation->'category'))
    on conflict do nothing returning * into saved;
  if found then perform nhur_private.announce_conduct(saved); end if;
end $$;
create or replace function nhur_private.op_member_report(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target uuid := nhur_private.uuid_value(operation->'userId');
  why text := nhur_private.catalog_text(operation->'reason',1,500);
  sid text;
  saved nhur_private.conduct_reports%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','id','userId','spaceId','reason','category','at']);
  perform nhur_private.require_valid(target<>account,'Own account');
  if operation->>'spaceId' is not null then
    sid := nhur_private.key_value(operation->'spaceId');
    perform nhur_private.require_allowed(nhur_private.can_read_space(sid,account) and (
      exists(select 1 from nhur_private.memberships m where m.space_id=sid and m.user_id=target)
      or exists(select 1 from nhur_private.space_profiles l where l.space_id=sid and l.user_id=target)),'Profile unavailable');
  else
    perform nhur_private.require_allowed(exists(select 1 from nhur_private.profiles p where p.user_id=target),'Profile unavailable');
  end if;
  insert into nhur_private.conduct_reports(id,reporter_id,target_id,space_id,reason,category)
    values(nhur_private.uuid_value(operation->'id'),account,target,sid,why,nhur_private.category_value(operation->'category'))
    on conflict do nothing returning * into saved;
  if found then perform nhur_private.announce_conduct(saved); end if;
end $$;
create or replace function nhur_private.op_report_resolve(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  decision text := nhur_private.option_value(operation->'outcome',array['acted','dismissed']);
  remark text := btrim(nhur_private.catalog_text(operation->'note',0,500));
  target nhur_private.conduct_reports%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','reportId','outcome','note','at']);
  select r.* into target from nhur_private.conduct_reports r
    where r.id=nhur_private.uuid_value(operation->'reportId') for update;
  perform nhur_private.require_allowed(target.id is not null and nhur_private.can_resolve_report(account,target),
    'Report unavailable');
  -- The first decision stands. Acting on a message settles every report about it.
  update nhur_private.conduct_reports r set outcome=decision,note=remark,resolved_by=account,resolved_at=now(),excerpt=null
    where r.resolved_at is null and target.resolved_at is null and (r.id=target.id or (decision='acted'
      and (r.message_id=target.message_id or r.direct_id=target.direct_id)));
  if found then perform nhur_private.announce_conduct(target); end if;
end $$;
drop function nhur_private.announce_report(text);
-- The page goes to whoever reviews the wiki; a Space, to the operators.
create function nhur_private.op_care_report(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'report';
  target jsonb := item->'target';
  sort text;
  page uuid;
  sid text;
  answers uuid;
  label text;
  -- Someone who cannot use the account can still ask for help about what they saw.
  shut boolean := nhur_private.is_refused(account);
  saved nhur_private.conduct_reports%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','report']);
  perform nhur_private.require_fields(item,array['id','target','category','reason','createdAt']);
  perform nhur_private.require_fields(target,array['kind','id']);
  perform nhur_private.require_valid(item ? 'category','Unknown option');
  sort := nhur_private.option_value(target->'kind',array['wiki','space']);
  if sort='wiki' then
    page := nhur_private.uuid_value(target->'id');
    select p.author_id,p.space_id,'Página de la wiki «'||coalesce(p.published->>'title',p.title)||'»' into answers,sid,label
      from nhur_private.wiki_pages p where p.id=page and (shut or nhur_private.can_read_wiki(account,p.id));
  else
    select s.owner_id,s.id,'Entorno «'||s.name||'»' into answers,sid,label
      from nhur_private.spaces s where s.id=nhur_private.key_value(target->'id') and (shut or nhur_private.can_read_space(s.id,account));
  end if;
  perform nhur_private.require_allowed(sid is not null,'Not available');
  perform nhur_private.require_valid(answers is distinct from account,'Your own');
  insert into nhur_private.conduct_reports(id,reporter_id,target_id,space_id,about,page_id,excerpt,reason,category)
    values(nhur_private.uuid_value(item->'id'),account,answers,sid,sort,page,label,
      nhur_private.catalog_text(item->'reason',1,500),nhur_private.category_value(item->'category'))
    on conflict do nothing returning * into saved;
  if found then perform nhur_private.announce_conduct(saved); end if;
end $$;
-- Only the ones this account sent.
create function nhur_private.care_reports_json(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id::text,'target',jsonb_build_object('kind',r.about,
      'id',case r.about when 'wiki' then r.page_id::text else r.space_id end),'category',r.category,'reason',r.reason,
      'createdAt',nhur_private.iso_time(r.created_at)) order by r.created_at,r.id),'[]') from (
    select c.* from nhur_private.conduct_reports c where c.reporter_id=account
      and (c.about='space' or (c.about='wiki' and c.page_id is not null)) order by c.created_at desc,c.id limit 200) r;
$$;
create function nhur_private.op_report(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'report';
  key uuid := nhur_private.uuid_value(item->'entryId');
begin
  perform nhur_private.require_fields(item,array['id','entryId','reason','category','createdAt']);
  perform nhur_private.require_allowed(exists(select 1 from nhur_private.entries e
    where e.id=key and nhur_private.entry_listed(e,account)),'Entry not accessible');
  insert into nhur_private.reports(id,reporter_id,entry_id,reason,category)
    values(nhur_private.uuid_value(item->'id'),account,key,nhur_private.text_value(item->'reason',1,500),
      nhur_private.category_value(item->'category'));
end $$;
create or replace function public.nhur_report_queue(space_key text default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  is_operator boolean;
  places text[];
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  is_operator := exists(select 1 from nhur_private.report_operators o where o.user_id=account);
  select array_agg(m.space_id) into places from nhur_private.memberships m
    where m.user_id=account and nhur_private.has_permission(account,m.space_id,'hide_entries');
  if not is_operator and places is null then return null; end if;
  return jsonb_build_object(
    'open',coalesce((select jsonb_agg(to_jsonb(q) order by q."createdAt",q.id) from (
      select r.id,r.reason,r.category,r.created_at as "createdAt",e.title,e.body,e.author_name as "authorName",
        s.name as "spaceName",nhur_private.entry_hidden(e.id) as hidden
      from nhur_private.reports r join nhur_private.entries e on e.id=r.entry_id
      left join nhur_private.spaces s on s.id=e.space_id
      where r.status='open' and (space_key is null or e.space_id=space_key)
        and (is_operator or e.space_id=any(places)) and nhur_private.can_review_reports(account,e)
      order by r.created_at,r.id limit 20) q),'[]'),
    'history',coalesce((select jsonb_agg(to_jsonb(q) order by q."decidedAt" desc,q.id::bigint desc) from (
      select d.decision_id::text as id,d.outcome,d.note,d.decided_at as "decidedAt",e.title
      from nhur_private.report_decisions d left join nhur_private.entries e on e.id=d.entry_id
      where (space_key is null or e.space_id=space_key)
        and (is_operator or e.space_id=any(places)) and nhur_private.can_review_reports(account,e)
      order by d.decided_at desc,d.decision_id desc limit 10) q),'[]'));
end $$;

-- ── Reading ─────────────────────────────────────────────────────────────────
create or replace function public.nhur_channel_history(channel_key text, before_at timestamptz default null,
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
  perform nhur_private.require_allowed(not nhur_private.is_refused(account),'Not available for this account');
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
create or replace function public.nhur_media_grant(media_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from nhur_private.media m where m.id=media_id and nhur_private.media_readable(m,auth.uid()))
    and not nhur_private.is_refused(auth.uid());
$$;
create or replace function public.nhur_media_paths(media_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if cardinality(media_ids)>200 then raise exception 'Too many files' using errcode='22023'; end if;
  return (select coalesce(jsonb_object_agg(m.id::text,m.owner_id::text||'/'||m.id::text),'{}')
    from nhur_private.media m where m.id=any(media_ids) and nhur_private.media_readable(m,auth.uid())
    and not nhur_private.is_refused(auth.uid()));
end $$;
create or replace function public.nhur_space_members(space_key text, after_id uuid default null, page_size integer default 50)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  wanted integer := least(greatest(coalesce(page_size,50),1),100);
  page jsonb;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform nhur_private.require_allowed(coalesce(nhur_private.is_member(account,space_key)
    and nhur_private.opens_space(account,space_key) and not nhur_private.is_refused(account),false),'Membership required');
  select coalesce(jsonb_agg(nhur_private.space_profile_json(m) order by m.user_id),'[]') into page from (
    select p.* from nhur_private.memberships p where p.space_id=space_key and (after_id is null or p.user_id>after_id)
      and nhur_private.profile_visible(account,p) order by p.user_id limit wanted+1) m;
  return jsonb_build_object('members',case when jsonb_array_length(page)>wanted then page-wanted else page end,
    'hasMore',jsonb_array_length(page)>wanted);
end $$;
create or replace function nhur_private.community_features()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  joined text[];
  -- The Entries nhur_snapshot() returns. Their comments and votes come with them.
  shown uuid[];
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select coalesce(array_agg(m.space_id),'{}') into joined from nhur_private.memberships m
    where m.user_id=account and nhur_private.is_member(account,m.space_id) and nhur_private.opens_space(account,m.space_id);
  select coalesce(array_agg(v.id),'{}') into shown from (
    select e.id from nhur_private.entries e
    where not nhur_private.blocked_between(account,e.author_id) and nhur_private.entry_listed(e,account)
    order by e.created_at desc limit 200) v;
  return jsonb_build_object(
    'pins',nhur_private.pins_json(account),
    'channelGroups',coalesce((select jsonb_agg(nhur_private.group_json(g) order by g.space_id,g.position,g.id)
      from nhur_private.channel_groups g where g.space_id=any(joined)),'[]'),
    'masks',coalesce((select jsonb_agg(nhur_private.mask_json(m)) from (
      select k.* from nhur_private.masks k where k.space_id=any(joined)
        and (k.owner_id=account or (not k.archived and not nhur_private.blocked_between(account,k.owner_id)
          and (k.rating is null or nhur_private.reaches_place(account,
            (select s.owner_id from nhur_private.spaces s where s.id=k.space_id),nhur_private.rated_age(k.rating)))))
      order by (k.owner_id=account) desc,k.updated_at desc,k.id limit 500) m),'[]'),
    'spaceProfiles',coalesce((select jsonb_agg(nhur_private.space_profile_json(m)) from (
      select p.* from nhur_private.memberships p
        left join nhur_private.space_profiles l on l.space_id=p.space_id and l.user_id=p.user_id
      where p.space_id=any(joined) and nhur_private.profile_visible(account,p)
      order by (p.user_id=account) desc,l.updated_at desc nulls last,p.space_id,p.user_id limit 500) m),'[]'),
    'follows',coalesce((select jsonb_agg(f.followed_id::text order by f.created_at,f.followed_id)
      from nhur_private.follows f where f.follower_id=account),'[]'),
    -- Own likes, for the `likes` list of the store.
    'likes',coalesce((select jsonb_agg(l.entry_id::text) from (select entry_id from nhur_private.entry_likes
      where user_id=account order by created_at desc,entry_id limit 5000) l),'[]'),
    'comments',coalesce((select jsonb_agg(nhur_private.comment_json(c,account) order by c.created_at,c.id) from (
      select k.* from nhur_private.comments k where (k.entry_id=any(shown)
          or (k.entry_id is null and k.space_id=any(joined))
          or (k.wall_id is not null and k.space_id is null and (k.wall_id=account or k.author_id=account
            or k.wall_id in (select f.followed_id from nhur_private.follows f where f.follower_id=account))))
        and nhur_private.can_read_comment(account,k)
      order by k.created_at desc,k.id limit 1000) c),'[]'),
    'votes',coalesce((select jsonb_agg(nhur_private.vote_json(v)) from (
      select b.* from nhur_private.block_votes b
      where b.entry_id=any(shown) and not nhur_private.blocked_between(account,b.user_id)
      order by (b.user_id=account) desc,b.voted_at desc,b.entry_id,b.block_id,b.user_id limit 5000) v),'[]'),
    'wikiCategories',coalesce((select jsonb_agg(nhur_private.wiki_category_json(c) order by c.space_id,c.position,c.id)
      from nhur_private.wiki_categories c where c.space_id=any(joined)),'[]'),
    'wikiPages',coalesce((select jsonb_agg(nhur_private.wiki_page_json(p,account)) from (
      select w.* from nhur_private.wiki_pages w where w.space_id=any(joined) and nhur_private.can_read_wiki(account,w.id)
      order by w.updated_at desc,w.id limit 300) p),'[]'),
    -- Whoever receives a sanction reads the reason, not who decided it.
    'moderationActions',coalesce((select jsonb_agg(case when a.target_id=account
        then nhur_private.moderation_json(a)||'{"actorId":""}' else nhur_private.moderation_json(a) end
        order by a.created_at) from (
      select k.* from nhur_private.moderation_actions k where k.target_id=account
        or (k.space_id=any(joined) and nhur_private.has_permission(account,k.space_id,nhur_private.sanction_permission(k.kind)))
      order by k.created_at desc,k.id limit 500) a),'[]'),
    'memberReports',nhur_private.reports_json(account));
end $$;
-- Every collection of the client. `nhur_features` empties them for an account below the minimum age.
create function nhur_private.all_features(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select nhur_private.community_features() || jsonb_build_object('entryFolders',nhur_private.folders_json(account),
    'careReports',nhur_private.care_reports_json(account));
$$;
create or replace function public.nhur_features()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb := nhur_private.all_features(auth.uid());
begin
  if not nhur_private.is_refused(auth.uid()) then return result; end if;
  return (select jsonb_object_agg(key,case key when 'careReports' then value else '[]' end) from jsonb_each(result));
end $$;
alter function public.nhur_snapshot() rename to community_snapshot;
alter function public.community_snapshot() set schema nhur_private;
create function public.nhur_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb := nhur_private.community_snapshot();
  own jsonb := nhur_private.age_json(auth.uid());
begin
  if own is not null then result := result || jsonb_build_object('age',own); end if;
  if own ? 'refused' then
    result := result || '{"spaces":[],"channels":[],"entries":[],"messages":[],"directContacts":[]}';
  end if;
  return result;
end $$;

-- An account below the minimum age keeps the ways out and the ones that protect.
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
  if not found then
    perform nhur_private.apply_before_registry(operation_id, operation);
    return;
  end if;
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

insert into nhur_private.operation_kinds(kind,per_minute) values
  ('age_declare',5),('age_correct',5),('content_rate',40),('care_report',6),('direct_policy',20),('report',null);
revoke all on all functions in schema nhur_private from public, anon, authenticated;
revoke all on function public.nhur_snapshot() from public, anon;
grant execute on function public.nhur_snapshot() to authenticated;
commit;
