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
jest.mock('@/data/push/device', () => ({ clearNotices: jest.fn(async () => {}) }));
jest.mock('./account-erasure', () => ({ finishOtherAccountErasures: async () => {}, resumeAccountErasure: async () => {} }));
jest.mock('./repository', () => ({ createSocialRepository: jest.fn() }));
const { createSocialRepository } = jest.requireMock<{ createSocialRepository: jest.Mock }>('./repository');
const { clearNotices } = jest.requireMock<{ clearNotices: jest.Mock }>('@/data/push/device');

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

it('takes the notices of a conversation away from the phone when it is read', async () => {
  const markConversationRead = jest.fn(async () => ok(emptySocialState('demo-v1')));
  createSocialRepository.mockReturnValue({ load: async () => {}, markConversationRead, getNextRetryAt: () => null, stop: () => {} });
  function Screen() {
    const { ready } = useSocialStatus(), { markConversationRead: read } = useSocialActions();
    useEffect(() => {
      if (ready) void read('dm:ana');
    }, [ready, read]);
    return null;
  }
  await act(async () => {
    create(<SocialProvider><Screen /></SocialProvider>);
  });
  expect([clearNotices.mock.calls, markConversationRead.mock.calls]).toEqual([[['dm:ana']], [['dm:ana']]]);
});
