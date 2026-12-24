import { openDatabaseAsync, type SQLiteDatabase } from 'expo-sqlite';
import { messageTime, type SocialMessage } from '@nhur/domain';
import type { LocalSocialState } from './local-state';
import { createRowStore, type RowDriver, type SocialLocalStore } from './row-store';
import type { Changes, Collection, StoredRow } from './rows';

export type { SocialLocalStore } from './row-store';

const SCHEMA_VERSION = 2;
const SCHEMA = `
CREATE TABLE IF NOT EXISTS social_values (key TEXT PRIMARY KEY, data TEXT NOT NULL) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS social_rows (
  collection TEXT NOT NULL, id TEXT NOT NULL, position REAL NOT NULL, data TEXT NOT NULL, PRIMARY KEY (collection, id)
);
CREATE TABLE IF NOT EXISTS social_messages (
  id TEXT PRIMARY KEY, conversation TEXT NOT NULL, created_at INTEGER NOT NULL, author TEXT NOT NULL, data TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS social_messages_timeline ON social_messages (conversation, created_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS social_messages_author ON social_messages (author);
`;
const REVISION = '#revision';

async function transaction(db: SQLiteDatabase, task: () => Promise<void>) {
  await db.execAsync('BEGIN IMMEDIATE');
  try {
    await task();
    await db.execAsync('COMMIT');
  } catch (error) {
    // SQLite may have rolled back by itself; the original failure is the one that matters.
    await db.execAsync('ROLLBACK').catch(() => {});
    throw error;
  }
}

/** Each kind of change crosses to the native side once, whatever its number of rows. */
async function write(db: SQLiteDatabase, changes: Changes) {
  const run = async (sql: string, list: unknown[]) => {
    if (list.length) await db.runAsync(sql, JSON.stringify(list));
  };
  await run('DELETE FROM social_messages WHERE conversation IN (SELECT value FROM json_each(?))', changes.withdrawnConversations);
  await run('DELETE FROM social_messages WHERE author IN (SELECT value FROM json_each(?))', changes.withdrawnAuthors);
  await run('DELETE FROM social_messages WHERE id IN (SELECT value FROM json_each(?))', changes.removedMessages);
  await run(
    `DELETE FROM social_rows WHERE (collection, id) IN
      (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?))`,
    changes.removed.map((row) => [row.collection, row.id]),
  );
  await run(
    'DELETE FROM social_values WHERE key IN (SELECT value FROM json_each(?))',
    changes.values.filter(([, value]) => value === undefined).map(([key]) => key),
  );
  await run(
    `INSERT INTO social_values (key, data)
      SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?) WHERE true
      ON CONFLICT (key) DO UPDATE SET data = excluded.data`,
    changes.values.filter(([, value]) => value !== undefined).map(([key, value]) => [key, JSON.stringify(value)]),
  );
  await run(
    `INSERT INTO social_rows (collection, id, position, data)
      SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'), json_extract(value, '$[3]')
      FROM json_each(?) WHERE true
      ON CONFLICT (collection, id) DO UPDATE SET position = excluded.position, data = excluded.data`,
    changes.rows.map((row) => [row.collection, row.id, row.position, JSON.stringify(row.data)]),
  );
  // The server repeats messages that are on disk but not in memory: those are left as they are.
  await run(
    `INSERT INTO social_messages (id, conversation, created_at, author, data)
      SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]'), json_extract(value, '$[2]'),
        json_extract(value, '$[3]'), json_extract(value, '$[4]')
      FROM json_each(?) WHERE true
      ON CONFLICT (id) DO UPDATE SET conversation = excluded.conversation, created_at = excluded.created_at,
        author = excluded.author, data = excluded.data WHERE data <> excluded.data`,
    changes.messages.map((message) => [
      message.id, message.channelId, messageTime(message.createdAt), message.authorId, JSON.stringify(message),
    ]),
  );
}

const parseMessages = (rows: { data: string }[]): SocialMessage[] =>
  JSON.parse('[' + rows.map((row) => row.data).join(',') + ']');
interface RowRecord { collection: Collection; id: string; position: number; data: string }
const parseRows = (rows: RowRecord[]): StoredRow[] => rows.map((row) => ({ ...row, data: JSON.parse(row.data) }));
const parseValues = (rows: { key: string; data: string }[]): Record<string, unknown> =>
  Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.data)]));

