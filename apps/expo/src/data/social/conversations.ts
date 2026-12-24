import {
  canReadChannelMessages,
  canReadConversation,
  compareMessages,
  keepRows,
  messageTime,
  type SocialMessage,
} from '@nhur/domain';
import type { LocalSocialState } from './local-state';

export interface ConversationSummary {
  id: string;
  kind: 'channel' | 'direct' | 'conversation';
  name: string;
  spaceId: string | null;
  last?: SocialMessage;
  unread: number;
}

const indexes = new WeakMap<SocialMessage[], Map<string, SocialMessage[]>>();
const none: SocialMessage[] = [];
/** Messages of each conversation, oldest first. Built once for each version of the list. */
function byConversation(messages: SocialMessage[]) {
  let index = indexes.get(messages);
  if (!index) {
    index = new Map();
    for (const message of messages) {
      const group = index.get(message.channelId);
      if (group) group.push(message);
      else index.set(message.channelId, [message]);
    }
    indexes.set(messages, index);
  }
  return index;
}
export function conversationMessages(state: LocalSocialState, id: string): SocialMessage[] {
  const messages = byConversation(state.messages).get(id) ?? none;
  return state.blocked.length ? messages.filter((message) => !state.blocked.includes(message.authorId)) : messages;
}

const readUntil = (state: LocalSocialState, id: string) =>
  Math.max(messageTime(state.lastRead?.[id] ?? ''), messageTime(state.lastRead?.['*'] ?? ''));

function unreadIn(state: LocalSocialState, id: string, messages: SocialMessage[]) {
  const mark = readUntil(state, id);
  let unread = 0;
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (mark && messageTime(message.createdAt) <= mark) break;
    if (message.authorId !== state.ownerId && !message.deletedAt &&
      !message.readBy?.some((reader) => reader.userId === state.ownerId)) unread++;
  }
  return unread;
}
/** Marks everything up to the last message as read on this device. */
export function markRead(state: LocalSocialState, id: string): LocalSocialState {
  const last = byConversation(state.messages).get(id)?.at(-1);
  if (!last || messageTime(last.createdAt) <= readUntil(state, id)) return state;
  return { ...state, lastRead: { ...state.lastRead, [id]: last.createdAt } };
}

/** What `listConversations` reads. While these stay the same, so does the list. */
export const conversationInputs = (state: LocalSocialState) => [
  state.messages, state.channels, state.spaces, state.memberships, state.conversations, state.directContacts,
  state.blocked, state.moderationActions, state.lastRead,
];
/** Conversations this account can read, the most recent first. */
export function listConversations(
  state: LocalSocialState,
  spaceId?: string | null,
  previous?: ConversationSummary[],
): ConversationSummary[] {
  const rows: ConversationSummary[] = [];
  const add = (id: string, kind: ConversationSummary['kind'], name: string, space: string | null) => {
    const messages = conversationMessages(state, id);
    rows.push({ id, kind, name, spaceId: space, last: messages.at(-1), unread: unreadIn(state, id, messages) });
  };
  for (const channel of state.channels)
    if ((!spaceId || channel.spaceId === spaceId) && canReadChannelMessages(state, channel))
      add(channel.id, 'channel', channel.name, channel.spaceId);
  for (const conversation of state.conversations ?? [])
    if (conversation.kind !== 'voice' && (!spaceId || conversation.spaceId === spaceId) &&
      canReadConversation(state, conversation.id))
      add(conversation.id, 'conversation', conversation.name, conversation.spaceId);
  if (!spaceId) {
    const names = new Map<string, string>();
    for (const [id, messages] of byConversation(state.messages))
      if (id.startsWith('dm:'))
        names.set(id, messages.findLast((message) => message.authorId === id.slice(3))?.authorName ?? 'Miembro');
    for (const contact of state.directContacts ?? [])
      if (contact.hasHistory || names.has('dm:' + contact.userId)) names.set('dm:' + contact.userId, contact.name);
    for (const [id, name] of names) if (canReadConversation(state, id)) add(id, 'direct', name, null);
  }
  rows.sort((a, b) => a.last && b.last ? compareMessages(b.last, a.last) : a.last ? -1 : b.last ? 1 : a.name < b.name ? -1 : 1);
  return keepRows(previous, rows, (row) => row.id);
}
