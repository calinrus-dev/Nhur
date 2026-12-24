-- Writes per minute that an installation sets for itself, by the name of the action or the
-- kind of the operation. What is not in the table keeps the default of its code.
begin;

create table nhur_private.write_limits (
  action text primary key,
  per_minute integer not null check(per_minute>0)
);
alter table nhur_private.write_limits enable row level security;
revoke all on nhur_private.write_limits from public, anon, authenticated;

create or replace function nhur_private.count_write(account uuid, action_name text, maximum integer)
returns void language plpgsql set search_path='' as $$
declare
  cutoff timestamptz := statement_timestamp() - interval '1 minute';
  allowed integer := coalesce((select l.per_minute from nhur_private.write_limits l where l.action=action_name),maximum);
begin
  insert into nhur_private.write_windows as w(user_id, action, window_start, used)
  values(account, action_name, statement_timestamp(), 1)
  on conflict (user_id, action) do update
    set used = case when w.window_start <= cutoff then 1 else w.used + 1 end,
        window_start = case when w.window_start <= cutoff then excluded.window_start else w.window_start end
    where w.window_start <= cutoff or w.used < allowed;
  if not found then
    raise exception 'Please wait before submitting more content' using errcode='PT429';
  end if;
end $$;
create or replace function nhur_private.count_social_write() returns trigger
language plpgsql set search_path='' as $$
begin
  perform nhur_private.count_write(auth.uid(),tg_argv[0],tg_argv[1]::integer);
  return null;
end $$;

revoke all on all functions in schema nhur_private from public, anon, authenticated;
commit;
