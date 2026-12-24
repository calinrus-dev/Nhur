import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { openBackend } from './backend-bench.mjs';

test('governance: rules, measures, appeals, filters, votes and ownership on the server', async (t) => {
  const accounts = Array.from({ length: 9 }, randomUUID);
  const [owner, admin, mod, guard, ana, beto, late, outsider, operator] = accounts;
  const space = randomUUID(), general = randomUUID();
  const { db, login, direct, call, as, denied, snapshot, features, history, sent, quiet, leave } = await openBackend(accounts);

  const at = new Date().toISOString(), DAY = 86_400_000;
  const after = (days) => new Date(Date.now() + days * DAY).toISOString();
  const say = (authorId, body, extra = {}) => ({ type: 'message', message: { id: randomUUID(), channelId: general, authorId, body, createdAt: at, ...extra } });
  const entry = (authorId, fields = {}) => ({ type: 'entry', entry: { id: randomUUID(), spaceId: space, channelId: null, authorId, title: 'Título', body: 'Cuerpo', art: null, ...fields } });
  const measure = (targetId, kind, fields = {}) => ({ type: 'measure_apply', at, measure: { id: randomUUID(), spaceId: space, targetId, kind,
    ruleId: null, reason: 'Motivo que lee', expiresAt: null, content: null, reportId: null, heldId: null, ...fields } });
  const lift = (item) => ({ type: 'measure_lift', caseId: item.measure.id, reason: 'Fue un error', at });
  const appeal = (item) => ({ type: 'appeal_send', caseId: item.measure.id, text: 'No fui yo', at });
  const decide = (item, outcome, reduced = null) => ({ type: 'appeal_decide', caseId: item.measure.id, outcome, reply: 'Lo hemos mirado', reduced, at });
  const rule = (id, title, detail = '') => ({ id, title, detail });
  const charter = (version, rules, spaceId = space) => ({ type: 'charter_save', spaceId, version, rules, note: '', at });
  const vote = (authorOf, fields = {}) => ({ type: 'proposal_open', at, proposal: { id: randomUUID(), spaceId: space, title: 'Una propuesta', detail: '',
    options: ['Sí', 'No'], change: { kind: 'other' }, closesAt: after(1), quorum: 1, ...fields } });
  const ballot = (item, option) => ({ type: 'proposal_vote', proposalId: item.proposal.id, option, at });
  const inSpace = async (id) => (await snapshot(id)).spaces.find((item) => item.id === space);
  const caseFor = async (id, item) => (await features(id)).measureCases.find((row) => row.id === item.measure.id);
  const isMember = async (id) => (await snapshot(id)).memberships.includes(space);
  const body = async (id, key) => (await history(id, general)).find((row) => row.id === key)?.body;

  try {
    await direct('insert into nhur_private.report_operators(user_id) values($1)', [operator]);
    await as(owner, { type: 'create_space', generalChannelId: general, space: { id: space, name: 'Faro', category: 'Rol', description: 'Un faro',
      art: 'role', rules: ['Respeto: trata bien a la gente', 'Nada de destripes'], visibility: 'public' } });
    for (const id of [admin, mod, guard, ana, beto]) await as(id, { type: 'join', spaceId: space });
    for (const [roleId, userId] of [['admin', admin], ['moderator', mod]]) await as(owner, { type: 'role_assign', spaceId: space, roleId, userId, on: true });
    await as(owner, { type: 'role_save', spaceId: space, role: { id: 'guardia', name: 'Guardia', color: 'mint', rank: 20, permissions: ['mute_members'] } });
    await as(owner, { type: 'role_save', spaceId: space, role: { id: 'vecindad', name: 'Vecindad', color: 'mint', rank: 5, permissions: [] } });
    await as(owner, { type: 'role_assign', spaceId: space, roleId: 'guardia', userId: guard, on: true });

    await t.test('rules keep their versions, also when someone writes them as plain text', async () => {
      await as(ana, { type: 'charter_accept', spaceId: space, version: 1, at });
      await denied(ana, { type: 'charter_accept', spaceId: space, version: 2, at }, 'NH409');
      const respect = rule('respeto', 'Respeto', 'trata bien a la gente'), quiet = rule('silencio', 'Silencio de noche');
      await denied(ana, charter(1, [respect]));
      await denied(owner, charter(1, [respect, respect]), '22023');
      await denied(owner, charter(1, Array.from({ length: 21 }, (_, index) => rule('r' + index, 'Norma'))), '22023');
      await as(owner, charter(1, [respect, quiet]));
      await denied(owner, charter(1, [respect]), 'NH409');
      assert.deepEqual((await inSpace(ana)).rules, ['Respeto: trata bien a la gente', 'Silencio de noche']);
      const [kept] = (await features(ana)).charters;
      assert.deepEqual([kept.version, kept.previous.map((old) => [old.version, old.rules[1].title])], [2, [[1, 'Nada de destripes']]]);
      assert.deepEqual((await features(outsider)).charters[0].previous, []);
      assert.equal((await features(owner)).charterAcceptances[0].version, 2);
      await as(owner, { type: 'space_update', spaceId: space, patch: { rules: ['Silencio de noche', 'Una nueva'] } });
      await denied(owner, charter(2, [respect]), 'NH409');
      await as(ana, { type: 'charter_accept', spaceId: space, version: 3, at });
      // A rule that is still there keeps its name for the measures.
      const warned = measure(ana, 'warn', { ruleId: 'silencio' });
      await as(mod, warned);
      assert.equal((await caseFor(ana, warned)).ruleTitle, 'Silencio de noche');
      await denied(mod, measure(ana, 'warn', { ruleId: 'respeto' }), '22023');
    });

    await t.test('the person reads why and not who; the rest of the members, neither', async () => {
      const spoken = say(ana, 'Un insulto', { roll: undefined });
      await as(ana, spoken);
      await as(beto, { type: 'message_react', messageId: spoken.message.id, emoji: '👀', on: true });
      const removed = measure(ana, 'remove', { content: { kind: 'message', id: spoken.message.id } });
      await as(mod, removed);
      const seen = await caseFor(ana, removed), whole = await caseFor(admin, removed);
      assert.deepEqual([seen.reason, seen.content.excerpt, 'actorId' in seen, 'before' in seen, 'reportId' in seen], ['Motivo que lee', 'Un insulto', false, false, false]);
      assert.deepEqual([whole.actorId, 'kept' in whole], [mod, false]);
      assert.equal(await caseFor(beto, removed), undefined);
      const line = (await features(beto)).measureLog.find((row) => row.id === removed.measure.id);
      assert.deepEqual(Object.keys(line).sort(), ['day', 'days', 'id', 'kind', 'outcome', 'ruleTitle', 'spaceId']);
      assert.deepEqual([line.kind, line.days, line.outcome], ['remove', 0, 'standing']);
      assert.equal(await body(beto, spoken.message.id), '');
      await as(admin, lift(removed));
      const back = (await history(beto, general)).find((row) => row.id === spoken.message.id);
      assert.deepEqual([back.body, back.reactions, 'deletedAt' in back], ['Un insulto', { '👀': [beto] }, false]);
      assert.equal((await features(beto)).measureLog.find((row) => row.id === removed.measure.id).outcome, 'lifted');
      await as(admin, { type: 'governance_save', spaceId: space, settings: { log: 'team', votes: { on: true, binding: false, roleIds: [], level: 3 } } });
      assert.deepEqual((await features(beto)).measureLog, []);
    });

    await t.test('nobody decides about themselves, above their rank or beyond their role', async () => {
      for (const [who, target, kind, fields, code] of [
        [mod, mod, 'warn'], [mod, admin, 'warn'], [ana, beto, 'warn'], [guard, ana, 'ban'], [guard, ana, 'kick'], [outsider, ana, 'warn'],
        [mod, ana, 'mute', { expiresAt: after(31) }, '22023'], [mod, ana, 'mute', {}, '22023'], [mod, ana, 'remove', {}, '22023'], [admin, ana, 'ban', { expiresAt: after(-1) }, '22023'],
      ]) await denied(who, measure(target, kind, fields), code);
      const written = entry(ana);
      await as(ana, written);
      // Silencing someone does not give the right to withdraw what they wrote.
      await denied(guard, measure(ana, 'mute', { expiresAt: after(1), content: { kind: 'entry', id: written.entry.id } }));
      await denied(mod, measure(beto, 'remove', { content: { kind: 'entry', id: written.entry.id } }));
      await as(guard, measure(ana, 'warn'));
    });

    await t.test('lifting a measure gives back the access, the roles and the place in the team', async () => {
      await as(owner, { type: 'role_assign', spaceId: space, roleId: 'vecindad', userId: mod, on: true });
      const banned = measure(mod, 'ban');
      await as(admin, banned);
      assert.equal(await isMember(mod), false);
      await denied(mod, { type: 'join', spaceId: space });
      await denied(mod, lift(banned));
      await as(owner, lift(banned));
      assert.equal(await isMember(mod), true);
      const shown = await inSpace(owner);
      assert.deepEqual([shown.moderators, shown.presentation.roles.find((role) => role.id === 'vecindad').memberIds], [[mod], [mod]]);
      await denied(owner, lift(banned));
    });

    await t.test('whoever acted does not review it, and what an owner decides goes to the operators', async () => {
      const banned = measure(ana, 'ban', { expiresAt: after(30) });
      await as(admin, banned);
      await denied(beto, appeal(banned));
      await as(ana, appeal(banned));
      await denied(ana, appeal(banned), '22023');
      await denied(admin, decide(banned, 'lifted'));
      await denied(operator, decide(banned, 'lifted'));
      await denied(owner, decide(banned, 'reduced'), '22023');
      await denied(owner, decide(banned, 'reduced', { kind: 'ban', expiresAt: after(40) }), '22023');
      await as(owner, decide(banned, 'reduced', { kind: 'mute', expiresAt: after(1) }));
      assert.equal(await isMember(ana), true);
      await denied(ana, say(ana, 'Hola'));
      const seen = await caseFor(ana, banned);
      // Nobody else in the team could ban, so the owner answered alone and the answer says so.
      assert.deepEqual([seen.kind, seen.original.kind, seen.appeal.decision.outcome, seen.appeal.decision.alone, 'deciderId' in seen.appeal.decision], ['mute', 'ban', 'reduced', true, false]);
      await as(admin, lift(banned));
      await as(ana, say(ana, 'Ya puedo'));

      const byOwner = measure(ana, 'kick');
      await as(owner, byOwner);
      assert.equal(await caseFor(operator, byOwner), undefined);
      await as(ana, appeal(byOwner));
      await denied(admin, decide(byOwner, 'lifted'));
      assert.equal((await caseFor(operator, byOwner)).appeal.text, 'No fui yo');
      assert.deepEqual((await features(operator)).installationOperators, [{ id: operator }]);
      await as(operator, decide(byOwner, 'lifted'));
      assert.equal(await isMember(ana), true);
    });

    await t.test('one person of the team takes something of the desk at a time', async () => {
      const line = say(ana, 'Para denunciar'), report = randomUUID();
      await as(ana, line);
      await as(beto, { type: 'message_report', id: report, messageId: line.message.id, reason: 'Motivo', category: 'harassment', at });
      const claim = (on = true, item = 'report:' + report) => ({ type: 'desk_claim', spaceId: space, item, on, at });
      await denied(beto, claim());
      await denied(mod, claim(true, 'report:' + randomUUID()));
      await as(mod, claim());
      await denied(admin, claim());
      assert.equal((await features(admin)).deskClaims[0].userId, mod);
      assert.deepEqual((await features(beto)).deskClaims, []);
      await direct("update nhur_private.desk_claims set claimed_at=now()-interval '31 minutes'");
      await as(admin, claim());
      await as(admin, measure(ana, 'warn', { reportId: report }));
      assert.equal((await features(mod)).memberReports.find((row) => row.id === report).resolution.outcome, 'acted');
      await denied(mod, claim());

      const written = entry(ana), ids = [randomUUID(), randomUUID()];
      await as(ana, written);
      for (const [index, id] of ids.entries()) await as([beto, guard][index], { type: 'report', report: { id, entryId: written.entry.id, reason: 'Motivo', createdAt: at } });
      assert.equal((await features(mod)).entryReports.length, 2);
      assert.deepEqual((await features(beto)).entryReports, []);
      await denied(guard, { type: 'entry_report_dismiss', reportId: ids[0], note: '', at });
      await as(mod, { type: 'entry_report_dismiss', reportId: ids[0], note: '', at });
      assert.deepEqual((await features(mod)).entryReports, []);
    });

    await t.test('an Entry that waits is reviewed by someone else, with a reason when it does not pass', async () => {
      await as(owner, { type: 'space_update', spaceId: space, patch: { presentation: { requireReview: true } } });
      const written = entry(ana), review = (approve, reason = '') => ({ type: 'entry_review', entryId: written.entry.id, approve, reason, at });
      await as(ana, written);
      await denied(ana, review(true));
      await denied(mod, review(false), '22023');
      await as(mod, review(false, 'Falta la fuente'));
      assert.equal((await snapshot(ana)).entries.find((item) => item.id === written.entry.id).moderation.reason, 'Falta la fuente');
      await denied(mod, review(true), '22023');
      await as(owner, { type: 'space_update', spaceId: space, patch: { presentation: { requireReview: false } } });
    });

    await t.test('notes about a person stay in the team and never reach that person', async () => {
      const note = (userId, id = randomUUID(), text = 'Ojo con esto') => ({ type: 'note_save', note: { id, spaceId: space, userId, body: text }, at });
      const kept = note(ana);
      await denied(ana, note(beto));
      await denied(guard, note(mod));
      await as(guard, kept);
      await denied(mod, note(ana, kept.note.id, 'Ajena'));
      assert.deepEqual((await features(mod)).memberNotes.map((row) => row.authorId), [guard]);
      assert.deepEqual((await features(ana)).memberNotes, []);
      await as(guard, note(ana, kept.note.id, 'Corregida'));
      await denied(mod, { type: 'note_remove', noteId: kept.note.id });
      await as(admin, { type: 'note_remove', noteId: kept.note.id });
      assert.deepEqual((await features(guard)).memberNotes, []);
    });

    await t.test('a filter withholds a message without telling its author what set it off', async () => {
      const filter = (kind, action, list = [], limit = 1) => ({ kind, on: true, action, list, limit });
      const save = (...filters) => ({ type: 'filters_save', spaceId: space, filters });
      await denied(mod, save(filter('words', 'hold', ['tonto'])));
      await denied(admin, save(filter('mentions', 'hold', [], 1)), '22023');
      await as(admin, save(filter('words', 'hold', ['Tontó', 'dos palabras']), filter('links', 'hold', ['wikipedia.org'])));
      assert.deepEqual((await features(ana)).spaceFilters, []);
      const through = async (text, extra) => {
        const sentence = say(ana, text, extra);
        await as(ana, sentence);
        return (await body(beto, sentence.message.id)) !== undefined;
      };
      for (const [text, passes] of [['¡Eres TONTO!', false], ['t-o-n-t-o', false], ['eres un t.ó.n.t.o y a mí me da igual', false], ['atontonado', true], ['Tontorrón', true], ['Dije dos   palabras.', false], ['dos cosas, palabras', true],
        ['https://es.wikipedia.org/wiki/Faro', true], ['mira www.otrositio.com/x', false], ['https://wikipedia.org.malo.net', false], ['Sin nada', true]])
        assert.equal(await through(text), passes, text);
      // The team is never filtered.
      const fromTeam = say(mod, 'tonto el que lo lea');
      await as(mod, fromTeam);
      assert.equal(await body(beto, fromTeam.message.id), 'tonto el que lo lea');

      const [waiting] = (await features(ana)).heldMessages, [held] = (await features(mod)).heldMessages;
      assert.deepEqual([waiting.message.body, waiting.reasons, held.reasons], ['¡Eres TONTO!', [], [{ kind: 'words', found: 'Tontó'.toLowerCase() }]]);
      assert.deepEqual((await features(beto)).heldMessages, []);
      assert.ok(!JSON.stringify(await sent('channel:' + general)).includes('Eres TONTO'));
      await denied(guard, { type: 'held_review', heldId: held.id, approve: true, at });
      await as(mod, { type: 'held_review', heldId: held.id, approve: true, at });
      const published = (await history(beto, general)).find((row) => row.id === held.id);
      assert.deepEqual([published.body, published.createdAt], ['¡Eres TONTO!', held.message.createdAt]);

      await as(admin, save(filter('repetition', 'pause', [], 3), filter('mentions', 'flag', [], 2), filter('newcomer_images', 'hold', [], 24)));
      assert.equal(await through('Hola a todos', { mentions: [beto, mod] }), true);
      assert.equal((await features(mod)).heldMessages.at(-1).action, 'flag');
      assert.equal((await features(ana)).heldMessages.some((row) => row.action === 'flag'), false);
      assert.equal(await through('[nhur:chat:v1]\n{"text":"","blocks":[{"type":"image"}]}'), false);
      assert.deepEqual([await through('Compra ya'), await through('compra YA'), await through('¡Compra, ya!')], [true, true, false]);
      await denied(ana, say(ana, 'Otra cosa'));
      const pause = (await features(ana)).measureCases.find((row) => row.kind === 'mute' && row.at >= at && !row.lifted);
      assert.ok(Date.parse(pause.expiresAt) - Date.parse(pause.at) <= 10 * 60_000);
      assert.equal((await features(admin)).measureCases.find((row) => row.id === pause.id).actorId, 'nhur:filters');
      assert.equal((await features(beto)).measureLog.some((row) => row.id === pause.id), false);
      await as(mod, { type: 'measure_lift', caseId: pause.id, reason: 'Todo bien', at });
      await as(admin, save());
    });

    await t.test('votes count those who were there, keep the ballot secret and never give power by themselves', async () => {
      const settings = (votes) => ({ type: 'governance_save', spaceId: space, settings: { log: 'members', votes: { on: true, binding: false, roleIds: [], level: null, ...votes } } });
      const due = (item) => direct("update nhur_private.proposals set closes_at=now()-interval '1 minute' where id=$1", [item.proposal.id]);
      const close = (item) => ({ type: 'proposal_close', proposalId: item.proposal.id, at });
      const read = async (item, id = beto) => (await features(id)).proposals.find((row) => row.id === item.proposal.id);
      await as(admin, settings({ level: 20 }));
      await denied(ana, vote());
      await denied(admin, settings({ binding: true }));
      await as(owner, settings({ binding: true, roleIds: ['vecindad'] }));
      await as(owner, { type: 'role_assign', spaceId: space, roleId: 'vecindad', userId: ana, on: true });

      await denied(ana, vote(0, { options: ['Sí', ' sí '] }), '22023');
      await denied(ana, vote(0, { closesAt: after(15) }), '22023');
      const added = { kind: 'rule', rule: rule('siesta', 'Siesta', 'de tres a cinco'), replaces: null };
      const siesta = vote(0, { change: added, quorum: 2 });
      await as(ana, siesta);
      await denied(ana, vote(), '22023');
      await as(late, { type: 'join', spaceId: space });
      await direct("update nhur_private.memberships set joined_at=now()+interval '1 minute' where user_id=$1", [late]);
      await denied(late, ballot(siesta, 0));
      await denied(outsider, ballot(siesta, 0));
      for (const [id, option] of [[ana, 0], [beto, 1], [beto, 0], [guard, 0]]) await as(id, ballot(siesta, option));
      assert.deepEqual((await read(siesta)).tally, [3, 0]);
      // Two were asked for. One that applies by itself never needs fewer than three.
      assert.equal((await read(siesta)).quorum, 3);
      assert.deepEqual((await features(ana)).proposalBallots.map((row) => row.userId), [ana]);
      await denied(beto, close(siesta), '22023');
      await due(siesta);
      await denied(beto, ballot(siesta, 1), '22023');
      await as(beto, close(siesta));
      const done = await read(siesta);
      assert.deepEqual([done.result.winner, done.result.reason, 'appliedAt' in done.result], [0, 'decided', true]);
      assert.ok((await inSpace(beto)).rules.includes('Siesta: de tres a cinco'));

      // A role with permissions waits for a person, even when votes bind.
      const powerful = vote(0, { change: { kind: 'role', roleId: 'guardia', userId: beto } });
      await as(ana, powerful);
      assert.equal((await read(powerful)).binding, false);
      await as(ana, ballot(powerful, 0));
      await due(powerful);
      // Nobody had to ask: the first copy after its time counts it.
      await direct("update nhur_private.chores set done_at='2000-01-01'");
      await snapshot(outsider);
      const waiting = await read(powerful);
      assert.deepEqual([waiting.result.winner, 'appliedAt' in waiting.result], [0, false]);
      assert.deepEqual((await inSpace(owner)).presentation.roles.find((role) => role.id === 'guardia').memberIds, [guard]);
      await denied(mod, { type: 'proposal_apply', proposalId: powerful.proposal.id, at });
      await as(admin, { type: 'proposal_apply', proposalId: powerful.proposal.id, at });
      assert.deepEqual((await inSpace(owner)).presentation.roles.find((role) => role.id === 'guardia').memberIds.sort(), [guard, beto].sort());

      for (const [quorum, options, reason] of [[1, [0, 1], 'tie'], [3, [0, 0], 'quorum']]) {
        const item = vote(0, { quorum });
        await as(ana, item);
        for (const [index, option] of options.entries()) await as([ana, beto][index], ballot(item, option));
        await due(item);
        await as(ana, close(item));
        assert.deepEqual([(await read(item)).result.winner, (await read(item)).result.reason], [null, reason]);
      }
      const dropped = vote();
      await as(ana, dropped);
      await denied(beto, { type: 'proposal_withdraw', proposalId: dropped.proposal.id, at });
      await as(ana, { type: 'proposal_withdraw', proposalId: dropped.proposal.id, at });
      await denied(ana, ballot(dropped, 0), '22023');
    });

    await t.test('a Space always has someone who answers for it', async () => {
      const offer = (userId, id = randomUUID()) => ({ type: 'ownership_offer', id, spaceId: space, userId, at });
      const answer = (item, accept) => ({ type: 'ownership_answer', offerId: item.id, accept, at });
      await denied(admin, offer(ana));
      await denied(owner, offer(outsider), '22023');
      const first = offer(admin);
      await as(owner, first);
      await denied(owner, offer(ana), '22023');
      await denied(ana, answer(first, true));
      assert.deepEqual((await features(ana)).ownershipOffers, []);
      await as(owner, { type: 'succession_save', spaceId: space, heirIds: [ana], at });
      await as(admin, answer(first, true));
      const mine = await inSpace(admin);
      assert.deepEqual([mine.ownerId, mine.admins], [admin, [owner]]);
      assert.deepEqual((await features(ana)).successions, []);

      await assert.rejects(() => leave(admin), { code: 'NH412' });
      await as(admin, { type: 'succession_save', spaceId: space, heirIds: [beto, ana], at });
      await as(beto, { type: 'succession_decline', spaceId: space });
      assert.deepEqual((await features(ana)).successions[0].heirIds, [ana]);
      await leave(admin);
      assert.equal((await inSpace(ana)).ownerId, ana);
    });

    await t.test('a Space that closes is read, not written, until its date', async () => {
      const last = say(beto, 'Lo último');
      await as(beto, last);
      await denied(owner, { type: 'space_close', spaceId: space, on: true, at });
      await as(ana, { type: 'space_close', spaceId: space, on: true, at });
      for (const operation of [say(beto, 'Ya no'), entry(beto), { type: 'message_react', messageId: last.message.id, emoji: '👋', on: true }]) await denied(beto, operation);
      await denied(outsider, { type: 'join', spaceId: space });
      assert.equal(await body(beto, last.message.id), 'Lo último');
      const [closing] = (await features(beto)).closures;
      assert.equal(Math.round((Date.parse(closing.erasesAt) - Date.parse(closing.at)) / DAY), 30);
      // With the closing decided, its owner can leave: the date stands.
      await leave(ana);
      await direct("update nhur_private.space_closures set erases_at=now()-interval '1 minute'");
      await direct("update nhur_private.chores set done_at='2000-01-01'");
      assert.equal((await snapshot(beto)).spaces.some((item) => item.id === space), false);
      assert.deepEqual(await direct('select 1 from nhur_private.messages where channel_id=$1', [general]), []);
    });

    await t.test('the tables of the team stay closed to clients', async () => {
      await login(beto);
      for (const table of ['measure_cases', 'member_notes', 'held_messages', 'proposal_ballots', 'space_filters'])
        await assert.rejects(() => db.query(`select * from nhur_private.${table}`), /permission denied/);
      await assert.rejects(() => call('nhur_private.do_chores()'), /permission denied/);
      await quiet();
    });
  } finally {
    await db.close();
  }
});
