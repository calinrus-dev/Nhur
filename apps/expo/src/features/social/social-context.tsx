import { createContext, useContext, type PropsWithChildren } from "react";
import { useStore } from "zustand";
import { useShallow } from "zustand/react/shallow";
import type { StoreApi } from "zustand/vanilla";
import type { Failure, Result } from "@nhur/core";
import type { SocialState, SocialMutation } from "@nhur/domain";
import type { HistoryPage } from "@/data/social/history";
import type { LocalSocialState } from "@/data/social/local-state";
import type { RemoteChange } from "@/data/social/remote-change";

export type SocialStore = StoreApi<LocalSocialState>;
/** Reading position of each open conversation. It is not stored. */
export type HistoryStore = StoreApi<Record<string, HistoryPage>>;
export interface SocialStatus {
  /** Local demonstration without an account. */
  demo: boolean;
  ready: boolean;
  error: string | null;
  online: boolean;
}
export interface SocialActions {
  /** Device-owned change that never leaves this device. */
  update: (change: (s: SocialState) => SocialState) => Promise<Result<SocialState, Failure>>;
  /** Validated change, applied now and delivered to the server when there is an account. */
  mutate: (m: SocialMutation) => Promise<Result<SocialState, Failure>>;
  /**
   * Rows received from the server on their own. They skip the queue; without news, nothing is written.
   * A function must validate what it adds. A `RemoteChange` is validated here and also patches messages that are only on disk.
   */
  applyRemote: (change: RemoteChange | ((state: SocialState) => SocialState)) => Promise<Result<SocialState, Failure>>;
  /** Marks a conversation as read on this device. */
  markConversationRead: (conversationId: string) => Promise<Result<SocialState, Failure>>;
  /** Used by `useMessageHistory`. */
  history: {
    open: (conversationId: string) => void;
    close: (conversationId: string) => void;
    refresh: (conversationId: string) => void;
    loadOlder: (conversationId: string) => void;
  };
  sync: () => Promise<void>;
  reopenStore: () => void;
}
export interface SocialContextValue extends SocialStatus, SocialActions {
  state: SocialState;
}

const StoreContext = createContext<SocialStore | null>(null);
const HistoryContext = createContext<HistoryStore | null>(null);
const StatusContext = createContext<SocialStatus | null>(null);
const ActionsContext = createContext<SocialActions | null>(null);

export function SocialContextProvider({
  store,
  pages,
  status,
  actions,
  children,
}: PropsWithChildren<{ store: SocialStore; pages: HistoryStore; status: SocialStatus; actions: SocialActions }>) {
  return (
    <StoreContext.Provider value={store}>
      <HistoryContext.Provider value={pages}>
        <ActionsContext.Provider value={actions}>
          <StatusContext.Provider value={status}>{children}</StatusContext.Provider>
        </ActionsContext.Provider>
      </HistoryContext.Provider>
    </StoreContext.Provider>
  );
}
function required<T>(value: T | null): T {
  if (!value) throw new Error("Social provider required");
  return value;
}
export const useSocialStore = () => required(useContext(StoreContext));
/** Stable functions. Reading them never subscribes the component to data. */
export const useSocialActions = () => required(useContext(ActionsContext));
export const useSocialStatus = () => required(useContext(StatusContext));
const closed: HistoryPage = { hasOlder: false, loadingOlder: false };
export const useHistoryPage = (conversationId: string): HistoryPage =>
  useStore(required(useContext(HistoryContext)), (pages) => pages[conversationId] ?? closed);

/**
 * Reads one slice. The component renders again only when a value inside the slice changes,
 * compared one level deep, so selectors may return new arrays or objects.
 */
export function useSocialSelector<T>(selector: (state: LocalSocialState) => T): T {
  return useStore(useSocialStore(), useShallow(selector));
}

/** Whole-state subscription for screens that predate `useSocialSelector`. Do not use in new code. */
export function useSocial(): SocialContextValue {
  const state = useStore(useSocialStore());
  return { state, ...useSocialStatus(), ...useSocialActions() };
}
