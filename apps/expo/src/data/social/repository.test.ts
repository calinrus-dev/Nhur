import {
  err,
  ok,
  NetworkFailure,
  ServerFailure,
  type Result,
  type Failure,
} from '@nhur/core';
import {
  emptySocialState,
  type SocialMessage,
  type SocialSnapshot,
  type SocialState,
} from '@nhur/domain';
import { SocialRepository, type SocialRemote } from './repository';
import { demoState } from './fixtures';
jest.mock('expo-crypto', () => ({ randomUUID: () => 'op-1' }));
jest.mock('@/auth/supabase.client', () => ({ supabase: {} }));
jest.mock('./local-store', () => ({ openSocialStore: jest.fn() }));
function setup() {
  let state: SocialState = { ...demoState(), ownerId: 'account' };
  const store = {
    read: jest.fn(async () => state),
    update: jest.fn(async (fn: (s: SocialState) => SocialState) => {
      const next = fn(state);
      state = next;
      return next;
    }),
    hold: jest.fn(async () => {}),
    older: jest.fn(async () => ({ state, added: 0, hasOlder: false })),
    release: jest.fn(async () => state),
    erase: jest.fn(),
    close: jest.fn(),
  };
  const snapshot: SocialSnapshot = { ...state };
  const remote: SocialRemote = {
    push: jest.fn(async () => ok(null)),
    pull: jest.fn(async () => ok(snapshot)),
    features: jest.fn(async () => ok(undefined)),
    history: jest.fn(async () => ok({ messages: [], hasOlder: false })),
  };
  const changed = jest.fn(),
    paged = jest.fn(),
    repo = new SocialRepository(store, false, remote, changed, paged);
  return { repo, store, remote, changed, paged, get: () => state };
}
it('does not publish optimistic state when the local transaction fails', async () => {
  const { repo, store, changed, get } = setup();
  store.update.mockRejectedValueOnce(new Error('quota'));
  expect((await repo.mutate({ type: 'join', spaceId: 'papergarden' })).ok).toBe(false);
  expect(get().outbox).toHaveLength(0);
  expect(get().memberships).not.toContain('papergarden');
  expect(changed).not.toHaveBeenCalled();
});
it('keeps the same operation ID after an uncertain delivery and preserves dependent ordering', async () => {
  const { repo, remote, get } = setup();
  await repo.mutate({ type: 'join', spaceId: 'role' });
  jest
    .mocked(remote.push)
    .mockResolvedValueOnce(err(new NetworkFailure('offline')));
  await repo.sync();
  expect(get().outbox[0].attempts).toBe(1);
  expect(repo.getNextRetryAt()).toBe(get().outbox[0].nextAttemptAt);
  await repo.update((s) => ({
    ...s,
    outbox: [
      ...s.outbox,
      {
        id: 'op-2',
        payload: { type: 'join', spaceId: 'orbit' },
        attempts: 0,
        nextAttemptAt: 0,
        status: 'pending',
        error: null,
      },
    ],
  }));
  await repo.sync();
  expect(remote.push).toHaveBeenCalledTimes(1);
  await repo.update((s) => ({
    ...s,
    outbox: s.outbox.map((o) => ({ ...o, nextAttemptAt: 0 })),
  }));
  await repo.sync();
  expect(jest.mocked(remote.push).mock.calls.map((c) => c[0])).toEqual([
    'op-1',
    'op-1',
    'op-2',
  ]);
  expect(get().outbox).toHaveLength(0);
});

