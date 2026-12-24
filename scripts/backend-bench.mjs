import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

/** Every migration on an embedded PostgreSQL, with stand-ins for the parts of the hosted service that they use. */
export async function openBackend(people) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated;
    create schema auth; create table auth.users(id uuid primary key);
    create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id) on delete cascade, not_after timestamptz);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
    create function auth.jwt() returns jsonb language sql stable as $$
      select nullif(current_setting('request.jwt.claims',true),'')::jsonb $$;
    grant usage on schema auth to anon, authenticated;
    create schema realtime; create table realtime.sent(position serial, payload jsonb, event text, topic text);
    create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void
      language sql security definer as $$ insert into realtime.sent(payload,event,topic) values(payload,event,topic) $$;`);
  const migrations = new URL('../supabase/migrations/', import.meta.url);
  for (const file of (await readdir(migrations)).filter((name) => name.endsWith('.sql')).sort())
    await db.exec(await readFile(new URL(file, migrations), 'utf8'));
  for (const id of people) await db.query('insert into auth.users(id) values($1)', [id]);
  // The per-minute limits have their own test.
  await db.exec(`update nhur_private.operation_kinds set per_minute=1000 where per_minute is not null;
    drop trigger rate_limit_entry on nhur_private.entries; drop trigger rate_limit_report on nhur_private.reports;`);

  let current;
  const login = async (id) => {
    current = id;
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec('set role authenticated');
  };
  /** Runs one statement with full rights and goes back to the signed-in account. */
  const direct = async (sql, values) => {
    await db.exec('reset role');
    const { rows } = await db.query(sql, values);
    if (current) await login(current);
    return rows;
  };
  const push = (operation) => db.query('select public.nhur_apply_operation($1,$2)', [randomUUID(), operation]);
  const call = async (sql, values = []) => (await db.query(`select ${sql} as data`, values)).rows[0].data;
  return {
    db, login, direct, push, call,
    as: async (id, operation) => { await login(id); await push(operation); },
    denied: async (id, operation, code = '42501') => {
      await login(id);
      await assert.rejects(() => push(operation), { code });
    },
    snapshot: async (id) => { await login(id); return call('public.nhur_snapshot()'); },
    features: async (id) => { await login(id); return call('public.nhur_features()'); },
    history: async (id, conversation) => {
      await login(id);
      return (await call('public.nhur_channel_history($1)', [conversation])).messages;
    },
    sent: (topic) => direct('select event,payload from realtime.sent where topic=$1 order by position', [topic]),
    quiet: () => direct('delete from realtime.sent'),
    /** What the service does when someone who has just signed in leaves. */
    leave: async (id) => {
      const session = randomUUID();
      await direct('insert into auth.sessions(id,user_id) values($1,$2)', [session, id]);
      await login(id);
      await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({
        session_id: session, amr: [{ method: 'password', timestamp: Math.floor(Date.now() / 1000) }] })]);
      return db.query('select public.nhur_delete_account($1,true)', [id]);
    },
  };
}
