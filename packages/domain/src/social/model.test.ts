import {
  emptySocialState,
  queueMutation,
  mergeSnapshot,
  identityFor,
  chatBubblePresets,
  chatFonts,
  legacyChatBubbleStyles,
  type SocialEntry,
} from "./model";
import { encodeMedia } from "./message-content";
import { isSocialState } from "./validation";
import { ENTRY_BODY_LIMIT, ENTRY_DRAFT_BODY_LIMIT } from "../entities/entry";
it("inherits identity and ignores object prototype properties", () => {
  const local = emptySocialState("alice");
  local.profile.identities = { s: "En el Entorno", c: "Máscara" };
  expect(identityFor(local, "s", "c")).toBe("Máscara");
  expect(identityFor(local, "s")).toBe("En el Entorno");
  expect(identityFor(local, "__proto__", "constructor")).toBe(
    local.profile.name,
  );
});
const state = () => ({
  ...emptySocialState("alice"),
  spaces: [
    {
      id: "s",
      name: "Entorno",
      description: "",
      category: "Arte",
      art: "pixel" as const,
      accent: "cyan" as const,
      rules: [],
      visibility: "public" as const,
    },
  ],
  channels: [{ id: "c", spaceId: "s", name: "Canal", description: "" }],
});
const entry: SocialEntry = {
  id: "e",
  spaceId: "s",
  channelId: "c",
  authorId: "alice",
  authorName: "A",
  title: "Hola",
  body: "Contenido",
  art: null,
  createdAt: "2026-09-20T12:00:00Z",
};
it("keeps larger local drafts and templates separate from the publication limit", () => {
  const body = "a".repeat(ENTRY_BODY_LIMIT + 1);
  const local = emptySocialState("alice");
  const draft = { ...entry, spaceId: null, channelId: null, body, updatedAt: entry.createdAt };
  local.drafts = [draft];
  local.templates = [{ id: draft.id, title: draft.title, body, art: null, updatedAt: draft.updatedAt }];
  expect(isSocialState(JSON.parse(JSON.stringify(local)), "alice")).toBe(true);
  expect(queueMutation(local, { type: "entry", entry: draft }, "op", false).ok).toBe(false);
  expect(isSocialState({ ...local, drafts: [{ ...draft, body: "x".repeat(ENTRY_DRAFT_BODY_LIMIT + 1) }] }, "alice")).toBe(false);
});
it("rejects publication before membership and cross-space channels", () => {
  expect(queueMutation(state(), { type: "entry", entry }, "op", false).ok).toBe(
    false,
  );
  expect(
    queueMutation(
      { ...state(), memberships: ["s"] },
      { type: "entry", entry: { ...entry, spaceId: null } },
      "op",
      false,
    ).ok,
  ).toBe(false);
});
it("commits publication and outbox together without changing prior state", () => {
  const original = { ...state(), memberships: ["s"] };
  const result = queueMutation(original, { type: "entry", entry }, "op", false);
  expect(result.ok && result.value.entries[0].id).toBe("e");
  expect(result.ok && result.value.outbox[0].id).toBe("op");
  expect(original.entries).toHaveLength(0);
});
it("never queues demo content for the server", () => {
  const result = queueMutation(
    state(),
    { type: "join", spaceId: "s" },
    "op",
    true,
  );
  expect(result.ok && result.value.outbox).toEqual([]);
});
it("removes revoked content on authoritative refresh", () => {
  expect(
    mergeSnapshot(
      { ...state(), entries: [entry] },
      emptySocialState("alice"),
      "now",
    ).entries,
  ).toEqual([]);
});
it("does not let transport fields replace the active owner, drafts or outbox", () => {
  const local = {
    ...state(),
    drafts: [
      {
        id: "draft",
        spaceId: null,
        channelId: null,
        title: "Saved",
        body: "My draft",
        art: null,
        updatedAt: "now",
      },
    ],
  };
  const remote = {
    ...emptySocialState("attacker"),
    drafts: [],
    outbox: [],
    version: 2,
  };
  const merged = mergeSnapshot(local, remote, "now");
  expect(merged.ownerId).toBe("alice");
  expect(merged.version).toBe(1);
  expect(merged.drafts).toEqual(local.drafts);
});
it("rejects another account cache, malformed outbox and future schema versions", () => {
  expect(isSocialState(state(), "bob")).toBe(false);
  expect(isSocialState({ ...state(), version: 2 }, "alice")).toBe(false);
  expect(
    isSocialState(
      {
        ...state(),
        outbox: [
          {
            id: "x",
            payload: { type: "entry" },
            attempts: 0,
            nextAttemptAt: 0,
            status: "pending",
            error: null,
          },
        ],
      },
      "alice",
    ),
  ).toBe(false);
  expect(isSocialState(state(), "alice")).toBe(true);
});