it('only sends what is waiting when the copy is not needed', async () => {
  const { repo, remote, get } = setup();
  await repo.mutate({ type: 'join', spaceId: 'role' });
  await repo.sync(undefined, false);
  expect(get().outbox).toHaveLength(0);
  expect(remote.pull).not.toHaveBeenCalled();
});
it('finishes the current acknowledgement and defers further network when the app is hidden', async () => {
  const { repo, remote, get } = setup();
  let visible = true;
  await repo.mutate({ type: 'join', spaceId: 'role' });
  await repo.update((s) => ({
    ...s,
    outbox: [...s.outbox, {
      id: 'op-2', payload: { type: 'join', spaceId: 'orbit' }, attempts: 0,
      nextAttemptAt: 0, status: 'pending', error: null,
    }],
  }));
  jest.mocked(remote.push).mockImplementationOnce(async () => {
    visible = false;
    return ok(null);
  });
  await repo.sync(() => visible);
  expect(remote.push).toHaveBeenCalledTimes(1);
  expect(remote.pull).not.toHaveBeenCalled();
  expect(get().outbox.map((operation) => operation.id)).toEqual(['op-2']);

  visible = true;
  await repo.sync(() => visible);
  expect(remote.push).toHaveBeenCalledTimes(2);
  expect(remote.pull).toHaveBeenCalledTimes(1);
  expect(get().outbox).toHaveLength(0);
});
it('retains rejected content for recovery and rejects stale-account completions', async () => {
  const { repo, remote, get, changed } = setup();
  await repo.mutate({ type: 'join', spaceId: 'role' });
  jest
    .mocked(remote.push)
    .mockResolvedValueOnce(err(new ServerFailure('denied')));
  await repo.sync();
  expect(get().outbox[0].status).toBe('failed');
  let finish!: (value: Result<unknown, Failure>) => void;
  jest.mocked(remote.pull).mockImplementationOnce(
    () =>
      new Promise((resolve) => {
        finish = resolve;
      }),
  );
  const work = repo.sync();
  await Promise.resolve();
  await Promise.resolve();
  repo.stop();
  changed.mockClear();
  finish(ok(emptySocialState('another-account')));
  await work;
  expect(changed).not.toHaveBeenCalled();
});

it('keeps a valid operation queued through an extended network outage', async () => {
  const { repo, remote, get } = setup();
  await repo.mutate({ type: 'join', spaceId: 'role' });
  jest.mocked(remote.push).mockResolvedValue(err(new NetworkFailure('offline')));
  for (let i = 0; i < 6; i++) {
    await repo.update(s => ({
      ...s, outbox: s.outbox.map(item => ({ ...item, nextAttemptAt: 0 })),
    }));
    await repo.sync();
  }
  expect(get().outbox[0]).toMatchObject({ status: 'pending', attempts: 6 });
  jest.mocked(remote.push).mockResolvedValue(ok(null));
  await repo.update(s => ({
    ...s, outbox: s.outbox.map(item => ({ ...item, nextAttemptAt: 0 })),
  }));
  await repo.sync();
  expect(get().outbox).toHaveLength(0);
});

const message = (id: string, minute: number, extra: Partial<SocialMessage> = {}): SocialMessage => ({
  id, channelId: 'pixel-plaza', authorId: 'someone', authorName: 'Alguien', body: id,
  createdAt: new Date(Date.UTC(2026, 10, 1, 0, minute)).toISOString(), ...extra,
});

it('keeps working with servers that lack the features function and merges it when present', async () => {
  const { repo, remote, get } = setup();
  await repo.update((s) => ({ ...s, channelGroups: [{ id: 'local', spaceId: 'pixel', name: 'Local', position: 0 }] }));
  expect((await repo.sync()).ok).toBe(true);
  expect(get().channelGroups?.map((group) => group.id)).toEqual(['local']);
  jest.mocked(remote.features).mockResolvedValue(
    ok({ channelGroups: [{ id: 'remote', spaceId: 'pixel', name: 'Taller', position: 0 }], unknown: 1 }));
  expect((await repo.sync()).ok).toBe(true);
  expect(get().channelGroups?.map((group) => group.id)).toEqual(['remote']);
  jest.mocked(remote.features).mockResolvedValue(ok({ channelGroups: [{ name: 'Sin id' }] }));
  expect((await repo.sync()).ok).toBe(false);
  expect(get().channelGroups?.map((group) => group.id)).toEqual(['remote']);
});

