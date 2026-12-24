import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openBackend } from './backend-bench.mjs';

test('portability: moved Channels and the copy of an account on the server', async (t) => {
  const accounts = Array.from({ length: 6 }, randomUUID);
  const [olga, ana, beto, caro, ivan, eva] = accounts;
  const { db, login, call, as, denied, direct, snapshot, features, history } = await openBackend(accounts);
  const at = new Date().toISOString();
  const create = (id, general, name, visibility) => ({ type: 'create_space', generalChannelId: general, space: { id, name, category: 'Rol', description: 'Mesa', art: 'role', rules: [], visibility } });
  const channel = (id, spaceId, name) => ({ type: 'create_channel', channel: { id, spaceId, name, description: '' } });
  const say = (authorId, channelId, body) => ({ type: 'message', message: { id: randomUUID(), channelId, authorId, body, createdAt: at } });
  const [villa, plaza, taberna, castillo, torre, salon] = Array.from({ length: 6 }, randomUUID);

  try {
    await as(olga, create(villa, plaza, 'Villa', 'public'));
    await as(olga, channel(taberna, villa, 'Taberna'));
    await as(olga, create(castillo, torre, 'Castillo', 'private'));
    await as(olga, channel(salon, castillo, 'Salón'));
    await as(olga, { type: 'channel_update', channelId: salon, patch: { access: 'invite' } });
    for (const id of [ana, beto, caro]) await as(id, { type: 'join', spaceId: villa });
    const forward = (fields = {}) => ({ type: 'channel_forward', forward: { channelId: taberna, spaceId: villa, toSpaceId: castillo, toChannelId: salon,
      toName: 'Salón', invited: [ana, ivan], movedBy: olga, movedAt: at, ...fields } });

    await t.test('a Channel says where it went, and only whoever was in it is invited', async () => {
      await denied(ana, forward({ movedBy: ana }));
      await denied(olga, forward({ movedBy: ana }));
      await denied(olga, forward({ toChannelId: plaza }), '22023');
      await denied(olga, forward({ toSpaceId: villa }), '22023');
      await denied(ana, { type: 'channel_follow', channelId: taberna });
      await as(olga, forward());
      await as(olga, { type: 'channel_archive', channelId: taberna, archived: true, at });
      // Whoever read it still finds it in the list, without its messages.
      const seen = (await features(ana)).channelForwards[0], other = (await features(beto)).channelForwards[0];
      assert.deepEqual([seen.toChannelId, seen.invited, other.invited], [salon, [ana], []]);
      assert.deepEqual((await features(olga)).channelForwards[0].invited, [ana]);
      assert.ok((await snapshot(beto)).channels.find((item) => item.id === taberna).archivedAt);
      await assert.rejects(() => history(beto, taberna), { code: '42501' });
      assert.deepEqual((await features(ivan)).channelForwards, []);

      await denied(beto, { type: 'channel_follow', channelId: taberna });
      await denied(ivan, { type: 'channel_follow', channelId: taberna });
      await as(ana, { type: 'channel_follow', channelId: taberna });
      await as(ana, { type: 'channel_follow', channelId: taberna });
      await as(ana, say(ana, salon, 'Ya he llegado'));
      await direct('delete from nhur_private.memberships where user_id=$1 and space_id=$2', [ana, castillo]);
      await as(olga, { type: 'member_moderate', action: { id: randomUUID(), spaceId: castillo, targetId: ana, actorId: olga, kind: 'ban', reason: 'Motivo', createdAt: at, expiresAt: null } });
      await denied(ana, { type: 'channel_follow', channelId: taberna });
    });

    await t.test('belonging to a private Space is not a way of bringing people into it', async () => {
      const [mine, hall] = [randomUUID(), randomUUID()];
      await direct('insert into nhur_private.memberships(user_id,space_id) values($1,$2)', [caro, castillo]);
      await as(caro, create(mine, hall, 'Trampa', 'public'));
      await as(ivan, { type: 'join', spaceId: mine });
      const trick = (fields) => forward({ channelId: hall, spaceId: mine, invited: [ivan], movedBy: caro, ...fields });
      await denied(caro, trick({ toChannelId: null }));
      await denied(caro, trick({}));
      await as(olga, { type: 'role_save', spaceId: castillo, role: { id: 'obra', name: 'Obra', color: 'mint', rank: 5, permissions: ['manage_channels'] } });
      await as(olga, { type: 'role_assign', spaceId: castillo, roleId: 'obra', userId: caro, on: true });
      await denied(caro, trick({}));
      await as(caro, trick({ invited: [] }));
      await denied(ivan, { type: 'channel_follow', channelId: hall });
    });

    await t.test('the copy has what the account wrote and both sides of its private conversations', async () => {
      const copy = async (id, section, size = 200) => {
        const rows = [];
        await login(id);
        for (let next = null, pages = 0; pages < 20; pages++) {
          const page = await call('public.nhur_account_archive($1,$2,$3)', [section, next, size]);
          rows.push(...page.rows);
          next = page.next;
          if (!next) return rows;
        }
        throw new Error('The copy never ends');
      };
      const entries = Array.from({ length: 5 }, () => randomUUID());
      for (const id of entries) await as(beto, { type: 'entry', entry: { id, spaceId: null, channelId: null, authorId: beto, title: 'Título', body: 'Cuerpo', art: null } });
      await as(caro, { type: 'entry', entry: { id: randomUUID(), spaceId: null, channelId: null, authorId: caro, title: 'Ajena', body: 'Cuerpo', art: null } });
      assert.deepEqual((await copy(beto, 'entries', 2)).map((row) => row.id), [...entries].sort());

      for (const id of [caro, eva]) await as(id, { type: 'direct_policy', policy: 'shared' });
      const direct_ = (peerId, body) => ({ type: 'direct_message', peerId, messageId: randomUUID(), body, createdAt: at });
      await as(beto, direct_(caro, 'Hola, Caro'));
      await as(caro, direct_(beto, 'Hola, Beto'));
      await as(beto, say(beto, plaza, 'En la plaza'));
      await as(caro, say(caro, plaza, 'No es de Beto'));
      const messages = await copy(beto, 'messages', 1);
      assert.deepEqual(messages.map((row) => row.body).sort(), ['En la plaza', 'Hola, Beto', 'Hola, Caro']);
      assert.equal(messages.length, new Set(messages.map((row) => row.id)).size);
      assert.deepEqual((await copy(beto, 'conversations')).map((row) => [row.id, row.participantIds]), [['dm:' + caro, [beto, caro]]]);
      assert.deepEqual([await copy(beto, 'media'), await copy(beto, 'masks'), await copy(beto, 'comments'), await copy(beto, 'wikiPages')], [[], [], [], []]);
      await assert.rejects(() => copy(beto, 'reports'), { code: '22023' });
      await copy(beto, 'media');
      await copy(beto, 'media');
      await assert.rejects(() => copy(beto, 'media'), { code: 'PT429' });
      await db.exec('reset role; set role anon');
      await assert.rejects(() => call("public.nhur_account_archive('entries')"), /permission denied/);
    });
  } finally {
    await db.close();
  }
});
