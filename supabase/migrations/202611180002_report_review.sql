-- Operators are appointed by a trusted database administrator. Entorno owners
-- can review their own space only while their membership is active.
begin;

create table nhur_private.report_operators (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table nhur_private.hidden_entries (
  entry_id uuid primary key references nhur_private.entries(id) on delete cascade
);

-- Retain a decision when its reporter withdraws their account. Avoid keeping
-- their identity or duplicating the Entry body in the review history.
create table nhur_private.report_decisions (
  decision_id bigint generated always as identity primary key,
  report_id uuid unique references nhur_private.reports(id) on delete set null,
  entry_id uuid references nhur_private.entries(id) on delete set null,
  actor_id uuid references auth.users(id) on delete set null,
  outcome text not null check (outcome in ('dismiss', 'hide')),
  note text not null check (length(btrim(note)) between 1 and 500),
  decided_at timestamptz not null default now()
);

alter table nhur_private.report_operators enable row level security;
alter table nhur_private.hidden_entries enable row level security;
alter table nhur_private.report_decisions enable row level security;
revoke all on nhur_private.report_operators, nhur_private.hidden_entries,
  nhur_private.report_decisions from public, anon, authenticated;

create index reports_open_order on nhur_private.reports(created_at, id) where status = 'open';
create index report_decisions_order on nhur_private.report_decisions(decided_at desc, decision_id desc);

create or replace view nhur_private.visible_entries as
  select e.* from nhur_private.entries e
  where not exists (select 1 from nhur_private.hidden_entries h where h.entry_id = e.id);
revoke all on nhur_private.visible_entries from public, anon, authenticated;

-- Check the current visibility again on submission. An account may have
-- composed a report while offline, before its cached Entry was hidden.
create index reports_open_by_reporter on nhur_private.reports(reporter_id, entry_id) where status = 'open';
create function nhur_private.check_new_report() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from nhur_private.visible_entries e where e.id = new.entry_id
      and (e.space_id is null or nhur_private.can_read_space(e.space_id, new.reporter_id))
      and not exists (
        select 1 from nhur_private.blocks b
        where (b.owner_id = e.author_id and b.blocked_id = new.reporter_id)
          or (b.owner_id = new.reporter_id and b.blocked_id = e.author_id)
      )
  ) then raise exception 'Entry not accessible' using errcode = '42501'; end if;
  -- Preserve historical duplicates while serializing future submissions for
  -- this pair. A transport retry with the same operation ID uses its receipt.
  perform pg_advisory_xact_lock(hashtextextended(new.reporter_id::text || new.entry_id::text, 1));
  if exists(select 1 from nhur_private.reports r where r.reporter_id = new.reporter_id
     and r.entry_id = new.entry_id and r.status = 'open') then
    raise exception 'Report already pending' using errcode = '22023';
  end if;
  return new;
end $$;
revoke all on function nhur_private.check_new_report() from public, anon, authenticated;
create trigger check_new_report before insert on nhur_private.reports
  for each row execute function nhur_private.check_new_report();

create function nhur_private.owned_review_spaces(account uuid) returns setof text
language sql stable set search_path = '' as $$
  select s.id from nhur_private.spaces s join nhur_private.memberships m
    on m.space_id = s.id and m.user_id = s.owner_id
  where s.owner_id = account;
$$;
revoke all on function nhur_private.owned_review_spaces(uuid) from public, anon, authenticated;

create function public.nhur_report_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  is_operator boolean;
  result jsonb;
begin
  if account is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  select exists(select 1 from nhur_private.report_operators where user_id = account) into is_operator;
  if not is_operator and not exists(select 1 from nhur_private.owned_review_spaces(account)) then
    return null;
  end if;
  select jsonb_build_object(
    'open', coalesce((
      select jsonb_agg(to_jsonb(q) order by q."createdAt", q.id) from (
        select r.id, r.reason, r.created_at as "createdAt", e.title, e.body,
          e.author_name as "authorName", s.name as "spaceName",
          exists(select 1 from nhur_private.hidden_entries h where h.entry_id = e.id) as hidden
        from nhur_private.reports r join nhur_private.entries e on e.id = r.entry_id
        left join nhur_private.spaces s on s.id = e.space_id
        where r.status = 'open'
          and (is_operator or e.space_id in (select nhur_private.owned_review_spaces(account)))
        order by r.created_at, r.id limit 20
      ) q
    ), '[]'::jsonb),
    'history', coalesce((
      select jsonb_agg(to_jsonb(q) order by q."decidedAt" desc, q.id::bigint desc) from (
        select d.decision_id::text as id, d.outcome, d.note, d.decided_at as "decidedAt", e.title
        from nhur_private.report_decisions d left join nhur_private.entries e on e.id = d.entry_id
        where is_operator or e.space_id in (select nhur_private.owned_review_spaces(account))
        order by d.decided_at desc, d.decision_id desc limit 10
      ) q
    ), '[]'::jsonb)
  ) into result;
  return result;
end $$;

create function public.nhur_review_report(report_key uuid, decision text, review_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  account uuid := auth.uid();
  target_entry uuid;
  report_status text;
  clean_note text := btrim(review_note);
begin
  if account is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if decision is null or decision not in ('dismiss', 'hide') or clean_note is null
    or length(clean_note) not between 1 and 500 then
    raise exception 'Invalid review decision' using errcode = '22023';
  end if;
  select r.entry_id, r.status into target_entry, report_status
    from nhur_private.reports r join nhur_private.entries e on e.id = r.entry_id
    where r.id = report_key and (
      exists(select 1 from nhur_private.report_operators where user_id = account)
      or e.space_id in (select nhur_private.owned_review_spaces(account))
    ) for update of r;
  if not found then raise exception 'Report unavailable' using errcode = '42501'; end if;
  if report_status <> 'open' then
    if exists(select 1 from nhur_private.report_decisions d where d.report_id = report_key
      and d.actor_id = account and d.outcome = decision and d.note = clean_note) then return; end if;
    raise exception 'Report already closed' using errcode = '55000';
  end if;
  if decision = 'hide' then
    insert into nhur_private.hidden_entries(entry_id) values (target_entry) on conflict do nothing;
  end if;
  insert into nhur_private.report_decisions(report_id, entry_id, actor_id, outcome, note)
    values (report_key, target_entry, account, decision, clean_note);
  update nhur_private.reports set status = 'resolved' where id = report_key;
end $$;

revoke all on function public.nhur_report_queue(), public.nhur_review_report(uuid,text,text) from public, anon;
grant execute on function public.nhur_report_queue(), public.nhur_review_report(uuid,text,text) to authenticated;
commit;
