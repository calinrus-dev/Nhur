import type { SpaceProfile } from '@nhur/domain';
import { supabase } from '@/auth/supabase.client';
import { loadMemberPage, memberPageChange } from './members';

jest.mock('@/auth/supabase.client', () => ({ supabase: { auth: { getSession: jest.fn() }, rpc: jest.fn() } }));
const sdk = supabase as unknown as { auth: { getSession: jest.Mock }; rpc: jest.Mock };
const person = (userId: string, spaceId = 's'): SpaceProfile => ({
  userId, spaceId, name: userId, avatar: null, cover: null, bio: '', titles: [], joinedAt: '2026-12-01T00:00:00.000Z',
  reputation: 0, streak: 0, lastCheckIn: null, pinnedEntryIds: [],
});

it('forgets whoever left inside the page and nobody beyond it', () => {
  const stored = [person('a'), person('b'), person('c'), person('f'), person('b', 'other')];
  const gone = (after: string | null, ids: string[], hasMore: boolean) =>
    memberPageChange(stored, 's', after, { members: ids.map((id) => person(id)), hasMore }).remove;
  expect(gone(null, ['a', 'c'], true)).toEqual({ spaceProfiles: ['s:b'] });
  expect(gone('c', ['d'], false)).toEqual({ spaceProfiles: ['s:f'] });
});
it('refuses a list that would leave the local copy unreadable', async () => {
  sdk.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'me' }, access_token: 't' } } });
  const answer = (data: unknown) => sdk.rpc.mockReturnValue({ setHeader: async () => ({ data, error: null }) });
  answer({ members: [person('a')], hasMore: false });
  expect((await loadMemberPage('me', 's', null)).ok).toBe(true);
  for (const wrong of [null, { hasMore: false }, { members: [{ userId: 'a' }], hasMore: false }]) {
    answer(wrong);
    expect((await loadMemberPage('me', 's', null)).ok).toBe(false);
  }
  expect((await loadMemberPage('someone-else', 's', null)).ok).toBe(false);
});
