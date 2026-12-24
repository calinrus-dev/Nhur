import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

test('communities: hierarchy, Channels, identity and content on the server', async (t) => {
  const db = new PGlite();
  const owner = randomUUID(), admin = randomUUID(), helper = randomUUID(), member = randomUUID(),
    outsider = randomUUID();
  const space = randomUUID(), general = randomUUID();
  let current;
  const login = async (id) => {
    current = id;
    await db.exec('reset role');
    await db.query("select set_config('request.jwt.claim.sub',$1,false)", [id]);
    await db.exec('set role authenticated');
  };
  // Runs one statement with full rights and goes back to the signed-in account.
  const direct = async (sql, values) => {
    await db.exec('reset role');
    const { rows } = await db.query(sql, values);
    await login(current);
    return rows;
  };
  const push = (operation, id = randomUUID()) =>
    db.query('select public.nhur_apply_operation($1,$2)', [id, operation]);
  const as = async (id, operation) => { await login(id); await push(operation); };
  const denied = async (id, operation, code = '42501') => {
    await login(id);
    await assert.rejects(() => push(operation), { code });
  };
  const call = async (sql, values = []) => (await db.query(`select ${sql} as data`, values)).rows[0].data;
  const snapshot = async (id) => { await login(id); return call('public.nhur_snapshot()'); };
  const features = async (id) => { await login(id); return call('public.nhur_features()'); };
  const spaceFor = async (id) => (await snapshot(id)).spaces.find((item) => item.id === space);
  const history = async (id, channel) => {
    await login(id);
    return (await call('public.nhur_channel_history($1)', [channel])).messages;
  };
  const role = (fields) => ({ type: 'role_save', spaceId: space, role: {
    id: randomUUID(), name: 'Rol', color: 'mint', rank: 10, permissions: [], ...fields } });
  const say = (authorId, channelId, body, extra = {}) => ({ type: 'message', message: {
    id: randomUUID(), channelId, authorId, authorName: 'X', body, createdAt: '2000-01-01T00:00:00Z', ...extra } });
  const writeEntry = (authorId, fields = {}) => ({ type: 'entry', entry: {
    id: randomUUID(), spaceId: space, channelId: null, authorId, title: 'Título', body: 'Cuerpo', art: null, ...fields } });
  const sanction = (actorId, targetId, kind, fields = {}) => ({ type: 'member_moderate', action: {
    id: randomUUID(), spaceId: space, targetId, actorId, kind, reason: 'Incumple las normas',
    createdAt: new Date().toISOString(), expiresAt: null, ...fields } });
  const assign = (roleId, userId, on = true) => ({ type: 'role_assign', spaceId: space, roleId, userId, on });
  const mask = (ownerId, fields = {}) => ({ id: randomUUID(), ownerId, spaceId: space, name: 'Nara', tagline: '', avatar: null,
    cover: null, color: '#aa33cc', sections: [{ id: 'rasgos', kind: 'stats', title: 'Rasgos',
      stats: [{ label: 'Fuerza', value: 3, max: 10 }] }], updatedAt: '2000-01-01T00:00:00Z', ...fields });
  const comment = (authorId, target, targetId, fields = {}) => ({ type: 'comment_save', comment: {
    id: randomUUID(), target, targetId, spaceId: null, parentId: null, authorId, authorName: 'X', body: 'Hola',
    createdAt: '2000-01-01T00:00:00Z', likes: [], ...fields } });
  const page = (authorId, fields = {}) => ({ id: randomUUID(), spaceId: space, categoryId: null, title: 'El faro', summary: '',
    cover: null, body: 'Luz', infobox: [{ label: 'Altura', value: '30 m' }], tags: [], authorId, authorName: 'X',
    status: 'submitted', createdAt: '2000-01-01T00:00:00Z', updatedAt: '2000-01-01T00:00:00Z', ...fields });
  const day = (offset) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

  try {
    await db.exec(`create role anon; create role authenticated;
      create schema auth; create table auth.users(id uuid primary key);
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon, authenticated;
      create schema realtime; create table realtime.sent(payload jsonb, event text, topic text);
      create function realtime.send(payload jsonb, event text, topic text, private boolean) returns void
        language sql security definer as $$ insert into realtime.sent values(payload,event,topic) $$;`);
    const migrations = new URL('../supabase/migrations/', import.meta.url);
    for (const file of (await readdir(migrations)).filter((name) => name.endsWith('.sql')).sort())
      await db.exec(await readFile(new URL(file, migrations), 'utf8'));
    for (const id of [owner, admin, helper, member, outsider])
      await db.query('insert into auth.users(id) values($1)', [id]);
    await as(owner, { type: 'create_space', generalChannelId: general, space: { id: space, name: 'Faro', category: 'Rol',
      description: 'Un faro', art: 'role', rules: [], visibility: 'public' } });
    for (const id of [admin, helper, member]) await as(id, { type: 'join', spaceId: space });
    // The per-minute limits have their own test in backend.test.mjs.
    await direct('update nhur_private.operation_kinds set per_minute=1000 where per_minute is not null');
    await direct('drop trigger rate_limit_entry on nhur_private.entries');

    await t.test('private functions and tables stay closed to clients', async () => {
      await login(member);
      await assert.rejects(() => db.query('select nhur_private.op_space_leave($1,$2)', [member, {}]), /permission denied/);
      await assert.rejects(() => db.query('select * from nhur_private.moderation_actions'), /permission denied/);
      await db.exec('reset role; set role anon');
      await assert.rejects(() => db.query('select public.nhur_features()'), /permission denied/);
      const open = await direct(`select p.proname from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='nhur_private' and has_function_privilege('authenticated',p.oid,'execute')`);
      assert.deepEqual(open, []);
      const unprotected = await direct(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='nhur_private' and c.relkind='r' and not c.relrowsecurity`);
      assert.deepEqual(unprotected, []);
      const missing = await direct(`select kind from nhur_private.operation_kinds
        where to_regprocedure('nhur_private.op_'||kind||'(uuid,jsonb)') is null`);
      assert.deepEqual(missing, []);
    });

    await t.test('whatever points to another table can be found from it', async () => {
      const slow = await direct(`select c.conname from pg_constraint c join pg_namespace n on n.oid=c.connamespace
        where n.nspname='nhur_private' and c.contype='f'
          and not exists(select 1 from pg_index i where i.indrelid=c.conrelid and i.indkey[0]=c.conkey[1])`);
      assert.deepEqual(slow, []);
    });

    await t.test('space settings need permission, accept known fields and merge the presentation', async () => {
      const update = (patch) => ({ type: 'space_update', spaceId: space, patch });
      await denied(member, update({ name: 'Mío' }));
      await denied(owner, update({ presentation: { roles: [] } }), '22023');
      await denied(owner, update({ ownerId: member }), '22023');
      await denied(owner, update({ presentation: { cover: 'javascript:alert(1)' } }), '22023');
      await as(owner, update({ accent: 'lime', presentation: { tagline: 'Luz', tags: ['rol'], language: 'es' } }));
      await as(owner, update({ presentation: { levels: { enabled: true, names: ['Grumete'] },
        home: [{ id: 'inicio', kind: 'links', links: [{ label: 'Guía', url: 'https://example.com/guia' }] }] } }));
      const shown = await spaceFor(member);
      assert.equal(shown.accent, 'lime');
      assert.equal(shown.memberCount, 4);
      assert.equal(shown.presentation.tagline, 'Luz');
      assert.equal(shown.presentation.home[0].id, 'inicio');
      assert.deepEqual(shown.presentation.roles, []);
      await denied(owner, { type: 'space_leave', spaceId: space });
    });

    const staffRole = role({ name: 'Equipo', rank: 100, permissions: ['manage_roles', 'mute_members', 'manage_channels'] });
    const lowRole = role({ name: 'Vecindad', rank: 5 });
    await t.test('nobody grants above their rank or a permission they do not hold', async () => {
      await as(owner, staffRole);
      await as(owner, lowRole);
      await as(owner, assign('admin', admin));
      await as(owner, assign(staffRole.role.id, helper));
      await denied(member, role({}));
      await denied(helper, role({ rank: 100 }));
      await denied(helper, role({ permissions: ['ban_members'] }));
      await denied(helper, { ...staffRole, role: { ...staffRole.role, rank: 1 } });
      await denied(helper, { type: 'role_remove', spaceId: space, roleId: staffRole.role.id });
      await denied(helper, assign(staffRole.role.id, member));
      await denied(helper, assign('moderator', member));
      await denied(helper, assign(lowRole.role.id, admin));
      await denied(admin, assign('admin', member));
      await denied(owner, role({ permissions: ['root'] }), '22023');
      await as(helper, assign(lowRole.role.id, member));
      const shown = await spaceFor(member);
      assert.deepEqual(shown.presentation.roles.map((item) => item.name), ['Equipo', 'Vecindad']);
      assert.deepEqual(shown.presentation.roles[1].memberIds, [member]);
      assert.deepEqual(new Set(shown.admins), new Set([owner, admin]));
      const visitor = await spaceFor(outsider);
      assert.equal(visitor.admins, undefined);
      assert.deepEqual(visitor.presentation.roles[1].memberIds, []);
    });

    await t.test('whoever may invite issues codes, which end with that permission', async () => {
      const invite = async (id) => { await login(id); return (await call('public.nhur_issue_invitation($1,24,5)', [space])).code; };
      const guest = randomUUID();
      const redeem = async (code) => { await login(guest); return call('public.nhur_redeem_invitation($1)', [code]); };
      await assert.rejects(() => invite(member), { code: '42501' });
      await direct('insert into auth.users(id) values($1)', [guest]);
      const code = await invite(admin), late = await invite(admin);
      await login(owner);
      assert.equal((await call('public.nhur_list_invitations($1)', [space])).length, 2);
      assert.equal(await redeem(code), space);
      await as(owner, assign('admin', admin, false));
      await assert.rejects(() => redeem(late), { code: 'NH404' });
      await as(owner, assign('admin', admin));
      await direct('delete from auth.users where id=$1', [guest]);
    });

    await t.test('a Channel can be limited to a role for reading and for writing', async () => {
      const secret = randomUUID(), board = randomUUID();
      for (const id of [secret, board])
        await as(helper, { type: 'create_channel', channel: { id, spaceId: space, name: 'Sala', description: '' } });
      await denied(member, { type: 'channel_update', channelId: secret, patch: { name: 'Otro' } });
      await as(owner, { type: 'channel_update', channelId: secret, patch: { access: 'invite',
        roleAccess: [{ roleId: lowRole.role.id, read: true, write: false }] } });
      await as(owner, say(owner, secret, 'Solo para algunos'));
      assert.deepEqual((await history(member, secret)).map((item) => item.body), ['Solo para algunos']);
      await denied(member, say(member, secret, 'Quiero hablar'));
      await as(owner, assign(lowRole.role.id, member, false));
      const shut = await snapshot(member);
      assert.equal(shut.channels.some((item) => item.id === secret), false);
      assert.equal(shut.messages.some((item) => item.channelId === secret), false);
      await assert.rejects(() => call('public.nhur_channel_history($1)', [secret]), { code: '42501' });
      assert.equal(await call('public.nhur_topic_access($1,false)', ['channel:' + secret]), false);
      const hidden = writeEntry(owner, { channelId: secret });
      await as(owner, hidden);
      assert.equal((await snapshot(member)).entries.some((item) => item.id === hidden.entry.id), false);
      await denied(member, { type: 'entry_like', entryId: hidden.entry.id, on: true });

      await as(owner, assign(lowRole.role.id, member));
      await as(owner, { type: 'channel_update', channelId: board, patch: { kind: 'announcements' } });
      await denied(member, say(member, board, 'Anuncio'));
      await as(admin, say(admin, board, 'Anuncio'));
      assert.equal((await history(member, board)).length, 1);
      await as(owner, { type: 'channel_update', channelId: board, patch: { kind: 'text',
        roleAccess: [{ roleId: lowRole.role.id, read: true, write: true }] } });
      await as(member, say(member, board, 'Ahora sí'));
      // The last role leaves its row behind, so the Channel does not open to everybody.
      await as(owner, { type: 'role_remove', spaceId: space, roleId: lowRole.role.id });
      await denied(member, say(member, board, 'Sin rol'));
      await as(owner, { type: 'channel_archive', channelId: board, archived: true, at: day(0) });
      await denied(owner, say(owner, board, 'Archivado'));
      assert.equal((await snapshot(member)).channels.some((item) => item.id === board), false);
      assert.ok((await snapshot(owner)).channels.find((item) => item.id === board).archivedAt);
    });

    await t.test('groups and order belong to one Space', async () => {
      const group = { id: randomUUID(), spaceId: space, name: 'Puerto', position: 0 };
      await denied(member, { type: 'channel_group_save', group });
      await as(owner, { type: 'channel_group_save', group });
      await as(owner, { type: 'channel_arrange', spaceId: space, order: [{ channelId: general, groupId: group.id, position: 3 }] });
      let shown = (await snapshot(member)).channels.find((item) => item.id === general);
      assert.deepEqual([shown.groupId, shown.position], [group.id, 3]);
      assert.deepEqual((await features(member)).channelGroups, [group]);
      await as(owner, { type: 'channel_group_remove', groupId: group.id });
      shown = (await snapshot(member)).channels.find((item) => item.id === general);
      assert.equal(shown.groupId, undefined);
    });

    await t.test('Channel rules cover Masks, dice, links, files, reactions and slow mode', async () => {
      const room = randomUUID();
      await as(owner, { type: 'create_channel', channel: { id: room, spaceId: space, name: 'Escena', description: '' } });
      const set = (patch) => as(owner, { type: 'channel_update', channelId: room, patch });
      const closed = { masks: 'required', dice: false, media: false, links: false, reactions: false };
      await set({ features: closed });
      const mine = mask(member), foreign = mask(helper);
      await as(member, { type: 'mask_save', mask: mine });
      await as(helper, { type: 'mask_save', mask: foreign });
      const wear = (id) => ({ mask: { id, name: 'Falsa', avatar: null, color: '#000000' } });
      await denied(member, say(member, room, 'Sin Máscara'), '22023');
      await denied(member, say(member, room, 'Con la de otra persona', wear(foreign.id)));
      await denied(member, say(member, room, 'www.example.com', wear(mine.id)), '22023');
      await denied(member, say(member, room, '[nhur:media]{"kind":"image"}', wear(mine.id)), '22023');
      await denied(member, say(member, room, '-', { kind: 'roll', roll: { formula: 'd20' }, ...wear(mine.id) }), '22023');
      const spoken = say(member, room, 'Buenas noches', wear(mine.id));
      await as(member, spoken);
      assert.equal((await history(owner, room))[0].mask.name, 'Nara');
      await denied(helper, { type: 'message_react', messageId: spoken.message.id, emoji: '✨', on: true });
      await set({ features: { ...closed, masks: 'off', reactions: true }, slowMode: 60 });
      await as(helper, { type: 'message_react', messageId: spoken.message.id, emoji: '✨', on: true });
      await denied(member, say(member, room, 'Otra vez'), 'PT429');
      await as(helper, say(helper, room, 'El equipo no espera'));
      await as(helper, say(helper, room, 'El equipo no espera'));
    });

    await t.test('Masks belong to their account', async () => {
      const mine = mask(member);
      await as(member, { type: 'mask_save', mask: mine });
      await denied(helper, { type: 'mask_save', mask: { ...mine, ownerId: helper, name: 'Robada' } });
      await denied(helper, { type: 'mask_save', mask: mine });
      await denied(helper, { type: 'mask_remove', maskId: mine.id });
      await denied(outsider, { type: 'mask_save', mask: mask(outsider) });
      await denied(member, { type: 'mask_save', mask: { ...mine, avatar: 'local:' + randomUUID() } }, '22023');
      assert.equal((await features(helper)).masks.find((item) => item.id === mine.id).name, 'Nara');
      assert.deepEqual((await features(outsider)).masks, []);
      await as(member, { type: 'mask_save', mask: { ...mine, archived: true } });
      assert.equal((await features(helper)).masks.some((item) => item.id === mine.id), false);
      assert.equal((await features(member)).masks.find((item) => item.id === mine.id).archived, true);
      await as(member, { type: 'mask_remove', maskId: mine.id });
    });

    await t.test('profiles, follows and daily visits', async () => {
      await as(member, { type: 'profile_card', card: { photo: 'asset:luna', pronouns: 'ella', status: null } });
      assert.equal((await snapshot(member)).profile.card.pronouns, 'ella');
      await as(member, { type: 'space_profile_save', spaceId: space, patch: { name: 'Marea', bio: 'Farera' } });
      const seen = (await features(helper)).spaceProfiles.find((item) => item.userId === member);
      assert.deepEqual([seen.name, seen.bio, seen.avatar], ['Marea', 'Farera', 'asset:luna']);
      await denied(outsider, { type: 'space_profile_save', spaceId: space, patch: { name: 'X' } });
      await denied(member, { type: 'space_profile_save', spaceId: space, patch: { reputation: 999 } }, '22023');

      const visit = (offset) => ({ type: 'check_in', spaceId: space, day: day(offset) });
      const own = async () => (await features(admin)).spaceProfiles.find((item) => item.userId === admin);
      const before = (await own()).reputation;
      await denied(admin, visit(3), '22023');
      await denied(admin, visit(-3), '22023');
      await as(admin, visit(-1));
      await as(admin, visit(0));
      await as(admin, visit(0));
      await as(admin, visit(-1));
      const after = await own();
      assert.deepEqual([after.streak, after.lastCheckIn, after.reputation - before], [2, day(0), 11]);

      await as(member, { type: 'follow', userId: helper, on: true });
      assert.deepEqual((await features(member)).follows, [helper]);
      await as(helper, { type: 'block', userId: member });
      assert.deepEqual((await features(member)).follows, []);
      await denied(member, { type: 'follow', userId: helper, on: true });
      assert.equal((await features(member)).spaceProfiles.some((item) => item.userId === helper), false);
      assert.equal((await features(member)).masks.some((item) => item.ownerId === helper), false);
      await as(helper, { type: 'unblock', userId: member });
    });

    await t.test('a look and what is pinned reach whoever sees the profile, with closed fields', async () => {
      const card = (fields) => ({ type: 'profile_card', card: fields });
      const pins = [{ kind: 'quote', text: 'Siempre hay luz', author: 'Nara' }, { kind: 'image', picture: 'asset:luna', caption: 'Mi faro' },
        { kind: 'link', label: 'Mapa', url: 'https://example.com/mapa' }, { kind: 'space', id: space }];
      const cosmetics = { name: 'neon', frame: 'orbit', aura: 'sparks', bubble: 'bubble-ember' };
      await direct('truncate realtime.sent');
      await as(member, card({ photo: 'asset:luna', pins, cosmetics }));
      const seen = (await features(helper)).spaceProfiles.find((item) => item.userId === member);
      assert.deepEqual([seen.card.pins, seen.card.cosmetics], [pins, cosmetics]);
      const [told] = await direct("select payload->'upsert'->'spaceProfiles'->0 as row from realtime.sent where topic=$1", ['space:' + space]);
      assert.deepEqual(told.row.card.cosmetics, cosmetics);
      for (const wrong of [
        { cosmetics: { name: 'rainbow' } }, { cosmetics: { bubble: 'emotes-night' } }, { cosmetics: { price: 0 } },
        { pins: [{ kind: 'image', picture: 'local:' + randomUUID() }] }, { pins: [{ kind: 'link', label: 'x', url: 'javascript:alert(1)' }] },
        { pins: [pins[0], pins[0]] }, { pins: [{ kind: 'entry', id: space, note: 'x' }] },
        { pins: Array.from({ length: 13 }, (_, n) => ({ kind: 'space', id: 's' + n })) },
      ]) await denied(member, card(wrong), '22023');
    });

    await t.test('folders belong to one account, hold each thing once and give back what they had', async () => {
      const folder = (fields) => ({ id: randomUUID(), ownerId: member, parentId: null, name: 'Carpeta', icon: 'folder',
        color: '#8B5CF6', items: [], updatedAt: '2000-01-01T00:00:00Z', ...fields });
      const save = (value) => ({ type: 'entry_folder_save', folder: value });
      const shown = async (id) => (await features(id)).entryFolders.map((item) => [item.name, item.parentId, item.items]);
      const one = { kind: 'draft', id: randomUUID() }, two = { kind: 'entry', id: randomUUID() };
      const a = folder({ name: ' A ', items: [one, two, one] }), b = folder({ name: 'B', parentId: a.id, items: [two] }),
        c = folder({ name: 'C', parentId: b.id });
      for (const value of [a, b, c]) await as(member, save(value));
      assert.deepEqual(await shown(member), [['A', null, [one]], ['B', a.id, [two]], ['C', b.id, []]]);
      assert.deepEqual(await shown(helper), []);
      await denied(helper, save({ ...a, ownerId: helper }));
      await denied(member, save({ ...a, ownerId: helper }));
      for (const wrong of [{ ...a, parentId: c.id }, folder({ parentId: randomUUID() }), folder({ name: '  ' }),
        folder({ items: [{ kind: 'mask', id: 'x' }] })]) await denied(member, save(wrong), '22023');
      await as(helper, { type: 'entry_folder_remove', folderId: a.id });
      await as(member, { type: 'entry_folder_remove', folderId: b.id });
      assert.deepEqual(await shown(member), [['A', null, [one, two]], ['C', a.id, []]]);
    });

    await t.test('reputation for taking part stops at the daily amount', async () => {
      for (let count = 0; count < 12; count++) await as(helper, writeEntry(helper));
      const [row] = await direct('select earned,reputation from nhur_private.space_profiles where user_id=$1', [helper]);
      assert.deepEqual(row, { earned: 40, reputation: 40 });
    });

    await t.test('Entries keep their format and audience; likes count once', async () => {
      const inside = writeEntry(owner, { audience: 'space', format: 'question', tags: ['mar'], category: 'Dudas',
        cover: 'https://example.com/a.webp' });
      await as(owner, inside);
      await denied(member, writeEntry(member, { audience: 'global' }));
      await denied(member, writeEntry(member, { audience: 'channel' }), '22023');
      await as(owner, writeEntry(owner, { audience: 'global' }));
      const like = { type: 'entry_like', entryId: inside.entry.id, on: true };
      await as(member, like);
      await as(member, like);
      const seen = (await snapshot(member)).entries.find((item) => item.id === inside.entry.id);
      assert.deepEqual([seen.likeCount, seen.commentCount, seen.format, seen.category, seen.tags, seen.audience],
        [1, 0, 'question', 'Dudas', ['mar'], 'space']);
      assert.deepEqual((await features(member)).likes, [inside.entry.id]);
      assert.equal((await snapshot(outsider)).entries.some((item) => item.id === inside.entry.id), false);
      await denied(outsider, like);
    });

    await t.test('a Space that reviews keeps Entries waiting until someone decides', async () => {
      await as(owner, { type: 'space_update', spaceId: space, patch: { presentation: { requireReview: true } } });
      const waiting = writeEntry(member);
      await as(member, waiting);
      const find = async (id) => (await snapshot(id)).entries.find((item) => item.id === waiting.entry.id);
      assert.equal((await find(member)).reviewStatus, 'pending');
      assert.equal(await find(helper), undefined);
      await login(member);
      await assert.rejects(() => call('public.nhur_review_entry($1,true)', [waiting.entry.id]), { code: '42501' });
      await login(admin);
      await call('public.nhur_review_entry($1,true)', [waiting.entry.id]);
      assert.equal((await find(helper)).reviewStatus, undefined);
      await as(owner, { type: 'space_update', spaceId: space, patch: { presentation: { requireReview: false } } });
    });

    const readEntry = async (id, key) => (await snapshot(id)).entries.find((item) => item.id === key);
    const edit = (entryId, revision, patch) => ({ type: 'entry_edit', entryId, revision, patch, at: day(0) });
    const moderate = (entryId, action, fields = {}) => ({ type: 'entry_moderate', entryId, action, reason: 'Fuera de tema',
      expiresAt: null, at: day(0), ...fields });
    const remove = (entryId, reason = '') => ({ type: 'entry_remove', entryId, reason, at: day(0) });

    await t.test('an Entry is edited by its author and its editors, one revision at a time', async () => {
      const person = (userId, role) => ({ userId, name: 'X', role });
      const written = writeEntry(member, { audience: 'space', category: 'Dudas',
        collaborators: [person(helper, 'editor'), person(admin, 'reviewer'), person(outsider, 'editor')] });
      const key = written.entry.id;
      await as(member, written);
      const stored = await readEntry(owner, key);
      // Whoever is not in the Space is left out without losing the Entry.
      assert.deepEqual(stored.collaborators.map((item) => [item.userId, item.role]).sort(),
        [[admin, 'reviewer'], [helper, 'editor']].sort());
      for (const id of [owner, admin, outsider]) await denied(id, edit(key, 1, { title: 'Ajeno' }));
      await denied(helper, edit(key, 1, { audience: 'global' }));
      await denied(helper, edit(key, 1, { collaborators: [] }));
      await denied(member, edit(key, 1, { spaceId: null }), '22023');
      const receipt = randomUUID(), change = edit(key, 1, { title: 'A cuatro manos', category: '', format: 'blog', cover: 'asset:world' });
      await login(helper);
      await push(change, receipt);
      await push(change, receipt);
      const seen = await readEntry(member, key);
      assert.deepEqual([seen.title, seen.revision, seen.authorId, seen.category, seen.cover, !!seen.editedAt],
        ['A cuatro manos', 2, member, undefined, 'asset:world', true]);
      await denied(member, edit(key, 1, { title: 'Sobre la anterior' }), 'NH409');
      const local = randomUUID();
      const picture = (props) => '[nhur:document:v1]\n' + JSON.stringify([{ id: 'i', type: 'image', props, children: [] }]);
      for (const props of [{ url: 'local:' + local }, { url: '', localMediaId: local }]) {
        await denied(member, edit(key, 2, { body: picture(props) }), '22023');
        await denied(member, writeEntry(member, { body: picture(props) }), '22023');
      }
      await as(member, edit(key, 2, { body: picture({ url: 'media:' + local }), collaborators: [] }));
      await denied(helper, edit(key, 3, { title: 'Sin permiso ya' }));
    });

    await t.test('editing cannot rewrite a voted question nor skip the review', async () => {
      const poll = (options, extra = []) => '[nhur:document:v1]\n' + JSON.stringify([
        { id: 'p', type: 'poll', props: { question: '¿Cuál?', options }, children: [] }, ...extra]);
      const entry = writeEntry(member, { body: poll(['Sí', 'No']) }), key = entry.entry.id;
      await as(member, entry);
      await as(helper, { type: 'vote', entryId: key, blockId: 'p', choices: [0], at: day(0) });
      await denied(member, edit(key, 1, { body: poll(['No', 'Sí']) }), '22023');
      await as(member, edit(key, 1, { body: poll(['Sí', 'No'], [{ id: 't', type: 'text', props: { content: 'local: aquí' }, children: [] }]) }));
      await as(owner, { type: 'space_update', spaceId: space, patch: { presentation: { requireReview: true } } });
      await as(member, edit(key, 2, { title: 'Otra cosa' }));
      assert.equal((await readEntry(member, key)).reviewStatus, 'pending');
      assert.equal(await readEntry(helper, key), undefined);
      await as(owner, { type: 'space_update', spaceId: space, patch: { presentation: { requireReview: false } } });
    });

    await t.test('hiding follows the hierarchy, tells the author why and can expire', async () => {
      const mine = writeEntry(member), above = writeEntry(owner), key = mine.entry.id;
      await as(member, mine);
      await as(owner, above);
      await denied(helper, moderate(key, 'hide'));
      await denied(member, moderate(key, 'hide'));
      await as(owner, assign('moderator', helper));
      await denied(helper, moderate(above.entry.id, 'hide'));
      await denied(helper, moderate(key, 'hide', { reason: ' ' }), '22023');
      await denied(helper, moderate(key, 'hide', { expiresAt: '2001-01-01T00:00:00Z' }), '22023');
      await as(admin, { type: 'report', report: { id: randomUUID(), entryId: key, reason: 'Revisar' } });
      await as(helper, moderate(key, 'hide', { expiresAt: new Date(Date.now() + 3_600_000).toISOString() }));
      const seen = await readEntry(member, key);
      assert.deepEqual([seen.reviewStatus, seen.moderation.reason, seen.moderation.actorId, !!seen.moderation.expiresAt],
        ['hidden', 'Fuera de tema', '', true]);
      assert.equal((await readEntry(admin, key)).moderation.actorId, helper);
      assert.equal(await readEntry(outsider, key), undefined);
      assert.deepEqual(await direct('select status from nhur_private.reports where entry_id=$1', [key]), [{ status: 'resolved' }]);
      await direct("update nhur_private.hidden_entries set expires_at=now()-interval '1 second' where entry_id=$1", [key]);
      assert.equal((await readEntry(outsider, key)).reviewStatus, undefined);
      // A decision of the report queue replaces the measure that had ended.
      const again = randomUUID(), aboutHelper = randomUUID(), aboutOwner = randomUUID(), own = writeEntry(helper);
      const decide = (id, reason) => call('public.nhur_review_report($1,$2,$3)', [id, 'hide', reason]);
      const queue = async (id, where = space) => {
        await login(id);
        return (await call('public.nhur_report_queue($1)', [where]))?.open.map((report) => report.id);
      };
      await as(helper, own);
      await as(outsider, { type: 'report', report: { id: again, entryId: key, reason: 'Otra vez' } });
      await as(member, { type: 'report', report: { id: aboutHelper, entryId: own.entry.id, reason: 'Del equipo' } });
      await as(member, { type: 'report', report: { id: aboutOwner, entryId: above.entry.id, reason: 'De quien manda' } });
      // Each one sees what is about people below them, and never what is about themselves.
      assert.equal(await queue(member), undefined);
      assert.deepEqual(await queue(owner), [again, aboutHelper]);
      assert.deepEqual(await queue(helper, 'otro'), []);
      assert.deepEqual(await queue(helper), [again]);
      for (const id of [aboutHelper, aboutOwner]) await assert.rejects(() => decide(id, 'Nada'), { code: '42501' });
      await decide(again, 'Definitivo');
      assert.deepEqual(await queue(helper), []);
      assert.equal((await readEntry(member, key)).moderation.reason, 'Definitivo');
      assert.equal(await readEntry(outsider, key), undefined);
      await as(helper, moderate(key, 'restore'));
      assert.equal((await readEntry(outsider, key)).reviewStatus, undefined);

      await denied(helper, remove(key, 'Incumple las reglas'));
      await denied(admin, remove(key), '22023');
      await as(admin, remove(key, 'Incumple las reglas'));
      assert.equal((await readEntry(member, key)).moderation.kind, 'delete');
      await denied(helper, moderate(key, 'restore'));
      await as(admin, moderate(key, 'restore'));
      const receipt = randomUUID();
      await login(member);
      await push(remove(key), receipt);
      await push(remove(key), receipt);
      assert.equal(await readEntry(owner, key), undefined);
      assert.equal((await direct('select 1 from nhur_private.entries where id=$1', [key])).length, 0);
      await as(owner, assign('moderator', helper, false));
    });

    await t.test('a report about a person reaches only who can decide, and keeps the decision', async () => {
      const report = (userId, spaceId = space) => ({ type: 'member_report', id: randomUUID(), userId, spaceId, reason: 'Acoso', at: day(0) });
      const queue = async (id) => (await features(id)).memberReports;
      const sent = report(member);
      await denied(member, sent, '22023');
      await denied(member, report(outsider));
      await as(helper, sent);
      await as(helper, report(member));
      for (const id of [member, helper, outsider]) assert.deepEqual(await queue(id), []);
      const [seen] = await queue(admin);
      assert.equal((await queue(admin)).length, 1);
      assert.deepEqual([seen.id, seen.userId, seen.reason, seen.spaceId], [sent.id, member, 'Acoso', space]);
      assert.equal(JSON.stringify(seen).includes(helper), false);
      const resolve = { type: 'report_resolve', reportId: sent.id, outcome: 'dismissed', note: 'Hablado', at: day(0) };
      for (const id of [member, helper]) await denied(id, resolve);
      await as(admin, resolve);
      await as(owner, { ...resolve, outcome: 'acted' });
      const { resolution } = (await queue(owner))[0];
      assert.deepEqual([resolution.outcome, resolution.note, resolution.actorId], ['dismissed', 'Hablado', admin]);
      // Nobody decides about their own rank; what concerns the owner goes to the operators.
      const higher = report(admin), top = report(owner), elsewhere = report(member, null);
      for (const operation of [higher, top, elsewhere]) await as(helper, operation);
      assert.equal((await queue(admin)).length, 1);
      assert.deepEqual((await queue(owner)).filter((item) => !item.resolution).map((item) => item.id), [higher.id]);
      await direct('insert into nhur_private.report_operators(user_id) values($1)', [outsider]);
      assert.deepEqual((await queue(outsider)).map((item) => item.id).sort(), [top.id, elsewhere.id].sort());
      await direct('delete from nhur_private.report_operators where user_id=$1', [outsider]);
    });

    await t.test('comments answer one level, on Entries and walls, and erase their text', async () => {
      const entry = writeEntry(owner);
      await as(owner, entry);
      const first = comment(member, 'entry', entry.entry.id);
      await as(member, first);
      const reply = comment(helper, 'entry', entry.entry.id, { parentId: first.comment.id });
      await as(helper, reply);
      await denied(helper, comment(helper, 'entry', entry.entry.id, { parentId: reply.comment.id }), '22023');
      await denied(outsider, comment(outsider, 'entry', entry.entry.id));
      await denied(helper, { ...first, comment: { ...first.comment, authorId: helper, body: 'Cambiado' } });
      await as(member, { ...first, comment: { ...first.comment, body: 'Corregido' } });
      await as(helper, { type: 'comment_like', commentId: first.comment.id, on: true });
      const seen = (await features(owner)).comments.find((item) => item.id === first.comment.id);
      assert.deepEqual([seen.body, !!seen.editedAt, seen.likes, seen.spaceId], ['Corregido', true, [helper], space]);
      await denied(helper, { type: 'comment_remove', commentId: first.comment.id, at: day(0) });
      await as(owner, { type: 'comment_remove', commentId: first.comment.id, at: day(0) });
      const gone = (await features(member)).comments.find((item) => item.id === first.comment.id);
      assert.deepEqual([gone.body, !!gone.deletedAt, gone.likes], ['', true, []]);

      const wall = comment(helper, 'profile', member, { spaceId: space });
      await as(helper, wall);
      await denied(outsider, comment(outsider, 'profile', member));
      assert.ok((await features(member)).comments.some((item) => item.id === wall.comment.id));
      assert.equal((await features(outsider)).comments.some((item) => item.id === wall.comment.id), false);
      await as(member, { type: 'block', userId: helper });
      assert.equal((await features(member)).comments.some((item) => item.authorId === helper), false);
      assert.equal((await features(helper)).comments.some((item) => item.authorId === member), false);
      await denied(helper, comment(helper, 'profile', member, { spaceId: space }));
      await as(member, { type: 'unblock', userId: helper });
    });

    await t.test('one vote per person; a quiz answer is final', async () => {
      const body = (props) => '[nhur:document:v1]\n' + JSON.stringify([{ id: 'caja', type: 'container', props: {}, children: [
        { id: 'p1', type: 'poll', props: { question: '¿Mar o montaña?', options: ['Mar', 'Montaña'], ...props }, children: [] }] }]);
      const poll = writeEntry(owner, { body: body({}), format: 'poll' }),
        quiz = writeEntry(owner, { body: body({ answers: [1] }), format: 'quiz' });
      await as(owner, poll);
      await as(owner, quiz);
      const vote = (entry, choices, blockId = 'p1') => ({ type: 'vote', entryId: entry.entry.id, blockId, choices, at: day(0) });
      await as(member, vote(poll, [0]));
      await as(member, vote(poll, [1]));
      const votes = (await features(owner)).votes.filter((item) => item.entryId === poll.entry.id);
      assert.deepEqual(votes.map((item) => [item.userId, item.choices]), [[member, [1]]]);
      await denied(member, vote(poll, [2]), '22023');
      await denied(member, vote(poll, [0, 1]), '22023');
      await denied(member, vote(poll, []), '22023');
      await denied(member, vote(poll, [0], 'otro'), '22023');
      await as(member, vote(quiz, [0]));
      await denied(member, vote(quiz, [1]), '22023');
      await denied(outsider, vote(poll, [0]));
    });

    await t.test('wiki pages are proposed, reviewed and stay readable while an edit waits', async () => {
      const category = { id: randomUUID(), spaceId: space, parentId: null, name: 'Lugares', description: '', icon: 'map',
        cover: null, position: 0 };
      await denied(member, { type: 'wiki_category_save', category });
      await as(owner, { type: 'wiki_category_save', category });
      await denied(owner, { type: 'wiki_category_save', category: { ...category, parentId: category.id } }, '22023');
      const proposal = page(member, { categoryId: category.id, status: 'approved' });
      const save = (value) => ({ type: 'wiki_page_save', page: value });
      const review = (approve) => ({ type: 'wiki_page_review', pageId: proposal.id, approve, note: 'Revisado', at: day(0) });
      const read = async (id) => (await features(id)).wikiPages.find((item) => item.id === proposal.id);
      await as(member, save(proposal));
      assert.equal((await read(member)).status, 'submitted');
      assert.equal(await read(helper), undefined);
      await denied(member, review(true));
      await denied(helper, save({ ...proposal, body: 'Ajeno' }));
      await denied(admin, { ...review(false), note: '' }, '22023');
      await as(admin, review(false));
      assert.deepEqual([(await read(member)).status, (await read(member)).reviewNote], ['rejected', 'Revisado']);
      await as(member, save({ ...proposal, status: 'submitted' }));
      await as(admin, review(true));
      assert.equal((await read(helper)).body, 'Luz');
      await as(member, save({ ...proposal, body: 'Sombra' }));
      assert.deepEqual([(await read(helper)).status, (await read(helper)).body], ['approved', 'Luz']);
      assert.deepEqual([(await read(admin)).status, (await read(admin)).body], ['submitted', 'Sombra']);
      for (const id of [helper, member]) await denied(id, { type: 'wiki_page_remove', pageId: proposal.id });
      await as(owner, { type: 'wiki_category_remove', categoryId: category.id });
      assert.equal((await read(admin)).categoryId, null);
      await as(helper, comment(helper, 'wiki', proposal.id));
    });

    await t.test('members are listed in pages, only to members', async () => {
      await login(member);
      const first = await call('public.nhur_space_members($1,null,3)', [space]);
      assert.ok(first.members.every((item) => Number.isInteger(item.followerCount)));
      const last = await call('public.nhur_space_members($1,$2,3)', [space, first.members[2].userId]);
      assert.deepEqual([first.members.length, first.hasMore, last.members.length, last.hasMore], [3, true, 1, false]);
      await login(outsider);
      await assert.rejects(() => call('public.nhur_space_members($1)', [space]), { code: '42501' });
    });

    await t.test('a mute stops writing and expires; a ban closes the Space until it is lifted', async () => {
      const entry = writeEntry(owner);
      await as(owner, entry);
      await denied(member, sanction(member, helper, 'mute'));
      await denied(helper, sanction(helper, admin, 'mute'));
      await denied(helper, sanction(helper, member, 'ban'));
      await denied(admin, sanction(admin, owner, 'ban'));
      await denied(helper, sanction(admin, member, 'mute'));
      await denied(helper, sanction(helper, member, 'mute', { reason: ' ' }), '22023');
      await denied(helper, sanction(helper, member, 'mute', { expiresAt: '2001-01-01T00:00:00Z' }), '22023');
      const mute = sanction(helper, member, 'mute', { expiresAt: new Date(Date.now() + 3_600_000).toISOString() });
      await as(helper, mute);
      for (const operation of [say(member, general, 'Hola'), writeEntry(member), comment(member, 'entry', entry.entry.id),
        { type: 'entry_like', entryId: entry.entry.id, on: true }, { type: 'mask_save', mask: mask(member) },
        { type: 'wiki_page_save', page: page(member) }]) await denied(member, operation);
      assert.ok((await history(member, general)) instanceof Array);
      const own = (await features(member)).moderationActions;
      assert.deepEqual([own.length, own[0].reason, own[0].actorId], [1, 'Incumple las normas', '']);
      assert.equal((await features(admin)).moderationActions[0].actorId, helper);
      await direct("update nhur_private.moderation_actions set expires_at=now()-interval '1 second' where id=$1", [mute.action.id]);
      await as(member, say(member, general, 'De vuelta'));

      const ban = sanction(admin, member, 'ban');
      await as(admin, ban);
      assert.equal(await spaceFor(member), undefined);
      const shut = await snapshot(member);
      assert.deepEqual([shut.memberships, shut.channels, shut.messages, shut.entries], [[], [], [], []]);
      await denied(member, { type: 'join', spaceId: space });
      await denied(member, say(member, general, 'Hola'));
      await login(owner);
      const invitation = await call('public.nhur_issue_invitation($1,1,1)', [space]);
      await login(member);
      await assert.rejects(() => call('public.nhur_redeem_invitation($1)', [invitation.code]), { code: '42501' });
      const [left] = await direct("select payload from realtime.sent where event='feature' and payload->'remove' ? 'spaceProfiles'");
      assert.deepEqual(left.payload.remove, { spaceProfiles: [`${space}:${member}`] });
      const lift = { type: 'member_restore', actionId: ban.action.id, at: day(0) };
      await denied(helper, lift);
      await as(admin, lift);
      await as(member, { type: 'join', spaceId: space });
      assert.ok((await features(admin)).moderationActions.find((item) => item.id === ban.action.id).revokedAt);
      await as(admin, sanction(admin, member, 'kick'));
      assert.equal((await snapshot(member)).memberships.length, 0);
      await as(member, { type: 'join', spaceId: space });
    });

    await t.test('shared topics never carry waiting pages, closed Channels or blocked authors', async () => {
      const topics = async () => direct("select payload,event,topic from realtime.sent where topic like 'space:%' and event='feature'");
      await direct('truncate realtime.sent');
      await as(member, { type: 'wiki_page_save', page: page(member) });
      const room = randomUUID();
      await as(owner, { type: 'create_channel', channel: { id: room, spaceId: space, name: 'Privado', description: '' } });
      await as(owner, { type: 'channel_update', channelId: room, patch: { access: 'invite' } });
      const closed = writeEntry(owner, { channelId: room });
      await as(owner, closed);
      await as(owner, comment(owner, 'entry', closed.entry.id));
      assert.deepEqual(await topics(), []);
      const open = writeEntry(owner);
      await as(owner, open);
      await as(owner, comment(owner, 'entry', open.entry.id));
      const [sent] = await topics();
      assert.equal(sent.payload.upsert.comments[0].authorId, owner);
      await as(member, { type: 'block', userId: owner });
      await direct('truncate realtime.sent');
      await as(owner, comment(owner, 'entry', open.entry.id));
      assert.deepEqual(await topics(), []);
      await as(member, { type: 'unblock', userId: owner });
    });

    await t.test('leaving Nhur takes personal data and keeps what belongs to others', async () => {
      const kept = page(member), draft = page(member, { status: 'draft' });
      await as(member, { type: 'wiki_page_save', page: kept });
      await as(admin, { type: 'wiki_page_review', pageId: kept.id, approve: true, note: '', at: day(0) });
      await as(member, { type: 'wiki_page_save', page: { ...kept, body: 'Propuesta' } });
      await as(member, { type: 'wiki_page_save', page: draft });
      const entry = writeEntry(owner);
      await as(owner, entry);
      const opened = comment(member, 'entry', entry.entry.id);
      await as(member, opened);
      const answer = comment(helper, 'entry', entry.entry.id, { parentId: opened.comment.id });
      await as(helper, answer);
      await login(owner);
      await direct('delete from auth.users where id=$1', [member]);
      const rows = await features(helper);
      const left = rows.wikiPages.find((item) => item.id === kept.id);
      assert.deepEqual([left.status, left.body, left.authorId, left.authorName], ['approved', 'Luz', '', 'Miembro']);
      assert.equal((await direct('select 1 from nhur_private.wiki_pages where id=$1', [draft.id])).length, 0);
      assert.equal(rows.comments.find((item) => item.id === answer.comment.id).parentId, null);
      assert.equal(JSON.stringify(rows).includes(member), false);
    });
  } finally {
    await db.close();
  }
});
