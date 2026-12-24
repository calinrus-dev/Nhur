-- Tables behind roles, Channel access, identity, conversation around Entries and
-- the wiki. Personal rows leave with the account; shared ones lose their author.
begin;

alter table nhur_private.spaces drop constraint spaces_accent_check;
alter table nhur_private.spaces
  add constraint spaces_accent_check check(accent in
    ('cyan','violet','rose','amber','mint','blue','coral','lime','stone')),
  add column presentation jsonb not null default '{}'
    check(jsonb_typeof(presentation)='object' and not presentation ? 'roles');
alter table nhur_private.channels drop constraint channels_accent_check;
alter table nhur_private.channels
  add constraint channels_accent_check check(accent in
    ('cyan','violet','rose','amber','mint','blue','coral','lime','stone'));

-- ── Hierarchy ───────────────────────────────────────────────────────────────
create table nhur_private.space_staff (
  space_id text not null,
  user_id uuid not null,
  level text not null check(level in ('admin','moderator')),
  primary key(space_id,user_id),
  foreign key(user_id,space_id) references nhur_private.memberships(user_id,space_id) on delete cascade
);
create index space_staff_account on nhur_private.space_staff(user_id);
create table nhur_private.space_roles (
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  id text not null check(length(id) between 1 and 128),
  name text not null,
  color text not null check(color in ('cyan','violet','rose','amber','mint','blue','coral','lime','stone')),
  custom_color text,
  background text,
  glow boolean,
  rank integer not null default 10 check(rank between 0 and 899),
  permissions text[] not null default '{}',
  created_at timestamptz not null default now(),
  primary key(space_id,id)
);
create table nhur_private.space_role_members (
  space_id text not null,
  role_id text not null,
  user_id uuid not null,
  primary key(space_id,role_id,user_id),
  foreign key(space_id,role_id) references nhur_private.space_roles(space_id,id) on delete cascade,
  foreign key(user_id,space_id) references nhur_private.memberships(user_id,space_id) on delete cascade
);
create index space_role_members_account on nhur_private.space_role_members(user_id,space_id);
create table nhur_private.moderation_actions (
  id uuid primary key,
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  target_id uuid not null references auth.users(id) on delete cascade,
  actor_id uuid references auth.users(id) on delete set null,
  kind text not null check(kind in ('ban','kick','mute','hide_profile')),
  reason text not null check(length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz,
  revoked_at timestamptz,
  revoked_by uuid references auth.users(id) on delete set null
);
create index moderation_active on nhur_private.moderation_actions(space_id,target_id,kind) where revoked_at is null;
create index moderation_target on nhur_private.moderation_actions(target_id);
create index moderation_actor on nhur_private.moderation_actions(actor_id);

-- ── Channels ────────────────────────────────────────────────────────────────
create table nhur_private.channel_groups (
  id text primary key check(length(id) between 1 and 128),
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  name text not null,
  position integer not null default 0,
  unique(id,space_id)
);
create index channel_groups_space on nhur_private.channel_groups(space_id,position);
alter table nhur_private.channels
  add column access text not null default 'open' check(access in ('open','invite')),
  add column kind text not null default 'text'
    check(kind in ('text','roleplay','announcements','gallery','voice','stage')),
  add column group_id text,
  add column position integer,
  add column custom_color text,
  add column slow_mode integer not null default 0 check(slow_mode between 0 and 21600),
  add column features jsonb,
  -- Decoration only: icon, cover, topic, rules and theme.
  add column extras jsonb not null default '{}' check(jsonb_typeof(extras)='object'),
  add column archived_at timestamptz,
  add constraint channels_group foreign key(group_id,space_id)
    references nhur_private.channel_groups(id,space_id) on delete set null (group_id);
create index channels_group_order on nhur_private.channels(group_id);
create table nhur_private.channel_members (
  channel_id text not null references nhur_private.channels(id) on delete cascade,
  space_id text not null,
  user_id uuid not null,
  primary key(channel_id,user_id),
  foreign key(user_id,space_id) references nhur_private.memberships(user_id,space_id) on delete cascade
);
create index channel_members_account on nhur_private.channel_members(user_id,space_id);
-- With any row, only those roles and the team write. In a Channel by invitation they also
-- open the reading. A removed role may leave its last row behind, so the Channel stays closed.
create table nhur_private.channel_role_access (
  channel_id text not null,
  space_id text not null,
  role_id text not null,
  can_read boolean not null,
  can_write boolean not null,
  primary key(channel_id,role_id),
  foreign key(channel_id,space_id) references nhur_private.channels(id,space_id) on delete cascade
);
create index channel_role_access_role on nhur_private.channel_role_access(space_id,role_id);

-- ── Identity ────────────────────────────────────────────────────────────────
alter table nhur_private.profiles add column card jsonb not null default '{}' check(jsonb_typeof(card)='object');
-- Kept after leaving, so coming back restores the reputation.
create table nhur_private.space_profiles (
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text,
  avatar text,
  cover text,
  bio text not null default '',
  theme jsonb,
  titles jsonb not null default '[]' check(jsonb_typeof(titles)='array'),
  pinned_entry_ids jsonb not null default '[]' check(jsonb_typeof(pinned_entry_ids)='array'),
  reputation integer not null default 0 check(reputation>=0),
  streak integer not null default 0 check(streak>=0),
  last_check_in date,
  -- Reputation earned by taking part on `earned_on`, bounded per day.
  earned_on date,
  earned integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key(space_id,user_id)
);
create index space_profiles_account on nhur_private.space_profiles(user_id);
create table nhur_private.masks (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  name text not null,
  tagline text not null default '',
  avatar text,
  cover text,
  color text not null,
  sections jsonb not null default '[]' check(jsonb_typeof(sections)='array'),
  archived boolean not null default false,
  updated_at timestamptz not null default now()
);
create index masks_owner on nhur_private.masks(owner_id,space_id);
create index masks_space on nhur_private.masks(space_id,updated_at desc);
create table nhur_private.follows (
  follower_id uuid not null references auth.users(id) on delete cascade,
  followed_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(follower_id,followed_id), check(follower_id<>followed_id)
);
create index follows_reverse on nhur_private.follows(followed_id);

-- ── Content ─────────────────────────────────────────────────────────────────
alter table nhur_private.entries
  add column format text check(format in ('blog','question','poll','quiz','gallery','link')),
  add column cover text,
  add column category text,
  add column tags jsonb not null default '[]' check(jsonb_typeof(tags)='array'),
  add column audience text check(audience in ('global','space','channel')),
  add column cover_style text check(cover_style in ('plain','frame','glow')),
  add column revision integer not null default 1,
  add column edited_at timestamptz,
  add column review_status text not null default 'published' check(review_status in ('pending','published')),
  add constraint entries_audience_place check(
    (audience is distinct from 'space' or space_id is not null) and
    (audience is distinct from 'channel' or channel_id is not null));
-- Why it is hidden, by whom and until when. Rows without a reason predate it.
alter table nhur_private.hidden_entries
  add column kind text not null default 'hide' check(kind in ('hide','delete')),
  add column reason text check(length(btrim(reason)) between 1 and 500),
  add column actor_id uuid references auth.users(id) on delete set null,
  add column expires_at timestamptz;
create index hidden_entries_actor on nhur_private.hidden_entries(actor_id);
-- A view freezes its column list when it is created.
create or replace view nhur_private.visible_entries as
  select e.* from nhur_private.entries e
  where not exists (select 1 from nhur_private.hidden_entries h where h.entry_id = e.id
    and (h.expires_at is null or h.expires_at > statement_timestamp()));
revoke all on nhur_private.visible_entries from public, anon, authenticated;

create table nhur_private.entry_collaborators (
  entry_id uuid not null references nhur_private.entries(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check(role in ('editor','reviewer')),
  primary key(entry_id,user_id)
);
create index entry_collaborators_account on nhur_private.entry_collaborators(user_id);
create table nhur_private.entry_likes (
  entry_id uuid not null references nhur_private.entries(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key(entry_id,user_id)
);
create index entry_likes_account on nhur_private.entry_likes(user_id);
create table nhur_private.wiki_categories (
  id text primary key check(length(id) between 1 and 128),
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  parent_id text,
  name text not null,
  description text not null default '',
  icon text not null default '',
  cover text,
  position integer not null default 0,
  unique(id,space_id),
  foreign key(parent_id,space_id) references nhur_private.wiki_categories(id,space_id) on delete set null (parent_id),
  check(parent_id<>id)
);
create index wiki_categories_space on nhur_private.wiki_categories(space_id,position);
create index wiki_categories_parent on nhur_private.wiki_categories(parent_id);
create table nhur_private.wiki_pages (
  id uuid primary key,
  space_id text not null references nhur_private.spaces(id) on delete cascade,
  category_id text,
  title text not null,
  summary text not null default '',
  cover text,
  body text not null default '',
  infobox jsonb not null default '[]' check(jsonb_typeof(infobox)='array'),
  tags jsonb not null default '[]' check(jsonb_typeof(tags)='array'),
  -- An approved page belongs to its Space and survives its author.
  author_id uuid references auth.users(id) on delete set null,
  author_name text not null,
  status text not null check(status in ('draft','submitted','approved','rejected')),
  review_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  rewarded boolean not null default false,
  -- Approved text that readers keep seeing while a later edit waits for review.
  published jsonb check(jsonb_typeof(published)='object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key(category_id,space_id) references nhur_private.wiki_categories(id,space_id) on delete set null (category_id)
);
create index wiki_pages_space on nhur_private.wiki_pages(space_id,status,updated_at desc);
create index wiki_pages_category on nhur_private.wiki_pages(category_id);
create index wiki_pages_author on nhur_private.wiki_pages(author_id);
create table nhur_private.comments (
  id uuid primary key,
  entry_id uuid references nhur_private.entries(id) on delete cascade,
  page_id uuid references nhur_private.wiki_pages(id) on delete cascade,
  wall_id uuid references auth.users(id) on delete cascade,
  space_id text references nhur_private.spaces(id) on delete cascade,
  -- Replies of other people outlive the account that opened the thread.
  parent_id uuid references nhur_private.comments(id) on delete set null,
  author_id uuid not null references auth.users(id) on delete cascade,
  author_name text not null,
  body text not null,
  created_at timestamptz not null default clock_timestamp(),
  edited_at timestamptz,
  deleted_at timestamptz,
  check(num_nonnulls(entry_id,page_id,wall_id)=1)
);
create index comments_entry on nhur_private.comments(entry_id,created_at desc) where entry_id is not null;
create index comments_page on nhur_private.comments(page_id,created_at desc) where page_id is not null;
create index comments_wall on nhur_private.comments(wall_id,created_at desc) where wall_id is not null;
create index comments_parent on nhur_private.comments(parent_id);
create index comments_author on nhur_private.comments(author_id);
create index comments_space on nhur_private.comments(space_id);
create index comments_latest on nhur_private.comments(created_at desc);
create table nhur_private.comment_likes (
  comment_id uuid not null references nhur_private.comments(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  primary key(comment_id,user_id)
);
create index comment_likes_account on nhur_private.comment_likes(user_id);
create table nhur_private.block_votes (
  entry_id uuid not null references nhur_private.entries(id) on delete cascade,
  block_id text not null check(length(block_id) between 1 and 128),
  user_id uuid not null references auth.users(id) on delete cascade,
  choices integer[] not null check(cardinality(choices) between 1 and 10),
  voted_at timestamptz not null default now(),
  primary key(entry_id,block_id,user_id)
);
create index block_votes_account on nhur_private.block_votes(user_id);

do $$
declare name text;
begin
  foreach name in array array['space_staff','space_roles','space_role_members','moderation_actions',
    'channel_groups','channel_members','channel_role_access','space_profiles','masks','follows','entry_collaborators','entry_likes',
    'wiki_categories','wiki_pages','comments','comment_likes','block_votes'] loop
    execute format('alter table nhur_private.%I enable row level security', name);
    execute format('revoke all on nhur_private.%I from public, anon, authenticated', name);
  end loop;
end $$;
commit;
