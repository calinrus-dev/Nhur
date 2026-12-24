-- Private files. The path is <userId>/<mediaId> and the data refers to it as media:<mediaId>.
-- Each file states where it is shown, and whoever can see that place can read it.
begin;

create table nhur_private.media (
  id uuid primary key,
  owner_id uuid not null references auth.users(id) on delete cascade,
  mime text not null check(mime ~ '^[a-z]+/[a-z0-9.+-]{1,80}$'),
  size integer not null check(size between 1 and 10485760),
  width integer check(width between 1 and 20000),
  height integer check(height between 1 and 20000),
  -- At most one place. None means Global: profile pictures and Entries without a Space.
  space_id text references nhur_private.spaces(id) on delete cascade,
  channel_id text references nhur_private.channels(id) on delete cascade,
  peer_id uuid references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  check(num_nonnulls(space_id,channel_id,peer_id)<=1),
  check(peer_id<>owner_id)
);
create index media_owner on nhur_private.media(owner_id);
create index media_space on nhur_private.media(space_id) where space_id is not null;
create index media_channel on nhur_private.media(channel_id) where channel_id is not null;
create index media_peer on nhur_private.media(peer_id) where peer_id is not null;
alter table nhur_private.media enable row level security;
revoke all on nhur_private.media from public, anon, authenticated;

create function nhur_private.media_readable(item nhur_private.media, account uuid)
returns boolean language sql stable set search_path='' as $$
  select item.owner_id=account or (not nhur_private.blocked_between(item.owner_id,account) and case
    when item.channel_id is not null then nhur_private.can_read_channel(account,item.channel_id)
    when item.space_id is not null then nhur_private.can_read_space(item.space_id,account)
    when item.peer_id is not null then item.peer_id=account
    else true end);
$$;

-- Announces a file before its upload. `place` is {}, {"spaceId"}, {"channelId"} or {"userId"}.
create function public.nhur_media_register(media_id uuid, mime_type text, byte_size integer, place jsonb,
  pixel_width integer default null, pixel_height integer default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  peer uuid;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if media_id is null or jsonb_typeof(place) is distinct from 'object'
  then raise exception 'Invalid file' using errcode='22023'; end if;
  if place - array['spaceId','channelId','userId'] <> '{}'::jsonb
  then raise exception 'Invalid file' using errcode='22023'; end if;
  peer := (place->>'userId')::uuid;
  if (place ? 'spaceId' and not exists(select 1 from nhur_private.memberships m
        where m.user_id=account and m.space_id=place->>'spaceId'))
    or (place ? 'channelId' and not nhur_private.can_write_channel(account,place->>'channelId'))
    or (place ? 'userId' and (nhur_private.blocked_between(account,peer) or not exists(
        select 1 from nhur_private.direct_threads t
        where t.first_user=least(account,peer) and t.second_user=greatest(account,peer))))
  then raise exception 'Place unavailable' using errcode='42501'; end if;

  perform pg_advisory_xact_lock(hashtextextended('nhur:media:'||account::text,0));
  -- A retry of the same upload keeps its registration, shown where it says now.
  update nhur_private.media m set space_id=place->>'spaceId',channel_id=place->>'channelId',peer_id=peer
    where m.id=media_id and m.owner_id=account and m.mime=mime_type and m.size=byte_size;
  if found then return; end if;
  if (select coalesce(sum(m.size),0) from nhur_private.media m where m.owner_id=account)+byte_size>262144000
  then raise exception 'Storage limit reached' using errcode='NH413'; end if;
  perform nhur_private.count_write(account,'media',30);
  insert into nhur_private.media(id,owner_id,mime,size,width,height,space_id,channel_id,peer_id)
    values(media_id,account,mime_type,byte_size,pixel_width,pixel_height,place->>'spaceId',place->>'channelId',peer);
end $$;

-- Whether the signed-in account can read the file.
create function public.nhur_media_grant(media_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from nhur_private.media m where m.id=media_id and nhur_private.media_readable(m,auth.uid()));
$$;
-- Paths of the readable files among those asked for: { mediaId: path }.
create function public.nhur_media_paths(media_ids uuid[])
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Authentication required' using errcode='42501'; end if;
  if cardinality(media_ids)>200 then raise exception 'Too many files' using errcode='22023'; end if;
  return (select coalesce(jsonb_object_agg(m.id::text,m.owner_id::text||'/'||m.id::text),'{}')
    from nhur_private.media m where m.id=any(media_ids) and nhur_private.media_readable(m,auth.uid()));
end $$;
-- Forgets a file of the account. The client removes the stored object first.
create function public.nhur_media_discard(media_id uuid)
returns void language sql security definer set search_path='' as $$
  delete from nhur_private.media m where m.id=media_id and m.owner_id=auth.uid();
$$;
-- Decision behind the storage policies. `action` is read, upload or remove.
create function public.nhur_media_object(object_name text, action text)
returns boolean language plpgsql stable security definer set search_path='' as $$
declare parts text[] := regexp_match(object_name,'^([0-9a-f-]{36})/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$');
begin
  if auth.uid() is null or parts is null then return false; end if;
  if action in ('upload','remove') then
    return parts[1]=auth.uid()::text and (action='remove' or
      exists(select 1 from nhur_private.media m where m.id=parts[2]::uuid and m.owner_id=auth.uid()));
  end if;
  return exists(select 1 from nhur_private.media m where m.id=parts[2]::uuid and m.owner_id::text=parts[1]
    and nhur_private.media_readable(m,auth.uid()));
end $$;

do $$
begin
  if to_regclass('storage.buckets') is null or to_regclass('storage.objects') is null then return; end if;
  execute $storage$insert into storage.buckets(id,name,public,file_size_limit) values('media','media',false,10485760)
    on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit$storage$;
  execute $storage$create policy nhur_media_read on storage.objects for select to authenticated
    using (bucket_id='media' and public.nhur_media_object(name,'read'))$storage$;
  execute $storage$create policy nhur_media_upload on storage.objects for insert to authenticated
    with check (bucket_id='media' and public.nhur_media_object(name,'upload'))$storage$;
  execute $storage$create policy nhur_media_remove on storage.objects for delete to authenticated
    using (bucket_id='media' and public.nhur_media_object(name,'remove'))$storage$;
end $$;

revoke all on all functions in schema nhur_private from public, anon, authenticated;
revoke all on function public.nhur_media_register(uuid,text,integer,jsonb,integer,integer), public.nhur_media_grant(uuid),
  public.nhur_media_paths(uuid[]), public.nhur_media_discard(uuid), public.nhur_media_object(text,text) from public, anon;
grant execute on function public.nhur_media_register(uuid,text,integer,jsonb,integer,integer), public.nhur_media_grant(uuid),
  public.nhur_media_paths(uuid[]), public.nhur_media_discard(uuid), public.nhur_media_object(text,text) to authenticated;
commit;
