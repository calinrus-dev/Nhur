-- Entries with format and audience, likes, comments, votes and the wiki.
begin;

create or replace function nhur_private.entry_json(e nhur_private.entries, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',e.id::text,'spaceId',e.space_id,'channelId',e.channel_id,'authorId',e.author_id::text,
      'authorName',e.author_name,'title',e.title,'body',e.body,'art',e.art,'createdAt',nhur_private.iso_time(e.created_at),
      'likeCount',(select count(*) from nhur_private.entry_likes l where l.entry_id=e.id),
      'commentCount',(select count(*) from nhur_private.comments c where c.entry_id=e.id and c.deleted_at is null))
    || jsonb_strip_nulls(jsonb_build_object('format',e.format,'cover',e.cover,'category',e.category,
      'coverStyle',e.cover_style,'tags',nullif(e.tags,'[]'),'audience',e.audience,'revision',nullif(e.revision,1),
      'editedAt',nhur_private.iso_time(e.edited_at),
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

create function nhur_private.entry_waits(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.spaces s where s.id=space_key
    and coalesce((s.presentation->>'requireReview')::boolean,false)
    and not nhur_private.has_permission(account,s.id,'review_entries'));
$$;
-- Whether the account may publish in that place for those readers.
create function nhur_private.check_entry_place(account uuid, sid text, cid text, reach text)
returns void language plpgsql stable set search_path='' as $$
begin
  if sid is not null then
    perform nhur_private.require_allowed(nhur_private.is_member(account,sid),'Membership required');
    perform nhur_private.require_allowed(nhur_private.can_write_space(account,sid),'Writing is suspended in this Space');
  end if;
  if cid is not null then
    perform nhur_private.require_valid(
      exists(select 1 from nhur_private.channels c where c.id=cid and c.space_id=sid),'Invalid channel');
    perform nhur_private.require_allowed(nhur_private.can_write_channel(account,cid),'Channel is read only for this account');
  end if;
  perform nhur_private.require_valid(case reach when 'space' then sid is not null when 'channel' then cid is not null
    else true end,'Audience without a place');
  if reach='global' and sid is not null then
    perform nhur_private.require_allowed(nhur_private.has_permission(account,sid,'publish_global') and
      exists(select 1 from nhur_private.spaces s where s.id=sid and s.visibility='public'),'Permission required');
  end if;
end $$;
create function nhur_private.entry_format(value jsonb)
returns text language sql immutable set search_path='' as $$
  select nhur_private.option_value(value,array['blog','question','poll','quiz','gallery','link']);
$$;
create function nhur_private.save_collaborators(entry_key uuid, author uuid, sid text, people jsonb)
returns void language plpgsql set search_path='' as $$
declare person jsonb;
begin
  for person in select * from jsonb_array_elements(nhur_private.list_value(people,12)) loop
    perform nhur_private.require_fields(person,array['userId','name','role']);
    perform nhur_private.uuid_value(person->'userId');
    perform nhur_private.option_value(person->'role',array['editor','reviewer']);
  end loop;
  delete from nhur_private.entry_collaborators where entry_id=entry_key;
  -- Someone who left meanwhile should not cost the author what they wrote.
  insert into nhur_private.entry_collaborators(entry_id,user_id,role)
    select entry_key,(p->>'userId')::uuid,p->>'role' from jsonb_array_elements(people) p
    where (p->>'userId')::uuid<>author and not nhur_private.blocked_between(author,(p->>'userId')::uuid)
      and case when sid is not null then nhur_private.is_member((p->>'userId')::uuid,sid)
        else nhur_private.can_read_wall(author,(p->>'userId')::uuid,null) end
    on conflict do nothing;
end $$;

create function nhur_private.op_entry(account uuid, operation jsonb)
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
      category,tags,audience,review_status)
    values((item->>'id')::uuid,account,nhur_private.display_name(account,sid,cid),sid,cid,
      nhur_private.text_value(item->'title',1,120),nhur_private.entry_body(item->'body'),item->>'art',
      case when item->>'format' is not null then nhur_private.entry_format(item->'format') end,
      nhur_private.picture_value(item->'cover'),item->>'coverStyle',
      case when item->>'category' is not null then nullif(nhur_private.catalog_text(item->'category',0,40),'') end,
      case when item->'tags' is null then '[]' else nhur_private.text_list(item->'tags',12,40) end,
      reach,case when nhur_private.entry_waits(account,sid) then 'pending' else 'published' end);
  if item ? 'collaborators' then
    perform nhur_private.save_collaborators((item->>'id')::uuid,account,sid,item->'collaborators');
  end if;
end $$;

-- Decides an Entry that waits because its Space reviews before publishing.
create function public.nhur_review_entry(entry_key uuid, approve boolean)
returns void language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  waiting nhur_private.entries%rowtype;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform nhur_private.require_valid(approve is not null,'Invalid decision');
  select e.* into waiting from nhur_private.entries e where e.id=entry_key for no key update;
  perform nhur_private.require_allowed(coalesce(nhur_private.has_permission(account,waiting.space_id,'review_entries')
    and nhur_private.can_read_entry(account,waiting.id),false),'Entry unavailable');
  if waiting.review_status<>'pending' then return; end if;
  if approve then
    update nhur_private.entries set review_status='published' where id=waiting.id;
  else
    insert into nhur_private.hidden_entries(entry_id,reason,actor_id)
      values(waiting.id,'No superó la revisión.',account) on conflict do nothing;
  end if;
  perform nhur_private.refresh_account(waiting.author_id);
end $$;

-- A sanction in the Space also stops likes, comments and votes on what it shows in public.
create function nhur_private.can_respond(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select space_key is null or not nhur_private.is_restricted(account,space_key,array['ban','mute']);
$$;
create function nhur_private.readable_entry(account uuid, value jsonb)
returns nhur_private.entries language plpgsql stable set search_path='' as $$
declare result nhur_private.entries%rowtype;
begin
  select e.* into result from nhur_private.entries e where e.id=nhur_private.uuid_value(value);
  perform nhur_private.require_allowed(result.id is not null and nhur_private.can_read_entry(account,result.id)
    and nhur_private.can_respond(account,result.space_id),'Entry unavailable');
  return result;
end $$;
-- Sends rows about an Entry only to a topic where everyone can read that Entry.
create function nhur_private.announce_entry(entry_key uuid, author uuid, upsert jsonb, remove jsonb)
returns void language plpgsql set search_path='' as $$
declare e nhur_private.entries%rowtype;
begin
  select * into e from nhur_private.entries where id=entry_key;
  if e.review_status='pending' or nhur_private.entry_hidden(e.id) then return; end if;
  if e.space_id is null then
    if author<>e.author_id then
      perform nhur_private.broadcast_feature('user:'||e.author_id::text,upsert,remove);
    end if;
  elsif exists(select 1 from nhur_private.blocks b join nhur_private.memberships m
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

create function nhur_private.op_entry_like(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target nhur_private.entries%rowtype;
  liked boolean := nhur_private.flag_value(operation->'on');
begin
  if not liked then
    delete from nhur_private.entry_likes where entry_id=nhur_private.uuid_value(operation->'entryId') and user_id=account;
    return;
  end if;
  target := nhur_private.readable_entry(account,operation->'entryId');
  insert into nhur_private.entry_likes(entry_id,user_id) values(target.id,account) on conflict do nothing;
  if found and target.author_id<>account and target.space_id is not null then
    perform nhur_private.earn_reputation(target.author_id,target.space_id,1);
  end if;
end $$;

-- ── Comments ────────────────────────────────────────────────────────────────
-- Without a reader the row holds what every reader of the topic may receive.
create function nhur_private.comment_json(c nhur_private.comments, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',c.id::text,
      'target',case when c.entry_id is not null then 'entry' when c.page_id is not null then 'wiki' else 'profile' end,
      'targetId',coalesce(c.entry_id,c.page_id,c.wall_id)::text,'spaceId',c.space_id,'parentId',c.parent_id::text,
      'authorId',c.author_id::text,'authorName',c.author_name,'body',c.body,'createdAt',nhur_private.iso_time(c.created_at),
      'likes',coalesce((select jsonb_agg(l.user_id::text order by l.user_id) from nhur_private.comment_likes l
        where l.comment_id=c.id and (account is null or not nhur_private.blocked_between(account,l.user_id))),'[]'))
    || jsonb_strip_nulls(jsonb_build_object('editedAt',nhur_private.iso_time(c.edited_at),
      'deletedAt',nhur_private.iso_time(c.deleted_at)));
$$;
create function nhur_private.announce_comment(comment_key uuid)
returns void language plpgsql set search_path='' as $$
declare
  c nhur_private.comments%rowtype;
  upsert jsonb;
begin
  select * into c from nhur_private.comments where id=comment_key;
  upsert := jsonb_build_object('comments',jsonb_build_array(nhur_private.comment_json(c,null)));
  if c.entry_id is not null then
    perform nhur_private.announce_entry(c.entry_id,c.author_id,upsert,'{}');
  elsif c.space_id is null then
    if c.author_id<>c.wall_id then perform nhur_private.broadcast_feature('user:'||c.wall_id::text,upsert,'{}'); end if;
  elsif c.page_id is not null and not exists(select 1 from nhur_private.wiki_pages p
      where p.id=c.page_id and (p.status='approved' or p.published is not null)) then
    return;
  elsif c.wall_id is not null and nhur_private.is_restricted(c.wall_id,c.space_id,array['hide_profile']) then
    return;
  else
    perform nhur_private.announce_space(c.space_id,c.author_id,upsert,'{}');
  end if;
end $$;

create function nhur_private.op_comment_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'comment';
  key uuid;
  place text;
  target uuid;
  sid text;
  parent uuid;
  content text;
  existing nhur_private.comments%rowtype;
  opened nhur_private.comments%rowtype;
begin
  perform nhur_private.require_fields(item,array['id','target','targetId','spaceId','parentId','authorId','authorName','body',
    'createdAt','editedAt','deletedAt','likes']);
  key := nhur_private.uuid_value(item->'id');
  place := nhur_private.option_value(item->'target',array['entry','wiki','profile']);
  target := nhur_private.uuid_value(item->'targetId');
  content := nhur_private.catalog_text(item->'body',1,2000);
  perform nhur_private.require_allowed(item->>'authorId'=account::text,'Author mismatch');

  select c.* into existing from nhur_private.comments c where c.id=key for update;
  if found then
    perform nhur_private.require_allowed(existing.author_id=account and existing.deleted_at is null
      and nhur_private.can_read_comment(account,existing) and nhur_private.can_respond(account,existing.space_id),
      'Comment unavailable');
    if existing.body<>content then
      update nhur_private.comments set body=content,edited_at=now() where id=key;
      perform nhur_private.announce_comment(key);
    end if;
    return;
  end if;

  -- The place decides the Space; what the client says only names a profile wall.
  if place='entry' then
    sid := (nhur_private.readable_entry(account,item->'targetId')).space_id;
  elsif place='wiki' then
    perform nhur_private.require_allowed(nhur_private.can_read_wiki(account,target),'Page unavailable');
    select p.space_id into sid from nhur_private.wiki_pages p where p.id=target;
  else
    if item->>'spaceId' is not null then sid := nhur_private.key_value(item->'spaceId'); end if;
    perform nhur_private.require_allowed(nhur_private.can_read_wall(account,target,sid),'Profile unavailable');
  end if;
  if sid is not null then
    perform nhur_private.require_allowed(nhur_private.can_write_space(account,sid),'Membership required');
  end if;
  if item->>'parentId' is not null then
    parent := nhur_private.uuid_value(item->'parentId');
    select c.* into opened from nhur_private.comments c where c.id=parent;
    perform nhur_private.require_valid(opened.id is not null and opened.parent_id is null and opened.deleted_at is null
      and coalesce(opened.entry_id,opened.page_id,opened.wall_id)=target and opened.space_id is not distinct from sid
      and nhur_private.can_read_comment(account,opened),'Invalid reply');
  end if;
  insert into nhur_private.comments(id,entry_id,page_id,wall_id,space_id,parent_id,author_id,author_name,body)
    values(key,case when place='entry' then target end,case when place='wiki' then target end,
      case when place='profile' then target end,sid,parent,account,
      coalesce(nhur_private.display_name(account,sid,null),'Miembro'),content);
  perform nhur_private.announce_comment(key);
end $$;

create function nhur_private.op_comment_remove(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare target nhur_private.comments%rowtype;
begin
  select c.* into target from nhur_private.comments c
    where c.id=nhur_private.uuid_value(operation->'commentId') for update;
  if target.deleted_at is not null then return; end if;
  perform nhur_private.require_allowed(target.id is not null and (target.author_id=account or target.wall_id=account
    or (target.space_id is null and exists(select 1 from nhur_private.entries e
      where e.id=target.entry_id and e.author_id=account))
    or (target.space_id is not null and nhur_private.has_permission(account,target.space_id,'hide_entries')
      and nhur_private.outranks(account,target.author_id,target.space_id))),'Comment unavailable');
  -- The text is erased; its place keeps the replies together.
  delete from nhur_private.comment_likes where comment_id=target.id;
  update nhur_private.comments set body='',edited_at=null,deleted_at=now() where id=target.id;
  perform nhur_private.announce_comment(target.id);
end $$;
create function nhur_private.op_comment_like(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target nhur_private.comments%rowtype;
  liked boolean := nhur_private.flag_value(operation->'on');
begin
  select c.* into target from nhur_private.comments c where c.id=nhur_private.uuid_value(operation->'commentId');
  perform nhur_private.require_allowed(target.id is not null and target.deleted_at is null
    and nhur_private.can_read_comment(account,target) and nhur_private.can_respond(account,target.space_id),
    'Comment unavailable');
  if liked then
    insert into nhur_private.comment_likes(comment_id,user_id) values(target.id,account) on conflict do nothing;
  else
    delete from nhur_private.comment_likes where comment_id=target.id and user_id=account;
  end if;
  if found then perform nhur_private.announce_comment(target.id); end if;
end $$;

-- ── Votes ───────────────────────────────────────────────────────────────────
create function nhur_private.vote_json(v nhur_private.block_votes)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('entryId',v.entry_id::text,'blockId',v.block_id,'userId',v.user_id::text,
    'choices',to_jsonb(v.choices),'votedAt',nhur_private.iso_time(v.voted_at));
$$;
create function nhur_private.op_vote(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  target nhur_private.entries%rowtype;
  key text := nhur_private.text_value(operation->'blockId',1,128);
  document jsonb;
  props jsonb;
  options integer;
  choices integer[];
  -- Valid positions in `answers`: with any, the poll is a quiz question.
  answers integer := 0;
  saved nhur_private.block_votes%rowtype;
begin
  target := nhur_private.readable_entry(account,operation->'entryId');
  perform nhur_private.require_allowed(target.space_id is null or nhur_private.can_write_space(account,target.space_id),
    'Membership required');
  document := nhur_private.document_blocks(target.body);
  if document is null then
    -- Plain Entries write polls as [poll: …]; their blocks are numbered by the reader.
    perform nhur_private.require_valid(key ~ '^poll-\d{1,3}$' and target.body like '%[poll:%','Unknown poll');
    props := '{}';
    options := 10;
  else
    props := jsonb_path_query_first(document,'$.**?(@.id==$key && @.type=="poll").props',jsonb_build_object('key',key));
    perform nhur_private.require_valid(jsonb_typeof(props->'options')='array','Unknown poll');
    options := jsonb_array_length(props->'options');
    select count(distinct a) into answers
      from jsonb_array_elements(case when jsonb_typeof(props->'answers')='array' then props->'answers' else '[]' end) a
      where a in (select to_jsonb(n) from generate_series(0,options-1) n);
  end if;
  select array_agg(distinct nhur_private.integer_value(c,0,options-1)) into choices
    from jsonb_array_elements(nhur_private.list_value(operation->'choices',10)) c;
  perform nhur_private.require_valid(cardinality(choices)=1
    or (cardinality(choices)>1 and (answers>1 or coalesce(props->'multiple','false')='true')),'Invalid choice');
  -- A quiz shows its answer after the first try, so that try is the one that counts.
  insert into nhur_private.block_votes as v(entry_id,block_id,user_id,choices)
    values(target.id,key,account,choices)
    on conflict(entry_id,block_id,user_id) do update set choices=excluded.choices,voted_at=now() where answers=0
    returning * into saved;
  perform nhur_private.require_valid(saved.user_id is not null,'This answer cannot change');
  perform nhur_private.announce_entry(target.id,account,
    jsonb_build_object('votes',jsonb_build_array(nhur_private.vote_json(saved))),'{}');
end $$;

-- ── Wiki ────────────────────────────────────────────────────────────────────
create function nhur_private.edits_wiki(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.can_write_space(account,space_key) and nhur_private.has_permission(account,space_key,'manage_space');
$$;
create function nhur_private.wiki_category_json(c nhur_private.wiki_categories)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',c.id,'spaceId',c.space_id,'parentId',c.parent_id,'name',c.name,
    'description',c.description,'icon',c.icon,'cover',c.cover,'position',c.position);
$$;
create function nhur_private.wiki_page_json(p nhur_private.wiki_pages)
returns jsonb language sql stable set search_path='' as $$
  select jsonb_build_object('id',p.id::text,'spaceId',p.space_id,'categoryId',p.category_id,'title',p.title,
      'summary',p.summary,'cover',p.cover,'body',p.body,'infobox',p.infobox,'tags',p.tags,
      'authorId',coalesce(p.author_id::text,''),'authorName',p.author_name,'status',p.status,
      'createdAt',nhur_private.iso_time(p.created_at),'updatedAt',nhur_private.iso_time(p.updated_at))
    || case when p.review_note is null then '{}'::jsonb else jsonb_build_object('reviewNote',p.review_note) end;
$$;
-- The author and the reviewers see the waiting edit; everybody else the approved text.
create function nhur_private.wiki_page_json(p nhur_private.wiki_pages, account uuid)
returns jsonb language sql stable set search_path='' as $$
  select case when p.status='approved' then nhur_private.wiki_page_json(p) - 'reviewNote'
    when p.author_id=account or (p.status<>'draft' and nhur_private.has_permission(account,p.space_id,'review_entries'))
      then nhur_private.wiki_page_json(p)
    else (nhur_private.wiki_page_json(p) - 'reviewNote') || p.published || '{"status":"approved"}'::jsonb end;
$$;

create function nhur_private.op_wiki_category_save(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  item jsonb := operation->'category';
  key text;
  sid text;
  parent text;
  saved nhur_private.wiki_categories%rowtype;
begin
  perform nhur_private.require_fields(item,array['id','spaceId','parentId','name','description','icon','cover','position']);
  key := nhur_private.key_value(item->'id');
  sid := nhur_private.key_value(item->'spaceId');
  if item->>'parentId' is not null then parent := nhur_private.key_value(item->'parentId'); end if;
  perform 1 from nhur_private.spaces s where s.id=sid for update;
  perform nhur_private.require_allowed(nhur_private.edits_wiki(account,sid),'Permission required');
  perform nhur_private.require_valid(exists(select 1 from nhur_private.wiki_categories c where c.id=key)
    or (select count(*) from nhur_private.wiki_categories c where c.space_id=sid)<200,'Category limit reached');
  perform nhur_private.require_valid(not exists(
    with recursive above as (
      select c.id,c.parent_id from nhur_private.wiki_categories c where c.id=parent and c.space_id=sid
      union select c.id,c.parent_id from nhur_private.wiki_categories c join above a on c.id=a.parent_id
    ) select 1 from above where id=key),'A category cannot contain itself');
  insert into nhur_private.wiki_categories as c(id,space_id,parent_id,name,description,icon,cover,position)
    values(key,sid,parent,nhur_private.catalog_text(item->'name',1,60),nhur_private.catalog_text(item->'description',0,500),
      nhur_private.catalog_text(item->'icon',0,40),nhur_private.picture_value(item->'cover'),
      nhur_private.integer_value(item->'position',0,100000))
    on conflict(id) do update set parent_id=excluded.parent_id,name=excluded.name,description=excluded.description,
      icon=excluded.icon,cover=excluded.cover,position=excluded.position where c.space_id=sid
    returning * into saved;
  perform nhur_private.require_allowed(saved.id is not null,'Category of another Space');
  perform nhur_private.broadcast_feature('space:'||sid,
    jsonb_build_object('wikiCategories',jsonb_build_array(nhur_private.wiki_category_json(saved))),'{}');
end $$;
create function nhur_private.op_wiki_category_remove(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  key text := nhur_private.key_value(operation->'categoryId');
  sid text;
begin
  select c.space_id into sid from nhur_private.wiki_categories c where c.id=key for update;
  if not found then return; end if;
  perform nhur_private.require_allowed(nhur_private.edits_wiki(account,sid),'Permission required');
  -- Pages and inner categories stay in the wiki, outside any category.
  delete from nhur_private.wiki_categories where id=key;
  perform nhur_private.broadcast_feature('space:'||sid,'{}',jsonb_build_object('wikiCategories',jsonb_build_array(key)));
end $$;

create function nhur_private.announce_page(page_key uuid)
returns void language plpgsql set search_path='' as $$
declare p nhur_private.wiki_pages%rowtype;
begin
  select * into p from nhur_private.wiki_pages where id=page_key;
  if p.status='approved' and p.author_id is not null then
    perform nhur_private.announce_space(p.space_id,p.author_id,
      jsonb_build_object('wikiPages',jsonb_build_array(nhur_private.wiki_page_json(p)-'reviewNote')),'{}');
  elsif p.status<>'draft' then
    perform nhur_private.refresh_space(p.space_id);
  end if;
end $$;

create function nhur_private.op_wiki_page_save(account uuid, operation jsonb)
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
    'tags','authorId','authorName','status','reviewNote','createdAt','updatedAt']);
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
      author_name,status,reviewed_by)
    values(key,sid,case when item->>'categoryId' is not null then nhur_private.key_value(item->'categoryId') end,
      nhur_private.catalog_text(item->'title',1,120),nhur_private.catalog_text(item->'summary',0,500),
      nhur_private.picture_value(item->'cover'),nhur_private.catalog_text(item->'body',0,40000),item->'infobox',
      nhur_private.text_list(item->'tags',12,40),account,coalesce(nhur_private.display_name(account,sid,null),'Miembro'),
      wanted,case when wanted='approved' then account end)
    on conflict(id) do update set category_id=excluded.category_id,title=excluded.title,summary=excluded.summary,
      cover=excluded.cover,body=excluded.body,infobox=excluded.infobox,tags=excluded.tags,status=excluded.status,
      reviewed_by=excluded.reviewed_by,updated_at=now(),
      review_note=case when excluded.status='draft' then p.review_note end,
      published=case when excluded.status='approved' then null
        when p.status='approved' then jsonb_build_object('categoryId',p.category_id,'title',p.title,'summary',p.summary,
          'cover',p.cover,'body',p.body,'infobox',p.infobox,'tags',p.tags,'updatedAt',nhur_private.iso_time(p.updated_at))
        else p.published end;
  if wanted='approved' then perform nhur_private.reward_page(key); end if;
  perform nhur_private.announce_page(key);
end $$;
create function nhur_private.reward_page(page_key uuid)
returns void language plpgsql set search_path='' as $$
declare p nhur_private.wiki_pages%rowtype;
begin
  update nhur_private.wiki_pages set rewarded=true where id=page_key and not rewarded returning * into p;
  if p.author_id is not null then perform nhur_private.earn_reputation(p.author_id,p.space_id,10); end if;
end $$;

create function nhur_private.op_wiki_page_review(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare
  approve boolean := nhur_private.flag_value(operation->'approve');
  reason text := nullif(btrim(nhur_private.catalog_text(operation->'note',0,500)),'');
  target nhur_private.wiki_pages%rowtype;
begin
  select p.* into target from nhur_private.wiki_pages p
    where p.id=nhur_private.uuid_value(operation->'pageId') for update;
  perform nhur_private.require_allowed(coalesce(nhur_private.can_write_space(account,target.space_id)
    and nhur_private.has_permission(account,target.space_id,'review_entries'),false),'Permission required');
  perform nhur_private.require_valid(target.status='submitted','The page is not waiting for review');
  perform nhur_private.require_valid(approve or reason is not null,'A rejection needs its reason');
  update nhur_private.wiki_pages set status=case when approve then 'approved' else 'rejected' end,review_note=reason,
    reviewed_by=account,published=case when approve then null else published end,updated_at=now() where id=target.id;
  if approve then perform nhur_private.reward_page(target.id); end if;
  perform nhur_private.announce_page(target.id);
end $$;
create function nhur_private.op_wiki_page_remove(account uuid, operation jsonb)
returns void language plpgsql set search_path='' as $$
declare target nhur_private.wiki_pages%rowtype;
begin
  select p.* into target from nhur_private.wiki_pages p
    where p.id=nhur_private.uuid_value(operation->'pageId') for update;
  if not found then return; end if;
  -- Once approved the page belongs to the Space, also while its author edits it.
  perform nhur_private.require_allowed(
    (coalesce(target.author_id=account,false) and target.status<>'approved' and target.published is null) or
    (target.status<>'draft' and nhur_private.has_permission(account,target.space_id,'delete_entries')),'Permission required');
  delete from nhur_private.wiki_pages where id=target.id;
  if target.status<>'draft' or target.published is not null then
    perform nhur_private.broadcast_feature('space:'||target.space_id,'{}',
      jsonb_build_object('wikiPages',jsonb_build_array(target.id::text)));
  end if;
end $$;

-- When an account leaves Nhur its approved pages stay without its name, and what was still
-- its own (drafts, proposals) goes with it.
create function nhur_private.keep_wiki_page() returns trigger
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
    new.status := 'approved';
    new.published := null;
  end if;
  return new;
end $$;
create trigger keep_wiki_page before update of author_id on nhur_private.wiki_pages for each row
  when (old.author_id is not null and new.author_id is null) execute function nhur_private.keep_wiki_page();
create function nhur_private.drop_orphan_page() returns trigger
language plpgsql set search_path='' as $$
begin
  delete from nhur_private.wiki_pages where id=new.id and status<>'approved';
  return null;
end $$;
create trigger drop_orphan_page after update of author_id on nhur_private.wiki_pages for each row
  when (old.author_id is not null and new.author_id is null) execute function nhur_private.drop_orphan_page();

-- ── Reputation for taking part ──────────────────────────────────────────────
create function nhur_private.reward_participation() returns trigger
language plpgsql set search_path='' as $$
declare sid text;
begin
  if tg_table_name='messages' then
    select c.space_id into sid from nhur_private.channels c where c.id=new.channel_id;
  else
    sid := new.space_id;
  end if;
  if sid is not null then perform nhur_private.earn_reputation(new.author_id,sid,tg_argv[0]::integer); end if;
  return null;
end $$;
create trigger reward_message after insert on nhur_private.messages
  for each row execute function nhur_private.reward_participation('1');
create trigger reward_entry after insert on nhur_private.entries
  for each row execute function nhur_private.reward_participation('5');
create trigger reward_comment after insert on nhur_private.comments
  for each row execute function nhur_private.reward_participation('2');
commit;
