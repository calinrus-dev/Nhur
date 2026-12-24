# Offline-first contract

Previously loaded content and drafts stay useful without connectivity. Auth, discovery not yet cached, initial web loading and new remote content still need a connection. The web app is not yet a service-worker/PWA offline installation.

## Implemented reads

1. Restore session and mount a provider keyed by account, or the explicit local demo.
2. Open that account's SQLite/IndexedDB store and validate the schema/owner.
3. Render local state, distinguishing loading, empty and error.
4. Pull a bounded authorized snapshot in the background.
5. Validate and map only server-owned fields in one local transaction, retaining drafts/preferences/outbox.
6. Replace cached visibility with server authority and reapply valid pending local operations.

Private data from another account is never seeded into the current scope. Storage corruption is reported without replacing the cache with examples. Existing glow.db data remains untouched and unclaimed.

## Implemented writes

Allocate stable content and operation UUIDs. Validate content/context, then save entity and outbox together. UI updates only after commit and labels it pending until server confirmation. The server authorizes the operation and commits a receipt with its effect. Duplicate ID and identical payload have one effect; a different payload under the same ID is rejected.

The worker persists attempts and nextAttemptAt with bounded exponential backoff and jitter. An authenticated foreground session resumes work on reconnection and polls every 30 seconds while online. Transient failures keep the operation pending until delivery, including after extended outages. A pending dependency in backoff holds later sends. Terminal permission/validation failures remain listed for recovery and are skipped by subsequent runs; subsequent dependent writes must still pass server authorization.

After five failed attempts an operation needs review. Activity offers manual retry. A rejected Entry can be copied to a fresh draft while preserving the original attempted operation. No automatic content deletion is performed.

## Platform persistence

Native: account-named SQLite files, WAL and a schema-version transaction; unknown future versions fail closed. Web: IndexedDB read/write transactions serialize account record changes across tabs. Server receipts tolerate duplicate workers across tabs, but there is no cross-device edit conflict resolver.

Drafts, bookmarks, likes and theme preferences stay on this device. They are not represented as synchronized social counters. Demo actions never enter the remote outbox.

Native sessions use SecureStore; browser sessions use origin storage. Closing a session isolates its content cache rather than deleting authored/queued work. Other local device processes are outside this isolation boundary.

## Remaining work

- Attachment upload lifecycles, object storage policies and interrupted upload recovery.
- Entry editing, server revisions and conflicting edits from different devices.
- Tombstones for content deletion and moderation actions.
- Historical pagination and cache retention.
- A device-tested migration from a released schema version to its successor.
- Authentication/refresh and two-device delivery tests against hosted Supabase.
- OS background synchronization and cold-start web offline delivery.

Profile updates currently use last accepted operation. Membership and visibility are authoritative on the server; a previously cached private item may remain readable while offline until refresh applies revocation. Do not promise immediate remote erasure of offline devices.

## Evidence

Jest tests cover atomic failure behavior at the repository boundary, preserved outbox IDs/backoff ordering, late account completions, session storage migration and malformed state. PostgreSQL tests cover idempotency, membership, private reads, author/channel validation, rollback and revocation. Browser checks cover IndexedDB-backed chat and draft persistence after reload.

These checks do not certify native process-kill recovery, actual OS storage faults, hosted PostgREST/JWT/Auth, cross-device convergence or the pending features above. [Current status](../PROGRESS.md).
