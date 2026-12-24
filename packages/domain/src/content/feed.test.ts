import { emptySocialState, type SocialEntry, type SocialState } from "../social/model";
import { isShownLess, lessOfTag, rankForYou, showLess, whyForYou } from "./feed";

const at = "2026-12-20T10:00:00.000Z", now = Date.parse(at);
const entry = (id: string, authorId: string, tags: string[]): SocialEntry => ({
  id, spaceId: "home", channelId: null, authorId, authorName: authorId.toUpperCase(), title: id, body: "", art: null, createdAt: at, audience: "global", tags,
});
const start = (): SocialState => ({
  ...emptySocialState("me"),
  spaces: [{ id: "home", name: "Casa", ownerId: "ana", description: "", category: "", art: "role", accent: "cyan", rules: [], visibility: "public" }],
  memberships: ["home"],
  follows: ["ana"],
  likes: ["liked"],
  entries: [entry("followed", "ana", ["Rol"]), entry("other", "leo", ["Mapas"]), entry("liked", "eva", ["Rol", "Dados"])],
});
const order = (state: SocialState) => rankForYou(state, now).map((item) => item.entry.id);

it("names who, where and what each reason is about, with the reasons that order the feed", () => {
  const state = start(), [followed] = state.entries;
  const why = whyForYou(state, followed, now);
  expect(why).toEqual(expect.arrayContaining([
    { reason: "following", about: "ANA" }, { reason: "member", about: "Casa" }, { reason: "interest", about: "Rol" }, { reason: "recent", about: undefined },
  ]));
  expect(why.map((item) => item.reason)).toEqual(rankForYou(state, now).find((item) => item.entry.id === "followed")!.reasons);
});
it("puts down an author or a tag on request, hides nothing and can be undone", () => {
  const state = start();
  expect(order(state)[0]).toBe("followed");
  const lessAna = showLess(state, { authorId: "ana" }, true);
  expect(order(lessAna).at(-1)).toBe("followed");
  expect(order(lessAna)).toHaveLength(3);
  expect(order(showLess(lessAna, { authorId: "ana" }, false))).toEqual(order(state));
  // However the tag is written.
  const lessRole = showLess(state, { tag: "ROL" }, true);
  expect(lessOfTag(lessRole, "rol")).toBe(true);
  expect(isShownLess(lessRole, state.entries[2])).toBe(true);
  expect(order(lessRole)[0]).toBe("other");
});
