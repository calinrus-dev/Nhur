# What is open and what is not

Nhur's code is public under [AGPL-3.0-only](../LICENSE). A few operational pieces stay in a private repository. This page draws the line and gives the reason for each side.

## Why AGPL

With the GPL, someone could modify Nhur, run it as a closed service and share nothing, because running a service is not distributing it. Section 13 of the AGPL covers that case: people who use a modified version over a network must be offered its source.

That applies to your instance too if you modify it. Set `EXPO_PUBLIC_SOURCE_URL` to the address of your code and Settings links to it, under **Código y licencias**. [Self-hosting](SELF_HOSTING.md) has the details.

## Public

Everything needed to run Nhur: the app, the shared packages, the database schema, the tests and the documentation. That includes **authentication, permissions and database rules**. Their security cannot depend on nobody reading them. If reading [the permission functions](../supabase/migrations/202612230013_community_permissions.sql) is enough to get around them, they are broken, and it is better that someone can notice and [report it](../SECURITY.md).

## Private

| Piece | Why | What the public repository has |
| --- | --- | --- |
| Production keys and configuration | They are secrets or point at live systems | [`.env.example`](../apps/expo/.env.example) and a [build check](../apps/expo/app.config.js) that rejects a private Supabase key |
| Anti-abuse and anti-spam thresholds and signals | A published threshold tells a spammer how far they can go | Working base limits per account and minute, in the migrations |
| Operator tools | They act on real accounts and reports | The report queue, the review screen and the table of operators |
| Purchase verification | It handles store credentials and receipts | The plan type in [the domain](../packages/domain/src/entities/subscription.ts) and simulated plans in the demo |
| Incident records | They contain personal data and unfixed problems | Fixes, and advisories once they can be published |

A private piece may tighten or operate a rule. It must not be the only thing that makes a public rule safe. If a permission check turns up in the private repository, it is in the wrong place.

## How the private pieces connect

The rule is a public interface with a basic implementation, so a clone works on its own and the private one replaces it in production.

This is the design, not the current state. There are no private implementations yet:

- **Limits.** Every limit per minute has a default in the migrations. An instance overrides it with a row in [`nhur_private.write_limits`](../supabase/migrations/202612240002_write_limits.sql), without touching code.
- **Abuse signals.** There is no interface. It has to be defined, with a public implementation that only applies the base limits.
- **Purchases.** There is no interface. The server does not know any plan, and the client must never decide that something has been paid for.
- **Operators.** They are appointed with a row in `nhur_private.report_operators`. See [self-hosting](SELF_HOSTING.md#appoint-an-operator).

Combining AGPL code with private pieces is possible while the copyright holders allow it. That is one of the reasons for the [contributor agreement](../CLA.md).

## Dependencies

The license metadata in `package-lock.json`, checked on 24 December 2026, is mostly MIT, with ISC, Apache-2.0, BSD, BlueOak and similar permissive licenses. No package is GPL-only or proprietary. The ones worth knowing:

| Dependency | License | Note |
| --- | --- | --- |
| `lightningcss` | MPL-2.0 | Processes CSS during the build |
| `sharp` and its `libvips` binaries | Apache-2.0 and LGPL-3.0-or-later | Development only, to export icons |
| `node-forge` | BSD-3-Clause or GPL-2.0 | Used under BSD-3-Clause |
| `caniuse-lite` | CC-BY-4.0 | Browser data used by build tools |
| `exit` | MIT | The lockfile omits it; its own package states it |

This is a review of metadata, not a legal audit. A new dependency needs a license compatible with AGPL-3.0.

The emoji names in `apps/expo/src/features/chat/emoji-data.ts` come from Unicode CLDR, under the [Unicode License v3](../LICENSES/Unicode-3.0.txt).

## Fonts

Caveat, Cinzel, Figtree, JetBrains Mono, Lora, Outfit, Pixelify Sans and Space Grotesk come from the `@expo-google-fonts` packages. The fonts use the SIL Open Font License 1.1 and the package code is MIT. Each package carries its `LICENSE_FONT`. They stay under the OFL, not the AGPL.

Distributed builds carry the notices of the fonts, Unicode and the packages of the JavaScript bundle in Settings, under **Código y licencias**. [notices.mjs](../scripts/notices.mjs) writes them from the source maps of the web and Android exports; run it again when a dependency changes. The native libraries that Gradle and CocoaPods add on their own are not in that list yet, and they have to be before the app is distributed.

## Artwork, sounds and third-party logos

- **Illustrations.** They were made with an image generation tool. The [artwork record](../apps/expo/assets/brand/ARTWORK.md) keeps the origin and prompts of the three originals; the record for the files in `assets/covers` is incomplete. Copyright over generated images is uncertain and varies by country, so no strong claim is made here. They are left out of the AGPL and [TRADEMARKS.md](../TRADEMARKS.md) asks forks to use their own.
- **Symbol and icons.** Drawn as vectors by [generate-brand.mjs](../scripts/generate-brand.mjs). The script is AGPL; the resulting identity is reserved.
- **Sounds.** Short synthesized tones, with no recordings of people. They are covered by the AGPL.
- **Sign-in providers.** The Google, Apple and Facebook logos belong to those companies and follow their brand rules.
