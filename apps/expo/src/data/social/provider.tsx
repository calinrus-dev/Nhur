import { useEffect, useMemo, useRef, useState, type PropsWithChildren } from 'react';
import { createStore } from 'zustand/vanilla';
import { AppState, Platform } from 'react-native';
import { usePathname } from 'expo-router';
import { ValidationFailure, BusinessRuleFailure, CacheFailure, err } from '@nhur/core';
import {
  emptySocialState,
  type SocialState,
  type SocialMutation,
} from '@nhur/domain';
import { useSession } from '@/auth/session-provider';
import {
  createSocialRepository,
  type SocialRepository,
} from '@/data/social/repository';
import { connectivityService } from '@/data/connectivity/connectivity.service';
import { SocialContextProvider, type HistoryStore, type SocialActions, type SocialStore } from '@/features/social/social-context';

import { clearNotices } from '@/data/push/device';
import { comesBackLive, conversationsLive, RealtimeBridge } from '@/data/realtime';
import { resumeAccountErasure, finishOtherAccountErasures } from "./account-erasure";
import { SocialSyncScheduler } from './sync-scheduler';

export function SocialProvider({ children }: PropsWithChildren) {
  const { user, ready } = useSession();
  const pathname = usePathname();
  return (
    <AccountScope
      key={ready ? (user?.id ?? 'demo-v1') : 'loading'}
      ownerId={user?.id ?? 'demo-v1'}
      sessionReady={ready}
      chatActive={pathname === '/chats' || pathname === '/chat'}
    >
      {children}
    </AccountScope>
  );
}
function AccountScope({
  ownerId,
  sessionReady,
  chatActive,
  children,
}: PropsWithChildren<{ ownerId: string; sessionReady: boolean; chatActive: boolean }>) {
  const [store] = useState<SocialStore>(() => createStore(() => emptySocialState(ownerId)));
  const [pages] = useState<HistoryStore>(() => createStore(() => ({})));
  const [ready, setReady] = useState(false),
    [error, setError] = useState<string | null>(null),
    [online, setOnline] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const repository = useRef<SocialRepository | null>(null);
  // Changes together with `ready`. Screens write from their own effects, which run before the ones of this component.
  const readyRef = useRef(false);
  const scheduler = useRef<SocialSyncScheduler | null>(null);
  const chatMode = useRef(chatActive);
  useEffect(() => {
    chatMode.current = chatActive;
    scheduler.current?.setChatActive(chatActive);
  }, [chatActive]);
  useEffect(() => {
    if (sessionReady) void finishOtherAccountErasures(ownerId).catch(() => {});
  }, [ownerId, sessionReady]);
  useEffect(() => {
    if (!sessionReady) return;
    let active = true;
    let loaded = false;
    let connected = false;
    const page = Platform.OS === 'web' && typeof document !== 'undefined' ? document : null;
    let foreground = page
      ? page.visibilityState !== 'hidden'
      : AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
    let repo: SocialRepository;
    try {
      repo = createSocialRepository(ownerId, (next) => {
        if (active) store.setState(next, true);
      }, (id, page) => {
        if (!active) return;
        const { [id]: _closed, ...others } = pages.getState();
        pages.setState(page ? { ...others, [id]: page } : others, true);
      });
      repository.current = repo;
    } catch {
      void Promise.resolve().then(() => {
        if (active)
          setError(
            'No se puede abrir el almacenamiento local. Permite el almacenamiento para Nhur.',
          );
      });
      return () => {
        active = false;
      };
    }
    const canSync = () => loaded && active && ownerId !== 'demo-v1' && foreground && connected;
    const worker = new SocialSyncScheduler(async (pull) => {
      const result = await repo.sync(canSync, pull);
      if (active) setError(result.ok ? null : result.error.message);
    }, () => repo.getNextRetryAt(), conversationsLive);
    worker.setChatActive(chatMode.current);
    scheduler.current = worker;

    const updateAvailability = () => worker.setAvailable(canSync());
    const handleVisibility = () => {
      if (!page) return;
      foreground = page.visibilityState !== 'hidden';
      updateAvailability();
    };
    page?.addEventListener('visibilitychange', handleVisibility);
    const network = connectivityService.onChange((value) => {
      if (!active) return;
      connected = value;
      setOnline(value);
      updateAvailability();
    });
    const lifecycle = page ? null : AppState.addEventListener('change', (value) => {
      foreground = value === 'active';
      updateAvailability();
    });

    void resumeAccountErasure(ownerId)
      .then(() => { if (active) return repo.load(); })
      .then(() => {
        if (active) {
          loaded = true;
          readyRef.current = true;
          setReady(true);
          updateAvailability();
        }
      })
      .catch((reason: unknown) => {
        if (active)
          setError(
            reason instanceof CacheFailure
              ? reason.message
              : 'No se pueden leer los datos locales. No se ha sobrescrito tu contenido.',
          );
      });
    return () => {
      active = false;
      worker.setAvailable(false);
      network();
      lifecycle?.remove();
      page?.removeEventListener('visibilitychange', handleVisibility);
      repo.stop();
      scheduler.current = null;
      repository.current = null;
    };
  }, [ownerId, sessionReady, attempt, store, pages]);
  const actions = useMemo<SocialActions>(() => {
    const settle = async (run: (repo: SocialRepository) => ReturnType<SocialRepository['update']>) => {
      const result = readyRef.current && repository.current
        ? await run(repository.current)
        : err(new CacheFailure('Espera a que se abra el almacenamiento local.'));
      const rejected = !result.ok &&
        !(result.error instanceof ValidationFailure || result.error instanceof BusinessRuleFailure);
      setError(rejected ? result.error.message : null);
      return result;
    };
    const sync = async () => {
      if (!readyRef.current || !repository.current) {
        setAttempt((value) => value + 1);
        return;
      }
      await scheduler.current?.request();
    };
    // Paging failures leave what was on screen, and the next attempt repeats them.
    const reading = (run: (repo: SocialRepository) => Promise<void>) => {
      if (repository.current) void run(repository.current).catch(() => {});
    };
    return {
      applyRemote: (change) => settle((repo) => repo.applyRemote(change)),
      markConversationRead: (id) => {
        void clearNotices(id);
        return settle((repo) => repo.markConversationRead(id));
      },
      history: {
        open: (id) => reading((repo) => repo.openHistory(id)),
        close: (id) => reading((repo) => repo.closeHistory(id)),
        refresh: (id) => reading((repo) => repo.refreshHistory(id)),
        loadOlder: (id) => reading((repo) => repo.loadOlder(id)),
      },
      update: (change: (s: SocialState) => SocialState) => settle((repo) => repo.update(change)),
      mutate: async (mutation: SocialMutation) => {
        const result = await settle((repo) => repo.mutate(mutation));
        if (result.ok) void scheduler.current?.request(!comesBackLive(mutation));
        return result;
      },
      sync,
      reopenStore: () => {
        scheduler.current?.setAvailable(false);
        repository.current?.stop();
        repository.current = null;
        store.setState(emptySocialState(ownerId), true);
        pages.setState({}, true);
        readyRef.current = false;
        setReady(false);
        setAttempt((value) => value + 1);
      },
    };
  }, [ownerId, store, pages]);
  const demo = ownerId === 'demo-v1';
  const status = useMemo(() => ({ demo, ready, error, online }), [demo, ready, error, online]);
  return (
    <SocialContextProvider store={store} pages={pages} status={status} actions={actions}>
      <RealtimeBridge />
      {children}
    </SocialContextProvider>
  );
}
