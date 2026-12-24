begin;

-- One bounded counter per account and action, independent of tabs or devices.
create table nhur_private.write_windows (
  user_id uuid not null references auth.users(id) on delete cascade,
  action text not null,
  window_start timestamptz not null,
  used integer not null check (used > 0),
  primary key (user_id, action)
);
alter table nhur_private.write_windows enable row level security;
revoke all on nhur_private.write_windows from public, anon, authenticated;

create function nhur_private.count_social_write() returns trigger
language plpgsql set search_path = '' as $$
declare
  cutoff timestamptz := statement_timestamp() - interval '1 minute';
  maximum integer := tg_argv[1]::integer;
begin
  insert into nhur_private.write_windows as w(user_id, action, window_start, used)
  values(auth.uid(), tg_argv[0], statement_timestamp(), 1)
  on conflict (user_id, action) do update
    set used = case when w.window_start <= cutoff then 1 else w.used + 1 end,
        window_start = case when w.window_start <= cutoff then excluded.window_start else w.window_start end
    where w.window_start <= cutoff or w.used < maximum;
  if not found then
    raise exception 'Please wait before submitting more content' using errcode = 'PT429';
  end if;
  return null;
end $$;
revoke all on function nhur_private.count_social_write() from public, anon, authenticated;

create trigger rate_limit_entry after insert on nhur_private.entries for each row
  when (new.author_id = auth.uid()) execute function nhur_private.count_social_write('entry', '8');
create trigger rate_limit_channel_message after insert on nhur_private.messages for each row
  when (new.author_id = auth.uid()) execute function nhur_private.count_social_write('message', '45');
create trigger rate_limit_direct_message after insert on nhur_private.direct_messages for each row
  when (new.sender_id = auth.uid()) execute function nhur_private.count_social_write('message', '45');
create trigger rate_limit_report after insert on nhur_private.reports for each row
  when (new.reporter_id = auth.uid()) execute function nhur_private.count_social_write('report', '6');
commit;
