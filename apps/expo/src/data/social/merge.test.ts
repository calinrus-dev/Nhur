import { emptySocialState, mergeSnapshot, type SocialMessage, type SocialSnapshot, type SocialState } from '@nhur/domain';
import { listConversations, markRead } from './conversations';
import { parseFeatures } from './remote-change';
import { planChanges } from './rows';

const space = (id: string, visibility: 'public' | 'private' = 'private') => ({
  id, name: id, description: '', category: 'Arte', art: 'pixel' as const, accent: 'cyan' as const, rules: [], visibility,
});
const channel = (id: string, spaceId: string) => ({ id, spaceId, name: id, description: '' });
const message = (id: string, channelId: string, minute: number, extra: Partial<SocialMessage> = {}): SocialMessage => ({
  id, channelId, authorId: 'bob', authorName: 'Bob', body: id,
  createdAt: new Date(Date.UTC(2026, 10, 1, 0, minute)).toISOString(), ...extra,
});
const local: SocialState = {
  ...emptySocialState('alice'),
  spaces: [space('a'), space('b')],
  memberships: ['a', 'b'],
  channels: [channel('ca', 'a'), channel('cb', 'b')],
  messages: [
    message('old', 'ca', 1),
    message('noa', 'ca', 2, { authorId: 'noa' }),
    message('gone', 'cb', 3),
    message('read', 'ca', 4, { readBy: [{ userId: 'alice', readAt: 'now' }] }),
  ],
  comments: [{
    id: 'comment', target: 'entry', targetId: 'e', spaceId: 'a', parentId: null, authorId: 'bob', authorName: 'Bob',
    body: 'Hola', createdAt: 'now', likes: [],
  }],
  masks: [{
    id: 'mask', ownerId: 'bob', spaceId: 'b', name: 'Máscara', tagline: '', avatar: null, cover: null, color: '#ffffff',
    sections: [], updatedAt: 'now',
  }],
};
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const snapshot = (extra: Partial<SocialSnapshot> = {}): SocialSnapshot => {
  const { spaces, channels, entries, memberships, profile, blocked } = copy(local);
  return { spaces, channels, entries, memberships, profile, blocked, messages: [], ...extra };
};

it('keeps local history and every reference when the server repeats the same rows', () => {
  const { readBy: _readBy, ...remote } = local.messages[3];
  const merged = mergeSnapshot(local, snapshot({ messages: [copy(remote)] }), 'now');
  expect(merged.messages).toBe(local.messages);
  expect(merged.spaces).toBe(local.spaces);
  expect(merged.channels).toBe(local.channels);
  expect(merged.profile).toBe(local.profile);
  expect(merged.comments).toBe(local.comments);
});
it('inserts by date and withdraws what stopped being visible', () => {
  const merged = mergeSnapshot(local, snapshot({
    spaces: [space('a')], memberships: ['a'], channels: [channel('ca', 'a')], blocked: ['noa'],
    messages: [message('middle', 'ca', 3)],
  }), 'now');
  expect(merged.messages.map((item) => item.id)).toEqual(['old', 'middle', 'read']);
  expect(merged.messages[0]).toBe(local.messages[0]);
  expect(merged.masks).toEqual([]);
  expect(merged.comments).toBe(local.comments);
});
it('applies the pending queue again and drops messages the server rejected', () => {
  const mine = (id: string) => message(id, 'ca', 9, { authorId: 'alice' });
  const item = (id: string, status: 'pending' | 'failed') => ({
    id: 'op-' + id, payload: { type: 'message' as const, message: mine(id) }, attempts: 1, nextAttemptAt: 0, status, error: null,
  });
  const queued = {
    ...local, messages: [...local.messages, mine('waiting'), mine('rejected')],
    outbox: [item('waiting', 'pending'), item('rejected', 'failed')],
  };
  const merged = mergeSnapshot(queued, snapshot(), 'now');
  expect(merged.messages.map((row) => row.id)).toEqual(['old', 'noa', 'gone', 'read', 'waiting']);
  expect(merged.outbox).toBe(queued.outbox);
});
it('lists conversations by activity and counts unread until they are marked', () => {
  const rows = listConversations(local);
  expect(rows.map(({ id, unread }) => [id, unread])).toEqual([['ca', 2], ['cb', 1]]);
  const read = markRead(local, 'ca');
  const next = listConversations(read, null, rows);
  expect(next[0].unread).toBe(0);
  expect(next[1]).toBe(rows[1]);
  expect(markRead(read, 'ca')).toBe(read);
});

