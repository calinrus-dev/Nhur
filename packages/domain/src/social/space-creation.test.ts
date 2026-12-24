import { emptySocialState, mergeSnapshot, queueMutation, type SocialMutation } from "./model";
import { isSocialState } from "./validation";

const owner = "owner";
const spaceId = "11111111-1111-4111-8111-111111111111";
const generalChannelId = "22222222-2222-4222-8222-222222222222";
const create: SocialMutation = {
  type: "create_space",
  space: { id: spaceId, name: "Estudio", description: "Dibujo", category: "Arte", art: "pixel", rules: [], visibility: "public" },
  generalChannelId,
};
const add: SocialMutation = {
  type: "create_channel",
  channel: { id: "33333333-3333-4333-8333-333333333333", spaceId, name: "Taller", description: "" },
};

it("preserves dependent creations across local reloads, refresh and an uncertain receipt", () => {
  const empty = emptySocialState(owner);
  const first = queueMutation(empty, create, "operation-1", false);
  if (!first.ok) throw first.error;
  const second = queueMutation(first.value, add, "operation-2", false);
  if (!second.ok) throw second.error;
  expect(isSocialState(JSON.parse(JSON.stringify(second.value)), owner)).toBe(true);
  for (const snapshot of [empty, first.value, second.value]) {
    const merged = mergeSnapshot(second.value, snapshot, new Date().toISOString());
    expect(merged.spaces).toEqual([{ ...create.space, accent: "cyan", ownerId: owner }]);
    expect(merged.memberships).toEqual([spaceId]);
    expect(merged.channels.map((c) => c.id)).toEqual([generalChannelId, add.channel.id]);
    expect(merged.outbox.map((o) => o.id)).toEqual(["operation-1", "operation-2"]);
  }
});
it("keeps demo creations local and requires permission and active membership to add a Canal", () => {
  const result = queueMutation(emptySocialState(owner), create, "operation-1", true);
  if (!result.ok) throw result.error;
  expect(result.value.outbox).toEqual([]);
  expect(queueMutation({ ...result.value, ownerId: "another" }, add, "operation-2", false).ok).toBe(false);
  const roles = [{ id: "r", name: "Canales", color: "mint" as const, memberIds: ["another"], permissions: ["manage_channels" as const] }];
  const presentation = { icon: "", layout: "list" as const, welcome: "", slowMode: 0, requireReview: false, allowLinks: true, roles };
  const helped = { ...result.value, ownerId: "another", spaces: result.value.spaces.map((space) => ({ ...space, presentation })) };
  expect(queueMutation(helped, add, "operation-2", false).ok).toBe(true);
  expect(queueMutation({ ...result.value, memberships: [] }, add, "operation-2", false).ok).toBe(false);
});
