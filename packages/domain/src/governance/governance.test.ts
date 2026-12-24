import { applyMutation, emptySocialState, type SocialMutation, type SocialState } from "../social/model";
import {
  affectedView, appealRoute, availableMeasures, canDecideAppeal, canPropose, canReadLog, charterChanges, charterOf, claimOf, deskItems, evaluateFilters,
  filtersOf, findMeasure, homelessSpaces, isMilder, pendingCharter, publicLog, publishFiltered, recommendMeasure,
  type GovernanceSettings, type NewMeasure, type SpaceFilter,
} from "./index";

const at = "2026-12-20T10:00:00.000Z", now = Date.parse(at);
const after = (hours: number) => new Date(now + hours * 3_600_000).toISOString();
const uuid = "dbcb7616-1762-4f32-ab5a-dad99688b944";

function world(me = "mod"): SocialState {
  return {
    ...emptySocialState(me),
    memberships: ["s"],
    spaces: [{
      id: "s", name: "S", description: "d", category: "Arte", art: "role", accent: "cyan", visibility: "public", ownerId: "boss", admins: ["admin"], moderators: ["mod", "mod2"],
      rules: ["Sin insultos: Se discute la idea, no a la persona.", "Acredita"],
      presentation: {
        icon: "", layout: "list", welcome: "", slowMode: 0, requireReview: false, allowLinks: true,
        roles: [
          { id: "plain", name: "Plain", color: "mint", rank: 10, permissions: [], memberIds: ["bob"] },
          { id: "strong", name: "Strong", color: "mint", rank: 20, permissions: ["ban_members"], memberIds: [] },
        ],
      },
    }],
    channels: [{ id: "c", spaceId: "s", name: "C", description: "" }],
    messages: [{ id: "m", channelId: "c", authorId: "bob", authorName: "Bob", body: "Eres tonto", createdAt: at }],
    entries: [{ id: "e", spaceId: "s", channelId: null, authorId: "bob", authorName: "Bob", title: "Guía", body: "x", art: null, createdAt: at }],
  };
}
const as = (state: SocialState, me: string): SocialState => ({ ...state, ownerId: me });
const run = (state: SocialState, mutation: SocialMutation) => {
  const result = applyMutation(state, mutation);
  if (!result.ok) throw result.error;
  return result.value;
};
const rejects = (state: SocialState, mutation: SocialMutation) => expect(applyMutation(state, mutation).ok).toBe(false);
const measure = (change: Partial<NewMeasure> = {}): SocialMutation => ({
  type: "measure_apply", at,
  measure: { id: "k", spaceId: "s", targetId: "bob", kind: "mute", ruleId: "rule-1", reason: "Insultaste a alguien.", expiresAt: after(24), content: null, reportId: null, heldId: null, ...change },
});
const appeal: SocialMutation = { type: "appeal_send", caseId: "k", text: "Era una broma entre amigos.", at };
const decide = (outcome: "upheld" | "reduced" | "lifted", reduced: { kind: "mute" | "ban" | "warn"; expiresAt: string | null } | null = null): SocialMutation =>
  ({ type: "appeal_decide", caseId: "k", outcome, reply: "Lo hemos mirado.", reduced, at: after(1) });

