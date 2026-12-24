import type { SocialMask, WikiPage } from "../social/features";
import { applyMutation, emptySocialState, type SocialEntry, type SocialMessage, type SocialMutation, type SocialState } from "../social/model";
import { canReadEntry, redeemInvite } from "../social/publishing";
import { canReadConversation } from "../social/conversations";
import { isSocialState } from "../social/validation";
import { canReadChannel, canWriteChannel } from "../channels/access";
import { messageRights } from "../chat/access";
import { coveredLine, entryRating, opensWiki, setSensitiveChoice, veilOf, visibleSpace } from "./access";
import { ageBand, birthDateOf, isBirthDate, reachesAge, yearsSince } from "./age";
import { ownDirectPolicy, ownPrivacy, privacyOptions, quietHour, sendsReceipt } from "./privacy";
import { strictestRating } from "./rating";
import type { AgeRecord, ContentRating } from "./types";

const at = "2026-12-24T10:00:00.000Z", now = Date.parse(at);
/** Their birthday is on 1 January, so they have those years on any day. */
const born = (years: number) => `${new Date().getUTCFullYear() - years}-01-01`;
const declared = (years: number): AgeRecord => ({ birthDate: born(years), declaredAt: at });
const adult = declared(30), proven: AgeRecord = { ...adult, proof: { threshold: 18, method: "demo", at } };
const mark = (age: ContentRating["age"], ...reasons: ContentRating["reasons"]): ContentRating => ({ age, reasons });

const entry = (id: string, extra: Partial<SocialEntry> = {}): SocialEntry =>
  ({ id, spaceId: "s", channelId: null, authorId: "ana", authorName: "Ana", title: id, body: "Hola", art: null, createdAt: at, ...extra });
const message = (id: string, extra: Partial<SocialMessage> = {}): SocialMessage =>
  ({ id, channelId: "c", authorId: "ana", authorName: "Ana", body: "El mayordomo", createdAt: at, ...extra });
function world(age?: AgeRecord, extra: Partial<SocialState> = {}): SocialState {
  const space = { description: "", category: "", art: "role", accent: "cyan", rules: [], visibility: "public" } as const;
  return {
    ...emptySocialState("me"),
    age,
    spaces: [{ ...space, rules: [], id: "s", name: "Casa", ownerId: "ana" }, { ...space, rules: [], id: "mine", name: "Mío", ownerId: "me" }],
    channels: [{ id: "c", spaceId: "s", name: "General", description: "" }],
    memberships: ["s", "mine"],
    ...extra,
  };
}
const rateSpace = (state: SocialState, id: string, rating: ContentRating): SocialState => ({
  ...state,
  spaces: state.spaces.map((space) => (space.id === id
    ? { ...space, presentation: { icon: "", layout: "list", welcome: "", slowMode: 0, requireReview: false, allowLinks: true, roles: [], rating } }
    : space)),
});
function apply(state: SocialState, mutation: SocialMutation) {
  const result = applyMutation(state, mutation);
  if (!result.ok) throw result.error;
  return result.value;
}
const rejects = (state: SocialState, mutation: SocialMutation) => expect(applyMutation(state, mutation).ok).toBe(false);

