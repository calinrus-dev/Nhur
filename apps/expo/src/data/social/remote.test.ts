import { remoteFor } from './repository';
import { supabase } from '@/auth/supabase.client';
jest.mock('expo-crypto', () => ({ randomUUID: () => 'id' }));
jest.mock('./local-store', () => ({ openSocialStore: jest.fn() }));
jest.mock('@/auth/supabase.client', () => ({
  supabase: { auth: { getSession: jest.fn() }, rpc: jest.fn() },
}));
const sdk = supabase as unknown as {
  auth: { getSession: jest.Mock };
  rpc: jest.Mock;
};
afterEach(() => jest.clearAllMocks());
it('binds RPC to the checked account token instead of whichever session is current later', async () => {
  sdk.auth.getSession.mockResolvedValue({
    data: { session: { user: { id: 'a' }, access_token: 'test-token-a' } },
    error: null,
  });
  const header = jest.fn(async () => ({ data: null, error: null }));
  sdk.rpc.mockReturnValue({ setHeader: header });
  expect(
    (await remoteFor('a').push('op', { type: 'join', spaceId: 's' })).ok,
  ).toBe(true);
  expect(header).toHaveBeenCalledWith('Authorization', 'Bearer test-token-a');
});
it('does not dispatch an operation after another account signs in', async () => {
  sdk.auth.getSession.mockResolvedValue({
    data: { session: { user: { id: 'b' }, access_token: 'test-token-b' } },
    error: null,
  });
  expect(
    (await remoteFor('a').push('op', { type: 'join', spaceId: 's' })).ok,
  ).toBe(false);
  expect(sdk.rpc).not.toHaveBeenCalled();
});
