import { emptySocialState, type SocialMessage, type SocialState } from '@nhur/domain';
import type { LocalSocialState } from './local-state';
import { openSocialStore } from './local-store';

interface Statement { run(...params: unknown[]): { changes: number }; all(...params: unknown[]): unknown[]; get(...params: unknown[]): unknown }
interface Database { exec(sql: string): void; prepare(sql: string): Statement; close(): void }
const mockFiles = new Map<string, Database>();
const mockWrites: string[] = [];
let mockFailure: RegExp | null = null;
// Real SQLite in memory: what matters here are the statements themselves.
jest.mock('expo-sqlite', () => ({
  openDatabaseAsync: async (name: string) => {
    const { DatabaseSync } = jest.requireActual('node:sqlite');
    if (!mockFiles.has(name)) mockFiles.set(name, new DatabaseSync(':memory:'));
    const db = mockFiles.get(name)!;
    return {
      execAsync: async (sql: string) => db.exec(sql),
      runAsync: async (sql: string, ...params: unknown[]) => {
        if (mockFailure?.test(sql)) throw new Error('disk full');
        mockWrites.push(sql.trim().split(/\s+/).slice(0, 3).join(' ') + ' ' + String(params[0]));
        return db.prepare(sql).run(...params);
      },
      getFirstAsync: async (sql: string, ...params: unknown[]) => db.prepare(sql).get(...params) ?? null,
      getAllAsync: async (sql: string, ...params: unknown[]) => db.prepare(sql).all(...params),
      closeAsync: async () => {},
    };
  },
}));

const owner = 'account';
const file = 'nhur-account.db';
const message = (index: number, extra: Partial<SocialMessage> = {}): SocialMessage => ({
  id: 'm' + String(index).padStart(4, '0'), channelId: 'c', authorId: 'alice', authorName: 'Alicia', body: 'Hola ' + index,
  createdAt: new Date(Date.UTC(2026, 10, 1) + index * 1000).toISOString(), ...extra,
});
const space = {
  id: 's', name: 'Entorno', description: '', category: 'Arte', art: 'pixel' as const, accent: 'cyan' as const,
  rules: [], visibility: 'public' as const,
};
const draft = { id: 'd', spaceId: null, channelId: null, title: 'Borrador', body: 'Texto', art: null, updatedAt: 'now' };
const state = (extra: Partial<SocialState> = {}): SocialState => ({
  ...emptySocialState(owner), spaces: [space], memberships: ['s'],
  channels: [{ id: 'c', spaceId: 's', name: 'General', description: '' }], ...extra,
});
function writeVersion1(payload: unknown, name = file) {
  const { DatabaseSync } = jest.requireActual('node:sqlite');
  const db: Database = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE social_state (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL); PRAGMA user_version=1;');
  db.prepare('INSERT INTO social_state VALUES (1, ?)').run(JSON.stringify(payload));
  mockFiles.set(name, db);
}
const tables = (name = file) =>
  mockFiles.get(name)!.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all()
    .map((row) => (row as { name: string }).name);

beforeEach(() => {
  mockFiles.clear();
  mockWrites.length = 0;
  mockFailure = null;
});

it('moves a version 1 account to rows with its drafts, queue and long history', async () => {
  const previous = state({
    drafts: [draft],
    messageDrafts: { c: 'Sin enviar' },
    outbox: [{ id: 'op', payload: { type: 'join', spaceId: 's' }, attempts: 2, nextAttemptAt: 5, status: 'pending', error: null }],
    messages: Array.from({ length: 260 }, (_, index) => message(index)),
  });
  writeVersion1(previous);
  const store = openSocialStore(owner, { ...emptySocialState(owner), lastRead: { '*': 'now' } });
  const loaded = await store.read();
  expect(loaded).toMatchObject({ drafts: previous.drafts, messageDrafts: previous.messageDrafts, outbox: previous.outbox, lastRead: { '*': 'now' } });
  expect(loaded.messages).toEqual(previous.messages.slice(-200));
  expect(tables()).not.toContain('social_state');
  const reopened = await openSocialStore(owner, emptySocialState(owner)).read();
  expect(JSON.parse(JSON.stringify(reopened))).toEqual(JSON.parse(JSON.stringify(loaded)));
});

it('keeps the version 1 copy when the new one cannot be written or read', async () => {
  writeVersion1(state({ drafts: [draft] }));
  mockFailure = /INSERT INTO social_rows/;
  await expect(openSocialStore(owner, emptySocialState(owner)).read()).rejects.toThrow('disk full');
  expect(tables()).toContain('social_state');
  mockFailure = null;
  expect((await openSocialStore(owner, emptySocialState(owner)).read()).drafts).toEqual([draft]);

  writeVersion1({ ...state(), version: 9 }, 'nhur-damaged.db');
  await expect(openSocialStore('damaged', emptySocialState('damaged')).read()).rejects.toThrow('recovery');
  expect(tables('nhur-damaged.db')).toContain('social_state');
});

