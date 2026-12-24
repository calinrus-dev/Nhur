import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
test('Nhur RPC authorization and transactional delivery in PostgreSQL', async (t) => {
  const db = new PGlite();
  const alice = '11111111-1111-4111-8111-111111111111',
    bob = '22222222-2222-4222-8222-222222222222';
  try {
    await db.exec(`create role anon; create role authenticated;
   create schema auth; create table auth.users(id uuid primary key);
   create table auth.sessions(id uuid primary key, user_id uuid references auth.users(id) on delete cascade, not_after timestamptz);
   create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
   create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
   grant usage on schema auth to authenticated,anon;
   insert into auth.users values ('${alice}'),('${bob}');`);
    const migrations = new URL('../supabase/migrations/', import.meta.url);
    for (const file of (await readdir(migrations)).filter((name) => name.endsWith('.sql')).sort()) {
      await db.exec(await readFile(new URL(file, migrations), 'utf8'));
    }
    await db.exec(`insert into nhur_private.spaces(id,name,category,art,accent,visibility) values('public','Public','Arte','pixel','cyan','public'),('private','Private','Fantasía','role','amber','private');
   insert into nhur_private.channels(id,space_id,name) values('public-chat','public','Chat'),('private-chat','private','Private chat');
   insert into nhur_private.memberships(user_id,space_id) values('${alice}','private');`);
    const user = async (account, role = 'authenticated') => {
      await db.exec('reset role');
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        account,
      ]);
      await db.exec('set role ' + role);
    };
    const push = (operation, id = randomUUID()) =>
      db.query('select public.nhur_apply_operation($1::uuid,$2::jsonb)', [
        id,
        JSON.stringify(operation),
      ]);
    const snapshot = async () =>
      (await db.query('select public.nhur_snapshot() as data')).rows[0].data;
    await t.test('text directs require consent and shared context, bind both participants and enforce blocks', async () => {
      const a=randomUUID(), b=randomUUID(), third=randomUUID();
      await db.query('insert into auth.users(id) values($1),($2),($3)', [a,b,third]);
      await db.query("insert into nhur_private.memberships(user_id,space_id) values($1,'public'),($2,'public')",[a,b]);
      const message = (peerId,body) => ({type:'direct_message',messageId:randomUUID(),peerId,body,createdAt:'2000-01-01T00:00:00Z'});
      const direct = (data) => data.messages.filter((m) => m.channelId.startsWith('dm:'));
      await user(a);
      await assert.rejects(() => push(message(b,'First')), /unavailable/);
      await user(b);
      await push({type:'direct_policy',policy:'shared'});
      await user(third);
      await assert.rejects(() => push(message(b,'First')), /unavailable/);
      await user(a);
      assert.ok((await snapshot()).directContacts.some((person) => person.userId===b && person.canSend && !person.hasHistory));
      const sent = message(b,'Hola desde A'), receipt=randomUUID();
      await push(sent,receipt);
      await push(sent,receipt);
      await assert.rejects(() => push({...sent,body:'Different'},receipt), /reused/);
      const own = direct(await snapshot());
      assert.equal(own.length,1);
      assert.equal(own[0].channelId,'dm:'+b);
      assert.equal(own[0].authorId,a);
      assert.notEqual(own[0].createdAt,sent.createdAt);
      await assert.rejects(() => push({...message(b,'Hello'),authorId:third}), /Invalid direct message fields/);
      await assert.rejects(() => push(message(b,'[nhur:media]{}')), /Plain text required/);
      await db.exec('reset role');
      const storedReceipt = (await db.query('select payload from nhur_private.receipts where operation_id=$1',[receipt])).rows[0].payload;
      assert.equal(storedReceipt.body,undefined);
      assert.match(storedReceipt.digest,/^[0-9a-f]{64}$/);
      await db.query("delete from nhur_private.memberships where user_id=$1", [b]);
      await user(b);
      assert.equal(direct(await snapshot())[0].channelId,'dm:'+a);
      await push(message(a,'Respuesta de B'));
      await user(third);
      assert.deepEqual(direct(await snapshot()),[]);
      assert.deepEqual((await snapshot()).directContacts,[]);
      await assert.rejects(() => db.query('select * from nhur_private.direct_messages'), /permission denied/);
      await user(b);
      await push({type:'direct_policy',policy:'closed'});
      await user(a);
      assert.equal(direct(await snapshot()).length,2);
      assert.equal((await snapshot()).directContacts.find((person)=>person.userId===b).canSend,false);
      await assert.rejects(() => push(message(b,'New')), /unavailable/);
      await user(b);
      await push({type:'direct_policy',policy:'existing'});
      await push({type:'block',userId:a});
      assert.deepEqual(direct(await snapshot()),[]);
      await user(a);
      assert.deepEqual(direct(await snapshot()),[]);
      assert.deepEqual((await snapshot()).directContacts,[]);
      await assert.rejects(() => push(message(b,'New')), /unavailable/);
      await user(b);
      await assert.rejects(() => push(message(a,'New')), /unavailable/);
      await push({type:'unblock',userId:a});
      assert.equal(direct(await snapshot()).length,2);
      await db.exec('reset role');
    });
    let entryId;
    await t.test(
      'unauthenticated callers and direct table reads are denied',
      async () => {
        await user('', 'anon');
        await assert.rejects(snapshot, /permission denied/);
        await user(alice);
        await assert.rejects(
          () => db.query('select * from nhur_private.messages'),
          /permission denied/,
        );
      },
    );
    await t.test(
      'private Entornos require membership and cannot be self-joined',
      async () => {
        await user(bob);
        assert.deepEqual(
          (await snapshot()).spaces.map((s) => s.id),
          ['public'],
        );
        await assert.rejects(
          () => push({ type: 'join', spaceId: 'private' }),
          /Invitation required/,
        );
        await assert.rejects(
          () =>
            push({
              type: 'message',
              message: {
                id: randomUUID(),
                channelId: 'public-chat',
                authorId: bob,
                body: 'Before joining',
              },
            }),
          /Membership required/,
        );
      },
    );
    await t.test(
      'a join can be retried safely; operation IDs cannot change payload',
      async () => {
        await user(alice);
        const id = randomUUID(),
          op = { type: 'join', spaceId: 'public' };
        await push(op, id);
        await push(op, id);
        assert.equal(
          (await snapshot()).memberships.filter((x) => x === 'public').length,
          1,
        );
        await assert.rejects(
          () => push({ type: 'join', spaceId: 'private' }, id),
          /identifier reused/,
        );
      },
    );
    await t.test(
      'author identity comes from the account; forged IDs and cross-space channels fail',
      async () => {
        await user(alice);
        const entry = {
          id: randomUUID(),
          spaceId: 'public',
          channelId: 'public-chat',
          authorId: bob,
          title: 'Hello',
          body: 'Content',
          art: null,
        };
        await assert.rejects(
          () => push({ type: 'entry', entry }),
          /Author mismatch/,
        );
        await assert.rejects(
          () =>
            push({
              type: 'entry',
              entry: { ...entry, authorId: alice, channelId: 'private-chat' },
            }),
          /Invalid channel/,
        );
        await assert.rejects(
          () =>
            push({
              type: 'profile',
              profile: {
                name: 'Alice',
                bio: '',
                interests: '',
                avatar: 'spark',
                identities: { x: 34 },
              },
            }),
          /Invalid identity/,
        );
      },
    );
    await t.test(
      'server derives contextual name and stores one Entry after a duplicate request',
      async () => {
        await user(alice);
        await push({
          type: 'profile',
          profile: {
            name: 'Alice',
            bio: '',
            interests: '',
            avatar: 'spark',
            identities: { 'public-chat': 'Estrella' },
          },
        });
        entryId = randomUUID();
        const id = randomUUID(),
          op = {
            type: 'entry',
            entry: {
              id: entryId,
              spaceId: 'public',
              channelId: 'public-chat',
              authorId: alice,
              authorName: 'FORGED',
              title: 'Test Entry',
              body: 'Paragraph',
              art: 'pixel',
            },
          };
        await push(op, id);
        await push(op, id);
        const entries = (await snapshot()).entries;
        assert.equal(entries.length, 1);
        assert.equal(entries[0].authorName, 'Estrella');
        assert.equal(entries[0].id, entryId);
      },
    );
    await t.test(
      'chat visibility follows membership and private content disappears after revocation',
      async () => {
        await user(alice);
        await push({
          type: 'message',
          message: {
            id: randomUUID(),
            channelId: 'public-chat',
            authorId: alice,
            body: 'Public channel message',
          },
        });
        await push({
          type: 'message',
          message: {
            id: randomUUID(),
            channelId: 'private-chat',
            authorId: alice,
            body: 'Private channel message',
          },
        });
        await user(bob);
        assert.equal((await snapshot()).messages.length, 0);
        await push({ type: 'join', spaceId: 'public' });
        assert.equal((await snapshot()).messages.length, 1);
        await db.exec('reset role');
        await db.query(
          "delete from nhur_private.memberships where user_id=$1 and space_id='private'",
          [alice],
        );
        await user(alice);
        assert.equal((await snapshot()).messages.length, 1);
        assert.equal((await snapshot()).spaces.length, 1);
        await assert.rejects(
          () =>
            push({
              type: 'message',
              message: {
                id: randomUUID(),
                channelId: 'private-chat',
                authorId: alice,
                body: 'Revoked',
              },
            }),
          /Membership required/,
        );
      },
    );
    await t.test(
      'reports are private and blocking removes the other account content',
      async () => {
        await user(bob);
        await push({
          type: 'report',
          report: { id: randomUUID(), entryId, reason: 'Needs review' },
        });
        await assert.rejects(
          () => db.query('select * from nhur_private.reports'),
          /permission denied/,
        );
        await push({ type: 'block', userId: alice });
        const data = await snapshot();
        assert.equal(data.entries.length, 0);
        assert.equal(data.messages.length, 0);
        assert.deepEqual(data.blocked, [alice]);
      },
    );
    await t.test('unblocking restores only the caller’s direction, survives replay and never accepts another owner', async () => {
      await user(alice);
      await push({ type: 'block', userId: bob, name: 'Bosque' });
      assert.deepEqual((await snapshot()).blockedAccounts, [{ userId: bob, name: 'Bosque' }]);
      await assert.rejects(() => push({ type: 'unblock', userId: alice, ownerId: bob }), /Invalid fields/);
      const id = randomUUID();
      const undo = { type: 'unblock', userId: bob };
      await push(undo, id);
      await push(undo, id);
      assert.deepEqual((await snapshot()).blocked, []);
      assert.deepEqual((await snapshot()).blockedAccounts, []);
      await user(bob);
      const stillBlocked = await snapshot();
      assert.deepEqual(stillBlocked.blocked, [alice]);
      assert.equal(stillBlocked.entries.length, 0);
      await user(alice);
      await push({ type: 'block', userId: bob });
      await push(undo, id);
      assert.deepEqual((await snapshot()).blocked, [bob]);
      await assert.rejects(() => push({ type: 'block', userId: bob }, id), /reused/);
      await push(undo);
    });
    await t.test(
      'invalid operations leave no receipt and a valid retry can recover',
      async () => {
        await user(alice);
        const id = randomUUID();
        await assert.rejects(
          () =>
            push(
              {
                type: 'message',
                message: {
                  id: randomUUID(),
                  channelId: 'public-chat',
                  authorId: alice,
                  body: ' ',
                },
              },
              id,
            ),
          /Text length invalid/,
        );
        await push(
          {
            type: 'message',
            message: {
              id: randomUUID(),
              channelId: 'public-chat',
              authorId: alice,
              body: 'Recovered',
            },
          },
          id,
        );
      },
    );
    await t.test('creation commits the owner, membership, General and receipt together', async () => {
      const space = {
        id: randomUUID(), name: 'Estudio', category: 'Arte', description: 'Dibujo colectivo',
        visibility: 'public', art: 'pixel', rules: ['Acredita la autoría'],
      };
      const op = { type: 'create_space', space, generalChannelId: randomUUID() };
      const key = randomUUID();
      await user('', 'anon');
      await assert.rejects(() => push(op, key), /permission denied/);
      await user(alice);
      await assert.rejects(() => db.query('select nhur_private.op_create_space($1,$2)', [bob, op]), /permission denied/);
      await assert.rejects(() => push({ ...op, space: { ...space, ownerId: bob } }, key), /Invalid fields/);
      await assert.rejects(() => push({ ...op, space: { ...space, name: '🌍'.repeat(50) } }, key), /Text length invalid/);
      await push(op, key);
      await push(op, key);
      const first = await snapshot();
      assert.deepEqual(first.spaces.filter((s) => s.id === space.id), [{ ...space, accent: 'cyan', ownerId: alice, memberCount: 1 }]);
      assert.equal(first.memberships.filter((id) => id === space.id).length, 1);
      assert.equal(first.channels.filter((c) => c.spaceId === space.id).length, 1);
      assert.equal(first.channels.find((c) => c.id === op.generalChannelId).name, 'General');
      await assert.rejects(() => push({ type: 'join', spaceId: space.id }, key), /identifier reused/);
      const channel = { id: randomUUID(), spaceId: space.id, name: 'Taller', description: '' };
      const add = { type: 'create_channel', channel };
      const nextKey = randomUUID();
      await user(bob);
      await push({type: 'join', spaceId: space.id});
      assert.equal((await snapshot()).spaces.find((s) => s.id === space.id).ownerId, undefined);
      await assert.rejects(() => push(add), /Owner membership required/);
      await user(alice);
      await push(add, nextKey);
      await push(add, nextKey);
      await user(bob);
      assert.equal((await snapshot()).channels.filter((c) => c.id === channel.id).length, 1);
      await user(alice);
      const privateSpace = { ...space, id: randomUUID(), visibility: 'private' };
      const secret = { ...op, space: privateSpace };
      // A name collision on the default channel must roll back all earlier inserts.
      await assert.rejects(() => push(secret), /duplicate key/);
      assert.equal((await snapshot()).spaces.some((s) => s.id === privateSpace.id), false);
      await push({ ...secret, generalChannelId: randomUUID() });
      await user(bob);
      const nonMember = await snapshot();
      assert.equal(nonMember.spaces.some((s) => s.id === privateSpace.id), false);
      assert.equal(nonMember.channels.some((c) => c.spaceId === privateSpace.id), false);
      await db.exec('reset role');
      await db.query(`insert into nhur_private.channels(id,space_id,name)
        select 'quota-'||i,$1,'Canal' from generate_series(1,98) i`, [space.id]);
      await db.query(`insert into nhur_private.spaces(id,owner_id,name,category,art,accent)
        select 'quota-'||i,$1,'Test','Arte','pixel','cyan' from generate_series(1,18) i`, [alice]);
      await user(alice);
      await assert.rejects(() => push({ ...add, channel: { ...channel, id: randomUUID() } }), /Channel limit reached/);
      await assert.rejects(() => push({ ...op, space: { ...space, id: randomUUID() }, generalChannelId: randomUUID() }), /Space limit reached/);
      await push(op, key); // A committed operation stays successful even at the limit.
      await db.exec('reset role');
      await db.query('delete from nhur_private.memberships where user_id=$1 and space_id=$2', [alice, space.id]);
      await user(alice);
      await assert.rejects(() => push({ ...add, channel: { ...channel, id: randomUUID() } }), /Owner membership required/);
    });
    await t.test('private invitations disclose only on issue, enforce owner, expiry and capacity, and consume one use per membership', async () => {
      const admin = randomUUID(), applicant = randomUUID(), next = randomUUID();
      await db.exec('reset role');
      await db.query('insert into auth.users(id) values($1),($2),($3)', [admin, applicant, next]);
      await user(admin);
      const space = { id: randomUUID(), name: 'Privado', category: 'Arte', description: 'Solo miembros',
        art: 'world', rules: [], visibility: 'private' };
      await push({ type: 'create_space', space, generalChannelId: randomUUID() });
      const issue = async () => (await db.query('select public.nhur_issue_invitation($1,1,1) as result', [space.id])).rows[0].result;
      const list = async () => (await db.query('select public.nhur_list_invitations($1) as result', [space.id])).rows[0].result;
      const revoke = id => db.query('select public.nhur_revoke_invitation($1,$2)', [space.id, id]);
      const redeem = async code => (await db.query('select public.nhur_redeem_invitation($1) as result', [code])).rows[0].result;
      const active = await issue(), revoked = await issue(), stale = await issue();
      assert.match(active.code, /^[a-f0-9]{64}$/);
      assert.notEqual(active.code, revoked.code);
      assert.deepEqual((await list()).map(i => Object.keys(i).sort()), Array(3).fill(['createdAt','expiresAt','id','maxUses','uses']));
      assert.equal(JSON.stringify(await list()).includes(active.code), false);
      await revoke(revoked.id);
      await revoke(revoked.id);
      await db.exec('reset role');
      await db.query("update nhur_private.space_invitations set expires_at=now()-interval '1 second' where id=$1", [stale.id]);
      await user('', 'anon');
      await assert.rejects(() => redeem(active.code), /permission denied/);
      await user(applicant);
      await assert.rejects(issue, /Permission required/);
      await assert.rejects(list, /Permission required/);
      await assert.rejects(() => revoke(active.id), /Permission required/);
      await assert.rejects(() => db.query('select token_hash from nhur_private.space_invitations'), /permission denied/);
      assert.equal((await snapshot()).spaces.some(s => s.id === space.id), false);
      await assert.rejects(() => redeem(stale.code), /Invitation unavailable/);
      await assert.rejects(() => redeem(revoked.code), /Invitation unavailable/);
      assert.equal(await redeem(active.code.toUpperCase()), space.id);
      assert.equal(await redeem(active.code), space.id);
      await assert.rejects(() => redeem(revoked.code), /Invitation unavailable/);
      assert.equal((await snapshot()).spaces.some(s => s.id === space.id), true);
      await user(next);
      await assert.rejects(() => redeem(active.code), /Invitation unavailable/);
      await db.exec('reset role');
      const tally = (await db.query("select uses,token_hash=sha256(convert_to($2,'UTF8')) as hashed from nhur_private.space_invitations where id=$1", [active.id, active.code])).rows[0];
      assert.deepEqual(tally, { uses: 1, hashed: true });
      await db.query('delete from nhur_private.memberships where user_id=$1 and space_id=$2', [applicant, space.id]);
      await user(applicant);
      await assert.rejects(() => redeem(active.code), /Invitation unavailable/);
      await user(admin);
      assert.deepEqual(await list(), []);
    });
    await t.test('deletion requires a recent primary authentication for the current live session and preserves shared spaces', async () => {
      const owner = randomUUID(), session = randomUUID(), expired = randomUUID(), otherSession = randomUUID();
      const now = Math.floor(Date.now() / 1000);
      await db.exec('reset role');
      await db.query('insert into auth.users values($1)', [owner]);
      await db.query(`insert into auth.sessions(id,user_id,not_after)
        values($1,$2,null),($3,$2,now()-interval '1 minute'),($4,$5,null)`,
      [session, owner, expired, otherSession, bob]);
      const space = { id: randomUUID(), name: 'Lugar', category: 'Arte', description: 'Comunidad', visibility: 'public', art: 'pixel', rules: [] };
      const generalChannelId = randomUUID();
      await user(owner);
      await push({ type: 'create_space', space, generalChannelId });
      await push({ type: 'message', message: { id: randomUUID(), authorId: owner, channelId: generalChannelId, body: 'Own' } });
      await user(bob);
      await push({ type: 'join', spaceId: space.id });
      await push({ type: 'message', message: { id: randomUUID(), authorId: bob, channelId: generalChannelId, body: 'Other' } });
      const setClaims = (methods, liveSession = session) => db.query(
        "select set_config('request.jwt.claims',$1,false)",
        [JSON.stringify({ sub: owner, session_id: liveSession, iat: now, amr: methods })]);
      const remove = (id = owner, confirmed = true) => db.query('select public.nhur_delete_account($1,$2)', [id, confirmed]);
      await user('', 'anon');
      await assert.rejects(remove, /permission denied/);
      await user(owner);
      await setClaims([{ method: 'password', timestamp: now - 301 }, { method: 'token_refresh', timestamp: now }]);
      await assert.rejects(remove, { code: 'NH401' });
      await setClaims([{ method: 'password', timestamp: now + 600 }]);
      await assert.rejects(remove, { code: 'NH401' });
      await setClaims([{ method: 'password', timestamp: 'invalid' }]);
      await assert.rejects(remove, { code: 'NH401' });
      for (const invalidSession of [null, '', 'invalid', randomUUID(), expired, otherSession]) {
        await setClaims([{ method: 'password', timestamp: now }], invalidSession);
        await assert.rejects(remove, { code: 'NH401' });
      }
      await setClaims([{ method: 'oauth', timestamp: now + 15 }]);
      // Its Space needs an heir or a closing date before the account goes, also when only asking.
      await assert.rejects(() => remove(owner, false), { code: 'NH412' });
      await push({ type: 'space_close', spaceId: space.id, on: true, at: new Date().toISOString() });
      await remove(owner, false);
      await setClaims([{ method: 'password', timestamp: now }]);
      await assert.rejects(() => remove(bob), /Account changed/);
      await remove(owner, false);
      assert.equal((await snapshot()).messages.some((m) => m.body === 'Own'), true);
      await remove();
      await remove(); // a retry with the same, still-valid JWT is harmless
      await assert.rejects(snapshot);
      await user(bob);
      const remaining = await snapshot();
      assert.equal(remaining.spaces.find((s) => s.id === space.id).ownerId, undefined);
      assert.deepEqual(remaining.messages.filter((m) => m.channelId === generalChannelId).map((m) => m.body), ['Other']);
      await db.exec('reset role');
      assert.equal((await db.query('select id from auth.users where id=$1', [owner])).rows.length, 0);
      assert.equal((await db.query('select id from auth.sessions where user_id=$1', [owner])).rows.length, 0);
    });
    await t.test('write limits are per account, preserve receipts and reopen after the window', async () => {
      const first = randomUUID(), second = randomUUID();
      await db.exec('reset role');
      await db.query('insert into auth.users(id) values($1),($2)', [first, second]);
      const makeEntry = (account) => ({
        type: 'entry', entry: {
          id: randomUUID(), authorId: account, authorName: 'Persona', spaceId: null, channelId: null,
          title: 'Primavera', body: 'Una Entrada', art: null, createdAt: new Date().toISOString(),
        },
      });
      await user(first);
      const published = makeEntry(first), operationId = randomUUID();
      await push(published, operationId);
      await push(published, operationId);
      for (let i = 1; i < 8; i++) await push(makeEntry(first));
      const delayed = makeEntry(first), delayedId = randomUUID();
      await assert.rejects(() => push(delayed, delayedId), { code: 'PT429' });
      await user(second);
      await push(makeEntry(second));
      await db.exec('reset role');
      const args = [first, delayedId];
      assert.equal((await db.query('select 1 from nhur_private.receipts where owner_id=$1 and operation_id=$2', args)).rows.length, 0);
      await db.query("update nhur_private.write_windows set window_start=now()-interval '61 seconds' where user_id=$1", [first]);
      await user(first);
      await push(delayed, delayedId);
      assert.equal((await snapshot()).entries.filter(entry => entry.id === delayed.entry.id).length, 1);
    });
  } finally {
    await db.close();
  }
});
