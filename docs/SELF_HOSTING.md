# Run your own instance

This guide sets up a Nhur server on [Supabase](https://supabase.com) and connects the app to it. To try Nhur or change the interface you don't need any of this: the [local demo](../README.md#try-it-in-five-minutes) works on its own.

> Use it for tests with people who know it is a test. The migrations pass their tests on embedded PostgreSQL and have been through two runs with test accounts on a hosted project. There are no releases and no upgrade guarantee.

[Backend](BACKEND.md), in Spanish, has the detail of each operation. Its notes about a staging project describe the maintainer's own one; you don't need it.

## What you need

- Git and Node 24.17 or a later 24.x.
- A Supabase project **used only for Nhur**. Deleting a Nhur account deletes its identity from the project, so sharing it with another product would delete it there too.
- The [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started).
- Static web hosting with HTTPS, if you want the web version.
- An SMTP provider. Supabase's built-in email only delivers to authorized addresses of your organization.

## 1. Check the code

```bash
git clone https://github.com/calinrus-dev/Nhur.git
cd Nhur
npm ci
npm run test:backend
```

The last command applies every migration to a temporary database and tests permissions, privacy and retries.

## 2. Create the database

Link the repository to your new project. The reference is in the project's settings.

```bash
supabase link --project-ref YOUR_PROJECT_REF
supabase db push --remote --dry-run
```

Check that the destination is your project and that the list matches [`supabase/migrations`](../supabase/migrations). Then apply them:

```bash
supabase db push --remote
```

Afterwards, in the dashboard:

- In the Data API settings, keep `nhur_private` **out** of the exposed schemas.
- In Storage, check that a private bucket named `media` exists.
- In Realtime, turn off public access.
- Check that the policies `nhur_receive`, `nhur_publish` and `nhur_media_*` exist. The migrations skip them without an error if the `realtime` or `storage` schemas are missing.

[`seed-development.sql`](../supabase/seed-development.sql) creates sample Spaces and Channels. It is optional and meant for development only.

## 3. Configure sign-in

In your project's authentication settings:

1. Turn on email with confirmation, and configure your SMTP provider.
2. Set the site URL and allow the exact addresses the app returns to:

   | Where | Address |
   | --- | --- |
   | Web | `https://YOUR_DOMAIN/auth-callback`, and the same with `?intent=recovery` and `?intent=welcome` |
   | Local web | The same two paths on `http://localhost:8081` |
   | Installed app | `nhur://auth-callback`, and the same with `?intent=recovery` and `?intent=welcome` |

3. Google, Apple and Facebook are optional. Their secrets go in Supabase, never in the app.

If you change the URL scheme, as a [public fork should](../TRADEMARKS.md), use yours instead of `nhur://`.

## 4. Connect the app

```bash
cp apps/expo/.env.example apps/expo/.env
```

| Variable | Value |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | Your project's URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Its **publishable** key, or the older `anon` one |
| `EXPO_PUBLIC_AUTH_PROVIDERS` | Providers you have configured, such as `google,apple`. Empty means email only |
| `EXPO_PUBLIC_ENABLE_REALTIME` | `true` for live updates. Leave it at `false` until the two-account test passes |
| `EXPO_PUBLIC_SOURCE_URL` | Public address of the code you run. Settings shows it. The AGPL asks for it when other people use your modified version |

If you build with EAS, change the address in [`eas.json`](../apps/expo/eas.json) too: it comes with the one of this repository.

Everything that starts with `EXPO_PUBLIC_` ends up inside the app and anyone can read it. Never put the `service_role` key, a secret key or the database password there.

Start it with `npm run web` and create your account.

## Appoint an operator

A new database has no operators. Without one, nobody receives the reports about Global, about direct messages or about the owner of a Space.

After creating the account, copy its identifier from the user list in Supabase and run this in the SQL editor:

```sql
insert into nhur_private.report_operators (user_id)
values ('USER_ID');
```

Then report a test post in Global from another account and check that the operator can decide on it.

## 5. Publish the web version

```bash
npm run export:web
npm run preview:web
```

The second command shows the result at `http://127.0.0.1:4178`. Upload the contents of `apps/expo/dist` to your host and configure it so that:

- `/settings` serves `settings.html`;
- an unknown page serves `+not-found.html` with status 404;
- everything goes over HTTPS.

The variables are embedded when exporting. If they change, export again.

`npm run export:web:production` adds stricter checks: it asks for the expected Supabase address and plan, described in [CI/CD](CI_CD.md), and refuses to build with live updates, analytics or crash reporting turned on.

For Android and iOS, see [the native builds](CI_CD.md). Use your own identifiers and signing keys.

### Notifications on phones

They are off until you connect your own Expo project and your Firebase and Apple keys. Without them the app works the same and never asks for the permission. The steps are in [PUSH.md](PUSH.md#encenderlo), in Spanish. The text of a notification travels through Expo and through Google or Apple, so tell the people who use your instance.

## 6. Test before inviting anyone

With two accounts, in two browser profiles:

- one creates a private Space and the other cannot see it;
- the second joins with an invitation, and both exchange a message and an image;
- one blocks the other, and direct messages stop in both directions;
- a post is reported, hidden with a reason, and its author can read that reason;
- one account is deleted, and what others wrote is still there.

Now turn on live updates if you want them, rebuild and repeat the messages.

## Keeping it running

- **Copies.** Back up the database and the `media` bucket. They are two separate things, and you should test restoring them.
- **Updates.** Read the [changelog](../CHANGELOG.md), make a copy, run `npm run test:backend`, look at the dry run and then apply. Never edit a migration you have already applied.
- **Usage.** Without live updates, a visible chat refreshes every 30 seconds and the rest of the app every two minutes. The migrations allow 10 MB per file and 250 MB per account. Watch your plan's quotas.
- **Limits.** To change a limit per minute, add a row to `nhur_private.write_limits` with the name of the action. What is not there keeps its default.

## Your responsibilities

You can read the private messages stored in your database, because they are not end-to-end encrypted. Tell the people who use your instance, along with who runs it and how to reach them. Privacy, minors and illegal content are subject to the laws that apply to you, and Nhur asks for a birth date but cannot check it yet.

If you modify the code, the AGPL requires offering its source to the people who use your instance. If you open it to the public, give it [its own name and artwork](../TRADEMARKS.md).
