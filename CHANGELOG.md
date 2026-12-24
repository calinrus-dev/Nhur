# Changelog

## Unreleased

- New navigation with five destinations, Home, Explore, Chats, Notices and You, and the Spaces beside them. A Space fills the window with its five parts, and the menu and its Channels fold into buttons that can be pinned from 600 points. Existing links still lead to their place.
- Whoever looks after a Space finds everything in Team, with the cases that wait.
- Added a catalog of texts in Spanish and English, starting with Settings, the status and the common controls. The language is chosen in Settings, and lint rejects any new text outside the catalog.
- Glass, glow and motion are three separate switches over a solid interface, with four named combinations. The device picks one until the person does, and a Space can no longer turn on what someone turned off.
- Onest is the letter of Nhur, with Latin and Cyrillic. Spaces keep the letter they chose for their titles.
- Text goes up to 160 % in Settings, and buttons, rows, tabs and top bars grow with it instead of cutting their names.
- The phone only vibrates when something changes. It used to do it on every touch.
- A notice is marked as read by swiping it or with its button, and it can be undone.
- Privacy in Settings opens again. It was left blank because its options looked new every time they were read.

## 2026-12-24 — Daily life, care and open source

- Gave each thing one home: Global is the square, a Space is a house with Channels, and Chats is private. Create offers only what can live where the person is.
- Added birth dates, +16 and +18 marks and content warnings across the app. Adult content stays closed until an age can really be checked.
- Added graduated measures with appeals, accepted rules, filters, votes, ownership transfer, succession and closing of a Space.
- Added copies of an account, a Space, a Channel or a chat that open in any browser, and a way to bring them back. A Channel can become a Space or move to another one.
- Added packs, templates and saved blocks to reuse and share with a code.
- Private groups, content ratings, report categories and role crests work on a connected account.
- The server keeps the rules of a Space with their versions, measures with an appeal, filters, votes, heirs and closing dates. An account cannot go while one of its Spaces has neither.
- The copy of a connected account asks the server for everything it wrote, instead of saving what the device has.
- Opening a chat by its link marks it as read.
- Reviewed the rules of the server before publishing them and closed what the review found: how texts are read, limits of the first operations, room for files, decisions of the team, votes, closed Channels and walls. Existing instances need `202612240008_hardening.sql`.
- Added notices for when the app is closed: directs, mentions, answers, invitations and measures, grouped by conversation. They follow what is silenced, blocks, covered content and the night of a minor, and stay hidden until an installation has its own keys. Existing instances need `202612240020_push.sql`.
- Glow and Glow Up light the bubbles and Entries of their author, not only the profile.
- Profiles open on what their owner pinned instead of the last part someone looked at.
- Sheets of the editor no longer close the page behind them, and text keeps its contrast on any paper.
- On Android each message shows its time once, the camera and the galleries no longer leave an empty panel behind, and rows that scroll sideways fade over any surface.
- With large system letters covers grow instead of sliding under the bar, and the names of the attachment buttons stay whole.
- Opening the profile on Android no longer closes the app: glass inside the content of a screen stopped blurring the screen it is part of.
- Licensed the code under AGPL-3.0, with a contributor agreement, a philosophy, a self-hosting guide and the third-party licences inside the app.

## 2026-12-23 — Glow rebuild

- Added a theme engine that cascades from Global to Space and Channel, a glass and light component kit, ten animated backdrops and a live gallery at `/lab`.
- Rebuilt every main screen: Global, Spaces with a design studio and creation wizard, Channels, roles and moderation, chat, profiles, Masks with character sheets, wiki, editor, library, store and settings.
- Replaced the single JSON row with one row per entity in SQLite and IndexedDB, paged message history and slice subscriptions. Existing accounts migrate on first open.
- Added server operations for Space design, roles, Channel access, Masks, comments, votes, wiki, check-ins and message actions, plus realtime delivery and private media.
- Raised the message limit to 4,000 characters for written roleplay.
- Messages carry the collection bubble that their author was wearing.
- Typing shows in a new direct conversation from its first message instead of up to a minute later.
- A message removed by the team says so, without naming who did it.
- Everyone who may hide Entries reviews the reported ones of their Space, not only its owner. Codes are issued by whoever may invite.
- Added a workflow that builds an installable Android APK without EAS.

## 2026-11-18 — Discovery and private participation

- Redesigned access, Global and Space discovery with bundled covers and visible membership rules.
- Added authorized Space/Channel creation, expiring invitations, private text conversations, moderation decisions, unblocking and account erasure.
- Preserved pending writes through prolonged outages and reused permission-filtered content during search.
- Aligned Expo SDK 57 patch versions, validated public backend settings at build time and added repeatable browser QA.

## 2026-10-21 — Editorial rebuild

- Rebuilt the screen shell, authentication, discovery, Spaces/Channels, conversation, Entry reader/editor, profiles, activity and settings in graphite and warm white.
- Reduced promotional copy and page chrome; introduced contextual mobile navigation, quick creation and fixed chat/editor controls.
- Added visible Google/Facebook buttons, structured and reorderable Smart Blocks, original vector covers/stickers, local attachments, voice recording and audio playback.
- Preserved account-scoped social storage and existing RPC contracts; marked local prototypes and removed simulated live presence, voice and notification claims.
- Updated Expo SDK 57 patches, regenerated native brand assets, and documented the experience inventory and verification.


## Before 2026-10-21 — Foundations

### Added

- Fixed monorepo `@nhur/*` module resolution across Metro bundler and root TypeScript configuration.
- Adaptive bottom dock and Global feed: prevent label wrapping, protect safe areas, and introduce active space resume strip.
- Account-scoped social journey: contextual dock, feed, Entornos/Canales, persistent text chats, profiles/Masks, Entry editor, drafts, activity and settings.
- SQLite/IndexedDB transactional outbox, idempotent PostgreSQL RPCs with private tables and RLS, retry/recovery UI and backend authorization tests.
- PKCE callback, password recovery, opt-in OAuth providers and atomic SecureStore session migration.
- Pixel-valley/dragon artwork, partial theme inheritance and bounded Smart Block validation.
- npm audit transport retry without weakening its high/critical gate.

- Original Nhur artwork, editable vector mark, deterministic Android adaptive/monochrome icons, iOS icon, splash and web favicon.
- Email login/registration screen, session restoration/logout and explicit missing-configuration/error states.
- Responsive Global, searchable/filterable preview Entornos with details, and interactive Glow/Glow Up styling.
- Bundled Outfit fonts, shared visual primitives, keyboard focus and reduced-effects preference in the Glow preview.
- Auth guards, network-failure, confirmation-state and input-validation tests.

- Nhur product vision, positioning, Spanish vocabulary and initial copy.
- Glow and Glow Up subscription direction, distinct from visual modes.
- npm workspaces with reusable core, domain, Smart Blocks engine and UI packages.
- Starter Global and Entornos screens for mobile and responsive web.
- Reproducible Node toolchain, architecture lint rules and root verification scripts.
- GitHub CI quality/bundle jobs, aggregate gate, dependency updates and manual EAS builds.
- Roadmap, development guide, architecture decision and traceable Flutter references.
- Use-case validation/failure tests and an unconfigured API guard test.

### Changed

- Product identity from Glow to Nhur; package and app version aligned at 0.1.0.
- App moved to apps/expo, with one shared root lockfile.
- Expo SDK 57 dependencies aligned; old Flutter templates replaced.
- Documentation separates implemented foundations from future behavior.
- API calls fail locally if no endpoint is configured, without assuming a brand domain.
- Existing SQLite filename retained to preserve development data and pending operations.
