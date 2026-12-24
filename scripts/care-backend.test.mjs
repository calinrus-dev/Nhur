import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openBackend } from './backend-bench.mjs';

test('care: ages, ratings and reports on the server', async (t) => {
  const accounts = Array.from({ length: 9 }, randomUUID);
  const [owner, admin, adult, proven, teen, kid, child, unknown, operator] = accounts;
  const space = randomUUID(), general = randomUUID();
  const { db, login, direct, call, as, denied, snapshot, features, history, sent, quiet } = await openBackend(accounts);
  /** Who of these accounts passes a check, by name, to compare a whole row of the table of ages at once. */
  const people = { owner, admin, adult, proven, teen, kid, unknown };
  const whoPasses = async (check) => {
    const found = [];
    for (const [name, id] of Object.entries(people)) if (await check(id)) found.push(name);
    return found;
  };

  // Someone whose birthday was yesterday.
  const born = (years) => {
    const day = new Date();
    day.setUTCDate(day.getUTCDate() - 1);
    day.setUTCFullYear(day.getUTCFullYear() - years);
    return day.toISOString().slice(0, 10);
  };
  const at = new Date().toISOString();
  const declare = (birthDate) => ({ type: 'age_declare', birthDate, at });
  const correct = (birthDate) => ({ type: 'age_correct', birthDate, at });
  const mark = (age, ...reasons) => ({ age, reasons });
  const rate = (kind, id, rating) => ({ type: 'content_rate', target: { kind, id }, rating, at });
  const entry = (authorId, fields = {}) => ({ type: 'entry', entry: {
    id: randomUUID(), spaceId: space, channelId: null, authorId, title: 'Título', body: 'Cuerpo', art: null, ...fields } });
  const say = (authorId, body, extra = {}) => ({ type: 'message', message: {
    id: randomUUID(), channelId: general, authorId, authorName: 'X', body, createdAt: at, ...extra } });
  const page = (authorId, fields = {}) => ({ type: 'wiki_page_save', page: { id: randomUUID(), spaceId: space, categoryId: null,
    title: 'El faro', summary: '', cover: null, body: 'Luz', infobox: [], tags: [], authorId, authorName: 'X',
    status: 'submitted', createdAt: at, updatedAt: at, ...fields } });
  const mask = (ownerId, fields = {}) => ({ type: 'mask_save', mask: { id: randomUUID(), ownerId, spaceId: space, name: 'Nara',
    tagline: '', avatar: null, cover: null, color: '#aa33cc', sections: [], updatedAt: at, ...fields } });
  const look = (rating) => ({ type: 'space_update', spaceId: space, patch: { presentation: { rating } } });
  const reads = (key) => async (id) => (await snapshot(id)).entries.some((item) => item.id === key);

  try {
    await direct('insert into nhur_private.report_operators(user_id) values($1)', [operator]);
    await as(owner, { type: 'create_space', generalChannelId: general, space: { id: space, name: 'Faro', category: 'Rol',
      description: 'Un faro', art: 'role', rules: [], visibility: 'public' } });
    for (const id of [admin, adult, proven, teen, kid, child, unknown]) await as(id, { type: 'join', spaceId: space });
    await as(owner, { type: 'role_assign', spaceId: space, roleId: 'admin', userId: admin, on: true });

    await t.test('a birth date is kept once, and only its own account reads it', async () => {
      for (const wrong of ['2020-02-30', '3000-01-01', '1500-01-01', 'ayer', 2000]) await denied(adult, declare(wrong), '22023');
      for (const [id, years] of [[owner, 40], [admin, 30], [adult, 30], [proven, 30], [teen, 16], [kid, 15]]) await as(id, declare(born(years)));
      const { age } = await snapshot(adult);
      assert.deepEqual(Object.keys(age).sort(), ['birthDate', 'declaredAt']);
      assert.equal(age.birthDate, born(30));
      await denied(adult, declare(born(50)));
      assert.equal('age' in (await snapshot(unknown)), false);
      const told = JSON.stringify([await snapshot(admin), await features(admin)]);
      for (const years of [15, 16, 40]) assert.ok(!told.includes(born(years)), 'another account sees a birth date');
      await assert.rejects(() => db.query('select * from nhur_private.ages'), /permission denied/);
      await denied(adult, { type: 'age_prove', proof: { threshold: 18, method: 'provider', at } }, '22023');
      await direct("update nhur_private.ages set proof_threshold=18,proof_method='provider',proof_at=now() where user_id=$1", [proven]);
    });

    await t.test('below the minimum age the account closes, and answering again does not open it', async () => {
      await as(child, declare(born(13)));
      const closed = await snapshot(child);
      assert.deepEqual(Object.keys(closed.age).sort(), ['declaredAt', 'refused']);
      assert.deepEqual([closed.spaces, closed.channels, closed.entries, closed.messages], [[], [], [], []]);
      assert.deepEqual(await direct('select birth_date from nhur_private.ages where user_id=$1', [child]), [{ birth_date: null }]);
      await denied(child, declare(born(30)));
      await denied(child, say(child, 'Hola'));
      await denied(child, { type: 'join', spaceId: space });
      await denied(child, { type: 'profile', profile: { name: 'X', bio: '', interests: '', avatar: '', identities: {} } });
      await as(child, { type: 'block', userId: adult });
      await as(child, { type: 'unblock', userId: adult });
      await as(child, correct(born(15)));
      await denied(child, correct(born(20)));
      assert.equal((await snapshot(child)).age.correction.birthDate, born(15));
      await denied(child, say(child, 'Hola'));
      await direct('select nhur_private.review_age($1,true)', [child]);
      const open = await snapshot(child);
      assert.deepEqual(Object.keys(open.age).sort(), ['birthDate', 'declaredAt']);
      assert.ok(open.spaces.some((item) => item.id === space));
      await as(child, correct(born(40)));
      await direct('select nhur_private.review_age($1,false)', [child]);
      assert.equal((await snapshot(child)).age.birthDate, born(15));
    });

    await t.test('each age opens what the rule says, in Global, a Space or a Channel', async () => {
      for (const place of [{ spaceId: null }, {}]) {
        const older = entry(adult, { ...place, rating: mark(16, 'horror') }), adults = entry(proven, { ...place, rating: mark(18) });
        await as(adult, older);
        await as(proven, adults);
        const inside = 'spaceId' in place ? [] : ['owner'];
        assert.deepEqual(await whoPasses(reads(older.entry.id)), ['owner', 'admin', 'adult', 'proven', 'teen']);
        assert.deepEqual(await whoPasses(reads(adults.entry.id)), [...inside, 'proven']);
        assert.deepEqual((await snapshot(teen)).entries.find((item) => item.id === older.entry.id).rating, { age: 16, reasons: ['horror'] });
        await denied(kid, { type: 'entry_like', entryId: older.entry.id, on: true });
      }
      await as(owner, { type: 'channel_update', channelId: general, patch: { rating: mark(16) } });
      assert.deepEqual(await whoPasses(async (id) => (await snapshot(id)).channels.some((item) => item.id === general)),
        ['owner', 'admin', 'adult', 'proven', 'teen']);
      await login(kid);
      await assert.rejects(() => call('public.nhur_channel_history($1)', [general]), { code: '42501' });
      assert.equal(await call('public.nhur_topic_access($1,false)', ['channel:' + general]), false);
      await denied(kid, say(kid, 'Hola'));
      await as(owner, { type: 'channel_update', channelId: general, patch: { rating: mark(0) } });
      assert.equal('rating' in (await snapshot(kid)).channels.find((item) => item.id === general), false);
    });

    await t.test('a Space for adults closes for its members too, who can still leave', async () => {
      await login(owner);
      const code = await call('public.nhur_issue_invitation($1)', [space]).catch(() => null);
      await as(owner, look(mark(18, 'violence')));
      assert.deepEqual(await whoPasses(async (id) => (await snapshot(id)).spaces.some((item) => item.id === space)), ['owner', 'proven']);
      assert.deepEqual((await features(adult)).spaceProfiles, []);
      await login(adult);
      await assert.rejects(() => call('public.nhur_space_members($1)', [space]), { code: '42501' });
      assert.equal(await call('public.nhur_topic_access($1,false)', ['space:' + space]), false);
      await denied(admin, { type: 'space_update', spaceId: space, patch: { name: 'Otro' } });
      await denied(operator, { type: 'join', spaceId: space });
      if (code) {
        await login(operator);
        await assert.rejects(() => call('public.nhur_redeem_invitation($1)', [code.code ?? code]), { code: '42501' });
      }
      await as(child, { type: 'space_leave', spaceId: space });
      await as(owner, look(mark(0)));
      const shown = (await snapshot(child)).spaces.find((item) => item.id === space);
      assert.equal('rating' in (shown.presentation ?? {}), false);
    });

    await t.test('a message for an older age keeps its place and nothing of what it says', async () => {
      await quiet();
      const secret = say(proven, 'Secreto', { rating: mark(18, 'gore') });
      await as(proven, secret);
      const answer = say(proven, 'Como te decía', { replyTo: { id: secret.message.id } });
      await as(proven, answer);
      const [mine, quoted] = (await history(proven, general)).slice(-2);
      assert.equal(mine.body, 'Secreto');
      assert.equal(quoted.replyTo.preview, 'Mensaje tapado · +18 · Sangre o heridas');
      const shut = (await history(adult, general)).find((item) => item.id === secret.message.id);
      assert.deepEqual([shut.body, shut.rating, shut.authorId], ['', { age: 18, reasons: ['gore'] }, proven]);
      assert.ok(!JSON.stringify(await snapshot(adult)).includes('Secreto'));
      const topic = await sent('channel:' + general);
      assert.equal(topic[0].event, 'refresh');
      assert.ok(!JSON.stringify(topic).includes('Secreto'));

      const spoiler = say(adult, 'Muere al final', { rating: mark(0, 'spoiler') });
      await as(adult, spoiler);
      const { payload } = (await sent('channel:' + general)).findLast((row) => row.event === 'message');
      assert.deepEqual(payload.message.rating, { age: 0, reasons: ['spoiler'] });

      for (const id of [proven, adult]) await as(id, { type: 'direct_policy', policy: 'shared' });
      const whisper = { type: 'direct_message', peerId: adult, messageId: randomUUID(), body: 'Entre adultos', createdAt: at, rating: mark(18) };
      await as(proven, whisper);
      const [received] = await history(adult, 'dm:' + proven);
      assert.deepEqual([received.body, received.rating.age], ['', 18]);
      assert.ok(!JSON.stringify(await sent('user:' + adult)).includes('Entre adultos'));
      await as(proven, rate('message', 'dmmsg:' + whisper.messageId, null));
      assert.equal((await history(adult, 'dm:' + proven))[0].body, 'Entre adultos');
    });

    await t.test('the mark of the team stays until the team takes it away', async () => {
      const written = entry(adult), key = written.entry.id;
      const ratingOf = async (id = adult) => (await snapshot(id)).entries.find((item) => item.id === key)?.rating;
      await as(adult, written);
      await denied(teen, rate('entry', key, mark(16)));
      await denied(adult, rate('entry', key, mark(16, 'sexo')), '22023');
      await as(admin, rate('entry', key, mark(16, 'violence')));
      assert.deepEqual(await ratingOf(), { age: 16, reasons: ['violence'], team: true });
      await denied(adult, rate('entry', key, mark(0, 'violence')));
      await denied(adult, rate('entry', key, null));
      const edit = (revision, patch) => ({ type: 'entry_edit', entryId: key, revision, patch, at });
      await as(adult, edit(1, { title: 'Otro', rating: mark(0) }));
      assert.deepEqual(await ratingOf(), { age: 16, reasons: ['violence'], team: true });
      await as(adult, rate('entry', key, mark(16, 'violence', 'horror')));
      assert.deepEqual(await ratingOf(), { age: 16, reasons: ['violence', 'horror'], team: true });
      await as(admin, rate('entry', key, null));
      assert.equal(await ratingOf(), undefined);
      // Nobody marks what belongs to someone of their rank or above.
      const above = entry(owner);
      await as(owner, above);
      await denied(admin, rate('entry', above.entry.id, mark(16)));
      const line = say(teen, 'Una broma');
      await as(teen, line);
      await as(admin, rate('message', line.message.id, mark(16, 'language')));
      assert.equal((await history(kid, general)).find((item) => item.id === line.message.id).body, '');
    });

    await t.test('nobody marks above their own age, whatever they write', async () => {
      await as(teen, entry(teen, { rating: mark(16) }));
      for (const operation of [entry(teen, { rating: mark(18) }), say(teen, 'Hola', { rating: mark(18) }), mask(teen, { rating: mark(18) }),
        page(teen, { rating: mark(18) }), entry(kid, { rating: mark(16) }), say(kid, 'Hola', { rating: mark(16) })]) await denied(operation.entry?.authorId ?? operation.message?.authorId ?? operation.mask?.ownerId ?? operation.page.authorId, operation);
    });

    await t.test('Masks and wiki pages follow the same rule, also while an edit waits', async () => {
      const face = mask(adult, { rating: mark(16) }), written = page(adult, { rating: mark(16, 'distress') });
      await quiet();
      await as(adult, face);
      await as(adult, written);
      await as(admin, { type: 'wiki_page_review', pageId: written.page.id, approve: true, note: '' });
      assert.ok(!JSON.stringify(await sent('space:' + space)).includes('Nara'));
      const has = (list, key) => async (id) => (await features(id))[list].some((item) => item.id === key);
      assert.deepEqual(await whoPasses(has('masks', face.mask.id)), ['owner', 'admin', 'adult', 'proven', 'teen']);
      assert.deepEqual(await whoPasses(has('wikiPages', written.page.id)), ['owner', 'admin', 'adult', 'proven', 'teen']);
      // A milder mark on the edit does not open the text that is still published.
      await as(adult, { ...written, page: { ...written.page, title: 'Sin aviso', rating: mark(0) } });
      assert.deepEqual(await whoPasses(has('wikiPages', written.page.id)), ['owner', 'admin', 'adult', 'proven', 'teen']);
      const read = (await features(teen)).wikiPages.find((item) => item.id === written.page.id);
      assert.deepEqual([read.title, read.rating], ['El faro', { age: 16, reasons: ['distress'] }]);
      await as(admin, { type: 'wiki_page_review', pageId: written.page.id, approve: true, note: '' });
      assert.ok(await has('wikiPages', written.page.id)(kid));
    });

    await t.test('a minor is written only by people they know, and nobody hears that they are there', async () => {
      await denied(teen, { type: 'direct_policy', policy: 'shared' });
      await as(unknown, { type: 'direct_policy', policy: 'shared' });
      await as(unknown, declare(born(17)));
      assert.equal((await snapshot(unknown)).directPolicy, 'existing');
      await denied(adult, { type: 'direct_message', peerId: unknown, messageId: randomUUID(), body: 'Hola', createdAt: at });
      const publishes = async (id) => { await login(id); return call('public.nhur_topic_access($1,true)', ['space:' + space]); };
      assert.deepEqual([await publishes(adult), await publishes(teen)], [true, false]);
      // Without a Space in common nobody reads a wall. A different answer would tell who has said to be a minor.
      for (const wall of [adult, teen]) await as(operator, { type: 'follow', userId: wall, on: true });
      const note = (id) => ({ type: 'comment_save', comment: { id: randomUUID(), target: 'profile', targetId: id, spaceId: null,
        parentId: null, authorId: id, authorName: 'X', body: 'En mi muro', createdAt: at, likes: [] } });
      for (const id of [adult, teen]) await as(id, note(id));
      assert.deepEqual((await features(operator)).comments, []);
      const visit = (id) => { const { comment } = note(id); return { type: 'comment_save', comment: { ...comment, authorId: operator } }; };
      for (const id of [adult, teen]) await denied(operator, visit(id));
    });

    await t.test('a report says what it is about, and the urgent ones also reach the operators', async () => {
      const line = say(teen, 'Mensaje malo');
      await as(teen, line);
      const about = (category, id = line.message.id) => ({ type: 'message_report', id: randomUUID(), messageId: id, reason: 'Motivo', category, at });
      await denied(kid, about('otra cosa'), '22023');
      await quiet();
      await as(kid, about('spam'));
      await as(kid, about('spam'));
      assert.deepEqual((await features(admin)).memberReports.map((item) => item.category), ['spam']);
      assert.deepEqual((await features(operator)).memberReports, []);
      assert.deepEqual(await sent('user:' + operator), []);
      await as(kid, about('threat'));
      assert.deepEqual((await features(admin)).memberReports.map((item) => item.category).sort(), ['spam', 'threat']);
      assert.deepEqual((await features(operator)).memberReports.map((item) => item.category), ['threat']);
      assert.equal((await sent('user:' + operator)).length, 1);
      await as(kid, { type: 'member_report', id: randomUUID(), userId: teen, spaceId: space, reason: 'Motivo', at });
      assert.equal((await features(admin)).memberReports.length, 3);

      const written = entry(teen);
      await as(teen, written);
      await as(kid, { type: 'report', report: { id: randomUUID(), entryId: written.entry.id, reason: 'Motivo', category: 'hate', createdAt: at } });
      await login(admin);
      assert.deepEqual((await call('public.nhur_report_queue($1)', [space])).open.map((item) => item.category), ['hate']);
    });

    await t.test('a wiki page is reported to who reviews it and a Space to the operators', async () => {
      await direct('delete from nhur_private.conduct_reports');
      const written = page(teen);
      await as(teen, written);
      await as(admin, { type: 'wiki_page_review', pageId: written.page.id, approve: true, note: '' });
      const care = (kind, id, category = 'other') => ({ type: 'care_report', report: { id: randomUUID(), target: { kind, id }, category, reason: 'Motivo', createdAt: at } });
      await as(kid, care('wiki', written.page.id));
      await as(kid, care('wiki', written.page.id));
      const [received, ...rest] = (await features(admin)).memberReports;
      assert.deepEqual([received.userId, received.excerpt, rest.length], [teen, 'Página de la wiki «El faro»', 0]);
      assert.deepEqual((await features(operator)).memberReports, []);
      await as(kid, care('space', space, 'illegal'));
      assert.equal((await features(admin)).memberReports.length, 1);
      assert.deepEqual((await features(operator)).memberReports.map((item) => item.excerpt), ['Entorno «Faro»']);
      await denied(teen, care('wiki', written.page.id), '22023');
      await denied(owner, care('space', space), '22023');
      await denied(kid, care('space', randomUUID()));
      assert.deepEqual((await features(kid)).careReports.map((item) => item.target),
        [{ kind: 'wiki', id: written.page.id }, { kind: 'space', id: space }]);
      assert.deepEqual((await features(teen)).careReports, []);
    });

    await t.test('a role keeps the drawing of its crest', async () => {
      const crest = (fields) => ({ type: 'role_save', spaceId: space, role: { id: 'guardia', name: 'Guardia', color: 'mint', rank: 10, permissions: [], ...fields } });
      await denied(owner, crest({ shape: 'nube' }), '22023');
      await as(owner, crest({ icon: 'moon', shape: 'gem' }));
      const [role] = (await snapshot(teen)).spaces.find((item) => item.id === space).presentation.roles;
      assert.deepEqual([role.icon, role.shape], ['moon', 'gem']);
    });
  } finally {
    await db.close();
  }
});
