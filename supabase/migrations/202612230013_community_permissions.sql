-- Who may read, write and manage. Every read and every operation goes through
-- these functions, so a sanction or a role change applies everywhere at once.
begin;

create function nhur_private.is_restricted(account uuid, space_key text, kinds text[])
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.moderation_actions a
    where a.space_id=space_key and a.target_id=account and a.kind=any(kinds) and a.revoked_at is null
      and (a.expires_at is null or a.expires_at>statement_timestamp()));
$$;
create function nhur_private.is_member(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.memberships m where m.user_id=account and m.space_id=space_key)
    and not nhur_private.is_restricted(account,space_key,array['ban']);
$$;
create or replace function nhur_private.can_read_space(space_key text, account uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.spaces s where s.id=space_key and
    (s.visibility='public' or exists(select 1 from nhur_private.memberships m where m.space_id=s.id and m.user_id=account)))
    and not nhur_private.is_restricted(account,space_key,array['ban']);
$$;
create function nhur_private.can_write_space(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.is_member(account,space_key) and not nhur_private.is_restricted(account,space_key,array['mute']);
$$;
create function nhur_private.known_permissions()
returns text[] language sql immutable set search_path='' as $$
  select array['manage_space','manage_roles','manage_channels','manage_invites','delete_channels',
    'view_private_channels','hide_entries','delete_entries','review_entries','delete_messages','ban_members',
    'kick_members','mute_members','hide_profiles','publish_global'];
$$;
-- 1000 owner, 900 administration, 500 moderation, 0–899 custom roles.
create function nhur_private.member_rank(account uuid, space_key text)
returns integer language sql stable set search_path='' as $$
  select case when not nhur_private.is_member(account,space_key) then 0
    when exists(select 1 from nhur_private.spaces s where s.id=space_key and s.owner_id=account) then 1000
    else greatest(
      coalesce((select case t.level when 'admin' then 900 else 500 end from nhur_private.space_staff t
        where t.space_id=space_key and t.user_id=account),0),
      coalesce((select max(r.rank) from nhur_private.space_roles r join nhur_private.space_role_members m
        on m.space_id=r.space_id and m.role_id=r.id where r.space_id=space_key and m.user_id=account),0)) end;
$$;
create or replace function nhur_private.has_permission(account uuid, space_key text, permission text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.is_member(account,space_key) and (
    exists(select 1 from nhur_private.spaces s where s.id=space_key and s.owner_id=account)
    or exists(select 1 from nhur_private.space_staff t where t.space_id=space_key and t.user_id=account and
      (t.level='admin' or permission in ('view_private_channels','hide_entries','review_entries','delete_messages',
        'mute_members','hide_profiles','publish_global')))
    or exists(select 1 from nhur_private.space_roles r join nhur_private.space_role_members m
      on m.space_id=r.space_id and m.role_id=r.id
      where r.space_id=space_key and m.user_id=account and permission=any(r.permissions)));
$$;
-- Acting on someone needs a strictly higher rank than theirs.
create function nhur_private.outranks(account uuid, target uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.member_rank(account,space_key)>nhur_private.member_rank(target,space_key)
    and not exists(select 1 from nhur_private.spaces s where s.id=space_key and s.owner_id=target);
$$;

create function nhur_private.role_opens_channel(account uuid, channel_key text, writing boolean)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.channel_role_access a join nhur_private.space_role_members m
    on m.space_id=a.space_id and m.role_id=a.role_id
    where a.channel_id=channel_key and m.user_id=account and case when writing then a.can_write else a.can_read end);
$$;
create function nhur_private.is_channel_staff(account uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.member_rank(account,space_key)>=500 or nhur_private.has_permission(account,space_key,'manage_channels');
$$;
create or replace function nhur_private.can_read_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.channels c where c.id=channel_key
    and nhur_private.is_member(account,c.space_id)
    and (c.archived_at is null or nhur_private.has_permission(account,c.space_id,'delete_channels'))
    and (c.access='open'
      or exists(select 1 from nhur_private.channel_members m where m.channel_id=c.id and m.user_id=account)
      or nhur_private.role_opens_channel(account,c.id,false)
      or nhur_private.has_permission(account,c.space_id,'view_private_channels')));
$$;
create or replace function nhur_private.can_write_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.channels c where c.id=channel_key and c.archived_at is null
    and nhur_private.can_write_space(account,c.space_id)
    and nhur_private.can_read_channel(account,c.id)
    and (nhur_private.is_channel_staff(account,c.space_id)
      or nhur_private.role_opens_channel(account,c.id,true)
      or (c.kind<>'announcements'
        and not exists(select 1 from nhur_private.channel_role_access a where a.channel_id=c.id))));
$$;
-- Visitors of a public Space see its open Channels in the catalog, not their messages.
create function nhur_private.can_see_channel(account uuid, channel_key text)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.can_read_channel(account,channel_key) or exists(
    select 1 from nhur_private.channels c where c.id=channel_key and c.access='open' and c.archived_at is null
      and nhur_private.can_read_space(c.space_id,account));
$$;

create or replace function nhur_private.channel_listed(c nhur_private.channels, account uuid)
returns boolean language sql stable set search_path='' as $$
  select nhur_private.can_see_channel(account,c.id);
$$;
create function nhur_private.entry_hidden(entry_key uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.hidden_entries h where h.entry_id=entry_key
    and (h.expires_at is null or h.expires_at>statement_timestamp()));
$$;
-- A hidden or waiting Entry is still there for its author and for the team that decides.
create or replace function nhur_private.entry_listed(e nhur_private.entries, account uuid)
returns boolean language sql stable set search_path='' as $$
  select (e.space_id is null or nhur_private.can_read_space(e.space_id,account))
    and ((e.review_status='published' and not nhur_private.entry_hidden(e.id)) or e.author_id=account
      or nhur_private.has_permission(account,e.space_id,'review_entries')
      or nhur_private.has_permission(account,e.space_id,'hide_entries'))
    and (e.audience is distinct from 'space' or nhur_private.is_member(account,e.space_id))
    and (e.channel_id is null or case when e.audience='channel'
      then nhur_private.can_read_channel(account,e.channel_id)
      else nhur_private.can_see_channel(account,e.channel_id) end);
$$;
create function nhur_private.can_read_entry(account uuid, entry_key uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.entries e where e.id=entry_key
    and not nhur_private.blocked_between(account,e.author_id) and nhur_private.entry_listed(e,account));
$$;
create function nhur_private.can_read_wiki(account uuid, page_key uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(select 1 from nhur_private.wiki_pages p where p.id=page_key
    and nhur_private.can_read_space(p.space_id,account)
    and (p.author_id is null or not nhur_private.blocked_between(account,p.author_id))
    and (p.status='approved' or p.published is not null or p.author_id=account
      or (p.status<>'draft' and nhur_private.has_permission(account,p.space_id,'review_entries'))));
$$;
-- Global walls belong to people the account already has something in common with.
create function nhur_private.can_read_wall(account uuid, wall uuid, space_key text)
returns boolean language sql stable set search_path='' as $$
  select account=wall or (not nhur_private.blocked_between(account,wall) and case when space_key is not null
    then nhur_private.is_member(account,space_key) and nhur_private.is_member(wall,space_key)
      and (not nhur_private.is_restricted(wall,space_key,array['hide_profile'])
        or nhur_private.has_permission(account,space_key,'hide_profiles'))
    else exists(select 1 from nhur_private.follows f where f.followed_id=wall and f.follower_id=account)
      or exists(select 1 from nhur_private.follows f where f.followed_id=account and f.follower_id=wall)
      or exists(select 1 from nhur_private.memberships a join nhur_private.memberships b using(space_id)
        where a.user_id=account and b.user_id=wall) end);
$$;
create function nhur_private.can_read_comment(account uuid, comment nhur_private.comments)
returns boolean language sql stable set search_path='' as $$
  select not nhur_private.blocked_between(account,comment.author_id) and case
    when comment.entry_id is not null then nhur_private.can_read_entry(account,comment.entry_id)
    when comment.page_id is not null then nhur_private.can_read_wiki(account,comment.page_id)
    else nhur_private.can_read_wall(account,comment.wall_id,comment.space_id) end;
$$;

-- The name a person signs with: Channel alias, Space profile, Space alias, account.
create or replace function nhur_private.display_name(account uuid, space_key text, channel_key text)
returns text language sql stable set search_path='' as $$
  select coalesce(nullif(p.data->'identities'->>channel_key,''),
    (select nullif(l.name,'') from nhur_private.space_profiles l where l.user_id=account and l.space_id=space_key),
    nullif(p.data->'identities'->>space_key,''),p.data->>'name','Explorador')
  from nhur_private.profiles p where p.user_id=account;
$$;

-- Joining by any path, invitations included, respects an active ban.
create function nhur_private.guard_membership() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.require_allowed(
    not nhur_private.is_restricted(new.user_id,new.space_id,array['ban']),'Access to this Space is suspended');
  return new;
end $$;
create trigger guard_membership before insert on nhur_private.memberships
  for each row execute function nhur_private.guard_membership();
create function nhur_private.end_follows() returns trigger
language plpgsql set search_path='' as $$
begin
  delete from nhur_private.follows where (follower_id=new.owner_id and followed_id=new.blocked_id)
    or (follower_id=new.blocked_id and followed_id=new.owner_id);
  return null;
end $$;
create trigger blocks_end_follows after insert on nhur_private.blocks
  for each row execute function nhur_private.end_follows();
commit;