describe("age", () => {
  test("only real days of the past are a birth date", () => {
    expect(birthDateOf(29, 2, 2008, now)).toBe("2008-02-29");
    expect(birthDateOf(29, 2, 2009, now)).toBeNull();
    expect(birthDateOf(25, 12, 2026, now)).toBeNull();
    expect(birthDateOf(1, 1, 1850, now)).toBeNull();
    expect(isBirthDate("2008-2-9", now)).toBe(false);
  });
  test("the years change on the birthday", () => {
    expect(yearsSince("2008-12-25", now)).toBe(17);
    expect(yearsSince("2008-12-24", now)).toBe(18);
    expect(ageBand({ birthDate: "2008-12-25", declaredAt: at }, now)).toBe("teen");
  });
  test("a declared date closes doors and never opens +18", () => {
    expect([15, 17, 30].map((years) => reachesAge({ age: declared(years) }, 16))).toEqual([false, true, true]);
    expect(reachesAge({ age: adult }, 18)).toBe(false);
    expect(reachesAge({ age: proven }, 18)).toBe(true);
    expect(reachesAge({ age: { ...proven, birthDate: born(17) } }, 18)).toBe(false);
    expect(reachesAge({ age: undefined }, 16)).toBe(false);
    expect(reachesAge({ age: undefined }, 0)).toBe(true);
  });
  test("it is said once, and below the minimum neither the date is kept nor a second try works", () => {
    const state = apply(world(), { type: "age_declare", birthDate: born(20), at: new Date().toISOString() });
    rejects(state, { type: "age_declare", birthDate: born(30), at });
    const corrected = apply(state, { type: "age_correct", birthDate: born(30), at });
    expect(corrected.age?.birthDate).toBe(born(20));
    rejects(corrected, { type: "age_correct", birthDate: born(31), at });

    const young = apply(world(), { type: "age_declare", birthDate: born(12), at: new Date().toISOString() });
    expect(young.age).toEqual({ declaredAt: expect.any(String), refused: true });
    rejects(young, { type: "age_declare", birthDate: born(20), at });
    rejects(young, { type: "message", message: message("m", { authorId: "me" }) });
    expect(applyMutation(young, { type: "block", userId: "ana" }).ok).toBe(true);
  });
  test("only the demonstration can say that it was checked, and not against the date", () => {
    const proof = { threshold: 18, method: "demo", at } as const;
    rejects(world(adult), { type: "age_prove", proof });
    const demo = { ...world(adult), ownerId: "demo-v1" };
    expect(reachesAge(apply(demo, { type: "age_prove", proof }), 18)).toBe(true);
    rejects({ ...demo, age: declared(17) }, { type: "age_prove", proof });
  });
  test("it travels with the stored state", () => {
    expect(isSocialState({ ...world(proven), sensitive: { gore: "hide" } }, "me")).toBe(true);
    expect(isSocialState({ ...world(), age: { declaredAt: at, birthDate: "ayer" } }, "me")).toBe(false);
  });
});

