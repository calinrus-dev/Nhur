import { useEffect } from "react";
import { useStore } from "zustand";
import {
  canAccessChannel,
  canOpenSpace,
  memberView,
  messageTime,
  sameValue,
  type MemberView,
  type SocialChannel,
  type SocialMessage,
  type SocialSpace,
} from "@nhur/domain";
import {
  useHistoryPage,
  useSocialActions,
  useSocialSelector,
  useSocialStatus,
  useSocialStore,
  type SocialStore,
} from "@/features/social/social-context";
import { conversationInputs, conversationMessages, listConversations, type ConversationSummary } from "./conversations";
import type { LocalSocialState } from "./local-state";

export type { ConversationSummary } from "./conversations";

interface Derived { inputs: unknown[]; value: unknown }
const derived = new WeakMap<SocialStore, Map<string, Derived>>();
/** Computes again only when one of the inputs is another object, and keeps the old value if the result is equal. */
function derive<T>(
  store: SocialStore,
  state: LocalSocialState,
  key: string,
  inputs: unknown[],
  compute: (state: LocalSocialState, previous?: T) => T,
): T {
  let cache = derived.get(store);
  if (!cache) derived.set(store, (cache = new Map()));
  const known = cache.get(key);
  if (known && known.inputs.every((input, index) => input === inputs[index])) return known.value as T;
  const value = compute(state, known?.value as T | undefined);
  const kept = known && sameValue(known.value, value) ? (known.value as T) : value;
  cache.set(key, { inputs, value: kept });
  return kept;
}
function useDerived<T>(
  key: string,
  inputs: (state: LocalSocialState) => unknown[],
  compute: (state: LocalSocialState, previous?: T) => T,
): T {
  const store = useSocialStore();
  // The age and what each person hides decide what can be read, so every list depends on them.
  return useStore(store, (state) => derive(store, state, key, [...inputs(state), state.age, state.sensitive], compute));
}

export const useOwnerId = () => useSocialSelector((s) => s.ownerId);
/** A Space that this account can open. Without the age for it, no screen gets even its name. */
export const useSpace = (spaceId?: string | null): SocialSpace | undefined =>
  useSocialSelector((s) => (spaceId ? s.spaces.find((space) => space.id === spaceId && canOpenSpace(s, space)) : undefined));
export const useChannel = (channelId?: string | null): SocialChannel | undefined =>
  useSocialSelector((s) => (channelId ? s.channels.find((channel) => channel.id === channelId) : undefined));
export const useIsMember = (spaceId?: string | null) =>
  useSocialSelector((s) => !!spaceId && s.memberships.includes(spaceId));
export const useMySpaces = (): SocialSpace[] =>
  useDerived(
    "my-spaces",
    (s) => [s.spaces, s.memberships],
    (s) => s.spaces.filter((space) => s.memberships.includes(space.id) && canOpenSpace(s, space)),
  );
/** Channels this account can open, in the order set by the Space. */
export const useSpaceChannels = (spaceId?: string | null): SocialChannel[] =>
  useDerived(
    "channels:" + spaceId,
    (s) => [s.channels, s.spaces, s.memberships, s.moderationActions],
    (s) =>
      s.channels
        .filter((channel) => channel.spaceId === spaceId && canAccessChannel(s, channel))
        .sort((a, b) => (a.position ?? 0) - (b.position ?? 0) || a.name.localeCompare(b.name, "es")),
  );
/** Name, picture, role and level of a person in a Space or in Global. */
export const useMember = (userId: string, spaceId?: string | null, knownName?: string): MemberView =>
  useDerived(
    JSON.stringify(["member", userId, spaceId, knownName]),
    (s) => [s.spaces, s.spaceProfiles, s.profile, s.directContacts, s.economy, s.entries],
    (s) => memberView(s, userId, spaceId, knownName),
  );

export interface MessageHistory {
  /** Oldest first. */
  messages: SocialMessage[];
  hasOlder: boolean;
  loadingOlder: boolean;
  loadOlder: () => void;
}
/** Messages of a Channel, a direct (`dm:<userId>`) or a conversation. */
export function useMessageHistory(conversationId: string): MessageHistory {
  const messages = useDerived(
    "messages:" + conversationId,
    (s) => [s.messages, s.blocked],
    (s) => conversationMessages(s, conversationId),
  );
  const { hasOlder, loadingOlder } = useHistoryPage(conversationId);
  const { history } = useSocialActions();
  const { ready, online } = useSocialStatus();
  useEffect(() => {
    if (!ready || !conversationId) return;
    history.open(conversationId);
    return () => history.close(conversationId);
  }, [ready, conversationId, history]);
  useEffect(() => {
    if (ready && online && conversationId) history.refresh(conversationId);
  }, [ready, online, conversationId, history]);
  return { messages, hasOlder, loadingOlder, loadOlder: () => history.loadOlder(conversationId) };
}

/** Chats by activity. With a Space, only the ones that belong to it. */
export const useConversationList = (spaceId?: string | null): ConversationSummary[] =>
  useDerived<ConversationSummary[]>(
    "conversations:" + (spaceId ?? ""),
    conversationInputs,
    (s, previous) => listConversations(s, spaceId, previous),
  );
/** Time of the last message from someone else in each conversation. */
export const useLatestArrivals = (): Record<string, number> =>
  useDerived(
    "latest-arrivals",
    (s) => [s.messages, s.blocked],
    (s) => {
      const latest: Record<string, number> = {};
      for (const message of s.messages)
        if (message.authorId !== s.ownerId && !s.blocked.includes(message.authorId))
          latest[message.channelId] = messageTime(message.createdAt);
      return latest;
    },
  );
/** Unread messages in every conversation. */
export const useUnreadCount = (): number =>
  useConversationList().reduce((total, conversation) => total + conversation.unread, 0);
