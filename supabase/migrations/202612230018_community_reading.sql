-- Collections for the client, limits per minute and closing permissions.
begin;

create function public.nhur_features()
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  joined text[];
  -- The Entries nhur_snapshot() returns. Their comments and votes come with them.
  shown uuid[];
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select coalesce(array_agg(m.space_id),'{}') into joined from nhur_private.memberships m
    where m.user_id=account and nhur_private.is_member(account,m.space_id);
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
        and (k.owner_id=account or (not k.archived and not nhur_private.blocked_between(account,k.owner_id)))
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

create function public.nhur_space_members(space_key text, after_id uuid default null, page_size integer default 50)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  wanted integer := least(greatest(coalesce(page_size,50),1),100);
  page jsonb;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  perform nhur_private.require_allowed(coalesce(nhur_private.is_member(account,space_key),false),'Membership required');
  select coalesce(jsonb_agg(nhur_private.space_profile_json(m) order by m.user_id),'[]') into page from (
    select p.* from nhur_private.memberships p where p.space_id=space_key and (after_id is null or p.user_id>after_id)
      and nhur_private.profile_visible(account,p) order by p.user_id limit wanted+1) m;
  return jsonb_build_object('members',case when jsonb_array_length(page)>wanted then page-wanted else page end,
    'hasMore',jsonb_array_length(page)>wanted);
end $$;

-- Entries keep the counter of their trigger; everything else counts here.
insert into nhur_private.operation_kinds(kind,per_minute) values
  ('entry',null),('create_channel',20),
  ('space_update',30),('space_leave',10),
  ('channel_update',40),('channel_archive',20),('channel_arrange',30),('channel_group_save',30),('channel_group_remove',20),
  ('role_save',30),('role_remove',20),('role_assign',60),('member_moderate',20),('member_restore',20),
  ('profile_card',20),('space_profile_save',20),('mask_save',30),('mask_remove',20),('follow',40),('check_in',30),
  ('entry_like',60),('comment_save',20),('comment_remove',30),('comment_like',60),('vote',40),
  ('wiki_category_save',30),('wiki_category_remove',20),('wiki_page_save',20),('wiki_page_review',40),('wiki_page_remove',20);

revoke all on all functions in schema nhur_private from public, anon, authenticated;
revoke all on function public.nhur_features(), public.nhur_space_members(text,uuid,integer),
  public.nhur_review_entry(uuid,boolean) from public, anon;
grant execute on function public.nhur_features(), public.nhur_space_members(text,uuid,integer),
  public.nhur_review_entry(uuid,boolean) to authenticated;
commit;