describe("what each age can open", () => {
  test("what is inside is at least what is outside", () => {
    expect(strictestRating(mark(16, "violence"), undefined, mark(0, "spoiler"))).toEqual(mark(16, "violence", "spoiler"));
    const state = rateSpace(world(proven, { channels: [{ id: "c", spaceId: "s", name: "", description: "", rating: mark(18, "gore") }] }), "s", mark(16, "violence"));
    expect(entryRating(state, entry("e", { channelId: "c" }))).toEqual(mark(18, "violence", "gore"));
  });
  test("a Space for adults disappears with everything in it", () => {
    const closed = rateSpace(world(adult, { messages: [message("m")] }), "s", mark(18)), open = { ...closed, age: proven };
    const [space] = closed.spaces, [channel] = closed.channels;
    for (const [state, seen] of [[closed, false], [open, true]] as const) {
      expect(visibleSpace(state, space)).toBe(seen);
      expect(canReadChannel(state, channel)).toBe(seen);
      expect(canWriteChannel(state, channel).ok).toBe(seen);
      expect(canReadConversation(state, "c")).toBe(seen);
      expect(canReadEntry(state, entry("e"))).toBe(seen);
      expect(opensWiki(state, "s")).toBe(seen);
      expect(applyMutation({ ...state, memberships: [] }, { type: "join", spaceId: "s" }).ok).toBe(seen);
      const invite = { id: "i", code: "ABC", spaceId: "s", channelId: null, createdBy: "ana", createdAt: at, expiresAt: "2999-01-01T00:00:00Z", maxUses: null, revoked: false, joins: [] };
      expect(redeemInvite({ ...state, memberships: [], invites: [invite] }, "ABC", at).ok).toBe(seen);
    }
  });
  test("a role that reads a Channel does not go over the age", () => {
    const channel = { id: "c", spaceId: "s", name: "", description: "", rating: mark(18), access: "invite" as const, roleAccess: [{ roleId: "r", read: true, write: true }] };
    const state = world(adult, { channels: [channel] });
    state.spaces[0].presentation = { icon: "", layout: "list", welcome: "", slowMode: 0, requireReview: false, allowLinks: true, roles: [{ id: "r", name: "R", color: "cyan", memberIds: ["me"] }] };
    expect(canReadChannel(state, channel)).toBe(false);
    expect(canReadChannel({ ...state, age: proven }, channel)).toBe(true);
  });
  test("whoever opens a Space for adults keeps looking after it, unless they are a minor", () => {
    const state = rateSpace(world(adult), "mine", mark(18));
    expect(visibleSpace(state, state.spaces[1])).toBe(true);
    expect(visibleSpace({ ...state, age: declared(17) }, state.spaces[1])).toBe(false);
  });
  test("each reason can be shown, covered or hidden", () => {
    const spoiler = mark(0, "spoiler"), item = entry("e", { rating: spoiler });
    const show = setSensitiveChoice(world(), "spoiler", "show"), hide = setSensitiveChoice(world(), "spoiler", "hide");
    expect([world(), show, hide].map((state) => veilOf(state, spoiler))).toEqual(["cover", "none", "hide"]);
    expect([world(), show, hide].map((state) => canReadEntry(state, item))).toEqual([true, true, false]);
    expect(canReadEntry(hide, { ...item, authorId: "me" })).toBe(true);
    expect(veilOf(show, mark(18, "spoiler"))).toBe("closed");
    expect(veilOf(show, mark(0, "spoiler", "gore"))).toBe("cover");
  });
  test("a covered message says nothing of what it holds", () => {
    const covered = message("m", { rating: mark(0, "spoiler") }), adultOnly = message("n", { rating: mark(18, "gore") });
    const state = world(adult, { messages: [covered, adultOnly] });
    expect(coveredLine(state, covered)).toBe("Mensaje tapado · Destripe");
    expect(coveredLine(state, adultOnly)).toBe("Mensaje no disponible para tu cuenta");
    expect(coveredLine(state, { ...covered, authorId: "me" })).toBeUndefined();
    expect(coveredLine(state, { ...covered, authorId: "me" }, true)).toBe("Mensaje tapado · Destripe");
    expect(messageRights(state, adultOnly)).toMatchObject({ open: false, reply: false, react: false, report: true });
  });
});

