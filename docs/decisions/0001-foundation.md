# ADR 0001 — Nhur foundation

Status: accepted for the development baseline.
Date: 2026-09-19.

## Context

The local Expo rewrite inherited Glow branding and conceptual documentation from two older Flutter projects. Those references mixed commercial plans with visual modes and described unfinished infrastructure as complete.

## Decisions

1. Nhur is the product. Package/slug/scheme are `nhur`.
2. Spanish UI uses Global, Entornos, Canales, Entradas and Máscaras; TypeScript retains Space, Channel, Entry and ChannelMask.
3. Exactly two paid subscriptions: Glow and Glow Up. Free is the default account state.
4. Visual modes are reduced, balanced and immersive, independently of subscriptions.
5. Use npm workspaces: apps/expo for mobile/web, packages/core, domain, blocks and ui for reuse. Keep Expo SDK 57, strict TypeScript and inward dependencies. PC uses responsive web; there is no desktop executable.
6. Standardize Node 24.17.0 across local files and CI.
7. CI works without secrets. Native cloud builds are manual after external setup.
8. Preserve existing local SQLite data through the brand rename.
9. Describe implemented scaffolding separately from target functionality.

## Consequences

Historical Flutter repositories remain unchanged. No backend, store identity, production domain or payment entitlement is fabricated. Billing, safe synchronization and private beta gates have explicit acceptance criteria.