describe("rules", () => {
  it("reads plain rules as a first version and keeps both forms in step", () => {
    const state = as(world(), "boss"), first = charterOf(state, state.spaces[0]);
    expect(first).toMatchObject({ version: 1, rules: [{ title: "Sin insultos", detail: "Se discute la idea, no a la persona." }, { title: "Acredita", detail: "" }] });
    const rules = [{ ...first.rules[0], detail: "Ni en broma." }, { id: "new", title: "Sin spam", detail: "" }];
    const saved = run(state, { type: "charter_save", spaceId: "s", version: 1, rules, note: "", at });
    expect(saved.spaces[0].rules).toEqual(["Sin insultos: Ni en broma.", "Sin spam"]);
    const charter = charterOf(saved, saved.spaces[0]);
    expect(charterChanges(charter, 1)).toMatchObject({ added: [{ id: "new" }], changed: [{ after: { id: "rule-1" } }], removed: [{ title: "Acredita" }] });
    expect(pendingCharter(saved, saved.spaces[0])).toBeNull();
    const member = as(saved, "bob");
    expect(pendingCharter(member, member.spaces[0])).toBe(1);
    const accepted = run(member, { type: "charter_accept", spaceId: "s", version: 2, at });
    expect(pendingCharter(accepted, accepted.spaces[0])).toBeNull();
    rejects(member, { type: "charter_accept", spaceId: "s", version: 1, at });
    rejects(saved, { type: "charter_save", spaceId: "s", version: 1, rules, note: "", at });
  });
  it("counts rules rewritten as plain text as a new version", () => {
    const state = run(as(world(), "boss"), { type: "charter_save", spaceId: "s", version: 1, rules: [{ id: "a", title: "Una", detail: "" }], note: "", at });
    state.spaces[0] = { ...state.spaces[0], rules: ["Una", "Otra"] };
    expect(charterOf(state, state.spaces[0])).toMatchObject({ version: 3, rules: [{ id: "a" }, { title: "Otra" }] });
  });
  it("only changes with permission", () => rejects(world("mod"), { type: "charter_save", spaceId: "s", version: 1, rules: [], note: "", at }));
});

describe("measures", () => {
  it("needs permission and more rank, and never falls on oneself", () => {
    const state = world("mod");
    rejects(state, measure({ targetId: "mod" }));
    rejects(state, measure({ targetId: "mod2" }));
    rejects(state, measure({ targetId: "admin" }));
    rejects(state, measure({ targetId: "boss" }));
    rejects(as(state, "bob"), measure({ targetId: "zoe" }));
    rejects(state, measure({ kind: "ban", expiresAt: null }));
    expect(availableMeasures(state, state.spaces[0], "bob", "message")).toEqual(["remove", "warn", "mute"]);
    expect(availableMeasures(state, state.spaces[0], "bob")).toEqual(["warn", "mute"]);
    expect(availableMeasures(as(state, "boss"), state.spaces[0], "admin")).toEqual(["warn", "mute", "kick", "ban"]);
    expect(availableMeasures(state, state.spaces[0], "mod")).toEqual([]);
  });
  it("needs a reason, a known rule and an end that makes sense", () => {
    rejects(world(), measure({ reason: " " }));
    rejects(world(), measure({ ruleId: "gone" }));
    rejects(world(), measure({ expiresAt: null }));
    rejects(world(), measure({ expiresAt: after(24 * 31) }));
    rejects(world(), measure({ kind: "warn" }));
    rejects(world(), measure({ kind: "remove", expiresAt: null }));
    expect(run(world(), measure({ ruleId: null })).measureCases![0]).toMatchObject({ ruleId: null, byOwner: false, actorId: "mod" });
  });
  it("withdraws the message with its reason, closes the report and puts everything back", () => {
    const state = { ...world(), memberReports: [{ id: "r", spaceId: "s", userId: "bob", reason: "Insulto", createdAt: at, messageId: "m" }] };
    const done = run(state, measure({ content: { kind: "message", id: "m" }, reportId: "r" }));
    expect(done.messages[0]).toMatchObject({ body: "", moderationReason: "Insultaste a alguien.", deletedAt: at });
    expect(done.messages[0].deletedBody).toBeUndefined();
    expect(done.memberReports![0].resolution?.outcome).toBe("acted");
    const back = run(done, { type: "measure_lift", caseId: "k", reason: "Me equivoqué", at: after(1) });
    expect(back.messages[0]).toEqual(state.messages[0]);
    expect(back.moderationActions![0].revokedAt).toBe(after(1));
  });
  it("gives back the team and the roles after an exit", () => {
    const out = run(world("boss"), measure({ targetId: "mod", kind: "kick", expiresAt: null }));
    expect(out.spaces[0].moderators).toEqual(["mod2"]);
    const roles = run(world("admin"), measure({ kind: "ban", expiresAt: null }));
    expect(roles.spaces[0].presentation!.roles[0].memberIds).toEqual([]);
    expect(run(roles, { type: "measure_lift", caseId: "k", reason: "Error", at }).spaces[0].presentation!.roles[0].memberIds).toEqual(["bob"]);
    expect(run(out, { type: "measure_lift", caseId: "k", reason: "Error", at }).spaces[0].moderators).toEqual(["mod2", "mod"]);
  });
  it("is lifted by who took it or by someone of the same rank, never by the person", () => {
    const done = run(world("admin"), measure());
    const lift: SocialMutation = { type: "measure_lift", caseId: "k", reason: "Error", at };
    rejects(as(done, "mod"), lift);
    rejects(as(done, "bob"), lift);
    expect(run(as(done, "boss"), lift).measureCases![0].lifted).toBeTruthy();
  });
  it("recommends one step more each time and does not punish someone in danger", () => {
    const state = world("admin"), space = state.spaces[0];
    expect(recommendMeasure(state, space, "bob", now)).toEqual({ kind: "warn", days: 0, earlier: 0 });
    const once = run(state, measure());
    expect(recommendMeasure(once, once.spaces[0], "bob", now)).toEqual({ kind: "mute", days: 1, earlier: 1 });
    expect(recommendMeasure(state, space, "bob", now, "threat")).toMatchObject({ kind: "ban", days: 0 });
    expect(recommendMeasure(state, space, "bob", now, "self_harm")).toMatchObject({ kind: "warn" });
    expect(recommendMeasure(world("mod"), space, "bob", now, "threat")).toMatchObject({ kind: "mute", days: 7 });
    expect(recommendMeasure(state, space, "admin", now)).toBeNull();
  });
  it("tells the person everything but who decided, and the members nothing about the person", () => {
    const done = run(world(), measure({ content: { kind: "message", id: "m" } }));
    const seen = affectedView(done.measureCases![0]);
    expect(JSON.stringify(seen)).not.toContain('"mod"');
    expect(seen).toMatchObject({ reason: "Insultaste a alguien.", ruleTitle: "Sin insultos", content: { excerpt: "Eres tonto" } });
    const line = publicLog(done, "s")[0];
    expect(line).toMatchObject({ kind: "mute", ruleTitle: "Sin insultos", days: 1, outcome: "standing" });
    expect(JSON.stringify(line)).not.toMatch(/bob|Insultaste|tonto/i);
  });
  it("shows the log to members unless the Space says otherwise", () => {
    const state = as(world(), "bob");
    expect(canReadLog(state, state.spaces[0])).toBe(true);
    const closed = { ...state, spaceGovernance: [{ id: "s", spaceId: "s", log: "team" as const, votes: { on: true, binding: false, roleIds: [], level: 3 } }] };
    expect(canReadLog(closed, closed.spaces[0])).toBe(false);
    expect(canReadLog(as(closed, "mod"), closed.spaces[0])).toBe(true);
  });
});

