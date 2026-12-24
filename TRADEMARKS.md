# Names, logos and artwork

The code in this repository is licensed under [AGPL-3.0-only](LICENSE). That license does not cover the identity of the product. This page says what is left out and what you can still do with it. It does not claim that any name is registered.

## What is reserved

- The names **Nhur**, **Glow** and **Glow Up** when they name an app, a service or a subscription.
- The symbol, the `nhur.` wordmark, the app icons and the splash image. Editing or regenerating them with `scripts/generate-brand.mjs` does not change this.
- The illustrations and covers.

In files, that is everything in `apps/expo/assets/brand/` and `apps/expo/assets/covers/`. The code that draws or loads them is AGPL.

## What you can do without asking

- Clone the repository, run it as it is, change it on your machine and send changes back. The names and artwork can stay while you do that.
- Keep them in a GitHub fork that you use to contribute.
- Say that your project is based on Nhur, is compatible with it or started from its code, as long as nobody could think it is Nhur or that Nhur backs it.
- Write about Nhur and show screenshots of it.

## If you publish your own version

Give it another name and other artwork before other people use it, whether it is an app, a website or a hosted instance. Change at least:

| What | Where |
| --- | --- |
| Name, description, slug and URL scheme | `apps/expo/app.json` |
| Android package and iOS bundle identifier | `apps/expo/app.json` |
| Icons, splash and favicon | `apps/expo/assets/brand/` and `scripts/generate-brand.mjs` |
| Covers | `apps/expo/assets/covers/`, listed in `apps/expo/src/ui/assets.ts` |
| Nhur, Glow and Glow Up in the interface | Text in `apps/expo/src` |

Internal identifiers such as `@nhur/*`, the `nhur_*` database functions and `nhur_private` can stay. Changing the URL scheme also means changing the authentication redirects.

Your version still has to keep the copyright notices and follow the AGPL, which includes offering its source to the people who use it over a network.

Third-party names, logos and fonts belong to their owners and keep their own terms. See [Open source](docs/OPEN_SOURCE.md).

For any other use, open an issue in the repository and ask.
