# Nhur

[Español](README.es.md)

Nhur is an open-source social network for communities. Start one about whatever you share with other people: a game, a band, a language, a series, drawing, a hobby nobody around you has. Each community gets a **Space** (an *Entorno* in the app) with its own look, rules, roles, channels, posts and wiki, and it can take a copy of its things and leave.

The tools adapt to the community. A study group can live on its wiki and its daily check-in, an art club on its gallery, and a roleplay group on characters, narration and dice.

It runs on Android, iOS and the web from one Expo and TypeScript codebase. The interface is in Spanish.

> **In development. There is no public release and no public server.** You can run a local demo today. Connecting real people still needs work, listed below.

![Home of a pixel art Space, with its channels, its streak and its own type and cover](docs/media/space-home.webp)

| Space studio | Global | A roleplay channel |
| --- | --- | --- |
| ![Live preview of a Space above a grid of themes](docs/media/space-studio.webp) | ![Feed with a story, its cover and who wrote it](docs/media/global-feed.webp) | ![Characters talking in an inn, a dice roll and bubbles with their own light](docs/media/chat-mask.webp) |

[Why it exists](docs/PHILOSOPHY.md) · [Architecture](docs/ARCHITECTURE.md) · [Run your own](docs/SELF_HOSTING.md) · [Contributing](CONTRIBUTING.md) · [Status, in Spanish](PROGRESS.md)

## Try it in five minutes

You need Git and Node 24.17 or a later 24.x. No account, key or database.

```bash
git clone https://github.com/calinrus-dev/Nhur.git
cd Nhur
npm ci
npm run web
```

Open the address that Expo prints, normally `http://localhost:8081`, and choose **Explorar Nhur**. The demo comes with sample Spaces, people and conversations. What you do stays in that browser. If the screen asks for an email instead, you have a configured `apps/expo/.env`; choose **Mirar sin cuenta**.

Some places to start: open a Space, write a post with blocks, change the look of a Space, or put on a Mask in a roleplay channel and roll dice. `/lab` shows every interface component with live themes.

## What works and what does not

| Area | Today | Not yet |
| --- | --- | --- |
| Spaces | Design studio with 24 themes, starting points for seven kinds of community, home sections, levels, roles with a crest | Inviting by link |
| Chat | Text, roleplay and voice channels, direct messages and groups, Masks, narration, dice, reactions, voice notes, long writing | Calls between people; the voice room is a local preview |
| Posts and wiki | Block editor, library with folders, templates and packs to share, comments, polls, wiki with review | Photos and long text have limits when connected |
| Identity | Profile with a wall, pinned things and its own look, another profile per Space, character sheets for Masks | A real way of checking an age |
| Governance | Versioned rules, measures with a reason and an appeal, a log, filters, votes, handing over a Space | Who answers appeals against an owner |
| Care | Minimum age, content behind a warning, urgent reports with help lines | The legal review |
| Your data | A copy of an account, a Space, a channel or a chat, to read and as data, and bringing it back | Measuring very large copies on a modest phone |
| Server | PostgreSQL operations with permission checks, live updates and private files. Real accounts completed two runs, of 27 and 13 steps, on a hosted test project | A production project and load tests |
| Phones | Android and iOS bundles are exported in CI; earlier builds ran on an Android phone | Physical iOS tests, frame and battery measurements, turning on [push notifications](docs/PUSH.md), which are written but have no credentials yet, store releases |
| Subscriptions | Glow, Glow Up and the LX currency are simulated in the demo. They only change looks | Any real payment |

"Today" is what the demo does. A connected account has the same, except for Glow and LX, which only exist in the demo. [The philosophy](docs/PHILOSOPHY.md) explains what has to exist before registration opens.

## How it is built

| Path | Contents |
| --- | --- |
| `apps/expo` | The app: routes, screens, local storage, sync and sessions |
| `packages/domain` | Entities, permissions and rules in plain TypeScript, without React |
| `packages/core` | `Result` and `Failure`, shared by the rest |
| `packages/blocks` | Post content: validation and serialization |
| `packages/ui` | Theme engine and tokens |
| `supabase/migrations` | Schema, access rules and server functions in SQL |

The app reads from a local database, SQLite on phones and IndexedDB on the web. A change is written there together with an outbox item in one transaction, and sent to the server afterwards. The server checks permissions again and applies each operation once, even if it arrives twice. Lint rejects a shared package that imports from the app.

[Architecture](docs/ARCHITECTURE.md) · [Client and server contract](docs/CONTRACTS.md) · [Why Expo](docs/decisions/0002-stay-on-expo.md). Several documents are in Spanish.

## Help

The [contributing guide](CONTRIBUTING.md) takes you to a first change in about ten minutes. Useful things now: testing on phones, accessibility, themes, and reports from people who have run a community. Security problems go through [SECURITY.md](SECURITY.md), never through a public issue.

## License

Copyright © 2026 Calin Rus and contributors.

The code is [AGPL-3.0-only](LICENSE). If you change Nhur and let people use it over a network, you have to offer them the source of your version. The names Nhur, Glow and Glow Up, the logos and the illustrations are not included; [TRADEMARKS.md](TRADEMARKS.md) says how to handle them in a fork. [Open source](docs/OPEN_SOURCE.md) lists what is public and what stays private.
