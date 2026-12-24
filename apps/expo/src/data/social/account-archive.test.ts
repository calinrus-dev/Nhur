import { emptySocialState, type SocialEntry, type SocialMessage } from '@nhur/domain';
import { supabase } from '@/auth/supabase.client';
import { wholeAccount } from './account-archive';

jest.mock('@/auth/supabase.client', () => ({ supabase: { auth: { getSession: jest.fn() }, rpc: jest.fn() } }));
const sdk = supabase as unknown as { auth: { getSession: jest.Mock }; rpc: jest.Mock };
const at = '2026-12-01T00:00:00.000Z';
const entry = (id: string): SocialEntry => ({ id, spaceId: null, channelId: null, authorId: 'me', authorName: 'Yo', title: id, body: 'Texto', art: null, createdAt: at });
const message = (id: string, channelId: string): SocialMessage => ({ id, channelId, authorId: 'me', authorName: 'Yo', body: 'Hola', createdAt: at });
/** Pages of the server, by `section` or by `section>after_id`. */
function serve(pages: Record<string, { rows: unknown[]; next: string | null }>, code?: string) {
  sdk.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'me' }, access_token: 't' } } });
  sdk.rpc.mockImplementation((_name: string, { section, after_id }: { section: string; after_id: string | null }) => ({
    setHeader: async () => ({ data: pages[after_id ? `${section}>${after_id}` : section] ?? { rows: [], next: null }, error: code ? { code } : null }),
  }));
}
const run = () => wholeAccount({ ...emptySocialState('me'), entries: [entry('here')] }, () => {}, new AbortController().signal);

it('follows every page and keeps what was already here', async () => {
  serve({
    entries: { rows: [entry('a')], next: 'a' }, 'entries>a': { rows: [entry('b')], next: null },
    conversations: { rows: [{ id: 'dm:noa', name: 'Noa', kind: 'text', access: 'private', ownerId: 'me', participantIds: ['me', 'noa'], description: '', spaceId: null, channelId: null }], next: null },
    messages: { rows: [message('1', 'dm:noa'), message('2', 'room')], next: null },
  });
  const whole = await run();
  if (!whole.ok) throw whole.error;
  expect(whole.value.entries.map(({ id }) => id).sort()).toEqual(['a', 'b', 'here']);
  expect(whole.value.messages).toHaveLength(2);
  // The other person of a direct is known by name, and a direct is never taken for a group.
  expect(whole.value.directContacts).toEqual([{ userId: 'noa', name: 'Noa', canSend: false, hasHistory: true }]);
  expect(whole.value.conversations).toEqual([]);
});
it('stops instead of making a copy with holes', async () => {
  serve({}, 'PT429');
  expect(await run()).toMatchObject({ ok: false, error: { message: expect.stringContaining('última hora') } });
  serve({ entries: { rows: [{ id: 'broken' }], next: null } });
  expect((await run()).ok).toBe(false);
  sdk.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'other' }, access_token: 't' } } });
  expect((await run()).ok).toBe(false);
});
