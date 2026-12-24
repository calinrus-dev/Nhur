import {
  canAccessChannel,
  canPromoteEntry,
  canReadEntry,
  moderateEntry,
  redeemInvite,
} from "./publishing";
import { emptySocialState, queueMutation, type SocialState } from "./model";
const now = "2026-10-21T12:00:00Z";
function state(): SocialState {
  return {
    ...emptySocialState("bob"),
    memberships: ["s"],
    spaces: [
      {
        id: "s",
        ownerId: "alice",
        moderators: [],
        name: "Arte",
        category: "Arte",
        description: "",
        accent: "mint",
        art: "pixel",
        rules: [],
        visibility: "public",
        presentation: {
          icon: "✦",
          layout: "list",
          welcome: "",
          slowMode: 15,
          allowLinks: false,
          requireReview: true,
          roles: [],
        },
      },
    ],
    channels: [
      {
        id: "c",
        spaceId: "s",
        name: "Privado",
        description: "",
        access: "invite",
        memberIds: [],
      },
    ],
    invites: [
      {
        id: "invite",
        code: "TEST",
        spaceId: "s",
        channelId: "c",
        createdBy: "alice",
        createdAt: now,
        expiresAt: "2026-10-22T12:00:00Z",
        maxUses: 1,
        revoked: false,
        joins: [],
      },
    ],
    entries: [
      {
        id: "e",
        spaceId: "s",
        channelId: "c",
        authorId: "alice",
        authorName: "Alice",
        title: "Guía",
        body: "Contenido",
        art: null,
        createdAt: now,
      },
    ],
  };
}
it("enforces invitation access even for legacy Entries after a Channel becomes private", () => {
  const source = state();
  expect(canAccessChannel(source, source.channels[0])).toBe(false);
  expect(canReadEntry(source, source.entries[0])).toBe(false);
  const result = redeemInvite(source, "test", now);
  if (!result.ok) throw result.error;
  expect(canReadEntry(result.value, result.value.entries[0])).toBe(true);
  expect(result.value.invites?.[0].joins).toMatchObject([{ userId: "bob" }]);
  const repeated = redeemInvite(result.value, "TEST", now);
  expect(repeated.ok && repeated.value.invites?.[0].joins).toHaveLength(1);
  expect(
    redeemInvite({ ...result.value, ownerId: "carol" }, "TEST", now).ok,
  ).toBe(false);
  expect(redeemInvite(source, "TEST", "2026-10-23T12:00:00Z").ok).toBe(false);
  source.invites![0].revoked = true;
  expect(redeemInvite(source, "TEST", now).ok).toBe(false);
});
it("restricts Global promotion to roles with permission and never promotes a private Entorno", () => {
  const source = state(),
    space = source.spaces[0];
  expect(canPromoteEntry(source, space)).toBe(false);
  space.presentation!.roles.push({
    id: "r",
    name: "Editor",
    color: "mint",
    memberIds: ["bob"],
    publishGlobal: true,
  });
  expect(canPromoteEntry(source, space)).toBe(true);
  space.visibility = "private";
  expect(canPromoteEntry(source, space)).toBe(false);
});
it("keeps review submissions outside public readers and lets only moderators approve them", () => {
  const source = state();
  source.channels[0].access = "open";
  const result = queueMutation(
    source,
    {
      type: "entry",
      entry: { ...source.entries[0], authorId: "bob", audience: "space" },
    },
    "op",
    true,
  );
  if (!result.ok) throw result.error;
  expect(result.value.entries[0].reviewStatus).toBe("pending");
  expect(
    canReadEntry(
      { ...result.value, ownerId: "carol" },
      result.value.entries[0],
    ),
  ).toBe(false);
  expect(moderateEntry(result.value, "e", "published").ok).toBe(false);
  const approved = moderateEntry(
    { ...result.value, ownerId: "alice" },
    "e",
    "published",
  );
  expect(approved.ok && approved.value.entries[0].reviewStatus).toBe(
    "published",
  );
});
it("applies link filtering and slow mode to participants without changing prior state", () => {
  const source = state();
  source.channels[0].access = "open";
  const message = {
    id: "m",
    channelId: "c",
    authorId: "bob",
    authorName: "Bob",
    body: "https://example.com",
    createdAt: now,
  };
  expect(
    queueMutation(source, { type: "message", message }, "link", true).ok,
  ).toBe(false);
  source.messages = [
    {
      ...message,
      id: "previous",
      body: "Hola",
      createdAt: "2026-10-21T11:59:55Z",
    },
  ];
  expect(
    queueMutation(
      source,
      { type: "message", message: { ...message, body: "Otra vez" } },
      "slow",
      true,
    ).ok,
  ).toBe(false);
  expect(source.messages).toHaveLength(1);
});
