import {
  emptySocialState,
  isSocialState,
  orderMessages,
  type MessageCursor,
  type SocialMessage,
  type SocialState,
} from '@nhur/domain';
import type { LocalSocialState } from './local-state';
import { isCollection, keyFor, planChanges, type Changes, type Collection, type Positions, type RowRef, type StoredRow } from './rows';

/** Messages of each conversation kept in memory while nobody is reading further back. */
export const MESSAGE_WINDOW = 200;

export interface SocialLocalStore {
  read(): Promise<LocalSocialState>;
  /**
   * Applies the change to the state in memory and stores only the rows that differ. Nothing is
   * published if the transaction fails. `messages` brings those ids from disk for this change.
   */
  update(
    transform: (current: LocalSocialState) => SocialState,
    include?: { messages: string[] },
  ): Promise<LocalSocialState>;
  /** Keeps every message of a conversation that is being read, however far back it goes. */
  hold(conversationId: string): Promise<void>;
  /** Brings older messages of a held conversation from disk. With `limit` 0 it only looks. */
  older(conversationId: string, limit: number): Promise<{ state: LocalSocialState; added: number; hasOlder: boolean }>;
  release(conversationId: string): Promise<LocalSocialState>;
  erase(generation: string): Promise<void>;
  close(): void;
}

export interface RowRefs { values: string[]; rows: RowRef[]; messages: string[] }
export interface StoredPart { values: Record<string, unknown>; rows: StoredRow[]; messages: SocialMessage[] }
export interface StoredState extends StoredPart { revision: number }
export interface ChangeNote {
  revision: number;
  refs: RowRefs;
  /** Whole conversations or people went, so the refs are not enough. */
  wide: boolean;
}
/** Storage of one account. Every method is one transaction and the store never overlaps them. */
export interface RowDriver {
  /** Null until the first commit. Rows come in order; messages, only the last ones of each conversation. */
  load(perConversation: number): Promise<StoredState | null>;
  /** Whole-document copy written by earlier versions of the app. */
  previous(): Promise<unknown>;
  retirePrevious(): Promise<void>;
  /** Returns the new revision, or null without writing if someone else committed after `revision`. */
  commit(changes: Changes, revision: number): Promise<number | null>;
  fetch(refs: RowRefs): Promise<StoredPart>;
  /** Up to `limit` messages before the cursor, oldest first. */
  page(conversationId: string, before: MessageCursor | null, limit: number): Promise<SocialMessage[]>;
  /** Deletes the account and writes this in its place, whatever there was. */
  replace(changes: Changes): Promise<void>;
  announce?(note: ChangeNote): void;
  listen?(heard: (note: ChangeNote) => void): void;
  close(): Promise<void>;
}

const VALIDATED_ROWS = 10000;
/** The validator limits every list, and a long history can go past that. */
function checked(value: unknown, ownerId: string): LocalSocialState {
  const lists = typeof value === 'object' && value !== null
    ? Object.entries(value).filter((item): item is [string, unknown[]] =>
        (item[0] === 'messages' || isCollection(item[0])) && Array.isArray(item[1]) && item[1].length > VALIDATED_ROWS)
    : [];
  const longest = Math.max(1, ...lists.map(([, rows]) => rows.length));
  for (let from = 0; from < longest; from += VALIDATED_ROWS) {
    const part = lists.length
      ? { ...(value as object), ...Object.fromEntries(lists.map(([key, rows]) => [key, rows.slice(from, from + VALIDATED_ROWS)])) }
      : value;
    if (!isSocialState(part, ownerId)) throw new Error('Stored data requires recovery. It was not overwritten.');
  }
  return value as LocalSocialState;
}

const blank = { messages: [] as SocialMessage[] } as unknown as LocalSocialState;

