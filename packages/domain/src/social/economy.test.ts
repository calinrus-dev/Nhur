import {
  buyItem,
  defaultEconomy,
  lxBalance,
  platformFeeUnits,
  rewardEntry,
  supportEntry,
  unlockEntry,
} from "./economy";
import { emptySocialState, queueMutation, type SocialState } from "./model";
import { isSocialState } from "./validation";
import { encodeMedia } from "./message-content";
const now = "2026-10-21T12:00:00Z";
function state(): SocialState {
  return {
    ...emptySocialState("alice"),
    memberships: ["space"],
    economy: defaultEconomy(),
    spaces: [
      {
        id: "space",
        name: "Arte",
        description: "",
        category: "Arte",
        accent: "mint",
        art: "pixel",
        visibility: "public",
        rules: [],
        ownerId: "alice",
      },
    ],
    channels: [
      {
        id: "channel",
        spaceId: "space",
        name: "Canal",
        description: "",
        imageCost: 10,
      },
    ],
    entries: [
      {
        id: "entry",
        spaceId: "space",
        channelId: null,
        authorId: "bob",
        authorName: "Bob",
        title: "Guía",
        body: "Contenido",
        art: null,
        createdAt: now,
        audience: "global",
        unlockPrice: 10,
        creatorPlan: "glow",
      },
    ],
  };
}
it("purchases atomically, refuses duplicates and never permits a negative balance", () => {
  const original = state(),
    first = buyItem(original, "bubble-orbit", "buy1", now);
  expect(first.ok).toBe(true);
  if (!first.ok) return;
  expect(lxBalance(first.value)).toBe(60);
  expect(original.economy?.owned).toEqual([]);
  expect(buyItem(first.value, "bubble-orbit", "buy2", now).ok).toBe(false);
  const second = buyItem(first.value, "bubble-glass", "buy2", now);
  if (!second.ok) throw second.error;
  expect(lxBalance(second.value)).toBe(0);
  expect(buyItem(second.value, "emotes-night", "buy3", now).ok).toBe(false);
  expect(isSocialState(second.value, "alice")).toBe(true);
});
it("unlocks once, keeps visibility requirements and records the fee in integer units", () => {
  const source = state();
  source.entries[0].creatorPlan = "glow_up";
  const result = unlockEntry(source, "entry", "unlock", now);
  if (!result.ok) throw result.error;
  expect(lxBalance(result.value)).toBe(90);
  expect(result.value.economy?.transactions[0]).toMatchObject({
    units: 1000,
    feeUnits: 100,
    deltaUnits: -1000,
  });
  const repeat = unlockEntry(result.value, "entry", "another", now);
  expect(repeat.ok && lxBalance(repeat.value)).toBe(90);
  source.entries[0].audience = "space";
  source.memberships = [];
  expect(unlockEntry(source, "entry", "u", now).ok).toBe(false);
  expect(platformFeeUnits(2500)).toBe(250);
});
it("supports the canonical author, prevents self-support and makes retried donations idempotent", () => {
  const original = state(),
    result = supportEntry(original, "entry", 25, "gift", now);
  if (!result.ok) throw result.error;
  expect(lxBalance(result.value)).toBe(75);
  expect(result.value.supportLedger?.[0]).toMatchObject({
    fromId: "alice",
    toId: "bob",
    amount: 25,
    fee: 2.5,
  });
  const repeated = supportEntry(result.value, "entry", 25, "gift", now);
  expect(repeated.ok && repeated.value.supportLedger).toHaveLength(1);
  expect(supportEntry(result.value, "entry", 10, "gift", now).ok).toBe(false);
  original.entries[0].authorId = "alice";
  expect(supportEntry(original, "entry", 5, "self", now).ok).toBe(false);
  original.entries[0].authorId = "bob";
  original.entries[0].creatorPlan = "free";
  expect(supportEntry(original, "entry", 5, "free", now).ok).toBe(true);
});
it("credits unique publication and visitor receipts, excludes self-views and pays the same on every plan", () => {
  const original = state();
  original.entries[0].authorId = "alice";
  original.economy!.plan = "glow_up";
  const first = rewardEntry(original, "entry", "publish", "", now);
  if (!first.ok) throw first.error;
  expect(lxBalance(first.value)).toBe(105);
  const repeated = rewardEntry(first.value, "entry", "publish", "", now);
  expect(repeated.ok && lxBalance(repeated.value)).toBe(105);
  expect(rewardEntry(first.value, "entry", "view", "alice", now).ok).toBe(
    false,
  );
  const visit = rewardEntry(first.value, "entry", "view", "bob", now);
  expect(visit.ok && lxBalance(visit.value)).toBe(106);
});
it("charges an image once in the same transaction as the message and rolls back an unaffordable send", () => {
  const source = state(),
    body = encodeMedia({
      id: "12345678-1234-4123-8123-123456789012",
      kind: "image",
      name: "photo.png",
      mime: "image/png",
      size: 10,
    });
  const message = {
    id: "m",
    channelId: "channel",
    authorId: "alice",
    authorName: "Alice",
    body,
    createdAt: now,
  };
  const result = queueMutation(
    source,
    { type: "message", message },
    "op",
    true,
  );
  if (!result.ok) throw result.error;
  expect(lxBalance(result.value)).toBe(90);
  expect(result.value.economy?.transactions[0].feeUnits).toBe(100);
  const repeat = queueMutation(
    result.value,
    { type: "message", message },
    "op2",
    true,
  );
  expect(repeat.ok && lxBalance(repeat.value)).toBe(90);
  source.channels[0].imageCost = 500;
  expect(
    queueMutation(source, { type: "message", message }, "expensive", true).ok,
  ).toBe(false);
  expect(source.messages).toEqual([]);
});
it("does not send local pricing through the remote contract", () => {
  const source = state(),
    entry = { ...source.entries[0], authorId: "alice" };
  expect(
    queueMutation(source, { type: "entry", entry }, "remote", false).ok,
  ).toBe(false);
  expect(source.outbox).toEqual([]);
});
