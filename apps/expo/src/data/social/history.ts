import { compareMessages, type MessageCursor, type SocialMessage } from '@nhur/domain';
import type { LocalSocialState } from './local-state';
import { mergeMessages } from './remote-change';

export interface HistoryPage { hasOlder: boolean; loadingOlder: boolean }
export interface RemotePage { messages: SocialMessage[]; hasOlder: boolean }

const cursorOf = ({ createdAt, id }: SocialMessage): MessageCursor => ({ createdAt, id });
const oldestOf = (messages: SocialMessage[]) =>
  messages.reduce((oldest, message) => (compareMessages(message, oldest) < 0 ? message : oldest));

/**
 * The server only sends the latest messages. When they do not reach the ones already stored,
 * a stretch is missing in between: it is written down so that reading back fills it.
 */
export function noteGaps(state: LocalSocialState, incoming: SocialMessage[]): LocalSocialState {
  const synced = state.lastSyncedAt;
  if (!synced || !incoming.length) return state;
  const confirmed = new Set<string>(), conversations = new Set<string>();
  for (const message of state.messages) {
    if (message.createdAt > synced) continue;
    confirmed.add(message.id);
    conversations.add(message.channelId);
  }
  const groups = new Map<string, SocialMessage[]>();
  for (const message of incoming) {
    const group = groups.get(message.channelId);
    if (group) group.push(message);
    else groups.set(message.channelId, [message]);
  }
  let gaps = state.historyGaps;
  for (const [id, group] of groups) {
    if (!conversations.has(id) || group.some((message) => confirmed.has(message.id))) continue;
    const start = cursorOf(oldestOf(group));
    if (gaps?.[id]?.some((gap) => gap.id === start.id)) continue;
    gaps = { ...gaps, [id]: [start, ...(gaps?.[id] ?? [])] };
  }
  return gaps === state.historyGaps ? state : { ...state, historyGaps: gaps };
}

/** Latest page of a conversation. */
export const addLatestPage = (state: LocalSocialState, page: RemotePage): LocalSocialState =>
  mergeMessages(page.hasOlder ? noteGaps(state, page.messages) : state, page.messages);

/** Page before the newest gap. The gap closes on reaching something already stored. */
export function fillGap(state: LocalSocialState, conversationId: string, gap: MessageCursor, page: RemotePage): LocalSocialState {
  const [current, ...others] = state.historyGaps?.[conversationId] ?? [];
  if (current?.id !== gap.id) return state;
  const stored = new Set(state.messages.map((message) => message.id));
  const before = page.messages.filter((message) => compareMessages(message, gap) < 0);
  const closed = !page.hasOlder || !before.length || before.some((message) => stored.has(message.id));
  const left = closed ? others : [cursorOf(oldestOf(before)), ...others];
  const historyGaps = { ...state.historyGaps };
  if (left.length) historyGaps[conversationId] = left;
  else delete historyGaps[conversationId];
  return { ...mergeMessages(state, page.messages), historyGaps };
}