describe("appeals", () => {
  const sent = (actor = "mod", change: Partial<NewMeasure> = {}) => run(as(run(world(actor), measure(change)), "bob"), appeal);
  const can = (state: SocialState, me: string) => canDecideAppeal(as(state, me), findMeasure(state, "k")!);
  it("is asked once, by the person and in time", () => {
    const done = run(world(), measure());
    rejects(as(done, "zoe"), appeal);
    rejects(as(done, "bob"), { ...appeal, at: after(24 * 31) } as SocialMutation);
    rejects(sent(), appeal);
  });
  it("is decided by someone else of the team", () => {
    const state = sent();
    expect(appealRoute(state, findMeasure(state, "k")!)).toBe("team");
    expect(["mod", "bob", "zoe"].some((id) => can(state, id))).toBe(false);
    expect(["mod2", "admin", "boss"].every((id) => can(state, id))).toBe(true);
    rejects(as(state, "mod"), decide("lifted"));
  });
  it("goes to the owner alone, and says so, when nobody else is left", () => {
    const state = sent();
    state.spaces = [{ ...state.spaces[0], admins: [], moderators: ["mod"] }];
    expect(run(as(state, "boss"), decide("upheld")).measureCases![0].appeal?.decision).toMatchObject({ alone: true, outcome: "upheld" });
    expect(run(as(sent(), "boss"), decide("upheld")).measureCases![0].appeal?.decision?.alone).toBeUndefined();
  });
  it("goes to the installation when the owner acted", () => {
    const state = sent("boss");
    expect(["boss", "admin", "mod"].some((id) => can(state, id))).toBe(false);
    expect(can({ ...state, installationOperators: [{ id: "ops" }] }, "ops")).toBe(true);
    expect(can({ ...state, installationOperators: [{ id: "boss" }] }, "boss")).toBe(false);
  });
  it("keeps, reduces or lifts, and an answer is final", () => {
    const state = as(sent("admin", { kind: "ban", expiresAt: null }), "boss");
    rejects(state, decide("reduced"));
    rejects(state, decide("reduced", { kind: "ban", expiresAt: null }));
    const milder = run(state, decide("reduced", { kind: "mute", expiresAt: after(24) }));
    expect(milder.moderationActions![0]).toMatchObject({ kind: "mute", expiresAt: after(24), revokedAt: undefined });
    expect(milder.spaces[0].presentation!.roles[0].memberIds).toEqual(["bob"]);
    expect(milder.measureCases![0]).toMatchObject({ kind: "mute", original: { kind: "ban", expiresAt: null } });
    rejects(milder, decide("lifted"));
    const lifted = run(state, decide("lifted"));
    expect(lifted.moderationActions![0].revokedAt).toBe(after(1));
    expect(publicLog(lifted, "s")[0].outcome).toBe("lifted");
  });
  it("knows what is milder", () => {
    expect(isMilder({ kind: "mute", expiresAt: after(48) }, { kind: "mute", expiresAt: after(24) })).toBe(true);
    expect(isMilder({ kind: "mute", expiresAt: after(24) }, { kind: "mute", expiresAt: after(48) })).toBe(false);
    expect(isMilder({ kind: "warn", expiresAt: null }, { kind: "kick", expiresAt: null })).toBe(false);
  });
});

