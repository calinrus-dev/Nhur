import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

test('moderators review only reports in their server-assigned scope', async () => {
  const db = new PGlite();
  const operator = randomUUID(), owner = randomUUID(), author = randomUUID(), reporter = randomUUID();
  const localEntry = randomUUID(), globalEntry = randomUUID();
  const localReport = randomUUID(), otherLocalReport = randomUUID(), globalReport = randomUUID();
  const login = async (id) => {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec('set role authenticated');
  };
  const push = (operation) => db.query('select public.nhur_apply_operation($1,$2)', [randomUUID(), operation]);
  const queue = async () => (await db.query('select public.nhur_report_queue() as queue')).rows[0].queue;
  const review = (id, outcome, note) => db.query('select public.nhur_review_report($1,$2,$3)', [id, outcome, note]);
  const visible = async () => (await db.query('select public.nhur_snapshot() as data')).rows[0].data.entries;

  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon, authenticated;`);
    const migrations = new URL('../supabase/migrations/', import.meta.url);
    for (const file of (await readdir(migrations)).filter(f => f.endsWith('.sql')).sort())
      await db.exec(await readFile(new URL(file, migrations), 'utf8'));

    for (const id of [operator, owner, author, reporter])
      await db.query('insert into auth.users(id) values ($1)', [id]);
    await db.query('insert into nhur_private.report_operators(user_id) values ($1)', [operator]);
    await db.query(`insert into nhur_private.spaces(id,name,category,art,accent,owner_id)
      values ('local','Entorno local','Arte','pixel','cyan',$1)`, [owner]);
    for (const id of [owner, author])
      await db.query("insert into nhur_private.memberships(user_id,space_id) values ($1,'local')", [id]);

    await login(author);
    for (const [id, spaceId] of [[localEntry, 'local'], [globalEntry, null]])
      await push({ type: 'entry', entry: { id, spaceId, authorId: author, title: 'Título', body: 'Cuerpo' } });
    await login(reporter);
    for (const [id, entryId] of [[localReport, localEntry], [globalReport, globalEntry]])
      await push({ type: 'report', report: { id, entryId, reason: 'Revisar' } });
    assert.equal(await queue(), null);
    await assert.rejects(() => push({ type: 'report', report: { id: randomUUID(), entryId: localEntry, reason: 'Duplicado' } }), { code: '22023' });
    await assert.rejects(() => review(localReport, 'hide', 'Prueba'), { code: '42501' });
    await login(operator);
    await push({ type: 'report', report: { id: otherLocalReport, entryId: localEntry, reason: 'Segunda denuncia' } });

    await login(owner);
    const localQueue = await queue();
    assert.deepEqual(new Set(localQueue.open.map(r => r.id)), new Set([localReport, otherLocalReport]));
    assert.equal(localQueue.open[0].body, 'Cuerpo');
    assert.equal('reporterId' in localQueue.open[0], false);
    await assert.rejects(() => review(globalReport, 'hide', 'Prueba'), { code: '42501' });
    await assert.rejects(() => review(localReport, 'hide', ' '), { code: '22023' });
    await review(localReport, 'hide', 'Incumple las normas');
    await review(localReport, 'hide', 'Incumple las normas');
    const closed = await queue();
    assert.equal(closed.open.length, 0);
    assert.equal(closed.history.length, 1);
    assert.equal(closed.history[0].outcome, 'hide');
    assert.equal(closed.history[0].note, 'Incumple las normas');
    await assert.rejects(() => review(localReport, 'dismiss', 'Cambio'), { code: '55000' });
    await assert.rejects(() => review(otherLocalReport, 'hide', 'Otra decisión'), { code: '55000' });

    await login(operator);
    assert.deepEqual((await queue()).open.map(r => r.id), [globalReport]);
    await review(globalReport, 'dismiss', 'Contenido permitido');
    assert.equal((await queue()).history.length, 2);
    await db.exec('reset role');
    const decision = (await db.query('select actor_id from nhur_private.report_decisions where report_id=$1', [localReport])).rows[0];
    assert.equal(decision.actor_id, owner);
    const relatedReport = (await db.query('select status, reason from nhur_private.reports where id=$1', [otherLocalReport])).rows[0];
    assert.deepEqual(relatedReport, { status: 'resolved', reason: 'Segunda denuncia' });

    // Older open reports remain reachable as the first page is processed.
    for (let index = 0; index < 21; index++) {
      const account = randomUUID();
      await db.query('insert into auth.users(id) values ($1)', [account]);
      await db.query("insert into nhur_private.reports(id,reporter_id,entry_id,reason) values ($1,$2,$3,'Revisar')", [randomUUID(), account, globalEntry]);
    }
    await login(operator);
    const page = await queue();
    assert.equal(page.open.length, 20);
    await review(page.open[0].id, 'dismiss', 'Revisado');
    assert.equal((await queue()).open.length, 20);
    await db.exec('reset role');
    await db.query("delete from nhur_private.memberships where user_id=$1 and space_id='local'", [owner]);
    await db.query('delete from auth.users where id=$1', [reporter]);
    await login(owner);
    assert.equal(await queue(), null);
    await login(operator);
    assert.ok((await queue()).history.some(r => r.note === 'Incumple las normas'));
    await db.exec('reset role');
    await db.query('delete from nhur_private.report_operators where user_id=$1', [operator]);
    await login(operator);
    assert.equal(await queue(), null);
    await assert.rejects(() => review(page.open[1].id, 'hide', 'Revisión'), { code: '42501' });
    await login(author);
    // Its author keeps seeing a hidden Entry, marked as such. Nobody else does.
    assert.deepEqual(new Map((await visible()).map((e) => [e.id, e.reviewStatus])), new Map([[globalEntry, undefined], [localEntry, 'hidden']]));
    await login(operator);
    assert.deepEqual((await visible()).map((e) => e.id), [globalEntry]);
    await login(author);
    await assert.rejects(() => push({ type: 'report', report: { id: randomUUID(), entryId: localEntry, reason: 'Antiguo' } }), { code: '42501' });
    await assert.rejects(() => db.query('select * from nhur_private.report_decisions'), { code: '42501' });
    await db.exec('reset role; set role anon');
    await assert.rejects(queue, { code: '42501' });
    await assert.rejects(() => review(globalReport, 'hide', 'Prueba'), { code: '42501' });
  } finally {
    await db.close();
  }
});
