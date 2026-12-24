-- How a Space decides: its rules with their versions, measures with a reason and an appeal, the desk of the team,
-- filters, votes and who owns it. Same rules as packages/domain/src/governance.
-- What only the team may read never goes to the topic of the Space: those rows ask each person to load again.
begin;

-- ── Storage ─────────────────────────────────────────────────────────────────
-- `spaces.rules` keeps the same rules as plain text, for whoever only reads.
create table nhur_private.charters (
  space_id text primary key references nhur_private.spaces(id) on delete cascade,
  version integer not null check(version>0),
  rules jsonb not null,
  note text not null,
  saved_at timestamptz not null default now(),
  -- Up to ten, the newest first.
  previous jsonb not null
);
create table nhur_private.charter_acceptances (
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  version integer not null,
  accepted_at timestamptz not null default now(),
  primary key(space_id,user_id)
);
create index charter_acceptances_account on nhur_private.charter_acceptances(user_id);

create table nhur_private.measure_cases (
  id uuid primary key,
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  target_name text not null,
  actor_id uuid references auth.users(id) on delete set null,
  by_filter boolean not null default false,
  by_owner boolean not null default false,
  kind text not null check(kind in ('remove','warn','mute','kick','ban')),
  rule_id text,
  rule_title text not null default '',
  reason text not null check(length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default now(),
  expires_at timestamptz,
  content_kind text check(content_kind in ('message','entry')),
  content_id uuid,
  excerpt text,
  -- The message as it was, to put it back. Nobody receives it, and it goes when it can no longer be appealed.
  kept jsonb,
  -- What the person had in the Space, to give it back.
  had jsonb,
  report_id uuid,
  -- { kind, expiresAt } before an appeal reduced it.
  original jsonb,
  lifted_at timestamptz,
  lifted_reason text,
  appeal_text text,
  appealed_at timestamptz,
  outcome text check(outcome in ('upheld','reduced','lifted')),
  reply text,
  decided_at timestamptz,
  decider_id uuid references auth.users(id) on delete set null,
  decided_alone boolean not null default false,
  check(num_nonnulls(content_kind,content_id) in (0,2)),
  check(num_nonnulls(appeal_text,appealed_at) in (0,2)),
  check(num_nonnulls(outcome,reply,decided_at) in (0,3) and (outcome is null or appealed_at is not null)),
  check((lifted_at is null)=(lifted_reason is null))
);
create index measure_cases_space on nhur_private.measure_cases(space_id,created_at desc);
create index measure_cases_target on nhur_private.measure_cases(target_id);
create index measure_cases_actor on nhur_private.measure_cases(actor_id) where actor_id is not null;
create index measure_cases_decider on nhur_private.measure_cases(decider_id) where decider_id is not null;
create index measure_cases_kept on nhur_private.measure_cases(created_at) where kept is not null;

create table nhur_private.desk_claims (
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  item text not null check(length(item) between 3 and 80),
  user_id uuid not null references auth.users(id) on delete cascade,
  claimed_at timestamptz not null default now(),
  primary key(space_id,item)
);
create index desk_claims_account on nhur_private.desk_claims(user_id);
create table nhur_private.member_notes (
  id uuid primary key,
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  body text not null check(length(btrim(body)) between 1 and 500),
  saved_at timestamptz not null default now()
);
create index member_notes_person on nhur_private.member_notes(space_id,user_id);
create index member_notes_about on nhur_private.member_notes(user_id);
create index member_notes_author on nhur_private.member_notes(author_id) where author_id is not null;

create table nhur_private.space_governance (
  space_id text primary key references nhur_private.spaces(id) on delete cascade,
  log text not null check(log in ('members','team')),
  votes_on boolean not null,
  binding boolean not null,
  role_ids text[] not null,
  level integer check(level between 1 and 20)
);
create table nhur_private.space_filters (
  space_id text primary key references nhur_private.spaces(id) on delete cascade,
  filters jsonb not null
);
create table nhur_private.held_messages (
  -- The one of the message.
  id uuid primary key,
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  channel_id text not null references nhur_private.channels(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  action text not null check(action in ('flag','hold','pause')),
  reasons jsonb not null,
  -- A row of `messages`, ready to be published.
  message jsonb not null,
  held_at timestamptz not null default now()
);
create index held_messages_space on nhur_private.held_messages(space_id);
create index held_messages_channel on nhur_private.held_messages(channel_id);
create index held_messages_author on nhur_private.held_messages(author_id);

create table nhur_private.proposals (
  id uuid primary key,
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null,
  title text not null,
  detail text not null,
  options text[] not null check(cardinality(options) between 2 and 6),
  change jsonb not null,
  created_at timestamptz not null default now(),
  closes_at timestamptz not null,
  quorum integer not null check(quorum between 1 and 1000),
  -- Fixed when it opens.
  binding boolean not null,
  withdrawn_at timestamptz,
  closed_at timestamptz,
  winner integer,
  reason text check(reason in ('decided','tie','quorum')),
  applied_at timestamptz,
  check((closed_at is null)=(reason is null))
);
create index proposals_space on nhur_private.proposals(space_id,created_at desc);
create index proposals_author on nhur_private.proposals(author_id) where author_id is not null;
create index proposals_due on nhur_private.proposals(closes_at) where closed_at is null and withdrawn_at is null;
create table nhur_private.proposal_ballots (
  proposal_id uuid not null references nhur_private.proposals(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  choice integer not null,
  voted_at timestamptz not null default now(),
  primary key(proposal_id,user_id)
);
create index proposal_ballots_account on nhur_private.proposal_ballots(user_id);

create table nhur_private.ownership_offers (
  id uuid primary key,
  space_id text not null unique references nhur_private.spaces(id) on delete cascade,
  from_id uuid not null references auth.users(id) on delete cascade,
  to_id uuid not null references auth.users(id) on delete cascade,
  offered_at timestamptz not null default now(),
  expires_at timestamptz not null
);
create index ownership_offers_from on nhur_private.ownership_offers(from_id);
create index ownership_offers_to on nhur_private.ownership_offers(to_id);
create table nhur_private.space_heirs (
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  position integer not null,
  named_at timestamptz not null default now(),
  primary key(space_id,user_id)
);
create index space_heirs_account on nhur_private.space_heirs(user_id);
create table nhur_private.space_closures (
  space_id text primary key references nhur_private.spaces(id) on delete cascade,
  closed_at timestamptz not null default now(),
  erases_at timestamptz not null default now()+interval '30 days'
);
create index space_closures_due on nhur_private.space_closures(erases_at);
-- When the work that nobody asks for was done last.
create table nhur_private.chores (
  id boolean primary key default true check(id),
  done_at timestamptz not null default now()
);
insert into nhur_private.chores default values;
do $$
declare name text;
begin
  foreach name in array array['charters','charter_acceptances','measure_cases','desk_claims','member_notes','space_governance',
    'space_filters','held_messages','proposals','proposal_ballots','ownership_offers','space_heirs','space_closures','chores'] loop
    execute format('alter table nhur_private.%I enable row level security',name);
    execute format('revoke all on nhur_private.%I from public, anon, authenticated',name);
  end loop;
end $$;

-- ── Team ────────────────────────────────────────────────────────────────────
create function nhur_private.is_operator(account uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.report_operators o where o.user_id=account);
$$;
-- Sees the desk, the whole log and the file of the people.
create function nhur_private.is_steward(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.is_member(account,space_key) and nhur_private.opens_space(account,space_key) and (
    exists(select 1 from nhur_private.spaces s where s.id=space_key and s.owner_id=account)
    or exists(select 1 from nhur_private.space_staff t where t.space_id=space_key and t.user_id=account)
    or exists(select 1 from nhur_private.space_roles r join nhur_private.space_role_members m
      on m.space_id=r.space_id and m.role_id=r.id where r.space_id=space_key and m.user_id=account
        and r.permissions && array['mute_members','kick_members','ban_members','delete_messages','hide_entries','review_entries']));
$$;
-- Notes and history of a person: never one's own, nor of someone of the same rank or above.
create function nhur_private.can_read_file(account uuid, space_key text, person uuid)
returns boolean language sql stable set search_path='' as $$
  select account<>person and nhur_private.outranks(account,person,space_key) and exists(
    select 1 from unnest(array['mute_members','kick_members','ban_members']) p where nhur_private.has_permission(account,space_key,p));
$$;
create function nhur_private.refresh_team(space_key text)
returns void language sql set search_path='' as $$
  select nhur_private.refresh_account(p.person) from (
    select s.owner_id as person from nhur_private.spaces s where s.id=space_key and s.owner_id is not null
    union select t.user_id from nhur_private.space_staff t where t.space_id=space_key
    union select m.user_id from nhur_private.space_role_members m where m.space_id=space_key) p
  where nhur_private.is_steward(p.person,space_key);
$$;

-- ── Rules ───────────────────────────────────────────────────────────────────
create function nhur_private.rule_line(rule jsonb)
returns text language sql immutable set search_path='' as $$
  select btrim(rule->>'title')||coalesce(': '||nullif(btrim(rule->>'detail'),''),'');
$$;
-- A rule written as plain text, split like `ruleFrom` in packages/domain.
create function nhur_private.rule_from(line text, key text)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  colon integer := strpos(line,': ')-1;
  space integer := strpos(reverse(left(line,120)),' ');
begin
  if colon between 1 and 120 then
    return jsonb_build_object('id',key,'title',left(line,colon),'detail',substr(line,colon+3));
  end if;
  if length(line)<=120 then return jsonb_build_object('id',key,'title',line,'detail',''); end if;
  return jsonb_build_object('id',key,'title',left(line,case when space between 1 and 119 then 120-space else 119 end)||'…','detail',line);
end $$;
-- { version, rules, at, previous }. Rules written as plain text, before or after, count as one more version.
create function nhur_private.charter_of(space_key text)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  saved nhur_private.charters%rowtype;
  lines text[] := array(select l from nhur_private.spaces s, jsonb_array_elements_text(s.rules) with ordinality list(l,n)
    where s.id=space_key order by n);
begin
  select c.* into saved from nhur_private.charters c where c.space_id=space_key;
  if not found then
    return jsonb_build_object('version',1,'at','','previous','[]'::jsonb,'rules',coalesce(
      (select jsonb_agg(nhur_private.rule_from(l,'rule-'||n) order by n) from unnest(lines) with ordinality list(l,n)),'[]'));
  end if;
  if lines=array(select nhur_private.rule_line(r) from jsonb_array_elements(saved.rules) with ordinality list(r,n) order by n) then
    return jsonb_build_object('version',saved.version,'rules',saved.rules,'at',nhur_private.iso_time(saved.saved_at),'previous',saved.previous);
  end if;
  return jsonb_build_object('version',saved.version+1,'at',nhur_private.iso_time(saved.saved_at),
    'rules',coalesce((select jsonb_agg(coalesce(
        (select r from jsonb_array_elements(saved.rules) r where nhur_private.rule_line(r)=l limit 1),
        nhur_private.rule_from(l,'rule-'||(saved.version+1)||'-'||n)) order by n) from unnest(lines) with ordinality list(l,n)),'[]'),
    'previous',nhur_private.earlier_versions(jsonb_build_object('version',saved.version,'rules',saved.rules,
      'at',nhur_private.iso_time(saved.saved_at)),saved.previous));
end $$;
create function nhur_private.earlier_versions(latest jsonb, older jsonb)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_agg(v order by n) from jsonb_array_elements(jsonb_build_array(latest)||older) with ordinality list(v,n) where n<=10;
$$;
create function nhur_private.charter_rules(wanted jsonb)
returns jsonb language plpgsql immutable set search_path='' as $$
declare
  clean jsonb := '[]';
  rule jsonb;
begin
  for rule in select * from jsonb_array_elements(nhur_private.list_value(wanted,20)) loop
    perform nhur_private.require_fields(rule,array['id','title','detail','example']);
    clean := clean||jsonb_strip_nulls(jsonb_build_object('id',nhur_private.catalog_text(rule->'id',1,64),
      'title',btrim(nhur_private.catalog_text(rule->'title',1,120)),'detail',btrim(nhur_private.catalog_text(rule->'detail',0,360)),
      'example',case when rule ? 'example' then nullif(btrim(nhur_private.catalog_text(rule->'example',0,300)),'') end));
  end loop;
  perform nhur_private.require_valid(
    (select count(distinct r->>'id')=count(*) from jsonb_array_elements(clean) r),'Repeated rule');
  perform nhur_private.require_valid((select coalesce(sum(length(nhur_private.rule_line(r))+1),0)<=2001
    from jsonb_array_elements(clean) r),'Rules too long');
  return clean;
end $$;
-- Writes a new version. Whoever calls it has already checked who asks.
create function nhur_private.keep_charter(space_key text, wanted jsonb, remark text)
returns void language plpgsql set search_path='' as $$
declare
  current jsonb := nhur_private.charter_of(space_key);
  clean jsonb := nhur_private.charter_rules(wanted);
begin
  insert into nhur_private.charters as c(space_id,version,rules,note,previous)
    values(space_key,(current->>'version')::integer+1,clean,remark,
      nhur_private.earlier_versions(current-'previous',current->'previous'))
    on conflict(space_id) do update set version=excluded.version,rules=excluded.rules,note=excluded.note,
      previous=excluded.previous,saved_at=now();
  update nhur_private.spaces set rules=(select coalesce(jsonb_agg(nhur_private.rule_line(r) order by n),'[]')
    from jsonb_array_elements(clean) with ordinality list(r,n)) where id=space_key;
  perform nhur_private.refresh_space(space_key);
end $$;
create function nhur_private.accept_charter(account uuid, space_key text)
returns void language sql set search_path='' as $$
  insert into nhur_private.charter_acceptances(space_id,user_id,version)
    values(space_key,account,(nhur_private.charter_of(space_key)->>'version')::integer)
    on conflict(space_id,user_id) do update set version=excluded.version,accepted_at=now();
$$;
create function nhur_private.check_charter_version(space_key text, value jsonb)
returns void language plpgsql stable set search_path='' as $$
begin
  if nhur_private.integer_value(value,1,2147483647)<>(nhur_private.charter_of(space_key)->>'version')::integer then
    raise exception 'There is a newer version' using errcode='NH409';
  end if;
end $$;
create function nhur_private.op_charter_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare sid text := nhur_private.key_value(operation->'spaceId');
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','version','rules','note','at']);
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_space'),'Permission required');
  perform nhur_private.check_charter_version(sid,operation->'version');
  perform nhur_private.keep_charter(sid,operation->'rules',btrim(nhur_private.catalog_text(operation->'note',0,240)));
  perform nhur_private.accept_charter(account,sid);
end $$;
create function nhur_private.op_charter_accept(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare sid text := nhur_private.key_value(operation->'spaceId');
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','version','at']);
  perform nhur_private.require_allowed(nhur_private.can_read_space(sid,account),'Not available');
  perform nhur_private.check_charter_version(sid,operation->'version');
  perform nhur_private.accept_charter(account,sid);
end $$;

-- ── Measures ────────────────────────────────────────────────────────────────
-- Any of these is enough. Withdrawing something asks for the permission over that thing.
create function nhur_private.measure_permissions(kind text, content text)
returns text[] language sql immutable set search_path='' as $$
  select case kind when 'remove' then case content when 'message' then array['delete_messages'] when 'entry' then array['hide_entries'] else '{}' end
    when 'warn' then array['mute_members','kick_members','ban_members'] when 'mute' then array['mute_members']
    when 'kick' then array['kick_members'] else array['ban_members'] end;
$$;
create function nhur_private.holds_any(account uuid, space_key text, wanted text[])
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from unnest(wanted) p where nhur_private.has_permission(account,space_key,p));
$$;
-- Never on oneself, nor on someone of the same rank or above.
create function nhur_private.can_measure(account uuid, target uuid, space_key text, kind text, content text)
returns boolean language sql stable set search_path='' as $$
  select account<>target and nhur_private.outranks(account,target,space_key)
    and nhur_private.holds_any(account,space_key,nhur_private.measure_permissions(kind,content));
$$;
-- A silence lasts 30 days at most. Five minutes of margin for the clock of the device.
create function nhur_private.check_end(kind text, until timestamptz)
returns void language plpgsql stable set search_path='' as $$
begin
  perform nhur_private.require_valid(case when kind not in ('mute','ban') then until is null when until is null then kind='ban'
    else until>statement_timestamp() and (kind='ban' or until<=statement_timestamp()+interval '30 days 5 minutes') end,'Invalid end');
end $$;
-- Closes as attended the report that led to a measure, when this account can decide about it.
create function nhur_private.attend_report(account uuid, space_key text, report uuid, remark text)
returns void language plpgsql set search_path='' as $$
declare about uuid;
begin
  if exists(select 1 from nhur_private.conduct_reports r where r.id=report and r.space_id=space_key and r.resolved_at is null
    and nhur_private.can_resolve_report(account,r)) then
    perform nhur_private.op_report_resolve(account,jsonb_build_object('type','report_resolve','reportId',report,'outcome','acted','note',remark));
    return;
  end if;
  select r.entry_id into about from nhur_private.reports r join nhur_private.entries e on e.id=r.entry_id
    where r.id=report and e.space_id=space_key and nhur_private.can_moderate_entry(account,e,'hide_entries');
  update nhur_private.reports set status='resolved' where entry_id=about and status='open';
end $$;
create function nhur_private.op_measure_apply(account uuid, operation jsonb)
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
    perform nhur_private.hide_entry(written,account,'hide',why,null);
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

-- Gives back what a measure took: content, access, team and roles.
create function nhur_private.undo_measure(c nhur_private.measure_cases, actor uuid, keep_content boolean)
returns void language plpgsql set search_path='' as $$
declare room nhur_private.channels%rowtype;
begin
  update nhur_private.moderation_actions set revoked_at=statement_timestamp(),revoked_by=actor where id=c.id and revoked_at is null;
  if not keep_content and c.content_kind='entry' then
    delete from nhur_private.hidden_entries h where h.entry_id=c.content_id and h.kind='hide';
  elsif not keep_content and c.kept is not null then
    update nhur_private.messages m set body=c.kept->>'body',mask=nullif(c.kept->'mask','null'),roll=nullif(c.kept->'roll','null'),
      reply_to=(select r.id from nhur_private.messages r where r.id=(c.kept->>'reply_to')::uuid),
      mentions=array(select jsonb_array_elements_text(c.kept->'mentions')::uuid),
      edited_at=(c.kept->>'edited_at')::timestamptz,deleted_at=null,withdrawn=false
      where m.id=c.content_id and m.withdrawn;
    if found then
      select r.* into room from nhur_private.channels r where r.id=c.kept->>'channel_id';
      insert into nhur_private.message_reactions(message_id,user_id,emoji,created_at)
        select c.content_id,r.user_id,r.emoji,r.created_at
        from jsonb_to_recordset(c.kept->'reactions') r(user_id uuid,emoji text,created_at timestamptz)
        where room.archived_at is null and (nhur_private.channel_features(room)->>'reactions')::boolean
          and nhur_private.can_write_space(r.user_id,c.space_id) on conflict do nothing;
      perform nhur_private.broadcast('channel:'||room.id,'refresh','{}');
    end if;
  end if;
  -- Whoever no longer reaches the age of the Space does not come back to it.
  if c.kind in ('kick','ban') and (c.had->>'member')::boolean and nhur_private.can_receive_back(c.target_id,c.space_id) then
    insert into nhur_private.memberships(user_id,space_id) values(c.target_id,c.space_id) on conflict do nothing;
    insert into nhur_private.space_staff(space_id,user_id,level) select c.space_id,c.target_id,c.had->>'staff'
      where c.had->>'staff' is not null on conflict do nothing;
    insert into nhur_private.space_role_members(space_id,role_id,user_id) select c.space_id,r.id,c.target_id
      from nhur_private.space_roles r where r.space_id=c.space_id and c.had->'roleIds' ? r.id on conflict do nothing;
    insert into nhur_private.channel_members(channel_id,space_id,user_id) select r.id,c.space_id,c.target_id
      from nhur_private.channels r where r.space_id=c.space_id and c.had->'channelIds' ? r.id on conflict do nothing;
  end if;
  perform nhur_private.refresh_account(c.target_id);
  perform nhur_private.refresh_space(c.space_id);
end $$;
create function nhur_private.can_receive_back(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.opens_space(account,space_key) and not nhur_private.is_refused(account)
    and not nhur_private.is_restricted(account,space_key,array['ban'])
    and not exists(select 1 from nhur_private.space_closures c where c.space_id=space_key);
$$;
create function nhur_private.op_measure_lift(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  why text := btrim(nhur_private.catalog_text(operation->'reason',1,500));
  c nhur_private.measure_cases%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','caseId','reason','at']);
  select k.* into c from nhur_private.measure_cases k where k.id=nhur_private.uuid_value(operation->'caseId') for update;
  -- Who decided it, or someone with that permission and at least the same rank.
  perform nhur_private.require_allowed(found and c.lifted_at is null
    and nhur_private.can_measure(account,c.target_id,c.space_id,c.kind,c.content_kind)
    and (c.actor_id is not distinct from account
      or nhur_private.member_rank(account,c.space_id)>=nhur_private.member_rank(c.actor_id,c.space_id)),'Permission required');
  update nhur_private.measure_cases set lifted_at=now(),lifted_reason=why,
    outcome=case when appealed_at is not null then coalesce(outcome,'lifted') end,
    reply=case when appealed_at is not null then coalesce(reply,why) end,
    decider_id=case when appealed_at is not null and decided_at is null then account else decider_id end,
    decided_at=case when appealed_at is not null then coalesce(decided_at,now()) end where id=c.id;
  perform nhur_private.undo_measure(c,account,false);
  perform nhur_private.refresh_team(c.space_id);
end $$;

-- ── Appeals ─────────────────────────────────────────────────────────────────
-- Whoever has the permission, and is neither who acted nor the person.
create function nhur_private.appeal_reviewers(c nhur_private.measure_cases)
returns uuid[] language sql stable set search_path='' as $$
  select coalesce(array_agg(p.person),'{}') from (
    select s.owner_id as person from nhur_private.spaces s where s.id=c.space_id and s.owner_id is not null
    union select t.user_id from nhur_private.space_staff t where t.space_id=c.space_id
    union select m.user_id from nhur_private.space_role_members m where m.space_id=c.space_id) p
  where p.person is distinct from c.actor_id and p.person<>c.target_id
    and nhur_private.holds_any(p.person,c.space_id,nhur_private.measure_permissions(c.kind,c.content_kind));
$$;
-- The operators when the owner acted, the owner alone when nobody else is left, or anyone else from the team.
create function nhur_private.appeal_route(c nhur_private.measure_cases)
returns text language sql stable set search_path='' as $$
  select case when c.by_owner or cardinality(people)=0 then 'operators'
    when exists(select 1 from unnest(people) p where not exists(
      select 1 from nhur_private.spaces s where s.id=c.space_id and s.owner_id=p)) then 'team' else 'owner' end
  from (select nhur_private.appeal_reviewers(c) as people) r;
$$;
create function nhur_private.can_decide_appeal(account uuid, c nhur_private.measure_cases)
returns boolean language sql stable set search_path='' as $$
  select c.appealed_at is not null and c.decided_at is null and c.lifted_at is null and c.target_id<>account
    and c.actor_id is distinct from account and case nhur_private.appeal_route(c) when 'operators'
      then nhur_private.is_operator(account) and not exists(
        select 1 from nhur_private.spaces s where s.id=c.space_id and s.owner_id=account)
      else account=any(nhur_private.appeal_reviewers(c)) end;
$$;
create function nhur_private.refresh_reviewers(c nhur_private.measure_cases)
returns void language sql set search_path='' as $$
  select nhur_private.refresh_account(o.user_id) from nhur_private.report_operators o where nhur_private.appeal_route(c)='operators';
  select nhur_private.refresh_team(c.space_id);
$$;
create function nhur_private.op_appeal_send(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  words text := btrim(nhur_private.catalog_text(operation->'text',1,1000));
  c nhur_private.measure_cases%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','caseId','text','at']);
  select k.* into c from nhur_private.measure_cases k where k.id=nhur_private.uuid_value(operation->'caseId') for update;
  perform nhur_private.require_allowed(found and c.target_id=account,'Not available');
  perform nhur_private.require_valid(c.lifted_at is null and c.appealed_at is null
    and c.created_at>statement_timestamp()-interval '30 days','It cannot be appealed');
  update nhur_private.measure_cases set appeal_text=words,appealed_at=now() where id=c.id returning * into c;
  perform nhur_private.refresh_reviewers(c);
end $$;
create function nhur_private.op_appeal_decide(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  verdict text := nhur_private.option_value(operation->'outcome',array['upheld','reduced','lifted']);
  answer text := btrim(nhur_private.catalog_text(operation->'reply',1,500));
  milder jsonb := nullif(operation->'reduced','null');
  levels text[] := array['remove','warn','mute','kick','ban'];
  sort text;
  until timestamptz;
  c nhur_private.measure_cases%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','caseId','outcome','reply','reduced','at']);
  select k.* into c from nhur_private.measure_cases k where k.id=nhur_private.uuid_value(operation->'caseId') for update;
  perform nhur_private.require_allowed(found and nhur_private.can_decide_appeal(account,c),'Someone else has to decide it');
  perform nhur_private.require_valid((verdict='reduced')=(milder is not null),'Choose what it becomes');
  if milder is not null then
    perform nhur_private.require_fields(milder,array['kind','expiresAt']);
    sort := nhur_private.option_value(milder->'kind',levels);
    if milder->>'expiresAt' is not null then until := nhur_private.moment_value(milder->'expiresAt'); end if;
    perform nhur_private.check_end(sort,until);
    perform nhur_private.require_valid(case when sort=c.kind
      then sort in ('mute','ban') and until is not null and (c.expires_at is null or until<c.expires_at)
      else sort<>'remove' and array_position(levels,sort)<array_position(levels,c.kind) end,'It has to be milder');
  end if;
  update nhur_private.measure_cases set outcome=verdict,reply=answer,decided_at=now(),decider_id=account,
    decided_alone=nhur_private.appeal_route(c)='owner',
    lifted_at=case when verdict='lifted' then now() end,lifted_reason=case when verdict='lifted' then answer end,
    kind=coalesce(sort,kind),expires_at=case when milder is null then expires_at else until end,
    original=case when milder is not null then jsonb_build_object('kind',c.kind,'expiresAt',nhur_private.iso_time(c.expires_at)) end
    where id=c.id;
  if verdict='lifted' then
    perform nhur_private.undo_measure(c,account,false);
  elsif milder is not null then
    -- What was withdrawn stays so: only the sanction is milder. After a shorter ban or an exit the person is still out.
    if sort not in ('kick','ban') then perform nhur_private.undo_measure(c,account,true); end if;
    if sort in ('mute','kick','ban') then
      update nhur_private.moderation_actions set kind=sort,expires_at=until,revoked_at=null,revoked_by=null where id=c.id;
    end if;
  end if;
  perform nhur_private.refresh_account(c.target_id);
  perform nhur_private.refresh_team(c.space_id);
end $$;

-- ── Desk of the team ────────────────────────────────────────────────────────
create function nhur_private.can_review_held(account uuid, h nhur_private.held_messages)
returns boolean language sql stable set search_path='' as $$
  select h.author_id<>account and nhur_private.has_permission(account,h.space_id,'delete_messages')
    and nhur_private.outranks(account,h.author_id,h.space_id);
$$;
-- Whether this account has that item on its desk. The names are the ones of `DeskItem`.
create function nhur_private.desk_shows(account uuid, space_key text, item text)
returns boolean language plpgsql stable set search_path='' as $$
declare key uuid;
begin
  if item !~ '^(report|entry_report|appeal|entry|wiki|held):[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return false; end if;
  key := split_part(item,':',2)::uuid;
  return case split_part(item,':',1)
    when 'report' then exists(select 1 from nhur_private.conduct_reports r where r.id=key and r.space_id=space_key
      and r.resolved_at is null and nhur_private.can_resolve_report(account,r))
    when 'entry_report' then exists(select 1 from nhur_private.reports r join nhur_private.entries e on e.id=r.entry_id
      where r.id=key and r.status='open' and e.space_id=space_key and e.author_id<>account
        and nhur_private.can_moderate_entry(account,e,'hide_entries'))
    when 'appeal' then exists(select 1 from nhur_private.measure_cases c where c.id=key and c.space_id=space_key
      and nhur_private.can_decide_appeal(account,c))
    when 'entry' then nhur_private.has_permission(account,space_key,'review_entries') and exists(select 1 from nhur_private.entries e
      where e.id=key and e.space_id=space_key and e.review_status='pending' and e.author_id<>account and not nhur_private.entry_hidden(e.id))
    when 'wiki' then nhur_private.has_permission(account,space_key,'review_entries') and exists(select 1 from nhur_private.wiki_pages p
      where p.id=key and p.space_id=space_key and p.status='submitted' and p.author_id is distinct from account)
    else exists(select 1 from nhur_private.held_messages h where h.id=key and h.space_id=space_key and nhur_private.can_review_held(account,h)) end;
end $$;
create function nhur_private.op_desk_claim(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  thing text := nhur_private.text_value(operation->'item',3,80);
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','item','on','at']);
  if not nhur_private.flag_value(operation->'on') then
    delete from nhur_private.desk_claims d where d.space_id=sid and d.item=thing and d.user_id=account;
  else
    perform nhur_private.require_allowed(nhur_private.desk_shows(account,sid,thing),'It is no longer on the desk');
    -- It expires by itself, so nothing stays taken by someone who left.
    insert into nhur_private.desk_claims as d(space_id,item,user_id) values(sid,thing,account)
      on conflict(space_id,item) do update set user_id=excluded.user_id,claimed_at=now()
        where d.user_id=account or d.claimed_at<=statement_timestamp()-interval '30 minutes';
    perform nhur_private.require_allowed(found,'Someone else has it');
  end if;
  perform nhur_private.refresh_team(sid);
end $$;
create function nhur_private.op_entry_report_dismiss(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  remark text := btrim(nhur_private.catalog_text(operation->'note',0,500));
  target nhur_private.entries%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','reportId','note','at']);
  -- Reporting and deciding take turns on the Entry.
  select e.* into target from nhur_private.reports r join nhur_private.entries e on e.id=r.entry_id
    where r.id=nhur_private.uuid_value(operation->'reportId') for no key update of e;
  perform nhur_private.require_allowed(found and target.author_id<>account
    and nhur_private.can_moderate_entry(account,target,'hide_entries'),'Report unavailable');
  update nhur_private.reports set status='resolved' where entry_id=target.id and status='open';
  if found and remark<>'' then
    insert into nhur_private.report_decisions(entry_id,actor_id,outcome,note) values(target.id,account,'dismiss',remark);
  end if;
  perform nhur_private.refresh_team(target.space_id);
end $$;
create function nhur_private.op_entry_review(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  approve boolean := nhur_private.flag_value(operation->'approve');
  why text := btrim(nhur_private.catalog_text(operation->'reason',0,500));
  waiting nhur_private.entries%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','entryId','approve','reason','at']);
  select e.* into waiting from nhur_private.entries e where e.id=nhur_private.uuid_value(operation->'entryId') for no key update;
  perform nhur_private.require_allowed(found and waiting.author_id<>account
    and nhur_private.has_permission(account,waiting.space_id,'review_entries')
    and nhur_private.can_read_entry(account,waiting.id),'Entry unavailable');
  perform nhur_private.require_valid(waiting.review_status='pending' and not nhur_private.entry_hidden(waiting.id),'It is not waiting');
  perform nhur_private.require_valid(approve or why<>'','A rejection needs its reason');
  if approve then
    update nhur_private.entries set review_status='published' where id=waiting.id;
  else
    insert into nhur_private.hidden_entries(entry_id,reason,actor_id) values(waiting.id,why,account) on conflict do nothing;
  end if;
  perform nhur_private.refresh_account(waiting.author_id);
  perform nhur_private.refresh_team(waiting.space_id);
end $$;
create function nhur_private.op_note_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'note';
  sid text := nhur_private.key_value(item->'spaceId');
  person uuid := nhur_private.uuid_value(item->'userId');
begin
  perform nhur_private.require_fields(operation,array['type','note','at']);
  perform nhur_private.require_fields(item,array['id','spaceId','userId','body']);
  perform nhur_private.require_allowed(nhur_private.can_read_file(account,sid,person),'Permission required');
  perform nhur_private.require_valid((select count(*) from nhur_private.member_notes n
    where n.space_id=sid and n.user_id=person)<100,'Note limit reached');
  insert into nhur_private.member_notes as n(id,space_id,user_id,author_id,body)
    values(nhur_private.uuid_value(item->'id'),sid,person,account,btrim(nhur_private.catalog_text(item->'body',1,500)))
    on conflict(id) do update set body=excluded.body,saved_at=now()
      where n.author_id=account and n.user_id=person and n.space_id=sid;
  perform nhur_private.require_allowed(found,'Note of another account');
  perform nhur_private.refresh_team(sid);
end $$;
create function nhur_private.op_note_remove(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare n nhur_private.member_notes%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','noteId']);
  select k.* into n from nhur_private.member_notes k where k.id=nhur_private.uuid_value(operation->'noteId') for update;
  if not found then return; end if;
  perform nhur_private.require_allowed(nhur_private.can_read_file(account,n.space_id,n.user_id)
    and (n.author_id is not distinct from account or nhur_private.has_permission(account,n.space_id,'manage_space')),'Permission required');
  delete from nhur_private.member_notes where id=n.id;
  perform nhur_private.refresh_team(n.space_id);
end $$;

-- ── Settings ────────────────────────────────────────────────────────────────
create function nhur_private.governance_of(space_key text)
returns nhur_private.space_governance language plpgsql stable set search_path='' as $$
declare result nhur_private.space_governance;
begin
  select g.* into result from nhur_private.space_governance g where g.space_id=space_key;
  -- What a Space has until it chooses: the log for its members, and votes that advise from level 3.
  if not found then result := row(space_key,'members',true,false,'{}'::text[],3); end if;
  return result;
end $$;
create function nhur_private.op_governance_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  item jsonb := operation->'settings';
  votes jsonb := item->'votes';
  roles text[];
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','settings']);
  perform nhur_private.require_fields(item,array['log','votes']);
  perform nhur_private.require_fields(votes,array['on','binding','roleIds','level']);
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_space'),'Permission required');
  perform nhur_private.require_allowed(nhur_private.flag_value(votes->'binding')=(nhur_private.governance_of(sid)).binding
    or exists(select 1 from nhur_private.spaces s where s.id=sid and s.owner_id=account),'Only the owner decides that votes bind');
  select coalesce(array_agg(distinct r),'{}') into roles from jsonb_array_elements_text(nhur_private.list_value(votes->'roleIds',50)) r;
  perform nhur_private.require_valid(not exists(select 1 from unnest(roles) r
    where not exists(select 1 from nhur_private.space_roles k where k.space_id=sid and k.id=r)),'Unknown role');
  insert into nhur_private.space_governance(space_id,log,votes_on,binding,role_ids,level)
    values(sid,nhur_private.option_value(item->'log',array['members','team']),nhur_private.flag_value(votes->'on'),
      nhur_private.flag_value(votes->'binding'),roles,
      case when votes->>'level' is not null then nhur_private.integer_value(votes->'level',1,20) end)
    on conflict(space_id) do update set log=excluded.log,votes_on=excluded.votes_on,binding=excluded.binding,
      role_ids=excluded.role_ids,level=excluded.level;
  perform nhur_private.refresh_space(sid);
end $$;

-- ── Filters ─────────────────────────────────────────────────────────────────
-- The same decisions as `evaluateFilters` in packages/domain. Words without accents nor signs, in lower case, between
-- spaces. Loose letters are joined, so «t o n t o» also counts. With `loose_only`, just what was spelled that way.
create function nhur_private.plain_words(body text, loose_only boolean default false)
returns text language plpgsql immutable set search_path='' as $$
declare
  word text;
  loose text := '';
  result text := ' ';
begin
  -- Letters and numbers by their ranges, because the classes of a regular expression depend on the locale of the database.
  for word in select w from regexp_split_to_table(lower(regexp_replace(normalize(body,nfd),'[\u0300-\u036f^`´¨¯·¸]','','g')),
      '[^a-z0-9\u00aa\u00b2\u00b3\u00b5\u00b9\u00ba\u00bc-\u00be\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u1fff\u2070-\u2079\u207f-\u2089\u2090-\u209c\u2150-\u2189\u2460-\u249b\u2c00-\u2fef\u3040-\ud7ff\uf900-\ufdff\ufe70-\ufefc\uff10-\uffdc]+') with ordinality list(w,n)
      where w<>'' order by n loop
    if length(word)=1 then
      loose := loose||word;
    else
      result := result||case when loose<>'' then loose||' ' else '' end||case when loose_only then '' else word||' ' end;
      loose := '';
    end if;
  end loop;
  return result||case when loose<>'' then loose||' ' else '' end;
end $$;
create function nhur_private.message_images(body text)
returns integer language plpgsql immutable set search_path='' as $$
begin
  if body like '[nhur:media]%' then
    return case when substr(body,length('[nhur:media]')+1)::jsonb->>'kind'='image' then 1 else 0 end;
  elsif body like '[nhur:chat:v1]%' then
    return least(10,(select count(*) from jsonb_path_query(substr(body,length('[nhur:chat:v1]')+1)::jsonb,'$.blocks[*] ? (@.type=="image")')));
  end if;
  return 0;
exception when invalid_text_representation then return 0;
end $$;
-- [{ kind, action, found }] for every filter that a message sets off. `found` is the word, the domain or the amount.
create function nhur_private.filter_matches(filters jsonb, body text, mentioned integer, account uuid, space_key text)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  f jsonb;
  words text := nhur_private.plain_words(body);
  spelled text := nhur_private.plain_words(body,true);
  amount integer;
  hit text;
  result jsonb := '[]';
begin
  for f in select * from jsonb_array_elements(filters) loop
    continue when not (f->>'on')::boolean;
    hit := null;
    if f->>'kind'='words' then
      -- In «t o n t o y» the neighbour joins the same run, so the run only has to contain the term.
      select w into hit from jsonb_array_elements_text(f->'list') with ordinality list(w,n),
          lateral (select nhur_private.plain_words(w) as term,replace(nhur_private.plain_words(w),' ','') as joined) t
        where joined<>'' and (strpos(words,term)>0 or (length(joined)>3 and strpos(spelled,joined)>0)) order by n limit 1;
    elsif f->>'kind'='links' then
      select l.domain into hit from (select rtrim(lower(m[1]),'.') as domain,n from regexp_matches(body,
          '(?:https?://|\mwww\.)(?:[^\s/@]*@)?(?:www\.)?([^\s/:?#]+)','gi') with ordinality list(m,n)) l
        where not exists(select 1 from jsonb_array_elements_text(f->'list') a
          where l.domain=a or right(l.domain,length(a)+1)='.'||a) order by l.n limit 1;
    elsif f->>'kind'='mentions' then
      if mentioned>=(f->>'limit')::integer then hit := mentioned::text; end if;
    elsif f->>'kind'='repetition' then
      select 1+count(*) into amount from nhur_private.messages m join nhur_private.channels c on c.id=m.channel_id
        where c.space_id=space_key and m.author_id=account and m.deleted_at is null
          and m.created_at>=statement_timestamp()-interval '10 minutes' and nhur_private.plain_words(m.body)=words;
      if btrim(words)<>'' and amount>=(f->>'limit')::integer then hit := amount::text; end if;
    else
      amount := nhur_private.message_images(body);
      if amount>0 and exists(select 1 from nhur_private.memberships m where m.user_id=account and m.space_id=space_key
          and m.joined_at>statement_timestamp()-make_interval(hours=>(f->>'limit')::integer)) then hit := amount::text; end if;
    end if;
    if hit is not null then
      result := result||jsonb_build_array(jsonb_build_object('kind',f->>'kind','action',f->>'action','found',left(hit,200)));
    end if;
  end loop;
  return result;
end $$;
-- `written` is a row of `messages`. The date is the one it was written on.
create function nhur_private.publish_message(written jsonb)
returns void language sql set search_path='' as $$
  insert into nhur_private.messages(id,channel_id,author_id,author_name,body,kind,mask,reply_to,roll,mentions,bubble,rating,created_at)
    select m.id,m.channel_id,m.author_id,m.author_name,m.body,m.kind,m.mask,
      (select q.id from nhur_private.messages q where q.id=m.reply_to),m.roll,m.mentions,m.bubble,m.rating,m.created_at
    from jsonb_populate_record(null::nhur_private.messages,written) m;
$$;
-- Whether a filter keeps the message until someone looks at it. The team is never filtered, and a machine throws nobody
-- out: at most it pauses the person ten minutes.
create function nhur_private.withheld(account uuid, space_key text, written jsonb, mentioned integer)
returns boolean language plpgsql set search_path='' as $$
declare
  rules jsonb;
  matches jsonb;
  verdict text;
  pause uuid := gen_random_uuid();
  remark text := 'Pausa automática de diez minutos. El equipo mirará tu mensaje.';
begin
  select f.filters into rules from nhur_private.space_filters f where f.space_id=space_key;
  if not found or nhur_private.is_steward(account,space_key) then return false; end if;
  matches := nhur_private.filter_matches(rules,written->>'body',mentioned,account,space_key);
  if matches='[]' then return false; end if;
  select a into verdict from unnest(array['pause','hold','flag']) with ordinality list(a,n)
    where jsonb_path_exists(matches,'$[*] ? (@.action==$a)',jsonb_build_object('a',a)) order by n limit 1;
  insert into nhur_private.held_messages(id,space_id,channel_id,author_id,action,reasons,message)
    values((written->>'id')::uuid,space_key,written->>'channel_id',account,verdict,
      (select jsonb_agg(m-'action') from jsonb_array_elements(matches) m),written);
  if verdict='pause' then
    insert into nhur_private.moderation_actions(id,space_id,target_id,kind,reason,expires_at)
      values(pause,space_key,account,'mute',remark,now()+interval '10 minutes');
    insert into nhur_private.measure_cases(id,space_id,target_id,target_name,by_filter,kind,reason,expires_at)
      values(pause,space_key,account,left(written->>'author_name',40),true,'mute',remark,now()+interval '10 minutes');
  end if;
  if verdict<>'flag' then perform nhur_private.refresh_account(account); end if;
  perform nhur_private.refresh_team(space_key);
  return verdict<>'flag';
end $$;
create function nhur_private.op_filters_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  f jsonb;
  sort text;
  clean jsonb := '[]';
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','filters']);
  perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'manage_space'),'Permission required');
  for f in select * from jsonb_array_elements(nhur_private.list_value(operation->'filters',5)) loop
    perform nhur_private.require_fields(f,array['kind','on','action','list','limit']);
    sort := nhur_private.option_value(f->'kind',array['words','links','mentions','repetition','newcomer_images']);
    perform nhur_private.catalog_text(term,1,60) from jsonb_array_elements(nhur_private.list_value(f->'list',200)) term;
    clean := clean||jsonb_build_array(jsonb_build_object('kind',sort,'on',nhur_private.flag_value(f->'on'),
      'action',nhur_private.option_value(f->'action',array['flag','hold','pause']),
      'limit',case sort when 'mentions' then nhur_private.integer_value(f->'limit',2,50)
        when 'repetition' then nhur_private.integer_value(f->'limit',2,20)
        when 'newcomer_images' then nhur_private.integer_value(f->'limit',1,720) else 1 end,
      'list',coalesce((select jsonb_agg(t.term order by t.place) from (select lower(btrim(value)) as term,min(position) as place
        from jsonb_array_elements_text(f->'list') with ordinality list(value,position) group by 1) t),'[]')));
  end loop;
  perform nhur_private.require_valid((select count(distinct k->>'kind')=count(*) from jsonb_array_elements(clean) k),'Repeated filter');
  insert into nhur_private.space_filters(space_id,filters) values(sid,clean)
    on conflict(space_id) do update set filters=excluded.filters;
  perform nhur_private.refresh_team(sid);
end $$;
create function nhur_private.op_held_review(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  approve boolean := nhur_private.flag_value(operation->'approve');
  h nhur_private.held_messages%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','heldId','approve','at']);
  select k.* into h from nhur_private.held_messages k where k.id=nhur_private.uuid_value(operation->'heldId') for update;
  perform nhur_private.require_allowed(found and nhur_private.can_review_held(account,h),'It is no longer waiting');
  -- What was only pointed out is already published.
  if approve and h.action<>'flag' then perform nhur_private.publish_message(h.message); end if;
  delete from nhur_private.held_messages where id=h.id;
  perform nhur_private.refresh_account(h.author_id);
  perform nhur_private.refresh_team(h.space_id);
end $$;

-- ── Votes ───────────────────────────────────────────────────────────────────
-- Same steps as `levelThresholds` in packages/domain.
create function nhur_private.level_for(reputation integer)
returns integer language sql immutable set search_path='' as $$
  select greatest(1,count(*)::integer) from unnest(array[0,20,60,120,220,360,560,820,1150,1600,2200,3000,4000,5300,7000,9200,
    12000,15500,20000,26000]) step where reputation>=step;
$$;
create function nhur_private.can_propose(account uuid, space_key text)
returns boolean language plpgsql stable set search_path='' as $$
declare rules nhur_private.space_governance := nhur_private.governance_of(space_key);
begin
  return rules.votes_on and nhur_private.can_write_space(account,space_key) and (
    nhur_private.is_steward(account,space_key) or nhur_private.has_permission(account,space_key,'manage_space')
    or exists(select 1 from nhur_private.space_role_members m where m.space_id=space_key and m.user_id=account and m.role_id=any(rules.role_ids))
    or coalesce(nhur_private.level_for(coalesce((select l.reputation from nhur_private.space_profiles l
      where l.space_id=space_key and l.user_id=account),0))>=rules.level,false));
end $$;
-- The rules of the Space with a change on top.
create function nhur_private.rules_with(space_key text, change jsonb)
returns jsonb language plpgsql stable set search_path='' as $$
declare rules jsonb := nhur_private.charter_of(space_key)->'rules';
begin
  if change->>'replaces' is null then return rules||jsonb_build_array(change->'rule'); end if;
  perform nhur_private.require_valid(jsonb_path_exists(rules,'$[*] ? (@.id==$id)',jsonb_build_object('id',change->>'replaces')),'That rule is gone');
  return (select jsonb_agg(case when r->>'id'=change->>'replaces' then change->'rule'||jsonb_build_object('id',r->>'id') else r end order by n)
    from jsonb_array_elements(rules) with ordinality list(r,n));
end $$;
-- Raises when the change is not possible now.
create function nhur_private.check_change(space_key text, change jsonb)
returns void language plpgsql stable set search_path='' as $$
declare
  sort text := nhur_private.option_value(change->'kind',array['rule','channel','role','other']);
  person uuid;
begin
  if sort='rule' then
    perform nhur_private.require_fields(change,array['kind','rule','replaces']);
    perform nhur_private.charter_rules(nhur_private.rules_with(space_key,change));
  elsif sort='channel' then
    perform nhur_private.require_fields(change,array['kind','channelId','name','description']);
    perform nhur_private.catalog_text(change->'name',1,60),nhur_private.catalog_text(change->'description',0,240);
    perform nhur_private.require_valid(not exists(select 1 from nhur_private.channels c where c.id=nhur_private.catalog_id(change->'channelId'))
      and (select count(*) from nhur_private.channels c where c.space_id=space_key)<100,'That Channel is not possible');
  elsif sort='role' then
    perform nhur_private.require_fields(change,array['kind','roleId','userId']);
    person := nhur_private.uuid_value(change->'userId');
    perform nhur_private.require_valid(nhur_private.is_member(person,space_key)
      and exists(select 1 from nhur_private.space_roles r where r.space_id=space_key and r.id=change->>'roleId')
      and not exists(select 1 from nhur_private.space_role_members m
        where m.space_id=space_key and m.role_id=change->>'roleId' and m.user_id=person),'That role is not possible');
  else
    perform nhur_private.require_fields(change,array['kind']);
  end if;
end $$;
-- A role with power over others is always confirmed by a person: a full room could vote itself into the team.
create function nhur_private.applies_alone(space_key text, change jsonb)
returns boolean language sql stable set search_path='' as $$
  select case change->>'kind' when 'rule' then true when 'channel' then true
    when 'role' then exists(select 1 from nhur_private.space_roles r
      where r.space_id=space_key and r.id=change->>'roleId' and cardinality(r.permissions)=0) else false end;
$$;
create function nhur_private.apply_change(space_key text, change jsonb)
returns void language plpgsql set search_path='' as $$
begin
  perform nhur_private.check_change(space_key,change);
  if change->>'kind'='rule' then
    perform nhur_private.keep_charter(space_key,nhur_private.rules_with(space_key,change),'Lo ha decidido una votación.');
  elsif change->>'kind'='channel' then
    insert into nhur_private.channels(id,space_id,name,description)
      values(change->>'channelId',space_key,btrim(change->>'name'),btrim(change->>'description'));
  elsif change->>'kind'='role' then
    insert into nhur_private.space_role_members(space_id,role_id,user_id) values(space_key,change->>'roleId',(change->>'userId')::uuid);
    perform nhur_private.refresh_space(space_key);
  end if;
end $$;
create function nhur_private.tally_of(p nhur_private.proposals)
returns integer[] language sql stable set search_path='' as $$
  select array(select count(b.user_id)::integer from generate_series(0,cardinality(p.options)-1) o
    left join nhur_private.proposal_ballots b on b.proposal_id=p.id and b.choice=o group by o order by o);
$$;
-- How many voted each option. Who voted what is never sent.
create function nhur_private.proposal_json(p nhur_private.proposals)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',p.id::text,'spaceId',p.space_id,'authorId',coalesce(p.author_id::text,''),'authorName',p.author_name,
      'title',p.title,'detail',p.detail,'options',to_jsonb(p.options),'change',p.change,'createdAt',nhur_private.iso_time(p.created_at),
      'closesAt',nhur_private.iso_time(p.closes_at),'quorum',p.quorum,'binding',p.binding,'tally',to_jsonb(nhur_private.tally_of(p)))
    || case when p.withdrawn_at is null then '{}'::jsonb else jsonb_build_object('withdrawnAt',nhur_private.iso_time(p.withdrawn_at)) end
    || case when p.closed_at is null then '{}'::jsonb else jsonb_build_object('result',
      jsonb_build_object('winner',p.winner,'reason',p.reason,'at',nhur_private.iso_time(p.closed_at))
      || case when p.applied_at is null then '{}'::jsonb else jsonb_build_object('appliedAt',nhur_private.iso_time(p.applied_at)) end) end;
$$;
create function nhur_private.announce_proposal(key uuid)
returns void language sql set search_path='' as $$
  select nhur_private.announce_space(p.space_id,p.author_id,
    jsonb_build_object('proposals',jsonb_build_array(nhur_private.proposal_json(p))),'{}') from nhur_private.proposals p where p.id=key;
$$;
create function nhur_private.op_proposal_open(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'proposal';
  key uuid := nhur_private.uuid_value(item->'id');
  sid text := nhur_private.key_value(item->'spaceId');
  names text[];
  closing timestamptz := nhur_private.moment_value(item->'closesAt');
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
  insert into nhur_private.proposals(id,space_id,author_id,author_name,title,detail,options,change,closes_at,quorum,binding)
    values(key,sid,account,left(coalesce(nhur_private.display_name(account,sid,null),'Miembro'),40),
      btrim(nhur_private.catalog_text(item->'title',1,100)),btrim(nhur_private.catalog_text(item->'detail',0,1000)),names,item->'change',
      closing,nhur_private.integer_value(item->'quorum',1,1000),
      (nhur_private.governance_of(sid)).binding and nhur_private.applies_alone(sid,item->'change'));
  perform nhur_private.announce_proposal(key);
end $$;
create function nhur_private.op_proposal_vote(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare p nhur_private.proposals%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','proposalId','option','at']);
  select k.* into p from nhur_private.proposals k where k.id=nhur_private.uuid_value(operation->'proposalId') for no key update;
  -- Those who were already there when it opened, so nobody fills the room to win it.
  perform nhur_private.require_allowed(found and nhur_private.can_write_space(account,p.space_id) and exists(
    select 1 from nhur_private.memberships m where m.space_id=p.space_id and m.user_id=account and m.joined_at<=p.created_at),'You cannot vote here');
  perform nhur_private.require_valid(p.closed_at is null and p.withdrawn_at is null and p.closes_at>statement_timestamp(),'The vote is over');
  insert into nhur_private.proposal_ballots(proposal_id,user_id,choice)
    values(p.id,account,nhur_private.integer_value(operation->'option',0,cardinality(p.options)-1))
    on conflict(proposal_id,user_id) do update set choice=excluded.choice,voted_at=now();
  perform nhur_private.announce_proposal(p.id);
end $$;
create function nhur_private.op_proposal_withdraw(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare p nhur_private.proposals%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','proposalId','at']);
  select k.* into p from nhur_private.proposals k where k.id=nhur_private.uuid_value(operation->'proposalId') for update;
  perform nhur_private.require_allowed(found and nhur_private.is_member(account,p.space_id)
    and (p.author_id is not distinct from account or nhur_private.has_permission(account,p.space_id,'manage_space')),'Permission required');
  perform nhur_private.require_valid(p.closed_at is null and p.withdrawn_at is null and p.closes_at>statement_timestamp(),'The vote is over');
  update nhur_private.proposals set withdrawn_at=now() where id=p.id;
  perform nhur_private.announce_proposal(p.id);
end $$;
-- Counts a vote whose time is over and does what won when it was binding. Something may have changed since it opened,
-- such as a role with new permissions: then the team decides.
create function nhur_private.settle_proposal(key uuid)
returns void language plpgsql set search_path='' as $$
declare
  p nhur_private.proposals%rowtype;
  votes integer[];
  most integer;
  how text := 'decided';
  won integer;
  applied timestamptz;
begin
  select k.* into p from nhur_private.proposals k where k.id=key and k.closed_at is null and k.withdrawn_at is null
    and k.closes_at<=statement_timestamp() for update;
  if not found then return; end if;
  votes := nhur_private.tally_of(p);
  select max(v) into most from unnest(votes) v;
  if (select sum(v) from unnest(votes) v)<p.quorum then how := 'quorum';
  elsif (select count(*) from unnest(votes) v where v=most)>1 then how := 'tie';
  else won := array_position(votes,most)-1; end if;
  if p.binding and won=0 and nhur_private.applies_alone(p.space_id,p.change) then
    begin
      perform nhur_private.apply_change(p.space_id,p.change);
      applied := now();
    exception when sqlstate '22023' then applied := null;
    end;
  end if;
  update nhur_private.proposals set closed_at=now(),reason=how,winner=won,applied_at=applied where id=key;
  perform nhur_private.announce_proposal(key);
end $$;
create function nhur_private.op_proposal_close(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare p nhur_private.proposals%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','proposalId','at']);
  select k.* into p from nhur_private.proposals k where k.id=nhur_private.uuid_value(operation->'proposalId');
  perform nhur_private.require_allowed(found and nhur_private.is_member(account,p.space_id),'Not available');
  perform nhur_private.require_valid(p.closes_at<=statement_timestamp(),'It is still open');
  perform nhur_private.settle_proposal(p.id);
end $$;
create function nhur_private.op_proposal_apply(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare p nhur_private.proposals%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','proposalId','at']);
  select k.* into p from nhur_private.proposals k where k.id=nhur_private.uuid_value(operation->'proposalId') for update;
  perform nhur_private.require_allowed(found and p.winner=0 and p.applied_at is null and p.change->>'kind'<>'other'
    and nhur_private.has_permission(account,p.space_id,case p.change->>'kind' when 'rule' then 'manage_space'
      when 'channel' then 'manage_channels' else 'manage_roles' end),'Permission required');
  if p.change->>'kind'='role' then
    -- Rank and permissions of the role count as if it were given by hand.
    perform nhur_private.check_change(p.space_id,p.change);
    perform nhur_private.op_role_assign(account,jsonb_build_object('type','role_assign','spaceId',p.space_id,
      'roleId',p.change->'roleId','userId',p.change->'userId','on',true));
  else
    perform nhur_private.apply_change(p.space_id,p.change);
  end if;
  update nhur_private.proposals set applied_at=now() where id=p.id;
  perform nhur_private.announce_proposal(p.id);
end $$;

-- ── Ownership ───────────────────────────────────────────────────────────────
create function nhur_private.owns_space(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.spaces s where s.id=space_key and s.owner_id=account);
$$;
-- A member without active measures.
create function nhur_private.can_receive_space(person uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.is_member(person,space_key) and not nhur_private.owns_space(person,space_key)
    and not nhur_private.is_refused(person) and not nhur_private.is_restricted(person,space_key,array['mute','hide_profile']);
$$;
-- The previous owner stays in administration, unless the account is going away.
create function nhur_private.hand_over(space_key text, person uuid, stays boolean)
returns void language plpgsql set search_path='' as $$
declare previous uuid;
begin
  select s.owner_id into previous from nhur_private.spaces s where s.id=space_key for update;
  update nhur_private.spaces set owner_id=person where id=space_key;
  delete from nhur_private.space_staff where space_id=space_key and user_id in (person,previous);
  if stays then
    insert into nhur_private.space_staff(space_id,user_id,level) select space_key,m.user_id,'admin'
      from nhur_private.memberships m where m.space_id=space_key and m.user_id=previous;
  end if;
  -- They were the wishes of the previous owner.
  delete from nhur_private.space_heirs where space_id=space_key;
  delete from nhur_private.space_closures where space_id=space_key;
  delete from nhur_private.ownership_offers where space_id=space_key;
  perform nhur_private.refresh_space(space_key);
  perform nhur_private.refresh_account(person);
end $$;
create function nhur_private.op_ownership_offer(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  person uuid := nhur_private.uuid_value(operation->'userId');
begin
  perform nhur_private.require_fields(operation,array['type','id','spaceId','userId','at']);
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.owns_space(account,sid),'Only the owner hands over a Space');
  perform nhur_private.require_valid(nhur_private.can_receive_space(person,sid),'This person cannot receive it');
  delete from nhur_private.ownership_offers where space_id=sid and expires_at<=statement_timestamp();
  perform nhur_private.require_valid(not exists(select 1 from nhur_private.ownership_offers o where o.space_id=sid),'There is an offer already');
  insert into nhur_private.ownership_offers(id,space_id,from_id,to_id,expires_at)
    values(nhur_private.uuid_value(operation->'id'),sid,account,person,now()+interval '14 days');
  perform nhur_private.refresh_account(person);
end $$;
create function nhur_private.op_ownership_answer(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  accepted boolean := nhur_private.flag_value(operation->'accept');
  o nhur_private.ownership_offers%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','offerId','accept','at']);
  select k.* into o from nhur_private.ownership_offers k where k.id=nhur_private.uuid_value(operation->'offerId') for update;
  perform nhur_private.require_allowed(found and o.to_id=account and o.expires_at>statement_timestamp()
    and nhur_private.owns_space(o.from_id,o.space_id),'The offer is gone');
  if accepted then
    perform nhur_private.require_valid(nhur_private.can_receive_space(account,o.space_id)
      and (select count(*) from nhur_private.spaces s where s.owner_id=account)<20,'You cannot receive it now');
    perform nhur_private.hand_over(o.space_id,account,true);
  else
    delete from nhur_private.ownership_offers where id=o.id;
  end if;
  perform nhur_private.refresh_account(o.from_id);
end $$;
create function nhur_private.op_ownership_cancel(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare o nhur_private.ownership_offers%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','offerId']);
  select k.* into o from nhur_private.ownership_offers k where k.id=nhur_private.uuid_value(operation->'offerId') for update;
  if not found then return; end if;
  perform nhur_private.require_allowed(o.from_id=account,'Only who sent it');
  delete from nhur_private.ownership_offers where id=o.id;
  perform nhur_private.refresh_account(o.to_id);
end $$;
create function nhur_private.op_succession_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  sid text := nhur_private.key_value(operation->'spaceId');
  people uuid[];
  before uuid[];
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','heirIds','at']);
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.owns_space(account,sid),'Only the owner names heirs');
  select coalesce(array_agg(nhur_private.uuid_value(p) order by n),'{}') into people
    from jsonb_array_elements(nhur_private.list_value(operation->'heirIds',5)) with ordinality list(p,n);
  perform nhur_private.require_valid((select count(distinct p)=count(*) from unnest(people) p)
    and not exists(select 1 from unnest(people) p where not nhur_private.can_receive_space(p,sid)),'Someone there cannot receive it');
  select coalesce(array_agg(h.user_id),'{}') into before from nhur_private.space_heirs h where h.space_id=sid;
  delete from nhur_private.space_heirs where space_id=sid;
  insert into nhur_private.space_heirs(space_id,user_id,position) select sid,p,n from unnest(people) with ordinality list(p,n);
  perform nhur_private.refresh_account(p) from (select unnest(people||before) as p union select account) changed;
end $$;
create function nhur_private.op_succession_decline(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare sid text := nhur_private.key_value(operation->'spaceId');
begin
  perform nhur_private.require_fields(operation,array['type','spaceId']);
  delete from nhur_private.space_heirs where space_id=sid and user_id=account;
  perform nhur_private.refresh_account(s.owner_id) from nhur_private.spaces s where s.id=sid and s.owner_id is not null and found;
end $$;
create function nhur_private.op_space_close(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare sid text := nhur_private.key_value(operation->'spaceId');
begin
  perform nhur_private.require_fields(operation,array['type','spaceId','on','at']);
  perform nhur_private.require_allowed(nhur_private.owns_space(account,sid),'Only the owner closes a Space');
  if nhur_private.flag_value(operation->'on') then
    insert into nhur_private.space_closures(space_id) values(sid) on conflict do nothing;
  else
    delete from nhur_private.space_closures where space_id=sid;
  end if;
  perform nhur_private.refresh_space(sid);
end $$;
create function nhur_private.is_closing(space_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.space_closures c where c.space_id=space_key);
$$;
-- A Space that closes can be read until it is erased. Nobody writes in it nor joins it.
create or replace function nhur_private.can_write_space(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.is_member(account,space_key) and nhur_private.opens_space(account,space_key)
    and not nhur_private.is_restricted(account,space_key,array['mute']) and not nhur_private.is_closing(space_key);
$$;
create or replace function nhur_private.can_respond(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select space_key is null or not (nhur_private.is_restricted(account,space_key,array['ban','mute']) or nhur_private.is_closing(space_key));
$$;
create or replace function nhur_private.guard_membership() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.require_allowed(
    not nhur_private.is_restricted(new.user_id,new.space_id,array['ban']),'Access to this Space is suspended');
  perform nhur_private.require_allowed(not nhur_private.is_refused(new.user_id)
    and nhur_private.opens_space(new.user_id,new.space_id),'Not available for this account');
  perform nhur_private.require_allowed(not nhur_private.is_closing(new.space_id),'This Space is closing');
  return new;
end $$;
-- Every Space keeps someone who answers for it: an heir who is still there, or its closing date.
create or replace function public.nhur_delete_account(expected_account uuid, confirmed boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  claims jsonb := auth.jwt();
  session_claim text := claims->>'session_id';
  current_seconds numeric := extract(epoch from statement_timestamp());
  place text;
  heir uuid;
begin
  if account is null or expected_account is distinct from account then
    raise exception 'Account changed' using errcode = '42501';
  end if;
  if jsonb_typeof(claims->'amr') is distinct from 'array' or session_claim is null
    or session_claim !~* '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then
    raise exception 'Sign in again' using errcode = 'NH401';
  end if;
  if not exists (
    select 1 from jsonb_array_elements(claims->'amr') method
    where method->>'method' in ('password','oauth','otp','magiclink','totp','mfa/totp','webauthn')
      and case when jsonb_typeof(method->'timestamp') = 'number' then
        -- Auth and PostgreSQL can differ by a few seconds. Keep the five-minute expiry.
        (method->>'timestamp')::numeric between current_seconds - 300 and current_seconds + 30
      else false end
  ) then raise exception 'Sign in again' using errcode = 'NH401'; end if;

  -- Lock in the same order as Auth account deletion (user, then session).
  perform id from auth.users where id=account for update;
  if not found then return; end if;
  perform id from auth.sessions
    where id=session_claim::uuid and user_id=account
      and (not_after is null or not_after > statement_timestamp()) for update;
  if not found then raise exception 'Sign in again' using errcode = 'NH401'; end if;
  for place in select s.id from nhur_private.spaces s where s.owner_id=account and not nhur_private.is_closing(s.id) order by s.id loop
    heir := (select h.user_id from nhur_private.space_heirs h where h.space_id=place
      and nhur_private.can_receive_space(h.user_id,place) order by h.position limit 1);
    if heir is null then raise exception 'Decide first what happens to your Spaces' using errcode='NH412'; end if;
    if confirmed is true then perform nhur_private.hand_over(place,heir,false); end if;
  end loop;
  if confirmed is true then
    delete from auth.users where id=account;
  end if;
end $$;
-- Filters look at a message after every other check, and before anyone can read it.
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
  written jsonb;
begin
  if item->>'authorId' is distinct from account::text then raise exception 'Author mismatch' using errcode='42501'; end if;
  select c.space_id into sid from nhur_private.channels c where c.id=cid;
  if not found or (sid is not null and not exists(select 1 from nhur_private.memberships where user_id=account and space_id=sid))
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
    select array_agg(m.user_id) into mentioned from (
      select k.user_id from nhur_private.memberships k where k.space_id=sid
      union all select g.user_id from nhur_private.group_members g where g.channel_id=cid) m
      where m.user_id::text in (select jsonb_array_elements_text(item->'mentions'));
  end if;
  written := jsonb_build_object('id',(item->>'id')::uuid,'channel_id',cid,'author_id',account,
    'author_name',nhur_private.display_name(account,sid,cid),'body',content->'body','kind',content->'kind','mask',spoken,'reply_to',reply,
    'roll',content->'roll','mentions',to_jsonb(coalesce(mentioned,'{}')),'bubble',content->'bubble',
    'rating',nhur_private.authored_rating(account,item->'rating'),'created_at',date_trunc('milliseconds',now()));
  if sid is not null and nhur_private.withheld(account,sid,written,case when jsonb_typeof(item->'mentions')='array'
    then jsonb_array_length(item->'mentions') else 0 end) then return; end if;
  perform nhur_private.publish_message(written);
end $$;

-- ── What nobody asks for ────────────────────────────────────────────────────
create function nhur_private.do_chores()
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
end $$;
-- Every ten minutes at most, with the first copy that someone asks for. An installation with a scheduler can call
-- `do_chores` itself. A failure here must not leave anyone without their copy.
create function nhur_private.chores_if_due()
returns void language plpgsql set search_path='' as $$
begin
  perform 1 from nhur_private.chores c where c.done_at<statement_timestamp()-interval '10 minutes' for update skip locked;
  if not found then return; end if;
  update nhur_private.chores set done_at=now();
  perform nhur_private.do_chores();
exception when others then
  raise warning 'Chores failed: %', sqlerrm;
end $$;

-- ── Reading ─────────────────────────────────────────────────────────────────
-- Whole for who decides. The person affected does not learn who it was nor what the team keeps for itself.
create function nhur_private.measure_json(c nhur_private.measure_cases, whole boolean)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',c.id::text,'spaceId',c.space_id,'targetId',c.target_id::text,'targetName',c.target_name,
      'byOwner',c.by_owner,'kind',c.kind,'ruleId',c.rule_id,'ruleTitle',c.rule_title,'reason',c.reason,
      'at',nhur_private.iso_time(c.created_at),'expiresAt',nhur_private.iso_time(c.expires_at))
    || jsonb_strip_nulls(jsonb_build_object('original',c.original,
      'content',case when c.content_id is not null then jsonb_build_object('kind',c.content_kind,'id',c.content_id::text,'excerpt',c.excerpt) end,
      'lifted',case when c.lifted_at is not null then jsonb_build_object('at',nhur_private.iso_time(c.lifted_at),'reason',c.lifted_reason) end,
      'appeal',case when c.appealed_at is not null then jsonb_build_object('text',c.appeal_text,'at',nhur_private.iso_time(c.appealed_at),
        'decision',case when c.decided_at is not null then jsonb_build_object('outcome',c.outcome,'reply',c.reply,
          'at',nhur_private.iso_time(c.decided_at),'alone',case when c.decided_alone then true end,
          'deciderId',case when whole then c.decider_id::text end) end) end,
      'actorId',case when whole then case when c.by_filter then 'nhur:filters' else coalesce(c.actor_id::text,'') end end,
      'reportId',case when whole then c.report_id::text end))
    || case when whole and c.had is not null then jsonb_build_object('before',c.had-'channelIds') else '{}' end;
$$;
-- Line for the members. It names nobody and gives the day, not the hour.
create function nhur_private.log_json(c nhur_private.measure_cases)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',c.id::text,'spaceId',c.space_id,'kind',first.kind,'ruleTitle',c.rule_title,
    'day',to_char(c.created_at at time zone 'UTC','YYYY-MM-DD'),
    'days',case when first.kind not in ('mute','ban') then 0 when first.until is null then null
      else greatest(1,round(extract(epoch from first.until-c.created_at)/86400)::integer) end,
    'outcome',case when c.lifted_at is not null then 'lifted' when c.original is not null then 'reduced' else 'standing' end)
  from (select coalesce(c.original->>'kind',c.kind) as kind,
    case when c.original is null then c.expires_at else (c.original->>'expiresAt')::timestamptz end as until) first;
$$;
create function nhur_private.held_json(h nhur_private.held_messages, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',h.id::text,'spaceId',h.space_id,'action',h.action,'at',nhur_private.iso_time(h.held_at),
    -- Its author learns that it waits, not what set it off.
    'reasons',case when h.author_id=account then '[]'::jsonb else h.reasons end,
    'message',nhur_private.message_json(jsonb_populate_record(null::nhur_private.messages,h.message),account));
$$;
create function nhur_private.governance_json(account uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  joined text[];
  -- Where this account is part of the team.
  desk text[];
  is_judge boolean := nhur_private.is_operator(account);
begin
  select coalesce(array_agg(m.space_id),'{}') into joined from nhur_private.memberships m
    where m.user_id=account and nhur_private.is_member(account,m.space_id) and nhur_private.opens_space(account,m.space_id);
  select coalesce(array_agg(s),'{}') into desk from unnest(joined) s where nhur_private.is_steward(account,s);
  return jsonb_build_object(
    -- Whoever is about to join reads and accepts them too. The earlier versions are for the members.
    'charters',coalesce((select jsonb_agg(jsonb_build_object('id',c.space_id,'spaceId',c.space_id,'version',c.version,'rules',c.rules,
        'note',c.note,'at',nhur_private.iso_time(c.saved_at),'previous',case when c.space_id=any(joined) then c.previous else '[]' end))
      from nhur_private.charters c where nhur_private.can_read_space(c.space_id,account)),'[]'),
    'charterAcceptances',coalesce((select jsonb_agg(jsonb_build_object('id',a.space_id||':'||a.user_id::text,'spaceId',a.space_id,
        'userId',a.user_id::text,'version',a.version,'at',nhur_private.iso_time(a.accepted_at)))
      from nhur_private.charter_acceptances a where a.user_id=account),'[]'),
    'spaceGovernance',coalesce((select jsonb_agg(jsonb_build_object('id',g.space_id,'spaceId',g.space_id,'log',g.log,'votes',
        jsonb_build_object('on',g.votes_on,'binding',g.binding,'roleIds',to_jsonb(g.role_ids),'level',g.level)))
      from nhur_private.space_governance g where g.space_id=any(joined)),'[]'),
    'measureCases',coalesce((select jsonb_agg(nhur_private.measure_json(c,c.target_id<>account) order by c.created_at) from (
      select k.* from nhur_private.measure_cases k where k.target_id=account or k.space_id=any(desk)
        or (is_judge and nhur_private.can_decide_appeal(account,k)) order by k.created_at desc,k.id limit 500) c),'[]'),
    'measureLog',coalesce((select jsonb_agg(nhur_private.log_json(c) order by c.created_at) from (
      select k.* from nhur_private.measure_cases k where k.space_id=any(joined) and not k.space_id=any(desk) and k.target_id<>account
        and not k.by_filter and (nhur_private.governance_of(k.space_id)).log='members' order by k.created_at desc,k.id limit 300) c),'[]'),
    'entryReports',coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id',r.id::text,'spaceId',r.space_id,'entryId',r.entry_id::text,
        'reason',r.reason,'category',r.category,'createdAt',nhur_private.iso_time(r.created_at))) order by r.created_at) from (
      select k.*,e.space_id from nhur_private.reports k join nhur_private.entries e on e.id=k.entry_id
        where k.status='open' and e.space_id=any(desk) and e.author_id<>account
          and nhur_private.can_moderate_entry(account,e,'hide_entries') order by k.created_at limit 200) r),'[]'),
    'deskClaims',coalesce((select jsonb_agg(jsonb_build_object('id',d.space_id||':'||d.item,'spaceId',d.space_id,'item',d.item,
        'userId',d.user_id::text,'at',nhur_private.iso_time(d.claimed_at)))
      from nhur_private.desk_claims d where (d.space_id=any(desk) or d.user_id=account)
        and d.claimed_at>statement_timestamp()-interval '30 minutes'),'[]'),
    'memberNotes',coalesce((select jsonb_agg(jsonb_build_object('id',n.id::text,'spaceId',n.space_id,'userId',n.user_id::text,
        'authorId',coalesce(n.author_id::text,''),'body',n.body,'at',nhur_private.iso_time(n.saved_at)) order by n.saved_at) from (
      select k.* from nhur_private.member_notes k where k.space_id=any(desk) and nhur_private.can_read_file(account,k.space_id,k.user_id)
        order by k.saved_at desc,k.id limit 500) n),'[]'),
    'spaceFilters',coalesce((select jsonb_agg(jsonb_build_object('id',f.space_id,'spaceId',f.space_id,'filters',f.filters))
      from nhur_private.space_filters f where f.space_id=any(desk)),'[]'),
    'heldMessages',coalesce((select jsonb_agg(nhur_private.held_json(h,account) order by h.held_at) from (
      select k.* from nhur_private.held_messages k where (k.author_id=account and k.action<>'flag')
        or (k.space_id=any(desk) and nhur_private.can_review_held(account,k)) order by k.held_at desc,k.id limit 200) h),'[]'),
    'proposals',coalesce((select jsonb_agg(nhur_private.proposal_json(p) order by p.created_at) from (
      select k.* from nhur_private.proposals k where k.space_id=any(joined)
        order by (k.closed_at is null) desc,k.created_at desc,k.id limit 200) p),'[]'),
    'proposalBallots',coalesce((select jsonb_agg(jsonb_build_object('id',b.proposal_id::text||':'||b.user_id::text,
        'proposalId',b.proposal_id::text,'userId',b.user_id::text,'option',b.choice,'at',nhur_private.iso_time(b.voted_at)))
      from nhur_private.proposal_ballots b join nhur_private.proposals p on p.id=b.proposal_id
      where b.user_id=account and p.space_id=any(joined)),'[]'),
    'ownershipOffers',coalesce((select jsonb_agg(jsonb_build_object('id',o.id::text,'spaceId',o.space_id,'fromId',o.from_id::text,
        'toId',o.to_id::text,'at',nhur_private.iso_time(o.offered_at),'expiresAt',nhur_private.iso_time(o.expires_at)))
      from nhur_private.ownership_offers o where account in (o.from_id,o.to_id) and o.expires_at>statement_timestamp()),'[]'),
    'successions',coalesce((select jsonb_agg(s.item) from (
      select jsonb_build_object('id',h.space_id,'spaceId',h.space_id,'heirIds',jsonb_agg(h.user_id::text order by h.position),
        'at',nhur_private.iso_time(max(h.named_at))) as item from nhur_private.space_heirs h group by h.space_id
        having nhur_private.owns_space(account,h.space_id) or bool_or(h.user_id=account)) s),'[]'),
    'closures',coalesce((select jsonb_agg(jsonb_build_object('id',c.space_id,'spaceId',c.space_id,'at',nhur_private.iso_time(c.closed_at),
        'erasesAt',nhur_private.iso_time(c.erases_at))) from nhur_private.space_closures c where c.space_id=any(joined)),'[]'),
    'installationOperators',case when is_judge then jsonb_build_array(jsonb_build_object('id',account::text)) else '[]' end);
end $$;
create or replace function nhur_private.all_features(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select nhur_private.community_features() || jsonb_build_object('entryFolders',nhur_private.folders_json(account),
    'careReports',nhur_private.care_reports_json(account),'conversations',nhur_private.groups_json(account))
    || nhur_private.governance_json(account);
$$;
create or replace function public.nhur_snapshot()
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  result jsonb;
  own jsonb := nhur_private.age_json(auth.uid());
begin
  perform nhur_private.chores_if_due();
  result := nhur_private.community_snapshot();
  if own is not null then result := result || jsonb_build_object('age',own); end if;
  if own ? 'refused' then
    result := result || '{"spaces":[],"channels":[],"entries":[],"messages":[],"directContacts":[]}';
  end if;
  return result;
end $$;

insert into nhur_private.operation_kinds(kind,per_minute) values
  ('charter_save',10),('charter_accept',20),('measure_apply',30),('measure_lift',20),('appeal_send',5),('appeal_decide',20),
  ('desk_claim',60),('entry_report_dismiss',40),('entry_review',40),('held_review',60),('note_save',20),('note_remove',20),
  ('filters_save',10),('governance_save',10),('proposal_open',5),('proposal_vote',30),('proposal_withdraw',10),
  ('proposal_close',20),('proposal_apply',10),('ownership_offer',5),('ownership_answer',10),('ownership_cancel',10),
  ('succession_save',10),('succession_decline',10),('space_close',5);
revoke all on all functions in schema nhur_private from public, anon, authenticated;
commit;