describe("desk", () => {
  const busy = (): SocialState => ({
    ...world(),
    memberReports: [
      { id: "old", spaceId: "s", userId: "zoe", reason: "Spam", category: "spam", createdAt: after(-90) },
      { id: "urgent", spaceId: "s", userId: "bob", reason: "Amenaza", category: "threat", createdAt: after(-1) },
      { id: "mine", spaceId: "s", userId: "mod", reason: "x", createdAt: at },
      { id: "above", spaceId: "s", userId: "admin", reason: "x", createdAt: at },
    ],
    entries: [{ ...world().entries[0], reviewStatus: "pending" }, { ...world().entries[0], id: "own", authorId: "mod", reviewStatus: "pending" }],
  });
  it("puts what cannot wait first and hides what is one's own or above", () =>
    expect(deskItems(busy(), "s", now).map((item) => item.key)).toEqual(["report:urgent", "report:old", "entry:e"]));
  it("is empty for a member", () => expect(deskItems(as(busy(), "bob"), "s", now)).toEqual([]));
  it("is taken by one person at a time, and not for ever", () => {
    const claim: SocialMutation = { type: "desk_claim", spaceId: "s", item: "report:urgent", on: true, at };
    const taken = run(busy(), claim);
    rejects(as(taken, "mod2"), claim);
    rejects(as(taken, "mod2"), { ...claim, on: false } as SocialMutation);
    rejects(as(busy(), "bob"), claim);
    expect(claimOf(taken, "s", "report:urgent", now + 31 * 60_000)).toBeUndefined();
    expect(run(as(taken, "mod2"), { ...claim, at: after(1) } as SocialMutation).deskClaims).toMatchObject([{ userId: "mod2" }]);
  });
  it("reviews Entries with a reason and never one's own", () => {
    const review = (entryId: string, approve: boolean, reason = ""): SocialMutation => ({ type: "entry_review", entryId, approve, reason, at });
    rejects(busy(), review("own", true));
    rejects(busy(), review("e", false));
    rejects(as(busy(), "zoe"), review("e", true));
    expect(run(busy(), review("e", false, "Falta la fuente")).entries[0]).toMatchObject({ reviewStatus: "hidden", moderation: { reason: "Falta la fuente" } });
  });
  it("does not let anyone bring back their own hidden Entry", () => {
    const state = world("mod");
    state.entries = [{ ...state.entries[0], authorId: "mod", reviewStatus: "hidden", moderation: { kind: "hide", reason: "x", actorId: "boss", expiresAt: null } }];
    rejects(state, { type: "entry_moderate", entryId: "e", action: "restore", reason: "", expiresAt: null, at });
  });
  it("keeps notes away from the person, from the rest and from who is below", () => {
    const note = (userId: string): SocialMutation => ({ type: "note_save", note: { id: "n", spaceId: "s", userId, body: "Hablado por privado." }, at });
    const saved = run(world("mod"), note("bob"));
    expect(saved.memberNotes).toMatchObject([{ authorId: "mod", userId: "bob" }]);
    for (const userId of ["mod", "mod2", "boss"]) rejects(world("mod"), note(userId));
    rejects(world("bob"), note("zoe"));
    rejects(as(saved, "mod2"), { type: "note_remove", noteId: "n" });
    expect(run(as(saved, "admin"), { type: "note_remove", noteId: "n" }).memberNotes).toEqual([]);
  });
});