it('applies live events without the queue and rejects malformed ones', async () => {
  const { repo, get } = setup();
  expect((await repo.applyRemote({ messages: [message('live', 1)] })).ok).toBe(true);
  await repo.applyRemote({ patches: [{ id: 'live', patch: { body: 'Editado', editedAt: '2026-11-01T01:00:00.000Z' } }] });
  expect(get().messages.find((m) => m.id === 'live')).toMatchObject({ body: 'Editado', channelId: 'pixel-plaza' });
  await repo.applyRemote({ patches: [{ id: 'live', patch: { editedAt: null } }] });
  expect(get().messages.find((m) => m.id === 'live')).not.toHaveProperty('editedAt');
  expect((await repo.applyRemote({ messages: [{ id: 'broken' } as SocialMessage] })).ok).toBe(false);
  expect(get().messages.some((m) => m.id === 'broken')).toBe(false);
  expect(get().outbox).toEqual([]);
});

it('adds up the patches of one message, updates its quotes and erases what was deleted', async () => {
  const { repo, get } = setup();
  const reply = message('reply', 2, { replyTo: { id: 'live', authorName: 'Alguien', preview: 'live' } });
  await repo.applyRemote({ messages: [message('live', 1, { kind: 'action', mentions: ['account'] }), reply] });
  await repo.applyRemote({ patches: [{ id: 'live', patch: { body: 'Editado' } }, { id: 'live', patch: { reactions: { '🔥': ['someone'] } } }] });
  const find = (id: string) => get().messages.find((m) => m.id === id);
  expect(find('live')).toMatchObject({ body: 'Editado', reactions: { '🔥': ['someone'] } });
  expect(find('reply')?.replyTo?.preview).toBe('Editado');
  await repo.applyRemote({ patches: [{ id: 'live', patch: { body: '', deletedAt: '2026-11-01T01:00:00.000Z' } }] });
  expect(Object.keys(find('live')!).sort()).toEqual(['authorId', 'authorName', 'body', 'channelId', 'createdAt', 'deletedAt', 'id']);
  expect(find('reply')?.replyTo?.preview).toBe('Mensaje eliminado');
});

it('removes live rows by the identifiers of the contract', async () => {
  const { repo, get } = setup();
  const pin = { channelId: 'pixel-plaza', messageId: 'm', pinnedBy: 'someone', pinnedAt: 'now' };
  const vote = { entryId: 'e', blockId: 'b', userId: 'someone', choices: [0], votedAt: 'now' };
  const person = {
    userId: 'someone', spaceId: 'pixel', name: 'Alguien', avatar: null, cover: null, bio: '', titles: [], joinedAt: 'now',
    reputation: 0, streak: 0, lastCheckIn: null, pinnedEntryIds: [],
  };
  await repo.update((s) => ({ ...s, pins: [], votes: [], spaceProfiles: [] }));
  expect((await repo.applyRemote({ upsert: { pins: [pin], votes: [vote], spaceProfiles: [person] } })).ok).toBe(true);
  expect([get().pins, get().votes, get().spaceProfiles].map((rows) => rows?.length)).toEqual([1, 1, 1]);
  await repo.applyRemote({ remove: { pins: ['m'], votes: ['e:b:someone'], spaceProfiles: ['pixel:someone'] } });
  expect([get().pins, get().votes, get().spaceProfiles]).toEqual([[], [], []]);
});

