# Why Nhur exists

[Español](PHILOSOPHY.es.md)

I learned to write by roleplaying on Amino. I built worlds, wrote rules, ran communities and answered long turns with people who took their characters as seriously as I did. I still talk to people I met there.

In December 2025 Amino shut down. We had no decent way to take out what we had written: wikis, character sheets, stories, years of conversation. It all depended on one company, and the company turned off the servers.

Amino had serious problems too. Moderation could be arbitrary, some corners were very badly run, and very young people had little protection. I don't want to rebuild that. I want a community to have its own home again, and this time to be able to leave with its things if the home fails. The one who fails could be me, which is why the code is open.

I came from roleplay, but Nhur is for any community. Roleplay has its own tools, and someone who wants a place to study, talk about music or show their drawings has to be able to build it without feeling they walked into somebody else's app.

Below is what Nhur promises, where to check it, and what is not true yet. Reviewed on 24 December 2026. If the code contradicts this page, that is a bug and you can report it as one. "Today" means it is in the repository: the newest server rules have automated tests and have run on a hosted service with test accounts, but not yet with real people.

## Your community is yours

Whoever builds a Space has to be able to leave with it: wiki, posts, rules, roles and look, in a format another tool can read. And each person with their own part.

**Today:** you can keep a copy of a Space, a channel, a chat, a post, a wiki, a Mask or your whole account. It comes in two versions: one to read, which opens without a connection, and one as data, in a [documented format](ARCHIVE_FORMAT.md) (in Spanish) that any tool can read. That copy can start another Space, here or on [your own instance](SELF_HOSTING.md). A channel can move, or become a Space. Ownership can be handed over, an heir can be named, and an account that would leave a Space without anyone cannot be deleted ([rules](../packages/domain/src/governance/ownership.ts)).

**Missing:** testing very large copies on a modest phone. Registration does not open until anyone can take everything that is theirs.

## A character does not hide the person playing it

You can be one person in Global, another in a drawing Space and a retired mercenary in a roleplay channel. Masks are for playing. The account is always the one that answers.

**Today:** every message sent with a Mask keeps the account that sent it, and tapping the avatar opens that person's profile in the Space. Sanctions and blocks land on the account. Changing Masks grants no permission ([server permissions](../supabase/migrations/202612230013_community_permissions.sql)).

**Limit:** this is not anonymity. People who share a Space with you can see which account is behind a Mask.

## Customizing is not paying to exist

Having a face of your own cannot cost money. Neither can reading, writing, creating a Space or changing how it looks.

**Today:** the 24 Space themes, Masks and their sheets do not depend on any plan. Profiles have free name styles, frames and auras; others ask for Glow or Glow Up ([the full list](../packages/domain/src/identity/cosmetics.ts)). The level of visual effects is a separate preference, and anyone can reduce motion.

**Undecided:** the split between free and paid looks may change before purchases exist. The first paragraph of this section will not.

## You know why you see what you see

A recommended order is useful if you can read it and turn it off.

**Today:** "Para ti" (For you) adds up six things: how recent a post is, who you follow, where you belong, tags you like, places where you comment, and what other people liked. The menu of each post says why it reached you, and from there you can ask for less of that person or that tag. The weights are written in [one file](../packages/domain/src/content/feed.ts) and the sum happens on your device. Next to it are "Siguiendo" (Following) and "Recientes" (Recent), both ordered by date.

## What you pay for is cosmetic

Glow and Glow Up are for people who want more shine. Paying gives no power over anyone: no permissions, no moderation, no better place in Global. Blocking, reporting, privacy and accessibility are not for sale.

**Today:** there are no real payments. The order of Global ignores the plan, and so do permissions. The trial economy with LX has the same rules for everyone: what you earn, the fee and being able to receive support do not depend on the plan ([rules](../packages/domain/src/social/economy.ts)).

## Moderating means giving a reason

If something of yours is removed, you should know why and be able to ask someone else to look at it.

**Today:** every measure carries the rule, the reason and how long it lasts, and the person affected reads it, also when a chat message is removed. They do not see who decided, to avoid retaliation. They can appeal once, and someone other than the person who acted has to answer. If the measure is withdrawn, everything goes back to its place. Nobody rules on their own things or on someone of equal or higher rank. Members can read a log of the measures taken, without names. Automatic filters hold or warn, they never expel ([how it works](GOVERNANCE.md), in Spanish).

**Missing:** deciding who answers appeals against the owner of a Space.

## Privacy without having to look for it

The setting that protects you should be the one already on.

**Today:** on a connected account, only people who already have a conversation with you can send you direct messages, until you open that up. On a new account, being online and having read a message only show in direct messages ([initial values](../packages/domain/src/safety/privacy.ts)). A block works in both directions. Analytics and crash reporting are off, and a production build refuses to compile with them on ([check](../apps/expo/app.config.js)). Files are private and shown through links that expire. You can delete your account from the app.

**Limits:** a new Space starts open to anyone, and you choose that on the same screen where you create it. Messages are not end-to-end encrypted: whoever administers the database can read them, and if that ever changes I will say so here. If you turn on notifications for when the app is closed, their text goes through Expo and through Google or Apple. They are off by default, and nothing covered travels in them ([detail](PUSH.md), in Spanish).

## Care with young people

I was a kid when I joined Amino. Minors will want to join Nhur too, and pretending otherwise would be the worst answer.

**Today:** the minimum age is 14, and the birth date is asked without saying which answer is needed. Nobody else sees it. Saying you are an adult opens nothing meant for adults: that has to be checked. A minor starts with their profile, direct messages and presence closed to strangers, without purchases and without notifications at night. Anything can be marked with an age and a reason, and what is not for you neither appears nor leaves hints. Urgent reports go first and show who to call ([age and warnings](AGE.md), [child safety](CHILD_SAFETY.md), in Spanish).

**Missing:** there is no real way of checking an age, so anything for adults is closed to every account. The legal review is pending, and so is knowing who answers when someone asks to correct a date. Explicit sexual content is not allowed. Nhur does not open to the public until this is solved.

## What I will not do

- Charge for blocking, reporting, having privacy or reducing motion.
- Sell moderation permissions or positions in Global.
- Delete what you made because a subscription ran out.
- Let a bot sanction someone without a person reviewing it.
- Call a feature finished when it is a mock-up. The real status is in [PROGRESS](../PROGRESS.md), in Spanish.

## If you don't trust me

Good. The code is [AGPL](../LICENSE): you can read it, change it and run your own instance, and anyone who offers a modified version over a network has to show theirs. What stays private, and why, is in [Open source](OPEN_SOURCE.md).
