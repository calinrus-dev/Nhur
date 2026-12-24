# Security

Nhur is in development. There is no public version and no public service. Only the latest state of `main` receives fixes.

## Report a vulnerability

Report it privately on GitHub: open the repository's **Security** tab and choose **Report a vulnerability**. Only you and the maintainer can see that conversation.

Do not open a public issue or pull request with the details. If the button is missing, open an issue that says only that you need a private channel for a security report.

It helps to include:

- the commit you tested and whether it was the demo, a local server or your own instance;
- the steps, or a small script;
- what someone could read, change or prevent;
- evidence with tokens, emails and other people's content removed.

You can write in English or Spanish.

## Scope

Of most interest:

- reading or writing something without permission: private Spaces, restricted Channels, direct messages, files;
- acting as another account, or getting around a sanction, a block or the role hierarchy;
- hidden or deleted content that can still be read;
- sessions, password recovery and sign-in callbacks;
- data from one account that stays visible to another on the same device;
- posts, themes, links or files that run code or load something they should not;
- secrets in the repository or its history.

The rules of the server are public on purpose, in [`supabase/migrations`](supabase/migrations). Reading them is not a vulnerability; finding a way around them is. [What is public and what is private](docs/OPEN_SOURCE.md).

Known and not a report by itself:

- values that start with `EXPO_PUBLIC_`, including the public Supabase key, can be read by anyone;
- purchases, plans, LX and paid messages are simulated on the device and can be altered there;
- content stored on a device is separated by account but not end-to-end encrypted;
- a picture given by its address is loaded from that site, which sees the address of whoever looks at it;
- problems in Supabase, Expo or GitHub go to them, unless Nhur uses them wrongly.

## When testing

Use the demo, a local server or an instance of yours, with accounts you created. Do not test against other people's instances without their permission, do not access other people's data and do not degrade a service. If you come across personal data, stop, do not keep it and say so in the report.

## What to expect

One person maintains the project and no response time is promised. You will be told whether the problem is confirmed and what is going to be done. When there is a fix, it is published with an advisory that credits you, if you want. Please keep the details private until then. There is no bounty program.

## If you run your own instance

You are responsible for updating it and for its data. Follow the repository's advisories and read [self-hosting](docs/SELF_HOSTING.md).
