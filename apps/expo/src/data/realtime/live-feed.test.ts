import { emptySocialState, type SocialMessage } from "@nhur/domain";
import { createStore } from "zustand/vanilla";
import type { SocialActions } from "@/features/social/social-context";
import { LiveFeed } from "./live-feed";

const message = (id: string): SocialMessage => ({
  id, channelId: "c", authorId: "ana", authorName: "Ana", body: "Hola", createdAt: "2026-12-01T10:00:00.000Z",
});
const group = { id: "mesa", name: "Mesa", description: "", spaceId: null, channelId: null, kind: "text" as const, access: "private" as const, ownerId: "ana", participantIds: ["ana", "me"] };
function setup() {
  const applyRemote = jest.fn(), sync = jest.fn(), refresh = jest.fn();
  const store = createStore(() => ({ ...emptySocialState("me"), conversations: [group] }));
  const actions = { applyRemote, sync, history: { refresh } } as unknown as SocialActions;
  return { applyRemote, sync, refresh, feed: new LiveFeed(store, actions) };
}
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

it("writes the messages of one moment once and drops malformed ones", () => {
  const { feed, applyRemote } = setup();
  feed.receive("message", { message: message("a") });
  feed.receive("message", { message: { id: "broken" } });
  feed.receive("message", undefined);
  feed.receive("message_patch", { id: "on-disk", patch: { body: "Editado" } });
  jest.runAllTimers();
  expect(applyRemote.mock.calls).toEqual([[{ messages: [message("a")], patches: [{ id: "on-disk", patch: { body: "Editado" } }] }]]);
});
it("applies the rows of a Channel or a Space and ignores unknown collections", () => {
  const { feed, applyRemote } = setup();
  const pin = { channelId: "c", messageId: "a", pinnedBy: "ana", pinnedAt: "now" };
  feed.receive("feature", { upsert: { pins: [pin], outbox: [{}] }, remove: { votes: ["e:b:ana"] } });
  expect(applyRemote).toHaveBeenCalledWith({ upsert: { pins: [pin] }, remove: { votes: ["e:b:ana"] } });
  feed.receive("feature", { upsert: { pins: [{}] } });
  expect(applyRemote).toHaveBeenCalledTimes(1);
});
it("asks for the copy once and reads what a conversation missed through its history", () => {
  const { feed, sync, refresh } = setup();
  feed.receive("direct", { message: { ...message("dmmsg:a"), channelId: "dm:ana" } });
  feed.refresh();
  feed.catchUpSoon("c");
  feed.catchUpSoon("c");
  jest.runAllTimers();
  expect(sync).toHaveBeenCalledTimes(1);
  expect(refresh.mock.calls).toEqual([["c"]]);
});
it("does not ask for the whole copy with each message of a group", () => {
  const { feed, sync, applyRemote } = setup();
  feed.receive("direct", { message: { ...message("a"), channelId: "mesa" } });
  jest.runAllTimers();
  expect(applyRemote).toHaveBeenCalledTimes(1);
  expect(sync).not.toHaveBeenCalled();
});