it("loads existing caches and keeps device appearance during an authoritative refresh", () => {
  const local = {
    ...state(),
    accent: "mint" as const,
    appearance: {
      frame: "prism" as const,
      bubble: "outline" as const,
      style: "rounded" as const,
      density: "compact" as const,
      cover: "pixel" as const,
    },
  };
  expect(isSocialState(state(), "alice")).toBe(true);
  expect(isSocialState(local, "alice")).toBe(true);
  expect(
    mergeSnapshot(local, emptySocialState("alice"), "now").appearance,
  ).toEqual(local.appearance);
  for (const bubble of legacyChatBubbleStyles) {
    for (const bubblePreset of chatBubblePresets) {
      const appearance = { ...local.appearance, bubble, bubblePreset, chatFont: "serif" as const };
      const restored = { ...local, appearance };
      expect(isSocialState(JSON.parse(JSON.stringify(restored)), "alice")).toBe(true);
      expect(mergeSnapshot(restored, emptySocialState("alice"), "now").appearance).toEqual(appearance);
    }
  }
  for (const chatFont of chatFonts) {
    expect(isSocialState({ ...local, appearance: { ...local.appearance, chatFont } }, "alice")).toBe(true);
  }
  expect(
    isSocialState({ ...local, appearance: { ...local.appearance, bubble: "aurora" } }, "alice"),
  ).toBe(false);
  expect(
    isSocialState({ ...local, appearance: { ...local.appearance, bubblePreset: "unknown" } }, "alice"),
  ).toBe(false);
  expect(
    isSocialState({ ...local, appearance: { ...local.appearance, chatFont: "unknown" } }, "alice"),
  ).toBe(false);
  expect(
    isSocialState(
      { ...local, appearance: { ...local.appearance, frame: "admin" } },
      "alice",
    ),
  ).toBe(false);
});
it("validates local Entorno presentation without turning role labels into permissions", () => {
  const local = state();
  const presentation = {
    icon: "🎨",
    layout: "cards",
    welcome: "Hola",
    slowMode: 15,
    requireReview: true,
    allowLinks: false,
    roles: [
      { id: "art", name: "Artista", color: "coral", memberIds: ["alice"] },
    ],
  };
  expect(
    isSocialState(
      { ...local, spaces: [{ ...local.spaces[0], presentation }] },
      "alice",
    ),
  ).toBe(true);
  expect(
    isSocialState(
      {
        ...local,
        spaces: [
          {
            ...local.spaces[0],
            presentation: { ...presentation, slowMode: -1 },
          },
        ],
      },
      "alice",
    ),
  ).toBe(false);
  expect(
    isSocialState(
      {
        ...local,
        spaces: [
          {
            ...local.spaces[0],
            presentation: {
              ...presentation,
              roles: [{ ...presentation.roles[0], color: "javascript" }],
            },
          },
        ],
      },
      "alice",
    ),
  ).toBe(false);
});

