import type { SocialComment, WikiCategory, WikiPage } from "../social/features";
import { applyMutation, emptySocialState, type SocialEntry, type SocialMutation, type SocialState } from "../social/model";
import { commentThreads } from "./comments";
import { rankForYou } from "./feed";
import { quizScore } from "./questions";

const at = "2026-12-20T10:00:00.000Z";
const question = (id: string, props: object) => ({ id, type: "poll" as const, props: { question: "¿?", options: ["a", "b", "c"], ...props }, children: [] });
const blocks = [question("poll", {}), question("many", { multiple: true }), question("quiz", { answers: [1] }), question("quiz-2", { answers: [0, 2] })];
const entry = (id: string, extra: Partial<SocialEntry> = {}): SocialEntry => ({
  id, spaceId: "home", channelId: null, authorId: "ana", authorName: "Ana", title: id, body: "[nhur:document:v1]\n" + JSON.stringify(blocks), art: null, createdAt: at, ...extra,
});
function start(): SocialState {
  const space = { description: "", category: "", art: "role", accent: "cyan", rules: [], visibility: "public" } as const;
  return {
    ...emptySocialState("me"),
    spaces: [
      { ...space, rules: [], id: "home", name: "Casa", ownerId: "ana" },
      { ...space, rules: [], id: "mine", name: "Mío", ownerId: "me" },
      { ...space, rules: [], id: "away", name: "Lejos", ownerId: "ana" },
    ],
    memberships: ["home", "mine"],
    entries: [entry("e1")],
  };
}
function apply(state: SocialState, ...mutations: SocialMutation[]) {
  return mutations.reduce((current, mutation) => {
    const result = applyMutation(current, mutation);
    if (!result.ok) throw result.error;
    return result.value;
  }, state);
}
const rejects = (state: SocialState, mutation: SocialMutation) => expect(applyMutation(state, mutation).ok).toBe(false);
const vote = (blockId: string, choices: number[]): SocialMutation => ({ type: "vote", entryId: "e1", blockId, choices, at });
const comment = (id: string, extra: Partial<SocialComment> = {}): SocialMutation => ({
  type: "comment_save",
  comment: { id, target: "entry", targetId: "e1", spaceId: "home", parentId: null, authorId: "me", authorName: "Yo", body: "Hola", createdAt: at, likes: [], ...extra },
});

test("a poll keeps one vote per person and a quiz question is answered once", () => {
  const state = apply(start(), vote("poll", [0]), vote("poll", [2]), vote("many", [2, 0]), vote("quiz", [1]));
  expect(state.votes?.filter((item) => item.blockId === "poll").map((item) => item.choices)).toEqual([[2]]);
  rejects(state, vote("quiz", [0]));
  rejects(state, vote("poll", [0, 1]));
  rejects(state, vote("poll", [3]));
  rejects(state, vote("missing", [0]));
  expect(quizScore(blocks, state.votes!)).toEqual({ total: 2, answered: 1, right: 1 });
  expect(quizScore(blocks, apply(state, vote("quiz-2", [0])).votes!)).toEqual({ total: 2, answered: 2, right: 1 });
});

test("a repeated like does not count twice", () => {
  const on: SocialMutation = { type: "entry_like", entryId: "e1", on: true };
  const state = apply(start(), on, on);
  expect(state.entries[0].likeCount).toBe(1);
  expect(apply(state, { ...on, on: false }).entries[0].likeCount).toBe(0);
});

test("comments need membership and admit one level of replies", () => {
  const state = apply({ ...start(), entries: [entry("e1"), entry("e2", { spaceId: "away" })] }, comment("c1"), comment("c2", { parentId: "c1" }));
  expect(state.entries[0].commentCount).toBe(2);
  rejects(state, comment("c3", { parentId: "c2" }));
  rejects(state, comment("c3", { targetId: "e2", spaceId: "away" }));
  rejects(state, comment("c3", { authorId: "ana" }));
});

test("a deleted comment stays only while it has replies", () => {
  const removed = apply(start(), comment("c1"), comment("c2", { parentId: "c1" }), { type: "comment_remove", commentId: "c1", at });
  expect(removed.entries[0].commentCount).toBe(1);
  expect(commentThreads(removed, "entry", "e1", "recent")).toMatchObject([{ comment: { id: "c1", body: "", deletedAt: at }, replies: [{ id: "c2" }] }]);
  expect(commentThreads(apply(removed, { type: "comment_remove", commentId: "c2", at }), "entry", "e1", "recent")).toEqual([]);
});

const page = (extra: Partial<WikiPage> = {}): SocialMutation => ({
  type: "wiki_page_save",
  page: { id: "w1", spaceId: "home", categoryId: null, title: "Faro", summary: "", cover: null, body: "Luz", infobox: [], tags: [], authorId: "me", authorName: "Yo", status: "draft", createdAt: at, updatedAt: at, ...extra },
});
test("a member proposes a page and only the team publishes it", () => {
  const review = (approve: boolean, note: string): SocialMutation => ({ type: "wiki_page_review", pageId: "w1", approve, note, at });
  rejects(start(), page({ status: "approved" }));
  const sent = apply(start(), page(), page({ status: "submitted" }));
  rejects(sent, review(true, ""));
  const team = { ...sent, ownerId: "ana" };
  rejects(team, review(false, " "));
  rejects(team, page({ authorId: "ana", status: "draft" }));
  const returned = apply(team, review(false, "Falta el farero"));
  expect(returned.wikiPages).toMatchObject([{ status: "rejected", reviewNote: "Falta el farero" }]);
  const again = apply({ ...returned, ownerId: "me" }, page({ status: "submitted" }));
  expect(again.wikiPages![0].reviewNote).toBeUndefined();
  expect(apply({ ...again, ownerId: "ana" }, review(true, "")).wikiPages).toMatchObject([{ status: "approved", authorId: "me" }]);
});

test("categories nest up to three levels without loops", () => {
  const save = (id: string, parentId: string | null, extra: Partial<WikiCategory> = {}): SocialMutation => ({
    type: "wiki_category_save", category: { id, spaceId: "mine", parentId, name: id, description: "", icon: "book", cover: null, position: 0, ...extra },
  });
  const state = apply(start(), save("a", null), save("b", "a"), save("c", "b"), page({ spaceId: "mine", categoryId: "a", status: "approved" }));
  rejects(state, save("d", "c"));
  rejects(state, save("a", "c"));
  rejects(state, save("x", null, { spaceId: "home" }));
  const removed = apply(state, { type: "wiki_category_remove", categoryId: "a" });
  expect(removed.wikiCategories).toMatchObject([{ id: "b", parentId: null }, { id: "c", parentId: "b" }]);
  expect(removed.wikiPages![0].categoryId).toBeNull();
});

test("For you weighs following, membership and freshness, and explains it", () => {
  const now = Date.parse(at);
  const state: SocialState = {
    ...start(),
    follows: ["leo"],
    entries: [
      entry("away", { spaceId: "away" }),
      entry("home"),
      entry("followed", { authorId: "leo", createdAt: "2026-12-19T10:00:00.000Z" }),
      entry("hidden", { reviewStatus: "hidden" }),
    ],
  };
  const ranked = rankForYou(state, now);
  expect(ranked.map((item) => item.entry.id)).toEqual(["followed", "home", "away"]);
  expect(ranked[0].reasons).toEqual(["recent", "following", "member"]);
});
