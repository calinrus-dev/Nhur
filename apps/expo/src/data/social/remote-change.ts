import {
  emptySocialState,
  isSocialSnapshot,
  isSocialState,
  mergeMessage,
  messagePreview,
  orderMessages,
  replayPending,
  type RemoteFeatures,
  type SocialMessage,
  type SocialSnapshot,
  type SocialState,
} from '@nhur/domain';
import { isCollection, keyFor, type Collection } from './rows';

/** Rows that arrive on their own: a live event or a page of history. */
export interface RemoteChange {
  messages?: SocialMessage[];
  /** A null field removes that field. */
  patches?: { id: string; patch: { [K in keyof SocialMessage]?: SocialMessage[K] | null } }[];
  upsert?: RemoteFeatures & Partial<Pick<SocialSnapshot, 'spaces' | 'channels' | 'entries'>>;
  /**
   * Ids per collection, plus `messages` and `follows`. Pins go by `messageId`, Space profiles
   * by `spaceId:userId` and votes by `entryId:blockId:userId`.
   */
  remove?: Record<string, string[]>;
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const texts = (value: unknown) => Array.isArray(value) && value.every((item) => typeof item === 'string');
const featureFields: Record<string, { text: string[]; lists?: string[]; records?: string[] }> = {
  pins: { text: ['channelId', 'messageId', 'pinnedBy', 'pinnedAt'] },
  channelGroups: { text: ['id', 'spaceId', 'name'] },
  masks: { text: ['id', 'ownerId', 'spaceId', 'name', 'color'], lists: ['sections'] },
  entryFolders: { text: ['id', 'ownerId', 'name', 'icon', 'color'], lists: ['items'] },
  careReports: { text: ['id', 'category', 'reason', 'createdAt'] },
  conversations: { text: ['id', 'name', 'kind', 'access', 'ownerId'], lists: ['participantIds'] },
  charters: { text: ['id', 'spaceId', 'note', 'at'], lists: ['rules', 'previous'] },
  charterAcceptances: { text: ['id', 'spaceId', 'userId', 'at'] },
  spaceGovernance: { text: ['id', 'spaceId', 'log'], records: ['votes'] },
  measureCases: { text: ['id', 'spaceId', 'targetId', 'targetName', 'kind', 'ruleTitle', 'reason', 'at'] },
  measureLog: { text: ['id', 'spaceId', 'kind', 'ruleTitle', 'day', 'outcome'] },
  entryReports: { text: ['id', 'spaceId', 'entryId', 'reason', 'createdAt'] },
  deskClaims: { text: ['id', 'spaceId', 'item', 'userId', 'at'] },
  memberNotes: { text: ['id', 'spaceId', 'userId', 'authorId', 'body', 'at'] },
  spaceFilters: { text: ['id', 'spaceId'], lists: ['filters'] },
  heldMessages: { text: ['id', 'spaceId', 'action', 'at'], lists: ['reasons'], records: ['message'] },
  proposals: { text: ['id', 'spaceId', 'authorId', 'authorName', 'title', 'detail', 'createdAt', 'closesAt'], lists: ['options', 'tally'], records: ['change'] },
  proposalBallots: { text: ['id', 'proposalId', 'userId', 'at'] },
  ownershipOffers: { text: ['id', 'spaceId', 'fromId', 'toId', 'at', 'expiresAt'] },
  successions: { text: ['id', 'spaceId', 'at'], lists: ['heirIds'] },
  closures: { text: ['id', 'spaceId', 'at', 'erasesAt'] },
  installationOperators: { text: ['id'] },
  channelForwards: { text: ['channelId', 'spaceId', 'toSpaceId', 'toName', 'movedBy', 'movedAt'], lists: ['invited'] },
  spaceProfiles: { text: ['userId', 'spaceId', 'name', 'joinedAt'], lists: ['titles', 'pinnedEntryIds'] },
  comments: { text: ['id', 'target', 'targetId', 'authorId', 'authorName', 'body', 'createdAt'], lists: ['likes'] },
  votes: { text: ['entryId', 'blockId', 'userId'], lists: ['choices'] },
  wikiCategories: { text: ['id', 'spaceId', 'name'] },
  wikiPages: { text: ['id', 'spaceId', 'title', 'body', 'authorId', 'status'], lists: ['infobox', 'tags'] },
};

/** Known collections of `nhur_features`, or null if one of them would leave the store unreadable. */
export function parseFeatures(value: unknown): RemoteFeatures | null {
  if (!record(value)) return null;
  const features: Record<string, unknown> = {};
  for (const [key, fields] of Object.entries(featureFields)) {
    const rows = value[key];
    if (rows === undefined) continue;
    if (!Array.isArray(rows) || !rows.every((row) => record(row) &&
      fields.text.every((name) => typeof row[name] === 'string') &&
      (fields.lists ?? []).every((name) => Array.isArray(row[name])) &&
      (fields.records ?? []).every((name) => record(row[name])))) return null;
    features[key] = rows;
  }
  for (const key of ['follows', 'likes']) {
    if (value[key] === undefined) continue;
    if (!texts(value[key])) return null;
    features[key] = value[key];
  }
  for (const key of ['moderationActions', 'memberReports']) {
    if (value[key] === undefined) continue;
    if (!isSocialState({ ...emptySocialState('check'), [key]: value[key] }, 'check')) return null;
    features[key] = value[key];
  }
  return features;
}

const validRows = (rows: Partial<SocialSnapshot>) => isSocialSnapshot({ ...emptySocialState('check'), ...rows });
export const validMessages = (messages: unknown): messages is SocialMessage[] =>
  validRows({ messages: messages as SocialMessage[] });
/** Live events come from outside: a malformed one must not reach the disk. */
export function validRemoteChange({ messages = [], upsert = {}, remove = {} }: RemoteChange) {
  const { spaces = [], channels = [], entries = [], ...features } = upsert;
  return validRows({ messages, spaces, channels, entries }) && !!parseFeatures(features) && Object.values(remove).every(texts);
}

/** Adds or updates messages without touching the rest of the history. */
export function mergeMessages<S extends SocialState>(state: S, incoming: SocialMessage[]): S {
  const fresh = new Map(incoming.filter((row) => !state.blocked.includes(row.authorId)).map((row) => [row.id, row]));
  if (!fresh.size) return state;
  const messages = state.messages.map((local) => {
    const remote = fresh.get(local.id);
    if (!remote) return local;
    fresh.delete(local.id);
    return mergeMessage(local, remote);
  });
  messages.push(...fresh.values());
  return { ...state, messages: orderMessages(messages) };
}

function upsertRows(current: object[], incoming: object[], collection: Collection) {
  const keyOf = keyFor(collection);
  const fresh = new Map(incoming.map((row) => [keyOf(row), row]));
  const rows = current.map((row) => {
    const id = keyOf(row), update = fresh.get(id);
    fresh.delete(id);
    return update ?? row;
  });
  return [...rows, ...fresh.values()];
}

/** Goes with a message when it is deleted: only its place in the conversation stays. */
const erased = { kind: null, mask: null, replyTo: null, roll: null, mentions: null, reactions: null, editedAt: null };

export function applyRemoteChange(state: SocialState, change: RemoteChange): SocialState {
  let next = change.messages?.length ? mergeMessages(state, change.messages) : state;
  if (change.patches?.length) {
    const patches = new Map<string, object>();
    for (const { id, patch } of change.patches) patches.set(id, { ...patches.get(id), ...patch, ...(patch.deletedAt && erased) });
    const previews = new Map<string, string>();
    const messages = next.messages.map((message) => {
      const patch = patches.get(message.id);
      if (!patch) return message;
      const patched = Object.fromEntries(Object.entries({ ...message, ...patch, id: message.id, channelId: message.channelId })
        .filter(([, value]) => value !== null)) as unknown as SocialMessage;
      if (!validMessages([patched])) return message;
      if (patched.deletedAt || patched.body !== message.body)
        previews.set(message.id, patched.deletedAt ? 'Mensaje eliminado' : messagePreview(patched.body).slice(0, 160));
      return patched;
    });
    next = {
      ...next,
      messages: messages.map((message) => {
        const preview = message.replyTo && previews.get(message.replyTo.id);
        return preview === undefined ? message : { ...message, replyTo: { ...message.replyTo!, preview } };
      }),
    };
  }
  const loose: Record<string, unknown> = { ...next };
  const { follows, likes, ...rows } = change.upsert ?? {};
  for (const [key, incoming] of Object.entries(rows))
    if (isCollection(key) && incoming) loose[key] = upsertRows((loose[key] ?? []) as object[], incoming, key);
  if (follows) loose.follows = [...new Set([...(next.follows ?? []), ...follows])];
  if (likes) loose.likes = [...new Set([...next.likes, ...likes])];
  for (const [key, ids] of Object.entries(change.remove ?? {})) {
    const gone = new Set(ids);
    if (key === 'follows') loose.follows = ((loose.follows ?? []) as string[]).filter((id) => !gone.has(id));
    else if (key === 'messages') loose.messages = (loose.messages as SocialMessage[]).filter((row) => !gone.has(row.id));
    else if (isCollection(key) && loose[key]) {
      const keyOf = keyFor(key);
      loose[key] = (loose[key] as object[]).filter((row) => !gone.has(keyOf(row)));
    }
  }
  return replayPending(loose as unknown as SocialState);
}
