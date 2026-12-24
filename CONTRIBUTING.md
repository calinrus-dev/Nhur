# Contributing to Nhur

Write in English or Spanish, whichever you prefer. If something here is wrong or does not work, that is already a useful report.

## Your first change in ten minutes

You need Git and Node 24.17 or a later 24.x. No account or database. The time does not count the dependency download.

```bash
npm ci
npm run web
```

Open the address that Expo prints and choose **Explorar Nhur**. Now add a theme for Spaces:

1. Open [`packages/domain/src/spaces/presets.ts`](packages/domain/src/spaces/presets.ts) and copy one of the entries in `themePresets`.
2. Give it its own `id`, a Spanish `name` and `mood`, and change the colors, backdrop and font. TypeScript lists the values each field accepts.
3. Create a Space in the demo, open **Afinar antes de crear**, show every look and pick your theme.
4. Check it:

```bash
npx jest packages/domain/src/spaces packages/ui
npm run typecheck
npm run lint
```

The tests already cover your theme: they turn every preset into text and back and measure its contrast. Commit with `git commit -s`, open a pull request and attach a screenshot.

## Propose a feature

Open an issue before writing a lot of code. Say who needs it, what they are trying to do today and how you would know it works. A sketch is welcome; a specification is not required.

It helps to look at [the philosophy](docs/PHILOSOPHY.md) and [the roadmap](docs/ROADMAP.md) (in Spanish) first. Something that contradicts a promise in the first one will probably be declined, and the reason will be given. Small fixes can go straight to a pull request.

## Rules of the code

These are the ones a review will ask about:

- **Dependencies point inward.** `core` imports nothing. `domain` imports only `core`, and has no React or Expo. `blocks` can use `domain` and `core`. Nothing in `packages` imports from `apps` or uses `@/`. Lint enforces it.
- **Expected failures are values.** Return `Result` with `ok()` or `err()` from `@nhur/core` instead of throwing.
- **The server decides.** A permission checked in the app is a courtesy to the user. The real check goes in SQL, with a test that shows a third account being refused.
- **Published migrations do not change.** Add a new file with a later number.
- **Writes go through the local store and its outbox**, in the same transaction. See [offline first](docs/OFFLINE_FIRST_STRATEGY.md).
- **Names.** Code is in English: `Space`, `Channel`, `Entry`, `ChannelMask`. The interface is in Spanish: Entorno, Canal, Entrada, Máscara.
- **Colors come from the theme**, through `useTheme()`. Touch targets are at least 44 points, buttons without text have a name, and decorative motion stops when the person asks for it. See [the design system](docs/DESIGN_SYSTEM.md).
- **Prototypes say so.** If something is only simulated, the interface and the documentation have to make it clear.
- **Expo SDK 57.** Read the [documentation for that version](https://docs.expo.dev/versions/v57.0.0/); older examples often no longer apply.

[AGENTS.md](AGENTS.md) has the short version for coding assistants. You can use one. You answer for what you send, so read it and test it first. Do not add `Co-Authored-By:` trailers or `Generated with ...` footers (keep only `Signed-off-by:` from `git commit -s`); when an AI model materially contributes to a PR, end the description with one line naming the exact model (`AI: <exact model>`, e.g. `AI: Claude Opus 5.6`).

## Before opening a pull request

```bash
npm run verify
```

It runs types, lint with zero warnings, unit tests, architecture tests, database tests on embedded PostgreSQL, documentation links and Expo version checks. The last one needs a connection. If you touched routes, imports or configuration, also run `npm run export:web` and `npm run export:native`.

Keep one topic per pull request. Explain the problem, what changes for the user and what you did not test. Add a screenshot if it is visible. Test behavior and failures, not a copy of the implementation. Commits use prefixes such as `feat:`, `fix:` and `docs:`.

Never include credentials, private conversations or other people's data, screenshots included. Report vulnerabilities through [SECURITY.md](SECURITY.md).

## Your contribution and its license

What you write stays yours and you can use it anywhere. What you give to Nhur, Nhur keeps for good: it cannot be withdrawn, and Nhur may also distribute it under other terms. The version accepted here stays under the [AGPL-3.0](LICENSE) for everyone.

The whole text is one page: [contributor agreement](CLA.md). You accept it by ticking the box of your first pull request and signing each commit:

```bash
git commit -s
```

That adds a `Signed-off-by` line. Use a name you want to be known by and an address you don't mind being public. GitHub's `noreply` address works.

It exists for three reasons: the terms of some app stores clash with the AGPL, some [operational pieces are private](docs/OPEN_SOURCE.md), and nobody should be able to stop the project later by taking a piece back.

## People

The [code of conduct](CODE_OF_CONDUCT.md) applies in issues, pull requests and reviews.