export function createRowStore(
  ownerId: string,
  seed: LocalSocialState,
  driver: RowDriver,
  changedElsewhere: (state: LocalSocialState) => void = () => {},
): SocialLocalStore {
  let memory: LocalSocialState | null = null;
  let revision = 0;
  let positions: Positions = new Map();
  const held = new Set<string>();
  let queue: Promise<unknown> = Promise.resolve();
  function enqueue<T>(job: () => Promise<T>): Promise<T> {
    const run = queue.then(job);
    queue = run.catch(() => {});
    return run;
  }

  function recent(messages: SocialMessage[]): SocialMessage[] {
    const counts = new Map<string, number>();
    for (const message of messages) counts.set(message.channelId, (counts.get(message.channelId) ?? 0) + 1);
    const surplus = new Map<string, number>();
    for (const [id, count] of counts) if (count > MESSAGE_WINDOW && !held.has(id)) surplus.set(id, count - MESSAGE_WINDOW);
    if (!surplus.size) return messages;
    return messages.filter((message) => {
      const left = surplus.get(message.channelId);
      if (!left) return true;
      surplus.set(message.channelId, left - 1);
      return false;
    });
  }
  /** Reuses the list in memory when trimming leaves the same messages. */
  function trimmed(state: LocalSocialState): LocalSocialState {
    const kept = recent(state.messages);
    if (kept === state.messages) return state;
    const current = memory?.messages;
    const same = current?.length === kept.length && kept.every((message, index) => message === current[index]);
    return { ...state, messages: same ? current : kept };
  }

  function assemble(stored: StoredPart) {
    const { spaces, channels, entries, drafts, outbox, reports } = emptySocialState(ownerId);
    const state: Record<string, unknown> = { spaces, channels, entries, drafts, outbox, reports, ...stored.values };
    const order: Positions = new Map();
    const rows = new Map<Collection, object[]>();
    for (const row of stored.rows) {
      if (!rows.has(row.collection)) {
        rows.set(row.collection, []);
        order.set(row.collection, new Map());
      }
      rows.get(row.collection)!.push(row.data);
      order.get(row.collection)!.set(row.id, row.position);
    }
    for (const [collection, list] of rows) state[collection] = list;
    state.messages = orderMessages(stored.messages);
    return { state: checked(state, ownerId), positions: order };
  }

  function adopt(stored: StoredState) {
    const loaded = assemble(stored);
    let next = loaded.state;
    if (memory) {
      if ((next.cacheGeneration ?? null) !== (memory.cacheGeneration ?? null))
        throw new Error('La copia de esta cuenta se ha limpiado. Vuelve a entrar.');
      const first = new Map<string, SocialMessage>();
      for (const message of next.messages) if (!first.has(message.channelId)) first.set(message.channelId, message);
      const further = memory.messages.filter((message) => {
        const oldest = first.get(message.channelId);
        return held.has(message.channelId) && !!oldest && orderMessages([message, oldest])[0] === message && message.id !== oldest.id;
      });
      if (further.length) next = { ...next, messages: orderMessages([...further, ...next.messages]) };
      next = planChanges(memory, next, positions)?.state ?? memory;
    }
    memory = next;
    positions = loaded.positions;
    revision = stored.revision;
    return next;
  }

  async function apply(
    transform: (current: LocalSocialState) => SocialState,
    include?: { messages: string[] },
  ): Promise<LocalSocialState> {
    for (;;) {
      const current: LocalSocialState = memory!;
      let before = current;
      if (include?.messages.length) {
        const present = new Set(current.messages.map((message) => message.id));
        const missing = include.messages.filter((id) => !present.has(id));
        const recalled = missing.length ? (await driver.fetch({ values: [], rows: [], messages: missing })).messages : [];
        if (recalled.length) before = { ...current, messages: orderMessages([...recalled, ...current.messages]) };
      }
      const wanted: LocalSocialState = transform(before);
      if (wanted === before) return current;
      const plan = planChanges(before, { ...wanted, cacheGeneration: current.cacheGeneration }, positions);
      if (!plan) return current;
      const state = plan.state.messages === current.messages ? plan.state : trimmed(plan.state);
      const committed = await driver.commit(plan.changes, revision);
      if (committed === null) {
        // Another tab wrote first: start again from what it left.
        const stored = await driver.load(MESSAGE_WINDOW);
        if (!stored) throw new Error('La copia de esta cuenta se ha limpiado. Vuelve a entrar.');
        adopt(stored);
        continue;
      }
      memory = state;
      positions = plan.positions;
      revision = committed;
      driver.announce?.({
        revision,
        refs: {
          values: plan.changes.values.map(([key]) => key),
          rows: [...plan.changes.rows, ...plan.changes.removed].map(({ collection, id }) => ({ collection, id })),
          messages: [...plan.changes.messages.map((message) => message.id), ...plan.changes.removedMessages],
        },
        wide: plan.changes.withdrawnConversations.length > 0 || plan.changes.withdrawnAuthors.length > 0,
      });
      return state;
    }
  }

  /** New sample content reaches demonstrations that already exist. */
  async function completeDemo() {
    const present = new Set(memory!.messages.map((message) => message.id));
    const absent = seed.messages.filter((message) => !present.has(message.id));
    await apply((current) => {
      const next: Record<string, unknown> = { ...current };
      for (const [key, value] of Object.entries(seed)) {
        if (next[key] === undefined) next[key] = value;
        else if (isCollection(key)) {
          const keyOf = keyFor(key), rows = next[key] as object[];
          const known = new Set(rows.map(keyOf));
          const added = (value as object[]).filter((row) => !known.has(keyOf(row)));
          if (added.length) next[key] = [...rows, ...added];
        }
      }
      const known = new Set(current.messages.map((message) => message.id));
      const added = absent.filter((message) => !known.has(message.id));
      if (added.length) next.messages = [...current.messages, ...added];
      return next as unknown as LocalSocialState;
    }, { messages: absent.map((message) => message.id) });
  }

  async function ready(): Promise<LocalSocialState> {
    if (memory) return memory;
    while (!memory) {
      const stored = await driver.load(MESSAGE_WINDOW);
      if (stored) {
        adopt(stored);
        break;
      }
      const previous = await driver.previous();
      const initial = previous === undefined ? seed : { lastRead: seed.lastRead, ...checked(previous, ownerId) };
      const plan = planChanges(blank, initial, new Map())!;
      const committed = await driver.commit(plan.changes, 0);
      if (committed === null) continue;
      memory = trimmed(plan.state);
      positions = plan.positions;
      revision = committed;
    }
    // The old copy only goes once the new one is confirmed. If this fails, the next opening repeats it.
    await driver.retirePrevious().catch(() => {});
    if (ownerId === 'demo-v1') await completeDemo();
    return memory!;
  }

  async function absorb(note: ChangeNote) {
    if (!memory || note.revision <= revision) return;
    const current = memory;
    if (note.wide || note.revision !== revision + 1) {
      const stored = await driver.load(MESSAGE_WINDOW);
      if (stored) adopt(stored);
    } else {
      const part = await driver.fetch(note.refs);
      const next: Record<string, unknown> = { ...current };
      for (const key of note.refs.values) next[key] = part.values[key];
      const order: Positions = new Map(positions);
      for (const collection of new Set(note.refs.rows.map((ref) => ref.collection))) {
        const keyOf = keyFor(collection);
        const rows = new Map(((next[collection] ?? []) as object[]).map((row) => [keyOf(row), row]));
        const places = new Map(order.get(collection));
        for (const ref of note.refs.rows) {
          if (ref.collection !== collection) continue;
          rows.delete(ref.id);
          places.delete(ref.id);
        }
        for (const row of part.rows) {
          if (row.collection !== collection) continue;
          rows.set(row.id, row.data);
          places.set(row.id, row.position);
        }
        next[collection] = [...rows].sort(([a], [b]) => places.get(a)! - places.get(b)!).map(([, row]) => row);
        order.set(collection, places);
      }
      if (note.refs.messages.length) {
        const touched = new Set(note.refs.messages);
        next.messages = orderMessages([...current.messages.filter((message) => !touched.has(message.id)), ...part.messages]);
      }
      const valid = checked(next, ownerId);
      if ((valid.cacheGeneration ?? null) !== (current.cacheGeneration ?? null)) return;
      memory = trimmed(planChanges(current, valid, positions)?.state ?? current);
      positions = order;
      revision = note.revision;
    }
    if (memory !== current) changedElsewhere(memory);
  }
  // A failed reading leaves the revision behind, and the next change loads everything again.
  driver.listen?.((note) => void enqueue(() => absorb(note)).catch(() => {}));

  return {
    read: () => enqueue(ready),
    update: (transform, include) =>
      enqueue(async () => {
        await ready();
        return apply(transform, include);
      }),
    hold: (conversationId) =>
      enqueue(async () => {
        held.add(conversationId);
      }),
    older: (conversationId, limit) =>
      enqueue(async () => {
        const state = await ready();
        const first = state.messages.find((message) => message.channelId === conversationId);
        const rows = await driver.page(conversationId, first ?? null, limit + 1);
        const hasOlder = rows.length > limit;
        const page = hasOlder ? rows.slice(rows.length - limit) : rows;
        if (!page.length || !held.has(conversationId)) return { state, added: 0, hasOlder };
        memory = { ...state, messages: orderMessages([...page, ...state.messages]) };
        return { state: memory, added: page.length, hasOlder };
      }),
    release: (conversationId) =>
      enqueue(async () => {
        held.delete(conversationId);
        const state = await ready();
        memory = trimmed(state);
        return memory;
      }),
    erase: (generation) =>
      enqueue(async () => {
        const { changes } = planChanges(blank, { ...seed, cacheGeneration: generation }, new Map())!;
        await driver.replace(changes);
        memory = null;
      }),
    close: () => {
      void enqueue(() => driver.close()).catch(() => {});
    },
  };
}
