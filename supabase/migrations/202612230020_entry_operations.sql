-- Editing, removing and hiding a published Entry, and deciding about the reports it receives.
begin;

-- A lasting decision takes the place of a temporary one, also from the report queue.
create function nhur_private.replace_temporary_hide() returns trigger
language plpgsql set search_path='' as $$
begin
  delete from nhur_private.hidden_entries where entry_id=new.entry_id and expires_at is not null;
  return new;
end $$;
create trigger replace_temporary_hide before insert on nhur_private.hidden_entries
  for each row execute function nhur_private.replace_temporary_hide();

create function nhur_private.can_edit_entry(account uuid, e nhur_private.entries)
returns boolean language sql stable set search_path='' as $$
  select coalesce(nhur_private.can_read_entry(account,e.id) and case when e.author_id=account
    then nhur_private.can_respond(account,e.space_id)
    else exists(select 1 from nhur_private.entry_collaborators c
        where c.entry_id=e.id and c.user_id=account and c.role='editor')
      and (e.space_id is null or nhur_private.can_write_space(account,e.space_id)) end,false);
$$;
-- What a vote answers. Null when the body has no such question.
create function nhur_private.poll_terms(body text, block_key text)
returns jsonb language sql immutable set search_path='' as $$
  select jsonb_build_object('question',p->'question','options',p->'options','answers',p->'answers','multiple',p->'multiple')
  from jsonb_path_query_first(nhur_private.document_blocks(body),'$.**?(@.id==$key && @.type=="poll").props',
    jsonb_build_object('key',block_key)) p where p is not null;
$$;

create function nhur_private.op_entry_edit(account uuid, operation jsonb)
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
    'audience','channelId','collaborators']);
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
    channel_id=cid,audience=reach,revision=e.revision+1,edited_at=now(),
    -- Otherwise an approved Entry could become anything afterwards.
    review_status=case when nhur_private.entry_waits(account,e.space_id) then 'pending' else e.review_status end
  where e.id=target.id;
  perform nhur_private.refresh_account(person) from (
    select target.author_id as person union select c.user_id from nhur_private.entry_collaborators c where c.entry_id=target.id) p
    where person<>account;
end $$;

-- Hides the Entry and closes its open reports, like the report queue does.
create function nhur_private.hide_entry(target nhur_private.entries, actor uuid, measure text, why text, until timestamptz)
returns void language plpgsql set search_path='' as $$
begin
  delete from nhur_private.hidden_entries where entry_id=target.id;
  insert into nhur_private.hidden_entries(entry_id,kind,reason,actor_id,expires_at)
    values(target.id,measure,nhur_private.catalog_text(to_jsonb(why),1,500),actor,until);
  update nhur_private.reports set status='resolved' where entry_id=target.id and status='open';
  if found then
    insert into nhur_private.report_decisions(entry_id,actor_id,outcome,note) values(target.id,actor,'hide',why);
  end if;
end $$;
create function nhur_private.can_moderate_entry(account uuid, e nhur_private.entries, permission text)
returns boolean language sql stable set search_path='' as $$
  select coalesce(nhur_private.has_permission(account,e.space_id,permission)
    and (e.author_id=account or nhur_private.outranks(account,e.author_id,e.space_id)),false);
$$;

create function nhur_private.op_entry_remove(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare target nhur_private.entries%rowtype;
begin
  perform nhur_private.require_fields(operation,array['type','entryId','reason','at']);
  select e.* into target from nhur_private.entries e where e.id=nhur_private.uuid_value(operation->'entryId') for update;
  if not found then return; end if;
  if target.author_id=account then
    delete from nhur_private.entries where id=target.id;
    if target.space_id is not null then
      perform nhur_private.broadcast_feature('space:'||target.space_id,'{}',
        jsonb_build_object('entries',jsonb_build_array(target.id::text)));
    end if;
    return;
  end if;
  perform nhur_private.require_allowed(nhur_private.can_moderate_entry(account,target,'delete_entries'),'Permission required');
  -- The team withdraws it: nobody else reads it, and its author finds out why.
  perform nhur_private.hide_entry(target,account,'delete',operation->>'reason',null);
  perform nhur_private.refresh_account(target.author_id);
  perform nhur_private.refresh_space(target.space_id);
end $$;

create function nhur_private.op_entry_moderate(account uuid, operation jsonb)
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
      select 1 from nhur_private.hidden_entries h where h.entry_id=target.id and h.kind='delete')),'Permission required');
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

-- ── Reports ─────────────────────────────────────────────────────────────────
-- Whoever hides Entries decides about people of a lower rank, and nobody about their own. What concerns an
-- owner goes to the operators, like the reports about people.
create function nhur_private.can_review_reports(account uuid, e nhur_private.entries)
returns boolean language sql stable set search_path='' as $$
  select e.author_id is distinct from account and (
    exists(select 1 from nhur_private.report_operators o where o.user_id=account)
    or nhur_private.can_moderate_entry(account,e,'hide_entries'));
$$;
drop function public.nhur_report_queue();
-- Of one Space, or of everything the account decides about. Null for who decides about nothing.
create function public.nhur_report_queue(space_key text default null)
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
      select r.id,r.reason,r.created_at as "createdAt",e.title,e.body,e.author_name as "authorName",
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

create or replace function public.nhur_review_report(report_key uuid, decision text, review_note text)
returns void language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  target nhur_private.entries%rowtype;
  report_status text;
  clean_note text := btrim(review_note);
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if decision is null or decision not in ('dismiss','hide') or clean_note is null or length(clean_note) not between 1 and 500
  then raise exception 'Invalid review decision' using errcode='22023'; end if;
  -- Reporting and deciding take turns on the Entry.
  select e.* into target from nhur_private.reports r join nhur_private.entries e on e.id=r.entry_id
    where r.id=report_key and nhur_private.can_review_reports(account,e) for no key update of e;
  select r.status into report_status from nhur_private.reports r where r.id=report_key and r.entry_id=target.id for update;
  perform nhur_private.require_allowed(report_status is not null,'Report unavailable');
  if report_status<>'open' then
    if exists(select 1 from nhur_private.report_decisions d where d.report_id=report_key
      and d.actor_id=account and d.outcome=decision and d.note=clean_note) then return; end if;
    raise exception 'Report already closed' using errcode='55000';
  end if;
  insert into nhur_private.report_decisions(report_id,entry_id,actor_id,outcome,note)
    values(report_key,target.id,account,decision,clean_note);
  if decision='dismiss' then
    update nhur_private.reports set status='resolved' where id=report_key;
    return;
  end if;
  -- Its author reads the reason, and the other reports about it are settled too.
  insert into nhur_private.hidden_entries(entry_id,reason,actor_id) values(target.id,clean_note,account) on conflict do nothing;
  update nhur_private.reports set status='resolved' where entry_id=target.id and status='open';
  perform nhur_private.refresh_account(target.author_id);
  if target.space_id is not null then perform nhur_private.refresh_space(target.space_id); end if;
end $$;
drop function nhur_private.owned_review_spaces(uuid);
revoke all on function public.nhur_report_queue(text) from public, anon;
grant execute on function public.nhur_report_queue(text) to authenticated;

insert into nhur_private.operation_kinds(kind,per_minute) values
  ('entry_edit',20),('entry_remove',20),('entry_moderate',40);
revoke all on all functions in schema nhur_private from public, anon, authenticated;
commit;