describe("filters", () => {
  const filter = (change: Partial<SpaceFilter>): SpaceFilter => ({ kind: "words", on: true, action: "hold", list: [], limit: 3, ...change });
  const sample = { body: "hola", mentions: 0, images: 0, at, joinedAt: null, recent: [] };
  const found = (one: SpaceFilter, change: object) => evaluateFilters([one], { ...sample, ...change })[0]?.found;
  it("finds whole words, whatever their accents, signs or spaces", () => {
    const words = filter({ list: ["tonto", "hijo de tal"] });
    expect(found(words, { body: "¡TÓNTO!" })).toBe("tonto");
    expect(found(words, { body: "t o n t o" })).toBe("tonto");
    expect(found(words, { body: "eres un t.ó.n.t.o y a mí me da igual" })).toBe("tonto");
    expect(found(words, { body: "hijo, de  tal" })).toBe("hijo de tal");
    expect(found(words, { body: "atontonado" })).toBeUndefined();
  });
  it("lets the chosen domains through and nothing that looks like them", () => {
    const links = filter({ kind: "links", list: ["youtube.com"] });
    expect(found(links, { body: "https://www.youtube.com/x y https://m.youtube.com" })).toBeUndefined();
    expect(found(links, { body: "https://youtube.com.timo.net/x" })).toBe("youtube.com.timo.net");
    expect(found(links, { body: "https://youtube.com@timo.net" })).toBe("timo.net");
  });
  it("counts mentions, repeated messages and pictures of newcomers", () => {
    expect(found(filter({ kind: "mentions" }), { mentions: 3 })).toBe("3");
    expect(found(filter({ kind: "repetition" }), { recent: [{ body: "Hola!", at }, { body: "hola", at }] })).toBe("3");
    expect(found(filter({ kind: "repetition" }), { recent: [{ body: "hola", at: after(-1) }, { body: "hola", at }] })).toBeUndefined();
    expect(found(filter({ kind: "newcomer_images", limit: 24 }), { images: 1, joinedAt: after(-2) })).toBe("1");
    expect(found(filter({ kind: "newcomer_images", limit: 24 }), { images: 1 })).toBeUndefined();
  });
  it("withholds, pauses ten minutes at most, never expels and never touches the team", () => {
    const state = run(world("boss"), { type: "filters_save", spaceId: "s", filters: [filter({ list: ["Tonto"], action: "pause" })] });
    expect(filtersOf(state, "s")[0].list).toEqual(["tonto"]);
    const message = { ...state.messages[0], id: "x" };
    const held = publishFiltered(as(state, "bob"), "s", message);
    expect(held.messages).toHaveLength(1);
    expect(held.moderationActions).toMatchObject([{ kind: "mute", expiresAt: after(1 / 6) }]);
    expect(held.spaces[0].presentation!.roles[0].memberIds).toEqual(["bob"]);
    const published = run(as(held, "mod"), { type: "held_review", heldId: "x", approve: true, at });
    expect(published.messages).toHaveLength(2);
    rejects(as(held, "bob"), { type: "held_review", heldId: "x", approve: true, at });
    expect(publishFiltered(state, "s", { ...message, authorId: "mod" }).messages).toHaveLength(2);
  });
  it("answer for an edit too, except for the team", () => {
    const edit: SocialMutation = { type: "message_edit", messageId: "m", body: "Menudo tonto", at };
    const quiet = world("boss"), state = { ...quiet, messages: [{ ...quiet.messages[0], body: "Hola" }] };
    const filtered = (action: "hold" | "flag") => run(state, { type: "filters_save", spaceId: "s", filters: [filter({ list: ["tonto"], action })] });
    rejects(as(filtered("hold"), "bob"), edit);
    expect(run(as(filtered("hold"), "bob"), { ...edit, body: "Buenas" }).messages[0].body).toBe("Buenas");
    expect(run(as(filtered("flag"), "bob"), edit).messages[0].body).toBe("Menudo tonto");
  });
  it("are only changed by who looks after the Space", () => rejects(world("mod"), { type: "filters_save", spaceId: "s", filters: [] }));
});

