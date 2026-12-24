import { CacheFailure } from '@nhur/core';
import { messageTime, sameValue, type SocialMessage } from '@nhur/domain';
import type { LocalSocialState } from './local-state';
import { createRowStore, type ChangeNote, type RowDriver, type SocialLocalStore } from './row-store';
import type { Changes, StoredRow } from './rows';

export type { SocialLocalStore } from './row-store';

const REVISION = '#revision';
interface MessageRecord {
  owner: string;
  id: string;
  conversation: string;
  createdAt: number;
  author: string;
  data: SocialMessage;
}
type Table = 'accounts' | 'values' | 'rows' | 'messages';
/** Sorts after any text or number that can follow in a compound key. */
const END: IDBValidKey = [];

const result = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('nhur-social', 2);
    let abandoned = false;
    request.onupgradeneeded = () => {
      const db = request.result;
      // Version 1 kept whole accounts here. Each one moves the first time it opens.
      if (!db.objectStoreNames.contains('accounts')) db.createObjectStore('accounts');
      db.createObjectStore('values');
      db.createObjectStore('rows');
      const messages = db.createObjectStore('messages', { keyPath: ['owner', 'id'] });
      messages.createIndex('timeline', ['owner', 'conversation', 'createdAt', 'id']);
      messages.createIndex('author', ['owner', 'author']);
    };
    request.onsuccess = () => {
      const db = request.result;
      if (abandoned) return db.close();
      // Lets a later version of the app upgrade from another tab.
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
    request.onblocked = () => {
      abandoned = true;
      reject(new CacheFailure('Cierra las otras pestañas de Nhur para actualizar tus datos.'));
    };
  });
}

