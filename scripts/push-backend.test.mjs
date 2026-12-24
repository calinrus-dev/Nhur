import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { openBackend } from './backend-bench.mjs';

test('push: who is told with the app closed, what it says and which devices count', async (t) => {
  const accounts = Array.from({ length: 7 }, randomUUID);
  const [owner, mod, ana, beto, teen, kid, outsider] = accounts;
  const space = randomUUID(), general = randomUUID(), closed = randomUUID(), other = randomUUID(), attic = randomUUID();
  const { db, login, direct, as } = await openBackend(accounts);
  // Stand-in of pg_net: what would leave, and what the service answers.
  await db.exec(`create schema net; create table net.sent(id bigserial primary key, url text, body jsonb);
    create table net._http_response(id bigint, status_code integer, content text);
    create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}',
      headers jsonb default '{"Content-Type": "application/json"}', timeout_milliseconds integer default 5000) returns bigint
      language sql as $$ insert into net.sent(url,body) values(url,body) returning id $$;`);

  const at = new Date().toISOString();
  const names = { owner: 'Olga', mod: 'Mod', ana: 'Ana', beto: 'Beto', teen: 'Teo', kid: 'Kai' };
  const mark = (age, ...reasons) => ({ age, reasons });
  const SECRET = 'El tesoro está en el faro';
  const say = (authorId, extra = {}) => ({ type: 'message', message: { id: randomUUID(), channelId: general, authorId, body: SECRET, createdAt: at, ...extra } });
  const write = (peerId, extra = {}) => ({ type: 'direct_message', peerId, messageId: randomUUID(), body: SECRET, createdAt: at, ...extra });
  const quote = (item) => ({ replyTo: { id: item.message.id, authorName: '', preview: '' } });
  const comment = (authorId, target, targetId, parentId = null, spaceId = space) => ({ type: 'comment_save', comment: {
    id: randomUUID(), target, targetId, spaceId, parentId, authorId, authorName: 'X', body: SECRET, createdAt: at, likes: [] } });
  const entry = (authorId, extra = {}) => ({ type: 'entry', entry: { id: randomUUID(), spaceId: space, channelId: null, authorId, title: 'Título', body: 'Cuerpo', art: null, ...extra } });
  const measure = (targetId, kind, extra = {}) => ({ type: 'measure_apply', at, measure: { id: randomUUID(), spaceId: space, targetId, kind,
    ruleId: null, reason: 'Un insulto a Beto', expiresAt: null, content: null, reportId: null, heldId: null, ...extra } });
  /** A time zone where it is about that hour now. */
  const zoneAt = (hour) => {
    const offset = (hour - new Date().getUTCHours() + 36) % 24 - 12;
    return offset ? `Etc/GMT${offset > 0 ? '-' : '+'}${Math.abs(offset)}` : 'UTC';
  };
  const DAY = zoneAt(14), NIGHT = zoneAt(3);

  const register = async (id, device, session) => {
    await login(id);
    await db.query("select set_config('request.jwt.claims',$1,false)", [JSON.stringify({ session_id: session })]);
    await db.query('select public.nhur_push_register($1)', [{ platform: 'android', timeZone: DAY, muted: [], ...device }]);
  };
  /** Signs an account in on a phone that takes notices. */
  const phone = async (id, device = {}) => {
    const session = randomUUID(), own = { token: `ExponentPushToken[${randomUUID()}]`, ...device };
    await direct('insert into auth.sessions(id,user_id) values($1,$2)', [session, id]);
    await register(id, own, session);
    return { token: own.token, session, change: (next) => register(id, { ...own, ...next }, session) };
  };
  /** What has left since the last time, one row for each device. */
  const left = async () => (await direct('with gone as (delete from net.sent returning *) select id,url,body from gone order by id'))
    .flatMap((row) => { assert.equal(row.url, 'https://exp.host/--/api/v2/push/send'); return row.body.map((notice) => ({ request: row.id, ...notice })); });
  const nobody = async (id, operation, why) => { await as(id, operation); assert.deepEqual(await left(), [], why); };

  try {
    await as(owner, { type: 'create_space', generalChannelId: general, space: { id: space, name: 'Faro', category: 'Rol', description: 'Un faro', art: 'role', rules: [], visibility: 'public' } });
    await as(owner, { type: 'create_space', generalChannelId: attic, space: { id: other, name: 'Taller', category: 'Rol', description: 'Un taller', art: 'role', rules: [], visibility: 'private' } });
    await as(owner, { type: 'create_channel', channel: { id: closed, spaceId: space, name: 'Equipo', description: '' } });
    await as(owner, { type: 'channel_update', channelId: closed, patch: { access: 'invite' } });
    for (const [key, id] of Object.entries({ owner, mod, ana, beto, teen, kid })) {
      await as(id, { type: 'profile', profile: { name: names[key], bio: '', interests: '', avatar: '', identities: {} } });
      if (id !== owner) await as(id, { type: 'join', spaceId: space });
    }
    await as(owner, { type: 'role_assign', spaceId: space, roleId: 'moderator', userId: mod, on: true });
    const born = (years) => `${new Date().getUTCFullYear() - years}-01-01`;
    for (const [id, years] of [[owner, 40], [ana, 30], [beto, 30], [teen, 16], [kid, 15]]) await as(id, { type: 'age_declare', birthDate: born(years), at });
    for (const id of [ana, beto]) await as(id, { type: 'direct_policy', policy: 'shared' });
    // Minors only talk with who they already know.
    for (const id of [teen, kid]) await direct('insert into nhur_private.direct_threads(first_user,second_user,last_at) values(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),now())', [id, beto]);

    await t.test('a phone belongs to whoever signed in there last, and nobody else changes it', async () => {
      const mine = await phone(ana);
      const rows = () => direct('select user_id,muted from nhur_private.push_devices');
      for (const wrong of [{ token: 'https://a.es' }, { token: 'ExponentPushToken[a] b' }, { platform: 'web' }, { timeZone: 'Marte/Olympus' }, { muted: 'dm' }, { url: 'x' }])
        await assert.rejects(() => mine.change(wrong), { code: '22023' }, JSON.stringify(wrong));
      await login(beto);
      await db.query('select public.nhur_push_discard($1)', [mine.token]);
      assert.deepEqual(await rows(), [{ user_id: ana, muted: [] }]);
      await login(ana);
      await assert.rejects(() => db.query('select * from nhur_private.push_devices'), /permission denied/);
      await phone(beto, { token: mine.token, muted: ['general'] });
      assert.deepEqual(await rows(), [{ user_id: beto, muted: ['general'] }]);
      await as(owner, write(ana));
      assert.deepEqual(await left(), []);
      await login(beto);
      await db.query('select public.nhur_push_discard($1)', [mine.token]);
      assert.deepEqual(await rows(), []);
      await db.exec('reset role; set role anon');
      await assert.rejects(() => db.query('select public.nhur_push_register($1)', [{}]), /permission denied/);
      for (let count = 0; count < 12; count++) await phone(ana);
      assert.equal((await rows()).length, 10);
      await direct('delete from nhur_private.push_devices');
      await direct('delete from nhur_private.write_windows');
    });

    const anas = await phone(ana), betos = await phone(beto, { platform: 'ios' });
    await t.test('it reaches who is spoken to, says who and where, and leads there', async () => {
      const spoken = say(ana, { body: 'Hola' }), group = randomUUID(), written = entry(owner);
      await as(ana, spoken);
      await as(owner, written);
      const mine = comment(ana, 'entry', written.entry.id), wall = comment(ana, 'profile', mod);
      await as(ana, mine);
      await as(ana, wall);
      assert.deepEqual(await left(), []);
      const direct = write(ana), mention = say(beto, { mentions: [ana, beto] }), answer = say(beto, { mentions: [ana], ...quote(spoken) });
      const thanks = comment(beto, 'entry', written.entry.id, mine.comment.id), onWall = comment(beto, 'profile', mod, wall.comment.id);
      for (const [operation, title, body, thread, data] of [
        [direct, 'Beto', SECRET, 'dm:' + beto, { to: 'chat', id: 'dm:' + beto, message: 'dmmsg:' + direct.messageId }],
        [mention, 'Beto te mencionó en General · Faro', SECRET, general, { to: 'chat', id: general, message: mention.message.id }],
        [answer, 'Beto te respondió en General · Faro', SECRET, general, { to: 'chat', id: general, message: answer.message.id }],
        [thanks, 'Beto respondió a tu comentario', SECRET, mine.comment.id, { to: 'entry', id: written.entry.id, comment: thanks.comment.id }],
        [onWall, 'Beto respondió a tu comentario', SECRET, wall.comment.id, { to: 'wall', id: mod, space }],
        [{ type: 'group_save', group: { id: group, name: 'Viernes de rol', memberIds: [ana, teen] } }, 'Beto te ha añadido a un grupo', 'Viernes de rol', group, { to: 'chat', id: group }],
      ]) {
        await as(beto, operation);
        const [notice, ...rest] = await left();
        assert.deepEqual(rest, [], title);
        const { request: _, ...sent } = notice;
        assert.deepEqual(sent, { to: anas.token, title, body, data, priority: 'high', tag: thread, channelId: 'people' });
      }
      // On iOS the system stacks each conversation by itself.
      await as(ana, say(ana, { channelId: group, mentions: [beto] }));
      const [{ request: _, ...onIos }] = await left();
      assert.deepEqual({ ...onIos, data: null }, { to: betos.token, title: 'Ana te mencionó en Viernes de rol', body: SECRET, data: null, priority: 'high', threadId: group, sound: 'default' });
      // Changing the group tells who is new, not who was there.
      await as(beto, { type: 'group_save', group: { id: group, name: 'Sábado de rol', memberIds: [ana, teen] } });
      assert.deepEqual(await left(), []);
    });

    await t.test('a measure and its answer reach that person, without the reason', async () => {
      const warned = measure(ana, 'warn'), removed = say(ana);
      await as(ana, removed);
      await as(mod, warned);
      const [notice] = await left();
      assert.deepEqual([notice.title, notice.body, notice.data], ['Faro te ha dado un aviso', 'Lee el motivo y pide una revisión si no estás de acuerdo.', { to: 'measure', id: warned.measure.id }]);
      await as(ana, { type: 'appeal_send', caseId: warned.measure.id, text: 'No fui yo', at });
      assert.deepEqual(await left(), []);
      await as(owner, { type: 'appeal_decide', caseId: warned.measure.id, outcome: 'upheld', reply: 'Lo hemos mirado', reduced: null, at });
      const [answer] = await left();
      assert.deepEqual([answer.title, answer.body, answer.tag], ['Han respondido a tu recurso en Faro', 'Toca para leer la respuesta.', warned.measure.id]);
      const titles = [];
      for (const [kind, extra] of [['remove', { content: { kind: 'message', id: removed.message.id } }], ['mute', { expiresAt: new Date(Date.now() + 3_600_000).toISOString() }], ['kick', {}], ['ban', {}]]) {
        const taken = measure(ana, kind, extra);
        await as(owner, taken);
        const sent = await left();
        assert.doesNotMatch(JSON.stringify(sent), /insulto|tesoro/);
        titles.push(...sent.map((item) => item.title));
        await as(owner, { type: 'measure_lift', caseId: taken.measure.id, reason: 'Fue un error', at });
      }
      assert.deepEqual(titles, ['Faro retiró algo que publicaste', 'Faro ha silenciado tus mensajes', 'Faro te ha sacado', 'Faro ha suspendido tu acceso']);
      assert.deepEqual(await left(), []);
      await as(owner, { type: 'filters_save', spaceId: space, filters: [{ kind: 'words', on: true, action: 'pause', list: ['prohibida'], limit: 1 }] });
      await nobody(ana, say(ana, { body: 'Una palabra prohibida' }), 'the pause of a filter');
      const [paused] = await direct('select id from nhur_private.measure_cases where by_filter');
      await as(owner, { type: 'measure_lift', caseId: paused.id, reason: 'Fue el filtro', at });
      // What a filter withholds is told when someone publishes it, not before.
      const held = say(beto, { body: 'Otra prohibida', mentions: [ana] });
      await nobody(beto, held, 'a withheld message');
      await as(owner, { type: 'held_review', heldId: held.message.id, approve: true, at });
      assert.deepEqual((await left()).map((item) => item.title), ['Beto te mencionó en General · Faro']);
      await as(owner, { type: 'measure_lift', caseId: (await direct('select id from nhur_private.measure_cases where by_filter and lifted_at is null'))[0].id, reason: 'Fue el filtro', at });
      await as(owner, { type: 'filters_save', spaceId: space, filters: [] });
    });

    await t.test('what is only news stays in the app', async () => {
      const theirs = say(owner), written = entry(ana);
      await nobody(owner, theirs, 'a message to nobody');
      await nobody(beto, say(beto, quote(theirs)), 'an answer to someone else');
      await nobody(ana, say(ana, { mentions: [ana], ...quote(theirs) }), 'what I say');
      await nobody(ana, written);
      await nobody(beto, comment(beto, 'entry', written.entry.id), 'a comment that answers nobody');
      await nobody(beto, { type: 'entry_like', entryId: written.entry.id, on: true }, 'a like');
      const group = randomUUID();
      await as(beto, { type: 'group_save', group: { id: group, name: 'Grupo', memberIds: [ana, teen] } });
      await left();
      await nobody(beto, say(beto, { channelId: group }), 'what is said to a group');
    });

    await t.test('nothing from a silenced conversation, a blocked person or a place that is closed', async () => {
      await nobody(owner, say(owner, { channelId: closed, mentions: [ana] }), 'a closed Channel');
      await nobody(beto, say(beto, { mentions: [outsider] }), 'someone outside');
      await anas.change({ muted: [general, 'dm:' + beto] });
      await nobody(beto, say(beto, { mentions: [ana] }), 'a silenced Channel');
      await nobody(beto, write(ana), 'a silenced direct');
      await as(owner, write(ana));
      assert.equal((await left()).length, 1);
      // Each device silences its own.
      const tablet = await phone(ana);
      await as(beto, write(ana));
      assert.deepEqual((await left()).map((item) => item.to), [tablet.token]);
      await direct('delete from auth.sessions where id=$1', [tablet.session]);
      await anas.change({ muted: [] });
      await as(ana, { type: 'block', userId: beto });
      await nobody(beto, say(beto, { mentions: [ana] }), 'someone I blocked');
      await as(ana, { type: 'unblock', userId: beto });
      await as(beto, { type: 'block', userId: ana });
      await nobody(beto, say(beto, { mentions: [ana] }), 'someone who blocked me');
      await as(beto, { type: 'unblock', userId: ana });
    });

    await t.test('who moves a Channel invites its people, if they can go in', async () => {
      const room = randomUUID();
      await as(owner, { type: 'create_channel', channel: { id: room, spaceId: space, name: 'Taberna', description: '' } });
      const move = { type: 'channel_forward', forward: { channelId: room, spaceId: space, toSpaceId: other, toChannelId: null, toName: 'Taller', invited: [ana, beto], movedBy: owner, movedAt: at } };
      await as(owner, { type: 'space_update', spaceId: other, patch: { presentation: { rating: mark(18) } } });
      await nobody(owner, move, 'a Space for another age');
      await as(owner, { type: 'space_update', spaceId: other, patch: { presentation: { rating: mark(0) } } });
      await as(owner, move);
      const sent = await left();
      assert.deepEqual(sent.map((item) => item.to).sort(), [anas.token, betos.token].sort());
      assert.deepEqual([sent[0].title, sent[0].body, sent[0].data], ['Olga te invita a un Entorno', 'El Canal Taberna ahora es un Entorno: «Taller».', { to: 'chat', id: room }]);
    });

    await t.test('nothing that is covered leaves the server', async () => {
      const told = async (id, operation) => {
        await as(id, operation);
        const sent = await left();
        assert.doesNotMatch(JSON.stringify(sent), /tesoro/);
        return sent.map((item) => item.body);
      };
      assert.deepEqual(await told(beto, write(ana, { rating: mark(0, 'spoiler') })), ['Mensaje tapado · Destripe']);
      assert.deepEqual(await told(beto, say(beto, { mentions: [ana], rating: mark(16, 'violence') })), ['Mensaje tapado · +16 · Violencia']);
      // Not for that age: it is not even announced.
      assert.deepEqual(await told(beto, write(ana, { rating: mark(18) })), []);
      assert.deepEqual(await told(beto, say(beto, { mentions: [ana], rating: mark(18) })), []);
      await as(owner, { type: 'channel_update', channelId: general, patch: { rating: mark(16, 'violence') } });
      assert.deepEqual(await told(beto, say(beto, { mentions: [ana], rating: mark(0, 'spoiler') })), ['Mensaje tapado · +16 · Violencia · Destripe']);
      await as(owner, { type: 'channel_update', channelId: general, patch: { rating: mark(0) } });
      await as(owner, { type: 'space_update', spaceId: space, patch: { presentation: { rating: mark(0, 'horror') } } });
      assert.deepEqual(await told(beto, say(beto, { mentions: [ana] })), ['Mensaje tapado · Terror']);
      await as(owner, { type: 'space_update', spaceId: space, patch: { presentation: { rating: mark(0) } } });
      const marked = entry(owner, { rating: mark(0, 'gore') });
      await as(owner, marked);
      const mine = comment(ana, 'entry', marked.entry.id);
      await as(ana, mine);
      assert.deepEqual(await told(beto, comment(beto, 'entry', marked.entry.id, mine.comment.id)), ['Mensaje tapado · Sangre o heridas']);
      for (const body of ['Fue ||el tesoro|| ayer', 'Dos: ||el tesoro|| y ||el tesoro||', '*a||*b||el tesoro||', `${'a'.repeat(158)}||el tesoro||`, `[nhur:chat:v1]\n${JSON.stringify({ text: `${'a'.repeat(158)}||el tesoro||`, blocks: [] })}`])
        assert.equal((await told(beto, say(beto, { body, mentions: [ana] }))).length, 1, body);
    });

    await t.test('it says the same as the app', async () => {
      const lines = JSON.parse(await readFile(new URL('../packages/domain/src/activity/push-lines.json', import.meta.url), 'utf8'));
      for (const { body, says } of lines) assert.equal((await direct('select nhur_private.message_line($1) as line', [body]))[0].line, says);
      assert.equal((await direct('select nhur_private.message_line($1) as line', ['a'.repeat(4000)]))[0].line, 'a'.repeat(179) + '…');
      await as(beto, say(beto, { kind: 'roll', body: '-', mentions: [ana], roll: { formula: 'd20', label: 'Ataque' } }));
      assert.match((await left())[0].body, /^🎲 Ataque · 1d20 = \d+$/);
    });

    await t.test('a minor is not told anything from ten at night to eight, not even late', async () => {
      const teens = await phone(teen), kids = await phone(kid);
      await as(beto, write(teen));
      const [notice] = await left(), expires = new Date(notice.expiration * 1000);
      assert.equal(new Intl.DateTimeFormat('en-GB', { timeZone: DAY, hour: '2-digit', minute: '2-digit' }).format(expires), '22:00');
      assert.ok(expires > new Date() && expires < new Date(Date.now() + 86_400_000));
      await teens.change({ timeZone: NIGHT });
      await nobody(beto, write(teen), 'a direct at night');
      await nobody(beto, say(beto, { mentions: [teen] }), 'a mention at night');
      await nobody(mod, measure(teen, 'warn'), 'a measure at night');
      await anas.change({ timeZone: NIGHT });
      await as(beto, write(ana));
      assert.equal((await left()).length, 1);
      await anas.change({});
      // Fifteen does not reach +16, in a direct or behind the door of a Channel.
      await nobody(beto, write(kid, { rating: mark(16) }), 'a direct for sixteen');
      await as(owner, { type: 'channel_update', channelId: general, patch: { rating: mark(16) } });
      await nobody(beto, say(beto, { mentions: [kid] }), 'a Channel for sixteen');
      await as(owner, { type: 'channel_update', channelId: general, patch: { rating: mark(0) } });
      // Below the minimum age the account closes, and so do its notices.
      await direct('update nhur_private.ages set birth_date=null,refused=true where user_id=$1', [kid]);
      await nobody(beto, say(beto, { mentions: [kid] }), 'an account below the minimum age');
      await nobody(mod, measure(kid, 'warn'), 'a measure for that account');
      await direct('delete from nhur_private.push_devices where token=any($1)', [[teens.token, kids.token]]);
    });

    await t.test('signing out, or ending the sessions from another place, ends the notices', async () => {
      const lost = await phone(ana);
      await as(beto, write(ana));
      assert.equal((await left()).length, 2);
      await direct("update auth.sessions set not_after=now()-interval '1 minute' where id=$1", [lost.session]);
      await as(beto, write(ana));
      assert.deepEqual((await left()).map((item) => item.to), [anas.token]);
      await direct('delete from auth.sessions where id=$1', [lost.session]);
      await direct('select nhur_private.check_devices()');
      assert.equal((await direct('select 1 from nhur_private.push_devices where token=$1', [lost.token])).length, 0);
    });

    await t.test('an app that is no longer installed stops counting', async () => {
      const chores = () => direct('select nhur_private.do_chores()');
      const answer = (id, content, status = 200) => direct('insert into net._http_response values($1,$2,$3)', [id, status, typeof content === 'string' ? content : JSON.stringify(content)]);
      const known = async () => (await direct('select token from nhur_private.push_devices where user_id=$1', [ana])).map((row) => row.token);
      const gone = { status: 'error', message: 'no', details: { error: 'DeviceNotRegistered' } };
      const forget = () => direct('update nhur_private.push_devices set request_id=null,ticket=null');
      await forget();
      const old = await phone(ana), both = [anas.token, old.token].sort();
      await as(beto, write(ana));
      const [first] = await left();
      // While one is being followed, the next ones do not disturb it.
      await as(beto, write(ana));
      await left();
      await answer(first.request, { data: both.map((token) => (token === old.token ? gone : { status: 'ok', id: 'ticket-1' })) });
      await chores();
      assert.deepEqual(await known(), [anas.token]);
      // The receipt comes later, and has its own answer.
      const asked = async () => (await direct('delete from net.sent returning id,url,body'))[0];
      assert.equal(await asked(), undefined);
      await direct("update nhur_private.push_devices set sent_at=now()-interval '20 minutes'");
      await chores();
      const receipt = await asked();
      assert.deepEqual([receipt.url, receipt.body], ['https://exp.host/--/api/v2/push/getReceipts', { ids: ['ticket-1'] }]);
      await answer(receipt.id, { data: { 'ticket-1': gone } });
      await chores();
      assert.deepEqual(await known(), []);
      // Whatever else it answers, the phone stays and the rest of the work is done.
      const back = await phone(ana);
      for (const [content, status] of [['<html>', 502], ['{"data":', 200], [{ errors: [{ code: 'UNAUTHORIZED' }] }, 401], [{ data: [{ status: 'error', details: { error: 'MismatchSenderId' } }] }, 200]]) {
        await as(beto, write(ana));
        await answer((await left())[0].request, content, status);
        await chores();
        assert.deepEqual(await known(), [back.token]);
      }
    });

    await t.test('what people write does not depend on its notice', async () => {
      const arrives = async (peer = ana) => {
        const spoken = write(peer);
        await as(beto, spoken);
        assert.equal((await direct('select 1 from nhur_private.direct_messages where id=$1', [spoken.messageId])).length, 1);
        assert.deepEqual(await left(), []);
      };
      await phone(teen);
      await direct("update nhur_private.push_devices set time_zone='Marte/Olympus' where user_id=$1", [teen]);
      await arrives(teen);
      await direct(`create or replace function net.http_post(url text, body jsonb default '{}', params jsonb default '{}',
        headers jsonb default '{"Content-Type": "application/json"}', timeout_milliseconds integer default 5000) returns bigint
        language plpgsql as $$ begin raise exception 'out of order'; end $$`);
      await arrives();
      // Nor does the rest of the work of the server.
      await direct('alter table net._http_response rename column content to answer');
      const late = await direct(`insert into nhur_private.desk_claims(space_id,item,user_id,claimed_at) values($1,'held:x',$2,now()-interval '2 days') returning item`, [space, owner]);
      assert.equal(late.length, 1);
      await direct('select nhur_private.do_chores()');
      assert.deepEqual(await direct('select item from nhur_private.desk_claims'), []);
      await direct('drop function net.http_post(text,jsonb,jsonb,jsonb,integer)');
      await arrives();
    });
  } finally {
    await db.close();
  }
});