describe("votes", () => {
  const settings = (change: Partial<GovernanceSettings["votes"]> = {}): GovernanceSettings => ({ log: "members", votes: { on: true, binding: true, roleIds: [], level: 3, ...change } });
  const open = (change: object = {}): SocialMutation => ({
    type: "proposal_open", at,
    proposal: { id: "p", spaceId: "s", title: "Un Canal de música", detail: "", options: ["Sí", "No"], change: { kind: "channel", channelId: uuid, name: "Música", description: "" }, closesAt: after(48), quorum: 2, ...change },
  });
  /** A Space of two people, or of as many as needed. */
  const start = (change?: object, memberCount = 2) => {
    const state = world("boss");
    return run(run({ ...state, spaces: [{ ...state.spaces[0], memberCount }] }, { type: "governance_save", spaceId: "s", settings: settings() }), open(change));
  };
  const vote = (state: SocialState, me: string, option: number) => run(as(state, me), { type: "proposal_vote", proposalId: "p", option, at: after(1) });
  const close: SocialMutation = { type: "proposal_close", proposalId: "p", at: after(49) };
  it("is proposed by the team, the chosen roles or the chosen level", () => {
    const state = as(world(), "bob"), space = state.spaces[0];
    const profile = { userId: "bob", spaceId: "s", name: "Bob", avatar: null, cover: null, bio: "", titles: [], joinedAt: after(-99), streak: 0, lastCheckIn: null, pinnedEntryIds: [] };
    expect(canPropose(state, space)).toBe(false);
    expect(canPropose({ ...state, spaceProfiles: [{ ...profile, reputation: 60 }] }, space)).toBe(true);
    const roles = { ...state, spaceGovernance: [{ id: "s", spaceId: "s", ...settings({ roleIds: ["plain"], level: null }) }] };
    expect(canPropose(roles, space)).toBe(true);
    expect(canPropose(as(roles, "zoe"), space)).toBe(false);
    expect(canPropose(as(state, "mod"), space)).toBe(true);
  });
  it("only the owner makes the votes binding", () => rejects(world("admin"), { type: "governance_save", spaceId: "s", settings: settings() }));
  it("counts one vote each, which can change until it closes", () => {
    const state = vote(vote(vote(start(), "bob", 1), "bob", 0), "zoe", 0);
    expect(state.proposals![0].tally).toEqual([2, 0]);
    rejects(state, close.type === "proposal_close" ? { ...close, at: after(2) } : close);
    rejects(as(state, "bob"), { type: "proposal_vote", proposalId: "p", option: 1, at: after(49) });
    const done = run(state, close);
    expect(done.proposals![0].result).toMatchObject({ winner: 0, reason: "decided", appliedAt: after(49) });
    expect(done.channels.map((channel) => channel.name)).toEqual(["C", "Música"]);
  });
  it("decides nothing without enough people or with a tie", () => {
    expect(run(vote(start(), "bob", 0), close).proposals![0].result).toMatchObject({ winner: null, reason: "quorum" });
    expect(run(vote(vote(start(), "bob", 0), "zoe", 1), close).proposals![0].result).toMatchObject({ winner: null, reason: "tie" });
  });
  it("never gives power over others by itself", () => {
    const state = start({ change: { kind: "role", roleId: "strong", userId: "zoe" } });
    expect(state.proposals![0].binding).toBe(false);
    const done = run(vote(vote(state, "bob", 0), "zoe", 0), close);
    expect(done.spaces[0].presentation!.roles[1].memberIds).toEqual([]);
    rejects(as(done, "mod"), { type: "proposal_apply", proposalId: "p", at: after(50) });
    expect(run(as(done, "boss"), { type: "proposal_apply", proposalId: "p", at: after(50) }).spaces[0].presentation!.roles[1].memberIds).toEqual(["zoe"]);
  });
  it("needs one in ten people to apply by itself, whatever its author asks for", () => {
    const quorum = (memberCount: number) => start({ quorum: 1 }, memberCount).proposals![0].quorum;
    expect([1, 2, 20, 41, 90_000].map(quorum)).toEqual([1, 2, 3, 5, 1000]);
    expect(start({ quorum: 1, change: { kind: "other" } }, 500).proposals![0].quorum).toBe(1);
  });
  it("waits for a person when the role opens a Channel or stands with the team", () => {
    const give = { change: { kind: "role", roleId: "plain", userId: "zoe" } }, opened = start(give);
    expect(opened.proposals![0].binding).toBe(true);
    const { proposals: _none, ...before } = opened, [space] = before.spaces, look = space.presentation!;
    const keyed = { ...before, channels: [{ ...before.channels[0], roleAccess: [{ roleId: "plain", read: true, write: false }] }] };
    expect(run(keyed, open(give)).proposals![0].binding).toBe(false);
    const high = { ...before, spaces: [{ ...space, presentation: { ...look, roles: look.roles.map((role) => ({ ...role, rank: 600 })) } }] };
    expect(run(high, open(give)).proposals![0].binding).toBe(false);
  });
  it("leaves out who is silenced or arrived later", () => {
    const state = start();
    rejects(as(run(as(state, "mod"), measure()), "bob"), { type: "proposal_vote", proposalId: "p", option: 0, at: after(1) });
    const late = { userId: "zoe", spaceId: "s", name: "Zoe", avatar: null, cover: null, bio: "", titles: [], joinedAt: after(1), reputation: 0, streak: 0, lastCheckIn: null, pinnedEntryIds: [] };
    rejects({ ...as(state, "zoe"), spaceProfiles: [late] }, { type: "proposal_vote", proposalId: "p", option: 0, at: after(2) });
  });
});