it('brings the folders of the account and keeps the change that is still queued', async () => {
  const { repo, remote, get } = setup();
  const folder = { id: 'f', ownerId: 'account', parentId: null, name: 'Rol', icon: 'folder', color: '#8B5CF6', items: [], updatedAt: '' };
  jest.mocked(remote.features).mockResolvedValue(ok({ entryFolders: [folder] }));
  await repo.sync();
  expect(get().entryFolders).toEqual([folder]);
  jest.mocked(remote.push).mockResolvedValueOnce(err(new NetworkFailure('offline')));
  await repo.mutate({ type: 'entry_folder_save', folder: { ...folder, name: 'Mesas' } });
  await repo.applyRemote({ upsert: { entryFolders: [folder] } });
  expect(get().entryFolders?.[0].name).toBe('Mesas');
});
it('takes the likes of the account from the server and keeps the ones still queued', async () => {
  const { repo, remote, get } = setup();
  const entry = get().entries.find((item) => !item.spaceId || get().memberships.includes(item.spaceId))!;
  await repo.update((s) => ({ ...s, likes: ['old'] }));
  jest.mocked(remote.features).mockResolvedValue(ok({ likes: ['from-server'] }));
  await repo.sync();
  expect(get().likes).toEqual(['from-server']);
  await repo.mutate({ type: 'entry_like', entryId: entry.id, on: true });
  await repo.update((s) => ({ ...s, outbox: s.outbox.map((item) => ({ ...item, nextAttemptAt: Date.now() + 60_000 })) }));
  await repo.sync();
  expect(get().likes).toEqual(['from-server', entry.id]);
});

it('asks the server for older messages once the local history ends', async () => {
  const { repo, remote, paged, get } = setup();
  await repo.openHistory('pixel-plaza');
  jest.mocked(remote.history).mockResolvedValueOnce(ok({ messages: [message('latest', 9)], hasOlder: true }));
  await repo.refreshHistory('pixel-plaza');
  expect(paged).toHaveBeenLastCalledWith('pixel-plaza', { hasOlder: true, loadingOlder: false });
  jest.mocked(remote.history).mockResolvedValueOnce(ok({ messages: [message('first', -90000)], hasOlder: false }));
  const oldest = get().messages.find((m) => m.channelId === 'pixel-plaza');
  await repo.loadOlder('pixel-plaza');
  expect(jest.mocked(remote.history).mock.lastCall?.[1]?.id).toBe(oldest?.id);
  expect(get().messages[0].id).toBe('first');
  expect(paged).toHaveBeenLastCalledWith('pixel-plaza', { hasOlder: false, loadingOlder: false });
});

it('fills the stretch missed while disconnected', async () => {
  const { repo, remote, get } = setup();
  const known = message('known', 0);
  await repo.update((s) => ({ ...s, messages: [known], lastSyncedAt: '2026-11-01T00:30:00.000Z' }));
  await repo.openHistory('pixel-plaza');
  jest.mocked(remote.history)
    .mockResolvedValueOnce(ok({ messages: [message('new', 90)], hasOlder: true }))
    .mockResolvedValueOnce(ok({ messages: [known, message('missed', 60)], hasOlder: true }));
  await repo.refreshHistory('pixel-plaza');
  expect(get().messages.map((m) => m.id)).toEqual(['known', 'missed', 'new']);
  expect(remote.history).toHaveBeenCalledTimes(2);
  expect(get()).toHaveProperty('historyGaps', {});
});
it('queues a message to a private group, and refuses it where the conversation only lives here', async () => {
  const { repo, get } = setup();
  const group = { id: 'mesa', name: 'Mesa', description: '', spaceId: null, channelId: null, kind: 'text' as const, access: 'private' as const, ownerId: 'ana', participantIds: ['ana', 'account'] };
  await repo.update((s) => ({ ...s, outbox: [], conversations: [group, { ...group, id: 'call', kind: 'voice' as const }] }));
  const say = (channelId: string) => repo.mutate({ type: 'message', message: { id: 'to-' + channelId, channelId, authorId: 'account', authorName: 'Yo', body: 'Hola', createdAt: new Date().toISOString() } });
  expect((await say('mesa')).ok).toBe(true);
  expect(get().outbox.map((op) => op.payload)).toEqual([expect.objectContaining({ type: 'message' })]);
  expect((await say('call')).ok).toBe(false);
  expect(get().outbox).toHaveLength(1);
});