function indexedDbDriver(owner: string): RowDriver {
  const opening = openDatabase();
  opening.catch(() => {});
  const channel = new BroadcastChannel('nhur-social:' + owner);

  async function transact<T>(
    mode: IDBTransactionMode,
    tables: Table[],
    task: (tx: IDBTransaction) => Promise<T>,
  ): Promise<T> {
    const tx = (await opening).transaction(tables, mode);
    let failure: unknown;
    const settled = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(failure ?? tx.error);
    });
    const [value] = await Promise.all([
      task(tx).catch((error: unknown) => {
        failure = error;
        try {
          tx.abort();
        } catch {
          // It had already aborted because of this same failure.
        }
        throw error;
      }),
      settled,
    ]);
    return value;
  }
  const all = () => IDBKeyRange.bound([owner], [owner, END]);
  const timeline = (tx: IDBTransaction) => tx.objectStore('messages').index('timeline');
  const deleteMatches = async (index: IDBIndex, range: IDBKeyRange) => {
    const store = index.objectStore;
    for (const key of await result(index.getAllKeys(range))) store.delete(key);
  };
  /** The newest `limit` messages of a range, oldest first. */
  async function newest(tx: IDBTransaction, lower: IDBValidKey[], upper: IDBValidKey[], limit: number) {
    const index = timeline(tx), range = IDBKeyRange.bound(lower, upper, true, true);
    let start: IDBValidKey | undefined;
    if ((await result(index.count(range))) > limit) {
      const request = index.openKeyCursor(range, 'prev');
      let cursor = await result(request);
      if (cursor && limit > 1) {
        cursor.advance(limit - 1);
        cursor = await result(request);
      }
      start = cursor?.key;
    }
    const records: MessageRecord[] = await result(index.getAll(start ? IDBKeyRange.bound(start, upper, false, true) : range));
    return records.map((record) => record.data);
  }

  async function write(tx: IDBTransaction, changes: Changes) {
    const values = tx.objectStore('values'), rows = tx.objectStore('rows'), messages = tx.objectStore('messages');
    for (const id of changes.withdrawnConversations)
      await deleteMatches(messages.index('timeline'), IDBKeyRange.bound([owner, id], [owner, id, END]));
    for (const id of changes.withdrawnAuthors) await deleteMatches(messages.index('author'), IDBKeyRange.only([owner, id]));
    for (const id of changes.removedMessages) messages.delete([owner, id]);
    for (const row of changes.removed) rows.delete([owner, row.collection, row.id]);
    for (const [key, value] of changes.values) {
      if (value === undefined) values.delete([owner, key]);
      else values.put(value, [owner, key]);
    }
    for (const row of changes.rows) rows.put(row, [owner, row.collection, row.id]);
    // The server repeats messages that are on disk but not in memory: those are left as they are.
    const stored: (MessageRecord | undefined)[] = await Promise.all(
      changes.messages.map((message) => result(messages.get([owner, message.id]))),
    );
    changes.messages.forEach((message, index) => {
      if (sameValue(stored[index]?.data, message)) return;
      const record: MessageRecord = {
        owner, id: message.id, conversation: message.channelId,
        createdAt: messageTime(message.createdAt), author: message.authorId, data: message,
      };
      messages.put(record);
    });
  }
  const tables: Table[] = ['values', 'rows', 'messages'];

  return {
    load: (perConversation) =>
      transact('readonly', tables, async (tx) => {
        const revision: number | undefined = await result(tx.objectStore('values').get([owner, REVISION]));
        if (revision === undefined) return null;
        const values: Record<string, unknown> = {};
        const [keys, contents] = await Promise.all([
          result(tx.objectStore('values').getAllKeys(all())), result(tx.objectStore('values').getAll(all())),
        ]);
        keys.forEach((key, index) => {
          const name = (key as string[])[1];
          if (name !== REVISION) values[name] = contents[index];
        });
        const rows: StoredRow[] = await result(tx.objectStore('rows').getAll(all()));
        rows.sort((a, b) => a.position - b.position);
        const messages: SocialMessage[] = [];
        let range = all();
        for (;;) {
          const last = await result(timeline(tx).openKeyCursor(range, 'prev'));
          if (!last) break;
          const conversation = (last.key as string[])[1];
          for (const message of await newest(tx, [owner, conversation], [owner, conversation, END], perConversation))
            messages.push(message);
          range = IDBKeyRange.bound([owner], [owner, conversation]);
        }
        return { revision, values, rows, messages };
      }),
    previous: () => transact('readonly', ['accounts'], (tx) => result(tx.objectStore('accounts').get(owner))),
    retirePrevious: () =>
      transact('readwrite', ['accounts'], async (tx) => {
        tx.objectStore('accounts').delete(owner);
      }),
    commit: (changes, revision) =>
      transact('readwrite', tables, async (tx) => {
        const values = tx.objectStore('values');
        const current: number | undefined = await result(values.get([owner, REVISION]));
        if ((current ?? 0) !== revision) return null;
        values.put(revision + 1, [owner, REVISION]);
        await write(tx, changes);
        return revision + 1;
      }),
    fetch: (refs) =>
      transact('readonly', tables, async (tx) => {
        const values = await Promise.all(refs.values.map((key) => result(tx.objectStore('values').get([owner, key]))));
        const rows: (StoredRow | undefined)[] = await Promise.all(
          refs.rows.map((ref) => result(tx.objectStore('rows').get([owner, ref.collection, ref.id]))));
        const messages: (MessageRecord | undefined)[] = await Promise.all(
          refs.messages.map((id) => result(tx.objectStore('messages').get([owner, id]))));
        return {
          values: Object.fromEntries(refs.values.map((key, index) => [key, values[index]])),
          rows: rows.filter((row) => row !== undefined),
          messages: messages.flatMap((record) => (record ? [record.data] : [])),
        };
      }),
    page: (conversationId, before, limit) =>
      transact('readonly', ['messages'], (tx) =>
        newest(
          tx,
          [owner, conversationId],
          before ? [owner, conversationId, messageTime(before.createdAt), before.id] : [owner, conversationId, END],
          limit,
        )),
    replace: (changes) =>
      transact('readwrite', ['accounts', ...tables], async (tx) => {
        const values = tx.objectStore('values');
        const current: number | undefined = await result(values.get([owner, REVISION]));
        tx.objectStore('accounts').delete(owner);
        values.delete(all());
        tx.objectStore('rows').delete(all());
        tx.objectStore('messages').delete(all());
        await write(tx, changes);
        values.put((current ?? 0) + 1, [owner, REVISION]);
      }),
    announce: (note) => channel.postMessage(note),
    listen: (heard) => {
      channel.onmessage = (event: MessageEvent<ChangeNote>) => heard(event.data);
    },
    close: async () => {
      channel.close();
      (await opening).close();
    },
  };
}

export function openSocialStore(
  ownerId: string,
  seed: LocalSocialState,
  changedElsewhere?: (state: LocalSocialState) => void,
): SocialLocalStore {
  return createRowStore(ownerId, seed, indexedDbDriver(ownerId), changedElsewhere);
}