function sqliteDriver(name: string): RowDriver {
  const opening = (async () => {
    const db = await openDatabaseAsync(name, { useNewConnection: true });
    const version = (await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))?.user_version ?? 0;
    if (version > SCHEMA_VERSION) {
      await db.closeAsync();
      throw new Error('A newer app version is required. Data was not modified.');
    }
    await db.execAsync('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;' + SCHEMA);
    return db;
  })();
  opening.catch(() => {});
  const hasPrevious = async (db: SQLiteDatabase) =>
    !!(await db.getFirstAsync("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'social_state'"));
  return {
    load: async (perConversation) => {
      const db = await opening;
      const { [REVISION]: revision, ...values } = parseValues(
        await db.getAllAsync<{ key: string; data: string }>('SELECT key, data FROM social_values'),
      );
      if (revision === undefined) return null;
      const rows = await db.getAllAsync<RowRecord>(
        'SELECT collection, id, position, data FROM social_rows ORDER BY collection, position',
      );
      const messages = await db.getAllAsync<{ data: string }>(
        `SELECT m.data FROM social_messages m JOIN (
          SELECT rowid AS source, row_number() OVER (PARTITION BY conversation ORDER BY created_at DESC, id DESC) AS age
          FROM social_messages
        ) recent ON m.rowid = recent.source WHERE recent.age <= ? ORDER BY m.created_at, m.id`,
        perConversation,
      );
      return { revision: Number(revision), values, rows: parseRows(rows), messages: parseMessages(messages) };
    },
    previous: async () => {
      const db = await opening;
      if (!(await hasPrevious(db))) return undefined;
      const row = await db.getFirstAsync<{ payload: string }>('SELECT payload FROM social_state WHERE id = 1');
      return row ? JSON.parse(row.payload) : undefined;
    },
    retirePrevious: async () => {
      await (await opening).execAsync('DROP TABLE IF EXISTS social_state');
    },
    commit: async (changes, revision) => {
      const db = await opening;
      let committed: number | null = null;
      await transaction(db, async () => {
        const { changes: moved } = revision
          ? await db.runAsync('UPDATE social_values SET data = ? WHERE key = ? AND data = ?', String(revision + 1), REVISION, String(revision))
          : await db.runAsync("INSERT INTO social_values (key, data) VALUES (?, '1') ON CONFLICT (key) DO NOTHING", REVISION);
        if (!moved) return;
        await write(db, changes);
        if (!revision) await db.execAsync('PRAGMA user_version = ' + SCHEMA_VERSION);
        committed = revision + 1;
      });
      return committed;
    },
    fetch: async (refs) => {
      const db = await opening;
      const values = refs.values.length
        ? await db.getAllAsync<{ key: string; data: string }>(
            'SELECT key, data FROM social_values WHERE key IN (SELECT value FROM json_each(?))', JSON.stringify(refs.values))
        : [];
      const rows = refs.rows.length
        ? await db.getAllAsync<RowRecord>(
            `SELECT collection, id, position, data FROM social_rows WHERE (collection, id) IN
              (SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?))`,
            JSON.stringify(refs.rows.map((ref) => [ref.collection, ref.id])))
        : [];
      const messages = refs.messages.length
        ? await db.getAllAsync<{ data: string }>(
            'SELECT data FROM social_messages WHERE id IN (SELECT value FROM json_each(?))', JSON.stringify(refs.messages))
        : [];
      return { values: parseValues(values), rows: parseRows(rows), messages: parseMessages(messages) };
    },
    page: async (conversationId, before, limit) => {
      const db = await opening;
      const rows = before
        ? await db.getAllAsync<{ data: string }>(
            `SELECT data FROM social_messages WHERE conversation = ? AND (created_at, id) < (?, ?)
              ORDER BY created_at DESC, id DESC LIMIT ?`,
            conversationId, messageTime(before.createdAt), before.id, limit)
        : await db.getAllAsync<{ data: string }>(
            'SELECT data FROM social_messages WHERE conversation = ? ORDER BY created_at DESC, id DESC LIMIT ?',
            conversationId, limit);
      return parseMessages(rows.reverse());
    },
    replace: async (changes) => {
      const db = await opening;
      await db.execAsync('PRAGMA secure_delete=ON;');
      const row = await db.getFirstAsync<{ data: string }>('SELECT data FROM social_values WHERE key = ?', REVISION);
      await transaction(db, async () => {
        await db.execAsync(
          'DROP TABLE IF EXISTS social_state; DELETE FROM social_values; DELETE FROM social_rows; DELETE FROM social_messages;',
        );
        await write(db, changes);
        await db.runAsync('INSERT INTO social_values (key, data) VALUES (?, ?)', REVISION, String(Number(row?.data ?? 0) + 1));
        await db.execAsync('PRAGMA user_version = ' + SCHEMA_VERSION);
      });
      await db.execAsync('PRAGMA wal_checkpoint(TRUNCATE);');
    },
    close: async () => {
      await (await opening).closeAsync();
    },
  };
}

export function openSocialStore(
  ownerId: string,
  seed: LocalSocialState,
  changedElsewhere?: (state: LocalSocialState) => void,
): SocialLocalStore {
  if (!/^[a-zA-Z0-9-]+$/.test(ownerId)) throw new Error('Invalid account scope');
  return createRowStore(ownerId, seed, sqliteDriver('nhur-' + ownerId + '.db'), changedElsewhere);
}