describe("ownership", () => {
  const offer: SocialMutation = { type: "ownership_offer", id: "o", spaceId: "s", userId: "mod", at };
  it("changes hands only when the other person accepts", () => {
    rejects(world("admin"), offer);
    const sent = run(world("boss"), offer);
    expect(sent.spaces[0].ownerId).toBe("boss");
    rejects(as(sent, "admin"), { type: "ownership_answer", offerId: "o", accept: true, at });
    rejects(as(sent, "mod"), { type: "ownership_answer", offerId: "o", accept: true, at: after(24 * 15) });
    expect(run(as(sent, "mod"), { type: "ownership_answer", offerId: "o", accept: true, at }).spaces[0]).toMatchObject({ ownerId: "mod", admins: ["admin", "boss"], moderators: ["mod2"] });
    expect(run(as(sent, "mod"), { type: "ownership_answer", offerId: "o", accept: false, at }).spaces[0].ownerId).toBe("boss");
  });
  it("never leaves a Space without anyone", () => {
    const state = world("boss");
    expect(homelessSpaces(state).map((space) => space.id)).toEqual(["s"]);
    const planned = run(state, { type: "succession_save", spaceId: "s", heirIds: ["mod"], at });
    expect(homelessSpaces(planned)).toEqual([]);
    expect(homelessSpaces(as(run(as(planned, "mod"), { type: "succession_decline", spaceId: "s" }), "boss"))).toHaveLength(1);
    const closing = run(state, { type: "space_close", spaceId: "s", on: true, at });
    expect(homelessSpaces(closing)).toEqual([]);
    expect(run(closing, { type: "space_close", spaceId: "s", on: false, at }).closures).toEqual([]);
    rejects(world("admin"), { type: "space_close", spaceId: "s", on: true, at });
    rejects(world("admin"), { type: "succession_save", spaceId: "s", heirIds: ["mod"], at });
  });
});
