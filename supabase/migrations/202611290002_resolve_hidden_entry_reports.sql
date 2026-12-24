begin;

create index reports_open_by_entry on nhur_private.reports(entry_id) where status = 'open';

create or replace function nhur_private.check_new_report() returns trigger
language plpgsql set search_path = '' as $$
begin
  -- Submission and moderation serialize on the Entry before checking state.
  perform id from nhur_private.entries where id = new.entry_id for no key update;
  if not found or not exists (
    select 1 from nhur_private.visible_entries e where e.id = new.entry_id
      and (e.space_id is null or nhur_private.can_read_space(e.space_id, new.reporter_id))
      and not exists (
        select 1 from nhur_private.blocks b
        where (b.owner_id = e.author_id and b.blocked_id = new.reporter_id)
          or (b.owner_id = new.reporter_id and b.blocked_id = e.author_id)
      )
  ) then raise exception 'Entry not accessible' using errcode = '42501'; end if;
  if exists(select 1 from nhur_private.reports r where r.reporter_id = new.reporter_id
     and r.entry_id = new.entry_id and r.status = 'open') then
    raise exception 'Report already pending' using errcode = '22023';
  end if;
  return new;
end $$;

create or replace function public.nhur_review_report(report_key uuid, decision text, review_note text) returns void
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
  select e.id into target_entry from nhur_private.reports r join nhur_private.entries e on e.id = r.entry_id
    where r.id = report_key and (
      exists(select 1 from nhur_private.report_operators where user_id = account)
      or e.space_id in (select nhur_private.owned_review_spaces(account))
    ) for no key update of e;
  if not found then raise exception 'Report unavailable' using errcode = '42501'; end if;

  select r.status into report_status from nhur_private.reports r join nhur_private.entries e on e.id = r.entry_id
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
  if decision = 'hide' then
    update nhur_private.reports set status = 'resolved' where entry_id = target_entry and status = 'open';
  else
    update nhur_private.reports set status = 'resolved' where id = report_key;
  end if;
end $$;

update nhur_private.reports r set status = 'resolved'
where r.status = 'open' and exists (
  select 1 from nhur_private.hidden_entries h where h.entry_id = r.entry_id
);

commit;