it("queues an unblock and keeps it effective across stale remote snapshots", () => {
  const original = { ...emptySocialState("alice"), blocked: ["bob", "noa"], blockedAccounts: [{ userId: "bob", name: "Bob" }] };
  const undone = queueMutation(original, { type: "unblock", userId: "bob" }, "operation", false);
  if (!undone.ok) throw undone.error;
  expect(undone.value.blocked).toEqual(["noa"]);
  expect(undone.value.blockedAccounts).toEqual([]);
  expect(undone.value.outbox[0].payload).toEqual({ type: "unblock", userId: "bob" });
  expect(isSocialState(undone.value, "alice")).toBe(true);
  expect(mergeSnapshot(undone.value, original, "now").blocked).toEqual(["noa"]);
});

it("keeps a pending plain-text direct in its peer thread and removes denied contacts on refresh", () => {
  const peerId = "11111111-1111-4111-8111-111111111110";
  const fresh = { ...state(), directContacts: [{ userId: peerId, name: "Sol", hasHistory: false, canSend: true }] };
  const op = { type: "direct_message" as const, peerId, messageId: "11111111-1111-4111-8111-111111111111", body: "Hola", createdAt: "2026-11-18T12:00:00Z" };
  const queued = queueMutation(fresh, op, "op", false);
  if (!queued.ok) throw queued.error;
  expect(isSocialState(queued.value, "alice")).toBe(true);
  expect(queued.value.messages.at(-1)).toMatchObject({id: "dmmsg:" + op.messageId, channelId: "dm:" + peerId, authorId: "alice", body: "Hola"});
  expect(queued.value.outbox.at(-1)?.payload).toEqual(op);
  expect(queueMutation(fresh, { ...op, body: "[nhur:chat:v1]\n{}" }, "other", false).ok).toBe(false);
  const rich = {
    ...op, kind: "roll" as const, body: "a".repeat(4000), mentions: [peerId], replyTo: { id: "dmmsg:x", authorName: "Sol", preview: "Hola" },
    roll: { formula: "1d6", dice: [], sides: 6, modifier: 0, total: 0 },
  };
  const { type: _type, peerId: _peer, messageId: _id, ...content } = rich;
  const sent = queueMutation(fresh, rich, "rich", false);
  expect(sent.ok && isSocialState(sent.value, "alice") && sent.value.messages.at(-1)).toMatchObject(content);
  expect(queueMutation(fresh, { ...op, body: "a".repeat(4001) }, "long", false).ok).toBe(false);
  const file = encodeMedia({ kind: "image", id: peerId, name: "a.png", mime: "image/png", size: 9 });
  expect(queueMutation(fresh, { ...op, body: file }, "file", false).ok).toBe(true);
  expect(queueMutation({ ...fresh, blocked: [peerId] }, op, "other", false).ok).toBe(false);
  expect(mergeSnapshot(queued.value, { ...fresh, directContacts: [] }, "later").messages.some((m) => m.id === "dmmsg:" + op.messageId)).toBe(false);
});

it("queues every Entry field the server stores and explains the ones it does not", () => {
  const joined = { ...state(), memberships: ["s"] };
  const full: SocialEntry = { ...entry, audience: "space", category: "Arte", tags: ["luz"], format: "poll", cover: "asset:world" };
  expect(queueMutation(joined, { type: "entry", entry: full }, "op", false).ok).toBe(true);
  for (const extra of [{ unlockPrice: 5 }, { kind: "template" as const }, { cover: "local:" + "a".repeat(36) }])
    expect(queueMutation(joined, { type: "entry", entry: { ...full, ...extra } }, "op", false).ok).toBe(false);
});
it("accepts twenty different reactions, as many as the server", () => {
  const reactions = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => ["r" + i, ["bob"]]));
  const message = { id: "m", channelId: "c", authorId: "bob", authorName: "Bob", body: "Hola", createdAt: "now" };
  expect(isSocialState({ ...state(), messages: [{ ...message, reactions: reactions(20) }] }, "alice")).toBe(true);
  expect(isSocialState({ ...state(), messages: [{ ...message, reactions: reactions(21) }] }, "alice")).toBe(false);
});