it('writes only the rows that changed and keeps the other references', async () => {
  const store = openSocialStore(owner, state({ messages: [message(1), message(2)] }));
  const before = await store.read();
  mockWrites.length = 0;
  const after = await store.update((s) => ({
    ...s,
    spaces: s.spaces.map((item) => ({ ...item })),
    messages: s.messages.map((item) => (item.id === 'm0002' ? { ...item, body: 'Editado' } : { ...item })),
  }));
  expect(after.spaces).toBe(before.spaces);
  expect(after.messages[0]).toBe(before.messages[0]);
  expect(mockWrites).toHaveLength(2);
  expect(mockWrites[1]).toContain('Editado');
  expect(mockWrites[1]).not.toContain('m0001');

  mockWrites.length = 0;
  expect(await store.update((s) => ({ ...s, messages: [...s.messages], bookmarks: [] }))).toBe(after);
  expect(mockWrites).toEqual([]);
});

it('does not publish a change whose transaction fails', async () => {
  const store = openSocialStore(owner, state());
  const before = await store.read();
  mockFailure = /INSERT INTO social_messages/;
  await expect(store.update((s) => ({ ...s, bookmarks: ['e'], messages: [message(1)] }))).rejects.toThrow('disk full');
  mockFailure = null;
  expect(await store.read()).toBe(before);
  expect((await openSocialStore(owner, state()).read()).bookmarks).toEqual([]);
  expect((await store.update((s) => ({ ...s, bookmarks: ['e'] }))).bookmarks).toEqual(['e']);
});

it('keeps the order of a list through insertions, moves and reopening', async () => {
  const store = openSocialStore(owner, state());
  const ids = async (order: string[]) => {
    await store.update((s) => ({ ...s, drafts: order.map((id) => ({ ...draft, id })) }));
    return (await openSocialStore(owner, state()).read()).drafts.map((item) => item.id);
  };
  for (const order of [['a', 'b', 'c'], ['x', 'a', 'b', 'c'], ['x', 'a', 'y', 'z', 'b', 'c'], ['c', 'x', 'z', 'b'], []])
    expect(await ids(order)).toEqual(order);
});

it('pages back through the disk without duplicates and trims on release', async () => {
  const store = openSocialStore(owner, state({ messages: Array.from({ length: 330 }, (_, index) => message(index)) }));
  const latest = (await store.read()).messages;
  await store.hold('c');
  const first = await store.older('c', 100);
  expect(first).toMatchObject({ added: 100, hasOlder: true });
  const second = await store.older('c', 100);
  expect(second).toMatchObject({ added: 30, hasOlder: false });
  expect(second.state.messages.map((item) => item.id)).toEqual(Array.from({ length: 330 }, (_, index) => message(index).id));
  expect(second.state.messages.at(-1)).toBe(latest.at(-1));
  expect((await store.release('c')).messages).toHaveLength(200);

  const patched = await store.update(
    (s) => ({ ...s, messages: s.messages.map((item) => (item.id === 'm0005' ? { ...item, body: 'Antiguo' } : item)) }),
    { messages: ['m0005'] },
  );
  expect(patched.messages).toHaveLength(200);
  await store.hold('c');
  expect((await store.older('c', 200)).state.messages[5].body).toBe('Antiguo');
});

it('withdraws from disk a conversation that is no longer visible', async () => {
  const store = openSocialStore(owner, state({ messages: Array.from({ length: 230 }, (_, index) => message(index)) }));
  await store.update((s) => ({ ...s, messages: [] }));
  expect(await store.older('c', 10)).toMatchObject({ added: 0, hasOlder: false });
  expect(mockFiles.get(file)!.prepare('SELECT count(*) AS total FROM social_messages').get()).toMatchObject({ total: 0 });
});

it('starts again from what another connection stored, and stops after an erasure', async () => {
  const first = openSocialStore(owner, state()), second = openSocialStore(owner, state());
  await first.read();
  await second.read();
  await first.update((s) => ({ ...s, bookmarks: [...s.bookmarks, 'one'] }));
  expect((await second.update((s) => ({ ...s, bookmarks: [...s.bookmarks, 'two'] }))).bookmarks).toEqual(['one', 'two']);
  await second.erase('11111111-1111-4111-8111-111111111111');
  await expect(first.update((s) => ({ ...s, bookmarks: [] }))).rejects.toThrow('limpiado');
});

it('adds new samples to an existing demonstration without touching its rows', async () => {
  const demo = (extra: Partial<LocalSocialState>) => ({ ...state(extra), ownerId: 'demo-v1' });
  writeVersion1(demo({ messages: [message(1, { body: 'Mío' })] }), 'nhur-demo-v1.db');
  const seed = demo({
    messages: [message(1), message(2)], follows: ['noa'],
    channels: [{ id: 'c', spaceId: 's', name: 'Otro nombre', description: '' }, { id: 'n', spaceId: 's', name: 'Nuevo', description: '' }],
  });
  const loaded = await openSocialStore('demo-v1', seed).read();
  expect(loaded.messages.map((item) => item.body)).toEqual(['Mío', 'Hola 2']);
  expect(loaded.channels.map((channel) => channel.name)).toEqual(['General', 'Nuevo']);
  expect(loaded.follows).toEqual(['noa']);
});