describe("who marks", () => {
  const target = { kind: "entry", id: "e" } as const;
  const rate = (rating: ContentRating | null): SocialMutation => ({ type: "content_rate", target, rating, at });
  const team = (state: SocialState): SocialState => ({ ...state, spaces: state.spaces.map((space) => (space.id === "s" ? { ...space, moderators: ["me"], ownerId: "eva" } : space)) });

  test("its author and the team, nobody else", () => {
    rejects(world(adult, { entries: [entry("e")] }), rate(mark(16)));
    expect(apply(world(adult, { entries: [entry("e", { authorId: "me" })] }), rate(mark(16))).entries[0].rating).toEqual(mark(16));
    expect(apply(team(world(adult, { entries: [entry("e")] })), rate(mark(16, "gore"))).entries[0].rating).toEqual({ ...mark(16, "gore"), team: true });
  });
  test("what the team raised, only the team lowers", () => {
    const raised = { ...mark(16, "gore"), team: true as const };
    const author = world(adult, { entries: [entry("e", { authorId: "me", rating: raised })] });
    rejects(author, rate(null));
    rejects(author, rate(mark(18)));
    expect(apply(author, rate(mark(18, "gore"))).entries[0].rating).toEqual({ ...mark(18, "gore"), team: true });
    expect(apply(team(world(adult, { entries: [entry("e", { rating: raised })] })), rate(null)).entries[0].rating).toBeUndefined();
  });
  test("saving the whole thing again does not lose the mark of the team, nor invents one", () => {
    const raised = { ...mark(16, "gore"), team: true as const };
    const page: WikiPage = { id: "w", spaceId: "s", categoryId: null, title: "T", summary: "", cover: null, body: "", infobox: [], tags: [], authorId: "me", authorName: "Yo", status: "draft", createdAt: at, updatedAt: at };
    const mask: SocialMask = { id: "k", ownerId: "me", spaceId: "s", name: "K", tagline: "", avatar: null, cover: null, color: "#ffffff", sections: [], updatedAt: at };
    const state = world(adult, { wikiPages: [{ ...page, rating: raised }], masks: [{ ...mask, rating: raised }] });
    expect(apply(state, { type: "wiki_page_save", page }).wikiPages![0].rating).toEqual(raised);
    expect(apply(state, { type: "mask_save", mask: { ...mask, rating: mark(0) } }).masks![0].rating).toEqual(raised);
    expect(apply(world(adult), { type: "mask_save", mask: { ...mask, rating: raised } }).masks![0].rating).toEqual(mark(16, "gore"));
  });
  test("nobody publishes above their own age", () => {
    const own = message("m", { authorId: "me", rating: mark(18) });
    rejects(world(declared(17)), { type: "message", message: own });
    expect(applyMutation(world(adult), { type: "message", message: own }).ok).toBe(true);
    rejects(world(adult), { type: "message", message: { ...own, rating: { age: 12, reasons: [] } as never } });
  });
  test("marking a message empties the quotes that repeat it", () => {
    const state = world(adult, { messages: [message("m", { authorId: "me" }), message("n", { replyTo: { id: "m", authorName: "Yo", preview: "El mayordomo" } })] });
    const next = apply(state, { type: "content_rate", target: { kind: "message", id: "m" }, rating: mark(0, "spoiler"), at });
    expect(next.messages[1].replyTo?.preview).toBe("Mensaje tapado · Destripe");
  });
});

describe("care", () => {
  test("presence and receipts start closed, and a choice already made stays", () => {
    expect(ownPrivacy(world())).toMatchObject({ presence: "private", receipts: "private" });
    const chosen = { ...ownPrivacy(world()), presence: "everyone", receipts: "all" } as const;
    expect(ownPrivacy(world(adult, { privacy: chosen }))).toEqual(chosen);
    expect(sendsReceipt(world(), "c", false)).toBe(false);
    expect(sendsReceipt(world(), "dm:ana", true)).toBe(true);
  });
  test("a minor can close more, but not open to strangers", () => {
    const teen = world(declared(17), { directPolicy: "shared", privacy: { ...ownPrivacy(world()), presence: "everyone", receipts: "all", directMessages: "everyone" } });
    expect(ownPrivacy(teen)).toMatchObject({ presence: "mutual", receipts: "mutual", directMessages: "invite" });
    expect(ownPrivacy({ ...teen, privacy: { ...teen.privacy!, presence: "nobody" } }).presence).toBe("nobody");
    expect(ownDirectPolicy(teen)).toBe("existing");
    expect(privacyOptions(teen).directPolicy).not.toContain("shared");
    // A screen that reads them again must not take them for new.
    expect(privacyOptions({ ...teen })).toBe(privacyOptions(teen));
    rejects(teen, { type: "direct_policy", policy: "shared" });
    expect(applyMutation(teen, { type: "direct_policy", policy: "closed" }).ok).toBe(true);
    expect([21, 22, 7, 8].map((hour) => quietHour(teen, hour))).toEqual([false, true, true, false]);
    expect(quietHour(world(adult), 23)).toBe(false);
  });
  test("a Space can be reported once for each thing, and never one's own", () => {
    const report = (id: string, spaceId = "s"): SocialMutation =>
      ({ type: "care_report", report: { id, target: { kind: "space", id: spaceId }, category: "hate", reason: "Insultos", createdAt: at } });
    const state = apply(apply(world(), report("1")), report("2"));
    expect(state.careReports).toHaveLength(1);
    rejects(state, report("3", "mine"));
    rejects(state, report("4", "gone"));
  });
});
