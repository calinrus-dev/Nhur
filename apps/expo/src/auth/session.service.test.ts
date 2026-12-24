import * as backend from './supabase.client';
import {
  getSession,
  signInWithEmail,
  signOut,
  signUpWithEmail,
} from './session.service';
jest.mock('./auth-links', () => ({
  authReturnUrl: () => 'nhur://auth-callback',
}));

jest.mock('./supabase.client', () => ({
  __esModule: true,
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: jest.fn(),
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      signOut: jest.fn(),
    },
  },
}));
const auth = jest.mocked(backend.supabase.auth);
afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

it('never sends credentials to a placeholder backend when unconfigured', async () => {
  jest.replaceProperty(backend, 'isSupabaseConfigured', false);
  expect(
    (await signInWithEmail('test@example.com', 'not-a-real-password')).ok,
  ).toBe(false);
  expect(
    (await signUpWithEmail('test@example.com', 'not-a-real-password')).ok,
  ).toBe(false);
  expect(await getSession()).toEqual({ ok: true, value: null });
  expect(auth.signInWithPassword).not.toHaveBeenCalled();
  expect(auth.signUp).not.toHaveBeenCalled();
  expect(auth.getSession).not.toHaveBeenCalled();
});
it('turns SDK/network exceptions into a recoverable failure', async () => {
  auth.signInWithPassword.mockRejectedValueOnce(
    new Error('transport details should stay private'),
  );
  const result = await signInWithEmail(
    'test@example.com',
    'not-a-real-password',
  );
  expect(result.ok).toBe(false);
  if (!result.ok) {
    expect(result.error.code).toBe('NETWORK_FAILURE');
    expect(result.error.message).not.toContain('transport');
  }
});
it('distinguishes email confirmation from a signed-in session', async () => {
  auth.signUp.mockResolvedValueOnce({
    data: { session: null, user: null },
    error: null,
  });
  expect(
    await signUpWithEmail(' test@example.com ', 'a-long-password'),
  ).toEqual({ ok: true, value: null });
  expect(auth.signUp).toHaveBeenCalledWith({
    email: 'test@example.com',
    password: 'a-long-password',
    options: { emailRedirectTo: 'nhur://auth-callback' },
  });
});
it('does not claim logout succeeded when the SDK fails', async () => {
  auth.signOut.mockRejectedValueOnce(new Error('offline'));
  expect((await signOut()).ok).toBe(false);
});
