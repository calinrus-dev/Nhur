# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v57.0.0/ before writing code.

# Nhur — Agent Guide

Nhur is an open-source social network for communities of any kind, built with Expo SDK 57 and strict TypeScript. Roleplay is one supported use; do not make it the default in copy, examples or shared features. Read README.md, docs/PRODUCT.md, docs/EXPERIENCE_MAP.md, docs/ARCHITECTURE.md and PROGRESS.md first.

## Product language (repository-wide)

- Nhur is the product. Glow and Glow Up are its two paid subscriptions; free is the default account state.
- Spanish UI: Inicio, Explorar, Chats, Avisos, Tú, Comunidades, Canales, Entradas, Máscaras, Smart Blocks.
- English code: Global (the route and the code of Home), Spaces, Channels, Entries, ChannelMask, Block.
- Do not call Comunidades servers/groups or Entradas posts.
- The product place is Comunidad in Spanish and Community in English since docs/decisions/0006-everything-in-its-place.md. Screens and older documents that still say Entorno change as they are rebuilt. Code keeps Space.
- Do not show what does not work yet: no voice, video, bots or plan checkout, and nothing is paid to be opened.
- Glass, glow and motion (Cristal, Brillos, Movimiento) are three switches of each person, free and kept on the device: `useEffects()`. Sólida, Calma, Equilibrio and Inmersivo name four of their combinations. A Space never turns on what someone turned off. Glow and Glow Up only name the plans, and a plan only changes how someone looks.
- «Chat» never names a Channel. If whoever enters the Space reads it, it is a Channel; if only the invited do, it is a chat.
- Describe benefits directly; do not market Nhur through a literal comparison to another platform.

## Where things live

docs/EXPERIENCE_MAP.md decides it, docs/FEATURES.md lists every feature with its place, and a screen that contradicts them is wrong. Read it before adding a screen, a menu entry or a way to create something.

- Each thing has one home. It may show up elsewhere, but touching it leads there.
- Create (`features/shell/create-sheet.tsx`) offers only what can live where the person is.
- `useSignals()` holds every mark: a number means someone speaks to you, a dot that there is news.
- The five destinations (`features/shell/destinations.ts`) use `MainHeader`. The five parts of a Space are one page, `features/spaces/space-page.tsx`, inside Home for its members. `features/shell/shell.tsx` folds and pins the panels.
- Use `useRouter` from `@/hooks/use-router` and `Relocate` from `@/ui`: they go back to a destination instead of opening a second copy of it. Lint rejects the router of Expo.
- `useWide()` measures the room that is left for the screen, and `useSize()` the window. Only the navigation reads `useSize()`.
- When something confuses, remove a step before writing an explanation.

## Structure

- apps/expo: Android, iOS and responsive web; configuration and platform adapters. Screens live in src/features/<area>, routes in src/app are thin exports.
- packages/core, domain, blocks, ui: reusable packages imported as @nhur/*.
- Install from root with one lockfile. Shared packages never import apps or the app-only @/ alias.
- No installable desktop application is in scope; PC uses web.

## Engineering

- Dependencies point inward. Domain is pure TypeScript and imports only domain/core; core stays independent.
- Use Result<T, Failure> with ok()/err() for expected failures.
- Follow docs/OFFLINE_FIRST_STRATEGY.md: local reads, background refresh, transactional writes/outbox.
- Keep unfinished prototypes explicitly labeled. Never equate installed packages with integrated features.
- Preserve existing data, queued writes and unrelated working-tree changes.
- Who can see or do something is decided in the domain, with a test, and every screen inherits it. A declared age never opens adult content, and nothing covered leaks through previews, labels or notices.
- `useAreaReady(area)` hides from real accounts what the server does not support yet.
- Who is told with the app closed, and what it says, is `pushFor` in the domain and `push_to` with its triggers on the server. Change both, with the tests of both: docs/PUSH.md.
- Client configuration uses EXPO_PUBLIC_; never expose service-role or signing secrets.
- Screens are built with the kit in apps/expo/src/ui (`import { ... } from "@/ui"`) and read colours, radii and fonts from `useTheme()`. Rules in docs/DESIGN_SYSTEM.md; live gallery at `/lab`. Accessibility overrides effects on every plan.
- Read state with `useSocialSelector` and write with `useSocialActions`. `useSocial()` subscribes to everything and is only for screens not migrated yet.
- Every shared change is an operation in packages/domain/src/social/features.ts, or in `types.ts` of its area (safety, governance, portability), with a pure handler in its feature folder and a server function `nhur_private.op_<type>`. See docs/CONTRACTS.md.
- Code identifiers and technical contracts use English. Product copy goes in the catalog, `apps/expo/src/i18n`, written in Spanish and English: `useText()` and `useFormat()` from `@/i18n`. Lint rejects it anywhere else, except in the files of `scripts/text-pending.json`, a list that only gets shorter.
- Never add `Co-Authored-By:` trailers, `Generated with ...` footers, or session URLs to commits, PRs, issues, or reviews (use `git commit -s` for `Signed-off-by:` only). On PRs where an AI model materially contributed, end with one line naming the exact model (`AI: <exact model>`, e.g. `AI: Claude Opus 5.6`, `AI: Gemini 4 Neon`).
- Historical Flutter repositories are references only; see docs/REFERENCES.md.

## Commands

- npm ci — reproducible install on Node 24.17.0.
- npm run verify — types, zero-warning lint, tests, doc links, Expo compatibility.
- npm run export:web / npm run export:native — verify bundles.
- npm start / npm run android / npm run ios / npm run web — development.

Update docs/ROADMAP.md and PROGRESS.md when implementation status changes. External GitHub/EAS setup is documented in docs/CI_CD.md; never invent account IDs, production domains or completed deployments.
