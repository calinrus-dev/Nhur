-- One entry point for every write. A registered kind is a function
-- nhur_private.op_<kind>(account uuid, operation jsonb) returns void plus one row in
-- nhur_private.operation_kinds. Session, size, receipt and rate are settled here, so an
-- operation only checks its own permissions and content.
begin;

create table nhur_private.operation_kinds (
  kind text primary key check (kind ~ '^[a-z][a-z_]{0,50}$'),
  -- Null when a trigger on the written table already counts the action.
  per_minute integer check (per_minute > 0)
);
alter table nhur_private.operation_kinds enable row level security;
revoke all on nhur_private.operation_kinds from public, anon, authenticated;

create function nhur_private.count_write(account uuid, action_name text, maximum integer)
returns void language plpgsql set search_path='' as $$
declare cutoff timestamptz := statement_timestamp() - interval '1 minute';
begin
  insert into nhur_private.write_windows as w(user_id, action, window_start, used)
  values(account, action_name, statement_timestamp(), 1)
  on conflict (user_id, action) do update
    set used = case when w.window_start <= cutoff then 1 else w.used + 1 end,
        window_start = case when w.window_start <= cutoff then excluded.window_start else w.window_start end
    where w.window_start <= cutoff or w.used < maximum;
  if not found then
    raise exception 'Please wait before submitting more content' using errcode='PT429';
  end if;
end $$;

-- Kinds that predate the registry keep their handler and their receipts.
alter function public.nhur_apply_operation(uuid,jsonb) rename to apply_before_registry;
alter function public.apply_before_registry(uuid,jsonb) set schema nhur_private;

create function public.nhur_apply_operation(operation_id uuid, operation jsonb)
returns void language plpgsql security definer set search_path='' as $$
declare
  account uuid := auth.uid();
  registered nhur_private.operation_kinds%rowtype;
  previous jsonb;
  receipt jsonb;
begin
  if account is null then raise exception 'Authentication required' using errcode='42501'; end if;
  select k.* into registered from nhur_private.operation_kinds k where k.kind = operation->>'type';
  if not found then
    perform nhur_private.apply_before_registry(operation_id, operation);
    return;
  end if;
  if operation_id is null or length(operation::text) > 60000
  then raise exception 'Invalid operation' using errcode='22023'; end if;

  -- The digest recognises an exact retry without keeping a second copy of what people write.
  receipt := jsonb_build_object('type', registered.kind,
    'digest', encode(sha256(convert_to(operation::text,'UTF8')),'hex'));
  perform pg_advisory_xact_lock(hashtextextended(account::text||operation_id::text,0));
  select r.payload into previous from nhur_private.receipts r
    where r.owner_id=account and r.operation_id=$1;
  if found then
    -- Receipts written before the registry hold the whole operation.
    if previous not in (receipt, operation) then
      raise exception 'Operation identifier reused' using errcode='22023';
    end if;
    return;
  end if;

  if registered.per_minute is not null then
    perform nhur_private.count_write(account, registered.kind, registered.per_minute);
  end if;
  insert into nhur_private.profiles(user_id) values(account) on conflict do nothing;
  execute format('select nhur_private.%I($1,$2)', 'op_'||registered.kind) using account, operation;
  insert into nhur_private.receipts(owner_id,operation_id,payload) values(account,operation_id,receipt);
end $$;

revoke all on function nhur_private.count_write(uuid,text,integer), nhur_private.apply_before_registry(uuid,jsonb)
  from public, anon, authenticated;
revoke all on function public.nhur_apply_operation(uuid,jsonb) from public, anon;
grant execute on function public.nhur_apply_operation(uuid,jsonb) to authenticated;
commit;
