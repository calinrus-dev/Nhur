import {
  keepRows,
  orderMessages,
  sameValue,
  type BlockVote,
  type ChannelForward,
  type PinnedMessage,
  type SocialMessage,
  type SpaceProfile,
} from '@nhur/domain';
import type { LocalSocialState } from './local-state';

const byId = (row: { id: string }) => row.id;
const byUser = (row: { userId: string }) => row.userId;
/** Collections stored one row per entity. Messages have their own table; everything else is a loose value. */
export const rowKeys = {
  spaces: byId,
  channels: byId,
  entries: byId,
  drafts: byId,
  outbox: byId,
  reports: byId,
  conversations: byId,
  bots: byId,
  moderationActions: byId,
  memberReports: byId,
  blockTemplates: byId,
  templates: byId,
  invites: byId,
  supportLedger: byId,
  directContacts: byUser,
  blockedAccounts: byUser,
  pins: (pin: PinnedMessage) => pin.messageId,
  channelGroups: byId,
  masks: byId,
  entryFolders: byId,
  careReports: byId,
  charters: byId,
  charterAcceptances: byId,
  spaceGovernance: byId,
  measureCases: byId,
  measureLog: byId,
  entryReports: byId,
  deskClaims: byId,
  memberNotes: byId,
  spaceFilters: byId,
  heldMessages: byId,
  proposals: byId,
  proposalBallots: byId,
  ownershipOffers: byId,
  successions: byId,
  closures: byId,
  installationOperators: byId,
  channelForwards: (row: ChannelForward) => row.channelId,
  spaceProfiles: (row: SpaceProfile) => row.spaceId + ':' + row.userId,
  comments: byId,
  votes: (vote: BlockVote) => vote.entryId + ':' + vote.blockId + ':' + vote.userId,
  wikiCategories: byId,
  wikiPages: byId,
} as const;
export type Collection = keyof typeof rowKeys;
export const collections = Object.keys(rowKeys) as Collection[];
export const isCollection = (key: string): key is Collection => Object.hasOwn(rowKeys, key);
export const keyFor = (collection: Collection) => rowKeys[collection] as unknown as (row: object) => string;

export interface RowRef { collection: Collection; id: string }
export interface StoredRow extends RowRef { position: number; data: object }
/** Order of each row inside its collection. Only the rows that move get a new number. */
export type Positions = Map<Collection, Map<string, number>>;
export interface Changes {
  /** An undefined value removes the key. */
  values: [key: string, value: unknown][];
  rows: StoredRow[];
  removed: RowRef[];
  messages: SocialMessage[];
  removedMessages: string[];
  /** Conversations and people whose history also goes from the part that is not in memory. */
  withdrawnConversations: string[];
  withdrawnAuthors: string[];
}
export interface Plan { state: LocalSocialState; changes: Changes; positions: Positions }

function place(ids: string[], current: Map<string, number>): Map<string, number> {
  const following: (number | undefined)[] = [];
  let ahead: number | undefined;
  for (let index = ids.length - 1; index >= 0; index--) {
    following[index] = ahead;
    ahead = current.get(ids[index]) ?? ahead;
  }
  const placed = new Map<string, number>();
  let last: number | undefined;
  ids.forEach((id, index) => {
    let position = current.get(id);
    if (position === undefined || (last !== undefined && position <= last)) {
      const next = following[index];
      if (last === undefined) position = next === undefined ? 0 : next - 1;
      else {
        const middle = next === undefined ? last + 1 : (last + next) / 2;
        position = middle > last ? middle : last + 1;
      }
    }
    placed.set(id, position);
    last = position;
  });
  return placed;
}

function compareMessageRows(before: SocialMessage[], after: SocialMessage[], blocked: string[], changes: Changes) {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  const old = new Map<string, SocialMessage>();
  for (let index = start; index < before.length; index++) old.set(before[index].id, before[index]);
  for (let index = start; index < after.length; index++) {
    const message = after[index];
    if (old.get(message.id) !== message) changes.messages.push(message);
    old.delete(message.id);
  }
  if (!old.size) return;
  const remaining = new Set(after.map((message) => message.channelId));
  const conversations = new Set<string>(), authors = new Set<string>();
  for (const message of old.values()) {
    changes.removedMessages.push(message.id);
    if (blocked.includes(message.authorId)) authors.add(message.authorId);
    else if (!remaining.has(message.channelId)) conversations.add(message.channelId);
  }
  changes.withdrawnConversations.push(...conversations);
  changes.withdrawnAuthors.push(...authors);
}

/**
 * Compares by identity first and by content second. The resulting state reuses everything
 * that did not change; null means that nothing did.
 */
export function planChanges(before: LocalSocialState, after: LocalSocialState, positions: Positions): Plan | null {
  const old = before as unknown as Record<string, unknown>;
  const next: Record<string, unknown> = { ...after };
  const changes: Changes = {
    values: [], rows: [], removed: [], messages: [], removedMessages: [], withdrawnConversations: [], withdrawnAuthors: [],
  };
  const placed: Positions = new Map(positions);
  let changed = false;
  for (const key of new Set([...Object.keys(old), ...Object.keys(next)])) {
    if (old[key] === next[key]) continue;
    if (key === 'messages') {
      const messages = keepRows(before.messages, orderMessages(after.messages), byId);
      next.messages = messages;
      if (messages === before.messages) continue;
      compareMessageRows(before.messages, messages, after.blocked, changes);
    } else if (isCollection(key)) {
      const keyOf = keyFor(key);
      const current = (old[key] ?? []) as object[];
      const rows = keepRows(current, (next[key] ?? []) as object[], keyOf);
      if (rows === current || (!rows.length && !current.length)) {
        next[key] = old[key] ?? next[key];
        continue;
      }
      next[key] = rows;
      // Rows without a place come from when this collection was one loose value.
      if (current.length && !positions.has(key)) changes.values.push([key, undefined]);
      const known = positions.get(key) ?? new Map<string, number>();
      const order = place(rows.map(keyOf), known);
      const stored = new Map(current.map((row) => [keyOf(row), row]));
      for (const row of rows) {
        const id = keyOf(row), position = order.get(id)!;
        if (stored.get(id) !== row || known.get(id) !== position)
          changes.rows.push({ collection: key, id, position, data: row });
      }
      for (const id of stored.keys()) if (!order.has(id)) changes.removed.push({ collection: key, id });
      placed.set(key, order);
    } else if (sameValue(old[key], next[key])) {
      next[key] = old[key];
      continue;
    } else changes.values.push([key, next[key]]);
    changed = true;
  }
  return changed ? { state: next as unknown as LocalSocialState, changes, positions: placed } : null;
}
