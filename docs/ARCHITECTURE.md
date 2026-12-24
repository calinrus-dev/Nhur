# Architecture

Nhur is an Expo SDK 57 application for Android, iOS and responsive web, in an npm-workspaces monorepo. Shared packages use strict TypeScript. [Versioned Expo docs](https://docs.expo.dev/versions/v57.0.0/).

## Boundaries

- apps/expo/src/app: routes and composition; SessionProvider wraps the account-scoped SocialProvider.
- features/social: presentation consumes the SocialContext interface and pure domain operations.
- data/social: platform stores, repository, account lifecycle and Supabase RPC adapter.
- data/push: the notices of the phone and the registration of this device. The web has an empty one. [How they work](PUSH.md).
- auth: session boundary, PKCE, OAuth/recovery and platform token storage.
- packages/domain: entities plus the pure social model, validation and mutation functions.
- packages/core: Result/Failure; no infrastructure or UI dependencies.
- packages/blocks: bounded serialization/validation and plain-text conversion. The native renderer remains in the app.
- packages/ui: tokens, visual mode and partial contextual theme inheritance.

Shared packages never import apps or the app-only @/ alias. Domain imports only domain/core. Route files remain thin exports. IDs use expo-crypto UUIDs; no timestamp/random fallback.

## Current social data path

UI → SocialContext → SocialRepository → transactional platform store → observers.

A mutation validates domain rules and writes optimistic content plus an outbox item in the same transaction. A single worker per mounted scope drains pending operations in order; terminal failures remain recoverable and do not monopolize unrelated work. A pending backoff pauses later sends. Successful delivery removes only the acknowledged item.

The RPC adapter obtains and verifies the current account, then binds that request to its captured Authorization header. Stopping a scope suppresses late completion updates; a new user receives a new keyed provider/store. Every remote snapshot is validated, explicitly mapped to server-owned fields and merged with pending local operations. Remote JSON cannot overwrite ownerId, drafts, settings or outbox.

Each entity is one row (`rows.ts`, `row-store.ts`). A change is compared with the state in memory and only the rows that differ are written, in one transaction. Memory holds the latest 200 messages of each conversation; `useMessageHistory` reads further back from disk and then from `nhur_channel_history`. When the latest page does not reach the stored messages, the gap is recorded and filled on reading. Read marks (`lastRead`) belong to the device and feed the unread count.

Native uses nhur-<account>.db, WAL and a schema version check. A newer schema refuses to open without overwriting it. Web uses the nhur-social IndexedDB database, version 2, with account-keyed rows; tabs announce their changes to each other. An older tab that blocks the upgrade produces a message asking to close it. Accounts stored as one document move to rows on first opening. Neither mode treats a storage failure as a successful save. demo-v1 has a separate fixture seed and no remote adapter.

## Backend

The migrations under `supabase/migrations` create a private schema with default-deny RLS and authenticated RPCs for synchronization, moderation and account lifecycle. Writes and idempotency receipts are atomic. Author identity, membership and channel/space pairing are checked server-side; public/private visibility and blocking also apply to pulls. [Backend details and limits](BACKEND.md).

The snapshot is bounded to 200 Entries, 500 Channel messages and 500 direct messages. Older messages are paged by cursor; older Entries are not paged yet. Revisions and conflict-aware profile editing are not implemented: the server currently accepts the last profile operation. Do not advertise concurrent editing or an offline revocation guarantee before refresh.

## Session

The UI calls Result-based services. Missing configuration prevents credential transmission to a placeholder. PKCE callbacks exchange codes, password recovery updates only an authenticated session, and social providers are opt-in through configuration.

Native token storage writes encrypted chunks, atomically advances a manifest and then removes old/plaintext storage. Failed migration preserves prior data. A tombstone prevents old plaintext credentials from returning after logout. Web uses origin-scoped browser storage. Content caches are account-isolated, not end-to-end encrypted.

## Live updates and refresh

`RealtimeBridge` (data/realtime) lives inside the provider and does nothing unless `EXPO_PUBLIC_ENABLE_REALTIME=true` and there is an account. `LiveFeed` turns events into `applyRemote` changes, which are validated and skip the outbox; pending local operations are applied again on top. After a reconnection the client asks for the copy or the conversation again.

TanStack Query and observability remain adapters. Connected accounts refresh on return to the foreground and reconnection, then every 30 seconds in a visible chat and every two minutes on other visible routes. A single scheduler coalesces refresh requests and wakes the outbox at its retry deadline. Demonstration mode uses local reads. Background OS work, voice and paid entitlements remain future work.

For behavioral guarantees and remaining acceptance work, see [Offline first](OFFLINE_FIRST_STRATEGY.md) and [Roadmap](ROADMAP.md).

## Interface and local media

Screens are built with the kit in `apps/expo/src/ui`, described in the [design system](DESIGN_SYSTEM.md); routes remain thin composition. The structured Entry editor serializes its supported blocks into the existing text body, so historical Entries and drafts remain readable.

Local attachments use validated message metadata in the existing body field. The domain parser accepts bounded, known kinds and UUID references, never arbitrary file paths. Binary data lives in a separate owner-scoped IndexedDB object store on web and a document directory on native; object URLs are released on unmount. With an account the file is also uploaded to the private `media` bucket under the same identifier, and `remote-media.ts` signs and renews the links that show it. The local copy is shown first. Photos inside an Entry body (`localMediaId`) still stay on the device. Orphan-media retention/cleanup is pending.

Audio recording is requested only through the recording control. It is bounded to two minutes with no background playback/recording configured. The packaged preview is a generated three-tone WAV for UI verification. There is no voice-room transport.

Browser connectivity uses `navigator.onLine` and online/offline events, without root-page reachability probes. Backend reachability is determined by RPC success/failure and the existing retry worker. Native retains NetInfo. This avoids canceled HEAD probes during scope changes being presented as application errors.
