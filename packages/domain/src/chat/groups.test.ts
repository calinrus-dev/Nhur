import { emptySocialState, type SocialState } from "../social/model";
import { leaveGroup, saveGroup } from "./groups";

const world: SocialState = {
  ...emptySocialState("me"),
  blocked: ["foe"],
  directContacts: ["ana", "bea"].map((userId) => ({ userId, name: userId, canSend: true, hasHistory: false }))
    .concat({ userId: "shy", name: "shy", canSend: false, hasHistory: true }),
};
const save = (memberIds: string[], state = world, name = "Cena") => saveGroup(state, { type: "group_save", group: { id: "g", name, memberIds } });

it("only gathers people who accept messages from this account", () => {
  const made = save(["ana", "bea", "ana", "me"]);
  expect(made.ok && made.value.conversations).toEqual([expect.objectContaining({ access: "private", spaceId: null, participantIds: ["me", "ana", "bea"] })]);
  expect(save(["ana"]).ok).toBe(false);
  expect(save(["ana", "shy"]).ok).toBe(false);
  expect(save(["ana", "foe"]).ok).toBe(false);
  expect(save(["ana", "bea"], world, "  ").ok).toBe(false);
});
it("keeps someone who closed their messages later, and only lets its owner change it", () => {
  const made = save(["ana", "bea"]);
  if (!made.ok) throw made.error;
  const closed = { ...made.value, directContacts: [] };
  expect(save(["ana"], closed).ok).toBe(true);
  expect(save(["ana"], { ...closed, ownerId: "ana" }).ok).toBe(false);
});
it("takes the conversation with it when someone leaves", () => {
  const made = save(["ana", "bea"]);
  if (!made.ok) throw made.error;
  const message = { id: "m", channelId: "g", authorId: "ana", authorName: "ana", body: "Hola", createdAt: "2026-12-24T10:00:00Z" };
  const left = leaveGroup({ ...made.value, messages: [message, { ...message, id: "n", channelId: "other" }] }, { type: "group_leave", groupId: "g" });
  expect(left.ok && [left.value.conversations, left.value.messages.map((item) => item.id)]).toEqual([[], ["n"]]);
});
