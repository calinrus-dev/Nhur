import { ok } from '@nhur/core';
import { emptySocialState, type SocialState } from '@nhur/domain';
import { useEffect } from 'react';
import { act, create } from 'react-test-renderer';
import { useSocialActions, useSocialStatus } from '@/features/social/social-context';
import { SocialProvider } from './provider';

jest.mock('expo-router', () => ({ usePathname: () => '/chat' }));
jest.mock('@/auth/session-provider', () => ({ useSession: () => ({ user: null, ready: true }) }));
jest.mock('@/data/connectivity/connectivity.service', () => ({ connectivityService: { onChange: () => () => {} } }));
jest.mock('@/data/realtime', () => ({ RealtimeBridge: () => null, comesBackLive: () => false, conversationsLive: () => false }));
jest.mock('./account-erasure', () => ({ finishOtherAccountErasures: async () => {}, resumeAccountErasure: async () => {} }));
jest.mock('./repository', () => ({ createSocialRepository: jest.fn() }));
const { createSocialRepository } = jest.requireMock<{ createSocialRepository: jest.Mock }>('./repository');

it('accepts what a screen writes from the effect that sees the store open', async () => {
  createSocialRepository.mockReturnValue({
    load: async () => {},
    update: async (change: (state: SocialState) => SocialState) => ok(change(emptySocialState('demo-v1'))),
    getNextRetryAt: () => null,
    stop: () => {},
  });
  const written: boolean[] = [];
  function Screen() {
    const { ready } = useSocialStatus(), { update } = useSocialActions();
    useEffect(() => {
      if (ready) void update((state) => state).then((result) => written.push(result.ok));
    }, [ready, update]);
    return null;
  }
  await act(async () => {
    create(<SocialProvider><Screen /></SocialProvider>);
  });
  expect(written).toEqual([true]);
});
