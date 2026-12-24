import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

test('conversations, live events and private files in PostgreSQL', async (t) => {
  const db = new PGlite();
  const [alice, bob, carol, dana] = [randomUUID(), randomUUID(), randomUUID(), randomUUID()].sort();
  const one = async (sql, args = []) => (await db.query(sql, args)).rows[0];
  const asAdmin = async (sql, args) => {
    await db.exec('reset role');
    return (await db.query(sql, args)).rows;
  };
  const login = async (account) => {
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [account]);
    await db.exec('set role authenticated');
  };
  const push = (operation, id = randomUUID()) =>
    db.query('select public.nhur_apply_operation($1,$2)', [id, operation]);
  const snapshot = async () => (await one('select public.nhur_snapshot() as data')).data;
  const history = async (channel, cursor, size = 50) =>
    (await one('select public.nhur_channel_history($1,$2,$3,$4) as data',
      [channel, cursor?.createdAt ?? null, cursor?.id ?? null, size])).data;
  const send = async (account, channelId, extra = {}) => {
    await login(account);
    const id = randomUUID();
    await push({ type: 'message', message: { id, channelId, authorId: account, body: 'Hola', ...extra } });
    return id;
  };
  const read = async (id, channel = 'plaza') => (await history(channel)).messages.find((m) => m.id === id);
  const events = async (topic) => {
    const rows = await asAdmin('delete from realtime.sent where $1::text is null or topic=$1 returning *', [topic ?? null]);
    return rows.sort((a, b) => a.position - b.position);
  };
  const access = async (topic, publishing = false) =>
    (await one('select public.nhur_topic_access($1,$2) as ok', [topic, publishing])).ok;

  try {
    // Stand-ins with the signatures of the hosted schemas.
    await db.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon, authenticated;
      create schema realtime;
      create table realtime.sent(position serial, payload jsonb, event text, topic text, private boolean);
      create table realtime.messages(topic text, extension text, event text);
      alter table realtime.messages enable row level security;
      create function realtime.topic() returns text language sql stable as $$
        select nullif(current_setting('realtime.topic',true),'') $$;
      create function realtime.send(payload jsonb, event text, topic text, private boolean default true)
        returns void language sql as $$
        insert into realtime.sent(payload,event,topic,private) values(payload,event,topic,private) $$;
      grant usage on schema realtime to authenticated;
      grant select, insert on realtime.messages to authenticated;
      create schema storage;
      create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint);
      create table storage.objects(bucket_id text, name text, metadata jsonb, primary key(bucket_id,name));
      alter table storage.objects enable row level security;
      grant usage on schema storage to authenticated;
      grant select, insert, delete on storage.objects to authenticated;`);
    const migrations = new URL('../supabase/migrations/', import.meta.url);
    for (const file of (await readdir(migrations)).filter((name) => name.endsWith('.sql')).sort())
      await db.exec(await readFile(new URL(file, migrations), 'utf8'));
    for (const id of [alice, bob, carol, dana]) await db.query('insert into auth.users(id) values($1)', [id]);
    await db.query(`insert into nhur_private.spaces(id,owner_id,name,category,art,accent,visibility)
      values('villa',$1,'Villa','Rol','role','violet','private')`, [alice]);
    await db.exec(`insert into nhur_private.channels(id,space_id,name) values('plaza','villa','Plaza'),('taberna','villa','Taberna')`);
    for (const id of [alice, bob, carol])
      await db.query("insert into nhur_private.memberships(user_id,space_id) values($1,'villa')", [id]);

    await t.test('a registered operation runs once, keeps only a digest and never reaches unknown functions', async () => {
      await login(bob);
      const message = { id: randomUUID(), channelId: 'plaza', authorId: bob, body: 'Texto privado' };
      const receipt = randomUUID();
      await push({ type: 'message', message }, receipt);
      await push({ type: 'message', message }, receipt);
      await assert.rejects(() => push({ type: 'message', message: { ...message, body: 'Otro' } }, receipt), /reused/);
      await assert.rejects(() => push({ type: 'message_react); drop table x; --' }), /Unknown operation/);
      await assert.rejects(() => push({ type: 'message_edit', messageId: message.id, body: 'x'.repeat(60001) }), /Invalid operation/);
      await assert.rejects(() => db.query('select nhur_private.op_message($1,$2)', [bob, {}]), /permission denied/);
      const [stored] = await asAdmin('select payload from nhur_private.receipts where operation_id=$1', [receipt]);
      assert.deepEqual(Object.keys(stored.payload).sort(), ['digest', 'type']);
      await db.exec('set role anon');
      await assert.rejects(() => push({ type: 'message', message }), /permission denied/);
    });

    await t.test('the per-minute limit of the registry counts accepted operations only', async () => {
      const id = await send(bob, 'plaza');
      await asAdmin("update nhur_private.operation_kinds set per_minute=2 where kind='message_react'");
      await login(bob);
      const react = (emoji, on = true) => push({ type: 'message_react', messageId: id, emoji, on });
      const receipt = randomUUID();
      await push({ type: 'message_react', messageId: id, emoji: '🔥', on: true }, receipt);
      await push({ type: 'message_react', messageId: id, emoji: '🔥', on: true }, receipt);
      await assert.rejects(() => react('texto'), /Invalid reaction/);
      await react('✨');
      await assert.rejects(() => react('👀'), { code: 'PT429' });
      await asAdmin("update nhur_private.operation_kinds set per_minute=120 where kind='message_react'");
    });

    await t.test('an installation sets its own limits', async () => {
      await asAdmin("insert into nhur_private.write_limits values('message',1)");
      await asAdmin('delete from nhur_private.write_windows');
      await send(bob, 'plaza');
      await assert.rejects(() => send(bob, 'plaza'), { code: 'PT429' });
      await asAdmin('delete from nhur_private.write_limits');
      await send(bob, 'plaza');
      await asAdmin('delete from nhur_private.write_windows');
    });

    await t.test('messages carry kind, reply and mentions; the server ignores a forged quote', async () => {
      const long = 'a'.repeat(4000);
      const first = await send(alice, 'plaza', { body: long, kind: 'narration' });
      assert.equal((await read(first)).body.length, 4000);
      await assert.rejects(() => send(alice, 'plaza', { body: long + 'a' }), /Text length invalid/);
      await assert.rejects(() => send(alice, 'plaza', { kind: 'system' }), /Invalid message kind/);
      const reply = await send(bob, 'plaza', {
        replyTo: { id: first, authorName: 'FALSO', preview: 'FALSO' }, mentions: [alice, dana, 'nadie'],
      });
      const stored = await read(reply);
      assert.equal(stored.replyTo.authorName, 'Explorador');
      assert.equal(stored.replyTo.preview, long.slice(0, 160));
      assert.deepEqual(stored.mentions, [alice]);
      assert.equal('kind' in stored, false);
      const dressed = await send(bob, 'plaza', { bubble: 'bubble-ember' });
      assert.equal((await read(dressed)).bubble, 'bubble-ember');
      await assert.rejects(() => send(bob, 'plaza', { bubble: 'url(javascript:0)' }), { code: '22023' });
      const elsewhere = await send(bob, 'taberna', { replyTo: { id: first, authorName: '', preview: '' } });
      assert.equal((await read(elsewhere, 'taberna')).replyTo, undefined);
      assert.deepEqual((await snapshot()).messages.find((m) => m.id === reply), stored);
    });

    await t.test('dice are rolled by the server', async () => {
      const id = await send(bob, 'plaza', {
        kind: 'roll', body: 'He sacado 999',
        roll: { formula: '3D6 + 2', dice: [6, 6, 6], sides: 6, modifier: 2, total: 999, label: 'Ataque' },
      });
      const { roll, body } = await read(id);
      assert.equal(roll.formula, '3d6+2');
      assert.equal(roll.dice.length, 3);
      assert.ok(roll.dice.every((value) => Number.isInteger(value) && value >= 1 && value <= 6));
      assert.equal(roll.total, roll.dice.reduce((sum, value) => sum + value, 2));
      assert.equal(body, `Ataque · 3d6+2 = ${roll.total}`);
      for (const formula of ['0d6', '101d6', '1d1', '1d6+1d6', 'nada'])
        await assert.rejects(() => send(bob, 'plaza', { kind: 'roll', roll: { formula } }), /Invalid dice formula/);
      await assert.rejects(() => push({ type: 'message_edit', messageId: id, body: 'He sacado 18' }), /cannot be edited/);
    });

    await t.test('a Mask must belong to the account and to the Space', async () => {
      const mine = randomUUID(), other = randomUUID();
      await asAdmin(`insert into nhur_private.masks(id,owner_id,space_id,name,color)
        values($1,$2,'villa','Bruna','#aa3355'),($3,$4,'villa','Ajena','#aa3355')`, [mine, bob, other, carol]);
      const id = await send(bob, 'plaza', { mask: { id: mine, name: 'FALSO', avatar: null, color: '#000000' } });
      const spoken = await read(id);
      assert.deepEqual(spoken.mask, { id: mine, name: 'Bruna', avatar: null, color: '#aa3355' });
      assert.equal(spoken.authorId, bob);
      await assert.rejects(() => send(bob, 'plaza', { mask: { id: other } }), /Mask/);
    });

    await t.test('people edit and delete their own messages; moderation deletes and pins', async () => {
      const id = await send(bob, 'plaza', { body: 'Original' });
      await push({ type: 'message_edit', messageId: id, body: 'Corregido', at: '2000-01-01' });
      const edited = await read(id);
      assert.equal(edited.body, 'Corregido');
      assert.ok(edited.editedAt >= edited.createdAt);
      const pin = { type: 'message_pin', channelId: 'plaza', messageId: id, on: true };
      await assert.rejects(() => push(pin), /Permission required/);
      await login(carol);
      await assert.rejects(() => push({ type: 'message_edit', messageId: id, body: 'Ajeno' }), /cannot be edited/);
      await assert.rejects(() => push({ type: 'message_delete', messageId: id }), /Permission required/);
      await push({ type: 'message_react', messageId: id, emoji: '❤️', on: true });
      assert.deepEqual((await read(id)).reactions, { '❤️': [carol] });
      await login(alice);
      await push(pin);
      await push(pin);
      const [{ pins }] = await asAdmin('select nhur_private.pins_json($1) as pins', [bob]);
      assert.deepEqual(pins.map((p) => [p.channelId, p.messageId, p.pinnedBy]), [['plaza', id, alice]]);
      const quoting = await send(bob, 'plaza', { replyTo: { id } });
      await login(alice);
      await push({ type: 'message_delete', messageId: id });
      const gone = await read(id);
      assert.equal(gone.body, '');
      assert.ok(gone.deletedAt);
      assert.equal(gone.deletedBy, 'team');
      assert.equal(gone.reactions, undefined);
      assert.equal((await read(quoting)).replyTo.preview, 'Mensaje eliminado');
      await assert.rejects(() => push({ type: 'message_react', messageId: id, emoji: '🔥', on: true }), /unavailable/);
      assert.deepEqual((await asAdmin('select nhur_private.pins_json($1) as pins', [bob]))[0].pins, []);
      await login(bob);
      await push({ type: 'message_delete', messageId: quoting });
      assert.equal('deletedBy' in (await read(quoting)), false);
    });

    await t.test('a reported message reaches moderation with its text until someone decides', async () => {
      const queue = async (account) => {
        await login(account);
        return (await one('select public.nhur_features() as data')).data.memberReports;
      };
      const report = (messageId) => ({ type: 'message_report', id: randomUUID(), messageId, reason: 'Es acoso', at: '2000-01-01' });
      const id = await send(bob, 'plaza', { body: 'Algo feo' });
      await assert.rejects(() => push(report(id)), { code: '22023' });
      await login(dana);
      await assert.rejects(() => push(report(id)), { code: '42501' });
      await login(carol);
      await push({ type: 'block', userId: bob });
      await events();
      const sent = report(id), receipt = randomUUID();
      await push(sent, receipt);
      await push(sent, receipt);
      await push(report(id));
      assert.deepEqual((await events()).map((event) => [event.topic, event.event, event.payload]), [['user:' + alice, 'refresh', {}]]);
      await login(carol);
      await push({ type: 'unblock', userId: bob });
      for (const account of [bob, carol, dana]) assert.deepEqual(await queue(account), []);
      await login(bob);
      await push({ type: 'message_delete', messageId: id });
      const [seen, ...others] = await queue(alice);
      assert.deepEqual(others, []);
      assert.deepEqual([seen.messageId, seen.channelId, seen.userId, seen.excerpt], [id, 'plaza', bob, 'Algo feo']);
      const resolve = { type: 'report_resolve', reportId: seen.id, outcome: 'acted', note: '', at: '2000-01-01' };
      await login(carol);
      await assert.rejects(() => push(resolve), { code: '42501' });
      await login(alice);
      await push(resolve);
      const [closed] = await queue(alice);
      assert.deepEqual([closed.resolution.outcome, closed.resolution.actorId, closed.excerpt], ['acted', alice, undefined]);
      const [row] = await asAdmin('select excerpt from nhur_private.conduct_reports where id=$1', [seen.id]);
      assert.equal(row.excerpt, null);
    });

    await t.test('history pages meet without gaps or repeats, even inside one millisecond', async () => {
      await asAdmin(`insert into nhur_private.messages(id,channel_id,author_id,author_name,body,created_at)
        select gen_random_uuid(),'taberna',$1,'Bob','n'||i,'2026-01-01T00:00:00Z'::timestamptz+(i/3)*interval '1 millisecond'
        from generate_series(1,25) i`, [bob]);
      await login(carol);
      const all = (await history('taberna', null, 100)).messages;
      const seen = [];
      let cursor = null, page;
      do {
        page = await history('taberna', cursor, 7);
        seen.unshift(...page.messages);
        cursor = page.messages[0];
      } while (page.hasOlder);
      assert.deepEqual(seen, all);
      assert.equal(new Set(seen.map((m) => m.id)).size, all.length);
      await login(dana);
      await assert.rejects(() => history('taberna'), /unavailable/);
    });

    await t.test('directs share reactions, replies, edits, deletion and history', async () => {
      await login(carol);
      await push({ type: 'direct_policy', policy: 'shared' });
      await login(bob);
      const direct = async (peerId, body, extra = {}) => {
        const messageId = randomUUID();
        await push({ type: 'direct_message', peerId, messageId, body, createdAt: '2000-01-01', ...extra });
        return 'dmmsg:' + messageId;
      };
      const id = await direct(carol, 'Secreto');
      await login(carol);
      await push({ type: 'message_react', messageId: id, emoji: '🔥', on: true });
      await push({ type: 'message_pin', channelId: 'dm:' + bob, messageId: id, on: true });
      const answer = await direct(bob, 'Respuesta', { replyTo: { id } });
      await assert.rejects(() => push({ type: 'message_edit', messageId: id, body: 'Ajeno' }), /cannot be edited/);
      await login(bob);
      let page = await history('dm:' + carol);
      assert.deepEqual(page.messages.map((m) => m.id), [id, answer]);
      assert.deepEqual(page.messages[0].reactions, { '🔥': [carol] });
      assert.equal(page.messages[1].replyTo.preview, 'Secreto');
      assert.deepEqual((await history('dm:' + carol, page.messages[1], 1)).messages.map((m) => m.id), [id]);
      await push({ type: 'message_edit', messageId: id, body: 'Cambio' });
      await push({ type: 'message_delete', messageId: id });
      await login(carol);
      page = await history('dm:' + bob);
      assert.equal(page.messages[0].body, '');
      assert.equal(page.messages[1].replyTo.preview, 'Mensaje eliminado');
      await login(alice);
      assert.deepEqual((await history('dm:' + bob)).messages, []);
      await assert.rejects(() => push({ type: 'message_react', messageId: answer, emoji: '🔥', on: true }), /unavailable/);
    });

    await t.test('a direct carries mentions, dice and only files registered for it', async () => {
      const file = randomUUID();
      const body = (id) => '[nhur:media]' + JSON.stringify({ kind: 'image', id, name: 'a.png', mime: 'image/png', size: 9 });
      const say = (peerId, extra) => push({ type: 'direct_message', peerId, messageId: randomUUID(), createdAt: '2000-01-01', ...extra });
      const register = (id, place) => db.query('select public.nhur_media_register($1,$2,$3,$4)', [id, 'image/png', 9, place]);
      const shared = randomUUID();
      await login(bob);
      await register(file, { userId: carol });
      await register(shared, { channelId: 'plaza' });
      await say(carol, { body: 'Mira', mentions: [carol, dana], bubble: 'bubble-orbit' });
      await say(carol, { body: 'x', kind: 'roll', roll: { formula: '2d6+1' } });
      await say(carol, { body: '[nhur:sticker]ghost' });
      await say(carol, { body: body(file) });
      for (const refused of [body(shared), body(randomUUID()), '[nhur:chat:v1]{}'])
        await assert.rejects(() => say(carol, { body: refused }), { code: '22023' });
      const { messages } = await history('dm:' + carol);
      const [mention, roll, , picture] = messages.slice(-4);
      assert.deepEqual([mention.mentions, mention.bubble], [[carol], 'bubble-orbit']);
      assert.equal(roll.roll.dice.length, 2);
      assert.equal(picture.body, body(file));
      await assert.rejects(() => push({ type: 'message_edit', messageId: mention.id, body: body(file) }), /Plain text/);
      await login(carol);
      await assert.rejects(() => say(bob, { body: body(file) }), /Plain text/);
    });

    await t.test('every change is announced on a private topic with the text each reader may see', async () => {
      await events();
      const id = await send(bob, 'plaza', { body: 'En directo' });
      await push({ type: 'message_edit', messageId: id, body: 'Editado' });
      await push({ type: 'message_react', messageId: id, emoji: '🔥', on: true });
      await push({ type: 'message_react', messageId: id, emoji: '🔥', on: false });
      await login(alice);
      await push({ type: 'message_pin', channelId: 'plaza', messageId: id, on: true });
      await login(bob);
      await push({ type: 'message_delete', messageId: id });
      const sent = await events('channel:plaza');
      assert.ok(sent.every((event) => event.private));
      assert.deepEqual(sent.map((event) => event.event),
        ['message', 'message_patch', 'message_patch', 'message_patch', 'feature', 'message_patch', 'feature']);
      assert.equal(sent[0].payload.message.body, 'En directo');
      assert.equal(sent[1].payload.patch.body, 'Editado');
      assert.deepEqual(sent[2].payload.patch, { reactions: { '🔥': [bob] } });
      assert.deepEqual(sent[3].payload.patch, { reactions: {} });
      assert.equal(sent[4].payload.upsert.pins[0].channelId, 'plaza');
      assert.ok(sent[5].payload.patch.deletedAt);
      assert.deepEqual(sent[6].payload.remove, { pins: [id] });

      await login(bob);
      await push({ type: 'direct_message', peerId: carol, messageId: randomUUID(), body: 'Aparte', createdAt: '2000-01-01' });
      assert.equal((await events('user:' + bob)).at(-1).payload.message.channelId, 'dm:' + carol);
      assert.equal((await events('user:' + carol)).at(-1).payload.message.channelId, 'dm:' + bob);

      await push({ type: 'block', userId: carol });
      assert.deepEqual((await events('user:' + carol)).map((event) => event.event), ['refresh']);
      await send(bob, 'plaza', { body: 'Carol no debe leerlo' });
      const hidden = await events('channel:plaza');
      assert.deepEqual(hidden.map((event) => [event.event, event.payload]), [['refresh', {}]]);
      await login(bob);
      await push({ type: 'unblock', userId: carol });
    });

    await t.test('topics follow membership, and clients can only publish typing and presence', async () => {
      const typing = `typing:dm:${[bob, carol].sort().join(':')}`;
      await login(bob);
      for (const topic of ['user:' + bob, 'space:villa', 'channel:plaza', 'typing:plaza', typing])
        assert.equal(await access(topic), true, topic);
      for (const topic of ['user:' + alice, 'channel:nada', 'space:', 'otro:plaza'])
        assert.equal(await access(topic), false, topic);
      await login(alice);
      assert.equal(await access(typing), false);
      await login(dana);
      for (const topic of ['space:villa', 'channel:plaza', 'typing:plaza']) assert.equal(await access(topic), false, topic);
      await login(bob);
      const publish = async (topic, extension) => {
        await db.query("select set_config('realtime.topic',$1,false)", [topic]);
        await db.query('insert into realtime.messages(topic,extension) values($1,$2)', [topic, extension]);
      };
      await publish('typing:plaza', 'broadcast');
      await publish('space:villa', 'presence');
      for (const [topic, extension] of [['channel:plaza', 'broadcast'], ['space:villa', 'broadcast'], ['user:' + bob, 'broadcast']])
        await assert.rejects(() => publish(topic, extension), /row-level security/, topic);
    });

    await t.test('a file is readable only where it is shown', async () => {
      const register = (id, place, size = 1000) =>
        db.query('select public.nhur_media_register($1,$2,$3,$4)', [id, 'image/png', size, place]);
      const grant = async (id) => (await one('select public.nhur_media_grant($1) as ok', [id])).ok;
      const upload = (path) => db.query("insert into storage.objects(bucket_id,name) values('media',$1)", [path]);
      const visible = async () => (await db.query('select name from storage.objects')).rows.map((row) => row.name).sort();
      const [inChannel, inDirect, everywhere] = [randomUUID(), randomUUID(), randomUUID()];
      await login(bob);
      await assert.rejects(() => upload(`${bob}/${inChannel}`), /row-level security/);
      await register(inChannel, { channelId: 'plaza' });
      await register(inChannel, { channelId: 'plaza' });
      await register(inDirect, { userId: carol });
      await register(everywhere, {});
      await assert.rejects(() => register(randomUUID(), {}, 10485761), /check constraint/);
      await assert.rejects(() => register(randomUUID(), { userId: dana }), /Place unavailable/);
      await assert.rejects(() => upload(`${alice}/${inChannel}`), /row-level security/);
      for (const id of [inChannel, inDirect, everywhere]) await upload(`${bob}/${id}`);
      const expected = [[alice, [inChannel, everywhere]], [carol, [inChannel, inDirect, everywhere]], [dana, [everywhere]]];
      for (const [account, ids] of expected) {
        await login(account);
        assert.deepEqual(await visible(), ids.map((id) => `${bob}/${id}`).sort());
        assert.equal(await grant(inDirect), ids.includes(inDirect));
        const { paths } = await one('select public.nhur_media_paths($1) as paths', [[inChannel, inDirect, everywhere]]);
        assert.deepEqual(Object.keys(paths).sort(), [...ids].sort());
      }
      await db.query('delete from storage.objects');
      await db.query('select public.nhur_media_discard($1)', [everywhere]);
      assert.equal(await grant(everywhere), true);
      await login(bob);
      assert.equal((await visible()).length, 3);
      await db.query('delete from storage.objects where name=$1', [`${bob}/${everywhere}`]);
      await db.query('select public.nhur_media_discard($1)', [everywhere]);
      assert.equal(await grant(everywhere), false);
      const [bucket] = await asAdmin("select public, file_size_limit from storage.buckets where id='media'");
      assert.deepEqual(bucket, { public: false, file_size_limit: 10485760 });
    });

    await t.test('a private group belongs to its people and never opens a way to a stranger', async () => {
      const [olga, luis, nora, ivan] = Array.from({ length: 4 }, randomUUID);
      for (const id of [olga, luis, nora, ivan]) await asAdmin('insert into auth.users(id) values($1)', [id]);
      for (const id of [olga, luis, nora]) await asAdmin("insert into nhur_private.memberships(user_id,space_id) values($1,'villa')", [id]);
      const as = async (id, operation) => { await login(id); await push(operation); };
      const denied = async (id, operation, code = '42501') => { await login(id); await assert.rejects(() => push(operation), { code }); };
      const groups = async (id) => { await login(id); return (await one('select public.nhur_features() as data')).data.conversations; };
      const group = randomUUID();
      const save = (memberIds, name = 'La mesa') => ({ type: 'group_save', group: { id: group, name, memberIds } });

      await denied(olga, save([luis, nora]));
      for (const id of [luis, nora, ivan]) await as(id, { type: 'direct_policy', policy: 'shared' });
      await denied(olga, save([luis, ivan]));
      await denied(olga, save([luis]), '22023');
      await denied(olga, save(Array.from({ length: 31 }, randomUUID)), '22023');
      await as(olga, save([nora, luis, olga]));
      const [seen, ...others] = await groups(luis);
      assert.deepEqual([seen.name, seen.ownerId, seen.participantIds, seen.spaceId, others.length], ['La mesa', olga, [olga, nora, luis], null, 0]);
      assert.deepEqual(await groups(ivan), []);
      await login(luis);
      const copy = await snapshot();
      assert.equal(copy.channels.some((channel) => channel.id === group), false);
      // Its people have a name, even those one cannot write to.
      assert.equal(copy.directContacts.find((contact) => contact.userId === olga).canSend, false);

      await events();
      const id = await send(luis, group, { body: 'Hola, mesa', mentions: [olga, ivan] });
      const told = await events();
      assert.deepEqual(told.map((row) => row.topic).sort(), [luis, nora, olga].map((person) => 'user:' + person).sort());
      assert.deepEqual([...new Set(told.map((row) => row.event))], ['direct']);
      assert.deepEqual((await read(id, group)).mentions, [olga]);
      await as(nora, { type: 'message_react', messageId: id, emoji: '❤️', on: true });
      assert.equal((await events('user:' + olga)).at(-1).payload.message.reactions['❤️'].length, 1);
      assert.deepEqual([await access('channel:' + group), await access('typing:' + group, true)], [true, true]);
      await denied(luis, { type: 'message_pin', channelId: group, messageId: id, on: true });
      await as(olga, { type: 'message_pin', channelId: group, messageId: id, on: true });
      await login(ivan);
      assert.deepEqual([await access('channel:' + group), await access('typing:' + group, true)], [false, false]);
      await assert.rejects(() => history(group), { code: '42501' });
      await assert.rejects(() => send(ivan, group), { code: '42501' });
      await assert.rejects(() => send(luis, group, { mask: { id: randomUUID() } }), { code: '42501' });

      await as(nora, { type: 'block', userId: luis });
      await events();
      const unseen = await send(luis, group, { body: 'Nora no lo lee' });
      assert.deepEqual((await events()).map((row) => row.topic).sort(), [luis, olga].map((person) => 'user:' + person).sort());
      await login(nora);
      assert.equal(await read(unseen, group), undefined);

      await denied(luis, save([olga, nora], 'Mía'));
      await as(olga, save([luis], 'La mesa pequeña'));
      assert.deepEqual([(await groups(nora)).length, (await groups(luis))[0].name], [0, 'La mesa pequeña']);
      await as(nora, { type: 'direct_policy', policy: 'closed' });
      await denied(olga, save([luis, nora]));

      // The next in line keeps it, and with the last person goes what was said.
      await as(olga, { type: 'group_leave', groupId: group });
      assert.deepEqual([(await groups(olga)).length, (await groups(luis))[0].ownerId], [0, luis]);
      assert.equal((await read(id, group)).body, 'Hola, mesa');
      await as(luis, save([], 'Solo yo'));
      await asAdmin('delete from auth.users where id=$1', [luis]);
      assert.deepEqual(await asAdmin('select 1 from nhur_private.messages where channel_id=$1', [group]), []);
      assert.deepEqual(await asAdmin('select 1 from nhur_private.channels where id=$1', [group]), []);
    });
  } finally {
    await db.close();
  }
});
