# Development

## Toolchain

Use Node **24.17.0** (files `.nvmrc` and `.node-version`) and npm. Expo SDK 57 requires at least Node 22.13.x; this project standardizes on Node 24. Versions of Expo/React Native must stay aligned with [SDK 57](https://docs.expo.dev/versions/v57.0.0/).

```bash
npm ci
npm run verify
npm run web
```

The demo needs no Supabase or Expo account: choose **Explorar Nhur** on the first page. Its people and conversations are samples, and subscriptions cannot be purchased.

## Workspaces

`apps/expo` owns app.json, eas.json, assets, platform adapters and routes. `packages/core`, `domain`, `blocks` and `ui` expose reusable packages. Install and run the documented npm commands from root; root scripts select the Expo workspace. Keep one root lockfile.

For direct Expo or EAS commands, change into `apps/expo` first. The web app supports desktop browsers; no desktop executable is included.

## Backend configuration

PowerShell:

```powershell
Copy-Item apps/expo/.env.example apps/expo/.env
```

macOS/Linux:

```bash
cp apps/expo/.env.example apps/expo/.env
```

Set the Supabase project URL and public anon key for your development project. All `EXPO_PUBLIC_*` values are readable by clients. Backend service-role keys, database credentials, signing secrets and private API tokens never go in these variables.

An optional separate API base URL is blank by default. No domain is assumed to belong to Nhur. Restart Metro after environment changes.

Email login and registration use Supabase when configured. Enable the email provider in an isolated development project and configure its email confirmation/site URL settings. Without credentials, submission fails locally with a clear message. Migrations, row level security and the store of each account already exist: see the [backend guide](BACKEND.md). Do not connect a development build to production data.

## Devices

`npm run android` needs an Android emulator or a connected device. `npm run ios` needs macOS and an iOS simulator; Windows contributors can use a physical iPhone with a compatible Expo Go build, or a later EAS build.

Expo Go does not certify the app, because it uses native modules. Without a local toolchain, the [Android preview](CI_CD.md) workflow builds an installable APK.

## Daily checks

`npm run verify` runs types, lint (zero warnings), Jest with coverage output, local documentation links and Expo dependency compatibility. It fails on missing tests rather than hiding a broken setup.

Run `npm run export:web` and `npm run export:native` before merging changes to routes, imports or configuration. Exports verify bundling; they do not certify on-device behavior or produce signed binaries.

Use `npm run check:expo` after dependency edits. For SDK-compatible updates use `npx expo install --fix`, review package.json and package-lock.json, and rerun checks.

## Texts and languages

What a person reads or hears lives in `apps/expo/src/i18n`, with one folder for each language. Components read it with `useText()`, code outside of them with `text()`, and numbers and dates go through `useFormat()`. A text with a value inside is a function, so each language orders its words and its plurals.

Write each language as someone who speaks it would say it, instead of translating word by word. The names stay fixed: Entorno is Space, Canal is Channel, Entrada is Entry and Máscara is Mask. A text missing in one language does not compile.

Lint fails when a text stays outside the catalog. The files that still have theirs inside are in `scripts/text-pending.json`: take a file out when you move its texts, and never add one. The demonstration and the gallery at `/lab` are left out.

A language that is not complete says so in Settings and nobody gets it without choosing it.

## Working agreement

One deliverable per change, in a branch with a descriptive name. Preserve unrelated work. Commit lockfile changes with dependency changes.

Use English identifiers and technical contracts. Product copy goes in the catalog, in Spanish and English. See [Contributing](../CONTRIBUTING.md) and [Architecture](ARCHITECTURE.md).

## Troubleshooting

- Wrong Node: switch to the pinned version, then run npm ci.
- Stale bundler: `npx expo start --clear`.
- No server configured: the demo works on its own. Accounts need [a server](SELF_HOSTING.md).
- Dependency mismatch: align within SDK 57, not a blind major upgrade.
