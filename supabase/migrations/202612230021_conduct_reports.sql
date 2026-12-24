-- Reports about messages and people. Whoever moderates sees them, never who sent them.
begin;

create table nhur_private.conduct_reports (
  id uuid primary key,
  reporter_id uuid references auth.users(id) on delete set null,
  target_id uuid not null references auth.users(id) on delete cascade,
  -- Null for directs and Global, which only the operators review.
  space_id text references nhur_private.spaces(id) on delete cascade,
  message_id uuid references nhur_private.messages(id) on delete set null,
  direct_id uuid references nhur_private.direct_messages(id) on delete set null,
  -- Text of the message when it was reported. Deleting the message does not erase it; closing the report does.
  excerpt text,
  reason text not null check(length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default now(),
  outcome text check(outcome in ('acted','dismissed')),
  note text not null default '',
  resolved_by uuid references auth.users(id) on delete set null,
  resolved_at timestamptz,
  check((outcome is null)=(resolved_at is null)),
  check(outcome is null or excerpt is null)
);
create unique index conduct_reports_once on nhur_private.conduct_reports
  (reporter_id,target_id,space_id,message_id,direct_id) nulls not distinct
  where resolved_at is null and reporter_id is not null;
create index conduct_reports_space on nhur_private.conduct_reports(space_id,created_at desc);
create index conduct_reports_target on nhur_private.conduct_reports(target_id);
create index conduct_reports_message on nhur_private.conduct_reports(message_id);
create index conduct_reports_direct on nhur_private.conduct_reports(direct_id);
create index conduct_reports_resolver on nhur_private.conduct_reports(resolved_by);
alter table nhur_private.conduct_reports enable row level security;
revoke all on nhur_private.conduct_reports from public, anon, authenticated;

create function nhur_private.handles_reports(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.has_permission(account,space_key,'delete_messages')
    or nhur_private.has_permission(account,space_key,'ban_members');
$$;
-- Nobody decides about themselves or about someone of their rank. What concerns an owner goes to the operators.
create function nhur_private.can_resolve_report(account uuid, r nhur_private.conduct_reports)
returns boolean language sql stable set search_path='' as $$
  select r.target_id<>account and (
    (r.space_id is not null and nhur_private.handles_reports(account,r.space_id)
      and nhur_private.outranks(account,r.target_id,r.space_id))
    or (exists(select 1 from nhur_private.report_operators o where o.user_id=account)
      and (r.space_id is null or exists(select 1 from nhur_private.spaces s where s.id=r.space_id and s.owner_id=r.target_id))));
$$;
create function nhur_private.report_json(r nhur_private.conduct_reports)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',r.id::text,'spaceId',r.space_id,'userId',r.target_id::text,'reason',r.reason,
      'createdAt',nhur_private.iso_time(r.created_at),
      'userName',coalesce(nhur_private.display_name(r.target_id,r.space_id,null),'Miembro'))
    || jsonb_strip_nulls(jsonb_build_object('messageId',coalesce(r.message_id::text,'dmmsg:'||r.direct_id::text),
      'channelId',(select m.channel_id from nhur_private.messages m where m.id=r.message_id),'excerpt',r.excerpt,
      'resolution',case when r.resolved_at is not null then jsonb_build_object('outcome',r.outcome,'note',r.note,
        'actorId',coalesce(r.resolved_by::text,''),'at',nhur_private.iso_time(r.resolved_at)) end));
$$;
create function nhur_private.reports_json(account uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(nhur_private.report_json(r) order by r.created_at,r.id),'[]') from (
    select c.* from nhur_private.conduct_reports c where nhur_private.can_resolve_report(account,c)
    order by (c.resolved_at is null) desc,c.created_at desc,c.id limit 200) r;
$$;
create function nhur_private.announce_report(space_key text)
returns void language sql set search_path='' as $$
  select nhur_private.refresh_account(p.person) from (
    select s.owner_id as person from nhur_private.spaces s where s.id=space_key
    union select t.user_id from nhur_private.space_staff t where t.space_id=space_key
    union select m.user_id from nhur_private.space_role_members m where m.space_id=space_key
    union select o.user_id from nhur_private.report_operators o where space_key is null) p
  where space_key is null or nhur_private.handles_reports(p.person,space_key);
$$;

create function nhur_private.op_message_report(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  why text := nhur_private.catalog_text(operation->'reason',1,500);
  key uuid;
  target uuid;
  sid text;
  written text;
  direct boolean := coalesce(operation->>'messageId' like 'dmmsg:%',false);
begin
  perform nhur_private.require_fields(operation,array['type','id','messageId','reason','at']);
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
  insert into nhur_private.conduct_reports(id,reporter_id,target_id,space_id,message_id,direct_id,excerpt,reason)
    values(nhur_private.uuid_value(operation->'id'),account,target,sid,case when not direct then key end,
      case when direct then key end,
      case when written like '[nhur:%' then nhur_private.message_preview(written,false) else left(written,500) end,why)
    on conflict do nothing;
  if found then perform nhur_private.announce_report(sid); end if;
end $$;

create function nhur_private.op_member_report(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target uuid := nhur_private.uuid_value(operation->'userId');
  why text := nhur_private.catalog_text(operation->'reason',1,500);
  sid text;
begin
  perform nhur_private.require_fields(operation,array['type','id','userId','spaceId','reason','at']);
  perform nhur_private.require_valid(target<>account,'Own account');
  if operation->>'spaceId' is not null then
    sid := nhur_private.key_value(operation->'spaceId');
    perform nhur_private.require_allowed(nhur_private.can_read_space(sid,account) and (
      exists(select 1 from nhur_private.memberships m where m.space_id=sid and m.user_id=target)
      or exists(select 1 from nhur_private.space_profiles l where l.space_id=sid and l.user_id=target)),'Profile unavailable');
  else
    perform nhur_private.require_allowed(exists(select 1 from nhur_private.profiles p where p.user_id=target),'Profile unavailable');
  end if;
  insert into nhur_private.conduct_reports(id,reporter_id,target_id,space_id,reason)
    values(nhur_private.uuid_value(operation->'id'),account,target,sid,why) on conflict do nothing;
  if found then perform nhur_private.announce_report(sid); end if;
end $$;

create function nhur_private.op_report_resolve(account uuid, operation jsonb)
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
  if found then perform nhur_private.announce_report(target.space_id); end if;
end $$;

insert into nhur_private.operation_kinds(kind,per_minute) values
  ('message_report',6),('member_report',6),('report_resolve',40);
revoke all on all functions in schema nhur_private from public, anon, authenticated;
commit;