const group = (id: string, participantIds = ['alice', 'bob', 'noa']) => ({
  id, name: id, description: '', spaceId: null, channelId: null, kind: 'text' as const, access: 'private' as const, ownerId: participantIds[0], participantIds,
});
it('follows the private groups of the server and keeps the calls that only live here', () => {
  const call = { ...group('call'), kind: 'voice' as const };
  const before = { ...local, conversations: [call, group('left')], messages: [...local.messages, message('m1', 'left', 5), message('m2', 'mesa', 6)] };
  const merged = mergeSnapshot(before, snapshot(), 'now', { conversations: [group('mesa')] });
  expect(merged.conversations?.map((item) => item.id)).toEqual(['call', 'mesa']);
  expect(merged.messages.map((item) => item.id)).toEqual(['old', 'noa', 'gone', 'read', 'm2']);
  expect(mergeSnapshot(before, snapshot(), 'now').conversations).toBe(before.conversations);
});
it('takes out of the conversation what a filter withheld, and leaves what it only pointed out', () => {
  const held = (id: string, action: 'hold' | 'flag') => ({ id, spaceId: 'a', message: message(id, 'ca', 5), action, reasons: [], at: 'now' });
  const before = { ...local, messages: [...local.messages, message('waits', 'ca', 5), message('seen', 'ca', 6)] };
  const merged = mergeSnapshot(before, snapshot(), 'now', { heldMessages: [held('waits', 'hold'), held('seen', 'flag')] });
  expect(merged.messages.map((item) => item.id)).toEqual(['old', 'noa', 'gone', 'read', 'seen']);
  expect(merged.heldMessages).toHaveLength(2);
});
it('replaces the rows of the team whole, also those of a Space that is no longer open', () => {
  const measure = { id: 'm', spaceId: 'closed', targetId: 'alice', targetName: 'Alice', byOwner: false, kind: 'ban' as const, ruleId: null, ruleTitle: '', reason: 'Motivo', at: 'now', expiresAt: null };
  const merged = mergeSnapshot(local, snapshot(), 'now', { measureCases: [measure], channelForwards: [] });
  expect(merged.measureCases).toEqual([measure]);
  expect(mergeSnapshot(merged, snapshot(), 'later', { measureCases: [] }).measureCases).toEqual([]);
  expect(mergeSnapshot(merged, snapshot(), 'later').measureCases).toBe(merged.measureCases);
  expect(parseFeatures({ measureCases: [measure] })).toEqual({ measureCases: [measure] });
  expect(parseFeatures({ heldMessages: [{ id: 'h', spaceId: 'a', action: 'hold', at: 'now', reasons: [] }] })).toBeNull();
});
it('forgets the loose copy of a collection the first time it is stored by rows', () => {
  const claim = { id: 'a:report:1', spaceId: 'a', item: 'report:1', userId: 'alice', at: 'now' };
  const before = { ...local, deskClaims: [claim] } as unknown as Parameters<typeof planChanges>[0];
  const plan = planChanges(before, { ...before, deskClaims: [] }, new Map());
  expect(plan?.changes.values).toEqual([['deskClaims', undefined]]);
  expect(plan?.changes.removed).toEqual([{ collection: 'deskClaims', id: claim.id }]);
});
