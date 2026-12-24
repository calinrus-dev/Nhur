import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import test from 'node:test';
import { openBackend } from './backend-bench.mjs';

/** What someone with a normal account and time to spare would try. */
test('a valid account cannot harm the others', async (t) => {
  const people = Array.from({ length: 7 }, () => randomUUID());
  const [owner, low, ana, evil, teen, adult, stranger] = people;
  const { db, as, denied, direct, login, call, snapshot, features, history } = await openBackend(people);
  const at = new Date().toISOString(), space = randomUUID(), general = randomUUID();
  const say = (author, body, more = {}) => ({ type: 'message', message: { id: randomUUID(), channelId: general, authorId: author, authorName: 'X', body, createdAt: at, ...more } });
  const measure = (target, kind, more = {}) => ({ type: 'measure_apply', at, measure: { id: randomUUID(), spaceId: space, targetId: target, kind, ruleId: null, reason: 'Motivo', expiresAt: null, content: null, reportId: null, heldId: null, ...more } });
  const role = (id, permissions, rank = 20) => ({ type: 'role_save', spaceId: space, role: { id, name: id, color: 'mint', rank, permissions } });
  const give = (roleId, userId, on = true) => ({ type: 'role_assign', spaceId: space, roleId, userId, on });
  try {
    await as(owner, { type: 'create_space', generalChannelId: general, space: { id: space, name: 'Plaza', category: 'Rol', description: 'Un sitio', art: 'role', rules: [], visibility: 'public' } });
    for (const id of [low, ana, evil, teen, adult]) await as(id, { type: 'join', spaceId: space });

    await t.test('a text that PostgreSQL cannot read breaks nothing', async () => {
      const quoted = say(evil, 'Hola'), deep = '['.repeat(1900) + ']'.repeat(1900);
      await as(evil, quoted);
      await as(evil, say(evil, 'Respuesta', { replyTo: { id: quoted.message.id, authorName: 'X', preview: 'Hola' } }));
      const poisons = ['[nhur:chat:v1]{"text":"\\u0000"}', '[nhur:chat:v1]{"text":1e999999}', '[nhur:chat:v1]' + deep, '[nhur:media]{"kind":"\\ud800"}'];
      for (const body of poisons) {
        await denied(evil, say(evil, body), '22023');
        await denied(evil, { type: 'message_edit', messageId: quoted.message.id, body, at }, '22023');
        // One that got in before this rule existed.
        await direct('update nhur_private.messages set body=$1 where id=$2', [body, quoted.message.id]);
        await snapshot(ana);
        assert.equal((await history(owner, general)).length, 2);
        await as(ana, { type: 'message_report', id: randomUUID(), messageId: quoted.message.id, reason: 'Rompe', at });
      }
      await as(owner, measure(evil, 'remove', { content: { kind: 'message', id: quoted.message.id } }));
      // Thousands of nested lists reach the limit of the stack, which here is lowered to find it soon.
      await direct("set max_stack_depth='100kB'");
      const [{ blocks }] = await direct("select nhur_private.document_blocks('[nhur:document:v1]'||repeat('[',2500)||repeat(']',2500)) as blocks");
      await direct('reset max_stack_depth');
      assert.deepEqual(blocks, []);
    });

    await t.test('the first operations have a limit and leave no copy of what they carried', async () => {
      const junk = randomBytes(30000).toString('base64');
      await direct("update nhur_private.operation_kinds set per_minute=3 where kind='join'");
      await direct('delete from nhur_private.write_windows');
      for (let turn = 0; turn < 3; turn++) await as(ana, { type: 'join', spaceId: space, junk });
      await denied(ana, { type: 'join', spaceId: space, junk }, 'PT429');
      await as(ana, { type: 'profile', profile: { name: 'Ana', bio: '', interests: '', avatar: '', identities: {}, card: { junk } } });
      const [{ longest }] = await direct('select max(length(payload::text)) as longest from nhur_private.receipts');
      assert.ok(longest < 200);
      assert.equal((await snapshot(ana)).profile.name, 'Ana');
      const [{ limited }] = await direct("select count(*)::int as limited from nhur_private.operation_kinds where kind in ('join','profile','block','unblock','create_space') and per_minute is not null");
      assert.equal(limited, 5);
      await denied(ana, { type: 'anything' }, '22023');
    });

    await t.test('nobody undoes what someone above them decided', async () => {
      await as(owner, role('guard', ['ban_members', 'hide_entries']));
      await as(owner, give('guard', low));
      const ban = measure(evil, 'ban');
      await as(owner, ban);
      await denied(low, { type: 'member_restore', actionId: ban.measure.id, at });
      await denied(evil, { type: 'join', spaceId: space });

      const write = async () => { const id = randomUUID(); await as(ana, { type: 'entry', entry: { id, spaceId: space, channelId: null, authorId: ana, title: 'Título', body: 'Texto', art: null } }); return id; };
      const back = (entryId) => ({ type: 'entry_moderate', entryId, action: 'restore', reason: 'Motivo', expiresAt: null, at });
      const withdrawn = await write();
      await as(owner, { type: 'entry_remove', entryId: withdrawn, reason: 'Fuera', at });
      const cover = measure(ana, 'remove', { content: { kind: 'entry', id: withdrawn } });
      await as(low, cover);
      await denied(low, back(withdrawn));
      await as(low, { type: 'measure_lift', caseId: cover.measure.id, reason: 'Error', at });
      await denied(low, back(withdrawn));
      const hidden = await write();
      await as(owner, measure(ana, 'remove', { content: { kind: 'entry', id: hidden } }));
      await denied(low, back(hidden));
      await as(owner, back(hidden));

      // The same rank and the same measure still work both ways.
      const own = measure(adult, 'ban');
      await as(low, own);
      await as(low, { type: 'member_restore', actionId: own.measure.id, at });
      const [{ lifted }] = await direct('select lifted_at is not null as lifted from nhur_private.measure_cases where id=$1', [own.measure.id]);
      assert.equal(lifted, true);
      await as(owner, { type: 'member_restore', actionId: ban.measure.id, at });
      await as(evil, { type: 'join', spaceId: space });
    });

    const closed = randomUUID();
    await t.test('arranging Channels is not a key to the closed ones', async () => {
      await as(owner, { type: 'create_channel', channel: { id: closed, spaceId: space, name: 'Equipo', description: '' } });
      await as(owner, { type: 'channel_update', channelId: closed, patch: { access: 'invite' } });
      await as(owner, role('arranger', ['manage_channels']));
      await as(owner, give('arranger', evil));
      for (const access of ['invite', 'open']) await denied(evil, { type: 'channel_update', channelId: closed, patch: { access } });
      await login(evil);
      await assert.rejects(() => call('public.nhur_channel_history($1)', [closed]), { code: '42501' });
      await as(evil, { type: 'channel_update', channelId: general, patch: { topic: 'La plaza' } });
      await as(owner, role('arranger', ['manage_channels', 'view_private_channels']));
      await as(evil, { type: 'channel_update', channelId: closed, patch: { topic: 'Dentro' } });
      await as(owner, give('arranger', evil, false));
    });

    await t.test('a vote does not open a closed Channel nor climb by itself', async () => {
      await as(owner, { type: 'governance_save', spaceId: space, settings: { log: 'members', votes: { on: true, binding: true, roleIds: [], level: 1 } } });
      await as(owner, role('key', []));
      await as(owner, { type: 'channel_update', channelId: closed, patch: { roleAccess: [{ roleId: 'key', read: true, write: true }] } });
      await as(owner, role('high', [], 600));
      await as(owner, role('plain', []));
      const propose = (roleId) => ({ type: 'proposal_open', at, proposal: { id: randomUUID(), spaceId: space, title: 'Dámelo', detail: '', options: ['Sí', 'No'], change: { kind: 'role', roleId, userId: evil }, closesAt: new Date(Date.now() + 3_700_000).toISOString(), quorum: 1 } });
      for (const [roleId, binding, quorum] of [['key', false, 1], ['high', false, 1], ['plain', true, 3]]) {
        const item = propose(roleId), id = item.proposal.id;
        await as(evil, item);
        await as(evil, { type: 'proposal_vote', proposalId: id, option: 0, at });
        await direct("update nhur_private.proposals set closes_at=now()-interval '1 second' where id=$1", [id]);
        await as(evil, { type: 'proposal_close', proposalId: id, at });
        const [row] = await direct('select binding,quorum,applied_at from nhur_private.proposals where id=$1', [id]);
        assert.deepEqual([row.binding, row.quorum, row.applied_at], [binding, quorum, null]);
      }
      const [{ rank }] = await direct('select nhur_private.member_rank($1,$2) as rank', [evil, space]);
      assert.equal(rank, 0);
    });

    await t.test('an edit answers to the filters, and a wall does not tell an age', async () => {
      const words = (action) => ({ type: 'filters_save', spaceId: space, filters: [{ kind: 'words', on: true, action, list: ['fuera'], limit: 1 }] });
      const line = say(ana, 'Hola');
      await as(ana, line);
      const rewrite = { type: 'message_edit', messageId: line.message.id, body: 'Todos fuera', at };
      await as(owner, words('hold'));
      await denied(ana, rewrite, '22023');
      await as(ana, { ...rewrite, body: 'Buenas' });
      await as(owner, words('flag'));
      await as(ana, rewrite);
      assert.deepEqual((await features(owner)).heldMessages.map((item) => [item.id, item.action]), [[line.message.id, 'flag']]);

      await as(teen, { type: 'age_declare', birthDate: `${new Date().getUTCFullYear() - 15}-01-01`, at });
      await as(adult, { type: 'join', spaceId: space });
      await as(adult, { type: 'age_declare', birthDate: '1990-01-01', at });
      const note = (author, wall) => ({ type: 'comment_save', comment: { id: randomUUID(), target: 'profile', targetId: wall, spaceId: null, parentId: null, authorId: author, authorName: 'X', body: 'Hola', createdAt: at, likes: [] } });
      for (const wall of [teen, adult]) {
        await as(stranger, { type: 'follow', userId: wall, on: true });
        await denied(stranger, note(stranger, wall));
        await as(ana, note(ana, wall));
      }
    });

    await t.test('the room of an account is what it takes up, not what it says', async () => {
      await db.exec('reset role');
      await db.exec('create schema storage; create table storage.objects(bucket_id text, name text, metadata jsonb)');
      const register = (id, size) => db.query("select public.nhur_media_register($1,'image/png',$2,'{}')", [id, size]);
      const upload = (id, size) => direct("insert into storage.objects values('media',$1,$2)", [`${ana}/${id}`, { size }]);
      await login(ana);
      const small = Array.from({ length: 20 }, () => randomUUID());
      for (const id of small) await register(id, 1);
      await assert.rejects(() => register(randomUUID(), 1), { code: 'NH413' });
      for (const id of small) await upload(id, 10_485_760);
      await register(randomUUID(), 10_485_760);
      await direct("delete from nhur_private.write_windows");
      const more = Array.from({ length: 4 }, () => randomUUID());
      for (const id of more) await upload(id, 10_485_760);
      await assert.rejects(() => register(randomUUID(), 10_485_760), { code: 'NH413' });
      // Letting go of the row while the file is still there gives nothing back.
      for (const id of small) await db.query('select public.nhur_media_discard($1)', [id]);
      await assert.rejects(() => register(randomUUID(), 10_485_760), { code: 'NH413' });
    });
  } finally {
    await db.close();
  }
});
